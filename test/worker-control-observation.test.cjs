'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controlFixture } = require('./fixtures/worker-control-fixture.cjs');
const { createControlObservation } = require('../src/worker-control-observation.cjs');
for (const role of ['controller', 'guard']) for (const hierarchy of ['systemd-v1', 'unified-v2']) {
  test(`control observation: ${role}/${hierarchy} matches real private identity and native phase without binding`, async t => {
    const f = await controlFixture(t, role, hierarchy), checker = createControlObservation({ registry: f.registry, driver: f.controlDriver });
    const result = await checker.observe(role);
    assert.equal(result.status, 'verified'); assert.equal(result.identityVerified, true); assert.equal(result.phaseVerified, true);
    assert.equal(result.phase, role === 'guard' ? 'standby' : 'running'); assert.equal(result.observed.processIdentity.pid, f.controlPid);
    for (const flag of ['bound', 'readinessVerified', 'readyNotificationSent', 'controllerAdmitted', 'deploymentReady']) assert.equal(result[flag], false);
    assert.equal((await f.registry.inspect()).entries.find(e => e.role === role).state, 'reserved');
    assert.equal((await f.registry.read('launch-status.json')).phase, 'starting'); assert.equal(await f.registry.read('lease.json'), null);
    await assert.rejects(f.controlDriver.inspect(result.observed), /SCOPE_REFUSED/);
    assert.equal((await checker.observe(role)).status, 'verified');
    assert.ok(!JSON.stringify(result).includes(f.workspace.token)); assert.ok(f.nativeCalls.every(args => args[1] === 'show'));
  });
}
test('control observation: default discovery disabled, invalid role and forged driver do not query native manager', async t => {
  const f = await controlFixture(t, 'controller');
  await assert.rejects(f.controlDefaultDriver.discoverControl('controller'), /DISCOVERY_DISABLED/);
  await assert.rejects(f.controlDriver.discoverControl('worker'), /ROLE_INVALID/);
  assert.throws(() => createControlObservation({ registry: f.registry, driver: {} }), /OPTIONS_INVALID/);
  assert.equal(f.nativeCalls.length, 0);
});
for (const property of ['MainPID', 'RuntimeMaxUSec', 'TimeoutStartUSec']) test(`control observation: original controller refuses changed ${property}`, async t => {
  const f = await controlFixture(t, 'controller');
  f.controlProps[property] = property === 'MainPID' ? String(process.pid) : '1s';
  const result = await createControlObservation({ registry: f.registry, driver: f.controlDriver }).observe('controller');
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'discovery'); assert.equal(result.bound, false);
});
test('control observation: guard already running or with premature ActiveEnter cannot pass standby', async t => {
  const f = await controlFixture(t, 'guard'), checker = createControlObservation({ registry: f.registry, driver: f.controlDriver });
  f.controlProps.ActiveState = 'active'; f.controlProps.SubState = 'running';
  assert.equal((await checker.observe('guard')).status, 'unverified');
  f.controlProps.ActiveState = 'activating'; f.controlProps.SubState = 'start'; f.controlProps.ActiveEnterTimestampMonotonic = f.controlProps.InactiveExitTimestampMonotonic;
  assert.equal((await checker.observe('guard')).status, 'unverified');
});
test('control observation: RPC cannot claim another role or a sent READY; failures do not expose credentials', async t => {
  const f = await controlFixture(t, 'guard');
  for (const changes of [{ role: 'controller' }, { readyNotificationSent: true }, { admissionClosed: false }, { workerRuntimeInstanceId: 'wrong' }]) {
    const result = await createControlObservation({ registry: f.registry, driver: f.controlDriver,
      rpcInfo: async () => ({ ...await f.controlInfo(), ...changes }) }).observe('guard');
    assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'rpc'); assert.ok(!JSON.stringify(result).includes(f.workspace.token));
  }
});
test('control observation: native replacement during private query cannot reuse the first matched generation', async t => {
  const f = await controlFixture(t, 'controller');
  const result = await createControlObservation({ registry: f.registry, driver: f.controlDriver,
    rpcInfo: async () => { const value = await f.controlInfo(); f.controlProps.InvocationID = 'f'.repeat(32); return value; } }).observe('controller');
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'final-check'); assert.equal(result.bound, false);
});
test('control observation: unknown outcome refuses before native queries', async t => {
  const f = await controlFixture(t, 'guard');
  const file = path.join(f.directory, 'native-guard-outcome.json'), value = await f.registry.read('native-guard-outcome.json');
  value.status = 'unverified'; await fs.writeFile(file, JSON.stringify(value), { mode: 0o600 });
  const result = await createControlObservation({ registry: f.registry, driver: f.controlDriver }).observe('guard');
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'scope'); assert.equal(f.nativeCalls.length, 0);
});
test('control observation: late RPC has no binding or continuation; simultaneous observation refuses', async t => {
  const f = await controlFixture(t, 'controller');
  const info = await f.controlInfo();
  const checker = createControlObservation({ registry: f.registry, driver: f.controlDriver,
    rpcInfo: () => new Promise(resolve => setTimeout(() => resolve(info), 1100)) });
  const pending = checker.observe('controller');
  await assert.rejects(checker.observe('controller'), /BUSY/);
  const result = await pending; assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'rpc');
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(f.nativeCalls.length, 2); assert.equal((await f.registry.inspect()).entries.find(e => e.role === 'controller').state, 'reserved');
});
test('control observation: revoked launch status during native reads cannot yield a successful old snapshot', async t => {
  const f = await controlFixture(t, 'controller');
  f.afterControlQuery = async () => {
    const status = await f.registry.read('launch-status.json'); status.phase = 'admitted';
    await fs.writeFile(path.join(f.directory, 'launch-status.json'), JSON.stringify(status), { mode: 0o600 });
  };
  const result = await createControlObservation({ registry: f.registry, driver: f.controlDriver }).observe('controller');
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'discovery'); assert.equal(result.controllerAdmitted, false);
});
test('control observation: insecure socket refuses before sending bearer credentials', async t => {
  const f = await controlFixture(t, 'guard'); let calls = 0;
  await fs.chmod(path.join(f.directory, 'guard-control.sock'), 0o666);
  const result = await createControlObservation({ registry: f.registry, driver: f.controlDriver,
    rpcInfo: async () => { calls++; return f.controlInfo(); } }).observe('guard');
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'rpc'); assert.equal(calls, 0);
});
test('control observation: native clock rollback poisons later observations instead of reanchoring', async t => {
  const f = await controlFixture(t, 'controller'), { sampleClock } = require('../src/worker-activation.cjs');
  let now = sampleClock();
  const driver = f.makeControlDriver(() => now);
  await driver.discoverControl('controller');
  now = { wallMs: now.wallMs - 1, monotonicUs: now.monotonicUs };
  await assert.rejects(driver.discoverControl('controller'), /CLOCK_CHANGED/);
  now = sampleClock();
  await assert.rejects(driver.discoverControl('controller'), /CLOCK_CHANGED/);
});
