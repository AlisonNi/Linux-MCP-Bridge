'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { fork, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { createFixture } = require('../scripts/worker-check.cjs');
const { controller, mcpClient } = require('../scripts/worker-mcp-check.cjs');
const { attachPrototypeBackend } = require('../src/worker-mcp.cjs');
const { createLifecyclePrototype } = require('../src/worker-lifecycle.cjs');
const { processIdentity } = require('../src/worker-prototype.cjs');
const { prepareGuardRegistration, writeGuardEvent, createInjectedGuardManager, runGuardEvent } = require('../src/worker-guard.cjs');
const { TARGETS } = require('../src/worker-lifecycle.cjs');
const { main } = require('../scripts/worker-guard-run.cjs');
const execute = promisify(execFile), hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const key = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
async function living(identity) {
  try { const p = await processIdentity(identity.pid); return same(key(p), identity) && !['Z', 'X'].includes(p.state); }
  catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
}
async function setup(t, { deadlineMs = 45000 } = {}) {
  const env = await createFixture({ deadlineMs }), controllers = [], guards = [];
  t.after(async () => {
    for (const guard of guards) if (guard.exitCode === null && guard.signalCode === null) { guard.kill('SIGKILL'); await new Promise(r => guard.once('exit', r)); }
    for (const c of controllers) await c.close(); await env.close();
  });
  const info = await env.client.call('info'), first = await controller(env, info); controllers.push(first);
  const backend = await attachPrototypeBackend({ configPath: env.configPath, socketPath: env.socketPath,
    expectedRuntimeInstanceId: info.runtimeInstanceId, until: info.deadline });
  const boundUnit = (role, p) => ({ unit: TARGETS[role], invocationId: (role === 'controller' ? 'a' : 'b').repeat(32),
    processIdentity: key(p), controlGroup: '/fixture-event/' + role, managerHierarchy: 'systemd-v1', killMode: 'control-group' });
  const bound = { controller: boundUnit('controller', await processIdentity(first.worker.pid)), worker: boundUnit('worker', info.processIdentity) };
  const state = { lease: null, quarantined: false, acquireCalls: 0, snapshotCalls: 0, controllerActions: 0, workerActions: 0,
    foreign: false, changeOnStop: false, residual: false, neverEmpty: false, finishFails: false };
  const snapshot = async () => ({ controller: await living(bound.controller.processIdentity) ? bound.controller : null,
    worker: await living(bound.worker.processIdentity) ? { ...bound.worker, ...(state.foreign ? { invocationId: 'f'.repeat(32) } : {}) } : null,
    controllerLastInvocationId: bound.controller.invocationId, workerLastInvocationId: state.foreign ? 'f'.repeat(32) : bound.worker.invocationId,
    controllerGroupEmpty: !await living(bound.controller.processIdentity), workerGroupEmpty: !await living(bound.worker.processIdentity) && !state.residual });
  const legacy = { snapshot, stopController: async () => { await first.close(); return { matched: true }; },
    stopWorker: async () => { env.worker.kill('SIGTERM'); await env.exited; return { matched: true }; } };
  const lifecycle = await createLifecyclePrototype({ backend, manager: legacy });
  const binding = lifecycle.binding;
  const checkLease = lease => { assert.ok(state.lease); assert.equal(lease.leaseId, state.lease.leaseId); assert.equal(lease.bindingHash, hash(binding)); };
  const raw = {
    acquire: async expected => {
      state.acquireCalls++; assert.deepEqual(expected, binding);
      if (state.lease || state.foreign) throw new Error('WORKER_GUARD_GENERATION_BUSY');
      state.lease = { leaseId: crypto.randomUUID(), bindingHash: hash(binding), cooperative: true }; return { ...state.lease };
    },
    snapshot: async lease => { checkLease(lease); state.snapshotCalls++; return snapshot(); },
    stopController: async (expected, reason, lease) => {
      checkLease(lease); assert.deepEqual(expected, bound.controller);
      if (state.changeOnStop) state.foreign = true;
      if (state.foreign) return { matched: false };
      if (await living(bound.controller.processIdentity)) {
        state.controllerActions++;
        if (reason === 'panic') await first.finish('panic'); else await first.close();
      }
      return { matched: true };
    },
    stopWorker: async (expected, lease) => {
      checkLease(lease); assert.deepEqual(expected, bound.worker);
      if (state.foreign) return { matched: false };
      state.workerActions++;
      if (await living(bound.worker.processIdentity)) { env.worker.kill('SIGTERM'); await env.exited; }
      if (!state.neverEmpty) state.residual = false;
      return { matched: true };
    },
    finish: async (lease, outcome) => {
      checkLease(lease); if (state.finishFails) throw new Error('WORKER_PRIVATE_FINISH_DETAIL_' + env.workspace.token.toUpperCase());
      if (outcome.verified) { state.lease = null; return { released: true }; }
      state.quarantined = true; return { quarantined: true };
    }
  };
  await prepareGuardRegistration({ backend });
  const manager = createInjectedGuardManager(raw);
  const run = options => runGuardEvent({ stateDirectory: env.state, manager, ...options });
  const childGuard = async () => {
    const child = fork(path.resolve(__dirname, 'fixtures/worker-event-guard.cjs'), [env.state], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    guards.push(child); const exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
    const result = new Promise((resolve, reject) => {
      child.on('message', async message => {
        if (message.type === 'result') return resolve(message.result);
        if (message.type !== 'manager' || !Object.hasOwn(raw, message.method)) return reject(new Error('GUARD_IPC_INVALID'));
        try { const value = await raw[message.method](...message.args); child.send({ id: message.id, result: value }); }
        catch { child.send({ id: message.id, error: true }); }
      });
      child.once('error', reject); child.once('exit', () => reject(new Error('GUARD_EXITED_WITHOUT_RESULT')));
    });
    let timer;
    try {
      const value = await Promise.race([result, new Promise((_, reject) => { timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('GUARD_TEST_TIMEOUT')); }, 18000); })]);
      return { result: value, exited: await exited, pid: child.pid };
    } finally { clearTimeout(timer); }
  };
  return { ...env, info, first, backend, lifecycle, binding, managerState: state, raw, manager, run, childGuard,
    event: reason => writeGuardEvent({ stateDirectory: env.state, reason }),
    client: await mcpClient(first.port, env.workspace.token),
    reconnect: async () => { const c = await controller(env, info); controllers.push(c); return { controller: c, client: await mcpClient(c.port, env.workspace.token) }; } };
}
async function pending(env) {
  return (await env.client.call('run_command', { command: 'printf x >> counter; while [ ! -f release ]; do sleep 0.05; done; printf DONE', timeoutSeconds: 15 })).structuredContent;
}
async function read(env, name) { return JSON.parse(await fs.readFile(path.join(env.state, 'lifecycle', name), 'utf8')); }
async function change(env, name, fn) { const value = await read(env, name); await fs.writeFile(path.join(env.state, 'lifecycle', name), JSON.stringify(fn(value)), { mode: 0o600 }); }

test('event guard: independent process consumes one maintenance event and a new MCP resumes the original pending job without replay', async t => {
  const env = await setup(t), job = await pending(env); await env.event('controller-exit');
  await env.lifecycle.prepareHandoff(() => env.first.finish('handoff'));
  const before = await fs.readFile(path.join(env.state, 'worker-audit.jsonl'), 'utf8');
  const first = await env.childGuard(); assert.equal(first.exited.code, 0); assert.equal(first.result.status, 'kept');
  assert.notEqual(first.pid, env.first.worker.pid); assert.equal(first.result.atomicSystemdStop, false);
  const retry = await env.childGuard(); assert.equal(retry.result.status, 'kept'); assert.equal(retry.result.replayedEvent, true);
  const after = await fs.readFile(path.join(env.state, 'worker-audit.jsonl'), 'utf8');
  assert.equal((after.match(/worker_run/g) || []).length, (before.match(/worker_run/g) || []).length);
  const next = await env.reconnect(), listed = (await next.client.call('list_commands')).structuredContent.jobs;
  assert.equal(listed[0].jobId, job.jobId); assert.equal(listed[0].completed, false);
  await next.client.call('write_file', { path: 'release', expectedVersion: 'new', content: 'release' });
  assert.equal((await next.client.call('get_command_output', { jobId: job.jobId, waitMs: 3000 })).structuredContent.success, true);
  assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), 'x');
  await next.controller.finish('stop');
  const registration = await read(env, 'guard-registration.json'); assert.ok(!JSON.stringify(registration).includes(env.workspace.token));
  for (const name of ['guard-registration.json', 'guard-event.json', 'guard-claim.json', 'guard-result.json', 'guard-finish.json']) {
    assert.equal((await fs.stat(path.join(env.state, 'lifecycle', name))).mode & 0o777, 0o600);
    assert.ok(!(await fs.readFile(path.join(env.state, 'lifecycle', name), 'utf8')).includes(env.workspace.token));
  }
});

for (const reason of ['stop', 'panic']) test('event guard: ' + reason + ' in another process closes the old controller and real worker', async t => {
  const env = await setup(t); await pending(env); await env.event(reason);
  const first = await env.childGuard(); assert.equal(first.result.status, 'stopped'); assert.equal(first.result.verified, true);
  assert.equal(await living(env.binding.controller.processIdentity), false); assert.equal(await living(env.binding.worker.processIdentity), false);
  const actions = env.managerState.controllerActions + env.managerState.workerActions;
  const retry = await env.childGuard(); assert.equal(retry.result.verified, true); assert.equal(retry.result.replayedEvent, true);
  assert.equal(env.managerState.controllerActions + env.managerState.workerActions, actions); assert.equal(env.managerState.lease, null);
});

test('event guard: actual controller SIGKILL with no maintenance permit stops the original pending worker', async t => {
  const env = await setup(t); await pending(env); env.first.worker.kill('SIGKILL'); await env.first.exited; await env.event('controller-exit');
  const result = await env.childGuard(); assert.equal(result.result.status, 'stopped'); assert.equal((await env.exited).code, 0);
});

test('event guard: an exited worker can be verified without config or socket and without RPC', async t => {
  const env = await setup(t); await env.event('stop'); await env.first.finish('stop');
  await fs.unlink(env.configPath); await fs.unlink(env.socketPath).catch(e => { if (e.code !== 'ENOENT') throw e; });
  const audit = await fs.readFile(path.join(env.state, 'worker-audit.jsonl'), 'utf8');
  const result = await env.childGuard(); assert.equal(result.result.status, 'stopped');
  assert.equal(await fs.readFile(path.join(env.state, 'worker-audit.jsonl'), 'utf8'), audit);
  assert.equal(env.managerState.controllerActions + env.managerState.workerActions, 0);
});

for (const kind of ['revocation', 'expiry']) test('event guard: ' + kind + ' remains effective after maintenance handoff', async t => {
  const env = await setup(t, { deadlineMs: kind === 'expiry' ? 3500 : 45000 }); await pending(env);
  await env.lifecycle.prepareHandoff(() => env.first.finish('handoff'));
  if (kind === 'revocation') await env.save({ commands: false });
  await env.exited; await env.event('controller-exit');
  const result = await env.childGuard(); assert.equal(result.result.status, 'stopped');
  assert.equal(result.result.receiptReason, kind === 'expiry' ? 'expired' : 'revoked');
});

test('event guard: stop record overrides a valid maintenance permit', async t => {
  const env = await setup(t); await pending(env); await env.event('controller-exit');
  await env.lifecycle.prepareHandoff(() => env.first.finish('handoff'));
  await fs.writeFile(path.join(env.state, 'lifecycle', 'stop.json'), JSON.stringify({ binding: env.binding, reason: 'panic' }), { mode: 0o600 });
  const result = await env.childGuard(); assert.equal(result.result.status, 'stopped'); assert.equal(await living(env.binding.worker.processIdentity), false);
});

test('event guard: changed original authorization cannot keep work even when the current config is enabled', async t => {
  const env = await setup(t); await pending(env); await env.event('controller-exit');
  await env.lifecycle.prepareHandoff(() => env.first.finish('handoff')); await env.save({ write: false });
  const result = await env.childGuard(); assert.equal(result.result.status, 'stopped');
  assert.equal(await living(env.binding.worker.processIdentity), false);
});

test('event guard: generation change just before an action refuses replacement stop and quarantines the lease', async t => {
  const env = await setup(t); await pending(env); await env.event('panic'); env.managerState.changeOnStop = true;
  const result = await env.run(); assert.equal(result.status, 'unverified'); assert.equal(env.managerState.quarantined, true);
  assert.equal(env.managerState.controllerActions + env.managerState.workerActions, 0);
  assert.equal(await living(env.binding.controller.processIdentity), true); assert.equal(await living(env.binding.worker.processIdentity), true);
  const calls = env.managerState.acquireCalls; const retry = await env.run(); assert.equal(retry.code, 'WORKER_GUARD_EVENT_INCOMPLETE');
  assert.equal(env.managerState.acquireCalls, calls);
});

test('event guard: timeout quarantines a generation and late callbacks cannot start later stop actions', async t => {
  const env = await setup(t); await env.event('panic');
  let release;
  const blocked = new Promise(resolve => { release = resolve; }); env.raw.snapshot = async () => blocked;
  const result = await env.run({ limits: { managerMs: 50, totalMs: 1000 } });
  assert.equal(result.status, 'unverified'); assert.equal(env.managerState.quarantined, true); assert.ok(env.managerState.lease);
  release({ controller: env.binding.controller, worker: env.binding.worker });
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(env.managerState.controllerActions + env.managerState.workerActions, 0);
});

test('event guard: an in-flight wall-clock rollback cannot extend the cleanup or authorize a later stop action', async t => {
  const env = await setup(t); await env.event('panic');
  const now = Date.now, snapshot = env.raw.snapshot;
  env.raw.snapshot = async lease => { const result = await snapshot(lease); Date.now = () => now() - 60001; return result; };
  let result;
  try { result = await env.run(); } finally { Date.now = now; }
  assert.equal(result.status, 'unverified'); assert.equal(env.managerState.quarantined, true);
  assert.equal(env.managerState.controllerActions + env.managerState.workerActions, 0);
});

test('event guard: a claimed event with no terminal observation is not automatically taken over', async t => {
  const env = await setup(t), event = await env.event('panic');
  await fs.writeFile(path.join(env.state, 'lifecycle', 'guard-claim.json'), JSON.stringify({ eventId: event.eventId, bindingHash: hash(env.binding) }), { mode: 0o600 });
  const r = await env.run(); assert.equal(r.code, 'WORKER_GUARD_EVENT_INCOMPLETE'); assert.equal(env.managerState.acquireCalls, 0);
});

test('event guard: malformed/expired/wrong registration events refuse before manager acquisition', async t => {
  const env = await setup(t); await env.event('panic'); const original = await read(env, 'guard-event.json');
  for (const update of [e => ({ ...e, bindingHash: '0'.repeat(64) }), e => ({ ...e, registrationHash: '0'.repeat(64) }),
    e => ({ ...e, issuedAt: e.issuedAt - 60001, cleanupUntil: e.cleanupUntil - 60001 }),
    e => ({ ...e, cleanupUntil: e.cleanupUntil + 1 }), e => ({ ...e, bootMs: e.bootMs + 600000 })]) {
    await change(env, 'guard-event.json', () => update(original)); const r = await env.run();
    assert.equal(r.code, 'WORKER_GUARD_EVENT_INVALID'); assert.equal(env.managerState.acquireCalls, 0);
  }
  await change(env, 'guard-event.json', () => original);
  const file = path.join(env.state, 'lifecycle', 'guard-registration.json'); await fs.chmod(file, 0o644);
  assert.equal((await env.run()).status, 'unverified'); assert.equal(env.managerState.acquireCalls, 0);
});

test('event guard: refusing own/ancestor group and waiting for a live controller never triggers stop', async t => {
  const env = await setup(t); await env.event('controller-exit');
  const self = await env.run({ readGroups: async () => '1:name=systemd:' + env.binding.controller.controlGroup });
  assert.equal(self.code, 'WORKER_GUARD_SELF_GROUP_REFUSED'); assert.equal(env.managerState.acquireCalls, 0);
  const pending = await env.run({ limits: { controllerWaitMs: 50 } });
  assert.equal(pending.code, 'WORKER_GUARD_CONTROLLER_EXIT_PENDING'); assert.equal(env.managerState.controllerActions + env.managerState.workerActions, 0);
  assert.equal(env.managerState.quarantined, true);
});

test('event guard: broken stop state still kills verified old processes but does not declare a clean result', async t => {
  const env = await setup(t); await pending(env); await env.event('panic');
  await fs.writeFile(path.join(env.state, 'lifecycle', 'stop.json'), '{broken', { mode: 0o600 });
  const result = await env.childGuard(); assert.equal(result.result.status, 'unverified');
  assert.equal(await living(env.binding.controller.processIdentity), false); assert.equal(await living(env.binding.worker.processIdentity), false);
  assert.equal(env.managerState.quarantined, true);
});

test('event guard: manager completion uncertainty cannot report success or release an unknown generation', async t => {
  const env = await setup(t); await env.event('stop'); env.managerState.finishFails = true;
  const result = await env.run(); assert.equal(result.status, 'unverified'); assert.ok(env.managerState.lease);
  assert.ok(!JSON.stringify(result).includes('PRIVATE_FINISH_DETAIL'));
  const calls = env.managerState.acquireCalls;
  assert.equal((await env.run()).code, 'WORKER_GUARD_EVENT_INCOMPLETE'); assert.equal(env.managerState.acquireCalls, calls);
});

test('event guard: result persistence failure quarantines the lease before any release', async t => {
  const env = await setup(t); await env.event('stop'); const stop = env.raw.stopController;
  env.raw.stopController = async (...args) => {
    const result = await stop(...args);
    await fs.mkdir(path.join(env.state, 'lifecycle', 'guard-result.json'), { mode: 0o700 }); return result;
  };
  const result = await env.run(); assert.equal(result.status, 'unverified'); assert.equal(result.code, 'WORKER_GUARD_RESULT_WRITE_UNVERIFIED');
  assert.equal(env.managerState.quarantined, true); assert.ok(env.managerState.lease);
  assert.equal(await living(env.binding.worker.processIdentity), false);
});

test('event guard: a missing completion marker after known cleanup remains incomplete, never an automatic retry', async t => {
  const env = await setup(t); await env.event('stop'); const finish = env.raw.finish;
  env.raw.finish = async (...args) => {
    const result = await finish(...args);
    await fs.mkdir(path.join(env.state, 'lifecycle', 'guard-finish.json'), { mode: 0o700 }); return result;
  };
  assert.equal((await env.run()).status, 'unverified'); assert.equal(env.managerState.lease, null);
  const calls = env.managerState.acquireCalls; assert.equal((await env.run()).status, 'unverified');
  assert.equal(env.managerState.acquireCalls, calls); assert.equal(await living(env.binding.worker.processIdentity), false);
});

test('event guard entry: no injected manager means no state access or system actions; no CLI manager override', async () => {
  const lines = [], hooks = { print: x => lines.push(x), error: x => lines.push(x) };
  assert.equal(await main(['--help'], hooks), 0);
  assert.equal(await main(['--state-dir', '/does/not/exist'], hooks), 2);
  assert.equal(JSON.parse(lines.at(-1)).code, 'WORKER_GUARD_MANAGER_REQUIRED');
  assert.equal(await main(['--state-dir', '/tmp/PRIVATE_INPUT', '--manager', 'PRIVATE_MODULE'], hooks), 2);
  assert.ok(!lines.join('').includes('PRIVATE_INPUT')); assert.ok(!lines.join('').includes('PRIVATE_MODULE'));
  const { stdout } = await execute(process.execPath, ['scripts/worker-guard-run.cjs', '--help'], { timeout: 5000 });
  assert.match(stdout, /No production\/systemctl manager/);
});
