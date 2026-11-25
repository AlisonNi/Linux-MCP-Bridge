'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// M-P2-NATIVE-STARTUP-ABSENT-TARGET-REAL-01 regressions. Every run below is
// fully injected: no real systemd unit is created, started or stopped. The
// command double hard-refuses unregistered argv; the production module under
// test is src/worker-native-startup-abort.cjs (executeStartupAbort).
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const crypto = require('node:crypto');
const execute = promisify(execFile);
const A = require('../src/worker-native-startup-abort.cjs');
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts/native-startup-absent-target-real-check.cjs');
const { plan, runCheck, absentRoleSource, show, ACK, EVIDENCE, UNIT_PREFIX,
  BUSINESS_UNITS } = require(CLI);

const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const RESULT_FILE = 'native-startup-abort-result.json';
const enoent = () => Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
const render = props => Object.entries(props).map(([k, v]) => k + '=' + v).join('\n') + '\n';
const inert = calls => async (exe, args) => { calls.push({ exe, argv: [...args] }); return { stdout: '', stderr: '' }; };
const stage = (report, name) => report.stages.find(s => s.name === name);

test('the plan is readonly, isolated and records the admission/branch boundary', () => {
  const p = plan();
  assert.equal(p.evidence, EVIDENCE);
  assert.equal(p.confirmationRequired, true);
  assert.equal(p.acknowledgement, 'LOCALBRIDGE_STARTUP_ABSENT_TARGET_REAL_ACK=' + ACK);
  assert.equal(p.deploymentReady, false);
  assert.equal(p.threeRoleProductAuthorized, false);
  assert.equal(p.c1c4EvidenceClaimed, false);
  assert.equal(p.productionUnitsChanged, false);
  assert.equal(p.publicAccess, false);
  assert.equal(p.admissionBoundary.admittedTrueUnreachable, true);
  assert.equal(p.admissionBoundary.failedBranchesOutOfScope, true);
  assert.match(p.admissionBoundary.note, /unit-retained/);
  assert.ok(p.scope.includes('NOT admission'));
  assert.ok(p.isolation.some(line => line.includes('--collect')));
  assert.ok(p.evidenceTargets.some(line => line.includes('frozen-identity-unverified')));
  assert.ok(p.evidenceTargets.some(line => line.includes('absent=true')));
  for (const forbidden of ['removing --collect', 'reset-failed', 'second systemd-run with the same name',
    'allowStop=true', 'daemon-reload', 'bare PID kill', 'pkill']) assert.ok(p.forbidden.includes(forbidden));
  assert.deepEqual(BUSINESS_UNITS, ['localbridge.service', 'localbridge-tailscaled.service', 'localbridge-worker-lab.service']);
});

test('the synthetic role exits only on the private release signal and never removes --collect', () => {
  const source = absentRoleSource('/private/run');
  assert.match(source, /release\.json/);
  assert.match(source, /role\.json/);
  assert.match(source, /process\.exit\(0\)/);
  assert.match(source, /0o600/);
  assert.equal(source.includes('setInterval'), false);
  assert.equal(source.includes('systemctl'), false);
  assert.equal(source.includes('--collect'), false);
});

test('no acknowledgement means no command, no file and no unit', async () => {
  const calls = [];
  const report = await runCheck({ ack: null, command: inert(calls), stateRoot: os.tmpdir() });
  assert.equal(report.status, 'ack-required');
  assert.equal(calls.length, 0);
  assert.equal(report.commands.length, 0);
  assert.equal(report.evidenceDirectory, undefined);
});

test('a failed readonly preflight refuses the run before any unit is created', async () => {
  const calls = [];
  const report = await runCheck({ ack: ACK, command: inert(calls),
    stateRoot: path.join(os.tmpdir(), 'lb-absent-preflight-absent'),
    transientNames: async () => [UNIT_PREFIX + 'leftover.service'] });
  assert.equal(report.status, 'preflight-refused');
  assert.equal(report.preflight.passed, false);
  assert.equal(calls.some(c => c.exe === SYSTEMD_RUN && c.argv.some(a => a.startsWith('--unit='))), false);
});

test('the CLI is plan-only by default and refuses unacknowledged --run and unknown modes', async () => {
  const planned = await execute(process.execPath, [CLI, '--plan'], { cwd: ROOT });
  assert.equal(JSON.parse(planned.stdout).confirmationRequired, true);
  const refused = await execute(process.execPath, [CLI, '--run'], { cwd: ROOT }).catch(e => e);
  assert.equal(refused.code, 1);
  assert.equal(JSON.parse(refused.stdout).status, 'ack-required');
  const help = await execute(process.execPath, [CLI, '--help'], { cwd: ROOT });
  assert.match(help.stdout, /--plan/);
  const bad = await execute(process.execPath, [CLI, '--fix'], { cwd: ROOT }).catch(e => e);
  assert.equal(bad.code, 2);
  assert.match(bad.stderr, /ABSENT_TARGET_OPTIONS_REFUSED/);
});

// Full-injection harness. `now` stays on the real sampleClock (this run never
// crosses W). `wait` is a no-op so polling loops stay deterministic.
async function injectedRun(t) {
  const stateRoot = await mkTempDir('.lb-ai-');
  t.after(async () => { await fs.rm(stateRoot, { recursive: true, force: true }); });
  const uid = process.getuid();
  const state = {
    unit: null, mode: 'normal', showCount: 0, stopCount: 0, createFails: false,
    invocationId: crypto.randomBytes(16).toString('hex'), requires: '-.slice basic.target',
    eventsPopulated: null, eventsProcs: null, identityNotAbsent: false, forceStopBranch: false
  };
  const calls = [];
  const driverCalls = { startupIdentity: 0, abortStartupUnit: 0, observeStartupAbort: 0 };
  const group = () => `/user.slice/user-${uid}.slice/user@${uid}.service/` + state.unit;
  const activeProps = unit => ({ Id: unit, LoadState: 'loaded', ActiveState: 'active', SubState: 'running',
    MainPID: '4242', InvocationID: state.invocationId, ControlGroup: group(), Requires: state.requires });
  const absentProps = unit => ({ Id: unit, LoadState: 'not-found', ActiveState: 'inactive', SubState: 'dead',
    MainPID: '0', InvocationID: '', ControlGroup: '', Requires: '' });
  const isActive = () => state.mode === 'never-collected' || state.mode === 'bad-requires' ||
    state.mode === 'normal' && state.showCount === 1;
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
      const unit = args[2];
      if (!state.unit) state.unit = unit;
      state.showCount++;
      const props = isActive() ? activeProps(unit) : absentProps(unit);
      if (state.mode === 'bad-requires') props.Requires = '-.slice basic.target localbridge.service';
      return { stdout: render(props), stderr: '' };
    }
    if (exe === SYSTEMCTL && args[1] === '--no-block' && args[2] === 'stop') {
      state.stopCount++;
      return { stdout: '', stderr: '' };
    }
    throw new Error('INJECTED_ARGV_REFUSED: ' + exe + ' ' + args.join(' '));
  };
  const expected = () => ({ unit: state.unit, invocationId: state.invocationId,
    processIdentity: { pid: 4242, bootId: 'injected', startTime: '1' }, controlGroup: group(),
    managerHierarchy: 'unified-v2', killMode: 'control-group' });
  const driverFactory = () => ({
    startupIdentity: async unit => {
      driverCalls.startupIdentity++;
      if (state.identityNotAbsent || state.forceStopBranch && driverCalls.startupIdentity >= 2)
        return { unit, absent: false, expected: expected(), snapshotsMatch: true, evidence: 'injected-should-not-stop' };
      return { unit, absent: true, snapshotsMatch: true, evidence: 'startup-unit-absent' };
    },
    abortStartupUnit: async () => {
      driverCalls.abortStartupUnit++;
      return { matched: true, submitted: true, acknowledged: true, stopped: false };
    },
    observeStartupAbort: async () => {
      driverCalls.observeStartupAbort++;
      return { processGone: true, groupEmpty: true, identityMatched: true, snapshotsMatch: true, unitAbsent: false };
    }
  });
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
  const run = extra => runCheck({ ack: ACK, command, stateRoot, wait: async () => {},
    probeExists: async p => !String(p).startsWith(stateRoot + path.sep + 'startup-absent-target-real-'),
    transientNames: async () => [], readUnitFile, driverFactory, ...extra });
  return { state, calls, driverCalls, stateRoot, run };
}

test('an injected run verifies the in-window absent-target freeze with zero stop submissions', async t => {
  const h = await injectedRun(t), report = await h.run();
  assert.equal(report.status, 'verified', JSON.stringify(report.verification));
  assert.equal(report.window.isSafetyCap, true);
  assert.equal(report.window.deadlineWall - report.window.S, A.ABSOLUTE_SAFETY_MS);
  assert.equal(report.realIdentity.invocationId, h.state.invocationId);
  assert.deepEqual(report.identityAtAbort, { unit: report.unit, absent: true,
    evidence: 'startup-unit-absent', snapshotsMatch: true });
  assert.equal(report.abortResult.windowExpiredAtFreeze, false);
  assert.equal(report.abortResult.withinWindow, true);
  assert.equal(report.abortResult.stopSubmitted, false);
  assert.equal(report.abortResult.cleanupVerified, false);
  assert.equal(report.abortResult.evidencePersisted, true);
  assert.equal(report.abortResult.roles[0].outcome, 'frozen-identity-unverified');
  assert.equal(report.abortResult.roles[0].stopSubmitted, false);
  assert.equal(report.abortResult.roles[0].identityVerified, false);
  assert.equal(report.abortResult.unverifiedTargets, 1);
  assert.deepEqual(report.verification, { preflightPassed: true, windowIsSafetyCap: true,
    identityObservedBeforeExit: true, unitCollectedBeforeAbort: true, startupIdentityAbsent: true,
    frozenAbsentOutcome: true, noAbortStop: true, evidenceFrozen: true, postClosureFrozen: true,
    unitCollected: true, cgroupEmpty: true, actionQuotaOk: true, noEmergencyCleanup: true });
  assert.deepEqual(report.cleanup, { stopSubmitted: false, reason: 'NO_STOP_REQUIRED' });
  assert.equal(report.actionQuota.stopCalls, 0);
  assert.equal(report.actionQuota.systemdRunCalls, 1);
  assert.equal(report.actionQuota.readonlyHelpCalls, 1);
  assert.equal(report.actionQuota.forbiddenCommands, 0);
  assert.deepEqual(report.actionQuota.stopTargets, []);
  assert.equal(h.driverCalls.abortStartupUnit, 0);
  assert.equal(h.driverCalls.observeStartupAbort, 0);
  assert.ok(h.driverCalls.startupIdentity >= 2);
  assert.ok(h.calls.every(c => c.exe === SYSTEMCTL || c.exe === SYSTEMD_RUN));
  assert.equal(h.state.stopCount, 0);
  assert.equal(stage(report, 'post-closure-idempotent-freeze').value.sameFrozenResult, true);

  const frozen = JSON.parse(await fs.readFile(path.join(report.evidenceDirectory, 'r', RESULT_FILE), 'utf8'));
  assert.equal(frozen.roles[0].outcome, 'frozen-identity-unverified');
  assert.equal(frozen.windowExpiredAtFreeze, false);
  assert.equal(frozen.cleanupVerified, false);
  assert.equal(frozen.stopSubmitted, false);
  const persisted = JSON.parse(await fs.readFile(path.join(report.evidenceDirectory, 'report.json'), 'utf8'));
  assert.equal(persisted.status, 'verified');
  assert.equal(persisted.actionQuota.stopCalls, 0);
  assert.equal((await fs.stat(report.evidenceDirectory)).mode & 0o777, 0o700);
  assert.equal((await fs.stat(path.join(report.evidenceDirectory, 'report.json'))).mode & 0o777, 0o600);
});

test('a unit that never becomes active is never stopped and stays unverified', async t => {
  const h = await injectedRun(t);
  h.state.mode = 'never-active';
  const report = await h.run();
  assert.equal(report.status, 'unit-not-active');
  assert.equal(report.realIdentity, null);
  assert.equal(report.actionQuota.stopCalls, 0);
  assert.equal(h.state.stopCount, 0);
  assert.equal(report.verification, null);
});

test('unknown Requires stops the run at active observation and retires this run unit once', async t => {
  const h = await injectedRun(t);
  h.state.mode = 'bad-requires';
  const report = await h.run();
  assert.equal(report.status, 'unit-not-active');
  assert.equal(stage(report, 'real-unit-active-observation').code, 'WORKER_REAL_UNIT_REQUIRES_UNVERIFIED');
  assert.equal(report.actionQuota.stopCalls, 1);
  assert.deepEqual(report.actionQuota.stopTargets, [report.unit]);
  assert.equal(stage(report, 'release-role-and-wait-collect'), undefined);
});

test('a unit that is never collected is not reported verified and is retired once by bound identity', async t => {
  const h = await injectedRun(t);
  h.state.mode = 'never-collected';
  const report = await h.run();
  assert.equal(report.status, 'unit-not-collected');
  assert.equal(stage(report, 'release-role-and-wait-collect').code, 'WORKER_REAL_UNIT_NOT_COLLECTED');
  assert.equal(report.actionQuota.stopCalls, 1);
  assert.deepEqual(report.cleanup, { stopSubmitted: true, reason: 'IDENTITY_BOUND_FAILURE_CLEANUP' });
  assert.equal(report.verification, null);
});

test('a production identity that is not absent is refused before any abort stage', async t => {
  const h = await injectedRun(t);
  h.state.identityNotAbsent = true;
  const report = await h.run();
  assert.equal(report.status, 'identity-at-abort-unverified');
  assert.equal(stage(report, 'production-startup-identity-after-collect').code, 'WORKER_STARTUP_ABSENT_TARGET_UNVERIFIED');
  assert.equal(h.driverCalls.abortStartupUnit, 0);
  assert.equal(report.actionQuota.stopCalls, 0);
  assert.equal(report.verification, null);
});

test('an abort that would reach a stop submission is never reported verified', async t => {
  const h = await injectedRun(t);
  h.state.forceStopBranch = true;
  const report = await h.run();
  assert.notEqual(report.status, 'verified');
  assert.equal(report.abortResult, null);
  assert.equal(stage(report, 'absent-target-abort-freeze').status, 'unverified');
  assert.equal(report.verification, null);
});

test('a populated cgroup is never verified even when the frozen outcome is correct', async t => {
  const h = await injectedRun(t);
  h.state.eventsPopulated = '1'; h.state.eventsProcs = '4242';
  const report = await h.run();
  assert.equal(report.status, 'unverified');
  assert.equal(report.verification.cgroupEmpty, false);
  assert.equal(report.verification.frozenAbsentOutcome, true);
});

test('a failed unit creation stops nothing and never reaches the startup adapter', async t => {
  const h = await injectedRun(t);
  h.state.createFails = true;
  const report = await h.run();
  assert.equal(report.status, 'unit-submit-failed');
  assert.equal(report.actionQuota.stopCalls, 0);
  assert.equal(stage(report, 'real-unit-active-observation'), undefined);
  assert.equal(h.driverCalls.startupIdentity, 0);
  assert.equal(report.verification, null);
});

test('show parses key=value output and tolerates an empty answer', async () => {
  const values = await show(async () => ({ stdout: 'Id=x.service\nLoadState=not-found\nMainPID=0\n' }), 'x.service');
  assert.deepEqual(values, { Id: 'x.service', LoadState: 'not-found', MainPID: '0' });
  const empty = await show(async () => ({}), 'x.service');
  assert.deepEqual(empty, {});
});
