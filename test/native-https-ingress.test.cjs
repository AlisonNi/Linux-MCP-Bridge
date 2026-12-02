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
  hasPortConflict,
  findIsolatedFunnelSession,
  startIsolatedNativeHttpsIngress,
  inspectIsolatedNativeHttpsIngress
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

function makeFakeTailscale(host, httpsPort, localPort) {
  let isolatedActive = false;
  const businessConfig = () => ({
    Foreground: {
      '999274bfc3adf108': {
        TCP: { '443': { HTTPS: true } },
        Web: { [`${host}:443`]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:6793' } } } },
        AllowFunnel: { [`${host}:443`]: true }
      },
      ...(isolatedActive ? {
        'isolated-sess-01': {
          TCP: { [String(httpsPort)]: { HTTPS: true } },
          Web: { [`${host}:${httpsPort}`]: { Handlers: { '/': { Proxy: `http://127.0.0.1:${localPort}` } } } },
          AllowFunnel: { [`${host}:${httpsPort}`]: true }
        }
      } : {})
    }
  });

  const run = async (_bin, args) => {
    if (args.includes('status') && !args.includes('serve')) {
      return { stdout: JSON.stringify({ BackendState: 'Running', Self: { Online: true, DNSName: `${host}.` } }) };
    }
    if (args.includes('serve') && args.includes('status')) {
      return { stdout: JSON.stringify(businessConfig()) };
    }
    throw new Error('unexpected args: ' + args.join(' '));
  };

  const spawnChild = () => {
    const child = new EventEmitter();
    child.pid = 424242;
    isolatedActive = true;
    child.kill = sig => {
      isolatedActive = false;
      setImmediate(() => child.emit('exit', 0, sig || 'SIGTERM'));
      return true;
    };
    return child;
  };

  return { run, spawnChild, isIsolatedActive: () => isolatedActive };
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

test('coexists with business port 443, survives handoff, and auto-revokes on owner death or deadline', async t => {
  const fx = await makeFixture(t);
  const host = 'localbridge-rk3588-lab.tail71b277.ts.net';
  const fakeTs = makeFakeTailscale(host, 8443, 6799);

  let currentTime = 1_700_000_000_000;
  let entryState = {
    state: 'ready',
    ownerAlive: true,
    workspaceId: fx.workspaceId,
    port: 6799,
    generation: 'gen-1',
    expiresAt: new Date(currentTime + 60_000).toISOString()
  };

  const handle = await startIsolatedNativeHttpsIngress({
    entryDir: fx.entryDir,
    configPath: fx.configPath,
    workspaceId: fx.workspaceId,
    httpsPort: 8443,
    localPort: 6799,
    ack: NATIVE_HTTPS_INGRESS_ACK,
    executable: fx.fakeBin,
    socketPath: fx.socketPath,
    watchdogMs: 60_000
  }, {
    run: fakeTs.run,
    spawnChild: fakeTs.spawnChild,
    inspect: async () => entryState,
    now: () => currentTime
  });

  assert.equal(handle.state.state, 'ready');
  assert.equal(handle.state.origin, `https://${host}:8443`);
  assert.equal(fakeTs.isIsolatedActive(), true);

  // State file must NOT contain the workspace token
  const rawState = await fs.readFile(path.join(fx.entryDir, 'native-https-ingress.json'), 'utf8');
  assert.equal(rawState.includes(fx.token), false);

  // Maintenance handoff keeps same workspace/generation/port/ownerAlive -> ingress stays alive
  await handle.checkLifecycle();
  assert.equal(fakeTs.isIsolatedActive(), true);

  // Owner death triggers immediate stop and route revocation
  entryState = { ...entryState, ownerAlive: false };
  await handle.checkLifecycle();
  const closed = await handle.waitUntilStopped();
  assert.equal(closed.state, 'stopped');
  assert.equal(closed.stopReason, 'native-entry-unavailable');
  assert.equal(closed.routeRevoked, true);
  assert.equal(fakeTs.isIsolatedActive(), false);

  const inspected = await inspectIsolatedNativeHttpsIngress({ entryDir: fx.entryDir });
  assert.equal(inspected.state, 'stopped');
});

test('auto-revokes when original Worker deadline T expires', async t => {
  const fx = await makeFixture(t);
  const host = 'localbridge-rk3588-lab.tail71b277.ts.net';
  const fakeTs = makeFakeTailscale(host, 10000, 6799);

  let currentTime = 1_700_000_000_000;
  const entryState = {
    state: 'ready',
    ownerAlive: true,
    workspaceId: fx.workspaceId,
    port: 6799,
    generation: 'gen-2',
    expiresAt: new Date(currentTime + 10_000).toISOString()
  };

  const handle = await startIsolatedNativeHttpsIngress({
    entryDir: fx.entryDir,
    configPath: fx.configPath,
    workspaceId: fx.workspaceId,
    httpsPort: 10000,
    localPort: 6799,
    ack: NATIVE_HTTPS_INGRESS_ACK,
    executable: fx.fakeBin,
    socketPath: fx.socketPath,
    watchdogMs: 60_000
  }, {
    run: fakeTs.run,
    spawnChild: fakeTs.spawnChild,
    inspect: async () => entryState,
    now: () => currentTime
  });

  currentTime += 11_000;
  await handle.checkLifecycle();
  const closed = await handle.waitUntilStopped();
  assert.equal(closed.stopReason, 'deadline-expired');
  assert.equal(closed.routeRevoked, true);
  assert.equal(fakeTs.isIsolatedActive(), false);
});

test('hasPortConflict and findIsolatedFunnelSession isolate port 8443 from business port 443', () => {
  const host = 'localbridge-rk3588-lab.tail71b277.ts.net';
  const cfg = {
    Foreground: {
      biz: {
        TCP: { '443': { HTTPS: true } },
        Web: { [`${host}:443`]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:6793' } } } },
        AllowFunnel: { [`${host}:443`]: true }
      }
    }
  };
  assert.equal(hasPortConflict(cfg, host, 443), true);
  assert.equal(hasPortConflict(cfg, host, 8443), false);
  assert.equal(findIsolatedFunnelSession(cfg, host, 8443, 6799), null);
});
