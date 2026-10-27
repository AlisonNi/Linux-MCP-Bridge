'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { createFixture } = require('../scripts/worker-check.cjs');
const { startWorkerMcp, attachPrototypeBackend } = require('../src/worker-mcp.cjs');
const { checkWorkerMcp, mcpClient, controller } = require('../scripts/worker-mcp-check.cjs');

async function fixture(t, options) {
  const env = await createFixture(options), instances = [];
  t.after(async () => { for (const instance of instances) await instance.stop().catch(() => {}); await env.close(); });
  env.info = await env.client.call('info');
  env.options = { configPath: env.configPath, socketPath: env.socketPath, expectedRuntimeInstanceId: env.info.runtimeInstanceId, until: env.info.deadline };
  env.connect = async () => {
    const instance = await startWorkerMcp(env.options);
    instances.push(instance);
    return { instance, client: await mcpClient(instance.port, env.workspace.token) };
  };
  return env;
}
async function waitExit(env) {
  let timer;
  try { return await Promise.race([env.exited, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('WORKER_EXIT_TIMEOUT')), 7000); })]); }
  finally { clearTimeout(timer); }
}
async function snapshot(env, jobId) { return JSON.parse(await fs.readFile(path.join(env.state, 'jobs', jobId + '.json'), 'utf8')).snapshot; }
async function proxy(t, env) {
  const upstreamSocket = path.join(env.state, 'origin.sock'); await fs.rename(env.socketPath, upstreamSocket);
  const state = { runCount: 0, mode: 'normal', accepted: null };
  const server = http.createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const data = Buffer.concat(chunks), action = JSON.parse(data.toString('utf8')).action;
    if (action === 'run') state.runCount++;
    if (action === 'stop' && state.mode === 'ack-only') {
      res.writeHead(200); res.end(JSON.stringify({ result: { stopping: true, reason: 'stop' } })); return;
    }
    const upstream = http.request({ socketPath: upstreamSocket, path: '/rpc', method: 'POST', headers: req.headers, agent: false }, reply => {
      const output = []; reply.on('data', chunk => output.push(chunk));
      reply.once('end', () => {
        const body = Buffer.concat(output);
        if (action === 'run' && state.mode === 'drop-run') { state.accepted = JSON.parse(body.toString('utf8')).result; res.destroy(); return; }
        if (action === 'output' && state.mode === 'malformed') { res.end('not-json'); return; }
        if (action === 'info' && state.mode.startsWith('foreign-')) {
          const value = JSON.parse(body.toString('utf8'));
          if (state.mode === 'foreign-root') value.result.root += '-other';
          if (state.mode === 'foreign-workspace') value.result.workspaceId = 'other-workspace';
          if (state.mode === 'foreign-runtime') value.result.runtimeInstanceId = crypto.randomUUID();
          res.end(JSON.stringify(value)); return;
        }
        res.writeHead(reply.statusCode); res.end(body);
      });
    });
    upstream.once('error', () => res.destroy()); upstream.end(data);
  });
  await new Promise(resolve => server.listen(env.socketPath, resolve)); await fs.chmod(env.socketPath, 0o600);
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  return state;
}

test('worker MCP prerequisites: private info binds workspace, process and original deadline', async t => {
  const env = await createFixture(); t.after(env.close);
  const info = await env.client.call('info');
  assert.equal(info.workspaceId, env.workspace.id);
  assert.equal(info.root, env.root);
  assert.equal(info.processIdentity.pid, env.worker.pid);
  assert.match(info.processIdentity.startTime, /^\d+$/);
  assert.equal(info.resultArchive.available, true);
});

test('worker MCP: two real controller processes hand off and finish incremental coding without replay', async () => {
  const result = await checkWorkerMcp();
  assert.equal(result.passed, true); assert.equal(result.distinctControllerProcesses, true);
  assert.equal(result.pendingAfterControllerExit, true); assert.equal(result.pendingInNewController, true);
  assert.equal(result.commandExecutedOnceDuringRecovery, true); assert.equal(result.incrementalFileEditAndRevalidation, true);
  assert.equal(result.publicTest, false);
});

for (const action of ['stop', 'panic']) test('worker MCP: ordinary ' + action + ' verifies receipt, job termination and process exit', async t => {
  const env = await fixture(t), { instance, client } = await env.connect();
  const job = (await client.call('run_command', { command: 'sleep 10; touch MUST_NOT_EXIST', timeoutSeconds: 20 })).structuredContent;
  const result = await instance[action](); assert.equal(result.verified, true); assert.equal((await waitExit(env)).code, 0);
  const final = await snapshot(env, job.jobId);
  assert.equal(final.completed, true); assert.equal(final.reason, action === 'panic' ? 'panic' : 'bridge_stopped');
  await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
});

for (const action of ['stop', 'panic']) test('worker MCP: ' + action + ' overrides a handoff already in progress', async t => {
  const env = await fixture(t), { instance, client } = await env.connect();
  const job = (await client.call('run_command', { command: 'sleep 10; touch MUST_NOT_EXIST', timeoutSeconds: 20 })).structuredContent;
  const original = instance.backend.handoff.bind(instance.backend);
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  instance.backend.handoff = async () => { entered(); await gate; return original(); };
  const handingOff = instance.maintenanceHandoff(); handingOff.catch(() => {});
  await started;
  const stopping = instance[action](); stopping.catch(() => {});
  release();
  const result = await stopping;
  assert.equal(result.verified, true, 'terminal request must verify worker shutdown, not return a handoff');
  await assert.rejects(handingOff);
  assert.equal((await waitExit(env)).code, 0);
  assert.equal((await snapshot(env, job.jobId)).completed, true);
  await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
});

test('worker MCP: handoff blocks new tools and drains an accepted command RPC before detaching', async t => {
  const env = await fixture(t), { instance, client } = await env.connect();
  const original = instance.backend.client.call.bind(instance.backend.client);
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; }), started = new Promise(resolve => { entered = resolve; });
  instance.backend.client.call = async (action, args) => {
    if (action === 'run') { entered(); await gate; }
    return original(action, args);
  };
  const running = client.call('run_command', { command: 'sleep 10', timeoutSeconds: 20 });
  await started;
  const handingOff = instance.maintenanceHandoff(); handingOff.catch(() => {});
  assert.equal(instance.backend.state, 'quiescing');
  assert.equal(instance.backend.operations, 1);
  const refused = await fetch('http://127.0.0.1:' + instance.port + '/mcp/' + env.workspace.token,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(2000) });
  assert.equal(refused.status, 404);
  release();
  assert.equal((await running).structuredContent.completed, false);
  assert.equal((await handingOff).detached, true);
  assert.equal(instance.backend.operations, 0);
  assert.equal((await env.client.call('list')).jobs.length, 1);
});

test('worker MCP: ordinary controller SIGTERM is stop, never inferred maintenance', async t => {
  const env = await fixture(t), processController = await controller(env, env.info); t.after(processController.close);
  const client = await mcpClient(processController.port, env.workspace.token);
  const job = (await client.call('run_command', { command: 'sleep 10', timeoutSeconds: 20 })).structuredContent;
  processController.worker.kill('SIGTERM'); assert.equal((await processController.exited).code, 0);
  assert.equal((await waitExit(env)).code, 0); assert.equal((await snapshot(env, job.jobId)).reason, 'bridge_stopped');
});

for (const kind of ['expiry', 'revocation']) test('worker MCP: ' + kind + ' kills work with no controller after explicit handoff', async t => {
  const env = await fixture(t, { deadlineMs: kind === 'expiry' ? 2200 : 30000 });
  const { instance, client } = await env.connect();
  const job = (await client.call('run_command', { command: 'sleep 10; touch MUST_NOT_EXIST', timeoutSeconds: 20 })).structuredContent;
  assert.equal((await instance.maintenanceHandoff()).detached, true);
  if (kind === 'revocation') await env.save({ commands: false });
  assert.equal((await waitExit(env)).code, 0);
  assert.equal((await snapshot(env, job.jobId)).reason, kind === 'expiry' ? 'expired' : 'revoked');
  await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
});

test('worker MCP: worker and MCP error requestIds remain distinct and independently auditable', async t => {
  const env = await fixture(t), { client } = await env.connect();
  const result = await client.call('get_command_output', { jobId: 'missing' });
  assert.equal(result.isError, true);
  const error = result.structuredContent.error;
  assert.equal(error.code, 'JOB_NOT_FOUND'); assert.equal(error.category, 'job'); assert.equal(error.retryable, false);
  assert.equal(error.actionMayHaveCompleted, false); assert.match(error.recovery, /list_commands/);
  assert.equal(error.requestId, result._meta.localbridge.requestId);
  assert.match(error.details.workerRpcRequestId, /^[a-f0-9-]{36}$/); assert.notEqual(error.requestId, error.details.workerRpcRequestId);
  assert.ok((await fs.readFile(path.join(env.state, 'mcp-audit.jsonl'), 'utf8')).includes(error.requestId));
  assert.ok((await fs.readFile(path.join(env.state, 'worker-audit.jsonl'), 'utf8')).includes(error.details.workerRpcRequestId));
  assert.equal((await client.call('run_command', { command: 'printf recovered', waitMs: 2000 })).structuredContent.success, true);
});

test('worker MCP: cancel, ignored compatibility mode and UTF-8 middle log pages keep existing contracts', async t => {
  const env = await fixture(t), { client } = await env.connect();
  const job = (await client.call('run_command', { command: 'sleep 10', timeoutSeconds: 20, allowUnsandboxed: true })).structuredContent;
  assert.deepEqual(job.ignoredFields, ['allowUnsandboxed']); assert.equal(job.sandboxed, true);
  const canceled = (await client.call('cancel_command', { jobId: job.jobId })).structuredContent; assert.equal(canceled.cancelRequested, true);
  const end = (await client.call('get_command_output', { jobId: job.jobId, waitMs: 5000 })).structuredContent; assert.equal(end.reason, 'cancelled');
  const output = (await client.call('run_command', { command: 'node -e \'process.stdout.write("A".repeat(10000)+"\\nMIDDLE_中文🛠️\\n"+"Z".repeat(70000))\'', waitMs: 3000 })).structuredContent;
  assert.equal(output.success, true); assert.equal(output.outputBufferTruncated, true); assert.ok(!output.output.includes('MIDDLE_'));
  let content = '', page, offset = 0;
  do {
    page = (await client.call('get_command_output', { jobId: output.jobId, tailChars: 0, logOffset: offset, logBytes: 16000 })).structuredContent.archivedLog;
    content += page.content; assert.ok(page.nextOffset > offset); offset = page.nextOffset;
  } while (page.hasMore);
  assert.match(content, /MIDDLE_中文🛠️/); assert.equal(Buffer.byteLength(content), page.storedBytes); assert.equal(page.truncated, false);
});

test('worker MCP: original worker cutoff cannot be extended or exceed an earlier outer/cleanup budget', async t => {
  const env = await fixture(t);
  await assert.rejects(attachPrototypeBackend({ ...env.options, until: new Date(Date.parse(env.info.deadline) - 1000).toISOString() }), /WORKER_DEADLINE_MISMATCH/);
  await assert.rejects(attachPrototypeBackend({ ...env.options, cleanupReserveMs: 1000 }), /WORKER_DEADLINE_MISMATCH/);
  const backend = await attachPrototypeBackend({ ...env.options, until: new Date(Date.parse(env.info.deadline) + 1000).toISOString(), cleanupReserveMs: 1000 });
  assert.equal(backend.description().authorizationExpiresAt, env.info.deadline);
  await assert.rejects(attachPrototypeBackend({ ...env.options, expectedRuntimeInstanceId: crypto.randomUUID() }), /WORKER_IDENTITY_MISMATCH/);
  assert.equal((await env.client.call('list')).count, 0);
});

test('worker MCP: private permissions, identity and strict single-workspace opt-in fail before commands', async t => {
  const env = await fixture(t), fault = await proxy(t, env);
  for (const mode of ['foreign-root', 'foreign-workspace', 'foreign-runtime']) {
    fault.mode = mode; await assert.rejects(attachPrototypeBackend(env.options), /WORKER_IDENTITY_MISMATCH/);
  }
  fault.mode = 'normal'; await fs.chmod(env.socketPath, 0o666);
  await assert.rejects(attachPrototypeBackend(env.options), /WORKER_PRIVATE_IDENTITY_INVALID/);
  await fs.chmod(env.socketPath, 0o600); assert.equal((await env.client.call('list')).count, 0);
  const { createApp } = require('../src/server.cjs');
  assert.throws(() => createApp({ audit: {}, commandBackend: {} }), /WORKER_BACKEND_OPT_IN_INVALID/);
});

test('worker MCP: lost run reply is uncertain, recovers the original job and never replays it', async t => {
  const env = await fixture(t), fault = await proxy(t, env), { client } = await env.connect();
  fault.mode = 'drop-run';
  const result = await client.call('run_command', { command: 'printf x >> counter; sleep 0.3; printf RECOVERED', timeoutSeconds: 5 });
  assert.equal(result.isError, true); assert.equal(result.structuredContent.error.actionMayHaveCompleted, true);
  assert.equal(fault.runCount, 1); assert.ok(fault.accepted.jobId);
  const list = (await client.call('list_commands')).structuredContent; assert.equal(list.jobs[0].jobId, fault.accepted.jobId);
  const final = (await client.call('get_command_output', { jobId: fault.accepted.jobId, waitMs: 2000, logOffset: 0 })).structuredContent;
  assert.equal(final.success, true); assert.match(final.archivedLog.content, /RECOVERED/);
  assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), 'x'); assert.equal(fault.runCount, 1);
  fault.mode = 'malformed';
  const malformed = await client.call('get_command_output', { jobId: final.jobId });
  assert.equal(malformed.isError, true); assert.equal(malformed.structuredContent.error.code, 'WORKER_RESPONSE_UNCERTAIN');
  assert.equal(malformed.structuredContent.error.actionMayHaveCompleted, false);
  fault.mode = 'normal'; assert.equal((await client.call('get_command_output', { jobId: final.jobId })).structuredContent.success, true);
});

test('worker MCP: a stop ACK without real process exit/receipt is explicitly unverified', async t => {
  const env = await fixture(t), fault = await proxy(t, env), { instance, client } = await env.connect();
  const job = (await client.call('run_command', { command: 'sleep 15', timeoutSeconds: 20 })).structuredContent;
  fault.mode = 'ack-only';
  await assert.rejects(instance.stop(), { code: 'WORKER_STOP_UNVERIFIED', actionMayHaveCompleted: true });
  assert.equal(env.worker.exitCode, null); assert.equal((await env.client.call('output', { jobId: job.jobId })).completed, false);
});

test('worker MCP: a live controller expires automatically and exposes verified cleanup completion', async t => {
  const env = await fixture(t, { deadlineMs: 2200 }), { instance, client } = await env.connect();
  const job = (await client.call('run_command', { command: 'sleep 10', timeoutSeconds: 20 })).structuredContent;
  assert.equal((await instance.completion).verified, true); assert.equal((await waitExit(env)).code, 0);
  assert.equal((await snapshot(env, job.jobId)).reason, 'expired');
});

test('worker MCP: missing worker refuses new commands, preserves files and never fabricates cleanup', async t => {
  const env = await fixture(t), { instance, client } = await env.connect();
  await client.call('write_file', { path: 'progress.txt', expectedVersion: 'new', content: 'saved progress' });
  env.worker.kill('SIGKILL'); await waitExit(env);
  const result = await client.call('run_command', { command: 'touch MUST_NOT_EXIST' });
  assert.equal(result.isError, true); assert.equal(result.structuredContent.error.code, 'WORKER_CONNECTION_UNCERTAIN');
  assert.equal(result.structuredContent.error.actionMayHaveCompleted, false, 'info preflight failed before run was sent');
  assert.equal((await client.call('read_file', { path: 'progress.txt' })).structuredContent.content, 'saved progress');
  await assert.rejects(instance.stop(), { code: 'WORKER_STOP_UNVERIFIED' });
  await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
});

test('worker MCP: replacing the root directory revokes the old binding, even with the same path', async t => {
  const env = await fixture(t), { instance, client } = await env.connect();
  const job = (await client.call('run_command', { command: 'sleep 10; touch MUST_NOT_EXIST', timeoutSeconds: 20 })).structuredContent;
  await fs.rename(env.root, env.root + '-original'); await fs.mkdir(env.root, { mode: 0o700 });
  const response = await fetch('http://127.0.0.1:' + instance.port + '/mcp/' + env.workspace.token, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(response.status, 404); assert.equal((await waitExit(env)).code, 0);
  assert.equal((await snapshot(env, job.jobId)).reason, 'revoked');
  await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
});

for (const [name, changes] of [['token', { token: crypto.randomBytes(32).toString('hex') }], ['write permission', { write: false }], ['host mode', { shell: true }]])
  test('worker MCP: ' + name + ' mutation revokes the pinned prototype and kills its job', async t => {
    const env = await fixture(t), { instance, client } = await env.connect();
    const job = (await client.call('run_command', { command: 'sleep 10', timeoutSeconds: 20 })).structuredContent;
    await env.save(changes); assert.equal((await waitExit(env)).code, 0);
    assert.equal((await snapshot(env, job.jobId)).reason, 'revoked');
    assert.equal((await instance.stop()).verified, true);
  });
