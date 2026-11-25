'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { WorkerClient } = require('../src/worker-prototype.cjs');
const { createFixture } = require('../scripts/worker-check.cjs');
const { outputSchema } = require('../src/tool-schemas.cjs');

async function endpoint(t, handler) {
  const base = await mkTempDir('.lb-worker-rpc-');
  await fs.chmod(base, 0o700);
  const socketPath = path.join(base, 'rpc.sock');
  const server = http.createServer(handler);
  t.after(async () => {
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    await fs.rm(base, { recursive: true, force: true });
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(socketPath, resolve); });
  await fs.chmod(socketPath, 0o600);
  return socketPath;
}

test('worker RPC contract: actual domain errors preserve recovery and request correlation', async t => {
  const env = await createFixture(); t.after(env.close);
  let error;
  try { await env.client.call('output', { jobId: 'not-a-real-job' }); } catch (e) { error = e; }
  assert.ok(error); assert.equal(error.code, 'JOB_NOT_FOUND');
  assert.equal(error.actionMayHaveCompleted, false);
  assert.equal(error.category, 'job');
  assert.match(error.recovery, /list_commands/);
  assert.equal(error.retryable, false);
  assert.match(error.requestId, /^[a-f0-9-]{36}$/);
  const audit = await fs.readFile(path.join(env.state, 'worker-audit.jsonl'), 'utf8');
  assert.ok(audit.includes(error.requestId));
});

test('worker RPC contract: the four command results satisfy the existing MCP success schemas', async t => {
  const env = await createFixture(); t.after(env.close);
  const info = await env.client.call('info');
  const job = await env.client.call('run', { command: 'printf EXPECTED_COMMAND_FAILURE; exit 3', waitMs: 2000, timeoutSeconds: 5 });
  assert.equal(outputSchema('run_command').safeParse(job).success, true);
  assert.equal(job.completed, true); assert.equal(job.success, false); assert.equal(job.exitCode, 3);
  assert.equal(job.sourceRuntimeInstanceId, info.runtimeInstanceId);
  const output = await env.client.call('output', { jobId: job.jobId, tailChars: 0, logOffset: 0 });
  assert.equal(outputSchema('get_command_output').safeParse(output).success, true);
  assert.match(output.archivedLog.content, /EXPECTED_COMMAND_FAILURE/);
  const running = await env.client.call('run', { command: 'sleep 10', timeoutSeconds: 20 });
  const canceled = await env.client.call('cancel', { jobId: running.jobId });
  assert.equal(outputSchema('cancel_command').safeParse(canceled).success, true);
  const final = await env.client.call('output', { jobId: running.jobId, waitMs: 5000 });
  assert.equal(final.completed, true); assert.equal(final.reason, 'cancelled');
  const list = await env.client.call('list');
  assert.equal(outputSchema('list_commands').safeParse(list).success, true);
  assert.equal(list.count, 2); assert.deepEqual(list.incompleteArchivedJobIds, []);
});

test('worker RPC contract: continuing response activity cannot extend the total request budget', async t => {
  let chunks = 0;
  const socket = await endpoint(t, (req, res) => {
    req.resume(); res.writeHead(200, { 'Content-Type': 'application/json' }); res.write(' ');
    const interval = setInterval(() => { chunks++; res.write(' '); }, 20);
    res.once('close', () => clearInterval(interval));
  });
  const client = new WorkerClient(socket, 'a'.repeat(64), { requestTimeoutMs: 300 });
  for (const [action, effectful] of [['run', true], ['info', false]]) {
    const start = performance.now();
    await assert.rejects(client.call(action), { code: 'WORKER_TIMEOUT_UNCERTAIN', actionMayHaveCompleted: effectful });
    assert.ok(performance.now() - start < 2000, 'trickling data extended the request budget');
  }
  assert.ok(chunks >= 2, 'the fixture did not exercise an active response');
});

test('worker RPC contract: malformed and oversized results remain uncertain without automatic retries', async t => {
  for (const body of ['not-json', 'x'.repeat(2 * 1024 * 1024 + 1)]) {
    let calls = 0;
    const socket = await endpoint(t, (req, res) => { req.resume(); calls++; res.writeHead(200); res.end(body); });
    await assert.rejects(new WorkerClient(socket, 'a'.repeat(64)).call('run'),
      { code: 'WORKER_RESPONSE_UNCERTAIN', actionMayHaveCompleted: true });
    assert.equal(calls, 1);
  }
});

test('worker RPC contract: an unacknowledged HTTP failure never implies a command was not executed', async t => {
  let calls = 0;
  const socket = await endpoint(t, (req, res) => {
    req.resume(); calls++; res.writeHead(503, { 'Content-Type': 'application/json' }); res.end('{}');
  });
  const client = new WorkerClient(socket, 'a'.repeat(64));
  await assert.rejects(client.call('run'), { code: 'WORKER_RESPONSE_UNCERTAIN', actionMayHaveCompleted: true });
  await assert.rejects(client.call('list'), { code: 'WORKER_RESPONSE_UNCERTAIN', actionMayHaveCompleted: false });
  assert.equal(calls, 2, 'an uncertain RPC was replayed');
});

test('worker RPC contract: a lost run response recovers the same real job without executing twice', async t => {
  const env = await createFixture(); t.after(env.close);
  let accepted, forwarded = 0;
  const socket = await endpoint(t, (req, res) => {
    forwarded++;
    const upstream = http.request({ socketPath: env.socketPath, path: '/rpc', method: 'POST', headers: req.headers, agent: false }, reply => {
      const chunks = []; reply.on('data', chunk => chunks.push(chunk));
      reply.once('end', () => {
        accepted = JSON.parse(Buffer.concat(chunks).toString('utf8')).result;
        res.destroy(); // Real worker accepted the job, but its caller receives no result.
      });
    });
    upstream.once('error', () => res.destroy()); req.pipe(upstream);
  });
  const controller = new WorkerClient(socket, env.workspace.token);
  await assert.rejects(controller.call('run', { command: 'printf x >> executed-once; sleep 0.5; printf RESPONSE_RECOVERED', timeoutSeconds: 5 }),
    error => /^WORKER_(?:CONNECTION|RESPONSE)_UNCERTAIN$/.test(error.code) && error.actionMayHaveCompleted === true);
  assert.ok(accepted.jobId); assert.equal(forwarded, 1);
  const reconnected = new WorkerClient(env.socketPath, env.workspace.token);
  const list = await reconnected.call('list');
  assert.equal(list.count, 1); assert.equal(list.jobs[0].jobId, accepted.jobId);
  const final = await reconnected.call('output', { jobId: accepted.jobId, waitMs: 2000, logOffset: 0 });
  assert.equal(final.success, true); assert.match(final.archivedLog.content, /RESPONSE_RECOVERED/);
  assert.equal(await fs.readFile(path.join(env.root, 'executed-once'), 'utf8'), 'x');
});

test('worker RPC contract: request budget overrides cannot remove or extend the existing maximum', () => {
  for (const requestTimeoutMs of [0, 99, -1, 1.5, 15001, NaN, Infinity, '15000'])
    assert.throws(() => new WorkerClient('/private/test.sock', 'a'.repeat(64), { requestTimeoutMs }), /WORKER_CLIENT_TIMEOUT_INVALID/);
});
