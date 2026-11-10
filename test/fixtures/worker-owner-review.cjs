'use strict';
// Repeatable evidence from the already-approved A8 injected model only.
// No RPC, event journal, native driver, sd_notify or systemd operations.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const { createStagedGuard } = require('../../src/worker-staged.cjs');
const key = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
async function model() {
  const self = key(await processIdentity()), owner = key(await processIdentity(process.ppid));
  const root = path.resolve(__dirname, '../..'), st = await fs.stat(root);
  const time = { wall: Date.now(), boot: 1000 }, originalWall = time.wall, originalBoot = time.boot;
  const binding = { version: 2, generations: {}, workerRuntimeInstanceId: crypto.randomUUID(),
    workspace: { id: 'owner-injected-model-only', root, dev: String(st.dev), ino: String(st.ino) },
    deadline: new Date(time.wall + 1200000).toISOString() };
  for (const [i, role] of ['worker', 'controller', 'guard'].entries()) {
    const id = crypto.randomUUID(), unit = 'localbridge-' + role + '-v2-' + id.replaceAll('-', '') + '.service';
    binding.generations[role] = id;
    binding[role] = { unit, invocationId: String(i + 1).repeat(32),
      processIdentity: role === 'guard' ? self : { pid: 2140000000 + i, bootId: self.bootId, startTime: '1' },
      controlGroup: '/owner-injected-model/' + unit, managerHierarchy: 'unified-v2', killMode: 'control-group' };
  }
  const calls = { notify: 0, execute: 0 }, effects = {};
  const guard = createStagedGuard({ binding, ownerIdentity: owner,
    clock: { wall: () => time.wall, boot: () => time.boot },
    notify: async () => { calls.notify++; await effects.notify?.(); },
    execute: async (event, budget) => { calls.execute++; return effects.execute ? effects.execute(event, budget) : { verified: true, status: 'stopped' }; } });
  await guard.arm();
  return { guard, calls, effects, time, deadline: Date.parse(binding.deadline),
    advance(ms) { time.wall += ms; time.boot += ms; },
    at(wall) { time.wall = wall; time.boot = originalBoot + wall - originalWall; },
    event: (reason = 'stop') => ({ eventId: crypto.randomUUID(), bindingHash: guard.bindingHash, reason }) };
}
const scenarios = [
  ['standby-does-not-consume-event-budget', async f => {
    f.advance(600000); assert.equal(f.guard.tick().phase, 'armed'); assert.equal(f.calls.notify, 0);
    const now = f.time.wall, result = await f.guard.trigger(f.event());
    assert.equal(result.verified, true); assert.equal(Date.parse(f.guard.status().eventUntil), now + 60000);
    assert.equal(f.calls.notify, 1); assert.equal(f.calls.execute, 1);
  }],
  ['duplicate-event-does-not-replay-or-renew', async f => {
    let release; f.effects.execute = () => new Promise(resolve => { release = resolve; });
    const event = f.event(), pending = f.guard.trigger(event); await new Promise(resolve => setImmediate(resolve));
    const until = f.guard.status().eventUntil; f.advance(20000);
    assert.equal(f.guard.trigger({ ...event }), pending); assert.equal(f.guard.status().eventUntil, until);
    await assert.rejects(f.guard.trigger(f.event('panic')), /EVENT_CONFLICT/);
    release({ verified: true, status: 'stopped' }); assert.equal((await pending).verified, true);
    assert.equal(f.calls.notify, 1); assert.equal(f.calls.execute, 1);
  }],
  ...['wall', 'boot'].map(clock => ['late-notify-cannot-start-execution-' + clock, async f => {
    let release; f.effects.notify = () => new Promise(resolve => { release = resolve; });
    const event = f.event(), pending = f.guard.trigger(event); f.time[clock] += 60001; f.guard.tick();
    assert.equal((await pending).verified, false); release(); await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.calls.execute, 0); assert.equal((await f.guard.trigger(event)).verified, false);
  }]),
  ['late-terminal-event-keeps-original-cap', async f => {
    f.at(f.deadline + 59000); assert.equal(f.guard.tick().deadlineReached, true);
    assert.equal((await f.guard.trigger(f.event('expired'))).verified, true);
    assert.equal(Date.parse(f.guard.status().eventUntil), f.deadline + 60000);
  }],
  ['event-at-cleanup-cap-cannot-notify', async f => {
    f.at(f.deadline + 60000); assert.equal((await f.guard.trigger(f.event('expired'))).verified, false);
    assert.equal(f.calls.notify, 0); assert.equal(f.calls.execute, 0);
  }],
  ['expired-worker-cannot-be-kept', async f => {
    f.effects.execute = () => ({ verified: true, status: 'kept' }); f.at(f.deadline + 5000);
    assert.equal((await f.guard.trigger(f.event('controller-exit'))).verified, false);
  }],
  ['rollback-poisons-standby', async f => {
    f.time.boot--; assert.throws(() => f.guard.tick(), /CLOCK_CHANGED/);
    await assert.rejects(f.guard.trigger(f.event()), /NOT_ARMED/); assert.equal(f.calls.execute, 0);
  }],
  ['disconnect-is-not-owner-death', async f => {
    await assert.rejects(f.guard.ownerDisconnected(f.event()), /OWNER_STILL_ALIVE/);
    assert.equal(f.calls.notify, 0); assert.equal(f.calls.execute, 0);
  }],
  ['wrong-binding-cannot-start-execution', async f => {
    await assert.rejects(f.guard.trigger({ ...f.event(), bindingHash: 'f'.repeat(64) }), /EVENT_INVALID/);
    assert.equal(f.calls.notify, 0); assert.equal(f.calls.execute, 0);
  }],
  ['notify-failure-prevents-execution-and-cannot-replay', async f => {
    f.effects.notify = () => { throw new Error('PRIVATE_CALLBACK_ERROR'); };
    const event = f.event(), result = await f.guard.trigger(event);
    assert.equal(result.verified, false); assert.equal(result.code, 'WORKER_STAGED_EVENT_UNVERIFIED');
    assert.deepEqual(await f.guard.trigger({ ...event }), result);
    assert.equal(f.calls.notify, 1); assert.equal(f.calls.execute, 0);
    assert.ok(!JSON.stringify(result).includes('PRIVATE_CALLBACK_ERROR'));
  }],
  ['execute-failure-is-unknown-and-cannot-replay', async f => {
    f.effects.execute = () => { throw new Error('PRIVATE_CALLBACK_ERROR'); };
    const event = f.event(), result = await f.guard.trigger(event);
    assert.equal(result.verified, false); assert.equal(result.guardExitVerified, false);
    assert.deepEqual(await f.guard.trigger({ ...event }), result);
    assert.equal(f.calls.notify, 1); assert.equal(f.calls.execute, 1);
  }],
  ['late-execution-result-cannot-overwrite-timeout', async f => {
    let release, signal;
    f.effects.execute = (_event, budget) => { signal = budget.signal; return new Promise(resolve => { release = resolve; }); };
    const event = f.event(), pending = f.guard.trigger(event); await new Promise(resolve => setImmediate(resolve));
    f.advance(60000); f.guard.tick(); const result = await pending;
    assert.equal(result.verified, false); assert.equal(signal.aborted, true);
    release({ verified: true, status: 'stopped' }); await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(await f.guard.trigger(event), result); assert.equal(f.guard.status().phase, 'unverified');
  }],
  ['dispose-during-notify-cannot-start-late-execution', async f => {
    let release; f.effects.notify = () => new Promise(resolve => { release = resolve; });
    const pending = f.guard.trigger(f.event()); f.guard.dispose();
    assert.equal((await pending).verified, false); release(); await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.calls.execute, 0);
  }],
  ['controller-exit-kept-before-original-deadline-is-only-model-evidence', async f => {
    f.effects.execute = () => ({ verified: true, status: 'kept' });
    const result = await f.guard.trigger(f.event('controller-exit'));
    assert.equal(result.verified, true); assert.equal(result.status, 'kept');
    assert.equal(result.guardExitVerified, false);
  }],
  // Deliberate counterexamples: these callbacks are not native acceptance evidence.
  // Preserve the existing model contract; the E2 design must close these gaps.
  ['model-notify-resolution-is-not-a-systemd-ready-ack', async f => {
    f.effects.notify = () => ({ acknowledged: false });
    assert.equal((await f.guard.trigger(f.event())).verified, true);
    assert.equal(f.calls.execute, 1);
  }],
  ['model-kept-callback-is-not-proof-of-terminal-stop', async f => {
    f.effects.execute = () => ({ verified: true, status: 'kept' });
    const result = await f.guard.trigger(f.event('panic'));
    assert.equal(result.verified, true); assert.equal(result.status, 'kept');
    assert.equal(result.guardExitVerified, false);
  }]
];
async function runOwnerReview() {
  const results = [];
  for (const [id, check] of scenarios) {
    let f;
    try {
      f = await model(); await check(f);
      assert.equal(f.guard.status().guardExitVerified, false);
      results.push({ id, passed: true, modelPhase: f.guard.status().phase, notifyCallbackCalls: f.calls.notify, executeCallbackCalls: f.calls.execute });
    } catch { results.push({ id, passed: false, code: 'OWNER_MODEL_CASE_FAILED' }); }
    finally { f?.guard.dispose(); }
  }
  return { version: 1, evidence: 'existing-A8-injected-model', passed: results.every(r => r.passed), cases: results,
    syntheticRoleGroups: true, virtualClocks: true, nativeEventTransportTested: false,
    nativeReadyNotificationSent: false, nativeServiceActionsPerformed: false,
    controllerAdmissionAllowed: false, guardExitVerified: false, deploymentReady: false,
    nativeAcceptanceGaps: ['NOTIFY_CALLBACK_RESOLUTION_IS_NOT_NATIVE_READY_EVIDENCE', 'KEPT_CALLBACK_IS_NOT_TERMINAL_STOP_EVIDENCE'],
    blockers: ['NATIVE_EVENT_TRANSPORT_NOT_EXERCISED_BY_MODEL', 'REGISTERING_TERMINAL_EXECUTION_NOT_AUTHORIZED',
      'NATIVE_OWNER_DEATH_FALLBACK_UNACCEPTED', 'READY_AND_OUTER_GROUP_EXIT_UNACCEPTED'] };
}
module.exports = { runOwnerReview };
