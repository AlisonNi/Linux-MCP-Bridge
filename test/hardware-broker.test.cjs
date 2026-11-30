'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { HardwareFixtureBroker } = require('../src/hardware-broker.cjs');

const pixels = Buffer.from([255, 0, 0, 0, 255, 0]);
const sha256 = createHash('sha256').update(pixels).digest('hex');
const args = { grantId: 'owner-grant', deviceId: 'cam', scenarioId: 'rgb', idempotencyKey: 'attempt' };

function policy() {
  const expiresAt = Date.now() + 60000;
  return {
    devices: [{ id: 'cam', identity: 'fixture-video-1', lockGroup: 'isp-1' },
      { id: 'peer', identity: 'fixture-video-2', lockGroup: 'isp-1' }],
    scenarios: [{ id: 'rgb', capture: { width: 2, height: 1, pixelFormat: 'RGB3', frameCount: 2,
      expectedFrameSha256: sha256 } }],
    grants: [
      { id: 'owner-grant', workspaceId: 'owner', deviceId: 'cam', scenarioId: 'rgb', expiresAt },
      { id: 'peer-grant', workspaceId: 'owner', deviceId: 'peer', scenarioId: 'rgb', expiresAt },
      { id: 'other-grant', workspaceId: 'other', deviceId: 'peer', scenarioId: 'rgb', expiresAt }
    ]
  };
}

function fixture(t, setup = {}, limits, config = policy()) {
  const trace = [];
  const adapter = { async open(device, signal) {
    trace.push(['open', device.id]);
    await setup.waitForOpen?.(signal);
    let sequence = 17;
    return {
      identity: setup.identity ?? device.identity,
      async negotiate(format) { trace.push(['negotiate', device.id]); return { ...format, stride: setup.stride ?? 6 }; },
      async readFrame(signal) {
        trace.push(['read', device.id]);
        await setup.waitForFrame?.(signal);
        return { sequence: setup.sequence ?? sequence++, bytes: setup.pixels ?? pixels };
      },
      async close() { trace.push(['close', device.id]); return setup.release ? setup.release() : true; }
    };
  } };
  const broker = new HardwareFixtureBroker(config, adapter, limits);
  t.after(() => broker.close());
  return { broker, trace };
}

const peer = { ...args, grantId: 'peer-grant', deviceId: 'peer', idempotencyKey: 'peer' };

test('simulation rejects ungranted workspace, arbitrary device path and undeclared input before open', t => {
  const { broker, trace } = fixture(t);
  assert.throws(() => broker.submit('other', args), { code: 'PERMISSION_DENIED' });
  assert.throws(() => broker.submit('owner', { ...args, deviceId: '/dev/video0' }), { code: 'INVALID_ARGUMENT' });
  assert.throws(() => broker.submit('owner', { ...args, command: 'capture' }), { code: 'INVALID_ARGUMENT' });
  assert.throws(() => broker.submit('owner', { ...args, scenarioId: 'other' }), { code: 'PERMISSION_DENIED' });
  assert.throws(() => broker.submit(undefined, { ...args, grantId: 'missing' }), { code: 'PERMISSION_DENIED' });
  assert.deepEqual(trace, []);
});

test('locks the shared pipeline, deduplicates submissions and returns frame digests after release', async t => {
  const next = Promise.withResolvers();
  const { broker, trace } = fixture(t, { waitForFrame: () => next.promise });
  const start = broker.submit('owner', args);
  assert.equal(broker.submit('owner', args).jobId, start.jobId);
  assert.throws(() => broker.submit('owner', { ...peer, idempotencyKey: args.idempotencyKey }), { code: 'HARDWARE_REQUEST_CONFLICT' });
  assert.throws(() => broker.submit('owner', peer), { code: 'DEVICE_BUSY' });
  assert.throws(() => broker.status('other', start.jobId), { code: 'JOB_NOT_FOUND' });
  assert.throws(() => broker.cancel('other', start.jobId), { code: 'JOB_NOT_FOUND' });
  next.resolve();
  const result = await broker.result('owner', start.jobId);
  assert.equal(result.execution, 'fixture');
  assert.equal(result.state, 'passed');
  assert.equal(result.cleanupVerified, true);
  assert.deepEqual(result.capture.frames, [17, 18].map(sequence => ({ sequence, bytes: 6, sha256 })));
  assert.deepEqual(trace.map(event => event[0]), ['open', 'negotiate', 'read', 'read', 'close']);
  result.capture.frames.length = 0;
  assert.equal(broker.status('owner', start.jobId).capture.frames.length, 2);
  assert.equal((await broker.result('owner', broker.submit('owner', peer).jobId)).state, 'passed');
});

test('device change, format mismatch, malformed sequence and wrong pixels fail with verified cleanup', async t => {
  for (const [setup, reason] of [[{ identity: 'replacement' }, 'DEVICE_CHANGED'],
    [{ stride: 8 }, 'FORMAT_MISMATCH'], [{ sequence: 17 }, 'FRAME_INVALID'],
    [{ pixels: Buffer.alloc(6) }, 'FRAME_MISMATCH']]) {
    const { broker, trace } = fixture(t, setup);
    const result = await broker.result('owner', broker.submit('owner', args).jobId);
    assert.equal(result.state, 'failed');
    assert.equal(result.reason, reason);
    assert.equal(result.cleanupVerified, true);
    assert.equal(result.capture, undefined);
    assert.equal(trace.at(-1)[0], 'close');
    if (reason === 'DEVICE_CHANGED') assert.equal(trace.some(([op]) => op === 'read'), false);
  }
});

const abortible = signal => new Promise((_, reject) => {
  if (signal.aborted) reject(signal.reason);
  else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
});

test('cancels and revokes without releasing another job or publishing partial evidence', async t => {
  const { broker } = fixture(t, { waitForFrame: abortible });
  const first = broker.submit('owner', args);
  assert.equal(broker.cancel('owner', first.jobId).state, 'stopping');
  assert.throws(() => broker.submit('owner', peer), { code: 'DEVICE_BUSY' });
  const result = await broker.result('owner', first.jobId);
  assert.equal(result.reason, 'CANCELLED');
  assert.equal(result.cleanupVerified, true);
  const job = broker.submit('owner', peer);
  const [revoked] = await broker.revoke('peer-grant');
  assert.equal(revoked.jobId, job.jobId);
  assert.equal(revoked.reason, 'GRANT_REVOKED');
  assert.equal(revoked.capture, undefined);
  assert.throws(() => broker.status('owner', job.jobId), { code: 'JOB_NOT_FOUND' });
  assert.throws(() => broker.submit('owner', peer), { code: 'PERMISSION_DENIED' });
});

test('timeout is bounded and releases the group only after explicit confirmation', async t => {
  const { broker } = fixture(t, { waitForFrame: abortible }, { timeoutMs: 40 });
  const job = broker.submit('owner', args);
  const result = await broker.result('owner', job.jobId);
  assert.equal(result.reason, 'TIMEOUT');
  assert.equal(result.cleanupVerified, true);
  assert.equal((await broker.result('owner', broker.submit('owner', peer).jobId)).reason, 'TIMEOUT');
});

test('unconfirmed cleanup quarantines sibling nodes even after a delayed close', async t => {
  const release = Promise.withResolvers();
  const { broker } = fixture(t, { release: () => release.promise }, { cleanupMs: 20 });
  const job = broker.submit('owner', args);
  broker.cancel('owner', job.jobId);
  const result = await broker.result('owner', job.jobId);
  assert.equal(result.state, 'unknown');
  assert.equal(result.reason, 'CLEANUP_UNVERIFIED');
  assert.equal(result.interruption, 'CANCELLED');
  assert.equal(result.capture, undefined);
  assert.throws(() => broker.submit('owner', peer), { code: 'DEVICE_QUARANTINED' });
  release.resolve(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.throws(() => broker.submit('owner', peer), { code: 'DEVICE_QUARANTINED' });
});

test('policy is copied and validates conflicting locks and grants', t => {
  const config = policy();
  const { broker } = fixture(t, {}, { maxJobs: 1 }, config);
  config.grants[0].workspaceId = 'other';
  assert.throws(() => broker.submit('other', args), { code: 'PERMISSION_DENIED' });
  broker.submit('owner', args);
  assert.throws(() => broker.submit('owner', peer), { code: 'HARDWARE_CAPACITY' });
  config.devices[1].identity = config.devices[0].identity;
  config.devices[1].lockGroup = 'wrong';
  assert.throws(() => new HardwareFixtureBroker(config, { open() {} }), { code: 'BROKER_POLICY_INVALID' });
  config.devices[1].lockGroup = 'isp-1';
  config.grants[0].deviceId = 'missing';
  assert.throws(() => new HardwareFixtureBroker(config, { open() {} }), { code: 'BROKER_POLICY_INVALID' });
});

test('expiry interrupts an in-flight fixture and broker close refuses new work', async t => {
  const config = policy();
  config.grants[0].expiresAt = Date.now() + 40;
  const { broker } = fixture(t, { waitForFrame: abortible }, {}, config);
  const job = broker.submit('owner', args);
  assert.equal(job.deadline, config.grants[0].expiresAt);
  await assert.rejects(broker.result('owner', job.jobId), { code: 'JOB_NOT_FOUND' });
  assert.throws(() => broker.submit('owner', args), { code: 'PERMISSION_DENIED' });
  assert.ok(broker.submit('owner', peer).jobId);
  await broker.close();
  assert.throws(() => broker.submit('owner', peer), { code: 'BROKER_CLOSED' });
});
