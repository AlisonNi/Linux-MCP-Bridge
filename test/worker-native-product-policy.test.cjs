'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { nativeActivationVerifier, nativeProductPolicy, DEFAULT_NATIVE_POLICY } = require('../src/worker-native-product-scope.cjs');
const { createActivationVerifier, createActivationAnchor } = require('../src/worker-activation.cjs');
const context = { bootId: '11111111-1111-4111-8111-111111111111', deadline: new Date(100000 + 10000).toISOString() };
const anchor = createActivationAnchor(context, { wallMs: 100000, monotonicUs: '100000000' });
const sample = { wallMs: 105000, monotonicUs: '105000000' };
function unit(role, ready = true) {
  return { Type: role === 'guard' ? 'notify' : 'exec', NotifyAccess: role === 'guard' ? 'main' : 'none',
    ActiveState: ready ? 'active' : 'activating', SubState: ready ? 'running' : 'start',
    InactiveExitTimestampMonotonic: '100000000', ActiveEnterTimestampMonotonic: ready ? '100001000' : '0',
    RuntimeMaxUSec: role === 'guard' ? '60s' : '54s', TimeoutStartUSec: '14s' };
}
test('native cleanup is separate from original-T ordinary activation', () => {
  const v = nativeActivationVerifier({ anchor, context });
  assert.equal(v({ role: 'controller', unit: unit('controller'), sample }).phaseVerified, true);
  assert.throws(() => createActivationVerifier({ anchor, context }).verify({ role: 'controller', unit: unit('controller'), sample }));
  assert.equal(v({ role: 'guard', phase: 'standby', unit: unit('guard', false), sample }).phaseVerified, true);
});
test('native after-T observation needs genuine E2 selection and stops at T+60', () => {
  const args = { role: 'guard', unit: { ...unit('guard'), ActiveEnterTimestampMonotonic: '111000000' }, sample: { wallMs: 111000, monotonicUs: '111000000' } };
  assert.throws(() => nativeActivationVerifier({ anchor, context })(args));
  assert.equal(nativeActivationVerifier({ anchor, context })({ ...args, cleanup: true }).phaseVerified, true);
  assert.throws(() => nativeActivationVerifier({ anchor, context })({ ...args, cleanup: true, sample: { wallMs: 170000, monotonicUs: '170000000' } }));
});
test('native timings never re-anchor: wrong main-notify policy, slack, runtime and clock rollback reject', () => {
  for (const change of [{ NotifyAccess: 'all' }, { TimeoutStartUSec: '16s' }, { RuntimeMaxUSec: '61s' }, { ActiveEnterTimestampMonotonic: '106000000' }]) {
    assert.throws(() => nativeActivationVerifier({ anchor, context })({ role: 'guard', unit: { ...unit('guard'), ...change }, sample }));
  }
  const v = nativeActivationVerifier({ anchor, context }); v({ role: 'guard', unit: unit('guard'), sample });
  assert.throws(() => v({ role: 'guard', unit: unit('guard'), sample: { wallMs: 104999, monotonicUs: '106000000' } }));
  assert.throws(() => v({ role: 'guard', unit: unit('guard'), sample: { wallMs: 106000, monotonicUs: '106000000' } }));
});
test('native manifest cleanup budgets drive the verifier instead of hardcoded constants', () => {
  assert.deepEqual(nativeProductPolicy(DEFAULT_NATIVE_POLICY), DEFAULT_NATIVE_POLICY);
  for (const bad of [{ ...DEFAULT_NATIVE_POLICY, cleanupMs: 60001 }, { ...DEFAULT_NATIVE_POLICY, guardStartupSlackMs: 5001 },
    { ...DEFAULT_NATIVE_POLICY, observationMs: 70001 }, { ...DEFAULT_NATIVE_POLICY, observationMs: 59000 }])
    assert.throws(() => nativeProductPolicy(bad));
  const shorter = { cleanupMs: 30000, guardStartupSlackMs: 2000, observationMs: 40000 };
  const shortUnit = { ...unit('guard'), RuntimeMaxUSec: '30s', TimeoutStartUSec: '1s' };
  assert.throws(() => nativeActivationVerifier({ anchor, context, policy: shorter })({ role: 'guard', unit: unit('guard'), sample }));
  assert.equal(nativeActivationVerifier({ anchor, context, policy: shorter })({ role: 'guard', unit: shortUnit, sample }).phaseVerified, true);
  assert.equal(nativeActivationVerifier({ anchor, context, policy: shorter })({ role: 'controller', unit: { ...unit('controller'), RuntimeMaxUSec: '30s' }, sample }).phaseVerified, true);
  assert.throws(() => nativeActivationVerifier({ anchor, context, policy: shorter })({ role: 'guard', cleanup: true, unit: shortUnit,
    sample: { wallMs: 145000, monotonicUs: '145000000' } }));
});
