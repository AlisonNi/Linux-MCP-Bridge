'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { randomBytes, randomUUID } = require('node:crypto');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { openCommandSubmissions } = require('../src/worker-command-submissions.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { MARKER, WorkerClient, startPrototype } = require('../src/worker-prototype.cjs');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');

const scope = () => ({ runtimeInstanceId: randomUUID(), generationId: randomUUID(), authorizationHash: 'a'.repeat(64) });
const request = runtimeInstanceId => ({ runtimeInstanceId, submissionId: randomUUID(), command: 'printf x >> count', cwd: '.', timeoutSeconds: 5 });
const correlation = ({ submissionId, runtimeInstanceId }) => ({ submissionId, runtimeInstanceId });

test('submission journal preserves exclusive scope and freezes on corrupt, missing or unsynced records', async t => {
  const base = await mkTempDir('.lb-ns-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const state = scope();
  const { runtimeInstanceId } = state;
  const journal = openCommandSubmissions(base, state);
  const req = request(runtimeInstanceId);
  const { jobId } = journal.reserve(runtimeInstanceId, req.submissionId, req);
  const file = path.join(base, 'command-submissions', req.submissionId + '.json');
  assert.equal((await fs.stat(file)).mode & 0o777, 0o600);
  const { requestHash, ...persisted } = journal.read(runtimeInstanceId, req.submissionId);
  assert.match(requestHash, /^[0-9a-f]{64}$/);
  assert.deepEqual(persisted, { version: 1, submissionId: req.submissionId, jobId, ...state });
  assert.ok(!(await fs.readFile(file, 'utf8')).includes(req.command));
  assert.deepEqual(journal.reserve(runtimeInstanceId, req.submissionId, { ...req, waitMs: 100 }), { fresh: false, jobId });
  assert.throws(() => journal.reserve(runtimeInstanceId, req.submissionId, { ...req, timeoutSeconds: 6 }), /INVALID_ARGUMENT/);
  assert.throws(() => journal.read(randomUUID(), req.submissionId), /WORKER_IDENTITY_MISMATCH/);
  assert.throws(() => openCommandSubmissions(base, state), { code: 'EEXIST' });
  await fs.writeFile(file, '{}');
  assert.throws(() => journal.read(runtimeInstanceId, req.submissionId), /WORKER_SUBMISSION_UNVERIFIED/);
  await fs.unlink(file);
  assert.throws(() => journal.reserve(runtimeInstanceId, req.submissionId, req), /WORKER_SUBMISSION_UNVERIFIED/);

  const failed = request(runtimeInstanceId);
  const sync = t.mock.method(fsSync, 'fsyncSync', () => { throw new Error('injected sync failure'); });
  assert.throws(() => journal.reserve(runtimeInstanceId, failed.submissionId, failed), /WORKER_SUBMISSION_UNVERIFIED/);
  sync.mock.restore();
  assert.throws(() => journal.reserve(runtimeInstanceId, failed.submissionId, failed), /WORKER_SUBMISSION_UNVERIFIED/);
  assert.ok((await fs.readdir(path.dirname(file))).includes(failed.submissionId + '.pending'));

  const published = request(runtimeInstanceId), fsync = fsSync.fsyncSync;
  let calls = 0;
  const directorySync = t.mock.method(fsSync, 'fsyncSync', fd => {
    if (++calls === 2) throw new Error('injected directory sync failure');
    fsync(fd);
  });
  assert.throws(() => journal.reserve(runtimeInstanceId, published.submissionId, published), /WORKER_SUBMISSION_UNVERIFIED/);
  directorySync.mock.restore();
  assert.ok(fsSync.existsSync(path.join(path.dirname(file), published.submissionId + '.json')));
  assert.throws(() => journal.read(runtimeInstanceId, published.submissionId), /WORKER_SUBMISSION_UNVERIFIED/);
});

test('Native Worker fixed entry submits once across concurrent callers, lost reply and fresh connections', { timeout: 30000 }, async t => {
  const f = await startupFixture(t);
  const started = await f.startup().start();
  assert.equal(started.status, 'verified', started.reason);
  const socket = path.join(f.directory, 'worker.sock');
  const client = () => new WorkerClient(socket, f.workspace.token);
  const fastClient = new WorkerClient(socket, f.workspace.token, { requestTimeoutMs: 400 });
  const original = request(f.context.workerRuntimeInstanceId);
  const delayed = { ...original, command: original.command + '; sleep 0.8', waitMs: 2500 };
  const first = fastClient.call('submit-command', delayed);
  let firstError;
  first.catch(error => { firstError = error; });
  const persisted = path.join(f.directory, 'command-submissions', original.submissionId + '.json');
  for (let i = 0; i < 300 && !fsSync.existsSync(persisted); i++) await delay(10);
  assert.ok(fsSync.existsSync(persisted), firstError?.message);
  const second = client().call('submit-command', { ...delayed, waitMs: 0 }).catch(error => {
    assert.equal(error.code, 'JOB_INTERRUPTED');
    return { jobId: error.details.jobId };
  });
  await assert.rejects(first, error => error.code === 'WORKER_TIMEOUT_UNCERTAIN' && error.actionMayHaveCompleted &&
    error.details.submissionId === original.submissionId);
  const { jobId } = await second;
  assert.ok(jobId);
  const current = await client().call('command-submission', correlation(original));
  assert.equal(current.jobId, jobId);
  const done = await client().call('output', { jobId, waitMs: 2500, logOffset: 0 });
  assert.equal(done.success, true);
  assert.equal(await fs.readFile(path.join(f.root, 'count'), 'utf8'), 'x');
  await assert.rejects(client().call('submit-command', original), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(client().call('command-submission', { ...correlation(original), runtimeInstanceId: randomUUID() }), { code: 'WORKER_IDENTITY_MISMATCH' });
  await assert.rejects(client().call('submit-command', { ...original, runtimeInstanceId: randomUUID() }), { code: 'WORKER_IDENTITY_MISMATCH' });
  const otherClient = new WorkerClient(socket, randomBytes(32).toString('hex'));
  await assert.rejects(otherClient.call('command-submission', correlation(original)), { code: 'NOT_FOUND' });
  const accepted = await client().call('submit-command', { ...original, submissionId: randomUUID(), waitMs: 1500 });
  assert.notEqual(accepted.jobId, jobId);
  assert.equal(await fs.readFile(path.join(f.root, 'count'), 'utf8'), 'xx');
});

async function commandService(t, native, checkExecution) {
  const base = await mkTempDir('.lb-ns-');
  let worker;
  t.after(async () => {
    try { await worker?.stop(); }
    finally { await fs.rm(base, { recursive: true, force: true }); }
  });
  const root = path.join(base, 'w'), state = path.join(base, 'r');
  await fs.mkdir(root, { mode: 0o700 });
  await fs.mkdir(state, { mode: 0o700 });
  const configPath = path.join(state, 'prototype.json');
  const token = randomBytes(32).toString('hex');
  await fs.writeFile(configPath, JSON.stringify({ version: 2, prototype: { mode: MARKER, deadline: new Date(Date.now() + 20000).toISOString() },
    workspaces: [{ root, token, id: 'command-test', name: 'Command test', enabled: true, commands: true, write: true, shell: false }] }), { mode: 0o600 });
  const submissionScope = scope();
  worker = await startPrototype(configPath, { runtimeInstanceId: submissionScope.runtimeInstanceId,
    submissionScope: native ? submissionScope : undefined, checkExecution });
  return { worker, root, state, client: new WorkerClient(worker.socketPath, token) };
}

test('private submit and lookup actions require Native mode', async t => {
  const { worker, client, root } = await commandService(t, false);
  const req = request(worker.runtimeInstanceId);
  await assert.rejects(client.call('submit-command', req), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(client.call('command-submission', correlation(req)), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(fs.stat(path.join(root, 'count')), { code: 'ENOENT' });
});

test('reservation followed by final authorization refusal cannot be dispatched later', async t => {
  let authorized = true;
  const { worker, client, root } = await commandService(t, true, () => authorized);
  const open = worker.jobs.archive.open.bind(worker.jobs.archive);
  const mock = t.mock.method(worker.jobs.archive, 'open', (...args) => {
    const session = open(...args);
    authorized = false;
    return session;
  });
  const req = request(worker.runtimeInstanceId);
  await assert.rejects(client.call('submit-command', req), error => error.code === 'PERMISSION_DENIED' && !error.actionMayHaveCompleted);
  authorized = true;
  mock.mock.restore();
  let jobId;
  await assert.rejects(client.call('command-submission', correlation(req)), error => {
    jobId = error.details.jobId;
    return error.code === 'JOB_INTERRUPTED' && !error.actionMayHaveCompleted;
  });
  await assert.rejects(client.call('submit-command', req), error => error.code === 'JOB_INTERRUPTED' && error.details.jobId === jobId);
  await assert.rejects(fs.stat(path.join(root, 'count')), { code: 'ENOENT' });
});

test('post-dispatch audit failure returns the original job without repeating a command', async t => {
  const { worker, client, root } = await commandService(t, true);
  const record = AuditLog.prototype.record;
  let failures = 0;
  t.mock.method(AuditLog.prototype, 'record', function (row) {
    if (row.event === 'worker.ok' && row.tool === 'worker_submit_command' && !failures++) throw new Error('injected audit failure');
    return record.call(this, row);
  });
  const req = { ...request(worker.runtimeInstanceId), waitMs: 1500 };
  let jobId;
  await assert.rejects(client.call('submit-command', req), error => {
    jobId = error.details.jobId;
    return error.code === 'AUDIT_UNAVAILABLE' && error.actionMayHaveCompleted && error.details.submissionId === req.submissionId;
  });
  const result = await client.call('command-submission', correlation(req));
  assert.equal(result.jobId, jobId);
  assert.equal(result.success, true);
  assert.equal(await fs.readFile(path.join(root, 'count'), 'utf8'), 'x');
});
