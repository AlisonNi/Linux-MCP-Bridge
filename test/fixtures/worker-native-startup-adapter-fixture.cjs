'use strict';
// Local-only injected harness for the PRODUCTION systemd startup-abort adapter.
// Evidence level: LOCAL CONTROLLED INJECTION. No real systemd unit, no real
// systemctl/systemd-run, no kill of any managed unit. Every show/stop is a
// recorded JS substitute; /proc and cgroup reads are injected text. The only
// real processes are three idle JS-only children supplying genuine /proc
// identities; they are cleaned up by the test, never stopped as units.
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const { createSystemdInstanceDriver } = require('../../src/worker-systemd.cjs');
const { abortFixture } = require('./worker-native-startup-abort-fixture.cjs');
const A = require('../../src/worker-native-startup-abort.cjs');
const ROLES = ['worker', 'controller', 'guard'];
const hex = () => crypto.randomBytes(16).toString('hex');
const enoent = () => Object.assign(new Error('ENOENT'), { code: 'ENOENT' });

async function adapterFixture(t, options = {}) {
  const f = await abortFixture(t, options);
  const uid = process.getuid();
  const prefix = `/user.slice/user-${uid}.slice/user@${uid}.service/app.slice/`;
  const ownGroup = `/user.slice/user-${uid}.slice/session-fixture.scope`;
  const bootId = (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();
  const children = [];
  t.after(() => { for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGTERM'); });

  f.calls = []; f.stops = []; f.states = new Map(); f.showIndex = new Map();
  f.ownGroup = ownGroup; f.onShow = null; f.onStop = null; f.afterStop = null;
  for (const role of ROLES) {
    const unit = f.units[role];
    // The stdin pipe is a second cleanup barrier: if the parent disappears
    // before t.after() runs, EOF still terminates this JS-only substitute.
    const child = spawn(process.execPath, ['-e',
      'process.stdin.resume(); process.stdin.on("end", () => process.exit(0)); setInterval(() => {}, 2147483647)'],
    { stdio: ['pipe', 'ignore', 'ignore'] });
    children.push(child);
    const identity = await processIdentity(child.pid);
    const controlGroup = prefix + unit;
    const props = {
      Id: unit, LoadState: 'loaded', ActiveState: 'active', SubState: 'running',
      MainPID: String(child.pid), InvocationID: hex(), ControlGroup: controlGroup,
      KillMode: 'control-group', Restart: 'no', UnitFileState: 'transient',
      // Real systemd v245 transient user service: Requires=-.slice basic.target.
      BindsTo: '', PartOf: '', Requires: '-.slice basic.target', NoNewPrivileges: 'yes',
      TimeoutStopUSec: role === 'guard' ? '5s' : '15s',
      RuntimeMaxUSec: role === 'guard' ? '1min' : '30min',
      Transient: 'yes', SendSIGKILL: 'yes', UMask: '0077',
      Type: role === 'guard' ? 'notify' : 'exec',
      NotifyAccess: role === 'guard' ? 'main' : 'none',
      TimeoutStartUSec: '1500ms', InactiveExitTimestampMonotonic: '1000',
      ActiveEnterTimestampMonotonic: '2000'
    };
    f.states.set(unit, { role, unit, pid: child.pid, startTime: identity.startTime,
      controlGroup, props, alive: true, residual: false, gone: false });
  }
  f.state = unit => {
    const s = f.states.get(unit);
    if (!s) throw new Error('ADAPTER_FIXTURE_TARGET_REFUSED');
    return s;
  };
  // Only the exact two argv shapes the production adapter may emit are served.
  // Anything else is a hard refusal, so a regression can never reach a real
  // systemctl invocation even if command injection is accidentally dropped.
  f.command = async (exe, args, commandOptions) => {
    if (exe !== '/usr/bin/systemctl') throw new Error('ADAPTER_FIXTURE_EXEC_REFUSED');
    f.calls.push(Object.freeze({ args: [...args], maxBuffer: commandOptions.maxBuffer, timeout: commandOptions.timeout }));
    if (args.slice(0, 3).join(' ') === '--user --no-block stop') {
      const unit = args[3];
      f.state(unit);
      if (args.length !== 4) throw new Error('ADAPTER_FIXTURE_ARGV_REFUSED');
      f.stops.push(unit);
      let answer;
      if (f.onStop) answer = await f.onStop(unit);
      if (answer !== undefined) return answer;
      const s = f.state(unit);
      s.props = { ...s.props, LoadState: 'not-found', ActiveState: 'inactive',
        MainPID: '0', InvocationID: '', ControlGroup: '' };
      s.alive = false; s.residual = false; s.gone = true;
      if (f.afterStop) await f.afterStop(s);
      return { stdout: '', stderr: '' };
    }
    if (args.slice(0, 2).join(' ') === '--user show') {
      const unit = args[2], s = f.state(unit), index = (f.showIndex.get(unit) || 0) + 1;
      f.showIndex.set(unit, index);
      let payload = { ...s.props };
      if (f.onShow) payload = (await f.onShow(unit, index, payload)) || payload;
      const stdout = Object.entries(payload).map(([k, v]) => k + '=' + v).join('\n') + '\n';
      if (s.gone) throw Object.assign(new Error('unit missing'), { code: 1, stdout });
      return { stdout, stderr: '' };
    }
    throw new Error('ADAPTER_FIXTURE_ARGV_REFUSED');
  };
  f.adapterReadText = async file => {
    if (file === '/proc/self/cgroup') return `0::${f.ownGroup}\n`;
    if (file === '/proc/self/mountinfo') return '32 20 0:24 / /sys/fs/cgroup rw - cgroup2 cgroup rw\n';
    if (file === '/proc/sys/kernel/random/boot_id') return bootId + '\n';
    if (file === '/sys/fs/cgroup/cgroup.procs') return '1\n';
    for (const s of f.states.values()) {
      const base = '/proc/' + s.pid;
      if (file === base + '/stat') {
        if (!s.alive) throw enoent();
        return `${s.pid} (adapter-fixture) S ${Array(18).fill('0').join(' ')} ${s.startTime} 0\n`;
      }
      if (file === base + '/status') {
        if (!s.alive) throw enoent();
        return `Uid:\t${uid}\t${uid}\t${uid}\t${uid}\n`;
      }
      if (file === base + '/cgroup') {
        if (!s.alive) throw enoent();
        return `0::${s.controlGroup}\n`;
      }
      if (file === '/sys/fs/cgroup' + s.controlGroup + '/cgroup.procs')
        return s.alive || s.residual ? String(s.pid) + '\n' : '';
    }
    throw enoent();
  };
  f.adapterReaddir = async () => [];
  f.adapter = createSystemdInstanceDriver({ registry: f.registry, command: f.command,
    startupAbortAdapter: true, startupAbortCommand: f.command, startupAbortQuery: f.command,
    readText: f.adapterReadText, readdir: f.adapterReaddir, stagedGuardPolicy: false });
  f.plain = createSystemdInstanceDriver({ registry: f.registry, command: f.command,
    readText: f.adapterReadText, readdir: f.adapterReaddir, stagedGuardPolicy: false });
  f.armAll = () => { f.arm(); for (const role of ROLES) f.register(role); return f.permit; };
  f.runAdapter = (reason = 'startup-failed') => A.executeStartupAbort({ registry: f.registry,
    driver: f.adapter, permit: f.permit, reason });
  f.identity = async unit => f.adapter.startupIdentity(unit, { permit: f.permit, phase: 'preflight' });
  return f;
}
module.exports = { adapterFixture, ROLES };
