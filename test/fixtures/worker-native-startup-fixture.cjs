'use strict';
const { mkTempDir, ensureTempRoot } = require('../../scripts/lb-temp-root.cjs');
// Actual fixed entry children, injected manager and cgroup observations only.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { collectControlRefusal, collectRegistrationTiming } = require('./worker-control-diagnostics.cjs');
const { openInstanceRegistry } = require('../../src/worker-instances.cjs');
const { processIdentity, MARKER, WorkerClient } = require('../../src/worker-prototype.cjs');
const { authorizationFingerprint } = require('../../src/worker-guard.cjs');
const { createSystemdInstanceDriver } = require('../../src/worker-systemd.cjs');
const { createNativeStartup } = require('../../src/worker-native-startup.cjs');
const { readControlInfo } = require('../../src/worker-control-observation.cjs');
const { stopFixtureProcess } = require('./worker-fixture-process.cjs');
async function startupFixture(t, hierarchy = 'unified-v2', duration = 45000, { eventGuard = false, terminalRoles = false, productRoles = false, nativeProduct = false, startupAbortAdapter = false, deferRegistry = false, observationRun = false } = {}) {
  const base = await mkTempDir('.lb-ns-');
  const root = path.join(base, observationRun ? 'w' : 'p'), directory = path.join(base, observationRun ? 'r' : 's'),
    children = {}, props = {}, calls = [], queries = [];
  const trace = [], origin = process.hrtime.bigint(); let droppedTrace = 0;
  const record = (kind, role, detail) => {
    if (trace.length >= 96) { droppedTrace++; return; }
    trace.push({ sequence: trace.length + 1, elapsedMs: Math.min(120000, Number((process.hrtime.bigint() - origin) / 1000000n)), kind,
      ...(role ? { role } : {}), ...(detail ? { detail } : {}) });
  };
  const observers = [];
  t.after(async () => {
    try {
      const results = await Promise.allSettled(Object.values(children).map(c => stopFixtureProcess(c.child, c.exited)));
      if (results.some(r => r.status === 'rejected')) throw new Error('FIXTURE_CLEANUP_UNVERIFIED');
      await fs.rm(base, { recursive: true, force: true }); record('cleanup');
    } finally { for (const restore of observers.reverse()) restore(); }
  });
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(directory, { mode: 0o700 });
  const st = await fs.stat(root), self = await processIdentity(), deadline = new Date(Date.now() + duration).toISOString(), uid = process.getuid();
  const workspace = { id: 'native-startup-test', root, name: 'startup fixture', token: crypto.randomBytes(32).toString('hex'), enabled: true,
    commands: true, write: true, shell: false, desktop: false };
  const context = { bootId: self.bootId, workerRuntimeInstanceId: crypto.randomUUID(), workspace: { id: workspace.id, root, dev: String(st.dev), ino: String(st.ino) },
    deadline, authorizationHash: authorizationFingerprint(workspace, Date.parse(deadline)) };
  let registry = deferRegistry ? null : await openInstanceRegistry({ directory, context });
  await fs.writeFile(path.join(directory, 'prototype.json'), JSON.stringify({ version: 2, prototype: { mode: MARKER, deadline }, workspaces: [workspace] }), { mode: 0o600 });
  const own = `/user.slice/user-${uid}.slice/user@${uid}.service/app.slice/native-startup-owner.scope`;
  const prefix = `/user.slice/user-${uid}.slice/user@${uid}.service/app.slice/`;
  const mount = hierarchy === 'unified-v2' ? '/sys/fs/cgroup' : '/sys/fs/cgroup/systemd';
  const groups = value => hierarchy === 'unified-v2' ? '0::' + value + '\n' : '1:name=systemd:' + value + '\n';
  const f = { root, directory, get registry() { return registry; }, context, workspace, children, props, calls, queries, trace, record, observers, traceDropped: () => droppedTrace, beforeSubmit: null, afterSubmit: null, beforeQuery: null,
    startupAbortAdapter, startupStops: [], startupStopped: new Set(), startupResidual: new Set(), startupStopRefusal: null, onStartupStop: null };
  const command = async (exe, args) => {
    if (nativeProduct && exe === '/usr/bin/systemctl') return f.nativeCommand(exe, args);
    if (exe !== '/usr/bin/systemd-run' || args[0] !== '--user') throw new Error('FIXTURE_EXEC_REFUSED');
    const unit = args.find(a => a.startsWith('--unit=')).slice(7), entry = (await registry.inspect()).entries.find(e => e.unit === unit);
    if (!entry) throw new Error('FIXTURE_TARGET_REFUSED');
    const role = entry.role; calls.push(role); record('submit', role);
    if (f.beforeSubmit) { const result = await f.beforeSubmit(role, args); if (result) return result; }
    const offset = args.indexOf('--');
    const terminal = terminalRoles && ['controller', 'guard'].includes(role);
    const wrapper = terminal || eventGuard && role === 'guard';
    const argv = terminal ? [path.join(__dirname, productRoles ? 'worker-product-role.cjs' : 'worker-terminal-entry.cjs'), role, directory] :
      wrapper ? [path.join(__dirname, 'worker-event-entry.cjs'), directory] : args.slice(offset + 2);
    const leaseRace = f.leaseRacePreload === true && role === 'controller';
    const childArgv = leaseRace ? ['--require', path.join(__dirname, 'worker-lease-race-preload.cjs'), ...argv] : argv;
    const child = spawn(args[offset + 1], childArgv, { ...(nativeProduct ? { env: { ...process.env, NOTIFY_SOCKET: f.notifySocket } } : {}), stdio: wrapper || leaseRace ? ['ignore', 'pipe', 'pipe', 'ipc'] : ['ignore', 'pipe', 'pipe'] }); const diagnostic = collectControlRefusal(child.stderr, value => record('refusal', role, value));
    const timing = collectRegistrationTiming(child.stderr, value => record('registration-timing', role, value));
    const exited = new Promise(resolve => child.once('exit', () => { record('exit', role); resolve(); }));
    const ready = new Promise((resolve, reject) => {
      let text = ''; const timer = setTimeout(() => reject(new Error('FIXTURE_ENTRY_TIMEOUT')), 3500);
      child.once('exit', () => { clearTimeout(timer); reject(new Error('FIXTURE_ENTRY_EXIT')); });
      child.stdout.on('data', b => { text += b; if (text.includes('\n')) { clearTimeout(timer); resolve(); } });
    }).then(async () => {
      record('entry', role);
      const spec = await registry.read('native-' + role + '-request.json'), dispatch = role === 'worker' ? spec.dispatchMonotonicUs : spec.dispatch.monotonicUs;
      const guard = role === 'guard';
      props[role] = { Id: unit, LoadState: 'loaded', ActiveState: guard ? 'activating' : 'active', SubState: guard ? 'start' : 'running',
        MainPID: String(child.pid), InvocationID: crypto.randomBytes(16).toString('hex'), ControlGroup: prefix + unit,
        KillMode: 'control-group', Restart: 'no', UnitFileState: 'transient', BindsTo: '', PartOf: '', Requires: 'basic.target',
        NoNewPrivileges: 'yes', SendSIGKILL: 'yes', UMask: '0077', Transient: 'yes', Type: guard ? 'notify' : 'exec', NotifyAccess: guard ? 'main' : 'none',
        RuntimeMaxUSec: (role === 'worker' ? spec.runtimeMaxUs : spec.runtimeUs) + 'us', TimeoutStartUSec: role !== 'worker' ? spec.startupUs + 'us' : require('../../src/worker-startup-budget.cjs').workerExecStartUs(spec) + 'us',
        TimeoutStopUSec: guard ? '5s' : '15s', InactiveExitTimestampMonotonic: dispatch,
        ActiveEnterTimestampMonotonic: guard ? '0' : (BigInt(dispatch) + 1000n).toString() };
    });
    ready.catch(() => {}); children[role] = { child, exited, ready, diagnostic, timing };
    await f.afterSubmit?.(role); return { stdout: '', stderr: '' };
  };
  const query = async (exe, args) => {
    if (nativeProduct && args[1] !== 'show') return f.nativeCommand(exe, args);
    if (exe !== '/usr/bin/systemctl' || args[0] !== '--user' || args[1] !== 'show') throw new Error('FIXTURE_NATIVE_ACTION_REFUSED');
    const entry = (await registry.inspect()).entries.find(e => e.unit === args[2]); if (!entry || !children[entry.role]) throw new Error('FIXTURE_QUERY_REFUSED');
    await children[entry.role].ready; if (nativeProduct) await f.refreshNative?.(entry.role).catch(error => { f.queryFailure = error.code || error.message; throw error; }); queries.push(entry.role); await f.beforeQuery?.(entry.role);
    // After a startup-only stop the injected manager reports the unit collected.
    const snapshot = f.startupStopped.has(entry.role) ? { ...props[entry.role], LoadState: 'not-found',
      ActiveState: 'inactive', MainPID: '0', InvocationID: '', ControlGroup: '' } : props[entry.role];
    return { stdout: Object.entries(snapshot).map(([k, v]) => k + '=' + v).join('\n') + '\n', stderr: '' };
  };
  const rawReadText = async file => {
    if (nativeProduct && f.nativeRead) { const value = await f.nativeRead(file); if (value !== undefined) return value; }
    if (file === '/proc/self/cgroup') return groups(own);
    if (file === '/proc/self/mountinfo') return hierarchy === 'unified-v2' ? '32 20 0:24 / /sys/fs/cgroup rw - cgroup2 cgroup rw\n' : '32 20 0:24 / /sys/fs/cgroup/systemd rw - cgroup cgroup rw,name=systemd\n';
    if (file === mount + '/cgroup.procs') return process.pid + '\n';
    for (const [role, c] of Object.entries(children)) {
      const stopped = f.startupStopped.has(role);
      if (stopped && file === '/proc/' + c.child.pid + '/stat')
        throw Object.assign(new Error('FIXTURE_STARTUP_PROCESS_GONE'), { code: 'ENOENT' });
      if (file === '/proc/' + c.child.pid + '/cgroup') return groups(prefix + props[role].Id);
      if (file === mount + prefix + props[role]?.Id + '/cgroup.procs')
        return stopped && !f.startupResidual.has(role) ? '' : c.child.pid + '\n';
    }
    return fs.readFile(file, 'utf8');
  };
  const readText = async file => {
    try { return await rawReadText(file); }
    catch (error) {
      // Fixture diagnostics only: retain fixed read kinds/roles and bounded OS
      // codes, never private paths, credentials or arbitrary thrown messages.
      const proc = /^\/proc\/(\d+)\/(stat|status|cgroup)$/.exec(file);
      const role = proc && Object.entries(children).find(([, c]) => String(c.child.pid) === proc[1])?.[0];
      const kind = proc ? 'proc-' + proc[2] : file.startsWith('/sys/fs/cgroup') ? 'cgroup' : 'other';
      const code = typeof error.code === 'string' && /^[A-Z0-9_]{1,48}$/.test(error.code) ? error.code : 'UNKNOWN';
      f.readFailures ||= [];
      f.readFailures.push({ kind, code, ...(role ? { role } : {}) });
      if (f.readFailures.length > 8) f.readFailures.shift();
      throw error;
    }
  };
  const readdir = async file => {
    const entries = await f.nativeReaddir?.(file);
    if (entries !== undefined) return entries;
    if (Object.values(props).some(p => file === mount + p.ControlGroup)) return [];
    throw new Error('FIXTURE_PATH_REFUSED');
  };
  f.readText = readText; f.readdir = readdir; f.query = query;
  // Startup-only stop commands are fully separate from the E2 stop path: they
  // never touch f.nativeCommand / f.stopCalls and never signal a real child.
  f.startupStop = async (exe, args) => {
    if (exe !== '/usr/bin/systemctl' || args.slice(0, 3).join(' ') !== '--user --no-block stop' || args.length !== 4)
      throw new Error('FIXTURE_STARTUP_STOP_REFUSED');
    const entry = (await registry.inspect()).entries.find(e => e.unit === args[3]);
    if (!entry || !children[entry.role]) throw new Error('FIXTURE_STARTUP_STOP_REFUSED');
    f.startupStops.push(entry.role);
    if (f.startupStopped.has(entry.role)) throw new Error('FIXTURE_STARTUP_STOP_REPLAY');
    if (f.startupStopRefusal) throw new Error(f.startupStopRefusal);
    f.startupStopped.add(entry.role);
    if (f.onStartupStop) await f.onStartupStop(entry.role, f.startupStops.length);
    return { stdout: '', stderr: '' };
  };
  const observedQuery = nativeProduct ? async (...args) => { try { return await query(...args); } catch (error) { f.queryFailure = { code: error.code, name: error.name, detail: /^FIXTURE_[A-Z_]+$/.test(error.message) ? error.message : undefined }; throw error; } } : query;
  f.bindManager = selected => {
    if (registry || selected.directory !== directory || selected.context.deadline !== deadline) throw new Error('FIXTURE_REGISTRY_REFUSED');
    registry = selected;
    return { command, query: observedQuery, startupAbortCommand: f.startupStop, readText, readdir };
  };
  if (registry) f.driver = createSystemdInstanceDriver({ registry, command: observedQuery, readText, readdir, stagedGuardPolicy: true, nativeProduct,
    ...(startupAbortAdapter ? { startupAbortAdapter: true, startupAbortQuery: query, startupAbortCommand: f.startupStop } : {}) });
  f.command = command; f.startup = (options = {}) => createNativeStartup({ registry, command, driver: f.driver, ...options });
  f.info = role => role === 'worker' ? new WorkerClient(path.join(directory, 'worker.sock'), workspace.token).call('info') : readControlInfo(path.join(directory, role + '-control.sock'), workspace.token);
  return f;
}
// Validate IPC-reported roots before parent-side cleanup after killing an owner.
// An old /tmp prefix silently skipped cleanup after the fixed-root migration.
async function reportedFixtureBase(directory) {
  if (typeof directory !== 'string' || directory !== path.resolve(directory) || path.basename(directory) !== 's')
    throw new Error('FIXTURE_PATH_REFUSED');
  const base = path.dirname(directory);
  if (path.dirname(base) !== await ensureTempRoot() || !/^\.lb-ns-[A-Za-z0-9]{6}$/.test(path.basename(base)))
    throw new Error('FIXTURE_PATH_REFUSED');
  const st = await fs.lstat(base);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o700)
    throw new Error('FIXTURE_PATH_REFUSED');
  return base;
}
module.exports = { startupFixture, reportedFixtureBase };
