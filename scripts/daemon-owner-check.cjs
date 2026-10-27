'use strict';
// Local maintenance helper only: never starts/stops a process, installs a unit or publishes a route.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { Funnel, funnelOptions } = require('../src/funnel.cjs');
const { loadConfig } = require('../src/config.cjs');
const { summarizeFunnelConfig } = require('../src/tailscale.cjs');
const { readProcess, matchesDaemon, safePreferences, funnelCapability } = require('./funnel-trial-check.cjs');
const { healthUrl } = require('./funnel-health-check.cjs');
const execute = promisify(execFile);
const UNIT = 'localbridge-tailscaled.service';
const ACK = 'I_APPROVE_LOCAL_DAEMON_OWNER_REFRESH';
const fail = code => { throw new Error(code); };
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const mark = p => ({ pid: p.pid, bootId: p.bootId, startTicks: p.startTicks, executable: p.executable });
const sameProcess = (a, b) => a.pid === b.pid && a.bootId === b.bootId && a.startTicks === b.startTicks;

async function privateSnapshot(file) {
  const handle = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const st = await handle.stat();
    if (!st.isFile() || st.uid !== process.getuid() || (st.mode & 0o077) || st.nlink !== 1 || st.size > 4096 ||
        await fs.realpath(file) !== file) fail('OWNER_PRIVATE_FILE_INVALID');
    const buffer = Buffer.alloc(4097), { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    if (bytesRead > 4096) fail('OWNER_PRIVATE_FILE_INVALID');
    return { bytes: buffer.subarray(0, bytesRead), ino: st.ino, dev: st.dev };
  } finally { await handle.close(); }
}
function parseOwner(bytes) {
  let owner;
  try { owner = JSON.parse(bytes); } catch { fail('OWNER_RECORD_INVALID'); }
  if (!owner || Object.keys(owner).sort().join(',') !== 'bootId,executable,pid,startTicks' ||
      !Number.isSafeInteger(owner.pid) || owner.pid < 1 || !/^[a-f0-9-]{36}$/.test(owner.bootId || '') ||
      !/^\d+$/.test(owner.startTicks || '') || typeof owner.executable !== 'string') fail('OWNER_RECORD_INVALID');
  return owner;
}
async function inspectUnit() {
  const { stdout } = await execute('systemctl', ['--user', 'show', UNIT,
    '-p', 'ActiveState', '-p', 'SubState', '-p', 'MainPID', '-p', 'InvocationID', '-p', 'ControlGroup'],
  { timeout: 5000, maxBuffer: 8192, encoding: 'utf8' });
  return Object.fromEntries(stdout.trim().split('\n').map(line => {
    const index = line.indexOf('='); return [line.slice(0, index), line.slice(index + 1)];
  }));
}
async function processInGroup(pid, group) {
  return (await fs.readFile(`/proc/${pid}/cgroup`, 'utf8')).split('\n').some(line => line.split(':').slice(2).join(':') === group);
}
async function ownsSocket(pid, socketPath) {
  const rows = (await fs.readFile('/proc/net/unix', 'utf8')).trim().split('\n').slice(1).map(line => line.trim().split(/\s+/));
  const sockets = rows.filter(row => row.slice(7).join(' ') === socketPath && row[3] === '00010000' && row[4] === '0001');
  if (sockets.length !== 1 || !/^\d+$/.test(sockets[0][6])) return false;
  const expected = `socket:[${sockets[0][6]}]`;
  for (const fd of await fs.readdir(`/proc/${pid}/fd`)) {
    try { if (await fs.readlink(`/proc/${pid}/fd/${fd}`) === expected) return true; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return false;
}
async function absent(file) {
  try { await fs.lstat(file); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
  fail('OWNER_EXISTING_LEASE_REVIEW_REQUIRED');
}
async function reviewOwner({ pid, expectedOrigin, executable = process.env.LB_TAILSCALE,
  socketPath = process.env.LB_TAILSCALE_SOCKET, workspaceConfig = process.env.LOCALBRIDGE_CONFIG_PATH,
  refresh = false, ack, expectOwner, expectInvocation, beforeCommit = () => {},
  inspectProcess = readProcess, unitQuery = inspectUnit, inGroup = processInGroup, socketOwner = ownsSocket, run } = {}) {
  const report = { changesApplied: false, readyForHandover: false, authorizationGranted: false, checks: [] };
  let lease, leaseIdentity, temporary, temporaryIdentity, ownerFile, reserved = false, funnel;
  const check = (name, passed, code) => { report.checks.push({ name, passed: !!passed }); if (!passed) fail(code); };
  try {
    if (!Number.isSafeInteger(pid) || pid < 1) fail('OWNER_OPTIONS_INVALID');
    healthUrl(expectedOrigin);
    if (refresh && (ack !== ACK || !/^[a-f0-9]{64}$/.test(expectOwner || '') ||
        !/^[a-f0-9]{32}$/.test(expectInvocation || ''))) fail('OWNER_REFRESH_CONFIRMATION_REQUIRED');
    const workspaces = await loadConfig(workspaceConfig);
    const options = await funnelOptions({ executable, socketPath, workspaceRoots: workspaces.map(w => w.root) });
    const dir = path.dirname(options.socketPath), daemon = path.join(path.dirname(options.executable), 'tailscaled');
    const binary = await fs.lstat(daemon);
    check('trusted-daemon', binary.isFile() && !binary.isSymbolicLink() && binary.uid === process.getuid() &&
      !(binary.mode & 0o077) && !!(binary.mode & 0o100) && await fs.realpath(daemon) === daemon, 'OWNER_DAEMON_UNVERIFIED');
    const state = await fs.lstat(path.join(dir, 'tailscaled.state'));
    check('private-state', state.isFile() && !state.isSymbolicLink() && state.uid === process.getuid() &&
      !(state.mode & 0o077) && state.nlink === 1, 'OWNER_PRIVATE_FILE_INVALID');
    ownerFile = path.join(dir, 'daemon-owner.json');
    const original = await privateSnapshot(ownerFile), old = parseOwner(original.bytes);
    check('known-owner-path', old.executable === daemon, 'OWNER_RECORD_INVALID');
    report.ownerSha256 = hash(original.bytes);
    const current = await inspectProcess(pid), candidate = mark(current);
    const expected = { daemon, dir, socketPath: options.socketPath };
    const unit = await unitQuery();
    const verifyProcess = async () => {
      const now = await inspectProcess(pid), u = await unitQuery();
      return sameProcess(candidate, now) && matchesDaemon(candidate, now, expected) &&
        u.ActiveState === 'active' && u.SubState === 'running' && u.MainPID === String(pid) &&
        /^[a-f0-9]{32}$/.test(u.InvocationID || '') && u.InvocationID === unit.InvocationID &&
        typeof u.ControlGroup === 'string' && u.ControlGroup.startsWith('/') &&
        u.ControlGroup.endsWith('/' + UNIT) && u.ControlGroup === unit.ControlGroup &&
        await inGroup(pid, u.ControlGroup) && await socketOwner(pid, options.socketPath);
    };
    check('managed-process-and-socket', await verifyProcess(), 'OWNER_MANAGED_PROCESS_UNVERIFIED');
    report.candidate = { pid, bootId: candidate.bootId, startTicks: candidate.startTicks, invocationId: unit.InvocationID };
    const verifyOldGone = async () => {
      // A previous-boot PID cannot identify a live old process; do not follow a reused PID.
      if (old.bootId !== candidate.bootId || sameProcess(old, candidate)) return;
      let previous;
      try { previous = await inspectProcess(old.pid); }
      catch (error) { if (['ENOENT', 'ESRCH'].includes(error.code)) return; throw error; }
      if (sameProcess(old, previous)) fail('OWNER_PREVIOUS_PROCESS_ACTIVE');
    };
    await verifyOldGone();
    const leasePath = path.join(dir, 'localbridge-funnel.lock');
    await absent(leasePath);
    funnel = new Funnel(() => {}, { ...options, run, workspaceRoots: workspaces.map(w => w.root) });
    const verifyEndpoint = async () => {
      const status = await funnel.query(['status', '--json']);
      check('same-online-node', status?.BackendState === 'Running' && status.Self?.Online === true &&
        'https://' + String(status.Self.DNSName || '').replace(/\.$/, '').toLowerCase() === expectedOrigin &&
        funnelCapability(status.Self), 'OWNER_NODE_UNVERIFIED');
      check('safe-preferences', safePreferences(await funnel.query(['debug', 'prefs'])), 'OWNER_NETWORK_UNVERIFIED');
      const rules = summarizeFunnelConfig(await funnel.query(['funnel', 'status', '--json']));
      check('no-serve-or-funnel', rules.funnelState === 'none' && !rules.configurationPresent, 'OWNER_ROUTES_PRESENT_OR_UNKNOWN');
    };
    const verifyFile = async () => {
      const now = await privateSnapshot(ownerFile);
      check('owner-record-unchanged', now.ino === original.ino && now.dev === original.dev &&
        now.bytes.equals(original.bytes), 'OWNER_RECORD_CHANGED');
    };
    await verifyEndpoint(); await verifyFile();
    check('process-rechecked', await verifyProcess(), 'OWNER_PROCESS_CHANGED');
    report.alreadyCurrent = sameProcess(old, candidate);
    if (!refresh) {
      await absent(leasePath);
      report.readyForHandover = true; report.code = 'OWNER_REVIEW_READY'; return report;
    }
    check('review-bound-to-current-state', expectOwner === report.ownerSha256 && expectInvocation === unit.InvocationID,
      'OWNER_REVIEW_STALE');
    if (report.alreadyCurrent) { report.readyForHandover = true; report.code = 'OWNER_ALREADY_CURRENT'; return report; }
    // Cooperate with the existing Funnel publisher via its exclusive lease; no route is created.
    const own = await readProcess(process.pid);
    lease = { version: 1, nonce: crypto.randomUUID(), owner: { pid: own.pid, bootId: own.bootId, startTicks: own.startTicks },
      child: null, foregroundId: null };
    const leaseHandle = await fs.open(leasePath, 'wx', 0o600);
    reserved = true;
    try {
      const st = await leaseHandle.stat(); leaseIdentity = { ino: st.ino, dev: st.dev };
      await leaseHandle.writeFile(JSON.stringify(lease));
    } finally { await leaseHandle.close(); }
    const verifyLease = async () => {
      const st = await privateSnapshot(leasePath);
      if (st.ino !== leaseIdentity.ino || st.dev !== leaseIdentity.dev || st.bytes.toString() !== JSON.stringify(lease)) fail('OWNER_LEASE_CHANGED');
    };
    await verifyOldGone(); await verifyEndpoint(); await verifyFile();
    check('process-before-write', await verifyProcess(), 'OWNER_PROCESS_CHANGED');
    temporary = path.join(dir, '.daemon-owner-' + crypto.randomUUID() + '.tmp');
    const handle = await fs.open(temporary, 'wx', 0o600);
    try {
      const st = await handle.stat(); temporaryIdentity = { ino: st.ino, dev: st.dev };
      await handle.writeFile(JSON.stringify(candidate) + '\n'); await handle.sync();
    } finally { await handle.close(); }
    await verifyFile(); await verifyLease();
    const staged = await privateSnapshot(temporary);
    check('staged-record-unchanged', staged.ino === temporaryIdentity.ino && staged.dev === temporaryIdentity.dev &&
      staged.bytes.toString() === JSON.stringify(candidate) + '\n', 'OWNER_TEMP_CHANGED');
    await beforeCommit();
    await fs.rename(temporary, ownerFile); temporary = null;
    report.changesApplied = true;
    const directory = await fs.open(dir, 'r');
    try { await directory.sync(); } finally { await directory.close(); }
    report.readyForHandover = true; report.code = 'OWNER_RECORD_REFRESHED';
  } catch (error) {
    report.readyForHandover = false;
    report.code = /^(OWNER|FUNNEL)_[A-Z_]+$/.test(error.message || '') ? error.message : 'OWNER_REVIEW_UNAVAILABLE';
  } finally {
    if (temporary) {
      try {
        const st = await fs.lstat(temporary);
        if (!temporaryIdentity || st.ino !== temporaryIdentity.ino || st.dev !== temporaryIdentity.dev) fail('OWNER_TEMP_CHANGED');
        await fs.unlink(temporary);
      } catch (error) {
        if (error.code !== 'ENOENT') { report.readyForHandover = false; report.code = 'OWNER_TEMP_CLEANUP_UNVERIFIED'; }
      }
    }
    if (reserved) {
      try {
        const leasePath = path.join(path.dirname(ownerFile), 'localbridge-funnel.lock');
        const snapshot = await privateSnapshot(leasePath);
        if (!leaseIdentity || snapshot.ino !== leaseIdentity.ino || snapshot.dev !== leaseIdentity.dev ||
            snapshot.bytes.toString() !== JSON.stringify(lease)) fail('OWNER_LEASE_CHANGED');
        await fs.unlink(leasePath);
        report.reservationReleased = true;
      } catch {
        report.reservationReleased = false; report.readyForHandover = false; report.code = 'OWNER_LEASE_CLEANUP_UNVERIFIED';
      }
    }
  }
  return report;
}
if (require.main === module) {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log('Local-only daemon owner review; never starts/stops services or opens public access.');
    console.log('--check --pid N --origin https://<node>.<tailnet>.ts.net');
    console.log('--refresh --pid N --origin ORIGIN --expect-owner SHA256 --expect-invocation ID');
    console.log('Refresh additionally requires LOCALBRIDGE_DAEMON_OWNER_ACK=' + ACK + '; use only in an approved maintenance window.');
  } else (async () => {
    const args = process.argv.slice(2), mode = args.shift(), values = {};
    if (!['--check', '--refresh'].includes(mode) || args.length % 2) fail('OWNER_OPTIONS_INVALID');
    for (let i = 0; i < args.length; i += 2) {
      if (!['--pid', '--origin', '--expect-owner', '--expect-invocation'].includes(args[i]) || Object.hasOwn(values, args[i])) fail('OWNER_OPTIONS_INVALID');
      values[args[i]] = args[i + 1];
    }
    if (!/^[1-9]\d*$/.test(values['--pid'] || '') || (mode === '--check' && Object.keys(values).length !== 2)) fail('OWNER_OPTIONS_INVALID');
    return reviewOwner({ pid: Number(values['--pid']), expectedOrigin: values['--origin'], refresh: mode === '--refresh',
      ack: process.env.LOCALBRIDGE_DAEMON_OWNER_ACK, expectOwner: values['--expect-owner'], expectInvocation: values['--expect-invocation'] });
  })().then(report => { console.log(JSON.stringify(report, null, 2)); if (!report.readyForHandover) process.exitCode = 1; })
    .catch(() => { console.error('OWNER_OPTIONS_REFUSED: use --help; no service or network changes applied.'); process.exitCode = 2; });
}
module.exports = { reviewOwner, privateSnapshot, parseOwner, inspectUnit, processInGroup, ownsSocket, UNIT, ACK };
