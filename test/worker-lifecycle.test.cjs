'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { createFixture } = require('../scripts/worker-check.cjs');
const { controller, mcpClient } = require('../scripts/worker-mcp-check.cjs');
const { attachPrototypeBackend } = require('../src/worker-mcp.cjs');
const { processIdentity } = require('../src/worker-prototype.cjs');
const { createLifecyclePrototype, openLifecycleGuard, TARGETS } = require('../src/worker-lifecycle.cjs');
const key = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function living(expected) {
  try { const p = await processIdentity(expected.pid); return same(key(p), expected) && !['Z', 'X'].includes(p.state); }
  catch (e) { if (e.code === 'ENOENT' || e.code === 'ESRCH') return false; throw e; }
}
async function setup(t, { deadlineMs = 45000, clock } = {}) {
  const env = await createFixture({ deadlineMs }), controllers = [];
  t.after(async () => { for (const c of controllers) await c.close(); await env.close(); });
  const info = await env.client.call('info');
  const options = { configPath: env.configPath, socketPath: env.socketPath, expectedRuntimeInstanceId: info.runtimeInstanceId, until: info.deadline };
  const first = await controller(env, info); controllers.push(first);
  const backend = await attachPrototypeBackend(options);
  const makeUnit = (role, proc) => ({ unit: TARGETS[role], invocationId: (role === 'controller' ? 'a' : 'b').repeat(32),
    processIdentity: key(proc), controlGroup: '/fake-manager/' + role + '.service', managerHierarchy: 'systemd-v1', killMode: 'control-group' });
  const bound = { controller: makeUnit('controller', await processIdentity(first.worker.pid)), worker: makeUnit('worker', info.processIdentity) };
  const fault = { residual: false, emptyNever: false, stopCalls: 0, snapshot: null };
  // Real worker/controller PIDs and RPC; all unit/cgroup observations and actions are a test double.
  const manager = {
    snapshot: async () => {
      if (fault.snapshot) return fault.snapshot();
      const workerAlive = await living(bound.worker.processIdentity);
      const controllerAlive = await living(bound.controller.processIdentity);
      return { controller: controllerAlive ? bound.controller : null, controllerGroupEmpty: !controllerAlive,
        controllerLastInvocationId: bound.controller.invocationId,
        worker: workerAlive ? bound.worker : null, workerGroupEmpty: !workerAlive && !fault.residual,
        workerLastInvocationId: bound.worker.invocationId };
    },
    stopController: async (expected, reason) => {
      assert.deepEqual(expected, bound.controller);
      const fresh = await manager.snapshot();
      if (fresh.controller && !same(fresh.controller, expected)) return { matched: false };
      if (reason === 'panic' && await living(expected.processIdentity)) await first.finish('panic');
      else await first.close();
      return { matched: true };
    },
    stopWorker: async expected => {
      fault.stopCalls++; assert.deepEqual(expected, bound.worker);
      const fresh = await manager.snapshot();
      if (fresh.worker && !same(fresh.worker, expected) || fresh.workerLastInvocationId !== expected.invocationId) return { matched: false };
      if (await living(expected.processIdentity)) { env.worker.kill('SIGTERM'); await env.exited; }
      if (!fault.emptyNever) fault.residual = false;
      return { matched: true };
    }
  };
  const lifecycle = await createLifecyclePrototype({ backend, manager, ...(clock ? { clock } : {}) });
  const reopen = () => openLifecycleGuard({ backend, manager, ...(clock ? { clock } : {}) });
  return { ...env, info, options, backend, first, bound, fault, manager, lifecycle, reopen,
    client: await mcpClient(first.port, env.workspace.token),
    reconnect: async () => { const c = await controller(env, info); controllers.push(c); return { controller: c, client: await mcpClient(c.port, env.workspace.token) }; } };
}
async function pending(env) {
  return (await env.client.call('run_command', { command: 'printf x >> counter; while [ ! -f release ]; do sleep 0.05; done; echo COMPLETE', timeoutSeconds: 15 })).structuredContent;
}
async function handoff(env) { return env.lifecycle.prepareHandoff(() => env.first.finish('handoff')); }
async function jobSnapshot(env, jobId) { return JSON.parse(await fs.readFile(path.join(env.state, 'jobs', jobId + '.json'), 'utf8')).snapshot; }

test('worker lifecycle: durable one-use handoff survives controller exit and resumes the same pending MCP job without replay', async t => {
  const env = await setup(t), job = await pending(env);
  const permit = await handoff(env); assert.equal(permit.prepared, true);
  const eventId = crypto.randomUUID(), guard = await env.reopen();
  assert.equal((await guard.guard({ eventId })).kept, true);
  assert.equal((await (await env.reopen()).guard({ eventId })).kept, true, 'retry the same guard event is idempotent');
  const next = await env.reconnect();
  const listed = (await next.client.call('list_commands')).structuredContent.jobs;
  assert.equal(listed[0].jobId, job.jobId); assert.equal(listed[0].completed, false);
  await next.client.call('write_file', { path: 'release', expectedVersion: 'new', content: 'release' });
  const done = (await next.client.call('get_command_output', { jobId: job.jobId, waitMs: 3000 })).structuredContent;
  assert.equal(done.success, true); assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), 'x');
  const text = await fs.readFile(path.join(env.state, 'lifecycle', 'binding.json'), 'utf8');
  assert.ok(!text.includes(env.workspace.token)); assert.ok(!text.includes('printf'));
  for (const name of ['binding.json', 'permit.json', 'consumed.json'])
    assert.equal((await fs.stat(path.join(env.state, 'lifecycle', name))).mode & 0o777, 0o600);
  await next.controller.finish('stop');
  assert.equal((await env.lifecycle.stop()).verified, true);
  assert.equal(env.fault.stopCalls, 0);
});

test('worker lifecycle: a different exit event cannot reuse the consumed maintenance permit', async t => {
  const env = await setup(t), job = await pending(env); await handoff(env);
  const guard = await env.reopen();
  assert.equal((await guard.guard({ eventId: crypto.randomUUID() })).kept, true);
  const stopped = await guard.guard({ eventId: crypto.randomUUID() });
  assert.equal(stopped.verified, true); assert.equal(stopped.stopped, true);
  assert.equal((await jobSnapshot(env, job.jobId)).completed, true);
  assert.equal((await guard.guard({ eventId: crypto.randomUUID() })).stopped, true);
});

for (const reason of ['stop', 'panic', 'expired', 'revoked']) test('worker lifecycle: ' + reason + ' overrides a prepared permit', async t => {
  const env = await setup(t), job = await pending(env); await handoff(env);
  const guard = await env.reopen();
  const stopped = await guard.guard({ eventId: crypto.randomUUID(), reason });
  assert.equal(stopped.verified, true); assert.equal(stopped.trigger, reason);
  assert.equal((await jobSnapshot(env, job.jobId)).completed, true);
  assert.equal((await env.lifecycle.guard({ eventId: crypto.randomUUID() })).kept, undefined);
});

test('worker lifecycle: stop during quiescence latches before a permit can be issued', async t => {
  const env = await setup(t); await pending(env);
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; }), started = new Promise(resolve => { entered = resolve; });
  const preparing = env.lifecycle.prepareHandoff(async () => { entered(); await gate; }); preparing.catch(() => {});
  await started;
  const stop = env.lifecycle.stop('panic'); stop.catch(() => {}); release();
  assert.equal((await stop).verified, true); await assert.rejects(preparing);
  await assert.rejects(fs.stat(path.join(env.state, 'lifecycle', 'permit.json')), { code: 'ENOENT' });
});

test('worker lifecycle: a separate guard stop latch overrides the issuer quiescing concurrently', async t => {
  const env = await setup(t); await pending(env);
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; }), started = new Promise(resolve => { entered = resolve; });
  const preparing = env.lifecycle.prepareHandoff(async () => { entered(); await gate; }); preparing.catch(() => {});
  await started;
  const guard = await env.reopen(), stopped = guard.stop('panic'); stopped.catch(() => {});
  await stopped; release(); await assert.rejects(preparing);
  await assert.rejects(fs.stat(path.join(env.state, 'lifecycle', 'permit.json')), { code: 'ENOENT' });
});

test('worker lifecycle: actual controller SIGKILL without a permit is stopped by an externally invoked fake-manager guard', async t => {
  const env = await setup(t), job = await pending(env);
  env.first.worker.kill('SIGKILL'); assert.equal((await env.first.exited).signal, 'SIGKILL');
  const result = await (await env.reopen()).guard({ eventId: crypto.randomUUID() });
  assert.equal(result.verified, true); assert.equal((await env.exited).code, 0);
  assert.equal((await jobSnapshot(env, job.jobId)).completed, true);
});

for (const kind of ['wall-expired', 'wall-backward', 'boot-expired', 'corrupt', 'different-binding'])
  test('worker lifecycle: ' + kind + ' permit never authorizes survival', async t => {
    const now = Date.now(); let wall = now, boot = 100000;
    const env = await setup(t, { clock: { wall: () => wall, boot: () => boot } }); await pending(env); await handoff(env);
    if (kind === 'wall-expired') wall += 30001;
    if (kind === 'wall-backward') wall--;
    if (kind === 'boot-expired') boot += 30001;
    const file = path.join(env.state, 'lifecycle', 'permit.json');
    if (kind === 'corrupt') await fs.writeFile(file, '{broken', { mode: 0o600 });
    if (kind === 'different-binding') {
      const permit = JSON.parse(await fs.readFile(file, 'utf8')); permit.binding.controller.invocationId = 'c'.repeat(32);
      await fs.writeFile(file, JSON.stringify(permit), { mode: 0o600 });
    }
    assert.equal((await (await env.reopen()).guard({ eventId: crypto.randomUUID() })).stopped, true);
  });

test('worker lifecycle: revocation after handoff cannot be mistaken for maintenance', async t => {
  const env = await setup(t), job = await pending(env); await handoff(env); await env.save({ commands: false });
  assert.equal((await (await env.reopen()).guard({ eventId: crypto.randomUUID() })).verified, true);
  assert.equal((await jobSnapshot(env, job.jobId)).completed, true);
});

test('worker lifecycle: unknown/replaced unit identity refuses every manager stop action', async t => {
  const env = await setup(t); await pending(env);
  for (const changed of [{ invocationId: 'f'.repeat(32) }, { controlGroup: '/fake-manager/foreign.service' },
    { processIdentity: { ...env.bound.worker.processIdentity, bootId: crypto.randomUUID() } },
    { processIdentity: { ...env.bound.worker.processIdentity, startTime: '0' } },
    { unit: TARGETS.controller }, { processIdentity: { ...env.bound.worker.processIdentity, pid: process.pid } }]) {
    env.fault.snapshot = async () => ({ controller: env.bound.controller,
      worker: { ...env.bound.worker, ...changed }, workerGroupEmpty: false });
    await assert.rejects((await env.reopen()).stop('panic'), /IDENTITY_UNVERIFIED/);
  }
  assert.equal(env.fault.stopCalls, 0); assert.equal(await living(env.bound.worker.processIdentity), true);
});

test('worker lifecycle: a stop ACK and empty group claim without a worker receipt are unverified', async t => {
  const env = await setup(t);
  env.manager.stopController = async () => { env.first.worker.kill('SIGKILL'); await env.first.exited; return { matched: true }; };
  env.backend.stop = async () => ({ verified: true });
  env.backend.verifyStopped = async () => null;
  await assert.rejects(env.lifecycle.stop(), /STOP_UNVERIFIED/);
  assert.equal(env.fault.stopCalls, 1);
});

test('worker lifecycle: a residual group requires the bound manager stop and verified empty observation', async t => {
  const env = await setup(t); await pending(env); env.fault.residual = true;
  assert.equal((await env.lifecycle.stop()).managerGroupEmpty, true);
  assert.equal(env.fault.stopCalls, 1);
});

test('worker lifecycle: nonempty group after manager ACK remains unverified', async t => {
  const env = await setup(t); env.fault.residual = true; env.fault.emptyNever = true;
  await assert.rejects(env.lifecycle.stop(), /STOP_UNVERIFIED/);
  assert.equal(env.fault.stopCalls, 1);
});

test('worker lifecycle: a controller stop ACK without actual ingress/process shutdown is unverified', async t => {
  const env = await setup(t);
  env.manager.stopController = async () => ({ matched: true });
  await assert.rejects(env.lifecycle.stop(), /STOP_UNVERIFIED/);
  assert.equal(await living(env.bound.controller.processIdentity), true);
  assert.equal(await living(env.bound.worker.processIdentity), false);
});

test('worker lifecycle: unsafe private state and live-controller guard refuse maintenance', async t => {
  const env = await setup(t);
  await assert.rejects(env.lifecycle.guard({ eventId: crypto.randomUUID() }), /CONTROLLER_NOT_EXITED/);
  assert.equal(await living(env.bound.worker.processIdentity), true);
  const file = path.join(env.state, 'lifecycle', 'binding.json');
  await fs.chmod(file, 0o644); await assert.rejects(env.reopen(), /PRIVATE_STATE_INVALID/); await fs.chmod(file, 0o600);
  await fs.rename(file, file + '.original'); await fs.symlink(file + '.original', file);
  await assert.rejects(env.reopen(), /PRIVATE_STATE_INVALID/);
});

test('worker lifecycle: an invalid quiescence receipt cannot authorize handoff', async t => {
  const env = await setup(t); await pending(env);
  await assert.rejects(env.lifecycle.prepareHandoff(async () => ({ detached: true })), /HANDOFF_REFUSED/);
  assert.equal((await env.exited).code, 0);
  await assert.rejects(fs.stat(path.join(env.state, 'lifecycle', 'permit.json')), { code: 'ENOENT' });
});

test('worker lifecycle: guard instances cannot issue another permit or attach a different binding', async t => {
  const env = await setup(t), guard = await env.reopen();
  await assert.rejects(guard.prepareHandoff(async () => ({})), /HANDOFF_REFUSED/);
  const file = path.join(env.state, 'lifecycle', 'binding.json'), binding = JSON.parse(await fs.readFile(file, 'utf8'));
  binding.workerRuntimeInstanceId = crypto.randomUUID(); await fs.writeFile(file, JSON.stringify(binding), { mode: 0o600 });
  await assert.rejects(env.reopen(), /BINDING_INVALID/);
  assert.equal(await living(env.bound.worker.processIdentity), true);
});

test('worker lifecycle: manager failure and a hung snapshot never grant handoff or kill an unknown target', async t => {
  const env = await setup(t);
  env.fault.snapshot = async () => { throw new Error('PRIVATE_CONTENT_MUST_NOT_LEAK'); };
  await assert.rejects((await env.reopen()).stop(), e => e.message === 'WORKER_LIFECYCLE_MANAGER_UNCERTAIN');
  env.fault.snapshot = () => new Promise(() => {});
  const started = Date.now();
  await assert.rejects((await env.reopen()).stop(), /MANAGER_UNCERTAIN/);
  assert.ok(Date.now() - started < 3000); assert.equal(env.fault.stopCalls, 0);
  assert.equal(await living(env.bound.worker.processIdentity), true);
});

test('worker lifecycle: a corrupt stop latch still terminates the bound processes and reports state unverified', async t => {
  const env = await setup(t), job = await pending(env);
  await fs.writeFile(path.join(env.state, 'lifecycle', 'stop.json'), '{incomplete', { mode: 0o600 });
  await assert.rejects(env.lifecycle.stop('panic'), /STOP_STATE_UNVERIFIED/);
  assert.equal(await living(env.bound.worker.processIdentity), false);
  assert.equal(await living(env.bound.controller.processIdentity), false);
  assert.equal((await jobSnapshot(env, job.jobId)).completed, true);
  assert.equal((await env.backend.verifyStopped()).verified, true);
});
