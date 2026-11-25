'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { reviewOwner, ownsSocket, privateSnapshot, UNIT, ACK } = require('../scripts/daemon-owner-check.cjs');
const { checkTrial } = require('../scripts/funnel-trial-check.cjs');
const { Funnel } = require('../src/funnel.cjs');

async function fixture(t) {
  // LB_TEMP_EXCEPTION: credentials/socket fixture must remain in the masked LocalBridge state root; t.after cleans it.
  const dir = await mkTempDir('.lb-state-fixture-', { location: 'credential-state' });
  await fs.chmod(dir, 0o700);
  const root = await mkTempDir('.lb-owner-work-');
  const executable = path.join(dir, 'tailscale'), daemon = path.join(dir, 'tailscaled');
  for (const file of [executable, daemon]) await fs.writeFile(file, '#!/bin/sh\nexit 1\n', { mode: 0o700 });
  await fs.writeFile(path.join(dir, 'tailscaled.state'), 'PRIVATE_STATE', { mode: 0o600 });
  const old = { pid: 5555, bootId: crypto.randomUUID(), startTicks: '111', executable: daemon };
  const ownerFile = path.join(dir, 'daemon-owner.json');
  await fs.writeFile(ownerFile, JSON.stringify(old), { mode: 0o600 });
  const socketPath = path.join(dir, 'tailscaled.sock'), server = net.createServer();
  await new Promise(resolve => server.listen(socketPath, resolve)); await fs.chmod(socketPath, 0o600);
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await fs.rm(dir, { recursive: true, force: true }); await fs.rm(root, { recursive: true }); });
  const workspaceConfig = path.join(dir, 'workspaces.json');
  await fs.writeFile(workspaceConfig, JSON.stringify({ version: 2, workspaces: [{ id: crypto.randomUUID(), name: 'PRIVATE_WORKSPACE',
    root, token: 'f'.repeat(64), enabled: false, write: false, commands: false, shell: false, desktop: false }] }), { mode: 0o600 });
  const candidate = { pid: 6666, bootId: old.bootId, startTicks: '222', uid: process.getuid(), executable: daemon,
    argv: [daemon, '--tun=userspace-networking', '--statedir=' + dir, '--state=' + path.join(dir, 'tailscaled.state'),
      '--socket=' + socketPath, '--port=0', '--no-logs-no-support', '--syspolicy-file='] };
  const f = { dir, root, old, candidate, ownerFile, calls: [], routes: {},
    unit: { ActiveState: 'active', SubState: 'running', MainPID: '6666', InvocationID: 'a'.repeat(32), ControlGroup: '/fixture/' + UNIT },
    status: { BackendState: 'Running', Self: { Online: true, DNSName: 'fixture.tail.ts.net.', Capabilities: ['funnel'] } },
    prefs: { CorpDNS: false, RouteAll: false, RunSSH: false, ExitNodeID: '', ExitNodeIP: '', AdvertiseRoutes: null } };
  f.options = { pid: candidate.pid, expectedOrigin: 'https://fixture.tail.ts.net', executable, socketPath, workspaceConfig,
    inspectProcess: async pid => { if (pid === f.candidate.pid) return { ...f.candidate }; throw Object.assign(new Error('gone'), { code: 'ENOENT' }); },
    unitQuery: async () => ({ ...f.unit }), inGroup: async () => true, socketOwner: async () => true,
    run: async (_exe, args) => { f.calls.push(args.slice(1)); return { stdout: JSON.stringify(args.includes('funnel') ? f.routes : args.includes('prefs') ? f.prefs : f.status) }; } };
  f.refresh = async (overrides = {}) => {
    const report = await reviewOwner(f.options);
    return reviewOwner({ ...f.options, refresh: true, ack: ACK, expectOwner: report.ownerSha256, expectInvocation: f.unit.InvocationID, ...overrides });
  };
  return f;
}

test('managed owner review is read-only, checks exact process and endpoint and does not expose private state', async t => {
  const f = await fixture(t), before = await fs.readFile(f.ownerFile), names = await fs.readdir(f.dir);
  const report = await reviewOwner(f.options);
  assert.equal(report.code, 'OWNER_REVIEW_READY', JSON.stringify(report));
  assert.equal(report.changesApplied, false); assert.equal(report.authorizationGranted, false);
  assert.equal(report.candidate.invocationId, f.unit.InvocationID);
  assert.deepEqual(await fs.readFile(f.ownerFile), before); assert.deepEqual(await fs.readdir(f.dir), names);
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_|fixture\.tail|tailscaled\.state|ffffffffffffffff/);
  assert.deepEqual(f.calls, [['status', '--json'], ['debug', 'prefs'], ['funnel', 'status', '--json']]);
});

test('refresh atomically replaces only a known retired owner and remains compatible with the existing trial checker', async t => {
  const f = await fixture(t), state = await fs.readFile(path.join(f.dir, 'tailscaled.state'));
  const report = await f.refresh();
  assert.equal(report.code, 'OWNER_RECORD_REFRESHED', JSON.stringify(report));
  assert.equal(report.changesApplied, true); assert.equal(report.reservationReleased, true);
  assert.equal((await fs.stat(f.ownerFile)).mode & 0o777, 0o600);
  const owner = JSON.parse(await fs.readFile(f.ownerFile));
  assert.deepEqual(Object.keys(owner).sort(), ['bootId', 'executable', 'pid', 'startTicks']);
  assert.equal(owner.pid, f.candidate.pid);
  assert.deepEqual(await fs.readFile(path.join(f.dir, 'tailscaled.state')), state);
  assert.ok(!(await fs.readdir(f.dir)).some(n => n.endsWith('.tmp') || n.endsWith('.lock')));
  assert.equal((await checkTrial(f.options)).readyForTrialReview, true);
  assert.equal((await f.refresh()).code, 'OWNER_ALREADY_CURRENT');
});

test('refresh requires explicit confirmation and a fresh owner digest / systemd invocation', async t => {
  const f = await fixture(t), before = await fs.readFile(f.ownerFile);
  for (const overrides of [{ ack: undefined }, { expectOwner: undefined }, { expectInvocation: undefined }]) {
    const report = await f.refresh(overrides);
    assert.equal(report.code, 'OWNER_REFRESH_CONFIRMATION_REQUIRED'); assert.equal(report.changesApplied, false);
  }
  for (const overrides of [{ expectOwner: '0'.repeat(64) }, { expectInvocation: 'b'.repeat(32) }])
    assert.equal((await f.refresh(overrides)).code, 'OWNER_REVIEW_STALE');
  assert.deepEqual(await fs.readFile(f.ownerFile), before);
});

test('never adopts the managed process while the original owner still exists or cannot be inspected', async t => {
  const f = await fixture(t), inspect = f.options.inspectProcess, before = await fs.readFile(f.ownerFile);
  f.options.inspectProcess = pid => pid === f.old.pid ? Promise.resolve(f.old) : inspect(pid);
  assert.equal((await reviewOwner(f.options)).code, 'OWNER_PREVIOUS_PROCESS_ACTIVE');
  f.options.inspectProcess = pid => pid === f.old.pid ? Promise.reject(Object.assign(new Error('PRIVATE_ERROR'), { code: 'EACCES' })) : inspect(pid);
  const report = await reviewOwner(f.options);
  assert.equal(report.code, 'OWNER_REVIEW_UNAVAILABLE'); assert.doesNotMatch(JSON.stringify(report), /PRIVATE_ERROR/);
  assert.deepEqual(await fs.readFile(f.ownerFile), before);
});

test('rejects wrong UID, arguments, systemd MainPID/instance/group or socket holder before any metadata write', async t => {
  const f = await fixture(t), original = { ...f.candidate }, unit = { ...f.unit }, before = await fs.readFile(f.ownerFile);
  for (const change of [{ uid: process.getuid() + 1 }, { executable: '/PRIVATE_UNKNOWN' }, { argv: [...original.argv, '--accept-dns'] }]) {
    f.candidate = { ...original, ...change };
    assert.equal((await reviewOwner(f.options)).code, 'OWNER_MANAGED_PROCESS_UNVERIFIED');
  }
  f.candidate = original;
  for (const change of [{ ActiveState: 'inactive' }, { SubState: 'dead' }, { MainPID: '1' }, { InvocationID: '' }, { ControlGroup: '/unrelated.service' }]) {
    f.unit = { ...unit, ...change };
    assert.equal((await reviewOwner(f.options)).code, 'OWNER_MANAGED_PROCESS_UNVERIFIED');
  }
  f.unit = unit;
  f.options.inGroup = async () => false;
  assert.equal((await reviewOwner(f.options)).code, 'OWNER_MANAGED_PROCESS_UNVERIFIED');
  f.options.inGroup = async () => true; f.options.socketOwner = async () => false;
  assert.equal((await reviewOwner(f.options)).code, 'OWNER_MANAGED_PROCESS_UNVERIFIED');
  assert.deepEqual(await fs.readFile(f.ownerFile), before);
});

test('refuses any lease, route, changed node, changed preference or untrusted owner file without repairing it', async t => {
  const f = await fixture(t), before = await fs.readFile(f.ownerFile);
  const lock = path.join(f.dir, 'localbridge-funnel.lock');
  await fs.writeFile(lock, 'PRIVATE_LEASE', { mode: 0o600 });
  assert.equal((await reviewOwner(f.options)).code, 'OWNER_EXISTING_LEASE_REVIEW_REQUIRED');
  assert.equal(await fs.readFile(lock, 'utf8'), 'PRIVATE_LEASE'); await fs.unlink(lock);
  f.routes = { Web: { PRIVATE_ROUTE: {} } };
  assert.equal((await reviewOwner(f.options)).code, 'OWNER_ROUTES_PRESENT_OR_UNKNOWN'); f.routes = {};
  f.prefs.RunSSH = true;
  assert.equal((await reviewOwner(f.options)).code, 'OWNER_NETWORK_UNVERIFIED'); f.prefs.RunSSH = false;
  f.status.Self.DNSName = 'other.tail.ts.net';
  assert.equal((await reviewOwner(f.options)).code, 'OWNER_NODE_UNVERIFIED'); f.status.Self.DNSName = 'fixture.tail.ts.net.';
  await fs.chmod(f.ownerFile, 0o644);
  assert.equal((await reviewOwner(f.options)).code, 'OWNER_PRIVATE_FILE_INVALID');
  await fs.chmod(f.ownerFile, 0o600); await fs.writeFile(f.ownerFile, 'PRIVATE_BAD_JSON');
  assert.equal((await reviewOwner(f.options)).code, 'OWNER_RECORD_INVALID');
  await fs.writeFile(f.ownerFile, before); await fs.unlink(f.ownerFile); await fs.symlink(path.join(f.dir, 'tailscaled.state'), f.ownerFile);
  assert.equal((await reviewOwner(f.options)).code, 'OWNER_REVIEW_UNAVAILABLE');
});

test('refresh holds the normal Funnel lease, refuses an owner replacement and leaves the replacement untouched', async t => {
  const f = await fixture(t), run = f.options.run;
  let replaced = false, sawReservation = false, publisherBlocked = false;
  f.options.run = async (...args) => {
    try {
      const lease = JSON.parse(await fs.readFile(path.join(f.dir, 'localbridge-funnel.lock')));
      sawReservation = lease.version === 1 && lease.owner.pid === process.pid;
      const publisher = new Funnel(() => {}, f.options); publisher.socketPath = f.options.socketPath;
      await assert.rejects(publisher.takeLease(), /FUNNEL_OWNER_ACTIVE/); publisherBlocked = true;
      if (!replaced) { await fs.writeFile(f.ownerFile + '.new', JSON.stringify(f.old), { mode: 0o600 }); await fs.rename(f.ownerFile + '.new', f.ownerFile); replaced = true; }
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    return run(...args);
  };
  const report = await f.refresh();
  assert.equal(report.code, 'OWNER_RECORD_CHANGED'); assert.equal(report.changesApplied, false);
  assert.equal(sawReservation, true); assert.equal(publisherBlocked, true); assert.equal(report.reservationReleased, true);
  assert.deepEqual(JSON.parse(await fs.readFile(f.ownerFile)), f.old);
});

test('candidate restart during review is refused and changes no owner record', async t => {
  const f = await fixture(t), query = f.options.unitQuery, before = await fs.readFile(f.ownerFile);
  let count = 0;
  f.options.unitQuery = async () => ({ ...await query(), ...(count++ ? { InvocationID: 'b'.repeat(32) } : {}) });
  const report = await reviewOwner(f.options);
  assert.equal(report.code, 'OWNER_MANAGED_PROCESS_UNVERIFIED'); assert.equal(report.changesApplied, false);
  assert.deepEqual(await fs.readFile(f.ownerFile), before);
});

test('Linux socket ownership checks actual listener file descriptors rather than only the socket pathname', async t => {
  const dir = await mkTempDir('.lb-owner-socket-'), socket = path.join(dir, 'test.sock');
  const server = net.createServer(); await new Promise(resolve => server.listen(socket, resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await fs.rm(dir, { recursive: true }); });
  assert.equal(await ownsSocket(process.pid, socket), true);
  assert.equal(await ownsSocket(process.pid, path.join(dir, 'missing')), false);
  const snapshotFile = path.join(dir, 'oversize'); await fs.writeFile(snapshotFile, 'x'.repeat(4097), { mode: 0o600 });
  await assert.rejects(privateSnapshot(snapshotFile), /OWNER_PRIVATE_FILE_INVALID/);
});

test('CLI help and invalid refresh flags refuse before daemon access and do not echo supplied secrets', async () => {
  const exec = promisify(execFile), file = path.resolve(__dirname, '../scripts/daemon-owner-check.cjs');
  assert.match((await exec(process.execPath, [file, '--help'])).stdout, /Local-only/);
  for (const args of [['--refresh', '--pid', '6666', '--origin', 'https://fixture.tail.ts.net'],
    ['--check', '--pid', '1', '--pid', '2', '--origin', 'PRIVATE_TOKEN'], ['--check', '--pid', '1', '--origin', 'https://fixture.tail.ts.net/mcp/PRIVATE_TOKEN']]) {
    await assert.rejects(exec(process.execPath, [file, ...args], { env: { ...process.env, LOCALBRIDGE_DAEMON_OWNER_ACK: '' } }), error => {
      assert.ok([1, 2].includes(error.code)); assert.doesNotMatch(error.stdout + error.stderr, /PRIVATE_TOKEN/); return true;
    });
  }
});

test('a substituted reservation is preserved and reported as unverified without updating the owner', async t => {
  const f = await fixture(t), run = f.options.run, before = await fs.readFile(f.ownerFile);
  const lock = path.join(f.dir, 'localbridge-funnel.lock');
  let changed = false;
  f.options.run = async (...args) => {
    try {
      await fs.lstat(lock);
      if (!changed) {
        await fs.writeFile(lock + '.unknown', 'PRIVATE_FOREIGN_RESERVATION', { mode: 0o600 });
        await fs.rename(lock + '.unknown', lock); changed = true;
      }
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    return run(...args);
  };
  const report = await f.refresh();
  assert.equal(report.code, 'OWNER_LEASE_CLEANUP_UNVERIFIED');
  assert.equal(report.reservationReleased, false); assert.equal(report.readyForHandover, false);
  assert.equal(report.changesApplied, false); assert.deepEqual(await fs.readFile(f.ownerFile), before);
  assert.equal(await fs.readFile(lock, 'utf8'), 'PRIVATE_FOREIGN_RESERVATION');
  assert.ok(!(await fs.readdir(f.dir)).some(n => n.endsWith('.tmp')));
});

test('candidate death after taking the lease refuses refresh and releases only its own reservation', async t => {
  const f = await fixture(t), inspect = f.options.inspectProcess, before = await fs.readFile(f.ownerFile);
  f.options.inspectProcess = async pid => {
    try {
      await fs.lstat(path.join(f.dir, 'localbridge-funnel.lock'));
      if (pid === f.candidate.pid) throw Object.assign(new Error('PRIVATE_DEAD_PROCESS'), { code: 'ENOENT' });
    } catch (error) { if (error.message === 'PRIVATE_DEAD_PROCESS') throw error; if (error.code !== 'ENOENT') throw error; }
    return inspect(pid);
  };
  const report = await f.refresh();
  assert.equal(report.readyForHandover, false); assert.equal(report.changesApplied, false);
  assert.equal(report.reservationReleased, true); assert.deepEqual(await fs.readFile(f.ownerFile), before);
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_DEAD_PROCESS/);
});

test('previous-boot owner refresh never inspects a historical PID that may now belong to someone else', async t => {
  const f = await fixture(t), inspect = f.options.inspectProcess;
  await fs.writeFile(f.ownerFile, JSON.stringify({ ...f.old, bootId: crypto.randomUUID() }));
  let followedOldPid = false;
  f.options.inspectProcess = async pid => {
    if (pid === f.old.pid) { followedOldPid = true; throw Object.assign(new Error('PRIVATE_REUSED_PID'), { code: 'EACCES' }); }
    return inspect(pid);
  };
  const report = await f.refresh();
  assert.equal(report.code, 'OWNER_RECORD_REFRESHED', JSON.stringify(report));
  assert.equal(followedOldPid, false); assert.equal(report.reservationReleased, true);
});

test('owner refresh final commit guard can refuse an expired maintenance without replacing the record', async t => {
  const f = await fixture(t), before = await fs.readFile(f.ownerFile);
  const report = await f.refresh({ beforeCommit: () => { throw new Error('OWNER_REFRESH_WINDOW_EXPIRED'); } });
  assert.equal(report.code, 'OWNER_REFRESH_WINDOW_EXPIRED'); assert.equal(report.changesApplied, false);
  assert.equal(report.reservationReleased, true); assert.deepEqual(await fs.readFile(f.ownerFile), before);
  assert.ok(!(await fs.readdir(f.dir)).some(n => n.endsWith('.tmp') || n.endsWith('.lock')));
});
