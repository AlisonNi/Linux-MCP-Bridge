'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { installReleaseWire } = require('./fixtures/worker-release-wire.cjs');
const { runRegistrationEventSample } = require('./fixtures/worker-registration-event-check.cjs');
const { terminalFixture } = require('./fixtures/worker-terminal-fixture.cjs');
for (const change of ['authorization', 'root']) test(`release integration: ${change} changed after two ACKs refuses before original unlock`, async t => {
  const f = await startupFixture(t), rows = installReleaseWire(f), read = f.registry.read, unlock = f.registry.unlock;
  let injected = false, releases = 0;
  f.registry.unlock = async function(lock) { if (lock.kind === 'execution') releases++; return unlock.call(this, lock); };
  f.registry.read = async function(name) {
    if (!injected && name === 'native-registration-request.json' && rows.filter(r => r.response?.paused).length === 2) {
      injected = true;
      if (change === 'authorization') {
        const file = path.join(f.directory, 'prototype.json'), config = JSON.parse(await fs.readFile(file, 'utf8'));
        config.workspaces[0].commands = false; await fs.writeFile(file, JSON.stringify(config), { mode: 0o600 });
      } else { await fs.rename(f.root, f.root + '.original'); await fs.mkdir(f.root, { mode: 0o700 }); }
    }
    return read.call(this, name);
  };
  const result = await f.startup().start();
  assert.equal(injected, true); assert.equal(result.status, 'unverified'); assert.equal(result.registrationFailure.releaseStage, 'before-unlock');
  assert.equal(releases, 0); assert.ok(await f.registry.read('lease.json'));
  assert.equal(await f.registry.read('bootstrap-complete.json'), null); assert.equal(await f.registry.read('native-registration-commit.json'), null);
  assert.equal(result.controllerAdmitted, false);
});
test('release integration E1: default startup receives once, reads original receipt and closes without execution', async () => {
  const result = await runRegistrationEventSample({ policy: 'v5' });
  assert.equal(result.passed, true, JSON.stringify({ stage: result.stage, failure: result.startupFailure, refusals: result.refusals }));
  assert.equal(result.registrationVerified, true); assert.equal(result.eventReceived, true); assert.equal(result.exactRepeatVerified, true);
  assert.equal(result.closedVerified, true); assert.equal(result.noAdmission, true); assert.equal(result.cleanupVerified, true);
});
test('release integration E2: default proof survives original stop, external guard close and query without replay', async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  const event = { eventId: crypto.randomUUID(), executionId: x.executionId, reason: 'stop' };
  const result = await x.run(x.permit, event);
  assert.equal(result.status, 'stopped', JSON.stringify(result)); assert.equal(result.admitted, false);
  let timer;
  try { await Promise.race([f.children.guard.exited, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('RELEASE_GUARD_CLOSE_TIMEOUT')), 1500); })]); }
  finally { clearTimeout(timer); }
  assert.equal((await x.observeClosed(x.permit)).verified, true);
  const calls = [...f.calls], query = await x.query(x.permit, event);
  assert.deepEqual(f.calls, calls); assert.deepEqual(calls, ['notify', 'observe-ready', 'stop-controller', 'stop-worker']);
  assert.equal(query.admitted, false); assert.equal(query.deploymentReady, false);
  assert.equal(await f.registry.read('lease.json'), null);
});
