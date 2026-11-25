'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { fork } = require('node:child_process');
const { openInstanceRegistry, createInstanceManager, createInstanceManagerProxy, ROLES } = require('../src/worker-instances.cjs');
const { createBootstrapScope, bootstrapReceipt } = require('../src/worker-bootstrap.cjs');
const { createStagedGuard, createOwnerBridge } = require('../src/worker-staged.cjs');
const { processIdentity } = require('../src/worker-prototype.cjs');
const { createFixture } = require('../scripts/worker-check.cjs');
const { controller, mcpClient } = require('../scripts/worker-mcp-check.cjs');
const { attachPrototypeBackend } = require('../src/worker-mcp.cjs');
const { authorizationFingerprint } = require('../src/worker-guard.cjs');
const key = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
const copy = v => JSON.parse(JSON.stringify(v));
async function idle(t) {
  const child = fork(path.join(__dirname, 'fixtures/worker-launch-role.cjs'), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  const exited = new Promise(resolve => child.once('exit', resolve));
  t.after(async () => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exited; });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('IDLE_FIXTURE_TIMEOUT')), 3000);
    child.once('message', () => { clearTimeout(timer); resolve(); });
  });
  return { child, exited, identity: key(await processIdentity(child.pid)) };
}
async function fixture(t, { guardPid = 740002, staged = false } = {}) {
  const base = await mkTempDir('.lb-staged-check-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'project'), directory = path.join(base, 'state');
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(directory, { mode: 0o700 });
  const st = await fs.stat(root), self = key(await processIdentity()), deadline = new Date(Date.now() + 1200000).toISOString();
  const context = { bootId: self.bootId, workerRuntimeInstanceId: crypto.randomUUID(), workspace: { id: 'staged-test', root,
    dev: String(st.dev), ino: String(st.ino) }, deadline, authorizationHash: 'a'.repeat(64) };
  const registry = await openInstanceRegistry({ directory, context }), entries = {}, units = new Map(), calls = [];
  for (const [i, role] of ROLES.entries()) {
    const allocated = await registry.allocate(role), observed = { unit: allocated.unit, invocationId: String(i + 1).repeat(32),
      processIdentity: role === 'guard' && guardPid < 700000 ? key(await processIdentity(guardPid)) :
        { pid: role === 'guard' ? guardPid : 740000 + i, bootId: self.bootId, startTime: String(500 + i) },
      controlGroup: '/staged-fixture/' + allocated.unit, managerHierarchy: 'systemd-v1', killMode: 'control-group' };
    entries[role] = await registry.bind(allocated.generationId, observed); units.set(observed.unit, observed);
  }
  const generations = Object.fromEntries(ROLES.map(r => [r, entries[r].generationId]));
  const launchId = crypto.randomUUID();
  if (staged) {
    await fs.writeFile(path.join(directory, 'launch-owner.json'), JSON.stringify({ version: 2, mode: 'staged-guard', launchId,
      context: registry.context, owner: self }), { mode: 0o600 });
    await fs.writeFile(path.join(directory, 'launch-status.json'), JSON.stringify({ version: 2, mode: 'staged-guard', launchId,
      phase: 'registering', generations }), { mode: 0o600 });
  }
  const driver = { inspect: async e => ({ unit: units.get(e.unit) || null, lastInvocationId: e.invocationId, groupEmpty: !units.has(e.unit) }),
    stop: async e => { calls.push(e.unit); assert.deepEqual(units.get(e.unit), e); units.delete(e.unit); return { matched: true }; } };
  const manager = createInstanceManager({ registry, driver });
  const binding = { version: 2, ...Object.fromEntries(ROLES.map(r => [r, entries[r].observed])), generations,
    workspace: context.workspace, workerRuntimeInstanceId: context.workerRuntimeInstanceId, deadline };
  return { base, root, directory, registry, context, entries, generations, launchId, driver, manager, units, calls, binding };
}
test('bootstrap: default lease gate remains closed; one local capability permits observation only and cannot be reused', async t => {
  const f = await fixture(t, { staged: true });
  await assert.rejects(f.manager.acquire(f.generations), /STARTUP_INCOMPLETE/);
  const scope = await createBootstrapScope(f), lease = await f.manager.acquire(f.generations, { bootstrapPermit: scope.permit });
  assert.equal((await f.manager.snapshot(lease)).worker.running, true);
  await f.manager.finish(lease, { verified: true });
  await assert.rejects(f.manager.acquire(f.generations, { bootstrapPermit: scope.permit }), /PERMIT_USED/);
  assert.equal(await f.registry.read('lease.json'), null);
  await assert.rejects(scope.complete({ registered: true }), /INCOMPLETE/);
  await assert.rejects(f.manager.acquire(f.generations), /STARTUP_INCOMPLETE/);
  assert.equal(f.calls.length, 0);
});
test('bootstrap: malformed registration receipts and changed completed proof never grant verified admission', async t => {
  const f = await fixture(t, { staged: true }), scope = await createBootstrapScope(f);
  const lease = await f.manager.acquire(f.generations, { bootstrapPermit: scope.permit });
  await f.manager.finish(lease, { verified: true });
  await assert.rejects(bootstrapReceipt(scope.permit, f.registry, f.generations,
    { registered: true, bindingHash: 'a'.repeat(64), registrationHash: 'b'.repeat(64), launchId: 'replacement' }, async () => {}), /INCOMPLETE/);
  const receipt = await bootstrapReceipt(scope.permit, f.registry, f.generations,
    { registered: true, bindingHash: 'a'.repeat(64), registrationHash: 'b'.repeat(64) }, async () => {});
  await scope.complete(receipt); await scope.verify();
  const file = path.join(f.directory, 'bootstrap-complete.json');
  const proof = JSON.parse(await fs.readFile(file, 'utf8')); proof.registrationHash = 'c'.repeat(64);
  await fs.writeFile(file, JSON.stringify(proof));
  await assert.rejects(scope.verify(), /INCOMPLETE/);
  assert.equal(f.calls.length, 0);
});
test('bootstrap: JSON clones, other registries, expired and revoked permits never authorize acquisition', async t => {
  const f = await fixture(t, { staged: true }), scope = await createBootstrapScope(f);
  await assert.rejects(f.manager.acquire(f.generations, { bootstrapPermit: JSON.parse(JSON.stringify(scope.permit)) }), /PERMIT_INVALID/);
  const other = await fixture(t, { staged: true });
  await assert.rejects(other.manager.acquire(other.generations, { bootstrapPermit: scope.permit }), /PERMIT_INVALID/);
  const now = Date.now;
  try { Date.now = () => now() + 16000; await assert.rejects(f.manager.acquire(f.generations, { bootstrapPermit: scope.permit }), /PERMIT_INVALID/); }
  finally { Date.now = now; }
  scope.revoke(); await assert.rejects(f.manager.acquire(f.generations, { bootstrapPermit: scope.permit }), /PERMIT_INVALID/);
  assert.equal(await f.registry.read('lease.json'), null);
});
test('bootstrap: a stop attempt with a read-only preparation lease cannot stop any generation or grant admission', async t => {
  const f = await fixture(t, { staged: true }), scope = await createBootstrapScope(f);
  const lease = await f.manager.acquire(f.generations, { bootstrapPermit: scope.permit });
  await assert.rejects(f.manager.stop('worker', lease), /ACTION_UNCERTAIN/);
  assert.equal(f.calls.length, 0); assert.equal((await f.manager.finish(lease, { verified: true })).quarantined, true);
  await assert.rejects(scope.complete({}), /INCOMPLETE/);
});
test('bootstrap: changed root or an unknown old issue claim refuses before new actions', async t => {
  const f = await fixture(t, { staged: true }), scope = await createBootstrapScope(f);
  await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 });
  await assert.rejects(f.manager.acquire(f.generations, { bootstrapPermit: scope.permit }), /SCOPE_CHANGED/);
  await assert.rejects(createBootstrapScope(f)); assert.equal(f.calls.length, 0);
});
async function guardModel(t, options = {}) {
  const f = await fixture(t, { guardPid: process.pid }), ownerIdentity = options.ownerIdentity || key(await processIdentity(process.ppid));
  const time = { wall: Date.now(), boot: 10000 }, notifications = [], calls = [];
  const guard = createStagedGuard({ binding: f.binding, ownerIdentity,
    clock: { wall: () => time.wall, boot: () => time.boot }, notify: async value => { notifications.push(value); await options.notify?.(); },
    execute: async (e, budget) => { calls.push({ e, budget }); return options.execute ? options.execute(e, budget) : { verified: true, status: 'stopped' }; } });
  t.after(() => guard.dispose()); await guard.arm();
  const event = reason => ({ eventId: crypto.randomUUID(), reason: reason || 'stop', bindingHash: guard.bindingHash });
  return { ...f, guard, time, notifications, calls, event, advance: ms => { time.wall += ms; time.boot += ms; } };
}
test('staged guard: ten minutes of standby consumes none of the subsequent 60-second execution budget', async t => {
  let release; const f = await guardModel(t, { execute: () => new Promise(resolve => { release = resolve; }) });
  f.advance(600000); assert.equal(f.guard.tick().phase, 'armed'); assert.equal(f.notifications.length, 0);
  const event = f.event(), running = f.guard.trigger(event); await new Promise(resolve => setImmediate(resolve));
  assert.equal(Date.parse(f.guard.status().eventUntil), f.time.wall + 60000);
  assert.equal(f.guard.trigger(event), running); await assert.rejects(f.guard.trigger(f.event()), /EVENT_CONFLICT/);
  f.advance(59999); f.guard.tick(); release({ verified: true, status: 'stopped' });
  const done = await running; assert.equal(done.verified, true); assert.equal(done.guardExitVerified, false);
  assert.deepEqual(f.notifications, ['READY=1']); assert.equal(f.calls.length, 1);
});
test('staged guard: delayed READY after timeout never executes work, and a duplicate event never restarts its budget', async t => {
  let ready; const f = await guardModel(t, { notify: () => new Promise(resolve => { ready = resolve; }) });
  const event = f.event(), running = f.guard.trigger(event); f.advance(60001); f.guard.tick();
  assert.equal((await running).verified, false); ready(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.calls.length, 0); assert.equal((await f.guard.trigger(event)).verified, false); assert.equal(f.notifications.length, 1);
});
test('staged guard: late terminal events are capped by the original cutoff and cannot report a kept expired worker', async t => {
  const f = await guardModel(t, { execute: () => ({ verified: true, status: 'kept' }) });
  f.advance(Date.parse(f.context.deadline) - f.time.wall + 5000);
  assert.equal(f.guard.tick().deadlineReached, true);
  assert.equal((await f.guard.trigger(f.event('controller-exit'))).verified, false);
  assert.equal(f.guard.status().eventUntil, new Date(Date.parse(f.context.deadline) + 60000).toISOString());
});
test('staged guard: backwards clocks poison standby, disposed or unarmed guards cannot execute', async t => {
  const f = await guardModel(t); f.time.boot -= 1;
  assert.throws(() => f.guard.tick(), /CLOCK_CHANGED/); await assert.rejects(f.guard.trigger(f.event()), /NOT_ARMED/);
  const g = await guardModel(t); g.guard.dispose(); await assert.rejects(g.guard.trigger(g.event()), /NOT_ARMED/);
});
test('staged guard: IPC loss with a still-live owner cannot impersonate owner exit', async t => {
  const f = await guardModel(t); await assert.rejects(f.guard.ownerDisconnected(f.event()), /OWNER_STILL_ALIVE/);
  assert.equal(f.notifications.length, 0); assert.equal(f.calls.length, 0);
});
test('staged guard: real owner process death triggers terminal handling; unknown leases remain unverified', async t => {
  for (const unknown of [false, true]) {
    const owner = await idle(t), f = await guardModel(t, { ownerIdentity: owner.identity,
      execute: () => { if (unknown) throw new Error('WORKER_V2_LEASE_HELD secret'); return { verified: true, status: 'stopped' }; } });
    owner.child.kill('SIGKILL'); await owner.exited;
    const result = await f.guard.ownerDisconnected(f.event()); assert.equal(result.verified, !unknown);
    assert.equal(result.guardExitVerified, false); assert.ok(!JSON.stringify(result).includes('secret'));
  }
});
async function bridgeModel(t, options = {}) {
  const guard = await idle(t), f = await fixture(t, { guardPid: guard.child.pid });
  const bridge = createOwnerBridge({ registry: f.registry, manager: f.manager, generations: f.generations, guardIdentity: guard.identity, ...options });
  let requests = 0;
  const proxy = createInstanceManagerProxy({ registry: f.registry, request: async (method, params) => {
    requests++; const reply = await bridge.handle({ id: crypto.randomUUID(), method, params });
    if (!reply.ok) throw new Error(reply.code); return reply.value;
  } });
  return { ...f, guard, bridge, proxy, requests: () => requests };
}
test('owner bridge: pinned roles/leases work without exposing arbitrary commands, target names, guard stop or bootstrap', async t => {
  const f = await bridgeModel(t), lease = await f.proxy.acquire(f.generations);
  assert.equal((await f.proxy.snapshot(lease)).worker.running, true);
  const count = f.requests(); await assert.rejects(f.proxy.stop('guard', lease), /ROLE_REFUSED/);
  await assert.rejects(f.proxy.acquire(f.generations, { bootstrapPermit: {} }), /PROXY_INVALID/); assert.equal(f.requests(), count);
  await assert.rejects(f.bridge.handle({ id: crypto.randomUUID(), method: 'exec', params: { command: 'anything' } }), /REQUEST_INVALID/);
  await f.proxy.stop('worker', lease); assert.equal((await f.proxy.finish(lease, { verified: true })).released, true);
  await assert.rejects(f.bridge.verifyGuardExit(), /STILL_ALIVE/);
});
test('owner bridge: duplicate in-flight stop shares one result, changed request IDs cannot replay a different action', async t => {
  const f = await bridgeModel(t), lease = await f.proxy.acquire(f.generations); let release, enter;
  const entered = new Promise(resolve => { enter = resolve; }), stop = f.driver.stop;
  f.driver.stop = async e => { enter(); await new Promise(resolve => { release = resolve; }); return stop(e); };
  const q = { id: crypto.randomUUID(), method: 'stop', params: { role: 'worker', lease, reason: 'stop' } };
  const first = f.bridge.handle(q); await entered; const repeated = f.bridge.handle(copy(q));
  release(); const replies = await Promise.all([first, repeated]); assert.deepEqual(replies[0], replies[1]); assert.equal(replies[0].ok, true);
  assert.equal(f.calls.length, 1);
  await assert.rejects(f.bridge.handle({ ...q, params: { ...q.params, role: 'controller' } }), /REQUEST_REUSED/);
  await f.proxy.finish(lease, { verified: true });
});

test('owner bridge: repeated readonly observations cannot exhaust the bounded mutation replay cache', async t => {
  const f = await bridgeModel(t), lease = await f.proxy.acquire(f.generations);
  for (let i = 0; i < 70; i++) assert.equal((await f.proxy.snapshot(lease)).worker.running, true);
  assert.equal(f.bridge.status().cachedRequests, 1);
  await f.proxy.stop('worker', lease); assert.equal((await f.proxy.finish(lease, { verified: true })).released, true);
});

test('owner bridge: original deadline plus cleanup allowance is bounded by both wall and boot clocks', async t => {
  const time = { wall: Date.now(), boot: 10000 };
  const f = await bridgeModel(t, { clock: { wall: () => time.wall, boot: () => time.boot } });
  const lease = await f.proxy.acquire(f.generations);
  time.boot += Date.parse(f.context.deadline) - time.wall + 70001;
  await assert.rejects(f.proxy.snapshot(lease), /BUDGET_EXPIRED/); assert.ok(await f.registry.read('lease.json'));
  assert.equal(f.calls.length, 0);
});
test('owner bridge: only external process/empty-group evidence retires an exited guard, not its earlier result', async t => {
  const f = await bridgeModel(t); f.guard.child.kill('SIGKILL'); await f.guard.exited;
  f.units.delete(f.entries.guard.unit);
  assert.equal((await f.bridge.verifyGuardExit()).guardExitVerified, true);
  assert.equal((await f.registry.inspect()).entries.find(e => e.role === 'guard').state, 'retired');
});
test('owner bridge: an unknown active lease after owner action failure is not reaped on guard exit', async t => {
  const f = await bridgeModel(t); await f.proxy.acquire(f.generations);
  f.guard.child.kill('SIGKILL'); await f.guard.exited; f.units.delete(f.entries.guard.unit);
  await assert.rejects(f.bridge.verifyGuardExit(), /LEASE_HELD/); assert.ok(await f.registry.read('lease.json'));
});

// Fixture cleanup only: a verified-live child can exit before kill(2).
async function stopFixtureGuard(guard, live, kill = (pid, signal) => process.kill(pid, signal)) {
  if (!await live(guard)) return;
  try { kill(guard.pid, 'SIGTERM'); }
  catch (error) { if (error.code === 'ESRCH') return; throw error; }
  for (let i = 0; i < 100 && await live(guard); i++) await new Promise(r => setTimeout(r, 10));
}
test('A39: fixture cleanup tolerates exit between identity probe and signal, but preserves other failures', async () => {
  const guard = { pid: 740003 }; let calls = 0;
  await stopFixtureGuard(guard, async () => true, (pid, signal) => {
    assert.equal(pid, guard.pid); assert.equal(signal, 'SIGTERM'); calls++;
    throw Object.assign(new Error('already exited'), { code: 'ESRCH' });
  });
  assert.equal(calls, 1);
  const denied = Object.assign(new Error('not permitted'), { code: 'EPERM' });
  await assert.rejects(stopFixtureGuard(guard, async () => true, () => { throw denied; }), error => error === denied);
  await stopFixtureGuard(guard, async () => false, () => { throw new Error('must not signal'); });
});

for (const held of [false, true]) test('staged runtime: actual independent owner SIGKILL ' +
  (held ? 'preserves its unknown lease and refuses takeover' : 'triggers real guard fallback and stops the original MCP worker'), async t => {
  const env = await createFixture({ deadlineMs: 45000 }), info = await env.client.call('info'), ctrl = await controller(env, info);
  const child = fork(path.join(__dirname, 'fixtures/worker-staged-owner.cjs'), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  const ownerExit = new Promise(resolve => child.once('exit', resolve)); let guard;
  const live = async identity => {
    if (!identity) return false;
    try { const p = await processIdentity(identity.pid); return sameKey(p, identity) && !['Z', 'X'].includes(p.state); }
    catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
  };
  function sameKey(a, b) { return a.pid === b.pid && a.bootId === b.bootId && a.startTime === b.startTime; }
  t.after(async () => {
    try {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM'); await ownerExit;
      await stopFixtureGuard(guard, live);
    } finally {
      try { await ctrl.close(); } finally { await env.close(); }
    }
  });
  function reply(field, send) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { child.off('message', on); reject(new Error('OWNER_FIXTURE_TIMEOUT')); }, 6000);
      function on(m) { if (m[field]) { clearTimeout(timer); child.off('message', on); resolve(m[field]); } }
      child.on('message', on); if (send) child.send(send);
    });
  }
  await reply('listening'); guard = await reply('guard', { launchGuard: true });
  const backend = await attachPrototypeBackend({ configPath: env.configPath, socketPath: env.socketPath,
    expectedRuntimeInstanceId: info.runtimeInstanceId, until: info.deadline });
  const directory = path.join(env.state, 'instances-v2'); await fs.mkdir(directory, { mode: 0o700 });
  const context = { bootId: info.processIdentity.bootId, workerRuntimeInstanceId: info.runtimeInstanceId,
    workspace: { id: env.workspace.id, root: env.root, dev: String(backend.rootStat.dev), ino: String(backend.rootStat.ino) },
    deadline: info.deadline, authorizationHash: authorizationFingerprint(backend.workspace, backend.deadline) };
  const registry = await openInstanceRegistry({ directory, context }), generations = {};
  for (const [i, role] of ROLES.entries()) {
    const e = await registry.allocate(role), identity = role === 'worker' ? key(info.processIdentity) :
      role === 'controller' ? key(await processIdentity(ctrl.worker.pid)) : guard;
    generations[role] = e.generationId;
    await registry.bind(e.generationId, { unit: e.unit, invocationId: String(i + 1).repeat(32), processIdentity: identity,
      controlGroup: '/staged-fixture/' + e.unit, managerHierarchy: 'systemd-v1', killMode: 'control-group' });
  }
  await reply('ready', { configure: true, directory, stateDirectory: env.state, generations });
  const client = await mcpClient(ctrl.port, env.workspace.token);
  const job = (await client.call('run_command', { command: 'printf x >> counter; while [ ! -f release ]; do sleep 0.05; done', timeoutSeconds: 20 })).structuredContent;
  assert.equal(job.completed, false);
  if (held) await reply('held', { hold: true });
  child.kill('SIGKILL'); await ownerExit;
  const resultPath = path.join(env.state, 'staged-guard-result.json'); let result;
  const until = Date.now() + 10000;
  while (!result && Date.now() < until) {
    try { result = JSON.parse(await fs.readFile(resultPath, 'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') throw e; await new Promise(r => setTimeout(r, 20)); }
  }
  assert.ok(result, 'guard must persist its bounded result after the owner channel closes');
  assert.equal(result.verified, !held); assert.equal(result.guardExitVerified, false);
  if (held) {
    assert.equal((await env.client.call('list')).jobs[0].jobId, job.jobId);
    assert.equal((await registry.inspect()).execution.state, 'active'); assert.ok(await registry.read('lease.json'));
  } else {
    assert.equal((await env.exited).code, 0); await ctrl.exited; assert.equal(await registry.read('lease.json'), null);
  }
  assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), 'x');
});

for (const backwards of ['wall', 'boot']) test(`owner bridge: ${backwards} rollback after forward progress poisons later actions without releasing the original lease`, async t => {
  const time = { wall: Date.now(), boot: 10000 };
  const f = await bridgeModel(t, { clock: { wall: () => time.wall, boot: () => time.boot } });
  const lease = await f.proxy.acquire(f.generations);
  time.wall += 100; time.boot += 100; await f.proxy.snapshot(lease);
  time[backwards] -= 1;
  await assert.rejects(f.proxy.snapshot(lease), /BUDGET_EXPIRED/);
  time.wall += 200; time.boot += 200;
  await assert.rejects(f.proxy.snapshot(lease), /BUDGET_EXPIRED/);
  assert.equal(f.calls.length, 0); assert.ok(await f.registry.read('lease.json'));
});

test('owner bridge: later mutation of the caller generation map cannot retarget the original bridge', async t => {
  const f = await bridgeModel(t), pinned = copy(f.generations);
  f.generations.guard = crypto.randomUUID();
  const lease = await f.proxy.acquire(pinned);
  assert.deepEqual(lease.generations, pinned);
  await assert.rejects(f.proxy.acquire(f.generations), /SCOPE_CHANGED|ACTION_UNVERIFIED/);
  assert.equal((await f.proxy.finish(lease, { verified: true })).released, true);
});
test('owner bridge: request identity is snapshotted before asynchronous scope verification', async t => {
  const f = await bridgeModel(t), lease = await f.proxy.acquire(f.generations);
  const q = { id: crypto.randomUUID(), method: 'stop', params: { role: 'worker', lease, reason: 'stop' } }, originalRequest = copy(q);
  const inspect = f.registry.inspect; let release, entered, first = true;
  const waiting = new Promise(resolve => { entered = resolve; }), proceed = new Promise(resolve => { release = resolve; });
  f.registry.inspect = async function(...args) { if (first) { first = false; entered(); await proceed; } return inspect.apply(this, args); };
  t.after(() => { f.registry.inspect = inspect; release(); });
  const pending = f.bridge.handle(q); await waiting; q.params.role = 'controller'; release();
  const reply = await pending; assert.equal(reply.ok, true);
  const duplicate = await f.bridge.handle(originalRequest);
  assert.deepEqual(duplicate, reply); assert.deepEqual(f.calls, [f.entries.worker.unit]);
  assert.equal((await f.proxy.finish(lease, { verified: true })).released, true);
});
test('owner bridge: nested lease data cannot mutate after request admission but before use', async t => {
  const f = await bridgeModel(t), lease = await f.proxy.acquire(f.generations);
  const q = { id: crypto.randomUUID(), method: 'snapshot', params: { lease: copy(lease) } };
  const inspect = f.registry.inspect; let release, entered, first = true;
  const waiting = new Promise(resolve => { entered = resolve; }), proceed = new Promise(resolve => { release = resolve; });
  f.registry.inspect = async function(...args) { if (first) { first = false; entered(); await proceed; } return inspect.apply(this, args); };
  t.after(() => { f.registry.inspect = inspect; release(); });
  const pending = f.bridge.handle(q); await waiting; q.params.lease.generations.worker = crypto.randomUUID(); release();
  const reply = await pending; assert.equal(reply.ok, true); assert.equal(reply.value.worker.running, true);
  assert.equal((await f.proxy.finish(lease, { verified: true })).released, true);
});

test('owner bridge: malformed generations and unencodable requests fail before actions or cache growth', async t => {
  const f = await bridgeModel(t);
  for (const generations of [null, {}, { ...f.generations, extra: crypto.randomUUID() }, { ...f.generations, worker: 'bad' }])
    assert.throws(() => createOwnerBridge({ ...f, guardIdentity: f.guard.identity, generations }), /GENERATIONS_INVALID/);
  const lease = await f.proxy.acquire(f.generations), count = f.bridge.status().cachedRequests;
  const cyclic = { id: crypto.randomUUID(), method: 'snapshot', params: { lease: {} } }; cyclic.params.lease.self = cyclic;
  const extra = { id: crypto.randomUUID(), method: 'stop', params: { role: 'worker', lease, reason: 'stop', extra: undefined } };
  const large = { id: crypto.randomUUID(), method: 'snapshot', params: { lease: { text: 'x'.repeat(16385) } } };
  for (const q of [cyclic, extra, large]) await assert.rejects(f.bridge.handle(q), /REQUEST_INVALID/);
  assert.equal(f.bridge.status().cachedRequests, count); assert.equal(f.calls.length, 0);
  assert.equal((await f.proxy.finish(lease, { verified: true })).released, true);
});
