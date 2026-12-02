'use strict';
// Foreground HTTPS attachment to one managed Native entry or its closed archive.
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const { promisify, isDeepStrictEqual } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const { loadConfig } = require('./config.cjs');
const { funnelOptions } = require('./funnel.cjs');
const { summarizeFunnelConfig } = require('./tailscale.cjs');
const { inspectNativeEntry } = require('./native-entry.cjs');
const { processIdentity } = require('./worker-prototype.cjs');

const execute = promisify(execFile);
const NATIVE_HTTPS_INGRESS_ACK = 'I_UNDERSTAND_ISOLATED_NATIVE_HTTPS_INGRESS';
const ALLOWED_ISOLATED_HTTPS_PORTS = Object.freeze([8443, 10000]);
const HANDOFF_GRACE_MS = 10_000;
const MAX_DURATION_MS = 30 * 60 * 1000;
const STATE_FILE = 'native-https-ingress.json';

function fail(code, details = null) {
  const err = new Error(code);
  err.code = code;
  if (details) err.details = details;
  throw err;
}

function validateHttpsPort(port, { allowStandardPort443 = false } = {}) {
  const allowed = allowStandardPort443 ? [443, ...ALLOWED_ISOLATED_HTTPS_PORTS] : [...ALLOWED_ISOLATED_HTTPS_PORTS];
  if (!Number.isInteger(port) || !allowed.includes(port)) {
    fail('NATIVE_HTTPS_INGRESS_PORT_REFUSED', { port, allowed });
  }
  return port;
}

function daemonIsIdle(config) {
  const summary = summarizeFunnelConfig(config);
  return summary.funnelState === 'none' && !summary.configurationPresent;
}

function findIngressSession(config, host, httpsPort, localPort, transport) {
  const summary = summarizeFunnelConfig(config);
  if (summary.foregroundCount !== 1 ||
      summary.funnelState !== (transport === 'funnel' ? 'present' : 'none') ||
      ['TCP', 'Web', 'AllowFunnel'].some(key => Object.keys(config[key] || {}).length)) return null;
  const p = String(httpsPort);
  const hostPort = `${host}:${p}`;
  const [[sessionId, entry]] = Object.entries(config.Foreground);
  const expected = {
    TCP: { [p]: { HTTPS: true } },
    Web: { [hostPort]: { Handlers: { '/': { Proxy: `http://127.0.0.1:${localPort}` } } } }
  };
  if (transport === 'funnel') expected.AllowFunnel = { [hostPort]: true };
  return isDeepStrictEqual(entry, expected) ? sessionId : null;
}

async function queryTailscale(run, executable, socketPath, args, timeoutMs = 4000) {
  try {
    const res = await run(executable, [`--socket=${socketPath}`, ...args], {
      timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 65536, encoding: 'utf8', windowsHide: true
    });
    return JSON.parse(res.stdout);
  } catch {
    fail('NATIVE_HTTPS_INGRESS_TAILSCALE_QUERY_FAILED');
  }
}

async function writeStateAtomic(filePath, data) {
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
  await fs.rename(tmp, filePath);
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch { return false; }
}

async function supervisorMatches(saved) {
  if (!Number.isSafeInteger(saved?.pid) || saved.pid <= 0 || !saved.supervisorBootId ||
      !/^\d+$/.test(saved.supervisorStartTime || '')) return false;
  const current = await processIdentity(saved.pid).catch(() => null);
  return current?.bootId === saved.supervisorBootId && current.startTime === saved.supervisorStartTime &&
    !['Z', 'X'].includes(current.state);
}

async function validateSingleIsolatedWorkspace(configPath, workspaceId) {
  let list;
  try { list = await loadConfig(configPath); } catch { fail('NATIVE_HTTPS_INGRESS_CONFIG_INVALID'); }
  const enabled = list.filter(w => w && w.enabled);
  if (enabled.length !== 1) fail('NATIVE_HTTPS_INGRESS_WORKSPACE_NOT_ISOLATED', { enabledCount: enabled.length });
  const ws = enabled[0];
  if (ws.id !== workspaceId || !ws.commands || ws.shell || ws.desktop || ws.publicReadOnly ||
      typeof ws.token !== 'string' || !/^[a-f0-9]{64}$/i.test(ws.token)) {
    fail('NATIVE_HTTPS_INGRESS_WORKSPACE_INVALID');
  }
  return ws;
}

async function probeLocalHealthStatus(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/healthz`, { signal: AbortSignal.timeout(2000) });
    if (!res.ok) return { ok: false, status: null };
    const body = await res.json();
    return { ok: true, status: body?.status || null };
  } catch {
    return { ok: false, status: null };
  }
}

async function startIsolatedNativeHttpsIngress({
  entryDir,
  configPath,
  workspaceId,
  transport = 'funnel',
  httpsPort = transport === 'serve' ? 443 : 8443,
  allowStandardPort443 = false,
  archiveMode = false,
  localPort,
  ack,
  executable = process.env.LB_TAILSCALE,
  socketPath = process.env.LB_TAILSCALE_SOCKET,
  maxDurationMs = MAX_DURATION_MS,
  watchdogMs = 1000,
  startTimeoutMs = 15000,
  cleanupTimeoutMs = 8000
} = {}, {
  run = execute,
  spawnChild = spawn,
  inspect = inspectNativeEntry,
  probeHealth = probeLocalHealthStatus,
  now = () => Date.now(),
  monotonicNow = () => performance.now(),
  signal,
  onReady = () => {},
  onStop = () => {}
} = {}) {
  const checkInterrupted = () => {
    if (signal?.aborted) fail('NATIVE_HTTPS_INGRESS_INTERRUPTED');
  };
  if (ack !== NATIVE_HTTPS_INGRESS_ACK) fail('NATIVE_HTTPS_INGRESS_ACK_REQUIRED');
  if (!entryDir || !path.isAbsolute(entryDir) || !configPath || !path.isAbsolute(configPath) || !workspaceId) {
    fail('NATIVE_HTTPS_INGRESS_INPUT_INVALID');
  }
  if (!['serve', 'funnel'].includes(transport) || (transport === 'serve' && allowStandardPort443) ||
      !Number.isSafeInteger(maxDurationMs) || maxDurationMs < 1000 || maxDurationMs > MAX_DURATION_MS) {
    fail('NATIVE_HTTPS_INGRESS_OPTIONS_REFUSED');
  }
  validateHttpsPort(httpsPort, { allowStandardPort443: transport === 'serve' || allowStandardPort443 });

  const ws = await validateSingleIsolatedWorkspace(configPath, workspaceId);
  const tsOpts = await funnelOptions({ executable, socketPath, workspaceRoots: [ws.root] });

  const initial = await inspect({ entryDir, configPath });
  if (initial?.saved && initial.saved.configPath !== configPath) fail('NATIVE_HTTPS_INGRESS_CONFIG_MISMATCH');
  let targetPort;
  let effectiveExpiresMs;
  let workerDeadlineIso;
  if (archiveMode) {
    if (!initial || initial.state !== 'closed' || initial.archiveRecoveryAvailable !== true) {
      fail('NATIVE_HTTPS_INGRESS_ARCHIVE_NOT_AVAILABLE', { state: initial?.state || 'none' });
    }
    if (initial.workspaceId !== workspaceId) {
      fail('NATIVE_HTTPS_INGRESS_WORKSPACE_MISMATCH', { expected: workspaceId, actual: initial.workspaceId });
    }
    targetPort = localPort !== undefined ? localPort : initial.port;
    if (!Number.isInteger(targetPort) || targetPort < 1 || targetPort > 65535) {
      fail('NATIVE_HTTPS_INGRESS_PORT_MISMATCH', { expected: initial.port, actual: targetPort });
    }
    const health = await probeHealth(targetPort);
    if (!health.ok || health.status !== 'read-only-archive') {
      fail('NATIVE_HTTPS_INGRESS_ARCHIVE_NOT_LISTENING', { status: health.status });
    }
    effectiveExpiresMs = now() + maxDurationMs;
    workerDeadlineIso = initial.deadline || initial.expiresAt || null;
  } else {
    if (!initial || initial.state !== 'ready' || initial.ownerAlive === false) {
      fail('NATIVE_HTTPS_INGRESS_ENTRY_NOT_READY', { state: initial?.state || 'none' });
    }
    if (initial.workspaceId !== workspaceId) {
      fail('NATIVE_HTTPS_INGRESS_WORKSPACE_MISMATCH', { expected: workspaceId, actual: initial.workspaceId });
    }
    targetPort = localPort !== undefined ? localPort : initial.port;
    if (!Number.isInteger(targetPort) || targetPort < 1 || targetPort > 65535 || targetPort !== initial.port) {
      fail('NATIVE_HTTPS_INGRESS_PORT_MISMATCH', { expected: initial.port, actual: targetPort });
    }
    workerDeadlineIso = initial.deadline || initial.expiresAt;
    const workerExpiresMs = Date.parse(workerDeadlineIso);
    if (!Number.isFinite(workerExpiresMs) || workerExpiresMs <= now()) {
      fail('NATIVE_HTTPS_INGRESS_DEADLINE_EXPIRED');
    }
    effectiveExpiresMs = Math.min(workerExpiresMs, now() + maxDurationMs);
  }
  const generation = initial.generationId || initial.generation || null;
  const workerId = initial.workerRuntimeInstanceId;
  if (!generation || !workerId) fail('NATIVE_HTTPS_INGRESS_BINDING_UNVERIFIED');
  const monotonicExpiry = monotonicNow() + Math.max(0, effectiveExpiresMs - now());
  const expired = () => now() >= effectiveExpiresMs || monotonicNow() >= monotonicExpiry;

  const tsStatus = await queryTailscale(run, tsOpts.executable, tsOpts.socketPath, ['status', '--json']);
  if (tsStatus?.BackendState !== 'Running' || tsStatus.Self?.Online !== true) {
    fail('NATIVE_HTTPS_INGRESS_TAILSCALE_NOT_READY');
  }
  const host = typeof tsStatus.Self.DNSName === 'string' ? tsStatus.Self.DNSName.replace(/\.$/, '').toLowerCase() : '';
  if (!host || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+ts\.net$/.test(host)) {
    fail('NATIVE_HTTPS_INGRESS_DNS_UNVERIFIED');
  }

  const queryRoutes = () => queryTailscale(run, tsOpts.executable, tsOpts.socketPath, ['serve', 'status', '--json']);
  const findSession = config => findIngressSession(config, host, httpsPort, targetPort, transport);
  const supervisor = await processIdentity();
  if (!daemonIsIdle(await queryRoutes())) fail('NATIVE_HTTPS_INGRESS_DAEMON_NOT_IDLE');
  checkInterrupted();
  if (expired()) fail('NATIVE_HTTPS_INGRESS_DEADLINE_EXPIRED');

  const origin = httpsPort === 443 ? `https://${host}` : `https://${host}:${httpsPort}`;
  const statePath = path.join(entryDir, STATE_FILE);
  const child = spawnChild(tsOpts.executable, [
    `--socket=${tsOpts.socketPath}`,
    transport,
    `--https=${httpsPort}`,
    `http://127.0.0.1:${targetPort}`
  ], {
    stdio: 'ignore',
    windowsHide: true
  });

  let childExited = false;
  let childExitCode = null;
  let childExitSignal = null;
  child.once('error', () => { childExited = true; });
  child.once('exit', (code, signal) => {
    childExited = true;
    childExitCode = code;
    childExitSignal = signal;
  });

  const stateRecord = {
    version: 1,
    mode: `tailscale-${transport}-isolated`,
    state: 'ready',
    pid: process.pid,
    supervisorBootId: supervisor.bootId,
    supervisorStartTime: supervisor.startTime,
    childPid: child.pid || null,
    sessionId: null,
    httpsPort,
    localPort: targetPort,
    workspaceId,
    generation,
    workerRuntimeInstanceId: workerId,
    origin,
    mcpPathRedacted: '/mcp/<redacted>',
    startedAt: new Date(now()).toISOString(),
    expiresAt: new Date(effectiveExpiresMs).toISOString(),
    workerExpiresAt: workerDeadlineIso
  };

  let stopped = false;
  let stopPromise = null;
  let watchdogTimer, expiryTimer, handoffTimer, readyWrite;
  const onAbort = () => { void stop(signal.reason === 'SIGINT' ? 'SIGINT' : 'SIGTERM').catch(() => {}); };

  async function stop(reason = 'manual') {
    if (stopPromise) return stopPromise;
    stopped = true;
    clearInterval(watchdogTimer);
    clearTimeout(expiryTimer);
    clearTimeout(handoffTimer);
    signal?.removeEventListener('abort', onAbort);
    stopPromise = (async () => {
      if (!childExited) {
        try { child.kill('SIGTERM'); } catch {}
        const killAt = performance.now() + 1500;
        while (!childExited && performance.now() < killAt) await delay(50);
        if (!childExited) {
          try { child.kill('SIGKILL'); } catch {}
          const hardAt = performance.now() + 1000;
          while (!childExited && performance.now() < hardAt) await delay(50);
        }
      }
      // Verify foreground route on httpsPort is revoked
      let routeRevoked = false;
      const cleanAt = performance.now() + cleanupTimeoutMs;
      while (performance.now() < cleanAt) {
        if (await queryRoutes().then(daemonIsIdle, () => false)) {
          routeRevoked = true;
          break;
        }
        await delay(250);
      }
      const closedRecord = {
        ...stateRecord,
        state: 'stopped',
        stopReason: reason,
        stoppedAt: new Date(now()).toISOString(),
        routeRevoked
      };
      await readyWrite?.catch(() => {});
      await writeStateAtomic(statePath, closedRecord).catch(() => {});
      onStop(closedRecord);
      return closedRecord;
    })();
    return stopPromise;
  }

  let handoffUntil = null;
  const handoffExpired = () => handoffUntil !== null && monotonicNow() >= handoffUntil;
  let checking = false;
  const checkLifecycle = async () => {
    if (stopped) return;
    if (childExited) {
      await stop('child-exited');
      return;
    }
    if (expired()) {
      await stop('deadline-expired');
      return;
    }
    if (handoffExpired()) return await stop('native-entry-unavailable');
    if (checking) return;
    checking = true;
    try {
      const liveWorkspace = await validateSingleIsolatedWorkspace(configPath, workspaceId).catch(() => null);
      if (stopped) return;
      if (!liveWorkspace || liveWorkspace.token !== ws.token || liveWorkspace.root !== ws.root ||
          liveWorkspace.write !== ws.write) {
        return await stop('workspace-revoked');
      }
      const current = await inspect({ entryDir, configPath }).catch(() => null);
      if (stopped) return;
      if (expired()) return await stop('deadline-expired');
      if (handoffExpired()) return await stop('native-entry-unavailable');
      if (!current || (!archiveMode && current.ownerAlive === false) || current.workspaceId !== workspaceId ||
          (current.generationId || current.generation) !== generation || current.workerRuntimeInstanceId !== workerId ||
          (current.deadline || current.expiresAt || null) !== workerDeadlineIso) {
        return await stop('native-entry-unavailable');
      }
      if (archiveMode) {
        if (current.state !== 'closed' || current.archiveRecoveryAvailable !== true) return await stop('archive-mcp-unavailable');
        const health = await probeHealth(targetPort).catch(() => null);
        if (!health?.ok || health.status !== 'read-only-archive') return await stop('archive-mcp-unavailable');
      } else if (current.port !== targetPort || !['ready', 'maintaining'].includes(current.state)) {
        return await stop('native-entry-unavailable');
      } else if (current.state === 'maintaining') {
        if (handoffUntil === null) {
          handoffUntil = monotonicNow() + HANDOFF_GRACE_MS;
          handoffTimer = setTimeout(() => {
            void stop(expired() ? 'deadline-expired' : 'native-entry-unavailable').catch(() => {});
          }, HANDOFF_GRACE_MS);
          handoffTimer.unref();
        }
      } else {
        handoffUntil = null;
        clearTimeout(handoffTimer);
      }
      const observedSession = await queryRoutes().then(findSession, () => null);
      if (stopped) return;
      if (observedSession !== stateRecord.sessionId) return await stop('route-unverified');
      if (expired()) return await stop('deadline-expired');
      if (handoffExpired()) return await stop('native-entry-unavailable');
    } finally {
      checking = false;
    }
  };

  try {
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort();
    if (!stopped) {
      expiryTimer = setTimeout(() => { void stop('deadline-expired').catch(() => {}); },
        Math.max(0, Math.ceil(monotonicExpiry - monotonicNow())));
      expiryTimer.unref();
    }
    const deadlineStart = monotonicNow() + startTimeoutMs;
    while (!stopped && !expired() && monotonicNow() < deadlineStart) {
      const cfg = await queryRoutes();
      if (stopped) break;
      if (childExited) fail('NATIVE_HTTPS_INGRESS_CHILD_EXITED', { code: childExitCode, signal: childExitSignal });
      if (expired()) break;
      stateRecord.sessionId = findSession(cfg);
      if (stateRecord.sessionId) break;
      if (!daemonIsIdle(cfg)) fail('NATIVE_HTTPS_INGRESS_ROUTE_UNVERIFIED');
      await delay(250);
    }
    checkInterrupted();
    if (expired()) fail('NATIVE_HTTPS_INGRESS_DEADLINE_EXPIRED');
    if (!stateRecord.sessionId) fail('NATIVE_HTTPS_INGRESS_START_TIMEOUT', { httpsPort });
    await checkLifecycle();
    checkInterrupted();
    if (stopped) fail('NATIVE_HTTPS_INGRESS_START_UNVERIFIED');
    if (childExited) fail('NATIVE_HTTPS_INGRESS_CHILD_EXITED', { code: childExitCode, signal: childExitSignal });
    if (expired()) fail('NATIVE_HTTPS_INGRESS_DEADLINE_EXPIRED');
    readyWrite = writeStateAtomic(statePath, stateRecord);
    await readyWrite;
    checkInterrupted();
    if (expired()) fail('NATIVE_HTTPS_INGRESS_DEADLINE_EXPIRED');
    if (stopped) fail('NATIVE_HTTPS_INGRESS_START_UNVERIFIED');
    onReady(stateRecord);
  } catch (error) {
    const closed = await stop('startup-unverified');
    error.details = { ...error.details, routeRevoked: closed.routeRevoked };
    throw error;
  }

  watchdogTimer = setInterval(() => { checkLifecycle().catch(() => {}); }, watchdogMs);
  if (typeof watchdogTimer.unref === 'function') watchdogTimer.unref();

  return {
    state: stateRecord,
    stop,
    checkLifecycle,
    waitUntilStopped: () => new Promise(resolve => {
      const done = () => { if (stopPromise) stopPromise.then(resolve); };
      if (stopped) return done();
      const iv = setInterval(() => {
        if (stopped) { clearInterval(iv); done(); }
      }, 100);
      if (typeof iv.unref === 'function') iv.unref();
    })
  };
}

async function inspectIsolatedNativeHttpsIngress({ entryDir } = {}) {
  if (!entryDir || !path.isAbsolute(entryDir)) fail('NATIVE_HTTPS_INGRESS_INPUT_INVALID');
  const statePath = path.join(entryDir, STATE_FILE);
  let saved = null;
  try { saved = JSON.parse(await fs.readFile(statePath, 'utf8')); } catch { return { state: 'none' }; }
  const supervisorAlive = await supervisorMatches(saved);
  const childAlive = pidAlive(saved.childPid);
  return {
    ...saved,
    supervisorAlive,
    childAlive,
    state: saved.state === 'ready' && supervisorAlive && childAlive ? 'ready' : (saved.state === 'stopped' ? 'stopped' : 'stale')
  };
}

async function stopIsolatedNativeHttpsIngress({ entryDir, waitMs = 10000 } = {}) {
  const info = await inspectIsolatedNativeHttpsIngress({ entryDir });
  if (info.state === 'none') return { stopped: true, state: 'none' };
  if (info.state !== 'stopped' && info.supervisorAlive && await supervisorMatches(info)) {
    try { process.kill(info.pid, 'SIGTERM'); } catch {}
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
      if (!await supervisorMatches(info)) break;
      await delay(100);
    }
  }
  return inspectIsolatedNativeHttpsIngress({ entryDir });
}

module.exports = {
  NATIVE_HTTPS_INGRESS_ACK,
  ALLOWED_ISOLATED_HTTPS_PORTS,
  STATE_FILE,
  validateHttpsPort,
  startIsolatedNativeHttpsIngress,
  inspectIsolatedNativeHttpsIngress,
  stopIsolatedNativeHttpsIngress
};
