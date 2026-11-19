'use strict';
// M-P2-NATIVE-STARTUP-ADAPTER-01: the PRODUCTION systemd startup-abort adapter
// contract, exercised only through local controlled injection. No real systemd
// unit, no real systemctl command, no unit kill. Every show/stop is a recorded
// JS substitute and any unregistered argv shape is refused by the fixture.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { adapterFixture, ROLES } = require('./fixtures/worker-native-startup-adapter-fixture.cjs');
const { createSystemdInstanceDriver } = require('../src/worker-systemd.cjs');
const A = require('../src/worker-native-startup-abort.cjs');
const ORDER = ['guard', 'controller', 'worker'];
const quotaPath = (f, role) => path.join(f.directory, 'native-startup-abort-' + role + '.quota.json');

test('startup abort adapter: the default driver exposes no startup stop contract', async t => {
  const f = await adapterFixture(t);
  for (const name of ['startupIdentity', 'abortStartupUnit', 'observeStartupAbort']) {
    assert.equal(typeof f.plain[name], 'undefined', name + ': absent by default');
    assert.equal(typeof f.adapter[name], 'function', name + ': explicit opt-in only');
  }
  await assert.rejects(f.plain.stop({}, {}), /WORKER_SYSTEMD_STOP_DISABLED/);
  await assert.rejects(f.adapter.stop({}, {}), /WORKER_SYSTEMD_STOP_DISABLED/, 'the startup adapter never opens allowStop');
  assert.equal(typeof f.adapter.stopTerminal, 'undefined', 'the startup adapter never creates an E2 stop authority');
  for (const extra of [{ startupAbortAdapter: 'yes' }, { startupAbortCommand: null }, { startupAbortQuery: null },
    { startupAbortCommand: f.command, startupAbortAdapter: true, startupAbortQuery: null }])
    assert.throws(() => createSystemdInstanceDriver({ registry: f.registry, command: f.command,
      readText: f.adapterReadText, readdir: f.adapterReaddir, ...extra }), /OPTIONS_INVALID/);
  assert.equal(f.stops.length, 0);
  assert.equal(f.calls.length, 0);
});

test('startup abort adapter: identity binds two independent show snapshots to a real process identity', async t => {
  const f = await adapterFixture(t); f.armAll();
  const unit = f.units.worker, s = f.state(unit), id = await f.identity(unit);
  assert.equal(id.unit, unit);
  assert.equal(id.absent, false);
  assert.equal(id.snapshotsMatch, true);
  assert.equal(id.evidence, 'startup-independent-show-and-process-identity');
  assert.equal(id.expected.invocationId, s.props.InvocationID);
  assert.equal(id.expected.processIdentity.pid, s.pid);
  assert.equal(id.expected.processIdentity.startTime, s.startTime);
  assert.equal(id.expected.processIdentity.bootId, f.registry.context.bootId);
  assert.equal(id.expected.controlGroup, s.controlGroup);
  assert.equal(id.expected.managerHierarchy, 'unified-v2');
  assert.equal(id.expected.killMode, 'control-group');
  assert.equal(f.showIndex.get(unit), 2, 'two independent show snapshots, no shortcut');
  assert.equal(f.stops.length, 0, 'identity probing never submits a stop');
  assert.equal(f.calls.every(c => c.args[1] === 'show'), true);
});

test('startup abort adapter: the real v245 implicit root-slice Requires is accepted without widening the policy', async t => {
  const f = await adapterFixture(t); f.armAll();
  const unit = f.units.worker, s = f.state(unit);
  assert.equal(s.props.Requires, '-.slice basic.target', 'fixture mirrors the real systemd v245 snapshot');
  const id = await f.identity(unit);
  assert.equal(id.absent, false);
  assert.equal(id.expected.invocationId, s.props.InvocationID);
  assert.equal(f.stops.length, 0, 'identity probing never submits a stop');
});

for (const [name, requires] of [
  ['an extra service', '-.slice basic.target localbridge.service'],
  ['an arbitrary slice', '-.slice basic.target attacker.slice'],
  ['an unknown target', 'unknown.target']
]) test(`startup abort adapter: Requires with ${name} refuses identity before any stop`, async t => {
  const f = await adapterFixture(t); f.armAll();
  f.state(f.units.controller).props.Requires = requires;
  await assert.rejects(f.identity(f.units.controller), /WORKER_SYSTEMD_POLICY_UNVERIFIED/);
  assert.equal(f.stops.length, 0);
});

test('startup abort adapter: an already collected unit is reported absent without any stop', async t => {
  const f = await adapterFixture(t); f.armAll();
  const s = f.state(f.units.worker);
  s.gone = true; s.alive = false;
  s.props = { ...s.props, LoadState: 'not-found', ActiveState: 'inactive',
    MainPID: '0', InvocationID: '', ControlGroup: '' };
  const id = await f.identity(f.units.worker);
  assert.equal(id.absent, true);
  assert.equal(id.snapshotsMatch, true);
  assert.equal(id.evidence, 'startup-unit-absent');
  assert.equal(id.expected, undefined);
  assert.equal(f.stops.length, 0);
});

test('startup abort adapter: no permit or a forged unit never produces an identity', async t => {
  const f = await adapterFixture(t); f.armAll();
  await assert.rejects(f.adapter.startupIdentity(f.units.worker, {}), /WORKER_SYSTEMD_STARTUP_IDENTITY_UNVERIFIED/);
  await assert.rejects(f.adapter.startupIdentity(42, { permit: f.permit }), /WORKER_SYSTEMD_STARTUP_IDENTITY_UNVERIFIED/);
  assert.equal(f.calls.length, 0);
  assert.equal(f.stops.length, 0);
});

for (const [name, mutate] of [
  ['self PID', p => { p.MainPID = String(process.pid); }],
  ['forged InvocationID', p => { p.InvocationID = 'forged'; }],
  ['foreign control group', p => { p.ControlGroup = '/foreign.slice/' + p.Id; }],
  ['zero MainPID', p => { p.MainPID = '0'; }]
]) test(`startup abort adapter: ${name} refuses identity before any stop`, async t => {
  const f = await adapterFixture(t); f.armAll();
  mutate(f.state(f.units.controller).props);
  await assert.rejects(f.identity(f.units.controller), /WORKER_SYSTEMD/);
  assert.equal(f.stops.length, 0);
});

test('startup abort adapter: changed show snapshots refuse identity', async t => {
  const f = await adapterFixture(t); f.armAll();
  f.onShow = (unit, index, payload) => index === 2 ? { ...payload, MainPID: '999999' } : payload;
  await assert.rejects(f.identity(f.units.guard), /WORKER_SYSTEMD_SNAPSHOT_CHANGED/);
  assert.equal(f.stops.length, 0);
});

test('startup abort adapter: an owner cgroup overlapping the unit refuses identity', async t => {
  const f = await adapterFixture(t); f.armAll();
  f.ownGroup = f.state(f.units.guard).controlGroup;
  await assert.rejects(f.identity(f.units.guard), /WORKER_SYSTEMD_STARTUP_GROUP_UNVERIFIED/);
  assert.equal(f.stops.length, 0);
});

test('startup abort adapter: one stop submit uses the exact argv and never claims an exit', async t => {
  const f = await adapterFixture(t); f.armAll();
  const unit = f.units.guard, id = await f.identity(unit);
  f.calls.length = 0;
  const answer = await f.adapter.abortStartupUnit(id.expected, { permit: f.permit });
  assert.deepEqual(answer, { matched: true, submitted: true, acknowledged: true, stopped: false,
    evidence: 'startup-abort-submission-only' });
  assert.deepEqual(f.stops, [unit]);
  const stop = f.calls.find(c => c.args[1] === '--no-block');
  assert.deepEqual(stop.args, ['--user', '--no-block', 'stop', unit]);
  assert.equal(stop.maxBuffer, 4096);
  assert.ok(stop.timeout > 0 && stop.timeout <= 1000);
  assert.equal(f.calls.filter(c => c.args[1] === '--no-block').length, 1);
  assert.equal(f.calls.filter(c => c.args[1] === 'show').length, 2, 'two generation snapshots before the submit');
  assert.equal((await A.verifyStartupAbort(f.registry, f.permit, id.expected, 'stop')).role, 'guard');
});

for (const [name, mutate] of [
  ['InvocationID', p => { p.InvocationID = 'f'.repeat(32); }],
  ['ControlGroup', p => { p.ControlGroup = p.ControlGroup + '-other'; }],
  ['MainPID', p => { p.MainPID = '999999'; }]
]) test(`startup abort adapter: generation change in ${name} refuses the stop`, async t => {
  const f = await adapterFixture(t); f.armAll();
  const id = await f.identity(f.units.controller);
  mutate(f.state(f.units.controller).props);
  await assert.rejects(f.adapter.abortStartupUnit(id.expected, { permit: f.permit }),
    /WORKER_SYSTEMD_GENERATION_CHANGED/);
  assert.equal(f.stops.length, 0);
});

test('startup abort adapter: changed generation snapshots refuse the stop', async t => {
  const f = await adapterFixture(t); f.armAll();
  const id = await f.identity(f.units.worker);
  f.onShow = (unit, index, payload) => index === 4 ? { ...payload, ActiveState: 'deactivating' } : payload;
  await assert.rejects(f.adapter.abortStartupUnit(id.expected, { permit: f.permit }),
    /WORKER_SYSTEMD_SNAPSHOT_CHANGED/);
  assert.equal(f.stops.length, 0);
});

for (const [name, hook] of [
  ['nonzero exit', () => ({ stdout: '', stderr: '', exitCode: 1 })],
  ['oversized output', () => ({ stdout: 'x'.repeat(4097), stderr: '' })],
  ['missing answer', () => null],
  ['thrown command', () => { throw new Error('LOST_ACK'); }]
]) test(`startup abort adapter: ${name} is an uncertain submit, never a verified stop`, async t => {
  const f = await adapterFixture(t); f.armAll();
  const id = await f.identity(f.units.guard);
  f.onStop = hook;
  await assert.rejects(f.adapter.abortStartupUnit(id.expected, { permit: f.permit }),
    /WORKER_SYSTEMD_STOP_UNCERTAIN/);
  assert.equal(f.stops.length, 1, 'the quota-claimed command may already have been submitted');
  assert.equal(f.state(f.units.guard).gone, false, 'no fabricated unit absence');
});

test('startup abort adapter: an E2-formed registry keeps its structured refusal code through operation()', async t => {
  const f = await adapterFixture(t); f.armAll();
  const id = await f.identity(f.units.guard);
  await f.writeE2('terminal-offer-v1.json');
  await assert.rejects(f.adapter.abortStartupUnit(id.expected, { permit: f.permit }),
    { code: 'WORKER_STARTUP_ABORT_E2_FORMED' });
  assert.equal(f.stops.length, 0);
  await assert.rejects(f.adapter.observeStartupAbort(id.expected, {}), /WORKER_SYSTEMD_STARTUP_IDENTITY_UNVERIFIED/);
});

test('startup abort adapter: independent exit observation distinguishes absent, residual and replaced units', async t => {
  const f = await adapterFixture(t); f.armAll();
  const unit = f.units.controller, id = await f.identity(unit);
  await f.adapter.abortStartupUnit(id.expected, { permit: f.permit });
  const clean = await f.adapter.observeStartupAbort(id.expected, { permit: f.permit });
  assert.equal(clean.processGone, true);
  assert.equal(clean.groupEmpty, true);
  assert.equal(clean.identityMatched, true);
  assert.equal(clean.snapshotsMatch, true);
  assert.equal(clean.unitAbsent, true);
  assert.equal(clean.evidence, 'startup-abort-independent-exit-observation');
  f.state(unit).alive = true;
  const live = await f.adapter.observeStartupAbort(id.expected, { permit: f.permit });
  assert.equal(live.processGone, false, 'a surviving original PID is never an exit proof');
  f.state(unit).alive = false; f.state(unit).residual = true;
  const residual = await f.adapter.observeStartupAbort(id.expected, { permit: f.permit });
  assert.equal(residual.processGone, true);
  assert.equal(residual.groupEmpty, false, 'a non-empty original cgroup is never an exit proof');
  f.state(unit).residual = false; f.state(unit).gone = false;
  f.onShow = (u, index, payload) => ({ ...payload, LoadState: 'loaded', InvocationID: 'a'.repeat(32),
    MainPID: '999999', ControlGroup: f.state(u).controlGroup });
  const replaced = await f.adapter.observeStartupAbort(id.expected, { permit: f.permit });
  assert.equal(replaced.identityMatched, false, 'a replacement invocation is never adopted');
  assert.equal(f.stops.length, 1, 'observation is strictly read-only');
});

test('startup abort adapter: end-to-end freeze submits each registered role exactly once', async t => {
  const f = await adapterFixture(t); f.armAll();
  const result = await f.runAdapter();
  assert.equal(result.cleanupVerified, true);
  assert.equal(result.evidencePersisted, true);
  assert.equal(result.withinWindow, true);
  assert.equal(result.unverifiedTargets, 0);
  assert.equal(result.stopSubmitted, true);
  assert.equal(result.processGone, true);
  assert.equal(result.groupEmpty, true);
  assert.equal(result.deploymentReady, false);
  assert.equal(result.atomicSystemdStop, false);
  assert.deepEqual(result.roles.map(r => r.role), ORDER);
  assert.ok(result.roles.every(r => r.outcome === 'exit-verified' && r.identityVerified && r.quotaClaimed && r.stopSubmitted && r.stopAck));
  assert.deepEqual(f.stops, ORDER.map(role => f.units[role]));
  assert.equal(f.calls.filter(c => c.args[1] === '--no-block').length, ROLES.length);
  for (const role of ROLES) {
    const quota = await f.quota(role);
    assert.equal(quota.unit, f.units[role]);
    assert.equal(quota.deploymentReady, false);
    assert.equal((await fs.stat(quotaPath(f, role))).mode & 0o777, 0o600);
  }
  assert.equal((await fs.stat(path.join(f.directory, A.RESULT))).mode & 0o777, 0o600);
  assert.equal(await f.runAdapter(), result, 'repetition returns cached evidence');
  assert.equal(f.stops.length, ROLES.length, 'no replay');
});

test('startup abort adapter: an expired window never reaches the adapter at all', async t => {
  const f = await adapterFixture(t); f.armAll();
  f.clock.advance(45000);
  const result = await f.runAdapter();
  assert.equal(result.windowExpiredAtFreeze, true);
  assert.equal(result.withinWindow, false);
  assert.equal(result.cleanupVerified, false);
  assert.equal(result.stopSubmitted, false);
  assert.ok(result.roles.every(r => r.outcome === 'frozen-window-expired'));
  assert.equal(f.calls.length, 0, 'no show and no stop past W');
  assert.equal(f.stops.length, 0);
  for (const role of ROLES) assert.equal(await f.quota(role), null);
});

test('startup abort adapter: an E2 offer during startup keeps the refusal and spends no quota', async t => {
  const f = await adapterFixture(t); f.armAll();
  await f.writeE2('terminal-claim-v1.json');
  const result = await f.runAdapter();
  assert.ok(result.roles.every(r => r.outcome === 'frozen-refused' && r.refusal === 'WORKER_STARTUP_ABORT_E2_FORMED'));
  assert.equal(result.stopSubmitted, false);
  assert.equal(f.stops.length, 0);
  assert.equal(f.calls.every(c => c.args[1] === 'show'), true);
  for (const role of ROLES) assert.equal(await f.quota(role), null);
});

test('startup abort adapter: an uncertain stop keeps unknown and never replays', async t => {
  const f = await adapterFixture(t); f.armAll();
  f.onStop = () => { throw new Error('LOST_ACK'); };
  const result = await f.runAdapter();
  assert.ok(result.roles.every(r => r.outcome === 'unknown' && r.refusal === 'WORKER_SYSTEMD_STOP_UNCERTAIN' && r.quotaClaimed));
  assert.equal(result.cleanupVerified, false);
  assert.equal(result.stopSubmitted, false);
  assert.equal(result.evidencePersisted, true);
  assert.equal(f.stops.length, ROLES.length, 'one consumed submit per role, no retry');
  assert.equal(await f.runAdapter(), result);
  assert.equal(f.stops.length, ROLES.length);
});

test('startup abort adapter: no production entry opts into a real startup stop', async () => {
  const directory = path.join(__dirname, '..', 'src');
  const files = (await fs.readdir(directory)).filter(name => name.endsWith('.cjs'));
  const enabled = [];
  for (const name of files) {
    const body = await fs.readFile(path.join(directory, name), 'utf8');
    if (/startupAbortAdapter\s*:\s*true/.test(body)) enabled.push(name);
  }
  assert.deepEqual(enabled, [], 'only an explicitly injected harness may arm a startup stop');
});

test('startup abort adapter: a residual original cgroup downgrades to stop-submitted', async t => {
  const f = await adapterFixture(t); f.armAll();
  f.afterStop = s => { s.residual = true; };
  const result = await f.runAdapter();
  assert.ok(result.roles.every(r => r.outcome === 'stop-submitted' && r.stopSubmitted && r.processGone && !r.groupEmpty));
  assert.equal(result.groupEmpty, false);
  assert.equal(result.cleanupVerified, false);
  assert.equal(result.unverifiedTargets, ROLES.length);
  assert.equal(result.evidencePersisted, true);
  assert.equal(f.stops.length, ROLES.length);
});
