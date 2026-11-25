'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { terminalFixture } = require('./fixtures/worker-terminal-fixture.cjs');
const { createInstanceManager } = require('../src/worker-instances.cjs');
const { prepareTerminalExecution, createTerminalLabDriver } = require('../src/worker-terminal.cjs');
const { readRegisteredEventScope } = require('../src/worker-event-scope.cjs');
const event = (x, reason = 'stop') => ({ eventId: crypto.randomUUID(), executionId: x.executionId, reason });
async function file(f, n) { return JSON.parse(await fs.readFile(path.join(f.directory, n), 'utf8')); }
async function atomic(f, n, value) { const p = path.join(f.directory, n); await fs.writeFile(p + '.test', JSON.stringify(value), { mode: 0o600 }); await fs.rename(p + '.test', p); }
for (const reason of ['stop', 'panic', 'expired', 'revoked']) test(`E2 terminal: ${reason} completes original-role order, keeps E1 denied, and verifies external guard exit`, async t => {
  const f = await terminalFixture(t), x = await f.prepare(), q = event(x, reason);
  await assert.rejects(readRegisteredEventScope(f.registry), /UNVERIFIED/);
  const s = await f.registry.read('launch-status.json');
  await assert.rejects(createInstanceManager({ registry: f.registry, driver: f.driver }).acquire(s.generations), /STARTUP_INCOMPLETE/);
  const r = await x.run(x.permit, q); assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.verified, false); assert.equal(r.readyObserved, true); assert.equal(r.guardExitVerified, false);
  const st = await fs.stat(path.join(f.directory, 'terminal-result-v1.json'));
  assert.deepEqual(await x.run(x.permit, { ...q }), r); assert.deepEqual(await x.query(x.permit, q), r);
  assert.equal((await fs.stat(path.join(f.directory, 'terminal-result-v1.json'))).ino, st.ino);
  await f.children.guard.exited;
  const done = await x.observeClosed(x.permit); assert.equal(done.verified, true, JSON.stringify(done)); assert.equal(done.released, true);
  assert.equal(done.guardExitVerified, true); assert.equal(done.admitted, false); assert.equal(done.deploymentReady, false);
  assert.deepEqual(f.calls, ['notify', 'observe-ready', 'stop-controller', 'stop-worker']);
  assert.equal(await f.registry.read('lease.json'), null); assert.equal((await f.registry.inspect()).execution.state, 'complete');
  assert.equal((await f.registry.inspect()).entries.every(e => e.state === 'retired'), true);
  assert.deepEqual(await x.query(x.permit, q), done);
  for (const n of ['terminal-offer-v1.json', 'terminal-claim-v1.json', 'terminal-result-v1.json', 'terminal-finish-v1.json', 'terminal-closed-v1.json'])
    assert.equal((await fs.stat(path.join(f.directory, n))).mode & 0o777, 0o600);
});
test('E2 terminal: forged permit, old E1 schema, unsupported reason and conflicting event do not acquire new authority', async t => {
  const f = await terminalFixture(t), x = await f.prepare(), q = event(x);
  assert.throws(() => x.run({}, q), /PERMIT_INVALID/);
  await assert.rejects(x.run(x.permit, { ...q, reason: 'controller-exit' }), /INPUT_INVALID/);
  await assert.rejects(x.run(x.permit, { ...q, token: 'SECRET' }), /INPUT_INVALID/);
  await assert.rejects(x.query(x.permit, q), /QUERY_UNVERIFIED/); assert.deepEqual(f.calls, []);
  const r = await x.run(x.permit, q); assert.equal(r.status, 'stopped');
  await assert.rejects(x.run(x.permit, event(x, 'panic')), /EVENT_CONFLICT/);
});
test('E2 terminal: READY observation refusal stops the chain before any service action and retains a lease', async t => {
  const f = await terminalFixture(t), x = await f.prepare(); f.flags.rejectReady = true;
  const q = event(x), r = await x.run(x.permit, q);
  assert.equal(r.status, 'not-started'); assert.equal(r.readyObserved, false); assert.equal(r.actionMayHaveCompleted, false);
  assert.deepEqual(f.calls, ['notify', 'observe-ready'], JSON.stringify(r)); assert.ok(await f.registry.read('lease.json'));
  assert.deepEqual(await x.query(x.permit, q), r); await assert.rejects(x.observeClosed(x.permit), /CLOSED/);
});
for (const role of ['controller', 'worker']) test(`E2 terminal: uncertain ${role} stop never retries or releases the lease`, async t => {
  const f = await terminalFixture(t), x = await f.prepare(); f.flags.ack = r => ({ matched: r !== role });
  const q = event(x), r = await x.run(x.permit, q);
  assert.equal(r.status, 'unknown'); assert.equal(r.actionMayHaveCompleted, true); assert.ok(await f.registry.read('lease.json'));
  const before = [...f.calls]; assert.deepEqual(await x.query(x.permit, q), r); assert.deepEqual(await x.run(x.permit, q), r);
  assert.deepEqual(f.calls, before); if (role === 'controller') assert.ok(!before.includes('stop-worker'));
});
test('E2 terminal: revocation only permits original preauthorized termination, without a new project task', async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  const config = await file(f, 'prototype.json'); config.workspaces[0].enabled = false; config.workspaces[0].write = false; config.workspaces[0].commands = false;
  await atomic(f, 'prototype.json', config);
  const r = await x.run(x.permit, event(x, 'revoked')); assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.deepEqual(f.calls.slice(0, 3), ['notify', 'observe-ready', 'stop-controller']);
  assert.ok(f.calls.length === 3 || f.calls[3] === 'stop-worker');
});
test('E2 terminal: unknown lease at execution remains untouched and cannot become an owned lease', async t => {
  const f = await terminalFixture(t), x = await f.prepare(), lease = await f.registry.lock('execution');
  const r = await x.run(x.permit, event(x)); assert.equal(r.status, 'not-started'); assert.deepEqual(f.calls, []);
  assert.deepEqual(await f.registry.read('lease.json'), lease);
});
for (const which of ['wall', 'mono']) test(`E2 terminal: ${which} rollback refuses actions without changing the original T`, async t => {
  const f = await terminalFixture(t), x = await f.prepare(); f.rollback(which);
  await assert.rejects(x.run(x.permit, event(x)), /CLOCK_CHANGED/); assert.deepEqual(f.calls, []);
});
test('E2 terminal: a fresh public event after T is refused; only prearmed local expiry can trigger cleanup', async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  f.advance(Date.parse(f.context.deadline) - Date.now() + 20);
  await assert.rejects(x.run(x.permit, event(x)), /EXPIRED/);
  const r = await x.expire(x.permit); assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal((await file(f, 'terminal-claim-v1.json')).until <= Date.parse(f.context.deadline) + 60000, true);
});
test('E2 terminal: T+60 cleanup cap rejects local expiry before notification', async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  f.advance(Date.parse(f.context.deadline) - Date.now() + 60001);
  const r = await x.expire(x.permit); assert.equal(r.status, 'not-started'); assert.deepEqual(f.calls, []);
});
test('E2 terminal: native driver and unbranded callbacks are not selected by the lab prototype', async t => {
  const f = await terminalFixture(t);
  assert.throws(() => createTerminalLabDriver(f.nativeDriver), /LAB_DRIVER_REQUIRED/);
  await assert.rejects(prepareTerminalExecution({ registry: f.registry, driver: {}, prepareRoles: f.prepareRoles }), /OPTIONS_INVALID/);
  assert.equal(await f.registry.read('terminal-offer-v1.json'), null);
});
for (const changed of ['root', 'owner', 'proof', 'socket']) test(`E2 terminal: ${changed} replacement refuses before notification`, async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  if (changed === 'root') { await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 }); }
  else if (changed === 'socket') { await fs.rename(path.join(f.directory, 'terminal-guard-v1.sock'), path.join(f.directory, 'saved-socket')); }
  else {
    const name = changed === 'owner' ? 'launch-owner.json' : 'bootstrap-complete.json', v = await file(f, name);
    if (changed === 'owner') v.owner.startTime = '1'; else v.registrationHash = '0'.repeat(64);
    await atomic(f, name, v);
  }
  const r = await x.run(x.permit, event(x)); assert.equal(r.verified, false);
  assert.ok(!f.calls.includes('stop-controller')); assert.ok(!f.calls.includes('stop-worker'));
});
test('E2 terminal: group residue is not guard exit proof and cannot release the lease', async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  assert.equal((await x.run(x.permit, event(x))).status, 'stopped'); await f.children.guard.exited;
  f.flags.snapshot = (role, expected, alive) => ({ unit: alive ? expected : null, processAlive: alive,
    groupEmpty: role === 'guard' ? false : !alive, lastInvocationId: expected.invocationId });
  const r = await x.observeClosed(x.permit); assert.equal(r.status, 'unknown'); assert.equal(r.guardExitVerified, false);
  assert.ok(await f.registry.read('lease.json')); assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
});
test('E2 terminal: result persistence failure preserves claim/lease without reporting completed cleanup', async t => {
  const f = await terminalFixture(t), x = await f.prepare(), original = fs.open;
  fs.open = async (p, ...args) => { if (p === path.join(f.directory, 'terminal-result-v1.json') && typeof args[0] === 'number' && args[0] & require('node:fs').constants.O_CREAT) throw new Error('DISK_FAILURE'); return original(p, ...args); };
  let r;
  try { r = await x.run(x.permit, event(x)); } finally { fs.open = original; }
  assert.equal(r.status, 'unknown'); assert.equal(r.actionMayHaveCompleted, true);
  assert.ok(await f.registry.read('lease.json')); assert.ok(await f.registry.read('terminal-claim-v1.json'));
  assert.equal(await f.registry.read('terminal-result-v1.json'), null); assert.equal(await f.registry.read('terminal-finish-v1.json'), null);
});
test('E2 terminal: late READY observation after budget cannot start stop actions', async t => {
  const f = await terminalFixture(t), x = await f.prepare(); f.flags.ready = () => f.advance(60001);
  const r = await x.run(x.permit, event(x)); assert.equal(r.status, 'not-started');
  assert.deepEqual(f.calls, ['notify', 'observe-ready']); assert.equal(r.readyObserved, false);
});
test('E2 terminal: concurrent event is refused and timed-out action cannot resume the chain', async t => {
  const f = await terminalFixture(t), x = await f.prepare(); let entered, release;
  const waiting = new Promise(resolve => { entered = resolve; });
  f.flags.stop = () => new Promise(resolve => { release = resolve; entered(); });
  const q = event(x), pending = x.run(x.permit, q); await waiting;
  await assert.rejects(x.run(x.permit, q), /QUERY_UNVERIFIED/);
  await assert.rejects(x.run(x.permit, event(x, 'panic')), /EVENT_CONFLICT/);
  const r = await pending; assert.equal(r.status, 'unknown'); assert.ok(await f.registry.read('lease.json'));
  release(); await new Promise(resolve => setTimeout(resolve, 50));
  assert.ok(!f.calls.includes('stop-worker')); assert.equal((await x.query(x.permit, q)).status, 'unknown');
});
test('E2 terminal: T+70 external observation limit never releases an unobserved guard', async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  assert.equal((await x.run(x.permit, event(x))).status, 'stopped'); await f.children.guard.exited;
  f.advance(Date.parse(f.context.deadline) - Date.now() + 70001);
  const r = await x.observeClosed(x.permit); assert.equal(r.verified, false); assert.ok(await f.registry.read('lease.json'));
});
test('E2 terminal: unknown preexisting execution record is never overwritten or adopted', async t => {
  const f = await terminalFixture(t), old = { unowned: true }; await atomic(f, 'terminal-result-v1.json', old);
  await assert.rejects(f.prepare(), /OLD_STATE/); assert.deepEqual(await file(f, 'terminal-result-v1.json'), old); assert.deepEqual(f.calls, []);
});
for (const mode of ['ready', 'publication']) test(`E2 terminal: actual original owner death during ${mode} preserves evidence and never lets a replacement owner execute`, async t => {
  const { fork } = require('node:child_process'), { processIdentity } = require('../src/worker-prototype.cjs');
  const child = fork(path.join(__dirname, 'fixtures/worker-terminal-owner.cjs'), [mode], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  const exited = new Promise(resolve => child.once('exit', resolve)); let info;
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exited;
    if (!info) return;
    for (const expected of info.identities) {
      try { const p = await processIdentity(expected.pid); if (p.bootId === expected.bootId && p.startTime === expected.startTime && !['Z', 'X'].includes(p.state)) process.kill(expected.pid, 'SIGKILL'); } catch (e) { if (!['ENOENT', 'ESRCH'].includes(e.code)) throw e; }
    }
    for (let i = 0; i < 40; i++) {
      const alive = await Promise.all(info.identities.map(async expected => { try { const p = await processIdentity(expected.pid); return p.startTime === expected.startTime && !['Z', 'X'].includes(p.state); } catch { return false; } }));
      if (!alive.some(Boolean)) { await fs.rm(path.dirname(info.directory), { recursive: true, force: true }); return; }
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    throw new Error('TERMINAL_ORPHAN_CLEANUP_UNVERIFIED');
  });
  info = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('OWNER_SETUP_TIMEOUT')), 20000);
    child.once('message', m => { clearTimeout(timer); if (m.kind === 'terminal-owner-ready') resolve(m); else reject(new Error('OWNER_SETUP_FAILED')); });
    child.once('exit', () => { clearTimeout(timer); reject(new Error('OWNER_SETUP_EXIT')); });
  });
  const lease = await fs.readFile(path.join(info.directory, 'lease.json'), 'utf8');
  child.kill('SIGKILL'); await exited; await new Promise(resolve => setTimeout(resolve, 300));
  assert.equal(await fs.readFile(path.join(info.directory, 'lease.json'), 'utf8'), lease);
  if (mode === 'publication') assert.equal(lease, '{'); else assert.equal(JSON.parse(lease).kind, 'terminal-execution');
  for (const name of ['terminal-result-v1.json', 'terminal-finish-v1.json', 'terminal-closed-v1.json'])
    await assert.rejects(fs.lstat(path.join(info.directory, name)), { code: 'ENOENT' });
  for (const role of ['guard', 'controller']) await assert.rejects(fs.lstat(path.join(info.directory, 'terminal-' + role + '-v1.sock')), { code: 'ENOENT' });
});
test('E2 terminal: failed guard notification never reaches readiness observation or stop', async t => {
  const f = await terminalFixture(t), x = await f.prepare(); await f.notifyFailure();
  const q = event(x), r = await x.run(x.permit, q);
  assert.equal(r.status, 'not-started'); assert.equal(r.failureStage, 'notify'); assert.deepEqual(f.calls, ['notify']);
  assert.deepEqual(await x.query(x.permit, q), r); assert.ok(await f.registry.read('lease.json'));
});
for (const record of ['terminal-claim-v1.json', 'terminal-result-v1.json']) test(`E2 terminal: changed ${record} cannot produce a verified finish`, async t => {
  const f = await terminalFixture(t), x = await f.prepare(), q = event(x);
  assert.equal((await x.run(x.permit, q)).status, 'stopped'); await f.children.guard.exited;
  const v = await file(f, record); v.requestHash = '0'.repeat(64); await atomic(f, record, v);
  const r = await x.observeClosed(x.permit); assert.equal(r.verified, false); assert.equal(r.status, 'unknown');
  assert.ok(await f.registry.read('lease.json')); assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
});
test('E2 terminal: lease release failure cannot publish a released completion record', async t => {
  const f = await terminalFixture(t), x = await f.prepare(), q = event(x);
  assert.equal((await x.run(x.permit, q)).status, 'stopped'); await f.children.guard.exited;
  f.registry.unlock = async () => { throw new Error('RELEASE_FAILURE'); };
  const r = await x.observeClosed(x.permit); assert.equal(r.verified, false); assert.ok(await f.registry.read('lease.json'));
  assert.equal((await file(f, 'terminal-finish-v1.json')).released, false);
  assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
});
test('E2 terminal: private RPC rejects bad capability, arbitrary methods and oversized input without actions', async t => {
  const http = require('node:http'), f = await terminalFixture(t), x = await f.prepare(), offer = await file(f, 'terminal-offer-v1.json');
  async function request(capability, text) {
    return new Promise((resolve, reject) => {
      const req = http.request({ socketPath: path.join(f.directory, 'terminal-guard-v1.sock'), path: '/terminal', method: 'POST',
        headers: { authorization: 'Bearer ' + capability, 'content-length': Buffer.byteLength(text) } }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
      req.on('error', () => resolve(0)); req.setTimeout(1500, () => req.destroy()); req.end(text);
    });
  }
  assert.equal(await request('0'.repeat(64), '{}'), 403);
  assert.equal(await request(offer.capability, JSON.stringify({ version: 1, executionId: x.executionId, kind: 'shell', command: 'SECRET' })), 409);
  assert.notEqual(await request(offer.capability, 'x'.repeat(4097)), 200); assert.deepEqual(f.calls, []);
  assert.equal(await f.registry.read('lease.json'), null);
});
test('E2 terminal: lost actual private RPC acknowledgement permits only original-result query without re-notification', async t => {
  const f = await terminalFixture(t), x = await f.prepare(); await f.dropNotifyAck();
  const q = event(x), r = await x.run(x.permit, q);
  assert.equal(r.status, 'not-started'); assert.equal(r.notifyAttempted, true); assert.equal(r.readyObserved, false);
  assert.equal(r.failureStage, 'notify'); assert.deepEqual(f.calls, ['notify']);
  assert.deepEqual(await x.query(x.permit, q), r); assert.deepEqual(await x.run(x.permit, q), r);
  assert.deepEqual(f.calls, ['notify']); assert.ok(await f.registry.read('lease.json'));
});

for (const badMode of [false, true]) {
  test(`NS9: post-notify guard ledger.json LINKS race ${badMode ? 'rejects hostile 0644 replacement' : 'recovers via single strict re-read'}`, async t => {
    const f = await terminalFixture(t), x = await f.prepare();
    const guard = f.children.guard.child;
    let injected = false;
    guard.on('message', m => { if (m?.kind === 'terminal-ledger-race-injected') injected = true; });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('LEDGER_RACE_SET_TIMEOUT')), 2000);
      const onMsg = m => { if (m?.kind === 'terminal-ledger-race-set') { clearTimeout(timer); guard.off('message', onMsg); resolve(); } };
      guard.on('message', onMsg);
      guard.send({ kind: 'terminal-ledger-race', badMode });
    });
    const cfg = await file(f, 'prototype.json');
    cfg.workspaces[0].commands = false;
    await atomic(f, 'prototype.json', cfg);

    const r = await x.run(x.permit, event(x, 'revoked'));
    assert.equal(injected, true);
    if (badMode) {
      assert.equal(r.status, 'unknown', JSON.stringify(r));
      assert.equal(r.failureStage, 'guard-close');
    } else {
      assert.equal(r.status, 'stopped', JSON.stringify(r));
    }
  });
}
