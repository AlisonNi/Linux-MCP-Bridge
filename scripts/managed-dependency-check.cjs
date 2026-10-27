'use strict';
// Fixed-target local maintenance. --check is read-only; --run additionally needs a reviewed snapshot and absolute window.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { performance } = require('node:perf_hooks');
const { setTimeout: delay } = require('node:timers/promises');
const { readProcess } = require('./funnel-trial-check.cjs');
const { reviewOwner, ACK: OWNER_ACK, UNIT, privateSnapshot } = require('./daemon-owner-check.cjs');
const { healthUrl } = require('./funnel-health-check.cjs');
const { defaultPath } = require('../src/config.cjs');
const { runDependencyCheck, cgroupEmpty, ACK: SYNTHETIC_ACK } = require('./dependency-check.cjs');
const execute = promisify(execFile);
const ACK = 'I_APPROVE_ONE_PRIVATE_MANAGED_DAEMON_INTERRUPTION';
const fail = code => { throw new Error(code); };
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const digest = value => sha(JSON.stringify(value));
const validDigest = value => /^[a-f0-9]{64}$/.test(value || '');
async function queryUnit(unit, command = execute) {
  if (![UNIT, 'localbridge.service'].includes(unit)) fail('DEPENDENCY_FIXED_TARGET_REQUIRED');
  const args = ['--user', 'show', unit];
  for (const name of ['LoadState', 'ActiveState', 'SubState', 'MainPID', 'InvocationID', 'ControlGroup', 'FragmentPath',
    'DropInPaths', 'Restart', 'KillMode', 'NoNewPrivileges', 'UnitFileState']) args.push('-p', name);
  let stdout;
  try { ({ stdout } = await command('systemctl', args, { timeout: 5000, maxBuffer: 16384, encoding: 'utf8' })); }
  catch (error) {
    if (unit !== 'localbridge.service' || error.code !== 1 || typeof error.stdout !== 'string' ||
        !error.stdout.split('\n').includes('LoadState=not-found')) fail('DEPENDENCY_UNIT_STATE_UNAVAILABLE');
    stdout = error.stdout;
  }
  const values = Object.fromEntries(stdout.trim().split('\n').filter(x => x.includes('=')).map(x => {
    const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)];
  }));
  if (!values.LoadState || !values.ActiveState || !/^\d+$/.test(values.MainPID || '')) fail('DEPENDENCY_UNIT_STATE_UNAVAILABLE');
  return values;
}
async function privateHash(file, maximum, optional = false) {
  let handle;
  try {
    handle = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const st = await handle.stat();
    if (!st.isFile() || st.uid !== process.getuid() || st.mode & 0o077 || st.nlink !== 1 || st.size > maximum || await fs.realpath(file) !== file)
      fail('DEPENDENCY_PRIVATE_INPUT_INVALID');
    const buffer = Buffer.alloc(maximum + 1), { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    if (bytesRead > maximum) fail('DEPENDENCY_PRIVATE_INPUT_INVALID');
    return sha(buffer.subarray(0, bytesRead));
  } catch (error) { if (optional && error.code === 'ENOENT') return null; throw error; }
  finally { await handle?.close(); }
}
async function businessPortsClosed() {
  for (const port of [6793, 18793, 18794]) {
    const closed = await new Promise(resolve => {
      const socket = net.connect({ host: '127.0.0.1', port });
      let done = false;
      const finish = value => { if (done) return; done = true; socket.destroy(); resolve(value); };
      socket.setTimeout(300, () => finish(false)); socket.once('connect', () => finish(false));
      socket.once('error', error => finish(error.code === 'ECONNREFUSED'));
    });
    if (!closed) return false;
  }
  return true;
}
function managedPolicy(unit, unitPath, installedHash, templateHash) {
  return unit.LoadState === 'loaded' && unit.ActiveState === 'active' && unit.SubState === 'running' &&
    /^[1-9]\d*$/.test(unit.MainPID || '') && /^[a-f0-9]{32}$/.test(unit.InvocationID || '') &&
    unit.FragmentPath === unitPath && unit.DropInPaths === '' && unit.Restart === 'no' &&
    unit.KillMode === 'control-group' && unit.NoNewPrivileges === 'yes' && unit.UnitFileState === 'static' &&
    installedHash === templateHash && validDigest(installedHash);
}
async function environmentHash(command) {
  const result = await command('systemctl', ['--user', 'show-environment'], { timeout: 5000, maxBuffer: 65536, encoding: 'utf8' });
  return sha(result.stdout.split('\n').filter(Boolean).sort().join('\n'));
}
async function networkFingerprint(command) {
  const routes = await command('ip', ['-j', 'route', 'show', 'table', 'all'], { timeout: 5000, maxBuffer: 65536, encoding: 'utf8' });
  let rules;
  try { rules = { verified: true, sha256: sha((await command('ip', ['-j', 'rule', 'show'], { timeout: 5000, maxBuffer: 65536, encoding: 'utf8' })).stdout) }; }
  catch (error) {
    if (typeof error.stderr !== 'string' || !error.stderr.includes('Operation not supported')) fail('DEPENDENCY_NETWORK_STATE_UNAVAILABLE');
    rules = { verified: false, code: 'KERNEL_POLICY_RULE_QUERY_UNSUPPORTED' };
  }
  return { routesSha256: sha(routes.stdout), resolvSha256: sha(await fs.readFile('/etc/resolv.conf')), rules };
}
async function binaryMarks(executable) {
  const files = [await fs.realpath(executable), path.join(path.dirname(await fs.realpath(executable)), 'tailscaled'), process.execPath];
  const marks = [];
  for (const file of files) {
    const st = await fs.lstat(file);
    if (!st.isFile() || st.isSymbolicLink() || st.mode & 0o022 || ![0, process.getuid()].includes(st.uid)) fail('DEPENDENCY_BINARY_UNVERIFIED');
    marks.push({ file, dev: st.dev, ino: st.ino, size: st.size, mtimeMs: st.mtimeMs, ctimeMs: st.ctimeMs });
  }
  return marks;
}
async function inspectBaseline({ expectedOrigin, executable = process.env.LB_TAILSCALE, socketPath = process.env.LB_TAILSCALE_SOCKET,
  workspaceConfig = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath(), command = execute,
  unitQuery = unit => queryUnit(unit, command), ownerReview = reviewOwner, portsClosed = businessPortsClosed } = {}) {
  healthUrl(expectedOrigin);
  const home = os.homedir(), root = path.resolve(__dirname, '..'), unitPath = path.join(home, '.config/systemd/user', UNIT);
  const unit = await unitQuery(UNIT), business = await unitQuery('localbridge.service');
  if (business.ActiveState !== 'inactive' || business.MainPID !== '0' || !await portsClosed()) fail('DEPENDENCY_BUSINESS_ACTIVE_OR_UNKNOWN');
  const unitHash = await privateHash(unitPath, 16384), templateHash = sha(await fs.readFile(path.join(root, 'docs/examples/systemd/localbridge-tailscaled.service.example')));
  if (!managedPolicy(unit, unitPath, unitHash, templateHash)) fail('DEPENDENCY_MANAGED_POLICY_UNVERIFIED');
  const owner = await ownerReview({ pid: Number(unit.MainPID), expectedOrigin, executable, socketPath, workspaceConfig,
    unitQuery: () => unitQuery(UNIT) });
  if (!owner.readyForHandover || owner.alreadyCurrent !== true || owner.candidate?.invocationId !== unit.InvocationID)
    fail('DEPENDENCY_OWNER_OR_ENDPOINT_UNVERIFIED');
  const files = {};
  for (const name of ['scripts/dependency-check.cjs', 'scripts/managed-dependency-check.cjs', 'scripts/daemon-owner-check.cjs',
    'scripts/daemon-socket-ready.cjs', 'test/fixtures/dependency-service.cjs', 'package.json']) files[name] = sha(await fs.readFile(path.join(root, name)));
  const linger = (await command('loginctl', ['show-user', String(process.getuid()), '-p', 'Linger', '--value'],
    { timeout: 5000, maxBuffer: 1024, encoding: 'utf8' })).stdout.trim();
  if (!['yes', 'no'].includes(linger)) fail('DEPENDENCY_LINGER_UNKNOWN');
  return { unit, candidate: owner.candidate, ownerSha256: owner.ownerSha256,
    invariants: { expectedOrigin, executable, socketPath, workspaceConfig, unitHash, templateHash,
      configHash: await privateHash(workspaceConfig, 128 * 1024), businessUnitHash: await privateHash(path.join(home, '.config/systemd/user/localbridge.service'), 16384, true),
      linger, files, managerEnvironmentHash: await environmentHash(command), network: await networkFingerprint(command), binaries: await binaryMarks(executable) } };
}
function validateWindow(until, now, reserveMs = 0) {
  const deadline = Date.parse(until);
  if (!Number.isFinite(deadline) || new Date(deadline).toISOString() !== until || deadline - now <= reserveMs || deadline - now > 600000)
    fail('DEPENDENCY_MAINTENANCE_WINDOW_INVALID');
  return deadline;
}
async function verifyStoppedInputs(original, command) {
  const inv = original.invariants, root = path.resolve(__dirname, '..');
  if (await privateHash(original.unit.FragmentPath, 16384) !== inv.unitHash ||
      sha(await fs.readFile(path.join(root, 'docs/examples/systemd/localbridge-tailscaled.service.example'))) !== inv.templateHash ||
      await privateHash(inv.workspaceConfig, 128 * 1024) !== inv.configHash ||
      await privateHash(path.join(os.homedir(), '.config/systemd/user/localbridge.service'), 16384, true) !== inv.businessUnitHash ||
      sha((await privateSnapshot(path.join(path.dirname(inv.socketPath), 'daemon-owner.json'))).bytes) !== original.ownerSha256)
    fail('DEPENDENCY_BASELINE_CHANGED');
  for (const [name, value] of Object.entries(inv.files)) if (sha(await fs.readFile(path.join(root, name))) !== value) fail('DEPENDENCY_BASELINE_CHANGED');
  const linger = (await command('loginctl', ['show-user', String(process.getuid()), '-p', 'Linger', '--value'],
    { timeout: 5000, maxBuffer: 1024, encoding: 'utf8' })).stdout.trim();
  if (linger !== inv.linger || await environmentHash(command) !== inv.managerEnvironmentHash ||
      digest(await networkFingerprint(command)) !== digest(inv.network) || digest(await binaryMarks(inv.executable)) !== digest(inv.binaries))
    fail('DEPENDENCY_BASELINE_CHANGED');
}
async function createManagedLifecycle({ ack, until, expectReview, settings = {}, now = Date.now, capture = inspectBaseline,
  command = execute, unitQuery = unit => queryUnit(unit, command), emptyGroup = cgroupEmpty, ownerReview = reviewOwner,
  stoppedInputs = verifyStoppedInputs, monotonic = () => performance.now(), pause = delay } = {}) {
  if (ack !== ACK || !validDigest(expectReview)) fail('DEPENDENCY_MANAGED_CONFIRMATION_REQUIRED');
  const started = now(), monoStart = monotonic(), deadline = validateWindow(until, started, 90000), original = await capture(settings);
  if (digest(original) !== expectReview) fail('DEPENDENCY_REVIEW_STALE');
  let stopAttempts = 0, startAttempts = 0, recovered = false, finished = false, lockReleased = false;
  const ownerReadiness = { attempts: 0, lastCode: null };
  const lockPath = path.join(path.dirname(original.invariants.socketPath), 'managed-dependency-maintenance.lock');
  const controller = await readProcess(process.pid);
  const lockBytes = JSON.stringify({ version: 1, nonce: crypto.randomUUID(), owner: { pid: controller.pid, bootId: controller.bootId, startTicks: controller.startTicks }, until });
  let lockIdentity;
  const handle = await fs.open(lockPath, 'wx', 0o600).catch(() => fail('DEPENDENCY_MAINTENANCE_LOCK_UNAVAILABLE'));
  try { const st = await handle.stat(); lockIdentity = { ino: st.ino, dev: st.dev }; await handle.writeFile(lockBytes); await handle.sync(); }
  catch { await handle.close(); fail('DEPENDENCY_MAINTENANCE_LOCK_UNVERIFIED'); }
  await handle.close();
  const release = async () => {
    const st = await privateSnapshot(lockPath);
    if (st.ino !== lockIdentity.ino || st.dev !== lockIdentity.dev || st.bytes.toString() !== lockBytes) fail('DEPENDENCY_MAINTENANCE_LOCK_CHANGED');
    await fs.unlink(lockPath); lockReleased = true;
  };
  const window = reserve => {
    if (finished || Math.min(deadline - now(), deadline - started - (monotonic() - monoStart)) <= reserve) fail('DEPENDENCY_MAINTENANCE_WINDOW_EXPIRED');
  };
  const same = current => digest(current) === expectReview;
  const recheck = async () => {
    window(0); const current = await capture(settings);
    if (!same(current)) fail('DEPENDENCY_BASELINE_CHANGED');
    return current;
  };
  const inactive = state => state.LoadState === 'loaded' && state.ActiveState === 'inactive' && state.MainPID === '0' &&
    ['FragmentPath', 'DropInPaths', 'Restart', 'KillMode', 'NoNewPrivileges', 'UnitFileState'].every(key => state[key] === original.unit[key]);
  const restore = async () => {
    if (!stopAttempts || startAttempts) fail('DEPENDENCY_RECOVERY_ALREADY_ATTEMPTED');
    window(0);
    const state = await unitQuery(UNIT);
    if (!inactive(state) || !await emptyGroup(original.unit.ControlGroup)) fail('DEPENDENCY_STOP_UNVERIFIED');
    await stoppedInputs(original, command); window(45000);
    startAttempts++;
    await command('systemctl', ['--user', 'start', UNIT], { timeout: 35000, maxBuffer: 8192, encoding: 'utf8' });
    window(0);
    const next = await unitQuery(UNIT);
    if (next.InvocationID === original.unit.InvocationID ||
        !managedPolicy(next, original.unit.FragmentPath, original.invariants.unitHash, original.invariants.templateHash))
      fail('DEPENDENCY_RECOVERY_UNVERIFIED');
    // systemd active/socket ready does not imply the Tailscale backend is online yet.
    // Poll only the read-only review; never start the service again or extend the original window.
    let review;
    const readinessStarted = monotonic();
    for (let attempt = 0; attempt < 16; attempt++) {
      window(0);
      const state = await unitQuery(UNIT);
      if (state.InvocationID !== next.InvocationID || state.MainPID !== next.MainPID ||
          !managedPolicy(state, original.unit.FragmentPath, original.invariants.unitHash, original.invariants.templateHash))
        fail('DEPENDENCY_RECOVERY_UNVERIFIED');
      review = await ownerReview({ ...settings, pid: Number(next.MainPID) });
      ownerReadiness.attempts++;
      ownerReadiness.lastCode = /^OWNER_[A-Z_]+$/.test(review.code || '') ? review.code : 'OWNER_REVIEW_UNAVAILABLE';
      window(0);
      if (review.candidate && review.candidate.invocationId !== next.InvocationID) fail('DEPENDENCY_RECOVERY_UNVERIFIED');
      if (review.readyForHandover) break;
      if (review.code !== 'OWNER_NODE_UNVERIFIED' || attempt === 15 || monotonic() - readinessStarted >= 15000)
        fail('DEPENDENCY_RECOVERED_OWNER_UNVERIFIED');
      await pause(1000);
      window(0);
      if (monotonic() - readinessStarted >= 15000) fail('DEPENDENCY_RECOVERED_OWNER_UNVERIFIED');
    }
    const refreshed = await ownerReview({ ...settings, pid: Number(next.MainPID), refresh: true, ack: OWNER_ACK,
      expectOwner: review.ownerSha256, expectInvocation: review.candidate.invocationId, beforeCommit: () => {
        try { window(0); } catch { throw new Error('OWNER_REFRESH_WINDOW_EXPIRED'); }
      } });
    if (!refreshed.readyForHandover || !refreshed.reservationReleased) fail('DEPENDENCY_OWNER_REFRESH_UNVERIFIED');
    const current = await capture(settings);
    if (digest(current.invariants) !== digest(original.invariants)) fail('DEPENDENCY_BASELINE_CHANGED');
    recovered = true;
  };
  return { unit: UNIT,
    bind: recheck,
    status: async () => {
      const state = await unitQuery(UNIT);
      return { stopAttempts, startAttempts, restored: recovered, ownerReadiness: { ...ownerReadiness }, maintenanceLockReleased: lockReleased, parentState: state.ActiveState === 'active' ? 'active-unverified' : state.ActiveState, deadline: until };
    },
    stop: async () => {
      if (stopAttempts) fail('DEPENDENCY_INTERRUPTION_ALREADY_ATTEMPTED');
      window(90000); await recheck(); window(90000); stopAttempts++;
      await command('systemctl', ['--user', 'stop', UNIT], { timeout: 20000, maxBuffer: 8192, encoding: 'utf8' });
      if (!inactive(await unitQuery(UNIT)) || !await emptyGroup(original.unit.ControlGroup)) fail('DEPENDENCY_STOP_UNVERIFIED');
    }, restore,
    finish: async () => {
      if (finished) fail('DEPENDENCY_MAINTENANCE_ALREADY_FINISHED');
      try {
        if (stopAttempts && !startAttempts) {
          const current = await unitQuery(UNIT);
          if (inactive(current)) await restore();
          else if (current.InvocationID !== original.unit.InvocationID || current.ActiveState !== 'active') fail('DEPENDENCY_PARENT_STATE_UNKNOWN');
        }
        const current = await capture(settings);
        if (digest(current.invariants) !== digest(original.invariants)) fail('DEPENDENCY_BASELINE_CHANGED');
        return { stopAttempts, startAttempts, restored: recovered, ownerReadiness: { ...ownerReadiness }, maintenanceLockReleased: true, parentState: 'verified-active', deadline: until };
      } finally { finished = true; await release(); }
    }

  };
}
async function managedReview(options = {}) {
  try {
    const snapshot = await inspectBaseline(options);
    try { await fs.lstat(path.join(path.dirname(snapshot.invariants.socketPath), 'managed-dependency-maintenance.lock')); fail('DEPENDENCY_MAINTENANCE_LOCK_UNAVAILABLE'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    return { ready: true, changesApplied: false, authorizationGranted: false, reviewDigest: digest(snapshot),
      candidate: snapshot.candidate, code: 'DEPENDENCY_MANAGED_REVIEW_READY' };
  } catch (error) {
    return { ready: false, changesApplied: false, authorizationGranted: false,
      code: /^DEPENDENCY_[A-Z_]+$/.test(error.message || '') ? error.message : 'DEPENDENCY_MANAGED_REVIEW_UNAVAILABLE' };
  }
}
async function runManagedDependencyCheck(options = {}) {
  let lifecycle;
  try {
    lifecycle = await createManagedLifecycle(options);
    return await runDependencyCheck({ ack: SYNTHETIC_ACK, executeCommand: options.command || execute, managedLifecycle: lifecycle });
  } catch (error) {
    return { success: false, publicAccess: false, code: /^DEPENDENCY_[A-Z_]+$/.test(error.message || '') ? error.message : 'DEPENDENCY_MANAGED_ACCEPTANCE_UNAVAILABLE' };
  }
}
if (require.main === module) {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log('Fixed private daemon dependency maintenance. --check is read-only; --run interrupts the real daemon once.');
    console.log('--check --origin ORIGIN | --run --origin ORIGIN --until ISO --expect-review SHA256');
    console.log('Real run requires LOCALBRIDGE_MANAGED_DEPENDENCY_ACK=' + ACK + ' and separately approved maintenance.');
  } else (async () => {
    const args = process.argv.slice(2), mode = args.shift(), values = {};
    if (!['--check', '--run'].includes(mode) || args.length % 2) fail('DEPENDENCY_OPTIONS_INVALID');
    for (let i = 0; i < args.length; i += 2) {
      if (!['--origin', '--until', '--expect-review'].includes(args[i]) || Object.hasOwn(values, args[i])) fail('DEPENDENCY_OPTIONS_INVALID');
      values[args[i]] = args[i + 1];
    }
    if (Object.keys(values).length !== (mode === '--check' ? 1 : 3)) fail('DEPENDENCY_OPTIONS_INVALID');
    const settings = { expectedOrigin: values['--origin'], executable: process.env.LB_TAILSCALE, socketPath: process.env.LB_TAILSCALE_SOCKET,
      workspaceConfig: process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath() };
    if (mode === '--check') { const report = await managedReview(settings); console.log(JSON.stringify(report)); return report.ready; }
    const report = await runManagedDependencyCheck({ ack: process.env.LOCALBRIDGE_MANAGED_DEPENDENCY_ACK,
      until: values['--until'], expectReview: values['--expect-review'], settings });
    console.log(JSON.stringify(report)); return report.success;
  })().then(ok => { if (!ok) process.exitCode = 1; }).catch(() => {
    console.error('DEPENDENCY_OPTIONS_REFUSED: use --help; no input values are echoed.'); process.exitCode = 2;
  });
}
module.exports = { managedPolicy, inspectBaseline, validateWindow, createManagedLifecycle, managedReview, runManagedDependencyCheck, ACK, digest };
