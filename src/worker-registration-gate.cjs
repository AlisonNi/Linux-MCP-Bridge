'use strict';
// Opt-in denial-only registration coordination. This never grants a manager operation.
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createPausedLedgerReader } = require('./worker-registration-ledger.cjs');
const { createPausedReadBudget, createPausedStateReader } = require('./worker-registration-state.cjs');
const { loadPrototype, processIdentity } = require('./worker-prototype.cjs');
const { authorizationFingerprint } = require('./worker-guard.cjs');
const { isDeepStrictEqual: same } = require('node:util');
const { nativeLaunchScope, nativeLaunchBudget, UNPARSED_BINDING_LEASE } = require('./worker-submission.cjs');
const { sampleClock } = require('./worker-activation.cjs');
const { REGISTRATION_POLICY, registrationMode, recordMode, matchesRequests, matchesIssued, commitRecord } = require('./worker-registration-policy.cjs');
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail = (suffix = 'UNVERIFIED') => { throw Object.assign(new Error('WORKER_REGISTRATION_GATE_UNVERIFIED'), { code: 'WORKER_REGISTRATION_' + suffix }); };
// Fixed, independent read-only groups only. Drain every started read before
// propagating the first error; no handle or late rejection escapes the operation.
async function readGroup(reads) {
  const results = await Promise.allSettled(reads.map(read => Promise.resolve().then(read)));
  for (const result of results) if (result.status === 'rejected') throw result.reason;
  return results.map(result => result.value);
}
function createRegistrationGate({ registry, role, initial, spec, own, validateBudget, stop, onRefusal = () => {}, onPrepareTiming = () => {} }) {
  const mode = registrationMode(spec);
  if (!mode) fail('OPTIONS_INVALID');
  async function recordMatches(record) {
    if (recordMode(record) !== mode) return false;
    if (!mode.identityRecheck) return true;
    const [controller, guard] = await readGroup([
      () => registry.read('native-controller-request.json'),
      () => registry.read('native-guard-request.json')
    ]);
    const specs = { controller, guard };
    return same(specs[role], spec) && matchesRequests(record, specs);
  }
  let used = false, state = null, timer, busy = false, last, disposed = false, queued = 0;
  let tail = Promise.resolve(), operationReader = null, operationStateReader = null, operationBudget = null;
  // Polling and requests must not overtake each other's scope snapshots. Queue
  // waiting still spends the original budget; it never grants a retry or lease.
  function timing(event) { try { onPrepareTiming(event); } catch {} }
  function serial(operation, prepare = false) {
    if (disposed || queued >= 8) fail();
    if (prepare) timing('queue-start');
    queued++;
    const result = tail.then(async () => {
      if (prepare) timing('queue-end');
      if (disposed) fail();
      try { return await operation(); } finally { operationReader = null; operationStateReader = null; operationBudget = null; }
    });
    const settled = result.finally(() => { queued--; });
    tail = settled.catch(() => {});
    return settled;
  }
  function clock(paused = true) {
    validateBudget();
    const now = sampleClock(), budget = nativeLaunchBudget(initial.owner.clockAnchor, registry.context, now);
    if (!state || now.wallMs < (last || state.started).wallMs || budget.mono < BigInt((last || state.started).monotonicUs) ||
        paused && (now.wallMs >= Date.parse(state.record.until) || budget.mono >= BigInt(state.record.untilMonotonicUs))) fail('CLOCK_BUDGET');
    last = now;
  }
  async function validatePausedScope() {
    if (disposed || state?.phase !== 'paused') fail(); clock();
    await registry.check();
    const [owner, request, registration] = await readGroup([
      () => registry.read('launch-owner.json'),
      () => registry.read('native-' + role + '-request.json'),
      () => registry.read('native-registration-request.json')
    ]);
    if (!same(owner, initial.owner) ||
        !same(request, spec) || !same(registration, state.record) || !await recordMatches(registration)) fail('SCOPE_CHANGED');
    // Opt-in v4 may overlap independent identities, draining both before an
    // error. Preserve the default v3 observation order, including early refusal.
    const processes = [initial.owner.owner, own].map(expected => async () => {
      const [live, status] = await readGroup([
        () => processIdentity(expected.pid),
        () => fs.readFile('/proc/' + expected.pid + '/status', 'utf8')
      ]);
      const uid = status.match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
      if (!['pid', 'bootId', 'startTime'].every(k => live[k] === expected[k]) || ['Z', 'X'].includes(live.state) ||
          !uid || uid.slice(1).some(v => Number(v) !== process.getuid())) fail();
    });
    if (mode.identityRecheck) await readGroup(processes);
    else for (const read of processes) await read();
    const root = registry.context.workspace;
    const [st, resolved] = await readGroup([() => fs.lstat(root.root), () => fs.realpath(root.root)]);
    if (!st.isDirectory() || st.isSymbolicLink() || resolved !== root.root ||
        String(st.dev) !== root.dev || String(st.ino) !== root.ino) fail();
    await registry.read('prototype.json');
    const config = await loadPrototype(path.join(registry.directory, 'prototype.json'));
    if (!same(config.workspace, initial.workspace) || config.deadline !== Date.parse(registry.context.deadline) ||
        authorizationFingerprint(config.workspace, config.deadline) !== registry.context.authorizationHash) fail();
    clock();
  }
  async function validatePausedRead() {
    // The reader performs the complete scope check both before and after data.
    await operationStateReader.read();
  }
  async function view() {
    // Every internal view in one serialized request shares the same allowance.
    const paused = state?.phase === 'paused';
    if (paused && !operationStateReader) {
      operationBudget = createPausedReadBudget(registry);
      operationStateReader = createPausedStateReader({ registry, budget: operationBudget, validate: validatePausedScope,
        status: initial.status, sawRegistering: state.sawRegistering === true, identityRecheck: mode.identityRecheck });
    }
    const pausedLedgerReader = paused ?
      (operationReader ||= createPausedLedgerReader({ registry, entries: state.entries, validate: validatePausedRead, budget: operationBudget,
        identityRecheck: mode.ledgerIdentityRecheck })) : null;
    const raw = await nativeLaunchScope(registry, { role, allowBound: true, registrationView: true, pausedLedgerReader,
      pausedStateReader: paused ? operationStateReader : null });
    const { registrationLedger: ledger, deniedLeaseSnapshot: lease, ...current } = raw;
    // Internal ledger validation may have observed a later valid phase than the
    // scope's first read. Never overwrite that forward observation with the old snapshot.
    if (paused) current.status = operationStateReader.latest;
    if (!same(current.owner, initial.owner) || !same(current.workspace, initial.workspace) ||
        !same({ ...current.status, phase: initial.status.phase }, initial.status) || current.entry.state !== 'bound' ||
        !same(current.entry.observed.processIdentity, own) || !same(ledger.entries, state.entries) ||
        !same(await registry.read('native-' + role + '-request.json'), spec) ||
        !same(await registry.read('native-registration-request.json'), state.record) || !await recordMatches(state.record)) fail('SCOPE_CHANGED');
    if (current.status.phase === 'registering') state.sawRegistering = true;
    else if (state.sawRegistering) fail();
    const outcome = await registry.read('native-' + role + '-outcome.json');
    if (outcome?.status !== 'queued' || outcome.requestHash !== hash(spec)) fail();
    return { current, ledger, lease };
  }
  async function check() {
    clock(state?.phase !== 'registered');
    const v = await view();
    if (state.phase === 'paused') {
      if (v.lease && v.lease !== UNPARSED_BINDING_LEASE) {
        const issued = await registry.read('bootstrap-issued.json'), l = v.lease;
        if (Object.keys(l).sort().join(',') !== 'bootstrap,kind,leaseId,owner,version' || l.version !== 2 || l.kind !== 'execution' ||
            !/^[a-f0-9-]{36}$/.test(l.leaseId || '') || !['pid', 'bootId', 'startTime'].every(k => l.owner?.[k] === initial.owner.owner[k]) ||
            !issued || issued.registrationId !== state.record.registrationId || issued.launchId !== initial.owner.launchId ||
            !same(issued.generations, initial.status.generations) || issued.contextHash !== hash(registry.context) ||
            !same(l.bootstrap, { registrationId: issued.registrationId, permitId: issued.permitId,
              launchId: issued.launchId, generations: issued.generations })) fail('LEASE_CHANGED');
      }
      // In-flight file/ledger writes are tolerated only while every public response is denied.
    } else if (['finished', 'registered'].includes(state.phase)) {
      if (v.current.status.phase !== 'registering' || v.lease !== null || !same(v.ledger.execution, state.execution) ||
          !same(await registry.read('bootstrap-issued.json'), state.issued) ||
          !same(await registry.read('bootstrap-complete.json'), state.proof)) fail();
      const commit = await registry.read('native-registration-commit.json');
      if (state.phase === 'registered' && !same(commit, state.commit)) fail();
      if (commit) {
        if (!same(commit, commitRecord(state.record, hash(state.proof)))) fail();
        clock(state.phase !== 'registered');
        state.commit = commit; state.phase = 'registered'; clearTimeout(timer);
      }
    } else fail();
    clock(state.phase !== 'registered'); return v.current.entry;
  }
  async function handle(action, input, boundCheck) {
    if (busy) fail(); busy = true;
    try { return await serial(async () => {
      if (action === 'prepare-registration') {
        if (used) fail(); used = true;
        if (!input || Object.keys(input).sort().join(',') !== 'generationId,registrationId,requestHash' ||
            input.requestHash !== hash(spec) || input.generationId !== initial.entry.generationId) fail();
        timing('bound-start');
        const entry = await boundCheck();
        if (entry.state !== 'bound' || !same(entry.observed.processIdentity, own)) fail();
        timing('bound-end'); timing('record-start');
        const record = await registry.read('native-registration-request.json'), ledger = await registry.inspect();
        const now = sampleClock(), budget = nativeLaunchBudget(initial.owner.clockAnchor, registry.context, now);
        if (!record || !await recordMatches(record) || record.registrationId !== input.registrationId || !/^[a-f0-9-]{36}$/.test(record.registrationId) ||
            record.contextHash !== hash(registry.context) || record.launchId !== initial.owner.launchId ||
            !same(record.generations, initial.status.generations) || record.entriesHash !== hash(ledger.entries) ||
            ledger.entries.length !== 3 || ledger.entries.some(e => e.state !== 'bound' || record.generations[e.role] !== e.generationId) ||
            ledger.execution?.state === 'active' || !/^\d{1,20}$/.test(record.untilMonotonicUs) ||
            !Number.isFinite(Date.parse(record.until)) || Date.parse(record.until) <= now.wallMs ||
            Date.parse(record.until) > Math.min(now.wallMs + 15000, Date.parse(registry.context.deadline)) ||
            BigInt(record.untilMonotonicUs) <= budget.mono || BigInt(record.untilMonotonicUs) > budget.cutoff ||
            BigInt(record.untilMonotonicUs) > budget.mono + 15000000n ||
            (BigInt(record.untilMonotonicUs) > BigInt(spec.dispatch.monotonicUs) + BigInt(role === 'guard' ? spec.startupUs : spec.runtimeUs) ||
              Date.parse(record.until) > spec.dispatch.wallMs + (role === 'guard' ? spec.startupUs : spec.runtimeUs) / 1000)) fail();
        state = { phase: 'paused', nonce: crypto.randomUUID(), record, entries: structuredClone(ledger.entries), started: now };
        const remaining = Math.min(Date.parse(record.until) - Date.now(), Number(BigInt(record.untilMonotonicUs) - process.hrtime.bigint() / 1000n) / 1000);
        timer = setTimeout(() => {
          try { onRefusal(Object.assign(new Error('WORKER_REGISTRATION_GATE_UNVERIFIED'), { code: 'WORKER_REGISTRATION_CLOCK_BUDGET' })); } catch {}
          void stop().catch(() => {});
        }, Math.max(1, remaining));
        timing('record-end'); timing('paused-start');
        await check();
        timing('paused-end');
        return { paused: true, nonce: state.nonce, registrationId: record.registrationId, until: record.until,
          untilMonotonicUs: record.untilMonotonicUs };
      }
      if (action !== 'finish-registration' || !state || state.phase !== 'paused' || !input ||
          Object.keys(input).sort().join(',') !== 'nonce,proofHash' || input.nonce !== state.nonce) fail();
      await check();
      const { current, ledger, lease } = await view(), issued = await registry.read('bootstrap-issued.json'), proof = await registry.read('bootstrap-complete.json');
      if (current.status.phase !== 'registering' || lease !== null || ledger.execution?.state !== 'complete' ||
          issued?.registrationId !== state.record.registrationId || issued.launchId !== initial.owner.launchId ||
          !same(issued.generations, initial.status.generations) || issued.contextHash !== hash(registry.context) ||
          !proof || !matchesIssued(issued, state.record) ||
          !same({ ...issued, registered: proof.registered, bindingHash: proof.bindingHash, registrationHash: proof.registrationHash }, proof) ||
          proof.registered !== true || ![proof.bindingHash, proof.registrationHash].every(x => /^[a-f0-9]{64}$/.test(x)) ||
          input.proofHash !== hash(proof)) fail();
      clock(); state.issued = issued; state.proof = proof; state.execution = ledger.execution;
      state.phase = 'finished';
      await check();
      return { registered: true, proofHash: hash(proof), admissionClosed: true, readyNotificationSent: false, deploymentReady: false };
    }, action === 'prepare-registration'); } finally { busy = false; }
  }
  return { get active() { return state !== null; }, get paused() { return state && state.phase !== 'registered'; },
    get registered() { return state?.phase === 'registered'; }, get diagnosticPhase() { return state?.phase || 'inactive'; }, check: async () => serial(check), handle, dispose() { disposed = true; clearTimeout(timer); } };
}
module.exports = { createRegistrationGate, REGISTRATION_POLICY };
