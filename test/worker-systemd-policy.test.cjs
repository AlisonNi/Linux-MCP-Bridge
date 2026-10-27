'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { stagedUnitProperties, LIMITS } = require('../src/worker-systemd-policy.cjs');
test('native policy plan: guard standby and event budgets remain separate at short and maximum windows', () => {
  for (const remainingMs of [1, 3000, 1800000]) {
    const p = stagedUnitProperties({ role: 'guard', remainingMs });
    assert.equal(p.Type, 'notify'); assert.equal(p.NotifyAccess, 'main');
    assert.equal(p.TimeoutStartUSec, (remainingMs + 5000) * 1000);
    assert.equal(p.RuntimeMaxUSec, 60000000); assert.equal(p.TimeoutStopUSec, 5000000);
    assert.equal(p.Restart, 'no'); assert.equal(p.KillMode, 'control-group'); assert.ok(Object.isFrozen(p));
  }
  assert.ok(Object.isFrozen(LIMITS));
});
test('native policy plan: recomputation shrinks worker deadlines and reserves a finite owner cleanup envelope', () => {
  for (const role of ['worker', 'controller']) {
    const before = stagedUnitProperties({ role, remainingMs: 60000 });
    const after = stagedUnitProperties({ role, remainingMs: 30000 });
    assert.equal(before.RuntimeMaxUSec - after.RuntimeMaxUSec, 30000000);
    assert.equal(after.NoNewPrivileges, true); assert.equal(after.UMask, 0o077);
    assert.equal(after.TimeoutStopUSec, 15000000);
  }
  const owner = stagedUnitProperties({ role: 'owner', remainingMs: 30000 });
  assert.equal(owner.Type, 'exec'); assert.equal(owner.Restart, 'no');
  assert.equal(owner.TimeoutStartUSec + owner.RuntimeMaxUSec + owner.TimeoutStopUSec, 100000000);
});
test('native policy plan: expired, unbounded, fractional or foreign roles cannot generate properties', () => {
  for (const remainingMs of [0, -1, NaN, Infinity, 1800001, 1.2, '30000'])
    assert.throws(() => stagedUnitProperties({ role: 'guard', remainingMs }), /PLAN_INVALID/);
  for (const role of ['anything.service', 'shell', '', undefined])
    assert.throws(() => stagedUnitProperties({ role, remainingMs: 30000 }), /PLAN_INVALID/);
});
