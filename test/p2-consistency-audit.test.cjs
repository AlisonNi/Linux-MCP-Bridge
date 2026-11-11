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
  assert.equal(result.checks.length, 12);
  assert.deepEqual(result.sideEffects, { fileWrites: 0, serviceActions: 0, configWrites: 0,
    gitMutations: 0, externalCommands: ['git status --porcelain'] });
  assert.equal(named(result, 'check-list-complete').passed, true);
  assert.equal(named(result, 'doc-links-resolve').passed, true);
  assert.deepEqual(result.findings.brokenLinks, []);
  assert.equal(USER_DOCS.length, 12);
  assert.equal(REVIEW_SCRIPTS.length, 7);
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
  const result = await audit({ files: { 'PROJECT_PLAN.md': plan.replace('deploymentReady=false', 'deploymentReady 未说明', 1) } });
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

test('the CLI is read-only and refuses every option except --audit', async () => {
  const { stdout } = await execute(process.execPath, [CLI, '--audit']);
  assert.equal(JSON.parse(stdout).evidence, 'p2-phase-close-consistency-audit');
  for (const args of [['--run'], ['--fix'], ['--audit', '--run']]) {
    await assert.rejects(execute(process.execPath, [CLI, ...args]), error => {
      assert.match(error.stderr, /P2_AUDIT_OPTIONS_REFUSED/);
      return true;
    });
  }
});
