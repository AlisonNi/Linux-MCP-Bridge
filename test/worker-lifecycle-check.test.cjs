'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { PassThrough } = require('node:stream');
const { promisify } = require('node:util'), exec = promisify(require('node:child_process').execFile);
const { selectCases, runLifecycleCheck } = require('./fixtures/worker-lifecycle-check.cjs');
const { parseArgs } = require('../scripts/worker-lifecycle-check.cjs');
const { registrationResultDiagnostic } = require('../src/worker-control-diagnostics.cjs');
const { collectControlRefusal } = require('./fixtures/worker-control-diagnostics.cjs');
for (const row of selectCases()) test(`lifecycle check: ${row.path}/${row.scenario} completes its whole path or verifies the expected refusal`, async () => {
  const report = await runLifecycleCheck({ path: row.path, scenario: row.scenario });
  assert.equal(report.passed, true, JSON.stringify(report));
  assert.equal(report.summary.planned, 1); assert.equal(report.summary.cleanups, 1);
  const sample = report.results[0]; assert.equal(sample.cleanupVerified, true);
  for (const value of [report, sample]) {
    assert.equal(value.actualSystemd, false); assert.equal(value.publicMcp, false); assert.equal(value.automaticRetry, false); assert.equal(value.deploymentReady, false);
  }
  assert.ok(sample.trace.length > 5 && sample.trace.length <= 96); assert.equal(sample.traceDropped, 0);
  assert.equal(sample.trace.at(-1).kind, 'cleanup');
  if (sample.registrationVerified || sample.expectedRefusal) {
    assert.equal(sample.registrationObservation.complete, true);
    assert.ok(sample.registrationObservation.publicationObservations >= 10);
    for (const file of ['request', 'state', 'ledger', 'issued', 'proof', 'lease'])
      assert.ok(sample.trace.some(r => r.kind === 'registration-publication' && r.detail.file === file), file);
  }
  sample.trace.forEach((r, i) => { assert.equal(r.sequence, i + 1); if (i) assert.ok(r.elapsedMs >= sample.trace[i - 1].elapsedMs); });
  if (row.scenario.startsWith('registration-')) {
    assert.equal(sample.expectedRefusal, true); assert.equal(sample.registrationVerified, false);
    assert.equal(sample.startupFailure.operation, 'socket-stat'); assert.equal(sample.startupFailure.cause, 'MISSING');
    const summaryIndex = sample.trace.findIndex(r => r.kind === 'startup-result'), exitIndex = sample.trace.findIndex(r => r.kind === 'exit' && r.role === 'controller');
    assert.ok(summaryIndex >= 0 && exitIndex >= 0);
    if (row.scenario === 'registration-role-exit') assert.ok(exitIndex < summaryIndex); else assert.ok(exitIndex > summaryIndex);
    assert.ok(!sample.trace.some(r => ['simulated-notify', 'simulated-stop', 'event-receipt'].includes(r.kind)));
  } else assert.equal(sample.registrationVerified, true);
  if (row.path === 'e2') assert.equal(sample.noAdmissionVerified, true);
  const text = JSON.stringify(report);
  for (const forbidden of ['/tmp/', '/home/', 'Bearer ', 'authorizationHash', 'capability', 'processIdentity', 'generationId']) assert.ok(!text.includes(forbidden), forbidden);
});
test('lifecycle options: bounded cross-path matrix, exact selection and no arbitrary targets', async () => {
  assert.equal(selectCases().length, 10); assert.equal(selectCases({ samples: 2 }).length, 20);
  assert.deepEqual(selectCases({ path: 'e2', scenario: 'normal' }), [{ path: 'e2', scenario: 'normal', sample: 1 }]);
  assert.deepEqual(parseArgs(['--path', 'e1', '--scenario', 'normal', '--samples', '1']), { path: 'e1', scenario: 'normal', samples: 1 });
  for (const x of [{ path: '__proto__' }, { samples: 3 }, { path: 'e1', scenario: 'ready-refused' }, { scenario: 'SECRET' }]) assert.throws(() => selectCases(x));
  for (const args of [['--unit', 'SECRET'], ['--directory', 'SECRET'], ['--samples', '0'], ['--samples', '2', '--samples', '1'], ['--path', 'e2', '--scenario', 'lost-ack']]) assert.throws(() => parseArgs(args));
  const script = require.resolve('../scripts/worker-lifecycle-check.cjs');
  assert.match((await exec(process.execPath, [script, '--help'])).stdout, /Usage:/);
  await assert.rejects(exec(process.execPath, [script, '--unit', 'SECRET']), e => e.code === 2 && e.stdout === '' && !e.stderr.includes('SECRET'));
});
test('lifecycle cancellation: preaborted check launches no fixture and never counts a skipped path as success', async () => {
  const abort = new AbortController(); abort.abort(); const report = await runLifecycleCheck({ signal: abort.signal });
  assert.equal(report.aborted, true); assert.equal(report.passed, false); assert.equal(report.summary.samples, 0); assert.deepEqual(report.results, []);
});
test('lifecycle cancellation: abort during startup returns only bounded evidence after owned-child cleanup', async () => {
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 100);
  try {
    const report = await runLifecycleCheck({ path: 'e2', scenario: 'normal', signal: abort.signal });
    assert.equal(report.aborted, true); assert.equal(report.passed, false); assert.equal(report.summary.cleanups, 1); assert.equal(report.results[0].stage, 'aborted');
    assert.equal(report.results[0].terminal, null);
  } finally { clearTimeout(timer); }
});
test('registration operation: optional precise point is whitelisted, getter-read-once and backward compatible', () => {
  const value = { version: 1, status: 'unverified', registrationVerified: false, readyNotificationSent: false, controllerAdmitted: false,
    deploymentReady: false, failureStage: 'finish-controls', diagnostic: { step: 'finish-control', role: 'controller', cause: 'MISSING' } };
  assert.ok(!Object.hasOwn(registrationResultDiagnostic(value), 'operation'));
  let reads = 0; Object.defineProperty(value.diagnostic, 'operation', { configurable: true, get() { return ++reads === 1 ? 'socket-stat' : '/SECRET'; } });
  assert.equal(registrationResultDiagnostic(value).operation, 'socket-stat'); assert.equal(reads, 1);
  Object.defineProperty(value.diagnostic, 'operation', { value: '/SECRET' }); assert.ok(!JSON.stringify(registrationResultDiagnostic(value)).includes('SECRET'));
});
test('trace observer: only parsed one-shot records survive and observer failures cannot break collection', async () => {
  const stream = new PassThrough(); let observed = 0;
  const read = collectControlRefusal(stream, () => { observed++; return Promise.reject(new Error('SECRET')); });
  stream.write('untrusted SECRET\n');
  const row = { version: 1, role: 'controller', stage: 'poll', phase: 'paused', reason: 'CLOCK_BUDGET' };
  stream.write('LB_CONTROL_REFUSAL ' + JSON.stringify(row) + '\n'); stream.end('LB_CONTROL_REFUSAL ' + JSON.stringify(row) + '\n');
  await new Promise(resolve => setImmediate(resolve)); assert.equal(observed, 1); assert.deepEqual(read(), row);
});
