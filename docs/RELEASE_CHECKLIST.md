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
LocalBridge release check 20261126-112953
project: /home/cat/mcp/LocalBridge-Linux-RK3588
FAIL  npm test   (log: /home/cat/.local/state/localbridge-linux/release-checks/20261126-112953-npm_test.log)
        false !== true
        
            at TestContext.<anonymous> (/home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-registration-workflow.test.cjs:56:66)
            at async Test.run (node:internal/test_runner/test:1409:7)
            at async Test.processPendingSubtests (node:internal/test_runner/test:974:7) {
          generatedMessage: false,
          code: 'ERR_ASSERTION',
          actual: false,
          expected: true,
          operator: 'strictEqual',
          diff: 'simple'
        }
PASS  npm run check

      > localbridge-linux-rk3588@0.5.2 check
      > node --check src/access-window.cjs && node --check src/build-info.cjs && node --check src/command-policy.cjs && node --check src/command-recovery.cjs && node --check src/agent.cjs && node --check src/tool-calls.cjs && node --check src/tool-schemas.cjs && node --check src/skills.cjs && node --check src/files.cjs && node --check src/search.cjs && node --check src/config.cjs && node --check src/public.cjs && node --check src/audit.cjs && node --check src/setup.cjs && node --check src/git.cjs && node --check src/worker-proc.cjs && node --check src/worker-prototype.cjs && node --check src/worker-mcp.cjs && node --check src/worker-entry-lifecycle.cjs && node --check src/worker-backend-optin.cjs && node --check src/worker-lifecycle.cjs && node --check src/worker-guard.cjs && node --check src/worker-instances.cjs && node --check src/worker-instance-events.cjs && node --check src/worker-registration-release.cjs && node --check src/worker-registration-publication.cjs && node --check src/worker-registration-policy.cjs && node --check src/worker-registration-gate.cjs && node --check src/worker-registration-ledger.cjs && node --check src/worker-registration-state.cjs && node --check src/worker-event-readiness.cjs && node --check src/worker-event-scope.cjs && node --check src/worker-event-channel.cjs && node --check src/worker-terminal.cjs && node --check src/worker-native-product-scope.cjs && node --check src/worker-native-product.cjs && node --check src/worker-native-role.cjs && node --check src/ready-transport.cjs && node --check scripts/build-ready-transport.cjs && node --check src/worker-product.cjs && node --check src/worker-product-scope.cjs && node --check src/worker-product-wire.cjs && node --check src/worker-product-controller.cjs && node --check src/worker-product-mcp.cjs && node --check test/fixtures/worker-product-role.cjs && node --check test/fixtures/worker-product-fixture.cjs && node --check test/fixtures/worker-product-owner.cjs && node --check src/worker-terminal-diagnostics.cjs && node --check test/fixtures/worker-terminal-publication.cjs && node --check src/worker-terminal-review.cjs && node --check test/fixtures/worker-terminal-review-process.cjs && node --check test/fixtures/worker-terminal-review-records.cjs && node --check test/fixtures/worker-terminal-review-owner.cjs && node --check test/fixtures/worker-terminal-entry.cjs && node --check test/fixtures/worker-terminal-fixture.cjs && node --check test/fixtures/worker-terminal-owner.cjs && node --check scripts/worker-lifecycle-check.cjs && node --check test/fixtures/worker-lifecycle-check.cjs && node --check test/fixtures/worker-release-owner.cjs && node --check test/fixtures/worker-release-wire.cjs && node --check test/fixtures/worker-publication-wire.cjs && node --check test/fixtures/worker-registration-publications.cjs && node --check test/fixtures/worker-lease-race-preload.cjs && node --check scripts/registration-event-check.cjs && node --check test/fixtures/worker-registration-interleaving.cjs && node --check test/fixtures/worker-registration-event-check.cjs && node --check test/fixtures/worker-event-entry.cjs && node --check test/fixtures/worker-event-owner.cjs && node --check src/worker-native-startup.cjs && node --check src/worker-native-startup-abort.cjs && node --check src/worker-control-registration.cjs && node --check src/worker-control-pair.cjs && node --check src/worker-control-binding.cjs && node --check src/worker-control-observation.cjs && node --check src/worker-native-control.cjs && node --check src/worker-control-diagnostics.cjs && node --check src/worker-readiness.cjs && node --check src/worker-submission.cjs && node --check src/worker-native-worker.cjs && node --check src/worker-activation.cjs && node --check src/worker-systemd-policy.cjs && node --check src/worker-systemd.cjs && node --check src/worker-launch.cjs && node --check src/worker-bootstrap.cjs && node --check src/worker-staged.cjs && node --check scripts/worker-owner-review.cjs && node --check test/fixtures/worker-owner-review.cjs && node --check src/job-archive.cjs && node --check src/jobs.cjs && node --check src/server.cjs && node --check src/tunnel.cjs && node --check src/tailscale.cjs && node --check src/funnel.cjs && node --check src/bridge.cjs && node --check src/desktop.cjs && node --check scripts/coding-session.cjs && node --check scripts/coding-control.cjs && node --check scripts/coding-funnel-trial.cjs && node --check scripts/coding-trial.cjs && node --check scripts/managed-funnel-check.cjs && node --check scripts/managed-dependency-check.cjs && node --check scripts/dependency-check.cjs && node --check test/fixtures/dependency-service.cjs && node --check scripts/daemon-socket-ready.cjs && node --check scripts/daemon-owner-check.cjs && node --check scripts/tailscale-check.cjs && node --check scripts/funnel-check.cjs && node --check scripts/funnel-trial.cjs && node --check scripts/funnel-trial-check.cjs && node --check scripts/funnel-health-check.cjs && node --check scripts/mcp-readonly-check.cjs && node --check scripts/funnel-probe.cjs && node --check scripts/named-check.cjs && node --check scripts/maintenance-check.cjs && node --check scripts/proc-read-profile.cjs && node --check scripts/worker-check.cjs && node --check scripts/worker-mcp-check.cjs && node --check scripts/worker-deployment-check.cjs && node --check scripts/worker-guard-check.cjs && node --check scripts/worker-guard-run.cjs && node --check test/fixtures/worker-event-guard.cjs && node --check test/fixtures/worker-instance-event-guard.cjs && node --check test/fixtures/worker-launch-role.cjs && node --check test/fixtures/worker-staged-guard.cjs && node --check test/fixtures/worker-registration-child-probe.cjs && node --check test/fixtures/worker-registration-owner.cjs && node --check test/fixtures/worker-staged-owner.cjs && node --check test/fixtures/worker-mcp-controller.cjs && node --check scripts/qa-check.cjs && node --check scripts/bridge-check.cjs && node --check scripts/real-unit-check.cjs && node --check scripts/real-unit-pair-check.cjs && node --check scripts/c3b-window-plan.cjs && node --check scripts/real-unit-matrix-check.cjs && node --check scripts/real-unit-triple-check.cjs && node --check scripts/native-startup-adapter-real-unit-check.cjs && node --check scripts/native-startup-window-real-check.cjs && node --check scripts/native-startup-absent-target-real-check.cjs && node --check scripts/native-startup-absent-target-evidence-check.cjs && node --check scripts/native-evidence-inventory-check.cjs && node --check scripts/native-startup-window-evidence-check.cjs && node --check scripts/native-startup-adapter-evidence-check.cjs && node --check scripts/test-fluctuation-inventory-check.cjs && node --check scripts/source-change-baseline-check.cjs && node --check scripts/entry-wiring-readiness-check.cjs && node --check scripts/native-product-triple-real-check.cjs && node --check scripts/native-product-triple-evidence-check.cjs && node --check scripts/rollout-design-review.cjs && node --check scripts/p2-consistency-audit.cjs && node --check scripts/desktop-check.cjs && node --check src/device.cjs && node --check src/execution.cjs && node --check src/tasks.cjs && node --check src/worker-registration-timing.cjs && node --check scripts/registration-profile.cjs && node --check test/fixtures/worker-control-diagnostics.cjs && node --check test/fixtures/worker-control-fixture.cjs && node --check test/fixtures/worker-control-pair-fixture.cjs && node --check test/fixtures/worker-fixture-process.cjs && node --check test/fixtures/worker-native-product-fixture.cjs && node --check test/fixtures/worker-native-product-owner.cjs && node --check test/fixtures/worker-native-startup-fixture.cjs && node --check test/fixtures/worker-native-startup-abort-fixture.cjs && node --check test/fixtures/worker-native-startup-adapter-fixture.cjs && node --check test/fixtures/worker-readiness-fixture.cjs && node --check test/fixtures/worker-registration-benchmark.cjs && node --check test/fixtures/worker-registration-cost-preload.cjs && node --check test/fixtures/worker-registration-cost.cjs && node --check test/fixtures/worker-registration-profile.cjs && node --check scripts/lb-temp-root.cjs && node --check scripts/lb-temp-cleanup.cjs && node --check scripts/baseline-evidence-capture.cjs && python3 -c 'import ast,sys;ast.parse(sys.stdin.read())' < test/fixtures/ready-receiver.py && bash -n scripts/lb

SKIP  bridge-check local   (--skip-service)
SKIP  desktop-check        (add --with-desktop APP to run it)
sha256 of key files:
      eef4bb4adb47abd8  src/access-window.cjs
      75b5215132a10944  src/agent.cjs
      eff5b1202fa86624  src/audit.cjs
      89e2b9d9350c40c1  src/bridge.cjs
      6570e7c872a41f8b  src/build-info.cjs
      ee53520605f37093  src/command-policy.cjs
      4b4ff60653089699  src/command-recovery.cjs
      fcd017860b99ccc8  src/config.cjs
      d35ed4bbdb3d36e9  src/desktop.cjs
      19df4b7d1a847f3c  src/device.cjs
      773a4c926e6795e7  src/execution.cjs
      4d5d1aee4a26f0aa  src/files.cjs
      0e8b6e1cc11d45c5  src/funnel.cjs
      457dfd6a1fb7fac4  src/git.cjs
      a1896f3390b01d0c  src/job-archive.cjs
      4c9b6bfd59460a04  src/jobs.cjs
      a1f59db387e0ce84  src/public.cjs
      157bb6d8d3577352  src/ready-transport.cjs
      d1981a450240b86d  src/search.cjs
      45f53eb0faa240cb  src/server.cjs
      720ef89aea412e6b  src/setup.cjs
      f59cf12d099fc560  src/skills.cjs
      63f208849168490d  src/tailscale.cjs
      437a92a231d1bd7b  src/tasks.cjs
      75be06e45ab8a236  src/tool-calls.cjs
      c37dac183bdafe9e  src/tool-schemas.cjs
      fc8e30b019c72edf  src/tunnel.cjs
      2f95ef191d8782f1  src/worker-activation.cjs
      4be9e90568968907  src/worker-backend-optin.cjs
      4ecdea57a503a491  src/worker-bootstrap.cjs
      e3b74c316e4f93b5  src/worker-control-binding.cjs
      32b912cdfa5808e9  src/worker-control-diagnostics.cjs
      519b01c56fc4a76d  src/worker-control-observation.cjs
      9559f6c53e3fa2e8  src/worker-control-pair.cjs
      6a400f4841f04787  src/worker-control-registration.cjs
      7408c905570dd5c5  src/worker-entry-lifecycle.cjs
      dee1037f4aa8f351  src/worker-event-channel.cjs
      a42d8eec53c88b14  src/worker-event-readiness.cjs
      5c5a74411f347657  src/worker-event-scope.cjs
      6e5720c32c35d26b  src/worker-guard.cjs
      8fb256d88b69105b  src/worker-instance-events.cjs
      e66589bf85a7a1a0  src/worker-instances.cjs
      6a066f9d87ffd7c9  src/worker-launch.cjs
      6504b7961bb841ae  src/worker-lifecycle.cjs
      c69ba9f860da843e  src/worker-mcp.cjs
      06ee56f72e9e0067  src/worker-native-control.cjs
      ea96d9d23966678a  src/worker-native-product-scope.cjs
      cb1408f65c617294  src/worker-native-product.cjs
      4daf0d8fe9afc622  src/worker-native-role.cjs
      7bf8cfd9be91401d  src/worker-native-startup-abort.cjs
      f6d470b769c2ae69  src/worker-native-startup.cjs
      cf8a5f8b5fc5b7c1  src/worker-native-worker.cjs
      113c55a539848e0c  src/worker-proc.cjs
      2f09b5520415a93e  src/worker-product-controller.cjs
      c1e92617fbbd6475  src/worker-product-mcp.cjs
      1d262b2dc5197841  src/worker-product-scope.cjs
      3c3878f2fbf447b3  src/worker-product-wire.cjs
      60d13619ff8ce958  src/worker-product.cjs
      388752359d122841  src/worker-prototype.cjs
      af3b05ad7072b558  src/worker-readiness.cjs
      339dec206cdd486d  src/worker-registration-gate.cjs
      bdd4dacc8a0ba6d7  src/worker-registration-ledger.cjs
      5006f7081f823e75  src/worker-registration-policy.cjs
      db4133d19881dde4  src/worker-registration-publication.cjs
      003aeaa555285734  src/worker-registration-release.cjs
      c465f76511dc418e  src/worker-registration-state.cjs
      94b30dd965b1ff5d  src/worker-registration-timing.cjs
      c6ccc00506547ade  src/worker-staged.cjs
      52dc92a839ada731  src/worker-submission.cjs
      4f7e410a07ce3a5e  src/worker-systemd-policy.cjs
      c003663ed5888b66  src/worker-systemd.cjs
      d31773d13fc9c18e  src/worker-terminal-diagnostics.cjs
      ce0a39b3b15689eb  src/worker-terminal-review.cjs
      877e768d5c25f806  src/worker-terminal.cjs
      511c87dede2a1a74  test/access-window.test.cjs
      2b33157e9e0c1fea  test/archive-process.test.cjs
      28b2db47ff9a4c51  test/arena-client.test.cjs
      ed4711b1a003f488  test/baseline-evidence-capture.test.cjs
      8086f14360908386  test/bridge.test.cjs
      5f1d67f675ee9551  test/build-info.test.cjs
      e6fa94a59ff9d96c  test/c3b-window-plan.test.cjs
      16b9b91259d5aad7  test/chatgpt-contract.test.cjs
      0997bed9710b2b1d  test/coding-funnel.test.cjs
      d7b46a8e16299dec  test/coding-session.test.cjs
      37d1696d526f9560  test/coding-trial.test.cjs
      8a7abc4a3dce8de0  test/command-policy.test.cjs
      af74115452900a57  test/command-recovery.test.cjs
      70279a9a78efdda8  test/config-availability.test.cjs
      bfbd5c6bb9003c81  test/daemon-owner-check.test.cjs
      ce5c3fea044ccbfa  test/daemon-socket-ready.test.cjs
      5cd366a4e69afcf2  test/dependency-check.test.cjs
      85d8f46d8e8e2a1c  test/desktop.test.cjs
      3807940c6d6bc497  test/entry-wiring-readiness-check.test.cjs
      1239257939189088  test/files.test.cjs
      6965de65774264ba  test/funnel-health-check.test.cjs
      105790767b76b31e  test/funnel-trial-check.test.cjs
      d0e19cc5992ff745  test/funnel-trial-journal.test.cjs
      f7095b8d8008fce4  test/funnel-trial.test.cjs
      d659c7af05fea21d  test/funnel.test.cjs
      ab3e76e123d3deb1  test/git.test.cjs
      dee2871153ad8fa0  test/gitignore-regex.test.cjs
      82001d0bc2a615f5  test/hidden-files.test.cjs
      6b4a043af632794f  test/job-archive.test.cjs
      17ba52d23e3901ff  test/job-history-mcp.test.cjs
      e0270b397d557913  test/jobs.test.cjs
      6aa975beb7a9c94e  test/lb-startup.test.cjs
      81ba0ff07e7c5b1e  test/lb-temp-root.test.cjs
      7780b133b2385db2  test/lifecycle.test.cjs
      42093eef5dc09c93  test/managed-dependency-check.test.cjs
      de5ea149b62342a7  test/managed-funnel-check.test.cjs
      2d51c323f556746b  test/mcp-feedback.test.cjs
      6290aa34a8a72a60  test/mcp-readonly-check.test.cjs
      ad97c69d439c8dbd  test/native-evidence-inventory-check.test.cjs
      40127961a8f36ec7  test/native-product-triple-evidence-check.test.cjs
      4c7318b98759561f  test/native-product-triple-real-check.test.cjs
      04806f208d60d737  test/native-startup-absent-target-evidence-check.test.cjs
      b5d5ab8482e7d2aa  test/native-startup-absent-target-real-check.test.cjs
      ec8320a39199cd0f  test/native-startup-adapter-evidence-check.test.cjs
      6065423bdc4f5d60  test/native-startup-adapter-real-unit-check.test.cjs
      67c12c1c96d10648  test/native-startup-window-evidence-check.test.cjs
      8af1db6f66dd1941  test/native-startup-window-real-check.test.cjs
      e574e081db2a1519  test/p2-consistency-audit.test.cjs
      4873a4f62c484e10  test/public.test.cjs
      b305f97d97b85c0f  test/ready-transport.test.cjs
      85c98145da3afbb7  test/real-unit-check.test.cjs
      3bba849996e488d2  test/real-unit-matrix-check.test.cjs
      5d01009554b93846  test/real-unit-pair-check.test.cjs
      2e88306aa3017e56  test/real-unit-triple-check.test.cjs
      797668eb492e5b33  test/rollout-design-review.test.cjs
      41dfedae90cdbfbf  test/sandbox.test.cjs
      b09c52006b8d7136  test/search.test.cjs
      176fa683421202e4  test/security.test.cjs
      ad03fde65a7e1e1c  test/server.test.cjs
      1f672ee5c79d39e7  test/setup.test.cjs
      6278829ea00bc4cf  test/shell-mcp.test.cjs
      c14f03d00b64f367  test/skills.test.cjs
      11b1d49969a9d9ee  test/source-change-baseline-check.test.cjs
      b32839f6897c9b56  test/tailscale-preparation.test.cjs
      42b568685c1daa6f  test/test-fluctuation-inventory-check.test.cjs
      29104e8e55b99f94  test/tunnel.test.cjs
      ca703d8ec5fe61be  test/unsandboxed.test.cjs
      b228407122ab516f  test/worker-activation.test.cjs
      661830c662db59c6  test/worker-backend-optin.test.cjs
      b2b8bda87eff469f  test/worker-baseline-diff.test.cjs
      e790528ab2ebf410  test/worker-contract.test.cjs
      9510600c4d887f34  test/worker-control-binding-review.test.cjs
      12c1c88689fcb3e4  test/worker-control-binding.test.cjs
      683452ccdbb80f03  test/worker-control-diagnostics.test.cjs
      0ca8ff540654b682  test/worker-control-observation.test.cjs
      c6ed6babad4b1f9a  test/worker-control-pair.test.cjs
      5a3940431cb4c7c2  test/worker-control-registration.test.cjs
      5fc138852bd8b69f  test/worker-deployment.test.cjs
      3d4cb2efec73f6da  test/worker-entry-lifecycle.test.cjs
      fc9321403a13488b  test/worker-event-channel.test.cjs
      13e6fb6d33d71642  test/worker-event-readiness.test.cjs
      4efbb9d4bf1c7d32  test/worker-guard-check.test.cjs
      840dc6db3d11ec67  test/worker-guard.test.cjs
      37356ea4b065b9b7  test/worker-handoff-contract.test.cjs
      5bdb9a4546443a32  test/worker-instance-events.test.cjs
      215893f9db2e96c3  test/worker-instances.test.cjs
      df95b0705cebe0ca  test/worker-launch.test.cjs
      6bf843e91e9c2769  test/worker-lifecycle-check.test.cjs
      544c4b92837988a1  test/worker-lifecycle.test.cjs
      ff566e87dc410f0e  test/worker-mcp.test.cjs
      cc56772054ba103e  test/worker-native-bound-window.test.cjs
      cee821a87405911c  test/worker-native-control.test.cjs
      b449b115b1528b9c  test/worker-native-product-adapter.test.cjs
      83df3eb7345ea2b2  test/worker-native-product-policy.test.cjs
      94bd14a16a18aa52  test/worker-native-product.test.cjs
      bda3ebd15dc1a0a6  test/worker-native-startup-abort.test.cjs
      1c924e1b425c63fd  test/worker-native-startup-adapter.test.cjs
      15021b8ed0762d1f  test/worker-native-startup.test.cjs
      eaac4b3f8260fa13  test/worker-owner-review.test.cjs
      012083722fbbed1a  test/worker-private-state-diagnostics.test.cjs
      3300da14014e5ba9  test/worker-proc.test.cjs
      8fe7ee9f3a3b1ad7  test/worker-product-admission.test.cjs
      45d38c6c133db7bc  test/worker-product-contract.test.cjs
      64d868d667ccb381  test/worker-product-scope.test.cjs
      37d608e8a9e77d15  test/worker-product.test.cjs
      3e9c5c98a446a43e  test/worker-prototype.test.cjs
      af50a51da32f272b  test/worker-readiness.test.cjs
      88f93d991fb0f120  test/worker-registration-adoption.test.cjs
      1d2d95ddbc6e5b66  test/worker-registration-boundary.test.cjs
      e0100a56f21f1562  test/worker-registration-cost.test.cjs
      d36008dca9bd0605  test/worker-registration-ledger.test.cjs
      e4241fe4db895231  test/worker-registration-policy.test.cjs
      894e39df35cc1b51  test/worker-registration-profile.test.cjs
      744c1f334c27c2a4  test/worker-registration-publication-review.test.cjs
      b7dde94ae4a423c7  test/worker-registration-publication.test.cjs
      a2a8e68d23c04a73  test/worker-registration-release-integration.test.cjs
      6b6ffd5ebedd4580  test/worker-registration-release-review.test.cjs
      fb7fbfca560916ed  test/worker-registration-release.test.cjs
      380397741128e740  test/worker-registration-stability.test.cjs
      66c5a00c12e49a6f  test/worker-registration-state.test.cjs
      380dd538a0e9db6b  test/worker-registration-timing.test.cjs
      60662550da69d0a7  test/worker-registration-workflow.test.cjs
      83608387f8235178  test/worker-staged.test.cjs
      b203cc0f0b287475  test/worker-submission.test.cjs
      843afb2a0af7cefd  test/worker-systemd-policy.test.cjs
      46f8bdb38132ad35  test/worker-systemd.test.cjs
      c8102dbb7f1ce185  test/worker-terminal-diagnostics.test.cjs
      af8a3924976d8d97  test/worker-terminal-publication.test.cjs
      bfb3b6cfbc097925  test/worker-terminal-review-native.test.cjs
      b3903fbc76245045  test/worker-terminal-review.test.cjs
      628c10f6355721b4  test/worker-terminal.test.cjs
      5367dde898fd3a95  scripts/lb
RESULT: FAIL (1 failed step(s))
report: /home/cat/.local/state/localbridge-linux/release-checks/release-20261126-112953.txt
```
