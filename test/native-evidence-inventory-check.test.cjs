'use strict';
// M-P2-NATIVE-EVIDENCE-INVENTORY-01 regressions. Every fixture is a private
// temporary state root with injected report.json files; no real systemd unit is
// touched. Reviewers, the readonly probe and the command double are injected.
const test = require('node:test');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const fs = require('node:fs/promises');
const execute = promisify(execFile);
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts/native-evidence-inventory-check.cjs');
const { plan, inventory, recomputeLedger, compareQuota, EVIDENCE, GAPS } = require(CLI);

const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const TRIPLE = 'native-product-triple-real-check';
const ABSENT = 'native-startup-absent-target-real-check';
const WINDOW = 'native-startup-window-real-check';
const ADAPTER = 'native-startup-adapter-real-unit-check';
const W = 'localbridge-worker-v2-' + 'a'.repeat(32) + '.service';
const C = 'localbridge-controller-v2-' + 'b'.repeat(32) + '.service';
const G = 'localbridge-guard-v2-' + 'c'.repeat(32) + '.service';
const ABSENT_UNIT = 'lb-sa-absent-' + 'd'.repeat(32) + '.service';
const WINDOW_UNIT = 'lb-sa-win-' + 'e'.repeat(32) + '.service';
const ADAPTER_UNIT = 'lb-sa-real-' + 'f'.repeat(32) + '.service';
const readOnlyCommand = calls => async (exe, argv) => {
  calls.push({ exe, argv: [...argv] });
  if (exe === SYSTEMCTL && argv[1] === 'show' && argv.includes('LoadState'))
    return { stdout: 'LoadState=not-found\nActiveState=inactive\n', stderr: '' };
  throw new Error('INJECTED_ARGV_REFUSED: ' + exe + ' ' + argv.join(' '));
};
const probeAbsent = async unit => ({ unit, loadState: 'not-found', activeState: 'inactive' });
const check = (report, name) => report.checks.find(c => c.name === name);
const failed = report => report.checks.filter(c => !c.passed).map(c => c.name);

function makeCommands(units, stops) {
  return [
    { exe: SYSTEMCTL, argv: ['--user', 'is-system-running'] },
    { exe: SYSTEMD_RUN, argv: ['--help'] },
    ...units.map(unit => ({ exe: SYSTEMD_RUN,
      argv: ['--user', '--quiet', '--collect', '--unit=' + unit, '--property=Type=notify'] })),
    ...Array.from({ length: 3 }, () => ({ exe: SYSTEMCTL,
      argv: ['--user', 'show', units[0], '-p', 'Id', '-p', 'LoadState'] })),
    ...stops.map(unit => ({ exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', unit] }))
  ];
}
function tripleDoc(units, stops, { claimEmpty = false, status = 'verified' } = {}) {
  const stopTargets = claimEmpty ? [] : stops;
  const perUnit = claimEmpty ? {} : Object.fromEntries(stops.map(u => [u, 1]));
  return { evidence: TRIPLE, status, deploymentReady: false, c1c4EvidenceClaimed: false,
    units: Object.fromEntries(units.map((unit, i) => [['worker', 'controller', 'guard'][i], { unit }])),
    commands: makeCommands(units, stops),
    actionQuota: { stopTargets, perUnit, forbidden: 0, overQuota: false, allowStop: false },
    verification: { actionQuotaOk: true } };
}
function singleDoc(evidence, unit, status = 'verified') {
  const stops = evidence === ABSENT ? [] : [unit];
  return { evidence, status, unit, deploymentReady: false, c1c4EvidenceClaimed: false,
    commands: makeCommands([unit], stops),
    actionQuota: { systemdRunCalls: 1, systemdRunUnitTargets: ['--unit=' + unit],
      readonlyHelpCalls: 1, stopCalls: stops.length, stopTargets: stops, forbiddenCommands: 0 },
    verification: { actionQuotaOk: true } };
}

function buildDocs() {
  return {
    'ntr-good': tripleDoc([W, C, G], [C, W]),
    'ntr-bad': tripleDoc([W, C, G], [C, W], { claimEmpty: true }),
    'absent-good': singleDoc(ABSENT, ABSENT_UNIT),
    'window-good': singleDoc(WINDOW, WINDOW_UNIT),
    'adapter-good': singleDoc(ADAPTER, ADAPTER_UNIT),
    'adapter-unverified': singleDoc(ADAPTER, ADAPTER_UNIT, 'unverified')
  };
}
const fakeReviewers = status => ({
  [TRIPLE]: async () => ({ status, checks: [{ name: 'x', passed: status === 'verified' }] }),
  [ABSENT]: async () => ({ status: 'verified', checks: [{ name: 'y', passed: true }] }),
  [WINDOW]: async () => ({ status: 'verified', checks: [{ name: 'z', passed: true }] }),
  [ADAPTER]: async () => ({ status: 'verified', checks: [{ name: 'q', passed: true }] })
});

async function fixture(t, { mutate, afterWrite } = {}) {
  const root = await mkTempDir('.lb-inventory-');
  t.after(async () => { await fs.rm(root, { recursive: true, force: true }); });
  const docs = buildDocs();
  mutate?.(docs);
  for (const [name, doc] of Object.entries(docs)) {
    const dir = path.join(root, name);
    await fs.mkdir(dir, { mode: 0o700 });
    await fs.writeFile(path.join(dir, 'report.json'), JSON.stringify(doc), { mode: 0o600 });
    await fs.chmod(dir, 0o700);
    await fs.chmod(path.join(dir, 'report.json'), 0o600);
  }
  await fs.mkdir(path.join(root, 'unknown-run'), { mode: 0o700 });
  await fs.writeFile(path.join(root, 'unknown-run', 'report.json'),
    JSON.stringify({ evidence: 'some-other-runner', status: 'verified' }), { mode: 0o600 });
  await fs.chmod(root, 0o700);
  await afterWrite?.(root);
  return { root, docs };
}
const run = (root, extra = {}) => inventory({ stateRoot: root,
  command: readOnlyCommand([]), probeUnit: probeAbsent,
  reviewers: fakeReviewers('verified'), ...extra });

test('the plan is read-only, registers four runners and six machine-checked gaps', () => {
  const p = plan();
  assert.equal(p.evidence, EVIDENCE);
  assert.equal(p.readOnly, true);
  assert.equal(p.assertions.selfClaimsDistrusted, true);
  assert.equal(p.assertions.quotaRecomputedFromCommands, true);
  assert.equal(p.assertions.dedicatedReviewersReused, true);
  assert.equal(p.c1c4EvidenceClaimed, false);
  assert.equal(p.deploymentReady, false);
  assert.equal(p.productionUnitsChanged, false);
  assert.equal(p.knownRunners.length, 4);
  assert.equal(p.knownRunners.filter(k => k.reviewer).length, 4);
  assert.equal(p.knownRunners.filter(k => !k.reviewer).length, 0);
  assert.equal(p.gaps.length, 6);
  assert.equal(p.checks.length, 13);
  assert.ok(p.gaps.some(g => g.id === 'admitted-true-real-run' && g.requiresAuthorization));
  assert.ok(p.gaps.some(g => g.id === 'unit-retained-real-branch' && g.outOfIsolationBoundary));
  assert.ok(p.gaps.some(g => g.id === 'c1-c4-evidence' && g.state === 'unassessed'));
  for (const item of ['--run', '--fix', 'file writes', 'systemd-run'])
    assert.equal(p.forbidden.includes(item), true, item);
  assert.match(p.usage, /--inventory <absolute-state-root>/);
});

test('the CLI offers only plan and inventory and refuses every other option', async () => {
  const planned = await execute(process.execPath, [CLI, '--plan'], { cwd: ROOT });
  assert.equal(JSON.parse(planned.stdout).evidence, EVIDENCE);
  assert.equal(JSON.parse((await execute(process.execPath, [CLI], { cwd: ROOT })).stdout).readOnly, true);
  for (const args of [['--run'], ['--fix'], ['--inventory'], ['--inventory', '/tmp', '--fix'],
    ['--assess'], ['--plan', '--inventory', '/tmp']]) {
    const refused = await execute(process.execPath, [CLI, ...args], { cwd: ROOT }).catch(e => e);
    assert.equal(refused.code, 2, args.join(' '));
    assert.match(refused.stderr, /OPTIONS_REFUSED/);
  }
  const absent = await execute(process.execPath, [CLI, '--inventory', '/tmp/lb-inventory-missing'],
    { cwd: ROOT }).catch(e => e);
  assert.equal(absent.code, 1);
  assert.equal(JSON.parse(absent.stdout).status, 'unverified');
});

test('a complete inventory verifies 13 checks and reports coverage, reviewer gaps and findings', async t => {
  const f = await fixture(t);
  const report = await run(f.root);
  assert.equal(report.status, 'verified', JSON.stringify(failed(report)));
  assert.equal(report.checks.length, plan().checks.length);
  assert.equal(report.checks.every(c => c.passed), true);
  assert.equal(report.readOnly, true);
  assert.equal(report.productionUnitsChanged, false);
  assert.equal(report.c1c4EvidenceClaimed, false);
  assert.equal(report.gaps.length, GAPS.length);
  assert.equal(report.gaps.find(g => g.id === 'c1-c4-evidence').state, 'evidence-obtained-not-accepted');
  assert.equal(report.gaps.find(g => g.id === 'production-entry-wiring').state, 'outside-inventory-scope');
  assert.equal(report.ignoredDirectories, 1);
  assert.equal(report.runs.length, 6);
  assert.equal(report.coverage.totalRuns, 6);
  assert.equal(report.coverage.independentlyVerified, 6);
  assert.equal(report.coverage.reviewUnavailable, 0);
  assert.equal(report.coverage.byKind.length, 4);
  assert.deepEqual(report.reviewerGaps, []);
  assert.equal(report.consistencyStatus, 'discrepancies-found');
  assert.equal(report.coverage.quotaDiscrepancies, 1);
  assert.equal(report.coverage.selfReportedVerifiedButReviewFailed, 0);
  assert.equal(report.coverage.selfReportedVerifiedWithoutReviewer, 0);
  const bad = report.runs.find(r => r.name === 'ntr-bad');
  assert.equal(bad.quotaDiscrepancies.length > 0, true);
  assert.ok(bad.quotaDiscrepancies.some(d => d.field === 'stopTargets'));
  const window = report.runs.find(r => r.name === 'window-good');
  assert.equal(window.review.status, 'verified');
  assert.equal(window.reviewer, 'native-startup-window-evidence-check.cjs');
});

test('a self claim of zero stops is recomputed from the command ledger, not trusted', async t => {
  const f = await fixture(t, { mutate: docs => { delete docs['ntr-good'].actionQuota; } });
  const report = await run(f.root);
  assert.equal(report.status, 'verified');
  const good = report.runs.find(r => r.name === 'ntr-good');
  assert.equal(good.ledger.stopTargets.length, 2);
  assert.equal(good.ledger.systemdRun, 3);
  assert.equal(good.ledger.help, 1);
  assert.equal(good.ledger.shows, 3);
  assert.equal(good.quotaDiscrepancies.length, 0);
});

test('a verified run whose independent review fails is surfaced as a conflict', async t => {
  const f = await fixture(t);
  const report = await run(f.root, { reviewers: fakeReviewers('unverified') });
  assert.equal(report.coverage.selfReportedVerifiedButReviewFailed > 0, true);
  assert.equal(report.coverage.independentlyVerified, 4);
  assert.equal(report.consistencyStatus, 'discrepancies-found');
  const bad = report.runs.find(r => r.name === 'ntr-bad');
  assert.equal(bad.review.status, 'unverified');
  assert.deepEqual(bad.review.failed, ['x']);
});

test('a claimed admission is refused and never promoted to C1-C4', async t => {
  const f = await fixture(t, { mutate: docs => { docs['ntr-good'].admitted = true; } });
  const report = await run(f.root);
  assert.equal(report.status, 'refused');
  assert.equal(check(report, 'no-admission-claimed').passed, false);
  assert.equal(report.c1c4EvidenceClaimed, false);
  assert.equal(report.deploymentReady, false);
});

test('C1-C4, deployment-ready and production-unit claims fail the inventory', async t => {
  const a = await fixture(t, { mutate: docs => { docs['absent-good'].c1c4EvidenceClaimed = true; } });
  assert.equal(check(await run(a.root), 'no-c1c4-claimed').passed, false);
  const b = await fixture(t, { mutate: docs => { docs['absent-good'].deploymentReady = true; } });
  assert.equal(check(await run(b.root), 'deployment-ready-false').passed, false);
  const c = await fixture(t, { mutate: docs => {
    docs['window-good'].commands.push({ exe: SYSTEMCTL,
      argv: ['--user', '--no-block', 'stop', 'localbridge.service'] });
  } });
  const cr = await run(c.root);
  assert.equal(check(cr, 'isolated-unit-names').passed, false);
  assert.equal(cr.status, 'unverified');
});

test('a missing command ledger, a still-live unit and relaxed permissions are refused', async t => {
  const a = await fixture(t, { mutate: docs => { delete docs['adapter-good'].commands; } });
  assert.equal(check(await run(a.root), 'every-run-readable').passed, false);
  const b = await fixture(t);
  const stillLive = await run(b.root, { probeUnit: async unit => ({ unit, loadState: 'loaded' }) });
  assert.equal(check(stillLive, 'terminal-units-absent').passed, false);
  assert.equal(stillLive.status, 'unverified');
  const c = await fixture(t, { afterWrite: root =>
    fs.chmod(path.join(root, 'absent-good', 'report.json'), 0o644) });
  assert.equal(check(await run(c.root), 'evidence-permissions').passed, false);
});

test('an empty or invalid state root is refused without inventing evidence', async t => {
  for (const stateRoot of [null, 'relative/root', '/tmp/../etc', '/tmp/lb-inventory-missing']) {
    const report = await inventory({ stateRoot, command: readOnlyCommand([]), probeUnit: probeAbsent,
      reviewers: fakeReviewers('verified') });
    assert.equal(report.status, 'unverified');
    assert.equal(check(report, 'state-root-valid').passed, false);
  }
  const empty = await mkTempDir('.lb-inventory-empty-');
  t.after(async () => { await fs.rm(empty, { recursive: true, force: true }); });
  const report = await run(empty);
  assert.equal(check(report, 'evidence-directories-discovered').passed, false);
  assert.equal(report.status, 'unverified');
});

test('inventory writes nothing and never reaches a hard-refused argv', async t => {
  const f = await fixture(t), calls = [];
  const before = (await fs.readdir(f.root)).sort().join(',');
  const command = async (exe, argv) => {
    if (argv.includes('stop') || argv.includes('start') || argv.includes('restart'))
      throw new Error('INJECTED_ARGV_REFUSED: ' + argv.join(' '));
    return readOnlyCommand(calls)(exe, argv);
  };
  const report = await inventory({ stateRoot: f.root, command,
    reviewers: fakeReviewers('verified') });
  assert.equal(report.status, 'verified', JSON.stringify(failed(report)));
  const after = (await fs.readdir(f.root)).sort().join(',');
  assert.equal(after, before);
  assert.equal(calls.every(c => c.exe === SYSTEMCTL && c.argv[1] === 'show'), true);
  assert.equal(calls.length > 0, true);
});

test('a reviewer that throws is reported as a review error, not silently skipped', async t => {
  const f = await fixture(t);
  const report = await run(f.root, { reviewers: {
    [TRIPLE]: async () => { throw new Error('INJECTED_REVIEW_FAILURE'); },
    [ABSENT]: async () => ({ status: 'verified', checks: [] })
  } });
  assert.equal(report.coverage.independentlyVerified, 1);
  const bad = report.runs.find(r => r.name === 'ntr-bad');
  assert.equal(bad.review.status, 'review-error');
  assert.deepEqual(bad.review.failed, ['INJECTED_REVIEW_FAILURE']);
});

test('recomputeLedger and compareQuota work on raw ledgers and catch a false claim', () => {
  const cmds = makeCommands([W, C, G], [C, W]);
  const ledger = recomputeLedger(cmds);
  assert.equal(ledger.systemdRun, 3);
  assert.equal(ledger.help, 1);
  assert.equal(ledger.shows, 3);
  assert.equal(ledger.forbidden, 0);
  assert.deepEqual([...ledger.stopTargets].sort(), [C, W].sort());
  assert.equal(compareQuota(tripleDoc([W, C, G], [C, W]), ledger).length, 0);
  const falseClaim = compareQuota(tripleDoc([W, C, G], [C, W], { claimEmpty: true }), ledger);
  assert.ok(falseClaim.some(d => d.field === 'stopTargets'));
  assert.ok(falseClaim.some(d => d.field === 'perUnit'));
  assert.equal(recomputeLedger([{ exe: SYSTEMCTL, argv: ['--user', 'pkill', 'node'] }]).forbidden, 1);
});

test('failed or unavailable product review cannot clear evidence availability', async t => {
  const f = await fixture(t);
  const reviewers = fakeReviewers('verified');
  const report = await run(f.root, { reviewers: { ...reviewers,
    [TRIPLE]: async () => ({ status: 'unverified', checks: [{ name: 'failed', passed: false }] }) } });
  assert.equal(report.gaps.find(g => g.id === 'c1-c4-evidence').state, 'not-obtained-in-scanned-root');
  assert.equal(report.c1c4EvidenceClaimed, false);
  assert.equal(report.deploymentReady, false);
});
