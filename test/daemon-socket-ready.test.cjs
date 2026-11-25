'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const { execFile, spawn } = require('node:child_process');
const { once } = require('node:events');
const { promisify } = require('node:util');
const { prepareSocket } = require('../scripts/daemon-socket-ready.cjs');
const { UNIT, ownsSocket } = require('../scripts/daemon-owner-check.cjs');
async function fixture(t, listen = true) {
  // LB_TEMP_EXCEPTION: credentials/socket fixture must remain in the masked LocalBridge state root; t.after cleans it.
  const dir = await mkTempDir('.lb-state-fixture-', { location: 'credential-state' });
  const root = await mkTempDir('.lb-socket-work-');
  await fs.chmod(dir, 0o700);
  const daemon = path.join(dir, 'tailscaled'), socketPath = path.join(dir, 'tailscaled.sock'), workspaceConfig = path.join(dir, 'workspaces.json');
  await fs.writeFile(daemon, '#!/bin/sh\nexit 1\n', { mode: 0o700 });
  const current = { pid: 6666, uid: process.getuid(), bootId: crypto.randomUUID(), startTicks: '1234', executable: daemon,
    argv: [daemon, '--tun=userspace-networking', '--statedir=' + dir, '--state=' + path.join(dir, 'tailscaled.state'),
      '--socket=' + socketPath, '--port=0', '--no-logs-no-support', '--syspolicy-file='] };
  await fs.writeFile(path.join(dir, 'daemon-owner.json'), JSON.stringify({ pid: 5555, bootId: current.bootId, startTicks: '111', executable: daemon }), { mode: 0o600 });
  await fs.writeFile(workspaceConfig, JSON.stringify({ version: 2, workspaces: [{ id: crypto.randomUUID(), name: 'PRIVATE_FIXTURE', root,
    token: 'e'.repeat(64), enabled: false, write: false, commands: false, shell: false, desktop: false }] }), { mode: 0o600 });
  const server = net.createServer();
  if (listen) { await new Promise(resolve => server.listen(socketPath, resolve)); await fs.chmod(socketPath, 0o666); }
  t.after(async () => { if (server.listening) await new Promise(resolve => server.close(resolve)); await fs.rm(dir, { recursive: true, force: true }); await fs.rm(root, { recursive: true }); });
  const f = { dir, root, daemon, socketPath, server, current,
    unit: { ActiveState: 'activating', SubState: 'start-post', MainPID: '6666', InvocationID: 'a'.repeat(32), ControlGroup: '/fixture/' + UNIT } };
  f.options = { pid: 6666, socketPath, daemon, workspaceConfig, timeoutMs: 100, pollMs: 5,
    inspectProcess: async () => f.current, unitQuery: async () => ({ ...f.unit }), inGroup: async () => true, socketOwner: async () => true };
  return f;
}

async function socketChild(t, socketPath) {
  const child = spawn(process.execPath, ['-e',
    "require('node:net').createServer().listen(process.argv[1], () => process.send('listening'))", socketPath],
  { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit'); child.kill('SIGKILL'); await exited;
    }
  });
  await once(child, 'message');
  await fs.chmod(socketPath, 0o666);
  assert.equal(await ownsSocket(child.pid, socketPath), true);
  return child;
}

test('startup helper waits past a real SIGKILL residue, path removal and replacement before chmod', async t => {
  const f = await fixture(t, false), child = await socketChild(t, f.socketPath);
  const exited = once(child, 'exit'); child.kill('SIGKILL'); await exited;
  assert.equal((await fs.lstat(f.socketPath)).isSocket(), true);
  assert.equal(await ownsSocket(process.pid, f.socketPath), false);
  f.options.socketOwner = async (_pid, socketPath) => ownsSocket(process.pid, socketPath);
  assert.equal((await prepareSocket({ ...f.options, timeoutMs: 30 })).code, 'SOCKET_NOT_READY');
  assert.equal((await fs.stat(f.socketPath)).mode & 0o777, 0o666);
  let replacementReady = false;
  f.options.socketOwner = async (_pid, socketPath) => replacementReady && ownsSocket(process.pid, socketPath);
  const pending = prepareSocket({ ...f.options, timeoutMs: 1000 });
  await new Promise(resolve => setTimeout(resolve, 20));
  // Only the fixture removes the residue, after its known child has exited.
  await fs.unlink(f.socketPath);
  await new Promise(resolve => setTimeout(resolve, 20));
  await new Promise(resolve => f.server.listen(f.socketPath, resolve));
  await fs.chmod(f.socketPath, 0o666);
  replacementReady = true;
  const report = await pending;
  assert.equal(report.code, 'SOCKET_PRIVATE_READY'); assert.equal(report.ready, true);
  assert.equal(report.changesApplied, true);
  assert.equal(await ownsSocket(process.pid, f.socketPath), true);
  assert.equal((await fs.stat(f.socketPath)).mode & 0o777, 0o600);
});

test('startup helper preserves a real foreign listener and refuses it without chmod or unlink', async t => {
  const f = await fixture(t, false), child = await socketChild(t, f.socketPath);
  const before = await fs.lstat(f.socketPath);
  f.options.socketOwner = async (_pid, socketPath) => ownsSocket(process.pid, socketPath);
  const report = await prepareSocket(f.options), after = await fs.lstat(f.socketPath);
  assert.equal(report.code, 'SOCKET_HOLDER_UNVERIFIED'); assert.equal(report.ready, false);
  assert.equal(report.changesApplied, false);
  assert.equal(after.ino, before.ino); assert.equal(after.dev, before.dev);
  assert.equal(after.mode & 0o777, 0o666);
  assert.equal(await ownsSocket(child.pid, f.socketPath), true);
});

test('startup helper accepts a clean listener using the real kernel ownership check', async t => {
  const f = await fixture(t);
  f.options.socketOwner = async (_pid, socketPath) => ownsSocket(process.pid, socketPath);
  assert.equal((await prepareSocket(f.options)).code, 'SOCKET_PRIVATE_READY');
  assert.equal((await fs.stat(f.socketPath)).mode & 0o777, 0o600);
});

test('startup helper revalidates managed identity while waiting on an unowned socket', async t => {
  const f = await fixture(t); let checks = 0;
  f.options.socketOwner = async () => false;
  f.options.inspectProcess = async () => ({ ...f.current, startTicks: checks++ > 2 ? '9999' : f.current.startTicks });
  assert.equal((await prepareSocket(f.options)).code, 'SOCKET_MANAGED_PROCESS_UNVERIFIED');
  assert.equal((await fs.stat(f.socketPath)).mode & 0o777, 0o666);
});

test('startup helper only restricts the verified managed socket, preserves owner/config and is idempotent', async t => {
  const f = await fixture(t), before = await fs.readFile(path.join(f.dir, 'daemon-owner.json'));
  const report = await prepareSocket(f.options);
  assert.equal(report.code, 'SOCKET_PRIVATE_READY'); assert.equal(report.ready, true); assert.equal(report.changesApplied, true);
  assert.equal((await fs.stat(f.socketPath)).mode & 0o777, 0o600);
  assert.deepEqual(await fs.readFile(path.join(f.dir, 'daemon-owner.json')), before);
  assert.equal((await prepareSocket(f.options)).changesApplied, false);
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_FIXTURE|tailscaled|eeeeeeee/);
});

test('startup helper waits for a late Unix socket and refuses a missing socket within its budget', async t => {
  const f = await fixture(t, false);
  assert.equal((await prepareSocket({ ...f.options, timeoutMs: 20 })).code, 'SOCKET_NOT_READY');
  const pending = prepareSocket({ ...f.options, timeoutMs: 500 });
  await new Promise(resolve => setTimeout(resolve, 15));
  await new Promise(resolve => f.server.listen(f.socketPath, resolve));
  assert.equal((await pending).ready, true);
});

test('startup helper refuses unmanaged, wrong instance, process arguments, cgroup and foreign socket without chmod', async t => {
  const f = await fixture(t), unit = { ...f.unit }, current = { ...f.current };
  for (const change of [{ ActiveState: 'inactive' }, { SubState: 'dead' }, { MainPID: '1' }, { InvocationID: '' }, { ControlGroup: '/other.service' }]) {
    f.unit = { ...unit, ...change };
    assert.equal((await prepareSocket(f.options)).code, 'SOCKET_MANAGED_PROCESS_UNVERIFIED');
  }
  f.unit = unit; f.current = { ...current, argv: [...current.argv, '--accept-dns'] };
  assert.equal((await prepareSocket(f.options)).code, 'SOCKET_MANAGED_PROCESS_UNVERIFIED'); f.current = current;
  f.options.inGroup = async () => false;
  assert.equal((await prepareSocket(f.options)).code, 'SOCKET_MANAGED_PROCESS_UNVERIFIED'); f.options.inGroup = async () => true;
  f.options.socketOwner = async () => false;
  assert.equal((await prepareSocket(f.options)).code, 'SOCKET_HOLDER_UNVERIFIED');
  assert.equal((await fs.stat(f.socketPath)).mode & 0o777, 0o666);
});

test('startup helper refuses unsafe directories, shared scopes and substituted socket paths without repairing them', async t => {
  const f = await fixture(t, false);
  await fs.chmod(f.dir, 0o755);
  assert.equal((await prepareSocket(f.options)).code, 'SOCKET_PRIVATE_SCOPE_INVALID'); await fs.chmod(f.dir, 0o700);
  const config = JSON.parse(await fs.readFile(f.options.workspaceConfig));
  const shared = path.join(f.dir, 'shared'); await fs.mkdir(shared); config.workspaces[0].root = shared;
  await fs.writeFile(f.options.workspaceConfig, JSON.stringify(config));
  assert.equal((await prepareSocket(f.options)).code, 'SOCKET_PRIVATE_SCOPE_INVALID');
  config.workspaces[0].root = f.root; await fs.writeFile(f.options.workspaceConfig, JSON.stringify(config));
  const target = path.join(f.dir, 'unknown'); await fs.writeFile(target, 'PRIVATE_TARGET', { mode: 0o644 }); await fs.chmod(target, 0o644);
  await fs.symlink(target, f.socketPath);
  assert.equal((await prepareSocket(f.options)).code, 'SOCKET_HOLDER_UNVERIFIED');
  assert.equal((await fs.stat(target)).mode & 0o777, 0o644);
  assert.equal(await fs.readFile(target, 'utf8'), 'PRIVATE_TARGET');
});

test('startup helper reports failure if the service instance changes during the readiness check', async t => {
  const f = await fixture(t); let count = 0;
  f.options.unitQuery = async () => ({ ...f.unit, ...(count++ > 1 ? { InvocationID: 'b'.repeat(32) } : {}) });
  const report = await prepareSocket(f.options);
  assert.equal(report.code, 'SOCKET_MANAGED_PROCESS_UNVERIFIED'); assert.equal(report.ready, false);
  assert.equal((await fs.stat(f.socketPath)).mode & 0o777, 0o666);
});

test('startup helper help and invalid input have no service effects and do not echo supplied secrets', async () => {
  const exec = promisify(execFile), script = path.resolve(__dirname, '../scripts/daemon-socket-ready.cjs');
  assert.match((await exec(process.execPath, [script, '--help'])).stdout, /ExecStartPost/);
  await assert.rejects(exec(process.execPath, [script, '--socket', 'PRIVATE_TOKEN']), e => {
    assert.equal(e.code, 2); assert.doesNotMatch(e.stdout + e.stderr, /PRIVATE_TOKEN/); return true;
  });
  assert.equal((await prepareSocket({ pid: 1, socketPath: '/PRIVATE', daemon: '/PRIVATE', timeoutMs: 10001 })).code, 'SOCKET_OPTIONS_INVALID');
});
