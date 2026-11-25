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
const { checkTrial, matchesDaemon, readProcess, snapshotTrialSources, safePreferences, funnelCapability } = require('../scripts/funnel-trial-check.cjs');

const origin = 'https://fixture.tail.ts.net';
async function fixture(t) {
  // LB_TEMP_EXCEPTION: credentials/socket fixture must remain in the masked LocalBridge state root; t.after cleans it.
  const dir = await mkTempDir('.lb-state-fixture-', { location: 'credential-state' });
  const root = await mkTempDir('.lb-trial-check-');
  const executable = path.join(dir, 'tailscale'), daemon = path.join(dir, 'tailscaled'), socketPath = path.join(dir, 'tailscaled.sock');
  for (const file of [executable, daemon]) await fs.writeFile(file, '#!/bin/sh\nexit 1\n', { mode: 0o700 });
  await fs.writeFile(path.join(dir, 'tailscaled.state'), 'PRIVATE_STATE', { mode: 0o600 });
  const owner = { pid: 4321, bootId: crypto.randomUUID(), startTicks: '1234', executable: daemon };
  await fs.writeFile(path.join(dir, 'daemon-owner.json'), JSON.stringify(owner), { mode: 0o600 });
  const current = { ...owner, uid: process.getuid(), argv: [daemon, '--tun=userspace-networking', '--statedir=' + dir,
    '--state=' + path.join(dir, 'tailscaled.state'), '--socket=' + socketPath, '--port=0', '--no-logs-no-support', '--syspolicy-file='] };
  const workspaceConfig = path.join(dir, 'workspaces.json');
  await fs.writeFile(workspaceConfig, JSON.stringify({ version: 2, workspaces: [{ id: crypto.randomUUID(),
    name: 'PRIVATE_WORKSPACE', root, token: 'a'.repeat(64), enabled: false, write: false, commands: false, shell: false, desktop: false }] }), { mode: 0o600 });
  const server = net.createServer();
  await new Promise(resolve => server.listen(socketPath, resolve)); await fs.chmod(socketPath, 0o600);
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await fs.rm(dir, { recursive: true }); await fs.rm(root, { recursive: true }); });
  const f = { dir, root, current, owner, calls: [], routes: {}, status: { BackendState: 'Running',
    Self: { Online: true, DNSName: 'fixture.tail.ts.net.', CapMap: { 'https://tailscale.com/cap/funnel': [] } } },
  prefs: { CorpDNS: false, RouteAll: false, RunSSH: false, ExitNodeID: '', ExitNodeIP: '', AdvertiseRoutes: null } };
  f.options = { executable, socketPath, workspaceConfig, expectedOrigin: origin, inspectProcess: async () => f.current,
    run: async (_exe, args) => {
      f.calls.push(args.slice(1));
      return { stdout: JSON.stringify(args.includes('funnel') ? f.routes : args.includes('prefs') ? f.prefs : f.status) };
    } };
  return f;
}

test('trial review validates an existing private daemon using only read-only queries and preserves all files', async t => {
  const f = await fixture(t), before = await fs.readdir(f.dir);
  const report = await checkTrial(f.options);
  assert.equal(report.readyForTrialReview, true, JSON.stringify(report));
  assert.equal(report.authorizationGranted, false); assert.equal(report.changesApplied, false);
  assert.ok(report.checks.every(c => c.passed));
  assert.deepEqual(f.calls, [['status', '--json'], ['funnel', 'status', '--json'], ['debug', 'prefs'], ['status', '--json']]);
  assert.deepEqual(await fs.readdir(f.dir), before);
  assert.equal(await fs.readFile(path.join(f.dir, 'tailscaled.state'), 'utf8'), 'PRIVATE_STATE');
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_|fixture\.tail|4321|1234|workspaces\.json/);
  assert.equal(Object.keys(report.provenance.files).length, 3);
});

test('daemon marks require current boot, start tick, UID, trusted executable and exact isolated arguments', async t => {
  const f = await fixture(t), expected = { daemon: f.owner.executable, dir: f.dir, socketPath: f.options.socketPath };
  assert.equal(matchesDaemon(f.owner, f.current, expected), true);
  for (const change of [{ pid: 9999 }, { bootId: crypto.randomUUID() }, { startTicks: '999' },
    { uid: process.getuid() + 1 }, { executable: '/PRIVATE_OTHER_DAEMON' },
    { argv: [...f.current.argv, '--accept-dns=true'] }, { argv: f.current.argv.filter(arg => !arg.startsWith('--state=')) }]) {
    const current = { ...f.current, ...change };
    assert.equal(matchesDaemon(f.owner, current, expected), false);
    f.options.inspectProcess = async () => current;
    const report = await checkTrial(f.options);
    assert.equal(report.code, 'TRIAL_DAEMON_OWNER_UNVERIFIED'); assert.equal(f.calls.length, 0);
  }
  for (const owner of [{ ...f.owner, bootId: '' }, { ...f.owner, startTicks: '' }, { ...f.owner, pid: -1 }])
    assert.equal(matchesDaemon(owner, f.current, expected), false);
});

test('trial review rejects changed preferences, identity, capability, existing rules and any lease without repair', async t => {
  const f = await fixture(t);
  f.prefs.CorpDNS = true;
  assert.equal((await checkTrial(f.options)).code, 'TRIAL_NETWORK_PREFERENCES_UNVERIFIED');
  f.prefs.CorpDNS = false; f.status.Self.CapMap = {};
  assert.equal((await checkTrial(f.options)).code, 'TRIAL_FUNNEL_CAPABILITY_UNVERIFIED');
  f.status.Self.CapMap = { 'https://tailscale.com/cap/funnel': [] }; f.status.Self.DNSName = 'other.tail.ts.net';
  assert.equal((await checkTrial(f.options)).code, 'TRIAL_NODE_IDENTITY_CHANGED');
  f.status.Self.DNSName = 'fixture.tail.ts.net'; f.routes = { Web: { PRIVATE_ROUTE: {} } };
  assert.equal((await checkTrial(f.options)).code, 'FUNNEL_EXISTING_OR_UNKNOWN_CONFIG');
  f.routes = {};
  const lock = path.join(f.dir, 'localbridge-funnel.lock');
  await fs.writeFile(lock, 'PRIVATE_OLD_OWNER', { mode: 0o600 });
  const count = f.calls.length;
  assert.equal((await checkTrial(f.options)).code, 'TRIAL_EXISTING_LEASE_REVIEW_REQUIRED');
  assert.equal(f.calls.length, count); assert.equal(await fs.readFile(lock, 'utf8'), 'PRIVATE_OLD_OWNER');
  for (const change of [{ RouteAll: true }, { RunSSH: true }, { ExitNodeID: 'PRIVATE_EXIT' },
    { ExitNodeIP: 'PRIVATE_IP' }, { AdvertiseRoutes: ['PRIVATE_ROUTE'] }, { AdvertiseRoutes: undefined }])
    assert.equal(safePreferences({ ...f.prefs, ...change }), false);
});

test('trial review rejects unsafe state, stale identity and command failures without leaking raw data', async t => {
  const f = await fixture(t), ownerPath = path.join(f.dir, 'daemon-owner.json');
  await fs.chmod(ownerPath, 0o644);
  assert.equal((await checkTrial(f.options)).code, 'TRIAL_PRIVATE_STATE_INVALID');
  await fs.chmod(ownerPath, 0o600);
  let inspected = 0;
  f.options.inspectProcess = async () => ++inspected === 1 ? f.current : { ...f.current, startTicks: '999' };
  assert.equal((await checkTrial(f.options)).code, 'TRIAL_DAEMON_IDENTITY_CHANGED');
  f.options.inspectProcess = async () => f.current;
  f.options.run = async () => { throw new Error('PRIVATE_TOKEN https://private/login'); };
  const report = await checkTrial(f.options);
  assert.equal(report.code, 'FUNNEL_QUERY_UNAVAILABLE'); assert.doesNotMatch(JSON.stringify(report), /PRIVATE_|private\/login/);
  const state = path.join(f.dir, 'tailscaled.state');
  await fs.unlink(state); await fs.symlink(ownerPath, state);
  assert.equal((await checkTrial(f.options)).code, 'TRIAL_PRIVATE_STATE_INVALID');
});

test('trial provenance hashes all diagnostic scripts and real process marks reflect this process', async t => {
  const root = await mkTempDir('.lb-trial-sources-');
  t.after(() => fs.rm(root, { recursive: true }));
  await fs.mkdir(path.join(root, 'scripts'));
  const files = ['funnel-trial.cjs', 'funnel-health-check.cjs', 'funnel-trial-check.cjs'];
  for (const name of files) await fs.writeFile(path.join(root, 'scripts', name), name);
  const before = await snapshotTrialSources(root);
  await fs.writeFile(path.join(root, 'scripts/funnel-health-check.cjs'), 'changed');
  const after = await snapshotTrialSources(root);
  assert.notEqual(before.files['scripts/funnel-health-check.cjs'], after.files['scripts/funnel-health-check.cjs']);
  assert.equal(before.files['scripts/funnel-trial.cjs'], after.files['scripts/funnel-trial.cjs']);
  for (const hash of Object.values(after.files)) assert.match(hash, /^[a-f0-9]{64}$/);
  const current = await readProcess(process.pid);
  assert.equal(current.pid, process.pid); assert.equal(current.uid, process.getuid());
  assert.match(current.startTicks, /^\d+$/); assert.match(current.bootId, /^[a-f0-9-]{36}$/);
  assert.ok(current.argv.length > 0);
});

test('trial review recognizes exact Funnel capability fields including actual 1.104.1 short names', () => {
  for (const name of ['funnel', 'https://tailscale.com/cap/funnel']) {
    assert.equal(funnelCapability({ CapMap: { [name]: [] } }), true);
    assert.equal(funnelCapability({ Capabilities: [name] }), true);
  }
  for (const value of [undefined, {}, { CapMap: { PRIVATE_funnel: [] } }, { Capabilities: ['not-funnel'] },
    { CapMap: { funnel: false } }, { Capabilities: 'funnel' }]) assert.equal(funnelCapability(value), false);
});

test('trial review CLI help and invalid arguments do not launch or expose supplied secrets', async () => {
  const exec = promisify(execFile), file = path.resolve(__dirname, '../scripts/funnel-trial-check.cjs');
  assert.match((await exec(process.execPath, [file, '--help'])).stdout, /Read-only/);
  for (const args of [['--run', 'PRIVATE_TOKEN'], ['--origin', origin + '/mcp/PRIVATE_TOKEN']]) {
    try { await exec(process.execPath, [file, ...args]); assert.fail('must refuse'); }
    catch (error) { assert.ok([1, 2].includes(error.code)); assert.doesNotMatch(error.stdout + error.stderr, /PRIVATE_TOKEN/); }
  }
});
