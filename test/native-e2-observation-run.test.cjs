'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path');
const { nativeProductFixture } = require('./fixtures/worker-native-product-fixture.cjs');
const { sampleClock } = require('../src/worker-activation.cjs');
const { createNativeObservationRun, reviewNativeObservation } = require('../scripts/native-e2-observation-run.cjs');
const { verifySavedReport } = require('../scripts/native-e2-observation-check.cjs');

async function fixture(t, options) {
  const f = await nativeProductFixture(t, { observationRun: true, startupAbortAdapter: true, duration: 90000 });
  const { registry, transportDirectory, readText, readdir } = f;
  const command = async (exe, args, settings) => {
    assert.ok(settings.timeout > 0 && settings.timeout <= 51000);
    assert.ok(settings.signal instanceof AbortSignal);
    if (args[1] === 'show') return f.query(exe, args, settings);
    if (args[2] === 'stop' && !await registry.read('terminal-offer-v1.json')) return f.startupStop(exe, args, settings);
    return f.command(exe, args, settings);
  };
  const run = createNativeObservationRun({ registry, transportDirectory, command, readText, readdir, ...options });
  return { f, run };
}

test('observation candidate reviews original native E2 and refuses reuse and changed evidence', { timeout: 45000 }, async t => {
  const { f, run } = await fixture(t);
  const report = await run.run();
  assert.deepEqual(reviewNativeObservation(report), { verified: true, rejected: [] },
    JSON.stringify({ code: report.code, terminal: report.terminal, observations: report.observations, actions: report.actions }));
  assert.equal(report.limitMs, 51000);
  assert.deepEqual(report.actions.map(a => a.kind + ':' + a.role),
    ['submit:worker', 'submit:controller', 'submit:guard', 'e2:controller', 'e2:worker']);
  assert.deepEqual(f.stopCalls, ['controller', 'worker']);
  assert.deepEqual(f.startupStops, []);
  await assert.rejects(run.run(), /ALREADY_USED/);
  const root = path.dirname(f.directory), reportPath = path.join(root, 'report.json');
  const binding = { candidate: 'P1-E2-OBS-01' }, business = {};
  await fs.writeFile(path.join(root, 'approval-used.json'), JSON.stringify({ status: 'attempted', binding }), { mode: 0o600 });
  await fs.writeFile(reportPath, JSON.stringify({ status: 'verified', binding, report, review: reviewNativeObservation(report),
    businessBefore: business, businessAfter: business, admitted: false, deploymentReady: false }), { mode: 0o600 });
  assert.equal((await verifySavedReport(reportPath)).status, 'verified');
  await fs.writeFile(path.join(f.directory, 'terminal-claim-v1.json'), JSON.stringify({ ...report.receipts.claim, requestHash: '0'.repeat(64) }));
  const drift = await verifySavedReport(reportPath);
  assert.equal(drift.status, 'unverified');
  assert.equal(drift.rawReceiptsMatch, false);
  for (const [expected, change] of [
    ['window', r => { r.limitMs++; }],
    ['action-time', r => { r.actions[0].at.wallMs += 51000; }],
    ['submission', r => { r.actions[0].argv[1] = '--wait'; }],
    ['stop', r => { r.actions.push({ ...r.actions.at(-1) }); }],
    ['stop', r => { r.actions.at(-1).controllerRetired = false; }],
    ['stop', r => {
      const [controller, worker] = r.actions.slice(-2);
      r.actions.splice(-2, 2, { ...worker, at: controller.at }, { ...controller, at: worker.at });
    }],
    ['observation', r => { r.observations[1].before.InvocationID = 'f'.repeat(32); }],
    ['terminal', r => { r.terminal.terminal.status = 'unknown'; }],
    ['receipts', r => { r.receipts.claim.requestHash = 'f'.repeat(64); }]
  ]) {
    const mutated = structuredClone(report);
    change(mutated);
    assert.ok(reviewNativeObservation(mutated).rejected.includes(expected), expected);
  }
});

test('observation candidate uses only the original startup lane on partial submission', { timeout: 25000 }, async t => {
  const { f, run } = await fixture(t);
  f.beforeSubmit = role => { if (role === 'controller') throw new Error('FIXTURE_SUBMIT_REFUSED'); };
  const report = await run.run();
  assert.equal(report.code, 'WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED');
  assert.deepEqual(report.actions.map(a => a.kind + ':' + a.role), ['submit:worker', 'submit:controller', 'startup-abort:worker']);
  assert.deepEqual(f.startupStops, ['worker']);
  assert.deepEqual(f.stopCalls, []);
  assert.equal(await f.registry.read('terminal-offer-v1.json'), null);
  assert.equal(reviewNativeObservation(report).verified, false);
});

test('observation candidate seals on either whole-run clock cutoff with no follow-up action', { timeout: 25000 }, async t => {
  for (const clockName of ['wallMs', 'monotonicUs']) await t.test(clockName, async t => {
    let jump = false;
    const { f, run } = await fixture(t, { clock() {
      const at = sampleClock();
      if (jump && clockName === 'wallMs') at.wallMs += 52000;
      if (jump && clockName === 'monotonicUs') at.monotonicUs = String(BigInt(at.monotonicUs) + 52000000n);
      return at;
    } });
    f.beforeSubmit = async role => {
      assert.equal(role, 'worker');
      jump = true;
      return { stdout: '', stderr: '' };
    };
    const report = await run.run();
    assert.equal(report.code, 'WORKER_NATIVE_OBSERVATION_DEADLINE');
    assert.deepEqual(report.actions.map(a => [a.kind, a.role]), [['submit', 'worker']]);
    assert.deepEqual(f.calls, ['worker']);
    assert.deepEqual(f.stopCalls, []);
    assert.deepEqual(f.startupStops, []);
    await assert.rejects(run.run(), /ALREADY_USED/);
    // Let the underlying startup reach its own refusal and finish in the fixture.
    for (let i = 0; i < 80 && !await f.registry.read('native-startup-result.json'); i++)
      await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal((await f.registry.read('native-startup-result.json'))?.status, 'unverified');
    assert.deepEqual(f.stopCalls, []);
    assert.deepEqual(f.startupStops, []);
    assert.equal(reviewNativeObservation(report).verified, false);
  });
});

test('observation candidate reports an uncertain E2 without spending later slots', { timeout: 45000 }, async t => {
  const { f, run } = await fixture(t);
  f.loseStopAck = true;
  const report = await run.run();
  assert.equal(report.terminal?.phase, 'unverified', JSON.stringify(report.actions));
  assert.equal(report.terminal.terminal.status, 'unknown');
  assert.equal(reviewNativeObservation(report).verified, false);
  assert.deepEqual(f.stopCalls, ['controller']);
  assert.deepEqual(f.startupStops, []);
  assert.ok(await f.registry.read('lease.json'));
  assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
});
