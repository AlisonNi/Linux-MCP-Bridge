'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createActivationAnchor, createActivationVerifier, sampleClock } = require('../src/worker-activation.cjs');
function model() {
  const time = { wallMs: 1800000000000, monotonicUs: '1000000000' };
  const context = { bootId: crypto.randomUUID(), deadline: new Date(time.wallMs + 60000).toISOString() };
  const anchor = createActivationAnchor(context, time), verifier = createActivationVerifier({ anchor, context });
  const unit = { Type: 'exec', NotifyAccess: 'none', ActiveState: 'active', SubState: 'running',
    InactiveExitTimestampMonotonic: '999000000', ActiveEnterTimestampMonotonic: '1000000000', RuntimeMaxUSec: '1min' };
  const guard = { ...unit, Type: 'notify', NotifyAccess: 'main', TimeoutStartUSec: '1min 5s' };
  return { time, context, anchor, unit, guard, verify: (role, props = unit, phase = 'running') =>
    verifier.verify({ role, phase, unit: props, sample: time }) };
}
test('activation timing: worker/controller and guard standby/running verify without claiming RPC readiness', () => {
  const f = model();
  for (const role of ['worker', 'controller']) {
    const result = f.verify(role); assert.equal(result.phaseVerified, true); assert.equal(result.readinessVerified, false);
  }
  assert.equal(f.verify('guard', f.guard).phase, 'running');
  assert.equal(f.verify('guard', { ...f.guard, ActiveState: 'activating', SubState: 'start', ActiveEnterTimestampMonotonic: '0' }, 'standby').phase, 'standby');
});
test('activation timing: a delayed start with the same finite runtime cannot extend the original deadline', () => {
  const f = model(); f.time.wallMs += 20000; f.time.monotonicUs = '1020000000';
  assert.throws(() => f.verify('worker', { ...f.unit, ActiveEnterTimestampMonotonic: f.time.monotonicUs }), /DEADLINE_MISMATCH/);
  assert.equal(f.verify('worker', { ...f.unit, ActiveEnterTimestampMonotonic: f.time.monotonicUs, RuntimeMaxUSec: '40s' }).phaseVerified, true);
});
test('activation timing: guard standby timeout is tied to original cutoff rather than a fresh 30-minute allowance', () => {
  const f = model(); f.time.wallMs += 20000; f.time.monotonicUs = '1020000000';
  const standby = { ...f.guard, ActiveState: 'activating', SubState: 'start', InactiveExitTimestampMonotonic: f.time.monotonicUs, ActiveEnterTimestampMonotonic: '0' };
  assert.throws(() => f.verify('guard', standby, 'standby'), /DEADLINE_MISMATCH/);
  assert.equal(f.verify('guard', { ...standby, TimeoutStartUSec: '45s' }, 'standby').phaseVerified, true);
});
test('activation timing: wall or monotonic expiry and backward clocks never reopen a grant', () => {
  const f = model(); f.time.wallMs += 60000; assert.throws(() => f.verify('worker'), /EXPIRED/);
  const g = model(); g.time.monotonicUs = '1060000000'; assert.throws(() => g.verify('worker'), /EXPIRED/);
  const h = model(); h.time.wallMs += 1; h.verify('worker', { ...h.unit, RuntimeMaxUSec: '59s' });
  h.time.wallMs -= 1; assert.throws(() => h.verify('worker'), /CLOCK_CHANGED/);
  h.time.wallMs += 2; assert.throws(() => h.verify('worker'), /CLOCK_CHANGED/);
});
test('activation timing: a forward wall-clock correction shortens the effective deadline', () => {
  const f = model(); f.time.wallMs += 20000;
  assert.throws(() => f.verify('worker'), /DEADLINE_MISMATCH/);
  assert.equal(f.verify('worker', { ...f.unit, RuntimeMaxUSec: '40s' }).cutoffMonotonicUs, '1040000000');
});
test('activation timing: missing, zero, future, inverted and oversized manager timestamps refuse', () => {
  for (const patch of [{ InactiveExitTimestampMonotonic: '0' }, { InactiveExitTimestampMonotonic: undefined },
    { ActiveEnterTimestampMonotonic: '1000000001' }, { ActiveEnterTimestampMonotonic: '998000000' },
    { ActiveEnterTimestampMonotonic: '18446744073709551616' }, { ActiveEnterTimestampMonotonic: '1.5' }]) {
    const f = model(); assert.throws(() => f.verify('worker', { ...f.unit, ...patch }), /(?:TIMESTAMP|INPUT)_INVALID/);
  }
});
test('activation timing: ambiguous states, broad notification access and unknown roles never prove activation', () => {
  const f = model();
  for (const patch of [{ ActiveState: 'activating' }, { SubState: 'exited' }, { Type: 'forking' }, { NotifyAccess: 'all' }])
    assert.throws(() => f.verify('worker', { ...f.unit, ...patch }), /STATE_INVALID/);
  assert.throws(() => f.verify('worker', f.unit, 'standby'), /INPUT_INVALID/);
  assert.throws(() => f.verify('owner'), /INPUT_INVALID/);
  assert.throws(() => f.verify('guard', { ...f.guard, NotifyAccess: 'all' }), /DEADLINE_MISMATCH/);
});
test('activation timing: integer microsecond durations preserve sub-millisecond precision and refuse infinity', () => {
  const f = model();
  assert.equal(f.verify('worker', { ...f.unit, RuntimeMaxUSec: '59.999999s' }).phaseVerified, true);
  for (const value of ['infinity', '0', '1.5us', '18446744073709551616us', '1s\nanything'])
    assert.throws(() => f.verify('worker', { ...f.unit, RuntimeMaxUSec: value }), /INPUT_INVALID/);
});
test('activation timing: wrong boot/deadline, unknown anchor fields and invalid windows refuse without reanchoring', () => {
  const f = model();
  for (const anchor of [{ ...f.anchor, bootId: crypto.randomUUID() }, { ...f.anchor, deadline: new Date().toISOString() },
    { ...f.anchor, extra: true }, { ...f.anchor, monotonicUs: '-1' }])
    assert.throws(() => createActivationVerifier({ anchor, context: f.context }), /(?:ANCHOR|INPUT)_INVALID/);
  assert.throws(() => createActivationAnchor(f.context, { ...f.time, wallMs: f.time.wallMs - 1800000 }), /ANCHOR_INVALID/);
  const sampled = sampleClock(); assert.ok(Number.isSafeInteger(sampled.wallMs)); assert.match(sampled.monotonicUs, /^\d+$/);
});
