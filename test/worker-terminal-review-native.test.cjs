'use strict';
// Independent read-only review of the explicit native composition's records.
// No executor, RPC, lease, permit or manager action is involved.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { inspectTerminalExecution } = require('../src/worker-terminal-review.cjs');
const { recordsFixture, hash } = require('./fixtures/worker-terminal-review-records.cjs');
const MANIFEST = 'native-product-v1.json';
async function quote(f, name, change) {
  const current = JSON.parse(await fs.readFile(path.join(f.directory, name), 'utf8'));
  await f.write(name, { ...current, ...change });
}
async function nativeFixture(t) {
  const f = await recordsFixture(t);
  const manifest = { version: 1, mode: 'native-product-v1', contextHash: hash(f.data['launch-owner.json'].context),
    launchHash: hash(f.data['launch-owner.json']), generations: { worker: crypto.randomUUID(), controller: crypto.randomUUID(), guard: crypto.randomUUID() },
    capabilityHash: 'd'.repeat(64), transportDirectory: f.directory, cleanupMs: 60000, guardStartupSlackMs: 5000, observationMs: 70000 };
  await f.write(MANIFEST, manifest);
  // The anchor must include the manifest digest exactly as captured by the owner.
  const anchor = { ...f.anchor, immutableHashes: { ...f.anchor.immutableHashes, [MANIFEST]: hash(manifest) } };
  return { ...f, manifest, anchor };
}
async function nativeClosed(f) {
  await f.closed();
  for (const name of ['terminal-result-v1.json', 'terminal-finish-v1.json', 'terminal-closed-v1.json']) {
    await quote(f, name, { evidence: 'native-adapter-local-unaccepted' });
  }
}
const inspect = f => inspectTerminalExecution({ directory: f.directory, anchor: f.anchor, event: f.event });
test('native review: a complete native record chain is observed without granting authority', async t => {
  const f = await nativeFixture(t); await nativeClosed(f);
  const r = await inspect(f);
  assert.equal(r.status, 'observed', JSON.stringify(r)); assert.equal(r.phase, 'closed-recorded');
  assert.equal(r.nativeEvidence, true); assert.equal(r.recordedCompletion, true);
  assert.equal(r.actionsAllowed, false); assert.equal(r.permitReconstructed, false);
  assert.equal(r.executionVerified, false); assert.equal(r.deploymentReady, false);
  assert.equal(r.requestCorrelation, 'event-hash-checked');
});
for (const mutation of ['changed-manifest', 'removed-manifest', 'forged-lab-evidence', 'mixed-evidence']) test(
  `native review: ${mutation} is refused`, async t => {
    const f = await nativeFixture(t); await nativeClosed(f);
    if (mutation === 'changed-manifest') await f.write(MANIFEST, { ...f.manifest, cleanupMs: 60001 });
    else if (mutation === 'removed-manifest') { await fs.unlink(path.join(f.directory, MANIFEST)); delete f.data[MANIFEST]; }
    else if (mutation === 'forged-lab-evidence') {
      for (const name of ['terminal-result-v1.json', 'terminal-finish-v1.json', 'terminal-closed-v1.json']) await quote(f, name, { evidence: 'local-injected-only' });
    } else await quote(f, 'terminal-closed-v1.json', { evidence: 'local-injected-only' });
    const r = await inspect(f); assert.equal(r.status, 'unverified', JSON.stringify(r));
    assert.equal(r.recordedCompletion, false); assert.ok(['ANCHOR_MISMATCH', 'EVIDENCE_MISMATCH', 'RESULT_CHAIN_INVALID'].includes(r.code));
    assert.equal(r.nativeEvidence, false); assert.equal(r.actionsAllowed, false);
  });
test('native review: a manifest added after an ordinary anchor is refused', async t => {
  const f = await recordsFixture(t); await f.closed();
  await f.write(MANIFEST, { version: 1, mode: 'native-product-v1', cleanupMs: 60000, guardStartupSlackMs: 5000, observationMs: 70000 });
  const r = await inspect(f); assert.equal(r.status, 'unverified'); assert.equal(r.code, 'ANCHOR_MISMATCH');
});
test('native review: a failed native attempt exposes its fixed failure code as evidence only', async t => {
  const f = await nativeFixture(t);
  await f.write('terminal-result-v1.json', { ...f.common, status: 'not-started', notifyAttempted: false, readyObserved: false,
    controllerExitVerified: false, workerExitVerified: false, guardExitVerified: false, actionMayHaveCompleted: false,
    evidence: 'native-adapter-local-unaccepted', failureStage: 'armed', nativeFailureCode: 'WORKER_TERMINAL_TIMEOUT' });
  const r = await inspect(f);
  assert.equal(r.status, 'observed', JSON.stringify(r)); assert.equal(r.phase, 'not-started');
  assert.equal(r.nativeEvidence, true); assert.equal(r.nativeFailureCode, 'WORKER_TERMINAL_TIMEOUT');
  assert.equal(r.recordedCompletion, false); assert.equal(r.actionsAllowed, false);
});
test('native review: an invalid native failure code is rejected by the strict record schema', async t => {
  const f = await nativeFixture(t);
  await f.write('terminal-result-v1.json', { ...f.common, status: 'not-started', notifyAttempted: false, readyObserved: false,
    controllerExitVerified: false, workerExitVerified: false, guardExitVerified: false, actionMayHaveCompleted: false,
    evidence: 'native-adapter-local-unaccepted', failureStage: 'armed', nativeFailureCode: 'SECRET_COMMAND' });
  const r = await inspect(f); assert.equal(r.status, 'unverified'); assert.equal(r.code, 'RECORD_SCHEMA_INVALID');
});
