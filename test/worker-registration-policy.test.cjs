'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { REGISTRATION_POLICY: OLD, IR1_REGISTRATION_POLICY: IR1, LIR1_REGISTRATION_POLICY: LIR1, policyMode, registrationMode, recordMode,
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
for (const policy of [OLD, IR1, LIR1]) {
  test(`PR1 format: ${policy} maps to exactly one request version and immutable mode`, () => {
    const f = values(policy); assert.ok(Object.isFrozen(f.mode)); assert.equal(registrationMode(f.specs.controller), f.mode);
    for (const version of [0, 1, 2, 3, 4, 5, 6]) if (version !== f.mode.requestVersion)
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

for (const policy of [OLD, IR1]) test(`PR2 boundary: ${policy} cannot enable ledger recovery through a self-consistent boolean bundle`, () => {
  const f = values(policy);
  assert.equal(Boolean(f.mode.ledgerIdentityRecheck), false);
  assert.equal(Reflect.set(f.mode, 'ledgerIdentityRecheck', true), false);
  for (const flag of [false, true]) {
    const specs = Object.fromEntries(Object.entries(f.specs).map(([role, spec]) => [role, { ...spec, ledgerIdentityRecheck: flag }]));
    const record = structuredClone(f.record);
    if (f.mode.identityRecheck) record.controlRequestHashes = Object.fromEntries(Object.entries(specs).map(([role, spec]) => [role, hash(spec)]));
    // Correct hashes alone must not authorize a capability absent from this version.
    for (const spec of Object.values(specs)) assert.equal(registrationMode(spec), null);
    assert.equal(recordMode(record), f.mode); assert.equal(matchesRequests(record, specs), false);
    const changed = { ...record, ledgerIdentityRecheck: flag };
    assert.equal(recordMode(changed), null); assert.throws(() => proofBinding(changed), /FORMAT_INVALID/);
    const issued = { ...f.issued, ...(f.mode.identityRecheck ? { registrationRequestHash: hash(changed) } : {}), ledgerIdentityRecheck: flag };
    assert.equal(matchesIssued(issued, changed), false);
    assert.equal(matchesIssued({ ...f.issued, ledgerIdentityRecheck: flag }, f.record), false);
  }
  assert.equal(matchesRequests(f.record, f.specs), true); assert.equal(matchesIssued(f.issued, f.record), true);
  assert.equal(Boolean(policyMode(policy).ledgerIdentityRecheck), false);
});

for (const policy of [OLD, IR1]) test(`PR2: v5 evidence cannot be downgraded or replay ${policy}`, () => {
  const f = values(LIR1), prior = values(policy);
  assert.equal(f.mode.ledgerIdentityRecheck, true);
  assert.equal(matchesRequests(f.record, { ...f.specs, guard: prior.specs.guard }), false);
  assert.equal(matchesIssued(prior.issued, f.record), false);
  assert.equal(matchesIssued(f.issued, prior.record), false);
  assert.equal(recordMode({ ...f.record, version: prior.record.version }), null);
  assert.equal(matchesIssued({ ...f.issued, version: prior.mode.recordVersion }, f.record), false);
  const changed = { ...f.record, registrationId: 'another' };
  assert.equal(matchesIssued(f.issued, changed), false);
  assert.equal(registrationMode({ ...f.specs.controller, ledgerIdentityRecheck: true }), null);
});

test('PR2: each fixed mode rejects every other mode and unknown record versions', () => {
  for (const policy of [OLD, IR1, LIR1]) {
    const f = values(policy);
    for (const peer of [OLD, IR1, LIR1].filter(p => p !== policy)) {
      const other = values(peer);
      assert.equal(matchesRequests(f.record, { ...f.specs, guard: other.specs.guard }), false);
      assert.equal(matchesIssued(f.issued, other.record), false);
      assert.equal(registrationMode({ ...f.specs.controller, version: other.mode.requestVersion }), null);
    }
    for (const version of [0, 4, 99, '3']) assert.equal(recordMode({ ...f.record, version }), null);
  }
});
