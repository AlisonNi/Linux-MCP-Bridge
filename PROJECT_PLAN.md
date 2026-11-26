# LocalBridge Linux / RK3588 项目计划与当前状态

> [!NOTE]
> 本文档已精简，仅保留近期开发所需的当前状态、活跃里程碑、后续路线与审计锚点。**如需查询较久远的开发记录，请查阅 [docs/project_plan_backup.md](docs/project_plan_backup.md)**。

**2026-11-26 当前：阶段 C（Worker opt-in 真实 ChatGPT 网页版 MCP 独立验收）已完成第三轮全量归档（35 次调用：29 PASS / 6 REFUSED / 0 FAIL）及 G2/F5 轻量补测（G2 `/tmp` 与 `/dev/shm` 跨调用写入隔离 **PASS**；F5 显式维护交接核心结果通过——原作业 `exitCode=0`、`W1` 不变、`archiveState=complete`、`counter=1B "x"` 无自动重放，如实保留交接前 `runtimeInstanceId_1` 与交接后释放前运行中间态两项步骤证据缺口）；默认仍为普通 Jobs、`admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false`、`M-P2-NATIVE-01` 未完成、`P3` 与 `ROLLOUT` 不提前，本批不构成 C2 准入结论或公开仓库授权。** 归档报告见 [CHATGPT_MCP_WORKER_OPTIN_REPORT.md](file:///home/cat/mcp/LocalBridge-Linux-RK3588/docs/CHATGPT_MCP_WORKER_OPTIN_REPORT.md)（SHA-256 `cdf9ca7d...`），详情见第 1.6 节。唯一下一步：由 owner 授权提交当前文档更新、决定是否清理历史测试临时目录，以及评估 `M-P2-NATIVE-01` 实机准入或阶段 D 后续授权。

---

## 1. 当前活跃 Milestone：`M-P2-NATIVE-STABILITY-01`（有条件收口）

### 1.1 已落地实现与近期验证

1. **退出观察修复（NS1–NS4，2026-11-22）**：在 `src/worker-systemd.cjs` 修复正向 `/proc/<pid>/stat` 核验后出现 `ENOENT` 或同起始 ticks `Z`/`X` 时误报不可恢复错误的问题（归类为 `WORKER_SYSTEMD_SNAPSHOT_CHANGED`，复用既有受原期限约束的只读轮询，不新增重试预算或 stop）；受控矩阵 **24/24（exit 0）**。
2. **默认关闭的发布协调屏障（NS6–NS7，2026-11-24）**：按用户裁定（**选项 A1**）在 `src/` 新增 [worker-registration-publication.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/src/worker-registration-publication.cjs)（`0600`）并在 10 个既有 `src/` 模块完成 opt-in 接线：`registrationPublicationCoordination` **默认 `false`**，仅当显式搭配 `LIR1_REGISTRATION_POLICY`（v5）与 `registrationReleaseCoordination: true` 时启用 `registration-publication-v1`（按 `state-registering` -> `ledger-active` -> `ledger-complete` 三槽位执行 `prepare-registration-publication` / `finish-registration-publication` 排空与摘要核验），v3/v4、默认 v5 及普通 `Jobs` 行为保持不变。相关设计见 [REGISTRATION_PUBLICATION_COORDINATION_DESIGN.md](file:///home/cat/mcp/LocalBridge-Linux-RK3588/docs/REGISTRATION_PUBLICATION_COORDINATION_DESIGN.md)；新增验收 [worker-registration-publication.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-registration-publication.test.cjs) **18/18**，8 文件协调相关串行回归 **319/319（exit 0，358.678 秒）**。

### 1.2 全仓串行回归结果（NS8，2026-11-25）

- **命令与证据**：`npm run --silent test:serial`，原始 `full.tap` 与退出码保存于 `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-jNAoUW/`。
- **汇总**：**1984 项，1977 通过 / 7 失败，exit 1，3609.633 秒**（`cancelled=0`、`skipped=0`、`todo=0`）；`registration-publication-v1` 18 项与设计复核 5 项全通过。
- **剩余 7 项失败清单**：
  1. `#834` `A26 baseline`（`test/worker-control-registration.test.cjs:733`）：`ENOENT: no such file or directory, open '/proc/61395/stat'`。
  2. `#851` `PR1: proof-record-hash cannot finish or preserve a verified registered view`（`test/worker-control-registration.test.cjs:973`）：`false !== true`。
  3. `#1114` `lifecycle check: e2/registration-role-exit`（`test/worker-lifecycle-check.test.cjs:8`）：默认未启用发布协调，controller 在 `launch-status.json` `rename-finished` 后报 `STATE_FILE / CURRENT / LINKS`。
  4. `#1211` `native command revocation keeps only original cleanup permission`（`test/worker-native-product.test.cjs:151`）：`status='unknown'`、`failureStage='controller'`、`nativeFailureCode='WORKER_SYSTEMD_UNVERIFIED'`。
  5. `#1287` `native startup: competing composers...`（`test/worker-native-startup.test.cjs:130`）：默认未启用发布协调，`cause='ACQUIRE_UNVERIFIED'`（`0 !== 1`）。
  6. `#1381` `adoption compatibility v3/false`（`test/worker-registration-adoption.test.cjs:44`）：v3 策略下 guard 报 `STATE_FILE / CURRENT / LINKS`。
  7. `#1944` `E2 terminal: revocation only permits original preauthorized termination...`（`test/worker-terminal.test.cjs:54`）：`status='unknown'`、`failureStage='guard-close'`、`failure.reason='MISSING'`。
- **唯一下一步**：评估在保持默认兼容边界的前提下，是否在指定 v5 本机组合/测试入口显式开启 `registrationPublicationCoordination`，并定位修复剩余 `guard-close` / `controller` 收尾未核实与 `A26` `/proc` `ENOENT` 竞争。

### 1.3 收尾缺陷修复与定向启用（NS9，2026-11-25）

- **根因修复与定向 opt-in**（保持 `createNativeStartup` / `createNativeProduct` 默认 `registrationPublicationCoordination=false` 与 v3/v4 策略不变）：
  1. [worker-systemd.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/src/worker-systemd.cjs)：`processAlive()` 兼容 `/proc/<pid>` 的 `ESRCH` 与 `ENOENT`（解决 `#1211` `native command revocation` 的 `WORKER_SYSTEMD_UNVERIFIED`），补充 4 项 `ESRCH` 确定性测试于 [worker-systemd.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-systemd.test.cjs)。
  2. [worker-terminal.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/src/worker-terminal.cjs)：在 `startTerminalRole` 的 `check(full=false)` 中新增 `readTerminalLedger()`，仅当 `notified && !full` 且遇到 `LEDGER/LINKS` 竞争时，先复核 `registry.check()`、guard 与 owner 存活后执行最多 1 次严格 `registry.ledger()` 重读（解决 `#1944` `guard-close` `MISSING`），并于 [worker-terminal.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-terminal.test.cjs) / [worker-terminal-entry.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/fixtures/worker-terminal-entry.cjs) 补充 `0600` 恢复与 `0644` 宿主替换拒绝两项确定性回归。
  3. [worker-native-product.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/src/worker-native-product.cjs) 新增可选 `registrationPublicationCoordination = false` 透传；在 [worker-terminal-fixture.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/fixtures/worker-terminal-fixture.cjs)、[worker-native-product-fixture.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/fixtures/worker-native-product-fixture.cjs) 及 [worker-native-startup.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-native-startup.test.cjs) 的 `competing composers` 用例显式开启 `registrationPublicationCoordination: true`。
- **本批实测**：
  - 8 文件回归（`worker-systemd`、`worker-terminal`、`worker-native-product`、`worker-lifecycle-check`、`worker-native-startup`、`worker-registration-publication`、`p2-consistency-audit`、`lb-temp-root`）：`createNativeProduct` 透传前为 **195/196（exit 1，913.660 秒）**（其中 7 文件 **185/185** 全通过，唯一失败为未启用发布协调的 `native replacement invocation` `BINDING_INVALID`）；
  - 补入 `createNativeProduct` 透传与 `nativeProductFixture` opt-in 后单独验证 [worker-native-product.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-native-product.test.cjs)：**11/11（exit 0，169.107 秒）**；
  - `npm run --silent check`（172/172）、`git diff --check`、只读 `temp:clean` 与 `--audit` 在最终编辑后执行见顶部摘要。
- **剩余问题与唯一下一步**：历史 v3/v4 无发布协调的边界用例（`#834`/`#851`/`#1381`）按设计未放宽；NS9 修复后尚未重跑全仓 `test:serial`。唯一下一步：重跑全仓 `npm run --silent test:serial`，确认 v5/terminal/native-product 失败清零并裁定 `M-P2-NATIVE-STABILITY-01` 收口与遗留 v3/v4 边界处置。

### 1.4 全仓串行回归复测（NS10，2026-11-25）

- **执行命令与证据**：未修改 `src/`、配置或运行环境，执行 `npm run --silent test:serial`，原始 `full.tap` 与退出码保存于受管证据目录 `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-Rz4PNg/`。
- **实际结果**：共 **1987 项，1986 通过 / 1 失败，exit 1，4159.811 秒**（`cancelled=0`、`skipped=0`、`todo=0`）。NS8 的全部 7 项失败及全仓全部 v5、`worker-systemd`、`worker-terminal`、`worker-native-product`、`worker-lifecycle-check`、`worker-native-startup` 与 `registration-publication-v1` 用例均已通过。
- **唯一失败用例**：`#985` `event review explicit v3: unified-v2 registered live snapshot remains denied for events, leases, READY and admission`（[worker-event-readiness.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-event-readiness.test.cjs#L33)），于显式旧 v3 策略（`registration-readonly-v1`，不支持发布协调）启动阶段由 guard 报 `STATE_FILE / NAMED / IDENTITY` 拒绝（`cause='ACQUIRE_UNVERIFIED'`）。
- **剩余问题与唯一下一步**：因未放宽 v3 边界且 `fail=1`，按规则暂维持 `M-P2-NATIVE-STABILITY-01` 未完全全绿收口状态，`ROLLOUT`/`P3` 不提前。唯一下一步：由用户裁定遗留显式 v3 边界处置（确认保持 v3 严格拒绝并收口 `M-P2-NATIVE-STABILITY-01` 转入阶段 B 剩余子项与阶段 C，或单独处理 v3 测试期望）及已验证 `src/` 变更的本地提交授权评估。

### 1.5 有条件收口、本地检查点与阶段 C 准备（2026-11-25）

- **显式 v3 边界与安全不变量确认**：保留 NS10 `1986/1987`（`#985` 失败）及独立复测 [worker-event-readiness.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-event-readiness.test.cjs) `14/14`（98.269 秒）原始记录，未放宽 v3 校验。`#985` 触发时 guard 在旧 v3（无发布协调）下以 `ACQUIRE_UNVERIFIED` 失败关闭，不授予权限、不获取租约、不延长截止 `T`、不绕过发布协调，不破坏关键安全不变量；按用户裁定将其记为已知稳定性风险并**有条件收口** `M-P2-NATIVE-STABILITY-01`（不宣称 NS10 零失败）。
- **C6 异常矩阵与 5 类 diff 点本机契约**：[worker-native-product.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-native-product.test.cjs) 已补齐 3 项 C6 异常矩阵（写权限变更、deadline 篡改 `WORKER_TERMINAL_SCOPE_CHANGED` 零 stop 失败关闭、`worker` 替换 `InvocationID` 永不 stop/接管）；[worker-baseline-diff.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-baseline-diff.test.cjs) 已完成生产 `start()` 入口普通 `Jobs` 与 `Worker opt-in` 5 类 diff 点本机契约对比（仅本机证据，不冒充真实 ChatGPT 网页验收）。
- **本地检查点与阶段 C 准备**：基础 18 个 `src/` 与测试/文档变更已落盘于 `c839ebd`（`codex/tailscale-funnel-readiness`）；已在独立开发分支 `codex/worker-stage-c` 建立本地检查点（不 push、不合并 `main`、不发布），并交付阶段 C 独立验收方案、owner 操作/回退步骤与可复制 ChatGPT 提示词 [CHATGPT_MCP_WORKER_OPTIN_TEST_PROMPT.md](file:///home/cat/mcp/LocalBridge-Linux-RK3588/docs/CHATGPT_MCP_WORKER_OPTIN_TEST_PROMPT.md)。

### 1.6 阶段 C 真实网页验收归档与阶段 D 清单复核（2026-11-26）

- **阶段 C 第三轮真实 ChatGPT 网页版 MCP 验收归档**：已将远程落盘报告归档至 [CHATGPT_MCP_WORKER_OPTIN_REPORT.md](file:///home/cat/mcp/LocalBridge-Linux-RK3588/docs/CHATGPT_MCP_WORKER_OPTIN_REPORT.md)（22,689 字节，SHA-256 `cdf9ca7d2bbab98e43fffb125be716bae561f89c4271b9efbcaeb7a1abbb0408`）。本轮 35 次真实调用 **29 PASS / 6 REFUSED / 0 FAIL**：5 类 diff 点（`worker-prototype`、`isolated-worker-mcp-v1`、`worker-process`、`acrossExplicitMaintenanceHandoff=true`、`archiveState=complete` + `archivedLog`、`sourceRuntimeInstanceId == workerRuntimeInstanceId`）、E1–E4 乐观锁与补丁、F1–F4 真实 Worker 作业、G1 凭据隔离、H1 错误契约与 K2 报告落盘全部通过；保留项为 G2 `/tmp` 跨调用写入隔离实测（本轮仅做只读探针，本机 `test/sandbox.test.cjs` 已有覆盖）、F5 显式维护交接（未授权，`NOT_TESTED`）与非 Git 测试目录限制。
- **阶段 D `RELEASE_CHECKLIST.md` 复核**：只读执行 `node scripts/entry-wiring-readiness-check.cjs --check`（12 项门槛中 `W3`/`W4`/`W6`/`R2`/`R4` 已 `cleared`；`R1` 随本次提交清零；剩余阻塞项为 `R3-release-result-current` 历史 `2026-10-08` `AUTO-RESULT`、`W1`/`W2`/`W5` 原生准入与 ROLLOUT 决策、`R5`/`R6` 恒定授权门禁）与 `npm run --silent temp:clean`（`legacy-1=0`、`legacy-2=0`）。按用户明确授权在 `codex/worker-stage-c` 执行本地提交并推送至 `origin`（不合并 `main`、`private: true` 不变、不提前 `ROLLOUT`/`P3`）。
- **阶段 D 发布基线刷新（2026-11-26 10:32，`--skip-service`，未提交）**：在 `codex/worker-stage-c`（`e76e83a`）执行 `bash scripts/release-check.sh --skip-service`（不跑 `bridge-check local`/`desktop-check`/`panic`，不中断服务），退出码 `1`，`RESULT: FAIL (1 failed step(s))`：
  - `npm test`（默认并发）：**1991 项，1988 PASS / 3 FAIL / 0 SKIP / 0 CANCELLED，711.618 秒，exit 1**；原始日志 `/home/cat/.local/state/localbridge-linux/release-checks/20261126-103212-npm_test.log`；3 项失败分别为：① `test/mcp-feedback.test.cjs:162`（`os.tmpdir()` 受环境变量 `TMPDIR` 影响与 `system-tmp` `/tmp` 不一致）；② `test/worker-control-registration.test.cjs:934`（v4 `LEDGER_OBSERVATION` 已知并发登记竞争）；③ `test/worker-native-product.test.cjs:176`（并发负载下 `after-publish` `PUBLICATION_CHECK` 竞争，独立运行已通过）。
  - `npm run check`：**PASS**；`bridge-check local` / `desktop-check`：**SKIP**；`docs/RELEASE_CHECKLIST.md` `AUTO-RESULT` 已刷新为 `20261126-103212`。
  - 复核结果：`entry-wiring-readiness-check --check` 报 `R3-release-result-current` 转为 `cleared`（**但 `R3 cleared` 不等于全量测试通过**，当前仍为 `RESULT: FAIL`），剩余 6 项阻塞（`W1`/`W2`/`W5`/`R1`/`R5`/`R6`）；`p2-consistency-audit --audit` **29/29（`ready: true`）**；`temp:clean` `legacy-1=0`/`legacy-2=0`；`git diff --check` 报 `docs/RELEASE_CHECKLIST.md:74`（脚本自动生成空白行尾随空格，未手工改写 `AUTO-RESULT`）。
- **阶段 D 修复与复测（2026-11-26 11:29，`codex/worker-stage-c` 本地提交）**：
  - 修复 [mcp-feedback.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/mcp-feedback.test.cjs#L164) 固定校验 `/tmp` 前缀（兼容默认与自定义 `TMPDIR`，双环境定向复测均通过）；修复 [release-check.sh](file:///home/cat/mcp/LocalBridge-Linux-RK3588/scripts/release-check.sh#L36) 生成 `AUTO-RESULT` 时剥离尾随空白；交付 G2/F5/K1/原始协议与 `M-P2-NATIVE-01` 剩余实机矩阵方案 [CHATGPT_MCP_G2_F5_SUPPLEMENT_PROMPT.md](file:///home/cat/mcp/LocalBridge-Linux-RK3588/docs/CHATGPT_MCP_G2_F5_SUPPLEMENT_PROMPT.md)。
  - 保留 `20261126-103212` 原始报告与日志后，重跑 `bash scripts/release-check.sh --skip-service`（报告 `20261126-112953`，exit 1，`RESULT: FAIL`）：`npm test`（默认并发）**1991 项，1988 PASS / 3 FAIL / 0 SKIP，714.106 秒**，其中 `mcp-feedback.test.cjs` 与 `worker-native-product.test.cjs`（14/14）全部通过；剩余 3 项失败为 2 项旧 v4 并发登记竞争（`PR1: lost finish-registration ACK`、`v4 registration workflow integration`，未放宽 v4 边界）与 1 项未提交工作区导致的 `entry-wiring-readiness-check.test.cjs` 门禁集合变化。
- **阶段 D 双轨发布检查与串行全量基线（2026-11-26 12:12，分支 `codex/worker-stage-c`）**：
  - 按用户批准的双轨测试策略升级 [release-check.sh](file:///home/cat/mcp/LocalBridge-Linux-RK3588/scripts/release-check.sh)（默认 `npm run test:serial`，提供显式 `--concurrent` 跑 `npm test`，在 `AUTO-RESULT` 记录 `git`、测试模式/命令、退出码与统计汇总，不将串行通过冒充并发通过），于干净检查点 `95ac34d` 推送至 `origin/codex/worker-stage-c`（保留 `20261126-103212` 与 `20261126-112953` 历史报告与日志）。
  - 在干净工作区执行 `bash scripts/release-check.sh --skip-service`（报告 `20261126-121258`，`test_mode: serial`，exit 1，`RESULT: FAIL (1 failed step(s))`）：`npm run test:serial` **1991 项，1988 PASS / 3 FAIL / 0 SKIP / 0 CANCELLED，4266.845 秒**；`npm run check` **PASS**；`git diff --check` 干净。
  - 3 项失败定位：① `#168` [entry-wiring-readiness-check.test.cjs:75](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/entry-wiring-readiness-check.test.cjs#L75) 因 `R3-release-result-current` 已 `cleared` 使阻塞门禁数由 6 降为 5（已同步更新该断言并定向复测通过）；② `#801`（旧 v3）与 `#913`（旧 v4）为无发布协调历史路径的 `LEDGER_OBSERVATION` 失败关闭竞争（未放宽 v3/v4 边界，不破坏安全不变量）。全仓 v5、`worker-systemd`、`worker-terminal`、`worker-native-product`、`worker-baseline-diff`、`worker-entry-lifecycle`、`mcp-feedback` 全部通过。
- **阶段 C 轻量补测记录（2026-11-26 晚，G2 / F5）**：
  - **G2（`/tmp` 与 `/dev/shm` 跨调用写入隔离，`20261126-r4`）**：**PASS**。两条独立 `run_command`（`5ec51e3c-...` 写入 5 字节探针、`6f870103-...` 校验双路径均不存在并输出 `G2_ISOLATED_OK`），同属 `W1=048f3115-...` 且 `sandboxed=true`。
  - **F5（显式维护交接，`20261126-r5`）**：**核心结果通过，保留 2 项步骤证据缺口**。原作业 `64051434-c7c0-4726-9d77-4036e7aa8045`（`W1=65b7508e-151e-443e-9315-18759e03fe63`）完成返回 `exitCode=0`、`archiveState=complete`、`archivedLog.content="F5_DONE_20261126-r5\n"`、`f5_counter_20261126-r5` 严格 1 字节 `"x"`（无自动重放）；因接手时作业已结束，未截获交接前 `runtimeInstanceId_1` 对比与交接后释放前运行中间态快照，按实记录不夸大。
  - 已将通用 3 终端启动模板（自动读取 `worker-ready.json` 与 `prototype.json`）及 §3 G2/F5 最小化补测步骤整合至 [CHATGPT_MCP_WORKER_OPTIN_TEST_PROMPT.md](file:///home/cat/mcp/LocalBridge-Linux-RK3588/docs/CHATGPT_MCP_WORKER_OPTIN_TEST_PROMPT.md)。
  - 按用户授权执行 `npm run temp:prune`（`removed=414, failures=0`），复核 `npm run temp:clean` 全部归零（`fixed-root=0, legacy-1=0, legacy-2=0`）。当前本机非授权技术门禁已全部 `cleared`，后续仅余需用户明确决策/授权的门禁（`W1`/`W2`/`W5` 原生准入与 `ROLLOUT`、`R5`/`R6` 发布与公开授权）。
- **分支集成与 `M-P2-NATIVE-01` 隔离实机取证（2026-11-26，集成主线 `codex/tailscale-funnel-readiness`）**：
  - 按授权将 `codex/worker-stage-c`（`9e856c6`，6 提交/8 文件/0 `src/` 改动/0 敏感泄露）以 `--no-ff` 合并至 `codex/tailscale-funnel-readiness`（`6e4c0da`）并推送至 `origin`；`main`（`33fec0d`）保持未动。
  - 加固 [native-product-triple-real-check.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/scripts/native-product-triple-real-check.cjs#L340-L370) `emergencyCleanup`：强制核验原 `InvocationID`、`MainPID`、`ControlGroup` 与共同截止 `T` 后方可执行单次 `stop`，任何缺失/换代/超时均拒绝停止并记录 `emergencyCleanupRefused`；同时显式记录 `timing`（45s 启动预算 / 51s 清理上限 / 共同截止 `T` / 实际耗时），新增 2 项确定性回归，[native-product-triple-real-check.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/native-product-triple-real-check.test.cjs) + [native-product-triple-evidence-check.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/native-product-triple-evidence-check.test.cjs) **30/30 PASS**。
  - 执行已授权隔离实机取证（`allowStop=false`、0 残余 unit）：① 三角色组合 `ntr-3ee77cb0d004`（耗时 `17987ms`、`T=2026-11-26T14:10:30.761Z`、`admitted=false`）独立复核 **19/19 PASS**；② 缺失目标异常分支 `startup-absent-target-real-6dd47170c002e2c3dae5c5318d919146`（耗时 `622ms`、`noAbortStop=true`）独立复核 **20/20 PASS**。`outOfIsolationBoundary` 异常分支（`unit-retained`/`ActiveState=failed`/`generation-confusion`）、`admitted=true` 及真实 unit 版 C5/C6 专用执行器待专项授权后再实施。

---

## 2. 近期已完成里程碑速览（2026-11-19 ~ 2026-11-22）

| 日期 | Milestone | 状态 | 核心交付与边界（详情见 `docs/project_plan_backup.md`） |
|---|---|---|---|
| 2026-11-22 | `M-P2-LOCAL-REGRESSION-01` | 已完成盘点 | 新增 `npm run test:serial`，两轮串行全仓从 1901/1936 收敛到 1934/1937；修复权限（0600）、bwrap `/tmp` 语义、审计 CLI 契约与多类 fixture 清理 |
| 2026-11-22 | `M-P2-ENTRY-WORKER-LIFECYCLE-01` | 已完成 | 新增共享入口生命周期 `src/worker-entry-lifecycle.cjs` 接入 `server.cjs`/`bridge.cjs`/`worker-mcp.cjs`，补齐 HTTP 监听关闭、panic、维护 detach 与 Bridge 状态，21/21 回归通过 |
| 2026-11-22 | `M-TEST-TEMP-MIGRATION-02` | 已完成 | 测试与 scratch 迁移至 `mkTempDir(prefix)` 固定根 `~/.local/share/localbridge-test/tmp/`（116 项白名单前缀），保留 `system-tmp` 与 `credential-state` 例外并新增静态防回退 |
| 2026-11-21 | `M-P2-PROGRESS-CONSISTENCY-01` | 已完成 | 纠偏 `entry-wiring-readiness-check.cjs` W3/W4 过度阻塞与 `native-evidence-inventory-check.cjs` 台账状态；交付 `scripts/baseline-evidence-capture.cjs` |
| 2026-11-20 | `CHATGPT-MCP-BASELINE-ROUND2-01` | 第二轮归档 | 网页版第二轮续测 26 次调用（0 FAIL / 3 REFUSED / 10 NOT_TESTED），归档副本 `docs/CHATGPT_MCP_BASELINE_REPORT_ROUND2.md` |
| 2026-11-19 | `M-P2-RELEASE-SCOPE-01` | 已完成 | 正式化版本 `0.5.2`（`private: true` 不变），历史材料排除出发布范围（见 `docs/RELEASE_CHECKLIST.md`），固化 R6 公开仓库前置门禁 |
| 2026-11-19 | `M-P2-ENTRY-WORKER-OPTIN-01` | 已完成 | 按 D2/D3 新增 `src/worker-backend-optin.cjs`，三生产入口（`lb` / `bridge` / `server`）支持 local-only 显式 opt-in，失败关闭且默认仍普通 `Jobs` |
| 2026-11-19 | `M-P2-NATIVE-C1-C4-REAL-01` | 已完成取证 | 按 D1 完成隔离三角色真实产品组合取证（`ntr-b9a8cbb80915`，19/19 独立复核）；`admitted=false` / `deploymentReady=false` 不变，不构成 C1–C4 验收通过结论 |

---

## 3. 后续开发路线（A→D）与跨阶段不变边界

- **阶段 A（补基线取证）**：本地取证工具 `scripts/baseline-evidence-capture.cjs` 已交付；待 owner 在私有终端抓原始 `tools/list` / `_meta.localbridge.requestId` / `structuredContent.error` 及隔离工作区 J1 权限拒绝。
- **阶段 B（Worker 稳定性与生命周期收口）**：收口 `M-P2-NATIVE-STABILITY-01` 与 `M-P2-NATIVE-01` 剩余子项（含 C5/C6 异常矩阵、正式 unit 维护替换评审与报告 5 类 diff 点）。
- **阶段 C（Worker 对比测试）**：在 Worker opt-in 下用基线提示词重跑 A–L 并与第二轮快照逐项 diff，满足 ChatGPT 插件自定义 MCP 测试确认正常。
- **阶段 D（发布收口 / ROLLOUT / P3）**：D5 公网入口联调（单独授权）、刷新过期 `AUTO-RESULT`、清全量 `npm test` 剩余失败、按 `RELEASE_CHECKLIST.md` 复核范围、D6 用户单独点名公开。
- **不变边界**：`admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false`、默认普通 `Jobs`、`private: true`、51 秒绝对窗口与 `allowStop=false` 均保持不变；`P3` 与 `M-P2-ROLLOUT-01` 不提前实施。

---

## 4. 自动化审计与归因基线锚点（勿删）

> 以下记录由 `scripts/p2-consistency-audit.cjs` 与 `scripts/source-change-baseline-check.cjs` 只读校验，精简计划时必须完整保留原文关键标记；各批次完整详录见 `docs/project_plan_backup.md`。

- **ROLLOUT 设计决策（M-ROLLOUT-DESIGN-01）**：用户于 2026-11-10 对完整 C3-B 三角色真实窗口、放宽 51 秒上限及修改生产时间常量三项裁定为**全部否决**（三项均否），优先转向 `M-P2-ROLLOUT-01` 设计评审，不切换正式后端。
- **D1 授权与产品语义边界**：D1 已由用户于 2026-11-19 点名授权（解除 BLOCKED 进行一次隔离 C1–C4 真实产品组合取证，产品语义保持 `admitted=false` / `deploymentReady=false`，51 秒绝对窗口未放宽，已取证但不构成 C1–C4 验收通过结论）。
- **公开仓库前置裁定**：用户于 2026-11-19 决定**暂不公开仓库**，`private: true` 保持不变，须待 Worker 服务功能开发完毕 → ChatGPT 插件接入自定义 MCP 测试 → 确认功能一切正常后，由用户单独授权公开。
- **生产源码改动裁定解除与归因基线**：用户已于 2026-11-19 解除既有裁定，允许提交这 7 个 src/；判定规则未改，红随提交自然消失。7 项历史归因登记批次与文件如下：
  - `M-P2-NATIVE-STARTUP-ABORT-01`：`src/worker-native-startup-abort.cjs`、`src/worker-native-product.cjs`、`src/worker-native-startup.cjs`、`src/worker-systemd.cjs`
  - `M-P2-ENTRY-WORKER-OPTIN-01`：`src/worker-backend-optin.cjs`、`src/server.cjs`、`src/bridge.cjs`
- **历史连续批次编号索引（第一批至第十四批，详录见 `docs/project_plan_backup.md`）**：

**2026-11-10 第一批：收尾与统一验证（已完成）。**
**2026-11-10 第二批：遗留失败清理（已完成）。**
**2026-11-10 第三批：工作区路径失效容错与修复闭环（M-AVAIL-01，已完成）。**
**2026-11-10 第四批：全失效工作区启动边界与运维可见性闭环（M-AVAIL-02，已完成）。**
**2026-11-10 第五批：实机 manager 通知接受与单元身份验收（M-P2-REAL-01，已完成）。**
**2026-11-10 第六批：双真实 transient unit 协同与有界清理验收（M-P2-REAL-02，已完成）。**
**2026-11-10 第七批：C3-B 真实窗口授权材料与独立证据复核（M-P2-C3B-PLAN-01，已完成）。**
**2026-11-10 第八批：C3-B 隔离停止矩阵与期限撤权真实验收（M-P2-REAL-03，已完成）。**
**2026-11-10 第九批：三 unit 真实身份验收与 C3-B 窗口冲突评估（M-P2-REAL-04，已完成）。**
**2026-11-10 第十批：M-P2-ROLLOUT-01 设计评审（M-ROLLOUT-DESIGN-01，已完成）。**
**2026-11-10 第十一批：P2 阶段性收尾与一致性审计（M-P2-CONSISTENCY-01，已完成）。**
**2026-11-11 第十二批：M-P2-STABILITY-01 worker 登记竞争稳定性收尾（已完成）。**
**2026-11-11 第十三批：文档纠偏（M-P2-REG-03 决策落地，已完成）。**
**2026-11-11 第十四批：运行环境来源核查（只读，已完成）。**
