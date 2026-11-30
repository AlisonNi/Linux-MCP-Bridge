'use strict';
// Existing original sessions, real Unix HTTP/CLI/MCP and Node processes; the
// manager/cgroups and injected signal source are local substitutes, not C evidence.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { constants } = require('node:fs');
const http = require('node:http');
const { EventEmitter } = require('node:events');
const { execFile, fork } = require('node:child_process'), { promisify } = require('node:util');
const { productFixture } = require('./fixtures/worker-product-fixture.cjs');
const { nativeProductFixture } = require('./fixtures/worker-native-product-fixture.cjs');
const { hostOwnerSession } = require('../src/worker-owner-host.cjs');
const { connectOwnerMaintenance, readClosedOwnerScope, ACK, CLOSED } = require('../src/worker-owner-maintenance.cjs');
const { readOwnerJob, listOwnerJobs } = require('../src/worker-owner-results.cjs');
const { run } = require('../scripts/owner-maintenance.cjs');
const { runOwnerForeground } = require('../scripts/owner-start.cjs');
const { DEFAULTS } = require('../src/job-archive.cjs');
const { mcpClient } = require('../scripts/worker-mcp-check.cjs');
const { reportedFixtureBase } = require('./fixtures/worker-native-startup-fixture.cjs');
const { processIdentity, WorkerClient } = require('../src/worker-prototype.cjs');
const { key, live } = require('../src/worker-product-scope.cjs');
const execute = promisify(execFile), CLI = path.join(__dirname, '../scripts/owner-maintenance.cjs');
const LB = path.join(__dirname, '../scripts/lb');
const executeLb = (args, cwd = '/') => execute(LB, ['owner-maintenance', ...args], {
  cwd,
  timeout: 30000,
  env: { ...process.env, LB_NODE_DIR: path.dirname(path.dirname(process.execPath)),
    LB_SYSTEMCTL: '/dev/null', LB_JOURNALCTL: '/dev/null' }
});
const lbOwner = async args => {
  const { stdout, stderr } = await executeLb(args);
  assert.equal(stderr, '');
  return JSON.parse(stdout);
};
const assertActiveJobsUnknown = descriptor => assert.rejects(executeLb(['--active-jobs', descriptor]), error => {
  assert.equal(error.code, 2);
  const reply = JSON.parse(error.stdout);
  assert.equal(reply.status, 'unknown');
  assert.equal(reply.code, 'OWNER_ACTIVE_JOBS_UNVERIFIED');
  assert.equal(reply.activeJobs, undefined);
  return true;
});
async function fixture(t, { native = false, factory = false, durationMs = 45000, beforeStart } = {}) {
  const cleanups = [], owned = { signals: new EventEmitter() };
  t.after(async () => {
    const errors = [];
    try { await owned.raw?.stop(); } catch (e) { if (!owned.expectedResourceFailure) errors.push(e); else assert.equal(e.code, 'EIO'); }
    try { await owned.host?.completion; } catch (e) { if (!owned.expectedHostFailure) errors.push(e); else assert.equal(e.code, 'WORKER_OWNER_HOST_UNVERIFIED'); }
    for (const clean of cleanups) try { await clean(); } catch (e) { errors.push(e); }
    if (errors.length) throw new AggregateError(errors, 'OWNER_HOST_FIXTURE_CLEANUP');
  });
  const target = { after: fn => cleanups.push(fn), diagnostic: v => t.diagnostic(v) };
  owned.f = await (native ? nativeProductFixture(target, { duration: durationMs }) : productFixture(target, { durationMs }));
  await beforeStart?.(owned.f);
  owned.raw = native ? await owned.f.product(factory ? { localMaintenance: true, localOwnerHost: true } : {}).start() : await owned.f.startProduct();
  owned.host = factory ? { descriptorPath: owned.raw.maintenance.descriptorPath, completion: owned.raw.completion, stop: owned.raw.stop } :
    await hostOwnerSession({ registry: owned.f.registry, session: owned.raw, signalSource: owned.signals });
  owned.client = await connectOwnerMaintenance(owned.host.descriptorPath);
  return owned;
}
const handoff = state => ({ action: 'handoff', operationId: crypto.randomUUID(), ack: ACK,
  expectedRuntimeInstanceId: state.runtimeInstanceId, expectedEpoch: state.epoch });
const stopping = () => ({ action: 'stop', operationId: crypto.randomUUID(), ack: ACK, reason: 'stop' });
const cli = async args => {
  try { return JSON.parse((await execute(process.execPath, [CLI, ...args], { timeout: 30000 })).stdout); }
  catch (e) { throw new Error('OWNER_HOST_CLI_FAILED: ' + (e.stdout || '') + (e.stderr || ''), { cause: e }); }
};

test('owner host: explicit native factory hands off a running job, CLI stop closes host and saved result stays read-only', { timeout: 60000 }, async t => {
  const before = ['SIGTERM', 'SIGINT'].map(s => process.listenerCount(s));
  const { f, raw, host, client } = await fixture(t, { native: true, factory: true });
  const descriptor = JSON.parse(await fs.readFile(host.descriptorPath));
  const help = await lbOwner(['--help']);
  assert.ok(help.usage.some(line => line.includes('--job')));
  await assert.rejects(executeLb(['--status']), { code: 2 });
  await assert.rejects(executeLb(['--status', path.basename(host.descriptorPath)], f.directory), { code: 2 });
  const state = (await lbOwner(['--status', host.descriptorPath])).result;
  const query = () => lbOwner(['--active-jobs', host.descriptorPath]);
  const idle = await query();
  assert.equal(idle.binding.workerRuntimeInstanceId, f.registry.context.workerRuntimeInstanceId);
  assert.deepEqual(idle.activeJobs, { runtimeInstanceId: state.runtimeInstanceId, epoch: state.epoch, jobs: [] });
  const a = await mcpClient(state.port, f.workspace.token);
  await a.call('write_file', { path: 'task.sh', expectedVersion: 'new', content: 'printf x >> counter; while [ ! -f release ]; do sleep 0.05; done; echo HOST_DONE' });
  const job = (await a.call('run_command', { command: 'bash task.sh', timeoutSeconds: 30 })).structuredContent;
  const running = [{ jobId: job.jobId, status: 'running' }];
  assert.deepEqual((await query()).activeJobs.jobs, running);
  const call = WorkerClient.prototype.call;
  const mock = t.mock.method(WorkerClient.prototype, 'call', async function (action, ...args) {
    const result = await call.call(this, action, ...args);
    return action === 'active-jobs' ? { ...result, runtimeInstanceId: crypto.randomUUID() } : result;
  });
  try { await assertActiveJobsUnknown(host.descriptorPath); }
  finally { mock.mock.restore(); }
  const q = handoff(state);
  const args = ['--handoff', host.descriptorPath, '--request-id', q.operationId,
    '--expect-runtime', q.expectedRuntimeInstanceId, '--expect-epoch', String(q.expectedEpoch)];
  await assert.rejects(executeLb(args), { code: 2 });
  assert.equal((await lbOwner([...args, '--ack', ACK])).status, 'pending');
  const replaced = await lbOwner(['--result', host.descriptorPath, '--request-id', q.operationId, '--wait-ms', '12000']);
  assert.equal(replaced.status, 'complete', JSON.stringify(replaced));
  assert.deepEqual((await query()).activeJobs, {
    runtimeInstanceId: replaced.result.runtimeInstanceId, epoch: replaced.result.epoch, jobs: running
  });
  const b = await mcpClient(replaced.result.port, f.workspace.token);
  assert.equal((await b.call('list_commands')).structuredContent.jobs.find(j => j.jobId === job.jobId).completed, false);
  await b.call('write_file', { path: 'release', expectedVersion: 'new', content: 'go' });
  assert.equal((await b.call('get_command_output', { jobId: job.jobId, waitMs: 3000 })).structuredContent.archiveState, 'complete');
  assert.equal(await fs.readFile(path.join(f.root, 'counter'), 'utf8'), 'x');
  assert.deepEqual((await query()).activeJobs.jobs, []);
  await assert.rejects(readOwnerJob(host.descriptorPath, job.jobId), { code: 'OWNER_MAINTENANCE_UNVERIFIED' });
  // Hold the live status recheck across shutdown. Once it observes closure,
  // the reader must report the saved outcome instead of the earlier live reply.
  let replied = false, release, reached;
  const gate = new Promise(resolve => { release = resolve; });
  const rechecking = new Promise(resolve => { reached = resolve; });
  const send = http.request, lstat = fs.lstat;
  const markReply = t.mock.method(http, 'request', function (options, callback) {
    if (options.path !== '/owner-maintenance') return send.call(this, options, callback);
    return send.call(this, options, response => {
      response.once('end', () => { replied = true; });
      callback(response);
    });
  });
  const holdRecheck = t.mock.method(fs, 'lstat', async function (file, ...args) {
    if (replied && file === host.descriptorPath) {
      replied = false;
      reached();
      await gate;
    }
    return lstat.call(this, file, ...args);
  });
  const crossingStatus = client.request({ action: 'status' });
  const stopId = crypto.randomUUID();
  let stopped;
  try {
    await Promise.race([rechecking, crossingStatus.then(() => assert.fail('status returned before the closure check'))]);
    stopped = await cli(['--stop', host.descriptorPath, '--request-id', stopId, '--reason', 'stop', '--ack', ACK, '--wait-ms', '20000']);
  } finally { release(); holdRecheck.mock.restore(); markReply.mock.restore(); }
  const crossed = await crossingStatus;
  assert.equal(crossed.evidence, 'saved-owner-outcome');
  assert.equal(crossed.ownerOutcome.phase, 'closed');
  assert.equal(stopped.status, 'complete', JSON.stringify(stopped));
  assert.equal(stopped.evidence, 'saved-owner-outcome');
  assert.deepEqual(stopped.ownerOutcome.failureStages, []);
  assert.equal(stopped.ownerOutcome.terminalCleanupVerified, true);
  const final = await host.completion; assert.equal(final.ownerOutcome.phase, 'closed'); assert.ok(Object.isFrozen(final));
  assert.equal(final.receiptPublished, true);
  await assertActiveJobsUnknown(host.descriptorPath);
  const saved = await cli(['--result', host.descriptorPath, '--request-id', stopId]);
  assert.equal(saved.evidence, 'saved-owner-outcome'); assert.equal(saved.result.phase, 'closed');
  const offline = await connectOwnerMaintenance(host.descriptorPath);
  assert.equal((await offline.request(stopping())).code, 'OWNER_MAINTENANCE_CLOSING');
  assert.equal((await offline.request({ action: 'status' })).ownerOutcome.phase, 'closed');
  assert.equal((await offline.request({ action: 'result', operationId: q.operationId })).result.runtimeInstanceId, replaced.result.runtimeInstanceId);
  assert.equal((await offline.request({ action: 'result', operationId: crypto.randomUUID() })).code, 'OWNER_MAINTENANCE_UNKNOWN_OPERATION');
  const index = await lbOwner(['--jobs', host.descriptorPath]);
  assert.equal(index.workerRuntimeInstanceId, idle.binding.workerRuntimeInstanceId);
  assert.deepEqual(index.jobs.map(({ jobId, resultState }) => ({ jobId, resultState })),
    [{ jobId: job.jobId, resultState: 'confirmed' }]);
  const archived = await lbOwner(['--job', host.descriptorPath, job.jobId, '--log-offset', '0', '--log-bytes', '4096']);
  assert.equal(archived.result.jobId, job.jobId);
  assert.equal(archived.result.sourceRuntimeInstanceId, idle.binding.workerRuntimeInstanceId);
  assert.equal(archived.result.archivedLog.content, 'HOST_DONE\n');
  assert.equal(await fs.readFile(path.join(f.root, 'counter'), 'utf8'), 'x');
  await assert.rejects(fs.lstat(host.descriptorPath), { code: 'ENOENT' });
  await assert.rejects(fs.lstat(path.join(f.directory, descriptor.socketName)), { code: 'ENOENT' });
  const receipt = await fs.readFile(path.join(f.directory, CLOSED), 'utf8');
  assert.equal((await fs.stat(path.join(f.directory, CLOSED))).mode & 0o777, 0o600);
  assert.equal(receipt.includes(descriptor.secret) || receipt.includes(f.workspace.token), false);
  assert.deepEqual(await raw.stop(), final); assert.deepEqual(f.stopCalls, ['controller', 'worker']);
  assert.deepEqual(['SIGTERM', 'SIGINT'].map(s => process.listenerCount(s)), before);
});

for (const signal of ['SIGTERM', 'SIGINT']) test('owner host: ' + signal + ' stops original session once and removes only its signal handlers', { timeout: 45000 }, async t => {
  const { f, host, signals } = await fixture(t, { native: true });
  let other = 0; const unrelated = () => other++; signals.on(signal, unrelated);
  signals.emit(signal); signals.emit(signal);
  const final = await host.completion; assert.equal(final.ownerOutcome.reason, 'stop'); assert.equal(final.ownerOutcome.phase, 'closed');
  assert.deepEqual(f.stopCalls, ['controller', 'worker']); assert.equal(other, 2);
  assert.deepEqual(signals.listeners(signal), [unrelated]); assert.equal(signals.listenerCount(signal === 'SIGTERM' ? 'SIGINT' : 'SIGTERM'), 0);
});

test('owner host: original expiry automatically completes and keeps original T in read-only saved status', { timeout: 45000 }, async t => {
  const { f, host } = await fixture(t, { durationMs: 18000 });
  const final = await host.completion; assert.equal(final.ownerOutcome.reason, 'expired'); assert.equal(final.ownerOutcome.phase, 'closed');
  const saved = await cli(['--status', host.descriptorPath]);
  assert.equal(saved.binding.deadline, f.registry.context.deadline); assert.equal(saved.evidence, 'saved-owner-outcome');
  assert.equal(saved.admitted, false); assert.equal(saved.deploymentReady, false);
});

test('owner host: original command revocation completes without owner reconstruction or a new deadline', { timeout: 45000 }, async t => {
  const { f, host } = await fixture(t);
  const configPath = path.join(f.directory, 'prototype.json'), config = JSON.parse(await fs.readFile(configPath));
  config.workspaces[0].commands = false; await fs.writeFile(configPath, JSON.stringify(config));
  await assertActiveJobsUnknown(host.descriptorPath);
  const final = await host.completion; assert.equal(final.ownerOutcome.reason, 'revoked');
  assert.equal(final.ownerOutcome.phase, 'closed'); assert.equal(final.binding.deadline, f.registry.context.deadline);
  assert.equal(f.descendants.length, 1);
});

test('owner host: original archive close failure settles completion as unverified, preserves E2 facts and exits CLI with failure', { timeout: 45000 }, async t => {
  const owned = await fixture(t, { beforeStart: f => {
    const original = fs.open; let captured = false;
    t.mock.method(fs, 'open', async function (file, ...args) {
      const handle = await original.call(this, file, ...args);
      if (file === path.join(f.directory, 'jobs/.lock') && !captured) {
        captured = true; const close = handle.close.bind(handle);
        t.mock.method(handle, 'close', async () => { await close(); throw Object.assign(new Error('private injected detail'), { code: 'EIO' }); });
      }
      return handle;
    });
  } });
  owned.expectedResourceFailure = owned.expectedHostFailure = true;
  await assert.rejects(owned.host.stop(), e => {
    assert.equal(e.outcome.ownerOutcome.phase, 'unverified'); assert.equal(e.outcome.ownerOutcome.sessionResourceCleanupVerified, false);
    assert.deepEqual(e.outcome.ownerOutcome.failureStages, ['session-resources']);
    assert.equal(e.outcome.ownerOutcome.terminalCleanupVerified, true);
    assert.equal(e.outcome.receiptPublished, true);
    assert.equal(e.outcome.result.terminal.verified, true); return true;
  });
  const notice = await owned.raw.completion; assert.equal(notice.resourceCleanupVerified, false);
  assert.throws(() => { notice.result.phase = 'closed'; }, TypeError);
  await assert.rejects(execute(process.execPath, [CLI, '--status', owned.host.descriptorPath]), e => {
    assert.equal(e.code, 2); const out = JSON.parse(e.stdout); assert.equal(out.status, 'failed');
    assert.equal(out.result.phase, 'unverified'); assert.equal(out.result.terminal.workerExitVerified, true);
    assert.deepEqual(out.ownerOutcome.failureStages, ['session-resources']);
    assert.equal(e.stdout.includes('private injected detail'), false); return true;
  });
});

test('owner host: pending handoff bookkeeping has a bound and is never retroactively reported successful', { timeout: 45000 }, async t => {
  const owned = await fixture(t), { f, host, client } = owned;
  owned.expectedHostFailure = true;
  let state = (await client.request({ action: 'status' })).result;
  const earlier = handoff(state); await client.request(earlier);
  let prior;
  do { prior = await client.request({ action: 'result', operationId: earlier.operationId }); if (prior.status === 'pending') await new Promise(r => setTimeout(r, 25)); } while (prior.status === 'pending');
  assert.equal(prior.status, 'complete'); state = prior.result;
  const original = fs.open;
  let release, reached; const gate = new Promise(r => { release = r; }), blocked = new Promise(r => { reached = r; });
  t.after(() => release());
  const mock = t.mock.method(fs, 'open', async function (file, ...args) { const h = await original.call(this, file, ...args); if (file === path.join(f.directory, 'jobs/.lock')) { reached(); await gate; } return h; });
  const q = handoff(state); await client.request(q); await blocked;
  const pending = await lbOwner(['--result', host.descriptorPath, '--request-id', q.operationId, '--wait-ms', '120']);
  assert.equal(pending.status, 'pending');
  assert.equal(pending.waitTimedOut, true);
  assert.deepEqual(pending.readDiagnostic, { stage: 'wait', reason: 'expired' });
  assert.equal(pending.operationId, q.operationId);
  await assertActiveJobsUnknown(host.descriptorPath);
  const outcome = await host.stop('panic').catch(e => e.outcome);
  assert.equal(outcome.ownerOutcome.reason, 'panic'); assert.equal(outcome.ownerOutcome.operationResultsVerified, false);
  assert.equal(outcome.ownerOutcome.phase, 'unverified'); assert.equal(outcome.result.terminal.workerExitVerified, true);
  assert.deepEqual(outcome.ownerOutcome.failureStages, ['operation-results']);
  release(); mock.mock.restore();
  const saved = await connectOwnerMaintenance(host.descriptorPath);
  assert.equal((await saved.request({ action: 'result', operationId: q.operationId })).status, 'failed');
  await assert.rejects(execute(process.execPath, [CLI, '--result', host.descriptorPath, '--request-id', earlier.operationId]), e => {
    const out = JSON.parse(e.stdout); assert.equal(e.code, 2); assert.equal(out.status, 'complete'); assert.equal(out.ownerOutcome.phase, 'unverified'); return true;
  });
  assert.equal(f.descendants.length, 2);
});

test('owner host: a fresh read-only result wait crosses listener shutdown and reaches the saved outcome', { timeout: 45000 }, async t => {
  const { host, client, f } = await fixture(t, { native: true });
  const unlink = fs.unlink;
  const open = fs.open;
  let release, notifyClosing, notifyRemoved, removeDuringRead = false, crossedRemoval = false;
  const gate = new Promise(resolve => { release = resolve; });
  const closing = new Promise(resolve => { notifyClosing = resolve; });
  const removed = new Promise(resolve => { notifyRemoved = resolve; });
  const mock = t.mock.method(fs, 'unlink', async function (file) {
    if (file !== host.descriptorPath) return unlink.call(this, file);
    notifyClosing();
    await gate;
    await unlink.call(this, file);
    notifyRemoved();
  });
  const openMock = t.mock.method(fs, 'open', async function (file, ...args) {
    if (file === host.descriptorPath && removeDuringRead && !crossedRemoval) {
      crossedRemoval = true;
      release();
      await removed;
    }
    return open.call(this, file, ...args);
  });
  const q = stopping();
  const args = ['--result', host.descriptorPath, '--request-id', q.operationId, '--wait-ms'];
  try {
    assert.equal((await client.request(q)).status, 'pending');
    await closing;
    await assert.rejects(executeLb([...args, '120']), error => {
      assert.equal(error.code, 2);
      const result = JSON.parse(error.stdout);
      assert.equal(result.status, 'unknown');
      assert.equal(result.waitTimedOut, true);
      assert.equal(result.actionMayHaveCompleted, false);
      assert.deepEqual(result.readDiagnostic, { stage: 'wait', reason: 'expired' });
      assert.equal(result.operationId, q.operationId);
      return true;
    });
    // More than the ordinary 1.5s publication cap, still inside this read's budget.
    const waiting = run([...args, '4000']);
    await new Promise(resolve => setTimeout(resolve, 1650));
    removeDuringRead = true;
    const result = await waiting;
    assert.equal(result.status, 'complete', JSON.stringify(result));
    assert.equal(crossedRemoval, true);
    assert.equal(result.evidence, 'saved-owner-outcome');
    assert.equal(result.operationId, q.operationId);
    assert.equal((await host.completion).ownerOutcome.phase, 'closed');
    const absentId = crypto.randomUUID();
    await assert.rejects(executeLb(['--result', host.descriptorPath, '--request-id', absentId, '--wait-ms', '3000']), error => {
      const report = JSON.parse(error.stdout);
      assert.equal(error.code, 2);
      assert.equal(report.status, 'refused');
      assert.equal(report.code, 'OWNER_MAINTENANCE_UNKNOWN_OPERATION');
      assert.equal(report.operationId, absentId);
      assert.equal(report.waitTimedOut, undefined);
      return true;
    });
    assert.deepEqual(f.stopCalls, ['controller', 'worker']);
  } finally { release(); openMock.mock.restore(); mock.mock.restore(); }
});

test('owner host: foreign descriptor and receipt are preserved, cleanup/publication failure cannot produce successful completion', { timeout: 90000 }, async t => {
  for (const replacement of ['descriptor', 'receipt']) await t.test(replacement, async t => {
    const owned = await fixture(t); owned.expectedHostFailure = true;
    const file = replacement === 'descriptor' ? owned.host.descriptorPath : path.join(owned.f.directory, CLOSED);
    if (replacement === 'descriptor') await fs.rename(file, file + '.original');
    await fs.writeFile(file, 'foreign-important-data', { mode: 0o600 });
    await assert.rejects(owned.host.stop(), e => {
      assert.equal(e.code, 'WORKER_OWNER_HOST_UNVERIFIED'); assert.equal(e.outcome.result.terminal.workerExitVerified, true);
      assert.deepEqual(e.outcome.ownerOutcome.failureStages, [replacement === 'receipt' ? 'receipt-publication' : 'control-cleanup']);
      assert.equal(e.outcome.ownerOutcome.controlCleanupVerified, replacement === 'receipt');
      assert.equal(e.outcome.ownerOutcome.operationResultsVerified, true);
      assert.equal(e.outcome.receiptPublished, replacement === 'descriptor');
      return true;
    });
    assert.equal(await fs.readFile(file, 'utf8'), 'foreign-important-data');
    await assert.rejects(connectOwnerMaintenance(owned.host.descriptorPath));
  });
});

test('owner host: only a directory-synced receipt becomes readable', { timeout: 120000 }, async t => {
  for (const mode of ['success', 'partial write', 'directory sync failure', 'receipt replacement']) {
    await t.test(mode, { timeout: 45000 }, async t => {
      const owned = await fixture(t, { native: true });
      owned.expectedHostFailure = mode !== 'success';
      const { f, host } = owned;
      const target = path.join(f.directory, CLOSED);
      const steps = [];
      const open = fs.open;
      const patch = t.mock.method(fs, 'open', async function (file, ...args) {
        const handle = await open.call(this, file, ...args);
        if (path.basename(file).startsWith('.owner-result-') && args[0] === 'wx') {
          const sync = handle.sync.bind(handle), write = handle.writeFile.bind(handle);
          if (mode === 'partial write') handle.writeFile = async value => {
            await write(value.slice(0, 32));
            steps.push('partial write');
            throw Object.assign(new Error('Injected write failure'), { code: 'EIO' });
          };
          handle.sync = async () => { await sync(); steps.push('file synced'); };
        }
        if (file === f.directory && args[0] === (constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW)) {
          const sync = handle.sync.bind(handle);
          handle.sync = async () => {
            steps.push('directory sync');
            assert.equal((await fs.stat(target)).nlink, 2);
            await assert.rejects(readClosedOwnerScope(host.descriptorPath), { code: 'OWNER_MAINTENANCE_UNVERIFIED' });
            if (mode === 'directory sync failure') throw Object.assign(new Error('Injected directory sync failure'), { code: 'EIO' });
            if (mode === 'receipt replacement') {
              await fs.rename(target, target + '.original');
              await fs.writeFile(target, 'foreign-important-data', { mode: 0o600, flag: 'wx' });
            }
            await sync();
          };
        }
        return handle;
      });
      try {
        if (mode === 'success') {
          assert.equal((await host.stop()).ownerOutcome.phase, 'closed');
          assert.equal((await fs.stat(target)).nlink, 1);
          assert.equal((await readClosedOwnerScope(host.descriptorPath)).context.workerRuntimeInstanceId, f.registry.context.workerRuntimeInstanceId);
        } else {
          const operationId = crypto.randomUUID();
          const finishing = mode === 'directory sync failure'
            ? executeLb(['--stop', host.descriptorPath, '--request-id', operationId, '--reason', 'stop', '--ack', ACK, '--wait-ms', '20000'])
            : null;
          const cliFailure = finishing && assert.rejects(finishing, error => {
            assert.equal(error.code, 2);
            const result = JSON.parse(error.stdout);
            assert.equal(result.status, 'unknown');
            assert.equal(result.operationId, operationId);
            return true;
          });
          await assert.rejects(finishing ? host.completion : host.stop(), error => {
            assert.equal(error.code, 'WORKER_OWNER_HOST_UNVERIFIED');
            assert.equal(error.outcome.receiptPublished, false);
            assert.equal(error.outcome.result.terminal.workerExitVerified, true);
            assert.deepEqual(error.outcome.ownerOutcome.failureStages, ['receipt-publication']);
            assert.equal(error.outcome.ownerOutcome.terminalCleanupVerified, true);
            assert.equal(error.outcome.ownerOutcome.sessionResourceCleanupVerified, true);
            assert.equal(error.outcome.ownerOutcome.controlCleanupVerified, true);
            assert.equal(error.outcome.ownerOutcome.operationResultsVerified, true);
            return true;
          });
          await cliFailure;
          await assert.rejects(readClosedOwnerScope(host.descriptorPath));
        }
        assert.deepEqual(steps, mode === 'partial write' ? ['partial write'] : ['file synced', 'directory sync']);
        const staging = (await fs.readdir(f.directory)).filter(name => name.startsWith('.owner-result-'));
        if (mode === 'partial write') await assert.rejects(fs.lstat(target), { code: 'ENOENT' });
        if (mode === 'directory sync failure') assert.equal((await fs.stat(target)).nlink, 2);
        if (mode === 'receipt replacement') assert.equal(await fs.readFile(target, 'utf8'), 'foreign-important-data');
        assert.equal(staging.length, ['directory sync failure', 'receipt replacement'].includes(mode) ? 1 : 0);
      } finally { patch.mock.restore(); }
    });
  }
});

test('owner host: forged/duplicate hosts and altered saved scope never acquire authority or overwrite the live host', { timeout: 45000 }, async t => {
  const { f, raw, host } = await fixture(t);
  await assert.rejects(hostOwnerSession({ registry: f.registry, session: { ...raw } }), /UNVERIFIED/);
  await assert.rejects(hostOwnerSession({ registry: f.registry, session: raw }), /UNVERIFIED/);
  assert.equal((await raw.status()).phase, 'open');
  await host.stop();
  const file = path.join(f.directory, CLOSED), original = JSON.parse(await fs.readFile(file));
  const legacy = structuredClone(original);
  delete legacy.final.ownerOutcome.failureStages;
  delete legacy.final.ownerOutcome.terminalCleanupVerified;
  await fs.writeFile(file, JSON.stringify(legacy));
  assert.equal((await (await connectOwnerMaintenance(host.descriptorPath)).request({ action: 'status' })).ownerOutcome.phase, 'closed');
  for (const value of [{ ...original, binding: { ...original.binding, executionId: crypto.randomUUID() } },
    { ...original, final: { ...original.final, ownerOutcome: { ...original.final.ownerOutcome, failureStages: ['receipt-publication'] } } },
    { ...original, final: { ...original.final, result: { ...original.final.result, phase: 'open' } } }]) {
    await fs.writeFile(file, JSON.stringify(value)); await assert.rejects(connectOwnerMaintenance(host.descriptorPath));
  }
});

test('owner host: a lost native E2 ACK is recorded separately from verified local close stages', { timeout: 45000 }, async t => {
  const owned = await fixture(t, { native: true });
  owned.expectedHostFailure = true;
  owned.f.loseStopAck = true;
  await assert.rejects(owned.host.stop(), error => {
    const report = error.outcome;
    assert.equal(report.result.terminal.status, 'unknown');
    assert.equal(report.receiptPublished, true);
    assert.deepEqual(report.ownerOutcome.failureStages, ['e2']);
    assert.equal(report.ownerOutcome.controlCleanupVerified, true);
    assert.equal(report.ownerOutcome.operationResultsVerified, true);
    assert.equal(report.ownerOutcome.sessionResourceCleanupVerified, true);
    return true;
  });
  const saved = await connectOwnerMaintenance(owned.host.descriptorPath);
  assert.deepEqual((await saved.request({ action: 'status' })).ownerOutcome.failureStages, ['e2']);
  assert.deepEqual(owned.f.stopCalls, ['controller']);
});

test('owner host: bounded full operation history survives shutdown and an already pinned receipt cannot be replaced', { timeout: 45000 }, async t => {
  const { f, host, client } = await fixture(t), state = (await client.request({ action: 'status' })).result;
  const ids = [];
  for (let i = 0; i < 16; i++) {
    const q = { ...handoff(state), expectedEpoch: state.epoch + 1 }; ids.push(q.operationId);
    assert.equal((await client.request(q)).status, 'pending');
    let result;
    do { result = await client.request({ action: 'result', operationId: q.operationId }); if (result.status === 'pending') await new Promise(r => setTimeout(r, 10)); } while (result.status === 'pending');
    assert.equal(result.code, 'OWNER_MAINTENANCE_STALE_MCP');
  }
  await host.stop();
  const file = path.join(f.directory, CLOSED), text = await fs.readFile(file, 'utf8');
  assert.ok(Buffer.byteLength(text) > 4096); assert.equal(JSON.parse(text).operations.length, 16);
  const originalStat = fs.lstat; let transition = true;
  const mock = t.mock.method(fs, 'lstat', async function (name, ...args) {
    const st = await originalStat.call(this, name, ...args);
    if (name === file && transition) { transition = false; return Object.assign(Object.create(st), { nlink: 2, ctimeMs: st.ctimeMs - 1 }); }
    return st;
  });
  const saved = await connectOwnerMaintenance(host.descriptorPath);
  mock.mock.restore(); assert.equal(transition, false, 'publication-before-unlink observation was exercised');
  assert.equal((await saved.request({ action: 'result', operationId: ids[0] })).code, 'OWNER_MAINTENANCE_STALE_MCP');
  await fs.rename(file, file + '.original'); await fs.writeFile(file, text, { mode: 0o600 });
  await assert.rejects(saved.request({ action: 'status' }));
  assert.equal(f.descendants.length, 1);
});

test('owner foreground CLI requires explicit acknowledgement before setup', async () => {
  const script = path.join(__dirname, '../scripts/owner-start.cjs');
  const { stdout } = await execute(process.execPath, [script, '--help']);
  assert.match(stdout, /--state-dir .*--workspace .*--transport-dir .*--ack/);
  await assert.rejects(execute(process.execPath, [script, '--state-dir', '/must-not-open',
    '--workspace', 'test', '--transport-dir', '/must-not-open', '--ack', 'wrong']), error => {
    assert.equal(error.code, 2);
    assert.equal(error.stdout, '');
    assert.match(error.stderr, /^Usage:/);
    return true;
  });
});

test('owner foreground refuses invalid scope and failed startup without publishing readiness', { timeout: 35000 }, async t => {
  const f = await nativeProductFixture(t, { deferRegistry: true });
  const options = { directory: f.directory, workspaceId: f.workspace.id, transportDirectory: f.transportDirectory };
  let published = 0;
  const dependencies = { bindManager: f.bindManager, publishReady: () => { published++; } };
  const handlers = process.listeners('SIGTERM');
  const configPath = path.join(f.directory, 'prototype.json');
  const config = await fs.readFile(configPath, 'utf8');
  await assert.rejects(runOwnerForeground({ ...options, directory: '/' + 'x'.repeat(72) }, dependencies), { code: 'OWNER_START_PATH_LIMIT' });
  await assert.rejects(runOwnerForeground({ ...options, workspaceId: 'another' }, dependencies), { code: 'OWNER_START_WORKSPACE_REFUSED' });
  await assert.rejects(runOwnerForeground({ ...options, transportDirectory: f.root }, dependencies), { code: 'OWNER_START_TRANSPORT_LOCATION_REFUSED' });
  const readyBuild = path.join(f.transportDirectory, 'ready-transport-build.json');
  await fs.chmod(readyBuild, 0o644);
  await assert.rejects(runOwnerForeground(options, dependencies), { code: 'READY_ARTIFACT_UNVERIFIED' });
  await fs.chmod(readyBuild, 0o600);
  await fs.chmod(configPath, 0o644);
  await assert.rejects(runOwnerForeground(options, dependencies), { code: 'OWNER_START_PRIVATE_STATE_REQUIRED' });
  await fs.chmod(configPath, 0o600);
  const stale = path.join(f.directory, CLOSED);
  await fs.writeFile(stale, 'old state', { mode: 0o600, flag: 'wx' });
  await assert.rejects(runOwnerForeground(options, dependencies), { code: 'OWNER_START_FRESH_STATE_REQUIRED' });
  assert.equal(await fs.readFile(stale, 'utf8'), 'old state');
  await fs.unlink(stale);
  await fs.writeFile(configPath, config.replace(f.context.deadline, '2000-01-01T00:00:00.000Z'));
  await assert.rejects(runOwnerForeground(options, dependencies), { code: 'OWNER_START_DEADLINE_REFUSED' });
  await fs.writeFile(configPath, config);
  assert.deepEqual(await fs.readdir(f.directory), ['prototype.json']);
  f.beforeSubmit = () => { throw new Error('FIXTURE_REFUSED_SUBMIT'); };
  await assert.rejects(runOwnerForeground(options, dependencies), error => {
    assert.equal(error.message, 'WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED');
    assert.equal(error.startup.failureStage, 'submit-worker');
    assert.equal(error.startup.deploymentReady, false);
    return true;
  });
  assert.equal(published, 0);
  assert.deepEqual(f.calls, ['worker']);
  assert.deepEqual(f.stopCalls, []);
  assert.deepEqual(process.listeners('SIGTERM'), handlers);
  assert.equal((await fs.readdir(f.directory)).includes('owner-maintenance.json'), false);
});

test('owner foreground stops once when ready output fails', { timeout: 45000 }, async t => {
  const f = await nativeProductFixture(t, { deferRegistry: true });
  let descriptor;
  await assert.rejects(runOwnerForeground({ directory: f.directory, workspaceId: f.workspace.id, transportDirectory: f.transportDirectory }, {
    bindManager: f.bindManager,
    publishReady(report) { descriptor = report.descriptorPath; throw new Error('FIXTURE_BROKEN_OUTPUT'); }
  }), { code: 'OWNER_START_READY_OUTPUT_FAILED' });
  assert.deepEqual(f.stopCalls, ['controller', 'worker']);
  const saved = await lbOwner(['--status', descriptor]);
  assert.equal(saved.ownerOutcome.phase, 'closed');
  assert.equal(saved.binding.deadline, f.context.deadline);
});

for (const trigger of ['CLI', 'SIGTERM', 'startup-signal']) test('owner foreground child: ' + trigger + ' completes, exits naturally and saved status works with the owner gone', { timeout: 60000 }, async t => {
  const child = fork(path.join(__dirname, 'fixtures/worker-owner-host-entry.cjs'), [trigger], { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  const owner = key(await processIdentity(child.pid)); let ready, output = '', errors = '';
  child.stdout.on('data', b => { output += b; }); child.stderr.on('data', b => { errors += b; });
  const exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  t.after(async () => {
    const identities = [owner, ...(ready?.roles || []), ready?.mcp, ready?.receiver].filter(Boolean);
    for (const identity of identities) {
      try { const current = await processIdentity(identity.pid); if (current.startTime !== identity.startTime || current.bootId !== identity.bootId || ['Z', 'X'].includes(current.state)) continue;
        await live(key(identity)); process.kill(identity.pid, 'SIGTERM'); }
      catch (e) { if (!['ENOENT', 'ESRCH'].includes(e.code)) throw e; }
    }
    if (child.exitCode === null && child.signalCode === null) await exited;
    if (ready) await fs.rm(await reportedFixtureBase(ready.directory), { recursive: true, force: true });
  });
  ready = await new Promise((resolve, reject) => { child.once('message', resolve); child.once('error', reject); child.once('exit', () => { if (!ready) reject(new Error('OWNER_HOST_CHILD_START_FAILED: ' + errors)); }); });
  if (trigger === 'startup-signal') {
    assert.deepEqual(await exited, { code: 0, signal: null }, errors);
    assert.equal(ready.status, 'closed');
    assert.deepEqual(JSON.parse(output).stopCalls, ['controller', 'worker']);
    const saved = await lbOwner(['--status', ready.descriptorPath]);
    assert.equal(saved.ownerOutcome.phase, 'closed');
    assert.equal(saved.binding.deadline, ready.deadline);
    return;
  }
  assert.deepEqual(ready.owner, owner);
  assert.equal(ready.status, 'ready');
  assert.equal(ready.workspaceId, 'native-startup-test');
  assert.equal(ready.descriptorPath, path.join(ready.directory, 'owner-maintenance.json'));
  assert.equal(ready.admitted, false);
  assert.equal(ready.deploymentReady, false);
  let operationId;
  const client = trigger === 'CLI' ? await connectOwnerMaintenance(ready.descriptorPath) : null;
  if (trigger === 'CLI') {
    await assert.rejects(executeLb(['--jobs', ready.descriptorPath]), { code: 2 });
    operationId = crypto.randomUUID();
    const result = await lbOwner(['--stop', ready.descriptorPath, '--request-id', operationId, '--reason', 'stop', '--ack', ACK, '--wait-ms', '20000']);
    assert.equal(result.status, 'complete', JSON.stringify(result));
  } else { await live(owner); child.kill('SIGTERM'); }
  assert.deepEqual(await exited, { code: 0, signal: null }, errors);
  if (client) {
    // Reproduce the safe publication boundary: a staged receipt has two links.
    const receipt = path.join(ready.directory, CLOSED), staging = receipt + '.test-staging';
    await fs.link(receipt, staging);
    try {
      const before = performance.now();
      await assert.rejects(client.request({ action: 'result', operationId }, {
        deadline: process.hrtime.bigint() + 100000000n
      }), { code: 'OWNER_MAINTENANCE_WAIT_EXPIRED', operationId });
      assert.ok(performance.now() - before < 800);
    } finally { await fs.unlink(staging); }
    assert.equal((await client.request({ action: 'result', operationId })).evidence, 'saved-owner-outcome');
  }
  const query = trigger === 'CLI' ? lbOwner : cli;
  const saved = await query(['--status', ready.descriptorPath]); assert.equal(saved.evidence, 'saved-owner-outcome');
  assert.equal(saved.binding.deadline, ready.deadline);
  assert.equal(saved.ownerOutcome.phase, 'closed'); assert.equal(saved.ownerOutcome.reason, 'stop');
  if (operationId) assert.equal((await query(['--result', ready.descriptorPath, '--request-id', operationId])).result.phase, 'closed');
  const jobArgs = ['--job', ready.descriptorPath, ready.jobId];
  const job = await query([...jobArgs, '--log-offset', '0', '--log-bytes', '4']);
  assert.equal(job.evidence, 'saved-job-archive');
  assert.equal(job.result.sourceRuntimeInstanceId, saved.binding.workerRuntimeInstanceId);
  assert.equal(job.result.success, true);
  assert.equal(job.result.output, 'ab界cd');
  assert.equal(job.result.archivedLog.content, 'ab');
  assert.equal(job.result.archivedLog.nextOffset, 2);
  const next = await query([...jobArgs, '--log-offset', '2']);
  assert.equal(next.result.archivedLog.content, '界cd');
  assert.equal(next.result.archivedLog.hasMore, false);
  if (trigger === 'CLI') {
    // Reading committed output after the original deadline does not renew it.
    const clock = t.mock.method(Date, 'now', () => Date.parse(saved.binding.deadline) + 1);
    try {
      assert.equal((await readOwnerJob(ready.descriptorPath, ready.jobId)).result.success, true);
      assert.equal((await listOwnerJobs(ready.descriptorPath)).jobs.length, 1);
    }
    finally { clock.mock.restore(); }
    const reject = (code, args = jobArgs) => assert.rejects(executeLb(args), e => {
      const report = JSON.parse(e.stdout);
      assert.equal(e.code, 2);
      assert.equal(report.code, code);
      assert.equal(report.result, undefined);
      return true;
    });
    await reject('INVALID_LOG_RANGE', [...jobArgs, '--log-offset', '3']);
    await reject('INVALID_LOG_RANGE', [...jobArgs, '--log-offset', '8']);
    const archive = path.join(ready.directory, 'jobs');
    const metadata = path.join(archive, ready.jobId + '.json');
    const log = path.join(archive, ready.jobId + '.log');
    const original = JSON.parse(await fs.readFile(metadata));
    const originalLog = await fs.readFile(log);
    const names = await fs.readdir(archive);
    const indexArgs = ['--jobs', ready.descriptorPath];
    const index = await lbOwner(indexArgs);
    assert.equal(index.evidence, 'saved-job-index');
    assert.equal(index.workerRuntimeInstanceId, saved.binding.workerRuntimeInstanceId);
    const confirmed = { jobId: ready.jobId, createdAt: new Date(original.createdAt).toISOString(),
      resultState: 'confirmed', status: 'exited', success: true, archiveState: 'complete' };
    assert.deepEqual(index.jobs, [confirmed]);
    await assert.rejects(executeLb([...indexArgs, '--log-offset', '0']), { code: 2 });
    const now = Date.now();
    const candidates = [
      ['interrupted', { snapshot: null, createdAt: now }],
      ['expired', { createdAt: now - DEFAULTS.retentionMs - 1000 }],
      ['foreign-worker', { runtimeInstanceId: crypto.randomUUID() }],
      ['foreign-workspace', { workspaceId: 'some-other-workspace' }],
      ['log-missing', { snapshot: { ...original.snapshot, jobId: 'log-missing' } }]
    ];
    for (const [jobId, changed] of candidates) {
      await fs.writeFile(path.join(archive, jobId + '.json'),
        JSON.stringify({ ...original, jobId, ...changed }), { mode: 0o600 });
    }
    assert.deepEqual((await lbOwner(indexArgs)).jobs, [
      { jobId: 'interrupted', createdAt: new Date(now).toISOString(), resultState: 'interrupted' },
      confirmed,
      { jobId: 'log-missing', createdAt: confirmed.createdAt, resultState: 'unverified' }
    ]);
    for (const [jobId] of candidates) await fs.unlink(path.join(archive, jobId + '.json'));
    const scan = t.mock.method(fs, 'opendir', async () => ({
      async *[Symbol.asyncIterator]() {
        for (let i = 0; i <= DEFAULTS.maxJobs * 4; i++) yield { name: i + '.tmp' };
      }
    }));
    try { await assert.rejects(listOwnerJobs(ready.descriptorPath), { code: 'OWNER_JOB_INDEX_LIMIT' }); }
    finally { scan.mock.restore(); }
    await fs.writeFile(metadata, JSON.stringify({ ...original, snapshot: null }));
    await reject('JOB_INTERRUPTED');
    await fs.writeFile(metadata, JSON.stringify({ ...original, runtimeInstanceId: crypto.randomUUID() }));
    await reject('JOB_NOT_FOUND');
    await fs.writeFile(metadata, JSON.stringify({ ...original, createdAt: Date.now() - 25 * 3600000 }));
    await reject('JOB_NOT_FOUND');
    await fs.writeFile(metadata, JSON.stringify(original));
    const extraLink = log + '.link';
    await fs.link(log, extraLink);
    await reject('OWNER_JOB_UNVERIFIED');
    await fs.unlink(extraLink);
    const lock = path.join(archive, '.lock');
    await fs.writeFile(lock, 'foreign lock', { mode: 0o600, flag: 'wx' });
    await reject('OWNER_JOB_UNVERIFIED');
    await reject('OWNER_JOB_UNVERIFIED', indexArgs);
    assert.equal(await fs.readFile(lock, 'utf8'), 'foreign lock');
    await fs.unlink(lock);
    assert.deepEqual(await fs.readdir(archive), names);
    assert.deepEqual(await fs.readFile(log), originalLog);
    const config = path.join(ready.directory, 'prototype.json');
    const current = JSON.parse(await fs.readFile(config));
    current.workspaces[0].commands = false;
    await fs.writeFile(config, JSON.stringify(current));
    await reject('OWNER_JOB_ACCESS_REFUSED');
    await reject('OWNER_JOB_ACCESS_REFUSED', indexArgs);
    assert.equal((await cli(['--status', ready.descriptorPath])).ownerOutcome.phase, 'closed');
  }
  for (const identity of [owner, ...ready.roles, ready.mcp, ready.receiver]) {
    try { const p = await processIdentity(identity.pid); assert.ok(p.startTime !== identity.startTime || p.bootId !== identity.bootId || ['Z', 'X'].includes(p.state)); }
    catch (e) { if (!['ENOENT', 'ESRCH'].includes(e.code)) throw e; }
  }
  assert.deepEqual(JSON.parse(output.trim()).stopCalls, ['controller', 'worker']);
});
