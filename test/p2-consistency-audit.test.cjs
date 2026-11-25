'use strict';
// P2 consistency audit regressions. Every check is driven by injected readers;
// the tests never write a file, run a service command or mutate Git state.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts/p2-consistency-audit.cjs');
const { runP2ConsistencyAudit, extractLinks, currentSection, USER_DOCS, REVIEW_SCRIPTS } = require(CLI);

function harness(overrides = {}) {
  const files = overrides.files || {};
  const lists = overrides.lists || {};
  return {
    readText: async relative => Object.prototype.hasOwnProperty.call(files, relative)
      ? files[relative] : fs.readFile(path.join(ROOT, relative), 'utf8'),
    listDirectory: async relative => Object.prototype.hasOwnProperty.call(lists, relative)
      ? lists[relative] : fs.readdir(path.join(ROOT, relative)),
    gitStatus: async () => overrides.status ?? ' M package.json\n'
  };
}
const audit = overrides => runP2ConsistencyAudit(harness(overrides));
const named = (result, name) => result.checks.find(c => c.name === name);
const real = async relative => fs.readFile(path.join(ROOT, relative), 'utf8');

test('a consistent repository is ready and the audit declares zero side effects', async () => {
  const result = await audit();
  assert.equal(result.ready, true, JSON.stringify(result.checks.filter(c => !c.passed)));
  assert.equal(result.evidence, 'p2-phase-close-consistency-audit');
  assert.equal(result.reviewOnly, true);
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.deploymentReady, false);
  assert.equal(result.checks.length, 29);
  assert.deepEqual(result.sideEffects, { fileWrites: 0, serviceActions: 0, configWrites: 0,
    gitMutations: 0, externalCommands: ['git status --porcelain'] });
  assert.equal(named(result, 'check-list-complete').passed, true);
  assert.equal(named(result, 'doc-links-resolve').passed, true);
  assert.deepEqual(result.findings.brokenLinks, []);
  assert.equal(USER_DOCS.length, 12);
  assert.equal(REVIEW_SCRIPTS.length, 20);
});

test('a missing or stale check-list entry fails the audit', async () => {
  const pkg = await real('package.json');
  const dropped = await audit({ files: { 'package.json': pkg.replace('node --check scripts/rollout-design-review.cjs && ', '') } });
  assert.equal(named(dropped, 'check-list-complete').passed, false);
  assert.ok(dropped.findings.checkList.missingFromCheck.includes('scripts/rollout-design-review.cjs'));
  const stale = await audit({ files: { 'package.json': pkg.replace('node --check scripts/desktop-check.cjs', 'node --check scripts/ghost-check.cjs') } });
  assert.equal(named(stale, 'check-list-complete').passed, false);
  assert.ok(stale.findings.checkList.staleInCheck.includes('scripts/ghost-check.cjs'));
});

test('a missing decision record or an undated decision prompt fails', async () => {
  const plan = await real('PROJECT_PLAN.md');
  const noDecision = await audit({ files: { 'PROJECT_PLAN.md': plan.replace(/三项均否|全部否决/g, '待用户确认') } });
  assert.equal(named(noDecision, 'decision-recorded').passed, false);
  const prompt = await real('docs/C3B_DECISION_REVIEW_PROMPT.md');
  const undated = await audit({ files: { 'docs/C3B_DECISION_REVIEW_PROMPT.md': prompt + '\n- 未提交过 Git（本次上传为首次）。\n' } });
  assert.equal(named(undated, 'decision-prompt-dated').passed, false);
  const stalePrompt = await audit({ files: { 'docs/C3B_DECISION_REVIEW_PROMPT.md': '## 待决策\n- 未提交过 Git（本次上传为首次）。' } });
  assert.equal(named(stalePrompt, 'decision-prompt-dated').passed, false);
});

test('a current-status section missing a boundary flag fails', async () => {
  const plan = await real('PROJECT_PLAN.md');
  const result = await audit({ files: { 'PROJECT_PLAN.md': plan.replaceAll('deploymentReady=false', 'deploymentReady 未说明') } });
  assert.equal(named(result, 'current-status-flags').passed, false);
  const empty = await audit({ files: { 'PROJECT_PLAN.md': '# 空计划\n\n无当前状态。' } });
  assert.equal(named(empty, 'current-status-flags').passed, false);
  assert.equal(currentSection('# 空计划\n\n无当前状态。'), '');
});

test('an overclaim in a user document fails', async () => {
  const readme = await real('README.md');
  const result = await audit({ files: { 'README.md': readme + '\nworker 已上线，可默认使用。' } });
  assert.equal(named(result, 'no-overclaim').passed, false);
  assert.ok(result.findings.overclaims.some(x => x.includes('README.md')));
});

test('a broken or out-of-repository link fails', async () => {
  const readme = await real('README.md');
  const broken = await audit({ files: { 'README.md': readme + '\n见 [失效文档](missing-doc.md)。' } });
  assert.equal(named(broken, 'doc-links-resolve').passed, false);
  assert.ok(broken.findings.brokenLinks.some(x => x.includes('missing-doc.md')));
  const outside = await audit({ files: { 'README.md': readme + '\n见 [计划](../PROJECT_PLAN.md)。' } });
  assert.equal(named(outside, 'doc-links-resolve').passed, false);
  assert.ok(outside.findings.brokenLinks.some(x => x.includes('../PROJECT_PLAN.md')));
});

test('extractLinks skips external links and anchors and keeps angle-bracket targets', () => {
  const links = extractLinks([
    '[外链](https://example.com/x)', '[锚点](#section)', '[绝对](/tmp/x)',
    '[尖括号](<docs/COMMANDS.md>)', '[带锚点](docs/COMMANDS.md#小节)', '[跳出](../OUT.md)'
  ].join('\n'), 'README.md');
  assert.equal(links.length, 3);
  assert.ok(links.some(l => l.target === 'docs/COMMANDS.md' && !l.outside));
  assert.ok(links.some(l => l.outside === true));
});

test('an unregistered review script or a mismatched CLI mode fails', async () => {
  const commands = await real('docs/COMMANDS.md');
  const unregistered = await audit({ files: { 'docs/COMMANDS.md': commands.replace('rollout-design-review.cjs', 'rollout-review.cjs') } });
  assert.equal(named(unregistered, 'commands-registered').passed, false);
  assert.ok(unregistered.findings.unregistered.includes('scripts/rollout-design-review.cjs'));
  const script = await real('scripts/rollout-design-review.cjs');
  const mismatch = await audit({ files: { 'scripts/rollout-design-review.cjs': script.replaceAll('--decision', '--choices') } });
  assert.equal(named(mismatch, 'cli-modes-consistent').passed, false);
});

test('a missing historical shell-default note or a contradictory public lifetime fails', async () => {
  const commands = await real('docs/COMMANDS.md');
  const shell = await audit({ files: { 'docs/COMMANDS.md': commands.replace('历史时点', '当时') } });
  assert.equal(named(shell, 'shell-default-noted').passed, false);
  const checklist = await real('docs/RELEASE_CHECKLIST.md');
  const lifetime = await audit({ files: { 'docs/RELEASE_CHECKLIST.md': checklist.replace('可选范围 1–72 小时', '每次最多 2 小时') } });
  assert.equal(named(lifetime, 'public-lifetime-consistent').passed, false);
});

test('a broken batch-number sequence fails', async () => {
  const lines = (await real('PROJECT_PLAN.md')).split('\n');
  const index = lines.findIndex(line => /^\*\*2026-\d{2}-\d{2} 第二批[：:]/.test(line));
  assert.ok(index >= 0, 'second batch heading present');
  lines[index] = lines[index].replace('第二批：', '第二批次：');
  const result = await audit({ files: { 'PROJECT_PLAN.md': lines.join('\n') } });
  assert.equal(named(result, 'batch-numbering-continuous').passed, false);
  assert.ok(Array.isArray(result.findings.batchNumbers));
});

test('any src/ change in git status fails the no-production-source-changes check', async () => {
  const result = await audit({ status: ' M package.json\n M src/server.cjs\n?? scripts/p2-consistency-audit.cjs\n' });
  assert.equal(named(result, 'no-production-source-changes').passed, false);
  assert.deepEqual(result.findings.sourceChanges, ['src/server.cjs']);
  const clean = await audit({ status: ' M package.json\n M PROJECT_PLAN.md\n' });
  assert.equal(named(clean, 'no-production-source-changes').passed, true);
});

test('the three startup-abort static gates can each be driven to a failure', async () => {
  const product = await real('src/worker-native-product.cjs');
  const armed = await audit({ files: { 'src/worker-native-product.cjs': product + '\n// startupAbortAdapter: true\n' } });
  assert.equal(named(armed, 'startup-abort-production-unarmed').passed, false);
  assert.ok(armed.findings.startupAbort.armedInProduction.includes('src/worker-native-product.cjs'));
  assert.equal(named(await audit(), 'startup-abort-production-unarmed').passed, true);

  const abortModule = await real('src/worker-native-startup-abort.cjs');
  const brokenLoop = await audit({ files: { 'src/worker-native-startup-abort.cjs':
    abortModule.replace('for (const name of E2_FILES)', 'for (const name of NEVER_E2_FILES)') } });
  assert.equal(named(brokenLoop, 'startup-abort-e2-boundary').passed, false);
  const lostHandoff = await audit({ files: { 'src/worker-native-product.cjs':
    product.replace('assertStartupHandoff(abortPermit)', 'assertStartupHandoff(null)') } });
  assert.equal(named(lostHandoff, 'startup-abort-e2-boundary').passed, false);
  assert.equal(named(await audit(), 'startup-abort-e2-boundary').passed, true);

  const adapterHarness = await real('test/fixtures/worker-native-startup-adapter-fixture.cjs');
  const noRefusal = await audit({ files: { 'test/fixtures/worker-native-startup-adapter-fixture.cjs':
    adapterHarness.replace('ADAPTER_FIXTURE_EXEC_REFUSED', 'ALLOW_ANY_EXEC') } });
  assert.equal(named(noRefusal, 'startup-abort-fixture-gates').passed, false);
  const startupHarness = await real('test/fixtures/worker-native-startup-fixture.cjs');
  const realCommand = await audit({ files: { 'test/fixtures/worker-native-startup-fixture.cjs':
    startupHarness + "\nspawn('/usr/bin/systemctl', ['--user']);\n" } });
  assert.equal(named(realCommand, 'startup-abort-fixture-gates').passed, false);
  assert.equal(named(await audit(), 'startup-abort-fixture-gates').passed, true);
});

test('the real-unit static gate can be driven to a failure by each of its contracts', async () => {
  const script = await real('scripts/native-startup-adapter-real-unit-check.cjs');
  const noAck = await audit({ files: { 'scripts/native-startup-adapter-real-unit-check.cjs':
    script.replace('ack !== ACK', 'ack === ACK') } });
  assert.equal(named(noAck, 'startup-abort-real-unit-gates').passed, false);
  assert.match(named(noAck, 'startup-abort-real-unit-gates').detail, /ack-gated/);
  const noMatrix = await audit({ files: { 'scripts/native-startup-adapter-real-unit-check.cjs':
    script.replace('terminalCollected', 'terminalIgnored') } });
  assert.equal(named(noMatrix, 'startup-abort-real-unit-gates').passed, false);
  assert.match(named(noMatrix, 'startup-abort-real-unit-gates').detail, /verification-matrix/);
  const noMirror = await audit({ files: { 'src/worker-systemd.cjs':
    (await real('src/worker-systemd.cjs')).replace("'-.slice'", "'root.slice'") } });
  assert.equal(named(noMirror, 'startup-abort-real-unit-gates').passed, false);
  assert.match(named(noMirror, 'startup-abort-real-unit-gates').detail, /requires-mirrored/);
  const realRun = await audit({ files: { 'test/native-startup-adapter-real-unit-check.test.cjs':
    (await real('test/native-startup-adapter-real-unit-check.test.cjs')) + '\nrunCheck({ ack: ACK });\n' } });
  assert.equal(named(realRun, 'startup-abort-real-unit-gates').passed, false);
  assert.match(named(realRun, 'startup-abort-real-unit-gates').detail, /injected-regressions/);
  assert.equal(named(await audit(), 'startup-abort-real-unit-gates').passed, true);
});

test('the absent-target and admission-boundary gates can each be driven to a failure', async () => {
  const absent = await real('scripts/native-startup-absent-target-real-check.cjs');
  const noAck = await audit({ files: { 'scripts/native-startup-absent-target-real-check.cjs':
    absent.replace('ack !== ACK', 'ack === ACK') } });
  assert.equal(named(noAck, 'startup-absent-target-gates').passed, false);
  assert.match(named(noAck, 'startup-absent-target-gates').detail, /ack-gated/);
  const noZeroStop = await audit({ files: { 'scripts/native-startup-absent-target-real-check.cjs':
    absent.replace('finalQuota.stopCalls === 0', 'finalQuota.stopCalls >= 0') } });
  assert.equal(named(noZeroStop, 'startup-absent-target-gates').passed, false);
  assert.match(named(noZeroStop, 'startup-absent-target-gates').detail, /zero-stop-freeze/);
  const noRegression = await audit({ files: { 'test/native-startup-absent-target-real-check.test.cjs':
    (await real('test/native-startup-absent-target-real-check.test.cjs')).replace('INJECTED_ARGV_REFUSED', 'ALLOW_ANY_ARGV') } });
  assert.equal(named(noRegression, 'startup-absent-target-gates').passed, false);
  assert.match(named(noRegression, 'startup-absent-target-gates').detail, /injected-regressions/);

  const terminal = await real('src/worker-terminal.cjs');
  const admitted = await audit({ files: { 'src/worker-terminal.cjs':
    terminal.replace('admitted: false, deploymentReady: false', 'admitted: true, deploymentReady: false') } });
  assert.equal(named(admitted, 'native-admission-boundary-gates').passed, false);
  assert.match(named(admitted, 'native-admission-boundary-gates').detail, /terminal-summary-false/);
  const review = await real('src/worker-terminal-review.cjs');
  const unlocked = await audit({ files: { 'src/worker-terminal-review.cjs':
    review.replace('admitted: z.literal(false)', 'admitted: z.boolean()') } });
  assert.equal(named(unlocked, 'native-admission-boundary-gates').passed, false);
  assert.match(named(unlocked, 'native-admission-boundary-gates').detail, /review-schema-locked/);
  const lines = (await real('PROJECT_PLAN.md')).split('\n');
  const currentIndex = lines.findIndex(line => /^\*\*2026-\d{2}-\d{2} 当前：/.test(line));
  lines[currentIndex] = lines[currentIndex].replace(/admitted=false/g, 'admitted=true');
  const claimed = await audit({ files: { 'PROJECT_PLAN.md': lines.join('\n') } });
  assert.equal(named(claimed, 'native-admission-boundary-gates').passed, false);
  assert.match(named(claimed, 'native-admission-boundary-gates').detail, /plan-boundary/);
  const clean = await audit();
  assert.equal(named(clean, 'startup-absent-target-gates').passed, true);
  assert.equal(named(clean, 'native-admission-boundary-gates').passed, true);
});

test('the absent-target evidence gate can be driven to a failure by each of its contracts', async () => {
  const file = 'scripts/native-startup-absent-target-evidence-check.cjs';
  const script = await real(file);
  const gate = r => named(r, 'startup-absent-target-evidence-gates');
  const noReadOnly = await audit({ files: { [file]:
    script.split('readOnly: true').join('readOnly: false') } });
  assert.equal(gate(noReadOnly).passed, false);
  assert.match(gate(noReadOnly).detail, /plan-only-default/);
  const writes = await audit({ files: { [file]: script + '\n// fs.writeFile marker\n' } });
  assert.equal(gate(writes).passed, false);
  assert.match(gate(writes).detail, /no-writes/);
  const noCross = await audit({ files: { [file]:
    script.split('decision-inside-window').join('decision-ignored') } });
  assert.equal(gate(noCross).passed, false);
  assert.match(gate(noCross).detail, /private-evidence-cross-check/);
  const fixedQuota = await audit({ files: { [file]:
    script.replace('claimQuota.stopCalls === quota.stops.length', 'claimQuota.stopCalls === 0') } });
  assert.equal(gate(fixedQuota).passed, false);
  assert.match(gate(fixedQuota).detail, /zero-stop-recomputed/);
  const noBoundary = await audit({ files: { [file]:
    script.replace('admissionMustBeFalse: true', 'admissionMustBeFalse: false') } });
  assert.equal(gate(noBoundary).passed, false);
  assert.match(gate(noBoundary).detail, /no-admission-claim/);
  const testFile = 'test/native-startup-absent-target-evidence-check.test.cjs';
  const noRegression = await audit({ files: { [testFile]:
    (await real(testFile)).split('INJECTED_ARGV_REFUSED').join('ALLOW_ANY_ARGV') } });
  assert.equal(gate(noRegression).passed, false);
  assert.match(gate(noRegression).detail, /injected-regressions/);
  assert.equal(gate(await audit()).passed, true);
});

test('the native evidence inventory gate can be driven to a failure by each of its contracts', async () => {
  const file = 'scripts/native-evidence-inventory-check.cjs';
  const script = await real(file);
  const gate = r => named(r, 'native-evidence-inventory-gates');
  const noReadOnly = await audit({ files: { [file]:
    script.split('readOnly: true').join('readOnly: false') } });
  assert.equal(gate(noReadOnly).passed, false);
  assert.match(gate(noReadOnly).detail, /plan-only-default/);
  const writes = await audit({ files: { [file]: script + '\n// fs.writeFile marker\n' } });
  assert.equal(gate(writes).passed, false);
  assert.match(gate(writes).detail, /no-writes/);
  const noRecompute = await audit({ files: { [file]:
    script.split('function recomputeLedger').join('function ledgerFromNowhere') } });
  assert.equal(gate(noRecompute).passed, false);
  assert.match(gate(noRecompute).detail, /quota-recomputed/);
  const noReviewers = await audit({ files: { [file]:
    script.split('native-product-triple-evidence-check.cjs').join('missing-triple-reviewer.cjs') } });
  assert.equal(gate(noReviewers).passed, false);
  assert.match(gate(noReviewers).detail, /reviewers-reused/);
  const noBoundary = await audit({ files: { [file]:
    script.replace('admissionMustBeFalse: true', 'admissionMustBeFalse: false') } });
  assert.equal(gate(noBoundary).passed, false);
  assert.match(gate(noBoundary).detail, /no-admission-or-promotion/);
  const noGaps = await audit({ files: { [file]:
    script.split('admitted-true-real-run').join('gap-removed') } });
  assert.equal(gate(noGaps).passed, false);
  assert.match(gate(noGaps).detail, /gaps-explicit/);
  const testFile = 'test/native-evidence-inventory-check.test.cjs';
  const noRegression = await audit({ files: { [testFile]:
    (await real(testFile)).split('INJECTED_ARGV_REFUSED').join('ALLOW_ANY_ARGV') } });
  assert.equal(gate(noRegression).passed, false);
  assert.match(gate(noRegression).detail, /injected-regressions/);
  assert.equal(gate(await audit()).passed, true);
});

test('the reviewer-closure gate can be driven to a failure by each of its contracts', async () => {
  const inv = 'scripts/native-evidence-inventory-check.cjs';
  const win = 'scripts/native-startup-window-evidence-check.cjs';
  const adp = 'scripts/native-startup-adapter-evidence-check.cjs';
  const gate = r => named(r, 'native-reviewer-closure-gates');
  const noWiring = await audit({ files: { [inv]: (await real(inv))
    .split("'native-startup-window-real-check': windowReviewer.verify")
    .join("'native-startup-window-real-check': absent.verify") } });
  assert.equal(gate(noWiring).passed, false);
  assert.match(gate(noWiring).detail, /all-runners-reviewed/);
  const noWindow = await audit({ files: { [win]: (await real(win))
    .split('upper-bound-probed').join('bound-ignored') } });
  assert.equal(gate(noWindow).passed, false);
  assert.match(gate(noWindow).detail, /window-reviewer-contract/);
  const noAdapter = await audit({ files: { [adp]: (await real(adp))
    .split('all-stages-verified').join('stages-ignored') } });
  assert.equal(gate(noAdapter).passed, false);
  assert.match(gate(noAdapter).detail, /adapter-reviewer-contract/);
  const noBoundary = await audit({ files: { [win]: (await real(win))
    .replace('admissionMustBeFalse: true', 'admissionMustBeFalse: false') } });
  assert.equal(gate(noBoundary).passed, false);
  assert.match(gate(noBoundary).detail, /no-admission-claim/);
  const winTest = 'test/native-startup-window-evidence-check.test.cjs';
  const noRegression = await audit({ files: { [winTest]: (await real(winTest))
    .split('INJECTED_ARGV_REFUSED').join('ALLOW_ANY_ARGV') } });
  assert.equal(gate(noRegression).passed, false);
  assert.match(gate(noRegression).detail, /injected-regressions/);
  assert.equal(gate(await audit()).passed, true);
});

test('the test-fluctuation inventory gate can be driven to a failure by each of its contracts', async () => {
  const inv = 'scripts/test-fluctuation-inventory-check.cjs';
  const regressions = 'test/test-fluctuation-inventory-check.test.cjs';
  const gate = r => named(r, 'test-fluctuation-inventory-gates');
  const noReadOnly = await audit({ files: { [inv]: (await real(inv))
    .split('readOnly: true').join('readOnly: false') } });
  assert.equal(gate(noReadOnly).passed, false);
  assert.match(gate(noReadOnly).detail, /read-only-contract/);
  const claimsPass = await audit({ files: { [inv]: (await real(inv))
    .split('testsPassed: false').join('testsPassed: true') } });
  assert.equal(gate(claimsPass).passed, false);
  assert.match(gate(claimsPass).detail, /never-claims-a-pass/);
  const noTotals = await audit({ files: { [inv]: (await real(inv))
    .split('totals.fail !== failures.length').join('false') } });
  assert.equal(gate(noTotals).passed, false);
  assert.match(gate(noTotals).detail, /totals-cross-checked/);
  const claimsAdmission = await audit({ files: { [inv]: (await real(inv))
    .split('c1c4EvidenceClaimed: false').join('c1c4EvidenceClaimed: true') } });
  assert.equal(gate(claimsAdmission).passed, false);
  assert.match(gate(claimsAdmission).detail, /admission-boundary/);
  const noRegression = await audit({ files: { [regressions]: (await real(regressions))
    .split('an unexplained failure forces needs-evidence').join('all failures are fine') } });
  assert.equal(gate(noRegression).passed, false);
  assert.match(gate(noRegression).detail, /injected-regressions/);
  assert.equal(gate(await audit()).passed, true);
});

test('the source-change baseline gate can be driven to a failure by each of its contracts', async () => {
  const inv = 'scripts/source-change-baseline-check.cjs';
  const regressions = 'test/source-change-baseline-check.test.cjs';
  const gate = r => named(r, 'source-change-baseline-gates');
  const noReadOnly = await audit({ files: { [inv]: (await real(inv))
    .split("'git', ['status', '--porcelain']").join("'git', ['status']") } });
  assert.equal(gate(noReadOnly).passed, false);
  assert.match(gate(noReadOnly).detail, /read-only-contract/);
  const changesVerdict = await audit({ files: { [inv]: (await real(inv))
    .split('doesNotChangeAuditVerdict: true').join('doesNotChangeAuditVerdict: false') } });
  assert.equal(gate(changesVerdict).passed, false);
  assert.match(gate(changesVerdict).detail, /never-claims-a-pass/);
  const hidesNewChange = await audit({ files: { [inv]: (await real(inv))
    .split('BASELINE.find(item => item.file === file)').join('null') } });
  assert.equal(gate(hidesNewChange).passed, false);
  assert.match(gate(hidesNewChange).detail, /unregistered-changes-explicit/);
  const noCrossCheck = await audit({ files: { [inv]: (await real(inv))
    .split('RULING_MARKS.every(mark => planText.includes(mark))').join('true') } });
  assert.equal(gate(noCrossCheck).passed, false);
  assert.match(gate(noCrossCheck).detail, /basis-cross-checked/);
  const claimsAdmission = await audit({ files: { [inv]: (await real(inv))
    .split('c1c4EvidenceClaimed: false').join('c1c4EvidenceClaimed: true') } });
  assert.equal(gate(claimsAdmission).passed, false);
  assert.match(gate(claimsAdmission).detail, /admission-boundary/);
  const noRegression = await audit({ files: { [regressions]: (await real(regressions))
    .split('a new unregistered production source change is never hidden')
    .join('all source changes are acceptable') } });
  assert.equal(gate(noRegression).passed, false);
  assert.match(gate(noRegression).detail, /injected-regressions/);
  assert.equal(gate(await audit()).passed, true);
});

test('the entry-wiring readiness gate can be driven to a failure by each of its contracts', async () => {
  const inv = 'scripts/entry-wiring-readiness-check.cjs';
  const regressions = 'test/entry-wiring-readiness-check.test.cjs';
  const gate = r => named(r, 'entry-wiring-readiness-gates');
  const noReadOnly = await audit({ files: { [inv]: (await real(inv))
    .split("'git', ['status', '--porcelain']").join("'git', ['status']") } });
  assert.equal(gate(noReadOnly).passed, false);
  assert.match(gate(noReadOnly).detail, /read-only-contract/);
  const grantsAuthorization = await audit({ files: { [inv]: (await real(inv))
    .split('requiresExplicitUserAuthorization: true').join('requiresExplicitUserAuthorization: false') } });
  assert.equal(gate(grantsAuthorization).passed, false);
  assert.match(gate(grantsAuthorization).detail, /never-grants-authorization/);
  const ungrounded = await audit({ files: { [inv]: (await real(inv))
    .split('commandBackend || new Jobs(').join('new Jobs(') } });
  assert.equal(gate(ungrounded).passed, false);
  assert.match(gate(ungrounded).detail, /gates-grounded-in-sources/);
  const noDecision = await audit({ files: { [inv]: (await real(inv))
    .split("id: 'D5'").join("id: 'D0'") } });
  assert.equal(gate(noDecision).passed, false);
  assert.match(gate(noDecision).detail, /decision-points-explicit/);
  const noRegression = await audit({ files: { [regressions]: (await real(regressions))
    .split('even every technical gate cleared cannot grant a release or backend switch')
    .join('technical readiness is sufficient') } });
  assert.equal(gate(noRegression).passed, false);
  assert.match(gate(noRegression).detail, /injected-regressions/);
  assert.equal(gate(await audit()).passed, true);
});

test('the D1 authorization scope gate can be driven to a failure by each of its contracts', async () => {
  const gate = r => named(r, 'd1-authorization-scope-gates');
  const planText = await real('PROJECT_PLAN.md');
  const noDecision = await audit({ files: { 'PROJECT_PLAN.md':
    planText.split('D1 已由用户于 2026-11-19 点名授权').join('D1 未授权') } });
  assert.equal(gate(noDecision).passed, false);
  assert.match(gate(noDecision).detail, /d1-decision-recorded/);
  const terminal = await real('src/worker-terminal.cjs');
  const admittedTrue = await audit({ files: { 'src/worker-terminal.cjs':
    terminal.split('admitted: false, deploymentReady: false').join('admitted: true, deploymentReady: true') } });
  assert.equal(gate(admittedTrue).passed, false);
  assert.match(gate(admittedTrue).detail, /product-semantics-unchanged/);
  const inventory = await real('scripts/native-evidence-inventory-check.cjs');
  const claimed = await audit({ files: { 'scripts/native-evidence-inventory-check.cjs':
    inventory.split('c1c4EvidenceClaimed: false').join('c1c4EvidenceClaimed: true') } });
  assert.equal(gate(claimed).passed, false);
  assert.match(gate(claimed).detail, /evidence-not-claimed/);
  const widened = await audit({ files: { 'PROJECT_PLAN.md':
    planText.split('51 秒绝对窗口未放宽').join('51 秒窗口已放宽') } });
  assert.equal(gate(widened).passed, false);
  assert.match(gate(widened).detail, /isolation-boundary-held/);
  const own = await real('test/p2-consistency-audit.test.cjs');
  const noRegression = await audit({ files: { 'test/p2-consistency-audit.test.cjs':
    own.split('the D1 authorization scope gate can be driven to a failure')
      .join('the D1 gate is always green') } });
  assert.equal(gate(noRegression).passed, false);
  assert.match(gate(noRegression).detail, /injected-regressions/);
  assert.equal(gate(await audit()).passed, true);
});

test('the entry Worker opt-in gate can be driven to a failure by each of its contracts', async () => {
  const gate = r => named(r, 'entry-worker-optin-gates');
  const optin = await real('src/worker-backend-optin.cjs');
  const wrongAck = await audit({ files: { 'src/worker-backend-optin.cjs':
    optin.split('I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN').join('I_UNDERSTAND') } });
  assert.equal(gate(wrongAck).passed, false);
  assert.match(gate(wrongAck).detail, /opt-in-requires-exact-ack/);
  const silent = await audit({ files: { 'src/worker-backend-optin.cjs':
    optin.split('WORKER_BACKEND_ATTACH_FAILED').join('FALLBACK_TO_JOBS') } });
  assert.equal(gate(silent).passed, false);
  assert.match(gate(silent).detail, /fail-closed-no-silent-fallback/);
  const bridge = await real('src/bridge.cjs');
  const publicAllowed = await audit({ files: { 'src/bridge.cjs':
    bridge.split('WORKER_BACKEND_PUBLIC_REFUSED').join('PUBLIC_ALLOWED') } });
  assert.equal(gate(publicAllowed).passed, false);
  assert.match(gate(publicAllowed).detail, /public-modes-mutually-exclusive/);
  const server = await real('src/server.cjs');
  const defaultSwitched = await audit({ files: { 'src/server.cjs':
    server.split('commandBackend = null').join('commandBackend = attach()') } });
  assert.equal(gate(defaultSwitched).passed, false);
  assert.match(gate(defaultSwitched).detail, /default-path-unchanged/);
  const terminal = await real('src/worker-terminal.cjs');
  const admitted = await audit({ files: { 'src/worker-terminal.cjs':
    terminal.split('admitted: false, deploymentReady: false').join('admitted: true, deploymentReady: true') } });
  assert.equal(gate(admitted).passed, false);
  assert.match(gate(admitted).detail, /admission-semantics-unchanged/);
  const own = await real('test/worker-backend-optin.test.cjs');
  const noIntegration = await audit({ files: { 'test/worker-backend-optin.test.cjs':
    own.split('start() with a real opt-in backend serves MCP through the Worker, not ordinary Jobs')
      .join('the opt-in is only checked statically') } });
  assert.equal(gate(noIntegration).passed, false);
  assert.match(gate(noIntegration).detail, /injected-regressions/);
  assert.equal(gate(await audit()).passed, true);
});

test('the public repository preconditions gate can be driven to a failure by each of its contracts', async () => {
  const gate = r => named(r, 'public-repository-preconditions');
  const pkg = await real('package.json');
  const dev = await audit({ files: { 'package.json':
    pkg.replace('"version": "0.5.2"', '"version": "0.5.2-dev"') } });
  assert.equal(gate(dev).passed, false);
  assert.match(gate(dev).detail, /version-formalized/);
  const publicRepo = await audit({ files: { 'package.json':
    pkg.replace('"private": true', '"private": false') } });
  assert.equal(gate(publicRepo).passed, false);
  assert.match(gate(publicRepo).detail, /repository-stays-private/);
  const checklist = await real('docs/RELEASE_CHECKLIST.md');
  const noPreconditions = await audit({ files: { 'docs/RELEASE_CHECKLIST.md':
    checklist.split('公开仓库前置条件').join('旧条目') } });
  assert.equal(gate(noPreconditions).passed, false);
  assert.match(gate(noPreconditions).detail, /preconditions-recorded/);
  const noExclusion = await audit({ files: { 'docs/RELEASE_CHECKLIST.md':
    checklist.split('历史取证评审材料不纳入发布范围').join('评审材料全部纳入') } });
  assert.equal(gate(noExclusion).passed, false);
  assert.match(gate(noExclusion).detail, /review-material-excluded/);
  const wiring = await real('scripts/entry-wiring-readiness-check.cjs');
  const noGate = await audit({ files: { 'scripts/entry-wiring-readiness-check.cjs':
    wiring.split('R6-public-repository-preconditions').join('R6-removed') } });
  assert.equal(gate(noGate).passed, false);
  assert.match(gate(noGate).detail, /public-gate-permanently-blocking/);
  const own = await real('test/p2-consistency-audit.test.cjs');
  const noRegression = await audit({ files: { 'test/p2-consistency-audit.test.cjs':
    own.split('the public repository preconditions gate can be driven to a failure')
      .join('the public gate is always green') } });
  assert.equal(gate(noRegression).passed, false);
  assert.match(gate(noRegression).detail, /injected-regressions/);
  assert.equal(gate(await audit()).passed, true);
});

test('the CLI is read-only and refuses every option except --audit', async () => {
  // A valid read-only audit may deliberately report blocked (exit 1) in a
  // dirty checkout. Verify CLI/report agreement without weakening any gate.
  let stdout, exitCode = 0;
  try { ({ stdout } = await execute(process.execPath, [CLI, '--audit'])); }
  catch (error) { assert.equal(error.code, 1); stdout = error.stdout; exitCode = 1; }
  const report = JSON.parse(stdout);
  assert.equal(report.evidence, 'p2-phase-close-consistency-audit');
  assert.equal(typeof report.ready, 'boolean');
  assert.equal(report.ready, report.checks.every(check => check.passed));
  assert.equal(exitCode, report.ready ? 0 : 1);
  assert.equal(report.reviewOnly, true);
  assert.equal(report.executionAuthorized, false);
  assert.equal(report.deploymentReady, false);
  for (const args of [['--run'], ['--fix'], ['--audit', '--run']]) {
    await assert.rejects(execute(process.execPath, [CLI, ...args]), error => {
      assert.match(error.stderr, /P2_AUDIT_OPTIONS_REFUSED/);
      return true;
    });
  }
});
