'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { inspectWorkerGuard, main, BUDGET, TARGETS } = require('../scripts/worker-guard-check.cjs');
const { PROPERTIES } = require('../scripts/worker-deployment-check.cjs');
const { createFixture } = require('../scripts/worker-check.cjs');
const { attachPrototypeBackend } = require('../src/worker-mcp.cjs');
const { createLifecyclePrototype } = require('../src/worker-lifecycle.cjs');
const { processIdentity, MARKER } = require('../src/worker-prototype.cjs');
const execute = promisify(execFile), script = path.resolve(__dirname, '../scripts/worker-guard-check.cjs');
const bootId = '12345678-1234-1234-1234-123456789abc';
const raw = object => Object.entries(object).map(([key, value]) => key + '=' + value).join('\n');
const pidKey = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
async function fixture(t) {
  const base = await mkTempDir('.lb-guard-check-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'project'), stateDirectory = path.join(base, 'state'), directory = path.join(stateDirectory, 'lifecycle');
  for (const d of [root, stateDirectory, directory]) await fs.mkdir(d, { mode: 0o700 });
  const st = await fs.stat(root), units = {}, processes = {}, calls = [], files = [];
  const bound = (role, pid, invocationId) => ({ unit: TARGETS[role], invocationId,
    processIdentity: { pid, bootId, startTime: '12345' }, controlGroup: '/user.slice/lab/' + role + '.service', managerHierarchy: 'systemd-v1', killMode: 'control-group' });
  const binding = { version: 1, controller: bound('controller', 101, 'a'.repeat(32)), worker: bound('worker', 102, 'b'.repeat(32)),
    workerRuntimeInstanceId: crypto.randomUUID(), workspace: { id: 'guard-fixture', root, dev: String(st.dev), ino: String(st.ino) },
    deadline: new Date(Date.now() + 60000).toISOString() };
  for (const role of ['controller', 'worker']) {
    const b = binding[role]; processes[b.processIdentity.pid] = { ...b.processIdentity, state: 'S' };
    units[TARGETS[role]] = { Id: TARGETS[role], LoadState: 'loaded', ActiveState: 'active', MainPID: String(b.processIdentity.pid),
      InvocationID: b.invocationId, ControlGroup: b.controlGroup, KillMode: 'control-group', Restart: 'no', UnitFileState: 'static',
      BindsTo: '', PartOf: '', Requires: '', NoNewPrivileges: 'yes', TimeoutStopUSec: '15s', RuntimeMaxUSec: '30min' };
  }
  const write = (name, value) => fs.writeFile(path.join(directory, name), JSON.stringify(value), { mode: 0o600 });
  await write('binding.json', binding);
  const options = { stateDirectory, command: async (exe, args, limits) => {
    calls.push([exe, ...args]); assert.equal(exe, '/usr/bin/systemctl'); assert.deepEqual(args.slice(0, 2), ['--user', 'show']);
    assert.ok(Object.values(TARGETS).includes(args[2])); assert.deepEqual(args.slice(3), PROPERTIES.flatMap(p => ['-p', p]));
    assert.equal(limits.timeout, 1500); assert.equal(limits.maxBuffer, 65536); return { stdout: raw(units[args[2]]) };
  }, readText: async file => {
    files.push(file);
    if (file === '/proc/sys/kernel/random/boot_id') return bootId;
    if (file === '/proc/self/cgroup') return '0::/unified\n1:name=systemd:/user.slice/lab/guard.service\n2:memory:/';
    const m = /^\/proc\/(101|102)\/(stat|status|cgroup)$/.exec(file); assert.ok(m, 'unexpected read');
    if (m[2] === 'status') return 'Uid:\t' + Array(4).fill(process.getuid()).join('\t') + '\n';
    const role = m[1] === '101' ? 'controller' : 'worker';
    if (m[2] === 'cgroup') return '0::/unified\n1:name=systemd:' + units[TARGETS[role]].ControlGroup + '\n2:memory:/';
    const fields = Array(20).fill('0'); fields[0] = 'S'; fields[19] = '12345'; return m[1] + ' (guard-fixture) ' + fields.join(' ');
  }, readIdentity: async pid => {
    if (!processes[pid]) throw Object.assign(new Error('gone'), { code: 'ENOENT' }); return processes[pid];
  } };
  const inactive = role => { const u = units[TARGETS[role]]; u.ActiveState = 'inactive'; u.MainPID = '0'; u.ControlGroup = ''; delete processes[binding[role].processIdentity.pid]; };
  return { base, root, directory, stateDirectory, binding, units, processes, calls, files, options, write, inactive };
}

test('guard review: stable lab identities yield only a non-executable stop plan, never group-empty or deployment approval', async t => {
  const f = await fixture(t), before = await fs.readdir(f.directory);
  const r = await inspectWorkerGuard(f.options);
  assert.equal(r.inspectionComplete, true); assert.equal(r.evidenceKind, 'injected-readers');
  assert.equal(r.plan.decision, 'STOP_REQUIRED'); assert.equal(r.plan.executable, false); assert.equal(r.deploymentReady, false);
  assert.equal(r.plan.atomicCompareAndStopAvailable, false); assert.equal(r.plan.groupsVerifiedEmpty, false);
  assert.equal(r.manager.worker.bindingRelation, 'matched-running-snapshot'); assert.equal(r.manager.worker.groupEmpty, null);
  assert.equal(r.serviceActionsPerformed, false); assert.equal(r.rpcCallsPerformed, false); assert.equal(r.permitConsumed, false);
  assert.equal(r.plan.budget.fitsCandidate, true); assert.ok(r.plan.budget.requiredWorkMs > 15000);
  assert.deepEqual(await fs.readdir(f.directory), before); assert.equal(f.calls.length, 4);
});

test('guard review: a valid unconsumed permit remains a candidate requiring current authorization, and is never consumed', async t => {
  const f = await fixture(t); f.inactive('controller');
  const now = Date.now(); f.options.now = () => now; f.options.boot = () => 100000;
  const permit = { binding: f.binding, nonce: crypto.randomUUID(), issuedAt: now, expiresAt: now + 30000, bootMs: 100000 };
  await f.write('permit.json', permit);
  let r = await inspectWorkerGuard(f.options);
  assert.equal(r.plan.decision, 'LIVE_AUTHORIZATION_REQUIRED'); assert.equal(r.plan.currentAuthorizationChecked, false);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(f.directory, 'permit.json'), 'utf8')), permit);
  await assert.rejects(fs.stat(path.join(f.directory, 'consumed.json')), { code: 'ENOENT' });
  await f.write('stop.json', { binding: f.binding, reason: 'panic' }); r = await inspectWorkerGuard(f.options);
  assert.equal(r.plan.decision, 'STOP_REQUIRED'); assert.equal(r.plan.reason, 'STOP_RECORD_PRESENT');
});

test('guard review: consumed, stale, backward-time, expired and wrong-binding permits never suggest maintenance', async t => {
  const f = await fixture(t); f.inactive('controller'); const now = Date.now();
  f.options.now = () => now; f.options.boot = () => 100000;
  const initial = { binding: f.binding, nonce: crypto.randomUUID(), issuedAt: now, expiresAt: now + 30000, bootMs: 100000 };
  for (const change of [{ expiresAt: now }, { issuedAt: now + 1 }, { issuedAt: now - 1, expiresAt: now + 30000 },
    { bootMs: 100001 }, { bootMs: 60000 }, { nonce: 'invalid' }, { binding: { ...f.binding, workerRuntimeInstanceId: crypto.randomUUID() } }]) {
    await f.write('permit.json', { ...initial, ...change }); assert.equal((await inspectWorkerGuard(f.options)).plan.decision, 'STOP_REQUIRED');
  }
  await f.write('permit.json', initial); await f.write('consumed.json', { eventId: crypto.randomUUID() });
  assert.equal((await inspectWorkerGuard(f.options)).plan.decision, 'STOP_REQUIRED');
});

test('guard review: an old receipt proves original process termination but cannot prove manager groups empty', async t => {
  const f = await fixture(t); f.inactive('controller'); f.inactive('worker');
  const receipt = { prototype: MARKER, runtimeInstanceId: f.binding.workerRuntimeInstanceId, workspaceId: f.binding.workspace.id,
    processIdentity: { ...f.binding.worker.processIdentity, state: 'R' }, deadline: f.binding.deadline, reason: 'panic', jobsIdle: true,
    jobs: [{ jobId: crypto.randomUUID(), completed: true, status: 'killed' }] };
  const file = path.join(f.stateDirectory, 'worker-stopped.json'); await fs.writeFile(file, JSON.stringify(receipt), { mode: 0o600 });
  const r = await inspectWorkerGuard(f.options);
  assert.equal(r.receipt.verified, true); assert.equal(r.receipt.provesGroupEmpty, false);
  assert.equal(r.plan.decision, 'VERIFY_MANAGER_CLEANUP'); assert.equal(r.plan.groupsVerifiedEmpty, false);
  for (const changed of [{ runtimeInstanceId: crypto.randomUUID() }, { workspaceId: 'other' }, { deadline: new Date().toISOString() },
    { processIdentity: { ...receipt.processIdentity, startTime: '0' } }, { jobsIdle: false }, { jobs: [null] },
    { jobs: [{ jobId: crypto.randomUUID(), completed: false, status: 'running' }] }]) {
    await fs.writeFile(file, JSON.stringify({ ...receipt, ...changed }), { mode: 0o600 });
    assert.equal((await inspectWorkerGuard(f.options)).receipt.verified, false);
  }
});

test('guard review: a receipt while the original worker is still alive cannot certify shutdown', async t => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.stateDirectory, 'worker-stopped.json'), JSON.stringify({ prototype: MARKER,
    runtimeInstanceId: f.binding.workerRuntimeInstanceId, workspaceId: f.binding.workspace.id, processIdentity: f.binding.worker.processIdentity,
    deadline: f.binding.deadline, reason: 'panic', jobsIdle: true, jobs: [] }), { mode: 0o600 });
  const r = await inspectWorkerGuard(f.options); assert.equal(r.receipt.verified, false);
  assert.equal(r.receipt.code, 'ORIGINAL_PROCESS_EXIT_UNVERIFIED');
});

test('guard review: own controller/worker/ancestor group or a different hierarchy refuses a self-stop/wait plan', async t => {
  const f = await fixture(t), original = f.options.readText;
  for (const group of [f.binding.controller.controlGroup, f.binding.worker.controlGroup + '/child', '/user.slice/lab', '/']) {
    f.options.readText = file => file === '/proc/self/cgroup' ? Promise.resolve('1:name=systemd:' + group) : original(file);
    const r = await inspectWorkerGuard(f.options); assert.equal(r.plan.decision, 'REVIEW_REQUIRED');
    assert.equal(r.plan.reason, 'SELF_STOP_OR_SELF_GROUP_WAIT_REFUSED');
  }
  f.options.readText = file => file === '/proc/self/cgroup' ? Promise.resolve('0::/guard') : original(file);
  assert.equal((await inspectWorkerGuard(f.options)).plan.placement, 'hierarchy-unverified');
});

test('guard review: changed invocation, missing unit and PID reuse remain distinct from a matched retired generation', async t => {
  const f = await fixture(t), u = f.units[TARGETS.worker];
  u.InvocationID = 'f'.repeat(32); let r = await inspectWorkerGuard(f.options);
  assert.equal(r.manager.worker.bindingRelation, 'generation-changed'); assert.equal(r.plan.decision, 'REVIEW_REQUIRED');
  u.LoadState = 'not-found'; u.ActiveState = 'inactive'; u.MainPID = '0';
  r = await inspectWorkerGuard(f.options); assert.equal(r.manager.worker.bindingRelation, 'unit-absent');
  u.LoadState = 'loaded'; u.InvocationID = f.binding.worker.invocationId;
  f.processes[102] = { ...f.binding.worker.processIdentity, startTime: '99999', state: 'S' };
  r = await inspectWorkerGuard(f.options); assert.equal(r.processes.worker, 'replaced'); assert.equal(r.plan.executable, false);
});

test('guard review: replaced workspace, old boot and invalid bindings never select a substitute target', async t => {
  const f = await fixture(t);
  await fs.rename(f.root, f.root + '-original'); await fs.mkdir(f.root, { mode: 0o700 });
  let r = await inspectWorkerGuard(f.options); assert.equal(r.workspaceIdentityVerified, false); assert.equal(r.plan.decision, 'REVIEW_REQUIRED');
  const read = f.options.readText; f.options.readText = file => file === '/proc/sys/kernel/random/boot_id' ? Promise.resolve(crypto.randomUUID()) : read(file);
  r = await inspectWorkerGuard(f.options); assert.equal(r.inspectionComplete, false); assert.equal(r.code, 'WORKER_GUARD_BOOT_MISMATCH');
  for (const changed of [{ controller: f.binding.worker }, { workspace: { ...f.binding.workspace, ino: 'not-an-inode' } },
    { worker: { ...f.binding.worker, controlGroup: f.binding.controller.controlGroup + '/nested' } }]) {
    await f.write('binding.json', { ...f.binding, ...changed });
    assert.equal((await inspectWorkerGuard(f.options)).code, 'WORKER_GUARD_BINDING_INVALID');
  }
});

test('guard review: state mutation during manager observation invalidates the whole snapshot', async t => {
  const f = await fixture(t), command = f.options.command; let changed = false;
  f.options.command = async (...args) => {
    if (!changed) { changed = true; await f.write('stop.json', { binding: f.binding, reason: 'panic' }); }
    return command(...args);
  };
  const r = await inspectWorkerGuard(f.options); assert.equal(r.inspectionComplete, false); assert.equal(r.code, 'WORKER_GUARD_STATE_CHANGED');
});

test('guard review: private state permissions, symbolic links, oversize and malformed records are refused without leaking input', async t => {
  const f = await fixture(t), file = path.join(f.directory, 'binding.json');
  await fs.chmod(file, 0o644); let r = await inspectWorkerGuard(f.options);
  assert.equal(r.code, 'WORKER_LIFECYCLE_PRIVATE_STATE_INVALID'); await fs.chmod(file, 0o600);
  await fs.rename(file, file + '.old'); await fs.symlink(file + '.old', file);
  r = await inspectWorkerGuard(f.options); assert.equal(r.inspectionComplete, false); await fs.unlink(file); await fs.rename(file + '.old', file);
  for (const text of ['{PRIVATE_MARKER', 'x'.repeat(16385)]) {
    await fs.writeFile(file, text, { mode: 0o600 }); r = await inspectWorkerGuard(f.options);
    assert.equal(r.inspectionComplete, false); assert.ok(!JSON.stringify(r).includes('PRIVATE_MARKER'));
  }
  assert.equal(f.calls.length, 0);
});

test('guard review: manager errors cannot leak stderr and never become an execution approval', async t => {
  const f = await fixture(t); f.options.command = async () => { throw new Error('PRIVATE_MANAGER_RESPONSE'); };
  const r = await inspectWorkerGuard(f.options); assert.equal(r.inspectionComplete, false);
  assert.ok(!JSON.stringify(r).includes('PRIVATE_MANAGER_RESPONSE')); assert.equal(r.serviceActionsPerformed, false);
});

test('guard review: unreadable process identity yields an incomplete snapshot without querying the manager', async t => {
  const f = await fixture(t);
  f.options.readIdentity = async () => { throw Object.assign(new Error('PRIVATE_PROC_ERROR'), { code: 'EACCES' }); };
  const r = await inspectWorkerGuard(f.options);
  assert.equal(r.inspectionComplete, false); assert.equal(r.code, 'WORKER_GUARD_PROCESS_UNVERIFIED');
  assert.equal(f.calls.length, 0); assert.ok(!JSON.stringify(r).includes('PRIVATE_PROC_ERROR'));
});

test('guard review: process identity changing during inspection invalidates the complete snapshot', async t => {
  const f = await fixture(t), read = f.options.readIdentity, counts = {};
  f.options.readIdentity = async pid => {
    const value = await read(pid); counts[pid] = (counts[pid] || 0) + 1;
    return counts[pid] > 1 ? { ...value, startTime: '99999' } : value;
  };
  const r = await inspectWorkerGuard(f.options);
  assert.equal(r.inspectionComplete, false); assert.equal(r.code, 'WORKER_GUARD_SNAPSHOT_CHANGED');
  assert.equal(r.serviceActionsPerformed, false);
});

test('guard review: controller coupling, automatic restart and weaker stop policies block a plan', async t => {
  const f = await fixture(t), u = f.units[TARGETS.worker];
  for (const [key, value] of [['PartOf', TARGETS.controller], ['BindsTo', TARGETS.controller], ['Requires', TARGETS.controller],
    ['Restart', 'always'], ['KillMode', 'process'], ['NoNewPrivileges', 'no']]) {
    const previous = u[key]; u[key] = value;
    const r = await inspectWorkerGuard(f.options);
    assert.equal(r.manager.worker.stopPolicyVerified, false); assert.equal(r.plan.reason, 'LAB_STOP_POLICY_UNVERIFIED');
    assert.equal(r.plan.executable, false); u[key] = previous;
  }
});

test('guard CLI: help/invalid options are inert and lb routes only to the readonly checker', async () => {
  const out = [], errors = []; let calls = 0;
  const hooks = { print: x => out.push(x), error: x => errors.push(x), inspect: async () => { calls++; return { inspectionComplete: true, deploymentReady: false }; } };
  assert.equal(await main(['--help'], hooks), 0);
  for (const args of [['--stop'], ['--state-dir', 'https://PRIVATE_INPUT'], ['--state-dir', '/tmp/PRIVATE_INPUT', '--execute']])
    assert.equal(await main(args, hooks), 2);
  assert.equal(calls, 0); assert.ok(!errors.join('').includes('PRIVATE_INPUT'));
  assert.equal(await main(['--state-dir', '/tmp/guard-private'], hooks), 0); assert.equal(calls, 1);
  const { stdout } = await execute('bash', ['scripts/lb', 'worker-guard-plan', '--help'], { timeout: 5000 });
  assert.match(stdout, /Read-only/); assert.match(stdout, /No config\/token reads/);
  assert.ok(BUDGET.candidateGuardRuntimeMaxMs > 15000);
});

for (const stopped of [false, true]) test('guard fresh process: ' + (stopped ? 'an exited worker receipt without config/socket/backend' : 'live worker inspection without RPC or state writes'), async t => {
  const env = await createFixture({ deadlineMs: 45000 }); t.after(env.close);
  const info = await env.client.call('info');
  const backend = await attachPrototypeBackend({ configPath: env.configPath, socketPath: env.socketPath,
    expectedRuntimeInstanceId: info.runtimeInstanceId, until: info.deadline });
  const unit = (role, proc) => ({ unit: TARGETS[role], invocationId: (role === 'controller' ? 'a' : 'b').repeat(32),
    processIdentity: pidKey(proc), controlGroup: '/fixture/' + role, managerHierarchy: 'systemd-v1', killMode: 'control-group' });
  await createLifecyclePrototype({ backend, manager: { snapshot: async () => ({ controller: unit('controller', await processIdentity()),
    worker: unit('worker', info.processIdentity) }), stopController: async () => { throw new Error('MUST_NOT_ACT'); },
  stopWorker: async () => { throw new Error('MUST_NOT_ACT'); } } });
  if (stopped) {
    await env.client.call('run', { command: 'printf ONCE', waitMs: 2000 });
    await env.client.call('stop'); assert.equal((await env.exited).code, 0);
    await fs.unlink(env.configPath); await fs.unlink(env.socketPath).catch(e => { if (e.code !== 'ENOENT') throw e; });
  }
  const audit = await fs.readFile(path.join(env.state, 'worker-audit.jsonl'), 'utf8');
  const before = await fs.readdir(path.join(env.state, 'lifecycle'));
  const { stdout } = await execute(process.execPath, [script, '--state-dir', env.state], { timeout: 10000, maxBuffer: 65536 });
  const r = JSON.parse(stdout);
  assert.equal(r.inspectionComplete, true); assert.equal(r.evidenceKind, 'local-readonly'); assert.equal(r.receipt.verified, stopped);
  assert.equal(r.rpcCallsPerformed, false); assert.equal(r.serviceActionsPerformed, false); assert.equal(r.plan.executable, false);
  assert.equal(r.deploymentReady, false); assert.ok(!stdout.includes(env.workspace.token)); assert.ok(!stdout.includes('ONCE'));
  assert.equal(await fs.readFile(path.join(env.state, 'worker-audit.jsonl'), 'utf8'), audit);
  assert.deepEqual(await fs.readdir(path.join(env.state, 'lifecycle')), before);
});
