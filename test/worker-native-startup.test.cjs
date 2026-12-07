'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { createNativeStartup } = require('../src/worker-native-startup.cjs');
const { REGISTRATION_POLICY, LIR1_REGISTRATION_POLICY, RELEASE_COORDINATION, matchesRequests, commitRecord } = require('../src/worker-registration-policy.cjs');
const crypto = require('node:crypto');
const { createInstanceManager } = require('../src/worker-instances.cjs');
for (const hierarchy of ['systemd-v1', 'unified-v2']) test(`native startup: ${hierarchy} explicit v3 empty registry reaches genuine registration without READY, admission or status-journal mutation`, async t => {
  const f = await startupFixture(t, hierarchy), startup = f.startup({ registrationPolicy: REGISTRATION_POLICY }), result = await startup.start();
  assert.equal(result.status, 'verified', JSON.stringify({ result,
    refusals: Object.fromEntries(Object.entries(f.children).map(([role, child]) => [role, child.diagnostic()])) })); assert.equal(result.startupRegisteredVerified, true);
  assert.deepEqual(f.calls, ['worker', 'controller', 'guard']); assert.deepEqual(result.attempted, f.calls);
  assert.deepEqual(result.queueAcknowledged, { worker: true, controller: true, guard: true });
  assert.deepEqual(result.bound, { worker: true, controller: true, guard: true });
  for (const flag of ['readyNotificationSent', 'controllerAdmitted', 'cleanupVerified', 'deploymentReady']) assert.equal(result[flag], false);
  const status = await f.registry.read('launch-status.json'); assert.equal(status.phase, 'registering'); assert.equal('attempted' in status, false);
  assert.equal((await f.registry.inspect()).entries.length, 3); assert.equal(await f.registry.read('lease.json'), null);
  for (const role of ['controller', 'guard']) {
    assert.equal((await f.info(role)).registrationState, 'registered');
    assert.equal((await f.registry.read('native-' + role + '-request.json')).version, 3);
  }
  assert.equal((await f.info('worker')).runtimeInstanceId, f.context.workerRuntimeInstanceId);
  await assert.rejects(createInstanceManager({ registry: f.registry, driver: f.driver }).acquire(status.generations), /STARTUP_INCOMPLETE/);
  await assert.rejects(startup.start(), /ALREADY_USED/);
  for (const role of f.calls) assert.equal((await fs.stat(path.join(f.directory, 'native-start-' + role + '-attempt.json'))).mode & 0o777, 0o600);
  assert.ok(!JSON.stringify(result).includes(f.workspace.token));
});
test('native startup: no default executor or forged native driver can claim an owner', async t => {
  const f = await startupFixture(t);
  assert.throws(() => createNativeStartup({ registry: f.registry, driver: f.driver }), /OPTIONS_INVALID/);
  assert.throws(() => createNativeStartup({ registry: f.registry, driver: {}, command: f.command }), /OPTIONS_INVALID/);
  assert.equal(await f.registry.read('launch-owner.json'), null); assert.equal(f.calls.length, 0);
});
test('native startup: an old ledger or unknown lease refuses before owner creation and preserves the evidence', async t => {
  for (const kind of ['ledger', 'lease']) {
    const f = await startupFixture(t);
    let lock;
    if (kind === 'ledger') await f.registry.allocate('worker'); else lock = await f.registry.lock('execution');
    const result = await f.startup().start(); assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'preflight');
    assert.equal(f.calls.length, 0); assert.equal(await f.registry.read('launch-owner.json'), null);
    if (lock) assert.deepEqual(await f.registry.read('lease.json'), lock);
  }
});
for (const duration of [-1, 2000]) test(`native startup: ${duration}ms authorization cannot dispatch a role`, async t => {
  const f = await startupFixture(t, 'unified-v2', duration), result = await f.startup().start();
  assert.equal(result.status, 'unverified'); assert.equal(f.calls.length, 0); assert.equal(await f.registry.read('launch-owner.json'), null);
});
test('native startup: queue acknowledgement without an entered process never binds, registers or dispatches another role', async t => {
  const f = await startupFixture(t); f.beforeSubmit = () => ({ stdout: '', stderr: '' });
  const startup = f.startup(), result = await startup.start();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'entry-worker');
  assert.deepEqual(result.queueAcknowledged, { worker: true }); assert.deepEqual(f.calls, ['worker']);
  assert.equal((await f.registry.inspect()).entries.every(e => e.state === 'reserved'), true);
  assert.equal(await f.registry.read('native-registration-request.json'), null);
  await assert.rejects(startup.start(), /ALREADY_USED/);
});
test('native startup: a lost worker submission reply remains unknown even when the original process becomes reachable', async t => {
  const f = await startupFixture(t); f.afterSubmit = async role => { if (role === 'worker') { await f.children.worker.ready; throw new Error(f.workspace.token); } };
  const result = await f.startup().start(); assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'submit-worker');
  assert.deepEqual(result.queueAcknowledged, { worker: 'unknown' }); assert.deepEqual(f.calls, ['worker']);
  await f.children.worker.ready; assert.equal((await f.info('worker')).runtimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.ok(!JSON.stringify(result).includes(f.workspace.token)); assert.equal(result.cleanupVerified, false);
});
test('native startup: failed guard submission preserves the worker and controller, without guessed cleanup or replay', async t => {
  const f = await startupFixture(t); f.beforeSubmit = role => { if (role === 'guard') throw new Error('refused'); };
  const result = await f.startup().start(); assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'submit-guard');
  assert.deepEqual(f.calls, ['worker', 'controller', 'guard']); assert.equal(result.bound.worker, true);
  assert.equal((await f.info('controller')).bindingState, 'reserved'); assert.equal((await f.info('worker')).runtimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.equal(result.cleanupVerified, false); assert.equal(await f.registry.read('bootstrap-complete.json'), null);
});
// DEV-COLLECT, 证据等级：本机受控注入（injected systemd-run / systemctl），非真实 systemd unit。
// M3 真实证据只覆盖隔离合成角色退出后的 GC，不覆盖生产启动身份发现阶段。
test('DEV-COLLECT: all three roles dispatch exactly one --collect as an option before the separator', async t => {
  const f = await startupFixture(t), submitted = [];
  f.beforeSubmit = (role, args) => { submitted.push({ role, args }); };
  const result = await f.startup().start();
  assert.equal(result.status, 'verified', JSON.stringify({ result,
    refusals: Object.fromEntries(Object.entries(f.children).map(([role, child]) => [role, child.diagnostic()])) }));
  assert.deepEqual(submitted.map(s => s.role), ['worker', 'controller', 'guard']);
  const ledger = await f.registry.inspect();
  for (const { role, args } of submitted) {
    assert.equal(args[0], '--user', role + ': --user stays first');
    assert.equal(args[1], '--collect', role + ': --collect is one systemd-run option');
    assert.equal(args.filter(a => a === '--collect').length, 1, role + ': exactly one --collect');
    const separator = args.indexOf('--');
    assert.ok(separator > 1, role + ': separator still follows all options');
    assert.ok(!args.slice(separator + 1).includes('--collect'), role + ': never a command argument');
    assert.equal(args[separator + 1], process.execPath, role + ': execution target unchanged');
    assert.ok(args.includes('--unit=' + ledger.entries.find(e => e.role === role).unit), role + ': UUID-derived unit unchanged');
    assert.ok(args.includes('--property=KillMode=control-group') && args.includes('--property=NoNewPrivileges=yes') &&
      args.includes('--property=UMask=0077') && args.some(a => a.startsWith('--property=RuntimeMaxSec=')), role + ': staged properties unchanged');
  }
});
test('DEV-COLLECT: early-GC not-found during worker discovery stays unverified without replay or fabricated READY', async t => {
  const f = await startupFixture(t);
  f.beforeQuery = role => {
    if (role === 'worker') Object.assign(f.props.worker, { LoadState: 'not-found', ActiveState: 'inactive',
      InvocationID: '', MainPID: '0', ControlGroup: '' });
  };
  const startup = f.startup(), result = await startup.start();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'worker-readiness');
  assert.equal(result.startupRegisteredVerified, false); assert.equal(result.readyNotificationSent, false);
  assert.equal(result.cleanupVerified, false); assert.equal(result.deploymentReady, false);
  assert.equal(result.bound.worker, 'unknown');
  assert.deepEqual(f.calls, ['worker'], 'no controller/guard dispatch, no reconstruction or retry');
  assert.equal(await f.registry.read('bootstrap-complete.json'), null);
  assert.equal(await f.registry.read('native-registration-request.json'), null);
  await assert.rejects(startup.start(), /ALREADY_USED/);
  assert.deepEqual(f.calls, ['worker']);
});
test('native startup: wrong worker PID refuses discovery before controls are submitted', async t => {
  const f = await startupFixture(t); f.beforeQuery = role => { if (role === 'worker') f.props.worker.MainPID = String(process.pid); };
  const result = await f.startup().start(); assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'worker-readiness');
  assert.deepEqual(f.calls, ['worker']); assert.equal(await f.registry.read('native-registration-request.json'), null);
});
test('native startup: wrong guard phase prevents group binding and cannot become accepted startup', async t => {
  const f = await startupFixture(t); f.beforeQuery = role => { if (role === 'guard') { f.props.guard.ActiveState = 'active'; f.props.guard.SubState = 'running'; } };
  const result = await f.startup().start(); assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'pair-binding');
  assert.equal(await f.registry.read('native-registration-request.json'), null); assert.equal(result.bound.worker, true);
  assert.equal((await f.registry.inspect()).entries.filter(e => e.state === 'bound').length, 1);
});
test('native startup: root replacement after controller dispatch prevents every later submission', async t => {
  const f = await startupFixture(t); f.afterSubmit = async role => { if (role === 'controller') { await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 }); } };
  const result = await f.startup().start(); assert.equal(result.status, 'unverified'); assert.deepEqual(f.calls, ['worker', 'controller']);
  assert.equal(result.cleanupVerified, false); assert.equal(await f.registry.read('bootstrap-complete.json'), null);
});
test('native startup: competing composers have one owner and dispatch each fixed role at most once', async t => {
  const f = await startupFixture(t), results = await Promise.all([
    f.startup({ registrationPublicationCoordination: true }).start(),
    f.startup({ registrationPublicationCoordination: true }).start()
  ]);
  assert.equal(results.filter(r => r.status === 'verified').length, 1, JSON.stringify(results));
  assert.deepEqual(f.calls, ['worker', 'controller', 'guard']);
  const original = await f.registry.read('launch-owner.json'), replay = await f.startup().start();
  assert.equal(replay.status, 'unverified'); assert.deepEqual(await f.registry.read('launch-owner.json'), original); assert.equal(f.calls.length, 3);
});
test('PR1: explicit startup selects v4 for both roles and read-only event review accepts bound v2 evidence', async t => {
  const { IR1_REGISTRATION_POLICY } = require('../src/worker-registration-policy.cjs');
  const { createEventReadinessReview } = require('../src/worker-event-readiness.cjs');
  const f = await startupFixture(t), result = await f.startup({ registrationPolicy: IR1_REGISTRATION_POLICY }).start();
  assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: Object.fromEntries(Object.entries(f.children).map(([r, c]) => [r, c.diagnostic()])) }));
  for (const role of ['controller', 'guard']) assert.equal((await f.registry.read('native-' + role + '-request.json')).version, 4);
  const review = await createEventReadinessReview({ registry: f.registry, driver: f.driver }).inspect();
  assert.equal(review.status, 'verified'); assert.equal(review.eventExecutionAllowed, false);
  assert.equal(review.controllerAdmissionAllowed, false); assert.equal(review.readyNotificationAllowed, false);
});

test('PR1: invalid local policy cannot create an owner or dispatch anything', async t => {
  const f = await startupFixture(t);
  for (const registrationPolicy of [null, true, 'unknown', '__proto__'])
    assert.throws(() => f.startup({ registrationPolicy }), /OPTIONS_INVALID/);
  assert.equal(f.calls.length, 0); assert.equal(await f.registry.read('launch-owner.json'), null);
});

test('PR2: explicit startup selects v5 for both roles and read-only event review accepts bound v3 evidence', async t => {
  const { LIR1_REGISTRATION_POLICY } = require('../src/worker-registration-policy.cjs');
  const { createEventReadinessReview } = require('../src/worker-event-readiness.cjs');
  const f = await startupFixture(t), result = await f.startup({ registrationPolicy: LIR1_REGISTRATION_POLICY }).start();
  assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: Object.fromEntries(Object.entries(f.children).map(([r, c]) => [r, c.diagnostic()])) }));
  for (const role of ['controller', 'guard']) assert.equal((await f.registry.read('native-' + role + '-request.json')).version, 5);
  const review = await createEventReadinessReview({ registry: f.registry, driver: f.driver }).inspect();
  assert.equal(review.status, 'verified'); assert.equal(review.eventExecutionAllowed, false);
  assert.equal(review.controllerAdmissionAllowed, false); assert.equal(review.readyNotificationAllowed, false);
});

for (const [hierarchy, options] of [['systemd-v1', {}], ['unified-v2', { registrationPolicy: undefined }]])
  test(`native startup default: ${hierarchy} omitted/undefined selects v5 with original identity-bound proofs`, async t => {
    const f = await startupFixture(t, hierarchy), result = await f.startup(options).start();
    assert.equal(result.status, 'verified', JSON.stringify(result));
    const specs = {};
    for (const role of ['controller', 'guard']) {
      specs[role] = await f.registry.read('native-' + role + '-request.json');
      assert.equal(specs[role].version, 5); assert.equal(specs[role].registrationPolicy, LIR1_REGISTRATION_POLICY);
      assert.equal(specs[role].releaseCoordination, RELEASE_COORDINATION);
      assert.deepEqual(specs[role].context, f.context);
      assert.deepEqual(specs[role].owner, await f.registry.read('launch-owner.json'));
      assert.equal(specs[role].owner.clockAnchor.deadline, f.context.deadline);
      assert.equal((await f.info(role)).registrationState, 'registered');
    }
    const record = await f.registry.read('native-registration-request.json');
    assert.equal(record.version, 3); assert.equal(record.registrationPolicy, LIR1_REGISTRATION_POLICY);
    assert.equal(matchesRequests(record, specs), true);
    const altered = structuredClone(specs); altered.guard.registrationPolicy = REGISTRATION_POLICY;
    assert.equal(matchesRequests(record, altered), false);
    altered.guard = structuredClone(specs.guard); altered.guard.owner.owner.startTime = '1';
    assert.equal(matchesRequests(record, altered), false);
    const proof = await f.registry.read('bootstrap-complete.json');
    const digest = crypto.createHash('sha256').update(JSON.stringify(proof)).digest('hex');
    assert.deepEqual(await f.registry.read('native-registration-commit.json'), commitRecord(record, digest));
    for (const flag of ['readyNotificationSent', 'controllerAdmitted', 'cleanupVerified', 'deploymentReady']) assert.equal(result[flag], false);
    assert.equal(await f.registry.read('lease.json'), null);
    assert.equal(REGISTRATION_POLICY, 'registration-readonly-v1');
  });

test('native startup: timely ACK survives slow outcome persistence without granting entry', async t => {
  const f = await startupFixture(t);
  f.beforeSubmit = () => ({ stdout: '', stderr: '' });
  const open = fs.open;
  let delayed = false;
  t.mock.method(fs, 'open', async (file, ...args) => {
    if (file === path.join(f.directory, 'native-worker-outcome.json') && !delayed) {
      delayed = true;
      await new Promise(resolve => setTimeout(resolve, 4100));
    }
    return open(file, ...args);
  });
  const result = await f.startup().start();
  assert.equal(delayed, true);
  assert.equal(result.failureStage, 'entry-worker');
  assert.deepEqual(result.queueAcknowledged, { worker: true });
  assert.deepEqual(f.calls, ['worker']);
  assert.equal(result.bound.worker, false);
  assert.equal(result.startupRegisteredVerified, false);
  assert.equal(await f.registry.read('native-worker-entered.json'), null);
});

test('native startup: a durable ACK cannot accept a revoked workspace', async t => {
  const f = await startupFixture(t);
  f.beforeSubmit = () => ({ stdout: '', stderr: '' });
  const open = fs.open;
  let revoked = false;
  t.mock.method(fs, 'open', async (file, ...args) => {
    if (file === path.join(f.directory, 'native-worker-outcome.json') && !revoked) {
      revoked = true;
      await fs.rename(f.root, f.root + '-revoked');
      await fs.mkdir(f.root, { mode: 0o700 });
    }
    return open(file, ...args);
  });
  const result = await f.startup().start();
  assert.equal(revoked, true);
  assert.equal((await f.registry.read('native-worker-outcome.json')).status, 'queued');
  assert.equal(result.failureStage, 'submit-worker');
  assert.deepEqual(result.queueAcknowledged, { worker: 'unknown' });
  assert.deepEqual(f.calls, ['worker']);
  assert.equal(result.startupRegisteredVerified, false);
});
