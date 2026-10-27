'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controlFixture } = require('./fixtures/worker-control-fixture.cjs');
const { createControlBinding } = require('../src/worker-control-binding.cjs');
const { createControlObservation } = require('../src/worker-control-observation.cjs');
const { BINDING_POLICY, controlBindingHash } = require('../src/worker-native-control.cjs');
const { createInstanceManager } = require('../src/worker-instances.cjs');
const setup = (t, role, hierarchy = 'unified-v2') => controlFixture(t, role, hierarchy, BINDING_POLICY);
for (const role of ['controller', 'guard']) for (const hierarchy of ['systemd-v1', 'unified-v2']) test(`BR1: ${role}/${hierarchy} binds original self and remains authenticated read-only without admission`, async t => {
  const f = await setup(t, role, hierarchy), checker = createControlBinding({ registry: f.registry, driver: f.controlDriver });
  const result = await checker.bind(role); assert.equal(result.status, 'verified', JSON.stringify(result)); assert.equal(result.identityBoundVerified, true);
  assert.equal(result.bound, true); assert.equal(result.phase, role === 'guard' ? 'standby' : 'running');
  for (const flag of ['readinessVerified', 'readyNotificationSent', 'controllerAdmitted', 'deploymentReady']) assert.equal(result[flag], false);
  const info = await f.controlInfo(), ledger = await f.registry.inspect(), entry = ledger.entries.find(e => e.role === role);
  assert.equal(info.bindingState, 'bound'); assert.equal(info.bindingIdentityHash, controlBindingHash(entry.observed));
  assert.equal(info.admissionClosed, true); assert.equal(info.readyNotificationSent, false);
  assert.equal((await f.registry.read('launch-status.json')).phase, 'starting'); assert.equal(await f.registry.read('lease.json'), null);
  await assert.rejects(checker.bind(role), /ALREADY_USED/);
  assert.equal((await createControlBinding({ registry: f.registry, driver: f.controlDriver }).bind(role)).status, 'unverified');
  const manager = createInstanceManager({ registry: f.registry, driver: f.controlDriver });
  await assert.rejects(manager.acquire({ controller: entry.generationId, worker: f.entry.generationId, guard: entry.generationId }), /STARTUP_INCOMPLETE/);
  for (const file of ['probe', 'result']) assert.equal((await fs.stat(path.join(f.directory, 'native-' + role + '-binding-' + file + '.json'))).mode & 0o777, 0o600);
  assert.ok(!JSON.stringify(result).includes(f.workspace.token)); assert.ok(f.nativeCalls.every(args => args[1] === 'show'));
});
test('BR1: default v1 cannot enter new binding transaction', async t => {
  const f = await controlFixture(t, 'controller');
  const result = await createControlBinding({ registry: f.registry, driver: f.controlDriver }).bind('controller');
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'scope'); assert.equal(result.bound, false);
  assert.equal(f.nativeCalls.length, 0); assert.equal(await f.registry.read('native-controller-binding-probe.json'), null);
});
async function mutateEntry(f, change) {
  const ledger = structuredClone(await f.registry.inspect()), entry = ledger.entries.find(e => e.role === f.role);
  change(entry, ledger); await f.registry.save(ledger);
}
for (const field of ['pid', 'startTime', 'invocationId', 'controlGroup', 'state-reserved', 'state-retired']) test(`BR1: pinned guard refuses replacement ${field} and never adopts it`, async t => {
  const f = await setup(t, 'guard');
  const result = await createControlBinding({ registry: f.registry, driver: f.controlDriver }).bind('guard');
  assert.equal(result.status, 'verified', JSON.stringify(result));
  await mutateEntry(f, e => {
    if (field === 'pid') e.observed.processIdentity.pid = process.pid;
    if (field === 'startTime') e.observed.processIdentity.startTime = '1';
    if (field === 'invocationId') e.observed.invocationId = 'a'.repeat(32);
    if (field === 'controlGroup') e.observed.controlGroup = e.observed.controlGroup.replace('/app.slice/', '/other.slice/');
    if (field === 'state-reserved') { e.state = 'reserved'; e.observed = null; }
    if (field === 'state-retired') e.state = 'retired';
  });
  await assert.rejects(f.controlInfo());
  const until = Date.now() + 2000;
  while (Date.now() < until) {
    try { await fs.lstat(path.join(f.directory, 'guard-control.sock')); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.fail('PINNED_ENDPOINT_REMAINED_OPEN');
});
test('BR1: final private RPC failure keeps bound/unverified without leaking diagnostics or repeating bind', async t => {
  const f = await setup(t, 'controller'); let calls = 0;
  const checker = createControlBinding({ registry: f.registry, driver: f.controlDriver, rpcInfo: async () => {
    if (++calls === 2) throw new Error(f.workspace.token); return f.controlInfo();
  } });
  const result = await checker.bind('controller');
  assert.equal(result.status, 'unverified'); assert.equal(result.bound, true); assert.equal(result.failureStage, 'post-bind');
  assert.equal(result.controllerAdmitted, false); assert.ok(!JSON.stringify(result).includes(f.workspace.token));
  assert.equal((await f.controlInfo()).bindingState, 'bound');
  await assert.rejects(checker.bind('controller'), /ALREADY_USED/);
});
test('BR1: guard must still be in standby after bind; premature running never becomes readiness', async t => {
  const f = await setup(t, 'guard'); let calls = 0;
  const result = await createControlBinding({ registry: f.registry, driver: f.controlDriver, rpcInfo: async () => {
    const info = await f.controlInfo();
    if (++calls === 2) { f.controlProps.ActiveState = 'active'; f.controlProps.SubState = 'running'; f.controlProps.ActiveEnterTimestampMonotonic = f.controlProps.InactiveExitTimestampMonotonic; }
    return info;
  } }).bind('guard');
  assert.equal(result.status, 'unverified'); assert.equal(result.bound, true); assert.equal(result.identityBoundVerified, false);
});
test('BR1: late bind acknowledgement preserves unknown even when original binding later completes', async t => {
  const f = await setup(t, 'controller'), original = f.registry.bind.bind(f.registry); let calls = 0, pending;
  f.registry.bind = (...args) => { calls++; pending = new Promise(resolve => setTimeout(resolve, 1700)).then(() => original(...args)); return pending; };
  const result = await createControlBinding({ registry: f.registry, driver: f.controlDriver }).bind('controller');
  assert.equal(result.status, 'unverified'); assert.equal(result.bound, 'unknown'); assert.equal(result.failureStage, 'bind');
  await pending;
  assert.equal((await f.registry.inspect()).entries.find(e => e.role === 'controller').state, 'bound');
  assert.equal((await f.registry.read('native-controller-binding-result.json')).bound, 'unknown');
  assert.equal(calls, 1); await assert.rejects(f.controlInfo());
});
test('BR1: late pre-bind RPC leaves reserved and exclusive claim prevents a fresh retry', async t => {
  const f = await setup(t, 'guard'), info = await f.controlInfo();
  const result = await createControlBinding({ registry: f.registry, driver: f.controlDriver,
    rpcInfo: () => new Promise(resolve => setTimeout(() => resolve(info), 1100)) }).bind('guard');
  assert.equal(result.status, 'unverified'); assert.equal(result.bound, false);
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal((await f.registry.inspect()).entries.find(e => e.role === 'guard').state, 'reserved');
  assert.equal((await createControlBinding({ registry: f.registry, driver: f.controlDriver }).bind('guard')).status, 'unverified');
});
for (const change of ['authorization', 'owner', 'root', 'phase', 'lease']) test(`BR1: bound controller closes on changed ${change}`, async t => {
  const f = await setup(t, 'controller');
  const result = await createControlBinding({ registry: f.registry, driver: f.controlDriver }).bind('controller');
  assert.equal(result.status, 'verified', JSON.stringify(result));
  if (change === 'authorization') {
    const config = await f.registry.read('prototype.json'); config.workspaces[0].write = false;
    await fs.writeFile(path.join(f.directory, 'prototype.json'), JSON.stringify(config), { mode: 0o600 });
  }
  if (change === 'owner') {
    const owner = await f.registry.read('launch-owner.json'); owner.owner.startTime = '1';
    await fs.writeFile(path.join(f.directory, 'launch-owner.json'), JSON.stringify(owner), { mode: 0o600 });
  }
  if (change === 'root') { await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 }); }
  if (change === 'phase') {
    const status = await f.registry.read('launch-status.json'); status.phase = 'registering';
    await fs.writeFile(path.join(f.directory, 'launch-status.json'), JSON.stringify(status), { mode: 0o600 });
  }
  if (change === 'lease') await fs.writeFile(path.join(f.directory, 'lease.json'), '{}', { mode: 0o600 });
  await assert.rejects(f.controlInfo());
});
test('BR1: malformed policy is refused without dispatch and private v2 cannot be silently downgraded', async t => {
  const f = await setup(t, 'guard'), { createNativeControlSubmitter } = require('../src/worker-native-control.cjs');
  assert.throws(() => createNativeControlSubmitter({ registry: f.registry, role: 'guard', bindingPolicy: 'anything', command() {} }), /OPTIONS_INVALID/);
  const request = await f.registry.read('native-guard-request.json'); request.bindingPolicy = 'anything';
  await fs.writeFile(path.join(f.directory, 'native-guard-request.json'), JSON.stringify(request), { mode: 0o600 });
  const result = await createControlBinding({ registry: f.registry, driver: f.controlDriver }).bind('guard');
  assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'scope'); assert.equal(result.bound, 'unknown');
});
test('BR1: without a prepared barrier, an original-owner mutation lease still closes the private endpoint', async t => {
  const f = await setup(t, 'controller');
  assert.equal((await f.controlInfo()).bindingState, 'reserved');
  const lease = await f.registry.lock('mutation');
  try {
    await new Promise(resolve => setTimeout(resolve, 300));
    await assert.rejects(f.controlInfo());
  } finally { await f.registry.unlock(lease); }
  await assert.rejects(f.controlInfo());
  assert.equal((await f.registry.inspect()).entries.find(e => e.role === 'controller').state, 'reserved');
});
const { controlBarrierRequest } = require('../src/worker-control-observation.cjs');
async function prepareBarrier(f) {
  const observation = await createControlObservation({ registry: f.registry, driver: f.controlDriver }).observe(f.role);
  assert.equal(observation.status, 'verified');
  const socket = path.join(f.directory, f.role + '-control.sock');
  const prepared = await controlBarrierRequest(socket, f.workspace.token, 'prepare-binding',
    { requestHash: observation.requestHash, generationId: observation.generationId, expected: observation.observed });
  return { ...prepared, expected: observation.observed, socket };
}
test('BR1-B: acknowledged pause tolerates partial and own mutation lock while refusing info, then restores only bound readonly', async t => {
  const f = await setup(t, 'controller'), p = await prepareBarrier(f);
  const file = path.join(f.directory, 'lease.json');
  await fs.writeFile(file, '', { mode: 0o600 }); await new Promise(resolve => setTimeout(resolve, 120));
  await assert.rejects(f.controlInfo()); await fs.unlink(file);
  const lease = await f.registry.lock('mutation');
  try { await new Promise(resolve => setTimeout(resolve, 120)); await assert.rejects(f.controlInfo()); }
  finally { await f.registry.unlock(lease); }
  await f.registry.bind(f.controlEntry.generationId, p.expected);
  const resumed = await controlBarrierRequest(p.socket, f.workspace.token, 'finish-binding', { nonce: p.nonce });
  assert.equal(resumed.resumed, true); assert.equal((await f.controlInfo()).bindingState, 'bound');
});
test('BR1-B: pause expires absolutely and late finish cannot revive the endpoint', async t => {
  const f = await setup(t, 'guard'), p = await prepareBarrier(f);
  await new Promise(resolve => setTimeout(resolve, 1650));
  await assert.rejects(f.controlInfo());
  await assert.rejects(controlBarrierRequest(p.socket, f.workspace.token, 'finish-binding', { nonce: p.nonce }));
  assert.equal((await f.registry.inspect()).entries.find(e => e.role === 'guard').state, 'reserved');
});
for (const fault of ['wrong-nonce', 'held-lock', 'execution-lock', 'repeat-prepare', 'revoked', 'partial-lock', 'null-lock', 'foreign-lock', 'identity-replaced']) test(`BR1-B: ${fault} cannot resume private queries`, async t => {
  const f = await setup(t, 'controller'), p = await prepareBarrier(f); let lease;
  if (fault === 'held-lock') lease = await f.registry.lock('mutation');
  if (fault === 'execution-lock') await fs.writeFile(path.join(f.directory, 'lease.json'), JSON.stringify({ version: 2, kind: 'execution' }), { mode: 0o600 });
  if (fault === 'partial-lock') await fs.writeFile(path.join(f.directory, 'lease.json'), '', { mode: 0o600 });
  if (fault === 'null-lock') await fs.writeFile(path.join(f.directory, 'lease.json'), 'null', { mode: 0o600 });
  if (fault === 'foreign-lock') await fs.writeFile(path.join(f.directory, 'lease.json'), JSON.stringify({ version: 2, kind: 'mutation', owner: { pid: 1 } }), { mode: 0o600 });
  if (fault === 'identity-replaced') {
    await f.registry.bind(f.controlEntry.generationId, p.expected);
    await mutateEntry(f, e => { e.observed.invocationId = 'b'.repeat(32); });
  }
  if (fault === 'revoked') {
    const config = await f.registry.read('prototype.json'); config.workspaces[0].commands = false;
    await fs.writeFile(path.join(f.directory, 'prototype.json'), JSON.stringify(config), { mode: 0o600 });
  }
  try {
    if (fault === 'repeat-prepare') await assert.rejects(controlBarrierRequest(p.socket, f.workspace.token, 'prepare-binding',
      { requestHash: 'anything', generationId: f.controlEntry.generationId, expected: p.expected }));
    else await assert.rejects(controlBarrierRequest(p.socket, f.workspace.token, 'finish-binding', { nonce: fault === 'wrong-nonce' ? 'wrong' : p.nonce }));
    await assert.rejects(f.controlInfo());
  } finally { if (lease) await f.registry.unlock(lease); }
});
test('BR1-B: v1 does not expose private binding barrier routes', async t => {
  const f = await controlFixture(t, 'controller');
  await assert.rejects(controlBarrierRequest(path.join(f.directory, 'controller-control.sock'), f.workspace.token, 'prepare-binding', {}));
  assert.equal((await f.controlInfo()).admissionClosed, true);
});
test('BR1-B: wrong credentials cannot prepare a pause or change ordinary private queries', async t => {
  const f = await setup(t, 'controller'), socket = path.join(f.directory, 'controller-control.sock');
  await assert.rejects(controlBarrierRequest(socket, 'f'.repeat(64), 'prepare-binding', {}));
  assert.equal((await f.controlInfo()).bindingState, 'reserved');
});
test('BR1-B: parsed execution lock cannot forge the internal partial-write marker', async t => {
  const f = await setup(t, 'controller'), p = await prepareBarrier(f);
  await fs.writeFile(path.join(f.directory, 'lease.json'), JSON.stringify({ unparsedBindingLease: true, version: 2, kind: 'execution' }), { mode: 0o600 });
  const until = Date.now() + 800; let removed = false;
  while (Date.now() < until) {
    try { await fs.lstat(p.socket); } catch (e) { if (e.code !== 'ENOENT') throw e; removed = true; break; }
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.equal(removed, true, 'execution lease must close before the 1500ms pause expiry');
});
