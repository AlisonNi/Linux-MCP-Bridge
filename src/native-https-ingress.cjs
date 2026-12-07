'use strict';
const { assertRuntimeExecutable, capturePrivateWorkspace, captureWorkspace, workspaceTrustKey, workspaceWorkerAllowed } = require('./public.cjs');
// Foreground HTTPS attachment to one managed Native entry or its closed archive.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const { randomBytes, randomUUID, timingSafeEqual } = require('node:crypto');
const { ingressProof } = require('./worker-product-wire.cjs');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const { promisify, isDeepStrictEqual } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const { loadConfig } = require('./config.cjs');
const { Funnel, funnelOptions } = require('./funnel.cjs');
const { assertPrivateSocket, summarizeFunnelConfig } = require('./tailscale.cjs');
const { inspectNativeEntry } = require('./native-entry.cjs');
const { processIdentity } = require('./worker-prototype.cjs');

const execute = promisify(execFile);
const NATIVE_HTTPS_INGRESS_ACK = 'I_UNDERSTAND_ISOLATED_NATIVE_HTTPS_INGRESS';
const ALLOWED_ISOLATED_HTTPS_PORTS = Object.freeze([8443, 10000]);
const HANDOFF_GRACE_MS = 10_000;
const MAX_DURATION_MS = 30 * 60 * 1000;
const STATE_FILE = 'native-https-ingress.json';
const ENTRY_LOCK = '.native-https-ingress.lock';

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
  let timer;
  const abort = new AbortController();
  try {
    const query = run(executable, [`--socket=${socketPath}`, ...args], {
      timeout: timeoutMs, signal: abort.signal, killSignal: 'SIGKILL', maxBuffer: 65536, encoding: 'utf8', windowsHide: true
    });
    const res = await Promise.race([query, new Promise((_, reject) => {
      timer = setTimeout(() => { abort.abort(); reject(new Error('QUERY_TIMEOUT')); }, timeoutMs);
    })]);
    return JSON.parse(res.stdout);
  } catch {
    fail('NATIVE_HTTPS_INGRESS_TAILSCALE_QUERY_FAILED');
  } finally { clearTimeout(timer); }
}

async function writeStateAtomic(filePath, data) {
  const tmp = filePath + '.' + randomUUID() + '.tmp';
  const handle = await fs.open(tmp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(JSON.stringify(data, null, 2) + '\n');
      await handle.sync();
    } finally { await handle.close(); }
    await fs.rename(tmp, filePath);
  } finally {
    await fs.unlink(tmp).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}

async function childMatches(saved) {
  if (!Number.isSafeInteger(saved?.childPid) || saved.childPid <= 0 || !saved.childBootId ||
      !/^\d+$/.test(saved.childStartTime || '')) return false;
  const current = await processIdentity(saved.childPid).catch(() => null);
  return current?.bootId === saved.childBootId && current.startTime === saved.childStartTime &&
    !['Z', 'X'].includes(current.state);
}

async function supervisorMatches(saved) {
  if (!Number.isSafeInteger(saved?.pid) || saved.pid <= 0 || !saved.supervisorBootId ||
      !/^\d+$/.test(saved.supervisorStartTime || '')) return false;
  const current = await processIdentity(saved.pid).catch(() => null);
  return current?.bootId === saved.supervisorBootId && current.startTime === saved.supervisorStartTime &&
    !['Z', 'X'].includes(current.state);
}

async function validateSingleIsolatedWorkspace(configPath, workspaceId, allowSharedWorkspace = false) {
  let list;
  try { list = await loadConfig(configPath, { allowSharedWorkspace }); } catch { fail('NATIVE_HTTPS_INGRESS_CONFIG_INVALID'); }
  const enabled = list.filter(w => w && w.enabled);
  if (enabled.length !== 1) fail('NATIVE_HTTPS_INGRESS_WORKSPACE_NOT_ISOLATED', { enabledCount: enabled.length });
  const ws = enabled[0];
  if (ws.id !== workspaceId || !workspaceWorkerAllowed(ws) ||
      typeof ws.token !== 'string' || !/^[a-f0-9]{64}$/i.test(ws.token)) {
    fail('NATIVE_HTTPS_INGRESS_WORKSPACE_INVALID');
  }
  return ws;
}

async function probeLocalHealthStatus(port, challenge) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/healthz`, { signal: AbortSignal.timeout(2000), redirect: 'error',
      ...(challenge ? { headers: { 'x-localbridge-ingress-challenge': challenge } } : {}) });
    if (!res.ok) return { ok: false, status: null };
    const body = await res.json();
    return { ok: true, status: body?.status || null, proof: body?.proof };
  } catch {
    return { ok: false, status: null };
  }
}

async function startIsolatedNativeHttpsIngress({
  entryDir,
  configPath,
  workspaceId,
  transport = 'serve',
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
  const entryScope = capturePrivateWorkspace(entryDir);
  validateHttpsPort(httpsPort, { allowStandardPort443: transport === 'serve' || allowStandardPort443 });

  const ws = await validateSingleIsolatedWorkspace(configPath, workspaceId, !archiveMode);
  const workspaceTrust = workspaceTrustKey(ws);
  const sharedScope = workspaceTrust ? await captureWorkspace(ws) : null;
  if (run === execute && executable) await assertRuntimeExecutable(executable);
  const tsOpts = await funnelOptions({ executable, socketPath, workspaceRoots: [ws.root] });

  const initial = await inspect({ entryDir, configPath });
  if ((initial?.saved?.workspaceTrust ?? null) !== workspaceTrust ||
      (sharedScope && initial?.saved?.workspaceRootIdentity !== sharedScope.rootIdentity))
    fail('NATIVE_HTTPS_INGRESS_WORKSPACE_MISMATCH');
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

  const statSocket = async () => {
    await assertPrivateSocket(tsOpts.socketPath);
    const st = await fs.lstat(tsOpts.socketPath, { bigint: true });
    if (!st.isSocket()) fail('NATIVE_HTTPS_INGRESS_DAEMON_CHANGED');
    return [st.dev, st.ino, st.ctimeNs].join(':');
  };
  const socketIdentity = await statSocket();
  const queryDaemon = async args => {
    if (await statSocket() !== socketIdentity) fail('NATIVE_HTTPS_INGRESS_DAEMON_CHANGED');
    const observation = await queryTailscale(run, tsOpts.executable, tsOpts.socketPath, args);
    if (await statSocket() !== socketIdentity) fail('NATIVE_HTTPS_INGRESS_DAEMON_CHANGED');
    return observation;
  };
  const dnsName = status => typeof status?.Self?.DNSName === 'string'
    ? status.Self.DNSName.replace(/\.$/, '').toLowerCase() : '';
  const tsStatus = await queryDaemon(['status', '--json']);
  if (tsStatus?.BackendState !== 'Running' || tsStatus.Self?.Online !== true) {
    fail('NATIVE_HTTPS_INGRESS_TAILSCALE_NOT_READY');
  }
  const host = dnsName(tsStatus);
  if (!host || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+ts\.net$/.test(host)) {
    fail('NATIVE_HTTPS_INGRESS_DNS_UNVERIFIED');
  }

  async function backendMatches(current) {
    const mcpId = archiveMode ? 'archive' : current?.mcpRuntimeInstanceId;
    if (typeof mcpId !== 'string' || !mcpId) return false;
    const challenge = randomBytes(32).toString('hex');
    const expected = ingressProof(ws, challenge, workerId, archiveMode ? 'closed' : generation, mcpId);
    const health = await probeHealth(targetPort, challenge).catch(() => null);
    return health?.ok && health.status === (archiveMode ? 'read-only-archive' : 'development') &&
      /^[a-f0-9]{64}$/.test(health.proof || '') &&
      timingSafeEqual(Buffer.from(health.proof, 'hex'), Buffer.from(expected, 'hex'));
  }
  if (!await backendMatches(initial))
    fail(archiveMode ? 'NATIVE_HTTPS_INGRESS_ARCHIVE_NOT_LISTENING' : 'NATIVE_HTTPS_INGRESS_BACKEND_UNVERIFIED');

  const queryRoutes = async (timeout = 4000) => {
    if (await statSocket() !== socketIdentity) fail('NATIVE_HTTPS_INGRESS_DAEMON_CHANGED');
    const config = await queryTailscale(run, tsOpts.executable, tsOpts.socketPath, ['serve', 'status', '--json'], timeout);
    if (await statSocket() !== socketIdentity) fail('NATIVE_HTTPS_INGRESS_DAEMON_CHANGED');
    return config;
  };
  const findSession = config => findIngressSession(config, host, httpsPort, targetPort, transport);
  const supervisor = await processIdentity();
  const origin = httpsPort === 443 ? `https://${host}` : `https://${host}:${httpsPort}`;
  const statePath = path.join(entryDir, STATE_FILE);
  const entryLock = path.join(entryDir, ENTRY_LOCK);
  const lockNonce = randomUUID() + '\n';
  const lease = new Funnel(() => {}, { ...tsOpts, run });
  lease.socketPath = tsOpts.socketPath;
  entryScope.verify();
  await fs.writeFile(entryLock, lockNonce, { flag: 'wx', mode: 0o600 }).catch(error => {
    if (error.code === 'EEXIST') fail('NATIVE_HTTPS_INGRESS_ENTRY_BUSY');
    throw error;
  });
  async function releaseEntry() {
    entryScope.verify();
    if (await fs.readFile(entryLock, 'utf8') !== lockNonce) fail('NATIVE_HTTPS_INGRESS_ENTRY_CHANGED');
    await fs.unlink(entryLock);
  }
  let acquired = false, child;
  try {
    const existingState = await fs.lstat(statePath).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (existingState) {
      const previous = await inspectIsolatedNativeHttpsIngress({ entryDir });
      if (previous.state !== 'stopped' || previous.routeRevoked !== true)
        fail('NATIVE_HTTPS_INGRESS_PREVIOUS_STATE_UNVERIFIED');
    }
    await lease.takeLease({ retainOnOwnerLoss: true });
    acquired = true;
    if (!daemonIsIdle(await queryRoutes())) fail('NATIVE_HTTPS_INGRESS_DAEMON_NOT_IDLE');
    checkInterrupted();
    if (expired()) fail('NATIVE_HTTPS_INGRESS_DEADLINE_EXPIRED');
    entryScope.verify();
    await writeStateAtomic(statePath, { version: 1, state: 'starting', mode: `tailscale-${transport}-isolated`,
      pid: process.pid, supervisorBootId: supervisor.bootId, supervisorStartTime: supervisor.startTime,
      workspaceId, generation, workerRuntimeInstanceId: workerId, origin, routeRevoked: false });
    checkInterrupted();
    if (expired()) fail('NATIVE_HTTPS_INGRESS_DEADLINE_EXPIRED');
    child = spawnChild(tsOpts.executable, [
      `--socket=${tsOpts.socketPath}`, transport, `--https=${httpsPort}`, `http://127.0.0.1:${targetPort}`
    ], { stdio: 'ignore', windowsHide: true });
  } catch (error) {
    if (acquired) await lease.releaseLease();
    await releaseEntry();
    throw error;
  }

  let childExited = false;
  let childExitCode = null;
  let childExitSignal = null;
  function observeExit(code, signal) {
    childExited = true;
    childExitCode = code;
    childExitSignal = signal;
    if (!stopped) void stop('child-exited').catch(() => {});
  }
  child.once('error', () => { if (!child.pid) observeExit(null, null); });
  child.once('exit', observeExit);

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
      // Process exit and local daemon configuration are independent evidence.
      const cleanAt = performance.now() + cleanupTimeoutMs;
      let emptySamples = 0;
      while (childExited && emptySamples < 2 && performance.now() < cleanAt) {
        const remaining = Math.max(1, Math.ceil(cleanAt - performance.now()));
        const idle = await queryRoutes(Math.min(remaining, 1000)).then(daemonIsIdle, () => false);
        emptySamples = idle ? emptySamples + 1 : 0;
        if (emptySamples < 2) await delay(Math.min(50, Math.max(0, cleanAt - performance.now())));
      }
      const routeRevoked = emptySamples === 2;
      const closedRecord = {
        ...stateRecord,
        state: routeRevoked ? 'stopped' : 'cleanup-warning',
        stopReason: reason,
        stoppedAt: new Date(now()).toISOString(),
        childExitObserved: childExited,
        routeRevoked,
        cleanup: { state: routeRevoked ? 'verified' : 'warning', scope: 'local-daemon',
          externalReachability: 'unverified' }
      };
      await readyWrite?.catch(() => {});
      try {
        entryScope.verify();
        await writeStateAtomic(statePath, closedRecord);
        if (routeRevoked) {
          if (!await lease.releaseLease()) fail('NATIVE_HTTPS_INGRESS_LEASE_UNVERIFIED');
          await releaseEntry();
        }
      } catch {
        closedRecord.state = 'cleanup-warning';
        closedRecord.cleanup = { ...closedRecord.cleanup, state: 'warning', code: 'INGRESS_STATE_OR_LEASE_UNVERIFIED' };
        try { entryScope.verify(); await writeStateAtomic(statePath, closedRecord); } catch { /* Preserve existing evidence. */ }
      }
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
      try { entryScope.verify(); } catch { return await stop('entry-directory-changed'); }
      const liveWorkspace = await validateSingleIsolatedWorkspace(configPath, workspaceId, !archiveMode).catch(() => null);
      if (stopped) return;
      if (!liveWorkspace || liveWorkspace.token !== ws.token || liveWorkspace.root !== ws.root ||
          liveWorkspace.write !== ws.write || workspaceTrustKey(liveWorkspace) !== workspaceTrust ||
          (sharedScope && !await sharedScope.verifyAcl().then(() => liveWorkspace.configuredRoot === ws.configuredRoot, () => false))) {
        return await stop('workspace-revoked');
      }
      const current = await inspect({ entryDir, configPath }).catch(() => null);
      if (stopped) return;
      if (expired()) return await stop('deadline-expired');
      if (handoffExpired()) return await stop('native-entry-unavailable');
      if (!current || (current.saved?.workspaceTrust ?? null) !== workspaceTrust ||
          (sharedScope && current.saved?.workspaceRootIdentity !== sharedScope.rootIdentity) || (!archiveMode && current.ownerAlive === false) || current.workspaceId !== workspaceId ||
          (current.generationId || current.generation) !== generation || current.workerRuntimeInstanceId !== workerId ||
          (current.deadline || current.expiresAt || null) !== workerDeadlineIso) {
        return await stop('native-entry-unavailable');
      }
      if (archiveMode) {
        if (current.state !== 'closed' || current.archiveRecoveryAvailable !== true) return await stop('archive-mcp-unavailable');
        if (!await backendMatches(current)) return await stop('archive-mcp-unavailable');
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
        if (!await backendMatches(current)) return await stop('backend-unverified');
        if (stopped) return;
        if (expired()) return await stop('deadline-expired');
        if (handoffExpired()) return await stop('native-entry-unavailable');
      }
      const daemon = await queryDaemon(['status', '--json']).catch(() => null);
      if (stopped) return;
      if (daemon?.BackendState !== 'Running' || daemon.Self?.Online !== true || dnsName(daemon) !== host)
        return await stop('daemon-unavailable');
      const observedSession = await queryRoutes().then(findSession, () => null);
      if (stopped) return;
      if (observedSession !== stateRecord.sessionId) return await stop('route-unverified');
      if (expired()) return await stop('deadline-expired');
      if (handoffExpired()) return await stop('native-entry-unavailable');
      // End maintenance only after both the backend proof and the original
      // daemon session have been observed within the same grace window.
      if (!archiveMode && current.state === 'ready') {
        handoffUntil = null;
        clearTimeout(handoffTimer);
      }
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
    if (childExited) fail('NATIVE_HTTPS_INGRESS_CHILD_EXITED', { code: childExitCode, signal: childExitSignal });
    if (!stateRecord.sessionId) fail('NATIVE_HTTPS_INGRESS_START_TIMEOUT', { httpsPort });
    await checkLifecycle();
    checkInterrupted();
    if (stopped) fail('NATIVE_HTTPS_INGRESS_START_UNVERIFIED');
    if (childExited) fail('NATIVE_HTTPS_INGRESS_CHILD_EXITED', { code: childExitCode, signal: childExitSignal });
    if (expired()) fail('NATIVE_HTTPS_INGRESS_DEADLINE_EXPIRED');
    if (spawnChild === spawn) {
      const identity = await processIdentity(child.pid);
      if (identity.bootId !== supervisor.bootId || ['Z', 'X'].includes(identity.state))
        fail('NATIVE_HTTPS_INGRESS_CHILD_EXITED');
      stateRecord.childBootId = identity.bootId;
      stateRecord.childStartTime = identity.startTime;
    }
    entryScope.verify();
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
    waitUntilStopped: () => new Promise((resolve, reject) => {
      const done = () => { if (stopPromise) stopPromise.then(resolve, reject); };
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
  let saved, handle;
  try {
    capturePrivateWorkspace(entryDir);
    handle = await fs.open(statePath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const st = await handle.stat();
    if (!st.isFile() || st.uid !== process.geteuid() || (st.mode & 0o777) !== 0o600 || st.nlink !== 1 || st.size > 16384)
      fail('NATIVE_HTTPS_INGRESS_STATE_UNVERIFIED');
    saved = JSON.parse(await handle.readFile('utf8'));
    if (saved?.version !== 1 || !['starting', 'ready', 'stopped', 'cleanup-warning'].includes(saved.state))
      fail('NATIVE_HTTPS_INGRESS_STATE_UNVERIFIED');
  } catch (error) {
    if (error.code === 'ENOENT' && !handle) {
      const lock = await fs.lstat(path.join(entryDir, ENTRY_LOCK)).catch(() => null);
      if (!lock) return { state: 'none' };
    }
    return { state: 'cleanup-warning', routeRevoked: false, cleanup: { state: 'warning', scope: 'local-daemon' } };
  } finally { await handle?.close(); }
  const supervisorAlive = await supervisorMatches(saved);
  const childAlive = await childMatches(saved);
  return {
    ...saved,
    ...(saved.state === 'stopped' && saved.routeRevoked === true ? {} : !supervisorAlive || !childAlive
      ? { routeRevoked: false, cleanup: { state: 'warning', scope: 'local-daemon', externalReachability: 'unverified' } } : {}),
    supervisorAlive,
    childAlive,
    state: saved.state === 'ready' && supervisorAlive && childAlive ? 'ready' : (saved.state === 'cleanup-warning' || saved.state === 'stopped' && saved.routeRevoked !== true ? 'cleanup-warning' :
      saved.state === 'stopped' ? 'stopped' : 'stale')
  };
}

async function stopIsolatedNativeHttpsIngress({ entryDir, waitMs = 10000 } = {}) {
  const info = await inspectIsolatedNativeHttpsIngress({ entryDir });
  if (info.state === 'none') return { state: 'none', routeRevoked: false, cleanup: { state: 'not-observed' } };
  if (['ready', 'stale'].includes(info.state) && info.supervisorAlive && await supervisorMatches(info)) {
    try { process.kill(info.pid, 'SIGTERM'); } catch {}
    const deadline = performance.now() + waitMs;
    while (performance.now() < deadline) {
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
