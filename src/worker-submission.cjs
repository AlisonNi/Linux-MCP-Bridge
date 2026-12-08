'use strict';
const { workspaceWorkerAllowed } = require('./public.cjs');
// Worker-only native submission prototype. No native command implementation is selected by default.
const fs = require('node:fs/promises');
const proc = require('./worker-proc.cjs');
const { constants } = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { openInstanceRegistry, isInstanceRegistry } = require('./worker-instances.cjs');
const { sampleClock, createActivationVerifier } = require('./worker-activation.cjs');
const { isPausedLedgerReader, matchesPausedLedgerReader, sharesPausedReadBudget } = require('./worker-registration-ledger.cjs');
const { registrationMode } = require('./worker-registration-policy.cjs');
const { isPausedStateReader, matchesPausedStateReader } = require('./worker-registration-state.cjs');
const { loadPrototype, processIdentity } = require('./worker-prototype.cjs');
const { authorizationFingerprint } = require('./worker-guard.cjs');
const { claimWindowMs, workerExecStartUs, confirmSubmission } = require('./worker-startup-budget.cjs');
const ENTRY = path.join(__dirname, 'worker-native-worker.cjs');
const UNPARSED_BINDING_LEASE = Symbol('unparsed-private-binding-lease');
const REQUEST = 'native-worker-request.json', OUTCOME = 'native-worker-outcome.json', ENTERED = 'native-worker-entered.json';
const fail = suffix => { const code = 'WORKER_NATIVE_' + suffix; throw Object.assign(new Error(code), { code }); };
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const cleanPath = p => typeof p === 'string' && path.isAbsolute(p) && path.normalize(p) === p && !/[\x00-\x1f\x7f%$]/.test(p);
async function once(registry, name, value, beforeWrite) {
  await registry.check(); beforeWrite?.(); let file;
  try { file = await fs.open(path.join(registry.directory, name), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    await file.writeFile(JSON.stringify(value)); await file.sync(); }
  finally { await file?.close(); }
  const dir = await fs.open(registry.directory, constants.O_RDONLY | constants.O_DIRECTORY);
  try { await dir.sync(); } finally { await dir.close(); }
}
// The parent polls this record before the socket exists. Publish complete JSON
// under a one-shot claim, and recheck the dispatch deadline before publication.
async function publishNativeEntered(registry, role, value, checkClock) {
  await registry.check();
  const target = path.join(registry.directory, 'native-' + role + '-entered.json');
  const temp = target + '.' + crypto.randomUUID();
  await fs.mkdir(target + '.claim', { mode: 0o700 });
  let file;
  try {
    try { await fs.lstat(target); fail('ENTRY_EXPIRED_OR_CHANGED'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    file = await fs.open(temp, 'wx', 0o600);
    await file.writeFile(JSON.stringify(value)); await file.sync(); await file.close(); file = null;
    await registry.check(); checkClock();
    await fs.rename(temp, target);
    const dir = await fs.open(registry.directory, constants.O_RDONLY | constants.O_DIRECTORY);
    try { await dir.sync(); } finally { await dir.close(); }
  } finally { await file?.close(); await fs.unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
}
function budget(anchor, context, now) {
  // Reuse strict anchor validation; never create a replacement for a missing original anchor.
  createActivationVerifier({ anchor, context });
  if (!Number.isSafeInteger(now?.wallMs) || typeof now.monotonicUs !== 'string' || !/^\d{1,20}$/.test(now.monotonicUs)) fail('CLOCK_INVALID');
  const mono = BigInt(now.monotonicUs), origin = BigInt(anchor.monotonicUs);
  if (now.wallMs < anchor.wallMs || mono < origin) fail('CLOCK_CHANGED');
  const leftWall = Date.parse(context.deadline) - now.wallMs;
  const cutoff = origin + BigInt(Date.parse(context.deadline) - anchor.wallMs) * 1000n;
  const leftMono = Number((cutoff - mono) / 1000n);
  const remainingMs = Math.min(leftWall, leftMono);
  if (remainingMs <= 0) fail('EXPIRED');
  const wallCutoff = mono + BigInt(leftWall) * 1000n;
  return { mono, cutoff: wallCutoff < cutoff ? wallCutoff : cutoff, remainingMs };
}
async function ownerAlive(owner, registry, self, pausedLedgerReader = null, pausedLedgerSnapshot = null) {
  const pid = owner?.owner?.pid;
  if (!Number.isSafeInteger(pid) || pid <= 0 || self && pid !== process.pid) fail('OWNER_CHANGED');
  const p = await processIdentity(pid);
  const uid = (await proc.readProcText('/proc/' + pid + '/status')).match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
  const ledger = pausedLedgerSnapshot || (pausedLedgerReader ? await pausedLedgerReader.inspect() : await registry.inspect());
  if (!['pid', 'bootId', 'startTime'].every(k => p[k] === owner.owner[k]) || ['Z', 'X'].includes(p.state) ||
      !uid || uid.slice(1).some(v => Number(v) !== process.getuid()) ||
      ledger.entries.some(e => e.state === 'bound' && e.observed?.processIdentity.pid === pid)) fail('OWNER_CHANGED');
}
async function pausedLease(registry) {
  // Used only for denial-only polling during an explicit private binding pause.
  await registry.check(); let h;
  try {
    h = await fs.open(path.join(registry.directory, 'lease.json'), constants.O_RDONLY | constants.O_NOFOLLOW);
    const st = await h.stat();
    // Keep the original strict predicates and code; attach only fixed diagnostics.
    const check = !st.isFile() ? 'TYPE' : st.uid !== process.getuid() ? 'UID' :
      (st.mode & 0o777) !== 0o600 ? 'MODE' : st.nlink !== 1 ? 'LINKS' : st.size > 65536 ? 'SIZE' : null;
    if (check) {
      const error = Object.assign(new Error('WORKER_NATIVE_SCOPE_CHANGED'), { code: 'WORKER_NATIVE_SCOPE_CHANGED',
        leaseObservation: Object.freeze({ point: 'STAT', check }) }); throw error;
    }
    const buffer = Buffer.alloc(65537); let size = 0;
    while (size < buffer.length) { const r = await h.read(buffer, size, buffer.length - size, null); if (!r.bytesRead) break; size += r.bytesRead; }
    if (size > 65536) fail('SCOPE_CHANGED');
    try { const value = JSON.parse(buffer.subarray(0, size).toString('utf8')); return value && typeof value === 'object' ? value : UNPARSED_BINDING_LEASE; } catch { return UNPARSED_BINDING_LEASE; }
  } catch (e) { if (e.code === 'ENOENT') return null; throw e; } finally { await h?.close(); }
}
async function scope(registry, { self = false, allowBound = false, role = 'worker', denialOnlyMutationView = false, registrationView = false, pausedLedgerReader = null, pausedStateReader = null, registrationLeasePause = null, registrationPublicationPause = null } = {}) {
  if (!['worker', 'controller', 'guard'].includes(role)) fail('ROLE_INVALID');
  if (pausedLedgerReader && (!registrationView || !['controller', 'guard'].includes(role) || !isPausedLedgerReader(pausedLedgerReader, registry))) fail('SCOPE_CHANGED');
  if (pausedStateReader && (!registrationView || !['controller', 'guard'].includes(role) || !isPausedStateReader(pausedStateReader, registry))) fail('SCOPE_CHANGED');
  if (registrationLeasePause !== null && (!registrationView || !pausedStateReader || !pausedLedgerReader)) fail('SCOPE_CHANGED');
  const publication = registrationPublicationPause !== null ? require('./worker-registration-publication.cjs') : null;
  const publicationTarget = publication ? publication.publicationPauseTarget(registrationPublicationPause) : null;
  if (registrationPublicationPause !== null && (!registrationView || !pausedStateReader || !pausedLedgerReader || !publicationTarget)) fail('SCOPE_CHANGED');
  await registry.check();
  // Compare genuine process-local capabilities before invoking a reader.
  function validateReaders(spec) {
    const mode = registrationMode(spec);
    if (!mode || pausedStateReader && !matchesPausedStateReader(pausedStateReader, registry, mode.identityRecheck) ||
        pausedLedgerReader && !matchesPausedLedgerReader(pausedLedgerReader, registry, mode.ledgerIdentityRecheck) ||
        mode.ledgerIdentityRecheck && (pausedStateReader || pausedLedgerReader) &&
          !sharesPausedReadBudget(pausedLedgerReader, pausedStateReader, registry, mode.identityRecheck)) fail('SCOPE_CHANGED');
  }
  if (pausedStateReader || pausedLedgerReader) validateReaders(await registry.read('native-' + role + '-request.json'));
  const owner = await registry.read('launch-owner.json');
  const status = publicationTarget === 'state' ? publication.observePublicationPause(registrationPublicationPause, registry, role,
    await registry.read('native-' + role + '-request.json'), 'state', pausedStateReader, pausedLedgerReader).snapshot :
    pausedStateReader ? await pausedStateReader.read() : await registry.read('launch-status.json');
  if (registrationView) {
    if (!['controller', 'guard'].includes(role)) fail('ROLE_INVALID');
    validateReaders(await registry.read('native-' + role + '-request.json'));
  }
  const ledger = publicationTarget === 'ledger' ? publication.observePublicationPause(registrationPublicationPause, registry, role,
    await registry.read('native-' + role + '-request.json'), 'ledger', pausedStateReader, pausedLedgerReader).snapshot :
    pausedLedgerReader ? await pausedLedgerReader.inspect() : await registry.inspect();
  const lease = registrationLeasePause !== null ? require('./worker-registration-release.cjs').observeLeasePause(registrationLeasePause,
    registry, role, await registry.read('native-' + role + '-request.json'), pausedStateReader, pausedLedgerReader) :
    denialOnlyMutationView || registrationView ? await pausedLease(registry) : await registry.read('lease.json');
  if (denialOnlyMutationView && !['controller', 'guard'].includes(role)) fail('ROLE_INVALID');
  if (owner?.version !== 2 || owner.mode !== 'staged-guard' || !same(owner.context, registry.context) ||
      status?.version !== 2 || status.mode !== owner.mode || status.launchId !== owner.launchId || !(registrationView ? ['starting', 'registering'].includes(status.phase) : status.phase === 'starting') ||
      ledger.execution?.state === 'active' && !registrationView || lease && !denialOnlyMutationView && !registrationView) fail('SCOPE_CHANGED');
  const entry = ledger.entries.find(e => e.role === role && e.generationId === status.generations?.[role]);
  if (!entry || !(entry.state === 'reserved' || allowBound && entry.state === 'bound')) fail('GENERATION_CHANGED');
  const root = registry.context.workspace, st = await fs.lstat(root.root);
  if (!st.isDirectory() || st.isSymbolicLink() || await fs.realpath(root.root) !== root.root ||
      String(st.dev) !== root.dev || String(st.ino) !== root.ino) fail('ROOT_CHANGED');
  const config = await registry.read('prototype.json'); if (!config) fail('CONFIG_MISSING');
  const { workspace, deadline } = await loadPrototype(path.join(registry.directory, 'prototype.json'));
  if (!workspaceWorkerAllowed(workspace) || workspace.id !== root.id || workspace.root !== root.root ||
      deadline !== Date.parse(registry.context.deadline) || authorizationFingerprint(workspace, deadline) !== registry.context.authorizationHash)
    fail('AUTHORIZATION_CHANGED');
  await ownerAlive(owner, registry, self, pausedLedgerReader, publicationTarget === 'ledger' ? ledger : null); return { owner, status, entry, workspace, ...(denialOnlyMutationView || registrationView ? { deniedLeaseSnapshot: lease } : {}), ...(registrationView ? { registrationLedger: ledger } : {}) };
}
function validatePlan(plan, registry, state) {
  if (!plan || Object.keys(plan).sort().join(',') !== 'admissionClosed,context,generationId,launchId,properties,role,unit' ||
      plan.role !== 'worker' || plan.admissionClosed !== true || !same(plan.context, registry.context) ||
      plan.launchId !== state.owner.launchId || plan.generationId !== state.entry.generationId || plan.unit !== state.entry.unit)
    fail('PLAN_INVALID');
  const p = plan.properties;
  if (!p || Object.keys(p).sort().join(',') !== 'KillMode,NoNewPrivileges,Restart,RuntimeMaxUSec,SendSIGKILL,TimeoutStopUSec,UMask' ||
      p.KillMode !== 'control-group' || p.NoNewPrivileges !== true || p.Restart !== 'no' || p.SendSIGKILL !== true ||
      p.TimeoutStopUSec !== 15000000 || p.UMask !== 0o077 || !Number.isSafeInteger(p.RuntimeMaxUSec) ||
      p.RuntimeMaxUSec <= 0 || p.RuntimeMaxUSec > 1800000000) fail('PLAN_INVALID');
}
function nativeWorkerCommandArgs(spec, directory) {
  // CLI setters use Sec names in v245, while systemctl show exposes USec properties.
  const props = ['Type=exec', 'KillMode=control-group', 'SendSIGKILL=yes', 'Restart=no', 'UMask=0077', 'NoNewPrivileges=yes',
    'TimeoutStartSec=' + workerExecStartUs(spec) + 'us', 'TimeoutStopSec=15s', 'RuntimeMaxSec=' + spec.runtimeMaxUs + 'us',
    'WorkingDirectory=' + directory, 'Environment=PATH=/usr/bin:/bin',
    'UnsetEnvironment=NODE_OPTIONS NODE_PATH LD_PRELOAD LD_LIBRARY_PATH BASH_ENV ENV'];
  return ['--user', '--collect', '--no-ask-password', '--no-block', '--unit=' + spec.unit,
    ...props.map(p => '--property=' + p), '--', process.execPath, ENTRY, directory];
}
function createNativeWorkerSubmitter({ registry, command, clock = sampleClock } = {}) {
  if (!isInstanceRegistry(registry) || typeof command !== 'function' || typeof clock !== 'function') fail('INJECTED_COMMAND_REQUIRED');
  if (![registry.directory, process.execPath, ENTRY].every(cleanPath)) fail('PATH_INVALID');
  let used = false;
  return Object.freeze({ deploymentReady: false, evidence: 'injected-worker-submission-only',
    async submit(plan, { signal, phaseCutoff, acknowledge, onFailure } = {}) {
      if (used) fail('ALREADY_USED'); used = true;
      if (signal !== undefined && !(signal instanceof AbortSignal)) fail('SIGNAL_INVALID');
      if (signal?.aborted) fail('ABORTED');
      const original = await scope(registry, { self: true }); validatePlan(plan, registry, original);
      const now = clock(), b = budget(original.owner.clockAnchor, registry.context, now);
      const claimMs = claimWindowMs(b.remainingMs);
      const runtime = Math.min((Math.floor(b.remainingMs) - claimMs - 5) * 1000, plan.properties.RuntimeMaxUSec);
      const entryUntil = b.mono + BigInt(claimMs) * 1000n;
      if (runtime <= 0 || phaseCutoff !== undefined && entryUntil > phaseCutoff) fail('START_BUDGET_EXHAUSTED');
      const spec = { version: 1, kind: 'native-worker-start-v1', launchId: plan.launchId, generationId: plan.generationId,
        unit: plan.unit, context: registry.context, owner: original.owner, dispatchWallMs: now.wallMs,
        dispatchMonotonicUs: b.mono.toString(), entryUntilMonotonicUs: entryUntil.toString(), runtimeMaxUs: runtime };
      await once(registry, REQUEST, spec);
      let failure = 'scope-changed';
      try {
        const current = await scope(registry, { self: true }), currentTime = clock();
        const dispatchBudget = budget(original.owner.clockAnchor, registry.context, currentTime);
        if (!same(current.owner, original.owner) || !same(current.status, original.status) ||
            !same(await registry.read(REQUEST), spec) || await registry.read(ENTERED) ||
            dispatchBudget.mono >= BigInt(spec.entryUntilMonotonicUs) ||
            BigInt(spec.entryUntilMonotonicUs) + BigInt(spec.runtimeMaxUs) > dispatchBudget.cutoff || signal?.aborted)
          fail('DISPATCH_CHANGED');
        failure = 'command-failed';
        const { result, check } = await confirmSubmission({ command, args: nativeWorkerCommandArgs(spec, registry.directory),
          signal, clock, dispatch: { mono: b.mono, wallMs: now.wallMs }, fresh: dispatchBudget.mono,
          cutoff: dispatchBudget.cutoff, phaseCutoff, claimMs });
        if (!result || typeof result.stdout !== 'string' || typeof result.stderr !== 'string' ||
            result.exitCode !== undefined && result.exitCode !== 0 || result.code !== undefined && result.code !== 0 ||
            result.signal || Buffer.byteLength(result.stdout || '') + Buffer.byteLength(result.stderr || '') > 4096)
          fail('SUBMISSION_UNVERIFIED');
        const requestHash = hash(spec);
        acknowledge?.(requestHash);
        failure = 'scope-changed';
        const after = await scope(registry, { self: true });
        if (!same(after.owner, original.owner) || !same(after.status, original.status)) fail('DISPATCH_CHANGED');
        const outcome = { version: 1, requestHash, status: 'queued', identityVerified: false, readinessVerified: false, deploymentReady: false };
        await once(registry, OUTCOME, outcome, () => {
          budget(original.owner.clockAnchor, registry.context, clock()); check();
        }); return Object.freeze(outcome);
      } catch (error) {
        if (error?.code === 'WORKER_NATIVE_SUBMISSION_SCOPE_CHANGED') failure = 'scope-changed';
        else if (error?.code === 'WORKER_NATIVE_ACK_TIMEOUT' ||
            failure === 'command-failed' && error?.killed && error.signal === 'SIGTERM' && error.code === null)
          failure = 'ack-timeout';
        try { onFailure?.(failure); } catch { /* Diagnostics cannot change submission evidence. */ }
        await once(registry, OUTCOME, { version: 1, requestHash: hash(spec), status: 'unverified', actionMayHaveCompleted: true }).catch(() => {});
        return Object.freeze({ status: 'unverified', actionMayHaveCompleted: true, identityVerified: false, readinessVerified: false, deploymentReady: false });
      }
    }
  });
}
async function openNativeWorkerState(directory) {
  if (!cleanPath(directory)) fail('PATH_INVALID');
  const st = await fs.lstat(directory);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o700 || await fs.realpath(directory) !== directory)
    fail('PRIVATE_STATE_INVALID');
  let file, owner;
  try { file = await fs.open(path.join(directory, 'launch-owner.json'), constants.O_RDONLY | constants.O_NOFOLLOW);
    const s = await file.stat(); if (!s.isFile() || s.uid !== process.getuid() || (s.mode & 0o777) !== 0o600 || s.nlink !== 1 || s.size > 65536) fail('PRIVATE_STATE_INVALID');
    const buffer = Buffer.alloc(65537); let size = 0;
    while (size < buffer.length) { const r = await file.read(buffer, size, buffer.length - size, null); if (!r.bytesRead) break; size += r.bytesRead; }
    if (size > 65536) fail('PRIVATE_STATE_INVALID');
    owner = JSON.parse(buffer.subarray(0, size).toString('utf8')); }
  finally { await file?.close(); }
  return openInstanceRegistry({ directory, context: owner.context, existingOnly: true });
}
function validateRequest(spec, state, registry) {
  if (!spec || Object.keys(spec).sort().join(',') !== 'context,dispatchMonotonicUs,dispatchWallMs,entryUntilMonotonicUs,generationId,kind,launchId,owner,runtimeMaxUs,unit,version' ||
      spec.version !== 1 || spec.kind !== 'native-worker-start-v1' || !same(spec.owner, state.owner) || !same(spec.context, registry.context) ||
      spec.launchId !== state.owner.launchId || spec.generationId !== state.entry.generationId || spec.unit !== state.entry.unit ||
      !Number.isSafeInteger(spec.dispatchWallMs) || !/^\d{1,20}$/.test(spec.dispatchMonotonicUs) || !/^\d{1,20}$/.test(spec.entryUntilMonotonicUs) ||
      BigInt(spec.entryUntilMonotonicUs) !== BigInt(spec.dispatchMonotonicUs) + BigInt(claimWindowMs(budget(state.owner.clockAnchor, registry.context,
        { wallMs: spec.dispatchWallMs, monotonicUs: spec.dispatchMonotonicUs }).remainingMs)) * 1000n ||
      !Number.isSafeInteger(spec.runtimeMaxUs) || spec.runtimeMaxUs <= 0) fail('REQUEST_INVALID');
}
async function claimNativeWorker(registry, clock = sampleClock) {
  const state = await scope(registry), spec = await registry.read(REQUEST);
  validateRequest(spec, state, registry);
  const claimMs = Number((BigInt(spec.entryUntilMonotonicUs) - BigInt(spec.dispatchMonotonicUs)) / 1000n);
  function checkClock(claiming = true) {
    const now = clock(), b = budget(state.owner.clockAnchor, registry.context, now);
    if (now.wallMs < spec.dispatchWallMs || b.mono < BigInt(spec.dispatchMonotonicUs) ||
        claiming && (now.wallMs >= spec.dispatchWallMs + claimMs || b.mono >= BigInt(spec.entryUntilMonotonicUs))) fail('ENTRY_EXPIRED_OR_CHANGED');
    if (BigInt(spec.entryUntilMonotonicUs) + BigInt(spec.runtimeMaxUs) > b.cutoff) fail('REQUEST_INVALID');
  }
  async function verifyEvidence(claiming = true) {
    if (!same(await registry.read(REQUEST), spec)) fail('ENTRY_EXPIRED_OR_CHANGED');
    const outcome = await registry.read(OUTCOME);
    if (outcome && (outcome.status !== 'queued' || outcome.requestHash !== hash(spec))) fail('SUBMISSION_UNVERIFIED');
    checkClock(claiming);
  }
  const grantAtDispatch = budget(state.owner.clockAnchor, registry.context,
    { wallMs: spec.dispatchWallMs, monotonicUs: spec.dispatchMonotonicUs });
  if (spec.runtimeMaxUs > (Math.floor(grantAtDispatch.remainingMs) - claimMs - 5) * 1000) fail('REQUEST_INVALID');
  // The scope above is the initial live validation. Repeating that full
  // observation here consumes the claim window before identity can be written.
  await verifyEvidence();
  const check = async () => {
    const current = await scope(registry);
    if (!same(current.owner, state.owner) || !same(current.status, state.status) ||
        !same(current.entry, state.entry)) fail('ENTRY_EXPIRED_OR_CHANGED');
    await verifyEvidence(false);
  };
  const identity = await processIdentity();
  if (identity.pid === state.owner.owner.pid) fail('ENTRY_OWNER_COLLISION');
  await publishNativeEntered(registry, 'worker', { version: 1, requestHash: hash(spec),
    processIdentity: { pid: identity.pid, bootId: identity.bootId, startTime: identity.startTime } }, checkClock);
  return { spec, workspace: state.workspace, check, remaining: () => budget(state.owner.clockAnchor, registry.context, clock()).remainingMs };
}
async function inspectNativeWorkerStart(registry, { allowBound = false } = {}) {
  const state = await scope(registry, { self: true, allowBound }), spec = await registry.read(REQUEST);
  validateRequest(spec, state, registry); budget(state.owner.clockAnchor, registry.context, sampleClock());
  const outcome = await registry.read(OUTCOME), entered = await registry.read(ENTERED);
  if (outcome?.status !== 'queued' || outcome.requestHash !== hash(spec) || outcome.identityVerified !== false ||
      outcome.readinessVerified !== false || outcome.deploymentReady !== false || entered?.version !== 1 ||
      entered.requestHash !== hash(spec) || !entered.processIdentity ||
      Object.keys(entered.processIdentity).sort().join(',') !== 'bootId,pid,startTime' ||
      !Number.isSafeInteger(entered.processIdentity.pid) || entered.processIdentity.pid <= 0 ||
      entered.processIdentity.bootId !== registry.context.bootId || !/^\d+$/.test(entered.processIdentity.startTime) ||
      entered.processIdentity.pid === state.owner.owner.pid) fail('DISCOVERY_EVIDENCE_INVALID');
  const live = await processIdentity(entered.processIdentity.pid);
  if (!['pid', 'bootId', 'startTime'].every(k => live[k] === entered.processIdentity[k]) || ['Z', 'X'].includes(live.state) ||
      state.entry.state === 'bound' && !same(state.entry.observed.processIdentity, entered.processIdentity)) fail('DISCOVERY_PROCESS_CHANGED');
  return { ...state, spec, outcome, entered, requestHash: hash(spec) };
}
module.exports = { publishNativeEntered, UNPARSED_BINDING_LEASE, nativeLaunchScope: scope, nativeLaunchBudget: budget, nativeWorkerCommandArgs, createNativeWorkerSubmitter, openNativeWorkerState, claimNativeWorker, inspectNativeWorkerStart };
