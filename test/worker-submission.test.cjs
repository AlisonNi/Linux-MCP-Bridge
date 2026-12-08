'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { createActivationAnchor, sampleClock } = require('../src/worker-activation.cjs');
const { stagedUnitProperties } = require('../src/worker-systemd-policy.cjs');
const { authorizationFingerprint } = require('../src/worker-guard.cjs');
const { processIdentity, WorkerClient, MARKER } = require('../src/worker-prototype.cjs');
const { createNativeWorkerSubmitter, claimNativeWorker, openNativeWorkerState } = require('../src/worker-submission.cjs');
const ENTRY = path.resolve(__dirname, '../src/worker-native-worker.cjs');
const ack = () => ({ stdout: '', stderr: '' });
async function fixture(t, milliseconds = 45000) {
  const base = await mkTempDir('.lb-native-submit-check-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'project'), directory = path.join(base, 'state');
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(directory, { mode: 0o700 });
  const st = await fs.stat(root), self = await processIdentity(), now = sampleClock();
  const deadline = new Date(now.wallMs + milliseconds).toISOString();
  const workspace = { id: 'native-worker-test', name: 'local fixture', root, token: crypto.randomBytes(32).toString('hex'),
    enabled: true, write: true, commands: true, shell: false, desktop: false };
  const context = { bootId: self.bootId, workerRuntimeInstanceId: crypto.randomUUID(),
    workspace: { id: workspace.id, root, dev: String(st.dev), ino: String(st.ino) }, deadline,
    authorizationHash: authorizationFingerprint(workspace, Date.parse(deadline)) };
  const registry = await openInstanceRegistry({ directory, context }), entry = await registry.allocate('worker'), launchId = crypto.randomUUID();
  const owner = { version: 2, mode: 'staged-guard', launchId, context: registry.context,
    owner: { pid: self.pid, bootId: self.bootId, startTime: self.startTime }, clockAnchor: createActivationAnchor(context, now) };
  await fs.writeFile(path.join(directory, 'launch-owner.json'), JSON.stringify(owner), { mode: 0o600 });
  await fs.writeFile(path.join(directory, 'launch-status.json'), JSON.stringify({ version: 2, mode: 'staged-guard', launchId,
    phase: 'starting', generations: { worker: entry.generationId } }), { mode: 0o600 });
  const configPath = path.join(directory, 'prototype.json');
  const save = changes => fs.writeFile(configPath, JSON.stringify({ version: 2, prototype: { mode: MARKER, deadline },
    workspaces: [{ ...workspace, ...changes }] }), { mode: 0o600 }); await save({});
  const plan = { role: 'worker', admissionClosed: true, context: registry.context, launchId, generationId: entry.generationId,
    unit: entry.unit, properties: stagedUnitProperties({ role: 'worker', remainingMs: milliseconds }) };
  return { base, root, directory, registry, context, plan, owner, workspace, save, now };
}
async function child(t, args) {
  const processChild = spawn(process.execPath, [ENTRY, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  const ended = new Promise(resolve => processChild.once('exit', (code, signal) => resolve({ code, signal })));
  let stdout = '', stderr = ''; processChild.stdout.on('data', b => { stdout += b; }); processChild.stderr.on('data', b => { stderr += b; });
  t.after(async () => { if (processChild.exitCode === null && processChild.signalCode === null) processChild.kill('SIGKILL'); await ended; });
  return { processChild, ended, output: () => ({ stdout, stderr }) };
}
test('native submission: fixed v245 argv reserves activation time, preserves shorter caller budget and never reports identity verified', async t => {
  const f = await fixture(t), calls = [];
  const submitter = createNativeWorkerSubmitter({ registry: f.registry, command: async (...args) => { calls.push(args); return ack(); } });
  const result = await submitter.submit({ ...f.plan, properties: { ...f.plan.properties, RuntimeMaxUSec: 1000000 } });
  assert.equal(result.status, 'queued'); assert.equal(result.identityVerified, false); assert.equal(result.readinessVerified, false);
  const [exe, args, options] = calls[0]; assert.equal(exe, '/usr/bin/systemd-run');
  assert.deepEqual(args.slice(-4), ['--', process.execPath, ENTRY, f.directory]);
  assert.ok(args.includes('--user') && args.includes('--no-block') && args.includes('--unit=' + f.plan.unit));
  assert.ok(args.includes('--property=Type=exec')); assert.ok(args.includes('--property=RuntimeMaxSec=1000000us'));
  assert.ok(!args.some(a => a.startsWith('--property=RuntimeMaxUSec=')));
  assert.equal(args.filter(a => a === '--collect').length, 1);
  assert.deepEqual(args, [
    '--user', '--collect', '--no-ask-password', '--no-block', '--unit=' + f.plan.unit,
    '--property=Type=exec', '--property=KillMode=control-group', '--property=SendSIGKILL=yes',
    '--property=Restart=no', '--property=UMask=0077', '--property=NoNewPrivileges=yes',
    '--property=TimeoutStartSec=8000000us', '--property=TimeoutStopSec=15s',
    '--property=RuntimeMaxSec=1000000us', '--property=WorkingDirectory=' + f.directory,
    '--property=Environment=PATH=/usr/bin:/bin',
    '--property=UnsetEnvironment=NODE_OPTIONS NODE_PATH LD_PRELOAD LD_LIBRARY_PATH BASH_ENV ENV',
    '--', process.execPath, ENTRY, f.directory
  ]);
  assert.ok(!JSON.stringify(calls).includes(f.workspace.token)); assert.ok(options.timeout > 0 && options.timeout <= 2000);
  assert.equal(options.env.XDG_RUNTIME_DIR, '/run/user/' + process.getuid()); assert.equal(options.env.NODE_OPTIONS, undefined);
  for (const file of ['native-worker-request.json', 'native-worker-outcome.json'])
    assert.equal((await fs.stat(path.join(f.directory, file))).mode & 0o777, 0o600);
  await assert.rejects(submitter.submit(f.plan), /ALREADY_USED/);
  await assert.rejects(createNativeWorkerSubmitter({ registry: f.registry, command: async () => { throw new Error('must not dispatch'); } }).submit(f.plan));
});
test('native submission: no native default, arbitrary generation/program/properties and foreign roles are inert', async t => {
  const f = await fixture(t); assert.throws(() => createNativeWorkerSubmitter({ registry: f.registry }), /INJECTED_COMMAND_REQUIRED/);
  let calls = 0;
  for (const plan of [{ ...f.plan, role: 'guard' }, { ...f.plan, role: 'controller' }, { ...f.plan, unit: 'localbridge.service' },
    { ...f.plan, command: 'bash' }, { ...f.plan, admissionClosed: false }, { ...f.plan, properties: { ...f.plan.properties, ExecStart: '/bin/bash' } }]) {
    await assert.rejects(createNativeWorkerSubmitter({ registry: f.registry, command: async () => { calls++; return ack(); } }).submit(plan), /PLAN_INVALID/);
  }
  assert.equal(calls, 0); assert.equal(await f.registry.read('native-worker-request.json'), null);
});
test('native submission: concurrent submitters create one durable request and dispatch once', async t => {
  const f = await fixture(t); let calls = 0;
  const make = () => createNativeWorkerSubmitter({ registry: f.registry, command: async () => { calls++; return ack(); } });
  const results = await Promise.allSettled([make().submit(f.plan), make().submit(f.plan)]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1); assert.equal(calls, 1);
});
test('native submission: too little time, revoked config and changed workspace refuse before claiming or invoking', async t => {
  const f = await fixture(t); let calls = 0; const command = async () => { calls++; return ack(); };
  const clock = () => ({ wallMs: Date.parse(f.context.deadline) - 1000,
    monotonicUs: (BigInt(f.owner.clockAnchor.monotonicUs) + 44000000n).toString() });
  await assert.rejects(createNativeWorkerSubmitter({ registry: f.registry, command, clock }).submit(f.plan), /START_BUDGET_EXHAUSTED/);
  await f.save({ commands: false });
  await assert.rejects(createNativeWorkerSubmitter({ registry: f.registry, command }).submit(f.plan), /AUTHORIZATION_CHANGED/);
  await f.save({}); await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 });
  await assert.rejects(createNativeWorkerSubmitter({ registry: f.registry, command }).submit(f.plan), /ROOT_CHANGED/);
  assert.equal(calls, 0); assert.equal(await f.registry.read('native-worker-request.json'), null);
});
test('native submission: thrown, nonzero or malformed command outcomes remain uncertain and redact raw diagnostics', async t => {
  for (const value of [null, { stdout: '', stderr: '', exitCode: 1 }, { stdout: 'x'.repeat(4097), stderr: '' }, 'throw']) {
    const f = await fixture(t); const secret = f.workspace.token; const dispatched = [], diagnostics = [];
    const result = await createNativeWorkerSubmitter({ registry: f.registry, command: async (exe, args) => {
      dispatched.push({ exe, args });
      if (value === 'throw') throw new Error(secret); return value;
    } }).submit(f.plan, { onFailure: reason => diagnostics.push(reason) });
    assert.deepEqual(diagnostics, ['command-failed']);
    assert.equal(dispatched.length, 1, 'DEV-COLLECT: failed or malformed submission is never retried');
    assert.equal(dispatched[0].args.filter(a => a === '--collect').length, 1);
    assert.equal(result.status, 'unverified'); assert.equal(result.actionMayHaveCompleted, true);
    assert.ok(!JSON.stringify(result).includes(secret));
    assert.equal((await f.registry.read('native-worker-outcome.json')).status, 'unverified');
    await assert.rejects(claimNativeWorker(f.registry), /SUBMISSION_UNVERIFIED/);
  }
});
for (const scenario of [
  { label: '500ms ACK', elapsed: 500, status: 'queued' },
  { label: '1289ms ACK', elapsed: 1289, status: 'queued' },
  { label: '1289ms ACK after 850ms request work', elapsed: 1289, setupMs: 850, status: 'queued' },
  { label: 'ACK beyond the original claim deadline', elapsed: 1289, setupMs: 7000, status: 'unverified' },
  { label: 'ACK after the command deadline', elapsed: 2001, status: 'unverified', diagnostic: 'ack-timeout' },
  { label: 'wall-clock rollback during ACK', elapsed: 500, wallDelta: -1, status: 'unverified', diagnostic: 'scope-changed' },
  { label: 'forward clock jump beyond authorization', elapsed: 500, wallDelta: 45001, status: 'unverified' }
]) test('native submission: ' + scenario.label + ' respects the original request', async t => {
  const f = await fixture(t);
  let now = f.now, samples = 0, calls = 0;
  function advance(ms, wallDelta = ms) {
    now = { wallMs: now.wallMs + wallDelta, monotonicUs: (BigInt(now.monotonicUs) + BigInt(ms) * 1000n).toString() };
  }
  const submitter = createNativeWorkerSubmitter({ registry: f.registry, clock() {
    if (++samples === 2 && scenario.setupMs) advance(scenario.setupMs);
    return now;
  }, async command() {
    calls++;
    advance(scenario.elapsed, scenario.wallDelta);
    return ack();
  } });
  const diagnostics = [];
  const result = await submitter.submit(f.plan, { onFailure: reason => diagnostics.push(reason) });
  if (scenario.diagnostic) assert.deepEqual(diagnostics, [scenario.diagnostic]);
  assert.equal(result.status, scenario.status);
  assert.equal(result.identityVerified, false);
  assert.equal(result.readinessVerified, false);
  assert.equal((await f.registry.read('native-worker-outcome.json')).status, scenario.status);
  if (scenario.status === 'unverified') assert.equal(result.actionMayHaveCompleted, true);
  assert.equal(await f.registry.read('native-worker-entered.json'), null);
  await assert.rejects(submitter.submit(f.plan), /ALREADY_USED/);
  assert.equal(calls, 1);
  assert.equal((await f.registry.inspect()).entries.length, 1);
});
test('native submission: a claim that would cut into the registration reserve never dispatches', async t => {
  const f = await fixture(t);
  let calls = 0;
  const submitter = createNativeWorkerSubmitter({ registry: f.registry, clock: () => f.now, async command() { calls++; return ack(); } });
  await assert.rejects(submitter.submit(f.plan, { phaseCutoff: BigInt(f.now.monotonicUs) + 7999000n }), /START_BUDGET_EXHAUSTED/);
  assert.equal(calls, 0);
  assert.equal(await f.registry.read('native-worker-request.json'), null);
});
test('native submission: timeout, late ACK and external abort never re-dispatch or rewrite uncertain outcome', async t => {
  const f = await fixture(t); let release, calls = 0; const dispatched = [];
  const submitter = createNativeWorkerSubmitter({ registry: f.registry, command: (exe, args) => {
    calls++; dispatched.push(args); return new Promise(r => { release = r; });
  } });
  assert.equal((await submitter.submit(f.plan)).status, 'unverified'); release(ack()); await new Promise(r => setImmediate(r));
  assert.equal((await f.registry.read('native-worker-outcome.json')).status, 'unverified'); assert.equal(calls, 1);
  assert.equal(dispatched[0].filter(a => a === '--collect').length, 1);
  await assert.rejects(submitter.submit(f.plan), /ALREADY_USED/);
  const g = await fixture(t), abort = new AbortController();
  assert.equal((await createNativeWorkerSubmitter({ registry: g.registry, command: async () => { abort.abort(); return ack(); } })
    .submit(g.plan, { signal: abort.signal })).status, 'unverified');
});
test('native entry: missed activation budget and changed config cannot consume the entry claim or open RPC', async t => {
  const f = await fixture(t); await createNativeWorkerSubmitter({ registry: f.registry, command: async () => ack() }).submit(f.plan);
  const spec = await f.registry.read('native-worker-request.json');
  await assert.rejects(claimNativeWorker(f.registry, () => ({ wallMs: spec.dispatchWallMs + 1500,
    monotonicUs: spec.entryUntilMonotonicUs })), /ENTRY_EXPIRED_OR_CHANGED/);
  await f.save({ write: false }); await assert.rejects(claimNativeWorker(f.registry), /AUTHORIZATION_CHANGED/);
  assert.equal(await f.registry.read('native-worker-entered.json'), null);
  await assert.rejects(fs.lstat(path.join(f.directory, 'worker.sock')), { code: 'ENOENT' });
});
test('native entry: missing ledger is never initialized and invalid CLI arguments are inert', async t => {
  const f = await fixture(t); await fs.unlink(path.join(f.directory, 'ledger.json'));
  await assert.rejects(openNativeWorkerState(f.directory), /EXISTING_STATE_REQUIRED/);
  await assert.rejects(fs.stat(path.join(f.directory, 'ledger.json')), { code: 'ENOENT' });
  const c = await child(t, [f.directory, '--anything']); assert.equal((await c.ended).code, 2);
  assert.match(c.output().stderr, /ENTRY_REFUSED/);
});
test('native entry integration: injected submission starts the fixed real worker once; sandbox RPC succeeds without native unit claims', async t => {
  const f = await fixture(t); let running, ready;
  const result = await createNativeWorkerSubmitter({ registry: f.registry, command: async (exe, args) => {
    assert.equal(exe, '/usr/bin/systemd-run'); assert.deepEqual(args.slice(-4), ['--', process.execPath, ENTRY, f.directory]);
    running = await child(t, [f.directory]);
    ready = new Promise((resolve, reject) => {
      let out = ''; const timer = setTimeout(() => reject(new Error('WORKER_READY_TIMEOUT')), 4000);
      running.processChild.stdout.on('data', b => { out += b; if (out.includes('\n')) { clearTimeout(timer); resolve(); } });
      running.processChild.once('exit', () => { clearTimeout(timer); reject(new Error('WORKER_EXIT_BEFORE_READY')); });
    });
    await ready;
    assert.ok(await f.registry.read('native-worker-entered.json'));
    assert.equal(await f.registry.read('native-worker-outcome.json'), null);
    return ack();
  } }).submit(f.plan);
  assert.equal(result.status, 'queued'); await ready;
  const client = new WorkerClient(path.join(f.directory, 'worker.sock'), f.workspace.token);
  assert.equal((await client.call('info')).runtimeInstanceId, f.context.workerRuntimeInstanceId);
  const job = await client.call('run', { command: 'printf x >> counter; printf NATIVE_WORKER_OK', timeoutSeconds: 3, waitMs: 2000 });
  assert.equal(job.success, true); assert.equal(await fs.readFile(path.join(f.root, 'counter'), 'utf8'), 'x');
  const duplicate = await child(t, [f.directory]); assert.equal((await duplicate.ended).code, 1);
  assert.equal((await client.call('list')).count, 1);
  running.processChild.kill('SIGTERM'); assert.equal((await running.ended).code, 0);
  const receipt = await f.registry.read('worker-stopped.json'); assert.equal(receipt.jobsIdle, true);
  assert.equal(receipt.runtimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.equal(JSON.parse(running.output().stdout).nativeIsolationVerified, false);
});

test('native entry: owner process cannot claim its own worker identity', async t => {
  const f = await fixture(t);
  await createNativeWorkerSubmitter({ registry: f.registry, command: async () => ack() }).submit(f.plan);
  await assert.rejects(claimNativeWorker(f.registry), /ENTRY_OWNER_COLLISION/);
  assert.equal(await f.registry.read('native-worker-entered.json'), null);
});
test('prototype startup verifier: invalid or rejected checks never open RPC or execute a command', async t => {
  const { startPrototype } = require('../src/worker-prototype.cjs');
  const f = await fixture(t); let called = 0;
  await assert.rejects(startPrototype(path.join(f.directory, 'prototype.json'), { verifyStartup: true }), /STARTUP_CHECK_INVALID/);
  await assert.rejects(startPrototype(path.join(f.directory, 'prototype.json'), { verifyStartup: async () => { called++; throw new Error('PIN_CHANGED'); } }), /PIN_CHANGED/);
  assert.equal(called, 1); await assert.rejects(fs.lstat(path.join(f.directory, 'worker.sock')), { code: 'ENOENT' });
  assert.deepEqual(await fs.readdir(f.root), []);
});
test('native entry integration: original cutoff stops a real pending job without replay or native service actions', async t => {
  const f = await fixture(t, 4500); let running, ready;
  await createNativeWorkerSubmitter({ registry: f.registry, command: async () => {
    running = await child(t, [f.directory]);
    ready = new Promise((resolve, reject) => {
      let out = ''; const timer = setTimeout(() => reject(new Error('WORKER_READY_TIMEOUT')), 3500);
      running.processChild.stdout.on('data', b => { out += b; if (out.includes('\n')) { clearTimeout(timer); resolve(); } });
      running.processChild.once('exit', () => { clearTimeout(timer); reject(new Error('WORKER_EXIT_BEFORE_READY')); });
    });
    return ack();
  } }).submit(f.plan);
  await ready;
  const client = new WorkerClient(path.join(f.directory, 'worker.sock'), f.workspace.token);
  const job = await client.call('run', { command: 'printf x >> counter; sleep 8', timeoutSeconds: 8 });
  assert.equal(job.completed, false);
  assert.equal((await running.ended).code, 0);
  const receipt = await f.registry.read('worker-stopped.json');
  assert.equal(receipt.reason, 'expired'); assert.equal(receipt.jobsIdle, true);
  assert.equal(receipt.jobs.find(j => j.jobId === job.jobId).completed, true);
  assert.equal(await fs.readFile(path.join(f.root, 'counter'), 'utf8'), 'x');
});

test('prototype native execution check: denied monotonic grant rejects run before a job or file is created', async t => {
  const { startPrototype } = require('../src/worker-prototype.cjs');
  const f = await fixture(t); let allowed = true;
  const worker = await startPrototype(path.join(f.directory, 'prototype.json'), { checkExecution: () => allowed });
  t.after(() => worker.stop('stop'));
  const client = new WorkerClient(worker.socketPath, f.workspace.token);
  assert.equal((await client.call('list')).count, 0); allowed = false;
  await assert.rejects(client.call('run', { command: 'printf BAD > counter', timeoutSeconds: 2 }), /PERMISSION_DENIED/);
  assert.equal(worker.jobs.list(f.workspace.id, f.root).length, 0);
  await assert.rejects(fs.stat(path.join(f.root, 'counter')), { code: 'ENOENT' });
  allowed = true; await worker.stop('stop');
});

test('native claim: a long grant permits validation after six seconds but still rejects its owner', async t => {
  const f = await fixture(t);
  const result = await createNativeWorkerSubmitter({ registry: f.registry, command: async () => ack() }).submit(f.plan);
  assert.equal(result.status, 'queued');
  const request = await f.registry.read('native-worker-request.json');
  const dispatch = BigInt(request.dispatchMonotonicUs);
  assert.equal(BigInt(request.entryUntilMonotonicUs) - dispatch, 8000000n);
  const clockAt = ms => () => ({ wallMs: request.dispatchWallMs + ms,
    monotonicUs: String(dispatch + BigInt(ms) * 1000n) });
  await assert.rejects(claimNativeWorker(f.registry, clockAt(6000)), /ENTRY_OWNER_COLLISION/);
  await assert.rejects(claimNativeWorker(f.registry, clockAt(8000)), /ENTRY_EXPIRED_OR_CHANGED/);
  assert.equal(await f.registry.read('native-worker-entered.json'), null);
});
