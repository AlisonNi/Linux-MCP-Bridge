'use strict';
// M-P2-ROLLOUT-01 design review material and read-only readiness preflight.
// This tool NEVER switches a backend, installs a unit, opens public access,
// enables linger, changes production time constants or performs Git actions.
// There is deliberately no --run and no acknowledgement: review only.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const ROOT = path.resolve(__dirname, '..');
const STATE_ROOT = path.join(os.homedir(), '.local/state/localbridge-linux');
const PRODUCTION_UNITS = ['localbridge.service', 'localbridge-tailscaled.service'];
const LAB_PREFIXES = ['lb-realunit-', 'lb-realpair-', 'lb-realmatrix-', 'lb-realtriple-',
  'localbridge-worker-v2-', 'localbridge-controller-v2-', 'localbridge-guard-v2-'];
const REVIEW_SOURCES = ['scripts/lb', 'src/bridge.cjs', 'src/server.cjs', 'src/setup.cjs',
  'src/funnel.cjs', 'scripts/worker-deployment-check.cjs', 'scripts/c3b-window-plan.cjs',
  'scripts/real-unit-triple-check.cjs', 'docs/CHATGPT_ARENA_MCP.md', 'docs/ARENA_QUICKSTART.md',
  'PROJECT_PLAN.md'];
const DEPLOYMENT_SOURCES = ['src/worker-launch.cjs', 'src/worker-product.cjs',
  'src/worker-readiness.cjs', 'src/ready-transport.cjs', 'scripts/c3b-window-plan.cjs'];
const GATES = Object.freeze([
  { id: 'M-P2-PRODUCT-03', name: '本机产品组合闭环', status: '本机实验已完成（历史证据）',
    source: 'PROJECT_PLAN.md § 3；docs/WORKER_PRODUCT_CONTRACT.md § 8 A/B 层',
    evidenceTier: 'WPC-ACC-A1..A5 + WPC-ACC-B1..B7（本机/生产现成能力；不得标为真实原生验收）' },
  { id: 'M-P2-NATIVE-01', name: '真实受管进程验收', status: '父里程碑未完成；已有真实组合取证，剩余缺口已复核',
    source: 'PROJECT_PLAN.md § 1.11；docs/NATIVE_ACCEPTANCE_REVIEW_2026-11-27.md；docs/WORKER_PRODUCT_CONTRACT.md § 8 C 层',
    blocking: true,
    evidenceTier: 'WPC-ACC-C1..C6（C 层原生证据；lab 证据不得升格，A/B 层不得替代）',
    reason: 'C1–C4 正向真实产品组合与 C5/C6 限定场景证据已取得；剩余身份/失败异常、准入设计及完整独立验收未完成，51 秒内最坏失败收尾尚未证明。截止篡改 E2 unverified 不补成功；admitted=false。两个 submitter 均保留 --collect；60/70 秒为上限而非必耗时，原生 stopTerminal 不依赖 allowStop；N4 方向性裁定已记录（A+C、拒绝 B，见归档 N8），N4-D 仅为当前临时冻结执行状态。完整 C3-B 未执行、未授权。' },
  { id: 'M-P2-ROLLOUT-01', name: '日常入口与客户端验收', status: '完整原生 ROLLOUT 实施未授权；D2 受限本地开发例外已批准',
    source: 'PROJECT_PLAN.md § 1.6、1.13；docs/WORKER_PRODUCT_CONTRACT.md § 8 D 层',
    blocking: true,
    evidenceTier: 'WPC-ACC-D1..D5（D 层入口与客户端；不得由 A/B/C 层替代）',
    reason: 'local-only 原型入口、阶段 C 网页、原 owner 私有维护 API/CLI 及显式宿主生命周期已有成果；D2 局部代码/替身验证例外已获批准，不能替代日常启停入口、双隧道及完整客户端验收。普通 Jobs 默认与 deploymentReady=false 不变；新的真实 unit、公网窗口及完整原生 ROLLOUT 实施仍须单独授权。' },
  { id: 'P3', name: '设备只读观测与任务记录', status: '排在 P2 之后，不抢先实施',
    source: 'PROJECT_PLAN.md § 3；docs/WORKER_PRODUCT_CONTRACT.md § 8.1',
    evidenceTier: 'WPC 验收矩阵范围外；依赖全部门槛完成与独立复核' }
]);

function buildDecisionRecord() {
  return Object.freeze({
    evidence: 'rollout-design-decision-record', recordedOn: '2026-11-10',
    source: '用户 2026-11-10 明确选择：不执行完整 C3-B、不修改生产时间常量、不开启 allowStop=true，优先转向 M-P2-ROLLOUT-01 设计评审。',
    rationale: '风险与开发收益之间更合理的选择。',
    decisions: Object.freeze({
      completeC3BWindowExecuted: false,
      absoluteWindowRaisedBeyond51s: false,
      productionTimeConstantsChanged: false,
      allowStopEnabled: false,
      fixedNameUnitsWithoutCollectAllowed: false,
      backendSwitched: false
    }),
    chosen: 'M-P2-ROLLOUT-01 设计评审（仍不切换正式后端）',
    consequences: [
      '完整 C3-B 三角色产品组合验收保持未授权、未执行，51 秒绝对上限不变。',
      '既有隔离验收成果（单/双/三 unit、五场景停止矩阵）维持有效，不作为产品组合验收的替代结论。',
      'M-P2-NATIVE-01 父里程碑仍未完成，因此 ROLLOUT 不得进入实施阶段。',
      'deploymentReady 保持 false；P3 仍排在 P2 之后。',
      '后续任何真实 unit/公网/开机自启操作仍需点名命令、隔离范围、失败冻结与回退的单独授权。'
    ],
    reviewOnly: true, executionAuthorized: false, implementationAuthorized: false, deploymentReady: false
  });
}

function buildRolloutDesignReview() {
  return Object.freeze({
    evidence: 'rollout-design-review', milestone: 'M-P2-ROLLOUT-01',
    status: 'design-review-only-not-authorized',
    purpose: '评审把已验收的 worker 组合显式接入普通启动/停止与两类隧道路径的设计，不实施、不切换正式后端。',
    objective: '显式接入普通启动/停止和两类隧道路径，保持普通 Jobs 默认；由真实 ChatGPT/Arena 完成长 job 交接/恢复、错误后查询和到期/撤销，并核对外网关闭。验收通过后才把 worker 列入正常可选功能；长期稳定性证据充分后另评估默认采用。',
    objectiveSource: 'PROJECT_PLAN.md § 3；docs/WORKER_PRODUCT_CONTRACT.md § 8 D 层',
    reviewOnly: true, executionAuthorized: false, implementationAuthorized: false,
    backendSwitched: false, deploymentReady: false, publicAccess: false,
    lingerChanged: false, productionUnitsChanged: false, gitOperations: false,
    decision: buildDecisionRecord(),
    localDevelopmentException: Object.freeze({ recordedOn: '2026-11-27', userChoice: 1,
      scope: 'D2 original-owner private maintenance entry; code development and injected-manager local tests only',
      codeAndInjectedTestsAuthorized: true, realUnitExecutionAuthorized: false, publicAccessAuthorized: false,
      nativeAdmissionGranted: false, fullRolloutImplementationAuthorized: false }),
    gates: GATES,
    nonGoals: [
      '不执行完整 C3-B 三角色真实窗口，不放宽 51 秒绝对上限。',
      '不修改生产时间常量、不开启 allowStop=true、不使用固定名 unit、不移除两个 submitter 已有的 --collect；历史 C3-B「无 --collect 窗口」禁令保持，代码层改造不构成真实窗口授权。',
      '不切换正式后端、不改变普通 Jobs 默认、不把 worker 变成默认后端。',
      '不安装持久 unit、不写 ~/.config/systemd/user/localbridge.service、不启用 linger、不开公网。',
      '不做真实 ChatGPT/Arena 实网联调，不做硬件/设备操作，不提交 Git。'
    ],
    inventory: Object.freeze({
      available: [
        { item: '生产控制入口', source: 'scripts/lb:158-191,238-268,288-315', note: 'start/stop/restart/panic/status/maintenance；write_unit 的 ExecStart=node src/bridge.cjs，无 [Install] 段。' },
        { item: '生产后台服务', source: 'src/bridge.cjs:46-127', note: 'runBridge、PUBLIC_ACK 门禁、assertPublicReady、bridge-status.json、到期停机。' },
        { item: 'loopback 开发入口', source: 'src/server.cjs:229-265', note: 'createApp 默认普通 Jobs；worker 后端仅显式注入且受 WORKER_BACKEND_OPT_IN_INVALID 校验；带 Origin 的浏览器请求一律 403。' },
        { item: '两类隧道路径', source: 'scripts/lb:52-79,99-118；src/funnel.cjs:61,98,167,278', note: '--named 与 --funnel；Funnel.close 做规则撤销验证并释放租约。' },
        { item: '配置与失效可见性', source: 'src/setup.cjs CLI action dispatch（list / unreachable / 管理分支）；scripts/lb unreachable', note: '工作区管理包含写入分支；list / unreachable 为只读清点与失效报告。' },
        { item: '隔离验收成果', source: 'scripts/real-unit-{check,pair-check,matrix-check,triple-check}.cjs；scripts/c3b-window-plan.cjs', note: '单/双/三 UUID transient unit 真实身份与 READY、五场景停止矩阵、--assess 冲突评估。' },
        { item: '客户端材料（未上线）', source: 'scripts/arena-mcp.py；docs/CHATGPT_ARENA_MCP.md；docs/ARENA_QUICKSTART.md', note: '纯标准库工具级原型与接入说明；网页客户端仍需单独验证。' }
      ],
      missing: [
        'M-P2-NATIVE-01 未完成：已有真实身份/READY/退出与限定 C5/C6 证据，剩余异常、准入设计与完整独立验收仍缺。',
        '生产入口已有 local-only Worker 原型 opt-in，原生 owner session 已有显式私有维护入口与原宿主生命周期接线；它仍不是 Jobs-compatible backend，日常启停入口与完整原生验收未完成，默认普通 Jobs。',
        '两类隧道路径下 worker 组合的生命周期与外网关闭核对均未验证。',
        '阶段 C 已有真实 ChatGPT 网页原型证据与 F5 核心结果；F5 两项中间态证据、原生组合与 Arena 的完整客户端验收仍缺。',
        '「正常可选功能」的准入条件与长期稳定性证据未定义、未收集。'
      ]
    }),
    interfaces: [
      { layer: 'CLI / unit 模板', file: 'scripts/lb', anchor: 'write_unit, start, stop, restart, panic',
        change: '复用已交付的 local-only 原型显式 opt-in；原生 owner 启停/维护接线另行评审，默认路径与 unit 模板保持原样，不新增 [Install]。' },
      { layer: '后台服务', file: 'src/bridge.cjs', anchor: 'runBridge, PUBLIC_ACK, assertPublicReady',
        change: '在 opt-in 开启且前置门槛满足时选择已验收组合；ACK 与公网预检顺序不变。' },
      { layer: '请求入口', file: 'src/server.cjs', anchor: 'createApp(commandBackend)',
        change: '沿用显式注入与 WORKER_BACKEND_OPT_IN_INVALID 校验，不改默认 commandBackend=null。' },
      { layer: '隧道路径', file: 'src/funnel.cjs / scripts/lb', anchor: 'Funnel.prepare/start/close, --named, --funnel',
        change: '两条路径都保留规则撤销验证、租约释放与外网关闭核对。' },
      { layer: '客户端', file: 'scripts/arena-mcp.py / docs/*', anchor: 'MCP Streamable HTTP 初始化与同 jobId 查询',
        change: '联调时验证重新 initialize 后仍能查询原 jobId，不承诺旧会话自动延续。' }
    ],
    phases: [
      { id: 'S0', name: '前置门槛', blockedBy: 'M-P2-NATIVE-01 未完成', entryCondition: 'M-P2-NATIVE-01 完成并经独立证据复核',
        exitEvidence: '真实 unit/InvocationID/cgroup/READY/清理证据齐全且复核通过', rollback: '不满足则维持设计评审状态，不进入 S1。' },
      { id: 'S1', name: '显式可选开关设计', entryCondition: 'S0 通过 + 单独授权书点名命令、隔离范围、失败冻结与回退',
        exitEvidence: 'opt-in 关闭时行为与现状逐项一致；开启时仍不改变默认后端', rollback: '移除开关，恢复普通 Jobs 单一路径。' },
      { id: 'S2', name: '普通启停接线', entryCondition: 'S1 通过',
        exitEvidence: 'start/stop/restart/panic/maintenance 下的 owner 绑定、截止、失败冻结与有界清理回归通过',
        rollback: '按 InvocationID/MainPID 只停本次 generation，不按裸 unit 名批量清理。' },
      { id: 'S3', name: '两类隧道路径', entryCondition: 'S2 通过 + 公网单独授权',
        exitEvidence: '--named/--funnel 均通过 PUBLIC_ACK 与 assertPublicReady，退出后规则/端口/租约无残留且外网关闭',
        rollback: '撤销本次创建的规则与租约，不触碰 Tailscale 身份、业务 unit 与全局配置。' },
      { id: 'S4', name: '真实客户端联调', entryCondition: 'S3 通过',
        exitEvidence: '真实 ChatGPT/Arena 长 job 交接/恢复、错误后查询、到期/撤销与外网关闭核对的证据 + 独立复核',
        rollback: '停止本次会话，保留私有证据，不自动重放或延长窗口。' },
      { id: 'S5', name: '准入决定', entryCondition: 'S0–S4 全部通过 + 长期稳定性证据充分',
        exitEvidence: '评审记录明确「正常可选功能」边界；改默认值另行评审',
        rollback: '维持显式可选，不改变普通 Jobs 默认。' }
    ],
    acceptance: [
      '普通 Jobs 仍是默认；worker 组合只能通过显式 opt-in 进入，且可一键回退。',
      '普通启动/停止与两类隧道两条路径都有真实证据，不是替身测试或只读快照。',
      '真实 ChatGPT/Arena 完成长 job 交接/恢复、错误后查询、到期/撤销，并核对外网关闭。',
      '退出后无遗留 unit、cgroup、私有 socket、隧道规则、端口或租约。',
      '独立复核确认 deploymentReady 的变更只在完成全部门槛后另行评审，不由本设计评审推导。'
    ],
    risks: [
      { id: 'default-backend-drift', risk: '默认后端被意外改成 worker 组合', mitigation: '保持 commandBackend=null 默认；双路径回归断言默认与普通 Jobs 一致。' },
      { id: 'public-exposure', risk: '公网被顺带打开或规则未撤销', mitigation: 'PUBLIC_ACK 与 assertPublicReady 顺序不变；Funnel.close 必须 cleanup.state=verified；联调后核对外网关闭。' },
      { id: 'persistence-creep', risk: '持久 unit / linger / 开机自启被顺带启用', mitigation: 'unit 模板无 [Install]；linger 只读；不写 ~/.config/systemd/user/localbridge.service。' },
      { id: 'wrong-generation-stop', risk: '按裸 unit 名停止了换代后的其他 generation', mitigation: '停机前重新读取 InvocationID/MainPID/ControlGroup，不匹配即冻结全部停止。' },
      { id: 'one-shot-state-residue', risk: 'O_EXCL 状态与租约残留', mitigation: '私有 700 fixture、digest 清单、失败冻结，未核实即保持 unverified。' },
      { id: 'session-continuity', risk: 'MCP 重启后旧会话被误认为可延续', mitigation: '客户端重新 initialize，按同 jobId 查询；不承诺旧 session 自动恢复。' },
      { id: 'authorization-creep', risk: '从本机授权推导出实机/公网/开机自启权限', mitigation: '每个真实操作单独授权；本设计评审 implementationAuthorized=false。' }
    ],
    verification: [
      'node scripts/rollout-design-review.cjs --decision 复核本轮用户决策记录。',
      'node scripts/rollout-design-review.cjs --check 做只读前置核验，输出不得包含任何变更性命令。',
      '门槛链、现状盘点与阶段拆分由 PROJECT_PLAN.md 与所列源码路径独立复核。'
    ],
    failureFreeze: [
      '任一阶段验收不通过即冻结后续阶段，只处理仍可核实的当前 generation。',
      '不可核实的清理保持 unverified 并记录在私有证据中，不自动公开暴露、重启、续期或重放。',
      '禁止按裸 unit 名批量清理，禁止结束该用户全部 node 进程。'
    ],
    forbidden: ['scripts/lb start|stop|restart|panic', 'daemon-reload', 'enable/disable', 'linger',
      'public/tunnel', '切换正式后端', '改变普通 Jobs 默认', '修改生产时间常量', 'allowStop=true',
      '完整 C3-B 三角色真实窗口', '安装持久 unit', 'business MCP/daemon/QA changes', 'Git operations'],
    unchanged: ['production src', 'localbridge.service', 'localbridge-tailscaled.service', 'public access',
      'linger', 'deploymentReady', '51s absolute window', 'M-P2-NATIVE-01'],
    nextBatch: 'S0 仍被 M-P2-NATIVE-01 阻塞；D2 受限本地代码开发/替身验证例外已获批准，完整 ROLLOUT 仍不进入实施阶段。'
  });
}

async function runRolloutReadinessCheck({ executeCommand = execute, env = process.env, platform = process.platform,
  stateRoot = STATE_ROOT, readSource = relative => fs.readFile(path.join(ROOT, relative), 'utf8') } = {}) {
  const checks = [], snapshot = { productionUnits: {}, sourceDigests: {} };
  const add = (name, passed, detail = null) => { checks.push({ name, passed: !!passed, ...(detail === null ? {} : { detail }) }); };
  const command = async (exe, args) => executeCommand(exe, args, { timeout: 10000, maxBuffer: 65536, encoding: 'utf8' });
  const parse = text => Object.fromEntries(String(text || '').trim().split('\n').filter(x => x.includes('=')).map(x => {
    const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)];
  }));
  const source = async relative => { try { return await readSource(relative); } catch { return null; } };
  add('platform-linux', platform === 'linux');
  let manager = '';
  try { const r = await command('systemctl', ['--user', 'show']); manager = r.stdout || ''; } catch { manager = ''; }
  add('user-manager-available', /^Version=\S+/m.test(manager));
  const uid = process.getuid?.();
  const runtimeDir = env.XDG_RUNTIME_DIR || '/run/user/' + uid;
  add('user-bus-present', !!env.DBUS_SESSION_BUS_ADDRESS && typeof runtimeDir === 'string' && runtimeDir.startsWith('/run/user/'));
  for (const unit of PRODUCTION_UNITS) {
    let text = '';
    try { const r = await command('systemctl', ['--user', 'show', unit, '-p', 'ActiveState', '-p', 'MainPID']); text = r.stdout || ''; }
    catch (error) { text = error?.stdout || ''; }
    snapshot.productionUnits[unit] = parse(text);
  }
  add('production-units-inactive', PRODUCTION_UNITS.every(u => {
    const s = snapshot.productionUnits[u];
    return s.ActiveState !== 'active' && s.MainPID !== undefined && Number(s.MainPID) === 0;
  }), PRODUCTION_UNITS.map(u => u + '=' + (snapshot.productionUnits[u].ActiveState || 'unknown')).join(', '));
  let unitList = '';
  try { const r = await command('systemctl', ['--user', 'list-units', '--all', '--no-legend', '--no-pager']); unitList = r.stdout || ''; }
  catch { unitList = ''; }
  const leftovers = unitList.split('\n').map(line => line.trim().split(/\s+/)[0]).filter(name => LAB_PREFIXES.some(p => name.startsWith(p)));
  snapshot.leftoverLabUnits = leftovers;
  add('no-leftover-lab-units', leftovers.length === 0, leftovers.length ? leftovers.join(', ') : 'none');
  let stateEntries = [];
  try { stateEntries = await fs.readdir(stateRoot); } catch { stateEntries = []; }
  const locks = stateEntries.filter(name => name === 'worker-lab' || name.endsWith('.lock') || name.endsWith('.lease'));
  snapshot.leftoverLocks = locks;
  add('no-leftover-state-locks', locks.length === 0, locks.length ? locks.join(', ') : 'none');
  add('public-ack-unset', !env.LOCALBRIDGE_PUBLIC_ACK, env.LOCALBRIDGE_PUBLIC_ACK ? 'set' : 'unset');
  const server = await source('src/server.cjs');
  add('default-jobs-backend', !!server && server.includes('commandBackend || new Jobs(') &&
    server.includes('WORKER_BACKEND_OPT_IN_INVALID'));
  const bridge = await source('src/bridge.cjs');
  add('public-ack-gate', !!bridge && bridge.includes('PUBLIC_ACK_REQUIRED') && bridge.includes('assertPublicReady'));
  let closed = true;
  for (const relative of DEPLOYMENT_SOURCES) {
    const text = await source(relative);
    if (!text || !text.includes('deploymentReady: false') || /deploymentReady\s*[:=]\s*true/.test(text)) { closed = false; break; }
  }
  add('deployment-ready-false', closed, DEPLOYMENT_SOURCES.length + ' sources');
  for (const relative of REVIEW_SOURCES) {
    try { snapshot.sourceDigests[relative] = crypto.createHash('sha256').update(await fs.readFile(path.join(ROOT, relative))).digest('hex'); }
    catch { snapshot.sourceDigests[relative] = null; }
  }
  add('source-digests-recorded', Object.keys(snapshot.sourceDigests).length === REVIEW_SOURCES.length &&
    Object.values(snapshot.sourceDigests).every(v => /^[a-f0-9]{64}$/.test(v || '')));
  return Object.freeze({ evidence: 'rollout-read-only-precheck', ready: checks.every(c => c.passed),
    reviewOnly: true, executionAuthorized: false, implementationAuthorized: false,
    deploymentReady: false, checks, snapshot });
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const mode = args[0];
  if ((!mode || mode === '--plan') && args.length <= 1) console.log(JSON.stringify(buildRolloutDesignReview(), null, 2));
  else if (mode === '--decision' && args.length === 1) console.log(JSON.stringify(buildDecisionRecord(), null, 2));
  else if (mode === '--check' && args.length === 1) runRolloutReadinessCheck().then(r => {
    console.log(JSON.stringify(r, null, 2)); if (!r.ready) process.exitCode = 1;
  }).catch(() => { console.error('ROLLOUT_REVIEW_PRECHECK_UNAVAILABLE'); process.exitCode = 1; });
  else { console.error('ROLLOUT_REVIEW_OPTIONS_REFUSED: use --plan, --decision or --check'); process.exitCode = 2; }
}
module.exports = { buildRolloutDesignReview, buildDecisionRecord, runRolloutReadinessCheck,
  GATES, REVIEW_SOURCES, DEPLOYMENT_SOURCES };
