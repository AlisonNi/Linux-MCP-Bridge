'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// M-P2-NATIVE-EVIDENCE-REVIEWER-CLOSURE-01 (window). Fully injected private
// evidence directories; no real systemd unit is touched. The command double
// hard-refuses every argv except the readonly show.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const fs = require('node:fs/promises');
const execute = promisify(execFile);
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts/native-startup-window-evidence-check.cjs');
const { plan, verify, recomputeQuota, EVIDENCE, RUNNER, RESULT, QUOTA, VERIFICATION_KEYS } = require(CLI);

const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const UNIT = 'lb-sa-win-' + 'a'.repeat(32) + '.service';
const INV = 'b'.repeat(32), PID = 128405;
const GROUP = '/user.slice/user-1000.slice/user@1000.service/' + UNIT;
const S = 1794757821239, DEADLINE = S + 51000, FROZEN = S + 52255, DECISION = S + 52256;
const LAUNCH = '67d03a64-3c08-469d-97a0-c03da67e4628';
const GEN = '81b3acce-c5fd-4710-9031-345e8b22be09';
const readOnlyCommand = calls => async (exe, argv) => {
  calls.push({ exe, argv: [...argv] });
  if (exe === SYSTEMCTL && argv[1] === 'show' && argv.includes('LoadState') && argv.includes('ActiveState'))
    return { stdout: 'LoadState=not-found\nActiveState=inactive\n', stderr: '' };
  throw new Error('INJECTED_ARGV_REFUSED: ' + exe + ' ' + argv.join(' '));
};
const writeJson = (file, value) => fs.writeFile(file, JSON.stringify(value), { mode: 0o600 });
const check = (report, name) => report.checks.find(c => c.name === name);
const failed = report => report.checks.filter(c => !c.passed).map(c => c.name);

function buildDocuments() {
  const row = { role: 'worker', unit: UNIT, generationId: GEN, acknowledged: true,
    identityVerified: false, quotaClaimed: false, stopSubmitted: false, stopAck: false,
    processGone: false, groupEmpty: false, identityMatched: false, snapshotsMatch: false,
    outcome: 'frozen-window-expired', refusal: 'WORKER_STARTUP_ABORT_WINDOW_EXPIRED' };
  const result = { version: 1, kind: 'native-startup-abort', launchId: LAUNCH,
    reason: 'startup-window-upper-bound', S, T: S + 180000, startBudgetMs: 45000,
    safetyCapMs: 51000, deadlineWall: DEADLINE, deadlineMonotonicUs: '16973895609',
    frozenAt: FROZEN, frozenMonotonicUs: '16975150706', decisionClockAt: DECISION,
    decisionMonotonicUs: '16975151190', finishedAt: DECISION, frozen: true,
    stopSubmitted: false, processGone: false, groupEmpty: false, evidencePersisted: false,
    withinWindow: false, windowExpiredAtFreeze: true, windowExpiredAtFinish: true,
    cleanupVerified: false, unverifiedTargets: 1, unacknowledged: [], roles: [row],
    deploymentReady: false, atomicSystemdStop: false, evidence: 'native-startup-abort-local-injected' };
  const quota = { version: 1, launchId: LAUNCH, generationId: GEN, unit: UNIT,
    invocationId: INV, claimedAt: '2026-11-15T15:50:21.446Z', deploymentReady: false };
  const owner = { version: 2, launchId: LAUNCH, mode: 'staged-guard' };
  const status = { version: 2, launchId: LAUNCH, generations: { worker: GEN } };
  const ledger = { version: 2, launchId: LAUNCH };
  const showValues = { MainPID: String(PID), ControlGroup: GROUP, Id: UNIT,
    Requires: '-.slice basic.target', LoadState: 'loaded', ActiveState: 'active',
    SubState: 'running', InvocationID: INV };
  const commands = [
    { exe: SYSTEMCTL, argv: ['--user', 'is-system-running'] },
    { exe: SYSTEMD_RUN, argv: ['--help'] },
    { exe: SYSTEMCTL, argv: ['--user', 'list-units', '--all', '--no-pager', '--plain'] },
    { exe: SYSTEMD_RUN, argv: ['--user', '--quiet', '--collect', '--unit=' + UNIT,
      '--property=Type=exec', '--property=Restart=no', process.execPath, '/private/role.cjs'] },
    ...Array.from({ length: 7 }, () => ({ exe: SYSTEMCTL,
      argv: ['--user', 'show', UNIT, '-p', 'Id', '-p', 'LoadState', '-p', 'ActiveState',
        '-p', 'SubState', '-p', 'MainPID', '-p', 'InvocationID', '-p', 'ControlGroup', '-p', 'Requires'] })),
    { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', UNIT] }
  ];
  const report = { evidence: RUNNER, runId: 'a'.repeat(32), unit: UNIT,
    at: '2026-11-15T15:50:00.000Z', status: 'verified', deploymentReady: false,
    elapsedMs: 52778, preflight: { checks: [], passed: true },
    window: { S, T: S + 180000, deadlineWall: DEADLINE, untilWall: S + 60000,
      safetyCapMs: 51000, startBudgetMs: 45000, isSafetyCap: true },
    windowObserved: { elapsedMs: 52778,
      note: 'The real run deliberately waits past W; elapsedMs is not a failure here.' },
    realIdentity: { invocationId: INV, mainPid: PID, controlGroup: GROUP,
      requires: '-.slice basic.target' },
    abortResult: { ...result, evidencePersisted: true },
    cleanup: { stopped: true, reason: 'SUBMIT_NEVER_SENT' },
    commands,
    actionQuota: { systemdRunCalls: 1, systemdRunUnitTargets: ['--unit=' + UNIT],
      readonlyHelpCalls: 1, stopCalls: 1, stopTargets: [UNIT], forbiddenCommands: 0 },
    verification: Object.fromEntries(VERIFICATION_KEYS.map(k => [k, true])),
    stages: [
      { name: 'private-registry-and-permit', status: 'verified',
        value: { S, T: S + 180000, deadlineWall: DEADLINE, untilWall: S + 60000,
          safetyCapMs: 51000, startBudgetMs: 45000, registryDirectory: '/private/r' } },
      { name: 'real-transient-unit-submit', status: 'verified', value: { exitCode: 0 } },
      { name: 'real-unit-active-observation', status: 'verified', value: showValues },
      { name: 'in-window-identity-and-quota', status: 'verified',
        value: { invocationId: INV, quotaUnit: UNIT, deadlineWall: DEADLINE, consumed: [UNIT] } },
      { name: 'wait-past-51s-upper-bound', status: 'verified', value: { waitMs: 52000 } },
      { name: 'window-expired-abort-refusal', status: 'verified',
        value: { ...result, evidencePersisted: true } },
      { name: 'post-closure-adapter-refusal', status: 'verified',
        value: { refusal: 'WORKER_STARTUP_ABORT_PERMIT_INVALID', stopSubmitted: false } },
      { name: 'single-identity-bound-cleanup-stop', status: 'verified',
        value: { stopped: true, reason: 'SUBMIT_NEVER_SENT' } },
      { name: 'terminal-state-and-cgroup-events', status: 'verified',
        value: { terminal: 'unit-collected', loadState: 'not-found', activeState: 'inactive',
          events: { populated: null, procs: null, directoryPresent: false } } }
    ] };
  return { report, result, quota, owner, status, ledger,
    role: { pid: PID, uid: 1000, at: '2026-11-15T15:50:00.000Z' } };
}

async function fixture(t, { mutateReport, mutateResult, afterWrite } = {}) {
  const dir = await mkTempDir('.lb-window-evidence-');
  t.after(async () => { await fs.rm(dir, { recursive: true, force: true }); });
  await fs.mkdir(path.join(dir, 'r'), { mode: 0o700 });
  const built = buildDocuments();
  mutateReport?.(built.report);
  mutateResult?.(built.result);
  const files = [['report.json', built.report], ['r/' + RESULT, built.result],
    ['r/' + QUOTA, built.quota], ['r/launch-owner.json', built.owner],
    ['r/launch-status.json', built.status], ['r/ledger.json', built.ledger],
    ['role.json', built.role]];
  for (const [name, value] of files) await writeJson(path.join(dir, name), value);
  await fs.chmod(dir, 0o700);
  await fs.chmod(path.join(dir, 'r'), 0o700);
  for (const [name] of files) await fs.chmod(path.join(dir, name), 0o600);
  await afterWrite?.(dir);
  return { dir, ...built };
}

test('the plan is read-only, never promotes C1-C4 and has no write mode', () => {
  const p = plan();
  assert.equal(p.evidence, EVIDENCE);
  assert.equal(p.readOnly, true);
  assert.equal(p.assertions.selfClaimsDistrusted, true);
  assert.equal(p.assertions.admissionMustBeFalse, true);
  assert.equal(p.assertions.decisionOutsideWindowRecomputed, true);
  assert.equal(p.c1c4EvidenceClaimed, false);
  assert.equal(p.deploymentReady, false);
  assert.equal(p.checks.length, 20);
  assert.ok(p.checks.includes('upper-bound-probed'));
  assert.ok(p.checks.includes('single-identity-bound-cleanup-stop'));
  for (const item of ['--run', '--fix', 'file writes', 'systemd-run'])
    assert.equal(p.forbidden.includes(item), true, item);
  assert.match(p.usage, /--verify <absolute-run-directory>/);
});

test('the CLI offers only plan and verify and refuses every other option', async () => {
  const planned = await execute(process.execPath, [CLI, '--plan'], { cwd: ROOT });
  assert.equal(JSON.parse(planned.stdout).evidence, EVIDENCE);
  const bare = await execute(process.execPath, [CLI], { cwd: ROOT });
  assert.equal(JSON.parse(bare.stdout).readOnly, true);
  for (const args of [['--run'], ['--fix'], ['--verify'], ['--verify', '/tmp', '--fix'], ['--assess']]) {
    const refused = await execute(process.execPath, [CLI, ...args], { cwd: ROOT }).catch(e => e);
    assert.equal(refused.code, 2, args.join(' '));
    assert.match(refused.stderr, /OPTIONS_REFUSED/);
  }
  const absent = await execute(process.execPath, [CLI, '--verify', '/tmp/lb-window-evidence-missing'],
    { cwd: ROOT }).catch(e => e);
  assert.equal(absent.code, 1);
  assert.equal(JSON.parse(absent.stdout).status, 'unverified');
});

test('a complete window evidence directory verifies all 20 recomputed checks', async t => {
  const f = await fixture(t), calls = [];
  const report = await verify({ directory: f.dir, command: readOnlyCommand(calls) });
  assert.equal(report.status, 'verified', JSON.stringify(failed(report)));
  assert.equal(report.checks.length, plan().checks.length);
  assert.equal(report.checks.every(c => c.passed), true);
  assert.equal(report.selfClaimConsistent, true);
  assert.equal(report.recomputed.window.expired, true);
  assert.equal(report.recomputed.quota.singleBoundStop, true);
  assert.equal(report.recomputed.privateEvidenceCrossChecked, true);
  assert.equal(report.recomputed.frozen.outcome, 'frozen-window-expired');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].argv[1], 'show');
});

test('a second stop or a missing identity-bound cleanup stop is refused', async t => {
  const a = await fixture(t, { mutateReport: r => {
    r.commands.push({ exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', UNIT] });
  } });
  const ar = await verify({ directory: a.dir, command: readOnlyCommand([]) });
  assert.equal(check(ar, 'single-identity-bound-cleanup-stop').passed, false);
  assert.equal(check(ar, 'report-self-claim-consistent').passed, false);
  const b = await fixture(t, { mutateReport: r => {
    r.commands = r.commands.filter(c => !c.argv.includes('stop'));
  } });
  assert.equal(check(await verify({ directory: b.dir, command: readOnlyCommand([]) }),
    'single-identity-bound-cleanup-stop').passed, false);
});

test('a decision inside W or a changed frozen outcome is refused', async t => {
  const a = await fixture(t, { mutateResult: d => {
    d.frozenAt = DEADLINE - 1; d.decisionClockAt = DEADLINE;
    d.windowExpiredAtFreeze = false; d.windowExpiredAtFinish = false; d.withinWindow = true;
  }, mutateReport: r => {
    r.abortResult.frozenAt = DEADLINE - 1; r.abortResult.decisionClockAt = DEADLINE;
    r.abortResult.windowExpiredAtFreeze = false; r.abortResult.windowExpiredAtFinish = false;
    r.abortResult.withinWindow = true;
  } });
  const ar = await verify({ directory: a.dir, command: readOnlyCommand([]) });
  assert.equal(check(ar, 'decision-outside-window').passed, false);
  assert.equal(check(ar, 'frozen-result-file').passed, false);
  const b = await fixture(t, { mutateResult: d => { d.roles[0].outcome = 'frozen-identity-unverified'; } });
  assert.equal(check(await verify({ directory: b.dir, command: readOnlyCommand([]) }),
    'frozen-result-file').passed, false);
});

test('an abort stop submission, a falsified self claim or a skipped closure is refused', async t => {
  const a = await fixture(t, { mutateResult: d => { d.stopSubmitted = true; },
    mutateReport: r => { r.abortResult.stopSubmitted = true; } });
  assert.equal(check(await verify({ directory: a.dir, command: readOnlyCommand([]) }), 'no-abort-stop').passed, false);
  const b = await fixture(t, { mutateReport: r => { r.verification.upperBoundProbed = false; } });
  assert.equal((await verify({ directory: b.dir, command: readOnlyCommand([]) })).selfClaimConsistent, false);
  const c = await fixture(t, { mutateReport: r => {
    r.stages.find(s => s.name === 'post-closure-adapter-refusal').value.stopSubmitted = true;
  } });
  assert.equal(check(await verify({ directory: c.dir, command: readOnlyCommand([]) }),
    'post-closure-refused').passed, false);
});

test('a claimed admission is refused rather than promoted to C1-C4', async t => {
  const f = await fixture(t, { mutateResult: d => { d.admitted = true; } });
  const report = await verify({ directory: f.dir, command: readOnlyCommand([]) });
  assert.equal(report.status, 'refused');
  assert.equal(report.admissionClaimed, true);
  assert.equal(check(report, 'admission-not-claimed').passed, false);
  assert.equal(report.c1c4EvidenceClaimed, false);
});

test('C1-C4, deployment-ready, a live unit and a retained cgroup are refused', async t => {
  const a = await fixture(t, { mutateReport: r => { r.c1c4EvidenceClaimed = true; } });
  assert.equal(check(await verify({ directory: a.dir, command: readOnlyCommand([]) }),
    'admission-not-claimed').passed, false);
  const b = await fixture(t, { mutateReport: r => { r.deploymentReady = true; } });
  const br = await verify({ directory: b.dir, command: readOnlyCommand([]) });
  assert.equal(check(br, 'report-shape').passed, false);
  assert.equal(check(br, 'no-production-promotion').passed, false);
  const c = await fixture(t);
  const baseline = await verify({ directory: c.dir, command: readOnlyCommand([]) });
  assert.equal(check(baseline, 'live-unit-absent').passed, true);
  const stillLive = await verify({ directory: c.dir, command: readOnlyCommand([]),
    probeUnit: async () => ({ loadState: 'loaded', activeState: 'active' }) });
  assert.equal(check(stillLive, 'live-unit-absent').passed, false);
  const d = await fixture(t, { mutateReport: r => {
    r.stages.find(s => s.name === 'terminal-state-and-cgroup-events').value.events.populated = '1';
  } });
  assert.equal(check(await verify({ directory: d.dir, command: readOnlyCommand([]) }),
    'terminal-state-and-cgroup').passed, false);
});

test('missing evidence, relaxed permissions and an invalid directory are refused', async t => {
  const a = await fixture(t, { afterWrite: dir => fs.rm(path.join(dir, 'r', RESULT)) });
  assert.equal(check(await verify({ directory: a.dir, command: readOnlyCommand([]) }),
    'evidence-files-present').passed, false);
  const b = await fixture(t, { afterWrite: dir => fs.chmod(path.join(dir, 'report.json'), 0o644) });
  assert.equal(check(await verify({ directory: b.dir, command: readOnlyCommand([]) }),
    'evidence-permissions').passed, false);
  for (const directory of [null, 'relative/dir', '/tmp/../etc', '/tmp/lb-window-evidence-missing']) {
    const report = await verify({ directory, command: readOnlyCommand([]) });
    assert.equal(report.status, 'unverified');
    assert.equal(check(report, 'directory-valid').passed, false);
  }
});

test('verification writes nothing and never reaches a hard-refused argv', async t => {
  const f = await fixture(t), calls = [];
  const before = (await fs.readdir(f.dir)).sort().join(',') + '|' +
    (await fs.readdir(path.join(f.dir, 'r'))).sort().join(',');
  const command = async (exe, argv) => {
    if (argv.includes('stop') || argv.includes('start') || argv.includes('restart'))
      throw new Error('INJECTED_ARGV_REFUSED: ' + argv.join(' '));
    return readOnlyCommand(calls)(exe, argv);
  };
  await verify({ directory: f.dir, command });
  const after = (await fs.readdir(f.dir)).sort().join(',') + '|' +
    (await fs.readdir(path.join(f.dir, 'r'))).sort().join(',');
  assert.equal(after, before);
  assert.equal(calls.every(c => c.exe === SYSTEMCTL && c.argv[1] === 'show'), true);
});

test('recomputeQuota accepts exactly one identity-bound cleanup stop', () => {
  const good = [
    { exe: SYSTEMD_RUN, argv: ['--help'] },
    { exe: SYSTEMD_RUN, argv: ['--user', '--collect', '--unit=' + UNIT] },
    { exe: SYSTEMCTL, argv: ['--user', 'show', UNIT] },
    { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', UNIT] }
  ];
  assert.equal(recomputeQuota(good, UNIT).singleBoundStop, true);
  assert.equal(recomputeQuota(good.slice(0, 3), UNIT).singleBoundStop, false);
  assert.equal(recomputeQuota([...good,
    { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', UNIT] }], UNIT).singleBoundStop, false);
  assert.equal(recomputeQuota([...good,
    { exe: SYSTEMCTL, argv: ['--user', 'daemon-reload'] }], UNIT).forbidden, 1);
});
