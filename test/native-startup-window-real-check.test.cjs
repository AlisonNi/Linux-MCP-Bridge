'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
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
const { sampleClock } = require('../src/worker-activation.cjs');
const A = require('../src/worker-native-startup-abort.cjs');
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts/native-startup-window-real-check.cjs');
const { plan, runCheck, unitProperties, ACK, EVIDENCE, UNIT_PREFIX, BUSINESS_UNITS,
  WAIT_MS, UNTIL_WALL_MS, RUNTIME_MAX_SEC } = require(CLI);

const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const RESULT_FILE = 'native-startup-abort-result.json';
const enoent = () => Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
const render = props => Object.entries(props).map(([k, v]) => k + '=' + v).join('\n') + '\n';
const inert = calls => async (exe, args) => { calls.push({ exe, argv: [...args] }); return { stdout: '', stderr: '' }; };

function virtualClock() {
  const origin = sampleClock();
  let wall = origin.wallMs, mono = BigInt(origin.monotonicUs);
  const clock = () => ({ wallMs: wall, monotonicUs: String(mono), bootId: origin.bootId });
  clock.advance = ms => { wall += ms; mono += BigInt(ms) * 1000n; };
  return clock;
}

test('the window plan is readonly, isolated and explicitly not the three-role product combination', async () => {
  const p = plan();
  assert.equal(p.evidence, EVIDENCE);
  assert.equal(p.confirmationRequired, true);
  assert.equal(p.acknowledgement, 'LOCALBRIDGE_STARTUP_WINDOW_REAL_UNIT_ACK=' + ACK);
  assert.equal(p.window.safetyCapMs, A.ABSOLUTE_SAFETY_MS);
  assert.equal(p.window.startBudgetMs, A.STARTUP_BUDGET_MS);
  assert.ok(p.window.untilWallMs > p.window.safetyCapMs);
  assert.ok(p.window.waitMs > p.window.safetyCapMs);
  assert.ok(p.window.runtimeMaxSec * 1000 > p.window.waitMs);
  assert.equal(p.deploymentReady, false);
  assert.equal(p.threeRoleProductAuthorized, false);
  assert.equal(p.c1c4EvidenceClaimed, false);
  assert.equal(p.productionUnitsChanged, false);
  assert.equal(p.forbidden.includes('three-role native product units'), true);
  assert.equal(p.forbidden.includes('bare PID kill'), true);
  assert.equal(p.evidenceTargets.some(line => line.includes('frozen-window-expired')), true);
  assert.ok(p.isolation.some(line => line.includes('--collect')));
  assert.deepEqual(BUSINESS_UNITS, ['localbridge.service', 'localbridge-tailscaled.service', 'localbridge-worker-lab.service']);
});

test('the window unit properties keep the synthetic role alive past the 51s cap', () => {
  const unit = UNIT_PREFIX + 'a'.repeat(32) + '.service', props = unitProperties(unit);
  assert.equal(props.includes('--unit=' + unit), true);
  assert.equal(props.includes('--collect'), true);
  assert.equal(props.includes('--property=RuntimeMaxSec=' + RUNTIME_MAX_SEC), true);
  assert.equal(props.includes('--property=RuntimeMaxSec=45'), false);
  assert.equal(props.includes('--property=Restart=no'), true);
  assert.equal(props.includes('--property=UMask=0077'), true);
  assert.ok(RUNTIME_MAX_SEC * 1000 > WAIT_MS && UNTIL_WALL_MS > A.ABSOLUTE_SAFETY_MS);
});

test('no acknowledgement means no command and no unit', async () => {
  const calls = [];
  const report = await runCheck({ ack: null, command: inert(calls), stateRoot: os.tmpdir() });
  assert.equal(report.status, 'ack-required');
  assert.equal(calls.length, 0);
  assert.equal(report.commands.length, 0);
});

test('a failed readonly preflight refuses the run before any unit is created', async () => {
  const calls = [];
  const report = await runCheck({ ack: ACK, command: inert(calls), stateRoot: path.join(os.tmpdir(), 'lb-window-preflight-absent') });
  assert.equal(report.status, 'preflight-refused');
  assert.equal(report.preflight.passed, false);
  assert.equal(calls.some(c => c.exe === SYSTEMD_RUN && c.argv.some(a => a.startsWith('--unit='))), false);
});

test('the CLI is plan-only by default and refuses unacknowledged --run', async () => {
  const planned = await execute(process.execPath, [CLI, '--plan'], { cwd: ROOT });
  assert.equal(JSON.parse(planned.stdout).confirmationRequired, true);
  const refused = await execute(process.execPath, [CLI, '--run'], { cwd: ROOT }).catch(e => e);
  assert.equal(refused.code, 1);
  assert.equal(JSON.parse(refused.stdout).status, 'ack-required');
  const help = await execute(process.execPath, [CLI, '--help'], { cwd: ROOT });
  assert.match(help.stdout, /--plan/);
  const bad = await execute(process.execPath, [CLI, '--fix'], { cwd: ROOT }).catch(e => e);
  assert.equal(bad.code, 2);
  assert.match(bad.stderr, /OPTIONS_REFUSED/);
});

// Full-injection harness. The command is a JS double that hard-refuses any
// unregistered argv; no real systemd unit is created by any test below. The
// only real process is one idle Node child supplying a genuine /proc identity.
async function injectedRun(t) {
  const stateRoot = await mkTempDir('.lb-wi-');
  const child = spawn(process.execPath, ['-e',
    'process.stdin.resume(); process.stdin.on("end", () => process.exit(0)); setInterval(() => {}, 2147483647)'],
  { stdio: ['pipe', 'ignore', 'ignore'] });
  t.after(async () => {
    child.stdin.end();
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    await fs.rm(stateRoot, { recursive: true, force: true });
  });
  const uid = process.getuid(), identity = await processIdentity(child.pid), clock = virtualClock();
  const state = {
    unit: null, stopped: false, pid: child.pid, startTime: identity.startTime,
    invocationId: crypto.randomBytes(16).toString('hex'), requires: '-.slice basic.target',
    controlGroupOverride: null, groupProcs: '', eventsPopulated: null, eventsProcs: null,
    createFails: false, onScriptShow: p => p, scriptShowIndex: 0
  };
  const calls = [];
  const group = () => state.controlGroupOverride ||
    `/user.slice/user-${uid}.slice/user@${uid}.service/` + state.unit;
  const activeProps = unit => ({
    Id: unit, LoadState: 'loaded', ActiveState: 'active', SubState: 'running',
    MainPID: String(state.pid), InvocationID: state.invocationId, ControlGroup: group(),
    KillMode: 'control-group', Restart: 'no', UnitFileState: 'transient',
    BindsTo: '', PartOf: '', Requires: state.requires, NoNewPrivileges: 'yes',
    TimeoutStopUSec: '10s', RuntimeMaxUSec: '75s', Transient: 'yes', SendSIGKILL: 'yes',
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
      const props = state.stopped ? absentProps(unit) : activeProps(unit);
      return { stdout: render(scriptShow ? state.onScriptShow(props, ++state.scriptShowIndex) : props), stderr: '' };
    }
    if (exe === SYSTEMCTL && args[1] === '--no-block' && args[2] === 'stop') {
      state.stopped = true;
      return { stdout: '', stderr: '' };
    }
    throw new Error('INJECTED_ARGV_REFUSED: ' + exe + ' ' + args.join(' '));
  };
  const driverReadText = async file => {
    if (file === '/proc/self/cgroup') return `0::/user.slice/user-${uid}.slice/session-fixture.scope\n`;
    if (file === '/proc/self/mountinfo') return '32 20 0:24 / /sys/fs/cgroup rw - cgroup2 cgroup rw\n';
    const base = '/proc/' + state.pid;
    if (file === base + '/stat') return `${state.pid} (injected) S ${Array(18).fill('0').join(' ')} ${state.startTime} 0\n`;
    if (file === base + '/status') return `Uid:\t${uid}\t${uid}\t${uid}\t${uid}\n`;
    if (file === base + '/cgroup') return `0::${group()}\n`;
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
  const run = extra => runCheck({ ack: ACK, command, stateRoot, now: clock,
    wait: async ms => { clock.advance(ms); },
    probeExists: async p => !String(p).startsWith(stateRoot + path.sep + 'startup-window-real-'),
    transientNames: async () => [], readUnitFile, driverReadText, driverReaddir: async () => [], ...extra });
  return { state, calls, stateRoot, clock, run };
}

const stage = (report, name) => report.stages.find(s => s.name === name);

test('an injected window run verifies the 51s cap with a frozen, zero-stop abort result', async t => {
  const h = await injectedRun(t), report = await h.run();
  assert.equal(report.status, 'verified', JSON.stringify(report.verification));
  assert.equal(report.window.isSafetyCap, true);
  assert.equal(report.window.deadlineWall - report.window.S, A.ABSOLUTE_SAFETY_MS);
  assert.equal(report.window.startBudgetMs, A.STARTUP_BUDGET_MS);
  assert.ok(report.abortResult.frozenAt - report.window.S >= A.ABSOLUTE_SAFETY_MS);
  assert.equal(report.abortResult.windowExpiredAtFreeze, true);
  assert.equal(report.abortResult.stopSubmitted, false);
  assert.equal(report.abortResult.cleanupVerified, false);
  assert.equal(report.abortResult.evidencePersisted, true);
  assert.equal(report.abortResult.roles[0].outcome, 'frozen-window-expired');
  assert.equal(report.abortResult.roles[0].refusal, 'WORKER_STARTUP_ABORT_WINDOW_EXPIRED');
  assert.equal(report.abortResult.roles[0].stopSubmitted, false);
  assert.deepEqual(report.verification, { preflightPassed: true, windowIsSafetyCap: true,
    upperBoundProbed: true, windowExpiredAtFreeze: true, noAbortStop: true, evidenceFrozen: true,
    postClosureRefused: true, unitCollected: true, cgroupEmpty: true, cleanupQuota: true });
  assert.deepEqual(report.cleanup, { stopped: true, reason: 'SUBMIT_NEVER_SENT' });
  assert.equal(report.actionQuota.stopCalls, 1);
  assert.equal(report.actionQuota.systemdRunCalls, 1);
  assert.equal(report.actionQuota.readonlyHelpCalls, 1);
  assert.equal(report.actionQuota.forbiddenCommands, 0);
  assert.deepEqual(report.actionQuota.stopTargets, [report.unit]);
  assert.deepEqual(stage(report, 'post-closure-adapter-refusal').value,
    { refusal: 'WORKER_STARTUP_ABORT_PERMIT_INVALID', stopSubmitted: false });
  assert.ok(h.calls.every(c => c.exe === SYSTEMCTL || c.exe === SYSTEMD_RUN));
  assert.equal(h.calls.filter(c => c.exe === SYSTEMD_RUN && c.argv.some(a => a.startsWith('--unit='))).length, 1);
  const frozen = JSON.parse(await fs.readFile(path.join(report.evidenceDirectory, 'r', RESULT_FILE), 'utf8'));
  assert.equal(frozen.windowExpiredAtFreeze, true);
  assert.equal(frozen.cleanupVerified, false);
  assert.equal(frozen.stopSubmitted, false);
  const persisted = JSON.parse(await fs.readFile(path.join(report.evidenceDirectory, 'report.json'), 'utf8'));
  assert.equal(persisted.status, 'verified');
});

test('a run that has not crossed W never claims the upper bound was probed', async t => {
  const h = await injectedRun(t), report = await h.run({ waitMs: 1000 });
  assert.equal(report.status, 'window-expired-abort-failed');
  assert.equal(report.abortResult, null);
  assert.equal(stage(report, 'window-expired-abort-refusal').status, 'unverified');
  assert.equal(report.actionQuota.stopCalls, 1, 'the unsubmitted unit is still retired exactly once');
  assert.equal(report.verification, null);
});

test('a deadline shorter than the 51s cap is never reported as the safety cap', async t => {
  const h = await injectedRun(t), report = await h.run({ untilWallMs: 10000 });
  assert.equal(report.status, 'unverified');
  assert.equal(report.window.isSafetyCap, false);
  assert.equal(report.verification.windowIsSafetyCap, false);
  assert.equal(report.verification.upperBoundProbed, true);
});

test('a populated cgroup after cleanup is never verified', async t => {
  const h = await injectedRun(t);
  h.state.eventsPopulated = '1'; h.state.eventsProcs = String(h.state.pid);
  const report = await h.run();
  assert.equal(report.status, 'unverified');
  assert.equal(report.verification.cgroupEmpty, false);
});

test('an unknown real Requires refuses the active observation and still retires this run unit', async t => {
  const h = await injectedRun(t);
  h.state.requires = '-.slice basic.target localbridge.service';
  const report = await h.run();
  assert.equal(report.status, 'unit-not-active');
  assert.equal(stage(report, 'real-unit-active-observation').code, 'WORKER_REAL_UNIT_REQUIRES_UNVERIFIED');
  assert.deepEqual(report.cleanup, { stopped: true, reason: 'SUBMIT_NEVER_SENT' });
  assert.equal(report.actionQuota.stopCalls, 1);
  assert.deepEqual(report.actionQuota.stopTargets, [report.unit]);
  assert.equal(stage(report, 'in-window-identity-and-quota'), undefined);
});

test('a failed in-window identity preparation retires the unit exactly once', async t => {
  const h = await injectedRun(t);
  h.state.controlGroupOverride = '/foreign.slice/injected';
  const report = await h.run();
  assert.equal(report.status, 'in-window-preparation-failed');
  assert.equal(stage(report, 'in-window-identity-and-quota').status, 'unverified');
  assert.equal(report.actionQuota.stopCalls, 1);
  assert.equal(report.actionQuota.systemdRunCalls, 1);
});

test('a changed cleanup identity refuses every stop and stays unverified', async t => {
  const h = await injectedRun(t);
  h.state.onScriptShow = (p, i) => i >= 2 ? { ...p, InvocationID: 'a'.repeat(32) } : p;
  const report = await h.run();
  assert.equal(report.status, 'unverified');
  assert.deepEqual(report.cleanup, { stopped: false, reason: 'IDENTITY_MISMATCH' });
  assert.equal(report.verification.unitCollected, false);
  assert.equal(report.verification.cleanupQuota, false);
  assert.equal(report.actionQuota.stopCalls, 0);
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
