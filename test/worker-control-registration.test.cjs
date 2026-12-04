'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pairFixture } = require('./fixtures/worker-control-pair-fixture.cjs');
const { createControlPairBinding } = require('../src/worker-control-pair.cjs');
const { REGISTRATION_POLICY, IR1_REGISTRATION_POLICY } = require('../src/worker-native-control.cjs');
const { LIR1_REGISTRATION_POLICY, policyMode } = require('../src/worker-registration-policy.cjs');
const { createControlRegistration } = require('../src/worker-control-registration.cjs');
const { createInstanceManager } = require('../src/worker-instances.cjs');
const { createInstanceProtocol } = require('../src/worker-instance-events.cjs');
const { attachPrototypeBackend } = require('../src/worker-mcp.cjs');
const { controlBarrierRequest } = require('../src/worker-control-observation.cjs');
async function fixture(t, hierarchy = 'unified-v2', policy = REGISTRATION_POLICY, grants = {}) {
  const f = await pairFixture(t, hierarchy, policy, grants);
  const binding = await createControlPairBinding({ registry: f.registry, driver: f.pairDriver }).bind();
  assert.equal(binding.status, 'verified', JSON.stringify({ bindingStatus: binding.status,
    refusals: Object.fromEntries(Object.entries(f.controls).map(([role, control]) => [role, control.diagnostic()])) }));
  const status = await f.registry.read('launch-status.json'); f.generations = status.generations;
  f.manager = createInstanceManager({ registry: f.registry, driver: f.pairDriver });
  f.prepare = async ({ permit, generations }) => {
    const backend = await attachPrototypeBackend({ configPath: path.join(f.directory, 'prototype.json'), socketPath: path.join(f.directory, 'worker.sock'),
      expectedRuntimeInstanceId: f.context.workerRuntimeInstanceId, until: f.context.deadline });
    const protocol = await createInstanceProtocol({ registry: f.registry, manager: f.manager, generations, stateDirectory: f.directory });
    return protocol.prepareBeforeAdmission(backend, permit);
  };
  f.refusals = () => Object.fromEntries(Object.entries(f.controls).map(([r, c]) => [r, c.diagnostic()]));
  f.timings = () => Object.fromEntries(Object.entries(f.controls).map(([r, c]) => [r, c.timing()]));
  t.after(() => {
    if (!f.pauseFailure && !f.traceRequested) return;
    const report = JSON.stringify({ ...(f.pauseFailure ? { pauseFailure: f.pauseFailure } : {}),
      refusalsAfterCleanup: f.refusals(), prepareTiming: f.timings() });
    assert.ok(!report.includes(f.workspace.token)); assert.ok(!report.includes(f.directory)); t.diagnostic(report);
  });
  f.coordinator = (prepare, options = {}) => createControlRegistration({ registry: f.registry, driver: f.pairDriver, prepare: prepare || f.prepare, ...(typeof policy === 'string' ? { registrationPolicy: policy } : {}), ...options });
  f.registrationPolicy = policy;
  return f;
}
for (const hierarchy of ['systemd-v1', 'unified-v2']) test(`registration: ${hierarchy} genuine bootstrap completes while both pinned controls survive, but admission remains closed`, async t => {
  const f = await fixture(t, hierarchy);
  const coordinator = f.coordinator(async args => {
    for (const role of ['controller', 'guard']) await assert.rejects(f.controls[role].info());
    const receipt = await f.prepare(args);
    const issued = await f.registry.read('bootstrap-issued.json');
    assert.ok(issued.registrationId);
    await assert.rejects(f.manager.acquire(args.generations), /STARTUP_INCOMPLETE/);
    return receipt;
  });
  const result = await coordinator.register();
  assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals() })); assert.equal(result.registrationVerified, true);
  assert.deepEqual(result.prepared, { controller: true, guard: true }); assert.deepEqual(result.finished, { controller: true, guard: true });
  for (const role of ['controller', 'guard']) {
    const info = await f.controls[role].info();
    assert.equal(info.registrationState, 'registered'); assert.equal(info.admissionClosed, true);
    assert.equal(info.readyNotificationSent, false); assert.equal(info.deploymentReady, false);
  }
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.equal((await f.registry.read('launch-status.json')).phase, 'registering');
  assert.equal(await f.registry.read('lease.json'), null); assert.equal((await f.registry.inspect()).execution.state, 'complete');
  for (const flag of ['readyNotificationSent', 'controllerAdmitted', 'deploymentReady']) assert.equal(result[flag], false);
  await assert.rejects(f.manager.acquire(f.generations), /STARTUP_INCOMPLETE/);
  await assert.rejects(coordinator.register(), /ALREADY_USED/);
  assert.ok(!JSON.stringify(result).includes(f.workspace.token));
  for (const file of ['request', 'commit', 'result']) assert.equal((await fs.stat(path.join(f.directory, 'native-registration-' + file + '.json'))).mode & 0o777, 0o600);
});
const crypto = require('node:crypto');
const { sampleClock } = require('../src/worker-activation.cjs');
const { createBootstrapScope } = require('../src/worker-bootstrap.cjs');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function atomic(f, name, value) {
  const file = path.join(f.directory, name), tmp = file + '.test';
  await fs.writeFile(tmp, JSON.stringify(value), { mode: 0o600 }); await fs.rename(tmp, file);
}
async function pause(f, ms = 15000, change = x => x, observe = () => {}) {
  const requests = policyMode(f.registrationPolicy)?.identityRecheck ? {
    controller: await f.registry.read('native-controller-request.json'), guard: await f.registry.read('native-guard-request.json')
  } : null;
  const now = sampleClock(), status = await f.registry.read('launch-status.json'), ledger = await f.registry.inspect();
  const record = change({ version: policyMode(f.registrationPolicy).recordVersion,
    ...(requests ? { registrationPolicy: f.registrationPolicy,
      controlRequestHashes: { controller: hash(requests.controller), guard: hash(requests.guard) } } : {}), registrationId: crypto.randomUUID(), contextHash: hash(f.registry.context), entriesHash: hash(ledger.entries),
    launchId: status.launchId, generations: status.generations, until: new Date(now.wallMs + ms).toISOString(),
    untilMonotonicUs: (BigInt(now.monotonicUs) + BigInt(ms) * 1000n).toString() });
  await atomic(f, 'native-registration-request.json', record);
  const pauses = {};
  for (const role of ['controller', 'guard']) {
    const spec = await f.registry.read('native-' + role + '-request.json');
    const started = process.hrtime.bigint();
    const observation = (outcome, error) => ({ version: 1, role, outcome,
      elapsedMs: Math.min(60000, Number((process.hrtime.bigint() - started) / 1000000n)),
      remainingMs: Math.max(-15000, Math.min(15000, Date.parse(record.until) - Date.now())),
      error: ['ECONNRESET', 'ECONNREFUSED', 'ENOENT'].includes(error?.code) ? error.code : error ? 'OTHER' : null,
      refusals: f.refusals() });
    observe(observation('request', null));
    try {
      pauses[role] = await controlBarrierRequest(path.join(f.directory, role + '-control.sock'), f.workspace.token, 'prepare-registration',
        { registrationId: record.registrationId, requestHash: hash(spec), generationId: f.generations[role] });
    } catch (error) { f.pauseFailure = observation('failed', error); observe(f.pauseFailure); throw error; }
    observe(observation('ack', null));
  }
  return { record, pauses, async bootstrap() {
    await atomic(f, 'launch-status.json', { ...status, phase: 'registering' });
    return createBootstrapScope({ registry: f.registry, launchId: status.launchId, generations: f.generations, registrationId: record.registrationId });
  } };
}
test('registration: old binding-only policy and forged native driver cannot select the new lifecycle', async t => {
  const f = await fixture(t, 'unified-v2', null);
  assert.throws(() => createControlRegistration({ registry: f.registry, driver: {}, prepare: f.prepare }), /OPTIONS_INVALID/);
  const result = await f.coordinator().register(); assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'scope');
  assert.equal(await f.registry.read('native-registration-request.json'), null);
  for (const role of ['controller', 'guard']) assert.equal((await f.controls[role].info()).bindingState, 'bound');
});
for (const action of ['prepare-registration', 'finish-registration']) test(`registration: lost second ${action} ACK preserves unknown state and never publishes a shared commit or retries`, async t => {
  const f = await fixture(t); let lost = 0;
  const coordinator = f.coordinator(null, { barrierRequest: async (...args) => {
    const value = await controlBarrierRequest(...args);
    if (args[0].endsWith('guard-control.sock') && args[2] === action) { lost++; throw new Error(f.workspace.token); }
    return value;
  } });
  const result = await coordinator.register(); assert.equal(result.status, 'unverified');
  assert.equal(lost, 1, JSON.stringify({ failureStage: result.failureStage, diagnostic: result.diagnostic,
    prepared: result.prepared, finished: result.finished, refusals: f.refusals(), prepareTiming: f.timings() }));
  const states = action === 'prepare-registration' ? result.prepared : result.finished;
  assert.deepEqual(states, { controller: true, guard: 'unknown' });
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
  for (const role of ['controller', 'guard']) await assert.rejects(f.controls[role].info());
  assert.ok(!JSON.stringify(result).includes(f.workspace.token));
  await assert.rejects(coordinator.register(), /ALREADY_USED/);
});
test('registration: JSON receipt cannot complete bootstrap, and a new coordinator never replays the original attempt', async t => {
  const f = await fixture(t); let calls = 0;
  const first = await f.coordinator(async () => { calls++; return { registered: true }; }).register();
  assert.equal(first.status, 'unverified'); assert.equal(first.failureStage, 'registration');
  const second = await f.coordinator(async () => { calls++; }).register();
  assert.equal(second.status, 'unverified'); assert.equal(calls, 1);
  assert.equal(await f.registry.read('bootstrap-complete.json'), null);
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
});
test('registration: genuine preparation lease carries a scoped association, denies queries and forbids cloned association or permit', async t => {
  const f = await fixture(t), paused = await pause(f), scope = await paused.bootstrap();
  await assert.rejects(f.registry.lock('execution', {}), /PERMIT_INVALID/);
  await assert.rejects(f.manager.acquire(f.generations, { bootstrapPermit: JSON.parse(JSON.stringify(scope.permit)) }), /PERMIT_INVALID/);
  const lease = await f.manager.acquire(f.generations, { bootstrapPermit: scope.permit }).catch(error => {
    f.traceRequested = true;
    t.diagnostic(JSON.stringify({ setup: 'genuine-lease-acquire',
      diagnostic: require('../src/worker-control-diagnostics.cjs').registrationFailureDiagnostic(error) }));
    throw error;
  });
  const saved = await f.registry.read('lease.json'), issued = await f.registry.read('bootstrap-issued.json');
  assert.equal(saved.bootstrap.registrationId, paused.record.registrationId); assert.equal(saved.bootstrap.permitId, issued.permitId);
  for (const role of ['controller', 'guard']) await assert.rejects(f.controls[role].info());
  await assert.rejects(f.registry.lock('execution', saved.bootstrap), /PERMIT_INVALID/);
  assert.equal((await f.manager.snapshot(lease)).worker.running, true);
  assert.equal((await f.manager.finish(lease, { verified: true })).released, true);
  await assert.rejects(scope.complete({ registered: true }), /INCOMPLETE/); scope.revoke();
});
for (const kind of ['foreign-execution', 'wrong-registration-id', 'mutation']) test(`registration: ${kind} lock never becomes an authorized registration lease`, async t => {
  const f = await fixture(t), paused = await pause(f), scope = await paused.bootstrap();
  try { await f.manager.acquire(f.generations, { bootstrapPermit: scope.permit }); }
  catch (error) { await new Promise(resolve => setTimeout(resolve, 100)); assert.fail(JSON.stringify({ setup: 'acquire-unverified',
    diagnostic: require('../src/worker-control-diagnostics.cjs').registrationFailureDiagnostic(error), refusals: f.refusals(), prepareTiming: f.timings() })); }
  const lock = await f.registry.read('lease.json');
  if (kind === 'foreign-execution') delete lock.bootstrap;
  else if (kind === 'wrong-registration-id') lock.bootstrap.registrationId = crypto.randomUUID();
  else lock.kind = 'mutation';
  await atomic(f, 'lease.json', lock);
  for (const role of ['controller', 'guard']) await assert.rejects(f.controls[role].info());
  assert.deepEqual(await f.registry.read('lease.json'), lock); assert.equal(await f.registry.read('native-registration-commit.json'), null);
  scope.revoke();
});
test('registration: an empty in-flight lease is denial-only, never acceptable to finish, and remains unreaped', async t => {
  const f = await fixture(t), paused = await pause(f);
  await fs.writeFile(path.join(f.directory, 'lease.json'), '', { mode: 0o600 });
  for (const role of ['controller', 'guard']) { await assert.rejects(f.controls[role].info()); assert.doesNotThrow(() => process.kill(f.controls[role].pid, 0)); }
  await assert.rejects(controlBarrierRequest(path.join(f.directory, 'controller-control.sock'), f.workspace.token, 'finish-registration',
    { nonce: paused.pauses.controller.nonce, proofHash: 'a'.repeat(64) }));
  assert.equal(await fs.readFile(path.join(f.directory, 'lease.json'), 'utf8'), '');
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
});
test('registration: short absolute pause closes independently without a finish request and never stops the worker', async t => {
  const f = await fixture(t); f.traceRequested = true; const observations = [];
  try { await pause(f, 500, x => x, value => { if (observations.length < 6) observations.push(value); }); }
  finally {
    const report = JSON.stringify({ shortPause: observations });
    assert.ok(!report.includes(f.workspace.token)); assert.ok(!report.includes(f.directory)); t.diagnostic(report);
  }
  await new Promise(resolve => setTimeout(resolve, 650));
  for (const role of ['controller', 'guard']) await assert.rejects(f.controls[role].info());
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
});
test('A32: actual private controls report preparation phases separately from client round trips', async t => {
  const f = await fixture(t); f.traceRequested = true; const requests = [];
  const coordinator = f.coordinator(null, { barrierRequest: async (...args) => {
    if (args[2] !== 'prepare-registration') return controlBarrierRequest(...args);
    const start = process.hrtime.bigint(); let acknowledged = false;
    try { const result = await controlBarrierRequest(...args); acknowledged = true; return result; }
    finally { requests.push({ role: args[0].endsWith('guard-control.sock') ? 'guard' : 'controller', acknowledged,
      elapsedUs: Math.min(60000000, Number((process.hrtime.bigint() - start) / 1000n)) }); }
  } });
  const result = await coordinator.register();
  assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals() }));
  assert.equal(requests.length, 2); assert.ok(requests.every(r => r.acknowledged));
  for (const role of ['controller', 'guard']) {
    const r = f.controls[role].timing();
    assert.ok(r, role); assert.equal(r.role, role); assert.equal(r.outcome, 'response-finished');
    assert.deepEqual(r.ended, ['body', 'queue', 'bound', 'record', 'paused', 'ack']);
    assert.equal(r.phase, null); assert.ok(r.phaseUs.bound > 0); assert.ok(r.phaseUs.paused > 0);
    assert.ok(!JSON.stringify(r).includes(f.directory)); assert.ok(!JSON.stringify(r).includes(f.workspace.token));
  }
  t.diagnostic(JSON.stringify({ prepareClientRoundTrips: requests, serverTiming: f.timings() }));
  assert.equal(result.controllerAdmitted, false); assert.equal(result.readyNotificationSent, false);
});
test('registration: a grant beyond fifteen seconds refuses before any phase change', async t => {
  const f = await fixture(t);
  await assert.rejects(pause(f, 16000));
  assert.equal((await f.registry.read('launch-status.json')).phase, 'starting');
  assert.equal(await f.registry.read('bootstrap-issued.json'), null);
});
test('registration: wrong finish nonce closes the original endpoint and never writes a commit', async t => {
  const f = await fixture(t); await pause(f);
  await assert.rejects(controlBarrierRequest(path.join(f.directory, 'controller-control.sock'), f.workspace.token, 'finish-registration',
    { nonce: crypto.randomUUID(), proofHash: 'a'.repeat(64) }));
  await assert.rejects(f.controls.controller.info()); assert.equal(await f.registry.read('native-registration-commit.json'), null);
});
test('registration: native replacement during preparation leaves an uncertain lease and never reports registration success', async t => {
  const f = await fixture(t);
  const result = await f.coordinator(args => { f.controls.guard.props.InvocationID = 'f'.repeat(32); return f.prepare(args); }).register();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'registration');
  assert.ok(await f.registry.read('lease.json')); assert.equal(await f.registry.read('native-registration-commit.json'), null);
  assert.equal((await f.registry.inspect()).entries.filter(e => e.state === 'bound').length, 3);
});
for (const changed of ['owner', 'authorization', 'root', 'bound-identity', 'proof', 'admitting']) test(`registration: ${changed} replacement after verified registration closes the pinned read-only controls`, async t => {
  const f = await fixture(t), registered = await f.coordinator().register();
  assert.equal(registered.status, 'verified', JSON.stringify({ registered, refusals: Object.fromEntries(Object.entries(f.controls).map(([r, c]) => [r, c.diagnostic()])) }));
  if (changed === 'owner') {
    const owner = await f.registry.read('launch-owner.json'); owner.owner.startTime = '1'; await atomic(f, 'launch-owner.json', owner);
  } else if (changed === 'authorization') {
    const config = await f.registry.read('prototype.json'); config.workspaces[0].write = false; await atomic(f, 'prototype.json', config);
  } else if (changed === 'root') {
    await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 });
  } else if (changed === 'bound-identity') {
    const ledger = structuredClone(await f.registry.inspect()); ledger.entries.find(e => e.role === 'guard').observed.invocationId = 'e'.repeat(32); await f.registry.save(ledger);
  } else if (changed === 'proof') {
    const proof = await f.registry.read('bootstrap-complete.json'); proof.registrationHash = 'b'.repeat(64); await atomic(f, 'bootstrap-complete.json', proof);
  } else {
    const status = await f.registry.read('launch-status.json'); status.phase = 'admitting'; await atomic(f, 'launch-status.json', status);
  }
  for (const role of ['controller', 'guard']) await assert.rejects(f.controls[role].info());
});
test('registration: competing local coordinators never share a registration claim or replay prepare', async t => {
  const f = await fixture(t); let calls = 0;
  const prepare = args => { calls++; return f.prepare(args); };
  const results = await Promise.all([f.coordinator(prepare).register(), f.coordinator(prepare).register()]);
  t.diagnostic(JSON.stringify({ competingCoordinatorRefusals: f.refusals() }));
  assert.equal(results.filter(r => r.status === 'verified').length, 1, JSON.stringify(results)); assert.equal(calls, 1);
  assert.equal((await f.registry.read('native-registration-result.json')).status, 'verified');
});
// A31 verifies rival exclusion and the once-only durable claim, not the v3
// ledger-identity boundary. Under the default v3 policy a normal atomic
// registry.save() publication can overlap a control child's paused ledger
// observation and be refused as LEDGER_OBSERVATION/CURRENT/IDENTITY; whether the
// overlap happens depends on CPU contention, which made this case flaky.
// LIR1 (v5) is an existing production policy with a bounded ledger identity
// recheck, so the same invariant is verified deterministically. The v3/v4
// refusal is covered by the controlled interleave case below plus PR1/PR2 and
// runInterleavingMatrix. No production code and no default policy are changed.
for (const shared of ['registry', 'driver']) test(`A31: shared ${shared} refuses a rival before native I/O while the original registration succeeds`, async t => {
  const f = await fixture(t, 'unified-v2', LIR1_REGISTRATION_POLICY);
  const alias = shared === 'driver' ? await require('../src/worker-instances.cjs').openInstanceRegistry({
    directory: f.directory, context: f.registry.context, existingOnly: true }) : f.registry;
  const rival = createControlRegistration({ registry: alias, driver: shared === 'driver' ? f.pairDriver : f.controls.controller.driver,
    prepare: async () => { assert.fail('rival must not prepare'); } });
  let refused, calls = 0;
  const original = f.coordinator(async args => { calls++; return f.prepare(args); }, {
    barrierRequest: async (...args) => {
      if (!refused) {
        const reads = f.pairCalls.length;
        refused = await rival.register();
        assert.equal(f.pairCalls.length, reads);
        assert.equal(refused.status, 'unverified'); assert.equal(refused.failureStage, 'scope');
        assert.equal(refused.diagnostic.step, 'coordinator-claim'); assert.equal(refused.diagnostic.cause, 'COORDINATOR_BUSY');
        assert.deepEqual(refused.prepared, { controller: false, guard: false });
        assert.equal(await f.registry.read('native-registration-result.json'), null);
      }
      return controlBarrierRequest(...args);
    }
  });
  const result = await original.register();
  assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals() }));
  assert.deepEqual(f.refusals(), { controller: null, guard: null }, 'successful registration must not carry a conservative refusal');
  assert.equal(calls, 1); assert.ok(refused);
  assert.equal((await f.registry.read('native-registration-result.json')).status, 'verified');
  await assert.rejects(rival.register(), /ALREADY_USED/); assert.equal(calls, 1);
  // Released local ownership never replaces the durable once-only disk claim.
  const later = await f.coordinator(async () => { calls++; assert.fail('must not replay'); }).register();
  assert.equal(later.status, 'unverified'); assert.notEqual(later.diagnostic.cause, 'COORDINATOR_BUSY');
  assert.equal(calls, 1); assert.equal(result.controllerAdmitted, false); assert.equal(result.readyNotificationSent, false);
});
test('M-STABILITY: normal atomic ledger publish is refused under v3/v4 and recovered once under v5', async () => {
  const { runInterleavingCase } = require('./fixtures/worker-registration-interleaving.cjs');
  const options = { kind: 'ledger', point: 'CURRENT', change: 'transition' };
  for (const policy of ['v3', 'v4']) {
    const result = await runInterleavingCase({ ...options, policy });
    assert.equal(result.passed, true, JSON.stringify(result));
    assert.equal(result.accepted, false);
    assert.equal(result.opens, 1);
    assert.equal(result.refusal?.reason, 'LEDGER_OBSERVATION');
    assert.deepEqual(result.refusal?.ledgerObservation, { point: 'CURRENT', check: 'IDENTITY' });
    assert.equal(result.cleanupVerified, true);
  }
  const recovered = await runInterleavingCase({ ...options, policy: 'v5' });
  assert.equal(recovered.passed, true, JSON.stringify(recovered));
  assert.equal(recovered.accepted, true);
  assert.equal(recovered.refusal, null);
  assert.equal(recovered.opens, 2);
  assert.equal(recovered.cleanupVerified, true);
});
test('A31: an independent native inspection still refuses bootstrap acquire with its busy cause', async t => {
  const f = await fixture(t), entered = signal(), release = signal();
  const worker = (await f.registry.inspect()).entries.find(e => e.role === 'worker').observed;
  const original = f.workerNativeIO.command;
  let armed = false, blocked = false, inspection, calls = 0;
  f.workerNativeIO.command = async (...args) => {
    if (armed && !blocked) { blocked = true; entered.release(); await release.wait(); }
    return original(...args);
  };
  const leader = f.coordinator(async args => {
    calls++;
    try { return await f.prepare(args); } finally { release.release(); }
  }, { barrierRequest: async (...args) => {
    if (!inspection) {
      // Local coordinator exclusion cannot own unrelated direct driver callers.
      // Keep this strict negative path covered rather than bypass driver.busy.
      armed = true;
      inspection = f.pairDriver.inspect(worker).then(() => true, () => false);
      await entered.wait();
    }
    return controlBarrierRequest(...args);
  } });
  let result;
  try { result = await leader.register(); }
  finally { release.release(); await inspection; f.workerNativeIO.command = original; }
  t.diagnostic(JSON.stringify({ competingBusy: { diagnostic: result.diagnostic,
    calls, refusals: f.refusals() } }));
  assert.equal(blocked, true); assert.equal(calls, 1);
  assert.equal(result.status, 'unverified'); assert.equal(result.diagnostic.step, 'bootstrap-prepare');
  assert.equal(result.diagnostic.cause, 'ACQUIRE_UNVERIFIED'); assert.equal(result.diagnostic.operationCause, 'SYSTEMD_BUSY');
  assert.deepEqual(result.prepared, { controller: true, guard: true });
  assert.equal(result.registrationVerified, false);
  for (const flag of ['readyNotificationSent', 'controllerAdmitted', 'deploymentReady']) assert.equal(result[flag], false);
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
  assert.ok(await f.registry.read('lease.json')); assert.equal((await f.registry.inspect()).execution.state, 'active');
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
  const text = JSON.stringify(result); assert.ok(!text.includes(f.workspace.token)); assert.ok(!text.includes(f.directory));
  await assert.rejects(leader.register(), /ALREADY_USED/); assert.equal(calls, 1);
});
test('registration: a tagged preparation lease still cannot stop any original role', async t => {
  const f = await fixture(t), paused = await pause(f), scope = await paused.bootstrap();
  const lease = await f.manager.acquire(f.generations, { bootstrapPermit: scope.permit });
  await assert.rejects(f.manager.stop('worker', lease), /ACTION_UNCERTAIN/);
  assert.equal((await f.manager.finish(lease, { verified: true })).quarantined, true);
  assert.ok(await f.registry.read('lease.json')); assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.equal(await f.registry.read('bootstrap-complete.json'), null); scope.revoke();
});
test('registration: owner-side wall clock rollback during prepare cannot publish a shared commit', async t => {
  const f = await fixture(t), wall = Date.now;
  let result;
  try {
    result = await f.coordinator(async () => { Date.now = () => 1; return { registered: true }; }).register();
  } finally { Date.now = wall; }
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'registration');
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
});
for (const registrationPolicy of [REGISTRATION_POLICY, IR1_REGISTRATION_POLICY]) test(
  `registration: actual original owner SIGKILL closes the original roles without takeover (${registrationPolicy})`, async t => {
  const { fork } = require('node:child_process');
  const { processIdentity, WorkerClient } = require('../src/worker-prototype.cjs');
  const { openInstanceRegistry } = require('../src/worker-instances.cjs');
  const child = fork(path.join(__dirname, 'fixtures/worker-registration-owner.cjs'), registrationPolicy === IR1_REGISTRATION_POLICY ? [registrationPolicy] : [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  const exited = new Promise(resolve => child.once('exit', (_code, signal) => resolve(signal))); let state;
  const alive = async identity => {
    try { const p = await processIdentity(identity.pid); return ['pid', 'bootId', 'startTime'].every(k => p[k] === identity[k]) && !['Z', 'X'].includes(p.state); }
    catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
  };
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exited;
    if (state) {
      for (const identity of Object.values(state.identities)) if (await alive(identity)) process.kill(identity.pid, 'SIGTERM');
      for (let i = 0; i < 100 && (await Promise.all(Object.values(state.identities).map(alive))).some(Boolean); i++) await new Promise(r => setTimeout(r, 10));
      await fs.rm(path.dirname(state.directory), { recursive: true, force: true });
    }
  });
  state = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('OWNER_PAUSE_TIMEOUT')), 10000);
    child.on('message', message => { if (message.paused || message.failed) { clearTimeout(timer); message.paused ? resolve(message.paused) : reject(new Error('OWNER_FIXTURE_FAILED')); } });
    child.once('exit', () => { clearTimeout(timer); reject(new Error('OWNER_EARLY_EXIT')); });
  });
  const registry = await openInstanceRegistry({ directory: state.directory, context: state.context, existingOnly: true });
  const worker = new WorkerClient(path.join(state.directory, 'worker.sock'), state.token);
  const pausedStatus = await registry.read('launch-status.json');
  const originalLease = await registry.read('lease.json');
  const { launchId } = await registry.read('launch-owner.json');
  assert.equal(pausedStatus.phase, 'registering');
  assert.equal(await registry.read('native-registration-commit.json'), null);
  assert.equal((await worker.call('info')).runtimeInstanceId, state.context.workerRuntimeInstanceId);
  assert.equal(child.kill('SIGKILL'), true);
  assert.equal(await exited, 'SIGKILL');

  const roles = Object.entries(state.identities);
  for (let i = 0; i < 100 && (await Promise.all(roles.map(([, identity]) => alive(identity)))).some(Boolean); i++) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  for (const [role, identity] of roles) assert.equal(await alive(identity), false, role + ' must exit after owner loss');
  assert.ok(Date.now() < Date.parse(state.context.deadline), 'owner-loss shutdown must precede the original expiry');
  await assert.rejects(worker.call('info'), { code: 'WORKER_CONNECTION_UNCERTAIN', actionMayHaveCompleted: false });
  const audit = (await fs.readFile(path.join(state.directory, 'worker-audit.jsonl'), 'utf8'))
    .trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(audit.filter(row => row.event === 'worker.stopped').map(row => row.outcome), ['revoked']);
  assert.equal(audit.some(row => row.tool === 'worker_stop'), false);

  await assert.rejects(createBootstrapScope({ registry, generations: state.generations, launchId }), /SCOPE_CHANGED/);
  assert.deepEqual(await registry.read('launch-status.json'), pausedStatus);
  assert.deepEqual(await registry.read('lease.json'), originalLease);
  assert.equal(await registry.read('terminal-claim-v1.json'), null);
  assert.equal(await registry.read('terminal-closed-v1.json'), null);
  assert.equal(await registry.read('native-registration-commit.json'), null);
});

for (const role of ['worker', 'controller', 'guard']) test(`registration: ${role} shorter original grant bounds the shared window without startup slack`, async t => {
  const key = { worker: 'workerRuntimeUs', controller: 'controllerRuntimeUs', guard: 'guardStartupUs' }[role];
  const f = await fixture(t, 'unified-v2', REGISTRATION_POLICY, { [key]: 10000000 });
  const result = await f.coordinator().register(); assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals() }));
  const record = await f.registry.read('native-registration-request.json'), spec = await f.registry.read('native-' + role + '-request.json');
  const wall = role === 'worker' ? spec.dispatchWallMs : spec.dispatch.wallMs;
  const mono = BigInt(role === 'worker' ? spec.dispatchMonotonicUs : spec.dispatch.monotonicUs);
  assert.ok(Date.parse(record.until) <= wall + 10000);
  assert.ok(BigInt(record.untilMonotonicUs) <= mono + 10000000n);
});

// Freeze one old scope read, then publish the forward-only phase transition while
// another check is scheduled. No timing load or privileged systemd action needed.
test('registration: overlapping background checks cannot mistake an older starting snapshot for a phase rollback', async t => {
  const f = await fixture(t);
  const { nativeLaunchScope } = require('../src/worker-submission.cjs');
  const { createRegistrationGate } = require('../src/worker-registration-gate.cjs');
  const initial = await nativeLaunchScope(f.registry, { role: 'controller', allowBound: true });
  const spec = await f.registry.read('native-controller-request.json');
  const paused = await pause(f);
  const gate = createRegistrationGate({ registry: f.registry, role: 'controller', initial, spec,
    own: initial.entry.observed.processIdentity, validateBudget() {}, async stop() {} });
  t.after(() => gate.dispose());
  await gate.handle('prepare-registration', { registrationId: paused.record.registrationId,
    requestHash: hash(spec), generationId: initial.entry.generationId }, async () => initial.entry);
  const originalRead = f.registry.read;
  let entered, release, first = true, timer;
  const reached = new Promise(r => { entered = r; }), blocked = new Promise(r => { release = r; });
  t.after(() => { release(); clearTimeout(timer); f.registry.read = originalRead; });
  f.registry.read = async function(file) {
    const value = await originalRead.call(this, file);
    if (file === 'native-controller-request.json' && first) { first = false; entered(); await blocked; }
    return value;
  };
  const older = gate.check(); const olderResult = older.then(() => 'verified', e => e.message);
  await reached;
  const status = await originalRead.call(f.registry, 'launch-status.json');
  await atomic(f, 'launch-status.json', { ...status, phase: 'registering' });
  const newer = gate.check(); const newerResult = newer.then(() => 'verified', e => e.message);
  const queued = Array.from({ length: 6 }, () => gate.check());
  await assert.rejects(gate.check(), /REGISTRATION_GATE_UNVERIFIED/);
  // Old code lets the second snapshot overtake the first. Serialized checks
  // instead wait, with the same original deadline, until we release the first.
  timer = setTimeout(release, 200);
  void newerResult.then(release);
  assert.deepEqual(await Promise.all([olderResult, newerResult]), ['verified', 'verified']);
  await Promise.all(queued);
  gate.dispose(); await assert.rejects(gate.check(), /REGISTRATION_GATE_UNVERIFIED/);
  assert.equal((await f.registry.read('launch-status.json')).phase, 'registering');
  assert.equal(await f.registry.read('lease.json'), null);
  await assert.rejects(f.manager.acquire(f.generations), /STARTUP_INCOMPLETE/);
});

for (const kind of ['timeout', 'private-error']) test(`registration: ${kind} records a bounded safe failure location without replay or credential leakage`, async t => {
  const f = await fixture(t); let calls = 0;
  const coordinator = f.coordinator(null, { barrierRequest: async () => {
    calls++;
    if (kind === 'timeout') return new Promise(() => {});
    throw Object.assign(new Error(f.workspace.token + ' /private/project/password'), { code: f.workspace.token });
  } });
  const result = await coordinator.register();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'prepare-controls');
  assert.equal(result.diagnostic.step, 'prepare-control'); assert.equal(result.diagnostic.role, 'controller');
  assert.equal(result.diagnostic.reason, kind === 'timeout' ? 'STEP_TIMEOUT' : 'VERIFICATION_OR_OPERATION_REJECTED');
  assert.ok(Number.isSafeInteger(result.diagnostic.elapsedMs) && result.diagnostic.elapsedMs >= 0);
  assert.equal(calls, 1); assert.deepEqual(result.prepared, { controller: 'unknown', guard: false });
  assert.equal(result.readyNotificationSent, false); assert.equal(result.controllerAdmitted, false); assert.equal(result.deploymentReady, false);
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
  const persisted = await f.registry.read('native-registration-result.json'); assert.deepEqual(persisted, result);
  assert.ok(!JSON.stringify(result).includes(f.workspace.token)); assert.ok(!JSON.stringify(result).includes('/private/project'));
  await assert.rejects(coordinator.register(), /ALREADY_USED/); assert.equal(calls, 1);
});

for (const change of ['once', 'twice', 'owner', 'root', 'authorization']) test(`RR1 integration: paused gate handles ${change} at open without widening admission or lease rules`, async t => {
  const f = await fixture(t);
  const { nativeLaunchScope } = require('../src/worker-submission.cjs');
  const { createRegistrationGate } = require('../src/worker-registration-gate.cjs');
  const initial = await nativeLaunchScope(f.registry, { role: 'controller', allowBound: true });
  const spec = await f.registry.read('native-controller-request.json'), paused = await pause(f);
  const gate = createRegistrationGate({ registry: f.registry, role: 'controller', initial, spec,
    own: initial.entry.observed.processIdentity, validateBudget() {}, async stop() {} });
  t.after(() => gate.dispose());
  await gate.handle('prepare-registration', { registrationId: paused.record.registrationId,
    requestHash: hash(spec), generationId: initial.entry.generationId }, async () => initial.entry);
  const ledgerPath = path.join(f.directory, 'ledger.json'), bytes = await fs.readFile(ledgerPath), original = fs.open;
  let opens = 0;
  fs.open = async function(file, ...args) {
    const h = await original(file, ...args);
    try {
      if (file === ledgerPath && (++opens === 1 || change === 'twice')) {
        await fs.writeFile(ledgerPath + '.rr1', bytes, { mode: 0o600 }); await fs.rename(ledgerPath + '.rr1', ledgerPath);
        if (change === 'owner') { const owner = await f.registry.read('launch-owner.json'); owner.owner.startTime = '1'; await atomic(f, 'launch-owner.json', owner); }
        if (change === 'root') { await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 }); }
        if (change === 'authorization') { const config = await f.registry.read('prototype.json'); config.workspaces[0].write = false; await atomic(f, 'prototype.json', config); }
      }
    } catch (e) { await h.close(); throw e; }
    return h;
  };
  try {
    if (change === 'once') { await gate.check(); assert.ok(opens >= 2); }
    else { await assert.rejects(gate.check()); assert.equal(opens, change === 'twice' ? 2 : 1); }
  } finally { fs.open = original; }
  assert.equal(await f.registry.read('lease.json'), null);
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
  assert.equal((await f.registry.read('launch-status.json')).phase, 'starting');
  await assert.rejects(f.manager.acquire(f.generations), /STARTUP_INCOMPLETE/);
});

test('RR1 integration: one finish request shares the reopen budget across its internal views', async t => {
  const f = await fixture(t);
  const { nativeLaunchScope } = require('../src/worker-submission.cjs');
  const { createRegistrationGate } = require('../src/worker-registration-gate.cjs');
  const initial = await nativeLaunchScope(f.registry, { role: 'controller', allowBound: true });
  const spec = await f.registry.read('native-controller-request.json'), paused = await pause(f);
  const gate = createRegistrationGate({ registry: f.registry, role: 'controller', initial, spec,
    own: initial.entry.observed.processIdentity, validateBudget() {}, async stop() {} });
  t.after(() => gate.dispose());
  const localPause = await gate.handle('prepare-registration', { registrationId: paused.record.registrationId,
    requestHash: hash(spec), generationId: initial.entry.generationId }, async () => initial.entry);
  const bootstrap = await paused.bootstrap();
  const receipt = await f.prepare({ permit: bootstrap.permit, generations: f.generations });
  await bootstrap.complete(receipt);
  const proof = await f.registry.read('bootstrap-complete.json');
  const file = path.join(f.directory, 'ledger.json'), bytes = await fs.readFile(file), original = fs.open;
  let opens = 0;
  fs.open = async function(name, ...args) {
    const h = await original(name, ...args);
    try {
      if (name === file && [1, 4].includes(++opens)) { await fs.writeFile(file + '.rr1', bytes, { mode: 0o600 }); await fs.rename(file + '.rr1', file); }
    } catch (e) { await h.close(); throw e; }
    return h;
  };
  try {
    await assert.rejects(gate.handle('finish-registration', { nonce: localPause.nonce, proofHash: hash(proof) }), error => {
      assert.equal(error.code, 'WORKER_PAUSED_LEDGER_REOPEN_LIMIT');
      assertReproductionReason(error, 'LEDGER_REOPEN_LIMIT'); return true;
    });
    assert.equal(opens, 4); // No fresh allowance for the second view.
  } finally { fs.open = original; }
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
  assert.equal(await f.registry.read('lease.json'), null);
});

for (const kind of ['lease', 'proof', 'timeout']) test(`DIAG1: original control reports ${kind} refusal once while preserving closed admission`, async t => {
  const f = await fixture(t); await pause(f, kind === 'timeout' ? 500 : 15000);
  if (kind === 'lease') await atomic(f, 'lease.json', { version: 2, kind: 'mutation', owner: {}, leaseId: crypto.randomUUID() });
  if (kind === 'proof') { const status = await f.registry.read('launch-status.json'); status.launchId = crypto.randomUUID(); await atomic(f, 'launch-status.json', status); }
  const expected = { lease: 'REGISTRATION_LEASE', proof: 'STATE_DATA', timeout: 'CLOCK_BUDGET' }[kind];
  for (const role of ['controller', 'guard']) {
    let timer;
    try { await Promise.race([f.controls[role].exited, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('DIAGNOSTIC_EXIT_TIMEOUT')), 2500); })]); }
    finally { clearTimeout(timer); }
    const record = f.controls[role].diagnostic();
    assert.equal(record?.reason, expected, JSON.stringify({ role, record })); assert.equal(record.phase, 'paused');
    assert.equal(record.role, role); assert.ok(['poll', 'timer'].includes(record.stage));
    await assert.rejects(f.controls[role].info()); assert.ok(!JSON.stringify(record).includes(f.workspace.token));
  }
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
  if (kind === 'lease') assert.equal((await f.registry.read('lease.json')).kind, 'mutation');
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
});

test('DIAG2: original paused controls report private configuration attributes without exposing a filename', async t => {
  const f = await fixture(t); await pause(f);
  await fs.chmod(path.join(f.directory, 'prototype.json'), 0o644);
  for (const role of ['controller', 'guard']) {
    let timer;
    try { await Promise.race([f.controls[role].exited, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('DIAGNOSTIC_EXIT_TIMEOUT')), 2500); })]); }
    finally { clearTimeout(timer); }
    const record = f.controls[role].diagnostic();
    assert.equal(record?.reason, 'PRIVATE_CONFIG_ATTRIBUTES', JSON.stringify({ role, record }));
    assert.equal(record.phase, 'paused'); assert.equal(record.role, role);
    assert.ok(!JSON.stringify(record).includes(f.directory)); assert.ok(!JSON.stringify(record).includes(f.workspace.token));
    await assert.rejects(f.controls[role].info());
  }
  assert.equal(await f.registry.read('lease.json'), null); assert.equal(await f.registry.read('native-registration-commit.json'), null);
});

// These hooks run only in this test process. Real control children do not inherit
// fs.open replacement; their independent refusal evidence is tested by DIAG1/2.
function assertReproductionReason(error, expected, details = {}) {
  const { createControlRefusalReporter, parseControlRefusal } = require('../src/worker-control-diagnostics.cjs');
  const lines = [];
  createControlRefusalReporter('controller', line => lines.push(line)).report('poll', 'paused', error);
  assert.equal(lines.length, 1);
  assert.deepEqual(parseControlRefusal(lines[0]), { version: 1, role: 'controller', stage: 'poll', phase: 'paused', reason: expected, ...details });
}
async function pausedReplica(t, onPrepareTiming = () => {}, policy = REGISTRATION_POLICY) {
  const f = await fixture(t, 'unified-v2', policy);
  const { nativeLaunchScope } = require('../src/worker-submission.cjs');
  const { createRegistrationGate } = require('../src/worker-registration-gate.cjs');
  const initial = await nativeLaunchScope(f.registry, { role: 'controller', allowBound: true });
  const spec = await f.registry.read('native-controller-request.json'), paused = await pause(f);
  const gate = createRegistrationGate({ registry: f.registry, role: 'controller', initial, spec,
    own: initial.entry.observed.processIdentity, validateBudget() {}, async stop() {}, onPrepareTiming });
  t.after(() => gate.dispose());
  await gate.handle('prepare-registration', { registrationId: paused.record.registrationId,
    requestHash: hash(spec), generationId: initial.entry.generationId }, async () => initial.entry);
  return { f, gate, record: paused.record };
}
async function unchangedRegistration(f, gate, record, phase = 'starting') {
  assert.equal(gate.diagnosticPhase, 'paused');
  assert.deepEqual(await f.registry.read('native-registration-request.json'), record);
  assert.equal((await f.registry.read('launch-status.json')).phase, phase);
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
  assert.equal(await f.registry.read('bootstrap-issued.json'), null);
  assert.equal(await f.registry.read('bootstrap-complete.json'), null);
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
}
test('A32: broken timing observation cannot skip validation or interrupt a genuine paused gate', async t => {
  let calls = 0;
  const { f, gate, record } = await pausedReplica(t, () => { calls++; throw new Error('private diagnostic writer'); });
  assert.equal(calls, 8); // queue, bound, record and paused each begin/end once.
  await gate.check(); assert.equal(calls, 8);
  await unchangedRegistration(f, gate, record);
  const status = await f.registry.read('launch-status.json'); status.launchId = crypto.randomUUID();
  await atomic(f, 'launch-status.json', status);
  await assert.rejects(gate.check()); assert.equal(gate.registered, false);
});
test('A31: a configuration chmod between strict read and load preserves its attribute refusal category', async t => {
  const { f, gate } = await pausedReplica(t), original = f.registry.read;
  let changed = false;
  f.registry.read = async function(name) {
    const result = await original.call(this, name);
    if (name === 'prototype.json' && !changed) {
      changed = true; await fs.chmod(path.join(f.directory, name), 0o644);
    }
    return result;
  };
  try {
    await assert.rejects(gate.check(), error => {
      assert.equal(changed, true); assert.equal(error.message, 'PROTOTYPE_CONFIG_INVALID');
      assertReproductionReason(error, 'PRIVATE_CONFIG_ATTRIBUTES'); return true;
    });
    assert.equal(gate.registered, false); assert.equal(await original.call(f.registry, 'native-registration-commit.json'), null);
  } finally {
    f.registry.read = original; await fs.chmod(path.join(f.directory, 'prototype.json'), 0o600);
  }
});
test('SLR1 integration: identical launch state replacement recovers once inside a paused gate', async t => {
  const { f, gate, record } = await pausedReplica(t);
  const file = path.join(f.directory, 'launch-status.json'), bytes = await fs.readFile(file), original = fs.open;
  let opens = 0;
  fs.open = async function(name, ...args) {
    const h = await original(name, ...args);
    try {
      if (name === file && ++opens === 1) {
        await fs.writeFile(file + '.a25', bytes, { mode: 0o600 }); await fs.rename(file + '.a25', file);
        assert.equal((await h.stat()).nlink, 0);
      }
    } catch (error) { await h.close(); throw error; }
    return h;
  };
  try {
    await gate.check();
    assert.equal(opens, 6); // Five status observations and exactly one recovery open.
  } finally { fs.open = original; }
  assert.deepEqual(await fs.readFile(file), bytes);
  assert.equal(await f.registry.read('lease.json'), null);
  await unchangedRegistration(f, gate, record);
});
for (const action of ['unlink', 'replace']) test(`A25 reproduction: in-flight lease ${action} is refused as entry scope, not an absent lease or ledger retry`, async t => {
  const { f, gate, record } = await pausedReplica(t);
  const file = path.join(f.directory, 'lease.json'), bytes = '{', original = fs.open;
  // A partial lease is denial-only while paused. Its disappearance/replacement
  // after open must still be refused, even if the named path is now absent.
  await fs.writeFile(file, bytes, { mode: 0o600 });
  let opens = 0;
  fs.open = async function(name, ...args) {
    const h = await original(name, ...args);
    try {
      if (name === file && ++opens === 1) {
        if (action === 'unlink') await fs.unlink(file);
        else { await fs.writeFile(file + '.a25', bytes, { mode: 0o600 }); await fs.rename(file + '.a25', file); }
        assert.equal((await h.stat()).nlink, 0);
      }
    } catch (error) { await h.close(); throw error; }
    return h;
  };
  try {
    await assert.rejects(gate.check(), error => {
      assert.equal(error.code, 'WORKER_NATIVE_SCOPE_CHANGED');
      assert.equal(error.privateState, undefined); // pausedLease is not Registry.read.
      assert.deepEqual(error.leaseObservation, { point: 'STAT', check: 'LINKS' });
      assertReproductionReason(error, 'ENTRY_SCOPE', { leaseObservation: { point: 'STAT', check: 'LINKS' } }); return true;
    });
    assert.equal(opens, 1);
  } finally { fs.open = original; }
  if (action === 'unlink') assert.equal(await f.registry.read('lease.json'), null);
  else assert.equal(await fs.readFile(file, 'utf8'), bytes);
  await unchangedRegistration(f, gate, record);
});

// A26 forward/rollback baselines remain; its old immediate-refusal scenario
// now verifies the explicitly approved SLR1 recovery instead.
test('A26 baseline: a completed forward phase publication remains denial-only with the original registration deadline', async t => {
  const { f, gate, record } = await pausedReplica(t);
  const status = await f.registry.read('launch-status.json');
  await atomic(f, 'launch-status.json', { ...status, phase: 'registering' });
  const entry = await gate.check();
  assert.equal(entry.generationId, f.generations.controller);
  await unchangedRegistration(f, gate, record, 'registering');
  for (const role of ['controller', 'guard']) await assert.rejects(f.controls[role].info());
});
for (const trigger of [1, 2]) test(`SLR1 integration: forward publication at status observation ${trigger} recovers without admission`, async t => {
  const { f, gate, record } = await pausedReplica(t);
  const file = path.join(f.directory, 'launch-status.json'), status = await f.registry.read('launch-status.json'), original = fs.open;
  let opens = 0;
  fs.open = async function(name, ...args) {
    const h = await original(name, ...args);
    try {
      if (name === file && ++opens === trigger) {
        await atomic(f, 'launch-status.json', { ...status, phase: 'registering' });
        assert.equal((await h.stat()).nlink, 0);
      }
    } catch (error) { await h.close(); throw error; }
    return h;
  };
  try {
    await gate.check(); assert.equal(opens, 6);
  } finally { fs.open = original; }
  assert.deepEqual(await f.registry.read('launch-status.json'), { ...status, phase: 'registering' });
  await unchangedRegistration(f, gate, record, 'registering');
});
test('A26 baseline: a parent-only old phase observation after a verified forward view is rejected without publishing progress', async t => {
  const { f, gate, record } = await pausedReplica(t);
  const starting = await f.registry.read('launch-status.json');
  await atomic(f, 'launch-status.json', { ...starting, phase: 'registering' });
  await gate.check();
  // Only the replica gate sees this old snapshot. Real child controls keep
  // observing the current registering file, so this is not a child exit test.
  const original = fs.open, file = path.join(f.directory, 'launch-status.json');
  fs.open = async function(name, ...args) {
    const h = await original(name, ...args);
    if (name === file) {
      const read = h.read.bind(h);
      h.read = async (buffer, offset, length, position) => {
        const result = await read(buffer, offset, length, position);
        if (result.bytesRead) {
          const bytes = Buffer.from(JSON.stringify(starting)); bytes.copy(buffer, offset);
          return { bytesRead: bytes.length, buffer };
        }
        return result;
      };
    }
    return h;
  };
  try {
    await assert.rejects(gate.check(), error => {
      assert.equal(error.code, 'WORKER_PAUSED_STATE_DATA_CHANGED');
      assertReproductionReason(error, 'STATE_DATA'); return true;
    });
  } finally { fs.open = original; }
  await unchangedRegistration(f, gate, record, 'registering');
});

const { registrationProbe, signal } = require('./fixtures/worker-registration-profile.cjs');
for (const [point, statIndex] of [['NAMED', 2], ['CURRENT', 3]]) test(`A33: genuine coordinator publication reproduces ${point}/IDENTITY without permitting recovery`, async t => {
  const f = await fixture(t);
  const { nativeLaunchScope } = require('../src/worker-submission.cjs');
  const { createRegistrationGate } = require('../src/worker-registration-gate.cjs');
  const initial = await nativeLaunchScope(f.registry, { role: 'controller', allowBound: true });
  const spec = await f.registry.read('native-controller-request.json');
  const gate = createRegistrationGate({ registry: f.registry, role: 'controller', initial, spec,
    own: initial.entry.observed.processIdentity, validateBudget() {}, async stop() {} });
  t.after(() => gate.dispose());
  const readReady = signal(), published = signal(), finished = signal();
  let armed = false, reached = false, checkResult;
  const probe = registrationProbe(f, {
    async afterOpen(kind, handle) {
      if (kind !== 'state' || armed) return;
      armed = true; const stat = handle.stat.bind(handle); let reads = 0;
      handle.stat = async () => {
        const value = await stat();
        if (++reads === statIndex) { reached = true; readReady.release(); await published.wait(); }
        return value; // Return the genuine stat captured before the owner's rename.
      };
    },
    async afterRename(kind) {
      if (kind === 'state' && reached) { published.release(); await finished.wait(); }
    }
  });
  try {
    const coordinator = f.coordinator(null, { barrierRequest: async (...args) => {
      const ack = await controlBarrierRequest(...args);
      if (args[0].endsWith('guard-control.sock') && args[2] === 'prepare-registration') {
        await gate.handle('prepare-registration', { registrationId: ack.registrationId,
          requestHash: hash(spec), generationId: initial.entry.generationId }, async () => initial.entry);
        checkResult = probe.run(() => gate.check()).then(() => ({ accepted: true }), error => ({
          accepted: false, code: error.code, stateFile: error.stateFile })).finally(() => finished.release());
        await readReady.wait();
      }
      return ack;
    } });
    const result = await coordinator.register();
    assert.ok(checkResult, JSON.stringify({ result, refusals: f.refusals() }));
    const check = await checkResult;
    assert.deepEqual(check, { accepted: false, code: 'WORKER_PAUSED_STATE_FILE_INVALID', stateFile: { point, check: 'IDENTITY' } });
    assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals() }));
    assert.equal(probe.snapshot().counts.stateOpens, 1); assert.equal(gate.registered, false);
    assert.equal(result.controllerAdmitted, false); assert.equal(result.readyNotificationSent, false);
    t.diagnostic(JSON.stringify({ statePublication: { point, check, coordinatorStatus: result.status, profile: probe.snapshot() } }));
  } finally {
    readReady.release(); published.release(); finished.release(); if (checkResult) await checkResult; probe.restore();
  }
});
test('A30: independent scope reads overlap and retain every scope comparison', async t => {
  const { f, gate, record } = await pausedReplica(t), original = f.registry.read;
  const release = signal(); let ownerWaiting = false, overlap = false;
  f.registry.read = async function(name) {
    if (name === 'launch-owner.json' && !ownerWaiting) {
      // nativeLaunchScope also reads owner outside validatePausedScope. Only
      // delay it after the first state open has entered scope validation.
      return original.call(this, name);
    }
    if (name === 'launch-owner.json' && ownerWaiting) {
      await release.wait();
    }
    if (name === 'native-controller-request.json' && ownerWaiting) {
      overlap = true; release.release();
    }
    return original.call(this, name);
  };
  const open = fs.open;
  fs.open = async function(file, ...args) {
    if (file === path.join(f.directory, 'launch-status.json')) ownerWaiting = true;
    return open.call(this, file, ...args);
  };
  try { await gate.check(); assert.equal(overlap, true); }
  finally { release.release(); f.registry.read = original; fs.open = open; }
  await unchangedRegistration(f, gate, record);
});
test('A30: scope read error drains its sibling reads before rejecting', async t => {
  const { f, gate } = await pausedReplica(t), original = f.registry.read;
  const failure = Object.assign(new Error('TEST_SCOPE_READ'), { code: 'TEST_SCOPE_READ' });
  let failed = false, drained = false, requests = 0;
  f.registry.read = async function(name) {
    // The scope's policy precheck precedes the paused reader. Inject only into
    // the subsequent grouped validation, not that original serial precheck.
    if (name === 'native-controller-request.json' && ++requests > 1) { failed = true; throw failure; }
    if (name === 'native-registration-request.json' && failed) {
      await new Promise(resolve => setImmediate(resolve)); drained = true;
    }
    return original.call(this, name);
  };
  try {
    await assert.rejects(gate.check(), error => error === failure);
    assert.equal(drained, true); assert.equal(gate.registered, false);
    assert.equal(await original.call(f.registry, 'native-registration-commit.json'), null);
  } finally { f.registry.read = original; }
});
test('A28 profile: one unchanged paused gate check reports bounded read counts without changing its deadline', async t => {
  const { f, gate, record } = await pausedReplica(t), probe = registrationProbe(f);
  try {
    await probe.run(() => gate.check());
    const report = probe.snapshot();
    assert.deepEqual(report.counts, { stateOpens: 5, ledgerOpens: 2, registryChecks: 73, registryReads: 47, ownerReads: 11 });
    assert.ok(report.counts.ledgerOpens > 0); assert.ok(report.counts.ownerReads > 0);
    assert.ok(!JSON.stringify(report).includes(f.workspace.token)); assert.ok(!JSON.stringify(report).includes(f.directory));
    t.diagnostic(JSON.stringify({ unchangedGate: report }));
  } finally { probe.restore(); }
  await unchangedRegistration(f, gate, record);
});
test('SLR2 collision: genuine coordinator state and acquire ledger publications recover within one replica gate operation', async t => {
  const f = await fixture(t);
  const { nativeLaunchScope } = require('../src/worker-submission.cjs');
  const { createRegistrationGate } = require('../src/worker-registration-gate.cjs');
  const initial = await nativeLaunchScope(f.registry, { role: 'controller', allowBound: true });
  const spec = await f.registry.read('native-controller-request.json');
  const gate = createRegistrationGate({ registry: f.registry, role: 'controller', initial, spec,
    own: initial.entry.observed.processIdentity, validateBudget() {}, async stop() {} });
  t.after(() => gate.dispose());
  const stateOpened = signal(), statePublished = signal(), ledgerOpened = signal(), ledgerPublished = signal(), gateFinished = signal();
  let stateArmed = false, ledgerArmed = false, checkResult, publishedActive = false, ledgerNotified = false;
  const probe = registrationProbe(f, {
    async afterOpen(kind) {
      if (kind === 'state' && !stateArmed) {
        stateArmed = true; probe.event('state-open'); stateOpened.release(); await statePublished.wait();
      } else if (kind === 'ledger' && !ledgerArmed) {
        ledgerArmed = true; probe.event('ledger-open'); ledgerOpened.release(); await ledgerPublished.wait();
      }
    },
    async beforeRename(kind) { if (kind === 'ledger' && stateArmed) await ledgerOpened.wait(); },
    async afterRename(kind) {
      if (kind === 'state' && stateArmed) { probe.event('state-published'); statePublished.release(); }
      if (kind === 'ledger' && ledgerArmed && !ledgerNotified) {
        ledgerNotified = true; publishedActive = (await f.registry.inspect()).execution?.state === 'active';
        probe.event('ledger-active-published'); ledgerPublished.release();
        // Isolate exactly the two approved publications. Complete must not add a
        // second ledger replacement before the replica has verified the active view.
        await gateFinished.wait();
      }
    }
  });
  try {
    const coordinator = f.coordinator(null, { barrierRequest: async (...args) => {
      const ack = await controlBarrierRequest(...args);
      if (args[0].endsWith('guard-control.sock') && args[2] === 'prepare-registration') {
        await gate.handle('prepare-registration', { registrationId: ack.registrationId,
          requestHash: hash(spec), generationId: initial.entry.generationId }, async () => initial.entry);
        checkResult = probe.run(() => gate.check()).then(() => {
          probe.event('internal-verified'); gateFinished.release(); return { verified: true };
        }, error => { gateFinished.release(); return { verified: false, code: error.code }; });
        await stateOpened.wait();
      }
      return ack;
    } });
    const result = await coordinator.register();
    assert.ok(checkResult, JSON.stringify({ setup: 'no-replica-check', result, refusals: f.refusals() }));
    const check = await checkResult;
    assert.equal(check.verified, true, JSON.stringify(check));
    assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals() }));
    assert.equal(publishedActive, true);
    assert.equal(probe.snapshot().counts.ledgerOpens, 3); // One lost handle, one reopen, one owner observation.
    assert.ok(probe.snapshot().counts.stateOpens <= 16);
    const status = await f.registry.read('launch-status.json'); assert.equal(status.phase, 'registering');
    for (const flag of ['readyNotificationSent', 'controllerAdmitted', 'deploymentReady']) assert.equal(result[flag], false);
    const report = { collision: probe.snapshot(), coordinatorStatus: result.status, replicaVerified: true };
    assert.ok(!JSON.stringify(report).includes(f.workspace.token)); assert.ok(!JSON.stringify(report).includes(f.directory));
    t.diagnostic(JSON.stringify(report));
  } finally {
    stateOpened.release(); statePublished.release(); ledgerOpened.release(); ledgerPublished.release(); gateFinished.release();
    if (checkResult) await checkResult; probe.restore();
  }
});
for (const hierarchy of ['systemd-v1', 'unified-v2']) test(`PR1: ${hierarchy} actual v4 controls complete bound v2 proofs without admission`, async t => {
  const f = await fixture(t, hierarchy, IR1_REGISTRATION_POLICY), result = await f.coordinator().register();
  assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals(), timings: f.timings() }));
  const record = await f.registry.read('native-registration-request.json'); assert.equal(record.version, 2);
  assert.equal(record.registrationPolicy, IR1_REGISTRATION_POLICY);
  for (const role of ['controller', 'guard']) {
    const spec = await f.registry.read('native-' + role + '-request.json'), info = await f.controls[role].info();
    assert.equal(spec.version, 4); assert.equal(record.controlRequestHashes[role], hash(spec));
    assert.equal(info.registrationPolicy, IR1_REGISTRATION_POLICY); assert.equal(info.registrationState, 'registered');
    assert.equal(info.admissionClosed, true); assert.equal(info.readyNotificationSent, false);
  }
  for (const name of ['bootstrap-issued.json', 'bootstrap-complete.json', 'native-registration-commit.json']) {
    const value = await f.registry.read(name); assert.equal(value.version, 2); assert.equal(value.registrationRequestHash, hash(record));
  }
  await assert.rejects(f.manager.acquire(f.generations), /STARTUP_INCOMPLETE/);
  for (const flag of ['readyNotificationSent', 'controllerAdmitted', 'deploymentReady']) assert.equal(result[flag], false);
});
for (const which of ['mixed', 'old-owner', 'new-owner']) test(`PR1: ${which} mode refuses before record publication and prepare`, async t => {
  const policy = which === 'mixed' ? { controller: REGISTRATION_POLICY, guard: IR1_REGISTRATION_POLICY } :
    which === 'old-owner' ? IR1_REGISTRATION_POLICY : REGISTRATION_POLICY;
  const f = await fixture(t, 'unified-v2', policy); let calls = 0;
  const result = await f.coordinator(null, { registrationPolicy: which === 'new-owner' ? IR1_REGISTRATION_POLICY : REGISTRATION_POLICY,
    barrierRequest: async () => { calls++; throw new Error('NO_PREPARE'); } }).register();
  assert.equal(result.status, 'unverified'); assert.equal(calls, 0);
  assert.equal(await f.registry.read('native-registration-request.json'), null);
  assert.equal(await f.registry.read('bootstrap-issued.json'), null);
});
for (const action of ['prepare-registration', 'finish-registration']) test(`PR1: lost ${action} ACK remains unknown without retry or fallback`, async t => {
  const f = await fixture(t, 'unified-v2', IR1_REGISTRATION_POLICY); let lost = 0;
  const result = await f.coordinator(null, { barrierRequest: async (...args) => {
    const value = await controlBarrierRequest(...args);
    if (args[0].endsWith('guard-control.sock') && args[2] === action) { lost++; throw new Error('LOST_REPLY'); }
    return value;
  } }).register();
  assert.equal(lost, 1, JSON.stringify({ result, refusals: f.refusals() })); assert.equal(result.status, 'unverified');
  assert.deepEqual(action === 'prepare-registration' ? result.prepared : result.finished, { controller: true, guard: 'unknown' });
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
});
for (const changed of ['record-policy', 'record-peer-hash', 'proof-downgrade', 'proof-record-hash', 'commit-downgrade'])
  test(`PR1: ${changed} cannot finish or preserve a verified registered view`, async t => {
    const f = await fixture(t, 'unified-v2', IR1_REGISTRATION_POLICY); let injected = false;
    const result = await f.coordinator(null, { barrierRequest: async (...args) => {
      if (!injected && args[0].endsWith('controller-control.sock') && args[2] === (changed.startsWith('record') ? 'prepare-registration' : 'finish-registration') && changed !== 'commit-downgrade') {
        const name = changed.startsWith('record') ? 'native-registration-request.json' : 'bootstrap-complete.json';
        const value = await f.registry.read(name);
        if (changed === 'record-policy') value.registrationPolicy = REGISTRATION_POLICY;
        else if (changed === 'record-peer-hash') value.controlRequestHashes.guard = '0'.repeat(64);
        else if (changed === 'proof-downgrade') {
          value.version = 1; delete value.registrationRequestHash;
          const issued = await f.registry.read('bootstrap-issued.json'); issued.version = 1; delete issued.registrationRequestHash;
          await atomic(f, 'bootstrap-issued.json', issued);
        }
        else value.registrationRequestHash = '0'.repeat(64);
        await atomic(f, name, value); injected = true;
      }
      return controlBarrierRequest(...args);
    } }).register();
    if (changed === 'commit-downgrade') {
      assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals() }));
      const value = await f.registry.read('native-registration-commit.json'); value.version = 1; delete value.registrationRequestHash;
      await atomic(f, 'native-registration-commit.json', value);
      for (const role of ['controller', 'guard']) await assert.rejects(f.controls[role].info());
    } else {
      assert.equal(injected, true); assert.equal(result.status, 'unverified');
      assert.equal(await f.registry.read('native-registration-commit.json'), null);
    }
  });
for (const point of ['NAMED', 'CURRENT']) for (const policy of [REGISTRATION_POLICY, IR1_REGISTRATION_POLICY])
  test(`PR1: actual child ${point} publication ${policy === IR1_REGISTRATION_POLICY ? 'recovers with IR1' : 'remains refused by default'}`, async t => {
    const f = await fixture(t, 'unified-v2', policy, { childProbe: { role: 'controller' } });
    const probe = f.controls.controller.probe, rename = fs.rename; let published = false;
    fs.rename = async function(from, to) {
      const result = await rename.call(this, from, to);
      if (to === path.join(f.directory, 'launch-status.json')) { published = true; probe.send({ probe: 'release' }); }
      return result;
    };
    try {
      const result = await f.coordinator(null, { barrierRequest: async (...args) => {
        const value = await controlBarrierRequest(...args);
        if (args[0].endsWith('guard-control.sock') && args[2] === 'prepare-registration') {
          probe.send({ probe: 'arm', point }); await probe.wait('armed');
          const observation = await probe.wait('paused'); assert.equal(observation.links, 1);
        }
        return value;
      } }).register();
      assert.equal(published, true);
      if (policy === IR1_REGISTRATION_POLICY) {
        assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals(), events: probe.events }));
        assert.equal(probe.events.filter(e => e.probe === 'rechecked').length, 1);
        assert.equal(probe.events.find(e => e.probe === 'rechecked').links, 0);
        assert.equal(probe.events.filter(e => e.probe === 'reopened').length, 1);
        assert.equal((await f.controls.controller.info()).registrationState, 'registered');
      } else {
        assert.equal(result.status, 'unverified');
        assert.equal(probe.events.some(e => e.probe === 'rechecked'), false);
        assert.equal(await f.registry.read('native-registration-commit.json'), null);
      }
      assert.equal(result.controllerAdmitted, false); assert.equal(result.readyNotificationSent, false);
      t.diagnostic(JSON.stringify({ actualChildPublication: { point, policy, status: result.status, events: probe.events } }));
    } finally { fs.rename = rename; if (published) probe.send({ probe: 'release' }); }
  });

test('PR1: a peer request changed after commit closes the original registered view', async t => {
  const f = await fixture(t, 'unified-v2', IR1_REGISTRATION_POLICY), result = await f.coordinator().register();
  assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals() }));
  const spec = await f.registry.read('native-guard-request.json'); spec.runtimeUs--;
  await atomic(f, 'native-guard-request.json', spec);
  await assert.rejects(f.controls.controller.info());
});

for (const change of ['owner', 'root', 'authorization', 'controller-exit', 'guard-exit', 'finish-nonce'])
  test(`PR1: ${change} during v4 registration cannot create a commit or replay`, async t => {
    const f = await fixture(t, 'unified-v2', IR1_REGISTRATION_POLICY); let changed = false, prepares = 0;
    const result = await f.coordinator(async args => {
      prepares++;
      if (change === 'owner') { const value = await f.registry.read('launch-owner.json'); value.owner.startTime = '1'; await atomic(f, 'launch-owner.json', value); }
      else if (change === 'root') { await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 }); }
      else if (change === 'authorization') { const value = await f.registry.read('prototype.json'); value.workspaces[0].commands = false; await atomic(f, 'prototype.json', value); }
      else if (change.endsWith('-exit')) { const role = change.split('-')[0]; f.controls[role].terminate(); await f.controls[role].exited; }
      changed = true; return f.prepare(args);
    }, { barrierRequest: (...args) => {
      if (change === 'finish-nonce' && args[2] === 'finish-registration') { changed = true; args[3] = { ...args[3], nonce: 'wrong' }; }
      return controlBarrierRequest(...args);
    } }).register();
    assert.equal(changed, true, JSON.stringify({ result, refusals: f.refusals() })); assert.equal(prepares, 1);
    assert.equal(result.status, 'unverified'); assert.equal(await f.registry.read('native-registration-commit.json'), null);
    assert.equal(result.controllerAdmitted, false); assert.equal(result.readyNotificationSent, false);
  });
test('PR1: v4 pause expires at its original deadline without completion or admission', async t => {
  const f = await fixture(t, 'unified-v2', IR1_REGISTRATION_POLICY), status = await f.registry.read('launch-status.json'), ledger = await f.registry.inspect();
  const specs = Object.fromEntries(await Promise.all(['controller', 'guard'].map(async role => [role, await f.registry.read('native-' + role + '-request.json')])));
  const now = sampleClock(), record = { version: 2, registrationPolicy: IR1_REGISTRATION_POLICY,
    controlRequestHashes: Object.fromEntries(Object.entries(specs).map(([role, spec]) => [role, hash(spec)])),
    registrationId: crypto.randomUUID(), contextHash: hash(f.registry.context), entriesHash: hash(ledger.entries), launchId: status.launchId,
    generations: status.generations, until: new Date(now.wallMs + 1500).toISOString(), untilMonotonicUs: (BigInt(now.monotonicUs) + 1500000n).toString() };
  await atomic(f, 'native-registration-request.json', record);
  try {
    for (const role of ['controller', 'guard']) await controlBarrierRequest(path.join(f.directory, role + '-control.sock'), f.workspace.token, 'prepare-registration',
      { registrationId: record.registrationId, requestHash: hash(specs[role]), generationId: status.generations[role] });
  } catch (error) { assert.ok(['ECONNRESET', 'ECONNREFUSED', 'ENOENT'].includes(error.code)); }
  await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(record.until) - Date.now()) + 150));
  for (const role of ['controller', 'guard']) { await f.controls[role].exited; assert.equal(f.controls[role].diagnostic()?.reason, 'CLOCK_BUDGET'); await assert.rejects(f.controls[role].info()); }
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
});

// Intercept the current proc reader, not a bypassed readFile implementation.
// Keep every observation-order, sibling-drain and UID assertion unchanged.
const proc = require('../src/worker-proc.cjs');
for (const policy of [REGISTRATION_POLICY, IR1_REGISTRATION_POLICY]) {
  test(`A38: ${policy} preserves its fixed process observation order`, async t => {
    const { f, gate, record } = await pausedReplica(t, undefined, policy), original = proc.readProcText;
    const owner = await f.registry.read('launch-owner.json'), release = signal();
    let waiting = false, overlap = false, injected = false;
    proc.readProcText = async function(file, ...args) {
      // Synchronize at invocation, not after I/O: completion order is unrelated
      // to whether the two checks were started concurrently.
      if (file === '/proc/' + owner.owner.pid + '/status' && !injected) {
        injected = waiting = true;
        const value = await original.call(this, file, ...args);
        if (policy === REGISTRATION_POLICY) {
          await new Promise(resolve => setImmediate(resolve));
          assert.equal(overlap, false); waiting = false; release.release();
        }
        await release.wait(); return value;
      }
      if (file === '/proc/' + f.controls.controller.pid + '/status' && waiting) {
        overlap = true; release.release();
      }
      return original.call(this, file, ...args);
    };
    try { await gate.check(); assert.equal(injected, true); assert.equal(overlap, policy === IR1_REGISTRATION_POLICY); }
    finally { release.release(); proc.readProcText = original; }
    await unchangedRegistration(f, gate, record);
  });
  test(`A38: ${policy} process error preserves its sibling and first-rejection policy`, async t => {
    const { f, gate } = await pausedReplica(t, undefined, policy), original = proc.readProcText;
    const owner = await f.registry.read('launch-owner.json');
    const failure = new Error('TEST_PROCESS_READ'); let injected = false, drained = false;
    proc.readProcText = async function(file, ...args) {
      if (file === '/proc/' + owner.owner.pid + '/status' && !injected) { injected = true; throw failure; }
      if (file === '/proc/' + f.controls.controller.pid + '/status' && injected) {
        await original.call(this, file, ...args);
        await new Promise(resolve => setImmediate(resolve)); drained = true;
        throw new Error('TEST_SIBLING_READ');
      }
      return original.call(this, file, ...args);
    };
    try {
      await assert.rejects(gate.check(), error => error === failure);
      assert.equal(drained, policy === IR1_REGISTRATION_POLICY); assert.equal(gate.registered, false);
    } finally { proc.readProcText = original; }
    assert.equal(await f.registry.read('native-registration-commit.json'), null);
  });
  test(`A38: ${policy} rejects a mismatching effective UID in either process`, async t => {
    const { f, gate } = await pausedReplica(t, undefined, policy), original = proc.readProcText;
    const owner = await f.registry.read('launch-owner.json');
    for (const pid of [owner.owner.pid, f.controls.controller.pid]) {
      let injected = false;
      proc.readProcText = async function(file, ...args) {
        const value = await original.call(this, file, ...args);
        if (file === '/proc/' + pid + '/status') {
          injected = true;
          return value.replace(/^(Uid:\s+\d+\s+)\d+/m, (_, prefix) => prefix + (process.getuid() + 1));
        }
        return value;
      };
      try { await assert.rejects(gate.check()); assert.equal(injected, true); assert.equal(gate.registered, false); }
      finally { proc.readProcText = original; }
    }
    assert.equal(await f.registry.read('native-registration-commit.json'), null);
  });
}
for (const reject of [false, true]) test(`A38: v4 request pair ${reject ? 'drains sibling on failure' : 'overlaps without skipping either binding'}`, async t => {
  const { f, gate, record } = await pausedReplica(t, undefined, IR1_REGISTRATION_POLICY), original = f.registry.read;
  const release = signal(), failure = new Error('TEST_REQUEST_READ');
  let armed = false, injected = false, waiting = false, drained = false;
  f.registry.read = async function(name) {
    if (name === 'native-registration-request.json') armed = true;
    if (name === 'native-controller-request.json' && armed && !injected) {
      injected = waiting = true;
      if (reject) throw failure;
      await release.wait();
    } else if (name === 'native-guard-request.json' && waiting) {
      await new Promise(resolve => setImmediate(resolve)); drained = true; release.release();
    }
    return original.call(this, name);
  };
  try {
    if (reject) await assert.rejects(gate.check(), error => error === failure);
    else await gate.check();
    assert.equal(injected, true); assert.equal(drained, true); assert.equal(gate.registered, false);
  } finally { release.release(); f.registry.read = original; }
  await unchangedRegistration(f, gate, record);
});

for (const point of ['NAMED', 'CURRENT']) for (const policy of [REGISTRATION_POLICY, IR1_REGISTRATION_POLICY, LIR1_REGISTRATION_POLICY])
  test(`A39: actual child ledger ${point} ${policy} preserves its fixed recovery policy`, async t => {
    const f = await fixture(t, 'unified-v2', policy, { childProbe: { role: 'controller' } });
    const probe = f.controls.controller.probe, rename = fs.rename; let published = false;
    fs.rename = async function(from, to) {
      const value = await rename.call(this, from, to);
      if (to === path.join(f.directory, 'ledger.json')) { published = true; probe.send({ probe: 'release' }); }
      return value;
    };
    try {
      const result = await f.coordinator(null, { barrierRequest: async (...args) => {
        const value = await controlBarrierRequest(...args);
        if (args[0].endsWith('guard-control.sock') && args[2] === 'prepare-registration') {
          probe.send({ probe: 'arm', point, kind: 'ledger' }); await probe.wait('armed');
          assert.equal((await probe.wait('paused')).links, 1);
        }
        return value;
      } }).register();
      assert.equal(published, true);
      if (policy === LIR1_REGISTRATION_POLICY) {
        assert.equal(result.status, 'verified', JSON.stringify({ result, refusal: f.refusals(), events: probe.events }));
        assert.equal(probe.events.filter(e => e.probe === 'rechecked').length, 1);
        assert.equal(probe.events.find(e => e.probe === 'rechecked').links, 0);
        assert.equal(probe.events.filter(e => e.probe === 'reopened').length, 1);
        assert.equal((await f.controls.controller.info()).registrationState, 'registered');
        assert.equal(result.controllerAdmitted, false); assert.equal(result.readyNotificationSent, false);
        return;
      }
      assert.equal(result.status, 'unverified');
      await assert.rejects(f.controls.controller.info());
      const refusal = f.controls.controller.diagnostic();
      assert.equal(refusal?.reason, 'LEDGER_OBSERVATION', JSON.stringify({ refusal, result, events: probe.events }));
      assert.deepEqual(refusal.ledgerObservation, { point, check: 'IDENTITY' });
      assert.equal(probe.events.some(e => ['rechecked', 'reopened'].includes(e.probe)), false);
      assert.equal(await f.registry.read('native-registration-commit.json'), null);
      assert.equal(result.controllerAdmitted, false); assert.equal(result.readyNotificationSent, false);
      t.diagnostic(JSON.stringify({ actualLedgerChild: { point, policy, refusal } }));
    } finally { fs.rename = rename; probe.send({ probe: 'release' }); }
  });

for (const hierarchy of ['systemd-v1', 'unified-v2']) test(`PR2: ${hierarchy} actual v5 controls complete bound v3 proofs without admission`, async t => {
  const f = await fixture(t, hierarchy, LIR1_REGISTRATION_POLICY), result = await f.coordinator().register();
  assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals(), timings: f.timings() }));
  const record = await f.registry.read('native-registration-request.json'); assert.equal(record.version, 3);
  assert.equal(record.registrationPolicy, LIR1_REGISTRATION_POLICY);
  for (const role of ['controller', 'guard']) {
    const spec = await f.registry.read('native-' + role + '-request.json'), info = await f.controls[role].info();
    assert.equal(spec.version, 5); assert.equal(record.controlRequestHashes[role], hash(spec));
    assert.equal(info.registrationPolicy, LIR1_REGISTRATION_POLICY); assert.equal(info.registrationState, 'registered');
    assert.equal(info.admissionClosed, true); assert.equal(info.readyNotificationSent, false);
  }
  for (const name of ['bootstrap-issued.json', 'bootstrap-complete.json', 'native-registration-commit.json']) {
    const value = await f.registry.read(name); assert.equal(value.version, 3); assert.equal(value.registrationRequestHash, hash(record));
  }
  await assert.rejects(f.manager.acquire(f.generations), /STARTUP_INCOMPLETE/);
  for (const flag of ['readyNotificationSent', 'controllerAdmitted', 'deploymentReady']) assert.equal(result[flag], false);
});
for (const which of ['mixed', 'old-owner', 'new-owner']) test(`PR2: ${which} mode refuses before record publication and prepare`, async t => {
  const policy = which === 'mixed' ? { controller: REGISTRATION_POLICY, guard: LIR1_REGISTRATION_POLICY } :
    which === 'old-owner' ? LIR1_REGISTRATION_POLICY : REGISTRATION_POLICY;
  const f = await fixture(t, 'unified-v2', policy); let calls = 0;
  const result = await f.coordinator(null, { registrationPolicy: which === 'new-owner' ? LIR1_REGISTRATION_POLICY : REGISTRATION_POLICY,
    barrierRequest: async () => { calls++; throw new Error('NO_PREPARE'); } }).register();
  assert.equal(result.status, 'unverified'); assert.equal(calls, 0);
  assert.equal(await f.registry.read('native-registration-request.json'), null);
  assert.equal(await f.registry.read('bootstrap-issued.json'), null);
});
for (const action of ['prepare-registration', 'finish-registration']) test(`PR2: lost ${action} ACK remains unknown without retry or fallback`, async t => {
  const f = await fixture(t, 'unified-v2', LIR1_REGISTRATION_POLICY); let lost = 0;
  const result = await f.coordinator(null, { barrierRequest: async (...args) => {
    const value = await controlBarrierRequest(...args);
    if (args[0].endsWith('guard-control.sock') && args[2] === action) { lost++; throw new Error('LOST_REPLY'); }
    return value;
  } }).register();
  assert.equal(lost, 1, JSON.stringify({ result, refusals: f.refusals() })); assert.equal(result.status, 'unverified');
  assert.deepEqual(action === 'prepare-registration' ? result.prepared : result.finished, { controller: true, guard: 'unknown' });
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
});
for (const changed of ['record-policy', 'record-peer-hash', 'proof-downgrade', 'proof-record-hash', 'commit-downgrade'])
  test(`PR2: ${changed} cannot finish or preserve a verified registered view`, async t => {
    const f = await fixture(t, 'unified-v2', LIR1_REGISTRATION_POLICY); let injected = false;
    const result = await f.coordinator(null, { barrierRequest: async (...args) => {
      if (!injected && args[0].endsWith('controller-control.sock') && args[2] === (changed.startsWith('record') ? 'prepare-registration' : 'finish-registration') && changed !== 'commit-downgrade') {
        const name = changed.startsWith('record') ? 'native-registration-request.json' : 'bootstrap-complete.json';
        const value = await f.registry.read(name);
        if (changed === 'record-policy') value.registrationPolicy = REGISTRATION_POLICY;
        else if (changed === 'record-peer-hash') value.controlRequestHashes.guard = '0'.repeat(64);
        else if (changed === 'proof-downgrade') {
          value.version = 1; delete value.registrationRequestHash;
          const issued = await f.registry.read('bootstrap-issued.json'); issued.version = 1; delete issued.registrationRequestHash;
          await atomic(f, 'bootstrap-issued.json', issued);
        }
        else value.registrationRequestHash = '0'.repeat(64);
        await atomic(f, name, value); injected = true;
      }
      return controlBarrierRequest(...args);
    } }).register();
    if (changed === 'commit-downgrade') {
      assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals() }));
      const value = await f.registry.read('native-registration-commit.json'); value.version = 1; delete value.registrationRequestHash;
      await atomic(f, 'native-registration-commit.json', value);
      for (const role of ['controller', 'guard']) await assert.rejects(f.controls[role].info());
    } else {
      assert.equal(injected, true); assert.equal(result.status, 'unverified');
      assert.equal(await f.registry.read('native-registration-commit.json'), null);
    }
  });
for (const point of ['NAMED', 'CURRENT']) for (const policy of [REGISTRATION_POLICY, LIR1_REGISTRATION_POLICY])
  test(`PR2: actual child ${point} publication ${policy === LIR1_REGISTRATION_POLICY ? 'recovers with LIR1' : 'remains refused by default'}`, async t => {
    const f = await fixture(t, 'unified-v2', policy, { childProbe: { role: 'controller' } });
    const probe = f.controls.controller.probe, rename = fs.rename; let published = false;
    fs.rename = async function(from, to) {
      const result = await rename.call(this, from, to);
      if (to === path.join(f.directory, 'launch-status.json')) { published = true; probe.send({ probe: 'release' }); }
      return result;
    };
    try {
      const result = await f.coordinator(null, { barrierRequest: async (...args) => {
        const value = await controlBarrierRequest(...args);
        if (args[0].endsWith('guard-control.sock') && args[2] === 'prepare-registration') {
          probe.send({ probe: 'arm', point }); await probe.wait('armed');
          const observation = await probe.wait('paused'); assert.equal(observation.links, 1);
        }
        return value;
      } }).register();
      assert.equal(published, true);
      if (policy === LIR1_REGISTRATION_POLICY) {
        assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals(), events: probe.events }));
        assert.equal(probe.events.filter(e => e.probe === 'rechecked').length, 1);
        assert.equal(probe.events.find(e => e.probe === 'rechecked').links, 0);
        assert.equal(probe.events.filter(e => e.probe === 'reopened').length, 1);
        assert.equal((await f.controls.controller.info()).registrationState, 'registered');
      } else {
        assert.equal(result.status, 'unverified');
        assert.equal(probe.events.some(e => e.probe === 'rechecked'), false);
        assert.equal(await f.registry.read('native-registration-commit.json'), null);
      }
      assert.equal(result.controllerAdmitted, false); assert.equal(result.readyNotificationSent, false);
      t.diagnostic(JSON.stringify({ actualChildPublication: { point, policy, status: result.status, events: probe.events } }));
    } finally { fs.rename = rename; if (published) probe.send({ probe: 'release' }); }
  });

test('PR2: a peer request changed after commit closes the original registered view', async t => {
  const f = await fixture(t, 'unified-v2', LIR1_REGISTRATION_POLICY), result = await f.coordinator().register();
  assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals() }));
  const spec = await f.registry.read('native-guard-request.json'); spec.runtimeUs--;
  await atomic(f, 'native-guard-request.json', spec);
  await assert.rejects(f.controls.controller.info());
});

for (const change of ['owner', 'root', 'authorization', 'controller-exit', 'guard-exit', 'finish-nonce'])
  test(`PR2: ${change} during v5 registration cannot create a commit or replay`, async t => {
    const f = await fixture(t, 'unified-v2', LIR1_REGISTRATION_POLICY); let changed = false, prepares = 0;
    const result = await f.coordinator(async args => {
      prepares++;
      if (change === 'owner') { const value = await f.registry.read('launch-owner.json'); value.owner.startTime = '1'; await atomic(f, 'launch-owner.json', value); }
      else if (change === 'root') { await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 }); }
      else if (change === 'authorization') { const value = await f.registry.read('prototype.json'); value.workspaces[0].commands = false; await atomic(f, 'prototype.json', value); }
      else if (change.endsWith('-exit')) { const role = change.split('-')[0]; f.controls[role].terminate(); await f.controls[role].exited; }
      changed = true; return f.prepare(args);
    }, { barrierRequest: (...args) => {
      if (change === 'finish-nonce' && args[2] === 'finish-registration') { changed = true; args[3] = { ...args[3], nonce: 'wrong' }; }
      return controlBarrierRequest(...args);
    } }).register();
    assert.equal(changed, true, JSON.stringify({ result, refusals: f.refusals() })); assert.equal(prepares, 1);
    assert.equal(result.status, 'unverified'); assert.equal(await f.registry.read('native-registration-commit.json'), null);
    assert.equal(result.controllerAdmitted, false); assert.equal(result.readyNotificationSent, false);
  });
test('PR2: v5 pause expires at its original deadline without completion or admission', async t => {
  const f = await fixture(t, 'unified-v2', LIR1_REGISTRATION_POLICY), status = await f.registry.read('launch-status.json'), ledger = await f.registry.inspect();
  const specs = Object.fromEntries(await Promise.all(['controller', 'guard'].map(async role => [role, await f.registry.read('native-' + role + '-request.json')])));
  const now = sampleClock(), record = { version: 3, registrationPolicy: LIR1_REGISTRATION_POLICY,
    controlRequestHashes: Object.fromEntries(Object.entries(specs).map(([role, spec]) => [role, hash(spec)])),
    registrationId: crypto.randomUUID(), contextHash: hash(f.registry.context), entriesHash: hash(ledger.entries), launchId: status.launchId,
    generations: status.generations, until: new Date(now.wallMs + 1500).toISOString(), untilMonotonicUs: (BigInt(now.monotonicUs) + 1500000n).toString() };
  await atomic(f, 'native-registration-request.json', record);
  try {
    for (const role of ['controller', 'guard']) await controlBarrierRequest(path.join(f.directory, role + '-control.sock'), f.workspace.token, 'prepare-registration',
      { registrationId: record.registrationId, requestHash: hash(specs[role]), generationId: status.generations[role] });
  } catch (error) { assert.ok(['ECONNRESET', 'ECONNREFUSED', 'ENOENT'].includes(error.code)); }
  await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(record.until) - Date.now()) + 150));
  for (const role of ['controller', 'guard']) { await f.controls[role].exited; assert.equal(f.controls[role].diagnostic()?.reason, 'CLOCK_BUDGET'); await assert.rejects(f.controls[role].info()); }
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
});


for (const policy of [REGISTRATION_POLICY, IR1_REGISTRATION_POLICY, LIR1_REGISTRATION_POLICY])
  test(`PR2 reader matching: ${policy} rejects mismatched or forged readers before recovery`, async t => {
    const f = await fixture(t, 'unified-v2', policy), mode = policyMode(policy);
    const { nativeLaunchScope } = require('../src/worker-submission.cjs');
    const { createPausedReadBudget, createPausedStateReader, isPausedStateReader } = require('../src/worker-registration-state.cjs');
    const { createPausedLedgerReader, isPausedLedgerReader } = require('../src/worker-registration-ledger.cjs');
    const status = await f.registry.read('launch-status.json'), entries = (await f.registry.inspect()).entries;
    const budget = createPausedReadBudget(f.registry); let reads = 0;
    const validate = async () => { reads++; };
    const state = (identityRecheck, b = budget) => createPausedStateReader({ registry: f.registry, budget: b, status, validate, identityRecheck });
    const ledger = (identityRecheck, b = budget) => createPausedLedgerReader({ registry: f.registry, budget: b, entries, validate, identityRecheck });
    const goodState = state(mode.identityRecheck), goodLedger = ledger(mode.ledgerIdentityRecheck);
    const opts = { role: 'controller', allowBound: true, registrationView: true };
    assert.equal(isPausedStateReader(goodState, f.registry), true); assert.equal(isPausedLedgerReader(goodLedger, f.registry), true);
    for (const pair of [
      { pausedStateReader: state(!mode.identityRecheck), pausedLedgerReader: goodLedger },
      { pausedStateReader: goodState, pausedLedgerReader: ledger(!mode.ledgerIdentityRecheck) },
      { pausedStateReader: { ...goodState }, pausedLedgerReader: goodLedger },
      { pausedStateReader: goodState, pausedLedgerReader: { ...goodLedger } },
      ...(mode.ledgerIdentityRecheck ? [
        { pausedStateReader: goodState }, { pausedLedgerReader: goodLedger },
        { pausedStateReader: goodState, pausedLedgerReader: ledger(true, createPausedReadBudget(f.registry)) }
      ] : [])
    ]) {
      reads = 0;
      await assert.rejects(nativeLaunchScope(f.registry, { ...opts, ...pair }), /SCOPE_CHANGED/);
      assert.equal(reads, 0); // A bad pairing must not consume any read/recovery budget.
    }
    await nativeLaunchScope(f.registry, { ...opts, pausedStateReader: goodState, pausedLedgerReader: goodLedger });
    assert.ok(reads > 0);
    // Finished observations use strict reads, not a fabricated new recovery pair.
    await nativeLaunchScope(f.registry, opts);
    assert.equal(await f.registry.read('native-registration-commit.json'), null);
  });

test('PR2 collision: genuine state and ledger NAMED publications share the original operation budget', async t => {
  const f = await fixture(t, 'unified-v2', LIR1_REGISTRATION_POLICY);
  const { nativeLaunchScope } = require('../src/worker-submission.cjs');
  const { createRegistrationGate } = require('../src/worker-registration-gate.cjs');
  const initial = await nativeLaunchScope(f.registry, { role: 'controller', allowBound: true });
  const spec = await f.registry.read('native-controller-request.json');
  const gate = createRegistrationGate({ registry: f.registry, role: 'controller', initial, spec,
    own: initial.entry.observed.processIdentity, validateBudget() {}, async stop() {} });
  t.after(() => gate.dispose());
  const stateOpened = signal(), statePublished = signal(), ledgerOpened = signal(), ledgerPublished = signal(), gateFinished = signal();
  let stateArmed = false, ledgerArmed = false, checkResult, publishedActive = false, ledgerNotified = false;
  const probe = registrationProbe(f, {
    async afterOpen(kind, handle) {
      if (kind === 'state' && stateArmed || kind === 'ledger' && ledgerArmed || !['state', 'ledger'].includes(kind)) return;
      if (kind === 'state') stateArmed = true; else ledgerArmed = true;
      const stat = handle.stat.bind(handle); let calls = 0;
      handle.stat = async () => {
        const observed = await stat();
        if (++calls === 2) {
          assert.equal(observed.nlink, 1);
          probe.event(kind === 'state' ? 'state-open' : 'ledger-open');
          (kind === 'state' ? stateOpened : ledgerOpened).release();
          await (kind === 'state' ? statePublished : ledgerPublished).wait();
        } else if (calls === 3) assert.equal(observed.nlink, 0);
        return observed;
      };
    },
    async beforeRename(kind) { if (kind === 'ledger' && stateArmed) await ledgerOpened.wait(); },
    async afterRename(kind) {
      if (kind === 'state' && stateArmed) { probe.event('state-published'); statePublished.release(); }
      if (kind === 'ledger' && ledgerArmed && !ledgerNotified) {
        ledgerNotified = true; publishedActive = (await f.registry.inspect()).execution?.state === 'active';
        probe.event('ledger-active-published'); ledgerPublished.release();
        // Isolate exactly the two approved publications. Complete must not add a
        // second ledger replacement before the replica has verified the active view.
        await gateFinished.wait();
      }
    }
  });
  try {
    const coordinator = f.coordinator(null, { barrierRequest: async (...args) => {
      const ack = await controlBarrierRequest(...args);
      if (args[0].endsWith('guard-control.sock') && args[2] === 'prepare-registration') {
        await gate.handle('prepare-registration', { registrationId: ack.registrationId,
          requestHash: hash(spec), generationId: initial.entry.generationId }, async () => initial.entry);
        checkResult = probe.run(() => gate.check()).then(() => {
          probe.event('internal-verified'); gateFinished.release(); return { verified: true };
        }, error => { gateFinished.release(); return { verified: false, code: error.code }; });
        await stateOpened.wait();
      }
      return ack;
    } });
    const result = await coordinator.register();
    assert.ok(checkResult, JSON.stringify({ setup: 'no-replica-check', result, refusals: f.refusals() }));
    const check = await checkResult;
    assert.equal(check.verified, true, JSON.stringify(check));
    assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals() }));
    assert.equal(publishedActive, true);
    assert.equal(probe.snapshot().counts.ledgerOpens, 3); // One lost handle, one reopen, one owner observation.
    assert.ok(probe.snapshot().counts.stateOpens <= 16);
    const status = await f.registry.read('launch-status.json'); assert.equal(status.phase, 'registering');
    for (const flag of ['readyNotificationSent', 'controllerAdmitted', 'deploymentReady']) assert.equal(result[flag], false);
    const report = { collision: probe.snapshot(), coordinatorStatus: result.status, replicaVerified: true };
    assert.ok(!JSON.stringify(report).includes(f.workspace.token)); assert.ok(!JSON.stringify(report).includes(f.directory));
    t.diagnostic(JSON.stringify(report));
  } finally {
    stateOpened.release(); statePublished.release(); ledgerOpened.release(); ledgerPublished.release(); gateFinished.release();
    if (checkResult) await checkResult; probe.restore();
  }
});

for (const policy of [
  { controller: IR1_REGISTRATION_POLICY, guard: LIR1_REGISTRATION_POLICY },
  { controller: LIR1_REGISTRATION_POLICY, guard: IR1_REGISTRATION_POLICY }
]) test(`PR2: mixed v4/v5 ${policy.controller} controller refuses before publication`, async t => {
  const f = await fixture(t, 'unified-v2', policy); let prepares = 0;
  const result = await f.coordinator(null, { registrationPolicy: LIR1_REGISTRATION_POLICY,
    barrierRequest: async () => { prepares++; throw new Error('UNEXPECTED_PREPARE'); } }).register();
  assert.equal(result.status, 'unverified'); assert.equal(prepares, 0);
  for (const file of ['native-registration-request.json', 'bootstrap-issued.json', 'native-registration-commit.json'])
    assert.equal(await f.registry.read(file), null);
});

// Measurements are deliberately distinct from handshake acceptance: a failed
// short-window ACK is reported as such, never counted as successful registration.
for (const policy of [REGISTRATION_POLICY, IR1_REGISTRATION_POLICY, LIR1_REGISTRATION_POLICY]) {
  test(`A44 window observation: ${policy} retains the original 500ms cutoff`, async t => {
    const f = await fixture(t, 'unified-v2', policy), observations = [];
    let handshake = null, failure = null;
    try { handshake = await pause(f, 500, x => x, value => observations.push(value)); }
    catch (error) { failure = error; }
    const record = await f.registry.read('native-registration-request.json');
    assert.ok(record); assert.ok(observations.length <= 6);
    await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(record.until) - Date.now()) + 100));
    const requested = observations.filter(r => r.outcome === 'request').map(r => r.role);
    for (const role of requested) {
      let timer;
      try { await Promise.race([f.controls[role].exited, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('A44_CLOSE_TIMEOUT')), 2500);
      })]); } finally { clearTimeout(timer); }
      await assert.rejects(f.controls[role].info());
      assert.ok(['CLOCK_BUDGET', 'REGISTRATION_CHECK'].includes(f.controls[role].diagnostic()?.reason),
        JSON.stringify({ policy, role, refusal: f.controls[role].diagnostic() }));
    }
    const acks = observations.filter(r => r.outcome === 'ack').length;
    if (handshake) { assert.equal(acks, 2); assert.equal(failure, null); }
    else {
      assert.ok(failure); assert.ok(acks < 2); assert.ok(f.pauseFailure);
      // Do not turn a non-expiry failure into an accepted timeout observation.
      assert.ok(f.pauseFailure.remainingMs <= 0 || requested.some(role => f.controls[role].diagnostic()?.reason === 'CLOCK_BUDGET'));
    }
    for (const name of ['bootstrap-issued.json', 'bootstrap-complete.json', 'native-registration-commit.json', 'lease.json'])
      assert.equal(await f.registry.read(name), null);
    assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
    const report = { policy, windowMs: 500, bothAcknowledged: !!handshake, acks, observations,
      serverTiming: f.timings(), refusals: f.refusals(), registrationCompleted: false };
    assert.ok(!JSON.stringify(report).includes(f.workspace.token)); assert.ok(!JSON.stringify(report).includes(f.directory));
    t.diagnostic(JSON.stringify({ windowObservation: report }));
  });
  test(`A44 normal registration: ${policy} reports timing and retains closed admission`, async t => {
    const f = await fixture(t, 'unified-v2', policy), result = await f.coordinator().register();
    assert.equal(result.status, 'verified', JSON.stringify({ result, refusals: f.refusals() }));
    for (const role of ['controller', 'guard']) {
      const timing = f.controls[role].timing();
      assert.equal(timing?.outcome, 'response-finished'); assert.equal(timing.ended.length, 6);
    }
    for (const flag of ['readyNotificationSent', 'controllerAdmitted', 'deploymentReady']) assert.equal(result[flag], false);
    const report = { policy, registrationCompleted: true, serverTiming: f.timings(), refusals: f.refusals() };
    assert.ok(!JSON.stringify(report).includes(f.workspace.token)); assert.ok(!JSON.stringify(report).includes(f.directory));
    t.diagnostic(JSON.stringify({ normalRegistrationObservation: report }));
  });
}
