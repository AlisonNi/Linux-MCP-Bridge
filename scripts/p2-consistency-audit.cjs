'use strict';
// P2 phase-close consistency audit. READ ONLY by design: no file writes, no
// unit/service actions, no config changes, no Git mutations. The only external
// command is `git status --porcelain` (read-only) and it is injectable.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const ROOT = path.resolve(__dirname, '..');
const CJS_DIRS = ['src', 'scripts', 'test/fixtures'];
const USER_DOCS = Object.freeze(['README.md', 'BEGINNER_GUIDE.md', 'CONTEXT.md', 'ARCHITECTURE.md',
  'docs/COMMANDS.md', 'docs/BRIDGE_SERVICE.md', 'docs/RELEASE_CHECKLIST.md',
  'docs/CHATGPT_ARENA_MCP.md', 'docs/ARENA_QUICKSTART.md', 'docs/BOARD_LOOPBACK.md',
  'docs/MCP_CAPABILITIES.md', 'docs/C3B_DECISION_REVIEW_PROMPT.md']);
const REVIEW_SCRIPTS = Object.freeze([
  { file: 'scripts/c3b-window-plan.cjs', modes: ['--plan', '--assess', '--check', '--verify'] },
  { file: 'scripts/real-unit-check.cjs', modes: ['--plan', '--run'] },
  { file: 'scripts/real-unit-pair-check.cjs', modes: ['--plan', '--run'] },
  { file: 'scripts/real-unit-matrix-check.cjs', modes: ['--plan', '--run'] },
  { file: 'scripts/real-unit-triple-check.cjs', modes: ['--plan', '--run'] },
  { file: 'scripts/native-startup-adapter-real-unit-check.cjs', modes: ['--plan', '--run'] },
  { file: 'scripts/native-startup-window-real-check.cjs', modes: ['--plan', '--run'] },
  { file: 'scripts/native-startup-absent-target-real-check.cjs', modes: ['--plan', '--run'] },
  { file: 'scripts/native-startup-absent-target-evidence-check.cjs', modes: ['--plan', '--verify'] },
  { file: 'scripts/native-product-triple-real-check.cjs', modes: ['--plan', '--run'] },
  { file: 'scripts/native-product-triple-evidence-check.cjs', modes: ['--plan', '--verify'] },
  { file: 'scripts/native-evidence-inventory-check.cjs', modes: ['--plan', '--inventory'] },
  { file: 'scripts/native-startup-window-evidence-check.cjs', modes: ['--plan', '--verify'] },
  { file: 'scripts/native-startup-adapter-evidence-check.cjs', modes: ['--plan', '--verify'] },
  { file: 'scripts/test-fluctuation-inventory-check.cjs', modes: ['--plan', '--inventory'] },
  { file: 'scripts/source-change-baseline-check.cjs', modes: ['--plan', '--baseline'] },
  { file: 'scripts/entry-wiring-readiness-check.cjs', modes: ['--plan', '--check'] },
  { file: 'scripts/worker-deployment-check.cjs', modes: ['--check'] },
  { file: 'scripts/rollout-design-review.cjs', modes: ['--plan', '--decision', '--check'] },
  { file: 'scripts/baseline-evidence-capture.cjs', modes: ['--plan', '--capture'] }
]);
const OVERCLAIMS = Object.freeze(['完整 C3-B 已通过', 'worker 已上线', '默认采用 worker',
  'deploymentReady=true', '正式后端已切换', 'ROLLOUT 已完成', '已上线日常入口']);
const CN_NUM = Object.freeze({ 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
  十一: 11, 十二: 12, 十三: 13, 十四: 14, 十五: 15 });

function extractLinks(text, relativeDoc) {
  const base = path.dirname(relativeDoc);
  const links = [];
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    let target = match[1].trim().replace(/^</, '').replace(/>$/, '').split('#')[0].trim();
    if (!target || /^(https?:|mailto:|\/)/.test(target)) continue;
    const resolved = path.normalize(path.join(base, target));
    links.push({ doc: relativeDoc, raw: match[1], target: resolved, outside: resolved.startsWith('..') });
  }
  return links;
}
function currentSection(plan) {
  const lines = plan.split('\n');
  const index = lines.findIndex(line => /^\*\*2026-\d{2}-\d{2} 当前：/.test(line));
  return index < 0 ? '' : lines[index];
}

async function runP2ConsistencyAudit({ readText = relative => fs.readFile(path.join(ROOT, relative), 'utf8'),
  listDirectory = relative => fs.readdir(path.join(ROOT, relative)),
  gitStatus = async () => (await execute('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' })).stdout } = {}) {
  const checks = [], findings = {};
  const add = (name, passed, detail = null) => {
    checks.push({ name, passed: !!passed, ...(detail === null ? {} : { detail }) });
  };
  const text = async relative => { try { return await readText(relative); } catch { return null; } };
  const exists = async relative => {
    if (relative.startsWith('..') || path.isAbsolute(relative)) return false;
    return (await text(relative)) !== null;
  };
  const plan = (await text('PROJECT_PLAN.md')) || '';
  const commands = (await text('docs/COMMANDS.md')) || '';
  const checklist = (await text('docs/RELEASE_CHECKLIST.md')) || '';
  const prompt = (await text('docs/C3B_DECISION_REVIEW_PROMPT.md')) || '';
  const packageJson = (await text('package.json')) || '';
  const decisionScript = (await text('scripts/rollout-design-review.cjs')) || '';
  const current = currentSection(plan);

  let covered = [], actual = [];
  try { covered = [...JSON.parse(packageJson).scripts.check.matchAll(/node --check ([^\s&]+)/g)].map(m => m[1]); } catch { covered = []; }
  for (const dir of CJS_DIRS) {
    let names = [];
    try { names = (await listDirectory(dir)).filter(n => n.endsWith('.cjs')); } catch { names = []; }
    actual.push(...names.map(n => dir + '/' + n));
  }
  const missingFromCheck = actual.filter(f => !covered.includes(f));
  const staleInCheck = [];
  for (const file of covered) if (!actual.includes(file) && !(await exists(file))) staleInCheck.push(file);
  findings.checkList = { covered: covered.length, actual: actual.length, missingFromCheck, staleInCheck };
  add('check-list-complete', covered.length > 0 && missingFromCheck.length === 0 && staleInCheck.length === 0,
    missingFromCheck.length + ' missing, ' + staleInCheck.length + ' stale');

  const decisionFields = ['completeC3BWindowExecuted: false', 'absoluteWindowRaisedBeyond51s: false',
    'productionTimeConstantsChanged: false', 'allowStopEnabled: false'];
  add('decision-recorded', /三项均否|全部否决/.test(plan) && /M-ROLLOUT-DESIGN-01/.test(plan) &&
    decisionFields.every(f => decisionScript.includes(f)));

  add('decision-prompt-dated', /决策状态/.test(prompt) && /三项已全部否决/.test(prompt) &&
    /第十批/.test(prompt) && !/未提交过 Git/.test(prompt));

  add('current-status-flags', /^\*\*2026-\d{2}-\d{2} 当前：/.test(current) &&
    /deploymentReady=false/.test(current) && /M-P2-NATIVE-01/.test(current) &&
    /普通 Jobs/.test(current) && /P3/.test(current));

  const overclaims = [];
  for (const doc of USER_DOCS) {
    const body = await text(doc);
    if (!body) continue;
    for (const phrase of OVERCLAIMS) if (body.includes(phrase)) overclaims.push(doc + ': ' + phrase);
  }
  findings.overclaims = overclaims;
  add('no-overclaim', overclaims.length === 0, overclaims.length ? overclaims.join('; ') : 'none');

  const brokenLinks = [];
  for (const doc of USER_DOCS) {
    const body = await text(doc);
    if (!body) continue;
    for (const link of extractLinks(body, doc)) {
      if (link.outside || !(await exists(link.target))) brokenLinks.push(link.doc + ' -> ' + link.raw);
    }
  }
  findings.brokenLinks = brokenLinks;
  add('doc-links-resolve', brokenLinks.length === 0, brokenLinks.length ? brokenLinks.join('; ') : 'none');

  const unregistered = REVIEW_SCRIPTS.filter(s => !commands.includes(path.basename(s.file))).map(s => s.file);
  findings.unregistered = unregistered;
  add('commands-registered', unregistered.length === 0, unregistered.length ? unregistered.join(', ') : 'none');

  const modeMismatches = [];
  for (const entry of REVIEW_SCRIPTS) {
    const body = await text(entry.file);
    if (!body) { modeMismatches.push(entry.file + ': missing'); continue; }
    for (const mode of entry.modes) if (!body.includes(mode)) modeMismatches.push(entry.file + ': ' + mode);
  }
  findings.modeMismatches = modeMismatches;
  add('cli-modes-consistent', modeMismatches.length === 0, modeMismatches.length ? modeMismatches.join('; ') : 'none');

  add('shell-default-noted', /2026-10-08/.test(commands) && /历史时点/.test(commands) && /shell=false/.test(commands));
  add('public-lifetime-consistent', /1[–-]72/.test(checklist) && !/每次最多 2 小时/.test(checklist));

  const numbers = [...plan.matchAll(/^\*\*2026-\d{2}-\d{2} 第([一二三四五六七八九十]+)批[：:]/gm)]
    .map(m => CN_NUM[m[1]]).filter(Number.isFinite);
  const expected = Array.from({ length: Math.max(...numbers, 0) }, (_, i) => i + 1);
  const numberingOk = numbers.length > 0 && expected.every(n => numbers.includes(n)) && new Set(numbers).size === numbers.length;
  findings.batchNumbers = numbers;
  add('batch-numbering-continuous', numberingOk, numbers.join(','));

  // Startup-abort static gates: READ ONLY. These assert that a real startup stop
  // can never be armed by a production entry, that the E2 handoff boundary stays
  // ahead of E2 permit publication, and that both injected harnesses keep their
  // hard argv refusals instead of reaching a real systemctl invocation.
  let productionSources = [];
  try { productionSources = (await listDirectory('src')).filter(n => n.endsWith('.cjs')); } catch { productionSources = []; }
  const armedInProduction = [];
  for (const name of productionSources) {
    const body = await text('src/' + name);
    if (body && /startupAbortAdapter\s*:\s*true/.test(body)) armedInProduction.push('src/' + name);
  }
  const systemdSource = (await text('src/worker-systemd.cjs')) || '';
  findings.startupAbort = { armedInProduction };
  add('startup-abort-production-unarmed', armedInProduction.length === 0 &&
    /startupAbortAdapter\s*=\s*false/.test(systemdSource), armedInProduction.join(', ') || 'none');

  const abortSource = (await text('src/worker-native-startup-abort.cjs')) || '';
  const productSource = (await text('src/worker-native-product.cjs')) || '';
  const e2Loops = (abortSource.match(/for \(const name of E2_FILES\)/g) || []).length;
  const handoffAt = productSource.indexOf('assertStartupHandoff(abortPermit)');
  const e2At = productSource.indexOf('prepareNativeTerminalExecution({');
  const boundaryOk = /const E2_FILES\s*=/.test(abortSource) && e2Loops >= 2 && handoffAt > 0 && e2At > handoffAt &&
    /releaseStartupAbort\(abortPermit, 'startup-verified'\)/.test(productSource);
  add('startup-abort-e2-boundary', boundaryOk,
    'e2Loops=' + e2Loops + ', handoffBeforeE2=' + (handoffAt > 0 && e2At > handoffAt));

  const harnesses = ((await text('test/fixtures/worker-native-startup-adapter-fixture.cjs')) || '') +
    ((await text('test/fixtures/worker-native-startup-fixture.cjs')) || '');
  const gateMarks = Object.freeze(['ADAPTER_FIXTURE_EXEC_REFUSED', 'ADAPTER_FIXTURE_ARGV_REFUSED',
    'startupAbortCommand: f.command', 'FIXTURE_STARTUP_STOP_REFUSED', 'FIXTURE_STARTUP_STOP_REPLAY',
    'startupAbortCommand: f.startupStop']);
  const missingGates = gateMarks.filter(m => !harnesses.includes(m));
  const realStop = /(?:spawn|execFile)\(\s*['"]\/usr\/bin\/systemctl/.test(harnesses);
  add('startup-abort-fixture-gates', missingGates.length === 0 && !realStop,
    missingGates.length ? missingGates.join(', ') : realStop ? 'real systemctl invocation' : 'none');

  const realUnitScript = (await text('scripts/native-startup-adapter-real-unit-check.cjs')) || '';
  const realUnitTest = (await text('test/native-startup-adapter-real-unit-check.test.cjs')) || '';
  const requiresLiterals = Object.freeze(["'-.slice'", "'basic.target'", "'sysinit.target'"]);
  const realUnitMarks = Object.freeze([
    ['ack-gated', /LOCALBRIDGE_STARTUP_ADAPTER_REAL_UNIT_ACK/.test(realUnitScript) && /ack !== ACK/.test(realUnitScript)],
    ['one-collected-unit', /--collect/.test(realUnitScript) && /UNIT_PREFIX\s*=/.test(realUnitScript) &&
      /BUSINESS_UNITS\s*=/.test(realUnitScript) && /confirmationRequired/.test(realUnitScript)],
    ['quota-separated', /readonlyHelpCalls/.test(realUnitScript) && /startsWith\('--unit='\)/.test(realUnitScript)],
    ['requires-mirrored', requiresLiterals.every(l => systemdSource.includes(l) && realUnitScript.includes(l))],
    ['verification-matrix', ['stagesVerified', 'exitObserved', 'terminalCollected', 'cgroupEmpty',
      'actionQuotaOk', 'withinSafetyCap'].every(k => realUnitScript.includes(k)) &&
      /Object\.values\(report\.verification\)\.every\(Boolean\)/.test(realUnitScript)],
    ['failure-cleanup', /firstObservation/.test(realUnitScript) && /SUBMIT_ALREADY_SENT/.test(realUnitScript)],
    ['injected-regressions', /INJECTED_ARGV_REFUSED/.test(realUnitTest) && /driverReadText/.test(realUnitTest) &&
      !/runCheck\(\{\s*ack:\s*ACK\s*\}\)/.test(realUnitTest)]
  ]);
  const missingRealUnitGates = realUnitMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('startup-abort-real-unit-gates', missingRealUnitGates.length === 0, missingRealUnitGates.join(', ') || 'none');

  const tripleScript = (await text('scripts/native-product-triple-real-check.cjs')) || '';
  const tripleTest = (await text('test/native-product-triple-real-check.test.cjs')) || '';
  const tripleMarks = Object.freeze([
    ['ack-gated', /LOCALBRIDGE_NATIVE_PRODUCT_TRIPLE_REAL_ACK/.test(tripleScript) && /ack !== ACK/.test(tripleScript)],
    ['three-unit-cap', /MAX_UNITS = 3/.test(tripleScript) && /UNIT_PREFIX = 'lb-realpair-'/.test(tripleScript) &&
      /ROLES = Object\.freeze\(\['worker', 'controller', 'guard'\]\)/.test(tripleScript) &&
      /confirmationRequired/.test(tripleScript)],
    ['startup-only-authority', /startupAbortAdapter: true/.test(tripleScript) && /allowStop: false/.test(tripleScript) &&
      !/allowStop: true/.test(tripleScript)],
    ['native-driver-registered', /nativeProduct: true/.test(tripleScript) && /stagedGuardPolicy: true/.test(tripleScript) &&
      /isNativeProductDriver/.test(tripleScript)],
    ['socket-path-budget', /SOCKET_PATH_TOO_LONG/.test(tripleScript) && /bytes > 107/.test(tripleScript) &&
      /'ntr-'/.test(tripleScript) && !/'native-product-triple-real-' \+ runId\b/.test(tripleScript)],
    ['no-production-entry', /productionEntrySelected: false/.test(tripleScript) &&
      /threeRoleProductAuthorized: true/.test(tripleScript) && /c1c4EvidenceClaimed: false/.test(tripleScript)],
    ['verification-matrix', ['threeUnitsAllocated', 'identityVerified', 'e2Formed', 'terminalClosed',
      'unitsCollected', 'groupsEmpty', 'noResidualPids', 'actionQuotaOk'].every(k => tripleScript.includes(k)) &&
      /Object\.values\(report\.verification\)\.every\(Boolean\)/.test(tripleScript)],
    ['injected-regressions', /INJECTED_ARGV_REFUSED/.test(tripleTest) && /productFactory/.test(tripleTest) &&
      /probePid/.test(tripleTest) && !/runCheck\(\{\s*ack:\s*ACK\s*\}\)/.test(tripleTest)]
  ]);
  const missingTripleGates = tripleMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('native-product-triple-real-gates', missingTripleGates.length === 0, missingTripleGates.join(', ') || 'none');

  // The real runner judges itself. An independent read-only recomputation must
  // exist, must not trust report.verification/actionQuota, must never write, and
  // must refuse any claimed admission or C1-C4 promotion.
  const evidenceScript = (await text('scripts/native-product-triple-evidence-check.cjs')) || '';
  const evidenceTest = (await text('test/native-product-triple-evidence-check.test.cjs')) || '';
  const evidenceMarks = Object.freeze([
    ['plan-only-default', /readOnly: true/.test(evidenceScript) && /--verify/.test(evidenceScript) &&
      /--plan/.test(evidenceScript) && !/args\[0\] === '--run'/.test(evidenceScript) &&
      !/args\[0\] === '--fix'/.test(evidenceScript)],
    ['no-writes', !/fs\.(write|mkdir|appendFile|unlink|rename|chmod|rm)\b/.test(evidenceScript) &&
      /\['--user', 'show', unit, '-p', 'LoadState'/.test(evidenceScript)],
    ['quota-recomputed', /function recomputeQuota/.test(evidenceScript) &&
      /recomputeQuota\(Array\.isArray\(doc\?\.commands\)/.test(evidenceScript) &&
      /action-quota-recomputed/.test(evidenceScript) && /report-self-claim-consistent/.test(evidenceScript)],
    ['no-admission-claim', /admission-not-claimed/.test(evidenceScript) && /admissionMustBeFalse: true/.test(evidenceScript) &&
      /c1c4EvidenceClaimed: false/.test(evidenceScript) && /deploymentReady: false/.test(evidenceScript)],
    ['private-evidence-cross-check', /terminal-closed-v1\.json/.test(evidenceScript) &&
      /native-product-v1\.json/.test(evidenceScript) && /native-startup-result\.json/.test(evidenceScript)],
    ['injected-regressions', /INJECTED_ARGV_REFUSED/.test(evidenceTest) && /self claim that omits/.test(evidenceTest) &&
      /a claimed admission is refused/.test(evidenceTest)]
  ]);
  const missingEvidenceGates = evidenceMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('triple-evidence-gates', missingEvidenceGates.length === 0, missingEvidenceGates.join(', ') || 'none');

  // Isolated in-window frozen-identity-unverified evidence: one --collect unit,
  // a private release signal, zero stop submissions and a ledger recomputed
  // after any finally cleanup. Static gates keep this runner from silently
  // becoming an admitted / three-role / retained-unit experiment.
  const absentScript = (await text('scripts/native-startup-absent-target-real-check.cjs')) || '';
  const absentTest = (await text('test/native-startup-absent-target-real-check.test.cjs')) || '';
  const absentMarks = Object.freeze([
    ['ack-gated', /LOCALBRIDGE_STARTUP_ABSENT_TARGET_REAL_ACK/.test(absentScript) && /ack !== ACK/.test(absentScript)],
    ['one-collected-unit', /--collect/.test(absentScript) && /UNIT_PREFIX = 'lb-sa-absent-'/.test(absentScript) &&
      /BUSINESS_UNITS =/.test(absentScript) && /confirmationRequired/.test(absentScript)],
    ['private-release-signal', /function absentRoleSource/.test(absentScript) && /release\.json/.test(absentScript) &&
      /process\.exit\(0\)/.test(absentScript) && /writePrivate\(path\.join\(root, 'release\.json'\)/.test(absentScript)],
    ['production-absent-identity', /driver\.startupIdentity\(unit/.test(absentScript) &&
      /observed\.absent !== true/.test(absentScript) && /startupIdentityAbsent/.test(absentScript)],
    ['zero-stop-freeze', /frozen-identity-unverified/.test(absentScript) &&
      /WORKER_STARTUP_ABSENT_TARGET_UNVERIFIED/.test(absentScript) &&
      /finalQuota\.stopCalls === 0/.test(absentScript)],
    ['finally-quota-recomputed', /const finalQuota = base\.commandQuota\(report\.commands\)/.test(absentScript) &&
      /noEmergencyCleanup/.test(absentScript) && /report\.cleanup =/.test(absentScript)],
    ['no-admission-claim', /admissionBoundary/.test(absentScript) && /c1c4EvidenceClaimed: false/.test(absentScript) &&
      /threeRoleProductAuthorized: false/.test(absentScript) && /deploymentReady: false/.test(absentScript)],
    ['injected-regressions', /INJECTED_ARGV_REFUSED/.test(absentTest) && /driverFactory/.test(absentTest) &&
      /zero stop submissions/.test(absentTest) && !/runCheck\(\{\s*ack:\s*ACK\s*\}\)/.test(absentTest)]
  ]);
  const missingAbsentGates = absentMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('startup-absent-target-gates', missingAbsentGates.length === 0, missingAbsentGates.join(', ') || 'none');

  // Admission is structurally unreachable in the isolated createNativeProduct()
  // shape, and the remaining real failure branches would need out-of-scope unit
  // mutations. Keep that conclusion machine-checkable, not just prose.
  const terminalSource = (await text('src/worker-terminal.cjs')) || '';
  const reviewSource = (await text('src/worker-terminal-review.cjs')) || '';
  const admissionMarks = Object.freeze([
    ['terminal-summary-false', /admitted: false, deploymentReady: false, evidence: native \? 'native-adapter-local-unaccepted'/.test(terminalSource)],
    ['review-schema-locked', /admitted: z\.literal\(false\)/.test(reviewSource) && /verified: z\.literal\(false\)/.test(reviewSource)],
    ['runner-unadmitted', /productionEntrySelected: false/.test(tripleScript) &&
      /allowStop: false/.test(tripleScript) && !/allowStop: true/.test(tripleScript)],
    ['plan-boundary', /admitted=false/.test(current) && !/deploymentReady=true/.test(current) &&
      /不构成 C2 准入结论|不构成 C1–C4/.test(current)],
    ['branches-stay-forbidden', /'removing --collect'/.test(absentScript) &&
      /'second systemd-run with the same name'/.test(absentScript) &&
      /failedBranchesOutOfScope: true/.test(absentScript) && /admittedTrueUnreachable: true/.test(absentScript)]
  ]);
  const missingAdmissionGates = admissionMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('native-admission-boundary-gates', missingAdmissionGates.length === 0,
    missingAdmissionGates.join(', ') || 'none');

  // The absent-target runner judges itself too. An independent read-only
  // recomputation must exist, must distrust report.verification/actionQuota,
  // must recompute the zero-stop ledger and decision window, and must never
  // write or claim admission.
  const absentEvidenceScript = (await text('scripts/native-startup-absent-target-evidence-check.cjs')) || '';
  const absentEvidenceTest = (await text('test/native-startup-absent-target-evidence-check.test.cjs')) || '';
  const absentEvidenceMarks = Object.freeze([
    ['plan-only-default', /readOnly: true/.test(absentEvidenceScript) && /--verify/.test(absentEvidenceScript) &&
      /--plan/.test(absentEvidenceScript) && !/args\[0\] === '--run'/.test(absentEvidenceScript) &&
      !/args\[0\] === '--fix'/.test(absentEvidenceScript)],
    ['no-writes', !/fs\.(?:write|mkdir|appendFile|unlink|rename|chmod|rm)\w*\b/.test(absentEvidenceScript) &&
      /\['--user', 'show', unit, '-p', 'LoadState'/.test(absentEvidenceScript)],
    ['zero-stop-recomputed', /function recomputeQuota/.test(absentEvidenceScript) &&
      /recomputeQuota\(Array\.isArray\(doc\?\.commands\)/.test(absentEvidenceScript) &&
      /zero-stop-quota-recomputed/.test(absentEvidenceScript) &&
      /claimQuota\.stopCalls === quota\.stops\.length/.test(absentEvidenceScript)],
    ['private-evidence-cross-check', /native-startup-abort-result\.json/.test(absentEvidenceScript) &&
      /frozen-result-file/.test(absentEvidenceScript) && /decision-inside-window/.test(absentEvidenceScript) &&
      /report-self-claim-consistent/.test(absentEvidenceScript)],
    ['no-admission-claim', /admission-not-claimed/.test(absentEvidenceScript) &&
      /admissionMustBeFalse: true/.test(absentEvidenceScript) &&
      /c1c4EvidenceClaimed: false/.test(absentEvidenceScript) && /deploymentReady: false/.test(absentEvidenceScript)],
    ['injected-regressions', /INJECTED_ARGV_REFUSED/.test(absentEvidenceTest) &&
      /self claim of zero stops/.test(absentEvidenceTest) &&
      /a claimed admission is refused/.test(absentEvidenceTest)]
  ]);
  const missingAbsentEvidenceGates = absentEvidenceMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('startup-absent-target-evidence-gates', missingAbsentEvidenceGates.length === 0,
    missingAbsentEvidenceGates.join(', ') || 'none');

  // A single green run must not stand in for the whole evidence set. The
  // inventory must scan all known runners, recompute every quota from the raw
  // command ledger, reuse the dedicated reviewers, and keep the outstanding
  // authorization / failure-branch gaps machine-checkable.
  const inventoryScript = (await text('scripts/native-evidence-inventory-check.cjs')) || '';
  const inventoryTest = (await text('test/native-evidence-inventory-check.test.cjs')) || '';
  const inventoryMarks = Object.freeze([
    ['plan-only-default', /readOnly: true/.test(inventoryScript) && /--inventory/.test(inventoryScript) &&
      /--plan/.test(inventoryScript) && !/args\[0\] === '--run'/.test(inventoryScript) &&
      !/args\[0\] === '--fix'/.test(inventoryScript)],
    ['no-writes', !/fs\.(?:write|mkdir|appendFile|unlink|rename|chmod|rm)\w*\b/.test(inventoryScript) &&
      /\['--user', 'show', unit, '-p', 'LoadState'/.test(inventoryScript)],
    ['quota-recomputed', /function recomputeLedger/.test(inventoryScript) &&
      /recomputeLedger\(Array\.isArray\(doc\.commands\)/.test(inventoryScript) &&
      /function compareQuota/.test(inventoryScript) && /quota-recomputed-for-all-runs/.test(inventoryScript)],
    ['reviewers-reused', /native-product-triple-evidence-check\.cjs/.test(inventoryScript) &&
      /native-startup-absent-target-evidence-check\.cjs/.test(inventoryScript) &&
      /DEFAULT_REVIEWERS/.test(inventoryScript) && /reviewerGaps/.test(inventoryScript)],
    ['no-admission-or-promotion', /no-admission-claimed/.test(inventoryScript) &&
      /no-c1c4-claimed/.test(inventoryScript) && /admissionMustBeFalse: true/.test(inventoryScript) &&
      /deploymentReady: false/.test(inventoryScript) && /c1c4EvidenceClaimed: false/.test(inventoryScript)],
    ['gaps-explicit', /admitted-true-real-run/.test(inventoryScript) &&
      /unit-retained-real-branch/.test(inventoryScript) &&
      /generation-confusion-real-branch/.test(inventoryScript) &&
      /c1-c4-evidence/.test(inventoryScript) && /production-entry-wiring/.test(inventoryScript)],
    ['injected-regressions', /INJECTED_ARGV_REFUSED/.test(inventoryTest) &&
      /a self claim of zero stops is recomputed/.test(inventoryTest) &&
      /a claimed admission is refused/.test(inventoryTest) && /writes nothing/.test(inventoryTest)]
  ]);
  const missingInventoryGates = inventoryMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('native-evidence-inventory-gates', missingInventoryGates.length === 0,
    missingInventoryGates.join(', ') || 'none');

  // Every known native runner must now have a dedicated read-only reviewer.
  // The two new reviewers must distrust self-claims, recompute the command
  // ledger and cross-check private evidence, never write, and never claim
  // admission or C1-C4.
  const windowEvidenceScript = (await text('scripts/native-startup-window-evidence-check.cjs')) || '';
  const adapterEvidenceScript = (await text('scripts/native-startup-adapter-evidence-check.cjs')) || '';
  const windowEvidenceTest = (await text('test/native-startup-window-evidence-check.test.cjs')) || '';
  const adapterEvidenceTest = (await text('test/native-startup-adapter-evidence-check.test.cjs')) || '';
  const noWrites = src => !/fs\.(?:write|mkdir|appendFile|unlink|rename|chmod|rm)\w*\b/.test(src) &&
    /\['--user', 'show', unit, '-p', 'LoadState'/.test(src) &&
    !/args\[0\] === '--run'/.test(src) && !/args\[0\] === '--fix'/.test(src);
  const closureMarks = Object.freeze([
    ['all-runners-reviewed', /native-startup-window-evidence-check\.cjs/.test(inventoryScript) &&
      /native-startup-adapter-evidence-check\.cjs/.test(inventoryScript) &&
      /'native-startup-window-real-check': windowReviewer\.verify/.test(inventoryScript) &&
      /'native-startup-adapter-real-unit-check': adapterReviewer\.verify/.test(inventoryScript)],
    ['window-reviewer-contract', noWrites(windowEvidenceScript) &&
      /readOnly: true/.test(windowEvidenceScript) && /upper-bound-probed/.test(windowEvidenceScript) &&
      /decision-outside-window/.test(windowEvidenceScript) &&
      /single-identity-bound-cleanup-stop/.test(windowEvidenceScript) &&
      /recomputeQuota\(Array\.isArray\(doc\?\.commands\)/.test(windowEvidenceScript)],
    ['adapter-reviewer-contract', noWrites(adapterEvidenceScript) &&
      /readOnly: true/.test(adapterEvidenceScript) && /one-shot-quota-verified/.test(adapterEvidenceScript) &&
      /all-stages-verified/.test(adapterEvidenceScript) && /abort-submission-only/.test(adapterEvidenceScript) &&
      /privateRegistryCrossChecked: true/.test(adapterEvidenceScript) &&
      /recomputeQuota\(Array\.isArray\(doc\?\.commands\)/.test(adapterEvidenceScript)],
    ['no-admission-claim', /admissionMustBeFalse: true/.test(windowEvidenceScript) &&
      /admissionMustBeFalse: true/.test(adapterEvidenceScript) &&
      /c1c4EvidenceClaimed: false/.test(windowEvidenceScript) &&
      /c1c4EvidenceClaimed: false/.test(adapterEvidenceScript) &&
      /deploymentReady: false/.test(windowEvidenceScript) &&
      /deploymentReady: false/.test(adapterEvidenceScript)],
    ['injected-regressions', /INJECTED_ARGV_REFUSED/.test(windowEvidenceTest) &&
      /a claimed admission is refused/.test(windowEvidenceTest) &&
      /recomputeQuota accepts exactly one/.test(windowEvidenceTest) &&
      /INJECTED_ARGV_REFUSED/.test(adapterEvidenceTest) &&
      /a claimed admission is refused/.test(adapterEvidenceTest) &&
      /recomputeQuota accepts exactly one/.test(adapterEvidenceTest)]
  ]);
  const missingClosureGates = closureMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('native-reviewer-closure-gates', missingClosureGates.length === 0,
    missingClosureGates.join(', ') || 'none');

  // The full-suite fluctuation classifier must stay read-only, must never turn a
  // red test into a pass, and must refuse logs whose totals do not match the
  // failures actually parsed. Each contract is separately injectable below.
  const fluctuationScript = (await text('scripts/test-fluctuation-inventory-check.cjs')) || '';
  const fluctuationTest = (await text('test/test-fluctuation-inventory-check.test.cjs')) || '';
  const fluctuationMarks = Object.freeze([
    ['read-only-contract', /readOnly: true/.test(fluctuationScript) &&
      !/fs\.(?:write|mkdir|appendFile|unlink|rename|chmod|rm)\w*\b/.test(fluctuationScript) &&
      !/node:child_process/.test(fluctuationScript) &&
      !/args\[0\] === '--run'/.test(fluctuationScript) && !/args\[0\] === '--fix'/.test(fluctuationScript) &&
      /args\[0\] === '--inventory'/.test(fluctuationScript) && /path\.isAbsolute\(logPath\)/.test(fluctuationScript)],
    ['never-claims-a-pass', /testsPassed: false/.test(fluctuationScript) &&
      /classificationIsNotAdmission: true/.test(fluctuationScript) &&
      /requiresIndependentRerun: true/.test(fluctuationScript) &&
      /status = unexplainedFailures\.length === 0 \? 'classified' : 'needs-evidence'/.test(fluctuationScript) &&
      /unexplainedFailures/.test(fluctuationScript)],
    ['totals-cross-checked', /totals\.tests !== totals\.pass \+ totals\.fail/.test(fluctuationScript) &&
      /totals\.fail !== failures\.length/.test(fluctuationScript)],
    ['admission-boundary', /deploymentReady: false/.test(fluctuationScript) &&
      /c1c4EvidenceClaimed: false/.test(fluctuationScript) &&
      /productionEntrySelected: false/.test(fluctuationScript)],
    ['injected-regressions', /an unexplained failure forces needs-evidence/.test(fluctuationTest) &&
      /a bare assertion diff is reported as insufficient diagnostics/.test(fluctuationTest) &&
      /a truncated or edited log is refused/.test(fluctuationTest) &&
      /the CLI exposes only --plan/.test(fluctuationTest)]
  ]);
  const missingFluctuationGates = fluctuationMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('test-fluctuation-inventory-gates', missingFluctuationGates.length === 0,
    missingFluctuationGates.join(', ') || 'none');

  // The src/ baseline is a historical archive after the user lifted the standing
  // ruling on 2026-11-19. It must stay read-only, cross-check every registered
  // file against the plan and check list, and still surface any NEW src/ change.
  const baselineScript = (await text('scripts/source-change-baseline-check.cjs')) || '';
  const baselineTest = (await text('test/source-change-baseline-check.test.cjs')) || '';
  const baselineMarks = Object.freeze([
    ['read-only-contract', /readOnly: true/.test(baselineScript) &&
      !/fs\.(?:write|mkdir|appendFile|unlink|rename|chmod|rm)\w*\b/.test(baselineScript) &&
      /'git', \['status', '--porcelain'\]/.test(baselineScript) &&
      !/'git',\s*\[\s*'(?:commit|add|push|reset|checkout|restore|clean|stash)'/.test(baselineScript) &&
      !/args\[0\] === '--run'/.test(baselineScript) && !/args\[0\] === '--fix'/.test(baselineScript) &&
      /args\[0\] === '--baseline'/.test(baselineScript)],
    ['never-claims-a-pass', /attributedDoesNotMeanPass: true/.test(baselineScript) &&
      /doesNotChangeAuditVerdict: true/.test(baselineScript) &&
      /testsPassed: false/.test(baselineScript) &&
      /auditRedRemains: sourceChanges\.length > 0/.test(baselineScript) &&
      /resultStatus = missingEvidence\.length === 0 \? 'attributed' : 'unattributed'/.test(baselineScript)],
    ['unregistered-changes-explicit', /unregisteredChanges/.test(baselineScript) &&
      /BASELINE\.find\(item => item\.file === file\)/.test(baselineScript) &&
      /no baseline entry/.test(baselineScript)],
    ['basis-cross-checked', /planText\.includes\(entry\.batch\)/.test(baselineScript) &&
      /packageText\.includes\('node --check ' \+ file\)/.test(baselineScript) &&
      /RULING_MARKS\.every\(mark => planText\.includes\(mark\)\)/.test(baselineScript)],
    ['ruling-lifted-not-rule-changed', /const RULING_LIFTED = true/.test(baselineScript) &&
      /用户已于 2026-11-19 解除既有裁定/.test(baselineScript) &&
      /判定规则未改/.test(baselineScript) &&
      /auditRedRemains: sourceChanges\.length > 0/.test(baselineScript) &&
      !/doesNotChangeAuditVerdict: false/.test(baselineScript)],
    ['admission-boundary', /admitted: false/.test(baselineScript) &&
      /deploymentReady: false/.test(baselineScript) &&
      /c1c4EvidenceClaimed: false/.test(baselineScript) &&
      /productionEntrySelected: false/.test(baselineScript)],
    ['injected-regressions', /a new unregistered production source change is never hidden/.test(baselineTest) &&
      /a missing plan batch, missing file registration or missing ruling is reported/.test(baselineTest) &&
      /the committed working tree is clean while the historical baseline stays attributed/.test(baselineTest) &&
      /the CLI exposes only --plan and --baseline/.test(baselineTest)]
  ]);
  const missingBaselineGates = baselineMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('source-change-baseline-gates', missingBaselineGates.length === 0,
    missingBaselineGates.join(', ') || 'none');

  // The gate chain toward production wiring / GitHub release must stay read-only,
  // must stay grounded in real source facts, and must never convert a cleared
  // technical gate into an authorization of any kind.
  const wiringScript = (await text('scripts/entry-wiring-readiness-check.cjs')) || '';
  const wiringTest = (await text('test/entry-wiring-readiness-check.test.cjs')) || '';
  const wiringMarks = Object.freeze([
    ['read-only-contract', /readOnly: true/.test(wiringScript) &&
      !/fs\.(?:write|mkdir|appendFile|unlink|rename|chmod|rm)\w*\b/.test(wiringScript) &&
      /'git', \['status', '--porcelain'\]/.test(wiringScript) &&
      !/'git',\s*\[\s*'(?:commit|add|push|reset|checkout|restore|clean|stash)'/.test(wiringScript) &&
      !/args\[0\] === '--run'/.test(wiringScript) && !/args\[0\] === '--fix'/.test(wiringScript) &&
      /args\[0\] === '--check'/.test(wiringScript)],
    ['never-grants-authorization', /releaseAuthorized: false/.test(wiringScript) &&
      /executionAuthorized: false/.test(wiringScript) &&
      /implementationAuthorized: false/.test(wiringScript) &&
      /productionEntrySelected: false/.test(wiringScript) &&
      /requiresExplicitUserAuthorization: true/.test(wiringScript) &&
      /blockingWhen: \(\) => true/.test(wiringScript) &&
      /technicalBlocking/.test(wiringScript)],
    ['gates-grounded-in-sources', /commandBackend \|\| new Jobs\(/.test(wiringScript) &&
      /createNativeProduct/.test(wiringScript) && /backendSwitched: false/.test(wiringScript) &&
      /z\.literal\(false\)/.test(wiringScript) &&
      /LocalBridge release check 20261008-155744/.test(wiringScript) &&
      /P2 阶段接线与发布门槛/.test(wiringScript) &&
      (wiringScript.match(/id: '[WR][1-6]-[^']+'/g) || []).length === 12 &&
      /blockingWhen: docs =>/.test(wiringScript)],
    // Wired is derived from real sources, never hard-coded; selected stays false.
    ['wired-is-derived-not-asserted', /const productionEntryWired = has\(docs/.test(wiringScript) &&
      !/productionEntryWired: false/.test(wiringScript) &&
      /productionEntryWired is derived from the sources/.test(wiringTest)],
    ['decision-points-explicit', /DECISION_POINTS/.test(wiringScript) &&
      (wiringScript.match(/requiresUserDecision: true/g) || []).length >= 5 &&
      /D5/.test(wiringScript) && /technically-ready/.test(wiringScript)],
    ['injected-regressions', /wiring gates react to real source facts rather than a hard-coded verdict/.test(wiringTest) &&
      /even every technical gate cleared cannot grant a release or backend switch/.test(wiringTest) &&
      /release gates react to the working tree and the release checklist/.test(wiringTest) &&
      /each opt-in safety invariant can drive W6 to a failure on its own/.test(wiringTest) &&
      /the CLI exposes only --plan and --check/.test(wiringTest)]
  ]);
  const missingWiringGates = wiringMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('entry-wiring-readiness-gates', missingWiringGates.length === 0,
    missingWiringGates.join(', ') || 'none');

  // D1 was explicitly authorized by the user on 2026-11-19: the BLOCKED ruling
  // was lifted and one isolated real C1-C4 product-composition run was taken.
  // That authorization does NOT change admitted/deploymentReady semantics, does
  // NOT widen the 51-second window, and evidence is NOT an acceptance claim.
  const terminalSrc = (await text('src/worker-terminal.cjs')) || '';
  const reviewSrc = (await text('src/worker-terminal-review.cjs')) || '';
  const tripleSrc = (await text('scripts/native-product-triple-real-check.cjs')) || '';
  const inventorySrc = (await text('scripts/native-evidence-inventory-check.cjs')) || '';
  const tripleReviewSrc = (await text('scripts/native-product-triple-evidence-check.cjs')) || '';
  const d1Test = (await text('test/p2-consistency-audit.test.cjs')) || '';
  const d1Marks = Object.freeze([
    // Read the whole plan, not just the current paragraph: D1 is a historical
    // authorization whose record must survive later batches demoting that paragraph.
    ['d1-decision-recorded', /D1 已由用户于 2026-11-19 点名授权/.test(plan) &&
      /解除 BLOCKED/.test(plan) && /产品语义保持/.test(plan)],
    ['product-semantics-unchanged', /admitted: false, deploymentReady: false/.test(terminalSrc) &&
      /admitted: z\.literal\(false\)/.test(reviewSrc) &&
      /allowStop: false/.test(tripleSrc) && !/allowStop: true/.test(tripleSrc)],
    ['evidence-not-claimed', /不构成 C1–C4 验收通过结论/.test(plan) &&
      /c1c4EvidenceClaimed: false/.test(inventorySrc) &&
      /no-c1c4-claimed/.test(inventorySrc) &&
      /admissionClaimed/.test(tripleReviewSrc)],
    ['isolation-boundary-held', /51 秒绝对窗口未放宽/.test(plan) &&
      /ISOLATED_UNIT_RE/.test(inventorySrc) &&
      /at most one stop action per unit/.test(tripleSrc)],
    ['injected-regressions', /the D1 authorization scope gate can be driven to a failure/.test(d1Test)]
  ]);
  const missingD1Gates = d1Marks.filter(([, ok]) => !ok).map(([name]) => name);
  add('d1-authorization-scope-gates', missingD1Gates.length === 0,
    missingD1Gates.join(', ') || 'none');

  // M-P2-ENTRY-WORKER-OPTIN-01: D2/D3 were explicitly authorized on 2026-11-19.
  // The production entries now carry an opt-in Worker path. This gate locks the
  // safety invariants that make that acceptable: exact ACK, fail-closed (never a
  // silent fallback to ordinary Jobs), public-mode mutual exclusion, an allow-list
  // in lb, and an unchanged default. Wiring is NOT selection and NOT admission.
  const optinSrc = (await text('src/worker-backend-optin.cjs')) || '';
  const serverSrc = (await text('src/server.cjs')) || '';
  const bridgeSrc = (await text('src/bridge.cjs')) || '';
  const lbSrc = (await text('scripts/lb')) || '';
  const optinTest = (await text('test/worker-backend-optin.test.cjs')) || '';
  const optinMarks = Object.freeze([
    ['opt-in-requires-exact-ack', /const ACK = 'I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN'/.test(optinSrc) &&
      /const FLAG = 'LOCALBRIDGE_WORKER_BACKEND'/.test(optinSrc) &&
      /if \(flag !== '1'\) throw refusal\('WORKER_BACKEND_OPT_IN_FLAG_INVALID'\)/.test(optinSrc) &&
      /env\.LOCALBRIDGE_WORKER_BACKEND_ACK !== ACK/.test(optinSrc) &&
      /WORKER_BACKEND_OPT_IN_FIELD_INVALID/.test(optinSrc)],
    ['fail-closed-no-silent-fallback', /WORKER_BACKEND_ATTACH_FAILED/.test(optinSrc) &&
      /attachPrototypeBackend/.test(optinSrc) &&
      !/catch[^\n]*\{\s*return null/.test(optinSrc) &&
      /commandBackend \|\| new Jobs\(/.test(serverSrc)],
    ['public-modes-mutually-exclusive', /WORKER_BACKEND_PUBLIC_REFUSED/.test(bridgeSrc) &&
      /WORKER_BACKEND_PUBLIC_GUARD_REFUSED/.test(serverSrc) &&
      /public modes refused/.test(lbSrc)],
    ['default-path-unchanged', /commandBackend = null/.test(serverSrc) &&
      /commandBackend = null/.test(bridgeSrc) &&
      /LOCALBRIDGE_WORKER_BACKEND:-\}" = "1"/.test(lbSrc) &&
      /LOCALBRIDGE_WORKER_BACKEND_ACK/.test(lbSrc) &&
      /appOptions/.test(serverSrc)],
    ['admission-semantics-unchanged', /admitted: false, deploymentReady: false/.test(terminalSrc) &&
      /admitted: z\.literal\(false\)/.test(reviewSrc) &&
      /productionEntrySelected: false/.test(wiringScript) &&
      /productionEntrySelected: false/.test(baselineScript)],
    ['injected-regressions', /start\(\) with a real opt-in backend serves MCP through the Worker, not ordinary Jobs/.test(optinTest) &&
      /it never silently falls back to Jobs/.test(optinTest) &&
      /an attach failure is a refusal, never an ordinary-Jobs fallback/.test(optinTest) &&
      /appOptions reproduces the original ordinary-Jobs arguments byte for byte/.test(optinTest) &&
      /the opt-in ACK is exact and every opt-in field is in the lb allow-list/.test(optinTest)]
  ]);
  const missingOptinGates = optinMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('entry-worker-optin-gates', missingOptinGates.length === 0,
    missingOptinGates.join(', ') || 'none');

  // 2026-11-19 user ruling on release scope: formalize the -dev version, keep
  // the repository private, exclude historical evidence/review material, and do
  // NOT publish until the Worker feature is complete AND a ChatGPT-plugin /
  // custom-MCP integration test confirms everything works. Publishing is a
  // separate user decision, never implied by a commit or by a green audit.
  const publicMarks = Object.freeze([
    ['version-formalized', /"version": "0\.5\.2"/.test(packageJson) &&
      !/"version": "0\.5\.2-dev"/.test(packageJson) &&
      /const VERSION = '0\.5\.2';/.test(serverSrc)],
    ['repository-stays-private', /"private": true/.test(packageJson) &&
      /暂不公开仓库/.test(plan) && /private: true/.test(checklist)],
    ['preconditions-recorded', /公开仓库前置条件/.test(checklist) &&
      /Worker 服务功能开发完毕/.test(checklist) &&
      /ChatGPT 插件/.test(checklist) && /自定义 MCP/.test(checklist) &&
      /确认功能一切正常/.test(checklist)],
    ['review-material-excluded', /历史取证评审材料不纳入发布范围/.test(checklist) &&
      /排除清单/.test(checklist)],
    ['public-gate-permanently-blocking', /R6-public-repository-preconditions/.test(wiringScript) &&
      /D6/.test(wiringScript) && /blockingWhen: \(\) => true/.test(wiringScript) &&
      /both are product decisions/.test(wiringScript)],
    ['injected-regressions', /the public repository preconditions gate can be driven to a failure/.test(d1Test)]
  ]);
  const missingPublicGates = publicMarks.filter(([, ok]) => !ok).map(([name]) => name);
  add('public-repository-preconditions', missingPublicGates.length === 0,
    missingPublicGates.join(', ') || 'none');

  let status = '';
  try { status = await gitStatus(); } catch { status = ''; }
  const sourceChanges = String(status).split('\n').filter(l => l.trim())
    .map(l => l.slice(3).trim()).filter(p => p.startsWith('src/'));
  findings.sourceChanges = sourceChanges;
  add('no-production-source-changes', sourceChanges.length === 0, sourceChanges.length ? sourceChanges.join(', ') : 'none');

  return Object.freeze({ evidence: 'p2-phase-close-consistency-audit', ready: checks.every(c => c.passed),
    scope: 'P2 阶段性收尾与一致性审计', reviewOnly: true,
    sideEffects: Object.freeze({ fileWrites: 0, serviceActions: 0, configWrites: 0, gitMutations: 0,
      externalCommands: ['git status --porcelain'] }),
    executionAuthorized: false, deploymentReady: false, checks, findings });
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--audit')) {
    console.error('P2_AUDIT_OPTIONS_REFUSED: use --audit (default) only'); process.exitCode = 2;
  } else runP2ConsistencyAudit().then(result => {
    console.log(JSON.stringify(result, null, 2)); if (!result.ready) process.exitCode = 1;
  }).catch(() => { console.error('P2_AUDIT_UNAVAILABLE'); process.exitCode = 1; });
}
module.exports = { runP2ConsistencyAudit, extractLinks, currentSection, USER_DOCS, REVIEW_SCRIPTS, OVERCLAIMS };
