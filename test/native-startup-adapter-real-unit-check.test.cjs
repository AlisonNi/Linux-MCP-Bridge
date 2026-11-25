'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// Plan/gate regressions for the REAL unit checker. These tests NEVER create,
// stop or inspect a real unit: --run is only driven with injected commands that
// fail the readonly preflight, so no systemd-run can ever be reached.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const crypto = require('node:crypto');
const execute = promisify(execFile);
const { processIdentity } = require('../src/worker-prototype.cjs');
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts/native-startup-adapter-real-unit-check.cjs');
const { plan, runCheck, preflight, unitProperties, roleSource, commandQuota, EXPECTED_REQUIRES,
  ACK, EVIDENCE, UNIT_PREFIX, BUSINESS_UNITS } = require(CLI);

const inert = calls => async (exe, args) => { calls.push({ exe, argv: [...args] }); return { stdout: '', stderr: '' }; };
const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const enoent = () => Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
const render = props => Object.entries(props).map(([k, v]) => k + '=' + v).join('\n') + '\n';

test('the plan is read-only, scoped to one isolated unit and records the acknowledgement', () => {
  const p = plan();
  assert.equal(p.evidence, EVIDENCE);
  assert.equal(p.confirmationRequired, true);
  assert.equal(p.acknowledgement, 'LOCALBRIDGE_STARTUP_ADAPTER_REAL_UNIT_ACK=' + ACK);
  assert.equal(p.deploymentReady, false);
  assert.equal(p.productionUnitsChanged, false);
  assert.equal(p.publicAccess, false);
  assert.equal(p.lingerChanged, false);
  assert.equal(p.commands.length, 3);
  assert.ok(p.isolation.some(line => line.includes('--collect')));
  assert.ok(p.evidenceTargets.some(line => line.includes('-.slice basic.target')));
  assert.ok(p.preflight.includes('business units recorded as out of scope'));
  assert.ok(p.forbidden.includes('three-role native product combination'));
  assert.ok(p.forbidden.includes('business unit stop'));
  assert.ok(p.forbidden.includes('kill/pkill'));
  assert.ok(p.forbidden.some(line => line.includes('Git')));
});

test('unit properties are transient, collected and within the production policy', () => {
  const unit = UNIT_PREFIX + 'a'.repeat(32) + '.service';
  const args = unitProperties(unit);
  assert.ok(args.includes('--user'));
  assert.ok(args.includes('--collect'));
  assert.ok(args.includes('--unit=' + unit));
  for (const property of ['Type=exec', 'KillMode=control-group', 'SendSIGKILL=yes', 'Restart=no',
    'UMask=0077', 'NoNewPrivileges=yes', 'TimeoutStopSec=10', 'RuntimeMaxSec=45', 'Nice=10'])
    assert.ok(args.includes('--property=' + property), property);
  assert.ok(!args.some(a => /kill|pkill|linger|daemon-reload/.test(a)));
  const source = roleSource('/private/state');
  assert.ok(source.includes('role.json'));
  assert.ok(!/kill|pkill|systemctl|systemd-run/.test(source));
  for (const name of BUSINESS_UNITS) assert.ok(!source.includes(name) && !args.includes(name));
});

test('the v245 implicit root slice is allowed by both the checker and the production policy', async () => {
  const production = await fs.readFile(path.join(ROOT, 'src/worker-systemd.cjs'), 'utf8');
  const checker = await fs.readFile(CLI, 'utf8');
  assert.deepEqual([...EXPECTED_REQUIRES].sort(), ['-.slice', 'basic.target', 'sysinit.target']);
  for (const name of EXPECTED_REQUIRES) {
    const literal = "'" + name + "'";
    assert.ok(production.includes(literal), name + ': production policy');
    assert.ok(checker.includes(literal), name + ': real unit checker');
  }
  assert.ok(/ALLOWED_REQUIRES\.includes\(name\)/.test(production), 'production policy uses the shared allow-list');
});

test('the action quota counts only unit-creating systemd-run calls and names exactly this run\'s unit', () => {
  const unit = UNIT_PREFIX + 'b'.repeat(32) + '.service', run = '/usr/bin/systemd-run', ctl = '/usr/bin/systemctl';
  const quota = commandQuota([
    { exe: run, argv: ['--help'] },
    { exe: run, argv: ['--user', '--collect', '--unit=' + unit] },
    { exe: ctl, argv: ['--user', 'show', unit, '-p', 'Requires'] },
    { exe: ctl, argv: ['--user', '--no-block', 'stop', unit] }
  ]);
  assert.equal(quota.systemdRunCalls, 1);
  assert.deepEqual(quota.systemdRunUnitTargets, ['--unit=' + unit]);
  assert.equal(quota.readonlyHelpCalls, 1);
  assert.equal(quota.stopCalls, 1);
  assert.deepEqual(quota.stopTargets, [unit]);
  assert.equal(quota.forbiddenCommands, 0);
  const none = commandQuota([{ exe: run, argv: ['--help'] }, { exe: ctl, argv: ['--user', 'show', unit] }]);
  assert.equal(none.systemdRunCalls, 0);
  assert.equal(none.stopCalls, 0);
  assert.equal(none.readonlyHelpCalls, 1);
});

test('no acknowledgement means no command and no unit', async () => {
  const calls = [];
  const result = await runCheck({ ack: null, command: inert(calls) });
  assert.equal(result.status, 'ack-required');
  assert.equal(result.deploymentReady, false);
  assert.deepEqual(result.commands, []);
  assert.deepEqual(calls, []);
  const wrong = await runCheck({ ack: 'GUESS', command: inert(calls) });
  assert.equal(wrong.status, 'ack-required');
  assert.deepEqual(calls, []);
});

test('a failed readonly preflight refuses before any systemd-run or file write', async () => {
  const calls = [], stateRoot = path.join(os.tmpdir(), '.lb-real-unit-test-' + Date.now());
  const result = await runCheck({ ack: ACK, command: inert(calls), stateRoot });
  assert.equal(result.status, 'preflight-refused');
  assert.equal(result.preflight.passed, false);
  assert.ok(result.preflight.checks.some(c => c.name === 'user-manager-running' && !c.passed));
  const submitted = calls.filter(c => c.exe === '/usr/bin/systemd-run' && c.argv.some(a => a.startsWith('--unit=')));
  assert.deepEqual(submitted, [], 'no unit creation may be attempted');
  assert.ok(calls.filter(c => c.exe === '/usr/bin/systemd-run').every(c => c.argv.includes('--help')),
    'the only systemd-run probe is the readonly --help');
  assert.ok(!calls.some(c => c.argv.includes('stop')));
  await assert.rejects(fs.lstat(stateRoot), /ENOENT/);
});

test('each preflight check can be driven to a failure by injected command output', async () => {
  const emptyCalls = [], empty = await preflight({ command: inert(emptyCalls),
    unit: UNIT_PREFIX + 'x.service', stateDirectory: '/nonexistent/lb-real-unit-test' });
  assert.equal(empty.passed, false);
  assert.equal(empty.checks.find(c => c.name === 'user-manager-running').passed, false);
  assert.equal(empty.checks.find(c => c.name === 'collect-supported').passed, false);
  assert.equal(empty.checks.find(c => c.name === 'business-units-out-of-scope').passed, true);
  assert.equal(empty.checks.find(c => c.name === 'private-directory-absent').passed, true);
});

test('the CLI defaults to plan-only and refuses --run without the acknowledgement', async () => {
  const planned = await execute(process.execPath, [CLI, '--plan'], { cwd: ROOT });
  assert.equal(JSON.parse(planned.stdout).evidence, EVIDENCE);
  const refused = await execute(process.execPath, [CLI, '--run'], { cwd: ROOT,
    env: { ...process.env, LOCALBRIDGE_STARTUP_ADAPTER_REAL_UNIT_ACK: '' } }).catch(e => e);
  assert.equal(refused.code, 2);
  assert.match(refused.stderr, /ACK_REQUIRED/);
  const bad = await execute(process.execPath, [CLI, '--fix'], { cwd: ROOT }).catch(e => e);
  assert.equal(bad.code, 2);
  assert.match(bad.stderr, /OPTIONS_REFUSED/);
});

// Full-injection harness for --run. No real systemd unit is ever created: the
// command is a JS double that hard-refuses any unregistered argv, and every
// clock, /proc, cgroup and file probe is injectable. The only real process is
// one idle Node child supplying a genuine /proc identity.
async function injectedRun(t) {
  const stateRoot = await mkTempDir('.lb-ui-');
  const child = spawn(process.execPath, ['-e',
    'process.stdin.resume(); process.stdin.on("end", () => process.exit(0)); setInterval(() => {}, 2147483647)'],
  { stdio: ['pipe', 'ignore', 'ignore'] });
  t.after(async () => {
    child.stdin.end();
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    await fs.rm(stateRoot, { recursive: true, force: true });
  });
  const uid = process.getuid(), identity = await processIdentity(child.pid);
  const state = {
    unit: null, stopped: false, pid: child.pid, startTime: identity.startTime,
    invocationId: crypto.randomBytes(16).toString('hex'), requires: '-.slice basic.target',
    controlGroupOverride: null, procAliveAfterStop: false, groupProcs: '',
    eventsPopulated: null, eventsProcs: null, afterStopOverrides: {},
    onScriptShow: p => p, onDriverQuery: p => p, stopAnswer: null, createFails: false,
    scriptShowIndex: 0, driverQueryIndex: 0
  };
  const calls = [];
  const group = () => state.controlGroupOverride ||
    `/user.slice/user-${uid}.slice/user@${uid}.service/` + state.unit;
  const activeProps = unit => ({
    Id: unit, LoadState: 'loaded', ActiveState: 'active', SubState: 'running',
    MainPID: String(state.pid), InvocationID: state.invocationId, ControlGroup: group(),
    KillMode: 'control-group', Restart: 'no', UnitFileState: 'transient',
    BindsTo: '', PartOf: '', Requires: state.requires, NoNewPrivileges: 'yes',
    TimeoutStopUSec: '10s', RuntimeMaxUSec: '45s', Transient: 'yes', SendSIGKILL: 'yes',
    UMask: '0077', Type: 'exec', NotifyAccess: 'none', TimeoutStartUSec: '5s',
    InactiveExitTimestampMonotonic: '1000', ActiveEnterTimestampMonotonic: '2000'
  });
  const absentProps = unit => ({ ...activeProps(unit), LoadState: 'not-found', ActiveState: 'inactive',
    SubState: 'dead', MainPID: '0', InvocationID: '', ControlGroup: '', Requires: '',
    UnitFileState: '', Transient: 'no', UMask: '0002', Type: '', TimeoutStartUSec: '1min 30s',
    InactiveExitTimestampMonotonic: '0', ActiveEnterTimestampMonotonic: '0' });
  const command = async (exe, args) => {
    calls.push({ exe, argv: [...args] });
    if (exe === SYSTEMD_RUN && args.includes('--help')) return { stdout: 'usage: systemd-run --collect', stderr: '' };
    if (exe === SYSTEMCTL && args[1] === 'is-system-running') return { stdout: 'running\n', stderr: '' };
    if (exe === SYSTEMCTL && args[1] === 'list-units') return { stdout: '', stderr: '' };
    if (exe === SYSTEMD_RUN && args.some(a => a.startsWith('--unit='))) {
      if (state.createFails) throw new Error('INJECTED_CREATE_FAILED');
      state.unit = args.find(a => a.startsWith('--unit=')).slice('--unit='.length);
      return { stdout: '', stderr: '' };
    }
    if (exe === SYSTEMCTL && args[1] === 'show') {
      const unit = args[2], scriptShow = args[10] === 'SubState';
      if (!state.unit) state.unit = unit;
      const props = state.stopped ? { ...absentProps(unit), ...state.afterStopOverrides } : activeProps(unit);
      return { stdout: render(scriptShow ? state.onScriptShow(props, ++state.scriptShowIndex)
        : state.onDriverQuery(props, ++state.driverQueryIndex)), stderr: '' };
    }
    if (exe === SYSTEMCTL && args[1] === '--no-block' && args[2] === 'stop') {
      state.stopped = true;
      return state.stopAnswer || { stdout: '', stderr: '' };
    }
    throw new Error('INJECTED_ARGV_REFUSED: ' + exe + ' ' + args.join(' '));
  };
  const driverReadText = async file => {
    if (file === '/proc/self/cgroup') return `0::/user.slice/user-${uid}.slice/session-fixture.scope\n`;
    if (file === '/proc/self/mountinfo') return '32 20 0:24 / /sys/fs/cgroup rw - cgroup2 cgroup rw\n';
    const base = '/proc/' + state.pid, dead = state.stopped && !state.procAliveAfterStop;
    if (file === base + '/stat') {
      if (dead) throw enoent();
      return `${state.pid} (injected) S ${Array(18).fill('0').join(' ')} ${state.startTime} 0\n`;
    }
    if (file === base + '/status') {
      if (dead) throw enoent();
      return `Uid:\t${uid}\t${uid}\t${uid}\t${uid}\n`;
    }
    if (file === base + '/cgroup') {
      if (dead) throw enoent();
      return `0::${group()}\n`;
    }
    if (file === '/sys/fs/cgroup/cgroup.procs') return '1\n';
    if (file === '/sys/fs/cgroup' + group() + '/cgroup.procs') return state.groupProcs;
    throw enoent();
  };
  const readUnitFile = async file => {
    if (file.endsWith('/cgroup.events')) {
      if (state.eventsPopulated === null) throw enoent();
      return `populated ${state.eventsPopulated}\n`;
    }
    if (file.endsWith('/cgroup.procs')) {
      if (state.eventsProcs === null) throw enoent();
      return state.eventsProcs;
    }
    throw enoent();
  };
  const run = extra => runCheck({ ack: ACK, command, stateRoot,
    probeExists: async p => !String(p).startsWith(stateRoot + path.sep + 'startup-adapter-real-'),
    transientNames: async () => [], wait: async () => {},
    readUnitFile, driverReadText, driverReaddir: async () => [], ...extra });
  return { state, calls, stateRoot, run };
}

const stage = (report, name) => report.stages.find(s => s.name === name);

test('an injected --run verifies only with a complete exit, collected unit, empty cgroup, exact quota and an in-window clock', async t => {
  const h = await injectedRun(t), report = await h.run();
  assert.equal(report.status, 'verified', JSON.stringify(report.verification));
  assert.deepEqual(report.verification, { stagesVerified: true, exitObserved: true, terminalCollected: true,
    cgroupEmpty: true, actionQuotaOk: true, withinSafetyCap: true });
  assert.equal(report.stages.length, 9);
  assert.equal(report.realIdentity.requires, '-.slice basic.target');
  assert.equal(report.realIdentity.invocationId, h.state.invocationId);
  assert.equal(report.actionQuota.stopCalls, 1);
  assert.deepEqual(report.actionQuota.stopTargets, [report.unit]);
  assert.equal(report.actionQuota.systemdRunCalls, 1);
  assert.equal(report.actionQuota.readonlyHelpCalls, 1);
  assert.equal(report.actionQuota.forbiddenCommands, 0);
  assert.ok(h.calls.every(c => c.exe === SYSTEMCTL || c.exe === SYSTEMD_RUN));
  assert.equal(h.calls.filter(c => c.exe === SYSTEMD_RUN && c.argv.some(a => a.startsWith('--unit='))).length, 1);
  const persisted = JSON.parse(await fs.readFile(path.join(report.evidenceDirectory, 'report.json'), 'utf8'));
  assert.equal(persisted.status, 'verified');
  assert.equal(persisted.verification.exitObserved, true);
  assert.equal(persisted.verification.withinSafetyCap, true);
});

for (const [name, configure, flag] of [
  ['a surviving process', s => { s.procAliveAfterStop = true; }, 'exitObserved'],
  ['a residual cgroup process', s => { s.groupProcs = String(s.pid) + '\n'; }, 'exitObserved'],
  ['a unit that was never collected', s => { s.afterStopOverrides = { LoadState: 'loaded', ActiveState: 'inactive' }; }, 'exitObserved'],
  ['a replaced InvocationID', s => { s.afterStopOverrides = { InvocationID: 'f'.repeat(32) }; }, 'exitObserved'],
  ['a changed independent snapshot', s => { s.onDriverQuery = (p, i) => i === 6 ? { ...p, UMask: '0022' } : p; }, 'exitObserved'],
  ['an unverified terminal state', s => { s.onScriptShow = (p, i) => i === 3 ? { ...p, LoadState: 'loaded', ActiveState: 'active' } : p; }, 'terminalCollected'],
  ['a retained unit', s => { s.onScriptShow = (p, i) => i === 3 ? { ...p, LoadState: 'loaded', ActiveState: 'inactive' } : p; }, 'terminalCollected'],
  ['a failed unit', s => { s.onScriptShow = (p, i) => i === 3 ? { ...p, LoadState: 'loaded', ActiveState: 'failed' } : p; }, 'terminalCollected'],
  ['a populated cgroup', s => { s.eventsPopulated = '1'; s.eventsProcs = String(s.pid); }, 'cgroupEmpty']
]) test(`an injected --run with ${name} is never verified`, async t => {
  const h = await injectedRun(t);
  configure(h.state);
  const report = await h.run();
  assert.equal(report.status, 'unverified');
  assert.equal(report.verification[flag], false, flag);
  assert.equal(report.actionQuota.stopCalls, 1);
});

test('an elapsed time beyond the 51s cap downgrades an otherwise complete run', async t => {
  const h = await injectedRun(t);
  let tick = 0;
  const report = await h.run({ wallNow: () => { const now = Date.now(); return tick++ === 0 ? now : now + 52000; } });
  assert.equal(report.windowObserved.withinSafetyCap, false);
  assert.equal(report.verification.withinSafetyCap, false);
  assert.equal(report.verification.exitObserved, true);
  assert.equal(report.status, 'unverified');
});

test('an unknown real Requires refuses the active observation and still stops only this run unit', async t => {
  const h = await injectedRun(t);
  h.state.requires = '-.slice basic.target localbridge.service';
  const report = await h.run();
  assert.equal(report.status, 'unit-not-active');
  assert.equal(stage(report, 'real-unit-active-observation').code, 'WORKER_REAL_UNIT_REQUIRES_UNVERIFIED');
  assert.equal(report.firstObservation.Requires, h.state.requires);
  assert.deepEqual(stage(report, 'failure-cleanup-stop').value, { stopped: true, reason: 'SUBMIT_NEVER_SENT' });
  assert.equal(report.actionQuota.stopCalls, 1);
  assert.deepEqual(report.actionQuota.stopTargets, [report.unit]);
  assert.equal(stage(report, 'production-startup-identity'), undefined);
});

test('a failed production identity stops exactly once and never claims a verified exit', async t => {
  const h = await injectedRun(t);
  h.state.controlGroupOverride = '/foreign.slice/injected';
  const report = await h.run();
  assert.equal(report.status, 'unverified');
  assert.equal(stage(report, 'production-startup-identity').status, 'unverified');
  assert.deepEqual(stage(report, 'failure-cleanup-stop').value, { stopped: true, reason: 'SUBMIT_NEVER_SENT' });
  assert.equal(report.actionQuota.stopCalls, 1);
  assert.equal(report.verification.exitObserved, false);
});

test('an uncertain stop ACK is recorded once and never replayed by the failure cleanup', async t => {
  const h = await injectedRun(t);
  h.state.stopAnswer = { stdout: '', stderr: '', exitCode: 1 };
  const report = await h.run();
  assert.equal(report.status, 'unverified');
  assert.equal(stage(report, 'production-abort-submit').code, 'WORKER_SYSTEMD_STOP_UNCERTAIN');
  assert.deepEqual(stage(report, 'failure-cleanup-stop').value, { stopped: false, reason: 'SUBMIT_ALREADY_SENT' });
  assert.equal(report.actionQuota.stopCalls, 1);
});

test('a failed unit creation stops nothing and never reaches the adapter', async t => {
  const h = await injectedRun(t);
  h.state.createFails = true;
  const report = await h.run();
  assert.equal(report.status, 'unit-submit-failed');
  assert.equal(report.actionQuota.stopCalls, 0);
  assert.equal(stage(report, 'real-unit-active-observation'), undefined);
  assert.equal(report.verification, null);
});
