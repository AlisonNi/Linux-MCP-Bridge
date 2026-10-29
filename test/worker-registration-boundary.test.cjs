'use strict';
// Composition checks only: no registration exception, real manager or public listener.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pairFixture } = require('./fixtures/worker-control-pair-fixture.cjs');
const { createControlPairBinding } = require('../src/worker-control-pair.cjs');
const { createInstanceManager } = require('../src/worker-instances.cjs');
const { createBootstrapScope } = require('../src/worker-bootstrap.cjs');
async function boundPair(t, { injectedObservation = false } = {}) {
  const f = await pairFixture(t);
  const result = await createControlPairBinding({ registry: f.registry, driver: f.pairDriver }).bind();
  assert.equal(result.status, 'verified', JSON.stringify(result));
  const status = await f.registry.read('launch-status.json');
  let stops = 0;
  const manager = createInstanceManager({ registry: f.registry, driver: {
    inspect: expected => injectedObservation ? { unit: expected, groupEmpty: false } :
      (expected.unit === f.entry.unit ? f.driver : f.pairDriver).inspect(expected),
    stop: async () => { stops++; throw new Error('UNEXPECTED_STOP'); }
  } });
  return { ...f, manager, generations: status.generations, launchId: status.launchId,
    stops: () => stops,
    async registering() {
      await fs.writeFile(path.join(f.directory, 'launch-status.json'), JSON.stringify({ ...status, phase: 'registering' }), { mode: 0o600 });
    }
  };
}
test('registration boundary: pair result is evidence only; starting cannot issue a bootstrap capability', async t => {
  const f = await boundPair(t);
  await assert.rejects(createBootstrapScope(f), /SCOPE_CHANGED/);
  const result = await f.registry.read('native-controls-binding-result.json');
  await assert.rejects(f.manager.acquire(f.generations, { bootstrapPermit: result }), /PERMIT_INVALID/);
  await assert.rejects(f.manager.acquire(f.generations), /STARTUP_INCOMPLETE/);
  assert.equal(await f.registry.read('bootstrap-issued.json'), null);
  assert.equal(await f.registry.read('lease.json'), null);
  for (const role of ['controller', 'guard']) assert.equal((await f.controls[role].info()).bindingState, 'bound');
  assert.equal(f.stops(), 0);
});
test('registration boundary: registering closes native controls and leaves real preparation unverified, without admission or retry', async t => {
  const f = await boundPair(t); await f.registering();
  for (const role of ['controller', 'guard']) {
    await assert.rejects(f.controls[role].info());
    // Wait for this fixture's process to exit: a closed socket alone is not process-exit evidence.
    const { processIdentity } = require('../src/worker-prototype.cjs');
    let exited = false;
    for (let i = 0; i < 100; i++) {
      try { exited = ['Z', 'X'].includes((await processIdentity(f.controls[role].pid)).state); }
      catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) exited = true; else throw e; }
      if (exited) break;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(exited, true);
  }
  const scope = await createBootstrapScope(f);
  await assert.rejects(f.manager.acquire(f.generations, { bootstrapPermit: JSON.parse(JSON.stringify(scope.permit)) }), /PERMIT_INVALID/);
  await assert.rejects(f.manager.acquire(f.generations, { bootstrapPermit: scope.permit }), /ACQUIRE_UNVERIFIED/);
  assert.equal((await f.registry.read('lease.json')).kind, 'execution');
  assert.equal((await f.registry.inspect()).execution.state, 'active');
  await assert.rejects(scope.complete({ registered: true }), /INCOMPLETE/);
  await assert.rejects(f.manager.acquire(f.generations), /STARTUP_INCOMPLETE/);
  assert.equal(await f.registry.read('bootstrap-complete.json'), null);
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.equal(f.stops(), 0); scope.revoke();
});
test('registration boundary: preparation stop refuses before native action and preserves an uncertain lease instead of claiming rollback', async t => {
  // Isolate the read-only lease contract with injected observations; this does not prove live native readiness.
  const f = await boundPair(t, { injectedObservation: true }); await f.registering();
  const scope = await createBootstrapScope(f);
  const lease = await f.manager.acquire(f.generations, { bootstrapPermit: scope.permit });
  for (const role of ['worker', 'controller', 'guard']) assert.equal((await f.manager.snapshot(lease))[role].running, true);
  await assert.rejects(f.manager.stop('controller', lease), /ACTION_UNCERTAIN/);
  assert.equal(f.stops(), 0);
  assert.equal((await f.manager.finish(lease, { verified: true })).quarantined, true);
  assert.ok(await f.registry.read('lease.json'));
  await assert.rejects(scope.complete({ registered: true }), /INCOMPLETE/);
  assert.equal(await f.registry.read('bootstrap-complete.json'), null);
  assert.equal((await f.registry.inspect()).entries.filter(e => e.state === 'bound').length, 3);
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
  scope.revoke();
});
