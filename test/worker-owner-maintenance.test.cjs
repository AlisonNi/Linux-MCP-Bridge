'use strict';
// Real owner/roles, Unix HTTP, CLI, MCP and jobs. Managers/cgroups are substitutes.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto');
const { execFile } = require('node:child_process'), { promisify } = require('node:util');
const net = require('node:net');
const { WorkerClient } = require('../src/worker-prototype.cjs');
const { productFixture } = require('./fixtures/worker-product-fixture.cjs');
const { nativeProductFixture } = require('./fixtures/worker-native-product-fixture.cjs');
const { startOwnerMaintenance, connectOwnerMaintenance, ACK, DESCRIPTOR } = require('../src/worker-owner-maintenance.cjs');
const { mcpClient } = require('../scripts/worker-mcp-check.cjs');
const { options, run } = require('../scripts/owner-maintenance.cjs');
const execute = promisify(execFile), CLI = path.join(__dirname, '../scripts/owner-maintenance.cjs');
async function fixture(t, native = false, options = {}) {
  const cleanups = [], result = {};
  t.after(async () => {
    const errors = [];
    for (const task of [() => result.session?.stop(), () => result.control?.close(), ...cleanups]) {
      try { await task(); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors, 'OWNER_MAINTENANCE_TEST_CLEANUP');
  });
  const target = { after: fn => cleanups.push(fn), diagnostic: value => t.diagnostic(value) };
  result.f = await (native ? nativeProductFixture(target, options) : productFixture(target, { durationMs: 45000, ...options }));
  result.session = await (native ? result.f.product({ localMaintenance: true }).start() : result.f.startProduct());
  result.control = native ? result.session.maintenance : await startOwnerMaintenance({ registry: result.f.registry, session: result.session });
  result.client = await connectOwnerMaintenance(result.control.descriptorPath);
  return result;
}
const mutation = (state, extra = {}) => ({ action: 'handoff', operationId: crypto.randomUUID(),
  expectedRuntimeInstanceId: state.runtimeInstanceId, expectedEpoch: state.epoch, ack: ACK, ...extra });
const handoffArgs = (descriptor, q, wait) => ['--handoff', descriptor, '--request-id', q.operationId,
  '--expect-runtime', q.expectedRuntimeInstanceId, '--expect-epoch', String(q.expectedEpoch), '--ack', ACK, '--wait-ms', String(wait)];
async function finished(client, operationId) {
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    const reply = await client.request({ action: 'result', operationId });
    if (reply.status !== 'pending') return reply;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw new Error('OWNER_MAINTENANCE_TEST_TIMEOUT');
}
async function cli(...args) { return JSON.parse((await execute(process.execPath, [CLI, ...args], { timeout: 30000 })).stdout); }

test('local owner control: incomplete requests release connections and reads preserve the original stop slot', { timeout: 45000 }, async t => {
  const { f, control, client } = await fixture(t, true);
  const descriptor = JSON.parse(await fs.readFile(control.descriptorPath));
  const stop = { action: 'stop', reason: 'stop', ack: ACK, operationId: crypto.randomUUID() };
  const body = JSON.stringify({ version: 1, binding: descriptor.binding, ...stop });
  const headers = 'POST /owner-maintenance HTTP/1.1\r\nHost: localhost\r\n' +
    'Authorization: Bearer ' + descriptor.secret + '\r\nContent-Length: ' + Buffer.byteLength(body) + '\r\n';
  const socketPath = path.join(f.directory, descriptor.socketName);
  await Promise.all([false, false, true, true].map(hasHeaders => new Promise((resolve, reject) => {
    const socket = net.createConnection(socketPath);
    let interval, writes = 0, received = 0;
    const guard = setTimeout(() => { socket.destroy(); reject(new Error('SLOW_REQUEST_NOT_RELEASED')); }, 1800);
    socket.on('data', chunk => { received += chunk.length; });
    socket.on('error', reject);
    socket.once('connect', () => {
      socket.write(hasHeaders ? headers + '\r\n' + body.slice(0, 1) : 'POST /owner-maintenance HTTP/1.1\r\nHost: local');
      interval = setInterval(() => {
        writes++;
        socket.write(hasHeaders ? body[writes] : 'x');
      }, 150);
    });
    socket.once('close', () => {
      clearInterval(interval); clearTimeout(guard);
      if (writes < 2 || received !== 0) reject(new Error(`SLOW_REQUEST_CLOSED_EARLY headers=${hasHeaders} writes=${writes} bytes=${received}`));
      else resolve();
    });
  })));
  assert.deepEqual(f.stopCalls, []);
  assert.equal((await client.request({ action: 'result', operationId: stop.operationId })).code, 'OWNER_MAINTENANCE_UNKNOWN_OPERATION');

  const call = WorkerClient.prototype.call;
  let release, reached;
  const gate = new Promise(resolve => { release = resolve; }), entered = new Promise(resolve => { reached = resolve; });
  const mock = t.mock.method(WorkerClient.prototype, 'call', async function (action, ...args) {
    if (action !== 'active-jobs') return call.call(this, action, ...args);
    reached();
    await gate;
    return call.call(this, action, ...args);
  });
  const read = client.request({ action: 'active-jobs' }).catch(error => error);
  try {
    await Promise.race([entered, read.then(() => assert.fail('Expected the active-jobs read to reach the Worker'))]);
    assert.equal((await client.request({ action: 'active-jobs' })).status, 'unknown');
    assert.equal((await client.request({ action: 'status' })).result.phase, 'open');
    assert.equal((await client.request(stop)).status, 'pending');
    const final = await finished(client, stop.operationId);
    assert.equal(final.result.phase, 'closed');
    assert.deepEqual(await client.request(stop), final);
    assert.equal((await client.request({ ...stop, operationId: crypto.randomUUID() })).code, 'OWNER_MAINTENANCE_CLOSING');
    assert.deepEqual(f.stopCalls, ['controller', 'worker']);
  } finally {
    release(); mock.mock.restore();
    const reply = await read;
    assert.equal(reply.activeJobs, undefined);
  }
});

test('local owner CLI: native opt-in preserves a running job across explicit replacement, then reports original closure', { timeout: 60000 }, async t => {
  const { f, session, control } = await fixture(t, true), descriptor = control.descriptorPath;
  const first = await cli('--status', descriptor), state = first.result;
  const saved = JSON.parse(await fs.readFile(descriptor));
  assert.equal((await fs.stat(descriptor)).mode & 0o777, 0o600);
  assert.equal((await fs.stat(path.join(f.directory, saved.socketName))).mode & 0o777, 0o600);
  const a = await mcpClient(state.port, f.workspace.token);
  await a.call('write_file', { path: 'task.sh', expectedVersion: 'new', content: 'printf x >> counter; while [ ! -f release ]; do sleep 0.05; done; echo LOCAL_OWNER_DONE' });
  const job = (await a.call('run_command', { command: 'bash task.sh', timeoutSeconds: 30 })).structuredContent;
  assert.equal(job.completed, false); assert.equal(job.sandboxed, true);
  const operationId = crypto.randomUUID();
  const replaced = await cli('--handoff', descriptor, '--request-id', operationId, '--expect-runtime', state.runtimeInstanceId,
    '--expect-epoch', String(state.epoch), '--ack', ACK, '--wait-ms', '20000');
  assert.equal(replaced.status, 'complete', JSON.stringify(replaced));
  assert.equal(replaced.result.maintenanceHandoff.oldMcpExitVerified, true);
  assert.equal(replaced.result.maintenanceHandoff.controllerUnitReplaced, false);
  assert.equal(replaced.result.workerRuntimeInstanceId, state.workerRuntimeInstanceId);
  assert.equal(replaced.result.port, state.port); assert.notEqual(replaced.result.runtimeInstanceId, state.runtimeInstanceId);
  assert.deepEqual((await cli('--result', descriptor, '--request-id', operationId)).result, replaced.result);
  const b = await mcpClient(replaced.result.port, f.workspace.token);
  const jobs = (await b.call('list_commands')).structuredContent.jobs;
  assert.equal(jobs.find(j => j.jobId === job.jobId).completed, false, 'original job remains running before release');
  await b.call('write_file', { path: 'release', expectedVersion: 'new', content: 'go' });
  const done = (await b.call('get_command_output', { jobId: job.jobId, waitMs: 3000 })).structuredContent;
  assert.equal(done.success, true); assert.equal(done.archiveState, 'complete');
  assert.equal(await fs.readFile(path.join(f.root, 'counter'), 'utf8'), 'x');
  const stopId = crypto.randomUUID(), stopped = await cli('--stop', descriptor, '--request-id', stopId, '--reason', 'stop', '--ack', ACK, '--wait-ms', '20000');
  assert.equal(stopped.status, 'complete'); assert.equal(stopped.result.phase, 'closed', JSON.stringify(stopped));
  assert.equal(stopped.result.terminal.workerExitVerified, true);
  const final = await cli('--status', descriptor); assert.equal(final.result.phase, 'closed');
  assert.equal(JSON.stringify([first, replaced, stopped, final]).includes(saved.secret), false);
  assert.equal(JSON.stringify([first, replaced, stopped, final]).includes(f.workspace.token), false);
  assert.equal(stopped.admitted, false); assert.equal(stopped.deploymentReady, false);
  assert.deepEqual(f.stopCalls, ['controller', 'worker']);
  await session.stop(); await session.stop();
  await assert.rejects(fs.lstat(descriptor), { code: 'ENOENT' });
  await assert.rejects(fs.lstat(path.join(f.directory, saved.socketName)), { code: 'ENOENT' });
  assert.deepEqual((await fs.readdir(f.directory)).filter(n => n.startsWith('.om-')), []);
});

test('local owner control: lost ACK is queried by original ID, stale epochs and conflicting replay never replace again', { timeout: 45000 }, async t => {
  const { f, session, client, control } = await fixture(t, true), state = (await client.request({ action: 'status' })).result;
  const q = mutation(state), original = http.request;
  let submissions = 0;
  const lookups = [];
  const mock = t.mock.method(http, 'request', function (options, callback) {
    let action;
    const req = original.call(this, options, res => { callback(res); if (action === 'handoff') res.destroy(new Error('LOST_ACK')); });
    const end = req.end; req.end = function (body, ...args) {
      const input = JSON.parse(body);
      action = input.action;
      if (action === 'handoff') submissions++;
      if (action === 'result') lookups.push(input.operationId);
      return end.call(this, body, ...args);
    };
    return req;
  });
  const result = await run(handoffArgs(control.descriptorPath, q, 20000));
  mock.mock.restore();
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.ok(lookups.length > 0 && lookups.every(id => id === q.operationId));
  assert.equal(submissions, 1);
  assert.equal(result.result.epoch, state.epoch + 1);
  assert.deepEqual(await client.request(q), result);
  const conflict = await client.request({ ...q, expectedEpoch: q.expectedEpoch + 1 });
  assert.equal(conflict.code, 'OWNER_MAINTENANCE_CONFLICT');
  const stale = await client.request(mutation(state));
  assert.equal((await finished(client, stale.operationId)).code, 'OWNER_MAINTENANCE_STALE_MCP');
  const current = await session.status();
  assert.equal(current.phase, 'open');
  assert.equal(current.runtimeInstanceId, result.result.runtimeInstanceId);
  assert.equal(current.epoch, state.epoch + 1);
  assert.deepEqual(f.stopCalls, []);
});

test('local owner control: a timed result read keeps the confirmed pending status and never resends', { timeout: 45000 }, async t => {
  const { client, control } = await fixture(t, true);
  const state = (await client.request({ action: 'status' })).result;
  const q = mutation(state, { expectedEpoch: state.epoch + 1 });
  const original = http.request, calls = [];
  const mock = t.mock.method(http, 'request', function (options, callback) {
    if (options.path !== '/owner-maintenance') return original.call(this, options, callback);
    let input;
    const request = original.call(this, options, response => {
      if (input.action === 'result') {
        response.on('error', () => {});
        response.pause();
      } else callback(response);
    });
    const end = request.end;
    request.end = function (body, ...args) { input = JSON.parse(body); calls.push(input); return end.call(this, body, ...args); };
    return request;
  });
  const began = performance.now();
  try {
    const result = await run(handoffArgs(control.descriptorPath, q, 300));
    assert.equal(result.status, 'pending', JSON.stringify(result));
    assert.equal(result.waitTimedOut, true);
    assert.equal(result.operationId, q.operationId);
    assert.ok(performance.now() - began < 1000);
    assert.deepEqual(calls.map(call => [call.action, call.operationId]), [['handoff', q.operationId], ['result', q.operationId]]);
  } finally { mock.mock.restore(); }
  assert.equal((await finished(client, q.operationId)).code, 'OWNER_MAINTENANCE_STALE_MCP');
});

test('local owner CLI: descriptor validation that outlasts the wait cannot send the mutation', { timeout: 45000 }, async t => {
  const { f, client, control } = await fixture(t, true);
  const descriptor = JSON.parse(await fs.readFile(control.descriptorPath));
  const socket = path.join(f.directory, descriptor.socketName);
  const initial = (await client.request({ action: 'status' })).result;
  const q = mutation(initial);
  let release, checked;
  const gate = new Promise(resolve => { release = resolve; });
  const validationDone = new Promise(resolve => { checked = resolve; });
  let lookups = 0;
  const lstat = fs.lstat;
  const mock = t.mock.method(fs, 'lstat', async function (file, ...args) {
    if (file === socket && ++lookups === 2) {
      await gate;
      checked();
    }
    return lstat.call(this, file, ...args);
  });
  try {
    const result = await run(handoffArgs(control.descriptorPath, q, 300));
    assert.equal(lookups, 2);
    assert.equal(result.status, 'unknown');
    assert.equal(result.waitTimedOut, true);
    assert.equal(result.operationId, q.operationId);
    assert.equal(result.actionMayHaveCompleted, false);
  } finally {
    release();
    mock.mock.restore();
  }
  await validationDone;
  const reply = await client.request({ action: 'result', operationId: q.operationId });
  assert.equal(reply.code, 'OWNER_MAINTENANCE_UNKNOWN_OPERATION');
  const current = (await client.request({ action: 'status' })).result;
  assert.equal(current.runtimeInstanceId, initial.runtimeInstanceId);
  assert.equal(current.epoch, initial.epoch);
});

test('local owner control: authentication, strict envelopes, foreign sessions and unsafe descriptor modes do not mutate', { timeout: 45000 }, async t => {
  const { f, session, control, client } = await fixture(t), d = JSON.parse(await fs.readFile(control.descriptorPath));
  const state = (await client.request({ action: 'status' })).result;
  const raw = async (input, token = d.secret, headers = {}) => new Promise((resolve, reject) => {
    const text = JSON.stringify(input), req = http.request({ socketPath: path.join(f.directory, d.socketName), method: 'POST', path: '/owner-maintenance',
      headers: { authorization: 'Bearer ' + token, 'content-length': Buffer.byteLength(text), ...headers } }, res => {
      let data = ''; res.on('data', b => { data += b; }); res.once('end', () => resolve(JSON.parse(data))); res.once('error', reject);
    }); req.once('error', reject); req.end(text);
  });
  const q = { version: 1, binding: d.binding, ...mutation(state) };
  for (const response of [await raw(q, '0'.repeat(64)), await raw({ ...q, permit: {} }),
    await raw({ ...q, binding: { ...d.binding, sessionId: crypto.randomUUID() } }), await raw(q, d.secret, { origin: 'http://localhost' })])
    assert.equal(response.status, 'refused');
  await fs.chmod(control.descriptorPath, 0o644); await assert.rejects(client.request({ action: 'status' })); await fs.chmod(control.descriptorPath, 0o600);
  const saved = control.descriptorPath + '.saved'; await fs.rename(control.descriptorPath, saved);
  await fs.symlink(saved, control.descriptorPath); await assert.rejects(connectOwnerMaintenance(control.descriptorPath)); await fs.unlink(control.descriptorPath);
  await fs.writeFile(control.descriptorPath, JSON.stringify({ ...d, binding: { ...d.binding, owner: { ...d.binding.owner, startTime: d.binding.owner.startTime + '0' } } }), { mode: 0o600 });
  await assert.rejects(connectOwnerMaintenance(control.descriptorPath)); await fs.unlink(control.descriptorPath); await fs.rename(saved, control.descriptorPath);
  await fs.link(control.descriptorPath, saved); await assert.rejects(client.request({ action: 'status' })); await fs.unlink(saved);
  await assert.rejects(startOwnerMaintenance({ registry: f.registry, session: { ...session } }), /UNVERIFIED/);
  await assert.rejects(startOwnerMaintenance({ registry: {}, session }), /UNVERIFIED/);
  await assert.rejects(startOwnerMaintenance({ registry: f.registry, session }), /CONFLICT/);
  assert.equal((await client.request({ action: 'result', operationId: crypto.randomUUID() })).code, 'OWNER_MAINTENANCE_UNKNOWN_OPERATION');
  assert.equal(f.descendants.length, 1); assert.equal((await session.status()).runtimeInstanceId, state.runtimeInstanceId);
  for (let i = 0; i < 16; i++) {
    const q = mutation(state, { expectedEpoch: state.epoch + 1 }); await client.request(q);
    assert.equal((await finished(client, q.operationId)).code, 'OWNER_MAINTENANCE_STALE_MCP');
  }
  assert.equal((await client.request(mutation(state))).code, 'OWNER_MAINTENANCE_LIMIT');
  const stop = { action: 'stop', reason: 'stop', ack: ACK, operationId: crypto.randomUUID() };
  assert.equal((await client.request(stop)).status, 'pending');
  assert.equal((await finished(client, stop.operationId)).result.phase, 'closed', 'termination remains available after history fills');
});

test('local owner control: panic preempts a pending handoff and preserves first termination and diagnostics', { timeout: 45000 }, async t => {
  const { f, client } = await fixture(t), state = (await client.request({ action: 'status' })).result;
  const original = fs.open, lock = path.join(f.directory, 'jobs/.lock');
  let release, reached;
  const blocked = new Promise(resolve => { reached = resolve; }), gate = new Promise(resolve => { release = resolve; });
  t.after(() => release());
  const mock = t.mock.method(fs, 'open', async function (file, ...args) {
    const handle = await original.call(this, file, ...args);
    if (file === lock) { reached(); await gate; }
    return handle;
  });
  const q = mutation(state); await client.request(q); await blocked;
  const busy = await client.request(mutation(state)); assert.equal(busy.code, 'OWNER_MAINTENANCE_BUSY');
  assert.equal((await client.request({ action: 'status' })).status, 'busy');
  const stop = { action: 'stop', reason: 'panic', ack: ACK, operationId: crypto.randomUUID() };
  await client.request(stop);
  const pending = await client.request({ action: 'status' }); assert.equal(pending.status, 'pending'); assert.equal(pending.operationId, stop.operationId);
  release(); mock.mock.restore();
  const stopped = await finished(client, stop.operationId), rejected = await finished(client, q.operationId);
  assert.equal(stopped.result.phase, 'closed', JSON.stringify(stopped)); assert.equal(rejected.status, 'failed');
  assert.equal(rejected.maintenanceFailure.cleanup.requestedReason, 'panic');
  assert.equal(f.descendants.length, 1);
  assert.deepEqual(await client.request(stop), stopped);
  const extra = await client.request({ ...stop, operationId: crypto.randomUUID() }); assert.equal(extra.code, 'OWNER_MAINTENANCE_CLOSING');
});

test('local owner control: deadline tamper preserves original E2 unverified and maintenance diagnostics after refusal', { timeout: 45000 }, async t => {
  const { f, client } = await fixture(t), state = (await client.request({ action: 'status' })).result;
  const file = path.join(f.directory, 'prototype.json'), config = JSON.parse(await fs.readFile(file));
  config.prototype.deadline = new Date(Date.parse(config.prototype.deadline) + 60000).toISOString(); await fs.writeFile(file, JSON.stringify(config));
  const q = mutation(state); await client.request(q); const refused = await finished(client, q.operationId);
  assert.equal(refused.status, 'failed', JSON.stringify(refused));
  assert.equal(refused.maintenanceFailure.authorizationState, 'changed');
  assert.equal(refused.maintenanceFailure.cleanup.phase, 'unverified');
  assert.equal(refused.maintenanceFailure.originalJobs.state, 'unknown');
  const status = await client.request({ action: 'status' });
  assert.deepEqual(status.result.maintenanceFailure, refused.maintenanceFailure);
  assert.equal(status.binding.deadline, f.registry.context.deadline); assert.equal(f.descendants.length, 1);
});

test('local owner control cleanup preserves substituted socket and descriptor rather than unlinking user replacements', { timeout: 45000 }, async t => {
  const owned = await fixture(t), { f, control, client } = owned;
  const d = JSON.parse(await fs.readFile(control.descriptorPath)), socket = path.join(f.directory, d.socketName);
  await fs.rename(socket, socket + '.original'); await fs.writeFile(socket, 'foreign socket replacement', { mode: 0o600 });
  await fs.rename(control.descriptorPath, control.descriptorPath + '.original');
  await fs.writeFile(control.descriptorPath, JSON.stringify(d), { mode: 0o600 });
  await assert.rejects(client.request({ action: 'status' }));
  await assert.rejects(control.close(), /CLOSE_UNVERIFIED/);
  assert.equal(await fs.readFile(socket, 'utf8'), 'foreign socket replacement');
  assert.deepEqual(JSON.parse(await fs.readFile(control.descriptorPath)), d);
  owned.control = null; // The expected rejection closed all owned handles; fixture removes its own artifacts.
});

test('local owner control: native lost stop ACK stays failed/unknown in CLI and queries never submit another stop', { timeout: 45000 }, async t => {
  const { f, client, control } = await fixture(t, true); f.loseStopAck = true;
  const q = { action: 'stop', operationId: crypto.randomUUID(), reason: 'stop', ack: ACK };
  await client.request(q); const result = await finished(client, q.operationId);
  assert.equal(result.status, 'failed'); assert.equal(result.code, 'OWNER_MAINTENANCE_CLEANUP_UNVERIFIED');
  assert.equal(result.result.phase, 'unverified'); assert.equal(result.result.terminal.status, 'unknown');
  await assert.rejects(execute(process.execPath, [CLI, '--result', control.descriptorPath, '--request-id', q.operationId]), error => {
    assert.equal(error.code, 2); assert.deepEqual(JSON.parse(error.stdout), result); return true;
  });
  assert.deepEqual(await client.request(q), result);
  assert.equal((await client.request({ action: 'status' })).result.terminal.status, 'unknown');
  assert.equal((await client.request({ ...q, operationId: crypto.randomUUID() })).code, 'OWNER_MAINTENANCE_CLOSING');
  assert.deepEqual(f.stopCalls, ['controller']);
});

test('local owner control: original T refuses new mutations while original closure remains readable', { timeout: 45000 }, async t => {
  const { f, session, client } = await fixture(t, false, { durationMs: 18000 });
  const state = (await client.request({ action: 'status' })).result;
  await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(f.registry.context.deadline) - Date.now() + 30)));
  const q = mutation(state); assert.equal((await client.request(q)).code, 'OWNER_MAINTENANCE_EXPIRED');
  assert.equal((await client.request({ action: 'stop', operationId: crypto.randomUUID(), reason: 'stop', ack: ACK })).code, 'OWNER_MAINTENANCE_EXPIRED');
  assert.equal((await client.request({ action: 'result', operationId: q.operationId })).code, 'OWNER_MAINTENANCE_UNKNOWN_OPERATION');
  await session.stop();
  const status = await client.request({ action: 'status' }); assert.notEqual(status.result.phase, 'open');
  assert.equal(status.binding.deadline, f.registry.context.deadline); assert.equal(f.descendants.length, 1);
});

test('local owner CLI: read diagnostics expose fixed causes without private error content', { timeout: 45000 }, async t => {
  const { f, control } = await fixture(t, true);
  const descriptorPath = control.descriptorPath;
  const text = await fs.readFile(descriptorPath, 'utf8');
  const id = crypto.randomUUID();
  const query = () => run(['--result', descriptorPath, '--request-id', id]);
  await fs.chmod(descriptorPath, 0o644);
  try {
    const result = await query();
    assert.equal(result.status, 'unknown');
    assert.equal(result.operationId, id);
    assert.deepEqual(result.readDiagnostic, { stage: 'descriptor', reason: 'unverified' });
    assert.equal(JSON.stringify(result).includes(f.workspace.token), false);
  } finally { await fs.chmod(descriptorPath, 0o600); }
  const request = http.request;
  const mock = t.mock.method(http, 'request', function (options, callback) {
    return request.call(this, options, response => {
      const emit = response.emit;
      response.emit = function (event, data, ...args) {
        if (event === 'data') {
          const value = JSON.parse(data.toString());
          value.binding.controlId = crypto.randomUUID();
          data = Buffer.from(JSON.stringify(value));
        }
        return emit.call(this, event, data, ...args);
      };
      callback(response);
    });
  });
  try { assert.deepEqual((await query()).readDiagnostic, { stage: 'binding', reason: 'unverified' }); }
  finally { mock.mock.restore(); }
  const disconnect = t.mock.method(http, 'request', function (options, callback) {
    const req = request.call(this, options, callback);
    const end = req.end;
    req.end = function (...args) {
      const value = end.apply(this, args);
      req.destroy(new Error('PRIVATE_ERROR_MUST_NOT_ESCAPE'));
      return value;
    };
    return req;
  });
  try {
    const failed = await query();
    assert.deepEqual(failed.readDiagnostic, { stage: 'connection', reason: 'failed' });
    assert.equal(JSON.stringify(failed).includes('PRIVATE_ERROR'), false);
  } finally { disconnect.mock.restore(); }
  await control.close();
  const missing = await query();
  assert.deepEqual(missing.readDiagnostic, { stage: 'receipt', reason: 'unavailable' });
  assert.equal(missing.operationId, id);
  assert.equal(missing.actionMayHaveCompleted, false);
  assert.equal(text.includes(JSON.stringify(missing)), false);
});

test('local owner CLI refuses missing ACK, unsafe actions, duplicate flags and implicit startup before connecting', () => {
  const originalId = crypto.randomUUID();
  for (const args of [[], ['--help']]) assert.equal(options(args), null);
  for (const args of [['--start', '/x'], ['--handoff', '/x'], ['--stop', '/x', '--reason', 'stop'],
    ['--status', '/x', '--ack', ACK], ['--result', '/x'], ['--status', '/x', '--wait-ms', '0'],
    ['--stop', '/x', '--ack', ACK, '--request-id', crypto.randomUUID(), '--reason', 'panic', '--ack', ACK],
    ['--result', '/x', '--request-id', originalId, '--ack', ACK],
    ['--result', '/x', '--request-id', originalId, '--wait-ms', '51001'],
    ['--result', '/x', '--request-id', originalId, '--wait-ms', '20', '--wait-ms', '30']])
    assert.throws(() => options(args), /OPTIONS_REFUSED/);
  assert.equal(options(['--status', '/x']).input.action, 'status');
  assert.deepEqual(options(['--result', '/x', '--request-id', originalId, '--wait-ms', '1000']),
    { descriptorPath: '/x', waitMs: 1000, input: { action: 'result', operationId: originalId } });
  assert.equal(path.basename(DESCRIPTOR), DESCRIPTOR);
});
