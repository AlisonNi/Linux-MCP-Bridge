'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { fork } = require('node:child_process');
const { createFixture } = require('../scripts/worker-check.cjs');
const { controller, mcpClient } = require('../scripts/worker-mcp-check.cjs');
const { processIdentity } = require('../src/worker-prototype.cjs');
const { attachPrototypeBackend } = require('../src/worker-mcp.cjs');
const { openInstanceRegistry, createInstanceManager } = require('../src/worker-instances.cjs');
const { createInstanceProtocol } = require('../src/worker-instance-events.cjs');
const { authorizationFingerprint, runGuardEvent, createInjectedGuardManager } = require('../src/worker-guard.cjs');
const { readLifecycleRecords } = require('../src/worker-lifecycle.cjs');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const key = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
async function setup(t, options = {}) {
  const env = await createFixture(options), controllers = [];
  t.after(async () => { for (const c of controllers) await c.close(); await env.close(); });
  const info = await env.client.call('info'), first = await controller(env, info); controllers.push(first);
  const backend = await attachPrototypeBackend({ configPath: env.configPath, socketPath: env.socketPath,
    expectedRuntimeInstanceId: info.runtimeInstanceId, until: info.deadline });
  const directory = path.join(env.state, 'instances-v2'); await fs.mkdir(directory, { mode: 0o700 });
  let guardChild;
  if (options.independentGuard) {
    guardChild = fork(path.join(__dirname, 'fixtures/worker-instance-event-guard.cjs'), [env.state, directory], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    t.after(async () => { if (guardChild.exitCode === null && guardChild.signalCode === null) { const done = new Promise(r => guardChild.once('exit', r)); guardChild.kill('SIGKILL'); await done; } });
    await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error('GUARD_READY_TIMEOUT')), 5000); guardChild.once('message', m => { clearTimeout(timer); m.ready ? resolve() : reject(new Error('GUARD_NOT_READY')); }); });
  }
  const context = { bootId: info.processIdentity.bootId, workerRuntimeInstanceId: info.runtimeInstanceId,
    workspace: { id: env.workspace.id, root: env.root, dev: String(backend.rootStat.dev), ino: String(backend.rootStat.ino) },
    deadline: info.deadline, authorizationHash: authorizationFingerprint(backend.workspace, backend.deadline) };
  const registry = await openInstanceRegistry({ directory, context }), entries = {}, calls = [];
  let foreign = false;
  async function bind(role, pid, index) {
    const entry = await registry.allocate(role);
    entries[role] = await registry.bind(entry.generationId, { unit: entry.unit, invocationId: String(index).repeat(32),
      processIdentity: key(await processIdentity(pid)), controlGroup: '/event-v2/' + entry.unit,
      managerHierarchy: 'systemd-v1', killMode: 'control-group' });
  }
  await bind('worker', env.worker.pid, 1); await bind('controller', first.worker.pid, 2); await bind('guard', guardChild?.pid || process.pid, 3);
  const live = async expected => {
    try { const p = await processIdentity(expected.pid); return same(key(p), expected) && !['Z', 'X'].includes(p.state); }
    catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
  };
  const driver = {
    inspect: async expected => ({ unit: await live(expected.processIdentity) ? { ...expected,
      ...(foreign && expected.unit === entries.worker.unit ? { invocationId: 'f'.repeat(32) } : {}) } : null,
    lastInvocationId: expected.invocationId, groupEmpty: !await live(expected.processIdentity) }),
    stop: async (expected, { reason }) => {
      calls.push({ unit: expected.unit, reason });
      if (foreign || !await live(expected.processIdentity)) return { matched: false };
      if (expected.unit === entries.controller.unit) {
        if (reason === 'panic') await first.finish('panic'); else await first.close();
      } else if (expected.unit === entries.worker.unit) { env.worker.kill('SIGTERM'); await env.exited; }
      else throw new Error('GUARD_SELF_STOP_REFUSED');
      return { matched: true };
    }
  };
  const manager = createInstanceManager({ registry, driver }), generations = Object.fromEntries(Object.entries(entries).map(([r, e]) => [r, e.generationId]));
  const protocol = await createInstanceProtocol({ registry, manager, generations, stateDirectory: env.state });
  const issuer = await protocol.prepare(backend), client = await mcpClient(first.port, env.workspace.token);
  let resolveChild;
  guardChild?.on('message', async message => {
    if (message.result) { resolveChild?.(message.result); return; }
    if (!['inspect', 'stop'].includes(message.method)) return;
    try { const value = await driver[message.method](message.expected, message.options); if (guardChild.connected) guardChild.send({ reply: true, id: message.id, value }, () => {}); }
    catch { if (guardChild.connected) guardChild.send({ reply: true, id: message.id, error: true }, () => {}); }
  });
  const childRun = async () => {
    let timer;
    try { return await Promise.race([new Promise(resolve => { resolveChild = resolve; guardChild.send({ run: true, generations }); }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('GUARD_RUN_TIMEOUT')), 20000); })]); }
    finally { clearTimeout(timer); resolveChild = null; }
  };
  return { ...env, info, first, backend, registry, manager, generations, protocol, issuer, entries, driver, calls, client, childRun,
    makeForeign: () => { foreign = true; },
    reconnect: async () => { const c = await controller(env, info); controllers.push(c); return { controller: c, client: await mcpClient(c.port, env.workspace.token) }; },
    eventPath: name => path.join(env.state, 'lifecycle-v2-' + generations.controller, name) };
}
async function pending(f) {
  return (await f.client.call('run_command', { command: 'printf x >> counter; while [ ! -f release ]; do sleep 0.05; done; printf EVENT_V2_DONE', timeoutSeconds: 15 })).structuredContent;
}

test('v2 event: independent guard process keeps the original real MCP job; replay only observes retired controller and never repeats actions', async t => {
  const f = await setup(t, { independentGuard: true }), job = await pending(f); await f.protocol.writeEvent('controller-exit');
  await f.issuer.prepareHandoff(() => f.first.finish('handoff'));
  const result = await f.childRun(); assert.equal(result.status, 'kept'); assert.equal(result.verified, true);
  assert.equal(result.instanceBindingVersion, 2); assert.equal(result.deploymentReady, false);
  await assert.rejects(f.protocol.writeEvent('panic'), /WORKER_GUARD_EVENT_EXISTS/);
  await assert.rejects(fs.stat(f.eventPath('stop.json')), { code: 'ENOENT' });
  const calls = f.calls.length, again = await f.childRun(); assert.equal(again.status, 'kept');
  assert.equal(again.replayedEvent, true); assert.equal(again.permitConsumed, false); assert.equal(f.calls.length, calls);
  const next = await f.reconnect(), jobs = (await next.client.call('list_commands')).structuredContent.jobs;
  assert.equal(jobs[0].jobId, job.jobId); assert.equal(jobs[0].completed, false);
  await next.client.call('write_file', { path: 'release', expectedVersion: 'new', content: 'done' });
  assert.equal((await next.client.call('get_command_output', { jobId: job.jobId, waitMs: 3000 })).structuredContent.success, true);
  assert.equal(await fs.readFile(path.join(f.root, 'counter'), 'utf8'), 'x'); await next.controller.finish('stop');
  const ledger = await f.registry.inspect(); assert.equal(ledger.entries.find(e => e.role === 'controller').state, 'retired');
  assert.equal(ledger.execution.state, 'complete');
  await assert.rejects(readLifecycleRecords(f.state)); // Default v1 namespace is never silently upgraded.
  for (const name of ['binding.json', 'permit.json', 'consumed.json', 'guard-event.json', 'guard-result.json', 'guard-finish.json']) {
    assert.equal((await fs.stat(f.eventPath(name))).mode & 0o777, 0o600);
    assert.ok(!(await fs.readFile(f.eventPath(name), 'utf8')).includes(f.workspace.token));
  }
});

for (const reason of ['stop', 'panic']) test('v2 event: ' + reason + ' closes the real controller/worker; retry does not stop again', async t => {
  const f = await setup(t); await pending(f); await f.protocol.writeEvent(reason);
  const result = await f.protocol.runEvent(); assert.equal(result.status, 'stopped'); assert.equal(result.verified, true);
  assert.equal((await f.exited).code, 0); assert.ok(f.first.worker.exitCode !== null || f.first.worker.signalCode !== null);
  const calls = f.calls.length; const retry = await f.protocol.runEvent(); assert.equal(retry.status, 'stopped');
  assert.equal(f.calls.length, calls); assert.equal((await f.registry.inspect()).execution.state, 'complete');
});

for (const reason of ['revoked', 'expired']) test('v2 event: ' + reason + ' remains effective after maintenance; old receipt works without config/socket', async t => {
  const f = await setup(t, { deadlineMs: reason === 'expired' ? 4000 : 45000 }); await pending(f);
  await f.issuer.prepareHandoff(() => f.first.finish('handoff'));
  if (reason === 'revoked') await f.save({ enabled: false });
  else await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(f.info.deadline) - Date.now()) + 250));
  await f.exited; await f.protocol.writeEvent(reason);
  await fs.unlink(f.configPath); await fs.rm(f.socketPath, { force: true });
  const result = await f.protocol.runEvent(); assert.equal(result.status, 'stopped'); assert.equal(result.verified, true);
  assert.equal(f.calls.length, 0); assert.equal((await f.registry.inspect()).execution.state, 'complete');
});

test('v2 event: hard controller exit without a maintenance permit stops the original worker', async t => {
  const f = await setup(t); await pending(f); await f.protocol.writeEvent('controller-exit');
  f.first.worker.kill('SIGKILL'); await f.first.exited;
  const result = await f.protocol.runEvent(); assert.equal(result.status, 'stopped'); assert.equal(result.verified, true);
  await f.exited;
});

test('v2 event: terminal stop event overrides a fresh unused maintenance permit', async t => {
  const f = await setup(t); await pending(f); await f.issuer.prepareHandoff(() => f.first.finish('handoff'));
  await f.protocol.writeEvent('panic'); const result = await f.protocol.runEvent();
  assert.equal(result.status, 'stopped'); await f.exited;
});

test('v2 event: changed current authorization cannot keep a live worker even if the workspace remains enabled', async t => {
  const f = await setup(t); await pending(f); await f.issuer.prepareHandoff(() => f.first.finish('handoff'));
  await f.protocol.writeEvent('controller-exit'); await f.save({ write: false });
  const result = await f.protocol.runEvent(); assert.equal(result.status, 'stopped'); assert.equal(result.verified, true); await f.exited;
});

test('v2 event: replacement identity refuses every stop and keeps an unknown lease; repeated event cannot take over', async t => {
  const f = await setup(t); await f.protocol.writeEvent('stop'); f.makeForeign();
  const result = await f.protocol.runEvent(); assert.equal(result.verified, false); assert.equal(f.calls.length, 0);
  assert.equal((await f.registry.inspect()).execution.state, 'active');
  const retry = await f.protocol.runEvent(); assert.equal(retry.verified, false); assert.equal(f.calls.length, 0);
  assert.equal(f.worker.exitCode, null);
});

test('v2 event: forged protocol cannot widen the default v1 runner', async () => {
  const manager = createInjectedGuardManager({ acquire() { throw new Error('UNEXPECTED'); }, snapshot() {}, stopController() {}, stopWorker() {}, finish() {} });
  const result = await runGuardEvent({ stateDirectory: '/does-not-exist', manager, protocol: { openStore() { throw new Error('UNEXPECTED'); } } });
  assert.equal(result.verified, false); assert.equal(result.code, 'WORKER_GUARD_REGISTRATION_REFUSED');
});

test('v2 event: panic during quiescence latches before lease acquisition and prevents a survival permit', async t => {
  const f = await setup(t); await pending(f); let enter, release;
  const entered = new Promise(resolve => { enter = resolve; }), gate = new Promise(resolve => { release = resolve; });
  const handoff = f.issuer.prepareHandoff(async () => { enter(); await gate; return f.first.finish('handoff'); });
  const rejected = assert.rejects(handoff, /HANDOFF_OVERRIDDEN/);
  await entered; await f.protocol.writeEvent('panic'); release(); await rejected; await f.exited;
  await assert.rejects(fs.stat(f.eventPath('permit.json')), { code: 'ENOENT' });
  const result = await f.protocol.runEvent(); assert.equal(result.status, 'stopped'); assert.equal(result.verified, true);
  assert.equal((await f.registry.inspect()).execution.state, 'complete');
});
