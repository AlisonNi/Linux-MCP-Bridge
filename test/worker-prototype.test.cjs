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

test('Native worker scope binds shared policy and rejects command RPCs', async t => {
  const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
  const trust = require('../src/public.cjs');
  const base = await mkTempDir('.lb-ns-');
  let worker;
  t.after(async () => {
    await worker?.stop().catch(() => {});
    await fs.rm(base, { recursive: true, force: true });
  });
  const directory = path.join(base, 's'), root = path.join(base, 'w');
  await fs.mkdir(directory, { mode: 0o700 });
  await fs.mkdir(root, { mode: 0o700 });
  const configPath = path.join(directory, 'prototype.json');
  const modulePath = require.resolve('../src/worker-prototype.cjs'), previous = require.cache[modulePath];
  const capture = trust.captureWorkspace;
  let policyRevoked = false, workerModule;
  trust.captureWorkspace = async () => ({ async verifyAcl() {
    if (policyRevoked) throw new Error('PUBLIC_WORKSPACE_CHANGED');
  } });
  try {
    delete require.cache[modulePath];
    workerModule = require(modulePath);
  } finally {
    trust.captureWorkspace = capture;
    require.cache[modulePath] = previous;
  }
  const deadline = Date.now() + 15000;
  const workspace = { id: 'shared', name: 'shared', root, token: crypto.randomBytes(32).toString('hex'),
    enabled: true, write: true, commands: false, shell: false, desktop: false,
    filesystemTrust: { mode: 'trusted-group', gid: 1234 } };
  const { authorizationFingerprint } = require('../src/worker-guard.cjs');
  const hash = authorizationFingerprint(workspace, deadline);
  assert.notEqual(hash, authorizationFingerprint({ ...workspace, filesystemTrust: { mode: 'trusted-group', gid: 1235 } }, deadline));
  await fs.writeFile(configPath, JSON.stringify({ version: 2,
    prototype: { mode: workerModule.MARKER, deadline: new Date(deadline).toISOString() },
    workspaces: [workspace] }), { mode: 0o600 });
  await assert.rejects(workerModule.startPrototype(configPath), /PROTOTYPE_AUTHORIZATION_INVALID/);
  worker = await workerModule.startPrototype(configPath, {
    submissionScope: { generationId: crypto.randomUUID(), authorizationHash: hash }
  });
  const client = new WorkerClient(path.join(directory, 'worker.sock'), workspace.token);
  assert.equal((await client.call('info')).commandMode, 'disabled');
  await assert.rejects(client.call('run', { command: 'true' }), { code: 'PERMISSION_DENIED' });
  assert.equal((await fs.stat(configPath)).mode & 0o777, 0o600);
  assert.equal((await fs.stat(path.join(directory, 'worker.sock'))).mode & 0o777, 0o600);
  policyRevoked = true;
  await assert.rejects(client.call('info'));
});

test('Worker configuration reads one complete inode across atomic revocation', async t => {
  const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
  const { loadPrototype, MARKER } = require('../src/worker-prototype.cjs');
  const base = await mkTempDir('.lb-ns-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'w'), file = path.join(base, 'prototype.json'), next = file + '.next';
  await fs.mkdir(root, { mode: 0o700 });
  const data = { version: 2, prototype: { mode: MARKER, deadline: new Date().toISOString() },
    workspaces: [{ id: 'w', name: 'workspace', root, token: 'ab'.repeat(32), enabled: true,
      write: true, commands: true, shell: false, desktop: false }] };
  await fs.writeFile(file, JSON.stringify(data), { mode: 0o600 });
  data.workspaces[0].commands = false;
  await fs.writeFile(next, JSON.stringify(data), { mode: 0o600 });
  const open = fs.open;
  let swapped = false, swapBeforeStat = false;
  t.mock.method(fs, 'open', async (...args) => {
    const handle = await open(...args);
    if (args[0] !== file || swapped) return handle;
    swapped = true;
    let first = true;
    return {
      stat: async (...opts) => {
        if (first && swapBeforeStat) { first = false; await fs.rename(next, file); }
        return handle.stat(...opts);
      },
      close: () => handle.close(),
      read: async (...opts) => {
        if (first) { first = false; await fs.rename(next, file); }
        return handle.read(...opts);
      }
    };
  });
  // The replacement is forced precisely between first fstat and first read.
  assert.equal((await loadPrototype(file)).workspace.commands, true);
  assert.equal((await loadPrototype(file)).workspace.commands, false);
  // rename can also unlink the FD's inode before its first fstat.
  data.workspaces[0].commands = true;
  await fs.writeFile(next, JSON.stringify(data), { mode: 0o600 });
  swapped = false;
  swapBeforeStat = true;
  assert.equal((await loadPrototype(file)).workspace.commands, false);
  assert.equal((await loadPrototype(file)).workspace.commands, true);
});
