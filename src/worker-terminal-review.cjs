'use strict';
// Read-only evidence inspection. Never invokes an executor, opens RPC, acquires a lease or reconstructs a permit.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { z } = require('zod');
const { isInstanceRegistry } = require('./worker-instances.cjs');
const { readRegisteredTerminalScope } = require('./worker-event-scope.cjs');
const { processIdentity } = require('./worker-prototype.cjs');
const { readProcText } = require('./worker-proc.cjs');
const { terminalFailureSchema } = require('./worker-terminal-diagnostics.cjs');
const IMMUTABLE = ['launch-owner.json', 'launch-status.json', 'bootstrap-issued.json', 'bootstrap-complete.json',
  'native-registration-request.json', 'native-registration-commit.json', 'native-controller-request.json', 'native-guard-request.json', 'terminal-offer-v1.json'];
// The explicit native product manifest only exists on the native composition.
// Anchor it whenever present, without requiring it from the ordinary lab records.
const NATIVE_MANIFEST = 'native-product-v1.json';
const ALL_IMMUTABLE = [...IMMUTABLE, NATIVE_MANIFEST];
const DYNAMIC = ['ledger.json', 'lease.json', 'terminal-claim-v1.json', 'terminal-result-v1.json', 'terminal-finish-v1.json', 'terminal-closed-v1.json'];
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const freeze = v => { Object.freeze(v); for (const x of Object.values(v)) if (x && typeof x === 'object') freeze(x); return v; };
const id = z.string().uuid(), digest = z.string().regex(/^[a-f0-9]{64}$/), digits = z.string().regex(/^\d{1,20}$/);
const identity = z.object({ dev: digits, ino: digits }).strict();
const processKey = z.object({ pid: z.number().int().positive().max(2147483647), bootId: id, startTime: digits }).strict();
const contextSchema = z.object({ bootId: id, workerRuntimeInstanceId: id, authorizationHash: digest,
  deadline: z.string().datetime(), workspace: z.object({ id: z.string().min(1).max(256),
    root: z.string().max(4096).refine(s => path.isAbsolute(s) && path.normalize(s) === s && !/[\x00-\x1f\x7f]/.test(s)), dev: digits, ino: digits }).strict() }).strict();
const ownerSchema = z.object({ version: z.literal(2), mode: z.literal('staged-guard'), launchId: id, context: contextSchema, owner: processKey,
  clockAnchor: z.object({ version: z.literal(1), bootId: id, deadline: z.string().datetime(), wallMs: z.number().int().safe(), monotonicUs: digits }).strict() }).strict();
const offerSchema = z.object({ version: z.literal(1), executionId: id, scopeHash: digest, capability: digest, expiryEventId: id }).strict();
const anchorSchema = z.object({ version: z.literal(1), executionId: id, contextHash: digest, directoryIdentity: identity,
  immutableHashes: z.object({ ...Object.fromEntries(IMMUTABLE.map(n => [n, digest])), [NATIVE_MANIFEST]: digest.optional() }).strict(),
  entryHashes: z.object({ controller: digest, guard: digest, worker: digest }).strict(), initialExecutionHash: digest }).strict();
const eventSchema = z.object({ eventId: id, executionId: id, reason: z.enum(['stop', 'panic', 'expired', 'revoked']) }).strict();
const claimSchema = z.object({ version: z.literal(1), executionId: id, eventId: id, requestHash: digest, until: z.number().int().safe(), untilMonotonicUs: digits }).strict();
const summary = z.object({ version: z.literal(1), executionId: id, eventId: id, requestHash: digest,
  status: z.enum(['not-started', 'unknown', 'stopped']), received: z.literal(true), notifyAttempted: z.boolean(), readyObserved: z.boolean(),
  controllerExitVerified: z.boolean(), workerExitVerified: z.boolean(), guardExitVerified: z.boolean(), actionMayHaveCompleted: z.boolean(), verified: z.literal(false),
  admitted: z.literal(false), deploymentReady: z.literal(false),
  evidence: z.enum(['local-injected-only', 'native-adapter-local-unaccepted']),
  nativeFailureCode: z.string().regex(/^WORKER_[A-Z_]+$/).optional(),
  failureStage: z.enum(['armed', 'publication-prepare', 'publication-finish', 'claim', 'lease', 'notify', 'ready-observation', 'controller', 'worker', 'persist-result', 'guard-close', 'guard-exit', 'finish']).optional(),
  failure: terminalFailureSchema.optional() }).strict();
const resultSchema = summary;
const finishSchema = summary.extend({ released: z.literal(false) }).strict();
const closedSchema = summary.extend({ verified: z.literal(true), released: z.literal(true), status: z.literal('stopped'),
  notifyAttempted: z.literal(true), readyObserved: z.literal(true), controllerExitVerified: z.literal(true), workerExitVerified: z.literal(true), guardExitVerified: z.literal(true) }).strict();
const leaseSchema = z.object({ version: z.literal(2), kind: z.literal('terminal-execution'), executionId: id, leaseId: id,
  owner: z.object({ pid: z.number().int().positive(), bootId: id, startTime: digits, state: z.string().length(1) }).strict() }).strict();
const flags = Object.freeze({ readOnly: true, actionsAllowed: false, permitReconstructed: false, executionVerified: false,
  nativeEvidence: false, deploymentReady: false });
function fail(code) { throw Object.assign(new Error(code), { reviewCode: code }); }
const inode = s => ({ dev: String(s.dev), ino: String(s.ino) });
function parse(schema, v) { const r = schema.safeParse(v); if (!r.success) fail('RECORD_SCHEMA_INVALID'); return r.data; }
function checkedPath(directory) {
  if (typeof directory !== 'string' || !path.isAbsolute(directory) || path.normalize(directory) !== directory || /[\x00-\x1f\x7f]/.test(directory)) fail('OPTIONS_INVALID');
}
async function directoryStat(directory) {
  const s = await fs.lstat(directory);
  if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== process.getuid() || (s.mode & 0o777) !== 0o700 || await fs.realpath(directory) !== directory) fail('DIRECTORY_UNVERIFIED');
  return inode(s);
}
async function read(directory, name) {
  let h;
  try {
    h = await fs.open(path.join(directory, name), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const cap = name.startsWith('terminal-') ? 4096 : 65536;
    const valid = s => s.isFile() && s.uid === process.getuid() && s.nlink === 1 && (s.mode & 0o777) === 0o600 && s.size <= cap;
    const before = await h.stat(); if (!valid(before)) fail('FILE_ATTRIBUTES_INVALID');
    const b = Buffer.alloc(cap + 1); let n = 0;
    while (n < b.length) { const r = await h.read(b, n, b.length - n, null); if (!r.bytesRead) break; n += r.bytesRead; }
    const after = await h.stat(), named = await fs.lstat(path.join(directory, name));
    if (n > cap || !valid(after) || !valid(named) || !same(inode(before), inode(after)) || !same(inode(after), inode(named)) ||
      before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) fail('FILE_CHANGED');
    let value; try { value = JSON.parse(b.subarray(0, n).toString('utf8')); } catch { fail('RECORD_JSON_INVALID'); }
    return { value, fingerprint: { ...inode(after), size: after.size, mtime: after.mtimeMs, ctime: after.ctimeMs, hash: hash(value) } };
  } catch (e) { if (!h && e.code === 'ENOENT') return null; if (e.code === 'ELOOP') fail('FILE_ATTRIBUTES_INVALID'); throw e; }
  finally { await h?.close(); }
}
async function snapshot(directory) {
  const dir = await directoryStat(directory), records = {};
  for (const n of [...ALL_IMMUTABLE, ...DYNAMIC]) records[n] = await read(directory, n);
  if (!same(dir, await directoryStat(directory))) fail('DIRECTORY_CHANGED'); return { dir, records };
}
function stable(a, b) {
  return same(a.dir, b.dir) && [...ALL_IMMUTABLE, ...DYNAMIC].every(n => same(a.records[n]?.fingerprint || null, b.records[n]?.fingerprint || null));
}
// Capture only while the original owner still has its complete registered live scope.
// This portable hash anchor is evidence correlation data, NOT a credential or execution permit.
async function captureTerminalReviewAnchor({ registry } = {}) {
  if (!isInstanceRegistry(registry)) fail('OPTIONS_INVALID');
  const scope = await readRegisteredTerminalScope(registry), a = await snapshot(registry.directory), b = await snapshot(registry.directory);
  if (!stable(a, b)) fail('SNAPSHOT_CHANGED');
  if (DYNAMIC.filter(n => n !== 'ledger.json').some(n => b.records[n]) || !b.records['terminal-offer-v1.json']) fail('CAPTURE_REQUIRES_UNUSED_EXECUTION');
  if (!same(b.records['ledger.json']?.value, scope.ledger)) fail('SNAPSHOT_CHANGED');
  const offer = b.records['terminal-offer-v1.json'].value;
  if (offer.version !== 1 || offer.scopeHash !== hash(scope)) fail('CONTEXT_MISMATCH');
  const anchor = { version: 1, executionId: offer.executionId, contextHash: hash(registry.context), directoryIdentity: b.dir,
    immutableHashes: Object.fromEntries(ALL_IMMUTABLE.filter(n => n !== NATIVE_MANIFEST || b.records[n]).map(n => { if (!b.records[n]) fail('IMMUTABLE_RECORD_MISSING'); return [n, hash(b.records[n].value)]; })),
    entryHashes: Object.fromEntries(scope.ledger.entries.map(e => [e.role, hash(e)])), initialExecutionHash: hash(scope.ledger.execution) };
  return freeze(parse(anchorSchema, anchor));
}
function linked(record, executionId, reference) {
  if (record.executionId !== executionId || reference && (record.eventId !== reference.eventId || record.requestHash !== reference.requestHash)) fail('REQUEST_MISMATCH');
  if (record.readyObserved && !record.notifyAttempted || record.workerExitVerified && !record.controllerExitVerified ||
    record.guardExitVerified && (!record.workerExitVerified || !record.controllerExitVerified)) fail('FACTS_CONTRADICT');
  if (record.status === 'stopped' && (!record.readyObserved || !record.workerExitVerified || record.failureStage !== undefined)) fail('FACTS_CONTRADICT');
}
async function observeContext(owner) {
  let ownerState = 'unknown', rootState = 'unknown';
  try {
    const boot = (await readProcText('/proc/sys/kernel/random/boot_id')).trim();
    if (boot !== owner.owner.bootId) ownerState = 'different-boot';
    else {
    const p = await processIdentity(owner.owner.pid);
    ownerState = p.bootId !== owner.owner.bootId ? 'different-boot' : p.startTime !== owner.owner.startTime ? 'identity-changed' : ['Z', 'X'].includes(p.state) ? 'exited' : 'alive';
    if (ownerState === 'alive') {
      const uid = (await readProcText('/proc/' + owner.owner.pid + '/status')).match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
      if (!uid || uid.slice(1).some(n => Number(n) !== process.getuid())) ownerState = 'identity-changed';
    }
    }
  } catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) ownerState = 'exited'; }
  try {
    const w = owner.context.workspace, s = await fs.lstat(w.root);
    rootState = s.isDirectory() && !s.isSymbolicLink() && String(s.dev) === w.dev && String(s.ino) === w.ino && await fs.realpath(w.root) === w.root ? 'matching' : 'changed';
  } catch (e) { if (e.code === 'ENOENT') rootState = 'missing'; }
  return { ownerState, rootState };
}
async function inspectTerminalExecution({ directory, anchor: inputAnchor, event: inputEvent } = {}) {
  let stage = 'options';
  try {
    checkedPath(directory); const anchor = parse(anchorSchema, inputAnchor), event = inputEvent === undefined ? null : parse(eventSchema, inputEvent);
    if (event && event.executionId !== anchor.executionId) fail('REQUEST_MISMATCH');
    stage = 'snapshot'; const a = await snapshot(directory), b = await snapshot(directory);
    if (!stable(a, b)) fail('SNAPSHOT_CHANGED');
    if (!same(b.dir, anchor.directoryIdentity)) fail('DIRECTORY_CHANGED');
    const get = n => b.records[n]?.value || null;
    stage = 'correlation';
    for (const n of IMMUTABLE) {
      if (!b.records[n]) fail('IMMUTABLE_RECORD_MISSING');
      if (hash(get(n)) !== anchor.immutableHashes[n]) fail('ANCHOR_MISMATCH');
    }
    // A native manifest may neither appear nor disappear after the anchor was
    // captured, and its fixed cleanup policy must remain byte-for-byte identical.
    const manifestHash = anchor.immutableHashes[NATIVE_MANIFEST];
    if (!!manifestHash !== !!b.records[NATIVE_MANIFEST] || manifestHash && hash(get(NATIVE_MANIFEST)) !== manifestHash) fail('ANCHOR_MISMATCH');
    // Existing digests cover the original serialized field order. Validate with
    // Zod but retain the raw object for those comparisons; parsing reorders keys.
    const owner = get('launch-owner.json'); parse(ownerSchema, owner);
    const ledger = get('ledger.json'), offer = parse(offerSchema, get('terminal-offer-v1.json'));
    for (const n of DYNAMIC) if (b.records[n] && (!get(n) || typeof get(n) !== 'object' || Array.isArray(get(n)))) fail('RECORD_SCHEMA_INVALID');
    if (owner.context.bootId !== owner.owner.bootId || owner.clockAnchor.bootId !== owner.context.bootId || owner.clockAnchor.deadline !== owner.context.deadline ||
        Date.parse(owner.context.deadline) <= owner.clockAnchor.wallMs || Date.parse(owner.context.deadline) - owner.clockAnchor.wallMs > 1800000) fail('CONTEXT_MISMATCH');
    if (hash(owner.context) !== anchor.contextHash || hash(ledger?.context) !== anchor.contextHash || offer.executionId !== anchor.executionId) fail('CONTEXT_MISMATCH');
    if (!Array.isArray(ledger.entries) || ledger.entries.length !== 3 || new Set(ledger.entries.map(e => e.role)).size !== 3 || ledger.entries.some(e =>
      !['controller', 'guard', 'worker'].includes(e.role) || !['bound', 'retired'].includes(e.state) || hash({ ...e, state: 'bound' }) !== anchor.entryHashes[e.role])) fail('LEDGER_MISMATCH');
    const claim = get('terminal-claim-v1.json') && parse(claimSchema, get('terminal-claim-v1.json'));
    const result = get('terminal-result-v1.json') && parse(resultSchema, get('terminal-result-v1.json'));
    const finish = get('terminal-finish-v1.json') && parse(finishSchema, get('terminal-finish-v1.json'));
    const closed = get('terminal-closed-v1.json') && parse(closedSchema, get('terminal-closed-v1.json'));
    const reference = event ? { eventId: event.eventId, requestHash: hash(event) } : claim || result;
    for (const r of [claim, result, finish, closed].filter(Boolean)) linked(r, anchor.executionId, reference);
    const T = Date.parse(owner.context.deadline), monoT = BigInt(owner.clockAnchor.monotonicUs) + BigInt(T - owner.clockAnchor.wallMs) * 1000n;
    if (claim && (claim.until > T + 60000 || BigInt(claim.untilMonotonicUs) > monoT + 60000000n || claim.until <= owner.clockAnchor.wallMs || BigInt(claim.untilMonotonicUs) <= BigInt(owner.clockAnchor.monotonicUs))) fail('CLAIM_DEADLINE_INVALID');
    if (result && !claim && !(result.status === 'not-started' && !result.notifyAttempted && !result.actionMayHaveCompleted && !result.controllerExitVerified && ['armed', 'publication-prepare', 'claim'].includes(result.failureStage))) fail('CLAIM_MISSING');
    if (finish && (!result || result.status !== 'stopped' || !finish.guardExitVerified || finish.status !== 'stopped')) fail('RESULT_CHAIN_INVALID');
    if (closed && !finish) fail('RESULT_CHAIN_INVALID');
    if (result?.guardExitVerified) fail('FACTS_CONTRADICT');
    if (finish && ['notifyAttempted', 'readyObserved', 'controllerExitVerified', 'workerExitVerified', 'actionMayHaveCompleted'].some(k => finish[k] !== result[k]) ||
      closed && Object.keys(finish).some(k => !['verified', 'released'].includes(k) && !same(finish[k], closed[k]))) fail('RESULT_CHAIN_INVALID');
    const leaseRaw = get('lease.json'); let lease = null, leaseState = leaseRaw ? 'unrelated-held' : 'absent';
    if (leaseRaw) {
      const parsed = leaseSchema.safeParse(leaseRaw);
      if (parsed.success && parsed.data.executionId === anchor.executionId && same({ pid: parsed.data.owner.pid, bootId: parsed.data.owner.bootId, startTime: parsed.data.owner.startTime }, owner.owner)) {
        lease = parsed.data; leaseState = 'original-held';
      }
    }
    if (closed && (leaseRaw || ledger.execution?.state !== 'complete' || ledger.entries.some(e => e.state !== 'retired'))) fail('CLOSED_CHAIN_INVALID');
    if (lease && (!claim || !ledger.execution || !['active', 'complete'].includes(ledger.execution.state) || ledger.execution.leaseId !== lease.leaseId) && !(claim && hash(ledger.execution) === anchor.initialExecutionHash)) fail('LEASE_LEDGER_MISMATCH');
    if (!claim && !result && (hash(ledger.execution) !== anchor.initialExecutionHash || ledger.entries.some(e => e.state !== 'bound'))) fail('LEDGER_MISMATCH');
    if (result?.status === 'stopped' && ledger.entries.some(e => ['controller', 'worker'].includes(e.role) && e.state !== 'retired')) fail('RESULT_LEDGER_MISMATCH');
    if (!leaseRaw && ledger.execution?.state === 'active') fail('LEASE_MISSING');
    let phase = !claim ? 'prepared' : 'claimed-incomplete';
    if (result) phase = result.status === 'stopped' ? 'stopped-awaiting-close' : result.status === 'unknown' ? 'action-unknown' : 'not-started';
    if (finish) phase = 'release-unverified'; if (closed) phase = 'closed-recorded';
    const nativeRecorded = [result, finish, closed].some(r => r?.evidence === 'native-adapter-local-unaccepted');
    if ([result, finish, closed].filter(Boolean).some(r => r.evidence !== (manifestHash ? 'native-adapter-local-unaccepted' : 'local-injected-only'))) fail('EVIDENCE_MISMATCH');
    const observations = await observeContext(owner);
    // One final read rejects drift during the process/root observations; never retries.
    if (!stable(b, await snapshot(directory))) fail('SNAPSHOT_CHANGED');
    const findings = [];
    if (leaseState === 'unrelated-held') findings.push('UNKNOWN_LEASE_PRESERVED');
    if (observations.ownerState !== 'alive') findings.push('ORIGINAL_OWNER_NOT_CONFIRMED_ALIVE');
    if (observations.rootState !== 'matching') findings.push('PROJECT_ROOT_NOT_CONFIRMED');
    if (claim && !result) findings.push('RESULT_MISSING');
    if (result?.status === 'stopped' && !closed) findings.push('EXTERNAL_CLOSE_NOT_COMPLETE');
    if (finish && !closed) findings.push('RELEASE_NOT_PROVEN_BY_CLOSED_RECORD');
    return freeze({ version: 1, ...flags, nativeEvidence: nativeRecorded, status: 'observed', phase, executionId: anchor.executionId,
      evidence: 'anchored-local-records-only', requestCorrelation: event ? 'event-hash-checked' : 'hash-linked-only',
      leaseState, ...observations, findings, failureStage: result?.failureStage || null, ...(result?.nativeFailureCode ? { nativeFailureCode: result.nativeFailureCode } : {}),
      ...(result?.failure ? { failure: result.failure } : {}),
      recordedFacts: result ? Object.fromEntries(['notifyAttempted', 'readyObserved', 'controllerExitVerified', 'workerExitVerified', 'guardExitVerified', 'actionMayHaveCompleted'].map(k => [k, (closed || finish || result)[k]])) : null,
      recordedCompletion: !!closed });
  } catch (e) {
    const known = new Set(['OPTIONS_INVALID', 'RECORD_SCHEMA_INVALID', 'DIRECTORY_UNVERIFIED', 'DIRECTORY_CHANGED', 'FILE_ATTRIBUTES_INVALID', 'FILE_CHANGED',
      'RECORD_JSON_INVALID', 'SNAPSHOT_CHANGED', 'IMMUTABLE_RECORD_MISSING', 'ANCHOR_MISMATCH', 'REQUEST_MISMATCH', 'CONTEXT_MISMATCH', 'LEDGER_MISMATCH',
      'CLAIM_DEADLINE_INVALID', 'CLAIM_MISSING', 'FACTS_CONTRADICT', 'RESULT_CHAIN_INVALID', 'CLOSED_CHAIN_INVALID', 'LEASE_LEDGER_MISMATCH', 'LEASE_MISSING', 'RESULT_LEDGER_MISMATCH', 'EVIDENCE_MISMATCH']);
    // Snapshot an untrusted thrown field once; getters must not swap a validated
    // code for private text between the membership check and output.
    let code = 'READ_UNAVAILABLE';
    try { const value = e?.reviewCode; if (known.has(value)) code = value; } catch { /* Fixed fallback only. */ }
    return freeze({ version: 1, ...flags, status: 'unverified', phase: 'unavailable', stage, code, recordedCompletion: false });
  }
}
module.exports = { captureTerminalReviewAnchor, inspectTerminalExecution };
