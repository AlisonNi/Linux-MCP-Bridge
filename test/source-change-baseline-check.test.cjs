'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const check = require('../scripts/source-change-baseline-check.cjs');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts/source-change-baseline-check.cjs');
// The user lifted the standing ruling on 2026-11-19 and allowed the seven
// registered src/ edits to be committed. The real working tree is now src-clean.
const REAL_STATUS = ' M docs/COMMANDS.md\n';
// Replaying the pre-commit tree keeps the historical attribution coverage: every
// one of those edits must still be traced to its batch and check-list entry.
const HISTORICAL_STATUS = [' M src/bridge.cjs', ' M src/server.cjs', ' M src/worker-native-product.cjs',
  ' M src/worker-native-startup-abort.cjs', ' M src/worker-native-startup.cjs',
  ' M src/worker-systemd.cjs', '?? src/worker-backend-optin.cjs'].join('\n');
const real = relative => fs.readFile(path.join(ROOT, relative), 'utf8');

async function verifyWith({ status = REAL_STATUS, plan, pkg, gitStatus } = {}) {
  const realPlan = await real('PROJECT_PLAN.md'), realPkg = await real('package.json');
  return check.verify({
    gitStatus: gitStatus || (async () => status),
    readText: async relative => relative === 'PROJECT_PLAN.md' ? (plan === undefined ? realPlan : plan)
      : relative === 'package.json' ? (pkg === undefined ? realPkg : pkg) : null
  });
}

test('the plan is read-only, does not change the audit verdict and never claims a pass', () => {
  const result = check.plan();
  assert.equal(result.evidence, 'source-change-baseline-check');
  assert.equal(result.status, 'plan');
  assert.equal(result.readOnly, true);
  assert.equal(result.reviewOnly, true);
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.attributedDoesNotMeanPass, true);
  assert.equal(result.attributionIsNotAdmission, true);
  assert.equal(result.doesNotChangeAuditVerdict, true);
  assert.equal(result.testsPassed, false);
  assert.equal(result.rulingLifted, true);
  assert.equal(result.deploymentReady, false);
  assert.equal(result.primaryBatch, 'M-P2-NATIVE-STARTUP-ABORT-01');
  assert.equal(result.auditCheck, 'no-production-source-changes');
  assert.equal(result.baseline.length, 7);
  assert.equal(result.productionEntryWired, true);
  assert.equal(result.productionEntrySelected, false);
  assert.equal(result.laterBatches.length, 2);
  assert.equal(result.rulingMarks.length, 3);
  assert.equal(result.forbidden.includes('--run'), true);
  assert.equal(result.sideEffects.fileWrites, 0);
  assert.equal(result.sideEffects.gitMutations, 0);
  assert.deepEqual(result.sideEffects.externalCommands, ['git status --porcelain']);
});

test('the source has no writes and its only external command is read-only git status', async () => {
  const source = await fs.readFile(SCRIPT, 'utf8');
  assert.doesNotMatch(source, /fs\.(?:write|mkdir|appendFile|unlink|rename|chmod|rm)\w*\b/);
  assert.doesNotMatch(source, /'git',\s*\[\s*'(?:commit|add|push|reset|checkout|restore|clean|stash)'/);
  assert.match(source, /'git', \['status', '--porcelain'\]/);
  assert.match(source, /doesNotChangeAuditVerdict: true/);
  assert.match(source, /auditRedRemains: sourceChanges\.length > 0/);
  assert.doesNotMatch(source, /args\[0\] === '--run'/);
  assert.doesNotMatch(source, /args\[0\] === '--fix'/);
});

test('parseSourceChanges accepts modified, untracked and renamed src files only', () => {
  const status = [' M src/a.cjs', '?? src/b.cjs', 'R  src/old.cjs -> src/c.cjs',
    ' M docs/COMMANDS.md', ' M src/not-cjs.txt', '?? scripts/tool.cjs'].join('\n');
  assert.deepEqual(check.parseSourceChanges(status), ['src/a.cjs', 'src/b.cjs', 'src/c.cjs']);
  assert.deepEqual(check.parseSourceChanges(''), []);
});

test('the committed working tree is clean while the historical baseline stays attributed', async () => {
  const result = await verifyWith();
  assert.equal(result.status, 'attributed');
  assert.equal(result.auditRedRemains, false);
  assert.equal(result.doesNotChangeAuditVerdict, true);
  assert.equal(result.attributedDoesNotMeanPass, true);
  assert.equal(result.testsPassed, false);
  assert.equal(result.rulingRecorded, true);
  assert.equal(result.rulingLifted, true);
  assert.equal(result.sourceChangeCount, 0);
  assert.deepEqual(result.rows, []);
  assert.deepEqual(result.unregisteredChanges, []);
  assert.deepEqual(result.missingEvidence, []);
  assert.equal(result.baselineAbsentFromWorkingTree.length, 7);
  assert.equal(result.admissionBoundary.productionEntrySelected, false);
  assert.equal(result.admissionBoundary.productionEntryWired, true);
});

test('the seven historical src/ changes remain fully attributed when replayed', async () => {
  const result = await verifyWith({ status: HISTORICAL_STATUS });
  assert.equal(result.status, 'attributed');
  assert.equal(result.auditRedRemains, true);
  assert.equal(result.sourceChangeCount, 7);
  assert.equal(result.rows.length, 7);
  assert.equal(result.rows.every(row => row.status === 'registered'), true);
  assert.equal(result.rows.every(row => row.planBasis && row.checkListed), true);
  assert.deepEqual(result.unregisteredChanges, []);
  assert.deepEqual(result.missingEvidence, []);
  assert.deepEqual(result.baselineAbsentFromWorkingTree, []);
  assert.equal(result.rows.find(row => row.file === 'src/worker-systemd.cjs').laterBatches.length, 2);
  for (const file of ['src/worker-backend-optin.cjs', 'src/server.cjs', 'src/bridge.cjs'])
    assert.equal(result.rows.find(row => row.file === file).batch, 'M-P2-ENTRY-WORKER-OPTIN-01');
});

test('a new unregistered production source change is never hidden behind the historical baseline', async () => {
  const result = await verifyWith({ status: HISTORICAL_STATUS + '\n M src/brand-new-production.cjs' });
  assert.equal(result.status, 'unattributed');
  assert.equal(result.auditRedRemains, true);
  assert.deepEqual(result.unregisteredChanges, ['src/brand-new-production.cjs']);
  assert.match(result.missingEvidence.join(' '), /no baseline entry/);
  const added = result.rows.find(row => row.file === 'src/brand-new-production.cjs');
  assert.equal(added.registered, false);
  assert.equal(added.batch, null);
});

test('a missing plan batch, missing file registration or missing ruling is reported', async () => {
  const realPlan = await real('PROJECT_PLAN.md');
  const noBatch = await verifyWith({ status: HISTORICAL_STATUS,
    plan: realPlan.split('M-P2-NATIVE-STARTUP-ABORT-01').join('REMOVED_BATCH') });
  assert.equal(noBatch.status, 'unattributed');
  assert.match(noBatch.missingEvidence.join(' '), /plan basis missing/);
  const noFile = await verifyWith({ status: HISTORICAL_STATUS,
    plan: realPlan.split('src/worker-native-startup.cjs').join('src/REMOVED.cjs') });
  assert.equal(noFile.status, 'unattributed');
  assert.match(noFile.missingEvidence.join(' '), /src\/worker-native-startup\.cjs: plan basis missing/);
  const noRuling = await verifyWith({ status: HISTORICAL_STATUS,
    plan: realPlan.split('用户已于 2026-11-19 解除既有裁定').join('待定') });
  assert.equal(noRuling.status, 'unattributed');
  assert.equal(noRuling.rulingRecorded, false);
  assert.match(noRuling.missingEvidence.join(' '), /ruling record missing/);
});

test('a missing check-list registration is reported instead of assumed', async () => {
  const realPkg = await real('package.json');
  const result = await verifyWith({ status: HISTORICAL_STATUS,
    pkg: realPkg.split('node --check src/worker-systemd.cjs').join('') });
  assert.equal(result.status, 'unattributed');
  assert.match(result.missingEvidence.join(' '), /check list registration missing/);
  assert.equal(result.rows.find(row => row.file === 'src/worker-systemd.cjs').checkListed, false);
});

test('unavailable git status or baseline documents are refused, not guessed', async () => {
  const unavailable = await verifyWith({ gitStatus: async () => { throw new Error('ENOENT'); } });
  assert.equal(unavailable.reason, 'GIT_STATUS_UNAVAILABLE');
  const invalid = await verifyWith({ gitStatus: async () => null });
  assert.equal(invalid.reason, 'GIT_STATUS_INVALID');
  const noDocuments = await check.verify({ gitStatus: async () => HISTORICAL_STATUS,
    readText: async () => { throw new Error('ENOENT'); } });
  assert.equal(noDocuments.reason, 'BASELINE_DOCUMENTS_UNAVAILABLE');
  for (const result of [unavailable, invalid, noDocuments]) {
    assert.equal(result.status, 'refused');
    assert.equal(result.doesNotChangeAuditVerdict, true);
    assert.equal(result.testsPassed, false);
    assert.equal(result.rulingLifted, true);
  }
});

test('a clean working tree reports no source changes and no remaining audit red', async () => {
  const result = await verifyWith({ status: ' M docs/COMMANDS.md\n' });
  assert.equal(result.status, 'attributed');
  assert.equal(result.sourceChangeCount, 0);
  assert.equal(result.auditRedRemains, false);
  assert.deepEqual(result.rows, []);
  assert.deepEqual(result.baselineAbsentFromWorkingTree.length, 7);
});

test('the CLI exposes only --plan and --baseline', async () => {
  assert.equal((await check.main([])).status, 'plan');
  assert.equal((await check.main(['--plan'])).status, 'plan');
  assert.equal((await check.main(['--run'])).reason, 'BASELINE_OPTIONS_REFUSED');
  assert.equal((await check.main(['--fix'])).reason, 'BASELINE_OPTIONS_REFUSED');
  assert.equal((await check.main(['--baseline', 'extra'])).reason, 'BASELINE_OPTIONS_REFUSED');
  const baseline = await check.main(['--baseline']);
  assert.equal(baseline.readOnly, true);
  assert.equal(baseline.doesNotChangeAuditVerdict, true);
  assert.equal(baseline.attributedDoesNotMeanPass, true);
  assert.equal(baseline.rulingLifted, true);
});

test('baseline, ruling marks and the admission boundary are frozen and repeated in every report', async () => {
  assert.equal(Object.isFrozen(check.BASELINE), true);
  assert.equal(Object.isFrozen(check.RULING_MARKS), true);
  assert.equal(Object.isFrozen(check.LATER_BATCHES), true);
  assert.equal(check.RULING_LIFTED, true);
  for (const entry of check.BASELINE) assert.equal(Object.isFrozen(entry), true);
  const result = await verifyWith();
  assert.equal(result.gaps.length, 5);
  assert.match(result.gaps.join(' '), /ruling was lifted/);
  assert.match(result.gaps.join(' '), /verdict rule was NOT changed/);
  assert.match(result.gaps.join(' '), /pushing to origin is still unauthorized/);
  assert.match(result.gaps.join(' '), /never constitutes C1-C4 acceptance/);
  assert.deepEqual(result.admissionBoundary, { admitted: false, deploymentReady: false,
    c1c4EvidenceClaimed: false, productionEntryWired: true, productionEntrySelected: false });
  assert.equal(result.sideEffects.gitMutations, 0);
  assert.equal(result.sideEffects.fileWrites, 0);
});
