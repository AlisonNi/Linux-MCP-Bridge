'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pairFixture } = require('./fixtures/worker-control-pair-fixture.cjs');
const { createControlBinding } = require('../src/worker-control-binding.cjs');
test('control pair: a later role mutation closes a previously bound live controller outside its consumed barrier', async t => {
  const f = await pairFixture(t);
  const result = await createControlBinding({ registry: f.registry, driver: f.pairDriver }).bind('controller');
  assert.equal(result.status, 'verified', JSON.stringify(result));
  const lease = await f.registry.lock('mutation');
  try { await new Promise(resolve => setTimeout(resolve, 300)); await assert.rejects(f.controls.controller.info()); }
  finally { await f.registry.unlock(lease); }
  assert.equal((await f.registry.inspect()).entries.find(e => e.role === 'controller').state, 'bound');
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
});
const fs = require('node:fs/promises');
const path = require('node:path');
const { createControlPairBinding } = require('../src/worker-control-pair.cjs');
const { createInstanceManager } = require('../src/worker-instances.cjs');
for (const hierarchy of ['systemd-v1', 'unified-v2']) test(`control pair: ${hierarchy} both barriers precede every bind, all processes survive without registration or admission`, async t => {
  const f = await pairFixture(t, hierarchy);
  const checker = createControlPairBinding({ registry: f.registry, driver: f.pairDriver });
  const result = await checker.bind();
  assert.equal(result.status, 'verified', JSON.stringify(result)); assert.equal(result.controlsBoundVerified, true);
  assert.deepEqual(result.bound, { controller: true, guard: true });
  for (const flag of ['readinessVerified', 'readyNotificationSent', 'controllerAdmitted', 'deploymentReady']) assert.equal(result[flag], false);
  for (const role of ['controller', 'guard']) {
    const info = await f.controls[role].info(); assert.equal(info.bindingState, 'bound'); assert.equal(info.admissionClosed, true); assert.equal(info.readyNotificationSent, false);
  }
  const ledger = await f.registry.inspect(); assert.equal(ledger.entries.filter(e => e.state === 'bound').length, 3);
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.equal((await f.registry.read('launch-status.json')).phase, 'starting'); assert.equal(await f.registry.read('lease.json'), null);
  const manager = createInstanceManager({ registry: f.registry, driver: f.pairDriver });
  await assert.rejects(manager.acquire((await f.registry.read('launch-status.json')).generations), /STARTUP_INCOMPLETE/);
  await assert.rejects(checker.bind(), /ALREADY_USED/);
  for (const file of ['probe', 'result']) assert.equal((await fs.stat(path.join(f.directory, 'native-controls-binding-' + file + '.json'))).mode & 0o777, 0o600);
  assert.ok(!JSON.stringify(result).includes(f.workspace.token)); assert.ok(f.pairCalls.every(args => args[1] === 'show'));
});
test('control pair: bad guard phase prevents both bindings and leaves controller queryable', async t => {
  const f = await pairFixture(t); f.controls.guard.props.ActiveState = 'active'; f.controls.guard.props.SubState = 'running';
  const result = await createControlPairBinding({ registry: f.registry, driver: f.pairDriver }).bind();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'observation');
  assert.deepEqual(result.bound, { controller: false, guard: false });
  assert.equal((await f.controls.controller.info()).bindingState, 'reserved');
  assert.equal((await f.registry.inspect()).entries.filter(e => e.state === 'reserved').length, 2);
});
test('control pair: refusal of the second bind retains first bound and second unknown, without rollback or replay', async t => {
  const f = await pairFixture(t), bind = f.registry.bind.bind(f.registry); let calls = 0;
  f.registry.bind = async (...args) => { if (++calls === 2) throw new Error(f.workspace.token); return bind(...args); };
  const checker = createControlPairBinding({ registry: f.registry, driver: f.pairDriver }), result = await checker.bind();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'bind');
  assert.deepEqual(result.bound, { controller: true, guard: 'unknown' });
  assert.ok(!JSON.stringify(result).includes(f.workspace.token));
  await assert.rejects(checker.bind(), /ALREADY_USED/);
  assert.equal((await createControlPairBinding({ registry: f.registry, driver: f.pairDriver }).bind()).status, 'unverified');
  assert.equal(calls, 2);
  const ledger = await f.registry.inspect();
  assert.equal(ledger.entries.find(e => e.role === 'controller').state, 'bound');
  assert.equal(ledger.entries.find(e => e.role === 'guard').state, 'reserved');
  assert.equal(result.controllerAdmitted, false);
});
test('control pair: second late bind remains unknown even if it later finishes; both original pauses expire', async t => {
  const f = await pairFixture(t), bind = f.registry.bind.bind(f.registry); let pending;
  f.registry.bind = (...args) => {
    if (args[0] !== f.controls.guard.entry.generationId) return bind(...args);
    pending = new Promise(resolve => setTimeout(resolve, 1700)).then(() => bind(...args)); return pending;
  };
  const result = await createControlPairBinding({ registry: f.registry, driver: f.pairDriver }).bind();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'bind');
  assert.deepEqual(result.bound, { controller: true, guard: 'unknown' }); await pending;
  for (const role of ['controller', 'guard']) await assert.rejects(f.controls[role].info());
  const saved = await f.registry.read('native-controls-binding-result.json'); assert.equal(saved.bound.guard, 'unknown');
  assert.equal((await f.registry.inspect()).entries.find(e => e.role === 'guard').state, 'bound');
});
test('control pair: replacement native guard after first bind prevents combined verification without retiring either role', async t => {
  const f = await pairFixture(t), bind = f.registry.bind.bind(f.registry);
  f.registry.bind = async (...args) => {
    const result = await bind(...args);
    if (args[0] === f.controls.controller.entry.generationId) f.controls.guard.props.InvocationID = 'd'.repeat(32);
    return result;
  };
  const result = await createControlPairBinding({ registry: f.registry, driver: f.pairDriver }).bind();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'verification');
  assert.deepEqual(result.bound, { controller: true, guard: true }); assert.equal(result.controlsBoundVerified, false);
  assert.equal((await f.registry.inspect()).entries.filter(e => e.state === 'retired').length, 0);
});
test('control pair: competing coordinators claim one transaction and perform just two role bindings', async t => {
  const f = await pairFixture(t), bind = f.registry.bind.bind(f.registry); let calls = 0;
  f.registry.bind = (...args) => { calls++; return bind(...args); };
  const make = () => createControlPairBinding({ registry: f.registry, driver: f.pairDriver });
  const results = await Promise.all([make().bind(), make().bind()]);
  assert.equal(results.filter(r => r.status === 'verified').length, 1, JSON.stringify(results)); assert.equal(calls, 2);
  assert.equal((await f.controls.controller.info()).bindingState, 'bound'); assert.equal((await f.controls.guard.info()).bindingState, 'bound');
});
test('control pair: an unbound worker and fabricated native driver cannot authorize group binding', async t => {
  const f = await pairFixture(t);
  assert.throws(() => createControlPairBinding({ registry: f.registry, driver: {} }), /OPTIONS_INVALID/);
  const ledger = structuredClone(await f.registry.inspect()), worker = ledger.entries.find(e => e.role === 'worker');
  worker.state = 'reserved'; worker.observed = null; await f.registry.save(ledger);
  const result = await createControlPairBinding({ registry: f.registry, driver: f.pairDriver }).bind();
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'scope'); assert.equal(f.pairCalls.length, 0);
});
test('control pair: registering still closes both bound controls; group success never widens the phase gate', async t => {
  const f = await pairFixture(t);
  assert.equal((await createControlPairBinding({ registry: f.registry, driver: f.pairDriver }).bind()).status, 'verified');
  const status = await f.registry.read('launch-status.json'); status.phase = 'registering';
  await fs.writeFile(path.join(f.directory, 'launch-status.json'), JSON.stringify(status), { mode: 0o600 });
  for (const role of ['controller', 'guard']) await assert.rejects(f.controls[role].info());
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
});
test('control pair: an original guard exit during binding cannot produce combined readiness or a guessed rollback', async t => {
  const f = await pairFixture(t), bind = f.registry.bind.bind(f.registry); let interrupted = false;
  f.registry.bind = async (...args) => {
    if (!interrupted) { interrupted = true; process.kill(f.controls.guard.pid, 'SIGTERM'); }
    return bind(...args);
  };
  const result = await createControlPairBinding({ registry: f.registry, driver: f.pairDriver }).bind();
  assert.equal(result.status, 'unverified'); assert.equal(result.controlsBoundVerified, false);
  assert.equal(result.controllerAdmitted, false); assert.equal(result.readyNotificationSent, false);
  assert.equal((await f.registry.inspect()).entries.filter(e => e.state === 'retired').length, 0);
  assert.equal((await f.info()).runtimeInstanceId, f.context.workerRuntimeInstanceId);
});
