'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// M-P2-NATIVE-EVIDENCE-REVIEWER-CLOSURE-01 (adapter). Fully injected private
// evidence directories; no real systemd unit is touched. This runner has no
// verification object, so stage verdicts and private registry files are the
// only inputs the verifier may trust.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const fs = require('node:fs/promises');
const execute = promisify(execFile);
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts/native-startup-adapter-evidence-check.cjs');
const { plan, verify, recomputeQuota, EVIDENCE, RUNNER, QUOTA, VERIFIED_STAGES } = require(CLI);

const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const UNIT = 'lb-sa-real-' + 'a'.repeat(32) + '.service';
const INV = 'b'.repeat(32), PID = 17868;
const GROUP = '/user.slice/user-1000.slice/user@1000.service/' + UNIT;
const S = 1794747066649, DEADLINE = S + 45000;
const LAUNCH = 'e5e36b1d-62a1-4057-b92e-245f207c5c12';
const GEN = '778a602f-64bd-432e-852b-ec8f9abc8f6d';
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
  const quota = { version: 1, launchId: LAUNCH, generationId: GEN, unit: UNIT,
    invocationId: INV, claimedAt: '2026-11-15T12:51:06.836Z', deploymentReady: false };
  const owner = { version: 2, mode: 'staged-guard', launchId: LAUNCH,
    context: { bootId: 'dc0a4ebb-a49d-4afa-9a28-b40deda73ff4' } };
  const status = { version: 2, mode: 'staged-guard', launchId: LAUNCH, phase: 'starting',
    generations: { worker: GEN, controller: '9c2cec9b-64bb-4114-beb5-2744c490598d',
      guard: 'ab87a0ba-70a3-4e28-a3e5-d5f73695fc1f' } };
  const ledger = { version: 2, context: { bootId: 'dc0a4ebb-a49d-4afa-9a28-b40deda73ff4' } };
  const showValues = { MainPID: String(PID), ControlGroup: GROUP, Id: UNIT,
    Requires: '-.slice basic.target', LoadState: 'loaded', ActiveState: 'active',
    SubState: 'running', InvocationID: INV, Type: 'exec', Restart: 'no' };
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
    at: '2026-11-15T12:51:00.000Z', status: 'verified', deploymentReady: false,
    elapsedMs: 829, preflight: { checks: [], passed: true },
    window: { S, T: S + 60000, deadlineWall: DEADLINE, safetyCapMs: 51000, budgetMs: 45000 },
    windowObserved: { elapsedMs: 829 },
    realIdentity: { invocationId: INV, mainPid: PID, controlGroup: GROUP,
      loadState: 'loaded', activeState: 'active', subState: 'running',
      requires: '-.slice basic.target' },
    commands,
    actionQuota: { systemdRunCalls: 1, systemdRunUnitTargets: ['--unit=' + UNIT],
      readonlyHelpCalls: 1, stopCalls: 1, stopTargets: [UNIT], forbiddenCommands: 0 },
    stages: [
      { name: 'private-registry-and-permit', status: 'verified',
        value: { S, T: S + 60000, deadlineWall: DEADLINE, registryDirectory: '/private/s' } },
      { name: 'real-transient-unit-submit', status: 'verified', value: { exitCode: 0 } },
      { name: 'real-unit-active-observation', status: 'verified', value: showValues },
      { name: 'production-startup-identity', status: 'verified',
        value: { unit: UNIT, absent: false,
          expected: { unit: UNIT, invocationId: INV,
            processIdentity: { pid: PID, bootId: 'dc0a4ebb-a49d-4afa-9a28-b40deda73ff4', startTime: '616835' },
            controlGroup: GROUP, managerHierarchy: 'unified-v2', killMode: 'control-group' } } },
      { name: 'one-shot-quota-and-verification', status: 'verified', value: quota },
      { name: 'production-abort-submit', status: 'verified',
        value: { matched: true, submitted: true, acknowledged: true, stopped: false,
          evidence: 'startup-abort-submission-only' } },
      { name: 'post-submit-unit-observation', status: 'verified',
        value: { MainPID: '0', ControlGroup: '', LoadState: 'not-found', ActiveState: 'inactive' } },
      { name: 'production-independent-exit-observation', status: 'verified',
        value: { processGone: true, groupEmpty: true, identityMatched: true,
          snapshotsMatch: true, unitAbsent: true,
          evidence: 'startup-abort-independent-exit-observation' } },
      { name: 'terminal-state-and-cgroup-events', status: 'verified',
        value: { terminal: 'unit-collected', activeState: 'inactive', loadState: 'not-found',
          subState: 'dead', activeStateFailed: false,
          events: { populated: null, procs: null, directoryPresent: false } } }
    ] };
  return { report, quota, owner, status, ledger,
    role: { pid: PID, uid: 1000, at: '2026-11-15T12:51:00.000Z' } };
}

async function fixture(t, { mutateReport, mutateQuota, mutateStatus, afterWrite } = {}) {
  const dir = await mkTempDir('.lb-adapter-evidence-');
  t.after(async () => { await fs.rm(dir, { recursive: true, force: true }); });
  await fs.mkdir(path.join(dir, 's'), { mode: 0o700 });
  await fs.mkdir(path.join(dir, 'w'), { mode: 0o700 });
  const built = buildDocuments();
  mutateReport?.(built.report);
  mutateQuota?.(built.quota);
  mutateStatus?.(built.status);
  const files = [['report.json', built.report], ['s/' + QUOTA, built.quota],
    ['s/launch-owner.json', built.owner], ['s/launch-status.json', built.status],
    ['s/ledger.json', built.ledger], ['role.json', built.role]];
  for (const [name, value] of files) await writeJson(path.join(dir, name), value);
  await fs.chmod(dir, 0o700);
  await fs.chmod(path.join(dir, 's'), 0o700);
  for (const [name] of files) await fs.chmod(path.join(dir, name), 0o600);
  await afterWrite?.(dir);
  return { dir, ...built };
}

test('the plan is read-only and requires every production stage to be verified', () => {
  const p = plan();
  assert.equal(p.evidence, EVIDENCE);
  assert.equal(p.readOnly, true);
  assert.equal(p.assertions.selfClaimsDistrusted, true);
  assert.equal(p.assertions.allProductionStagesVerified, true);
  assert.equal(p.assertions.privateRegistryCrossChecked, true);
  assert.equal(p.c1c4EvidenceClaimed, false);
  assert.equal(p.deploymentReady, false);
  assert.equal(p.checks.length, 19);
  assert.equal(VERIFIED_STAGES.length, 9);
  assert.ok(p.checks.includes('one-shot-quota-verified'));
  assert.ok(p.checks.includes('abort-submission-only'));
  for (const item of ['--run', '--fix', 'file writes', 'systemd-run'])
    assert.equal(p.forbidden.includes(item), true, item);
});

test('the CLI offers only plan and verify and refuses every other option', async () => {
  const planned = await execute(process.execPath, [CLI, '--plan'], { cwd: ROOT });
  assert.equal(JSON.parse(planned.stdout).evidence, EVIDENCE);
  for (const args of [['--run'], ['--fix'], ['--verify'], ['--verify', '/tmp', '--fix'], ['--assess']]) {
    const refused = await execute(process.execPath, [CLI, ...args], { cwd: ROOT }).catch(e => e);
    assert.equal(refused.code, 2, args.join(' '));
    assert.match(refused.stderr, /OPTIONS_REFUSED/);
  }
  const absent = await execute(process.execPath, [CLI, '--verify', '/tmp/lb-adapter-evidence-missing'],
    { cwd: ROOT }).catch(e => e);
  assert.equal(absent.code, 1);
  assert.equal(JSON.parse(absent.stdout).status, 'unverified');
});

test('a complete adapter evidence directory verifies all 19 recomputed checks', async t => {
  const f = await fixture(t), calls = [];
  const report = await verify({ directory: f.dir, command: readOnlyCommand(calls) });
  assert.equal(report.status, 'verified', JSON.stringify(failed(report)));
  assert.equal(report.checks.length, plan().checks.length);
  assert.equal(report.checks.every(c => c.passed), true);
  assert.equal(report.selfClaimConsistent, true);
  assert.equal(report.recomputed.quota.singleBoundStop, true);
  assert.equal(report.recomputed.privateRegistryCrossChecked, true);
  assert.equal(report.recomputed.production.generationId, GEN);
  assert.equal(calls.length, 1);
});

test('a self claim that omits the cleanup stop is caught by command-ledger recomputation', async t => {
  const a = await fixture(t, { mutateReport: r => {
    r.actionQuota.stopCalls = 0; r.actionQuota.stopTargets = [];
  } });
  const ar = await verify({ directory: a.dir, command: readOnlyCommand([]) });
  assert.equal(ar.selfClaimConsistent, false);
  assert.equal(check(ar, 'report-self-claim-consistent').passed, false);
  const b = await fixture(t, { mutateReport: r => {
    r.commands.push({ exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', UNIT] });
  } });
  assert.equal(check(await verify({ directory: b.dir, command: readOnlyCommand([]) }),
    'single-identity-bound-cleanup-stop').passed, false);
});

test('an unverified production stage or a mismatched private generation is refused', async t => {
  const a = await fixture(t, { mutateReport: r => {
    r.stages.find(s => s.name === 'production-startup-identity').status = 'unverified';
  } });
  const ar = await verify({ directory: a.dir, command: readOnlyCommand([]) });
  assert.equal(check(ar, 'all-stages-verified').passed, false);
  assert.equal(ar.status, 'unverified');
  const b = await fixture(t, { mutateStatus: d => { d.generations.worker = 'c'.repeat(36); } });
  const br = await verify({ directory: b.dir, command: readOnlyCommand([]) });
  assert.equal(check(br, 'one-shot-quota-verified').passed, false);
  assert.equal(br.recomputed.privateRegistryCrossChecked, false);
  const c = await fixture(t, { mutateQuota: d => { d.invocationId = 'd'.repeat(32); } });
  assert.equal(check(await verify({ directory: c.dir, command: readOnlyCommand([]) }),
    'one-shot-quota-verified').passed, false);
});

test('a real abort stop, a falsified identity or a failed exit observation is refused', async t => {
  const a = await fixture(t, { mutateReport: r => {
    r.stages.find(s => s.name === 'production-abort-submit').value.stopped = true;
  } });
  assert.equal(check(await verify({ directory: a.dir, command: readOnlyCommand([]) }),
    'abort-submission-only').passed, false);
  const b = await fixture(t, { mutateReport: r => {
    r.stages.find(s => s.name === 'production-startup-identity').value.absent = true;
  } });
  assert.equal(check(await verify({ directory: b.dir, command: readOnlyCommand([]) }),
    'production-startup-identity').passed, false);
  const c = await fixture(t, { mutateReport: r => {
    r.stages.find(s => s.name === 'production-independent-exit-observation').value.processGone = false;
  } });
  assert.equal(check(await verify({ directory: c.dir, command: readOnlyCommand([]) }),
    'independent-exit-observation').passed, false);
});

test('a claimed admission is refused rather than promoted to C1-C4', async t => {
  const f = await fixture(t, { mutateQuota: d => { d.admitted = true; } });
  const report = await verify({ directory: f.dir, command: readOnlyCommand([]) });
  assert.equal(report.status, 'refused');
  assert.equal(report.admissionClaimed, true);
  assert.equal(check(report, 'admission-not-claimed').passed, false);
  assert.equal(report.c1c4EvidenceClaimed, false);
});

test('C1-C4, deployment-ready, a live unit, a failed terminal and relaxed modes are refused', async t => {
  const a = await fixture(t, { mutateReport: r => { r.c1c4EvidenceClaimed = true; } });
  assert.equal(check(await verify({ directory: a.dir, command: readOnlyCommand([]) }),
    'admission-not-claimed').passed, false);
  const b = await fixture(t, { mutateReport: r => { r.deploymentReady = true; } });
  const br = await verify({ directory: b.dir, command: readOnlyCommand([]) });
  assert.equal(check(br, 'report-shape').passed, false);
  assert.equal(check(br, 'no-production-promotion').passed, false);
  const c = await fixture(t);
  const stillLive = await verify({ directory: c.dir, command: readOnlyCommand([]),
    probeUnit: async () => ({ loadState: 'loaded', activeState: 'active' }) });
  assert.equal(check(stillLive, 'live-unit-absent').passed, false);
  const d = await fixture(t, { mutateReport: r => {
    r.stages.find(s => s.name === 'terminal-state-and-cgroup-events').value.activeStateFailed = true;
  } });
  assert.equal(check(await verify({ directory: d.dir, command: readOnlyCommand([]) }),
    'terminal-state-and-cgroup').passed, false);
  const e = await fixture(t, { afterWrite: dir => fs.chmod(path.join(dir, 'report.json'), 0o644) });
  assert.equal(check(await verify({ directory: e.dir, command: readOnlyCommand([]) }),
    'evidence-permissions').passed, false);
});

test('missing private files and an invalid directory are refused', async t => {
  const a = await fixture(t, { afterWrite: dir => fs.rm(path.join(dir, 's', QUOTA)) });
  const ar = await verify({ directory: a.dir, command: readOnlyCommand([]) });
  assert.equal(check(ar, 'evidence-files-present').passed, false);
  assert.equal(check(ar, 'one-shot-quota-verified').passed, false);
  for (const directory of [null, 'relative/dir', '/tmp/../etc', '/tmp/lb-adapter-evidence-missing']) {
    const report = await verify({ directory, command: readOnlyCommand([]) });
    assert.equal(report.status, 'unverified');
    assert.equal(check(report, 'directory-valid').passed, false);
  }
});

test('verification writes nothing and never reaches a hard-refused argv', async t => {
  const f = await fixture(t), calls = [];
  const before = (await fs.readdir(f.dir)).sort().join(',') + '|' +
    (await fs.readdir(path.join(f.dir, 's'))).sort().join(',');
  const command = async (exe, argv) => {
    if (argv.includes('stop') || argv.includes('start') || argv.includes('restart'))
      throw new Error('INJECTED_ARGV_REFUSED: ' + argv.join(' '));
    return readOnlyCommand(calls)(exe, argv);
  };
  await verify({ directory: f.dir, command });
  const after = (await fs.readdir(f.dir)).sort().join(',') + '|' +
    (await fs.readdir(path.join(f.dir, 's'))).sort().join(',');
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
    { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', 'stranger.service'] }], UNIT)
    .singleBoundStop, false);
  assert.equal(recomputeQuota([...good,
    { exe: SYSTEMCTL, argv: ['--user', 'daemon-reload'] }], UNIT).forbidden, 1);
});
