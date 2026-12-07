'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { fixture } = require('./fixtures/worker-readiness-fixture.cjs');
const { createNativeWorkerReadiness } = require('../src/worker-readiness.cjs');
const { createInstanceManager } = require('../src/worker-instances.cjs');
for (const hierarchy of ['systemd-v1', 'unified-v2']) test(`worker readiness: ${hierarchy} discovery preserves reserved; native/RPC/activation evidence binds without admission`, async t => {
  const f = await fixture(t, hierarchy), found = await f.driver.discoverWorker();
  assert.equal(found.bound, false); assert.equal((await f.registry.inspect()).entries[0].state, 'reserved');
  await assert.rejects(f.driver.inspect(found.observed), /SCOPE_REFUSED/);
  const checker = createNativeWorkerReadiness({ registry: f.registry, driver: f.driver });
  const result = await checker.probe();
  assert.equal(result.status, 'verified'); assert.equal(result.workerReadinessVerified, true);
  assert.equal(result.controllerAdmitted, false); assert.equal(result.deploymentReady, false);
  assert.equal((await f.registry.inspect()).entries[0].state, 'bound');
  assert.equal((await f.registry.read('launch-status.json')).phase, 'starting');
  assert.equal((await fs.stat(path.join(f.directory, 'native-worker-readiness.json'))).mode & 0o777, 0o600);
  assert.ok(!JSON.stringify(result).includes(f.workspace.token));
  await assert.rejects(checker.probe(), /ALREADY_USED/);
  const manager = createInstanceManager({ registry: f.registry, driver: f.driver });
  await assert.rejects(manager.acquire({ worker: f.entry.generationId, controller: f.entry.generationId, guard: f.entry.generationId }), /STARTUP_INCOMPLETE/);
  assert.equal(f.calls.some(a => a.includes('stop')), false);
});
test('worker readiness: default driver discovery stays disabled and fabricated drivers are refused', async t => {
  const f = await fixture(t);
  await assert.rejects(f.defaultDriver.discoverWorker(), /DISCOVERY_DISABLED/);
  assert.throws(() => createNativeWorkerReadiness({ registry: f.registry, driver: { discoverWorker() {} } }), /OPTIONS_INVALID/);
  assert.equal(f.calls.length, 0);
});
for (const property of ['MainPID', 'RuntimeMaxUSec', 'Type']) test(`worker readiness: reserved discovery refuses mismatched ${property} without binding`, async t => {
  const f = await fixture(t);
  f.props[property] = { MainPID: String(process.pid), RuntimeMaxUSec: '1s', Type: 'simple' }[property];
  const result = await createNativeWorkerReadiness({ registry: f.registry, driver: f.driver }).probe();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'discovery');
  assert.equal(result.bound, false); assert.equal((await f.registry.inspect()).entries[0].state, 'reserved');
});
test('worker readiness: private RPC must match original runtime and cannot leak token', async t => {
  const f = await fixture(t);
  const result = await createNativeWorkerReadiness({ registry: f.registry, driver: f.driver,
    rpcInfo: async () => ({ ...await f.info(), runtimeInstanceId: 'wrong-runtime' }) }).probe();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'rpc'); assert.equal(result.bound, false);
  assert.ok(!JSON.stringify(result).includes(f.workspace.token));
});
test('worker readiness: native generation replacement during RPC prevents binding', async t => {
  const f = await fixture(t);
  const result = await createNativeWorkerReadiness({ registry: f.registry, driver: f.driver,
    rpcInfo: async () => { const info = await f.info(); f.props.InvocationID = 'a'.repeat(32); return info; } }).probe();
  assert.equal(result.status, 'unverified'); assert.equal(result.bound, false);
});
test('worker readiness: invalid activation after bind preserves bound unverified state without admission or stop', async t => {
  const f = await fixture(t), bind = f.registry.bind;
  // The registry is immutable; advance the native activation timestamp after both discovery passes.
  let queries = 0;
  f.afterQuery = () => { if (++queries === 4) f.props.ActiveEnterTimestampMonotonic = '999999999999999999'; };
  assert.equal(typeof bind, 'function');
  const result = await createNativeWorkerReadiness({ registry: f.registry, driver: f.driver }).probe();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'activation'); assert.equal(result.bound, true);
  assert.equal(result.controllerAdmitted, false); assert.equal(result.deploymentReady, false);
  assert.equal((await f.registry.read('launch-status.json')).phase, 'starting');
  assert.equal(f.calls.some(a => a.includes('stop')), false);
});
test('worker readiness: final RPC failure retains bound evidence; independent retry cannot reuse claim', async t => {
  const f = await fixture(t); let calls = 0;
  const result = await createNativeWorkerReadiness({ registry: f.registry, driver: f.driver,
    rpcInfo: async () => { if (++calls === 2) throw new Error(f.workspace.token); return f.info(); } }).probe();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'final-check'); assert.equal(result.bound, true);
  assert.ok(!JSON.stringify(result).includes(f.workspace.token));
  await assert.rejects(createNativeWorkerReadiness({ registry: f.registry, driver: f.driver }).probe());
});
test('worker readiness: late RPC cannot bind or resume a failed transaction', async t => {
  const f = await fixture(t);
  const result = await createNativeWorkerReadiness({ registry: f.registry, driver: f.driver,
    rpcInfo: () => new Promise(resolve => setTimeout(async () => resolve(await f.info()), 1100)) }).probe();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'rpc'); assert.equal(result.bound, false);
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal((await f.registry.inspect()).entries[0].state, 'reserved');
  await assert.rejects(createNativeWorkerReadiness({ registry: f.registry, driver: f.driver }).probe(), /EEXIST/);
});

test('reserved discovery rejects an exec start timeout different from the original claim policy', async t => {
  const f = await fixture(t);
  f.props.TimeoutStartUSec = '1500ms';
  await assert.rejects(f.driver.discoverWorker(), /IDENTITY_UNVERIFIED/);
});
