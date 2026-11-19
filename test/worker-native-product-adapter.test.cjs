'use strict';
// M-P2-NATIVE-PRODUCT-ADAPTER-01: createNativeProduct() failure path wired to
// the PRODUCTION systemd startup-abort adapter. Evidence level: LOCAL CONTROLLED
// INJECTION. No real systemd unit, no real systemctl command, no unit kill.
// Startup-only stops are recorded separately from the E2 stop path.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { nativeProductFixture } = require('./fixtures/worker-native-product-fixture.cjs');
const A = require('../src/worker-native-startup-abort.cjs');
const { sampleClock } = require('../src/worker-activation.cjs');

// First sample is live (issueStartupAbort pins S from it); later samples are
// fully controlled so a test can move the double clock past W deterministically.
function virtualAbortClock() {
  let state = null;
  const ensure = () => { if (!state) state = { ...sampleClock() }; return state; };
  const clock = () => ({ ...ensure() });
  clock.advance = ms => {
    const s = ensure();
    s.wallMs += ms;
    s.monotonicUs = (BigInt(s.monotonicUs) + BigInt(ms) * 1000n).toString();
  };
  return clock;
}

async function failedStartup(t, { adapter = true, setup = null, failure = 'submit-guard' } = {}) {
  const f = await nativeProductFixture(t, { startupAbortAdapter: adapter });
  if (setup) setup(f);
  if (failure === 'submit-guard') f.beforeSubmit = role => { if (role === 'guard') throw new Error('refused'); };
  else f.beforeQuery = role => {
    if (role === 'guard') { f.props.guard.ActiveState = 'active'; f.props.guard.SubState = 'running'; }
  };
  let permit = null, error;
  try { await f.product({ onAbortPermit: p => { permit = p; } }).start(); }
  catch (e) { error = e; }
  assert.ok(error, 'the startup must fail');
  assert.equal(error.message, 'WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED');
  return { f, permit, startup: error.startup };
}

test('product adapter: default composition still freezes without any startup stop', async t => {
  const { f, startup } = await failedStartup(t, { adapter: false });
  assert.equal(startup.status, 'unverified');
  assert.equal(startup.failureStage, 'submit-guard');
  assert.equal(startup.startupAbort.frozen, true);
  assert.equal(startup.startupAbort.cleanupVerified, false);
  assert.equal(startup.startupAbort.evidencePersisted, true);
  assert.equal(startup.startupAbort.unverifiedTargets, 3);
  assert.deepEqual(f.startupStops, []);
  assert.deepEqual(f.stopCalls, []);
  const evidence = await f.registry.read(A.RESULT);
  assert.deepEqual(evidence.roles.map(r => r.outcome), ['frozen-no-adapter', 'frozen-no-adapter']);
  assert.equal(evidence.stopSubmitted, false);
  assert.equal(typeof f.driver.startupIdentity, 'undefined', 'the opt-in is off by default');
});

test('product adapter: a partially acknowledged startup submits one stop per known role', async t => {
  const { f, permit, startup } = await failedStartup(t);
  assert.equal(startup.status, 'unverified');
  assert.equal(startup.failureStage, 'submit-guard');
  assert.equal(startup.startupRegisteredVerified, false);
  assert.deepEqual(f.calls, ['worker', 'controller', 'guard'], 'no retry or new role dispatch');
  assert.deepEqual(f.startupStops, ['controller', 'worker'], 'guard never queue-acknowledged');
  assert.deepEqual(f.stopCalls, [], 'the E2 stop path is untouched');
  await assert.rejects(f.driver.stop({}, {}), /WORKER_SYSTEMD_STOP_DISABLED/);
  assert.equal(await f.registry.read('terminal-offer-v1.json'), null);
  assert.equal(await f.registry.read('terminal-claim-v1.json'), null);
  assert.equal(await f.registry.read('lease.json'), null);
  assert.equal(startup.startupAbort.frozen, true);
  assert.equal(startup.startupAbort.evidencePersisted, true);
  assert.equal(startup.startupAbort.cleanupVerified, false, 'an unacknowledged guard keeps the closure unverified');
  assert.equal(startup.startupAbort.unverifiedTargets, 1);
  assert.equal(A.startupAbortState(permit).released, true);
  assert.equal(A.startupAbortState(permit).releaseReason, 'startup-failed');
  await assert.rejects(A.assertStartupHandoff(permit), /HANDOFF_REFUSED/);
  const evidence = await f.registry.read(A.RESULT);
  assert.equal(evidence.kind, 'native-startup-abort');
  assert.equal(evidence.stopSubmitted, true);
  assert.equal(evidence.processGone, true);
  assert.equal(evidence.groupEmpty, true);
  assert.equal(evidence.cleanupVerified, false);
  assert.equal(evidence.deploymentReady, false);
  assert.equal(evidence.withinWindow, true);
  assert.deepEqual(evidence.roles.map(r => r.role), ['controller', 'worker']);
  assert.ok(evidence.roles.every(r => r.outcome === 'exit-verified' && r.identityVerified && r.quotaClaimed && r.stopSubmitted && r.stopAck));
  assert.equal(evidence.unacknowledged.length, 1);
  assert.equal(evidence.unacknowledged[0].role, 'guard');
  assert.equal(evidence.unacknowledged[0].acknowledged, false);
  assert.equal(typeof evidence.unacknowledged[0].unit, 'string');
  for (const role of ['controller', 'worker']) {
    const quota = await f.registry.read('native-startup-abort-' + role + '.quota.json');
    assert.equal(quota.version, 1);
    assert.equal(quota.deploymentReady, false);
    assert.equal((await fs.stat(path.join(f.directory, 'native-startup-abort-' + role + '.quota.json'))).mode & 0o777, 0o600);
  }
  assert.equal(await f.registry.read('native-startup-abort-guard.quota.json'), null);
});

test('product adapter: all three roles acknowledged verifies the startup cleanup closure', async t => {
  const { f, startup } = await failedStartup(t, { failure: 'pair-binding' });
  assert.equal(startup.failureStage, 'pair-binding');
  assert.deepEqual(f.calls, ['worker', 'controller', 'guard']);
  assert.deepEqual(f.startupStops, ['guard', 'controller', 'worker']);
  assert.deepEqual(f.stopCalls, []);
  assert.equal(startup.startupAbort.cleanupVerified, true);
  assert.equal(startup.startupAbort.unverifiedTargets, 0);
  assert.equal(startup.startupAbort.evidencePersisted, true);
  const evidence = await f.registry.read(A.RESULT);
  assert.equal(evidence.cleanupVerified, true);
  assert.equal(evidence.unverifiedTargets, 0);
  assert.equal(evidence.unacknowledged.length, 0);
  assert.ok(evidence.roles.every(r => r.outcome === 'exit-verified'));
  assert.equal(await f.registry.read('terminal-offer-v1.json'), null);
});

test('product adapter: an uncertain startup stop stays unknown and never replays', async t => {
  const { f, startup } = await failedStartup(t, { setup: fixture => { fixture.startupStopRefusal = 'LOST_ACK'; } });
  assert.equal(startup.startupAbort.cleanupVerified, false);
  assert.equal(startup.startupAbort.frozen, true);
  assert.deepEqual(f.startupStops, ['controller', 'worker'], 'one consumed submit per role');
  assert.deepEqual(f.stopCalls, []);
  const evidence = await f.registry.read(A.RESULT);
  assert.ok(evidence.roles.every(r => r.outcome === 'unknown' && r.quotaClaimed &&
    r.refusal === 'WORKER_SYSTEMD_STOP_UNCERTAIN' && !r.stopSubmitted));
  assert.equal(evidence.stopSubmitted, false);
  assert.equal(evidence.cleanupVerified, false);
  assert.equal(evidence.evidencePersisted, false, 'persisted evidence never self-attests');
  assert.ok(await fs.stat(path.join(f.directory, A.RESULT)));
});

test('product adapter: a residual original cgroup downgrades to stop-submitted', async t => {
  const { f, startup } = await failedStartup(t, { failure: 'pair-binding',
    setup: fixture => { fixture.startupResidual.add('controller'); } });
  assert.equal(startup.startupAbort.cleanupVerified, false);
  assert.deepEqual(f.startupStops, ['guard', 'controller', 'worker']);
  const evidence = await f.registry.read(A.RESULT);
  assert.equal(evidence.roles.find(r => r.role === 'controller').outcome, 'stop-submitted');
  assert.equal(evidence.roles.find(r => r.role === 'guard').outcome, 'exit-verified');
  assert.equal(evidence.groupEmpty, false);
  assert.equal(evidence.cleanupVerified, false);
  assert.equal(evidence.unverifiedTargets, 1);
  assert.deepEqual(f.stopCalls, []);
});

test('product adapter: a verified startup still hands off before E2 and issues no startup stop', { timeout: 35000 }, async t => {
  const f = await nativeProductFixture(t, { startupAbortAdapter: true });
  let permit = null;
  const session = await f.product({ onAbortPermit: p => { permit = p; } }).start();
  assert.ok(permit);
  assert.deepEqual(f.startupStops, [], 'adapter exists but is never used on the success path');
  assert.equal(await f.registry.read(A.RESULT), null);
  assert.ok(await f.registry.read('terminal-offer-v1.json'));
  assert.equal(A.startupAbortState(permit).released, true);
  assert.equal(A.startupAbortState(permit).releaseReason, 'startup-verified');
  await assert.rejects(A.assertStartupHandoff(permit), /E2_FORMED/);
  const closed = await session.stop();
  assert.equal(closed.phase, 'closed', JSON.stringify({ ...closed, queryFailure: f.queryFailure }));
  assert.deepEqual(f.stopCalls, ['controller', 'worker'], 'the E2 stop chain is unchanged');
  assert.deepEqual(f.startupStops, []);
});

test('product adapter: an expired startup window never reaches the adapter', async t => {
  const clock = virtualAbortClock();
  const f = await nativeProductFixture(t, { startupAbortAdapter: true });
  f.beforeSubmit = role => {
    if (role === 'guard') { clock.advance(45000); throw new Error('refused'); }
  };
  let error;
  try { await f.product({ abortClock: clock }).start(); } catch (e) { error = e; }
  assert.equal(error?.message, 'WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED');
  const abort = error.startup.startupAbort;
  assert.equal(abort.frozen, true);
  assert.equal(abort.cleanupVerified, false);
  assert.equal(abort.evidencePersisted, true, 'an expired window still persists its freeze evidence');
  assert.deepEqual(Object.keys(abort).sort(),
    ['cleanupVerified', 'evidencePersisted', 'frozen', 'unverifiedTargets'],
    'the startup diagnostic keeps a deliberately narrow projection');
  assert.deepEqual(f.startupStops, [], 'no startup stop at all');
  assert.deepEqual(f.stopCalls, []);
  const evidence = await f.registry.read(A.RESULT);
  assert.equal(evidence.windowExpiredAtFreeze, true);
  assert.equal(evidence.withinWindow, false);
  assert.equal(evidence.stopSubmitted, false);
  assert.ok(evidence.roles.every(r => r.outcome === 'frozen-window-expired' &&
    r.refusal === 'WORKER_STARTUP_ABORT_WINDOW_EXPIRED' && !r.quotaClaimed));
  assert.equal(evidence.cleanupVerified, false);
  assert.equal(evidence.stopSubmitted, false);
  for (const role of ['guard', 'controller', 'worker'])
    assert.equal(await f.registry.read('native-startup-abort-' + role + '.quota.json'), null);
  assert.equal(await f.registry.read('terminal-offer-v1.json'), null);
});

test('product adapter: a late asynchronous reply persists evidence but never verifies cleanup', async t => {
  const clock = virtualAbortClock();
  const f = await nativeProductFixture(t, { startupAbortAdapter: true });
  f.beforeQuery = role => {
    if (role === 'guard') { f.props.guard.ActiveState = 'active'; f.props.guard.SubState = 'running'; }
  };
  // All three stops are submitted inside W; the decision clock is moved past W
  // only after the last one, as a late asynchronous reply would arrive.
  f.onStartupStop = (role, count) => { if (count === 3) clock.advance(45000); };
  let error;
  try { await f.product({ abortClock: clock }).start(); } catch (e) { error = e; }
  assert.equal(error?.message, 'WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED');
  assert.equal(error.startup.failureStage, 'pair-binding');
  assert.deepEqual(f.startupStops, ['guard', 'controller', 'worker']);
  const abort = error.startup.startupAbort;
  assert.equal(abort.frozen, true);
  assert.equal(abort.cleanupVerified, false, 'a late reply may not turn exits into a verified cleanup');
  assert.equal(abort.unverifiedTargets, 0);
  assert.equal(abort.evidencePersisted, true);
  const evidence = await f.registry.read(A.RESULT);
  assert.equal(evidence.windowExpiredAtFreeze, false);
  assert.equal(evidence.windowExpiredAtFinish, true);
  assert.equal(evidence.withinWindow, false);
  assert.ok(evidence.roles.every(r => r.outcome === 'exit-verified' && r.stopSubmitted && r.quotaClaimed));
  assert.equal(evidence.cleanupVerified, false);
  assert.equal(evidence.unverifiedTargets, 0);
  assert.equal(evidence.windowExpiredAtFreeze, false);
  assert.equal(evidence.windowExpiredAtFinish, true);
  assert.ok(evidence.decisionClockAt >= evidence.deadlineWall);
  assert.deepEqual(f.stopCalls, []);
  assert.equal(await f.registry.read('terminal-offer-v1.json'), null);
});
