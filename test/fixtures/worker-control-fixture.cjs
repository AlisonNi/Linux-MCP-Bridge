'use strict';
// Real private staging process; injected native properties and cgroups, no actual units.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const http = require('node:http');
const { collectControlRefusal, collectRegistrationTiming } = require('./worker-control-diagnostics.cjs');
const { spawn } = require('node:child_process');
const { fixture } = require('./worker-readiness-fixture.cjs');
const { createNativeControlSubmitter } = require('../../src/worker-native-control.cjs');
const { stagedUnitProperties } = require('../../src/worker-systemd-policy.cjs');
const { createSystemdInstanceDriver } = require('../../src/worker-systemd.cjs');
async function controlFixture(t, role, hierarchy = 'unified-v2', bindingPolicy = null, baseFixture = null, registrationPolicy = null, grants = {}) {
  const f = baseFixture || await fixture(t);
  const entry = (await f.registry.inspect()).entries.find(e => e.role === role && e.state === 'reserved') || await f.registry.allocate(role);
  const status = await f.registry.read('launch-status.json');
  // A pair fixture reserves both roles before it launches the first child.
  // Rewriting the same status would briefly truncate it while that child
  // is polling its startup scope.
  if (status.generations[role] !== entry.generationId) {
    status.generations[role] = entry.generationId;
    const target = path.join(f.directory, 'launch-status.json');
    const pending = target + '.fixture-' + crypto.randomUUID();
    await fs.writeFile(pending, JSON.stringify(status), { mode: 0o600, flag: 'wx' });
    try { await fs.rename(pending, target); }
    finally { await fs.rm(pending, { force: true }); }
  }
  const plan = { role, admissionClosed: true, context: f.registry.context, launchId: status.launchId, generationId: entry.generationId,
    unit: entry.unit, properties: { ...stagedUnitProperties({ role, remainingMs: 45000 }) } };
  if (role === 'controller' && grants.controllerRuntimeUs) plan.properties.RuntimeMaxUSec = grants.controllerRuntimeUs;
  if (role === 'guard' && grants.guardStartupUs) plan.properties.TimeoutStartUSec = grants.guardStartupUs;
  let child, exited, closed, ready, probe, cost, diagnostic = () => null, timing = () => null;
  t.after(() => require('./worker-fixture-process.cjs').stopFixtureProcess(child, closed || exited));
  await createNativeControlSubmitter({ registry: f.registry, role, bindingPolicy, registrationPolicy, command: async (exe, args) => {
    if (exe !== '/usr/bin/systemd-run') throw new Error('FIXTURE_COMMAND_REFUSED');
    const instrumented = grants.childProbe?.role === role, profiled = grants.costProfile === true;
    if (instrumented && profiled) throw new Error('FIXTURE_PROBES_CONFLICT');
    const argv = args.slice(args.indexOf('--') + 2);
    const preload = instrumented ? 'worker-registration-child-probe.cjs' : profiled ? 'worker-registration-cost-preload.cjs' : null;
    child = spawn(process.execPath, preload ? ['--require', path.join(__dirname, preload), ...argv] : argv,
      { stdio: preload ? ['ignore', 'pipe', 'pipe', 'ipc'] : ['ignore', 'pipe', 'pipe'] });
    if (profiled) cost = require('./worker-registration-cost.cjs').connectCostProbe(child, role);
    if (instrumented) {
      const events = [];
      child.on('message', m => { if (['armed', 'paused', 'rechecked', 'reopened'].includes(m?.probe)) events.push(m); });
      probe = { events, send: message => { if (child.connected) child.send(message, () => {}); }, wait(kind) {
        if (events.some(e => e.probe === kind)) return Promise.resolve(events.find(e => e.probe === kind));
        return new Promise((resolve, reject) => {
          const listener = m => { if (m?.probe === kind) { clearTimeout(timer); child.off('message', listener); resolve(m); } };
          const timer = setTimeout(() => { child.off('message', listener); reject(new Error('CHILD_PROBE_EVENT_TIMEOUT')); }, 1500);
          child.on('message', listener);
        });
      } };
    }
    exited = new Promise(resolve => child.once('exit', resolve)); closed = new Promise(resolve => child.once('close', resolve)); diagnostic = collectControlRefusal(child.stderr); timing = collectRegistrationTiming(child.stderr);
    ready = new Promise((resolve, reject) => {
      let out = ''; const timer = setTimeout(() => reject(new Error('FIXTURE_TIMEOUT')), 3500);
      child.stdout.on('data', b => { out += b; if (out.includes('\n')) { clearTimeout(timer); resolve(); } });
      child.once('close', (exitCode, signal) => {
        clearTimeout(timer);
        reject(Object.assign(new Error('FIXTURE_ENTRY_EXIT'), { exitCode, signal, refusal: diagnostic() }));
      });
    });
    // Submission may still be publishing its record when the child exits.
    // Await the original rejection below without creating an unhandled one.
    void ready.catch(() => {});
    return { stdout: '', stderr: '' };
  } }).submit(plan); await ready;
  const spec = await f.registry.read('native-' + role + '-request.json'), uid = process.getuid();
  const group = `/user.slice/user-${uid}.slice/user@${uid}.service/app.slice/` + entry.unit;
  const own = `/user.slice/user-${uid}.slice/user@${uid}.service/app.slice/control-owner.scope`;
  const mount = hierarchy === 'unified-v2' ? '/sys/fs/cgroup' : '/sys/fs/cgroup/systemd';
  const groups = value => hierarchy === 'unified-v2' ? '0::' + value + '\n' : '1:name=systemd:' + value + '\n';
  const props = { ...f.props, Id: entry.unit, MainPID: String(child.pid), InvocationID: crypto.randomBytes(16).toString('hex'), ControlGroup: group,
    Type: role === 'guard' ? 'notify' : 'exec', NotifyAccess: role === 'guard' ? 'main' : 'none',
    ActiveState: role === 'guard' ? 'activating' : 'active', SubState: role === 'guard' ? 'start' : 'running',
    RuntimeMaxUSec: spec.runtimeUs + 'us', TimeoutStartUSec: spec.startupUs + 'us', TimeoutStopUSec: role === 'guard' ? '5s' : '15s',
    InactiveExitTimestampMonotonic: spec.dispatch.monotonicUs,
    ActiveEnterTimestampMonotonic: role === 'guard' ? '0' : (BigInt(spec.dispatch.monotonicUs) + 1000n).toString() };
  f.nativeCalls = []; f.afterControlQuery = null;
  const command = async (exe, args) => {
    if (exe !== '/usr/bin/systemctl' || args[0] !== '--user' || args[1] !== 'show' || args[2] !== entry.unit) throw new Error('FIXTURE_NATIVE_ACTION_REFUSED');
    f.nativeCalls.push([...args]); const stdout = Object.entries(props).map(([k, v]) => k + '=' + v).join('\n') + '\n';
    await f.afterControlQuery?.(); return { stdout, stderr: '' };
  };
  const readText = file => {
    if (file === '/proc/self/cgroup') return groups(own);
    if (file === '/proc/' + child.pid + '/cgroup') return groups(group);
    if (file === '/proc/self/mountinfo') return hierarchy === 'unified-v2' ? '32 20 0:24 / /sys/fs/cgroup rw - cgroup2 cgroup rw\n' :
      '32 20 0:24 / /sys/fs/cgroup/systemd rw - cgroup cgroup rw,name=systemd\n';
    if (file === mount + '/cgroup.procs') return process.pid + '\n';
    if (file === mount + group + '/cgroup.procs') return child.pid + '\n';
    return fs.readFile(file, 'utf8');
  };
  const readdir = async dir => { if (dir === mount + group) return []; throw Object.assign(new Error('fixture missing'), { code: 'ENOENT' }); };
  const makeControlDriver = activationClock => createSystemdInstanceDriver({ registry: f.registry, command, readText, readdir, stagedGuardPolicy: true,
    ...(activationClock ? { activationClock } : {}) });
  const controlDriver = makeControlDriver();
  const controlDefaultDriver = createSystemdInstanceDriver({ registry: f.registry, command, readText, readdir });
  const controlInfo = () => new Promise((resolve, reject) => {
    const q = http.request({ socketPath: path.join(f.directory, role + '-control.sock'), path: '/info', headers: { authorization: 'Bearer ' + f.workspace.token } }, res => {
      let body = ''; res.on('data', b => { body += b; }); res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    }); q.on('error', reject); q.end();
  });
  return Object.assign(f, { role, controlEntry: entry, controlProps: props, controlDriver, controlDefaultDriver, makeControlDriver, controlNativeIO: { command, readText, readdir }, controlProbe: probe, controlCost: cost, controlTerminate: () => child.kill('SIGTERM'), controlInfo, controlPid: child.pid, controlExited: closed, controlDiagnostic: () => diagnostic(), controlTiming: () => timing() });
}
module.exports = { controlFixture };
