'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const net = require('node:net');
const path = require('node:path');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const {
  NATIVE_HTTPS_INGRESS_ACK,
  validateHttpsPort,
  startIsolatedNativeHttpsIngress,
  inspectIsolatedNativeHttpsIngress,
  stopIsolatedNativeHttpsIngress
} = require('../src/native-https-ingress.cjs');

async function makeFixture(t, { extraWorkspace = false } = {}) {
  const base = await mkTempDir('.lb-ns-');
  const sockDir = await mkTempDir('.lb-state-fixture-', { location: 'credential-state' });
  t.after(async () => {
    await fs.rm(base, { recursive: true, force: true });
    await fs.rm(sockDir, { recursive: true, force: true });
  });

  const entryDir = path.join(base, 'e');
  const wsRoot = path.join(base, 'w');
  await fs.mkdir(entryDir, { recursive: true, mode: 0o700 });
  await fs.mkdir(wsRoot, { recursive: true, mode: 0o700 });

  const workspaceId = crypto.randomUUID();
  const token = crypto.randomBytes(32).toString('hex');
  const workspaces = [{
    id: workspaceId,
    name: 'p4-chat-02',
    root: wsRoot,
    token,
    enabled: true,
    write: true,
    commands: true,
    shell: false,
    desktop: false
  }];
  if (extraWorkspace) {
    workspaces.push({
      id: crypto.randomUUID(),
      name: 'business-ws',
      root: wsRoot,
      token: crypto.randomBytes(32).toString('hex'),
      enabled: true,
      write: true,
      commands: true,
      shell: false,
      desktop: false
    });
  }
  const configPath = path.join(base, 'config.json');
  await fs.writeFile(configPath, JSON.stringify({ version: 2, workspaces }, null, 2), { mode: 0o600 });

  const fakeBin = path.join(base, 'fake-tailscale');
  await fs.writeFile(fakeBin, '#!/bin/sh\nexit 0\n', { mode: 0o700 });

  const socketPath = path.join(sockDir, 'tailscaled.sock');
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(socketPath, resolve);
  });
  await fs.chmod(socketPath, 0o600);
  t.after(() => new Promise(resolve => server.close(() => resolve())));

  return { base, entryDir, configPath, workspaceId, token, fakeBin, socketPath };
}

function makeFakeTailscale(host, httpsPort, localPort, { business = false, forcePublic = false } = {}) {
  let isolatedActive = false;
  let routeTransport, foregroundChild;
  const serveConfig = () => ({
    Foreground: {
      ...(business ? { business: {
        TCP: { '443': { HTTPS: true } },
        Web: { [`${host}:443`]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:6793' } } } },
        AllowFunnel: { [`${host}:443`]: true }
      } } : {}),
      ...(isolatedActive ? {
        'isolated-sess-01': {
          TCP: { [String(httpsPort)]: { HTTPS: true } },
          Web: { [`${host}:${httpsPort}`]: { Handlers: { '/': { Proxy: `http://127.0.0.1:${localPort}` } } } },
          ...(routeTransport === 'funnel' || forcePublic ? { AllowFunnel: { [`${host}:${httpsPort}`]: true } } : {})
        }
      } : {})
    }
  });

  const run = async (_bin, args) => {
    if (args.includes('status') && !args.includes('serve')) {
      return { stdout: JSON.stringify({ BackendState: 'Running', Self: { Online: true, DNSName: `${host}.` } }) };
    }
    if (args.includes('serve') && args.includes('status')) {
      return { stdout: JSON.stringify(serveConfig()) };
    }
    throw new Error('unexpected args: ' + args.join(' '));
  };

  const spawnChild = (_bin, args) => {
    const child = foregroundChild = new EventEmitter();
    child.pid = 424242;
    routeTransport = args[1];
    isolatedActive = true;
    child.kill = sig => {
      isolatedActive = false;
      setImmediate(() => child.emit('exit', 0, sig || 'SIGTERM'));
      return true;
    };
    return child;
  };

  return { run, spawnChild, isIsolatedActive: () => isolatedActive, transport: () => routeTransport,
    exitForeground: () => foregroundChild.kill('SIGTERM') };
}

test('refuses port 443, missing ACK, and non-isolated multi-workspace configs', async t => {
  assert.throws(() => validateHttpsPort(443), { code: 'NATIVE_HTTPS_INGRESS_PORT_REFUSED' });
  assert.equal(validateHttpsPort(8443), 8443);
  assert.equal(validateHttpsPort(10000), 10000);

  const fx = await makeFixture(t, { extraWorkspace: true });
  await assert.rejects(
    () => startIsolatedNativeHttpsIngress({
      entryDir: fx.entryDir, configPath: fx.configPath, workspaceId: fx.workspaceId,
      httpsPort: 8443, ack: 'WRONG_ACK', executable: fx.fakeBin, socketPath: fx.socketPath
    }),
    { code: 'NATIVE_HTTPS_INGRESS_ACK_REQUIRED' }
  );
  await assert.rejects(
    () => startIsolatedNativeHttpsIngress({
      entryDir: fx.entryDir, configPath: fx.configPath, workspaceId: fx.workspaceId,
      httpsPort: 8443, ack: NATIVE_HTTPS_INGRESS_ACK, executable: fx.fakeBin, socketPath: fx.socketPath
    }),
    { code: 'NATIVE_HTTPS_INGRESS_WORKSPACE_NOT_ISOLATED' }
  );
});

async function ingressFixture(t, {
  transport = 'funnel',
  duration = 60_000, archiveMode = false, business = false, forcePublic = false,
  launch = startIsolatedNativeHttpsIngress, cleanupTimeoutMs = 8000
} = {}) {
  const fx = await makeFixture(t);
  const host = 'native-fixture.test.ts.net';
  const fakeTs = makeFakeTailscale(host, transport === 'serve' ? 443 : 8443, 6799, { business, forcePublic });
  let currentTime = 1_700_000_000_000;
  let elapsed = 0;
  const entryState = {
    state: archiveMode ? 'closed' : 'ready',
    archiveRecoveryAvailable: archiveMode,
    ownerAlive: !archiveMode,
    workspaceId: fx.workspaceId,
    port: 6799,
    generation: 'gen-1',
    workerRuntimeInstanceId: 'worker-1',
    mcpRuntimeInstanceId: 'mcp-1',
    expiresAt: new Date(currentTime + duration).toISOString()
  };
  const health = { ok: true, status: 'read-only-archive' };

  const start = async (hooks = {}) => {
    const handle = await launch({
      entryDir: fx.entryDir,
      configPath: fx.configPath,
      workspaceId: fx.workspaceId,
      transport,
      archiveMode,
      ack: NATIVE_HTTPS_INGRESS_ACK,
      executable: fx.fakeBin,
      socketPath: fx.socketPath,
      watchdogMs: 60_000, cleanupTimeoutMs
    }, {
      run: fakeTs.run,
      spawnChild: fakeTs.spawnChild,
      inspect: async () => ({ ...entryState }),
      probeHealth: async (_port, challenge) => {
        const { loadConfig } = require('../src/config.cjs');
        const [ws] = await loadConfig(fx.configPath, { allowSharedWorkspace: true });
        const proof = require('../src/worker-product-wire.cjs').ingressProof(ws, challenge,
          entryState.workerRuntimeInstanceId, archiveMode ? 'closed' : entryState.generation,
          archiveMode ? 'archive' : entryState.mcpRuntimeInstanceId);
        return { ...health, status: archiveMode ? health.status : 'development', proof };
      },
      now: () => currentTime,
      monotonicNow: () => elapsed,
      ...hooks
    });
    t.after(() => handle.stop());
    return handle;
  };
  const advance = (ms, wallMs = ms) => { elapsed += ms; currentTime += wallMs; };
  return { ...fx, start, advance, entryState, health, fakeTs, host };
}

test('keeps the same HTTPS route through handoff and immediately revokes it on owner death', async t => {
  const { start, advance, entryState, fakeTs, host, entryDir, token } = await ingressFixture(t);
  const handle = await start();
  assert.equal(handle.state.state, 'ready');
  assert.equal(handle.state.origin, `https://${host}:8443`);
  assert.equal(fakeTs.isIsolatedActive(), true);

  const rawState = await fs.readFile(path.join(entryDir, 'native-https-ingress.json'), 'utf8');
  assert.equal(rawState.includes(token), false);

  entryState.state = 'maintaining';
  await handle.checkLifecycle();
  advance(9_999, -1000);
  await handle.checkLifecycle();
  entryState.state = 'ready';
  await handle.checkLifecycle();
  assert.equal(fakeTs.isIsolatedActive(), true);

  entryState.state = 'maintaining';
  entryState.ownerAlive = false;
  await handle.checkLifecycle();
  const closed = await handle.waitUntilStopped();
  assert.equal(closed.state, 'stopped');
  assert.equal(closed.stopReason, 'native-entry-unavailable');
  assert.equal(closed.routeRevoked, true);
  assert.equal(fakeTs.isIsolatedActive(), false);

  const inspected = await inspectIsolatedNativeHttpsIngress({ entryDir });
  assert.equal(inspected.state, 'stopped');
});

test('the original Worker deadline wins during handoff even if the wall clock moves back', async t => {
  const { start, advance, entryState, fakeTs } = await ingressFixture(t, { duration: 5000 });
  const handle = await start();
  entryState.state = 'maintaining';
  await handle.checkLifecycle();
  advance(5000, -1000);
  await handle.checkLifecycle();
  const closed = await handle.waitUntilStopped();
  assert.equal(closed.stopReason, 'deadline-expired');
  assert.equal(closed.routeRevoked, true);
  assert.equal(fakeTs.isIsolatedActive(), false);
});

test('only a verified handoff gets 10 seconds and a healthy interval resets the timer', async t => {
  const { start, advance, entryState, fakeTs } = await ingressFixture(t);
  const handle = await start();
  entryState.state = 'maintaining';
  await handle.checkLifecycle();
  advance(9000);
  entryState.state = 'ready';
  await handle.checkLifecycle();

  entryState.state = 'maintaining';
  await handle.checkLifecycle();
  advance(9_999);
  await handle.checkLifecycle();
  assert.equal(fakeTs.isIsolatedActive(), true);
  advance(1);
  await handle.checkLifecycle();
  assert.equal((await handle.waitUntilStopped()).routeRevoked, true);
});

test('changing the Worker or stopping the original entry bypasses handoff grace', async t => {
  for (const stateChange of [{ workerRuntimeInstanceId: 'worker-2' }, { state: 'stopping' },
    { state: 'unverified' }, { expiresAt: '2030-01-01T00:00:00.000Z' }]) {
    await t.test(JSON.stringify(stateChange), async sub => {
      const { start, entryState } = await ingressFixture(sub);
      const handle = await start();
      entryState.state = 'maintaining';
      await handle.checkLifecycle();
      Object.assign(entryState, stateChange);
      await handle.checkLifecycle();
      const closed = await handle.waitUntilStopped();
      assert.equal(closed.stopReason, 'native-entry-unavailable');
      assert.equal(closed.routeRevoked, true);
    });
  }
});

test('refuses an occupied daemon before spawning even when the HTTPS ports differ', async t => {
  const { start, fakeTs } = await ingressFixture(t, { business: true });
  await assert.rejects(start, { code: 'NATIVE_HTTPS_INGRESS_DAEMON_NOT_IDLE' });
  assert.equal(fakeTs.transport(), undefined);
});

test('starts private Serve on standard HTTPS and revokes the route when archive access is withdrawn', async t => {
  const { start, entryState, fakeTs, host } = await ingressFixture(t, { transport: 'serve', archiveMode: true });
  const handle = await start();
  assert.equal(fakeTs.transport(), 'serve');
  assert.equal(handle.state.origin, `https://${host}`);
  assert.equal(handle.state.mode, 'tailscale-serve-isolated');
  entryState.archiveRecoveryAvailable = false;
  await handle.checkLifecycle();
  const closed = await handle.waitUntilStopped();
  assert.equal(closed.stopReason, 'archive-mcp-unavailable');
  assert.equal(closed.routeRevoked, true);
});

test('private Serve rejects a route with public Funnel enabled', async t => {
  const { start, fakeTs, entryDir } = await ingressFixture(t, { transport: 'serve', forcePublic: true });
  await assert.rejects(start, { code: 'NATIVE_HTTPS_INGRESS_ROUTE_UNVERIFIED', details: { routeRevoked: true } });
  assert.equal(fakeTs.isIsolatedActive(), false);
  assert.equal((await inspectIsolatedNativeHttpsIngress({ entryDir })).state, 'stopped');
});

test('stop refuses an ingress record with an unverified supervisor PID', async t => {
  const { entryDir } = await makeFixture(t);
  await fs.writeFile(path.join(entryDir, 'native-https-ingress.json'), JSON.stringify({
    version: 1, state: 'ready', pid: process.pid, childPid: process.pid
  }), { mode: 0o600 });
  const result = await stopIsolatedNativeHttpsIngress({ entryDir, waitMs: 1 });
  assert.equal(result.state, 'stale');
  assert.equal(result.supervisorAlive, false);
});

test('rotating the workspace token revokes the HTTPS route during handoff', async t => {
  const { start, entryState, configPath } = await ingressFixture(t);
  const handle = await start();
  entryState.state = 'maintaining';
  await handle.checkLifecycle();
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  config.workspaces[0].token = crypto.randomBytes(32).toString('hex');
  await fs.writeFile(configPath, JSON.stringify(config));
  await handle.checkLifecycle();
  const closed = await handle.waitUntilStopped();
  assert.equal(closed.stopReason, 'workspace-revoked');
  assert.equal(closed.routeRevoked, true);
});

test('a pending route query cannot carry handoff past its cutoff', async t => {
  const { start, advance, entryState, fakeTs } = await ingressFixture(t);
  const pending = Promise.withResolvers();
  const entered = Promise.withResolvers();
  let holdRouteQuery = false;
  t.after(() => pending.resolve());
  const handle = await start({
    run: async (exe, args) => {
      if (holdRouteQuery && args[1] === 'serve' && args[2] === 'status') {
        holdRouteQuery = false;
        entered.resolve();
        await pending.promise;
      }
      return fakeTs.run(exe, args);
    }
  });
  entryState.state = 'maintaining';
  holdRouteQuery = true;
  const inFlight = handle.checkLifecycle();
  await entered.promise;
  advance(10_000);
  await handle.checkLifecycle();
  assert.equal(fakeTs.isIsolatedActive(), false);
  assert.equal((await handle.waitUntilStopped()).stopReason, 'native-entry-unavailable');
  pending.resolve();
  await inFlight;
});

test('startup interruption terminates the foreground route before its first status query returns', async t => {
  const { start, fakeTs, entryDir } = await ingressFixture(t);
  const controller = new AbortController();
  const pending = Promise.withResolvers();
  const entered = Promise.withResolvers();
  let firstRouteCheck = true;
  let published = false;
  t.after(() => pending.resolve());
  const starting = start({
    signal: controller.signal,
    onReady: () => { published = true; },
    run: async (exe, args) => {
      if (firstRouteCheck && fakeTs.isIsolatedActive()) {
        firstRouteCheck = false;
        entered.resolve();
        await pending.promise;
      }
      return fakeTs.run(exe, args);
    }
  });
  const rejected = assert.rejects(starting, {
    code: 'NATIVE_HTTPS_INGRESS_INTERRUPTED', details: { routeRevoked: true }
  });
  await entered.promise;
  controller.abort('SIGTERM');
  assert.equal(fakeTs.isIsolatedActive(), false);
  pending.resolve();
  await rejected;
  assert.equal(published, false);
  const state = await inspectIsolatedNativeHttpsIngress({ entryDir });
  assert.equal(state.stopReason, 'SIGTERM');
  assert.equal(state.routeRevoked, true);
});

test('the entry deadline revokes a starting route without waiting for probe completion', { timeout: 5000 }, async t => {
  const { start, fakeTs } = await ingressFixture(t, { duration: 1000 });
  const pending = Promise.withResolvers();
  const stopped = Promise.withResolvers();
  let firstRouteCheck = true;
  t.after(() => pending.resolve());
  const starting = start({
    now: () => Date.parse('2023-11-14T22:13:20.000Z'),
    monotonicNow: () => performance.now(),
    onStop: stopped.resolve,
    run: async (exe, args) => {
      if (firstRouteCheck && fakeTs.isIsolatedActive()) {
        firstRouteCheck = false;
        await pending.promise;
      }
      return fakeTs.run(exe, args);
    }
  });
  const rejected = assert.rejects(starting, {
    code: 'NATIVE_HTTPS_INGRESS_DEADLINE_EXPIRED', details: { routeRevoked: true }
  });
  const closed = await stopped.promise;
  assert.equal(firstRouteCheck, false);
  assert.equal(fakeTs.isIsolatedActive(), false);
  assert.equal(closed.stopReason, 'deadline-expired');
  pending.resolve();
  await rejected;
});

test('shared Ingress pins the live Native policy and root identity', async t => {
  const trust = require('../src/public.cjs');
  const capture = trust.captureWorkspace;
  const modulePath = require.resolve('../src/native-https-ingress.cjs'), previous = require.cache[modulePath];
  let launch;
  trust.captureWorkspace = async () => ({ rootIdentity: '12:34', async verifyAcl() {} });
  try {
    delete require.cache[modulePath];
    launch = require(modulePath).startIsolatedNativeHttpsIngress;
  } finally {
    trust.captureWorkspace = capture;
    require.cache[modulePath] = previous;
  }
  const e = await ingressFixture(t, { launch });
  const config = JSON.parse(await fs.readFile(e.configPath, 'utf8'));
  const w = config.workspaces[0];
  w.commands = false;
  w.filesystemTrust = { mode: 'trusted-group', gid: 1234 };
  await fs.writeFile(e.configPath, JSON.stringify(config));
  await assert.rejects(e.start(), /NATIVE_HTTPS_INGRESS_WORKSPACE_MISMATCH/);
  e.entryState.saved = { configPath: e.configPath, workspaceTrust: trust.workspaceTrustKey(w), workspaceRootIdentity: '12:34' };
  const ingress = await e.start();
  assert.equal(e.fakeTs.isIsolatedActive(), true);
  e.entryState.saved.workspaceRootIdentity = '12:35';
  await ingress.checkLifecycle();
  assert.equal(e.fakeTs.isIsolatedActive(), false);
});

test('live backend HTTP success cannot substitute for the original MCP binding', async t => {
  const e = await ingressFixture(t);
  await assert.rejects(e.start({
    probeHealth: async () => ({ ok: true, status: 'development', proof: '0'.repeat(64) })
  }), { code: 'NATIVE_HTTPS_INGRESS_BACKEND_UNVERIFIED' });
  assert.equal(e.fakeTs.isIsolatedActive(), false);
});

for (const transport of ['serve', 'funnel']) {
  test(transport + ' retains a cleanup warning and lease when daemon evidence is unavailable', async t => {
    const e = await ingressFixture(t, { transport, cleanupTimeoutMs: 150 });
    let queryUnavailable = false;
    const handle = await e.start({
      run: async (bin, args) => {
        assert.ok(args.includes('status'));
        if (queryUnavailable) return new Promise(() => {});
        return e.fakeTs.run(bin, args);
      }
    });
    queryUnavailable = true;
    const closed = await handle.stop();
    assert.equal(closed.childExitObserved, true);
    assert.equal(closed.routeRevoked, false);
    assert.equal(closed.state, 'cleanup-warning');
    assert.deepEqual(closed.cleanup, { state: 'warning', scope: 'local-daemon', externalReachability: 'unverified' });
    assert.equal((await inspectIsolatedNativeHttpsIngress({ entryDir: e.entryDir })).state, 'cleanup-warning');
    assert.equal((await fs.stat(path.join(path.dirname(e.socketPath), 'localbridge-funnel.lock'))).mode & 0o777, 0o600);
    await assert.rejects(e.start(), { code: 'NATIVE_HTTPS_INGRESS_ENTRY_BUSY' });
  });
}

test('unexpected foreground exit finalizes cleanup without waiting for the watchdog', async t => {
  const e = await ingressFixture(t);
  const handle = await e.start();
  e.fakeTs.exitForeground();
  const closed = await handle.waitUntilStopped();
  assert.equal(closed.stopReason, 'child-exited');
  assert.equal(closed.childExitObserved, true);
  assert.equal(closed.routeRevoked, true);
});

test('Serve withdraws when the daemon goes offline even with the old route still configured', async t => {
  const e = await ingressFixture(t, { transport: 'serve' });
  let online = true;
  const handle = await e.start({
    run: async (bin, args) => {
      if (!online && args[1] === 'status') return { stdout: '{"BackendState":"NeedsLogin"}' };
      return e.fakeTs.run(bin, args);
    }
  });
  online = false;
  assert.equal(e.fakeTs.isIsolatedActive(), true);
  await handle.checkLifecycle();
  const closed = await handle.waitUntilStopped();
  assert.equal(closed.stopReason, 'daemon-unavailable');
  assert.equal(closed.routeRevoked, true);
});

test('missing local state is no proof of route revocation', async t => {
  const { entryDir } = await makeFixture(t);
  assert.deepEqual(await stopIsolatedNativeHttpsIngress({ entryDir }), {
    state: 'none', routeRevoked: false, cleanup: { state: 'not-observed' }
  });
});

test('a valid replacement MCP proof arriving after grace cannot keep the route', async t => {
  const { start, advance, entryState, configPath, fakeTs } = await ingressFixture(t);
  let late = false;
  const [workspace] = await require('../src/config.cjs').loadConfig(configPath);
  const handle = await start({ probeHealth: async (_port, nonce) => {
    if (late) advance(2);
    const proof = require('../src/worker-product-wire.cjs').ingressProof(workspace, nonce,
      entryState.workerRuntimeInstanceId, entryState.generation, entryState.mcpRuntimeInstanceId);
    return { ok: true, status: 'development', proof };
  } });
  entryState.state = 'maintaining';
  await handle.checkLifecycle();
  advance(9999);
  entryState.state = 'ready';
  entryState.mcpRuntimeInstanceId = 'mcp-2';
  late = true;
  await handle.checkLifecycle();
  assert.equal(fakeTs.isIsolatedActive(), false);
  const closed = await handle.waitUntilStopped();
  assert.equal(closed.stopReason, 'native-entry-unavailable');
  assert.equal(closed.cleanup.externalReachability, 'unverified');
});
