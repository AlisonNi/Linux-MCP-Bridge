'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { promisify } = require('node:util'), execute = promisify(require('node:child_process').execFile);
const { runOwnerReview } = require('./fixtures/worker-owner-review.cjs');
test('owner lifecycle review exercises the existing model without advertising native authority', async () => {
  const r = await runOwnerReview(); assert.equal(r.passed, true, JSON.stringify(r)); assert.equal(r.cases.length, 17);
  assert.equal(r.evidence, 'existing-A8-injected-model'); assert.equal(r.virtualClocks, true);
  for (const flag of ['nativeEventTransportTested', 'nativeReadyNotificationSent', 'nativeServiceActionsPerformed',
    'controllerAdmissionAllowed', 'guardExitVerified', 'deploymentReady']) assert.equal(r[flag], false);
  assert.equal(new Set(r.cases.map(c => c.id)).size, r.cases.length);
  assert.ok(!JSON.stringify(r).includes('/home/')); assert.ok(!JSON.stringify(r).includes('bootId'));
  assert.ok(!r.blockers.includes('NATIVE_EVENT_DELIVERY_NOT_AUTHORIZED'));
  assert.ok(r.blockers.includes('NATIVE_EVENT_TRANSPORT_NOT_EXERCISED_BY_MODEL'));
  assert.deepEqual(r.nativeAcceptanceGaps, ['NOTIFY_CALLBACK_RESOLUTION_IS_NOT_NATIVE_READY_EVIDENCE', 'KEPT_CALLBACK_IS_NOT_TERMINAL_STOP_EVIDENCE']);
});
test('owner review CLI produces explicit injected evidence and bounded argument errors', async () => {
  const script = require.resolve('../scripts/worker-owner-review.cjs');
  const result = JSON.parse((await execute(process.execPath, [script], { timeout: 10000 })).stdout);
  assert.equal(result.passed, true); assert.equal(result.deploymentReady, false);
  assert.match((await execute(process.execPath, [script, '--help'])).stdout, /Usage:/);
  await assert.rejects(execute(process.execPath, [script, '--unit', 'SECRET_INPUT']), e => e.code === 2 && !e.stdout && !e.stderr.includes('SECRET_INPUT'));
});
