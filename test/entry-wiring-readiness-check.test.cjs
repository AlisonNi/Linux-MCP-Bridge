'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const check = require('../scripts/entry-wiring-readiness-check.cjs');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts/entry-wiring-readiness-check.cjs');
// The user lifted the standing ruling on 2026-11-19 and allowed the seven src/
// edits to be committed, so the real working tree is clean and R1/R2 clear.
const REAL_PORCELAIN = '';
const DIRTY_PORCELAIN = [' M src/server.cjs', '?? src/brand-new.cjs',
  ' M docs/COMMANDS.md'].join('\n');
const real = relative => fs.readFile(path.join(ROOT, relative), 'utf8');

async function verifyWith({ porcelain = REAL_PORCELAIN, overrides = {}, missing = null } = {}) {
  const docs = {};
  for (const file of check.FILES) docs[file] = overrides[file] === undefined ? await real(file) : overrides[file];
  return check.verify({
    gitStatus: async () => porcelain,
    readText: async relative => {
      if (relative === missing) throw new Error('ENOENT');
      return docs[relative] === undefined ? null : docs[relative];
    }
  });
}
const state = (result, id) => result.gates.find(g => g.id === id).state;

test('the plan is read-only, lists both chains and never grants any authorization', () => {
  const result = check.plan();
  assert.equal(result.evidence, 'entry-wiring-readiness-check');
  assert.equal(result.status, 'plan');
  assert.equal(result.readOnly, true);
  assert.equal(result.reviewOnly, true);
  assert.equal(result.requiresExplicitUserAuthorization, true);
  // --plan reads nothing, so it cannot claim the wiring exists.
  assert.equal(result.productionEntryWired, undefined);
  assert.equal(result.productionEntrySelected, false);
  assert.equal(result.releaseAuthorized, false);
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.implementationAuthorized, false);
  assert.equal(result.deploymentReady, false);
  assert.equal(result.admitted, false);
  assert.equal(result.backendSwitched, false);
  assert.equal(result.wiringGates.length, 6);
  assert.equal(result.releaseGates.length, 6);
  assert.equal(result.decisionPoints.length, 6);
  assert.equal(result.decisionPoints.every(d => d.requiresUserDecision), true);
  assert.equal(result.forbidden.includes('--run'), true);
  assert.equal(result.sideEffects.fileWrites, 0);
  assert.equal(result.sideEffects.gitMutations, 0);
  assert.deepEqual(result.sideEffects.externalCommands, ['git status --porcelain']);
});

test('the source has no writes, no Git mutations and a permanently blocking authorization gate', async () => {
  const source = await fs.readFile(SCRIPT, 'utf8');
  assert.doesNotMatch(source, /fs\.(?:write|mkdir|appendFile|unlink|rename|chmod|rm)\w*\b/);
  assert.doesNotMatch(source, /'git',\s*\[\s*'(?:commit|add|push|reset|checkout|restore|clean|stash)'/);
  assert.match(source, /'git', \['status', '--porcelain'\]/);
  assert.match(source, /blockingWhen: \(\) => true/);
  assert.match(source, /releaseAuthorized: false/);
  assert.match(source, /executionAuthorized: false/);
  assert.doesNotMatch(source, /args\[0\] === '--run'/);
  assert.doesNotMatch(source, /args\[0\] === '--fix'/);
});

test('parseSourceChanges extracts src paths from modified, untracked and renamed entries', () => {
  assert.deepEqual(check.parseSrcChanges([' M src/a.cjs', '?? src/b.cjs',
    'R  src/old.cjs -> src/c.cjs', ' M docs/RELEASE_CHECKLIST.md'].join('\n')),
  ['src/a.cjs', 'src/b.cjs', 'src/c.cjs']);
  assert.deepEqual(check.parseSrcChanges(''), []);
});

test('the committed tree is wired but not selected, and stays blocked on five acceptance/release gates', async () => {
  const result = await verifyWith();
  assert.equal(result.status, 'blocked');
  assert.equal(result.gateCount, 12);
  assert.equal(result.blockingCount, 5);
  assert.equal(result.technicalBlockingCount, 3);
  assert.equal(state(result, 'R1-worktree-clean'), 'cleared');
  assert.equal(state(result, 'R2-audit-red'), 'cleared');
  assert.equal(state(result, 'R3-release-result-current'), 'cleared');
  assert.equal(state(result, 'R4-p2-release-gates-recorded'), 'cleared');
  assert.equal(state(result, 'W6-optin-safety-invariants'), 'cleared');
  assert.equal(state(result, 'R5-git-push-authorization'), 'blocking');
  assert.equal(state(result, 'R6-public-repository-preconditions'), 'blocking');
  assert.equal(result.sourceChangeCount, 0);
  // Wired is derived from the real sources; selected stays false: default is Jobs.
  assert.equal(result.productionEntryWired, true);
  assert.equal(result.productionEntrySelected, false);
  assert.equal(state(result, 'W3-default-jobs-backend'), 'cleared');
  assert.equal(result.releaseAuthorized, false);
  assert.equal(result.requiresExplicitUserAuthorization, true);
  assert.equal(result.decisionPoints.length, 6);
  assert.equal(result.decisionPoints.find(d => d.id === 'D1').granted, true);
  assert.equal(result.decisionPoints.find(d => d.id === 'D1').reusableAuthorization, false);
  assert.equal(result.gaps.length, 7);
  assert.equal(result.sideEffects.gitMutations, 0);
});

test('productionEntryWired is derived from the sources and collapses when the opt-in is removed', async () => {
  const optin = await real('src/worker-backend-optin.cjs');
  const bridge = await real('src/bridge.cjs');
  const noResolver = await verifyWith({ overrides: { 'src/worker-backend-optin.cjs':
    optin.split('async function resolveWorkerBackend').join('async function removedResolver') } });
  assert.equal(noResolver.productionEntryWired, false);
  assert.equal(state(noResolver, 'W6-optin-safety-invariants'), 'blocking');
  const noBridge = await verifyWith({ overrides: { 'src/bridge.cjs':
    bridge.split('resolveWorkerBackend').join('removedResolver') } });
  assert.equal(noBridge.productionEntryWired, false);
  assert.equal(state(noBridge, 'W4-native-factory-unwired'), 'blocking');
  // Removing the wiring never flips the default-selection or authorization flags.
  for (const result of [noResolver, noBridge]) {
    assert.equal(result.productionEntrySelected, false);
    assert.equal(result.releaseAuthorized, false);
    assert.equal(result.deploymentReady, false);
  }
});

test('each opt-in safety invariant can drive W6 to a failure on its own', async () => {
  const optin = await real('src/worker-backend-optin.cjs');
  const bridge = await real('src/bridge.cjs');
  const server = await real('src/server.cjs');
  const lb = await real('scripts/lb');
  const cases = [
    ['src/worker-backend-optin.cjs', optin.split('I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN').join('WRONG_ACK')],
    ['src/worker-backend-optin.cjs', optin.split('WORKER_BACKEND_ATTACH_FAILED').join('SILENT_FALLBACK')],
    ['src/worker-backend-optin.cjs', optin.split('attachPrototypeBackend').join('someOtherAttach')],
    ['src/bridge.cjs', bridge.split('WORKER_BACKEND_PUBLIC_REFUSED').join('ALLOWED')],
    ['src/server.cjs', server.split('WORKER_BACKEND_PUBLIC_GUARD_REFUSED').join('ALLOWED')],
    ['scripts/lb', lb.split('LOCALBRIDGE_WORKER_BACKEND_ACK').join('LOCALBRIDGE_REMOVED')]
  ];
  for (const [file, text] of cases) {
    const result = await verifyWith({ overrides: { [file]: text } });
    assert.equal(state(result, 'W6-optin-safety-invariants'), 'blocking', file);
    assert.equal(result.productionEntrySelected, false);
  }
});

test('wiring gates react to real source facts rather than a hard-coded verdict', async () => {
  const rollout = await real('scripts/rollout-design-review.cjs');
  const server = await real('src/server.cjs');
  const bridge = await real('src/bridge.cjs');
  const terminal = await real('src/worker-terminal.cjs');
  const review = await real('src/worker-terminal-review.cjs');
  const product = await real('src/worker-native-product.cjs');
  const parent = await verifyWith({ overrides: { 'scripts/rollout-design-review.cjs':
    rollout.split("id: 'M-P2-NATIVE-01'").join("id: 'M-P2-NATIVE-01-DONE'") } });
  assert.equal(state(parent, 'W1-native-parent-milestone'), 'cleared');
  const admission = await verifyWith({ overrides: {
    'src/worker-terminal.cjs': terminal.split('admitted: false, deploymentReady: false').join('admitted: true'),
    'src/worker-terminal-review.cjs': review.split('admitted: z.literal(false)').join('admitted: z.boolean()')
  } });
  assert.equal(state(admission, 'W2-admission-locked-false'), 'cleared');
  const backend = await verifyWith({ overrides: {
    'src/server.cjs': server.split('commandBackend || new Jobs(').join('new Jobs(')
  } });
  assert.equal(state(backend, 'W3-default-jobs-backend'), 'blocking');
  const missingWiring = await verifyWith({ overrides: {
    'src/bridge.cjs': bridge.split('resolveWorkerBackend').join('removedResolver')
  } });
  assert.equal(state(missingWiring, 'W4-native-factory-unwired'), 'blocking');
  assert.equal(state(await verifyWith(), 'W4-native-factory-unwired'), 'cleared');
  const decision = await verifyWith({ overrides: { 'scripts/rollout-design-review.cjs':
    rollout.split('backendSwitched: false').join('backendSwitched: true') } });
  assert.equal(state(decision, 'W5-rollout-decision-record'), 'cleared');
  assert.equal(state(decision, 'W1-native-parent-milestone'), 'blocking');
});

test('release gates react to the working tree and the release checklist', async () => {
  const checklist = await real('docs/RELEASE_CHECKLIST.md');
  const clean = await verifyWith({ porcelain: '' });
  assert.equal(state(clean, 'R1-worktree-clean'), 'cleared');
  assert.equal(state(clean, 'R2-audit-red'), 'cleared');
  assert.equal(clean.sourceChangeCount, 0);
  const dirty = await verifyWith({ porcelain: DIRTY_PORCELAIN });
  assert.equal(state(dirty, 'R1-worktree-clean'), 'blocking');
  assert.equal(state(dirty, 'R2-audit-red'), 'blocking');
  assert.equal(dirty.sourceChangeCount, 2);
  assert.equal(state(dirty, 'R6-public-repository-preconditions'), 'blocking');
  const current = await verifyWith({ overrides: { 'docs/RELEASE_CHECKLIST.md':
    checklist.split('LocalBridge release check 20261008-155744').join('LocalBridge release check CURRENT') } });
  assert.equal(state(current, 'R3-release-result-current'), 'cleared');
  const noGates = await verifyWith({ overrides: { 'docs/RELEASE_CHECKLIST.md':
    checklist.split('P2 阶段接线与发布门槛').join('旧清单') } });
  assert.equal(state(noGates, 'R4-p2-release-gates-recorded'), 'blocking');
  assert.equal(state(clean, 'R5-git-push-authorization'), 'blocking');
});

test('even every technical gate cleared cannot grant a release or backend switch', async () => {
  const rollout = await real('scripts/rollout-design-review.cjs');
  const server = await real('src/server.cjs');
  const terminal = await real('src/worker-terminal.cjs');
  const review = await real('src/worker-terminal-review.cjs');
  const product = await real('src/worker-native-product.cjs');
  const checklist = await real('docs/RELEASE_CHECKLIST.md');
  const result = await verifyWith({ porcelain: '', overrides: {
    'scripts/rollout-design-review.cjs': rollout.split("id: 'M-P2-NATIVE-01'")
      .join("id: 'M-P2-NATIVE-01-DONE'").split('backendSwitched: false').join('backendSwitched: true'),
    'src/worker-terminal.cjs': terminal.split('admitted: false, deploymentReady: false').join('admitted: true'),
    'src/worker-terminal-review.cjs': review.split('admitted: z.literal(false)').join('admitted: z.boolean()'),
    'src/worker-native-product.cjs': product.split('deploymentReady: false, experimental: true')
      .join('deploymentReady: true, experimental: false'),
    'docs/RELEASE_CHECKLIST.md': checklist.split('LocalBridge release check 20261008-155744')
      .join('LocalBridge release check CURRENT')
  } });
  assert.equal(result.status, 'technically-ready');
  assert.equal(result.technicalBlockingCount, 0);
  assert.equal(result.blockingCount, 2);
  assert.deepEqual(result.blockingGates, ['R5-git-push-authorization',
    'R6-public-repository-preconditions']);
  assert.equal(result.releaseAuthorized, false);
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.implementationAuthorized, false);
  // Even with every technical gate cleared, the default is still not selected.
  assert.equal(result.productionEntrySelected, false);
  assert.equal(result.backendSwitched, false);
  assert.equal(result.deploymentReady, false);
  assert.equal(result.admitted, false);
  assert.equal(result.requiresExplicitUserAuthorization, true);
  assert.equal(result.decisionPoints.length, 6);
});

test('unavailable git status or gate sources are refused, not guessed', async () => {
  const noGit = await check.verify({ gitStatus: async () => { throw new Error('ENOENT'); } });
  assert.equal(noGit.reason, 'GIT_STATUS_UNAVAILABLE');
  const invalid = await check.verify({ gitStatus: async () => null });
  assert.equal(invalid.reason, 'GIT_STATUS_INVALID');
  const missingDoc = await verifyWith({ missing: 'src/worker-terminal.cjs' });
  assert.equal(missingDoc.reason, 'GATE_SOURCES_UNAVAILABLE');
  for (const result of [noGit, invalid, missingDoc]) {
    assert.equal(result.status, 'refused');
    assert.equal(result.releaseAuthorized, false);
    assert.equal(result.requiresExplicitUserAuthorization, true);
  }
});

test('the CLI exposes only --plan and --check', async () => {
  assert.equal((await check.main([])).status, 'plan');
  assert.equal((await check.main(['--plan'])).status, 'plan');
  assert.equal((await check.main(['--run'])).reason, 'GATE_OPTIONS_REFUSED');
  assert.equal((await check.main(['--fix'])).reason, 'GATE_OPTIONS_REFUSED');
  assert.equal((await check.main(['--check', 'extra'])).reason, 'GATE_OPTIONS_REFUSED');
  const report = await check.main(['--check']);
  assert.equal(report.readOnly, true);
  assert.equal(report.releaseAuthorized, false);
  assert.equal(report.requiresExplicitUserAuthorization, true);
});

test('gates, decision points and the boundary are frozen and repeated in every report', async () => {
  assert.equal(Object.isFrozen(check.GATES), true);
  assert.equal(Object.isFrozen(check.DECISION_POINTS), true);
  assert.equal(Object.isFrozen(check.BOUNDARY), true);
  for (const gate of check.GATES) assert.equal(Object.isFrozen(gate), true);
  const result = await verifyWith();
  assert.match(result.gaps.join(' '), /technically-ready gate never grants/);
  assert.match(result.gaps.join(' '), /ordinary Jobs/);
  assert.equal(result.decisionPoints.every(d => d.requiresUserDecision === true), true);
  assert.equal(result.decisionPoints.map(d => d.id).join(','), 'D1,D2,D3,D4,D5,D6');
  assert.equal(result.sideEffects.fileWrites, 0);
  assert.equal(result.sideEffects.unitActions, 0);
});
