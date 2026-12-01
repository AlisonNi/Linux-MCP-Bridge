'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { userManager, runApproved, sourceDigest, verifySavedReport } = require('../scripts/native-e2-observation-check.cjs');

async function fixture(t) {
  const root = await mkTempDir('.lb-ns-');
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const file = path.join(root, 'approval.json'), bootId = (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();
  const instant = Date.now();
  const binding = { candidate: 'P1-E2-OBS-01', bootId, uid: process.getuid(), sourceSha256: 'a'.repeat(64) };
  const business = { state: 'unchanged' };
  const approval = { version: 1, root, binding, notAfter: new Date(instant + 120000).toISOString() };
  const write = () => fs.writeFile(file, JSON.stringify(approval), { mode: 0o600 });
  const calls = [];
  const options = { command: (...args) => { calls.push(args); throw new Error('unexpected manager command'); },
    now: () => instant, probe: async () => ({ binding, business }), postflight: async () => business,
    build: async () => {}, verifyTransport: async () => {} };
  return { root, file, approval, options, calls, write, instant };
}

test('host binding uses absolute executables, pinned environment and bounded options', async () => {
  const calls = [], manager = userManager({ run: async (...args) => { calls.push(args); return { stdout: '' }; } });
  const signal = new AbortController().signal;
  const query = ['--user', 'show', 'localbridge.service', '-p', 'LoadState'];
  await manager('/usr/bin/systemctl', query, { timeout: 30, maxBuffer: 4096, signal, env: { NODE_OPTIONS: 'untrusted' } });
  const [[exe, args, options]] = calls;
  assert.equal(exe, '/usr/bin/systemctl');
  assert.deepEqual(args, query);
  assert.equal(options.signal, signal); assert.equal(options.shell, false);
  assert.deepEqual(options.env, { PATH: '/usr/bin:/bin', LANG: 'C', XDG_RUNTIME_DIR: '/run/user/' + process.getuid(),
    DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/user/' + process.getuid() + '/bus' });
  for (const [name, bounds] of [['systemctl', {}], ['/usr/bin/systemctl', { timeout: 1001 }], ['/usr/bin/systemd-run', { maxBuffer: 65537 }]])
    assert.throws(() => manager(name, [], bounds), /MANAGER_COMMAND_REFUSED/);
  assert.throws(() => manager('/usr/bin/systemctl', ['--user', '--no-block', 'stop', 'localbridge.service']), /MANAGER_COMMAND_REFUSED/);
  assert.equal(calls.length, 1);
});

test('expired or mismatched approval consumes no marker and starts no candidate', async t => {
  const f = await fixture(t);
  f.approval.notAfter = new Date(f.instant - 1).toISOString();
  await f.write();
  await assert.rejects(runApproved(f.file, f.options), /APPROVAL_INVALID/);
  f.approval.notAfter = new Date(f.instant + 120000).toISOString();
  f.approval.binding = { ...f.approval.binding, sourceSha256: 'b'.repeat(64) };
  await f.write();
  await assert.rejects(runApproved(f.file, f.options), /APPROVAL_BINDING_REFUSED/);
  assert.deepEqual(await fs.readdir(f.root), ['approval.json']);
  assert.deepEqual(f.calls, []);
});

test('host candidate records uncertainty privately and cannot reuse the approval', async t => {
  const f = await fixture(t);
  await f.write();
  let candidates = 0;
  f.options.createRun = ({ registry }) => ({ async run() {
    candidates++;
    const cfg = await registry.read('prototype.json');
    assert.equal(cfg.workspaces[0].write, false);
    assert.equal(cfg.workspaces[0].shell, false);
    return { candidate: 'P1-E2-OBS-01', code: 'WORKER_NATIVE_OBSERVATION_DEADLINE' };
  } });
  const result = await runApproved(f.file, f.options);
  assert.equal(result.status, 'unverified');
  assert.equal(result.reportPath, path.join(f.root, 'report.json'));
  for (const name of ['approval-used.json', 'report.json']) {
    assert.equal((await fs.stat(path.join(f.root, name))).mode & 0o777, 0o600);
  }
  const report = JSON.parse(await fs.readFile(result.reportPath));
  assert.equal(report.report.code, 'WORKER_NATIVE_OBSERVATION_DEADLINE');
  assert.equal(report.admitted, false);
  assert.equal(report.review.verified, false);
  assert.equal((await verifySavedReport(result.reportPath)).status, 'unverified');
  await assert.rejects(runApproved(f.file, f.options), /APPROVAL_ALREADY_USED_OR_DIR_NOT_FRESH/);
  assert.equal(candidates, 1);
  assert.deepEqual(f.calls, []);
});

test('concurrent invocation spends one approval and leaves one report', async t => {
  const f = await fixture(t);
  await f.write();
  let candidates = 0;
  f.options.createRun = () => ({ run: async () => {
    candidates++;
    return { candidate: 'P1-E2-OBS-01', code: 'WORKER_NATIVE_OBSERVATION_UNVERIFIED' };
  } });
  const results = await Promise.allSettled([runApproved(f.file, f.options), runApproved(f.file, f.options)]);
  assert.equal(results.filter(item => item.status === 'fulfilled').length, 1);
  assert.equal(candidates, 1);
  assert.equal((await verifySavedReport(path.join(f.root, 'report.json'))).status, 'unverified');
  assert.deepEqual(f.calls, []);
});

test('post-build preflight drift preserves a failed report before candidate dispatch', async t => {
  const f = await fixture(t);
  await f.write();
  const probe = f.options.probe;
  let calls = 0;
  f.options.probe = async () => {
    const result = await probe();
    if (++calls === 2) return { ...result, business: { state: 'changed' } };
    return result;
  };
  f.options.createRun = () => { throw new Error('unexpected candidate'); };
  const result = await runApproved(f.file, f.options);
  assert.equal(result.status, 'unverified');
  assert.equal(JSON.parse(await fs.readFile(result.reportPath)).code, 'WORKER_NATIVE_HOST_PRE_DISPATCH_CHANGED');
  assert.equal(calls, 2);
  assert.deepEqual(f.calls, []);
});

test('source binding includes a reproducible SHA-256', async () => {
  const first = await sourceDigest();
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.equal(await sourceDigest(), first);
});
