'use strict';
// Admission prerequisites only; no new admission path, MCP listener or manager action.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { terminalFixture } = require('./fixtures/worker-terminal-fixture.cjs');
const { createEventReadinessReview } = require('../src/worker-event-readiness.cjs');
const { readRegisteredTerminalScope } = require('../src/worker-event-scope.cjs');
const { readControlInfo } = require('../src/worker-control-observation.cjs');
const { createInstanceManager } = require('../src/worker-instances.cjs');

function unsupportedAdmission(f, role) {
  return new Promise((resolve, reject) => {
    // Only this fixture's original endpoint. Real HTTP, not client-side whitelist rejection.
    const body = JSON.stringify({ admitted: true });
    const request = http.request({ socketPath: path.join(f.directory, role + '-control.sock'), path: '/admit', method: 'POST',
      headers: { authorization: 'Bearer ' + f.workspace.token, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, response => {
      response.resume(); response.once('end', () => resolve(response.statusCode));
    });
    request.once('error', reject); request.setTimeout(1000, () => request.destroy(new Error('FIXTURE_ADMISSION_TIMEOUT'))); request.end(body);
  });
}

test('product admission prerequisites: verified v5 registration and readiness review never admit the original roles', async t => {
  const f = await startupFixture(t), result = await f.startup().start();
  assert.equal(result.status, 'verified');
  const review = await createEventReadinessReview({ registry: f.registry, driver: f.driver }).inspect();
  assert.equal(review.status, 'verified'); assert.equal(review.controllerAdmissionAllowed, false);
  assert.equal(review.readyNotificationAllowed, false); assert.equal(review.deploymentReady, false);
  const before = await fs.readFile(path.join(f.directory, 'launch-status.json'), 'utf8');
  for (const role of ['controller', 'guard']) {
    const initial = await readControlInfo(path.join(f.directory, role + '-control.sock'), f.workspace.token);
    assert.equal(initial.admissionClosed, true); assert.equal(initial.readyNotificationSent, false);
    assert.equal(await unsupportedAdmission(f, role), 404);
    assert.deepEqual(await readControlInfo(path.join(f.directory, role + '-control.sock'), f.workspace.token), initial);
  }
  const status = await f.registry.read('launch-status.json');
  await assert.rejects(createInstanceManager({ registry: f.registry, driver: f.driver }).acquire(status.generations), /STARTUP_INCOMPLETE/);
  assert.equal(await fs.readFile(path.join(f.directory, 'launch-status.json'), 'utf8'), before);
  assert.deepEqual(await fs.readdir(f.root), []); assert.equal(await f.registry.read('lease.json'), null);
});

test('product admission prerequisites: changing launch phase is not compatible with registered terminal scope', async t => {
  const f = await startupFixture(t), result = await f.startup().start(); assert.equal(result.status, 'verified');
  await readRegisteredTerminalScope(f.registry);
  const file = path.join(f.directory, 'launch-status.json'), status = await f.registry.read('launch-status.json');
  const proof = await fs.readFile(path.join(f.directory, 'bootstrap-complete.json'), 'utf8');
  await fs.writeFile(file, JSON.stringify({ ...status, phase: 'admitted' }), { mode: 0o600 }); // deliberate fault, never a proposed admission mechanism
  await assert.rejects(readRegisteredTerminalScope(f.registry), /WORKER_EVENT_READINESS_UNVERIFIED/);
  assert.equal((await createEventReadinessReview({ registry: f.registry, driver: f.driver }).inspect()).status, 'unverified');
  assert.equal(await fs.readFile(path.join(f.directory, 'bootstrap-complete.json'), 'utf8'), proof);
  assert.equal(await f.registry.read('lease.json'), null); assert.deepEqual(await fs.readdir(f.root), []);
});

test('product admission prerequisites: E2 arms in guard standby without attempting terminal READY or opening MCP', async t => {
  const f = await terminalFixture(t); f.flags.rejectReady = true;
  const original = await fs.readFile(path.join(f.directory, 'launch-status.json'), 'utf8'), x = await f.prepare();
  assert.ok(x.permit); assert.equal(x.deploymentReady, false);
  assert.equal(f.props.guard.ActiveState, 'activating'); assert.equal(f.props.guard.SubState, 'start');
  assert.deepEqual(f.calls, []); assert.equal(await fs.readFile(path.join(f.directory, 'launch-status.json'), 'utf8'), original);
  assert.equal((await readRegisteredTerminalScope(f.registry)).status.phase, 'registering');
  assert.equal(await f.registry.read('terminal-claim-v1.json'), null);
  assert.equal(await f.registry.read('terminal-result-v1.json'), null); assert.equal(await f.registry.read('lease.json'), null);
  assert.deepEqual(await fs.readdir(f.root), []);
});

test('product admission prerequisites: rewriting the pinned phase after E2 arm invalidates execution before notify or stop', async t => {
  const f = await terminalFixture(t), x = await f.prepare(), status = await f.registry.read('launch-status.json');
  await fs.writeFile(path.join(f.directory, 'launch-status.json'), JSON.stringify({ ...status, phase: 'admitted' }), { mode: 0o600 });
  const result = await x.run(x.permit, { eventId: crypto.randomUUID(), executionId: x.executionId, reason: 'stop' });
  assert.equal(result.status, 'not-started'); assert.equal(result.admitted, false); assert.equal(result.notifyAttempted, false);
  assert.deepEqual(f.calls, []); assert.equal(await f.registry.read('terminal-claim-v1.json'), null);
  assert.equal(await f.registry.read('lease.json'), null); assert.deepEqual(await fs.readdir(f.root), []);
});
