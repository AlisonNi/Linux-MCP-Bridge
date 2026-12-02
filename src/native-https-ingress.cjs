'use strict';
// Isolated, foreground-only Tailscale Funnel HTTPS ingress for an active Native Entry.
// Never modifies port 443, never uses --bg/reset/off, never relaxes WORKER_BACKEND_PUBLIC_REFUSED
// or NATIVE_ENTRY_PUBLIC_REFUSED, and always couples its lifetime to the Native Worker owner and deadline.
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const { promisify, isDeepStrictEqual } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const { loadConfig } = require('./config.cjs');
const { funnelOptions } = require('./funnel.cjs');
const { inspectNativeEntry } = require('./native-entry.cjs');

const execute = promisify(execFile);
const NATIVE_HTTPS_INGRESS_ACK = 'I_UNDERSTAND_ISOLATED_NATIVE_HTTPS_INGRESS';
const ALLOWED_ISOLATED_HTTPS_PORTS = Object.freeze([8443, 10000]);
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

function hasPortConflict(config, host, httpsPort) {
  if (!config || typeof config !== 'object') return false;
  const p = String(httpsPort);
  const hostPort = `${host}:${p}`;
  const checkSection = section => {
    if (!section || typeof section !== 'object') return false;
    if (section.TCP && Object.prototype.hasOwnProperty.call(section.TCP, p)) return true;
    if (section.Web && Object.prototype.hasOwnProperty.call(section.Web, hostPort)) return true;
    if (section.AllowFunnel && Object.prototype.hasOwnProperty.call(section.AllowFunnel, hostPort)) return true;
    return false;
  };
  if (checkSection(config)) return true;
  if (config.Foreground && typeof config.Foreground === 'object') {
    for (const entry of Object.values(config.Foreground)) {
      if (checkSection(entry)) return true;
    }
  }
  return false;
}

function findIsolatedFunnelSession(config, host, httpsPort, localPort) {
  if (!config || !config.Foreground || typeof config.Foreground !== 'object') return null;
  const p = String(httpsPort);
  const hostPort = `${host}:${p}`;
  const expected = {
    TCP: { [p]: { HTTPS: true } },
    Web: { [hostPort]: { Handlers: { '/': { Proxy: `http://127.0.0.1:${localPort}` } } } },
    AllowFunnel: { [hostPort]: true }
  };
  for (const [sessionId, entry] of Object.entries(config.Foreground)) {
    if (isDeepStrictEqual(entry, expected)) return sessionId;
  }
  return null;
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
  httpsPort = 8443,
  allowStandardPort443 = false,
  archiveMode = false,
  localPort,
  ack,
  executable = process.env.LB_TAILSCALE,
  socketPath = process.env.LB_TAILSCALE_SOCKET,
  maxDurationMs = 30 * 60 * 1000,
  watchdogMs = 1000,
  startTimeoutMs = 15000,
  cleanupTimeoutMs = 8000
} = {}, {
  run = execute,
  spawnChild = spawn,
  inspect = inspectNativeEntry,
  probeHealth = probeLocalHealthStatus,
  now = () => Date.now(),
  onReady = () => {},
  onStop = () => {}
} = {}) {
  if (ack !== NATIVE_HTTPS_INGRESS_ACK) fail('NATIVE_HTTPS_INGRESS_ACK_REQUIRED');
  if (!entryDir || !path.isAbsolute(entryDir) || !configPath || !path.isAbsolute(configPath) || !workspaceId) {
    fail('NATIVE_HTTPS_INGRESS_INPUT_INVALID');
  }
  validateHttpsPort(httpsPort, { allowStandardPort443 });

  const ws = await validateSingleIsolatedWorkspace(configPath, workspaceId);
  const tsOpts = await funnelOptions({ executable, socketPath, workspaceRoots: [ws.root] });

  const initial = await inspect({ entryDir, configPath });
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
    effectiveExpiresMs = now() + Math.max(1000, maxDurationMs);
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
    effectiveExpiresMs = Math.min(workerExpiresMs, now() + Math.max(1000, maxDurationMs));
  }
  const generation = initial.generationId || initial.generation || null;

  const tsStatus = await queryTailscale(run, tsOpts.executable, tsOpts.socketPath, ['status', '--json']);
  if (tsStatus?.BackendState !== 'Running' || tsStatus.Self?.Online !== true) {
    fail('NATIVE_HTTPS_INGRESS_TAILSCALE_NOT_READY');
  }
  const host = typeof tsStatus.Self.DNSName === 'string' ? tsStatus.Self.DNSName.replace(/\.$/, '').toLowerCase() : '';
  if (!host || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+ts\.net$/.test(host)) {
    fail('NATIVE_HTTPS_INGRESS_DNS_UNVERIFIED');
  }

  const serveBefore = await queryTailscale(run, tsOpts.executable, tsOpts.socketPath, ['serve', 'status', '--json']);
  if (hasPortConflict(serveBefore, host, httpsPort)) {
    fail('NATIVE_HTTPS_INGRESS_PORT_IN_USE', { httpsPort });
  }

  const origin = httpsPort === 443 ? `https://${host}` : `https://${host}:${httpsPort}`;
  const statePath = path.join(entryDir, STATE_FILE);
  const child = spawnChild(tsOpts.executable, [
    `--socket=${tsOpts.socketPath}`,
    'funnel',
    `--https=${httpsPort}`,
    `http://127.0.0.1:${targetPort}`
  ], {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });

  let childExited = false;
  let childExitCode = null;
  let childExitSignal = null;
  child.once('exit', (code, signal) => {
    childExited = true;
    childExitCode = code;
    childExitSignal = signal;
  });

  // Wait for the isolated foreground session to appear in tailscale serve status
  const deadlineStart = now() + startTimeoutMs;
  let sessionId = null;
  while (now() < deadlineStart) {
    if (childExited) fail('NATIVE_HTTPS_INGRESS_CHILD_EXITED', { code: childExitCode, signal: childExitSignal });
    const cfg = await queryTailscale(run, tsOpts.executable, tsOpts.socketPath, ['serve', 'status', '--json']).catch(() => null);
    sessionId = findIsolatedFunnelSession(cfg, host, httpsPort, targetPort);
    if (sessionId) break;
    await delay(250);
  }
  if (!sessionId) {
    try { child.kill('SIGTERM'); } catch {}
    fail('NATIVE_HTTPS_INGRESS_START_TIMEOUT', { httpsPort });
  }

  const startedAt = new Date(now()).toISOString();
  const stateRecord = {
    version: 1,
    mode: 'tailscale-funnel-isolated',
    state: 'ready',
    pid: process.pid,
    childPid: child.pid || null,
    sessionId,
    httpsPort,
    localPort: targetPort,
    workspaceId,
    generation,
    origin,
    mcpPathRedacted: '/mcp/<redacted>',
    startedAt,
    expiresAt: new Date(effectiveExpiresMs).toISOString(),
    workerExpiresAt: workerDeadlineIso
  };
  await writeStateAtomic(statePath, stateRecord);
  onReady(stateRecord);

  let stopped = false;
  let stopPromise = null;
  let watchdogTimer = null;

  async function stop(reason = 'manual') {
    if (stopPromise) return stopPromise;
    stopped = true;
    if (watchdogTimer) { clearInterval(watchdogTimer); watchdogTimer = null; }
    stopPromise = (async () => {
      if (!childExited) {
        try { child.kill('SIGTERM'); } catch {}
        const killAt = Date.now() + 1500;
        while (!childExited && Date.now() < killAt) await delay(50);
        if (!childExited) {
          try { child.kill('SIGKILL'); } catch {}
          const hardAt = Date.now() + 1000;
          while (!childExited && Date.now() < hardAt) await delay(50);
        }
      }
      // Verify foreground route on httpsPort is revoked
      let routeRevoked = false;
      const cleanAt = Date.now() + cleanupTimeoutMs;
      while (Date.now() < cleanAt) {
        const cfg = await queryTailscale(run, tsOpts.executable, tsOpts.socketPath, ['serve', 'status', '--json']).catch(() => null);
        if (cfg && !findIsolatedFunnelSession(cfg, host, httpsPort, targetPort)) {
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
      await writeStateAtomic(statePath, closedRecord).catch(() => {});
      onStop(closedRecord);
      return closedRecord;
    })();
    return stopPromise;
  }

  let transientMisses = 0;
  const checkLifecycle = async () => {
    if (stopped) return;
    if (childExited) {
      await stop('child-exited');
      return;
    }
    if (now() >= effectiveExpiresMs) {
      await stop('deadline-expired');
      return;
    }
    if (archiveMode) {
      const health = await probeHealth(targetPort);
      if (!health.ok || health.status !== 'read-only-archive') {
        await stop('archive-mcp-unavailable');
      }
      return;
    }
    let current;
    try { current = await inspect({ entryDir, configPath }); } catch { current = null; }
    const currentGen = current?.generationId || current?.generation || null;
    const hardDown = current && ['closed', 'stopped', 'failed', 'unverified', 'none'].includes(current.state);
    const ownerDead = current && current.ownerAlive === false;
    const identityMismatch = current && (
      (current.workspaceId && current.workspaceId !== workspaceId) ||
      (current.port && current.port !== targetPort) ||
      (generation && currentGen && currentGen !== generation)
    );
    if (hardDown || ownerDead || identityMismatch) {
      await stop('native-entry-unavailable');
      return;
    }
    if (!current || current.state !== 'ready') {
      transientMisses += 1;
      if (transientMisses >= 3) await stop('native-entry-unavailable');
      return;
    }
    transientMisses = 0;
  };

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
  const supervisorAlive = pidAlive(saved.pid);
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
  if (info.supervisorAlive && info.pid) {
    try { process.kill(info.pid, 'SIGTERM'); } catch {}
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
      if (!pidAlive(info.pid)) break;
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
  hasPortConflict,
  findIsolatedFunnelSession,
  startIsolatedNativeHttpsIngress,
  inspectIsolatedNativeHttpsIngress,
  stopIsolatedNativeHttpsIngress
};
