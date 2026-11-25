'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { openInstanceRegistry, createInstanceManager, ROLES, MAX_BYTES } = require('../src/worker-instances.cjs');
const execute = promisify(execFile), copy = v => JSON.parse(JSON.stringify(v));
async function fixture(t) {
  const base = await mkTempDir('.lb-instances-check-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const directory = path.join(base, 'state'), root = path.join(base, 'project');
  await fs.mkdir(directory, { mode: 0o700 }); await fs.mkdir(root, { mode: 0o700 });
  const stat = await fs.stat(root), bootId = (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();
  const context = { bootId, workerRuntimeInstanceId: crypto.randomUUID(), workspace: { id: 'offline-v2', root, dev: String(stat.dev), ino: String(stat.ino) },
    deadline: new Date(Date.now() + 60000).toISOString(), authorizationHash: 'a'.repeat(64) };
  const registry = await openInstanceRegistry({ directory, context }), entries = {}, units = new Map(), calls = [];
  const observe = (entry, index) => ({ unit: entry.unit, invocationId: String(index + 1).repeat(32),
    processIdentity: { pid: 700000 + index, bootId, startTime: String(100 + index) }, controlGroup: '/offline-v2/' + entry.unit,
    managerHierarchy: 'systemd-v1', killMode: 'control-group' });
  async function bind(role, index = ROLES.indexOf(role)) {
    const entry = await registry.allocate(role), observed = observe(entry, index);
    const bound = await registry.bind(entry.generationId, observed); entries[role] = bound;
    units.set(bound.unit, { unit: observed, lastInvocationId: observed.invocationId, groupEmpty: false }); return bound;
  }
  const driver = {
    inspect: async expected => { calls.push(['inspect', expected.unit]); return copy(units.get(expected.unit)); },
    stop: async expected => {
      calls.push(['stop', expected.unit]); const current = units.get(expected.unit);
      // The injected action boundary compares full identity, not just the unit name.
      if (JSON.stringify(current.unit) !== JSON.stringify(expected)) return { matched: false };
      units.set(expected.unit, { unit: null, lastInvocationId: expected.invocationId, groupEmpty: true }); return { matched: true };
    }
  };
  const all = async () => { for (const role of ROLES) await bind(role); };
  return { base, directory, root, context, registry, entries, units, calls, observe, bind, all, driver,
    generations: () => Object.fromEntries(ROLES.map(role => [role, entries[role].generationId])),
    manager: options => createInstanceManager({ registry, driver, ...options }) };
}

test('v2 registry: generated role names, strict scope, private bounded metadata and no project copies', async t => {
  const f = await fixture(t); await f.all();
  const value = await f.registry.inspect(); assert.equal(value.version, 2); assert.deepEqual(value.context, f.context);
  assert.deepEqual(await fs.readdir(f.root), []); assert.deepEqual(await fs.readdir(f.directory), ['ledger.json']);
  for (const e of value.entries) assert.match(e.unit, new RegExp('^localbridge-' + e.role + '-v2-[a-f0-9]{32}\\.service$'));
  const stat = await fs.stat(path.join(f.directory, 'ledger.json')); assert.equal(stat.mode & 0o777, 0o600); assert.ok(stat.size <= MAX_BYTES);
  assert.equal((await fs.stat(f.directory)).mode & 0o777, 0o700);
  await assert.rejects(f.registry.allocate('localbridge.service'), /ROLE_INVALID/);
  await assert.rejects(f.registry.allocate('worker'), /ROLE_ALREADY_ALLOCATED/);
  const manager = f.manager(); assert.equal(manager.deploymentReady, false); assert.equal(manager.atomicSystemdStop, false);
});

test('v2 registry: old controller retires, new controller name is fresh and original worker binding is unchanged', async t => {
  const f = await fixture(t); await f.all(); const manager = f.manager(), old = copy(f.entries), lease = await manager.acquire(f.generations());
  assert.equal((await manager.stop('controller', lease)).verified, true);
  assert.equal((await manager.finish(lease, { verified: true })).released, true);
  const fresh = await f.bind('controller', 4); assert.notEqual(fresh.unit, old.controller.unit);
  assert.deepEqual((await f.registry.inspect()).entries.find(e => e.role === 'worker'), old.worker);
  await assert.rejects(f.registry.bind(old.controller.generationId, old.controller.observed), /BINDING_REFUSED/);
  const next = await manager.acquire(f.generations()); await manager.stop('controller', next);
  assert.equal((await manager.finish(next, { verified: true })).released, true);
  assert.equal(f.calls.filter(([action, unit]) => action === 'stop' && unit === old.controller.unit).length, 1);
});

test('v2 manager: independent reopen and competing acquisition cannot take an active or quarantined lease', async t => {
  const f = await fixture(t); await f.all(); const first = f.manager(), lease = await first.acquire(f.generations());
  const reopened = await openInstanceRegistry({ directory: f.directory, context: f.context });
  const second = createInstanceManager({ registry: reopened, driver: f.driver });
  await assert.rejects(second.acquire(f.generations()), /LEASE_HELD/);
  await assert.rejects(reopened.allocate('guard'), /LEASE_HELD/);
  assert.deepEqual(await first.finish(lease, { verified: false }), { quarantined: true, released: false });
  await assert.rejects(second.acquire(f.generations()), /LEASE_HELD/);
  const { stdout } = await execute(process.execPath, ['-e',
    `const {openInstanceRegistry,createInstanceManager}=require('./src/worker-instances.cjs'); const fs=require('node:fs'); const d=process.argv[1]; const c=JSON.parse(fs.readFileSync(d+'/ledger.json')).context; openInstanceRegistry({directory:d,context:c}).then(registry=>createInstanceManager({registry,driver:{inspect(){throw Error('UNEXPECTED_INSPECT')},stop(){throw Error('UNEXPECTED_STOP')}}}).acquire(JSON.parse(process.argv[2]))).then(()=>process.exitCode=1,e=>console.log(e.code));`, f.directory, JSON.stringify(f.generations())], { timeout: 5000 });
  assert.match(stdout, /WORKER_V2_LEASE_HELD/);
});

test('v2 manager: generation replacement before stop refuses every action and does not release the lease', async t => {
  const f = await fixture(t); await f.all(); const manager = f.manager(), lease = await manager.acquire(f.generations());
  f.units.get(f.entries.worker.unit).unit.invocationId = 'f'.repeat(32);
  await assert.rejects(manager.stop('worker', lease), /ACTION_UNCERTAIN/);
  assert.equal(f.calls.filter(([op]) => op === 'stop').length, 0);
  assert.equal((await manager.finish(lease, { verified: true })).quarantined, true);
  await assert.rejects(f.manager().acquire(f.generations()), /LEASE_HELD/);
});

test('v2 manager: replacement at the injected action boundary is refused even after a matching snapshot', async t => {
  const f = await fixture(t); await f.all(); const stop = f.driver.stop;
  f.driver.stop = async expected => { f.units.get(expected.unit).unit.processIdentity.startTime = '999'; return stop(expected); };
  const manager = f.manager(), lease = await manager.acquire(f.generations());
  await assert.rejects(manager.stop('worker', lease), /ACTION_UNCERTAIN/);
  assert.ok(f.units.get(f.entries.worker.unit).unit); assert.equal((await manager.finish(lease, { verified: false })).released, false);
});

test('v2 manager: stop ACK with a live or residual group never verifies completion', async t => {
  for (const residual of [false, true]) {
    const f = await fixture(t); await f.all();
    f.driver.stop = async expected => {
      if (residual) f.units.set(expected.unit, { unit: null, lastInvocationId: expected.invocationId, groupEmpty: false });
      return { matched: true };
    };
    const manager = f.manager(), lease = await manager.acquire(f.generations());
    await assert.rejects(manager.stop('worker', lease), /ACTION_UNCERTAIN/);
    assert.equal((await manager.finish(lease, { verified: true })).quarantined, true);
  }
});

test('v2 manager: a timed-out action and late success do not authorize later actions or takeover', async t => {
  const f = await fixture(t); await f.all(); let release;
  f.driver.stop = () => new Promise(resolve => { release = () => resolve({ matched: true }); });
  const manager = f.manager({ timeoutMs: 30 }), lease = await manager.acquire(f.generations());
  await assert.rejects(manager.stop('worker', lease), /ACTION_UNCERTAIN/); release();
  const calls = f.calls.length; await assert.rejects(manager.stop('controller', lease), /ACTION_UNCERTAIN/);
  assert.equal(f.calls.length, calls); assert.equal((await manager.finish(lease, { verified: true })).quarantined, true);
  await assert.rejects(f.manager().acquire(f.generations()), /LEASE_HELD/);
});

test('v2 manager: concurrent operations refuse before additional driver calls and duplicate stop does not replay', async t => {
  const f = await fixture(t); await f.all(); const manager = f.manager(), lease = await manager.acquire(f.generations());
  let release, entered; const ready = new Promise(resolve => { entered = resolve; }), inspect = f.driver.inspect;
  f.driver.inspect = async expected => { entered(); await new Promise(resolve => { release = resolve; }); return inspect(expected); };
  const pending = manager.stop('worker', lease); await ready;
  await assert.rejects(manager.stop('controller', lease), /OPERATION_BUSY/);
  f.driver.inspect = inspect; release(); await pending;
  await manager.stop('worker', lease); assert.equal(f.calls.filter(([op]) => op === 'stop').length, 1);
  await manager.finish(lease, { verified: true });
  await assert.rejects(manager.snapshot(lease), /LEASE_UNKNOWN/);
});

test('v2 registry: changed scope, root inode, old boot and arbitrary unit identities are refused', async t => {
  const f = await fixture(t);
  for (const context of [{ ...f.context, deadline: new Date(Date.now() + 120000).toISOString() },
    { ...f.context, authorizationHash: 'b'.repeat(64) }, { ...f.context, workerRuntimeInstanceId: crypto.randomUUID() }])
    await assert.rejects(openInstanceRegistry({ directory: f.directory, context }), /CONTEXT_CHANGED/);
  await assert.rejects(openInstanceRegistry({ directory: f.directory, context: { ...f.context, bootId: crypto.randomUUID() } }), /PRIVATE_STATE_INVALID/);
  const entry = await f.registry.allocate('worker'), value = f.observe(entry, 0);
  await assert.rejects(f.registry.bind(entry.generationId, { ...value, unit: 'localbridge.service' }), /BINDING_REFUSED/);
  await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 });
  await assert.rejects(openInstanceRegistry({ directory: f.directory, context: f.context }), /ROOT_CHANGED/);
});

test('v2 registry: group overlap, different hierarchy, duplicate PID or invocation cannot bind another role', async t => {
  for (const key of ['controlGroup', 'managerHierarchy', 'pid', 'invocationId']) {
    const f = await fixture(t); const worker = await f.bind('worker'), next = await f.registry.allocate('controller'), value = f.observe(next, 1);
    if (key === 'pid') value.processIdentity.pid = worker.observed.processIdentity.pid;
    else value[key] = key === 'managerHierarchy' ? 'unified-v2' : worker.observed[key];
    await assert.rejects(f.registry.bind(next.generationId, value), /GROUP_OR_IDENTITY_CONFLICT|IDENTITY_REUSED|BINDING_REFUSED/);
  }
});

test('v2 registry: unsafe files, corrupt/oversize ledger and weak directory permissions fail closed', async t => {
  for (const kind of ['mode', 'symlink', 'oversize', 'corrupt', 'directory']) {
    const f = await fixture(t), file = path.join(f.directory, 'ledger.json');
    if (kind === 'mode') await fs.chmod(file, 0o644);
    if (kind === 'symlink') { await fs.rename(file, file + '-old'); await fs.symlink(file + '-old', file); }
    if (kind === 'oversize') await fs.writeFile(file, ' '.repeat(MAX_BYTES + 1));
    if (kind === 'corrupt') await fs.writeFile(file, '{');
    if (kind === 'directory') await fs.chmod(f.directory, 0o755);
    await assert.rejects(openInstanceRegistry({ directory: f.directory, context: f.context }), /PRIVATE_STATE_INVALID/);
  }
});

test('v2 registry: a failed ledger commit keeps its lease and never permits silent retry', async t => {
  const f = await fixture(t); await fs.mkdir(path.join(f.directory, 'ledger.next'), { mode: 0o700 });
  await assert.rejects(f.registry.allocate('worker'));
  assert.ok(await fs.stat(path.join(f.directory, 'lease.json')));
  await assert.rejects(f.registry.allocate('worker'), /LEASE_HELD/);
  assert.equal((await f.registry.inspect()).entries.length, 0);
});

test('v2 manager: unregistered generation and unknown lease cannot reach an arbitrary driver target', async t => {
  const f = await fixture(t); await f.all(); const manager = f.manager();
  await assert.rejects(manager.snapshot({ leaseId: crypto.randomUUID() }), /LEASE_UNKNOWN/);
  await assert.rejects(manager.acquire({ ...f.generations(), worker: crypto.randomUUID() }), /GENERATION_UNREGISTERED/);
  assert.equal(f.calls.length, 0); await assert.rejects(f.manager().acquire(f.generations()), /LEASE_HELD/);
});

test('v2 registry: retired worker and invocation identities cannot be recycled under a new registration', async t => {
  const f = await fixture(t); await f.all(); const manager = f.manager(), lease = await manager.acquire(f.generations());
  const old = copy(f.entries.controller);
  await manager.stop('controller', lease); await manager.stop('worker', lease); await manager.finish(lease, { verified: true });
  await assert.rejects(f.registry.allocate('worker'), /ROLE_ALREADY_ALLOCATED/);
  const next = await f.registry.allocate('controller');
  const value = { ...old.observed, unit: next.unit, controlGroup: '/offline-v2/' + next.unit };
  await assert.rejects(f.registry.bind(next.generationId, value), /IDENTITY_REUSED/);
});

test('v2 registry: fixed deadline refuses new registrations after expiry without extending cleanup authority', async t => {
  const f = await fixture(t), now = Date.now;
  try {
    Date.now = () => Date.parse(f.context.deadline) + 1;
    await assert.rejects(f.registry.allocate('worker'), /AUTHORIZATION_EXPIRED/);
  } finally { Date.now = now; }
  assert.equal((await f.registry.inspect()).context.deadline, f.context.deadline);
});

test('v2 manager: expired cleanup budget freezes actions and arbitrary driver exceptions are not exposed', async t => {
  const f = await fixture(t); await f.all(); const manager = f.manager({ timeoutMs: 20, budgetMs: 100 });
  const lease = await manager.acquire(f.generations()); await new Promise(resolve => setTimeout(resolve, 120));
  const before = f.calls.length; await assert.rejects(manager.stop('worker', lease), /ACTION_UNCERTAIN/);
  assert.equal(f.calls.length, before); assert.equal((await manager.finish(lease, { verified: true })).quarantined, true);
  const g = await fixture(t); await g.all(); g.driver.inspect = async () => { throw new Error('PRIVATE_DRIVER_TOKEN'); };
  await assert.rejects(g.manager().acquire(g.generations()), error => error.message === 'WORKER_V2_ACQUIRE_UNVERIFIED');
});

test('v2 registry: bounded retirement history refuses more metadata without discarding old names', async t => {
  const f = await fixture(t); await f.all(); const manager = f.manager();
  for (let i = 0; i < 30; i++) {
    const lease = await manager.acquire(f.generations()); await manager.stop('controller', lease); await manager.finish(lease, { verified: true });
    if (i < 29) {
      const entry = await f.registry.allocate('controller'), value = f.observe(entry, 4);
      value.invocationId = (i + 16).toString(16).padStart(32, '0'); value.processIdentity.startTime = String(i + 500);
      f.entries.controller = await f.registry.bind(entry.generationId, value);
      f.units.set(entry.unit, { unit: value, lastInvocationId: value.invocationId, groupEmpty: false });
    }
  }
  assert.equal((await f.registry.inspect()).entries.length, 32);
  await assert.rejects(f.registry.allocate('controller'), /CAPACITY/);
  assert.deepEqual(await fs.readdir(f.directory), ['ledger.json']);
});

test('v2 manager: actual lease-holder process exit does not authorize another owner to reap its lease', async t => {
  const f = await fixture(t); await f.all();
  const { stdout } = await execute(process.execPath, ['-e',
    `const fs=require('node:fs'); const {openInstanceRegistry,createInstanceManager}=require('./src/worker-instances.cjs'); const d=process.argv[1], ledger=JSON.parse(fs.readFileSync(d+'/ledger.json')); const generations=Object.fromEntries(ledger.entries.map(e=>[e.role,e.generationId])); openInstanceRegistry({directory:d,context:ledger.context}).then(registry=>createInstanceManager({registry,driver:{inspect:async expected=>({unit:expected}),stop:async()=>({matched:false})}}).acquire(generations)).then(lease=>console.log(JSON.stringify({pid:process.pid,leaseId:lease.leaseId}))).catch(()=>process.exitCode=1);`, f.directory], { timeout: 5000 });
  const child = JSON.parse(stdout); assert.notEqual(child.pid, process.pid);
  const lock = JSON.parse(await fs.readFile(path.join(f.directory, 'lease.json'), 'utf8'));
  assert.equal(lock.owner.pid, child.pid); assert.equal(lock.leaseId, child.leaseId);
  await assert.rejects(f.manager().acquire(f.generations()), /LEASE_HELD/);
  assert.equal(f.calls.length, 0);
});

test('v2 manager: wall clock rollback during a stop leaves uncertainty instead of extending the lease', async t => {
  const f = await fixture(t); await f.all(); const now = Date.now, manager = f.manager();
  const lease = await manager.acquire(f.generations()), before = Date.now();
  f.driver.stop = async () => { Date.now = () => before - 1000; return { matched: true }; };
  try { await assert.rejects(manager.stop('worker', lease), /ACTION_UNCERTAIN/); }
  finally { Date.now = now; }
  assert.equal((await manager.finish(lease, { verified: true })).quarantined, true);
  await assert.rejects(f.manager().acquire(f.generations()), /LEASE_HELD/);
});

test('v2 manager: missing lease file cannot erase an incomplete execution claim', async t => {
  const f = await fixture(t); await f.all(); await f.manager().acquire(f.generations());
  await fs.unlink(path.join(f.directory, 'lease.json'));
  await assert.rejects(f.manager().acquire(f.generations()), /EXECUTION_INCOMPLETE/);
  assert.equal((await f.registry.inspect()).execution.state, 'active');
  assert.equal(f.calls.filter(([op]) => op === 'stop').length, 0);
});

test('v2 registry: a generated name collision refuses before overwriting retirement history', async t => {
  const f = await fixture(t); await f.all(); const manager = f.manager(), lease = await manager.acquire(f.generations());
  await manager.stop('controller', lease); await manager.finish(lease, { verified: true });
  const before = await f.registry.inspect(), randomUUID = crypto.randomUUID;
  try {
    crypto.randomUUID = () => f.entries.controller.generationId;
    await assert.rejects(f.registry.allocate('controller'), /NAME_COLLISION/);
  } finally { crypto.randomUUID = randomUUID; }
  assert.deepEqual(await f.registry.inspect(), before);
  assert.deepEqual(await fs.readdir(f.directory), ['ledger.json']);
});

test('v2 manager: retired-generation observation lease cannot be used for stop actions', async t => {
  const f = await fixture(t); await f.all(); const manager = f.manager(), lease = await manager.acquire(f.generations());
  await manager.stop('controller', lease); await manager.finish(lease, { verified: true });
  const readonly = await manager.acquire(f.generations(), { observeRetired: true }), calls = f.calls.length;
  assert.equal((await manager.snapshot(readonly)).controller.running, false);
  await assert.rejects(manager.stop('worker', readonly), /ACTION_UNCERTAIN/);
  assert.equal(f.calls.filter(([op]) => op === 'stop').length, 1);
  assert.ok(f.calls.length > calls); // Only the explicit snapshot added reads.
  assert.equal((await manager.finish(readonly, { verified: true })).quarantined, true);
});

test('v2 integration: real MCP handoff with a fresh controller registration preserves original worker/job and executes once', async t => {
  const { createFixture } = require('../scripts/worker-check.cjs');
  const { controller, mcpClient } = require('../scripts/worker-mcp-check.cjs');
  const { processIdentity } = require('../src/worker-prototype.cjs');
  const env = await createFixture({ deadlineMs: 45000 }), controllers = [];
  t.after(async () => { for (const c of controllers) await c.close(); await env.close(); });
  const info = await env.client.call('info'), first = await controller(env, info); controllers.push(first);
  const directory = path.join(env.base, 'instance-state'); await fs.mkdir(directory, { mode: 0o700 });
  const root = await fs.stat(env.root), self = await processIdentity();
  const context = { bootId: self.bootId, workerRuntimeInstanceId: info.runtimeInstanceId,
    workspace: { id: env.workspace.id, root: env.root, dev: String(root.dev), ino: String(root.ino) }, deadline: info.deadline,
    authorizationHash: crypto.createHash('sha256').update(JSON.stringify({ workspace: env.workspace, deadline: info.deadline })).digest('hex') };
  const registry = await openInstanceRegistry({ directory, context }), entries = {};
  const bind = async (role, pid, index) => {
    const entry = await registry.allocate(role), p = await processIdentity(pid);
    entries[role] = await registry.bind(entry.generationId, { unit: entry.unit, invocationId: String(index).repeat(32),
      processIdentity: { pid, bootId: p.bootId, startTime: p.startTime }, controlGroup: '/injected-v2/' + entry.unit,
      managerHierarchy: 'systemd-v1', killMode: 'control-group' });
  };
  await bind('worker', env.worker.pid, 1); await bind('controller', first.worker.pid, 2); await bind('guard', process.pid, 3);
  const worker = copy(entries.worker), oldController = copy(entries.controller);
  const ids = () => Object.fromEntries(ROLES.map(role => [role, entries[role].generationId]));
  const live = async expected => {
    try { const p = await processIdentity(expected.pid); return p.bootId === expected.bootId && p.startTime === expected.startTime && !['Z', 'X'].includes(p.state); }
    catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
  };
  const driver = {
    // Unit names and group emptiness are modeled; process identities and exits are real.
    inspect: async expected => ({ unit: await live(expected.processIdentity) ? expected : null,
      lastInvocationId: expected.invocationId, groupEmpty: !await live(expected.processIdentity) }),
    stop: async expected => {
      assert.deepEqual(expected, worker.observed); assert.equal(await live(expected.processIdentity), true);
      await env.client.call('stop', { reason: 'stop' }); await env.exited; return { matched: true };
    }
  };
  const manager = createInstanceManager({ registry, driver });
  const a = await mcpClient(first.port, env.workspace.token);
  const job = (await a.call('run_command', { command: 'printf x >> counter; while [ ! -f release ]; do sleep 0.05; done; printf V2_RESUMED', timeoutSeconds: 15 })).structuredContent;
  const lease = await manager.acquire(ids()); await first.finish('handoff');
  await manager.stop('controller', lease); await manager.finish(lease, { verified: true });
  const second = await controller(env, info); controllers.push(second); await bind('controller', second.worker.pid, 4);
  assert.notEqual(entries.controller.unit, oldController.unit); assert.deepEqual(entries.worker, worker);
  const b = await mcpClient(second.port, env.workspace.token), listed = (await b.call('list_commands')).structuredContent.jobs;
  assert.equal(listed[0].jobId, job.jobId); assert.equal(listed[0].completed, false);
  await b.call('write_file', { path: 'release', content: 'done', expectedVersion: 'new' });
  const done = (await b.call('get_command_output', { jobId: job.jobId, waitMs: 3000 })).structuredContent;
  assert.equal(done.success, true); assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), 'x');
  const final = await manager.acquire(ids()); await second.finish('handoff');
  await manager.stop('controller', final); await manager.stop('worker', final); await manager.finish(final, { verified: true });
  assert.equal((await registry.inspect()).execution.state, 'complete');
  assert.ok(!(await fs.readFile(path.join(directory, 'ledger.json'), 'utf8')).includes(env.workspace.token));
});

// The stat size is an allocation hint. These races must still be read through
// EOF (or the original MAX_BYTES + 1 sentinel), never trusted as final length.
async function observeRead(t, f, text, { afterStat, chunk, readError, closeError } = {}) {
  const file = path.join(f.directory, 'allocation-check.json');
  await fs.writeFile(file, text, { mode: 0o600 });
  const original = fs.open, observations = { lengths: [], reads: 0, closes: 0 };
  fs.open = async function(name, ...args) {
    const h = await original.call(this, name, ...args);
    if (name !== file) return h;
    const stat = h.stat.bind(h), read = h.read.bind(h), close = h.close.bind(h);
    h.stat = async (...args) => { const s = await stat(...args); if (afterStat) await afterStat(file); return s; };
    h.read = async (buffer, offset, length, position) => {
      observations.reads++; observations.lengths.push(buffer.length);
      if (readError) throw readError;
      return read(buffer, offset, chunk ? Math.min(chunk, length) : length, position);
    };
    h.close = async () => { observations.closes++; await close(); if (closeError) throw closeError; };
    return h;
  };
  t.after(() => { fs.open = original; });
  return { observations, run: () => f.registry.read('allocation-check.json') };
}
test('registry allocation: small UTF-8 metadata remains fresh and reads EOF with a small buffer', async t => {
  const f = await fixture(t), text = JSON.stringify({ text: '中文 🛠️' });
  const r = await observeRead(t, f, text, { chunk: 3 });
  assert.deepEqual(await r.run(), JSON.parse(text));
  assert.ok(r.observations.reads > 2); assert.equal(r.observations.closes, 1);
  assert.ok(r.observations.lengths.every(n => n === Buffer.byteLength(text) + 1));
  await fs.writeFile(path.join(f.directory, 'allocation-check.json'), '{"new":true}');
  assert.deepEqual(await r.run(), { new: true }); assert.equal(r.observations.closes, 2);
});
for (const initial of ['', '{}']) test(`registry allocation: growth from ${initial.length} bytes is read through EOF`, async t => {
  const f = await fixture(t), text = JSON.stringify({ value: 'x'.repeat(4096) });
  const r = await observeRead(t, f, initial, { afterStat: file => fs.writeFile(file, text) });
  assert.deepEqual(await r.run(), JSON.parse(text));
  assert.equal(r.observations.lengths[0], initial.length + 1);
  assert.equal(Math.max(...r.observations.lengths), MAX_BYTES + 1);
  assert.equal(r.observations.reads, 3);
  assert.equal(r.observations.closes, 1);
});
for (const bytes of [MAX_BYTES, MAX_BYTES + 1]) test(`registry allocation: growth to ${bytes} bytes keeps original size boundary`, async t => {
  const f = await fixture(t), text = ' '.repeat(bytes - 2) + '{}';
  const r = await observeRead(t, f, '{}', { afterStat: file => fs.writeFile(file, text) });
  if (bytes === MAX_BYTES) assert.deepEqual(await r.run(), {});
  else await assert.rejects(r.run(), e => e.code === 'WORKER_V2_PRIVATE_STATE_INVALID' && e.privateState.check === 'SIZE');
  assert.equal(Math.max(...r.observations.lengths), MAX_BYTES + 1);
  assert.equal(r.observations.closes, 1);
});
for (const text of ['', '{']) test(`registry allocation: truncated or invalid JSON (${text.length} bytes) still refuses`, async t => {
  const f = await fixture(t), r = await observeRead(t, f, '{"previous":true}', { afterStat: file => fs.writeFile(file, text) });
  await assert.rejects(r.run(), e => e.privateState.check === 'JSON');
  assert.equal(r.observations.closes, 1);
});
test('registry allocation: read failures close the handle and preserve diagnostic and close failure precedence', async t => {
  const f = await fixture(t), r = await observeRead(t, f, '{}', { readError: new Error('private read') });
  await assert.rejects(r.run(), e => e.privateState.check === 'READ' && !e.message.includes('private read'));
  assert.equal(r.observations.closes, 1);
});
test('registry allocation: a close failure is never swallowed after a successful read', async t => {
  const f = await fixture(t), error = new Error('close failed'), r = await observeRead(t, f, '{}', { closeError: error });
  await assert.rejects(r.run(), e => e === error); assert.equal(r.observations.closes, 1);
});
