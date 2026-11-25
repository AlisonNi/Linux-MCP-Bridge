'use strict';
// Closed format table only. Selection never grants a lease, action or admission.
const crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const RELEASE_COORDINATION = 'bootstrap-lease-release-v1';
const PUBLICATION_COORDINATION = 'registration-publication-v1';
const REGISTRATION_POLICY = 'registration-readonly-v1';
const IR1_REGISTRATION_POLICY = 'registration-readonly-ir1-v1';
const LIR1_REGISTRATION_POLICY = 'registration-readonly-lir1-v1';
const OLD = Object.freeze({ policy: REGISTRATION_POLICY, requestVersion: 3, recordVersion: 1, identityRecheck: false, ledgerIdentityRecheck: false });
const IR1 = Object.freeze({ policy: IR1_REGISTRATION_POLICY, requestVersion: 4, recordVersion: 2, identityRecheck: true, ledgerIdentityRecheck: false });
const LIR1 = Object.freeze({ policy: LIR1_REGISTRATION_POLICY, requestVersion: 5, recordVersion: 3, identityRecheck: true, ledgerIdentityRecheck: true });
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const keys = (v, expected) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).sort().join(',') === expected.split(',').sort().join(',');
function policyMode(policy) { return policy === REGISTRATION_POLICY ? OLD : policy === IR1_REGISTRATION_POLICY ? IR1 : policy === LIR1_REGISTRATION_POLICY ? LIR1 : null; }
function registrationMode(spec) {
  const mode = policyMode(spec?.registrationPolicy);
  const hasRelease = Object.hasOwn(spec || {}, 'releaseCoordination');
  const hasPublication = Object.hasOwn(spec || {}, 'publicationCoordination');
  return mode && spec.version === mode.requestVersion &&
    keys(spec, 'bindingPolicy,context,dispatch,generationId,launchId,owner,registrationPolicy,role,runtimeUs,startupUs,unit,version' +
      (hasRelease ? ',releaseCoordination' : '') + (hasPublication ? ',publicationCoordination' : '')) &&
    (!hasRelease || mode === LIR1 && spec.releaseCoordination === RELEASE_COORDINATION) &&
    (!hasPublication || mode === LIR1 && spec.releaseCoordination === RELEASE_COORDINATION && spec.publicationCoordination === PUBLICATION_COORDINATION) &&
    spec.bindingPolicy === 'pinned-readonly-v1' && ['controller', 'guard'].includes(spec.role) ? mode : null;
}
function recordMode(record) {
  const mode = record?.version === 1 ? OLD : record?.version === 2 ? IR1 : record?.version === 3 ? LIR1 : null;
  const base = 'version,registrationId,contextHash,entriesHash,launchId,generations,until,untilMonotonicUs';
  if (!mode || !keys(record, base + (mode.identityRecheck ? ',registrationPolicy,controlRequestHashes' : ''))) return null;
  if (mode.identityRecheck && (record.registrationPolicy !== mode.policy || !keys(record.controlRequestHashes, 'controller,guard') ||
      !Object.values(record.controlRequestHashes).every(v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)))) return null;
  return mode;
}
function matchesRequests(record, specs) {
  const mode = recordMode(record);
  try {
    if (!mode || !specs || !['controller', 'guard'].every(role => {
      const spec = specs[role];
      return registrationMode(spec) === mode && spec.role === role && spec.launchId === record.launchId &&
        spec.generationId === record.generations?.[role] && hash(spec.context) === record.contextHash &&
        (!mode.identityRecheck || record.controlRequestHashes[role] === hash(spec));
    })) return false;
    return specs.controller.releaseCoordination === specs.guard.releaseCoordination &&
      specs.controller.publicationCoordination === specs.guard.publicationCoordination &&
      same(specs.controller.owner, specs.guard.owner) && same(specs.controller.context, specs.guard.context);
  } catch { return false; }
}
function proofBinding(record) {
  const mode = recordMode(record);
  if (!mode) throw new Error('WORKER_REGISTRATION_FORMAT_INVALID');
  return { version: mode.recordVersion, ...(mode.identityRecheck ? { registrationRequestHash: hash(record) } : {}) };
}
function matchesIssued(issued, record) {
  const mode = recordMode(record);
  return !!mode && keys(issued, 'version,permitId,launchId,contextHash,generations,registrationId' +
    (mode.identityRecheck ? ',registrationRequestHash' : '')) &&
    issued.version === mode.recordVersion && issued.registrationId === record.registrationId &&
    issued.launchId === record.launchId && issued.contextHash === record.contextHash && same(issued.generations, record.generations) &&
    (!mode.identityRecheck || issued.registrationRequestHash === hash(record));
}
function commitRecord(record, proofHash, finished = { controller: true, guard: true }) {
  return { ...proofBinding(record), registrationId: record.registrationId, proofHash, finished };
}
module.exports = { RELEASE_COORDINATION, PUBLICATION_COORDINATION, REGISTRATION_POLICY, IR1_REGISTRATION_POLICY, LIR1_REGISTRATION_POLICY, policyMode, registrationMode, recordMode,
  matchesRequests, proofBinding, matchesIssued, commitRecord };
