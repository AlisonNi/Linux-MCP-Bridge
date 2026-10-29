'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { REGISTRATION_POLICY: OLD, IR1_REGISTRATION_POLICY: IR1, policyMode, registrationMode, recordMode,
  matchesRequests, proofBinding, matchesIssued, commitRecord } = require('../src/worker-registration-policy.cjs');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
function values(policy) {
  const mode = policyMode(policy), context = { authorizationHash: 'a'.repeat(64) }, owner = { pid: 1 }, generations = { controller: 'c', guard: 'g', worker: 'w' };
  const specs = Object.fromEntries(['controller', 'guard'].map(role => [role, { version: mode.requestVersion,
    registrationPolicy: policy, bindingPolicy: 'pinned-readonly-v1', role, context, owner, launchId: 'launch',
    generationId: generations[role], unit: role, dispatch: {}, startupUs: 1, runtimeUs: 1 }]));
  const record = { version: mode.recordVersion, registrationId: 'registration', contextHash: hash(context), entriesHash: 'b'.repeat(64),
    launchId: 'launch', generations, until: 'later', untilMonotonicUs: '1', ...(mode.identityRecheck ? {
      registrationPolicy: policy, controlRequestHashes: Object.fromEntries(Object.entries(specs).map(([r, s]) => [r, hash(s)])) } : {}) };
  const issued = { ...proofBinding(record), permitId: 'permit', launchId: 'launch', contextHash: record.contextHash, generations, registrationId: 'registration' };
  return { mode, specs, record, issued };
}
for (const policy of [OLD, IR1]) {
  test(`PR1 format: ${policy} maps to exactly one request version and immutable mode`, () => {
    const f = values(policy); assert.ok(Object.isFrozen(f.mode)); assert.equal(registrationMode(f.specs.controller), f.mode);
    for (const version of [0, 1, 2, 3, 4, 5]) if (version !== f.mode.requestVersion)
      assert.equal(registrationMode({ ...f.specs.controller, version }), null);
    for (const extra of [{ identityRecheck: true }, { token: 'private' }]) assert.equal(registrationMode({ ...f.specs.controller, ...extra }), null);
    for (const value of [null, true, {}, '__proto__', 'unknown']) assert.equal(policyMode(value), null);
  });
  test(`PR1 format: ${policy} rejects mixed requests and unknown record fields`, () => {
    const f = values(policy), other = values(policy === OLD ? IR1 : OLD);
    assert.equal(recordMode(f.record), f.mode); assert.equal(matchesRequests(f.record, f.specs), true);
    assert.equal(matchesRequests(f.record, { ...f.specs, guard: other.specs.guard }), false);
    assert.equal(recordMode({ ...f.record, retry: true }), null);
    assert.equal(matchesRequests(other.record, f.specs), false);
    for (const field of ['owner', 'context', 'generationId', 'launchId', 'role']) {
      const s = { ...f.specs.guard, [field]: 'changed' }; assert.equal(matchesRequests(f.record, { ...f.specs, guard: s }), false);
    }
  });
  test(`PR1 format: ${policy} binds proof version, record and exact keys`, () => {
    const f = values(policy); assert.equal(matchesIssued(f.issued, f.record), true);
    for (const patch of [{ version: 99 }, { registrationId: 'other' }, { extra: true }, { launchId: 'other' }])
      assert.equal(matchesIssued({ ...f.issued, ...patch }, f.record), false);
    const commit = commitRecord(f.record, 'proof'); assert.equal(commit.version, f.mode.recordVersion);
    assert.equal(commit.registrationRequestHash, f.mode.identityRecheck ? hash(f.record) : undefined);
    if (f.mode.identityRecheck) {
      assert.equal(matchesIssued(f.issued, { ...f.record, until: 'changed' }), false);
      assert.equal(matchesRequests({ ...f.record, controlRequestHashes: { ...f.record.controlRequestHashes, guard: '0'.repeat(64) } }, f.specs), false);
      assert.equal(recordMode({ ...f.record, controlRequestHashes: { ...f.record.controlRequestHashes, other: '0'.repeat(64) } }), null);
    }
  });
}
