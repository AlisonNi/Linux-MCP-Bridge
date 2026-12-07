'use strict';
// Local adapter, not a launcher. No CLI or default MCP path enables native stops.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify, isDeepStrictEqual: same } = require('node:util');
const { performance } = require('node:perf_hooks');
const { processIdentity } = require('./worker-prototype.cjs');
const { isInstanceRegistry } = require('./worker-instances.cjs');
const { parseGroups, parseUnit, PROPERTIES } = require('../scripts/worker-deployment-check.cjs');
const { createActivationVerifier, sampleClock, parseSystemdDurationUs } = require('./worker-activation.cjs');
const { LIMITS } = require('./worker-systemd-policy.cjs');
const execute = promisify(execFile);
const drivers = new WeakSet(), nativeDrivers = new WeakMap(), exitInspectors = new WeakMap();
const EXTRA = ['Transient', 'SendSIGKILL', 'UMask'];
const { workerExecStartUs } = require('./worker-startup-budget.cjs');
const STAGED = ['Type', 'NotifyAccess', 'TimeoutStartUSec'];
const ACTIVATION = ['SubState', 'InactiveExitTimestampMonotonic', 'ActiveEnterTimestampMonotonic'];
const REASONS = ['stop', 'panic', 'expired', 'revoked', 'controller-exit'];
const PF_EXITING = 0x00000004;
const fail = code => { throw Object.assign(new Error(code), { code }); };
const inside = (parent, child) => parent === child || child.startsWith(parent + '/');
const exitSnapshot = ({ LoadState, ActiveState, SubState, MainPID, InvocationID, ControlGroup }) =>
  ({ LoadState, ActiveState, SubState, MainPID, InvocationID, ControlGroup });
function text(value) {
  if (typeof value !== 'string' || Buffer.byteLength(value) > 65536 || value.includes('\0')) fail('WORKER_SYSTEMD_INPUT_UNVERIFIED');
  return value;
}
function duration(value) {
  // systemctl v245 renders microsecond properties as compound human durations.
  const units = { us: .001, ms: 1, s: 1000, min: 60000, h: 3600000 };
  if (!/^(?:\d+(?:\.\d+)?(?:us|ms|s|min|h) ?)+$/.test(value)) fail('WORKER_SYSTEMD_POLICY_UNVERIFIED');
  const ms = [...value.matchAll(/(\d+(?:\.\d+)?)(us|ms|s|min|h)/g)].reduce((n, m) => n + Number(m[1]) * units[m[2]], 0);
  if (!Number.isFinite(ms) || ms <= 0) fail('WORKER_SYSTEMD_POLICY_UNVERIFIED');
  return ms;
}
function parse(textValue, unit, extra = EXTRA) {
  const input = text(textValue), result = parseUnit(input, unit), seen = new Set();
  for (const row of input.trim().split('\n')) {
    const i = row.indexOf('='), key = row.slice(0, i);
    if (i < 1 || seen.has(key)) fail('WORKER_SYSTEMD_UNIT_UNVERIFIED');
    seen.add(key); if (extra.includes(key)) result[key] = row.slice(i + 1);
  }
  if (extra.some(key => !seen.has(key))) fail('WORKER_SYSTEMD_UNIT_UNVERIFIED');
  return result;
}
// systemd v245 adds the cgroup root slice as an implicit Requires=-.slice to
// every transient user service. It is a hierarchy anchor, not a startable unit
// that a stop could pull in; every other dependency stays refused.
const ALLOWED_REQUIRES = Object.freeze(['basic.target', 'sysinit.target', '-.slice']);
function policy(unit, staged, nativeProduct = false) {
  const guard = unit.Id.startsWith('localbridge-guard-v2-');
  if (unit.LoadState !== 'loaded' || unit.Transient !== 'yes' || unit.UnitFileState !== 'transient' ||
      unit.KillMode !== 'control-group' || unit.SendSIGKILL !== 'yes' || unit.Restart !== 'no' ||
      unit.NoNewPrivileges !== 'yes' || unit.UMask !== '0077' || unit.BindsTo || unit.PartOf ||
      unit.Requires.split(/\s+/).filter(Boolean).some(name => !ALLOWED_REQUIRES.includes(name)) ||
      duration(unit.TimeoutStopUSec) > (guard ? 5000 : 15000) || duration(unit.RuntimeMaxUSec) > (guard ? 60000 : nativeProduct && unit.Id.startsWith('localbridge-controller-v2-') ? 1845000 : 1800000))
    fail('WORKER_SYSTEMD_POLICY_UNVERIFIED');
  if (staged && guard && (unit.Type !== 'notify' || unit.NotifyAccess !== 'main' ||
      duration(unit.TimeoutStartUSec) > LIMITS.windowMs + LIMITS.guardStartSlackMs))
    fail('WORKER_SYSTEMD_STAGED_POLICY_UNVERIFIED');
}

function createSystemdInstanceDriver({ registry, allowStop = false, guardSelfObservation = false, stagedGuardPolicy = false, nativeProduct = false, command = execute,
  startupAbortAdapter = false, startupAbortCommand = command, startupAbortQuery = command, activationClock = sampleClock,
  readText = file => fs.readFile(file, 'utf8'), readdir = dir => fs.readdir(dir, { withFileTypes: true }) } = {}) {
  if (!isInstanceRegistry(registry) || typeof allowStop !== 'boolean' || typeof guardSelfObservation !== 'boolean' || typeof stagedGuardPolicy !== 'boolean' || typeof command !== 'function' ||
      typeof nativeProduct !== 'boolean' || nativeProduct && !stagedGuardPolicy || typeof startupAbortAdapter !== 'boolean' ||
      typeof startupAbortCommand !== 'function' || typeof startupAbortQuery !== 'function' ||
      typeof activationClock !== 'function' || typeof readText !== 'function' || typeof readdir !== 'function') fail('WORKER_SYSTEMD_OPTIONS_INVALID');
  const controlVerifiers = new Map(), terminalStops = new WeakMap();
  const uid = process.getuid(); let busy = false, activationOwner, activationVerifier;
  async function operation(fn) {
    if (busy) fail('WORKER_SYSTEMD_BUSY'); busy = true;
    // Shorter than the outer manager's 1500ms budget. A late read cannot enqueue a stop.
    const until = performance.now() + 1000;
    const check = () => { if (performance.now() >= until) fail('WORKER_SYSTEMD_TIMEOUT'); };
    try { return await fn(check, until); }
    catch (e) { if (/^WORKER_(SYSTEMD|STARTUP_ABORT)_[A-Z0-9_]+$/.test(e.code || '')) throw e; fail('WORKER_SYSTEMD_UNVERIFIED'); }
    finally { busy = false; }
  }
  async function scope(expected, check, stopLease = null) {
    check(); const ledger = await registry.inspect(); check();
    const entry = ledger.entries.find(e => e.observed && same(e.observed, expected));
    const prefix = `/user.slice/user-${uid}.slice/user@${uid}.service/`;
    const selfGuard = guardSelfObservation && entry?.role === 'guard' && expected.processIdentity.pid === process.pid;
    if (!entry || !['bound', 'retired'].includes(entry.state) || !expected.controlGroup.startsWith(prefix) ||
        expected.processIdentity.pid === process.pid && !selfGuard) fail('WORKER_SYSTEMD_SCOPE_REFUSED');
    const root = ledger.context.workspace, stat = await fs.lstat(root.root);
    if (!stat.isDirectory() || stat.isSymbolicLink() || await fs.realpath(root.root) !== root.root ||
        String(stat.dev) !== root.dev || String(stat.ino) !== root.ino) fail('WORKER_SYSTEMD_ROOT_CHANGED');
    if (text(await readText('/proc/sys/kernel/random/boot_id')).trim() !== ledger.context.bootId)
      fail('WORKER_SYSTEMD_BOOT_CHANGED');
    const own = parseGroups(text(await readText('/proc/self/cgroup')));
    if (own.managerHierarchy !== expected.managerHierarchy || !own.managerPath || (selfGuard ?
        own.managerPath !== expected.controlGroup : inside(expected.controlGroup, own.managerPath) || inside(own.managerPath, expected.controlGroup)))
      fail('WORKER_SYSTEMD_GROUP_OVERLAP');
    if (stopLease && selfGuard) fail('WORKER_SYSTEMD_SELF_STOP_REFUSED');
    if (stopLease) {
      const lease = await registry.read('lease.json'), owner = await processIdentity();
      // R/S changes with scheduling; PID + boot + start ticks identify the lease owner.
      if (entry.state !== 'bound' || lease?.version !== 2 || lease.kind !== 'execution' ||
          !['pid', 'bootId', 'startTime'].every(key => lease.owner?.[key] === owner[key]) || ['Z', 'X'].includes(owner.state) ||
          ledger.execution?.state !== 'active' || lease.leaseId !== ledger.execution.leaseId ||
          stopLease.leaseId !== lease.leaseId || stopLease.generations?.[entry.role] !== entry.generationId)
        fail('WORKER_SYSTEMD_LEASE_REQUIRED');
    }
    check(); return entry;
  }
  async function query(expected, check, until, activation = false, via = command, signal) {
    check(); const extra = stagedGuardPolicy && expected.unit.startsWith('localbridge-guard-v2-') ? [...EXTRA, ...STAGED] : [...EXTRA];
    if (activation) for (const key of [...STAGED, ...ACTIVATION]) if (!extra.includes(key)) extra.push(key);
    const args = ['--user', 'show', expected.unit, ...[...PROPERTIES, ...extra].flatMap(key => ['-p', key])];
    let output;
    try { output = (await via('/usr/bin/systemctl', args,
      { timeout: Math.max(1, Math.ceil(until - performance.now())), maxBuffer: 65536, encoding: 'utf8', ...(signal && { signal }) })).stdout; }
    catch (e) {
      if (e.code !== 1 || typeof e.stdout !== 'string') fail('WORKER_SYSTEMD_QUERY_FAILED');
      const absent = parse(e.stdout, expected.unit, extra);
      if (absent.LoadState !== 'not-found') fail('WORKER_SYSTEMD_QUERY_FAILED');
      output = e.stdout;
    }
    check(); return parse(output, expected.unit, extra);
  }
  async function processAlive(expected, check) {
    const id = expected.processIdentity, base = '/proc/' + id.pid; let value;
    try { value = text(await readText(base + '/stat')); }
    catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) { check(); return false; } throw e; }
    const end = value.lastIndexOf(')'), fields = value.slice(end + 2).trim().split(/\s+/);
    if (!value.startsWith(id.pid + ' (') || end < 3 || fields[19] !== id.startTime) fail('WORKER_SYSTEMD_PROCESS_CHANGED');
    if (['Z', 'X'].includes(fields[0])) { check(); return false; }
    // A positive stat followed by disappearance is an incomplete observation,
    // not a changed identity or proof of exit. Only the existing bounded terminal
    // read-only poll may resample SNAPSHOT_CHANGED; never retry an action here.
    const liveText = async (suffix, missingCode = 'WORKER_SYSTEMD_SNAPSHOT_CHANGED') => {
      try { return text(await readText(base + suffix)); }
      catch (error) {
        if (['ENOENT', 'ESRCH'].includes(error.code)) { check(); fail(missingCode); }
        throw error;
      }
    };
    const status = (await liveText('/status')).match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
    if (!status || status.slice(1).some(v => Number(v) !== uid)) fail('WORKER_SYSTEMD_PROCESS_CHANGED');
    const groups = parseGroups(await liveText('/cgroup'));
    if (groups.managerHierarchy !== expected.managerHierarchy || !groups.managerPath) fail('WORKER_SYSTEMD_PROCESS_CHANGED');
    const v1Root = groups.managerHierarchy === 'systemd-v1' && groups.managerPath === '/';
    if (!v1Root && !inside(expected.controlGroup, groups.managerPath)) fail('WORKER_SYSTEMD_PROCESS_CHANGED');
    const again = await liveText('/stat', v1Root ? 'WORKER_SYSTEMD_PROCESS_CHANGED' : undefined);
    const nextEnd = again.lastIndexOf(')'), next = again.slice(nextEnd + 2).trim().split(/\s+/);
    if (!again.startsWith(id.pid + ' (') || nextEnd < 3 || next[19] !== id.startTime)
      fail('WORKER_SYSTEMD_PROCESS_CHANGED');
    if (v1Root) {
      // Linux reports '/' in legacy cgroup hierarchies for PF_EXITING tasks,
      // even before stat shows a zombie. Require that flag on the original PID.
      const flags = Number(next[6]); // Field 9 of /proc/<pid>/stat.
      if (!/^\d+$/.test(next[6]) || flags > 0xffffffff || !(flags & PF_EXITING)) fail('WORKER_SYSTEMD_PROCESS_CHANGED');
      check(); fail('WORKER_SYSTEMD_SNAPSHOT_CHANGED');
    }
    if (['Z', 'X'].includes(next[0])) { check(); fail('WORKER_SYSTEMD_SNAPSHOT_CHANGED'); }
    check(); return true;
  }
  async function groupEmpty(expected, check, evidence) {
    const mounts = text(await readText('/proc/self/mountinfo')), locations = [];
    const decode = value => value.replace(/\\([0-7]{3})/g, (_, n) => String.fromCharCode(parseInt(n, 8)));
    for (const line of mounts.trim().split('\n')) {
      const [head, tail] = line.split(' - '); if (!tail) continue;
      const fields = head.split(' '), info = tail.split(' ');
      if (expected.managerHierarchy === 'unified-v2' ? info[0] !== 'cgroup2' :
        !(info[0] === 'cgroup' && (info[2] || '').split(',').includes('name=systemd'))) continue;
      const root = decode(fields[3] || ''), mount = decode(fields[4] || '');
      if (!root.startsWith('/') || path.posix.normalize(root) !== root || !(mount === '/sys/fs/cgroup' || mount.startsWith('/sys/fs/cgroup/')) ||
          path.posix.normalize(mount) !== mount || !inside(root, expected.controlGroup) && root !== '/')
        fail('WORKER_SYSTEMD_CGROUP_UNVERIFIED');
      locations.push({ mount, directory: path.join(mount, path.posix.relative(root, expected.controlGroup)) });
    }
    if (locations.length !== 1) fail('WORKER_SYSTEMD_CGROUP_UNVERIFIED');
    const { mount, directory } = locations[0];
    text(await readText(path.join(mount, 'cgroup.procs'))); check();
    const pending = [directory]; let count = 0, rootAbsent = false;
    while (pending.length) {
      check(); if (++count > 128) fail('WORKER_SYSTEMD_CGROUP_UNVERIFIED');
      const current = pending.pop(); let entries;
      try {
        const procs = text(await readText(path.join(current, 'cgroup.procs'))).trim();
        if (procs) {
          if (!/^\d+(?:\s+\d+)*$/.test(procs)) fail('WORKER_SYSTEMD_CGROUP_UNVERIFIED');
          if (evidence) evidence.groupState = 'populated';
          return false;
        }
        entries = await readdir(current);
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
        try { await readdir(current); }
        catch (missing) {
          if (missing.code !== 'ENOENT') throw missing;
          if (current === directory) rootAbsent = true;
          continue;
        }
        fail('WORKER_SYSTEMD_CGROUP_UNVERIFIED');
      }
      if (!Array.isArray(entries) || entries.length > 128) fail('WORKER_SYSTEMD_CGROUP_UNVERIFIED');
      for (const e of entries) {
        if (typeof e.name !== 'string' || e.name === '.' || e.name === '..' || e.name.includes('/') || e.isSymbolicLink())
          fail('WORKER_SYSTEMD_CGROUP_UNVERIFIED');
        if (e.isDirectory()) pending.push(path.join(current, e.name));
      }
    }
    if (evidence && !rootAbsent && expected.managerHierarchy === 'unified-v2') {
      check();
      try {
        const events = text(await readText(path.join(directory, 'cgroup.events')));
        const populated = events.match(/^populated [01]$/gm);
        if (populated?.length !== 1) fail('WORKER_SYSTEMD_CGROUP_UNVERIFIED');
        evidence.populated = Number(populated[0].at(-1));
        if (evidence.populated === 1) fail('WORKER_SYSTEMD_SNAPSHOT_CHANGED');
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        evidence.populated = null;
      }
    }
    check(); if (evidence) evidence.groupState = rootAbsent ? 'absent' : 'empty'; return true;
  }
  async function inspect(expected, check, until, evidence, signal) {
    const entry = await scope(expected, check), before = await query(expected, check, until, !!evidence, command, signal);
    if (evidence) evidence.before = exitSnapshot(before);
    const alive = await processAlive(expected, check);
    if (evidence) evidence.processBefore = alive ? 'live' : 'exited';
    const empty = await groupEmpty(expected, check, evidence).catch(error => {
      if (evidence) evidence.groupFailure = ['EACCES', 'EPERM', 'EIO'].includes(error.code) ? error.code : 'UNVERIFIED';
      throw error;
    });
    const after = await query(expected, check, until, !!evidence, command, signal);
    if (evidence) evidence.after = exitSnapshot(after);
    if (!same(before, after)) fail('WORKER_SYSTEMD_SNAPSHOT_CHANGED');
    const aliveAfter = await processAlive(expected, check);
    if (evidence) evidence.processAfter = aliveAfter ? 'live' : 'exited';
    if (alive !== aliveAfter) fail('WORKER_SYSTEMD_SNAPSHOT_CHANGED');
    await scope(expected, check);
    const gone = before.LoadState === 'not-found';
    if (!gone) {
      policy(before, stagedGuardPolicy, nativeProduct);
      if (nativeProduct) {
        if (!evidence) await require('./worker-native-product-scope.cjs').readNativeProduct(registry);
        const spec = await registry.read('native-' + entry.role + '-request.json');
        if (parseSystemdDurationUs(before.RuntimeMaxUSec) !== BigInt(entry.role === 'worker' ? spec.runtimeMaxUs : spec.runtimeUs))
          fail('WORKER_SYSTEMD_POLICY_UNVERIFIED');
      }
      const terminal = ['inactive', 'failed'].includes(before.ActiveState);
      const inactiveCleared = !alive && empty && terminal &&
        !before.InvocationID && !before.ControlGroup && before.MainPID === '0';
      if (!inactiveCleared && (before.InvocationID !== expected.invocationId || before.ControlGroup && before.ControlGroup !== expected.controlGroup ||
          Number(before.MainPID) !== (alive ? expected.processIdentity.pid : 0))) fail('WORKER_SYSTEMD_GENERATION_CHANGED');
      if (!alive && empty && !terminal) {
        // Only an in-flight shutdown can be resampled by the existing bounded
        // read-only poll. An empty group does not make a loaded active unit terminal.
        if (before.ActiveState === 'deactivating') fail('WORKER_SYSTEMD_SNAPSHOT_CHANGED');
        fail('WORKER_SYSTEMD_EXIT_STATE_UNVERIFIED');
      }
      if ((alive || !empty) && before.ControlGroup !== expected.controlGroup) fail('WORKER_SYSTEMD_GROUP_UNVERIFIED');
    } else if (before.InvocationID || Number(before.MainPID) || before.ControlGroup) fail('WORKER_SYSTEMD_GENERATION_CHANGED');
    if (!alive && empty) return { unit: null, lastInvocationId: expected.invocationId, groupEmpty: true,
      evidence: gone ? 'registered-identity-and-native-absence' : 'native-unit-and-empty-group' };
    if (gone || empty || entry.state === 'retired') fail('WORKER_SYSTEMD_GROUP_UNVERIFIED');
    // A matched generation with residual children is still present; this is not a live MainPID claim.
    return { unit: expected, lastInvocationId: expected.invocationId, groupEmpty: false, processAlive: alive,
      residual: !alive, evidence: 'native-unit-process-and-group' };
  }
  async function checkActivationOwner(owner, check) {
    const ownerPid = owner.owner?.pid;
    if (!Number.isSafeInteger(ownerPid) || ownerPid <= 0) fail('WORKER_SYSTEMD_ACTIVATION_SCOPE_CHANGED');
    const ledger = await registry.inspect(), live = await processIdentity(ownerPid);
    const status = (await fs.readFile('/proc/' + ownerPid + '/status', 'utf8')).match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
    if (!['pid', 'bootId', 'startTime'].every(k => live[k] === owner.owner[k]) || ['Z', 'X'].includes(live.state) ||
        !status || status.slice(1).some(v => Number(v) !== uid) ||
        ledger.entries.some(e => e.state === 'bound' && e.observed?.processIdentity.pid === ownerPid))
      fail('WORKER_SYSTEMD_ACTIVATION_SCOPE_CHANGED');
    check();
  }
  const driver = Object.freeze({ evidence: 'native-adapter-unaccepted', deploymentReady: false, atomicSystemdStop: false,
    inspect: expected => operation((check, until) => inspect(expected, check, until)),
    discoverWorker() {
      if (!stagedGuardPolicy) return Promise.reject(new Error('WORKER_SYSTEMD_DISCOVERY_DISABLED'));
      return operation(async (check, until) => {
        const { inspectNativeWorkerStart } = require('./worker-submission.cjs');
        const initial = await inspectNativeWorkerStart(registry); check();
        const expected = { unit: initial.entry.unit, processIdentity: initial.entered.processIdentity };
        const before = await query(expected, check, until, true);
        policy(before, true, nativeProduct);
        const own = parseGroups(text(await readText('/proc/self/cgroup')));
        const prefix = `/user.slice/user-${uid}.slice/user@${uid}.service/`;
        if (before.Type !== 'exec' || before.NotifyAccess !== 'none' || before.ActiveState !== 'active' || before.SubState !== 'running' ||
            !/^[a-f0-9]{32}$/.test(before.InvocationID) || Number(before.MainPID) !== expected.processIdentity.pid ||
            !before.ControlGroup.startsWith(prefix) || path.posix.normalize(before.ControlGroup) !== before.ControlGroup ||
            !before.ControlGroup.endsWith('/' + expected.unit) || !own.managerPath ||
            inside(own.managerPath, before.ControlGroup) || inside(before.ControlGroup, own.managerPath) ||
            !['systemd-v1', 'unified-v2'].includes(own.managerHierarchy) ||
            parseSystemdDurationUs(before.RuntimeMaxUSec) !== BigInt(initial.spec.runtimeMaxUs) ||
            parseSystemdDurationUs(before.TimeoutStartUSec) !== BigInt(workerExecStartUs(initial.spec))) fail('WORKER_SYSTEMD_DISCOVERY_IDENTITY_UNVERIFIED');
        const observed = { unit: expected.unit, invocationId: before.InvocationID, processIdentity: expected.processIdentity,
          controlGroup: before.ControlGroup, managerHierarchy: own.managerHierarchy, killMode: 'control-group' };
        if (!await processAlive(observed, check) || await groupEmpty(observed, check)) fail('WORKER_SYSTEMD_DISCOVERY_PROCESS_UNVERIFIED');
        const after = await query(expected, check, until, true), final = await inspectNativeWorkerStart(registry); check();
        if (!same(before, after) || !same(initial, final) || !await processAlive(observed, check)) fail('WORKER_SYSTEMD_DISCOVERY_SNAPSHOT_CHANGED');
        return Object.freeze({ observed, requestHash: initial.requestHash, generationId: initial.entry.generationId,
          bound: false, readinessVerified: false, deploymentReady: false });
      });
    },
    discoverControl(role) {
      if (!stagedGuardPolicy) return Promise.reject(new Error('WORKER_SYSTEMD_DISCOVERY_DISABLED'));
      if (!['controller', 'guard'].includes(role)) return Promise.reject(new Error('WORKER_SYSTEMD_ROLE_INVALID'));
      return operation(async (check, until) => {
        const { inspectNativeControlStart } = require('./worker-native-control.cjs');
        const initial = await inspectNativeControlStart(registry, role, { nativeProduct }); check();
        const expected = { unit: initial.entry.unit, processIdentity: initial.entered.processIdentity };
        const before = await query(expected, check, until, true); policy(before, true, nativeProduct);
        const guard = role === 'guard', own = parseGroups(text(await readText('/proc/self/cgroup')));
        const prefix = `/user.slice/user-${uid}.slice/user@${uid}.service/`;
        if (before.Type !== (guard ? 'notify' : 'exec') || before.NotifyAccess !== (guard ? 'main' : 'none') ||
            before.ActiveState !== (guard ? 'activating' : 'active') || before.SubState !== (guard ? 'start' : 'running') ||
            !/^[a-f0-9]{32}$/.test(before.InvocationID) || Number(before.MainPID) !== expected.processIdentity.pid ||
            !before.ControlGroup.startsWith(prefix) || path.posix.normalize(before.ControlGroup) !== before.ControlGroup ||
            !before.ControlGroup.endsWith('/' + expected.unit) || !own.managerPath ||
            inside(own.managerPath, before.ControlGroup) || inside(before.ControlGroup, own.managerPath) ||
            !['systemd-v1', 'unified-v2'].includes(own.managerHierarchy) ||
            parseSystemdDurationUs(before.RuntimeMaxUSec) !== BigInt(initial.spec.runtimeUs) ||
            parseSystemdDurationUs(before.TimeoutStartUSec) !== BigInt(initial.spec.startupUs))
          fail('WORKER_SYSTEMD_DISCOVERY_IDENTITY_UNVERIFIED');
        const observed = { unit: expected.unit, invocationId: before.InvocationID, processIdentity: expected.processIdentity,
          controlGroup: before.ControlGroup, managerHierarchy: own.managerHierarchy, killMode: 'control-group' };
        if (!await processAlive(observed, check) || await groupEmpty(observed, check)) fail('WORKER_SYSTEMD_DISCOVERY_PROCESS_UNVERIFIED');
        const after = await query(expected, check, until, true), final = await inspectNativeControlStart(registry, role, { nativeProduct }); check();
        if (!same(before, after) || !same(initial, final) || !await processAlive(observed, check)) fail('WORKER_SYSTEMD_DISCOVERY_SNAPSHOT_CHANGED');
        let saved = controlVerifiers.get(role);
        if (saved && (!same(saved.owner, initial.owner) || saved.requestHash !== initial.requestHash)) fail('WORKER_SYSTEMD_ACTIVATION_SCOPE_CHANGED');
        if (!saved) {
          saved = { owner: initial.owner, requestHash: initial.requestHash,
            verifier: nativeProduct ? require('./worker-native-product-scope.cjs').nativeActivationVerifier({ anchor: initial.owner.clockAnchor, context: registry.context }) : createActivationVerifier({ anchor: initial.owner.clockAnchor, context: registry.context }) };
          controlVerifiers.set(role, saved);
        }
        const phase = guard ? 'standby' : 'running';
        if (nativeProduct) { await require('./worker-native-product-scope.cjs').readNativeProduct(registry); saved.verifier({ role, phase, unit: before, sample: activationClock() }); }
        else saved.verifier.verify({ role, phase, unit: before, sample: activationClock() }); check();
        return Object.freeze({ observed, requestHash: initial.requestHash, generationId: initial.entry.generationId,
          role, phase, phaseVerified: true, bound: false, readinessVerified: false, deploymentReady: false });
      });
    },
    verifyActivation(expected, { phase = 'running', terminalExecution, terminalPermit } = {}) {
      if (!stagedGuardPolicy) return Promise.reject(new Error('WORKER_SYSTEMD_ACTIVATION_DISABLED'));
      return operation(async (check, until) => {
        const entry = await scope(expected, check), owner = await registry.read('launch-owner.json');
        const status = await registry.read('launch-status.json');
        if (owner?.version !== 2 || owner.mode !== 'staged-guard' || !same(owner.context, registry.context) ||
            status?.version !== 2 || status.mode !== owner.mode || status.launchId !== owner.launchId ||
            !['starting', 'registering', 'admitting', 'admitted'].includes(status.phase) ||
            status.generations?.[entry.role] !== entry.generationId || activationOwner && !same(activationOwner, owner))
          fail('WORKER_SYSTEMD_ACTIVATION_SCOPE_CHANGED');
        await checkActivationOwner(owner, check);
        if (!activationVerifier) {
          activationVerifier = nativeProduct ? require('./worker-native-product-scope.cjs').nativeActivationVerifier({ anchor: owner.clockAnchor, context: registry.context }) : createActivationVerifier({ anchor: owner.clockAnchor, context: registry.context });
          activationOwner = owner;
        }
        const current = await inspect(expected, check, until);
        if (!current.unit || !current.processAlive) fail('WORKER_SYSTEMD_ACTIVATION_PROCESS_GONE');
        const before = await query(expected, check, until, true);
        const after = await query(expected, check, until, true);
        if (!same(before, after) || before.InvocationID !== expected.invocationId ||
            Number(before.MainPID) !== expected.processIdentity.pid || before.ControlGroup !== expected.controlGroup ||
            !await processAlive(expected, check)) fail('WORKER_SYSTEMD_ACTIVATION_SNAPSHOT_CHANGED');
        await scope(expected, check); check();
        if (!same(await registry.read('launch-owner.json'), owner) || !same(await registry.read('launch-status.json'), status))
          fail('WORKER_SYSTEMD_ACTIVATION_SCOPE_CHANGED');
        await checkActivationOwner(owner, check);
        policy(before, true, nativeProduct); check();
        if (nativeProduct) {
          await require('./worker-native-product-scope.cjs').readNativeProduct(registry);
          if (terminalExecution) await require('./worker-terminal.cjs').verifyNativeTerminalAction(registry, terminalExecution, terminalPermit, expected, 'ready');
          return activationVerifier({ role: entry.role, phase, unit: before, sample: activationClock(), cleanup: !!terminalExecution });
        }
        return activationVerifier.verify({ role: entry.role, phase, unit: before, sample: activationClock() });
      });
    },
    ...(nativeProduct ? {
      // Separate authority path: ordinary stop() still requires kind=execution.
      stopTerminal(expected, { execution, permit, executionId, reason, signal } = {}) {
        return operation(async (check, until) => {
          const verify = () => require('./worker-terminal.cjs').verifyNativeTerminalAction(registry, execution, permit, expected, 'stop', { executionId, reason });
          if (signal?.aborted || expected?.processIdentity?.pid === process.pid) fail('WORKER_SYSTEMD_SELF_STOP_REFUSED');
          await verify(); const current = await inspect(expected, check, until);
          if (current.unit === null) return { matched: true, stopped: true };
          await verify(); await scope(expected, check); check();
          let stops = terminalStops.get(execution); if (!stops) { stops = new Set(); terminalStops.set(execution, stops); }
          if (stops.has(expected.unit)) fail('WORKER_SYSTEMD_STOP_ALREADY_ATTEMPTED');
          stops.add(expected.unit); // Lost ACK or cancellation consumes this generation forever.
          if (signal?.aborted) fail('WORKER_SYSTEMD_STOP_UNCERTAIN');
          try {
            const answer = await command('/usr/bin/systemctl', ['--user', '--no-block', 'stop', expected.unit],
              { timeout: Math.max(1, Math.ceil(until - performance.now())), maxBuffer: 4096, encoding: 'utf8', signal });
            if (!answer || typeof answer.stdout !== 'string' || typeof answer.stderr !== 'string' || answer.signal ||
                answer.exitCode !== undefined && answer.exitCode !== 0 || answer.code !== undefined && answer.code !== 0 ||
                Buffer.byteLength(answer.stdout) + Buffer.byteLength(answer.stderr) > 4096) fail('WORKER_SYSTEMD_STOP_UNCERTAIN');
          }
          catch { fail('WORKER_SYSTEMD_STOP_UNCERTAIN'); }
          check(); await verify();
          // Submission acknowledged, NOT proof of process/group exit.
          return { matched: true, submitted: true, stopped: false };
        });
      }
    } : {}),
    ...(startupAbortAdapter ? {
      // Startup-only, permit-gated adapter. It never calls stop(), never reads
      // allowStop, and never becomes reachable from an MCP/Jobs path.
      startupIdentity(unit, { permit } = {}) {
        return operation(async (check, until) => {
          if (typeof unit !== 'string' || !permit) fail('WORKER_SYSTEMD_STARTUP_IDENTITY_UNVERIFIED');
          const probe = { unit };
          const before = await query(probe, check, until, true, startupAbortQuery);
          if (before.LoadState === 'not-found' && !before.InvocationID && before.MainPID === '0' && !before.ControlGroup)
            return Object.freeze({ unit, absent: true, snapshotsMatch: true, evidence: 'startup-unit-absent' });
          policy(before, stagedGuardPolicy, nativeProduct);
          const pid = Number(before.MainPID);
          if (!Number.isSafeInteger(pid) || pid <= 0 || pid === process.pid ||
              !/^[a-f0-9]{32}$/.test(before.InvocationID || '') || typeof before.ControlGroup !== 'string' ||
              !before.ControlGroup.startsWith(`/user.slice/user-${uid}.slice/user@${uid}.service/`) ||
              !before.ControlGroup.endsWith('/' + unit)) fail('WORKER_SYSTEMD_STARTUP_IDENTITY_UNVERIFIED');
          const self = await processIdentity(), own = parseGroups(text(await readText('/proc/self/cgroup')));
          const identity = { unit, invocationId: before.InvocationID,
            processIdentity: { pid, bootId: self.bootId, startTime: (await processIdentity(pid)).startTime },
            controlGroup: before.ControlGroup, managerHierarchy: own.managerHierarchy, killMode: 'control-group' };
          if (!own.managerPath || own.managerHierarchy !== identity.managerHierarchy ||
              inside(own.managerPath, before.ControlGroup) || inside(before.ControlGroup, own.managerPath))
            fail('WORKER_SYSTEMD_STARTUP_GROUP_UNVERIFIED');
          const after = await query(probe, check, until, true, startupAbortQuery);
          if (!same(before, after)) fail('WORKER_SYSTEMD_SNAPSHOT_CHANGED');
          check();
          return Object.freeze({ unit, absent: false, expected: Object.freeze(identity), snapshotsMatch: true,
            evidence: 'startup-independent-show-and-process-identity' });
        });
      },
      abortStartupUnit(expected, { permit } = {}) {
        return operation(async (check, until) => {
          const { verifyStartupAbort } = require('./worker-native-startup-abort.cjs');
          await verifyStartupAbort(registry, permit, expected, 'stop');
          const before = await query(expected, check, until, true, startupAbortQuery);
          if (before.InvocationID !== expected.invocationId || before.ControlGroup !== expected.controlGroup ||
              Number(before.MainPID) !== expected.processIdentity.pid) fail('WORKER_SYSTEMD_GENERATION_CHANGED');
          const after = await query(expected, check, until, true, startupAbortQuery);
          if (!same(before, after)) fail('WORKER_SYSTEMD_SNAPSHOT_CHANGED');
          await verifyStartupAbort(registry, permit, expected, 'stop');
          check();
          // systemd v245 has no atomic expected-InvocationID stop. The quota is
          // claimed by the caller BEFORE this command; a lost ACK never retries.
          try {
            const answer = await startupAbortCommand('/usr/bin/systemctl', ['--user', '--no-block', 'stop', expected.unit],
              { timeout: Math.max(1, Math.ceil(until - performance.now())), maxBuffer: 4096, encoding: 'utf8' });
            if (!answer || typeof answer.stdout !== 'string' || typeof answer.stderr !== 'string' || answer.signal ||
                answer.exitCode !== undefined && answer.exitCode !== 0 || answer.code !== undefined && answer.code !== 0 ||
                Buffer.byteLength(answer.stdout) + Buffer.byteLength(answer.stderr) > 4096) fail('WORKER_SYSTEMD_STOP_UNCERTAIN');
          }
          catch { fail('WORKER_SYSTEMD_STOP_UNCERTAIN'); }
          check();
          return Object.freeze({ matched: true, submitted: true, acknowledged: true, stopped: false,
            evidence: 'startup-abort-submission-only' });
        });
      },
      observeStartupAbort(expected, { permit } = {}) {
        return operation(async (check, until) => {
          if (!permit) fail('WORKER_SYSTEMD_STARTUP_IDENTITY_UNVERIFIED');
          const before = await query(expected, check, until, true, startupAbortQuery);
          const alive = await processAlive(expected, check), empty = await groupEmpty(expected, check);
          const after = await query(expected, check, until, true, startupAbortQuery);
          const absent = before.LoadState === 'not-found' && !before.InvocationID && before.MainPID === '0' && !before.ControlGroup;
          const identityMatched = !before.InvocationID || before.InvocationID === expected.invocationId;
          const snapshotsMatch = same(before, after) && (absent || !before.InvocationID);
          return Object.freeze({ processGone: !alive, groupEmpty: empty, identityMatched,
            snapshotsMatch, unitAbsent: absent,
            evidence: 'startup-abort-independent-exit-observation' });
        });
      }
    } : {}),
    stop(expected, { reason = 'stop', leaseId, generations } = {}) {
      if (expected?.processIdentity?.pid === process.pid) return Promise.reject(new Error('WORKER_SYSTEMD_SELF_STOP_REFUSED'));
      if (!allowStop) return Promise.reject(new Error('WORKER_SYSTEMD_STOP_DISABLED'));
      if (!REASONS.includes(reason)) return Promise.reject(new Error('WORKER_SYSTEMD_REASON_INVALID'));
      return operation(async (check, until) => {
        const current = await inspect(expected, check, until);
        await scope(expected, check, { leaseId, generations });
        if (current.unit === null) return { matched: true, stopped: true };
        // systemd has no atomic expected-InvocationID stop. Unique registered names and a cooperative
        // execution lease reduce the race; they cannot constrain a same-UID actor bypassing the owner.
        check();
        try { await command('/usr/bin/systemctl', ['--user', '--no-block', 'stop', expected.unit],
          { timeout: Math.max(1, Math.ceil(until - performance.now())), maxBuffer: 65536, encoding: 'utf8' }); }
        catch { fail('WORKER_SYSTEMD_STOP_UNCERTAIN'); }
        check();
        if ((await inspect(expected, check, until)).unit !== null) fail('WORKER_SYSTEMD_STOP_UNCERTAIN');
        return { matched: true, stopped: true };
      });
    }
  });
  drivers.add(driver);
  if (nativeProduct) {
    nativeDrivers.set(driver, registry);
    exitInspectors.set(driver, (expected, evidence, verify, signal) => operation(async (check, until) => {
      const bounded = () => { if (signal.aborted) fail('WORKER_SYSTEMD_TIMEOUT'); check(); };
      await verify(); bounded();
      const result = await inspect(expected, bounded, until, evidence, signal);
      await verify(); bounded();
      return result;
    }));
  }
  return driver;
}
// Pin the original bound roles while their owner is alive. The observation can
// outlive that owner, but it never creates a replacement capability or changes
// what the original execution recorded.
async function createNativeExitObserver({ registry, command, readText, readdir } = {}) {
  if (!isInstanceRegistry(registry) || typeof command !== 'function') fail('WORKER_SYSTEMD_OPTIONS_INVALID');
  const { readNativeProduct, readNativeProductEvidence } = require('./worker-native-product-scope.cjs');
  const manifest = await readNativeProduct(registry);
  const ledger = await registry.inspect();
  const originals = new Map();
  for (const [role, generationId] of Object.entries(manifest.generations)) {
    const entry = ledger.entries.find(e => e.role === role && e.generationId === generationId && e.state === 'bound');
    if (!entry?.observed) fail('WORKER_SYSTEMD_SCOPE_REFUSED');
    originals.set(role, entry);
  }
  const units = new Set([...originals.values()].map(entry => entry.unit));
  const properties = new Set([...PROPERTIES, ...EXTRA, ...STAGED, ...ACTIVATION]);
  const driver = createSystemdInstanceDriver({ registry, nativeProduct: true, stagedGuardPolicy: true, readText, readdir,
    command(exe, args, options) {
      const [manager, verb, unit, ...fields] = args;
      if (exe !== '/usr/bin/systemctl' || manager !== '--user' || verb !== 'show' || !units.has(unit) ||
          !fields.length || fields.length % 2 || !fields.every((field, i) => i % 2 ? properties.has(field) : field === '-p'))
        fail('WORKER_SYSTEMD_SCOPE_REFUSED');
      return command(exe, args, options);
    } });
  const verify = async () => {
    if (!same((await readNativeProductEvidence(registry)).manifest, manifest)) fail('WORKER_SYSTEMD_SCOPE_REFUSED');
  };
  return Object.freeze({
    async observe(role, { signal } = {}) {
      const original = originals.get(role);
      if (!original) fail('WORKER_SYSTEMD_SCOPE_REFUSED');
      const evidence = {}, started = sampleClock(), cutoff = new AbortController();
      const boundedSignal = signal ? AbortSignal.any([signal, cutoff.signal]) : cutoff.signal;
      const timer = setTimeout(() => cutoff.abort(), 1000);
      let result, code = null, onAbort;
      try {
        if (boundedSignal.aborted) fail('WORKER_SYSTEMD_TIMEOUT');
        const aborted = new Promise((_, reject) => {
          onAbort = () => reject(Object.assign(new Error('WORKER_SYSTEMD_TIMEOUT'), { code: 'WORKER_SYSTEMD_TIMEOUT' }));
          boundedSignal.addEventListener('abort', onAbort, { once: true });
        });
        result = await Promise.race([exitInspectors.get(driver)(original.observed, evidence, verify, boundedSignal), aborted]);
        if (boundedSignal.aborted) fail('WORKER_SYSTEMD_TIMEOUT');
      } catch (error) {
        code = boundedSignal.aborted ? 'WORKER_SYSTEMD_TIMEOUT' :
          /^WORKER_SYSTEMD_[A-Z_]+$/.test(error.code || '') ? error.code : 'WORKER_SYSTEMD_UNVERIFIED';
      } finally {
        clearTimeout(timer);
        if (onAbort) boundedSignal.removeEventListener('abort', onAbort);
      }
      const exitVerified = code === null && result?.unit === null;
      return { role, generationId: original.generationId, original: original.observed, started, finished: sampleClock(),
        outcome: code ? 'unverified' : exitVerified ? 'exited' : 'present', exitVerified, code, ...evidence };
    }
  });
}
module.exports = { isNativeProductDriver: (driver, registry) => nativeDrivers.has(driver) && nativeDrivers.get(driver) === registry, createSystemdInstanceDriver, createNativeExitObserver, isSystemdInstanceDriver: driver => drivers.has(driver) };
