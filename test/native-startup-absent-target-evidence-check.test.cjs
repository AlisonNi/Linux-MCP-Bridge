'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// M-P2-NATIVE-STARTUP-ABSENT-TARGET-EVIDENCE-01 regressions. Every fixture is a
// private temporary directory with injected evidence; no real systemd unit is
// touched. The command double hard-refuses every argv except the readonly show.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const fs = require('node:fs/promises');
const execute = promisify(execFile);
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts/native-startup-absent-target-evidence-check.cjs');
const { plan, verify, recomputeQuota, EVIDENCE, RUNNER, RESULT, VERIFICATION_KEYS } = require(CLI);

const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const UNIT = 'lb-sa-absent-' + 'a'.repeat(32) + '.service';
const INVOCATION = 'b'.repeat(32);
const PID = 327765;
const GROUP = '/user.slice/user-1000.slice/user@1000.service/' + UNIT;
const S = 1794820839293, DEADLINE = S + 51000;
const FROZEN = S + 314, DECISION = S + 351;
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
  const row = { role: 'worker', unit: UNIT, generationId: 'c'.repeat(36), acknowledged: true,
    identityVerified: false, quotaClaimed: false, stopSubmitted: false, stopAck: false,
    processGone: false, groupEmpty: false, identityMatched: false, snapshotsMatch: false,
    outcome: 'frozen-identity-unverified', refusal: null };
  const frozen = { version: 1, kind: 'native-startup-abort', launchId: 'd'.repeat(36),
    reason: 'startup-absent-target', S, T: S + 180000, startBudgetMs: 45000, safetyCapMs: 51000,
    deadlineWall: DEADLINE, deadlineMonotonicUs: '9'.repeat(16), frozenAt: FROZEN,
    frozenMonotonicUs: '8'.repeat(16), decisionClockAt: DECISION, decisionMonotonicUs: '7'.repeat(16),
    finishedAt: DECISION, frozen: true, stopSubmitted: false, processGone: false, groupEmpty: false,
    evidencePersisted: false, withinWindow: true, windowExpiredAtFreeze: false,
    windowExpiredAtFinish: false, cleanupVerified: false, unverifiedTargets: 1,
    unacknowledged: [], roles: [row], deploymentReady: false, atomicSystemdStop: false,
    evidence: 'native-startup-abort-local-injected' };
  const report = {
    evidence: RUNNER, runId: 'a'.repeat(32), unit: UNIT, at: '2026-11-16T09:00:00.000Z',
    status: 'verified', deploymentReady: false, c1c4EvidenceClaimed: false, elapsedMs: 886,
    preflight: { checks: [], passed: true },
    window: { S, T: S + 180000, deadlineWall: DEADLINE, untilWall: S + 60000,
      safetyCapMs: 51000, startBudgetMs: 45000, isSafetyCap: true },
    realIdentity: { invocationId: INVOCATION, mainPid: PID, controlGroup: GROUP,
      requires: '-.slice basic.target' },
    firstObservation: { Id: UNIT, LoadState: 'loaded', ActiveState: 'active', SubState: 'running',
      MainPID: String(PID), InvocationID: INVOCATION, ControlGroup: GROUP, Requires: '-.slice basic.target' },
    identityAtAbort: { unit: UNIT, absent: true, evidence: 'startup-unit-absent', snapshotsMatch: true },
    abortResult: { ...frozen, evidencePersisted: true },
    cleanup: { stopSubmitted: false, reason: 'NO_STOP_REQUIRED' },
    commands: [
      { exe: SYSTEMCTL, argv: ['--user', 'is-system-running'] },
      { exe: SYSTEMD_RUN, argv: ['--help'] },
      { exe: SYSTEMCTL, argv: ['--user', 'list-units', '--all', '--no-pager', '--plain'] },
      { exe: SYSTEMD_RUN, argv: ['--user', '--quiet', '--collect', '--unit=' + UNIT,
        '--property=Type=exec', '--property=Restart=no', process.execPath, '/private/role.cjs'] },
      ...Array.from({ length: 7 }, () => ({ exe: SYSTEMCTL,
        argv: ['--user', 'show', UNIT, '-p', 'Id', '-p', 'LoadState', '-p', 'ActiveState',
          '-p', 'SubState', '-p', 'MainPID', '-p', 'InvocationID', '-p', 'ControlGroup', '-p', 'Requires'] }))
    ],
    actionQuota: { systemdRunCalls: 1, systemdRunUnitTargets: ['--unit=' + UNIT],
      readonlyHelpCalls: 1, stopCalls: 0, stopTargets: [], forbiddenCommands: 0 },
    verification: Object.fromEntries(VERIFICATION_KEYS.map(k => [k, true])),
    stages: [
      { name: 'private-registry-and-permit', status: 'verified', value: {} },
      { name: 'real-transient-unit-submit', status: 'verified', value: {} },
      { name: 'real-unit-active-observation', status: 'verified', value: {} },
      { name: 'release-role-and-wait-collect', status: 'verified',
        value: { loadState: 'not-found', activeState: 'inactive', mainPid: '0', invocationId: '', controlGroup: '' } },
      { name: 'production-startup-identity-after-collect', status: 'verified',
        value: { unit: UNIT, absent: true, evidence: 'startup-unit-absent', snapshotsMatch: true } },
      { name: 'absent-target-abort-freeze', status: 'verified', value: { ...frozen, evidencePersisted: true } },
      { name: 'post-closure-idempotent-freeze', status: 'verified',
        value: { sameFrozenResult: true, stopSubmitted: false } },
      { name: 'terminal-state-and-cgroup-events', status: 'verified',
        value: { terminal: 'unit-collected', loadState: 'not-found', activeState: 'inactive',
          events: { populated: null, procs: null, directoryPresent: false } } }
    ]
  };
  return { report, result: frozen, release: { releasedAt: '2026-11-16T09:00:01.000Z' },
    role: { pid: PID, uid: 1000, at: '2026-11-16T09:00:00.000Z' } };
}

async function fixture(t, { mutateReport, mutateResult, afterWrite } = {}) {
  const dir = await mkTempDir('.lb-absent-evidence-');
  t.after(async () => { await fs.rm(dir, { recursive: true, force: true }); });
  await fs.mkdir(path.join(dir, 'r'), { mode: 0o700 });
  const built = buildDocuments();
  mutateReport?.(built.report);
  mutateResult?.(built.result);
  await writeJson(path.join(dir, 'report.json'), built.report);
  await writeJson(path.join(dir, 'r', RESULT), built.result);
  await writeJson(path.join(dir, 'release.json'), built.release);
  await writeJson(path.join(dir, 'role.json'), built.role);
  await fs.chmod(dir, 0o700);
  await fs.chmod(path.join(dir, 'report.json'), 0o600);
  await fs.chmod(path.join(dir, 'r'), 0o700);
  await fs.chmod(path.join(dir, 'r', RESULT), 0o600);
  await fs.chmod(path.join(dir, 'release.json'), 0o600);
  await fs.chmod(path.join(dir, 'role.json'), 0o600);
  await afterWrite?.(dir);
  return { dir, ...built };
}

test('the evidence plan is read-only, never promotes C1-C4 and has no write mode', () => {
  const p = plan();
  assert.equal(p.evidence, EVIDENCE);
  assert.equal(p.readOnly, true);
  assert.equal(p.assertions.selfClaimsDistrusted, true);
  assert.equal(p.assertions.admissionMustBeFalse, true);
  assert.equal(p.assertions.zeroStopQuotaRecomputedFromCommands, true);
  assert.equal(p.assertions.decisionInsideWindowRecomputed, true);
  assert.equal(p.assertions.crossCheckedWithPrivateEvidence, true);
  assert.equal(p.c1c4EvidenceClaimed, false);
  assert.equal(p.deploymentReady, false);
  assert.equal(p.productionUnitsChanged, false);
  for (const item of ['--run', '--fix', 'file writes', 'systemctl stop/start/restart', 'systemd-run'])
    assert.equal(p.forbidden.includes(item), true, item);
  assert.equal(p.checks.length, 20);
  assert.equal(p.checks.includes('zero-stop-quota-recomputed'), true);
  assert.match(p.usage, /--verify <absolute-run-directory>/);
});

test('the CLI offers only plan and verify and refuses every other option', async () => {
  const planned = await execute(process.execPath, [CLI, '--plan'], { cwd: ROOT });
  assert.equal(JSON.parse(planned.stdout).evidence, EVIDENCE);
  const bare = await execute(process.execPath, [CLI], { cwd: ROOT });
  assert.equal(JSON.parse(bare.stdout).readOnly, true);
  for (const args of [['--run'], ['--fix'], ['--verify'], ['--verify', '/tmp', '--fix'], ['--assess'], ['--plan', '--verify', '/tmp']]) {
    const refused = await execute(process.execPath, [CLI, ...args], { cwd: ROOT }).catch(e => e);
    assert.equal(refused.code, 2, args.join(' '));
    assert.match(refused.stderr, /OPTIONS_REFUSED/);
  }
  const absent = await execute(process.execPath, [CLI, '--verify', '/tmp/lb-absent-evidence-missing'], { cwd: ROOT }).catch(e => e);
  assert.equal(absent.code, 1);
  assert.equal(JSON.parse(absent.stdout).status, 'unverified');
});

test('a complete evidence directory verifies all 20 independently recomputed checks', async t => {
  const f = await fixture(t), calls = [];
  const report = await verify({ directory: f.dir, command: readOnlyCommand(calls) });
  assert.equal(report.status, 'verified', JSON.stringify(failed(report)));
  assert.equal(report.checks.length, plan().checks.length);
  assert.equal(report.checks.every(c => c.passed), true);
  assert.equal(report.selfClaimConsistent, true);
  assert.equal(report.admissionClaimed, false);
  assert.equal(report.c1c4EvidenceClaimed, false);
  assert.equal(report.deploymentReady, false);
  assert.equal(report.readOnly, true);
  assert.equal(report.recomputed.unit, UNIT);
  assert.equal(report.recomputed.identity.mainPid, PID);
  assert.equal(report.recomputed.quota.zeroStop, true);
  assert.equal(report.recomputed.quota.stops.length, 0);
  assert.equal(report.recomputed.frozen.outcome, 'frozen-identity-unverified');
  assert.equal(report.recomputed.privateEvidenceCrossChecked, true);
  assert.equal(report.recomputed.window.frozenAt < report.recomputed.window.deadlineWall, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].exe, SYSTEMCTL);
  assert.equal(calls[0].argv[1], 'show');
});

test('a self claim of zero stops is caught when the command ledger contains a stop', async t => {
  const f = await fixture(t, { mutateReport: r => {
    r.commands.push({ exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', UNIT] });
  } });
  const report = await verify({ directory: f.dir, command: readOnlyCommand([]) });
  assert.equal(report.status, 'unverified');
  assert.equal(check(report, 'zero-stop-quota-recomputed').passed, false);
  assert.equal(check(report, 'report-self-claim-consistent').passed, false);
  assert.equal(report.selfClaimConsistent, false);
  assert.deepEqual(report.recomputed.quota.stops, [UNIT]);
});

test('a false self-reported verification flag or a falsified status is caught', async t => {
  const a = await fixture(t, { mutateReport: r => { r.verification.actionQuotaOk = false; } });
  assert.equal((await verify({ directory: a.dir, command: readOnlyCommand([]) })).selfClaimConsistent, false);
  const b = await fixture(t, { mutateReport: r => { r.status = 'unverified'; } });
  const report = await verify({ directory: b.dir, command: readOnlyCommand([]) });
  assert.equal(report.selfClaimConsistent, false);
  assert.equal(check(report, 'no-production-promotion').passed, false);
});

test('an identity that was not absent, a changed snapshot or a skipped collect is refused', async t => {
  const a = await fixture(t, { mutateReport: r => { r.identityAtAbort.absent = false; } });
  assert.equal(check(await verify({ directory: a.dir, command: readOnlyCommand([]) }), 'startup-identity-absent').passed, false);
  const b = await fixture(t, { mutateReport: r => { r.firstObservation.InvocationID = 'f'.repeat(32); } });
  assert.equal(check(await verify({ directory: b.dir, command: readOnlyCommand([]) }), 'identity-snapshots-consistent').passed, false);
  const c = await fixture(t, { mutateReport: r => {
    r.stages.find(s => s.name === 'release-role-and-wait-collect').value.loadState = 'loaded';
  } });
  assert.equal(check(await verify({ directory: c.dir, command: readOnlyCommand([]) }), 'collect-observed-before-abort').passed, false);
});

test('a wrong frozen outcome, a mismatched private file or a decision past W is refused', async t => {
  const a = await fixture(t, { mutateResult: d => { d.roles[0].outcome = 'frozen-window-expired'; } });
  const ar = await verify({ directory: a.dir, command: readOnlyCommand([]) });
  assert.equal(check(ar, 'frozen-result-file').passed, false);
  assert.equal(ar.status, 'unverified');
  const b = await fixture(t, { mutateResult: d => { d.stopSubmitted = true; } });
  assert.equal(check(await verify({ directory: b.dir, command: readOnlyCommand([]) }), 'frozen-result-file').passed, false);
  const c = await fixture(t, { mutateResult: d => { d.frozenAt = DEADLINE + 1; d.decisionClockAt = DEADLINE + 2; },
    mutateReport: r => { r.abortResult.frozenAt = DEADLINE + 1; r.abortResult.decisionClockAt = DEADLINE + 2; } });
  const cr = await verify({ directory: c.dir, command: readOnlyCommand([]) });
  assert.equal(check(cr, 'decision-inside-window').passed, false);
  assert.equal(cr.status, 'unverified');
});

test('a claimed admission is refused rather than promoted to C1-C4', async t => {
  const f = await fixture(t, { mutateResult: d => { d.admitted = true; } });
  const report = await verify({ directory: f.dir, command: readOnlyCommand([]) });
  assert.equal(report.status, 'refused');
  assert.equal(report.admissionClaimed, true);
  assert.equal(check(report, 'admission-not-claimed').passed, false);
  assert.equal(report.c1c4EvidenceClaimed, false);
  assert.equal(report.recomputed.frozen.admitted, true);
});

test('an unknown stop target, a forbidden command or a missing --collect fails the quota', async t => {
  const cases = [
    r => r.commands.push({ exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', 'stranger.service'] }),
    r => r.commands.push({ exe: SYSTEMCTL, argv: ['--user', 'daemon-reload'] }),
    r => { r.commands[3].argv = r.commands[3].argv.filter(a => a !== '--collect'); },
    r => r.commands[3].argv.push('--unit=other.service')
  ];
  for (const mutate of cases) {
    const f = await fixture(t, { mutateReport: mutate });
    const report = await verify({ directory: f.dir, command: readOnlyCommand([]) });
    assert.equal(check(report, 'zero-stop-quota-recomputed').passed, false);
    assert.equal(report.status, 'unverified');
  }
});

test('a retained terminal, a still-live unit or an emergency cleanup stop is refused', async t => {
  const a = await fixture(t, { mutateReport: r => {
    r.stages.find(s => s.name === 'terminal-state-and-cgroup-events').value.loadState = 'loaded';
  } });
  assert.equal(check(await verify({ directory: a.dir, command: readOnlyCommand([]) }), 'terminal-state-and-cgroup').passed, false);
  const b = await fixture(t);
  const stillLive = await verify({ directory: b.dir, command: readOnlyCommand([]),
    probeUnit: async () => ({ loadState: 'loaded', activeState: 'active' }) });
  assert.equal(check(stillLive, 'live-unit-absent').passed, false);
  assert.equal(stillLive.status, 'unverified');
  const c = await fixture(t, { mutateReport: r => { r.emergencyCleanup = true; } });
  assert.equal(check(await verify({ directory: c.dir, command: readOnlyCommand([]) }), 'cleanup-not-submitted').passed, false);
});

test('missing evidence, relaxed permissions and production promotion flags are refused', async t => {
  const a = await fixture(t, { afterWrite: dir => fs.rm(path.join(dir, 'r', RESULT)) });
  assert.equal(check(await verify({ directory: a.dir, command: readOnlyCommand([]) }), 'evidence-files-present').passed, false);
  const b = await fixture(t, { afterWrite: dir => fs.chmod(path.join(dir, 'report.json'), 0o644) });
  assert.equal(check(await verify({ directory: b.dir, command: readOnlyCommand([]) }), 'evidence-permissions').passed, false);
  const c = await fixture(t, { mutateReport: r => { r.c1c4EvidenceClaimed = true; } });
  const cr = await verify({ directory: c.dir, command: readOnlyCommand([]) });
  assert.equal(check(cr, 'report-shape').passed, false);
  assert.equal(cr.c1c4EvidenceClaimed, false);
  const d = await fixture(t, { mutateReport: r => { r.deploymentReady = true; } });
  assert.equal(check(await verify({ directory: d.dir, command: readOnlyCommand([]) }), 'admission-not-claimed').passed, false);
});

test('verification writes nothing and never reaches a hard-refused argv', async t => {
  const f = await fixture(t), calls = [];
  const before = (await fs.readdir(f.dir)).sort().join(',') + '|' + (await fs.readdir(path.join(f.dir, 'r'))).sort().join(',');
  const command = async (exe, argv) => {
    if (argv.includes('stop') || argv.includes('start') || argv.includes('restart'))
      throw new Error('INJECTED_ARGV_REFUSED: ' + argv.join(' '));
    return readOnlyCommand(calls)(exe, argv);
  };
  await verify({ directory: f.dir, command });
  const after = (await fs.readdir(f.dir)).sort().join(',') + '|' + (await fs.readdir(path.join(f.dir, 'r'))).sort().join(',');
  assert.equal(after, before);
  assert.equal(calls.every(c => c.exe === SYSTEMCTL && c.argv[1] === 'show'), true);
});

test('a relative, unknown or symlinked directory is refused without reading evidence', async () => {
  for (const directory of [null, 'relative/dir', '/tmp/../etc', '/tmp/lb-no-such-evidence-dir']) {
    const report = await verify({ directory, command: readOnlyCommand([]) });
    assert.equal(report.status, 'unverified');
    assert.equal(check(report, 'directory-valid').passed, false);
  }
});

test('recomputeQuota only accepts one collected creation and zero stops', () => {
  const good = [{ exe: SYSTEMD_RUN, argv: ['--help'] },
    { exe: SYSTEMD_RUN, argv: ['--user', '--collect', '--unit=' + UNIT] },
    { exe: SYSTEMCTL, argv: ['--user', 'show', UNIT] }];
  assert.equal(recomputeQuota(good, UNIT).zeroStop, true);
  const bad = recomputeQuota([...good,
    { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', UNIT] }], UNIT);
  assert.equal(bad.zeroStop, false);
  assert.deepEqual(bad.stops, [UNIT]);
  assert.equal(recomputeQuota([{ exe: SYSTEMCTL, argv: ['--user', 'pkill', 'node'] }], UNIT).forbidden, 1);
});
