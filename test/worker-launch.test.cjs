'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { fork } = require('node:child_process');
const { openInstanceRegistry, createInstanceManager } = require('../src/worker-instances.cjs');
const { createInstanceLauncher } = require('../src/worker-launch.cjs');
const { processIdentity, WorkerClient, MARKER, startPrototype } = require('../src/worker-prototype.cjs');
const { authorizationFingerprint } = require('../src/worker-guard.cjs');
const { attachPrototypeBackend } = require('../src/worker-mcp.cjs');
const { createInstanceProtocol } = require('../src/worker-instance-events.cjs');
const { createOwnerBridge } = require('../src/worker-staged.cjs');
const { mcpClient, controller } = require('../scripts/worker-mcp-check.cjs');
const clone = v => JSON.parse(JSON.stringify(v));
async function fixture(t, milliseconds = 45000) {
  const base = await mkTempDir('.lb-launch-check-');
  let f;
  t.after(async () => { await f?.cleanup?.(); await fs.rm(base, { recursive: true, force: true }); });
  const directory = path.join(base, 'instances'), root = path.join(base, 'project'), state = path.join(base, 'state');
  for (const d of [directory, root, state]) await fs.mkdir(d, { mode: 0o700 });
  const st = await fs.stat(root), bootId = (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();
  const workspace = { id: 'launch-workspace', name: 'synthetic-launch', root, token: crypto.randomBytes(32).toString('hex'),
    enabled: true, write: true, commands: true, shell: false, desktop: false };
  const deadline = new Date(Date.now() + milliseconds).toISOString();
  const context = { bootId, workerRuntimeInstanceId: crypto.randomUUID(), workspace: { id: workspace.id, root,
    dev: String(st.dev), ino: String(st.ino) }, deadline, authorizationHash: authorizationFingerprint(workspace, Date.parse(deadline)) };
  const registry = await openInstanceRegistry({ directory, context }), units = new Map(), calls = [];
  f = { base, directory, root, state, context, workspace, registry, units, calls, startHook: null, readyHook: null, stopHook: null, admitHook: null };
  const driver = {
    start: async plan => {
      calls.push(['start', plan.role, plan]); const hooked = await f.startHook?.(plan); if (hooked) return hooked;
      const i = ['worker', 'controller', 'guard'].indexOf(plan.role);
      const observed = { unit: plan.unit, invocationId: String(i + 1).repeat(32),
        processIdentity: { pid: 730000 + i, bootId, startTime: String(300 + i) },
        controlGroup: '/launch-fixture/' + plan.unit, managerHierarchy: 'systemd-v1', killMode: 'control-group' };
      units.set(plan.unit, observed); return { accepted: true, unit: observed };
    },
    inspect: async expected => ({ unit: units.get(expected.unit) || null, lastInvocationId: expected.invocationId, groupEmpty: !units.has(expected.unit) }),
    ready: async (plan, expected) => {
      calls.push(['ready', plan.role]); const hooked = await f.readyHook?.(plan, expected); if (hooked) return hooked;
      return { ready: true, role: plan.role, generationId: plan.generationId, invocationId: expected.invocationId,
        workerRuntimeInstanceId: context.workerRuntimeInstanceId, deadline, authorizationHash: context.authorizationHash, admissionClosed: true };
    },
    admit: async (expected, options) => {
      calls.push(['admit', expected.unit]); const hooked = await f.admitHook?.(expected, options); if (hooked) return hooked;
      return { admitted: true, launchId: options.launchId, controllerInvocationId: expected.invocationId, deadline };
    },
    stop: async (expected, options) => {
      calls.push(['stop', expected.unit, options]); const hooked = await f.stopHook?.(expected, options); if (hooked) return hooked;
      assert.deepEqual(units.get(expected.unit), expected); units.delete(expected.unit); return { matched: true };
    }
  };
  return Object.assign(f, { driver, launch: options => createInstanceLauncher({ registry, driver, ...options }),
    status: () => registry.read('launch-status.json') });
}

test('launcher: worker and guard precede the closed controller, all readiness gates precede admission', async t => {
  const f = await fixture(t), result = await f.launch().start(); assert.equal(result.ready, true);
  assert.equal(result.deploymentReady, false); assert.equal((await f.status()).phase, 'admitted');
  assert.deepEqual(f.calls.filter(c => c[0] === 'start').map(c => c[1]), ['worker', 'guard', 'controller']);
  assert.equal(f.calls.at(-1)[0], 'admit'); assert.equal(f.calls.filter(c => c[0] === 'ready').length, 6);
  for (const [, role, plan] of f.calls.filter(c => c[0] === 'start')) {
    assert.equal(plan.context.deadline, f.context.deadline); assert.equal(plan.admissionClosed, true);
    assert.ok(plan.properties.RuntimeMaxUSec > 0 && plan.properties.RuntimeMaxUSec <= 45000000);
    assert.equal(plan.properties.KillMode, 'control-group'); assert.equal(plan.properties.Restart, 'no');
    assert.equal(plan.properties.TimeoutStopUSec, role === 'guard' ? 5000000 : 15000000);
  }
  for (const file of ['launch-owner.json', 'launch-status.json']) {
    const s = await fs.stat(path.join(f.directory, file)); assert.equal(s.mode & 0o777, 0o600);
    assert.ok(s.size < 65536); assert.ok(!(await fs.readFile(path.join(f.directory, file), 'utf8')).includes(f.workspace.token));
  }
  assert.deepEqual(await fs.readdir(f.root), []);
});

test('launcher: no native default, forged registry, unsafe budgets and invalid prototype runtime identity refuse before actions', async t => {
  const f = await fixture(t);
  assert.throws(() => createInstanceLauncher({ registry: f.registry }), /OPTIONS_INVALID/);
  assert.throws(() => createInstanceLauncher({ registry: {}, driver: f.driver }), /OPTIONS_INVALID/);
  assert.throws(() => f.launch({ budgetMs: 60001 }), /OPTIONS_INVALID/);
  await assert.rejects(startPrototype('/does-not-exist', { runtimeInstanceId: 'invalid' }), /RUNTIME_ID_INVALID/);
  assert.equal(f.calls.length, 0);
});

test('launcher: old/long windows and an existing instance ledger never dispatch or create an owner', async t => {
  for (const duration of [-1, 1500, 65000]) {
    const f = await fixture(t, duration); await assert.rejects(f.launch().start(), /LAB_WINDOW_REQUIRED/);
    assert.equal(f.calls.length, 0); assert.equal(await f.registry.read('launch-owner.json'), null);
  }
  const f = await fixture(t); await f.registry.allocate('worker');
  await assert.rejects(f.launch().start(), /EXISTING_STATE/); assert.equal(f.calls.length, 0);
});

test('launcher: explicit pre-dispatch refusal rolls back only verified earlier generations, guard last', async t => {
  const f = await fixture(t); f.startHook = plan => plan.role === 'controller' ? { accepted: false } : null;
  const result = await f.launch().start(); assert.equal(result.rollbackVerified, true); assert.equal(result.quarantined, false);
  assert.equal((await f.status()).phase, 'rolled-back');
  const stops = f.calls.filter(c => c[0] === 'stop');
  assert.deepEqual(stops.map(c => c[1]), ['worker', 'guard'].map(role => f.calls.find(c => c[0] === 'start' && c[1] === role)[2].unit));
  assert.ok(stops.every(c => c[2].leaseId && c[2].generations)); assert.equal(await f.registry.read('lease.json'), null);
  assert.equal((await f.registry.inspect()).execution.state, 'complete');
});

test('launcher: a known not-ready controller rolls back controller, worker, then guard', async t => {
  const f = await fixture(t); f.readyHook = plan => plan.role === 'controller' ? { ready: false } : null;
  const result = await f.launch().start(); assert.equal(result.rollbackVerified, true); assert.equal(f.units.size, 0);
  assert.deepEqual(f.calls.filter(c => c[0] === 'stop').map(c => /localbridge-(\w+)-v2/.exec(c[1])[1]), ['controller', 'worker', 'guard']);
  assert.equal(f.calls.some(c => c[0] === 'admit'), false);
});

test('launcher: lost start response, bare ACK and wrong startup identity quarantine without guessing or stopping by name', async t => {
  for (const mode of ['lost', 'ack', 'identity']) {
    const f = await fixture(t);
    f.startHook = plan => {
      if (plan.role !== 'guard') return null;
      if (mode === 'lost') throw new Error('secret-driver-output');
      if (mode === 'ack') return { accepted: true };
      return { accepted: true, unit: { unit: 'localbridge.service' } };
    };
    const result = await f.launch().start(); assert.equal(result.quarantined, true); assert.equal(result.rollbackVerified, false);
    assert.equal((await f.status()).phase, 'quarantined'); assert.equal(f.calls.some(c => c[0] === 'stop' || c[0] === 'admit'), false);
    assert.ok(!JSON.stringify(result).includes('secret-driver'));
    await assert.rejects(f.launch().start(), /EXISTING_STATE/);
  }
});

test('launcher: late start result cannot bind, admit, rollback or authorize a second launch', async t => {
  const f = await fixture(t); let release;
  f.startHook = () => new Promise(resolve => { release = resolve; });
  const launcher = f.launch({ timeoutMs: 30 }), result = await launcher.start(); assert.equal(result.quarantined, true);
  release({ accepted: false }); await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.calls.length, 1); assert.equal((await f.registry.inspect()).entries.some(e => e.observed), false);
  await assert.rejects(launcher.start(), /ALREADY_USED/); await assert.rejects(f.launch().start(), /EXISTING_STATE/);
});

test('launcher: incorrect readiness authorization and replaced process generation prevent admission', async t => {
  for (const mode of ['authorization', 'generation']) {
    const f = await fixture(t);
    if (mode === 'authorization') f.readyHook = () => ({ ready: true, authorizationHash: 'bad' });
    else f.readyHook = (plan, expected) => { f.units.set(expected.unit, { ...expected, invocationId: 'f'.repeat(32) }); return null; };
    const result = await f.launch().start(); assert.equal(result.quarantined, true);
    assert.equal(f.calls.some(c => c[0] === 'admit' || c[0] === 'stop'), false);
  }
});

test('launcher: uncertain admission never repeats admission or reports a clean rollback', async t => {
  const f = await fixture(t); f.admitHook = () => { throw new Error('lost admission response'); };
  const result = await f.launch().start(); assert.equal(result.quarantined, true); assert.equal(result.ready, false);
  assert.equal(f.calls.filter(c => c[0] === 'admit').length, 1); assert.equal(f.calls.some(c => c[0] === 'stop'), false);
});

test('launcher: incomplete/failed startup blocks regular manager acquisition; successful startup permits it', async t => {
  const f = await fixture(t); let enter, release;
  const entered = new Promise(resolve => { enter = resolve; });
  f.startHook = () => { enter(); return new Promise(resolve => { release = resolve; }); };
  const running = f.launch().start(); await entered;
  const ledger = await f.registry.inspect(), generations = Object.fromEntries(ledger.entries.map(e => [e.role, e.generationId]));
  const manager = createInstanceManager({ registry: f.registry, driver: f.driver });
  await assert.rejects(manager.acquire(generations), /STARTUP_INCOMPLETE/);
  release({ accepted: false }); await running;
  assert.equal(await f.registry.read('lease.json'), null);
  const g = await fixture(t), result = await g.launch().start();
  const m = createInstanceManager({ registry: g.registry, driver: g.driver }), lease = await m.acquire(result.generations);
  assert.equal((await m.finish(lease, { verified: true })).released, true);
});

test('launcher: stop ACK with remaining processes retains the durable execution lease', async t => {
  const f = await fixture(t); f.readyHook = plan => plan.role === 'controller' ? { ready: false } : null;
  f.stopHook = () => ({ matched: true }); const result = await f.launch().start();
  assert.equal(result.quarantined, true); assert.equal(result.rollbackVerified, false);
  assert.equal((await f.registry.inspect()).execution.state, 'active'); assert.ok(await f.registry.read('lease.json'));
});

test('launcher: racing launchers do not share ownership and unknown old claims are never reaped', async t => {
  const f = await fixture(t), results = await Promise.allSettled([f.launch().start(), f.launch().start()]);
  assert.equal(results.filter(r => r.status === 'fulfilled' && r.value.ready).length, 1);
  assert.equal(f.calls.filter(c => c[0] === 'start').length, 3);
  await assert.rejects(f.launch().start(), /EXISTING_STATE/);
});

test('launcher: a disappeared guard during final readiness prevents admission and allows verified rollback', async t => {
  const f = await fixture(t);
  f.readyHook = plan => {
    if (plan.role === 'controller') {
      const guard = f.calls.find(c => c[0] === 'start' && c[1] === 'guard')[2]; f.units.delete(guard.unit);
    }
  };
  const result = await f.launch().start(); assert.equal(result.rollbackVerified, true);
  assert.equal(f.calls.some(c => c[0] === 'admit'), false); assert.equal(f.units.size, 0);
});

test('launcher: replaced workspace or unsafe owner record stops startup without guessing at cleanup', async t => {
  for (const mode of ['root', 'owner']) {
    const f = await fixture(t); let changed = false;
    f.readyHook = async () => {
      if (changed) return; changed = true;
      if (mode === 'root') { await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 }); }
      else await fs.chmod(path.join(f.directory, 'launch-owner.json'), 0o644);
    };
    const result = await f.launch().start(); assert.equal(result.quarantined, true);
    assert.equal(f.calls.some(c => c[0] === 'admit' || c[0] === 'stop'), false);
  }
});

test('launcher: a delayed rollback stop remains quarantined after a late ACK and is not retried', async t => {
  const f = await fixture(t); let release;
  f.readyHook = plan => plan.role === 'controller' ? { ready: false } : null;
  f.stopHook = () => new Promise(resolve => { release = resolve; });
  const result = await f.launch({ timeoutMs: 100 }).start(); assert.equal(result.quarantined, true);
  assert.equal((await f.registry.inspect()).execution.state, 'active');
  assert.equal(typeof release, 'function'); release({ matched: true }); await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.calls.filter(c => c[0] === 'stop').length, 1);
  await assert.rejects(f.launch().start(), /EXISTING_STATE/);
});

test('launcher: wall clock rollback never admits or extends the native runtime plan', async t => {
  const f = await fixture(t), now = Date.now;
  f.startHook = () => { Date.now = () => now() - 10000; return { accepted: false }; };
  try {
    const result = await f.launch().start(); assert.equal(result.quarantined, true);
    assert.equal(f.calls.length, 1); assert.equal(f.calls[0][2].properties.RuntimeMaxUSec <= 45000000, true);
  } finally { Date.now = now; }
});

for (const mode of ['coding', 'registration', 'staged', 'staged-stop', 'staged-handoff', 'staged-expiry']) test(mode === 'coding' ?
  'launcher integration: closed real controller admits only after gates; sandbox MCP edit/run and new-session same job succeed' :
  mode === 'staged' ? 'staged launcher: private bootstrap registers before admission; independent guard uses owner IPC and external exit verification' :
  mode === 'staged-stop' ? 'staged launcher: panic latched during bootstrap prevents admission and rolls back known roles' :
  mode === 'staged-handoff' ? 'staged launcher: admitted bootstrap registration issues maintenance once; new real MCP resumes the same worker job' :
  mode === 'staged-expiry' ? 'staged launcher: real worker cutoff triggers the independent guard and original-job cleanup without renewal' :
  'launcher integration: real lifecycle registration before admission is refused and known startup roles roll back without opening MCP', async t => {
  const staged = mode.startsWith('staged');
  const f = await fixture(t, mode === 'staged-expiry' ? 8000 : staged ? 300000 : 45000), configPath = path.join(f.state, 'prototype.json'), socketPath = path.join(f.state, 'worker.sock');
  await fs.writeFile(configPath, JSON.stringify({ version: 2, prototype: { mode: MARKER, deadline: f.context.deadline },
    workspaces: [f.workspace] }), { mode: 0o600 });
  const children = {}, identities = {}, messages = [], exits = {}, extraControllers = []; let port, registrationCode, stagedProtocol, bridge, configured = false;
  f.cleanup = async () => {
    for (const c of extraControllers) await c.close();
    for (const role of ['controller', 'worker', 'guard']) {
      const child = children[role]; if (!child || child.exitCode !== null || child.signalCode !== null) continue;
      child.kill('SIGTERM'); const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
      try { await exits[role]; } finally { clearTimeout(timer); }
    }
  };
  function message(child, send, key, timeout = 3000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { child.off('message', on); reject(new Error('FIXTURE_REPLY_TIMEOUT')); }, timeout);
      function on(m) { messages.push(m); if (m[key]) { clearTimeout(timer); child.off('message', on); resolve(m); } }
      child.on('message', on); if (send) child.send(send);
    });
  }
  const alive = async expected => {
    try { const p = await processIdentity(expected.pid); return p.bootId === expected.bootId && p.startTime === expected.startTime && !['Z', 'X'].includes(p.state); }
    catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
  };
  f.driver.start = async plan => {
    const script = staged && plan.role === 'guard' ? 'worker-staged-guard.cjs' : 'worker-launch-role.cjs';
    const child = fork(path.join(__dirname, 'fixtures', script), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    children[plan.role] = child; exits[plan.role] = new Promise(resolve => child.once('exit', resolve));
    if (staged && plan.role === 'guard') child.on('message', async m => {
      if (!m.managerRequest || !bridge) return;
      let reply;
      try { reply = await bridge.handle(m.managerRequest); }
      catch (e) { reply = { id: m.managerRequest.id, ok: false, code: 'WORKER_OWNER_ACTION_UNVERIFIED',
        cause: ['WORKER_OWNER_REQUEST_INVALID', 'WORKER_OWNER_BUSY', 'WORKER_OWNER_GUARD_CHANGED', 'WORKER_OWNER_REQUEST_REUSED'].includes(e.code) ? e.code : 'UNVERIFIED' }; }
      if (child.connected) child.send({ managerReply: reply });
      if (!reply.ok) messages.push({ ownerDiagnostic: { method: m.managerRequest.method, cause: reply.cause, ...bridge.status() } });
    });
    await message(child, null, 'listening');
    await message(child, { start: true, role: plan.role, configPath, runtimeInstanceId: f.context.workerRuntimeInstanceId }, 'armed');
    const p = await processIdentity(child.pid), i = ['worker', 'controller', 'guard'].indexOf(plan.role);
    const observed = { unit: plan.unit, invocationId: String(i + 1).repeat(32), processIdentity: { pid: p.pid, bootId: p.bootId, startTime: p.startTime },
      controlGroup: '/launch-fixture/' + plan.unit, managerHierarchy: 'systemd-v1', killMode: 'control-group' };
    identities[plan.role] = observed; return { accepted: true, unit: observed };
  };
  f.driver.inspect = async expected => ({ unit: await alive(expected.processIdentity) ? expected : null,
    lastInvocationId: expected.invocationId, groupEmpty: !await alive(expected.processIdentity) });
  const ready = f.driver.ready;
  f.driver.ready = async (plan, expected) => {
    assert.equal(port, undefined, 'controller has not opened its MCP listener');
    if (plan.role === 'worker') assert.equal((await new WorkerClient(socketPath, f.workspace.token).call('info')).runtimeInstanceId, f.context.workerRuntimeInstanceId);
    if (staged && plan.role === 'guard' && identities.controller && !configured) {
      configured = true;
      const ledger = await f.registry.inspect(), generations = Object.fromEntries(ledger.entries.map(e => [e.role, e.generationId]));
      const manager = createInstanceManager({ registry: f.registry, driver: f.driver });
      bridge = createOwnerBridge({ registry: f.registry, manager, generations, guardIdentity: identities.guard.processIdentity });
      await message(children.guard, { configure: true, directory: f.directory, stateDirectory: f.state,
        generations, ownerIdentity: { pid: process.pid, bootId: f.context.bootId, startTime: (await processIdentity()).startTime } }, 'configured');
    }
    if (mode === 'registration' && plan.role === 'controller') {
      const ledger = await f.registry.inspect(), generations = Object.fromEntries(ledger.entries.map(e => [e.role, e.generationId]));
      const manager = createInstanceManager({ registry: f.registry, driver: f.driver });
      const protocol = await createInstanceProtocol({ registry: f.registry, manager, generations, stateDirectory: f.state });
      const backend = await attachPrototypeBackend({ configPath, socketPath,
        expectedRuntimeInstanceId: f.context.workerRuntimeInstanceId, until: f.context.deadline });
      try { await protocol.prepare(backend); registrationCode = 'UNEXPECTED_SUCCESS'; }
      catch (e) { registrationCode = e.code; }
      return { ready: false }; // Never bypass the gate by reporting this guard as ready.
    }
    return ready(plan, expected);
  };
  f.driver.stop = async expected => {
    const role = Object.keys(identities).find(key => identities[key].unit === expected.unit);
    assert.deepEqual(identities[role], expected);
    assert.equal(await alive(expected.processIdentity), true);
    children[role].send({ stop: true }); await exits[role];
    assert.equal(await alive(expected.processIdentity), false); return { matched: true };
  };
  f.driver.admit = async (expected, options) => {
    const reply = await message(children.controller, { admit: true, configPath, socketPath,
      runtimeInstanceId: f.context.workerRuntimeInstanceId, deadline: f.context.deadline }, 'admitted'); port = reply.port;
    return { admitted: true, launchId: options.launchId, controllerInvocationId: expected.invocationId, deadline: f.context.deadline };
  };
  if (staged) f.driver.prepare = async ({ permit, generations }) => {
    const manager = createInstanceManager({ registry: f.registry, driver: f.driver });
    stagedProtocol = await createInstanceProtocol({ registry: f.registry, manager, generations, stateDirectory: f.state });
    const backend = await attachPrototypeBackend({ configPath, socketPath, expectedRuntimeInstanceId: f.context.workerRuntimeInstanceId, until: f.context.deadline });
    await assert.rejects(stagedProtocol.prepare(backend), /STARTUP_INCOMPLETE/);
    const receipt = await stagedProtocol.prepareBeforeAdmission(backend, permit);
    await assert.rejects(manager.acquire(generations), /STARTUP_INCOMPLETE/);
    if (mode === 'staged-stop') await stagedProtocol.writeEvent('panic');
    return receipt;
  };
  const result = await f.launch(staged ? { mode: 'staged-guard' } : {}).start();
  if (mode === 'staged-stop') {
    assert.equal(result.ready, false); assert.equal(result.rollbackVerified, true, JSON.stringify(result));
    assert.equal(port, undefined); assert.equal(await f.registry.read('bootstrap-complete.json'), null); return;
  }
  if (mode === 'registration') {
    assert.equal(registrationCode, 'WORKER_V2_STARTUP_INCOMPLETE');
    assert.equal(result.ready, false); assert.equal(result.rollbackVerified, true, JSON.stringify(result));
    assert.equal(result.quarantined, false); assert.equal(port, undefined);
    assert.equal(messages.some(m => m.admitted), false); assert.equal((await f.status()).phase, 'rolled-back');
    assert.equal(await f.registry.read('lease.json'), null);
    assert.equal((await fs.readdir(f.state)).some(name => name.startsWith('lifecycle-v2-')), false);
    for (const expected of Object.values(identities)) assert.equal(await alive(expected.processIdentity), false);
    return;
  }
  assert.equal(result.ready, true, JSON.stringify(result));
  const first = await mcpClient(port, f.workspace.token);
  await first.call('write_file', { path: 'task.sh', expectedVersion: 'new', content: 'printf x >> counter; while [ ! -f release ]; do sleep 0.05; done; printf LAUNCH_DONE\n' });
  const job = (await first.call('run_command', { command: 'bash task.sh', timeoutSeconds: 10 })).structuredContent;
  assert.equal(job.completed, false);
  if (mode === 'staged-expiry') {
    const reply = await message(children.guard, null, 'result', 12000);
    assert.equal(reply.result.verified, true, JSON.stringify(reply)); assert.equal(reply.result.guardExitVerified, false);
    await Promise.all([exits.worker, exits.controller, exits.guard]);
    const receipt = JSON.parse(await fs.readFile(path.join(f.state, 'worker-stopped.json'), 'utf8'));
    assert.equal(receipt.jobsIdle, true); assert.equal(receipt.jobs.find(j => j.jobId === job.jobId).completed, true);
    assert.equal(receipt.deadline, f.context.deadline);
    assert.equal((await bridge.verifyGuardExit()).guardExitVerified, true);
    assert.equal(await fs.readFile(path.join(f.root, 'counter'), 'utf8'), 'x'); return;
  }
  let second;
  if (mode === 'staged-handoff') {
    const backend = await attachPrototypeBackend({ configPath, socketPath, expectedRuntimeInstanceId: f.context.workerRuntimeInstanceId, until: f.context.deadline });
    const issuer = await stagedProtocol.prepare(backend), event = await stagedProtocol.writeEvent('controller-exit');
    await issuer.prepareHandoff(async () => {
      const reply = await message(children.controller, { handoff: true }, 'detached'); await exits.controller; return reply.detached;
    });
    const reply = await message(children.guard, { trigger: event }, 'result');
    assert.equal(reply.result.verified, true, JSON.stringify(reply)); assert.equal(reply.result.status, 'kept');
    await exits.guard; await bridge.verifyGuardExit();
    const next = await controller({ configPath, socketPath }, await new WorkerClient(socketPath, f.workspace.token).call('info'));
    extraControllers.push(next); second = await mcpClient(next.port, f.workspace.token);
  } else second = await mcpClient(port, f.workspace.token);
  assert.equal((await second.call('list_commands')).structuredContent.jobs[0].jobId, job.jobId);
  await second.call('write_file', { path: 'release', expectedVersion: 'new', content: 'go' });
  const done = (await second.call('get_command_output', { jobId: job.jobId, waitMs: 3000 })).structuredContent;
  assert.equal(done.success, true); assert.equal(await fs.readFile(path.join(f.root, 'counter'), 'utf8'), 'x');
  assert.ok(messages.some(m => m.admitted)); assert.equal((await f.status()).phase, 'admitted');
  if (staged && mode !== 'staged-handoff') {
    const proof = await f.registry.read('bootstrap-complete.json'); assert.equal(proof.registered, true);
    const event = await stagedProtocol.writeEvent('stop');
    const reply = await message(children.guard, { trigger: event }, 'result');
    assert.equal(reply.result.verified, true, JSON.stringify({ reply, diagnostics: messages.filter(m => m.eventDiagnostic || m.ownerDiagnostic) })); assert.equal(reply.result.guardExitVerified, false);
    await exits.guard;
    assert.equal((await bridge.verifyGuardExit()).guardExitVerified, true);
    assert.equal((await f.registry.inspect()).entries.every(e => e.state === 'retired'), true);
  }
  if (mode === 'staged-handoff') {
    assert.equal((await extraControllers[0].finish('stop')).verified, true);
    const manager = createInstanceManager({ registry: f.registry, driver: f.driver }), gens = (await f.status()).generations;
    const lease = await manager.acquire(gens, { allowRetired: true }); await manager.stop('worker', lease);
    await manager.finish(lease, { verified: true });
    assert.equal((await f.registry.inspect()).entries.every(e => e.state === 'retired'), true);
  }
});
