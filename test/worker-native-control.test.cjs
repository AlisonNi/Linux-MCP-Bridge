'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { fixture } = require('./fixtures/worker-readiness-fixture.cjs');
const { createNativeControlSubmitter, startNativeControl } = require('../src/worker-native-control.cjs');
const { stagedUnitProperties } = require('../src/worker-systemd-policy.cjs');
const ENTRY = path.resolve(__dirname, '../src/worker-native-control.cjs');
async function prepare(t, role) {
  const f = await fixture(t), entry = await f.registry.allocate(role), status = await f.registry.read('launch-status.json');
  status.generations[role] = entry.generationId;
  await fs.writeFile(path.join(f.directory, 'launch-status.json'), JSON.stringify(status), { mode: 0o600 });
  const plan = { role, admissionClosed: true, context: f.registry.context, generationId: entry.generationId,
    launchId: status.launchId, unit: entry.unit, properties: stagedUnitProperties({ role, remainingMs: 45000 }) };
  return Object.assign(f, { plan, controlEntry: entry });
}
function request(f, role, { token = f.workspace.token, method = 'GET', route = '/info' } = {}) {
  return new Promise((resolve, reject) => {
    const q = http.request({ socketPath: path.join(f.directory, role + '-control.sock'), path: route, method,
      headers: token ? { authorization: 'Bearer ' + token } : {}, timeout: 1000 }, res => {
      let body = ''; res.on('data', b => { body += b; }); res.on('end', () => resolve({ status: res.statusCode, body }));
    }); q.on('error', reject); q.on('timeout', () => q.destroy(new Error('TIMEOUT'))); q.end();
  });
}
async function launch(t, f, role) {
  let child, exited, ready;
  t.after(async () => { if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGTERM'); if (exited) await exited; });
  const result = await createNativeControlSubmitter({ registry: f.registry, role, command: async (exe, args) => {
    assert.equal(exe, '/usr/bin/systemd-run');
    child = spawn(process.execPath, args.slice(args.indexOf('--') + 2), { stdio: ['ignore', 'pipe', 'pipe'] });
    exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal }))); child.stderr.resume();
    ready = new Promise((resolve, reject) => {
      let body = ''; const timer = setTimeout(() => reject(new Error('ENTRY_TIMEOUT')), 3500);
      child.stdout.on('data', b => { body += b; if (body.includes('\n')) { clearTimeout(timer); resolve(); } });
      child.once('exit', () => { clearTimeout(timer); reject(new Error('ENTRY_EXIT')); });
    });
    return { stdout: '', stderr: '' };
  } }).submit(f.plan);
  assert.equal(result.status, 'queued'); await ready;
  return { child, exited };
}
for (const role of ['controller', 'guard']) {
  test(`native control ${role}: fixed argv, private evidence and no deployment/readiness claims`, async t => {
    const f = await prepare(t, role), calls = [];
    const result = await createNativeControlSubmitter({ registry: f.registry, role, command: async (...args) => { calls.push(args); return { stdout: '', stderr: '' }; } }).submit(f.plan);
    assert.equal(result.status, 'queued'); assert.equal(result.deploymentReady, false); assert.equal(result.readinessVerified, false);
    const [exe, args, options] = calls[0]; assert.equal(exe, '/usr/bin/systemd-run');
    assert.deepEqual(args.slice(-5), ['--', process.execPath, ENTRY, role, f.directory]);
    assert.ok(args.includes('--property=Type=' + (role === 'guard' ? 'notify' : 'exec')));
    assert.ok(args.includes('--property=NotifyAccess=' + (role === 'guard' ? 'main' : 'none')));
    const spec = await f.registry.read('native-' + role + '-request.json');
    assert.equal(args.filter(a => a === '--collect').length, 1);
    assert.deepEqual(args, [
      '--user', '--collect', '--no-ask-password', '--no-block', '--unit=' + spec.unit,
      '--property=Type=' + (role === 'guard' ? 'notify' : 'exec'),
      '--property=NotifyAccess=' + (role === 'guard' ? 'main' : 'none'),
      '--property=KillMode=control-group', '--property=SendSIGKILL=yes', '--property=Restart=no',
      '--property=UMask=0077', '--property=NoNewPrivileges=yes',
      '--property=TimeoutStartSec=' + spec.startupUs + 'us',
      '--property=TimeoutStopSec=' + (role === 'guard' ? '5s' : '15s'),
      '--property=RuntimeMaxSec=' + spec.runtimeUs + 'us',
      '--property=WorkingDirectory=' + f.directory, '--property=Environment=PATH=/usr/bin:/bin',
      '--property=UnsetEnvironment=NODE_OPTIONS NODE_PATH LD_PRELOAD LD_LIBRARY_PATH BASH_ENV ENV',
      '--', process.execPath, ENTRY, role, f.directory
    ]);
    assert.ok(!JSON.stringify(calls).includes(f.workspace.token)); assert.equal(options.timeout, 1000);
    assert.ok(spec.startupUs <= (Date.parse(f.context.deadline) - spec.dispatch.wallMs - 1505) * 1000);
    if (role === 'guard') assert.equal(spec.runtimeUs, 60000000);
    for (const kind of ['request', 'outcome']) assert.equal((await fs.stat(path.join(f.directory, 'native-' + role + '-' + kind + '.json'))).mode & 0o777, 0o600);
    assert.equal((await f.registry.inspect()).entries.find(e => e.role === role).state, 'reserved');
  });
  test(`native control ${role}: actual isolated entry only exposes authenticated unadmitted info`, async t => {
    const f = await prepare(t, role), { child } = await launch(t, f, role);
    const response = await request(f, role); assert.equal(response.status, 200);
    const info = JSON.parse(response.body);
    assert.equal(info.role, role); assert.equal(info.processIdentity.pid, child.pid);
    assert.equal(info.generationId, f.controlEntry.generationId); assert.equal(info.workerRuntimeInstanceId, f.context.workerRuntimeInstanceId);
    assert.equal(info.admissionClosed, true); assert.equal(info.readyNotificationSent, false); assert.equal(info.deploymentReady, false);
    assert.ok(!response.body.includes(f.workspace.token));
    assert.equal((await fs.stat(path.join(f.directory, role + '-control.sock'))).mode & 0o777, 0o600);
    for (const options of [{ token: null }, { token: 'f'.repeat(64) }, { method: 'POST' }, { route: '/admit' }, { route: '/stop' }])
      assert.equal((await request(f, role, options)).status, 404);
    const repeated = spawn(process.execPath, [ENTRY, role, f.directory], { stdio: 'ignore' });
    const code = await new Promise(resolve => repeated.once('exit', resolve)); assert.equal(code, 1);
    assert.equal((await request(f, role)).status, 200);
  });
}
test('native control: no default command; arbitrary roles, plans and executable properties fail before dispatch', async t => {
  const f = await prepare(t, 'controller'); let calls = 0;
  assert.throws(() => createNativeControlSubmitter({ registry: f.registry, role: 'controller' }), /OPTIONS_INVALID/);
  assert.throws(() => createNativeControlSubmitter({ registry: f.registry, role: 'worker', command() {} }), /OPTIONS_INVALID/);
  for (const plan of [{ ...f.plan, role: 'guard' }, { ...f.plan, admissionClosed: false }, { ...f.plan, unit: 'localbridge.service' },
    { ...f.plan, command: '/bin/bash' }, { ...f.plan, properties: { ...f.plan.properties, ExecStart: '/bin/bash' } }])
    await assert.rejects(createNativeControlSubmitter({ registry: f.registry, role: 'controller', command: async () => { calls++; } }).submit(plan), /PLAN_INVALID/);
  assert.equal(calls, 0);
  await assert.rejects(startNativeControl('controller', f.directory), /ENTRY_INVALID/);
});
test('native control: concurrent submission is once-only and unknown acknowledgement never retries', async t => {
  const f = await prepare(t, 'guard'); let calls = 0; const dispatched = [];
  const make = () => createNativeControlSubmitter({ registry: f.registry, role: 'guard', command: async (exe, args) => {
    calls++; dispatched.push(args); throw new Error(f.workspace.token);
  } });
  const results = await Promise.allSettled([make().submit(f.plan), make().submit(f.plan)]);
  assert.equal(calls, 1); assert.equal(dispatched.length, 1);
  assert.equal(dispatched[0].filter(a => a === '--collect').length, 1);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  const result = results.find(r => r.status === 'fulfilled').value;
  assert.equal(result.status, 'unverified'); assert.equal(result.actionMayHaveCompleted, true); assert.ok(!JSON.stringify(result).includes(f.workspace.token));
  await assert.rejects(make().submit(f.plan)); assert.equal(calls, 1);
});
test('native control: revocation refuses submission and closes an already staged private endpoint', async t => {
  const f = await prepare(t, 'controller'), { exited } = await launch(t, f, 'controller');
  const config = await f.registry.read('prototype.json'); config.workspaces[0].commands = false;
  await fs.writeFile(path.join(f.directory, 'prototype.json'), JSON.stringify(config), { mode: 0o600 });
  assert.equal((await request(f, 'controller')).status, 404);
  await Promise.race([exited, new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('ENTRY_NOT_CLOSED')), 2000); timer.unref(); })]);
  await assert.rejects(fs.lstat(path.join(f.directory, 'controller-control.sock')), { code: 'ENOENT' });
  await assert.rejects(createNativeControlSubmitter({ registry: f.registry, role: 'controller', command() { throw new Error('MUST_NOT_RUN'); } }).submit(f.plan), /AUTHORIZATION_CHANGED/);
});
test('native control: late ACK stays unverified and cannot enter or recreate an endpoint', async t => {
  const f = await prepare(t, 'guard'); const dispatched = [];
  const submitter = createNativeControlSubmitter({ registry: f.registry, role: 'guard', command: (exe, args) => {
    dispatched.push(args);
    return new Promise(resolve => setTimeout(() => resolve({ stdout: '', stderr: '' }), 1100));
  } });
  const result = await submitter.submit(f.plan);
  assert.equal(result.status, 'unverified'); assert.equal(result.readinessVerified, false);
  assert.equal(dispatched.length, 1); assert.equal(dispatched[0].filter(a => a === '--collect').length, 1);
  const child = spawn(process.execPath, [ENTRY, 'guard', f.directory], { stdio: 'ignore' });
  assert.equal(await new Promise(resolve => child.once('exit', resolve)), 1);
  await assert.rejects(fs.lstat(path.join(f.directory, 'guard-control.sock')), { code: 'ENOENT' });
  await assert.rejects(submitter.submit(f.plan), /ALREADY_USED/);
});
test('native control: aborted input, unknown lease and changed root refuse before dispatch', async t => {
  const f = await prepare(t, 'controller'); let calls = 0;
  const make = () => createNativeControlSubmitter({ registry: f.registry, role: 'controller', command: async () => { calls++; } });
  await assert.rejects(make().submit(f.plan, { signal: AbortSignal.abort() }), /ABORTED/);
  await fs.writeFile(path.join(f.directory, 'lease.json'), '{}', { mode: 0o600 });
  await assert.rejects(make().submit(f.plan)); await fs.unlink(path.join(f.directory, 'lease.json'));
  await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 });
  await assert.rejects(make().submit(f.plan), /ROOT_CHANGED/);
  assert.equal(calls, 0); assert.equal(await f.registry.read('native-controller-request.json'), null);
});
test('native control: original clock anchor cannot be replaced with a fresh start budget', async t => {
  const f = await prepare(t, 'guard'); let calls = 0;
  const owner = await f.registry.read('launch-owner.json');
  const clock = () => ({ wallMs: Date.parse(f.context.deadline) - 1000,
    monotonicUs: (BigInt(owner.clockAnchor.monotonicUs) + 44000000n).toString() });
  await assert.rejects(createNativeControlSubmitter({ registry: f.registry, role: 'guard', clock, command: async () => { calls++; } }).submit(f.plan), /START_BUDGET_EXHAUSTED/);
  assert.equal(calls, 0);
});
test('native control: staged controller exits within its shorter dispatch grant without manager actions', async t => {
  const f = await prepare(t, 'controller');
  f.plan.properties = { ...f.plan.properties, RuntimeMaxUSec: 100000 };
  const { exited } = await launch(t, f, 'controller');
  assert.equal((await request(f, 'controller')).status, 200);
  const result = await Promise.race([exited, new Promise((_, reject) => {
    const timer = setTimeout(() => reject(new Error('SHORT_GRANT_NOT_CLOSED')), 2500); timer.unref();
  })]);
  assert.equal(result.code, 0);
  await assert.rejects(fs.lstat(path.join(f.directory, 'controller-control.sock')), { code: 'ENOENT' });
});
