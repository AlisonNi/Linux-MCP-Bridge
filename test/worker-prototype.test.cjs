'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

const crypto = require('node:crypto');
const { WorkerClient, startPrototype } = require('../src/worker-prototype.cjs');
const { createFixture, checkWorker } = require('../scripts/worker-check.cjs');

async function exited(env) {
  let timer;
  try { return await Promise.race([env.exited, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('WORKER_EXIT_TIMEOUT')), 6000); })]); }
  finally { clearTimeout(timer); }
}
async function finalResult(env, id) {
  const data = JSON.parse(await fs.readFile(path.join(env.state, 'jobs', id + '.json'), 'utf8'));
  assert.equal(data.snapshot.completed, true); assert.equal(data.snapshot.success, false); return data.snapshot;
}
test('worker prototype: a real controller process exits; another retrieves the same job without replay', async () => {
  const result = await checkWorker(); assert.equal(result.passed, true);
  assert.equal(result.controllerProcessExited, true); assert.equal(result.commandExecutedOnce, true);
  assert.equal(result.liveMcpChanged, false);
});
test('worker prototype: private socket, authentication, strict inputs and real sandbox state masking', async t => {
  const env = await createFixture(); t.after(env.close);
  assert.equal((await fs.stat(env.socketPath)).mode & 0o777, 0o600);
  assert.equal((await fs.stat(env.state)).mode & 0o777, 0o700);
  const stranger = new WorkerClient(env.socketPath, crypto.randomBytes(32).toString('hex'));
  await assert.rejects(stranger.call('list'), { code: 'NOT_FOUND', actionMayHaveCompleted: false });
  await assert.rejects(stranger.call('active-jobs'), { code: 'NOT_FOUND', actionMayHaveCompleted: false });
  await assert.rejects(env.client.call('active-jobs', { workspaceId: 'foreign' }), { code: 'INVALID_ARGUMENT' });
  const auditFile = path.join(env.state, 'worker-audit.jsonl');
  const before = await fs.readFile(auditFile, 'utf8');
  assert.deepEqual((await env.client.call('active-jobs')).jobs, []);
  assert.equal(await fs.readFile(auditFile, 'utf8'), before);
  await assert.rejects(env.client.call('run', { command: 'touch MUST_NOT_EXIST', allowUnsandboxed: true }), { code: 'INVALID_ARGUMENT', actionMayHaveCompleted: false });
  await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
  const q = value => "'" + value.replaceAll("'", "'\\''") + "'";
  const command = 'test ! -e ' + q(env.configPath) + ' && test ! -S ' + q(env.socketPath) + ' && printf WORKER_STATE_HIDDEN';
  const result = await env.client.call('run', { command, waitMs: 2000, timeoutSeconds: 5 });
  assert.equal(result.success, true); assert.equal(result.output, 'WORKER_STATE_HIDDEN');
  const audit = await fs.readFile(path.join(env.state, 'worker-audit.jsonl'), 'utf8');
  assert.ok(!audit.includes(env.workspace.token)); assert.ok(!audit.includes('WORKER_STATE_HIDDEN'));
});
for (const reason of ['stop', 'panic']) test('worker prototype: ' + reason + ' terminates active jobs and persists their actual final state', async t => {
  const env = await createFixture(); t.after(env.close);
  const job = await env.client.call('run', { command: 'sleep 10; touch MUST_NOT_EXIST', timeoutSeconds: 20 });
  await env.client.call('stop', { reason }); assert.equal((await exited(env)).code, 0);
  assert.equal((await finalResult(env, job.jobId)).reason, reason === 'panic' ? 'panic' : 'bridge_stopped');
  await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
});
test('worker prototype: authorization deadline is enforced with no controller connected', async t => {
  const env = await createFixture({ deadlineMs: 1800 }); t.after(env.close);
  const job = await env.client.call('run', { command: 'sleep 10; touch MUST_NOT_EXIST', timeoutSeconds: 20 });
  assert.equal((await exited(env)).code, 0);
  assert.equal((await finalResult(env, job.jobId)).reason, 'expired');
  await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
});
test('worker prototype: permission revocation kills jobs even after the controller disconnects', async t => {
  const env = await createFixture(); t.after(env.close);
  const job = await env.client.call('run', { command: 'sleep 10; touch MUST_NOT_EXIST', timeoutSeconds: 20 });
  await env.save({ commands: false }); assert.equal((await exited(env)).code, 0);
  assert.equal((await finalResult(env, job.jobId)).reason, 'revoked');
  await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
});
test('worker prototype: ordinary MCP configuration cannot start the opt-in prototype', async t => {
  const env = await createFixture(); t.after(env.close);
  await fs.writeFile(env.configPath, JSON.stringify({ version: 2, workspaces: [env.workspace] }), { mode: 0o600 });
  await assert.rejects(startPrototype(env.configPath), /PROTOTYPE_OPT_IN_REQUIRED/);
});
