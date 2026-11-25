'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { createCodingControl, requestCodingControl, codingUrl } = require('../scripts/coding-control.cjs');
const { codingReview, buildCodingPlan, checkCodingFunnel, runCodingFunnel, runtimeSeconds, verifyOwnUnit, ACK } = require('../scripts/coding-funnel-trial.cjs');
const { digest } = require('../scripts/managed-dependency-check.cjs');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const execute = promisify(execFile);
async function fixture(t) {
  const root = await mkTempDir('.lb-cf-');
  // LB_TEMP_EXCEPTION: credentials/socket fixture must remain in the masked LocalBridge state root; t.after cleans it.
  const stateParent = await mkTempDir('.lb-state-fixture-', { location: 'credential-state' });
  await fs.writeFile(path.join(root, 'original.txt'), 'original\n', { mode: 0o600 });
  t.after(async () => { await fs.rm(root, { recursive: true, force: true }); await fs.rm(stateParent, { recursive: true, force: true }); });
  const settings = { expectedOrigin: 'https://fixture.tail.ts.net', executable: '/bin/true', socketPath: path.join(stateParent, 'daemon.sock') };
  const baseline = { unit: { MainPID: '123', InvocationID: 'a'.repeat(32) }, candidate: {}, invariants: {} };
  const capture = async () => structuredClone(baseline);
  const f = { root, stateParent, settings, baseline, calls: [], capture };
  f.createFunnel = options => {
    f.options = options; f.cleanup = 'not-started';
    return { prepare: async () => f.calls.push('prepare'), start: async port => {
      f.port = port; f.calls.push('start'); return settings.expectedOrigin;
    }, stop: async () => { f.calls.push('stop'); await new Promise(r => setTimeout(r, 40)); f.cleanup = f.warn ? 'warning' : 'verified'; },
    status: () => ({ cleanup: { state: f.cleanup } }) };
  };
  f.optionsForRun = async (onPublished, extra = {}) => ({ root, settings, stateParent, ack: ACK,
    until: new Date(Date.now() + 60000).toISOString(), expectReview: digest(await codingReview({ root, settings, capture })),
    hooks: { capture, verifyUnit: async () => {}, createFunnel: f.createFunnel, dependencyMatches: async () => true, onPublished, ...extra } });
  return f;
}

test('coding Funnel plan pins its daemon, original deadline, group cleanup and no restart without executing systemd', async () => {
  const now = Date.now(), until = new Date(now + 120000).toISOString(), settings = { expectedOrigin: 'https://fixture.tail.ts.net', executable: '/bin/true', socketPath: '/private/tailscaled.sock' };
  const plan = buildCodingPlan({ root: '/home/cat/project', settings, until, reviewDigest: 'b'.repeat(64), now });
  assert.equal(plan.properties.BindsTo, 'localbridge-tailscaled.service'); assert.equal(plan.properties.After, plan.properties.BindsTo);
  assert.equal(plan.properties.KillMode, 'control-group'); assert.equal(plan.properties.Restart, 'no');
  assert.equal(plan.properties.RuntimeMaxSec, '120'); assert.equal(plan.until, until);
  assert.ok(plan.args.includes(until)); assert.ok(plan.args.includes('--setenv=NODE_TLS_REJECT_UNAUTHORIZED=1'));
  assert.equal(plan.args.includes('--bg'), false);
  assert.throws(() => buildCodingPlan({ root: '/home/cat/project', settings, until: new Date(now + 1000).toISOString(), reviewDigest: 'b'.repeat(64), now }), /PLAN_INVALID/);
  assert.equal(runtimeSeconds('29min 55s'), 1795); assert.equal(runtimeSeconds('1s 500ms'), 1.5);
  assert.ok(Number.isNaN(runtimeSeconds('infinity')));
});

test('coding Funnel check is read-only and rejects changing or unavailable prerequisites', async t => {
  const f = await fixture(t), until = new Date(Date.now() + 120000).toISOString();
  const report = await checkCodingFunnel({ ...f, until });
  assert.equal(report.ready, true); assert.equal(report.publicAccess, false); assert.equal(report.changesApplied, false);
  assert.equal(report.authorizationGranted, false); assert.deepEqual(await fs.readdir(f.stateParent), []);
  let count = 0;
  const changed = await checkCodingFunnel({ ...f, until, capture: async () => ({ value: count++ }) });
  assert.equal(changed.ready, false); assert.equal(changed.code, 'CODING_FUNNEL_BASELINE_CHANGED');
  const unavailable = await checkCodingFunnel({ ...f, until, capture: async () => { throw Error('DEPENDENCY_OWNER_UNVERIFIED'); } });
  assert.equal(unavailable.ready, false); assert.equal(unavailable.code, 'DEPENDENCY_OWNER_UNVERIFIED');
});

test('coding Funnel requires acknowledgement and a fresh review before publishing or registering control', async t => {
  const f = await fixture(t), options = await f.optionsForRun();
  await assert.rejects(runCodingFunnel({ ...options, ack: '' }), /CONFIRMATION_REQUIRED/);
  const stale = await runCodingFunnel({ ...options, expectReview: '0'.repeat(64) });
  assert.equal(stale.lifecyclePassed, false); assert.equal(stale.error, 'CODING_FUNNEL_REVIEW_STALE');
  assert.deepEqual(f.calls, []); assert.deepEqual(await fs.readdir(f.stateParent), []);
});

test('coding Funnel refuses disabled TLS verification before any publication', async () => {
  const previous = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  try {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    await assert.rejects(runCodingFunnel({ ack: ACK, expectReview: 'b'.repeat(64) }), /TLS_REQUIRED/);
  } finally {
    if (previous === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    else process.env.NODE_TLS_REJECT_UNAUTHORIZED = previous;
  }
});

test('private coding control authenticates requests and waits for actual cleanup before acknowledging stop', async t => {
  const f = await fixture(t); let requested;
  const control = await createCodingControl({ stateParent: f.stateParent, onStop: operation => { requested = operation; }, describe: () => ({ state: 'ready' }) });
  t.after(() => control.finish({ cleanupVerified: true }).catch(() => {}));
  assert.equal((await requestCodingControl('status', f)).state, 'ready');
  const registration = JSON.parse(await fs.readFile(path.join(f.stateParent, 'control.json'), 'utf8'));
  const denied = await new Promise((resolve, reject) => {
    const socket = net.connect(registration.socket); socket.on('error', reject);
    socket.on('connect', () => socket.write(JSON.stringify({ nonce: '0'.repeat(64), operation: 'panic' }) + '\n'));
    socket.on('data', bytes => { socket.destroy(); resolve(JSON.parse(bytes)); });
  });
  assert.equal(denied.error, 'CODING_CONTROL_REQUEST_DENIED'); assert.equal(requested, undefined);
  let acknowledged = false;
  const request = requestCodingControl('stop', f).then(result => { acknowledged = true; return result; });
  await new Promise(r => setTimeout(r, 80));
  assert.equal(requested, 'stop'); assert.equal(acknowledged, false);
  await control.finish({ cleanupVerified: true }); assert.equal((await request).cleanupVerified, true);
  assert.equal((await requestCodingControl('status', f)).present, false);
});

test('stale control owner is never signalled or silently deleted', async t => {
  const f = await fixture(t); let stopped = false;
  const control = await createCodingControl({ stateParent: f.stateParent, onStop: () => { stopped = true; } });
  const file = path.join(f.stateParent, 'control.json'), before = await fs.readFile(file), changed = JSON.parse(before);
  changed.owner.bootId = '00000000-0000-0000-0000-000000000000';
  await fs.writeFile(file, JSON.stringify(changed), { mode: 0o600 });
  await assert.rejects(requestCodingControl('panic', f), /OWNER_UNVERIFIED/); assert.equal(stopped, false);
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), changed);
  await fs.writeFile(file, before); await control.finish({ cleanupVerified: true });
});

test('real loopback coding composes with Funnel double and owner control panic, preserving project writes', async t => {
  const f = await fixture(t); let request, token;
  const options = await f.optionsForRun(async context => {
    const offer = JSON.parse(await fs.readFile(context.credentialFile, 'utf8'));
    const external = new URL(offer.mcpUrl); assert.equal(external.origin, f.settings.expectedOrigin);
    token = external.pathname.split('/').pop();
    const client = new Client({ name: 'coding-funnel-test', version: '1' });
    await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + context.port + external.pathname)));
    await client.listTools();
    const written = await client.callTool({ name: 'write_file', arguments: { path: 'changed.txt', content: 'changed\n', expectedVersion: 'new' } });
    assert.ok(!written.isError); await client.close();
    request = requestCodingControl('panic', f); request.catch(() => {});
  });
  const report = await runCodingFunnel(options);
  assert.equal((await request).cleanupVerified, true);
  assert.equal(report.lifecyclePassed, true, JSON.stringify(report)); assert.equal(report.controlRemoved, true);
  assert.equal(report.publicAccess, false); assert.equal(report.externalMcpVerified, false); assert.equal(report.success, false);
  assert.equal(report.requestedStop, 'panic'); assert.equal(report.local.stopReason, 'panic');
  assert.equal(await fs.readFile(path.join(f.root, 'changed.txt'), 'utf8'), 'changed\n');
  assert.equal(await fs.readFile(path.join(f.root, 'original.txt'), 'utf8'), 'original\n');
  assert.equal(JSON.stringify(report).includes(token), false);
  assert.deepEqual(f.calls, ['prepare', 'start', 'stop']);
});

test('Funnel cleanup uncertainty blocks a success acknowledgement and later starts', async t => {
  const f = await fixture(t); f.warn = true; let request;
  const options = await f.optionsForRun(() => { request = requestCodingControl('stop', f); request.catch(() => {}); });
  const report = await runCodingFunnel(options);
  assert.equal((await request).cleanupVerified, false); assert.equal(report.lifecyclePassed, false);
  assert.equal(report.tunnelCleanup, 'warning'); assert.equal(report.controlRemoved, false);
  assert.equal(report.local.backendClosed, true);
  await assert.rejects(requestCodingControl('stop', f));
  await assert.rejects(createCodingControl({ stateParent: f.stateParent, onStop: () => {} }), /ALREADY_REGISTERED/);
});

test('changed daemon ownership closes this trial without restarting or stopping the daemon', async t => {
  const f = await fixture(t);
  const report = await runCodingFunnel(await f.optionsForRun(undefined, { dependencyMatches: async () => false }));
  assert.equal(report.lifecyclePassed, false); assert.equal(report.error, 'CODING_FUNNEL_DEPENDENCY_CHANGED');
  assert.equal(report.local.backendClosed, true); assert.equal(report.tunnelCleanup, 'verified');
  assert.deepEqual(f.calls, ['prepare', 'start', 'stop']);
});

test('late or failed Funnel preparation cannot recreate credentials after local stop', async t => {
  const f = await fixture(t);
  const options = await f.optionsForRun(undefined, { createFunnel: () => ({
    prepare: async () => {}, start: async () => { throw Error('FUNNEL_STOPPED'); },
    stop: async () => {}, status: () => ({ cleanup: { state: 'verified' } })
  }) });
  const report = await runCodingFunnel(options);
  assert.equal(report.lifecyclePassed, false); assert.equal(report.readyReached, undefined);
  assert.equal(report.local.backendClosed, true); assert.equal(report.local.credentialsRemoved, true);
  assert.equal((await fs.readdir(f.stateParent)).some(n => n.startsWith('window-')), false);
});

test('lb stop and panic contact only the private coding controller even when ordinary service is inactive', async t => {
  for (const command of ['stop', 'panic']) {
    const f = await fixture(t), mock = path.join(f.stateParent, 'systemctl'); let request;
    await fs.writeFile(mock, '#!/bin/sh\nif [ "$2" = is-active ]; then echo inactive; exit 3; fi\nexit 0\n', { mode: 0o700 });
    const options = await f.optionsForRun(() => {
      request = execute('bash', [path.resolve(__dirname, '../scripts/lb'), command], { timeout: 15000,
        env: { ...process.env, LB_SYSTEMCTL: mock, LB_CODING_STATE_DIR: f.stateParent,
          LB_NODE_DIR: path.dirname(path.dirname(process.execPath)), XDG_STATE_HOME: path.join(f.stateParent, 'ordinary-state') } });
      request.catch(() => {});
    });
    const report = await runCodingFunnel(options), result = await request;
    assert.equal(report.lifecyclePassed, true, JSON.stringify(report)); assert.equal(report.requestedStop, command);
    assert.match(result.stdout, /coding window: closed; cleanup verified/);
    assert.equal(await fs.readFile(path.join(f.root, 'original.txt'), 'utf8'), 'original\n');
  }
});

test('runtime unit verification refuses another PID, missing dependencies, restart or an unlimited duration', async () => {
  const name = 'lb-coding-00000000-0000-0000-0000-000000000001.service';
  const good = { MainPID: String(process.pid), ActiveState: 'active', Transient: 'yes', InvocationID: 'b'.repeat(32),
    BindsTo: 'localbridge-tailscaled.service', After: 'basic.target localbridge-tailscaled.service', Restart: 'no',
    KillMode: 'control-group', RuntimeMaxUSec: '29min 59s' };
  await verifyOwnUnit(name, async () => good);
  for (const patch of [{ MainPID: '1' }, { Transient: 'no' }, { BindsTo: '' }, { After: '' }, { Restart: 'always' },
    { KillMode: 'process' }, { RuntimeMaxUSec: 'infinity' }, { RuntimeMaxUSec: '31min' }])
    await assert.rejects(verifyOwnUnit(name, async () => ({ ...good, ...patch })), /UNIT_UNVERIFIED/);
  await assert.rejects(verifyOwnUnit('localbridge.service', async () => good), /UNIT_INVALID/);
});

test('stop during Funnel startup cannot publish a late offer or leave the project backend running', async t => {
  const f = await fixture(t); let request, stopped = false;
  const options = await f.optionsForRun(undefined, { createFunnel: () => ({
    prepare: async () => {}, start: async () => {
      request = requestCodingControl('stop', f); request.catch(() => {});
      await new Promise(resolve => setTimeout(resolve, 80)); return f.settings.expectedOrigin;
    }, stop: async () => { stopped = true; }, status: () => ({ cleanup: { state: stopped ? 'verified' : 'pending' } })
  }) });
  const report = await runCodingFunnel(options);
  assert.equal((await request).cleanupVerified, true); assert.equal(report.readyReached, undefined);
  assert.equal(report.lifecyclePassed, false); assert.equal(report.local.backendClosed, true);
  assert.equal(report.local.credentialsRemoved, true); assert.equal(report.controlRemoved, true);
  assert.equal((await fs.readdir(f.stateParent)).some(name => name.startsWith('window-')), false);
});

test('lb stop reports unverified coding cleanup but still stops the ordinary mocked service', async t => {
  const f = await fixture(t); f.warn = true; let request;
  const mock = path.join(f.stateParent, 'systemctl'), active = path.join(f.stateParent, 'active');
  await fs.writeFile(active, 'active');
  await fs.writeFile(mock, '#!/bin/sh\ncase "$2" in\nis-active) if test -f "$LB_TEST_ROOT/active"; then echo active; exit 0; fi; echo inactive; exit 3;;\nstop) rm -f "$LB_TEST_ROOT/active"; echo stopped > "$LB_TEST_ROOT/stopped";;\nesac\n', { mode: 0o700 });
  const options = await f.optionsForRun(() => {
    request = execute('bash', [path.resolve(__dirname, '../scripts/lb'), 'stop'], { timeout: 15000,
      env: { ...process.env, LB_SYSTEMCTL: mock, LB_CODING_STATE_DIR: f.stateParent, LB_TEST_ROOT: f.stateParent,
        LB_NODE_DIR: path.dirname(path.dirname(process.execPath)), XDG_STATE_HOME: path.join(f.stateParent, 'ordinary') } });
    request.catch(() => {});
  });
  const report = await runCodingFunnel(options);
  await assert.rejects(request, e => { assert.equal(e.code, 1); assert.match(e.stdout, /cleanup UNVERIFIED/); return true; });
  assert.equal(report.lifecyclePassed, false); assert.equal(report.controlRemoved, false);
  assert.equal(await fs.readFile(path.join(f.stateParent, 'stopped'), 'utf8'), 'stopped\n');
  await assert.rejects(fs.stat(active), { code: 'ENOENT' });
});

test('lb url uses only the active coding offer and status never prints its bearer credential', async t => {
  const f = await fixture(t), mock = path.join(f.stateParent, 'systemctl');
  await fs.writeFile(mock, '#!/bin/sh\necho inactive\nexit 3\n', { mode: 0o700 });
  const env = { ...process.env, LB_SYSTEMCTL: mock, LB_CODING_STATE_DIR: f.stateParent,
    LB_NODE_DIR: path.dirname(path.dirname(process.execPath)), XDG_STATE_HOME: path.join(f.stateParent, 'ordinary') };
  const options = await f.optionsForRun(async context => {
    const bytes = await fs.readFile(context.credentialFile), offer = JSON.parse(bytes);
    const token = new URL(offer.mcpUrl).pathname.split('/').pop();
    for (const command of ['url', 'coding-url']) {
      const result = await execute('bash', [path.resolve(__dirname, '../scripts/lb'), command], { env, timeout: 10000 });
      assert.ok(result.stdout.trim() === offer.mcpUrl, 'private URL mismatch (value redacted)');
    }
    for (const command of ['status', 'coding-status']) {
      const status = await execute('bash', [path.resolve(__dirname, '../scripts/lb'), command], { env, timeout: 10000 });
      assert.match(status.stdout, /coding window: external-ready/); assert.equal(status.stdout.includes(token), false);
      assert.ok(status.stdout.includes(JSON.stringify(f.root))); assert.ok(status.stdout.includes(offer.until));
    }
    await fs.writeFile(context.credentialFile, JSON.stringify({ ...offer, mcpUrl: 'https://other.invalid/mcp/' + token }), { mode: 0o600 });
    await assert.rejects(codingUrl(f), /URL_UNTRUSTED/);
    await fs.writeFile(context.credentialFile, bytes);
    context.stop('completed');
  });
  const report = await runCodingFunnel(options);
  assert.equal(report.lifecyclePassed, true, JSON.stringify(report));
  await assert.rejects(codingUrl(f), /URL_NOT_READY/);
  await assert.rejects(execute('bash', [path.resolve(__dirname, '../scripts/lb'), 'coding-url'], { env, timeout: 10000 }), error => {
    assert.equal(error.code, 1); assert.equal(error.stdout, ''); return true;
  });
});

test('lb coding-stop waits for its real local controller cleanup without touching the ordinary service', async t => {
  const f = await fixture(t); let request;
  const options = await f.optionsForRun(() => {
    request = execute('bash', [path.resolve(__dirname, '../scripts/lb'), 'coding-stop'], { timeout: 15000,
      env: { ...process.env, LB_SYSTEMCTL: '/missing-systemctl-must-not-be-called', LB_CODING_STATE_DIR: f.stateParent,
        LB_NODE_DIR: path.dirname(path.dirname(process.execPath)) } });
    request.catch(() => {});
  });
  const report = await runCodingFunnel(options), response = await request;
  assert.equal(report.lifecyclePassed, true, JSON.stringify(report));
  assert.equal(report.local.stopReason, 'stop'); assert.equal(report.controlRemoved, true);
  assert.match(response.stdout, /coding window: closed; cleanup verified/);
  assert.equal(await fs.readFile(path.join(f.root, 'original.txt'), 'utf8'), 'original\n');
});
