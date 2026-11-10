'use strict';
// Adoption evidence only: original Node roles and Unix RPC, injected manager.
// Nothing here selects a product backend or executes a native manager command.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { installReleaseWire } = require('./fixtures/worker-release-wire.cjs');
const { RELEASE_COORDINATION, REGISTRATION_POLICY, IR1_REGISTRATION_POLICY } = require('../src/worker-registration-policy.cjs');

for (const hierarchy of ['unified-v2', 'systemd-v1']) {
  for (const selection of ['omitted', 'undefined', 'false', 'true']) {
    test(`adoption contract ${hierarchy}/${selection}: exact selection, original deadline and no admission`, async t => {
      const f = await startupFixture(t, hierarchy), rows = installReleaseWire(f);
      const config = await fs.readFile(path.join(f.directory, 'prototype.json'), 'utf8');
      const options = selection === 'omitted' ? {} : { registrationReleaseCoordination: selection === 'undefined' ? undefined : selection === 'true' };
      const coordinated = selection !== 'false';
      const startup = f.startup(options), result = await startup.start();
      assert.equal(result.status, 'verified', JSON.stringify({ result, trace: f.trace }));
      assert.equal(result.startupRegisteredVerified, true);
      assert.equal(result.deadline, f.context.deadline);
      assert.equal(await fs.readFile(path.join(f.directory, 'prototype.json'), 'utf8'), config);
      assert.deepEqual(f.calls, ['worker', 'controller', 'guard']);
      for (const role of ['controller', 'guard']) {
        const request = await f.registry.read(`native-${role}-request.json`);
        assert.equal(request.version, 5);
        if (coordinated) assert.equal(request.releaseCoordination, RELEASE_COORDINATION);
        else assert.equal(Object.hasOwn(request, 'releaseCoordination'), false);
      }
      assert.equal(rows.length, coordinated ? 4 : 0);
      assert.equal(await f.registry.read('lease.json'), null);
      assert.equal((await f.registry.read('native-registration-request.json')).version, 3);
      assert.equal(result.readyNotificationSent, false);
      assert.equal(result.controllerAdmitted, false);
      assert.equal(result.deploymentReady, false);
      await assert.rejects(startup.start(), /WORKER_NATIVE_STARTUP_ALREADY_USED/);
      assert.equal(rows.length, coordinated ? 4 : 0);
      assert.deepEqual(f.calls, ['worker', 'controller', 'guard']);
    });
  }
}

for (const [version, registrationPolicy] of [[3, REGISTRATION_POLICY], [4, IR1_REGISTRATION_POLICY]]) {
  for (const selection of ['omitted', 'false']) {
    test(`adoption compatibility v${version}/${selection}: old policy never opts into release RPC`, async t => {
      const f = await startupFixture(t), rows = installReleaseWire(f);
      assert.throws(() => f.startup({ registrationPolicy, registrationReleaseCoordination: true }), /OPTIONS_INVALID/);
      assert.deepEqual(f.calls, []); assert.equal(await f.registry.read('launch-owner.json'), null);
      const options = { registrationPolicy, ...(selection === 'false' ? { registrationReleaseCoordination: false } : {}) };
      const result = await f.startup(options).start();
      assert.equal(result.status, 'verified', JSON.stringify({ result, trace: f.trace }));
      for (const role of ['controller', 'guard']) {
        const request = await f.registry.read(`native-${role}-request.json`);
        assert.equal(request.version, version);
        assert.equal(Object.hasOwn(request, 'releaseCoordination'), false);
      }
      assert.equal(rows.length, 0); assert.equal(await f.registry.read('lease.json'), null);
      assert.equal(result.readyNotificationSent, false); assert.equal(result.controllerAdmitted, false);
      assert.equal(result.deploymentReady, false); assert.equal(result.deadline, f.context.deadline);
    });
  }
}

test('adoption rollback: disabling on the same failed instance cannot retry, erase its lease or produce proof', async t => {
  const f = await startupFixture(t), rows = installReleaseWire(f, {
    drop: row => row.role === 'guard' && row.action === 'prepare-registration-release'
  });
  const result = await f.startup().start();
  assert.equal(result.status, 'unverified');
  assert.ok(result.registrationFailure?.releaseStage, JSON.stringify(result));
  const names = ['lease.json', 'native-registration-request.json', 'native-startup-result.json'];
  const before = await Promise.all(names.map(name => fs.readFile(path.join(f.directory, name), 'utf8')));
  const calls = [...f.calls], requests = rows.length;
  // A fresh factory does not make this uncertain registry a fresh instance.
  const fallback = await f.startup({ registrationReleaseCoordination: false }).start();
  assert.equal(fallback.status, 'unverified');
  assert.equal(fallback.failureStage, 'preflight');
  assert.deepEqual(f.calls, calls); assert.equal(rows.length, requests);
  assert.deepEqual(await Promise.all(names.map(name => fs.readFile(path.join(f.directory, name), 'utf8'))), before);
  assert.equal(await f.registry.read('bootstrap-complete.json'), null);
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
  assert.equal(fallback.controllerAdmitted, false); assert.equal(fallback.deploymentReady, false);
});
