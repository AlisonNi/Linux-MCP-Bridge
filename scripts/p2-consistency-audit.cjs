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
  { file: 'scripts/worker-deployment-check.cjs', modes: ['--check'] },
  { file: 'scripts/rollout-design-review.cjs', modes: ['--plan', '--decision', '--check'] }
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
