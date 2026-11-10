'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { createEventReadinessReview } = require('../src/worker-event-readiness.cjs');
const { REGISTRATION_POLICY } = require('../src/worker-registration-policy.cjs');
const { createInstanceManager } = require('../src/worker-instances.cjs');
async function fixture(t, hierarchy = 'unified-v2', options = {}) {
  const f = await startupFixture(t, hierarchy);
  const startup = await f.startup(options).start();
  if (startup.status !== 'verified') await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(startup.status, 'verified', JSON.stringify({ startup,
    refusals: Object.fromEntries(Object.entries(f.children).map(([r, c]) => [r, c.diagnostic()])) }));
  return Object.assign(f, { review: () => createEventReadinessReview({ registry: f.registry, driver: f.driver }) });
}
async function state(f) {
  const out = {};
  async function walk(dir) {
    for (const e of await fs.readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, e.name);
      if (e.isDirectory()) await walk(file);
      else if (e.isFile() && file !== path.join(f.directory, 'worker-audit.jsonl')) out[path.relative(f.directory, file)] = crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex');
    }
  }
  await walk(f.directory); return out;
}
async function atomic(f, file, value) {
  const target = path.join(f.directory, file); await fs.writeFile(target + '.test', JSON.stringify(value), { mode: 0o600 }); await fs.rename(target + '.test', target);
}
for (const hierarchy of ['systemd-v1', 'unified-v2']) test(`event review explicit v3: ${hierarchy} registered live snapshot remains denied for events, leases, READY and admission`, async t => {
  const f = await fixture(t, hierarchy, { registrationPolicy: REGISTRATION_POLICY }), before = await state(f), review = f.review();
  const result = await review.inspect(); assert.equal(result.status, 'verified', JSON.stringify(result));
  assert.equal(result.registeredSnapshotVerified, true); assert.equal(result.snapshotOnly, true); assert.equal(result.phase, 'registering');
  for (const flag of ['eventChannelImplemented', 'eventExecutionAllowed', 'readyNotificationAllowed', 'controllerAdmissionAllowed', 'normalLeaseBeforeAdmissionAllowed', 'deploymentReady']) assert.equal(result[flag], false);
  assert.deepEqual(await state(f), before); // Existing worker info-request audit is intentionally retained.
  assert.ok(!JSON.stringify(result).includes(f.workspace.token)); assert.equal(f.calls.length, 3);
  const status = await f.registry.read('launch-status.json');
  await assert.rejects(createInstanceManager({ registry: f.registry, driver: f.driver }).acquire(status.generations), /STARTUP_INCOMPLETE/);
  assert.equal(await f.registry.read('lease.json'), null); assert.equal((await review.inspect()).status, 'verified');
});
test('event review: missing registration and forged drivers never become executable readiness', async t => {
  const f = await startupFixture(t);
  assert.throws(() => createEventReadinessReview({ registry: f.registry, driver: {} }), /OPTIONS_INVALID/);
  assert.equal((await createEventReadinessReview({ registry: f.registry, driver: f.driver }).inspect()).status, 'unverified');
  assert.equal(f.calls.length, 0); assert.equal(await f.registry.read('launch-owner.json'), null);
});
for (const changed of ['owner', 'proof', 'lease', 'stop', 'event', 'root', 'authorization']) test(`event review: ${changed} change refuses without consuming, clearing or stopping anything`, async t => {
  const f = await fixture(t);
  if (changed === 'owner') { const v = await f.registry.read('launch-owner.json'); v.owner.startTime = '1'; await atomic(f, 'launch-owner.json', v); }
  else if (changed === 'proof') { const v = await f.registry.read('bootstrap-complete.json'); v.registrationHash = 'f'.repeat(64); await atomic(f, 'bootstrap-complete.json', v); }
  else if (changed === 'lease') await f.registry.lock('execution');
  else if (changed === 'stop' || changed === 'event') {
    const status = await f.registry.read('launch-status.json');
    const dir = 'lifecycle-v2-' + status.generations.controller;
    await atomic(f, dir + (changed === 'stop' ? '/stop.json' : '/guard-event.json'), { reason: 'panic', syntheticPending: true });
  } else if (changed === 'root') { await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 }); }
  else {
    const v = await f.registry.read('prototype.json'); v.workspaces[0].write = false; await atomic(f, 'prototype.json', v);
  }
  if (['root', 'authorization'].includes(changed)) {
    // The existing worker independently notices revocation and writes its terminal
    // receipt. Settle that authorized background transition before comparing the
    // review's own durable effects; do not hide or exclude the stop receipt.
    let timer;
    try { await Promise.race([f.children.worker.exited, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('REVOKED_WORKER_EXIT_TIMEOUT')), 3000); })]); }
    finally { clearTimeout(timer); }
  }
  const before = await state(f), result = await f.review().inspect();
  assert.equal(result.status, 'unverified'); assert.equal(result.eventExecutionAllowed, false); assert.deepEqual(await state(f), before);
  assert.deepEqual(f.calls, ['worker', 'controller', 'guard']);
});
test('event review: native identity replacement during inspection invalidates the registered snapshot', async t => {
  const f = await fixture(t); f.beforeQuery = role => { if (role === 'guard') f.props.guard.InvocationID = 'd'.repeat(32); };
  const result = await f.review().inspect(); assert.equal(result.status, 'unverified'); assert.equal(result.failureStage, 'native-and-rpc');
  assert.equal(await f.registry.read('lease.json'), null); assert.equal(f.calls.length, 3);
});
test('event review: concurrent inspections refuse busy and leave a later fresh readonly inspection usable', async t => {
  const f = await fixture(t), review = f.review(); let release, entered;
  const wait = new Promise(r => { entered = r; }), done = new Promise(r => { release = r; }); let first = true;
  f.beforeQuery = async () => { if (first) { first = false; entered(); await done; } };
  const pending = review.inspect(); await wait;
  await assert.rejects(review.inspect(), /BUSY/); release(); assert.equal((await pending).status, 'verified');
  assert.equal((await review.inspect()).status, 'verified');
});

for (const hierarchy of ['systemd-v1', 'unified-v2']) test(`PR2 event review: ${hierarchy} registered live snapshot remains denied for events, leases, READY and admission`, async t => {
  const f = await fixture(t, hierarchy, { registrationPolicy: require('../src/worker-registration-policy.cjs').LIR1_REGISTRATION_POLICY }), before = await state(f), review = f.review();
  const result = await review.inspect(); assert.equal(result.status, 'verified', JSON.stringify(result));
  assert.equal(result.registeredSnapshotVerified, true); assert.equal(result.snapshotOnly, true); assert.equal(result.phase, 'registering');
  for (const flag of ['eventChannelImplemented', 'eventExecutionAllowed', 'readyNotificationAllowed', 'controllerAdmissionAllowed', 'normalLeaseBeforeAdmissionAllowed', 'deploymentReady']) assert.equal(result[flag], false);
  assert.deepEqual(await state(f), before); // Existing worker info-request audit is intentionally retained.
  assert.ok(!JSON.stringify(result).includes(f.workspace.token)); assert.equal(f.calls.length, 3);
  const status = await f.registry.read('launch-status.json');
  await assert.rejects(createInstanceManager({ registry: f.registry, driver: f.driver }).acquire(status.generations), /STARTUP_INCOMPLETE/);
  assert.equal(await f.registry.read('lease.json'), null); assert.equal((await review.inspect()).status, 'verified');
});
