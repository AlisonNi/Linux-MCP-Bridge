'use strict';
// Synthetic local projects + actual Node/Unix RPC; systemd/cgroup views are injected.
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { pairFixture } = require('./worker-control-pair-fixture.cjs');
const { createControlPairBinding } = require('../../src/worker-control-pair.cjs');
const { createControlRegistration } = require('../../src/worker-control-registration.cjs');
const { createInstanceManager } = require('../../src/worker-instances.cjs');
const { createInstanceProtocol } = require('../../src/worker-instance-events.cjs');
const { attachPrototypeBackend } = require('../../src/worker-mcp.cjs');
const { controlBarrierRequest } = require('../../src/worker-control-observation.cjs');
const { sampleClock } = require('../../src/worker-activation.cjs');
const { REGISTRATION_POLICY, IR1_REGISTRATION_POLICY, LIR1_REGISTRATION_POLICY, policyMode } = require('../../src/worker-registration-policy.cjs');
const { parseCostSnapshot } = require('./worker-registration-cost.cjs');
const POLICIES = Object.freeze({ v3: REGISTRATION_POLICY, v4: IR1_REGISTRATION_POLICY, v5: LIR1_REGISTRATION_POLICY });
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function bounded(promise, ms = 2500) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('PROFILE_WAIT_TIMEOUT')), ms); })]); }
  finally { clearTimeout(timer); }
}
async function runRegistrationSample({ policy = 'v5', scenario = 'normal', profile = true, hierarchy = 'unified-v2', signal } = {}) {
  if (!Object.hasOwn(POLICIES, policy) || !['normal', 'short'].includes(scenario) || typeof profile !== 'boolean' ||
      !['unified-v2', 'systemd-v1'].includes(hierarchy)) throw new Error('PROFILE_OPTIONS_INVALID');
  const cleanups = [], requests = []; let f, started = false, phase = 'setup';
  const result = { policy, scenario, profiled: profile, hierarchy, windowMs: scenario === 'short' ? 500 : 15000,
    outcome: 'unverified', handshakeAccepted: false, registrationVerified: false, deadlineClosed: false,
    noAdmission: false, workerPreserved: false, cleanupVerified: false, profilesAvailable: !profile,
    profiles: { controller: null, guard: null }, timings: { controller: null, guard: null }, refusals: { controller: null, guard: null }, requests };
  const checkAbort = () => { if (signal?.aborted) throw new Error('PROFILE_ABORTED'); };
  try {
    checkAbort();
    f = await pairFixture({ after: fn => cleanups.push(fn) }, hierarchy, POLICIES[policy], { costProfile: profile });
    checkAbort(); phase = 'binding';
    if ((await createControlPairBinding({ registry: f.registry, driver: f.pairDriver }).bind()).status !== 'verified') throw new Error('PROFILE_BINDING_REFUSED');
    const status = await f.registry.read('launch-status.json'), mode = policyMode(POLICIES[policy]);
    if (profile) for (const role of ['controller', 'guard']) await f.controls[role].cost.start();
    started = true; checkAbort(); phase = scenario;
    if (scenario === 'normal') {
      const manager = createInstanceManager({ registry: f.registry, driver: f.pairDriver });
      const coordinator = createControlRegistration({ registry: f.registry, driver: f.pairDriver, registrationPolicy: POLICIES[policy],
        prepare: async ({ permit, generations }) => {
          const backend = await attachPrototypeBackend({ configPath: path.join(f.directory, 'prototype.json'), socketPath: path.join(f.directory, 'worker.sock'),
            expectedRuntimeInstanceId: f.context.workerRuntimeInstanceId, until: f.context.deadline });
          const protocol = await createInstanceProtocol({ registry: f.registry, manager, generations, stateDirectory: f.directory });
          return protocol.prepareBeforeAdmission(backend, permit);
        } });
      const registered = await coordinator.register();
      result.registrationVerified = registered.status === 'verified';
      result.handshakeAccepted = registered.prepared.controller === true && registered.prepared.guard === true;
      result.noAdmission = registered.controllerAdmitted === false && registered.readyNotificationSent === false && registered.deploymentReady === false;
      result.outcome = result.registrationVerified ? 'registered' : 'registration-refused';
      if (!result.registrationVerified) result.failureStage = ['scope', 'prepare-controls', 'registering', 'registration', 'finish-controls', 'verification'].includes(registered.failureStage) ? registered.failureStage : 'unknown';
    } else {
      const specs = {};
      for (const role of ['controller', 'guard']) specs[role] = await f.registry.read('native-' + role + '-request.json');
      const ledger = await f.registry.inspect(), now = sampleClock();
      const record = { version: mode.recordVersion, registrationId: crypto.randomUUID(), contextHash: hash(f.context), entriesHash: hash(ledger.entries),
        launchId: status.launchId, generations: status.generations, until: new Date(now.wallMs + 500).toISOString(),
        untilMonotonicUs: (BigInt(now.monotonicUs) + 500000n).toString(), ...(mode.identityRecheck ? {
          registrationPolicy: mode.policy, controlRequestHashes: Object.fromEntries(Object.entries(specs).map(([r, v]) => [r, hash(v)])) } : {}) };
      const file = path.join(f.directory, 'native-registration-request.json');
      await fs.writeFile(file + '.profile', JSON.stringify(record), { mode: 0o600 }); await fs.rename(file + '.profile', file);
      for (const role of ['controller', 'guard']) {
        checkAbort(); const begin = process.hrtime.bigint();
        const entry = { role, remainingMs: Math.max(-15000, Math.min(15000, Date.parse(record.until) - Date.now())), acknowledged: false, elapsedUs: 0 };
        requests.push(entry);
        try {
          await controlBarrierRequest(path.join(f.directory, role + '-control.sock'), f.workspace.token, 'prepare-registration',
            { registrationId: record.registrationId, requestHash: hash(specs[role]), generationId: status.generations[role] });
          entry.acknowledged = true;
        } catch { break; }
        finally { entry.elapsedUs = Math.min(60000000, Number((process.hrtime.bigint() - begin) / 1000n)); }
      }
      result.handshakeAccepted = requests.length === 2 && requests.every(r => r.acknowledged);
      await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(record.until) - Date.now()) + 100));
      for (const { role } of requests) await bounded(f.controls[role].exited);
      const noArtifacts = (await Promise.all(['bootstrap-issued.json', 'bootstrap-complete.json', 'native-registration-commit.json', 'lease.json'].map(n => f.registry.read(n)))).every(v => v === null);
      const expiryOnly = requests.every(({ role }) => ['CLOCK_BUDGET', 'REGISTRATION_CHECK'].includes(f.controls[role].diagnostic()?.reason));
      result.noAdmission = noArtifacts;
      result.deadlineClosed = noArtifacts && expiryOnly && requests.length > 0;
      result.outcome = result.deadlineClosed ? result.handshakeAccepted ? 'acknowledged-then-expired' : 'expired-before-ack' : 'unexpected-refusal';
    }
    phase = 'collect'; checkAbort();
    result.workerPreserved = (await f.info()).runtimeInstanceId === f.context.workerRuntimeInstanceId;
  } catch (error) {
    result.outcome = signal?.aborted ? 'aborted' : 'sample-failed';
    // Do not copy messages, arbitrary codes, paths, stack or state documents.
    result.failureStage = phase;
  } finally {
    if (f) {
      for (const role of ['controller', 'guard']) {
        const c = f.controls[role];
        if (profile && started) {
          try { result.profiles[role] = c.cost.latest() || await c.cost.stop(); } catch { result.profiles[role] = c.cost.latest(); }
        }
        result.timings[role] = c.timing(); result.refusals[role] = c.diagnostic();
      }
      result.profilesAvailable = !profile || ['controller', 'guard'].every(r => result.profiles[r] !== null);
    }
    let clean = true;
    for (const cleanup of cleanups.reverse()) { try { await cleanup(); } catch { clean = false; } }
    result.cleanupVerified = clean;
  }
  result.passed = result.cleanupVerified && result.profilesAvailable && result.workerPreserved && result.noAdmission &&
    (scenario === 'normal' ? result.registrationVerified : result.deadlineClosed);
  return result;
}
function summarizeRegistrationSamples(samples) {
  const groups = [];
  for (const policy of Object.keys(POLICIES)) for (const scenario of ['short', 'normal']) {
    const rows = samples.filter(r => r.policy === policy && r.scenario === scenario);
    if (!rows.length) continue;
    const costs = [];
    for (const role of ['controller', 'guard']) {
      const snapshots = rows.map(r => parseCostSnapshot(r.profiles?.[role])).filter(Boolean);
      const totals = snapshots.map(r => r.metrics['scope.validate'].totalUs);
      costs.push({ role, available: snapshots.length, scopeValidationUs: totals,
        scopeValidationCalls: snapshots.map(r => r.metrics['scope.validate'].calls),
        registryChecks: snapshots.map(r => r.metrics['registry.check'].calls),
        registryReads: snapshots.map(r => r.metrics['registry.read'].calls),
        stateOpens: snapshots.map(r => r.metrics['state.open'].calls),
        ledgerOpens: snapshots.map(r => r.metrics['ledger.open'].calls),
        rootPathUs: snapshots.map(r => r.metrics['root.path'].totalUs),
        procReadUs: snapshots.map(r => r.metrics['proc.read'].totalUs),
        // Legacy snapshots have no detail: null means unknown, never zero cost.
        procDetails: snapshots.map(r => r.version === 1 ? null : Object.fromEntries(
          ['boot', 'stat', 'status'].map(k => [k, r.metrics['proc.' + k + '.read']]))),
        configLoadUs: snapshots.map(r => r.metrics['config.load'].totalUs),
        stateIoUs: snapshots.map(r => ['open', 'read', 'stat', 'close'].reduce((n, op) => n + r.metrics['state.' + op].totalUs, 0)),
        ledgerIoUs: snapshots.map(r => ['open', 'read', 'stat', 'close'].reduce((n, op) => n + r.metrics['ledger.' + op].totalUs, 0)),
        incomplete: snapshots.filter(r => Object.values(r.metrics).some(v => v.inFlight > 0)).length });
    }
    groups.push({ policy, scenario, samples: rows.length, handshakes: rows.filter(r => r.handshakeAccepted).length,
      registrations: rows.filter(r => r.registrationVerified).length, deadlineClosures: rows.filter(r => r.deadlineClosed).length,
      failures: rows.filter(r => !r.passed).length, costs });
  }
  return groups;
}
async function runRegistrationComparison({ samples = 1, policy = 'all', profile = true, hierarchy = 'unified-v2', signal } = {}) {
  if (!Number.isInteger(samples) || samples < 1 || samples > 2 || policy !== 'all' && !Object.hasOwn(POLICIES, policy) ||
      typeof profile !== 'boolean' || !['unified-v2', 'systemd-v1'].includes(hierarchy)) throw new Error('PROFILE_OPTIONS_INVALID');
  const results = [];
  for (let i = 0; i < samples; i++) for (const selected of policy === 'all' ? Object.keys(POLICIES) : [policy]) {
    for (const scenario of ['short', 'normal']) {
      if (signal?.aborted) break;
      results.push(await runRegistrationSample({ policy: selected, scenario, profile, hierarchy, signal }));
    }
  }
  return { version: 1, localOnly: true, actualSystemd: false, publicMcp: false, inclusiveTimings: true,
    observerMayAffectTiming: profile, aborted: !!signal?.aborted,
    passed: !signal?.aborted && results.length > 0 && results.every(r => r.passed),
    results, summary: summarizeRegistrationSamples(results) };
}
module.exports = { POLICIES, runRegistrationSample, runRegistrationComparison, summarizeRegistrationSamples };
