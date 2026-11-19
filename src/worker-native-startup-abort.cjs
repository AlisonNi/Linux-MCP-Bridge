'use strict';
// Native Startup Abort: a strictly bounded, in-process, non-serializable
// authority that exists ONLY before the E2 terminal permit is established.
// It never reuses an E2 permit, never reads allowStop, never extends T, and
// never exposes a stop method to any MCP client. systemd stop has no atomic
// expected-InvocationID comparison, so every target is independently
// identified and the submitted/exited/cleanup states are kept separate.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { constants } = require('node:fs');
const { isDeepStrictEqual: same } = require('node:util');
const { processIdentity } = require('./worker-prototype.cjs');
const { key, live, hash } = require('./worker-product-scope.cjs');
const { sampleClock } = require('./worker-activation.cjs');

const STARTUP_BUDGET_MS = 45000;
const ABSOLUTE_SAFETY_MS = 51000;
const RESULT = 'native-startup-abort-result.json';
// Once an E2 offer is published the startup authority is gone. This is the
// strict handoff boundary: no overlap with the E2 terminal stop authority.
const E2_FILES = ['terminal-offer-v1.json', 'terminal-claim-v1.json', 'lease.json',
  'terminal-result-v1.json', 'terminal-finish-v1.json', 'terminal-closed-v1.json'];
const fail = suffix => { throw Object.assign(new Error('WORKER_STARTUP_ABORT_' + suffix), { code: 'WORKER_STARTUP_ABORT_' + suffix }); };
const authorities = new WeakMap();
const statusProjection = s => s && { version: s.version, mode: s.mode, launchId: s.launchId, generations: s.generations };
const ownerProjection = o => o && { version: o.version, mode: o.mode, launchId: o.launchId, owner: o.owner, clockAnchor: o.clockAnchor, context: o.context };

async function once(registry, name, value) {
  await registry.check(); const file = path.join(registry.directory, name), temp = file + '.' + crypto.randomUUID(); let h;
  try {
    await fs.mkdir(file + '.claim', { mode: 0o700 });
    try { await fs.lstat(file); fail('EVIDENCE_CONFLICT'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    h = await fs.open(temp, 'wx', 0o600); await h.writeFile(JSON.stringify(value)); await h.sync(); await h.close(); h = null;
    await fs.rename(temp, file);
    const dir = await fs.open(registry.directory, 'r'); try { await dir.sync(); } finally { await dir.close(); }
  } finally { await h?.close(); await fs.unlink(temp).catch(e => { if (e.code !== 'ENOENT') throw e; }); }
}

// S is sampled immediately before the first real submit, after the owner and
// generations are pinned. W = min(45s startup budget, T, S + 51s): the 51s
// C3-B cap can only tighten, never lengthen, the startup budget or T.
function issueStartupAbort({ registry, owner, status, untilWall, untilMono, clock = sampleClock } = {}) {
  if (!registry || typeof registry.check !== 'function' || typeof registry.directory !== 'string' ||
      !owner || owner.version !== 2 || !owner.launchId || !owner.clockAnchor ||
      !owner.owner || !status || status.launchId !== owner.launchId || !status.generations ||
      !Number.isSafeInteger(untilWall) || typeof untilMono !== 'bigint' || typeof clock !== 'function') fail('ISSUE_INVALID');
  const S = clock();
  const T = Date.parse(registry.context.deadline);
  const anchorMono = BigInt(owner.clockAnchor.monotonicUs);
  const monoT = anchorMono + BigInt(T - owner.clockAnchor.wallMs) * 1000n;
  if (!Number.isSafeInteger(T) || S.wallMs >= T || anchorMono > BigInt(S.monotonicUs)) fail('ISSUE_INVALID');
  const deadlineWall = Math.min(untilWall, T, S.wallMs + ABSOLUTE_SAFETY_MS);
  const budgetMono = untilMono < monoT ? untilMono : monoT;
  const safetyMono = BigInt(S.monotonicUs) + BigInt(ABSOLUTE_SAFETY_MS) * 1000n;
  const permit = Object.freeze({});
  const binding = {
    registry, owner, ownerKey: key(owner.owner), clock, launchId: owner.launchId,
    generations: Object.freeze({ ...status.generations }), contextHash: hash(registry.context),
    anchor: owner.clockAnchor, S, T, untilWall, deadlineWall,
    deadlineMono: budgetMono < safetyMono ? budgetMono : safetyMono,
    pinnedOwner: hash(ownerProjection(owner)), pinnedStatus: hash(statusProjection(status)),
    targets: new Map(), unacknowledged: [], consumed: new Set(), state: 'armed', released: false,
    releaseReason: null, lastWall: S.wallMs, lastMono: BigInt(S.monotonicUs), poisoned: false, evidence: null
  };
  authorities.set(permit, binding);
  return permit;
}

// Only an unambiguous systemd-run ACK creates a stop-eligible target.
function registerStartupAbortTarget(permit, role, entry) {
  const b = authorities.get(permit);
  if (!b || b.state !== 'armed' || !['worker', 'controller', 'guard'].includes(role) ||
      !entry || typeof entry.unit !== 'string' || b.generations[role] !== entry.generationId) fail('TARGET_INVALID');
  b.targets.set(entry.unit, Object.freeze({ role, generationId: entry.generationId, acknowledged: true }));
}
function noteStartupAbortUnacknowledged(permit, role, unit) {
  const b = authorities.get(permit);
  if (!b || b.state !== 'armed') fail('TARGET_INVALID');
  b.unacknowledged.push(Object.freeze({ role, unit, acknowledged: false }));
}

async function verifyStartupAbort(registry, permit, expected, action) {
  const b = authorities.get(permit);
  if (!b || b.registry !== registry || b.state !== 'armed' || b.released || b.poisoned || action !== 'stop') fail('PERMIT_INVALID');
  const now = b.clock(), mono = BigInt(now.monotonicUs);
  if (now.wallMs < b.lastWall || mono < b.lastMono) { b.poisoned = true; fail('CLOCK_CHANGED'); }
  b.lastWall = now.wallMs; b.lastMono = mono;
  if (now.wallMs >= b.deadlineWall || mono >= b.deadlineMono) { b.poisoned = true; fail('WINDOW_EXPIRED'); }
  await registry.check();
  if (hash(registry.context) !== b.contextHash) fail('CONTEXT_CHANGED');
  if (!same(key(await processIdentity()), b.ownerKey)) fail('OWNER_CHANGED');
  await live(b.ownerKey);
  if (hash(ownerProjection(await registry.read('launch-owner.json'))) !== b.pinnedOwner ||
      hash(statusProjection(await registry.read('launch-status.json'))) !== b.pinnedStatus) fail('PINNED_STATE_CHANGED');
  for (const name of E2_FILES) if (await registry.read(name)) fail('E2_FORMED');
  const target = b.targets.get(expected?.unit);
  if (!target || !target.acknowledged || target.generationId !== b.generations[target.role]) fail('TARGET_INVALID');
  if (typeof expected?.invocationId !== 'string' || !/^[a-f0-9]{32}$/.test(expected.invocationId) ||
      !expected.processIdentity || !Number.isSafeInteger(expected.processIdentity.pid) ||
      expected.processIdentity.pid === process.pid || typeof expected.controlGroup !== 'string') fail('IDENTITY_INVALID');
  return Object.freeze({ role: target.role, generationId: target.generationId, launchId: b.launchId, deadlineWall: b.deadlineWall });
}

// Claimed BEFORE the stop command. A lost ACK, timeout, changed identity or a
// repeated call all leave this quota consumed forever; no retry, no replay.
async function claimStartupAbortQuota(registry, permit, expected, binding) {
  const b = authorities.get(permit);
  if (!b || b.state !== 'armed' || b.consumed.has(expected.unit)) fail('QUOTA_CONSUMED');
  b.consumed.add(expected.unit);
  const name = 'native-startup-abort-' + binding.role + '.quota.json';
  const record = { version: 1, launchId: b.launchId, generationId: binding.generationId,
    unit: expected.unit, invocationId: expected.invocationId, claimedAt: new Date().toISOString(), deploymentReady: false };
  let handle;
  try {
    handle = await fs.open(path.join(registry.directory, name),
      constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    await handle.writeFile(JSON.stringify(record)); await handle.sync();
  } catch (error) { if (error.code === 'EEXIST') fail('QUOTA_CONSUMED'); fail('QUOTA_UNVERIFIED'); }
  finally { await handle?.close(); }
  const dir = await fs.open(registry.directory, constants.O_RDONLY | constants.O_DIRECTORY);
  try { await dir.sync(); } finally { await dir.close(); }
  return record;
}

function releaseStartupAbort(permit, reason) {
  const b = authorities.get(permit);
  if (!b || b.released) return;
  b.state = 'closed'; b.released = true; b.releaseReason = reason;
}
function startupAbortState(permit) {
  const b = authorities.get(permit);
  if (!b) return Object.freeze({ exists: false, armed: false, released: false });
  return Object.freeze({ exists: true, armed: b.state === 'armed', released: b.released, releaseReason: b.releaseReason,
    launchId: b.launchId, S: b.S.wallMs, T: b.T, untilWall: b.untilWall, deadlineWall: b.deadlineWall,
    startBudgetMs: STARTUP_BUDGET_MS, safetyCapMs: ABSOLUTE_SAFETY_MS,
    targets: [...b.targets.keys()], unacknowledged: [...b.unacknowledged], consumed: [...b.consumed],
    evidencePersisted: b.evidence?.evidencePersisted === true });
}
async function assertStartupHandoff(permit) {
  const b = authorities.get(permit);
  if (!b || !b.released || b.state !== 'closed') fail('HANDOFF_REFUSED');
  // An authority that was poisoned, spent quota or already executed an abort is
  // a failure closure, never a clean startup-to-E2 handoff.
  if (b.poisoned || b.evidence || b.consumed.size) fail('HANDOFF_REFUSED');
  const startup = await b.registry.read('native-startup-result.json');
  if (startup?.status !== 'verified') fail('HANDOFF_REFUSED');
  // The handoff is only valid while no E2 offer/claim/lease exists: after E2
  // is formed the startup authority must never coexist with a terminal permit.
  for (const name of E2_FILES) if (await b.registry.read(name)) fail('E2_FORMED');
  return true;
}

// frozen / stop-submitted / exit-verified / cleanup-unverified are four
// distinct outcomes; evidence persistence is reported separately.
async function executeStartupAbort({ registry, driver, permit, reason = 'startup-failed' } = {}) {
  const b = authorities.get(permit);
  if (!b) fail('PERMIT_INVALID');
  if (b.evidence) return b.evidence;
  // A released/handed-off or poisoned authority never reaches any stop action.
  // Returning the cached frozen result keeps repetition idempotent; a clean
  // handoff leaves no cached result and is refused outright.
  if (b.released || b.state !== 'armed' || b.poisoned) fail('PERMIT_INVALID');
  const frozenAt = b.clock(), rows = [];
  // Entering the safety freeze is itself the first observable state. Once the
  // double-clock sample is past W, no stop action may be submitted at all:
  // late ACKs/replies from an earlier attempt cannot re-open the decision.
  const windowExpired = frozenAt.wallMs >= b.deadlineWall || BigInt(frozenAt.monotonicUs) >= b.deadlineMono;
  if (windowExpired) b.poisoned = true;
  const adapter = !windowExpired && driver && typeof driver.startupIdentity === 'function' &&
    typeof driver.abortStartupUnit === 'function' && typeof driver.observeStartupAbort === 'function';
  const targets = [...b.targets.entries()].sort((a, c) =>
    ['guard', 'controller', 'worker'].indexOf(a[1].role) - ['guard', 'controller', 'worker'].indexOf(c[1].role));
  for (const [unit, target] of targets) {
    const row = { role: target.role, unit, generationId: target.generationId, acknowledged: true,
      identityVerified: false, quotaClaimed: false, stopSubmitted: false, stopAck: false,
      processGone: false, groupEmpty: false, identityMatched: false, snapshotsMatch: false,
      outcome: 'frozen-no-identity', refusal: null };
    try {
      if (windowExpired) { row.outcome = 'frozen-window-expired'; row.refusal = 'WORKER_STARTUP_ABORT_WINDOW_EXPIRED'; rows.push(row); continue; }
      if (!adapter) { row.outcome = 'frozen-no-adapter'; rows.push(row); continue; }
      const first = await driver.startupIdentity(unit, { permit, phase: 'preflight' });
      if (!first || first.absent || !first.expected || !first.snapshotsMatch) { row.outcome = 'frozen-identity-unverified'; rows.push(row); continue; }
      row.identityVerified = true;
      const binding = await verifyStartupAbort(registry, permit, first.expected, 'stop');
      await claimStartupAbortQuota(registry, permit, first.expected, binding);
      row.quotaClaimed = true;
      const submitted = await driver.abortStartupUnit(first.expected, { permit });
      row.stopSubmitted = !!submitted?.submitted; row.stopAck = !!submitted?.acknowledged;
      const observed = await driver.observeStartupAbort(first.expected, { permit });
      row.processGone = !!observed?.processGone; row.groupEmpty = !!observed?.groupEmpty;
      row.identityMatched = !!observed?.identityMatched; row.snapshotsMatch = !!observed?.snapshotsMatch;
      row.outcome = !row.stopAck ? 'unknown' : !row.processGone || !row.groupEmpty || !row.identityMatched || !row.snapshotsMatch ?
        'stop-submitted' : 'exit-verified';
    } catch (error) {
      row.refusal = /^WORKER_(STARTUP_ABORT|SYSTEMD)_[A-Z0-9_]+$/.test(error.code || '') ? error.code : 'UNVERIFIED';
      // A refusal of identity/authority is a frozen outcome, not an unknown
      // result. Only a command that may already have been submitted, or a
      // lost/uncertain ACK after the quota was spent, stays "unknown".
      row.outcome = row.stopSubmitted || row.quotaClaimed && /STOP_UNCERTAIN|TIMEOUT|UNVERIFIED/.test(row.refusal) ?
        'unknown' : 'frozen-refused';
    }
    rows.push(row);
  }
  // A late ACK/reply may arrive after W. Sampling the decision clock again
  // keeps "entered safety freeze", "stop submitted", "process/group exit" and
  // "cleanup verified" as separate states: an out-of-window finish can still
  // persist evidence but can never be reported as verified cleanup.
  const finished = b.clock();
  const finishedOutside = finished.wallMs >= b.deadlineWall || BigInt(finished.monotonicUs) >= b.deadlineMono;
  // No target at all is still an unverified failure closure, never "zero left".
  const unverifiedTargets = rows.length === 0 ? 1 :
    b.targets.size + b.unacknowledged.length - rows.filter(r => r.outcome === 'exit-verified').length;
  const allExited = rows.length > 0 && rows.every(r => r.outcome === 'exit-verified');
  const cleanupVerified = allExited && unverifiedTargets === 0 && !windowExpired && !finishedOutside;
  const result = { version: 1, kind: 'native-startup-abort', launchId: b.launchId, reason,
    S: b.S.wallMs, T: b.T, startBudgetMs: STARTUP_BUDGET_MS, safetyCapMs: ABSOLUTE_SAFETY_MS,
    deadlineWall: b.deadlineWall, deadlineMonotonicUs: b.deadlineMono.toString(),
    frozenAt: frozenAt.wallMs, frozenMonotonicUs: String(frozenAt.monotonicUs),
    decisionClockAt: finished.wallMs, decisionMonotonicUs: String(finished.monotonicUs), finishedAt: Date.now(),
    frozen: true, stopSubmitted: rows.some(r => r.stopSubmitted),
    processGone: rows.length > 0 && rows.every(r => r.processGone),
    groupEmpty: rows.length > 0 && rows.every(r => r.groupEmpty), evidencePersisted: false,
    withinWindow: !windowExpired && !finishedOutside, windowExpiredAtFreeze: windowExpired, windowExpiredAtFinish: finishedOutside,
    cleanupVerified, unverifiedTargets, unacknowledged: Object.freeze([...b.unacknowledged]),
    roles: Object.freeze(rows.map(r => Object.freeze(r))), deploymentReady: false,
    atomicSystemdStop: false, evidence: 'native-startup-abort-local-injected' };
  let persisted;
  try { await once(registry, RESULT, result); persisted = Object.freeze({ ...result, evidencePersisted: true, cleanupVerified }); }
  catch { persisted = Object.freeze({ ...result, evidencePersisted: false, cleanupVerified: false,
    unverifiedTargets: Math.max(1, unverifiedTargets) }); }
  b.evidence = persisted; b.state = 'closed'; b.released = true; b.releaseReason = reason;
  return persisted;
}
async function readStartupAbortResult(registry) {
  await registry.check(); return registry.read(RESULT);
}
module.exports = { STARTUP_BUDGET_MS, ABSOLUTE_SAFETY_MS, RESULT,
  issueStartupAbort, registerStartupAbortTarget, noteStartupAbortUnacknowledged, verifyStartupAbort,
  claimStartupAbortQuota, releaseStartupAbort, startupAbortState, assertStartupHandoff,
  executeStartupAbort, readStartupAbortResult };
