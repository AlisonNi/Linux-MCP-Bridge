'use strict';
// Production start/runBridge, isolated local Worker and synthetic workspace only.
// No units, public endpoints, native admission or business workspace operations.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const { createFixture } = require('../scripts/worker-check.cjs');
const { resolveWorkerBackend, ACK } = require('../src/worker-backend-optin.cjs');
const { start } = require('../src/server.cjs');
const { runBridge } = require('../src/bridge.cjs');
const { mcpClient } = require('../scripts/worker-mcp-check.cjs');

async function fixture(t, deadlineMs = 30000) {
  const env = await createFixture({ deadlineMs }), entries = [];
  t.after(async () => {
    try {
      for (const entry of entries.reverse()) {
        try { await entry.stop(); }
        catch (error) { if (!entry.expectedStopError || error.code !== entry.expectedStopError) throw error; }
      }
    } finally { await env.close(); }
  });
  const info = await env.client.call('info');
  const connect = async (kind = 'server', port = 0) => {
    const backend = await resolveWorkerBackend({ env: {
      LOCALBRIDGE_WORKER_BACKEND: '1', LOCALBRIDGE_WORKER_BACKEND_ACK: ACK,
      LOCALBRIDGE_WORKER_CONFIG_PATH: env.configPath, LOCALBRIDGE_WORKER_SOCKET_PATH: env.socketPath,
      LOCALBRIDGE_WORKER_RUNTIME_ID: info.runtimeInstanceId, LOCALBRIDGE_WORKER_UNTIL: info.deadline
    } });
    const options = { configPath: env.configPath, auditPath: path.join(env.base, 'entry-audit.jsonl'), commandBackend: backend, port };
    const entry = kind === 'bridge' ? await runBridge({ ...options, statusPath: path.join(env.base, 'bridge-status.json') }) : await start(options);
    entries.push(entry);
    const instance = entry.instance || entry;
    return { entry, backend, instance, client: await mcpClient(instance.port, env.workspace.token) };
  };
  return Object.assign(env, { connect, info });
}
async function closed(port) {
  await assert.rejects(fetch('http://127.0.0.1:' + port + '/healthz', { signal: AbortSignal.timeout(1000) }));
}
async function snapshot(env, id) {
  return JSON.parse(await fs.readFile(path.join(env.state, 'jobs', id + '.json'), 'utf8')).snapshot;
}
async function saved(entry) { return JSON.parse(await fs.readFile(entry.statusPath, 'utf8')); }
const command = 'printf x >> counter; while [ ! -f release ]; do sleep 0.05; done; printf "DONE_中文"';

for (const kind of ['server', 'bridge']) {
  test('production ' + kind + ': sessions, explicit detach and reattach keep job/archive/deadline without replay', { timeout: 30000 }, async t => {
    const env = await fixture(t), first = await env.connect(kind);
    const before = (await first.client.call('connection_info')).structuredContent;
    const job = (await first.client.call('run_command', { command, timeoutSeconds: 20 })).structuredContent;
    const lock = await fs.readFile(path.join(env.state, 'jobs', '.lock'), 'utf8');
    const session = await mcpClient(first.instance.port, env.workspace.token);
    assert.equal((await session.call('list_commands')).structuredContent.jobs[0].jobId, job.jobId);
    const receipt = await first.entry.maintenanceHandoff();
    assert.equal(receipt.detached, true);
    assert.equal(receipt.handoffSemantics, 'service-quiesce-detach');
    await closed(first.instance.port);
    if (kind === 'bridge') {
      const status = await saved(first.entry);
      assert.equal(status.state, 'maintenance-detached');
      assert.equal(status.commandBackend.ownerChildReplacementConfirmed, false);
      assert.equal(JSON.stringify(status).includes(env.workspace.token), false);
    }
    const next = await env.connect(kind, first.instance.port);
    const after = (await next.client.call('connection_info')).structuredContent;
    assert.notEqual(after.runtimeInstanceId, before.runtimeInstanceId);
    assert.deepEqual(after.commandRecovery, before.commandRecovery);
    assert.equal(after.accessWindow.expiresAt, env.info.deadline);
    assert.equal(after.commandBackend.workerRuntimeInstanceId, env.info.runtimeInstanceId);
    assert.equal(await fs.readFile(path.join(env.state, 'jobs', '.lock'), 'utf8'), lock);
    assert.equal((await next.client.call('list_commands')).structuredContent.jobs[0].jobId, job.jobId);
    await next.client.call('write_file', { path: 'release', expectedVersion: 'new', content: 'ok' });
    const done = (await next.client.call('get_command_output', { jobId: job.jobId, waitMs: 3000, logOffset: 0 })).structuredContent;
    assert.equal(done.success, true); assert.match(done.archivedLog.content, /DONE_中文/);
    assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), 'x');
  });

  for (const action of ['stop', 'panic']) test('production ' + kind + ': ' + action + ' verifies termination and closes listener', { timeout: 20000 }, async t => {
    const env = await fixture(t), current = await env.connect(kind);
    const job = (await current.client.call('run_command', { command: 'sleep 15; touch MUST_NOT_EXIST', timeoutSeconds: 20 })).structuredContent;
    if (kind === 'bridge') await current.entry.stop(action);
    else assert.equal((await current.entry[action]()).verified, true);
    const result = await current.entry.completion;
    assert.equal(result.verified, true);
    assert.equal((await env.exited).code, 0);
    assert.equal((await snapshot(env, job.jobId)).reason, action === 'panic' ? 'panic' : 'bridge_stopped');
    await closed(current.instance.port);
    if (kind === 'bridge') {
      const status = await saved(current.entry);
      assert.equal(status.state, action === 'panic' ? 'panic-stopped' : 'stopped');
      assert.equal(status.commandBackend.shutdownVerified, true);
    }
    await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
  });

  for (const cause of ['expiry', 'revocation']) test('production ' + kind + ': ' + cause + ' completes automatically without renewal', { timeout: 15000 }, async t => {
    const env = await fixture(t, cause === 'expiry' ? 2600 : 30000), current = await env.connect(kind);
    const job = (await current.client.call('run_command', { command: 'sleep 15', timeoutSeconds: 20 })).structuredContent;
    if (cause === 'revocation') await env.save({ commands: false });
    assert.equal((await current.entry.completion).verified, true);
    assert.equal((await env.exited).code, 0);
    assert.equal((await snapshot(env, job.jobId)).reason, cause === 'expiry' ? 'expired' : 'revoked');
    await closed(current.instance.port);
    if (kind === 'bridge') {
      const status = await saved(current.entry);
      assert.equal(status.state, cause === 'expiry' ? 'expired-stopped' : 'stopped');
      assert.equal(status.commandBackend.shutdownVerified, true);
      assert.equal(status.commandBackend.deadline, env.info.deadline);
    }
  });

  test('production ' + kind + ': owner loss refuses commands and unverified shutdown closes listener', { timeout: 20000 }, async t => {
    const env = await fixture(t), current = await env.connect(kind);
    env.worker.kill('SIGKILL'); await env.exited;
    const denied = await current.client.call('run_command', { command: 'touch MUST_NOT_EXIST' });
    assert.equal(denied.isError, true);
    assert.equal(denied.structuredContent.error.actionMayHaveCompleted, false);
    assert.equal(denied.structuredContent.error.retryable, false);
    if (kind === 'bridge') {
      await current.entry.stop();
      const status = await saved(current.entry);
      assert.equal(status.state, 'stop-failed');
      assert.equal(status.commandBackend.shutdownVerified, false);
    } else {
      current.entry.expectedStopError = 'WORKER_STOP_UNVERIFIED';
      await assert.rejects(current.entry.stop(), { code: 'WORKER_STOP_UNVERIFIED' });
    }
    await assert.rejects(current.entry.completion, { code: 'WORKER_STOP_UNVERIFIED' });
    await closed(current.instance.port);
    await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
  });
}

test('production start: bind failure releases backend and leaves the occupied listener untouched', { timeout: 15000 }, async t => {
  const env = await fixture(t);
  const occupied = net.createServer();
  await new Promise(resolve => occupied.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => occupied.close(resolve)));
  await assert.rejects(env.connect('server', occupied.address().port), { code: 'EADDRINUSE' });
  assert.equal((await env.exited).code, 0);
  assert.equal(occupied.listening, true);
});

for (const kind of ['server', 'bridge']) {
  for (const action of ['stop', 'panic']) test('production ' + kind + ': ' + action + ' wins over a pending detach', { timeout: 15000 }, async t => {
    const env = await fixture(t), current = await env.connect(kind);
    await current.client.call('run_command', { command: 'sleep 15', timeoutSeconds: 20 });
    const handoff = current.backend.handoff.bind(current.backend);
    let release, entered;
    const gate = new Promise(resolve => { release = resolve; });
    const started = new Promise(resolve => { entered = resolve; });
    current.backend.handoff = async () => { entered(); await gate; return handoff(); };
    const pending = current.entry.maintenanceHandoff(); pending.catch(() => {});
    await started;
    const terminal = kind === 'bridge' ? current.entry.stop(action) : current.entry[action]();
    release();
    await terminal;
    await assert.rejects(pending);
    assert.equal((await current.entry.completion).verified, true);
    await closed(current.instance.port);
    if (kind === 'bridge') {
      const status = await saved(current.entry);
      assert.equal(status.state, action === 'panic' ? 'panic-stopped' : 'stopped');
      assert.equal(status.commandBackend.shutdownVerified, true);
    }
  });

  test('production ' + kind + ': failed detach terminates the original worker instead of preserving an unknown handoff', { timeout: 15000 }, async t => {
    const env = await fixture(t), current = await env.connect(kind);
    current.backend.handoff = async () => { throw Object.assign(new Error('WORKER_HANDOFF_DRAIN_TIMEOUT'), { code: 'WORKER_HANDOFF_DRAIN_TIMEOUT' }); };
    await assert.rejects(current.entry.maintenanceHandoff(), { code: 'WORKER_HANDOFF_DRAIN_TIMEOUT' });
    assert.equal((await env.exited).code, 0);
    await closed(current.instance.port);
    if (kind === 'bridge') {
      const status = await saved(current.entry);
      assert.equal(status.state, 'stopped');
      assert.equal(status.stopReason, 'handoff-failed');
      assert.equal(status.commandBackend.shutdownVerified, true);
    }
  });
}

for (const kind of ['server', 'bridge']) test('production ' + kind + ' executable: opt-in is resolved and SIGUSR1 preserves panic semantics', { timeout: 15000 }, async t => {
  const { spawn } = require('node:child_process');
  const env = await fixture(t);
  const child = spawn(process.execPath, [path.resolve(__dirname, '../src/' + kind + '.cjs')], {
    env: { ...process.env, LOCALBRIDGE_PORT: '0', LOCALBRIDGE_AUDIT_PATH: path.join(env.base, 'executable-audit.jsonl'),
      LOCALBRIDGE_CONFIG_PATH: env.configPath, LOCALBRIDGE_STATUS_PATH: path.join(env.base, 'executable-status.json'), LOCALBRIDGE_WORKER_BACKEND: '1', LOCALBRIDGE_WORKER_BACKEND_ACK: ACK,
      LOCALBRIDGE_WORKER_CONFIG_PATH: env.configPath, LOCALBRIDGE_WORKER_SOCKET_PATH: env.socketPath,
      LOCALBRIDGE_WORKER_RUNTIME_ID: env.info.runtimeInstanceId, LOCALBRIDGE_WORKER_UNTIL: env.info.deadline },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  child.stderr.resume();
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 7000);
    try { await exited; } finally { clearTimeout(timer); }
  });
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('ENTRY_READY_TIMEOUT')), 6000);
    let output = '';
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', () => { clearTimeout(timer); reject(new Error('ENTRY_EXITED_BEFORE_READY')); });
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/listening on 127\.0\.0\.1:(\d+)/);
      if (match) { clearTimeout(timer); resolve(Number(match[1])); }
    });
  });
  const client = await mcpClient(port, env.workspace.token);
  assert.equal((await client.call('connection_info')).structuredContent.commandPersistence, 'worker-prototype');
  const job = (await client.call('run_command', { command: 'sleep 15', timeoutSeconds: 20 })).structuredContent;
  child.kill('SIGUSR1');
  assert.equal((await exited).code, 0);
  assert.equal((await env.exited).code, 0);
  assert.equal((await snapshot(env, job.jobId)).reason, 'panic');
  if (kind === 'bridge') {
    const status = JSON.parse(await fs.readFile(path.join(env.base, 'executable-status.json'), 'utf8'));
    assert.equal(status.state, 'panic-stopped');
    assert.equal(status.commandBackend.shutdownVerified, true);
    assert.equal(JSON.stringify(status).includes(env.workspace.token), false);
  }
  await closed(port);
});
