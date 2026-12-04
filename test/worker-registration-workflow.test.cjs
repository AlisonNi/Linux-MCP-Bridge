'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path');
const { promisify } = require('node:util'), exec = promisify(require('node:child_process').execFile);
const { runInterleavingMatrix } = require('./fixtures/worker-registration-interleaving.cjs');
const { runRegistrationEventSample } = require('./fixtures/worker-registration-event-check.cjs');
const { registrationResultDiagnostic } = require('../src/worker-control-diagnostics.cjs');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { LIR1_REGISTRATION_POLICY } = require('../src/worker-registration-policy.cjs');
const { parseArgs } = require('../scripts/registration-event-check.cjs');
test('registration workflow: real-stat/rename interleavings reproduce the old identity window without changing policies', async () => {
  const report = await runInterleavingMatrix(); assert.equal(report.passed, true, JSON.stringify(report)); assert.equal(report.cases.length, 60);
  for (const row of report.cases) {
    assert.equal(row.cleanupVerified, true); assert.equal(row.replacementScheduled, true); assert.equal(row.publicationCompleted, true);
    if (!row.accepted) assert.equal(row.refusal.reason, row.expectedReason); assert.ok(row.opens <= 2);
    assert.equal(row.accepted, row.expectedAcceptance);
    if (['identical', 'transition'].includes(row.change) && !row.accepted) {
      const detail = row.kind === 'state' ? row.refusal.stateFile : row.refusal.ledgerObservation;
      assert.equal(detail.point, row.point); assert.equal(detail.check, 'IDENTITY'); assert.equal(row.opens, 1);
    }
    if (row.accepted) assert.equal(row.opens, 2);
  }
  assert.ok(!JSON.stringify(report).includes('/tmp/')); assert.ok(!JSON.stringify(report).includes('authorizationHash'));
});
function failed() { return { version: 1, status: 'unverified', registrationVerified: false, readyNotificationSent: false,
  controllerAdmitted: false, deploymentReady: false, failureStage: 'registration', prepared: { controller: true, guard: true }, finished: { controller: false, guard: 'unknown' },
  diagnostic: { step: 'bootstrap-prepare', role: null, reason: 'VERIFICATION_OR_OPERATION_REJECTED', cause: 'LEASE_HELD', operationCause: 'OTHER', elapsedMs: 100 } }; }
test('startup diagnostics: whitelist summary carries useful failure state without raw paths, tokens, errors or mutable aliases', () => {
  const source = failed(), r = registrationResultDiagnostic(source); assert.equal(r.cause, 'LEASE_HELD'); assert.equal(r.step, 'bootstrap-prepare');
  source.prepared.guard = false; assert.equal(r.prepared.guard, true); assert.equal(Object.isFrozen(r.prepared), true);
  const hostile = failed(); hostile.diagnostic = { step: '/secret', role: 'SECRET', reason: 'SECRET', cause: 'SECRET', operationCause: 'SECRET', elapsedMs: 999999 };
  hostile.prepared.guard = 'SECRET'; hostile.stack = '/SECRET/path'; hostile.token = 'SECRET';
  hostile.diagnostic.publicationStage = 'after-publish';
  hostile.diagnostic.publicationCheck = '/SECRET/path';
  const safe = registrationResultDiagnostic(hostile); assert.ok(!JSON.stringify(safe).includes('SECRET')); assert.ok(!JSON.stringify(safe).includes('/secret'));
  assert.equal(safe.publicationStage, 'after-publish');
  assert.equal(Object.hasOwn(safe, 'publicationCheck'), false);
  assert.equal(safe.step, 'unknown'); assert.equal(safe.elapsedMs, null); assert.equal(safe.prepared.guard, 'unknown');
  for (const value of [null, {}, { ...failed(), status: 'verified' }, { ...failed(), controllerAdmitted: true }]) assert.equal(registrationResultDiagnostic(value), null);
  assert.equal(registrationResultDiagnostic({ get version() { throw new Error('SECRET'); } }), null);
});
test('native startup: coordinator failure reaches caller and durable result without replay, leakage or admission', async t => {
  const f = await startupFixture(t), lock = f.registry.lock; let count = 0;
  f.registry.lock = async function(kind, association) {
    if (kind === 'execution' && association) { count++; throw Object.assign(new Error(f.workspace.token), { code: 'WORKER_V2_LEASE_HELD' }); }
    return lock.call(this, kind, association);
  };
  const result = await f.startup({ registrationPolicy: LIR1_REGISTRATION_POLICY }).start();
  assert.equal(result.status, 'unverified', JSON.stringify(result)); assert.equal(result.failureStage, 'registration'); assert.equal(count, 1);
  const original = await f.registry.read('native-registration-result.json');
  assert.deepEqual(result.registrationFailure, registrationResultDiagnostic(original));
  assert.equal(result.registrationFailure.cause, 'LEASE_HELD'); assert.equal(result.registrationFailure.step, 'bootstrap-prepare');
  assert.deepEqual(await f.registry.read('native-startup-result.json'), result);
  assert.equal(await f.registry.read('lease.json'), null); assert.equal(await f.registry.read('native-registration-commit.json'), null);
  assert.equal(result.readyNotificationSent, false); assert.equal(result.controllerAdmitted, false); assert.equal(result.deploymentReady, false);
  assert.ok(!JSON.stringify(result).includes(f.workspace.token)); assert.ok(!JSON.stringify(result).includes(f.directory));
  assert.deepEqual(f.calls, ['worker', 'controller', 'guard']);
});
for (const policy of ['v3', 'v4', 'v5']) test(`registration workflow integration: ${policy} registers, receives once, queries and closes without admission`, async () => {
  const r = await runRegistrationEventSample({ policy }); assert.equal(r.passed, true, JSON.stringify(r));
  assert.equal(r.closedVerified, true); assert.equal(r.receiptPreserved, true); assert.equal(r.cleanupVerified, true); assert.equal(r.noAdmission, true);
  assert.equal(r.publications.filter(x => x.kind === 'state').length, 2);
  assert.equal(r.publications.filter(x => x.kind === 'ledger').length, 8);
  assert.ok(r.ledgerWrites.every(x => x.changed && x.completed));
  assert.deepEqual(r.ledgerWrites.slice(-2).map(x => x.execution), ['active', 'complete']);
  assert.equal(r.actualSystemd, false); assert.equal(r.publicMcp, false); assert.equal(r.automaticRetry, false);
});
test('registration workflow: abort during setup preserves abort status and verifies owned process cleanup', async () => {
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 100);
  try { const r = await runRegistrationEventSample({ signal: abort.signal }); assert.equal(r.stage, 'aborted'); assert.equal(r.passed, false); assert.equal(r.cleanupVerified, true); }
  finally { clearTimeout(timer); }
});
test('registration workflow CLI: bounded options reject duplicates/targets before loading fixtures and never echo secrets', async () => {
  assert.deepEqual(parseArgs([]), {}); assert.deepEqual(parseArgs(['--policy', 'v4', '--samples', '2']), { policy: 'v4', samples: 2 });
  for (const args of [['--samples', '0'], ['--samples', '3'], ['--samples'], ['--policy', '__proto__'], ['--policy', 'v3', '--policy', 'v4'], ['--unit', 'SECRET']]) assert.throws(() => parseArgs(args));
  const script = require.resolve('../scripts/registration-event-check.cjs'); assert.match((await exec(process.execPath, [script, '--help'])).stdout, /Usage:/);
  await assert.rejects(exec(process.execPath, [script, '--unit', 'SECRET']), e => e.code === 2 && e.stdout === '' && !e.stderr.includes('SECRET'));
});
test('startup diagnostics: each untrusted diagnostic field is read once before whitelist output', () => {
  const value = failed(), d = value.diagnostic; let stepReads = 0, phaseReads = 0;
  Object.defineProperty(d, 'step', { get() { return ++stepReads === 1 ? 'bootstrap-prepare' : 'SECRET_PATH'; } });
  Object.defineProperty(value.prepared, 'guard', { get() { return ++phaseReads === 1 ? true : 'SECRET_TOKEN'; } });
  const result = registrationResultDiagnostic(value);
  assert.ok(!JSON.stringify(result).includes('SECRET')); assert.equal(stepReads, 1); assert.equal(phaseReads, 1);
  assert.equal(result.step, 'bootstrap-prepare'); assert.equal(result.prepared.guard, true);
});
