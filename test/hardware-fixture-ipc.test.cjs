'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const net = require('node:net');
const { once } = require('node:events');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');

const launcher = path.resolve(__dirname, '../scripts/hardware-fixture-ipc.py');
const exec = promisify(execFile);
const request = (key, device = 'camera') => ({
  method: 'submit', input: { grantId: device, deviceId: device, scenarioId: 'rgb', idempotencyKey: key }
});

function call(socketPath, request) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(socketPath);
    const chunks = [];
    socket.on('connect', () => socket.end(JSON.stringify(request) + '\n'));
    socket.on('data', chunk => chunks.push(chunk));
    socket.on('error', reject);
    socket.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (error) { reject(error); }
    });
    socket.setTimeout(5000, () => socket.destroy(new Error('TEST_IPC_TIMEOUT')));
  });
}

async function fixture(t) {
  const base = await mkTempDir('.lb-ns-');
  const children = [];
  t.after(async () => {
    try {
      for (const child of children) {
        if (child.process.exitCode === null && child.process.signalCode === null) child.process.kill('SIGTERM');
        await child.exit;
      }
    } finally { await fs.rm(base, { recursive: true, force: true }); }
  });
  const expires = String(Date.now() + 120000);
  const start = mode => {
    const childProcess = spawn('/usr/bin/python3', ['-I', launcher, '--fixture-only', base,
      process.execPath, expires, mode], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    const ready = Promise.withResolvers();
    childProcess.stdout.on('data', chunk => {
      stdout += chunk;
      if (stdout.includes('\n')) {
        try { ready.resolve(JSON.parse(stdout.split('\n', 1)[0])); }
        catch (error) { ready.reject(error); }
      }
    });
    childProcess.stderr.on('data', chunk => { stderr += chunk; });
    childProcess.once('error', ready.reject);
    const exit = new Promise(resolve => childProcess.once('close', (code, signal) => {
      ready.reject(new Error(stderr || 'FIXTURE_EARLY_EXIT'));
      resolve({ code, signal, stderr });
    }));
    ready.promise.catch(() => {});
    const child = { process: childProcess, ready: ready.promise, exit };
    children.push(child);
    return child;
  };
  return { start, base, socket: path.join(base, 'broker.sock') };
}

async function completed(socket, jobId) {
  const end = Date.now() + 5000;
  while (Date.now() < end) {
    const { result } = await call(socket, { method: 'status', jobId });
    if (result?.completed) return result;
    await new Promise(resolve => setTimeout(resolve, 15));
  }
  throw new Error('FIXTURE_COMPLETION_TIMEOUT');
}

test('kernel peer authentication binds the launcher process and rejects another same-UID process', { timeout: 12000 }, async t => {
  const f = await fixture(t);
  const gate = f.start('normal');
  const hello = await gate.ready;
  assert.equal(hello.pid, gate.process.pid);
  assert.equal(hello.uid, process.getuid());
  assert.notEqual(hello.workerPid, hello.pid);
  assert.notEqual(hello.pid, process.pid);
  assert.equal((await fs.lstat(f.socket)).mode & 0o777, 0o600);
  const payload = await exec(process.execPath, ['-e',
    'require("node:net").createConnection(process.argv[1]).pipe(process.stdout)', f.socket], { timeout: 5000 });
  assert.deepEqual(JSON.parse(payload.stdout), { error: 'PERMISSION_DENIED' });
  assert.deepEqual(await call(f.socket, { ...request('bad'), workspaceId: 'forged' }), { error: 'INVALID_ARGUMENT' });
  const job = (await call(f.socket, request('good'))).result;
  const result = await completed(f.socket, job.jobId);
  assert.equal(result.state, 'passed');
  assert.equal(result.execution, 'fixture');
  const rival = f.start('normal');
  assert.match((await rival.exit).stderr, /BROKER_ALREADY_RUNNING/);
  assert.equal((await call(f.socket, request('good'))).result.jobId, job.jobId);
});

test('restart refuses replay of a released job and allows a fresh key on the same device', { timeout: 12000 }, async t => {
  const f = await fixture(t);
  const gate = f.start('normal');
  await gate.ready;
  const old = (await call(f.socket, request('old'))).result;
  assert.equal((await completed(f.socket, old.jobId)).cleanupVerified, true);
  gate.process.kill('SIGTERM');
  assert.equal((await gate.exit).code, 0);
  await f.start('normal').ready;
  assert.deepEqual(await call(f.socket, request('old')), { error: 'HARDWARE_REQUEST_RECOVERED' });
  const next = (await call(f.socket, request('fresh'))).result;
  assert.notEqual(next.jobId, old.jobId);
  assert.equal((await completed(f.socket, next.jobId)).state, 'passed');
});

test('abrupt worker death freezes the original lock group across restart, independent group stays usable', { timeout: 12000 }, async t => {
  const f = await fixture(t);
  const gate = f.start('hold');
  const { workerPid } = await gate.ready;
  const job = (await call(f.socket, request('crash'))).result;
  assert.equal(job.state, 'running');
  const ledger = JSON.parse(await fs.readFile(path.join(f.base, 'leases.json'), 'utf8'));
  assert.deepEqual(ledger.entries, [{ key: 'fixture/crash', jobId: job.jobId, lockGroup: 'isp', state: 'claimed' }]);
  process.kill(workerPid, 'SIGKILL');
  assert.match((await gate.exit).stderr, /FIXTURE_WORKER_EXITED/);
  await f.start('normal').ready;
  assert.deepEqual(await call(f.socket, request('crash')), { error: 'HARDWARE_REQUEST_RECOVERED' });
  assert.deepEqual(await call(f.socket, request('alias', 'sibling')), { error: 'DEVICE_QUARANTINED' });
  const other = (await call(f.socket, request('other', 'other'))).result;
  assert.equal((await completed(f.socket, other.jobId)).state, 'passed');
});

test('a surviving worker keeps the directory lock after abrupt transport death', { timeout: 12000 }, async t => {
  const f = await fixture(t);
  const gate = f.start('hold');
  const { workerPid } = await gate.ready;
  const original = (await call(f.socket, request('transport-loss'))).result;
  const exited = once(gate.process, 'exit');
  process.kill(workerPid, 'SIGSTOP');
  try {
    gate.process.kill('SIGKILL');
    assert.deepEqual(await exited, [null, 'SIGKILL']);
    assert.match((await f.start('normal').exit).stderr, /BROKER_ALREADY_RUNNING/);
  } finally { process.kill(workerPid, 'SIGCONT'); }
  await gate.exit;
  await f.start('normal').ready;
  assert.deepEqual(await call(f.socket, request('transport-loss')), { error: 'HARDWARE_REQUEST_RECOVERED' });
  const fresh = (await call(f.socket, request('after-eof'))).result;
  assert.notEqual(fresh.jobId, original.jobId);
  assert.equal((await completed(f.socket, fresh.jobId)).state, 'passed');
});

test('missing or unsafe initialized ledger prevents readiness without replacing state', { timeout: 12000 }, async t => {
  const f = await fixture(t);
  const gate = f.start('normal');
  await gate.ready;
  gate.process.kill('SIGTERM');
  await gate.exit;
  const ledger = path.join(f.base, 'leases.json');
  await fs.unlink(ledger);
  const missing = f.start('normal');
  await assert.rejects(missing.ready, /BROKER_LEDGER_INVALID/);
  await fs.symlink('initialized', ledger);
  const alias = f.start('normal');
  await assert.rejects(alias.ready, /BROKER_LEDGER_INVALID/);
  assert.equal(await fs.readlink(ledger), 'initialized');
});
