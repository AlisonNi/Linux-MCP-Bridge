'use strict';
// M-P2-NATIVE-STARTUP-ABORT-01 failure matrix. Evidence level: LOCAL CONTROLLED
// INJECTION only. No real systemd unit, systemctl command, process kill, MCP
// exposure or E2 permit is involved; every stop action is a recorded JS
// substitute and every registry artifact is a private 0600 file.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { abortFixture } = require('./fixtures/worker-native-startup-abort-fixture.cjs');
const A = require('../src/worker-native-startup-abort.cjs');
const ROLES = ['worker', 'controller', 'guard'];
const ORDER = ['guard', 'controller', 'worker'];
const E2_FILES = ['terminal-offer-v1.json', 'terminal-claim-v1.json', 'lease.json',
  'terminal-result-v1.json', 'terminal-finish-v1.json', 'terminal-closed-v1.json'];

async function armed(t, options) {
  const f = await abortFixture(t, options);
  f.arm();
  for (const role of ROLES) f.register(role);
  return f;
}
const row = (result, role) => result.roles.find(r => r.role === role);
const quotaPath = (f, role) => path.join(f.directory, 'native-startup-abort-' + role + '.quota.json');

test('startup abort: the permit is an empty frozen capability with a bounded double-clock window', async t => {
  const f = await abortFixture(t);
  assert.equal(A.STARTUP_BUDGET_MS, 45000);
  assert.equal(A.ABSOLUTE_SAFETY_MS, 51000);
  const permit = f.arm();
  assert.deepEqual(Object.keys(permit), []);
  assert.equal(Object.isFrozen(permit), true);
  const state = A.startupAbortState(permit);
  assert.equal(state.exists, true);
  assert.equal(state.armed, true);
  assert.equal(state.released, false);
  assert.equal(state.evidencePersisted, false);
  assert.equal(state.launchId, f.owner.launchId);
  assert.equal(state.T, f.T);
  assert.equal(state.untilWall, f.untilWall);
  assert.equal(state.deadlineWall, Math.min(f.untilWall, f.T, f.origin.wallMs + A.ABSOLUTE_SAFETY_MS));
  assert.equal(state.startBudgetMs, A.STARTUP_BUDGET_MS);
  assert.equal(state.safetyCapMs, A.ABSOLUTE_SAFETY_MS);
  assert.deepEqual(state.targets, []);
  assert.deepEqual(state.consumed, []);
  assert.deepEqual(A.startupAbortState({}), { exists: false, armed: false, released: false });
  for (const extra of [{ untilWall: 'x' }, { untilMono: 1 }, { clock: null },
    { status: { ...f.status, launchId: 'forged' } }, { owner: { ...f.owner, clockAnchor: null } }])
    assert.throws(() => A.issueStartupAbort({ registry: f.registry, owner: f.owner, status: f.status,
      untilWall: f.untilWall, untilMono: f.untilMono, clock: f.clock.now, ...extra }), /ISSUE_INVALID/);
  assert.throws(() => f.register('worker', { generationId: 'forged' }), /TARGET_INVALID/);
  await assert.rejects(A.verifyStartupAbort(f.registry, {}, f.expected(f.units.worker), 'stop'), /PERMIT_INVALID/);
  await assert.rejects(A.verifyStartupAbort(f.registry, permit, f.expected(f.units.worker), 'close'), /PERMIT_INVALID/);
});

test('startup abort: a clean handoff requires verified startup, release and no E2 state', async t => {
  const f = await abortFixture(t), permit = f.arm();
  await assert.rejects(A.assertStartupHandoff(permit), /HANDOFF_REFUSED/);
  A.releaseStartupAbort(permit, 'startup-verified');
  await assert.rejects(A.assertStartupHandoff(permit), /HANDOFF_REFUSED/);
  await f.setState('native-startup-result.json', { version: 1, status: 'unverified' });
  await assert.rejects(A.assertStartupHandoff(permit), /HANDOFF_REFUSED/);
  await f.setState('native-startup-result.json', { version: 1, status: 'verified' });
  assert.equal(await A.assertStartupHandoff(permit), true);
  assert.equal(A.startupAbortState(permit).releaseReason, 'startup-verified');
  assert.equal(A.startupAbortState(permit).armed, false);
  await assert.rejects(f.run(), /PERMIT_INVALID/, 'a handed-off authority never reaches a stop action');
  assert.equal(f.stops.length, 0);
  assert.equal(await f.result(), null);
});

for (const name of E2_FILES) test(`startup abort: ${name} closes the startup/E2 boundary`, async t => {
  const f = await abortFixture(t), permit = f.arm();
  await f.setState('native-startup-result.json', { version: 1, status: 'verified' });
  A.releaseStartupAbort(permit, 'startup-verified');
  await f.writeE2(name);
  await assert.rejects(A.assertStartupHandoff(permit), /E2_FORMED/);
});

test('startup abort: an E2 publication between identity and stop freezes the whole attempt', async t => {
  const f = await armed(t);
  await f.writeE2('terminal-offer-v1.json');
  const result = await f.run();
  assert.ok(result.roles.every(r => r.outcome === 'frozen-refused' && r.refusal === 'WORKER_STARTUP_ABORT_E2_FORMED'));
  assert.equal(result.stopSubmitted, false);
  assert.equal(result.cleanupVerified, false);
  assert.equal(f.stops.length, 0);
  assert.equal(f.identityCalls.length, ROLES.length, 'identity probing itself is read-only');
  for (const role of ROLES) assert.equal(await f.quota(role), null, role + ': no quota spent');
});

test('startup abort: three verified exits persist one private evidence record and three one-shot quotas', async t => {
  const f = await armed(t), result = await f.run();
  assert.equal(result.version, 1);
  assert.equal(result.kind, 'native-startup-abort');
  assert.equal(result.launchId, f.owner.launchId);
  assert.equal(result.frozen, true);
  assert.equal(result.stopSubmitted, true);
  assert.equal(result.processGone, true);
  assert.equal(result.groupEmpty, true);
  assert.equal(result.evidencePersisted, true);
  assert.equal(result.cleanupVerified, true);
  assert.equal(result.unverifiedTargets, 0);
  assert.equal(result.withinWindow, true);
  assert.equal(result.windowExpiredAtFreeze, false);
  assert.equal(result.windowExpiredAtFinish, false);
  assert.equal(result.deploymentReady, false);
  assert.equal(result.atomicSystemdStop, false);
  assert.equal(result.deadlineWall, A.startupAbortState(f.permit).deadlineWall);
  assert.ok(BigInt(result.frozenMonotonicUs) <= BigInt(result.decisionMonotonicUs));
  assert.ok(BigInt(result.decisionMonotonicUs) < BigInt(result.deadlineMonotonicUs));
  assert.deepEqual(result.roles.map(r => r.role), ORDER);
  assert.ok(result.roles.every(r => r.outcome === 'exit-verified' && r.identityVerified && r.quotaClaimed &&
    r.stopSubmitted && r.stopAck && r.processGone && r.groupEmpty && r.identityMatched && r.snapshotsMatch));
  assert.deepEqual(f.stops.map(s => s.unit), ORDER.map(role => f.units[role]));
  assert.equal(f.identityCalls.length, ROLES.length);
  assert.equal(f.observations.length, ROLES.length);
  for (const role of ROLES) {
    const quota = await f.quota(role);
    assert.equal(quota.version, 1);
    assert.equal(quota.launchId, f.owner.launchId);
    assert.equal(quota.generationId, f.generations[role]);
    assert.equal(quota.unit, f.units[role]);
    assert.equal(quota.invocationId, f.expected(f.units[role]).invocationId);
    assert.equal(quota.deploymentReady, false);
    assert.equal((await fs.stat(quotaPath(f, role))).mode & 0o777, 0o600);
  }
  const persisted = await f.result();
  assert.equal(persisted.launchId, result.launchId);
  assert.equal(persisted.cleanupVerified, true);
  assert.equal(persisted.evidencePersisted, false, 'on-disk evidence never self-attests its own persistence');
  assert.equal((await fs.stat(path.join(f.directory, A.RESULT))).mode & 0o777, 0o600);
  assert.equal(await f.run(), result, 'repetition returns the cached frozen result');
  assert.equal(f.stops.length, ROLES.length, 'no second stop on repetition');
});

test('startup abort: without an adapter the failure path only freezes and records', async t => {
  const f = await armed(t), result = await f.run('startup-failed', {});
  assert.equal(result.frozen, true);
  assert.equal(result.stopSubmitted, false);
  assert.equal(result.processGone, false);
  assert.equal(result.groupEmpty, false);
  assert.equal(result.cleanupVerified, false);
  assert.equal(result.unverifiedTargets, ROLES.length);
  assert.equal(result.evidencePersisted, true);
  assert.ok(result.roles.every(r => r.outcome === 'frozen-no-adapter' && !r.identityVerified && !r.quotaClaimed && !r.stopSubmitted));
  assert.equal(f.stops.length, 0);
  assert.equal(f.identityCalls.length, 0);
  for (const role of ROLES) assert.equal(await f.quota(role), null);
});

for (const mode of ['absent', 'unverified']) test(`startup abort: ${mode} identity freezes only that role`, async t => {
  const f = await armed(t);
  f.identityMode[f.units.controller] = mode;
  const result = await f.run();
  assert.equal(row(result, 'controller').outcome, 'frozen-identity-unverified');
  assert.equal(row(result, 'controller').identityVerified, false);
  assert.equal(row(result, 'controller').quotaClaimed, false);
  assert.equal(result.cleanupVerified, false);
  assert.equal(result.unverifiedTargets, 1);
  assert.equal(result.stopSubmitted, true);
  assert.equal(f.stops.length, 2);
  assert.ok(!f.stops.some(s => s.unit === f.units.controller));
  assert.equal(await f.quota('controller'), null);
});

for (const [mode, refusal] of [['lost-ack', null], ['throw', 'WORKER_SYSTEMD_STOP_UNCERTAIN']])
  test(`startup abort: ${mode} keeps an unknown outcome and never replays the stop`, async t => {
    const f = await armed(t);
    f.stopBehavior[f.units.guard] = mode;
    const result = await f.run();
    const guard = row(result, 'guard');
    assert.equal(guard.outcome, 'unknown');
    assert.equal(guard.quotaClaimed, true);
    assert.equal(result.cleanupVerified, false);
    assert.equal(result.unverifiedTargets, 1);
    assert.equal(result.evidencePersisted, true);
    assert.equal(f.stops.filter(s => s.unit === f.units.guard).length, 1);
    if (refusal) {
      assert.equal(guard.refusal, refusal);
      assert.equal(guard.stopSubmitted, false);
      assert.ok(!f.observations.includes(f.units.guard));
    } else assert.equal(guard.stopAck, false);
    assert.equal(await f.run(), result, 'no retry after an uncertain ACK');
    assert.equal(f.stops.filter(s => s.unit === f.units.guard).length, 1);
  });

for (const flag of ['processGone', 'groupEmpty', 'identityMatched', 'snapshotsMatch'])
  test(`startup abort: observation without ${flag} is stop-submitted, never cleanup verified`, async t => {
    const f = await armed(t);
    f.observation[f.units.controller] = { [flag]: false };
    const result = await f.run();
    assert.equal(row(result, 'controller').outcome, 'stop-submitted');
    assert.equal(row(result, 'controller').stopSubmitted, true);
    assert.equal(result.cleanupVerified, false);
    assert.equal(result.unverifiedTargets, 1);
    assert.equal(row(result, 'controller')[flag], false);
    if (flag === 'processGone' || flag === 'groupEmpty') assert.equal(result[flag], false);
  });

test('startup abort: pinned ownership/state mutation refuses every stop without spending quota', async t => {
  const f = await armed(t);
  await f.setState('launch-status.json', { ...f.status, generations: { ...f.generations, worker: 'changed' } });
  const result = await f.run();
  assert.ok(result.roles.every(r => r.outcome === 'frozen-refused' && r.refusal === 'WORKER_STARTUP_ABORT_PINNED_STATE_CHANGED'));
  assert.equal(result.stopSubmitted, false);
  assert.equal(f.stops.length, 0);
  for (const role of ROLES) assert.equal(await f.quota(role), null);
});

test('startup abort: a pre-consumed one-shot quota cannot be replayed', async t => {
  const f = await armed(t), expected = f.expected(f.units.worker);
  const binding = await A.verifyStartupAbort(f.registry, f.permit, expected, 'stop');
  assert.equal(binding.role, 'worker');
  assert.equal(binding.launchId, f.owner.launchId);
  const record = await A.claimStartupAbortQuota(f.registry, f.permit, expected, binding);
  assert.equal(record.unit, f.units.worker);
  await assert.rejects(A.claimStartupAbortQuota(f.registry, f.permit, expected, binding), /QUOTA_CONSUMED/);
  const result = await f.run();
  assert.equal(row(result, 'worker').outcome, 'frozen-refused');
  assert.equal(row(result, 'worker').refusal, 'WORKER_STARTUP_ABORT_QUOTA_CONSUMED');
  assert.ok(!f.stops.some(s => s.unit === f.units.worker));
  assert.equal(result.cleanupVerified, false);
});

test('startup abort: a wall/monotonic clock rollback poisons the authority before any stop', async t => {
  const f = await armed(t);
  f.clock.rewind(5);
  await assert.rejects(A.verifyStartupAbort(f.registry, f.permit, f.expected(f.units.guard), 'stop'), /CLOCK_CHANGED/);
  f.clock.advance(5);
  await assert.rejects(f.run(), /PERMIT_INVALID/);
  assert.equal(f.stops.length, 0);
  assert.equal(await f.result(), null);
  assert.equal(A.startupAbortState(f.permit).evidencePersisted, false);
});

test('startup abort: an already expired window forbids identity, quota and stop entirely', async t => {
  const f = await armed(t);
  f.clock.advance(45000);
  const result = await f.run();
  assert.equal(result.windowExpiredAtFreeze, true);
  assert.equal(result.windowExpiredAtFinish, true);
  assert.equal(result.withinWindow, false);
  assert.equal(result.cleanupVerified, false);
  assert.equal(result.stopSubmitted, false);
  assert.ok(result.roles.every(r => r.outcome === 'frozen-window-expired' && r.refusal === 'WORKER_STARTUP_ABORT_WINDOW_EXPIRED'));
  assert.equal(f.identityCalls.length, 0);
  assert.equal(f.stops.length, 0);
  for (const role of ROLES) assert.equal(await f.quota(role), null);
  assert.equal(A.startupAbortState(f.permit).armed, false);
});

test('startup abort: a late asynchronous observation may persist evidence but never verify cleanup', async t => {
  const f = await armed(t);
  let advanced = false;
  // The last observation (worker) lands after W. All three exits were observed
  // inside the window, but the decision clock is out of it: no verified cleanup.
  f.beforeObserve = async expected => {
    if (advanced || expected.unit !== f.units.worker) return;
    advanced = true; f.clock.advance(45000);
  };
  const result = await f.run();
  assert.equal(advanced, true);
  assert.equal(result.windowExpiredAtFreeze, false);
  assert.equal(result.windowExpiredAtFinish, true);
  assert.equal(result.withinWindow, false);
  assert.equal(result.cleanupVerified, false);
  assert.equal(result.evidencePersisted, true);
  assert.equal(result.unverifiedTargets, 0);
  assert.ok(result.roles.every(r => r.outcome === 'exit-verified'));
  assert.ok(BigInt(result.decisionMonotonicUs) >= BigInt(result.deadlineMonotonicUs));
  assert.ok(result.decisionClockAt >= result.deadlineWall);
  assert.equal(f.stops.length, ROLES.length);
});

test('startup abort: evidence-write conflict downgrades cleanup rather than fabricating success', async t => {
  const f = await armed(t), foreign = { version: 1, kind: 'foreign' };
  await f.setState(A.RESULT, foreign);
  const result = await f.run();
  assert.ok(result.roles.every(r => r.outcome === 'exit-verified'));
  assert.equal(result.cleanupVerified, false);
  assert.equal(result.evidencePersisted, false);
  assert.ok(result.unverifiedTargets >= 1);
  assert.equal(A.startupAbortState(f.permit).evidencePersisted, false);
  assert.deepEqual(await f.result(), foreign);
});

test('startup abort: an unacknowledged queue reply stays unverified and is preserved in evidence', async t => {
  const f = await abortFixture(t);
  f.arm(); f.register('worker'); f.register('controller'); f.unacknowledged('guard');
  const result = await f.run();
  assert.equal(result.roles.length, 2);
  assert.equal(result.cleanupVerified, false);
  assert.equal(result.unverifiedTargets, 1);
  assert.equal(result.evidencePersisted, true);
  assert.deepEqual(result.unacknowledged, [{ role: 'guard', unit: f.units.guard, acknowledged: false }]);
  assert.equal(await f.quota('guard'), null);
});

test('startup abort: zero targets is an unverified freeze, not an empty success', async t => {
  const f = await abortFixture(t);
  f.arm();
  const result = await f.run();
  assert.equal(result.roles.length, 0);
  assert.equal(result.frozen, true);
  assert.equal(result.stopSubmitted, false);
  assert.equal(result.processGone, false);
  assert.equal(result.groupEmpty, false);
  assert.equal(result.cleanupVerified, false);
  assert.ok(result.unverifiedTargets >= 1);
  assert.equal(result.evidencePersisted, true);
});

test('startup abort: a poisoned, consumed or executed authority is never a clean handoff', async t => {
  const f = await armed(t);
  await f.setState('native-startup-result.json', { version: 1, status: 'verified' });
  await f.run();
  await assert.rejects(A.assertStartupHandoff(f.permit), /HANDOFF_REFUSED/);
  assert.equal(A.startupAbortState(f.permit).evidencePersisted, true);
});
