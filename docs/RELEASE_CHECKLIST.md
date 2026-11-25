# 发布检查清单（LocalBridge Linux）

本清单用于判断板上 LocalBridge 是否可以发布或重新开放公网。**公网重启（`scripts/lb restart --public 2`）必须在下列自动检查全部通过之后进行。**

## 一、自动检查（在板子上本机 shell 执行，不要通过 MCP 执行）

原因：`bridge-check` 需要读取本机配置中的令牌，而 MCP 沙箱会隐藏这些文件，所以只能在本机运行。

```bash
cd ~/mcp/LocalBridge-Linux-RK3588
scripts/lb status                       # 确认服务在运行（bridge-check local 需要）
scripts/release-check.sh                # npm test → npm run check → bridge-check local
scripts/release-check.sh --with-desktop gedit   # 另加 desktop-check（需要图形会话，且 gedit 已打开、工作区 desktop=on）
```

- `bridge-check local` 会**故意留下**一个运行中的命令和一个逃逸进程，用于验证紧急停止。
- 随后执行：`scripts/lb panic`，再执行 `node scripts/bridge-check.cjs after-panic`，确认所有命令已被终止。
- `desktop-check` 运行期间不要操作板子的鼠标和键盘。
- 脚本会把每一步的结果、关键文件的 sha256 写入本文件下方的“最近一次结果”，并在 `~/.local/state/localbridge-linux/release-checks/` 保存完整报告。令牌（64 位十六进制串）会被遮蔽。

## 二、人工确认

- [ ] 已阅读 `BEGINNER_GUIDE.md`（仓库根目录），重启后的恢复步骤可以照做。
- [ ] 新添加的工作区默认值符合预期（启用、可写、commands 开启、shell 关闭即沙箱、桌面关闭）。
- [x] 隐藏文件规则已由用户确认：允许 `.git`，其余保护名称不变（见指南第四节）。
- [ ] 沙箱模式没有 bubblewrap 时，`run_command` 拒绝执行，远端 allowUnsandboxed 不能绕过；宿主模式只能由本机 shell=true 选择。

## 三、公网

- 公网模式示例为 2 小时（`--public 2`）；可选范围 1–72 小时（默认 12），到时间自动停止。
- 公网重启会改变隧道地址，Arena 网页端必须移除旧连接并添加新地址。
- 公网启动后可选执行 `node scripts/bridge-check.cjs public`。

## 四、P2 阶段接线与发布门槛（2026-11-18，2026-11-19 更新）

> 本节用于判断「把生产入口接 Worker 后端」与「发布到 GitHub」是否可执行。**当前结论：显式 opt-in 接线已完成、既有裁定已由用户解除并允许本地提交，但「默认切换后端」「推送到 origin」「公开仓库」三者仍不可执行**。`node scripts/entry-wiring-readiness-check.cjs --check` 会只读复核其状态；门槛「技术上通过」也不等于授权。**接线不等于默认选中**：`productionEntryWired=true`、`productionEntrySelected=false`。**暂不公开仓库**：`private: true` 保持不变。

- [x] **接线状态（D2 已授权执行）**：`scripts/lb` → `src/bridge.cjs` → `src/server.cjs` 已具备显式 opt-in 的 Worker 后端路径（`M-P2-ENTRY-WORKER-OPTIN-01`），**默认仍普通 Jobs**。必须同时设置 `LOCALBRIDGE_WORKER_BACKEND=1`、精确 ACK `I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN` 与四个必填字段（config / socket / runtimeId / until）才生效；`src/worker-backend-optin.cjs` 做绝对规范化路径、socket 同目录、UUID 身份、`until` ≤30 分钟与 ≤60 秒 reserve 校验，字段不合格抛 `WORKER_BACKEND_OPT_IN_*`、attach 失败抛 `WORKER_BACKEND_ATTACH_FAILED`，**失败关闭、绝不静默回退普通 Jobs**。`scripts/lb write_unit` 按白名单透传 7 个变量；未 opt-in 时生成的 unit 与原来字节一致。与公网窗口 / 短期公网只读 guard 组合分别由 `WORKER_BACKEND_PUBLIC_REFUSED` / `WORKER_BACKEND_PUBLIC_GUARD_REFUSED` 拒绝。**`createNativeProduct()` 在三个生产入口仍零引用**（其 session 不是 `Jobs` 兼容 backend），接线对象是 `attachPrototypeBackend()`；`deploymentReady: false, experimental: true` 未变。不得以静态接线、环境变量或临时 patch 绕过 `WORKER_BACKEND_OPT_IN_INVALID` 校验。
- [ ] **准入字段**：`src/worker-terminal.cjs` 的 `summary()` 与 `src/worker-terminal-review.cjs` 的 schema 仍把 `admitted` / `deploymentReady` 锁为 `false`。2026-11-19 已取得一次 C1–C4 真实产品组合原始证据（`ntr-b9a8cbb80915`，`verified` 9/9、独立复核 19/19），但**不构成验收通过或 C2 准入结论**；`admitted=true` 实机、`unit-retained` / `ActiveState=failed` / 换代混淆实机分支、C5/C6 均未取得；51 秒绝对窗口与 `allowStop=false` 未改。
- [ ] **ROLLOUT GATES**：`M-P2-NATIVE-01`、`M-P2-ROLLOUT-01` 均 `blocking: true`，P3 排在 P2 之后；`buildDecisionRecord()` 的 `backendSwitched`、`implementationAuthorized` 等 6 项均为 `false`。门槛链 W3「默认仍普通 Jobs」仍 `blocking`（默认切换未授权），W6「opt-in 安全不变式」为 `cleared`；新增 R6「公开仓库前置条件」与 R5 同属恒定阻塞，共 12 条门槛、`status=blocked`，R1/R2 在提交后转为 cleared。
- [x] **工作区与既有红（裁定已解除）**：用户 2026-11-19 明确「可以解除既有裁定、允许提交」，D4 与 D3 的冲突已化解。7 个 `src/` 变更（4 个历史授权 + 3 个接线批次）按显式白名单做**本地提交**，`git status --porcelain` 不再列出 `src/`，`no-production-source-changes` 因此变绿。**判定规则未改**：`sourceChanges.length === 0` 与 `git status --porcelain` 取数原样保留，变绿是工作区干净的自然结果，不是刷绿。`scripts/source-change-baseline-check.cjs --baseline` 的 7 项基线转为历史归档（`rulingLifted=true`、`auditRedRemains=false`、`baselineAbsentFromWorkingTree.length=7`），任何新出现的未登记 `src/` 改动仍报 `unattributed`。**推送到 `origin` 仍需单独点名授权，本批未推送**。
- [ ] **全量测试**：默认并发 `npm test` 仍有红（IDE 删除保护、并发时序）；`scripts/test-fluctuation-inventory-check.cjs --inventory <log>` 只做分类，**分类不等于通过**；发布前必须有一次可核对的干净结果。本批 `npm run check`（168 项）、`git diff --check`、IDE 诊断 0 项、定向回归 **97/97**、审计 **29/29**（`exit=0`，上一批既有 CLI 红随之自然消失，未改测试或判定规则）。另修复上一批新建 `src/worker-backend-optin.cjs` 的 `664` 组可写权限（触发 `PUBLIC_UNTRUSTED_PATH`），改为 `600` 后相关 5 个测试文件 **72/72** 通过。但默认并发全量 `npm test` 仍 `exit=124`（600 秒超时）：日志错误仅 85 处 IDE `SAFE_DELETE_BULK_CONFIRM_REQUIRED` + 10 处上述已修复的权限问题，无其他未解释失败；分类器因日志无总计行返回 `INVENTORY_TOTALS_INCONSISTENT`。把 125 个文件分 5 批重试也未获得完整总计（后三批受单批时限截断）。**未宣称通过**，`testsPassed=false` 保持。
- [ ] **AUTO-RESULT 时点**：下方「最近一次结果」是 `2026-10-08 15:57:44`、69 项测试的历史快照，**不是当前结果**；发布前必须重新执行 `scripts/release-check.sh` 并让脚本写入本次结果。
- [x] **发布范围（D4 已裁定）**：`package.json` 已由 `0.5.2-dev` 正式化为 `0.5.2`（同步 `src/server.cjs` 与 `src/atspi_helper.py` 的运行时 `VERSION`）；`private: true` 保持不变；远端 `origin` = `git@github.com:AlisonNi/Linux-Bridge-RK3588.git`、分支 `codex/tailscale-funnel-readiness`，本批**只做本地提交、未推送**，也未从 Git 侧核实远端可见性。**用户裁定：历史取证评审材料不纳入发布范围**。
  - **排除清单**：`docs/C3B_DECISION_REVIEW_PROMPT.md`、`docs/DUAL_AGENT_REVIEW_2026-10-15.md`、`docs/REFERENCE_BRIDGES_REVIEW.md`、`docs/REGISTRATION_PROFILING.md`、`docs/TUNNEL_RECOVERY_2026-10-14.md`、`docs/PUBLIC_TRIAL_OFFLINE.md`、`docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md` 等取证/评审报告，以及 `~/.local/state/localbridge-linux/` 下的证据目录。这些材料**未纳入本次提交**，本批未删除、未改写任何已有文件；未来公开仓库前须按本清单再复核一次范围。
  - **纳入范围**：生产 `src/`、`scripts/lb`、`package.json`、门禁/审计工具及其回归、交付文档（`PROJECT_PLAN.md`、`README.md`、`docs/COMMANDS.md`、`docs/RELEASE_CHECKLIST.md`）。`scripts/native-*-check.cjs` 等取证/复核**执行器代码与其回归**属于质量工具（且为 `npm run check` 清单与 `REVIEW_SCRIPTS` 的引用对象，须一并提交才能保持一致），不属于「历史取证评审材料」；被排除的是**取证报告与证据目录**。`.gitignore` 继续覆盖凭据/状态/归档。
- [ ] **公开仓库前置条件（用户 2026-11-19 裁定，未完成）**：**暂不公开仓库**。必须依次满足：① 生产入口 Worker 服务功能开发完毕；② 经 ChatGPT 插件接入自定义 MCP 服务完成测试；③ 确认功能一切正常；④ 由用户单独点名授权公开。四者缺一不可，**不得**由本清单、提交成功、审计变绿或任何只读工具推导。门槛链 `R6-public-repository-preconditions` 恒定 `blocking`，审计第 29 项 `public-repository-preconditions` 机器固化 `private: true`、版本正式化、前置条件记录与排除清单。
  - **第 ②③ 项的可执行方案**：[ChatGPT 网页版自定义 MCP 基线验收提示词](CHATGPT_MCP_BASELINE_TEST_PROMPT.md)。第 2 节可整段复制，A–L 共 12 组场景覆盖连接与身份、**默认普通 Jobs 基线**、权限矩阵、只读与路径边界、写入乐观锁、命令与作业生命周期、沙箱与凭据隔离、错误契约、`accessWindow` 语义、最小权限拒绝、收尾复核与基线快照冻结；用途是在启用 Worker 之前冻结普通 Jobs 路径的可对照基线，**不测试 Worker opt-in 本身**。该报告只是人工复核输入，通过也不会把 R6 变绿或构成公开授权。
  - **2026-11-20 首轮结果：验收未完成，第 ②③ 项仍未满足。** 网页版首轮在 G 组中止（结论 FAIL、33 次调用、H–L 五组 `NOT_TESTED`）。只读复核确认报告中 A–F 的身份、权限、16 项工具、乐观锁、分页与错误码均与源码一致；G 组的 `.ssh VISIBLE` 是 bwrap `--tmpfs` 遮蔽后的**空目录节点**（本机实测 `EXISTS entries=0`），属提示词 G2 判据误用而非隔离缺陷，判据已修正为「目录内容是否为空」并新增 G5 解释 `commandSandbox.scope`（详见提示词文档 3.7）。**但不得据此把验收改判为通过**：G 组需按修正判据重新实测，H–L 与未覆盖子项仍需补测，网页未提供独立原始 `tools/list` 与部分 `requestId`。报告原文留在业务工作区 `.localbridge-baseline/BASELINE_REPORT.md`，按排除清单**不纳入发布范围**。
  - **2026-11-20 第二轮续测：G 组按修正判据实测 PASS，但完整基线验收仍未完成。** 0 FAIL、3 REFUSED、10 NOT_TESTED，报告归档于 `docs/CHATGPT_MCP_BASELINE_REPORT_ROUND2.md`；身份/权限/默认 Jobs 快照保持一致。第二轮报告标题的「FAIL」与正文「本轮无 FAIL」不一致，按判定标准应为 `INCOMPLETE`，原始报告未改写。剩余可补项：A1 原始 `tools/list`、H2/H3 封装层（由 `scripts/baseline-evidence-capture.cjs --capture` 在 owner 私有终端取证）、J1 最小权限拒绝（需隔离只读工作区）；传输中断、桌面、Worker、systemd、公网窗口生命周期、C1–C6 属明确禁止或不适用，不得冒充已补。服务端审计日志已独立佐证 24 个成功/错误 `requestId` 真实生成，但不能替代协议响应体。**第 ②③ 项仍未满足**，R6 恒定 `blocking`。
- [ ] **用户点名授权**：以下 6 项缺一不可，必须由用户明确点名，不得由本清单或任何只读工具推导：
  - [x] D1 解除 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 裁定并授权 C1–C4 真实产品组合取证（真实 unit、隔离边界、失败回退）——2026-11-19 已授权执行。
  - [x] D2 批准生产入口接 Worker 后端——2026-11-19 已授权执行，实施为**显式 opt-in**（默认仍普通 Jobs），未改 51 秒窗口 / `allowStop` / 准入字段；只读复核确认这些并非接线的技术前提。
  - [x] D3 决定未提交 `src/` 文件的取舍——2026-11-19 已授权执行，7 个文件全部登记归因；用户随后明确**解除**「保留红色、未提交 Git、未改判定规则」裁定。
  - [x] D4 授权本地 Git 提交及发布文件范围——2026-11-19 已授权执行，本批按显式白名单完成**本地提交**；**推送到 `origin` 未授权、未执行**。
  - [ ] D5 授权 `M-P2-ROLLOUT-01` / P3 实施与公网入口联调——真实公网环境操作，本批**未执行**。
  - [ ] D6 公开仓库——须等 Worker 服务功能开发完毕、ChatGPT 插件接入自定义 MCP 服务测试通过、确认功能一切正常后，由用户单独点名授权；本批**未执行**，`private: true` 不变。

任何一项未完成前，**不得**默认切换后端、推送到 `origin`、重启公网入口、公开仓库或宣称部署就绪；`deploymentReady=false`、普通 Jobs 默认不变、`admitted=false`。

**2026-11-21 进度复核**：local-only Worker opt-in 已接线并通过真实本机 Worker 经生产 start 的集成回归；C1–C4 指定历史运行只读复核 19/19，但仍不是完整原生验收，C5/C6 与异常矩阵未闭合。W3 改为要求默认 Jobs 保留，W4 检查实际装配链而非强制入口调用 native session 工厂；当前门槛仍 blocked、D5/D6 未授权、部署/准入字段不变。全仓临时目录规范迁移和干净全量验证未完成；历史 AUTO-RESULT 不更新为未经执行的当前结果。详见 PROJECT_PLAN 的 M-P2-PROGRESS-CONSISTENCY-01。

## 最近一次结果

> **时点注记（2026-11-18）**：下方 `AUTO-RESULT` 为 `20261008-155744` 的历史记录，仅代表当时 `scripts/release-check.sh` 的执行结果（69 项测试）。当前状态以第四节门槛与 `node scripts/entry-wiring-readiness-check.cjs --check` 为准，**不得据此判定当前可发布**。

<!-- AUTO-RESULT -->

```text
LocalBridge release check 20261008-155744
project: /home/cat/mcp/LocalBridge-Linux-RK3588
PASS  npm test
      ✔ missing executable is fatal (no retry loop); startup timeout retries (84.165193ms)
      ✔ without bwrap, run_command refuses and asks for confirmation (SANDBOX_UNAVAILABLE_CONFIRM_REQUIRED) (12.506025ms)
      ✔ without bwrap and with explicit allowUnsandboxed=true, the command runs and reports sandboxed=false (56.651181ms)
      ✔ with bwrap present, run reports sandboxed=true and allowUnsandboxed is not needed (61.834193ms)
      ℹ tests 69
      ℹ suites 0
      ℹ pass 69
      ℹ fail 0
      ℹ cancelled 0
      ℹ skipped 0
      ℹ todo 0
      ℹ duration_ms 12915.895894
PASS  npm run check
      
      > localbridge-linux-rk3588@0.5.2-dev check
      > node --check src/files.cjs && node --check src/search.cjs && node --check src/config.cjs && node --check src/public.cjs && node --check src/audit.cjs && node --check src/setup.cjs && node --check src/git.cjs && node --check src/jobs.cjs && node --check src/server.cjs && node --check src/tunnel.cjs && node --check src/bridge.cjs && node --check src/desktop.cjs && node --check scripts/bridge-check.cjs && node --check scripts/desktop-check.cjs && bash -n scripts/lb
      
SKIP  bridge-check local   (--skip-service)
SKIP  desktop-check        (add --with-desktop APP to run it)
sha256 of key files:
      6eba9853c8a8c037  src/audit.cjs
      1f81f5044a980fff  src/bridge.cjs
      cb3090c100fed198  src/config.cjs
      d35ed4bbdb3d36e9  src/desktop.cjs
      5d113fb27c40fcc8  src/files.cjs
      22fc2e86abe92a5b  src/git.cjs
      dbd325a6b1f6ec87  src/jobs.cjs
      1188e624e26c55c7  src/public.cjs
      303a002c3f3fda97  src/search.cjs
      8c2df845fccc38f5  src/server.cjs
      0a20c9383584326a  src/setup.cjs
      5c49c0c963b0635f  src/tunnel.cjs
      73d79ab2ad5ddbed  test/bridge.test.cjs
      5a629b2350ff05fe  test/desktop.test.cjs
      fdd37f580368e4f1  test/files.test.cjs
      9539d0b38e2a13ba  test/git.test.cjs
      c85f4e6cf02fe875  test/gitignore-regex.test.cjs
      2e44019001914add  test/hidden-files.test.cjs
      c41bde5aedd148fa  test/jobs.test.cjs
      a6c7e46b081d399d  test/public.test.cjs
      fc941e03d49995fb  test/sandbox.test.cjs
      660ce7014ac6aed7  test/search.test.cjs
      17fbe7887a1a5bd0  test/security.test.cjs
      6a648dc1a60cd8c0  test/server.test.cjs
      e027275cb78a9fca  test/setup.test.cjs
      fcdfd4ccc8ba33b9  test/shell-mcp.test.cjs
      eaf84194f566a986  test/tunnel.test.cjs
      f28a8ce2735e9a80  test/unsandboxed.test.cjs
      3c48ced3b95ed758  scripts/lb
RESULT: PASS
report: /home/cat/.local/state/localbridge-linux/release-checks/release-20261008-155744.txt
```
