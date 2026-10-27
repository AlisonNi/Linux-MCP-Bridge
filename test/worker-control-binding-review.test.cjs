'use strict';
// Regression for the current fail-closed boundary, not permission to cross it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controlFixture } = require('./fixtures/worker-control-fixture.cjs');
const { createControlObservation } = require('../src/worker-control-observation.cjs');
const { inspectNativeControlStart } = require('../src/worker-native-control.cjs');
for (const role of ['controller', 'guard']) test(`binding review: existing ${role} entry closes after even its correctly observed self is bound`, async t => {
  const f = await controlFixture(t, role), observer = createControlObservation({ registry: f.registry, driver: f.controlDriver });
  const before = await observer.observe(role);
  assert.equal(before.status, 'verified'); assert.equal(before.bound, false);
  const bound = await f.registry.bind(f.controlEntry.generationId, before.observed);
  assert.equal(bound.state, 'bound');
  await assert.rejects(inspectNativeControlStart(f.registry, role), /GENERATION_CHANGED/);
  assert.equal((await observer.observe(role)).status, 'unverified');
  await assert.rejects(f.controlInfo());
  const socketPath = path.join(f.directory, role + '-control.sock'), until = Date.now() + 2000;
  let removed = false;
  while (Date.now() < until) {
    try { await fs.lstat(socketPath); } catch (e) { if (e.code !== 'ENOENT') throw e; removed = true; break; }
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.equal(removed, true);
  const ledger = await f.registry.inspect();
  assert.equal(ledger.entries.find(e => e.role === role).state, 'bound');
  assert.deepEqual(ledger.entries.find(e => e.role === role).observed, before.observed);
  assert.equal((await f.registry.read('launch-status.json')).phase, 'starting');
  assert.equal(await f.registry.read('lease.json'), null);
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.ok(f.nativeCalls.every(args => args[1] === 'show'));
});
