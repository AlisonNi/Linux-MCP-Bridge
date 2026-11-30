'use strict';
// M-P2-RELEASE-GATE-CHAIN-01. READ ONLY gate chain from the current state to
// "wire the production entry to the Worker backend" and "publish to GitHub".
// Both goals are explicitly NOT authorized here. This tool reads the real
// production sources, the ROLLOUT gate metadata, the release checklist and
// `git status --porcelain`, then states which gates still block and exactly
// which decisions only the user can make.
//
// A cleared technical gate is NOT an authorization. releaseAuthorized,
// executionAuthorized, implementationAuthorized, productionEntrySelected,
// deploymentReady and admitted are always false in every report.
// productionEntryWired became true in M-P2-ENTRY-WORKER-OPTIN-01: an explicit
// opt-in path now exists in all three production entries. It is derived from the
// real sources, never asserted, and it does NOT mean the default was switched.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const ROOT = path.resolve(__dirname, '..');

const EVIDENCE = 'entry-wiring-readiness-check';
const BOUNDARY = Object.freeze({ releaseAuthorized: false,
  executionAuthorized: false, implementationAuthorized: false, deploymentReady: false,
  admitted: false, c1c4EvidenceClaimed: false, backendSwitched: false,
  productionEntrySelected: false });
const OPTIN_ACK = 'I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN';

const DECISION_POINTS = Object.freeze([
  Object.freeze({ id: 'D1', requiresUserDecision: true, granted: true, reusableAuthorization: false,
    subject: '解除 M-P2-NATIVE-PRODUCT-PAIR-PREP-01 的 BLOCKED 裁定并点名授权 C1–C4 真实产品组合取证（真实 unit、隔离边界、失败回退）',
    verification: '用户 2026-11-19 已点名 D1 并完成一次取证；不构成任何新的真实运行授权' }),
  Object.freeze({ id: 'D2', requiresUserDecision: true, granted: true,
    subject: '批准生产入口显式 opt-in 接 Worker 后端（scripts/lb → src/bridge.cjs → src/server.cjs），默认仍普通 Jobs',
    verification: '用户 2026-11-19 点名授权 D2；已由 M-P2-ENTRY-WORKER-OPTIN-01 实施并回归。不改 51 秒窗口、allowStop、准入字段' }),
  Object.freeze({ id: 'D3', requiresUserDecision: true, granted: true,
    subject: '决定未提交 src/ 文件的取舍，并明确是否解除 no-production-source-changes「保留红色、未提交 Git、未改判定规则」裁定',
    verification: '用户 2026-11-19 点名授权 D3 并随后明确解除裁定；7 个 src/ 变更全部登记归因并已获准提交，判定规则未改' }),
  Object.freeze({ id: 'D4', requiresUserDecision: true, granted: true,
    subject: '授权本地 Git 提交与发布范围（版本正式化、历史取证评审材料不纳入）；推送到 origin 仍需单独点名授权',
    verification: '用户 2026-11-19 明确「可以解除既有裁定、允许提交」；本批只做本地提交，未推送' }),
  Object.freeze({ id: 'D5', requiresUserDecision: true,
    subject: '授权 M-P2-ROLLOUT-01 / P3 实施与公网入口联调（当前 GATES 中两者均 blocking、P3 排在 P2 之后）',
    verification: '用户对 ROLLOUT 实施与公网窗口的单独授权' }),
  Object.freeze({ id: 'D6', requiresUserDecision: true,
    subject: '公开仓库：必须等生产入口 Worker 服务功能开发完毕、经 ChatGPT 插件接入自定义 MCP 服务测试并确认功能一切正常后，由用户单独授权',
    verification: '用户明确的三项前置条件全部完成并经用户点名确认；在此之前 private: true 不变' })
]);

const FILES = Object.freeze(['scripts/lb', 'src/bridge.cjs', 'src/server.cjs',
  'src/worker-terminal.cjs', 'src/worker-terminal-review.cjs', 'src/worker-native-product.cjs',
  'src/worker-backend-optin.cjs', 'scripts/rollout-design-review.cjs', 'docs/RELEASE_CHECKLIST.md',
  'scripts/p2-consistency-audit.cjs']);
const str = (docs, file) => String(docs[file] || '');
const has = (docs, file, re) => re.test(str(docs, file));

const GATES = Object.freeze([
  Object.freeze({ id: 'W1-native-parent-milestone', scope: 'wiring', requiresUserDecision: true,
    description: 'M-P2-NATIVE-01 父里程碑在 ROLLOUT GATES 中仍 blocking',
    evidence: "scripts/rollout-design-review.cjs GATES 中 { id: 'M-P2-NATIVE-01', ..., blocking: true }",
    blockingWhen: docs => has(docs, 'scripts/rollout-design-review.cjs',
      /\{ id: 'M-P2-NATIVE-01'[\s\S]{0,400}?blocking: true/) }),
  Object.freeze({ id: 'W2-admission-locked-false', scope: 'wiring', requiresUserDecision: true,
    description: 'admitted / deploymentReady 被生产 summary() 与 review schema 锁为 false',
    evidence: 'src/worker-terminal.cjs summary(); src/worker-terminal-review.cjs z.literal(false)',
    blockingWhen: docs => has(docs, 'src/worker-terminal.cjs', /admitted: false, deploymentReady: false/) ||
      has(docs, 'src/worker-terminal-review.cjs', /admitted: z\.literal\(false\)/) }),
  Object.freeze({ id: 'W3-default-jobs-backend', scope: 'wiring', requiresUserDecision: false,
    description: '默认普通 Jobs 是必须保持的不变式；它存在时本项通过，缺失即阻塞，不把默认切换当作 Worker opt-in 的完成条件',
    evidence: 'src/server.cjs commandBackend || new Jobs(; src/worker-backend-optin.cjs resolveWorkerBackend(); scripts/lb LOCALBRIDGE_WORKER_BACKEND',
    blockingWhen: docs => !has(docs, 'src/server.cjs', /commandBackend \|\| new Jobs\(/) }),
  Object.freeze({ id: 'W4-native-factory-unwired', scope: 'wiring', requiresUserDecision: false,
    description: '历史 ID 保留；检查真实 opt-in 装配链是否存在。createNativeProduct() 返回 session 而非 Jobs backend，不能以入口无该工厂引用判定接线失败',
    evidence: 'src/worker-backend-optin.cjs resolveWorkerBackend; src/bridge.cjs resolver; src/server.cjs commandBackend; scripts/lb opt-in forwarding',
    blockingWhen: docs => !(has(docs, 'src/worker-backend-optin.cjs', /function resolveWorkerBackend/) &&
      has(docs, 'src/bridge.cjs', /resolveWorkerBackend/) &&
      has(docs, 'src/server.cjs', /commandBackend = null/) &&
      has(docs, 'scripts/lb', /LOCALBRIDGE_WORKER_BACKEND/)) }),
  Object.freeze({ id: 'W5-rollout-decision-record', scope: 'wiring', requiresUserDecision: true,
    description: 'ROLLOUT 决策记录 6 项全 false，backendSwitched / implementationAuthorized 均未授权',
    evidence: 'scripts/rollout-design-review.cjs buildDecisionRecord()',
    blockingWhen: docs => has(docs, 'scripts/rollout-design-review.cjs', /backendSwitched: false/) &&
      has(docs, 'scripts/rollout-design-review.cjs', /implementationAuthorized: false/) }),
  Object.freeze({ id: 'R1-worktree-clean', scope: 'release', requiresUserDecision: true,
    description: '发布前工作区应干净；是否存在未提交修改由本次 git status 派生',
    evidence: 'git status --porcelain',
    blockingWhen: (_docs, ctx) => ctx.porcelain.trim().length > 0 }),
  Object.freeze({ id: 'R2-audit-red', scope: 'release', requiresUserDecision: true,
    description: '按原审计规则检查本次未提交 src/；历史裁定已解除，不预设当前为红',
    evidence: 'scripts/p2-consistency-audit.cjs add(no-production-source-changes); git status src/',
    blockingWhen: (docs, ctx) => has(docs, 'scripts/p2-consistency-audit.cjs',
      /add\('no-production-source-changes'/) && ctx.srcChanges.length > 0 }),
  Object.freeze({ id: 'R3-release-result-current', scope: 'release', requiresUserDecision: false,
    description: '发布清单的 AUTO-RESULT 必须是本次执行结果，而不是历史快照',
    evidence: 'docs/RELEASE_CHECKLIST.md 最近一次结果',
    blockingWhen: docs => has(docs, 'docs/RELEASE_CHECKLIST.md',
      /LocalBridge release check 20261008-155744/) }),
  Object.freeze({ id: 'R4-p2-release-gates-recorded', scope: 'release', requiresUserDecision: false,
    description: '发布清单必须显式记录 P2 阶段的接线状态、既有红与授权门槛',
    evidence: 'docs/RELEASE_CHECKLIST.md 第四节',
    blockingWhen: docs => !has(docs, 'docs/RELEASE_CHECKLIST.md',
      /P2 阶段接线与发布门槛/) }),
  Object.freeze({ id: 'R5-git-push-authorization', scope: 'release', requiresUserDecision: true,
    description: 'Git 提交与推送到 origin 必须由用户点名授权，恒定阻塞直到明确授权',
    evidence: 'PROJECT_PLAN.md 操作边界；AGENTS.md 第 7 节',
    blockingWhen: () => true }),
  Object.freeze({ id: 'R6-public-repository-preconditions', scope: 'release', requiresUserDecision: true,
    description: '公开仓库恒定阻塞：须先完成生产入口 Worker 服务功能开发，再经 ChatGPT 插件接入自定义 MCP 服务测试并确认功能一切正常，最后由用户单独授权；private: true 不变',
    evidence: '用户 2026-11-19 发布范围裁定；docs/RELEASE_CHECKLIST.md 公开仓库前置条件；package.json private: true',
    blockingWhen: () => true }),
  Object.freeze({ id: 'W6-optin-safety-invariants', scope: 'wiring', requiresUserDecision: false,
    description: 'opt-in 接线的安全不变式必须齐全：精确 ACK、失败关闭不静默回退、公网互斥、lb 白名单透传',
    evidence: 'src/worker-backend-optin.cjs ACK/resolveWorkerBackend(); src/bridge.cjs WORKER_BACKEND_PUBLIC_REFUSED; src/server.cjs WORKER_BACKEND_PUBLIC_GUARD_REFUSED; scripts/lb 白名单',
    blockingWhen: docs => !(has(docs, 'src/worker-backend-optin.cjs', new RegExp(OPTIN_ACK)) &&
      has(docs, 'src/worker-backend-optin.cjs', /function resolveWorkerBackend/) &&
      has(docs, 'src/worker-backend-optin.cjs', /WORKER_BACKEND_ATTACH_FAILED/) &&
      has(docs, 'src/worker-backend-optin.cjs', /attachPrototypeBackend/) &&
      has(docs, 'src/bridge.cjs', /WORKER_BACKEND_PUBLIC_REFUSED/) &&
      has(docs, 'src/server.cjs', /WORKER_BACKEND_PUBLIC_GUARD_REFUSED/) &&
      has(docs, 'scripts/lb', /LOCALBRIDGE_WORKER_BACKEND_ACK/)) })
]);

function parseSrcChanges(porcelain) {
  return String(porcelain).split(/\r?\n/).filter(line => line.trim())
    .map(line => line.slice(3).trim())
    .map(p => p.includes(' -> ') ? p.split(' -> ').pop().trim() : p)
    .filter(p => p.startsWith('src/'));
}

function plan() {
  return Object.freeze({ evidence: EVIDENCE, status: 'plan', readOnly: true, reviewOnly: true,
    ...BOUNDARY, requiresExplicitUserAuthorization: true,
    usage: 'node scripts/entry-wiring-readiness-check.cjs [--plan | --check]',
    note: 'Default --plan reads nothing. --check reads ten repository files and one read-only git status. A cleared technical gate is NOT an authorization; every decision point still requires an explicit user decision.',
    wiringGates: Object.freeze(GATES.filter(g => g.scope === 'wiring').map(g => g.id)),
    releaseGates: Object.freeze(GATES.filter(g => g.scope === 'release').map(g => g.id)),
    decisionPoints: DECISION_POINTS,
    forbidden: Object.freeze(['--run', '--fix', 'file writes', 'Git add/commit/push',
      'backend switching', 'systemctl actions', 'config changes']),
    sideEffects: Object.freeze({ fileWrites: 0, gitMutations: 0, unitActions: 0,
      configWrites: 0, externalCommands: Object.freeze(['git status --porcelain']) }) });
}

function refused(reason) {
  return Object.freeze({ evidence: EVIDENCE, status: 'refused', readOnly: true, ...BOUNDARY,
    requiresExplicitUserAuthorization: true, reason,
    gates: Object.freeze([]), decisionPoints: DECISION_POINTS });
}

const defaultGitStatus = async () =>
  (await execute('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' })).stdout;

async function verify({ gitStatus = defaultGitStatus,
  readText = relative => fs.readFile(path.join(ROOT, relative), 'utf8') } = {}) {
  let porcelain;
  try { porcelain = await gitStatus(); } catch { return refused('GIT_STATUS_UNAVAILABLE'); }
  if (typeof porcelain !== 'string') return refused('GIT_STATUS_INVALID');
  const docs = {};
  for (const file of FILES) {
    try { docs[file] = await readText(file); } catch { return refused('GATE_SOURCES_UNAVAILABLE'); }
  }
  const ctx = Object.freeze({ porcelain, srcChanges: Object.freeze(parseSrcChanges(porcelain)) });
  const gates = GATES.map(g => Object.freeze({ id: g.id, scope: g.scope,
    state: g.blockingWhen(docs, ctx) ? 'blocking' : 'cleared',
    description: g.description, evidence: g.evidence,
    requiresUserDecision: g.requiresUserDecision }));
  const blocking = gates.filter(g => g.state === 'blocking');
  // The Git-authorization and public-repository gates can never be cleared by
  // code: both are product decisions, not technical readiness. Even with every
  // other gate cleared, releaseAuthorized=false and requiresExplicitUserAuthorization=true.
  const technicalBlocking = blocking.filter(g =>
    g.id !== 'R5-git-push-authorization' && g.id !== 'R6-public-repository-preconditions');
  // Derived from the real sources, never asserted: the opt-in path must exist in
  // all three production entries. Wired !== selected; the default stays Jobs.
  const productionEntryWired = has(docs, 'src/worker-backend-optin.cjs', /function resolveWorkerBackend/) &&
    has(docs, 'src/bridge.cjs', /resolveWorkerBackend/) &&
    has(docs, 'src/server.cjs', /commandBackend = null/) &&
    has(docs, 'scripts/lb', /LOCALBRIDGE_WORKER_BACKEND/);
  return Object.freeze({ evidence: EVIDENCE,
    status: technicalBlocking.length === 0 ? 'technically-ready' : 'blocked',
    readOnly: true, reviewOnly: true, ...BOUNDARY, productionEntryWired,
    requiresExplicitUserAuthorization: true,
    gateCount: gates.length, blockingCount: blocking.length,
    technicalBlockingCount: technicalBlocking.length,
    blockingGates: Object.freeze(blocking.map(g => g.id)),
    gates: Object.freeze(gates),
    sourceChangeCount: ctx.srcChanges.length,
    sourceChanges: ctx.srcChanges,
    decisionPoints: DECISION_POINTS,
    gaps: Object.freeze([
      'C1-C4 positive and bounded C5/C6 real product-combination evidence is obtained; remaining negative scenarios, admission design and full independent acceptance are incomplete. Deadline-tamper E2 stays unverified; see PROJECT_PLAN.md section 1.11.',
      'The default production entry stays on ordinary Jobs; the Worker path is opt-in only and deploymentReady stays false.',
      'createNativeProduct() has an explicitly enabled private original-owner maintenance API/CLI and original-session host lifecycle under the approved local-development exception. Its session is still not a Jobs-compatible backend; everyday start-stop integration and full native lifecycle acceptance remain separate from attachPrototypeBackend() opt-in wiring.',
      'The historical seven src/ edits reached a committed checkpoint; current R1/R2 are derived from this worktree, including newer uncommitted src/ changes. No audit rule is relaxed and no new Git operation is authorized.',
      'The repository stays private: Worker feature completion plus a ChatGPT-plugin/custom-MCP integration test with all functions confirmed working must precede any public-repo decision.',
      'The latest serial release baseline remains 1988/1991 with RESULT: FAIL; targeted passes, classification or attribution do not replace it.',
      'A technically-ready gate never grants Git, backend-switch, ROLLOUT, public-repository or public-window authorization.'
    ]),
    sideEffects: Object.freeze({ fileWrites: 0, gitMutations: 0, unitActions: 0,
      configWrites: 0, externalCommands: Object.freeze(['git status --porcelain']) }) });
}

function main(args = process.argv.slice(2)) {
  if (args.length === 0 || (args.length === 1 && args[0] === '--plan')) return Promise.resolve(plan());
  if (args.length === 1 && args[0] === '--check') return verify();
  return Promise.resolve(refused('GATE_OPTIONS_REFUSED'));
}

if (require.main === module) {
  main().then(report => {
    console.log(JSON.stringify(report, null, 2));
    if (report.status === 'refused') process.exitCode = 2;
  }).catch(() => { console.error('ENTRY_WIRING_READINESS_UNAVAILABLE'); process.exitCode = 1; });
}

module.exports = { EVIDENCE, BOUNDARY, DECISION_POINTS, GATES, FILES,
  plan, refused, parseSrcChanges, verify, main };
