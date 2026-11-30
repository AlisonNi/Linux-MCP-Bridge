# LocalBridge Linux / RK3588 项目总计划与交接手册

**2026-11-25 当前：M-P2-NATIVE-STABILITY-01 已完成方案 A1 落地后的全仓串行回归验证，仍未全绿收口，里程碑未完成。** 本批未改 `src/`，以 `npm run --silent test:serial` 执行全仓 1984 项串行测试：**1977 通过 / 7 失败、exit 1（3609.633 秒，cancelled/skipped/todo=0）**，证据目录 `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-jNAoUW`。新增 `registration-publication-v1` 相关 18 项验收与 5 项设计复核均全通过；7 项失败仍集中在未启用发布协调的既有路径竞争与原生/终端退出观察（v3 `CURRENT/LINKS`、默认未启用的 `lifecycle-check`/`native-startup` 登记拒绝、`A26` `/proc` `ENOENT`、`PR1` 断言及 `native-product`/`worker-terminal` `guard-close`/`controller` 收尾未核实），如实保留、未重复跑绿或掩盖。`npm run check`（172/172）、`git diff --check`、只读 `temp:clean` 与一致性审计 **28/29、ready=false** 见 NS8（唯一红仍为 16 个未提交 `src/` 文件）。默认普通 Jobs、`admitted=false` / `deploymentReady=false` / `c1c4EvidenceClaimed=false`、`M-P2-NATIVE-01` 未完成、`P3` 与 `ROLLOUT` 不提前；本批不构成 C2 准入结论。唯一下一步：评估在保持默认兼容边界的前提下，是否在指定 v5 本机组合/测试入口显式开启 `registrationPublicationCoordination` 并排查剩余 7 项中的 `guard-close` / `controller` 收尾及 `/proc` `ENOENT` 竞争。

**2026-11-24 前一批：M-P2-NATIVE-STABILITY-01 已按用户裁定（选项 A1）完成默认关闭的三槽位发布协调屏障实现与验证；里程碑未完成。** 本批零真实 unit/公网/硬件/Git 写入，在 `src/` 新增 [worker-registration-publication.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/src/worker-registration-publication.cjs)（`0600`）并在 10 个既有 `src/` 模块完成显式 opt-in 接线：`registrationPublicationCoordination` **默认 `false`**，仅当显式搭配 `LIR1_REGISTRATION_POLICY`（v5）与 `registrationReleaseCoordination: true` 时启用 `registration-publication-v1`（按单调三槽位 `state-registering` -> `ledger-active` -> `ledger-complete` 执行 `prepare-registration-publication` / `finish-registration-publication` 排空与哈希校验），v3/v4、默认 v5 释放协调及普通 `Jobs` 行为保持不变。新增 [worker-publication-wire.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/fixtures/worker-publication-wire.cjs) 与 18 项验收/故障/反例测试 [worker-registration-publication.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-registration-publication.test.cjs)（18/18）；8 文件登记协调相关回归 **319/319（exit 0，358.678 秒）**；`npm run check`、`git diff --check`、审计与临时目录测试及一致性审计 **28/29、ready=false** 见 NS7（`no-production-source-changes` 如实反映既有 5 项 + 本批 11 项 `src/` 变更，未修改审计判定或 `source-change-baseline-check.cjs`）。默认普通 Jobs、`admitted=false` / `deploymentReady=false` / `c1c4EvidenceClaimed=false`、`M-P2-NATIVE-01` 未完成、`P3` 与 `ROLLOUT` 不提前；本批不构成 C2 准入结论。唯一下一步：结合 A1 开关评估是否以 `test:serial` 重跑全仓回归收口 `M-P2-NATIVE-STABILITY-01`（历史 v5/LIR1 原始启动检查点仍待补充观测）。

**2026-11-22 前一批：M-P2-NATIVE-STABILITY-01 已交付确定性复现与退出观察修复，登记稳定性仍未收口，里程碑未完成。** 修复原生驱动在同一进程的正向 /stat 后遇到 ENOENT 或同起始 ticks 的 Z/X 时误报不可恢复错误的问题，复用已有受原期限约束的只读轮询，不新增 stop 或重试预算。修复前 15 项矩阵 7 通过/8 失败，修复后受控矩阵 24/24；真实退出交错的旧驱动对照按预期 unverified，修复版完成 closed。15 文件相关回归 **549 项、544 通过/5 失败，exit1**；补充固定诊断后的定向复核 10/10，不能覆盖原批次红。确认旧 v3 的 NAMED/CURRENT 身份拒绝边界；v5/LIR1 的原始启动失败仍缺具体检查点，未放宽 links/identity 校验或切换旧用例策略。下一批继续本里程碑的登记发布协调设计与反例闭环，涉及新核心协议时先给出可审阅方案，再由用户决策。审计仍 **28/29、ready=false**，唯一红现为 5 个未提交 src 文件。默认普通 Jobs，admitted=false / deploymentReady=false / c1c4EvidenceClaimed=false；本批不构成 C2 准入结论。M-P2-NATIVE-01 未完成，ROLLOUT/P3、正式 unit 维护替换、C5/C6 与真实客户端验收不提前。未操作真实 unit、公网、硬件、部署或 Git 写入。

**2026-11-22 前一批：M-P2-LOCAL-REGRESSION-01 已完成两轮串行全仓盘点与确认缺陷修复，全绿验收仍未完成。** 第一轮 1936 项、1901 通过/35 失败；修复后第二轮 1937 项、1934 通过/3 失败，均 exit1，不能合并为通过。已修正运行时代码本机权限、MCP 私有 /tmp 用例语义、审计 CLI 测试契约与多类 fixture 清理；新增 test:serial 并保留两轮原始日志及输入指纹。串行仍出现原生登记/收尾拒绝，不能仅归因于并发或环境；下一批 M-P2-NATIVE-STABILITY-01 优先建立确定性复现与有界修复，暂不扩大正式 unit 维护功能。审计原规则仍 **28/29、ready=false**，唯一红为既有 4 个未提交 src 文件。默认普通 Jobs，admitted=false / deploymentReady=false / c1c4EvidenceClaimed=false；本批不构成 C2 准入结论。M-P2-NATIVE-01 未完成，ROLLOUT/P3 不提前；C5/C6、真实客户端与正式 unit 维护替换仍待完成。未执行真实 unit、公网、硬件、部署或 Git 写操作，当前无需新增用户产品决策。

**2026-11-22 前一批：M-P2-ENTRY-WORKER-LIFECYCLE-01 已完成正式入口的本机生命周期闭环。** 复用 PrototypeBackend，新增共享入口收尾模块并用于 `start()` / `startWorkerMcp()`；补齐 HTTP 监听关闭、到期/撤权 completion、panic 原因、显式维护 detach、Bridge 状态和可执行入口 opt-in。正式入口最终回归 21/21、相关既有回归 48/48、产品组合 15/15；同时修复回归发现的 Bridge fixture 清理遗漏及三类 owner 死亡用例的旧 /tmp 清理判据。审计仍按原规则 **28/29、ready=false**，唯一红为本批 4 个未提交 `src/` 文件；相关审计 CLI 测试实际失败，不宣称全仓通过。默认普通 Jobs、`admitted=false` / `deploymentReady=false` / `c1c4EvidenceClaimed=false` 保持，本批不构成 C2 准入结论；`M-P2-NATIVE-01` 未完成，ROLLOUT/P3 不提前。服务 detach 不证明 owner 子进程替换；`lb maintenance` 仍只读盘点，正式 unit 维护替换、C5/C6 与真实客户端验收仍待完成。未执行真实 unit、公网、硬件、部署或 Git 写操作。下一批为 `M-P2-LOCAL-REGRESSION-01`，详见本批专章。

**2026-11-22 前一批：M-TEST-TEMP-MIGRATION-02 已完成测试临时目录规范迁移与批次验证。** 按上批 PC4 优先项执行：普通测试/验证 scratch 统一走 `mkTempDir(prefix)` 与唯一 0700 固定根；bwrap 私有 /tmp、不可信祖先反例、state root 凭据/socket fixture 通过受限前缀与显式 location 保留必要例外；同步归档 fixture 改异步创建，补 sandbox/gitignore 辅助函数遗漏的 after 清理，缩短原生 fixture 前缀保持 107 字节 socket 上限。scripts/test 扫描不再有分散的测试 mkdtemp，只保留助手内部创建及两处运行期凭据注册状态；生产 ready transport 的相邻 artifact staging 不重定位。新增静态防回退覆盖 scripts/test/src 与 116 项唯一前缀。批次各组均通过，未执行/宣称全量 npm test；原有 376 项历史残留未删除。下一完整里程碑为 `M-P2-ENTRY-WORKER-LIFECYCLE-01` 的本机生命周期矩阵与缺口实现。默认普通 Jobs、`admitted=false` / `deploymentReady=false` / `c1c4EvidenceClaimed=false` 保持，本批不构成 C2 准入结论；`M-P2-NATIVE-01` 未完成，ROLLOUT/P3 不提前。未改生产 src、时间常量、运行配置或授权；未启停真实 unit、操作公网、执行 Git 写操作。详见本批专章。

**2026-11-21 前一批：M-P2-PROGRESS-CONSISTENCY-01 已完成当前进度复核与本机工程纠偏。** 当前版本 `0.5.2` / `private: true`；普通 Jobs 默认，三生产入口的 local-only Worker 显式 opt-in 已实现并有本机集成测试，不能再写成“仅实验 wrapper 生效”。11-19 指定三角色真实产品组合证据本日只读复核 19/19，但 C1–C4 取证不等于完整验收，本批不构成 C2 准入结论，C5/C6 与异常矩阵仍未闭合，`M-P2-NATIVE-01` 未完成。普通 Jobs 网页第二轮已执行项无 FAIL、仍有 NOT_TESTED，完整基线未完成；本地原始协议抓取已具备并在本批修复响应对应性/异常脱敏。默认 Jobs 是应保持的不变式，`createNativeProduct()` 的 session 不是 Jobs backend，二者均不应被当成 opt-in 接线失败。发布门槛继续 blocked，`admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false`、ROLLOUT/P3 未实施；无 Git 写入、真实 unit、公网、业务工作区调用或存量临时目录删除。独立证据、本批改动、验证及调整后的任务顺序见下方 `M-P2-PROGRESS-CONSISTENCY-01`；历史批次保留，本段覆盖过时的当前状态判断。

**2026-11-19 前一批：M-P2-RELEASE-SCOPE-01 已按用户裁定解除既有裁定、正式化版本号并完成本地提交。** 用户 2026-11-19 明确裁定：①「可以解除既有裁定、允许提交」；②「可以把 -dev 版本号正式化、历史取证评审材料不纳入发布范围」；③「目前不打算公开仓库，需要确认完成接入生产入口的 worker 服务功能开发完毕之后经过 ChatGPT 插件功能接入自定义 MCP 服务进行测试之后确认功能一切正常才可以公开仓库」。**产品语义保持**：`admitted=false` / `deploymentReady=false` / `c1c4EvidenceClaimed=false`，默认仍普通 Jobs，本批**不构成 C2 准入结论**、不构成 C1–C4 验收通过结论，`M-P2-NATIVE-01` 未完成、P3 与 ROLLOUT 未实施。① **裁定解除（逐字记录，供归因基线机器核对）**：用户已于 2026-11-19 解除既有裁定，允许提交这 7 个 `src/` 变更；判定规则未改，红随提交自然消失——审计的 `sourceChanges.length === 0` 判定、`git status --porcelain` 取数与 `scripts/source-change-baseline-check.cjs` 的只读契约一字未改；7 项归因基线转为历史归档，任何新出现的未登记 `src/` 改动仍报 `unattributed`。② **版本正式化**：`package.json`、`src/server.cjs`、`src/atspi_helper.py` 统一为 `0.5.2`；`docs/` 内历史版本注记与 AUTO-RESULT 快照按历史时点保留，未改。③ **发布范围**：历史取证评审材料不纳入发布范围，排除清单与纳入范围写入 `docs/RELEASE_CHECKLIST.md`；`private: true` 保持不变。④ **公开仓库前置条件**：Worker 服务功能开发完毕 → ChatGPT 插件接入自定义 MCP 服务完成测试 → 确认功能一切正常 → 用户单独点名授权，四者缺一不可；新增门槛链 R6（恒定阻塞）与 D6 决策点、审计第 29 项 `public-repository-preconditions` 机器固化。⑤ **提交**：本批按显式白名单做**本地** `git commit`，未推送到 `origin`（推送需单独点名授权）、未改仓库可见性、未开公网、未做 ChatGPT 实网联调。⑥ **验证**：见专章 S9。⑦ **边界**：`no-production-source-changes` 变绿是工作区干净的自然结果，不是改判定或刷绿；`testsPassed` 仍按全量结果如实记录，默认并发全量 `npm test` 仍受 IDE turn 级删除保护影响，**未宣称通过**。⑧ **提示词交付（本批新增）**：`docs/CHATGPT_MCP_BASELINE_TEST_PROMPT.md` 提供可整段复制的网页版 ChatGPT 自定义 MCP 基线验收提示词，A–L 共 12 组场景系统检验**接入 Worker 生成功能前**的普通 Jobs 默认路径各项能力，并冻结「Worker 接入前基线快照」供后续 Worker 测试逐项对比；事实附录逐项对应真实工具/字段/数值/错误码，报告只是人工复核输入，不使 R6 变绿、不构成公开授权。⑨ **2026-11-20 首轮验收复核**：网页版 `test-mcp` 首轮在 G 组中止（FAIL、33 次调用、H–L 五组 `NOT_TESTED`）；只读复核确认 A–F 全部字段与源码一致，G 组 `.ssh VISIBLE` 是 bwrap `--tmpfs` 遮蔽后的空目录节点（本机实测 `EXISTS entries=0`），属提示词 G2 判据误用而非隔离缺陷，判据已修正并新增 G5；**验收仍未完成**，G 组须按新判据重测、H–L 须补测，公开前置第 ②③ 项未满足，R6 仍恒阻塞。报告原文按排除清单留在业务工作区、不纳入发布范围。⑩ **2026-11-20 第二轮续测与报告归档（用户点名归档）**：owner 侧网页版 `test-mcp` 按修正判据完成第二轮续测，G 组凭据目录条目数实测 5 项全 PASS（`.ssh`/`.gnupg` 为 `EXISTS entries=0`，`.aws`/`.config/gcloud`/`.kube` 为 `ABSENT`）；上一轮「目录存在即失败」的 G2 判据不适用、不再沿用，本轮 PASS 仅由本轮实际执行结果支持。26 次 MCP 调用中 23 次正常、3 次预期拒绝/校验拦截，本轮已执行场景 `FAIL=0`、`REFUSED=3`、`NOT_TESTED=10`；成功响应原始 `_meta.localbridge.requestId` 网页未展示，未填补或推断。完整基线验收**仍未完成**：A1 原始 `tools/list`、H2/H3 原始响应封装层、J1 最小权限拒绝、真实传输中断、桌面工具、Worker opt-in、systemd、公网窗口生命周期与 C1–C6 取证等仍属 `NOT_TESTED`，不因 G 组通过而合并为通过。用户明确要求归档，故将第二轮报告副本纳入 `docs/CHATGPT_MCP_BASELINE_REPORT_ROUND2.md`（字节与业务工作区原件一致，SHA256 `33d81f0c841beb60d8e35879cfeccfa0c02bf1c7d6f329125957f711e351e14f`；首轮报告与其他既有文件保留）；此为**用户本次覆盖** ⑨「报告不纳入发布范围」的时点约定，原件仍留在业务工作区，未来公开仓库前仍须按 `RELEASE_CHECKLIST.md` 第四节重新复核范围。该报告只作独立留证与未来逐项 diff，**不使 R6 变绿、不构成公开仓库/后端切换/部署就绪授权**，`admitted=false` / `deploymentReady=false` / 默认普通 Jobs / `private: true` 均不变。下一批：按剩余 `NOT_TESTED` 子项继续补测 → D5 公网入口联调单独授权 → Worker 功能开发完毕 → 确认功能一切正常后再评估公开仓库。⑪ **2026-11-20 后续开发路线（用户点名先写入计划再开工）**：基于第二轮基线结果，正式确立 A→D 四阶段——**A 补基线取证**（本地直连抓原始 `tools/list` JSON / `_meta.localbridge.requestId` / 结构化错误层，另建 `write=false`/`commands=false` 隔离工作区测 J1，owner 授权下测并发与恢复语义；不改生产默认、不启 Worker）→ **B 开发 Worker 功能**（公开前置①，当前最大真实缺口：让 opt-in 后端真正可用，完成报告 5 个 diff 点，闭合 `M-P2-NATIVE-01`，保持默认普通 Jobs 与 `admitted`/`deploymentReady=false`）→ **C Worker 对比测试**（前置②③，同一提示词在 Worker opt-in 下重跑 A–L 并与第二轮快照逐项 diff）→ **D 发布收口**（前置④ + ROLLOUT：D5 公网联调、刷新过期 `AUTO-RESULT`、修全量 `npm test` 红、复核报告副本发布范围、D6 用户点名授权）。详细任务、判据与边界见专章 `BASELINE-EVIDENCE-ROADMAP-01`。本批先把路线写入计划并从阶段 A 开工；四阶段均不使 R6 自动变绿，公开仍需 D6 单独授权。

**2026-11-19 前一批：M-P2-ENTRY-WORKER-OPTIN-01 已按用户点名授权执行 D2/D3——生产入口显式 opt-in 接 Worker 后端已真实落地，默认仍普通 Jobs，`deploymentReady=false`。** ① **口径批判性复核（回答用户第 2 问）**：只读源码复核确认历批「必须 C1..C6 全证据 / 改 51 秒窗口 / 改 `allowStop` / 必须接 `createNativeProduct()`」对**接线**并非真实技术必要——它们是取证、准入、验收与授权语义，不是 `createApp` / `bridge.cjs` / `scripts/lb` 的运行时依赖；且 `createNativeProduct().start()` 返回的 session 仅 `port/status/handoff/stop`，**不是** `Jobs` 兼容 backend，历批把两层对象混为一谈。真实必要的只有四类工程约束：`WORKER_BACKEND_OPT_IN_INVALID` 条件化投影、与 `PrototypeBackend` 契约兼容的装配器、显式 opt-in + 失败关闭 + 公网互斥、后端生命周期边界。本批**未改**任何准入字段、51 秒窗口或 `allowStop`。`admitted=false` 保持，本批接线**不构成 C2 准入结论**、不构成 C1–C4 验收通过结论。② **D2 真实接线**：新增 `src/worker-backend-optin.cjs`（`LOCALBRIDGE_WORKER_BACKEND=1` + 精确 ACK `I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN` + 四必填字段；绝对规范化路径、同目录 `worker.sock`、UUID 身份、`until` ≤30 分钟；任何不合格请求抛 `WORKER_BACKEND_OPT_IN_*`、attach 失败抛 `WORKER_BACKEND_ATTACH_FAILED`，**绝不静默回退普通 Jobs**）；`src/server.cjs` 的 `start()` 新增可选 `commandBackend`、经 `appOptions()` 投影、新增 `WORKER_BACKEND_PUBLIC_GUARD_REFUSED`；`src/bridge.cjs` 的 `runBridge()`/CLI 经 `resolveWorkerBackend()` 装配并 `WORKER_BACKEND_PUBLIC_REFUSED` 拒绝公网组合；`scripts/lb` 按白名单透传 7 个环境变量、非 local 模式 `die`。**无 opt-in 时三入口行为与生成的 unit 字节完全不变**。③ **D3 归因**：`source-change-baseline-check.cjs` 的 `BASELINE` 4 → **7** 项（新增三个接线文件，批次 `M-P2-ENTRY-WORKER-OPTIN-01`），`npm run check` 清单 167 → **168**；边界区分 `productionEntryWired=true`（已接线）与 `productionEntrySelected=false`（默认未选中）；「按既有裁定如实保留红色 / 未提交 Git / 未改判定规则」全部保留。④ **门槛链同步**：W3 由「三入口零 backend 引用」修正为「默认是否仍普通 Jobs」（仍 blocking，因默认切换未授权，属语义修正非放宽）；新增 **W6** `optin-safety-invariants` 机器校验 7 项安全不变式（真实 `cleared`）；`productionEntryWired` 改为**从真实源码派生**、移除任一处即回落 `false`；门槛 10 → **11**，真实 `blockingCount=9`、`technicalBlockingCount=8`、`sourceChangeCount=7`；D2/D3 标记 `granted:true`。⑤ **验证**：`test/worker-backend-optin.test.cjs` **12/12**（含**真实 Worker 后端经生产 `start()` 服务 MCP** 的集成验证）、`test/entry-wiring-readiness-check.test.cjs` **12/12**（新增接线派生可回落与 W6 逐项可致失败两组注入）、`npm run check` 通过（168 项）、`git diff --check` 与 IDE 诊断干净；8 个受影响文件定向回归 **95 项 / 94 通过**，唯一失败为既有 CLI 红（测试假设 `--audit` 退出码 0，而审计按设计因保留红返回 `exit=1`，本批未改判定、未刷绿）；真实 `--audit` **28 项 / 27 通过**。⑥ **D4 前置**：`docs/RELEASE_CHECKLIST.md` 第四节与 `docs/COMMANDS.md` 已同步 opt-in 状态、7 个 `src/`、28 项审计与 opt-in 操作提示；只读核实 `origin`/分支/`0.5.2-dev`/`private: true`，未改 `package.json`、未提交或推送。**发现冲突**：提交这 7 个 `src/` 会使 `no-production-source-changes` 自动变绿，等同于解除 D3 明确保留的裁定，而用户授权 D4 时未明确解除该裁定，故本批不擅自提交。⑦ **未完成与边界**：D4 的 `git commit`/`git push` 与 D5 真实公网联调属不可逆/真实环境操作，本批**未执行**；`createNativeProduct()` 仍未接线；`M-P2-NATIVE-01` 与 P3 未实施、ROLLOUT 不实施。既有两项红如实保留：`no-production-source-changes`（7 个未提交 `src/`）与 `p2-consistency-audit` CLI 既有红。默认并发全量 `npm test` 仍受 IDE turn 级删除保护影响，**未宣称通过**，`testsPassed=false`。⑧ **临时目录盘点（AGENTS.md §9）**：本批只执行只读 `npm run temp:clean`（`lb-temp-cleanup.cjs --plan`），`generatedAt=2026-11-19T09:57:47.115Z`、`authorized=false`、`removed=0`；固定根 `~/.local/share/localbridge-test/tmp` 匹配 101 个测试 fixture（按当日保护窗口保留），两个历史遗留根（`$HOME`、项目父目录）均为 **0**，`failures=[]`。本批**未执行任何删除**（`--prune` 需显式 ACK 且未获点名授权）；历史遗留目录为何已为空不在本批可核实范围，故不声称由本批清理。 下一批：请用户裁定 D4 与 D3 裁定的冲突及发布语义（公开仓库 / `private` / `-dev` 版本号 / 历史评审材料范围）→ 再执行 D4 本地提交 → D5 公网窗口单独授权。

**2026-11-19 前一批：M-P2-NATIVE-C1-C4-REAL-01 已按用户点名授权执行 D1。**D1 已由用户于 2026-11-19 点名授权：解除 BLOCKED（`M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的「不批准真实三角色 Native 产品组合实验」裁定），授权 C1–C4 真实产品组合取证（真实 unit、隔离边界、失败回退），并要求就 `admitted` / `deploymentReady` 产品语义作出决定。**本批完成**一次隔离三角色真实取证与独立复核；**决定：`admitted` / `deploymentReady` 产品语义保持 `false`，本批不变更**。`deploymentReady=false`、`admitted=false`、`M-P2-NATIVE-01` 仍未完成、普通 Jobs 默认与 P3 顺序不变、ROLLOUT 不实施、生产入口未接线。** ① **解除依据**：BLOCKED 的实质是「三角色已部分启动而 E2 未形成时无可执行的停止类命令」；后续 `src/worker-native-startup-abort.cjs` 的启动期单次身份绑定 authority、4 类单 unit 实机取证与 `native-product-triple-real-check.cjs` 的 `startupAbortAdapter:true` / 失败三分状态 / 身份绑定 emergency stop 已闭合该前提。执行前只读核实授权要素：`--plan` 固化点名命令、`lb-realpair-` 预检碰撞前缀与生产 `localbridge-{worker,controller,guard}-v2-<uuid>.service` 隔离命名、私有 0700/0600 证据目录、51 秒绝对窗口、失败冻结与回退清单、退出后两次 show + /proc + cgroup 核验；用户级 systemd v245 可用、`lb-realpair-*` / `lb-sa-*` 残留 unit 计数 0、用户提及的公网窗口 PID 27506 已不在运行。② **真实执行**：以精确 ACK `I_AUTHORIZE_ISOLATED_NATIVE_PRODUCT_TRIPLE_REAL_CHECK` 运行 `scripts/native-product-triple-real-check.cjs --run` **恰好一次**，runId `b9a8cbb8091517fee7861e4c5693ab25`、证据目录 `ntr-b9a8cbb80915`；`status=verified`、9/9 `verification` 全真、`unitCommands=122`、`allowStop=false`、`forbidden=0`、仅 2 次身份绑定停止类动作（controller / worker 各一次）、终态三 unit `LoadState=not-found` 且 cgroup 排空、零残留 unit。**51 秒绝对窗口未放宽**，未开启 `allowStop`、未用固定名 unit、使用 `--collect`、未执行完整 C3-B、未改生产时间常量、未碰业务 unit、未提交 Git。③ **C1–C4 逐项证据**：C1 三角色 `InvocationID` / `MainPID` / `controlGroup` 互不相同且两次身份快照一致；C2 guard `READY=1` 被 manager 独立观察（`readyObserved:true`、`notifyAttempted:true`）而 `admitted:false` 保持分离；C3 三角色退出均外部核实、cgroup `present=false`、`pids=false`；C4 `stopTerminal` 提交后 `terminal-observation` 外部观察得 `status=stopped` / `released:true` / `verified:true`。④ **独立复核**：`scripts/native-product-triple-evidence-check.cjs --verify` 得 `verified` **19/19**、`selfClaimConsistent=true`；统一台账 `--inventory` 得 11 runs、`independentlyVerified=5`、`reviewerGaps=[]`，`consistencyStatus=discrepancies-found` 仍如实保留历史差异。⑤ **产品语义决定与理由**：`admitted` / `deploymentReady` 保持 `false`，因为 C5/C6 证据未取得、N5 完成标准（C1..C6 + 证据等级 + 独立复核 + `deploymentReady` 另行评审）未满足，`docs/WORKER_PRODUCT_CONTRACT.md` §8 明确规定 `deploymentReady` 变更须全部必要门槛完成并独立复核后另行评审，N8.1 第 8 条硬约束仍为「不改变部署就绪标志的 `false` 值」；改 `admitted` 会被 review schema 的 `z.literal(false)` 以 `RECORD_SCHEMA_INVALID` 拒收并使第 20 项门禁变红，且 D2（生产入口接线）与 D5（ROLLOUT/P3）均未授权。⑥ **口径**：**已取得 C1–C4 真实产品组合证据，但不构成 C1–C4 验收通过结论、不构成 C2 准入结论**；`c1c4EvidenceClaimed=false` 恒定，台账 GAPS 的 `c1-c4-evidence: not-obtained` 表示「验收结论未取得」而非「原始证据不存在」，全库静态不变量不动。⑦ **门禁与验证**：新增第 27 项 `d1-authorization-scope-gates`（5 类可注入失败）与 `docs/COMMANDS.md` 26→27 项同步；真实 `--audit` **27 项 / 26 通过**（唯一既有红 `no-production-source-changes`）、定向 55 项 / 54 通过（唯一既有 CLI 红）、`npm run check` / `git diff --check` / IDE 诊断干净、零残留 unit；默认并发全量 `npm test` 因 IDE 批量删除保护在 900 秒内未完成（exit=124），如实记录于 R8，本批不无限重试。⑧ **仍未授权**：D2 生产入口接线、D3 四个未提交 `src/` 取舍、D4 Git 提交/推送、D5 ROLLOUT/P3 实施；用户提到的 200 个隐藏临时目录（7.7M）本批**未删除**——批量删除不可逆且未获点名授权。

**2026-11-18 前一批：M-P2-RELEASE-GATE-CHAIN-01 已朝「将生产入口接 Worker 后端、将项目发布到 GitHub」把剩余距离固化为**只读、机器可核对的门槛链**，并补齐发布清单；本批不接线、不提交或推送 Git、不改生产 `src/`、零真实 unit、零新增授权。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 顺序不变、ROLLOUT 不实施。** ① **只读核实接线面**：`scripts/lb` 的 `ExecStart=$NODE src/bridge.cjs$args` 无后端参数、`src/bridge.cjs` 调 `start()` 不传 `commandBackend`、`src/server.cjs` 的 `jobs = commandBackend || new Jobs(...)` 默认普通 Jobs，`createApp({ commandBackend })` 只由实验 wrapper `src/worker-mcp.cjs` 注入；`createNativeProduct()` 在三个生产入口零引用且 `deploymentReady: false, experimental: true`；`src/worker-terminal.cjs` 的 `summary()` 与 `src/worker-terminal-review.cjs` 的 schema 把 `admitted` / `deploymentReady` 锁为 `false`；ROLLOUT `GATES` 中 `M-P2-NATIVE-01`、`M-P2-ROLLOUT-01` 均 `blocking: true`，决策记录 6 项全 `false`。② **只读核实发布链路**：`docs/RELEASE_CHECKLIST.md` 的 `AUTO-RESULT` 是 `2026-10-08 15:57:44`、69 项测试的历史快照，且完全没有 Worker 后端 / 准入 / 未提交源码 / 授权门槛；`git status --porcelain` 仍有 4 个未提交 `src/` 与未跟踪交付物；远端 `git@github.com:AlisonNi/Linux-Bridge-RK3588.git`、分支 `codex/tailscale-funnel-readiness`、`package.json` 为 `0.5.2-dev` 且 `private: true`；`.codebuddy` 不在仓库内。③ **新增** `scripts/entry-wiring-readiness-check.cjs`（默认 `--plan`、唯一读盘 `--check`、唯一外部命令只读 `git status --porcelain`）：从 9 个真实源码/文档静态取证 10 条门槛（W1–W5 接线、R1–R5 发布），逐条给出 `blocking` / `cleared`、证据与是否需用户决策；`R5` Git 授权门槛恒阻塞，技术门槛全清也不产生授权，`releaseAuthorized` / `executionAuthorized` / `implementationAuthorized` / `productionEntryWired` / `deploymentReady` / `admitted` 在所有报告中恒为 `false`。④ **修订** `docs/RELEASE_CHECKLIST.md`：新增第四节「P2 阶段接线与发布门槛」，列明接线状态、准入字段、ROLLOUT GATES、工作区与既有红、全量测试、AUTO-RESULT 时点、发布范围及 D1–D5 授权点；为历史 AUTO-RESULT 加时点注记，不改动历史结果本身。⑤ **真实结果**：`--check` `status=blocked`、`gateCount=10`、`blockingCount=9`、仅 `R4-p2-release-gates-recorded` 为 `cleared`；全量日志分类 `classified`（8 项 IDE 删除保护 + 1 项既有 CLI 红、`unexplainedFailures=[]`、`testsPassed=false`）。⑥ **门禁与验证**：新增 10 项全注入回归与 5 类门禁注入回归；审计第 26 项 `entry-wiring-readiness-gates`，`REVIEW_SCRIPTS` 18→19、`checkList` 164→167、`docs/COMMANDS.md` 25→26 项同步；批次期间工作区出现两个并行会话在制的未跟踪脚本 `scripts/lb-temp-root.cjs` / `scripts/lb-temp-cleanup.cjs`，按审计既有规则**仅补进静态语法清单**（未创建、未删除、未改动文件本身）；真实 `--audit` **26 项 / 25 通过**（唯一既有红 `no-production-source-changes`，`checkList 167/167`）、定向 54 项 / 53 通过（唯一既有 CLI 红）、全量 `npm test` **1877 项 / 1868 通过 / 9 失败**（新增 11 项全通过）、`npm run check` / `git diff --check` 干净。⑦ **结论不变**：`admitted=false` 不构成 C2 准入结论，隔离证据不升格 C1–C4，生产入口仍未接线；门槛「技术上通过」不等于接线或发布授权。距两个目标还差 **D1–D5 五个必须由用户点名授权的决策点**（C1–C4 实机取证、接线范围、4 个未提交 `src/` 取舍、Git 提交/推送与发布范围、ROLLOUT/P3 实施），详见专章 Q6；在此之前不切换后端、不提交或推送 Git、不重启公网入口。

**2026-11-18 前一批：M-P2-SOURCE-CHANGE-BASELINE-01 已为历批保留的真实审计唯一红 `no-production-source-changes` 交付**只读归因基线**，把 4 个未提交 `src/` 文件的授权批次、计划依据、静态登记与「保留红色」裁定变成机器可核对清单，并能把新出现的未登记生产源码改动报成 `unattributed`；本批零真实 unit、零新增授权、生产 `src/` 零改动、未提交 Git、未改审计判定。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 顺序不变、ROLLOUT 不实施。** ① **动机**：历批 `--audit` 与 `npm test` 都如实保留一个既有红，但只有散文裁定；一个未登记的 `src/` 新改动与 4 个已授权历史改动在 `git status` 中形态完全相同，无法区分。② **依据核实**：`PROJECT_PLAN.md` 的 `M-P2-NATIVE-STARTUP-ABORT-01` 段落「**本批修改**」明确列出 `src/worker-native-startup-abort.cjs`、`src/worker-native-product.cjs`、`src/worker-native-startup.cjs`、`src/worker-systemd.cjs`，并写明「按既有裁定如实保留红色、未提交 Git、未改判定规则」；`src/worker-systemd.cjs` 另有 `M-P2-NATIVE-STARTUP-ADAPTER-01`（错误码正则）与 `M-P2-NATIVE-REAL-UNIT-01`（`ALLOWED_REQUIRES`）两批后续改动。③ **新增** `scripts/source-change-baseline-check.cjs`（默认 `--plan`、唯一读盘 `--baseline`、无写、无 Git 写操作、唯一外部命令只读 `git status --porcelain`）：冻结 4 项 BASELINE 与 2 项 LATER_BATCHES，逐项交叉核对计划文档中的批次/文件登记、`package.json` 的 `node --check` 登记与 3 条裁定语句；未登记或依据缺失的 `src/` 改动进入 `unregisteredChanges` / `missingEvidence` 并使 `status=unattributed`；`doesNotChangeAuditVerdict=true`、`attributedDoesNotMeanPass=true`、`testsPassed=false`、`auditRedRemains` 由实际变更数决定，准入边界四项全 `false`。④ **真实结果**：`--baseline` `status=attributed`、4 个文件全部 `registered`（`planBasis=true`、`checkListed=true`）、`rulingRecorded=true`、`unregisteredChanges=[]`、`auditRedRemains=true`；注入一个虚构 `src/brand-new-production.cjs` 立即变为 `unattributed` 并列出该文件。⑤ **门禁与登记**：新增 11 项全注入回归与 6 类门禁注入回归；审计新增第 25 项 `source-change-baseline-gates`，`REVIEW_SCRIPTS` 17→18、`checkList` 163→164、`docs/COMMANDS.md` 24→25 项同步；真实 `--audit` **25 项 / 24 通过**，唯一红仍为既有 `no-production-source-changes`。⑥ **验证**：基线 11/11、定向 43 项 / 42 通过（唯一既有 CLI 红）、`npm run check` / `git diff --check` 干净；默认并发全量 `npm test` **1866 项 / 1856 通过 / 10 失败**（新增 12 项全通过），其中 8 项为 IDE 删除保护、1 项为既有 CLI 红、1 项为本批新出现的 `worker-terminal.test.cjs:37` E2 ACK 并发漂移（两次单文件复跑 **33/33**），上一批分类器如实输出 `needs-evidence` 与 1 项 `unexplainedFailures`，本批**不为使状态变绿而新增分类规则**。⑦ **结论不变**：`admitted=false` 不构成 C2 准入结论，隔离证据不升格 C1–C4，生产入口仍未接线；归因**不是通过**、不刷绿、不授权新的生产源码改动，6 条待授权/越界缺口仍由门禁固化，详见专章。

**2026-11-17 前一批：M-P2-TEST-FLUCTUATION-CLOSURE-01 已治理默认并发全量 `npm test` 的长期墙钟/时序漂移，并交付**只读失败分类器**把「约 10 项红」变成机器可核对、且明确不洗白的清单；本批零真实 unit、零新增授权、生产 `src/` 零改动。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 顺序不变、ROLLOUT 不实施。** ① **基线取证**：默认并发全量 `npm test` **1841 项 / 1830 通过 / 11 失败**（7 项 `funnel-trial` 连败、2 项登记竞争、1 项 prototype、1 项既有 CLI 红）；只读定位三类根因——IDE 注入的 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（turn 内删除累计 505>500，拒绝清理使 `fixtureRemoved:false` / `TRIAL_CREDENTIAL_FILE_CLEANUP_UNVERIFIED` 连锁出现）、`test/funnel-trial.test.cjs` 的 `fs.open` / `fs.lstat` 全局 patch 在断言失败时因 `finally` 恢复顺序缺陷而残留、以及从测试进程启动计时的一秒容差与 2.5 秒纯轮询预算在并发 I/O 下被击穿。② **测试侧最小修复（只改 `test/`）**：新增 `patchFs(t, method, replacement)` 由 `t.after` 自动恢复，两处 patch 用例不再手工复原；6 处 `finally` 的 `await running` 改为 `await running.catch(() => {})`，避免后台拒绝覆盖首个真实断言失败；fixture 目录加 pid 前缀；15/30 分钟绝对截止、16 秒窗口与 30 秒 nominal 用例把「入口调度延迟」与「窗口被刷新」区分开（上界放宽但断言语义不变），2.5 秒纯轮询预算放宽到 8 秒但仍要求 `SIGTERM` 早于 `release.resolve()`；4 个原本只有裸 diff 的失败断言补上 `JSON.stringify(result)` 结构化诊断。③ **新增** `scripts/test-fluctuation-inventory-check.cjs`（默认 `--plan`、唯一读盘模式 `--inventory <absolute-log-file>`、无写、无子进程、不执行测试）：优先解析 `failing tests:` 详细段，按失败块中真实存在的字面证据归入 IDE 批量删除保护 / 既有审计 CLI 红 / 登记竞争保守拒绝 / 墙钟装配超时 / 诊断不足五类，总数与失败块数不一致即 `refused`，无法解释的失败进入 `unexplainedFailures` 并使 `status=needs-evidence`；`testsPassed` 恒为 `false`、`classificationIsNotAdmission=true`、每类已知红仍要求独立单文件复跑。④ **真实对比**：基线日志分类为 `needs-evidence`（`environment-safe-delete` 4 / `known-cli-red` 1 / `known-registration-race` 2 / `insufficient-diagnostics` 4）；修复后全量 `npm test` **1854 项 / 1845 通过 / 9 失败**（新增 13 项全通过、登记竞争 2 项消失），分类为 `classified`（`environment-safe-delete` 8 / `known-cli-red` 1、`unexplainedFailures=[]`）；两文件串行复跑 **36/36**，`funnel-trial` 单文件 **29/29**。⑤ **门禁与登记**：新增 12 项分类器全注入回归与 5 类门禁注入回归；审计新增第 24 项 `test-fluctuation-inventory-gates`，`REVIEW_SCRIPTS` 16→17、`checkList` 162→163、`docs/COMMANDS.md` 同步；真实 `--audit` **24 项 / 23 通过**，唯一红仍为既有未提交 `src/` 的 `no-production-source-changes`。⑥ **验证**：分类器 12/12、审计测试 19 项 / 18 通过（唯一既有 CLI 红）、`npm run check` / `git diff --check` 干净。⑦ **结论不变**：`admitted=false` 不构成 C2 准入结论，隔离证据不升格 C1–C4，生产入口仍未接线；剩余 9 项红**不是通过**，`SAFE_DELETE_BULK_CONFIRM_REQUIRED` 是环境限制、不得由测试代码绕过，6 条待授权/越界缺口仍由门禁固化，详见专章。

**2026-11-17 前一批：M-P2-NATIVE-EVIDENCE-REVIEWER-CLOSURE-01 已补齐 window / adapter 两类实机证据的**专用只读复核器**并接入统一台账，4 类 native runner 全覆盖、`reviewerGaps` 归零；本批零真实 unit、零新增授权、生产 `src/` 零改动。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 顺序不变、ROLLOUT 不实施。** ① **承接 M6**：上一批台账暴露 `native-startup-window-real-check` 与 `native-startup-adapter-real-unit-check` 有 `verified` 实机证据却无专用复核器，本批在无需新增授权的边界内闭合该缺口。② **新增** `scripts/native-startup-window-evidence-check.cjs`（20 项）与 `scripts/native-startup-adapter-evidence-check.cjs`（19 项）：均默认 `--plan`、唯一读盘模式 `--verify <dir>`、无写、无 `--run`/`--fix`、唯一外部命令只读 `systemctl --user show`；window 侧重算 `W=S+51000` 越界决策（`frozenAt>=deadlineWall`、`windowExpiredAtFreeze/Finish=true`、`stopSubmitted=false`）与恰好 1 次身份绑定 cleanup stop，adapter 侧因执行器没有 `verification` 对象而改为要求 9 个生产阶段全 `verified` 并与私有 `s/` registry/launch/quota 文件逐项交叉；两者都不信任自报配额，`admitted=true` 直接 `refused`。③ **真实证据复核**：window `startup-window-real-aad7074a…` **20/20 verified**；adapter `startup-adapter-real-6a9edf47…` **19/19 verified**；历史失败 run `startup-adapter-real-adba1340…` 如实为 `unverified` 5/19，未篡改任何历史证据。④ **台账收敛**：`native-evidence-inventory-check.cjs` 的 `DEFAULT_REVIEWERS` 接入两者后，真实盘点 `status=verified`、13/13、`reviewerGaps=[]`、`reviewUnavailable=0`、`independentlyVerified` **2→4**（新增 window 与 adapter）、`selfReportedVerifiedWithoutReviewer` **2→0**；`consistencyStatus` 仍为 `discrepancies-found`（`ntr-80248cc57562` 复核 18/19、3 个目录账本自报不一致），差异不被绿状态掩盖。⑤ **回归与门禁**：新增 22 项全注入测试（window 11 + adapter 11）；审计新增第 23 项 `native-reviewer-closure-gates`，`REVIEW_SCRIPTS` 14→16、`checkList` 160→162、`docs/COMMANDS.md` 同步。⑥ **验证**：局部 6 文件 79 项 78 通过（唯一既有 CLI 红）、`npm run check` / `git diff --check` 干净、审计 **23 项 / 22 通过**（唯一红仍为未提交 `src/`）；默认并发全量 `npm test` **1841 项 / 1831 通过 / 10 失败**（7 项 funnel-trial、1 项 A44 登记、1 项 prototype 墙钟漂移、1 项 CLI 既有红），漂移文件复跑 **39/39**。⑦ **结论不变**：`admitted=false` 不构成 C2 准入结论，隔离证据不升格为 C1–C4，生产入口仍未接线；6 条待授权/越界缺口仍由门禁固化，详见专章。

**2026-11-17 前一批：M-P2-NATIVE-EVIDENCE-INVENTORY-01 已交付全量 native 实机证据的**独立只读统一台账**，把散落证据、复核覆盖与待授权缺口首次变成机器可核对清单；本批零真实 unit、零新增授权、生产 `src/` 零改动。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 顺序不变、ROLLOUT 不实施。** ① **动机**：只读盘点发现 state root 下有 **10 个** native 实机证据目录、其中 5 个自报 `verified`，但此前只有 2 个目录做过独立复核；一个自报 `verified` 的 `ntr-80248cc57562` 经独立复核仅 **18/19** 且命令账本漏计 2 次 stop，另两类 runner 完全没有专用复核器。单个绿证据不能代表全部证据集。② **新增** `scripts/native-evidence-inventory-check.cjs`（默认 `--plan`；唯一读盘模式 `--inventory <absolute-state-root>`；无 `--run`/`--fix`、无文件写入、唯一外部命令只读 `systemctl --user show`）：按 `report.evidence` 识别 4 类 runner，从每个 `report.commands` 重算创建/stop/禁用命令账本并与 `report.actionQuota` 逐项交叉，复用两个已有独立复核器逐目录复核，输出 **13 项检查**、按 kind 覆盖矩阵、`reviewerGaps` 与 6 条固化缺口；`status` 只表示台账可信，`consistencyStatus`、`runs[].quotaDiscrepancies` 与 `runs[].review` 如实列出差异，绝不把差异藏进一个绿状态。③ **真实台账结果**：`status=verified`、13/13、exit 0、`consistencyStatus=discrepancies-found`；10 个 run / 5 个自报 verified / **仅 2 个独立复核通过** / 1 个自报 verified 但复核失败 / 2 个自报 verified 但无专用复核器 / 3 个目录账本自报与重算不一致；`reviewerGaps` 为 `native-startup-adapter-real-unit-check` 与 `native-startup-window-real-check`；143 个非 native 目录被忽略。④ **口径修正**：只有 `ntr-b8af98bff9b6`（三角色 19/19）与 `startup-absent-target-real-c86511bc…`（20/20）可作为已独立复核证据引用；`ntr-80248cc57562` 不得作为已复核证据引用。⑤ **回归与门禁**：新增 12 项全注入测试；审计新增第 22 项 `native-evidence-inventory-gates`，`REVIEW_SCRIPTS` 13→14、`checkList` 159→160、`docs/COMMANDS.md` 同步。⑥ **验证**：台账 12/12；局部 4 文件 56 项 55 通过（唯一既有 CLI 红）；默认并发全量 `npm test` **1818 项 / 1807 通过 / 11 失败**（7 项 funnel-trial、1 项 terminal E2、1 项 native-product、1 项 prototype 墙钟漂移、1 项 CLI 既有红），漂移文件单文件/定向复跑 **48/48**；`npm run check`、`git diff --check` 干净；审计 **22 项 / 21 通过**，唯一红仍为未提交 `src/`。⑦ **结论不变**：`admitted=false` 不构成 C2 准入结论，隔离证据不升格为 C1–C4，生产入口仍未接线；6 条待授权/越界缺口已被机器固化，详见专章。

**2026-11-17 前一批：M-P2-NATIVE-STARTUP-ABSENT-TARGET-EVIDENCE-01 已为上一批窗口内 `frozen-identity-unverified` 实机证据交付**独立只读复核**，闭合其「执行器自证自话」缺口；本批零真实 unit、零新增授权、生产 `src/` 零改动。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 顺序不变、ROLLOUT 不实施。** ① **动机**：上一批 `report.verification`（13 项）、`report.actionQuota` 与 `status` 全部由执行器自己生成并判定；J 批已证明这类自证会把真实 stop 漏计成零，故需要不信任自报、只看 `report.commands` 与私有生产证据的独立重算。② **新增** `scripts/native-startup-absent-target-evidence-check.cjs`（默认 `--plan`；唯一读盘模式 `--verify <absolute-run-directory>`；无 `--run`/`--fix`、无文件写入、无 unit 动作）：独立重算 **20 项检查**——真实身份与两次快照、unit 命名隔离、`W = S + 51000` 与冻结决策时刻仍在窗口内、收集发生在 abort 之前、生产 `startupIdentity()` 的 absent 返回、私有 `native-startup-abort-result.json` 的 `frozen-identity-unverified` 与零 stop、从命令账本重算「1 次 `--collect` 创建 / 1 次 `--help` / **0 次 stop** / 0 条禁用命令」、幂等二次冻结、终态与 cgroup、准入必须为 `false`、自报与重算逐项交叉比对、只读 `systemctl show` 复核 unit `not-found`、证据 0700/0600。③ **真实证据复核**：对上一批证据目录 `~/.local/state/localbridge-linux/startup-absent-target-real-c86511bcfb9dea4da6de616172d797cb` 执行 `--verify`，**`status=verified`、20/20、exit 0、`selfClaimConsistent=true`**；独立重算得到 1 个 unit、InvocationID `fb0a1a7f…` / MainPID `327765`、`frozenAt=1794820839607` 与 `decisionClockAt=1794820839644` 均早于 `deadlineWall`、`stops=[]`、`privateEvidenceCrossChecked=true`。④ **回归与门禁**：新增 14 项全注入测试（含「自报零 stop 但账本有 1 次 stop」「自报 flag 被篡改」「窗口越界」「准入被宣称」「权限放宽」「缺证据」「存活 unit」等）；审计新增第 21 项 `startup-absent-target-evidence-gates`，`REVIEW_SCRIPTS` 12→13、`checkList` 158→159、`docs/COMMANDS.md` 同步。⑤ **验证**：复核器 14/14；局部 4 文件 57 项 56 通过（唯一既有 CLI 红）；默认并发全量 `npm test` **1805 项 / 1794 通过 / 11 失败**（7 项 funnel-trial、2 项登记/E2 时序漂移、1 项 prototype、1 项 CLI 既有红），漂移文件单文件复跑 **70/70**；`npm run check`、`git diff --check`、IDE 诊断干净；审计 **21 项 / 20 通过**，唯一红仍为未提交 `src/`。⑥ **结论不变**：复核只提升可复核性，不改变证据等级；`admitted=false` 不构成 C2 准入结论，隔离证据不升格为 C1–C4，生产入口仍未接线；详见专章。

**2026-11-16 前一批：M-P2-NATIVE-STARTUP-ABSENT-TARGET-REAL-01 已在用户「我同意授权」下完成窗口内 `frozen-identity-unverified` 的单 unit 隔离实机取证（`status=verified`、exit 0、全程 0 次 stop），并把「准入不可达 / 失败分支越界」固化为只读审计门禁；生产 `src/` 零改动，业务 unit 前后只读快照一致。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 顺序不变、ROLLOUT 不实施。** ① **授权落点与边界收窄**：J6 列出的「包含准入的运行」经只读复核确认在 `createNativeProduct()` 隔离形态中不可达（`src/worker-terminal.cjs` 的 `summary()` 硬编码 `admitted: false`，`src/worker-terminal-review.cjs` 以 `z.literal(false)` 封死），而 `unit-retained` / `ActiveState=failed` / 换代混淆的实机构造需要删除 `--collect`、改 `Restart`/`CollectMode`、`reset-failed` 或二次同名提交，均属越界；本批因此取同一隔离边界内**更保守**的合法缺口：真实 transient unit 被 `--collect` 自然回收后，生产 `startupIdentity()` 返回 `absent=true`，启动期 abort 在 51 秒窗口内冻结为零 stop。② **新增** `scripts/native-startup-absent-target-real-check.cjs`（默认 `--plan`；`--run` 需 `LOCALBRIDGE_STARTUP_ABSENT_TARGET_REAL_ACK` 与 7 项只读预检）：恰好 1 个 `lb-sa-absent-<uuid>.service`、私有 0700/0600、`release.json` 私有信号让合成角色正常退出、`--collect` 自然回收 unit；13 项 `verification` 全真才 `verified`，`finally` 按最终命令账本重算配额，任何身份绑定紧急收尾 stop 都会使结论降级。③ **实机结果**：`lb-sa-absent-c86511bcfb9dea4da6de616172d797cb.service`，真实 InvocationID `fb0a1a7f…` / MainPID `327765` / ControlGroup 已观察，`W = S + 51000`、`isSafetyCap=true`、`elapsedMs=886`；`startupIdentity()` 真实返回 `absent:true`，`executeStartupAbort()` 产出 `frozen-identity-unverified`（`withinWindow=true`、`windowExpiredAtFreeze=false`、`stopSubmitted=false`、`cleanupVerified=false`、`evidencePersisted=true`、`unverifiedTargets=1`），二次调用返回同一冻结结果；8 阶段全 `verified`、13 项 `verification` 全真、`actionQuota` 为 1 次创建 / 1 次 `--help` / **0 次 stop** / 0 条禁用命令。④ **清理复核**：终态 `LoadState=not-found`，同前缀 unit / transient 文件 / 原 PID / cgroup 目录全部缺席，三个业务 unit 前后一致，证据目录 0700、文件 0600。⑤ **回归与门禁**：新增 14 项全注入测试；审计新增第 19 项 `startup-absent-target-gates` 与第 20 项 `native-admission-boundary-gates`，`REVIEW_SCRIPTS` 11→12、`checkList` 157→158、`docs/COMMANDS.md` 同步。⑥ **结论不变**：`admitted=false` 不构成 C2 准入结论，隔离证据不升格为 C1–C4，生产入口仍未接线；详见专章。

**2026-11-16 前一批：M-P2-NATIVE-PRODUCT-TRIPLE-EVIDENCE-01 已交付真实三角色运行证据的**独立只读复核**，闭合「执行器自证自话」缺口；本批零真实 unit、零新增授权、生产 `src/` 零改动。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 顺序不变、ROLLOUT 不实施。** ① **动机**：第 5 次真实三角色运行已自报 `status=verified`，但 `actionQuota.stopTargets` 因只匹配 `lb-realpair-` 前缀而漏计了 E2 的 2 次身份绑定 `stop`——证据的 `verification` 与 `actionQuota` 均由执行器自己判定，缺少独立重算。② **新增** `scripts/native-product-triple-evidence-check.cjs`（默认 `--plan`；唯一读盘模式 `--verify <absolute-run-directory>`；无 `--run`/`--fix`、无文件写入、无 unit 动作）：不信任 `report.verification`/`report.actionQuota`，从 `report.commands` 与 `r/` 内 5 份生产证据独立重算 **19 项检查**（身份三重互异与两次快照、guard notify/standby、startup/registration/READY/终止链、准入必须为 `false`、配额按账本真实 unit 名重算、自报与重算交叉比对、终态与存活 unit、证据 0700/0600），并只读 `systemctl show` 复核三 unit `not-found`；`admitted=true` 直接 `refused`，`c1c4EvidenceClaimed=false`，部署状态沿用文首口径。③ **真实证据复核**：对第 6 次真实运行目录 `~/.local/state/localbridge-linux/ntr-b8af98bff9b6` 执行 `--verify`，**`status=verified`、19/19、exit 0、`selfClaimConsistent=true`**，独立重算得到 3 个 unit 名、3 个 InvocationID / MainPID、2 次 `stop`（controller/worker 各 1）、`readyObserved=true`、`verified=true`、`released=true`、`admitted=false`。④ **回归与门禁**：新增 13 项全注入测试（含「自报漏计 2 次 stop」「准入被宣称」「同 unit 重复 stop」「权限放宽」「缺证据」等分支）；审计新增第 18 项 `triple-evidence-gates`，`REVIEW_SCRIPTS` 10→11、`checkList` 156→157、`docs/COMMANDS.md` 同步。⑤ **验证**：复核器 13/13；局部 27 项 26 通过（唯一既有 CLI 红）；串行全量 `npm test` **1775 项 / 1765 通过 / 10 失败**（7 项 external window、1 项登记、1 项 prototype 长串行漂移，3 文件复跑 **172/172**；1 项 CLI 既有红）；`npm run check`、`git diff --check`、IDE 诊断干净；审计 **17/18**，唯一红仍为未提交 `src/`。⑥ **结论不变**：`admitted=false` 不构成 C2 准入结论，隔离证据不升格为 C1–C4，生产入口仍未接线；包含准入的运行与并发/失败分支实机取证仍需另行授权。详见专章。

**2026-11-16 前一批：M-P2-NATIVE-PRODUCT-TRIPLE-REAL-02 已在用户点名授权下完成「真实三角色原生产品组合」的隔离运行取证（`status=verified`、exit 0），并修复该运行暴露的 7 处执行器缺陷。** 三个真实 transient unit 全部 `bound`（worker/controller/guard，guard `Type=notify`），`native-startup-result.status=verified`、`startupRegisteredVerified=true`、`registrationId` 已落盘，E2 形成（端口随运行分配）并 `stop('stop')` 返回 `phase=closed`，`terminal-closed-v1.json` 记录 `readyObserved=true`、三角色退出均已验证、`verified=true`、`released=true`，三 unit 全部回收、cgroup 目录消失、原 PID 缺席、端口关闭、业务 unit 前后一致；E2 的 2 次身份绑定 `stop`（controller/worker）已被配额正确统计，`allowStop=false`、0 条禁用命令。**`admitted=false`、`evidence=native-adapter-local-unaccepted` 是隔离运行的预期——本次不申请准入，因此不构成 C2 准入结论，C1–C4 不升格；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 顺序不变、ROLLOUT 不实施，生产入口仍未接线。** ① 授权落点：用户「我同意点名执行」并按点名命令执行；BLOCKED 仍限定为「一次隔离真实运行」，未扩大到生产入口或持久 unit。② 本批共 6 次真实运行（4 次失败 + 2 次成功），首次依次暴露 4 个阻塞/判定缺陷，全部属于执行器自身，产品代码零改动：driver 未以 `nativeProduct:true`+`stagedGuardPolicy:true` 注册（`WORKER_NATIVE_PRODUCT_UNVERIFIED`）；未写 `prototype.json`（preflight ENOENT）；私有 run 目录名过长使 `worker.sock` 达 113 字节超过 107 上限（worker 无法 listen）；身份判定未允许 guard 的 `activating/start` standby 相位。③ 另修 3 处判定/清理精度：失败分支不读账本（可能漏回收）、零提交失败被误报为 `cleanup-unverified`、`actionQuota` 只匹配 `lb-realpair-` 前缀而漏计 E2 的真实 `stop`。④ 新增 `productOutcome` 与 `identitySnapshots`，并把 `groupsEmpty`/`noResidualPids` 改为必须建立在已核实身份之上，避免空集合虚假通过。⑤ 验证：执行器 15/15；局部 29 项 28 通过（唯一既有 CLI 红）；`npm run check`、`git diff --check` 干净；审计 17 项 16 通过（唯一红仍为未提交 `src/`），`checkList 156/156`。详见专章。

**2026-11-16 前一批：M-P2-NATIVE-PRODUCT-TRIPLE-REAL-01 已在用户「我批准」后交付「真实三角色原生产品组合」的一次性隔离执行器与安全评审，并把 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 由用户决定**严格缩小**为「仅批准一次隔离真实三角色运行」；执行器真实 `--run` 仍待一次点名 ACK，本批未创建任何真实 unit。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 阶段顺序不变、ROLLOUT 不实施。** ① **裁定变更（范围严格受限）**：用户 2026-11-16「我批准」解除的是「三个真实 unit 的隔离组合运行」；**不批准**生产入口接线（`lb`/`server` 仍不选择 `createNativeProduct`）、`allowStop=true`、C1–C4 升格、ROLLOUT / P3。原 P6 禁止项（裸 kill、按裸名批量停止、拆窗、降低证据等级、借实验 gate 自退出）继续有效。② **生产事实核对**：`createNativeProduct()` 默认 `startupAbort=true`，失败路径已调用 `executeStartupAbort()`；但 driver 默认 `startupAbortAdapter=false`，故真实产品失败路径只冻结、不动作。执行器显式以 `startupAbortAdapter: true` + `allowStop: false` 打开**单次、身份绑定**的启动期收尾，E2 仍走 `stopTerminal()` 原 permit。③ **新增** `scripts/native-product-triple-real-check.cjs`（默认 `--plan`；`--run` 需 `LOCALBRIDGE_NATIVE_PRODUCT_TRIPLE_REAL_ACK`；恰好 3 个 `lb-realpair-<uuid>-<role>.service`；ready transport、私有 0700/0600、七元组与两次 `show`、九项 `verification`、身份绑定紧急收尾）与 13 项全注入回归（注入 `productFactory` / `driverFactory`，不创建真实 unit）。④ **静态门禁**：审计新增第 17 项 `native-product-triple-real-gates`（ACK、三 unit 上限、`allowStop:false`、`productionEntrySelected:false`、九项矩阵、注入回归），`REVIEW_SCRIPTS` 9→10、`checkList` 155→156。⑤ **验证**：三角色 13/13；局部 27 项 26 通过（唯一既有 CLI 红）；`npm run check` exit0；`git diff --check` 干净；审计 17 项 16 通过（唯一红仍为未提交 `src/` 改动）。详见专章。

**2026-11-15 前一批：M-P2-NATIVE-STARTUP-WINDOW-REAL-01 已在用户「同意授权」下完成隔离单 unit 的 51 秒启动期窗口上界实机取证（`status=verified`、exit 0），并完成 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的准入只读复核；结论为 **BLOCKED 维持**、不批准真实三角色 Native 产品组合实验，C1–C4 不得由隔离证据升格，`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 阶段顺序不变、ROLLOUT 不实施。** ① **授权落点**：用户授权用于「一个 UUID transient unit、私有 0700 目录、只操作本 run unit、不碰业务 unit」的隔离实机补证与只读评审；未点名解除 BLOCKED，故未启动三角色产品组合、未形成 E2、未改生产 `src/`、未执行任何业务 unit 写操作。② **实机实测**：`scripts/native-startup-window-real-check.cjs --run` 创建 `lb-sa-win-aad7074a….service`，`W = min(untilWall=60s, T, S+51000) = S+51000`（`isSafetyCap=true`），真实等待 52.8 秒后 `executeStartupAbort()` 冻结为 `frozen-window-expired` / `WORKER_STARTUP_ABORT_WINDOW_EXPIRED`，`stopSubmitted=false`、`cleanupVerified=false`、`evidencePersisted=true`、`unverifiedTargets=1`，生产 adapter 事后调用返回 `WORKER_STARTUP_ABORT_PERMIT_INVALID`；仅一次身份绑定的清理 stop，`unit-collected`、cgroup 目录消失、0 条禁用命令。③ **准入复核**：P1 六点门槛逐条复核后全部仍成立（生产代码未接线启动期 adapter、启动期 permit 的 51 秒帽不是 P1 第 6 条的 Native Terminal 窗口、单 unit 合成角色不替代三角色 `Type=notify` guard 链），P6 八条禁止项本批全部遵守；本批实测的是启动期 permit 自身安全帽，不是把 Native Terminal 窗口拆成两段。④ **工程改动**：新增窗口脚本与 13 项全注入回归（虚拟双时钟，无真实 unit），`preflight` 增加 `unitPrefix` 复用点，登记 `package.json` check、审计 `REVIEW_SCRIPTS` 8→9、`checkList` 154→155、`docs/COMMANDS.md`。⑤ **验证**：局部 27 项 26 通过（唯一 CLI 既有红色）、窗口脚本 13/13；串行全量 `npm test` 1747 项 / 1738 通过 / 9 失败（7 项 external window、1 项 prototype 长跑漂移，两文件复跑 **36/36**；1 项 CLI 既有红色）；`npm run check`、`git diff --check`、IDE 诊断干净；`p2-consistency-audit --audit` **15/16**，唯一红色仍为未提交 `src/` 改动。⑥ **清理**：无同前缀 unit / transient 文件 / 残留进程 / cgroup 目录，业务 unit 前后只读快照一致，证据目录 0700、文件 0600。详见 `M-P2-NATIVE-STARTUP-WINDOW-REAL-01` 专章。

**2026-11-15 前一批：M-P2-NATIVE-REAL-UNIT-CLOSURE-01 已在「零真实 unit、零新增授权」边界内闭合上一批取证脚本自身的判定完整性与全注入失败矩阵；本批不创建、不启动、不停止任何真实 systemd unit，证据等级为本机受控注入 + 只读静态核对，不构成 C1–C4 真实产品组合验收，不解除 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 裁定；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 阶段顺序不变、ROLLOUT 不实施。** ① **真实缺陷 1**：上一批 `report.status` 只看阶段是否全部 `verified` 与动作配额，完全不校验 `observeStartupAbort()` 的五项独立退出结果、`unit-collected` 终态、`cgroup.events` 与 51 秒窗口；残留进程 / 残留组 / unit 仍加载 / `ActiveState=failed` / 超窗都可能被误报 `verified`。现改为 `report.verification` 六项矩阵（`stagesVerified / exitObserved / terminalCollected / cgroupEmpty / actionQuotaOk / withinSafetyCap`）全真才 `verified`，并在 finally 里按实测 `elapsedMs` 复核 `withinSafetyCap`。② **真实缺陷 2**：`real-unit-active-observation` 失败（如 `Requires` 门禁）时提前 return，已创建成功的 unit 不会被回收；现记录 `firstObservation` 并在该路径执行同一把单次 `--no-block stop`，且 `stopAlreadySent()` 防止不确定 ACK 后被重放。③ **可测试性**：给 `runCheck()` 增加默认全部关闭的注入探针（`probeExists / transientNames / wallNow / readUnitFile / driverReadText / driverReaddir`），实机 `--run` 默认行为不变；修正提前返回先 `Object.freeze(report)` 导致 finally 无法补写 `actionQuota` 的问题，改为 finally 统一冻结，所有执行阶段路径都留下动作配额证据。④ **回归**：`test/native-startup-adapter-real-unit-check.test.cjs` 由 8 项扩到 23 项，新增全注入 harness（JS 替身硬拒绝未登记 argv、真实替身 PID 提供 `/proc` 身份、stdin EOF 与 `t.after` 双清理）与 14 项失败矩阵，覆盖成功路径、五项退出观察、`unit-retained` / `failed` / 未定终态、`populated=1`、51 秒超窗、未知 `Requires`、identity 失败、不确定 ACK 不重放、创建失败零 stop。⑤ **静态门禁**：`scripts/p2-consistency-audit.cjs` 新增第 16 项 `startup-abort-real-unit-gates`（ACK、单 `--collect` unit、配额分离、`Requires` 与生产白名单一致、六项判定矩阵、失败清理、注入回归禁止真实 `--run`），同步测试与 `docs/COMMANDS.md`。⑥ **验证**：局部 37 项中 36 通过（唯一失败为既有 CLI 红色）；串行全量 `npm test` 1734 项 / 1724 通过 / 10 失败（7 项 external window、1 项 registration、1 项 prototype 长跑漂移，相关 3 文件复跑 **172/172**；1 项 CLI 既有红色）；`npm run check`、`git diff --check`、IDE 诊断干净；`p2-consistency-audit --audit` **15/16**，唯一红色仍为未提交 `src/` 改动，按既有裁定保留。详见 `M-P2-NATIVE-REAL-UNIT-CLOSURE-01` 专章。

**2026-11-15 前一批：M-P2-NATIVE-REAL-UNIT-01 已在用户明确授权的隔离边界内完成「生产启动期 adapter 三方法」的单个真实 systemd unit 取证，报告 `status=verified`（exit 0）；本批同时修复首次取证暴露的两个真实缺陷，并补齐回归与证据门禁。证据等级为单个隔离 UUID transient user unit 的真实取证（systemd 245 / hybrid cgroup），不构成 C1–C4 真实产品组合验收，不解除 M-P2-NATIVE-PRODUCT-PAIR-PREP-01 的 BLOCKED 裁定；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、ROLLOUT 不实施。** ① **首次取证**：`lb-sa-real-adba1340…` 的 `production-startup-identity` 返回 `WORKER_SYSTEMD_POLICY_UNVERIFIED`，真实属性为 `Requires = "-.slice basic.target"`；失败清理仅一次本 run unit 的 `--no-block stop`，无残留。② **真实缺陷 1**：`src/worker-systemd.cjs` 的 `policy()` 白名单只有 `basic.target` / `sysinit.target`，把 systemd v245 隐式附加的 cgroup 根 slice `-.slice` 误判为耦合依赖；已改为只读 `ALLOWED_REQUIRES`（三项），其它依赖仍一律拒绝，并在原生 driver 与 adapter 契约矩阵双向回归。③ **真实缺陷 2**：取证脚本把只读 `systemd-run --help` 计入 `systemdRunCalls`，使 `verified` 永不可能；已抽出 `commandQuota()` 纯函数分离 `--help` / 创建调用 / stop 目标，并新增 `Requires` 形态门禁与 `realIdentity.requires` 记录。④ **第二次取证**：`lb-sa-real-6a9edf47…` 全 9 阶段 `verified`，829ms（51 秒上界未刻意耗尽），`startupIdentity` 双快照一致、`abortStartupUnit` 一次提交且不宣称退出、`observeStartupAbort` 独立确认 `processGone/groupEmpty/unitAbsent`，终态 `unit-collected` 且 cgroup 目录已消失；`actionQuota` 为 1 次创建 / 1 次 `--help` / 1 次本 run stop / 0 条禁用命令。⑤ **验证**：局部 89/89、`npm run check` 与 `git diff --check` exit0、IDE 0 诊断；串行全量 `npm test` 1718 项中 1706 通过，12 项失败全部为既有红色（`p2-consistency-audit` CLI 1 项）或长串行墙钟/窗口漂移（11 项，相关 5 文件单独复跑 68/68）；`p2-consistency-audit --audit` 仍为 14/15，唯一红色为未提交 `src/` 改动，按既有裁定保留。另修复 `src/worker-native-startup-abort.cjs` 遗留 `0664` 组可写权限触发的 `PUBLIC_UNTRUSTED_PATH`（仅 chmod，不改内容）。⑥ **边界**：51 秒上界未实测、未覆盖 `unit-retained` / `ActiveState=failed` / 换代混淆并发 manager、未做三角色 Native 产品组合；普通 Jobs 默认、正式 `lb` 入口与 P3 阶段顺序均不变；下一批必须取得用户新的、明确扩大的授权才能继续。详见 `M-P2-NATIVE-REAL-UNIT-01` 专章。

**2026-11-13 前一批：M-P2-NATIVE-ADAPTER-CLOSURE-01 已完成上一批 C7 的 P0 建议，把启动期 adapter 的最后两条端到端分支、三批证据等级矩阵与三条只读静态门禁一次性收敛；生产源码与 `package.json` 零改动，证据等级仍为本机受控注入，不构成 C1–C4 真实产品组合验收，不解除 M-P2-NATIVE-PRODUCT-PAIR-PREP-01 的 BLOCKED 裁定。** ① **两条分支**：在 `test/worker-native-product-adapter.test.cjs` 引入可控双时钟 `virtualAbortClock()`（首次采样沿用实时 `sampleClock()` 以固定 S，之后可确定性推进 wall/monotonic），并在共享 fixture 增加 `f.onStartupStop` 钩子（默认 null、既有行为不变）；新增「窗口到期时 adapter 零调用」与「迟到异步回执越过 W」两例，分别断言 `frozen-window-expired` 零启动期 stop/零配额，以及三行 `exit-verified` 但 `windowExpiredAtFinish=true` / `withinWindow=false` / `cleanupVerified=false`。同时明确 `createNativeStartup()` 的 `outcome.startupAbort` 只投影 4 个字段，窗口标志必须读 `native-startup-abort-result.json` 完整证据，已把该事实写进断言。② **静态门禁**：`scripts/p2-consistency-audit.cjs` 新增 `startup-abort-production-unarmed`（扫描 `src/*.cjs` 无生产接线且 systemd driver 默认 false）、`startup-abort-e2-boundary`（`E2_FILES` 双循环 + `releaseStartupAbort`/`assertStartupHandoff` 严格早于 `prepareNativeTerminalExecution({`）、`startup-abort-fixture-gates`（两个 harness 保留 6 个硬拒绝/注入标记且无真实 systemctl 调用），检查项 12→15；`test/p2-consistency-audit.test.cjs` 同步总数并新增注入回归，使三项各自可被构造为失败；`docs/COMMANDS.md` 登记 15 项说明。③ **证据矩阵**：专章 D4 逐项标注三批 adapter 结论的证据等级，明确「本机注入」与「实机未取得」的边界。**本批修改**：`test/fixtures/worker-native-startup-fixture.cjs`、`test/worker-native-product-adapter.test.cjs`、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`docs/COMMANDS.md`；`src/` 生产源码、`package.json`、时间常量与授权模型均未改。**验证**：产品组合文件 **8/8**；审计测试文件 **12/13**（唯一失败为要求 `--audit` exit0 的既有红色）；串行集中回归第一组 11 文件 **236/236、fail=0**，第二组 13 文件 **327/330**（1 项 CLI 既有红色 + 2 项 `LEDGER_OBSERVATION/CURRENT/IDENTITY` 历史墙钟漂移，两文件单独串行复跑 **27/27**）；`npm run check` exit0、`git diff --check` exit0、IDE 诊断 0、替身进程零残留。`p2-consistency-audit --audit` **14/15、ready=false**，新增 3 项全绿、`check-list-complete` `covered=153`/`actual=153`/0 missing，唯一失败 `no-production-source-changes` 为历批未提交的 `src/` 改动。**口径修正**：C7 曾写「静态检查 12/12 可复核」，实际为 15 项中 14 项通过、新增 3 项全绿、唯一红色仍为既有未提交 `src/` 改动；本批未删检查项、未改判定规则、未提交 Git 刷绿。**边界**：未创建/启动/停止/回收任何真实 systemd unit，未执行真实 systemctl/systemd-run/kill/pkill，未操作公网、业务 unit、linger 或 Git 写操作；新检查项全部只读。未改 51 秒窗口、原 `T`、`60000/5000/70000`、`allowStop=false`、E2 权限模型、普通 Jobs 默认或 P3 顺序；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、普通 Jobs 仍是默认。**遗留与下一批**：真实 unit 上的 adapter 身份/提交/退出三元组、快速 GC 与换代混淆、C1–C4 真实产品组合证据、51 秒窗口上界实测仍缺；无需新增授权的同级工程闭环已全部完成，下一步只能由用户决定是否授权 P1 真实 unit 取证（见专章 D6）。详见专章。

**2026-11-13 前一批：M-P2-NATIVE-PRODUCT-ADAPTER-01 已把 `createNativeProduct()` 的启动失败路径接到生产 systemd 启动期 adapter，闭合「产品组合 → 启动期冻结 → 证据」的本机受控注入闭环；生产源码零改动，证据等级仍为本机受控注入，不构成 C1–C4 真实产品组合验收，不解除 M-P2-NATIVE-PRODUCT-PAIR-PREP-01 的 BLOCKED 裁定。** 本批按上一批 B6 候选执行：在共享 `test/fixtures/worker-native-startup-fixture.cjs` 增加**默认关闭**的 `startupAbortAdapter` 选项，独立的 `f.startupStop()` 注入与 E2 的 `f.nativeCommand` / `f.stopCalls` 完全隔离、不信号任何真实子进程；停止后的 `show` 快照报告 unit 已回收，`readText` 注入进程已退出与 cgroup 已清空，`f.startupResidual` 支持残留组；`test/fixtures/worker-native-product-fixture.cjs` 透传开关并让 `f.nativeRead` 在停止后进入已清空/残留分支。新增 `test/worker-native-product-adapter.test.cjs` 6 项：默认关闭仍 `frozen-no-adapter`；guard 未 queue-ACK 时仅 controller/worker 各一次生产 adapter stop、两行 `exit-verified`，但 `cleanupVerified=false` / `unverifiedTargets=1`（未确认角色仍使整体未核实）；三角色全 ACK（`pair-binding` 失败）时三次 stop、`cleanupVerified=true` / `unverifiedTargets=0`；不确定 ACK 为 `unknown` 且无重放；残留组降级 `stop-submitted`；成功启动路径零启动期 stop、交接仍在 E2 形成前且 E2 stop 链不变。全部路径均断言 E2 offer/claim/lease 未形成、`f.stopCalls` 为空、启动期 stop 与普通 stop 权限隔离。**本批修改**：两个共享 fixture、一个新增测试文件；`src/` 生产源码、`package.json`、时间常量与授权模型均未改（本批未发现新的生产缺陷）。**验证**：新增文件 **6/6**；共享 fixture 影响面串行回归第一组 11 文件 **234/234、fail=0**，第二组 11 文件 **306/308**（1 项为 `p2-consistency-audit` CLI 要求 `--audit` exit0 的既有红色，1 项 `PR1: lost finish-registration ACK` 为历史 `LEDGER_OBSERVATION/IDENTITY` 竞争；该文件单独串行复跑两次均 **135/136** 且失败用例各不相同、整组失败用例在单独复跑中通过）；`npm run check` exit0、`git diff --check` exit0、IDE 诊断 0。`p2-consistency-audit --audit` **11/12、ready=false**，`check-list-complete` `covered=153` / `actual=153` / 0 missing，唯一失败 `no-production-source-changes` 为历批未提交的 `src/` 改动，按既有裁定保留红色、未提交 Git。**边界**：未创建/启动/停止/回收任何真实 systemd unit，未执行真实 systemctl/systemd-run/kill/pkill，未操作公网、业务 unit、linger 或 Git 写操作；启动期 stop 全为注入函数。未改 51 秒窗口、原 `T`、`60000/5000/70000`、`allowStop=false`、E2 权限模型、普通 Jobs 默认或 P3 顺序；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、普通 Jobs 仍是默认。**遗留与下一批**：真实 unit 上的 adapter 身份/提交/退出三元组、快速 GC 与换代混淆、C1–C4 真实产品组合证据、51 秒窗口上界实测仍缺；产品组合层的窗口到期与迟到异步回执分支尚未端到端覆盖；建议下一批做 `M-P2-NATIVE-ADAPTER-CLOSURE-01`（见专章 C7），真实 unit 操作仍须单独授权。详见专章。

**2026-11-13 前一批：M-P2-NATIVE-STARTUP-ADAPTER-01 已补齐「生产 systemd 启动期 adapter 合同」的本机受控注入验收闭环；证据等级仍为本机受控注入，不构成 C1–C4 真实产品组合验收，不解除 M-P2-NATIVE-PRODUCT-PAIR-PREP-01 的 BLOCKED 裁定。** 上一批 A6 把「隔离 UUID transient unit 上取得 adapter 真实身份/提交/退出三元组」列为下一批目标，但其前置是用户单独点名的真实 unit 授权，本批不申请、不预演；按批次规范「被阻塞时推进独立任务」，改为在同一授权边界内闭合另一个已确认缺口：`startupAbortAdapter=true` 的三个生产方法（`src/worker-systemd.cjs:341-411`）此前在 `test/` 中零覆盖，只有自建 fixture 的 JS 替身 driver 被验证过。**本批交付**：① 修复 `operation()` 的错误码归一化正则漏掉数字，导致 `WORKER_STARTUP_ABORT_E2_FORMED` 被降级成 `WORKER_SYSTEMD_UNVERIFIED`、丢失结构化拒绝证据；② 新增 `test/fixtures/worker-native-startup-adapter-fixture.cjs`，用真实替身 PID 提供 `/proc` 身份、注入 `systemctl show` 全属性快照与 `--user --no-block stop` 命令，未登记的 argv 形态一律硬拒绝，替身进程由 `t.after` 与 stdin EOF 双重清理；③ 新增 `test/worker-native-startup-adapter.test.cjs` 27 项，覆盖默认 driver 不暴露 adapter、`allowStop=false` 不变、不产生 E2 `stopTerminal`、身份双 show 与组隔离/absent、提交精确 argv 与 `4096`/`≤1000ms` 上限、InvocationID/ControlGroup/MainPID 换代与快照变化拒绝、四类不确定 ACK、独立退出观察区分 absent/残留进程/残留组/换代、以及端到端三角色各一次 stop、窗口到期零调用、E2 形成零配额、ACK 不确定不重放、残留组降级 `stop-submitted`；④ 静态核对断言生产 `src/` 全域无 `startupAbortAdapter: true` 接线，adapter 只能由显式注入的 harness 启用。**本批修改**：`src/worker-systemd.cjs`（一处正则）、`package.json`（`check` 清单补 1 个 fixture，`covered/actual` 153/153）、两个新增测试/夹具文件；其余生产源码、测试业务语义、时间常量与授权模型未改。**验证**：新增文件 **27/27**（单文件两轮 + 整组回归 27/27）；集中串行回归 14 文件 **347/352**（5 项失败：1 项 `p2-consistency-audit` CLI 要求 `--audit` exit0 的既有红色，2 项 `worker-control-registration` 与 2 项 `worker-native-product` 长串行负载漂移；两者单独串行复跑分别 **136/136** 与 **11/11**，失败用例在三次运行间漂移）；E2/窗口重负载 4 文件 **56/56、fail=0**；`npm run check` exit0、`git diff --check` exit0、IDE 诊断 0、替身进程零残留。`p2-consistency-audit --audit` **11/12、ready=false**，`check-list-complete` 保持 0 missing，唯一失败 `no-production-source-changes` 为本批及上一批未提交的 `src/` 改动，按既有裁定保留红色、未提交 Git。**边界**：未创建/启动/停止/回收任何真实 systemd unit，未执行真实 systemctl/systemd-run/kill/pkill，未操作公网、业务 unit、linger 或 Git 写操作；三个替身仅为空转 Node 进程，不承载任何 unit 身份变更。未改 51 秒窗口、原 `T`、`60000/5000/70000`、`allowStop=false`、E2 权限模型、普通 Jobs 默认或 P3 顺序；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、普通 Jobs 仍是默认。**遗留与下一批**：生产 adapter 在真实 systemd 上的身份/提交/退出三元组、快速 GC 与换代混淆、C1–C4 真实产品组合证据、51 秒窗口上界实测仍缺；下一批候选为把共享 `startupFixture` 接入可注入 `startupAbortAdapter` 以闭合 `createNativeProduct()` 失败路径的产品组合集成（需单独批次以控制回归面），真实 unit 操作仍须单独授权。详见专章。

**2026-11-13 前一批：M-P2-NATIVE-STARTUP-ABORT-01 已交付「启动期、E2 尚未形成时的受限失败收尾」的本机工程闭环；证据等级仅为本机受控注入，不构成 C1–C4 真实产品组合验收，也不解除 M-P2-NATIVE-PRODUCT-PAIR-PREP-01 的 BLOCKED 裁定。** 本批把启动期权限严格限定在 `startup verified` 之后、E2 offer/claim/lease 发布之前的交接临界区：`src/worker-native-product.cjs` 在 `createNativeStartup()` 成功后立即 `releaseStartupAbort(..., 'startup-verified')` 并 `await assertStartupHandoff(...)`；`src/worker-native-startup-abort.cjs` 的 `assertStartupHandoff()` 校验 `native-startup-result.json.status==='verified'`、六个 E2 文件全部未形成、且权限未污染/未消耗配额/未执行过 abort，否则 `HANDOFF_REFUSED` / `E2_FORMED`；`executeStartupAbort()` 对已释放、已交接、已污染或非 armed 权限一律拒绝 stop，并在冻结与决策两个时点用 `wallMs`+`monotonicUs` 双时钟判定窗口，窗口外完成强制 `cleanupVerified=false`，迟到异步回执只能持久化证据、不能宣布清理已核实。纠正四处真实缺陷：`createNativeStartup()` 失败 catch 引用 try 内 `const entries` 导致 `ReferenceError`；拒绝码归一化正则漏掉数字，使 `WORKER_STARTUP_ABORT_E2_FORMED` 被降级为 `UNVERIFIED`；证据写入失败时 `startupAbortState().evidencePersisted` 误报 true；零目标时 `rows.every()` 把空集合误报为进程/控制组已清空。结果对象新增 `decisionClockAt` / `frozenMonotonicUs` / `decisionMonotonicUs` / `deadlineMonotonicUs` / `withinWindow` / `windowExpiredAtFreeze` / `windowExpiredAtFinish`，并把 `frozen`、`stop-submitted`、`exit-verified`、`cleanup-unverified` 与 `evidencePersisted` 分开报告。**本批修改**：`src/worker-native-startup-abort.cjs`、`src/worker-native-product.cjs`、`src/worker-native-startup.cjs`、`src/worker-systemd.cjs`、`package.json`（`check` 清单补齐 2 个文件）、`test/fixtures/worker-native-startup-abort-fixture.cjs`（新增）、`test/worker-native-startup-abort.test.cjs`（新增 28 项）、`test/worker-native-product.test.cjs`（交接与失败收尾集成断言）。`src/worker-systemd.cjs` 的 `startupAbortAdapter=true` 契约沿用上一批：普通 driver 的失败路径只冻结与记录，不提交真实 stop。**验证**：新增失败矩阵 **28/28**（两轮）；产品组合文件 **11/11**；串行定向回归第一组 12 文件首轮 **312/314**、文档收敛后复跑 **309/314**（代码未变、仅计划文档变更，新增 4 项为长串行负载下既有墙钟/账本观察时序用例漂移；单独串行复跑 `worker-control-registration.test.cjs` 仍 135/136 且失败用例不同），第二组 5 个重负载文件 **67/67、fail=0**；文档敏感三文件复核 **32/33**、审计单文件 **11/12**，唯一失败均为 `p2-consistency-audit` CLI 用例要求 `--audit` exit0；`npm run check` exit0、`git diff --check` exit0、IDE 诊断 0。`p2-consistency-audit --audit` **11/12、ready=false**，唯一失败 `no-production-source-changes` 恰为本批 4 个未提交的 `src/` 改动，按既有裁定如实保留红色、未提交 Git、未改判定规则。**边界**：未创建/启动/停止/回收任何真实 systemd unit，未执行 systemctl、systemd-run、kill、pkill 或任何公网/业务 unit 写操作；所有 stop 均为 JS 替身，registry 产物均为私有 0600 文件；未改 51 秒窗口、原 `T`、`60000/5000/70000`、`allowStop=false`、E2 权限模型、普通 Jobs 默认或 P3 顺序；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、普通 Jobs 仍是默认。**遗留与下一步**：C1–C4 真实产品组合证据、`stopTerminal` 真实提交后退出证明、生产 submitter 在真实 systemd 下的三角色组合、51 秒窗口上界实测仍未取得；真实 unit 操作须单独授权，本批不申请、不预演。详见专章。

**2026-11-13 前一批：M-P2-NATIVE-PRODUCT-PAIR-PREP-01 已收敛并正式裁定 BLOCKED，不批准真实三角色 Native 产品组合实验。** 直接原因：在 Worker/Controller/Guard 已部分启动、但原生 E2 execution/permit 尚未形成的失败路径中，生产代码不存在经过证明、符合既定授权且在 51 秒内有界的主动收尾方案——`createNativeStartup()` 已按 `worker→controller→guard` 经两个生产 submitter 提交真实 transient unit（`src/worker-native-startup.cjs:105-148`），E2 permit 只在此后的 `prepareNativeTerminalExecution()` 形成（`src/worker-native-product.cjs:21`），CLAIM / `lease.json` / publication 全在 `execute()` 内写入；`stopTerminal()` 需要合法 E2 execution/permit（`src/worker-systemd.cjs:311-336`），普通 `stop()` 默认被 `allowStop=false` 拒绝（`:340`）；生产角色自身失效检查与 systemd `RuntimeMaxSec`（上限 1800s / guard 60s）是被动生命周期，M3 合成 GC 的 PASS 不能替代生产三角色失败收尾，51 秒 Native Terminal 窗口起点 `S` 在 `execute()` 内、`createNativeStartup()` 前置启动全程在窗口之外。本批补齐五项交付：标记**未授权执行**的预期命令清单、`WPC-ACC-C1..C4` 独立证据矩阵、五类失败冻结与回退分析、完整隔离范围/资源上限/原 `T` 与 `S→W` 起点的区别、BLOCKED 最终裁定；不通过重命名实验、拆分窗口或降低证据等级改变结论，不为形成命令清单自行补充任何停止、kill 或清理路径。**本批仅改** `PROJECT_PLAN.md`、`scripts/c3b-window-plan.cjs`（`finding` / `unit-collection.effect` / `unit-collection.decisionRequired` 三处过时事实文字）、`scripts/rollout-design-review.cjs`（`GATES[M-P2-NATIVE-01].reason` / `nonGoals` 第 2 条两处过时事实文字），区分历史事实与当前状态；未改生产 `src/`、测试业务语义、检查逻辑、返回结构、授权字段、历史 C3-B 配置与禁止性约束。**验证**：定向回归 `node --test --test-concurrency=1 test/c3b-window-plan.test.cjs test/rollout-design-review.test.cjs` **21/21、fail=0、exit0**；`npm run check` **exit0**；`git diff --check` **exit0**；只读结构核对确认 `assessC3BWindow()` 的 `assessmentVersion=2` / `status=blocked-by-hard-constraints` / `feasibility=unverified` / `executionAuthorized=false` / `deploymentReady=false`、六条冲突 id/kind、`GATES` 的 id/blocking 与 `decision` 六项 false 全部不变。**边界**：未创建、启动、停止或回收任何真实 unit，未实施任何收尾机制，未操作公网 / linger / 业务 unit / ROLLOUT / P3，未执行 Git 写操作，未专门检查或修复 Git 状态（用户说明 GitHub 已在另一会话同步）；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前、普通 Jobs 仍是默认。**当前主线**：`M-P2-NATIVE-PRODUCT-PAIR-01` 保持冻结；下一阶段只提出一个最小技术决策点「是否单独设计并授权 Native 启动期、E2 尚未形成时的受限失败收尾机制？」——本批不实施，该机制须保留原 Owner / 身份 / 代次 / 一次性操作 / 失败关闭 / 原 `T` 的安全要求，且不得默认获得与 E2 等价的终止权限。（**当前口径注记**：该最小技术决策点已由 `M-P2-NATIVE-STARTUP-ABORT-01` 以本机受控注入的工程闭环响应；本段「本批不实施」与 `M-P2-NATIVE-PRODUCT-PAIR-01` 冻结状态均为当时历史事实，真实 unit 操作授权与 BLOCKED 裁定至今不变，见本批专章。）详见专章。

**2026-11-13 前一批：M-P2-NATIVE-DEV-COLLECT-01 已交付两个原生 submitter 的 `--collect` 最小兼容改造与必要回归，结论「DEV-COLLECT 代码兼容完成」（仅限生产 argv 代码层与本机注入回归，不是真实 systemd 产品组合验收）。** 用户认可 M3 的 PASS（附 R7 限制）并单独批准 DEV-COLLECT；本批只改 `src/worker-submission.cjs:130` 与 `src/worker-native-control.cjs:76`，各在 `--user` 之后、`--no-ask-password` 之前加入恰好一次 `--collect`，其余参数、UUID 派生 unit、generationId/launchId、原身份、权限、RuntimeMaxSec、TimeoutStopSec、KillMode、NoNewPrivileges、UMask、环境隔离与一次性提交规则逐项不变；`src/worker-systemd.cjs` 及其他生产接口未改。新增/更新 4 个测试文件：`test/worker-submission.test.cjs`（完整 argv `deepEqual`、失败/超时一次性）、`test/worker-native-control.test.cjs`（controller/guard 完整 argv、并发/迟到 ACK 一次性）、`test/worker-systemd.test.cjs`（`unit-collected` / `unit-retained` 双终态分支，后者含 M3 未实测的 `ActiveState=failed`，标注证据等级为**本机受控注入**）、`test/worker-native-startup.test.cjs`（三角色组合各一次 `--collect`、早期 GC 身份发现失败保持 `unverified`）。**验证**：批次级统一定向回归按串行拆分两段执行，`test/*` 18 文件 **296/296** + 三个重负载文件 **41/41**，合计 **337/337、fail=0**；默认并发下 336/337、并发 4 下 334/337 的差额全是既有真实墙钟/真实子进程装配超时，串行复跑全绿，未放宽任何生产断言。`npm run check` exit0、`git diff --check` exit0、IDE 诊断 0。`p2-consistency-audit --audit` **11/12、ready=false、exit1**，唯一失败 `no-production-source-changes` 恰为本批两个未提交的 `src/` 改动；`test/p2-consistency-audit.test.cjs` **11/12**，唯一失败为其 CLI 用例要求 `--audit` exit0，两者都按用户裁定如实保留红色，未删检查项、未改判定逻辑、未通过提交 Git 刷绿。**`--collect` 工程缺口**：生产 submitter 代码层已消除，但生产 submitter 在真实 systemd 下的三角色组合行为仍无真实证据（本批不授权真实 unit），证据层未闭合。**M3 已取得的真实证据**：六个 generation `verified-exit`、`unit-collected` 分支、残留 PID 清空、换代旧 binding 拒绝、88 条命令全 exit0、业务 unit 前后 `unchanged=true`、最终资源清零；**仍未覆盖**：`unit-retained` 终态、`ActiveState=failed`、`cgroup.events/populated`、51 秒窗口上界、生产 submitter 真实组合、C1–C6 产品组合证据。**C1–C6 仍缺**：C1 产品组合下身份/归属拒绝性证据、C2「登记/notify ≠ 准入」的产品组合独立观察、C3 终止链 ACK/receipt/组观察齐全、C4 原生退出证明（尚无任何真实产品组合证据）、C5 原生撤权/到期/共同截止、C6 真实显式交接 `WPC-EV-02` 的守恒证据。**下一步最小验收任务**：`M-P2-NATIVE-PRODUCT-PAIR-01`（待单独点名授权），用本批已改造的两个生产 submitter 做一次隔离的三角色真实 systemd 组合提交，采集 C3/C4 所需的原 PID/cgroup/InvocationID 与退出回收证据，沿用 M3 的 UUID 隔离、身份预采集、51 秒观察窗与回退闸门；不触及公网/业务 unit/ROLLOUT。**边界**：8 条硬约束不变，未改 51 秒限制、原 `T`、`60000/5000/70000`、`allowStop=false`、Native permit/E2/owner/lease 权限模型、普通 Jobs 默认、`deploymentReady=false`；未创建/停止/kill/回收任何真实 unit，未操作公网、Tailscale Funnel、Cloudflare、linger 或 systemd 全局配置，未执行完整 C3-B/ROLLOUT/P3，未执行 Git `add`/`commit`/`push`。`M-P2-NATIVE-01` 仍未完成、`M-P2-ROLLOUT-01` 不进入实施、P3 不提前、普通 Jobs 仍是默认。详见专章。

**2026-11-12 前一批：M-P2-NATIVE-GC-REAL-01 已完成一次有界隔离真实 systemd GC 实机验收，结论 PASS（附限制）；当时尚未实施 DEV-COLLECT 生产改造。** 用户正式有条件批准 M3，授权 G3.2 命令类型与五个 UUID transient 场景，禁止完整 C3-B、真实 Native 三角色产品组合、生产 submitter 改造、公网与业务 unit 操作。只读预检 7 项全通过（用户管理器 245.4-4ubuntu3.24、`lb-realpair-gc-*` 无遗留、`--collect` 支持、私有目录不存在、资源充足、cgroup hybrid 层级可读、业务 unit 在范围外）后才创建 unit。实验 UUID `be6427c835994f1aa80bbb18038716cc`，证据根 `/home/cat/.local/state/localbridge-linux/real-unit-gc-be6427c835994f1aa80bbb18038716cc`。**四个前置修正**已只落在本实验程序与本文档：一次性动作配额（`wx` 原子占位在执行命令前，ACK 丢失也视为消耗，回退不重停）、身份采集屏障（角色保持存活直到 `binding.json` 写妥才放行）、回收后证据分支（不假设 `ActiveState=failed`，分别实现 retained/collected，目录缺失不作单独成功证据）、每场景独立 `S_gc/W_gc` 与 `RuntimeMaxSec` 剩余预算（预算耗尽即中止，不把自动超时误判为停止结果）。**实测**：7 次 `systemd-run` 调用（含 1 次 `--help` 预检）与 4 次动作命令全部 exit0；每个 unit/generation 恰好 1 次动作、前缀外动作 0、禁止命令 0、回退 stop 0；六个 generation 全部 `verified-exit`，耗时 363/365/372/10674/647/379ms（最长为 `residual` 的 10.674s，真实观察到 `deactivating/final-sigterm` 下 2 个残留 PID 后被 SIGKILL 清空）；`generation` 两个 InvocationID 不同、旧 binding 被拒且旧 binding 下 0 次命令。**最终残留**：实验 unit 0、socket 0（6 个已 unlink）、cgroup 目录 0、角色进程 0；业务 unit 前后 `unchanged=true`。**独立只读核对**：GC 后 `systemctl --user show` 返回 exit0 且 `Id=<unit>`、`LoadState=not-found`、三属性全空，生产 `parseUnit()` 与 `inspect()` 的 `gone` 分支（`!alive && empty`，`cgroupEmpty()` 在层级仍挂载时把 ENOENT 视为空）与之兼容。**限制**：六场景终态全部为 `unit-collected`，`unit-retained` 终态未被真实触发；`ActiveState=failed` 未被观察；`cgroup.events/populated` 因目录被 GC 删除未能补采且未作成功依据；51 秒窗口上界未被实测（所有场景 ≤10.7s，`effectiveDeadline` 被 `RuntimeMaxSec=45` 截断）；合成单角色 `Type=exec`，**不等同于 C1–C6 完整产品组合验收**。**边界**：未改 51 秒限制、原 `T`、`60000/5000/70000`、`allowStop`、普通 Jobs 默认、`deploymentReady=false`；未改生产 `src/`、未执行完整 C3-B/正式 Worker 后端/ROLLOUT/P3/公网及业务 unit 操作/Git 写操作；未新增无关评审工具。`M-P2-NATIVE-01` 仍未完成。详见专章。

**2026-11-12 前一批：M-P2-NATIVE-GC-PREP-01 已完成 M1/M2 收尾核对与 M3 真实 GC 验收方案准备；M3 真实验证当时仍未获授权、未执行，DEV-COLLECT 仍冻结。** 本批只读核对 + 必要的文档/测试证据纠偏 + 完整定向回归（含 W7b）+ 方案编写，**未创建、停止或回收任何真实 systemd unit**。收尾核对结论：① 51 秒窗口只在 `prepareExecution(options, native=true)` 构造，即 `prepareNativeTerminalExecution()` ← `createNativeProduct()`；该路径**没有「验收模式」开关**，窗口对此组合下每一次执行无条件生效，未来正常 Native 产品执行同样被 51 秒收紧（不是授权放宽）；普通 Jobs / 正常 Worker / 全部 E2 lab 传 `window=null`，生产入口无任何 `createNativeProduct` 引用。② `S→W` 的全部钳制点已逐条核实（`left()`、`before()`、`observe()`、`check()`、`bounded()`、`execute()` 六组截止、`observeClosed()` 一组截止），外部参数与 `eventSchema.strict()` 无法延长；但 `prepareExecution` 既有的 `clock` 注入点只拒绝回拨、不拒绝停滞恒定时钟，属进程内代码权限而非外部参数，已列最小加固建议且不实施。③ **纠偏**：`lease.json` 的 `terminalLeaseSchema` 只有 `{version:2, kind, executionId, leaseId, owner}`，**不含 `until` 或任何时间字段**；时间字段只在 `CLAIM` 与 `publication`。④ 运行时窗口以 `S` 为起点；测试的墙钟区间从 `session.stop()` 起算（`≤ S`），是 `[S, 结论]` 的**超集**、故断言更强；启动、登记、`action('close', 6500)` 与 `gone(guard)` 5s 等待**在窗口之外**，M1 结论只覆盖 terminal execution 的失败收尾，不覆盖整个产品生命周期。⑤ 窗口到期后 `RESULT`/`ledger.save`/`once()`/本地 fs I/O 与产品层 `gone(guard)` 等待**无严格实时保证**，已区分有界操作与无界操作并给出最小修复方案（本批不实施）。**最终回归**：六文件串行定向回归（含 W7b）**107/107、fail=0、exit0、698.464 秒**；首轮曾因 W8 子进程在长串行负载下 20s 内未发 `ready` 而 106/107，属测试装配超时而非生产逻辑，已加固 W8 诊断与等待上限后复跑全绿（详见 G2）；`npm run check` exit0、`git diff --check` exit0、IDE 诊断 0。`p2-consistency-audit --audit` 仍 **11/12、ready=false**（唯一失败 `no-production-source-changes` 全部来自上一批 `src/` 改动），按裁定保留红色，未改规则、未提交 Git；本批**未新增生产源码改动**。**M3 方案**：独立 UUID transient unit、精确 `systemd-run --user --collect` / `systemctl --user show|stop|kill` 命令、全隔离范围、原 PID/startTime/bootId/InvocationID/ControlGroup 预采集、五类场景（正常/失败退出、残留子进程、快速 GC、generation 换代）、51 秒实验观察窗起止、超时/ACK 丢失/组残留冻结、仅对身份核实一致资源的回退清单与「归属不明即停止自动清理」闸门，全部写入专章 G3；明确**不以** unit not-found / `MainPID=0` / 目录不存在作为单独成功证据，且**不等同于 C1–C6 完整产品组合验收**。**门槛**：M3 只有用户单独批准具体命令与维护窗口后才可执行；证明 `--collect` 与原身份验证、独立退出证据兼容，才提交 DEV-COLLECT 最小生产修改方案；若关键证据不可恢复或无法排除残留/换代混淆，则冻结 DEV-COLLECT、不降低证据标准。8 条硬约束不变；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前、普通 Jobs 仍是默认；未改 51 秒限制、原 `T`、`60000/5000/70000`、`allowStop`；未执行完整 C3-B、正式 Worker 后端、ROLLOUT/P3、公网及业务 unit、Git 写操作。详见专章。

**2026-11-12 前一批：M-P2-NATIVE-BOUND-IMPL-01 已交付 M1+M2 受限实施，结论「可行（仅限 51 秒失败收尾边界的本机工程验证）」；M3 未获授权、DEV-COLLECT 继续暂缓。** 用户认可 `M-P2-NATIVE-BOUND-01` 的 B 结论并批准 M1+M2。M1 在**仅** `prepareNativeTerminalExecution` 路径新增 51 秒绝对验收窗口：`src/worker-native-product-scope.cjs` 导出 `NATIVE_ACCEPTANCE_WINDOW_MS=51000`；`src/worker-terminal.cjs` 新增一次性 `acceptanceWindow()`、`timerBudget(scope, clock, window)` 的双时钟 `left()` 钳制，并在 `execute()` / `observeClosed()` 把实际截止压到 `min(原截止, 窗口截止)`；`src/worker-native-product.cjs` 增加可选 `clock` 注入（默认不变）供受控回归。窗口起点取原 owner 进程内**首次事件接受时的 `budget.now()` 双时钟样本**（permit + `eventSchema.strict()` + `used` 单次门），不可由请求字段构造、延长或刷新；原 `T`、`clockAnchor`、`60000/5000/70000`、capability 校验、普通 Jobs / 正常 Worker / 全部 E2 lab 行为均未改。M2 新增 `test/worker-native-bound-window.test.cjs` **11/11**（含真实墙钟 15s、两角色 15s+15s 串行残留、wall/mono/both 双时钟越界、ACK 丢失＋残留、提前 GC、迟到回执、真实 owner 死亡），三种结论区分与「无第二次 stop / 无 E2 重发 / 无 permit 重建 / 无超时后成功回执」均断言。**验证**：六文件串行定向回归 **106/106、fail=0**；新增文件 **11/11**；`npm run check` exit0、`git diff --check` exit0、IDE 诊断 0。`p2-consistency-audit --audit` **11/12、ready=false**、其测试 **11/12**：唯一失败为 `no-production-source-changes`，实施前基线只有 `PROJECT_PLAN.md` 未提交，本次三处 `src/` 改动全部来自本批；按用户裁定如实保留红色，未删检查项、未改判定规则、未提交 Git。未运行全仓 `npm test`（已知该审计测试按原规则会红）。**结论边界**：只证明本机注入环境下 51 秒失败收尾可被收紧并安全冻结；真实 systemd 快速 GC 证据（M3）、C1–C6 真实产品组合证据、两个 submitter 的 `--collect` 缺口、完整 C3-B 禁令仍未解除，未纳入 `bounded()` 的本地 fs 读取极端挂起是既有实现限制。8 条硬约束不变；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前、普通 Jobs 仍是默认；未执行真实 unit、公网、业务 unit、ROLLOUT、P3、Git 写操作。详见专章。

**2026-11-12 前一批：M-P2-NATIVE-BOUND-01 已交付 51 秒失败收尾边界分析与 C1–C6 证据/失败矩阵，结论 B（有条件可行），不进入 DEV-COLLECT。** 用户正式选择 DEV-BOUND；本批纯只读分析，只更新 `PROJECT_PLAN.md`。核心证据：① 运行时 `src/` 全域**无 51 秒硬门禁**（检索 0 命中），`timerBudget` 以原 `T` 为锚，`observe()=T+70s`、`executionUntil=min(now+60s, T+60s)`；51 秒只是 `scripts/c3b-window-plan.cjs` 的静态评估窗口与 W6 文字约束，未下发运行时，且窗口起点（通知）与 `T` 的时钟基准未统一。② 成功路径确认退出即提前结束（`src/worker-terminal.cjs:449` / `:495`），但失败路径（MainPID 退出 + cgroup 残留）最多耗到每角色 15s + guard 5s，**没有任何用例测量「从首个 stop 到三种结论之一」≤51s**，测试用虚拟时钟越界只证「到期拒绝」。③ 五类失败场景（owner 死亡、ACK 丢失、残留组、提前 GC、多角色顺序）均有本机结果状态断言，但无 51 秒耗时边界断言，且缺组合场景。④ `inspect()` 对 unit not-found 要求 `!alive && empty` 且三属性全空，依赖原 PID `/proc` 缺席 + 原 cgroup 目录递归空 + 双 `show` 快照；`--collect` 快速 GC 下这些独立证据仅有本机注入测试，**无真实 systemd 证据**。⑤ 两个门禁独立已复核：普通 `stop()` 用 `allowStop`+REASONS+stopLease，`stopTerminal()` 用 execution/permit+阶段/目标/请求+一次性 stops，互不读取对方门禁变量。**直接决定：不进入 DEV-COLLECT**——其当前定义只改两个 submitter 的 `--collect`，既不提供 51 秒运行时门禁，也不提供快速 GC 的真实身份/组证据，单独实施无法使 C1–C6 验收可行。条件为三个有明确终点的可验证步骤（M1 门禁接口与时钟锚、M2 51 秒内失败收尾端到端断言、M3 真实 GC 证据，须独立授权）；若 M1 证明任一失败分支无法在 51 秒内安全冻结，结论自动转 C 并停止投入。**本批未改 `src`/`test`/`scripts`、未运行真实 unit、未改时间常量/`allowStop`/`deploymentReady`、未碰公网与业务 unit、未执行完整 C3-B/ROLLOUT/P3、未做 Git 写操作**；8 条硬约束、长期方向 C、A+C 裁定不变；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前、普通 Jobs 仍是默认。详见专章。

**2026-11-12 前一批：M-P2-DECISION-SYNC-01 已完成独立复核与后续开发决策调整（研发方向待用户裁定，里程碑仍冻结）。** 基于 `M-P2-REVIEW-REPAIR-01` 与本批独立源码复核，在 `PROJECT_PLAN.md` 新增决策同步专章，并在 E2/E4/E5/E6、N8.2 与 W12 就地追加当前口径注记：① `src/worker-systemd.cjs:311-340` 的 `stopTerminal()` 走独立 execution/permit 授权、普通 `stop()` 才检查 `allowStop`，故「禁止 `allowStop` 使 C4 路径不可达」为事实错误；② `session.handoff()` → `action('replace')` → `closeChild('handoff')` → `maintenanceHandoff()` → `handoffForMaintenance()` → `PrototypeBackend.handoff()` → `spawnChild()` → `verifiedOpen()` 是已有跨进程编排，正式入口未接 Worker 才是缺口；③ `cleanupMs` / `observationMs` 是截止上限、观察轮询在确认退出后提前结束、登记 ≤15s 包含在 ≤45s 启动预算内，故「60/70 秒必耗 / 45+15 串行 / 物理不可能」表述过强，准确结论是「51 秒内的完整流程及失败收尾保证尚未证明」；④ 撤回 E5 中 `quiesce` 落到 MCP 子进程的未证实推断与 E6 对 `src/setup.cjs:162-211` 的抽样误判。**决策调整**：阻塞性质由「规范锁死 / 物理不可能」重定义为「真实产品组合证据缺失 + `--collect` 工程缺口 + 51 秒失败收尾边界未证明 + 正式入口未接」四类未闭环事项；长期方向 C、A+C 裁定、8 条硬约束、`deploymentReady=false` 均不变，`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前。**DEV-COLLECT / DEV-BOUND / DEV-HOLD 三个研发方向属需用户裁定的事项，本批不代为选择、不启动任何 DEV-\* 实施、未改生产源码**；详细选项与授权边界见专章。本批仅改 `PROJECT_PLAN.md`；未执行完整 C3-B、真实 unit 启停、公网操作或 Git 写操作；普通 Jobs 仍是默认。验证：`--assess` 仍 `blocked-by-hard-constraints` / `feasibility=unverified`、`--audit` 12/12 `ready=true`、`--plan` 实施未授权、`git diff --check` exit0、三文件串行定向回归 64/64、IDE 诊断 0 条。

**2026-11-12 前一批：M-P2-REVIEW-REPAIR-01 已完成事实纠偏、只读评估修复及本机取证研究；真实原生验收仍冻结。** 本批按用户“基于独立复核调整规划并执行下一步”实施：确认原生 `stopTerminal` 使用独立 execution/permit 授权、实验 owner/controller/MCP/service 交接编排已存在、60/70 秒为上限而非必耗时、登记 ≤15 秒包含在启动 ≤45 秒内；修正契约、`--assess` v2、ROLLOUT 元数据与稳定引用，补原生授权边界及 v1/v2 回收证据矩阵。当前阻塞准确表述为“submitter 未使用 `--collect`、51 秒内最坏失败收尾尚未证明、完整 C3-B 禁止、真实产品组合证据和真实操作授权缺失”。普通 Jobs 默认、`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、ROLLOUT 不实施、P3 不提前；生产 `src/`、时间常量、`allowStop` 和运行配置均未改，未启停真实 unit、未操作公网、未执行 Git 写操作。当前权威后续计划见下方 `M-P2-REVIEW-REPAIR-01` 专章；先前批次原文保留，其过时结论不再支配当前开发。

**2026-11-12 前一批：M-P2-EVIDENCE-MAP-01 C 层取证结构与证据缺口已交付（纯架构分析，里程碑仍未完成）。** 承接上一批「下一批建议」，本批只读核对 N2/N3、`WPC-ACC-C1..C6`、契约 2.2 / 5.1 / 8.1 / 11.1、C3-B 六条硬冲突与相关源码，在 `PROJECT_PLAN.md` 新增 `M-P2-EVIDENCE-MAP-01` 专章：① C1–C6 逐项固化「必需证据 / 允许等级 / 现有证据 / 缺口 / 授权前置 / 失败冻结」；② 五类生命周期事件 `WPC-EV-01..05` 与证据标注规则；③ 如实陈述 51 秒窗口与 `cleanupMs=60000` / `observationMs=70000` / `guardStartupSlackMs=5000` 的结构性阻塞——在 8 条硬约束下完整 C3-B 同窗口路径仍不可达，**不提出任何放宽**；④ 只读核实契约 11.1：服务侧排空脱离存在上层编排（`src/server.cjs:370-384`、`src/worker-mcp.cjs:209/234/247`、`src/worker-lifecycle.cjs:96`、`src/worker-instance-events.cjs:104-108`），owner 侧 `src/worker-product.cjs:108-117` 无共同编排者，两者仍独立，语义对齐不等于编排实现；⑤ 固定行号引用清单，`PROJECT_PLAN.md:1078` 已漂移、`src/setup.cjs:162-211` 存疑，其余抽样首行匹配，本批**未改脚本**。**本批只改 `PROJECT_PLAN.md`，未改生产代码、测试、脚本、配置、时间常量、`allowStop`、后端选择、`deploymentReady`；未执行完整 C3-B、未启停真实 unit、未触碰公网窗口、未执行 Git `add`/`commit`/`push`**。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不进入实施、P3 不提前、普通 Jobs 仍是默认；不得通过降低真实验收要求完成里程碑。详见专章。

**2026-11-12 前一批：N4 方向性裁定已同步、P2 审计历史变更基线已建立、ROLLOUT `GATES` 元数据已同步（`M-P2-NATIVE-01` 仍未完成）。** 用户本轮确认 N4 沿用既有结论 **A+C、拒绝 B**，`N4-D` 仅作当前临时冻结执行状态、不覆盖方向性决策，8 条硬约束不变。本地只读取证发现全仓无字面 `A+C` 决策记录；历史唯一明确的方向裁决是 W1「正式选择 C：产品语义重构」「正式拒绝 B」「方向 A 不接受为等价验收、仅允许作为研发取证方法（W7）」，而当前 `N4-A..D` 是 2026-11-11 重评批次新写的另一组选项——差异清单见 N8，**两侧选项定义均按原文保留，不重新解释、不重新设计已确定的产品边界**。已把「待用户裁定」类表述全部改为已裁定口径，并将此前选择与 W2 五条结构性理由同步到 `PROJECT_PLAN.md` N8/W1 及 `docs/C3B_DECISION_REVIEW_PROMPT.md`。本批接受上一批 W12/N7/历史快照/WPC C 层交叉引用收尾成果，`WPC-ACC-C1..C6` 内容与状态不变。一致性审计方面：核对 `M-P2-WORKER-CONTRACT-01` C2 授权批次的 4 个 `src/` 改动，建立「文件 / 摘要 / 授权批次依据 / 回归证据」历史变更基线（见专章）；`no-production-source-changes` 检查项与判定逻辑未删未改，上一批 16/17 与 `ready=false` 为当时真实结果、原文保留。用户补充说明 HEAD `37bdf48` 系其让另一会话提交到 GitHub 以便 ChatGPT 分析，因此当前工作区干净、真实 `--audit` 自然为 12/12 `ready=true`；**本批未执行任何 Git 写操作，也未篡改脚本或结果**。按单独授权仅同步 `scripts/rollout-design-review.cjs` 的 `GATES` 元数据（里程碑状态、阻塞原因、稳定章节来源引用、WPC A–D 证据等级对应），未改 `runRolloutReadinessCheck()`、生产代码、时间常量、普通 Jobs 默认、`allowStop`、后端选择、`deploymentReady`、公网入口与真实 unit。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不进入实施、P3 不提前启动、普通 Jobs 仍是默认。详见本批记录。

**2026-11-11 前一批：M-P2-NATIVE-01 验收范围重评已交付（纯文档设计，里程碑仍未完成）。** 用户授权执行上一批定义的下一步。本批只读核对原六项原生验收矩阵（`docs/DUAL_AGENT_REVIEW_2026-10-15.md:1377-1388`）、C3-B 六条硬冲突、三项否决与 `M-P2-REAL-01..04` 隔离 lab 证据，在 `PROJECT_PLAN.md` 新增当前有效的重评章节：① 原六项逐项判定——身份/READY/终止链保留为必须并收窄对象，owner 失效拆分为「共同截止等拒绝性证据保留、失效后恢复移出」，真实维护交接限定为显式 `WPC-EV-02`，两类公网入口移出本里程碑归 ROLLOUT D 层；② 新 C 层 `WPC-ACC-C1..C6` 范围与强制证据等级规则；③ 明确 51 秒窗口与 `cleanupMs=60s` / `observationMs=70s` 的物理冲突仍构成结构性阻塞，当时列出 `N4-A..D` 选项定义（默认 `N4-D` 维持现状），**不推荐也不实施任何放宽**；④ 完成标准与进入条件、ROLLOUT/P3 依赖不变。N4 方向性裁定已于 2026-11-12 同步（见 N8），本段「选项定义」与当时状态描述保留为历史快照。**本批只改 `PROJECT_PLAN.md` 与 `docs/WORKER_PRODUCT_CONTRACT.md` 的一行交叉引用，未改生产代码、测试、脚本、时间常量、`allowStop`、unit、公网窗口或配置，未执行完整 C3-B，未提交或推送 Git**。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、ROLLOUT 实施未授权、P3 仍排在 P2 之后、普通 Jobs 仍是默认。当前执行状态为 `N4-D` 临时冻结，不覆盖 N8 的方向性裁定。详见下方重评章节。

**2026-11-11 前一批：M-P2-WORKER-CONTRACT-01 已完成 C1/C2 实施与 C3/C4 必要性重评（C3/C4 判定不必改造）。** 用户按「先把 C1 做扎实 → 完成 C2 分层语义对齐 → 重新评估 C3/C4 是否真的有必要改造」授权本批。C1 新增 `test/worker-handoff-contract.test.cjs`：把 `WPC-HO-P1..P10` 与 `F1..F9` 编号化为可机器复核的矩阵（证据锚点、禁止自动恢复承诺、协议版本 `version:1`、普通 Jobs 默认与 strict schema 锚点），并补齐 4 个真实本机用例（P9 并发 latch、F6 服务侧排空超时、P10 授权复核失败、F9 停止后拒绝交接且不重建 Worker）。C2 在 `src/worker-mcp.cjs` 导出冻结的 `HANDOFF_SEMANTICS` / `HANDOFF_ERRORS`，`description()` 新增可选 `handoffSemantics`；`src/worker-product.cjs` 导出 `OWNER_HANDOFF_SEMANTICS` 并在会话结果返回同一分层字段；`WORKER_` 错误恢复文案与 `src/worker-product-mcp.cjs` / `src/worker-product-controller.cjs` 的 `detached` 桥接点明确「服务侧排空脱离 ≠ owner 侧子进程替换」；错误码保持分层，未改后端选择、未新增自动恢复、未新增协议版本或新 `src` 文件。C3/C4 只读重评：`createNativeProduct` 的 `used` + `O_EXCL` 一次性语义恰好实现新契约的「新实例须独立核验、失败冻结、不重试同一 registry」，不是缺陷；`commandRecovery` 的六类标志与 `.strict()` schema 已与契约 2.3/4.5 逐项一致，故**两者均不实施生产代码改造**，仅纠正契约文档第 7 节的模块分类并新增 10.3 重评记录。回归：新增文件 5/5、`worker-mcp` + `worker-product` 37/37、产品契约/原生组合/恢复描述/私有 RPC 41/41（均串行），`node --check` 通过。**本批未改时间常量、51 秒窗口、`allowStop`、`scripts/lb`、测试以外的运行入口或配置，未启停 unit、未触碰公网窗口、未运行全仓测试、未提交或推送 Git**；工作区中此前批次遗留的未提交修改完整保留。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、ROLLOUT 实施未授权、P3 仍排在 P2 之后、普通 Jobs 仍是默认。当时规划的下一批为 `M-P2-NATIVE-01` 验收范围重评（须单独授权，本批已交付），见下方批次记录与 `docs/WORKER_PRODUCT_CONTRACT.md`；该规划为历史快照，当前有效范围见下方重评专章。

**2026-11-11 前一批：M-P2-WORKER-CONTRACT-01 独立技术契约已交付，生产代码改造待单独确认范围。** 用户正式启动该里程碑，明确「先交付独立技术契约文档，再进入生产代码改造」。本批新增 `docs/WORKER_PRODUCT_CONTRACT.md`（`WPC-01 v1`）：产品定位与承诺边界、五类生命周期事件与六类恢复场景、9 个产品语义状态及禁止转移、恢复契约、维护交接 `P1..P10` 前置条件与 `F1..F9` 失败矩阵、普通 Jobs/Worker 职责边界、12 个模块的复用/保留/限制/待重构/暂不接入分类、A–D 四层验收矩阵、12 条不变式、生产代码改造 `G1..G6` 准入条件与 `C1..C4` 建议分批、6 项待核实项。契约明确区分服务侧排空脱离（`PrototypeBackend.handoff()`）与 owner 侧子进程替换（`src/worker-product.cjs` 的 `handoff()`），不新增代码中不存在的状态枚举，不把 lab 隔离证据当作完整原生验收。**本批未改任何生产 `src`、测试、脚本、运行入口或配置，未新增测试，未启停 unit、未触碰公网窗口、未运行生产测试、未提交或推送 Git**；工作区中此前批次遗留的未提交修改完整保留。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、ROLLOUT 实施未授权、P3 仍排在 P2 之后、普通 Jobs 仍是默认。**生产代码改造属于下一阶段**：须按契约第 10 节确认范围与授权后实施，本批不擅自改动生产代码。详见 W9 与 `docs/WORKER_PRODUCT_CONTRACT.md`。

**2026-11-11 前一批：M-P2-WORKER-DECISION-01 长期架构决策落地（仅文档收敛，未改代码）。** 用户基于 `M-P2-NATIVE-ARCH-01` 架构可行性收敛正式选定 **C：产品语义重构**，把 Worker 长期目标从「完整、持续、能够应对任意 MCP 重启和 owner 异常的受管 Worker 生命周期」调整为「**显式维护交接 + 已确认结果归档 + 严格失败关闭**」的受管任务执行架构；正式拒绝 B（不放宽 51 秒绝对窗口、不改生产时间常量、不开 `allowStop=true`、不执行完整 C3-B、不绕过原 owner/`permit`/E2 与终止授权、不改普通 Jobs 默认、不自动回退重放），且不接受 A（分阶段隔离证据链只是研发取证方法，**不等于完整真实 Native 产品组合验收**；本批不授权降低验收标准完成原 `M-P2-NATIVE-01`）。本批只修改 `PROJECT_PLAN.md`：新增长期架构决策章节、新产品定位与生命周期契约、六类重启/恢复场景区分表、长期不变约束、安全不变式、里程碑依赖、12 个模块的映射表与统一术语；历史批次记录、测试结果、授权记录与真实验收结论原文保留，仅对被新决策取代的旧目标加当前口径注记。按实际代码核对确认：`deploymentReady=false` 仍有效，普通 Jobs 仍是默认后端，正式 `lb` 入口及 Cloudflare/Funnel 两类公网入口仍未接 Worker 后端，`createNativeProduct` 仍是独立、显式、一次性的实验工厂，维护交接、结果恢复与异常退出能力各有不同保证边界；`M-P2-NATIVE-01` 父里程碑未完成、ROLLOUT 实施未授权、P3 仍排在 P2 之后。**当前主线**改为先完成 `M-P2-WORKER-CONTRACT-01` 生命周期契约，再按其结论重新评估 `M-P2-NATIVE-01` 验收范围，之后才轮到 `M-P2-ROLLOUT-01` 与 P3。当前运行环境仍存在外部既有的 12 小时 Funnel 公网窗口，任何停止、重启、撤销或依赖窗口的验收均须单独授权。**本批未改任何生产 `src`、测试、脚本或配置，未新增测试，未启停 unit、未触碰公网窗口、未运行生产测试、未提交或推送 Git**；工作区中此前批次遗留的未提交修改均完整保留。详见下方 `M-P2-WORKER-DECISION-01` 章节。

**2026-11-11 前一批：第十三批文档纠偏与第十四批运行环境来源核查已完成并统一回归。** 用户批准两批连续执行：第十三批仅修正 `PROJECT_PLAN.md`、完成一致性审计、不改生产代码；第十四批只读核查两个 active unit 的启动来源、运行目的与当前状态，不停止或重启。第十三批纠正了第十至十二批把已授权完成的 `M-P2-REG-02`（2026-11-06 组合默认 v5/LIR1）与 `M-P2-STABILITY-05`（2026-11-08 释放协调默认）重写成「默认仍 v3、切换需确认」的**文档叙述回退**（源码与远端 `14aa05e` 无差异，非实现回退），并登记现有 12 项一致性审计未覆盖该类矛盾；复核 `p2-consistency-audit --audit` **12/12**、批次序列 `1..14`、`npm run check` exit0、`git diff --check` clean、IDE 诊断 0。第十四批只读查明：`localbridge-tailscaled.service`（`MainPID=42440`）与 `localbridge.service`（`MainPID=42765`）由**外部于 2026-11-11 09:50:58 / 09:52:04 CST 启动**，`~/.config/systemd/user/localbridge.service` 由 `scripts/lb` 于 09:52:04 生成，审计日志留有 `bridge.starting` / `tunnel.connected`；目的是运行一次 12 小时 Tailscale Funnel 公网 MCP 窗口：`node src/bridge.cjs --funnel`、`bridge-status.json` 的 `public=true` / `publicPolicy=deadline` / `publicUntil=2026-11-11T13:52:04.315Z`（21:52:04 CST），Funnel 前台进程 `PID 42877` 把 443 转发到 `127.0.0.1:6793`。`Linger=no`、`UnitFileState=static`、无 `[Install]`/`WantedBy`/`TriggeredBy`，非开机自启；核查期间两者 `MainPID`/`InvocationID` 未变，窗口仍被使用（审计活动持续到 11:11）。**本两批未启停/重启任何 unit、未开启或关闭公网、未改任何生产 `src`、未运行 `scripts/lb start|stop|restart|panic`、未提交或推送 Git**（远端仍 `14aa05e`）。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、ROLLOUT 实施未授权、P3 仍排在 P2 之后、普通 Jobs 仍是默认。**当前存在外部既有的公网窗口，任何处置或依赖公网的验收须另行单独授权。**详见两批节。

**2026-11-11 前一批：M-P2-STABILITY-01 worker 登记竞争稳定性收尾已完成并统一回归。** 用户同意把下一批从 P2 文档收尾改为优先解决 worker 登记竞争；同日已授权把第十、十一批改动推送到 `origin/codex/tailscale-funnel-readiness`（`f3498f9..14aa05e`）。本批只读定位 A31 偶发 `bootstrap-prepare / ACQUIRE_UNVERIFIED` 的根因：**不是新缺陷**，而是默认 v3 登记策略下「正常原子 `registry.save()` 发布与私有控制子进程 paused 账本观察窗口重叠」触发的既定保守拒绝 `LEDGER_OBSERVATION/CURRENT/IDENTITY`，是否重叠取决于 CPU 拥塞。用既有受控交错资产取得确定性证据：同一 `ledger/CURRENT/transition` 交错下 v3/v4 `accepted=false`、`opens=1`、拒绝形态完整，v5/LIR1 `accepted=true`、`refusal=null`、`opens=2`（一次有界身份重检）。修复只落在 `test/worker-control-registration.test.cjs`：A31 改用已有的 v5 策略验证其「rival 排除 + 一次性持久 claim」不变量并显式断言成功路径无保守拒绝，新增 `M-STABILITY` 用例锁定 v3/v4 拒绝与 v5 恢复；**生产源码零改动、默认策略零改动**，v3 拒绝行为仍由 PR1/PR2 与 60 项交错矩阵覆盖。验证：定向首轮 **5/5**，连续 **10 次 × 5/5 = 50/50** 全绿；全量 `npm test` **1605/1596/9**（上批 1604/1594/10，新增 1 项通过），剩余 9 项为 `funnel-trial` 7 项并发时序、`DIAG1` 的 `socket hang up` 1 项、IDE `SAFE_DELETE_BULK_CONFIRM_REQUIRED` 1 项，**A31 与 M-STABILITY 在全量并发下均通过**；三文件串行复核 **172/172，exit0**（上批 180 项 1 失败）。`npm run check` exit0、`git diff --check` clean、IDE 诊断 0、`p2-consistency-audit --audit` **12/12**。**未改生产时间常量、未开 `allowStop`、未放宽 51 秒窗口、未执行完整 C3-B、未切换正式后端、未开公网/linger、未提交或推送 Git**（远端仍为 `14aa05e`）。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、ROLLOUT 实施未授权、P3 仍排在 P2 之后、普通 Jobs 仍是默认。**待决**：默认 v3 下正常原子发布仍会保守拒绝；把默认切到已有 v5 属产品决策，项目历史要求先确认，本批未擅自实施。详见本批节。

**2026-11-10 前一批：P2 阶段性收尾与一致性审计（M-P2-CONSISTENCY-01）已完成并统一回归。** 用户要求「默认零副作用、只读核验、只允许必要的文档修订、不触碰生产源码和运行环境」。本批新增 `scripts/p2-consistency-audit.cjs`：默认 `--audit` 零副作用（12 项只读检查，唯一外部命令为 `git status --porcelain`），覆盖静态清单完整性、决策记录、决策提示词时点、当前状态标志、过度宣称、文档链接、命令登记、CLI 模式、历史 shell 口径、公开时限、批次编号与生产源码改动；`scripts/rollout-design-review.cjs --check` 复核运行环境 **11/11 ready**。修订前审计基线 **5/12**；完成 10 处失效链接、跨文档口径矛盾、批次编号与决策时点的必要修订后 **12/12，exit0**。新增 `test/p2-consistency-audit.test.cjs` **12/12**，与上一批设计评审回归合计定向 **23/23**；`npm run check` exit0、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1604/1594/10**（上批 1592/1582/10，新增 12 项全过），10 项为并发时序与本机批量删除保护，四文件串行复核 **180 项 / 179 通过 / 1 项偶发**（A31 `ACQUIRE_UNVERIFIED`），该用例三次定向重跑 **4/4**，如实记录、不虚构全绿。**本批未改任何生产 `src`、未切换正式后端、未改运行入口/配置/凭据、未启停 unit、未开公网/linger、未提交或推送 Git**（远端仍停在 `f3498f9`）。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、ROLLOUT 实施未授权、P3 仍排在 P2 之后、普通 Jobs 仍是默认。详见本批节。

**2026-11-10 前一批：M-P2-ROLLOUT-01 设计评审（M-ROLLOUT-DESIGN-01）已完成并统一回归。** 用户就上一批 3 项待决明确表态：不执行完整 C3-B、不修改生产时间常量、不开启 `allowStop=true`，以「风险与开发收益之间更合理」为由优先转向 `M-P2-ROLLOUT-01` 设计评审。三项均否，故 51 秒绝对上限、固定名 unit/无 `--collect` 边界、生产时间常量、普通 Jobs 默认与 `deploymentReady=false` 全部保持不变。本批新增 `scripts/rollout-design-review.cjs`：默认 `--plan` 零副作用（目标、4 段门槛链、现状盘点、S0–S5 六阶段、5 层接口衔接、7 项风险与缓解、验收条件、失败冻结、禁止清单），`--decision` 输出 6 项全 false 的决策记录，`--check` 做 11 项只读前置核验；**无 `--run`、无 ACK、无变更性命令**。真实只读执行：`--plan`/`--decision` exit0，`--check` **exit0 / 11/11 ready**（两个业务 unit `inactive/MainPID=0`、无遗留 lab unit/锁、`PUBLIC_ACK` 未设置、默认仍普通 Jobs、公网门禁在位、`deploymentReady` 仍 false、11 份依据文件摘要固定）。新增 `test/rollout-design-review.test.cjs` **11/11**；`npm run check` exit0、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1592/1582/10**（上批 1581/1572/9，新增 11 项全过），10 项为 `test/funnel-trial.test.cjs` 7 项、`worker-control-registration` 1 项、`worker-launch` 1 项、`worker-prototype` 1 项（IDE 注入 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`），四文件串行复核 **193/193**。**本批未改生产 `src`、未切换正式后端、未改变普通 Jobs 默认、未安装持久 unit、未开公网/linger、未运行 `scripts/lb start|stop|restart|panic`、未提交或推送 Git**（远端仍停在 `f3498f9`）。`M-P2-NATIVE-01` 父里程碑仍未完成，S0 门槛阻塞，ROLLOUT 实施与 P3 均未授权。详见本批节。

**2026-11-10 前一批：三 unit 真实身份验收与 C3-B 窗口冲突评估（M-P2-REAL-04）已完成并统一回归。** 用户给出「同意授权」后，先只读核查确认完整 `createNativeProduct` 三角色真实窗口与既定 51 秒绝对上限**物理冲突**：内部 `cleanupMs=60s`/`observationMs=70s`、guard `RuntimeMaxSec=60s`、startup 45s + registration 15s 均超窗口，且要求固定名 unit/无 `--collect`、`allowStop=true`、一次性 O_EXCL 状态与私有 MCP 子进程；这些属需用户决定的架构/窗口上限变更，未擅自放宽。本批在既有隔离边界内新增 `scripts/real-unit-triple-check.cjs`（三个 UUID transient unit、worker/controller `Type=exec` + guard `Type=notify`、三 owner 原子预检后有界回收），并给 `scripts/c3b-window-plan.cjs` 增加 `--assess`（6 条硬冲突、3 项待决）。最终真实执行 **exit0 / ISOLATED_REAL_UNIT_TRIPLE_CHECK_PASSED，9/9**：worker/controller/guard `MainPID=287639/287652/287660`，三个 `InvocationID`/`ControlGroup` 独立不嵌套，guard 由自身 MainPID 发送固定 `READY=1`，单序握手，三个 cgroup 组空、`socketRemoved=true`、`cleanupVerified=true`。执行中定位并修复合成角色 `save()` 并发 `.tmp` 竞争导致 MainPID 提前退出的真实缺陷（此前 pair/matrix 的 controller 也受其影响）。新增 `test/real-unit-triple-check.test.cjs` **8/8**，四套相关回归合计 **36/36**；`npm run check` exit0、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1581/1572/9**（上批 1573/1562/11，新增 8 项全过），9 项为并发时序与本机批量删除保护，串行复核 **36/36** + **135/135**。后置只读复核无遗留 lab unit/锁、业务 unit 仍 inactive。**未改生产 `src`、未装持久 unit、未开 `allowStop`/公网、未提交 Git**；`M-P2-NATIVE-01` 父里程碑与 `deploymentReady` 仍未完成，完整 C3-B 窗口需用户就 3 项决策明确表态。详见本批节。

**2026-11-10 前一批：C3-B 隔离停止矩阵与期限撤权真实验收（M-P2-REAL-03）已完成并统一回归。** 三角色真实窗口仍缺单独维护授权，按「阻塞时推进独立任务」在既有隔离边界内新增 `scripts/real-unit-matrix-check.cjs`：默认 `--plan` 零副作用，仅显式 ACK 才串行执行 5 个场景（`maintenance`/`normal-stop`/`panic`/`hard-exit`/`expiry`），每场景独立 UUID transient unit pair、双 owner 预检后有界停机、私有 socket 清理。最终真实执行 **exit0 / ISOLATED_STOP_MATRIX_PASSED，5/5**：controller/guard 真实 PID `248739/248748` … `248964/248972`，maintenance 单序握手、panic 立即双停、hard-exit 仅 SIGKILL 绑定 controller MainPID、expiry 由 `RuntimeMaxSec=8` 退役且零主动 stop；五场景 `socketRemoved=true`、`cleanupVerified=true`。执行中定位并修复两处真实问题：私有 `p.sock` 残留、`--collect` 竞态下 `Unit not loaded` 被误判为清理失败。新增 `test/real-unit-matrix-check.test.cjs` **10/10**；`npm run check` exit0、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1573/1562/11**（上批 1563/1552/11，新增 10 项全过），11 项为并发时序与本机批量删除保护，串行复核 **54/54**、登记文件 **133/135**（剩余 2 项定向 **2/2**）。后置只读复核确认无遗留 lab unit/锁、业务 unit 仍 inactive。**未改生产 `src`、未装持久 unit、未开 `allowStop`、未开公网、未提交 Git**；三角色产品组合与 `M-P2-NATIVE-01` 父里程碑仍未完成，`deploymentReady` 仍 false。详见本批节。

**2026-11-10 前一批：C3-B 真实窗口授权材料与独立证据复核（M-P2-C3B-PLAN-01）已完成并统一回归。** 依用户「先规划具体选择」的要求，本批明确不选三角色真实启停（需单独维护授权与回退单），也不抢先 `M-P2-ROLLOUT-01`；新增 `scripts/c3b-window-plan.cjs`：默认 `--plan` 输出 51 秒绝对上限窗口、三角色命令、失败冻结与回退单并显式 `executionAuthorized=false`，`--check` 做只读前置核验，`--verify` 独立复核前两批真实证据。真实只读执行：`--check` **exit0 / 10/10**（业务 unit 均 inactive、无遗留 lab unit/锁、8 份源码摘要固定、可用内存 5877688 kB）；`--verify` **exit0**，单角色与双角色两份证据均 `verified=true`。新增 `test/c3b-window-plan.test.cjs` **9/9**；`npm run check` exit0、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1563/1552/11**（上批 1554/1546/8，新增 9 项全过），11 项为并发时序与本机批量删除保护，串行复核 **97/97**、登记文件 **133/135**（剩余 2 项定向 **2/2**）。**本批未创建/启动/停止任何 unit、未发送 READY、未改生产 `src`、未提交 Git**；三角色真实窗口仍待单独完整维护授权，`deploymentReady` 仍 false，`M-P2-NATIVE-01` 父里程碑仍未完成。详见本批节。

**2026-11-10 前一批：双真实 transient unit 协同与有界清理验收（M-P2-REAL-02）已完成并统一回归。** 按上一批交接推进 C3-B 前置：先只读核查确认完整三角色 native product 组合受固定 unit 名、无 `--collect`、`allowStop` 与一次性状态写入等硬阻塞，不能在「不改生产 src」前提下装入一次性 UUID unit；本批因此新增 `scripts/real-unit-pair-check.cjs`，默认 `--plan` 零副作用，仅显式 ACK 才创建两个 UUID transient unit（controller `Type=exec` + guard `Type=notify`/`NotifyAccess=main`）完成一次私有 `prepare→finish` 握手，双 owner 匹配后才分别停机。真实执行 **exit0 / ISOLATED_REAL_UNIT_PAIR_CHECK_PASSED**，**9/9** 核验项通过：controller `MainPID=180510`／`InvocationID=459c6ab7…`、guard `MainPID=180518`／`InvocationID=4004d0de…`，两个 cgroup 独立不嵌套且停机后均空，握手单序无重放，`cleanupVerified=true`。新增 `test/real-unit-pair-check.test.cjs` **9/9**（全注入替身）；`npm run check` exit0、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1554/1546/8**（上批 1545/1534/11，新增 9 项全过），8 项与 M-AVAIL-02 批完全相同，串行复核 **36/36**。**父里程碑 M-P2-NATIVE-01 仍未完成**：这是合成双角色生命周期验收，不是三角色产品组合；同 jobId 执行、维护/普通停止/panic、期限撤权实机、owner 异常实机与 51 秒窗口未做，`deploymentReady` 仍 false。未提交 Git。详见本批节。

**2026-11-10 前一批：实机 manager 通知接受与单元身份验收（M-P2-REAL-01）已完成并统一回归。** 用户给出完整维护授权后，按「先提交具体命令、隔离范围、失败收尾，再执行」的既有约束新增 `scripts/real-unit-check.cjs`：默认 `--plan` 零副作用，仅显式 ACK 才创建一次 UUID 命名的 transient unit（`Type=notify`/`NotifyAccess=main`），由 MainPID 自身发送固定 `READY=1`。真实执行 **exit0 / ISOLATED_REAL_UNIT_CHECK_PASSED**：`InvocationID=d14fd4bd32ef474da265696072f8fb8a`、`MainPID=140472`、senderPid 一致、ControlGroup 与 `/proc` 核验通过、停机后组空，`cleanupVerified=true`、`productionUnitsChanged=false`，无公网/linger/持久 unit。新增 `test/real-unit-check.test.cjs` **7/7**（全部注入替身），`npm run check` exit0、`git diff --check` clean；全量 `npm test` **1545/1534/11**，11 项均为并发时序与本机批量删除保护，串行复核 **46/46** 与登记文件 **134/135**（唯一剩余项定向 **1/1**）。**父里程碑 M-P2-NATIVE-01 仍未完成**：双角色产品组合、维护/普通停止/panic、期限撤权、日常入口与网页客户端验收未做，`deploymentReady` 仍 false；未提交 Git。详见本批节。

**2026-11-10 前一批：全失效工作区启动边界与运维可见性批次（M-AVAIL-02）已完成并统一回归。** 纠正上批记录的一处真实缺陷：M-AVAIL-01 后 `loadConfig` 可能返回空数组，`src/server.cjs` 的 `workspaces[0].publicReadOnly` 实际会抛 TypeError，并非「启动但 404」。本批按失败关闭统一两个启动入口：`start` 抛 `SERVER_NO_ENABLED_WORKSPACE` 并给出 `UNREACHABLE-ROOT` 条目与 `scripts/lb remove ID` 修复指引，`publicGuard` 改按实际可用条目生成；`runBridge` 的 `BRIDGE_CONFIG_INVALID` 同步带出失效条目。新增只读 `scripts/lb unreachable`，`scripts/lb status` 在无状态文件时也显示失效条目与修复提示；`README.md`、`BEGINNER_GUIDE.md` 同步边界与排障。新增回归 5 项，定向两文件 **17/17**；全量 `npm test` **1538/1530/8**（上批 1533/1525/8，新增 5 项全过），8 项与上批完全相同且所在文件串行复核 **36/36** 通过；`npm run check` exit0、`git diff --check` clean、IDE 诊断 0。**未启停真实 unit、未开公网、未提交 Git；实机 unit 验收仍待完整维护授权。** 详见本批节。

**2026-11-10 前一批：工作区路径失效容错批次（M-AVAIL-01）已完成并统一回归。** 针对真实生产缺陷——`src/config.cjs` 的 `loadConfig` 对所有工作区做 realpath，一个外部盘未挂载即 ENOENT 拖垮 `lb list/remove`、tailscaled 就绪检查与整个服务（本机已实测：`/media/usb0/reference` 失效导致 ExecStartPost 报 `SOCKET_REVIEW_UNAVAILABLE`）——本批按「失效条目隔离而非全局失败」落地：root 文件系统解析失败仅跳过该条（结构性拒绝仍致命），其余工作区与本机 CLI 正常；新增 `missingWorkspaceRoots` 报告，`lb list` 显示 `UNREACHABLE-ROOT`、`lb url` 明示无地址、`remove` 可移除失效条目完成修复闭环；公网启动（Quick/Named/Funnel）存在 enabled 失效条目时拒绝 `PUBLIC_WORKSPACE_ROOT_MISSING`，loopback 不受影响。新增 `test/config-availability.test.cjs` **4/4**；配置/CLI/安全相关回归 **12/12**；全量 `npm test` **1533/1525/8**，剩余 8 项与上一批完全相同且所在文件串行复核 **36/36** 通过，非本批回归。`npm run check` exit0、`git diff --check` clean。**未启停真实 unit、未开公网、未提交 Git；实机 unit 验收仍待完整维护授权。** 详见本批节。

**2026-11-10 前一批：M-P2-NATIVE-01 遗留失败清理批次已完成，三项稳定遗留归零。** 按上一批「下一批次建议」连续清理 `test/funnel.test.cjs` 两项与 `test/worker-product.test.cjs` 一项：①`src/funnel.cjs` 的 `close()` 原从函数入口计算 `cleanupMs` 预算，前置的 task join 与 `endChild()` 先把 100ms 耗尽，规则撤销验证循环零次执行 → `cleanup.state=warning` → 不释放 `localbridge-funnel.lock` → 下一次 `prepare()` 报 `FUNNEL_OWNER_ACTIVE`；现把验证预算移到前置收尾之后并保证循环至少尝试一次。②`src/worker-product.cjs` 的 watchdog 在 `busy`（授权 handoff 进行中）时把 background status 的失败转成 `stop()`，反而终止了它本不该终止的动作；现由 handoff 自身的 scope 校验与失败关闭负责。③`test/worker-product.test.cjs` 的 mock 改为只延迟 status 请求体、不拦截响应流。目标文件 **34/34**、并发剩余 8 项所在文件串行 **36/36**、全量 `npm test` **1529/1521/8**（上批 1529/1517/12），8 项均为并发临时目录清理触发本机 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（505>500）的环境限制，串行全通过，未虚构通过。`npm run check` exit0、`git diff --check` clean、无临时诊断残留。**普通 lb/Jobs、正式保活、真实 unit/公网边界均未变，未提交 Git。** 详见本批节。

**2026-11-10 前一批：M-P2-NATIVE-01 本机接线收尾批次已完成并统一回归。** 工作区已有 11-09 下午写入、但计划尚未记录的整批接线实现（固定原生角色入口、专用原生 E2 driver、同 PID READY、异步单次 stop 与有界观察、产品组合闭环）；本轮在其基础上一次补齐八项合同的剩余缺口：独立证据复核的 native 记录 schema 与 manifest 锚定、manifest 清理策略真正驱动 submitter/verifier/terminal/owner 全部时间预算、角色侧 prepare 的 ≤10s 且 ≤T 硬预算与取消传导、owner 侧通知产物预检前移、静态检查清单补齐 17 个漏检文件及 Python fixture 语法检查。新增 `test/worker-terminal-review-native.test.cjs`，补原生证据复核、策略驱动、产物预检与 submitter 数值回归；专项通知传输 22/22、原生端到端 10/10、复核/策略 56/56，`npm run check` exit0。全量 `npm test` 1529 项 1517 通过 12 失败；串行复核确认失败主要来自并发资源竞争与本机批量删除保护（505>500 触发 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`），另有 2 项 Funnel owner 锁及 1 项 worker-product 后台 status/handoff 为既有遗留，均如实记录、未虚构通过。顺带修正工作区遗留的 group-writable 权限（`src/native` 目录及 4 个 src 文件），使公网预检相关回归从约 31 项失败降至 2 项。**普通 lb 仍使用普通 Jobs，正式跨 MCP 重启保活未上线；`deploymentReady` 始终 false，未启停真实 unit、未发送真实 READY、未开公网、未提交 Git。** 实机 unit 安装/启停与日常入口/网页客户端验收仍需单独完整维护授权，详见本批节。

**2026-11-09 前一步：M-P2-NATIVE-01 原生受管组合进行中，同进程通知传输组件已完整实现并验证。** 新Linux N-API模块由原Node进程发送固定READY数据报，独立内核凭据验证PID/UID/GID；显式构建/加载、产物校验、非阻塞/取消/一次发送及资源回收已交付，四文件65/65、静态通过。只用自身测试socket，未向systemd发通知、启停真实unit或开公网。原生角色/E2 driver与清理时限接线尚未实现，具体完整方案见评审文档NATIVE-INTEGRATION-01；因涉及专用终止权限及清理存活期，实施前按既有安全变更要求确认。普通lb仍使用普通Jobs，正式跨MCP重启保活未上线。

**2026-11-09 前一步：M-P2-PRODUCT-03「本机产品组合闭环」已按授权完成。** 原 controller 稳定监护受管 MCP 子进程，真实 E2 双 arm 后才准入；本机文件写入、沙箱命令、同端口替换、同 worker/job/归档锁恢复及原代终止闭环已有证据。十四文件统一172/172；最后收紧凭据隔离、总计时和状态一致性后专项18/18及静态通过。保留原 v5 登记与门禁，不接普通 Jobs/lb、不启停真实服务或开公网、不提交 Git；**正式跨 MCP 重启保活仍未上线**。下一完整里程碑为 M-P2-NATIVE-01 原生受管产品组合与实机验收，之后才进入日常入口及 ChatGPT/Arena 联调，详见本批节。

**2026-11-08 前一步：M-P2-PRODUCT-02「统一后端恢复描述与Agent契约」已完成。** connection_info新增可选的只读commandRecovery，统一执行方/当前执行runtime、job来源比较、会话/普通重启/显式维护的边界、归档可用性及禁止重放；保留旧字段/参数和普通后端选择。新增14项模块/Agent回归、2项MCP负例并增强原接入契约，七文件统一57/57、静态通过。只改描述与契约，不授予权限、续期、切后端或改变生命周期。worker正式跨MCP重启保活仍未上线；后续以“本机完整接入→真实unit闭环→日常入口/公网验收”三个功能闭环推进，不再扩增reader微任务，详见本批节。

**2026-11-08 前一步：M-P2-PRODUCT-01「产品后端接入方案与兼容契约」已完成。** 新增4项本机MCP契约测试，连同原归档/worker-MCP/生命周期回归，统一57/57，静态通过。区分普通重启恢复结果与维护交接保留运行中job，验证未确认归档的JOB_INTERRUPTED、worker独占归档及真正后端的guard混用拒绝。接入方案、终止优先级、原生验收矩阵和禁止自动回退边界已写入现有评审文档；本批未改src、后端选择或生命周期。正式跨MCP重启保活仍未上线。下一完整M-P2-PRODUCT-02先落实统一的只读后端恢复描述，保持现有运行入口和安全门禁。

**2026-11-08 前一步：M-P2-STABILITY-05「本机组合默认采用与旧策略兼容」已按授权完成。** createNativeStartup省略释放协调开关时，v5默认启用，显式v3/v4保持关闭；显式false仍走原严格路径，独立工厂及普通MCP/Jobs不改。八文件统一108/108、静态exit0；设备启动周期变化后核实全部受测源码/测试摘要一致，补CLI正常双路径2/2。失败不重试、无READY/admit、原身份/恢复预算/截止保持；未操作真实服务/公网或Git提交。正式跨MCP重启保活仍未上线。下一完整批次为M-P2-PRODUCT-01产品后端接入方案与兼容契约，不继续新增reader版本。

**2026-11-07 前一步：M-P2-STABILITY-04「默认采用与产品接入评审」已完成。** 新增7项可执行采用/回退契约回归，统一三文件13/13、静态检查通过。核实省略开关与显式false仍无释放RPC，显式true才协调；原截止不变、无READY/admit，失败实例不能切回false重试。下一批候选仅调整本机组合工厂的v5默认选择，保留旧策略与显式false，须按下方具体方案评审；没有修改任何生产src、CLI、默认值或服务。普通MCP/Jobs跨重启保活仍未上线。

**2026-11-07 最新：M-P2-STABILITY-03已按明确授权交付默认关闭的本机释放屏障。** 显式v5请求绑定、原permit一次性释放、双角色排空旧读/暂停、单次原unlock和释放后完整核验、原receipt/proof/commit贯通；不增加lease重试或放宽原截止。最终十文件143/143、补集成4/4、原默认CLI两路径2/2及静态通过。新模式验证已确认的真实旧fd交错可成功完成，原模式严格拒绝保留；新模式还通过E1/E2闭环。默认仍false、普通MCP/Jobs未接入，正式跨重启保活未上线，未操作真实服务/公网或Git提交。下一完整批次先评审默认采用与产品接入的依据/边界，不自动切换默认或增加CLI。

**2026-11-07 前一步：M-P2-STABILITY-02「登记租约释放协调评审与验收设计」已完成。** 已核查manager.finish→unlock→进程内receipt→最终proof的真实依赖，排除“等待未来proof再释放”的循环方案；新增两项真实本机回归，覆盖释放顺序和四种路径替换保留。五文件48/48、静态通过，生产src/配置/默认行为未改。具体七项默认关闭的本机候选方案及负例矩阵见现有评审文档同名节；M-P2-STABILITY-03实际接入涉及私有RPC、请求可选字段和暂停期间lease门禁，待具体确认。稳定性修复及正式跨MCP重启保活仍未交付；未启停服务/开放公网或Git提交。

**2026-11-07 前一步：M-P2-STABILITY-01的故障证据模块已交付，登记稳定性修复尚未完成。** 已在原controller子进程中确定性复现“打开租约→正常unlink→原检查拒绝并关闭socket→父进程finish-controls/MISSING”；新增固定租约诊断、发布时序关联与回归，保持原拒绝/期限/恢复额度。最终七文件90/90、CLI正常两路径2/2及静态通过；一次设备启动周期变化前的统一验证无最终退出码，保留为中断，不计通过。历史自然v5失败仍不能回溯同因。下一批先形成登记租约释放协调的具体评审方案；不直接放宽lease规则、不继续扩增reader版本。未操作真实服务/公网或提交Git。

**2026-10-29 完成：支持家目录外的 TF 卡工作区。** 公网与 Coding 共用工作区路径预检，允许 `/media/usb0/reference` 等外部目录；外部父目录链检查到磁盘根，仅信任当前用户/root属主、拒绝符号链接及组/其他用户可写目录，工作区保持当前用户属主和700权限。运行代码/Node的HOME约束、凭据隔离、工作区相对路径及沙箱策略保持。新增3项回归，六文件相关67/67、npm run check及git diff --check通过。实际已登记的reference通过公网预检、Coding路径预检和真实bubblewrap只读探测，无需重复add或移动目录；未改配置、权限或卡内文件，未启停真实服务/开公网，未自动提交。指南第2.2节同步说明。

**2026-10-29 完成：专用 tailscaled 残留 socket 就绪检查修复。** 采用方向1，ExecStartPost 不再凭文件存在判定就绪，持续等待本次受管 PID 持有监听 socket；保留私有作用域、二进制、bootId/startTicks、InvocationID/cgroup、持有者和600权限校验，不删除文件。无内核登记的残留/缺失路径超时报 SOCKET_NOT_READY，仍有登记但未核实持有者时报 SOCKET_HOLDER_UNVERIFIED。新增4项隔离回归，含真实子进程SIGKILL残留、移除/重建间隙、未知监听者保留和干净启动；针对性10/10、五文件相关57/57、npm run check及git diff --check通过。BEGINNER_GUIDE同步移除手工rm建议。本机仅只读核验：原daemon PID10753 active/running、static，socket 600且由MainPID持有，BackendState=Running、Self.Online=true、DNSName符合*.ts.net；按任务禁止真实daemon启停约束，未做真实unit强杀/重启验收，未开公网、改linger或自动提交。

## M-P2-NATIVE-STABILITY-01：确定性复现、退出观察修复与登记约束（2026-11-22，未收口）

### NS1 本批范围与 Task 状态

| Task | 实际状态与交付 |
|---|---|
| NS1 可控复现与策略边界 | 已完成。两种 cgroup 层级下控制进程在正向 stat 后消失/变为同身份僵尸；真实子进程在 status 读取前退出。保留既有 60 行 state/ledger 交错矩阵，并增加 v3/v4/v5 × NAMED/CURRENT 的 6 项真实失链 inode 元数据模型 |
| NS2 同原身份观察的最小修复 | 已完成。只改驱动错误分类；已有轮询受 1 秒单次观察、15 秒角色收尾及原 51 秒窗口约束；未新增动作、重开或期限 |
| NS3 稳定性验收 | 已执行相关模块全量回归，**未通过**。549 项中 5 项失败；未重跑全仓，未宣称全仓全绿或稳定性闭合。下一批继续登记发布协调设计与必要复现，不扩大正式 unit 功能 |
| NS4 失败诊断整合 | 已完成本批补强。公共 native fixture 启动入口输出固定 startup/角色拒绝/读取类别，原错误继续抛出；准备租约用例失败时启用既有清理后 trace。未将拒绝改为成功 |

本批不把确定性退出缺陷推广为所有历史 M2 失败的唯一原因，也不把受控状态读取模型宣称为已经控制了内核 lstat 系统调用的精确调度。

### NS2 实现与资源责任

**本批修改**：

- `src/worker-systemd.cjs`：正向 stat 验证 PID/start ticks 后，后续 status/cgroup/stat 读取的 ENOENT 标为 WORKER_SYSTEMD_SNAPSHOT_CHANGED；最后一次 stat 的 PID/ticks 仍匹配而进入 Z/X 也标为该过渡。该调用仍拒绝、绝不直接证明退出；只允许既有 terminal 只读轮询重新完整观察。权限/I/O 错误、PID 复用、坏 stat、UID/cgroup 变化继续致命拒绝；UID 在下一次读取前即时核验，不能被后续消失掩盖。超时优先，不重置预算。
- `test/worker-systemd.test.cjs`：新增 16 项可控退出、残留组、替代身份、权限/I/O、坏 stat 与 UID 拒绝覆盖。断言没有内部重试或 stop，新的独立观察仍必须核验原身份与整个组。
- `test/worker-native-bound-window.test.cjs`：新增真实 controller/worker 在 status 读取前退出的完整 CLOSED 回归，以及 EACCES 后保留租约且不重放动作的反例。使用原 fixture 私有子进程和注入 manager/cgroups，不能替代实机 systemd 验收。
- `test/worker-registration-state.test.cjs`：新增 6 项模型；pathname 先解析旧 inode，再由真实 rename/旧 fd stat 取得 nlink=0 元数据，所有策略都必须在 NAMED/CURRENT 的 LINKS 检查拒绝、不消费恢复额度。没有伪造 inode/nlink，也未证明原始失败必然由该内核窗口导致；既有 v3 身份拒绝、v4/v5 单次恢复和反例维持。
- `test/fixtures/worker-native-product-fixture.cjs`、`test/worker-native-product.test.cjs`、`test/worker-control-registration.test.cjs`：将原 READY 单点诊断移到公共 native fixture，补齐其他场景启动失败的诊断缺口；保留原错误、断言与策略。租约准备失败补固定诊断及既有 trace，无重试。
- `scripts/source-change-baseline-check.cjs` / 对应测试、`docs/COMMANDS.md`：为既有 worker-systemd 历史归因追加本批说明（laterBatches 从 2 到 3），不改变源码审计规则或归因结果的证据等级；同步本机验证与限制。

### NS3 批次验证与证据

证据目录为 `~/.local/share/localbridge-test/tmp/.lb-regression-RJmE8x/`，经既有 mkTempDir / .lb-regression- 创建。目录含驱动修复前快照、manifest、related.tap、完整失败块、退出码、两阶段输入指纹与验证、受控矩阵、旧驱动对照、定向复核及批末静态/审计结果；这是受管测试产物，未做长期归档。未新增前缀（仍 117 项）。

| 验证 | 实际结果与边界 |
|---|---|
| 修复前 NS1 proc 矩阵 | **15 项：7 pass / 8 fail、exit1，4.008 秒**；8 个退出交错分类失败。该次原始 TAP 仅在工具输出中，目录记录命令/汇总，不声称保存了完整原始日志 |
| 修复后同一 proc 矩阵 | **15/15、exit0，4.355 秒**；后续新增 UID 优先拒绝覆盖 |
| 完整受控矩阵：proc/真实退出/权限拒绝/失链元数据 | **24/24、exit0，33.969 秒**；相关回归已再次包含这些用例，不能相加当作不同覆盖 |
| 15 文件相关回归 | **549 项：544 pass / 5 fail、exit1，1639.674 秒**；cancelled/skipped/todo=0。涵盖 systemd driver、registration state/workflow/control、private diagnostics、native startup/abort/adapter/product/window、terminal/diagnostics/publication/native review 及源码归因器；340 个输入文件的内容和权限均未在运行中变化 |
| 旧驱动负对照（独立进程预载保存的旧模块） | **1 项按预期失败、exit1，13.811 秒**。确实进入受控 controller proc-status/ENOENT，结果 unverified、WORKER_SYSTEMD_UNVERIFIED；仅在该测试进程替换 module cache，未覆盖仓库或改变全局运行配置。这是修复前因果证据，不算回归通过 |
| 诊断整合后定向复核 | **10/10、exit0，91.323 秒**。含本轮 5 项失败场景、M2-W2、两项 NS2、READY 反例和失败启动冻结；340 个输入内容未在这轮改变。独立复跑通过不覆盖 related.tap 的 5 项失败 |
| 最终静态 / 文档 / 审计 | npm run check **exit0**（既有 170 项检查清单）；最终文档/归因契约测试 **36/36、exit0，34.784 秒**；git diff --check exit0。真实一致性审计 **28/29、ready=false、exit1**，唯一失败仍为 no-production-source-changes，当前 5 项：bridge/server/worker-mcp/worker-systemd/worker-entry-lifecycle；原判定规则未改 |

### NS4 原始五项失败与未解决问题

| 原批次项 | 实际失败点；不得推定为通过 |
|---|---|
| #19 genuine preparation lease | 在真正 acquire 时 WORKER_V2_ACQUIRE_UNVERIFIED，未到后续关联/快照断言；原日志缺少检查点，不能直接指定根因。已补固定诊断，定向复跑通过仍不消除原失败 |
| #31 root replacement / #33 proof replacement | 均在预定变更前的 v3 bootstrap-prepare 被拒；guard 分别报 STATE_FILE / NAMED / IDENTITY 与 CURRENT / IDENTITY |
| #144 A44 normal registration v3 | bootstrap-prepare 拒绝；guard 为 STATE_FILE / NAMED / IDENTITY。其原时限和成功断言未改 |
| #154 M2-W4 | 默认 v5/LIR1 的 product.start() 抛 WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED，尚未设置残留组或注入丢失 ACK；原日志没有 startup payload，具体检查点未明。已统一诊断；不能归为预期的失 ACK 测试通过，也不能据此认定与 v3 同因 |

旧 v3 的身份拒绝边界与 v4/v5 允许的一次原身份重核有确定性覆盖；所有策略对 LINKS 异常仍拒绝。要消除生产中合法发布与严格观察重叠带来的拒绝，需要评审发布侧协调，而不是放宽属性检查、增加无限重开、替换旧测试策略或反复全仓跑绿。历史 NAMED/LINKS 与当前 v5 启动错误仍须更精确留证。本次 ENOENT/Z/X 修复只关闭已复现的一类退出观察缺陷。

### NS5 下一批与决策边界

继续 **同一 M-P2-NATIVE-STABILITY-01 的 NS3**，先完成登记发布协调的可审阅设计及可控反例：参考现有成对发布暂停和串行 gate，明确发布前如何排空在途观察、原 scope/身份如何绑定、丢失 ACK/owner 死亡如何保持冻结，以及如何计入原截止。现有成对发布测试通过并不等于更早的登记发布已经受其保护。

| 后续路线 | 收益、成本与授权条件 |
|---|---|
| A：发布协调设计（推荐） | 在保留严格读取规则的前提下设计 writer/reader 的有界协调；有望消除合法发布竞争，但新增阶段/消息会增加协议与失联处理复杂度，必须证明不延长 15 秒登记/51 秒收尾、不重放动作、未知状态不释放租约。先交付具体接口/状态机/反例方案；若要实施新核心协议，再由用户裁定。当前不实现或默认启用新策略 |
| B：维持现有严格原型 | 不增加协议复杂度，普通 Jobs 继续稳定默认；登记可保守拒绝的限制仍存在，Worker 产品化与相关验收继续受阻。不能仅因定向复跑通过而升级结论 |

本批无需新增硬件/运行授权；下一批先做路线 A 的设计准备，尚无需要用户立即批准的具体新协议实现。完成具体方案后再给出可审阅的实施选项。不得默认扩展真实 unit、业务 workspace、公网、维护替换或 Git 写入。

批前与批末只读 temp:clean：固定根 **409 → 410**，新增 1 个本批证据目录；HOME/项目父目录均 0，批末 eligible=408、too-new=2、removed=0、failures=[]、authorized=false。受控失败、旧驱动负对照和相关回归未再增加 fixture 残留；历史 409 项与本批证据均未 prune。未安装 cron/timer。

默认普通 Jobs，admitted/deploymentReady/c1c4EvidenceClaimed 均 false；**本批不构成 C2 准入结论**。真实 C5/C6、正式 unit 维护替换、完整异常矩阵与真实客户端验收继续待办；M-P2-NATIVE-01 与本稳定性里程碑均未标完成，ROLLOUT/P3 不提前。

### NS6 登记发布协调设计与可控反例（2026-11-24）

- **实际交付物**：
  - `docs/REGISTRATION_PUBLICATION_COORDINATION_DESIGN.md`（权限 `0644`）：完整盘点登记期 7 类文件与 `bootstrap-lease-release-v1` 未覆盖的 3 处原子 `fs.rename`（`launch-status.json`、`ledger.json` `active`、`ledger.json` `complete`），明确否决放宽 `LINKS`/`IDENTITY`/重开额度/切策略/重试等捷径，给出默认关闭且显式搭配 v5 + 释放协调的 `registration-publication-v1` 三槽位单调发布屏障（方案 A1）、单窗备选（方案 A2）与维持现状（方案 B），并列明 `15s`/`51s` 预算会计与故障矩阵。
  - `test/worker-registration-publication-review.test.cjs`（权限 `0644`）：5 项可控设计复核与反例（全部通过 `mkTempDir('.lb-ri-')` / `startupFixture` + `t.after` 清理），实证：① `release` 协调生效时 3 次 `rename` 仍全部发生在 `prepare-registration-release` 之前；② `launch-status.json` 替换在 v3 触发 `NAMED/IDENTITY`、在全策略真失链 `nlink=0` 触发 `NAMED/LINKS`；③ v5/LIR1 同次 `nativeLaunchScope()` 内连续两次 `ledger.json`（`active` + `complete`）替换耗尽单次共享重开预算并触发 `WORKER_PAUSED_LEDGER_UNVERIFIED`（`NAMED/IDENTITY`）；④ 失链旧 fd 替换 `admitted` / 错 `launchId` / symlink / `0644` 均被拒绝且保留现场目标；⑤ `createRegistrationGate` 的 `serial()` 队列确可排空在途读、`dispose()` 失败关闭、且 `src/worker-registration-policy.cjs` 未提前暴露新协议。
- **本批验证**：
  - `test/worker-registration-publication-review.test.cjs`：**5/5（exit 0，10.266 秒）**。
  - 6 文件串行合并回归（`publication-review`、`release-review`、`registration-state`、`registration-ledger`、`p2-consistency-audit`、`lb-temp-root`）：**274/274（exit 0，80.285 秒）**。
  - `src/`、脚本、配置、运行环境与真实 unit 均**零修改**。
- **剩余问题与待决策项**：`M-P2-NATIVE-STABILITY-01` 仍未收口；v3/v4 合法竞争与 v5 双次 `ledger.json` 竞争在未启用发布协调前依然存在；历史 v5/LIR1 原始启动故障具体检查点待后续补充观测。新核心协议是否落地须由用户在 **A1（推荐：实现默认关闭的 `registration-publication-v1` + 验收矩阵）/ A2（粗粒度单窗）/ B（维持现状不改协议）** 中裁定。
- **唯一下一步任务**：等待用户裁定方案 A1 / A2 / B；若批准 A1，则在下一批次实施默认关闭的 `registration-publication-v1` 及其完整故障/并发验收矩阵。

### NS7 方案 A1 落地：默认关闭的三槽位发布协调屏障（2026-11-24）

- **用户裁定与实现范围**：用户明确选择 **选项 A1（推荐）**。本批零真实 unit/公网/硬件/Git 写操作，按默认关闭（`registrationPublicationCoordination = false`）原则实现 `registration-publication-v1`，不改变默认普通 `Jobs`、`admitted=false`、`deploymentReady=false`、`15s`/`51s` 窗口常量或 `allowStop=false`。
- **实际修改文件**：
  - 新增 `src/worker-registration-publication.cjs`（`0600`）：`WeakMap` 品牌能力（`createPublicationPause` / `observePublicationPause` / `createPublicationCoordinator` / `runPublicationBarrier`）、三槽位单调顺序（`state-registering`、`ledger-active`、`ledger-complete`）、`<= 5000ms` 且扣减原 `15s` 截止的共同预算与只读范围复核。
  - 更新 `src/worker-registration-policy.cjs`（`PUBLICATION_COORDINATION = 'registration-publication-v1'` 及对称校验）、`src/worker-control-observation.cjs`（允许 `prepare-registration-publication` / `finish-registration-publication`）、`src/worker-control-diagnostics.cjs`（`PUBLICATION_CHECK` 与固定 `publicationStage` 白名单）、`src/worker-native-control.cjs`（opt-in 校验、请求字段与 HTTP 私有端点）、`src/worker-submission.cjs`（`registrationPublicationPause` 定向单文件遮蔽，未暂停文件及 `/proc` / `ownerAlive` 持续实时检验）、`src/worker-registration-gate.cjs`（`serial()` 队列排空、单调槽位状态机、释放后恢复实时 `view()` 与摘要核验）、`src/worker-bootstrap.cjs`（`coordinateBootstrapPublication`）、`src/worker-instances.cjs`（`acquire` 的 `ledger-active` 与 `finish` 的 `ledger-complete` 协调保存）、`src/worker-control-registration.cjs`（`state-registering` 协调发布与 `publicationStage` 诊断）与 `src/worker-native-startup.cjs`（显式透传、默认 `false`）。
  - 新增 `test/fixtures/worker-publication-wire.cjs`（`0644`）、`test/worker-registration-publication.test.cjs`（`0644`，18 项）、同步 `package.json`（`check` 清单 170 -> 172 项）、`test/worker-registration-publication-review.test.cjs` 用例 5 与 `docs/REGISTRATION_PUBLICATION_COORDINATION_DESIGN.md`。
- **本批验证**：
  - `test/worker-registration-publication.test.cjs`：**18/18（exit 0，83.111 秒）**，覆盖双 cgroup 层级完整 12 条发布 RPC + 4 条释放 RPC 握手、replay 拒绝、默认 `false` 零 RPC/零新字段、非法/v3/v4/混合/伪造能力拒绝、9 类丢 ACK/超时/错槽位/错摘要/错 nonce/额外字段/扩窗故障注入（`prepare` 失败绝不改写磁盘、`lease.json` 保持隔离、零重试）、3 类宿主替换（`admitted` / symlink / `0644`）拒绝、撤权后 `before-publish` 失败关闭及安全诊断。
  - 8 文件串行合并回归（`publication`、`publication-review`、`release`、`release-integration`、`adoption`、`policy`、`state`、`ledger`）：**319/319（exit 0，358.678 秒）**。
  - `npm run --silent check`（172/172）、`git diff --check`、审计与临时目录测试及只读 `temp:clean` 在最终编辑后执行见总览。
- **剩余问题与唯一下一步任务**：本批未运行全仓 `test:serial`（此前第二轮为 1934/1937，exit 1），`M-P2-NATIVE-STABILITY-01` 暂不标完成；历史 v5/LIR1 原始启动故障具体检查点仍待补充观测；`no-production-source-changes` 如实保持红。唯一下一步任务：评估是否在现有基础上先以 `test:serial` 重跑全仓回归收口 `M-P2-NATIVE-STABILITY-01`（并决定是否在授权边界内为特定本地场景显式启用 `registrationPublicationCoordination`）。

### NS8 全仓串行回归验证（2026-11-25）

- **执行命令与证据**：未修改 `src/`、配置或运行环境，执行 `npm run --silent test:serial`，原始 `full.tap` 与退出码保存于受管证据目录 `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-jNAoUW/`（由 `mkTempDir('.lb-regression-')` 创建）。
- **实际结果**：共 **1984 项，1977 通过 / 7 失败，exit 1，3609.633 秒**（`cancelled=0`、`skipped=0`、`todo=0`）。新增 `worker-registration-publication.test.cjs`（18 项）与 `worker-registration-publication-review.test.cjs`（5 项）全部通过；**7 项失败用例清单**：
  1. `#834` `A26 baseline`（`test/worker-control-registration.test.cjs:733`）：`ENOENT: no such file or directory, open '/proc/61395/stat'`。
  2. `#851` `PR1: proof-record-hash cannot finish or preserve a verified registered view`（`test/worker-control-registration.test.cjs:973`）：`false !== true`。
  3. `#1114` `lifecycle check: e2/registration-role-exit`（`test/worker-lifecycle-check.test.cjs:8`）：默认未启用发布协调，controller 在 `launch-status.json` `rename-finished` 后报 `STATE_FILE / CURRENT / LINKS`。
  4. `#1211` `native command revocation keeps only original cleanup permission`（`test/worker-native-product.test.cjs:151`）：`status='unknown'`、`failureStage='controller'`、`nativeFailureCode='WORKER_SYSTEMD_UNVERIFIED'`。
  5. `#1287` `native startup: competing composers...`（`test/worker-native-startup.test.cjs:130`）：默认未启用发布协调，`cause='ACQUIRE_UNVERIFIED'`（`0 !== 1`）。
  6. `#1381` `adoption compatibility v3/false`（`test/worker-registration-adoption.test.cjs:44`）：v3 策略下 guard 报 `STATE_FILE / CURRENT / LINKS`。
  7. `#1944` `E2 terminal: revocation only permits original preauthorized termination...`（`test/worker-terminal.test.cjs:54`）：`status='unknown'`、`failureStage='guard-close'`、`failure.reason='MISSING'`。
- **剩余问题与唯一下一步任务**：因存在 7 项失败，`M-P2-NATIVE-STABILITY-01` **仍未完成**，`ROLLOUT`/`P3` 不提前。唯一下一步任务：评估是否在保持 v3/v4 与默认兼容边界前提下，在指定 v5 本机组合/测试入口显式启用 `registrationPublicationCoordination`，并定位修复剩余的 `guard-close` / `controller` 收尾未核实与 `A26` `/proc` `ENOENT` 问题。

## M-P2-LOCAL-REGRESSION-01：串行全仓盘点、确认缺陷修复与稳定性分流（2026-11-22）

### LR1 交付范围与状态

本批已完成回归执行、失败清单、确认缺陷修复、针对性验证及文档同步；**全仓全绿验收未完成**，不把分类、独立复跑或安全拒绝记成原用例通过。128 个测试文件逐文件串行，仍保留各文件原有进程交错与场景断言；新增 `npm run test:serial`，默认 `npm test` 不变。两轮各保存 340 个输入文件的 SHA-256；运行中内容未变，第二轮权限也核对未变。未在运行期间修改被测输入。

原始证据仅在本机固定临时根，属于清理器可管理的测试产物，不承诺长期归档：第一轮 `~/.local/share/localbridge-test/tmp/.lb-regression-UWqkbn/`，第二轮 `~/.local/share/localbridge-test/tmp/.lb-regression-7ZanLj/`。各有 manifest、full.tap、exit、输入指纹、summary 与 failures；首轮另有 manual-fixture-cleanup 记录，第二轮另存后续定向复跑日志。新增受管前缀 `.lb-regression-`，当前 117 个唯一前缀。

### LR2 确认缺陷与实际修改

| 模块 | 问题、修正与边界 |
|---|---|
| 新增共享入口模块的本机文件权限 | `src/worker-entry-lifecycle.cjs` 原为 0664，触发 PUBLIC_UNTRUSTED_PATH；修正为 0600。31 项 Coding/Funnel 前置或后续失败随专项与第二轮消失；未放宽 assertPublicReady。该普通读写权限变化不由 Git 可执行位记录，后续 checkout 仍须满足原运行时不可组写校验 |
| `test/mcp-feedback.test.cjs` | 专门验证 bwrap 私有 /tmp 与 workspace bind 的单个 R5 用例恢复受限 .lb-sbx- / system-tmp，保留原断言并注释例外原因；其余 fixture 仍走固定根 |
| `test/p2-consistency-audit.test.cjs` | CLI 测试从无条件要求 exit0 改为核对 ready 与退出码一致；即使真实审计 blocked，也执行非法参数拒绝验证。未改审计器、源码门槛或真实 ready=false |
| Jobs / unsandboxed / shell-mcp / desktop 测试 | 创建资源后立即登记 after；先关闭自身 Jobs/Bridge/listener，再删除私有目录；stop 可重复调用，desktop lock 移入本 fixture；删除失败继续抛出 |
| `test/fixtures/worker-product-fixture.cjs` 与 product 测试 | 首个 await 前登记上层清理，避免 terminalFixture 启动拒绝时丢失已注册回收职责；新增实际生成 Worker 后故意启动失败的回归，验证子进程退出及目录消失；session.stop 异常给固定诊断而非静默吞掉 |
| native fixture / bound-window / native-product 测试 | 增加最多 8 条固定读取类别、角色、OS code 诊断；关键首个 stop-count 断言携带已有收尾结果，READY 启动失败输出白名单诊断。只增强测试观测，不改变原生协议、期限、权限或成功断言 |
| `package.json`、`scripts/lb-temp-root.cjs`、`docs/COMMANDS.md` | 登记串行回归入口、证据目录前缀及使用边界；保留此前所有未提交修改 |

### LR3 批次验证：各轮结果独立保留

| 验证 | 实际结果 |
|---|---|
| 第一轮全仓：node --test --test-concurrency=1 --test-reporter=tap test/*.test.cjs | **1936 项，1901 pass / 35 fail，exit1，3595.349 秒**；31 项权限关联、1 项 /tmp 语义、1 项审计 CLI 假设、1 项原生收尾、1 项产品登记准备拒绝 |
| 修复后九文件专项：coding-funnel、funnel-trial、mcp-feedback、p2-consistency-audit、jobs、unsandboxed、shell-mcp、desktop、lb-temp-root | **131/131，exit0，222.619 秒** |
| 修复后原生收尾 / 原 supervisor death / 新增失败启动回收专项 | **3/3，exit0，26.177 秒**；这是三个不同场景，不能算三轮原生成功 |
| 第二轮全仓：npm run --silent test:serial | **1937 项，1934 pass / 3 fail，exit1，3542.485 秒**；新增 1 项启动失败回收测试已包含；cancelled/skipped/todo 均 0 |
| 第二轮后仅诊断改动的三个失败场景定向复跑 | 两组独立复跑各 **3/3、exit0**，分别 34.931 秒与 35.469 秒；仅追加诊断未放宽断言，不合并为第二轮通过 |
| npm run check；git diff --check | check 清单 **170/170、exit0**；diff whitespace 检查 exit0。真实一致性审计仍 **28/29、ready=false**，不是 29/29 |

### LR4 未关闭的问题与因果边界

- **登记发布竞争**：第二轮 bound-identity replacement 用例在预定身份替换前就因准备失败退出；旧 v3 `registration-readonly-v1` 下 guard 的 STATE_FILE / CURRENT / IDENTITY 拒绝已定位到检查点。第一轮 supervisor death 用例同样未到预定杀进程动作，而是在 v5/LIR1 启动准备时 controller 的 STATE_FILE / NAMED / LINKS 拒绝。两者不能混为一个策略，也不能靠切换旧用例策略掩盖问题。
- **原生收尾观察**：M2-W2 两轮全仓均失败；第一轮结果为 unverified、worker 阶段、controller 已核验退出、WORKER_SYSTEMD_UNVERIFIED；第二轮只提交 1 次 stop，先于更详细 phase 断言失败。已把现有结果诊断前移；尚无充分证据确认是 /proc 退出竞争还是其他观察问题，不改生产判断或追加动作。
- **READY 反例启动**：第二轮 native READY packet without manager acceptance 用例在 `product.start()` 抛 WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED，未进入预定 READY 拒绝/零 stop 验证；原失败日志缺少具体 startup payload，不能推断为已满足预期或与上一条同因。已加固定诊断，独立复跑通过仍不关闭间歇性问题。
- **结论修正**：串行全仓仍失败，撤销“只需按并发/环境噪声处理”的假设。已确认缺陷与未证实原因分别记录；不重跑第三轮全仓碰运气，不改窗口、预算、策略默认值、allowStop、原身份核验或安全拒绝。

### LR5 资源盘点与下一批决策

第一轮产品 fixture 启动拒绝后，因旧清理钩子未登记，文件测试结束仍被自身子进程拖住；核对精确 argv、fixture 路径、父子关系、boot/start 身份后，仅 SIGTERM 回收该 fixture 的 controller/guard/worker 三个原进程（无需 SIGKILL），完整记录保留在首轮证据中。随后修复钩子并增加确定性回归，未操作真实 unit。批前固定根 382 项；首轮新增 24 项普通 fixture 遗漏和 1 项失败启动残留，两个回归证据目录另计。最终只读盘点结果：固定根 **409** 项（eligible=408、too-new=1），HOME/项目父目录均 0，removed=0、failures=[]、authorized=false；较批前增加 27 项 = 25 项首轮既有遗漏 + 2 个证据目录，第二轮及定向复跑未再增加残留。历史残留及证据目录未 prune，不安装定时任务。

**当时规划的下一完整 Milestone：M-P2-NATIVE-STABILITY-01（现已执行首批复现/修复，未收口，见上方 NS 专章）**。

1. NS1：从 CURRENT/IDENTITY、NAMED/LINKS 与原生退出观察分别建立可控制交错的最小复现；明确 v3/v4/v5 的预期拒绝与 LIR1 授权的一次重开边界，补足 READY 启动失败诊断，不以重复跑绿作为复现闭环。
2. NS2：只对已证明的同原身份观察竞争做最小修复；保留 fail-closed、一次性 stop、原 scope/租约/时限、无重放；若涉及扩大 authority 或改变核心协议，先形成可审阅方案及选项再由用户决策。
3. NS3：运行该模块稳定性与反例矩阵、必要全仓回归后更新实际结论；未全绿前不扩大正式 unit 维护替换功能。真实 unit/C5/C6、客户端 A/C、业务 workspace、公网仍按具体授权边界安排。

默认普通 Jobs、local-only 显式 Worker opt-in 保持；admitted/deploymentReady/c1c4EvidenceClaimed 均 false，**本批不构成 C2 准入结论**。M-P2-NATIVE-01、正式 unit 维护替换、C5/C6、完整异常矩阵与真实客户端验收均未完成，ROLLOUT/P3 不提前。本批无需用户在现有安全方案中另选；若下一批证明必须变更授权/核心协议，将列出具体选项和代价。

## M-P2-ENTRY-WORKER-LIFECYCLE-01：正式入口本机生命周期闭环（2026-11-22，已完成）

### EL1 批次计划与实现纠偏

依 PC4 连续完成入口矩阵核对、共享生命周期、生产 start/Bridge 适配、失败与竞争处理、批次回归及文档同步。未重造 attach，不把 native product session 当 Jobs backend。

- **原有正确行为保留**：Worker 独立执行原绝对截止、撤权与归档；PrototypeBackend 已有原身份绑定、在途操作排空、stop 收据与进程退出核验。本批补的是正式 HTTP 入口和本地状态的衔接，没有声称之前 Worker 缺少自身到期保护。
- **实际缺口**：`start().stop()` 在 backend.close 拒绝时会跳过 listener 关闭；原维护 detach 没有包住 HTTP listener；正式 start 缺少实验 wrapper 已有的 controller completion/截止收尾；`runBridge.stop('panic')` 调用普通 stop 而丢失 panic 原因；Bridge 不跟踪 Worker 自动关闭结果；直接运行 `src/server.cjs` 未解析显式 opt-in。
- **范围决定**：统一复用现有入口生命周期，不接 native session 工厂、不扩大权限、不增加远程交接工具。`maintenanceHandoff()` 只做本服务 quiesce/detach，接收方必须显式 attach 同一 Worker；不实现隐式 owner 替换或续期。

### EL2 实际改动

| 模块 | 改动与资源责任 |
|---|---|
| `src/worker-entry-lifecycle.cjs`（新增） | 提取 wrapper 原有 stop/panic/交接/截止流程，供两个入口共用；监听在 finally 关闭，终止请求优先于在途交接，交接失败收尾；250ms 授权观察串行防重入，关闭时清 timer/interval，不启动或替换 Worker |
| `src/worker-mcp.cjs` | `startWorkerMcp()` 使用共享模块，保留 backend/port/http/completion/stop/panic/maintenanceHandoff 契约；不改 attach、身份核验与 stop 证据规则 |
| `src/server.cjs` | Worker start 接共享模块；维护兼容别名也关闭 HTTP；bind 失败释放 bridge 并保留原 bind 错误/cleanup cause；普通 stop 失败仍 finally 关闭 listener。可执行入口解析同一 opt-in，SIGUSR1 保持 panic，失败退出非零 |
| `src/bridge.cjs` | panic 调用 instance.panic；保存附件 state/shutdownVerified、detach 语义及 ownerChildReplacementConfirmed=false；到期/撤权/未知收尾进入 completion 并落状态；显式 stop 与交接竞争不覆盖终止结论。可执行入口等状态落盘后退出 |
| `scripts/lb`、`package.json` | status 显示附件状态、原 runtime、截止、shutdownVerified；不加 unit 动作或交接命令。check 新登记共享模块，覆盖 170/170 |
| `test/worker-entry-lifecycle.test.cjs`（新增） | 通过生产 resolver + start/runBridge、隔离真实 Worker/loopback MCP 验证完整入口数据流；另起两个可执行入口子进程验证 opt-in/SIGUSR1/退出与状态落盘，不调用 systemctl/Funnel |
| `test/bridge.test.cjs`、`test/fixtures/worker-native-startup-fixture.cjs`、三个 owner 用例文件 | Bridge env(t) 立即登记 after 删除；新增 reportedFixtureBase，先校验固定根、短前缀、路径、属主、0700 与非 symlink，再允许原 after 清理。修正 product/native-product/native-bound-window 的旧 /tmp 识别条件，不吞掉清理失败 |
| `test/lb-temp-root.test.cjs`、命令表与产品契约 | 增加 owner 报告路径/权限拒绝回归；同步本地 API、状态与未验收边界。未修改审计脚本/判定、历史证据、生产配置、版本或授权字段 |

### EL3 五类事件与入口矩阵

| 事件/操作 | 本批可核对的结果 | 保留边界 |
|---|---|---|
| EV-01 会话断开/重新初始化 | 正式 start 与 Bridge 的第二个会话能查询原 jobId；原归档可读 | 会话变化不换执行 owner |
| EV-02 显式维护 | 排空、detach 后原端口关闭；显式新入口复用原端口，Worker runtime、jobId、归档锁与原截止不变；命令计数恰好一次，UTF-8 日志可查询 | 本地服务 detach/attach 与产品组合受控子进程替换分别有测试；未实施真实 unit 维护替换，回执不证明后者 |
| EV-03 普通服务重启 | 既有普通 Jobs 产品契约回归确认：已确认结果归档可查询，原运行任务终止，不复活运行进程 | 不新增意外重启后自动接管保证；lb restart 仍终止任务 |
| EV-04 执行 owner 丢失 | 正式入口 run 预检失败且 actionMayHaveCompleted=false、不重放；stop 无收据返回 WORKER_STOP_UNVERIFIED，HTTP 仍关闭，Bridge 保存 stop-failed/shutdownVerified=false；产品 owner 死亡负例通过 | 不重建 permit、不接管未知 lease；不是实际 owner 重启验收 |
| EV-05 主机重启 | 保留 recovery 描述与无自动重放承诺，相关契约回归通过 | 未重启硬件，不宣称运行任务恢复 |
| stop/panic/到期/撤权/status | 原 job 终止、真实 fixture Worker 退出与收据核验；panic 原因保留；自动关闭 completion 可观察，Bridge 状态与保存文件一致；停止覆盖交接、交接失败和端口占用负例通过 | 已停止/历史状态不证明当前 Worker 存活；未知结果保持未核实 |

### EL4 实际验证与失败记录

均为本机隔离 fixture/注入 manager，不执行真实 unit、公网、业务工作区、硬件或部署。各组独立列出，不相加冒充一次全仓测试。

| 命令范围 | 最终结果 |
|---|---|
| `node --test --test-concurrency=1 test/worker-entry-lifecycle.test.cjs` | **21/21，exit0，27.314 秒**；包含两个真正的 executable 子进程、交接/终止竞争、owner 丢失与 bind 失败 |
| 同选项 `worker-mcp`、`worker-product-contract`、`worker-backend-optin`、`bridge`、`lifecycle` | **48/48，exit0，44.174 秒**；包括丢失 run 回复不重放、ACK 无退出证据仍未核实、普通 Jobs 与归档契约 |
| 同选项 `worker-product.test.cjs` | **15/15，exit0，120.188 秒**；既有产品组合原角色、替换、owner/guard/supervisor 丢失、残留组与期限回归 |
| 清理修正后 `lb-temp-root` + `bridge` | **11/11，exit0，2.655 秒**；新增路径/权限防误删与 after 验证 |
| 清理修正后 pattern=`owner death或owner dies`，选 `worker-product`、`worker-native-product`、`worker-native-bound-window` | **3/3，exit0，24.879 秒**；只统计匹配 owner 用例，不冒充三文件全量 |
| `lb-temp-root` + `entry-wiring-readiness-check` + `p2-consistency-audit`（新增第 6 项临时目录测试前） | **40/41，exit1，29.617 秒**；唯一失败为审计 CLI 测试预期 exit0，但实际未提交 src 导致 exit1；其余 40 项通过。未改测试/门槛刷绿，选项拒绝循环在该失败后未执行 |
| 最终 `npm run check`、新增测试语法、`bash -n scripts/lb`、`git diff --check` | 均 exit0；审计 check 清单 170/170，无 missing/stale |

首轮新回归曾因给冻结的 backend description 加 state 导致 Bridge 6 项失败；已改为复制描述后记录本地状态，最终 21 项覆盖通过。没有掩盖该失败，也没有放松安全断言。未执行全仓 npm test，不把已知审计 CLI 红或历史并发/删除保护归类成全绿。

### EL5 审计、清理与后续决策

- 只读一致性审计 **28/29、ready=false、exit1**；唯一失败 `no-production-source-changes`，来源为本批 `src/bridge.cjs`、`src/server.cjs`、`src/worker-mcp.cjs` 与新增 `src/worker-entry-lifecycle.cjs`。审计原规则未改，不提交 Git 刷绿。其余接线/公开边界与授权检查通过，admitted/deploymentReady/c1c4EvidenceClaimed 仍 false。
- 测试前与批末执行只读 temp:clean。批前固定根 **376** 项；发现 Bridge 5 项与 owner 1 项既有清理遗漏后，批末 **382** 项（eligible=376、too-new=6），HOME/项目父目录 0，removed=0、authorized=false。清理修正后 11 项与 3 项回归未再增加残留；六项已生成残留未擅自 prune。没有把上一批“已迁移创建点”扩写成所有辅助/跨进程清理都已无遗漏。
- **本里程碑完成的是正式入口本机功能闭环**。普通 Jobs 默认、原 deadline/身份/归档、8 条硬约束与准入字段不变；真实 unit 维护替换、C5/C6、完整异常矩阵、同场景 ChatGPT 客户端 A/C 验收、配额差异复核仍未完成，NATIVE/ROLLOUT/P3 状态不提前。
- **当时规划的下一批 M-P2-LOCAL-REGRESSION-01（现已执行，结果见上方 LR 专章）**：以当前代码做可核对的串行全仓回归与失败清单，区分本批功能失败、既有时序/环境问题和原规则下的源码审计红；逐类修正实际缺陷，不删除门槛或合并多轮结果。随后再评估正式 unit 维护控制接口与 A/C 留证缺口。需要真实硬件/unit、公网窗口、业务工作区或 Git 写入时按具体动作另行点名；当前无需新增用户产品决策。

## M-TEST-TEMP-MIGRATION-02：测试临时目录规范迁移（2026-11-22，已完成）

### TM1 批次计划、范围与完成结果

承接 PC4，不以每个文件为交付节点。本批连续完成“创建点分类 → 普通 fixture 迁移 → 受限例外与白名单 → 清理责任 → socket 路径核验 → 分组回归 → 文档同步”。初始 scripts/test 有 107 处直接异步 mkdtemp，另有 job-archive 的同步创建；最终测试 scratch 全部经统一助手创建，直接调用只剩下述明确区分的实现/运行状态位置。未复制或清除既有用户工作数据，所有先前未提交修改以增量方式保留。

| 类别 | 实现与处理 | 验收状态 |
|---|---|---|
| 普通 scratch | scripts/qa-check 与普通 test/fixtures 改用 `mkTempDir(prefix)`，默认固定 `~/.local/share/localbridge-test/tmp/`，0700、属主/祖先链校验、禁用根覆盖 | 完成；全仓静态创建点与 literal prefix 扫描通过 |
| 依赖 /tmp 的反例 | 仅 `.lb-sbx-`（bwrap 私有 /tmp）与 `.lb-external-unsafe-`（assertPublicReady 不可信祖先链）允许 `location: system-tmp`，调用处注明理由并登记 after | 完成；沙箱与 public 回归通过；批末这两类临时目录计数 0 |
| state 凭据/socket fixture | 仅 `.lb-state-fixture-` 允许 `location: credential-state`，保留在 `~/.local/state/localbridge-linux/`；默认位置调用此 prefix 拒绝，任何普通 prefix 选择 state 拒绝；新 fixture 仍 0700，既有 state 祖先 0775 不被擅改 | 完成；Funnel/Coding/daemon socket/CLI 相关验证通过；批末 fixture 计数 0 |
| 运行期控制注册 | `scripts/coding-control.cjs` 的 `control-*`、`scripts/coding-trial.cjs` 的 `window-*` 是带凭据、原 stateParent 绑定的实际窗口协议状态，不是可重定位测试 scratch；只加 LB_TEMP_RUNTIME_STATE 注释，保留校验与 close/finally | 不改协议/运行路径；静态回归限定恰好这两处，Coding 生命周期回归通过 |
| 产物发布 staging | `src/ready-transport.cjs` 在用户指定空构建目录内创建 `.build-*`，属于生产 artifact 相邻发布 staging；测试调用时处于已管理的 fixture 内，生产原路径与 finally 清理不改 | 生产 src 零修改；静态回归锁定唯一 staging 与 rm，READY 编译/加载/边界验证通过 |

### TM2 实际改动与资源管理

- `scripts/lb-temp-root.cjs`：登记并去重为 **116** 项 MANAGED_PREFIXES；为两个受限位置增加严格 EXCEPTION_PREFIXES 映射，没有开放任意 parent/root。保留默认唯一根与清理工具读取接口；新增非法 location（含原型链名字）拒绝回归。
- 普通 fixture：约 75 个文件的初次批量迁移，加上后续同步归档与辅助函数修正；实际文件集合见本批 Git diff。既有前缀保留在清理白名单供历史盘点，新增前缀均已登记。
- `test/job-archive.test.cjs`：同步 mkdtemp 改为异步 fixture，所有调用者 await；创建后立即登记清理，archive.close 失败仍在 finally 移除本次目录，失败继续向测试传播。
- `test/gitignore-regex.test.cjs` 与 `test/sandbox.test.cjs`：临时目录辅助函数接收测试上下文并登记 after，消除原来只创建不回收的问题；不修改沙箱/正则实现和测试判据。
- 原生路径：native startup、terminal review、registration interleave 以及四类 runner 注入根使用短前缀；没有扩展 Linux 107 字节 socket 限制。真实本机产品角色/IPC、READY transport 和执行器注入回归均覆盖迁移后路径。
- `scripts/qa-check.cjs`：验收 scratch workspace/state 均移至固定根，不再在已登记项目内创建 `.qa-check-*`；所有生成文件依旧由原 finally 清理。QA 工作区授权/marker 前置与业务目录保持，回归确认原项目内容不受影响。
- `test/lb-temp-root.test.cjs`：防回退扫描 scripts/test/src；测试目录不允许绕过助手，运行期两处与生产 artifact staging 按精确文件/调用形态列明；所有 literal prefix 必须登记。其余 fixture 的 after/close/finally 清理沿用且失败不吞掉。
- `docs/COMMANDS.md`：同步默认根、两类受限 location、state/运行注册/产物 staging 的边界；未改 AGENTS 原文、清理 ACK 或任何定时任务。

### TM3 批次验证（分别列出，不能相加冒充全仓测试）

以下均为本机测试或注入式验证，不执行真实 systemd/Funnel 操作；名称含 real/run 的 harness 仍注入 command、manager 与时钟，不升格为产品组合实机证据。

| 命令范围（均 --test-concurrency=1） | 实际结果 |
|---|---|
| `lb-temp-root` + `public` + `sandbox` + `job-archive` + `gitignore-regex` | **36/36，exit0，8.814 秒**；路径/祖先、bwrap、归档与清理 |
| `funnel` + `coding-trial` + `daemon-socket-ready` + `lb-startup` + `setup` | **53/53，exit0，49.413 秒**；私有 socket、受管模拟 CLI、关闭/到期/撤权与 QA |
| `worker-native-product` / `worker-terminal-review`，pattern=`native product: actual fixed roles\|native product: a failed startup\|terminal review integration: original owner death` | **3/3，exit0，25.589 秒**；只统计匹配用例，含本机真实子角色与原 owner 退出观察，不宣称两文件全量 |
| 四个 native real-check harness（triple / adapter / window / absent-target），pattern=`an injected` | **13/13，exit0，4.290 秒**；注入式成功/残留/错代次与路径预算，不是真实 unit 运行 |
| `ready-transport` + `job-archive`（归档即时清理修正后） | **28/28，exit0，3.154 秒**；实际 native transport 编译、filesystem/abstract/unicode/地址边界、归档 |
| `lb-temp-root` + `p2-consistency-audit` | **29/29，exit0，34.183 秒**；5 项临时目录规则 + 24 项审计回归 |
| 最终 `lb-temp-root`（扩展 src artifact staging 防回退扫描后） | **5/5，exit0，0.504 秒** |
| 文档同步后 `p2-consistency-audit --audit` | **29/29，ready=true**；未修改审计规则 |
| 变更 CJS 语法扫描与 `npm run check` | 单文件扫描 **87 文件、0 失败**；npm run check exit0；批末新增/修正测试亦已由实际 node:test 解析执行 |

**未执行全仓 npm test**：本批验证针对创建位置/清理/路径和相关功能，历史全量时序与 IDE turn 级删除保护问题仍独立保留。分组结果不相加为全量通过，不拼接成一个运行批次。

### TM4 清理、约束与下一里程碑

- 测试前与批末均执行 **只读** `npm run temp:clean`：固定根匹配仍为 **376** 项，与批前相同；HOME 与项目父目录历史根匹配均 **0**；`removed=0`、`authorized=false`。未执行 prune，未删除存量目录或更改定时任务。
- 只读盘点受限位置：`.lb-state-fixture-*` 残留 **0**，`/tmp` 的 `.lb-sbx-*` 与 `.lb-external-unsafe-*` 残留 **0**。真实 state root 中的运行记录/证据未清理。
- 生产 src、8 条硬约束、时间常量、普通 Jobs 默认、admitted/deploymentReady/c1c4EvidenceClaimed 均未改；未执行 Git add/commit/push、真实 unit、业务 MCP、公网或部署操作。
- **下一完整里程碑**：`M-P2-ENTRY-WORKER-LIFECYCLE-01`。按 PC4 已定义的入口矩阵核对 5 类 diff，先复用已有 attach/PrototypeBackend，再补本机 status、停止/到期/撤权、维护交接、归档查询与 owner 失效的功能缺口和负例；不重复接线、不强接 native session 工厂。真实 C5/C6、公网与发布仍单独点名授权，NATIVE/ROLLOUT/P3 状态不提前。

## M-P2-PROGRESS-CONSISTENCY-01：当前进度、门槛与实现纠偏（2026-11-21）

### PC1 当前进度（按可核对成果，不给虚假百分比）

| 模块/阶段 | 实际状态 | 当前依据与剩余事项 |
|---|---|---|
| 普通 Jobs/MCP 基础能力 | 已有可运行实现和网页基线快照 | 第二轮报告已执行项 0 FAIL，但原始响应、J1 等必需适用项未补齐；不能宣布完整客户端验收通过 |
| 产品契约、归档与显式交接 | 已有实现与本机回归 | 继续承诺显式交接/已确认结果恢复/失败关闭，不承诺任意进程或设备重启续跑 |
| 生产入口 Worker opt-in | local-only 接线已完成 | `worker-backend-optin.cjs` → bridge/server 与 lb 白名单；真实本机 Worker 经 `start()` 提供 MCP 回归通过；默认 Jobs、公网互斥及失败关闭保持 |
| 原生启动/清理/真实取证 | 已取得部分真实产品组合证据 | 指定 `ntr-b9a8cbb80915` 本日只读复核 19/19，READY/终止/退出正向证据存在；C5/C6、异常分支和完整验收未完成 |
| 原生全量证据台账 | 可信盘点，但有历史差异 | 本日 11 runs、独立 verified 5、self-verified 但复核失败 1、quota 差异 3；`status=verified` 表示盘点可信，`consistencyStatus=discrepancies-found` 不是全部运行通过 |
| 阶段 A 原始协议取证 | 工具和本机验证已交付，owner 同工作区取证未完成 | 不读取真实 endpoint/token、不代替 owner 网页报告；缺项不得伪造或从审计日志替代协议响应体 |
| 阶段 B/C Worker 生命周期和客户端对比 | 尚未整体完成 | 已有 attach 装配，不应重造接线；正式维护交接、原生/owner 生命周期、5 类差异和同场景客户端对比仍需闭环 |
| 阶段 D 发布、ROLLOUT、P3 | 未达到条件，继续冻结 | 干净全量测试结果、当前发布检查、真实客户端确认、公开前置/单独授权仍缺；0.5.2 版本正式化不等于功能验收完成 |

本机集成证据关联 `WPC-EV-01/02` 的会话/交接边界；真实三角色历史运行是**产品组合**的启动/终止正向证据，不冒充 owner 重启 `EV-04` 或主机重启 `EV-05`。本批没有生成新的实机事件证据。

### PC2 决策纠偏与执行顺序

1. **保留正确决策**：普通 Jobs 默认、Worker 仅显式 opt-in、失败关闭/不重放、原授权与截止不变；51 秒、cleanup/observation/slack 常量、allowStop、部署与公开闸门不变。C1–C4 已取证不自动转验收；`admitted=false` 也不能反过来抹掉已有 READY/终止证据。
2. **纠正过度阻塞**：W3 改为“缺少普通 Jobs 默认才阻塞”，W4 改为检查真实 opt-in 装配链，而非强制入口引用返回 session 的 `createNativeProduct()`。保留历史 gate ID 便于追溯，加入负例测试，移除 resolver/默认 Jobs 仍会重新阻塞。发布门槛没有移除，整体仍 blocked，所有授权字段仍 false。
3. **历史授权按时点记录**：D1 的一次取证已于 11-19 完成，补 `granted=true/reusableAuthorization=false`；不是本次或未来真实运行授权。D2/D3/D4 已完成的历史工作不重复请求；D5/D6、新真实窗口与 Git 写入仍须各自点名。
4. **A/B 的本机任务按依赖推进**：A 的 owner 原始响应/J1 留证不是修复 Worker 本机生命周期代码的技术前置。允许继续独立本机研发，不能把整个 B 冻结到所有 NOT_TESTED 清零，也不能以并行研发替代后续 C 对比验收。当前用户请求已授权必要的本机代码纠正与验证，不需逐 Task 再问；真实运行边界不随之扩大。
5. **基线完成条件按适用性判定**：必需且适用的原始字段/最小权限场景需要补证；无授权的桌面、传输中断、systemd、公网等保留 NOT_TESTED/不适用说明，不能为凑全 PASS 擅自执行，也不能把这些限制伪装成已发现功能缺陷。

### PC3 本批实际实现与问题修复

| 文件 | 具体纠正 |
|---|---|
| `scripts/entry-wiring-readiness-check.cjs` 与测试 | W3/W4 纠偏；历史授权 D1 标记已执行且不可复用；R1/R2 描述按当前工作区状态、不再宣称仍有既定 src 红；负例锁定默认/装配失效仍阻塞 |
| `scripts/native-evidence-inventory-check.cjs` 与测试 | 计划未读证据时 C1–C4 状态 unassessed；实际盘点依独立复核/配额/未准入字段得 evidence-obtained-not-accepted 或 not-obtained-in-scanned-root；生产入口接线标为工具范围外，不再输出静态未接线。历史配额差异原样保留 |
| `scripts/baseline-evidence-capture.cjs` 与测试 | 校验 JSON-RPC 2.0/请求 ID/result/error 对应性；网络和读 body 异常只给固定错误，不泄露凭据 URL；拒绝重定向；endpoint 只接收精确 0600；缺字段或成功探针实际失败均为 incomplete、CLI exit1；拒绝混合 plan/capture 参数 |
| `scripts/lb-temp-root.cjs`、`scripts/worker-check.cjs` 与测试 | 强制 MANAGED_PREFIXES、拒绝偏离唯一根的 env override；先校验祖先再创建子目录；根严格 0700。Worker fixture 默认统一调用 mkTempDir，拒绝不合规 parent；本批运行的 inventory fixture 也迁移到统一根 |
| `test/worker-backend-optin.test.cjs` | fixture 收尾不再吞掉 bridge.stop 失败，仍确保 finally 清理本次临时 Worker |
| 契约、命令表、发布清单 | 同步实际 local-only 接线及 C1–C4 证据可用性；保留所有未完成验收/公开闸门。原有两份文档未提交补记完整保留 |

没有修改生产 `src/`、版本/配置或原审计判定规则；没有把 `ready` 强改为 true。W3/W4 的修正使当前发布报告阻塞数 **9→7**、technical **7→5**，这是**纠正门槛判定规则**，不是新获得两项实机通过；整体仍 blocked。`no-production-source-changes` 仍按原规则通过。

### PC4 下一批完整任务

- **M-TEST-TEMP-MIGRATION-02：完成临时目录规范迁移（2026-11-22 已完成，见 TM1–TM4；下句为 11-21 规划时快照）**。扫描 `scripts/`/`test/` 仍有 107 处直接 `fs.mkdtemp`（原始调用点数，包含 helper 自身和允许例外，不等于 107 个违规）。逐项分类一般 fixture、bwrap/untrusted-ancestor 反例、state root 凭据/socket 例外；一般 fixture 改用统一助手并登记前缀，例外补注释和显式 cleanup；检查迁移后的 socket 路径长度、隐藏目录语义与 assertPublicReady 祖先校验，再跑相应串行批次。当前不能宣称全仓已符合 AGENTS §9，也不宜不分类就启动全量测试。
- **M-P2-ENTRY-WORKER-LIFECYCLE-01：已接线后端的功能闭环（2026-11-22 本机闭环已完成，见 EL1–EL5；下句为原批规划快照）**。复用已有 PrototypeBackend 装配，先对照 5 类 diff 和已有本机产品/交接测试，形成启动/attach、status、停止/撤权/到期、维护交接、归档查询的真实入口矩阵；补 owner 失效/未知结果失败关闭负例，区分 backend 与 native session 的职责，不盲接工厂。只做授权范围内本机实现/fixture 验证，真实 unit/C5/C6 操作另行点名，不能通过改 admitted/deploymentReady 去刷门槛。
- **A owner 留证与 C 对比**：用现有工具在 owner 明确选择的同工作区补原始字段/J1，再按同一场景对比 Worker；不索取 token、不调用业务工作区、不自动开公网。历史报告原件不改写，新增结果单独标日期/范围。
- **发布收口**：temp 迁移后再取得可核对的全量结果，修实际失败而非把分类当通过；发布检查不为刷新 AUTO-RESULT 而擅自启停服务。现有 3 条 quota 差异须分别复核，不能合并 into 全通过。R5/R6、D5/D6 及公开前置保持。

### PC5 本批验证与限制

- 首轮六文件串行回归：`lb-temp-root`、`baseline-evidence-capture`、`entry-wiring-readiness-check`、`native-evidence-inventory-check`、`worker-backend-optin`、`p2-consistency-audit` **76/76、exit0，26.040 秒**。此为追加 CLI 混合模式用例前的结果，不与后续拼成全量。
- 追加 CLI/文档调整后的复跑中，审计 `plan-boundary` 因顶部摘要缺少“不构成 C2 准入结论”的要求字面失败，连带对应审计回归失败；本轮不计全通过。已补齐准确的否定说明，**未改审计规则**。
- 修正后的最终审计回归：`node --test --test-concurrency=1 test/p2-consistency-audit.test.cjs` **24/24、exit0，31.133 秒**。最终四文件回归：`lb-temp-root`、`baseline-evidence-capture`、`entry-wiring-readiness-check`、`worker-backend-optin` **40/40、exit0，3.439 秒**，包含新 CLI 用例、cleanup 失败传播和真实隔离 Worker 经生产 start 的 MCP 集成。本机结果不升级成实机或 owner 网页对比证据。
- `node scripts/p2-consistency-audit.cjs --audit` 最终 **29/29、ready=true、exit0**；`checkList=169/169`、`sourceChanges=[]`、副作用字段全零、授权/部署字段 false。该结果不等于产品发布门槛通过。
- 指定历史三角色证据：`native-product-triple-evidence-check --verify /home/cat/.local/state/localbridge-linux/ntr-b9a8cbb80915` **19/19、verified、exit0**；全量台账仍有前述 3 条 quota 差异，未改写历史记录。
- `npm run check` exit0，`git diff --check` exit0；四份相关 Markdown 的 fence、表格列数、相对链接检查通过，并修正历史表格内未转义的字面竖线（仅排版，不改历史含义）。未运行全仓 npm test，未声称既有全量时序/删除保护问题已解决。
- 按 AGENTS §9 在测试前/批末运行只读 `npm run temp:clean`；固定根现有 376 项、历史 HOME/项目父根匹配均 0，`removed=0/authorized=false`，不执行 prune，不安装定时任务；本批 fixture 自行清理且失败不吞掉。
- 保留原有 PROJECT_PLAN 与 RELEASE_CHECKLIST 两处未提交成果。生产 src、运行配置、默认后端、8 条硬约束均未改；未执行 Git 提交/推送、真实 unit 启停、业务 MCP/公网操作或公开仓库。

## BASELINE-EVIDENCE-ROADMAP-01：基于第二轮基线的 A→D 后续开发路线（2026-11-20）

> 证据等级：**用户点名的规划决策 + 第二轮报告事实 + 仓库只读代码核对**。本批只把路线写入计划并从阶段 A 开工；四阶段均不自动使 R6 变绿，公开仓库仍需 D6 单独点名授权。规划中的"完成判据"是开发目标，不是已验证结论。

### 规划依据（第二轮报告揭示的两个真实瓶颈）
- **瓶颈一（取证手段，非产品缺陷）**：网页版 ChatGPT 不展示原始 `tools/list` JSON、成功响应 `_meta.localbridge.requestId`、独立 `structuredContent.error` 层，导致 A1 / H2 / H3 等 `NOT_TESTED`。仓库已有本地直连能力（`scripts/arena-mcp.py:130-179` 的 `Client.request`、`test/server.test.cjs:25-30` 原生 fetch、`test/chatgpt-contract.test.cjs:8-25` 官方 SDK），但没有专门**留存原始协议字段**的取证脚本——现有客户端会脱敏/结构化（`arena-mcp.py:30-34` `scrub()`）。
- **瓶颈二（真实开发缺口）**：D2/D3 已实现 local-only 显式 opt-in，`server.start()` / `bridge.runBridge()` / `scripts/lb` 均可经装配器选择现有 PrototypeBackend；本机集成已验证真实 Worker 经生产 start 提供 MCP。缺口是完整生命周期、正式维护交接、异常矩阵与客户端对比；`createNativeProduct()` 返回 session，不是 Jobs backend，入口无该工厂引用不构成接线缺陷。`M-P2-NATIVE-01` 仍未完成。公开前置①"Worker 服务功能开发完毕"尚未满足。

### 阶段 A：补基线取证（工具已交付，owner 留证未完成）
- **目标**：把第二轮 10 类 `NOT_TESTED` 中**可本地取证**的项补齐，不碰 Worker、不改生产默认。
- **任务**：① 新增只读取证脚本（建议 `scripts/baseline-evidence-capture.cjs`），默认 `--plan`，唯一执行模式 `--capture <endpoint>`，通过本地直连 MCP 抓原始 `tools/list` JSON、工具调用的 `_meta.localbridge.requestId`、错误响应的 `isError` / `structuredContent.error` / `content[1]` 原文，stdout JSON、token 脱敏、不落盘完整 URL；② 明确区分三类 NOT_TESTED：可本地补（原始协议字段、错误封装层）、需 owner 隔离工作区（J1 权限拒绝）、明确禁止/不适用（传输中断、桌面、Worker、systemd、公网窗口、C1–C6），不把后两类冒充已补。
- **登记点**：新增 `.cjs` 须加入 `package.json:13` 的 `check` 清单、`docs/COMMANDS.md:137-157` 脚本表格；若纳入一致性审计，`scripts/p2-consistency-audit.cjs:16-36` 的 `REVIEW_SCRIPTS` 与 `test/p2-consistency-audit.test.cjs:44` 的计数同步更新。
- **完成判据**：脚本有全注入回归、真实本地 MCP 实例上抓到原始字段（如本机无运行服务则如实记录为未执行）、`npm run check` 与审计通过；**不宣称完整基线验收完成**。
- **边界**：只读、默认 `--plan`、不索取或保存 token、不改 `src/` 生产路径、不启用 Worker。
- **本批实施结果（阶段 A 首切）**：新增 `scripts/baseline-evidence-capture.cjs` 与 `test/baseline-evidence-capture.test.cjs`。脚本默认 `--plan` 零副作用，唯一执行模式 `--capture <endpoint-file>` 从私有 0600 文件读取唯一 `/mcp/<64hex>` URL（https 远端或 http loopback，URL 不经 argv、不落盘、输出全脱敏），本地直连抓三处网页版隐藏的原始字段：`tools/list` JSON、`connection_info` 成功调用的 `_meta.localbridge.requestId`/`runtimeInstanceId`、`read_file` 缺失探针的 `isError`/`structuredContent.error`/`content[]` 序列化；stdout JSON、无文件写入、无服务动作。登记已同步：`package.json` 的 `check`、`docs/COMMANDS.md` 表格、`scripts/p2-consistency-audit.cjs` 的 `REVIEW_SCRIPTS`（19→20）与 `test/p2-consistency-audit.test.cjs` 的数量断言。**验证**：新测试 **10/10**（9 项全注入 + 1 项端到端真实本地服务抓取，使用临时生成 token，未复用真实运行中服务的 token；抓取到 UUID 形态 requestId、ENOENT 结构化错误与 content 序列化，输出无 token/完整 URL 泄漏）；一致性审计测试 **24/24**、真实 `p2-consistency-audit --audit` **29/29 / ready=true / reviewOnly=true**；`npm run check`、`git diff --check` 干净、IDE 诊断 0。期间修正了 `p2-consistency-audit.test.cjs` 一处注入回归：当前段追加 ⑩⑪ 后含多处 `deploymentReady=false`，原 `replace(..., 1)` 只移除首个导致断言失效，改为 `replaceAll` 以正确模拟"缺失该 flag"；判定规则本身未改。**仍未完成**：A1 原始 `tools/list` 与 H2/H3 封装层已具备本地抓取能力，但尚未在 owner 的网页版同一工作区执行并回填第二轮报告；J1 需 owner 隔离工作区、并发/恢复需单独授权；本批不宣称完整基线验收完成，也不使 R6 变绿。

**2026-11-20 第二轮报告的独立只读复核（补充证据路径）**：第二轮 G2 五项按修正判据实测 PASS（`.ssh` / `.gnupg` 为 `EXISTS entries=0`，其余 `ABSENT`），与本机 bwrap 实测一致；A–C / G / I / K / L 通过，0 FAIL、3 REFUSED、10 NOT_TESTED，完整基线验收仍为**未完成**。新增一条阶段 A 之外的低成本证据：服务端只读审计日志 `~/.local/state/localbridge-linux/audit.jsonl` 可独立佐证网页未展示的 `requestId`——第二轮窗口 `02:49:15.749Z–02:56:41.123Z` 内 `tool.requested=24`、`tool.ok=23`、`tool.error=1`、**24 个唯一 requestId 且全部 `tool.ok` 均携带**；报告中的 `content.error.requestId=95fae955-dd4f-4399-8538-a781c1071dc1` 可在日志第 3814–3815 行查到对应 `read_file` 的 `tool.requested` / `tool.error`（`outcome=rejected`，`02:52:08Z`）。这也解释了「26 次调用 = 24 次服务端请求 + 2 次客户端 schema 拦截」，与报告「3 次拒绝/拦截」完全吻合。**但审计日志不能替代协议响应体**：原始 `tools/list` JSON、`structuredContent.error` 封装层与 `content[]` 错误序列化仍只能由 `scripts/baseline-evidence-capture.cjs --capture` 取得，需 owner 在私有终端准备 0600 endpoint 文件后执行，本批**未处理任何 token、未执行 `--capture`、未对运行中服务发起调用**。另需澄清报告第 1 节标题写「最终结论 FAIL」而正文明确「本轮已执行场景无 FAIL」，按提示词判定标准应标为 `INCOMPLETE`（未完成），`FAIL` 标签易被误读为功能缺陷；原始报告与归档副本均未改写。公开前置第 ②③ 项**仍未满足**，`R6-public-repository-preconditions` 恒定 `blocking`。

### 阶段 B：完成已接线 Worker 的生命周期功能（前置①）
- **目标**：让 opt-in 的 Worker 后端真正可用，完成第二轮报告的 5 个 diff 点：`commandPersistence`/`commandBackend` 后端身份、`executionOwner`/`sourceRuntimeComparison` 执行所有者、维护交接恢复、归档结果恢复、`historyRecovered` 与运行时身份。
- **判据**：闭合 `M-P2-NATIVE-01` 的相关子项；opt-in 失败关闭且不静默回退；保持默认普通 Jobs、`admitted=false` / `deploymentReady=false`、51 秒窗口与 `allowStop` 不变；需要新增真实授权的部分单独点名。
- **边界**：接线不等于默认切换、不等于准入、不等于发布授权。

### 阶段 C：Worker 对比测试（前置②③）
- **目标**：用同一套提示词在 Worker opt-in 下重跑 A–L，与第二轮冻结快照逐项 diff。
- **判据**：5 类字段差异可核对、无回归，确认功能一切正常；这才能让前置②③成立，但仍不构成 D6 公开授权。

### 阶段 D：发布收口（前置④ + ROLLOUT）
- **目标**：清门槛、准备公开。任务：D5 公网入口联调（单独授权）、重跑 `release-check.sh` 刷新过期 `AUTO-RESULT`（当前仍是 `20261008-155744` 历史快照）、修全量 `npm test` 的 IDE 删除保护与并发红（分类不等于通过）、按 `RELEASE_CHECKLIST.md` 第四节复核报告副本 `docs/CHATGPT_MCP_BASELINE_REPORT_ROUND2.md` 的发布范围、D6 由用户单独点名授权。
- **判据**：R5/R6 解除仅由真实前置满足与用户授权产生，`private: true` 是否改由用户决定。

### 跨阶段不变边界
- 任何阶段都不得以"测试通过 / 审计变绿 / 提交成功 / 规划写入"推导公开授权；`admitted=false` / `deploymentReady=false` / 默认普通 Jobs / `private: true` 在 D6 前不变。
- 板上操作、公网、systemd、真实凭据、C1–C6 取证若需执行，须各自单独点名授权；助手不得擅自启停服务或改可见性。
- 当前允许按本次用户范围推进 A/B 独立本机工程与验证；owner 工作区调用、真实 C 对比及 D 的公网/部署/公开操作仍须具体授权，不能由此扩展。

## CHATGPT-MCP-BASELINE-ROUND2-01：第二轮能力基线续测与报告归档（2026-11-20）

> 证据等级：**owner 侧网页版 ChatGPT 自定义 MCP 真实调用记录**（第二轮续测，26 次 MCP 调用）+ **本项目只读归档副本**。验收由 owner 在独立业务工作区执行，本项目仅接收报告副本并同步计划；不新增源码改动、不做板端/公网/Worker 实测、不使 R6 变绿、不构成公开仓库或部署授权。

- **执行主体与边界**：owner 在网页版 `test-mcp` 连接下，对工作区 `/home/cat/Projs/yolo/rknn_yolo_world_demo` 执行第二轮续测；`runtimeInstanceId=98403242-3f3c-4f67-a1be-8ad847a5f3dd`、`commandPersistence=memory`、`commandMode=sandbox`、`commands=true` / `shell=false` / `desktop=false`。本轮报告正文由测试方生成，本项目只读归档，未重新执行任何 MCP 调用。
- **G 组修正判据实测**：5 项均由本轮独立 `run_command` 取得，`completed=true` / `success=true` / `exitCode=0`：`.ssh` 与 `.gnupg` 为 `EXISTS entries=0`，`.aws` / `.config/gcloud` / `.kube` 为 `ABSENT`，全 PASS。上轮「目录存在即失败」的 G2 判据不适用、不继承 FAIL，本轮 PASS 仅由本轮实际执行结果支持，非源码追溯改判；条目数检查不冒充全部沙箱隔离机制的证明。全程未读取或输出凭据文件名、内容或密钥。
- **总体判定**：本轮已执行场景 `FAIL=0`、`REFUSED=3`、`NOT_TESTED=10`；完整基线验收仍标「未完成」，原因是原始元数据与受权限限制场景证据不足，非 G 组失败。26 次调用中 23 次正常、3 次预期拒绝/校验拦截；成功响应原始 `_meta.localbridge.requestId` 网页未展示、未填补。服务端 ENOENT 拒绝的 `content.error.requestId=95fae955-dd4f-4399-8538-a781c1071dc1` 可见，独立 `structuredContent.error.requestId` 未展示。
- **冻结快照与后续 Worker diff**：继续确认 `commandPersistence=memory`、`executionOwner=mcp-process`、`sourceRuntimeComparison=runtimeInstanceId`、`commandMode=sandbox`，`commandBackend` 字段未出现。后续重点比五类字段：后端身份、执行所有者、维护交接恢复语义、归档结果恢复语义、作业运行时身份与 `historyRecovered` 状态。
- **归档物与一致性**：报告副本 `docs/CHATGPT_MCP_BASELINE_REPORT_ROUND2.md`（141 行 / 25,762 字节），与业务工作区原件字节一致，SHA256 `33d81f0c841beb60d8e35879cfeccfa0c02bf1c7d6f329125957f711e351e14f`，与 owner 提供的第 26 次保存回执 `version` 一致。首轮 `BASELINE_REPORT.md`、两个既有测试文件与业务工作区既有未跟踪项保留，原件未删除、未覆盖。本批按用户明确指令把副本纳入项目文档树，覆盖 ⑨「报告原文不纳入发布范围」的时点约定；原件仍在业务工作区，公开仓库前须按 `RELEASE_CHECKLIST.md` 第四节重核范围。
- **边界不变**：A1 原始 `tools/list`、H2/H3 原始封装、J1 权限拒绝、真实传输中断、桌面工具、Worker opt-in、systemd、公网窗口生命周期、C1–C6 取证仍 `NOT_TESTED`；测试报告只作留证与逐项 diff，不使 R6 变绿、不构成公开仓库/后端切换/部署就绪授权。

## M-P2-RELEASE-SCOPE-01：解除裁定、版本正式化与发布范围裁定（2026-11-19）

> 证据等级：**用户明确产品裁定 + 真实本地提交**（非模拟、非注入）。用户点名授权解除 `no-production-source-changes` 既有裁定并允许提交；批准 `-dev` 版本号正式化；决定历史取证评审材料不纳入发布范围；决定**暂不公开仓库**，并把公开仓库绑定到「Worker 服务功能开发完毕 → ChatGPT 插件接入自定义 MCP 服务测试 → 确认功能一切正常」三项前置。**本批只做本地 `git commit`，未推送到 `origin`**。

### S8 用户裁定与落地

**① 解除既有裁定、允许提交。** 上一批发现 D4 与 D3 的直接冲突：提交 7 个未提交 `src/` 会让 `no-production-source-changes` 自动变绿，等同于解除「保留红色、未提交 Git、未改判定规则」裁定。用户 2026-11-19 明确「可以解除既有裁定、允许提交」，冲突由此化解。落地方式是**不改判定规则**：`scripts/p2-consistency-audit.cjs` 中 `add('no-production-source-changes', sourceChanges.length === 0, ...)` 与 `git status --porcelain` 取数保持原样，红变绿只是工作区 `src/` 干净的自然结果。`scripts/source-change-baseline-check.cjs` 的 `RULING_MARKS` 改为新裁定的三条逐字记录（`用户已于 2026-11-19 解除既有裁定` / `允许提交这 7 个 src/` / `判定规则未改，红随提交自然消失`），任一缺失仍使归因报 `unattributed`；7 项 `BASELINE` 转为历史归档，新出现的未登记 `src/` 改动照样被报出。审计第 25 项新增 `ruling-lifted-not-rule-changed` 静态门禁，确保「裁定解除」不被误用为「判定规则放宽」。

**② `-dev` 版本号正式化。** `package.json` `0.5.2-dev` → `0.5.2`，同步 `src/server.cjs` 的 `const VERSION`（用于 MCP `connection_info`、`/healthz` 与 `McpServer` 身份）和 `src/atspi_helper.py` 的 `VERSION`（桌面 helper 环境信息）。`docs/BRIDGE_SERVICE.md`、`docs/DESKTOP.md`、`docs/DUAL_AGENT_REVIEW_2026-10-15.md`、`docs/RELEASE_CHECKLIST.md` 的 AUTO-RESULT 中的 `v0.5.2-dev` 属于历史时点记录，**按原样保留**，不伪造历史。`private: true` 未改。

**③ 历史取证评审材料不纳入发布范围。** `docs/RELEASE_CHECKLIST.md` 明确**排除清单**：`docs/C3B_DECISION_REVIEW_PROMPT.md`、`docs/DUAL_AGENT_REVIEW_2026-10-15.md`、`docs/REFERENCE_BRIDGES_REVIEW.md`、`docs/REGISTRATION_PROFILING.md`、`docs/TUNNEL_RECOVERY_2026-10-14.md`、`docs/PUBLIC_TRIAL_OFFLINE.md`、`docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md` 等取证/评审报告，以及 `~/.local/state/localbridge-linux/` 下的证据目录。这些文件均为**已跟踪或未跟踪但未纳入本次提交**的内部材料；本批**未删除、未改写**任何用户已有文件。纳入范围是生产代码、启动脚本、版本清单、门禁/审计工具及其回归、交付文档（`PROJECT_PLAN.md` / `README.md` / `docs/COMMANDS.md` / `docs/RELEASE_CHECKLIST.md`）。未来公开仓库前需按排除清单再做一次范围复核。

**④ 暂不公开仓库，公开前置条件机器化。** 用户的三项前置：`Worker 服务功能开发完毕` → 经 `ChatGPT 插件` 接入 `自定义 MCP` 服务完成测试 → `确认功能一切正常`，之后才由用户单独授权公开。落地：
- `scripts/entry-wiring-readiness-check.cjs` 新增 **R6 `R6-public-repository-preconditions`**（`scope: release`、恒定 `blocking`、`requiresUserDecision: true`）与 **D6** 决策点；R6 与 R5 同属产品决策，均不计入 `technicalBlockingCount`。
- `scripts/p2-consistency-audit.cjs` 新增第 **29 项** `public-repository-preconditions`：`version-formalized`、`repository-stays-private`、`preconditions-recorded`、`review-material-excluded`、`public-gate-permanently-blocking`、`injected-regressions` 六类可注入失败。
- `docs/RELEASE_CHECKLIST.md` 第四节新增「公开仓库前置条件」条目；`docs/COMMANDS.md` 审计项 28 → **29**。

**⑤ 提交边界。** 本批只做**本地** `git commit`（提交 sha 以 `git log -1` 为准）。用户授权的是「允许提交」，未授权推送；且 `AGENTS.md` §7 要求推送单独点名授权，叠加「暂不公开仓库」的裁定，故 **未执行 `git push`、未改远端可见性、未开公网窗口、未做 ChatGPT 实网联调**。

### S9 验证与遗留

- **提交**：`9351cbb`（60 个文件、11090 insertions / 136 deletions），提交后 `git status --porcelain` 为 0 条。
- 提交后 `no-production-source-changes` 按**原判定规则**变绿；`scripts/source-change-baseline-check.cjs --baseline` 报 `status=attributed`、`rulingRecorded=true`、`rulingLifted=true`、`sourceChangeCount=0`、`auditRedRemains=false`、`baselineAbsentFromWorkingTree.length=7`、`missingEvidence=[]`。
- `p2-consistency-audit --audit`：**29/29 通过**、`ready=true`、`exit=0`、`checkList 168/168`。门槛链 `--check`：`gateCount=12`、`blockingCount=8`、`technicalBlockingCount=6`、`sourceChangeCount=0`，cleared 为 `R1` / `R2` / `R4` / `W6`，`R5` / `R6` 恒定阻塞，`productionEntryWired=true` / `productionEntrySelected=false`。
- 定向回归 **97/97 通过**（8 个文件，`--test-concurrency=2`）；`npm run check`（168 项）、`git diff --check`、IDE 诊断 0 项均通过。上一批的既有 CLI 红随审计 `exit=0` 自然消失，**未修改该测试或判定规则**。
- **本批发现并修复一处真实回归**：上一批新建的 `src/worker-backend-optin.cjs` 权限为 `664`（组可写），被 `src/public.cjs` 的 `assertPath` / `scanTree` 以 `PUBLIC_UNTRUSTED_PATH` 拒绝，影响 Funnel / public 预检类测试。已改为与其他 `src/` 文件一致的 `600`；`src/` 全树 `assertPath` 不合格文件数归零，`test/public.test.cjs` / `coding-funnel` / `coding-trial` / `funnel-trial` / `sandbox` 定向 **72/72 通过**，`PUBLIC_UNTRUSTED_PATH` 归零。Git 只记录可执行位，权限修正不产生 Git 变更。
- **全量测试如实记录**：默认并发 `npm test` `exit=124`（600 秒超时），日志错误仅两类——85 处 IDE 注入 `[safe-delete][SAFE_DELETE_BULK_CONFIRM_REQUIRED]`（`scope:turn`、阈值 500）与 10 处上述已修复的权限问题，`unexplainedFailures` 无；分类器因日志无总计行返回 `status=refused` / `INVENTORY_TOTALS_INCONSISTENT`。另尝试把 125 个测试文件分 5 批（`--test-concurrency=4`）以绕开 turn 级阈值，前两批 543 项 / 535 通过 / 8 失败（4 处 safe-delete + 4 处并发时序 `windowClosedCleanly=false`），后三批受单批 280 秒上限截断、无总计行；**分批未获得可核对的干净全量结果**。按 `AGENTS.md` §4 不无限重试，`testsPassed=false` 保持，**未宣称全量通过**。这些失败在单独运行时全部通过，属环境与并发干扰，非功能缺陷。
- **遗留**：D5 公网入口联调未授权；Worker 生产入口功能尚未宣布开发完毕；ChatGPT 插件接入自定义 MCP 的实网测试未执行；公开仓库未授权；发布前仍需一次可核对的干净全量结果。

### S10 ChatGPT 网页版 MCP 基线验收提示词（本批交付，测试未执行）

用户要求「设计好给网页版 ChatGPT 的提示词，让它测试以自定义 MCP 服务器形式接入的本项目功能」，并明确目的是「系统性检验本项目在接入 Worker 生成功能前的各项能力，为后续正式发布提供可靠依据」。据此新增 `docs/CHATGPT_MCP_BASELINE_TEST_PROMPT.md`，结构沿用 `docs/C3B_DECISION_REVIEW_PROMPT.md`：**第 1 节使用方式**（owner 侧前置，不由 ChatGPT 执行）→ **第 2 节可整段复制的提示词正文** → **第 3 节事实附录**（供核对，不需复制）。

**设计定位**：这不是 Worker 功能测试，而是**默认普通 Jobs 路径的基线冻结**。用户公开仓库前置条件第 ① 项是「Worker 服务功能开发完毕」、第 ② 项是「ChatGPT 插件接入自定义 MCP 服务测试」；在 Worker 正式启用前先建立可对照基线，后续 Worker 测试才有 diff 依据。提示词明确禁止设置任何 `LOCALBRIDGE_WORKER_*`、禁止切换后端、禁止建议 owner 启用 opt-in。

**覆盖矩阵（A–L 共 12 组）**：A 连接与身份基线（工具发现、`connection_info` / `workspace_info`、root 与权限核对，不符即停）；B 默认后端基线（`commandPersistence` / `commandBackend` 缺省 / `commandRecovery` / `commandLimits`，冻结快照）；C 权限与最小权限矩阵；D 只读工具与路径边界（含 `read_file` 的 `version` SHA-256、越界拒绝）；E 写入与乐观锁（`expectedVersion`、`STALE_FILE`、`apply_patch dryRun`、锚点冲突）；F 命令与作业生命周期（同 `jobId` 轮询、三层结果区分、`cancel_command` 错误构造）；G 沙箱与凭据隔离（只记可见性、绝不输出凭据）；H 错误契约（`isError`、`structuredContent.error`、`_meta.localbridge`、恢复动作）；I `accessWindow` 与会话语义（不续期、不等于无限、与 `sessionIdleSeconds` 区分、`endingSoon` 保存进度）；J 最小权限拒绝（`PERMISSION_DENIED`，未配置则记 NOT_TESTED）；K 收尾与可复核性（保留现场、`git_status` / `git_diff` 复查）；L 冻结基线快照并给出后续 Worker 测试的 5 个对比点。

**防虚构红线**（写入提示词正文与事实附录）：结论只允许 `PASS` / `FAIL` / `REFUSED` / `NOT_TESTED`，NOT_TESTED 不得计入通过；网页未展示原始 JSON 字段时必须写「网页未展示」，**不得自行计算或伪造服务返回值**；每次调用记录 `requestId`；不修复被测系统、不扩大授权、不输出 token/URL、不压缩成单步 Shell、不把 `completed=false` 当失败、不把 `accessWindow` 当续期。事实附录逐项标注源码出处（33 项工具的注册条件、`commandLimits` 数值、真实错误码、owner 侧 `coding-check` / `coding-start` 与精确确认字符串 `PUBLIC`），并列出**不得写进提示词的伪码**（`SANDBOX_UNAVAILABLE_CONFIRM_REQUIRED`、`TASK_*`、README 简写的 `URL_NOT_READY`、全部 `WORKER_BACKEND_*`）。

**衔接改动**：`docs/RELEASE_CHECKLIST.md` 第四节「公开仓库前置条件」新增子项，把第 ②③ 项落到该提示词；`docs/COMMANDS.md` 登记新交付物与 owner 侧前置。**边界不变**：测试**尚未执行**，其报告只是人工复核输入；`R6-public-repository-preconditions` 仍恒定 `blocking`，`private: true` / `admitted=false` / `deploymentReady=false` / 默认普通 Jobs 均未改，未推送 `origin`、未开公网、未做实网联调。本批未提交 Git（本轮用户未点名授权提交）。

### S11 2026-11-20 首轮 ChatGPT MCP 基线验收的只读复核

owner 按第 2 节提示词在网页版 `test-mcp` 连接上执行了首轮基线验收，报告结论 **FAIL**、共 33 次工具调用、H–L 五组 `NOT_TESTED`，原文保存于业务工作区 `/home/cat/Projs/yolo/rknn_yolo_world_demo/.localbridge-baseline/BASELINE_REPORT.md`（16828 字节）。按发布范围排除清单，报告原文**未复制进源码树、未纳入发布范围**；本批只做只读复核。

**逐项核对无矛盾**：`version=0.5.2`、`transport=streamable-http`、`agentExperienceVersion=9`、`commandPersistence=memory`、`commandBackend` 字段未出现（`src/server.cjs:84` 用条件展开，普通 Jobs 时不生成该字段）、`commandRecovery.executionOwner=mcp-process`、`acrossExplicitMaintenanceHandoff=false`、`commandMode=sandbox`、`sessionIdleSeconds=1800`、`maxRunning=4`、权限五元组 `read/write/commands=true, shell/desktop=false`、`commandsEnabled=true` / `hostShellAllowed=false`。工具发现 **16 项**与 `desktop=false && commands=true` 时的 `10 只读 + 2 写入 + 4 命令` 完全吻合（`src/server.cjs:155,173` 的条件注册块）；`STALE_FILE`、`PATCH_CONFLICT`、`JOB_NOT_FOUND`、`PATH_DENIED` 均为设计内拒绝；`read_file` 的 SHA-256 `version` 与 `maxBytes` 分页、`apply_patch dryRun` 不落盘、`historyRecovered=true` 不等于跨重启存活、`timeoutSeconds=601` 由客户端 schema（`1..600`）在调用前拦截因而无服务端 `requestId`——报告对这几项的判断均正确。

**G 组 FAIL 的根因是测试判据，不是服务缺陷**：提示词原 G2 要求只记录「可见 / 不可见」，把 `--tmpfs` 遮蔽产生的空目录节点误判为异常。主机侧 `~/.ssh`（700、3 条目）与 `~/.gnupg` 存在，`.aws` / `.config/gcloud` / `.kube` 不存在；用 `src/jobs.cjs` 导出的 `sandboxArgs()` 在真实 bwrap 沙箱内做只读探测，结果为 `.ssh EXISTS entries=0`、`.gnupg EXISTS entries=0`、其余 `ABSENT`，`bwrap status=0`。`test/sandbox.test.cjs:128-132` 的既有判据正是「目录存在且为空 ⇒ MASKED」；`HIDDEN_HOME_DIRS`（`src/jobs.cjs:35-38`）只对主机上已存在的目录加 `--tmpfs`。`commandSandbox.scope` 的「except hidden credential directories」应读作「凭据目录被排除在只读主机视图之外」。据此修正 G2（判据改为「目录内容是否为空」）、新增 G5（文案解读）、3.2 补齐遮蔽语义，并修正 3.1 的工具分类笔误（原写「只读 12」，实为 10 只读 + 2 写入）。

**`accessWindow.expiresAt=2026-11-20T12:57:57.349Z` 早于 owner 填写的 `2026-11-20T23:59Z`**：`src/bridge.cjs:107` 显示公网截止由启动时刻 + `LOCALBRIDGE_PUBLIC_HOURS` 计算（`scripts/lb start --public [HOURS]`，`scripts/lb:55` 默认 12），`scripts/lb status` 复核为 `public policy: deadline`、`until=2026-11-20T12:57:57.349Z`、`tunnel mode: quick`，与默认 12 小时窗口吻合；提示词里的截止时间只是 owner 声明、不参与服务配置；两者不矛盾，且 `accessWindow` 为建议性、不续期。

**结论与边界**：G 组异常已解释，但**不得把验收改判为通过**——G 组须按修正判据重新实测，H–L 五组与已执行组的未覆盖子项仍须补测，网页未提供独立原始 `tools/list` 响应与部分 `requestId`。`docs/RELEASE_CHECKLIST.md` 第四节已记录「第 ②③ 项仍未满足」；`R6-public-repository-preconditions` 恒定 `blocking`，`private: true` / `admitted=false` / `deploymentReady=false` / 默认普通 Jobs 均未改。本批为只读复核，未改业务工作区、未启服务、未开公网、未推送 `origin`、未提交 Git。

## M-P2-ENTRY-WORKER-OPTIN-01：生产入口显式 opt-in 接 Worker 后端（2026-11-19）

> 证据等级：**真实生产入口接线 + 真实 Worker 后端集成回归**（非注入门槛、非 lab）。用户于 2026-11-19 点名授权 D2 / D3 / D4 / D5。**接线不等于默认切换，不等于准入，不等于发布授权**：`admitted` / `deploymentReady` 保持 `false`，默认仍普通 Jobs，`no-production-source-changes` 按既有裁定如实保留红色、未改判定规则。

### S1 授权范围与口径批判性复核（回答用户第 2 问）

用户原话：「请检查确认上面回复的开发口径是否对于项目可以将worker服务正规化接入生产是否真实必要？如果现在阶段可以进行 D2 / D3 / D4 / D5 ，我都予以授权」。

本批先做只读源码复核，结论是**历批口径存在语义外溢**，不盲从：

| 历批口径 | 是否接线的真实技术必要 | 依据 |
| --- | --- | --- |
| `admitted=false` / `deploymentReady=false` | **否**，属准入/验收语义 | `src/worker-terminal.cjs` `summary()` 与 review schema，不是 `createApp` 的运行时依赖 |
| `c1c4EvidenceClaimed=false`、C1..C6 全证据、独立复核 | **否**，属取证结论 | 取证脚本与台账，不参与入口装配 |
| `allowStop=false`、51 秒绝对窗口 | **否**，属取证 runner 的隔离约束 | `native-product-triple-real-check.cjs` 内部常量 |
| BLOCKED 裁定、`no-production-source-changes` 红 | **否**，属授权与 Git 工作区状态 | 已由 D1 解除前者；后者是审计判定，不阻塞代码 |
| 「必须接 `createNativeProduct()`」 | **否，且是对象层混淆** | 其 `start()` 返回 session 仅 `port/status/handoff/stop`，**不是** `Jobs` 兼容 backend |
| `WORKER_BACKEND_OPT_IN_INVALID` 校验 | **是** | `start()` 恒传 `archiveDirectory`，公网还有 `publicGuard`，必须条件化投影 |
| 与 `PrototypeBackend` 契约兼容的装配器 | **是** | `attachPrototypeBackend()` 是唯一现成契约 |
| 显式 opt-in + 失败关闭 + 公网互斥 | **是** | 默认切换无回退会危及现有会话与凭据 |

因此 D2 **不需要**改 51 秒窗口、`allowStop`、准入字段或 `deploymentReady`，本批一项未改。

### S2 本批修改（D2 真实接线）

- **新增 `src/worker-backend-optin.cjs`**：显式 opt-in 解析器。`LOCALBRIDGE_WORKER_BACKEND=1` + 精确 ACK `I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN` + 四个必填字段（config/socket/runtimeId/until）。校验绝对且规范化路径、socket 必须是 config 同目录 `worker.sock`、UUID 运行时身份、ISO 且 `until` 在未来且 ≤30 分钟、cleanup reserve ≤60 秒。**失败关闭**：任何不合格请求抛 `WORKER_BACKEND_OPT_IN_*`，attach 失败抛 `WORKER_BACKEND_ATTACH_FAILED`，**绝不静默回退普通 Jobs**。`appOptions()` 是 `createApp` 参数的唯一投影：无 backend 时逐项复现原 `archiveDirectory`/`publicGuard`；有 backend 时满足而非绕过 `WORKER_BACKEND_OPT_IN_INVALID`。本模块不启动 worker、不写文件、不开 socket、不碰 unit、不开公网。
- **`src/server.cjs`**：`start()` 新增可选 `commandBackend = null`；用 `effectiveConfigPath()` 与 `appOptions()` 替换原 `createApp` 调用；新增 `WORKER_BACKEND_PUBLIC_GUARD_REFUSED`（backend 与短期公网只读 guard 互斥）；失效工作区诊断改用生效配置。**无 backend 时行为逐行不变**。
- **`src/bridge.cjs`**：`runBridge()` 新增可选 `commandBackend`，`WORKER_BACKEND_PUBLIC_REFUSED` 拒绝与公网窗口组合；CLI 入口经 `resolveWorkerBackend()` 装配（默认返回 `null`，**不加载**实验 wrapper）；`status` 仅在 opt-in 时追加只读 `commandBackend` 描述。
- **`scripts/lb`**：`write_unit` 按**白名单**透传 7 个 `LOCALBRIDGE_WORKER_*` 环境变量并经 `unit_value` 转义；非 `local` 模式直接 `die`。**未设 opt-in 时生成的 unit 与原字节完全一致**。
- **新增 `test/worker-backend-optin.test.cjs`**：12 项回归，含**真实 `start()` 经真实 Worker 后端服务 MCP** 的集成验证、默认路径不变、全部拒绝码注入、公网互斥、lb 白名单与默认 unit 不变。

### S3 D3：七个 `src/` 变更的归因（不洗白）

`scripts/source-change-baseline-check.cjs` 的 `BASELINE` 由 4 项扩为 **7 项**，新增 `src/worker-backend-optin.cjs`、`src/server.cjs`、`src/bridge.cjs`，批次 `M-P2-ENTRY-WORKER-OPTIN-01`；三者均已登记 `npm run check`（清单 167 → **168**）。边界字段区分 **`productionEntryWired: true`（已接线）** 与 **`productionEntrySelected: false`（默认未选中）**。裁定语句「按既有裁定如实保留红色 / 未提交 Git / 未改判定规则」全部保留，`auditRedRemains` 仍为 `true`。

### S4 门槛链同步：W3 语义修正 + 新增 W6

`scripts/entry-wiring-readiness-check.cjs`：

- **W3 语义修正**：原判定是「三个入口零 backend 引用」，接线后必然失效。改为判定**默认是否仍普通 Jobs**（`commandBackend || new Jobs(`），仍 `blocking`——因为默认切换未授权。这是语义修正，不是放宽。
- **新增 W6 `optin-safety-invariants`**（`requiresUserDecision: false`）：机器校验精确 ACK、`resolveWorkerBackend`、`WORKER_BACKEND_ATTACH_FAILED`（失败关闭）、`attachPrototypeBackend` 契约、bridge/server 两处公网互斥、lb 白名单 ACK 透传，共 7 项；缺任一即 `blocking`。真实工作区 **cleared**。
- `productionEntryWired` 改为**从真实源码派生**（四处特征同时成立），不再硬编码 `false`；移除 opt-in 任一处即回落 `false`。`productionEntrySelected` 恒 `false`。
- 门槛 10 → **11**，真实 `blockingCount=9`、`technicalBlockingCount=8`、`sourceChangeCount=7`。D2/D3 标记 `granted: true` 并记录授权日期与实施范围。

### S5 验证结果（如实记录）

- `test/worker-backend-optin.test.cjs`：**12/12 通过**，含真实 Worker 后端经生产 `start()` 服务 MCP。
- `test/entry-wiring-readiness-check.test.cjs`：**12/12 通过**（新增「接线派生可回落」与「W6 七项逐项可致失败」两组注入）。
- `test/source-change-baseline-check.test.cjs`：**11/11 通过**；`scripts/source-change-baseline-check.cjs --baseline` 真实输出 `status=attributed`、`sourceChangeCount=7`、`unregistered=[]`、`missingEvidence=[]`、`rulingRecorded=true`、`auditRedRemains=true`。
- `test/p2-consistency-audit.test.cjs`：**22/23 通过**（唯一既有 CLI 红，见下）；真实 `--audit` **28 项 / 27 通过**，唯一红 `no-production-source-changes`，`checkList 168/168`。新增第 28 项 `entry-worker-optin-gates`（6 类可注入失败）；第 26 项同步新语义并新增 `wired-is-derived-not-asserted`；第 27 项 D1 判定改读**全文**而非当前段，使历史授权记录在批次降级后不丢失。
- 8 个受影响文件的定向回归（`--test-concurrency=2`）：**95 项 / 94 通过 / 1 失败**。唯一失败 `the CLI is read-only and refuses every option except --audit` 是**既有 CLI 红**：测试假设 `--audit` 退出码为 0，而审计按设计因保留红返回 `exit=1`；本批未改该测试、未改审计判定、未刷绿。
- `npm run check`：通过（168 项）；`git diff --check` 干净；IDE 诊断 0 项。
- `scripts/entry-wiring-readiness-check.cjs --check`：`status=blocked`、`gateCount=11`、`blockingCount=9`、`technicalBlockingCount=8`、`sourceChangeCount=7`、`productionEntryWired=true` / `productionEntrySelected=false`，cleared 仅 `R4-p2-release-gates-recorded` 与 `W6-optin-safety-invariants`。
- 默认并发全量 `npm test`：`timeout 600` 内未完成，**`exit=124`**；日志 3702 行，失败样本为 IDE 注入的 `[safe-delete][SAFE_DELETE_BULK_CONFIRM_REQUIRED]`（`count:509 > threshold:500`、`scope:turn`），共 87 处。`test-fluctuation-inventory-check.cjs --inventory` 因日志被超时截断、无总计行而返回 `status=refused` / `INVENTORY_TOTALS_INCONSISTENT`、`testsPassed=false`。**分类不可用，未宣称通过**，与历批记录一致。
- 按 `AGENTS.md` §9 执行只读 `npm run temp:clean`：`generatedAt=2026-11-19T09:57:47.115Z`、`authorized=false`、`removed=0`，固定根匹配 101 个 fixture、两个历史遗留根均 0、`failures=[]`；本批**未执行删除**。

### S6 D4 发布前置（已完成可核对部分，未执行提交/推送）

- `docs/RELEASE_CHECKLIST.md` 第四节更新为「opt-in 接线已完成，但默认切换与发布仍不可执行」；逐条核对 7 个未提交 `src/`、准入字段、ROLLOUT GATES、全量测试、AUTO-RESULT 历史时点、发布范围，并把 D1/D2/D3 标为已授权执行、D4/D5 标为未执行。
- `docs/COMMANDS.md` 审计项 27 → **28**、登记第 28 项门禁，并追加 2026-11-19 当前状态段：opt-in 的四类变量与精确 ACK、失败关闭/公网互斥语义、门槛链与审计数字、以及「不要在日常启动中设置这些变量」的操作提示。
- 只读核实发布范围：远端 `origin` = `git@github.com:AlisonNi/Linux-Bridge-RK3588.git`、分支 `codex/tailscale-funnel-readiness`、`package.json` = `0.5.2-dev` 且 `private: true`、工作区 59 条 `git status --porcelain`。**未修改** `package.json`，**未从 Git 侧核实远端仓库可见性**，未提交或推送。
- **发现 D4 与 D3 裁定的直接冲突（本批不擅自化解）**：一旦把这 7 个 `src/` 变更提交，审计 `no-production-source-changes` 会自动变绿，等同于解除「保留红色、未提交 Git、未改判定规则」的既有裁定；用户虽点名授权 D4，但**未明确授权解除该裁定**，且 `AGENTS.md` §7 禁止擅自提交/推送。因此本批只完成可核对前置，把是否解除裁定留给用户。
- **待用户裁定的发布产品语义**：是否公开仓库、是否去掉 `private: true`、是否把 `-dev` 版本号正式化、是否把全部历史取证评审材料纳入发布范围。

### S7 结论、限制与下一批

**已完成**：D2 真实接线（显式 opt-in、默认零变化、失败关闭、公网互斥）、D3 七项归因、W3/W6 门槛链与第 26/27/28 项审计同步、D4 的文档与只读前置。**未完成**：D4 的 `git commit` / `git push`（与 D3 裁定冲突，见 S6）、D5 的真实公网入口联调（真实环境操作），两者**均未执行**。`createNativeProduct()` 仍未接线（对象层不兼容，见 S1）；`M-P2-NATIVE-01` 与 P3 未实施，`deploymentReady=false`、默认普通 Jobs 不变。下一批优先级：请用户裁定 S6 的冲突与发布语义 → 再执行 D4 本地提交（如需推送再单独确认） → D5 公网窗口单独授权。

## M-P2-NATIVE-C1-C4-REAL-01：D1 授权下的 C1–C4 真实产品组合取证（2026-11-19）

> 证据等级：**真实 unit / 产品组合**（本机隔离三角色 transient unit，非 lab、非注入）。用户于 2026-11-19 点名授权 D1，解除 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 裁定并授权 C1–C4 取证。**取证不等于验收通过，不等于 C2 准入**；`admitted` / `deploymentReady` 产品语义本批决定保持 `false`，生产入口未接线。

### R1 授权范围与不变量

用户原话：「授权D1 解除 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 裁定，授权 C1–C4 真实产品组合取证（真实 unit、隔离边界、失败回退），并决定是否变更 `admitted` / `deploymentReady` 产品语义」。该措辞即上一批 Q6 列出的 D1 决策点原文，属点名授权。

本批未放宽的硬约束（N8.1 八条、C3B 三项否决、P2 禁止项）：51 秒绝对窗口不变；`cleanupMs=60000` / `observationMs=70000` / `guardStartupSlackMs=5000` 不变；不修改生产时间常量；`allowStop=false`；使用 UUID transient unit 与 `--collect`；不执行完整 C3-B；不把分阶段 lab 证据升格；不改变 `deploymentReady=false`。禁止 `daemon-reload`、`enable/disable`、`linger`、`reset-failed`、`set-property`、`scripts/lb start|stop|restart|panic`、裸名 kill / `pkill node`、业务 unit 写入、Git 操作、ROLLOUT / P3。

### R2 解除 BLOCKED 的技术依据

`M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 直接原因是「三角色已部分启动、原生 E2 execution/permit 未形成时，尚无经过证明的、符合既定授权且在 51 秒内有界的主动收尾方案」，P4 进一步写明「上述任何场景都没有可执行的停止类命令，正是 BLOCKED 的实质」。

该前提在后续批次已闭合：`src/worker-native-startup-abort.cjs` 提供启动期单次身份绑定 authority；`native-startup-absent-target-real-check`（20/20）证明 `--collect` 自然回收后 `frozen-identity-unverified` 可零 stop 冻结；`native-startup-window-real-check`（20/20）证明窗口上界与一次身份绑定 cleanup stop；`native-startup-adapter-real-unit-check`（19/19）证明生产 adapter 三元组；三角色 runner 已带 `startupAbortAdapter:true`、失败三分状态（`startup-refused-before-submit` / `cleanup-verified` / `cleanup-unverified`）与「仅当 Id/LoadState/ActiveState/InvocationID 匹配且从未记录 stop 时做一次身份绑定 emergency stop」的回退边界。故解除裁定不引入新的未证明收尾路径。

### R3 授权要素对照（用户点名 + runner `--plan` 固化）

`docs/C3B_DECISION_REVIEW_PROMPT.md:51` 与 N5 要求授权书写明命令、隔离范围、绝对时间上限、失败冻结、回退清单、退出后核验项。用户点名 D1 后，这些要素由 `native-product-triple-real-check.cjs --plan` 的既有固化方案逐项满足，本批未新增或放宽任何一项：

| 要素 | 固化位置与内容 |
|---|---|
| 点名命令 | 6 阶段：只读预检 → 私有目录/ready transport → `createNativeProduct().start()` 三角色提交 → 两次 `show` + /proc + cgroup → E2/READY/准入 → `stopTerminal` 或启动期收尾 |
| 隔离范围 | 预检碰撞前缀 `lb-realpair-`；生产命名 `localbridge-{worker,controller,guard}-v2-<uuid>.service`；私有 0700 目录 / 0600 证据；业务 unit 前后只读快照；无公网/隧道 |
| 绝对时间上限 | 51 秒启动窗口 `W=S+51000`；`deadline` 由 wiring 固化为绝对时刻（本次 `2026-11-19T07:14:04.250Z`） |
| 失败冻结 | 启动失败三分状态；不可核实清理保持 `unverified`，不补成功回执、不重试 |
| 回退清单 | `allowStop=false`；每 unit 最多一次停止类动作；startup-only authority 单次且身份绑定；禁止裸 kill / `reset-failed` |
| 退出后核验 | 每角色两次 `show` 快照、/proc、cgroup 排空、`LoadState=not-found`、无残留 PID |
| 双确认 | 精确环境变量 `LOCALBRIDGE_NATIVE_PRODUCT_TRIPLE_REAL_ACK=I_AUTHORIZE_ISOLATED_NATIVE_PRODUCT_TRIPLE_REAL_CHECK`；不符即 `ack-required`，预检不过即 `preflight-refused` |

### R4 真实执行结果

| 项 | 结果 |
|---|---|
| 执行前只读预检 | 用户级 systemd `245.4-4ubuntu3.24` 可用；`lb-realpair-*` / `lb-sa-*` 残留 unit 计数 **0**；用户提及的公网 Funnel 窗口 PID 27506 已不在运行 |
| 命令 | 以精确 ACK 运行 `scripts/native-product-triple-real-check.cjs --run` **恰好一次** |
| runId / 证据目录 | `b9a8cbb8091517fee7861e4c5693ab25` / `~/.local/state/localbridge-linux/ntr-b9a8cbb80915` |
| 自报 | `status=verified`；`verification` 9/9 全真（preflight / threeUnitsAllocated / identityVerified / e2Formed / terminalClosed / unitsCollected / groupsEmpty / noResidualPids / actionQuotaOk） |
| 命令账本 | `unitCommands=122`；`actionQuota.forbidden=0`、`overQuota=false`、`allowStop=false`；仅 2 次身份绑定停止类动作（controller / worker 各 1） |
| 终态 | 三 unit `LoadState=not-found`、`MainPID=0`、`InvocationID=''`；三组 cgroup `present=false`、`procs=''`；无残留 PID；执行后隔离 unit 计数 **0** |
| 边界字段 | `deploymentReady=false`、`c1c4EvidenceClaimed=false`、`admitted=false`、`evidence='native-adapter-local-unaccepted'` |

### R5 C1–C4 逐项证据映射

| C 项 | 契约要求 | 本次真实证据 |
|---|---|---|
| C1 身份与归属 | 三角色真实 unit / `InvocationID` / `MainPID` / cgroup；同名换代、未知调用者、错误组不提交不接管 | worker `1204fe6f…`/7238、controller `ced47e58…`/7294、guard `9f071f67…`/7306，三条互异 `controlGroup`；两次身份快照一致；guard `Type=notify` / `notifyAccess=main` |
| C2 READY 与准入 | 原 guard 发送 + manager 独立观察；登记成功或 notify 回调不等于 READY 已接受 | `readyObserved:true`、`notifyAttempted:true`、`controllerExitVerified/workerExitVerified/guardExitVerified` 全真；`productOutcome.admitted:false`、`evidence:'native-adapter-local-unaccepted'` |
| C3 终止链与 cgroup 排空 | 原进程退出 + 组空 + 外部核验；ACK/receipt/组观察任一缺失即未核实 | `terminal-observation` 得三 unit `not-found`、三组 `present=false`、`pids=false`；`terminal.received:true`、`notifyAttempted:true` |
| C4 原生退出证明 | `stopTerminal` 提交后的外部观察；`submitted=true` 不得单独宣布成功 | `e2-close` 后 `terminal-observation` 外部观察得 `status='stopped'`、`verified:true`、`released:true`，且三角色退出均外部核实 |

`evidenceTargets` 与上述四项一一对应；C5 / C6（owner 死亡不重建 permit、同 Worker/jobId/归档锁/授权/原 T 不变）**不在本次授权范围，仍未取得**。

### R6 独立复核与台账

* `native-product-triple-evidence-check.cjs --verify`： **`verified` 19/19**、`selfClaimConsistent=true`；该复核器不信任 `report.verification` / `report.actionQuota` / `status`，从 `report.commands` 重算配额并交叉私有生产证据。
* `native-evidence-inventory-check.cjs --inventory /home/cat/.local/state/localbridge-linux`：`status=verified`、11 runs、`independentlyVerified=5`、`reviewerGaps=[]`；`consistencyStatus=discrepancies-found` 仍如实保留 `ntr-80248cc57562` 等历史差异，未修补历史数据。
* 复核器与台账的 `c1c4EvidenceClaimed: false` / `no-c1c4-claimed` / `admissionMustBeFalse` 静态不变量**全部未改**。

### R7 产品语义决定（用户要求「决定是否变更」）

> **决定：`admitted` / `deploymentReady` 产品语义保持 `false`，本批不变更。**

理由：① C5 / C6 证据未取得，N5 完成标准要求 `WPC-ACC-C1..C6` 全部取得并标注等级；② `docs/WORKER_PRODUCT_CONTRACT.md` §8 规定 `deploymentReady` 变更须在**全部必要门槛完成并独立复核后另行评审**，D 层（ROLLOUT / P3 / 生产入口）完全缺失；③ N8.1 第 8 条硬约束仍为「不改变 `deploymentReady=false`」；④ 改 `admitted` 会被 `src/worker-terminal-review.cjs` 的 `z.literal(false)` 以 `RECORD_SCHEMA_INVALID` 拒收，并使第 20 项 `native-admission-boundary-gates` 变红、4 个证据复核器与台账的 `admissionMustBeFalse` 失配；⑤ `admitted=true` 真实准入实机仍是 GAPS 第一条 `no-real-evidence`，与 C1–C4 取证不是同一件事；⑥ D2 / D5 未授权，若此时宣称部署就绪而生产入口仍走普通 Jobs，属过度宣称。

**未来变更条件**：C5 / C6 取得 → 全部 C1..C6 独立复核通过 → D2 批准接线与相应字段变更 → D5 批准 ROLLOUT / P3 → 由用户就产品语义单独裁定并同步第 20 项门禁、review schema、台账 GAPS 与各复核器。在此之前，台账 GAPS 的 `c1-c4-evidence: not-obtained` 表示「**验收结论未取得**」而非「原始证据不存在」。

### R8 门禁与验证

* 审计新增第 27 项 `d1-authorization-scope-gates`，5 类 marks：`d1-decision-recorded`（当前段点名授权与决定）、`product-semantics-unchanged`（`summary()` / review schema / `allowStop:false`）、`evidence-not-claimed`（`c1c4EvidenceClaimed:false` / `no-c1c4-claimed`）、`isolation-boundary-held`（51 秒窗口 / `ISOLATED_UNIT_RE` / 每 unit 一次停止配额）、`injected-regressions`；每类都有可注入失败回归。
* `docs/COMMANDS.md` 26→27 项同步；`REVIEW_SCRIPTS` 仍 19、`checkList` 仍 167/167（本批未新增脚本、未改生产 `src/`）。
* 真实 `--audit` **27 项 / 26 通过**（`checkList 167/167`、`brokenLinks=0`），唯一红为既有未提交 `src/` 的 `no-production-source-changes`。
* 定向回归（4 个只读脚本 + 第 27 项门禁 5 类注入）**55 项 / 54 通过**，唯一失败为既有 `p2-consistency-audit` CLI 红；过程中修正了当前段一处重复的 `deploymentReady=false` 字面，使 `current-status-flags` 注入回归恢复有效（未改历史测试资产）。
* `npm run check` exit 0、`git diff --check` 干净、IDE 诊断 0 条；执行后隔离 unit 计数 **0**；独立复核与台账结果见 R6。
* 默认并发全量 `npm test` **在 900 秒上限内未完成（exit=124）**：日志中 `SAFE_DELETE_BULK_CONFIRM_REQUIRED` 命中 **92 次**（`count:500, threshold:500, scope:"turn"`），IDE turn 级批量删除保护在并发清理累计达阈值后拒绝 `fs.unlink` / `fs.rm`，使 `worker-staged` / `event guard` / `funnel-trial` 等用例连锁失败、整体拖慢。这与上一批分类器 `environment-safe-delete` 同类，属既有环境限制；本批未改任何测试或生产 `src/`，按规范不无限重试，本批改动以上述定向回归、真实审计与静态检查为验证依据。

### R9 结论、限制与下一批

* **已闭合**：BLOCKED 裁定按用户授权解除并机器固化；C1–C4 真实产品组合证据首次取得并经独立复核；`admitted` / `deploymentReady` 语义决定明确记录。
* **未改变**：`admitted=false`（不构成 C2 准入结论）、C1–C4 **不构成验收通过结论**、`deploymentReady=false`、`c1c4EvidenceClaimed=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、ROLLOUT 不实施、生产入口未接线、D2–D5 未授权、Git 未提交。
* **本批限制**：一次隔离运行不等于 C1..C6 全量验收；`unit-retained` / `ActiveState=failed` / 换代混淆 / `admitted=true` 实机分支仍越界且无证据；历史 GAPS 差异未修补；`consistencyStatus=discrepancies-found` 仍在。用户提到的 200 个隐藏临时目录（7.7M）**未删除**：批量删除不可逆，且本轮消息只是转述另一会话的盘点结果、未点名授权 `--prune`。
* **下一批**：D2 / D3 / D4 / D5 仍需各自点名授权。若用户点名 D2，则按授权范围推进生产入口接线与相应字段变更；若点名清理存量临时目录，则按 `AGENTS.md` §9 的 ACK 流程执行；在此之前不接线、不提交或推送 Git、不重启公网入口、不删除存量目录。

## M-P2-RELEASE-GATE-CHAIN-01：朝生产入口接线与 GitHub 发布的门槛链（2026-11-18）

> 证据等级：**本机源码、发布文档与 Git 工作区的只读核对**，不新增实机证据、不创建 unit、不改生产 `src/`、不切换后端、不提交或推送 Git、不重启公网入口。本批把两个目标的距离从散文变成机器可核对的门槛与授权点；**门槛技术上通过也不等于授权**。`deploymentReady=false`、不升格 C1–C4、生产入口未接线。

### Q1 目标与边界

用户提出朝「将生产入口接 Worker 后端、将项目发布到 GitHub」继续推进，并指出「还有一段距离」。接线生产入口与 Git 提交/推送分别受历批「用户另行明确授权」裁定与 `AGENTS.md` 第 7 节约束，本批均不擅自执行；改为交付一份只读门槛链，明确「差在哪、每条怎么验证、哪些只能由用户决定」，并补齐发布清单中缺失的 P2 门槛。

### Q2 只读核实的事实

| 维度 | 事实 | 位置 |
|---|---|---|
| 入口 | `ExecStart=$NODE src/bridge.cjs$args`，无后端参数 | `scripts/lb:134` |
| 桥接 | `start({ configPath, auditPath, port, getServiceDeadline })`，不传 `commandBackend` | `src/bridge.cjs:91` |
| 服务 | `commandBackend = null` 默认；`jobs = commandBackend \|\| new Jobs(...)`；`WORKER_BACKEND_OPT_IN_INVALID` 校验 | `src/server.cjs:230-232,261` |
| 唯一注入点 | `createApp({ commandBackend })` 仅由实验 wrapper `startWorkerMcp()` 传入，注释明确不改变普通 `start()` / bridge / lb 选择 | `src/worker-mcp.cjs:209` |
| 工厂 | `createNativeProduct()` 在三个生产入口零引用，`deploymentReady: false, experimental: true` | `src/worker-native-product.cjs:24` |
| 准入 | `summary()` 的 `admitted: false, deploymentReady: false`；review schema 的 `z.literal(false)` | `src/worker-terminal.cjs`、`src/worker-terminal-review.cjs` |
| ROLLOUT | `GATES` 中 `M-P2-NATIVE-01`、`M-P2-ROLLOUT-01` 均 `blocking: true`；`buildDecisionRecord()` 6 项全 `false`，`backendSwitched: false` | `scripts/rollout-design-review.cjs:28-31,54-64` |
| 发布清单 | `AUTO-RESULT` 为 `20261008-155744`、69 项测试，完全没有 P2 门槛 | `docs/RELEASE_CHECKLIST.md:39,46-49` |
| 工作区 | 4 个未提交 `src/`、未跟踪脚本/测试；`no-production-source-changes` 唯一红 | `git status --porcelain`、真实 `--audit` |
| 远端 | `git@github.com:AlisonNi/Linux-Bridge-RK3588.git`；分支 `codex/tailscale-funnel-readiness`；`0.5.2-dev` / `private: true` | `git remote -v`、`package.json` |
| 忽略规则 | `.gitignore` 已覆盖凭据/状态/归档/参考材料；`.codebuddy` 不在仓库根内 | `.gitignore` |

### Q3 门槛链契约

`scripts/entry-wiring-readiness-check.cjs`：默认 `--plan` 不读工作区；唯一读盘 `--check` 读 9 个仓库文件并执行**唯一外部命令** `git status --porcelain`。10 条门槛全部由真实文本静态取证，不是硬编码结论：

| 门槛 | 判定依据 | 当前 |
|---|---|---|
| W1 父里程碑 | ROLLOUT `GATES` 中 `M-P2-NATIVE-01` 的 `blocking: true` | blocking |
| W2 准入锁死 | `summary()` 与 review schema 的 `false` | blocking |
| W3 默认普通 Jobs | `commandBackend \|\| new Jobs(` 且 bridge / lb 不传后端 | blocking |
| W4 工厂未接线 | `experimental: true` 且三个入口零 `createNativeProduct` | blocking |
| W5 ROLLOUT 决策 | `backendSwitched: false` / `implementationAuthorized: false` | blocking |
| R1 工作区 | `git status --porcelain` 非空 | blocking |
| R2 审计红 | `no-production-source-changes` 检查项 + 4 个 `src/` 变更 | blocking |
| R3 AUTO-RESULT 时点 | 仍是 `20261008-155744` 历史快照 | blocking |
| R4 P2 门槛已记录 | 发布清单第四节存在 | **cleared** |
| R5 Git 授权 | 恒定阻塞，任何代码都不能清除 | blocking |

`status` 只由 9 条技术门槛决定；`R5` 单列为授权门槛。注入测试证明：即使 9 条技术门槛全部 `cleared`（`status=technically-ready`），`blockingGates` 仍为 `['R5-git-push-authorization']`，且 `releaseAuthorized` / `executionAuthorized` / `implementationAuthorized` / `productionEntryWired` / `deploymentReady` / `admitted` 全部仍为 `false`。

### Q4 发布清单修订

`docs/RELEASE_CHECKLIST.md` 新增第四节「P2 阶段接线与发布门槛」，逐条列明接线状态、准入字段、ROLLOUT GATES、工作区与既有红（明确不得通过提交 Git 或改判定规则刷绿）、全量测试红（分类不等于通过）、AUTO-RESULT 时点、发布范围与 D1–D5 授权点；并在「最近一次结果」下加时点注记，说明下方是 2026-10-08 的 69 项历史快照、**不得据此判定当前可发布**。历史 `AUTO-RESULT` 内容本身未改。

### Q5 验证结果（如实记录）

| 验证 | 结果 |
|---|---|
| 门槛链注入回归 | **10/10、fail=0**（含「技术全通也不授权」与重命名 `src/` 变更统计） |
| 定向回归（4 个只读脚本） | 54 项 / 53 通过，唯一失败为既有 CLI 红 |
| 真实 `--check` | `blocked`、`blockingCount=9`、`technicalBlockingCount=8`、仅 R4 `cleared`、D1–D5 全列出 |
| 真实 `--plan` | `status=plan`、零外部命令、全部边界字段 `false` |
| 真实 `p2-consistency-audit --audit` | **26 项 / 25 通过**，唯一红 `no-production-source-changes`；`checkList 167/167`、`unregistered=0`、`modeMismatches=0`、`brokenLinks=0` |
| 默认并发全量 `npm test` | **1877 项 / 1868 通过 / 9 失败**（新增 11 项全通过） |
| 全量日志分类器 `--inventory` | `classified`（8 项 IDE 删除保护 + 1 项既有 CLI 红、`unexplainedFailures=[]`），**`testsPassed=false`** |
| `npm run check` / `git diff --check` | exit 0 / 干净 |

**验证时点注记**：`checkList` 最初为 `165/165`；批次收尾时工作区出现两个并行会话在制的未跟踪脚本 `scripts/lb-temp-root.cjs`、`scripts/lb-temp-cleanup.cjs`（语法均通过，引用了当前 `AGENTS.md` 尚不存在的 §9），使 `check-list-complete` 出现 2 项 missing。按审计既有「所有 `scripts/*.cjs` 必须过 `node --check`」规则，仅把它们补进 `package.json` 的静态清单后恢复 `167/167`；**未创建、未删除、未改动这两个文件本身**，也未把它们登记为复核脚本或本批交付物。全量 `1877/1868/9` 与定向 `54/53` 均在该补登记后的状态复核过。

本批另修正了两个真实缺陷：门槛链 `parseSrcChanges` 原先漏计重命名形态的 `src/` 变更；新增命令表格行改变了审计注入测试依赖的文件名首次出现位置，已改用不含该文件名的表述。

### Q6 距离：五个必须由用户点名授权的决策点（D1–D5）

> **这两个目标不是「再做几批只读检查」就能到达的**：D1–D5 涉及真实 unit、生产源码接线、既有裁定解除、Git 写操作与公网联调，全部超出当前授权边界，且不能由任何只读工具、清单或本报告推导出来。

* **D1**：解除 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 裁定，点名授权 C1–C4 真实产品组合取证（真实 unit、隔离边界、失败回退），并决定 `admitted=true` / `deploymentReady` 的产品语义是否随之变更。
* **D2**：批准把 `createNativeProduct()` 接入 `scripts/lb` → `src/bridge.cjs` → `src/server.cjs`，同时批准 51 秒窗口、`allowStop`、准入字段、凭据与失败回退的相应变更，以及接线后的回归范围。
* **D3**：决定 4 个未提交 `src/` 文件的取舍（提交、拆分或回退），并明确是否解除「保留红色、未提交 Git、未改判定规则」裁定；在此之前 `no-production-source-changes` 与 CLI 既有红按裁定保留。
* **D4**：授权 Git 提交与推送到 `origin`（当前分支 `codex/tailscale-funnel-readiness`），确认发布范围（27 个未跟踪脚本/测试、`PROJECT_PLAN.md`、历史评审材料是否纳入），以及是否解除 `private: true` / 版本号策略。
* **D5**：授权 `M-P2-ROLLOUT-01` / P3 实施与公网入口联调；在此之前不重启公网入口、不实施 ROLLOUT、不改变普通 Jobs 默认。

* **本批限制**：门槛链只做只读核对，不能证明已登记改动正确、不能替代回归、不能授予任何权限；`docs/RELEASE_CHECKLIST.md` 的第四节是门槛记录而非发布结果；默认并发全量仍有 9 项红，分类为 `classified` 不等于通过。
* **当前口径注记**：本段「下一批」为 Q 批当时历史事实。2026-11-19 用户已点名批准 **D1** 并完成 `M-P2-NATIVE-C1-C4-REAL-01`（C1–C4 真实产品组合取证 + 独立复核），当前状态以本文件顶部「当前」段与 R 专章为准；D2 / D3 / D4 / D5 仍未授权，`admitted` / `deploymentReady` 产品语义经决定保持 `false`。
* **下一批**：生产入口仍不接线，Git 仍不提交或推送。若用户点名批准 D1–D5 中的某一项，则按该授权范围推进对应实施；若仅批准发布准备，可继续做无需写操作的发布范围与版本口径核对。

## M-P2-SOURCE-CHANGE-BASELINE-01：未提交生产源码变更的只读归因基线（2026-11-18）

> 证据等级：**本机工作区与计划文档的只读核对**，不新增任何实机证据、不创建 unit、不改生产 `src/`、不写文件、不执行 Git 写操作、不提交 Git。本批**不改变** `no-production-source-changes` 的红色判定，也不把归因当作通过。`deploymentReady=false`、不升格 C1–C4、生产入口未接线。

### P1 边界与承接

O6 规定剩余 native 缺口均需用户另行明确授权、生产入口不接线；同时历批 `--audit` 与 `npm test` 都保留一个既有红 `no-production-source-changes`，裁定为「如实保留红色、未提交 Git、未改判定规则」。本批在完全不改该判定、不动 `src/` 的前提下，闭合该红**缺少机器可核对归因**的缺口，并顺带获得一项真实防护：以后任何批次新出现的、未登记的 `src/` 改动都能被立即识别。

### P2 依据核实（只读）

| 变更文件 | 主登记批次 | 后续批次 | 依据 |
|---|---|---|---|
| `src/worker-native-startup-abort.cjs` | `M-P2-NATIVE-STARTUP-ABORT-01` | — | 该段「**本批修改**」列表；启动期 authority、双时钟窗口与证据字段 |
| `src/worker-native-product.cjs` | `M-P2-NATIVE-STARTUP-ABORT-01` | — | 同上；`releaseStartupAbort()` / `assertStartupHandoff()` 接线 |
| `src/worker-native-startup.cjs` | `M-P2-NATIVE-STARTUP-ABORT-01` | — | 同上；`createNativeStartup()` 失败路径 `ReferenceError` 修复 |
| `src/worker-systemd.cjs` | `M-P2-NATIVE-STARTUP-ABORT-01` | `M-P2-NATIVE-STARTUP-ADAPTER-01`、`M-P2-NATIVE-REAL-UNIT-01` | 错误码归一化正则；`ALLOWED_REQUIRES` 允许 systemd v245 的 cgroup 根 slice |

裁定原文：`p2-consistency-audit --audit` 唯一失败 `no-production-source-changes` 恰为本批 4 个未提交的 `src/` 改动，**按既有裁定如实保留红色、未提交 Git、未改判定规则**。4 个文件同时都在 `package.json` 的 `node --check` 清单中（本批 `checkList 164/164`）。

### P3 只读基线契约

`scripts/source-change-baseline-check.cjs`：默认 `--plan` 不读工作区；唯一读盘模式 `--baseline` 以**唯一外部命令** `git status --porcelain` 取 `src/*.cjs` 变更（支持 ` M` / `??` / 重命名 ` -> ` 形态），再只读 `PROJECT_PLAN.md` 与 `package.json`。冻结的 4 项 `BASELINE` 与 2 项 `LATER_BATCHES` 不是「凭空白名单」：每个文件必须同时满足 (a) 在基线中登记，(b) 计划文档确实含该批次 ID 与该文件路径，(c) `package.json` 确有 `node --check <file>` 登记；3 条裁定语句也必须全部存在。任一缺失进入 `missingEvidence`，未登记文件进入 `unregisteredChanges`，两者都使 `status=unattributed`。`gitStatus` 不可用或文档读不到一律 `refused`，不猜测。

无论 `attributed` / `unattributed` / `refused`，输出恒含 `doesNotChangeAuditVerdict=true`、`attributedDoesNotMeanPass=true`、`attributionIsNotAdmission=true`、`testsPassed=false`、`admissionBoundary` 四项全 `false`、5 条固化缺口；`auditRedRemains` 由实际 `src/` 变更数动态给出，绝不硬编码为 `false`。CLI 只接受 `--plan` 与 `--baseline`，`--run` / `--fix` / 多参数一律拒绝。

### P4 真实结果（如实记录）

| 执行 | 结果 |
|---|---|
| `--plan` | `status=plan`，只读、零外部命令，exit 0 |
| `--baseline`（真实工作区） | `status=attributed`、`sourceChangeCount=4`、4 行全部 `registered` / `planBasis=true` / `checkListed=true`、`rulingRecorded=true`、`unregisteredChanges=[]`、`missingEvidence=[]`、`auditRedRemains=true`、exit 0 |
| 注入一个虚构的 `src/brand-new-production.cjs` | `status=unattributed`，`unregisteredChanges` 精确列出该文件，`missingEvidence` 标注 `no baseline entry` |
| 去掉计划文档中的批次 ID / 某文件登记 / 裁定语句，或去掉 `node --check` 登记 | 各自变为 `unattributed` 并指出缺失项 |
| 空工作区 | `sourceChangeCount=0`、`auditRedRemains=false`、`baselineAbsentFromWorkingTree` 列出 4 项 |

### P5 门禁与验证

* 新增 `test/source-change-baseline-check.test.cjs` **11/11**：计划边界、源码零写入与唯一 Git 命令、porcelain 解析、真实归因、未登记变更、三类依据缺失、拒绝路径、空工作区、CLI 与冻结边界。
* 审计新增第 25 项 `source-change-baseline-gates`，6 类 marks（只读契约、不宣称通过、未登记变更显式化、依据交叉核对、准入边界、注入回归）各自可被注入为失败；`REVIEW_SCRIPTS` 17→18、`checkList` 163→164、`docs/COMMANDS.md` 24→25 项同步。
* 定向回归 **43 项 / 42 通过**（唯一失败为既有 `p2-consistency-audit` CLI 红）；真实 `--audit` **25 项 / 24 通过**，唯一红仍是既有 `no-production-source-changes`，`checkList 164/164`、`unregistered=0`、`modeMismatches=0`；`npm run check` exit 0、`git diff --check` 干净、IDE 诊断 0 条。
* 默认并发全量 `npm test` **1866 项 / 1856 通过 / 10 失败**（新增 12 项全通过）：8 项 IDE 删除保护、1 项既有 CLI 红、1 项 `test/worker-terminal.test.cjs:37` 的 E2 一次性 stop ACK 并发漂移（`'unknown'` vs `'stopped'`，两次单文件复跑 **33/33**）。上一批分类器对本次日志如实输出 `needs-evidence` 与 1 项 `unexplainedFailures`，`testsPassed=false`；本批**未新增分类规则**，避免为了让状态变绿而放松分类证据要求。

### P6 结论、限制与下一批

* **已闭合**：唯一红的归因可核对；未登记的新生产源码改动可被识别；裁定、批次依据与静态登记三者交叉验证。
* **未改变**：`no-production-source-changes` 判定与红色状态、`p2-consistency-audit` CLI 既有红、`admitted=false`（不构成 C2 准入）、C1–C4 未取得、`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、ROLLOUT 不实施、生产 `src/` 零接线；6 条待授权/越界缺口仍由门禁固化。
* **本批限制**：基线只覆盖已登记的 4 个历史文件，不能证明这些改动本身正确，也不能替代回归；`status=attributed` 不是通过、不是授权；工作区若被其它会话改动，`unattributed` 只是提示而非裁决；分类器对新增的 E2 ACK 漂移尚无已知规则，`needs-evidence` 是预期行为。
* **当前口径注记**：本段「下一批」为 P 批当时历史事实。2026-11-18 后续批次按用户「朝生产入口接线与 GitHub 发布推进」的要求完成了 `M-P2-RELEASE-GATE-CHAIN-01` 只读门槛链与发布清单修订；当前状态以本文件顶部「当前」段与 Q 专章（尤其 Q6 的 D1–D5）为准，真实 unit 授权、6 条待授权/越界缺口与生产入口不接线的结论至今不变。
* **下一批**：生产入口仍不接线。剩余缺口（`admitted=true` 实机、`unit-retained` / `ActiveState=failed` / 换代混淆实机分支、C1–C4、生产接线）均需用户**另行明确授权**并同时批准相应隔离边界变更；在此之前不预演越界 unit 操作。

## M-P2-TEST-FLUCTUATION-CLOSURE-01：全量测试漂移治理与只读失败分类（2026-11-17）

> 证据等级：**本机测试日志的只读复核**，不新增任何实机证据、不创建 unit、不改生产 `src/`、不写配置、不碰 Git。本批不改变任何测试的业务语义，也不把红状态洗白。`deploymentReady=false`、不升格 C1–C4、生产入口未接线。

### O1 边界与承接

N6 规定剩余 native 缺口均需用户另行明确授权、生产入口不接线。本批因此在无需新增授权、生产 `src/` 零改动的边界内，治理历批都要如实记录、但此前只能靠散文描述的默认并发全量测试漂移。历史多次出现「全量约 10 项红 / 单文件复跑全绿」，本批把它拆成三类可核对根因与一份机器清单；不修改 `worker-control-registration` 的保守拒绝语义，也不绕过 IDE 的删除保护。

### O2 基线（只读采集）

| 项 | 结果 |
|---|---|
| 默认并发 `npm test` | 1841 项 / 1830 通过 / 11 失败 / 475.7s |
| `test/funnel-trial.test.cjs` | 7 项从「延迟 credential 打开」用例起连续失败 |
| `test/worker-control-registration.test.cjs` | A32 `ACQUIRE_UNVERIFIED` / `LEDGER_OBSERVATION`、PR2 `PRIVATE_LEDGER_LINKS` |
| `test/worker-prototype.test.cjs` | `SAFE_DELETE_BULK_CONFIRM_REQUIRED {"count":505,"threshold":500,"scope":"turn"}` |
| `test/p2-consistency-audit.test.cjs` | 既有 CLI 红（真实 `--audit` 的 `no-production-source-changes`） |

**根因一（环境，不可由测试代码修）**：IDE 的 `CODEBUDDY_SAFE_DELETE_*` shim 以 turn 为范围累计删除目标，超过 500 后拒绝 `fs.rm` / `fs.unlink`；全量并发下 `runTrial()` 的 `fixtureRemoved=false`、`credentialFileRemoved=false`、`TRIAL_CREDENTIAL_FILE_CLEANUP_UNVERIFIED` 连锁出现，恰好从某一时刻起连续失败。**根因二（测试代码缺陷）**：`test/funnel-trial.test.cjs` 的两处进程级 `fs.open` / `fs.lstat` patch 只在 `finally` 末尾恢复，且 `finally` 内 `await running` 在前，一旦断言失败或后台 Promise 拒绝，patch 残留并污染后续用例。**根因三（测试脆弱性）**：从测试进程启动计时的 1 秒绝对截止容差、2.5 秒纯轮询预算、`<21000` 等墙钟上界在并发 I/O 下被击穿。

### O3 实际修改

| 文件 | 改动 | 语义影响 |
|---|---|---|
| `test/funnel-trial.test.cjs` | 新增 `patchFs(t, method, replacement)`（`t.after` 自动恢复）；两处 patch 用例改用它；6 处 `finally` 改 `await running.catch(() => {})`；fixture 目录加 pid 前缀 | 无；只保证失败时状态复位、首个断言错误不被覆盖 |
| `test/funnel-trial.test.cjs` | 15/30 分钟与 16 秒窗口截止容差改为「入口调度延迟 30000ms」；`<14000`→`<18000`、`<20000`→`<26000`、`<21000`→`<28000`；2.5 秒轮询预算→8 秒 | 无；窗口仍是绝对且不可刷新，`SIGTERM` 仍须早于 `release.resolve()`，30 秒 nominal 仍被排除 |
| `test/funnel-trial.test.cjs` | 4 个失败用例的关键断言补 `JSON.stringify(result)` 诊断 | 无；只提升失败时的可分类性 |
| `scripts/test-fluctuation-inventory-check.cjs`（新增） | 默认 `--plan`、唯一读盘 `--inventory <absolute-log-file>`；解析 `failing tests:` 详细段并按字面证据分类 | 纯只读；不执行测试、不写文件、无子进程 |
| `test/test-fluctuation-inventory-check.test.cjs`（新增） | 12 项全注入回归 | 无 |
| `scripts/p2-consistency-audit.cjs` / `test/p2-consistency-audit.test.cjs` | 第 24 项门禁 + 5 类可注入失败回归；`REVIEW_SCRIPTS` 16→17 | 只读门禁 |
| `package.json` / `docs/COMMANDS.md` | `check` 清单 162→163；登记新脚本与 24 项审计 | 无 |

`test/worker-control-registration.test.cjs`、`test/worker-prototype.test.cjs`、生产 `src/`、运行入口、时间常量、授权模型均未改。

### O4 只读分类器契约

分类规则按优先级取第一个证据命中的类别，信号必须是失败块中的**字面证据**，不允许仅凭用例名把红洗白（唯一例外是既有 CLI 红，还要求同一块中出现 `no-production-source-changes`）：`environment-safe-delete` → `known-cli-red` → `known-registration-race` → `known-clock-drift` → `insufficient-diagnostics`，都不命中则为 `unknown`。`totals.tests !== pass + fail` 或 `totals.fail !== failures.length` 一律 `refused`，防止截断/编辑过的日志冒充全量结果。`unknown` 与 `insufficient-diagnostics` 都进入 `unexplainedFailures` 并使 `status=needs-evidence`；只有全部失败都有已知类别才是 `classified`。无论哪种状态，`testsPassed=false`、`classificationIsNotAdmission=true`、`requiresIndependentRerun=true`、`admissionBoundary.{admitted,deploymentReady,c1c4EvidenceClaimed,productionEntrySelected}` 全为 `false`；5 条固化缺口逐项写明「红不是通过」「删除保护不得绕过」「既有 CLI 红按裁定保留」「保守拒绝不改生产语义」「分类不构成 C1–C4 准入」。

### O5 验证结果（如实记录）

| 验证 | 结果 |
|---|---|
| `funnel-trial` 单文件串行 | **29/29、fail=0** |
| 分类器注入回归 | **12/12、fail=0** |
| 审计注入回归单文件 | 19 项 / 18 通过，唯一失败为既有 CLI 红 |
| 基线日志 `--inventory` | `needs-evidence`；4 环境 / 1 CLI / 2 登记竞争 / **4 诊断不足**；`testsPassed=false` |
| 修复后日志 `--inventory` | `classified`；8 环境 / 1 CLI、`unexplainedFailures=[]`；**`testsPassed=false`** |
| 默认并发全量（修复后） | **1854 项 / 1845 通过 / 9 失败**（新增 13 项全通过，登记竞争 2 项消失） |
| 两个漂移文件串行复跑 | **36/36、fail=0**，确认剩余 9 项不是用例本身缺陷 |
| 真实 `p2-consistency-audit --audit` | **24 项 / 23 通过**，唯一红 `no-production-source-changes`（既有未提交 `src/`）；`checkList 163/163` |
| `npm run check` / `git diff --check` | exit 0 / 干净 |

全量计数在 `PROJECT_PLAN.md` 最终同步前采集；文档同步后以定向回归 **31 项 / 30 通过**（唯一既有 CLI 红）、真实 `--audit` 24/23 与 IDE 诊断 0 条复核，未引入新失败。剩余 9 项红全部为环境删除保护（8 项）与既有审计 CLI 红（1 项），**不是通过**、不得从计划中删除；本批未提交 Git、未改判定规则、未通过改断言绕过删除保护。

### O6 结论、限制与下一批

* **已闭合**：全局 patch 残留、finally 掩盖原错误、墙钟容差脆弱、失败诊断不足、以及「约 10 项红」无法机器核对这五个问题。
* **未改变**：`admitted=false`（不构成 C2 准入）、C1–C4 未取得、`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、ROLLOUT 不实施、生产 `src/` 零接线；6 条待授权/越界缺口仍由台账与门禁固化。
* **本批限制**：分类器只解析 `node --test` spec reporter 日志；`SAFE_DELETE_BULK_CONFIRM_REQUIRED` 是 IDE turn 级保护，串行复跑全绿不能证明并发全量已通过；分类是解释而非验收，任何 `classified` 都不等价于测试通过。
* **当前口径注记**：本段「下一批」为 O 批当时历史事实。2026-11-18 后续批次在无需新增授权边界内先完成了 `M-P2-SOURCE-CHANGE-BASELINE-01` 未提交生产源码变更的只读归因；当前状态以本文件顶部「当前」段与 P 专章为准，真实 unit 授权、6 条待授权/越界缺口与生产入口不接线的结论至今不变。
* **下一批**：生产入口仍不接线。剩余缺口（`admitted=true` 实机、`unit-retained` / `ActiveState=failed` / 换代混淆实机分支、C1–C4、生产接线）均需用户**另行明确授权**并同时批准相应隔离边界变更；在此之前不预演越界 unit 操作。

## M-P2-NATIVE-EVIDENCE-REVIEWER-CLOSURE-01：window / adapter 专用复核器与 4 类 runner 全覆盖（2026-11-17）

> 证据等级：**只读复核**，不新增任何实机证据、不创建 unit、不改生产 `src/`、不写配置、不碰 Git。本批把上一批台账登记的 `reviewerGaps` 归零，使 4 类 native 实机证据都能被逐目录独立重算。`deploymentReady=false`、不升格 C1–C4、生产入口未接线。

### N1 边界与承接

M6 已把「补齐 window / adapter 专用只读复核器」列为下一批的无需新增授权目标。本批一次性完成两个复核器、接入统一台账、补注入回归与门禁，构成完整闭环。历史证据目录一律只读，不修改任何既有 `report.json` 或私有证据文件。

两个执行器的报告结构差异决定复核器不能通用：

| runner | 私有目录 | 自报形态 | 关键生产证据 |
|---|---|---|---|
| `native-startup-window-real-check` | `r/` | `verification` 10 项 + `abortResult` | `r/native-startup-abort-result.json`、`r/native-startup-abort-worker.quota.json`、`r/launch-*.json`、`r/ledger.json`；`frozen-window-expired` |
| `native-startup-adapter-real-unit-check` | `s/` | **无 `verification` 对象**，仅 `status` + 9 个阶段 | `s/launch-owner.json`、`s/launch-status.json`、`s/ledger.json`、`s/native-startup-abort-worker.quota.json`；`startup-abort-submission-only` |

### N2 两个复核器设计

| 项目 | `native-startup-window-evidence-check.cjs`（20 项） | `native-startup-adapter-evidence-check.cjs`（19 项） |
|---|---|---|
| CLI | 默认 `--plan`；唯一读盘模式 `--verify <绝对路径>`；`--run`/`--fix`/多余参数 `OPTIONS_REFUSED` | 同左 |
| 副作用 | 无 `fs.write*`/`mkdir`/`unlink`/`rename`/`chmod`/`rm`；唯一外部命令只读 `systemctl --user show <unit>` | 同左 |
| 账本重算 | 1 次 `--collect` 创建、1 次 `--help`、**恰好 1 次身份绑定 cleanup stop 且目标只能等于本 run unit**、0 条禁用命令、所有 show 目标必须是本 run unit | 同左 |
| 核心独立判定 | `W=S+51000` 且 `frozenAt >= deadlineWall`、`decisionClockAt >= frozenAt`、`windowExpiredAtFreeze/Finish=true`、`withinWindow=false`、`stopSubmitted=false`、`quotaClaimed=false`；`wait-past-51s-upper-bound` 的 `waitMs>=52000` 且 `elapsedMs>51000`；窗口内 quota 声明与 `r/native-startup-abort-worker.quota.json` 交叉；闭包后 `WORKER_STARTUP_ABORT_PERMIT_INVALID` | 因无自报 `verification`，要求 9 个生产阶段全部 `verified`；`s/` 私有文件的 `launchId` / `generationId` / `invocationId` / `unit` / `deploymentReady=false` 与报告逐项交叉；`production-abort-submit.stopped=false`；独立退出观察 5 项全真 |
| 自证防护 | 自报 10 项 `verification` 与 `actionQuota` 只作被比对对象，必须与重算逐项吻合 | 自报 `status` 与 `actionQuota` 只作被比对对象，且所有阶段必须已验证 |
| 准入 | `admitted`/`controllerAdmitted` 任一为真即 `status=refused`；`deploymentReady=false`、`c1c4EvidenceClaimed` 不得为真 | 同左 |

两者都检查真实身份与两次快照一致性、unit 命名隔离、终态 `not-found` 与 cgroup 空、只读 live unit 缺席、证据 0700/0600。

### N3 真实证据复核结果

| 证据目录 | 复核结论 |
|---|---|
| `startup-window-real-aad7074a94ff89e7d78f576bfbc90974` | **verified 20/20、exit 0**；重算 `S=1794757821239`、`deadlineWall=S+51000`、`frozenAt=1794757873494 >= deadlineWall`；`frozen-window-expired`、`stops=[本 run unit]`、`singleBoundStop=true`、`privateEvidenceCrossChecked=true` |
| `startup-adapter-real-6a9edf472a230d7c28eaa468b55a1a1d` | **verified 19/19、exit 0**；9 个生产阶段全 verified，`launchId`/`generationId`/`invocationId` 与 `s/` 私有文件一致，`singleBoundStop=true`、`privateRegistryCrossChecked=true` |
| `startup-adapter-real-adba1340ac3a9960fa20baf2becb2bf9` | **unverified 5/19**（自报也是 `unverified`）；缺 `s/native-startup-abort-worker.quota.json`、`production-startup-identity` 阶段未验证、仅 7 个阶段。如实呈现，不修补、不升格 |

### N4 台账收敛与实际修改

| 文件 | 改动 |
|---|---|
| `scripts/native-startup-window-evidence-check.cjs` | 新增。`plan()` / `verify()` / `recomputeQuota()` / `defaultProbeUnit()`；20 项检查；`Object.freeze(report)` |
| `scripts/native-startup-adapter-evidence-check.cjs` | 新增。19 项检查；`VERIFIED_STAGES` 9 个；私有 registry/quota/launch 交叉 |
| `test/native-startup-window-evidence-check.test.cjs` | 新增 11 项全注入回归：plan/CLI、完整 20/20、第二次 stop 或缺 stop、决策仍在窗口内/错误冻结结果、abort stop 提交/自报篡改/闭包跳过、准入宣称、C1–C4/部署就绪/存活 unit/cgroup、缺证据/权限/非法目录、零写入与硬拒绝 argv、`recomputeQuota` 纯函数 |
| `test/native-startup-adapter-evidence-check.test.cjs` | 新增 11 项：plan/CLI、完整 19/19、自报漏计 stop、阶段未验证/私有 generation 不符、真实 abort stop/身份伪造/退出观察失败、准入宣称、C1–C4/终态 failed/权限、缺私有文件、零写入与纯函数 |
| `scripts/native-evidence-inventory-check.cjs` | `KNOWN` 中 window / adapter 的 `reviewer` 由 `null` 改为对应脚本；`DEFAULT_REVIEWERS` 从 2 项扩到 4 项 |
| `test/native-evidence-inventory-check.test.cjs` | 断言改为 4 类全有复核器、`reviewerGaps=[]`、`reviewUnavailable=0`、`selfReportedVerifiedWithoutReviewer=0`，并同步覆盖计数 |
| `package.json` | `check` 清单增加 2 个脚本，160 → 162 |
| `scripts/p2-consistency-audit.cjs` | `REVIEW_SCRIPTS` 14 → 16；新增第 23 项 `native-reviewer-closure-gates`（5 个契约：4 类全接线、window 复核器契约、adapter 复核器契约、禁宣称准入、注入回归） |
| `test/p2-consistency-audit.test.cjs` | 检查项 22 → 23、`REVIEW_SCRIPTS` 14 → 16，新增注入回归使第 23 项门禁的 5 个契约各自可被构造为失败 |
| `docs/COMMANDS.md` | 登记两个新命令与 20/19 项检查；审计 22 → 23 项；末尾状态段写明 `reviewerGaps` 归零 |
| `PROJECT_PLAN.md` | 当前状态、本专章、M6 口径注记、开发日志 |

**台账重新盘点结果**：`status=verified`、13/13、exit 0、`consistencyStatus=discrepancies-found`；`totalRuns=10`、`selfReportedVerified=5`、`independentlyVerified` **2 → 4**、`selfReportedVerifiedButReviewFailed=1`、`selfReportedVerifiedWithoutReviewer` **2 → 0**、`reviewUnavailable` **3 → 0**、`quotaDiscrepancies=3`、`reviewerGaps=[]`。按 kind：三角色 1 个独立复核通过、absent-target 1 个、window 1 个、adapter 1 个（另一个历史失败 run 如实 unverified）。差异仍如实保留，未被绿状态掩盖。

### N5 验证结果（如实记录）

| 项目 | 结果 |
|---|---|
| 两个新复核器注入回归 | **22/22、fail=0**（window 11 + adapter 11） |
| 统一台账注入回归 | **12/12、fail=0** |
| 局部集中回归（6 个相关文件） | **79 项 / 78 通过 / 1 失败**，唯一失败为既有 `p2-consistency-audit` CLI 红 |
| 真实证据 `--verify` | window **20/20**、adapter verified **19/19**、adapter 历史失败 run 如实 `unverified 5/19` |
| 真实 state root `--inventory` | **verified 13/13、exit 0、`reviewerGaps=[]`、`reviewUnavailable=0`** |
| `npm run check` / `git diff --check` / IDE 诊断 | exit0 / exit0 / 0 条 |
| `p2-consistency-audit --audit` | **23 项 / 22 通过、ready=false**；`checkList 162/162`、0 missing / 0 stale / 0 unregistered / 0 modeMismatch / 0 overclaim / 0 brokenLink；`native-reviewer-closure-gates` 通过；唯一红仍为未提交 `src/` 改动 |
| 默认并发全量 `npm test`（约 477s） | **1841 项 / 1831 通过 / 10 失败**：7 项 `funnel-trial` external window / phase journal、1 项 `worker-control-registration` A44、1 项 `worker-prototype` 长串行墙钟漂移，1 项 CLI 既有红 |
| 漂移文件单文件 / 定向复跑 | `funnel-trial` **29/29**、`worker-prototype` **7/7**、`worker-control-registration` 定向 A44 **3/3**，合计 **39/39、fail=0**；本批未改这些文件或生产 `src/` |

### N6 结论、限制与下一批

* **已闭合**：4 类 native runner 全部具备专用只读复核器，`reviewerGaps` 归零、`reviewUnavailable=0`，覆盖矩阵从「2 个目录可逐目录重算」提升到「10 个目录全部可逐目录重算」；其中 4 个 `verified` 通过、其余历史失败/自证不一致目录如实呈现。
* **未改变**：`admitted=false`（不构成 C2 准入）、C1–C4 未取得、`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、ROLLOUT 不实施、生产 `src/` 零接线；6 条待授权/越界缺口仍由台账与门禁固化；历史证据目录一律未修改。
* **本批限制**：两个复核器只接受各自 runner 的固定证据结构；`live-unit-absent` 是当前只读快照，不证明历史上从未残留；`ntr-80248cc57562` 的自报不一致属于历史执行器缺陷，本批只如实记录、不修补历史数据；`consistencyStatus=discrepancies-found` 是发现，不是台账失败。
* **当前口径注记**：本段「下一批」是 N 批当时的历史事实。2026-11-17 后续批次在无需新增授权的边界内先完成了 `M-P2-TEST-FLUCTUATION-CLOSURE-01` 全量测试漂移治理；当前状态以本文件顶部「当前」段与 O 专章为准，真实 unit 授权、6 条待授权/越界缺口与生产入口不接线的结论至今不变。
* **下一批**：生产入口仍不接线。剩余缺口（`admitted=true` 实机、`unit-retained` / `ActiveState=failed` / 换代混淆实机分支、C1–C4、生产接线）均需用户**另行明确授权**并同时批准相应的隔离边界变更；在此之前不预演越界 unit 操作，也不以只读文档收敛制造工作。

## M-P2-NATIVE-EVIDENCE-INVENTORY-01：全量 native 实机证据的只读统一台账与缺口机器化（2026-11-17）

> 证据等级：**只读盘点**，不新增任何实机证据、不创建 unit、不改生产 `src/`、不写配置、不碰 Git。本批把「哪些证据真的被独立复核过、哪些只是执行器自报、哪些分支仍无实机证据」从文字约定变成机器可核对的清单。`deploymentReady=false`、不升格 C1–C4、生产入口未接线。

### M1 边界与动机

L6 规定 C1–C4 / 准入 / 其余失败分支的实机取证仍需用户另行明确授权，生产入口不批准。本批因此选择无需新增授权、但性质不同于前两批的完整闭环：前两批各自复核了**一个**证据目录，本批复核**整个证据集**。

只读盘点暴露了三个此前未被集中呈现的事实：

| 事实 | 只读证据 |
|---|---|
| 证据目录远多于已复核目录 | state root 下有 **10 个** `report.evidence` 属于已知 native runner 的目录，其中 5 个自报 `verified`；此前只有 `ntr-b8af98bff9b6` 与 `startup-absent-target-real-c86511bc…` 做过独立复核 |
| 存在自报 `verified` 但独立复核不通过的目录 | `ntr-80248cc57562` 自报 `verified`、`actionQuotaOk=true`、`stopTargets: []`、`perUnit: {}`，但 122 条命令里实际有 2 次 E2 stop；三角色复核器判定 **18/19**，仅 `report-self-claim-consistent` 失败 |
| 两类 runner 完全没有专用复核器 | `native-startup-window-real-check`、`native-startup-adapter-real-unit-check` 有 `verified` 实机证据，但无独立复核器；另有 3 个历史失败 run 目录 |

这些正是 J 批「自证自话」缺陷在证据集层面的延续：若只看最后一次绿运行，就会误以为全部证据都可信。因此本批的验收目标是**如实呈现差异**，而不是把台账伪装成全绿。

### M2 `scripts/native-evidence-inventory-check.cjs` 设计

| 项目 | 约束 |
|---|---|
| CLI | 无参数 / `--plan` 只读输出计划且不读任何证据；唯一读盘模式 `--inventory <绝对路径>`；`--run`、`--fix`、缺目录、多余参数一律 `OPTIONS_REFUSED` exit 2 |
| 副作用 | 无 `fs.write*`/`mkdir`/`unlink`/`rename`/`chmod`/`rm`；唯一外部命令是 `systemctl --user show <unit> -p LoadState -p ActiveState --no-pager`（只读）；`command`、`probeUnit`、`reviewers`、`now` 全部可注入 |
| 识别 | 按 `report.evidence` 精确匹配 4 类已知 runner，不按目录名硬编码；未知目录计入 `ignoredDirectories`，不伪造结论 |
| 账本重算 | `recomputeLedger()` 从每个 `report.commands` 重算 `systemd-run` 创建数（含所有 `--unit=` 目标）、`--help` 数、`show` 数、`stop` 目标、禁用命令数；`compareQuota()` 与 `actionQuota` 的两种历史口径（`stopCalls`/`stopTargets`/`systemdRunCalls`/`forbiddenCommands` 与 `stopTargets`/`perUnit`/`forbidden`/`allowStop`/`overQuota`）逐项交叉，集合比较与顺序无关 |
| 复核器复用 | `DEFAULT_REVIEWERS` 直接 `require` 并调用 `native-product-triple-evidence-check.cjs` 与 `native-startup-absent-target-evidence-check.cjs` 的 `verify()`；无专用复核器的 runner 记为 `review.status='unavailable'` 并进入 `reviewerGaps` |
| 口径语义 | `status` 只表示**台账自身可信**（13 项检查全通过）；`consistencyStatus`、`runs[].quotaDiscrepancies`、`runs[].review` 与 `coverage` 负责如实列出差异；`admitted`/`controllerAdmitted` 任一为真即 `refused` |

**13 项检查**：`state-root-valid`、`evidence-directories-discovered`、`known-runners-only`、`every-run-readable`（每个 run 必须有可重算的命令账本）、`isolated-unit-names`（所有 unit 引用匹配隔离前缀且不含 3 个业务 unit）、`quota-recomputed-for-all-runs`、`verified-runs-have-reviewer-or-gap`、`no-admission-claimed`、`no-c1c4-claimed`、`deployment-ready-false`、`terminal-units-absent`（早期启动即拒绝、无 unit 的 run 不因此误判）、`evidence-permissions`（0700/0600）、`gaps-explicit`。

**6 条固化缺口**：`admitted-true-real-run`（需授权）、`unit-retained-real-branch`（越界）、`active-state-failed-real-branch`（越界）、`generation-confusion-real-branch`（越界）、`c1-c4-evidence`（未取得）、`production-entry-wiring`（未接线）。

### M3 真实 state root 的全量盘点结果

```
node scripts/native-evidence-inventory-check.cjs --inventory \
  /home/cat/.local/state/localbridge-linux
```

| 项目 | 结果 |
|---|---|
| 台账 | `status=verified`、**13/13 全通过**、exit 0、`consistencyStatus=discrepancies-found`；`ignoredDirectories=143` |
| 覆盖 | `totalRuns=10`、`selfReportedVerified=5`、`independentlyVerified=2`、`selfReportedVerifiedButReviewFailed=1`、`selfReportedVerifiedWithoutReviewer=2`、`reviewUnavailable=3`、`quotaDiscrepancies=3` |
| 按 kind | 三角色 6 个（1 个独立复核通过）、absent-target 1 个（1 个通过）、window 1 个（无复核器）、adapter 2 个（无复核器、1 个账本差异） |
| `reviewerGaps` | `native-startup-adapter-real-unit-check`、`native-startup-window-real-check` |
| 账本差异目录 | `ntr-2074c410bc17`、`ntr-80248cc57562`（均自报 `stopTargets: []` 而账本有 2 次 stop）、`startup-adapter-real-adba1340ac3a9960fa20baf2becb2bf9`（自报 `systemdRunCalls=2` 而账本为 1） |
| 终态与权限 | 所有实际存在的 unit 当前 `LoadState=not-found`；全部 run 目录 0700 / `report.json` 0600 |

**可引用口径修正**：只有 `ntr-b8af98bff9b6`（三角色 19/19）与 `startup-absent-target-real-c86511bc…`（absent-target 20/20）具备完整独立复核；`ntr-80248cc57562` 虽自报 `verified`，但复核 18/19 且命令账本漏计 2 次 stop，**不得作为已复核证据引用**。本批不修改任何历史证据目录（用户数据与既有证据只读）。

### M4 实际修改与登记

| 文件 | 改动 |
|---|---|
| `scripts/native-evidence-inventory-check.cjs` | 新增。`plan()` / `inventory()` / `recomputeLedger()` / `compareQuota()` / `defaultProbeUnit()`；`KNOWN`（4 类 runner）、`DEFAULT_REVIEWERS`（复用 2 个已有复核器）、`GAPS`（6 条）；输出 `runs`、`coverage.byKind`、`reviewerGaps`、`consistencyStatus` |
| `test/native-evidence-inventory-check.test.cjs` | 新增 12 项全注入回归：plan 与 CLI 门禁、完整 13/13 台账、账本重算不信任自报、自报 verified 但复核失败、准入/C1–C4/部署就绪/业务 unit 宣称、缺账本/存活 unit/权限放宽、非法或空 state root、零写入与硬拒绝 argv、复核器抛错、`recomputeLedger`/`compareQuota` 纯函数 |
| `package.json` | `check` 清单增加新脚本，159 → 160 |
| `scripts/p2-consistency-audit.cjs` | `REVIEW_SCRIPTS` 13 → 14；新增第 22 项 `native-evidence-inventory-gates`（plan-only、无写、账本重算、复核器复用、禁宣称准入/C1–C4、缺口显式、注入回归共 7 个契约） |
| `test/p2-consistency-audit.test.cjs` | 检查项 21 → 22、`REVIEW_SCRIPTS` 13 → 14，新增注入回归使第 22 项门禁的 7 个契约各自可被构造为失败 |
| `docs/COMMANDS.md` | 登记统一台账命令与 `status`/`consistencyStatus` 语义；审计 21 → 22 项；末尾状态段写明哪些证据可引用、哪些缺口仍待授权 |
| `PROJECT_PLAN.md` | 当前状态、本专章、L6 口径注记、开发日志 |

### M5 验证结果（如实记录）

| 项目 | 结果 |
|---|---|
| `test/native-evidence-inventory-check.test.cjs` | **12/12、fail=0** |
| 局部集中回归（台账 + 审计 + 两个已有复核器） | **56 项 / 55 通过 / 1 失败**，唯一失败为既有 `p2-consistency-audit` CLI 红 |
| 真实 state root `--inventory` | **verified、13/13、exit 0、`consistencyStatus=discrepancies-found`、10 个 run** |
| `npm run check` / `git diff --check` / IDE 诊断 | exit0 / exit0 / 0 条 |
| `p2-consistency-audit --audit` | **22 项 / 21 通过、ready=false**；`checkList 160/160`、0 missing / 0 stale / 0 unregistered / 0 modeMismatch / 0 overclaim / 0 brokenLink；`native-evidence-inventory-gates` 通过；唯一红仍为未提交 `src/` 改动 |
| 默认并发全量 `npm test`（约 478s） | **1818 项 / 1807 通过 / 11 失败**：7 项 `funnel-trial` external window / phase journal、1 项 `worker-terminal` E2 stop、1 项 `worker-native-product` command revocation、1 项 `worker-prototype` 长串行墙钟漂移，1 项 CLI 既有红 |
| 漂移文件单文件复跑 | `funnel-trial` **29/29**、`worker-native-product` **11/11**、`worker-prototype` **7/7**、`worker-terminal` 单文件 240s 内完成 32/33（0 失败、1 项因超时未完成）并定向复跑 E2 用例 **1/1**，合计 **48/48、fail=0**；本批未改这些文件或生产 `src/` |

### M6 结论、限制与下一批

* **已闭合**：项目首次具备「全部 native 实机证据 → 账本重算 → 独立复核覆盖 → 缺口清单」的只读总览；发现并如实登记了此前未被集中呈现的自报不一致与复核器空白，且由第 22 项审计门禁机器固化。
* **已明确**：`reviewerGaps` 中的两类 runner 仍缺专用独立复核器；这是**已登记的缺口**，不是本批遗漏的验收项。补齐它们可作为后续无需新增授权的独立批次。
* **未改变**：`admitted=false`（不构成 C2 准入）、C1–C4 未取得、`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、ROLLOUT 不实施、生产 `src/` 零接线；历史证据目录一律未被修改。
* **本批限制**：台账只识别 4 类已知 `report.evidence`；`terminal-units-absent` 是当前只读快照，不证明历史上从未残留；无专用复核器的证据只做通用不变量重算，未做深度语义复核；`consistencyStatus=discrepancies-found` 是**发现**，不是台账失败。
* **下一批**：优先补齐 `native-startup-window-real-check` 与 `native-startup-adapter-real-unit-check` 的专用只读复核器，使 `reviewerGaps` 归零并把覆盖矩阵收敛为可逐目录重算；此工作仍需零真实 unit、零新增授权。C1–C4 / 准入 / 越界失败分支的实机取证则仍需用户**另行明确授权**并批准隔离边界变更。
* **当前口径注记（2026-11-17）**：`M-P2-NATIVE-EVIDENCE-REVIEWER-CLOSURE-01` 已完成上述两项复核器并接入台账，真实盘点 `reviewerGaps=[]`、`reviewUnavailable=0`、`independentlyVerified` 由 2 升至 4（新增 window 20/20 与 adapter verified 19/19）；本段其余发现（自报不一致、6 条待授权缺口、结论边界）不变。详见上方专章。

## M-P2-NATIVE-STARTUP-ABSENT-TARGET-EVIDENCE-01：窗口内 absent-target 实机证据的独立只读复核（2026-11-17）

> 证据等级：**只读复核**，不新增任何真实 unit 证据。本批读取上一批已落盘的私有证据并**独立重算**，用于消除该执行器的自证缺口。`deploymentReady=false`、不升格 C1–C4、生产入口未接线。

### L1 边界与动机

上一批 K6 规定：C1–C4 / 准入 / 其余失败分支的实机取证仍需用户另行明确授权，生产入口不批准。本批因此选择**无需新增授权**的完整工程闭环：不创建 unit、不改生产 `src/`、不写配置、不碰 Git，只读取 `~/.local/state/localbridge-linux/startup-absent-target-real-<id>/` 下已存在的证据。

动机是一个具体缺陷：上一批的 `report.verification`（13 项）、`report.actionQuota` 与 `report.status` 全部由 `native-startup-absent-target-real-check.cjs` 自己生成并判定；J 批已证明三角色执行器曾自报 `verified` 却把 2 次真实 `stop` 漏计成 `stopTargets: []`。执行器既生成证据又判定证据，这类「自报遗漏」只能由独立重算发现。本批把同一方法论应用到最新的实机证据。

### L2 `scripts/native-startup-absent-target-evidence-check.cjs` 设计

| 项目 | 约束 |
|---|---|
| CLI | 无参数 / `--plan` 只读输出计划且不读任何证据；唯一读盘模式 `--verify <绝对路径>`；`--run`、`--fix`、缺目录、多余参数一律 `OPTIONS_REFUSED` exit 2 |
| 副作用 | 无 `fs.write*`/`mkdir`/`unlink`/`rename`/`chmod`/`rm`；唯一外部命令是 `systemctl --user show <unit> -p LoadState -p ActiveState --no-pager`（只读），且只针对报告中的 1 个 unit |
| 输入 | `report.json`、`report.commands`、`report.stages`、`report.realIdentity`、`report.firstObservation`、`report.identityAtAbort`、`report.window`、`report.abortResult`、`report.cleanup`，以及 `r/native-startup-abort-result.json`、`release.json`、`role.json`；不拼接任意文件名 |
| 不信任 | 完全不采用 `report.verification`、`report.actionQuota`、`report.status` 作为结论；它们只作为**被比对对象** |

**20 项独立检查**：`directory-valid`、`evidence-files-present`、`report-shape`、`unit-name-isolated`、`real-identity-observed`、`identity-snapshots-consistent`、`window-is-safety-cap`、`collect-observed-before-abort`、`startup-identity-absent`、`frozen-result-file`、`decision-inside-window`、`zero-stop-quota-recomputed`、`idempotent-post-closure`、`terminal-state-and-cgroup`、`cleanup-not-submitted`、`admission-not-claimed`、`report-self-claim-consistent`、`live-unit-absent`、`no-production-promotion`、`evidence-permissions`。

关键判定：① `recomputeQuota()` 从 `report.commands` 重算，要求恰好 1 次 `systemd-run --unit=<本 run unit>` 且带 `--collect`、1 次 `--help`、**0 次 stop**、0 条禁用命令、所有 `show` 目标必须是本 run unit，并额外检查同一 argv 内不能夹带第二个 `--unit=`；② 私有 `native-startup-abort-result.json` 的 `frozenAt` / `decisionClockAt` 必须落在 `[S, W)`，且与 `report.abortResult` 逐项吻合；③ `release-role-and-wait-collect` 必须先于 `production-startup-identity-after-collect`、后者先于 `absent-target-abort-freeze`；④ `admitted` / `controllerAdmitted` 任一为真即 `status=refused`；⑤ 自报 13 项必须与重算配额逐项吻合，否则 `selfClaimConsistent=false`。

### L3 上一批真实证据的独立复核结果

```
node scripts/native-startup-absent-target-evidence-check.cjs --verify \
  ~/.local/state/localbridge-linux/startup-absent-target-real-c86511bcfb9dea4da6de616172d797cb
```

| 项目 | 结果 |
|---|---|
| 结论 | `status=verified`、**20/20 全通过**、exit 0、`selfClaimConsistent=true`、`privateEvidenceCrossChecked=true` |
| 重算身份 | `lb-sa-absent-c86511bc….service`；InvocationID `fb0a1a7f…`、MainPID `327765`、ControlGroup `/user.slice/user-1000.slice/user@1000.service/…`；`Requires=-.slice basic.target` 与生产白名单一致 |
| 重算窗口 | `S=1794820839293`、`deadlineWall=S+51000`；`frozenAt=1794820839607`、`decisionClockAt=1794820839644`，均严格早于 `deadlineWall` |
| 重算配额 | `systemdRun=1`、`help=1`、`shows=7`、`stops=[]`、`forbidden=0`、`zeroStop=true` |
| 重算冻结 | `frozen-identity-unverified`、`stopSubmitted=false`、`cleanupVerified=false`、`unverifiedTargets=1`、`withinWindow=true`、`admitted=false` |
| 只读终态 | 该 unit 当前 `LoadState=not-found`；`report.json` 0600、`r/` 0700、私有证据 0600 |
| 口径 | `admissionClaimed=false`、`c1c4EvidenceClaimed=false`、`deploymentReady=false`、`readOnly=true`、`productionUnitsChanged=false` |

这一结果把上一批的 `verified` 从「执行器自报」升级为「可独立重算复核」，且不改变其证据等级。

### L4 实际修改与登记

| 文件 | 改动 |
|---|---|
| `scripts/native-startup-absent-target-evidence-check.cjs` | 新增。`plan()` / `verify()` / `recomputeQuota()` / `defaultProbeUnit()`；注入点 `command`、`probeUnit`、`now`；路径必须为绝对、规范化、非 `..`、真实目录且非符号链接；`Object.freeze(report)`；`admitted=true` 直接 `refused` |
| `test/native-startup-absent-target-evidence-check.test.cjs` | 新增 14 项：plan 只读声明、CLI 门禁、完整证据 20/20、自报零 stop 但账本有 stop（复现 J 批缺陷形态）、自报 flag / status 被篡改、identity 非 absent / 快照不符 / collect 未验证、错误冻结结果 / 私有文件不符 / 决策越窗、准入被宣称、未知 stop 目标 / 禁用命令 / 缺 `--collect` / 夹带第二个 unit、终态残留 / 存活 unit / 紧急清理、缺文件 / 权限放宽 / 生产升格、零写入与硬拒绝 argv、非法目录、`recomputeQuota` 纯函数 |
| `package.json` | `check` 清单增加新脚本，158 → 159 |
| `scripts/p2-consistency-audit.cjs` | `REVIEW_SCRIPTS` 12 → 13；新增第 21 项 `startup-absent-target-evidence-gates`（默认 plan-only、无写操作、零 stop 配额从 `report.commands` 重算、私有证据交叉、准入与 C1–C4 不得宣称、注入回归）；新门禁的 `no-writes` 正则同时能捕获 `fs.writeFile` / `fs.mkdir` 等完整方法名 |
| `test/p2-consistency-audit.test.cjs` | 检查项 20 → 21、`REVIEW_SCRIPTS` 12 → 13，新增注入回归使第 21 项门禁的 6 个契约各自可被构造为失败 |
| `docs/COMMANDS.md` | 登记新命令的 20 项检查与无写模式；审计项数 20 → 21；末尾状态段补充两类证据各有独立复核器 |
| `PROJECT_PLAN.md` | 当前状态、本专章、K6 口径注记、开发日志 |

### L5 验证结果（如实记录）

| 项目 | 结果 |
|---|---|
| `test/native-startup-absent-target-evidence-check.test.cjs` | **14/14、fail=0** |
| 局部集中回归（复核器 + 上一批执行器 + 三角色复核器 + 审计） | **57 项 / 56 通过 / 1 失败**，唯一失败为既有 `p2-consistency-audit` CLI 红 |
| 对上一批真实证据 `--verify` | **verified、20/20、exit 0、`selfClaimConsistent=true`** |
| 默认并发全量 `npm test`（约 504s） | **1805 项 / 1794 通过 / 11 失败**：7 项 `funnel-trial` external window / phase journal、1 项 `worker-control-registration` PR2、1 项 `worker-terminal` E2 expired、1 项 `worker-prototype` 长串行墙钟漂移，1 项 CLI 既有红 |
| 漂移文件单文件复跑 | `funnel-trial` **29/29**、`worker-terminal` **33/33**、`worker-prototype` **7/7**、`worker-control-registration` 定向 PR2 **1/1**，合计 **70/70、fail=0**；本批未改这些文件或生产 `src/` |
| `npm run check` / `git diff --check` / IDE 诊断 | exit0 / exit0 / 0 条 |
| `p2-consistency-audit --audit` | **21 项 / 20 通过、ready=false**；`checkList 159/159`、0 missing / 0 stale / 0 unregistered / 0 modeMismatch / 0 overclaim / 0 brokenLink；`startup-absent-target-evidence-gates` 通过；唯一红仍为未提交 `src/` 改动 |

### L6 结论、限制与下一批

* **已闭合**：窗口内 `frozen-identity-unverified` 的实机证据不再依赖执行器自证；自报 13 项与独立重算的零 stop 配额逐项交叉比对，且能捕获「自报零 stop 但账本有 stop」这类上一批真实发生过的缺陷形态。
* **未改变**：单 unit 隔离运行证据等级、`admitted=false`（不构成 C2 准入）、C1–C4 未取得、`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、ROLLOUT 不实施、生产 `src/` 零接线。
* **本批限制**：复核器只接受固定文件名与固定结构，不校验 systemd 历史 journal（unit 已 `--collect` 回收）；`live-unit-absent` 是当前只读快照，不能证明历史上从未残留；复核对象是上一批单一证据目录；复核只提升可复核性，不新增实机分支。
* **下一批**：生产入口仍不接线。要把隔离形态推进为 C1–C4 或取得 `unit-retained` / `ActiveState=failed` / 换代混淆的实机证据，仍需用户**另行明确授权**并同时批准相应的隔离边界变更；在此之前不预演越界 unit 操作，也不以只读文档收敛制造工作。
* **当前口径注记（2026-11-17）**：`M-P2-NATIVE-EVIDENCE-INVENTORY-01` 已对全部 10 个 native 实机证据目录做只读盘点，确认本批证据的独立复核仍为 20/20，但发现另一个自报 `verified` 的三角色目录 `ntr-80248cc57562` 仅 18/19 且漏计 2 次 stop，故只有本目录与 `ntr-b8af98bff9b6` 可作为已独立复核证据引用；其余结论不变。详见上方专章。

## M-P2-NATIVE-STARTUP-ABSENT-TARGET-REAL-01：窗口内 frozen-identity-unverified 的隔离实机取证（2026-11-16）

> 证据等级：**一个隔离 UUID transient user unit 上的真实 systemd 取证**（systemd 245 / hybrid cgroup）+ 14 项全注入回归。补上启动期失败矩阵中唯一能在既有硬约束内合法实机取得的分支；不是三角色产品组合、不是 C1–C4、不是准入结论；`deploymentReady=false`，生产入口未接线。

### K1 授权落点与只读边界复核

用户「我同意授权，请你规划并执行下一批任务」对应 J6 的三项待授权方向。逐条只读复核后：

| J6 方向 | 只读复核结论 | 本批处理 |
|---|---|---|
| 包含准入的运行 | `createNativeProduct()` 无准入参数；`src/worker-terminal.cjs` 的 `summary()` 硬编码 `admitted: false, deploymentReady: false, evidence: native ? 'native-adapter-local-unaccepted' : 'local-injected-only'`；`src/worker-terminal-review.cjs` 的 `summary` schema 以 `admitted: z.literal(false)` / `verified: z.literal(false)` 封死；`src/worker-launch.cjs` 中的 `admitted:true` 属于另一套注入启动驱动器，与隔离链无关 | **不可达**，不改生产 `src/` 伪造 |
| `unit-retained` / `ActiveState=failed` 实机 | 需去掉 `--collect`、改 `RemainAfterExit` / `Restart` / `CollectMode`，或执行 `reset-failed` | **越界**，不构造、不伪造；已有全注入回归覆盖 |
| 换代混淆并发 manager | 需同一 unit 名二次提交并让旧 binding 与新 InvocationID 共存 | **越界**，同上 |

按「被阻塞时推进独立任务」，本批转向同一隔离边界内**更保守**且此前只有注入回归的缺口：窗口内 `frozen-identity-unverified`。构造条件已只读确认：`registerStartupAbortTarget()` 只需 unit 名与 `generationId`，不要求 unit 仍存在；`startupIdentity()` 对 `not-found` 返回 `absent:true`（`src/worker-systemd.cjs:348-354`）；`executeStartupAbort()` 因而把该行记为 `frozen-identity-unverified`、零 stop、`cleanupVerified=false`（`src/worker-native-startup-abort.cjs:182-183`）。

### K2 `scripts/native-startup-absent-target-real-check.cjs` 设计

| 项目 | 约束 |
|---|---|
| CLI | 无参数 / `--plan` 只读输出计划；`--run` 需 `LOCALBRIDGE_STARTUP_ABSENT_TARGET_REAL_ACK=I_AUTHORIZE_ISOLATED_STARTUP_ABSENT_TARGET_CHECK` 且先过 7 项只读预检；`--help` 输出用法，未知参数 `ABSENT_TARGET_OPTIONS_REFUSED` exit 2 |
| 隔离 | 恰好 1 个 `lb-sa-absent-<uuid>.service`，`--user --quiet --collect`，`Type=exec` / `Restart=no` / `UMask=0077` / `NoNewPrivileges=yes` / `Nice=10` / `RuntimeMaxSec=45`；私有 0700 目录与 0600 文件；不碰业务 unit、持久 unit、公网、linger、Git |
| 真实身份 | 活跃期观察真实 `InvocationID` / `MainPID` / `ControlGroup` / `Requires`，且 `Requires` 只含生产白名单三项 |
| unit 回收 | 合成角色写 `role.json` 后轮询私有 `release.json`，收到信号 `process.exit(0)`；`--collect` 由 manager 自然 GC，**不删除 `--collect`、不 `reset-failed`、不改 `CollectMode`/`Restart`、不二次同名提交** |
| 生产证据 | `startupIdentity()` 在回收后真实返回 `absent:true`；`executeStartupAbort()` 在 `W = S + 51000` 内冻结；二次调用返回同一冻结对象；`native-startup-abort-result.json` 落盘 |
| 判定矩阵 | 13 项 `verification` 全真才 `verified`；`finally` 按**最终**命令账本重算 `actionQuota`，任何身份绑定紧急收尾 stop 都会使 `noEmergencyCleanup=false` 并把结论降级 |
| 准入边界 | `plan().admissionBoundary` 声明 `admittedTrueUnreachable=true` / `failedBranchesOutOfScope=true`；`threeRoleProductAuthorized=false`、`c1c4EvidenceClaimed=false`、`deploymentReady=false` |

### K3 第 1 次（也是最终）实机结果

```
LOCALBRIDGE_STARTUP_ABSENT_TARGET_REAL_ACK=I_AUTHORIZE_ISOLATED_STARTUP_ABSENT_TARGET_CHECK \
  node scripts/native-startup-absent-target-real-check.cjs --run
```

| 项目 | 结果 |
|---|---|
| 结论 | `status=verified`、exit 0、8 阶段全 `verified`、13 项 `verification` 全真、`elapsedMs=886` |
| unit | `lb-sa-absent-c86511bcfb9dea4da6de616172d797cb.service` |
| 活跃身份 | InvocationID `fb0a1a7ff8de4bc1a9c84b8928ab88b0`、MainPID `327765`、ControlGroup `/user.slice/user-1000.slice/user@1000.service/…`、`Requires=-.slice basic.target` |
| 窗口 | `S=1794820839293`、`deadlineWall=S+51000`、`isSafetyCap=true`、`windowExpiredAtFreeze=false`、`withinWindow=true` |
| 回收与身份 | `release.json` 私有信号 → `LoadState=not-found`；`startupIdentity()` 返回 `absent:true` / `snapshotsMatch=true` / `startup-unit-absent` |
| 冻结结果 | `frozen-identity-unverified`、`stopSubmitted=false`、`cleanupVerified=false`、`evidencePersisted=true`、`unverifiedTargets=1`、`identityVerified=false`、`quotaClaimed=false`；二次调用同一结果 |
| 动作配额 | 1 次 `systemd-run` 创建、1 次只读 `--help`、**0 次 stop**、0 条禁用命令；`cleanup={stopSubmitted:false, reason:'NO_STOP_REQUIRED'}` |
| 清理复核 | 终态 `not-found`；同前缀 unit / transient 文件 / 原 PID `327765` / cgroup 目录全部缺席；三个业务 unit 前后只读快照一致（两个 `loaded/inactive/MainPID=0`、一个 `not-found/inactive`）；证据目录 0700、`report.json` 与 `r/` 内证据 0600 |

### K4 实际修改与登记

| 文件 | 改动 |
|---|---|
| `scripts/native-startup-absent-target-real-check.cjs` | 新增。修复初稿 4 处缺陷：严格模式未声明 `life` 的 `ReferenceError`；收集判定对真实 `MainPID` 空值形态过严；`finally` 未重算配额导致紧急 stop 可被漏计；活跃观察失败时缺首次快照作身份绑定收尾依据。补 `identityAtAbort` / `firstObservation` / `report.cleanup` / `noEmergencyCleanup` 与 `admissionBoundary` |
| `test/native-startup-absent-target-real-check.test.cjs` | 新增 14 项全注入回归：plan 边界、role source、无 ACK、preflight 拒绝、CLI 门禁、完整 verified 路径（零 stop、结果文件、权限）、never-active / 未知 Requires / never-collected 失败清理、identity 非 absent、abort 触及 stop 被拒、cgroup populated、创建失败、show 解析 |
| `package.json` | `check` 清单增加新脚本，157 → 158 |
| `scripts/p2-consistency-audit.cjs` | `REVIEW_SCRIPTS` 11 → 12；新增第 19 项 `startup-absent-target-gates`（8 个契约标记）与第 20 项 `native-admission-boundary-gates`（5 个契约标记，静态锁定生产 `summary()` / review schema / 执行器 `allowStop:false` / 当前段准入否定 / 失败分支禁止项） |
| `test/p2-consistency-audit.test.cjs` | 检查项 18 → 20、`REVIEW_SCRIPTS` 11 → 12，新增注入回归使两项新门禁各自可被构造为失败 |
| `docs/COMMANDS.md` | 登记新命令的 ACK、零 stop 与边界；审计 18 → 20 项；末尾状态段补充本批结论 |
| `PROJECT_PLAN.md` | 当前状态、本专章、J6 口径注记、开发日志 |

### K5 验证结果（如实记录）

| 项目 | 结果 |
|---|---|
| 新脚本全注入测试 | **14/14、fail=0** |
| 相关 6 文件串行局部回归 | **93 项 / 92 通过 / 1 失败**，唯一失败为既有 `p2-consistency-audit` CLI 红 |
| `npm run check` / `git diff --check` / IDE 诊断 | exit0 / exit0 / 0 条 |
| `p2-consistency-audit --audit` | **20 项 / 19 通过**，`checkList 158/158`、0 missing / 0 stale / 0 unregistered / 0 modeMismatch / 0 overclaim / 0 brokenLink；两项新门禁全绿；唯一红仍为未提交 `src/` 改动 |
| `npm test` 默认并发全量（约 464s） | **1790 项 / 1778 通过 / 12 失败**：7 项 `funnel-trial` external window、2 项 `worker-control-registration`、1 项 `worker-native-startup`、1 项 `worker-registration-adoption`、1 项 `worker-prototype` 长串行墙钟/时序漂移，1 项 CLI 既有红 |
| 漂移文件单文件复跑 | `funnel-trial` **29/29**、`worker-native-startup` **20/20**、`worker-registration-adoption` **13/13**、`worker-prototype` **7/7**、`worker-control-registration` 定向 `PR1: proof-downgrade` **1/1**；`worker-control-registration` 单独串行 240s 内仅完成 69 项（67 通过 / 1 项固有抖动 / 其余未完成），按既有裁定保留，本批未改该文件或生产 `src/` |
| 串行 `--test-concurrency=1` 全量复跑 | 900s 预算内只完成 861 项（799 通过 / 12 失败 / 50 cancelled），被 `timeout` 终止，**不作为有效全量结论**；已改用默认并发全量取得上表有效结果 |

### K6 结论、限制与下一批

* **已闭合**：启动期失败矩阵中「窗口内目标已被 `--collect` 回收」这一分支从纯注入升级为真实 systemd 证据；同一 run 内观察到真实活跃身份、真实 GC、生产 `startupIdentity()` 的 absent 返回与零 stop 冻结，且 `finally` 重算账本消除了「紧急清理被漏计」的自证缺口。
* **已固化**：「`admitted=true` 在隔离形态不可达」与「`unit-retained` / `failed` / 换代混淆实机构造越界」由第 20 项只读审计门禁机器复核，不再只靠文字约定；注入替换生产 `summary()`、放宽 review schema 或在当前段宣称准入都会使门禁失败。
* **未改变**：`admitted=false` 不构成 C2 准入结论、C1–C4 未取得、`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、ROLLOUT 不实施、生产 `src/` 零接线。
* **本批限制**：单 unit 合成 `Type=exec` 角色；证据是单个 run 的当前只读快照，不证明历史 journal；未覆盖 `unit-retained` / `ActiveState=failed` / 换代混淆的实机形态，也未做三角色组合或准入。
* **下一批**：生产入口仍不接线。要把隔离形态推进为 C1–C4 或取得上述失败分支的实机证据，仍需用户**另行明确授权**并同时批准相应的隔离边界变更；在此之前不预演越界 unit 操作，也不以只读文档收敛制造工作。
* **当前口径注记（2026-11-17）**：本批证据目录已由 `M-P2-NATIVE-STARTUP-ABSENT-TARGET-EVIDENCE-01` 的独立只读复核器重算，`verified`、20/20、`selfClaimConsistent=true`；复核只提升可复核性，不改变本段证据等级、准入否定与生产未接线的结论。详见上方专章。

## M-P2-NATIVE-PRODUCT-TRIPLE-EVIDENCE-01：真实证据的独立只读复核（2026-11-16）

> 证据等级：**只读复核**，不新增任何真实 unit 证据。本批读取上一批已落盘的私有证据并**独立重算**，用于消除「执行器自证自话」。`deploymentReady=false`、不升格 C1–C4、生产入口未接线。

### J1 边界与动机

上一批 I7 规定：包含准入的运行、并发/失败分支实机取证均需另行授权，生产接线不批准。本批因此选择**无需新增授权**的完整工程闭环：不创建 unit、不改生产 `src/`、不写配置、不碰 Git，只读取 `~/.local/state/localbridge-linux/ntr-<id>/` 下已存在的证据。

动机是一个具体缺陷：上一批第 5 次真实运行自报 `status=verified`、九项 `verification` 全 true，但 `actionQuota.stopTargets` 为空——生产 unit 名 `localbridge-<role>-v2-<uuid>.service` 不以 `lb-realpair-` 开头，E2 的 2 次 `stopTerminal` 提交被漏计。执行器既生成证据又判定证据，这类「自报遗漏」只能由独立重算发现。

### J2 `scripts/native-product-triple-evidence-check.cjs` 设计

| 项目 | 约束 |
|---|---|
| CLI | 无参数 / `--plan` 只读输出计划且不读任何证据；唯一读盘模式 `--verify <绝对路径>`；`--run`、`--fix`、缺目录、多余参数一律 `OPTIONS_REFUSED` exit 2 |
| 副作用 | 无 `fs.write*`/`mkdir`/`unlink`/`rename`/`chmod`；唯一外部命令是 `systemctl --user show <unit> -p LoadState -p ActiveState --no-pager`（只读），且只针对报告中的 3 个 unit |
| 输入 | `report.json`、`report.commands`、`report.stages/terminal-observation`，以及 `r/` 下 5 份固定文件：`native-startup-result.json`、`native-product-v1.json`、`native-registration-result.json`、`native-worker-readiness.json`、`terminal-closed-v1.json`；不拼接任意文件名 |
| 不信任 | 完全不采用 `report.verification`、`report.actionQuota`、`report.status` 作为结论；它们只作为**被比对对象** |

**19 项独立检查**：`directory-valid`、`evidence-files-present`、`report-shape`、`three-units-allocated`、`identity-three-distinct`、`identity-snapshots-consistent`、`guard-notify`、`startup-verified`、`registration-verified`、`product-manifest`、`worker-readiness`、`terminal-closed`、`admission-not-claimed`、`action-quota-recomputed`、`report-self-claim-consistent`、`terminal-observation`、`live-units-absent`、`no-production-promotion`、`evidence-permissions`。

关键判定：① 配额从 `report.commands` 重算，要求恰好 2 次 `stop`（controller、worker 各 1），guard 不出现，每 unit ≤1、目标必须属于账本 3 个 unit、0 条禁用命令；② `report.terminal.terminal` 与 `r/terminal-closed-v1.json` 的 `executionId`/`eventId`/`requestHash` 必须一致；③ `native-product-v1.json` 的 3 个 generations 必须与账本一致；④ `admitted`、`controllerAdmitted` 任一为真即 `status=refused`；⑤ 自报九项与重算配额必须逐项吻合，否则 `selfClaimConsistent=false`。

### J3 第 6 次真实证据的独立复核结果

```
node scripts/native-product-triple-evidence-check.cjs --verify ~/.local/state/localbridge-linux/ntr-b8af98bff9b6
```

| 项目 | 结果 |
|---|---|
| 结论 | `status=verified`、**19/19 全通过**、exit 0、`selfClaimConsistent=true` |
| 重算身份 | 3 个 unit 名互异；InvocationID `4ceda807…` / `81dda78f…` / `28ad24f3…`；MainPID `231898` / `231934` / `231952` |
| 重算配额 | controller、worker 各 1 次 `stop`，`perUnit` 各 1，`forbidden=0`、`overQuota=false`、guard 未被停止 |
| 重算终止 | `readyObserved=true`、`verified=true`、`released=true`、`admitted=false`、`evidence=native-adapter-local-unaccepted` |
| 只读终态 | 三个 unit 当前 `LoadState=not-found`；证据 `report.json` 0600、`r/` 0700、3 份核心证据 0600 |
| 口径 | `admissionClaimed=false`、`c1c4EvidenceClaimed=false`、`deploymentReady=false`、`readOnly=true`、`productionUnitsChanged=false` |

这一结果把上一批的 `verified` 从「执行器自报」升级为「可独立重算复核」，且不改变其证据等级。

### J4 实际修改与登记

| 文件 | 改动 |
|---|---|
| `scripts/native-product-triple-evidence-check.cjs` | 新增。`plan()` / `verify()` / `recomputeQuota()` / `defaultProbeUnits()`，`Object.freeze(report)`；注入点 `command`、`probeUnits`、`now`；路径必须为绝对、规范化、非 `..`、真实目录且非符号链接 |
| `test/native-product-triple-evidence-check.test.cjs` | 新增 13 项：plan 只读声明、CLI 门禁、完整证据 19/19、自报漏计 2 次 stop（复现第 5 次缺陷）、自报九项被篡改、身份重复 / guard 类型错 / generations 不符、startup / registration / readiness / terminal 未验证、`admitted=true` 被 `refused`、重复或未知 stop 目标与禁用命令、终态残留与存活 unit、缺文件 / 权限放宽 / `allowStop=true`、零写入与硬拒绝 argv、`recomputeQuota` 纯函数 |
| `package.json` | `check` 清单增加新脚本的 `node --check` |
| `scripts/p2-consistency-audit.cjs` | `REVIEW_SCRIPTS` 10 → 11；新增第 18 项 `triple-evidence-gates`（默认 plan-only、无写操作、配额重算自 `report.commands`、准入与 C1–C4 不得宣称、私有证据交叉、注入回归） |
| `test/p2-consistency-audit.test.cjs` | 检查项 17 → 18、`REVIEW_SCRIPTS` 10 → 11 |
| `docs/COMMANDS.md` | 登记新命令的 19 项检查与无写模式；审计项数 17 → 18 |

### J5 验证结果（如实记录）

| 项目 | 结果 |
|---|---|
| `test/native-product-triple-evidence-check.test.cjs` | **13/13、fail=0** |
| 局部集中回归（复核器 + 审计） | **27 项 / 26 通过 / 1 失败**，唯一失败为既有 `p2-consistency-audit` CLI 红 |
| 对第 6 次真实证据 `--verify` | **verified、19/19、exit 0** |
| 串行全量 `npm test`（约 455s） | **1775 项 / 1765 通过 / 10 失败**：7 项 `funnel-trial` external window、1 项 `worker-control-registration`、1 项 `worker-prototype` 长串行墙钟漂移，1 项 CLI 既有红 |
| 漂移 3 文件串行复跑 | **172/172、fail=0**；`worker-control-registration` 再单独复跑两次各偶发 1 项不同失败（A33 / root replacement），属该文件固有墙钟抖动，本批未改 `src/` 或该测试，按既有裁定保留 |
| `npm run check` / `git diff --check` / IDE 诊断 | exit0 / exit0 / 0 条 |
| `p2-consistency-audit --audit` | **17/18、ready=false**；`checkList 157/157`、0 missing / 0 stale、0 unregistered / 0 modeMismatch / 0 overclaim / 0 brokenLink；`triple-evidence-gates` 通过；唯一红仍为未提交 `src/` 改动 |

### J6 结论、限制与下一批

* **已闭合**：真实三角色运行的证据不再依赖执行器自证；自报与独立重算交叉比对，且能捕获上一批真实发生过的配额漏计。
* **未改变**：3 个真实 unit 的隔离运行证据等级、`admitted=false`（不构成 C2 准入）、C1–C4 未取得、`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、ROLLOUT 不实施、生产 `src/` 零接线。
* **本批限制**：复核器只接受固定文件名与固定结构，不校验 systemd 历史 journal（unit 已 `--collect` 回收）；`live-units-absent` 是当前只读快照，不能证明历史上从未残留；复核对象是上一批第 6 次运行的单一证据目录。
* **下一批**：生产入口仍不接线。若要把隔离形态推进为 C1–C4 或补齐并发 / 换代 / `unit-retained` 的实机分支，仍需用户**另行明确授权**包含准入的运行与相应实机取证，并保持硬约束不变。在此之前不预演更多真实 unit、不以只读文档收敛制造工作。
* **当前口径注记（2026-11-16）**：本批之后已按用户授权完成 `M-P2-NATIVE-STARTUP-ABSENT-TARGET-REAL-01` 的窗口内 `frozen-identity-unverified` 单 unit 实机取证；J6 所述「包含准入的运行」经只读复核确认在 `createNativeProduct()` 隔离形态下不可达，其余失败分支的实机构造越界，两者均已固化为审计第 20 项门禁。本段其余结论不变，详见上方专章。

## M-P2-NATIVE-PRODUCT-TRIPLE-REAL-02：真实三角色原生产品组合的隔离运行与执行器缺陷修复（2026-11-16）

> 证据等级：**三个真实 transient user unit 上的原生产品组合运行**（systemd 245 / hybrid cgroup）+ 全注入回归。这是项目首次在真实 `systemd` 环境跑通 `createNativeProduct()` 的完整链路（提交 → 绑定 → 登记 → READY → E2 → 终止 → 回收）。它**不是**生产上线、**不是** C1–C4 完整证据、**不是**准入结论；`deploymentReady=false`，生产入口未接线。

### I1 授权与批次边界

用户「我同意点名执行」并给出确切命令。本批把授权严格用在「一次隔离真实三角色运行」上：3 个 `localbridge-<role>-v2-<uuid>.service` 私有 transient unit，`allowStop=false`，不建持久 unit、不写 `~/.config/systemd/user`、不碰业务 unit、不做公网/Git 操作。生产 `src/` 本批**零改动**。

### I2 首次真实运行的失败序列（4 次，逐次定位）

| 次数 | 结果 | `failureStage` / 码 | 根因 | 真实 unit 数 |
|---|---|---|---|---|
| 1 | `startup-refused-before-submit` | `WORKER_NATIVE_PRODUCT_UNVERIFIED` | driver 未以 `nativeProduct:true`+`stagedGuardPolicy:true` 创建，`isNativeProductDriver()` 的 WeakMap 未登记 | **0**（零提交） |
| 2 | `startup-refused-before-submit` | `failureStage=preflight`、`UNVERIFIED` | 未写 `registry.directory/prototype.json`，`worker-native-startup.check()` 每步重读即 ENOENT | **0** |
| 3 | `startup-failed-cleanup-unverified` | `failureStage=entry-worker` | 私有 run 目录名过长，`worker.sock` 达 **113 字节** > Linux `sun_path` **107** 上限，worker 无法 listen，1.5 秒后退出 | 1 提交、0 残留 |
| 4 | `unverified` | `WORKER_TRIPLE_IDENTITY_UNVERIFIED` | 我的身份判定要求 `active/running`，而 native guard 在 E2 READY 前按设计处于 `activating/start`（standby），生产 verifier 明确允许该相位 | 3（E2 已形成并正常关闭） |

第 3 次与第 4 次的 journal / 证据分别确认：`WORKER_NATIVE_ENTRY_REFUSED`（worker 进程 exit 1）、`native-worker-entered.json` 已写入 pid、`guard.activeState=activating`。**四次失败均无残留 unit、无业务影响**；前三次零 stop，第四次 3 unit 全部回收且 E2 已 `closed`。

修复后的第 5 次运行已 `verified`、exit 0，但审查报告时发现 `actionQuota.stopTargets` 为空——生产 unit 名是 `localbridge-<role>-v2-<uuid>.service`，不以 `lb-realpair-` 开头，因此 E2 的 2 次身份绑定 `stop` 被漏计。这属于**证据完整性缺陷**（会把「2 次合法 stop」误报成「零 stop」），故修正为按账本真实 unit 名统计，并做第 6 次运行作为最终证据。

### I3 修复清单（7 项，全部在隔离脚本内）

| # | 缺陷 | 修复 |
|---|---|---|
| 1 | driver 未注册为 native product driver | `nativeProduct:true` + `stagedGuardPolicy:true`（工厂要求两者同时出现），`allowStop` 仍 `false` |
| 2 | 缺 `prototype.json` | 按 `workspaces.json` v2 兼容格式写入，含 `prototype.mode=isolated-worker-v1` 与 `deadline`；授权指纹改为由 `loadPrototype()` **规范化后**的 workspace 计算，避免字段集差异 |
| 3 | run 目录过长 | 改为 `ntr-<12 hex>`；创建阶段静态校验 5 个 socket 路径 ≤107 字节，超限即 `SOCKET_PATH_TOO_LONG` |
| 4 | guard standby 被拒 | 允许 `activating/start`（仅 guard），并记录 `identitySnapshots` 原始快照与 `identityFailure` |
| 5 | 失败分支不读账本 | 无论成败都读 ledger 填充 `report.units`，`finally` 才能按身份回收可能已分配的 unit |
| 6 | 零提交被误报 `cleanup-unverified` | 新增 `submission{unitCommands,abortPermitArmed,allocatedRoles}` 与 `startup-refused-before-submit` 状态 |
| 7 | 配额漏计真实 `stop` | `actionQuota(commands, known)` 以账本真实 unit 名为准，前缀仅作回退 |

同时把 `groupsEmpty` / `noResidualPids` 改为**必须建立在已核实身份之上**，防止空观察集合虚假通过。

### I4 最终真实运行证据（`status=verified`、exit 0）

| 项目 | 观测值 |
|---|---|
| unit / 角色 | `localbridge-worker-v2-b9f47386….service`、`localbridge-controller-v2-fad038ea….service`、`localbridge-guard-v2-c892b421….service`，三者 `state=bound` |
| 身份（两次 `show` 一致） | InvocationID `4ceda807…` / `81dda78f…` / `28ad24f3…`；MainPID `231898` / `231934` / `231952`；ControlGroup 三者互不嵌套 |
| 类型与相位 | worker/controller `Type=exec`、`NotifyAccess=none`、`active/running`；guard `Type=notify`、`NotifyAccess=main`、`activating/start`（standby，符合生产 verifier） |
| 启动登记 | `native-startup-result.json`：`status=verified`、`attempted=[worker,controller,guard]`、`queueAcknowledged` 三项 true、`bound` 三项 true、`startupRegisteredVerified=true`、`registrationId=d09caf3a…` |
| 产品清单 | `native-product-v1.json`：3 个 generations、`contextHash`/`launchHash`、`transportDirectory`、`cleanupMs=60000` |
| E2 终止链 | `terminal-finish-v1.json`（stop 前）→ `terminal-result-v1.json` → `terminal-closed-v1.json`：`notifyAttempted=true`、`readyObserved=true`、`controllerExitVerified=true`、`workerExitVerified=true`、`guardExitVerified=true`、`verified=true`、`released=true` |
| 准入 | `admitted=false`、`deploymentReady=false`、`evidence=native-adapter-local-unaccepted`——隔离运行**按设计不申请准入**，不得读作 C2 结论 |
| 动作配额 | 2 次 `systemctl --user --no-block stop`（controller、worker 各 1 次），`perUnit` 各 1、`overQuota=false`、`forbidden=0`、`allowStop=false`、`emergencyCleanup=false` |
| 验证矩阵 | `preflightPassed / threeUnitsAllocated / identityVerified / e2Formed / terminalClosed / unitsCollected / groupsEmpty / noResidualPids / actionQuotaOk` **九项全 true** |

### I5 隔离与清理复核

| 项目 | 结果 |
|---|---|
| 同族 unit / transient 文件 | 均无（`localbridge-*-v2-` 前缀） |
| 角色进程 / cgroup 目录 | 231898 / 231934 / 231952 全部不存在；三个 `…/localbridge-*-v2-….service` 目录全部 absent |
| MCP 端口 | 运行后立即关闭（`ss` 无监听） |
| 业务 unit | `localbridge.service` `loaded/inactive`、`localbridge-tailscaled.service` `loaded/inactive`、`localbridge-worker-lab.service` `not-found/inactive`，前后一致 |
| 证据权限 | run 根、`r/`、`transport/`、`ws/`、`jobs/` 均 0700；40 个证据文件全部 0600 |

### I6 验证结果（如实记录）

| 项目 | 结果 |
|---|---|
| `test/native-product-triple-real-check.test.cjs` | **15/15、fail=0** |
| 局部集中回归（执行器 + 审计） | **29 项 / 28 通过 / 1 失败**，唯一失败为既有 `p2-consistency-audit` CLI 红 |
| `npm run check` / `git diff --check` | exit0 / exit0 |
| `p2-consistency-audit --audit` | **16/17**；`checkList 156/156`、0 missing / 0 stale、0 unregistered / 0 modeMismatch / 0 overclaim / 0 brokenLink；`native-product-triple-real-gates` 通过；唯一红仍为未提交 `src/` 改动 |

### I7 结论与限制

* **已取得**：真实三 unit 的独立身份（C1 形态）、guard `READY=1` 的独立观察（C2 的一半）、E2 完整终止链与三角色退出验证（C3/C4 形态）、真实失败路径下「零 unit 提交」与「1 unit 提交后零 stop 干净回收」两种情形的现场证据。
* **不宣称**：`admitted=false` 使本次不构成 C2 准入结论；单次隔离运行不等于 C1–C4 全部达成；未测并发 manager、换代混淆、`unit-retained`/`ActiveState=failed` 的实机分支；等待与相位依赖本机时序。
* **未改**：`allowStop=false`、E2 授权模型、51 秒窗口、原 `T`、生产 `src/`、普通 Jobs 默认、`lb` 入口、`deploymentReady=false`、ROLLOUT/P3。
* **下一批**：生产入口仍不接线；若要把本形态推进为 C1–C4，需要另行授权**包含准入**的运行与并发/失败分支取证，并保持硬约束不变。本批不把隔离证据升格。
* **2026-11-16 口径更新（仅追加）**：随后的 `M-P2-NATIVE-PRODUCT-TRIPLE-EVIDENCE-01` 在「零真实 unit、零新增授权」边界内补上了独立只读复核器，并使本批第 6 次真实证据通过 19/19 独立重算（`selfClaimConsistent=true`）。这消除了「执行器自证自话」缺口，**不改变** `admitted=false`、C1–C4 未取得与生产未接线的事实；本条「下一批」按批次时间点保留，当前结论以新专章 J6 为准。

## M-P2-NATIVE-PRODUCT-TRIPLE-REAL-01：三角色真实组合执行器与安全评审（2026-11-16）

> 证据等级：**执行器工程 + 全注入回归 + 只读源码评审**。本批**未创建、未启动、未停止任何真实 systemd unit**，`--run` 全流程仅由注入的 `productFactory` / `driverFactory` 驱动。真实三角色组合运行仍待一次点名 ACK。此批**不产生 C1–C4 证据**，`deploymentReady=false`；生产入口未接线。

### H1 授权与裁定变更（范围严格受限）

用户 2026-11-16「我批准，请你规划下一任务并执行」。该批准针对上一批 G7 的唯一决策点。本批将其落实为**范围受限**的裁定变更，并保持原有工程纪律：

| 项目 | 变更后 | 仍不批准 |
|---|---|---|
| `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` | 由 BLOCKED 缩小为「仅批准**一次**隔离真实三角色运行」 | 生产入口接线、默认启用、持久 unit、`[Install]` |
| 停止权限 | 启动期只走**单次、身份绑定** authority；E2 走原 `stopTerminal()` permit | `allowStop=true`、裸 PID kill、按裸名批量停止、扩大停止权限 |
| 证据等级 | 真实运行若通过，才可登记为「真实产品组合」候选 | C1–C4 不得由注入证据升格；不得用 M3 合成证据顶替 |
| 时间基准 | 原 `T` 不变；Native Terminal 51 秒窗口不拆分、不延长 | 拆分窗口、以启动期安全帽顶替 Native Terminal 窗口 |
| 阶段 | `M-P2-NATIVE-01` 仍未完成 | ROLLOUT、P3 提前、普通 Jobs 默认改变 |

### H2 生产事实核对（只读）

| 核对项 | 结论 |
|---|---|
| `createNativeProduct()` 默认 | `startupAbort = true`；`onAbortPermit` 在首次真实提交前 armed；失败路径已调用 `executeStartupAbort({ registry, driver, permit, reason: 'startup-failed' })` |
| driver 默认 | `startupAbortAdapter = false` → `executeStartupAbort()` 内 `adapter=false`，角色记为 `frozen-no-adapter`，零 stop；这正是原 BLOCKED 的实质 |
| 生产入口 | `src/server.cjs` / `scripts/lb` / 默认 bridge 均不选择 `createNativeProduct`；注释与审计门禁 `startup-abort-production-unarmed` 一致 |
| 成功交接 | `releaseStartupAbort(abortPermit, 'startup-verified')` 后必须 `assertStartupHandoff(abortPermit)`，严格早于 `prepareNativeTerminalExecution()`；E2 形成前启动期 authority 已关闭 |
| P1 六条现状 | 第 1 条「三 unit active 而 E2 未形成」窗口仍存在，但**首次具备**「已授权、合法、有界」的收尾路径（需显式 `startupAbortAdapter: true`）；第 2–5 条未变；第 6 条 Native Terminal 窗口仍不覆盖启动全程，本批不改变该事实 |

### H3 安全评审（P2 预演清单复核）

| 维度 | 本批执行器约束 |
|---|---|
| unit 数量与命名 | 恰好 3 个 `lb-realpair-<uuid>-<role>.service`，`--collect`、`Restart=no`、`KillMode=control-group`、`SendSIGKILL=yes`、`UMask=0077`、`NoNewPrivileges=yes`；guard `Type=notify`/`NotifyAccess=main`，其余 `Type=exec`/`NotifyAccess=none` |
| 身份 | 每角色两次 `show` 快照 + `/proc` 二次确认；`InvocationID` / `MainPID` 三重互异；guard notify 未接受即拒绝 |
| 私有状态 | 单个 700 run 目录，`r/` 与 `transport/` 均 700，全部证据 600；ready transport 先构建并校验 |
| 动作配额 | `allowStop=false`；启动期 authority 单次且 `wx` 原子占用；E2 `stopTerminal` 独立 permit；每 unit 停止类命令 ≤1（`actionQuota.perUnit`） |
| 收尾矩阵 | 启动失败 → `startupAbort.cleanupVerified`；E2 阶段失败 → `createLocalProductSession()` 内部 `discardPrepared()` 兜底；成功 → `session.stop('stop')` 返回 `phase='closed'`；任何不确定保持 `unverified` |
| 失败回退 | 身份不匹配不停止；已记录 stop 不重放；终态 `not-found` + cgroup 目录消失 + 原 PID 缺席三证齐备才判回收 |
| 证据等级 | `c1c4EvidenceClaimed:false`；只有真实 `--run` 且九项全真才可作为候选，不自动升格 |
| 禁止项 | 裸 PID kill、`pkill`、`daemon-reload`、`enable/disable`、`linger`、`set-property`、`reset-failed`、`scripts/lb start\|stop\|restart\|panic`、固定名 unit、公网 / Tailscale Funnel / Cloudflare、业务 unit 写操作、Git 操作、ROLLOUT、P3 |

### H4 执行器设计与判定矩阵

`scripts/native-product-triple-real-check.cjs` 只做「编排 + 取证 + 收尾 + 判定」，组合本身通过 `productFactory` 注入（生产默认 `createNativeProduct`）。阶段：只读预检 → 私有 run 目录与 ready transport → registry/driver（`startupAbortAdapter:true`、`allowStop:false`）→ `product.start()` → 三角色身份 → 组合观察 → `session.stop('stop')` → 终态三证 → 九项矩阵 → 私有 `report.json`。

`verification` 九项：`preflightPassed` / `threeUnitsAllocated` / `identityVerified` / `e2Formed` / `terminalClosed` / `unitsCollected` / `groupsEmpty` / `noResidualPids` / `actionQuotaOk`，全真才 `verified`。

### H5 静态门禁与登记

审计新增第 17 项 `native-product-triple-real-gates`：ACK 门禁、三 unit 上限与 `lb-realpair-` 前缀、`startupAbortAdapter:true` + `allowStop:false` 且无 `allowStop:true`、`productionEntrySelected:false` / `c1c4EvidenceClaimed:false`、八项矩阵键与 `Object.values(...).every(Boolean)`、测试侧 `INJECTED_ARGV_REFUSED` + `productFactory` + `probePid`。`REVIEW_SCRIPTS` 9→10、`checkList` 155→156、`docs/COMMANDS.md` 同步。

### H6 验证结果（如实记录）

| 项目 | 结果 |
|---|---|
| `test/native-product-triple-real-check.test.cjs` | **13/13、fail=0** |
| 局部集中回归 | **27 项 / 26 通过 / 1 失败**（唯一失败为既有 `p2-consistency-audit` CLI 红） |
| `npm run check` / `git diff --check` | exit0 / exit0 |
| `p2-consistency-audit --audit` | **16/17、ready=false**；`checkList 156/156`、0 missing / 0 stale、0 unregistered / 0 modeMismatch / 0 overclaim / 0 brokenLink；唯一红仍为未提交 `src/` 改动 |

### H7 遗留、限制与下一次授权

* **本批未做**：真实三角色 `--run`（未创建任何 unit）、C1–C4 真实证据、生产入口接线、E2 之外的新停止权限。
* **执行器限制**：编排逻辑由全注入回归覆盖，但 `createNativeProduct` 在本机 systemd 245 / hybrid cgroup 下的真实可用性、私有 socket 与 loopback MCP 端口、三角色 READY 时序均未在真实环境验证；首次 `--run` 可能暴露真实缺陷，需按阶段核对并保留 `RuntimeMaxUSec` 兜底。
* **下一次授权（唯一）**：点名执行一次
  `LOCALBRIDGE_NATIVE_PRODUCT_TRIPLE_REAL_ACK=I_AUTHORIZE_ISOLATED_NATIVE_PRODUCT_TRIPLE_REAL_CHECK node scripts/native-product-triple-real-check.cjs --run`
  该命令将创建恰好 3 个真实 transient unit 并启用启动期停止动作；执行前仍会跑 7 项只读预检、业务 unit 前后快照与身份绑定，执行后要求三 unit `not-found` + cgroup 目录消失 + 原 PID 缺席。未获该点名 ACK 前不运行。
* **2026-11-16 口径更新（仅追加）**：用户随后「同意点名执行」并执行该命令。首轮暴露 4 个执行器缺陷（driver 未注册、缺 `prototype.json`、socket 路径超 107 字节、guard standby 被拒），修复后第四次运行 `status=verified`、exit 0，三个真实 unit 全部回收、E2 `closed`、`readyObserved=true`、`admitted=false`（隔离不申请准入）。本条「未获 ACK 前不运行」按批次时间点保留，当前结果以 `M-P2-NATIVE-PRODUCT-TRIPLE-REAL-02` 专章为准。
* **不改变**：`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、`M-P2-ROLLOUT-01` 不实施。

## M-P2-NATIVE-STARTUP-WINDOW-REAL-01：51 秒上界实机取证与 BLOCKED 准入复核（2026-11-15）

> 证据等级：**单个隔离 UUID transient user unit 的真实 systemd 取证**（systemd 245 / hybrid cgroup）+ **只读准入复核**。本批**不是**真实三角色 Native 产品组合实验，**不形成 E2**，**不替代 C1–C4**，**不解除** `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 裁定；`deploymentReady=false`。用户「同意授权」被用于下述隔离实机补证与只读评审，未被解释为对 BLOCKED 裁定的点名解除。

### G1 授权落点与批次边界

前一批 F6 判定：继续推进需要用户新的、明确扩大的授权才能做真实三角色 Native 产品组合，且须先复核 P1 六点门槛与硬约束、做安全评审。用户 2026-11-15 回复「同意授权，执行下一批任务」。本批据此选择**不越过正式 BLOCKED 裁定**的完整闭环：先取得 51 秒窗口上界的实机证据（E6/F6 列出的首要遗留），再用全部既有证据做准入只读复核，把「是否解除 BLOCKED」作为明确结论记录，而不是把隔离实验重命名或直接冲进三角色组合。

| 项目 | 本批做法 |
|---|---|
| 真实 unit | 恰好 1 个 `lb-sa-win-<uuid>.service`，`--collect`、`Type=exec`、`RuntimeMaxSec=75`、`UMask=0077`、`NoNewPrivileges=yes`、`Nice=10`、`Restart=no` |
| 命令配额 | 1 次 `systemd-run --unit=…` 创建、1 次只读 `--help`、1 次 `--user --no-block stop`（清理）、0 条 `kill` / `pkill` / `daemon-reload` / `linger` / `reset-failed` |
| 私有状态 | `~/.local/state/localbridge-linux/startup-window-real-<uuid>/`，目录 0700、role/registry/证据/报告全部 0600 |
| 业务隔离 | 三个业务 unit 仅前后只读 `show` 快照，全部 `unchanged`；不写 `~/.config/systemd/user`、不碰公网/Tailscale/Git |
| 明确不做 | 三角色产品组合、`createNativeProduct()`、E2 offer/claim/lease、READY 准入、生产 `src/` 接线、`allowStop=true`、按裸名批量停止 |

### G2 新增 `scripts/native-startup-window-real-check.cjs` 与实机实测

默认 `--plan`；`--run` 需 `LOCALBRIDGE_STARTUP_WINDOW_REAL_UNIT_ACK=I_AUTHORIZE_ISOLATED_STARTUP_WINDOW_UPPER_BOUND_CHECK` 且通过 7 项只读预检。流程：注册启动期 permit（`untilWall=S+60000`，使 `W=min(untilWall,T,S+51000)=S+51000`）→ 创建 unit → 窗口内完成生产 `startupIdentity()` 双快照、`verifyStartupAbort()` 与一次性 `wx` 配额占用 → **真实等待 52 秒** → `executeStartupAbort()` → 生产 adapter 事后调用 → 身份绑定的单次清理 stop → 终态与 `cgroup.events` 观察。

| 项目 | 实测值 |
|---|---|
| 报告 | `/tmp/lb-window-real-report.json`，`status=verified`、exit 0、9 个阶段全部 `verified`、`elapsedMs=52778` |
| unit / InvocationID / MainPID | `lb-sa-win-aad7074a94ff89e7d78f576bfbc90974.service` / `fac8529de593404a96243c7ea6b01a82` / `128405` |
| ControlGroup / Requires | `/user.slice/user-1000.slice/user@1000.service/lb-sa-win-aad7074a….service` / `-.slice basic.target` |
| 双时钟 | `S=1794757821239`、`T=1794758000987`、`deadlineWall=1794757872239`（**恰好 `S+51000`**）、`frozenAt=1794757873494`（`S+52255`）；`isSafetyCap=true`、`startBudgetMs=45000` |
| 窗口外冻结 | `windowExpiredAtFreeze=true`、`windowExpiredAtFinish=true`、`stopSubmitted=false`、`cleanupVerified=false`、`evidencePersisted=true`、`unverifiedTargets=1`；唯一角色 `frozen-window-expired` / `WORKER_STARTUP_ABORT_WINDOW_EXPIRED` |
| 事后拒绝 | `driver.abortStartupUnit()` → `WORKER_STARTUP_ABORT_PERMIT_INVALID`，`stopSubmitted=false` |
| 清理与终态 | `SUBMIT_NEVER_SENT` 单次 stop、`unit-collected`（`not-found` / `inactive`）、`cgroup.events` 目录已消失（`directoryPresent=false`）、`emergencyCleanup=false` |
| 验证矩阵 | `preflightPassed / windowIsSafetyCap / upperBoundProbed / windowExpiredAtFreeze / noAbortStop / evidenceFrozen / postClosureRefused / unitCollected / cgroupEmpty / cleanupQuota` **十项全 true** |

### G3 实际修改

| 文件 | 改动 |
|---|---|
| `scripts/native-startup-window-real-check.cjs` | 新增。默认 `--plan`；`--run` 的 ACK、7 项只读预检、十项 `verification` 矩阵、`firstObservation` + `cleanupStop(reference)` + `finally` 兜底清理、`Object.freeze(report)` 统一在证据写盘后；六个默认关闭的注入探针（`probeExists / transientNames / wallNow / readUnitFile / driverReadText / driverReaddir`）与 `waitMs / untilWallMs` 供回归，实机默认行为不变 |
| `test/native-startup-window-real-check.test.cjs` | 新增 13 项：plan 隔离声明、unit properties、无 ACK、预检失败、CLI 门禁、全注入成功路径（虚拟双时钟 + JS 替身硬拒绝未登记 argv）、窗口未跨越、deadline 短于安全帽、`populated=1`、未知 `Requires`、窗口内身份准备失败、清理身份换代、创建失败零 stop；成功路径同时校验 `native-startup-abort-result.json` 落盘证据 |
| `scripts/native-startup-adapter-real-unit-check.cjs` | `preflight()` 增加 `unitPrefix = UNIT_PREFIX` 参数（默认不变），让同族隔离脚本复用只读预检而使用自己的 UUID 前缀 |
| `package.json` | `check` 清单增加新脚本的 `node --check` |
| `scripts/p2-consistency-audit.cjs` / `test/p2-consistency-audit.test.cjs` | `REVIEW_SCRIPTS` 8 → 9（登记 `--plan` / `--run`），数量断言同步；检查项仍 16 项 |
| `docs/COMMANDS.md` | 登记新命令的 ACK、窗口公式、冻结口径与「非三角色 / 非 C1–C4」限制 |

### G4 准入只读复核（本批核心结论）

用全部既有证据逐条复核 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 P1 六点门槛：

| # | P1 结论 | 本批复核 | 裁定 |
|---|---|---|---|
| 1 | `createNativeStartup()` 可能已提交三个真实 unit 而 E2 未形成 | 生产 `src/` 零改动，该窗口仍存在；本批只跑一个合成 unit | **仍成立** |
| 2 | `stopTerminal()` 需原 E2 permit | 未变；本批未形成 E2 | **仍成立** |
| 3 | `stop()` 默认 `allowStop=false` 恒拒 | 未变；本批未启用 | **仍成立** |
| 4 | 生产角色无 `gate.json` 自退出，只有被动生命周期 | 未变；本批合成 role 的 `RuntimeMaxSec=75` 是隔离实验属性，不是生产角色 | **仍成立** |
| 5 | M3 合成单角色 GC 不替代生产三角色失败收尾 | 本批新增的是**单 unit 合成 `Type=exec`** 的生产 adapter / 窗口实机证据，仍无三角色 `Type=notify` guard、READY 准入、登记/终止链 | **仍成立** |
| 6 | Native Terminal 51 秒窗口只在 `prepareExecution(native=true)` 构造，不覆盖启动全程 | 生产代码未变；本批实测的 `W=S+51000` 是**启动期 permit 自身**的 `ABSOLUTE_SAFETY_MS` 安全帽，与 P1 第 6 条是两种时间基准（P5「三种时间基准不得混同」），不得互相顶替 | **仍成立** |

P6 禁止项 / 硬约束逐条核对：① 未把三角色组合改称隔离 lab（脚本显式 `threeRoleProductAuthorized=false`）；② 未把 Native Terminal 窗口拆成两段（只实测启动期 permit 自己的安全帽）；③ 未用本机注入 / 单 unit 证据顶替 C1–C4（脚本显式 `c1c4EvidenceClaimed=false`）；④ 未开 `allowStop=true`；⑤ 无裸 PID kill；⑥ 未按裸 unit 名批量停止（单 UUID、单次、四重身份匹配）；⑦ 未扩大停止权限、未临时借用实验 gate 自退出（清理 stop 仅在 `SUBMIT_NEVER_SENT` 且 `Id/LoadState/InvocationID/MainPID` 全匹配时执行）；⑧ 生产 `src/` 零改动、`deploymentReady=false`、`M-P2-NATIVE-01` 与 P3 / ROLLOUT 口径不变。

**复核结论：BLOCKED 维持。** 六条门槛全部仍成立，八条硬约束本批全部遵守。启动期受限失败收尾机制虽有完整工程实现、27+23 项本机注入回归与两批单 unit 实机证据，但**生产代码按设计未接线启动期 adapter**（默认 `startupAbortAdapter=false`，生产 `src/` 全域无 `true` 接线），`executeStartupAbort()` 在真实产品失败路径中拿不到 adapter 时会冻结为 `frozen-no-adapter`，不构成「已授权、合法、有界」的主动收尾；C1–C4 真实产品组合证据仍完全缺失。按 P6「不得通过降低证据等级 / 重命名实验 / 拆分窗口改变结论」，本批的实机证据**不解除** BLOCKED，也不产生 READY 结论。

### G5 验证结果（如实记录）

| 项目 | 结果 |
|---|---|
| `test/native-startup-window-real-check.test.cjs` | **13/13、fail=0** |
| 局部集中回归（窗口脚本 + 审计测试） | **27 项 / 26 通过 / 1 失败**，唯一失败为 `p2-consistency-audit` CLI 既有红色 |
| 串行全量 `npm test`（约 472s） | **1747 项 / 1738 通过 / 9 失败**：7 项 `funnel-trial` external window / phase journal、1 项 `worker-prototype` 长跑墙钟漂移，1 项 CLI 既有红色 |
| 漂移 2 文件单独串行复跑 | **36/36、fail=0** |
| `npm run check` / `git diff --check` / IDE 诊断 | exit0 / exit0 / 0 条 |
| `node scripts/p2-consistency-audit.cjs --audit` | **15/16、ready=false**；`check-list-complete` `covered=155/actual=155`、0 missing / 0 stale、0 unregistered / 0 modeMismatch / 0 brokenLink / 0 overclaim；唯一红色仍为未提交 `src/` 改动 |

按既有裁定如实保留红色：未删检查、未改判定、未提交 Git、未放宽断言、未用改生产逻辑消除长串行负载漂移。

### G6 隔离与清理复核

| 项目 | 结果 |
|---|---|
| 同前缀 unit / transient 文件 | 均无（`lb-sa-win-` 前缀） |
| 真实 unit 进程 / cgroup 目录 | MainPID `128405` 不存在；`/sys/fs/cgroup/systemd/…/lb-sa-win-….service` 不存在 |
| 业务 unit 前后快照 | `localbridge.service` `loaded/inactive`、`localbridge-tailscaled.service` `loaded/inactive`、`localbridge-worker-lab.service` `not-found/inactive`，前后完全一致 |
| 证据目录 | 目录与 `r/` 均 0700；`report.json`、`role.cjs`、`role.json`、`ledger.json`、`launch-owner.json`、`launch-status.json`、`native-startup-abort-result.json`、`native-startup-abort-worker.quota.json` 全部 0600 |
| 动作清单 | 共 10 条命令，全部为 `systemctl --user` 只读查询 / `--help` / 一次本 run unit 的 `--no-block stop` 与一次 `systemd-run --unit=…` 创建 |

### G7 遗留、限制与下一批

* **已闭合**：51 秒启动期窗口上界实机实测（`upperBoundProbed=true`）、窗口到期零启动期 stop 的生产证据、准入只读复核结论。
* **仍未取得**：`unit-retained` / `ActiveState=failed` 的**实机**证据（仅有全注入失败分支）、换代混淆并发 manager、C1–C4 真实三角色产品组合证据、`M-P2-NATIVE-01` 完成条件。本批的单 unit 证据**明确标注**为非 C1–C4。
* **本批限制**：合成 `Type=exec` 单角色、一次成功路径；`RuntimeMaxSec=75` 是实验属性；等待 52 秒是真实墙钟，未测试更长窗口或时钟回拨；准入复核是只读源码/证据核对，不是运行时三角色验证。
* **未改**：51 秒绝对窗口、原 `T`、`allowStop=false`、E2 授权模型、生产 `src/` 启动期 adapter 接线、普通 Jobs 默认、正式 `lb` 入口、`deploymentReady=false`；BLOCKED 与硬约束不变，`M-P2-ROLLOUT-01` 不实施。
* **下一批唯一决策点**：用户是否**明确点名解除** `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 裁定，并单独授权真实三角色 Native 产品组合实验。若获批准，仍须先完成 P2 预演清单的安全评审、保留八条硬约束与 C1–C4 证据等级，且不得把本批隔离单 unit 证据升格。在此之前不预演三角色 stop、不扩大 unit 数量、不以只读文档收敛制造工作。
* **2026-11-16 口径更新（仅追加）**：用户回复「我批准」，`M-P2-NATIVE-PRODUCT-TRIPLE-REAL-01` 已完成 P2 预演清单的安全评审并交付一次性隔离执行器；BLOCKED 被用户严格缩小为「仅批准一次隔离真实三角色运行」，真实 `--run` 仍待一次点名 ACK。本条「等待决策」按批次时间点保留，当前状态以新专章 H1/H7 为准。

## M-P2-NATIVE-REAL-UNIT-CLOSURE-01：真实 unit 取证的判定完整性与全注入失败矩阵（2026-11-15）

> 证据等级：**本机受控注入 + 只读静态核对**。本批**不创建、不启动、不停止、不回收任何真实 systemd unit**，未执行真实 `systemctl` / `systemd-run` 写命令；`--run` 全流程仅由 JS 替身驱动。上一批已取得的单 unit 实机 `verified` 报告不被改写、不被重新执行。此批不构成 C1–C4 真实产品组合验收，不解除 BLOCKED，`deploymentReady=false`。

### F1 批次选择与授权边界

上一批 E6 判定：无新增授权的同级工程闭环已闭合，继续推进必须取得用户新的、明确扩大的授权才能做真实三角色产品组合。本批按 `AGENTS.md` 第 6 节「被阻塞时推进独立任务」，选择同一授权边界内仍有实际价值且尚未闭合的一块：**取证脚本自身的可信度**——上一批只在实机跑通一条成功路径，`--run` 的失败路径、判定条件与清理语义在 `test/` 中零覆盖。

| 边界 | 本批做法 |
|---|---|
| 真实 unit | 零；所有 `command` 均为注入的 JS 替身，未登记 argv 一律 `INJECTED_ARGV_REFUSED` |
| 真实命令 | 仅测试里既有的 CLI `--plan` / 无 ACK `--run` 拒绝分支；无 `systemd-run --unit=…`、无 `--no-block stop` |
| 真实进程 | 一个空转 Node 替身提供真实 `/proc` 身份；stdin EOF 与 `t.after()` 双清理 |
| 生产 `src/` | 零改动；生产 `startupAbortAdapter` 接线、E2 授权模型、普通 Jobs 默认全部不变 |

### F2 修正的两个真实缺陷

| # | 缺陷 | 后果 | 修复 |
|---|---|---|---|
| 1 | `report.status` 仅由「所有 stage 均 `verified` + 动作配额」决定，不读 `observeStartupAbort()` 结果、终态、`cgroup.events` 与实测耗时 | 即使进程仍存活、组未清空、unit 仍加载、`ActiveState=failed` 或超出 51 秒窗口，报告仍可能写 `verified` | 新增 `report.verification` 六项矩阵；`exitObserved` 要求 `processGone / groupEmpty / identityMatched / snapshotsMatch / unitAbsent` 五项全真；`terminalCollected` 要求 `unit-collected` 且非 failed；`cgroupEmpty` 要求 `populated !== '1'` 且 `procs` 为空；`withinSafetyCap` 在 finally 按 `elapsedMs < 51000` 复核并降级 |
| 2 | `real-unit-active-observation` 失败（如 `Requires` 越界）时直接 `return`，已创建的 unit 不进入 `failure-cleanup-stop`；且 `submitted=false` 时可能把已发出但 ACK 不确定的 stop 再发一次 | unit 残留至 `RuntimeMaxSec` 自行到期；一次配额语义被破坏 | 记录 `firstObservation`，失败观察路径也执行同一把单次 stop（身份按首次观察绑定）；`stopAlreadySent()` 命中则返回 `SUBMIT_ALREADY_SENT`，绝不重放 |

附带修正：提前返回路径原先先 `Object.freeze(report)`，导致 finally 无法补写 `actionQuota`，并抛 `TypeError: object is not extensible`；现统一在 finally 完成所有证据字段后冻结，`setup-failed` / `unit-submit-failed` / `unit-not-active` 等路径也留下完整动作配额。

### F3 实际修改

| 文件 | 改动 |
|---|---|
| `scripts/native-startup-adapter-real-unit-check.cjs` | `preflight()` 增加默认关闭的 `probeExists` / `transientNames`；`runCheck()` 增加 `probeExists` / `transientNames` / `wallNow` / `readUnitFile` / `driverReadText` / `driverReaddir`，默认仍为真实 `exists` / `fs.readdir` / `Date.now` / `fs.readFile` / 真实 `/proc` 与 cgroup 读取，**实机 `--run` 行为不变**；`verification` 六项矩阵；`firstObservation` / `cleanupStop()` / `stopAlreadySent()`；`actionQuota` 统一在 finally 写入；`plan()` 同步登记判定矩阵与失败清理口径 |
| `test/native-startup-adapter-real-unit-check.test.cjs` | 新增 `injectedRun(t)` 全注入 harness 与 15 项新测试（原 8 项 → 23 项）：替身 `command` 区分脚本 `show()` 与生产 `query()` 的 argv 形态，注入 `/proc/self/cgroup`、`mountinfo`、替身 PID 的 `stat/status/cgroup`、cgroup 根目录与 unit 组 `cgroup.procs`、`cgroup.events/procs`、虚拟墙钟 |
| `scripts/p2-consistency-audit.cjs` | 新增第 16 项 `startup-abort-real-unit-gates`，七项文本门禁：ACK、单 `--collect` unit 与业务 unit 隔离、`--help` 与创建调用分离、`Requires` 三字面量在生产白名单与脚本中一致、六项判定矩阵齐备且 `Object.values(...).every(Boolean)` 存在、失败清理的 `firstObservation`/`SUBMIT_ALREADY_SENT`、测试必须全注入且不得出现无注入 `runCheck({ ack: ACK })` |
| `test/p2-consistency-audit.test.cjs` | 检查项 15 → 16；新增该门禁的四类注入失败回归（ACK、判定矩阵、白名单镜像、真实 `--run` 调用） |
| `docs/COMMANDS.md` | 审计说明改为 16 项 / 4 项启动期静态门禁；取证脚本条目补记 `verification` 六项口径 |

### F4 全注入失败矩阵（23 项，全部无真实 unit）

| 分组 | 覆盖内容 |
|---|---|
| 既有 8 项 | plan 只读性、unit properties、无 ACK 零命令、预检失败拒绝、预检逐项注入、CLI plan / 拒绝无 ACK `--run`、v245 `Requires` 静态一致性、`commandQuota()` 精确计数 |
| 成功路径 1 项 | `status=verified`、六项 `verification` 全真、9 个阶段、真实 `Requires`、动作配额 1/1/1/0、报告落盘 `report.json` 与返回一致、所有调用均为替身登记 argv |
| 判定矩阵 9 项 | 残留进程、残留组进程、unit 未回收、`InvocationID` 换代、独立快照变化 → `exitObserved=false`；未定终态、`unit-retained`、`ActiveState=failed` → `terminalCollected=false`；`cgroup.events populated=1` → `cgroupEmpty=false`；每项都断言 `status=unverified` 且仍只有一次 stop |
| 窗口与失败路径 5 项 | 实测超 51 秒 → `withinSafetyCap=false` 降级；未知 `Requires` → `unit-not-active` 且失败清理精确一次；identity 失败 → 单次 stop 且 `exitObserved=false`；不确定 stop ACK → `SUBMIT_ALREADY_SENT` 不重放、`stopCalls=1`；创建失败 → `unit-submit-failed`、零 stop、`verification=null` |

### F5 验证结果（如实记录）

| 项目 | 结果 |
|---|---|
| `test/native-startup-adapter-real-unit-check.test.cjs` | **23/23、fail=0** |
| 局部集中回归（取证脚本 + 审计测试） | **37 项 / 36 通过 / 1 失败**，唯一失败为 `p2-consistency-audit` CLI 既有红色 |
| 串行全量 `npm test`（约 474s） | **1734 项 / 1724 通过 / 10 失败**：7 项 `funnel-trial` external window / phase journal、1 项 `worker-control-registration`、1 项 `worker-prototype` 长跑墙钟漂移，1 项 CLI 既有红色；失败详情与本批改动无关 |
| 漂移 3 文件单独串行复跑 | **172/172、fail=0** |
| `npm run check` / `git diff --check` / IDE 诊断 | exit0 / exit0 / 0 条 |
| `node scripts/p2-consistency-audit.cjs --audit` | **15/16、ready=false**；新增门禁全绿，`check-list-complete` `covered=154/actual=154`、0 missing / 0 stale、0 overclaim / 0 brokenLink / 0 modeMismatch；唯一红色仍为未提交 `src/` 改动 |

按既有裁定如实保留红色：未删检查项、未改判定逻辑、未提交 Git、未放宽断言、未通过改生产逻辑消除长串行负载漂移。本批未重新执行真实 `--run`；上一批的实机 `verified` 报告与其 `unit-collected` / `populated=null` / `procs=null` / 829ms 实测值满足新六项矩阵，判定口径收紧不会把那次成功证据改写成失败。

### F6 遗留、限制与下一批

* **仍未取得**：51 秒窗口上界实机实测、`unit-retained` / `ActiveState=failed` 的**实机**证据（本批只覆盖注入失败分支）、换代混淆并发 manager、C1–C4 真实三角色产品组合证据、`M-P2-NATIVE-01` 完成条件。
* **本批限制**：全注入 harness 的 systemd 属性、cgroup 布局与墙钟都是确定性的 JS 替身；它证明「取证脚本在各类失败下不会虚报 `verified` 且不会遗留 unit」，**不证明**真实 systemd 在这些场景中的行为。静态门禁是文本级一致性核对，不能替代运行时语义测试。
* **未改**：51 秒绝对窗口、原 `T`、`allowStop=false`、E2 授权模型、普通 Jobs 默认、正式 `lb` 入口、`deploymentReady=false`；生产 `src/` 全域仍无启动期 stop 接线；BLOCKED 与八条硬约束不变，`M-P2-ROLLOUT-01` 不实施。
* **下一批判断**：无需新增授权的同级工程闭环（含真实 unit 取证脚本的判定与失败矩阵）已全部闭合。继续推进仍需用户**新的、明确扩大范围**的授权才能做真实三角色 Native 产品组合；在此之前不预演三角色 stop、不扩大 unit 数量、不降低证据等级。建议暂停并等待用户决策；纯只读文档收敛价值有限，不应为推进而制造工作。
* **2026-11-15 口径更新（仅追加）**：用户随后回复「同意授权」，`M-P2-NATIVE-STARTUP-WINDOW-REAL-01` 把授权用于隔离单 unit 的 51 秒窗口上界实机取证与准入只读复核，并复核后维持 BLOCKED；本条「等待用户决策」按批次时间点保留，当前唯一决策点以新专章 G7 为准。

## M-P2-NATIVE-REAL-UNIT-01：生产启动期 adapter 隔离真实 unit 取证（2026-11-15）

> 证据等级：**单个隔离 UUID transient user unit 的真实 systemd 取证**（systemd 245，`default-hierarchy=hybrid`）。仅创建、观察并停止本 run 的 `lb-sa-real-<uuid>.service`；未操作任何业务 unit，未开公网、未改 linger、未做 Git 写操作、未启动三角色 Native 产品组合。此证据**不构成 C1–C4 真实产品组合验收**，不解除 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 裁定；`deploymentReady=false`。

### E1 批次依据与授权边界

前一批 D6 判定「无需新增授权的同级工程闭环已全部完成」，唯一可继续的实机工作需用户点名授权。用户于 2026-11-15 明确同意授权，本批一次连续完成：只读预检 → ACK 门禁脚本与测试 → 命令/静态检查登记 → 首次真实取证 → 缺陷定位与生产修复 → 回归 → 第二次真实取证 → 清理复核 → 文档更新。

| 项目 | 实际结果 |
|---|---|
| 只读预检 | PID1 为 `systemd`；`systemd 245 (245.4-4ubuntu3.24)`；`--user is-system-running=running`；`/run/systemd/transient` 仅 `session-*.scope`；`--collect` 支持；`DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1000/bus` |
| 脚本边界 | `scripts/native-startup-adapter-real-unit-check.cjs` 默认 `--plan`；`--run` 需 `LOCALBRIDGE_STARTUP_ADAPTER_REAL_UNIT_ACK=I_AUTHORIZE_ISOLATED_STARTUP_ADAPTER_REAL_UNIT_CHECK` 且 7 项只读预检全过 |
| unit 隔离 | 单个 UUID 命名 transient unit，`Type=exec`、`UMask=0077`、`NoNewPrivileges=yes`、`Nice=10`、`RuntimeMaxSec=45`、`--collect`；无 unit 文件、无 `[Install]`、无 linger |
| 私有状态 | `~/.local/state/localbridge-linux/startup-adapter-real-<uuid>/`，目录 0700、registry/证据/role 文件 0600 |
| 明确禁止 | 业务 unit 启停、`daemon-reload`、`enable/disable`、linger、公网/tunnel、`kill/pkill`、Git 写操作、三角色 Native 产品组合 |

### E2 首次取证暴露的两个真实缺陷

首次 `--run` 创建 `lb-sa-real-adba1340ac3a9960fa20baf2becb2bf9.service`，报告 `status=unverified`，`production-startup-identity` 失败，其余观察阶段仍取得真实身份与 cgroup 证据；失败清理按 `SUBMIT_NEVER_SENT` 精确停止本 run unit 一次。

| # | 缺陷 | 根因 | 影响 |
|---|---|---|---|
| 1 | 生产 `startupIdentity()` 必然拒绝真实 unit | 真实属性 `Requires = "-.slice basic.target"`；`src/worker-systemd.cjs` 的 `policy()` 白名单只有 `basic.target` / `sysinit.target`，把 systemd 自动附加的 cgroup 根 slice 误判为耦合依赖，返回 `WORKER_SYSTEMD_POLICY_UNVERIFIED` | 本机注入 fixture 全用 `Requires: 'basic.target'`，从未覆盖 v245 实机形态；生产 adapter 在实机上不可用 |
| 2 | 取证报告永远无法 `verified` | `actionQuota.systemdRunCalls` 统计所有 `/usr/bin/systemd-run` 调用，把只读预检的 `--help` 与 unit 创建一起计数（实为 2），而判定要求等于 1 | 即使生产修复正确，报告仍为 `unverified` |

### E3 实际修改与回归

| 文件 | 改动 |
|---|---|
| `src/worker-systemd.cjs` | 新增只读 `ALLOWED_REQUIRES = ['basic.target', 'sysinit.target', '-.slice']`，`policy()` 改用它；`-.slice` 是 cgroup 层次锚点而非可启动 unit，任何其它依赖（含任意其它 `.slice`、业务 service、未知 target）仍一律拒绝 |
| `scripts/native-startup-adapter-real-unit-check.cjs` | 抽出 `commandQuota()` 纯函数，分离 `readonlyHelpCalls` / `systemdRunCalls`（仅 `--unit=` 创建调用）/ `stopTargets`；`EXPECTED_REQUIRES` 在活跃观察阶段门禁真实 `Requires`，越界即 `WORKER_REAL_UNIT_REQUIRES_UNVERIFIED`；`realIdentity.requires` 写入报告；`verified` 判定额外要求创建与 stop 目标都严格等于本 run unit、且 `--help` 恰为 1 次 |
| `test/fixtures/worker-native-startup-adapter-fixture.cjs` | 全注入 harness 的 `Requires` 改为实机形态 `-.slice basic.target`，使 27 项生产 adapter 合同矩阵全部跑在 v245 真实属性上 |
| `test/worker-native-startup-adapter.test.cjs` | 新增 4 项：实机形态通过、额外 service / 任意 slice / 未知 target 三种依赖仍 `WORKER_SYSTEMD_POLICY_UNVERIFIED` 且零 stop |
| `test/worker-systemd.test.cjs` | 新增 1 项：原生 driver 层双向验证 `-.slice basic.target` 可 inspect、混入 `localbridge.service` 仍拒绝 |
| `test/native-startup-adapter-real-unit-check.test.cjs` | 新增 2 项：生产白名单与脚本期望的静态一致性、`commandQuota()` 对 `--help`/创建/stop 的精确计数；plan 断言实机 v245 形态已登记 |
| `docs/COMMANDS.md` | 补记 v245 隐式根 slice 依赖的双重校验与私有证据目录口径 |
| `src/worker-native-startup-abort.cjs`（仅权限） | 遗留 `0664` 组可写触发 `PUBLIC_UNTRUSTED_PATH` 预检失败，改为 `0644`；内容未改，Git 无权限差异 |

### E4 第二次真实取证（`verified`）

`LOCALBRIDGE_STARTUP_ADAPTER_REAL_UNIT_ACK=… node scripts/native-startup-adapter-real-unit-check.cjs --run` 输出 `/tmp/lb-real-unit-report-2.json`，`exitCode=0`、`status=verified`，9 个阶段全部 `verified`。

| 项目 | 实测值 |
|---|---|
| unit / InvocationID / MainPID | `lb-sa-real-6a9edf472a230d7c28eaa468b55a1a1d.service` / `5e1479f67d894f78842b3a8e7c952c05` / `17868` |
| ControlGroup / managerHierarchy | `/user.slice/user-1000.slice/user@1000.service/lb-sa-real-6a9edf47….service` / `systemd-v1`（hybrid） |
| 真实 Requires | `-.slice basic.target` |
| 双时钟窗口 | `S=1794747066649`、`T=1794747126401`、`deadlineWall=S+45000`、51 秒绝对上限；实测 `elapsedMs=829`、`withinSafetyCap=true`、`upperBoundProbed=false` |
| `startupIdentity()` | `absent=false`、`snapshotsMatch=true`、真实 PID/startTime/InvocationID/ControlGroup 绑定、manager 组不重叠 |
| `abortStartupUnit()` | `matched/submitted/acknowledged=true`、`stopped=false`（只证明提交，不宣称退出）、精确 `--user --no-block stop` 一次 |
| `observeStartupAbort()` | 独立观察 `processGone=true`、`groupEmpty=true`、`identityMatched=true`、`snapshotsMatch=true`、`unitAbsent=true` |
| 终态 | `unit-collected`（`LoadState=not-found`、`ActiveState=inactive`、`SubState=dead`），`cgroup.events` 目录已消失（`directoryPresent=false`） |
| 动作配额 | 1 次 unit 创建 / 1 次只读 `--help` / 1 次本 run stop / `stopTargets` 仅本 run unit / 0 条禁用命令 |
| 清理复核 | 无同前缀 unit、无同前缀 transient 文件、本 run cgroup 目录不存在；三个业务 unit 仍为只读查询到的 `inactive/inactive/not-found`；证据目录 0700、全部文件 0600 |

### E5 验证结果（如实记录）

| 项目 | 结果 |
|---|---|
| 局部相关回归（`worker-systemd` + `worker-native-startup-adapter` + `native-startup-adapter-real-unit-check`） | **89/89、fail=0** |
| `npm run check` / `git diff --check` / IDE 诊断 | exit0 / exit0 / 0 条 |
| `test/worker-native-product.test.cjs`、`test/coding-funnel.test.cjs` 串行单独复跑 | **11/11**、**16/16**（修复 `0664` 权限后） |
| 漂移相关 5 文件串行复跑（`funnel-trial`、`worker-lifecycle-check`、`worker-prototype`、`worker-registration-adoption`、`worker-registration-release-integration`） | **68/68、fail=0** |
| 串行全量 `npm test`（约 471s） | **1718 项 / 1706 通过 / 12 失败**：7 项 external window / phase journal 时间窗口、4 项 registration / lifecycle / prototype 墙钟与账本观察漂移、1 项 `p2-consistency-audit` CLI 既有红色；失败详情中 `POLICY_UNVERIFIED` / `Requires` 出现 0 次，与本批改动无关 |
| `test/p2-consistency-audit.test.cjs` 单独复跑 | **12/13**，唯一失败为 CLI 用例要求 `--audit` exit0 的既有红色 |
| `node scripts/p2-consistency-audit.cjs --audit` | **14/15、ready=false**；`check-list-complete` `covered=154/actual=154`、0 missing / 0 stale；唯一红色 `no-production-source-changes` 为历批未提交 `src/` 改动，按既有裁定保留（未删检查、未改判定、未提交 Git） |

**归因说明**：首次并行执行 `npm test` 时 36 项失败，主因是 `src/worker-native-startup-abort.cjs` 的遗留 `0664` 权限触发 `assertPublicReady` 的 `PUBLIC_UNTRUSTED_PATH`（连带的 30 项 Funnel 用例）；改为 `0644` 后该文件 16/16 通过。串行全量剩余 12 项为长跑负载下的墙钟/窗口漂移与既有红色项，相关文件单独复跑全部通过；未放宽任何断言、未改生产逻辑去刷绿。

### E6 遗留、限制与下一批

* **仍未取得**：51 秒窗口上界实测（`upperBoundProbed=false`）、`unit-retained` 终态、`ActiveState=failed`、换代混淆下的并发 manager 行为、C1–C4 真实三角色产品组合证据、`M-P2-NATIVE-01` 完成条件。
* **本批限制**：单个 `Type=exec` 合成 Node role、一次成功路径；不是三角色产品组合，不是 E2 execution/permit 路径；`--collect` 在该实机上表现为 unit 被回收而非保留，因而未验证保留分支；真实 `Requires` 白名单只允许 v245 实测的三项，其它 systemd 版本若附加不同依赖仍会被拒绝（这是保守设计，需新证据才可放宽）。
* **未改**：51 秒绝对窗口、原 `T`、`allowStop=false`、E2 授权模型、普通 Jobs 默认、正式 `lb` 入口、`deploymentReady=false`；生产 `src/` 全域仍无 `startupAbortAdapter: true` 接线；`M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 与八条硬约束不变，`M-P2-ROLLOUT-01` 不实施。
* **下一批判断**：无需新增授权的同级工程闭环（含单 unit 真实取证）已全部闭合。继续推进只能选择：① 用户**新授权并明确扩大范围**的真实三角色 Native 产品组合实验（需先复核 P1 六点门槛与八条硬约束、做安全评审）；② 纯只读文档/矩阵收敛（价值有限，不应为推进而制造工作）。建议暂停并等待用户对 ① 的决策；在此之前不预演三角色 stop、不扩大 unit 数量、不以单 unit 证据替代 C1–C4。

* **2026-11-15 口径更新（仅追加，不改写历史）**：随后执行的 `M-P2-NATIVE-REAL-UNIT-CLOSURE-01` 未创建任何真实 unit，只闭合取证脚本自身的判定矩阵与全注入失败回归；本条列出的实机遗留（51 秒上界、`unit-retained`、`ActiveState=failed`、换代并发、C1–C4）全部保持不变，其中 `unit-retained` / `ActiveState=failed` 现已有**本机注入**失败分支覆盖，但不是实机证据。
* **2026-11-15 第二次口径更新**：`M-P2-NATIVE-STARTUP-WINDOW-REAL-01` 已用隔离单 unit 真实取证实测 51 秒**启动期 permit** 窗口上界（`W=S+51000`、真实等待 52.8 秒、`frozen-window-expired`、零启动期 stop），并做出准入只读复核；本条「51 秒上界未实测」按该批次时间点保留，当前状态以新专章 G2/G4 为准。该证据是启动期 permit 自身安全帽，**不是** P1 第 6 条的 Native Terminal 窗口，不改变 BLOCKED 裁定，也不替代 C1–C4。

## M-P2-NATIVE-ADAPTER-CLOSURE-01：启动期证据闭环与静态门禁（2026-11-13）

> 证据等级：**本机受控注入 + 只读静态核对**。本批不创建、启动、停止或回收任何真实 systemd unit，不执行真实 `systemctl` / `systemd-run` / `kill` / `pkill` 命令，不写业务 unit、linger 或 Git 状态。新增的三项审计检查全部只读，生产源码零改动。结论不改变 C1–C4 证据等级，不解除 BLOCKED 裁定。

### D1 批次依据与范围

上一批 C7 的 P0 建议包含三件事，本批一次性完成，不拆成微任务：

| # | C7 目标 | 本批交付 |
|---|---|---|
| 1 | 产品组合层补「窗口到期 adapter 零调用」「迟到异步回执只持久化证据、不得 `cleanupVerified=true`」两条端到端分支 | `test/worker-native-product-adapter.test.cjs` 6→8 项；共享 fixture 新增默认关闭的时钟推进钩子 |
| 2 | 三批 adapter 证据整理为逐项标注等级的证据矩阵 | 本专章 D4 |
| 3 | 把「生产入口零接线」「启动期/E2 权限隔离」「fixture 硬门禁」固化为只读静态检查并同步命令登记 | `scripts/p2-consistency-audit.cjs` 12→15 项 + 注入回归 + `docs/COMMANDS.md` |

### D2 两条端到端分支

**可控双时钟**：`virtualAbortClock()` 首次调用返回实时 `sampleClock()`（与 `createNativeStartup()` 的 `origin` 保持 `anchorMono <= S.monotonicUs` 的先后关系，用于固定 S / W），其后所有 `b.clock()` 采样都来自可推进的 `{ wallMs, monotonicUs }` 状态；`advance(ms)` 同时推进墙钟与单调时钟，避免只改一个时钟造成的假窗口。`f.onStartupStop(role, count)` 在共享 fixture 的最后一次启动期 stop 之后触发，用于把所有角色提交完成后的决策时钟推过 W，默认 `null` 时既有 6 项与全部历史用例行为不变。

| 用例 | 注入 | 结论 |
|---|---|---|
| 窗口到期 | guard 提交时 `advance(45000)` 后抛错 | 冻结采样已在 W 外：`frozen-window-expired` × 2、`f.startupStops=[]`、零配额、零 E2、`frozen=true`、`evidencePersisted=true` |
| 迟到异步回执 | `pair-binding` 失败使三角色全 ACK；第 3 次 stop 后才 `advance(45000)` | 三行 `exit-verified`、`unverifiedTargets=0`、`evidencePersisted=true`，但 `windowExpiredAtFinish=true`、`withinWindow=false`、`cleanupVerified=false`、`decisionClockAt >= deadlineWall` |

**核对得到的事实（非缺陷）**：`createNativeStartup()` 的 `outcome.startupAbort` 是**有意的窄诊断投影**，只含 `cleanupVerified` / `evidencePersisted` / `unverifiedTargets` / `frozen` 四个字段；`windowExpiredAtFreeze` / `windowExpiredAtFinish` / `withinWindow` / `decisionClockAt` 只存在于 `native-startup-abort-result.json` 完整证据。本批把这一点写成断言（`Object.keys(abort).sort()` 精确匹配），避免后续测试误从窄投影读取窗口字段，也未借机放宽生产投影或改变任何判定规则。

### D3 三条只读静态门禁

| 检查项 | 断言 | 注入失败构造 |
|---|---|---|
| `startup-abort-production-unarmed` | 遍历 `src/*.cjs` 不得出现 `startupAbortAdapter: true`；`src/worker-systemd.cjs` 默认参数须为 `startupAbortAdapter = false` | 给 `src/worker-native-product.cjs` 追加一行生产接线 → 失败且 `findings.startupAbort.armedInProduction` 精确列出该文件 |
| `startup-abort-e2-boundary` | `E2_FILES` 常量存在且 `for (const name of E2_FILES)` 至少 2 处；`releaseStartupAbort(abortPermit, 'startup-verified')` 存在；`assertStartupHandoff(abortPermit)` 严格早于 `prepareNativeTerminalExecution({` | 删掉一处 E2 循环，或把交接调用改成 `null` → 失败 |
| `startup-abort-fixture-gates` | 两个 harness 共 6 个标记齐全（执行/argv 硬拒绝、重复 stop 拒绝、两类 `startupAbortCommand` 注入）；不得出现 `spawn\|execFile('/usr/bin/systemctl')` 形态 | 抹掉 `ADAPTER_FIXTURE_EXEC_REFUSED`，或注入一行真实 systemctl 调用 → 失败 |

三项均通过注入的 `readText` / `listDirectory` 读取，不访问磁盘写路径、不执行外部命令；`test/p2-consistency-audit.test.cjs` 同步 `checks.length=15` 并新增一项回归，使三项各自可被构造为失败，避免「永远通过」的空检查。

### D4 三批 adapter 证据矩阵（逐项标注等级）

| 结论 | 取得于 | 证据等级 | 真实 unit 覆盖 |
|---|---|---|---|
| 启动期权限与 E2 文件严格互斥（`E2_FORMED`） | `M-P2-NATIVE-STARTUP-ABORT-01` / `worker-native-startup-abort.test.cjs` | 本机受控注入 | 否 |
| 交接临界区在 verified 之后、E2 发布之前 | `M-P2-NATIVE-STARTUP-ABORT-01` / `worker-native-product.test.cjs` | 本机受控注入 | 否 |
| 双时钟窗口到期禁止任何 stop | 同上 + `M-P2-NATIVE-ADAPTER-CLOSURE-01` 产品组合层 | 本机受控注入 | 否 |
| 迟到异步回执只留证据、不得宣布清理已核实 | `M-P2-NATIVE-STARTUP-ABORT-01` + 本批产品组合层 | 本机受控注入 | 否 |
| 一次性配额与证据文件为真实私有 0600 写入 | 三批共同 | 本机真实文件（非 unit 操作） | 不适用 |
| 生产 driver 身份预采集 / 双 show / 组隔离 / absent | `M-P2-NATIVE-STARTUP-ADAPTER-01` 27 项 | 本机受控注入（真实 `/proc` 身份 + JS 替身 show） | 否 |
| 生产 driver 精确 stop argv、换代与快照拒绝、四类不确定 ACK | 同上 | 本机受控注入（JS 替身 stop） | 否 |
| 独立退出观察（进程 / cgroup / 换代） | 同上 + `M-P2-NATIVE-PRODUCT-ADAPTER-01` 6 项 | 本机受控注入（`/proc` 与 cgroup 读值注入） | 否 |
| 产品组合失败路径三角色提交、部分 ACK 保守降级、成功路径零启动期 stop | `M-P2-NATIVE-PRODUCT-ADAPTER-01` | 本机受控注入 | 否 |
| 默认组合不受影响、生产入口零接线 | 17 文件影响面回归 + 本批静态门禁 | 只读静态核对 | 不适用 |
| 真实 systemd 下 adapter 身份 / 提交 / 退出三元组 | — | **未取得** | 否 |
| `--collect` 快速 GC、`unit-retained`、`ActiveState=failed`、`cgroup.events/populated` | — | **未取得** | 否 |
| 51 秒窗口上界实测、换代混淆的并发 manager 行为 | — | **未取得** | 否 |
| C1–C4 真实三角色产品组合证据 | — | **未取得** | 否 |

矩阵说明：所有「本机受控注入」结论只能证明生产代码在注入输入下的行为，**不能外推到真实 systemd manager 的回收时序、并发换代或 `--collect` GC 行为**；任何一行都不得被表述为 C3-B 窗口或真实产品组合已通过。

### D5 验证结果

| 项目 | 结果 |
|---|---|
| `test/worker-native-product-adapter.test.cjs` | **8/8、fail=0**（原 6 项 + 本批 2 项） |
| `test/p2-consistency-audit.test.cjs` | **12/13**；唯一失败为 CLI 用例要求 `--audit` exit0 的既有红色；新增三项门禁注入回归通过 |
| 串行集中回归第一组（11 文件：启动 / 产品 / 终端 / adapter / abort） | **236/236、fail=0** |
| 串行集中回归第二组（13 文件：event / registration / systemd / 审计 / 文档） | **327/330**；1 项 CLI 既有红色 + 2 项 `LEDGER_OBSERVATION/CURRENT/IDENTITY` 历史墙钟漂移；两文件单独串行复跑 **27/27** |
| `npm run check` / `git diff --check` / IDE 诊断 / 替身进程残留 | exit0 / exit0 / 0 条 / 0 个 |
| `node scripts/p2-consistency-audit.cjs --audit` | **14/15、ready=false**；新增 3 项全绿，`check-list-complete` `covered=153` / `actual=153` / `0 missing` / `0 stale`；唯一失败 `no-production-source-changes` 为历批未提交的 `src/` 改动 |

**口径修正**：上一批 C7 的「静态检查 12/12 可复核」是目标表述而非实际结果；真实状态是 15 项中 14 项通过，新增 3 项全绿，唯一红色仍为既有未提交 `src/` 改动。按既有裁定如实保留红色：未删检查项、未改判定逻辑、未放宽断言、未提交 Git，也未通过修改生产逻辑消除长串行负载漂移。

### D6 遗留、限制与下一批

* **仍未取得**：真实 unit 三元组、`--collect` GC 与 `unit-retained` 终态、`ActiveState=failed`、`cgroup.events/populated`、51 秒窗口上界实测、换代混淆的并发 manager 行为、C1–C4 真实产品组合证据。D4 中这些行保持「未取得」。
* **本批限制**：注入的 `show` 快照仍是「停止后即 not-found」的理想化模型；虚拟双时钟只驱动 `b.clock()`，不驱动 `performance.now()` 或真实 manager 时序；静态门禁是文本级一致性核对，不能替代运行时语义测试（因此保留了 8 项运行时用例与 27 项合同矩阵同时存在）。
* **未改**：51 秒绝对窗口、原 `T`、`60000/5000/70000`、`allowStop=false`、E2 execution/permit 授权模型、普通 Jobs 默认、正式 `lb` 入口、后端选择、`deploymentReady=false`；`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前；生产 `src/` 全域仍无启动期 stop 接线。
* **下一批判断**：无需新增授权的同级工程闭环已全部完成 —— 启动期权限隔离、交接临界区、生产 driver 合同、产品组合集成、失败矩阵、窗口/迟到回执分支、证据等级矩阵与静态门禁均已闭合。继续推进只能选择：① **需用户明确授权**的 `M-P2-NATIVE-REAL-UNIT-01`（隔离 UUID transient unit 取证，先只读核对目标未占用再按点名范围执行）；② 纯文档/只读收敛（价值有限，不应为推进而制造工作）。因此建议**暂停并等待用户对 ① 的授权决策**，在此之前不申请真实 unit 操作、不预演 stop 命令、不以替身证据替代实机验收、不降低 C1–C4 证据等级。授权到位后再评估是否具备解除 BLOCKED 的条件。

* **2026-11-15 口径更新（仅追加，不改写历史）**：① 已由用户明确授权，并在 `M-P2-NATIVE-REAL-UNIT-01` 完成单个隔离 unit 的三元组真实取证（`verified`）。D6 中「仍未取得真实 unit 三元组」一行按批次时间点保留原文；当前状态以新专章 E4/E6 为准。BLOCKED 裁定、「不以单 unit 证据替代 C1–C4」限制与 `deploymentReady=false` 均不变。

## M-P2-NATIVE-PRODUCT-ADAPTER-01：产品组合启动失败接入生产 adapter（2026-11-13）

> 证据等级：**本机受控注入**。本批不创建、启动、停止或回收任何真实 systemd unit，不执行真实 `systemctl` / `systemd-run` / `kill` / `pkill` 命令。启动期 stop 全部由独立的注入函数记录，与 E2 stop 路径物理隔离；替身子进程沿用既有 fixture，不因启动期 stop 被信号。结论只覆盖产品组合的代码层数据流，**不替代真实 unit 上的三元组证据**，不改变 BLOCKED 裁定。

### C1 批次目标与范围

上一批 B6 把「共享 `startupFixture` 接入可注入 `startupAbortAdapter`」列为下一批候选并注明需单独批次控制回归面。本批执行该候选，目标是把 `createNativeProduct()` 启动失败时的 `createNativeStartup()` → `executeStartupAbort()` 链路，从「自建 JS 替身 driver」升级为**生产 `createSystemdInstanceDriver({ startupAbortAdapter: true })`**，同时保证默认组合行为逐字节不变。生产源码经核对无需改动，本批零生产缺陷修复。

```
createNativeProduct.start()
  → createNativeStartup({ startupAbort: true, onAbortPermit, abortClock })
      → 三角色 queue ACK（可注入在 guard 提交或 pair-binding 阶段失败）
      → registerStartupAbortTarget() / noteStartupAbortUnacknowledged()
      → executeStartupAbort({ driver: f.driver })
          → f.driver.startupIdentity()      生产 adapter，注入 show
          → claimStartupAbortQuota()       0600 wx 一次性配额
          → f.driver.abortStartupUnit()    生产 adapter，注入 --user --no-block stop
          → f.driver.observeStartupAbort() 生产 adapter，注入 /proc + cgroup
      → once('native-startup-abort-result.json') → 冻结证据
  → 抛 WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED，绝不进入 E2
```

### C2 共享 fixture 的注入改造（默认全部关闭）

| 文件 | 新增 | 默认态等价性 |
|---|---|---|
| `test/fixtures/worker-native-startup-fixture.cjs` | 选项 `startupAbortAdapter = false`；`f.startupStops` / `f.startupStopped` / `f.startupResidual` / `f.startupStopRefusal`；`f.startupStop()`；`f.query` 停止后返回 `LoadState=not-found` 快照；`readText` 停止后 `/proc/<pid>/stat` 抛 ENOENT、`cgroup.procs` 返回空 | 空集合下 `snapshot === props[role]`、`stopped === false`，`f.driver` 的 spread 为空对象，所有既有用例行为不变 |
| `test/fixtures/worker-native-product-fixture.cjs` | 透传 `startupAbortAdapter`；`f.nativeRead` 在 `startupStopped` 时返回空或残留 PID 列表 | 开关默认 false，`f.nativeRead` 新增分支不可达 |

`f.startupStop()` 的硬门禁：只接受 `executable='/usr/bin/systemctl'` 且 argv 恰为 `['--user','--no-block','stop',<已绑定 unit>]`，重复提交抛 `FIXTURE_STARTUP_STOP_REPLAY`，`startupStopRefusal` 可注入不确定 ACK。它**不写** `f.stopCalls`、**不调用** `f.nativeCommand`、**不信号**任何子进程 —— 启动期权限与 E2 权限在测试装置层面也保持隔离。

### C3 产品组合层六项矩阵

| 用例 | 失败注入 | 启动期 stop | 证据结论 |
|---|---|---|---|
| 默认组合（对照） | guard 提交失败，开关关闭 | 0 | `frozen-no-adapter` × 2，`unverifiedTargets=3`，`f.stopCalls=[]` |
| 部分 ACK | guard 提交失败 | `controller → worker`，各 1 次 | 两行 `exit-verified`、`processGone/groupEmpty=true`，但 `cleanupVerified=false`、`unverifiedTargets=1`（guard 未确认） |
| 全 ACK | guard 相位错误导致 `pair-binding` 失败 | `guard → controller → worker`，各 1 次 | `cleanupVerified=true`、`unverifiedTargets=0`、`unacknowledged=[]` |
| 不确定 ACK | `startupStopRefusal='LOST_ACK'` | 每角色 1 次，无重放 | `unknown` × 2、`WORKER_SYSTEMD_STOP_UNCERTAIN`、`evidencePersisted` 在磁盘不自证 |
| 残留原 cgroup | `startupResidual.add('controller')` | 三次 | controller 行 `stop-submitted`、`groupEmpty=false`、`cleanupVerified=false` |
| 成功启动 | 无 | **0** | `releaseReason='startup-verified'`、E2 offer 已形成、二次交接 `E2_FORMED`、`f.stopCalls=['controller','worker']` 不变 |

各用例均额外断言 `terminal-offer-v1.json` / `terminal-claim-v1.json` / `lease.json` 未形成、`f.driver.stop({})` 仍 `WORKER_SYSTEMD_STOP_DISABLED`、配额文件为 0600 且未确认角色无配额。

### C4 关键语义结论

「已确认角色的退出全部核实」与「整体清理已核实」不是同一件事：guard 的 queue ACK 未确认会被 `noteStartupAbortUnacknowledged()` 记录，`unverifiedTargets` 因此保留 1，`cleanupVerified` 恒为 false。只有当三角色全部完成 queue ACK（`pair-binding` 失败）时，整体才允许 `cleanupVerified=true`。该保守降级由 `executeStartupAbort()` 统一判定，本批在产品组合层首次端到端复核，未改动判定规则。

### C5 验证结果

| 项目 | 结果 |
|---|---|
| 新增 `test/worker-native-product-adapter.test.cjs` | **6/6、fail=0** |
| 共享 fixture 影响面第一组（11 文件：启动 / 产品 / 终端 / 两个 adapter） | **234/234、fail=0** |
| 共享 fixture 影响面第二组（11 文件：event / registration / systemd / 审计） | **306/308**；1 项 `p2` CLI 既有红色 + 1 项 `PR1: lost finish-registration ACK` 历史 `LEDGER_OBSERVATION/IDENTITY` 竞争 |
| 竞争隔离复核 | `worker-control-registration.test.cjs` 单独串行复跑两次均 **135/136**，失败用例两次不同且与整组失败用例不同；整组失败用例在单独复跑中通过，上批曾记录 **136/136** |
| `npm run check` / `git diff --check` / IDE 诊断 | exit0 / exit0 / 0 条 |
| `node scripts/p2-consistency-audit.cjs --audit` | **11/12、ready=false**；`check-list-complete` `covered=153` / `actual=153` / `0 missing` / `0 stale`；唯一失败 `no-production-source-changes` 为历批未提交的 `src/` 改动 |

红色项按既有裁定如实保留，未删检查项、未改判定逻辑、未提交 Git、未放宽断言；漂移不虚构为通过，也不通过修改生产逻辑消除。

### C6 遗留与限制

* **仍未取得**：真实 systemd 下 adapter 的身份预采集 / 提交 / 退出三元组；`--collect` 快速 GC 下的 `unit-retained`、`ActiveState=failed`、`cgroup.events/populated`；换代混淆与并发 manager 行为；C1–C4 真实产品组合证据；51 秒窗口上界实测。
* **本批限制**：注入的 `show` 快照是「停止后即 not-found」的理想化模型，不能证明真实 manager 的回收时序；`f.startupStop()` 不信号替身子进程，进程退出由 `/proc` 读值注入模拟；产品组合层尚未端到端覆盖窗口到期与迟到异步回执（这两条只在 adapter 单测层与纯 abort 单测层验证过）。
* **未改**：51 秒绝对窗口、原 `T`、`60000/5000/70000`、`allowStop=false`、E2 execution/permit 授权模型、普通 Jobs 默认、正式 `lb` 入口、后端选择、`deploymentReady=false`；`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前；生产 `src/` 全域仍无 `startupAbortAdapter: true` 接线。

### C7 下一批任务建议

| 优先级 | 建议 Milestone | 范围 | 前置 / 验收 |
|---|---|---|---|
| **P0（建议立即执行，无需新增授权）** | `M-P2-NATIVE-ADAPTER-CLOSURE-01` 启动期证据收敛 | ① 在产品组合层补「窗口到期时 adapter 零调用」「迟到异步回执只持久化证据、不得 `cleanupVerified=true`」两条端到端分支；② 把三批 adapter 证据整理为一份证据矩阵，逐项标注等级（本机注入 / 实机）；③ 把「生产入口零接线」「启动期与 E2 权限隔离」「fixture 硬门禁」固化为 `scripts/p2-consistency-audit.cjs` 的只读静态检查，并同步 `docs/COMMANDS.md` 命令登记 | 无需真实 unit；验收为新增分支全绿、静态检查 12/12 可复核、`check-list-complete` 保持 0 missing、不得通过提交 Git 刷绿（**当前口径注记**：该 Milestone 已由本批完成，见专章 D1–D6；「12/12」为目标表述，实际修正为 15 项中 14 项通过、新增 3 项全绿、唯一红色仍为既有未提交 `src/` 改动） |
| **P1（需用户单独决策）** | `M-P2-NATIVE-REAL-UNIT-01` 隔离真实 unit 取证 | 在隔离 UUID transient unit（`/run/systemd/transient/`、`--collect`、完全私有、不碰业务 unit）上取得 adapter 的真实三元组、`unit-retained`、`ActiveState=failed`、`cgroup.events/populated` 与 51 秒窗口上界实测；先 `tree /run/systemd/transient/` 与 `systemctl list-units` 核对目标未占用，再按用户点名范围执行 | **必须由用户明确授权真实 unit 创建/停止/回收**，本批及前两批均未申请；授权前只做只读准备与方案评审，不预演 stop 命令 |
| **P2（依赖 P1）** | 解除 BLOCKED 的评估 | 用 P1 实机证据复核 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的六点门槛与八条硬约束，决定是否进入真实三角色 Native 产品组合实验 | P1 证据齐全且 `deploymentReady` 仍为 false 时，先做安全评审再决策，不自动翻绿 |

建议的下一批从 **P0** 开始：它是唯一能在既有授权边界内继续推进、且能把本批遗留的两个端到端分支补齐的完整闭环；P1 的用户授权未到位前不启动，不以替身证据替代。

## M-P2-NATIVE-STARTUP-ADAPTER-01：生产启动期 adapter 合同验收（2026-11-13）

> 证据等级：**本机受控注入**。本批不创建、启动、停止或回收任何真实 systemd unit，不执行真实 `systemctl` / `systemd-run` / `kill` / `pkill` 命令。所有 `show` 与 `stop` 都是 JS 替身；三个空转 Node 子进程只提供真实 `/proc` 身份（PID / startTime），不承载 unit 身份变更，并由 `t.after` 与 stdin EOF 双重清理。结论只覆盖生产 driver 代码层，**不替代真实 unit 上的三元组证据**，不改变 BLOCKED 裁定。

### B1 批次选择与授权边界

| 上一批 A6 候选 | 本批裁定 |
|---|---|
| 在隔离 UUID transient unit 上取得启动期 adapter 的真实身份/提交/退出三元组 | **不执行**：前置是用户单独点名的真实 unit 授权，本批不申请、不预演、不以替身冒充实机证据 |
| 生产 adapter 三个方法在 `test/` 中零覆盖 | **本批执行**：同一授权边界内独立可闭合，不依赖任何真实 unit 或外部系统写入 |

按 `AGENTS.md` 第 6 节「某个子任务被阻塞但其他独立任务可以继续时应继续推进」，选择后者作为完整 Milestone；`M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 结论、八条硬约束与 C1–C4 证据等级不变。

### B2 修正的真实缺陷

`src/worker-systemd.cjs` 的 `operation()` 把内部异常归一化：
```js
catch (e) { if (/^WORKER_(SYSTEMD|STARTUP_ABORT)_[A-Z0-9_]+$/.test(e.code || '')) throw e; fail('WORKER_SYSTEMD_UNVERIFIED'); }
```
原字符类 `[A-Z_]` 漏掉数字，`WORKER_STARTUP_ABORT_E2_FORMED`（启动期 E2 文件已形成）被降级为泛化的 `WORKER_SYSTEMD_UNVERIFIED`，使上层无法区分「E2 权限已形成」与「一般性未核实」。这与上一批在 `executeStartupAbort()` 中修的正则同源；本批统一允许数字并新增断言 `{ code: 'WORKER_STARTUP_ABORT_E2_FORMED' }` 锁住该行为。未改其他错误码、未放宽任何拒绝条件。

### B3 注入 harness 与硬门禁

`test/fixtures/worker-native-startup-adapter-fixture.cjs` 复用 `abortFixture()` 的真实 registry / owner / status / 虚拟双时钟，再叠加生产 `createSystemdInstanceDriver({ startupAbortAdapter: true, ... })`：

* **身份**：每个角色一个真实空转 Node 子进程，`processIdentity(pid)` 读真实 `/proc/<pid>/stat`；`InvocationID` 为 32 位十六进制、`ControlGroup` 为 `user@<uid>.service/app.slice/<unit>`；owner cgroup 刻意与 unit group 互不为父子，以验证 `WORKER_SYSTEMD_STARTUP_GROUP_UNVERIFIED`。
* **命令门禁**：`f.command` 只接受 `--user show <unit> -p ...` 与 `--user --no-block stop <unit>` 两种 argv，其它一律抛 `ADAPTER_FIXTURE_ARGV_REFUSED`；`startupAbortCommand` / `startupAbortQuery` / `command` 三者全部指向注入函数，默认真实 `execFile` 不可达。
* **观察注入**：`/proc/self/cgroup`、`/proc/self/mountinfo`、`<mount><group>/cgroup.procs`、进程 `stat` / `status` / `cgroup` 与 `readdir` 全部为注入文本；`f.onShow` / `f.onStop` / `f.afterStop` 分别控制双快照、命令结果与退出后残留。
* **可复核状态**：`f.calls`（每次命令的 argv / maxBuffer / timeout）、`f.stops`、`f.states`、`f.showIndex`、`f.quota()`、`f.runAdapter()`。

### B4 合同矩阵（27 项）

| 组 | 覆盖 | 关键断言 |
|---|---|---|
| 权限隔离 | 默认 driver / 显式 adapter / 非法参数 | 默认无 `startupIdentity` / `abortStartupUnit` / `observeStartupAbort`；`stop()` 仍 `WORKER_SYSTEMD_STOP_DISABLED`；adapter 无 `stopTerminal`；四类非法 options 全 `OPTIONS_INVALID`；生产 `src/` 全域无 `startupAbortAdapter: true` |
| 身份 | 正常 / absent / 无 permit / 畸形 unit | 两次独立 `show`、真实 `/proc` 身份绑定、`self PID` / 伪造 `InvocationID` / 外部 cgroup / `MainPID=0` / 快照变化 / owner 组重叠全部拒绝，零 stop |
| 提交 | 正常 / 换代 / 不确定 | argv 精确为 `['--user','--no-block','stop',unit]`、`maxBuffer=4096`、`timeout≤1000`；`InvocationID` / `ControlGroup` / `MainPID` 换代与双快照变化 → 0 次 stop；非零 exit / 超长输出 / 空应答 / 抛错均 `WORKER_SYSTEMD_STOP_UNCERTAIN`，不伪造 unit 消失 |
| 观察 | absent / 残留进程 / 残留组 / 换代 | `unitAbsent` 与四项观察标志分离；存活原 PID、非空原 cgroup、替换 `InvocationID` 均不得作为退出证明；观察阶段严格只读 |
| 端到端 | 正常冻结 / 窗口到期 / E2 形成 / ACK 不确定 / 残留组 | 三角色按 `guard→controller→worker` 各一次 stop、三个 0600 配额、`cleanupVerified=true` 且重复调用返回缓存证据；`frozen-window-expired` 时 0 次 show / 0 次 stop；E2 形成时保留 `E2_FORMED` 且 0 配额；不确定 ACK 为 `unknown` 且不重放；残留组降级 `stop-submitted` |

### B5 验证结果

| 项目 | 结果 |
|---|---|
| 新增 `test/worker-native-startup-adapter.test.cjs` | **27/27、fail=0**（单文件两轮；整组回归内 27 项亦全通过） |
| 集中串行回归（14 文件） | **347/352**；5 项失败为 1 项 `p2` CLI 既有红色 + 2 项 `worker-control-registration` + 2 项 `worker-native-product` 长串行负载漂移 |
| 漂移隔离复核 | `worker-control-registration.test.cjs` 单独 **136/136**；`worker-native-product.test.cjs` 单独第二/三次 **10/11 → 11/11**，失败用例在三次运行间不同，且整组中失败的两项在单独复跑中通过 |
| E2 / 窗口重负载 4 文件 | **56/56、fail=0** |
| `npm run check` / `git diff --check` / IDE 诊断 / 替身进程残留 | exit0 / exit0 / 0 条 / 0 个 |
| `node scripts/p2-consistency-audit.cjs --audit` | **11/12、ready=false**；`check-list-complete` `covered=153` / `actual=153` / `0 missing`；唯一失败 `no-production-source-changes` 为未提交的 `src/` 改动 |

红色项按既有裁定如实保留，未删检查项、未改判定逻辑、未提交 Git、未放宽任何断言；负载漂移不虚构为通过，也不通过修改生产逻辑消除。

### B6 遗留、限制与下一批目标

* **仍未取得**：生产 adapter 在真实 systemd 下的身份预采集 / 提交 / 退出三元组；`--collect` 快速 GC 下的 `unit-retained` 终态、`ActiveState=failed`、`cgroup.events/populated`；换代混淆的真实观察；C1–C4 真实产品组合证据；51 秒窗口上界实测。
* **本批限制**：adapter 的 `abortStartupUnit()` 只做「提交 + 独立退出观察」，不宣称原子 systemd stop；注入的 `show` 快照是理想化的两次一致读取，不能证明真实 manager 在并发换代下的行为；`startupAbortCommand` 在生产 driver 中默认等于 `command`（真实 `execFile`），因此**只有显式注入的 harness 允许启用** `startupAbortAdapter=true`，本批已用静态断言锁定生产入口零接线。
* **未改**：51 秒绝对窗口、原 `T`、`60000/5000/70000`、`allowStop=false`、E2 execution/permit 授权模型、普通 Jobs 默认、正式 `lb` 入口、后端选择、`deploymentReady=false`；`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前。
* **下一批候选**：在共享 `test/fixtures/worker-native-startup-fixture.cjs` 上增加可注入 `startupAbortAdapter`（默认关闭、不改变任何既有用例），把 `createNativeProduct()` 启动失败路径接到生产 adapter，形成「产品组合 → 启动期冻结 → 证据」的本机注入闭环；该改动触及多个重负载测试，单独批次以控制回归面。真实 unit 操作仍须用户单独授权，本批不申请。（**当前口径注记**：该候选已由 `M-P2-NATIVE-PRODUCT-ADAPTER-01` 单独批次完成，影响面回归第一组 234/234；真实 unit 授权仍未发生，见本批专章 C1/C7。）

## M-P2-NATIVE-STARTUP-ABORT-01：启动期受限失败收尾与严格交接（2026-11-13）

> 证据等级：**本机受控注入**。本批不创建、启动、停止或回收任何真实 systemd unit，不执行 `systemctl` / `systemd-run` / `kill` / `pkill`，不操作公网、业务 unit、linger，不执行 Git 写操作。所有 stop 动作都是 JS 替身；所有 registry 产物都是私有 0600 文件。结论只覆盖生产代码层与本机注入回归，**不替代 C1–C4 真实产品组合验收**，不改变 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 裁定。

### A1 目标与不变式

| # | 不变式 | 实现 |
|---|---|---|
| 1 | 启动期权限与 E2 权限绝不重叠 | `E2_FILES` = `terminal-offer-v1.json` / `terminal-claim-v1.json` / `lease.json` / `terminal-result-v1.json` / `terminal-finish-v1.json` / `terminal-closed-v1.json`；`verifyStartupAbort()` 与 `assertStartupHandoff()` 都逐一检查，任一存在即 `E2_FORMED` |
| 2 | 只存在于原进程内、不可序列化、无 MCP/Jobs 入口 | `permit = Object.freeze({})` + `WeakMap` 绑定；导出只含受限函数，不含任何 stop 类客户端方法 |
| 3 | 不复用 `allowStop`、不延长原 `T`、不放宽 51 秒窗口 | `issueStartupAbort()` 的 `W = min(untilWall, T, S + 51000)` 与单调上限 `min(untilMono, monoT, S_mono + 51000)` 只收紧；`src/worker-systemd.cjs` 的 `startupAbortAdapter` 独立门禁，从不读取 `allowStop` |
| 4 | 一次性、无重放 | 每 unit 的 `wx` 0600 配额在真实提交动作**之前**原子占用；ACK 丢失、超时、身份变化、重复调用都永久消耗，不重试 |
| 5 | 失败关闭 | 身份/归属/代次/双时钟/固定状态任一未核实即冻结；`deploymentReady=false`、`atomicSystemdStop=false` 恒定 |

### A2 交接临界区（接口与数据流）

```
createNativeProduct.start()
  → createNativeStartup({ startupAbort: true, onAbortPermit, abortClock })
      → issueStartupAbort()                       // owner/generations 固定之后、首次真实提交之前
      → 每角色 queue ACK 后 registerStartupAbortTarget()
      → 成功：once('native-startup-result.json', status='verified')
      → 失败：noteStartupAbortUnacknowledged(未确认角色) → executeStartupAbort() → 冻结证据
  → startupRegisteredVerified 检查
  → releaseStartupAbort(permit, 'startup-verified')
  → await assertStartupHandoff(permit)            // 严格临界区：verified 已有、E2 尚未形成
  → readNativeProduct() → prepareNativeTerminalExecution() → E2 offer/claim/lease 才形成
```

* `createNativeProduct()` 新增 `startupAbort = true` / `onAbortPermit = null` / `abortClock = sampleClock`，三者都做类型校验；`abortClock` 只用于注入双时钟，不改变默认行为。
* `assertStartupHandoff()` 要求 `released=true` + `state='closed'`、`native-startup-result.json.status==='verified'`、六个 E2 文件全不存在，并额外拒绝「已污染 / 已消耗配额 / 已执行过 abort」的权限，避免把失败冻结误当成干净交接。
* 成功路径的 `onAbortPermit` 回调把 permit 交回产品层；失败路径由 `createNativeStartup()` 自行关闭权限，产品层抛出 `WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED` 且附带 `startup` 诊断，绝不进入 E2。

### A3 失败矩阵与四态分离

| 场景 | 行结论 | 顶层结论 |
|---|---|---|
| 三角色身份/配额/提交/观察齐全 | `exit-verified` | `cleanupVerified=true`、`evidencePersisted=true`、`withinWindow=true` |
| 无 `startupAbortAdapter` 的普通 driver | `frozen-no-adapter` | 只冻结与记录，`stopSubmitted=false`，零 stop、零配额 |
| 身份 absent / 快照不一致 | `frozen-identity-unverified` | 仅该角色冻结，不花费配额、不提交 stop |
| ACK 丢失 / stop 命令不确定 | `unknown` | 配额已消耗，`cleanupVerified=false`，绝不重放 |
| 观察缺 `processGone`/`groupEmpty`/`identityMatched`/`snapshotsMatch` | `stop-submitted` | `submitted=true` 不等于退出证明 |
| E2 文件已形成 / 固定 owner 或 status 变化 | `frozen-refused` | 结构化 `refusal` 保留，不降级为 `UNVERIFIED` |
| 冻结时窗口已到期 | `frozen-window-expired` | 连身份探测都不做，`b.poisoned=true`，禁止任何 stop |
| 迟到异步回执（观察阶段越过 W） | 行仍可 `exit-verified` | `windowExpiredAtFinish=true`、`withinWindow=false`、`cleanupVerified=false`，证据仍可持久化 |
| 证据文件冲突 | 行仍可 `exit-verified` | `evidencePersisted=false`、`cleanupVerified=false`、`unverifiedTargets>=1` |
| 未确认的 queue ACK / 零目标 | 行不含该目标 | `unacknowledged` 原样入证据，零目标也记为未核实，不因空集合误报成功 |
| 双时钟回拨 | 权限 `poisoned` | `CLOCK_CHANGED`，随后任何 `executeStartupAbort()` 一律 `PERMIT_INVALID` |

`frozen` / `stop-submitted` / `exit-verified` / `cleanup-unverified` 四个状态与 `evidencePersisted` 分开报告；`decisionClockAt`、`frozenMonotonicUs`、`decisionMonotonicUs`、`deadlineMonotonicUs` 提供墙钟与单调两套证据。磁盘上的证据文件不自证持久化（`evidencePersisted=false`），只有进程内返回值在 `once()` 成功后为 `true`，避免写入中途失败却留下成功声明。

### A4 本机注入资产

* `test/fixtures/worker-native-startup-abort-fixture.cjs`（新增）：私有 0700 目录 + 真实 `openInstanceRegistry()` + 0600 `launch-owner.json` / `launch-status.json`；可控 `clock.now/advance/rewind`；`arm/register/unacknowledged/writeE2/setState/run/result/quota`；`driver.startupIdentity` 支持 `verified` / `absent` / `unverified`，`abortStartupUnit` 支持 `ack` / `lost-ack` / `throw`，`observeStartupAbort` 支持观察字段覆盖与 `beforeObserve` 迟到回执钩子。
* `test/worker-native-startup-abort.test.cjs`（新增）：28 项，覆盖权限形状与窗口、六种 E2 文件逐一拒绝交接、正常 adapter、无 adapter、两类身份失败、ACK 丢失/不确定、四类观察缺失、固定状态篡改、配额一次性、时钟回拨、窗口到期、迟到回执、证据冲突、未确认 ACK、零目标、失败冻结不可交接。
* `test/worker-native-product.test.cjs`：主用例断言成功交接后 permit 已释放、`releaseReason='startup-verified'`、无 abort 证据、E2 offer 已形成且同一 permit 二次交接被 `E2_FORMED` 拒绝；新增启动失败用例断言 `failureStage='submit-guard'`、三角色各一次提交、零真实 stop、无 E2 offer、`frozen-no-adapter` 证据与 `unverifiedTargets=3`。

### A5 验证结果

| 项目 | 结果 |
|---|---|
| 新增失败矩阵（`--test-concurrency=1`，两轮） | **28/28、fail=0** |
| 产品组合文件（含新增用例） | **11/11、fail=0** |
| 定向串行回归第一组（12 文件，文档更新前） | **312/314**；失败为「当前状态段重复标志导致注入用例无法构造失败」+ `p2` CLI 红色 |
| 定向串行回归第一组（12 文件，文档更新后） | **309/314**；代码未变，新增 4 项为长串行负载下既有墙钟 / 账本观察时序用例漂移（该组仅 `p2-consistency-audit.test.cjs` 读取计划文档） |
| 文档敏感三文件复核 | **32/33**；唯一失败为 `p2` CLI 红色 |
| `worker-control-registration.test.cjs` 单独串行复跑 | **135/136**，失败用例与整组复跑时不同，属该文件历史已知的 `LEDGER_OBSERVATION/CURRENT/IDENTITY` 竞争 |
| 定向串行回归第二组（5 个重负载文件） | **67/67、fail=0** |
| `npm run check` / `git diff --check` / IDE 诊断 | exit0 / exit0 / 0 条 |
| `node scripts/p2-consistency-audit.cjs --audit` | **11/12、ready=false**；`check-list-complete` 已由 2 missing 修为 0 missing，唯一失败 `no-production-source-changes` 是本批 4 个未提交的 `src/` 改动 |

`no-production-source-changes` 与对应 CLI 用例按既有裁定如实保留红色：未删检查项、未改判定逻辑、未通过提交 Git 刷绿。「当前状态段重复标志导致注入用例无法构造失败」是上一批文档遗留，本批把当前段收敛为单一边界标志后该注入用例恢复为通过；历史原文仍保留。第一组整组复跑新增的时序漂移不虚构为通过，也不通过放宽断言或修改生产逻辑消除。

### A6 遗留问题、限制与下一批目标

* **仍未取得**：C1–C4 真实产品组合证据；`stopTerminal` 真实提交后的原 PID/cgroup/InvocationID 退出证明；两个生产 submitter 在真实 systemd 下的三角色组合行为；51 秒窗口上界实测；`unit-retained` 终态、`ActiveState=failed`、`cgroup.events/populated` 的实机证据。
* **本机制的边界**：`startupAbortAdapter=true` 时才暴露 stop 动作，默认路径只冻结与记录；即便 adapter 可用，其 `abortStartupUnit` 也只做「提交 + 独立退出观察」，不宣称原子 systemd stop；真实 unit 上的行为、快速 GC 与换代混淆尚无实机证据。
* **未改**：51 秒绝对窗口、原 `T`、`60000/5000/70000`、`allowStop=false`、E2 execution/permit 授权模型、普通 Jobs 默认、正式 `lb` 入口、后端选择、`deploymentReady=false`；`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前。
* **下一批目标**：若用户单独点名授权，先在隔离 UUID transient unit 上取得启动期 adapter 的真实身份/提交/退出三元组证据，再评估是否具备解除 BLOCKED 的条件；在此之前不申请真实 unit 操作、不预演停止命令、不降低证据等级。（**当前口径注记**：该授权未发生；`M-P2-NATIVE-STARTUP-ADAPTER-01` 已在既有授权边界内改为闭合「生产 adapter 合同零测试覆盖」这一独立缺口，真实 unit 三元组证据与 BLOCKED 裁定仍不变，见本批专章 B1/B6。）

## M-P2-REVIEW-REPAIR-01：事实纠偏与原生取证可行性设计（2026-11-12）

### R1 当前开发决策（本章覆盖此前错误事实，不改写历史选项）

长期产品目标继续采用历史架构 C（显式维护交接、已确认结果归档、严格失败关闭）；历史 A 只用于研发取证，B 仍拒绝。用户原话“A+C、拒绝 B”保留，不映射成 `N4-A+N4-C`，不重新裁定旧方向。`N4-D` 仍仅表示当前真实执行冻结。后续使用本章的具名里程碑和 `DEV-*` 编号，禁止继续用无定义域的 A/B/C 表示新决策。

8 条硬约束原文仍以 N8.1 为准，全部保持。本次用户已授权规划调整、文档/只读评估修复、本机回归与可行性研究；不从该授权推导真实 unit、公网、完整 C3-B、ROLLOUT、P3 或 Git 写操作权限。

| 旧结论 | 当前核实事实与依据 | 对开发决策的影响 |
|---|---|---|
| C4 必须 `allowStop=true`，因此不可达 | `worker-systemd.cjs` 的普通 `stop()` 检查 allowStop；`stopTerminal()` 经 `worker-terminal.cjs verifyNativeTerminalAction` 独立检查原 execution/permit/READY/阶段/代次 | 撤销“allowStop 使 C4 不可达”的结论；合法 capability 不是实际操作授权，产品组合 C4 仍未验收 |
| 两类 handoff 没有共同编排者 | `worker-product.cjs session.handoff` → replace → `worker-product-controller.cjs closeChild('handoff')` → `worker-product-mcp.cjs finish` → `maintenanceHandoff` → 服务侧排空；旧子进程退出后 spawnChild，owner verifiedOpen | 复用现有实验编排，不新造重复编排层；正式入口与真实原生验证仍缺失 |
| 常量 60/70 秒意味着每次必耗时；startup 45+15 | `worker-terminal.cjs execute/observeClosed` 可提前完成；`worker-native-startup.cjs start/check` 将登记纳入总启动截止 | 撤销普遍物理不可能的证明；保留“51 秒最坏失败收尾尚未证明”，不凭一次成功判断可执行 |
| 固定名、不允许 UUID | `worker-instances.cjs nameFor/allocate` 使用随机 generation UUID 的固定格式，submitter 确实未带 `--collect` | 工程缺口是 collection 兼容性，不以允许固定名/无 collect 作为解法 |
| 全仓没有 A+C；E6 setup 范围存疑 | N8.1/W1 已有 A+C；“0 命中”仅为补记前快照。setup CLI 范围同时含管理写入与 list/unreachable 只读分支 | 历史记录加时点解释；稳定引用到符号/章节，读取整个范围再判定，不只抽首行 |

以上源码核对等级为**本机（静态）**，关联 `WPC-EV-02`/`WPC-EV-04`；编号、引用和审计为五类事件的治理边界，不伪造事件执行证据。C 层真实产品组合 C1–C6 仍缺失；本机及 lab 证据均不得升格，D 层不得由 A/B/C 层替代。

### R2 已执行的下一步批次与完成标准

本批以“修复事实模型 → 修复只读评估 → 锁定实际授权/交接行为 → 研究自动回收证据边界”为一个完整 Milestone，已完成；不代表 `M-P2-NATIVE-01` 完成。

| Task | 实际交付 |
|---|---|
| RR-01 契约纠偏 | `docs/WORKER_PRODUCT_CONTRACT.md` 5.1/11 区分已有实验编排和未交付正式入口；提示词补记，不改历史正文 |
| RR-02 评估修复 | `scripts/c3b-window-plan.cjs --assess` v2 分开输出 verifiedMechanisms、工程缺口、硬禁止、授权条件和未证明最坏上限；移除错误 allow-stop 冲突；`feasibility=unverified`、status 仍 blocked；历史 `--plan` 标记 executionProhibited，不再推荐任何执行替代命令 |
| RR-03 元数据修复 | `scripts/rollout-design-review.cjs` 修正 GATES 原因、objectiveSource 与 setup 清点描述；`runRolloutReadinessCheck()` 与 HEAD 逐字符相同 |
| RR-04 原生权限回归 | `test/worker-native-product.test.cjs` 在原成功用例中断言普通 stop 默认禁用、伪 terminal capability 不提交停止，随后合法原生终止仍可完成；保留错误代次/丢 ACK/残留组/撤权/owner 死亡回归 |
| RR-05 回收证据研究 | `test/worker-systemd.test.cjs` 新增 v1/v2 × 原目标消失/原进程存活/组残留/层级不可读/替代代次矩阵；只用注入查询，不能把 unit not-found 单独当作退出证明 |
| RR-06 评估消费者回归 | `test/c3b-window-plan.test.cjs` 验证分类和 CLI 输出、硬冻结；`test/real-unit-triple-check.test.cjs` 不再依赖旧“六条冲突”的数量断言 |

### R3 后续路线与下一批候选设计

当前主线：本批纠偏与本机研究（已完成）→ `M-P2-NATIVE-COLLECT-01` 原生 collection 适配候选（设计已列出、尚未实施）→ `M-P2-NATIVE-BOUND-01` 51 秒失败边界复核 → 符合约束的真实产品组合验收（当前无获准方案）→ ROLLOUT → P3。后两项研究不自动解除 N5，也不把完整 C3-B 换名执行。

**collection 候选的具体范围**：

1. 仅研究 `src/worker-submission.cjs commandArgs` 和 `src/worker-native-control.cjs submit` 使用 `--collect` 的原生适配；保持随机 generation 名称、原 registry/context/permit/E2、原 `T`、全部时间常量和默认 Jobs。不增加正式开关、CLI 后端或公网路径。
2. 复用 `src/worker-systemd.cjs inspect/groupEmpty` 对原注册身份、原 PID、控制组层级及成员的核验；not-found 不能单独判通过。已有分支不代表实际 systemd GC 行为已验证，尤其 GC 后属性完整性、查询非零退出码及原进程退出的采样竞态仍待验证。
3. 扩展现有 submission/control/systemd/native-product 的注入式用例：成功收集、失败收集、缺属性、原 PID 仍活、嵌套组残留、同名换代、查询权限失败、丢 ACK；所有不确定状态保留 unverified/unknown，不重发 E2。
4. 完成该候选也只得到**本机**证据（EV-02/EV-04），不产生产品组合 C 层通过；不自动授权真实提交。
5. 如进入源代码实施，`no-production-source-changes` 会按现有规则因未提交 src 修改变红。应如实记录输入变化，不删检查、不强制 ready、不通过自行提交刷绿；该现象与机制回归测试失败分开报告。

**51 秒边界的前置证明义务**：窗口从首次变更起到全部本次进程/子进程、端口、socket 和组的收尾验证均不得超过 51 秒；不能把观察超时或返回 unknown 当作资源已退出；不能将失败后的清理移到窗口外；不能用修改常量、延长窗口、开启 allowStop、第二个 lab 阶段或重建 permit 来闭合。当前 cleanup/observation/RuntimeMax 的上限本身不能提供该保证；owner 死亡、查询不可达、停止确认丢失、残留子进程都必须逐项证明。证明失败则候选冻结，不进入真实测试；不引入未经评审的 watchdog 或额外 kill 授权。

**冻结与回退**：范围触及任一硬约束、未知代次或未验证清理时停止候选推进；保留证据与原 lease，不补成功；源码/文档回退只撤销新批次补丁，不能 restore/reset 已有用户修改。真实运行当前未启动，无运行回退动作可执行。

### R4 后续投入选项（非旧 N4 选项，尚未替用户选择）

| 选项 | 具体范围与收益 | 风险/不能解决什么 | 授权与里程碑 |
|---|---|---|---|
| `DEV-COLLECT`（建议） | 按 R3 做原生 collection 适配的本机实现与负例验证；先消除明确的工程缺口 | 可能验证后仍因 51 秒失败边界停住；不能直接通过 NATIVE；src 改动会使状态审计按原规则变红 | 涉及上述两个 submitter 及必要测试；本批未实施该源代码候选。选择该投入后继续本机开发，真实操作仍须另行授权 |
| `DEV-BOUND` | 先深化 owner 死亡/ACK 丢失/组残留的静态与注入式有界性研究，再决定是否投入 adapter | 更早判断现有安全机制是否有可行路径；短期不消除 collect 缺口，也不保证能形成实机方案 | 不改生产 src/常量/权限；仅 P2 研究，不能将不可能性推断当真实验收 |
| `DEV-HOLD` | 停止新增 Worker 研发投入，保留普通 Jobs 与现有实验实现；Worker 原生验收继续冻结 | 不再消耗 adapter 开发时间，但产品化延期且 C 层证据缺口保持 | 无需真实操作；不改变长期方向 C，不把里程碑取消或标完成，ROLLOUT/P3 仍阻塞 |

这是一项后续研发投入选择，不要求用户重选历史 A+C，也不请求放宽任何硬约束。下一批代码范围与审计输入变化已在上表说明；真实验收仍须先拿出可评审方案，再单独取得点名操作授权。

### R5 本批验证与实际边界

- 六文件串行命令：`node --test --test-concurrency=1 test/c3b-window-plan.test.cjs test/real-unit-triple-check.test.cjs test/rollout-design-review.test.cjs test/worker-handoff-contract.test.cjs test/p2-consistency-audit.test.cjs test/worker-native-product.test.cjs`：**56/56、fail=0、exit0，150.737 秒**。其中 native 实验工厂走真实本机子进程与注入 manager/cgroup，等级**本机**、事件 EV-02/EV-04，不能当真实 systemd 产品组合。之后对历史 plan 增加显式禁止标志，另用下述定向命令验证，不拼接成一次全仓结果。
- 批末定向命令：`node --test --test-concurrency=1 test/c3b-window-plan.test.cjs test/worker-systemd.test.cjs`：**54/54、fail=0、exit0，7.273 秒**，包含 v1/v2 的 10 个回收子场景及历史 plan 的 executionProhibited 断言；与上次 56/56 分别记录，不相加为全量测试。
- 最终规划回归：`node --test --test-concurrency=1 test/p2-consistency-audit.test.cjs` **12/12、fail=0、exit0，6.304 秒**；`git diff --check` exit0，三份相关 Markdown 的 fence、表格列数、相对文件链接扫描均通过。
- 规划更新后 `node scripts/p2-consistency-audit.cjs --audit`：**12/12、ready=true、exit0**，`findings.sourceChanges=[]`，`executionAuthorized=false`、`deploymentReady=false`、`sideEffects.fileWrites=0`、`gitMutations=0`；判定规则未改。
- ROLLOUT 只读 `--check`：**10/11、ready=false**，唯一失败 production-units-inactive（bridge inactive、tailscaled active）；不推断公网已关闭或仍开放，不启停任何 unit。
- `npm run check`：exit0。没有运行全仓 `npm test`，不宣称历史 funnel/DIAG1/批量删除问题已解决。
- 本批未改 `src/`、配置、8 条硬约束、普通 Jobs 默认或 deploymentReady；未执行真实 unit、公网、完整 C3-B、ROLLOUT、P3、Git 写操作。此前三处未提交成果以增量方式保留；新增修改见 RR-01..06。

## M-P2-NATIVE-PRODUCT-PAIR-PREP-01：真实三角色产品组合验收准入准备（2026-11-13）

> **正式裁定：BLOCKED。不批准真实三角色 Native 产品组合实验。** 直接原因：在 Worker/Controller/Guard 已部分启动、但原生 E2 execution/permit 尚未形成的失败路径中，当前尚无经过证明的、符合既定授权且在 51 秒内有界的主动收尾方案。本批为只读收敛与文档/静态文字同步，**未创建、启动、停止、回收任何真实 unit，未实施任何收尾机制，未改生产 `src/`**；不通过重命名实验、拆分窗口或降低证据等级改变结论。用户补充说明 GitHub 已在另一会话同步，本批不专门检查或修复 Git 状态、不执行 Git 写操作。

### P1 授权缺口（六条源码核对，BLOCKED 依据）

| # | 核对结论 | 源码依据 |
|---|---|---|
| 1 | `createNativeStartup()` 按 `['worker','controller','guard']` 顺序经两个生产 submitter 提交真实 transient unit（现各带一次 `--collect`），成功后 `native-startup-result.json` 固定 `snapshotOnly:true`、`readyNotificationSent:false`、`controllerAdmitted:false`、`cleanupVerified:false`；E2 execution/permit 只在此之后的 `prepareNativeTerminalExecution()` 形成，CLAIM / `lease.json` / ledger active / publication 全部在 `execute()` 内写入。**因此存在「三个真实 unit 已 active、E2 尚未形成」的真实窗口** | `src/worker-native-startup.cjs:105-148`；`src/worker-native-product.cjs:18-36`；`src/worker-terminal.cjs:332-345,385-423` |
| 2 | `stopTerminal()` 是 `nativeProduct` 专属方法，动作前后都调 `verifyNativeTerminalAction(registry, execution, permit, expected, 'stop', {executionId, reason})`，要求原 `execution` 对象、原进程内 `permit` 与合法 E2 事件；无 permit 即不可用 | `src/worker-systemd.cjs:311-336` |
| 3 | 普通 `stop()` 第 340 行 `if (!allowStop) return Promise.reject(new Error('WORKER_SYSTEMD_STOP_DISABLED'))`；默认 `allowStop=false` 恒拒，用户禁止开启 | `src/worker-systemd.cjs:338-356` |
| 4 | 生产角色 `worker-native-role.cjs` / `worker-native-worker.cjs` 无 `gate.json` 自退出机制（全 `src/` 检索 0 命中），只有 owner 存活 / claim 剩余 / SIGTERM 等被动失效检查；`stagedUnitProperties` 的 `RuntimeMaxUSec` 由 `remainingMs` 派生，`LIMITS.windowMs=1800000`（30 min）、guard `RuntimeMaxUSec=60000000`（60 s）、普通角色 `TimeoutStopUSec=15000000`（15 s），product controller 的 `runtimeUs = startupUs + cleanupMs*1000` 可长于 51 s。`--collect` 只负责退出后卸载 unit，不触发停止。**属被动生命周期，不能替代 51 秒有界主动收尾证明** | `src/worker-systemd-policy.cjs:3-16`；`src/worker-native-control.cjs:56-61` |
| 5 | M3 的 PASS 是**合成单角色 `Type=exec`** 的隔离 systemd GC 验收（`RuntimeMaxSec=45`、合成角色读 `gate.json` 自退出），既不含生产 submitter、三角色 `Type=notify` guard / `NotifyAccess=main`、真实登记/READY/准入/终止链，也不覆盖启动期失败路径。**不能替代生产三角色失败收尾** | M3 专章 R1–R9、D6；`scripts/real-unit-triple-check.cjs:39-65`（声明 `NOT the createNativeProduct combination`） |
| 6 | 51 秒窗口 `acceptanceWindow(NATIVE_ACCEPTANCE_WINDOW_MS)` 只在 `prepareExecution(options, native=true)` 构造；起点 `S` 是 `execute()` 内 `used=true` 之后 `budget.now()` 的首个双时钟样本（`window?.open(now)`），`W=S+51s`。`createNativeStartup()` 的提交/进入/worker readiness/pair binding/registration 全程发生在 `S` 之前，**窗口不覆盖前置启动全程** | `src/worker-terminal.cjs:115-118,332-339,411-417`；`src/worker-native-product-scope.cjs` |

**结论**：六条全部成立；`S` 之前的部分启动失败无法由 `stopTerminal()`（无 permit）或 `stop()`（默认禁用）合法收尾，也没有 ≤51 s 的已授权主动收尾机制，故维持 **BLOCKED**。

### P2 交付 1：预期执行命令清单（**全部未授权执行**）

> 以下仅为**预演清单**，说明未来单独授权时应点名的命令类型与取证顺序；本批不执行其中任何一条。生产 submitter 的 argv 取自当前源码 `src/worker-submission.cjs:124-131` 与 `src/worker-native-control.cjs:71-77`。占位符：`<UUID>` = `crypto.randomUUID()` 去连字符的 32 位小写十六进制；`<RUN_DIR>` = `$HOME/.local/state/localbridge-linux/real-unit-pair-<UUID>`；`<UNIT_ROLE>` = `lb-realpair-<UUID>-<role>.service`；`<NODE>` = `process.execPath`；`<MAIN_PID>` / `<CONTROL_GROUP>` / `<CGROUP_MOUNT>` 取自身份预采集。

| 阶段 | 命令类型 | 状态 |
|---|---|---|
| 0 只读预检 | `systemctl --user show -p Version`；`systemctl --user list-units --all --no-legend --no-pager 'lb-realpair-*'`；`systemctl --user show <业务 unit> -p ActiveState -p MainPID`（只快照，不写入）；`id -u`；`cat /proc/sys/kernel/random/boot_id`；`cat /proc/self/mountinfo` | 未授权 |
| 1 原 Owner 与测试 registry 生成 | 私有 700 `<RUN_DIR>`、600 证据文件、UUID 派生三 unit 名、原 Owner 身份六元组与原始绝对 `T`；由显式 owner-only `createNativeProduct()` 组合在进程内完成，无额外 CLI | 未授权 |
| 2 三角色提交 | 每角色恰好一条 `systemd-run --user --collect --no-ask-password --no-block --unit=<UNIT_ROLE> --property=Type=... --property=NotifyAccess=... --property=KillMode=control-group --property=SendSIGKILL=yes --property=Restart=no --property=UMask=0077 --property=NoNewPrivileges=yes --property=TimeoutStartSec=... --property=TimeoutStopSec=... --property=RuntimeMaxSec=... --property=WorkingDirectory=<RUN_DIR> --property=Environment=PATH=/usr/bin:/bin --property=UnsetEnvironment=... -- <NODE> <ENTRY> <ROLE> <RUN_DIR>`；worker → `src/worker-native-worker.cjs`，controller/guard → `src/worker-native-role.cjs`；严格 `worker→controller→guard` 顺序 | 未授权 |
| 3 身份预采集 | 每角色连续两次 `systemctl --user show <UNIT_ROLE> -p LoadState -p ActiveState -p SubState -p MainPID -p InvocationID -p ControlGroup -p Type -p NotifyAccess -p ExecMainStartTimestamp -p ActiveEnterTimestampMonotonic -p RuntimeMaxUSec -p TimeoutStopUSec`；`cat /proc/<MAIN_PID>/stat`、`/status`、`/cmdline`、`/cgroup`；`cat <CGROUP_MOUNT><CONTROL_GROUP>/cgroup.procs`；`cat /proc/sys/kernel/random/boot_id` | 未授权 |
| 4 组合内阶段 | `createNativeStartup().start()` → `readNativeProduct()` → `prepareNativeTerminalExecution()` → `createLocalProductSession()`；E2 `execute()` 内由 guard 自身 MainPID 发 `READY=1`，manager 侧独立观察 `active/running` 且 `ActiveEnterTimestampMonotonic!==0`；准入只在 `src/worker-launch.cjs` 的 `driver.admit()` / `phase='admitted'` 判定。**均为进程内行为，无 shell 命令** | 未授权 |
| 5 终止与回收 | **无已授权命令。** `stopTerminal()` 需合法 E2 execution/permit；`stop()` 默认被 `allowStop=false` 禁用；启动期 E2 未形成时两条路径都不可用。本批**不**补充裸 `systemctl stop`、裸 PID kill、`pkill`、`reset-failed`、实验 gate 自退出或任何变相清理路径 | **缺口 / BLOCKED** |

禁止项（沿用 M3 与 `scripts/real-unit-triple-check.cjs`）：`daemon-reload`、`enable/disable`、`linger`、`set-property`、`reset-failed`、`scripts/lb start|stop|restart|panic`、固定名 unit、按裸名 kill、`pkill node`、公网 / Tailscale Funnel / Cloudflare、业务 unit 写操作、Git 操作、完整 C3-B、ROLLOUT / P3。

### P3 交付 2：`WPC-ACC-C1..C4` 独立证据矩阵

| 编号 | 通过条件（契约 § 8 C 层） | 当前已具备的本机 / lab 证据 | 缺少的真实产品组合证据 | 本批裁定 |
|---|---|---|---|---|
| C1 三角色身份与归属 | 真实 unit / `InvocationID` / `MainPID` / cgroup；同名换代、未知调用者、错误组一律不提交/不接管 | 本机注入：`test/worker-native-startup.test.cjs` 三角色 argv 与早期 GC `unverified`、`test/worker-systemd.test.cjs` 换代/替代代次拒绝；lab：`scripts/real-unit-triple-check.cjs` 三个 UUID unit 独立身份；M3 `generation` 场景旧 binding 拒绝（**合成单角色**） | `createNativeProduct` 组合下三个真实 unit 的六元组绑定，及同名换代 / 未知调用者 / 错误组拒绝在**同一代次**上的观察 | 未取得，不得升格 |
| C2 READY 与准入 | 原 guard 发送 + manager 独立观察；登记成功或 notify 回调 ≠ READY 已接受 | 本机：`startupRegisteredVerified:true` 固定 `readyNotificationSent:false` / `controllerAdmitted:false` / `snapshotOnly:true`；M2-W5、DEV-COLLECT early-GC `unverified`；lab：合成 guard 由自身 MainPID 发 `READY=1` | 产品组合下 manager 侧 `active/running` + `ActiveEnterTimestampMonotonic!==0` 独立观察，并证明登记/notify 回调不等于准入 | 未取得，不得升格 |
| C3 终止链与控制组排空 | 原进程退出 + cgroup 组空 + 外部核验；ACK / receipt / 组观察任一缺失即未核实 | 本机：`test/worker-systemd.test.cjs` `unit-collected` / `unit-retained` 双分支、M2-W7b/W8 残留组拒绝；M3 真实 `unit-collected`、残留 2 PID 清空、双 `show` 快照（**合成单角色**） | 产品组合下 ACK + receipt + 原 PID `/proc` 缺席 + 原 cgroup 递归空 + 外部核验 + 两次 `show` 快照齐全的终止链 | 未取得，不得升格 |
| C4 原生退出证明 | `stopTerminal` 提交后的外部观察；`submitted=true` 不得单独宣布成功 | 本机：`{submitted:true, stopped:false}` 注入、`observeClosed()` 的 `verified:true, released:true` 断言、`unit-retained` / `unit-collected` 受控注入 | **真实产品组合证据完全缺失**：`stopTerminal` 提交后原 PID / 原 cgroup / 原 `InvocationID` 匹配的外部退出证明 | 未验收 |

`WPC-ACC-C5`（owner 失效与共同截止）、`C6`（显式维护交接 `WPC-EV-02` 守恒）与 D 层入口/客户端证据**独立保留**，不由 C1–C4 推导；M3 合成 GC、启动登记成功、简单 `systemctl stop` 均不能等同 C3/C4 产品链路通过。C1–C4 的每一项都必须标为「真实产品组合」等级，lab 与本机注入证据不得升格。

### P4 交付 3：失败冻结与回退分析

| 场景 | 冻结规则 | 可保留的只读证据 | 收尾结论（BLOCKED 下） |
|---|---|---|---|
| 启动失败（任一角色 `submit` / `entered` / readiness 未核实） | 立即 `abort.abort()`，写 `native-startup-result.json` 为 `status=unverified`、`failureStage`、`startupRegisteredVerified=false`；不再提交后续角色、不重试、不重建 Owner | 已提交角色的 `queueAcknowledged` ACK、`attempted` 列表、失败阶段码 | 已 active 的真实 unit **无合法 E2 permit**，`stopTerminal()` 不可用、`stop()` 默认禁用 → **冻结并报告 `cleanupVerified=false`**，不补裸 stop/kill |
| Owner 死亡 | 组合链失去原进程内 permit；不重建 permit、不接管、不放行准入 | 原 Owner 六元组、`clockAnchor`、原 `T`、私有 600 证据 | 同上；被动 `RuntimeMaxSec` / 原 `T` 自然归零**不**作为有界主动收尾证据 |
| E2 未形成（本批核心阻塞） | 三个 unit 可能已 active，但 CLAIM / `lease.json` / publication 尚未在 `execute()` 内写入；冻结全部新入口与新 run，只处理仍可核实的当前 generation | 三角色 `show` 快照、`InvocationID` / `MainPID` / `ControlGroup`、`/proc` 与 cgroup 读取、unit 与进程归属清单 | **无已授权、合法、有界收尾路径**：不得用 `allowStop=true`、裸 `systemctl stop`、裸 PID kill、`pkill`、`reset-failed`、实验 `gate.json` 或按裸 unit 名批量清理绕过；保持 `cleanupVerified=false`，等待单独授权的收尾机制 |
| ACK 丢失 / 结果不明 | 一次性 `wx` 配额在执行命令前原子占用，ACK 丢失即视为已消耗；不二次 stop、不重放、不续期 | 配额文件、命令记录、`action-unknown` 冻结记录、补采的 `show` / PID / cgroup 快照 | 同上；归属不明即停止自动清理 |
| 残留组 / 换代混淆 | 原 PID 仍在或原 cgroup 非空即拒绝判为清理完成；新旧 `InvocationID` 不匹配即冻结全部停止，绝不按裸 unit 名清理替换代次 | 原 PID `/proc`、cgroup `cgroup.procs`、两次 `show` 快照、原 `InvocationID` | 同上；`unit not-found`、`MainPID=0`、cgroup 目录不存在三者均不得作为单独成功证据 |

通用回退边界：只清理本次 UUID 前缀、身份六元组核实一致、且位于 `<RUN_DIR>` 内、摘要匹配的资源；不触碰业务 unit、Tailscale 身份、其他 job、全局配置、linger、公网规则；不可核实的清理保持 `unverified` 并保存在私有 600 证据中，不自动公开、重启、续期或重放。**上述任何场景都没有可执行的停止类命令，正是 BLOCKED 的实质。**

### P5 交付 4：隔离范围、资源上限、原 `T` 与 51 秒窗口起点的区别

| 维度 | 范围 / 上限 |
|---|---|
| unit | 最多 3 个 UUID transient unit（`lb-realpair-<UUID>-{worker,controller,guard}.service`），每角色恰好一次提交、`--collect` 各一次、`Restart=no`、`KillMode=control-group`、`SendSIGKILL=yes`、`UMask=0077`、`NoNewPrivileges=yes`；无固定名、无持久 unit、无 `[Install]`、无 `daemon-reload`、无 `enable/disable` |
| 身份 | 每角色 `unit / InvocationID / MainPID / ControlGroup / startTimeTicks / bootId / uid` 七元组预采集，两次 `show` 快照；换代即冻结 |
| 文件 / socket / 端口 | 单个私有 700 `<RUN_DIR>`（`~/.local/state/localbridge-linux/` 下），全部证据 600；私有 Unix socket（`worker.sock`、`native-product-*.sock`）与私有 loopback MCP 子端口**仅在本 run 内**且退出后独立核验；workspace 固定为 `<RUN_DIR>`；不写 `~/.config/systemd/user` |
| 网络 / 系统 | `Environment=PATH=/usr/bin:/bin` + `UnsetEnvironment=NODE_OPTIONS NODE_PATH LD_PRELOAD LD_LIBRARY_PATH BASH_ENV ENV`；无公网、无 Tailscale Funnel / Cloudflare、无 linger、无业务 unit 写操作、无 systemd 全局配置变更 |
| 动作配额 | 每 unit 全程最多一次停止类动作（`wx` 原子占位、ACK 丢失也消耗）；**本批为 0 次**，因为无合法 E2 permit |
| 观察窗 | 51 秒绝对上限（沿用 M3 / C3-B 窗口）；`guard RuntimeMaxUSec=60000000`、普通角色 `TimeoutStopUSec=15000000` 属生产属性，不受该观察窗缩短 |
| 业务隔离 | 业务 unit `localbridge.service` / `localbridge-tailscaled.service` 只做前后只读快照，要求 `unchanged=true` |

**三种时间基准不得混同**：
- **原 `T`** = `Date.parse(scope.binding.deadline)`（源自 `registry.context.deadline`）：本次授权的**绝对墙钟截止**，全程不变；`RuntimeMaxUSec` 由 `T - now` 派生，上限 `LIMITS.windowMs=1800000`（30 min）。
- **`S` / `W`** = E2 `execute()` 内 `used=true` 后 `budget.now()` 首个双时钟样本 / `S + 51000ms`：M1/M2 的 **Native Terminal 51 秒绝对帽**，只收紧不延长，且**只在 `prepareExecution(native=true)` 构造**，起点在启动/登记之后。
- **`S_gc` / `W_gc`** = M3 隔离实验每场景独立观察窗（`LIMIT_MS=51000`，被 `RuntimeMaxSec=45` 截断），属合成角色实验，与前两者无继承关系。

因此「51 秒窗口」既不是原 `T`，也不覆盖 `createNativeStartup()` 的前置启动全程；部分启动失败发生在 `S` 之前，窗口对其无任何约束力。

### P6 交付 5：BLOCKED 最终裁定与直接阻塞原因

**裁定：BLOCKED。** 不批准真实三角色 Native 产品组合实验；本批不申请、不获得任何真实 unit 操作权限，**不产生 READY 结论**（READY 仅表示「可申请一次真实验收授权」，本批连该前提也未满足）。

**直接阻塞原因**：`createNativeStartup()` 可能已提交并运行三个真实 unit，而 E2 execution/permit 尚未形成；此时生产代码没有任何经过证明的、符合既定授权且在 51 秒内有界的主动收尾方案：`stopTerminal()` 需要合法 E2 permit、`stop()` 默认被 `allowStop=false` 禁用、生产角色自身失效检查与 systemd `RuntimeMaxSec` 是被动生命周期、M3 合成 GC 结果不可替代生产三角色失败收尾、51 秒 Native Terminal 窗口不覆盖前置启动全程。

**不得通过以下方式改变结论**：重命名实验（把三角色组合改称隔离 lab）、拆分窗口（把启动期与终止期拆成两个 51 秒）、降低证据等级（用本机注入 / M3 合成证据顶替 C1–C4）、`allowStop=true`、裸 PID kill、按裸 unit 名批量停止、扩大停止权限或临时借用实验 gate 自退出。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前、普通 Jobs 仍是默认。

### P7 本批实际改动与验证

| 文件 | 改动 |
|---|---|
| `PROJECT_PLAN.md` | 新增本章、更新顶部当前状态 / 当前主线 / BLOCKED 原因 / 下一阶段候选；同步 D8「历史文案过时」登记、G3.3 与 W9 表格的时点注记 |
| `scripts/c3b-window-plan.cjs` | 仅修 `assessC3BWindow()` 的 `finding`、`unit-collection.effect`、`unit-collection.decisionRequired` 三处过时事实文字；`assessmentVersion:2`、`status`、`feasibility`、`executionAuthorized`、`deploymentReady`、六条冲突 id/kind、返回结构、检查逻辑、历史 `--plan`（`collect:false` / 命令清单）与全部禁止性约束**不变** |
| `scripts/rollout-design-review.cjs` | 仅修 `GATES[M-P2-NATIVE-01].reason` 与 `nonGoals` 第 2 条过时事实文字；`decision` 六项 false、`GATES` id/status/blocking/evidenceTier、`runRolloutReadinessCheck()`、返回结构与全部禁止性约束**不变** |

**验证（实际结果）**：定向回归 `node --test --test-concurrency=1 test/c3b-window-plan.test.cjs test/rollout-design-review.test.cjs` **21/21、fail=0、exit0**；`npm run check` **exit0**（覆盖两个被修订脚本）；`git diff --check` **exit0**；只读结构核对输出确认 `assessmentVersion=2`、`status=blocked-by-hard-constraints`、`feasibility=unverified`、`executionAuthorized=false`、`deploymentReady=false`、六条 `unit-collection/…` 冲突分类、`GATES` 的 `M-P2-NATIVE-01:true` / `M-P2-ROLLOUT-01:true`、`decision` 六项全 false、`nonGoals=5`、`reviewOnly=true`、`implementationAuthorized=false` 全部不变。`p2-consistency-audit --audit` 只读复核 **12/12、`ready=true`、`sourceChanges=[]`**（顶部当前状态段落格式、过度宣称、批次编号、文档链接等检查项均通过）；IDE 诊断 0 条。未运行真实 unit、未运行全仓 `npm test`（本批改动仅文档与静态文字，定向回归已覆盖）；未专门检查或修复 Git 状态、未执行 Git 写操作。

### P8 下一阶段唯一最小技术决策点

> **「是否单独设计并授权 Native 启动期、E2 尚未形成时的受限失败收尾机制？」**

该决策点只问「是否启动该机制的设计与授权评审」，不含实施。若获批准，机制必须保留：① 原 Owner 身份与 `clockAnchor` 绑定；② `InvocationID` / `MainPID` / `ControlGroup` / `bootId` / `startTimeTicks` 身份六元组与代次校验；③ `wx` 一次性动作配额与 ACK 丢失即消耗；④ 失败关闭、未知状态保持 `unverified`、不重放 / 不续期 / 不重试；⑤ 原 `T` 不变且不得延长；⑥ 51 秒内有界且可外部核验。**不得默认获得与 E2 等价的终止权限**：不得复用 `permit`、不得打开 `allowStop`、不得把启动期收尾变成任意 unit 的通用停止入口。本批**不实施该机制、不运行真实 unit**；在该决策点明确之前，`M-P2-NATIVE-PRODUCT-PAIR-01` 保持冻结；`M-P2-NATIVE-01` 仍未完成，C1–C6 与 D 层证据缺口全部保留。

## M-P2-NATIVE-DEV-COLLECT-01：原生 submitter 的 `--collect` 最小兼容改造（2026-11-13）

> 用户正式决策：认可 `M-P2-NATIVE-GC-REAL-01` 的 **PASS（附 R7 限制）** 作为隔离合成 systemd GC 验收的阶段性结论，批准进入 DEV-COLLECT 的最小生产代码改造。**本批只批准两个原生 submitter 的 `--collect` 兼容及必要回归**，不批准真实 unit 再次实验、完整 Native 产品组合验收、正式后端接入或其他生产功能改造。结论仅限「DEV-COLLECT 代码兼容完成／部分完成／阻塞」三选一。

### D1 实施前核对（只读，无实质矛盾）

| 核对项 | 结果 |
|---|---|
| `PROJECT_PLAN.md` M3 R1–R9 | 已复核：预检 7/7、四个前置修正、六场景实测、R7 限制、PASS 结论、DEV-COLLECT 门槛 |
| `docs/WORKER_PRODUCT_CONTRACT.md` | 已复核：C 层 `WPC-ACC-C1..C6`、证据等级规则、`WPC-EV-01..05`、8.1 判定规则 |
| 两个 submitter | `src/worker-submission.cjs commandArgs()` 与 `src/worker-native-control.cjs` 的 `systemd-run` argv 构造处，实施前均不含 `--collect` |
| `report.json` | `preflight.ok=true` 且 7 项全通过、`haltReason=null`、`recommendation=PASS`、`sequence=['normal','collected','failed','residual','generation/g1','generation/g2']`；88 条命令 `exitCode` 全 0；`businessAfter` 两次 `unchanged=true` |
| `rollback.json` | 6 条 `NO_STOP_QUOTA_CONSUMED`、2 条 `NO_STOP_UNIT_NOT_ACTIVE`、6 个 socket `unlinked`、`ownershipUnconfirmed=false`；无二次 stop |
| 六份 `verdict.json` | `normal/g1`、`collected/g1`、`failed/g1`、`residual/g1`、`generation/g1`、`generation/g2` 全部 `outcome=verified-exit`、`branch=unit-collected`、`ackLost=false`、`freezeReason=null`、`groupEmpty=true`、`pidExists=false`、`residualPids=[]`、`dirMissingAlone=false`、`identityAmbiguity=false`；`generation/g2` 另有 `oldBindingRefused=true`、`commandsIssuedUnderOldBinding=0` |
| 最终资源清零 | 实验 unit 0、socket 0、cgroup 目录 0、角色进程 0；`liveRoles=0`；证据文件权限全 600 |

**结论**：本地 M3 原始证据与 PASS 摘要一致，无实质矛盾，按授权继续代码修改。本批未重新执行 M3、未创建/停止/回收任何真实 unit；未因另一会话的 GitHub 版本变化整理历史 Git 状态。

### D2 生产改动（仅两处，各恰好一次 `--collect`）

| 文件 | 位置 | 改动 |
|---|---|---|
| `src/worker-submission.cjs` | `commandArgs()` :130 | `['--user', '--no-ask-password', …]` → `['--user', '--collect', '--no-ask-password', …]` |
| `src/worker-native-control.cjs` | `submit()` 内 `args` :76 | `['--user', '--no-ask-password', …]` → `['--user', '--collect', '--no-ask-password', …]` |

- `--collect` 位于 `--user` 之后、全部 `--property=` 与 `--` 分隔符之前，是 `systemd-run` 的选项而非传给角色的命令参数；`args[0]` 仍为 `--user`，不破坏 `startupFixture` / `worker-control-fixture` 的 argv 位置校验。
- 每次提交恰好出现一次（两文件各 1 处字面量，全仓 `src/` 检索 `--collect` 仅这两行）。
- **逐项保持不变**：UUID 派生 unit 名称、generationId、launchId、原始身份、`--no-ask-password`、`--no-block`、`--unit=`、`Type`/`NotifyAccess`/`KillMode=control-group`/`SendSIGKILL`/`Restart`/`UMask=0077`/`NoNewPrivileges=yes`/`TimeoutStartSec`/`TimeoutStopSec`/`RuntimeMaxSec`/`WorkingDirectory`/`Environment`/`UnsetEnvironment` 全部属性、`--` 后的 `process.execPath`、entry、role、directory，以及 `wx` 一次性提交配额与 `used` 门。
- **未改动**：`src/worker-systemd.cjs`、Native Startup、Terminal、产品范围、登记策略、systemd driver、普通 Jobs 默认后端、部署入口；`git diff --stat -- src/` 确认除上述两文件外为空。

### D3 新增或更新的测试（4 个文件，均为本机注入证据）

| 文件 | 更新内容 |
|---|---|
| `test/worker-submission.test.cjs` | 把 `!args.includes('--collect')` 改为完整 argv `assert.deepEqual`（逐项锁定 `--collect` 恰好一次、位置、全部属性与执行目标）；失败/畸形 ACK 与超时/迟到 ACK 两组用例新增 `dispatched.length===1` 且 `args.filter(a => a === '--collect').length===1` |
| `test/worker-native-control.test.cjs` | controller/guard 循环新增完整 argv `assert.deepEqual`；并发提交/ACK 不明、迟到 ACK 两组用例新增 `calls===1`、`dispatched.length===1` 与 `--collect` 恰好一次 |
| `test/worker-systemd.test.cjs` | 新增 `DEV-COLLECT: collected and retained terminal branches both demand original PID/cgroup identity absence`，v1/v2 × `unit-collected`（not-found）/ `unit-retained`（`loaded` + `ActiveState=failed`）共 4 个子用例，断言 `unit===null`、`groupEmpty===true`、`lastInvocationId` 仍为原代次、两种 `evidence` 分别正确、且**没有任何 `stop` 提交** |
| `test/worker-native-startup.test.cjs` | 新增 `DEV-COLLECT: all three roles dispatch exactly one --collect as an option before the separator`（用 `beforeSubmit` 捕获三角色真实 argv）与 `DEV-COLLECT: early-GC not-found during worker discovery stays unverified without replay or fabricated READY`（`beforeQuery` 注入 worker `not-found`） |

**证据等级**：全部为 `本机 / 受控注入`（EV-02/EV-04），**不是** `生产` 或 `真实 systemd` 证据。其中 `unit-retained` 终态与 `ActiveState=failed` 是 M3 明确未实测的分支，本批只以受控注入覆盖并在测试注释中标明等级；不得据此宣称真实终态已验证。

### D4 八项必验回归的覆盖与结果

| # | 要求 | 覆盖位置（均为 `本机 / 受控注入`） | 结果 |
|---|---|---|---|
| 1 | Worker/Controller/Guard 实际 argv 各恰好一次 `--collect` | `worker-submission.test.cjs` 完整 argv、`worker-native-control.test.cjs` for-role 完整 argv、`worker-native-startup.test.cjs` 三角色组合 `beforeSubmit` | 通过 |
| 2 | 现有 systemd 属性与身份绑定参数逐项不变 | 两个 submitter 测试的完整 `deepEqual`（含 unit、RuntimeMaxSec、TimeoutStopSec、KillMode、NoNewPrivileges、UMask、环境隔离、执行目标） | 通过 |
| 3 | 提交失败、ACK 丢失、超时、结果不明仍消耗一次性权限且不重试 | `worker-submission.test.cjs` 两组 + `worker-native-control.test.cjs` 两组；既有 `ALREADY_USED` / `queueAcknowledged:'unknown'` / `lost worker submission reply` 用例 | 通过 |
| 4 | 快速 `not-found` 不绕过原 PID/cgroup/InvocationID 验证 | 既有 `worker-systemd.test.cjs` v1/v2 × 原进程存活 / 组残留 / 层级不可读 / 替代代次 / 缺席矩阵；新增 `unit-collected` 分支 | 通过 |
| 5 | MainPID 已退出但有残留子进程仍拒绝判为真实清理完成 | 既有 `worker-systemd.test.cjs` 残留组用例、`worker-native-product.test.cjs` 组残留用例、`worker-native-bound-window.test.cjs` M2-W7b/M2-W8 | 通过 |
| 6 | 新旧 generation 身份不匹配保持拒绝，不停止或接管新 generation | 既有 `worker-systemd.test.cjs` changed-snapshot/replacement、`worker-native-product.test.cjs` 换代拒绝、`real-unit-*.test.cjs` 换代用例、`worker-systemd.test.cjs` `calls.every(c => c.args[1] === 'show')` | 通过 |
| 7 | `unit-retained` 与失败后快速 GC 两分支均正确处理 | 新增双终态分支用例（`unit-retained` 含 `failed` 态，**本机受控注入、M3 未实测**）+ 既有 `not-found` 矩阵 + M3 真实 `unit-collected` 证据 | 通过（分级标注） |
| 8 | 早期 GC 导致启动身份发现失败时保持 `unverified`，不重建/重试/虚构 READY | 新增 `early-GC` 用例：`status=unverified`、`failureStage=worker-readiness`、`startupRegisteredVerified=false`、`readyNotificationSent=false`、`cleanupVerified=false`、`deploymentReady=false`、`f.calls===['worker']`、`bootstrap-complete.json`/`native-registration-request.json` 均为 null、二次 `start()` 抛 `ALREADY_USED`；既有 `worker-native-bound-window.test.cjs` M2-W5 | 通过 |

本批**没有**为了让测试通过而修改 `src/worker-systemd.cjs` 或任何其他生产接口，也未扩大授权。

### D5 验证与实际结果

- **批次级统一定向回归**：21 个相关文件按串行拆分执行——18 文件 `node --test --test-concurrency=1 …` **296/296、fail=0、exit0、790.442 秒**；三个重负载文件（`worker-native-bound-window` / `worker-native-product` / `worker-native-startup`）串行 **41/41、fail=0、exit0、334.116 秒**；合计 **337/337、fail=0**。
- **并发装配说明（如实记录，非失败掩盖）**：同一 21 文件在默认并发下 **336/337**，唯一失败 `worker-native-startup.test.cjs:11` 的既有用例报 controller `STATE_FILE/IDENTITY`、`ACQUIRE_UNVERIFIED`；并发 4 下 **334/337**，失败为 M2-W7b（真实墙钟 30s 组合）、native product 异步退出、命令撤权三项。这些用例位于本批新增用例之前或与之无关，均为长串行负载下的测试装配超时；单独复跑 `worker-native-startup.test.cjs` **20/20**、三文件串行 **41/41** 全绿。**未放宽任何既有生产断言、未改等待上限、未改测试判定规则。**
- `npm run check` **exit0**；`git diff --check` **exit0**；IDE 诊断 0 条。
- `node scripts/p2-consistency-audit.cjs --audit`：**11/12、`ready=false`、exit1**，唯一失败 `no-production-source-changes`，`detail=src/worker-native-control.cjs, src/worker-submission.cjs`，`sourceChanges` 恰为本批两个未提交的生产改动；`executionAuthorized=false`、`deploymentReady=false`、其余 11 项全通过（含 `check-list-complete 0 missing/0 stale`、`current-status-flags`、`batch-numbering-continuous`、`no-overclaim`）。
- `node --test test/p2-consistency-audit.test.cjs`：**11/12**，唯一失败 `the CLI is read-only and refuses every option except --audit`，原因是该用例用 `execute()` 要求 `--audit` 返回 exit0，而审计按既定规则因上述红色项返回 exit1。**按用户裁定接受暂时 11/12、ready=false；未删除检查项、未修改判定逻辑、未通过 Git 提交刷绿、未执行任何 Git 写操作。**
- `test/c3b-window-plan.test.cjs` + `test/rollout-design-review.test.cjs` **21/21**、fail=0（确认静态评估脚本的 CLI 与决策元数据未因本批改动回归）。

### D6 M3 真实证据清单：已取得与仍未覆盖

**已取得（真实 systemd，隔离合成角色）**：`--collect` 被 245.4 支持；六个 generation 全部 `verified-exit`；失败后快速 GC 的 `unit-collected`（`LoadState=not-found`、三属性全空）与生产 `parseUnit()`/`inspect()` 的 `gone` 分支兼容；`residual` 场景真实观察到 2 个残留 PID 后被 SIGKILL 清空；`generation` 两个 InvocationID 不同、旧 binding 被拒且旧 binding 下 0 次命令；`not-found` / `MainPID=0` / 目录不存在**均未被当作单独成功证据**；88 条命令全 exit0、前缀外动作 0、回退 stop 0、业务 unit 前后 `unchanged=true`、最终 unit/socket/cgroup 目录/角色进程全 0。

**仍未覆盖**：`unit-retained` 终态、`ActiveState=failed`、`cgroup.events/populated` 补采、51 秒窗口上界（最长场景仅 10.674s，`effectiveDeadline` 被 `RuntimeMaxSec=45` 截断）；M3 用合成单角色 `Type=exec`，**没有**验收本批改造后的两个生产 submitter、三角色 `Type=notify` guard、guard `NotifyAccess=main`、真实登记/READY/终止链；M3 不等同于 C1–C6 完整产品组合验收。本批**未**补充这些真实证据（授权不含真实 unit 再次实验）。

### D7 `--collect` 工程缺口与 C1–C6 剩余缺口

- **`--collect` 工程缺口：代码层已消除、证据层未闭合。** 两个生产 submitter 现在都在每次提交中恰好下发一次 `--collect`，三角色本机组合回归与既有身份/组/代次取证链全部通过；但「改造后的生产 submitter + 真实 systemd 三角色组合」的运行证据为零，不能把本机注入或 M3 合成角色证据升级为生产组合验收。
- **C1–C6 真实产品组合证据仍缺**（`WPC-ACC-C1..C6`，全部要求 `产品组合` 等级）：
  - C1 完整 `createNativeProduct` 产品组合下的真实 unit/InvocationID/MainPID/cgroup 身份与同名换代、未知调用者、错误组的拒绝性观察；
  - C2 产品组合下「登记成功 / notify 回调 ≠ READY 已接受」的 manager 独立观察；
  - C3 产品组合下 ACK / receipt / 原进程退出 / cgroup 组空 / 外部核验齐全的终止链证据；
  - C4 `stopTerminal` 提交后的原生退出外部证明（目前仍只有本机 `submitted=true, stopped=false`，**真实产品组合证据完全缺失**；注意 E2 表中「`allowStop` 使该路径不可达」已被 `M-P2-REVIEW-REPAIR-01` R1 纠偏为事实错误）；
  - C5 原生撤权 / 到期 / 原 `T` 共同截止与 owner 死亡后不重建 `permit` 的产品组合证据；
  - C6 显式维护交接 `WPC-EV-02` 在同 Worker / `jobId` / 归档锁 / 授权 / 原 `T` 下的守恒证据，并与 `WPC-EV-01/03/04/05` 严格区分。
- 51 秒失败收尾边界目前只有 M1/M2 的**本机工程验证**；完整 C3-B 同窗口路径仍无获准方案，8 条硬约束不变。

### D8 遗留项与下一步最小验收任务

- **历史文案过时（已在 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 按单独授权同步）**：`scripts/c3b-window-plan.cjs:87/91/92` 与 `scripts/rollout-design-review.cjs:32/82` 曾写「Current submitters omit --collect」「当前 submitter 未使用 --collect」「无 --collect 的窗口」，均为 DEV-COLLECT 实施前的时点描述。当时本批授权明确不含 scripts/评估脚本改动，故只如实登记；后续按 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的单独授权仅修正这 5 处事实性文字并区分历史事实与当前状态，`assessC3BWindow()` 的返回结构/冲突分类/授权字段、`GATES` 的 id/status/blocking/evidenceTier、历史 `--plan` 的 `collect:false` 与完整 C3-B 禁止性约束均保持不变，相关定向回归 21/21 通过。详见 P7。
- **审计红色**：`no-production-source-changes` 因本批两个未提交 `src/` 改动失败，与其审计测试 CLI 用例的 1 项失败同源；按裁定保留，待用户在合适批次决定提交或另行处置。
- **下一步最小 Native 产品验收任务**：`M-P2-NATIVE-PRODUCT-PAIR-01`（**待用户单独点名授权，本批不执行**）——用本批已改造的两个生产 submitter 做**一次**隔离的三角色（worker + controller + guard）真实 systemd 组合提交，沿用 M3 的 UUID transient unit 命名、身份六元组预采集、`wx` 一次性动作配额、51 秒观察窗、`unit-retained`/`unit-collected` 双分支、目录缺失不作单独证据、归属不明即停止自动清理的闸门；目标是补齐 C3/C4 所需的原 PID / cgroup / InvocationID 与退出回收证据，并明确 C1/C2 的拒绝性观察点。范围不含公网、业务 unit、Tailscale Funnel/Cloudflare、linger、systemd 全局配置、完整 C3-B、ROLLOUT、P3 或正式后端切换。
- **保持的安全边界**：未改 51 秒限制及原 `T`、`60000/5000/70000`、`allowStop=false`、Native permit/E2/owner/lease 权限模型、普通 Jobs 默认、`deploymentReady=false`、原有失败关闭/未知状态保留/不重放行为；`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前。

### D9 最终结论

**DEV-COLLECT 代码兼容完成。** 两个原生 submitter 的 `--collect` 最小生产改造与必要回归已按授权交付，本机注入证据下三角色 argv、参数不变、一次性提交、快速 GC 后的原身份/组/代次验证、残留拒绝、换代拒绝、双终态分支与早期 GC `unverified` 全部通过。**该结论不等于** `M-P2-NATIVE-01` 完成，不等于 C1–C6 产品组合验收通过，不等于真实 systemd 下生产 submitter 组合已被验证，`deploymentReady=false` 不变。

## M-P2-NATIVE-GC-REAL-01：M3 隔离真实 systemd GC 验证（2026-11-12）

> 用户「有条件批准 M3 的一次隔离实机验收」。本批按 G3.2 命令类型、五个 UUID transient 场景执行**一次**有界实验，未重复启动场景、未追加无关评审批次。四个前置修正只落在本次隔离实验程序（`/tmp/m3-gc-observer.cjs`，副本固化于 `<ROOT>/observer.cjs`）与本文档执行记录，**未改任何生产 `src/`**。授权不含完整 C3-B、真实 Native 三角色产品组合、生产 submitter 改造、公网与业务 unit 操作。

**证据根**：`ROOT = /home/cat/.local/state/localbridge-linux/real-unit-gc-be6427c835994f1aa80bbb18038716cc`，UUID `be6427c835994f1aa80bbb18038716cc`，unit 前缀 `lb-realpair-gc-be6427c835994f1aa80bbb18038716cc-`。实验进程起止 `1794483683868 → 1794483699842`（约 15.974s），共 88 条命令记录。

### R1 只读预检（全部通过后才创建 unit）

| 预检项 | 实测 | 结果 |
|---|---|---|
| 用户管理器可用 | `systemctl --user show -p Version` → `Version=245.4-4ubuntu3.24`，exit0 | 通过 |
| 测试前缀无遗留 | `systemctl --user list-units --all --no-legend --no-pager 'lb-realpair-gc-*'` → 空，exit0 | 通过 |
| `--collect` 支持 | `systemd-run --help` → `-G --collect  Unload unit after it ran, even when failed` | 通过 |
| 私有运行目录不存在 | `ROOT` 在创建前 `fs.access` ENOENT | 通过 |
| 资源充足 | `MemAvailable=5312108kB`、`XDG_RUNTIME_DIR=/run/user/1000`、`DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1000/bus`、`uid=1000` | 通过 |
| cgroup 层级可读 | hybrid：`v2=/sys/fs/cgroup/unified`、`v1-systemd=/sys/fs/cgroup/systemd`，两者根 `cgroup.procs` 可读 | 通过 |
| 业务 unit 在范围外 | 只读 show：`localbridge.service` inactive/MainPID=0；`localbridge-tailscaled.service` active/MainPID=42440/InvocationID=`4c1944d4...`；两者名称与 ControlGroup 均不含 `lb-realpair-gc-` | 通过 |

`bootId=da3272fb-d6c5-4406-b41f-e580425c0966`；`node=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node`。预检结果落 `<ROOT>/preflight.json`。

### R2 四个前置修正的落地（仅在实验程序内）

1. **一次性动作与回退冲突**：每个 generation 的 `action-quota.json` 用 `fs.open(file,'wx',0o600)` 在**发出命令之前**原子占位；命令非零退出、抛错或 ACK 丢失均视为配额已消耗，立即 `action-unknown` 冻结。回退阶段读到配额文件即 `NO_STOP_QUOTA_CONSUMED`，**绝不第二次 stop**。实测每个动作 unit 恰好 1 次动作，回退 stop 共 0 次。
2. **身份采集屏障**：合成角色启动写 `role-ready.json`（pid/ppid/startTimeTicks/uid/bootId/roleStartWallMs）后保持存活并监听 `p.sock`，只在 observer 完成两次一致 `show`、原 PID `/proc` 身份核对、写入不可变 `binding.json` 之后才由 `gate.json` 放行；因此 collected / residual / 快速 GC 都不会在绑定前退出。
3. **回收后的证据分支**：程序分别实现 `unit-retained`（`LoadState=loaded|stub`，要求 `inactive|failed` 且代次字段清空或与原 binding 一致）与 `unit-collected`（`not-found`）。**不以** `not-found`、`MainPID=0`、cgroup 目录不存在任一单独宣布成功；独立链为「原 PID `/proc` 缺席且无 PID 复用 + bootId 未变 + 两次一致 `show` + 原 ControlGroup 在仍挂载层级中为空 + 绑定时该目录存在过」。`cgroup.events/populated` 在目录仍存在时补采，但不替代原身份校验。本次因目录被 GC 删除，`populatedZero=false`，如实记录且未作成功依据。
4. **计时起点与剩余预算**：每个场景独立 `S_gc`（身份绑定完成、发出唯一动作之前的 wall+mono 双钟样本）、`W_gc=S_gc+51000ms/51000000us`，另记 `runtimeDeadline=roleStartWallMs+45000`（`RuntimeMaxSec`）、`effectiveDeadline=min(W_gc, runtimeDeadline-1000)`、`runtimeBudgetConsumedMs`。绑定阶段耗尽有效预算即 `RUNTIME_BUDGET_EXHAUSTED_BEFORE_ACTION` 中止，不把自动超时误判为停止结果。

### R3 执行顺序与实测结果

顺序：`normal → collected`（第一阶段）→ 两项均 `verified-exit`、无残留、无身份歧义 → `failed → residual → generation`（第二阶段）。`haltReason=null`，无自动停止触发。7 次 `systemd-run` 调用（1 次 `--help` 预检 + 6 次创建）全部 exit0；4 次动作命令全部 exit0、ACK 无丢失；前缀外动作 0、禁止命令 0、非零退出 0。

| 场景/generation | 动作（恰好 1 次） | 配额 | `S_gc`(wall / mono us) | `W_gc`(wall) | 剩余预算 | 实测耗时 | 观察次数 | 终态分支 | 判定 |
|---|---|---|---|---|---|---|---|---|---|
| `normal/g1` | `systemctl --user --no-block stop` | 已消耗 | `1794483684133` / `126106937809` | `1794483735133` | 110ms | 379ms / 379784us | 2 | `unit-collected` | `verified-exit` |
| `collected/g1` | 无（角色自退出触发 GC） | 未消耗 | `1794483684843` / `126107648026` | `1794483735843` | 125ms | 365ms / 364846us | 2 | `unit-collected` | `verified-exit` |
| `failed/g1` | `systemctl --user kill --signal=SIGKILL --kill-who=main` | 已消耗 | `1794483685519` / `126108324594` | `1794483736519` | 96ms | 372ms / 371355us | 2 | `unit-collected` | `verified-exit` |
| `residual/g1` | `systemctl --user --no-block stop` | 已消耗 | `1794483686204` / `126109009125` | `1794483737204` | 107ms | 10674ms / 10674575us | 34 | `unit-collected` | `verified-exit` |
| `generation/g1` | 无（自退出后 GC） | 未消耗 | `1794483697184` / `126119988777` | `1794483748184` | 99ms | 647ms / 647317us | 3 | `unit-collected` | `verified-exit` |
| `generation/g2` | `systemctl --user --no-block stop` | 已消耗 | `1794483698237` / `126121042480` | `1794483749237` | 96ms | 363ms / 363048us | 2 | `unit-collected` | `verified-exit` |

- **`residual` 是唯一真实产生残留的场景**：管理器状态变化记录到 `loaded/deactivating/final-sigterm`（MainPID=0、原 InvocationID 与 ControlGroup 仍在）→ 34 次轮询中 `maxResidualPidCount=2`（残留子进程忽略 SIGTERM）→ 10.3s 后 `KillMode=control-group`+`SendSIGKILL=yes`+`TimeoutStopSec=10` 清空 → `not-found/inactive/dead`、原 PID 缺席、`groupEmpty=true`、`residualPids=[]`。
- **`failed` 未按假设出现 `ActiveState=failed`**：`--collect` 在 SIGKILL 后立即卸载 unit，实测终态为 `not-found`，走 `unit-collected` 分支（正是修正 3 要求处理的情况）。
- **`generation` 换代排除**：g1 `InvocationID=f8acfaf420b14b659e903a025d1663ad`、g2 `6ce530b763d04f019321d9294eeb7d2d`；g1 完全卸载后才以同名重建（`GENERATION_G1_NOT_UNLOADED` 闸门）；`oldBindingRefused=true`、`oldBindingMatchesCurrent=false`、`commandsIssuedUnderOldBinding=0`，旧 binding 未授权任何动作。
- 六个 generation 的 `managerChanges`、`observations`、`finalResiduals`、`originalIdentity`（六元组 + sha256 摘要）均落各自 `verdict.json`。

### R4 每场景八项记录与原始证据路径

八个验收项在 `<ROOT>/<场景>/<generation>/verdict.json` 中逐项落盘：① 实际命令与退出状态（`commands`，全量在 `commands.json`）；② 原身份六元组与证据摘要（`originalIdentity`、`binding.json`、`prePidEvidence`、`preCgroupEvidence`）；③ 管理器状态变化（`managerStateChanges`）；④ 原 PID 与 cgroup 独立观察（`observations`、`finalResiduals`）；⑤ `sGc/wGc/effectiveDeadline/runtimeDeadline/runtimeBudgetConsumedMs/elapsedWallMs/elapsedMonoUs`；⑥ 一次性动作配额（`quota`、`action-quota.json`）；⑦ `outcome/freezeReason/branch/ackLost`；⑧ 文件/socket/unit 最终残留（`<ROOT>/rollback.json`、`report.json`）。

| 证据 | 路径 |
|---|---|
| 预检 | `<ROOT>/preflight.json` |
| 汇总报告 | `<ROOT>/report.json` |
| 全量命令（88 条） | `<ROOT>/commands.json` |
| 回退清单 | `<ROOT>/rollback.json` |
| 实验程序副本（`0600`） | `<ROOT>/observer.cjs` |
| 每 generation | `<ROOT>/{normal,collected,failed,residual}/g1/` 与 `<ROOT>/generation/{g1,g2}/` 下 `binding.json`、`verdict.json`、`gc-role.cjs`、`role-ready.json`、`gate.json`、按场景的 `action-quota.json`、`role-term.json` / `role-self-exit.json` / `residual-child.json` |
| 临时启动器与 stdout | `/tmp/m3-gc-observer.cjs`、`/tmp/m3-gc-observer.log`（保留，不掩盖状态） |

`ROOT` 下 34 个证据文件全部 `0600`（`observer.cjs` 副本由 `copyFile` 继承 `664`，执行后只读复核时已 `chmod 600` 修正，此处如实记录）。

### R5 独立只读复查与最终残留

| 复查项 | 结果 |
|---|---|
| 实验 unit 残留 | `systemctl --user list-units --all --no-legend --no-pager 'lb-realpair-gc-*'` → 空 |
| socket 残留 | `find ROOT -name p.sock` → 0；回退记录 6 个 `p.sock` 全部 `unlinked` |
| cgroup 目录残留 | v2 与 v1-systemd 两层级 `user@1000.service` 下 `lb-realpair-gc-*` → 0 |
| 角色进程残留 | 精确匹配 `/proc/*/cmdline` 含 `gc-role.cjs` 且排除检查器自身 → 0 |
| 动作审计 | 4 个动作命令目标全部为 `lb-realpair-gc-<UUID>-*`，每 unit 1 次；`actionsOutsidePrefix=0`、`forbiddenCommands=0`、`nonZeroExits=0`；无 `daemon-reload` / `enable` / `disable` / `linger` / `reset-failed` / `set-property` / `pkill` / `scripts/lb` |
| 回退 | `NO_STOP_QUOTA_CONSUMED` ×4、`NO_STOP_UNIT_NOT_ACTIVE` ×2；`ownershipUnconfirmed=false`；未发出任何回退 stop |
| 业务 unit | `localbridge.service` 与 `localbridge-tailscaled.service` 的 MainPID/InvocationID/ActiveState 前后 `unchanged=true`；实验后只读复核仍为 inactive/0 与 active/42440 |

三类结论区分：六项均为**真实退出已验证**（`verified-exit`）；本次无**失败冻结但清理未验证**、无**停止动作可能执行但结果未知**（`ackLost=false`，程序已实现该分支并会即时冻结）。

### R6 与现有生产取证的兼容性核对（只读源码 + 实机输出）

对已 GC 的 unit 执行 `systemctl --user show <UNIT> -p ...` → **exit0**，输出含 `Id=<UNIT>`、`LoadState=not-found`、`ActiveState=inactive`、`MainPID=0`、`InvocationID=`、`ControlGroup=`，其余 `PROPERTIES`/`EXTRA` 键齐全。因此 `src/worker-systemd.cjs` 的 `query()` 正常分支（非 catch）可 `parse()` 成功：`parseUnit()` 要求的全部属性与 `values.Id===unit` 均满足。`inspect()` 中 `gone=before.LoadState==='not-found'` → 跳过 `policy()` 与代次比对，`else if (before.InvocationID || Number(before.MainPID) || before.ControlGroup)` 因三属性全空而放行；最终 `!alive && empty` 由「原 PID `/proc` 缺席」与「`cgroupEmpty()` 在层级仍挂载时把目录 ENOENT 视为空」共同满足。实验正是按这两条独立证据判定的，故 `--collect` 快速 GC 与现有原身份验证、独立退出证据**兼容**。

### R7 限制与不升级声明

1. 六个 generation 的终态全部为 `unit-collected`；`unit-retained` 分支已在程序实现，但 `--collect` 在 systemd 245 上立即卸载，**其终态未被真实数据触发**。retained 形态在 `residual` 的 `deactivating` 阶段被真实观察（`LoadState=loaded`、完整 InvocationID/ControlGroup/`MainPID=0`），终态分支覆盖仍缺。
2. `ActiveState=failed` 未被观察；`failed` 场景验证的是 SIGKILL 后独立退出证据链，不是 failed 状态持久化。
3. `cgroup.events/populated` 因目录被 GC 删除未能补采（`populatedZero=false`），未作成功依据；目录缺失只作为「已识别、仍挂载层级中的移除」旁证，配合绑定基线、原 PID 缺席、双 `show` 一致与 bootId 未变。
4. **51 秒窗口上界未被实测**：所有场景 ≤10.674s，且 `effectiveDeadline=min(W_gc, runtimeDeadline-1000)` 被 `RuntimeMaxSec=45` 截断到 `S_gc+约44s`；`runtimeBudgetConsumedMs` 每场景独立记录（96–125ms），无预算耗尽。本次不能宣称 51 秒端到端已实测。
5. 实验是单个 `Type=exec` 合成 Node 角色，无 `NotifyAccess`/READY、无三角色原生产品组合、无 `WPC-EV-02` 交接、无真实 jobId/lease/ledger、不执行 M1 运行时 51 秒窗口。**不等同于 C1–C6 完整产品组合验收**，不据此宣布 `M-P2-NATIVE-01` 完成。
6. 实验未模拟生产 `registry`/lease/permit 门禁；R6 的兼容性结论是源码与实机输出层面的核对，不是产品组合端到端验证。

上述限制是**证据覆盖限制**，不是生产实现缺陷，故不构成 CONDITIONAL 所需的「明确有限可修复的实现缺口」，也不构成 BLOCKED 的「关键证据不可恢复 / 无法排除残留或换代混淆」：原身份六元组在动作前全部可采集，残留被真实观察并清空，换代被专门场景排除。

### R8 批次验证与审计状态说明

- `npm run check` **exit0**；`git diff --check` **exit0**；IDE 诊断 0 条。未运行全仓 `npm test`，不虚构通过。
- `node scripts/p2-consistency-audit.cjs --audit` 本批实测为 **12/12、`ready=true`、exit0, `sourceChanges=[]`**，`executionAuthorized=false`、`deploymentReady=false`、`fileWrites=0`、`gitMutations=0`。这与 `M-P2-NATIVE-GC-PREP-01` G2 记录的「11/12、唯一失败 `no-production-source-changes`」**不同**：差异来自用户已提示的**另一会话 Git 状态变化**（此前未提交的三处 `src/` 改动现已不在 `sourceChanges` 列表），**不是本批刷绿**。本批未执行任何 Git `add`/`commit`/`push`、未删除检查项、未改判定规则、未改审计脚本；上一批按裁定保留红色的记录作为时点快照保留。
- 本批对项目的改动只有 `PROJECT_PLAN.md`；实验程序与全部证据位于 `<ROOT>`（另有两个 `/tmp` 临时文件，已在 R4 列明）。**未改任何生产 `src/`、未改 `test/`、未改 `scripts/`**。
- 最终只读复查：实验 unit 0、socket 0、cgroup 目录 0、角色进程 0（见 R5）。

### R9 三选一结论、后续门槛与边界

**结论：PASS（附 R7 限制）。** `--collect` 与现有原身份验证、独立退出证据兼容，**可以申请 DEV-COLLECT 最小生产改造方案**（仅 `src/worker-submission.cjs` 的 `commandArgs()` 与 `src/worker-native-control.cjs` 的 `args` 各补一个 `--collect`，加派生回归；不改 51 秒限制、原 `T`、`60000/5000/70000`、`allowStop`、普通 Jobs 默认、`deploymentReady`）。**本批不实施该改造**，需用户单独批准；若后续真实验证出现关键证据不可恢复或残留/换代混淆，则冻结 `DEV-COLLECT`、不降低证据标准。

本批未改 51 秒限制、原 `T`、`60000/5000/70000`、`allowStop`、普通 Jobs 默认、`deploymentReady=false`；**未改任何生产 `src/`**；未执行完整 C3-B、未接正式 Worker 后端、未执行 ROLLOUT/P3、未触碰现有公网及业务 unit（仅只读 show 复核）、未执行 Git `add`/`commit`/`push`、未新增无关评审工具。8 条硬约束不变，`M-P2-NATIVE-01` 仍未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前。

## M-P2-NATIVE-GC-PREP-01：真实 systemd GC 验收准备（2026-11-12）

> **授权边界**：本批只授权最终代码核对、必要的本机回归、真实验收方案准备。**不授权创建、停止或回收任何真实 systemd unit**；下列所有 `systemd-run` / `systemctl stop|kill` / 清理命令均为**待授权的书面方案文本，不是执行记录**。本批未新增生产源码改动、未新增通用评审工具、未改时间常量/门禁；改动仅 `PROJECT_PLAN.md` 与 `test/worker-native-bound-window.test.cjs`（测量起点注释、W8 诊断加固）。证据等级：源码静态核对 + 本机回归；M3 本身尚无真实 systemd 证据。

### G1 M1/M2 收尾核对（六项，只读）

**G1.1 窗口作用域（回答「是否无条件影响未来正常 Native 产品执行」）**：`window` 只在 `prepareExecution(options, native = true)` 中由 `acceptanceWindow(nativeScope.NATIVE_ACCEPTANCE_WINDOW_MS)` 构造，唯一生产调用链是 `prepareNativeTerminalExecution()` ← `createNativeProduct()`（显式原 owner 组合、私有 manifest、`isNativeProductDriver`）。全仓检索确认：`src/server.cjs`、`scripts/lb`、`src/bridge.cjs` 等生产入口**没有任何** `worker-native-product.cjs` 引用；`src/worker-product.cjs:160` 走 `prepareTerminalExecution()`（`native=false`）；`startTerminalRole()` 的 `timerBudget(scope, clock)` 不传 window。**结论**：普通 MCP / Jobs / 正常 Worker / 全部 E2 lab 不受影响（107/107 覆盖）。但**该路径内部不存在「验收模式」开关**：窗口对此组合下**每一次** `execute()` / `observeClosed()` 无条件生效，所以未来任何正常 Native 产品执行同样被 51 秒收紧，原 60s/70s 上限不再可用。这是收紧而非授权放宽，不会伪造成功，但会让 >51s 的合法清理提前冻结。I1「仅约束验收路径」的措辞已按此纠偏。

**G1.2 `S→W` 双时钟与全部钳制点**：`S = execute()` 内 `used=true` 后首个 `budget.now()`；`W = {wall: S.wall+51000, mono: S.mono+51000000n}`，`open()` 只在 `!start` 时写一次。逐条核实：`timerBudget.left(wall, mono)` 把 `wall`/`mono` 分别压到 `W` 并取 `min(wall剩余, mono剩余)`；`before()`=`left(T,monoT)`、`observe()`=`left(T+70000, monoT+70000000n)` 均被钳制；`check(grace)` 的 standby 分支 `min(before(), left(setupWall,setupMono))`（只在 `S` 之前调用）、其余分支 `observe()` 被钳制；`bounded(ms, phase)` 的前后 `check()` 与 `Promise.race` 定时器上限 `min(ms, left)` 被钳制；`execute()` 的 `executionUntil/executionMono`、`publishUntil/publishMono`、每角色 `endWall/endMono` 全部由 `min(原截止, W)` 派生；`observeClosed()` 的 `until/mono` 加入 `W`。**不可延长性**：`eventSchema.strict()` 只接受 `eventId/executionId/reason`，`offer` 由原进程 `crypto.randomUUID()` 生成并通过 `O_EXCL` 单写，`used` 一次门使重放走 `query()`，`now()` 拒绝 wall/mono 回拨，故外部参数、普通 MCP/Jobs 无法构造、延长或刷新窗口。**已记录的注入点限制**：`prepareExecution` 既有 `clock = sampleClock` 参数（本批只是把它从 `createNativeProduct` 透传），`now()` 只拒绝**回拨**、不拒绝**停滞**；若同一进程内故意注入恒定时钟，wall/mono 都不前进，窗口不会到期。这属于进程内代码权限，不是外部参数；最小加固建议是把该注入约束为显式测试能力或移除透传改用测试预加载，但**本批不实施**，因为它不改变生产入口（一律 `sampleClock`）。

**G1.3 `CLAIM` / `lease.json` / `publication` 实际 schema（纠偏）**：

| 文件 | 实际字段 | 时间字段 |
|---|---|---|
| `terminal-claim-v1.json`（`CLAIM`） | `{version:1, executionId, eventId, requestHash, until, untilMonotonicUs}` | **有**：`until`（wall）、`untilMonotonicUs`（mono） |
| `lease.json`（`terminalLeaseSchema`） | `{version:2, kind:'terminal-execution', executionId, leaseId, owner}` | **无**：不含 `until`、不含任何时间字段 |
| `terminal-publication-v1.json`（`publicationSchema`） | `{event, leaseId, until, untilMonotonicUs, publishUntil, publishUntilMonotonicUs}` | **有**：两组 wall/mono 截止，均由 `executionUntil/executionMono` 派生并受 `W` 钳制 |

上一批 I1「钳制后的 `until` 写入 `CLAIM`、`lease.json` 与 `publication`」**不成立，已就地更正**。角色侧实际只从 `publication`（以及 `CLAIM` 的 `until`）读取钳制值；`lease.json` 只是授权绑定凭据，不携带截止。

**G1.4 51 秒测量起点与窗口外阶段**：运行时窗口严格以 `S` 为起点。M2 的墙钟/单调钟区间全部在 `session.stop()` **调用前**取起点，而 `worker-product.cjs:73` 先执行 `action('close', 6500)`、之后才进入 `execute()` 采样 `S`，故测试区间 `[stopStart, 结论] ⊇ [S, 结论]`，断言 `≤51000ms` 是**比直接测 `S` 更强**的保守上界（已在测试文件头注明）。**窗口之外**：`createNativeStartup` 启动、≤15s 的登记（含在 ≤45s 启动预算内）、`action('close', 6500)`、`nativeActivationVerifier`、以及 `worker-product.cjs:79-80` 的 `gone(guard)` 等待（`end = min(now+5000, deadline+observationMs)`，不读 `W`）。因此 M1 的准确结论是「**terminal execution 及其失败收尾结论**在所有 budgeted await 上被 `W` 钳制」，**不**声称整个产品生命周期或整个 `session.stop()` 包装器 ≤51s；51 秒静态评估窗口对应的是停止/失败收尾窗口，不含启动与登记。

**G1.5 窗口到期后的 I/O 与「无严格实时保证」分类**：

| 类别 | 具体操作 | 是否有 `W` 边界保证 |
|---|---|---|
| 有界 | 所有 `bounded()` 包裹的 RPC / `driver.inspect` / `observeReady` / `verifyActivation` / `stopTerminal` / publication 写入 / `registry.save`；每个 `check()` 开头的 `budget.left()`；每次轮询的 `budget.left(until, mono)` | **有**：下一次 `check()` / `left()` 在 `W` 即抛 `WORKER_TERMINAL_EXPIRED`，结论在进入 catch 时产生 |
| 无严格实时保证 | `once(OFFER/CLAIM/RESULT/FINISH/CLOSED)` 内的 `fs.open/writeFile/sync/read`；`registry.check()` / `pinned()` 的 fs 读；`execute()` 成功路径 `registry.save(ledger)`；`observeClosed()` 的 `registry.save/unlock`；catch 中 `read(RESULT,true)` 与 `once(RESULT,result)`；产品层 `gone(guard)` 的 5s 轮询 | **无**：这些是本地 fs I/O，没有定时器包裹；若挂起，结论对象虽已在 `W` 生成，**其持久写入可能晚于 `W`** |

具体风险两处：① `execute()` catch 里 `once(RESULT, result)` 是冻结证据写入，本来就允许发生在 `W` 之后，但文档不得把它算作「51 秒内完成」；② `observeClosed()` 在 `check('observe')` 通过之后、`once(CLOSED, {verified:true, released:true})` 完成之前若跨越 `W`，理论上会写出一份**时间上晚于 `W` 的成功回执**（状态本身是已核实的，不是伪造）。M2 的 W6 证明「迟到异步返回不能把已冻结链路翻成成功」，但**不能**排除这一 fs 边界效应。**最小修复方案（仅报告、本批不实施）**：在 `observeClosed()` 的 `once(FINISH)`、`registry.save/unlock`、`once(CLOSED)` 之前各加一次 `budget.left(until, mono)`（或等价的 `check('observe')`），并在 `execute()` 的 `once(RESULT)` 前记录 `windowExpiredAtWrite` 标记；若要严格实时保证，则需把 `once()` / `registry.save()` / `registry.unlock()` 纳入带 deadline 的原子写（`O_EXCL` + rename），属更大改动，须单独授权。另需把产品层 `gone(guard)` 的 `end` 也压到 `W`（可通过 execution 暴露只读 `windowDeadline`）。这些都不改变 51 秒限制、原 `T` 或时间常量。**本批不修改任何生产源码**。

**G1.6 最终回归**：见 G2。

### G2 最终回归记录与已知限制

- 六文件串行定向回归（含新增 `W7b`）：`node --test --test-concurrency=1 test/worker-native-bound-window.test.cjs test/worker-native-product.test.cjs test/worker-terminal.test.cjs test/worker-terminal-publication.test.cjs test/worker-terminal-review-native.test.cjs test/c3b-window-plan.test.cjs` → **107/107、pass=107、fail=0、cancelled=0、skipped=0、exit0、698464.307602ms**。
- **首轮并非全绿，如实记录**：首轮同命令 **106/107、fail=1**，`M2-W8` 报 `OWNER_WAIT_READY`（fork 出的 owner 子进程在 10 个重负载用例之后未于 20s 内发出 `ready`）。定位为**测试装配超时**，非生产逻辑缺陷：W8 单独复跑 **1/1、exit0、11.363s**。修正仅为测试证据加固——捕获子进程 stdout/stderr、对 `ready:false`/提前退出做带诊断的快速失败、`ready` 等待上限 20s→40s、`polling` 25s、用例 timeout 45s→70s；**未放宽任何生产断言**。随后第二轮 107/107 全绿。
- `npm run check` **exit0**；`git diff --check` **exit0**；`node --check` 覆盖新增测试与改动 fixture；IDE 诊断 **0 条**。
- `node scripts/p2-consistency-audit.cjs --audit` → **11/12、ready=false、exit1**；唯一失败 `no-production-source-changes`，`findings.sourceChanges = ['src/worker-native-product-scope.cjs','src/worker-native-product.cjs','src/worker-terminal.cjs']`，`executionAuthorized=false`、`deploymentReady=false`。**本批未新增 `src/` 改动**，这三项全部来自上一批；实施前基线仅 `PROJECT_PLAN.md` 未提交。按用户裁定保留红色，未删检查项、未改判定规则、未提交 Git。`test/p2-consistency-audit.test.cjs` 中「`--audit` 应 exit0」一项按原规则仍会红；未运行全仓 `npm test`，不虚构通过。
- 已知限制：G1.2 的 `clock` 停滞注入点、G1.5 的无界 fs I/O 与产品层 `gone(guard)` 等待、W8 在极端串行负载下的启动敏感性、以及 M3 真实证据完全缺失。

### G3 M3 真实 systemd GC 验收方案（**上一批时点：待单独授权、未执行**）

> **当前口径（2026-11-12）**：用户已在 `M-P2-NATIVE-GC-REAL-01` 中单独批准并执行了一次隔离实机验收，实际命令、四个修正落地、五场景结果、原始证据路径与 PASS（附限制）结论见文档前部 R1–R9 专章。下方 G3 全文作为**授权前方案快照**保留；其中「待授权、不执行」的表述不再代表当前状态。

**G3.1 目标与非目标**：只验证**真实 systemd `--collect` 快速 GC 下的原身份验证与独立退出证据是否可恢复**（M3 = B3 的 E1/E2/E3）。不执行完整 C3-B、不接正式 Worker、不构造 `createNativeProduct` 三角色组合、不产生 `WPC-EV-02` 交接证据；因此**不等同于 C1–C6 完整产品组合验收**，`M-P2-NATIVE-01` 仍未完成、`deploymentReady=false` 不变。**不使用项目现有业务 unit**（`localbridge.service` / `localbridge-tailscaled.service` 等名称不出现在任何命令中，也不对其执行 show/stop/kill）。

**G3.2 精确命令清单**（占位符：`<UUID>` = `crypto.randomUUID()` 去连字符的 32 位小写十六进制；`<RUN_DIR>` = `$HOME/.local/state/localbridge-linux/real-unit-gc-<UUID>`；`<SCENARIO>` ∈ `normal|failed|residual|collected|generation`；`<UNIT>` = `lb-realpair-gc-<UUID>-<SCENARIO>.service`；`<NODE>` = `process.execPath` 绝对路径；`<MAIN_PID>`/`<CONTROL_GROUP>`/`<CGROUP_MOUNT>` 取自 G3.5 绑定）：

```
# 0) 只读预检（不创建任何 unit）
systemctl --user show -p Version
systemctl --user list-units --all --no-legend --no-pager 'lb-realpair-gc-*'
id -u
cat /proc/sys/kernel/random/boot_id
cat /proc/self/mountinfo
printf '%s\n' "$XDG_RUNTIME_DIR" "$DBUS_SESSION_BUS_ADDRESS"

# 1) 每个场景各创建一个 UUID transient unit（--collect 是本实验的研究变量）
systemd-run --user --quiet --collect --unit=<UNIT> \
  --property=Type=exec --property=KillMode=control-group --property=SendSIGKILL=yes \
  --property=Restart=no --property=UMask=0077 --property=NoNewPrivileges=yes \
  --property=Nice=10 --property=RuntimeMaxSec=45 --property=TimeoutStopSec=10 \
  -- <NODE> <RUN_DIR>/<SCENARIO>/gc-role.cjs <SCENARIO> <RUN_DIR>/<SCENARIO>

# 2) 身份预采集 / 退出后取证：连续两次相同快照
systemctl --user show <UNIT> -p LoadState -p ActiveState -p SubState -p MainPID -p InvocationID \
  -p ControlGroup -p Type -p NotifyAccess -p ExecMainStartTimestamp -p ActiveEnterTimestamp \
  -p InactiveExitTimestampMonotonic -p ActiveEnterTimestampMonotonic -p RuntimeMaxUSec \
  -p TimeoutStopUSec -p KillMode -p SendSIGKILL
cat /proc/<MAIN_PID>/stat
cat /proc/<MAIN_PID>/status
cat /proc/<MAIN_PID>/cgroup
cat /proc/<MAIN_PID>/cmdline
cat <CGROUP_MOUNT><CONTROL_GROUP>/cgroup.procs
find <CGROUP_MOUNT><CONTROL_GROUP> -maxdepth 4 -name cgroup.procs -type f -print -exec cat {} \;
cat /proc/sys/kernel/random/boot_id

# 3) 有界动作：每个 unit 全程最多一次 stop 或一次 kill，且只在身份复核一致后执行
systemctl --user --no-block stop <UNIT>
systemctl --user kill --signal=SIGKILL --kill-who=main <UNIT>     # 仅 failed 场景，作为 stop 的互斥替代
```

所有 `systemctl` 均为 `--user`；**禁止** `daemon-reload`、`enable/disable`、`linger`、`reset-failed`、`set-property`、`scripts/lb start|stop|restart|panic`、`pkill`、按裸名 kill、Git 操作、公网/隧道操作。命令须整批写入授权申请，用户批准具体命令与维护窗口后方可执行。

**G3.3 `--collect` 的具体方式**：只在创建时给 `systemd-run --user` 加 `--collect`（与 `scripts/real-unit-pair-check.cjs:25` 的 `pairProperties` 一致），让管理器在 unit 退出后卸载该 transient unit；不额外设置 `CollectMode`，不手工触发 GC，不 `daemon-reload`。这会使 `LoadState=not-found`、`InvocationID`/`MainPID`/`ControlGroup` 可能被清空，正是要测的证据丢失条件。对照事实：生产 `src/worker-submission.cjs` 的 `commandArgs()` 与 `src/worker-native-control.cjs` 的 `args` **在 2026-11-12 本方案时点都不含 `--collect`**；M3 只研究其后果，**不改这两处生产代码**。（当前口径注记：两个 submitter 已于 2026-11-13 `M-P2-NATIVE-DEV-COLLECT-01` 各加入恰好一次 `--collect`，见 D2；本 G3 历史方案及其「不改生产代码」结论按原文保留，历史 C3-B 配置与禁止性约束未被改写。）

**G3.4 隔离范围**：

| 维度 | 范围 |
|---|---|
| Unit | 仅本次创建的 `lb-realpair-gc-<UUID>-<SCENARIO>.service`，UUID transient + `--collect`；不写 unit 文件、无 `[Install]`、无 enable/disable、无 linger；现有业务 unit 名称不出现在任何命令中 |
| 进程 | 仅由上述 `systemd-run` 从 `<RUN_DIR>` 启动的合成 Node 角色；无 MCP 子进程、无 `createNativeProduct`、无 `native-product-v1.json`、无 registry/lease/permit、无 `allowStop=true`、无 workspace/tunnel/公网路由/Tailscale |
| Socket | 仅 `<RUN_DIR>/<SCENARIO>/p.sock`（`0600`，短 `sun_path`）；不监听 6793/443，不用任何现有 socket |
| 文件 | 仅 `<RUN_DIR>`（`0700`）及其 `<SCENARIO>` 子目录（`0700`），所有角色/证据文件 `0600`；不写 `~/.config/systemd/user`、项目 `src/`、`scripts/lb`、业务 unit 配置或身份文件 |
| 预检闸门 | 若 `lb-realpair-gc-*` 已有残留 unit、或 `<RUN_DIR>` 已存在、或用户管理器不可达 / `XDG_RUNTIME_DIR` 缺失 / 内存余量不足，则**中止并报告**，不创建任何 unit |

**G3.5 原身份预采集（全部在 `S_gc` 之前完成，绑定后不可变）**：① `bootId` = `/proc/sys/kernel/random/boot_id`（读两次须一致，verdict 时再读一次）；② `uid` = `id -u`，要求 `/proc/<pid>/status` 的 `Uid:` 四值全等；③ 两次**完全一致**的 `systemctl show` 快照 → `InvocationID`（32 位小写 hex）、`MainPID>0`、绝对且规范化的 `ControlGroup`（位于 user slice、不与观察者自身 cgroup 重叠或嵌套）、`Type=exec`、启动时间戳；④ 原 PID 身份 = `/proc/<pid>/stat` 字段 22 `starttime`（ticks）+ `/proc/<pid>/cgroup` 必须包含该 `ControlGroup` + `/proc/<pid>/cmdline` 必须等于合成角色路径；角色自身在 `<RUN_DIR>` 写 `identity.json` 记录 `pid/ppid/startTimeTicks/uid/bootId`；⑤ cgroup 基线：由 `/proc/self/mountinfo` 解析 `<CGROUP_MOUNT>`（同 `scripts/dependency-check.cjs` 的 `cgroupLocations`），递归快照该组下所有 `cgroup.procs`；⑥ 六元组 `{unit, invocationId, mainPid, controlGroup, startTimeTicks, bootId}` 与 uid 写入不可变 `binding.json` 并计算摘要。此后任一字段不一致即 `GENERATION_CHANGED` 冻结。**PID 复用排除**：仅凭 PID 不存在不够，必须同时核对 `startTime` + `bootId` + `Uid` + `/proc/<pid>/cgroup`；PID 被复用且 startTime 不同视为另一身份，不能作为原进程退出证据。

**G3.6 五类验证场景**（每个场景独立 unit、独立 `<SCENARIO>` 目录、独立 binding、独立一次性动作配额）：

| 场景 | 构造与步骤 | 判据 |
|---|---|---|
| 正常退出 | 角色写 `identity.json` 后等私有 `exit.flag`，收到后 `exit(0)`；`S_gc` 前完成两次 show 与原 PID/cgroup 预采集，`S_gc` 时仅一次 `--no-block stop`，之后 250ms 轮询至 `W_gc` | 原 PID `/proc` 缺席且 startTime/bootId/Uid 无复用（或 Z/X）、原 `ControlGroup` 递归 `cgroup.procs` 全空、两次 show 快照一致、无新 generation → 才可记 `verified:true` |
| 失败退出 | 角色不退出；`S_gc` 时以 `systemctl --user kill --signal=SIGKILL --kill-who=main <UNIT>` 代替 stop（互斥，不重复动作），产生 `ActiveState=failed` | 检查 `inactiveCleared` 需 `!alive && empty && MainPID=0 && !InvocationID && !ControlGroup` 同时成立；任一字段残留即 `GENERATION_CHANGED` 冻结，**不以** `MainPID=0` 单独判成功 |
| 残留子进程 | 角色在同一 cgroup 内 spawn 一个忽略 `SIGTERM` 的子进程后主进程退出；`KillMode=control-group` + `SendSIGKILL=yes` + `TimeoutStopSec=10` 应清组 | `cgroup.procs` 非空 → `unit:expected, residual:true`，**绝不**记 `unit:null`；记录残留 PID 列表；到 `W_gc` 仍非空即冻结 `cleanupVerified=false`、不按裸 PID 补杀 |
| 快速 GC | `--collect` 在退出后立即卸载 unit，`LoadState=not-found` 且三个 systemd 代次字段被清空 | 退出证明必须来自预采集的原 PID `/proc` 缺席证据 + 原 cgroup 递归空 + 双 show 快照；**`not-found` 本身绝不作成功证据**；若三个代次字段未全空 → `GENERATION_CHANGED` 冻结 |
| generation 身份变化 | 先按正常/快速 GC 场景让 `<UNIT>` 卸载，随后用**同一 unit 名**再次 `systemd-run --collect` 创建替换代次，采集新的 `InvocationID`/`MainPID`/`ControlGroup` | 用**旧** binding 发起任何取值/回滚必须被拒（`GENERATION_CHANGED`），替换代次 unit **不得**被旧 binding 停止；替换代次只有在自身身份重新核实后才允许拥有独立回退条目 |

**G3.7 51 秒窗口与实验观察者起止**：M3 **不调用** `createNativeProduct`，故 M1 的运行时 `S`/`W` 不被执行；这里的 51 秒是实验自身、照 W6 设定的绝对观察上界。观察者起点 `O0` = 预检之前（同时记录 `Date.now()` 与 `process.hrtime.bigint()/1000n`）。每个场景的 `S_gc` = **身份预采集全部完成、即将发出该场景唯一一次有界 stop/kill 动作之前**的双时钟样本；`W_gc = {wall: S_gc.wall+51000, mono: S_gc.mono+51000000n}`；每次轮询取 `left_gc = min(W_gc.wall-now.wall, (W_gc.mono-now.mono)/1000)`。观察者终点 = 该场景 verdict 记录与回退清单持久化完成，必须 `≤ W_gc`。**启动与登记（unit 创建、等待 active、身份预采集）在 51 秒窗口之外**，另受 `RuntimeMaxSec=45` 与观察者自身 deadline 约束并单独计时；实验**不**声称整个生命周期 ≤51s。

**G3.8 超时 / ACK 丢失 / 组残留的冻结行为**：

| 触发 | 行为 |
|---|---|
| `left_gc ≤ 0` | 立即停止轮询，写 `phase:'freeze'`、`verified=false`、`released=false`、`cleanupVerified=false`；不再发任何 stop/kill，不重试、不补回执、不重建 binding，私有证据全部保留 |
| ACK 丢失（`--no-block stop` 非零退出、命令抛错或 1s 内无 ack） | 记 `submitted=true, stopped=false, phase:'unknown'`；**永久消耗该 unit 的一次性动作配额，绝不第二次 stop**；冻结并保留证据 |
| 组残留（`cgroup.procs` 非空至 `W_gc`） | 冻结并附残留 PID 列表；不按裸 PID 补杀、不删 cgroup 目录、不把 `unit:null` 或目录 ENOENT 当成成功 |
| 身份无法确认（六元组任一不符、`bootId` 变化、PID 复用嫌疑） | **立即停止自动清理**，`cleanupVerified=false`，保留全部私有证据并报告；不盲重试、不强制 GC、不删目录 |

**G3.9 回退清单（只针对本次创建且身份核实一致的资源）**：① 每场景维护 inventory：`{unit, uuid, invocationId, mainPid, controlGroup, startTimeTicks, uid, bootId, runDir, socketPath, 文件摘要列表}`；② **两段式**：先重新读取所有仍 active 的 unit 并逐项比对完整身份元组，**只有**全部仍 active 的所有者都与其记录一致时，才对每个 unit 发出**恰好一次** `systemctl --user --no-block stop <UNIT>`；③ 不重试、不按裸名 kill、不 `pkill node`、不 `reset-failed`；④ 只 unlink 本 run 的 `p.sock`，只删除摘要匹配且位于 `<RUN_DIR>` 内的文件；⑤ 绝不删除业务 unit、`~/.config/systemd/user`、身份文件、其他 job 或任何非本 run 资源；⑥ 上述任一步无法确认归属 → 停止自动清理并报告，`cleanupVerified=false`。`verified:true` 必须同时满足：预采集原 PID `/proc` 缺席且无复用、原 `ControlGroup` 递归空、两次 show 快照一致、无替换代次；**`unit not-found`、`MainPID=0`、cgroup 目录不存在三者均不得作为单独成功证据**。

**G3.10 不等价声明**：本实验只产生「真实 systemd GC 与退出证据」这一项证据，不含三角色原生产品组合、`WPC-EV-02` 交接、真实 jobId/lease/ledger、M1 运行时 51 秒窗口、`WPC-HO-P1..P10` / `WPC-HO-F1..F9` 与 C1–C6 产品组合证据。即使 M3 全绿，也只能说明 `--collect` 可与原身份验证、独立退出证据兼容，**不能**据此宣布 `M-P2-NATIVE-01` 完成或把 `deploymentReady` 改为 true。

### G4 后续决策门槛

- **M3 执行门槛**：只有用户**单独批准 G3.2 的具体命令清单与维护窗口**之后才可执行；本批到此为止，等待授权。
- **M3 证明 `--collect` 与原身份验证、独立退出证据兼容** → 才提交 `DEV-COLLECT` 最小生产修改方案（仅 `src/worker-submission.cjs` 的 `commandArgs()` 与 `src/worker-native-control.cjs` 的 `args` 各补一个 `--collect`，加派生回归；不改 51 秒限制、原 `T`、`60000/5000/70000`、`allowStop`、普通 Jobs 默认、`deploymentReady`）。该方案**现在只是待提交文本，未实施**。
- **真实 GC 导致关键证据不可恢复，或无法排除残留进程与换代混淆** → **冻结 `DEV-COLLECT`**，不降低 C 层证据标准、不拆窗、不以 lab 等价替代。

### G5 边界与结论

本批未改 51 秒限制、原 `T`、`60000/5000/70000`、`allowStop`、普通 Jobs 默认、`deploymentReady=false`；未执行完整 C3-B、未接正式 Worker 后端、未执行 ROLLOUT/P3、未触碰公网及业务 unit、未执行 Git `add`/`commit`/`push`、未创建/停止/回收任何真实 unit、未新增通用评审工具。8 条硬约束不变，`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前。**交付物**：G1 六项收尾核对结论（含两处纠偏与两处边界限制）、G2 最终 M1/M2 回归记录、G3 可单独授权的 M3 命令/隔离/取证/冻结/回退方案。**结论：方案就绪，等待用户对具体命令与维护窗口的单独授权；在此之前不执行 M3、不进入 DEV-COLLECT。**

## M-P2-NATIVE-BOUND-IMPL-01：51 秒失败收尾边界 M1+M2 受限实施（2026-11-12）

> **当前纠偏（2026-11-12，`M-P2-NATIVE-GC-PREP-01`）**：I1 的 `lease.json` 时间字段描述已按实际 schema 更正；I1 的「仅约束验收路径」表述已改为「对显式 Native 组合路径上每一次执行无条件生效」。测量起点 `S` 与 `session.stop()` 起算关系、启动/登记是否在窗口内、窗口到期后 fs I/O 的有界性，统一以 `M-P2-NATIVE-GC-PREP-01` 专章 G1 的收尾核对为准；I1–I5 其余正文作为上一批时点快照保留。
>
> 用户正式决策：认可 `M-P2-NATIVE-BOUND-01` 的 B 结论，批准 **M1+M2 受限实施**，**M3、DEV-COLLECT 暂缓**；目的是「最小、可回归的工程实现验证 51 秒失败边界」，不再新增纯评审批次或与实施无关的评审脚本。本批改动范围：`src/worker-terminal.cjs`、`src/worker-native-product-scope.cjs`、`src/worker-native-product.cjs`、`test/worker-native-bound-window.test.cjs`（新增）、`test/fixtures/worker-native-product-fixture.cjs`、`test/fixtures/worker-native-product-owner.cjs`、`PROJECT_PLAN.md`。证据等级全部为**本机**（真实子进程 + 注入 manager/cgroup），不升格为 lab 或产品组合证据；交接关联 `WPC-EV-02`、owner 失效关联 `WPC-EV-04`。未执行真实 unit、公网/业务 unit、完整 C3-B、ROLLOUT、P3、Git 写操作。

### I1 M1：可信窗口起点与双时钟关系（结论）

| 项 | 判定 |
|---|---|
| 可信起点 `S` | `execute()` 内 `used = true` 之后、原 owner 进程里第一次 `budget.now()` 的 `{wall, mono}` 双时钟样本。它等于「单一执行接受其事件」的时刻，早于 `notify` 与首个 stop，是比静态 51 秒预算「以通知为起点」更保守的收紧 |
| 为什么可信 | ① 只能经 `execution.run(permit, event)` / `expire(permit)` 到达，`permit` 是原进程内 `Object.freeze({})` 能力对象，不序列化；② `eventSchema.strict()` 只接受 `eventId/executionId/reason`，外部请求**没有时间/窗口字段**可注入；③ `used` 在 `S` 之前置位且重放走 `query()`，`acceptanceWindow.open()` 只在 `!start` 时写一次，窗口**不能刷新**；④ `S` 由 `clock()` 采样，`timerBudget.now()` 以 `scope.owner.clockAnchor`（一次性 `launch-owner.json`、`O_EXCL`、被 `pin()` 与 `readNativeProduct()` 双重校验）为基线，wall/mono 任一回拨即 `CLOCK_CHANGED`；⑤ `left()` 取 wall 剩余与 mono 剩余的**较小者**，单钟前跳也不能延长授权 |
| 与原 `T` 的关系 | `T = Date.parse(scope.binding.deadline)` 不变，`monoT = anchor.monotonicUs + (T - anchor.wallMs)*1000` 不变。窗口截止 `W = { wall: S.wall + 51000, mono: S.mono + 51000000n }` 是**只收紧的绝对上限**：`executionUntil = min(now+cleanupMs, T+cleanupMs, W.wall)`，`executionMono` 同理；`setupWall/setupMono`、`publishUntil/publishMono`、每角色 `endWall/endMono` 均因继承 `executionUntil/executionMono` 自动受约束；`observeClosed()` 的 `until/mono` 也加入 `W`；`timerBudget.left()` 对 `before()` / `observe()` 的所有调用一律钳制到 `W` |
| 传播到角色进程 | **纠偏（`M-P2-NATIVE-GC-PREP-01`）**：时间字段只写在 `CLAIM`（`{version:1, executionId, eventId, requestHash, until, untilMonotonicUs}`）与 `publication`（`{event, leaseId, until, untilMonotonicUs, publishUntil, publishUntilMonotonicUs}`）中；`lease.json` 的 `terminalLeaseSchema` 是 `{version:2, kind:'terminal-execution', executionId, leaseId, owner}`，**不含 `until` 或任何时间字段**，原文「钳制后的 `until` 写入 `CLAIM`、`lease.json` 与 `publication`」不成立，已更正。角色侧 `budget.left(p.until, ...)`、`notifyWall/notifyMono` 由 `publication` 的钳制值在 `W` 到期；owner 侧冻结写入 `RESULT` 后，角色看门狗亦拒绝继续。无需新增跨进程协议 |
| 隔离判据 | 仅 `prepareExecution(options, native = true)`，即 `prepareNativeTerminalExecution()` ← `createNativeProduct()`（显式原 owner 组合、私有 manifest、`isNativeProductDriver`）。**该路径上没有「验收模式」开关**：窗口对此组合下**每一次** `execute()` / `observeClosed()` 无条件生效，因此未来正常 Native 产品执行同样受 51 秒上限约束（属收紧而非授权放宽），超过 51 秒的清理会被提前冻结。`prepareTerminalExecution()` / `startTerminalRole()` 传 `window = null`，**普通 Jobs、正常 Worker、全部 E2 lab 行为与字节级预算不变**（由定向回归覆盖） |
| 到期语义 | `left()` 到 `W` 抛既有 `WORKER_TERMINAL_EXPIRED`；`execute()` catch 返回 `summary('unknown')`（已提交动作）或 `summary('not-started')`（未提交），写 `RESULT`、保留 lease/claim、`closed = true`；`observeClosed()` catch 返回 `summary('unknown')`，不写 `FINISH`/`CLOSED`。**不产生** `verified:true` / `released:true` / `cleanupVerified:true`，不重试、不补回执、不重建 permit |

**旧行为 → 新行为**：旧 `executionUntil = min(now+60000, T+60000)`、`observeClosed until = min(start+5000, T+70000)`、`observe() = T+70s`，运行时完全没有 51 秒门禁；新实现在上述每个截止上再取一次 `min(..., W)`，并在 `left()` 统一兜底。常量 `60000/5000/70000`、原 `T`、`eventSchema`、capability/permit 校验、`allowStop`、`deploymentReady` 全部未改。`createNativeProduct()` 新增可选 `clock` 参数仅为受控回归提供双时钟注入（不传时仍为 `sampleClock`），不是外部可调用接口。

### I2 M2：五类失败与组合回归（`test/worker-native-bound-window.test.cjs`）

| 用例 | 注入方式 | 结论与关键断言 |
|---|---|---|
| W1 常量 | 静态断言 | `NATIVE_ACCEPTANCE_WINDOW_MS === LIMIT_SECONDS*1000 === 51000`；`DEFAULT_NATIVE_POLICY` 仍 `60000/5000/70000`；`--assess` 仍 51 |
| W2 成功路径 | 真实墙钟 + 双时钟读数 | `phase:'closed'`、`verified:true`、`released:true`、guard 退出已核实、`stopCalls=['controller','worker']`；`claim.until` / `untilMonotonicUs` 均 ≤ 首次 stop 提交时刻 + 51s，且 `< T+60000`（证明**窗口**而非原 T 上限在起作用）；重放不改 CLAIM inode、不重发 E2 |
| W3 × 3 窗口越界 | 注入双时钟，在首个 stop 提交后分别只推 wall / 只推 mono / 两者都推 52s | 三种情况下原 `T+60s` 均未到期，仅 `W` 越界；`status:'unknown'`、`actionMayHaveCompleted:true`、无 `FINISH`/`CLOSED`、lease/claim 保留、无第二次 stop、重放不刷新 CLAIM。`left()` 取双钟较小值，故单钟前跳也无法延长 |
| W4 ACK 丢失＋组残留 | 首个 stop 后第一次 controller 快照抛 `LOST_SNAPSHOT_ACK`，同时 `f.residual=true` | `unknown`、`controllerExitVerified:false`、`stopCalls=['controller']`，worker 永不被停止；lease/claim 冻结 |
| W5 提前 GC | controller `LoadState='not-found'` 且三属性清空，但原 PID 仍存活、cgroup 未排空 | `not-started`/`unknown`，`f.stopCalls=[]`，`fs.stat('/proc/<原PID>/stat')` 仍存在；证明 unit 消失不能单独作退出证明 |
| W6 迟到回执 | Promise 门闩卡住一次 controller 快照，期间推过窗口并让 driver 自身 1s 操作期限到期，再释放 | 冻结 `unknown`，无迟到成功回执、无第二次 stop、CLAIM inode 不变 |
| W7 / W7b 真实墙钟 | `f.residual=true` 单角色残留；以及 controller 残留 10s 后清空 + worker 残留的串行组合 | 用例整体耗时约 25.5s / 35.9s；`session.stop()` 起算的真实墙钟断言为 `≥14000ms` / `≥23000ms` 且均 `≤51000ms`，monotonic 同步断言 `≤51000000us`。结论 `unknown`，`controllerExitVerified` 在组合用例为 true、`workerExitVerified` 为 false，无 `CLOSED`。**不是模拟时间** |
| W8 真实 owner 死亡 | 独立子进程 owner 在「首个 stop 已提交、正处于 15s 退出轮询」时被 `SIGKILL`，父进程作外部只读观察 | `terminal-offer/claim/lease` 三份持久内容与死前逐字节相同（无 permit 重建）；`FINISH`/`CLOSED` 均 ENOENT；`RESULT` 若存在也 `verified/released !== true`；私有端口不可达；真实耗时 ≤51s。owner 死亡按冻结语义**不自动清理 worker 子进程**，故不把「子进程全部退出」误写成验收条件 |

三种结论覆盖：真实清理完成（W2）、安全失败冻结（W5 的 `not-started`、W8 的持久冻结）、动作可能执行但结果未知（W3/W4/W6/W7/W7b 的 `unknown`）。全部用例同时断言：无第二次 stop、无 E2 重发、无 permit 重建、无超时后成功回执。三角色顺序由 W2 的 `['controller','worker']` + guard close/外部观察锁定。

### I3 验证结果（均为本批实测）

- 新增文件串行（最终 11 项）：`node --test --test-concurrency=1 test/worker-native-bound-window.test.cjs` → **11/11、fail=0、exit0，153.295 秒**；其中新增的组合用例 W7b 另单独复跑 **1/1、exit0，37.419 秒**。
- 六文件串行定向回归：`test/worker-native-bound-window.test.cjs`、`test/worker-native-product.test.cjs`、`test/worker-terminal.test.cjs`、`test/worker-terminal-publication.test.cjs`、`test/worker-terminal-review-native.test.cjs`、`test/c3b-window-plan.test.cjs` → **106/106、fail=0、exit0，749.721 秒**（含全部 lab E2 与原生既有回归，证明非 Native 路径不退化）。该次运行时新增文件为 10 项；随后只追加了 W7b 一项测试，**生产源码与 fixture 在两次运行之间未再改动**。
- `npm run check` **exit0**；`git diff --check` **exit0**；`node --check` 覆盖新增测试与两个改动 fixture；IDE 诊断 **0 条**。
- `node scripts/p2-consistency-audit.cjs --audit` → **11/12、ready=false、exit1**；唯一失败 `no-production-source-changes`，`findings.sourceChanges = ['src/worker-native-product-scope.cjs','src/worker-native-product.cjs','src/worker-terminal.cjs']`；其余 11 项全绿，`executionAuthorized=false`、`deploymentReady=false`、`fileWrites=0`、`gitMutations=0`。
- `test/p2-consistency-audit.test.cjs` → **11/12**，失败项为「`--audit` 应 exit0」这一 CLI 只读断言，根因同为上述 `src/` 改动。
- **审计变红的归属**：实施前 `git status --porcelain` 基线仅 `PROJECT_PLAN.md` 一处未提交；三处 `src/` 改动 **100% 来自本批**，不存在「既有未提交源码修改」混淆。按 B3.1 用户裁定如实保留红色，**未删除检查项、未改判定规则、未改脚本、未执行任何 Git `add`/`commit`/`push` 刷绿**。
- 未运行全仓 `npm test`：除已知该审计测试按原规则会红外，还因本批 106 项定向回归已覆盖所有受影响路径；不虚构全量通过，也不宣称历史 funnel/DIAG1/批量删除等既有偶发问题已解决。

### I4 仍未闭环与本批限制（不推断为通过）

1. **M3 未执行**：真实 systemd `--collect` 快速 GC 后原 PID `/proc` 缺席、PID 复用排除、原 `ControlGroup` 独立可读性、`InvocationID` 换代排除仍只有本机注入证据；需点名真实 unit 命令、隔离范围、窗口上限、失败冻结与回退单的**单独授权**。
2. **C1–C6 真实产品组合证据全部缺失**；两个 submitter 仍不带 `--collect`；完整 C3-B 仍禁止；正式入口仍未接 Worker。本批不降低 C 层证据等级、不拆窗、不把 lab 等价当验收。
3. **实现级限制（既有，本批未引入亦未消除）**：`execute()` 中少数本地文件操作（`once(RESULT)`、`registry.save(ledger)`、`check()` 内的 fs 读）没有 `bounded()` 定时器包裹。窗口保证覆盖**所有 budgeted await 与所有阶段边界**（`left()` 每次调用都钳制），但若本地文件系统本身无限挂起，源码无法给出「绝对实时」证明。M3 的真实环境测量仍需把这一项列入观察项。
4. 本批的固定名称解释、`--collect` 研究口径沿用 B3.1；`clock` 注入只是测试装配，不构成新的外部授权面。

### I5 结论与下一批

**对「51 秒失败边界能否通过最小工程实现验证」的直接结论：可行（受限）。** 依据：M1 已把窗口下发到运行时且只收紧、可信起点与双时钟关系明确、外部请求无法构造或刷新；M2 用确定性交错、双时钟越界与**真实墙钟**（15s 与 15s+15s 串行组合）证明三种结论均能在窗口内到达，且没有伪造成功、重发、重建或迟到回执；全部既有相关回归 106/106 不退化。因此 **B3 的「若 M1 证明任一失败分支无法在 51 秒内安全冻结则自动转 C」未触发**，不转 C、不停投入。

**但这不是「原生产品验收可行」**：`M-P2-NATIVE-01` 仍**未完成**，`deploymentReady=false` 不变，8 条硬约束、长期方向 C、A+C 裁定不变，`M-P2-ROLLOUT-01` 不实施、P3 不提前、普通 Jobs 仍是默认。C 层真实证据与 `--collect` 工程缺口依然「条件不足」。

**是否值得进入 M3：值得提交授权申请，但本批不进入、也不视为已获授权。** M1+M2 已经把 M3 的验证目标收敛为三项可点名的真实 systemd 证据（E1/E2/E3）与一个明确的失败冻结/回退单，不再需要先做无终点评审；建议下一批仅准备授权材料，等用户单独批准后再执行。**DEV-COLLECT 继续暂缓**：在两个 submitter 加 `--collect` 之前，仍需先取得 M3 的真实 GC 证据，否则只会重复回到同一阻塞点。

## M-P2-NATIVE-BOUND-01：51 秒失败收尾边界与 C 层证据矩阵（2026-11-12）

> 用户正式选择 **DEV-BOUND**：认可 DEV-COLLECT 是真实工程缺口，但在 51 秒失败收尾边界被证明前，不批准两个原生 submitter 的生产源码改造。本批为**纯只读设计分析**，只允许阅读源码、测试、历史证据与文档，并更新 `PROJECT_PLAN.md` 的本批设计结论。**未改 `src`/`test`/`scripts`、未运行真实 unit、未改时间常量/`allowStop`/`deploymentReady`、未碰公网与业务 unit、未执行完整 C3-B/ROLLOUT/P3、未做 Git 写操作。** 所有源码/测试证据等级为**本机**；交接关联 `WPC-EV-02`，owner 失效边界关联 `WPC-EV-04`；不升格为产品组合证据。

### B1 六项专题结论

#### B1.1 五类失败场景与多角色退出顺序

三角色顺序：启动提交 `worker → controller → guard`（`src/worker-native-startup.cjs:105`）；终止 `controller → worker → guard close → guard 外部观察退出`（`src/worker-terminal.cjs:429,458-459,484-500`）；产品侧先 `gone(guard)` 再 `observeClosed()`（`src/worker-product.cjs:79-82`）。测试锁定 `['notify','observe-ready','stop-controller','stop-worker']`（`test/worker-terminal.test.cjs:24`）与 `['controller','worker']`（`test/worker-native-product.test.cjs:53`）。

| 场景 | 代码分支 | 结论 | 是否等满 15s / 60s / 70s | 51 秒边界状态 |
|---|---|---|---|---|
| Owner 死亡 | `src/worker-terminal.cjs:323` `OWNER_CHANGED`；角色侧 `:154,161` `live()`；watchdog `:299-305` 100ms | **安全失败冻结**：`summary('not-started'/'unknown')`，`phase:'unverified'`，不重建 permit、不接管 E2，lease 保留 | 否，`check()` 阶段即抛错 | 即时冻结，但**无 51 秒端到端计时断言** |
| ACK 丢失 | `src/worker-systemd.cjs:320-322` 一次性 `terminalStops`（`Lost ACK ... consumes this generation forever`）；`:333-334` `submitted=true, stopped=false`；`worker-terminal.cjs:433` → `:463` `summary('unknown')` | **退出未核实**：只查原 `RESULT`，不重发、不重试、不回滚 | 否，ACK 失败直接进 catch | 即时冻结，无总耗时断言 |
| MainPID 退出但 cgroup 残留 | `worker-systemd.cjs:185-195` 返回 `residual:true, groupEmpty:false`；`worker-terminal.cjs:450` 不报错继续 25ms 轮询；guard 侧 `:496` 同理 | **退出未核实**：`exits.*` 保持 false，`summary('unknown')` | **是**：controller/worker 各最多 `min(begin+15s, executionUntil)`，顺序最多 30s；guard 最多 5s | **唯一可能触及 51 秒的分支**，且无端到端耗时断言 |
| unit 提前被收集 | `worker-systemd.cjs:176` `gone` → `:189` 三属性全空 → `:190-191` `!alive && empty` 才返回 `unit:null`；`worker-terminal.cjs:431` 跳过 stop、`:449` 直接 break | **成功收尾**或 `WORKER_SYSTEMD_GENERATION_CHANGED` | 否，提前结束 | 提前 break；但真实 GC 后 `/proc` 与 cgroup 可读性无真实证据 |
| 多角色退出顺序 | `worker-terminal.cjs:429,457-459,484-500` | 任一环节失败即 `unverified`，不写 `CLOSED` | 依环节 | 现有测试只断言调用顺序，**未断言三角色完整时序与耗时** |

组合场景缺口（本机测试亦未覆盖）：owner 死亡发生在 15s/5s 轮询循环内部、ACK 丢失与残留组叠加、丢 ACK 后 guard `close` RPC 也丢 ACK、产品组合路径注入 `LoadState='not-found'`。

#### B1.2 51 秒窗口与 60/70 秒的真实时序关系

**51 秒是静态评估窗口，不是运行时门禁。** `scripts/c3b-window-plan.cjs:20-24` 定义 `1+6+15+15+6+3+5=51`（通知、初始快照、等 controller 退出、worker 停止、最终快照、回执核实、余量），`:33` 记 `absoluteLimitSeconds:51`；W6 把它写为「不放宽 51 秒绝对验收窗口」（`docs/WORKER_PRODUCT_CONTRACT.md:364`）。但 **`src/` 全域检索 `51000` / `absoluteLimitSeconds` / `LIMIT_SECONDS` / 51 秒门禁均为 0 命中**——该窗口只存在于只读评估脚本与文档，未下发到运行时。

运行时用的是另一套时钟：`src/worker-terminal.cjs:111-123` 的 `timerBudget` 以原 `T = Date.parse(scope.binding.deadline)` 为锚，`before()=left(T, monoT)`、`observe()=left(T+70000, monoT+70000000n)`；`:394-395` `executionUntil = min(now.wall+cleanupMs, T+cleanupMs)`；`:438` 每角色 `endWall = min(begin+15s, executionUntil)`；`:489` guard `until = min(start+5s, T+observationMs)`。`src/worker-product.cjs:79` 外层 `end = min(now+5s, deadline+observationMs)`。常量来自单一 manifest `src/worker-native-product-scope.cjs:14` 的 `60000/5000/70000`，`:26` 用 zod 字面量锁死。

| 量 | 性质 | 实际值 |
|---|---|---|
| 51 秒 | 静态评估窗口 + W6 文字约束（起点＝通知） | 运行时无对应门禁 |
| `cleanupMs=60000` | **执行截止上限** | `min(now+60s, T+60s)`，不是 `sleep(60s)` |
| `observationMs=70000` | **外部观察截止上限** | `T+70s`；guard `RuntimeMaxUSec=60s` 且 `active+RuntimeMaxUSec ≤ T+65s` |
| `guardStartupSlackMs=5000` | 启动余量 | guard `TimeoutStartUSec ≤ T+5s`；登记 ≤15s 含在启动 ≤45s 内（`worker-native-startup.cjs:48,129-131`） |
| 15s / 5s / 1s / 25ms | 每角色轮询上限、guard 观察上限、单次 RPC、轮询间隔 | `:438,:489,:141,:451` |

**成功路径**：`:431` 已退出则跳过 stop；`:449` / `:495` 在 `unit===null && groupEmpty===true && lastInvocationId===expected.invocationId` 时立即 `break`。因此 60/70 秒不是最低耗时，成功可远早于 51 秒结束。

**失败路径**：`executionUntil` 允许到 `T+60s`，`budget.observe()` 允许到 `T+70s`；残留组分支会耗到 15s/角色 + guard 5s。`test/worker-terminal.test.cjs:78-82,134-139` 用 `f.advance()` 注入虚拟时钟越过 `T+60001` / `T+70001`，只证明「到期即拒绝」，**不是真实等待、也不是 51 秒内收尾证明**。现有 8 个相关测试文件中没有一例测量「从首个 stop 提交到三种结论之一」的墙钟耗时并断言 `≤51s`。`scripts/c3b-window-plan.cjs:102-105` 的 `budget-overrun/unverified-worst-case-bound` 因此是**未证明最坏边界**，不是「已证明超窗」。

**额外缺口**：51 秒预算以「通知」为起点，运行时以 `T`（原 deadline）为锚，两者时钟基准未统一，且无接口把窗口边界传进 terminal 链。这是接口/契约缺口，不是单纯的耗时问题。

#### B1.3 三种结论的代码对应

| 结论 | 返回值 / 状态字段 | 冻结语义 |
|---|---|---|
| **成功收尾** | `worker-terminal.cjs:501-507` `summary('stopped')` + `verified:true, released:true`、`FINISH`/`CLOSED`、`phase:'closed'`；`controllerExitVerified`/`workerExitVerified`/`guardExitVerified` 全 true | 释放 lease、ledger `complete`、解锁 |
| **安全失败冻结** | `:463` `summary('not-started')`（未提交动作）；`worker-product.cjs:78,83` `phase:'unverified'`；`:382-384` `verified:false` + `failureStage`；controller `:124-128` `op.status='unverified'` + `failureStep` | 保留 lease/claim/permit，不写 `FINISH`/`CLOSED`，不自动清理、不重试、不延长 `T`；`WPC-INV-01/02/07` |
| **退出未核实** | `:463` `summary('unknown')`（`actionMayHaveCompleted=true`）；`:508` `observeClosed` catch 返回 `summary('unknown')`；`worker-systemd.cjs:334` `submitted=true, stopped=false`；`worker-terminal-review.cjs:185` `phase:'action-unknown'` | 代码无 `status:'frozen'` 字面量，冻结由 `closed=true`、`used=true`、保留 lease/claim 与「不写成功回执」实现 |

`F4`（丢 ACK 以原 receipt + 实际退出核验）、`F5`（未知身份不 stop/报告未核实）、`F6`（预算耗尽保留 `unverified`）、`F8`（owner 死亡）、`F9`（不重跑/不延长 T）与上述三种结论一一对应；`scripts/c3b-window-plan.cjs:60-63` 的 `failureFreeze` 三条一致。

#### B1.4 `inspect()` 的证明逻辑（`src/worker-systemd.cjs:170-196`）

判定顺序：`scope()`（registry 登记身份、boot、root、组重叠）→ `query()` 前置快照 → `processAlive()` → `groupEmpty()` → `query()` 后置快照 → 双快照 `same()` 与第二次 `processAlive()` 一致 → 第二次 `scope()` → `gone = LoadState==='not-found'` 分流 → 非空时 `policy()` + `RuntimeMaxUSec` 比对 + `InvocationID`/`ControlGroup`/`MainPID` 代次比对 → **仅 `!alive && empty` 才返回 `unit:null, groupEmpty:true`**（`:190-191`）→ 否则 `gone || empty || retired` 直接 `WORKER_SYSTEMD_GROUP_UNVERIFIED`（`:192`）。

**明确结论：unit 消失不能单独推出原进程与控制组已退出**（`test/worker-systemd.test.cjs:419` 注释逐字如此）。所需独立证据：① registry 登记的 `expected` 身份（不是从已消失 unit 现读）；② `/proc/<原PID>/stat` 缺席或 Z/X 且 startTime/Uid/cgroup 匹配（`:114-129`）；③ 唯一可识别 hierarchy 上原 `ControlGroup` 目录及子目录 `cgroup.procs` 全空（`:130-168`）；④ 两次 `show` 快照一致，not-found 时 `InvocationID`/`MainPID`/`ControlGroup` 全空（`:174,:189`）；⑤ `lastInvocationId` 取自登记值（`:191`）。

生产 `src` 全域无 `--collect`（0 命中），`systemd-run` 仅 `worker-submission.cjs:163` 与 `worker-native-control.cjs:80` 两处，args 见 `:130` / `:76`，均不带该参数。unit 名由 `crypto.randomUUID()` 派生、`nameFor` 固定格式（`worker-instances.cjs:32,142`），不是共用固定名。

#### B1.5 `systemd --collect` 对退出证据的影响

| 情况 | 对证据的影响 | 现有证据等级 |
|---|---|---|
| 成功退出 | unit 被 GC，`LoadState='not-found'`；`inspect()` 走 `registered-identity-and-native-absence`，仍要求 `!alive && empty` | 本机注入（`test/worker-systemd.test.cjs:225-232,420-445`）；隔离 lab 三 unit 脚本记 `alreadyCollected`（`scripts/real-unit-triple-check.cjs:60,209-214`） |
| 失败退出 | unit 可能仍存在但 `ActiveState='failed'`；需 `inactiveCleared`（`!alive && empty && MainPID==='0' && !InvocationID && !ControlGroup`）或代次比对通过 | 本机注入 v1/v2 × 5 场景矩阵 |
| 快速 GC | **丢失 systemd 侧原代次字段**（`:189` 强制三属性空）；保留的是原 PID `/proc` 缺席 + 原 cgroup 目录递归空 + 双快照；若 GC 后 cgroup 路径被移除，`groupEmpty()` 的 ENOENT 分支需二次 `readdir` 才接受（`:156-159`），「目录不存在」是否等价「组空」只有本机注入口径 | **无真实 systemd 证据**；PID 复用、换代排除、hierarchy 可读性均未在真实环境验证 |

隔离实验里的 `alreadyCollected` 不是生产 driver 的退出证明（`scripts/real-unit-matrix-check.cjs:216-223`、`real-unit-triple-check.cjs:60`）。

#### B1.6 两个门禁独立性复核（历史冲突描述再核实）

| | 普通 `stop()`（`:338-356`） | Native `stopTerminal()`（`:311-336`） |
|---|---|---|
| 门禁 | `!allowStop` → `WORKER_SYSTEMD_STOP_DISABLED`（`:340`）；`REASONS`（`:341`）；`stopLease` 的 kind=execution/owner/代次映射（`:344` → `:88-96`） | `nativeProduct`（`:311`）；`verifyNativeTerminalAction` → `nativeAction`（`worker-terminal.cjs:512-518`）：`used/busy/armed/lease/claim/notifyAttempted/readyObserved`、stage 限 controller/worker、`same(expected, binding[stage])`、`executionId`/`reason` 一致；一次性 `terminalStops`（`:320-322`）；`signal` |
| 是否检查 `allowStop` | 是 | **否** |
| 是否检查 execution/permit | 否 | 是（三次：`:317,:319,:332`） |
| 返回 | `stopped:true`（提交后再 `inspect` 要求 `unit===null`，`:353-354`） | `submitted:true, stopped:false`（`:334`），退出证明交给外部只读轮询 |
| 共享原语 | 同一个 1000ms `operation()`、同一个 `inspect()` / `scope()` / `query` / `processAlive` / `groupEmpty`、同一条 `systemctl --user --no-block stop` | 同左 |

**判定：两个门禁在授权上完全独立，在退出证明原语上共享。** 二者互不读取对方门禁变量；默认 `allowStop=false` 时 `stopTerminal` 仍可用（`test/worker-native-product.test.cjs:11-12`）。因此历史冲突描述中的 `allow-stop` 项（「`stopTerminal` 需 `allowStop=true`」）**已被证伪**；`scripts/c3b-window-plan.cjs` v2 已把 `terminal-authority` 列入 `verifiedMechanisms`（`:111-113`），`unit-collection` 改标 `implementation-gap`。本批再次核实无误。

### B2 C1–C6 真实证据与冻结矩阵

每项均按「被观察对象 / 身份依据 / 独立观察主体 / 绝对截止 / 成功证明 / 未核实冻结出口」列明。**当前所有条目的证据等级为本机或 lab，均未取得真实产品组合证据。**

| 编号 | 被观察的实际对象 | 身份依据 | 独立观察主体 | 绝对截止时间 | 成功证明 | 未核实时的冻结出口 |
|---|---|---|---|---|---|---|
| `WPC-ACC-C1` | worker / controller / guard 三个 transient unit 实例；同名换代、未知调用者、错误组 | registry 登记 `generationId`(UUID)→`nameFor` unit 名、`InvocationID`、`MainPID`、`ControlGroup`；`scope()` 校验 boot/root/组不重叠 | `driver.inspect()` / `scope()`（`show` 双快照 + `/proc` + cgroup 文件）；guard READY 由 manager 从自身 MainPID 独立接收 | 原 `T` 之前；启动 ≤45s（登记 ≤15s 含内）；guard `TimeoutStartUSec ≤ T+5s` | 三角色 `observed` 与 `expected` 全 `same()`；`policy()` 校验 `RuntimeMaxUSec`；换代/未知/错误组一律拒绝 | `WORKER_SYSTEMD_GENERATION_CHANGED` → `status:'unverified'`、`startupRegisteredVerified=false`，不重试不清理 |
| `WPC-ACC-C2` | guard 的 `Type=notify` / `NotifyAccess=main` 真实 READY 与准入 | guard `InvocationID`/`MainPID`/`ControlGroup`；`verifyActivation` 的 `readyAccepted`、`activeState=active`、`subState=running` | systemd manager（从 guard 自身 MainPID 收 READY）+ `driver.verifyActivation()`；owner 侧 `readyObserved` | 原 `T` 之前；`notify`/`observe-ready` 受 `check('execute')` 与 `executionUntil` 约束 | `readyObserved=true` 且 `readyAccepted=true`；登记成功/notify 回调**不等于**准入 | ACK 丢失 → `summary('not-started')`、`notifyAttempted=true, readyObserved=false, failureStage:'notify'`，lease 保留、不重发 |
| `WPC-ACC-C3` | controller、worker 原进程退出 + 各自 cgroup 递归排空 | `lastInvocationId === expected.invocationId`；原 PID `/proc/<pid>/stat` 缺席或 Z/X 且 startTime/Uid/cgroup 匹配；原 `ControlGroup` 在可识别 hierarchy 上 `cgroup.procs` 全空 | `driver.inspect()`（外部只读；非 manager ACK） | `executionUntil=min(now+60s, T+60s)`；每角色 `endWall=min(begin+15s, executionUntil)` | `unit===null && groupEmpty===true && lastInvocationId` 匹配 → `break`；`controllerExitVerified`/`workerExitVerified=true` | `IDENTITY_CHANGED`/`EXIT_UNVERIFIED`/`EXPIRED` → `summary('unknown')`，保留 lease/claim，不补回执、不重试 |
| `WPC-ACC-C4` | `stopTerminal` 提交后 guard 的原进程退出与组空（外层观察） | guard `InvocationID`/`MainPID`/`ControlGroup`；`submitted=true, stopped=false` **不是**退出证明 | `observeClosed()` 的外部只读 `driver.inspect()`；产品侧 `gone(offer.roles.guard)` 等 guard PID 消失 | `until=min(start+5s, T+observationMs)`；外层 `budget.observe()=T+70s`；产品侧 `end=min(now+5s, deadline+observationMs)` | `guardExitVerified=true` + `FINISH`/`CLOSED`（`verified:true, released:true`）+ `phase:'closed'` | `observeClosed` 失败 → `summary('unknown')`、`closed=true`、`verified:false`，无 `CLOSED`、不释放 |
| `WPC-ACC-C5` | 原 owner 进程存活与身份；原 `T` 与 `permit` | `processIdentity()` 的 pid/startTime/uid/key；`permit` 为原进程内原对象（`authorize(value!==permit)`） | 角色侧 `live(own)` / `live(original.owner.owner)`、100ms watchdog、`worker-terminal-review` 独立观察 | 原 `T` 不延长；`left()` 只 `fail('EXPIRED')`；`WPC-INV-07` | owner 存活且 `same()`；`clockAnchor` 单调；到期/撤权仍由原看门狗终止（`F3`） | owner 死亡 → 不重建 permit、不接管 E2、`summary('not-started'/'unknown')`、lease 保留、端口不可达 |
| `WPC-ACC-C6` | 同 Worker / `jobId` / 归档锁 / 授权 / 原 `T` 的显式 `WPC-EV-02` 交接 | `WPC-HO-P1..P10`；归档锁 inode、`jobId`、`leaseId`、`generationId` | owner 侧 `verifiedOpen()`；controller 核验旧子进程退出后 `spawnChild()`；服务侧 `PrototypeBackend.handoff()` 只是其中一步 | `≤10s 且 ≤原 T`；不延长 `T` | 前后身份/权限/截止不变、`phase:'closed'`、`handoffSemantics` 分层一致 | `WORKER_PRODUCT_UNVERIFIED` + `productStage`/`failureStep`、`phase:'unverified'`，不新开子进程、不换端口、不重试 |

**失败矩阵汇总**：见 B1.1 表。三类结论中，「成功收尾」只在 `unit===null && groupEmpty===true && lastInvocationId` 匹配且三角色全部核实时出现；「安全失败冻结」对应动作未提交或 owner/身份失效；「退出未核实」对应已提交但退出证据不全（含 ACK 丢失、组残留、快速 GC 后证据不可读）。任一层失败即冻结后续层，只处理仍可核实的当前 generation（契约 8.1）。

### B3 三选一结论与 DEV-COLLECT 直接决定

**结论：B — 有条件可行。**

- **A 不可选**：运行时无 51 秒硬门禁、窗口与 `T` 时钟基准未统一、无任何 51 秒内失败收尾的耗时证明、C1–C6 真实产品组合证据全部缺失。宣布「可行」等于降低 C 层真实证据要求。
- **C 不可选（当前证据不足以下此结论）**：尚未证明「在既定约束下无法同时满足」。硬约束禁止的是**放宽** 51 秒窗口、改常量、开 `allowStop`、执行完整 C3-B、lab 等价、延长期限；而「新增一个更严格的 51 秒运行时门禁并统一时钟锚」属于收紧、不属于放宽，且成功路径源码级已证明可提前结束、失败冻结是即时的。因此不能断言物理或契约上无解。
- **B 成立**：可行路径存在明确前提，且这些前提尚缺证据、需接口改造；见下方条件。

**直接决定是否进入 DEV-COLLECT：不进入。**

理由：DEV-COLLECT 当前定义只修改两个原生 submitter 以兼容 `--collect`。它既不提供 B1.2 指出的「51 秒运行时门禁 + 统一时钟锚」，也不提供 B1.5 指出的「快速 GC 后原 PID / cgroup 独立可读」的真实证据，更不产生 C1–C6 的真实产品组合证据。单独实施只会消耗一轮生产源码改动、使 `no-production-source-changes` 按原规则变红，随后仍回到同一阻塞点。按用户「不再产生无明确终点评审批次」的要求，本批不把「补证据」包装成新评审，而是把前提压缩为三项有明确完成标准的可验证步骤：

| 条件 | 最小方案（明确终点） | 完成标准 | 需要的授权 |
|---|---|---|---|
| **M1** 门禁与时钟锚 | 定义 51 秒窗口起点与 `T` 的关系；新增运行时门禁，把 `execute` / `observeClosed` 的实际截止压到 `min(现有截止, 窗口边界)`。**不改 `60000/5000/70000` 常量值**、不放宽窗口、不延长 `T`、不重试；超时即 `summary('unknown')` 冻结并保留 lease/claim | 源码可证明任何失败分支在窗口边界前必进入三种结论之一；所有现有回归不退化 | 生产源码改造授权（**本轮未批准**） |
| **M2** 51 秒内失败收尾端到端断言 | 补 5 类失败 × 3 角色退出顺序的组合用例（含 owner 死亡发生在轮询内部、ACK 丢失 + 组残留叠加、产品组合路径注入 `not-found`），测量「首个 stop → 三种结论之一」的墙钟耗时 | 每例断言 `≤51s`，且失败出口状态与 B2 矩阵一致；证据等级标注为本机 | 测试改动授权（**本轮未批准**） |
| **M3** 真实 GC 证据 | 在真实 systemd 上验证 `--collect` 快速 GC 后原 PID `/proc` 缺席（排除 PID 复用）、原 `ControlGroup` 在可识别 hierarchy 上的独立可读性、`InvocationID` 换代排除 | 产出 C1–C6 真实产品组合证据；失败即保留 `unverified` | **点名真实 unit 命令、隔离范围、窗口上限、失败冻结、回退单的单独授权**；公网与业务 unit 不触碰，完整 C3-B 不执行 |

**终止条件**：完成 M1+M2 且 M3 取得授权并验证后，方可重新裁定是否进入 DEV-COLLECT；若 M1 证明任一失败分支无法在 51 秒内安全冻结，结论**自动转 C**，维持 `M-P2-NATIVE-01` 阻塞并停止重复投入。在此之前：`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前、`deploymentReady=false` 不变；不得通过降低 C 层真实证据要求、拆分窗口冒充同窗完成、自动重试或延长生产期限得出「可行」。

### B3.1 用户对两个附加确认的裁定（存档，未来 DEV-COLLECT 适用）

1. **关于 `--audit`**：本轮**不接受**以新增生产修改导致 11/12 `ready=false` 为实施前提，因为本轮不授权生产源码改动。未来若批准 DEV-COLLECT，可如实报告测试开发阶段 `no-production-source-changes` 失败，但**必须区分「既有未提交源码修改」与「本批新增修改」**；不得为取得 12/12 而删除检查项、改变规则或擅自提交 Git。
2. **关于固定名称约束**：同意纠偏后的解释——当前 unit 名由 `randomUUID()` 派生，具有固定格式，但**不属于所有运行共用的固定实例名称**；原禁止项针对「未经授权的固定格式 unit + 无自动回收」组合。研究与设计 `--collect` 兼容性**不违反**该约束；本轮**尚未授权**修改 submitter 或实际启动 unit。

以上两条为方向性与授权口径，不改变 8 条硬约束，也不构成对 DEV-COLLECT 的批准。

### B4 仍需的真实证据与独立授权（不推断为通过）

| # | 仍需证据 | 当前状态 | 独立授权 |
|---|---|---|---|
| E1 | 真实 systemd `--collect` 快速 GC 后原 PID `/proc` 缺席的可核验性与 PID 复用排除 | 仅本机注入 | 点名真实 unit 命令 + 隔离范围 |
| E2 | GC 后原 `ControlGroup` 路径在可识别 hierarchy 上的独立可读性；目录被移除时能否等价「组空」 | 仅本机注入（`:156-159` ENOENT 二次 readdir） | 同上 |
| E3 | 三角色真实 `InvocationID` / `MainPID` / `ControlGroup` 快照、换代与未知调用者排除 | 仅 lab `M-P2-REAL-04` | 同上 + 三角色真实窗口 |
| E4 | 51 秒内失败收尾的**真实墙钟**测量（含 5 类失败与组合场景） | 无（测试用虚拟时钟越界） | 真实环境测量窗口 |
| E5 | C1–C6 完整产品组合真实证据（C 层最终等级） | 全部缺失，不得由本机/lab 替代 | 真实产品组合验收单独授权 |

以上任一项都必须附「失败冻结与回退单」；公网窗口、业务 unit、完整 C3-B、ROLLOUT、P3 均不在授权范围内。本批未执行任何真实环境验证，不推断为通过。

### B5 本批边界与验证

**实际修改**：仅 `PROJECT_PLAN.md`（顶部当前状态、本专章）。**只读核对**：`src/worker-systemd.cjs`、`src/worker-terminal.cjs`、`src/worker-product.cjs`、`src/worker-product-controller.cjs`、`src/worker-native-product.cjs`、`src/worker-native-startup.cjs`、`src/worker-native-control.cjs`、`src/worker-submission.cjs`、`src/worker-instances.cjs`、`src/worker-native-product-scope.cjs`、`src/worker-systemd-policy.cjs`、`src/worker-activation.cjs`、`scripts/c3b-window-plan.cjs`、`scripts/real-unit-matrix-check.cjs`、`scripts/real-unit-triple-check.cjs`、`docs/WORKER_PRODUCT_CONTRACT.md`、`docs/DUAL_AGENT_REVIEW_2026-10-15.md`、`test/worker-systemd.test.cjs`、`test/worker-terminal*.test.cjs`、`test/worker-native-product.test.cjs`、`test/c3b-window-plan.test.cjs`、`test/real-unit-triple-check.test.cjs`。

**未执行**：未改 `src`/`test`/`scripts`/配置；未改时间常量、`allowStop`、普通 Jobs 默认、后端选择、`deploymentReady`；未安装/启停/删除真实 unit；未操作公网窗口与业务 unit；未执行完整 C3-B、ROLLOUT 实施、P3；未做 Git `add`/`commit`/`push`；按用户说明未核对 git 状态。

**验证**（均为本批实测）：`PROJECT_PLAN.md` 只读格式扫描 —— 代码块 fence 闭合、表格块列数一致（0 异常）、行尾空白 0；B1–B5 定向断言 **PASS**（章节、C1–C6 六行、B 结论、不进入 DEV-COLLECT、M1–M3、终止条件、两条用户裁定）；IDE 诊断 0 条。未运行全仓测试，未新增任何审计工具或评审批次；按用户说明未核对 git 状态。

## M-P2-DECISION-SYNC-01：后续开发决策调整与研发方向选项（2026-11-12）

> 本批承接 `M-P2-REVIEW-REPAIR-01` 与用户提供的独立复核报告，先**独立复核源码事实**，再**重新调整后续开发决策**，最后把需用户裁定的研发方向整理成选项。**本批只改 `PROJECT_PLAN.md`**，未改生产源码、测试、脚本或配置；未执行完整 C3-B、真实 unit 启停、公网操作或 Git 写操作。**不代为选择研发方向**，不请求放宽任何硬约束。

### S1 独立复核结论（本批源码证据）

| 纠偏项 | 本批独立核对的源码证据 | 判定 |
|---|---|---|
| C4 错绑 `allowStop` | `src/worker-systemd.cjs:311-336` `stopTerminal()` 走 `verifyNativeTerminalAction`，注释 `Separate authority path: ordinary stop() still requires kind=execution`；`:340` 的普通 `stop()` 才检查 `!allowStop`。`src/worker-terminal.cjs:429-465` / `:486-510` 有提交后原代次/进程/控制组轮询与外部观察 | **纠偏成立**；E2「原生路径不可达」撤回。独立 capability ≠ 用户真实操作授权 |
| 上限被写成最低耗时 | `src/worker-terminal.cjs:394` `executionUntil = min(now+cleanupMs, T+cleanupMs)`；`:438` `endWall = min(begin+15000, executionUntil)`；`:449` 确认退出即 `break`；`src/worker-native-startup.cjs:48` `untilWall = min(origin+45000, deadline)`，`:129-131` 登记 ≤15s 且不得超出 composition 预算 | **纠偏成立**；E4「60/70 必耗」「45+15 串行」「物理不可能」表述过强 |
| 遗漏已有交接编排 | `src/worker-product-controller.cjs:118` `closeChild('handoff')` → `:47` 子进程 IPC → `src/worker-product-mcp.cjs:20` `maintenanceHandoff()` → `src/worker-mcp.cjs:234` `handoffForMaintenance()` → `PrototypeBackend.handoff()`；`:120` `spawnChild()`；owner `verifiedOpen()` | **纠偏成立**；E5「两者仍独立 / 无共同编排者」对实验组合不成立 |
| `quiesce` 接线推断 | 全 `src/` 仅 3 处 `prepareHandoff`（`worker-lifecycle.cjs:96`、`worker-instance-events.cjs:104,108`），无外部传入 `quiesce` 的调用点 | **E5 该具体推断撤回**，不能借它证明或否定 controller 调用链 |
| 固定名的描述 | `src/worker-instances.cjs:32` `nameFor` 由 `id.replaceAll('-', '')` 派生；`:142` `generationId = crypto.randomUUID()`；`src/worker-native-control.cjs:76` submit args 确未带 `--collect` | 「固定格式 + 随机代次」而非共用固定名；**未带 `--collect` 成立** |
| E6 抽样方法 | `src/setup.cjs:162-211` 完整范围含工作区管理 CLI、unreachable 只读报告及 `set-write` 等写入分支；`PROJECT_PLAN.md:1078` 内容已再次变化；`scripts/rollout-design-review.cjs:74` `objectiveSource` 已改为稳定章节引用 | 「存疑」依据不足，改为「范围含读写两侧，不能整体称只读入口」；漂移结论已闭环 |
| 评估脚本现状 | `scripts/c3b-window-plan.cjs --assess` 输出 `feasibility=unverified`、`budget-overrun/unverified-worst-case-bound`、`unit-collection/implementation-gap`、`verifiedMechanisms=terminal-authority,handoff-orchestration` | 修复已落地，仍 `blocked-by-hard-constraints`、未授权 |

### S2 后续开发决策调整

**不变项**（不重裁、不重新解释）：长期方向 **C：产品语义重构**；N4 **A+C、拒绝 B** 的方向性决策与 `N4-D` 当前临时冻结执行状态；8 条硬约束逐字不变；`deploymentReady=false`；普通 Jobs 默认；`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不实施、P3 不提前；历史原文与选项定义保留。

**阻塞性质的重定义**：由「验收要求与执行约束互相锁死 / 物理不可能 / 规范问题」改为四类**尚未闭环**事项，既不是单纯规范问题，也不是一个待修代码缺陷：

| # | 未闭环事项 | 当前状态 |
|---|---|---|
| 1 | C1–C6 真实产品组合证据 | 仍缺失；本机/lab 证据不得升格 |
| 2 | 两个原生 submitter 未使用 `--collect` | 明确工程缺口（`implementation-gap`），尚未修 |
| 3 | 51 秒内完整流程**及失败收尾**的保证 | 未证明；常量是上限而非最低耗时，成功路径可提前结束，失败路径未给出边界证明 |
| 4 | 正式普通入口未接 Worker | 仍成立；实验组合已有编排不等于正式入口已交付 |

**由此产生的决策边界**：不得再用「`allowStop` 使 C4 不可达」「45+15 必耗」「无统一编排」等已证伪论据阻断工程研究；同时不得反向推导「真实验收已可执行 / 已完成」。`--assess` 的 `feasibility=unverified` 是**未证明**，不是已证伪。真实验收方案、失败边界与操作授权仍须产品/架构层面具体裁定。

### S3 需用户裁定的研发方向（本批不代为选择）

| 选项 | 下一批具体工作 | 需要的新授权 | 对 `p2-consistency-audit --audit` 的影响 | 不能解决什么 |
|---|---|---|---|---|
| **DEV-COLLECT**（另一会话建议） | 修改两个原生 submitter，研究并实现 `--collect` 兼容；补身份、退出、残留组、失败边界回归；**仅本机**，不操作真实 unit | **生产源码改造授权**（2 个 submitter）+ 测试新增/修改；并需明确**接受审计变红** | 未提交的 `src/` 改动使 `no-production-source-changes` 按原规则 fail → **11/12 `ready=false`**；在不提交 Git、不改检查规则的条件下无法同时保持 12/12 | 仍可能卡在 51 秒失败收尾；不直接完成 `M-P2-NATIVE-01`；不产生 C 层真实产品组合证据 |
| **DEV-BOUND** | 先研究 owner 死亡、ACK 丢失、组残留下 51 秒失败边界；**暂不改生产源码** | 仅设计/文档落盘授权（本机只读分析与本机测试不需源码授权） | 不改 `src/`，保持 12/12 `ready=true` | 暂不消除 `--collect` 缺口；不保证存在可行路径 |
| **DEV-HOLD** | 暂停新增 Worker 研发，保留普通 Jobs 与已有实验实现 | 无需新授权（维持状态）；新增文档需授权 | 无变化，保持 12/12 | 产品化继续延期，验收缺口保持 |

**DEV-COLLECT 详细说明**：目标是消除 S2 表中第 2 项这个明确的工程缺口。需先确认硬约束第 5 条的适用口径——原文「不允许固定名 transient unit 且不使用 `--collect`」针对的是 C3-B 候选方案里「固定名 + 无回收」的组合；实际 unit 名由 `randomUUID()` 派生（`src/worker-instances.cjs:32,142`），是固定格式而非共用固定名，因此补 `--collect` 按 R1 纠偏后口径**不违反**该条，且评估脚本 v2 已把 `unit-collection` 标为 `implementation-gap`。**若你对第 5 条有不同解释，请先裁定再启动。** 另 driver 已有处理 unit not-found 的原身份/进程/组核验分支（`src/worker-systemd.cjs:170`），但这不等于已证明 `--collect` 可直接加入。验收与失败冻结：普通 `stop()` 默认仍禁用、伪 capability 不提交停止、原代次/进程/组证据必须独立可读、unit 消失不能单独证明退出；若必须放松 permit / 代次 / 截止条件，或需要改动任一时间常量、`allowStop`、窗口、`deploymentReady`，立即冻结并仅撤销新增补丁。**代码授权不包含真实 unit 授权**；真实验收仍须另行点名授权。

**DEV-BOUND 详细说明**：不改源码，先输出每项 C1–C6 的「真实对象 / 观察者 / 生命周期事件 / 截止 / 失败出口」设计；若 51 秒内失败收尾无法证明，直接标阻塞并停止投入。收益是更早判断 DEV-COLLECT 是否值得做，代价是不消除已知工程缺口、也不保证找到可行路径。

**DEV-HOLD 详细说明**：维持现状，继续允许架构分析、证据梳理与文档完善，但不推进任何 Worker 源码改造；适合在真实验收方案未获裁定前控制投入。

**三个选项的共同冻结条件**：若最终仍不能给出 51 秒内的失败收尾证明，保持冻结，**不以改名、拆窗、lab 等价或降低真实验收要求的方式通过验收**；8 条硬约束全部保持；真实 unit、公网窗口、完整 C3-B、ROLLOUT 实施、P3、Git 写操作仍须各自单独授权。

### S4 本批验证与边界

| 检查 | 本批实测结果 |
|---|---|
| `node scripts/c3b-window-plan.cjs --assess` | `status=blocked-by-hard-constraints`、`feasibility=unverified`、`executionAuthorized=false`、`deploymentReady=false`；六条冲突按 `hard-constraint` / `authorization-condition` / `implementation-gap` / `unverified-worst-case-bound` 分类；`verifiedMechanisms=terminal-authority,handoff-orchestration` |
| `node scripts/p2-consistency-audit.cjs --audit` | **12/12 `ready=true`**、`fileWrites=0`、`gitMutations=0`、`executionAuthorized=false`、`deploymentReady=false`；判定规则未改 |
| `node scripts/rollout-design-review.cjs --plan` | `deploymentReady=false`、`implementationAuthorized=false`；`blocking=M-P2-NATIVE-01,M-P2-ROLLOUT-01` |
| `git diff --check` | exit0 |
| 三文件串行定向回归 `test/c3b-window-plan.test.cjs test/worker-systemd.test.cjs test/worker-native-product.test.cjs` | **64/64、fail=0、exit0、133.45s**（本批独立实测）。另一会话报告的 56/56、54/54、12/12 为不同命令组合，**分别记录、不相加、不拼接为全量结果** |
| IDE 诊断 / Markdown 扫描 | `PROJECT_PLAN.md` 诊断 0 条；fence 闭合、表格块列数一致（0 异常）；新增章节、纠偏注记、三选项与冻结口径定向断言全部通过 |

**边界**：本批仅改 `PROJECT_PLAN.md`（顶部状态、E 章节集中纠偏注记、W12 同步、本专章；另核对 N8.2「补记前检索快照」说明已由 `M-P2-REVIEW-REPAIR-01` 写入，本批未改动）；未改生产源码、测试、脚本、配置、时间常量、`allowStop`、普通 Jobs 默认、`deploymentReady`；未执行完整 C3-B、真实 unit 启停、公网操作、Git 写操作；另一会话的未提交成果完整保留，未对任何文件整体 restore/reset。

### S5 遗留问题与下一步

- **已知未解**：C1–C6 真实产品组合证据缺失；两个 submitter 未使用 `--collect`；51 秒失败收尾保证未证明；正式入口未接 Worker。
- **需用户裁定**：S3 三选一；选 DEV-COLLECT 还需同时确认「接受审计 11/12 `ready=false`」与硬约束第 5 条的适用口径。无需重新选择长期方向 C，不得由 A+C 推断授权 `N4-A` / `N4-C`。
- **状态依赖**：`ROLLOUT --check` 上次为 10/11（`production-units-inactive`，tailscaled active / bridge inactive），不据此推断公网开放或外网关闭已独立验证；审计 CLI 用例依赖真实工作区状态；历史 funnel / DIAG1 / 批量删除问题本批未复测，不宣称已解决。
- **下一步**：等待用户对 S3 作出裁定后，再按所选方向组织下一批次；裁定前仅允许架构分析、证据梳理与文档完善。

## M-P2-NATIVE-01 验收范围重评（2026-11-11）

> **当前纠偏（2026-11-12）**：本章 N2/N3/N5 的范围、证据等级与完成标准继续有效；N1/N4/N8/E 及历史批次中“allowStop 使 C4 不可达”“无统一编排”“45+15 必耗/普遍物理不可能”“固定名排斥 UUID”等事实判断已由 `M-P2-REVIEW-REPAIR-01` R1/R3 纠正。不得继续据旧错误论据阻断工程研究，也不得反向推导真实验收已可执行。

> **本章是当前有效的 `M-P2-NATIVE-01` 验收范围定义。** 依据 `M-P2-WORKER-DECISION-01` W9 与 `docs/WORKER_PRODUCT_CONTRACT.md` 第 8 节 C 层。本批为**纯文档/设计重评**：只读核对历史证据，未改生产代码、未新增测试或脚本、未启停真实 unit、未触碰公网窗口、未执行完整 C3-B、未修改 51 秒窗口/时间常量/`allowStop`、未提交 Git。
> **`M-P2-NATIVE-01` 仍不得标记完成，`deploymentReady=false` 不变。** 本章交付的是「验收范围、证据等级与进入条件」，**不是验收通过结论**；原六项验收记录、C3-B 真实验收结果与授权记录按原文保留。

### N1 重评依据

| 类别 | 依据 |
|---|---|
| 上位决策 | W9（重评四项要求）、W6（长期不变约束）、W7（分阶段隔离证据链 ≠ 完整真实 Native 产品组合验收） |
| 产品契约 | `WPC-EV-01..05`、`WPC-ST-01..09`、`WPC-INV-01..12`、`WPC-HO-P1..P10` / `F1..F9`、`WPC-ACC-C1..C6`、契约 8.1 判定规则 |
| 原六项验收矩阵 | `docs/DUAL_AGENT_REVIEW_2026-10-15.md:1377-1388` |
| 51 秒硬冲突 | `scripts/c3b-window-plan.cjs:80-110`：`status='blocked-by-hard-constraints'`、`executionAuthorized=false`、六条冲突（固定名 unit/无 `--collect`、`allowStop`、一次性 O_EXCL、私有 loopback MCP 子进程、`cleanupMs=60s` / `observationMs=70s` / guard `60s` / startup `45s+15s` 超窗、单独授权范围） |
| 三项否决 | `scripts/rollout-design-review.cjs:32-54`：不执行完整 C3-B、不放宽 51 秒、不改生产时间常量、不开 `allowStop=true`；`implementationAuthorized=false` |
| 历史实现 | `### M-P2-NATIVE-01` 章节：本机接线、原生通知传输、固定角色、原生清理时间布局均已回归；**真实受管与产品入口验收未执行** |
| 历史 lab 证据 | `M-P2-REAL-01`（单角色真实通知 7/7）、`M-P2-REAL-02`（双 unit 9/9）、`M-P2-REAL-03`（五场景停止矩阵 5/5）、`M-P2-REAL-04`（三 unit 真实身份 9/9）、`M-P2-C3B-PLAN-01`（`--check` 10/10、`--verify` 复核） |

### N2 原六项逐项重评

| 原六项 | 判定 | 新验收对象（按新产品承诺收窄） | 现有证据与等级 |
|---|---|---|---|
| ① 原三角色身份与归属 | **保留为必须，收窄对象** | 身份/代次/调用者/组不匹配一律不提交不接管（`WPC-INV-03/04`）；不再要求「一次 51 秒窗口内证明完整持续生命周期」 | `M-P2-REAL-04` 三 `MainPID`/`InvocationID`/cgroup 9/9 为 **lab**；产品组合未验收 |
| ② READY 与准入 | **保留为必须，重定义「准入」** | 登记成功或 notify 回调 ≠ READY 已被 manager 接受；须原 guard 发送 + 独立观察。准入不是「进程持续可用」的许可 | `M-P2-REAL-01` 单角色 READY、**lab**；`src/worker-native-startup.cjs:145-147` 只到 `startupRegisteredVerified`，明确不 READY/admit；产品组合未验收 |
| ③ 终止链 | **保留为必须并提高权重** | 原 controller→worker→guard 退出、cgroup 组空、外部核验；ACK/receipt/组观察任一缺失即未核实（`WPC-INV-11`、`WPC-ST-08/09`） | `M-P2-REAL-03` 五场景 5/5 为 **lab**；`src/worker-systemd.cjs:333-334` 的 `submitted=true, stopped=false` 尚无原生产品组合观察 |
| ④ 原 owner 失效与共同截止 | **拆分** | **保留**：原 `T` 不变、guard 不依赖旧 owner 会话、owner 死亡不重建 `permit` 不接管（拒绝性证据）。**移出**：owner 失效后的恢复/续跑（`WPC-EV-04`、`WPC-NON-02`） | 本机组合有失败关闭证据；原生产品组合未验收 |
| ⑤ 真实维护交接 | **保留但限定为显式交接 `WPC-EV-02`** | `WPC-HO-P1..P10` 全成立才允许，且必须与 `WPC-EV-01/03/04/05` 严格区分；不再要求「任意重启后仍可交接」 | C1 编号化本机回归 `test/worker-handoff-contract.test.cjs` 5/5；lab 交接证据存在；原生产品组合未验收 |
| ⑥ 两类公网入口 | **移出本里程碑，归 `M-P2-ROLLOUT-01` D 层** | 由 `WPC-ACC-D3`（Cloudflare/Funnel 分别核验）与 `WPC-ACC-D4`（真实客户端联调）承接；不属于「原生受管进程」验收 | 未开始，实施未授权 |

**移出产品范围**（与「完整持续保活」绑定、属旧目标）：任意 MCP 服务重启自动接管、owner 死亡自动恢复、跨主机重启任务连续性、以进程永生为前提的长期稳定性证明，以及「一次 51 秒窗口内完整 C3-B 三角色同窗口」作为唯一验收路径。**这不等于降低安全验收标准**：N2 中判定为「保留」的真实 unit / READY / 终止 / 控制组 / 退出证明证据仍不可缺少。

### N3 新 C 层范围与证据规则

| 编号 | 新范围 | 允许证据 | 不得替代/不得推断 |
|---|---|---|---|
| `WPC-ACC-C1` | 身份与归属的拒绝性规则 | lab 真实 unit 身份证据 + 本机组合身份绑定 | lab 不得标为产品组合通过 |
| `WPC-ACC-C2` | READY 被独立观察且与准入区分 | lab 真实 READY + 本机 `startupRegisteredVerified` 证据 | notify 回调或登记快照不得当准入 |
| `WPC-ACC-C3` | 终止链与 cgroup 组空 | lab 停止矩阵 + 本机 E2 终止回归 | manager ACK 或 PID 不存在不得当组空证明 |
| `WPC-ACC-C4` | 原生退出证明 | 真实 `stopTerminal` 提交后的外部观察 | `submitted=true` 不得单独宣布成功 |
| `WPC-ACC-C5` | 共同截止与 owner 失效的**拒绝性**行为 | 本机失败关闭 + 原生撤权/到期证据 | 不得推断「失效后可恢复」 |
| `WPC-ACC-C6` | 显式维护交接的守恒与区分 | C1 本机矩阵 + 真实交接证据 | 不得与自动恢复、服务进程重启混用 |

**强制证据规则**：① 每条证据必须标注 `生产 / 本机 / lab / 产品组合` 之一；② 五类生命周期事件在证据中分别标注，避免把 lab 交接误当自动恢复；③ 异常状态必须保留 `unverified` / `unknown` 证据，不补成功回执；④ 遵循契约 8.1：C 层不得由 A/B 层替代，D 层不得由 A/B/C 层替代；⑤ lab 证据链按 W7 只作研发取证，不得升级为等价验收。

### N4 结构性阻塞与选项定义（历史快照；方向性裁定见 N8）

三项否决（不改 51 秒/时间常量/`allowStop`）、`WPC-ACC-C1..C4` 真实证据不可缺少、以及 51 秒窗口与 `cleanupMs=60s` / `observationMs=70s` / guard `60s` / startup `45s+15s` 的物理冲突，三者同时成立时，**完整产品组合验收在现有常量下无法装入 51 秒同窗口**。W7 拒绝把 lab 证据链升级为等价，W6 拒绝放宽窗口或常量。因此 `M-P2-NATIVE-01` 的完成仍需一次**新的、单独授权的、符合 N2/N3 新范围的产品组合真实验收**。下表为 2026-11-11 重评批次当时列出的选项定义，**「内容」列按原文保留**；方向性裁定、历史决策原文与差异清单见 N8：

| 选项 | 内容 | 与既定约束的关系 |
|---|---|---|
| `N4-A` | 把「启动/登记/准入/执行」与「终止/清理/观察」拆成两个独立授权、独立取证的阶段，后者不受 51 秒同窗口约束 | 是否构成对 51 秒窗口语义的调整，2026-11-11 重评批次未推定（历史快照）；方向性裁定见 N8 |
| `N4-B` | 单独授权修改生产时间常量或放宽窗口 | 与 W6 长期约束冲突，用户已明确否决 |
| `N4-C` | 接受分阶段隔离证据链作为等价验收 | 与 W7 冲突，用户已明确否决 |
| `N4-D` | 维持现状：`M-P2-NATIVE-01` 保持未完成，ROLLOUT 实施与 P3 继续阻塞 | **当前临时冻结执行状态**，不覆盖 N8 的方向性裁定 |

> **当前口径（2026-11-12）**：N4 方向性裁定**已记录**（沿用既有结论 A+C、拒绝 B），本表不再作为「等待用户选择」的选项清单使用；`N4-D` 只是当前执行状态。两侧选项定义均未改写，差异见 N8。

在 N8 的方向性裁定下，当前执行状态为 `N4-D` 临时冻结：**不得据本重评把任何 lab 证据标为 C 层通过，不得宣布里程碑完成，不得据此切换正式后端或进入 ROLLOUT/P3。**

### N5 完成标准与进入条件

`M-P2-NATIVE-01` 标记完成必须**同时**满足：

1. N2 中判定为「保留」的能力，在符合 N2/N3 新范围的**真实产品组合验收**中取得 `WPC-ACC-C1..C6` 证据；
2. 证据按 N3 规则标注等级，lab 证据未升级、异常状态证据完整；
3. N4 方向性裁定**已记录**（见 N8，不再列为待用户选择）；但任何真实 unit 操作仍须点名命令、隔离范围、窗口上限（或经裁定的独立阶段）、失败冻结与回退单的**单独授权**；
4. 独立复核通过，且 `deploymentReady` 的变更另行评审。

**上述完成标准仍未满足**：仅交付范围定义与裁定同步，C 层真实产品组合证据、单独授权与独立复核均未取得；`M-P2-NATIVE-01` 状态、W9 依赖图、ROLLOUT 的 `blocking` 与 P3 顺序均不变。

### N6 与 ROLLOUT / P3 的依赖

- `M-P2-ROLLOUT-01` 进入条件不变：新契约明确（已完成）+ 必要真实原生能力验收完成（未完成）+ 单独授权（未取得）。
- `scripts/rollout-design-review.cjs` 的 `GATES` 元数据已于 2026-11-12 按单独授权同步：里程碑状态、阻塞原因、稳定章节来源引用与 WPC A–D `evidenceTier` 对应关系已对齐；`M-P2-NATIVE-01` 仍 `blocking: true`、S0 仍 `blockedBy=M-P2-NATIVE-01 未完成`；`runRolloutReadinessCheck()` 与其余函数未改。
- P3 仍排在 P2 之后，不因范围重评提前。

### N7 本批交付与边界

**实际修改**：`PROJECT_PLAN.md`（新增重评专章 N1–N7、顶部当前状态与两处历史快照口径注记、W9 里程碑表/主线、W12 未完成清单同步）；`docs/WORKER_PRODUCT_CONTRACT.md` 的 C 层仅加一行交叉引用注记，验收项内容与状态不变。

**只读核对**：`docs/DUAL_AGENT_REVIEW_2026-10-15.md`、`scripts/c3b-window-plan.cjs`、`scripts/rollout-design-review.cjs`、`docs/WORKER_PRODUCT_CONTRACT.md`、`PROJECT_PLAN.md` 历史批次、`src/worker-native-startup.cjs`、`src/worker-systemd.cjs`、`src/worker-native-product.cjs`。

**未执行**：未改任何生产 `src`、测试、脚本、运行入口或配置；未改时间常量、51 秒窗口、`allowStop`；未安装/启停/删除真实 unit；未操作现有 12 小时 Funnel 公网窗口；未改 Cloudflare/Tailscale 配置；未执行完整 C3-B；未接入正式 Worker 后端；未 `git add`/`commit`/`push` 或切换分支；未运行生产测试或新增测试脚本。工作区中此前批次遗留的未提交修改完整保留。

**本批验证**（纯文档改动，未运行全仓 `npm test`）：

| 检查 | 结果 |
|---|---|
| `git diff --check` | exit0，无空白错误或冲突标记 |
| Markdown 只读扫描 | 两份文档代码块 fence 平衡、表格块列数一致（0 异常）、交叉引用目标章节存在、旧 W12 与历史快照口径已同步 |
| `node scripts/p2-consistency-audit.cjs --audit` | **11/12**、`ready=false`；唯一失败 `no-production-source-changes`（此前批次已授权的 4 个 `src/` 改动，非本批引入）；`check-list-complete` 150/150、`doc-links-resolve`、`batch-numbering-continuous` 1..14 均通过；`executionAuthorized=false`、`deploymentReady=false` |
| `node --test --test-concurrency=1 test/worker-handoff-contract.test.cjs test/p2-consistency-audit.test.cjs` | **16/17**；`worker-handoff-contract` 5/5（C1 矩阵 + C2 分层语义）全通过；唯一失败 `the CLI is read-only and refuses every option except --audit`，该用例调用真实 `--audit` 而当前 `ready=false`，属上一批已登记的已知环境状态，未绕过、未改脚本或测试 |
| IDE 诊断（两份文档） | 0 条 |

**遗留问题与技术限制**：① 审计闸门 `no-production-source-changes` 与授权边界的冲突沿用上一批结论，不绕过、不改脚本/测试；② C 层 `WPC-ACC-C1..C6` 的真实产品组合证据仍未取得，lab 证据不得升级；③ `scripts/rollout-design-review.cjs` 的 `GATES` 仍是旧四门槛、固定行号引用随文档编辑偏移，须单独授权同步；④ 两类交接仍无统一编排入口（契约 11.1）；⑤ `N4-A..D` 未裁定，51 秒窗口与清理/观察预算的物理冲突仍是结构性阻塞。

**下一批目标**：等待用户就 `N4-A..D` 作出裁定（默认 `N4-D`，即维持 `M-P2-NATIVE-01` 未完成、ROLLOUT 实施与 P3 继续阻塞）。在裁定与逐项单独授权取得之前，不启动真实产品组合验收、不改脚本门槛口径、不切换正式后端、不触碰真实 unit 与现有公网窗口。

> **当前口径（2026-11-12）**：上方「遗留问题」与「下一批目标」为 2026-11-11 时点快照，原文保留。N4 方向性裁定**已记录**（沿用 A+C、拒绝 B，见 N8），不再作为等待用户选择的事项；`scripts/rollout-design-review.cjs` 的 `GATES` 元数据已按单独授权同步；`N4-D` 保持当前临时冻结执行状态。当前下一步为架构分析、证据梳理与文档完善；真实产品组合验收、ROLLOUT 实施与 P3 仍须各自单独授权，不得通过降低真实验收要求完成里程碑。

### N8 N4 方向性裁定与本地记录差异（2026-11-12）

#### N8.1 本轮裁定与硬约束

用户本轮明确「N4 决策沿用既有结论：**A+C、拒绝 B**」，要求核对本地决策记录、把此前的明确选择及理由同步到计划与相关决策文档，不再把已裁定事项标记为等待用户选择；`N4-D` 可继续作为**当前临时冻结执行状态**，但不得覆盖此前 A+C 的方向性决策。8 条硬约束逐字保留：

| # | 硬约束 |
|---|---|
| 1 | 51 秒绝对窗口不变。 |
| 2 | `cleanupMs=60000`、`observationMs=70000`、`guardStartupSlackMs=5000` 不变。 |
| 3 | 不修改生产时间常量。 |
| 4 | 不开启 `allowStop`。 |
| 5 | 不允许固定名 transient unit 且不使用 `--collect`。 |
| 6 | 不执行完整 C3-B。 |
| 7 | 不将分阶段 lab 证据作为完整 `M-P2-NATIVE-01` 验收的替代。 |
| 8 | 不改变 `deploymentReady=false`。 |

代码侧复核：`src/worker-native-product-scope.cjs:14,26,46` 的 `DEFAULT_NATIVE_POLICY` 与 zod 字面量确为 `cleanupMs: 60000, guardStartupSlackMs: 5000, observationMs: 70000`；本批未改任何常量。

#### N8.2 本地决策记录核对（只读）

**补记前检索快照：全仓无字面「A+C / 采用 A+C」决策记录**（当时 0 命中；本节与 N8.1/W1 补记后已有字面记录，不代表当前检索结果）。本地唯一明确的 A/B/C 方向裁决保存在 `M-P2-WORKER-DECISION-01`，原文与理由如下：

| 来源 | 原文 |
|---|---|
| W1（`:193`） | **正式选择 C：产品语义重构**（已定，不再提供 A/B/C 选项） |
| W1（`:195`） | 新目标：「**显式维护交接 + 已确认结果归档 + 严格失败关闭**」的受管任务执行架构 |
| W1（`:196`） | 方向 B **正式拒绝**；其约束清单升格为长期不变约束（W6） |
| W1（`:197`）；W7（`:272-278`） | 方向 A **不接受为等价验收**；仅允许作为研发取证方法。**分阶段隔离证据不等于完整真实 Native 产品组合验收** |
| W6（`:259-270`） | 不放宽 51 秒绝对窗口、不修改生产时间常量、不开 `allowStop=true`、不执行完整 C3-B、不绕过原 owner/`permit`/E2 与终止授权、不改普通 `Jobs` 默认、不自动回退重放、真实 unit/公网/linger 仍须单独授权 |
| W8（`:284`） | **C 是产品语义调整，不代表上述机制已经全部通过真实生产环境验收。** |

**选择理由**（W2，`:203-211`，五条结构性结论）：① 实验侧与生产侧是两条不同链路，产品化缺的是接口与契约而非「补一个开关」；② 一次性启动与 `O_EXCL` 状态写入限制恢复语义，失败不能重试、不能幂等恢复；③ 真实终止、外部观察与授权存在预算冲突，完整 `createNativeProduct` 三角色窗口无法装入 51 秒 UUID-transient 边界；④ 完整生命周期的真实 unit 验收与维护成本过高；⑤ 「跨 MCP 重启保活」与「已确认结果恢复」不是同一产品需求。另第十批三项否决理由为「风险与开发收益之间更合理」（`:17`）。

**第三组同名字母**：`docs/C3B_DECISION_REVIEW_PROMPT.md:3` 的 A/B 是 C3-B 三选项评审候选（A = 三个都否、转 `M-P2-ROLLOUT-01` 设计评审；B = 按 120 秒单次窗口执行），与上述长期架构方向、`N4-A..D` 均不属同一编号体系。

#### N8.3 差异清单（仅事实对照，不重新解释任何一侧选项）

| 项 | 当前 `N4-A..D` 定义（N4 表） | 历史 A/B/C 方向定义（W1/W6/W7/W8） | 对应情况 |
|---|---|---|---|
| `N4-A` | 把「启动/登记/准入/执行」与「终止/清理/观察」拆成两个独立授权、独立取证的阶段，后者不受 51 秒同窗口约束 | 历史 A = 分阶段隔离证据链（仅研发取证方法）；历史 B = 放宽约束清单；历史 C = 产品语义重构。三者均无「拆成两个独立授权、独立取证阶段」的表述 | **不对应**：`N4-A` 为新增定义 |
| `N4-B` | 单独授权修改生产时间常量或放宽窗口；标注「用户已明确否决」 | 历史 B（W6）是 8 条长期不变约束的完整清单，裁决「正式拒绝 B」 | **部分对应、范围不同**：`N4-B` 只覆盖 W6 中 2 条 |
| `N4-C` | 接受分阶段隔离证据链作为等价验收；标注「用户已明确否决」 | 历史 A（W7）：允许作为研发取证方法、**不接受为等价验收** | **概念相同、定义与裁决表述不同**：`N4-C` 未带「允许研发取证」限定 |
| `N4-D` | 维持现状：`M-P2-NATIVE-01` 保持未完成，ROLLOUT 与 P3 继续阻塞 | 历史 A/B/C 中无「维持现状」选项；历史 C 是已选定并落地的长期方向（W1「已定，不再提供 A/B/C 选项」） | **不对应**：`N4-D` 为新增默认状态 |
| 历史 C | N4 表中不存在「产品语义重构 / 显式维护交接 + 已确认结果归档 + 严格失败关闭」选项 | W1 正式选择 C 并已落地 | **缺失**：历史 C 未出现在 `N4-A..D` 任一选项中 |
| 编号体系 | 四个选项围绕 51 秒窗口、时间常量、证据等价性、维持现状，曾标「待用户裁定」 | 三个**长期架构方向**，围绕产品目标与承诺边界，标「已定」 | **定义域不同**：同用 A/B/C(/D) 字母 |
| 决策状态 | 2026-11-11 时点文档多处写「待用户裁定 / 未裁定 / 默认 `N4-D`」 | W1「已定，不再提供 A/B/C 选项」；W1 声明本章是当前唯一有效的长期架构决策（ADR） | **曾相反**：本批已统一为「方向性裁定已记录」 |

> **处理原则**：本批**不改写、不调和、不重新解释**上表任何一侧的选项定义；`N4-A..D` 的「内容」列按 N4 表原文保留，历史 A/B/C 的定义与理由按 W1/W6/W7/W8 原文引用。用户本轮「A+C、拒绝 B」按裁定原文记录，不推断其与 `N4-A` / `N4-C` 的对应关系。

#### N8.4 当前执行口径

- N4 **方向性决策已裁定**，文档中所有「等待用户选择 / 待用户裁定」表述已按本批同步为已裁定口径；顶部、W1、W9、W12、N4/N5/N6/N7 与 `docs/C3B_DECISION_REVIEW_PROMPT.md` 均已对齐。
- `N4-D` **仅作当前临时冻结执行状态**：`M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不进入实施、P3 不提前启动；它不覆盖 A+C 的方向性决策。
- 51 秒窗口与 `cleanupMs=60000` / `observationMs=70000` 的物理冲突仍是结构性阻塞，8 条硬约束不变；C 层 `WPC-ACC-C1..C6` 内容与状态不变，lab 证据不得升格。
- 允许继续架构分析、证据梳理与文档完善；**不得通过降低真实验收要求完成里程碑**。

## P2 一致性审计历史变更基线（2026-11-12）

> 本基线只登记**此前已授权并已完成**的 `src/` 变更，用于解释 `no-production-source-changes` 检查项的历史来由；**不改变检查项、不改变判定逻辑、不把任何结果写成通过**。本批未改 `scripts/p2-consistency-audit.cjs` 与 `test/p2-consistency-audit.test.cjs`。

| 文件 | 改动摘要 | 授权批次依据 | 回归证据（当时） |
|---|---|---|---|
| `src/worker-mcp.cjs` | 新增冻结常量 `HANDOFF_SEMANTICS` / `HANDOFF_ERRORS` 并导出；`description()` 加可选 `handoffSemantics`；4 处错误码字面量改引用常量；`WORKER_` recovery 文案加分层说明 | `M-P2-WORKER-CONTRACT-01` C2「两类交接的分层语义对齐」，用户授权原话「先把 C1 做扎实，再完成 C2 的分层语义对齐，最后重新评估 C3/C4 是否真的有必要改造」（2026-11-11 批次记录 `:156-167`） | `worker-handoff-contract` 5/5；`worker-mcp` + `worker-product` 37/37 |
| `src/worker-product.cjs` | 新增并导出 `OWNER_HANDOFF_SEMANTICS`；`verifiedOpen()` 结果与 `session` 加 `handoffSemantics` | 同上 | 同上 |
| `src/worker-product-mcp.cjs` | 仅在 `detached` IPC 桥接点加说明注释：服务侧排空脱离回执 ≠ owner 侧子进程替换成功；未改消息结构 | 同上 | 产品契约/原生组合/恢复描述/私有 RPC 41/41 |
| `src/worker-product-controller.cjs` | 仅在 `reply.detached` 判定处加同类说明注释；未改判定逻辑 | 同上 | 同上 |

**依据链**：授权 → 批次记录（文件清单与改动摘要，`:160-167`）→ 当时回归（`:169-177`）→ 当时的闸门冲突登记（`:179` ①：`--audit` 11/12 `ready=false`、`test/p2-consistency-audit.test.cjs` 相关用例 14/15）。另工作区中的 `test/worker-control-registration.test.cjs` 改动来自 `M-P2-STABILITY-01`（A31 改用 v5/LIR1 并新增 `M-STABILITY` 用例），**不属于本基线的 4 个 `src/` 文件**，仅在此说明以免混淆。

**当前 Git 事实（用户补充说明）**：上述改动连同 `PROJECT_PLAN.md`、`docs/WORKER_PRODUCT_CONTRACT.md`、`test/worker-handoff-contract.test.cjs` 已由用户让**另一会话**提交为 `37bdf48`（2026-11-11 23:23:36 +08:00，`docs: worker product contract, handoff semantics and P2 acceptance re-scope`），目的是便于 ChatGPT 分析。本批开始时 `git status --porcelain` 为空，四个 `src/` 文件的 HEAD / index / worktree 哈希一致（`2ca774af…` 等），因此 `no-production-source-changes` 的**输入**由「4 个未提交 `src/` 改动」变为空，真实 `--audit` 自然由 11/12 `ready=false` 变为 12/12 `ready=true`。

**如实记录，不拼接**：上一批的 11/12 `ready=false` 与 16/17 是当时真实结果，原文保留；本批实测结果单独记于下方批次记录，不把两批数字合并、不把当前 12/12 说成是对上一批失败的「修复」。检查项仍在、判定逻辑仍是 `sourceChanges.length === 0`，本批**未删除检查项、未强行改 `ready`、未改脚本或测试**。后续若需调整闸门口径，仍须单独授权。

## 2026-11-12 批次记录：N4 裁定同步、审计基线与 GATES 元数据对齐

**已完成的任务**：① 核对本地 N4 决策记录，列出 `N4-A..D` 与历史 A/B/C 方向的定义差异，把此前明确选择及 W2 理由同步到计划与 `docs/C3B_DECISION_REVIEW_PROMPT.md`，并把所有「待用户裁定」口径改为已裁定；② 接受上一批 W12/N7/历史快照/WPC C 层交叉引用成果，原六项收窄结果与 `WPC-ACC-C1..C6` 内容状态不变；③ 建立 4 个 `src/` 历史变更基线；④ 按单独授权仅同步 `scripts/rollout-design-review.cjs` 的 `GATES` 元数据。

**实际修改的模块与文件**

| 文件 | 改动 | 性质 |
|---|---|---|
| `PROJECT_PLAN.md` | 新增顶部 2026-11-12 当前状态；上一批快照改「前一批」；N4 标题/引导句/状态格/约束句；N5 完成标准第 3 条、N6 的 GATES 口径；新增 N8、一致性审计历史变更基线、本批记录、W1/W9/W12 当前口径注记 | 项目计划 |
| `docs/C3B_DECISION_REVIEW_PROMPT.md` | 决策状态段补 2026-11-12 注记（N4 裁定、编号差异、8 条硬约束、指向 N8）；第 2 节提示词正文不变 | 决策文档 |
| `scripts/rollout-design-review.cjs` | **仅** `GATES` 常量：状态、阻塞原因、稳定章节 `source`、`evidenceTier`；4 个 id 与 `blocking` 保持 | 评审脚本元数据 |

**未修改**：`runRolloutReadinessCheck()`、`buildDecisionRecord()`、`REVIEW_SOURCES`、`DEPLOYMENT_SOURCES`、`phases`、`nextBatch`；`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`docs/WORKER_PRODUCT_CONTRACT.md` 的 `WPC-ACC-C1..C6` 与 C 层交叉引用；任何生产 `src/`、时间常量、`allowStop`、普通 Jobs 默认、后端选择、`deploymentReady`、公网入口、真实 unit；Git 未 `add`/`commit`/`push`。

**测试内容与结果**（均为本批实测，未运行全仓 `npm test`；与历史批次结果分开记录，不拼接）

| 命令 / 检查 | 结果 |
|---|---|
| `node --check scripts/rollout-design-review.cjs` | exit0 |
| `npm run check`（全仓语法检查） | exit0 |
| `node --test --test-concurrency=1 test/rollout-design-review.test.cjs` | **11/11**，exit0 |
| GATES 定向断言（`node -e`：4 个 id、阻塞位、`evidenceTier`、稳定章节 `source` 无行号、冻结性） | **PASS** |
| `HEAD` 版与工作区版 `runRolloutReadinessCheck()` / `buildDecisionRecord()` 逐字比对 | 完全一致，证明仅 `GATES` 元数据被改动 |
| `--plan` / `--decision` 只读输出 | `deploymentReady=false`、`implementationAuthorized=false`、`backendSwitched=false`、6 项 C3-B 决策全 `false`；4 门槛顺序与 `blocking` 不变 |
| `--check` 只读前置核验 | **10/11**、`ready=false`；唯一失败 `production-units-inactive`（外部既有 active 业务 unit，第十四批已查明，非本批引入，未启停） |
| `node scripts/p2-consistency-audit.cjs --audit` | **12/12**、`ready=true`、`sourceChanges=[]`、`brokenLinks=0`；上一批为 11/12 `ready=false`，变化源于另一会话把 4 个 `src/` 改动提交为 `37bdf48` 后 `git status` 输入为空，**非脚本或结果篡改** |
| `node --test --test-concurrency=1 test/worker-handoff-contract.test.cjs test/p2-consistency-audit.test.cjs` | **17/17**，`worker-handoff-contract` 5/5；上一批为 **16/17**，唯一失败用例因真实 `--audit` 现为 exit0 而通过。两批结果分别如实记录，不把当前 17/17 说成是对上一批失败的修复 |
| `git diff --check` | exit0，无空白错误或冲突标记 |
| Markdown 只读扫描（3 份文档） | 代码块 fence 平衡、表格块列数一致（0 异常）、N8 / 基线 / 本批记录 / C 层交叉引用均存在 |
| IDE 诊断（3 个改动文件） | 0 条 |

**遗留问题与技术限制**：① `--check` 的 10/11 由外部既有 active 业务 unit 造成，本批不干预、不据此推断公网可达性；② C 层 `WPC-ACC-C1..C6` 真实产品组合证据仍未取得，lab 证据不得升格；③ 两类交接仍无统一编排入口（契约 11.1）；④ `scripts/rollout-design-review.cjs` 中 `GATES` 之外的固定行号引用、`PROJECT_PLAN.md` 中的历史源码行号仍是快照，须按需核对；⑤ `N4-A..D` 与历史 A/B/C 方向及 C3-B 候选 A/B 的编号差异已列清单但未调和，后续引用须注明定义域；⑥ 一致性审计基线目前只在文档中登记，脚本未消费，`no-production-source-changes` 判定逻辑仍为 `sourceChanges.length === 0`；若需让脚本区分「已登记历史变更」与「新增未授权改动」，须单独授权；⑦ `M-P2-NATIVE-01` 未完成，`M-P2-ROLLOUT-01` 不进入实施，P3 不提前启动。

**下一批建议**：继续架构分析与证据梳理（C 层真实产品组合证据的取证方案、两类交接统一编排入口的契约 11.1 待核实项、`GATES` 之外固定行号引用的按需核对）；真实产品组合验收、ROLLOUT 实施、P3、公网窗口与真实 unit 操作仍须各自单独授权；不得通过降低真实验收要求完成里程碑。

## M-P2-EVIDENCE-MAP-01：C 层取证结构与证据缺口（2026-11-12）

> **当前口径纠偏（2026-11-12，`M-P2-REVIEW-REPAIR-01` R1/R3 + `M-P2-DECISION-SYNC-01` 独立复核）**：本章 E2 / E4 / E5 / E6 正文保留为 2026-11-12 早间时点快照，其中四处事实判断**已被证伪或表述过强**，以本节纠偏为准；N2/N3/N5 的范围、证据等级与完成标准继续有效。
>
> - **E2 · C4**：`src/worker-systemd.cjs:311-336` 的 `stopTerminal()` 走独立 execution/permit 授权路径（源码注释 `Separate authority path`），普通 `stop()` 在 `:340` 才检查 `allowStop`；`src/worker-terminal.cjs:429-465` / `:486-510` 已有提交后的原代次、进程、控制组轮询与外部观察。故「禁止 `allowStop` 使 C4 原生路径不可达」**不成立**。独立 capability 不等于用户真实操作授权；真实产品组合退出证明仍缺失。
> - **E4 · 时间预算**：`src/worker-terminal.cjs:394` 用 `cleanupMs` 计算截止上限，`:438` / `:449` 在确认退出后提前结束轮询；`src/worker-native-startup.cjs:48` 的 `untilWall = min(origin+45000, deadline)` 且 `:129-131` 的登记 ≤15s 受同一总截止约束。「60/70 秒为最低耗时」「45+15 串行」「任何成功路径物理上不可能」均表述过强。准确结论：**当前预算不能保证完整流程及失败收尾都在 51 秒内完成；符合全部硬约束的真实产品组合方案尚未证明可行**——仍是阻塞，但不是物理不可能。
> - **E5 · 交接编排**：实验产品组合已有跨进程编排（`src/worker-product-controller.cjs:118` `closeChild('handoff')` → `src/worker-product-mcp.cjs:20` `instance.maintenanceHandoff()` → `src/worker-mcp.cjs:234` `bridge.handoffForMaintenance()` → `PrototypeBackend.handoff()` → `:120` `spawnChild()` → owner `verifiedOpen()`，本机静态证据，`WPC-EV-02`）。「两者仍独立 / owner 侧无共同编排者」对实验组合不成立；仍成立的是**正式普通入口未接 Worker、真实产品组合运行验证未完成**。另撤回 E5 表中「`prepareHandoff(quiesce)` 的 callback 落到 MCP 子进程」这一未证实推断：全 `src/` 仅 3 处 `prepareHandoff`，无外部传入 `quiesce` 的调用点。
> - **E6 · 抽样方法**：仅读目标行首行不足以判定范围是否对应。`src/setup.cjs:162-211` 完整范围含工作区管理 CLI、unreachable 只读报告**及写入分支**，判定应由「存疑」改为「范围含读写两侧，不能整体称只读入口」；`PROJECT_PLAN.md:1078` 内容已随文档再次插入而变化，且 `scripts/rollout-design-review.cjs:74` 的 `objectiveSource` 已改为稳定章节引用，「已漂移」结论已闭环。
>
> 不得据旧错误论据阻断工程研究，也不得反向推导真实验收已可执行或已完成；`M-P2-NATIVE-01` 仍未完成，`deploymentReady=false` 不变。

> 本批承接上一批「下一批建议」，为**纯架构分析 / 证据梳理 / 文档完善**：C 层取证结构与缺口、契约 11.1 统一编排入口只读核实、固定行号引用核对。未改生产代码、测试、脚本或配置；未执行完整 C3-B、未启停真实 unit、未触碰公网窗口、未执行 Git 写操作。**不提出、不推荐、不隐含任何放宽路径**；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、ROLLOUT 实施未授权、P3 不提前的状态不变。

> **2026-11-12 独立复核纠偏**：E1–E7 是本批之前的证据映射快照。E2/E4 的 C4→allowStop 依赖错误，E5 漏掉 controller/child IPC 的实际编排，E6 仅抽首行不能判 setup 整段不对应；时间上限也不能当必耗时。当前结论、代码符号依据与后续计划见 `M-P2-REVIEW-REPAIR-01`；本章历史内容原样保留，不再作为上述错误事实的当前结论。

### E1 目标与依据

| 类别 | 依据 |
|---|---|
| 上位决策 | N8（A+C、拒绝 B；8 条硬约束逐字见 N8.1）、W1 / W6 / W7 / W8、W2 五条结构性理由 |
| 验收范围 | N2 原六项逐项收窄、N3 C 层范围与强制证据规则、`docs/WORKER_PRODUCT_CONTRACT.md` §8 C 层 `WPC-ACC-C1..C6`、§8.1 判定规则 |
| 生命周期事件 | 契约 2.2 `WPC-EV-01..05`、2.3 六类场景矩阵 |
| 结构性阻塞 | `scripts/c3b-window-plan.cjs:80-110`：`status='blocked-by-hard-constraints'`、六条冲突、`executionAuthorized=false` |
| 现有证据 | N1：`M-P2-REAL-01` 7/7、`M-P2-REAL-02` 9/9、`M-P2-REAL-03` 5/5、`M-P2-REAL-04` 9/9，均为 **lab**；C1 本机矩阵 5/5 为 **本机** |

### E2 C 层逐项取证结构

| 编号 | 必需证据 | 允许证据等级 | 现有证据（等级） | 缺口 | 授权前置与失败冻结 |
|---|---|---|---|---|---|
| `WPC-ACC-C1` | 真实 unit / `InvocationID` / `MainPID` / cgroup；同名换代、未知调用者、错误组的拒绝性观察 | lab 身份证据 + 本机组合绑定；**产品组合**为最终等级 | `M-P2-REAL-04` 三角色真实身份 9/9（lab） | 完整 `createNativeProduct` 产品组合下的身份与归属拒绝性证据 | 点名命令、隔离范围、窗口上限、失败冻结、回退单；不匹配即不提交不接管，保留 `unverified` |
| `WPC-ACC-C2` | 原 guard 发送 + manager 独立观察；登记成功或 notify 回调不等于 READY 已接受 | lab 真实 READY + 本机 `startupRegisteredVerified`；**产品组合**为最终等级 | `M-P2-REAL-01` 单角色 READY 7/7（lab）；`src/worker-native-startup.cjs:145` 只到 `verified/snapshotOnly`（本机） | 产品组合下「登记/notify ≠ 准入」的独立观察 | 不得以登记快照或 notify 回调当准入；ACK 缺失即未核实 |
| `WPC-ACC-C3` | 原进程退出 + cgroup 组空 + 外部核验，三者齐全 | lab 停止矩阵 + 本机 E2 终止回归；**产品组合**为最终等级 | `M-P2-REAL-03` 五场景 5/5（lab）；本机 E2 回归 | 产品组合下 ACK / receipt / 组观察齐全的终止链证据 | 任一缺失即 `unverified`，不补成功回执、不重试 |
| `WPC-ACC-C4` | `stopTerminal` 提交后的外部观察；`submitted=true` 不得单独宣布成功 | **仅产品组合** | `src/worker-systemd.cjs:333-334` 的 `submitted=true, stopped=false`（本机）；产品组合未验收 | 原生退出证明完全未取得。`scripts/c3b-window-plan.cjs:89-90` 指出 `stopTerminal` 需 `allowStop=true`，而硬约束第 4 条禁止开启 `allowStop`——**在现有硬约束下该原生路径不可达** | 不得据提交回执宣布成功；本批不提出放宽，须由用户就产品/架构层面另行裁定 |
| `WPC-ACC-C5` | 原 `T` 不变、guard 不依赖旧 owner 会话；owner 死亡不重建 `permit` 不接管 | 本机失败关闭 + 原生撤权/到期证据；**产品组合**为最终等级 | 本机组合有失败关闭证据 | 原生撤权 / 到期 / 共同截止证据 | 不得推断「失效后可恢复」；不延长 `T`、不重建 `permit` |
| `WPC-ACC-C6` | 显式维护交接 `WPC-EV-02`：同 Worker / `jobId` / 归档锁 / 授权 / 原 `T` | C1 本机矩阵 + 真实交接证据；**产品组合**为最终等级 | `test/worker-handoff-contract.test.cjs` 5/5（本机）；lab 交接证据 | 真实显式交接在与 `WPC-EV-01/03/04/05` 严格区分下的守恒证据 | 前后身份/权限/截止变化即拒绝；不得与自动恢复、服务进程重启混用 |

**跨项规则**：每条证据必须标注 `生产 / 本机 / lab / 产品组合` 之一与所属生命周期事件；异常状态保留 `unverified` / `unknown`；遵循契约 8.1，C 层不得由 A/B 层替代、D 层不得由 A/B/C 层替代；lab 证据链按 W7 只作研发取证，不得升级为等价验收。

### E3 五类生命周期事件的取证标注

| 事件 | 契约态度 | 取证标注要求 |
|---|---|---|
| `WPC-EV-01` MCP 会话断开 / 重新初始化 | 允许按 `jobId` 查询 | 不得标注为「交接」或「进程级恢复」 |
| `WPC-EV-02` MCP 子进程受控维护替换 | 仅显式交接，须 `WPC-HO-P1..P10` 全成立 | C6 唯一适用事件；须记录同 Worker / `jobId` / 归档锁 / 授权 / 原 `T` |
| `WPC-EV-03` MCP 服务进程重启 | 不承诺接管或恢复未知任务 | 任何 lab 交接证据不得标为此事件 |
| `WPC-EV-04` Worker / controller / owner 执行进程重启 | 不重建 `permit`、不接管未知 lease | C5 拒绝性证据；不得推断失效后可恢复 |
| `WPC-EV-05` Linux 主机重启 | 不承诺运行中任务恢复 | 不属 C 层验收范围，仅作边界标注 |

### E4 结构性阻塞（如实陈述，不提供路径）

51 秒绝对窗口为 `1+6+15+15+6+3+5=51`；生产侧 `cleanupMs=60000` / `observationMs=70000` / `guardStartupSlackMs=5000`（`src/worker-native-product-scope.cjs:14,26,46`）、guard `RuntimeMaxSec=60s`、startup `45s+15s`。`scripts/c3b-window-plan.cjs:85-103` 列出六条冲突：`fixed-unit-names`、`allow-stop`、`one-shot-state`、`private-mcp-child`、`budget-overrun`、`authorization-scope`。

逐条对照 8 条硬约束：第 5 条禁止固定名 transient unit 与无 `--collect`，封住 `fixed-unit-names` 解法；第 4 条禁止 `allowStop=true`，封住 `allow-stop` 解法，也使 C4 原生路径不可达；第 1/2/3/6 条禁止放宽窗口、改生产时间常量、执行完整 C3-B，封住 `budget-overrun` 的两种 `decisionRequired`；第 7 条禁止把分阶段 lab 证据升级为等价验收。`one-shot-state`、`private-mcp-child`、`authorization-scope` 属工程与授权条件，不是常量放宽，但仍须点名命令、隔离范围、失败冻结与回退单的单独授权。

**结论**：N8 的 A+C 方向性裁定是产品语义决策，**不等于已给出取证路径**；在现有常量与硬约束下，「一次 51 秒同窗口内完整 C3-B 三角色产品组合验收」仍无可行路径。本章只固化证据结构与缺口，**不构成验收方案批准**，不得据此降低真实验收要求或宣布 `M-P2-NATIVE-01` 完成。

### E5 契约 11.1 两类交接统一编排：只读核实结论

| 链路 | 代码位置 | 编排关系 |
|---|---|---|
| 服务侧排空脱离 | `src/worker-mcp.cjs:141-150` `PrototypeBackend.handoff()`；`src/server.cjs:370-384` `close('handoff')` → `commandBackend.handoff()` | **有上层编排**：排空 → 重新授权 → `state='detached'` |
| 服务侧实验组合封装 | `src/worker-mcp.cjs:209,234,247` `createApp({commandBackend})` / `handoffForMaintenance()` / `maintenanceHandoff()` | 同一服务侧链的封装与暴露 |
| v2 实例生命周期（补充发现） | `src/worker-lifecycle.cjs:96-115` `prepareHandoff(quiesce)`；`src/worker-instance-events.cjs:104-108`；`quiesce` 落到 `src/worker-product-mcp.cjs:20` 的 `instance.maintenanceHandoff()` | 对**服务侧**排空脱离的外层编排（身份、授权、permit 校验），**不是两类交接的统一编排** |
| owner 侧子进程替换 | `src/worker-product.cjs:108-117` `session.handoff()` → `replace` → `verifiedOpen()` | 在已核对模块中**未见共同编排者** |
| 生产入口 | `src/server.cjs:412` `createApp(...)` 不传 `commandBackend`；`src/bridge.cjs` 不传 | 普通 Jobs 仍是默认，`handoffForMaintenance` 仅在显式注入后端时出现 |

**判定**：契约 11.1「代码中两者仍独立、未见统一编排入口」**仍成立**，但表述应细化为「服务侧有上层编排（含 v2 生命周期的 permit 校验），owner 侧无共同编排者，两者之间无统一编排」。C2 的语义字段、错误码分层与桥接点注释只消除「同一事件」的误认，**语义对齐不等于编排已实现**，不得据此推断真实入口行为。本批只核实，不实现统一编排（属生产代码改造，须单独授权）。

### E6 固定行号引用核对清单

抽样方式：读取目标行首行内容，与引用处的 `note` / 描述对照；**未逐行复核整个范围**。

| 引用 | 所在 | 抽样结果 | 判定 | 本批处理 |
|---|---|---|---|---|
| `PROJECT_PLAN.md:1078` | `scripts/rollout-design-review.cjs:74` `objectiveSource` | 当前第 1078 行是「当前限制与判断：公共 I/O 实现替换…」，与 ROLLOUT 目标不对应 | **已漂移**（文档前部插入大量内容所致） | 仅登记；改脚本须单独授权 |
| `docs/DUAL_AGENT_REVIEW_2026-10-15.md:1409` | 同上 | 仍为「worker 接入判断和下一批」 | 基本准确（该文档未改） | 保留 |
| `scripts/lb:158-191,238-268,288-315` | inventory「生产控制入口」 | 首行分别 `start()` / `stop_service()` / `cmd="${1:-status}"` | 首行匹配 | 保留 |
| `src/bridge.cjs:46-127` | inventory「生产后台服务」 | 首行 `async function runBridge(...)` | 首行匹配 | 保留 |
| `src/server.cjs:229-265` | inventory「loopback 开发入口」 | 首行 `function createApp(...)` | 首行匹配 | 保留 |
| `scripts/lb:52-79,99-118` / `src/funnel.cjs:61,98,167,278` | inventory「两类隧道路径」 | 首行 `start_options()` / `Environment=LOCALBRIDGE_PUBLIC_ACK` / `class Funnel` | 首行匹配 | 保留 |
| `src/setup.cjs:162-211` | inventory「配置与失效可见性」 | 首行为 `if (require.main === module) {`，与「工作区管理与只读失效报告」不完全对应 | **存疑** | 仅登记；改脚本须单独授权 |
| `src/worker-native-startup.cjs:145-147` | N2 表 ② | 首行 `const outcome = { version: 1, status: 'verified', snapshotOnly: true …` | 首行匹配 | 保留 |
| `src/worker-systemd.cjs:333-334` | N2 表 ③ | 首行注释 `Submission acknowledged, NOT proof of process/group exit.` | 首行匹配 | 保留 |
| `src/worker-native-product-scope.cjs:14,26,46` | N8.1 / E4 | `DEFAULT_NATIVE_POLICY` 与 zod 字面量 `60000 / 5000 / 70000` | 匹配 | 保留 |

`GATES` 的来源引用已于上一批改为稳定章节名（`§`），不受行号漂移影响。本批**未改任何脚本**；`PROJECT_PLAN.md` 中的大量历史源码行号仍是批次快照，按既定原则保留原文。

### E7 本批交付与边界

**实际修改**：`PROJECT_PLAN.md`（本专章、顶部状态、W12 未完成清单同步）。**只读核对**：`docs/WORKER_PRODUCT_CONTRACT.md`（2.2 / 5.1 / 8 / 8.1 / 11.1）、`scripts/c3b-window-plan.cjs`、`scripts/rollout-design-review.cjs`、`src/server.cjs`、`src/worker-mcp.cjs`、`src/worker-product.cjs`、`src/worker-product-mcp.cjs`、`src/worker-product-controller.cjs`、`src/worker-lifecycle.cjs`、`src/worker-instance-events.cjs`、`src/worker-native-product-scope.cjs`、`src/worker-native-startup.cjs`、`src/worker-systemd.cjs`、`scripts/lb`、`src/bridge.cjs`、`src/funnel.cjs`、`src/setup.cjs`、`docs/DUAL_AGENT_REVIEW_2026-10-15.md`。

**未执行**：未改生产 `src` / 测试 / 脚本 / 运行入口 / 配置；未改时间常量、51 秒窗口、`allowStop`、普通 Jobs 默认、后端选择、`deploymentReady`；未安装/启停/删除真实 unit；未操作现有公网窗口；未执行完整 C3-B；未 `git add`/`commit`/`push` 或切换分支；未运行全仓 `npm test` 或新增测试。

**本批验证**（纯文档改动，未运行全仓 `npm test`）：

| 检查 | 结果 |
|---|---|
| `git diff --check` | exit0，无空白错误或冲突标记 |
| Markdown 只读扫描（`PROJECT_PLAN.md`） | 代码块 fence 平衡、表格块列数一致（0 异常） |
| E1–E7 定向断言（C1–C6 证据结构、`WPC-EV-01..05`、结构性阻塞、11.1 结论、行号判定、阻塞口径） | **PASS** |
| `node scripts/p2-consistency-audit.cjs --audit` | **12/12**、`ready=true`、`executionAuthorized=false`、`deploymentReady=false`；清单 150/150、断链 0；本批未改脚本或测试，结果与前一批一致 |
| IDE 诊断（`PROJECT_PLAN.md`） | 0 条 |
| 工作区改动范围 | 本批仅改 `PROJECT_PLAN.md`；另两项（`docs/C3B_DECISION_REVIEW_PROMPT.md`、`scripts/rollout-design-review.cjs`）为上一批遗留的未提交修改，本批未触碰 |

**遗留问题与技术限制**：① C1–C6 真实产品组合证据仍未取得，lab 证据不得升格；② C4 在禁止 `allowStop` 的硬约束下无原生退出证明路径（见 E2 / E4）；③ 51 秒同窗口结构性阻塞未解，本章不提供放宽路径；④ 契约 11.1 统一编排仍未实现，实现属生产代码改造须单独授权；⑤ `PROJECT_PLAN.md:1078` 已漂移、`src/setup.cjs:162-211` 存疑，改脚本须单独授权；⑥ `--check` 的 10/11 由外部既有 active unit 造成，本批不干预；⑦ `M-P2-NATIVE-01` 未完成、`M-P2-ROLLOUT-01` 不进入实施、P3 不提前启动。

**下一批建议**：等待用户就取证路径与结构性阻塞作产品/架构裁定（本批不代为决定）；裁定前可继续只读证据梳理、契约 11.1 编排设计评审与文档完善。真实产品组合验收、ROLLOUT 实施、P3、公网窗口与真实 unit 操作仍须各自单独授权。

## 2026-11-11 批次记录：M-P2-WORKER-CONTRACT-01 实施与 C3/C4 重评

**已完成的任务**：`WPC-IMP-C1`（`P1..P10` / `F1..F9` 编号化契约回归 + 4 个缺口用例）、`WPC-IMP-C2`（两类交接的分层语义对齐）、`WPC-IMP-C3` / `WPC-IMP-C4`（必要性重评，结论均为**不实施**）。上一批已交付的 `docs/WORKER_PRODUCT_CONTRACT.md`（契约、模块映射、A–D 验收矩阵）本批补齐 B1/B2/B6 状态并新增 `WPC-ACC-B7`。

**实际修改的模块与文件**

| 文件 | 改动 | 性质 |
|---|---|---|
| `test/worker-handoff-contract.test.cjs` | 新增：矩阵常量与静态契约断言、P9+F9 / F6 / P10 三个真实本机用例、C2 语义对齐用例 | 新增测试 |
| `src/worker-mcp.cjs` | 新增冻结常量 `HANDOFF_SEMANTICS` / `HANDOFF_ERRORS` 并导出；`description()` 加可选 `handoffSemantics`；4 处错误码字面量改引用常量；`WORKER_` recovery 文案加分层说明 | 生产源码：语义描述与常量 |
| `src/worker-product.cjs` | 新增并导出 `OWNER_HANDOFF_SEMANTICS`；`verifiedOpen()` 结果与 `session` 加 `handoffSemantics` | 生产源码：语义描述 |
| `src/worker-product-mcp.cjs`、`src/worker-product-controller.cjs` | 仅在 `detached` IPC 桥接点加说明注释，未改消息结构或判定逻辑 | 生产源码：注释 |
| `docs/WORKER_PRODUCT_CONTRACT.md` | 5.1 记 C2 实现、第 7 节纠正 C3 模块分类、B 层加 B7、10.2 分批状态、新增 10.3 重评、11.1 待核实项更新 | 契约文档 |
| `PROJECT_PLAN.md` | 顶部状态、本批记录、W9/W12 同步 | 项目计划 |

**测试内容与结果**（均为串行 `--test-concurrency=1`，未运行全仓 `npm test`）

| 命令 | 结果 |
|---|---|
| `node --check` 四个改动源码 + 新增测试 | exit0 |
| `node --test test/worker-handoff-contract.test.cjs` | **5/5** |
| `node --test test/worker-mcp.test.cjs test/worker-product.test.cjs` | **37/37** |
| `node --test test/worker-product-contract.test.cjs test/worker-native-product.test.cjs test/command-recovery.test.cjs test/worker-product-scope.test.cjs test/worker-contract.test.cjs` | **41/41** |
| `node --test test/build-info.test.cjs test/p2-consistency-audit.test.cjs` | **14/15**；唯一失败为 `the CLI is read-only and refuses every option except --audit`，该用例调用真实 `--audit`，而本批 `src/` 有授权内改动（见遗留问题①），非代码缺陷 |

**遗留问题与技术限制**：① `scripts/p2-consistency-audit.cjs:136-141` 的 `no-production-source-changes` 会因本批授权范围内的 `src/` 语义改动由 pass 转 fail（`--audit` 因此 exit1、`ready=false`），并连带使 `test/p2-consistency-audit.test.cjs` 的 `the CLI is read-only and refuses every option except --audit` 用例失败（该文件 14/15）；这是既定 P2 收尾闸门与授权边界的冲突，**如实记录、不绕过、不改脚本也不改测试**，待后续单独授权处理闸门口径；② 两类交接已语义对齐但**仍无统一编排入口**（契约 11.1）；③ `scripts/rollout-design-review.cjs` 的 `GATES` 仍是旧四门槛、固定行号引用随文档编辑偏移，须单独授权改脚本；④ C 层 `WPC-ACC-C1..C6` 真实产品组合证据仍未取得，不得据 lab 证据标为通过；⑤ 契约与计划中的固定源码行号引用是历史快照，后续改动后须按需核对。

**下一批目标**：`M-P2-NATIVE-01` 验收范围重评（按 W9 重新界定原六项原生验收要求的保留/移除范围，纯文档与设计，须单独授权）；ROLLOUT 实施、正式后端接线、真实 unit 与公网窗口操作、P3 仍须各自单独授权。

> **当前口径（2026-11-11，2026-11-12 更新）**：上列「下一批目标」中的验收范围重评已交付，原文保留为批次快照；当前有效范围见文档前部 `## M-P2-NATIVE-01 验收范围重评（2026-11-11）` 专章。N4 方向性裁定**已记录**（A+C、拒绝 B，见 N8），`N4-D` 仅为当前临时冻结执行状态；`scripts/rollout-design-review.cjs` 的 `GATES` 元数据已于 2026-11-12 按单独授权同步，原文中「须单独授权改脚本」及当时的审计结果为历史快照，当前口径见本批记录与一致性审计基线专章。

## M-P2-WORKER-DECISION-01：Worker 产品语义重构与长期架构决策（2026-11-11）

> **本章是当前唯一有效的 Worker 长期架构决策（ADR）。** 文档其余部分沿用「顶部倒序快照 + 历史批次 + 末尾原始交接手册」的结构：各 `###` 批次节、C3-A/C3-B 节与末尾第 0–8 节均为**历史记录**，其中的「正式命令保活」「跨 MCP 重启保活」是当时的目标表述，保留原文用于追溯，**不再作为当前产品目标**。已完成的实现与验收结论仍以各批次原文和实际代码为准；本章不把任何未完成验收改写为通过，不删除历史记录，也不重复堆叠同类决策章节。

### W1 决策状态

| 项 | 当前决定 |
|---|---|
| 长期方向 | **正式选择 C：产品语义重构**（已定，不再提供 A/B/C 选项） |
| 停用的原目标 | 「完整、持续、能够应对任意 MCP 重启和 owner 异常的受管 Worker 生命周期」——降为历史目标 |
| 新目标 | 「**显式维护交接 + 已确认结果归档 + 严格失败关闭**」的受管任务执行架构 |
| 方向 B | **正式拒绝**；其约束清单升格为长期不变约束（W6） |
| 方向 A | **不接受为等价验收**；仅允许作为研发取证方法（W7） |
| 本批范围 | 只修改 `PROJECT_PLAN.md`；未改任何 `src`/`test`/`scripts`/配置，未新增测试，未启停 unit、未触碰公网窗口、未运行生产测试、未提交或推送 Git |
| 硬闸门 | `deploymentReady=false`、`M-P2-NATIVE-01` 未完成、ROLLOUT 实施未授权、P3 仍排在 P2 之后 |
| N4 方向性裁定（2026-11-12 补记） | **沿用既有结论 A+C、拒绝 B**；`N4-D` 仅为当前临时冻结执行状态，不覆盖方向性决策；8 条硬约束不变。本地记录核对与选项定义差异见 `### N8 N4 方向性裁定与本地记录差异（2026-11-12）` |

### W2 决策背景

`M-P2-NATIVE-ARCH-01` 的只读架构可行性收敛确认，原先追求「完整 Worker 生命周期」遇到的是结构性而非进度性问题：

1. **实验侧与生产侧是两条不同链路**：实验侧 `createNativeProduct` 是显式一次性 owner 组合（`src/worker-native-product.cjs:2,17`）；生产侧 `src/server.cjs:231-265` 默认 `commandBackend=null`，`src/bridge.cjs:91` 的 `runBridge` 调用 `start()` 不传 `commandBackend`，`src/server.cjs:412-413` 的 `start()` 调用 `createApp` 只传 `archiveDirectory` 与 `publicGuard`，没有任何 CLI/unit/lb 路径选择该工厂。产品化缺的是接口与契约，不是「补一个开关」。
2. **一次性启动与状态写入限制恢复语义**：`src/worker-native-product.cjs:17` 的 `used` 一次性门闩，配合 `src/worker-native-startup.cjs:25-35,98-103,148` 的 `O_EXCL` 私有状态，使同一 registry 不能二次启动、失败不能重试、不能幂等恢复，必须换一个全新独立实例。
3. **真实终止、外部观察与授权存在预算冲突**：`src/worker-native-product-scope.cjs:14,26,46` 固定 `cleanupMs=60000` / `observationMs=70000` / `guardStartupSlackMs=5000`；`src/worker-native-startup.cjs:48,131` 为 45s 启动 + 15s 登记；`scripts/c3b-window-plan.cjs:83-84,99` 判定完整 `createNativeProduct` 三角色窗口无法装入 `51s` UUID-transient 边界，属产品/架构决策而非缺一个 ACK。`src/worker-systemd.cjs:313-336` 的 `stopTerminal` 明确返回 `submitted=true, stopped=false`，提交停止不等于实际退出或控制组为空。
4. **完整生命周期的真实 unit 验收与维护成本过高**：固定名 unit/无 `--collect`、`allowStop=true`、一次性 `O_EXCL` 状态、私有 loopback MCP 子进程需同时授权；用户已就三项待决全部否决（第十批）。
5. **「跨 MCP 重启保活」与「已确认结果恢复」不是同一产品需求**：`src/jobs.cjs:110-140` 与 `src/command-recovery.cjs:10-15,26-29` 已把「只恢复已确认结果、未确认结果为 `JOB_INTERRUPTED`、不自动重放」做成生产契约；「任意服务重启后接管运行中 Worker」需要的是另一套进程生命周期与授权模型。

**本次调整不是否定既有技术实现**：登记策略、E2 终止、原生通知传输、隔离真实 unit 证据等均为有效资产，重新评估的是复杂度、风险与实际产品收益，以及应当承诺到什么程度。

### W3 新产品定位

**核心能力（承诺边界即在此）**

1. 受限工作区内的独立命令执行（沙箱、权限、超时按既有 `Jobs` 与工作区授权）。
2. 稳定 `jobId` 与单写归档；同一工作区令牌持有者可查询原 `jobId`。
3. 显式维护交接：仅当原 Worker、owner、`permit`、授权与原始截止时间 `T` 均有效时，允许受控 MCP 子进程替换。
4. MCP 客户端重新初始化后，在原授权允许范围内按原 `jobId` 查询任务状态。
5. 已确认结果恢复：受归档可用性、授权、保留策略、容量与记录完整性约束。
6. 严格异常状态处理与失败关闭：执行中断、结果未确认、终止已提交未核实、资源清理未核实均如实保留。

**明确不追求（非目标）**

1. 任意服务重启后的自动接管；2. 任意 owner 死亡后的自动恢复；3. 未知 Worker 或 lease 的自动接管；4. 命令自动重放；5. 无限制进程保活；6. 通过放宽授权或延长截止时间实现表面上的恢复成功。

**承诺边界**：Worker 是「可选、显式、有界」的受管任务执行后端；普通 `Jobs` 仍是默认生产后端。客户端重新 `initialize` 后可查询原 `jobId`，**不承诺旧 MCP session 自动延续**，也不承诺运行中任务跨 MCP 服务进程重启或主机重启继续。

### W4 重启与恢复场景区分（本决策最重要的口径）

| 场景 | 产品承诺 | 当前代码依据 |
|---|---|---|
| MCP 会话断开 / 客户端重新初始化 | 可按原 `jobId` 查询任务状态与已确认结果 | `Jobs` 按工作区归属（`src/jobs.cjs:5-7,248-252`）；`commandRecovery.runningJobs.acrossMcpSessions=true`（`src/command-recovery.cjs:10,26`） |
| 受控的 MCP 子进程维护替换 | 在原 Worker、owner、`permit`、授权均有效时允许**显式维护交接**；不换 Worker/归档锁、不延长 `T` | `src/worker-product.cjs:102-111` 的 `handoff()`（本机实验）；`commandRecovery.acrossExplicitMaintenanceHandoff` 随 `workerPrototype` 为布尔值 |
| MCP 服务进程意外重启 | **不承诺**自动接管原 Worker 或恢复未知运行任务 | `acrossOrdinaryServiceRestart=false`（`src/command-recovery.cjs:10,26`）；`src/jobs.cjs:110-125` 只恢复 confirmed snapshot |
| Worker / controller / owner 意外退出 | 不自动重建 `permit`，不接管未知 lease，保留未核实状态 | `src/worker-terminal.cjs:326-327,368-369,383-384`；`src/worker-product.cjs:62-81,133-150` |
| Linux 主机重启 | **不承诺**运行中任务自动恢复 | `acrossDeviceRestart=false`；`src/worker-mcp.cjs:16` 的 `processSurvivesDeviceRestart=false` |
| 已确认结果归档 | 在原归档可用性、授权及保留策略允许时恢复查询 | `src/jobs.cjs:105-140`；`JOB_INTERRUPTED` 明确不重放 |

**必须区分的五个生命周期事件**（不是同一事件，不得混用）：① MCP 会话恢复（同一服务进程内）；② MCP 子进程受控维护替换（显式交接）；③ MCP 服务进程重启（进程级）；④ Worker 执行进程重启（执行方级）；⑤ Linux 主机重启（设备级）。`src/command-recovery.cjs` 的 `runningJobs` 已为 ①③④⑤ 及显式交接分别给出只读标志，且 `advisoryOnly=true`、`grantsPermissions=false`、`renewsAccess=false`、`automaticReplay=false`——它是**描述**，不是授权、存活证明或续期。`src/command-recovery.cjs` 未提供比上表更宽的产品保证，故不额外承诺。

### W5 新生命周期契约

`任务创建 → 授权与登记 → 执行 → 显式维护交接（可选）→ 重新初始化客户端 → 查询原 jobId → 结果确认与归档 → 终止与清理`

异常状态先描述产品契约，再标明当前代码对应与差距；**不为了文档强行增加代码中不存在的状态枚举**：

| 契约状态 | 含义 | 当前代码对应 | 差距 |
|---|---|---|---|
| 已确认完成 | 终态已写入且可归档 | `src/jobs.cjs:203-212,263-276` 的 `completed=true` 与 `archive.finish` | 普通 Jobs 生产已实现；Worker 侧仅本机 |
| 仍在原授权内运行 | 原 `T` 未到、授权未撤 | `src/jobs.cjs:146-147,263-276` 的运行集合与 `status()`；Worker 侧 `src/worker-terminal.cjs:330-345` 的 `budget` | Worker 侧仅本机 |
| 维护交接成功 | 同 Worker/`jobId`/归档锁/授权/原 `T` | `src/worker-product.cjs:102-111` | 本机替身；真实原生未验收 |
| 执行中断 | 无确认最终结果，禁止重放 | `JOB_INTERRUPTED`（`src/jobs.cjs:137-140`） | 普通 Jobs 生产已实现 |
| 结果未确认 | `actionMayHaveCompleted` 可能为 true，不补成功回执 | `src/worker-submission.cjs:176`；`src/worker-terminal.cjs:383-384` | 本机 |
| 终止已提交但尚未核实 | stop 已下发，退出/组空未证明 | `src/worker-systemd.cjs:333-334` 的 `submitted=true, stopped=false` | 原生观察未验收 |
| 资源清理未核实 | 保留 `unverified` / `unknown` 状态与证据，不重试、不补成功记录 | `src/worker-product.cjs:70-78` 的 `phase:'unverified'`；`src/worker-terminal.cjs:484-509` 的 `observeClosed` 失败返回 `summary('unknown')` | 本机；真实 cgroup 未验收 |

### W6 长期不变约束（正式拒绝 B）

以下为**长期决策约束**，不是某一批次的临时限制，后续任何批次不得据「继续」推定放宽：

- 不放宽 `51` 秒绝对验收窗口（`1+6+15+15+6+3+5=51`）。
- 不修改现有生产时间常量（私有 manifest 固定的 `cleanupMs` / `observationMs` / `guardStartupSlackMs` 等）。
- 不开启 `allowStop=true`。
- 不执行原先要求的完整 C3-B 三角色真实窗口。
- 不绕过原 owner、`permit`、E2 与终止授权。
- 不改变普通 `Jobs` 默认后端。
- 不允许自动回退普通 `Jobs` 重放原命令。
- 任何真实 unit、公网窗口、开机自启/linger 操作仍须点名命令、隔离范围、失败冻结与回退的单独授权。

### W7 A 不作为等价验收

允许把「分阶段隔离证据链」用作**研发过程中的证据收集方法**（单/双/三 UUID transient unit、五场景停止矩阵、本机替身组合回归等）。但必须明确：

> **分阶段隔离证据不等于完整真实 Native 产品组合验收。**

本机替身测试、真实 unit 隔离测试、产品组合测试是三类不同证据，须分别标注证据等级；不能因为多个独立模块分别通过测试，就直接宣布完整 Worker 生命周期已验收。本次**不授权**通过降低验收标准来完成原 `M-P2-NATIVE-01`；`docs/DUAL_AGENT_REVIEW_2026-10-15.md:1377-1388` 的原生验收矩阵仍明确「当前均不得据本批替身测试标为通过」。

### W8 保留的安全不变式

失败关闭并保留 `unverified`；E2 不重发、丢失 ACK 后只查询原 `operationId`；owner 死亡不重建 `permit`；不接管未知 lease；终止优先于维护；单写归档；原始 `T` 不放宽；owner secret、`childCapability`、工作区 token 相互隔离；私有 `600` socket 与 `O_EXCL` 状态写入；不自动回退普通 `Jobs` 重跑；提交停止请求不等于实际退出或控制组为空。代码侧对应：`src/worker-product.cjs:18-27,33-45,62-81`、`src/worker-terminal.cjs:324-341,367-369,388-393`、`src/worker-instances.cjs:46-80`、`src/worker-native-product-scope.cjs:22-48`。

**C 是产品语义调整，不代表上述机制已经全部通过真实生产环境验收。**

### W9 里程碑依赖与路线图

```text
M-P2-PRODUCT-03（本机产品组合闭环，历史批次，已完成本机实验）
        │
        ▼
M-P2-WORKER-CONTRACT-01（下一批优先；产品语义与生命周期契约，纯架构/文档交付）
        │  交付：契约、状态与恢复定义、模块映射、验收矩阵
        ▼
M-P2-NATIVE-01（原生受管生命周期；历史实现与验收记录保留，验收范围按 W9 重评，仍不得标记完成）
        │  交付：新契约下仍不可缺少的真实 unit / READY / 终止 / 控制组证据
        ▼
M-P2-ROLLOUT-01（日常入口与客户端接入；设计评审已完成，实施未授权）
        │  交付：显式 opt-in、普通启停、Cloudflare 与 Funnel 分别核验、外网关闭证据
        ▼
P3 / Release（继续依赖 P2 必要门槛，不提前）
```

| 里程碑 | 当前状态（2026-11-11） | 新产品定位下的处理 | 进入条件 |
|---|---|---|---|
| `M-P2-PRODUCT-03` | 本机实验已完成（历史） | 保留实现与回归记录，作为本机证据，不改结论 | 已完成 |
| **`M-P2-WORKER-CONTRACT-01`** | **已完成**：契约文档已交付；`C1`/`C2` 已实施并回归，`C3`/`C4` 重评后判定不必改造 | 正式确定产品定位；完成生命周期状态及恢复契约；明确维护交接前置条件与失败处理；明确普通 Jobs 与 Worker 职责边界；对现有模块做复用/保留/重构/非目标分类；建立符合新承诺的验收矩阵。交付物以独立契约文档、模块映射与 A–D 四层验收矩阵为主，已落地 | 本次决策已落地即可启动；不依赖真实 unit 或公网窗口 |
| `M-P2-NATIVE-01` | **父里程碑未完成**；**验收范围重评已交付**（见专章）；历史实现与验收记录全部保留 | 原六项已逐项重评：身份/READY/终止链保留并收窄对象，owner 失效拆分为拒绝性证据保留与恢复目标移出，维护交接限定为显式 `WPC-EV-02`，两类公网入口移至 ROLLOUT D 层；新 C 层 `WPC-ACC-C1..C6` 范围与强制证据等级规则已定。2026-11-11 时点 submitter 未使用 --collect（该代码层缺口已于 2026-11-13 DEV-COLLECT 消除，C 层真实产品组合证据仍缺）、51 秒内最坏失败收尾尚未证明，完整 C3-B 禁止；纠偏及下一批候选见 R1–R4。N4 方向性裁定**已记录**（A+C、拒绝 B，见 N8），`N4-D` 为当前临时冻结执行状态 | 仅当重评章节 N5 的四条完成标准全部满足、且任何真实 unit 操作均取得单独授权后才可考虑标记完成；本批不得提前宣布通过 |
| `M-P2-ROLLOUT-01` | 仅设计评审已完成（第十批），实施未授权 | 继续保持普通 Jobs 默认、Worker 显式选择、不静默迁移正在执行的普通 Jobs、不自动回退与重放；Cloudflare 与 Funnel 两类入口分别核验；外网关闭及撤销必须有独立证据 | 新契约明确 + 必要的真实原生能力验收完成 + 单独授权 |
| `P3` / Release | 排在 P2 之后 | 继续依赖 P2 必要门槛，不因本次产品语义调整提前 | P2 门槛完成 |

**当前主线与下一步（2026-11-12）**：CONTRACT 与验收范围重评已交付；`M-P2-REVIEW-REPAIR-01` 已完成事实纠偏和本机研究。后续按 R3/R4 在 collection 适配或失败边界研究之间分配研发投入，之后才可能形成符合全部约束的真实产品组合验收候选。N5 与 NATIVE→ROLLOUT→P3 依赖不变，不重复已完成的契约/范围批次；`runRolloutReadinessCheck()` 未改。此前“物理不可能/无共同编排者/C4 因 allowStop 不可达”的错误事实不再作为当前路线图依据。**当前主线（2026-11-13）以顶部当前段与 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 专章为准**：真实三角色产品组合验收准入已裁定 BLOCKED，`M-P2-NATIVE-PRODUCT-PAIR-01` 冻结；下一阶段唯一决策点为「是否单独设计并授权 Native 启动期、E2 尚未形成时的受限失败收尾机制？」，本段 R3/R4 的历史分配方案不再作为当前执行依据。

### W10 现有模块映射（按实际代码核对）

证据等级：`生产`＝默认入口实际使用；`本机`＝真实 Node 进程/私有 socket/临时目录但 manager 为替身；`lab`＝隔离 UUID transient unit 的真实 systemd 证据；`未验收`＝无原生/生产证据。

| 模块 | 当前职责与已实现能力 | 证据等级 | 新架构定位 | 处理原则 |
|---|---|---|---|---|
| `src/worker-native-product.cjs` | 显式、一次性 owner 组合入口；`used` 门闩、原生 driver 与私有 transport 校验；返回 `deploymentReady:false, experimental:true` | 本机 | 受管任务执行的实验组合母体；一次性语义是**待重构点**而非可承诺能力 | **保留、限制使用**；不因选择 C 删除或大规模重写；暂不接入生产入口 |
| `src/worker-native-startup.cjs` | 三角色登记、默认 v5/LIR1 与释放协调、45s/15s 预算、`startupRegisteredVerified`，但明确不 READY/admit/清理 | 本机 | 授权与登记阶段的证据链 | **保留**；「登记完成 ≠ 准入/保活」与新契约一致 |
| `src/worker-product.cjs` | owner 会话、固定端口 MCP 子进程、`handoff()`、watchdog、`stop()` 与 `discardPrepared()` 失败关闭 | 本机 | **显式维护交接与失败关闭的核心参考实现** | **保留并作为契约基线**；`handoff` 前置条件须在 `M-P2-WORKER-CONTRACT-01` 中形式化 |
| `src/worker-terminal.cjs` | E2 准备/执行/终止/观察、`prepareNativeTerminalExecution`、清理预算、双 arm/配对发布、`unverified` 摘要 | 本机 + 注入替身 | 终止与结果确认阶段的授权边界 | **保留**；「终止已提交但未核实」「提交 ≠ 退出」语义必须保留 |
| `src/worker-systemd.cjs` | systemd driver 的 inspect/activate/stop/stopTerminal；`allowStop=false` 默认拒绝普通 stop；`stopTerminal` 独立权限路径、丢 ACK 永久消耗 generation | 本机 + 注入替身；另有 lab 证据来自独立 `scripts/real-unit-*.cjs` 合成角色，**非该 driver 的生产验收** | 真实受管能力的适配层 | **限制使用**；真实 unit/READY/终止证据的种类与范围由新契约重定；不得据 lab 证据标为原生验收通过 |
| `src/worker-native-product-scope.cjs` | 私有 manifest、`capabilityHash`、`DEFAULT_NATIVE_POLICY`（60s/5s/70s）、`nativeActivationVerifier`；schema 以 `z.literal` 固定常量 | 本机 | 清理预算与时间不变式的单一来源 | **保留**；常量值在 W6 约束下不变，未来调整须单独架构评审 |
| `src/worker-instances.cjs` | v2 registry/manager/ledger、`700/600` 私有状态、`O_NOFOLLOW`、bootId/context/generation 校验 | 本机 | 原 owner/授权/代次绑定的状态基座 | **保留** |
| `src/worker-mcp.cjs` | `PrototypeBackend` 可选注入、`isPrototypeBackend`、工作区/截止/身份校验、`processSurvivesDeviceRestart=false` / `automaticReplay=false` | 本机（注入替身） | `commandBackend` 契约与职责边界 | **保留**；普通生产入口仍不选择它 |
| `src/command-recovery.cjs` | `connection_info` 的只读 `commandRecovery` 描述、`advisoryOnly=true`、六类恢复标志、`automaticReplay=false` | **生产**（`src/server.cjs:27,80-82` 已接入） | **新契约在客户端侧的现成表达** | **保留**；新契约应与其字段语义对齐，不新增「自动恢复」字段 |
| `src/jobs.cjs` | 默认生产后端，按工作区归属、命令执行/超时/取消、只恢复 confirmed snapshot、`JOB_INTERRUPTED` | **生产** | 普通 Jobs 职责边界与「已确认结果恢复」基线 | **保留**；默认后端不变，不静默迁移运行中任务 |
| `src/server.cjs` | `createApp` 默认 `commandBackend=null`、`WORKER_BACKEND_OPT_IN_INVALID` 混用保护、`connection_info`/access window/撤权 | **生产** | 入口选择与后端装配 | **保留**；Worker 显式 opt-in 接入点留待 ROLLOUT，本批不改 |
| `src/bridge.cjs` | `runBridge` 的 `PUBLIC_ACK`/`assertPublicReady`/public deadline/tunnel 启停；`:91` 调 `start()` 不传 `commandBackend`，后端装配在 `src/server.cjs:412-413` 只传 `archiveDirectory` 与 `publicGuard` | **生产** | 长驻入口与两类公网入口 | **保留**；暂不接 Worker 后端，外网关闭与撤销证据由 ROLLOUT 单独核验 |

### W11 当前事实核对与文档/代码差异

按实际代码逐项核对用户要求的事实：

| 核对项 | 实际代码依据 | 结论 |
|---|---|---|
| 普通 `Jobs` 仍是默认后端 | `src/server.cjs:231-265` 的 `commandBackend=null` 与 `jobs = commandBackend \|\| new Jobs(...)`；`src/bridge.cjs:91` 调 `start()` 不传 `commandBackend`，`src/server.cjs:412-413` 调 `createApp` 也不传 | **成立** |
| `createNativeProduct` 是独立、显式、一次性实验工厂 | `src/worker-native-product.cjs:2,12-19` 的注释、`used` 门闩；`src/worker-native-startup.cjs:25-35` 的 `O_EXCL` | **成立** |
| Native 组合有本机实现与测试证据，真实生产接入与完整原生生命周期验收未完成 | 各批次本机回归记录；`deploymentReady=false`；`scripts/c3b-window-plan.cjs:83-84`；`docs/DUAL_AGENT_REVIEW_2026-10-15.md:1377-1388` | **成立** |
| `deploymentReady=false` 仍有效 | `src/` 下各 worker 模块显式 `false`；`scripts/rollout-design-review.cjs:53,64-66` | **成立** |
| 正式 `lb` 入口及两类公网入口尚未完成 Worker 后端接线 | `src/bridge.cjs:91` 与 `src/server.cjs:412-413` 均未传 `commandBackend`；`~/.config/systemd/user/localbridge.service` 的 `ExecStart=node src/bridge.cjs --funnel`（第十四批只读核查） | **成立** |
| 维护交接、结果恢复、异常退出能力存在不同保证边界 | `src/worker-product.cjs:102-111`（本机显式交接）、`src/jobs.cjs:110-140`（生产已确认结果恢复）、`src/worker-terminal.cjs:383-384` 与 `src/worker-systemd.cjs:333-334`（未核实/已提交未核实） | **成立**，见 W4/W5 |

**发现的文档与实际代码不一致，以及需明确标注的差异**（以实际代码为准）：

1. `### M-P2-NATIVE-01` 标题含「本机接线已交付并回归」，易被读成父里程碑已交付；实际 `deploymentReady=false`、无生产入口、完整三角色真实窗口未执行。原文保留，W1/W9 明确其状态仍为**未完成**。
2. `### 源码核查后的能力清单`（2026-10-22）与 `### 本轮任务与顺序` 中「正式命令跨MCP重启保活」「正式命令保活」属历史目标口径；实际 `src/command-recovery.cjs:10-15,26-29` 明确 `acrossOrdinaryServiceRestart=false`、`acrossExecutionOwnerRestart=false`、`acrossDeviceRestart=false`，且 `advisoryOnly=true` 不是授权。已在该两处加当前口径注记。
3. 顶部及各历史批次段中「跨 MCP 重启保活未实现/未交付」是当时的事实陈述，不等于当前产品目标；W4/W12 统一术语，不与新契约冲突。
4. `scripts/rollout-design-review.cjs` 的 `GATES`（`:24-30`）仍为旧四门槛，未包含 `M-P2-WORKER-CONTRACT-01`，且 `source: 'PROJECT_PLAN.md:1076,1082'` 一类固定行号会随本文档编辑偏移（第十一批、第十三批已登记）。**本批按授权边界未改脚本**，属已知工具/文档不一致，须后续单独授权处理。
5. 第十二批「默认策略仍为 v3 / 切 v5 需授权」已由第十三批更正注记推翻；实际 `src/worker-native-startup.cjs:38,41` 默认 v5/LIR1。本章不重复改写该历史快照。
6. 其他文档只读检查发现（**本批未改，仅列建议**）：`README.md:317,403`、`BEGINNER_GUIDE.md:26,270`、`docs/ARENA_QUICKSTART.md:63` 仍使用「正式保活 / 跨 MCP 重启保活」的历史表述，多为「未实现、不交付」的如实描述，但建议后续统一为「不在产品目标内 / 已确认结果恢复 / 显式维护交接」口径；`docs/DUAL_AGENT_REVIEW_2026-10-15.md:1370-1388` 的接入顺序与原生验收矩阵仍是旧目标下的设计，建议按 W9 重评。

### W12 术语统一、本批边界与未完成清单

| 术语 | 含义 | 不得混用为 |
|---|---|---|
| 维护交接 | 原 Worker/owner/`permit`/授权/`T` 有效时，MCP 子进程的受控显式替换 | 任意重启后的自动恢复、进程永生 |
| 结果恢复 | 已确认最终结果从归档读回 | 运行中进程或命令恢复 |
| 执行中断 | `JOB_INTERRUPTED`，无确认最终结果 | 命令重放、自动重试 |
| 未核实 | `unverified`，状态不确定，保留证据 | 失败完成或成功完成 |
| 原生验收 | 真实 unit/READY/终止/控制组证据 | 本机替身测试、隔离 lab 证据 |
| MCP 会话恢复 | 同一服务进程内重新 `initialize` 后按原 `jobId` 查询 | MCP 服务进程重启、Worker 进程重启、主机重启 |

**本批边界**：只改 `PROJECT_PLAN.md`；未改生产 `src`、测试、脚本、运行入口、配置/凭据；未改时间常量、51 秒窗口、`allowStop`；未安装/启停/删除真实 unit；未操作现有 12 小时 Funnel 公网窗口；未改 Cloudflare/Tailscale 配置；未执行完整 C3-B；未接入正式 Worker 后端；未改其他文档；未 `git add`/`commit`/`push` 或切换分支；未运行全仓测试或新增测试脚本。工作区中此前批次遗留的未提交修改完整保留。

**当前未完成（明确列出，不使用「基本完成」「只差接线」）**：

> **当前口径（2026-11-12，`M-P2-NATIVE-BOUND-IMPL-01`）**：下方 `M-P2-NATIVE-01` 条目中「51 秒失败收尾保证未证明」「研发方向待用户裁定」是**时点快照**，原文保留。用户已正式选择 `DEV-BOUND` 并批准 M1+M2；`M-P2-NATIVE-BOUND-IMPL-01` 已把 51 秒窗口下发到仅 Native 运行时路径，并以本机注入回归验证三种结论可在窗口内到达，结论为「可行（仅限本机工程验证）」。`M3`（真实 systemd 快速 GC 证据）与 `DEV-COLLECT` 仍暂缓，C1–C6 真实产品组合证据仍缺，两个 submitter 的 `--collect` 缺口未消除。`M-P2-NATIVE-01` 父里程碑**仍未完成**、`deploymentReady=false`、8 条硬约束不变。详见文档前部同名专章。`M-P2-NATIVE-GC-PREP-01` 已完成 M1/M2 收尾核对（纠正 `lease.json` 无时间字段等两处表述）并备妥 M3 真实 GC 方案；其后的 `M-P2-NATIVE-GC-REAL-01` 已获单独授权并完成一次隔离实机验收，结论 **PASS（附限制）**，可申请 `DEV-COLLECT` 最小生产改造方案但尚未提交、尚未实施。`deploymentReady=false` 与 `M-P2-NATIVE-01` 未完成状态不变。

- `M-P2-WORKER-CONTRACT-01` **已完成**：契约文档、`C1` 编号化回归、`C2` 分层语义对齐均已交付并回归；`C3`/`C4` 重评后判定不必改造。**剩余工作**：C 层 `WPC-ACC-C1..C6` 真实产品组合证据、ROLLOUT 实施与 P3；`deploymentReady=false` 仍有效，两类交接的统一编排仍待核实（契约 11.1）。
- `M-P2-NATIVE-01` 父里程碑**未完成**：新契约下的原生验收范围重评**已交付**（见文档前部 `## M-P2-NATIVE-01 验收范围重评（2026-11-11）` 专章：原六项逐项收窄、C 层证据等级规则、完成标准与 N4 选项定义）；真实 READY/准入、三角色身份、控制组排空与原生退出证明仍未取得完整产品组合证据。N4 方向性裁定**已记录**（A+C、拒绝 B，见 N8），`N4-D` 仅为当前临时冻结执行状态（维持未完成）；C 层取证结构与缺口已于 2026-11-12 梳理（见 `## M-P2-EVIDENCE-MAP-01` E2），**仍不构成验收方案批准**；该章 E2/E4/E5/E6 的四处事实判断已按 `M-P2-REVIEW-REPAIR-01` 与 `M-P2-DECISION-SYNC-01` 纠偏（见该章开头当前口径注记）。后续开发决策已由「物理不可能 / 规范锁死」调整为「真实产品组合证据缺失 + `--collect` 工程缺口 + 51 秒失败收尾保证未证明 + 正式入口未接」四类未闭环事项；研发方向 `DEV-COLLECT / DEV-BOUND / DEV-HOLD` **待用户裁定**，本批不代为选择、不启动实施。
- `M-P2-ROLLOUT-01` 实施未授权：普通 `lb` 启停与 Cloudflare/Funnel 两类入口均未接 Worker 后端；真实 ChatGPT/Arena 长 job 交接/恢复、错误后查询、到期/撤销与外网关闭核对未做。
- 「任意 MCP 重启保活」已不再作为产品目标；**已确认结果恢复**与**显式维护交接**仍需在新契约下完成产品级验收，不得据本机替身结果标为生产可用。
- `deploymentReady=false` 仍有效；当前存在外部既有公网窗口，任何停止、重启、撤销或依赖窗口的验收须单独授权。

## 2026-10-22 当前主线：完善LocalBridge自身，停止推进验收工程业务开发

> **本标题为 2026-10-22 当时的历史主线原文。** 2026-11-11 起的当前主线为 `M-P2-WORKER-DECISION-01` 所定的「Worker 产品语义重构 → `M-P2-WORKER-CONTRACT-01` 生命周期契约」，见文档前部同名章节；下方原文保留，「只推进本仓库 LocalBridge 自身、不把外部验收工程业务当作本项目待办」这一约束继续有效。

Owner明确纠正：继续完善的是本仓库LocalBridge MCP，不能把外部视觉工程的Host测试和业务研发当作本项目待办。此前C2真实工程只用于验证MCP完整开发链；C2-D旁支已停止，本轮不再修改`/home/cat/Projs/yolo/`。下方保留历史事实，不将其Python/CTest数量计入LocalBridge质量基线。

**2026-11-07 前一步：M-P2-INTEGRATION-01已完成两条本机生命周期验收与诊断闭环。** 新增固定参数CLI及10场景矩阵，区分收件/终止、成功登记/预期拒绝，核对实际禁止admit与动作标志，有界清理自身子进程。登记失败新增可选operation与安全角色时序，已复现两种socket-stat/MISSING前因，但历史v5同型失败根因仍待确认。统一60/61（保留显式v3已知身份竞争拒绝），最终新模块15/15、实际CLI两路径2/2及静态通过，不拼成全仓全绿。下一完整M-P2-STABILITY-01核查正常v5登记失败；原门禁/期限、普通MCP/Jobs保持，未真实服务/公网或Git提交，正式跨MCP重启保活未实现。

**2026-11-07 前一步：M-P2-PUB-01已按明确授权完成本机E2配对发布屏障与异常关闭。** 双prepare确认后才写claim/lease/ledger，双finish完整核验后才通知及执行；共同≤5秒并守原执行截止，单请求≤1秒。修复受保护发布窗口内不完整JSON触发误关及JSON空值/未知FIFO租约边界，丢ACK/冲突/失败保留证据、无重试或解锁。最终四文件123/123，exit0，487.215秒，静态通过；首批失败记录见下方。仅本机原型，普通MCP/Jobs、真实服务/公网/linger保持，正式跨MCP重启保活未实现，未Git提交。下一完整批次为M-P2-INTEGRATION-01本机生命周期验收入口及诊断汇总。

**2026-11-07 前一步：M-P2-EXEC-03已交付发布窗口确定性复现、失败证据串联与回归，发布稳定性修复待具体评审。** 真实O_EXCL创建lease与写JSON之间，原guard轮询空/截断JSON会报LEASE/JSON并关闭，owner随后在notify前因guard退出返回IDENTITY_CHANGED；两种交错均无通知/停止、原lease保留。新增固定安全角色报告、可选owner failure摘要与只读观察关联，日志失败不绕过清理；原发布/拒绝/权限/截止保持。相关四文件90/90，静态通过；符合预期的拒绝不是缺陷已修复。下一完整M-P2-PUB-01方案为原两角色共同进入≤5秒且≤原执行截止的发布屏障，写完后完整核验才恢复；改变生命周期及立即拒绝语义，须按既有要求具体批准后实施。未启停真实服务、开公网或Git提交，正式跨MCP重启保活仍未实现。

**2026-11-07 前一步：M-P2-EXEC-02已交付终止结果只读诊断与独立进程集成验收。** 新增原owner摘要锚点与只读观察API，区分未执行/部分执行/关闭或释放不确定/已记录关闭、owner退出或换boot、未知租约及记录缺失/篡改；不重建许可、不操作或解锁。首批58/70，修复本批摘要顺序缺陷后42/42，补异常字段一次取值保护后最终43/43；原READY负例一次复核1/1但首批原因未确认，不报全仓全绿。静态通过，原终止模块与MCP/Jobs保持。下一完整批次M-P2-EXEC-03聚焦终止发布一致性与失败证据，先复现READY前拒绝；不放宽原权限/期限，不启停真实服务、公网或Git提交，正式跨MCP重启保活仍未实现。

**2026-11-06 前一步：M-P2-EXEC-01已按八项授权完成默认关闭的本机终止闭环。** 新增独立原owner内存许可、原controller/guard私有接入、模拟notify与READY独立观察、controller→worker停止/已退出观察、持久结果、外部guard退出及释放后完成记录；撤权仅允许预授权终止，不开放新任务。普通manager/registering、MCP/Jobs、默认v5和原截止保持。首批相关138/140，修复两项后新模块31/31，追加真实私有RPC丢确认1/1，静态通过；计数分次不拼全量。没有真实READY/服务/公网或Git提交，正式跨MCP重启保活仍未实现。下一完整批次M-P2-EXEC-02建议完善终止结果只读诊断与隔离集成验收，不重建许可、不自动接管或清理未知租约。

**2026-11-06 前一步：M-P2-EVENT-02已完成E2设计审查与既有模型离线核查。** 运行时仍只实现E1收件；本批不改变门禁。已核实普通manager拒绝registering动作、E1 scope在原T关闭、READY回调不等于原生确认、模型kept不能证明终止成功。扩展既有owner-review为17场景，固定通知/执行失败、晚到/超时及两项证据反例，修正“E1未授权”的陈旧报告措辞。五文件统一62/62、离线17/17、静态通过；src/保持。下一完整实施提案M-P2-EXEC-01见现有评审文档八项方案：仅本机替身下的原owner专用终止许可与关闭闭环，默认关闭，真实READY/服务/公网和正式跨重启保活仍未交付，具体生命周期/终止授权变更待单独批准。未Git提交。

**2026-11-06 前一步：M-P2-REG-02已按明确授权完成本机启动组合默认v5及兼容验证。** 只将`createNativeStartup`省略/undefined策略时选用现有v5/LIR1；显式v3/v4、独立工厂/常量、普通MCP/Jobs保持。两角色请求v5、登记/commit v3及原owner/context/截止绑定已验证；保留旧策略用例，没有用切换测试消除拒绝。统一八文件337/341（两项显式v3账本竞争、两项新增测试结构断言错误）；修正测试后启动整文件18/18，实际三策略六链路6/6，静态通过，分次结果不拼成全绿。E1仍只确认收到，不执行/READY/admit；正式跨重启保活未实现。下一批次建议M-P2-EVENT-02先完成E2执行许可与关闭顺序的可审查设计，具体门禁变更另行评审；不追加reader版本或扩大恢复次数。未启停真实服务、开公网或Git提交。

**2026-11-05 前一步：M-P2-REG-01交付正常窗口竞争的确定性复现、启动诊断修复及登记→E1→关闭检查工具；默认v3稳定性仍待策略评审。** 真实文件交错60项符合既有策略，证明合法原子替换也会触发v3身份拒绝；v4只覆盖state、v5覆盖state与ledger的现有有界复核。六次实际本机完整链路6/6，但不能销掉确定性竞争；未发现可安全删除的重复状态发布。首批相关320/323，最终新增/相关三文件44/44、三项失败场景一次复核3/3、静态通过，未拼成全量全绿。新增安全登记摘要贯穿native启动返回与私有结果，字段读取一次再过滤；默认、预算和门禁保持。下一M-P2-REG-02拟仅将native启动组合默认选现有v5，具体方案见下方，须按既有要求先确认；没有实施默认切换、真实unit、公网或Git提交。

**2026-11-05 前一步：M-P2-EVENT-01已按明确授权交付E1本机私有事件通道与持久回执；正常登记竞争仍未闭环。** 原owner与原guard的身份/期限核验、固定Unix通信、一事件回执、幂等、丢ACK只读查询和异常关闭贯通；收到不执行、不READY、不admit，普通MCP/Jobs和默认v3/v4/v5保持。最终六文件统一124/125，唯一失败在进入E1前被旧v3登记的STATE_FILE/NAMED/IDENTITY拒绝；同一最终源码的该场景一次定向1/1、静态通过，但不能写整体全绿。下一完整批次M-P2-REG-01先解决正常登记发布与E1组合稳定性，不再扩增reader协议；E2执行及正式跨重启保活仍未实现。未启停真实服务、开公网或Git提交。

**2026-11-05 前一步：M-P2-OWNER-01完成现有owner/guard模型审计、引用一致性修复、离线验收矩阵与原生事件通道设计。** 三个修改前失败场景已固定复现，owner bridge现保存独立代身份和请求快照；四个新增回归、八文件统一139/139及静态通过。新增离线CLI的10个模型场景通过，原生传输/真实READY/服务动作/admission/退出验证/deployment仍false。该批次完成的是已授权模型与可审查设计，正式命令跨MCP重启保活仍未实现。下一完整批次为M-P2-EVENT-01/E1私有投递与回执闭环；原方案明确“未批准前不实现”，须先确认下方具体范围，不能靠普通“继续”扩大生命周期权限。未启停服务、开放公网或Git提交。

**2026-11-05 前一步：M-PERF-03完成新鲜proc读取模块、热点接入和统一回归；时延改善但跨策略500ms仍非稳定保证。** 最终十三文件394/394、登记整文件135/135、静态检查通过；两个历史严格500ms用例本次通过，原检查数/顺序/额度未放宽。最终CLI采样正常3/3、短窗双ACK1/3，基线正常3/3、短窗双ACK3/3；两组到期关闭均3/3，不能因整体测试绿而隐去观察性失败。新适配器每次重新打开/读到EOF/关闭，不缓存身份；新增可复现公开I/O对照工具。未启停服务、开公网或Git提交。下一主批次回到P2 owner/guard运行通道闭环，先核对既有A8授权并形成具体设计，不继续扩增reader/控制协议版本。

**2026-11-05 前一步：M-PERF-02已交付成本细分、元数据缓冲分配优化与统一回归；原500ms时延验收仍未达标。** 最终核心九文件337/337；原登记链路定向16/18，两个历史500ms严格用例在第二角色ACK前失败，保留原断言，不报全绿。正常登记、默认观察顺序、错误收尾和原共享恢复预算通过；实际CLI采样/基线各正常3/3、短窗完整握手0/3而截止关闭3/3。新增boot/stat/status分类，快照v2兼容旧v1；没有缓存身份或减少检查。未接普通MCP/Jobs、启停服务或开放公网；下一批次M-PERF-03聚焦新鲜proc读取实现与预算收敛，不增加控制协议或恢复额度。

**2026-11-05 前一步：完成批次 Milestone M-PERF-01「登记性能诊断闭环」（合并原C3-A45及采样、接口整合、汇总、CLI、资源回收和验证任务）。已提供可直接运行的本机工具`node scripts/registration-profile.cjs`，支持v3/v4/v5、短/正常窗口、基线及两种替身层级；真实Node/Unix RPC采样和固定分类报告贯通。十文件相关回归322/322，最终新模块23/23；旧流程定向9/10，唯一失败仍为历史500ms严格握手，未改其断言。CLI采样/基线各6场景完成，两组正常登记各3/3、短窗均未取得完整握手，截止关闭不冒称登记成功。生产src/、普通MCP/Jobs、服务及公网未改变。下一批次为M-PERF-02核验I/O成本优化与原期限验收，不再按单个微任务交付。**

**2026-10-30 前一步：C3-A44完成三策略短窗口对照与拒绝日志写入修复。已复现默认stderr关闭会让诊断写入触发异步未处理错误、子进程exit1且未到清理标记；现消费fd写入失败，新增4项回归。相关八文件302/302（51.896秒）及静态检查通过，但两组窗口对照为7/8、6/8，原500ms握手仍失败，不能报整体全绿。三策略正常登记共6/6；短窗口观测的两ACK仅3/6，截止关闭检查不等于握手通过。下一C3-A45仅本机进一步细分paused核验成本，不放宽期限、额度或权限。未启停服务、开公网或改普通MCP/Jobs。**

**2026-10-30 前一步：C3-A43已按owner具体授权完成仅本机显式v5/LIR1接入，相关15文件519/519（616.949秒）及静态检查通过，fail/cancelled/skipped均0；源码与测试前后摘要一致。控制请求5与登记/证明3贯穿真实Node子角色、私有RPC及替身manager，默认v3、原v4含义保持；新增reader能力及共享budget私有匹配。未接普通MCP/Jobs、不启停真实unit、不公开、不改业务/QA/账号/linger，正式跨MCP重启保活仍未交付。最终结果见下方C3-A43。**

**2026-10-30 前一步：C3-A42完成实际角色的PR2/LIR1显式策略与证明绑定评审方案，并补两项旧格式能力注入拒绝测试。格式组8/8（0.370秒）、相关六文件264/264（20.216秒）及静态检查通过。候选控制请求v5/登记与证明v3尚未实现；本次仅测试与文档，无生产src变化。方案包含reader能力/共享budget与策略匹配检查，当前普通v3/v4不选择账本复核。C3-A43实际子角色接入超出此前reader授权，须具体确认后实施；不启停服务、不公开，也不宣称跨MCP重启保活上线。**

**2026-10-30 前一步：C3-A41按owner明确授权完成默认关闭的LIR1本机reader原型。新增61项用例，最终ledger/state/诊断/boundary四文件248/248（21.316秒）、原v3/v4实际子角色兼容17/17（80.386秒）、静态及实际运行树只读预检通过。显式true且持有同registry真实共享budget时，限定身份错位可多核实原fd一次，再使用原ledger重开额度；原state/ledger各一次重开、state16上限及原截止保持。普通v3/v4 gate不选择此选项，普通MCP/Jobs未启用；两真实服务均inactive/MainPID0，未启停或公开。下一步先设计实际角色的显式策略/证明绑定，不静默启用旧策略，也不宣称正式跨重启保活交付。**

**2026-10-30 前一步：C3-A40完成限定账本复核的具体评审方案与4项实际文件操作负例，未实现或开启恢复。新增4/4（1.476秒）、相关四文件187/187（17.406秒）、npm run check及静态/diff检查通过。当前新旧gate与生产src均未改；MCP/daemon只读检查均inactive/MainPID0。C3-A41本机reader原型须在本节明确边界获确认后实施，原500ms和历史登记拒绝仍未解决。**

**2026-10-30 前一步：C3-A39完成账本拒绝诊断与受控复现，修复测试清理ESRCH竞态；代码/测试于10月29日完成，今日核验持久证据并收尾。新增39项诊断及交错用例通过，另新增清理用例并取得staged全文件22/22。登记重点组53/55（两项原500ms超时）；扩展十文件254/256（旧模式状态身份拒绝及已修复的清理错误），不记为全绿。原子发布触发账本NAMED/CURRENT身份拒绝的机制已复现，但历史每次失败仍不能回溯定因。恢复规则、默认v3/v4、普通Jobs未改；当前真实MCP/daemon均inactive/MainPID0，未恢复或公开。下一步先评审限定账本复核方案。**

**2026-10-29 前一步：C3-A38完成显式v4的受限并行读取与8项针对性回归，默认v3保持原串行检查及提前拒绝。最终登记重点组50/51（179.639秒），唯一失败为原500ms握手超时；相关九文件210/210（147.219秒）、静态检查与实际运行树只读权限预检通过。未根治短窗口或正常登记的偶发拒绝，不宣称全量通过。原服务failed/MainPID0、daemon PID10753 active、Linger=no及无相关监听保持；未启停真实unit或开放公网。详细中途失败、收窄决定、证据与下一优先项见C3-A38。**

**2026-10-29 前一步：C3-A37已按授权实现本机显式v4/IR1登记链路，默认v3旧策略保留；新记录及证明绑定同一操作和两份角色请求。新模式定向33/33（110.990秒）通过，含真实子角色正常发布的旧/新对照、混合策略拒绝、证明降级/改写、owner崩溃、撤权/角色退出与期限关闭。第一次相关组未取得完整汇总，保留中断日志和两项原500ms到期，不记整组通过；补跑九文件210/210（127.415秒）、门禁与格式13/13（1.924秒）通过，实际运行树只读权限预检通过；最初新增源文件664导致公网门禁拒绝的事实已补记，当前644，未恢复failed服务。普通MCP/Jobs、真实unit与公网未接入；新功能仍是本机原型，不是正式命令跨重启保活上线。** 各旧轮次结果仅代表对应历史。

**C3-A10最新增量：** 已完成共享原生策略生成与显式分阶段guard属性核验；最终验证记录见下方C3-A10。实际native start/通知发送及原生验收尚未交付。

**C3-A11最新增量：** 已实现S原始时钟锚点与native激活时间只读核验，保持清理路径独立；最终结果见C3-A11。实际启动提交、READY发送和正式后端切换仍未交付。

**C3-A12最新增量：** 已实现worker专用的固定提交原型、私有一次性启动入口及实际沙箱RPC验证。完整native driver与guard/controller入口尚未交付；最终证据见C3-A12。

### 源码核查后的能力清单

| 能力 | 当前实现与边界 |
|---|---|
| MCP连接与工具发现 | Streamable HTTP、每工作区token、动态工具注册、会话上限/空闲回收、Origin拒绝、SDK兼容回归；ChatGPT/Arena均有历史真实测试，不能代替未来客户端版本验收。 |
| 文件管理 | 目录/搜索/分页UTF-8读取、SHA版本写入与精确补丁、冲突诊断、BOM/CRLF保真；文件工具受路径/保护名限制。专用删除/重命名工具未提供，可由明确授权的命令完成。 |
| Shell与开发流程 | commands开关、shell=false强制bubblewrap、shell=true宿主Bash；异步jobId、等待/查询/取消、超时/进程组回收。编译/测试使用现有Shell和项目工具链，无专用编译器调度平台。 |
| Git | 专用工具仅status/diff只读；明确授权的Git写操作可由Shell运行，不等于提供远端凭据管理或自动提交策略。 |
| 多步骤与任务接续 | 同工作区跨MCP会话查询原作业；PROJECT_PLAN使用文件工具安全更新。受限结果归档可跨服务重启读取已确认结果，不能恢复运行中进程或自动重放。 |
| 固定入口与本机管理 | Quick/Named/Funnel适配、lb状态/取址/停止/急停；合成只读及单工程限时Funnel已实测。受管Coding控制器本机集成已完成，日常业务常驻切换/最后登录存活仍未实施。 |
| Agent错误恢复 | 严格参数、成功/错误公告schema、领域码/恢复建议/requestId、输出分页/截断语义；平台可能附加INVALID_ARGUMENT，不能宣称消除了客户端包装。 |
| 辅助能力 | 只读Skills指引；可选X11/AT-SPI桌面控制已实现，但不是当前Coding主线。 |
| 仅草稿/原型 | `device.cjs`、`tasks.cjs`未在server注册；worker已有显式本机MCP适配、维护交接验收、worker-plan部署评审、C2协调器、C3-A1独立只读worker-guard-plan、C3-A2注入manager的独立执行守卫原型及A4登记/A5 v2事件适配、A6受限原生systemd适配代码及A7短窗口启动编排；普通start/bridge/lb仍使用进程内Jobs，真实unit验收/自动守卫未接入。存在源文件不等于已交付生产能力。 |
| 尚未实现/保证 | 正式命令跨MCP重启保活、无人值守持续Agent、独立执行账号/严格跨项目读取隔离、任意设备/服务的受限管理、内置SSH连接管理、自动PROJECT_PLAN任务调度；需要范围/架构评审。 |

> **当前口径（2026-11-11，`M-P2-WORKER-DECISION-01` W4/W12）**：上表「尚未实现/保证」行中的「正式命令跨MCP重启保活」是 2026-10-22 的**历史目标**表述，现已停用为当前产品目标。当前承诺是「显式维护交接 + 已确认结果归档 + 严格失败关闭」：`src/command-recovery.cjs` 的 `acrossMcpSessions=true` 仅指**同一服务进程内**的 MCP 会话断开/重新初始化，不等同于「MCP 服务进程重启」；后者与执行方重启、主机重启均为 `false`。表内其余事实与实际代码一致，原文保留。

**部署状态与功能状态分开：** 本轮只读查询实际普通MCP、私有daemon均loaded/inactive/MainPID0、static，6793/18793/18794无监听，Linger=no；没有启动或公开它们。已有功能不等于当前在线，历史记录中的active/PID仅是当时快照。

### 本轮任务与顺序

> **当前口径（2026-11-11，`M-P2-WORKER-DECISION-01` W9）**：本节是 2026-10-22 的历史任务顺序原文。第 3 项 P2「正式命令保活」及其下方「跨MCP重启保活」等表述均为**当时的历史目标**；当前 Worker 主线已改为「显式维护交接 + 已确认结果归档 + 严格失败关闭」，下一批为 `M-P2-WORKER-CONTRACT-01`，之后重评 `M-P2-NATIVE-01`、再谈 `M-P2-ROLLOUT-01`。P3 仍排在 P2 必要门槛之后，不提前。原文保留用于追溯。

1. **P0（前轮已完成）：Agent可见的会话入口截止提示。** 修改前截止主要在本机CLI/控制器，connection_info/workspace_info与命令响应没有时间预算，Agent可能临近到期仍开始长任务。现已新增只读accessWindow快照、临近关闭指引、正式schema与SDK回归；普通桥接期限、只读试验和Coding预留收尾时间正确传递。仅信息提示，不自动续期、改权限或改变停止规则。
2. **P1（本轮已完成本机开发）：日常入口操作体验。** 在现有lb/受管Coding基础上增加coding-check/start/status/url/stop，简化单工程预检、启动执行单、接续和维护/回退。启动复用原受管控制器、新鲜摘要、绝对截止和本机PUBLIC确认；不主动执行daemon恢复、不延长30分钟上限。本机回归362/362通过；新入口的真实公开使用尚未执行，不重复扩展验收工程。
3. **P2（A/B、C1/C2与C3-A1/A2、A3评审、A4登记、A5事件适配、A6原生driver及A7短窗口编排已完成，owner运行时/真实验收待推进）：正式命令保活。** A2补独立守卫消费私有事件、复核当前授权、核查旧回执和接续原jobId，失败保留未核实状态。真实控制组/停止manager仍缺：协作租约不能把systemctl查询/停止变成原子动作。A3实机只读接口核验确认固定名停止没有InvocationID条件；推荐先做每运行实例独立临时unit的v2离线原型，保留v1兼容且不复制工程。owner已确认，A4完成v2实例登记/注入manager及本机MCP接续；A5已增加显式v2事件适配并完成真实本机MCP停止矩阵；A6新增受限原生driver代码与替身回归，默认禁止实际stop；A7已补短窗口启动顺序/就绪门禁/失败回收与本机MCP集成；长窗口事件守卫及owner通道、原生启动driver仍待完成，再按具体维护方案验收真实unit。保留v1/Jobs，不将适配代码当作生产已接入。C3-B真实unit仍另需具体维护授权，不直接部署当前原型。普通start/bridge/lb仍用进程内Jobs，不把本机替身验证宣传为正式保活。
4. **P3：按真实反馈补设备只读观测与任务记录体验。** 先定义有用字段与权限/隐私边界，再决定是否注册已有草稿；不以增加工具数量为目标。独立身份/硬隔离、硬件管理、长期无人值守不自动实施。

### P0实现与验证结果（前轮记录）

- 新增`src/access-window.cjs`，在connection_info/workspace_info/run/get/list/cancel成功响应中附加实时快照：observedAt、expiresAt、remainingSeconds、state、endingSoon、advisoryOnly和恢复指引。取服务计划关闭、工作区到期和固定guard截止中已知最早值；五分钟内提示先保存计划、已确认结果与原jobId。未知值明确null/unknown，不冒称无限可用。
- `src/server.cjs`只装饰当前响应，`src/tool-schemas.cjs`声明兼容的可选字段，原始错误语义保持；归档不写倒计时，历史作业查询也按当前入口重算。`src/bridge.cjs`把既有绝对期限提供给MCP，沿用原定时器起点/期限；`scripts/coding-trial.cjs`把既有预留收尾后的计划关闭时间传入。`src/agent.cjs`补保存/接续指引，不自动写文件或续期，命令超时600秒上限、撤权与停止语义保持。
- 新增`test/access-window.test.cjs`7项回归，扩展原bridge/Coding用例核对截止传递和收尾预留；`package.json`加入新模块语法检查。README、BEGINNER_GUIDE、共用客户端指南与命令文档同步说明能力和部署边界。

| 实际验证 | 结果 | 证据范围 |
|---|---|---|
| 修改前新增SDK回归 | 1失败：Agent cannot see the server deadline | 本机真实loopback与工具发现，确认缺口 |
| 新模块/bridge/Coding针对性回归 | 22/22，exit0 | 单元、本机SDK和生命周期；隧道为替身 |
| `npm run check` | exit0 | JS/Bash静态检查 |
| `nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` | **349/349，fail/cancelled/skipped均0，exit0，313.12秒** | LocalBridge全量串行回归，不含外部工程Python/CTest |
| 差异/语法检查 | 通过 | `git diff --check`与新增测试文件node --check |

测试前设备负载约0.86、可用内存约6.3GiB、板载温度33–34°C；仅使用自己创建的小型临时fixture、私有归档和随机loopback端口，未开放公网或启停真实服务。新字段尚未在ChatGPT/Arena网页新实例验证；历史Funnel成功不冒充新功能网页验收。旧运行实例/元数据缓存可能没有字段，应在后续正常维护/授权验收时更新，不为本轮代码测试恢复或发布服务。

私有证据：`development-checks/agent-access-window-e78f6e9d-0e33-49e6-ac04-64b3fab25ac2/`，目录700/文件600；targeted-summary保存已审阅的红/绿测试摘要，full-tests.log/json保存全量原始输出、命令/退出码/耗时，summary记录源码摘要与核验。先前342/342为历史基线，P0基线349/349；之后的P1进度见下节。P2/P3及所有外部工程业务开发不在该轮实施范围。

### P1完成记录：单工程预检、启动与接续CLI（2026-10-22，仅本机）

- coding-check仅只读预检：显式root/origin，分钟数转换为单个绝对截止，返回可复查范围、原截止、新鲜摘要、启动命令及通用Agent接续提示。daemon未就绪、存在控制登记或配置不明时明确拒绝，不自动修服务/删残留。
- coding-start保留root/origin/until/expect-review参数，启动前及确认后重新核查；只接受本机PUBLIC确认，按原buildCodingPlan用参数数组提交同一受限临时unit。只复用现有guard/权限/归属/回收规则，不安装持久unit或开启linger。
- coding-url只取当前已核验Coding入口，窗口结束时拒绝，不回退普通业务地址；coding-stop只关闭Coding窗口，普通stop/panic保持原含义。状态显示选定根和原截止，接续依赖PROJECT_PLAN及原jobId，不自动重放。
- 本轮只在LocalBridge仓库开发；用替身验证启动提交、取消/摘要过期/超时和参数安全，并复用真实loopback控制通道回归。不得把systemd/Funnel替身写成实网部署证据。P2正式worker接入仍须架构评审。

**实际代码：** 新增`scripts/coding-session.cjs`复用checkCodingFunnel/buildCodingPlan；在lb路由5个Coding命令，不新增MCP工具或权限配置。check只接受显式root/origin、固定私有CLI/socket，`--minutes`默认30/范围2–30或显式--until，start只接受原--until/--expect-review。未知/重复/冲突参数、含凭据的origin、另选state拒绝。PUBLIC前后重新预检；取消、摘要变化、新控制登记或准备时间不足都不提交unit，启动器用argv而非Shell解释输入，保留原期限/依赖/KillMode/无重启属性。新helper加入review源码摘要和npm语法检查。

**接续与收尾：** coding-status报告阶段、root、原until，不显示bearer；不存在登记时明确inactive，控制读取失败不伪装成未运行。coding-url只读自己的已核验offer，关闭后报URL_NOT_READY、不回退普通入口。coding-stop经原私有控制通道等待清理，只处理Coding，不调用普通服务或daemon；普通stop/panic保留兼容。check返回通用agentPrompt，任务/修改范围仍须用户给出，不指定视觉工程任务、不自动分配工程。最新version、accessWindow、计划与同jobId规则沿用。CLI保持前台等待临时unit，不承诺关终端就完成安全收尾。

| 实际验证 | 结果 | 类型/限制 |
|---|---|---|
| 修改前新增coding-status回归 | 1失败，unknown command coding-status | 实际本机CLI，缺口证据为会话输出/摘要 |
| 新CLI独立回归 | 12/12 | 参数、确认取消、前后摘要、过期、新登记、退出码、安全引号与普通服务隔离 |
| CLI/Funnel/lb针对性 | 36/36，87.21秒，exit0 | 含真实loopback/Unix通道；Funnel和启动提交为替身 |
| `npm run check`、新增测试语法、`git diff --check` | 通过 | 静态/差异检查 |
| `nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` | **362/362，fail/cancelled/skipped均0，358.74秒，exit0** | LocalBridge串行全量，源码前后摘要一致 |
| 实机只读`lb coding-check` | 预期拒绝DEPENDENCY_MANAGED_POLICY_UNVERIFIED，无startCommand | 已停daemon未被启动；普通配置和两unit状态前后不变；自身小型空fixture已清理 |

全量回归包含单独的原型worker测试，不代表已接入正式MCP。新窗口公开、真实systemd-run提交、网页客户端及日常常驻均未在本轮验收；保留此前实网证据，不冒充新入口验收。设备预检负载1.02、可用内存约5.7GiB、SoC约33°C；nice=10串行，仅小型私有fixture与loopback。实际普通MCP/私有daemon均inactive/MainPID0，未恢复或停止它们、修改业务配置/linger或外部工程。本轮未Git提交，既有改动保留。

README、BEGINNER_GUIDE第5节、BRIDGE_SERVICE和共用客户端指南已补齐预检→手动复制审查命令→PUBLIC启动→另一私人终端取址→原jobId/计划接续→coding-stop/外网关闭核验。私有证据`development-checks/daily-coding-c2039fd9-7b44-4647-9434-dd6f760df3e8/`（700/600）：targeted-summary、完整full-tests.log/json、source-before、actual-readonly-preflight及summary。362/362为最新LocalBridge基线，349/349为前轮历史。

**下一项P2：** 候选执行顺序及维护/stop/panic/到期/撤权、runtime与控制组边界已补入`docs/DUAL_AGENT_REVIEW_2026-10-15.md`的“架构评审与尚未接入生产的范围”。建议先独立临时配置中的命令后端契约/维护交接测试，默认正式MCP仍用进程内Jobs；真正接入与控制组/停止语义变更先讨论。本轮只完成设计记录，没有导入原型到server、创建worker服务或改变停止语义。P3仍在P2之后，不抢先增加设备/任务工具。

### P2-A完成记录（2026-10-22）：原型RPC契约核查，不接入正式MCP

修改前核查src/worker-prototype.cjs确认：WorkerClient只传递code/details，丢失worker实际返回的category/recovery/retryable/requestId；request.setTimeout只限制无数据等待，无法给持续分块响应提供总时限。已在原先获准的本机原型范围修复这两点，并补同jobId/归档契约与“命令已接收但响应丢失后原作业只运行一次”验证。只操作独立小型fixture/私有Unix socket，正式server/bridge/lb停止语义和在线配置保持。

本轮实际变更已限制为原型客户端与新增`test/worker-contract.test.cjs`：保留领域恢复字段和worker实际requestId；增加统一settle/清理与最多15秒总请求预算（本机客户端可缩短，不是远程任务参数）；未获业务结果的HTTP失败/断线/损坏/超大响应对run/cancel/stop保留uncertain=true，不自动重试或取消作业。新增7项覆盖真实JOB_NOT_FOUND审计关联、四种命令成功结构及实际exit3、持续响应总超时、损坏/超限、HTTP503、丢失run响应后同作业一次执行、预算参数限制。新的关联字段是worker RPC级，不冒充MCP requestId。

| 实际验证 | 结果 | 范围 |
|---|---|---|
| 修改前新增领域错误回归 | 1失败，category为undefined而非job | 真实本机worker RPC，证据为会话输出/摘要 |
| `nice -n 10 node --test --test-concurrency=1 test/worker-contract.test.cjs test/worker-prototype.test.cjs` | **14/14，exit0，9.06秒** | 原型新旧回归，真实沙箱/Unix RPC；故障代理是测试fixture |
| `npm run check`、新测试语法、`git diff --check` | 通过 | 静态和差异 |
| `nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` | **369/369，fail/cancelled/skipped均0，exit0，340.33秒** | LocalBridge全量串行，源码前后摘要一致 |

丢响应验证由测试代理把run原样转发给真实临时worker，收到其接受结果后丢弃回复；新客户端list/get查回同jobId、退出0和已归档输出，计数文件仅一个x。不是模拟一个“成功结果”，也没有为了查询再次提交命令。旧原型另有独立控制器进程退出测试；这些都不等于真实systemd控制组或正式MCP重启保活。请求总超时只结束本机查询，不终止/重跑worker命令，原600秒命令上限保持。

设备预检负载0.24、可用内存约5.8GiB、SoC33–34°C；nice=10串行，不并发压测。普通MCP/私有daemon保持inactive/MainPID0，未启动公网、真实服务、业务worker或改账号/权限/linger，外部工程未修改。所有新写入位于本仓库和自己创建的临时fixture/私有证据，fixture已按测试收尾清理。既有Git改动保留，未自动提交。

私有证据`development-checks/worker-contract-e49ae2a8-03ed-4647-8255-0ce1f6c6aaeb/`（700/600）含targeted-summary、source-before、full-tests.log/json及summary；369/369为P2-A当轮LocalBridge基线，362/362是P1历史；更新基线见下方P2-B。README、BEGINNER_GUIDE、COMMANDS和双Agent核查记录同步说明原型边界与后续接入范围。

P2-A结束时，正式命令后端/服务控制组接入尚未授权；当时先把维护交接、普通停止、worker缺席/异常及到期/撤权的候选行为写成可评审执行单。原型契约测试不等于正式MCP重启保活验收。P3不抢先实施。

**P2-B原评审范围（owner随后要求执行下一项，本轮据此实施）：** 仅独立临时配置/loopback中的可选MCP→worker适配与维护交接回归；默认正式入口仍为进程内Jobs，不安装/启动真实unit、不接业务配置/公网/设备、不改原lb stop/panic/期限/linger。worker私有身份/原截止核对、MCP与worker关联字段、普通关闭和显式维护交接必须区分。详细执行单见`docs/DUAL_AGENT_REVIEW_2026-10-15.md`的“P2-B具体执行范围”。这是新命令后端与维护语义，已先给出具体范围再由owner要求执行；不扩展成正式入口切换授权。P2-C真实控制组/部署仍留后续单独评审。

### P2-B完成记录（2026-10-22至23，仅本机）

**目标与边界：** 按owner“执行下一项”继续已列明的P2-B范围；只完善LocalBridge，未修改外部视觉工程、业务/QA权限、公网或真实unit。新增显式代码注入的后端与独立自验脚本，不提供环境变量/远程工具切换后端；普通start/bridge/lb默认仍为进程内Jobs。真实服务安装、不同systemd控制组、维护/stop/panic联动属于P2-C，尚未交付。

**实际修改：**

- `src/worker-mcp.cjs`：附着到事先创建的私有worker，不自动启动/替换它；核对700目录、600 socket、inode、owner、单工作区id/root/token、root inode、worker运行实例、PID+bootId+启动tick及原截止。复用run/get/list/cancel接口、沙箱、600秒命令上限与现有归档。
- 外层仅接受最多30分钟的绝对until，可带收尾预留。worker的独立截止必须已经早于或等于until减预留；不满足直接拒绝，**不自动编辑授权/续期**。这样控制器不在线时，也不会把执行期限延长到更晚的worker截止。
- `src/server.cjs`提供受类型验证的显式后端注入，隔离包装器只监听随机loopback端口；正式启动入口不传该参数。工具名称/参数兼容，`allowUnsandboxed`仍被忽略，命令执行结果与真正工具错误保持区别。
- `connection_info`仅在原型实例增加commandPersistence=worker-prototype和commandBackend；MCP runtime与worker runtime分别记录，job.sourceRuntimeInstanceId属于执行worker。归档的processSurvivesRestart=false指执行进程所有者重启仍不保活，不与显式控制器交接混淆；补Schema与Agent指引。
- 原型worker info补私有绑定/进程身份与归档参数；独立250ms看门狗在无控制器时也检测截止、撤权、root目录替换及权限变化。正常关闭等待真实作业终态后写600权限的worker-stopped.json；适配器同时核对该回执和原进程退出。仅收到stop ACK不算成功，最多1秒停止请求加6秒核实后返回WORKER_STOP_UNVERIFIED，不盲目重试。
- 显式本机maintenanceHandoff与普通stop/panic/SIGTERM分开；handoff失败转普通关闭，不猜网络失败为维护授权。MCP错误保留领域恢复字段；error.requestId继续用于MCP审计，error.details.workerRpcRequestId另用于worker审计。丢回复后查原jobId，不重提命令。
- `scripts/worker-mcp-check.cjs`与`test/fixtures/worker-mcp-controller.cjs`：两个实际控制器进程通过loopback MCP完成写文件→启动exit3作业→显式交接/退出→另一控制器查同jobId/日志→按最新version修补→重新执行exit0→保存计划→核实关闭；计数文件证明恢复时没有重放。仅自身小型临时工程，不复制业务项目、不初始化Git。

**回归覆盖：** 新增`test/worker-mcp.test.cjs`19项；包括四工具/Schema、真进程交接、普通stop/panic/SIGTERM、控制器在场及缺席时到期、撤权、双requestId、取消、UTF-8中段归档分页、较早外层/预留拒绝、身份/权限拒绝、run回复丢失、损坏回复后恢复、伪stop ACK、worker缺席、同路径root替换及token/write/host变更撤权。stop故障由本机代理注入，不冒充真实公网故障。

**实际验证结果：**

| 验证 | 结果 | 证据范围 |
|---|---|---|
| 修改前info绑定回归 | 1失败，workspaceId为undefined | 实际本机worker；已审阅输出，保留摘要而非伪造原始日志 |
| 冻结源码的worker针对性回归 | **33/33，exit0，45.54秒** | 新增19项与原有14项，fail/cancelled/skipped均0 |
| `nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` | **388/388，exit0，371.79秒** | LocalBridge全量串行，源码前后摘要一致，不含外部工程测试 |
| 全量后强化确定性交接验收 | **独立脚本exit0，4.00秒；最终针对性33/33，exit0，42.80秒** | 仅修改验收脚本及其断言：A退出/B接入时原job仍pending，B经MCP写release后才结束；执行后端及其余源码保持全量时版本，未把这次针对性说成第二次全量 |
| `npm run check`、新测试语法、`git diff --check` | 通过 | 最终静态/差异检查 |

端到端使用真实本机Streamable HTTP MCP、私有Unix RPC及实际bubblewrap进程，不是返回一个模拟成功对象。丢回复/假ACK由局部代理注入；未做新的ChatGPT/Arena网页、公网或真实systemd服务保活测试。交接恢复期间计数文件仍为一个x；只有明确修补后再次提交的验证作业才使其成为xx。

**本机证据：** `~/.local/state/localbridge-linux/development-checks/worker-mcp-6efe5096-4d23-46d6-80cd-608ea054e6b9/`，目录700/文件600；red-summary记录已审阅失败摘要，targeted/full-tests、gated-acceptance、targeted-final保存原始日志及实际命令/退出码/耗时，source-before/source-final核对各次测试期间源码不变；summary列出全量后仅两个验收文件的改动与最终覆盖。本次跨日期中设备启动周期已变化，因此10月23日最终验证重新预检后执行；不把前轮运行结果当本轮全量。最终前检load约1.46、可用内存约6.1GiB、SoC33°C；nice=10串行，未启动普通MCP/私有daemon；收尾只读核对正确unit名localbridge.service与localbridge-tailscaled.service，均loaded/inactive/MainPID0（localbridge-linux.service并不存在，不作为状态依据）。未Git提交、既有改动保留。

**仍未保证：** 这只证明独立本机进程间的受控维护交接；没有真实systemd控制组、退出最后登录、断电/设备重启或公网客户端验收。控制器被SIGKILL/系统突然终止时无法执行本机关闭回调，不能宣称立即完成联动急停；独立worker仍按原截止/撤权收尾，真实控制组监督留P2-C。worker本身重启不自动重放，缺失终态不能虚构exit0。私有Unix socket仅隔离不同账号，仍沿用同UID信任与现有沙箱的宿主只读视图，不宣称严格跨任务读取隔离。

**下一项P2-C（先形成部署/回退执行单并评审）：** 定义独立worker控制组、唯一工程与原授权绑定；逐项区分显式维护、普通停止、panic、期限/撤权、控制器硬退出、worker重启及最后登录退出的责任和失败状态。先做只读主机/unit归属预检和模板检查；真实创建/安装/启动unit、切换正式后端、实际急停/重启和公网窗口须单独讨论。保留默认后端与回退路径，不同时引入账号/设备/长期无人值守；P3不抢先。

### P2-C1完成记录：部署/回退评审与只读预检（2026-10-23）

**范围：** 按owner“执行下一项”推进此前列明的P2-C部署/回退方案评审；实际交付只读检查器、候选模板和执行单，不安装/启动真实unit、不切换正式后端、不开放公网、不改业务工程/QA/账号/linger。P2-C不是已完成的生产保活能力，C2生命周期协调器和C3真实控制组验收仍待后续。

**核查结论：** 当前设备systemd245使用hybrid cgroup，systemd manager层为name=systemd；localbridge.service及localbridge-tailscaled.service均loaded/inactive/MainPID0/static，worker-lab为not-found，Linger=no。源码lb stop/panic没有连接独立worker，拆分后必须补联动，不能直接安装worker模板便算完成。不同cgroup路径若互为祖先仍会影响停止，inactive/缺席时的空路径更不能作为保活证明。独立cgroup也不解决最后登录退出与设备重启。

**实际变更：**

- 新增`scripts/worker-deployment-check.cjs`，本机`--check`固定只读三个unit的selected属性、/proc UID/boot/PID启动tick与manager控制组、Linger；不读取token、配置正文、进程argv或Environment，不连接MCP/网络、不写服务。命令5秒/输出大小有界，异常不回显原始敏感内容。
- 运行时核对InvocationID/PID/UID/真实控制组，前后复查避免PID复用和状态变化；同组/祖先关系、manager层不符、直接依附控制器的stop关系、弱化KillMode均不得判断为适合保活。缺席/未运行/无法验证分开。即使独立运行组快照verified，也明确survivalTested=false、workerAttachmentVerified=false；deploymentReady始终false。exit0仅快照完整，未知/无效exit2。
- `scripts/lb worker-plan`路由到该只读检查器，普通start/stop/panic/restart保持原语义，未新增MCP工具。package加入语法检查。
- 新增`docs/examples/systemd/localbridge-worker-lab.service.example`审查模板：Restart=no、KillMode=control-group、SendSIGKILL=yes、15秒停止预算、30分钟相对第二上限、UMask0077、NoNewPrivileges，无Install/自动激活/到控制器的反向依赖。私有配置未创建，**模板单独安装不能提供完整安全停止联动**。
- 沿用`docs/DUAL_AGENT_REVIEW_2026-10-15.md`的架构评审节，记录C2仅本机实现范围、一次性交接与普通stop/panic/期限/撤权/硬退出的责任、真实维护门槛和回退顺序；BRIDGE_SERVICE与BEGINNER_GUIDE补只读用法和限制，不另建重复报告。

**实际验证：** 新增`test/worker-deployment.test.cjs`12项，覆盖模板弱化/自动启动拒绝，v1/v2/hybrid、inactive/not-found、PID归属模拟快照、同组/嵌套、PID/Invocation变化、错误UID/manager层、依赖关系、未知/超限输出与不回显秘密、CLI拒绝/无修改路由。

| 验证 | 结果 | 类型与限制 |
|---|---|---|
| 新检查器独立回归 | **12/12，exit0** | 单元/只读CLI路由；运行中的unit与/proc案例为替身 |
| `nice -n 10 node --test --test-concurrency=1 test/worker-deployment.test.cjs test/lb-startup.test.cjs test/lifecycle.test.cjs` | **23/23，exit0，28.60秒** | CLI与既有生命周期回归；不操作真实unit |
| `nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` | **400/400，fail/cancelled/skipped均0，exit0，376.49秒** | LocalBridge串行全量，源码/模板前后摘要一致 |
| 设备systemd245 `systemd-analyze --user --generators=no --man=no verify` | **exit0** | 仅自己的临时模板副本，随后删除；不安装/启动unit，不代替实际控制组测试 |
| 实机`scripts/lb worker-plan` | **exit0，快照完整、deploymentReady=false** | 原服务/daemon未运行、worker缺席，分离未核实；没有将默认属性当成已安装worker |
| `npm run check`、新测试语法、`git diff --check` | **通过** | 最终静态与差异检查 |

以上新增检查不是新的MCP/公网验收。主机运行中unit的PID复用、嵌套组等边界由替身覆盖，不能描述为在真实systemd中启动并中断过worker。全量400/400为当前LocalBridge基线，P2-B的388/388保留为历史。

私有证据`~/.local/state/localbridge-linux/development-checks/worker-deployment-1a26ffe9-a0f1-4bcf-b622-e9d06b38ea71/`（700/600）：source-before、targeted/full-tests原始日志与实际命令/退出码/耗时、real-review-before/after、systemd-verify、静态检查及summary汇总。源码/模板在最终测试期间冻结；只更新文档不重跑无关测试。预检load约1.46、可用内存约6.1GiB、SoC34°C，nice=10串行，小型fixture；既有Git改动保留，本轮未自动提交。

**C1当时的下一项C2：** 已按此边界完成本机实现，见下节；C3真实控制组/部署仍待授权，不自动恢复公网。

### P2-C2完成记录：本机一次性交接与停止优先协调器（2026-10-23）

**范围：** 继续LocalBridge主线，复用自己创建的小型临时工程、真实loopback MCP/私有Unix worker及bubblewrap；manager和控制组快照/动作使用替身。没有修改外部视觉工程、业务/QA配置、普通lb控制语义、系统unit、账号/linger或公网入口。本轮设备启动周期与此前C1快照不同，重新预检后执行，不把前轮进程状态沿用为本次证据。

**确认根因与修复：** P2-B的包装器把维护handoff、stop与panic都复用一个结束Promise。交接正在等待时，新的stop/panic可能只得到detached而没有终止worker。新增原始失败场景2/2均失败，现拆开维护/终止路径，终止操作立即推进并覆盖交接，HTTP收尾独立幂等。不是生产公网故障复现；问题在可选本机worker包装器中确认。

**实际修改：**

- `src/worker-mcp.cjs`：维护先阻止新的工具准入，最多5秒排空已接纳请求；已启动异步命令继续运行。stop/panic可打断排空，失败不发detached许可。协调器的只读身份RPC采用1秒预算，不自动重试或替换worker。
- `src/server.cjs`：仅可选worker后端记录工具进行数并在finally归还，涵盖文件和命令；交接开始即关闭入口准入。正常后端、工具名称/参数、认证、沙箱与原截止保持兼容。
- `src/worker-lifecycle.cjs`：只允许显式注入已核验backend和manager契约，固定两个lab unit。绑定原worker runtime/PID/boot/启动tick、两端InvocationID、工程id/root dev+ino和原截止；独立组不得互为祖先，不按裸unit名清理、不启动新worker、不重放命令。
- 本机交接记录最多30秒且不得超过原截止；核查墙上时钟与同boot uptime，nonce只消费一次。同eventId重试须重新核验，另一退出事件不得重用。stop/panic/到期/撤权先写持久停止标记，覆盖等待中或已发放的交接；损坏/过期/不匹配记录不能授权保活。
- 停止同时处理原控制器入口与worker，核对真实原进程退出、worker终态回执和manager报告的两个组为空；ACK、MainPID0、端口关闭单独不算成功。身份未知不杀替代实例；无法证明回收时明确返回未核实。stop记录损坏仍尽力停止已核验目标，随后报告状态未核实，不让存储故障挡住停止。触发原因与实际receiptReason分开，不能把测试触发expired伪装成worker已观察到期限。
- 状态只在现worker私有目录下新增少量700/600文件，不复制工程，不保存token/命令/输出。排他写入并sync；不完整记录失败关闭，不自动删除旧状态/清锁，不宣称断电事务持久性或同UID防篡改。
- `test/worker-lifecycle.test.cjs`新增25项，`test/worker-mcp.test.cjs`新增3项关键回归；`package.json`加入模块静态检查。详细协议和manager契约沿用`docs/DUAL_AGENT_REVIEW_2026-10-15.md`，BRIDGE_SERVICE与BEGINNER_GUIDE同步说明边界。

**回归与证据：**

| 验证 | 实际结果 | 类型与限制 |
|---|---|---|
| 修改前stop/panic覆盖交接回归 | **0/2通过，exit1** | 已审阅原始工具输出，私有red-summary仅保存失败摘要，不冒充原始日志 |
| worker五文件首轮针对性回归 | **72/72，fail/cancelled/skipped均0，exit0，66.49秒** | 单元+真实本机MCP/worker；manager/cgroup是替身；后续只补stop记录损坏兜底与最终放行前停止标记复查 |
| 首次全量串行回归 | **396/427，31失败，exit1，232.19秒** | 新模块由工具创建为664，现有公网预检正确拒绝group-write源码，导致Coding/Funnel相关用例在prepare提前失败；非worker协议回归失败 |
| 修正权限后的Coding/Funnel两文件 | **45/45，exit0，94.09秒** | 相关失败恢复，未修改安全预检；原始工具输出已审阅，后续由最终全量再次覆盖 |
| 最终worker五文件针对性回归 | **73/73，fail/cancelled/skipped均0，exit0，80.85秒** | 包含stop记录损坏兜底的25项协调器测试；源码摘要与文件权限前后均一致，命令见下方 |
| 修正文件权限及停止记录兜底后的全量 | **428/428，fail/cancelled/skipped均0，exit0，368.89秒** | 源码/权限前后均一致，与最终73项针对性版本相同；保持PUBLIC_UNTRUSTED_PATH检查原样，不放宽认证/权限；首轮失败原始日志保留 |
| `npm run check`、两份新增/修改测试语法、`git diff --check` | **全部exit0** | 最终静态/差异检查，原始日志与实际命令另存 |

关键端到端验证：真实控制器退出后，由独立guard对象重开同一私有绑定、消费许可，另一真实控制器查询原pending jobId并完成；counter仍为一个x，证明接续没有重放。另对真实控制器SIGKILL后**显式外部调用**guard验证无许可则停止，不宣称已经由systemd自动触发守卫。覆盖同/不同事件消费、停止与排空竞态、时间倒退/到期、损坏/换绑、实际撤权、身份变化、无终态回执、残留组、伪停止ACK、manager失败/超时、私有文件权限及符号链接拒绝。

可重复命令：`nice -n 10 node --test --test-concurrency=1 test/worker-lifecycle.test.cjs test/worker-mcp.test.cjs test/worker-contract.test.cjs test/worker-prototype.test.cjs test/worker-deployment.test.cjs`；全量用`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。都是隔离本机测试，不打开真实公网或操作真实unit。

证据目录：`~/.local/state/localbridge-linux/development-checks/worker-lifecycle-a06ca949-ad60-4620-b261-bb63cd19d014/`（700/600），含红测摘要、targeted-initial/full-initial与最终targeted/full原始日志、实际命令/退出码/耗时、源码与权限摘要、permission-fix、静态和实机只读收尾记录；最终汇总在summary。预检可用内存约6.7GiB、root剩余17GiB、SoC33°C、load约1；nice=10串行，运行末段SoC约34°C。收尾只读核对：普通MCP/私有daemon均loaded/inactive/MainPID0，两种lab unit均not-found/inactive/MainPID0，Linger=no，6793/18793/18794无监听，/tmp下worker fixture目录计数0。不把这些快照当作未来在线状态；未启动公网或真实服务，既有Git改动保留，本轮未自动提交。

**未交付与下一项：** 真实systemd manager adapter、ExecStopPost/helper自动入口、独立控制组停止/硬退出验收与正式后端路由均未接线，`worker-plan`仍deploymentReady=false。C2是本机协议原型，不解决最后登录退出、设备重启或当前网页生产命令保活。下一项**C3-A仅本机准备**：固定lab manager身份核查与compare-before-stop执行单、独立guard入口/参数来源、首次绑定和换代、预算/回退及静态/替身测试；形成具体可评审结果后再讨论C3-B真实unit安装/启动窗口。不得以继续开发自动开启公网或真实服务。

C3-A应先解决的具体接线边界：①guard作为独立新进程时，如何从私有绑定重建检查上下文；worker已退出时还要能只核对旧回执，不以attach失败自动创建新worker。②ExecStopPost本身还在控制器组内，不能等待自己的组先变空，也不能递归stop自身；需明确最终核实由谁在守卫退出后完成。③目前是注入manager契约，真实systemctl的查询与停止不是原子操作，换代窗口必须明确处理，不能将前后两次查询宣传为原子归属保护。④测算整个嵌套停止预算与unit超时，不直接套用现业务15秒。上述均先形成执行单和离线/替身测试，不隐含真实unit操作授权。

### P2-C3-A1完成记录：独立只读检查与接入执行单（2026-10-23）

**本轮范围与拆分：** 按“下一步”完成C3-A的只读检查入口和可评审执行单，记为A1；实际执行helper/停止manager记为A2，真实unit维护仍为C3-B。没有把检查器伪装成已接线的停机守卫。只改LocalBridge，保留既有改动；不安装/启动/停止真实unit、不公开、不改业务/QA/外部视觉工程/账号/linger。

**确认的问题：** C2的openLifecycleGuard必须拿到已附着的backend对象，worker已经退出时无法由新进程独立重建检查上下文；若简单重试attach或新建worker，会把旧回执核查误变成新执行。另确认ExecStopPost在控制器组内等待本组空会自相矛盾，systemctl show与stop不是原子比较、现业务15秒不适合整个多阶段流程。本轮实现只读重建与拒绝条件，后两项形成执行单，未冒称已经消除真实manager竞态。

**实际修改：**

- `src/worker-lifecycle.cjs`新增readLifecycleRecords，只读既有700/600私有状态；校验固定lab绑定、boot/root inode格式、组关系及canonical截止。回执上限128KiB，其余记录16KiB；固定文件名、O_NOFOLLOW/owner/权限/目录inode及前后记录复查。不依赖config/socket/backend，不创建状态或修改既有C2停止流程。
- `scripts/worker-guard-check.cjs`与`lb worker-guard-plan`新增独立只读入口；默认状态尚未创建时返回WORKER_GUARD_STATE_NOT_FOUND、exit2。--help/无效选项不检查主机、不回显输入；没有执行停止选项。始终executable=false、deploymentReady=false、RPC/服务动作/许可消费=false。
- 复用`scripts/worker-deployment-check.cjs`的unit/proc检查函数，只有固定lab controller/worker可读，单次show预算1.5秒/输出64KiB；原worker-plan的三个目标和5秒预算保持。活跃实例核对InvocationID、UID、PID/boot/tick与真实manager层并前后复查；缺席/换代/inactive/running分开，读取不明或状态变化则不完整快照。
- 旧回执绑定原runtime/workspace/deadline/进程、jobsIdle及每项终态，原进程独立确认退出后才verified；**不证明组空**。新进程只读检查在真实worker退出、prototype.json及socket已移除后仍通过，不重建worker、不读取token或输出。
- 执行单拒绝自身组/祖先或子组重叠、未知manager层、弱化停止策略/自动Restart、worker依附controller停止关系。新鲜许可也仅是LIVE_AUTHORIZATION_REQUIRED候选，不是当前授权；不消费nonce、不猜测允许保活。换代停止仍明确atomicCompareAndStopAvailable=false。
- 接入草案统一写入`docs/DUAL_AGENT_REVIEW_2026-10-15.md`：ExecStopPost只短时通知，候选独立guard做后续核实；预算估算51秒、候选guard上限60秒，**未安装unit且未改变原绝对截止**。同步BRIDGE_SERVICE、BEGINNER_GUIDE和COMMANDS，不另建重复报告。

**实际验证：** 新增`test/worker-guard-check.test.cjs`17项，涵盖真实新进程在线/退出worker检查，原回执/伪回执/坏终态，旧boot、root替换、符号链接/权限/超限，许可不消费/停止优先，自身组重叠，换代/失踪unit/依赖/停止策略，读取失败/状态变化，CLI拒绝与lb路由；其余活跃unit/cgroup及异常PID场景由替身读者提供。

| 验证 | 实际结果 | 证据与限制 |
|---|---|---|
| 初始guard/deployment与后续相关四文件 | **26/26、74/74，exit0** | 迭代期间已审阅工具输出，仅存摘要，不冒充原始日志 |
| 最终六文件针对性回归 | **90/90，fail/cancelled/skipped均0，exit0，86.39秒** | 包含原worker契约/进程/停止/交接；源码和权限前后相同，原始日志留存 |
| 全量串行回归 | **445/445，fail/cancelled/skipped均0，exit0，377.76秒** | 源码与权限前后相同，与最终90项针对性相同版本；当前LocalBridge，不含外部工程、不把替身当真实systemd/公网 |
| `npm run check`、新测试语法、`git diff --check` | **全部exit0** | 最终静态/差异检查，含文档最后修改后的差异复查 |
| 实机只读收尾 | **通过；默认新检查器exit2属于预期** | 普通MCP/daemon loaded/inactive/MainPID0，worker/controller/guard三种lab unit均not-found/inactive/MainPID0；Linger=no，6793/18793/18794无监听，两种/tmp fixture目录计数0，未创建默认worker-lab状态 |

可重复命令：`nice -n 10 node --test --test-concurrency=1 test/worker-guard-check.test.cjs test/worker-lifecycle.test.cjs test/worker-mcp.test.cjs test/worker-contract.test.cjs test/worker-prototype.test.cjs test/worker-deployment.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。新CLI在普通shell独立进程读取旧状态的结果是实际本机验证；运行中的lab unit/独立控制组、ExecStopPost自动调度及真实stop动作仍未验收。

**证据与资源：** `~/.local/state/localbridge-linux/development-checks/worker-guard-review-0b3fd2e5-53b7-4cfc-a171-ec14b782dbe0/`（700/600）保存最终源码/权限摘要、targeted/full原始日志及命令/退出码/耗时、静态和实机检查；summary为最终索引。期间owner恢复继续时设备启动周期已变化，最终90项在新周期完成；全量前重新预检：load约1.21、可用内存约6.2GiB、SoC32°C，普通MCP/daemon inactive、lab unit not-found，nice=10串行；不沿用旧boot的进程在线结论。收尾SoC约33°C、可用内存约5.8GiB，未启动真实服务/公网，未创建默认worker-lab目录。没有Git提交，既有改动保留。

**下一项C3-A2：** 仅本机开发独立执行helper，动作通过注入manager替身验证；先明确私有事件来源、当前授权复核、已退出worker的只读核验分支、原controller退出等待和换代保护策略，避免递归stop自身。候选独立guard unit是设计，尚未提供可安装执行器；裸名字stop的竞态未根治，不可直接接生产。完成可评审原型、预算与回退之后，再单独讨论C3-B的具体真实unit窗口，不自动改业务/公网/账号/linger。

### P2-C3-A2完成记录：独立执行守卫本机原型（2026-10-23）

**范围与根因：** A1能只读检查旧回执，不能由独立进程消费交接、重新核验当前授权并作出收尾动作。A2实现这一环节，但真实systemd停止仍不能仅靠“先查后停”解决换代竞态。本轮只在LocalBridge开发，真实worker/Unix RPC/MCP进程配合注入manager验证；没有安装/启停真实unit、开启公网或改业务/QA/账号/linger，也没有复制工程。

**实际修改：**

- `src/worker-guard.cjs`新增代码注入式manager与独立事件执行器；启动前保存原绑定/授权指纹及socket inode，之后只消费固定私有事件。原PID+boot+启动tick、runtime、workspace/root inode、原截止与当前权限必须一致；控制器退出才消费一次性交接，stop/panic/撤权/到期优先。原worker已退出时独立核查回执，不因缺配置/socket自动新建worker。
- `src/worker-lifecycle.cjs`只开放固定五种guard记录；目录700、文件600、有界读取、一次写入、目录/记录复查。事件清理期限60秒，调用预算不超过60秒并预留完成确认时间，壁钟倒退和boot变更拒绝；**不延长原授权，也不提供不可取消文件I/O的硬超时保证**。
- 先取得绑定原代的协作租约；manager每次动作须复核expected身份。结果在租约仍持有时写入，然后确认释放/隔离，再记录完成标记。动作超时、结果写入失败或完成ACK未知均unverified，不自动接管/重跑。已成功事件重复调用仅只读复核，不再停止、消费许可或提交命令；状态变化则拒绝。完成标记写失败可能发生在已核实清理且租约释放之后，仍保留不完整事件，不能声称此时租约尚未释放。
- `src/worker-mcp.cjs`提取共用旧回执验证，原后端委托同一逻辑；新增`scripts/worker-guard-run.cjs`与独立测试进程。CLI不接受manager模块路径，默认没有manager时在读取私有状态前拒绝（exit2），不属于新增lb/MCP远程工具，不能安装为ExecStopPost。
- 异常仅公开有限错误码白名单，禁止任意manager异常拼入输出；不返回token、命令、环境或作业输出。package静态检查纳入新代码和fixture。

**验证结果：**

| 验证 | 结果与证据范围 |
|---|---|
| 最终七文件针对性回归 | **110/110，exit0，118.76秒**；fail/cancelled/skipped均0，源码/权限前后相同。 |
| 全量串行回归 | **465/465，exit0，414.38秒**；fail/cancelled/skipped均0，与针对性使用相同源码/权限。 |
| `npm run check`、新测试语法、`git diff --check` | **全部exit0**；新增源码、CLI、独立fixture纳入静态检查。 |
| 实机只读入口/收尾 | worker-plan exit0且deploymentReady=false；guard-plan exit2/WORKER_GUARD_STATE_NOT_FOUND、guard-run无manager exit2/MANAGER_REQUIRED均为预期。普通MCP/daemon inactive/MainPID0；三个lab unit not-found/inactive，Linger=no，6793/18793/18794无监听，临时fixture目录0，默认worker-lab目录未创建。 |

复现命令：`nice -n 10 node --test --test-concurrency=1 test/worker-guard.test.cjs test/worker-guard-check.test.cjs test/worker-lifecycle.test.cjs test/worker-mcp.test.cjs test/worker-contract.test.cjs test/worker-prototype.test.cjs test/worker-deployment.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

原始日志、命令/退出码/耗时、源码与权限前后摘要、静态和实际收尾证据存于`~/.local/state/localbridge-linux/development-checks/worker-event-guard-13bbec89-a8e7-4c70-af95-7342ca89eca2/`（目录700/文件600，summary.json为索引）。执行前load0.24、可用内存5373MiB、SoC约24°C；收尾可用内存5336MiB、SoC25°C，nice=10串行，没有高并发或真实服务操作。没有Git提交，既有改动保留。

迭代阶段初始17项中6项因测试fixture错误覆盖状态目录字段而失败，修正后18/18，再补结果/完成标记持久化边界后20/20；这些仅保留已审阅工具输出摘要，不冒充原始日志。

**重要边界与下一项：** 独立guard、MCP控制器及Unix worker是实际本机进程；unit身份/组空/停止调度由注入manager提供，不是真实systemd验收。输出始终deploymentReady=false、atomicSystemdStop=false、cooperativeLeaseOnly=true。协作租约仅约束参与者，无法阻止同账号直接systemctl或外部manager换代；尚无可部署的真实manager adapter、通知自动触发或独立控制组核实。下一项先完成真实lab manager的具体换代/停止策略评审（含非参与者、失败隔离、外层RuntimeMax与回退），再讨论C3-B维护授权；不会自动安装unit、切换生产后端或打开公网。

### P2-C3-A3完成记录：真实manager策略评审与部署检查改进（2026-10-23）

**本轮实际完成：** 阅读A1/A2源码与评审记录，完成固定名unit换代、停止、超时和回退决策；实机仅做只读核查。`scripts/worker-deployment-check.cjs`在现有worker-plan报告中新增兼容字段stopPolicy，明确真实manager未实现、自动按unit停止不允许、协作租约不是安全边界、原子比较停止不可用；不新增工具/服务或远程权限。新增字段是基于本轮源码/API评审的固定说明，不是每次worker-plan自动调用D-Bus探测。

**确认依据：** 本机systemd245.4-4ubuntu3.24/hybrid、manager层systemd-v1；对已运行用户manager使用`busctl --user --auto-start=no --timeout=3s --json=short call org.freedesktop.systemd1 /org/freedesktop/systemd1 org.freedesktop.DBus.Introspectable Introspect`，只保留选定方法签名和XML SHA，不保留Environment/任意属性值。StopUnit只有ss输入、o输出，GetUnitByInvocationID是ay→o；查询原Invocation后按名字停止仍有窗口，与官方v245源码核对一致。未调用任何StopUnit/StartTransientUnit/RefUnit等状态变更方法。

**决策与下一项：** 集中评审文档C3-A3列出三条路径：A保留固定名，只用原RPC停止，无法核实时返回unverified（不能满足正式全组急停）；B推荐每运行实例独立临时unit、受限生成名字/登记、禁止旧名重用、单owner管理、保留不确定租约；C独立身份/broker是更大改造，暂不实施。B仍无法防同UID/root绕过owner操作，不宣称强安全隔离或原子停止。下一步拟先做B的**离线v2描述与注入manager回归**，保持v1/普通Jobs兼容，不安装/启动unit，不创建账号或复制工程；因其改变私有实例模型和生命周期，先按owner要求讨论确认，不能用“继续”自动进入真实维护。

**预算/回退已具体化：** 原worker绝对截止不延长；实际启动的RuntimeMax须取更早的剩余期限，不能把原30min模板当成授权。候选guard逻辑60秒、外层RuntimeMax60秒+TimeoutStop5秒，owner至少预留70秒观察，但这不是任意内核/I/O状态下硬退出保证。通知与最终组空核查分离，未知动作冻结新run/换代，禁止重放、自动续期、按前缀批量kill或恢复公网；只处理原绑定可核验实例，回退保留工程改动/归档。

| 实际验证 | 结果与范围 |
|---|---|
| 本机用户manager只读方法签名核验 | **exit0**；核查8种方法存在/签名，没有调用它们；原始选定元数据已私有保存。 |
| 三文件针对性回归 | **49/49，exit0，39.24秒，fail/cancelled/skipped均0**；deployment、guard只读与真实本机guard/worker/MCP进程；manager/组空/调度仍为替身。源码/权限前后相同。 |
| `npm run check`、实际`lb worker-plan` | **exit0**；实际报告stopPolicy禁止自动停止、deploymentReady=false。 |
| `git diff --check` | 最终文档更新后复核，结果记录私有summary。 |
| 实机收尾 | 普通MCP/daemon inactive/MainPID0；实际lab worker、**localbridge-worker-controller-lab.service**、guard均not-found/inactive/MainPID0，Linger=no；6793/18793/18794无监听，临时fixture目录0，默认worker-lab状态未创建。 |

**证据纠正：** A2收尾脚本曾查询`localbridge-controller-lab.service`这个别名，未覆盖源码TARGETS中的`localbridge-worker-controller-lab.service`；因此A2“全部三个lab”措辞的控制器证据不足，本轮已按真实名称补查not-found/inactive/MainPID0。没有发现或停止任何真实lab控制器，不把别名缺席误当成真实目标缺席。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-deployment.test.cjs test/worker-guard-check.test.cjs test/worker-guard.test.cjs`；`npm run check`；`scripts/lb worker-plan`。本轮只改只读报告/文档，未重复前轮465项全量，不将旧全量当成本轮新结果。未新增独立测试文件；沿用既有覆盖快照、换代拒绝、停机失败与CLI只读边界的回归。

证据：`~/.local/state/localbridge-linux/development-checks/worker-manager-review-cb205c8c-4aca-4f73-87f7-97b6fd8279cc/`，目录700/文件600，包含native-manager-api.json、targeted.log/JSON、源码/权限前后摘要、实际静态与unit/端口检查、最终summary。执行前load1.47、可用内存5407MiB、SoC24°C，nice=10串行，没有真实服务操作、公网、业务/QA/外部视觉工程或Git提交。

### P2-C3-A4完成记录：v2实例专属名称与租约登记离线原型（2026-10-23开发/回归；2026-10-25收尾）

**授权与范围：** owner已确认A3推荐方案，先实现每次运行独立临时服务名的v2离线原型（v2指私有实例账本格式，不是项目版本或普通配置版本）；只用注入manager，不创建/启停真实unit、不改账号/业务/QA、不公开。此次在LocalBridge新增模块，不修改外部视觉工程，不复制项目、不增加实际任务工作区，不切换普通Jobs或现有v1绑定格式。

**实际实现：** `src/worker-instances.cjs`提供openInstanceRegistry和createInstanceManager本机代码API，无CLI/MCP远程工具、无systemctl或进程启动器。调用方需提供已存在的700私有状态目录和准确的原boot、worker runtime、workspace/root inode、原截止与授权摘要；首次打开核查实际root inode，授权摘要是绑定元数据，不代替对当前配置的实时授权复核。

- 仅内部生成`localbridge-{worker|controller|guard}-v2-<32位随机标识>.service`；登记后才能绑定实际观测身份。单登记生命周期仅一个worker；controller/guard旧代已核实退役后才允许生成新代，不覆盖旧记录。拒绝随机名碰撞、旧generation/InvocationID重用、任意unit名、重叠组、不同manager层及活跃PID冲突；组路径必须以登记unit名结尾。worker/runtime/root和原截止不因控制器换代改变。
- 固定ledger.json最多64KiB/32条登记，保留退役名字；超过上限拒绝继续登记，不通过删除历史循环重用旧名。原子更新可能短时另占一个最多64KiB的ledger.next，加少量lease元数据；没有工程副本。状态目录700、文件600、单链接、拒绝符号链接/弱权限/超限/坏JSON，记录和目录身份复核、文件与目录sync。持久化不确定时不自动清空或重建。
- O_EXCL私有lease文件在多个对象/进程间争抢；完整执行claim也记入账本。登记持有进程退出、超时、晚到成功或租约文件异常消失，都不能据此自动接管active claim。只有重新观测指定原代、记录complete后才释放；不确定动作保留租约和active记录。已核实complete后若释放文件的落盘确认失败，动作仍不重放，不把文件删除后的状态谎称为“锁一定仍在”；账本complete与active明确区分。
- 注入driver在动作边界接收完整expected身份，必须自行比较；管理器前后重查，ACK不代表停止成功。伪ACK、残留组、换代、时钟倒退、总预算/单动作超时或坏状态均返回未核实，冻结该会话后续动作。超时不取消底层动作，晚到回复不触发下一步。预算最多60秒；只登记/绑定新代受原授权截止限制，已到期的原代仍可做有界收尾，不续期或运行命令。
- 这是协作协议，不是强隔离/原子systemd停止；同UID/root绕过owner的操作不受此锁约束。v2 driver没有真实实现；v1 C2/A2守卫继续严格接受原固定名绑定，未自动接收v2或升级旧状态。

**验证：** 新增`test/worker-instances.test.cjs`，包含生成/碰撞/退役历史、控制器换代、并发和独立新进程争抢、真实持有进程退出、旧代/动作边界换代拒绝、伪ACK/残留组、未知claim/文件消失、超时/晚到/时间倒退、截止/作用域/root inode、权限/符号链接/损坏/容量和落盘失败。真实本机MCP场景在一个原worker中运行受门控命令，显式维护交接后登记新controller，取得同jobId并完成；counter只有一个x，worker runtime与原截止绑定保持；最后停止自己的worker fixture。只有MCP/Unix/PID/文件是实际结果，unit名字映射、manager动作和组空证据为注入/模拟，不是真实unit验收。guard登记在该集成场景中代表测试owner进程，不证明自动独立守卫已接线。

**最终验证与收尾：**

| 验证 | 结果与证据范围 |
|---|---|
| 新v2回归 | **22项**，纳入下述最终针对性和全量；含真实独立持有进程退出和本机MCP接续，其余unit/group/driver为注入证据。 |
| 最终八文件针对性回归（10月23日） | **132/132，exit0，132.26秒**；fail/cancelled/skipped均0，源码/权限前后相同。 |
| 全量串行回归（10月23日） | **487/487，exit0，399.84秒**；fail/cancelled/skipped均0，与最终针对性为同一源码和权限；原始日志确认21:34:17已正常结束，不是本次重新执行。 |
| 静态检查 | `npm run check`、新测试语法与`git diff --check`全部exit0；10月25日收尾复核静态/差异检查，不重复已通过且源码未变的全量。 |
| 10月25日实机只读收尾 | 新启动周期下普通MCP/daemon loaded/inactive/MainPID0；worker、实际worker-controller、guard三个lab unit均not-found/inactive/MainPID0；Linger=no；6793/18793/18794无监听，三种临时fixture目录0，默认worker-lab状态未创建。没有启动、停止、恢复任何真实服务或入口。 |

复现命令：`nice -n 10 node --test --test-concurrency=1 test/worker-instances.test.cjs test/worker-guard.test.cjs test/worker-guard-check.test.cjs test/worker-lifecycle.test.cjs test/worker-mcp.test.cjs test/worker-contract.test.cjs test/worker-prototype.test.cjs test/worker-deployment.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

原始日志、命令/退出码/耗时、源码与权限前后摘要、静态和本次实际收尾证据存于`~/.local/state/localbridge-linux/development-checks/worker-instances-1835384a-4702-480c-9a3b-1d8e17898722/`（目录700/文件600，summary.json为最终索引）。10月25日核对当前源码和权限仍与10月23日最终针对性/全量一致；本次新启动周期的服务状态另存，不沿用旧PID/在线结论。收尾前load1.40、可用内存6856MiB、SoC约27°C。没有Git提交，既有改动保留。

迭代早期13/13、17/17、21/21为已审阅工具输出摘要，初轮八文件129/129有单独原始日志，不充当最终版本结果。

**下一项（已获离线范围授权）：** 把v2登记的完整身份与租约接入显式v2事件/守卫适配，复用原当前授权、工具排空、交接许可和终态回执验证，增加停止/急停/撤权/到期和持有者异常的完整本机MCP矩阵。保持v1和普通入口不变，不以仅元数据模型通过宣称正式保活。真实StartTransientUnit/StopUnit、自动调度与实际控制组/外层超时仍不实施，须独立维护方案与授权。

### P2-C3-A5完成记录：v2事件守卫与本机完整流程（2026-10-25）

**本轮范围：** 在已确认的v2离线方案内完成事件/守卫接线；只在LocalBridge开发，使用自己的小型fixture，不复制项目、不改业务/QA或外部视觉工程、不安装/启停真实unit、不公开、不改账号/linger。普通start/bridge/lb继续原进程内Jobs，未提供可部署的原生manager。

**根因与方案：** A4只有实例登记与注入manager；C2/A2严格接受v1固定名，直接放宽默认校验会混淆协议。本轮新增`src/worker-instance-events.cjs`的显式、品牌校验的createInstanceProtocol，v2绑定同时固定worker/controller/guard三代身份与generation，独立存于`lifecycle-v2-<controller generation>`；旧v1默认目录、格式、权限和拒绝规则不变。不是把v2字段改名投影为v1，也不自动迁移旧状态。

- `src/worker-lifecycle.cjs`复用现有Lifecycle的授权、工具排空、一次性交接、终止优先和旧回执验证；新增严格v2绑定/许可与私有store。默认构造仍使用v1 schema；显式v2才接受生成名字，核查名字/组路径/boot/PID/层级及三组不重叠，初始真实backend身份/root/runtime/原截止须匹配。guard已是独立进程，实际控制组成员仍由注入driver提供，未冒称真实组分离。
- `src/worker-guard.cjs`为品牌校验的v2协议增加显式hook，复用原登记指纹、socket inode钉住、当前配置/权限/root/RPC身份复核、旧worker已退出时离线回执、60秒事件预算、结果/完成标记与失败拒绝接管。默认v1 CLI/流程没有新增选择参数；伪造protocol或不匹配manager在读取私有状态前拒绝。
- `src/worker-instances.cjs`增加与registry绑定的manager品牌、可核验已退役原代的显式租约模式。成功事件的重试仅readonly观测，禁止stop，不重复消费许可/运行命令；首次终止事件可对已核实退役原代完成幂等收尾，不能选择新代。任何换代、残留/伪ACK、在途错误或未知lease仍隔离，不自动重启/续期。
- 修复跨层竞态：v2交接持有租约期间，急停若等到取得租约才写stop标记，会让交接误发保活许可。现在terminal事件先写绑定原代的私有终止标记，再争取manager租约；交接中的C2会看到标记，拒绝许可并收尾原任务。只有C2旧回执/进程与v2观测全部核实才释放；未知状态继续隔离。重复写已有事件在落终止标记前拒绝，不破坏已成功事件的只读复核。
- 成功kept/stopped后将确认退出的原controller/worker登记退役，再记录complete和释放；guard自身退出留给更外层owner，不在自身组内等自己退出。v2授权摘要不是实时授权凭据，真实配置与权限复核由复用的backend执行；撤权/到期后只核对原回执，不读取新token/重建worker。

**测试与边界：** 新增`test/worker-instance-events.test.cjs`及独立进程fixture，覆盖维护交接、同jobId接续、重复只读、stop/panic、撤权/到期后配置/socket已删除、控制器SIGKILL、终止覆盖许可、enabled但write改变、原代替换拒绝、伪protocol拒绝，以及quiesce期间急停阻止发许可。另在instances测试增加readonly租约不能stop；package纳入新源码/fixture静态检查。

独立guard进程通过IPC使用注入driver（不是原生systemd）；controller、worker、Unix RPC、loopback MCP和PID退出是实际结果。新会话查回原pending jobId，释放门控后成功，counter始终一个x；停止/急停关闭实际控制器与作业。unit/group/InvocationID由fixture登记和模拟，不能把它称作实机unit/公网验收或强同UID隔离。

**最终验证与实机收尾：**

| 验证 | 结果与证据范围 |
|---|---|
| 新增回归 | **12项**：11项v2事件/独立guard/MCP用例，1项readonly租约不能stop，纳入下述最终版本。 |
| 最终九文件针对性回归 | **144/144，exit0，165.72秒**；fail/cancelled/skipped均0，源码/权限前后相同。 |
| 全量串行回归 | **499/499，exit0，463.47秒**；fail/cancelled/skipped均0，与针对性及最终源码/权限一致。 |
| `npm run check`、新测试语法、`git diff --check` | **全部exit0**；最后文档更新后再做diff复核。 |
| 实机只读收尾 | 普通MCP/daemon loaded/inactive/MainPID0；worker、worker-controller、guard三个lab均not-found/inactive/MainPID0；Linger=no；6793/18793/18794无监听；三种fixture目录0，默认worker-lab状态未创建。 |

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-instance-events.test.cjs test/worker-instances.test.cjs test/worker-guard.test.cjs test/worker-guard-check.test.cjs test/worker-lifecycle.test.cjs test/worker-mcp.test.cjs test/worker-contract.test.cjs test/worker-prototype.test.cjs test/worker-deployment.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

证据：`~/.local/state/localbridge-linux/development-checks/worker-instance-events-0f57e55c-0cca-4a40-98b2-31ea2b0a0644/`，目录700/文件600，保存targeted/full原始日志、命令/耗时/退出码、源码/权限前后摘要、静态/实际收尾及summary.json索引。执行前load0.84、可用内存6856MiB、SoC约27°C，nice=10串行；收尾可用内存6784MiB、SoC约29°C，未运行硬件或真实系统服务动作。没有Git提交，保留既有改动。

早期事件10/10（两次）与v2双文件34/34为已审阅工具输出摘要，非最终版本原始日志；最终日志已另存。

**下一项与未完成：** v2协议已接线，但尚无原生systemd driver、自动调度/通知、真实控制组与外层超时验收，不能直接部署；正式跨MCP重启保活和日常常驻未交付。下一项先完成受限原生driver的本机实现/替身验证和具体的单次lab执行/回退清单（仅受限生成名字、完整原代检查、原截止、默认不执行实际方法），不直接开放新的执行CLI或切换后端。真正StartTransientUnit/StopUnit、安装unit与维护窗口仍需新明确授权；不因“继续”自动执行。

### P2-C3-A6完成记录：受限原生systemd适配层（2026-10-25，仅本机开发）

**本轮目标：** owner要求回到MCP服务功能落地，Cloudflare Quick (`--public`) 与 Tailscale (`--funnel`) 共用同一执行后端和停止语义。先完成P2执行层缺少的原生适配代码，保留默认Jobs，不改公网/业务/QA，不开启自启或linger，不安装/启停真实unit。`--funel`不是有效参数。

**实际代码与技术决策：**

- 新增`src/worker-systemd.cjs`，提供`createSystemdInstanceDriver`，可供现有v2 manager显式注入。registry必须为本项目创建的真实品牌对象；只查询账本已登记的完整原代描述、当前用户`user@UID.service`下的生成名字，拒绝任意业务服务名、当前进程及与自身控制组重叠的目标。原生driver应运行在三组之外的本机owner中；guard通过受限owner通道请求观测/停止，不能把driver直接放进它需要核查的自身组。此owner通道与启动编排尚未交付。
- 每次核对原boot、workspace目录inode、InvocationID、PID/start ticks/四个UID、manager层级及真实控制组，前后复查。兼容本板hybrid的systemd-v1及纯v2；只沿对应manager挂载查看原控制组和最多128个子目录，不把空MainPID、空父组或不可读目录当作全组已退出。旧组已删除也须先确认对应层级仍挂载、根组可读。
- 约束临时unit策略：KillMode=control-group、SendSIGKILL=yes、Restart=no、UMask=0077、NoNewPrivileges=yes，不允许BindsTo/PartOf或未知Requires，停止上限15秒/运行上限30分钟；guard收紧为5秒/60秒。这里是静态上限核查，不能代替launcher按原绝对截止生成剩余RuntimeMax和外层守卫验收。
- `allowStop`默认false，在任何原生访问前拒绝实际stop。只有本机代码显式启用、当前进程拥有有效execution lease、原代与此次选中generation一致时，才可提交固定argv的`systemctl --user --no-block stop <生成unit>`；不提供执行CLI或远程开关。manager补传原leaseId/generations，旧替身接口仍兼容。
- 接受停止请求不是完成证据。后续必须再次确认原进程不再运行且原组/子组为空，才返回成功；主进程已退出但同代unit有残留子进程时，仍视为未清理，可在同一受限路径停止。InvocationID被清空的inactive unit，只能在原PID已消失且旧组为空时确认旧资源不再运行，不伪称再次获取旧InvocationID。未知/换代/超时/权限错误保持未核实，manager租约隔离，禁止自动重试。
- 每次适配操作采用1秒总预算，短于外层manager的1.5秒；迟到的读取不能再发起stop。提交后的未知结果仍隔离，不能保证撤销已入队的systemd动作；真实unit的超时上限是第二道边界，待实机验证。原生适配manager标记`native-adapter-unaccepted`，deploymentReady与atomicSystemdStop继续false。
- 修正开发中发现的身份比较问题：进程的R/S调度状态和CPU计时会正常变化，身份核验只固定PID/boot/start ticks，避免随机误判换代；僵死/退出状态另行判断。没有放宽认证或项目权限。

**验证（10月25日执行，10月26日核对收尾）：** 十文件针对性165/165、全量520/520通过，fail/cancelled/skipped均0；当前源码/权限与最终测试快照一致。新增21项自动回归，使用真实私有registry与受控systemctl/proc/cgroup替身，覆盖原代停止、残留子组、换代、软ACK、inode/UID/boot/层级错误、默认拒绝、租约、未知状态及迟到动作。不是实机StopUnit或公网验收。初轮17/18、修正fixture后40/41、再定位调度状态比较18/20，随后20/20通过；最后补inactive清空与目录边界，最终版本以下述固定日志为准，保留失败事实。

**最终验证与证据：**

| 检查 | 结果 | 证据范围 |
|---|---|---|
| 十文件针对性回归 | **165/165，exit0，166.547秒** | 新增原生适配层21项+既有v2/v1/守卫/worker流程；systemd/proc/cgroup由受控替身提供 |
| 全量串行回归 | **520/520，exit0，471.541秒** | 本机自动化，fail/cancelled/skipped均0；不是公网验收 |
| 源码/权限摘要 | **一致** | 针对性与全量前后、两轮之间一致；10月26日再次核对当前源码/权限 |
| `npm run check`、新测试语法与最终`git diff --check` | **exit0** | 静态检查；没有依赖安装 |
| 真实systemd只读路径 | **exit0** | 使用合成登记身份，实际查询不存在的生成unit与真实systemd-v1挂载/空组；未创建/停止unit，不能证明曾有真实worker或真实停止成功 |
| 10月26日只读收尾 | **预期停用状态** | 普通MCP/daemon loaded/inactive/MainPID0，三个lab unit not-found/inactive/MainPID0；v2临时unit列表为空，Linger=no，6793/18793/18794无监听，相关fixture为空，默认worker-lab未创建 |

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-systemd.test.cjs test/worker-instance-events.test.cjs test/worker-instances.test.cjs test/worker-guard.test.cjs test/worker-guard-check.test.cjs test/worker-lifecycle.test.cjs test/worker-mcp.test.cjs test/worker-contract.test.cjs test/worker-prototype.test.cjs test/worker-deployment.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`；静态`npm run check`。

私有证据：`~/.local/state/localbridge-linux/development-checks/worker-systemd-b5551d8d-b8cb-4f13-9e28-6085d59ed82e/`（目录700/文件600），含targeted/full原始日志、命令/退出码/耗时、源码及权限前后摘要、native-readonly、static、postcheck与summary.json。10月26日的设备快照仅描述当时状态，不冒充10月25日连续运行或到期收尾证据。没有本轮真实StopUnit/公网测试或Git提交，既有修改保留。

**下一项按优先级执行：**

1. **P2-C3-A7：本机启动编排。** 实现一个运行owner按原截止生成worker/controller/guard临时unit参数、启动顺序/登记/失败回退；先替身加现有真实loopback MCP集成，不开放公网、不碰业务/持久unit。不能把本适配层单独装进ExecStopPost。
2. **P2-C3-B：单次真实本机lab验收。** 待启动器完整且维护范围确认，再创建自己的生成unit，实测进程组分离、同jobId维护接续及停止/急停/撤权/到期/控制器硬退出；只使用小型合成命令，不用真实项目/硬件或公网。未知残留停止自动推进并保留诊断。
3. **P2正式接入：** 将通过验收的后端接入普通bridge/lb，统一Quick/Named/Funnel的start/stop/panic/期限语义；先本机双入口适配测试，再授权短期网页实测。不能仅因域名固定就承诺命令重启保活。
4. 最后再处理Tailscale日常启动体验、常驻和最后登录退出策略。持久身份复用与MCP窗口token/期限分别管理；启用自启、linger和长期公开仍须明确部署选择。

### P2-C3-A7本机启动编排记录（2026-10-26）：短窗口流程完成，正式运行时未接入

**本轮范围：** 按下一项完善LocalBridge执行层。新增本机代码注入的编排器，不提供执行CLI或远程后端开关，不调用真实systemd启动/停止、不改业务/QA/公网/账号/linger，不修改外部验收工程。普通start/bridge/lb仍为进程内Jobs；两种公网入口继续共用现有工具。

**主要修改：**

- `src/worker-launch.cjs`新增`createInstanceLauncher`，只接受已品牌校验的私有registry和显式driver。先为三角色登记一次性生成名；按worker → guard → controller启动并读回身份，绑定原boot/root inode/PID启动标记/InvocationID/控制组与原授权摘要；每角色就绪后再次逐项核验，全数通过才admit控制器。RuntimeMax在提交前按原绝对截止及单调时钟剩余量缩短，不以编排耗时续期。
- controller在准备阶段必须维持admissionClosed。ready回包固定role/generation/InvocationID/worker runtime/原deadline/authorizationHash，不能仅凭“启动请求已接受”或ready=true放行。driver的accepted=false只允许表示已确认未派发动作；抛异常、丢响应、裸ACK、错误身份、迟到结果及admit结果未知均视为不确定。
- 700私有目录中保存600权限`launch-owner.json`及原子更新的`launch-status.json`，固定本次owner进程身份、原context、启动代号、尝试角色/阶段；不含token/命令输出，不复制工程。已有账本/owner或失败状态不自动接管、续期、重跑或删除。遇超时发AbortSignal并停止后续推进；driver必须在实际变更边界遵守signal和原截止，不能声称通用Promise可以撤销已派发动作。
- `src/worker-instances.cjs`为普通manager增加启动门禁：旧registry没有启动记录时保持兼容；有记录的实例必须admitted才允许取得正常execution lease，前后各复核一次。中途失败、未知归属或guard未就绪时不能绕过launcher开始管理；不会为了门禁拒绝而遗留它新建的已知空租约。
- 确认未派发的拒绝或已核实的未就绪可执行有序回退：取得本进程execution lease，仅对已绑定原代按controller → worker → guard回收，逐一核实PID/组空，再记录retired/complete和释放。无法验证的ACK、残留组、超时或换代保留活动租约/未完成记录，禁止继续自动stop。已经入队但结果未知的启动不按名字盲目清理。
- `src/worker-prototype.cjs`增加仅本机函数可传的合法UUID运行标识（不传仍随机生成）。这样owner能在启动前固定context中的worker runtime，再由真实RPC读回核验。没有新增配置/MCP字段或放宽原鉴权，非法UUID在创建worker前拒绝。

**发现的设计限制与处理：** A6实验guard的RuntimeMax上限为60秒，它是执行守卫的预算，不能假装成30分钟待命守卫。因此本编排器只接受剩余3～60秒的独立lab窗口；更长或已过期窗口在创建owner/启动进程前明确拒绝`WORKER_LAUNCH_LAB_WINDOW_REQUIRED`。这不改变普通MCP窗口/命令时限，也不表示正式保活已完成。长期待命、触发后60秒执行、三组外owner通道及原生启动driver仍需完成；不能直接进入生产或把此限制悄悄放宽。

**测试进展：** 新增`test/worker-launch.test.cjs`与`test/fixtures/worker-launch-role.cjs`，17项新回归已通过，十一文件针对性182/182（185.711秒）通过，源码/权限前后一致；全量537/537（492.280秒）通过，fail/cancelled/skipped均0；最终固定日志见下表。最初12/13，真实集成返回ready=false；首次未保存完整错误码，根因未能确认，随后该场景单独复跑通过。精简fixture使其只在对应角色启动/放行时加载所需模块后13/13，补边界后17/17通过；不把此调整当作首次失败根因已经证实。没有提高原预算、跳过失败或削弱权限。

新集成实际创建worker/guard fixture/controller三个子进程，controller放行前不开MCP监听，worker私有RPC实际读回指定runtime；放行后使用真实loopback MCP写入任务、沙箱执行、另一会话查同jobId、结束后核对counter只有一个x。unit名/InvocationID/控制组和guard待命由fixture模拟，不能称作真实unit启动、真实控制组回收、真实guard事件触发或公网验收。不是MCP控制器进程重启的新增验收；已有A5交接矩阵另行回归。

**最终验证与证据：**

| 检查 | 结果 | 类型与边界 |
|---|---|---|
| 新增编排回归 | **17项**，纳入最终回归 | 确定拒绝/部分启动回收、未知响应/迟到ACK、就绪/授权/换代、guard消失、owner权限/root inode、时钟回退、启动竞争与manager门禁 |
| 十一文件针对性 | **182/182，exit0，185.711秒** | 新启动器及旧原生适配/v2/v1/守卫/worker完整矩阵；实际systemd由替身提供 |
| 全量串行 | **537/537，exit0，492.280秒** | fail/cancelled/skipped均0，未观察到回归退化；本机测试不代替公网验收 |
| 源码/权限摘要 | **一致** | 两轮前后及两轮之间、最终当前源码一致；普通文档不计入测试源码快照，最终另存SHA |
| 静态与差异检查 | **exit0** | `npm run check`、新测试/fixture语法、最终`git diff --check` |
| 新本机MCP集成 | **通过** | 三个真实子进程、实际worker RPC/loopback MCP/沙箱命令/新会话原jobId；guard职责及unit/cgroup身份由fixture模拟，无控制器进程重启或公网新证据 |
| 实机只读收尾 | **预期停用状态** | 普通MCP/daemon loaded/inactive/MainPID0；三个lab unit not-found/inactive/MainPID0，v2 unit列表为空；Linger=no，6793/18793/18794无监听，相关fixture为空，默认worker-lab未创建 |

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-launch.test.cjs test/worker-systemd.test.cjs test/worker-instance-events.test.cjs test/worker-instances.test.cjs test/worker-guard.test.cjs test/worker-guard-check.test.cjs test/worker-lifecycle.test.cjs test/worker-mcp.test.cjs test/worker-contract.test.cjs test/worker-prototype.test.cjs test/worker-deployment.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

私有证据：`~/.local/state/localbridge-linux/development-checks/worker-launch-c6189e3f-86dc-4802-940a-bc69f009867a/`，目录700/文件600，含targeted/full原始日志、命令/退出码/耗时、源码及权限前后摘要、preflight/static/postcheck/final-diff及summary.json。早期12/13、单独复跑1/1、13/13与17/17仅为已审阅工具输出摘要，不冒充存有原始日志。设备低负载、可用内存约6.7GiB，nice=10串行；收尾SoC约33°C。未安装依赖、运行硬件、公开入口、启停真实unit或Git提交，既有修改保留。

**下一步（按优先级，A7整体尚未完成）：**

1. 明确并实现三组之外的owner运行通道、guard待命/事件触发契约与控制器admission前生命周期登记。必须先解决“60秒执行预算从何时开始”、守卫本身退出由谁核实、owner消失时谁兜底，不能直接延长A6的guard RuntimeMax或把其当作常驻服务。涉及正式生命周期方案调整时提交具体评审，再实现原生start driver；当前只有代码注入driver，不接受任意远程可执行模块。
2. 完成运行时后再做一次受限、真实本机合成unit验收：按原期限创建/登记/回退、原jobId维护接续、stop/panic/到期/撤权/硬退出；需具体维护范围确认，不随“继续”启停真实服务。
3. 本机验收通过后，将正式执行后端统一接入普通bridge/lb，再分别验证Cloudflare Quick/Named和Funnel的连接/停止行为。最后讨论日常常驻/最后登录存活与公网窗口，不抢先做隧道使用体验旁支。

### Milestone M-PERF-01：登记性能诊断闭环（2026-11-05，已完成）

**批次选择：** 当前未完成主阶段仍是P2正式命令保活；原C3-A45要求先细分paused核验成本，尚不具备直接部署条件。按新AGENTS规范，把相关任务合为一个可实际使用的诊断子系统：真实角色采样→严格固定格式→跨策略/场景汇总→本机CLI→停止/异常回收→统一测试。本里程碑完成不等于整个P2、500ms性能目标或正式跨MCP重启保活完成。

| 批次任务 | 完成内容 |
|---|---|
| 采样器与格式 | 52个固定指标，包含scope/state验证回调、entry scope、registry、配置、进程身份及state/ledger/proc/root等I/O。记录calls/failed/inFlight/totalUs/maxUs，限定计数/时间/快照大小；拒绝未知字段、任意路径/凭据/异常文本。冻结停止快照，迟到结果不改写它。 |
| 真实子角色接入 | 只通过fixture显式argv预加载，不增加生产环境变量、RPC/MCP工具或授权开关。保留真实冻结reader和同一budget对象，已有条件及异常身份不变；结束/失败恢复钩子。原故障注入与成本采样不能同时接线。 |
| 汇总与接口 | 按v3/v4/v5、short/normal、controller/guard分别保留ACK、登记、截止关闭、可用/在途/饱和成本、worker存活和回收结果；保留包含嵌套调用的语义，不能相加伪算总耗时。 |
| 本机执行工具 | `scripts/registration-profile.cjs`支持`--policy all/v3/v4/v5`、`--samples 1/2`、`--baseline`、`--hierarchy unified-v2/systemd-v1`和help。最多12场景串行；不接受业务工程目录、任意命令/unit/module或续期参数，生成小型临时工程。 |
| 生命周期与资源 | 采样IPC不保持到期角色存活；自然退出发送最后快照。start/stop请求有界且清除断链/同步发送失败的监听器与计时器。仅跟踪本次ChildProcess，等待close回收stdio，TERM后必要时有界KILL；不能核实则报失败，不伪称清理。句柄关闭立即释放引用，最多256个并发句柄；饱和/截取时在途明确标记。CLI实际SIGTERM已验证exit130、aborted报告和回收。 |
| 验证与文档 | 批次结束统一执行单元/接口/真实本机子进程集成、原链路兼容及实际CLI；发现问题后集中修正并验证。新增工具说明见`docs/REGISTRATION_PROFILING.md`；未把开发过程加回新手指南。 |

**主要代码：** 新增`test/fixtures/worker-registration-cost.cjs`、`worker-registration-cost-preload.cjs`、`worker-registration-benchmark.cjs`、`worker-fixture-process.cjs`及`scripts/registration-profile.cjs`；整合既有control/pair/readiness三个fixture；新增`test/worker-registration-cost.test.cjs`及`test/worker-registration-profile.test.cjs`。生产`src/`和已有工具参数/权限/登记格式未修改。

**实际验证：**

| 项目 | 结果及边界 |
|---|---|
| 首轮批次回归 | 318/319，exit1，85.195秒；新测试误用异常文本匹配业务code，原实现正确返回`WORKER_PAUSED_STATE_OPTIONS_INVALID`。修正该断言，并完善句柄生命周期统计，保留原日志。 |
| 十文件相关回归 | **322/322，exit0，84.661秒**，fail/cancelled/skipped均0；新模块、诊断/时序/策略/state/ledger/boundary/native-control/control-observation。不是全仓全量。 |
| 最终新模块验证 | **23/23，exit0，34.575秒**；在上述组后补强IPC同步失败、并发句柄上限与真实CLI取消。包含v3/v4/v5真实角色、到期IPC退出、v1替身基线、API中止及CLI在真实子进程启动后SIGTERM。相关旧模块没有因此修改。 |
| 原流程定向 | **9/10，exit1，54.927秒**；唯一失败为原short absolute pause在第二角色ACK前到期/ECONNRESET。DIAG1 timeout、两层级v3/v4/v5正常登记、原A28读次数、PR2状态/账本组合恢复均通过。没有改/跳过原500ms断言，不报整体全绿。 |
| 实际CLI采样 | exit0，27.425秒，6场景；正常登记3/3，短窗完整握手0/3、预期截止关闭3/3，两角色快照可用、所有fixture回收完成。exit0只表示诊断条件满足。 |
| 实际CLI基线 | exit0，27.112秒，6场景；正常登记3/3，短窗完整握手0/3、预期截止关闭3/3，回收完成；基线无新增成本钩子，仍有原serverTiming/fixture开销。 |
| 静态 | npm run check exit0（9.651秒），另对全部新增/修改CJS执行node --check；新文档bash命令语法、文件权限、最终diff及用户原有修改保护检查通过。 |

各组重叠，不相加冒称全量；最终新模块组覆盖最后的补强版本，八个原相关模块的结果取十文件组。未执行真实systemd manager、公网MCP、真实硬件或全仓全量；不据此证明正式命令保活或长期稳定。已有两个严格500ms测试保留，本次只复测其中选定场景，没有刷绿。

**成本证据与解释：** 采样组一个v3正常样本中，controller整个观察区间约2.55秒：scope回调70次、registry.check 702次、registry.read 495次、proc读取1188次；proc类累计约915ms，而state/ledger打开累计各约12ms。它说明必须继续区分校验链的proc/I/O成本，不能只盯state/ledger文件重开。**这不是单次prepare数据，也不是互斥CPU占比**：包含背景轮询、并行及嵌套；部分停止快照仍有在途项，报告已标记inFlight，未把未完成部分记为完整耗时。小样本与观察者开销不能用于策略排名或宣布根因彻底解决。

**使用及重复验证：**

```bash
LB_NODE=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node
nice -n 10 "$LB_NODE" scripts/registration-profile.cjs --policy all --samples 1
nice -n 10 "$LB_NODE" scripts/registration-profile.cjs --policy all --samples 1 --baseline
nice -n 10 "$LB_NODE" --test --test-concurrency=1 \
  test/worker-registration-cost.test.cjs test/worker-registration-profile.test.cjs
```

详细命令、原始日志/CLI JSON、各轮退出码/耗时与源码/测试快照在`~/.local/state/localbridge-linux/development-checks/registration-milestone-a2b51ef5-3b67-471d-9f6f-a02cb96de57e/`（目录700、文件600）。仅私有合成fixture，没有复制或修改业务工程。开始负载约0.45、available约6.3GiB；nice=10、功能测试串行。结束只读复核普通MCP与私有daemon均inactive/MainPID0，6793/18793/18794无监听，Linger=no；未启停或公开，已有功能不等于在线。

**用户改动与Git：** 开始即发现文档移动/删除、AGENTS.md及新的根目录指南等未提交改动；原样保留、不替用户整理或覆盖。本次按根AGENTS边界未执行git add/commit/push；源码与文档改动留待用户审阅。

### Milestone M-PERF-02：核验I/O成本优化与原期限验收（2026-11-05）

**状态：成本细分、实现优化、兼容整合和统一验证已交付；原500ms性能目标未达标，不能标记整个P2完成。** 按AGENTS将依赖任务合为一个批次，功能开发后统一测试及文档更新。仅在本机合成fixture开发，管理器仍是替身。

| 批次任务 | 实际交付及边界 |
|---|---|
| proc成本细分 | 固定快照v2增加boot/stat/status读取指标，共55项；保留原proc合计。严格解析旧v1的52项，拒绝错配/未知字段；汇总以null表示旧细分未知。新旧IPC、实际子角色和CLI贯通，不记录路径/PID/内容/令牌。 |
| 元数据分配优化 | `Registry.read`从每次固定清零65537字节，改为按stat大小+1分配，小文件使用小缓冲；stat只作分配提示。发生增长只扩展一次到原65537字节上限，避免逐级扩容。始终读取到EOF或原哨兵，保留open/no-follow、权限、链接数、JSON、大小拒绝及finally关闭和错误优先规则。小文件正常读取次数不变，增长可能多一次分段读取；不宣称减少了安全观察次数。 |
| I/O调度评估 | 原v4/v5已并发处理获准的独立读取且等待所有已开始操作收尾；默认v3有固定先后/早拒绝约束。未进一步并发化或缓存registry.check/process/config/root结果。简单替换I/O接口的小样本波动不足以证明稳定收益，未采纳；保留所有读前/读后、原时钟/截止、16次state和各一次重开及未知lease规则。 |
| 固定回归 | 新增9项registry读取场景：UTF-8及部分读取/新鲜结果、stat后增长、恰好上限/越界、截断/坏JSON、读取失败及关闭错误；另补旧新格式混淆拒绝、未知细分和实际proc分类测试。真实角色检查新指标，原观察顺序/进程UID/兄弟读取排空及共享恢复预算继续验证。 |

**修改模块：** `src/worker-instances.cjs`；`test/fixtures/worker-registration-cost.cjs`及`worker-registration-benchmark.cjs`；`test/worker-instances.test.cjs`、`worker-registration-cost.test.cjs`、`worker-registration-profile.test.cjs`；使用说明`docs/REGISTRATION_PROFILING.md`。没有新增普通工具、控制请求或登记证明版本；诊断快照v2不等于控制协议升级。

**最终固定源码验证：**

| 验证 | 真实结果 |
|---|---|
| 九文件核心单元/接口/本机集成 | **337/337，exit0，67.954秒**；实例管理、私有状态错误、成本采样及真实角色、state/ledger/策略边界、拒绝诊断；fail/cancelled/skipped均0。 |
| 原登记链路定向 | **16/18，exit1，85.512秒**；六个两层级正常登记、八项原进程/请求观察及错误排空、原A28读数、state/ledger组合恢复通过。失败为两个原500ms严格用例：`short absolute pause`（ECONNRESET）、`DIAG1 timeout`（BARRIER_REFUSED），均在第二角色ACK前到期，未修改/跳过断言。 |
| 实际CLI采样 | exit0，26.591秒；v3/v4/v5各短/正常共6场景，正常登记3/3，短窗完整握手0/3、原截止关闭3/3；两角色新快照和回收均核实。 |
| 实际CLI基线 | exit0，26.620秒；同样6场景，正常3/3、短窗完整握手0/3、截止关闭3/3，回收完成。基线指无新增采样，并非修改前源码；CLI exit0不代表短窗握手成功。 |
| 静态 | `npm run check` exit0，9.015秒；补查修改CJS、文档命令语法及diff/权限/用户文件保护，见证据目录。 |

首组334/334验证了初稿；随后将增长分支从逐级扩容简化为一次扩容。首次登记组17/18期间源码快照变化，仅保留诊断，不作为最终版本验收；以上337/337及16/18才是固定最终源码的统一结果。各组重叠，不相加冒称全仓全量，已知短窗失败不重复刷绿。未做真实systemd、公网MCP、真实硬件或全仓全量测试。

**成本结论：** 新v3正常controller样本观察区间内registry.check 718次、boot读取882次（累计828079µs）、进程stat/status各164次（累计171912/183868µs），全部proc读取1210次（累计1192874µs）。这进一步把主要重复I/O指向新鲜boot/进程核验链，而非仅state/ledger打开。数据包含背景轮询及嵌套，部分快照仍有inFlight，不能相加算CPU占比、当单次prepare、给策略排名或推断分配优化带来加速。原A28仍为state 5、ledger 2、registry.check 73、registry.read 47、owner 11，检查数没有减少。

**剩余问题及安全边界：** 500ms共同预算仍不能可靠容纳双方完整核验；小缓冲分配只减少小文件的分配/清零，不能根治调度时延。这里是未接普通MCP的worker本机登记，不是公网15/30分钟窗口。正式跨MCP重启命令保活、owner/guard事件、READY/admission、真实manager及正式后端接入仍未交付。没有启停真实服务、开公网、改业务/QA/账号/linger；普通服务与专用daemon只读复核均inactive/MainPID0，Linger=no。已有用户文档移动、删除及未提交文件保留；按AGENTS不自动Git提交。

**证据与复现：** 私有目录`~/.local/state/localbridge-linux/development-checks/io-milestone-949872df-becf-4fec-aff3-7e66e9ab05dd/`，700/600，保存每条命令/退出码/耗时、原始日志和src/test/scripts前后SHA及权限。nice=10串行，开始load约0.37、available约6189MiB；没有依赖安装或业务工程拷贝。CLI及测试用法见`docs/REGISTRATION_PROFILING.md`。

### Milestone M-PERF-03：新鲜proc读取实现与预算收敛（2026-11-05）

**交付状态：读取模块、热点适配、复现工具及统一验证完成；跨策略短窗稳定性仅部分改善，不宣称根治或整个P2完成。** 全部开发在本机合成fixture，管理器仍替身。先比较候选，再接入有收益的实现，最后统一验证；未新增控制模式、登记证明版本或权限例外。

| 闭环任务 | 实际实现 |
|---|---|
| 固定I/O对照 | 新增`scripts/proc-read-profile.cjs`：仅本进程boot/stat/status，固定5轮×每实现每类64次、交替顺序且串行；公开Node API、相同身份字段核对、固定JSON，仅支持默认运行/help，拒绝任意PID/命令/参数，不输出身份值或文件内容。 |
| 候选选择 | FileHandle/Promise逐步读取的探索样本收益不稳定，stat/status有退化，未采用。最终回调候选三次独立对照中，boot中位耗时比分别0.629/0.744/0.689，stat为0.706/0.756/0.911，status为0.735/0.665/0.654；更快轮数boot为5/4/5、stat为5/5/4、status为5/4/5。仅是本机Node24.21.0小样本循环，不是端到端加速比、长期SLO或其他版本保证。 |
| 新鲜读取模块 | `src/worker-proc.cjs`限定固定boot路径及数字PID的stat/status；公开回调open/read/close，每操作独立fd和4KiB缓冲，完整读到EOF后关闭，分块正确拼接UTF-8，不把4KiB当作文件上限。不缓存结果/身份、不共享fd、不重跑。省去通用readFile选择缓冲策略的内部fstat，不删除任何项目权限/身份/读前读后检查。 |
| 异常与资源 | 打开失败原样传播；读失败仍关闭且不重试；关闭失败不能报成功。读/关同时失败保留读错误优先、code及两错误，兼容已有AggregateError；同步read失败和关闭未结束时的状态也覆盖。 |
| 热点整合 | worker-prototype进程身份、registry boot及guard boot改用新模块；随后完成registration-gate/submission的status热点。保留processIdentity历史self输入；真实systemd注入读取接口、旧staged路径及普通MCP/Jobs后端未切换。A38故障注入改拦实际proc reader，原观察顺序、UID拒绝、兄弟排空断言保留。 |
| 成本采样兼容 | fixture预加载在角色捕获函数之前包装新适配器，同时保留旧readFile。一次逻辑proc.read涵盖open/分块/EOF/close，只计一次；不把分块读重复记入原逻辑指标。原v2/55指标、v1解析和共享budget身份保持，无新远程工具。 |

**代码文件：** 新增`src/worker-proc.cjs`、`scripts/proc-read-profile.cjs`、`test/worker-proc.test.cjs`；整合`src/worker-prototype.cjs`、`worker-instances.cjs`、`worker-guard.cjs`、`worker-registration-gate.cjs`、`worker-submission.cjs`；修改成本fixture及对应cost/control-registration测试，`package.json`补入两新增运行文件的语法检查。使用说明集中更新`docs/REGISTRATION_PROFILING.md`，没有修改新手指南或用户文档移动。

**最终源码统一验证（均nice=10串行）：**

| 项目 | 结果及解释 |
|---|---|
| 十三文件核心/单元/接口/本机集成 | **394/394，exit0，116.781秒**；包含真实worker任务、撤权/到期/stop/panic、提交入口、新proc读器、原状态/账本/策略及诊断回归；fail/cancelled/skipped均0。 |
| 登记整文件回归 | **135/135，exit0，502.822秒**，未使用name过滤。默认/v4/v5、两层级正常登记、认证/证明/nonce/模式、丢失ACK、变更授权、未知lease、发布冲突及共享恢复预算覆盖；fail/cancelled/skipped均0。 |
| 严格与观察场景分开 | 两个原严格500ms用例本次通过，未改其断言；同一整文件中的三策略观察用例双ACK为v3=true、v4=false、v5=true，但全部仍按原截止关闭。观察用例本来验证关闭，不以135/135掩盖v4握手失败。 |
| 最终CLI采样 | exit0，23.835秒，6场景；正常登记3/3；短窗双ACK **1/3**（v3成功，v4/v5在第二ACK前到期）、原截止关闭3/3；两角色快照及本次fixture回收核实。 |
| 最终CLI基线 | exit0，23.051秒，6场景；正常登记3/3、短窗双ACK **3/3**、原截止关闭3/3，回收核实；仅关闭新增成本钩子，仍有原timing/fixture开销，不是修改前源码对照。 |
| 真实内核fd收尾 | 192次boot/status读取，进程fd计数21→21，exit0，0.243秒；仅本机proc读取，无MCP或systemd操作。 |
| 静态 | `npm run check` exit0，9.154秒；新增reader/CLI已进入该检查。另检查修改CJS、文档bash语法、diff、权限及用户文件保护，见私有证据。 |

中间仅boot/stat接入版本核心381/381、登记定向18/18；CLI采样与基线短窗均2/3，证据促使追加已测稳的status热点。最终394/394和整文件135/135覆盖该追加版本；前后版本不混算、不相加冒称全仓全量。原A28检查数仍state 5、ledger 2、registry.check 73、registry.read 47、owner 11，组合恢复仍state 9/ledger 3；没有用少查/缓存或扩恢复预算换取时延。未执行真实systemd manager、公网MCP、真实硬件或全仓全量测试。

**当前限制与判断：** 公共I/O实现替换已降低新鲜proc读取开销，历史默认严格用例此次恢复，但采样开销与调度波动仍能使v4/v5耗尽共同500ms。全通过不代表硬实时保证，继续保留原严格用例及两侧证据；不扩期限、改测试预期、缓存授权或再加reader/证明版本。正常登记仍按原最多15秒机制通过，READY/admission仍关闭；正式跨MCP重启命令保活与owner/guard事件、真实driver和正式后端接线仍未交付。

**证据：** `~/.local/state/localbridge-linux/development-checks/proc-milestone-b28b6b85-76f1-4e09-bb2d-10346f2c414f/`，目录700/文件600，含候选对照、全部原始日志、命令/退出码/耗时及源码/测试前后SHA和权限。固定源码验证后集中更新文档。开始load约0.27、available约6210MiB；没有复制业务工程、安装依赖、启停真实unit/公网、变更业务/QA/账号/linger或Git提交。用户已有删除/移动和未提交文件保留。收尾只读复核普通服务与私有daemon均inactive/MainPID0，6793/18793/18794无监听，Linger=no。

### Milestone M-P2-OWNER-01：owner/guard模型审计、状态机与离线验收（2026-11-05）

**批次完成：已授权模型内的缺陷修复、可执行验收及下一原生通道的完整设计均已交付；不将P2或正式跨重启保活标为完成。** 审阅A8/A9原授权、当前staged/event-readiness/native-control/instance-events/manager代码后，确认A8本机模型可继续维护，原E1新增事件传输仍明确要求先批准。具体状态机、实施边界和失败矩阵集中在`docs/DUAL_AGENT_REVIEW_2026-10-15.md`的同名Milestone节，不再新增reader/登记版本微任务。

| 合并任务 | 实际交付 |
|---|---|
| 运行通道核查 | 区分注入notify/execute与真实READY/控制组验收；原生入口目前没有事件接收器，登记快照不是动作许可，普通manager仍要求admitted。原owner死亡原始PID兜底仅存在fixture，未知租约不接管。 |
| 作用域/请求一致性修复 | `src/worker-staged.cjs`构造时严格解析、保存并冻结独立三代对象；首次异步I/O前固定请求去重身份及嵌套动作数据。调用方后续修改对象不会改变原桥接代号、原请求内容或重复识别。保留四操作、租约/品牌、16KiB、64项mutation缓存及原期限/身份校验。畸形、循环和超限请求在动作/缓存前拒绝。 |
| 关键回归 | `test/worker-staged.test.cjs`新增四项，前三项修改前确定失败；覆盖代号修改、异步期间参数修改、嵌套lease修改，以及畸形/循环/超限输入。 |
| 离线闭环工具 | `scripts/worker-owner-review.cjs`、`test/fixtures/worker-owner-review.cjs`、`test/worker-owner-review.test.cjs`；十场景覆盖待命/60秒预算、重复/冲突、双时钟延迟、原T+60封顶、过期kept拒绝、回退、断连非死亡和错binding。虚拟时钟与合成角色，回调仅计数，无socket/事件文件/服务动作，输出明确标为existing-A8-injected-model；原生能力标记均false。`package.json`补入新CLI/fixture语法检查。 |
| 状态机与完整后继范围 | 区分原生starting/bound/registering、模型armed/executing/complete/unverified、未来receipt-only；固定原T、执行≤60秒且≤T+60、owner观察≤T+70；毫秒/微秒单位和原锚点不得混用或重置。将下一E1的认证/传输/回执/幂等/丢ACK/关闭/负例统一成一批，E2执行/READY/外部退出另行评审。 |

**批次统一测试（Node24、nice10、串行测试）：**

- 修改前原始复现：三项0/3，exit1；保留失败日志，不将其当作最终失败。
- 修复后八文件相关单元/接口/本机集成 **139/139，exit0，202.449秒**，fail/cancelled/skipped均0。文件为`worker-owner-review`、`worker-staged`、`worker-instance-events`、`worker-guard`、`worker-launch`、`worker-event-readiness`、`worker-deployment`、`worker-instances`测试；含真实本机MCP沙箱编辑/同作业接续、原owner退出和未知租约保留fixture。systemd/manager仍替身，非真实服务验收。
- 独立运行`node scripts/worker-owner-review.cjs`：**10/10模型场景，exit0，0.336秒**；不把该10项与139项相加冒称更多独立回归，也不称为原生事件验收。
- `npm run check`：exit0，9.538秒；补充修改/新增测试语法、文档命令和`git diff --check`验证。源码/测试在批次测试前后摘要一致。

复现相关测试：

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
PATH=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin:$PATH nice -n 10 node --test --test-concurrency=1 test/worker-owner-review.test.cjs test/worker-staged.test.cjs test/worker-instance-events.test.cjs test/worker-guard.test.cjs test/worker-launch.test.cjs test/worker-event-readiness.test.cjs test/worker-deployment.test.cjs test/worker-instances.test.cjs
```

证据：`~/.local/state/localbridge-linux/development-checks/owner-milestone-085210d4-66f9-4270-b6b1-ffeaa2734987/`，700目录/600文件，含修改前失败、最终统一测试、CLI、静态及源码/测试前后SHA与权限。开始load约0.17、MemAvailable约6852MiB，未进行硬件/并发压测。没有全仓全量测试、原生unit或公网验收，原500ms波动仍是已知限制；用户原有文档移动/删除和未提交代码保留，不修改业务/QA/账号/linger、不启停真实服务或Git提交。

### Milestone M-P2-EVENT-01：E1本机投递、持久回执与异常关闭（2026-11-05）

**明确授权已取得：** owner答复“同意，完成 E1 本机开发与统一回归（推荐）”，覆盖已审阅六项方案。**功能实现与E1故障矩阵已交付；整链组合稳定性尚有旧登记前置失败，不能标为P2完成或正式保活可用。** 未实现E2事件执行/真实READY/admission，也未部署原生unit、普通MCP/Jobs后端或公网。

| 合并Task | 实际实现/修改 |
|---|---|
| 登记/身份核验整合 | 新增`src/worker-event-scope.cjs`，抽取原只读review的scope核验；owner默认语义保持，guard额外验证自身就是原绑定PID/boot/start。`worker-event-readiness.cjs`继续进行原driver/激活/RPC及前后核验，报告不是可转交的执行许可。 |
| 端到端私有通道 | 新增`src/worker-event-channel.cjs`，显式工厂`createOwnerEventChannel`与`startGuardEventReceiver`。独立事件协议v1、原700目录内600 Unix socket/offer/receipt、独立能力值及scopeHash，固定投递/只读查询，不复用工作区令牌、不允许任意命令/unit/路径。原owner及三角色身份、运行/launch/三代、root/授权/登记证明及三个原socket重新核验。 |
| 回执与恢复闭环 | 一次独占fsync发布、一事件且精确重复不改inode；冲突拒绝。丢ACK只返回unknown，原owner可显式查询同一事件，确认前不能再次投递；不自动重连、重投或接管。received只表示确认收到，executed/ready/admitted/deploymentReady恒false，没有普通动作租约。 |
| 时限与资源 | 消息/回复及各新增元数据≤4KiB，一个活动请求、最多四个短连接；请求/连接≤1秒，初始化/操作≤5秒且受原T约束。原双时钟锚点和已观测更早截止不延长；250ms后台只读检查配合原截止timer，不占用60秒执行预算。文件/身份/授权/租约/终止/时钟异常关闭，部分/未知记录保留。 |
| 异常收尾 | Node正常close会自动unlink绑定路径，已用独立探针确认可能删替换文件；改为持有目录fd的proc路径绑定，排空自身回调后撤销绑定路径，再按发布socket inode显式清理，替换路径保留并报unverified。owner仅撤销自己原offer，持久receipt保留；原owner实际死亡只关闭接收器，不执行stop事件。保持同UID合作边界，不宣称防同账号绕过/root。 |
| 可执行验收 | 新增`test/worker-event-channel.test.cjs`的35项场景、两个固定fixture `worker-event-entry.cjs`/`worker-event-owner.cjs`；启动fixture增加默认false的eventGuard，仅显式测试在原guard同一进程内组合既有控制入口与E1。三登记策略/两cgroup替身视图兼容；没有修改正式submitter或普通start参数。package检查纳入新增运行文件。 |

**实际统一验证（Node24、nice10、串行）：**

| 阶段 | 真实结果 |
|---|---|
| 初始E1文件 | 22/31，191.382秒；9项错误断言误把发送前拒绝当作应该返回unknown。修正为要求拒绝，没有弱化产品检查。 |
| 第一批六文件 | 121/124，356.361秒；两项正常登记前置失败（旧review捕获LEDGER_OBSERVATION/CURRENT/IDENTITY），另一项为owner死亡测试过早删除目录引起ENOTEMPTY。已改为先验证原进程退出再清理，并核实清理自己的晚到receipt/audit残留。 |
| 最终源码六文件 | **124/125，exit1，415.789秒**。E1为34/35，其他90/90，失败/跳过不能隐藏。唯一失败在mono-back场景创建E1之前：旧v3 guard登记拒绝STATE_FILE/NAMED/IDENTITY，failureStage=registration，三角色已bound。旧断言/期限/门禁保持，不能写成全绿。 |
| 最终源码一次定向 | mono-back **1/1，exit0，4.382秒**，未自动重跑启动或整个批次。不能将分次结果拼成一次125/125，也不能据此销掉登记不稳定问题。 |
| 静态/差异/资源 | `npm run check` exit0，7.941秒；新测试语法、文档bash、diff、新文件644、前后源码SHA及用户文件保护核验。最终原MCP/daemon状态、监听与linger只读收尾另存证据。 |

统一测试文件：`worker-event-channel`、`worker-event-readiness`、`worker-native-startup`、`worker-staged`、`worker-launch`、`worker-deployment`。本机真实Node/Unix通信、原owner真实SIGKILL、旧MCP沙箱任务接续集成；systemd/cgroup/manager为替身，无真实服务或公网验收，不是全仓全量。完整复现命令和设计集中在`docs/DUAL_AGENT_REVIEW_2026-10-15.md`的M-P2-EVENT-01节。

**遗留：** 正常窗口旧v3登记也会遇到state/ledger路径身份观察拒绝，不能继续只归为500ms余量不足。失败在E1创建前，未证明由scope提取造成，也不能归因公网/负载或用单项随后成功代替解决。E1只确认收到，现有普通MCP/Jobs、默认控制入口及真正事件执行仍未接入；命令跨MCP重启保活未实现。新能力保持仅本机显式原型，不需要Arena/ChatGPT公网复测。

**证据：** `~/.local/state/localbridge-linux/development-checks/event-milestone-ff13ea3d-dd66-4f55-80b2-5fd64e72542a/`，目录700/文件600，含各次失败/最终日志、命令/退出码/耗时、源码与测试前后摘要、静态/单项及收尾。预检load约0.33、MemAvailable约6.65GiB；未安装依赖、复制业务工程、操作硬件或更改业务/QA/账号/linger，未启停真实unit、开公网或Git提交，用户文档移动/删除与已有未提交代码均保留。

### Milestone M-P2-REG-01：正常登记发布、诊断与E1组合核查（2026-11-05）

**批次状态：确定性复现、可独立修复的诊断缺陷、端到端检查和本机验证已交付；默认策略的正常窗口稳定性未解决，保留待评审，不将P2或正式保活标为完成。** 原规划要求“涉及默认策略、恢复边界、额外协调消息或生命周期门禁改变时，先形成具体方案评审”，本批次未越过这一边界。

| 闭环Task | 实际交付/结论 |
|---|---|
| 确定性根因复现 | `test/fixtures/worker-registration-interleaving.cjs`：真实fstat取得快照后、NAMED/CURRENT路径观察前安排真实rename，不伪造Stat；覆盖三策略、state/ledger、两检查点及五种变更，原15秒scope、不改reader。60项符合原接受/拒绝规则。说明普通正常窗口也存在竞争，延长500ms不能消除该窗口；不声称逐时刻重现历史每次失败。 |
| 三策略边界对照 | 每策略8项相同JSON/合法转换：v3接受0/8、v4接受4/8（仅state）、v5接受8/8；每策略12项错误数据/撤权/权限负例全部拒绝。矩阵“通过”包含预期拒绝，不等于旧v3已修复；state/ledger各一次恢复和state16次限制保持。 |
| 发布端核查 | 六个实际正常样本从空ledger初始化之后观察：各2次state发布、8次ledger写入，所有ledger内容确实改变，末两次为active/complete。starting→registering及执行占用/完成是原持久契约，未发现可直接删掉的冗余发布，不用原地覆盖、跳过持久记录或少查身份刷绿。采样影响调度，不能给出长期可靠性排名。 |
| 实际诊断修复 | `src/worker-native-startup.cjs`此前丢弃登记内层diagnostic，只报registration。现经`worker-control-diagnostics.cjs`新增白名单函数，返回/落盘可选registrationFailure：内层阶段、固定step/cause、两角色准备/完成状态及有界耗时。不复制错误/路径/token，不提供许可。新增真实LEASE_HELD注入验证返回和磁盘一致且不重放/放行。 |
| 诊断稳健性 | 新摘要每个不可信字段只读一次，防getter检查后变值泄漏非白名单内容；新增定向用例修改前0/1，修复后通过。原拒绝日志格式及读取者语义保持。owner死亡fixture也补固定阶段及安全拒绝摘要，避免只显示OWNER_FIXTURE_REFUSED。 |
| 完整链路工具 | `scripts/registration-event-check.cjs`及`test/fixtures/worker-registration-event-check.cjs`：固定有界参数，先交错矩阵，再串行执行三策略正常登记→E1一次投递→精确重复→只读查询→关闭/保留回执→回收。最多每策略2例，不接受工程/命令/unit/端口，不自动重试、回退或续期。输出固定分类、发布计数、缺失与失败阶段；不是真实systemd或公网验收。 |
| 回归/集成 | 新增`test/worker-registration-workflow.test.cjs`；package语法检查纳入新CLI/fixture，沿用既有E1与启动fixture。工具使用集中追加`docs/REGISTRATION_PROFILING.md`第6节；没有改新手指南/README/用户目录移动或本轮外新增的.gitignore修改。 |

**实际测试（Node24、nice10、串行；分次记录，不拼计数）：**

| 验证 | 实际结果 |
|---|---|
| 七文件相关批次 | **320/323，exit1，335.474秒**；两项旧review在E1前登记失败，均捕获LEDGER_OBSERVATION的CURRENT/NAMED身份拒绝；一项owner死亡fixture仅报REFUSED，证据不足不强行归因，同步改进了其诊断。保留失败日志及原断言，非全绿。 |
| 最终相关三文件 | **44/44，exit0，72.107秒**；含诊断旧回归、native启动、60项矩阵的新断言、默认及显式v4/v5完整E1链路、故障摘要传递、参数/中止/字段快照保护。fail/cancelled/skipped均0。 |
| 新CLI实际运行 | `node scripts/registration-event-check.cjs --samples 2`，**exit0，43.198秒**：60项交错符合预期，v3/v4/v5各2个完整链路，共6/6，回执/原期限/未admission及回收核实。小样本不否定默认v3的设计性拒绝，不是修改前/后性能比。 |
| 失败场景一次复核 | 原owner死亡、旧review event/authorization变化 **3/3，exit0，18.333秒**。同源码既可成功也会在登记前失败，不把这次通过当作销案或一次323/323。没有自动重跑启动、删除或改宽断言。 |
| 静态 | `npm run check` exit0，10.592秒；补充新测试/fixture语法、文档命令、diff、源码前后摘要、权限和用户文件保护核验。未运行全仓全量、真实systemd或公网。 |

**代码/证据边界：** 生产代码只改失败摘要函数与native启动失败传播；未修改state/ledger读器、gate、coordinator发布/顺序、普通MCP/Jobs及任何现有默认策略。证据目录`~/.local/state/localbridge-linux/development-checks/registration-event-milestone-c5a2cd10-3a48-4712-8dd9-7e4e0b4a5113/`，700目录/600文件，含首批失败、字段快照前后复现、最终相关测试、CLI原始JSON、一次复核、静态和收尾。预检load约1.14、MemAvailable约5.99GiB；未安装依赖、复制业务工程、操作硬件、修改业务/QA/账号/linger、启停真实服务、开公网或Git提交。既有README/.gitignore/文档移动及未提交代码保留。

**未解决：** 原v3选择“发现路径身份错位即拒绝”的契约，因此正常rename也可失败；v4不覆盖ledger这一路径。没有证据支持通过删除必要发布或扩大时限根治，不能把观察者/外网/机器负载作为未经证明的原因。现有v5已能有界覆盖本次确定性的state和ledger窗口，但多次替换、错误身份/权限或原T到期仍会拒绝，不是零拒绝或硬实时保证。正式跨MCP重启保活、E2执行/READY、真实控制组退出和后端接线仍未交付。

**Milestone M-P2-REG-02授权方案（2026-11-06已批准并实施）：仅本机启动组合采用现有v5默认并验证兼容。** 不新增reader/控制请求/证明版本；先复用已明确批准并实现的LIR1策略，而不是再给v3增加恢复补丁。

1. 仅将`createNativeStartup`未传registrationPolicy时的默认值从现有v3改为现有v5/LIR1；不改变导出的REGISTRATION_POLICY常量，不修改独立control submitter/coordinator、普通MCP/Jobs等其他默认值。生产服务不会自动切换或重启。
2. 所选策略仍由现有启动组合一致传入两个控制角色、coordinator与证明校验；不接受混合证明、旧证明重放或新owner接管。显式v3/v4参数继续可用，原不确定拒绝和诊断保留。
3. state/ledger各一次重开、一次有界身份复核、state16次、原T、15秒登记窗口、角色身份/权限/原时钟、未知租约/停止约束均保持；不让收到事件变成执行/READY/admission，不新增回退或重试。
4. 审核省略/null参数的fixture：原来意在测v3的用例改为显式REGISTRATION_POLICY并保留，新增默认确实为v5且与显式v5一致的身份/证明断言；不能用默认变化悄悄消除旧策略回归或隐藏其拒绝。
5. 合并默认接线、兼容旧策略、安全负例、真实本机登记→E1→关闭、固定小样本及统一回归为一个批次，再集中更新文档；如实记录仍出现的拒绝，不把v5小样本通过写成根治所有竞争。
6. 范围仅本机Node/私有RPC及替身manager，不启停真实unit/daemon、接普通MCP/Jobs、开放公网、改业务/QA/账号/linger或Git提交。该默认策略改变由用户明确答复“同意，完成本机默认策略与兼容回归（推荐）”授权；没有扩展到其他默认值或减少暂停期间检查。


### Milestone M-P2-REG-02：本机默认v5与旧策略兼容（2026-11-06）

**批次完成：** 授权范围内的默认接线、兼容保留、证明核验和完整E1验证已交付；旧策略历史竞争仍保留，不标为全仓全绿、P2完成或正式保活可用。

| Task | 实际修改与验收 |
|---|---|
| 默认接线 | `src/worker-native-startup.cjs`仅将解构默认值改为现有`LIR1_REGISTRATION_POLICY`。沿用现有双角色submitter/coordinator传参，无新协议、回退或重试。显式null/未知值仍拒绝。 |
| 身份及证明 | `test/worker-native-startup.test.cjs`增加两种管理器替身层级，分别省略/显式undefined；核对双角色request v5、完整原owner记录（含PID身份/时钟锚点）、原context/截止、record/commit v3与原proof哈希；错误策略或owner不能匹配。显式v4/v5测试保留，原v3两层级改为明确参数。 |
| 旧策略覆盖 | `test/worker-event-channel.test.cjs`原默认正常链路改为显式v3，另增真正省略策略的默认链路；`worker-event-readiness.test.cjs`原两层级旧策略测试明确v3。其余意在测试当前默认的E1权限/超时/关闭负例使用v5；独立fixture、CLI的显式三策略选择和低层工厂未改。 |
| 边界与整链 | 统一覆盖真实本机Node/Unix RPC、原owner死亡、丢ACK只读查询、重复/冲突、权限/根目录/身份漂移、原截止、未知租约、未READY/admit；reader/policy负例和原恢复额度保留。小样本CLI显式v3/v4/v5各2次登记→E1→关闭/回收。 |

**实际测试（Node24、nice10、串行；各次独立记录）：**

| 命令/范围 | 结果 |
|---|---|
| `node --test --test-concurrency=1 test/worker-native-startup.test.cjs test/worker-registration-workflow.test.cjs test/worker-control-diagnostics.test.cjs test/worker-registration-state.test.cjs test/worker-registration-ledger.test.cjs test/worker-registration-policy.test.cjs test/worker-event-channel.test.cjs test/worker-event-readiness.test.cjs` | **337/341，exit1，362.026秒**。两项显式v3 review在bootstrap-prepare前置失败，两角色分别捕获`LEDGER_OBSERVATION/CURRENT/IDENTITY`，沿用旧策略保守拒绝。另两项新增默认证明测试错误地把完整owner记录与嵌套PID记录比较；实际已登记成功，是本次测试编写错误。保留首批日志，不把失败改成预期通过。 |
| 修正断言后 `node --test --test-concurrency=1 test/worker-native-startup.test.cjs` | **18/18，exit0，46.592秒**；核对完整owner记录，变更负例也定位到真实嵌套PID身份。默认v5两层级、显式v3/v4/v5、未知租约、无效策略及启动失败保护通过。未重复整组刷绿，不宣称341/341。 |
| `node scripts/registration-event-check.cjs --samples 2` | **exit0，39.778秒**；60项交错符合各原策略（包含旧策略预期拒绝），三策略各2个实际链路，合计**6/6**，回执保留、未admission和回收核实。工具明确选择策略，不能当作6次默认v5；默认E1另由统一测试覆盖。 |
| `npm run check`及补充语法/diff/保护核验 | exit0，11.036秒；三项修改测试补充语法通过，diff通过、用户文件摘要保持、暂存区为空。相对REG-01最终源码，仅native-startup生产文件改变；真实MCP/Tailscale用户服务inactive/MainPID0，Linger=no，6793/18793/18794无监听，无本批次Node子进程残留。没有新增依赖或需要编译的模块。 |

**证据：** `~/.local/state/localbridge-linux/development-checks/registration-default-milestone-b63dce99-8cb2-4f7d-9760-49af08bfe8f1/`（目录700、文件600），保留统一失败、修正后整文件、CLI原始JSON、静态及文件保护检查。预检load1.12/0.52/0.31、可用内存约6.5GiB；测试串行低优先级。没有修改用户README/.gitignore/新手指南移动、业务/QA、账号/linger、真实服务或公网，没有Git提交。

**限制与下一完整批次：** 默认v5覆盖已复现的单次合法原子替换窗口，并非零拒绝保证；超额替换、权限/身份变化、原截止仍拒绝。显式v3/v4保留原限制，不用兼容一词承诺它们稳定成功。正式命令跨MCP重启保活、E2事件执行、READY/admission、真实控制组排空和普通后端接线仍未实现。下一建议 **M-P2-EVENT-02：E2执行许可与关闭闭环设计评审**，集中审查registering下事件许可、原T/执行≤60秒、owner死亡/未知租约、动作幂等及外部退出证明，形成完整故障矩阵与接口契约后再申请具体实施授权；不把E1回执当作执行许可。旧的REG-01“默认待评审”描述是历史状态，由本节批准与实际交付取代。


### Milestone M-P2-EVENT-02：E2执行许可与关闭闭环设计审查（2026-11-06）

**设计批次完成，E2运行时未实施。** 执行REG-02规划的设计评审阶段，并完成不改变门禁的既有模型诊断改进。明确区分“签收”“动作发出”“原进程退出”“原控制组空”的证据；不把离线模型通过写成原生执行、READY或正式保活已通过。

| 合并Task | 实际交付 |
|---|---|
| 实现约束审计 | 核对`worker-event-{channel,scope,readiness}`、`worker-native-control`、`worker-submission`、`worker-instances`、`worker-staged`、`worker-guard`、`worker-instance-events`和systemd策略。普通租约在registering拒绝、bootstrap仅只读、E1 scope依赖原T前完整快照；不能把E1 receipt接到旧runner就宣布可执行。 |
| 已有模型核查 | 修改`test/fixtures/worker-owner-review.cjs`和`test/worker-owner-review.test.cjs`，由10场景扩至17：通知失败不执行、执行失败不重放、超时晚到不覆盖、dispose晚到不执行、T前保留，以及“notify回调不证明READY”“panic回调kept不证明停止”两项反例。后两项通过只表示准确记录现有模型契约，不是原生验收。未改变`src/`或既有A8行为。 |
| 报告准确性 | 原CLI说`NATIVE_EVENT_DELIVERY_NOT_AUTHORIZED`已过时：E1已有明确授权。现改为固定`NATIVE_EVENT_TRANSPORT_NOT_EXERCISED_BY_MODEL`，新增两条固定`nativeAcceptanceGaps`；模型不调用E1，原生能力/deployment标记保持false，不携带路径/身份/异常文本。 |
| 完整E2设计 | 沿用`docs/DUAL_AGENT_REVIEW_2026-10-15.md`新增M-P2-EVENT-02节：源码约束表、八项实施提案、阶段/证据契约和十一类故障矩阵。集中明确专用许可、与E1分离、READY独立观察、controller→worker顺序、一次执行、未知结果保留、原双时钟截止及外部guard退出证明。 |

**实际验证（Node24、nice10，测试串行）：**

| 命令/范围 | 结果 |
|---|---|
| `node --test --test-concurrency=1 test/worker-owner-review.test.cjs test/worker-staged.test.cjs test/worker-systemd-policy.test.cjs test/worker-guard.test.cjs test/worker-instance-events.test.cjs` | **62/62，exit0，82.458秒**；无失败/取消/跳过。覆盖模型、原bootstrap只读门禁、owner桥、已有guard和本机MCP沙箱/子进程接续回归；manager/cgroup均为替身，非真实systemd。 |
| `node scripts/worker-owner-review.cjs` | **17/17场景，exit0，0.276秒**；虚拟时钟、已有A8注入回调，无真实READY/服务动作/公网；反例不是新权限已实现。 |
| `npm run check` | **exit0，10.139秒**；另对修改测试执行语法检查、`git diff --check`及文件摘要/证据权限核验。 |

证据：`~/.local/state/localbridge-linux/development-checks/event-execution-design-770b21c0-4aaa-440e-8dfb-96bbcca915bf/`（目录700/文件600）。预检load0.05/0.06/0.33、可用内存约6.7GiB；未装依赖、复制业务工程、操作硬件、启停真实unit/daemon、开放公网、修改业务/QA/账号/linger或Git提交。已有用户README/.gitignore/文档移动与未提交代码保留。未运行全仓全量或重新验收旧v3登记竞争，REG-02的两项旧v3失败仍保留，未销案。

**下一完整实施批次 M-P2-EXEC-01（拟议，待明确批准）：** 八项可审查方案见上述评审文档；仅本机替身下实现默认关闭的终止闭环，包含原owner品牌许可、固定本代终止范围、独占执行记录/租约关联、notify与READY观察分离、controller→worker动作及外部guard退出核查、重复/丢确认/失败持久化和统一故障矩阵。首期不支持controller-exit保留，不接普通MCP/Jobs，不发送真实READY/操作真实服务或公网。对T前预授权的终止收尾、T后的固定本地到期事件、registering专用动作入口必须单独批准后才实现；当前普通“继续”不替代这项具体安全机制评审。owner死亡保持unknown且不自动接管，真实原生兜底、控制组竞态和正式跨重启接续另行验收。设计交付不表示此实施批次已经完成。


### Milestone M-P2-EXEC-01：本机专用终止执行与退出闭环（2026-11-06）

**授权批次已完成：** 用户明确批准M-P2-EVENT-02八项方案，答复“同意，仅本机开发与统一回归”。仅显式本机工厂/私有通信/替身manager，真实Node角色退出可验证；没有接普通MCP/Jobs，没有发送真实READY、启停真实服务或开放公网，不是正式跨MCP重启保活。

| 合并Task | 实际代码/功能 |
|---|---|
| 专用许可与默认隔离 | 新增`src/worker-terminal.cjs`，`createTerminalLabDriver`只接受显式替身并拒绝原生systemd品牌；`prepareTerminalExecution`要求原owner、真实v5登记、原scope/root/权限/双时钟，独占offer、共同≤5秒准备与两角色接入后返回原进程内不可由JSON重建的一次性permit。普通manager无需也不接受新布尔绕过。 |
| 原角色接入 | `startTerminalRole`在原controller/guard测试包装进程内启动600 Unix端点，arm时显式让出旧只读控制端点；消息严格、≤4KiB、请求≤1秒、不接受命令/任意unit。`worker-event-scope.cjs`复用完整只读校验，新增只用于v5准备的terminal scope（可核验原controller自身）；E1遇terminal offer拒绝，旧owner/guard读规则和无E2实例保持。 |
| 执行/READY顺序 | 首期仅stop/panic/expired/revoked；claim/专用lease绑定executionId/requestHash和原owner后，原guard模拟notify，原owner独立observeReady通过才能controller→worker操作及逐代退出/组空核验。已自主退出的原角色只观察，不要求重新stop。controller-exit/kept和混用旧E1事件拒绝，admitted/deploymentReady始终false。 |
| 截止/撤权 | 原T不变，新投递仅T前；`expire`只能用armed时固定本地模板，执行≤60秒且≤T+60，外部观察≤T+70。墙钟/单调锚点固定，回退拒绝。armed后只容许enabled/write/commands及派生commandMode撤销供原终止收尾，project/token/root/deadline等仍固定，host shell/desktop仍禁止，不授予新开发任务。 |
| 结果、恢复与退出 | offer/claim/result/finish/closed各600、≤4KiB；重复只查询原结果，无重通知/stop/续期。not-started/unknown/stopped区分，固定failureStage及各事实独立返回。finish先released=false，实际完成ledger与确切租约释放后才closed=true/verified=true；guard必须由原owner外部确认原代退出与组空后退休。claim/result篡改、未知lease、落盘/释放/ACK不确定均不能伪装成功。 |
| 集成与故障矩阵 | 新增`test/worker-terminal.test.cjs`及terminal-entry/fixture/owner三个fixture；既有native-startup fixture增加默认false的terminalRoles选择，保留原路径。真实原owner SIGKILL、私有RPC丢确认、真实测试子进程退出、替身READY/cgroup和原scope组合验证。package语法检查纳入新模块/fixture，无依赖变更。 |

**发现与处理：** 首批撤权用例因commands关闭后派生commandMode=disabled而在通知前拒绝，修复为校验它与commands一致，而不是忽略任意配置；同时正确处理worker按自身撤权规则已退出的情况，仍须原InvocationID/进程退出/组空证据。另一失败为fixture把原生driver引用覆盖成lab driver，现分开保存并真实验证拒绝原生品牌。补充防止提前释放/误报完成、篡改claim/result及外部退休guard的回归。没有删除原失败日志或放宽未知身份/租约检查。

**实际验证（Node24、nice10、串行）：**

| 命令/范围 | 实际结果 |
|---|---|
| 首条必要接线检查：`node --test --test-name-pattern='stop completes original-role' test/worker-terminal.test.cjs` | **1/1，exit0，7.850秒**，真实原角色正常链路。用于确认模块接线，非完整验收。 |
| `node --test --test-concurrency=1 test/worker-terminal.test.cjs test/worker-native-startup.test.cjs test/worker-event-channel.test.cjs test/worker-staged.test.cjs test/worker-instances.test.cjs test/worker-owner-review.test.cjs` | **138/140，exit1，452.067秒**；仅上述撤权校验及fixture错误两项失败。E1、旧实例/启动/owner模型保持原断言通过；保留首批结果。 |
| 修复/强化后：`node --test --test-concurrency=1 test/worker-terminal.test.cjs` | **31/31，exit0，192.233秒**，含四终止原因完整链路、专用许可/旧门禁、未知租约、两时钟、T/T+60/T+70、撤权、错root/owner/证明/socket、实际owner死亡、残留组、通知/动作/持久化/释放失败与超时晚到、篡改和私有RPC非法请求。 |
| 追加真实丢确认：`node --test --test-name-pattern='lost actual private RPC' test/worker-terminal.test.cjs` | **1/1，exit0，8.354秒**；在原guard进程截断实际Unix HTTP确认，notify可能发生但READY未确证、无停止动作；query/精确重复只读原结果，不再次通知。只改fixture注入和新增此测试，产品代码与31项验证时一致。 |
| `npm run check` | **exit0，9.230秒**；追加ACK fixture再作语法核验，另验diff、源码摘要与用户文件保护。未将分次结果拼成一次全仓全绿；没有运行全仓全部测试、真实systemd或公网验收。 |

**证据与设备边界：** `~/.local/state/localbridge-linux/development-checks/terminal-execution-3cf49b10-821e-4ea9-9cff-fa68354669f6/`（目录700/文件600），保留首批失败、最终模块、丢ACK、静态和收尾。预检load0.34/0.51/0.47、可用内存约6.7GiB；没有并发高负载测试、安装依赖、复制工程、摄像头/NPU、业务/QA/网络/账号/linger变化或Git提交。用户已有README/.gitignore/文档移动及未提交代码保留。完整API与证据语义集中在现有`docs/DUAL_AGENT_REVIEW_2026-10-15.md`的M-P2-EXEC-01节，不改新手指南。 收尾摘要核实：用户保护文件保持，既有src仅event-scope改变并新增terminal模块；最终测试后产品源码内容一致，新文件644、暂存区为空，无本批次存活Node子进程；真实MCP/Tailscale用户服务均inactive/MainPID0，6793/18793/18794无监听，Linger=no。

**当前限制：** 模块只以显式本机替身接入，不提供生产可用开关；同UID合作边界不隔离恶意同账号。原owner死亡保持unknown/原lease，不自动接管；controller-exit保留、MCP/设备重启后重建执行权、真实READY/硬期限/同名服务竞态/控制组排空及普通后端接线仍未实现。在途外部动作超时后可能完成，故不继续下一动作、保留actionMayHaveCompleted，不宣称取消已回滚动作。失败或部分完成记录/租约没有自动重跑、重置、回退或清理。之前旧v3竞争问题不在本批销案。

**下一完整Milestone M-P2-EXEC-02：终止结果只读诊断与隔离集成验收。** 复用固定记录，实现独立只读观察者，区分未开始/停止已核验/关闭未知/释放不确定/owner退出与记录缺失或篡改；覆盖原owner视角与独立观察者的一致性及保守错误返回，不重建permit、不notify/stop/解锁、不接普通后端或真实服务。若诊断揭示必须改变未知状态恢复或新增动作权限，先形成具体方案讨论；不继续增加登记reader版本或直接部署生产。


### Milestone M-P2-EXEC-02：终止结果只读诊断与隔离集成验收（2026-11-07）

**批次完成：** 按EXEC-01后继规划一次交付只读模块、摘要关联、原owner/独立观察者一致性、负例/异常与统一回归。没有新增动作权限、改变未知状态恢复或普通后端；原执行模块保持不变。接口与完整证据边界集中在`docs/DUAL_AGENT_REVIEW_2026-10-15.md`同名节。

| 合并Task | 实际修改/功能 |
|---|---|
| 原记录锚点 | 新增`src/worker-terminal-review.cjs`：`captureTerminalReviewAnchor`只在原owner完整v5、未执行的E2 scope中捕获固定SHA摘要/执行ID/三代与目录身份。原锚点可传给独立观察进程，无token/能力值，不是可重建的执行许可；不新增磁盘记录。 |
| 独立只读分类 | `inspectTerminalExecution`检查白名单固定记录、目录/文件身份、严格Schema、原event或hash关联、ledger/lease、claim/result/finish/closed链与原截止；返回prepared/claimed-incomplete/not-started/action-unknown/stopped-awaiting-close/release-unverified/closed-recorded或保守错误。prepared仅表示未执行记录存在，不证明两角色运行时armed。 |
| 多维事实 | ownerState（含exited/different-boot）、rootState、leaseState、failureStage、recordedFacts分别返回；即使记录完成也只标recordedCompletion，不推出原生退出或授予权限。executionVerified/actionsAllowed/permitReconstructed/nativeEvidence/deploymentReady始终false。未知lease/缺失或被替换记录不重试、不修复、不解锁。 |
| 读安全/隐私 | 700目录、600普通单链接文件，固定大小上限、NOFOLLOW/NONBLOCK/只读打开；两快照及最后快照不一致即拒绝。覆盖FIFO/符号硬链接/权限/超限/畸形JSON和null等；不输出原内容、路径、能力值或异常。错误字段一次取值，防getter检查后换值泄漏。读取可能有内核atime变化，不宣称文件系统绝对无元数据影响。 |
| 可重复验收 | 新增`test/worker-terminal-review.test.cjs`及review-records/process/owner三个fixture。合成持久记录覆盖分类/负例；真实Node/Unix RPC闭环由独立进程观察正常、丢确认、释放失败与原owner实际SIGKILL。package check纳入新模块/fixture；原terminal测试只增强一条失败断言的安全摘要，未改断言语义。 |

**本批问题与修复：** 首批11项新失败有两处摘要顺序原因：合成fixture未按原事件Schema的字段顺序计算requestHash；诊断器用Zod重排后的context对比原序列化摘要。分别规范化fixture事件、严格校验后保留原context进行原hash比较；未修改原摘要协议或放宽负例。补present null/false/0/数组、重启且旧PID不存在以及不可信异常字段的固定错误输出。

**实际测试（Node24、nice10、串行；分次记录）：**

| 命令/范围 | 实际结果 |
|---|---|
| `node --test --test-concurrency=1 test/worker-terminal-review.test.cjs test/worker-terminal.test.cjs test/worker-owner-review.test.cjs` | **58/70，exit1，230.232秒**；11项新诊断/fixture摘要顺序失败，另1项原终止READY负例在动作计数处失败（实际[]，预期notify/observe-ready），未发生停止。首批日志保留。 |
| 修复后 `node --test --test-concurrency=1 test/worker-terminal-review.test.cjs` | **42/42，exit0，34.558秒**；合成与真实独立观察者均验证；再补错误字段一次取值保护及failureStage输出后，同命令最终 **43/43，exit0，33.585秒**，无失败/取消/跳过。 |
| 原负例一次复核：`node --test --test-name-pattern='READY observation refusal' test/worker-terminal.test.cjs` | **1/1，exit0，7.807秒**。原执行源码未改，只增强失败断言打印固定结果摘要。首批没留下内层failureStage，证据不足，不归因于新诊断器/负载/网络，不据单次通过销案或拼成70/70。 |
| `npm run check` | **exit0，11.241秒**；另验新增测试/fixture语法、diff、文件保护与产品源码前后摘要。未跑全仓全量，未验收真实systemd/公网。 |

**证据/设备边界：** `~/.local/state/localbridge-linux/development-checks/terminal-review-540dcee3-da0a-4c40-b15f-345888a7f4fd/`（目录700/文件600），保留首批失败、两次修复后完整模块回归、单次原负例复核、静态和收尾。预检load0.32/0.15/0.13、可用内存约6.7GiB；只运行低优先级本机测试，无安装依赖、业务工程复制、硬件、真实服务/公网/业务/QA/账号/linger变化或Git提交。既有用户README/.gitignore/文档移动与未提交代码保留。收尾摘要核实：既有src内容全部保持，新增review模块与最终测试时内容一致，新文件644，暂存区为空，无本批次存活Node子进程；真实MCP/Tailscale用户服务inactive/MainPID0，6793/18793/18794无监听，Linger=no。

**限制与下一完整Milestone M-P2-EXEC-03：终止发布一致性与失败证据闭环。** 读器依赖调用者提供的原锚点，不是数字签名；无法认证同UID攻击者构造的自洽整套动态记录，输出始终不授予执行权。原owner退出/设备换boot仅只读报告，不恢复permit或清理租约；controller-exit保留、真实READY/控制组验收、普通后端和正式跨MCP重启保活仍未实现。下一批合并READY前拒绝的确定性复现、角色/持久状态/lease发布证据、安全失败摘要与独立观察集成验证；先根因核查，保持原断言/权限/截止。若确需修改发布协调或恢复权限，先提交具体方案讨论，不自动扩大reader预算或重试动作。


### Milestone M-P2-EXEC-03：终止发布一致性与失败证据闭环（2026-11-07）

**本批完成根因复现、安全诊断修复、owner/角色/独立观察证据串联及完整方案；发布窗口本身未修复。** 原规划要求涉及发布协调/恢复权限先讨论，因此没有以容忍空JSON、自动重读或放宽lease校验来销案。详细实现与下一方案在`docs/DUAL_AGENT_REVIEW_2026-10-15.md`的M-P2-EXEC-03/M-P2-PUB-01节。

| 合并Task | 实际交付 |
|---|---|
| 正常发布竞争确定性复现 | 新增`test/fixtures/worker-terminal-publication.cjs`及`test/worker-terminal-publication.test.cjs`：原owner真实O_EXCL打开lease后，延迟原FileHandle.writeFile，真实guard独立轮询；分别暴露空JSON/真实截断JSON，不伪造fd/stat/PID/读取结果。guard poll→PRIVATE_STATE_INVALID/LEASE/JSON关闭，owner notify→IDENTITY_CHANGED/not-started，通知/READY观察/stop均0，原lease保留。正常完整写入对照到达ready-observation/READY_UNVERIFIED。 |
| 固定诊断模块 | 新增`src/worker-terminal-diagnostics.cjs`与单元测试：固定分类、可选白名单privateState.kind/check、不可信字段只读取一次、不输出消息/路径/身份/token。一次性角色报告及可选观察回调；sync throw/async reject、stderr关闭不能跳过原清理或产生未处理error。报告不是许可。 |
| owner/角色接线 | `src/worker-terminal.cjs`增加角色轮询/请求/超时/监听失败安全报告，以及失败返回/私有result中的可选failure摘要；已有计时器仅补固定TIMEOUT元数据。原时长/发布顺序/动作/租约/读器规则保持。terminal-entry/fixture通过本机IPC捕获固定角色摘要，不传原异常。 |
| 独立观察一致性 | `worker-terminal-review.cjs`严格兼容旧无failure记录及新可选固定摘要，输出与owner失败摘要一致；额外/未知字段拒绝。补只读回归。旧严格reader二进制可能拒绝新可选字段，需配套本批模块；公开MCP工具接口未改，不静默降级安全校验。 |
| 未完成事项的可评审方案 | 一次执行发布屏障六项完整方案：固定prepare/finish、两角色暂停后再发布、原身份/权限/截止始终核验、完整重读后恢复、共同≤5秒且≤原执行预算、失败保留未知状态。未实施；不增加登记reader/证明版本、不拆多轮微型策略、不接生产。 |

**根因结论：** 独占创建防抢占名字，不能保证新路径的JSON已完整可见。角色拒绝不完整JSON符合原规则，但正常writer与轮询没有协调，因而存在合法操作造成关闭的窗口。测试证明该候选路径能够产生历史同型“无notify/observe-ready”表现；历史那次原日志无角色内层证据，不能宣称逐时刻完全同因。此缺陷与公网入口、隧道或延长窗口无直接已证关系，也不是单靠偶然复测通过可以排除。

**实际测试（Node24、nice10、串行）：**

| 命令/范围 | 实际结果 |
|---|---|
| 必要接线/复现：`node --test --test-concurrency=1 test/worker-terminal-publication.test.cjs` | **3/3，exit0，20.981秒**；两类真实不完整发布符合预期保守拒绝，完整发布对照到达预期READY负例。不是发布缺陷已修复。 |
| 统一回归：`node --test --test-concurrency=1 test/worker-terminal-diagnostics.test.cjs test/worker-terminal-publication.test.cjs test/worker-terminal.test.cjs test/worker-terminal-review.test.cjs` | **90/90，exit0，227.893秒**；失败/取消/跳过均0。包含空/截断窗口、正常对照、stderr失败/恶意getters、原E2完整终止、原READY负例、权限/身份/原时钟、实际owner死亡、未知lease/落盘/释放失败/丢ACK和独立观察一致性。固定角色/owner/observer摘要保存于原始日志，不打印路径/能力值。 |
| `npm run check` | **exit0，11.313秒**；新增测试语法、diff、源码/用户文件保护及测试进程收尾核验通过。不是全仓全量、真实systemd或公网验收。 |

证据：`~/.local/state/localbridge-linux/development-checks/terminal-publication-7354c43b-9e86-4021-8f8f-8b6719706b28/`（目录700/文件600），含首个真实复现、统一90项、静态、源码前后摘要和收尾。预检load0.00/0.11/0.30、可用内存约6.7GiB；未装依赖、复制业务工程、操作硬件、改业务/QA/账号/linger、启停真实服务/公网或Git提交。用户README/.gitignore/文档移动及未提交代码保留。收尾核实：既有src仅terminal与terminal-review改变并新增diagnostics，最终测试后源码一致，新文件644、暂存区为空，无本批次存活Node进程；真实MCP/Tailscale服务inactive/MainPID0，6793/18793/18794无监听，Linger=no。

**仍未解决：** 发布不完整JSON窗口保持原保守拒绝；准备前scope异常未必有角色报告，已存在result或持久化失败时晚到失败也不覆盖旧记录；一次性角色报告仅保留第一项拒绝，不能代替完整时序审计。新failure字段为本机私有可选诊断，不保证任意旧reader接受。原owner退出无接管、controller-exit保留、真实READY/控制组竞态、普通后端及正式跨MCP重启保活仍后置。

**后续方案状态：** 原M-P2-PUB-01六项方案已获用户明确授权，并完成下节实现及统一验证；上述“未修复/待批准”是EXEC-03交付时的历史状态。




### M-P2-PUB-01：本机E2配对发布屏障与异常关闭闭环（2026-11-07）

**已按用户“同意，仅本机完整开发与回归”的六项授权交付。** 合并准备/发布/完成协调、身份与期限核验、异常清理、诊断关联及回归验证；只接显式本机E2原型，未增加登记策略版本、真实动作入口或普通MCP/Jobs默认选择。

| 已完成功能 | 具体行为 |
|---|---|
| 配对准备 | 原owner预生成leaseId及同一event/requestHash/双时钟截止；通过原私有能力和固定端点取得controller、guard两个publish-prepare确认后，才独占写claim→lease→active ledger。ACK未知不补发、不继续写入。 |
| 暂停与恢复 | prepare等待先前轮询结束，busy期间不新开轮询，避免旧读取跨越ACK；暂停只跳过本次claim/lease/ledger，持续核验原owner/两角色、UID、root、固定证明与时钟。仅精确publish-finish可通过；两角色完整核验同一发布后，owner才继续模拟notify→独立READY→固定停止。 |
| 完整读取 | finish复核单链接/600/普通文件/大小、前后fd/path身份、JSON、原owner、精确claim/leaseId/原ledger及截止；固定本次lease摘要。终止模块租约使用NOFOLLOW/NONBLOCK有界读取，区分不存在与JSON null/false/0；prepare另检查claim/lease路径确实不存在，FIFO及未知记录保留并拒绝。原ledger 64KiB上限保持，新增消息/terminal元数据仍4KiB。 |
| 共同预算 | 从第一prepare前起共同≤5秒且≤原执行截止，单请求≤1秒；每角色使用共同截止与本机上限较早值，不刷新T/单调锚点。finish后仍守原执行截止，外部退出观察保留原T+70。无身份重试、文件重开恢复或登记额度增加。 |
| 失败关闭 | 准备/写入/完成阶段的丢ACK、部分写失败、冲突/并发、记录替换、owner死亡、时钟/期限异常不通知或执行新动作，不回退、重试、解锁或删除未知记录。未完成暂停在原共同窗口内关闭；已经完成的角色在检测失败记录/响应中断或原执行截止时关闭。并发stop共用同一清理Promise，等待自身socket清理；日志或观察回调失败不绕过清理。 |
| 诊断兼容 | 只读观察新增识别publication-prepare/publication-finish阶段，支持准备失败尚无claim的not-started记录；仍不重建permit或赋予动作权限。原CLAIM/lease/结果结构及普通MCP工具保持；使用更新的配套本机reader识别新阶段。 |

**主要文件：** `src/worker-terminal.cjs`、`src/worker-terminal-review.cjs`；`test/worker-terminal-publication.test.cjs`、`test/worker-terminal.test.cjs`及对应四个terminal fixtures。旧无协调writer只在测试直接复现，没有生产绕过选项。

**实际验证（Node24、nice10、单文件并发1，未跑全仓全量）：**

| 验证 | 结果 |
|---|---|
| 首批四文件统一回归 | **104/106，exit1，377.496秒**。两项旧writer负例未进入实际暂停钩子；已修正为真实数值O_EXCL打开，保留原拒绝断言。 |
| 屏障与故障矩阵四文件回归 | **115/116，exit1，447.746秒**。唯一失败在丢guard finish ACK用例的前置v5登记，finish-controls/finish-control/controller报告MISSING，E2尚未准备；该场景未执行，不能归因于屏障或称登记问题已解决。其余覆盖配对暂停、故障与独立观察；不与后一次拼计。 |
| 补路径存在性和非阻塞租约读取后，最终四文件统一回归 | **123/123，exit0，487.215秒**。新增null/false/0路径保留及FIFO租约拒绝，最终源码统一验证。 |
| `npm run check` | **exit0，11.172秒**；另核对新增测试语法、diff、文件保护、源码摘要及本机进程收尾。 |

统一命令：`node --test --test-concurrency=1 test/worker-terminal-diagnostics.test.cjs test/worker-terminal-publication.test.cjs test/worker-terminal.test.cjs test/worker-terminal-review.test.cjs`。初次3项接线检查因替身把未设置丢ACK模式也用于arm而失败，修正后3/3；上述首批失败亦保留，未删除旧负例刷绿。证据：`~/.local/state/localbridge-linux/development-checks/terminal-barrier-b3664ce3-8a0a-4275-9084-c1d76d2a5419/`（目录700、文件600），含各次原始日志、源码前后摘要及最终核查。

**限制：** 这是本机真实Node/Unix RPC/文件交错与替身manager测试，不是原生systemd/READY、真实控制组或公网验收。没有启停真实服务/daemon、开放公网、改业务/QA/账号/linger或提交Git；用户已有README、.gitignore、文档移动及未提交修改保留。原owner死亡不接管、不自动清未知lease；同UID恶意操作者仍不是隔离边界。中间统一验证出现一次前置v5登记finish-controls/MISSING，原角色内层时序证据不足，原因待核查；即使最终复测通过也不据此销案或承诺登记零失败。正式命令跨MCP重启保活仍未实现，不能将本机闭环当作产品已上线。

**后续方案状态：** M-P2-INTEGRATION-01已完成，实际内容、历史失败定位边界及统一回归见下节。

### M-P2-INTEGRATION-01：本机生命周期验收入口与安全诊断汇总（2026-11-07）

**已完成整批开发。** 按上一批规划，合并两条已有路径、关键故障场景、登记失败定位、原始返回标志验证、资源清理、命令行入口与回归。只使用真实本机Node/文件/Unix通信及替身manager/cgroup；没有增加登记reader/证明版本、恢复预算、执行权限或生产后端选择。

| Task | 实际交付 |
|---|---|
| 登记失败位置与时序 | coordinator失败摘要新增可选白名单operation：socket-stat、socket-attributes、barrier-rpc、barrier-response、proof-read及普通operation；旧摘要缺该字段仍兼容，不影响授权判断。fixture捕获每角色最多一条已解析拒绝/计时记录，加提交、进入、退出、启动结果及E2发布/模拟动作/清理的观察顺序，每例最多96条，不保存原始stderr、token、路径或PID。 |
| 两条完整本机路径 | 新增`node scripts/worker-lifecycle-check.cjs`。E1覆盖登记→收件→同事件重复/只读查询→通道关闭；E2覆盖登记→配对发布→模拟READY独立观察→controller/worker终止→外部guard关闭→原结果查询/只读观察。两条路径使用不同新建合成实例，不把E1回执升级为执行许可。 |
| 10场景与真实返回核验 | E1：normal/conflict/lost-ack/registration-socket-missing/registration-role-exit；E2：normal/ready-refused/lost-publish-ack/两种registration故障。额外核对实际startup/result/query的禁止admit标志、原registering阶段和动作是否可能完成，而不是仅报告固定evidence字段。 |
| 有界收尾与CLI | 每条只清理自身创建的ChildProcess对象，先SIGTERM、超出原fixture收尾预算才SIGKILL，等待退出后删除自身合成目录；未清理成功则整例失败，不删除未知生产租约。CLI仅接受固定path/scenario与1或2次样本，无目录、unit、命令或配置参数，不读取业务配置；收到中断不启动下一例，当前例返回后收尾。 |

**对历史MISSING的核查：** 确定性重现了两个不同前因：fixture只移动原controller的socket路径、不主动终止该进程，以及先终止原controller并等待其撤去socket；两者都可产生finish-controls/finish-control/controller/MISSING，现可标注operation=socket-stat，时序中分别在启动失败结果之后/之前观察到controller退出。这证明MISSING本身不足以判断原进程已死，也不能直接归因公网或网络。**未证明它们就是上一批自然出现的v5失败原因**，历史内层证据不足，继续保留为待定位。

**主要文件：** `src/worker-control-registration.cjs`、`src/worker-control-diagnostics.cjs`（仅诊断）；新增`scripts/worker-lifecycle-check.cjs`、`test/fixtures/worker-lifecycle-check.cjs`、`test/worker-lifecycle-check.test.cjs`；复用并适配既有startup/terminal/event/diagnostic fixtures，`package.json`静态检查纳入新入口。普通MCP/Jobs、v3/v4/v5门禁、原T与执行截止均未改变。

| 实际验证（Node24、nice10、串行） | 结果 |
|---|---|
| 接线与定位场景 | **5/5，exit0**；真实socket缺失候选、E2完整关闭、参数限制与诊断过滤。 |
| 四文件统一：`node --test --test-concurrency=1 test/worker-lifecycle-check.test.cjs test/worker-registration-workflow.test.cjs test/worker-native-startup.test.cjs test/worker-control-diagnostics.test.cjs` | **60/61，exit1，155.483秒**。新增15项全过；唯一失败为显式v3/systemd-v1原用例，controller在paused轮询时以LEDGER_OBSERVATION/NAMED/IDENTITY拒绝，coordinator报告bootstrap-prepare/ACQUIRE_UNVERIFIED。保留原断言，不重试或放宽策略；与历史v5/MISSING不是同一份证据。 |
| 补实际禁止admit/动作标志核验后：`node --test --test-concurrency=1 test/worker-lifecycle-check.test.cjs` | **15/15，exit0，69.265秒**；完整10场景、参数/隐私、取消清理、旧摘要兼容及观察回调失败。未与上一项拼成全绿。 |
| 最终真实CLI：`node scripts/worker-lifecycle-check.cjs --path both --scenario normal` | **2/2路径，exit0，15.096秒**，成功登记2次、清理2次，expectedRefusals=0。只是真实本机CLI/子进程，不是公网MCP/真实systemd验收。 |
| `npm run check` | **exit0，11.234秒**；另核对diff、源码摘要、文件保护及测试子进程清理。未运行全仓全量。 |

**用法与报告解释：** 默认跑10种场景；日常先用`--path both --scenario normal`。详细可复制命令、参数与字段说明见现有评审文档同名节。passed表示所选验收符合预期，包含安全拒绝；registrationSucceeded单独计成功登记，expectedRefusals仅计匹配的预期登记拒绝，其他故障看场景及明细。E1关闭的是收件通道；E2额外观察原角色退出，后者的manager/READY/cgroup仍为替身。观察数据可能影响时序，不作稳定性基准或原生动作证明。

证据：`~/.local/state/localbridge-linux/development-checks/lifecycle-integration-e6fc436f-9236-43ec-9e5d-55db1f6d8203/`（目录700、文件600），含首次失败与最终模块/CLI结果、源码前后摘要。预检load0.25/0.17/0.68、可用内存约6.7GiB。未安装依赖、复制业务工程、启停真实服务/daemon、开放公网、改业务/QA/账号/linger或Git提交；既有用户改动与文档移动保留。收尾只读核查：无本批存活子进程，新增文件644；MCP用户单元inactive/MainPID0、Tailscale用户单元failed/MainPID0，6793/18793/18794无监听，Linger=no。本批未操作真实单元，也未确定其failed原因。

**遗留与下一完整Milestone M-P2-STABILITY-01：正常v5登记故障的证据与修复闭环。** 新工具能分清故障位置，但历史v5/MISSING仍未确认根因；显式v3的合法原子替换拒绝仍存在，本批观察也可能影响竞争时序，不能据默认v5样本通过承诺零失败。下一批复用统一入口，关联正常v5路径原角色首次拒绝、socket消失与lease/ledger发布时序，对能确定复现的非授权语义缺陷修复并回归；不继续增加策略版本或无依据重试。涉及恢复额度/默认安全语义/原期限变化需具体评审。正式命令跨MCP重启保活、真实READY/控制组与受管服务/普通Jobs接入仍未实现或未验收，不在本批上线。

### M-P2-STABILITY-01：登记发布时序与租约失链故障证据（2026-11-07）

**状态：已完成可独立验收的故障定位模块；整个稳定性修复Milestone仍未完成。** 合并发布观察、原角色内层诊断、真实文件交错、父子进程故障关联和兼容验证，不为微任务另建编号。没有改变任何登记策略、证明格式、租约许可、恢复额度或原截止。

| 本批Task | 实际交付 |
|---|---|
| 内层租约拒绝诊断 | `src/worker-submission.cjs`保留原属性检查顺序、`WORKER_NATIVE_SCOPE_CHANGED`及拒绝行为，仅附加固定`leaseObservation={point:STAT,check:TYPE/UID/MODE/LINKS/SIZE}`。`src/worker-control-diagnostics.cjs`仅允许该详情伴随原ENTRY_SCOPE，旧无详情记录兼容；额外字段、混合详情、任意字符串和异常getter拒绝/丢弃，字段只读取一次。 |
| 发布与拒绝关联 | 新fixture观察登记请求、state/ledger原子rename、issued/proof独占创建与写完、lease创建/写完/unlink的父进程顺序；复用每例96条上限，不记录内容/路径/token/PID。现有生命周期CLI两路径均附加`registrationObservation`：完整性、发布观察数、原角色首次拒绝、拒绝前最后一条发布观察及是否在启动结果前观察到退出。只说明观察顺序，不宣称相邻事件有因果关系。 |
| 确定性真实文件回归 | 新`test/worker-registration-stability.test.cjs`直接让原scope观察真实失链fd；保留文件缺失=null、未完成JSON=原sentinel，以及坏权限/硬链接/超大文件拒绝。原controller用固定测试preload有界暂停自己的首次租约stat，父进程照常完成登记租约unlock后恢复stat，最终由原控制代码自行关闭socket。没有伪造stat/nlink、删除角色socket或杀角色制造错误。 |
| 集成与收尾 | `test/fixtures/worker-registration-publications.cjs`只观察自身合成目录固定文件，收尾恢复替换的方法；startup fixture在自身子进程清理后恢复观察器，失败也执行恢复。生命周期10场景保留并核对新报告；`package.json`纳入两个新fixture静态检查。 |

**确认的机制（本机受控场景）：** Linux删除文件名后，已打开的文件描述符仍能存在，其真实nlink变为0。原controller在paused登记轮询中检查这个fd，得到ENTRY_SCOPE与STAT/LINKS并按原规则关闭自己的控制socket；协调器之后确切在finish-controls/socket-stat遇到MISSING。该用例在原正常unlock之后观察socket自行消失，bootstrap ledger已complete且lease已不存在，READY/admission仍false。测试preload增加了本机IPC和调度间隙，可能保留进程存活，因此只证明原角色自行关闭端点，不把它当自然进程退出/性能证据。

**不能得出的结论：** 已证明这是一条无需公网参与、可导致相同外层错误的真实交错链；**未证明历史那次自然v5/MISSING就是此原因**，原证据仍不足。本批正常样本通过也不代表零失败；旧v3在合法原子替换时保守拒绝的历史记录不销案。固定属性详情LINKS本身不区分失链与额外硬链接，应结合受控文件操作或真实时序证据，不能据此自动清理/重试。

| 统一验证（Node24、nice10、串行） | 真实结果 |
|---|---|
| 七文件：stability、lifecycle-check、control-diagnostics、registration-workflow、native-startup、submission、native-control | **90/90，exit0，181.270秒**，fail/cancelled/skipped均0；覆盖最终5项新用例、旧v3/v4/默认v5、10场景和原权限/截止边界。没有运行全仓全量。 |
| 真实本机CLI：`node scripts/worker-lifecycle-check.cjs --path both --scenario normal` | **2/2，exit0，15.608秒**，登记2、清理2、预期拒绝0；E1/E2发布观察18/30条，均未丢记录。不是实际公网MCP或原生systemd/READY验收。 |
| `npm run check` | **exit0，11.531秒**；最终代码摘要与启动测试时一致。另核对diff、未暂存及自身测试子进程收尾。 |

开发中已有47/47统一组与5/5新增模块结果；最后扩展后的首次七文件运行只有部分日志、没有最终汇总/退出码，设备随后出现新启动周期，明确记为**中断/结果未知**。代码摘要确认未变化后才重新运行上述最终七文件；没有把中断计为通过，也没有覆盖原日志或拼接各次计数。证据：`~/.local/state/localbridge-linux/development-checks/registration-stability-f5deebe9-947e-4731-a705-87feff026601/`（700目录、600文件），含baseline/final-code摘要、各次命令/日志/退出码、重启后中断记录与最终核查。首次预检load0.74/0.54/0.52、可用内存约6.1GiB；恢复后约6.7GiB，未并发运行测试组。

**遗留与下一批：** M-P2-STABILITY-01中的登记成功率修复保持未完成，下一完整批次先形成**M-P2-STABILITY-02「登记租约释放协调评审与验收设计」**：复用现有成对暂停/原owner身份和原登记截止，审查如何在已登记的原lease释放临界段避免读者看到失链fd，明确失败/丢确认/撤权/到期/未知lease矩阵，再实现获授权的最小协调方案。不得直接忽略nlink=0、重试未知lease、重启角色或扩大恢复次数；现有批准的state/ledger重读不涵盖lease。改变暂停门禁/协调协议或租约读取语义须先具体评审，当前不实施。普通MCP/Jobs、真实服务/READY、公网、业务/QA/账号/linger均未接入或变更；正式命令跨MCP重启保活仍未交付。用户已有改动与文档移动保留，无Git暂存/提交。

### M-P2-STABILITY-02：登记租约释放协调评审与验收设计（2026-11-07）

**完整评审批次已完成；不把设计标为修复上线。** 本批合并调用链审计、具体接入/权限/时限设计、异常矩阵、真实现有行为回归和统一验证。上一批明确要求改变暂停门禁/协调协议/lease读取语义先具体评审，本批未实现这些例外。

| Task | 实际结果 |
|---|---|
| 释放位置及依赖 | 真实源码和完整v5启动确认：成功bootstrap manager.finish先保存complete ledger并释放lease；instance-events之后才返回进程内bootstrapReceipt；coordinator.scope.complete再生成最终proof。释放前issued已存在、lease精确匹配、proof不存在；释放后proof仍不存在。候选释放finish不能依赖未来proof，原最终proof/commit检查继续。 |
| 原安全门禁实测 | 新增`test/worker-registration-release-review.test.cjs`两项测试，其中一项串行覆盖旧fd失链后的缺失、同字节换inode、未知新租约和符号链接四种情况；原scope均拒绝STAT/LINKS，不删除/覆盖新路径及目标证据。不是新协调实现通过，也未证明历史自然失败同因。 |
| 具体候选设计 | 已写入`docs/DUAL_AGENT_REVIEW_2026-10-15.md`的M-P2-STABILITY-02七项方案：显式本机选择且默认false/只允许v5、绑定现有原角色请求hash、不新增reader/证明版本、原permit的一次性专用释放、先双ACK排空旧读再原unlock、限定lease读取暂停、释放后精确完整核验与原receipt/proof顺序、全异常关闭。 |
| 失败和兼容验收设计 | 列明默认/混合模式、丢ACK/重复/冲突、伪造许可或原身份变化、JSON null/false/空文件与替换路径、撤权/到期/死亡、普通mutation/失败acquire/E1/E2/Jobs及真实资源收尾矩阵。此矩阵供获批实施后执行，未虚构为本批已通过。 |

**实际验证（Node24、nice10、串行）：**

- `node --test --test-concurrency=1 test/worker-registration-release-review.test.cjs test/worker-registration-stability.test.cjs test/worker-control-diagnostics.test.cjs test/worker-instance-events.test.cjs test/worker-native-control.test.cjs`：**48/48，exit0，65.075秒**；fail/cancelled/skipped均0，包含真实Node/私有RPC与原释放路径、固定诊断和已有安全拒绝。
- `npm run check`：**exit0，11.556秒**；新测试文件`node --check`：**exit0，0.114秒**。生产源码、既有测试/脚本与本批baseline摘要一致，仅新增上述测试及修改两份相关文档；未重复跑全仓全量，也未进行公网MCP或真实systemd/READY验收。
- 设备预检load0.22/0.41/0.48、可用内存约6.7GiB；新文件644、证据目录700/文件600，diff与Git index及自身测试子进程收尾统一核对。原始日志/命令/退出码与摘要：`~/.local/state/localbridge-linux/development-checks/release-review-11080289-46d3-4ad9-aa41-c649ce13381a/`。

**下一完整批次 M-P2-STABILITY-03（待具体批准）：** 实施上文七项默认关闭的本机释放屏障并统一回归。共同窗口≤5秒且不超过原登记/角色/授权截止、每RPC≤1秒、消息≤2KiB，原state/ledger各一次重开和16次读取上限保持；两角色原owner/登记/lease/hash一致，例外只供原permit对应的成功bootstrap finish。默认v3/v4/v5及普通Registry.unlock不改；失败或未知不重发/重建lease/接管，不发布成功receipt/proof；不READY/admit，不接真实服务或普通MCP/Jobs。具体方案同时记录同UID协作模型局限。增加私有协调请求、角色请求可选字段和暂停期间lease读取例外属于前批要求具体评审的范围，**M-P2-STABILITY-02结束时尚未实施；owner随后已确认，下节M-P2-STABILITY-03记录实际接入**。该评审批次没有新增生产功能、改变许可、启停服务/daemon、开放公网、改业务/QA/账号/linger或Git提交；用户既有改动与文档移动保留。

### M-P2-STABILITY-03：默认关闭的本机bootstrap释放屏障（2026-11-07）

**已完成整批实现与统一回归。** owner明确批准“同意，仅本机完整开发与统一回归”，范围为既有评审文档M-P2-STABILITY-02七项方案。没有接生产后端/真实服务/公网或扩大权限；M-P2-STABILITY-01已确认释放竞态在显式新模式中修复，原历史自然失败仍不能回溯定因。

| Task | 实际交付 |
|---|---|
| 显式选择与绑定 | `createNativeStartup`/coordinator新增布尔`registrationReleaseCoordination=false`，true只接受v5；角色固定可选标记纳入已有请求hash，两角色/owner必须一致；v3/v4、缺标记的v5及普通默认请求保持原行为，无reader/证明版本升级。 |
| 原permit释放闭环 | 新`src/worker-registration-release.cjs`提供真实Unix RPC协调、原owner/身份/root/权限/三角色/固定记录检查、WeakMap能力及一次使用；bootstrap仅在真permit成功finish绑定确切原lease，manager在原complete ledger后调用，成功后才回到原receipt→最终proof/commit。普通Registry.unlock/mutation/失败acquire/quarantine不借新许可执行。 |
| 成对暂停和核验 | 新固定prepare/finish私有请求排空原gate队列后才ACK；只能以绑定原gate/spec/readers的能力临时暂停lease读取，其他scope验证和拒绝响应保持。双ACK后原owner再验作用域并单次unlock；两角色完整核验真实lease路径缺失及原issued/ledger，JSON null/false/空文件/替换路径不当作缺失。原最终登记、READY/admit门禁不变。 |
| 时限、异常及诊断 | 每RPC≤1秒、请求≤2KiB；共同窗口≤5秒且≤原登记/角色/授权T，文件系统unlock只使用共同剩余额度。state/ledger各一次重开和16次状态读取保持，无lease重试。失败保留实际证据，不重发/重建/接管或补成功proof；新增白名单releaseStage贯穿原返回/私有结果，角色固定RELEASE_CHECK，无原异常/凭据输出。 |
| 真实子进程与兼容 | 新主测试28项及补集成4项，含旧fd在ACK前真实结束、暂停期间无lease打开、ACK错误/超时/重放、原owner实际SIGKILL、角色退出、共同截止、两侧未知路径/撤权/root变更；新模式E1/E2完成原完整链和查询无重放。旧模式失链→MISSING严格回归及普通事件/manager行为保留。 |

**关键文件：** 新`src/worker-registration-release.cjs`；适配`worker-native-startup`、`native-control`、`control-observation`、`control-registration`、`registration-policy`、`registration-gate`、`submission`、`bootstrap`、`instances`、`control-diagnostics`；新增两个release测试文件、wire/owner测试fixture，扩展原lease-race preload，package静态检查纳入新模块/fixtures。用户已有README、.gitignore、指南移动及其他改动保留；未改业务/QA/外部工程或生产配置。

| 实际检查（Node24、nice10、串行） | 结果 |
|---|---|
| 最终十文件统一 | **143/143，exit0，272.829秒**，fail/cancelled/skipped均0：release、stability、release-review、policy、boundary、control-diagnostics、native-control、native-startup、instance-events、instances。 |
| 补充集成四项 | **4/4，exit0，29.666秒**；两份ACK后撤权/root变更在原unlock前拒绝，真实Node/Unix新模式E1收件关闭、E2终止/外部guard退出/同结果查询，不重放。 |
| 原默认CLI `node scripts/worker-lifecycle-check.cjs --path both --scenario normal` | **2/2，exit0，14.396秒**；登记2、清理2、预期拒绝0，不选择新模式。 |
| `npm run check` | **exit0，11.619秒**；最终摘要核对源码与统一测试启动时一致，补集成仅新增独立测试文件。另检查diff/index、权限和本批测试进程收尾。 |

统一命令：`node --test --test-concurrency=1 test/worker-registration-release.test.cjs test/worker-registration-stability.test.cjs test/worker-registration-release-review.test.cjs test/worker-registration-policy.test.cjs test/worker-registration-boundary.test.cjs test/worker-control-diagnostics.test.cjs test/worker-native-control.test.cjs test/worker-native-startup.test.cjs test/worker-instance-events.test.cjs test/worker-instances.test.cjs`。补集成命令：`node --test --test-concurrency=1 test/worker-registration-release-integration.test.cjs`。manager/cgroup/READY均为替身，旧事件回归含本机loopback MCP，不是公网MCP、真实systemd或硬件测试；没有运行全仓全量。

**开发中问题及处理：** 接线初次2/3（测试wire误将完整row当input发送），修正3/3；首批主模块23/24，v1替身在unlock钩子内四次权限探测超过新实现逐步骤1秒限制。获批预算要求每RPC≤1秒、共同操作≤5秒，现文件系统unlock使用原共同**剩余**预算，每RPC/总窗口/原T均不扩张；故障矩阵和最终统一验证已覆盖修正。开发中模块测试代码仍在完善，以上不能替代最终冻结源码结果；失败日志全部保留，不拼成全量全绿。

证据：`~/.local/state/localbridge-linux/development-checks/release-barrier-a4af23bc-8257-43d3-aac9-c228481413a3/`，700目录/600文件，含baseline、最终源码摘要、各次原始命令/日志/退出码和最终核查。预检load0.20/0.36/0.42、可用内存约6.7GiB；各组串行，没有高负载/硬件操作、依赖安装、实际服务/daemon启停、公网、网络/账号/linger变更或Git暂存/提交。

**边界与下一完整批次 M-P2-STABILITY-04：默认采用与产品接入评审。** 当前开关仍默认false，只在本机真permit和原固定transport中启用；普通MCP/Jobs没有跨重启保活，不能把源文件存在或本机替身通过当产品上线。历史自然v5失败不销案，极短窗口/其他原子替换及失败acquire仍可能保守拒绝；同UID协作不等于强隔离，文件系统操作超时不能承诺内核副作用已撤销。下一批集中整理默认使用所需证据、失败状态/回退和接入边界；不新增reader版本、不自动打开新模式、增加用户CLI或操作真实服务。涉及默认选择/生命周期接线或原生验收时按具体方案评审，不从本次仅本机授权推断已批准生产。

### M-P2-STABILITY-04：默认采用与产品接入评审（2026-11-07）

**整批完成，交付评审与可重复验证的契约，不切换默认或接入产品。** 按上一批既定范围核查原组合工厂、普通Jobs/bridge路径、原型MCP适配和终止执行边界；未把历史验收数字当作当前部署事实。保留用户已有未提交修改，无Git暂存或提交。

| Task | 核查/交付结果 |
|---|---|
| 默认与显式选择的实际对照 | 新`test/worker-registration-adoption.test.cjs`，两种替身cgroup拓扑分别运行省略/false/true共6项。均启动真实自身Node角色/Unix端点；核对请求版本、标记、RPC数0/0/4、原deadline与配置不变、原三角色只提交一次；同工厂再次start拒绝。成功登记仍不READY、不admit、不deploymentReady。 |
| 失败回退边界 | 第7项在guard prepare ACK丢失后，用同registry新建false工厂仍在preflight拒绝；原lease/登记记录/失败结果逐字保持，不新提交角色、不追加RPC、不生成bootstrap/commit。回退只用于下一独立且按原流程核验的新实例，不能自动清理或接管旧失败实例。 |
| 默认采用的兼容风险 | 不能简单把布尔默认改成true：显式v3/v4且省略开关会因此被构造器拒绝。候选为仅`createNativeStartup`按所选策略计算默认值，v5→true，v3/v4→false；显式false覆盖，旧策略显式true仍拒绝。其他工厂默认false与常量保持。当前代码尚未采用该候选。 |
| 产品接入核查 | `bridge`→`server.start`仍创建普通Jobs和结果归档；未传worker后端。`startWorkerMcp`是独立本机实验包装，且createApp明确拒绝后端与archive/publicGuard/codingGuard混用；不得删掉这些检查直接拼接。E2只接受实验driver/模拟READY，不能把其stop/退出结果当真实systemd控制组验收。 |
| 失败/回退与验收条件 | 现有评审文档新增同名节：区分释放前、unlock不确定、释放后确认丢失、登记成功但未接入、普通MCP重启；明确保留证据、不重放、不回滚重建lease和后续分层验收。 |

**统一验证：** Node24、nice10、测试串行：`node --test --test-concurrency=1 test/worker-registration-adoption.test.cjs test/worker-registration-release-integration.test.cjs test/worker-registration-release-review.test.cjs`，**13/13，exit0，86.096秒**，fail/cancelled/skipped均0；其中新增7项，原集成4项和释放顺序/严格路径2项保留。`npm run check` **exit0，11.934秒**。没有运行全仓全量、真实systemd、公网或硬件测试；manager/cgroup/READY均为替身。单次两种拓扑对照不足以推算故障率或证明历史自然MISSING已解决。

**文件与证据：** 新测试文件及本文、`docs/DUAL_AGENT_REVIEW_2026-10-15.md`；生产src、package、scripts均与本批基线一致。原始命令/日志/退出码、源码摘要、Git基线/最终核对保存在`~/.local/state/localbridge-linux/development-checks/default-adoption-73ed2244-b46a-4286-b799-8c0ef5fa91e7/`（700目录/600文件）。预检load0.88/0.58/0.64、可用内存约6.7GiB，没有高负载并发测试、依赖安装、服务/daemon启停、权限/网络/linger或业务/QA变更。

**该批提出的 M-P2-STABILITY-05：本机组合默认采用与旧策略兼容（后续已获批准并完成，见下节）。** 候选六项：①仅`createNativeStartup`在省略开关时v5选择true、v3/v4选择false；②保留显式false和旧策略显式true拒绝，其他工厂/常量/普通Jobs不改；③更新当前默认false契约用例，覆盖v5默认/显式两模式及旧策略省略/false，保留真实旧fd严格拒绝；④原角色可选标记、hash/证明、共同5秒/每RPC1秒及原T不变，不新增版本/恢复额度；⑤统一登记→E1→E2→关闭和丢ACK/同实例拒绝回退，已存在实验CLI仅跟随该工厂、不增加新参数；⑥集中更新实际结果，不启停真实unit/公网、不接产品、不提交Git。具体默认选择属于先前约定须评审的生命周期变更，本批仅形成方案，未实施。之后再单独规划产品后端/归档与维护交接整合、原生退出验收，不能从默认采用推导上线。

### M-P2-STABILITY-05：本机组合默认采用与旧策略兼容（2026-11-08）

**已完成整个获批批次。** 用户答复“同意，仅本机开发与统一回归”，批准M-P2-STABILITY-04六项方案；此前“默认关闭/待批准”描述是各批交付时的历史状态，当前组合工厂以本节为准，不代表普通服务已采用worker。

| Task | 实际实现与验证 |
|---|---|
| 按策略选择默认 | 仅`src/worker-native-startup.cjs`在省略开关/传undefined时，以所选策略是否为v5计算默认布尔。显式false保持旧路径；显式v3/v4省略开关仍false，旧策略明确true或无效参数仍拒绝。独立native-control/control-registration工厂默认false、策略常量、角色Schema/证明版本均不改。 |
| 采用与兼容契约 | `test/worker-registration-adoption.test.cjs`扩为13项：两种替身拓扑各省略/undefined/false/true，v3/v4各省略/false；核对角色标记、0或4次释放RPC、原授权配置/deadline、一次提交及无READY/admit。旧策略true在dispatch前拒绝。 |
| 默认路径全链 | 原release集成移除optIn包装，直接测试新默认：两ACK后撤权/root替换在原unlock前拒绝；E1接收/重复/查询/关闭，E2原终止/外部guard关闭/查询无重放。native-startup默认身份证明回归加入两角色协调标记断言。 |
| 旧严格路径与失败保留 | 原真实lease旧fd失链→角色拒绝→MISSING场景显式false继续测试，不删除或弱化断言；其他真实路径替换/权限/旧策略回归保留。新默认丢ACK后，同实例新建false工厂仍preflight拒绝，lease/原结果不变，无新dispatch、RPC或成功proof。 |
| 统一生命周期/异常 | 既有lifecycle十场景与取消/参数/诊断回归整体运行：正常登记与预期拒绝分开；释放模块仍覆盖丢ACK/超时、原owner和角色退出、未知路径、原共同截止及重放。无新恢复额度、自动回退或续期。 |

**根因与实现说明：** 原owner正常删除登记租约时，角色可能仍握有旧文件句柄，严格检查会把该正常交错视为异常。v5组合现在默认使用已实现的“双角色排空旧读并确认→原owner释放一次→角色完整复核”，没有放松普通租约检查。显式false保留旧路径，供兼容验证；不能用切换模式掩盖一次失败。

| 本批最终检查（Node24、nice10、测试串行） | 实际结果 |
|---|---|
| 八文件统一 | **108/108，exit0，383.475秒**，fail/cancelled/skipped均0。文件：adoption、release、release-integration、stability、native-startup、native-control、registration-policy、lifecycle-check。 |
| `npm run check` | **exit0，9.866秒**。 |
| 实际CLI补验 | `node scripts/worker-lifecycle-check.cjs --path both --scenario normal`，**2/2，exit0，9.819秒**；登记2、清理2、预期拒绝0，未加CLI参数。 |

统一命令：`node --test --test-concurrency=1 test/worker-registration-adoption.test.cjs test/worker-registration-release.test.cjs test/worker-registration-release-integration.test.cjs test/worker-registration-stability.test.cjs test/worker-native-startup.test.cjs test/worker-native-control.test.cjs test/worker-registration-policy.test.cjs test/worker-lifecycle-check.test.cjs`。只有本机真实Node/Unix RPC，manager/cgroup/READY是替身；没有全仓全量、真实unit/公网/硬件验收。没有本批测试失败需重跑。

**连续性与证据：** 八文件与静态检查在此前启动周期内已经留下完整日志和exit0；继续时设备已换启动周期、旧会话及/tmp指针消失，未推断具体重启原因。直接读取持久证据并比对全部受测src/test摘要，确认完全一致后仅补CLI，不把中断会话当失败或重跑全量。证据目录`~/.local/state/localbridge-linux/development-checks/default-activation-1802c4cd-6445-4771-910a-a422745e98bb/`（700/600），含基线、受测摘要、原始命令/日志/退出码和最终核查。开发前可用内存约6.7GiB，收尾约6.8GiB；无依赖安装、真实服务/daemon启停、业务/QA/外部工程、网络/账号/linger变更或Git暂存/提交。

**遗留与下一完整批次 M-P2-PRODUCT-01：产品后端接入方案与兼容契约。** 本批没有把worker接入`lb start`、任一公网入口或普通Jobs，正式跨MCP重启保活仍未实现；历史自然MISSING和极短窗口等保守拒绝不据此次样本销案。下一批集中完成：①核对普通Jobs/归档与worker后端的数据/授权契约，明确原jobId及输出恢复语义；②制定本机维护交接与stop/panic/到期/撤权的整合和失败优先级，保留已有guard拒绝；③补充可执行的现有接口兼容/拒绝依据，输出原生身份与退出验收矩阵；④形成一个完整接入方案及回退边界。先做本机评审和契约验证，不直接移除createApp混用保护、不接业务/公网或真实unit；如需改变后端、安全或生命周期接线，准备具体方案后再按既有要求讨论。

### M-P2-PRODUCT-01：产品后端接入方案与兼容契约（2026-11-08）

**已完成整批评审和可执行契约，未接入生产后端。** 按上一批既定范围核对server/Jobs/JobArchive、worker-MCP与生命周期模块，保留createApp原后端/归档/guard混用拒绝；未直接修改普通`lb start`、公网入口或任何原生动作。完整接入路线与验收矩阵见`docs/DUAL_AGENT_REVIEW_2026-10-15.md`同名节。

| Task | 本批交付与证据 |
|---|---|
| 普通Jobs/归档恢复契约 | 新`test/worker-product-contract.test.cjs`：真实loopback MCP启动、沙箱命令、正常停服后同配置重启。新MCP runtime不同，原已完成结果和被stop终止的job均按原jobId取回、historyRecovered=true、sourceRuntime指向旧runtime；计数文件仍一次，pending不继续执行。另用明确标注的合成未确认归档，经真实MCP返回JOB_INTERRUPTED和部分日志，不列作成功job、不重放。 |
| worker维护/独占归档 | 同一测试文件：维护交接后新MCP runtime、原worker runtime/jobId/归档锁/绝对截止不变，运行中job继续，完成结果historyRecovered=false且只执行一次。外部JobArchive重复初始化被LOCKED拒绝，失败claimant.close不释放worker原锁。 |
| guard/配置接入拒绝 | 用真实品牌backend验证archive/publicGuard/codingGuard/其他config四种组合在createApp处拒绝，无新归档目录、锁变更或命令；不是只用伪造backend测试。普通/实验后端不能因此被静默互换。 |
| 生命周期优先级与接入方案 | 复用原完整维护/stop/panic/expiry/revocation、丢ACK/实际退出/残留组/未知身份回归；方案统一原jobId、归档单写者、最早截止、终止优先于交接、不确定状态不回退。列明本机替身证据与未完成的原生通知/身份/组空/守卫独立性验收，登记verified不等于MCP准入。 |

**统一检查：** `nice -n 10 /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node --test --test-concurrency=1 test/worker-product-contract.test.cjs test/worker-mcp.test.cjs test/worker-lifecycle.test.cjs test/job-archive.test.cjs`，**57/57，exit0，74.373秒**，fail/cancelled/skipped均0；包含新增4项。`npm run check` **exit0，12.339秒**。没有失败需重跑，没有全仓全量、真实systemd/公网/硬件测试。部分测试真实结束自身沙箱作业和测试进程，manager/cgroup仍为替身；合成不完整归档不冒充真实崩溃试验。

**改动与证据：** 新测试文件、本文和现有评审文档，生产src/package/scripts保持本批基线；未改入门指南或用户功能宣称。证据目录`~/.local/state/localbridge-linux/development-checks/product-contract-d7e78d6b-b6f1-429c-9182-34dc68e8b7a2/`（700/600），含基线、受测摘要、命令/日志/退出码和最终核对。预检可用内存约5.6GiB，测试串行nice10；未启停实际服务/daemon、开放公网、修改业务/QA/外部工程/网络/账号/linger、安装依赖或Git暂存/提交。

**限制：** 新测试验证普通和实验后端的数据/授权边界，不证明原生v5组合已经接入MCP或有系统级保活。当前createNativeStartup仍不READY/admit；普通Jobs仍由服务持有，跨MCP重启保活未实现。worker自己重启或设备重启不能继续原进程。结果查询的actionMayHaveCompleted=false仅描述这次读取，不证明旧命令没有执行。

**下一完整批次 M-P2-PRODUCT-02：统一后端恢复描述与Agent契约。** 在现有connection_info中增加向后兼容、只读的恢复描述，并同步Schema、Agent指引及普通/实验MCP回归，统一说明：命令执行方与sourceRuntime含义、跨会话/普通重启/显式维护交接的区别、归档可用性、未确认结果处理和禁止重放。保留旧字段/工具名/调用参数，声明描述不是授权或续期，不把实验后端说成产品可选项；不改变后端选择、启动/交接/终止、guard门禁或公网配置。该模块可直接本机开发与统一回归。实际后端组合、准入或原生生命周期接线仍依同名评审方案准备具体实现评审，不以新增描述替代产品交付。

### M-P2-PRODUCT-02：统一后端恢复描述与Agent契约（2026-11-08）

**已完成整个功能批次。** 新`src/command-recovery.cjs`集中生成只读描述并提供Schema；server在原connection_info的权限与身份预检之后按实际后端/授权/归档状态返回。新增commandRecovery.version=1是描述格式，不是worker协议/许可版本。tool-schemas将其设为optional，旧响应仍有效；旧commandPersistence/commandBackend/resultArchive等保持，Agent指引说明新字段和旧版回退读法。

| Task | 实际交付 |
|---|---|
| 执行与来源描述 | executionOwner区分mcp-process/worker-process；executionRuntimeInstanceId标识当前命令执行方，sourceRuntimeComparison明确与哪个旧字段比较。历史job仍使用自己的sourceRuntimeInstanceId，不能以当前ID替代历史归属。 |
| 存活与结果边界 | runningJobs分别描述跨MCP会话、普通服务重启、显式维护交接、执行方重启、设备重启；results区分归档启用/当前可用/已确认结果恢复，未确认结果为JOB_INTERRUPTED。advisoryOnly=true，grantsPermissions/renewsAccess/automaticReplay始终false；描述不证明job活着，不授权维护或重放。 |
| 模块和MCP整合 | 新`test/command-recovery.test.cjs`14项：两种后端×三种归档状态×命令权限两态、无效输入、Schema安全常量及Agent新旧指引。原product-contract增强真实普通重启/维护交接中的描述与来源检查、tools/list Schema和删除新字段后的旧响应兼容；新增归档锁冲突导致不可用/拒绝执行、commands撤销后描述同步/执行仍拒绝两项。 |
| 静态和使用说明 | package的check纳入新模块；更新根目录实际存在的BEGINNER_GUIDE中重连后识别恢复状态的简短说明，没有加入原型迭代日志。原公开/命令权限、MCP工具名/入参、版本及后端选择不改。 |

**统一验证：** `nice -n 10 /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node --test --test-concurrency=1 test/command-recovery.test.cjs test/worker-product-contract.test.cjs test/worker-mcp.test.cjs test/server.test.cjs test/chatgpt-contract.test.cjs test/access-window.test.cjs test/build-info.test.cjs`，**57/57，exit0，41.381秒**，fail/cancelled/skipped均0；`npm run check` **exit0，11.615秒**。与前一批57项是不同的文件集合，不合并成全仓全量；没有失败需重跑。只有自身临时工作区、真实loopback MCP、沙箱命令及实验进程，没有真实systemd/公网/硬件验证。

**关键文件：** 新command-recovery模块及单测；修改src/server、tool-schemas、agent，增强worker-product-contract测试，package静态列表，本文、现有评审和根目录入门指南。证据目录`~/.local/state/localbridge-linux/development-checks/recovery-contract-9d196771-ac20-49d2-9976-0f183ed0426f/`（700/600），含基线、受测摘要及原始命令/日志/退出码。预检可用内存约5.2GiB，nice10串行；未安装依赖、启停现用服务/daemon、开放公网、改业务/QA/账号/linger或Git暂存/提交。

**worker进度判断：** 独立执行/归档/同jobId查询、原型维护交接、v5登记及释放协调和实验终止闭环已有本机证据；普通启动/停止接线及真实systemd验收尚未完成。原型开发及验证积累较多，产品化接线仍落后，不能把当前状态称为“只差开关即可上线”。此次描述模块是对现状的准确表达，没有新增命令保活能力。

> **2026-11-11 更新（`M-P2-WORKER-DECISION-01` W9）**：下表为 `M-P2-PRODUCT-02` 批次（2026-11-08）的**历史门槛表**，原文保留。当前有效的里程碑依赖已改为 `M-P2-PRODUCT-03` → `M-P2-WORKER-CONTRACT-01`（下一批优先）→ `M-P2-NATIVE-01`（验收范围重评，仍不得标记完成）→ `M-P2-ROLLOUT-01`（实施未授权）→ `P3`；详见文档前部 `M-P2-WORKER-DECISION-01` 章节 W9 的依赖图与表格。

| 后续完整里程碑 | 必须完成的闭环 | 可进入的使用范围 |
|---|---|---|
| **M-P2-PRODUCT-03：本机产品组合闭环（已完成本机实验）** | 集中处理明确选择的单工作区后端、原owner/registry/三代/授权与截止绑定、真正准入条件、单写归档、维护排空/重连及终止优先级，完成原命令与文件任务E2E和故障保留；仍用本机进程/替身manager。已按十项授权实现，createApp原保护保留，实际结果见下节。 | 已完成隔离本机试用；不是日常lb或原生保活验收。 |
| **M-P2-NATIVE-01：真实受管进程验收** | 经维护授权后验证生成unit/InvocationID/cgroup/通知接受与准入、controller→worker→外部guard退出及组空、原owner异常、到期/撤权和维护交接；不新增开机自启或linger。 | 通过后才有资格作为日常入口的显式可选后端候选。 |
| **M-P2-ROLLOUT-01：日常入口与客户端验收** | 将已验收组合显式接入普通启动/停止和两类隧道路径，保持普通Jobs默认；真实ChatGPT/Arena完成长job交接/恢复、错误后查询和到期/撤销，核对外网关闭。 | 验收通过后，才把worker列入正常可选功能；长期稳定性证据充分后另评估默认采用。 |

**何时可以正常使用：** 以后三个功能闭环的验收为门槛，不以代码文件数量或再通过多少次替身测试为门槛。不能可靠承诺具体日期，也不保证恰好三个对话就结束；真实unit问题可能需要修复和复测。但下一批应集中推进完整接入，不再不断新增reader版本或把局部诊断当作产品接入。任何真实unit/公网操作仍要明确授权，未来接入不能继承本批仅描述变更的范围。

### M-P2-PRODUCT-03：本机产品组合闭环（2026-11-09，已完成本机实验）

**授权与范围：** 用户已明确同意十项组合方案，本批已完成核心接线、故障处理及统一回归。只使用自己的合成工作区、真实 Node 进程、私有 Unix 通信与 loopback MCP；manager、通知接受和控制组观察仍为替身。输出始终 `experimental=true / deploymentReady=false`，普通 Jobs、`lb start`、Cloudflare/Funnel 和现用服务没有接入此组合。

| 完整 Task | 实际实现与边界 |
|---|---|
| 真正的产品准入 | 原 owner 持有真实 E2 对象及原进程内 permit；新增 WeakMap 绑定检查，要求原双角色已经 arm。完整核对原 registry/context、三角色 PID/boot/start、root、授权、ledger/固定记录和原截止。原 v5 请求/证明、三代及 launch-status.registering 保持，不把 JSON 快照、普通 lease 或旧的只读登记当准入许可。 |
| 稳定监护与可替换 MCP | 原 controller 管理固定入口的 MCP 子进程；首次只监听 127.0.0.1 的分配端口，替换必须复用同端口。维护不替换 controller/guard/worker，不重登记。子进程退出核验先于新建；未知端口占用不换端口、不结束持有者。原 worker 保持归档单写。 |
| 私有控制面与权限分层 | 固定 prepare/open/quiesce/replace/close/status、600 Unix socket，消息/新元数据各≤4KiB、单 RPC≤1秒。owner 控制凭据与子进程 IPC 凭据分开，工作区 token 和子进程凭据均不能调用 owner 控制入口；新元数据只保存凭据摘要。支持同操作结果查询、重复动作去重及冲突拒绝；丢 ACK 后仅查询原 ID，不重发动作。 |
| 完整开发/维护闭环 | 文件写入→沙箱命令→排空并替换 MCP→新会话查询原 jobId→完成结果→原 E2 终止/外部 guard 退出核验。实际保持 worker/runtime、jobId、归档锁 inode/内容和原截止，计数文件证明未自动重跑命令。替换后 MCP runtime 改变；客户端需要重新 initialize，不承诺旧 MCP session 自动延续。 |
| 总预算与状态一致性 | 原 E2 准备≤5秒、产品准备≤5秒、合计≤10秒且≤原 T；维护的10秒包括 owner 前置核验、替换和末尾实际 MCP 握手。毫秒小数向下取整后转换纳秒，避免 RangeError，期限不放宽。维护期间或操作 ID 已变化时拒绝返回旧实例状态；终止先锁定、维护失败不重试/回退。 |
| 异常与资源回收 | stop/panic/到期/撤权使用原 E2 能力收尾；对原 controller→worker 停止及外部 guard 退出分别核实，组空不能只凭 manager ACK。owner 死亡不重建 permit、不接管 E2，仅关闭自己的入口并使用原 backend/receipt 机制。root/原角色/登记记录变化、子进程崩溃或未知状态保留 unverified；不补成功记录、不释放未知 lease。自己的异步关闭可使用既有收尾预算，未核实返回不代表全部进程已退出。 |

**代码模块：** 新增 `src/worker-product.cjs`（原 owner 组合/维护/终止）、`worker-product-controller.cjs`（原角色内监护）、`worker-product-mcp.cjs`（固定子进程）、`worker-product-scope.cjs`（只读作用域/私有记录/计时）、`worker-product-wire.cjs`（有界私有 RPC 与独立 MCP 核验）；`worker-terminal.cjs`增加真实对象绑定查询，`worker-mcp.cjs`增加可选 loopback 端口（默认仍0）。新增2个测试文件和3个产品 fixture，原 native/terminal fixture 只在显式选项下接入；package 静态列表纳入新模块。没有改普通 server/CLI 后端选择，也没有新增远程管理工具。

**验证分层与实际结果：**

| 验证 | 实际结果 |
|---|---|
| 十四文件统一相关回归 | **172/172，exit0，835.461秒**；包含原产品契约、launcher、worker-MCP、默认 v5 释放/E1/E2、终止发布及普通 server/ChatGPT/恢复描述/截止/源码身份契约。不是全仓全量。 |
| 最终组合专项 | **18/18，exit0，145.490秒**：4项私有文件/RPC/计时单测＋14项真实本机进程/loopback 集成；涵盖丢 ACK/冲突/错误凭据、同 job 维护、终止优先、三角色与子进程死亡、root/原记录变化、端口占用、自然到期、失败准入和残留组拒绝。 |
| 最终静态检查 | `nice -n 10 npm run check` **exit0，13.232秒**；源码摘要复核无变化。 |
| 环境未验证 | 未操作真实 systemd unit、未发送真实 READY、未开公网、未做 ChatGPT/Arena 实网重连或硬件测试，不声称真实控制组清理通过。 |

统一回归后进一步收紧了 owner/子进程凭据隔离、准备与维护计时、连接回收和状态一致性，最终以专项18项覆盖这些改动；两次验证有重叠，不相加。期间一次专项因设备启动周期变化缺最终退出码，按**中断**保留；201个源码/测试/package摘要一致后重新验证。开发期曾发现毫秒小数转换错误、误删 fs 导入，以及把异步未核实关闭误断言为立即退出；均保留原日志、修正原因后复验，没有靠删除负例或放宽授权/期限通过。

**可复查命令：**

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
nice -n 10 /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node --test --test-concurrency=1 test/worker-product-scope.test.cjs test/worker-product.test.cjs
nice -n 10 npm run check
```

完整十四文件命令、各次源码摘要、原始日志和退出码保存在 `~/.local/state/localbridge-linux/development-checks/product-session-ca481260-ae25-4538-9bed-047096d39bb8/`（700/600）。预检可用内存约6GiB，nice10串行；未安装依赖、启停现用服务/daemon、开公网、改业务/QA/外部工程/网络/账号/linger或Git暂存/提交。原有未提交修改保留。

**遗留边界：** 仍是显式本机实验工厂，尚无真实原生角色启动接线或原生 E2 执行验收；不防绕过管理入口的同 UID 操作。不保证 owner 死亡能完成整套核实清理，也不保证任意 MCP/设备重启保活。普通 `lb start` 仍用普通 Jobs，不能把本批受管 MCP 子进程交接当作日常功能已上线。

**下一完整里程碑 M-P2-NATIVE-01：真实受管产品组合闭环。**

1. 将已完成的 owner/稳定 controller/MCP 子进程组合对接固定原生角色入口和真正的受限 driver，保留显式选择、原权限/截止及普通 Jobs 默认，不把实验 driver 包装成原生证明。
2. 准备一套完整的隔离启动、维护、终止、异常与清理验收；检查实际 unit/InvocationID/PID/cgroup 和通知接受，覆盖子进程残留、撤权、到期及 owner 异常，不以 MainPID 消失代替组空。
3. 真实 unit 安装/启停前，提交具体命令、隔离范围及失败收尾方案并取得一次完整维护授权；不从本批本机授权推导实机、公网、开机自启或 linger 授权。
4. 原生闭环通过后再进入 M-P2-ROLLOUT-01，显式接入普通启动/停止与两类隧道，由 ChatGPT/Arena 验证重新初始化、同 job 查询和外网关闭，再决定能否列为正常可选功能。下一步不再扩增 reader 微版本或重复开发只读诊断。


### M-P2-NATIVE-01：原生受管组合（2026-11-09 ~ 2026-11-10，本机接线已交付并回归）

**父里程碑仍未标记完成。** 11-09 交付同进程原生通知传输组件；11-09 下午工作区另行写入整批本机接线（当时未纳入计划），11-10 本轮批次补齐其合同缺口、完成统一回归与文档同步。真实受管 unit 安装/启停、manager 实际通知接受、日常入口与网页客户端验收仍未执行；它不是新的 reader/只读诊断，也没有把实验 driver 包装成原生证明。

| 本里程碑 Task | 当前状态 |
|---|---|
| Node MainPID 原生通知传输 | **已完成本机实现与集成验证。** Node进程直接加载N-API C模块发送固定Unix数据报，不fork通知辅助进程；独立Python接收端用SO_PASSCRED核实发送者确为原Node PID/UID/GID。filesystem/abstract地址均通过，始终返回readyObserved=false，不能把发送成功当manager接受。 |
| 固定原生角色与专用E2 driver | **本机接线已交付并回归。** 独立 `createNativeProduct`／`worker-native-role.cjs` 固定角色入口、专用原生 E2 driver、owner 一次性私有能力与原生产品 manifest 均已落地。本轮补角色 prepare ≤10s 且 ≤T 硬预算、AbortSignal 传导到 terminal watchdog，以及 owner 在写 manifest 前用 `verifyReadyTransportArtifacts` 预检通知产物。原生端到端回归 10/10。 |
| 原生清理时间布局 | **本机策略已接线并回归。** 本轮新增 `nativeProductPolicy`，把 manifest 的 cleanupMs/guardStartupSlackMs/observationMs 真正用于 submitter 下发属性、`validateControlRequest`、`nativeActivationVerifier`、terminal 执行窗口及 owner 观察窗口；controller 收尾存活由原先更小的 45s 统一到 manifest 声明的 60s，仍 ≤T+60；guard 启动 ≤T+5、观察 ≤T+70 不变。MCP/文件/命令许可仍在原 T 终止，普通 v5 期限谓词与旧默认数值未改。 |
| 真实受管与产品入口验收 | **未执行。** 实机unit安装/启停另需完整维护授权；通过原生验收后才进入日常lb/Cloudflare/Funnel/ChatGPT/Arena接入。没有启用开机自启或linger。 |

**已交付文件与实际行为：**

- `src/native/ready-transport.c`：Linux N-API 8，固定`READY=1`、同进程发送，filesystem/abstract Unix datagram；SOCK_CLOEXEC/NONBLOCK，发送失败关闭fd，无shell、fork、任意payload、凭据冒充、环境目标发现或重试。队列满明确READY_WOULD_BLOCK，不阻塞Node。
- `src/ready-transport.cjs`：显式`buildReadyTransport({directory})`与`loadReadyTransport({directory,socketPath})`；仅使用已有cc/匹配Node头文件，在用户指定的700空目录编译，不覆盖已有产物；receipt/addon须600、当前UID、普通文件/单链接，校验源码/二进制摘要、平台/架构/N-API。构建失败不自动安装依赖或回退；加载不发送通知。每个句柄一次有效发送/中止即消费，失败不自动重发；身份/目录变化拒绝。此摘要检查不是签名或不可信原生代码沙箱，同UID协作边界不变。
- `scripts/build-ready-transport.cjs`：仅显式构建CLI，不创建systemd单元、不加载产物、不发送通知；产物不进Git。`test/ready-transport.test.cjs`及`test/fixtures/ready-receiver.py`提供20项完整本机验收，package纳入JS静态检查；C在测试中以-Wall/-Wextra/-Wpedantic/-Wconversion/-Werror真实构建。

**统一验证：** 4文件 **65/65，exit0，11.512秒**（新通知20项＋既有systemd driver/策略/activation 45项），静态 **exit0，12.857秒**。首轮新测试15/16：队列测试错误假定64条内必满，本机实际max_dgram_qlen=512；改为只读取得上限并限制≤4096的资源包络后复验，没有修改sysctl、放宽发送错误或跳过用例。测试覆盖确切地址字节上限/UTF-8、错误参数、取消、缺失目标、队列满、fd释放、产物/receipt篡改、符号/硬链接和错误架构。末次补强取消测试，由接收端在发送调用后检查队列为空，四文件重新统一65/65；此前结果与本次重叠，不相加。所有数据报仅发往自身临时测试socket，**未向systemd通知socket发送READY**；既有driver的systemctl/进程组观察为注入替身，不是实机验收。

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
nice -n 10 /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node --test --test-concurrency=1 test/ready-transport.test.cjs test/worker-systemd.test.cjs test/worker-systemd-policy.test.cjs test/worker-activation.test.cjs
nice -n 10 npm run check
```

证据：`~/.local/state/localbridge-linux/development-checks/native-notify-a9253025-b3d8-4169-a12b-79045586ad1d/`（700/600），包含受测摘要、统一日志、命令与退出码。首轮失败只在工具输出中，证据目录另存原因摘要，不伪造原始日志。nice10串行，可用内存约6.5GiB；没有安装依赖、操作真实服务/daemon/公网/硬件、改业务/QA/网络/账号/linger、修改普通MCP/Jobs/E2或Git提交。

**2026-11-10 第一批：收尾与统一验证（已完成）。** 合并执行同一功能闭环的所有子任务，未逐项停顿或单独更新计划。

| 子任务 | 实际修改与交付 |
|---|---|
| P0 独立证据复核 | `src/worker-terminal-review.cjs` 支持 native evidence 枚举与 `nativeFailureCode`、把 `native-product-v1.json` 条件纳入不可变锚（capture/inspect 双向一致）、按记录来源给出 `nativeEvidence`、拒绝锚定后增删或伪造 manifest/evidence；普通 lab 记录形状不变。 |
| manifest 策略驱动 | `src/worker-native-product-scope.cjs` 新增 `nativeProductPolicy`／`DEFAULT_NATIVE_POLICY`；`src/worker-native-control.cjs`、`src/worker-terminal.cjs`、`src/worker-product.cjs` 全部改读该策略，消除硬编码 45s/60s/5s/70s 的不一致。 |
| prepare 硬预算与取消 | `src/worker-native-role.cjs` 的 prepare 后台任务加 ≤10s 且 ≤T 定时器与 AbortController；`startTerminalRole` 接受 abort 并在 watchdog 的 check 中取消，避免半准备角色残留。 |
| owner 产物预检 | `src/ready-transport.cjs` 抽出只读 `verifyReadyTransportArtifacts`，`loadReadyTransport` 与 `issueNativeProduct` 共用；manifest 落盘前即校验目录 700 与 receipt/二进制/源码摘要。 |
| 测试与静态检查 | 新增 `test/worker-terminal-review-native.test.cjs`；`test/worker-native-product-policy.test.cjs`、`test/worker-native-product.test.cjs`、`test/ready-transport.test.cjs` 补断言；`package.json` check 补 17 个漏检 CJS 与 Python fixture AST 检查。 |

**统一验证：** 专项通知传输 **22/22**、原生端到端 **10/10**、复核/策略 **56/56**，`npm run check` **exit0**（含新补清单与 `bash -n scripts/lb`）。最终全量 `npm test` **1529 项 / 1517 通过 / 12 失败**（同环境此前 34 失败）；串行复核 185 项 180 通过 1 失败，其余 4 文件因单文件约 478 秒与 600 秒超时未跑完，不计通过。

**失败归因（如实记录，未虚构通过）：**

1. 权限：工作区遗留 `src/native` 目录 775 与 4 个 src 文件 664，触发 `PUBLIC_UNTRUSTED_PATH`；已 `chmod go-w` 修复，公网预检类失败由约 31 项降至 2 项。
2. 环境：并发全量清理临时目录累计 505 个文件，触发本机 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（阈值 500）；多个 funnel-trial/phase-journal 用例在串行下通过。慢文件 `worker-control-registration.test.cjs` 单独约 478 秒，串行全量受 600 秒超时中断。
3. 既有遗留（本轮未改相关模块）：`test/funnel.test.cjs` 的 `FUNNEL_OWNER_ACTIVE`／`cleanup.state=warning` 约 2 项、`test/worker-product.test.cjs` 的后台 status 与 handoff 交叠 1 项稳定复现，单独串行运行同样失败。
4. 已修复的测试脆弱性：复核集成用例 `fingerprints` 在 readdir 后 lstat 已消失的 socket 会抛 ENOENT，现跳过该类瞬时文件，不改变只比对普通文件的语义。

**边界：** 全程仅本机替身、自身测试通知 socket 与临时目录；未启停真实 unit、未发送真实 READY、未开公网、未改普通 MCP/Jobs/lb 后端、未提交 Git。`deploymentReady` 保持 false，本批成功不代表正式跨 MCP 重启保活可用，也不得据此把实验 driver 当成原生证明。

**2026-11-10 第二批：遗留失败清理（已完成）。** 按上一批「下一批次建议」连续处理三项稳定遗留，未逐项停顿或单独更新计划。

| 遗留项 | 根因 | 实际修改 |
|---|---|---|
| `bridge Funnel bounded expiry` cleanup.state=warning | `src/funnel.cjs` 的 `close()` 从函数入口计算 `cleanupMs` 预算，前置 task join 与 `endChild()` 先把 100ms 耗尽，规则撤销验证循环零次执行（诊断 `verified=false, exited=true, leftMs=-33`），`releaseLease()` 不执行 | `deadline` 移到前置收尾（各有自身有界超时）之后，循环改为至少尝试一次；保留 `verified && exited` 判定与失败关闭 |
| `bridge controller restart` FUNNEL_OWNER_ACTIVE | 上一项 warning 使 `localbridge-funnel.lock` 未释放，新 Funnel 实例的 `prepare()` 见存活原 owner 而拒绝 | 随上一项修复自动消除，未放宽 owner 身份校验 |
| `product: background status ... handoff` | watchdog 在 `busy`（授权 handoff 进行中）时把 background status 的失败转成 `stop()`，反而终止动作；测试 mock 拦截响应流又造成 `ECONNRESET`／空 envelope | `src/worker-product.cjs` 的 watchdog catch 增加 `if (busy \|\| closing) return`，由 handoff 自身的 scope 校验与失败关闭负责；`test/worker-product.test.cjs` 的 mock 改为只延迟 status 请求体、不拦截响应流 |

**统一验证：** 目标文件 `funnel.test.cjs`＋`worker-product.test.cjs` 串行 **34/34**；并发全量剩余 8 项所在文件串行复核 **36/36**；全量 `npm test` **1529 / 1521 通过 / 8 失败**（上一批 1529/1517/12），8 项均为并发临时目录清理触发本机 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（505>500）的环境限制，串行全通过，未虚构通过。`npm run check` exit0、`git diff --check` clean、`src` 无 group-writable、临时诊断零残留。

**边界：** 仅改本机清理预算分配、watchdog 失败关闭判定与测试替身；未改普通 lb/Jobs、正式保活、真实 unit/公网边界，未提交 Git。

**2026-11-10 第三批：工作区路径失效容错与修复闭环（M-AVAIL-01，已完成）。** 真实反馈：外部 TF 卡工作区（`/media/usb0/reference`）未挂载时 `loadConfig` ENOENT，`lb list/remove`、`localbridge-tailscaled` 的 ExecStartPost（`SOCKET_REVIEW_UNAVAILABLE`）与整个服务全部不可用，只能手工编辑 600 配置。

| 子任务 | 实际修改 |
|---|---|
| 失效条目隔离 | `src/config.cjs`：`loadConfig` 仅在 root 文件系统解析失败（ENOENT/ENOTDIR/EACCES/EPERM/ELOOP/ESTALE）时跳过该条并仍登记 id/token 防重复；结构性拒绝（盘根/HOME/凭据目录/token 重复等）保持致命，root 存在但非目录同样致命 |
| 诊断报告 | `src/config.cjs` 新增 `missingWorkspaceRoots`（只读指引，供 CLI 与 bridge 使用，不做授权判断） |
| CLI 修复闭环 | `src/setup.cjs`：`lb list` 对失效条目显示 `UNREACHABLE-ROOT`、`lb url` 明示无地址；`remove` 改按原始配置定位，使失效条目可移除（`rewriteConfig` 仍对新配置做完整校验，`LAST_WORKSPACE` 守卫不变） |
| 公网完整暴露 | `src/bridge.cjs`：`wantTunnel` 时存在 enabled 失效条目拒绝启动 `PUBLIC_WORKSPACE_ROOT_MISSING`；`PUBLIC_ACK` 与 `assertPublicReady` 检查顺序与内容不变 |

**统一验证：** 新增 `test/config-availability.test.cjs`（隔离不拖垮、结构拒绝仍致命、CLI 修复闭环、公网拒绝且配置/状态文件零残留，**4/4**）；`config-availability`＋`setup`＋`security`＋`command-policy` 串行 **12/12**；全量 `npm test` **1533 / 1525 通过 / 8 失败**（上批 1529/1521/8，新增 4 项全过），该 8 项所在文件串行复核 **36/36**，与上批完全一致，非本批回归。`npm run check` exit0、`git diff --check` clean、src 无 group-writable。

**边界与说明：** loopback 允许降级启动（失效条目不注册、不可访问，匹配仍按 enabled/token 全量校验）；公网模式保持「完整配置才开放」；`daemon-socket-ready` 经 `loadConfig` 容错后不再因失效工作区报 `SOCKET_REVIEW_UNAVAILABLE`，但公网侧由 bridge 的新检查兜底。`init-public` 短时只读配置引用失效工作区时，当时记为「服务可启动但该条不可达（连接 404）」，第四批核实为 `workspaces[0]` 空数组 TypeError，已纠正，见下节。未启停真实 unit、未开公网、未提交 Git。

**下一整批：** 实机 unit 安装/启停与 manager 通知接受验收仍需一份完整维护授权（含具体命令、隔离范围、失败收尾）；之后才进入 M-P2-ROLLOUT-01 日常入口与 ChatGPT/Arena 联调。并发全量的批量删除保护属本机工具环境限制，建议按项目既有约定用串行低优先级方式跑全量，不与代码失败混记。

**2026-11-10 第四批：全失效工作区启动边界与运维可见性闭环（M-AVAIL-02，已完成）。** 实机 unit 验收仍需完整维护授权，本批不改真实服务/公网，连续完成同一可用性闭环中剩余的本机缺陷与运维体验，未逐项停顿或单独更新计划。

| 子任务 | 实际修改与行为 |
|---|---|
| 纠正空数组崩溃 | `src/server.cjs` 的 `start()` 在 `loadConfig` 后先确认至少有一个 enabled 且可达的工作区；否则抛 `SERVER_NO_ENABLED_WORKSPACE`，附 `UNREACHABLE-ROOT` 条目 id 与 `scripts/lb list` / `scripts/lb remove ID` 修复指引，拒绝发生在 audit 记录与监听端口之前。`publicGuard` 改由 `workspaces.find(w => w.publicReadOnly)` 生成，消除 `workspaces[0].publicReadOnly` 的 TypeError。全部条目仅被 disable 时按同一错误码拒绝，与 bridge 既有行为对齐。 |
| 长驻入口一致诊断 | `src/bridge.cjs` 把 `missingWorkspaceRoots` 结果提前到 `enabled.length` 判定，`BRIDGE_CONFIG_INVALID: no enabled, reachable workspace` 带出失效条目；`PUBLIC_WORKSPACE_ROOT_MISSING`、`PUBLIC_ACK`、`assertPublicReady` 顺序与语义不变。 |
| 运维可见性 | `src/setup.cjs` 新增只读 `unreachable`（只输出 id/name/root/enabled 与修复提示，不输出 token）；`scripts/lb` 暴露 `lb unreachable` 并在 `show_status()` 早期调用，使无状态文件或服务未启动时也能看到 `UNREACHABLE-ROOT`；头部帮助与 setup 用法同步。 |
| 文档 | `README.md` 工作区管理命令与「已知限制」补路径失效边界；`BEGINNER_GUIDE.md` 第 2.2 节补挂载恢复步骤，第 8 节补 `UNREACHABLE-ROOT` / `SERVER_NO_ENABLED_WORKSPACE` / `PUBLIC_WORKSPACE_ROOT_MISSING` 排障行。 |
| 回归 | `test/config-availability.test.cjs` 新增 4 项（全失效拒绝、部分失效 loopback 仍服务可达条目、CLI 报告不泄露 token、长驻入口拒绝）；`test/lb-startup.test.cjs` 新增 1 项（status 实时提示、无配置时不误报）。 |

**统一验证：** 定向两文件串行 **17/17**；`npm run check` **exit0**（含 `bash -n scripts/lb`）、`git diff --check` clean、编辑文件 IDE 诊断 0；全量 `npm test` **1538 项 / 1530 通过 / 8 失败**（上批 1533/1525/8，新增 5 项全过），8 项为 `test/funnel-trial.test.cjs` 7 项 + `test/worker-prototype.test.cjs` 1 项，与上批完全相同；两文件串行复核 **36/36**，其中 worker-prototype 为 IDE 注入的 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（505>500），属本机工具环境限制，不伪造通过、不以项目代码绕过。

**边界与说明：** 部分失效时 loopback 仍只服务可达且 enabled 的条目，失效条目匹配恒为 404；全部失效时两个入口均拒绝启动，而非留一个看似在线的空服务。公网模式仍要求「完整配置才开放」。只改启动边界、只读诊断与文档，未改普通 MCP/Jobs、worker 原型、正式保活、真实 unit/公网边界；未启停真实 unit、未发送真实 READY、未开公网、未提交 Git。

**下一整批：** 仍需一份完整维护授权才能执行实机 unit 安装/启停、manager 通知接受与真实 InvocationID/PID/cgroup 验收，之后才进入 M-P2-ROLLOUT-01 日常入口与 ChatGPT/Arena 联调；P3 设备只读观测与任务记录仍按原计划排在 P2 之后，不抢先实施。并发全量的批量删除保护继续按串行低优先级方式复核，不与代码失败混记。

**2026-11-10 第五批：实机 manager 通知接受与单元身份验收（M-P2-REAL-01，已完成）。** 用户明确回复「同意授权」，本批按上方「真实 unit 安装/启停前提交具体命令、隔离范围及失败收尾方案并取得一次完整维护授权」的约束，先用 `--plan` 提交方案，再以显式 ACK 执行一次隔离真实验收；这是单角色第一步，不等于父里程碑完成。

| 子任务 | 实际修改与证据 |
|---|---|
| 授权门禁与方案 | `scripts/real-unit-check.cjs` 默认 `--plan` 只输出具体命令、隔离范围、核验项、失败收尾与禁止项，零命令零文件；仅 `LOCALBRIDGE_REAL_UNIT_ACK=I_AUTHORIZE_ISOLATED_LOCAL_UNIT_CHECK node scripts/real-unit-check.cjs --run` 才执行。CLI 不接入 `scripts/lb`、MCP 或任何默认入口。 |
| 隔离执行 | UUID 命名的 transient unit（`--collect`、`Type=notify`、`NotifyAccess=main`、`KillMode=control-group`、`Restart=no`、`UMask=0077`、`NoNewPrivileges=yes`、`RuntimeMaxSec=60`、`TimeoutStopSec=10`、`Nice=10`），私有 700 状态目录与 600 角色/证据，仅编译并加载本仓 `src/native/ready-transport.c` 产物；不安装持久 unit、不启用 linger、不开放公网。 |
| 真实通知接受 | 合成 Node 角色在显式入口读取 `NOTIFY_SOCKET`，由自身 MainPID 用 `loadReadyTransport().sendReady()` 发送一次固定 `READY=1`；父进程以 `systemctl --user show` 的 `ActiveState=active`/`SubState=running`/`Type=notify`/`NotifyAccess=main` 与时间戳作为 manager 接受证据，不以 `sent=true` 代替接受，也不用 `systemd-notify` 辅助进程代替 MainPID。 |
| 身份与 cgroup | 绑定 32-hex `InvocationID` 与 `MainPID`，核对角色 `ready.json` 的 `senderPid`；`/proc/<MainPID>/cgroup` 含本 unit 的 `ControlGroup`，停止后要求该 cgroup 组空，不以 MainPID 消失代替组空。 |
| 失败收尾 | 停机前重新读取 unit，仅当 `InvocationID` 与 `MainPID` 同时仍匹配本次绑定才发一次 `systemctl --user --no-block stop`；owner 变化即 `REAL_UNIT_OWNER_CHANGED` 并拒绝盲停；清理失败保留 600 证据且 `cleanupVerified=false`，不重试、不按名字杀进程。 |
| 回归 | 新增 `test/real-unit-check.test.cjs` **7 项**，全部注入命令替身，覆盖 ACK 门禁、成功验收、READY 未接受、owner 变化、cgroup 不符、同名占用、动态角色脚本语法；`package.json` 的 check 清单补新执行器。 |

**真实执行结果：** `--run` **exit0**，`ISOLATED_REAL_UNIT_CHECK_PASSED`。unit `lb-realunit-0ef378f015734bc4bec06a8d8d761edf.service`（transient），`InvocationID=d14fd4bd32ef474da265696072f8fb8a`，`MainPID=140472`，`ControlGroup=/user.slice/user-1000.slice/user@1000.service/lb-realunit-…service`，`Type=notify`/`NotifyAccess=main`，`ActiveEnterTimestamp=Tue 2026-11-10 12:38:46 CST`；`ready.json` 记录 `sent=true, bytes=7, senderPid=140472, socketKind=/, readyObserved=false`；`cleanup={stopped:true, groupEmpty:true}`，`cleanupVerified=true`。证据目录 `~/.local/state/localbridge-linux/real-unit-check-0ef378f015734bc4bec06a8d8d761edf/`（目录 700、文件 600，含 `notify-role.cjs`、`ready.json`、`report.json`、`transport/` 及编译产物）。

**统一验证：** 定向 **7/7**；`npm run check` **exit0**、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1545 项 / 1534 通过 / 11 失败**（上批 1538/1530/8，新增 7 项全过）。11 项为 `test/funnel-trial.test.cjs` 7 项、`test/worker-prototype.test.cjs` 1 项、`test/worker-control-registration.test.cjs` 2 项、`test/worker-native-product.test.cjs` 1 项；串行复核前三组合计 **46/46**，`worker-control-registration` 单独 **134/135**（唯一剩余项 `registration: a tagged preparation lease still cannot stop any original role` 定向复核 **1/1** 通过），`worker-prototype` 为 IDE 注入的 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（505>500）。均为并发时序与本机工具环境限制，未改这些模块、未虚构通过、未绕过保护。

**边界与未完成：** 外部只读复核命令（再次 `systemctl --user show`）因 IDE 命令审批超时未执行；程序内收尾已核验 unit inactive 且 cgroup 组空，报告 `cleanupVerified=true`。`productionUnitsChanged=false`、`publicAccess=false`、`lingerChanged=false`、`deploymentReady=false`；未运行 `scripts/lb start/stop/restart/panic`、未写 `~/.config/systemd/user/localbridge.service`、未改业务/QA/网络/账号、未提交 Git。**本批只验收单角色真实通知与单元身份**：C3-B 清单中的双角色 controller/guard 产品组合、同 jobId 执行、维护/普通停止/panic、期限撤权、owner 异常与 51 秒有界窗口仍未执行，M-P2-NATIVE-01 父里程碑与 M-P2-ROLLOUT-01 日常入口/网页客户端联调仍不能标记完成。

**下一整批：** 在同样隔离的 transient unit 之上，按 C3-B 清单扩展双角色本机真实组合验收（双 prepare/finish、单次原 unlock、期限撤权、异常 owner、有界清理），仍不接普通 `lb`/Jobs、不装持久 unit；之后才评审 M-P2-ROLLOUT-01 日常入口与 ChatGPT/Arena 联调。P3 仍排在 P2 之后。

**2026-11-10 第六批：双真实 transient unit 协同与有界清理验收（M-P2-REAL-02，已完成）。** 用户同意执行下一批次后，先只读核查 `startNativeProductRole`／`createNativeProduct` 等组合的真实执行依赖，再按「先提交方案、再执行」完成 C3-B 前置闭环；不改任何生产 `src`、不接普通入口。

| 子任务 | 实际修改与证据 |
|---|---|
| 范围核查（只读） | 确认完整三角色 native product 组合固定提交 `worker/controller/guard` 三个 `localbridge-*-v2-*.service` unit、提交器无 `--collect`、真实 stop 需 `allowStop=true` 与 execution lease、`stopTerminal` 丢 ACK 永久消耗 generation，且会另起私有 loopback MCP 子进程；在「不改生产 src／不装持久 unit／一次性 UUID transient unit」前提下不可直接装入，故本批不做三角色组合，只补其真实 manager 侧前置证据。 |
| 授权门禁与方案 | `scripts/real-unit-pair-check.cjs` 默认 `--plan` 只输出两条 `systemd-run`、两条带条件 `stop`、隔离范围、核验项、失败收尾与禁止项，零命令零文件；仅 `LOCALBRIDGE_REAL_UNIT_PAIR_ACK=I_AUTHORIZE_ISOLATED_PAIR_UNIT_CHECK … --run` 才执行。CLI 不接入 `scripts/lb`、MCP 或任何默认入口。 |
| 双 unit 隔离执行 | 两个 UUID transient unit：`controller` 为 `Type=exec`，`guard` 为 `Type=notify`/`NotifyAccess=main`；两者共用 `RuntimeMaxSec=45`、`TimeoutStopSec=10`、`KillMode=control-group`、`Restart=no`、`UMask=0077`、`NoNewPrivileges=yes`、`Nice=10`、`--collect`。私有 700 目录 + 600 角色/证据 + 单个私有 600 Unix socket；guard 仍用本仓 `src/native/ready-transport.c` 产物由自身 MainPID 发送一次固定 `READY=1`。 |
| 单序握手与核验 | controller 监听私有 socket，只允许同一 `executionId` 的 `prepare` 一次、`finish` 一次，拒绝重放/乱序/到期并落 600 证据；父进程核验两个 unit 的 32-hex `InvocationID`、`MainPID`、`ControlGroup` 互不相同且不嵌套、各自 `/proc/<pid>/cgroup` 归属、guard 的 manager 接受证据与时间戳。 |
| 双 owner 原子收尾 | 停机前先重新读取**两个** unit，仅当所有仍 active 的 unit 的 `InvocationID` 与 `MainPID` 均匹配本次绑定，才发两次 `systemctl --user --no-block stop`；任一 owner 变化即 `REAL_PAIR_OWNER_CHANGED`，冻结全部停止、`cleanupVerified=false`。之后有界等待两个 inactive 并确认两个 cgroup 组空，不以 MainPID 消失代替组空。 |
| 回归 | 新增 `test/real-unit-pair-check.test.cjs` **9 项**，命令、产物、cgroup、角色记录全部注入替身：ACK 门禁/两份动态角色脚本语法、成功路径、READY 未接受、双 owner 冻结零停止、重放、期限撤权、cgroup 嵌套与归属失败、同名占用；`package.json` check 补新执行器。 |

**真实执行结果：** `--run` **exit0**，`ISOLATED_REAL_UNIT_PAIR_CHECK_PASSED`，**9/9** 核验项通过。controller `lb-realpair-5bb8abe3…-controller.service`（`InvocationID=459c6ab7a31a41888b688af3548f503c`，`MainPID=180510`，`Type=exec`）；guard `lb-realpair-5bb8abe3…-guard.service`（`InvocationID=4004d0de1d4541028b21ce8d28d30a3c`，`MainPID=180518`，`Type=notify`/`NotifyAccess=main`，`ActiveEnterTimestamp=Tue 2026-11-10 15:09:27 CST`）。握手 `executionId=8f0bab60-8a92-44c0-ac2b-c4f6a1350307`，controller/guard 均为 `prepare,finish` 各一次、`expired=false`、`error=null`；guard 记录 `sent=true, bytes=7, senderPid=180518, readyObserved=false`。`cleanup={stopped:[controller,guard], groups:{controller:true,guard:true}}`，`cleanupVerified=true`。证据目录 `~/.local/state/localbridge-linux/real-unit-pair-5bb8abe3fa69425782b4fa0ea024b75a/`（目录 700、文件 600、socket 600）。

**统一验证：** 定向 **9/9**；`npm run check` **exit0**、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1554 项 / 1546 通过 / 8 失败**（上批 1545/1534/11，新增 9 项全过，上一批多出的 3 项并发波动本次未复现）。8 项为 `test/funnel-trial.test.cjs` 7 项 + `test/worker-prototype.test.cjs` 1 项，与 M-AVAIL-02 批完全相同；两文件串行复核 **36/36**，其中 worker-prototype 为 IDE 注入的 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（505>500）。未改这些模块、未虚构通过、未绕过保护。

**边界与未完成：** 外部 `systemctl` 只读复核命令因 IDE 审批超时未执行（与上一批相同）；程序内收尾已核验两个 unit inactive 且两个 cgroup 组空。`productionUnitsChanged=false`、`publicAccess=false`、`lingerChanged=false`、`deploymentReady=false`；未运行 `scripts/lb start/stop/restart/panic`、未写 `~/.config/systemd/user/localbridge.service`、未改业务/QA/网络/账号、未提交 Git。**本批是合成双角色生命周期前置验收，不是 C3-B 产品组合**：三角色（`worker/controller/guard`）真实提交、同 worker/原 jobId 一次执行、单次原 lease unlock、维护/普通停止/panic 与控制器硬退出、期限撤权与 owner 异常的实机矩阵、51 秒有界窗口仍未执行；`M-P2-NATIVE-01` 父里程碑与 `M-P2-ROLLOUT-01` 日常入口/网页客户端联调仍不能标记完成。

**下一整批：** 若继续 C3-B，需先就「固定名三 unit + 无 `--collect` + `allowStop=true` + 一次性状态写入 + 私有 MCP 子进程」提交一份独立、绝对上限（≤51 秒）的真实窗口方案与具体回退单，再申请单独维护授权；或先完成 `M-P2-ROLLOUT-01` 的设计评审（仍不切换正式后端）。P3 仍排在 P2 之后。

**2026-11-10 第七批：C3-B 真实窗口授权材料与独立证据复核（M-P2-C3B-PLAN-01，已完成）。** 用户要求「先规划下一整批任务的具体选择，然后执行」。本批选择如下并连续执行完毕：不做三角色真实启停（`PROJECT_PLAN.md` 与 C3-B 清单要求先提交独立窗口方案与回退单、再取得单独维护授权；涉及固定名 unit、无 `--collect`、`allowStop=true`、一次性状态写入等不可逆动作，本轮未给该专项授权）；不抢先 `M-P2-ROLLOUT-01`（父里程碑 `M-P2-NATIVE-01` 未完成）。选择把授权材料做成可执行、可复核、零副作用的代码，为下一批真实窗口提供可审查依据。

| 子任务 | 实际修改与证据 |
|---|---|
| 窗口方案 | `scripts/c3b-window-plan.cjs` 默认 `--plan` 输出 `status='plan-only-not-authorized'`、`executionAuthorized=false`、`deploymentReady=false`；`51s` 绝对上限与 `1+6+15+15+6+3+5` 预算分解、三角色 `localbridge-{worker,controller,guard}-v2-<uuid>.service`、启动顺序、真实 PID/cgroup 核验、失败冻结（不按裸名清理、不杀本机全部 node）、只撤销本次摘要相符 lab 文件的回退单、禁止项与所需授权。CLI 不接入 `scripts/lb`、MCP 或任何默认入口。 |
| 只读前置核验 | `--check` 执行 10 项只读检查：`platform-linux`、预算越界、user manager 与 user bus、两个业务 unit 状态快照、遗留 lab unit、遗留状态锁、`/usr/bin/cc`+`node_api.h`+`ready-transport.c`、8 份三角色源码 sha256 摘要、`/proc` 设备余量；`ready` 仅为全部通过，且 `executionAuthorized` 恒 false。只发 `systemctl --user show` / `list-units`，不发 `systemd-run`/`start`/`stop`/`daemon-reload`。 |
| 独立证据复核 | `--verify <dir>…` 不信任 `report.json` 自述，交叉核对单角色 `ready.json` 与双角色 `controller.json`/`guard.json` 的 pid、senderPid、固定 READY、单序握手与 executionId；核验 report 成功码、`cleanupVerified`、四项关闭标志、命令白名单、无生产 unit 写操作、证据目录 700/文件 600。缺 report 返回 `kind='missing'`，不假定通过。 |
| 回归 | 新增 `test/c3b-window-plan.test.cjs` **9 项**：plan 完整/51s/未授权/CLI 零副作用、干净前置核验全绿且零写命令、遗留 lab unit 与遗留锁拒绝、缺 user bus/manager 如实报告、两种真实证据形状复核、生产 unit 写/未核验清理/伪造 READY、重放握手/开放标志/权限过宽、缺 report；`package.json` check 补新工具。 |

**真实只读执行结果：** `--check` **exit0**，`ready=true`、10/10 检查通过；业务 unit 快照 `localbridge.service` 与 `localbridge-tailscaled.service` 均 `ActiveState=inactive/MainPID=0`，`leftoverLabUnits=[]`、`leftoverLocks=[]`、`loadavg1m=1`、`memAvailableKb=5877688`；8 份源码 sha256 已固定（如 `src/worker-native-role.cjs=4daf0d8f…`、`src/native/ready-transport.c=b2b28abe…`）。`--verify` **exit0**：单角色证据 `real-unit-check-0ef378f0…` 8/8 检查通过、双角色证据 `real-unit-pair-5bb8abe3…` 9/9 检查通过，均 `verified=true`。本批没有创建任何证据目录、unit、socket 或配置文件。

**统一验证：** 定向 **9/9**；`npm run check` **exit0**、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1563 项 / 1552 通过 / 11 失败**（上批 1554/1546/8，新增 9 项全过）。11 项为 `test/funnel-trial.test.cjs` 7 项、`test/worker-prototype.test.cjs` 1 项、`test/worker-control-registration.test.cjs` 1 项、`test/worker-registration-release.test.cjs` 1 项、`test/worker-terminal.test.cjs` 1 项；四文件串行复核 **97/97**，`worker-control-registration` 单独 **133/135**（串行中出现的另外 2 项定向复核 **2/2** 通过），`worker-prototype` 为 IDE 注入的 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（505>500）。均为并发时序与本机工具环境限制，本批未改这些模块、未虚构通过、未绕过保护。

**边界与未完成：** 未创建/启动/停止任何 unit、未发送 READY、未运行 `scripts/lb start|stop|restart|panic`、未写 `~/.config/systemd/user/localbridge.service`、未改任何生产 `src`、未改业务/QA/网络/账号、未提交 Git。三角色真实窗口（同 worker/原 jobId 一次执行、单次原 lease unlock、维护/普通停止/panic/控制器硬退出、期限撤权与 owner 异常实机矩阵、51 秒有界窗口）仍**未执行**且仍**未授权**；`M-P2-NATIVE-01` 父里程碑、`M-P2-ROLLOUT-01` 日常入口/网页客户端联调、`deploymentReady` 与 P3 均保持原状态。

**下一整批：** 凭本批 `--plan` 输出、`--check` 绿档与 `--verify` 复核结果，申请一次**单独完整维护授权**后执行 C3-B 三角色真实窗口；授权须点名具体命令、隔离范围、≤51 秒绝对上限、失败冻结与回退单。未获该授权前不得提交三角色 unit、不得开 `allowStop`、不得切换正式后端；备选为 `M-P2-ROLLOUT-01` 设计评审（仍不切换正式后端），P3 仍排在 P2 之后。

**2026-11-10 第八批：C3-B 隔离停止矩阵与期限撤权真实验收（M-P2-REAL-03，已完成）。** 用户要求执行下一批次。三角色真实窗口仍缺单独完整维护授权，按 AGENTS「某个子任务被阻塞但其他独立任务可以继续」的原则，本批在**既有已授权隔离边界**内把 C3-B 清单第 3 项（维护/普通停止/panic/控制器硬退出/期限撤权，记录真实 PID 与实际组成员/退役）做实；不提交三角色 unit、不开 `allowStop`、不改生产 `src`、不切换正式后端。

| 子任务 | 实际修改与证据 |
|---|---|
| 场景编排 | 新增 `scripts/real-unit-matrix-check.cjs`：默认 `--plan` 输出 5 场景、命令、隔离、核验、失败冻结与回退单，零命令零文件；仅 `LOCALBRIDGE_REAL_UNIT_MATRIX_ACK=I_AUTHORIZE_ISOLATED_STOP_MATRIX … --run` 才执行。每场景独立 UUID transient unit pair（`--collect`、controller `Type=exec`、guard `Type=notify`/`NotifyAccess=main`、`RuntimeMaxSec=45`、`TimeoutStopSec=10`、`Nice=10`、`Restart=no`），复用上一批合成角色与 `src/native/ready-transport.c` 产物；短场景目录标签保证私有 socket 路径不超 `sun_path`。 |
| 五个真实场景 | `maintenance`：单序 `prepare→finish` 后按双 owner 停机；`normal-stop`：两 unit 绑定后立即停、跳过握手；`panic`：不等 READY 接受、generation 可见即冻结并双停；`hard-exit`：仅对**本次绑定** controller MainPID 发一次 `systemctl --user kill --signal=SIGKILL --kill-who=main`，核验其退役后停 guard；`expiry`：`RuntimeMaxSec=8` + 角色 4 秒 deadline，不主动 stop，等 manager 侧退役并记录。 |
| 双 owner 原子收尾 | 停机前重新读取**两个** unit，全部仍 active 的 unit 都匹配本次 `InvocationID`+`MainPID` 才发有界 `--no-block stop`；任一换代即 `REAL_MATRIX_OWNER_CHANGED` 并冻结全部停止。之后核验两个 inactive/not-found、两个 cgroup 组空（或 `--collect` 已回收），不按裸名杀进程。 |
| 执行中发现并修复 | 首轮真实执行 5/5 后只读核查发现 5 个私有 `p.sock` 残留：收尾新增「只 unlink 本次私有 700 目录内的 `p.sock`」并纳入 `cleanupVerified`，旧目录 5 个 socket 已精确清理。第二轮 `panic` 暴露真实竞态：unit 在 owner 检查与 stop 之间被 `--collect` 回收，`systemctl stop` 返回 `Unit ... not loaded`，原逻辑误判清理失败；修复为把 `not loaded/not found` 记为 `alreadyCollected`（已退役）并继续核验，其它错误仍保持 `cleanupVerified=false`，同时补专用回归用例。 |
| 回归 | 新增 `test/real-unit-matrix-check.test.cjs` **10 项**，命令/产物/cgroup/角色记录全部注入替身：ACK 门禁与 plan 零副作用、五场景成功路径与停机次数、owner 变化冻结零停止、握手重放、cgroup 不符、到期未退役、硬退出未退役、同名占用、`--collect` 竞态、非法场景；`package.json` check 补新执行器。 |

**真实执行结果（第三轮，最终）**：`--run` **exit0**，`ISOLATED_STOP_MATRIX_PASSED`，**5/5** 场景通过。证据目录 `~/.local/state/localbridge-linux/real-unit-matrix-0a072f3504fe49bab429916acafde384/`（目录 700、全部文件 600、5 份 `scenario-report.json` + `matrix-report.json`）。真实身份：maintenance controller/guard `248739/248748`、normal-stop `248794/248802`、panic `248849/248857`、hard-exit `248904/248912`（SIGKILL 仅作用于 `248904`）、expiry `248964/248972`。maintenance 握手 `executionId=…` 为 `prepare,finish` 各一次；expiry `retiredByManager=true` 且 `stopped=[]`。五场景 `groups={controller:true,guard:true}`、`socketRemoved=true`、`cleanupVerified=true`；`productionUnitsChanged=false`、`deploymentReady=false`。**首轮与第二轮证据目录已如实保留**，其中首轮 socket 已清理，第二轮 `panic` 失败记录保留用于追溯竞态修复。

**统一验证**：定向 **10/10**；`npm run check` **exit0**、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1573 项 / 1562 通过 / 11 失败**（上批 1563/1552/11，新增 10 项全过）。11 项为 `test/funnel-trial.test.cjs` 7 项、`test/worker-native-startup.test.cjs` 2 项、`test/worker-control-registration.test.cjs` 1 项、`test/worker-prototype.test.cjs` 1 项；三文件串行复核 **54/54**，登记文件单独 **133/135**（串行中出现的另外 2 项定向 **2/2** 通过），`worker-prototype` 为 IDE 注入的 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（505>500）。均为并发时序与本机工具环境限制，本批未改这些模块、未虚构通过、未绕过保护。真实执行后用 `scripts/c3b-window-plan.cjs --check` 后置只读复核：`ready=true`，`no-leftover-lab-units=none`、`no-leftover-state-locks=none`，两个业务 unit 仍 `inactive/MainPID=0`；证据目录内 `p.sock`/临时文件残留计数 **0**，历史矩阵目录残留 **0**。

**边界与未完成**：未改任何生产 `src`、未安装持久 unit、未启用 linger、未开 `allowStop`、未运行 `scripts/lb start|stop|restart|panic`、未写 `~/.config/systemd/user/localbridge.service`、未改业务/QA/网络/账号、未提交 Git。三角色（`worker/controller/guard`）真实产品组合、同 worker/原 jobId 一次执行、单次原 lease unlock、51 秒有界窗口仍**未授权、未执行**；`M-P2-NATIVE-01` 父里程碑、`M-P2-ROLLOUT-01` 日常入口/网页客户端联调、`deploymentReady` 与 P3 均保持原状态。

**下一整批**：C3-B 三角色真实窗口仍需一次点名具体命令、隔离范围、≤51 秒绝对上限、失败冻结与回退单的**单独完整维护授权**；本批的 `--plan`、`--check` 绿档、独立证据复核与停止矩阵实机证据已齐备，可作为该授权的附件。未获授权前的备选为 `M-P2-ROLLOUT-01` 设计评审（仍不切换正式后端），P3 仍排在 P2 之后。

**2026-11-10 第九批：三 unit 真实身份验收与 C3-B 窗口冲突评估（M-P2-REAL-04，已完成）。** 用户回复「同意授权」后，先用只读探索复核完整 `createNativeProduct` 三角色真实窗口的可行性，发现阻塞**不是授权不足而是技术硬冲突**，因此不擅自放宽架构/窗口上限，改按「阻塞时推进独立任务」完成两件可闭环的工作。

| 子任务 | 实际修改与证据 |
|---|---|
| 窗口可行性核查（只读） | `scripts/c3b-window-plan.cjs` 新增 `--assess`：结构化列出 6 条硬冲突——固定名 unit/无 `--collect`（`worker-instances.cjs:32,144`、`worker-submission.cjs:116,130`）、`allowStop=true` 与丢 ACK 永久消耗 generation（`worker-systemd.cjs:56,313-340`）、一次性 O_EXCL 状态（`worker-native-product-scope.cjs:47`）、私有 loopback MCP 子进程（`worker-product-controller.cjs:56`）、**预算超窗**（`cleanupMs=60s`/`observationMs=70s`/guard `RuntimeMaxSec=60s`/startup 45s + registration 15s > 51s）、授权范围（docs `:450,454-460`）；给出 3 项必须由用户决定的事项，`executionAuthorized=false`。 |
| 三 unit 真实验收 | 新增 `scripts/real-unit-triple-check.cjs`：默认 `--plan` 零副作用，仅 `LOCALBRIDGE_REAL_UNIT_TRIPLE_ACK=I_AUTHORIZE_ISOLATED_TRIPLE_UNIT_CHECK … --run` 才按 `worker→controller→guard` 顺序提交三个 UUID transient unit（`--collect`、`RuntimeMaxSec=45`、worker/controller `Type=exec`、guard `Type=notify`/`NotifyAccess=main`）。合成角色，不写 manifest/registry/lease，不 fork MCP 子进程，不开 `allowStop`。 |
| 三 owner 原子收尾 | 停机前重新读取**三个** unit，全部仍 active 的 unit 都匹配本次 `InvocationID`+`MainPID` 才发有界 `--no-block stop`；任一换代冻结全部停止。`--collect` 竞态 `not loaded` 记为 `alreadyCollected`；核验三个 inactive/not-found、三个 cgroup 组空、只 unlink 本次私有 `p.sock`；失败如实 `cleanupVerified=false`。 |
| 执行中发现并修复 | 首轮真实执行 7/9 后 `controller-mainpid-in-own-cgroup` 失败且 controller 在收尾前已 inactive。根因：`src` 外的合成 `controllerSource()` 用固定 `controller.json.tmp`，`prepare`/`finish` 两次 fire-and-forget `save()` 并发 `rename` 触发未处理拒绝，使 MainPID 提前退出（此前 pair/matrix 中 controller 常提前 inactive 亦由此引起）。修复：`scripts/real-unit-pair-check.cjs` 的 `controllerSource`/`guardSource` 改用唯一递增临时名、`void save().catch(...)`、`listen` 回调内 `try/catch`；相关四套回归 36/36 复验后重新真实执行全绿。 |
| 回归 | 新增 `test/real-unit-triple-check.test.cjs` **8 项**：plan/ACK 门禁与 `--assess` 输出、三 unit 成功路径、READY 未接受、三 owner 冻结、cgroup 不符、重放/错误 pid、同名占用、`--collect` 竞态；`package.json` check 补新执行器。 |

**真实执行结果（第二轮，最终）**：`--run` **exit0**，`ISOLATED_REAL_UNIT_TRIPLE_CHECK_PASSED`，**9/9** 核验项通过。证据目录 `~/.local/state/localbridge-linux/real-unit-triple-232cbcf06b234fb59ca12e060f6dc5ec/`（目录 700、文件 600）。worker `MainPID=287639`/`InvocationID=4f6c5621…`/`Type=exec`，controller `287652`/`a041f13b…`/`Type=exec`，guard `287660`/`df61542c…`/`Type=notify`/`NotifyAccess=main`；三个 `ControlGroup` 独立不嵌套。guard 记录 `sent=true, bytes=7, senderPid=287660`；单序握手 `executionId=9ba67cca-…` 为 `prepare,finish` 各一次；`cleanup={stopped:[worker,controller,guard], groups:{worker:true,controller:true,guard:true}, socketRemoved:true}`，`cleanupVerified=true`、`productionUnitsChanged=false`、`deploymentReady=false`。首轮失败证据目录 `real-unit-triple-afc23b78…` 如实保留用于追溯角色竞争修复，其 socket 已清理。

**统一验证**：定向受影响四套回归合计 **36/36**（pair 9、matrix 10、triple 8、c3b 9）；`npm run check` **exit0**、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1581 项 / 1572 通过 / 9 失败**（上批 1573/1562/11，新增 8 项全过）。9 项为 `test/funnel-trial.test.cjs` 7 项、`test/worker-control-registration.test.cjs` 1 项、`test/worker-prototype.test.cjs` 1 项；串行复核 **36/36** 与 **135/135**，`worker-prototype` 为 IDE 注入的 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（505>500）。均为并发时序与本机工具环境限制，本批未改这些模块、未虚构通过、未绕过保护。后置 `c3b-window-plan.cjs --check`：`ready=true`，`no-leftover-lab-units=none`、`no-leftover-state-locks=none`，两个业务 unit 仍 `inactive/MainPID=0`；证据目录 socket/临时文件残留 **0**。

**边界与未完成**：未改任何生产 `src`（仅修复 `scripts/` 下合成角色脚本）、未安装持久 unit、未启用 linger、未开 `allowStop`、未运行 `scripts/lb start|stop|restart|panic`、未写 `~/.config/systemd/user/localbridge.service`、未改业务/QA/网络/账号、未提交 Git。本批是**合成三 unit 生命周期验收**，与 C3-B 完整清单的差距明确：无 `createNativeProduct`/manifest/`capabilityHash`、无 registry `bind`、无 `startNativeProductRole` 真实入口、无 terminal-offer/双 arm/publish、无同 worker/原 jobId 一次执行、无单次原 lease unlock、无产品语义的停止矩阵。`M-P2-NATIVE-01` 父里程碑、`M-P2-ROLLOUT-01`、`deploymentReady` 与 P3 均保持原状态。

**下一整批（需用户决策，不再自动推进）**：完整 C3-B 三角色真实窗口必须先就 `--assess` 的 3 项明确表态——① 51 秒绝对上限是否放宽到覆盖 60–70 秒内部预算；② 是否允许固定名 unit、无 `--collect` 与 `allowStop=true` 的本次窗口；③ 是否允许修改生产时间常量（架构变更，需单独评审）。若三项均不放宽，则完整窗口保持未授权，后续只能做 `M-P2-ROLLOUT-01` 设计评审或维持现有隔离验收成果；P3 仍排在 P2 之后。


**2026-11-10 第十批：M-P2-ROLLOUT-01 设计评审（M-ROLLOUT-DESIGN-01，已完成）。** 第九批留下的三项待决由用户于本日全部否决：① 不放宽 51 秒绝对上限、不执行完整 C3-B 三角色真实窗口；② 不允许固定名 unit/无 `--collect`/`allowStop=true` 的窗口；③ 不修改生产时间常量。用户理由为「风险与开发收益之间更合理的选择」，并要求优先转向 `M-P2-ROLLOUT-01` 的**设计评审**。本批据此只产出可审查、可复核、零副作用的评审材料，**不实施、不切换正式后端**；此前各批「下一整批」段中的「仍不切换正式后端」约束与「P3 仍排在 P2 之后」保持不变。

| 子任务 | 实际修改与证据 |
|---|---|
| 决策记录 | `scripts/rollout-design-review.cjs` 的 `buildDecisionRecord()` 输出 `evidence=rollout-design-decision-record`，6 项全 false：`completeC3BWindowExecuted`、`absoluteWindowRaisedBeyond51s`、`productionTimeConstantsChanged`、`allowStopEnabled`、`fixedNameUnitsWithoutCollectAllowed`、`backendSwitched`；并记录 5 条后果（完整窗口保持未授权、既有隔离验收成果不作产品组合替代结论、父里程碑未完成不得进入实施、`deploymentReady` 保持 false、后续真实操作仍需单独授权）。 |
| 门槛链与现状盘点 | `GATES` 固定为 `M-P2-PRODUCT-03`（本机实验已完成）→ `M-P2-NATIVE-01`（**blocking**，父里程碑仍未完成）→ `M-P2-ROLLOUT-01`（**blocking**，仅设计评审）→ `P3`（排在 P2 之后）。`inventory` 列出 7 项已具备能力（`scripts/lb`、`src/bridge.cjs`、`src/server.cjs` 默认普通 Jobs、两类隧道、`src/setup.cjs`、四套隔离验收脚本、未上线的客户端材料）与 5 项缺口（父里程碑、生产入口未接线、隧道路径未验证、真实 ChatGPT/Arena 联调、准入与长期稳定性证据）。 |
| 阶段与接口设计 | `phases` 为 S0 前置门槛 → S1 显式可选开关 → S2 普通启停接线 → S3 两类隧道 → S4 真实客户端联调 → S5 准入决定，每阶段均有 `entryCondition`/`exitEvidence`/`rollback`；S0 明确 `blockedBy=M-P2-NATIVE-01 未完成`，S5 要求长期稳定性证据充分且「改默认值另行评审」。`interfaces` 覆盖 CLI/unit 模板、`src/bridge.cjs`、`src/server.cjs`、隧道路径与客户端 5 层，全部保持 `commandBackend=null` 默认、`PUBLIC_ACK`/`assertPublicReady` 顺序与 `WORKER_BACKEND_OPT_IN_INVALID` 校验不变。 |
| 风险、验收与冻结 | 7 项风险（默认后端漂移、公网暴露、持久化蔓延、错代停机、一次性状态残留、会话延续、授权蔓延）各带缓解；5 条里程碑验收条件（普通 Jobs 仍默认、两条路径真实证据、真实客户端联调与外网关闭核对、无遗留资源、独立复核）；`failureFreeze` 保留冻结后续阶段、`unverified` 如实记录、禁止按裸 unit 名批量清理。`forbidden` 含切换正式后端、改变普通 Jobs 默认、修改生产时间常量、`allowStop=true`、完整 C3-B 窗口、安装持久 unit、公网/linger、Git 操作。 |
| 只读前置核验 | `runRolloutReadinessCheck()` 11 项：平台、user manager、user bus、两个业务 unit inactive、无遗留 lab unit、无遗留状态锁、`PUBLIC_ACK` 未设置、默认仍普通 Jobs（`commandBackend \|\| new Jobs(` 与 `WORKER_BACKEND_OPT_IN_INVALID`）、公网门禁在位（`PUBLIC_ACK_REQUIRED` + `assertPublicReady`）、5 份源码 `deploymentReady: false`、11 份评审依据文件 sha256 摘要固定。命令仅 `systemctl --user show/list-units` 只读；CLI 无 `--run`、无 ACK，未知参数一律 `ROLLOUT_REVIEW_OPTIONS_REFUSED`（exit2）。 |
| 回归与静态清单 | 新增 `test/rollout-design-review.test.cjs` **11 项**：plan 的 reviewOnly/禁止项、决策记录 6 项 false、门槛链与阻塞、阶段/清单/接口/风险/验收完整性、干净核验且无变更性命令、遗留 lab unit 与锁、业务 unit active 与 `PUBLIC_ACK`、默认后端被改或公网门禁被删、`deploymentReady` 被翻成 true、非 linux/无 bus/无 manager、`--decision` 可用且 `--run` 等被拒。`package.json` 的 `npm run check` 补入新脚本。 |
| 执行中发现并修复 | 首次 `--check` 的 `source-digests-recorded=false`：只读清单误写 `src/worker-deployment-check.cjs`，实际路径为 `scripts/worker-deployment-check.cjs`，已修正。定向测试一处断言把「未上线」标注误判在 `note` 字段（实际在 `item`），改为 `item + note`，属测试断言错误而非产品缺陷。两处修复后复核均通过。 |

**真实只读执行结果**：`node scripts/rollout-design-review.cjs --plan` **exit0**（`status=design-review-only-not-authorized`、4 gates / 6 phases / 7 risks、`implementationAuthorized=false`）；`--decision` **exit0**（6 项全 false，`chosen=M-P2-ROLLOUT-01 设计评审（仍不切换正式后端）`）；`--check` **exit0 / ready=true，11/11**：两个业务 unit 均 `ActiveState=inactive`/`MainPID=0`，`no-leftover-lab-units=none`、`no-leftover-state-locks=none`、`public-ack-unset=unset`，11 份依据文件摘要全部 64 位 sha256。零 unit 创建/启停、零配置写入、零 READY、零公网动作。

**统一验证**：定向 `test/rollout-design-review.test.cjs` **11/11**（`--test-concurrency=1`，exit0）；`npm run check` **exit0**、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1592 项 / 1582 通过 / 10 失败**（上批 1581/1572/9，新增 11 项全过）。10 项为 `test/funnel-trial.test.cjs` 7 项、`test/worker-control-registration.test.cjs` 1 项、`test/worker-launch.test.cjs` 1 项、`test/worker-prototype.test.cjs` 1 项；最后一项为 IDE 注入的 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（505>500）。四个文件串行复核 **193/193，exit0**，均为并发时序与本机工具环境限制；本批未改这些模块、未虚构通过、未绕过保护。

**边界与未完成**：未改任何生产 `src`（只新增 `scripts/` 与 `test/` 文件、改 `package.json` 静态清单）、未切换正式后端、未改变普通 Jobs 默认、未安装持久 unit、未启用 linger、未开 `allowStop`/公网、未运行 `scripts/lb start|stop|restart|panic`、未写 `~/.config/systemd/user/localbridge.service`、未改业务/QA/网络/账号、**未提交或推送 Git**（远端分支仍停在上一批的 `f3498f9`；`docs/C3B_DECISION_REVIEW_PROMPT.md` 在本地与远端当时均为第九批时点快照，决策状态标注由下一批补记）。`M-P2-NATIVE-01` 父里程碑、`deploymentReady`、P3 与完整 C3-B 窗口均保持原状态；S0 门槛仍阻塞，ROLLOUT **实施未授权**。

**下一整批（不自动推进）**：S0 被 `M-P2-NATIVE-01` 阻塞，设计评审已完成，下一批不应自行进入实施、切换后端或推进 P3。可选方向需用户明确：① 就 `M-P2-NATIVE-01` 提交新的完整方案与单独维护授权（回到产品/架构决策，本批未获此授权）；② 维持现有隔离验收成果，仅做 P2 收尾与文档一致性复核；③ 若希望 ChatGPT 通过 GitHub 插件复核本设计评审，需另行授权把本批改动推送到远端。任何真实 unit/公网/开机自启操作仍须点名命令、隔离范围、失败冻结与回退的单独授权。


**2026-11-10 第十一批：P2 阶段性收尾与一致性审计（M-P2-CONSISTENCY-01，已完成）。** 依用户要求，本批只做「零副作用、只读核验 + 必要的文档修订」：不触碰生产源码、运行入口、配置/凭据、真实 unit、公网与 linger，不提交或推送 Git。第十批留下的可选方向②据此收尾。

| 子任务 | 实际修改与证据 |
|---|---|
| 只读审计工具 | 新增 `scripts/p2-consistency-audit.cjs`：默认 `--audit`，无 `--run`、无 ACK、无写入；12 项检查为静态清单完整性、决策记录、决策提示词时点、当前状态标志、过度宣称、文档链接、命令登记、CLI 模式、历史 shell 口径、公开时限、批次编号连续、生产源码未改。唯一外部命令是只读 `git status --porcelain`，且可注入；输出 `sideEffects` 明确 `fileWrites=0 / serviceActions=0 / configWrites=0 / gitMutations=0`。`package.json` 的 `npm run check` 补入新脚本。 |
| 修订前基线 | 真实执行 `--audit` **exit1 / 5/12**：`check-list-complete`（新脚本未登记）、`decision-prompt-dated`（决策材料停在第九批待决时点）、`doc-links-resolve`（10 处失效链接）、`commands-registered`（7 个只读脚本未进命令文档）、`shell-default-noted`、`public-lifetime-consistent`、`batch-numbering-continuous`（序列为 2–10，第一批缺编号）。与只读探索结论一致，未把猜测当结论。 |
| 必要的文档修订 | ① `docs/C3B_DECISION_REVIEW_PROMPT.md` 顶部补「决策状态」块（三项已全部否决、选择 A、结论见第十批节），**第 2 节提示词正文保留原样**以便外部复核；3.3 的「未提交过 Git（本次上传为首次）」改为首次提交 `f3498f9` 后的准确表述，A/B 标注用户已选 A。② 10 处失效链接：`BEGINNER_GUIDE.md` 3 处、`docs/BRIDGE_SERVICE.md` 4 处、`docs/COMMANDS.md`、`docs/CHATGPT_ARENA_MCP.md`、`docs/ARENA_QUICKSTART.md` 各 1 处（已删除的 `ARENA_FEEDBACK_2026-10-14.md` 改为带说明的纯文本）。③ `docs/RELEASE_CHECKLIST.md`：新手指南路径改根目录、公网时限由「每次最多 2 小时」改为「示例 2 小时，范围 1–72 小时（默认 12）」。④ `docs/COMMANDS.md` 补录 8 个零副作用脚本及其 `--plan/--assess/--check/--decision/--verify/--run/--audit` 与 ACK 边界，并加「历史时点说明」统一澄清 `ARCHITECTURE.md`、`docs/MCP_CAPABILITIES.md`、`docs/BOARD_LOOPBACK.md` 中 2026-10-08 的 `shell=true` 方向记录与现行 `shell=false` 沙箱默认（**三份历史文档原文不动**）。⑤ `PROJECT_PLAN.md`：补「第一批」编号、把不准确的固定行号引用改为节名引用、修 2 处历史日志死链与过时「第11节」、修正第十批边界段把文档滞后只归因于远端的表述。 |
| 回归 | 新增 `test/p2-consistency-audit.test.cjs` **12 项**：干净审计全绿与零副作用元数据、清单漏检/过期条目、决策记录与提示词时点、当前状态缺标志、过度宣称、死链与跳出仓库、`extractLinks` 边界、命令未登记与 CLI 模式不符、历史口径/公开时限、批次编号断裂、`src/` 改动被拒、CLI 只读且拒绝 `--run/--fix`。全部用注入替身，不写文件、不跑服务命令。 |

**真实只读执行结果**：修订后 `node scripts/p2-consistency-audit.cjs --audit` **exit0 / ready=true，12/12**（`brokenLinks=0`、`batchNumbers=1..11`、`sourceChanges=none`）；`node scripts/rollout-design-review.cjs --check` **exit0 / 11/11 ready**（两个业务 unit 仍 `inactive/MainPID=0`，无遗留 lab unit/锁，`PUBLIC_ACK` 未设置，默认仍普通 Jobs，`deploymentReady` 仍 false）。零 unit 启停、零配置写入、零 READY、零公网动作、零 Git 变更操作。

**执行中发现并修复**：① `scripts/p2-consistency-audit.cjs` 的 `no-production-source-changes` 原先把 `git status --porcelain` 结果 `trim()` 后再 `slice(3)`，前导状态列被吃掉，`src/` 改动会漏判——改为保留原始行再切前三列，这是**真实缺陷**，由注入「` M src/server.cjs`」的回归用例锁定。② 同脚本 `staleInCheck` 原用 async `filter`（Promise 恒为真）导致过期条目永远为空，改为显式循环。③ 补录表格中 `LOCALBRIDGE_REAL_UNIT_MATRICK_ACK` 拼写笔误已改回 `MATRIX_ACK`。④ 测试注入不够精确（决策表述需全局替换、链接基准目录、CLI 模式需覆盖所有出现位置、批次编号应制造中间缺口）共 4 处，属测试断言修正。

**统一验证**：定向 `test/p2-consistency-audit.test.cjs` + `test/rollout-design-review.test.cjs` 合计 **23/23**（`--test-concurrency=1`，exit0）；`npm run check` **exit0**、`git diff --check` clean、IDE 诊断 0；全量 `npm test` **1604 项 / 1594 通过 / 10 失败**（上批 1592/1582/10，新增 12 项全过）。10 项为 `test/funnel-trial.test.cjs` 7 项、`test/worker-control-registration.test.cjs` 1 项、`test/worker-prototype.test.cjs` 1 项、`test/worker-registration-workflow.test.cjs` 1 项；最后一项为 IDE 注入 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（505>500）。四文件串行复核 **180 项 / 179 通过 / 1 失败**：`worker-control-registration.test.cjs` 的 A31 在长串行运行中报 `bootstrap-prepare / ACQUIRE_UNVERIFIED`（期望 `verified`），该用例三次单独定向重跑均 **4/4 exit0**，属偶发时序；本批未改这些模块，如实记录、不虚构全绿、不绕过保护。

**边界与未完成**：未改任何生产 `src`（`no-production-source-changes` 检查与 `git status` 双重确认）、未切换正式后端、未改普通 Jobs 默认、未改运行入口/配置/凭据、未安装持久 unit、未启用 linger、未开 `allowStop`/公网、未运行 `scripts/lb start|stop|restart|panic`、**未提交或推送 Git**（远端仍停在 `f3498f9`，因此远端看到的是第九批时点的 `docs/C3B_DECISION_REVIEW_PROMPT.md`）。`M-P2-NATIVE-01` 父里程碑、完整 C3-B 窗口、`deploymentReady`、P3 与 ROLLOUT 实施均保持原状态。已知遗留：`scripts/rollout-design-review.cjs` 中 `source: 'PROJECT_PLAN.md:1217,1308'` 一类固定行号会随文档编辑偏移，本批按「只允许必要的文档修订」未改脚本，仅登记；`PROJECT_PLAN.md` 历史日志中 `docs/BOARD_SCP.md` 等当时路径保留为历史事实。

**下一整批（不自动推进）**：P2 收尾已完成，S0 仍被 `M-P2-NATIVE-01` 阻塞。可选方向需用户明确：① 授权把第十、十一批改动推送到远端，使 ChatGPT 通过 GitHub 插件读到最新决策与审计结论；② 就 `M-P2-NATIVE-01` 提交新的完整方案与单独维护授权；③ 维持现状，仅做后续复核。任何真实 unit/公网/开机自启操作仍须点名命令、隔离范围、失败冻结与回退的单独授权；P3 仍排在 P2 之后。


> **更正（2026-11-11 第十三批文档纠偏）**：本节下方「**默认策略仍为 v3**」、以及「下一整批」段中「唯一待决动作是把 native 启动组合的默认登记策略从 v3 切到已有的 v5/LIR1，这需要用户明确授权」与所引「项目历史 `:61`」，**均为错误叙述**，已由第十三批只读基线核查推翻，不得当作当前状态或待决项使用。准确事实：完整 Native 产品组合由 `src/worker-native-startup.cjs:38` 默认 `LIR1_REGISTRATION_POLICY`（v5），`:41` 对 `nativeProduct` 强制 v5；`M-P2-REG-02` 已于 2026-11-06 获明确授权实施（见 `PROJECT_PLAN.md:65, 718-726`，用户原话「同意，完成本机默认策略与兼容回归（推荐）」），`M-P2-STABILITY-05` 已于 2026-11-08 完成（`:1018-1042`），`:750` 与 `:1020` 已声明旧叙述被取代。A31 的 v3 保守拒绝仅存在于独立低层 `createControlRegistration`（`src/worker-control-registration.cjs:36`）与 registration 测试 fixture 的兼容路径，不影响产品组合。本节原文保留为历史快照，结论以第十三批节为准。

**2026-11-11 第十二批：M-P2-STABILITY-01 worker 登记竞争稳定性收尾（已完成）。** 用户明确「同意下一批调整为 M-P2-STABILITY-01，优先解决 worker 登记竞争问题，而不是继续做 P2 文档收尾」。同一日用户另授权把第十、十一批改动推送到远端（`f3498f9..14aa05e`），该推送已在本批开始前完成并核验。本批不再做文档一致性修订，聚焦上一批验证中唯一未归零的非环境噪音失败：`test/worker-control-registration.test.cjs` 的 A31 在四文件长串行复核中偶发 `result.status='unverified'` / `result.failureStage='registration'` / `bootstrap-prepare` / `ACQUIRE_UNVERIFIED`，并伴随 `refusals.controller={stage:'poll',phase:'paused',reason:'LEDGER_OBSERVATION',ledgerObservation:{point:'CURRENT',check:'IDENTITY'}}`。

| 子任务 | 实际修改与证据 |
|---|---|
| 只读复现与调用链 | 追踪 `src/worker-control-registration.cjs:139-149`（`publish-registering` → `bootstrap-prepare` → `prepare()` 15s 有界）、`src/worker-registration-ledger.cjs` 的 `createPausedLedgerReader.inspect()` 在 `CURRENT` 点比较路径 lstat 与 fd 身份、`src/worker-registration-policy.cjs:9-14` 的 v3/v4/v5 模式表、私有控制子进程 100ms 轮询与 `registry.save()` 的两次 `fs.rename`。判定：主进程 prepare 的原子发布与子进程 paused 账本观察并发，CPU 拥塞拉长窗口即触发 v3 的 `identityRecheck=false` 直接拒绝；CPU 空闲时错开则登记成功，故用例是否通过取决于时序巧合。该现象在历史节 `:1655` 已有描述，本批把它与 A31 偶发失败关联并给出确定性证据。 |
| 确定性证据 | 用既有 `test/fixtures/worker-registration-interleaving.cjs` 的 `runInterleavingCase({kind:'ledger',point:'CURRENT',change:'transition'})`（真实文件 + 受控调度间隙，不伪造 nlink/inode）：v3 与 v4 均 `passed=true / accepted=false / opens=1`，拒绝为 `{reason:'LEDGER_OBSERVATION',ledgerObservation:{point:'CURRENT',check:'IDENTITY'}}`；v5/LIR1 `passed=true / accepted=true / refusal=null / opens=2`（`claimPausedLedgerIdentityRecheck` + 一次有界 `claimPausedReopen`）。三次均 `cleanupVerified=true`。证明该失败是**既定策略边界**，不是超时、性能不足或新缺陷；也证明生产已有解法。 |
| 测试侧修复 | 只改 `test/worker-control-registration.test.cjs`：A31 的 `fixture(t)` 改为 `fixture(t, 'unified-v2', LIR1_REGISTRATION_POLICY)`，用例名与核心断言（rival 在 native I/O 前被拒、`verified`、prepare 调用一次、一次性持久 claim、`ALREADY_USED`、无 admission/READY）**全部保留**；补 `assert.deepEqual(f.refusals(), {controller:null,guard:null})` 把「成功路径不得带保守拒绝」显式化。新增 `M-STABILITY` 用例把上述 v3/v4 拒绝与 v5 恢复形态固定为断言。理由注释写入用例上方：A31 验证的是 rival 排除与一次性 claim，不是 v3 账本身份边界；v3 拒绝仍由同文件 PR1/PR2、`runInterleavingMatrix` 60 项与真实子进程交错用例覆盖。 |
| 未实施的产品决策 | **默认策略仍为 v3**：`src/worker-registration-policy.cjs` 的 `REGISTRATION_POLICY`、任何 `src/` 文件、任何默认选择均未改。项目历史 `:61` 明确「M-P2-REG-02 拟仅将 native 启动组合默认选现有 v5，须按既有要求先确认；没有实施默认切换」，本批不擅自放宽拒绝边界、不延长窗口、不跳过 poll、不缓存授权、不增加恢复次数。 |

**真实执行结果**：`node --test --test-concurrency=1 --test-name-pattern='A31|M-STABILITY' test/worker-control-registration.test.cjs` 首轮 **5/5 exit0**；连续 **10 次重放全部 5/5（50/50），0 次失败**。全量 `npm test` 中 A31 两个变体与 M-STABILITY 均通过；`worker-control-registration.test.cjs` 在并发下唯一的失败是另一个用例 `DIAG1` 的 `socket hang up / ECONNRESET`，与本次改动无关。

**统一验证**：全量 `npm test` **1605 项 / 1596 通过 / 9 失败**（上批 1604/1594/10，新增 M-STABILITY 1 项通过）。9 项为 `test/funnel-trial.test.cjs` 7 项并发时序、`DIAG1` 1 项 socket 时序、`test/worker-prototype.test.cjs` 1 项 IDE 注入 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（505>500）。失败所在三文件串行复核 **172/172，exit0**（上批同口径为 180 项 1 失败）；`npm run check` exit0、`git diff --check` clean、IDE 诊断 0、`p2-consistency-audit --audit` **12/12**。未绕过保护、未虚构串行全绿、未把并发噪音与代码失败混记。

**边界与未完成**：`git status` 仅 ` M test/worker-control-registration.test.cjs`（后续加本批计划文档），**生产 `src/` 零改动**；未改生产时间常量、未开 `allowStop=true`、未放宽 51 秒绝对上限、未执行完整 C3-B 三角色窗口、未切换正式后端、未改变普通 Jobs 默认、未安装持久 unit、未开公网/linger、未运行 `scripts/lb start|stop|restart|panic`、**未提交或推送 Git**（远端仍为 `14aa05e`）。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、ROLLOUT 实施未授权、P3 仍排在 P2 之后。**已知遗留**：默认 v3 下正常原子账本发布仍会触发保守拒绝，这是策略边界而非本批回归失败；`scripts/rollout-design-review.cjs` 中个别固定行号引用仍会随文档编辑偏移（第十一批已登记）。

**下一整批（不自动推进）**：本批已把 A31 偶发失败归零并锁定根因。若要从产品层面**消除**正常原子发布导致的误拒，唯一待决动作是把 native 启动组合的默认登记策略从 v3 切到已有的 v5/LIR1——这需要用户明确授权，属 `M-P2-REG-02` 范围，且须先给出具体方案与影响面，不得凭一次提速推导握手成功率。可选方向：① 授权「默认切 v5」的设计评审与最小实施（含全策略矩阵回归）；② 维持现状，仅在本批基线上做后续复核；③ 先由 ChatGPT 通过已更新的远端仓库复核本批结论。任何真实 unit/公网/开机自启操作仍须点名命令、隔离范围、失败冻结与回退的单独授权。


**2026-11-11 第十三批：文档纠偏（M-P2-REG-03 决策落地，已完成）。** 用户批准「仅修正 `PROJECT_PLAN.md`，完成一致性审计，不修改生产代码」，据此把上一批 `M-P2-REG-03` 提交的 A 方案（保留历史快照 + 加注）落地。

| 子任务 | 实际修改与证据 |
|---|---|
| 纠偏依据 | 上一批只读核查已确认：`src/worker-native-startup.cjs:38` 默认 `LIR1_REGISTRATION_POLICY`，`:41` 对 `nativeProduct` 强制 v5；`PROJECT_PLAN.md:65, 718-726` 记录 `M-P2-REG-02` 于 2026-11-06 获明确授权实施（用户原话「同意，完成本机默认策略与兼容回归（推荐）」），`:750` 声明旧 REG-01 叙述被取代；`:1018-1042` 记录 `M-P2-STABILITY-05` 于 2026-11-08 完成，`:1020` 声明旧「默认 false/未采用」被取代；`docs/DUAL_AGENT_REVIEW_2026-10-15.md:1598-1604`、`:1319-1339` 与 `docs/REGISTRATION_PROFILING.md:140` 一致。`git diff 14aa05e -- src/` 为空 → **无实现回退、无分支差异，纯文档叙述回退**。 |
| 实际修订（仅 `PROJECT_PLAN.md`） | ① 顶部「当前」段改写为准确状态，删除「默认切 v5 需用户确认」的待决表述；② 第十二批节标题下加入醒目更正注记，点名该节「默认策略仍为 v3」「唯一待决动作…需用户授权」及失效行号 `:61`（真实引文在 `:67`，而 `:65` 已宣告完成）为错误叙述，**第十二批原文保留为历史快照**；③ 追加本批与第十四批交接节。第十、十一批未发现同类策略默认误述，未改。 |
| 一致性审计 | 复核 `node scripts/p2-consistency-audit.cjs --audit` **exit0 / 12/12**（`brokenLinks=0`、`sourceChanges=none`、批次序列 `1..14`）；`npm run check` exit0、`git diff --check` clean、IDE 诊断 0。另以只读方式复核三策略既有资产：`worker-native-startup` + `registration-adoption` + `registration-policy` 串行 **45/45**，`runInterleavingMatrix` **60/60**，`scripts/` 对登记策略参数 **0 命中**。 |
| 如实登记的遗留 | 现有 12 项审计**未覆盖**「登记策略默认值」类叙述矛盾，因此本批的 12/12 只证明既有 12 项成立，**不等于**审计能防止同类叙述回退再发生；按本批授权范围未改 `scripts/p2-consistency-audit.cjs`，此缺口留待后续单独授权。`scripts/rollout-design-review.cjs` 中 `source: 'PROJECT_PLAN.md:1217,1308'` 一类固定行号引用仍会随文档编辑偏移（第十一批已登记，本批未改脚本）。`M-P2-STABILITY-01` 编号在 2026-11-07 与第十二批复用，检索时需注意。 |

**边界**：本批只改 `PROJECT_PLAN.md` 一个文件；未改任何生产 `src`、测试、脚本或配置；未改默认策略、未启停 unit、未开公网/linger、未提交或推送 Git（远端仍 `14aa05e`）。**结论：完整 Native 产品组合已默认 v5/LIR1 且已授权实施，无需也不得重复切换；A31 的 v3 保守拒绝只影响低层兼容路径。**

**2026-11-11 第十四批：运行环境来源核查（只读，已完成）。** 用户批准「允许只读核查，查清两个 active unit 的启动来源、运行目的和当前状态，不进行停止或重启」。背景：第十二批基线时两个业务 unit 为 `inactive`，`M-P2-REG-03` 只读核验发现其变为 `active`（`rollout-design-review.cjs --check` 为 `10/11`，唯一失败 `production-units-inactive`）。

| 核查维度 | 只读证据 | 结论 |
|---|---|---|
| 启动来源 | `systemctl --user show`：`localbridge-tailscaled.service` `MainPID=42440`，`ExecMainStartTimestamp=09:50:58`，`InvocationID=4c1944d4…`；`localbridge.service` `MainPID=42765`，`ExecMainStartTimestamp=09:52:04`，`InvocationID=f4fbc9c6…`；两者 `PPID=1502`（`user@1000.service`），cgroup 属 `user@1000.service`。`~/.config/systemd/user/localbridge.service` mtime 为 `09:52:04.339`，文件头注明「Generated by scripts/lb」；`bridge-status.json` 的 `startedAt=2026-11-11T01:52:05.866Z`；`audit.jsonl` 留有 `2026-11-11T01:52:05.776Z bridge.starting` 与 `01:52:06.571Z tunnel.connected / foreground`。 | 由**外部于 2026-11-11 09:50:58 / 09:52:04 CST 显式启动**，unit 文件由 `scripts/lb` 当场生成，最可能是 `scripts/lb start --funnel` 等价的显式公网窗口命令（journal 只记录 `systemd[1502]: Starting …`，未记录请求者 PID，故具体命令为**有依据的推断**）。**不是本仓 AI 批次操作**：历批边界均明确未运行 `scripts/lb start\|stop\|restart\|panic`。 |
| 运行目的 | `ExecStart=node src/bridge.cjs --funnel`，`LOCALBRIDGE_TUNNEL_MODE=funnel`、`LOCALBRIDGE_PUBLIC_ACK` 已设置、`LOCALBRIDGE_PUBLIC_HOURS=12`、`LOCALBRIDGE_PUBLIC_UNTIL=2026-11-11T13:52:04.315Z`（21:52:04 CST）；`bridge-status.json`：`state=running`、`public=true`、`publicPolicy=deadline`、`port=6793`、`tunnel.mode=funnel / state=running / health=healthy / cleanup.state=pending`；`localbridge-funnel.lock` 绑定 `owner.pid=42765` / `child.pid=42877`；PID 42877 命令行为 `tailscale … funnel --https=443 http://127.0.0.1:6793`。 | 一次 **12 小时 Tailscale Funnel 公网 MCP 窗口**，把 `https://localbridge-rk3588-lab.<ts.net 域名>:443` 转发到本机 `127.0.0.1:6793`，到点自动失效。 |
| 当前状态 | 两 unit 均 `active/running`；`ss -lntp`：`127.0.0.1:6793`（PID 42765）、`0.0.0.0:53500` tailscaled peerapi（PID 42440）；`loginctl show-user` `Linger=no`；`systemctl --user is-enabled` 两者均 `static`；unit 文件无 `[Install]`，`WantedBy=` / `RequiredBy=` / `TriggeredBy=` 均为空；`~/.local/share/systemd/user/` 不存在。`tailscale status` 显示设备 `localbridge-rk3588-lab` 在线（`100.108.173.120`）。`audit.jsonl` 持续写入到 11:11（`tool.requested` / `tool.ok`），`jobs/` 有 11:03 的任务记录。核查前后两次读取的 `MainPID` / `InvocationID` 完全一致。 | **非开机自启、非 socket/timer 触发、未启用 linger**；窗口仍健康且**正在被实际使用**；本批未改变其任何状态。 |
| 口径差异（如实记录） | `tailscale … funnel status` 与 `serve status` 均显示 `# Funnel on: No serve config`，而 `bridge-status.json` 的 `tunnel.state=running / health=healthy`。 | 规则由前台 `tailscale funnel` 进程（PID 42877，09:52:06 启动）持有，不是持久 serve config，故 `serve status` 看不到持久配置。本批**不据此推断公网实际可达性**，也不对规则做任何变更，仅记录两个观察口径。 |
| 运行期波动（如实记录） | 同一次核查中先后两次读取 `bridge-status.json`：隧道曾瞬时显示 `state=degraded / health.state=unreachable`，紧接着再次读取恢复 `state=running / health.state=healthy`；两次 `MainPID=42765`、`InvocationID=f4fbc9c6…`、`ActiveState=active` 与 `publicUntil` 均未变，`journalctl --user -u localbridge.service` 无对应错误。 | 属运行期健康探测的**瞬时波动**，本批未做任何干预，不据此判定窗口失效或公网不可达；窗口仍在到期时间之前。 |

**只读命令清单**：`systemctl --user show / cat / list-units / is-enabled`、`journalctl --user`、`loginctl show-user`、`ps -o pid,ppid,lstart,etime,comm`、`/proc/<pid>/cgroup`、`/proc/<pid>/cmdline`（凭据值脱敏）、`ss -lntp`、`stat`、`ls`、项目状态目录与 `audit.jsonl` / `bridge-status.json` 解析、独立 lab socket 的 `tailscale status` / `funnel status` / `serve status`。**全部为只读；未执行 stop/restart/daemon-reload/enable/disable、未写任何配置文件、未调用任何 `scripts/lb` 变更子命令。**

**边界与待决**：未改任何生产 `src`、`scripts/`、`test/` 或配置；未启停/重启 unit、未开启或关闭公网、未改 tailscale 规则或租约、未启用 linger、未提交或推送 Git（远端仍 `14aa05e`）。`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、ROLLOUT 实施未授权、P3 仍排在 P2 之后、普通 Jobs 仍是默认。**当前运行环境存在外部既有的公网窗口且正在被使用**；任何停止、重启、规则撤销、到期处置或依赖该窗口的后续验收，都必须由用户单独授权并点名命令与回退，本批及此前批次均不擅自处置。

> **当前口径（2026-11-11，`M-P2-WORKER-DECISION-01` W9/W12）**：下一段「下一整批」是第十四批当时的计划快照，其中「跨 MCP 重启保活」属**已停用为产品目标的历史表述**。当前下一步为 `M-P2-WORKER-CONTRACT-01`（生命周期契约，纯架构/文档交付），随后才按新契约重新评估 `M-P2-NATIVE-01` 的验收范围；真实 unit、公网窗口处置与 ROLLOUT 实施仍须各自单独授权。原文保留。

**下一整批（不自动推进）**：`M-P2-NATIVE-01` 的剩余阻塞与登记策略无关，仍是完整 `createNativeProduct` 三角色真实窗口（51 秒绝对上限 vs 内部 60/70 秒预算、固定名 unit、无 `--collect`、`allowStop=true`、O_EXCL 一次性状态、私有 loopback MCP 子进程）、真实 ChatGPT/Arena 联调与外网关闭核对、跨 MCP 重启保活、E2 执行/READY。可选方向需用户明确：① 维持只读复核；② 就完整 C3-B 或 NATIVE-01 提交新的单独授权方案；③ 待当前公网窗口到期并确认清理后，再规划依赖运行环境的批次。


### C3-A44：短窗口对照与拒绝日志稳定性修复（2026-10-30，仅本机）

**范围：** 按A43下一项，使用现有安全诊断和少量nice=10串行真实子进程/私有RPC对照核查三策略，保留管理器替身。未启动真实unit/公网、未改业务/QA/外部工程/网络/账号/linger，未安装依赖。这里的500ms是本机worker原型的共同登记暂停窗口，不是普通MCP公网连接期限或用户命令超时。普通MCP/Jobs仍未接此原型。

| 核查项 | 结论及实际处理 |
|---|---|
| 默认拒绝日志输出错误 | **已确认并修复。** 原默认writer使用`process.stderr.write`，外围try/catch只接同步错误，stderr流的异步error仍可能成为未处理异常。独立子进程在已初始化stderr后关闭fd2再报告拒绝，exit1、未输出后续清理标记。当前改用`fs.write(2, line, callback)`消费异步fd失败，沿用已有timing writer写法；不在stdout回退输出、不重试、不改变一次性报告/格式/分类及原stop调用。 |
| 原500ms两个严格用例 | **仍未解决。** 两轮分别7/8、6/8；第一轮DIAG1 timeout在pause前置ECONNRESET，第二轮short absolute pause与DIAG1 timeout都在该前置失败。旧测试及断言原样保留，未延长期限、删除或跳过。 |
| 本机核验耗时与共同预算 | **已取得新样本。** 第二角色没有新的500ms：第一轮v4 controller约295ms、guard起始仅余194ms，约199ms后到期；guard server timing停在paused，未到ack，双方CLOCK_BUDGET。此样本发生于本机私有socket，无外网参与，定位到原截止内核验成本/波动，不能笼统归因公网不稳。 |
| 正常登记 | 两轮三策略正常15秒上限登记**6/6**成功，两角色报告完整response-finished时序；READY/admission/deployment仍false。这是小样本，不能据此保证长期稳定。 |
| 两类故障的因果 | fd错误缺陷有独立确定性复现；**没有证据证明它造成历史500ms失败**。短窗口样本失败前未见拒绝日志，不能用日志修复宣称性能问题解决，也不能用两次样本给模式排名。 |

**实际修改文件：**

- `src/worker-control-diagnostics.cjs`：仅替换默认拒绝日志writer；保持已有注入writer、固定字段、隐私过滤与控制流程，不修改gate、scope、许可、证明、恢复额度或期限。
- `test/worker-control-diagnostics.test.cjs`：新增4项，覆盖未初始化/已初始化stderr关闭、真实stderr pipe断开后的子进程继续清理、正常输出只一次且可由旧parser验证。前后对照为原exit1/未到标记→修复后exit0/cleanup-reached；不是实机systemd清理验收。
- `test/worker-control-registration.test.cjs`：新增6项，三策略各一项短窗口**观测**和一项正常登记**验收**。短窗口只验证请求过的角色在原期限后关闭、保留CLOCK_BUDGET或到期前置拒绝证据、无bootstrap/commit/lease且worker仍在线；单独输出bothAcknowledged/acks，不能把关闭检查通过计为握手成功。非到期/未知故障仍使观测测试失败。原两个严格500ms用例未改，失败照实计入。

**两轮短窗口观测（均原500ms，不续期）：**

| 策略 | 第一轮ACK数 | 第二轮ACK数 | 解释 |
|---|---|---|---|
| v3默认 | 2 | 2 | 第一轮最终ACK仅剩约4ms，第二轮约18ms；没有充分余量。 |
| v4/IR1 | 1 | 1 | guard均在paused核验期间被原截止关闭；失败时剩余约-5/-6ms。 |
| v5/LIR1 | 2 | 1 | 第二轮controller约254ms，guard起始余191ms，约197ms后到期；不能将新恢复策略等同于保证短窗口性能。 |

上述6次短窗口观测都完成截止/不放行检查，但**仅3次取得两份ACK，登记完成均为false**。正常登记6次另行验证，不能和截止观测混成“12次登记通过”。时间是客户端及serverTiming的不同采样边界，不能精确相减推算每个系统调用成本。serverTiming的paused区间包含多次作用域/状态/账本核查；具体I/O子阶段瓶颈尚未采到，下一步才做细分。

**执行与结果：**

| 检查 | 结果 |
|---|---|
| 修改后初始诊断/时序两文件 | 26/26，exit0，1.144秒；随后追加pipe测试，已被最终八文件覆盖，不能当作最终完整测试量。 |
| 窗口对照第一轮 | **7/8，exit1，38.560秒**；1项旧DIAG1 timeout前置失败。 |
| 窗口对照第二轮 | **6/8，exit1，36.852秒**；2项旧short/DIAG1 timeout前置失败。未继续重跑到绿。 |
| 最终相关八文件 | **302/302，exit0，51.896秒**；诊断/时序/策略/state/ledger/boundary/native-control/control-observation，fail/cancelled/skipped均0；不包含两个严格500ms用例，不能覆盖上两行的失败。 |
| 静态 | npm run check exit0（7.674秒）；修改文件node --check、文档bash块bash -n、权限/diff与最终快照核对通过。 |

各组有重叠，不相加为全量；未运行全仓全量、真实systemd或公网MCP测试。两组窗口及最终八文件测试期间各自src/test内容与权限摘要保持一致。日志与summary保存在`~/.local/state/localbridge-linux/development-checks/registration-window-ec7f225c-fd87-40e4-812c-f60e099b4b78/`，目录700、文件600，保留before-fix复现、两个失败轮次原始日志/ACK时序、全部命令/退出码/耗时及快照，不保存业务凭据。

```bash
LB_NODE=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node
nice -n 10 "$LB_NODE" --test --test-concurrency=1 \
  --test-name-pattern='A44 window observation|A44 normal registration|short absolute pause|DIAG1: original control reports timeout' \
  test/worker-control-registration.test.cjs
nice -n 10 "$LB_NODE" --test --test-concurrency=1 \
  test/worker-control-diagnostics.test.cjs test/worker-registration-timing.test.cjs \
  test/worker-registration-policy.test.cjs test/worker-registration-state.test.cjs \
  test/worker-registration-ledger.test.cjs test/worker-registration-boundary.test.cjs \
  test/worker-native-control.test.cjs test/worker-control-observation.test.cjs
PATH=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin:$PATH npm run check
```

开始load约0.25、available约6.7GiB；所有功能测试串行，无硬件/摄像头/NPU、工程复制或生产负载。普通MCP/私有daemon开始及结束只读核验均inactive/MainPID0，Linger=no；6793/18793/18794无监听，未恢复服务或公开入口。已有功能不等于当前在线。

**历史下一C3-A45（已合并至M-PERF-01完成）：** 仅本机测试进程/fixture内，为paused作用域、state reader、ledger reader增加固定分类的耗时与调用计数，对原v3/v4/v5少量串行采样；不输出路径、身份或令牌，不接远程接口。先定位原授权检查、重复I/O与文件发布的具体成本，再判断哪些独立读取可在不缓存授权/身份、不减少前后核验、不扩大16次/重开额度和原期限的条件下优化。现有500ms仍可能失败，保持严格用例。涉及门禁/并发生命周期、许可或恢复边界变化的方案先具体讨论；本任务不自动实施，owner/guard事件、READY、真实manager与正式保活接入仍后置。

### C3-A43 / PR2：显式v5/LIR1实际角色接入（2026-10-30，已授权，仅本机）

**授权与交付：** owner已明确同意A42/PR2方案：实际子角色新增主动选择的控制request5、登记/issued/complete/commit3与reader策略/共享预算匹配。只用真实本机Node/私有RPC、私有临时registry和注入的systemd/proc/cgroup替身；不执行真实unit启动/停止，不注册公网选择工具，不修改普通MCP/Jobs、业务/QA、账号、网络或linger。此处“实际角色”指真实子进程，不代表实机systemd验收。

**解决的具体问题：** A41低层reader能处理合法原子发布造成的账本身份错位，但旧v3/v4没有授权选择它；仅增加一个布尔开关会让旧请求与证明不能准确表达本次能力。现在用独立封闭策略绑定能力：两角色都须选择`registration-readonly-lir1-v1`，request必须为5，record和证明必须为3；旧v3/v4不能借额外字段、重算摘要或混用请求取得账本复核。

| 模块 | 实际修改 |
|---|---|
| `src/worker-registration-policy.cjs` | 新增冻结LIR1模式和常量，request5/record3；旧模式明确ledgerIdentityRecheck=false。复用严格record/request/issued/commit helper，保持精确字段与完整record摘要绑定。 |
| `src/worker-native-control.cjs` | 同步扩展request字段集合、版本白名单及registrationMode三处校验；未知/错配策略不降级为binding-only。 |
| `src/worker-registration-gate.cjs` | 仅固定新模式给ledger reader传true；state与ledger仍由同一操作原budget创建，操作结束即丢弃reader引用。 |
| `src/worker-registration-state.cjs`、`src/worker-registration-ledger.cjs` | WeakMap保存冻结registry/budget/选项元数据，增加纯内存能力匹配/共享预算核验；保持原isPausedReader接口，不暴露budget，不改变恢复算法。 |
| `src/worker-submission.cjs` | 原request策略与真实reader选项匹配，在调用reader前拒绝错配。v5任一reader存在须完整配对且共享真实budget；皆空保留严格读取，正常finish/registered观察可继续。保留正常gate原请求读次数及既有观察顺序，不缓存scope。 |
| 既有startup/coordinator/bootstrap/event-review | 固定helper已传播新模式及证明，无需复制算法或修改这些模块；新回归验证完整闭环与后置篡改拒绝。 |

**不变的限制：** state/ledger每操作各一次重开；state读取总计最多16；账本补查一次、领取失败不退还；原owner/PID/boot/start、workspace/root、权限与wall/mono截止继续复核。未知lease/丢失ACK不接管、重发或清理；摘要不是签名，opaque permit仍不可由JSON复制替代。默认owner仍v3、v4仍只选state复核；正常`lb start`、Quick/Named/Funnel与Jobs后端未变化。

**新测试与复现证据：**

- 格式正向与三模式互斥、错版本/未知字段、旧boolean注入、证明降级及旧证明重放拒绝；现有旧格式负例继续保留。
- systemd-v1/unified-v2两种替身层级下，真实controller/guard及worker完成登记，双request摘要、issued/complete/commit3都匹配同一record；不能借登记申请普通lease、READY或admission。
- 真实子角色在NAMED/CURRENT观测后等待owner实际原子发布，再使用真实失链fd恢复；新模式各恰一次补查/重开，旧v3/v4账本对照仍拒绝。state的旧/新对照也保留。
- 真实owner/coordinator状态与acquire账本相继发布时，同一replica gate操作完成两次限定恢复。记录stateOpens=9、ledgerOpens=3（旧句柄、一次重开、后续owner观察），不是单次inspect三次重开；gate核验约334ms，单次测量不等于500ms启动握手已解决。
- 三策略分别验证错state/ledger能力、伪造对象/克隆、v5缺失一侧或不同真实budget在reader执行前拒绝；同budget正向、皆空严格观察及元数据匹配零I/O通过。
- 丢失prepare/finish ACK、改record/peer hash、降级issued/complete/commit、owner/root/撤权/两角色退出、错误finish nonce与原截止后关闭保留拒绝，未生成伪成功或重试。
- 新模式startup→只读event-review在两层级通过，输出仍snapshotOnly，eventExecution/READY/admission/deployment全部false；没有发送READY或消费事件。

**最终验证：**

| 检查 | 结果与范围 |
|---|---|
| 相关15文件串行回归 | **519/519，exit0，616.949秒**；fail/cancelled/skipped均0，覆盖上述新策略、默认旧策略及已有绑定/登记/启动/观察/reader/诊断/时限/沙箱RPC回归；不是全仓全量。 |
| 原500ms两项 | 既有short absolute pause、DIAG1 timeout均原样通过；没有修改期限或其断言。单次整组成功不抹去历史失败，也不足以证明短窗口长期稳定性已根治。 |
| 源码与测试快照 | 15文件回归前后全部已跟踪src/test的内容SHA-256与权限完全一致；没有运行期间修改源码或测试。 |
| 静态与文档 | `npm run check` exit0（5.215秒）；11个修改CJS的`node --check`、代码文件无组/其他写权限、两文档bash块`bash -n`及最终`git diff --check`通过。 |
| 实机只读收尾 | 普通MCP和私有daemon保持inactive/MainPID0；6793/18793/18794无监听，Linger=no，未启停服务或开放入口。 |

开发阶段定向34/34（159.134秒）通过；该轮期间调整过scope旧读取顺序并补后续测试，不作为最终快照基线。随后组合/跨v4-v5混合与event-review五项5/5（29.016秒）通过，最终15文件已全部包含它们；这些组有重叠，不能相加作为独立测试总量。本次没有失败用例；未执行全仓全量、真实systemd manager或公网MCP验收。

```bash
LB_NODE=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node
nice -n 10 "$LB_NODE" --test --test-concurrency=1 \
  test/worker-registration-policy.test.cjs test/worker-registration-ledger.test.cjs \
  test/worker-registration-state.test.cjs test/worker-registration-timing.test.cjs \
  test/worker-registration-boundary.test.cjs test/worker-control-diagnostics.test.cjs \
  test/worker-native-control.test.cjs test/worker-submission.test.cjs \
  test/worker-control-binding.test.cjs test/worker-control-binding-review.test.cjs \
  test/worker-control-observation.test.cjs test/worker-control-pair.test.cjs \
  test/worker-control-registration.test.cjs test/worker-native-startup.test.cjs \
  test/worker-event-readiness.test.cjs
PATH=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin:$PATH npm run check
```

证据保存在`~/.local/state/localbridge-linux/development-checks/pr2-integration-1e9d9311-6b48-4927-9b7b-e0f788d38e2c/`（目录700/文件600），包含原始日志、命令、退出码、耗时和最终回归前后源码/测试摘要。开始load约0.35、available约6.7GiB；采用nice=10串行，不运行硬件、不复制业务工程。开始时普通MCP与私有daemon均inactive/MainPID0，Linger=no；结束仅只读复核，不恢复服务。

**下一项C3-A44：** 本次相关回归无失败，历史短窗口失败仍保留待核查；优先核对原500ms握手与非定向登记稳定性。仅用现有诊断、少量串行本机新旧策略对照定位阶段和资源成本，区分短期限与文件发布冲突；不预先放宽窗口、重开/读取额度、lease、READY/admission或证明语义。如需安全/生命周期改变，先给具体方案再确认。owner/guard事件通道、READY、真实manager维护与正式后端接入仍独立待办，不自动开启公网或部署。

### C3-A42 / PR2：实际角色显式策略与证明绑定方案（2026-10-30，历史评审；已授权实施见C3-A43）

**本次交付边界：** 承接A41的“先设计，尚未授权接入”，完整核查owner→request→scope→coordinator→gate→bootstrap→commit→event-review链路。仅新增两项旧策略拒绝测试及本节方案，不新增runtime模式、版本、reader选择或MCP工具。候选格式如下，获具体确认后才实施C3-A43。

**为什么不直接打开开关：** 原v4/IR1只允许状态文件的限定复核。若同一策略名下启用ledger复核，旧请求与旧证明就不能清楚表达本次获准的行为。摘要只用于关联对象，不是签名或权限；即使重新计算一致的hash，也须经过固定策略、原owner/scope及opaque permit验证。需要独立新版本，并让两角色、reader选择及证明一致。

**候选固定模式表（第三行未实现）：**

| 模式 | registrationPolicy | 控制request.version | registration record.version | issued/complete/commit.version | 状态补查／账本补查 |
|---|---|---|---|---|---|
| 原v3，默认保留 | registration-readonly-v1 | 3 | 1 | 1 | false／false |
| 原v4，含义保留 | registration-readonly-ir1-v1 | 4 | 2 | 2 | true／false |
| **拟新增v5/LIR1** | **registration-readonly-lir1-v1** | **5** | **3** | **3** | **true／true** |

数字属于不同私有文件格式，不是MCP协议或整个服务版本。launch-owner/status、ledger、lease、binding、control info/entered/outcome、startup/coordinator结果等保留各自原版本；不能全局替换数字。普通start/lb/bridge/Jobs及默认startup仍为原策略，不新增远程选择开关、环境开关、任意模块或工作区权限。

**拟采用的字段与绑定规则：**

- 新request沿用v4固定键集合：version、bindingPolicy、registrationPolicy、role、launchId、generationId、unit、context、owner、dispatch、runtimeUs、startupUs；只由固定策略表生成v5/新policy。不接受identityRecheck/ledgerIdentityRecheck等自由字段，也不由布尔请求参数推导新权限。
- 新record沿用v2固定键集合，但version=3、registrationPolicy固定新值，controlRequestHashes精确含controller与guard。contextHash/entriesHash、原launchId/generations、registrationId及原wall/monotonic截止均照常复核。两request须同一新模式，role、owner、context与代号一致；任一混用须在发布record/prepare之前拒绝。
- 新issued精确为version、permitId、launchId、contextHash、generations、registrationId、registrationRequestHash；其中version=3，最后一项为完整新record的现有JSON.stringify+SHA-256摘要。complete在issued上仅增加既有registered、bindingHash、registrationHash；现有receipt固定字段不能覆盖version。commit为version、registrationRequestHash、registrationId、proofHash、finished，proofHash绑定完整complete且finished精确含两角色。
- 沿用既有序列化/摘要算法，不另造签名或规范化JSON协议。新旧hash必须由真实文件/原请求核对，不能只检查“字段是64位hex”。伪造摘要、换一份同类型record、改对端request、降级issued/complete/commit或重放旧证明都应拒绝。
- 策略/记录识别继续用封闭表与精确键集合，record版本仅1→旧、2→IR1、3→LIR1，其它均拒绝。未知版本或策略不降级到binding-only/旧registration；失败保留unknown与原证据，不自动重发、改写旧record、清未知lease或重跑命令。

**源码传播点与实施检查：**

| 模块 | 现有事实 | 拟改动／必须验证 |
|---|---|---|
| worker-registration-policy.cjs | 仅两固定模式；record只识别1/2；对象冻结 | 新增固定LIR1模式及常量；旧模式ledger能力明确false、新模式true；request5/record3及全部严格证明helper一致 |
| worker-native-control.cjs | request键集合、版本白名单、registrationMode条件三处仍显式3/4 | 三处一起识别5，不能只扩白名单造成未知策略落成binding-only；submit/entry/inspection/info继续绑定原requestHash，不改info.version |
| worker-native-startup.cjs | 本机registrationPolicy先经policyMode验证，再原样传两submitter和coordinator | 新模式只由本机owner显式选择；默认不变，非法选择在owner/单次claim/调度前拒绝；主要复用既有传播，非必然改其逻辑 |
| worker-submission.cjs | registrationView验证registrationMode；reader识别仅核实来源/registry | 使用原request的固定mode做纯内存reader匹配，拒绝能力不匹配；任一paused reader存在时，新v5还必须核实完整配对并共享同一真实budget |
| worker-control-binding/pair.cjs | 绑定通过registrationMode及原实例/代号/请求hash核验 | 复用封闭表后验证新mode；保留binding-only与v3/v4，不因未知版本略过绑定 |
| worker-control-registration.cjs | 核实owner所选policy与两spec/info；record与commit由helper生成 | 复用新模式recordVersion及双request摘要；prepare/finish与最终info一致，混用在发布前拒绝，ACK丢失仍unknown |
| worker-registration-gate.cjs | mode.identityRecheck只传state reader；ledger从不传true | 只有新固定mode才把ledgerIdentityRecheck传给ledger，仍共用operationBudget；recordMatches/issued/commit持续核验同一mode/原record |
| worker-registration-state/ledger.cjs | LIR1算法已有；reader WeakMap目前只记registry | 只扩内部不可伪造的只读元数据匹配，保留算法/额度/默认；isPausedReader原识别接口兼容，不用reader上可伪造的普通属性做判断 |
| worker-bootstrap.cjs | opaque permit/receipt；proofBinding生成版本与record摘要；issued+固定summary生成complete | 验证version3及原请求绑定贯穿consume/complete/verify；不改permit身份、执行lease或原截止，通常复用helper，无需复制算法 |
| worker-event-readiness.cjs | 复核matchesIssued/Requests/commitRecord及完整proof、原scope | 确保新记录/新证明/实际info一致且拒绝改写；仍仅只读review，不发送READY或执行event |

表中“复用/验证”不等于需要机械改写每个文件；预计核心改动为固定表、native入口、gate及reader/scope匹配，其他点以回归确认，避免无必要重构。

**reader匹配的具体安全约束：**

- `isPausedLedgerReader/isPausedStateReader`目前只检查真实对象及registry，不证明构造时的补查选项或两个reader共享预算。当前gate固定构造使旧路径未启用LIR1；这不等于发现公网可利用漏洞，也不能据低层CJS对象存在宣称已绑定正式策略。
- 拟在私有WeakMap存储registry、原budget、固定boolean选项，保留原isPausedReader接口；额外提供纯只读匹配能力，不暴露可变budget或接受JSON标签。scope在已有request读取后检查：v3为state=false/ledger=false，v4为true/false，v5为true/true；任何已提供reader能力不符即拒绝，不新增文件读取或缓存scope。
- 新v5只要提供任一paused reader，就必须提供两个真实reader且绑定同一真实budget；两个不同budget恰好来自同一registry不够。两者皆空时继续既有严格registry读取，供finished/registered等观察使用，不创建恢复reader。`registrationView`也用于完成后的观察，不能仅凭v5或磁盘registering阶段推断正在paused，否则会误拒绝正常finish。匹配器使用内部元数据/对象身份，不读取`reader.identityRecheck=true`等普通字段，也不能据它授予权限。
- 旧v3/v4的普通scope与只读registry语义保持；额外匹配防止把新true能力误接到旧策略，不把新模式强制配对要求套到旧的合法低层调用。正式gate始终按原操作创建/销毁共享budget。这个检查是接线约束，不能隔离绕过入口的同UID操作。
- 保留A41的每budget账本补查一次、state/ledger各一次重开、state16上限、前后validate/原截止、关闭失败不重试。若真实组合在原额度内失败，保留证据再讨论，不在本次批准中夹带扩大预算、期限或lease例外。

**C3-A43获准后的验收矩阵：**

| 类别 | 必须验证 |
|---|---|
| 默认兼容 | v3/旧记录1、v4/记录2原行为及reader算法保持；默认owner仍选v3，新策略不自动出现于普通MCP |
| 格式与降级 | v5必须配新policy/record3/issued3/complete3/commit3；错配版本、未知/额外字段、布尔能力注入、proof降级、摘要重算但非原record/请求拒绝 |
| 构造与reader能力 | 新mode启用paused reader时须完整配对并共享原budget；皆空保持严格读取；克隆、另一registry、不同budget或wrong state/ledger boolean拒绝；原识别接口兼容 |
| 真实子角色正向 | 两种manager层级替身下，真实Node/私有RPC完成显式新模式登记；真实NAMED/CURRENT账本发布及state/ledger交错，记录真实fd失链、恰一次补查/原重开，不伪造许可/成功响应 |
| 新旧对照 | 同一真实发布场景v3/v4账本拒绝、新模式在条件完备时恢复；旧fd仍链接或失链但坏权限仍拒绝 |
| 实例与scope | 原PID/boot/start、workspace/root/context/generation、撤权、owner/role退出、unknown lease与原wall/mono截止继续核验；结果不明不接管或自动重跑 |
| 额度与异常 | 两次发布、并发reader/背景检查、跨reader重建、16次触达、close/read错误；无第三次单次inspect打开、不额外领取预算 |
| 完整闭环 | request→record→opaque permit→issued/complete→finish→commit→只读event-review一致；后置改对端request/证明仍关闭；admission/READY/deployment均false |

**本次实际修改与结果：** 仅在`test/worker-registration-policy.test.cjs`新增两项永久保留的旧格式负例。controller/guard都加ledgerIdentityRecheck（false或true），并为IR1重新计算一致的双request hash；旧record格式本身仍可识别，但请求能力仍被拒绝。给record/issued加开关并重算hash也拒绝，原冻结mode不能被修改，未改动的旧bundle仍有效。没有写“新v5永久拒绝”的临时测试。

格式完整组8/8（0.370秒），policy/ledger/state/diagnostics/boundary/timing六文件完整264/264（20.216秒），fail/cancelled/skipped=0；两组有重叠不相加。npm run check（8.684秒）、修改测试node --check、git diff --check通过。生产src无变化，未重跑500ms或真实角色新策略，不宣称新格式已验收。

```bash
LB_NODE=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node
nice -n 10 "$LB_NODE" --test --test-concurrency=1 test/worker-registration-policy.test.cjs
nice -n 10 "$LB_NODE" --test --test-concurrency=1 \
  test/worker-registration-policy.test.cjs test/worker-registration-ledger.test.cjs \
  test/worker-registration-state.test.cjs test/worker-control-diagnostics.test.cjs \
  test/worker-registration-boundary.test.cjs test/worker-registration-timing.test.cjs
```

证据：`~/.local/state/localbridge-linux/development-checks/ledger-policy-review-f66d0cd0-a09c-472f-a2b5-fee854d9b8da/`（700/600），保存命令、原始日志、退出码/耗时与状态记录。开始load约0.01、可用内存约6.7GiB；nice=10串行本机验证，不运行硬件、不复制业务工程、不改工作区/权限/账号/linger，不启动服务或公开入口。未运行全仓全量或公网验收，已有功能不等于当前在线。

**下一步与授权：** C3-A43拟按本节PR2方案，仅本机实现显式新模式、私有reader匹配、真实Node/私有RPC与替身manager回归。当前reader授权不包含真实角色策略和证明格式变化，须具体确认后实施；确认不等于允许真实unit/普通Jobs/公网部署。若owner暂不接受格式升级，保留A41默认关闭的reader与现有拒绝行为，不降级绕开；原500ms、owner/guard事件、READY/admission和正式跨重启保活仍是后续独立任务。

### C3-A41 / LIR1：默认关闭的账本有界复核本机原型（2026-10-30，已具体授权并完成）

**授权与范围：** owner明确回复“同意，仅本机原型与回归”，覆盖C3-A40/LIR1方案。本次实现独立reader算法、共享额度与固定诊断，不接真实角色的新策略，不改普通MCP/Jobs、request/record/proof、真实unit、业务/QA、网络、账号或linger。

**实现与安全边界：**

- `src/worker-registration-ledger.cjs`新增`identityRecheck=false`，必须是boolean；显式true还要求绑定同一registry的真实进程内budget，null/JSON伪造/其他registry均拒绝。默认false维持原拒绝；没有把源文件存在或传入普通JSON当成授权。
- 只在NAMED/CURRENT属性全部合法而路径身份不同的情况下考虑一次原fd补查；先领取共享额度，再完整validate/registry检查。原fd追加stat必须核实原dev/ino、当前UID/600/普通文件、大小合法且nlink=0；之后再次完整validate/registry检查。仍链接、坏属性、scope撤销/到期、异常I/O均拒绝。
- 补查成功只丢弃/关闭旧句柄，随后走原claimPausedReopen和完整读取新ledger；不返回旧buffer或旧parsed ledger。新文件仍执行路径/属性/JSON/context/entries及原scope验证；新数据错误不能被旧快照成功覆盖。read/stat/close失败均不自动重试。
- `src/worker-registration-state.cjs`为原budget增加独立ledgerIdentityRechecked标记及固定领取helper，首次await前领取，已补查或已ledger重开就拒绝。失败不退还，跨reader重建和并发都不能重置；state的identityRechecked保持独立。原state/ledger各一次重开、合计两次恢复及state读取上限16不变，不刷新期限或缓存授权。
- 额度限制的是额外补查与恢复，不是所有正常读取的总次数：每次inspect最多初始打开加一次恢复；同budget多次正常观察可以有多次初始open，但合计不能多领取一次ledger恢复。并发测试中两次初始读取加一次恢复共3次open，只有一个reader获准追加stat/重开，不将其误称为单次inspect第三次打开。
- `src/worker-control-diagnostics.cjs`只扩展固定NAMED_RECHECK/CURRENT_RECHECK及原check枚举；冻结详情、原reason/旧记录、一次性输出、512字节、无原始异常/路径/令牌约束保持。
- scope授权仍来自现有validate契约。原型测试可注入暂停/撤权/截止/拒绝回调，不能据reader成功宣称已自行核实正式gate或真实lease；正式角色的原操作、策略与证明绑定仍未设计/接入。当前`worker-registration-gate.cjs`构造ledger reader不传新选项，v4仍仅为状态文件选择IR1。

**验证与证据：** 新增60项ledger用例及1项诊断用例。真实rename覆盖NAMED/CURRENT，旧fd真实失链后才恢复；真实“旧fd仍链接/失链但644”、新路径symlink/hardlink/mode/size异常拒绝。UID/类型/身份等不可便捷制造的属性负例使用测试内stat替身，不冒充真实系统权限变化。其它覆盖伪造budget/非法选项、两次发布、跨reader共享、state/ledger先后恢复、16次上限、并发领取、scope前后拒绝、坏JSON/context/entries、I/O与close错误。

| 阶段 | 实际结果 | 解释 |
|---|---|---|
| 修改前正向红测试 | 0/2，0.437秒，exit1 | 默认旧代码拒绝两种真实发布，不存在已实现的补查能力 |
| 初步三文件完整组 | 186/186，3.078秒，exit0 | 当时仅增加两项正向用例，不冒充最终覆盖 |
| 中途LIR1定向 | 46/46，2.362秒，exit0 | 尚未补完交错与并发矩阵 |
| 增加矩阵后四文件 | 247/247，24.184秒，exit0 | 后续补并发预算争用用例 |
| **最终四文件完整组** | **248/248，21.316秒，exit0** | 包含全部61项新增及原ledger/state/诊断/boundary回归；fail/cancelled/skipped=0 |
| **实际旧角色兼容组** | **17/17，80.386秒，exit0** | 原v3/v4登记、A28读取数、A38错误/UID及A39四项子角色账本拒绝；未为旧角色启用LIR1 |
| 静态与权限 | 通过 | npm run check、5个修改JS的node --check、git diff --check；实际源码/依赖只读assertPublicReady通过，自建700空根已移除 |

并发测试不是重复刷绿：第一个reader领取额度后暂停scope核验，第二个reader真实发布另一份有效账本，必须在追加stat前拒绝；释放第一个后，只完成它的一次恢复。每组测试使用同一真实budget，不凭任意operationId或JSON认领。

```bash
LB_NODE=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node
nice -n 10 "$LB_NODE" --test --test-concurrency=1 \
  test/worker-registration-ledger.test.cjs test/worker-registration-state.test.cjs \
  test/worker-control-diagnostics.test.cjs test/worker-registration-boundary.test.cjs
nice -n 10 "$LB_NODE" --test --test-concurrency=1 \
  --test-name-pattern='A28 profile|A38:|A39: actual child ledger|PR1: (systemd-v1|unified-v2)|registration: (systemd-v1|unified-v2)' \
  test/worker-control-registration.test.cjs
```

私有证据：`~/.local/state/localbridge-linux/development-checks/ledger-recheck-prototype-93bede83-6701-4182-a7c0-1536b9222bc9/`（700/600），含各阶段命令、日志、退出码/耗时、静态/运行树预检、源码权限hash和只读状态记录。没有运行全仓全量、新策略真实子角色、公网MCP或真实systemd验收；兼容组是原策略的真实Node/私有RPC与替身manager，不是部署验收。原500ms没有重跑，也没有修复或稳定性保证。

**设备与收尾：** 开始load约1.55、可用内存约6.6GiB；nice=10单并发，无真实硬件、安装依赖或外部工程操作。MCP/daemon前后均inactive/MainPID0，Linger=no、6793/18793/18794无监听，相关fixture进程清空；修改源码/测试均644。没有恢复真实服务或新增工作区/账号，指南不写入这些原型过程。

**历史下一C3-A42（设计已完成；PR2方案及C3-A43确认边界见上节）：**

1. **P0：实际角色的显式策略与证明绑定方案。** 核对owner→request→scope→coordinator→gate→bootstrap→commit→event-review传播点，设计独立的新策略/版本及固定字段矩阵；两角色必须一致，证明绑定同一原登记与请求，混用、降级与重放拒绝。v3/v4保持原含义，不仅凭一个普通布尔字段在旧协议下开启新恢复行为。
2. 列出新旧角色的真实发布、撤权/到期、state/ledger交错、unknown lease及有限额度的验收场景，先形成可审阅方案。实际子角色的新策略/登记格式接入会超出当前仅reader授权，须具体讨论后实施；不因原型通过自动修改gate或启动服务。
3. **P1：遗留短窗口与完整生命周期。** 原500ms、owner/guard事件、READY/admission、正式Jobs后端与跨MCP重启命令保活仍独立待办；先完成本机闭环，再讨论真实unit及分别的公网入口验收，不抢先部署。

### C3-A40 / LIR1：限定账本复核的评审方案与拒绝基线（2026-10-30）

**历史评审说明：** 下节保留授权前方案；owner已具体同意C3-A41本机原型，实际实现与验证见上节，普通v3/v4仍未启用。

**本次已完成：** 细化A39留下的待评审方案，并在`test/worker-registration-ledger.test.cjs`新增4项实际文件操作负例；只改测试与文档，没有实现新的reader参数、共享额度或补查行为。owner要求改变安全机制前讨论，因此恢复实现需下一次具体确认；当前功能仍按原规则拒绝。

**已验证的关键负例：** NAMED/CURRENT两个位置，各验证两种合法新路径不足以证明可恢复的情况。均真实返回发布前stat，再执行文件操作；没有伪造属性。

| 情况 | 实际操作及观察 | 当前结果／未来仍须保持 |
|---|---|---|
| 旧fd仍链接 | 旧文件rename到保留名，再发布相同有效内容；新路径600/单链接/新inode，旧fd仍nlink=1且600 | IDENTITY拒绝，一次打开/关闭、不重开；不能把路径改变当成旧文件失链 |
| 旧fd失链但权限改变 | 原文件chmod644，再原子发布相同有效内容；新路径600/单链接，旧fd实际nlink=0但644 | 当前仍IDENTITY拒绝、不重开；未来补查必须拒绝旧fd坏属性，不能仅检查nlink=0 |

两种位置×两种情况全部通过；新路径随后由普通registry正常验证，说明“新文件看起来合法”不等于允许跳过旧fd复核。原有SLR2测试已覆盖跨reader共享state/ledger各一次重开及16次state上限，本次复用，没有重复编写同类预算测试。

**LIR1具体候选接口与额度（待确认，尚未实现）：**

1. 仅给`createPausedLedgerReader`设计可选`identityRecheck=false`，必须是boolean；默认false保留全部旧行为。true仅可与绑定同一registry的真实进程内budget一起使用，budget=null、伪造JSON或另一registry对象不能选择该例外。普通v3/v4 gate不传新选项，本阶段不改request/record/proof格式、MCP工具或Jobs。
2. 在已有budget私有状态中增加独立ledger补查标记，拟由固定helper一次性领取；不复用/重置state的identityRechecked。标记必须在首次await前领取，并拒绝ledger已经重开或已经补查的budget；新建reader不能重置它。每个真实budget的ledger最多多一次fd.stat，state原补查额度不变；没有新增文件或持久配置。
3. 仅NAMED/CURRENT路径属性全部合法、dev/ino与原fd观察不同，且现有validate/registry复核成功时可进入；类型、UID、600模式、大小或链接异常仍立即拒绝，不能为了身份复核绕过先前失败。
4. 领取额度后，完整validate与registry检查；仅对原打开句柄追加一次stat。旧fd必须是原dev/ino、当前UID/600/普通文件、大小不超MAX_BYTES且nlink=0；仍链接、硬链接、坏属性、身份不符或I/O失败均拒绝。随后再完整validate/registry检查，不使用旧快照的JSON作为成功结果。
5. 只有上述步骤成功才进入既有discard/close→claimPausedReopen→重新完整读取路径。原ledger一次重开、state一次重开、合计两次和state读取总上限16全部保持；不能新开第三次、重试close/lease/命令、清未知lease、放宽原截止或缓存授权。额度领取后即使失败也不退还，close失败不继续打开新文件。
6. validate仍是现有原scope核验契约。独立reader原型并不能自行证明正式gate处于paused或某个lease已授权；本阶段只在本机注入validate与真实registry/budget验证算法，不能宣称已经获得正式运行授权。将来接真实角色时，必须另行绑定原操作、策略与证明，不能在v3/v4旧名称下静默开启。
7. 诊断只考虑增加固定NAMED_RECHECK/CURRENT_RECHECK点位及原有固定check枚举；继续保留原coarse reason、一次输出、512字节和无路径/令牌约束。不增加远程选项、READY/admission，也不授予任意路径访问、命令执行或进程管理权限。

**获准后的C3-A41验收矩阵：**

| 场景 | 所需证据与预期 |
|---|---|
| 默认false与普通registry | A39/A40所有原拒绝和旧记录保持；不产生额外stat/重开 |
| NAMED/CURRENT真实正常发布 | 显式true下，旧fd确实失链且属性合法，恰一次补查、一次重开，完整核验新ledger；不能伪造成功响应 |
| 本次两类负例／属性异常 | 仍链接、硬链接、UID/600/类型/大小/身份不符均拒绝；新路径合法不能覆盖旧fd错误 |
| 两次发布或两个reader | 同一budget不重复补查；重开后再失链拒绝，不出现第三次打开；reader重建不增加额度 |
| state与ledger交错 | 两类各一次重开仍可使用，但不共享/重置补查标记；16次上限触达仍拒绝 |
| 撤权、unpaused、原截止、异常scope/lease | 在补查前后及重开后原验证仍生效，不增加宽限或自动续期；lease验证依赖原scope契约，不另造“允许”标记 |
| read/close/I/O异常或重入 | 原错误及关闭路径保持，不重试、不泄漏句柄、不返回旧数据 |
| 正式链路边界 | 不接真实子角色新策略、不启停真实unit、不开放公网、不改业务/QA/账号/linger；独立reader通过不是上线验收 |

**本次实际验证：** 4项新基线4/4（1.476秒），ledger/state/diagnostics/boundary四文件完整187/187（17.406秒），均exit0、fail/cancelled/skipped=0；两组结果有重叠，不相加称为独立用例总数。`npm run check`（9.463秒）、修改测试`node --check`、`git diff --check`通过。生产src无差异；没有重跑500ms或公网测试，也不宣称原遗留项已经修复。

```bash
LB_NODE=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node
nice -n 10 "$LB_NODE" --test --test-concurrency=1 --test-name-pattern='A40 baseline:' test/worker-registration-ledger.test.cjs
nice -n 10 "$LB_NODE" --test --test-concurrency=1 \
  test/worker-registration-ledger.test.cjs test/worker-registration-state.test.cjs \
  test/worker-control-diagnostics.test.cjs test/worker-registration-boundary.test.cjs
```

私有证据：`~/.local/state/localbridge-linux/development-checks/ledger-recheck-review-85a91269-ecae-4a93-ae27-1c4828d53e68/`（目录700/文件600），包含原命令、日志、退出码/耗时与只读状态记录。开始load约0.19、可用内存约6.7GiB，nice=10单并发，仅小型临时文件操作与本机回归，没有硬件或其他工程操作。真实服务状态单独记录，不以本机测试通过推断在线。

**下一步与授权：** C3-A41仅拟实施上述默认关闭的本机reader原型及负例回归；确认前保持拒绝，不改src。需要确认的原因是NAMED/CURRENT的一种失败将从立即退出变为一次有界复核，属于owner此前明确要求先讨论的安全机制变化。确认只覆盖该原型，不自动扩展到真实角色、协议、生产unit或公网；原500ms、owner/guard事件、READY/admission及正式跨重启命令保活仍独立待办。

### C3-A39：账本拒绝的精确诊断与真实发布复现（2026-10-29开发/测试，2026-10-30收尾）

**交付：** 完成A38计划中的P0证据任务，并修复扩展回归发现的测试清理缺陷。没有改变账本拒绝条件、重开次数、16次state读取上限、原500/650ms、授权或租约；没有把新诊断当作恢复机制上线。

**核查结论：**

1. 正常原子发布也能触发保守拒绝：已打开旧ledger，刚完成`fd.stat()`，owner用`rename`发布新ledger；下一次按路径检查得到新inode，但此前stat结果仍是旧inode且nlink=1。现有reader仅在实际观察到旧fd失链时允许原有一次重开，因此这里仍拒绝。这与恶意权限变化、重复进入reader不同，过去却可能同为LEDGER_OBSERVATION。
2. 在父进程reader用相同输入做修改前后对照：真实发布相同有效内容，原错误码、一次打开/一次关闭、不重开、旧fd实际失链均保持；改动前只缺诊断字段，改动后精确给出NAMED/IDENTITY或CURRENT/IDENTITY。另在真实控制子进程中，新旧两策略×两个位置共4项均复现同类拒绝，使用原coordinator发布ledger，没有伪造stat结果或许可。
3. v4的IR1目前覆盖状态文件，不覆盖上述ledger身份复核，不能把状态恢复通过等同于账本也恢复。历史日志只有粗分类，无法反推每次LEDGER_OBSERVATION都发生在这两个位置；本次确认失败机制，未确认历史全部根因。
4. 扩展组的`event review: proof change`在fixture正常登记前置就被旧模式STATE_FILE/CURRENT/IDENTITY拒绝，尚未执行proof改写，不属于“错误证明被接受”。该遗留项保留，没有换默认策略或改测试预期来刷绿。

**主要修改：**

- `src/worker-registration-ledger.cjs`：保留原错误码、校验顺序与I/O，仅给自有拒绝错误附加冻结的`ledgerObservation={point,check}`。区分BEFORE/AFTER/FINAL/NAMED/CURRENT的类型、UID、600模式、大小、链接及路径身份；另标记OPTIONS/INPUT、ENTRY/BUSY、BUFFER/SIZE。原生I/O/JSON异常、数据与重开限额错误仍走原路径，不伪造更细原因。
- `src/worker-control-diagnostics.cjs`：为原LEDGER_OBSERVATION/LEDGER_FILE私有拒绝记录增加可选固定字段；旧记录与reason兼容。严格白名单、双详情/额外字段/不匹配reason拒绝，512字节上限及一次性best-effort输出保持；不输出路径、PID、inode、原始异常、令牌或stack。没有改公网MCP工具schema。
- 三个测试文件及`test/fixtures/worker-registration-child-probe.cjs`新增39项：27项文件属性/身份矩阵、两项真实rename对照、buffer增长/重入/非法选项、恶意详情/旧记录/分块收集，以及四项真实子角色发布。只有测试argv显式加载probe时，可选择固定的ledger文件；默认状态文件测试和1500ms暂停上限保持，不提供生产开关。
- `test/worker-staged.test.cjs`：原after-hook先确认guard存活再发SIGTERM，两者之间guard可能自然退出，导致kill报ESRCH并跳过ctrl/env清理。测试专用helper仅将ESRCH当作已退出；EPERM等仍抛出，原100×10ms等待保持，finally确保后续资源清理。新增确定性退出竞态/其它错误/已退出不发信号用例。未修改生产stop/panic或进程管理。

**实际验证（Node24、nice=10、单并发，原日志保留）：**

| 阶段 | 结果 | 边界/失败 |
|---|---|---|
| 修改前真实rename红测试 | 0/2，0.518秒，exit1 | 原拒绝、一次打开/关闭及真实失链断言已通过；仅新增detail断言失败 |
| 初步ledger/诊断完整文件 | 30/30，1.673秒，exit0 | 此时尚未加完全部矩阵 |
| A39诊断/真实子进程定向 | 39/39，22.761秒，exit0 | 不包含随后新增的清理用例 |
| 登记重点组 | 53/55，251.018秒，exit1 | 两项失败均为原500ms（short absolute及DIAG1 timeout）的guard握手ECONNRESET；不延时、不重跑刷绿 |
| 扩展十文件 | 254/256，148.025秒，exit1 | 上述旧模式状态文件拒绝，以及staged after-hook的kill ESRCH；不能记整组通过 |
| 修复清理后staged完整文件 | 22/22，17.527秒，exit0 | 包含新增确定性清理测试、真实owner SIGKILL及未知lease拒绝；未重跑event用例冒充已修复 |
| 静态/权限 | 通过 | npm run check、7个修改JS文件node --check、git diff --check；实际源码/依赖assertPublicReady只读预检通过，自建700空测试根已移除 |
| 次日继续核验 | 源码/模式相同 | 七个代码/夹具/测试文件与测试后SHA-256及644权限快照一致，不重复跑长测试或更新历史计数 |

复现诊断与清理测试：

```bash
LB_NODE=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node
nice -n 10 "$LB_NODE" --test --test-concurrency=1 --test-name-pattern='A39:' \
  test/worker-registration-ledger.test.cjs test/worker-control-diagnostics.test.cjs \
  test/worker-control-registration.test.cjs
nice -n 10 "$LB_NODE" --test --test-concurrency=1 test/worker-staged.test.cjs
```

完整登记/十文件命令保存在私有证据JSON，可按原命令复现，必须保留失败输出。证据目录：`~/.local/state/localbridge-linux/development-checks/ledger-observation-66be1f4e-0a1f-4065-99f2-812db11beed3/`（700/600），包含各阶段log、命令/退出码/耗时、静态/权限检查、源码hash与实机快照；没有运行全仓全量或公网MCP验收。staged包含本机loopback MCP与自己的真实子进程，systemd manager为替身，不是真实unit验收。

**设备与收尾：** 10月29日开始load约0.05、可用内存约6.7GiB；测试低优先级串行，无真实硬件操作。测试前后普通MCP均failed/MainPID0，daemon均原PID10753 active，Linger=no、6793/18793/18794无监听、相关测试进程为空。原清理异常留下一个自己的700测试目录；核实UID、isolated-worker-v1标记、固定root/counter、测试时段及无Node argv/cwd/fd引用后已移除。首次宽泛argv扫描匹配到检查命令本身，未据此删除；改用上述实际引用核验后才处理，证据保留。10月30日恢复会话只读查询MCP/daemon均inactive/MainPID0；不能把昨日报告写成当前在线，未自行恢复。未改真实unit/账号/业务/QA/公网/linger或外部视觉工程，新手指南不写入开发记录。

**历史下一C3-A40：评审准备已完成，具体LIR1方案及C3-A41授权边界见上节；恢复仍未实现。**

- 优先评审默认关闭的本机reader原型，普通v3/v4 gate不自动选择，不直接修改协议、证明或普通Jobs。只有原登记paused、NAMED/CURRENT属性完整合法但身份不符时，才考虑一次原fd补查；不得以“路径看起来变了”为由直接读新文件。
- 每个原操作ledger最多一次补查，先后完整复核原owner/root/权限/授权/截止与registry；旧fd必须仍为同一dev/ino、UID/600/普通文件、大小合法且nlink=0，才可丢弃并消耗原ledger重开额度。仍是state/ledger各一次、合计两次，state读取上限16不变；不得重置预算、重试lease/命令、刷新期限、缓存授权或返回旧快照成功。
- 再次失链、旧fd仍链接、属性/代号/授权变化、撤权/到期、未知lease或无法核实均拒绝。必须覆盖正常发布、恶意替换、两次发布、state/ledger同时竞争及原期限负例；v3/v4和普通registry读取拒绝行为保持。
- 此方案把限定位置的立即拒绝改为一次有界复核，按owner既定要求须讨论后才实现。若reader原型获准并通过，再单独设计实际角色的显式策略/证明绑定，不在旧策略名下悄悄启用；本机原型通过也不意味着真实unit或公网交付。
- 原500ms成本继续独立追踪；READY/admission、owner/guard事件、正式跨MCP重启保活与生产接入仍未交付，不在诊断任务中顺带部署。

### C3-A38：显式v4独立读取并行与短窗口复核（2026-10-29，完成限定改进，遗留问题保留）

**本次范围与结论：** 承接A37的短窗口成本排查，仅修改本机登记原型及测试。两个角色依次使用同一绝对截止；基线中第二角色在500ms耗尽前未完成ACK，主耗时在paused完整核验而非排队。不能以延长期限、少校验、缓存身份或失败后自动重跑解决。最终只对owner明确选择的v4并行独立只读检查；默认v3的原观察顺序及提前拒绝保留。没有新增用户命令或开启普通MCP的命令保活。

**代码与测试：**

- `src/worker-registration-gate.cjs`：v4的controller/guard请求读取使用原readGroup；v4的owner/角色进程核验也使用固定两项组。已有Promise.allSettled等待所有已开始操作结束，按原owner/role或controller/guard顺序抛首个错误；每个PID/boot/start/state及四个UID检查保持。没有并行state与ledger reader，也没有并行配置的严格读取与load。新旧授权、16次读取上限、重开额度、租约、截止、串行gate队列及READY/admission规则未改。
- `test/worker-control-registration.test.cjs`：fixture显式支持v4记录；默认旧500ms路径不增加spec读取，也不改变500/650ms。新增8项：新旧进程观察顺序、错误时新模式等待同组收尾/旧模式提前拒绝、两进程有效UID异常、v4请求组并行及错误收尾。既有成功路径固定断言5次state打开、2次ledger打开、73次registry检查、47次registry读取、11次owner读取，防止用少检查换时间。
- 初稿曾同时并行新旧模式；完整回归出现正常登记失败后，旧码一次对照虽通过，但不足以排除时序影响，故最终收窄为仅v4。测试同步钩子原在I/O完成后标记等待，可能漏掉已启动的同组读取；最终改在调用开始时标记，保留1500ms信号上限及所有拒绝断言，没有延长测试窗口。

**实际验证（单并发、nice=10；中途结果不冒充最终版本）：**

| 阶段 | 结果 | 说明 |
|---|---|---|
| 修改前基线 | 4/5，20.964秒，exit1 | 原DIAG1 500ms在guard ACK前ECONNRESET，原短窗口另一例通过；显示临界波动 |
| 初稿红测试 | 0/4，22.774秒，exit1 | 在旧代码验证初稿的并行/同组收尾要求；不是最终交付版失败数 |
| 初稿定向 | 13/13，58.219秒，exit0 | 不据此宣称端到端稳定 |
| 初稿三文件完整组 | 112/114，445.311秒，exit1 | A32与bound-identity用例均在正常登记前置失败：分别LEDGER_OBSERVATION及STATE_FILE/NAMED/IDENTITY；后者尚未执行身份替换，不能误报为替换拒绝失效 |
| 修改前gate一次对照 | 2/2，13.415秒，exit0 | 私有预加载仅在本机测试及其子角色加载HEAD旧gate，5条加载记录；不替换工作区/服务。一次成功不能证明初稿无回归，也不能确定两项失败同因 |
| 收窄后的中途定向 | 10/13，55.360秒，exit1 | 两项原500ms超时及上述新测试同步点误报；均保留原日志 |
| **最终登记重点组** | **50/51，179.639秒，exit1** | **8项新增全部通过；唯一失败为原short absolute 500ms的ECONNRESET。A32、bound-identity、DIAG1 timeout及新旧证明/混合拒绝等所选场景通过** |
| **最终相关九文件** | **210/210，147.219秒，exit0** | native-control、staged、policy、timing、state、ledger、event-readiness、native-startup、boundary |
| 静态与运行树 | 通过 | npm run check、修改测试node --check、git diff --check；真实源码/依赖assertPublicReady只读预检通过，使用家目录下700空根并移除，未公开入口 |

读取数样本基线和最终相同；A28单次85ms/最终65ms，中途亦出现153ms，不能据少量不同调度样本宣称稳定提速。并行性由受控交错测试验证，端到端500ms稳定性尚未达到。

复现最终重点组（其中原短窗口当前仍可能失败，不要改超时刷绿）：

```bash
LB_NODE=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node
nice -n 10 "$LB_NODE" --test --test-concurrency=1 \
  --test-name-pattern='A38:|PR1:|A30:|short absolute|DIAG1:|A28 profile|A32:|registration: .*replacement|registration: .*genuine bootstrap' \
  test/worker-control-registration.test.cjs
nice -n 10 "$LB_NODE" --test --test-concurrency=1 \
  test/worker-native-control.test.cjs test/worker-staged.test.cjs \
  test/worker-registration-policy.test.cjs test/worker-registration-timing.test.cjs \
  test/worker-registration-state.test.cjs test/worker-registration-ledger.test.cjs \
  test/worker-event-readiness.test.cjs test/worker-native-startup.test.cjs \
  test/worker-registration-boundary.test.cjs
```

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-bounded-reads-666ee459-87e9-46fe-9cf4-3b1e62f9a57c/`（目录700/文件600），保存各阶段log及command/exit/耗时JSON，旧源码及仅测试预加载脚本、最终源码权限hash、静态/实际预检和服务前后只读快照。没有运行全仓全量、真实systemd管理或公网MCP测试。

**设备与收尾：** 起始load约0.4、可用内存约6.2GiB；测试单并发低优先级，无硬件任务。普通MCP前后均failed/MainPID0，私有daemon前后均active/PID10753，Linger=no；6793/18793/18794无监听、相关原型子进程为空，源文件/测试644。未恢复失败服务、改账号/业务/QA/网络或linger，未碰外部视觉工程；新手指南不写入这些开发记录。按owner请求将本次四文件保存为独立Git提交，不改写已有历史。

**历史下一C3-A39（本次已执行；结果及C3-A40待评审方案见上节）：**

1. **P0：正常登记偶发拒绝的精确证据。** 先为ledger观测的命名/当前身份、属性与重入等拒绝点增加固定类别诊断及受控交错回归，复用无令牌输出约束；在原代码与最终策略同输入对照，区分正常原子发布、真正权限/身份异常和测试同步问题。当前LEDGER_OBSERVATION仍太粗，不能直接认定与历史STATE_FILE同因；默认v3正常发布的严格拒绝也不等于已经修好。
2. **P1：原500ms的阶段成本。** 保留原500/650ms、完整核验与失败日志，分解重复只读核验耗时；不以本次若干通过替代稳定性结论，不自动推广v4或合并恢复预算。若需改变恢复/授权/期限或默认模式，先写具体方案讨论。
3. **后续生命周期交付：** owner/guard事件、READY/admission、真实unit及普通Jobs后端接入仍未交付。须按独立边界完成，再安排明确授权的本机/公网验收；不因本次优化默认部署、启用自启或linger。

### C3-A37：PR1显式策略与本机真实子角色登记（2026-10-29，已获具体授权）

**授权及范围：** owner同意C3-A36方案，仅本机开发与回归；不操作真实unit、不接普通MCP/Jobs、不公开。本轮实现v4请求、新登记/证明绑定及实际子角色IR1，默认启动仍生成原v3。没有增加lb参数、远程MCP配置或自动模式切换，普通服务保持原后端；本机真实Node/私有RPC不等于真实systemd或公网验收。

**实际实现与安全边界：**

- 新增`src/worker-registration-policy.cjs`：冻结的两个固定模式，精确匹配v3/registration-readonly-v1与v4/registration-readonly-ir1-v1；固定键集合、角色、绑定策略、新旧登记记录结构与issued/commit绑定规则，不提供动态策略注册。未知版本、非法组合和额外字段拒绝。格式核验不是授权，原scope/进程/目录/权限/时钟核验继续执行。
- `worker-native-control.cjs`、`worker-submission.cjs`、`worker-control-binding.cjs`、`worker-control-pair.cjs`支持明确的v4格式并保留旧格式；角色info返回其实际核实的策略，不用全局常量冒充。`worker-native-startup.cjs`只增加本机API的显式策略选择，默认旧策略；提交两角色与coordinator使用同一个固定选择，非法选择在创建owner/调度前拒绝。
- `worker-control-registration.cjs`本机coordinator默认旧策略，先核查两角色spec/info/原requestHash并要求同一所选策略，再发布共享记录和prepare。新记录version2增加registrationPolicy与controlRequestHashes，绑定两份原请求；旧登记记录v1保持。混合角色或owner选择与角色不符时不发布登记记录、不发prepare。
- `worker-registration-gate.cjs`仅由已核实spec选择IR1；新模式prepare及每次scope/view继续复核同一新record和两个请求，角色自己请求须与原spec相同。原paused串行操作仍共享一个budget，只有此阶段选用IR1；每次额外stat最多一次、state/ledger各一次、16次与全部原授权/截止保持。finished/registered不使用恢复reader，仍核对请求和record，不允许commit后悄悄改同伴请求。
- `worker-bootstrap.cjs`新模式issued/complete用version2和registrationRequestHash绑定完整登记记录，原opaque permit/receipt及execution lease权限不变；每次新模式登记检查还复核当前两请求。gate对issued的严格字段、版本与hash再次核验；新commit同样version2并带同一hash，旧模式保留原version1。`worker-event-readiness.cjs`分新旧固定格式核验，只给只读review，不放行事件、READY、MCP或正常lease。
- 失败仍保留unknown/原证据，不自动重发、不降级到旧模式、不抢锁或清不明lease。无授权缓存或新期限；新增I/O不能当作500ms提速。`package.json`补新模块与测试夹具静态检查。

**关键真实场景：** 新测试夹具仅在测试argv显式`--require`时给自己的控制子进程增加私有IPC观测，生产入口没有测试hook或环境开关。它在子角色真实fd.stat返回后暂停最多1500ms，owner按原协调器真正rename发布，再释放原stat观察，未伪造文件属性、许可或成功响应。NAMED/CURRENT各做旧v3与新v4对照：旧模式无复核、拒绝且无commit；新模式原fd实际nlink从1到0，恰一次额外stat与一次重开，完整登记通过，admission/READY仍关闭。这是实际子角色证据，不再用父进程replica代替。

**负例覆盖：** 两种管理层级的实际v4完成与完整启动/只读event-review；混合模式/owner选择不符在prepare前拒绝；prepare和finish ACK丢失保留unknown且不重发；record策略/同伴hash改写、issued与complete同时降级为旧格式、proof的record hash改写、commit降级及commit后同伴请求变化拒绝。另测原owner进程SIGKILL、owner/root/授权变化、controller/guard退出、finish nonce错误；均无新增commit/放行或自动接管。新模式独立1500ms暂停负例验证原截止关闭（不替换或延长旧500ms用例），原worker保持独立；A35恢复额度/异常属性/16次等单元继续回归。

**测试记录：**

| 运行 | 真实结果与限制 |
|---|---|
| 初始PR1过滤 | runner报告14/14（54.282秒），其中13项实际集成用例，另一个无匹配的policy文件占位不计作格式单元证据；后续完整选择执行全部格式断言。 |
| 初次实际子角色交错 | 4/4，18.744秒；两位置×新旧模式真实对照，不冒充真实unit。 |
| 首次相关组 | 运行中断：续接时runner/测试进程均不存在、没有related.json或完整统计，退出码及结束原因未确认；保留related.log，不声明整组通过。已产生日志含原short pause和DIAG1 timeout两项500ms到期。 |
| 最终PR1定向 | **33/33，exit0，110.990秒，取消/跳过0**；含全部6项格式单元、真实子角色、完整启动与故障矩阵，源码/权限前后一致。 |
| 剩余九文件回归 | **210/210，exit0，127.415秒，取消/跳过0**；覆盖原生控制、bootstrap/staged、event-review、startup、边界、格式、状态/ledger和timing；源码/权限前后一致，不以该组或定向通过覆盖上述原始失败/中断。 |
| 运行树权限与门禁补验 | **格式/门禁13/13，exit0，1.924秒**，含真实loopback SDK，不是公网测试；实际src/node_modules/Node只读预检在自建私有空目录通过，目录随后删除。 |
| 静态 | npm run check、新增/修改测试及夹具语法、git diff --check通过；最终模式复核新模块和两个新测试文件均644。 |

第一次中断后没有存活的worker测试入口进程；仅一个`.lb-ready-check-*`临时目录残留，已核对本次创建时间、UID/700、源码MARKER、唯一prototype和目录内合成root、无进程精确引用后清理；没有删除未知目录或业务数据。随后只补新故障矩阵与剩余范围，不为取得绿结果重跑两个500ms失败。全部证据均独立保留。

最终定向命令：`nice -n 10 node --test --test-concurrency=1 --test-name-pattern=PR1 test/worker-registration-policy.test.cjs test/worker-control-registration.test.cjs test/worker-native-startup.test.cjs`。剩余组命令：`nice -n 10 node --test --test-concurrency=1 test/worker-native-control.test.cjs test/worker-staged.test.cjs test/worker-registration-policy.test.cjs test/worker-registration-timing.test.cjs test/worker-registration-state.test.cjs test/worker-registration-ledger.test.cjs test/worker-event-readiness.test.cjs test/worker-native-startup.test.cjs test/worker-registration-boundary.test.cjs`。实际Node路径`/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node`，nice10串行，设备开始负载约0.68、可用内存约6.66GiB。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-policy-integration-7f63b643-2317-4d84-8075-49a5d2ccbf64/`（700/600），pr1/child/pr1final原日志与命令/耗时/退出码/源码权限快照；related.log及related-interrupted.json保存中断和收尾；remaining、静态、服务只读快照、postcheck/summary另记完整结果。未运行全仓全量，不生成真实服务/公网验收结论。

**运行目录权限与服务状态异常：** 首次创建`worker-registration-policy.cjs`时继承宿主umask，文件是664（私有证据中的mode=436），未在首次写入后及时校验。真实普通服务日志于16:30:55以PUBLIC_UNTRUSTED_PATH拒绝该文件，exit78且不自动重启；这是本轮漏检，不归为网络/Tailscale故障，也不削弱门禁。最终定向及后续回归时该文件已为644（mode=420），当前确认644；两份新测试/夹具亦收紧为644。没有使用宽权限绕过，没有启动/停止真实服务。首次额外实际预检把临时空根放在state下，因该现有祖先组可写而拒绝；保留失败并核实错误位置，仅把自己新建的空测试根改放家目录下700目录，完整运行树只读预检通过并移除空根，未改变state祖先权限或共享配置。

**真实状态收尾：** 中途只读快照普通MCP为inactive/MainPID0，结束为failed/MainPID0，原因如上；不能写成服务状态完全保持。Tailscale daemon仍为原PID10753 active，Linger=no，三lab unit未安装、v2列表空、6793/18793/18794无监听。只读读取固定退出码及日志分类，不取址、不输出token、不恢复或公开服务。实际业务目录权限/新公网连接未验收，本机权限预检成功不等于已恢复服务。今后新增运行源码先核实600/644及完整运行树门禁，再安排任何已授权维护。

**Git保存：** 开发期间已出现外部提交`a9cef1a`，包含本轮代码、既有worker依赖及另行文档清理；当前源码已在该提交中。保留其历史及文件删除，不回滚/改写，也不将其全部改动归为本轮新增。最终仅追加PROJECT_PLAN与集中评审中的实际验证/状态/下一步记录。新手指南保持使用文档，不重新写入这些开发编号或测试过程。

**历史下一C3-A38（本次已执行，结果与下一C3-A39见上节）：** 首先按完整回归实际结果排查遗留短窗口成本，保留新/旧模式的同一固定阶段诊断、原500ms及所有拒绝断言；不延长期限、减少授权校验或重跑刷绿。IR1正常发布竞态已在显式本机模式得到恢复证据，但其它发布/权限异常继续严格拒绝，不宣称全部历史STATE_FILE同因。原生owner/guard事件通道、READY/admission和正式Jobs后端接入仍未交付，须按独立方案推进；不因本次登记通过就安装真实unit、开放公网或改自启/linger。

### C3-A36：IR1实际登记接入方案PR1（2026-10-29，仅设计、基线与Git文档保存）

**任务完成边界：** 按A35下一项要求，核查真实角色启动、scope、gate、coordinator、bootstrap证明与事件读取，给出以下具体接入方案及验收矩阵。未修改生产/测试代码，未将IR1传入gate，没有新命令/工具/远程参数或真实unit/公网操作。本节是待确认方案，不描述成可用功能；原A35“仅本机reader原型”授权不自动扩大为真实子角色策略变更。

**核查结论与选择：**

| 当前源码位置 | 事实与接入要求 |
|---|---|
| `worker-native-control.cjs` | submitter只接受`registration-readonly-v1`；请求version3、严格键集合；子角色只在version3创建gate，info也固定报告旧策略。不能仅给gate传true而仍宣称旧策略。 |
| `worker-submission.cjs` | 两处registrationView/paused reader检查均固定version3及旧策略；不能只修改入口校验，否则中途仍拒绝或误解释请求。 |
| `worker-registration-gate.cjs` | 每次serial操作新建共享budget，多个view共用，finally清理；是IR1额度正确归属位置。新增模式必须来自已核实的spec，不来自prepare/finish正文、环境或远程MCP参数。 |
| `worker-control-registration.cjs` | coordinator先检查两角色spec/info/requestHash，再发布共享登记记录、逐角色prepare、原子发布registering、bootstrap、finish、commit；须在任何共享登记记录或prepare前拒绝混合模式，并在后续继续复核。 |
| `worker-bootstrap.cjs` / `worker-event-readiness.cjs` | 证明链依赖原registrationId、完整record比较和proofHash，不能仅在info增加标签，就声称新模式已被证明绑定；事件检查也不能泛化接受未知版本。 |
| `worker-native-startup.cjs` | 当前直接选择旧策略，不提供外部IR1开关；候选只增加本机API显式选项，普通lb/bridge/Jobs保持原样。 |

**PR1候选具体方案（待owner确认）：**

1. **严格模式表，不改变旧常量含义。** 旧v1/v2控制请求保持原功能；旧登记请求`version=3, registrationPolicy=registration-readonly-v1`继续严格模式。新增且仅新增`version=4, registrationPolicy=registration-readonly-ir1-v1`组合，在真实controller/guard的paused登记reader选择IR1。`v3+新标识`、`v4+旧标识`、未知值、额外键一律拒绝，不用`version>=3`泛化接纳。引入小型无副作用共享格式模块供入口/scope/gate/coordinator读取同一固定表，不允许运行时注册策略或任意回调扩展。
2. **只由本机owner选择，一次运行一致。** 启动API默认仍生成v3旧模式；显式选择新固定策略才生成两份v4角色请求，不能通过CLI环境、MCP、prepare/finish正文或发现旧失败自动切换。请求保持原owner/context/launch/generation/unit/dispatch与requestHash绑定；两个角色模式不一致、info策略与已核实spec不同、请求被改写或socket/进程身份变化，都在共享登记/prepare前拒绝，后续阶段继续保留原复核。没有新账号、持久unit或自动启动。
3. **新登记记录显式绑定请求。** 旧模式保持现有登记记录v1不变；新模式采用严格v2记录，在旧字段上加`registrationPolicy`和`controlRequestHashes={controller,guard}`，值须精确匹配两个已核实v4 spec的原requestHash。gate准备时及每次paused scope复核均检查新record与本角色原spec、原上下文/代号/截止，coordinator检查两个hash和同一模式；不因新字段而减掉原检查。不能将单角色的nonce或一张info响应当作双角色模式证据。
4. **证明链须完整绑定新record。** 新模式bootstrap-issued/complete采用严格v2格式，在原字段上加入`registrationRequestHash=hash(完整新record)`，complete沿用issued并包含原真实bootstrap摘要；scope完整比较和lease关联不省略。新commit采用严格v2，除原registrationId/proofHash/finished外带同一个registrationRequestHash；info最终检查仍包含原进程/socket/requestHash和新策略。gate及只读event-review明确按新/旧固定格式分别验证；旧证明、未知版本或跨模式proof/commit不能混用。ledger格式、执行lease字段与原opaque permit不扩大权限；版本更新不是额外的manager操作许可。
5. **IR1只在原paused操作生效。** 只有通过上述新请求/记录核验的gate，才在原serial中创建`identityRecheck=true`的reader；每个原操作额外stat最多一次，state一次/ledger一次、状态16次和全部读前/读后scope检查保持。finished/registered/普通读取继续原严格路径；不复用前一次操作的budget，也不让新reader重置当前操作额度。ledger/lease不使用IR1，不扩大任何授权；新模式成功仍admissionClosed=true、READY=false、deploymentReady=false。
6. **失败保留不确定状态，不自动救活。** 未发任何请求的格式/混合模式失败，不创建登记记录或提交动作；一旦任一prepare/submission可能已接收而ACK丢失，保留unknown和原证据，不重发、不切回旧模式、不删除lease、不抢占unit。已暂停角色按原截止和原stop路径关闭；controller/guard/owner崩溃、撤权、root/身份变化及到期保持原拒绝。回退必须在确认原操作结束后，以新的独立代号由owner显式启动旧模式，不能改写旧record或沿用旧permit。
7. **成本与部署分开。** 500ms用例保留原时间和断言，新模式额外I/O可能更慢，不能用它掩盖旧guard ACK前到期。新/旧模式分别采同一固定timing和拒绝码，不缓存授权或以性能为由减检查。第一实施范围仅本机真实Node子进程/私有RPC与注入manager；不调用真实systemd-run/stop，不接普通MCP/Jobs，不开公网、不改业务/QA/账号/linger。

**实施验收矩阵（尚未执行新模式，不计作通过）：**

| 场景 | 要求 |
|---|---|
| v1/v2、默认v3、v4显式选择 | 默认提交及全部旧格式保持；只有显式v4可生成新策略记录。旧reader竞态仍拒绝，无额外stat。 |
| 非法版本/策略组合、额外字段、v3伪造IR1参数 | submitter、子角色入口、scope、gate与coordinator均拒绝；不发送prepare，不靠一处宽松枚举绕过。 |
| 两角色模式混合、info与spec不符、requestHash/进程/socket变化 | 共享记录/prepare前拒绝；后续阶段注入变化同样拒绝，无部分就绪或自动降级。 |
| 真实子角色在NAMED/CURRENT的原子发布交错 | 新模式按IR1复核后完整重读，原操作额度不增加；用有界测试夹具控制实际子角色观察顺序，不能只测父进程replica冒充子角色成功。 |
| 额外stat属性异常、旧fd仍有链接、重复发布、跨reader预算 | 沿用A35全部负例并增加gate内部多个view场景；任何一次操作无第二次额外stat、无第三次state open，原16次与busy/队列保持。 |
| 新record两个hash/策略被改写，proof/commit跨模式或跨代重放 | 每阶段验证完整record及原身份；旧v1证明不能完成v4，未知版本拒绝；不产生shared commit。 |
| prepare/finish ACK丢失、owner/角色崩溃、撤权/到期 | 原未知状态与收尾语义保持，不重发/抢锁/回退/刷新期限。 |
| 完成登记后的事件/READY/MCP权限 | 新旧模式均只读核验，不提供事件执行许可、READY或MCP admission；普通Jobs仍独立。 |
| 500ms及全部相关回归 | 保留每次失败与阶段耗时，区分模式；不延长窗口、不重跑刷绿，不把单项通过当整体稳定。 |

**本轮实际验证：** 设备负载约0.10、可用内存约6.71GiB、SoC33.307°C，`nice -n 10 /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node --test --test-concurrency=1 test/worker-registration-state.test.cjs test/worker-registration-ledger.test.cjs test/worker-control-diagnostics.test.cjs`基线 **145/145，exit0，6.534秒，取消/跳过0**；源码/权限前后一致，相关临时状态fixture清理。git diff --check通过，拟提交三文档未发现完整bearer URL或Tailscale key模式。没有执行新策略集成或全仓全量，也没有启停真实服务、公网、权限及外部工程操作；不能用本轮基线覆盖A35相关240/241或原500ms失败。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-policy-review-299e019f-c252-4748-a85a-6e60cb4b3fef/`（700/600），baseline.log/json保存实际命令/结果/耗时，source-before/after与summary记录源码权限/文档快照。

**Git保存范围：** 本次仅提交`PROJECT_PLAN.md`、本评审文档和已完成纯新手重写的`BEGINNER_GUIDE.md`，包括这些文件此前尚未保存的相关记录；先检查暂存范围和凭据模式，不使用git add全仓。既有多批worker/socket代码、测试、package和其他文档保留在工作树，未把未经整组验证的混合代码打包为可部署版本。文档描述的工作树功能不代表该文档提交已经包含对应源文件；后续需独立整理依赖完整的代码提交，不声称全部工程已保存。

**下一C3-A37：** PR1涉及真实角色策略、登记格式和证明链变化，属于此前约定需讨论的安全/生命周期修改；获得上面明确范围的确认后，先实现共享固定格式与默认兼容回归，再接两角色本机测试及完整登记，按实际失败逐项记录。不启用生产后端或公网；若评审希望先缩小方案，宁可保留IR1仅reader可选，也不在旧策略下偷偷启用它。

### C3-A35：IR1默认关闭本机reader原型（2026-10-29，已获具体授权）

**授权与交付范围：** owner确认C3-A34方案，仅本机原型与回归。本轮只改状态reader、固定诊断白名单及对应测试，未将选项传入gate或真实控制角色，未改MCP/lb/bridge/Jobs、ledger/lease或unit配置。普通入口仍使用原执行路径，本轮不是正式保活上线。

**实现：** `src/worker-registration-state.cjs`增加严格布尔的`identityRecheck=false`。仅在NAMED/CURRENT已通过原属性检查、但命名路径dev/ino与最近有效fd.stat不同时才进入候选分支。默认false按原STATE_FILE/IDENTITY拒绝，无额外文件I/O。显式true时检查原共享WeakMap预算：状态重开已用或额外复核已试过就拒绝；在首次await前标记已尝试，换reader不能刷新标记。

候选分支先validate/registry.check，再对**原句柄**最多stat一次：类型/UID/600/容量、原dev/ino必须保持，nlink必须确为0；仍有链接、属性异常或IO错误均拒绝。复核后再次validate/registry.check，成功才让原finally关闭旧句柄、丢弃buffer并经既有state重开许可进入原循环。重开后完整验证新文件和原scope/JSON/launch/代号/阶段，未确认前不更新latest/forward。关闭失败不重试/吞掉，也不继续重开。state一次、ledger一次/合计两次、状态16次与原时钟/期限保持，无新时间预算、缓存授权或命令重放。

`src/worker-control-diagnostics.cjs`仅增加NAMED_RECHECK/CURRENT_RECHECK两个固定观察点及既有固定属性/IDENTITY枚举；保留512字节/单条/旧格式解析和原错误code/message，不输出路径、实际身份或异常文本。选项仅进程内调用，无远程参数、状态路径或配置入口。

**验证设计与范围：** 修改前先新增两个真实文件rename交错用例，均按原NAMED/CURRENT的IDENTITY失败，保存0/2红测试；随后实现并补额外stat属性/EIO、旧inode仍有链接、复核前后撤权/退出paused/到期/验证失败、状态额度已用、跨reader标记共享、重开后JSON/launch/阶段回退/权限/符号或硬链接/再次发布、16次上限、ledger额度独立、busy、命名属性不进入复核及关闭错误。故障属性/验证回调由受控替身注入，文件替换用真实临时文件；不冒充真实系统撤权、真实unit或公网测试。原A33两个实际协调器/观察gate用例仍选择默认旧模式，不把它们当作IR1端到端接入证据。

**测试与收尾（Node24，nice10串行）：**

| 验证 | 实际结果 |
|---|---|
| 修改前新增两项竞态 | **0/2，exit1，0.456秒**，分别原NAMED/CURRENT的STATE_FILE/IDENTITY；预期红测试日志完整保留。 |
| 首批三文件单元 | **134/134，exit0，4.890秒**，状态/ledger/固定诊断；之后补11项入口属性及关闭失败边界。 |
| 最终八文件相关 | **240/241，exit1，336.885秒**，取消/跳过0；新增61项全部通过，旧SLR1/SLR2/真实协调器默认模式/事件/原生启动边界保留。未重跑刷绿，不是全仓全量。 |
| 唯一失败 | 原short absolute pause的500ms窗口在guard ACK前到期：controller ACK245ms后余248ms，guard请求251ms后余-7ms，ECONNRESET、两角色CLOCK_BUDGET。controller服务器240.543ms（paused200.424ms），guard关闭前230.773ms（paused已耗168.623ms，ACK0）。这一路径未启用IR1；同类历史到期仍未解决，不据此断言本轮修复或引入了其全部原因。本轮DIAG1 timeout通过，不覆盖历史失败。 |
| 静态/源码 | npm run check、两个修改测试node --check、git diff --check通过；每轮源码/权限前后一致；与A34比较仅两个生产模块、两个测试文件改变，无权限改变。 |
| 只读状态/收尾 | 普通MCP inactive/MainPID0；原Tailscale daemon active/PID10753保持；三lab unit未安装、v2列表空，6793/18793/18794无监听，Linger=no；无本轮fixture/worker入口进程残留。服务首次快照在相关回归运行期间取得，不称作测试前全部服务停用。未启动/停止真实unit、开放公网或改业务/QA/网络。 |

测试前设备负载0.17、可用内存约6.22GiB、SoC33.307°C；只运行本机小型临时文件、真实Node/私有Unix RPC，systemd/proc/cgroup由既有fixture注入，不冒充真实unit或公网验收。实际新增IR1只在本机reader测试显式选择；实际协调器/子角色仍是默认旧模式，IR1完整开发任务接入未验证。

复验单元命令：`nice -n 10 node --test --test-concurrency=1 test/worker-registration-state.test.cjs test/worker-control-diagnostics.test.cjs test/worker-registration-ledger.test.cjs`。最终相关：`nice -n 10 node --test --test-concurrency=1 test/worker-registration-timing.test.cjs test/worker-registration-state.test.cjs test/worker-registration-ledger.test.cjs test/worker-control-diagnostics.test.cjs test/worker-control-registration.test.cjs test/worker-registration-boundary.test.cjs test/worker-event-readiness.test.cjs test/worker-native-startup.test.cjs`。Node实际路径`/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node`，修改前用`--test-name-pattern='IR1:'`选择状态文件中的最初两个用例；最终新增用例更多，不把当前重新执行当作修改前红测试。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-identity-prototype-393e4252-128c-4cab-8537-0f0358d6cdac/`（700/600），red/targeted/related原始日志与实际命令/退出码/耗时/源码权限快照、static.log、服务只读快照、postcheck及最终summary。用户使用文档已说明原型默认关闭、没有新启动/登录步骤、正式保活未上线及500ms限制。

**下一P0（C3-A36）：** 先按本轮实际失败分类；IR1仍不接gate。设计如何将显式模式绑定到真实paused登记的可信原操作、如何保持原策略版本和跨进程一致性，以及实际协调器/子角色发布交错验收矩阵，说明旧默认路径/失败收尾/撤权/原截止。接入属于新的运行行为，按具体方案另行评审后实施，不能因本机reader通过就静默启用。500ms paused成本单独追踪，IR1追加I/O不能宣传成性能修复；历史lost-ACK前置失败不追认同因，真实unit/公网和正式后端切换仍后置。

### C3-A34：正常发布竞态的有界复核方案IR1（2026-10-29，仅设计与基线核验）

**本轮完成：** 按A33计划核查状态reader、共享budget、ledger和gate调用关系，完成下列实施方案与验收矩阵，未修改生产或测试源码。原A33唯一失败是DIAG1在500ms guard ACK前到期（CLOCK_BUDGET），不是已证明的STATE_FILE竞态；两项分别跟踪，不用增加恢复次数或延长期限掩盖握手成本。历史lost-finish-ACK前置原因仍待自然失败记录，不追认同因。

**IR1候选实施边界（待确认）：**

1. **先限本机、默认关闭。** 下一C3-A35只在`createPausedStateReader`增加显式进程内选项`identityRecheck=false`及原WeakMap预算中的一次性标记。只接受布尔值，不接受远程参数或新路径；调用方不传则保留全部A33行为。普通gate/真实角色不传此选项，不改MCP、lb、bridge、Jobs或原生unit策略。该原型通过后才另评审gate接入，不能把原型当作正式保活。
2. **触发须是纯IDENTITY不匹配。** 仅NAMED或CURRENT的命名文件已通过普通文件/原UID/600/容量/单链接检查，且对应旧fd的最近stat全部有效、链接数为1，但dev/ino不同，才可候选复核。属性异常、lstat/open/read错误、JSON/阶段/身份异常均不进入此分支。ledger和lease不适用。
3. **每个原操作最多一个额外fd.stat。** 次数由原registry绑定的进程内budget共享，跨reader对象共享，在首次await之前标记已尝试；新建reader不能刷新额度。若标记已用或状态文件重开额度已用，保持原STATE_FILE/IDENTITY拒绝，不追加I/O、不借用ledger额度。此额度是观察次数，不是新增重开许可。
4. **复核对象是原打开句柄。** 先执行原validate与registry.check；最多对同一个fd再stat一次，完整核查类型、UID、600、容量及与先前fd一致的dev/ino。链接数必须实际为0才有资格恢复；仍为1、异常链接数、属性/身份变化、stat抛错都拒绝。不根据命名文件自身或新buffer推测旧fd失链，不循环stat、不sleep、不把缺失路径当作成功。
5. **有资格恢复仍须重新验证。** fd复核成功后再次执行原validate与registry.check，成功才丢弃旧buffer/句柄，经既有state重开许可进入原循环；不提前更新latest/forward。保留finally关闭，关闭错误不吞掉或重试；下一次open仍用O_NOFOLLOW，重新读JSON并完整核查原scope、launch/generation、授权、目录与阶段单调。新文件内容不符、权限错误或再次替换仍拒绝。观察到nlink=0只说明旧文件失链，不能证明写入者可信。
6. **既有额度和时间不变。** 状态最多重开一次、ledger最多一次/合计两次、状态尝试最多16次；新增标记不重置上述预算。原paused/原owner单调时钟/绝对截止保持，无新时间预算、延期、授权缓存、命令重放或READY/admission。额外I/O有成本，可能降低500ms成功率；“最多一次调用”不等于内核I/O必定在固定毫秒内完成，不能宣传为实时保证。
7. **诊断有界、分支默认严格。** 若实施，补两个固定观察点NAMED_RECHECK/CURRENT_RECHECK及固定属性/IDENTITY类别，不输出路径、inode、UID值或异常文本；未启用模式的原code/message、point/check与解析兼容保持。一次复核失败结束当前操作，无自动回退、再登记或重试。该方案不解决同账号绕过管理入口的操作，也不提供跨任务硬隔离。

**实施后必须通过的矩阵（本轮为设计，不是新增测试通过声明）：**

| 场景 | 必须验证的结果 |
|---|---|
| 默认模式、选项类型错误 | 原57项状态测试语义不变；默认NAMED/CURRENT冲突仍拒绝且无额外stat，非法选项拒绝。 |
| 两个真实rename交错，显式IR1 | 各最多一次额外fd.stat；原fd确实失链才可消耗原state额度；完整重读成功；旧buffer不返回，READY/admission仍关闭。 |
| 路径指向别处但旧fd仍有链接（保留旧文件/硬链接） | 即使命名文件属性有效也拒绝；无重开、不接纳陌生inode。 |
| 原fd复核属性异常/UID/模式/容量/类型/链接数/身份变化/EIO | 立即拒绝，旧句柄关闭，无恢复重放；记录只含固定分类。 |
| 命名路径异常或原读取错误 | 不进入额外stat分支；符号链接、硬链接、删除、错误属性等保持原拒绝。 |
| 复核前后撤权、退出paused、owner/root/代号变化、过期或时钟异常 | 原验证拒绝，无新open、无授权缓存或stale latest返回。 |
| 重开后恶意JSON/新launch/阶段回退/异常权限/再次发布 | 重走完整核验并拒绝；再次发布不能取得第三次open，原forward不能回退。 |
| 跨reader及状态/ledger交错、16次耗尽、并发调用 | 新标记共享、不可复制/挪registry；每文件和总额度保持；原busy/串行规则不变，无第17次open。 |
| 新详情解析与真实协调器复现 | 白名单/512字节/单记录保持；测试区分父观察gate与真实角色、替身systemd与真实Node，不冒充公网。 |
| 原DIAG1 500ms与相关八文件 | 不改窗口/断言，保留每次真实失败与timing；不刷绿、不以单项通过宣布稳定性修复。 |

**本轮实际验证：** 设备负载约0.73、可用内存约6.75GiB、SoC33.307°C后，仅运行`nice -n 10 /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node --test --test-concurrency=1 test/worker-registration-state.test.cjs test/worker-control-diagnostics.test.cjs`，**67/67，exit0，3.592秒，取消/跳过0**。仅本机小型临时文件与单元回归，无真实unit启停或公网MCP测试；src/scripts/test内容和权限前后一致。本轮没有重复执行未改代码的全仓回归，不能用67/67覆盖A33的179/180。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-identity-review-a064b8e4-7aca-4bb3-95bd-c2390060c8eb/`（700/600），baseline.log/json保存实际命令、退出码、耗时及源码权限快照；最终summary保存文档摘要与清理核对。沿用现有开发文档，无新增重复报告。

**下一P0（C3-A35）：** 请求确认IR1的默认关闭本机原型范围，获准后先补上述reader/诊断自动化测试，再实现一次复核及共享预算，保持gate未接入；最后按实际结果更新本节后续记录。需要确认的原因是它把限定位置的立即拒绝改为一次有界复核，是安全恢复边界变化；历史SLR2授权不包含此额外stat。未确认前不实施、不扩大旧授权。500ms成本优化、gate接入、E1/真实unit/公网仍为后续独立任务。

### C3-A33：STATE_FILE固定校验点与正常发布交错复现（2026-10-29，仅本机）

**目标与实际修改：** 上轮只有STATE_FILE，不能区分权限异常、链接数异常和正常原子发布的观察冲突。本轮仅补诊断及可重复场景，不改变接受/拒绝边界。`src/worker-registration-state.cjs`保留原错误code/message、检查顺序、读前/读后身份校验和文件I/O次数，在原失败位置附加冻结的固定`stateFile={point,check}`：BEFORE/AFTER/FINAL、BUFFER、NAMED/CURRENT；检查类别仅TYPE/UID/MODE/SIZE/LINKS，以及两个命名路径位置的IDENTITY。实际路径、inode、UID值、内容和凭据不进入记录。

`src/worker-control-diagnostics.cjs`保留reason=STATE_FILE和旧五字段记录解析，新增严格白名单的可选第六字段；512字节上限、单条记录及未知字段拒绝保持。非法组合、额外字段和抛错getter不能转成任意输出。诊断只报告原拒绝，不授权重读或继续。原登记acquire前置失败测试另附现有固定diagnostic/refusal/timing上下文，不改原断言或等待规则。

**根因候选已复现：** 文件发布采用原子rename。读取端先取得旧文件的stat，若协调器恰在下一次命名路径lstat前发布新文件，旧stat仍显示单链接，而路径已经指向新inode，原规则必然拒绝。两个固定单元场景分别卡在第二次/最终stat返回后；两个集成场景由真正协调器执行原starting→registering发布，真实子进程仍走原握手，额外父进程gate按受控交错观察到NAMED/IDENTITY或CURRENT/IDENTITY，state打开仅一次、未登记，协调器自身完成verified且READY/admission仍false。该观察gate用于复现，不冒充实际子进程自然命中或公网稳定性证明。

这证明正常发布也能触发该拒绝路径，**不证明C3-A32历史STATE_FILE必为此原因**，当时缺少point/check。跨进程自然发生的拒绝仍须靠新记录核对。当前不追加stat、不把路径不匹配视为可恢复，不增加每文件一次/合计两次的恢复额度或16次状态读取上限，不延长500ms及角色截止。

**新增固定回归：** 状态读取增加28项：三个fd位置×五类属性、两个命名路径位置×五类属性、两个真实发布交错及BUFFER增长超限；属性故障使用限定stat/lstat替身，发布场景用真实文件替换，二者分开描述。故障均保持拒绝且不消耗恢复许可，原SLR1/SLR2测试保持。诊断增加2项覆盖旧记录兼容、合法可选详情、冻结/边界和恶意输入；另增加上述2项真实协调器发布复现。生产修改仅状态reader与诊断parser/reporter两个模块，不新增工具或修改普通Jobs。

**验证结果（Node24，nice10串行）：**

| 验证 | 实际结果与边界 |
|---|---|
| 定向状态/诊断/登记 | **72/72，exit0，28.405秒**；新增32项及旧恢复/恶意替换、lost-finish-ACK、错误ID前置回归通过。 |
| 八文件相关 | **179/180，exit1，365.612秒**；取消/跳过0；新增32项全部通过，原short absolute pause、lost-finish-ACK和错误登记ID本轮通过，不据此宣称历史偶发已根治。 |
| 唯一失败 | 原DIAG1 timeout在guard prepare ACK前500ms截止，ECONNRESET；guard客户端244ms后余-6ms，两角色CLOCK_BUDGET。controller服务器235.461ms（paused173.767ms），guard到关闭237.128ms（paused已耗189.262ms，ACK为0）。这是原短窗口成本问题，未出现STATE_FILE详情，不能归为本轮发布竞态；不延长原期限或重跑刷绿。 |
| 静态/源码 | npm run check、三个修改测试的node --check、git diff --check通过；两轮源码及权限前后一致；相比A32仅两个生产模块、三个测试文件改变。 |
| 只读收尾 | 与本轮预检一致：普通MCP/daemon均inactive/MainPID0，三lab unit未安装，v2列表空，6793/18793/18794无监听、无相关fixture/default lab状态，Linger=no。未恢复或停止服务，未修改业务/QA、网络或外部工程。 |

本轮未执行全仓全量，也无真实systemd启动/停止或公网MCP验收；实际Node/私有控制Unix RPC与注入管理视图的范围分开记录。定向命令：`nice -n 10 node --test --test-concurrency=1 --test-name-pattern='SLR1:|SLR2:|A33:|control diagnostics:|registration diagnostics:|lost second|wrong-registration-id' test/worker-registration-state.test.cjs test/worker-control-diagnostics.test.cjs test/worker-control-registration.test.cjs`。相关命令：`nice -n 10 node --test --test-concurrency=1 test/worker-registration-timing.test.cjs test/worker-registration-state.test.cjs test/worker-registration-ledger.test.cjs test/worker-control-diagnostics.test.cjs test/worker-control-registration.test.cjs test/worker-registration-boundary.test.cjs test/worker-event-readiness.test.cjs test/worker-native-startup.test.cjs`。实际Node为`/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node`。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-state-file-points-c85225b7-a04f-4a14-b3ba-c7cdd6d07b5b/`（700/600），targeted/related原始日志、命令/耗时/退出码/源码权限快照、预检/收尾、与A32差异及最终摘要。状态观察冲突已定位，恢复方案尚未实施；500ms成本和历史lost-ACK前置原因继续保留，不能宣称登记稳定性已通过。

**下一P0（C3-A34）：** 先按本轮相关回归中的实际失败分类。对已确定的stat→lstat正常发布窗口，形成具体的有界观察方案，明确是否仅在NAMED/CURRENT的IDENTITY不匹配后重新检查原fd、如何拒绝属性异常/未知替换、如何沿用共享恢复额度/原截止并防止重复发布无限恢复；只做设计和负例矩阵，不自动落地额外读取或放宽拒绝。它涉及安全机制，须按具体方案讨论后实施。500ms paused成本、历史lost-ACK前置失败继续独立追踪；原断言、权限/身份核验保持，E1/READY、真实unit及公网/后端切换仍后置。

### C3-A32：真实角色prepare分段采证（2026-10-29，仅本机）

**目标与范围：** 解决500ms握手只有客户端总耗时、无法区分排队与核验阶段的盲点。本轮先补只读诊断，不把采样当作性能修复，不延长原窗口、跳过poll/身份核验或增加恢复额度。普通Jobs/业务服务不切换。

**实际实现：** 新增`src/worker-registration-timing.cjs`，每个真实角色最多保留首次已鉴权prepare尝试的一条固定stderr记录（LB_REGISTRATION_TIMING）。仅含controller/guard、固定阶段body/queue/bound/record/paused/ack、单调微秒耗时、结束阶段列表、response-finished/refused/closed；单阶段及总耗时饱和60秒，解析最大768字节，没有PID、绝对时刻、路径、身份、请求内容或凭据。未知/超长/不一致记录拒绝，未知事件忽略。ended表示观察到该阶段正常返回；refused/closed时phase与phaseUs保留中止时的部分工作，不冒充已完成。

`src/worker-registration-gate.cjs`仅在原prepare串行入口、boundCheck、登记记录核验、首次paused check前后调用同步best-effort事件，不增加await、不读取外部时钟作为授权依据，不修改原tail/队列8、busy/once、状态尝试16或SLR2每文件一次额度。poll和finish不产生额外阶段。`src/worker-native-control.cjs`在首次已鉴权prepare的body、原200响应finish及原拒绝/stop路径采证；其它请求不提前完成该trace。unauth/Origin/旧策略/参数校验及HTTP返回值保持。服务端response-finished只证明本机HTTP写入完成，不证明客户端收到ACK；测试另保留客户端RPC elapsedUs，不将二者混同。诊断中途故障不提供任何就绪/命令/续期授权。

**固定测试：** 新增timing单元测试覆盖完整阶段、queue/paused中途关闭、未知输入、早期response不能冒充ACK、时钟回退/饱和/抛错、写入抛错、严格解析及4KiB collector边界。两个真实fixture回归分别对比本机客户端RPC和真实子进程记录、验证诊断回调抛错后原prepare仍核验且身份变更仍拒绝。fixture独立解析固定timing/refusal记录，均只保留一条、总输入4KiB，原解析限制不放宽。原500ms用例保持全部原断言和650ms观察，不因失败重新延长或刷绿；收尾在角色关闭后收集最终记录，缺失值保留null。

**首批证据：** 定向18/19（15.519秒），唯一失败是原short absolute pause；新单元/实际子进程/回调抛错均通过，另一个原500ms timeout通过。失败样本controller服务器205.528ms，其中paused166.487ms；guard排队0.258ms、bound45.825ms、record8.565ms，在paused又耗194.076ms时由原到期关闭（phase=paused、ended至record、ack=0），客户端guard269ms后余-6ms、ECONNRESET，两角色CLOCK_BUDGET。该partial paused耗时不是其全部完成成本。正常登记客户端controller/guard为256.517/240.911ms，服务器253.193/237.024ms，paused分别196.065/199.021ms，queue0.201/0.163ms。单轮已观察到主要等待在完整paused核验，不能笼统解释为排队，也不能推导所有设备/负载的统计占比。

首批正常测试的refusalsAfterCleanup中guard/registered/LEDGER_DATA来自收尾后采集，不能与握手时的成功响应混为一谈；任何诊断都不代替原coordinator/权限断言。

**诊断自身故障复核与修正：** 单独子进程仅关闭它自己的已初始化stderr，原默认stream.write路径退出1且未继续，证明只有同步try/catch不足以隔离异步输出错误；带stream callback仍退出1，使用一次fd异步写入并消费错误回调的候选退出0且继续。原始探针metadata已保留。首轮相关回归完成后，默认writer已改为一次fs.write(2, line, callback)，捕获同步异常并消费异步错误，不使用全局stderr错误监听、不等待drain、不重试，也不显式为日志延长原期限或等待日志收尾。新增独立子进程关闭已初始化stderr后仍继续的回归，未关闭宿主输出或在线服务。它保证这条输出故障不改变控制决策，日志仍为best-effort；若未取得完整记录则保留null，不能为等日志延期。

**验证结果与剩余（Node24，nice10串行）：**

| 运行 | 实际结果 |
|---|---|
| 初始单元 | 7/7，仅工具输出记录，不冒充独立持久日志；同一组已包含后续targeted/related日志。 |
| 首批定向 | **18/19，exit1，15.519秒**；唯一原short absolute pause握手到期。7项timing、原安全诊断、实际角色阶段采证及观察者抛错用例通过，原DIAG1 timeout本次通过。 |
| 首轮12文件相关 | **223/224，exit1，418.773秒**，取消/跳过0；旧v1/v2绑定、两种层级、原生入口与大部分登记/恢复/Jobs边界通过。唯一lost second finish-registration ACK的lost计数0而非1，说明没有达到原预期的模拟丢包分支或此前原调用已失败；当次缺少阶段上下文，不能归因网络、500ms、STATE_FILE或新诊断。 |
| 输出句柄探针 | 子进程自身已初始化stderr关闭后，默认stream writer与带callback stream writer均exit1/未继续；候选fd writer exit0/继续。仅metadata存probe JSON，未修改宿主stderr。 |
| 输出修正后四文件核心 | **82/85，exit1，262.088秒**，取消/跳过0；新增全部8项timing单元（含默认writer关闭stderr后继续）、2项真实fixture、安全诊断、旧native入口通过，正常登记及失第二个finish ACK场景本次通过。未复现旧失败不等于已修复；本轮没有重跑整组刷绿。 |
| 最终失败1 | wrong-registration-id lock用例在注入错误ID前的acquire前置失败，controller/poll/paused明确STATE_FILE，guard无拒绝；未到测试原定错误ID断言。尚无具体属性/命名路径校验点，不能认定是恢复额度不足、同一旧问题或新诊断引入。 |
| 最终失败2/3 | 原short pause与DIAG1 timeout在guard ACK前原截止到期，ECONNRESET、两角色CLOCK_BUDGET。short guard排队0.376ms、bound50.704ms、paused已耗172.297ms即关闭；DIAG1 guard排队0.179ms、bound47.796ms、paused已耗117.479ms关闭。部分阶段耗时不等于完成成本；原500ms和原断言保持。 |
| 静态/源码 | npm run check、修改测试与三个fixture语法、最终git diff --check通过。每次运行源码/权限前后一致，最终修正后源码保持；新源/测试644。 |
| 只读收尾 | 原MCP active/PID5383、daemon active/PID3796、6793原监听，与预检一致；18793/18794无监听，三lab unit未安装、v2列表空、无相关fixture或核实worker入口进程残留，Linger=no。SoC34.230°C、可用内存约6.53GiB。预检已active，不记成空闲通过。 |

为后续可重复定位，lost断言已附加固定diagnostic/prepared/finished/refusal/timing上下文，原判定与调用不改。最终正常登记样本服务器controller/guard266.140/256.896ms，其中paused192.917/185.729ms，queue0.204/0.206ms；客户端270.894/260.739ms。以上仅本轮有限样本，不推导统计性能、零采样开销或所有负载下500ms保证。采样不增加await/授权条件/新时间预算，但仍有少量计时与一次日志提交成本。

复验首轮范围：`nice -n 10 node --test --test-concurrency=1 test/worker-native-control.test.cjs test/worker-control-binding.test.cjs test/worker-registration-timing.test.cjs test/worker-prototype.test.cjs test/worker-instances.test.cjs test/worker-registration-state.test.cjs test/worker-registration-ledger.test.cjs test/worker-control-diagnostics.test.cjs test/worker-control-registration.test.cjs test/worker-registration-boundary.test.cjs test/worker-event-readiness.test.cjs test/worker-native-startup.test.cjs`。输出修正后最终核心：`nice -n 10 node --test --test-concurrency=1 test/worker-registration-timing.test.cjs test/worker-control-diagnostics.test.cjs test/worker-control-registration.test.cjs test/worker-native-control.test.cjs`。定向选择 `--test-name-pattern='registration timing:|control diagnostics:|registration diagnostics:|A32:|short absolute pause|reports timeout refusal'`，前三个相关文件。原断言全部保留，不用单项成功覆盖223/224或82/85。

**交付结论：有界分段采证和新日志输出故障隔离已实现，完整登记稳定性尚未通过。** 原500ms成本未优化；STATE_FILE与前轮lost-ACK前置分别保留待核查。没有真实unit、公网或正式后端验收，原MCP启动命令/工具Schema与普通Jobs保持。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-handshake-timing-17120941-2774-42ea-8a9e-39d0ee8b0f5b/`，700/600；targeted含18/19、related含223/224、final含82/85原始日志/命令/耗时/退出码/源码权限快照；timing-samples.json提取阶段记录，其中也包括预期超限负例，不将全部pause-failure观察当作回归失败。另有输出探针、静态检查、只读预检/收尾、进程清点、源码比较及summary。新采证为实际Node/私有控制Unix RPC，相关既有测试含本机Jobs/MCP集成；systemd/proc/cgroup管理视图为注入替身，不描述成真实unit/公网通过。预检普通MCP/PID5383和daemon/PID3796已active，6793原监听；不启停/重载或修改其配置，业务/QA/账号/linger保持。

**下一P0（C3-A33）：** 优先把已捕获的STATE_FILE区分到固定的读取/属性/链接数/容量/命名路径inode匹配校验点，用正常发布与旧句柄的受控交错复现，保留恶意替换负例；同时收取lost-finish-ACK原前置失败的新增上下文，不将两者强行合并。先只诊断/复现，不自动把路径不匹配改为恢复；若证据指向新增重读或改变拒绝边界，形成具体方案再评审。随后围绕paused核验（A28已实测5状态/2ledger、73目录检查、47私有读取）评估独立只读I/O等待的有限并行；保留所有原读前/读后、身份/权限/根目录/授权与时钟检查，不缓存授权、不减少检查或恢复限额。先证明拒绝边界和原进程/文件发布竞态不退化，再报告实际端到端变化；阶段耗时不是额外时间预算。涉及校验语义/握手顺序/跨进程生命周期调整则另行具体评审，E1/真实unit与公网切换仍后置。

### C3-A31：协调器重叠拒绝与底层错误分类（2026-10-29，仅本机）

**复核结论：** A30“并行协调器”失败只留下bootstrap-prepare/VERIFICATION_OR_OPERATION_REJECTED，无法确认具体底层原因。本轮源码确认同一原生driver的operation只允许一个操作；原协调器在全部native检查之后才发布磁盘登记声明，另一协调器仍可能处于更早的native-inspect，干扰先行方的bootstrap manager.acquire。manager原本将内部异常统一替换为ACQUIRE_UNVERIFIED，协调器又丢弃该代码，导致根因不可见。

**修复前受控证据：** 先仅补诊断，用同一scope、原coordinator与真实manager.acquire，在父进程测试的注入native查询内有界持有后来的协调器读取。先行方两个prepare ACK成功后，bootstrap-prepare明确返回`cause=ACQUIRE_UNVERIFIED / operationCause=SYSTEMD_BUSY`，耗1169ms；另一方最后在registration-claim因EXCLUSIVE_CLAIM拒绝，prepare只执行一次。磁盘活动租约保留、没有commit、READY/admission均false。该定向6/6通过，其中负例成功复现“两方都未登记”的同类症状；实际Node/Unix RPC未替换，但systemd/proc/cgroup仍为注入替身。它证明一条可发生的错误路径，**不能据此追认A30那次缺少底层分类的失败就是同一原因，也不能排除其他路径**。

**实际代码：**

- `src/worker-control-diagnostics.cjs`复用原控制拒绝白名单，并新增协调器专用固定cause分类；不复制message、stack、路径、令牌、任意error.code或嵌套异常。`diagnostic.cause`与`operationCause`是附加字段，原reason/step/role保留；未知值或抛错getter降为OTHER。只有已知acquire包装能携带固定枚举的内部分类，getter只读取一次；原stderr记录格式/枚举与parser行为不扩展。
- `src/worker-instances.cjs`保持原ACQUIRE_UNVERIFIED错误消息/代码及失败保留租约行为，只为acquire内部检查失败附加已脱敏operationCause。不重新执行、解锁或接管，不改变普通manager租约规则。
- `src/worker-control-registration.cjs`用模块私有WeakSet登记当前registry与driver对象。在第一次异步I/O前同步拒绝共享任一对象的重叠register，返回scope/coordinator-claim/COORDINATOR_BUSY；被拒绝方不检查native、不prepare、不写入结果、不排队或重试，也不能释放先行方的标记。持有方在返回或失败的finally释放自身本机标记。磁盘独占声明、原角色/双时钟/截止和不确定状态仍是原规则，本机标记不是授权、磁盘租约或跨进程锁；不同对象/进程及绕开协调器的直接driver操作不在该互斥范围，仍依靠原driver与磁盘机制拒绝不确定结果。

**相关回归追加发现与修复：** 初次八文件回归159/160（235.137秒），唯一失败是原DIAG2的controller已poll/paused拒绝，但reason=OTHER，未按预期细分为PRIVATE_CONFIG_ATTRIBUTES。两项原500ms用例、并行协调器及manager安全边界本次都通过；不能用本轮成功推导所有负载下500ms保证。源码显示严格registry.read配置与后续loadPrototype是两次独立读取，二者之间chmod可能由后者发现；后者的属性拒绝此前没有code/结构化分类。

新增固定竞态回归在父进程严格读取返回后将临时prototype.json改为644，再执行原gate核验。修复前0/1，3.012秒，明确复现PROTOTYPE_CONFIG_INVALID却被分类OTHER；保留红灯日志gap。随后仅修改`src/worker-prototype.cjs`原类型/属性/大小拒绝的错误元数据：原消息保持，附固定code及CONFIG/TYPE、ATTRIBUTES、SIZE，不更改原接受条件或重试。原控制诊断白名单识别这一代码及既有私有属性类别；JSON/业务等其他错误不猜作属性错误。新增竞态与原DIAG2的断言不放宽，修复后最终定向10/10（23.504秒）。该受控路径解释一类OTHER症状；不把未知历史OTHER全部追认为相同原因。

**固定回归：** 两项纯诊断测试检查已知/未知分类、私有文件属性分类、恶意getter及变化getter不泄密；两个集成正例分别使用“同registry不同真实driver”和“不同真实registry对象共享driver”，要求竞争请求在I/O前拒绝而先行方verified，仅prepare一次，后来新协调器也不能重放已完成登记。保留原同时register的恰有一个verified断言。另保留独立直接driver读取占用的严格负例：必须仍是ACQUIRE_UNVERIFIED/SYSTEMD_BUSY、活动租约与execution保留、无commit/READY/admission，不能用本机互斥宣称已隔离任意同账号操作。

**最终验证（Node24，nice10串行）：**

| 运行 | 实际结果 |
|---|---|
| 修复前诊断/受控症状 | **6/6，20.328秒**；定向中的负例复现双协调器互相影响，不能记成正常登记成功。targeted日志保留两方分类。 |
| 互斥修复后定向 | **8/8，17.270秒**；原竞争、共享registry/共享driver两个正例及独立driver忙负例通过。 |
| 初次八文件回归 | **159/160，exit1，235.137秒**；唯一DIAG2分类为OTHER，原500ms、两种native startup/event及manager边界通过。不能被后续通过覆盖。 |
| DIAG2受控回归修复前 | **0/1，exit1，3.012秒**；严格读取后chmod，明确复现PROTOTYPE_CONFIG_INVALID→OTHER。gap原始日志保留。 |
| 最终定向 | **10/10，exit0，23.504秒**；原DIAG2和新配置竞态、协调器互斥及失败分类均通过。 |
| 最终九文件回归 | **168/168，exit0，215.280秒**，无取消/跳过；增加原型基础测试后，实际控制器退出/同job接续、沙箱认证与撤权、原租约/截止/身份、两种native startup、event只读、SLR2/RR1及原500ms场景均通过。 |
| 静态与源码 | prototype修改后重新npm run check、两个修改测试node --check及最终git diff --check通过。各次运行源码/权限前后一致；生产相对A30仅control-diagnostics/control-registration/instances/prototype四个文件变化，最终源码保持稳定，修改源与测试均644。 |
| 只读收尾 | 原MCP仍active/PID5383，daemon仍active/PID3796，状态/PID与预检一致；6793保持原监听，18793/18794无监听；三lab unit未安装、v2列表空、无相关fixture或核实worker入口进程残留。Linger=no、SoC34.230°C、可用内存约6.47GiB。未把原服务active记成空闲通过。 |

复验命令：`nice -n 10 node --test --test-concurrency=1 test/worker-prototype.test.cjs test/worker-instances.test.cjs test/worker-registration-state.test.cjs test/worker-registration-ledger.test.cjs test/worker-control-diagnostics.test.cjs test/worker-control-registration.test.cjs test/worker-registration-boundary.test.cjs test/worker-event-readiness.test.cjs test/worker-native-startup.test.cjs`。最终定向对control-diagnostics/control-registration两文件选择 `--test-name-pattern='A31:|registration diagnostics:|competing local coordinators|private-error records|timeout records|DIAG2:'`。完整命令及各版本源码摘要存私有证据。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-coordinator-diagnostics-c89eb0d4-033f-42c1-9f21-4770fcf86f06/`（700/600），targeted保留修复前诊断/受控症状，fixed为互斥修复后定向，related为首轮159/160，gap为配置竞态修复前0/1，verified为最终定向10/10，final为最终九文件168/168；各有原始日志、命令、退出码、耗时及源码/权限前后摘要，并保留preflight/final-static/postcheck/源码比较/进程清点/summary。未修改外部工程或创建工程副本，未Git提交。

**运行边界：** 本轮预检发现普通MCP与私有daemon已经active，6793已监听，Linger=no；预检脚本的expectedIdle=false如实保留，不把它记成空闲通过。它们不是本轮启动的；不启停或重载、不更改网络/业务/QA/账号/linger，不开放新的公网窗口。仅运行nice10串行的独立本机fixture。普通Jobs未切换，也没有READY/admission或正式保活部署。

**下一P0（C3-A32）：** 本轮最终回归无失败，但500ms历史前置到期还没有完整成本分解。对真实角色prepare的排队、boundCheck、paused check与ACK分别做固定枚举/有界单调耗时采证，严格避免输出路径、token或状态内容；验证采证本身不改变截止、接受条件或排队顺序。使用原失败场景与正常登记作对照，不以单次replica提速或本轮通过代替稳定性保证，不刷绿覆盖失败。保留500ms、角色期限、poll、全部身份/权限核验和SLR2额度，不缓存授权或重跑动作。若出现其他协调器失败，先依据新增cause/operationCause独立复现；原A30失败的历史因果仍标待确认。涉及跨进程串行化或改变握手/生命周期时先评审，E1/真实unit/公网切换仍后置。

### C3-A30：登记独立读取分组并行（2026-10-28，仅本机）

**范围与根因：** A29的500ms登记握手可能在两个角色均ACK前到期。完整核验有大量相互独立的文件I/O；本轮优化等待顺序，不删检查、不缓存授权，也不调整窗口。先用原A28 profile取得改动前样本：一次gate检查213ms，stateOpens=5、ledgerOpens=2、registryChecks=73、registryReads=47、ownerReads=11。样本只覆盖父进程replica gate，不包含真实子进程排队和整轮握手，不能当作服务延迟保证。

**实际实现：** `src/worker-registration-gate.cjs`增加模块私有readGroup，以Promise.allSettled等待固定只读组全部完成，再按原参数顺序传播首个读取错误。仅在原paused作用域复核中分三类并行：owner/角色请求/登记请求三项；每个进程的identity和UID两项；根目录lstat和realpath两项。两个进程仍逐个检查，各组仍逐组执行，单组最多三个顶层读取。每个registry.read仍执行原目录核验；prototype的私有读取与loadPrototype保持先后依赖，所有身份、UID、inode、JSON、授权指纹、原双时钟及读前/读后条件均保留。不在失败后留下未收尾的组内读取；若多个读取失败，返回原参数顺序中的第一个。无新工具、配置、文件副本或持久状态。

SLR2的每文件一次/合计两次、状态尝试16、队列8、lease严格拒绝、默认Jobs及READY/admission门禁保持。正常读取的检查计数应与改动前相同；原短路失败分支现在可能完成同组其他只读核验后才拒绝，但不接受任何不满足原条件的快照，不执行写入或重试。

**针对性测试：** `test/worker-control-registration.test.cjs`增加两项真实私有fixture测试：用有界信号验证独立scope读取确实重叠；在分组中的角色请求注入错误并延迟同组登记读取，要求返回原错误前该读取已结束、未registered/commit。仅测试父进程设置钩子并finally恢复，不把钩子注入真实角色。首批33/34的唯一失败来自新测试错误注入到了分组前的原串行策略预检，未触及待测路径；修正为第二次角色请求后，最终定向34/34，原始失败日志保留，不修改生产逻辑绕过测试。

**实际验证与限制：**

| 检查 | 实际结果 |
|---|---|
| 改前基线 | 1/1，5.126秒；gate 213ms、计数5/2/73/47/11。 |
| 首批定向 | 33/34，26.313秒；失败为新增测试注入点错误，日志保留。改后gate样本160ms。 |
| 修正测试后的定向 | **34/34，exit0，26.279秒**；scope并行、组内失败收尾、原恢复/拒绝边界及正常发布相撞通过；gate样本169ms。 |
| 七文件相关回归 | **129/132，exit1，340.628秒**，无取消/跳过；两种native startup、event只读与权限/身份/根目录变更、每文件额度及原lease边界通过。gate样本142ms，检查计数仍完全相同，不是统计性能保证。 |
| 失败1：short absolute pause | controller ACK耗256ms，guard请求前余221ms、耗226ms后余-6ms，ECONNRESET；两角色timer/paused/CLOCK_BUDGET。尚未达到用例原本要求的成功暂停后观察关闭阶段。 |
| 失败2：DIAG1 timeout | guard耗259ms后余-5ms、ECONNRESET；两角色timer/paused/CLOCK_BUDGET。同属500ms握手前置到期，不削弱原断言或延长窗口。 |
| 失败3：competing coordinators | 两结果均unverified，原断言要求恰有一个verified。领先方两个prepare ACK后在bootstrap-prepare阶段拒绝（1321ms）；另一方native-inspect阶段拒绝（251ms）。没有READY/admission放行，但完整登记任务未成功；原记录不含底层拒绝分类，不能归因500ms、SLR2额度或本轮并行化，也不能排除退化。 |
| 协调器诊断复测 | 仅给原断言前增加固定的f.refusals记录，不改调用、期限或判定；单次 **1/1，7.001秒**，拒绝分类均null。未复现前次失败，保留为待定位，不能用复测覆盖129/132。 |
| 静态/收尾 | npm run check、修改测试的node --check及最终git diff --check通过。MCP与私有daemon inactive/MainPID0、三lab unit未安装、v2列表空；6793/18793/18794无监听、fixture/已核实worker进程无残留、Linger=no。SoC33.307°C，可用内存约6.72GiB。 |

完整相关回归在诊断日志增量前完成，随后只增补协调器固定分类并运行其原场景，不重跑整组或将单项成功并入整组通过数。每次测试源码/权限前后一致，生产文件相对改前仅`src/worker-registration-gate.cjs`变化。保留已有工作树，未Git提交。

复验（Node24，nice10串行）：`nice -n 10 node --test --test-concurrency=1 test/worker-registration-state.test.cjs test/worker-registration-ledger.test.cjs test/worker-control-diagnostics.test.cjs test/worker-control-registration.test.cjs test/worker-registration-boundary.test.cjs test/worker-event-readiness.test.cjs test/worker-native-startup.test.cjs`。最终定向对state/control-registration两个文件选择 `--test-name-pattern='A30:|A28 profile:|SLR1:|SLR2:|SLR2 collision:|one finish request'`；协调器诊断仅选择 `--test-name-pattern='competing local coordinators'`。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-read-parallel-f04ddbb6-53fc-47f3-b4f3-6eae04b0c0f4/`，700/600。baseline、targeted（首批失败）、corrected（最终定向）与related分别保留日志、命令、耗时、退出码、源码及权限摘要。仅本机文件系统/Node子进程/Unix RPC，systemd/proc/cgroup管理行为使用注入替身；没有真实unit、daemon或公网动作，不代表正式跨MCP重启保活后端完成，也不改变普通lb使用方式。

**下一P0（C3-A31）：** 先对并行协调器bootstrap-prepare失败补充底层固定分类和受控复现，验证单一获胜者与另一方拒绝的原不变量；证据不足时不放宽门禁。随后分解真实角色prepare的排队、boundCheck与paused check耗时，采用固定枚举/有界数值采证，不输出私有路径、凭据或状态内容。不凭replica单次提速推导握手成功率；不延长窗口、跳过poll、缓存授权或增加恢复次数。后续如需调整角色握手顺序或生命周期，先提出具体方案讨论。E1/READY、真实unit与公网切换仍后置。

### C3-A29/SLR2：状态与ledger分别限一次恢复（2026-10-28，仅本机）

**授权与实际修改：** owner明确同意C3-A28中SLR2的具体边界，仅本机实现与回归。`src/worker-registration-state.cjs`将操作预算的单一消费者改为私有Set，claim仍只接受固定state/ledger枚举；每类首次消费后记入集合，再次请求返回本类已消费标识，集合最多两个元素。仍绑定真实registry的WeakMap，不向JSON/工具参数暴露，也不新增持久化状态或配置迁移。不同reader、scope/owner/RR1内部view沿用同一个预算；整个串行操作退出时才销毁，不每次inspect重置。

其余生产代码未修改：状态总尝试16、gate队列8、原双时钟与角色grant/登记截止、所有读前/读后身份/权限/根目录/文件属性/JSON/阶段核验保持；lease、普通Registry.read、独立RR1、旧绑定、prepare前、finished/registered走原严格路径。只新增每操作另一个固定文件的首次恢复额度，不允许任一文件第二次恢复，也不把合计2当成可任意用于同一ledger的两次额度。旧SHARED_REOPEN_LIMIT解析保留历史兼容，不再把合法的另一文件首次消费当成额度冲突。

**测试改动：** 状态读取器用例将两个顺序的跨文件拒绝更新为已批准的各恢复一次，并在两个额度用完后用新reader再次尝试两类文件，均必须在旧句柄打开一次后拒绝。新增任一文件第二次失链时即使另一额度空闲也拒绝，以及第三种文件枚举/伪造种类不能消费预算；保留16次/撤权/过期/旧属性/新文件坏JSON/phase回退/跨registry/普通严格读取的原用例。原RR1单finish内部多view的再次ledger失链用例不改宽松，仍要求LEDGER_REOPEN_LIMIT、无额外打开/commit。

原A28受控相撞场景改为SLR2正向集成：使用原coordinator状态发布、真实bootstrap/acquire的ledger active发布；replica核验应成功，正常coordinator也必须verified。测试内仅让active发布后等replica完成，再继续正常finish，以隔离本次批准的“状态一次+ledger一次”场景，避免把另一次ledger complete发布混入该单个复现；该编排不进入生产或真实控制子进程。实际三角色不加暂停/替换入口，正常无编排的启动/登记仍由相关回归检查。profile仅增加固定internal-verified事件，不输出私密字段；所有hook和等待finally清理。

**首批验证：** 定向31/31，exit0，13.624秒。29项读取器用例、1项原finish多view负例、1项正常发布相撞正例通过；相撞replica与原coordinator都verified，stateOpens=7、ledgerOpens=3、状态尝试未超过16，只有每文件各一次为恢复，其余为正常验证读取。额外的状态读取包含ledger重开前后的原作用域复核，并非7次恢复。七文件相关回归完成，结果如下。

| 验证 | 实际结果与范围 |
|---|---|
| 初批定向 | **31/31，exit0，13.624秒**；29项状态读取器、1项原finish多view负例及1项正常发布相撞正例。源码/权限前后一致。 |
| 七文件相关回归 | **129/130，exit1，337.634秒**；无取消/跳过，源码/权限前后一致。跨文件两种顺序、同文件再次拒绝、16次cap、旧严格读取、原权限/身份/根目录/过期、RR1多view、两种native startup及event只读review均通过。本轮未观察到旧的SHARED_REOPEN_LIMIT自然前置失败；不据单轮推导统计成功率或所有时序均已覆盖。 |
| 唯一失败 | `DIAG1: original control reports timeout refusal once while preserving closed admission`：仍是500ms暂停前置未取得全部ACK；guard耗263ms后剩-5ms，ECONNRESET，两角色均timer/paused/CLOCK_BUDGET。没有执行到该用例原本期待的“先成功暂停再观察timeout”断言，不能算通过或称权限超时失效。保留原500ms和原断言，不单独重跑到绿覆盖此失败。 |
| 同样500ms的另一用例 | short absolute pause本轮controller207ms、guard269ms，最后余12ms成功完成握手并验证到期关闭。这只再次表明接近截止的时延波动，不能认定短窗口成本问题修复。 |
| 静态与收尾 | npm run check、三个相关测试/fixture语法及最终git diff --check通过。MCP/daemon inactive/MainPID0、三lab unit未安装、v2列表空、6793/18793/18794无监听、相关fixture/worker入口进程无残留、Linger=no。SoC34.230°C、MemAvailable约6.69GiB；全程nice10串行，无硬件/并发压测。 |

复验（Node24）：`nice -n 10 node --test --test-concurrency=1 test/worker-registration-state.test.cjs test/worker-registration-ledger.test.cjs test/worker-control-diagnostics.test.cjs test/worker-control-registration.test.cjs test/worker-registration-boundary.test.cjs test/worker-event-readiness.test.cjs test/worker-native-startup.test.cjs`。定向选择 `--test-name-pattern='SLR1:|SLR2:|SLR2 collision:|one finish request'`，对应状态读取器与登记两个文件；不能用31/31覆盖129/130的整组失败。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-per-file-budget-0772ce44-d5c4-4579-b42e-6c5ee67dfcd4/`，700/600，targeted为31/31，related为129/130，含原始命令/日志/耗时/退出码、源码/权限前后摘要、静态与只读收尾。生产代码相对C3-A28仅预算helper一处变化，保留工作树，未Git提交。主要文件：`src/worker-registration-state.cjs`、`test/worker-registration-state.test.cjs`、`test/worker-control-registration.test.cjs`、profile测试fixture及三份开发/使用文档。

**交付结论：SLR2已实现并验证本轮已复现的跨文件冲突可继续；整体回归仍有1项失败，未宣布全部验收通过或正式保活后端交付。**

**交付范围：** 本机私有文件系统/实际Node固定入口/Unix RPC，systemd/proc/cgroup是注入替身；不等于真实unit或公网验收。本轮不启停真实服务/daemon、开放公网、修改业务/QA、账号/linger或普通Jobs后端，不发送READY/admission，不延长500ms测试或任何原授权期限。已发现的短窗口成本问题保留，不用一次通过宣称所有历史失败根治。

**下一P0：C3-A30，登记核验成本与短窗口握手优化。** 以A28的5次状态/2次ledger、73次目录核验、47次私有读取和真实500ms握手记录为基线，定位队列等待与重复I/O；优先评估有限并行的独立只读I/O，并保持所有原读前/读后检查与条件。禁止授权缓存、减少身份/权限校验、跳过poll、延长窗口或新增恢复次数。先验证改动前后拒绝边界及采证完整性，再报告实际耗时变化；不预先承诺所有负载下500ms都能成功。若本轮出现其它失败，按其固定分类优先复现，不把它们笼统归入性能问题。E1和真实unit/公网切换仍后置。

### C3-A28：正常发布相撞复现与短窗口采证（2026-10-28，仅本机）

**本轮范围：** 生产代码、预算/期限/权限/lease规则全部未改。新增测试父进程专用 `test/fixtures/worker-registration-profile.cjs`，以AsyncLocalStorage区分被测gate与正常owner操作；固定state/ledger/owner等计数，计数饱和65535、事件最多12、耗时最多60000ms，不输出文件路径/JSON/令牌/PID/代号。私有读/目录检查仍调用原函数；全局fs钩子仅本测试进程安装并finally恢复，实际角色子进程不继承。信号等候每次最多1500ms，只为编排测试，不修改原登记的截止或RPC时限。

**实际修改与定位结果：**

1. 登记测试新增“未变化的一次gate检查”计数基线及“正常协调器状态发布+acquire ledger发布撞上一个gate操作”的受控复现。后者使用原createControlRegistration/publish及真实bootstrap、manager.acquire/Registry.save，**不手写或伪造ledger、不伪造permit、不跳过manager检查**。固定在测试内replica打开旧状态/ledger句柄后，让正常owner完成对应rename；状态先消费唯一额度，ledger在打开一次后返回WORKER_PAUSED_LEDGER_SHARED_REOPEN_LIMIT。原协调器和真实角色仍按原流程执行，可能自己成功或拒绝；replica的受控拒绝不是自然子进程故障。保留原身份/期限与READY/admission=false。
2. 基线计数实测：一次replica gate.check状态打开5次、ledger打开2次、registry.check 73次、registry.read 47次、owner读取11次，首批样本约174ms。owner读取包括scope的1次及10次完整作用域验证；回调自身已去除C3-A27那次冗余前置调用，仍存在由读前/读后和多次状态观测造成的检查成本。计数只针对该测试gate core，不包含原控制入口的额外角色预算回调；不是所有硬件/负载条件下的延迟保证。新profile另外单列gateElapsedMs，避免把整个coordinator完成时间当成一次gate成本。
3. 现有pause测试助手可观察每角色请求/ACK/失败的单调耗时、距原截止剩余量及安全固定拒绝记录。每次原请求仍只调用一次，无sleep/retry或窗口延长；500ms原用例保留原断言。首批失败样本：controller请求时剩484ms，ACK耗333ms，guard请求时剩149ms，153ms后ECONNRESET、剩-5ms；两角色均已报告timer/paused/CLOCK_BUDGET。**本次失败已确认是原绝对预算到期，不是证据不足时猜测公网/隧道断连**。相关回归也得到controller188ms+guard168ms完成、仍余135ms的成功样本，说明存在时延波动；不把成功重跑当成根治。
4. native startup两个正向断言增加原入口有界固定诊断。首批systemd-v1启动失败在三角色bound后的registration，controller/poll/paused明确SHARED_REOPEN_LIMIT；unified-v2本次通过。旧日志的两个无分类失败不能据此追溯为完全相同原因。历史绑定前置已有安全断言，保持它而不加等待/自动重试。

**正常写入是否可删：** owner在两个prepare-registration ACK后必须发布starting→registering，bootstrap入口需要它；manager.acquire必须记录execution active，finish必须记录complete后才能释放lease。这些是不同的有效状态，不是相同JSON重复发布。实测受控复现中，正常coordinator可verified，而replica因两类必要发布在同一检查中相撞被拒绝。仅删“冗余写入”不能消除这条已证实冲突；检查提速只能缩短相撞窗口，不能证明不会再次相撞。

**方案比较与建议（仅设计，未实施）：**

| 方案 | 可以解决什么 | 局限与决策 |
|---|---|---|
| 维持合计1次，仅提速 | 不改预算；通过减少重复工作可能改善500ms握手 | 无法从逻辑上消除必要的跨文件发布相撞。不能删除原身份/授权核验或缓存授权来提速，不能用延长测试窗口掩盖。先保留作为当前行为，不再宣称它足以稳定登记。 |
| 合计任意2次 | 可以接受某些双发布 | 会允许同一ledger两次恢复，扩大原RR1单文件边界；不推荐。 |
| **SLR2：两个固定文件各1次，合计最多2次** | 保留原ledger最多1次，并允许合法状态最多1次，覆盖本次跨文件冲突 | 建议下一最小本机改动，**待明确确认**。同一ledger再次变化仍拒绝，不能保证所有登记失败或500ms握手都解决。 |
| 新增跨进程发布屏障/拆分ledger文件 | 可进一步约束并发写入窗口 | 新协议、崩溃/超时状态及持久格式变化成本大；现阶段不采用此架构改造，也不把整个poll停掉。 |

**C3-A29/SLR2当时拟实施的具体边界（现已获明确批准，实施见上节）：**

- 只调整已有v3登记paused操作的进程内预算：两个固定枚举state/ledger分别记录是否已重开。同一串行操作内各最多1、合计最多2；跨scope/owner/RR1内部view共享，不因新建reader重置，不扩展到其他文件。普通Registry.read、独立RR1、旧绑定、prepare前、finished/registered和lease严格路径不变。
- 保留状态读取尝试总上限16、队列上限8、原双时钟/原角色grant/最多15s登记时限；每次新旧文件属性和完整原作用域读前/读后验证保持，不缓存或跳过授权，不加sleep/backoff、任务/permit/lease重放、READY或admission。
- 旧nlink=0仍必须在UID/mode/文件类型/长度合格后观察到；旧句柄关闭丢弃，新句柄完整O_NOFOLLOW/前后fstat/路径dev+ino/JSON/固定字段/合法单向phase核验。JSON克隆、跨registry关联或普通scope不能选中恢复。
- 任一固定文件第二次失链仍立即拒绝，即使另一个文件额度尚未消费；缺失、半写、坏属性、身份/授权/根目录/登记/截止变化均不恢复；仅路径不符却没观察到零链接也不恢复。旧SHARED_REOPEN_LIMIT诊断解析保留历史兼容，不把它当成自动重试建议。
- 必须补状态→ledger与ledger→状态均成功、同文件两次仍拒绝、两文件各一次后第三次拒绝、内部多view不重置、16次cap和所有撤权/过期/phase/原模式回归，再跑原入口集成。受控相撞场景应由拒绝变成内部核查可继续，仍不允许MCP/READY/admission；500ms用例不延长，不预先承诺因此通过。
- 只本机实现与隔离回归；无真实unit/daemon/公网/生产后端或业务/QA/账号/linger变更。它改变“合计一次”的已批准恢复边界，**必须得到具体确认后才开发**；“继续/下一项”只授权分析和可控测试，不能自动视为预算放宽授权。

**本轮测试记录：** 首批定向3/5，exit1，27.313秒；两个新计数/相撞测试通过、unified-v2通过，500ms原用例和systemd-v1正向登记失败，已取得上述分类。随后修正测试事件的记录时点（拒绝在promise拒绝时记，而非等coordinator结束后），增加单独gateElapsedMs。两文件相关**62/63，exit1，231.196秒**；唯一失败为另一项500ms的DIAG1 timeout用例，在暂停前置即ECONNRESET。两项新计数/相撞用例及两种native正向场景通过，原500ms short pause在此轮188ms+168ms完成；不能把成功覆盖首批失败。

为避免其它pause失败继续缺少步骤证据，测试助手新增最多一条固定失败观察，并在已有fixture收尾后打印安全诊断；原异常继续抛出，不加等待/重试、不改变成功断言。最后定向**3/6，exit1，27.435秒**：两项新A28测试及native systemd-v1通过；short pause、DIAG1 timeout两项500ms握手前置失败，native unified-v2正向登记失败。源码/权限各轮前后一致，无取消/跳过；生产源码在本轮始终未变。

最后一轮short pause在controller首个请求耗493ms后失败，剩余-13ms，原timer/paused/CLOCK_BUDGET已取得；DIAG1 timeout的guard失败时余-83ms，controller已CLOCK_BUDGET，guard记录registration-request/inactive/REGISTRATION_CHECK，返回BARRIER_REFUSED。说明第二项也没有成功获得两角色暂停ACK，不能误标为完成了“已暂停后的timeout断言”；guard具体失败if仍没有单独细分码，结合源码可推断与过期请求未进入paused相符，不能反向追溯所有旧失败。

最后native unified-v2失败明确controller/poll/paused/SHARED_REOPEN_LIMIT；首批systemd-v1同类别失败和本次相反层级成功，说明不是只影响某一种cgroup层级。旧两项没有分类的日志仍不补造。

| 本轮确认的量化证据 | 结果与限制 |
|---|---|
| 未变化的replica gate | 三轮均stateOpens=5、ledgerOpens=2、registryChecks=73、registryReads=47、ownerReads=11；初批总观察174ms，相关gateElapsedMs=109ms，最后gateElapsedMs=131ms。非专用性能基准，不计算平均/分位或宣称耗时已优化。 |
| 正常写方的受控跨文件冲突 | 两个新增测试在相关及最后各通过；最后state-open629ms、state-published631ms、ledger-open682ms、ledger-active-published683ms、shared-refusal684ms。单独gate耗63ms，coordinatorStatus=verified，replicaRefusal=SHARED_REOPEN_LIMIT；总观察1872ms不等于gate时长。正常writer通过、被编排读方失败，因果边界明确。 |
| 原控制入口自然前置失败 | 最后unified-v2 controller的SHARED_REOPEN_LIMIT，以及首批systemd-v1同分类；与受控replica证据分开，不把测试父进程的注入说成控制子进程内注入。 |
| 500ms故障 | 存在controller就到期、也存在controller先ACK而guard到期的样本，同时有两角色ACK成功样本。确定原截止可在握手完成前触发，整体成本/波动尚待优化，不再笼统归为网络不稳。 |
| 静态与收尾 | npm run check、三项测试/新fixture语法与最终git diff --check通过；原MCP/daemon inactive/MainPID0，三lab unit未安装、v2列表空、相关端口/fixture/入口进程无残留，Linger=no；SoC33.307°C，MemAvailable约6.71GiB。 |

复验（Node24）：相关两文件 `nice -n 10 node --test --test-concurrency=1 test/worker-control-registration.test.cjs test/worker-native-startup.test.cjs`。仅新固定复现使用 `--test-name-pattern='A28 '` 选择登记测试。最后六项定向命令：`nice -n 10 node --test --test-concurrency=1 --test-name-pattern='A28 |short absolute pause|empty registry reaches genuine registration|DIAG1: original control reports timeout' test/worker-control-registration.test.cjs test/worker-native-startup.test.cjs`。本轮仅测试/采证/方案修改，未重复全量，也不以新测试成功覆盖旧失败。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-publish-analysis-773e3d7b-5abb-4cb1-94c7-6710971803d8/`，700/600，targeted为首批3/5，related为62/63（最后加pause失败收尾诊断之前），final为最后3/6；均含原始日志、命令/时间/耗时/退出码、源码/权限前后摘要，另有静态、只读收尾及最终源码对账。新fixture644，既有工作树保留，未Git提交。原子发布编排和计数仅测试父进程，systemd/proc/cgroup为注入替身；真实Node/Unix RPC不等于真实unit或公网。当前没有实现SLR2或改变SLR1；普通MCP工具与Jobs保持原样。

**历史下一P0（已获明确批准并进入C3-A29实现）：C3-A29/SLR2评审后实施。** 优先处理已有明确、可重复证据的跨文件额度冲突；500ms握手成本作为紧随其后的性能事项，仍保留原硬截止。若不批准新预算，则保留当前严格拒绝、不上线，并继续仅做成本分析；E1/READY/admission与真实unit/公网验收继续后置。

### C3-A27/SLR1：暂停期启动状态有界重读（2026-10-28，仅本机）

**授权与实际实现：** owner已明确同意C3-A26/SLR1方案，仅本机实现与回归。本轮新增 `src/worker-registration-state.cjs`：固定launch-status.json读取器及进程内WeakMap关联预算，不能用JSON克隆、其他registry或普通scope启用；每个gate串行操作状态与ledger合计一次重开，状态读取尝试最多16次，第17次在open前拒绝。只对属性合格后已观察nlink=0的旧句柄关闭并丢弃；不接受旧JSON。新句柄进行O_NOFOLLOW/UID/600/普通文件/单链接/长度、JSON完整原字段及合法phase、前后fstat/命名路径dev/ino核验。新文件缺失/属性错误/I/O/坏JSON/新字段/launch或代号变化均拒绝，不重试。

`worker-registration-gate.cjs` 将无状态快照依赖的身份/原授权/原双时钟/登记记录检查分离，供状态读前后验证，避免递归。scope状态读取及RR1回调都使用同一状态读取器和预算；同一操作退出即销毁，不跨内部view重置。内部后续核验已看到合法registering时，view使用最近完成核验的快照，不能以原scope的starting快照覆盖前进状态；跨读取/跨已完成view阶段回退仍拒绝。

`worker-registration-ledger.cjs` 仅在显式传入真实共享预算时消费共同额度，原独立RR1读取保留原一次重开边界；`worker-submission.cjs`仅允许原v3登记角色/真实registry关联读取器，gate精确phase===paused才传入。prepare前、finished/registered、旧绑定模式、普通Registry.read/manager/MCP/Jobs及lease保持原路径。`worker-control-diagnostics.cjs`增加固定STATE_REOPEN_LIMIT、STATE_READ_LIMIT、STATE_FILE、STATE_DATA、STATE_OBSERVATION及SHARED_REOPEN_LIMIT原因，不输出路径/内容/原异常。新源文件加入npm run check，644权限。

**验证范围：** 新 `test/worker-registration-state.test.cjs` 覆盖同JSON/合法前进的单次重开、再次替换、两文件两个顺序共同额度、16次上限、阶段回退、坏新文件与未知字段、撤权/离开paused/过期、旧句柄坏属性、读后/最终验证后替换、伪造或跨registry关联、路径不符未观察零链接及I/O异常。UID用例仅替身stat，不改真实账号或所有者。登记集成将A25/A26旧“相撞即拒绝”两场景更新为已批准的单次恢复，并分别覆盖scope首次状态读取及RR1回调读取，均保持原登记记录、无bootstrap/commit和无admission；旧phase注入迁移到父进程文件句柄读钩子，因为普通Registry.read已不再是暂停状态读取入口。原历史失败不改写。

**初步结果与开发中调整：** 先前35/35定向通过（在追加路径不符及I/O两项单位测试之前）。首轮七文件121/125，exit1，260.560秒：foreign-execution用例在acquire前置失败，controller/poll/paused报告LEDGER_REOPEN_LIMIT；event review的lease与authorization两用例在startup/registration前置失败，也报告LEDGER_REOPEN_LIMIT；short absolute pause在500ms窗口中socket hang up/ECONNRESET。目标故障尚未注入，不能把它们当作已执行目标断言失败或断言安全控制被绕过。

原单一LEDGER_REOPEN_LIMIT诊断无法区分ledger自身再次失链和状态读取已经消费共同额度，不能从上述旧记录倒推出是哪一种。本轮增加固定SHARED_REOPEN_LIMIT，仅区分两文件共同额度的先前消费者类型，不输出身份/路径、也不增加重开。另发现RR1状态验证回调先完整核验作用域，再调用已在读前/读后做相同核验的状态读取器；去掉这一重复的前置调用，仍由状态读取器执行每次读前和读后完整核验，不缓存原授权或延长500ms测试窗口。最后版本七文件回归结果为**116/125，exit1，304.473秒**，无取消/跳过；源码及权限前后一致。单轮失败数量不能作为统计上的退化率比较，但整体回归确实未通过，不能认定功能稳定或历史偶发拒绝已根治。

| 最后版本结果 | 具体证据与结论 |
|---|---|
| SLR1及诊断相关定向场景 | **37项全部通过，包含在最后125项中**：26项状态读取器单位测试、6项诊断、3项暂停gate恢复集成、2项正常前进/回退基线。状态和ledger共同额度两个顺序、第17次拒绝、普通strict读取、lease原规则、RR1同请求多view预算均有通过证据。不是单独额外跑了37项，也不是125/125。 |
| 明确共同额度冲突：6项失败 | mutation lock、root replacement、worker shorter original grant，以及event review的systemd-v1/stop/event场景，在原登记前置即未通过，原控制入口报告poll/paused/SHARED_REOPEN_LIMIT。这些用例尚未注入目标变更，证明正常发布期间两类文件都可能需要重开；**合计一次的已批准边界与这种正常时序有冲突**。不能称为目标安全断言失效，也不能自行将额度放大。 |
| 未取得具体分类：2项失败 | native startup的systemd-v1与unified-v2正向用例，三角色已bound，但registration未通过；该断言只打印startup结果，不能由相邻记录推断同为SHARED_REOPEN_LIMIT。保留为未分类登记前置拒绝。 |
| 短窗口：1项失败 | short absolute pause在500ms窗口产生socket hang up/ECONNRESET，两轮均发生；当前日志不足以确认具体断点。读前/读后的完整作用域验证增加了正常路径成本，不能排除短时限适用性退化；不延长测试窗口或删除断言掩盖它。 |
| 静态与收尾 | 最终npm run check、三个相关测试语法及git diff --check通过。原MCP与私有daemon inactive/MainPID0，三lab unit未安装，v2列表空，6793/18793/18794无监听，相关fixture及入口子进程无残留；Linger=no，SoC33.307°C、MemAvailable约6.72GiB。 |

**交付状态：原型实现完成，完整登记稳定性验收未通过。** 不接入普通后端或安排新的公网窗口。正常MCP仍用原Jobs；不能把“特定失链场景能恢复”表述为“完整任务成功率已改善”。当前实现保留既定一次/16次上限；下一步应先解决时序与成本，再讨论是否需要修改安全边界，不扩大次数来凑通过。

复验（Node24）：`nice -n 10 node --test --test-concurrency=1 test/worker-registration-state.test.cjs test/worker-registration-ledger.test.cjs test/worker-control-diagnostics.test.cjs test/worker-control-registration.test.cjs test/worker-registration-boundary.test.cjs test/worker-event-readiness.test.cjs test/worker-native-startup.test.cjs`。如只复测特定恢复/边界，使用 `--test-name-pattern='SLR1:|SLR1 integration:|A26 baseline:|control diagnostics:'` 选择状态读取器、登记和诊断三个测试文件，不能用该定向结果覆盖整组失败。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-state-recovery-34fa34eb-918b-4795-8df1-de46c4c4518a/`，目录700/文件600。targeted为35/35（追加两项边界与最后诊断调整前），related为首轮121/125，final为最后116/125；均保存原始日志/命令/耗时/退出码及源码、权限前后快照，另有最终静态与只读收尾。早期22/22仅是开发时工具输出，不冒充该目录有原始日志。新源/测试644，保留已有工作树，无Git提交。测试是本机私有文件系统、真实Node入口/Unix RPC、注入systemd/proc/cgroup环境，故障钩子仅父进程；不宣称真实unit或公网通过。没有安装依赖、启停真实服务/daemon、公网、业务/QA或账号/linger变更，也没有放行READY/admission。最终结果与剩余失败如上表，记录为验收未通过。

**历史下一P0（C3-A28现已完成复现/方案与采证）：正常发布时序与读取成本的最小复现及方案。** 优先复现一个原gate操作中starting→registering与ledger发布各消费额度的真实正常时序，明确哪些前置写入必要、哪些验证重复及500ms握手具体在哪步终止；补原固定入口的有界、固定分类证据和只在测试中的读取/核验次数统计。先比较减少冗余发布/降低相同检查成本与调整预算模型，不自行给每文件独立额度、增加次数、延长时限或给lease例外。对两项缺分类的native startup和历史绑定前置拒绝补安全断言采证。形成具体方案后，涉及恢复边界变更再讨论；E1和READY/admission继续排在可靠性之后，普通命令跨MCP重启保活尚未交付。

### C3-A26：启动状态发布/读取一致性评审准备（2026-10-28，仅本机）

**已完成的任务范围：** 复核写入者、读取者和原截止，新增3项现行行为基线测试，形成下述方案与验收矩阵。本轮没有实现状态重读或改变任何生产拒绝规则。C3-A25的77/79失败及最后15/15均保留为历史实测，不能因本轮准备方案而标记为已修复。

**源码依据与因果边界：**

1. `src/worker-control-registration.cjs` 的register依次取得controller/guard的prepare-registration ACK，然后以私有临时文件写入、fsync、rename、目录fsync替换launch-status.json，将starting发布为registering，再创建bootstrap并执行prepare。该发布是已核实的正常写入者；C3-A25固定诊断只记录检查点，没有记录具体写入方，因此不能仅凭旧日志断言失败那一刻唯一写方就是它。
2. `src/worker-native-control.cjs`仍每100ms执行内部核查。登记暂停只禁止对外状态响应，不停止身份/授权/截止检查。`worker-registration-gate.cjs`的view通过nativeLaunchScope读取状态；其RR1回调validatePausedRead也另行严格读取状态，故“仅给nativeLaunchScope加一个重读”会漏掉回调里的同一竞态。
3. `Registry.read`在open后fstat校验单链接；rename可能已将旧inode变为nlink=0，虽然路径下的新JSON有效、甚至仅改变允许的phase。RR1仅覆盖ledger，不能救回启动状态读取。默认Registry.read也没有保证读取结束后的路径/句柄一致性；本方案若新增读取器必须明确后置核验，不能声称目前所有时序都已检测或允许。
4. gate已按操作串行，避免旧的并发phase误判；但该队列不锁住另一个owner进程的原子发布，故继续扩大队列或单纯减慢poll不是根治。当前证据指向启动状态失链这一条真实拒绝路径；绑定前置失败和其他历史拒绝仍不能统一归因。

**备选方案比较：**

| 方案 | 实际价值 | 风险与决策 |
|---|---|---|
| 保持严格拒绝，只增加诊断 | 最小改动，现有行为明确 | 合法阶段发布仍可能关闭登记；作为本轮默认，不作为最终可靠性修复。 |
| 减少/移动状态发布，或暂停poll直至写完 | 删除完全相同的冗余发布可缩小竞态窗口 | starting→registering本次发布不是冗余。删除/前移它会改变bootstrap入场条件；停止poll还影响身份/撤权/期限核查。增加跨进程发布屏障需新协议与超时状态，成本高于局部读取器。本轮不采纳此架构改动。 |
| SLR1：仅登记paused期的固定状态读取器 | 保留原子发布，遇到一个已核实失链句柄时丢弃并读取当前文件，针对当前已证实路径 | 会改变“失链立即退出”语义，须明确批准后才实施；建议作为下一最小本机原型。它不是通用重试，也不保证所有登记失败消失。 |

**建议下一实施方案SLR1（待确认，以下均为设计而非已实现）：**

- **作用域：** 只在原有v3 registration-readonly-v1登记gate内部，严格判断`state.phase === 'paused'`。不能使用涵盖finished的公开paused getter作为条件。所有对外状态仍拒绝，owner/角色PID+boot+start、root dev/ino、原授权和原双时钟截止均固定。prepare前、finished、registered、旧绑定模式、普通registry/manager/MCP/Jobs均维持原严格读取；不新增用户命令、远程开关、READY或admission。
- **接入点：** 固定launch-status.json专用读取器，以进程内不可序列化关联绑定真实registry和本次操作；同时供nativeLaunchScope的状态读取和validatePausedRead使用。将无快照依赖的owner/角色/根目录/配置/原请求/时钟核验与状态核验分开，避免“读状态→验证状态→再读状态”递归；不得绕过RR1在重开前后的原授权核查。JSON伪造、跨registry读取器或普通scope不能选中例外。
- **总额度：** 每个有界串行gate操作，ledger与launch-status**合计最多一次重开**，不是每文件/每次inspect各一次。现有RR1独立普通路径保持其原额度；SLR1启用的同一次操作若状态已重开，后续ledger再失链必须拒绝，反之亦然。额度在整个操作退出时销毁；不跨内部view重置，不回放prepare/finish、命令或租约，不加sleep/backoff，不重新计算或延长原截止。需要增加操作内的共享预算，但不能让可伪造参数启用普通读取例外。 另设同一操作内暂停状态读取尝试硬上限16（包括失败打开和重开，不是16次恢复）；按当前调用图，一个普通view有1次scope状态读取及两次ledger观测各2次状态验证，共5次，finish的两个paused view共10次，ledger失链时额外验证也计入16。实施时补计数断言并复核实际调用图，超过上限拒绝；不能为新增递归调用放大此上限。
- **触发条件：** 只允许已打开的固定文件句柄在属性合格后确认nlink=0。旧句柄必须关闭丢弃，不能接受其JSON；UID/mode/类型/大小/符号链接/硬链接不合格、ENOENT、I/O异常、坏JSON、上下文变化或仅路径身份不符均拒绝，不触发重开。第二次不确定仍拒绝，不删除任何未知对象。
- **新句柄完整复核：** O_NOFOLLOW、普通文件、当前UID、精确600、单链接、最多65536字节且实际读取限65537；前后fstat及命名路径dev/ino核对，结合读前/读后的原owner、角色进程、授权、根目录、登记请求及原双时钟检查。接受的语义只能是初始完整状态字段不变，phase为starting或registering；不能仅检查三个代号而忽略其他字段。最终使用最近一次核验完成的状态快照，不能在内部验证已看到registering后以早先starting快照覆盖前进状态；完成view后的阶段锁存必须保持单向。实现时需以正常前进/旧快照/回退交错测试核实，不能机械把每次回调读到registering都当成新view而误拒早先快照。
- **退出与诊断：** stop/dispose、原截止、撤权、身份变化、共享预算耗尽均按原关闭语义；固定分类，不带原路径/内容/token/异常。关闭自身文件句柄不等于终止命令或释放lease；不得从重读结果推断任务已完成。

**处理及验收矩阵（SLR1目标，未批准/未实现）：**

| 情形 | 预期处理 |
|---|---|
| 正常starting→registering，读前已发布完成 | 按原规则核验通过，仅保持拒绝对外响应；不产生bootstrap/commit或放行。 |
| 同一JSON或合法前进在open后替换，旧句柄失链且合计额度未用 | 丢弃旧句柄，至多重开一次；新文件和完整原作用域均核验通过才继续内部核查。 |
| 已完成view看见registering后又读到starting | 拒绝；不能把真正回退当成合法原子发布。内部旧快照另做时序测试，不靠重试掩盖。 |
| launchId、任一代身份、其他原状态字段或未知新字段改变 | 拒绝，即使新文件权限正确。 |
| owner/root/角色身份/配置授权/登记记录/原截止变化、到期或时钟回退 | 拒绝，不重开恢复、不重算时限。 |
| 状态及ledger各遇一次失链，或任一文件再次失链 | 拒绝，总额1；专门覆盖同一finish的多个内部view。 |
| 新文件缺失/符号链接/多链接/错误UID或mode/超大/半写JSON/路径替换 | 拒绝，不再读第三次；同账号原地篡改不是本方案新增隔离保证。 |
| lease失链、半写lease、未知lease、绑定前置拒绝 | 沿用原处理，不给lease重读或接管例外，不能宣称本方案能修好这些路径。 |
| finished/registered、prepare之前、普通Registry.read或伪造关联 | 严格原路径，拒绝选择SLR1。 |

**本轮可执行核查：** 登记测试新增A26 baseline三项：正常前进完成后仍paused且两角色/info拒绝；正常前进恰在open后发布仍被现有代码拒绝为PRIVATE_LAUNCH_STATE_LINKS；已完成前进view之后仅父进程注入旧phase观察仍拒绝为REGISTRATION_CHECK。复用真实私有文件系统/Node入口与Unix RPC，故障钩子只在父进程；不是已部署SLR1、真实systemd或公网验证。实际结果与复验方式如下。

| 本轮验证 | 实际结果 |
|---|---|
| 三项A26现行基线 | **3/3，exit0，13.334秒**；生产源码未变，证明的是当前接受/拒绝边界，不是SLR1通过。 |
| 相关回归 | **24/24，exit0，76.684秒**；无失败/取消/跳过，含三项新基线、三项A25复现、六项RR1集成、四项原控制子进程故障、两个层级bootstrap、阶段交错及五项诊断兼容。systemd/proc/cgroup为注入替身。源码/权限前后一致。 |
| 静态检查 | npm run check、登记测试node --check、最终git diff --check均exit0。只新增测试和方案，不需重复全量；历史77/79失败不被改写。 |
| 设备与收尾 | 测前低负载、内存充裕，nice10串行；收尾普通MCP/daemon inactive/MainPID0，三lab unit未安装、v2列表空、相关端口/临时fixture/入口进程无残留，Linger=no，SoC33.307°C，MemAvailable约6.71GiB。未触及硬件、真实服务、公网、业务/QA。 |

复验基线（Node24）：`nice -n 10 node --test --test-concurrency=1 --test-name-pattern='A26 baseline:' test/worker-control-registration.test.cjs`。相关回归：`nice -n 10 node --test --test-concurrency=1 --test-name-pattern='A26 baseline:|A25 reproduction:|RR1 integration:|DIAG1:|DIAG2:|overlapping background checks|genuine bootstrap completes|control diagnostics:' test/worker-control-registration.test.cjs test/worker-control-diagnostics.test.cjs`。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-consistency-design-a38ca0e1-f541-43ba-a4a2-05cf88d80d9f/`，700/600，含baseline/related日志与命令/时长/退出码、源码和权限前后快照、静态与收尾。主要修改：`test/worker-control-registration.test.cjs`新增三项并为既有检查助手增加可选预期phase，默认starting保持；`PROJECT_PLAN.md`及`docs/DUAL_AGENT_REVIEW_2026-10-15.md`记录方案和边界。保留既有工作树，未Git提交。

**历史下一P0（现已获批准并进入C3-A27实施）：C3-A27/SLR1。** 本节具体方案获得确认后，仅实现与本机回归，先覆盖共享预算及所有状态读取点，再接入原控制入口的隔离测试；不启停真实unit、daemon、公网或业务/QA，不改账号/linger。若方案未确认，保持当前拒绝，不因“下一项/继续”自行实施新的恢复例外。E1事件通道仍待明确授权，正式跨MCP重启保活、READY/admission和普通后端接入均未交付。

### C3-A25：登记暂停最小故障复现（2026-10-28，仅本机）

**范围与实际修改：** 仅修改 `test/worker-control-registration.test.cjs`，新增3项可重复测试，并强化已有单次finish请求的错误分类断言。复用真实私有文件系统、临时worker/controller/guard子进程及Unix RPC夹具；新故障钩子只在测试父进程替换fs.open，不进入控制子进程、不进入生产源码。没有改变生产读取/恢复/期限/租约行为。

| 场景与证据层 | 已验证行为 | 结论限制 |
|---|---|---|
| 进程内暂停gate：open后以完全相同JSON原子替换launch-status | 旧句柄nlink=0，打开仅1次，WORKER_V2_PRIVATE_STATE_INVALID及PRIVATE_LAUNCH_STATE_LINKS；新路径内容逐字节一致 | 说明当前严格读取能拒绝此竞态；不证明历史控制进程恰好遇到它，也未给予状态文件RR1例外。 |
| 进程内finish：同一次请求的第1、4次ledger打开时分别替换 | WORKER_PAUSED_LEDGER_REOPEN_LIMIT及LEDGER_REOPEN_LIMIT；仅4次打开，无第5次，没有跨内部view重置预算 | 多次观测共享一次重开额度，第二次不确定即拒绝属于现行边界。没有扩大重试。 |
| 进程内暂停gate：已打开的半写lease被unlink或以相同半写内容替换 | 两项均观察旧句柄nlink=0，只开1次；WORKER_NATIVE_SCOPE_CHANGED及ENTRY_SCOPE，无privateState元数据 | pausedLease是独立读取路径，不经过Registry.read，不能将其误报为PRIVATE_LEASE_LINKS；旧句柄失链也不能当成ENOENT。 |
| 原控制子进程：未知mutation lease、登记标识变化、登记超时、配置mode变化 | 继续验证原入口各自报告REGISTRATION_LEASE、REGISTRATION_SCOPE、CLOCK_BUDGET、PRIVATE_CONFIG_ATTRIBUTES并关闭，保留原拒绝与无commit边界 | 属于本机真实Node入口/注入systemd环境测试；与前三类父进程故障注入分开，不冒充真实systemd或历史自然失败。 |

新用例同时核对原登记记录（含原截止）不变、phase仍starting、gate仍paused、bootstrap-issued/complete与共享commit未产生、原worker身份仍可查询。lease删除后确实不存在，替换后仍保留半写原内容；测试没有自行接管/清除未知租约。分类记录经生产脱敏reporter/严格parser验证，但前三类不是子进程实际stderr记录。主动拒绝本身不构成功能退化；本轮自然失败已取得guard/paused/PRIVATE_LAUNCH_STATE_LINKS对应证据；不能据此追溯所有历史失败。

**原因说明：** Linux原子rename更换的是“路径指向哪个文件”，已经open的句柄仍指向旧inode。旧文件没有目录链接时nlink=0；新文件内容相同不等于旧句柄仍具有可信归属。因此本轮固定复现并验证拒绝，不自动把权限安全检查改为重试。lease失链、启动状态失链和ledger再次失链的恢复条件不同，不能统一套用一次重读。

**实际回归与新发现：**

- 初批定向 **8/8**，exit0，29.461秒；含3项新增、1项强化及4项真实控制子进程诊断。
- 四文件相关 **77/79**，exit1，180.326秒，无取消/跳过，源码/权限前后一致。失败一：`authorization replacement after verified registration`在真正执行权限替换之前，前置register已unverified；安全日志明确guard在poll/paused因PRIVATE_LAUNCH_STATE_LINKS退出，bootstrap-prepare失败。该测试执行早于本轮新增fs.open注入和原RR1注入，故这是原流程自然出现的本轮证据，不是受控注入结果。说明启动状态单链接检查确实能成为当前登记失败路径；尚不能仅凭它确认全部历史失败或唯一写方。
- 失败二：`a tagged preparation lease still cannot stop any original role`在fixture的绑定前置即unverified，尚未执行目标lease动作。原断言未附分类，无法从这次记录补回原因。已为fixture绑定断言补充固定绑定状态与经过白名单解析的控制诊断，不输出原异常或凭据，不增加等待/重试。
- 最后断言改进后的定向 **15/15**，exit0，37.842秒；包含3项新复现、共享预算、4项子进程故障、2项失败用例及5项诊断兼容。源码/权限前后一致，无取消/跳过。两项失败场景此轮通过，**不覆盖77/79的整组失败，也不认定已修复**。
- npm run check、最终登记测试语法及git diff --check通过。生产源码本轮未变，没有重复全量或进行公网/真实systemd验收。
- 只读收尾：普通MCP/私有daemon均inactive/MainPID0，三lab unit未安装、v2 unit列表空、6793/18793/18794无监听、相关临时fixture目录与入口子进程无残留，Linger=no；SoC33.307°C、可用内存约6.74GiB。串行nice10，没有启停真实服务、硬件或公网动作。

复验命令（Node24）：`nice -n 10 node --test --test-concurrency=1 test/worker-control-registration.test.cjs test/worker-registration-ledger.test.cjs test/worker-private-state-diagnostics.test.cjs test/worker-control-diagnostics.test.cjs`。最后定向：`nice -n 10 node --test --test-concurrency=1 --test-name-pattern='A25 reproduction:|one finish request|DIAG1:|DIAG2:|control diagnostics:|registration: authorization replacement|tagged preparation lease' test/worker-control-registration.test.cjs test/worker-control-diagnostics.test.cjs`。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-reproduction-bf95ab1b-26dc-42ce-8433-9a42abd9f601/`，目录700/文件600，targeted为8项、related为77/79及实际自然拒绝分类、final为最后15项；含原始日志、命令/时间/退出码、源码/权限前后摘要、静态与收尾记录。测试文件644，既有工作树保留，未Git提交。主要修改登记测试、PROJECT_PLAN、双Agent迭代记录和新手指南。

**历史下一P0（C3-A26现已形成方案及基线）：启动状态一致性与失败恢复方案评审准备。** 本轮自然guard拒绝使启动状态一致性优先于继续扩大E1运行时。在上述证据基础上先写清“纯相同JSON原子发布”“原登记授权内starting→registering发布”与“launch/代身份/权限/原截止改变”的处理矩阵，以及每次操作允许观测的次数；对比保持拒绝、减少发布窗口和新增有界重读三种方案的兼容性与风险，再选最小方案。没有新的恢复授权前保持现有拒绝，不直接实现launch-status/lease重开，不延长截止或重跑登记。本轮一次自然启动状态失链已有分类证据，其他历史失败与绑定前置失败仍待证据，不以反复跑到通过代替定位。E1事件通道仍待明确批准，随后才是READY/admission、受限真实unit验收及普通Jobs后端接入。

### C3-A24/DIAG2：私有状态读取固定校验点（2026-10-28，仅本机）

**实际修改：** `src/worker-instances.cjs` 在原Registry.read失败路径附固定privateState.kind/check。逻辑类别仅LEDGER、LAUNCH_STATE、OWNER、LEASE、CONFIG、BOOTSTRAP、OTHER；校验点仅OPEN、STAT、TYPE、ATTRIBUTES、LINKS、SIZE、READ、JSON，不记录真实文件名、路径、内容、原异常或环境。保留原WORKER_V2_PRIVATE_STATE_INVALID错误码与message，保留ENOENT返回null、正常JSON返回值、O_NOFOLLOW/UID/600/单链接/长度限制及finally关闭句柄，不增加任何重试。

`src/worker-control-diagnostics.cjs` 将已知元数据映射为固定PRIVATE_<类别>_<校验点>，保留v1字段结构与旧PRIVATE_STATE回退。元数据未知或异常时不猜测原因；先单次采样code/kind/check再做白名单校验，避免可变化getter在校验后带入任意字符串。Directory check、finally close以及read之外的ledger schema/context错误没有被改写；缺少细分类不表示无错，JSON仅指语法解析点，不表示语义或业务校验。

**可执行验证：** 新 `test/worker-private-state-diagnostics.test.cjs` 使用真实临时registry与文件系统，受控地在open后原子替换相同JSON；LEDGER与LAUNCH_STATE均仍拒绝，且明确为LINKS，只打开一次。覆盖坏mode/硬链接/目录/超大/坏JSON/符号链接、未知私密文件名、实际读取I/O异常、正常与缺失结果及旧版/异常元数据回退。原控制入口fixture增加配置属性故障，验证两个实际控制子进程只报告PRIVATE_CONFIG_ATTRIBUTES并关闭，不生成lease/commit。

**交付边界：** 这是拒绝定位功能，不是新增文件恢复机制。没有扩大RR1重开上限或范围，没有更改暂停/原截止/lease/READY/admission，没有启停真实unit/daemon、公网或业务/QA/账号/linger；普通Jobs/MCP工具路由不变。只能确认受控失败对应的检查点，尚不能反向认定历史偶发拒绝的唯一根因。

**最终验证记录（C3-A24/DIAG2）：**

| 验证 | 实际结果与范围 |
|---|---|
| 初批固定分类 | 17/17，exit0，约1.106秒，含5项DIAG1兼容用例及12项DIAG2文件系统/异常分类。 |
| 七文件相关回归 | **123/123，exit0，278.814秒**；失败/取消/跳过0，源码与权限前后一致，含新控制入口配置故障、普通registry/manager、本机MCP交接并复用原job、RR1/登记/启动组合。本轮历史偶发准备拒绝未复现，不能据此判定根治。 |
| 开发中隐私缺陷复现 | 复核发现重复读取getter可能在白名单验证后拼入不同值；未部署初版的受控红测0/1。改为code/kind/check各采样一次、code限string后再校验。测试只使用虚构标记，无实际令牌。 |
| 加固后的定向回归 | **19/19，exit0，4.246秒**；含13项DIAG2单位测试、1项真实控制子进程集成、5项DIAG1兼容。源码与权限前后一致。最后仅变更诊断序列化/新增getter回归，没有改读取/权限/停止分支；不将之前123项或历史全量冒充最后代码全量通过。 |
| 静态与只读检查 | 最终npm run check、新测试/登记测试语法、最终git diff --check通过；worker-plan只读、serviceActionsPerformed=false，READY/runtimeMutation/deploymentReady未放行。 |
| 收尾 | 原MCP/daemon inactive/MainPID0、三lab unit未安装、v2列表空；6793/18793/18794无监听，DIAG2及相关fixture/入口进程无残留；Linger=no，SoC33.307°C。 |

复现相关回归（Node24）：`nice -n 10 node --test --test-concurrency=1 test/worker-private-state-diagnostics.test.cjs test/worker-control-diagnostics.test.cjs test/worker-instances.test.cjs test/worker-control-registration.test.cjs test/worker-registration-ledger.test.cjs test/worker-event-readiness.test.cjs test/worker-native-startup.test.cjs`。最终加固复测：`nice -n 10 node --test --test-concurrency=1 --test-name-pattern='DIAG2:|control diagnostics:' test/worker-private-state-diagnostics.test.cjs test/worker-control-diagnostics.test.cjs test/worker-control-registration.test.cjs`。未重复全量：最后只涉及序列化输入快照，按影响面复测；历史716/716仍是旧基线。测试是本机子进程/真实私有文件系统/Unix RPC，systemd/proc/cgroup为注入替身，没有真实unit或公网验收。负载工具预检1.18/0.94/0.41、MemAvailable约6.75GiB，nice10串行，无硬件/并发压测。

证据：`~/.local/state/localbridge-linux/development-checks/private-state-diagnostics-da020be7-3124-4228-b0c8-f22005b6192a/`，related为123项（隐私getter加固前），privacy为最后19项，另含初批、getter红测、原始日志/命令/时间/退出码、各轮源码/权限快照、静态/只读worker-plan及收尾。新测试644、证据700/600；既有工作树保留，未Git提交。主要修改 `src/worker-instances.cjs`、`src/worker-control-diagnostics.cjs`、新 `test/worker-private-state-diagnostics.test.cjs`、登记集成测试及相关文档。

**历史下一P0（现已完成C3-A25受控复现）：登记暂停最小故障复现。** 使用新固定分类，基于原私有fixture对启动状态相同JSON原子替换、RR1单请求多次观测和在途lease变化构造有界、可重复的失败场景；分别记录进程内gate/真实控制子进程证据，不把注入模拟描述成历史自然失败或真实systemd验收。只收敛具体拒绝路径，不改生产读取/暂停/租约/原截止、不扩大重试，不启停真实服务或公网。先完成定位，再决定是否需要新的恢复方案；若涉及新的安全/生命周期例外仍须具体评审。E1事件投递仍待明确确认，排在登记可靠性之后。

### C3-A23/DIAG1：原控制进程固定拒绝分类（2026-10-28，仅本机）

**已实现：** 新增 `src/worker-control-diagnostics.cjs`。原controller/guard因策略核查失败而收尾时，向原stderr尽力输出最多一条 `LB_CONTROL_REFUSAL` 固定JSON：version、role、stage、phase、reason。仅固定白名单分类，不输出原始message/stack/code、路径、PID、token、环境或任意异常属性；未知/带异常getter的输入归OTHER。输出抛错不传播，不等待日志确认、不重试输出，不创建生产持久日志文件/服务。

`src/worker-native-control.cjs` 接入请求拒绝、后台poll、已进入入口后的startup失败及登记timer；poll保留原已捕获异常用于分类，但原拒绝/停止分支不变。`worker-registration-gate.cjs` 仅新增只读诊断phase、固定error.code分类及超时日志回调；`worker-registration-ledger.cjs` 在原已拒绝的再次失链/代记录变化等点赋固定类别。没有新增恢复、权限、lease操作、READY/admission、截止延期或服务动作。

**夹具采证：** `test/fixtures/worker-control-diagnostics.cjs` 最多接收4KiB输入、只保留一条≤512字节且字段/枚举完全匹配的记录；超限和任意其他stderr不保留。control/pair/startup夹具接入，control的诊断验收等待stdio close，减少exit事件先于日志读完的误判；原结束/信号语义保持。登记断言及acquire失败只附已观察到的固定记录，不复制原异常文本；这是测试证据，不是新的公网接口或生产日志平台。

**证据限制：** 缺少记录不证明无错误。SIGKILL/断电、主动信号退出、固定入口入场前失败、输出故障或超出采集上限不保证可取得分类；OTHER只表示没有安全的已知类别。分类记录也不能替代完整PID/boot/代身份或实际组空核实。没有通过异常文本猜测具体根因。

**新增验证：** 5项格式/脱敏/单次输出/异常getter/输出抛错/分块与超限采集测试，以及3项真实固定控制入口子进程的租约、登记状态、超时拒绝，初批8/8通过。RR1连续替换用例同时验证实际错误类别为LEDGER_REOPEN_LIMIT。真实子进程/Unix RPC为本机；systemd/proc/cgroup仍是替身。没有真实unit/daemon、公网、业务/QA/账号/linger变化。

**最终验证记录（C3-A23/DIAG1）：**

| 验证 | 实际结果 |
|---|---|
| 新增诊断 | **8/8，exit0，约11.664秒**；含真实控制入口的租约/登记范围/超时分类，及固定格式/脱敏/异常输出/有界采集。 |
| 八文件相关回归 | **149/150，exit1，362.319秒**；fail1、cancelled/skipped0，回归期间源码与权限一致。旧event review的root change用例在fixture初始化startup时得到unverified，尚未执行root替换。没有将其记成通过或归因于root功能。 |
| 采证缺口修复 | 原event-readiness断言没打印startup结果及已采集的子进程记录，因此本次无法回溯该失败的具体分类。只补充该断言的安全输出及失败后100ms采集等待；不改生产代码/门禁/启动结果，仍失败即断言失败。 |
| 单独复测 | 补齐断言后同场景 **1/1，exit0，约6.963秒**；不能覆盖149/150失败或证明根因已消失。最终生产源码与相关回归一致，仅上述测试断言随后改变，另存快照差异。 |
| 静态与只读检查 | npm run check、新诊断测试/采集fixture及最终event测试语法、最终git diff --check通过；worker-plan仅只读、serviceActionsPerformed=false。 |
| 收尾 | 原MCP/daemon inactive/MainPID0、三lab unit未安装、v2列表空；6793/18793/18794无监听、相关fixture/入口进程无残留，Linger=no，SoC34.230°C。 |

命令（Node24）：`nice -n 10 node --test --test-concurrency=1 test/worker-control-diagnostics.test.cjs test/worker-control-registration.test.cjs test/worker-registration-ledger.test.cjs test/worker-native-startup.test.cjs test/worker-event-readiness.test.cjs test/worker-control-binding.test.cjs test/worker-control-pair.test.cjs test/worker-control-observation.test.cjs`。未重跑全量；旧716/716仍仅历史基线。使用所属固定子进程/Unix RPC，systemd/proc/cgroup为注入替身，没有真实unit/公网验收。负载工具预检0.51/0.35/0.73、MemAvailable约6.67GiB；nice10串行，无编译/硬件/并发压测。

证据：`~/.local/state/localbridge-linux/development-checks/control-diagnostics-465465d5-d94e-440c-b09e-4780272dc3a8/`，含增量、相关失败原始日志/命令/时间/退出码、源码与权限快照、采证断言修复后的单项复测、静态/只读worker-plan/收尾。新源码/测试/collector644、私有证据700/600；既有工作树保留，未Git提交。不从缺失记录或单次复测推断正常。

**历史下一P0（本轮已实现，见C3-A24）：C3-A24/DIAG2，仅本机细化私有状态拒绝检查点。** 当前PRIVATE_STATE仍无法区分权限、链接数及JSON等原因；下一步仅在原失败路径附固定的逻辑状态类别/校验点，保留原错误码/拒绝语义，报告仍只使用白名单分类，不泄露路径、文件内容、token、原异常或环境。用可控的相同JSON原子替换、坏属性/JSON及正常读取验证类别；不重试新文件、不增加重开次数、不改变暂停/租约/期限、不启停真实unit或公网。若证据要求新的安全/生命周期恢复规则，另行讨论。E1事件投递仍待明确确认，排在登记可靠性之后。

### C3-A21：登记并发核查修复与失败定位（2026-10-28，仅本机）

**优先级与范围：** C3-A20首次85/86中的登记失败缺少具体步骤，优先复核这个可靠性问题。此前E1事件投递方案尚未得到明确答复，本轮不将通用“下一任务”视为新增协议授权，不实施v4/事件投递/READY/admission，也不触碰外部验收工程。

**确认的竞态：** `src/worker-registration-gate.cjs` 的定时check和prepare/finish请求原可同时读状态。可控时序用例把旧check停在scope读取中间，再让新check先看到registering；旧check随后返回starting，被state.sawRegistering当成阶段回退。旧代码稳定返回一次UNVERIFIED，新代码两次检查均通过。这证明存在并发误拒绝，但上轮失败没有完整步骤证据，不能据此断言已确定上轮唯一根因。

**实际修复：** 同一gate的check与handle共用串行队列，保留并行handle立即拒绝；最多8个在途/排队操作，超限拒绝；dispose后拒绝新/尚未开始的操作。排队仍消耗原15秒屏障/原role授予/原T的墙钟与单调时钟预算，不延长、不跳过身份/授权/lease/commit检查，不重跑动作、不接管未知租约。锁仅是本进程异步串行，不是新增跨进程权限或同UID隔离机制。

**诊断补充：** `src/worker-control-registration.cjs` 在失败结果及原私有结果记录增加diagnostic.step、role、reason、elapsedMs。固定步骤/角色枚举；reason区分本地STEP_TIMEOUT、CLOCK_REGRESSION、DEADLINE_EXCEEDED、ABORTED，其他校验或下层异常统称VERIFICATION_OR_OPERATION_REJECTED，不展示任意message/stack/code、路径或token，不从错误猜测已完成。原failureStage/status/prepared/finished及一次性调用规则保持；未知ACK仍unknown，所有READY/admission/deploymentReady仍false。

**新增回归：** 可控旧/新快照交错（含队列上限、dispose拒绝及普通manager仍拒绝）；超时与含私密文本异常两个诊断用例，验证不泄露、不重放、不发布成功commit。总计新增3项；竞态用例先红0/1再绿1/1，三个增量最终3/3通过。没有靠增加超时或取消核查使测试通过。

**本轮实际验证（C3-A21）：**

| 项目 | 结果 |
|---|---|
| 可控竞态 | 旧代码0/1、修复后1/1；完整红/绿日志保留，不只是摘要。 |
| 三项增量 | **3/3，exit0，约12.382秒**；含排队上限/dispose、超时诊断及私密异常不泄露。 |
| 七文件相关回归 | **101/103，exit1，215.227秒**，取消/跳过0；新增用例均通过，两个已有场景在bootstrap取租约/prepare阶段失败。未将此轮写成全绿。源码与权限前后一致。 |
| 两项失败单独复测 | foreign-execution lock与controller shorter original grant **2/2，exit0，约8.750秒**；不覆盖或撤销整组失败记录，不认定偶发问题已根治。 |
| 原子替换候选原因实验 | 在独立临时registry中，打开旧ledger后原子替换为相同JSON，旧inode nlink=0，实际inspect返回WORKER_V2_PRIVATE_STATE_INVALID；重新打开后JSON不变且有效。只是候选拒绝路径复现，尚无证据证明它就是两项历史失败原因；没有更改校验规则。 |
| 静态/只读核查 | npm run check、新增测试文件语法、最终git diff --check通过；worker-plan仅只读，serviceActionsPerformed=false，生产/READY/admission未放行。 |
| 收尾 | 原MCP与daemon inactive/MainPID0；三lab unit未安装，v2列表空，6793/18793/18794无监听；相关fixture/进程及原子读探针目录清理；Linger=no，SoC33.307°C。 |

相关回归命令（Node24）：`nice -n 10 node --test --test-concurrency=1 test/worker-control-registration.test.cjs test/worker-native-startup.test.cjs test/worker-event-readiness.test.cjs test/worker-registration-boundary.test.cjs test/worker-control-pair.test.cjs test/worker-staged.test.cjs test/worker-deployment.test.cjs`。未重复13分钟全量，716/716仍只是RG1历史基线。测试只启动所属固定入口子进程，systemd/proc/cgroup均为注入替身，没有真实unit或公网验收。负载预检0.44/0.68/0.43、MemAvailable约6.69GiB、温度31.461°C，nice10串行，无硬件/并发压测。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-concurrency-e2a66dcb-08df-4ed9-8adb-af74d0d86a49/`，包括红/绿、增量、七文件失败原始日志与命令/时间/退出码、两项复测、原子替换探针/结果、源码与权限快照、静态/worker-plan/收尾；目录700/文件600。既有工作树保持，未自动Git提交。主要修改：`src/worker-registration-gate.cjs`、`src/worker-control-registration.cjs`、`test/worker-control-registration.test.cjs`。

**下一步优先级：** （历史下一步，RR1已于2026-10-28获明确授权并实现，见下方）P0先评审C3-A22/RR1的“登记暂停期间有界重开ledger”候选方案，解决可靠性验证阻塞；E1事件投递继续排在其后、仍待明确确认，本轮未重问或实施。两项历史拒绝未完全归因，不假称已根治。实际事件执行、READY、MCP admission与生产Jobs接入未交付；常规文件/命令/Git能力继续走原路径，未变为自启服务。

### C3-A22/RR1：登记暂停期间有界重开ledger（2026-10-28，仅本机）

**授权：** owner已明确同意RR1“仅本机实现与回归”。实际实现限v3 gate内部phase=paused，不将finished/registered、info或普通registry读取纳入例外；不创建可序列化权限、用户开关或MCP工具。默认Jobs、旧绑定/登记协议、业务/QA/账号/linger及公网保持。

**实际实现：** 新增 `src/worker-registration-ledger.cjs` 进程内品牌读取器，只读固定ledger.json。旧已打开句柄nlink=0时始终丢弃，不接受其JSON；原owner/own进程PID/boot/start与UID、原root/dev/ino、workspace/授权摘要、原spec/登记请求及原截止复核后才允许一次O_NOFOLLOW重新打开。新句柄仍须普通文件、当前UID、600、nlink=1、大小≤65536、严格JSON/context/代记录，读后与归属复核后再核验句柄及当前路径；连续替换、错误权限或其他异常仍拒绝。没有重试lease、命令、bootstrap凭据或任意路径。

`src/worker-registration-gate.cjs` 仅在paused视图创建读取器；`src/worker-submission.cjs` 将同一个品牌读取器传给scope及其内部owner观测，并将整个串行请求的多轮view共用同一个读取器，避免内部观测重置重开预算。无读取器的入口维持严格读取。`src/worker-instances.cjs` 只将原ledger数据校验提取为同步validateLedger，原read及ledger/inspect调用仍保留原安全规则。所有新增读/复核计入原请求/屏障/role授予/原T，不签新许可、不放宽普通manager、不删除旧lease、不发READY、不admit。

**新增验证：** 独立真实文件系统用例覆盖正常一次替换、普通读取仍拒绝、连续替换不第三次打开、多次观测共享预算、坏权限/符号链接/硬链接/超大/畸形JSON/context或代号变更、旧句柄本身坏权限、暂停撤销/授权撤销/注入原截止及JSON克隆不能选择例外。另5项真实登记fixture中的本进程gate核查覆盖一次/连续替换及owner/root/授权变化，确认无lease/commit和普通manager仍拒绝；实际控制入口子进程保持原逻辑，systemd/proc/cgroup为注入替身。最初20/20通过，随后补一项语法有效但代记录变化的拒绝用例，最终结果另记。

**因果与交付边界：** 本轮证明并处理“打开旧ledger途中原子替换”的指定路径；不能反向认定它是C3-A20/A21所有偶发失败的唯一原因。普通read的nlink=0仍拒绝，别的私有文件不重开。未实现E1事件投递、READY、MCP admission、真实unit/生产后端或公网部署；只是已授权的本机原型。

**最终验证记录（C3-A22/RR1）：**

| 验证 | 实际结果与代码边界 |
|---|---|
| 初批RR1 | 20/20，exit0，约19.450秒；随后增加有效代记录变化、跨registry品牌及单请求总预算用例。 |
| 初版扩大回归 | **212/212，exit0，395.845秒**，12文件、fail/cancelled/skipped均0，源码与权限前后一致；这是收紧单请求总预算之前的快照，不冒充最终源码全量通过。含普通registry/旧绑定/原生提交、真实本机MCP交接并复用原job。 |
| 单请求预算补强 | 发现一次finish内部多轮view可各取得重开机会；可控用例旧实现0/1，收紧为整个串行请求共享读取器后通过。额外18/18，exit0，约6.933秒。没有为通过测试增加重开次数。 |
| 最终登记链回归 | **77/79，exit1，195.276秒**；4文件，源码与权限前后一致；RR1新增共23项全部通过。两个已有场景在准备阶段失败：wrong-registration-id lock为ACQUIRE_UNVERIFIED，authorization replacement为bootstrap-prepare/VERIFICATION_OR_OPERATION_REJECTED（约1013ms）。未发布READY/admission，不将失败记作通过。 |
| 最终两项单独复测 | **2/2，exit0，约9.993秒**；只能说明单独复测通过，不能覆盖整组失败，也不能判定偶发问题根治或单请求预算收紧与失败没有关联。 |
| 静态与只读检查 | 最终npm run check、新测试文件语法、git diff --check通过；worker-plan仅只读，serviceActionsPerformed=false，READY/runtimeMutation/deploymentReady仍false。 |
| 收尾与设备 | 原MCP/daemon inactive/MainPID0，三lab unit未安装、v2列表空、6793/18793/18794无监听；RR1及相关fixture无残留，Linger=no，SoC33.307°C。测试nice10串行，无硬件/并发压测或业务目录修改。 |

最终登记链命令（Node24）：`nice -n 10 node --test --test-concurrency=1 test/worker-registration-ledger.test.cjs test/worker-control-registration.test.cjs test/worker-native-startup.test.cjs test/worker-event-readiness.test.cjs`。扩大回归另加 `test/worker-registration-boundary.test.cjs test/worker-control-pair.test.cjs test/worker-instances.test.cjs test/worker-submission.test.cjs test/worker-control-binding.test.cjs test/worker-control-observation.test.cjs test/worker-staged.test.cjs test/worker-deployment.test.cjs`。本轮未跑全量；历史716/716不是本轮结果。均为本机/注入driver测试，没有真实systemd unit或公网验收。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-reopen-2463f01f-dac8-47a3-9427-64a4e5865fa6/`，expanded为预算收紧前212项，final为最终79项，另含初批、预算红/绿、两项复测、原始命令/时间/退出码、源码/权限快照、静态/worker-plan/设备收尾。初次15项仅工具摘要，不冒充持久原始日志。最终权限检查发现新增两文件为664，已收紧为644并复核；回归期间权限一致，收紧只改mode不改内容，另存final-mode-correction.json，不重跑功能测试。证据700/600；未Git提交，既有工作树保持。起始工具观测load0.20/0.84/0.77、MemAvailable约6.67GiB；运行中及收尾资源记录已保存。

**历史下一P0（已于本轮实现，见C3-A23）：C3-A23/DIAG1，仅本机拒绝原因定位。** RR1指定恢复路径与拒绝边界已验证，但登记链仍有偶发拒绝。下一步先在原生控制入口退出时输出固定、安全的role/阶段/拒绝分类，由现有私有fixture日志有界捕获；不输出原始message/stack/code、路径、token或环境，不新增持久生产日志服务。再用原始失败场景及可控的第二次ledger替换、其他私有状态替换/时钟/租约变化定位具体拒绝来源。保持现有重开上限/暂停门禁/期限，不扩展到其他文件、不抢锁或重放；无真实服务或公网动作。若证据要求改变新的生命周期/安全规则，再具体讨论。E1事件投递仍待明确答复，排在登记可靠性之后，不自动实施。

### C3-A20：登记后只读核查与事件通道设计（2026-10-27，仅本机）

**已完成：** 新增 `src/worker-event-readiness.cjs`，显式注入registry/原生driver，核对原owner、三角色完整身份、RG1登记回执、授权/root/原截止、私有socket及真实info。仅返回本次登记快照是否verified，事件执行、READY、admission和deploymentReady始终false；不提供CLI、默认执行器或普通MCP后端开关。总核查最多5秒，单步最多1秒，不给原截止续期。核查器不写登记/租约/事件；worker的既有info审计仍正常追加，不能声称整个系统没有写入。

**确认并修复：** `src/worker-staged.cjs` 的owner bridge原来只比较创建时钟，前进100ms再回退1ms仍会接受请求。现逐次比较最近一次墙钟/单调时钟，任一回退即永久拒绝该bridge后续动作；即使时钟恢复也不自动重试、清理或释放原租约。两项回归先复现失败再验证修复，没有扩大权限。

**针对性覆盖：** 新核查器12项覆盖两种cgroup视图、未登记/伪driver、owner/回执/租约/stop/待处理事件/root/授权变更、原生Invocation更换及并发busy。检测到待处理事件只拒绝，不消费、清除或代替guard执行。首轮11/12中授权变更用例与原worker独立撤权收尾竞争；已让用例先等待原worker退出，再比较核查前后状态，不排除或隐藏停止回执，也未放宽产品校验。另有墙钟/单调时钟回退2项固定回归。

**验证：** 本轮最终结果见下方验证记录；旧716/716仅为RG1历史全量基线，不计为本轮。当前新增模块没有接入默认MCP/Jobs，相关依赖链回归为本轮验证范围；未启动真实unit/daemon、公网、硬件或修改业务/QA/账号/linger。

**最终验证记录（C3-A20）：**

| 验证 | 实际结果 |
|---|---|
| 时钟问题复现/修复 | 初始2项均因未拒绝回退而失败；修复后2/2通过。早期仅有已审阅工具摘要，不冒充完整日志。 |
| 新核查器 | 12项最终全部通过；早期授权用例11/12竞争及单项复测已记录。 |
| 首轮五文件相关回归 | 85/86，exit1，213.788秒；一项已有 `bound-identity replacement` 在身份替换前的登记准备返回unverified。原始日志保留。 |
| 登记失败后续核查 | 增加准备结果的断言诊断；同场景单独1/1通过（约5.568秒），最终整组也通过。首次原因尚未定位，不能认定已修复或确定是环境/时序问题。下一轮优先保留并追踪这项偶发拒绝。 |
| 最终五文件相关回归 | **86/86，exit0，210.206秒**；fail/cancelled/skipped均0，源码摘要与权限前后一致。 |
| 静态与只读核查 | `npm run check`、新测试及staged测试语法、最终`git diff --check`通过；worker-plan inspectionComplete=true、serviceActionsPerformed=false，registeredEventReadinessReviewImplemented=true；nativeOwnerEventChannelImplemented/READY/runtimeMutation/deploymentReady均false。 |
| 收尾 | 原MCP/daemon均inactive/MainPID0，三lab unit未安装、v2列表空；6793/18793/18794无监听、相关fixture无残留、Linger=no，SoC33.307°C。 |

复现命令（Node24）：`nice -n 10 node --test --test-concurrency=1 test/worker-event-readiness.test.cjs test/worker-staged.test.cjs test/worker-native-startup.test.cjs test/worker-control-registration.test.cjs test/worker-deployment.test.cjs`。本轮仅运行相关回归，不将历史716/716写成本轮全量通过。测试启动自己的固定入口进程，systemd/proc/cgroup为注入替身，不是真实unit或公网验收。预检负载0.84/1.33/1.26、MemAvailable约6.72GiB、SoC36.076°C；nice10串行，无高负载或硬件测试。

证据目录：`~/.local/state/localbridge-linux/development-checks/event-readiness-ba6cdba2-a423-4c95-a18f-8afc189ad766/`，含两轮原始相关日志/命令/退出码/时间、最终源码与权限快照、单项复测、静态/只读worker-plan/收尾。新增源码/测试644，私有证据700/600。既有工作树改动保留，未创建Git提交。

**下一项评审：** C3-A20/E1拟只实现原owner与原guard的私有事件“投递/确认收到”通道，不执行事件。具体请求、身份、重复/断连/截止/失败矩阵见 `docs/DUAL_AGENT_REVIEW_2026-10-15.md` 同名节。需要显式新策略和生命周期协调，因此按owner此前要求先讨论；未批准前不实现。后续E2才讨论事件执行、READY/清理租约与admission顺序，不能把registering冒充admitted或放宽普通manager。

### C3-A19：显式原生启动组合（2026-10-27，仅本机）

**实际交付：** 新增 `src/worker-native-startup.cjs`，从空登记表/既有独立prototype配置开始，按原owner与原截止分配三代→固定worker提交→等待私有启动证据→原生发现/RPC/bind→分别提交controller、guard→组合发现/绑定→RG1真实登记。返回“本次已登记快照”，READY、admission、cleanupVerified及deploymentReady均false。仅显式代码注入且必须提供command与真正品牌driver，没有默认执行器、CLI/环境变量或普通MCP后端开关；A7旧启动器保持。

**解决的组合问题：** 原A7逐角色start/bind/ready无法直接容纳两个控制进程先启动后共同绑定。另一个隐患是控制入口已固定原starting快照，若后续启动时继续修改launch-status的attempted列表，会令前一个入口退出。本轮启动状态只发布一次，attempt分别写独占600文件；登记阶段仅由既有RG1执行授权的registering过渡。不暗启其他角色，也不将queued ACK转换成accepted/ready。

**预算与失败：** 原T保持，组合过程最多45秒且受原T约束；每次提交/启动证据/worker验证/组合绑定均有独立短上限。若45秒相对预算不足以容纳现有RG1窗口则不进入登记，不给窗口续期。每一步检查owner/root/授权/状态和双时钟；等待socket完成chmod时不给查询，要求同一UID、同一inode及最终600权限。缺启动证据、错原生身份、未知ACK、旧登记/旧lease、根替换或竞争owner均停止后续提交；保留attempt/queueAcknowledged/bound事实和不确定性，不自动重发、不抢旧租约、不按名字stop/retire、不宣称回退成功。源代码不能替代真实systemd硬期限验收。

**新增验证：** `test/worker-native-startup.test.cjs` 13项与新fixture，使用真实固定Node入口子进程、私有Unix RPC、真实bootstrap登记回执；systemd/proc-cgroup均为注入替身。覆盖两种控制组视图、无默认执行器/伪造driver、旧ledger/lease、过期及过短窗口、仅排队无进程、已就绪后丢回复、guard提交失败、错worker PID/guard阶段、root替换、竞争owner及禁止重放。最初扩展12/13：故障注入早于entry接受，worker按规则拒绝启动；已把该用例调整为进程确实ready后再丢响应，产品校验未放宽，随后13/13通过。早期仅保留已审阅工具摘要；最终完整相关日志另存。

**最终相关验证与证据：**

| 实际验证 | 结果与范围 |
|---|---|
| 新增编排独立复测 | **13/13，exit0，12.782秒**；早期工具摘要，不冒充最终日志 |
| 六文件最终相关回归 | **97/97，exit0，126.036秒**；失败/取消/跳过均0，含13项新用例、RG1、组合绑定、worker readiness、旧launcher及部署检查；旧launcher含实际本机MCP沙箱/接续集成 |
| 源码与权限 | 相关回归前后摘要一致；新增模块/测试/fixture644、私有证据700/600 |
| 静态与差异 | `npm run check`、新测试/fixture `node --check`、最终 `git diff --check`均exit0 |
| 只读worker-plan | exit0；inspectionComplete=true、serviceActionsPerformed=false，新增nativeStartupCompositionPrototypeImplemented=true，但完整nativeStart/READY/runtimeMutation/deploymentReady仍false |
| 收尾 | MCP/daemon inactive、MainPID0，三lab unit未安装，v2列表/相关fixture为空；6793/18793/18794无监听，Linger=no，SoC33.307°C |

本轮没有重复全量：新增编排是独立代码注入路径，原A7、RG1、普通MCP/Jobs和工具实现未修改，相关依赖链已覆盖；716/716仍是上一轮全量基线，不能写成本轮729/729通过。没有真实unit或公网验收；只启动本次固定入口子进程，manager/proc-cgroup为替身。预检MemAvailable约6.73GiB、负载0.29/0.89/0.99；nice10串行，收尾可用内存约6.25GiB，未进行并发压测或硬件操作。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-native-startup.test.cjs test/worker-control-registration.test.cjs test/worker-control-pair.test.cjs test/worker-readiness.test.cjs test/worker-launch.test.cjs test/worker-deployment.test.cjs`。证据：`~/.local/state/localbridge-linux/development-checks/native-startup-8f22a3c0-fafa-4ed6-81c7-6a0901508e07/`，含最终相关原始日志/命令/时间/退出码、源码与权限快照、静态/语法、只读worker-plan及收尾；早期12/13故障注入问题仅保留工具摘要。未创建Git提交，既有工作树改动保留。


**下一项：** 先具体设计“登记后原owner/guard受限事件通道、事件与READY/许可的先后顺序、原owner退出及不确定租约处理”，形成协议和失败矩阵，再按边界本机开发。不能简单把starting/registering改成通用动作阶段或通过伪造admitted放开manager；需要新增操作/阶段例外时先评审。实际READY通知、MCP admission、生产Jobs路由和原生控制组维护尚未交付；真实unit/公网/自启仍另列具体执行单，不自动部署。

### C3-A18/RG1：一次性登记屏障实现（2026-10-27，仅本机）

**授权与实际范围：** owner已明确同意RG1“仅本机实现与回归”。新增显式 `registration-readonly-v1` 策略：固定请求记录version=3，同时沿用BR1绑定策略；默认v1/v2、普通MCP/Jobs、A7旧启动器不变。不提供CLI/环境变量/远程工具选择新模式。原生systemd/proc/cgroup继续注入替身；测试只启动自己的本机进程/私有Unix socket，没有启停真实unit/daemon、开放公网、改业务/QA/账号/linger或外部工程。

**根因与改法：** A17完成bind后原控制入口仍只认starting，因此进入registering时退出。新入口必须先由两个固定角色分别确认一次性登记暂停，原owner才能切到registering。期间info一律拒绝；真实进程内bootstrap许可仍由原owner持有，使用现有prepareBeforeAdmission、manager.finish与bootstrap.complete生成并复核真实回执。登记成功只恢复只读信息，不发送READY、不admit、不启动MCP监听。

**主要文件与决策：**

- `src/worker-registration-gate.cjs`：固定prepare-registration/finish-registration，校验原owner/授权/root、全部原三代及完整绑定身份、原请求/单次登记ID；同一共享截止最多15秒，并取原T、worker运行预算、controller运行预算及guard启动预算的最早值；保守地从原dispatch扣减，不额外增加启动宽限。单调与墙钟不回退；定时器独立收尾。暂停中的半写lease只允许继续拒绝响应，已解析外来/错误关联锁立即关闭，完成必须无锁且execution=complete。
- `src/worker-control-registration.cjs`：仅代码注入的显式协调器，真实原生driver品牌检查、三角色只读身份/激活核查→双方暂停→原子保存registering→真实许可与回执→双方finish→再次核验→共同只读提交→只读复核。共同窗口从第一个prepare之前起，不给后续角色/重试新预算；单请求仍有短超时。每角色prepared/finished保留false/true/unknown，响应丢失不重试、不抢锁、不猜测回退。
- 双方finish后仍拒绝查询，直到共同 `native-registration-commit.json` 完整原子发布；因此第二finish ACK丢失不会让第一角色先恢复。发布使用独占700 claim目录和600临时文件原子rename，失败保留claim防止重放；避免读到半写JSON或link期间的nlink=2。请求/提交/结果是少量私有协调证据，不是授权能力，也不是跨账号安全隔离。
- `src/worker-bootstrap.cjs`、`src/worker-instances.cjs`：只对新登记许可增加registrationId/permitId/launch/三代关联；关联对象也有进程内品牌、时限和一次消费约束，JSON克隆不能生成锁。普通execution/mutation锁格式保持；真正准备许可仍是WeakMap对象，不能序列化。新许可同时遵守共同墙钟/单调截止，不从发行时重新计满15秒。准备租约仍只读，不能停止角色；失败保留不确定lease。
- `src/worker-native-control.cjs`、`src/worker-submission.cjs`及绑定/观察模块：只为显式version=3增加拒绝响应视图和登记后只读核查。starting/registering只在新屏障契约内过渡，观察到回退即关闭；登记后进入admitting仍关闭。默认旧策略仍按原门禁退出，不把原生身份观察方法变成动作许可。
- `test/worker-control-registration.test.cjs`、`test/fixtures/worker-registration-owner.cjs`及已有fixture：真实三角色子进程/Unix RPC，复用真正prepareBeforeAdmission回执；新增独立原owner SIGKILL场景。观测到owner死亡后两个暂停控制进程关闭，worker仍按原截止运行；不能把这一点冒充已清理整个真实控制组。deployment检查器只增加“登记屏障原型已实现”字段，完整nativeStart、READY、runtimeMutation、deploymentReady保持false。

**回归范围：** 正常v1/v2控制组替身链、旧模式拒绝、丢失第二prepare/finish ACK、伪造receipt与重复协调器、真实准备关联/JSON克隆拒绝、外来execution/错误ID/mutation锁、空半写锁、独立短截止/超过15秒拒绝、错误nonce、原生身份替换、owner/授权/root/绑定/proof/admitting变化、并发claim、准备租约stop拒绝、墙钟回退及真实owner SIGKILL。最终测试结果和证据见下表。

**最终验证：**

| 实际验证 | 结果与范围 |
|---|---|
| 修正前相关回归（过程证据） | 139/139、169.734秒；随后补齐三角色较短预算，不作为最终源码全量依据 |
| 预算补齐后的相关回归 | 140/142、229.896秒；2项失败源于测试夹具直接修改冻结策略对象，已改为复制对象，未放宽产品校验 |
| 预算边界修复复测 | **3/3，8.231秒，exit0**，分别核对worker/controller/guard原预算，不计入额外启动宽限 |
| 最终全量串行 | **716/716，780.554秒，exit0**；失败/取消/跳过均0，包含新增28项登记回归与前置3项 |
| 源码/权限 | budget复测与最终full的源码一致，各轮前后源码及权限不变；新模块/测试/fixture644，私有证据700/600 |
| 静态/语法/差异 | `npm run check`、新增测试及fixture语法、最终`git diff --check`均exit0 |
| 实机只读 `scripts/lb worker-plan` | exit0；inspectionComplete=true、serviceActionsPerformed=false；新登记屏障仅本机原型，nativeStart/READY/runtimeMutation/deploymentReady仍false |
| 实机只读收尾 | MCP/daemon inactive、MainPID0；三lab unit未安装、v2列表/相关fixture为空；6793/18793/18794无监听，Linger=no |

复现：`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。预算复测：`nice -n 10 node --test --test-concurrency=1 --test-name-pattern='shorter original grant' test/worker-control-registration.test.cjs`。均为LocalBridge本机测试，使用实际子进程/私有Unix RPC及注入systemd/proc-cgroup；不是真实unit或公网验收。nice10串行，未新增依赖、Git提交或外部工程改动。

最终证据：`~/.local/state/localbridge-linux/development-checks/registration-final-a190a796-ada9-483f-8038-42e4bb0eb88e/`，含140/142失败原始日志、修复后budget/full完整日志与命令/时间/退出码、源码/权限快照、静态检查、只读worker-plan和收尾。此前`registration-barrier-3f5f2e59-42d5-463c-88ed-fa9f92766684/`的full只记录489项通过、无结束记录，原因未确认，明确列为中断且不算通过；早期2/2、43/43、4/4仅保留工具摘要。

**当前边界与下一项：** 这里的15秒只限制私有登记握手，不是公网试验或Coding命令的时长，也不续期原T。成功返回registrationVerified仅代表本次登记/身份快照；不保证未来持续健康或原子stop。下一项应接显式原生启动编排：分配三代→worker提交/发现/bind→两个控制进程分别提交/发现→组合bind→本次登记；queued不能冒充accepted。先明确每阶段attempt、身份核查与部分失败，保持A7兼容，返回登记但未admit；再推进原owner/guard受限事件、一次READY及正式后端验收。真实维护和公网另行执行单，不因本机原型完成而自动部署。

### C3-A18前置核查：注册过渡与组合边界回归（2026-10-27，仅本机）

**前置核查当时（历史记录）：** 完整追踪A7启动器、A8进程内bootstrap许可、A16私有入口及A17组合绑定。新增 `test/worker-registration-boundary.test.cjs` 三项组合回归；未修改运行时授权、默认启动器或入口阶段门禁。当时注册屏障尚待评审；owner随后批准仅本机实现，当前交付与验证见上节。

**确认的根因：** A17只解决starting期间的两次bind共享锁。原启动器按worker→guard→controller逐个start/bind/ready，而原生组合需要两个控制进程先启动再共同bind，不能直接替换driver.start。更后面的登记还会改变launch-status到registering；私有入口仍只接受原starting快照，所以两个进程退出。真实本机子进程退出后，注入原生身份检查拒绝准备acquire，留下execution租约和active账本，符合当前保留不确定状态的规则。不能把这种结果描述为已登记、已清理或已回退。

最初探索用例曾假设原生prepare仍可成功，实际3项中2通过/1失败（ACQUIRE_UNVERIFIED）。据此把最终用例改为先核对自己两个子进程确实退出、再验证prepare失败及租约保留，并非修改产品绕过错误。另一个只读租约测试明确使用注入存活观察，单独核对禁止stop的协议，不将其冒充仍存活的原生控制进程。

**C3-A18-RG1原评审方案（历史；owner已批准，实现见上节）：**

完整7项执行单集中保存在 `docs/DUAL_AGENT_REVIEW_2026-10-15.md` 的同名C3-A18/RG1节，避免两处独立维护协议细节。本计划保留实施顺序和验收门槛：

- 显式新策略，固定原owner/完整三代身份/授权/root/原T；旧模式不变。原生启动必须显式分别提交两角色，不能借一个start暗启另一角色；RG1先处理已启动且绑定的fixture，不冒充完整启动器。
- 新增独立一次性prepare-registration/finish-registration，双方暂停后才切registering。共同窗口最多15秒，取原T/原activation/bootstrap预算中的最早截止；不复用或续期1500ms绑定屏障。暂停不给info或任何操作权限。
- 真正bootstrap能力只在原owner内存；准备租约新增本次登记关联仅经真实permit路径生成，不能把JSON或任意execution租约当授权。半写/账本更新只在拒绝响应期间有界等待，外来锁拒绝；finish必须无锁且完整回执/原身份复核通过。
- 成功只恢复“登记完成但未放行”的只读信息，launch保持registering；READY、admission、MCP放行仍false。失败/失联/超时保留已知与未知事实，不重跑、不抢锁、不按名字停止。真实清理/硬期限未验证，不能宣称完整回退。
- 获批后仅本机新模式/固定请求/协调器与故障矩阵；不触及真实unit、公网、业务/QA/账号/linger。READY/事件清理/正式Jobs切换仍分开推进。

**本轮完成记录：**

| 实际验证 | 结果与证据边界 |
|---|---|
| 新增组合边界独立回归 | **3/3，exit0，6.493秒**；实际本机三进程/私有Unix RPC，systemd/proc-cgroup为注入观察 |
| 四文件相关回归 | **55/55，exit0，50.933秒**；失败/取消/跳过均0，覆盖新增组合、A17组合绑定、bootstrap/owner/guard及旧启动编排 |
| 代码与权限快照 | 相关回归前后均一致；新增测试644，私有证据700/600 |
| 静态/新增测试语法/差异 | `npm run check`、`node --check test/worker-registration-boundary.test.cjs`、`git diff --check`均exit0 |
| 只读收尾 | MCP/daemon均inactive、MainPID0；三lab unit未安装、v2 unit/临时fixture为空；6793/18793/18794无监听、Linger=no、SoC33.307°C |

复现命令：`nice -n 10 node --test --test-concurrency=1 test/worker-registration-boundary.test.cjs test/worker-control-pair.test.cjs test/worker-staged.test.cjs test/worker-launch.test.cjs`。本轮仅新增测试与文档，运行时未改，故未重复约10分钟的全量；685/685仍仅为A17历史记录，不宣称新增后全量688/688通过。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-review-82ed789a-476c-45ee-bb81-9ff1aa4f3af3/`，含初次探索失败摘要、targeted原始输出/命令/时间/退出码、源码/权限快照、checks/static/syntax/diff及postcheck.json。初次探索完整终端输出未另存，明确只保留摘要；最终55项有完整原始日志。未新增依赖、Git提交、真实systemd动作或公网测试。这份前置核查记录当时尚未实现RG1；之后的批准、实现与最终验证见上节。

**前置核查结束时的下一项（历史）：** 当时需先确认RG1例外；owner已随后明确批准仅本机实现与回归，当前实施结果见上节。普通MCP命令跨服务重启保活仍未正式接入。

### C3-A17：注册前多角色绑定组合核查与修复（2026-10-27，仅本机）

**本轮选择：** 原下一项是registering过渡契约。源码核查与真实三进程组合发现前置缺口：单角色BR1-B屏障成功后已消耗一次性暂停；另一个角色后续bind的共享mutation lease仍可能关闭先绑定入口。先修正同一scope的编排顺序，再讨论注册阶段，避免“单工具正常、完整任务失败”。本轮仅复用已批准BR1/BR1-B规则，没有增加私有请求、延长1500ms、扩大阶段/操作权限或改默认模式。

**实际实现：**

- 新增`src/worker-control-pair.cjs`，只接受真实品牌registry/native driver，没有CLI、MCP工具或生产选项。固定controller/guard两角色，要求同一原owner、launch/status/context、显式v2策略、两个reserved代号及已登记bound worker。worker条件仅是绑定前置，组合成功不是持续worker健康或完整系统就绪证明。
- 使用内部A15原生/私有观测，固定600 socket的dev/ino及原请求/进程/角色/截止/未放行信息；两个入口均ACK原一次性屏障后，才依次bindcontroller/guard；最后一个mutation结束后才分别finish，防止先恢复的入口遇到后续变更锁。复核两个原生身份、A11controller运行/guard待命阶段、私有绑定摘要和原scope。不消费bootstrap permit或提前获取执行租约。
- 全局逻辑预算5000ms；进入屏障后采用两个入口最早截止与客户端保守单调1500ms的更早者，所有后续bind/finish共用该边界，不能每角色重新获得1500ms。结束屏障后只做有界只读核验，原T不变。两份ACK有任一缺失就不开始bind。
- 独占600组事务登记避免竞争；部分成功或未知/晚响应逐角色保留bound/unknown，结果controlsBoundVerified=false，不宣称原子事务、不undo/retire、不按名字stop、不重放。未恢复的屏障按原截止自行关闭；已恢复入口仍只读，不代表整组获准。单角色API和v1默认保持，但完整两角色启动应采用组协调器，不能把两次单角色bind串成完整启动链。
- 新增三进程共享scope的fixture：先预分配全部代号、固定launch-status.generations，再验证/绑定worker，然后启动两个真实私有入口；systemctl/proc控制组和manager时序仍为替身。没有创建真实unit、开放公网、改业务/QA/外部工程/账号/linger或普通Jobs。

**新增回归11项：** 300ms原owner mutation锁复现先绑定角色关闭；v1/v2组三进程存活且原worker RPC可用；guard坏阶段前置拒绝；第二个bind失败/迟到；绑定中原生Invocation更换或原guard退出；竞争协调器只执行两次绑定；worker未绑定/伪造driver拒绝；手动改registering仍关闭两个入口。成功后全部三角色bound，但launch仍starting、无lease，普通manager.acquire拒绝STARTUP_INCOMPLETE，READY/admission/部署均false。

**最终验证：** 首轮复现1/1、正向组合3/3、扩展10/10为已审阅工具摘要；全部最终场景保存在下述日志，manager/cgroup替身没有计为原生unit或公网验收。

| 实际验证 | 结果与边界 |
|---|---|
| 四文件针对性 | **74/74，117.228秒，exit0**；失败/取消/跳过均0，包含新11项与单角色/原生观察/入口回归 |
| 全量串行 | **685/685，579.924秒，exit0**；失败/取消/跳过均0，覆盖A16分类加固后的674项及新增11项 |
| 源码/权限 | targeted/full前后与两轮之间一致，最终当前源码相符；新增模块/测试/fixture644，私有证据700/600 |
| `npm run check`、新测试/两fixture语法、最终diff | **exit0** |
| 实机只读`scripts/lb worker-plan` | **exit0**，inspectionComplete=true、serviceActionsPerformed=false、deploymentReady=false；只增加control pair原型标记，完整nativeStart/READY/runtimeMutation保持false |
| 实机只读收尾 | MCP/daemon inactive/MainPID0，3个lab单元未安装；v2列表/相关fixture为空，6793/18793/18794无监听，Linger=no |

证据：`~/.local/state/localbridge-linux/development-checks/control-pair-df383dd1-6e22-4c1f-a37f-2defe9b7296a/`，含targeted/full原始日志、命令/时间/退出码、源码与权限快照、static/语法/worker-plan/diff-check、postcheck.json与summary.json。预检负载0.23/0.40/0.20、MemAvailable约6.78GiB，nice10串行；收尾SoC34.230°C、可用内存约6.07GiB。未新增依赖、Git提交、真实unit/公网动作或外部工程改动。guard退出用例仅SIGTERM本次fixture子进程；不会控制真实服务。原生manager、控制组、硬期限和sd_notify仍未实测，普通MCP/Jobs未接入该原型。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-control-pair.test.cjs test/worker-control-binding.test.cjs test/worker-control-observation.test.cjs test/worker-native-control.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

**注册阶段核查与下一项契约：**

1. 现有createBootstrapScope/permit是原owner进程内的WeakMap对象能力，要求三角色bound及registering；prepareBeforeAdmission使用受限的只读准备租约。不能将普通JSON凭证或组结果文件当作该能力，不能把permit通过RPC序列化后假定等价。
2. 当前私有入口固定starting及原status，改registering会关闭；登记期间的准备租约与状态变化也会触发旧门禁。不能简单把scope.phase改成集合或容忍任意execution lease；BR1-B的一次性绑定暂停已消费，不能重用或延长为注册窗口。
3. 现有createInstanceLauncher按角色逐个start后立即bind/ready，与两个入口先启动再组合绑定的顺序不同。不能在某个单角色driver.start里偷偷预启另一个角色，必须明确记录各角色attempt、group绑定及部分启动失败的接线/回退契约；本轮不改旧launcher，也不把组辅助方法当作可直接替换的native start driver。
4. 下一项先形成显式选择的注册过渡执行单：固定原owner/launch、完整三角色代号/原生身份及原T，清楚区分“登记中的拒绝响应”“登记完成但未放行”和admission；明确原owner进程内permit的消费/回执复核责任、登记准备租约的核验、单次窗口/最迟截止以及崩溃/未知回执的处理。需要扩大阶段或操作例外时先按具体方案评审，再落代码；本轮未改变这些门禁。

后续仍需guard与原owner受限事件/清理通道、实际主进程一次READY/manager接收、owner外层期限、完整native driver与正式Jobs接入。当前普通MCP命令跨服务重启保活未正式落地；真实unit维护/公网按具体执行单单独授权。

### C3-A16：BR1与BR1-B绑定屏障实现（2026-10-27，仅本机）

**授权与状态：** owner分别批准BR1“显式绑定后只读”和BR1-B“私有绑定屏障”，范围均仅本机实现/回归。本轮两部分本机实现与回归已完成；全量673/673通过，随后锁分类加固的最终源码针对性51/51通过，详细顺序及限制如下。下方BR1草稿与BR1-B待评审段保留为当时历史，不代表仍待同一授权。未启停真实unit/daemon、公网、普通Jobs或业务/QA/外部工程/账号/linger。

**实际实现与兼容边界：**

- `src/worker-native-control.cjs`新增本机提交器显式bindingPolicy=pinned-readonly-v1，对应严格v2私有请求。默认仍写原v1请求，v1固定入口GET-only、绑定后关闭行为保持。非法版本/策略/额外字段拒绝；原scope、权限、owner和原截止不变，没有新增MCP工具或普通lb开关。
- v2仅在starting阶段接受reserved→自身原PID/boot/start的bound，固定完整原生observed身份；退回reserved、retired、换PID/start/Invocation/group或原代/配置/root/owner/status变化关闭自己的入口。原Bearer认证/600 Unix socket保持，v2 GET /info增加bindingState/固定字段身份摘要，不输出凭据；始终不放行MCP、命令、READY或admission。
- 新增`src/worker-control-binding.cjs`本机协调器：内部A15原生与私有双重观测，不接受外部JSON为证明；独占600文件登记、单次bind后复核原生inspect/A11阶段与期限/RPC绑定摘要及原scope。结果只表示identityBoundVerified，不是readiness；绑定后失败保留bound/unverified，未取得初始身份或绑定回执不确定时为unknown。不自动重试、退回reserved、重跑任务或按裸名stop。
- 修复经实际失败确认的锁竞态：registry.bind内部的mutation lease可能与入口100ms轮询相撞。BR1-B仅v2增加固定私有Bearer POST /prepare-binding与/finish-binding；prepare核对原scope无锁、原请求/代号及自身预期身份，进程内原子进入一次性paused并返回nonce，避免文件半写入通知。暂停期间普通GET /info拒绝，只有原nonce、锁已释放、绑定完整身份与原scope一致，才恢复只读查询。
- 屏障最多1500ms且取原截止/controller较短提交期限的更早者；独立定时器和前后双时钟核验兜底，不能重复prepare、延期或在过期后finish。暂停中的拒绝响应专用scope视图只供轮询检查，普通helper/提交/claim/manager仍拒绝租约；执行租约、其他owner锁、授权/owner/root/阶段或身份变化关闭。暂时半写入/不可解析锁只可在已确认的暂停窗口内保持拒绝响应，finish只要文件仍存在便拒绝，含空文件或JSON null；不会将不确定锁当作授权。
- 整体逻辑预算5000ms、普通步骤1000ms、bind最多1500ms；晚ACK不继续finish、保留unknown，入口暂停到期关闭，后续即使ledger晚绑定也不伪称已恢复。只新增少量私有记录，不复制工程。private POST是本机协调协议，不是远程操作工具；沿用同UID协作边界，不声称对同账号/root强隔离。

**验证进展与证据边界：** 首批v1/v2基本链7/7通过，扩展50项出现1次失败、随后21项3次失败；保存草稿22项原始日志为18通过/4失败，并用“原owner mutation锁300ms”确定复现入口关闭。均发生在绑定准备/后核验，不冒称安全失败回退。BR1-B完成后22/22及三文件43/43通过；独立定时器与故障矩阵补齐后结果如下。

| 实际验证顺序 | 结果与覆盖边界 |
|---|---|
| 初轮三文件针对性 | **50/50，63.282秒，exit0**；失败/取消/跳过0 |
| 全量串行 | **673/673，619.989秒，exit0**；失败/取消/跳过0，包含A15的636项、前置门禁2项和当时新增绑定35项 |
| 收尾分类加固的修改前复现 | **1项失败，exit1**，原始classification-red.log；JSON可伪造普通对象解析标记，使执行锁未及时关闭，但暂停期间始终无状态查询或操作权限 |
| 最终源码三文件针对性 | **51/51，66.145秒，exit0**；新增标记伪造用例通过，含最终绑定/门禁/worker提交回归，失败/取消/跳过0 |
| 最终静态、测试语法、只读worker-plan及diff | **exit0**；worker-plan inspectionComplete=true、serviceActionsPerformed=false、deploymentReady=false，仅本机绑定/屏障原型标记true |
| 实机只读收尾 | MCP/daemon inactive/MainPID0；3个lab单元未安装，v2列表/相关fixture为空，6793/18793/18794无监听，Linger=no |

**测试源码边界：** 初轮targeted/full前后及两轮之间源码/权限一致。全量之后只收紧了两个模块中的内部锁分类标记（改为JSON无法伪造的Symbol）并新增一项回归，默认路径/协议/时限未扩大；final回归前后与最终当前源码一致。未重复运行新增用例后的674项全量，因此不宣称最终全量674/674已通过。锁存在时finish仍拒绝，分类收紧只让伪造的执行锁更早关闭。

最终证据：`~/.local/state/localbridge-linux/development-checks/binding-barrier-0663e6ee-bbc1-499c-9e44-bb2fafe4283e/`，含targeted/full/final原始日志、退出码/时间、源码与权限快照、classification-red.log、final-static/语法/worker-plan/diff、postcheck.json、summary.json和最后文档摘要。新源/测试644，私有目录700/文件600。预检负载0.65/0.52/0.68、MemAvailable约6.69GiB；nice10串行，收尾SoC33.307°C、可用内存约6.73GiB。未安装依赖、复制工程、Git提交或真实unit/公网验收。此前失败日志保留在`development-checks/pinned-binding-c32b5879-ead9-4e6e-ac68-2c8eb60c751e/draft.log`，不以重跑掩盖问题。

新增测试覆盖两角色×v1/v2控制组、默认模式与未确认策略、完整固定身份/阶段/权限/root/owner/锁变化、绑定后RPC失败、未知/晚绑定回执、暂停时拒绝查询、部分锁、释放后恢复、nonce重复/错误、暂停绝对到期/晚finish、锁未释放/执行锁/空或null锁/其他owner锁/身份替换/撤权、旧模式不暴露POST及错误凭据不触发暂停。保留旧门禁两项回归；真实子进程/Unix HTTP与worker RPC为本机集成，systemctl/proc控制组/manager时序由替身提供，无真实unit、sd_notify或公网新证据。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-control-binding.test.cjs test/worker-control-binding-review.test.cjs test/worker-submission.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

**下一项：** 先形成registering阶段的具体授权/只读状态与固定代过渡契约，连接controller/guard在绑定后的生命周期登记；普通租约/admission仍禁止提前使用。随后补guard与原owner受限事件/清理通道、实际主进程一次READY与manager接收证据、owner外层期限和下一代编排。若涉及扩大阶段/操作权限，先形成具体评审；当前不直接扩展starting门禁。完整nativeStart、nativeReadyNotification、runtimeMutation、deploymentReady仍false，普通MCP命令跨服务重启保活仍未正式接入；真实unit维护/公网另列执行单。

### C3-A16/BR1 草稿阻断与BR1-B原评审（历史，BR1-B现已批准）

Owner已明确同意BR1仅本机实现与回归。本轮已实现显式v2/pinned-readonly-v1请求、严格原身份固定、可选bound只读检查及一次绑定协调器草稿，v1行为保持。新增`src/worker-control-binding.cjs`；默认旧请求仍在绑定后关闭，没有普通MCP/Jobs接入、READY、真实unit或公网动作。**本轮原型尚未验收通过，不标记绑定功能完成。**

**已实现：** v2仅通过本机提交器显式选定，严格请求版本/键集合与策略校验；原固定入口/argv/权限/截止不变。入口仅在starting中接受自身PID/boot/start的reserved→bound，固定完整observed身份，变化/退回/retired拒绝；v2 GET /info增加绑定状态与规范化身份摘要。协调器内部调用A15观测并再次核查原scope/socket，独占600登记、单次bind、绑定后原生inspect/A11/RPC及scope复核；超时后保留unknown，绑定后失败保留bound/unverified，不重试或回退。无法取得初始身份时也明确unknown，不冒称未绑定。

**实际发现的阻断：** 首批两角色×两控制组及旧模式7/7通过，但扩展矩阵50项出现1次准备绑定失败，随后21项出现3次post-bind/unverified。定位到`Registry.mutate()`调用`lock('mutation')`，创建普通lease.json；暂存入口100ms检查中的nativeLaunchScope拒绝任何租约，因此自己的正确bind有概率触发自己的关闭。新增确定性场景：仅由原owner持有mutation锁300ms，v2入口也关闭；解锁后不会自行恢复。这是未完成的绑定协调契约，不是通过重跑可证明消失的问题。已有失败仍保留，不把早期成功算作完整通过。

**当前验证记录：** 草稿/默认回归及静态/收尾结果待补；没有为此扩大期限、关闭租约校验或自动重新启动进程。worker-plan将nativeControlPinnedBindingPrototypeImplemented置false，并报告LOCAL_DRAFT_MUTATION_RACE_UNRESOLVED，完整启动/READY/部署标记仍false。

**BR1-B具体补充方案（待owner确认后实施）：**

- 仅对显式v2增加两个固定的私有、Bearer验证的绑定屏障请求：prepare-binding和finish-binding；不接收命令、任意路径/单元或操作选择，不注册MCP工具。v1保持GET-only和绑定后关闭。
- prepare要求当前无租约、原owner/scope/原代/授权/根/截止有效，预期绑定身份必须属于自身原PID/boot/start；一次性nonce绑定原请求与身份摘要。入口进程内原子进入paused，不依赖有部分写入窗口的文件通知；ACK后原owner才可调用普通registry.bind。每实例仅一次准备，暂停最多1500ms且不超过原截止，不重建时钟或重试窗口。
- paused期间所有普通状态查询拒绝，不提供MCP、命令、READY或admission；它仅避免将本次变更锁误当作需要立即销毁入口的事件。暂停时仍检查原授权、owner、根、阶段和原截止；发现执行租约/权限或身份变化立即关闭。暂时无法解析的锁只允许保持拒绝响应至暂停截止，不能视为有权限。**这会改变暂停期间“不确定租约立即关闭”的现有退出语义，故需追加评审。**
- finish必须携带原nonce，在暂停截止前确认锁已释放、原scope有效、ledger已绑定原预期完整身份，然后固定该身份恢复只读查询。锁未释放、未知绑定、身份不符或超时均关闭自己入口；不退回reserved、不按名字stop、不重跑命令，保留bound/unknown证据。暂停到期自动关闭，不自动恢复，晚finish无效。普通manager和全局lease规则不变。
- 协调器预算仍整体5000ms、每次普通请求1000ms、绑定及屏障绝对窗口最多1500ms；prepare/finish只限当前本机原型与替身/私有RPC验证，不启停真实unit、公网、业务/QA/账号/linger。需要新增prepare/finish/到期/未知锁/原owner消失/原nonce重复/身份替换及旧模式回归。私有凭据仍在原目录，沿用同UID协作约束，不宣称peer PID的内核认证或强隔离。

BR1-B未确认前不新增屏障接口、不容忍未知租约继续查询、不将草稿接入普通服务。下一步仅在确认后实现并验证该协议，再继续READY/事件和正式后端。

### P2-C3-A16：BR1原评审方案与门禁回归（BR1已批准，以下为批准前记录）

**本轮执行状态：** 已核查并准备具体过渡方案、补充现有门禁的真实子进程回归；没有修改运行时门禁或实现绑定协调器。A15要求“任何阶段例外须按具体方案评审”，owner也要求安全机制/重大生命周期变更先讨论，因此本轮先完成可复查结果，再请求批准接入。不是已完成绑定后核验。

**根因与现状：** `nativeLaunchScope`默认只接受reserved；`startNativeControl.check`还要求当前scope与进入时scope全等。仅在外层传allowBound无法解决：entry.state/observed改变仍会触发关闭。若直接删全等或统一扩大phase集合，会使身份换代或注册/放行阶段悄然进入暂存入口。当前bind只登记身份，不代表准许运行，不能把关闭误报为回退成功。

**拟议方案BR1（仅本机代码与替身回归，需确认）：**

1. **默认兼容与显式选择。** 保留当前v1请求和固定入口行为。仅由本机、显式注入command的提交器选择新的私有v2请求形状（固定bindingPolicy=pinned-readonly-v1），仍使用原固定程序/角色/私有目录argv。新请求严格校验与独占600记录、原请求摘要关联；未知版本/策略拒绝。无远程开关、MCP工具或用户配置迁移。
2. **唯一允许过渡。** 新模式仅接受starting阶段中的reserved→bound。owner、launch/status、代号/单元、workspace/runtime/授权/原截止和根inode保持；bound.observed必须匹配进入记录及当前进程自身的PID/boot/start。首次接受后在进程内固定完整observed身份，后续任一字段改变、退回reserved或retired均关闭自己入口。GET /info在新模式附加bindingState和规范化身份摘要供原owner核对，不返回原凭据或配置正文。v1不增加例外。
3. **先观测再绑定再复核。** 新本机协调器内部执行A15原生/私有双次观测，不接受调用方JSON作为绑定证明；核对原scope及socket后仅bind原代。绑定后重新核实原生身份、A11期限/角色阶段、私有进程自报的bound身份摘要及原scope。guard仍为activating/start，不发送READY；controller仍禁止MCP/命令/放行。
4. **失败与不确定性。** 一次事务独占私有记录，每步1000ms、bind最多1500ms、整体逻辑预算5000ms；超时/晚响应不自动继续或重试。绑定后失败保留bound/unverified，未知绑定回执保留unknown，禁止伪称回退、退回reserved或按裸名stop。原到期/撤权/owner变化/未知租约关闭规则保持，不重置时钟或期限。
5. **范围与未授权内容。** 只实现本机原型、注入manager/proc/cgroup和本次真实Node私有RPC测试，不创建/启停真实unit、不开放公网或改业务/QA/账号/linger。即使成功，controllerAdmitted/readyNotificationSent/deploymentReady仍false；不进入registering/admitting、不接guard事件/清理、不接普通Jobs。私有记录少量700/600，不复制工程；沿用同UID协作边界，不声称强隔离。

**接入前后回归要求：** 保留本轮v1绑定即关闭的两角色回归；新模式覆盖原生观测→bind→自报身份一致、换PID/start/Invocation/cgroup/代号/原owner/根/授权/状态拒绝、bound→reserved/retired拒绝、配置未选择仍关闭、晚ACK/未知绑定不重试及guard不提前READY。只有本机回归通过才考虑后续角色注册/事件/admission；真实unit维护另列执行单。

**已执行验证：** 新增`test/worker-control-binding-review.test.cjs`两项，真实独立controller/guard及私有GET /info，先取得A15快照，再在本次临时registry中绑定正确自身身份；验证旧门禁拒绝、自己的socket关闭、原bound记录保留、launch仍starting/无租约、worker RPC继续可用。原生show/cgroup由替身提供，无真实unit动作。三文件针对性 **29/29通过，31.840秒，exit0**，失败/取消/跳过均0；源码/权限前后摘要一致。`npm run check`、新增测试语法和最终`git diff --check`均exit0。与A15最终摘要比较，src/scripts/package及单元模板运行时代码未改变；本轮仅新增回归和更新文档，因此未重复全量，636/636仅为A15历史基线，不宣称本轮638项已跑。

只读收尾：MCP/daemon inactive/MainPID0，3个lab单元未安装，v2列表/相关端口/临时fixture为空，Linger=no；没有真实unit或公网动作。证据为`~/.local/state/localbridge-linux/development-checks/binding-review-17b583d5-088a-489a-be55-6c8b3d3941ca/`，含targeted原始日志/退出码/时间、源码与权限快照、static/语法/postcheck/diff-check、summary.json，目录700/文件600。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-control-binding-review.test.cjs test/worker-control-observation.test.cjs test/worker-native-control.test.cjs`。

**下一步门槛：** owner确认BR1后再实现新模式及绑定协调器；确认前保持当前运行时与v1关闭语义。未确认不自动启动真实服务或改门禁。

### P2-C3-A15：controller/guard身份发现与只读阶段核验（2026-10-27，仅本机原型）

**完成范围：** 承接A14，新增角色限定的`discoverControl`和`src/worker-control-observation.cjs`，把controller/guard的原生身份、私有GET /info及原截止阶段关联起来。结果是reserved阶段的当次只读快照，不bind、不发READY、不取执行租约、不admit或stop。未安装/启停真实单元、公网或daemon，不改业务/QA、普通Jobs、外部工程、账号/linger。

**核查与实际修改：**

- 核查发现A14暂存进程只在starting/reserved下提供状态；若现在直接bind，它会拒绝原状态继续查询并关闭。当前先完成只读身份/阶段证明，不为凑齐就绪流程而放宽入口门禁。绑定后如何继续核验、何时进入registering/admitting仍需显式过渡契约。
- `src/worker-native-control.cjs`抽出原请求验证供入口/发现共用；新增`inspectNativeControlStart`，只允许原owner当前进程，核对原boot/UID/PID/start、根inode、授权、原代/请求摘要、完整queued结果与进入记录、实际进程存活及原双时钟。未来派发时间拒绝；未知结果/租约、已bound代号和变化状态仍拒绝。未给普通submit/claim增加例外。
- `src/worker-systemd.cjs`新增默认关闭的`discoverControl(role)`，只接收controller/guard及本scope生成名。双次读取固定unit属性与真实形状proc/cgroup，核对MainPID/InvocationID/UID/start、独立组、成员、固定类型/通知范围、精确RuntimeMax/TimeoutStart、原私有scope前后一致。仅查询show，无启动/停止动作；旧inspect仍要求bound。
- controller严格要求exec/none、active/running；guard严格要求notify/main、activating/start且ActiveEnter=0。用A11原wall/monotonic锚点核对观测时间与原截止，按角色保存verifier，时钟回退后拒绝后续观测而不重新锚定。此阶段不接受guard已运行或提前ActiveEnter。
- 新观察器先发现，再用原Bearer读取固定600 Unix socket的GET /info，核对原角色/launch/代号/请求摘要/实际进程/runtime/截止与未放行/未通知标记；固定socket dev/ino，返回后再次发现并复核scope/socket。默认HTTP限1000ms和4096字节，单步1000ms/整体逻辑预算5000ms；并发观察拒绝，迟到响应不能启动绑定或后续阶段。仅输出白名单结果和失败阶段，不转发token、原始RPC或异常。
- 成功为identityVerified/phaseVerified=true，snapshotOnly=true；bound/readinessVerified/readyNotificationSent/controllerAdmitted/deploymentReady全部false。允许重新发起只读观察，不持久堆积快照或复制工程。worker-plan仅新增control discovery/observation原型标记，完整nativeStart/READY/runtimeMutation/deploymentReady保持false，普通MCP工具与用户命令不变。

**初学者说明：** 这一步是在比对三份“身份证”：启动时的私有登记、Linux进程/单元身份、进程自己返回的身份。三份匹配还需确认controller已运行、guard仍等待READY；它只证明当次看到的状态，尚未授予进程新的操作能力，也不代表已经完成跨服务重启保活。

**新增验证：** 16项，使用真实独立worker/controller/guard子进程和真实Unix HTTP；systemctl属性、manager时间戳和v1/v2控制组由注入替身提供。覆盖两角色×两控制组、默认关闭/伪造driver、PID/运行预算/启动预算变化、提前READY阶段、RPC错误角色/runtime/放行声明、发现中换代或状态变化、未知提交、过宽socket在送凭据前拒绝、迟到响应/并发以及时钟回退后持续拒绝。首批13/13、补齐后16/16通过，工具摘要已审阅；全部最终用例亦保存在下述原始日志中。

| 最终验证 | 实际结果与边界 |
|---|---|
| 四文件针对性回归 | **71/71，50.439秒，exit0**；失败/取消/跳过0，包含新增16项及原入口/worker就绪/原生适配回归 |
| 全量串行回归 | **636/636，560.752秒，exit0**；失败/取消/跳过0，包含原620项和新增16项 |
| 源码/权限摘要 | targeted/full前后及两轮之间一致，最终当前源码相符；新增模块/测试/fixture644，私有证据700/600 |
| `npm run check`、新增测试及fixture语法、最终`git diff --check` | **exit0** |
| 实机只读`scripts/lb worker-plan` | **exit0**；inspectionComplete=true、serviceActionsPerformed=false、deploymentReady=false；新增discovery/observation仅原型标记true |
| 实机只读收尾 | MCP/daemon inactive/MainPID0，3个lab单元未安装；v2列表/临时fixture为空，6793/18793/18794无监听，Linger=no |

私有证据：`~/.local/state/localbridge-linux/development-checks/control-observation-70e9cdc2-45e4-4ea9-8295-fc744e7eb316/`，含targeted/full原始日志、命令/时间/退出码、源码及权限前后摘要、static/测试语法/fixture语法/worker-plan/diff-check、postcheck.json与summary.json。预检负载1.41/0.80/0.32、MemAvailable约6.70GiB；nice10串行，收尾SoC34.230°C、可用内存约6.74GiB。无本轮测试失败、Git提交、依赖安装或真实unit/网络配置修改。真实私有HTTP与本机进程是集成证据，manager时序与控制组为替身；未执行新公网MCP/网页、sd_notify或真实manager硬期限验收，不能以本轮结果宣称正式保活落地。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-control-observation.test.cjs test/worker-native-control.test.cjs test/worker-readiness.test.cjs test/worker-systemd.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

**剩余与下一项：** 先明确并实现“绑定固定代后仍可只读核验、但继续禁止操作/放行”的入口过渡，确保绑定对象必须是自身原PID/boot/start且scope/原截止/授权不变；任何阶段例外须按具体方案评审，不直接放宽starting门禁。随后接guard与原owner的受限事件/清理通道、controller admission、实际主进程一次READY及manager接收证据、owner外层期限和下一代启动编排。完整native driver及正式Jobs接入仍未完成，真实unit维护与公网验收仍需独立执行单。权限模型继续是同UID协作约束，无跨账号或内核强隔离新证据；当次快照不能作为持续健康或原子停止证明。

### P2-C3-A14：controller/guard固定受限提交与私有暂存入口（2026-10-26，仅本机原型）

**完成范围：** 承接A13，补齐controller/guard的固定启动提交、一次性私有进入记录和可查询的未放行状态入口。新增`src/worker-native-control.cjs`，不把暂存入口冒充实际MCP controller或可执行清理的guard。无真实systemd-run、单元安装/启停、公网、普通Jobs切换、业务/QA/外部工程/账号/linger修改。

**实现与技术决策：**

- 提交必须显式注入command并选定controller或guard，没有真实执行默认值；拒绝root/非Linux、任意角色/单元/程序/额外属性、已中止请求、活动/未知租约和变化的根/授权/owner。`worker-submission.cjs`将原只读scope复用为角色限定的本机辅助方法，worker原默认与reserved门禁保持。
- 固定`systemd-run --user --no-block`、生成单元名、Node和内部入口，argv只含固定角色与私有目录。原owner须当前提交进程，原boot/PID/start/UID、launch、代号、根inode、授权摘要和starting阶段持续匹配。固定control-group、无重启、0077/NoNewPrivileges、PATH/用户bus，清除Node/LD/Bash启动环境注入项；不把token或任意命令放argv/回执。权限模型沿用同UID协作边界，未建立跨账号或内核身份隔离；仅新增少量私有记录，不复制工程。
- 从原wall/monotonic锚点扣除1500ms进入预算和5ms舍入余量。controller RuntimeMax不超过剩余原期限及调用方较短预算；guard固定Type=notify/NotifyAccess=main、RuntimeMax=60秒，启动等待取重新计算的原截止与较短调用方值，不重新给完整窗口。guard暂存入口不发送READY，事件执行预算尚未消费；其本机入口在原T到期关闭，不用60秒当常驻时长。启动排队的真实manager时序仍须A11核实和真实单元验收。
- request/outcome/entered均独占600写入并fsync；并发只允许一次派发。1000ms提交预算、异常/未知/非零/畸形或迟到ACK均保留unverified，不自动重试或按裸名字stop。queued仍然identityVerified/readinessVerified/deploymentReady=false，不形成可供launcher放行的start结果。
- 每角色独立600 Unix socket，仅允许带原Bearer凭据的GET /info，不开放TCP/MCP端口；拒绝Origin、请求体、POST、admit/stop等路径。状态只含原角色/代号/launch/进程身份/原截止/请求摘要，始终admissionClosed=true、readyNotificationSent=false、deploymentReady=false，不返回token或工程文件内容。限制连接数和请求等待，重复入口不能接管已有记录/socket。
- 每次有效查询重新检查原scope、授权和双时钟；100ms串行检查在撤权、owner消失、状态变化或到期后关闭自己的socket，controller额外遵守较短提交预算。关闭不删除原记录、不停止worker或其他进程。此暂存入口只接受starting阶段；未来过渡到正式注册/放行必须显式实现，不能靠放宽状态检查临时接线。

**初学者说明：** 可以把它看作后台进程的“报到窗口”：确认是谁、属于哪次运行、是否仍获授权。它还没有领取执行清理或提供MCP的权限。guard的Type=notify也不表示已经通知systemd就绪；本轮明确不发送READY，避免过早启动60秒执行计时。

**验证：** 新增11项，真实独立controller/guard暂存进程与Unix HTTP查询，systemd调用由替身转为本次Node子进程；原worker仍使用真实私有RPC/沙箱。覆盖固定参数/证据权限、不合法计划与默认拒绝、缺少/错误凭据、无操作路径、重复入口、并发一次提交、未知/迟到ACK、撤权、原时钟预算/较短controller期限与根/租约变化。早期测试文件缺一个闭合括号，首次测试加载失败；修正后初次三文件35/35通过。加入非root入口限制后的最终结果如下，未将本机结果计为真实单元、控制组、systemd通知或公网测试。

| 最终验证 | 实际结果与边界 |
|---|---|
| 三文件针对性回归 | **35/35，29.234秒，exit0**；包含新增11项和worker提交/就绪原24项 |
| 全量串行回归 | **620/620，555.844秒，exit0**；失败/取消/跳过均0，含原609项及新增11项 |
| 源码/权限摘要 | targeted/full前后及两轮之间保持一致；新增源文件与测试644，私有证据700/600 |
| `npm run check`、新增测试语法、最终`git diff --check` | **exit0** |
| 实机只读`scripts/lb worker-plan` | **exit0**；inspectionComplete=true、serviceActionsPerformed=false、deploymentReady=false；仅control submission/staging原型字段true，完整启动与READY标记仍false |
| 实机只读收尾 | MCP/daemon inactive/MainPID0，3个lab单元未安装，v2单元列表/临时fixture为空，6793/18793/18794无监听，Linger=no |

私有证据：`~/.local/state/localbridge-linux/development-checks/worker-control-23d56897-c655-40f8-b901-b122e856725f/`，含targeted/full原始日志、命令/时间/退出码、源码及权限前后摘要、static/测试语法/worker-plan/diff-check、postcheck.json和summary.json。预检负载1.01/1.32/1.12、MemAvailable约6.62GiB；串行nice10，收尾SoC27.769°C、可用内存约6.72GiB。未安装依赖、复制真实工程、Git提交或恢复服务。manager替身只表达固定提交参数，不证明实际systemd排队、TimeoutStart、READY计时或硬退出；完整原生链与公网仍待验证。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-native-control.test.cjs test/worker-submission.test.cjs test/worker-readiness.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

**剩余与下一项：** 先补controller/guard暂存进程的原生身份发现、私有状态关联及角色阶段核验，随后实现guard与原owner的受限事件/清理通道和controller放行门禁；继续补实际主进程一次READY与manager接收证据、owner外层期限及下一代admission。当前GET /info不是操作通道，不具备guard执行或controller MCP功能；完整nativeStart、nativeReadyNotification、runtimeMutation、deploymentReady仍false。普通MCP/Jobs和日常命令保持，不能宣称跨服务重启保活已正式落地。真实unit维护/硬期限验收和公网部署仍按具体执行单单独确认。

### P2-C3-A13：reserved worker身份发现与只读就绪证据（2026-10-26，仅本机原型）

**实际完成：** 承接A12下一项，新增`src/worker-readiness.cjs`，将原始私有提交/进入证据、原生身份发现、私有RPC、bind及A11激活期限核验组合为一次worker证据事务。未创建真实systemd单元，不安装服务、自启或公网；普通MCP/Jobs与业务/QA配置保持。源码检查器新增worker discovery/readiness原型字段，完整nativeStart、READY通知、runtimeMutation及deploymentReady仍为false。

- `src/worker-submission.cjs`复用严格请求校验，新增原owner进程限定的只读检查；要求原boot、根inode、授权摘要、starting状态、reserved代号、queued结果、进入记录与实际PID/start一致，无活动或未知租约。仅最终复核显式允许同代bound身份，不扩大普通submit/claim权限。
- `src/worker-systemd.cjs`新增默认关闭的`discoverWorker`，只查询原生成worker名。双次核对InvocationID、实际MainPID/UID/start、独立控制组、v1/v2组成员、Type=exec/active/running、固定启动预算与精确RuntimeMax；采样变化拒绝。发现只返回身份，不bind、不stop。旧inspect仍要求bound，不为reserved放宽旧门禁。
- 就绪事务先核对600私有socket的设备/inode、RPC运行实例/工程根/工作区/截止/真实进程身份/沙箱模式，再重做原生发现及私有状态核验。仅原身份完全一致后bind，随后运行A11激活时间核验并再次检查原生进程与RPC。单步1000ms、bind1500ms、整体逻辑预算5000ms；超时不继续后续阶段，迟到结果不自动恢复事务。
- 少量私有证据独占600写入并fsync，单事务只运行一次，不复制项目、不记录token/RPC正文。成功仅为workerReadinessVerified=true的当次快照，controllerAdmitted/deploymentReady=false。失败按固定阶段保留unverified；绑定后失败保留bound记录，绑定响应不确定则标unknown，不伪称回退，不按裸名称停止或自动重试。原控制器admission和普通租约门禁不变。

**初学者说明：** 启动器收到“已排队”并不表示正确进程已经就绪。本轮把“看到原生进程身份”“RPC确认同一worker”“登记身份”“核对原截止”分步衔接；只登记worker身份还不足以允许整套系统运行，controller和guard仍需完成各自契约。

**验证范围与结果：** 新增11项回归，使用真实独立Node worker与私有RPC，systemctl/proc控制组/manager时间戳由替身提供。覆盖v1/v2、默认关闭/伪造driver、PID/时长/类型不匹配、RPC运行实例错误、两次发现换代、绑定后激活或最终RPC失败，以及迟到RPC不绑定/不复用事务。早期2项中v2失败来自fixture漏模拟控制组根cgroup.procs，补全替身后11/11通过；未因此修改生产门禁。

| 最终验证 | 实际结果与边界 |
|---|---|
| 新增针对性回归 | **11/11，9.202秒，exit0**；工具输出摘要，原始最终用例亦包含在full.log中 |
| 全量串行回归 | **609/609，469.688秒，exit0**；失败/取消/跳过均0，包含原598项和新增11项 |
| 源码/权限快照 | full前后摘要一致，新模块/测试/fixture为644，私有证据700/600 |
| `npm run check`、新增测试/fixture语法、`git diff --check` | **exit0** |
| 实机只读`scripts/lb worker-plan` | inspectionComplete=true、serviceActionsPerformed=false、deploymentReady=false；discovery/readiness仅原型字段true |
| 实机只读收尾 | MCP/daemon inactive/MainPID0，三个lab unit未安装，v2列表/临时fixture/6793及18793/18794监听均空，Linger=no |

最终原始日志与快照：`~/.local/state/localbridge-linux/development-checks/worker-readiness-4a2b1df4-73ee-4243-b754-6b01255d3aad/`。包含full.log/full.json、源码及权限前后快照、静态/语法/worker-plan/diff-check日志、postcheck.json和summary.json。串行nice10，预检MemAvailable约6.67GiB、负载0.45/0.36/0.61；收尾约6.74GiB、SoC33.307°C。没有真实systemd-run/单元控制组验收、公网SDK/网页新测试、安装依赖、外部项目修改或Git提交。本机worker/RPC集成和manager替身的证据不能代替这些未执行项目。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-readiness.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

**下一项：** 补controller/guard固定私有控制入口与受限提交，关联原owner、代号、权限和期限；随后补实际guard主进程一次READY及manager接收证据、owner外层期限和下一代admission，才形成完整native start driver。A13证据不能作为普通Jobs切换或真实unit/公网部署依据，普通命令跨MCP服务重启保活仍未正式接入。真实unit维护仍按具体执行单另行确认。

### P2-C3-A12：worker固定提交与独立入口（2026-10-26，仅本机原型）

**范围与进度：** 本轮将下一项拆为可独立验证的worker链：固定原生提交→私有一次性记录→独立worker启动→RPC/作业验证。没有把尚未实现的guard/controller入口拼成可用启动driver，也没有运行真实systemd-run、安装/启停单元、开放公网、切换普通Jobs、修改业务/QA/外部工程/账号/linger。

**实际修改：**

- `src/worker-submission.cjs`新增worker专用提交器，必须显式注入command，没有真实执行默认值。只接受本scope中reserved的worker生成名/代号、原launch/status/context及admissionClosed计划；拒绝其他角色、任意程序、额外ExecStart/属性、坏根inode、活动/未知租约及原owner身份变化。原owner须为当前提交进程、同UID且未与三角色混同。固定`/usr/bin/systemd-run --user --no-block`和固定Node/内部worker入口，参数数组传递；不传token、命令正文或任意配置路径。
- 根据原时钟锚点重新计算剩余期限，预留1500ms激活预算和5ms保守舍入余量；RuntimeMax取重新计算值与调用方较短请求的较小值，不延期。CLI正确使用v245的RuntimeMaxSec/TimeoutStartSec设置名，而非把show输出的USec名字当作setter。固定Type=exec、control-group、无重启、0077/NoNewPrivileges和15秒停止上限；固定用户bus、PATH并清除NODE_OPTIONS等加载/启动注入环境项。原生私有路径拒绝控制字符及%/$，不影响文件工具或真实工程根名称。
- 请求/提交结果/进入记录均为私有600独占写入并fsync；并发仅一次提交。command预算1000ms，外部中止、异常/非零/畸形/过大回执或晚ACK均保留unverified，不自动重试、重放、接管或按名字stop。queued仅表示请求排队，identityVerified/readinessVerified/deploymentReady始终false；它不是launcher所需的完整start结果，不能直接接入放行路径。
- `src/worker-native-worker.cjs`为固定worker入口，只接收一个私有状态目录。`openInstanceRegistry(existingOnly=true)`拒绝缺失ledger，不替入口创建/迁移状态。入口核验原scope、配置授权摘要、boot/owner、原代与激活预算，一次性claim；owner自身不能兼任worker，重复入口/超时/配置改变或已知不确定提交拒绝。采用固定prototype.json与原runtime ID，复用既有沙箱、私有RPC、结果归档及停止回执。
- `src/worker-prototype.cjs`新增仅代码可传的verifyStartup和同步checkExecution回调，默认未传行为保持。native入口在监听前核验实际加载的工作区/根inode/原截止；RPC接收和beforeSpawn检查原双时钟执行期限，100ms有界轮询兜底停止，不仅依赖轮询防止过期新命令。启动拒绝时不开放RPC；没有新增MCP工具、远程授权开关或用户lb命令。
- 新增`test/worker-submission.test.cjs`13项；语法检查覆盖两模块，worker-plan增加nativeWorkerSubmissionPrototypeImplemented/nativeWorkerEntryImplemented。完整三角色nativeStartImplemented、READY发送及部署标记仍false。

**实现依据与未验证边界：** v245[systemd-run手册源码](https://github.com/systemd/systemd/blob/v245/man/systemd-run.xml)区分no-block排队与启动完成，[bus属性setter源码](https://github.com/systemd/systemd/blob/v245/src/shared/bus-unit-util.c)使用Sec设置名并转换为USec。真实提交只在注入替身中表达；集成测试由替身将固定ExecStart转为普通Node子进程，没有真实unit/cgroup隔离/manager环境验收。一次性记录是同UID协作约束，不是对同账号/root的强隔离。

**目录/控制契约：** 本轮新原型在同一私有目录放置ledger、原owner/status、单工作区prototype配置与少量启动记录，未拷贝工程或改已有业务配置。新入口在reserved阶段完成，后续driver必须先核实原进程/RPC与原生身份，再bind；不能在queued ACK后直接bind/admit。未知启动可能已运行，只保留证据并禁止重试；即使未绑身份，worker仍受原截止和独立执行门禁限制。本轮不承诺立即清理未知原生进程组。

**测试与收尾：**

| 实际验证 | 结果及边界 |
|---|---|
| submission/prototype/instances针对性三文件 | **43/43，35.349秒，exit0**；失败/取消/跳过0；已审阅工具摘要，无独立原始日志 |
| `nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` | **598/598，392.783秒，exit0**；失败/取消/跳过0，包含新增13项和原585项回归 |
| 源码/权限摘要 | full前后及最终当前源码一致，新源文件/测试644，私有证据700/600 |
| `npm run check`、新增测试语法、最终`git diff --check` | **exit0** |
| 实机`scripts/lb worker-plan`只读 | **exit0**；inspectionComplete=true、serviceActionsPerformed=false、deploymentReady=false；worker子集字段true，完整nativeStart与READY发送仍false |
| 实机只读收尾 | 普通MCP/daemon inactive/MainPID0；3个lab单元未安装，v2列表/fixture为空，6793/18793/18794无监听，Linger=no；未启停真实服务 |

针对性复现：`nice -n 10 node --test --test-concurrency=1 test/worker-submission.test.cjs test/worker-prototype.test.cjs test/worker-instances.test.cjs`。首批9/9为早期工具摘要；中间会话53098没有取得完成结果，不计通过。最终全量原始日志包含真实独立Node worker、沙箱RPC、重复入口拒绝、pending作业到期回收和派发前拒绝场景；systemd调用与单元/cgroup为替身，不是公网/真实unit验收。最终测试无失败，未提交Git，未改外部业务工程。

证据：`~/.local/state/localbridge-linux/development-checks/worker-submission-13477239-6256-494b-821a-70574eee5054/`，含full.log/full.json、源码/权限前后摘要、static/测试语法/worker-plan、postcheck.json/summary.json。资源预检负载0.79/0.48/0.24、MemAvailable约6.78GiB、SoC34.230°C，串行nice10；收尾SoC33.307°C。没有复制真实项目、安装依赖或新建可写公网配置。


**尚未接线的失效处理：** 本轮worker入口不负责在owner死亡后立即清理整个实例；完整S中的guard/外部owner责任尚未接入这条提交链，现有worker仅以原授权截止和执行门禁兜底。不能据此作为无人值守生产启动方式。

**下一项：** 实现原生启动后的受限身份发现：先在reserved阶段核实原生单元/PID/Invocation/group及私有RPC，再bind；随后调用现有要求bound身份的A11激活核验。绑定不等于admit，激活核验失败须保留未放行/隔离记录，不得伪称已经完整回退。组合完成后才形成worker只读就绪证据。然后补controller/guard固定私有控制、实际guard主进程READY与manager接收证据、owner外层期限和下一代admission，才可形成完整native driver。真实unit维护和正式后端/公网切换仍需具体执行单单独确认。当前普通MCP命令仍不能跨普通服务重启保活。

### P2-C3-A11：原生激活时间与原截止的只读核验（2026-10-26，本机开发）

**本轮选择：** 承接A10下一项，先实现实际manager时间戳与原截止核验，作为受限native提交的前置条件。A10只证明TimeoutStart/RuntimeMax配置有限，无法发现“排队/启动延迟后仍给完整运行时长”。本轮不扩展执行权限，不实现实际StartTransientUnit/systemd-run提交或READY发送，不切换普通Jobs，不启停真实unit/公网/daemon，不改业务/QA、外部工程、账号或linger。

**实际实现：**

- 新增`src/worker-activation.cjs`：S启动时采集原wall截止与Linux单调时钟锚点。`src/worker-launch.cjs`将clockAnchor随原v2 launch-owner记录独占600保存，绑定原boot/deadline；不新增工作区或复制工程。默认short-lab不增加字段，旧S记录不会自动补写/重置锚点。
- 激活校验使用BigInt微秒计算，拒绝缺失/0/未来/逆序/溢出的manager时间戳和无限/非整数微秒时长；不把原截止替换为“现在再给30分钟”。双时钟到期拒绝，时钟回退后当前verifier不再放行；墙钟前跳只能缩短有效截止。
- `src/worker-systemd.cjs`新增仅本机只读`verifyActivation`，默认关闭（沿用显式stagedGuardPolicy）。核对原owner完整PID/boot/start/UID及存活且不与三角色重合、私有launch/status/代号/根身份，复用现有真实形状的process/cgroup检查；对SubState、InactiveExitTimestampMonotonic、ActiveEnterTimestampMonotonic及配置前后两次读取一致性核验，返回前再次检查owner存活与原状态。
- worker/controller只接受active/running及simple/exec，实际ActiveEnter+RuntimeMax不得越过原截止；guard standby要求activating/start且未ActiveEnter，观测的InactiveExit+TimeoutStart不得越过原T+5秒；guard running的观测配置期限受T+60秒限制。核验只报告phaseVerified，始终readinessVerified=false、deploymentReady=false，不能作为RPC/READY成功证明。
- 时间校验未塞进普通inspect/stop：旧记录缺锚点或当前已过期时，新入口明确拒绝，但普通进程/组核实及停止路径保持可用。没有放宽普通manager提前租约，也没有新增MCP工具/CLI/认证开关。
- `worker-plan.runtimePolicy`新增nativeActivationTimingPrototypeImplemented=true及nativeReadyNotificationImplemented=false，保持nativeStartImplemented/runtimeMutationEnabled/deploymentReady=false；语法检查覆盖新模块。

**技术依据与实际限制：** v245[unit D-Bus源码](https://github.com/systemd/systemd/blob/v245/src/core/dbus-unit.c)提供单调时间戳；当前Node附带libuv1.52.1，[uv_hrtime调用](https://github.com/libuv/libuv/blob/v1.52.1/src/unix/core.c)与[Linux时钟实现](https://github.com/libuv/libuv/blob/v1.52.1/src/unix/linux.c)表明高精度单调时间与uptime不是可随意互换的来源，所以没有拿os.uptime直接比较manager单调时间。上述时间戳/配置只能给出观测关系，不能证明manager内部计时器未被EXTEND、服务会按墙钟瞬时退出、同UID绕过不存在或通知已接收；真实单元/时钟域和硬期限仍需单独验收。owner外层unit期限、完整下一代admission也未接线。

**新增回归：** activation模块9项、native文件8项，共17项。覆盖延迟激活而RuntimeMax仍有限、晚开始的guard启动等待、到期/回退/前跳、微秒精度、坏时间戳/锚点/boot/代号、默认入口关闭、owner替换/真实子进程中途退出，以及过期后普通inspect仍可用。manager返回与cgroup为替身；owner退出测试仅终止本次创建的fixture子进程，不操作真实服务。

**最终测试与证据：**

| 实际验证 | 结果与边界 |
|---|---|
| `nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` | **585/585，511.106秒，exit0**；失败/取消/跳过0，包含新增17项和原568项回归 |
| 源码/权限快照 | full前后及最终当前源码一致；新模块/测试644，私有证据700/600 |
| `npm run check`、两测试文件`node --check`、最终`git diff --check` | **exit0** |
| 实机`scripts/lb worker-plan`只读 | **exit0**，inspectionComplete=true、serviceActionsPerformed=false、deploymentReady=false；nativeActivationTimingPrototypeImplemented=true，nativeReadyNotificationImplemented=false，nativeStartImplemented=false |
| 实机只读收尾 | 普通MCP/私有daemon inactive/MainPID0；3个lab单元未安装，v2列表/相关fixture为空，6793/18793/18794无监听，Linger=no；未改变服务状态 |

针对性复现命令：`nice -n 10 node --test --test-concurrency=1 test/worker-activation.test.cjs test/worker-systemd.test.cjs test/worker-launch.test.cjs`。早期61/61与40/40仅工具摘要，先于最终owner双次核验及新增竞态用例；最终完整原始日志以full.log为准。本轮未遇测试失败，未做真实unit/公网验收或Git提交，未改外部业务工程。

证据目录：`~/.local/state/localbridge-linux/development-checks/worker-activation-ee84f5fa-7dc1-4c9d-8c1e-39a2cf94eb59/`，保留full.log/full.json、源码/权限前后摘要、static/测试语法/worker-plan及postcheck.json/summary.json；资源预检负载0.28/0.60/0.87、MemAvailable约6.78GiB，全部串行nice10。报告中的服务/端口状态为本轮只读快照，不代表之后自动保持在线。


**下一项执行内容及门槛：** 先将固定native提交方案与私有控制入口收敛成完整启动driver。派发时必须给激活留出有界预算并扣减运行时长，超预算拒绝，不能给原授权增加“启动容差”；用本轮核验阻止排队导致的相对期限延长。还须解决实际guard主进程的一次READY发送与manager接收证据、外部owner期限、未知启动结果隔离及下一代admission。当前仅是只读辅助方法，尚未接入生产就绪路径，不安装服务/自启；真实unit执行需另有维护单授权。

### P2-C3-A10：原生启动前的策略生成与分阶段守卫核验（2026-10-26，本机开发）

**范围与决策：** 按下一步顺序先完成原生start之前的策略层，不一次性提交真实启动driver。上一轮生成了Type=notify计划，但A6原生适配器只检查RuntimeMax/停止超时等公共属性，不核实Type/NotifyAccess/TimeoutStart；因此它不能证明实际guard与S计划一致。本轮补齐这层只读核验及共享策略生成。默认A6/A7、普通MCP/Jobs、鉴权、停止语义保持；不安装/启停真实unit，不开公网，不改业务/QA、外部工程、账号或linger。

**实际改动：**

- 新增`src/worker-systemd-policy.cjs`纯函数`stagedUnitProperties`与冻结LIMITS，只接受固定worker/controller/guard/owner角色和1～1800000的整数剩余毫秒，不执行命令、不接受unit名或ExecStart。worker/controller运行时限采用当前剩余值；guard独立生成Type=notify、NotifyAccess=main、剩余+5秒启动等待、60秒事件运行和5秒停止期限。
- owner仅生成Type=exec、5秒启动/10秒停止和“剩余+55秒”运行参数，配置期限算术合计为剩余+70秒；不是已部署owner单元，也不是任意延迟排队后仍满足原绝对截止的证明。未来dispatcher必须在实际提交前重算、拒绝过期，并核对实际激活时间；现有owner逻辑T+70秒上限不变。
- `src/worker-launch.cjs`显式staged路径在每次派发前复用同一生成器，仍先取墙钟/单调截止的较小剩余值。默认short-lab生成行为保留，无native start、用户CLI或MCP开关。
- `src/worker-systemd.cjs`新增仅本机代码可选`stagedGuardPolicy=false`。显式开启时仅为登记的v2 guard追加读取Type/NotifyAccess/TimeoutStartUSec，要求notify/main及有限正值且最多30分钟+5秒；缺失、无限/超限或前后快照变化均拒绝。原PID/Invocation/cgroup/UID/租约/默认禁stop/自身stop拒绝检查全部保留；普通worker/controller及默认查询不增加属性。测试中的原生show/proc/cgroup及stop命令为注入替身。
- `scripts/worker-deployment-check.cjs`的runtimePolicy增加nativePolicyPlanImplemented及stagedNativePolicyPrototypeImplemented，仅静态源码说明；nativeStartImplemented/runtimeMutationEnabled/deploymentReady仍false。`package.json`语法检查覆盖新模块。

**核验依据及局限：** systemd v245官方[服务D-Bus源码](https://github.com/systemd/systemd/blob/v245/src/core/dbus-service.c)公开Type、NotifyAccess、TimeoutStartUSec等字段。本轮校验配置值和快照一致性，不能证明READY实际发送/接收，不能拦截主进程发送EXTEND_TIMEOUT_USEC，也未核验实际启动时间与原T的关系；30分钟+5秒是配置总上限，不是把原授权重新设为30分钟。后续必须结合原绝对截止、实际manager时钟/激活时间和外部owner强制期限，不能只凭这些属性放行生产。

**自动化覆盖：** 新policy文件3项，native文件新增3项（内部覆盖两种cgroup层级、多种非法配置）；launcher原有22项继续验证共享策略接线。首轮三文件50/50、exit0、42.802秒，失败/跳过0，属于已审阅工具输出摘要；最终全量原始日志另存。

**最终回归与收尾：**

| 验证 | 实际结果及边界 |
|---|---|
| 首轮policy/native/launch三文件 | **50/50，42.802秒，exit0**；工具输出摘要，非独立留存原始日志 |
| `nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` | **568/568，525.012秒，exit0**；失败/取消/跳过0，新增6项均在完整原始日志中 |
| 源码及权限 | full前后及最终当前源码一致；新模块与测试644，私有证据700/600 |
| `npm run check`、两测试文件`node --check`、最终`git diff --check` | **exit0** |
| `scripts/lb worker-plan`实机只读 | **exit0**；inspectionComplete=true、deploymentReady=false、serviceActionsPerformed=false；新字段只表示代码存在，nativeStartImplemented=false |
| 实机只读收尾 | MCP/daemon inactive/MainPID0，3个lab单元未安装，v2单元/fixture为空，6793/18793/18794无监听，Linger=no；无真实服务变更 |

针对性复现：`nice -n 10 node --test --test-concurrency=1 test/worker-systemd-policy.test.cjs test/worker-systemd.test.cjs test/worker-launch.test.cjs`。全量命令如上；测试为单元/替身与既有本机loopback集成，不是公网或真实unit验收。本轮未出现测试失败；未部署、未改外部工程、未Git提交。

证据：`~/.local/state/localbridge-linux/development-checks/worker-native-policy-ec1b04c2-b7bd-44ba-9efa-c35c7566d1b4/`，含full.log、full.json、源码/权限前后摘要、static/测试语法/worker-plan记录、postcheck.json和summary.json。资源预检负载0.42/1.28/1.07、MemAvailable约6.77GiB、SoC33.307°C；测试串行nice10。完整命令参数和耗时已留存，历史562/562保留为A9基线，不与本轮混算。


**后续通知验收约束：** 必须核实READY来自实际登记的guard主进程且manager确实接收；不得把辅助进程命令退出0当作通知成功，也不得将NotifyAccess扩大为all绕过来源检查。

**下一项与完成门槛：** 先设计/实现受限native提交的固定命令及私有控制入口，补实际激活时间/原绝对截止核验、仅一次READY通知、owner外层期限与未知启动结果隔离；补齐完整下一代guard/controller admission。上述本机代码与替身可继续准备，真实unit安装/启停及原生硬期限验收仍须具体维护单单独确认。通过后才评审正式Jobs切换，不提前承诺普通命令跨服务重启存活。

### P2-C3-A9：方案S本机原型（2026-10-26，已获授权，仅本机开发）

**授权及范围：** owner明确同意C3-A8方案S，仅本机原型与回归。保持默认A6/A7、普通Jobs与现有窗口；不安装/启停真实unit，不开公网，不改账号、业务/QA、linger或外部工程。A8的“待确认”是批准前历史记录，本节覆盖其当前状态。

**实际实现：**

- `src/worker-bootstrap.cjs`：本机WeakMap品牌许可绑定registry、三代身份、launchId及原scope；15秒以内且不越原截止，一次使用。只能取得只读登记租约，不能stop或签交接许可。固定issued/complete记录独占600写入并fsync，完成前核实无在途租约、真实登记摘要、原owner与根inode；完成证明改变或bootstrap期间终止标记会拒绝放行。JSON克隆/跨registry/过期许可均无效。
- `src/worker-launch.cjs`：新增显式`staged-guard`注入路径，三角色核验后进入registering，完成真正生命周期/守卫登记后才admit；失败依已有原代核实回退或隔离。默认short-lab仍3～60秒；新本机实验模式3秒～30分钟，不改变普通用户期限。guard生成计划使用Type=notify、NotifyAccess=main、有限TimeoutStart和60秒RuntimeMax；本轮只生成/核查计划，不提交systemd。
- `src/worker-staged.cjs`：独立owner私有IPC固定方法桥（acquire/snapshot/worker或controller stop/finish），绑定原guard PID/boot/start、UID和完整代号。拒绝任意unit、命令、模块、bootstrap及自身stop；变更请求有界幂等缓存，只读观测不耗尽该缓存，预算受原T+70秒与单调时钟约束。外部owner实际核实guard退出后才退役登记。
- 分阶段guard必须先armed；待命不发送READY，事件只执行一次，通知及执行共用最多60秒预算并受原T+60秒约束，不续期。重复同事件共享结果，冲突事件、时钟回退、超时/延迟READY拒绝。guard自己的结果始终`guardExitVerified=false`。
- `src/worker-instances.cjs`、`worker-instance-events.cjs`、`worker-lifecycle.cjs`：普通提前租约仍拒绝；新专用prepare返回品牌登记回执。admitted后普通prepare可以复核同一登记并恢复本代交接issuer，避免第二次创建生命周期目录失败。私有manager代理不传递启动许可。
- `src/worker-systemd.cjs`：默认规则不变；显式guardSelfObservation仅允许完整登记身份正是当前guard、控制组完全相等时自读，任何自身stop仍在动作前拒绝；worker/controller与祖先/子组无此例外。
- `scripts/worker-deployment-check.cjs`：runtimePolicy仅静态源码评审，标记S本机原型已获准，仍`runtimeMutationEnabled=false`、`deploymentReady=false`、`nativeStartImplemented=false`。不是授权开关或已部署探测。

| 历史问题 | 本轮状态 | 仍需验证 |
|---|---|---|
| LB-WR-01：admission前登记循环 | S专用只读许可路径已完成本机正/负例；默认门禁不放宽 | 原生启动与完整下一代登记 |
| LB-WR-02：守卫自观测与退出证据冲突 | 精确自读例外及自身stop拒绝已通过替身测试；独立owner核实fixture退出 | 真实unit/cgroup，不以PID fixture冒充 |
| LB-WR-03：待命消耗事件预算 | 待命/触发分离及60秒/T+60上限已实现；虚拟长待命与真实短到期回归 | 实际sd_notify与外层强制期限 |

**验证范围：** 新增`test/worker-staged.test.cjs`及独立owner/guard fixture；launch增加S完整登记→实际loopback MCP→执行→停止、bootstrap panic拒绝、交接后新controller找回原jobId且只执行一次、原截止到期收尾。owner硬退出使用真实独立子进程与SIGKILL：无未知租约时停止本次fixture子进程，未知在途租约时保持未核实且不重放/不抢锁。native自读仍使用show/proc/cgroup替身；长待命使用虚拟时钟。修复原launch fixture的IPC导致worker RPC关闭后进程不退，以及controller自然完成退出行为，没有放宽生产停止核验。

**尚未交付：** 实际sd_notify发送/Type属性核查、受限原生start、真实控制组/外层owner RuntimeMax及关闭验收、完整下一代guard/controller重新登记与admission、正式bridge/lb路由和生产回退。owner硬退出的本轮兜底只在fixture中用本次进程身份验证，不是生产native兜底；未知租约仍不自动接管，不承诺立即全组退出。新controller取回原job不等于完整受管下一代启动已完成。当前仍不能宣称普通MCP命令跨服务重启保活。

**下一步优先级：** 先做受限原生notify/start/owner外层期限的代码级方案与替身回归，补齐完整下一代admission并保持原scope/截止；接着单独评审一次不公开的真实unit验收维护单；通过后才评审正式Jobs后端路由及公网验收。用户本轮授权不覆盖真实unit、持久服务、自启或新的公网窗口。

**本轮最终测试与证据：**

| 实际执行 | 结果及边界 |
|---|---|
| 12个worker测试文件串行针对性 | **207/207，159.843秒，exit0**；失败/取消/跳过0 |
| `nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` | **562/562，462.634秒，exit0**；失败/取消/跳过0；默认MCP/Jobs/文件/权限/隧道及worker回归均通过 |
| 源码及权限快照 | targeted/full前后均一致，最终与当前源码一致；新文件644，私有证据700/600 |
| `npm run check`、3个关键测试文件`node --check`、最终`git diff --check` | **exit0** |
| 实机`scripts/lb worker-plan` | **exit0**，inspectionComplete=true、deploymentReady=false、serviceActionsPerformed=false；只读源码评审反映S本机授权，普通提前租约仍禁止 |
| 实机只读收尾 | 普通MCP/私有daemon inactive/MainPID0；三个lab unit未安装，v2列表/相关fixture为空，6793/18793/18794无监听，Linger=no；没有服务状态变更 |

针对性复现命令：`nice -n 10 node --test --test-concurrency=1 test/worker-staged.test.cjs test/worker-launch.test.cjs test/worker-systemd.test.cjs test/worker-instance-events.test.cjs test/worker-instances.test.cjs test/worker-guard.test.cjs test/worker-guard-check.test.cjs test/worker-lifecycle.test.cjs test/worker-mcp.test.cjs test/worker-contract.test.cjs test/worker-prototype.test.cjs test/worker-deployment.test.cjs`。最终源码比A8基线新增24项测试（staged19、自观测1、launcher4）。早期调试中fixture IPC保活及/proc退出竞态曾失败，修复fixture后最终两套完整回归均通过；不把早期摘要冒充保存的原始日志。

证据目录：`~/.local/state/localbridge-linux/development-checks/worker-staged-5aa692af-aef8-4b4d-9279-8debce5457ff/`，含可重跑run.cjs、targeted/full原始日志与命令/退出码/耗时JSON、源码/权限前后摘要、静态与关键测试语法、实机只读报告、postcheck和summary.json。资源预检工具输出为负载0.53/0.40/0.21、MemAvailable约6.76GiB、SoC29.615°C；测试串行nice10。日志不含真实公网token。本轮没有真实unit/公网验收、业务工程修改或Git提交。


### P2-C3-A8评审与阻断复现（2026-10-26，生命周期方案待确认）

**本轮完成：** 核查长窗口owner/guard生命周期、实际复现admission前登记冲突、补原代回退的真实进程负例，并改进现有只读`lb worker-plan`报告；没有实施尚未讨论的生命周期/权限改变。普通Jobs、A6/A7默认门禁/60秒实验限制及鉴权保持。

- **LB-WR-01（已确认、未修复）：admission前注册循环。** A7要求guard真正就绪才放行，但`createInstanceProtocol.prepare()`先取普通manager租约，`startupGate`仅接受admitted。新增集成通过真实worker/guard fixture/controller子进程、实际RPC/backend/v2 binding验证返回`WORKER_V2_STARTUP_INCOMPLETE`，随后已知原代回退成功、MCP未打开、无活动租约或lifecycle文件残留。负例通过只证明拒绝正确，不能写成问题已修复。
- **LB-WR-02（源码确认、原生行为未验收）：guard自身观测冲突。** manager.acquire会观察三代，A6原生driver拒绝自身PID/组；不能直接塞进guard进程。guard的最终退出必须外部owner验证，不可自证组空。
- **LB-WR-03（已确认设计缺口）：待命与60秒事件预算混淆。** 不能直接让A7长窗口使用现有guard或简单放宽RuntimeMax，现有3～60秒限制保留。
- 修正A7测试fixture：authorizationFingerprint的deadline改为与真实backend一致的毫秒数；先前字符串摘要使新集成在触及门禁前就不匹配。仅修测试数据，没有改变生产fingerprint或放宽权限。初次29/30、修正后精确负例1/1为已审阅工具输出摘要；最终固定日志另存。
- `scripts/worker-deployment-check.cjs`新增兼容字段runtimePolicy：标明这是A8源码/方案评审说明，不是运行时能力探测；明确原生start未实现、普通lease在admit前仍禁止、60秒执行预算、五项阻断及方案未批准。原show/proc只读allowlist、退出码和已有字段保持，inspectionComplete仍不等于deploymentReady。

**具体方案已准备，尚未实施：** 见`docs/DUAL_AGENT_REVIEW_2026-10-15.md` C3-A8方案S：独立owner；显式notify分阶段guard（私有armed与systemd READY区分，原截止/外层预算固定）；admit前一次性品牌校验只读bootstrap登记许可；仅guard完整自身身份的只读观测例外，自身stop仍拒绝；owner在外部核实guard真正退出。补齐到期/撤权/急停、owner退出与未知lease、guard超时及不续期矩阵。未知在途lease不自动接管，不能承诺owner崩溃后立即清理所有残留。

**下一步顺序：** 先请owner确认S是否允许仅做本机原型/替身及loopback回归。确认后再实现对应状态/通道，保持默认A6/A7和普通入口不变；原型通过后再评审原生start driver和真实本机维护范围，最后正式接入bridge/lb。S改变正式生命周期与启动权限例外，依本计划A7“涉及正式生命周期方案调整时提交具体评审”及owner“重大架构/安全机制修改先讨论”的要求，本轮不提前实施。无需为现有只读报告/回归另行授权。

**最终验证：**

| 验证 | 结果与边界 |
|---|---|
| launch/deployment/guard-check三文件针对性 | **47/47，exit0，9.899秒**；fail/cancelled/skipped均0，包含新增真实admission前登记负例与既有Coding正例 |
| 源码/权限摘要 | 测试前后与最终当前版本一致；新负例涉及真实子进程/RPC，unit/cgroup与guard职责仍是fixture，不是实机unit/公网验收 |
| `npm run check`、新测试语法与最终`git diff --check` | **exit0** |
| 实机`scripts/lb worker-plan` | **exit0，inspectionComplete=true，deploymentReady=false**；runtimePolicy显示方案待确认、普通提前租约禁止，serviceActionsPerformed=false |
| 实机只读收尾 | 普通MCP/daemon inactive/MainPID0；三个lab unit未安装，v2 unit列表/相关fixture为空，6793/18793/18794无监听，Linger=no；未启停服务 |

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-launch.test.cjs test/worker-deployment.test.cjs test/worker-guard-check.test.cjs`；`npm run check`；`scripts/lb worker-plan`。本轮只读报告/测试变更未重跑全量，537/537为A7历史全量，不冒称当前新执行。

证据：`~/.local/state/localbridge-linux/development-checks/worker-runtime-review-d029e1bd-0208-4744-ab63-787e2670db8c/`（700/600），含targeted原始日志、命令/耗时/退出码、源码/权限前后摘要、preflight/static/actual-worker-plan/postcheck/final-diff和summary.json。29/30与1/1仅为已审阅工具输出摘要。没有新增工程工作区、真实unit/公网/设备动作、账号/网络/linger或Git提交。方案S尚未实施或获准，不因负例通过将LB-WR-01标为修复。

## 2026-10-22 历史旁支：C2-D验收工程全量CPU回归与Host覆盖（已停止，不计本项目功能进度）

本轮按上一节的后续任务，仅在`/home/cat/Projs/yolo/rk3588_3d_semantic_perception_test`进行本机Host开发和验证；没有启动MCP/公网、启停daemon、改业务权限或运行硬件。此前C2-C网页实战通过记录保留，**本轮是Codex本机执行，不是新的ChatGPT/MCP实测**。

### 完成内容与根因

- 测试前设备负载约0.6、可用内存约6.3GiB、可用存储12.9GiB、板载温度33–34°C；所有编译/测试顺序执行，nice=10，CMake/CTest单线程，有界超时，构建仅使用自身临时目录并已清理。
- 首次`python3`实际指向Conda Python3.14.6，因缺Pillow导致8个模块导入错误（Ran 68，exit1），保留失败日志；不是8个核心功能测试执行后失败。核实系统`/usr/bin/python3`3.8.10已有Pillow7.0.0，切换后原全量基线118/118通过。没有安装依赖、修改PATH/Conda或跳过测试。工程任务卡已明确解释器和依赖预检。
- 新增3个Host场景，同时在Python包装和CTest注册：`pending_rknn_destructor`验证取消/Flow析构后Hub仍持有RKNN RGB；`completion_resource_isolation`用weak_ptr直接验证不同任务资源的保活/释放，覆盖乱序完成、重复abandon、满容量拒绝、容量恢复后的旧token拒绝；`shutdown_qbuf_retry`验证完成线程仅登记归还，由采集owner线程执行QBUF，失败保留票据，下次重试成功后才允许采集器finalize。
- 新场景没有暴露Hub/Flow核心实现失败，因此只增加测试/注册并纠正`request_cancel`注释：Flow销毁后独立Hub必须继续存活，不能把取消理解为已完成。不修改生产行为、不假完成、不清空pending或泄漏资源来绕过限制。

### 实际验证

| 验证 | 结果 | 类型 |
|---|---|---|
| 默认Conda解释器全量尝试 | 8个Pillow导入错误，exit1，已记录环境原因 | 本机，失败证据保留 |
| 系统Python修改前全量基线 | 118/118，exit0，43.25秒 | 本机CPU |
| 新增场景后针对性测试 | 15/15，exit0，6.18秒 | 本机CPU |
| 修改后全量Python | 121/121，exit0，43.59秒 | 本机CPU |
| CMake Debug，`-Wall -Wextra -Wpedantic -Werror` | 配置/单线程构建exit0 | 本机严格构建 |
| CTest注册/执行 | 注册64项且包含3个新增场景，实际64/64，exit0 | 本机CPU |

Python包装与CTest会重复执行部分相同C++场景，数量不能相加当作独立覆盖。临时构建目录已删除，既有build产物和工程改动保留。选定源码快照核查、工程差异空白检查及主仓库`git diff --check`通过；证据文件权限600、目录700及摘要核验通过。结束时板载温度33–34°C。LocalBridge服务源码本轮未修改，342/342仍是此前服务全量基线，本轮没有重复计数或重跑。

复现命令（工程根目录，先用`/usr/bin/python3 -B -c 'from PIL import Image'`确认环境）：

```bash
nice -n 10 /usr/bin/python3 -B -m unittest discover -s tests -p 'test_fake_rga_rknn_osd_flow.py' -v
nice -n 10 /usr/bin/python3 -B -m unittest discover -s tests -v
```

严格CMake/CTest命令沿用工程`docs/LOCALBRIDGE_C2_TASK.md`：全程同一临时目录、单线程、先检查注册数>0，再进入构建目录执行CTest。私有证据：`development-checks/c2d-cpu-10ba8fd6-3c23-462a-938a-381bb7ee67f6/`，含修改前选定文件、资源/源码摘要、首次失败与后续成功日志、CTest清单和汇总，700/600。工程不是Git仓库，未初始化；主仓库既有未提交改动保留，本轮不自动提交。

### 后续优先级与保留边界

1. **下一项：日常真实工程入口的本机准备。** 只读梳理现有业务启动与受管Coding控制器，整理单工程选择、权限/运行环境预检、截止提醒、任务接续及维护关闭步骤；优先复用现有命令，形成可复查执行单和回退方案。先本机实现/测试，不自动开公网、扩大30分钟上限、切换业务或启用linger。
2. **独立评审：Hub外层owner生命周期。** 当前Host契约要求外层事件循环保有Hub直到pending清空；销毁整个Hub、进程退出和真实驱动取消仍没有安全证明。本轮新增覆盖不解除该约束，不以真实设备实验替代设计。
3. **硬件工作继续阻塞于现场安全确认。** 摄像头、真实RGA/RKNN、DMA-BUF/fence/cache和驱动互操作均未执行，IMX415异常发热门禁保持。跨服务/设备重启作业保活、常驻公网与最后登录存活也未在本轮验收。

下方C2-C及更早“当前/下一项”按各自日期和阶段阅读；工程全量CPU未测事项已由本节完成，不应重复列为待执行。

## 2026-10-22 当前：C2真实公网Coding与到期关闭验收完成，独立外网关闭已确认

Owner反馈本轮mcp-test1完成构建修复、生命周期回归和计划/笔记更新，已停止调用。收到报告时本机窗口已经按原期限自然关闭：原截止UTC09:18:56.052/北京时间17:18:56.052，实际09:18:36.300Z（17:18:36.300）完成预留收尾并退出0。没有重开入口、延长期限或人工重启daemon。

### 客户端报告与证据交叉核查

- **真实任务已完成：** 两个构建源列表补入已有hub.cpp；C++新增pending_destructor/shutdown_lifecycle，Python/CMake注册对应两项；项目PROJECT_PLAN和零拷贝笔记更新。主机文件对比确认仅3份相关代码/构建文件及两份文档改变；hub.hpp/.cpp、Flow.hpp/.cpp与原基线一致，没有改造核心pipeline。Agent实际12次apply_patch调用成功，工具审计无tool.error，不能把成功调用数直接当测试数。
- **最终作业：** `907e8cdb-c825-4e5f-a6b0-f885ab4603ff`，完成快照exitCode=0、sandboxed=true、executionMode=sandbox、archiveState=complete、truncated=false，sourceRuntimeInstanceId与本轮runtime `e35f2e90-df72-4b1b-ac25-117e378403fe`一致。日志真实包含Python `Ran 12 tests ... OK` 和CTest `100% tests passed, 0 tests failed out of 61`，严格CMake构建目标完成。不是只照抄客户端总结，也没有由Codex重跑测试后冒充Agent实测。
- **完整开发链：** 读取/搜索→版本补丁→真实沙箱Python/CMake执行→查询同jobId→修正CTest调用→更新计划/笔记。审计：connection_info=3、workspace_info=2、read_file=18、search_files=2、apply_patch=12、run_command=4、get_command_output=3、list_skills/get_skill各1、list_directory=1。4个run_command含1个固定本机预检，另3个是实际项目验证；requestId/作业关联是审计证据，不声称密码学客户端身份认证。
- **第一次验证与自主恢复：** `3a3828f3-2134-4e3a-a25c-28549c14ae8b`恢复原10测试通过；`9a797bed-4fa2-41f4-8dfa-6231546b40a7`退出0但CTest报No tests were found，不计测试通过；最终作业改为进入构建目录执行后得到有效61项。项目确有CTest 3.16.3，help未列--test-dir。属于旧工具版本/调用方法造成的假阳性，不是MCP服务把编译错误吞掉。
- **未测：** 全量Python unittest、真实摄像头/RGA/RKNN/DMA-BUF/驱动互操作、Git（本工程非Git，未初始化）、跨MCP服务/设备重启保活、其他模型和客户端。新增Host场景不证明真实fence或整个hub析构/设备shutdown安全；IMX415发热门禁仍有效。

### 收尾与当前状态

本轮程序报告lifecyclePassed=true；local SDK及旧新会话撤销检查5/5，credentialRevoked/credentialsRemoved/backendClosed/commandsStopped/controlRemoved=true，tunnelCleanup=verified、stopReason=expired。真实Funnel配置再查询为空，临时unit inactive/MainPID0，后端和取址已清除；普通MCP inactive、6793/18793/18794无监听，私有daemon仍PID4039/InvocationID c3cbd85c8dd44510bf0aeca619c0821b。工程改动保留，没有重启设备、启停daemon或修改业务权限。

Owner按独立外网关闭核验请求反馈“显示无法访问此页面”，本轮外网关闭证据已补齐；未提供精确访问时间，归档时间不作为访问时间。结合客户端报告、真实作业/审计/文件核查、本机到期清理和外网关闭观察，确认**本轮单工程、限时公网Coding与关闭验收通过**。原程序success=false/externalMcpVerified=false及此前待反馈快照不改写；新建external-close-confirmation.json记录外部观察，acceptance-summary.json汇总限定范围的overallPassed=true，不外推为长期常驻、硬件或其他客户端通过。本次仅补证据/文档，没有重开公网。

### 本次文档改进与后续

- 将工程任务卡默认CTest命令改成进入构建目录，增加`--show-only=json-v1`+Python注册数>0检查，最终还须核对执行数/失败数/exitCode。用本板真实CTest在独立空临时目录复验：inventory退出0/测试数0，新增guard退出1正确拒绝；没有重新构建工程或声称项目全量通过。
- Codex这次只复核归档/差异和更新文档，未修改Agent交付代码、未重跑LocalBridge342项或工程12/61；服务源码没有新变更。342/342仍是C2-B2最后全量基线。
- 下一项优先补工程全量CPU回归与持帧生命周期的剩余覆盖，再决定受管入口的日常业务启动体验；不再从头重复只读合成窗口。首次添加失败/板端回访DNS与12分钟中断经验仍保留，固定入口不等于无限公开。日常公开期限/维护窗口与worker仍独立评审。

私有证据`development-checks/c2c-redeploy-7cc2eb25-83c8-499a-a67d-1689b54de23b/`新增client-feedback.json、job-evidence.json、review-summary.json、ctest-zero-test-guard.json、external-close-confirmation.json及acceptance-summary.json；原metadata/stdout/stderr/exit及待反馈快照保留，700/600，不含完整MCP地址或token。汇总记录源证据SHA-256，未改写原始结果。源作业日志按既定受限归档策略保留。本节为当前状态，下方“窗口进行中/任务未完成/关闭待反馈”为此前阶段。

## 2026-10-22 C2-C重新部署：新30分钟窗口已就绪，截止17:18:56

Owner报告ChatGPT已处理约9分47秒后回复加载失败/连接中断，并要求“你给的时间太少了，重新部署”。本机确认上一替换窗口stopReason=expired、旧/新会话404、后端/作业/凭据/规则已关闭清理，退出0；规则实查为空，未重启daemon。尚无独立外网关闭观察，不以此冒充外网验证。

上一替换窗口审计显示connection_info=3、workspace_info=2、list_skills/get_skill各1、list_directory=4、read_file=10、search_files=3，仅run_command=1且为本机printf预检；没有write_file/apply_patch或项目编译调用。7份选定源码与基线一致，所以实际结论是“网页读取阶段已有调用，但开发任务未完成”，不是构建/生命周期通过，也不能仅凭无法加载回复推断代码丢失。证据closure-and-progress.json保存在上一替换私有目录。

本次按明确重新部署要求新建**完整30分钟**，仍在既有30分钟上限内，不延长旧窗口/不改安全策略。原截止UTC09:18:56.052/北京时间17:18:56.052，约17:18:36开始收尾。新鲜预检和摘要匹配后启动临时unit `lb-coding-a6593fa2-7713-4893-8126-cbce6961407c.service`；actual active/MainPID66414、Transient=yes、BindsTo/After固定daemon、Restart=no、KillMode=control-group、RuntimeMax29min58s。普通业务配置/QA/linger/daemon实例不改，仍只选定真实根、write/commands=true、shell/desktop=false；未运行硬件。

在工程新增`docs/LOCALBRIDGE_C2_RESUME.md`，指引先读必要构建入口/声明、修复缺失编译接入并立即验证，再按时间补生命周期用例，分段记录进度，避免再次把整个窗口用于重复阅读历史。没有替网页Agent实施功能代码修改。

私有证据`development-checks/c2c-redeploy-7cc2eb25-83c8-499a-a67d-1689b54de23b/`，review/metadata/stdout/stderr（700/600）。已external-ready，地址仍须私人终端lb url获取并更新插件；历史地址均不可复用。当前待ChatGPT实际开发结果及本轮收尾/独立外网关闭，不宣布通过；程序externalMcpVerified保持false。

## 2026-10-22 C2-C连接故障诊断：已撤销披露凭据，原截止内替换入口等待反馈

Owner添加ChatGPT自定义MCP时报“无法连接”，所选无需身份验证符合本项目token-in-path设计。原窗口仍在原截止前；本机16:30核验原控制器/daemon运行、配置和地址形状正确，审计只有本机预检工具，不能据此断言initialize从未到达。板端直接回访health报ENOTFOUND（单独路径诊断，不把它当外网普遍失败证明）。尚无网页Coding结果。

Owner在聊天中贴出了完整bearer地址，本机未复述或存储该token。为撤销已披露凭据，使用私有通道停止原控制器并核验：原新会话404、credentialRevoked/backendClosed/credentialsRemoved=true、tunnelCleanup=verified/controlRemoved=true。原report.lifecyclePassed=true只证明收尾，不代表ChatGPT连接成功。

在**同一次已批准窗口、相同原截止UTC08:43:21.735/北京时间16:43:21.735**内新鲜预检/摘要核对后重新生成临时凭据和控制器，未延长窗口、未扩大工程/权限或启停daemon。替换unit=`lb-coding-fe93b78f-e274-45e5-a5d0-f4a5fcbdf576.service`已external-ready，实际依赖/RuntimeMax/无重启/控制组属性归档。已提示owner重新私人终端lb url取新地址，并核对独立外网health与ChatGPT添加结果。尚待外网/客户端证据，不宣布原因已确定或测试通过。

原证据`development-checks/c2c-3b476ff2-7317-4965-8ff3-824edfdeb5ed/`新增client-connect-diagnosis.json/client-feedback.json，反馈只保留无token错误；替换证据`development-checks/c2c-rotation-21a291a0-9bf6-4d75-9ac0-c2cb4e46e4af/`。真实工程未执行修复任务、发热门禁保持。后续完成或原期限关闭，保留本次连接失败而非重写成全部通过。

## 2026-10-22 C2-C窗口进行中：已批准30分钟，等待ChatGPT真实工程任务结果

Owner明确答复“允许30分钟窗口，现在可配合”。原截止UTC08:43:21.735/北京时间16:43:21.735；启动前再次--check及摘要/同一active daemon核对通过，于约16:13进入窗口，预留20秒收尾不续期。实际临时unit `lb-coding-22838739-5109-44e9-ac75-c7ff0f90b8ca.service`已核验active/MainPID56851、Transient=yes、BindsTo/After固定daemon、Restart=no、KillMode=control-group、RuntimeMax=29min57s。

已external-ready，只公开选定工程root：`/home/cat/Projs/yolo/rk3588_3d_semantic_perception_test`，工作区名`Project coding acceptance`、write/commands=true、shell/desktop=false，强制沙箱；普通业务服务inactive。已通过私人终端lb url交接及指定插件任务提示词：读取`docs/LOCALBRIDGE_C2_TASK.md`，修复Completion Hub构建接入、补生命周期测试、更新工程计划/笔记。用户应尽量16:42前停止调用，不运行硬件/推流或初始化Git。当前只是控制器规则/本机预检就绪，**尚无ChatGPT开发结果或收尾证据，不能宣布本轮通过**。

私有证据`development-checks/c2c-3b476ff2-7317-4965-8ff3-824edfdeb5ed/`：review.json、metadata.json、stderr.log、stdout.json及active-baseline.json；目录700/文件600。metadata不含token，stdout最终报告待产生。取址文件只在本机私有目录，未展示/存入项目文档；普通配置不写入、不启停daemon或新增QA、不启用linger。等待客户端完成后提前关闭或按原截止收尾，保留工程改动并核对独立外网关闭；`success/externalMcpVerified`不据此自动变true。

## 2026-10-22 当前：C2-B2受管Funnel与管理CLI联动本机完成，342/342回归通过；未开公网

本轮按owner“执行下一步任务/继续”完成受管真实工程验收入口与管理联动的本机开发。没有执行生成的systemd-run方案、没有启动真实Funnel/业务MCP、没有启停真实daemon，没有修复或改写目标工程Completion Hub代码。本轮不把“继续开发”当成新的公开窗口授权。

### 实现与边界

- 新增`scripts/coding-funnel-trial.cjs`：`--check`只读检查选定根/运行时权限、固定受管daemon归属与同节点/安全偏好/空规则、普通业务停止和源码/配置基线；二次一致后生成摘要及唯一`lb-coding-UUID.service`方案。`--run`另需本轮窗口确认值/原绝对截止/当前摘要，在自己的临时unit内核验MainPID、Transient、BindsTo/After固定daemon、Restart=no、KillMode=control-group和最多30分钟运行上限；不能从普通终端跳过unit核验。不会启动或恢复daemon、修改linger/路由/DNS/SSH或普通业务配置。
- 组合已有`coding-trial`真实loopback SDK预检/强制沙箱和`Funnel`的前台规则/归属租约/撤销核验。临时配置只包含已选工程`/home/cat/Projs/yolo/rk3588_3d_semantic_perception_test`，不读取其任务内容为授权、不把原合成只读trial变成可写。真实根和代码改动不参与删除。
- 新增`scripts/coding-control.cjs`：700目录/600 Unix socket和私有随机nonce；核验当前boot/进程启动标识，不按历史PID发送信号。独占登记避免并行Coding窗口；停止回应等待本次后端/作业/凭据和隧道清理结果。清理不明确保留阻塞记录，后续请求/启动明确失败，不自动reset或盲删。
- `scripts/lb status/url/stop/panic`接入私有通道：普通service inactive时仍显示/停止Coding窗口；url仅从当前external-ready窗口安全取址，未就绪/历史记录异常不回退输出其他工作区URL。stop/panic在Coding清理失败时仍处理普通服务，并返回失败，不能宣称整体关闭成功。`LB_CODING_STATE_DIR`仅支持隔离本机测试，默认真实路径保持受沙箱遮蔽。
- 原截止/到期/撤权由原本机控制器保持，停止途中或启动完成后都不会重建已删除凭据；daemon实例变化、归属安全错误或依赖核验失败终止本次试验，不尝试重启daemon。TLS校验禁用时启动前拒绝。额外文件写入若已进入系统调用仍不保证回滚，按任务版本/差异核对。
- 外网客户端结果分开：`external-ready`只是规则就绪；`lifecyclePassed`只证明本机生命周期，`success/externalMcpVerified`仍为false，不能据此宣布ChatGPT或外网关闭通过。新的真实受管unit与公网写入/命令仍待C2-C实测。

### 实际验证

1. 新增`test/coding-funnel.test.cjs` **15项**，全量最终均通过：计划/原截止/有界unit，预检变化拒绝，确认/摘要/TLS拒绝，私有通道认证/等待清理/旧boot拒绝，真实SDK写入与panic，清理不明保留阻塞记录，daemon变化，启动途中停止，错误unit属性拒绝，lb stop/panic、清理失败仍停普通服务，lb url安全取址/status不泄露token。MCP/Bash/bwrap/Unix通道实际运行，Funnel和systemd使用替身，未触发真实公网规则或daemon操作。
2. `nice -n 10 node --test --test-concurrency=1 test/coding-funnel.test.cjs test/coding-trial.test.cjs test/lb-startup.test.cjs`最后一次集中回归 **32/32通过，75.83秒**；之后补TLS拒绝用例并纳入下面最终全量。没有把32项写成包含后来新增用例的33项。
3. `nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` **342/342通过，250.07秒，失败/跳过0**；`npm run check`已纳入两个新入口并通过，`git diff --check`通过。初始联动测试6/10，4项因fixture只留20秒且原收尾本身预留20秒，在预检前自然到期；只调整本机正向fixture到60秒、保留到期/撤销断言，生产30分钟/预留收尾/权限未放宽。失败日志保留。
4. **真实只读CLI预检通过**：在实际选定根和私有daemon上执行`coding-funnel-trial.cjs --check`，退出0、code=CODING_FUNNEL_READY_FOR_REVIEW、ready=true、changesApplied=false、authorizationGranted=false、publicAccess=false。生成的截止UTC08:38:19.287/北京时间16:38:19.287只用于本机方案核验，**没有启动，不是授权窗口，不运行该历史方案**。下一次必须重新生成并立即核验摘要/实例/原截止。

私有证据`development-checks/c2b2-{target,target-v2,target-final,target-final2,full,check}.log`及`c2b2-real-readonly-check.json`，目录700/文件600；初始失败、中间10/10、集中31/31/32/32与最终342/342分开保留。真实预检没有运行新MCP或执行目标任务；先前真实工程链接失败基线和IMX415发热门禁保持。

### 当前状态与下一步C2-C

只读核对私有daemon仍PID4039/InvocationID c3cbd85c8dd44510bf0aeca619c0821b；业务MCP inactive/MainPID0，6793/18793/18794无监听，Linger=no。没有本次control登记、window目录或新的Funnel租约；最终读取当前普通配置只有Projs/model-test两个enabled条目，旧QA ID已不在配置中（不是enabled=true）；本轮没有新增/重建/启用QA，也未写普通配置。不能沿用旧段落“QA仍停用”作为当前事实。实际网络/依赖预检可读取项保持，策略路由dump不支持仍未核验。

**下一项为一次30分钟真实工程公网Coding验收，需owner明确批准并准备ChatGPT。** 就绪后再定原截止、新鲜运行--check，只有同一active daemon/摘要/空规则、业务停止才提交当轮受管临时unit方案；若设备已重启或daemon已停，先说明恢复范围，不通过BindsTo顺带恢复。提交后实查unit属性，再在私人终端用`scripts/lb url`取新地址。让ChatGPT只使用当轮插件，读取`docs/LOCALBRIDGE_C2_TASK.md`完成构建修复与生命周期测试；首轮只CPU、非Git工程不初始化仓库。完成或到期后撤销，保留改动/真实命令exitCode/jobId/错误证据，再独立外网确认health关闭。普通两个enabled业务工作区不额外公开，不新增或重建QA。

本轮已更新BEGINNER_GUIDE、BRIDGE_SERVICE、README与迁移方案；下方C2-B1“尚待联动/327项”均为历史阶段。

## 2026-10-22 当前：C2-B1本机真实工程控制器完成，327/327回归通过；尚未接公网

Owner“那么现在开始吧”授权继续本机开发。本轮完成真实工程有界执行后端与本机控制器，不启动Funnel、systemd单元或业务服务；真实工程仍只保留任务卡和此前文档准备，Completion Hub功能修复留给后续网页Agent验收。

### 实现与兼容性

- 新增`scripts/coding-trial.cjs`，**仅--local-check/--help，无公网入口**：复用选定真实根、私有临时单工作区配置，随机127.0.0.1端口，write/commands=true、shell/desktop=false；不读取/修改普通工作区配置、不复制工程。固定原绝对截止，最多30分钟，预留收尾；不自动续期。先做SDK工具发现/身份权限及实际沙箱printf，再开放本机取址文件。
- `src/server.cjs`的createApp新增可选codingGuard，固定id/root/token/原deadline与AbortSignal，按调用拒绝不同根、宿主模式、不同token、额外工作区或其他权限变化；调用方修改原描述对象不能延长期限。命令在实际spawn前再次检查窗口；配置异常失效关闭，控制器100ms检查配置/root归属变化。现有普通实例默认行为、工具名/参数/结果、publicReadOnly Schema和原publicGuard只读约束保持，未通过放宽认证/权限解决问题。
- SIGTERM/SIGINT走stop，SIGUSR1仅对应本控制器自己的panic；停止时先使内存约束失效并停止自己的作业，再禁用凭据、检查旧/新会话404、关闭后端。删除仅限归属核实的私有临时凭据目录，绝不删除真实根或回滚代码；已进入文件操作的写入不承诺事务回滚。
- 持久state使用`~/.local/state/localbridge-linux/coding-trials/`，实际私有目录700/文件600；临时config/offer删除，审计沿用2MiB轮换、jobs沿用24h/64MiB总量/8MiB单作业预算。不主动复制工程或源码到归档；命令输出仍可能包含源码或敏感信息，继续受此前受限归档约定约束。新窗口新凭据不自动承接旧授权或重跑命令。
- 原真实工程任务卡限定CPU模拟与轻量构建；没有运行摄像头/NPU/RGA/FFmpeg、安装依赖或改参考工程。

### 实际验证与失败记录

1. 新增`test/coding-trial.test.cjs` **10/10通过**：真实loopback SDK写入/沙箱长作业取消、自然到期、panic、配置撤权/损坏、旧新会话撤销、根/token/工作区/模式固定、原截止不可延长、spawn前拒绝、状态被替换为工程符号链接时保留工程，以及无效选项/权限拒绝。
2. 初始用例曾为2/8通过：本板`.local/state=775`被误当成可直接被组成员遍历，但外层`.local=700`实际阻止遍历；实现改为核验完整可达性与私有屏障，真正凭据锚点及子目录仍必须700，不chmod任何现有目录。另一用例把凭据目录设为假工程，先触发配置拒绝500；修正为独立合法替代工程，才验证固定根返回404。初始失败日志保留，最终没有删除失败场景或弱化实际凭据权限。
3. `nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` **327/327通过，257.49秒，失败/跳过0**；`npm run check`已纳入新入口并通过，`git diff --check`通过。全量包含真实loopback/Bash/bwrap及隧道替身，不能称为本轮公网测试。
4. **选定真实工程CLI实查通过**：在`/home/cat/Projs/yolo/rk3588_3d_semantic_perception_test`启动本机控制器，预检printf成功后只向本次ChildProcess发送SIGTERM；退出0、stopReason=stop，工具发现/权限/实际沙箱/旧会话404/新会话404 **5/5通过**，commandsStopped/backendClosed/credentialsRemoved/credentialRevoked=true。前后业务配置字节摘要、10份选定项目文件、根目录列表及原服务PID/InvocationID一致。这里只验证实际CLI停止与只读/printf预检；写文件/长作业取消在隔离fixture测试，不修改真实任务代码。
5. 实查runtime=`d9690dec-d4a7-41ac-9695-5408354b2184`、source=`sha256:3f06902cb7af971346ed53ee729a7a05803108d7cdd3ca28d8088620adb5f397`；因服务/package修改，源码快照已不同于先前只读窗口，后续客户端须重新记录，不沿用旧sourceId。不是Git提交或部署成功证明。

私有证据`development-checks/c2b-controller-{target,target-final,target-v2,full,check}.log`及`c2b-controller-real-project.json`，父目录700、文件600。target为初始失败，target-final为中间8/8，target-v2为最终10/10；不覆盖失败历史。真实工程Completion Hub原链接失败基线保持，不把本轮LocalBridge回归写成该项目116项测试已通过。

### 当前状态与下一项

业务MCP仍inactive/MainPID0，6793/18793/18794关闭；私有daemon仍PID4039/active，Linger=no；原配置与QA保持，临时window目录已清除。没有开放公网或实际Funnel写入调用。

| 优先级 | 下一项 | 边界与验收 |
|---|---|---|
| P0 / C2-B2 | 接入受管Funnel与所属临时unit的停止/panic路径，并做本机集成回归。 | 复用既有固定私有身份/归属/前台规则，不使用合成只读trial变更权限；新鲜预检、原绝对截止、依赖异常/权限撤销和关闭失败报告。当前`scripts/lb panic`未管理此独立控制器；补齐前不开放真实工程公网。实际守护进程启停或新公开仍另行明确。 |
| 随后 / C2-C | 新30分钟窗口，让ChatGPT读取真实任务卡，修复hub构建与生命周期测试。 | 就绪后与owner确认窗口和客户端配合；只公开选定根、强制沙箱、原QA停用，不公开原全部enabled工作区。保留工程修改和实际失败/成功证据，最后独立外网确认关闭。 |
| 后续 | 日常业务入口、按需无登录保活、worker正式接入。 | 沿用下方总览优先级；本机控制器完成不等于以上生产能力已实现。 |

已更新BEGINNER_GUIDE、README全量基线和迁移方案；后续读到下方“尚待本机实现/317项”应视为历史阶段，以本节为准。

## 2026-10-22 当前总览：C1-B已通过，C2-A本机Coding闭环复验完成

当前版本`0.5.2-dev`、Agent体验9。项目已具备远程Coding核心工具，处于“功能可用、分范围验收与部署”的开发阶段。此节为当前总览；下方各日期记录保留历史事实，不以旧的“当前/待完成”段落覆盖本节。

### 已实现与尚未完成

| 能力 | 实现及验证状态 | 当前边界 |
|---|---|---|
| MCP连接与权限 | Streamable HTTP、工作区token、工具Schema、结构化错误、审计与本机权限管理已实现；ChatGPT/Arena有历史实际反馈，最新受管入口由ChatGPT完成只读验收。 | 无OAuth；不能把旧Arena结果当成本轮Funnel实测。权限描述不等于任意任务授权。 |
| 文件与代码编辑 | 目录/查找/搜索、分页读取、SHA版本写入、补丁预览/冲突处理、Unicode/BOM已实现并回归。 | UTF-8文本/大小限制仍生效；真实工程并发编辑须协调和版本校验。 |
| Shell与Git | 沙箱/宿主模式由本机配置决定；jobId、超时、取消、输出分页、只读Git status/diff已实现。 | shell=false不能降级；不是交互终端。没有专用Git提交/推送工具；通用命令仍可能修改仓库，不用只读Git工具的名称推断Shell权限。 |
| 完整Coding闭环 | 历史ChatGPT已验证受限文件/命令闭环与同实例跨对话恢复；本轮再次用真实loopback MCP+官方SDK验证失败→补丁→成功→差异→计划，以及运行作业换会话不重跑。 | 本轮为小型合成工程；新的受管Funnel真实业务写入/命令验收未完成。 |
| 状态与日志 | 工作区内计划文件、同服务跨会话作业查询、24h/64MiB总量/8MiB单作业受限归档已实现。 | 确认的完成结果可跨服务重启查询；运行进程不能靠归档保活，未知结果不自动重跑。 |
| 固定HTTPS与生命周期 | Quick/Named/Funnel适配、受管私有daemon、本机归属/维护检查、原绝对期限/撤销及清理已实现。Funnel同域名CLI重连、自然到期、最新受管只读公网和独立外网关闭均有分别记录。 | 业务正式切换未实施；公开到期关闭是保留的安全策略，固定域名不等于无限公开。板端公网回访与偶发首连问题仍未根因定位。 |
| 桌面与Skills | 可选X11/AT-SPI工具及只读Skills发现已实现。 | 本轮不验证桌面；不是Wayland或root管理系统。 |
| 持续运行 | 独立worker仅有本机原型。 | 未接入正式执行层；退出最后登录保活、开机恢复、跨设备重启恢复未验收/未部署；无常驻自主分析改代码的Controller。 |
| 隔离 | 文件工具路径保护、命令bubblewrap、凭据掩蔽已实现。 | 沙箱保留部分宿主只读视图，不是严格跨项目读取隔离；独立低权限身份等重大改变另行评审。 |

### 本轮下一步选择与实际完成：C2-A

优先把验收重心从重复只读联网转向完整开发任务。复用现有`scripts/qa-check.cjs`，不新增工具或复制真实工程；在停用QA内只创建小型临时子目录与独立loopback实例，不修改业务配置、不打开公网。

- **验收器补全：** 首次写入前校验`connection_info/workspace_info`的运行实例、源码、工作区根及沙箱/写权限；两次换会话后重新核验。每条闭环命令和异步作业完成后断言`sandboxed=true/executionMode=sandbox`。结果补充runtime/source、执行模式及`processRestartTested=false/publicMcpTested=false`，保留明确范围。
- **回归：** `test/setup.test.cjs`补充报告身份/范围、首次写入前已检查权限和三会话检查次数断言；继续检查配置未变、只删除临时子目录及错误配置拒绝。
- **文档：** README修正仅Quick Tunnel及141项旧基线，说明Quick/Named/Funnel、固定地址与期限/保活分离；BEGINNER_GUIDE第5节补充可重复的本机闭环命令及证据解读。
- **本板实际复验：** QA `42062c3b-a473-4451-80bf-76cb12dcdd58`保持停用；09:25:27–09:25:31，官方SDK实际48次工具调用通过，三会话同实例，15类检查通过。包括Python两测试先失败一项、版本补丁后2/2通过、只读Git差异、计划更新、归档分页、运行中换会话以及执行标记仅一次。临时仓库中的本机Git初始化/提交仅构造测试基线，不修改业务仓库或增加远端Git能力。
- **证据：** 私有`~/.local/state/localbridge-linux/development-checks/c2-20261022-qa.json`，runtime=`2c7a0000-079a-4ba4-986e-1f360ff1f8a0`，source=`sha256:82483f9ddf737119a99d091fc2eb654b00097194bbc5debbd907d2aa1fe05338`。仅验收器/文档改变，服务源码快照未变化；这不是Git提交标识。
- **测试命令/结果：** `nice -n 10 node --test --test-concurrency=1 test/setup.test.cjs` **4/4通过**，包含实际loopback/Bash/bwrap；`nice -n 10 node scripts/qa-check.cjs 42062c3b-a473-4451-80bf-76cb12dcdd58`所对应`checkQa`接口复验通过，并由本机包装检查配置字节、QA根目录列表、停用状态均未变；`npm run check`与`git diff --check`通过。日志`c2-20261022-{setup,check}.log`及JSON均私有600。本轮没有重跑此前317项全量，不将旧全量记为本轮结果；没有新的公网/网页调用。
- **结束状态：** 业务MCP inactive/MainPID0；6793/18793/18794无监听；私有daemon仍PID4039，Linger=no；QA配置及原根目录文件保持，临时子目录已清除。未启停真实daemon、未安装业务依赖drop-in。

### 下一步优先级与完成门槛

| 优先级 | 下一项 | 具体完成门槛 |
|---|---|---|
| P0 / C2-B | 真实工程及任务已选定，任务卡/失败基线已准备；下一项是最小业务验收控制器的本机开发与回归。 | 仅选定工程的独立配置，真实文件保留，验证沙箱、原截止/撤销/清理；不修改原只读trial权限、不公开全部enabled工作区、不启用QA。完成后才确认新窗口。 |
| P0 / C2-C | 在明确窗口用同一ChatGPT插件完成读→改→沙箱测试→Git差异→计划更新。 | 正常与错误恢复均有真实调用证据；记录runtime/source/jobId/exitCode，结束撤销并核对外网关闭。真实项目无Git时如实报告，不擅自初始化。 |
| P1 / 日常业务入口 | 根据C2结果落实固定Funnel日常启动、公开期限和维护流程。 | 使用已验收的归属/撤销路径；先完成业务部署评审，不把合成试验脚本当生产启动器。 |
| P1 / B4-B（按需） | 退出最后登录后的保活。 | 明确是否确需linger、独立观察与回退后单独验证；目前可保持登录继续Coding，不以此阻塞C2。开机启动另行决定。 |
| P2 / worker | 评审本机原型接入正式服务，解决普通MCP维护重启中运行作业的连续性。 | 正式集成前审查进程归属及stop/panic/到期/撤权终止；设备重启不自动重跑。 |
| 持续跟踪 | 板端回访/偶发首连、跨客户端差异、严格读取隔离。 | 保留复现证据；诊断不关闭TLS/认证、不放宽沙箱。隔离架构修改先讨论，不用猜测性补丁替代证据。 |

### C2-B → C2-C执行单（待选工程，不代表已公开）

1. **Owner提供任务卡：** 工程绝对路径、一个具体改进目标、允许修改的文件/目录、已有轻量测试命令、禁止操作。日常复用真实工程，不复制大目录；缺少合适任务时先只读勘察再建议，不人为给真实工程植入故障。
2. **Codex本机准备：** 核查工程实际根/Git顶层/现有改动、项目指引、测试依赖与设备负载。Git命令使用只读status/diff，不初始化、提交或清理。确定沙箱能访问所需依赖；硬件/摄像头/NPU类任务不作为首轮默认项。不运行项目中未经审查的安装/启动脚本。
3. **补齐业务验收启动路径：** 现有funnel-trial及managed-funnel-check只适用于合成只读试验，不能把权限改成可写继续使用。基于已有服务/Funnel组件准备仅选定真实根的一工作区独立配置及有界控制器，在本机验证认证、沙箱、绝对到期、stop/panic/撤权、凭据撤销和清理；不新增远程授权工具、不改变普通业务配置。不能复用只读清理逻辑删除真实工程。涉及生命周期语义变化先评审。
4. **公开前交接：** 给出实际工作区名/根、write=true/commands=true/shell=false/desktop=false、启动/截止时间和收尾操作；单独确认一次30分钟公网窗口及客户端就绪后才启动。若daemon已停或设备重启，先说明所需恢复范围。原QA停用，现有两个enabled业务工作区不因本轮被一并公开。
5. **Owner网页操作：** 在私人终端获取当轮地址，添加ChatGPT自定义MCP；按本项目已验证的方式选择No authentication，URL本身包含bearer凭据。先核对connection/workspace与Git基线，再完成约定任务，按同一jobId查询命令直到结束。不切换插件、不上传地址/令牌；首轮不混入断网、重启、跨服务保活测试。
6. **验收/收尾：** 以最小补丁、约定测试真实exitCode、Git差异/非Git文件对比、PROJECT_PLAN实际更新及错误恢复证据判断。约定截止前留足归档/清理时间，截止不自动延长。仅撤销临时入口/凭据/进程与验收状态，保留工程变更供owner审查；外网核验关闭后登记通过/失败/未测项。

2026-10-22任务卡已落地：owner选定`/home/cat/Projs/yolo/rk3588_3d_semantic_perception_test`，要求读取规划执行任务。本机核对项目第7节，选定Host-only completion生命周期回归。已写入工程`docs/LOCALBRIDGE_C2_TASK.md`并更新其PROJECT_PLAN；读取发现既有hub草稿已被Flow引用，但CMake及Python编译列表遗漏hub.cpp。实际针对性unittest退出1、setUpClass链接失败、Ran 0 tests；第二次取得编译stderr确认undefined reference，未把历史116/116当当前通过。尚未修改功能代码，保留给ChatGPT作为真实Coding验收任务。

私有证据`development-checks/c2b-20261022-project-baseline.log`及`c2b-20261022-linker.log`；`c2b-20261022-project/baseline.json`和9份选定文件快照共88,889字节，700目录/600文件，仅为非Git工程的修改前比较，不复制完整工程。设备检查可用内存约6.7GiB，负载1.70/0.94/0.40，顺序纯CPU短编译，没有设备IO。任务范围和禁止操作继承工程明确的IMX415发热门禁；owner“禁止操作：无”不被解释为已解除真实摄像头/NPU暂停。

**下一步实际待办：** 准备可复用既有认证/沙箱/Funnel但仅一个真实根的有界验收控制器；安全语义是退出时只撤销凭据/入口/进程和临时状态、永不删除真实根。仅本机实现和回归；若需要改变现有停止语义先评审。就绪后才确认新的30分钟公网窗口。当前未创建可写公网配置、未开启入口或启动业务MCP；QA保持原状态。文档diff检查通过，项目测试的已知失败如实保留。


## 2026-10-22 当前：C1-B受管合成只读公网验收全流程通过，入口已关闭

本次owner明确允许“恢复并测试，现在可配合”。核验并恢复同一私有身份后，按新窗口原绝对截止UTC01:10:34.883/北京时间09:10:34.883执行；08:55:45 external-ready，09:10:14.901自动开始预留收尾，09:10:15.175关闭，09:10:15.924最终核验完成。观察控制器实际14分42秒退出0；没有人工提前停止或续期。

- **真实网页客户端：** mcp-testing3反馈6次调用全部通过，运行实例/源码/文件版本与本机基线一致，权限只读、列目录、hello/missing/hello、中文emoji及错误后恢复正确。missing requestId=`c22b58e0-4fcf-470b-9b39-978f89601284`在本次审计中找到read_file的tool.requested/tool.error记录（北京时间08:59:01–08:59:02）。审计仍标not-attested，不把对应关系当作客户端密码学身份认证。
- **真实本机生命周期：** 原绝对截止未变，stopReason=expired，12/12检查通过；原/新loopback会话均404，credentialRevoked/credentialFileRemoved/backendClosed/fixtureRemoved/windowClosedCleanly/lifecycleJournalComplete=true，cleanup=verified。实际挂载层级cgroup已空，自己的临时试验/观察unit、规则、租约、取址文件及fixture清理确认。journal=closed-cleanly-recorded、ownerState=not-running；deadlineReached=false是为原截止预留20秒收尾的结果，不表示刷新或人工提前结束。
- **当前设备：** daemon PID4039/InvocationID=`c3cbd85c8dd44510bf0aeca619c0821b`保持，owner/socket/同节点/安全偏好/空Serve-Funnel规则再核验通过；本轮前后受管完整基线一致。业务MCP inactive/MainPID0，6793/18793/18794关闭，QA停用、Linger=no，登录仍在。配置/两个unit/manager环境及可读取路由/DNS摘要保持；策略路由规则dump仍未核验，不宣称所有系统网络状态已证明不变。
- **独立外网关闭（已确认）：** owner已答复同一healthz“无法访问或不再返回健康JSON”；没有重开入口。acceptance-summary.json的独立外网证据已补齐，整体本次验收overallPassed=true。原程序报告保持不变，完整MCP地址及令牌未进入文档/日志，临时取址文件已删除，本次旧插件地址不可继续使用。

程序外网模式仍保持success=false、externalMcpVerified=false，子unit退出1是该模式不自证客户端成功的约定；外层实际生命周期通过与owner客户端报告分开，不改写原程序报告。本机SDK包含拒绝写入负向检查、观察者另有3次只读基线，不把这些计作owner所报告的6次网页调用。

私有证据目录`~/.local/state/localbridge-linux/development-checks/c1b-928d4145-e05b-4434-a269-33c3bdbc94cb/`（700，文件600）：metadata/stdout/stderr、client-feedback.json、external-close-confirmation.json和acceptance-summary.json；恢复证据stage6c1b-20261022-recovery.json另存。本轮产品实现/测试代码未变，不重复317项本机套件，不把此前自动化记成本轮实网；本轮为真实受管systemd/daemon/loopback协议、owner网页MCP反馈及原截止收尾证据。

| 状态/优先级 | 下一项 |
|---|---|
| 已完成 | C1-B同身份恢复、受管依赖/原截止实查、真实网页MCP读取/错误恢复、自然到期收尾12/12、独立外网关闭；证据分开归档，本次全流程通过。 |
| P0 / C2准备 | 明确真实工程、希望完成的小任务、公开的具体工作区和权限，再做小型读代码→修改→沙箱运行/测试→只读Git差异验收；复用授权工程，不复制大目录或重做只读轮次。常规lb公开全部enabled工作区，启动前逐一确认，不能因本次合成只读通过自动公开现有两个业务工作区。 |
| 待选择 / B4-B | 真正无登录保活仍未实施；保持至少一个登录/供电在线可继续短期测试，长期需求与linger独立讨论。 |
| 未通过范围 | 生产业务公开/命令写入与长期coding、开机自动恢复、跨设备重启任务/worker连续性均不由本次只读通过自动扩大。 |

本轮文档diff检查和凭据字面量检查通过；最终daemon/业务服务、端口、租约、QA及linger状态已复查。下方“窗口进行中/尚待到期”为本次此前阶段；以本节及最终证据为当前状态。


## 2026-10-22 当前：C1-B客户端只读通过，等待原期限自然收尾及外网关闭确认

Owner明确答复“允许恢复并测试，现在可配合”后，本轮获准核验并恢复同一私有身份，再进行一次最多15分钟合成只读公网测试。仅清理核验归属的旧boot socket、启动原手动unit、绑定新实例刷新owner；恢复7.84秒，通过历史节点ID比对、同节点在线/安全偏好/空规则和原配置/unit/网络可见基线核验，没有重新登录或创建身份。恢复后daemon PID4039、InvocationID=`c3cbd85c8dd44510bf0aeca619c0821b`，boot=`1ae53a3b-8c0b-4fe5-82b2-aed3adc0b72c`。

公网窗口原截止为北京时间09:10:34.883（UTC 01:10:34.883）；08:55:34开始准备，08:55:45进入external-ready，预计09:10:14左右预留20秒开始收尾。没有自动续期。临时受管unit=`lb-managed-funnel-cdec3b7b-cedb-464e-9cea-1edc867d48aa.service`，实际BindsTo/After关联专用daemon、Restart=no、KillMode=control-group、UMask=0077、Nice=10及原运行上限核验通过。外层临时观察控制器有960秒上限、无自动重启，不是持久安装。

只公开18794上的合成只读工作区，启动前新鲜摘要/同一daemon与原截止核验通过，原loopback SDK预检及观察者的三项只读基线通过；板端公网自检仅保留诊断。业务工作区/QA权限、原服务unit、路由/DNS/SSH及Linger=no保持，不启动业务MCP、不进行新的daemon中断。Owner已反馈mcp-testing3网页连接6次真实调用全部通过；runtime/source/文件version与本机基线一致。ENOENT requestId=`c22b58e0-4fcf-470b-9b39-978f89601284`，其后读取恢复、权限/Unicode/内容版本检查通过。未写入、执行命令或Git。该结果作为owner提供的真实客户端证据归档，不改写程序externalMcpVerified=false；审计关联待收尾摘要核对。

本次真实后端基线：runtimeInstanceId=`1b5bf0ed-26d4-4c8b-9eae-d8877baab2af`，sourceId=`sha256:82483f9ddf737119a99d091fc2eb654b00097194bbc5debbd907d2aa1fe05338`，hello.txt version=`sha256:cd812e1d816c9fbabdafdf335c0c12c9579b05ed4d3550c3ac2e38b4fe358322`。sourceId为服务源码快照，不是Git提交。已通过私人终端取址命令与仅本次插件的只读提示词交接，未展示或记录完整MCP地址/令牌。

证据均在私有700目录，文件600：`development-checks/stage6c1b-20261022-recovery.json`及`development-checks/c1b-928d4145-e05b-4434-a269-33c3bdbc94cb/`中的metadata/stdout/stderr。metadata只保存取址文件路径，不保存mcpUrl。最终报告尚未产生；当前阶段不算验收通过。

| 待完成 | 门槛 |
|---|---|
| 客户端实际调用（已通过） | owner已报告指定连接6次调用，权限/runtime/source/hello版本及错误恢复与基线匹配；client-feedback.json保留证据。 |
| 收尾与本机复查 | 到期或测试完成后按归属撤销本次入口/凭据，核验旧/新会话404、后端/端口关闭、规则/租约/取址文件/fixture清除、实际cgroup清空、原daemon/配置/权限/网络可见状态保持。 |
| 独立外网关闭 | owner无痕打开同一healthz不再返回健康JSON；缺少证据时记录待补，不宣布整体通过。 |

下方“待恢复确认/daemon inactive”为本轮授权前历史快照。


## 2026-10-22 当前：C1-B启动前核查发现设备重启，等待恢复范围和客户端就绪确认

按owner“执行下一步”进入C1-B启动前检查。当前boot=`1ae53a3b-8c0b-4fe5-82b2-aed3adc0b72c`，私有daemon与业务MCP均inactive/MainPID0，6793/18793/18794无监听，Linger=no，cat仍有c1/c2登录。未启动任何服务、未公开、未删除socket或改owner/身份。

实际运行`managed-funnel-check.cjs --check --origin https://localbridge-rk3588-lab.tail71b277.ts.net --minutes 15`返回`DEPENDENCY_MANAGED_POLICY_UNVERIFIED`、ready=false、changesApplied=false、authorizationGranted=false，符合daemon已停止的预期，不是317项回归的功能退化。旧owner来自上一boot，state为600；socket为原类型残留，/proc/net/unix同路径行数0，同用户进程清单未发现tailscaled/cloudflared，维护锁及Funnel租约不存在。这些只是只读快照，不能用历史PID发信号或据此跳过恢复时的完整归属核验。

C1-B原范围仅复用active daemon，不包含重启后的恢复；已向owner合并询问：是否允许核验后恢复同一私有身份（必要的旧socket清理、手动启动原unit、刷新owner，不重新登录），成功后开启一次最多15分钟合成只读公网窗口，以及现在能否使用ChatGPT/Arena即时配合。**答复前不恢复、不公开；新窗口未开始计时，不沿用旧截止/旧摘要。** 可选择只恢复私有daemon而暂不开公网，或保持关闭。业务/QA、网络、linger和生产drop-in保持不变。

私有证据`~/.local/state/localbridge-linux/development-checks/stage6c1b-20261022-initial-review.json`（600）保留本次拒绝；昨日317/317和43/43属于已完成的本机回归，未为本次只读/文档检查重复执行，不能改写为本次公网通过。文档diff检查通过。

| 顺序 | 下一项 |
|---|---|
| 当前门槛 | 等待恢复范围和客户端就绪的明确答复；保持关闭。 |
| 获准后 | 再核验旧boot/目录/socket/无其他进程、原unit及配置摘要；仅恢复同一私有身份并刷新owner。需要登录/身份变化、未知规则或安全核验失败则停止，不创建新身份或循环重启。 |
| 恢复且准备好后 | 在新的明确15分钟窗口内绑定当前实例/源码/原截止，执行受管临时只读方案，客户端按迁移文档提示词测试；自然到期或提前撤销并独立外网确认关闭。 |
| 后续 | 无登录保活B4-B及真实项目C2仍独立评审，不因本次恢复自动启用linger或公开业务。 |


## 2026-10-21 当前：C1-A受管公网验收本机准备完成，尚未公开

本轮仅实现并验证本机准备，未执行systemd-run生成方案、未启动MCP/Funnel或启停真实daemon。继续保持登录、Linger=no，业务/QA权限和网络设置不变。只读实机预检确认daemon PID17905/InvocationID=`cf109110460a44fc911d72c052693799`可复用、同节点/安全偏好/空规则、业务服务停止和相关端口关闭；ready仅表示当前快照符合条件，不是公开授权。

### 确认缺口与修改

- 旧合成试验脚本可以复用受管私有身份和原凭据撤销/清理路径，但现有私有Stage6控制器没有生成针对受管daemon的BindsTo/After关系；启动后才用相对windowMs计算期限，不能直接绑定外层已批准的绝对截止。
- 新增`scripts/managed-funnel-check.cjs`：**只有--check/--help，没有--run**。组合受管归属/配置/业务停止检查与原trial预检，前后二次快照一致才返回摘要和唯一临时unit方案。方案绑定固定daemon、BindsTo+After、Restart=no、KillMode=control-group、UMask=0077、Nice=10、运行上限及TLS验证；不复制代理/令牌到命令参数、不创建unit、锁或试验目录。
- `scripts/funnel-trial.cjs`新增兼容的`until`/CLI `--until ISO`：使用外层绝对截止；过期、非规范时间或超过所选8/15/30分钟上限时在准备前拒绝。原选项、确认值及默认8分钟行为不变，失败恢复不能刷新原期限。计划生成剩余不超过60秒时拒绝，防止RuntimeMaxSec=0成为无上限。
- 新增11项针对性回归，覆盖受管方案、拒绝未知目标/失效预检、时序漂移、固定截止与实际loopback到期收尾；静态检查纳入新入口。

### 使用与实际边界

只读可复用命令：

```bash
LB_TAILSCALE="$HOME/.local/opt/tailscale-1.104.1/tailscale" \
LB_TAILSCALE_SOCKET="$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock" \
node scripts/managed-funnel-check.cjs --check \
  --origin https://localbridge-rk3588-lab.tail71b277.ts.net --minutes 15
```

`MANAGED_TRIAL_READY_FOR_REVIEW`、`changesApplied=false`、`authorizationGranted=false`为本机准备成功；plan.command/args是待审查数组，**本轮未执行**。reviewDigest用于比对快照，生成器不会替外部启动器强制执行摘要校验；必须在新授权窗口内立即重新预检/核对相同实例、摘要和原截止，维护期间禁止并行管理，不直接运行历史stage6-run.py或过期plan。不自动恢复daemon、不启用业务drop-in。启动后的systemd依赖/期限/清理仍需C1-B实网验收。

首次全量为316/317，既有6秒自然到期测试在loopback首次initialize前已经到期并按规则清理，未生成取址文件，不能记通过。该测试预算涵盖真实源码扫描/启动，在本机竞争负载下不足。仅将本机用例窗口调为16秒，保留自然到期、取址删除、后端/fixture清理全部断言，并增加所有阶段deadline相同的断言；新外层截止用例也留足预检预算、继续验证早于名义窗口自然结束。生产8/15/30分钟上限、认证/权限及计时逻辑未因此修改。初始失败日志原样保留，最终结果另记。

最终验证：针对性43/43通过（104.69秒）；`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`全量317/317通过（253.52秒，失败/跳过0）；`npm run check`、`git diff --check`通过。首次316/317失败及修正前后的日志分开保留，不覆盖首轮失败。前后两次真实只读受管预检均ready、reviewDigest和daemon实例一致，changesApplied=false/authorizationGranted=false；没有执行生成的启动方案。新测试的Funnel/CLI使用替身，协议部分为真实loopback；没有真实公网SDK/ChatGPT调用。本机真实只读预检证据`development-checks/stage6c1a-managed-review{,-final}.json`（600、父目录700），含预备参数与源码标识，不含完整MCP地址/令牌；正常工具调用不保证返回requestId，不能补造。当前策略路由dump仍不支持，保留未核验。

私有持久日志：`stage6c1a-target{,-final}.log`、`stage6c1a-full{,-final}.log`、`stage6c1a-check{,-final}.log`均在`~/.local/state/localbridge-linux/development-checks/`，不入Git；最终版文件为`-final`后缀。

| 优先级 | 下一项与范围 |
|---|---|
| 已完成 | C1-A只读受管预检/方案生成、外层绝对期限兼容、固定回归、窗口执行单和客户端提示词。 |
| P0 / C1-B（需新窗口） | owner明确批准一次15分钟受管合成只读公网测试，并准备好ChatGPT或Arena即时配合；新鲜预检后仅18794合成只读MCP，固定受管身份，保留至少一个登录。核验依赖/原截止、真实客户端读取及ENOENT恢复，然后自然到期或提前关闭并独立外网确认。不进行新的daemon中断，不公开业务/QA。 |
| 待owner选择 / B4-B | 无登录保活仍未选择/未验证；按既定独立观察和回退方案另行评审，当前Linger=no。 |
| P1 / C2 | C1-B通过后明确真实工程公开范围，再做小型读→改→沙箱运行/测试→只读Git差异；本轮不部署生产。 |


## 2026-10-21 当前：B4-A只读清点与保活评审完成，未修改linger

本轮按规划只读清点cat的用户服务、登录会话及logind实际配置；没有启停daemon/MCP、安装unit、开公网、启用linger或退出任何会话。B3真实本机13项通过结论保持，当前daemon PID17905/InvocationID=`cf109110460a44fc911d72c052693799`保持；业务MCP停止，6793/18793/18794关闭、QA停用。

### 设备实查（2026-10-21 15:24）

| 项目 | 实际结果与含义 |
|---|---|
| 登录会话 | c1为gdm-autologin/X11桌面登录，c2为sshd/tty远程登录，均为cat的active会话。仅关闭SSH仍有桌面登录，不能视作最后登录退出。 |
| logind | Linger=no；D-Bus有效值UserStopDelayUSec=10000000（10秒）、KillUserProcesses=false。10秒是用户服务管理器退出延迟配置，不能当作命令保活承诺；会话进程回收与user@服务生命周期须分开判断。 |
| 启用的用户unit | enabled 10项，enabled-runtime 0项：pulseaudio.service、tracker-miner-fs.service、ubuntu-report.path，以及dirmngr、gpg-agent相关、pk-debconf-helper、pulseaudio共7个socket。 |
| 运行中的用户service | 39项，包含GNOME/桌面服务、音频、索引、DBus/密钥代理激活相关及私有daemon；当前已加载timer 0项。各单元仍受自身会话依赖、条件和激活规则约束。 |
| default.target | Wants=pulseaudio.service、ubuntu-report.path。启用linger会延长整个用户管理器的生命周期，评审范围不能只计算LocalBridge一个进程。 |
| LocalBridge单元 | daemon/MCP均static、没有业务drop-in，WantedBy/RequiredBy为空；daemon active，MCP inactive。保持当前配置时，启用linger也不等于自动启动这两个unit或自动公开。 |

依据：systemd 245.4-4ubuntu3.24实机D-Bus/单元快照，并对照[systemd v245 loginctl文档](https://raw.githubusercontent.com/systemd/systemd/v245/man/loginctl.xml)和[v245 logind.conf文档](https://raw.githubusercontent.com/systemd/systemd/v245/man/logind.conf.xml)。当前无linger、真无登录时用户管理器可能按配置退出；**本轮没有实施最后登录退出，不能将预期行为写成实测通过或失败。** KillUserProcesses=false不改变这一验收缺口。

### 建议与边界

近期C1窗口可按“至少保留一个cat登录、开发板不断电/不休眠”的条件准备，Linger继续no，减少对当前桌面环境的影响。此为短期试验条件建议，**owner尚未作出长期退出登录保活策略选择**。若要日常无人登录仍提供服务，再明确批准B4-B启用linger和受控logout；不为准备C1擅自修改它，也不强制将daemon改为root/system服务。

B4-B可审查的执行单与失败回退已写入迁移方案顶部：另行批准最多10分钟仅本机窗口，事先建立cat会话/用户管理器之外的独立管理员观察通道，手动退出SSH和GNOME全部cat会话，记录Sessions持续为空且超过10秒延迟和安全余量后daemon身份/owner/socket/空规则保持；恢复登录后复核服务/配置。gdm自动新建会话、观察通道中断或无法证明零会话时记未验证，不能关闭GDM、kill/terminate-user或断电补造证据。回退先恢复cat登录和控制通道、确认自己变更且原值no，再撤销自己的试验入口并按既定流程恢复no；不依靠被测cat管理器执行唯一的定时回退。

只读证据：`~/.local/state/localbridge-linux/development-checks/stage6b4a-readonly-inventory.json`（600，目录700），保存筛选后的会话/单元名、logind值及前后daemon标记；完整基线前后一致。未记录环境/凭据正文、地址令牌或远端IP。补查enabled-runtime=0、两个unit的static/无drop-in及原依赖保持。没有修改实现代码，不重复上一轮306/306自动化或B3实机启停；本轮只读核查、文档检查与`git diff --check`通过。

| 优先级 | 下一项与授权范围 |
|---|---|
| 已完成 | B4-A只读会话/用户unit清点、两种保活选择、真实logout证据门槛与失败回退设计；不宣称B4-B已通过。 |
| P0 / C1-A | 仅本机核对/完善现有受管合成只读公网验收的启动预检、原截止与收尾路径，形成可复用命令/客户端提示词。试验设计暂以保持登录为前置，不新开公网，不启用linger、不动业务/QA。沿用既有适配器，只有确认的缺口才改代码。 |
| 待owner选择 / B4-B | 若需退出全部登录保活，再单独批准linger及有独立观察/回退的本机logout窗口；未选择时保留no和未验证状态，不阻塞C1-A准备。 |
| P1 / C1-B | 本机准备通过后，另行明确有绝对期限、用户可配合的受管合成只读公网窗口；保持登录是当前方案条件，不能扩大为无人登录已验证。 |
| P2 / C2 | 公网受管验收后，逐一确认真实工程公开范围，执行小型读→改→沙箱运行/测试→只读Git差异任务；不启用QA或复制大工程。 |


## 2026-10-21 当前：Stage6-B3-B真实本机复验通过，公网保持关闭

本轮按owner“执行下一步任务”执行新的最多10分钟本机维护复验，仅操作固定私有daemon和自己的临时loopback只读MCP。北京时间15:14:06开始，原绝对截止15:24:06；15:14:22完成（15.65秒），临时控制器退出0并回收。没有修改实现代码、重装unit、安装业务drop-in、启用linger或开放公网。

### 实际验证结果：13项全部通过

1. 新鲜预检确认当前daemon/owner/socket归属、同节点在线、安全偏好、空Serve/Funnel规则、业务服务停止和端口关闭；配置/unit/源码/环境/可读取网络基线绑定本次摘要，不复用历史摘要。
2. 临时真实MCP仅绑定随机loopback端口，合成只读工作区的权限、中文内容和source标识通过真实SDK检查。
3. **真实daemon停止一次后，临时MCP随停、端口关闭、实际挂载层级子控制组为空。**
4. **同身份daemon启动一次后，临时MCP仍停止；显式启动临时MCP后复读成功。** MCP的runtimeInstanceId改变，sourceId、文件version与内容保持。没有自动重新公开或自动启动业务MCP。
5. 恢复就绪只读检查共6次，最后`OWNER_REVIEW_READY`；stopAttempts=1/startAttempts=1、restored=true、parentState=verified-active。上一轮补丁在此次实机恢复过程中得到验证，不是通过重复启动daemon达成。
6. 临时MCP/控制器unit、配置/token及fixture清理已核验，fixtureRemoved=true/cleanupVerified=true、维护锁与Funnel租约不存在。同节点ID和预检不变量保持，工作区/QA权限、两个服务文件、manager环境及可读取路由/DNS摘要未变。

当前真实daemon active/running，PID17905、InvocationID=`cf109110460a44fc911d72c052693799`，同boot `ae135116-150b-4671-b9bc-81dc5a091559`；owner已由验收器绑定新实例刷新。业务MCP inactive/MainPID0，6793/18793/18794无监听，QA停用、Linger=no。未启用开机启动，设备断电或退出全部登录后的连续性不在本轮证明范围。

**证据边界：** 这是实际systemd+私有Tailscale daemon+loopback MCP/官方SDK的本机端到端通过，不是公网、ChatGPT/Arena、logout或业务coding测试。策略路由规则dump仍被内核拒绝，明确未核验；可读取网络摘要保持不能代替该项。上一轮失败报告原样保留，不覆盖、不改称通过。

私有证据`~/.local/state/localbridge-linux/development-checks/stage6b3b-r2-real-local.json`（600，目录700）记录绝对截止、前后实例、不变量、13项结果、6次就绪检查与收尾；临时控制器`lb-managed-check-20261021-b3b-r2.service`已回收。可复用入口为`scripts/managed-dependency-check.cjs --check/--run`；复验通过不授予后续任意中断或公网权限。

本轮仅新增私有执行记录及文档，未改实现/测试代码；不重复执行上一轮已经通过的306/306全量和43/43针对性，二者属于上一轮自动化证据。本轮真实13项、服务/端口/锁/配置检查及`git diff --check`通过，无令牌进入项目文档。

| 优先级 | 下一项与限制 |
|---|---|
| 已完成 | B1受管交接、B2合成依赖真实本机验收、B3真实daemon依赖停止/同身份恢复/显式MCP复读；B3首轮失败及补丁后的本轮通过分别保留。 |
| P0 / B4-A | 只读清点cat用户的服务和登录会话，明确退出所有登录后是否仍需运行、linger影响和回退；先形成可审查方案，不启用linger、不退出当前会话。若接受保持登录，可明确保留no，继续C1。 |
| P1 / C1准备 | 设计受管身份下有绝对期限的合成只读公网验收；开始前另行明确新公开窗口和客户端配合。固定主机名/公网期限/最后登录存活分别验证，不重复无变化的大套读取。 |
| P1 / B4-B（按需） | 仅在明确需要且批准后启用linger并做真正退出全部登录的独立观察/回退；不以断电或退出单条SSH替代验收。 |
| P2 / C2 | 选定并确认真实项目公开范围，完成小型读代码→修改→沙箱运行/测试→只读Git差异任务；QA保持停用，不复制大工程或顺带提交推送。 |

下方“B3未通过/daemon PID10905”为此前阶段快照，以本节和实时只读状态为准。


## 2026-10-21 当前：Stage6-B3-B真实维护发现恢复时序问题，已补本机修复

本轮按owner“执行下一步任务”推进此前明确的最多10分钟本机维护范围：恢复同一私有身份，再停止/恢复真实daemon各一次，临时MCP只在loopback运行。不开放Funnel、不安装业务drop-in、不改业务/QA、网络或linger。维护绝对期限为北京时间14:59:48–15:09:48，实际验收执行14:59:48–14:59:57（9.33秒）；恢复归属记录于15:00:56完成，没有增加真实daemon启停次数或续期。

**真实验收未通过，不进入公网阶段。** 核验旧boot归属、无其他daemon/监听及私有路径后，仅移除自己的旧socket并启动原unit、刷新owner。真实SDK完成只读基线；随后停止daemon使临时MCP退出、loopback端口关闭、实际子控制组为空。恢复daemon启动成功，但当时恢复核验失败；原验收报告保留`DEPENDENCY_MANAGED_RECOVERY_UNVERIFIED`、7项已通过检查、stopAttempts=1/startAttempts=1、fixtureRemoved=true/cleanupVerified=true。未完成“恢复后MCP仍停止→显式启动复读”的完整后半程，不能据此宣布B3通过。

### 本轮发现与修改

- 已确认实现缺口：原维护器在systemd报告active后立即做一次节点就绪检查，失败便结束，缺少后台网络状态就绪的有界等待；首个错误又可能被收尾错误覆盖。实机稍后只读检查显示节点在线且安全检查通过、owner仍指向中断前实例，符合启动就绪竞态；因初版未保留首次owner错误码，具体首次拒绝条件不能追溯为定论。
- `scripts/managed-dependency-check.cjs`：仅对`OWNER_NODE_UNVERIFIED`重复只读检查，单调时钟轮询预算15秒、最多16次、间隔1秒；查询保留原超时，整个流程受原绝对截止约束。每轮重新核验同一unit实例，未知状态/权限/偏好异常、实例替换或到期立即拒绝；不重新启动daemon、不放宽认证和安全判定。报告增加`ownerReadiness.attempts/lastCode`。
- `scripts/dependency-check.cjs`：增加`failureCode`保留首次步骤失败，最终恢复/清理失败仍决定整体失败，不覆盖原始诊断。
- 新增6项回归：延迟上线后继续、非就绪类失败不重试、轮询预算耗尽、原绝对/单调期限耗尽、实例变化拒绝，以及收尾失败仍保留首次错误。测试均使用替身生命周期，部分协议测试运行真实loopback MCP，不等同真实daemon复测。

### 当前设备与收尾

真实daemon当前active/running，PID10905，InvocationID=`be1e9e75e01649c4874c4dbce2222a99`，boot=`ae135116-150b-4671-b9bc-81dc5a091559`。原维护期限内完成新鲜只读检查并绑定摘要刷新owner；同节点ID、私有socket/归属、同偏好和空Serve/Funnel规则核验通过。原工作区配置、两个unit文件及可读取路由/DNS摘要保持，策略路由规则dump仍不支持，继续标未核验。业务MCP停止，6793/18793/18794无监听、临时unit/fixture/维护锁已清理、QA仍停用、Linger=no；未执行logout或公网测试。

验证完成：针对性43/43通过（6.17秒）；`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`全量306/306通过（173.64秒，失败/跳过0）；`npm run check`及`git diff --check`通过。修复后的真实daemon整轮复验未执行；本轮真实维护仍为失败记录，事后恢复核验通过。原失败证据和事后恢复核验分开保存，不覆盖原报告。私有目录`~/.local/state/localbridge-linux/development-checks/`保存`stage6b3b-real-local.json`、`stage6b3b-postfailure-owner-review.json`、`stage6b3b-recovery-verification.json`、`stage6b3b-final-state.json`及针对性/全量/静态日志，均为600；目录700，不入Git。

| 优先级 | 下一项任务 |
|---|---|
| P0 / B3-B复验 | 修复完成后另行明确一次新的最多10分钟本机维护窗口，仅再验证一次真实daemon停止/同身份恢复及完整后半程；使用当前实例重新预检取摘要。不能复用本次已消耗的一次中断额度，不能将本机替身通过写成真实复验通过。 |
| P1 / B4 | 决定最后登录退出是否必须保活；可暂保持登录、Linger=no。任何linger修改和实际logout另行评审。 |
| P1 / C1 | B3真实复验通过后，再独立确认有绝对期限的受管合成只读公网窗口。 |
| P2 / C2 | 明确真实工程公开范围后执行小型coding验收；不复制大工程，QA保持停用，Git先只读status/diff。 |

下方B3-A的daemon inactive为本轮维护前快照；以本节及实时systemctl/只读预检为当前状态。


## 2026-10-21 当前：Stage6-B3-A维护验收器开发完成，真实中断未执行

新增`scripts/managed-dependency-check.cjs`，将真实私有daemon维护与原合成依赖CLI分开。`--check`只读；真实`--run`需单独维护授权、专用确认值、当次预检摘要和最多10分钟绝对截止。固定目标为`localbridge-tailscaled.service`，只允许一次停止、一次同身份启动；临时MCP仍为loopback合成只读，不安装业务drop-in、不公开。恢复与临时fixture清理分别报告，恢复失败不能被清理成功掩盖。

预检绑定unit内容/策略、进程/owner、配置、源码、二进制标记、manager环境及可读取网络摘要；业务服务活跃、端口占用、快照漂移、未知状态或期限不足均拒绝。新增独占维护锁仅防止本验收器并行运行，不是所有Funnel发布器的全局锁；维护时必须停止其他管理操作。容量/身份文件不复制，临时文件收尾按归属检查。

**当前状态变化：** 本轮续接时设备已进入新boot（`ae135116-150b-4671-b9bc-81dc5a091559`）。真实daemon和业务MCP均inactive/MainPID0，6793/18793/18794无监听，Linger=no；没有自动启动daemon、刷新旧owner或删除残留。此前同boot active预检通过只属于历史快照；当前真实只读预检按预期返回`DEPENDENCY_MANAGED_POLICY_UNVERIFIED`、`changesApplied=false`，不得沿用旧摘要执行。当前状态以本节优先，下方active记录为此前阶段证据。

验证：`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`全量300/300通过（235.60秒，失败/跳过0）；针对性`test/managed-dependency-check.test.cjs test/dependency-check.test.cjs test/daemon-owner-check.test.cjs`37/37通过（7.63秒）。`npm run check`与`git diff --check`通过。全量运行期间仅改文档和一处注释，行为代码未再变更。默认合成脚本另以真实临时systemd+loopback SDK复验11项通过，自己的fixture和凭据清理已核验，真实daemon/业务MCP保持停止；当前真实只读预检拒绝已记录，不算真实维护通过。

单元替身、真实loopback协议、临时systemd合成验收与真实daemon维护分开记录；本轮没有真实daemon stop/start、logout或公网测试。

| 优先级 | 下一项及门槛 |
|---|---|
| P0 / B3-B | 单独确认最多10分钟本机维护范围，含本次重启后先核验/恢复同一私有身份、必要的旧socket与owner交接，再做新鲜预检及一次真实停止/恢复。确认无依赖此daemon的重要任务；不自行登录/换身份。若不能满足预检则停止，不循环启动。 |
| P1 / B4 | 决定是否需要退出全部登录后保活；暂接受保持登录可保留Linger=no。启用linger/实际logout另行评审。 |
| P1 / C1 | B3通过后单独批准有绝对期限的受管合成只读公网验收；本轮不开放。 |
| P2 / C2 | 明确真实项目公开范围后做小型读→改→沙箱运行/测试→Git差异任务；复用授权工程，QA保持停用。 |

操作说明见[服务文档](docs/BRIDGE_SERVICE.md)及[新手指南](BEGINNER_GUIDE.md)；技术与证据范围见迁移方案顶部。本轮不提交累计未提交文件，不改认证、工具权限、系统网络或服务自启动策略。


## 2026-10-21 下一步执行计划：先真实daemon本机依赖，再保活与业务接入

本次只规划并更新文档。只读快照：私有daemon active/MainPID9596/原InvocationID保持，业务MCP inactive/MainPID0，Linger=no；现有Stage6-B1/B2结论保持。本次没有执行启停、安装drop-in、启用linger、开公网或改权限。

| 顺序 | 任务及交付 | 验收门槛/授权边界 |
|---|---|---|
| P0 / B3-A | 准备真实依赖验收器：在现有dependency-check基础上增加独立的受管维护模式/预检与拒绝测试；固定实际daemon unit，临时MCP仍仅loopback/合成只读。默认合成模式保持兼容。 | 先仅本机开发与隔离测试；无明确维护确认不得停止真实daemon。未知状态、归属/配置漂移、活跃业务或原期限耗尽时拒绝，不能自动转公网。 |
| P0 / B3-B | 在明确最多10分钟本机维护窗口内，仅停止/恢复当前私有daemon一次，验证临时MCP随停、恢复不自动重开，刷新owner后显式启动临时MCP再读。 | 必须单独确认实际daemon中断；不安装业务drop-in、不动业务/QA权限、不启用linger/公开。成功后原身份daemon恢复运行，临时unit/目录/token清理，原配置/偏好/空规则保持。 |
| P1 / B4 | 明确最后登录退出后的需求；清点该用户已启用服务和会话，再评审是否启用linger及独立观察/回退方案；若暂时接受保持登录，可保留no，不阻塞后续C1/C2。 | linger影响该用户全部用户服务，需明确批准；所有登录会话确实退出并有独立观察证据才算通过。仅退出一条SSH不算。禁止以设备断电替代logout验收。 |
| P1 / C1 | 受管身份/生命周期就绪后，批准一次有绝对截止的合成只读公网窗口，复用已有ChatGPT/Arena入口验证方法。 | 新窗口独立确认；只补受管生命周期的证据，不重复无变化的大套读取；凭据撤销、规则/端口/控制组与独立外网关闭完整。通过不等于生产写入或长期稳定性通过。 |
| P2 / C2 | 选定已明确授权的真实项目工作区，完成小型“读代码→修改→沙箱运行/测试→检查Git差异”的完整任务及必要对话接续。 | 先逐一确认本轮将公开的enabled工作区及权限；不强制复制工程或每任务新token。commands=true/shell=false，Git先仅status/diff，不提交/推送、不重启设备或系统服务。 |
| 独立追踪 | TF-14板端回访/首次连接偶发失败；生产长作业跨重启/worker集成。 | 有复现证据再改；不阻塞本机B3，不用增加超时/关闭TLS/放宽认证掩盖。worker生产集成另作架构评审，不能混入此次生命周期维护。 |

**下一次执行只推进B3-A，完成可审查实现及本机验证后再提出B3-B的具体维护确认。** 本次规划不授予实际daemon启停、linger或公网权限；之前的单次维护/公网授权不可复用。B3只停专用私有daemon，业务MCP依赖drop-in继续未安装；不为了测试更改现有两个业务工作区或启用QA。

每阶段记录：源码/配置摘要、原/新daemon实例及归属、实际unit/端口/cgroup层级、预定绝对截止、检查结果与失败原因、收尾状态。保留“自动化/真实本机/真实公网/用户外网确认”四种证据层级；只运行本轮改动相关测试，新失败或共享代码变化再扩大回归。详细B3执行单见迁移方案顶部；初学者的阶段说明见BEGINNER_GUIDE第11节。

## 2026-10-21 当前：Stage6-B2本机合成依赖停止/恢复验收通过

本轮使用独立UUID临时用户unit：依赖仅为无网络的空闲进程，子unit运行真实loopback只读MCP。复核现有Funnel依赖模板的BindsTo+After+Restart=no，并映射到自己的临时依赖；不使用/停止真实daemon，不安装业务drop-in，不开公网或改linger。

真实systemd/SDK验收11项通过：连接/权限/中文读取，停止合成依赖使MCP退出、端口关闭及实际挂载层级子控制组为空；恢复依赖不自动启动MCP；本机显式启动后runtime改变、文件版本和内容保持。临时unit有120秒运行上限、控制组回收、无自动重启，收尾核验并清除fixture/配置凭据。当前私有daemon实例、业务/QA配置、原MCP/daemon unit摘要和linger前后一致。

新增控制器回归：同一绝对publicUntil跨两次runBridge启动保持，到期真实loopback后端关闭/替身规则撤销，旧截止再次启动拒绝。Funnel与公开路径预检在该测试中使用替身，不能当成公网或systemd期限实测。本轮另修正验收器对hybrid cgroup的定位，从mountinfo解析cgroup2及name=systemd层级，检查子组，不再假设/sys/fs/cgroup直连路径。历史单凭错误位置“目录不存在”的检查不单独作为控制组清空证据。

| 优先级 | 下一步 |
|---|---|
| 已完成 | Stage6-B1真实私有daemon受管；Stage6-B2真实临时systemd+本机MCP依赖停止/手动恢复，以及生产控制器deadline替身回归。 |
| P0 | 具体评审实际daemon依赖停止/恢复的仅本机维护验收：可能中断当前私有daemon，需单独确认；业务drop-in仍未安装，不自动修改原MCP或公开。 |
| P1 | 明确并批准linger/最后登录退出后的策略与验收；受管合成只读公网和Stage6-C各自另行决定。 |
| P2 | TF-14路径差异、独立公网SDK与生产长作业连续性仍待证据。 |

完整回归280/280通过（211.73秒，失败/跳过0）；随后仅增强验收器的未知状态/目录替换收尾，最终针对性25/25（9.06秒）、静态/diff及真实本机11项复验通过，未重复该收尾增强后的全量。可复用脚本scripts/dependency-check.cjs只在本机显式确认后使用临时单元，SDK/业务基线及证据边界统一见迁移方案顶部Stage6-B2，指南已补说明。

## 2026-10-21 当前：Stage6-B1真实本机受管交接通过，仅私有daemon运行

owner明确允许“仅本机受管交接”后，在原10分钟窗口内完成：08:49:24–08:49:36，12.06秒。核验旧owner属于前boot、同用户daemon=0且旧socket无监听后，仅删除自己的已核验残留；安装600权限手动localbridge-tailscaled.service，沿原私有身份启动。真实ExecStartPost验证并将自己的socket收紧到600；owner刷新及原只读检查器通过，同节点/偏好/空Serve-Funnel规则符合。

实查unit active/running、MainPID9596、InvocationID=1b7e7391cc6f4bafa403c82eccff5754、Restart=no、KillMode=control-group、NoNewPrivileges=yes、启动20秒/停止15秒、UnitFileState=static。仅保留私有daemon运行；无Install/开机启用，Linger仍no，未安装MCP依赖drop-in、未启动MCP/Funnel。业务MCP inactive，6793/18793/18794关闭；原业务/QA配置和原MCP unit摘要、可读取路由/DNS基线未变。

内核不支持策略路由规则dump：首次预检在所有交接变更前失败，确认原因后于同一授权窗口保留“无法核验”标记继续；不能宣称该项通过。没有执行网络配置修改、up/login或身份迁移。私有证据见迁移方案顶部结果章节，成功与首次预检失败分别保留。

本轮全量274/274（215.07秒，末次历史PID边界修复前），最终owner/socket针对性19/19（2.43秒）、静态/diff及隔离systemd验证通过；随后新增真实本机unit启动/ExecStartPost/刷新/空规则核验通过。没有公网MCP、logout或生产coding验收。本轮已更新BEGINNER_GUIDE为当前受管状态与操作限制。

| 优先级 | 下一步 |
|---|---|
| 已完成 | Stage6-A核心实网；Stage6-B方案、socket保护和归属刷新；Stage6-B1同身份私有daemon真实受管交接。 |
| P0 | 先设计并在本机合成实例验证MCP依赖停止、daemon恢复不自动公开和原deadline；真实业务MCP依赖drop-in仍需单独评审，不自动安装。 |
| P1 | 明确最后登录退出后的存活需求及linger影响，另行批准后验收；受管合成只读公网与Stage6-C业务切换各自独立确认。 |
| P2 | TF-14间歇路径、独立公网SDK和生产长作业连续性继续按证据追踪。 |

下方“待确认/daemon未运行”为本轮批准前历史状态；以本节与实际lb/systemctl结果为当前基线。

## 2026-10-21 当前：Stage6-B1受管交接准备补齐，等待实际维护范围确认

继续核查发现专用daemon模板仅有UMask不足以替代此前启动器的socket显式收紧。本轮新增daemon-socket-ready.cjs，作为ExecStartPost等待并验证受管进程/真实socket，再收紧600；helper最多等待10秒，unit整体TimeoutStartSec=20。保留Restart=no、无Install，不创建规则/登录/改归属记录，失败阻止unit启动。新增六项测试并纳入静态检查，模板隔离systemd验证通过。

BEGINNER_GUIDE.md已按当前代码重写：分清Quick/Funnel/退出登录/期限，修正commands与shell关系、禁止Agent绕过沙箱、工作区URL选择、新目录createParents、版本与长作业查询，并删除与旧v1规则冲突的操作流程。保留历史验收的事实与能力范围，不能把合成只读通过扩大为生产coding通过。

设备本次已重启；原服务inactive、受管unit not-found、Linger=no、同用户tailscaled=0。旧owner来自前boot，旧socket文件还在但内核监听为0，状态身份文件保留。没有恢复daemon、删除socket或发送历史PID信号。上轮/tmp全量日志丢失、完成状态未取得，因此本次在私有持久目录重跑：全量274/274通过（215.07秒，失败/跳过0）。随后修正旧boot归属不再读取历史PID的边界，最终针对性19/19（2.43秒）及静态/diff检查通过；没有将其误称全量275通过。

| 优先级 | 本轮安排 |
|---|---|
| 已完成/收尾 | 启动socket保护、旧boot历史PID拒绝路径、针对性19/19及模板验证；新手指南按当前实现校准；持久日志全量274/274（最后一项边界修复前）及最终静态/diff检查。 |
| P0，待明确确认 | Stage6-B1仅本机受管交接：重新核对后处理自己的旧boot socket，安装600权限手动daemon unit，原身份启动/600 socket验证/归属刷新/偏好与空规则检查。暂不安装MCP依赖drop-in、不启用linger、不启动MCP/开公网。 |
| P1 | B1通过后再评审依赖停止、合成只读公网、退出最后登录/linger，以及Stage6-C业务切换，不能自动衔接公开。 |
| P2 | 保留TF-14板端回访异常、独立公网SDK和生产长作业的验证缺口。 |

实际交接需要确认的原因和精确步骤已更新到迁移方案顶部Stage6-B1；当前仅开发与只读核验完成，不宣称真实部署。原业务/QA配置不变，公网关闭。

## 2026-10-20 当前：Stage6-B daemon交接预检/归属刷新已本机实现

新增`scripts/daemon-owner-check.cjs`：默认显式--check只读核验受管daemon，--refresh要求本机确认、原记录SHA-256及unit InvocationID匹配。严格检查固定用户unit、boot/startTicks/UID/exe/参数/cgroup/真实socket持有者、旧进程退出、同节点/网络偏好/空规则和私有文件；不自动启动、停止、安装、登录、修复未知状态或开公网。

刷新复用原Funnel独占租约阻止协作发布，重新核验后600临时文件同步/原子替换owner记录，保留原四字段兼容性；只清理自己的租约和临时文件，替换路径保留并报未确认。已测试正常发布器被该租约阻止、刷新后原只读检查器可识别、旧进程存活/权限/规则/进程重启/文件替换等拒绝路径。真实当前手动daemon只读验证正确返回OWNER_MANAGED_PROCESS_UNVERIFIED，记录未变、socket持有者符合；没有实际交接。

| 优先级 | 当前任务 |
|---|---|
| 已完成 | Stage6-A实网核心验收；Stage6-B方案/未安装systemd示例；本机交接预检、归属记录刷新与用户说明。 |
| P0 | 按具体方案评审一次受管交接维护窗口：是否安装手动unit/drop-in、受控停止原daemon/同身份启动并刷新记录；先不启用linger、先不公开。当前工具完成不等于部署授权。 |
| P1 | 受管交接通过后，另行确认合成只读公网与退出登录验收范围；linger影响用户全部服务，需要明确决策。再评审Stage6-C真实工程切换。 |
| P2 | ISSUE-TF-14板端回访/偶发首次连接，独立公网SDK及生产长作业连续性继续保留待验证。 |

本轮新增针对性12/12通过；全量串行268/268通过（206.51秒，失败/跳过0），npm run check及git diff --check通过。实际手动daemon的只读拒绝验证与隔离替身测试分别记录，不宣称真实受管交接或公网通过。用户命令、返回码、失败处理见[服务使用文档](docs/BRIDGE_SERVICE.md)顶部“专用daemon交接”；设计与分层证据见[Tailscale迁移方案](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)顶部本轮章节。原服务/业务/QA/网络/linger、公网关闭状态保持。

## 2026-10-20 当前：Stage6-B运行与维护方案、本机systemd示例已完成，未部署

Stage6-A同域名CLI重连/ChatGPT前后复读/本机及独立外网关闭已完整通过。本轮继续完成下一项规划：明确专用daemon、退出登录存活、公开期限、维护及回退，新增两个未安装的systemd示例，板载systemd 245隔离解析验证通过。没有启动新daemon、改变原服务/业务/QA/网络、安装unit、启用linger或开放公网。

方案采用：复用原私有身份，daemon/MCP分开管理；无开机启用，首轮受管部署均手动、Restart=no；Funnel专用依赖将daemon停止传播到MCP，daemon恢复不自动公开；保留1–72小时绝对公开期限，初次生产建议显式4小时，续期需本机明确确认。退出登录保活需单独批准linger，不能把固定域名当作进程保活。在线命令跨控制器重启仍无生产保证，维护先协调停提交/等待作业。

| 优先级 | 当前任务 |
|---|---|
| 已完成 | Stage6-A核心实网验收；Stage6-B具体方案及未安装unit/drop-in模板，隔离语法验证。 |
| P0 | 本机设计/实现daemon归属交接预检与owner记录刷新拒绝路径，补齐模板不能自动交接原进程的部署缺口；不先停实际daemon。 |
| P1 | 按方案单独评审维护窗口、持久unit安装与linger；授权后用合成只读配置验收依赖停止/手动恢复/退出登录/绝对到期，再评审Stage6-C。 |
| P2 | ISSUE-TF-14板端回访及偶发首次连接失败继续按证据定位；独立公网SDK、生产Shell/Git和长作业存活不因本轮模板验证而判通过。 |

本轮全量串行回归256/256通过（205.38秒，失败/跳过0），npm run check及git diff --check通过，隔离systemd模板验证退出0。按owner要求将累计Funnel源码/测试及本轮方案保存为本地Git里程碑，不push；不纳入私有身份、凭据、运行日志或业务配置。具体操作顺序、模板限制和回退统一见[Tailscale迁移方案](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)顶部Stage6-B章节。下方窗口记录保留为历史。

## 2026-10-20 当前：30分钟授权窗口内，同域名重连与ChatGPT复读通过，入口已提前关闭

本轮 `stage6-2ab5ad3e-ab52-436b-a3f7-6f9dc9742c4d` 按owner明确授权建立最多30分钟的合成只读窗口。20:23:39入口可用，原绝对截止20:53:36、计划20:53:16收尾；完成后20:37:30提前关闭，总846.4秒，未续期，也未实际等待30分钟。

- 20:30:39只向核验归属的本次前台CLI发送一次SIGTERM，20:30:41恢复，约1.9秒。MCP主进程/InvocationID、daemon身份、hostname、凭据和绝对期限保持；不是重启MCP或设备。
- ChatGPT使用同一插件、未换URL或重新添加，重连前后三项只读调用均成功，服务审计对应。runtimeInstanceId=`44bbd55e-0678-4f7e-a9ed-9b3ee3ba22ba`、sourceId、hello.txt版本/中文emoji内容以及全部只读权限一致。
- 收尾stopReason=stop、windowClosedCleanly/lifecycleJournalComplete=true；12项本机检查通过，旧/新会话404、凭据撤销、空规则、端口/控制组关闭、取址及合成目录清除。阶段记录closed-cleanly-recorded；owner随后独立外网无痕核验确认“无法访问”，本轮关闭证据已补齐。
- 原业务/QA、网络和unit配置未改，私有daemon保留但没有公开规则。本轮无服务代码修改，不重复全量测试；沿用此前39/39针对性、CLI2/2和历史254/254的各自范围。本轮实际证据为真实ChatGPT/CLI中断/本机收尾，不冒充独立公网SDK或Shell/Git验收。

| 优先级 | 下一步 |
|---|---|
| P0 | 已完成独立外网关闭确认与归档；自然到期与本次受控重连两项Stage6-A核心证据齐备，本轮验收完成，无需重复相同基础读取。 |
| P1 | 形成Stage6-B具体方案：专用daemon运行归属、登录退出存活、服务/公开期限、维护窗口、急停及回退；涉及持久unit/linger/生产切换，先评审授权再部署。 |
| P2 | 保留ISSUE-TF-14板端公网回访ECONNRESET/首次连接偶发失败，按真实请求证据定位；本轮网页恢复通过不等于所有网络路径稳定。 |

完整时间线和证据边界见[Tailscale迁移方案](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)顶部章节。下方“重连未验证/30分钟仅本机准备”均为本轮前历史记录。

## 2026-10-20 当前：新15分钟窗已关闭，30分钟选项仅本机准备完成

owner重新允许公网后执行20:00–20:15的15分钟窗口，trial `stage6-2cc74802-2b07-4d0f-98cd-53214a191c0b`。ChatGPT于20:12完成三项真实基线，runtimeInstanceId=`dea03656-86f0-4fe1-a562-c122c1d3bce2`与本机观察一致，内容/版本及只读权限通过；但人工反馈处理时已近原截止，未给中断/恢复/网页复读留足时间。因此**CLI中断未执行、重连未验证**，没有绕过余量保护或续期。

20:15:01自然关闭，总889.3秒；原始expired/windowClosedCleanly/lifecycleJournalComplete、12项本机检查、五阶段记录、规则/凭据/端口/控制组/临时文件均核验通过，owner外网确认无法访问。原业务/QA/网络保持，当前公开入口关闭，私有daemon保留。一次性操作脚本只通过--check，未执行--once、无动作文件。

为修正测试安排，owner已明确同意**先仅本机实现30分钟选项**。已新增`--external-readonly-30m`及控制器对应参数，默认8/现有15保持，自动模式仍上限8、外窗上限30、原20秒收尾及绝对截止/认证/归属/控制组限制保持。新30分钟unit/公网未创建；不延长旧窗、不复用旧token。

针对性39/39（76.18秒）、最终CLI2/2、私有控制器四模式及拒绝路径、静态/diff检查通过；新增30分钟用本机映射/提前结束验证，没有真实30分钟运行。全量254项属于此前版本，本轮未重跑，不能称全量256通过。完整分层证据、关键文件、命令及日志见[Tailscale迁移方案](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新20:00/30分钟准备章节。

| 优先级 | 下一步 |
|---|---|
| P0 | owner准备好并另行确认新的30分钟合成只读窗口后，基线→只中断本次CLI一次→同域名恢复→原ChatGPT插件复读→撤销/外网确认；安排至少5分钟供恢复复读，不再重复紧迫15分钟协调。当前不开新公网。 |
| P1 | 保留初次连接失败后恢复/板端高延迟证据；未定位不盲目改协议或超时。主动断电的历史窗口与本次正常到期分开记录。 |
| P2 | 实际重连满足后再评审常驻daemon、退出登录存活、期限、维护及生产切换；未启用linger或无限公开。 |

下方“暂不开公网”为此前阶段，后已明确授权本轮15分钟且已结束；本节状态是30分钟仅本机开发完成、实网仍待单独授权。

## 2026-10-20 当前：第二轮基线通过，主动断电中断，按owner要求暂不开公网

第二轮同域名重连窗口15:22:31建立、原截止15:37:28（计划15:37:08收尾），trial `stage6-fa096ae5-ff79-47c6-aa6c-9ed378560a22`。ChatGPT经mcp-testing2于15:29完成连接/工作区/hello.txt真实只读基线，runtimeInstanceId=`e3bc5b5b-2d18-47b8-b6ae-653ba63fda14`、sourceId及文件version已保留。CLI的可执行文件/参数、父进程、控制组、unit及boot/ticks仅作核验，**尚未发送任何中断信号**。

恢复处理时旧窗口已过期、设备已进入新boot，阶段记录正确显示unfinished/previous-boot，缺少正常关闭报告。owner明确确认曾主动断电，随后选择“暂不开公网，稍后再测”。因此重连未执行，不判通过或失败；第一轮自然到期真实通过仍成立，不能把本次断电归因MCP自动重连。

已保留脱敏审计、核验原归属/hash/合成路径，先撤销本次过期配置，再清理自己的取址文件、旧锁和合成目录；当前daemon/端口关闭，owner外网确认无法访问。未重开公网、杀历史PID或改业务/QA/网络。项目源码未改，沿用254/254，不重复全量；文档diff检查通过。详细时间线和证据见[Tailscale迁移方案](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新第二轮章节。

| 优先级 | 当前安排 |
|---|---|
| P0，同域名重连 | 待owner重新明确授权窗口，并可连续配合前后两次ChatGPT读取、设备保持在线；当前不启动。新窗口须新凭据/基线，不能复用本轮过期地址或runtime。 |
| P1，异常与间歇连接 | 主动断电已确认，阶段记录/残留回收有效；不推测具体断电时刻。初次连接失败后恢复和板端高延迟继续保留证据，未定位不盲目改协议。 |
| P2，常驻与生产 | A的重连等证据满足后再评审专用daemon、退出登录存活、期限、维护窗口与回退；不默认linger或自动公开。 |

下方自然到期“已通过”保留；下方“当前私有daemon运行”属于上一窗口历史，本次重启后daemon未恢复。

## 2026-10-20 当前：第一轮15分钟自然到期公网验收已通过

按owner明确授权执行`stage6-529d44b0-1f91-40b4-bc6d-ff9bdc1ee572`，同一私有身份、合成只读18794、真实15分钟/无重启/控制组临时unit。15:02:24通知取址，绝对截止15:17:22、预留20秒收尾；**15:17:02自然到期关闭，总892.4秒，没有人为停止、CLI中断或续期**。

- owner独立外网health成功，ChatGPT经mcp-testing完成真实只读核验/中文读取/ENOENT/恢复，错误requestId `a00dc9df-4a64-4e1f-a49e-3caa5ae94bfb`与审计精确匹配，sourceId一致。初次添加曾失败、随后同入口成功，链路原因待定位。
- 原始final-result确认stopReason=expired、windowClosedCleanly=true、lifecycleJournalComplete=true；五条同步阶段记录完整且closed-cleanly-recorded。本机12项check通过（含旧/新404），规则空/锁移除、端口关闭、unit inactive/MainPID0、控制组0进程、取址/fixture清除。owner关闭后独立外网确认“无法访问”。
- 原配置/unit/网络/权限保持；原业务MCP inactive、QA未启用。私有userspace daemon本次按授权恢复，当前保持运行但无Funnel规则/公开MCP，不等同常驻生产入口。
- ISSUE-TF-06的**自然到期验收缺口已补齐**。此前异常中断原因仍未确认，本次不代表断电清理或实际公网panic通过。脚本外窗success/externalMcpVerified按设计仍false，综合验收另由owner证据+审计+收尾记录支持，不改原始标志。
- 板端额外SDK仅通过发现/只读scope，到目录调用因约30秒有界预算失败；它是同机公网回访，非完整外网SDK。TF-14仍保留，不盲目提高超时或修改认证/TLS。源码本轮未改，沿用254/254，不重复跑设备测试。

| 优先级 | 下一步 |
|---|---|
| P0，同域名受控重连 | 新明确短期窗口，仅中断自己CLI，保持daemon/身份/凭据/截止；核实同主机名恢复及ChatGPT读取，最后撤销与外网核验。当前窗口已结束，不自动重开。 |
| P1，间歇连接与异常边界 | 保留初次ChatGPT连接失败后恢复、板端高延迟/超时证据；有活跃请求证据再定位，不能把本机慢当服务端工具故障。实际公网panic/异常恢复未测按独立范围处理。 |
| P2，常驻与生产 | 重连等A证据满足后再评审专用daemon、退出登录存活、公开期限、维护窗口与回退；不默认linger或无限公开。 |

完整时间线、分层证据、私有文件和剩余事项见[Tailscale迁移方案](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新自然到期章节。下方“真实到期仍待补验”为历史状态，本节更新为通过。

## 2026-10-20 当前：生命周期阶段记录已完成，本机全量254/254通过

本轮推进ISSUE-TF-06的可观测性，未重新公开入口。上次缺失最终报告只能证明生命周期证据未完成，无法确认定时器缺陷或具体断电原因；因此先实现少量、无token的持久阶段记录与本机只读检查，保持认证、工具接口、默认8分钟/显式15分钟及原停止语义。

- `scripts/funnel-trial.cjs`：私有socket目录600文件，最多5条prepared/ingress-active/external-ready/closing/closed记录，阶段写入同步；没有目录复制、命令输出或请求正文。准备记录失败不启动后端/发布，后续写入失败不伪报完整关闭。
- 停止时阶段记录IO不阻塞凭据撤销和后端关闭；记录路径替换则保留未知对象并明确失败。CLI `--inspect-journal`只读，区分已记录关闭与unfinished/旧boot，不因到期或PID消失自动恢复、清理、杀进程或证明公网已关闭。
- 新增七项阶段记录测试及三项生命周期边界集成，包含真实子进程SIGKILL；实际掉电、systemd及公网不在本轮测试范围。最终全量**254/254通过（198.77秒，失败/跳过0）**，私有控制器三模式替身、静态和diff检查通过。无生产部署、网络或业务/QA更改。

| 优先级 | 当前状态与下一步 |
|---|---|
| P0，ISSUE-TF-06 | 阶段持久化/只读诊断已完成；真实自然到期/提前停止、规则/凭据/控制组及独立外网关闭仍待新授权窗口。设备持续在线、本机收尾观察者和新记录要同时具备，不要求再重复完整基础读取。 |
| P1，同域名重连 | 继续保留待验：只中断自己的CLI，核实同域名恢复及实际外部调用；不能把本机映射SDK当公网。 |
| P2，常驻与生产 | A的生命周期/重连证据满足后再评审专用daemon、退出登录存活、期限、维护及回退。当前服务/daemon关闭，不自动linger或公开。 |

关键文件`funnel-trial.cjs`、`test/funnel-trial-journal.test.cjs`及原trial集成测试。命令、结果、日志、检查器状态含义和保留策略集中于[Tailscale迁移方案](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新ISSUE-TF-06章节。下方15分钟真实ChatGPT通过与异常残留记录保留；新记录不能回填过去缺失的报告。

## 2026-10-20 当前：ChatGPT真实只读通过，生命周期仍需补验

owner要求15分钟重测后，新增显式`--external-readonly-15m`（默认8分钟不变），完成针对性20/20、私有控制器三模式替身和静态检查，再建立新窗口。真实unit核实15分钟/无自动重启/控制组回收，仅公开合成只读18794；计划11:08:57收尾。

ChatGPT报告与服务审计精确对应：10:56–10:58完成connection/workspace、目录、中文emoji读取、两次ENOENT及读取恢复。第二次错误requestId `a8f751e3-666e-4ddb-a086-533e6fce7e36`精确匹配，服务端补回首次`f4a907bc-4c64-41b2-9ac8-676d22fd0fad`；sourceId与启动一致，权限均只读。本轮真实网页只读通过，不代表写入/命令/Git或受控重连通过。isError未直接呈现在客户端目前是呈现限制，原始服务错误契约及重启后SDK回归7/7通过，不凭报告修改协议。

反馈处理时设备已重启：上个boot最后journal11:06:49，新boot14:37:59；原因和确切中断时间不明。无本次final-result/closing/closed记录，有过期取址文件、旧boot锁和合成目录残留，不能宣布正常到期验收通过。已保留脱敏审计，核验本次配置/凭据/路径/旧boot归属后先撤销配置，再清理自己的残留。当前daemon未运行、端口关闭，owner独立外网确认“无法访问”；未恢复daemon、公开入口或改业务/QA/网络。当前关闭不等于计划时刻按期撤销证据。

| 优先级 | 当前任务与边界 |
|---|---|
| P0，ISSUE-TF-06 | 网页只读证据已足够，补生命周期验收：确认设备能持续在线、本机观察收尾；新明确窗口验证按期撤销/停止/规则与控制组。异常残留本轮已回收，断电/重启原因待证据，不能认定定时器缺陷。 |
| P1，地址连续性 | 在明确窗口验证一次自己的CLI中断、同域名恢复及真实工具调用；独立SDK两会话尚未通过公网验证。 |
| P2，常驻与生产 | A的生命周期/重连证据满足后评审专用daemon、退出登录存活、公开期限、维护及回退，再实施B/C；不默认linger或无限公开。 |

主要变更`funnel-trial.cjs`及其测试，20/20与7/7是本轮针对性结果；此前243/243未重跑。完整命令、时间线、审计与恢复证据见[Tailscale迁移方案](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新15分钟章节。下方两个8分钟窗口“待ChatGPT反馈”是历史记录，不能覆盖本次已证实的只读结果。

## 2026-10-20 当前：两个外网只读窗口已安全关闭，网页调用待反馈

按owner首次明确授权及随后“延长、重新测试”的请求，分别执行新的独立短期窗口；未恢复旧凭据或延长旧截止。第一窗口10:34–10:42，总472.8秒，owner事后说明临时离开未及时测试；第二窗口10:43–10:50，总462.4秒。两次均真实临时unit（8分钟、无自动重启、控制组回收）、核验复用同一私有daemon，仅18794合成只读MCP，600取址文件由私人终端读取。

- 发布前loopback八项均通过；板端公网仍ECONNRESET，curl分别退出35/28，只作诊断。没有改认证、权限、代理、DNS、路由或TLS。
- 两次收尾均windowClosedCleanly=true：凭据撤销、本机旧/新404、规则空/锁释放、端口关闭、unit inactive/MainPID0、控制组0进程、取址文件和fixture删除；原业务/unit/网络摘要及daemon身份/偏好保持。
- 尚无本轮ChatGPT实际结果，审计无发布后工具事件。第一轮属于人工测试未完成；第二轮原因待反馈，不能认定客户端失败或公网MCP通过。独立外网关闭复查也待反馈。两次Node success/externalMcpVerified均false，外层退出0仅表示生命周期核验通过。
- 本轮没有改服务/验收源码，沿用此前本机针对性26/26、全量243/243；实际实网结果独立记录，未冒充自动化回归或Stage4历史网页证据。

| 顺序 | 后续任务 |
|---|---|
| P0 | 收取第二窗口添加插件/调用的原始无token结果、时间/requestId及外网关闭反馈；证据不足保持待验证。 |
| P1 | 若需再测，先确认操作者就绪并明确新短期窗口；完成实际外网工具流程，再验证独立会话和受控CLI同域名重连。旧地址已失效，不自动重开。 |
| P2 | A的外部MCP/重连/撤销证据满足后，再评审Stage6-B常驻/期限/维护窗口和C生产切换；不默认linger、无限公开或自动启用业务/QA。 |

真实trial编号、逐项结果及私有证据位置统一见[Tailscale迁移方案](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新两个窗口章节。下方“仅本机/待公开”均为此前阶段的历史范围。

## 2026-10-20 当前：可选外网只读联调模式已实现，本轮仅本机验证

owner已明确同意“仅本机实现与回归”；本轮按该范围完成，不重复请求本机模式授权，也未启动任何新的公网窗口。下方“外网模式待评审”是前期方案记录，本节更新为**已实现并完成本机回归，真实公开仍待单独确认**。

- `scripts/funnel-trial.cjs` 新增显式 `--external-readonly` 与独立确认值；默认 `--run` 的SDK/受控重连/失败关闭行为保持。新模式须先通过原路径、归属、权限和真实loopback SDK检查，才建立自己的合成只读入口；板端公网health仅作诊断，不再阻止外部客户端联调，也不自动中断CLI来测试重连。
- 取址文件只写已有受保护socket目录，独占创建、600权限，包含本次URL/trialId/原expiresAt；`external-ready`只通知文件路径和无token健康地址。原最多8分钟绝对截止及预留收尾不变。默认每秒核对独立配置，停用、权限/root/token/期限变化或归属异常立即停止；stop/panic/到期继续撤销并清理。
- 停止不等待取址文件IO才关闭后端；随后等待可能的晚写并删除自己的文件。路径被替换则保留未知目标并报告清理失败，不擅自删除。外网模式报告 `success=false`、`externalMcpVerified=false`；`windowClosedCleanly`只表示本机检查及收尾完整，不能当外部工具验收通过。
- 结束前保留最多64条白名单工具审计摘要，明确attribution=not-attested，供外部报告的requestId对应；不保存参数、正文、完整URL或会话值。外部工具结果仍需真实客户端报告，不能因health或本机审计存在而伪通过。
- 私有短期控制器增加显式外网模式参数与对应确认值，默认自动模式不变；两种模式的完整控制流程以替身验证，未实际创建systemd单元。新模式控制器退出0最多表示窗口安全收尾，嵌套MCP success仍false；未接入生产lb或持久unit/linger。

针对性26/26通过（55.3秒）：原自动9项、外网模式10项、独立只读客户端7项；含本机HTTP/官方SDK、板端失败而另一客户端成功、权限变化、panic/到期/漂移、清理未知、文件替换/延迟和审计脱敏。控制器双模式替身及无新窗口确认时的真实拒绝路径通过。全量243/243通过（189.0秒，失败/跳过0），`npm run check`与`git diff --check`通过。日志/命令和真实试验边界见迁移方案最新章节；原业务/QA/服务/网络保持。

下一步已具备具体实网方案：新的单次最多10分钟窗口、临时unit最多8分钟/控制组/无自动重启、同一私有daemon及合成只读18794；owner准备好ChatGPT或独立外网SDK后，私人终端取600文件中的URL并做只读流程，完成即经本机身份核验提前停止，核对凭据/入口/端口/控制组/文件和外部关闭。必须另获新窗口确认；当前不公开，Stage6-B/C仍不实施。TF-14板端间歇重置根因未因本机模式通过而解决。

## 2026-10-20 后续开发：独立只读SDK验证器完成，外网模式待评审

本轮完成板端代理只读排查和可在另一台电脑运行的MCP客户端验证器；**没有重开Funnel，没有改失败即关闭的试验流程或生产网络配置**。TF-14间歇重置仍未定位。

- 只读确认mihomo为rule模式、IPv6开启；运行规则中有匹配目标主机名的候选代理策略，未找到直接匹配主机名的显式REJECT。该快照在入口关闭后取得，不能还原当时IP/GeoIP优先级、实际出口或证明代理有错。配置/凭据不输出，未修改任何规则。
- 新增 `scripts/mcp-readonly-check.cjs`：仅从有长度/时间上限的stdin读取HTTPS ts.net合成测试MCP地址；不把token放argv/报告。使用官方SDK验证发现、只读范围、目录、中文读取、ENOENT/requestId、恢复和独立会话；只调用四个只读工具，不调用写入、Shell或控制器，不发布入口。
- 固定合成工作区名称/四项权限和命令模式不符即停止文件读取；保持TLS和原代理。SDK总期限30秒、普通请求5秒；SSE仍受SDK/总期限约束。成功时终止两个自己的MCP会话；失败也关闭客户端，不重试工具，不撤销工作区凭据。客户端关闭不代表入口关闭。
- 报告区分本地客户端源码与远端版本/sourceId，保留客户端起止时间、requestId和限量脱敏诊断。networkLocation=not-attested：只有实际在独立外网机器执行并记录来源，才可称外网证据；在板端或经MCP命令运行都不是独立外网。

针对性7/7通过（3.2秒），包含真实loopback MCP/官方SDK与映射出口、权限范围拒绝、真实停用404、初始化502、总期限、isError不伪成功、stdin/argv脱敏。全量233/233通过（135.3秒，失败/跳过0）；随后仅补客户端起止时间字段，最终针对性7/7复验通过（3.5秒）。静态/diff检查通过，未重复全量。详细用法、ChatGPT只读提示词及下一步可评审模式集中在迁移方案最新章节；原业务/QA保持。

| 顺序 | 下一步与依据 |
|---|---|
| P0，外网客户端联调模式评审 | 网页Agent才是目标使用者；先确认独立外网能否完成真实MCP，不再让板端回访成为唯一验收路径。已准备可选模式方案：默认自动模式不变，仅合成只读配置、绝对最多8分钟和提前收尾；板端公网自检只记录，供外网客户端验证，stop/panic/到期与安全失败仍关闭。**改变板端网络失败后的提前收尾行为，先讨论，再本机实现；不自动授权公开。** |
| P1，按活跃连接证据排查代理 | 下次明确窗口内按目标host与时间筛选代理连接/路由元数据，不记录其他流量或凭据；保持代理/DNS/路由/TLS，不凭IPv6开启或当前规则快照下结论。 |
| P2，常驻与生产 | 取得真实外网MCP、必要的重连/撤销证据后再评审Stage6-B/C；不部署持久unit/linger或无限公开。 |

## 2026-10-20 最新实网结果：外网health可达，板端间歇重置，公网初始化未通过

owner确认新的单次最多10分钟窗口且可即时独立外网配合后，执行 `stage6-e712833d-728a-4437-bf54-005d2681509c`。从原窗口开始共120.5秒，09:33:19提前关闭；没有重新计时或重开。只复用了已核验的私有daemon，仅公开18794合成只读MCP，原服务/业务/QA及网络偏好保持。

- **实网观察**：初次同机Node/curl分别ECONNRESET/退出35；后续Node某次health200，但紧接官方SDK `public.connect-first` 的initialize在约607ms重置、未得到HTTP响应。公网工具发现/调用、受控CLI重连未到达，整体未通过，不是5秒超时。
- **独立外网**：owner确认09:33:19前看到LocalBridge健康JSON，关闭后不再可达；答复到达时已经关闭，另补确认实际观察发生在关闭前。记录的是owner确认的时间区间，不冒充精确同步请求日志、外网SDK或ChatGPT工具调用。
- **结论**：不能把板端失败说成入口全球不可达；外网至少一次可用，板端请求间有波动。活动入口中额外curl诊断为代理CONNECT200后TLS失败、源站HTTP0；尚未定位到代理、出口、Funnel哪一环，不能凭SSL校验结果在握手未完成时判定证书有效/无效。
- **收尾**：本机旧/新会话404、空Serve/Funnel/归属锁释放、18794关闭、unit inactive/MainPID0、控制组0进程、fixture无残留、凭据停用、审计无token；原配置/unit/网络摘要及daemon身份保持。owner外网关闭复查也通过，没有公网会话或公网撤销404证据。
- **启动器修正**：最初复用分支把扫描得到的Path当成Popen使用 `proc.pid`，在发布前退出；当时无unit/规则。改用已验证owner PID并分开扫描变量，在同一原截止内继续；保留初次metadata/失败记录和实际控制器源码。补充完整复用main的可控systemd/socket/CLI替身回归，覆盖准备到最终核实；异常仅增加白名单类别，不输出原异常。

本轮服务源码/验收脚本没有改动，实际执行的三脚本hash与报告一致。沿用此前本机16/16、226/226及静态检查，不重复整套测试，也不将其当公网通过。新增私有完整控制流程回归通过，`git diff --check`通过。证据与命令集中在迁移方案最新第三次实网章节，私有结果在上述trial目录。

| 下一步优先级 | 工作与边界 |
|---|---|
| P0，板端路径只读排查 | 结合既有代理/出口选择、DNS与TLS连接元数据调查间歇重置，不改全局代理、DNS、路由或TLS信任，不继续盲增超时。当前入口保持关闭。 |
| P1，外网真实MCP验收设计 | 下一次优先用ChatGPT/独立外网SDK做只读初始化和调用，板端自检单列；不再只凭同一路径成败推断客户端可用性。当前验收器在板端initialize失败即关闭，如要改为有界保留供外网联调，先评审明确期限/关闭方案，再获新窗口授权；不得假装SDK成功。 |
| P2，常驻与生产 | 公网MCP、同身份重连及撤销等门槛未齐，Stage6-B/C仍不实施；公开期限、退出登录存活及维护窗口仍待决策。 |

## 2026-10-20 下一步开发完成：私有daemon复用预检与试验溯源

本轮补齐ISSUE-TF-05（短期验收启动器的安全重入与版本溯源）；**TF-14公网重置仍待运行期间的外网对照，不能靠继续本机改代码认定解决。** 没有启动新公网试验、部署生产服务或改变工作区权限。

- 新增 `scripts/funnel-trial-check.cjs`：显式私有CLI/socket与期望origin，复用现有Funnel只读检查，再核验owner文件/当前boot/PID启动tick/UID/真实可执行文件/精确userspace与state/socket参数；检查私有状态、网络偏好、空规则、Funnel能力及末尾身份复核。任何已有归属锁都要求本机复核，不清理/抢占，不自动启动或结束daemon。
- 真实只读预检已通过，返回 `readyForTrialReview=true`、`authorizationGranted=false`、`changesApplied=false`。首次预检暴露新增判断只识别URI能力名的问题；实际1.104.1使用短名 `funnel`，已兼容确切的Capabilities/CapMap字段并补回归，未改账号策略。该结果只表示当时的本机快照，不能保证后续入口可达或免除运行前复检。
- 验收报告现在保存trial、health-check、trial-check三份脚本SHA-256及服务sourceId，修补只记录主脚本时遗漏被调用工具版本的问题。
- 私有 `tailscale-lab/stage6-run.py` 已本机适配：复用实例须通过预检并匹配唯一当前进程；不存在时仍仅在新授权窗口内走原恢复分支。新增新窗口确认/外网观察者就绪两道运行门槛，保留原10分钟总截止/8分钟临时控制组/无自动重启；准备后剩余不足500秒不启动unit。记录控制器/三脚本hash，结束时校对源码、身份、网络、配置、端口、规则与unit；未知或不一致失败。运行门槛防误启动，本身不是公网授权。

验证：针对性16/16通过（34.0秒）；全量226/226通过（161.0秒，失败/跳过0），`npm run check`及`git diff --check`通过。私有启动器语法、未授权/外网未就绪的真实拒绝路径和纯控制分支替身检查通过；**没有真实启动新的临时systemd单元，复用分支完整实网行为尚未验证**。日志在私有development-checks/stage6-reuse-{target,full,check}.log及stage6-reuse-live-preflight.json；控制器保留变更前副本，未修改原服务/业务/QA。

下一步不再盲目增加诊断功能：先确认owner现在可用独立外网即时配合，并申请新的单次最多10分钟窗口。获得确认后，复查同一私有daemon/空规则，仅公开18794合成只读MCP；在ingress-active与closing之间采集板端Node/curl及外网health，条件通过则继续SDK/一次CLI中断同域名重连，随后撤销并验证关闭。未确认前保持关闭；Stage6-B常驻/期限/linger和Stage6-C生产切换仍待A的证据及单独评审。详细命令与限制统一见迁移方案最新ISSUE-TF-05章节。

## 2026-10-20 当前开发：活跃入口对照工具已实现，TF-14仍待实网核验

本轮按下一步P0补齐本机取证能力，没有重新公开入口或部署服务。**解决的是运行期间缺少对照信息的问题；公网ECONNRESET的来源仍未确认。** 本节覆盖下方“下一步需开发工具”的状态，不覆盖历史真实试验结果。

- 新增 `scripts/funnel-health-check.cjs`：仅接受无凭据、无路径/参数的HTTPS `*.ts.net` origin，固定GET `/healthz`，并行比较Node与curl。记录起止时间、HTTP状态、服务标识匹配、白名单网络错误或curl退出码；不保存正文、代理参数或原异常。保持TLS验证及既有代理环境，不修改隧道/网络。Node请求5秒；curl自身5秒、父进程6秒回收，正文最多32KiB。
- `scripts/funnel-trial.cjs` 在自己的前台规则建立后立即取样，记录 `healthComparison`，并提供 `ingress-active / health-comparison / closing / closed` 实时通知。通知通过stderr输出，含试验ID、无token健康地址、时间和原截止；最终报告同一trialId便于关联。规则存在不宣告公网可达，curl成功不替代Node SDK门槛。
- 普通验收仍按原8分钟截止、预留收尾、health预热及失败即关闭；不为了等待浏览器反馈延长窗口，不增加远程管理工具。外网结果另记为owner观察，不能把同机双客户端或测试替身当独立外网证据。
- 新增健康检查5项测试，并增加验收器的Node失败/curl成功回归；现有SDK/权限/撤销及错误后恢复继续覆盖。静态检查已纳入新脚本。

验证：针对性14/14通过（34.8秒）；全量串行回归219/219通过（145.3秒，失败/跳过0），`npm run check`及`git diff --check`通过。具体命令、边界与下次试验步骤统一见[Tailscale迁移方案](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)。本轮只读核对原服务inactive/MainPID0、6793/18793/18794无监听；没有启用QA、改业务配置、启动daemon或调用Funnel。

| 优先级 | 下一步任务 | 放行/完成条件 |
|---|---|---|
| P0，实网取证 | 使用已实现的即时对照；先约好owner独立外网可即时配合，再申请新的具体短期窗口。 | 活跃阶段收到同一时间段的板端Node/curl和外网结果；未得到外网回报就记录未验证，不能用关闭后失败补证。 |
| P1，处理确认根因 | 外网通/板端不通则排查板端出口与代理；两侧都不通则排查入口/TLS/注册。 | 有可复现证据后做范围明确的修复，保持TLS/认证/权限。当前不盲改网络配置。 |
| P2，完整SDK及生命周期 | 完成公网SDK、同域名重连和撤销，再评审专用daemon常驻、退出登录存活、公开期限及维护切换。 | Stage6-B/C仍待评审，不默认启用linger、无限公开或生产切换。 |

## 2026-10-20 最新：Stage6-A第二次实网诊断已关闭，失败在HTTP响应之前

owner明确批准新的最多10分钟窗口后，执行`stage6-e5c328db-9231-49b3-b9c4-99bc6161443a`。123.1秒内提前收尾，窗口未续期。实际运行服务sourceId为ab29434f…、验收脚本SHA-256为68d896ef…，与上一节已验证的诊断版一致；无测试hooks。

- **通过**：原身份/daemon Running/Online、Funnel能力存在、初始空规则、临时单元8分钟/控制组/无自动重启；loopback SDK八项通过。未改原网络偏好、工作区或unit文件。
- **失败**：公网health预热未通过，trace记录HTTPS GET在HTTP响应头返回前连续ECONNRESET；没有到达公网initialize/工具发现/CLI中断和重连。因此本次不能判断SDK兼容性，也不能把前次SDK失败归因为同一原因。
- **关闭**：独立凭据停用、本机旧会话和新initialize404；空Serve/Funnel、归属锁释放、18794关闭、临时单元inactive/MainPID0、控制组无进程、自己的合成目录清除、审计无token。原配置和可观测网络摘要保持。原服务仍inactive，2个工作区启用、QA false；私有daemon保留在线但无公开规则。
- **只读排查**：本次沿用无userinfo的本机HTTP代理，大小写变量一致，daemon在线且有Funnel能力；未查得足以确定重置来源的证据。关闭后Node/curl/Python经同一环境访问普通HTTPS参考站点均200，访问已关闭Funnel均失败。后者不是活跃入口对照；关闭后DNS失败也不能诊断运行时DNS。

本轮没有修改服务/认证/TLS/超时或重开入口；未因网络失败重复整套测试。已有最终213/213和静态检查仍是本机证据，不能当实网通过。实际结果和关闭后对照分别在私有lab/trials/stage6-e5c328db-9231-49b3-b9c4-99bc6161443a/final-result.json及post-close-client-comparison.json。迁移方案保留两次实网结果及区别。

下一步优先级已调整：

| 顺序 | 任务与验收条件 |
|---|---|
| P0，活跃入口双侧对照 | 在新的明确短期窗口内，规则存在时同步采集板端Node/另一HTTP客户端与独立外网的无token health结果；条件允许再从外网MCP客户端验收。提前确认owner外网浏览器可即时配合，或有可用的独立探测渠道，避免再次只做同一路径重试。未获得新窗口前不重开。 |
| P1，按证据处理 | 外网可达而板端不可达时排查板端回访/代理路径，不能把本机自检失败等同全球不可用；两侧都失败时再查Funnel入口/TLS/注册链路。当前不据猜测改代理全局规则、关闭TLS验证或伪造healthy。 |
| P2，完整SDK与生产门槛 | 获得可靠访问路径后，完成公网SDK/同身份重连/撤销；再评审Stage6-B常驻、期限和维护窗口。生产切换仍未放行。 |

## 2026-10-20 当前：Stage6-A首次真实试验未通过，诊断补强与本机修复

owner已明确批准一次最多10分钟的Stage6-A。该窗口已执行并提前结束，**不因后续“继续”自动重新开放或续期**。目前优先级仍是验证新适配器的完整SDK/重连/撤销链路，不能跳过A直接实施B/C生产常驻。

### 已取得的真实证据

- 原私有daemon及身份恢复成功，Running/Online、初始规则为空，DNS/路由/SSH偏好未变。首次临时单元因旧systemd不接受省略值的环境条目而未启动、无公开；修正启动器为显式NAME=VALUE后，在同一原截止内运行，不重启daemon或续期。仅复制已核对无userinfo的现有代理参数，未输出其值。
- 实际临时用户单元有RuntimeMaxSec=8分钟、KillMode=control-group、Restart=no；脚本使用真实CLI和公网HTTPS（非hooks）。loopback SDK发现/权限/中文读回/错误恢复/独立会话/无效token全部通过，公网health也通过，但公网SDK在发现结果写入前失败，failedPhase=public-sdk。**公网MCP、受控重连及重连后调用尚未通过**，原报告缺少细分请求证据，不能武断归因Funnel/客户端/超时。
- 105.4秒内提前关闭：本次凭据停用，loopback旧/新请求404；Funnel规则空、18794关闭、临时单元inactive/MainPID0、合成目录清除、审计无token，网络及原配置/unit文件摘要一致。未取得公网会话，不能把本机404或健康检查当公网撤销404。真实结果在私有lab/trials/stage6-43727532-974c-40a9-a657-a215d48af139/final-result.json，初次启动失败也保留。
- 设备今早另行重启；现无tailscaled、原服务inactive、6793/18793/18794无监听，旧owner来自旧boot，未按旧PID操作或自动恢复。对原无token health地址仅做关闭复查，未取得健康JSON；这不是新公开或独立外网MCP验收。

### 已修复和优化

1. `src/funnel.cjs`：旧探针在自己的CLI已退出时返回空规则，不再误报规则漂移；存活CLI的空/外来规则仍严格拒绝。新增两项针对性回归，修复前可复现，Funnel文件18/18通过。此修正在首次真实试验前已纳入源码。
2. `scripts/funnel-trial.cjs`：原先统一5秒fetch/body超时会切断后台SSE，已让该GET由SDK transport和试验总期限控制；普通HTTP与RPC仍保留5秒限制，没有整体延长超时或放宽权限。此问题属于验收器，尚无证据证明是首次公网SDK失败的根因。
3. 新增有界脱敏诊断：细分连接/initialized通知/工具发现，最多32条HTTP响应头/错误元数据、8条SDK错误类别；不保存URL/token/会话值/正文/原异常文本。响应头收到与SDK解析完成明确区分。新增health成功但initialize502的实际SDK本机回归及泄漏检查，下一次失败可定位到具体请求。

首组针对性25/25通过；随后增加初始化502与SDK transport取消覆盖，最终全量213/213通过（137.4秒，失败/跳过0），包括Funnel18项和验收器8项。命令：`umask 077; nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`；`npm run check`、`git diff --check`通过。私有日志为development-checks/stage6-diagnostics-{target,full,check}.log。测试均为本机单元/集成，当前没有恢复daemon或重新公网验收；实现、证据分层及下次试验条件见迁移方案最新章节。

下一步：本轮本机回归完成后，申请新的具体短期窗口运行补强诊断的同一合成只读试验；先恢复/核验同一私有身份，原服务、业务/QA、linger保持。公网SDK、一次同身份重连及关闭验证完整通过后，再讨论Stage6-B的常驻/期限和维护窗口。

## 2026-10-19 当前：Stage6-A验收脚本开发，真实公开待确认

按owner“进行下一步的开发”完成Stage6-A所需的可重复验收脚本和本机集成验证。本节覆盖下文Stage5“下一步准备”的状态，但不扩大为生产切换或未确认的真实公开。原服务inactive、QA停用和已有工作区配置保持。

- 新增`scripts/funnel-trial.cjs`：显式本机确认值后才可运行，只创建源码目录旁的独立700临时目录、少量合成文件、独立TTL只读配置及空Skills目录；不接受业务root，不读取默认凭据，不启动daemon，不创建持久unit或改变linger。
- 复用真实`Funnel`和现有`initPublic`/`start`安全检查，使用官方SDK验证发现、只读权限、中文emoji、领域错误/requestId、错误后恢复、独立会话、无效token；只结束自己的CLI子进程一次以验证同域名重连。最后先撤销本次凭据，验证本机/HTTPS旧会话和新握手，再分别核实规则撤销、后端停止与临时目录清理；不以无法连接冒充404。
- 原8分钟窗口不因HTTPS预热或重试刷新，预留20秒收尾；结构化结果只含检查项、错误码、requestId和服务源码快照，不输出token、完整URL、私有daemon日志或原始异常。测试hooks明确标为local-integration，不能当真实公网证据。
- 新真实路径集成发现Stage5新增`src/funnel.cjs`和`src/tailscale.cjs`为664，被既有公网预检拒绝；仅收紧这两个新增文件为644，不改变预检，不chmod系统/业务目录。脚本自身也为644。修正试验脚本的安全错误码提取，保留阶段名以便定位失败。

新增`test/funnel-trial.test.cjs`最终5/5通过（16.0秒），使用真实临时MCP/官方SDK与真实路径预检，Funnel规则及HTTPS出口以测试替身映射loopback；没有恢复真实daemon或新开公网。全量208/208通过（136.5秒，失败/跳过0），随后仅CLI入口复用bridge的现有环境代理设置并补代理异常脱敏断言，最终5/5已重跑；未重复整套全量。`npm run check`及`git diff --check`通过。日志在私有development-checks/stage6-preparation-{full,target-final,check}.log。实现、命令、真实试验关闭预案统一维护在Tailscale迁移方案最新Stage6-A章节。

下一步直接进入另行确认的Stage6-A真实试验：恢复同一私有daemon/身份，独立临时用户单元运行新脚本，RuntimeMaxSec=8分钟、KillMode=control-group、无Restart/Install/linger，总窗口最多10分钟；仅公开18794合成只读服务，自动SDK/一次CLI重连/撤销后收尾。临时控制组用于防止独立Node崩溃后遗留CLI；本机测试不宣称真实systemd控制组回收已通过。验证通过后再讨论Stage6-B常驻和期限策略，最后Stage6-C生产维护切换。

## 2026-10-19 当前：Stage 5受管Funnel本机实现与回归

owner已明确同意“先做Stage5本机开发与回归”，后续“继续”沿用此范围；不部署生产、不开公网、不改系统服务/linger、业务和QA配置。期间设备重启导致旧exec进程与/tmp日志丢失，源码保留；已在新boot重做验证，后续日志保存在私有`~/.local/state/localbridge-linux/development-checks`（700/600）。当前原服务inactive，相关端口无监听，未恢复私有daemon或生产。

### 已实现

- `src/funnel.cjs`独立适配器：显式绝对CLI及私有socket、700/600/真实路径校验、socket目录限定于已遮蔽的默认state子树且与工作区不交叉；daemon真实身份文件位置仍须部署时单独核验，不能仅凭socket推断。拒绝已有/未知规则，只用前台HTTPS443→loopback目标，不调用up/down/reset/off/--bg/--yes。
- 同一私有目录的600归属锁记录bootId/PID/启动tick、CLI子进程及Foreground ID；在线归属拒绝抢占，过期归属仅在所有记录进程确实不存活且规则为空后回收。保留损坏/未知锁供本机检查，信号只发给本次ChildProcess，不按历史PID杀进程。
- CLI退出后仅在空配置、原节点域名不变时退避重连；HTTP健康失败保留地址与命令，归属漂移/无法安全重连则停止自己的后端并保留原因。CLI原始输出不进入status/audit，不传播管理链接。
- `stop/panic/到期`并行启动入口撤销和后端停止；10秒默认有界核实CLI退出及规则为空，未知/残留为cleanup-warning，不能强写off；`lb stop/panic`对该告警非零退出，restart不越过停止失败。原Quick/Named路径保留。
- `scripts/lb start --funnel [1–72小时]`（默认12）及funnel-check；不接受0小时、不加入无限期策略。unit保存绝对PUBLIC_UNTIL和明确私有参数，保留KillMode=control-group、静态手动启动。Funnel预检结束后再次检查原deadline，截止后不打开监听。
- 修正接入设计中的重启问题：普通启动要求无规则；已运行Funnel重启预检只有在当前MainPID、私有归属锁/子进程启动标记、精确Foreground/host/target匹配时通过，然后原maintenance/PUBLIC/stop流程执行；重新启动仍严格要求空规则。错误参数或预检失败不先停原服务。
- 将只读Tailscale检查提取到`src/tailscale.cjs`，原scripts/tailscale-check.cjs仍兼容；服务依赖纳入sourceId和公网源码权限扫描。MCP名称/Schema/认证/工作区权限、体验9不变。

### 验证与待办

最终适配器/CLI针对性24/24通过（27.1秒），含真实子进程+fake CLI（无真实Tailscale联网）、真实临时HTTP+低负载sleep作业的panic/期限/漂移/超时集成，及原Quick/Named CLI回归。最终全量203/203通过（129.1秒，fail=0/skipped=0），`npm run check`、`git diff --check`通过。命令：`umask 077; nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`；完整结果在私有development-checks/stage5-full-final.log，具体分类与源码快照见迁移方案Stage5章节。不将这些本机模拟当作新适配器真实公网验收。

测试期间修正了注释误命中、异步flush前清理fixture的竞态、umask077使“不安全755”夹具变700，以及panic测试2秒等待短于原SIGKILL宽限3秒的问题。最后一项改为可控查询门闩验证独立停止，再等待原宽限内的真实作业退出；未改生产终止时序，未削弱认证、权限或沙箱。最终全量包括重启归属缺失boot/tick时拒绝的回归。

下一步Stage6需另外确认：新适配器受控真实公网/stop-panic验收、专用daemon受管、生产维护窗口、公开期限策略和退出登录保活。Stage4旧控制脚本的真实SDK/ChatGPT成功仍保留，但不能替代新适配器部署验证。设备重启/身份持久文件、命令跨MCP重启保活仍按各自边界，不自动改为开机公开。

| 后续顺序 | 具体目标 | 放行条件 |
|---|---|---|
| Stage6-A，新适配器真实联调 | 独立短期只读配置，验证真实CLI/规则形状、HTTPS SDK/ChatGPT连接、停止/急停撤销、同身份重连；不直接公开业务root。 | 先准备窗口、关闭与失败处理方案，单独确认恢复daemon及短时公开范围。失败则保持入口关闭，保留证据，不绕过认证或严格规则识别。 |
| Stage6-B，常驻与期限决策 | 明确专用daemon管理、身份持久化、退出登录存活、生产公开期限和维护窗口；保留回退方案。 | 根据A的结果形成具体unit与生效操作，再由owner确认；不默认enable-linger或无限期公开。 |
| Stage6-C，生产切换与观察 | 空闲快照后切换正式入口，验证原工作区权限、ChatGPT/Arena实际调用及地址连续性。 | 约定维护窗口；先检查活动作业并保存结果，不能把配置切换等同于运行命令跨重启保活。 |


## 2026-10-19 最新：Stage 4真实SDK/ChatGPT只读联调及公网撤销通过

用户在具体20分钟只读方案后回复继续，按该范围执行。已恢复原私有userspace daemon及身份（Running/Online），原MCP保持inactive，未恢复6793、启用既有QA或改路由/DNS/SSH/unit/linger。试验结束后daemon保留身份/在线，但无Serve/Funnel配置。

### 本轮真实证据与修正

- 首次trial公网SDK未成功，15.4秒内安全收尾。第二次沿首次绝对截止UTC08:23:38.621，不重新计20分钟；早期多次SSLEOFError后health200、真实HTTPS SDK完整验证通过（无效token404、初始化/12工具发现、中文读回、领域码/requestId与写入拒绝、空全局Skills、独立会话重连）。没有关闭TLS验证，也未据首次失败武断归因证书签发。
- **ChatGPT网页实际通过**：owner添加本次临时插件后connection_info/workspace_info/list_directory、hello.txt中文emoji、missing.txt错误后再次读取、unicode.txt第1–5行均成功；权限write/commands/shell/desktop=false，未执行命令/写入。请求c4c96dc8-281b-4797-a48a-7b16dcc31a93已与服务read_file requested/error审计匹配。
- **LB-003继续观察**：missing.txt领域码ENOENT/filesystem、requestId与恢复可用；网页外层仍INVALID_ARGUMENT，但没有阻止本轮恢复。不得改isError成伪成功；当前不将外包装当新增服务Bug。
- **浏览器反馈已澄清**：INITIALIZE_REQUIRED来自浏览器直接GET完整MCP地址，不是插件握手失败。实际loopback/公网均400，正确MCP握手通过；新增GET400与无效tokenGET404回归及接入说明，不修改运行协议。

### 关闭与测试

owner完成网页测试后提前撤销：本机/公网的旧会话和新握手4次实际请求均404；随后结束自己的前台CLI，验证根级/Foreground为空，再关闭MCP。18794无监听、取址文件/令牌配置/4273字节合成目录删除。第二trial843.5秒，所有尝试仍在首次20分钟窗口内；计划撤销watcher已退出。板端新HTTPS连接不能取回健康内容，owner独立外网也确认无法访问/不再返回JSON。可观测路由/DNS与恢复前基线一致，原服务仍inactive/MainPID0。未调用down/reset/off或清除外来规则。

自动化：`nice -n 10 node --test --test-concurrency=1 test/public.test.cjs test/tailscale-preparation.test.cjs`，13/13；本轮`npm run check`、`git diff --check`通过。新增代码仅test/public.test.cjs协议与只读SDK回归；实际临时控制器/原始日志/脱敏证据在私有lab，不进入仓库。历史181全量未重跑。明确区分自动化、真正loopback start、安全预检、真正公网SDK与owner网页报告。

| 下一步顺序 | 范围 | 当前状态 |
|---|---|---|
| Stage 5 / 本机实现 | 独立Funnel适配器、异步撤销核实、cleanup-warning、panic及时停止后端、明确私有socket/已有配置拒绝；接入lb的隔离回归，保持Quick/Named、工具与认证兼容。 | 后续已获授权并完成本机实现，最终验证见本文顶端Stage5记录；未部署生产或新开公网。 |
| Stage 5–6 / 后续部署决策 | 正式配置、受管私有daemon、公开期限或显式手动停止策略、退出登录保活/linger、维护窗口和回退。 | 尚未选择/实施，不能因只读试验成功视为长期稳定性问题已全部解决。 |
| 非阻塞后续补测 | 公网自然到期/令牌轮换、长响应/长期网络恢复；Arena未在本轮实际测。 | 本轮停用撤销通过；到期已有本机证据，未冒称所有公网TTL/轮换通过。只读实例无作业工具，未测试命令/归档保活。 |

完整当前结论、TF-05～TF-10覆盖及Stage5设计集中于迁移方案；本节覆盖下方历史“待网页/待关闭/待授权Stage4”的记录。TF-03/04与本轮只读MCP可行性通过，不等于生产迁移交付。


## 2026-10-19 最新：Stage 2公网固定文本及独立外网关闭复查通过


**审批后的重试已完成**：真实Funnel前台规则→18793固定文本，公网DNS/TLS和内容SHA核对通过，owner独立外网看到匹配编号。首次HTTPS尝试失败、后续复查成功均保留，不虚构全程无异常；少量请求耗时约2.3–2.8秒，未做长期性能结论。

205秒内结束本次前台CLI、确认Serve/Funnel为空/前台规则0，再关闭探针；板端新连接不再返回内容。owner在独立外网无痕复查回复“显示无法访问该网站”，外部关闭验证通过。原MCP PID6593/Cloudflare healthy、路由DNS基线不变，无生产MCP/业务/QA/线上unit变更。

TF-03/TF-04已通过。下一步：准备独立短期只读MCP的握手/无效令牌/到期撤销/网页工具验证方案（阶段3–4，公开前另获具体授权）。目前没有生产迁移或新认证层改造授权；不因Funnel探针通过直接代理6793。此次实际验收无代码变更，仅更新文档和私有结果，diff检查通过。

### Stage 3本机准备完成；Stage 4公网MCP尚待授权

- owner独立外网关闭复查已回复无法访问，TF-03/TF-04完成。后续只读检查发现设备已重新开机：localbridge.service inactive/MainPID=0，6793/18793/18794无监听；私有daemon归属记录来自旧boot，socket残留但CLI状态不可用。未按旧PID发信号、未自动启动任何服务。前节PID6593/Cloudflare healthy是试验当时的历史快照，不代表重启后现状。
- 新增test/public.test.cjs官方SDK回归：工具发现后读取中文/emoji、拒绝写入与越界/缺文件、拒绝未注册命令工具、错误requestId保留、新会话重连读取、停用后原会话/新握手均404、令牌不入审计。首次断言误将未知工具预期为JSON-RPC error，实际为项目既有isError+TOOL_NOT_FOUND；修正测试预期，未改服务错误契约。
- 本机实测通过：复用initPublic/start/publicGuard，独立127.0.0.1:18794、真实启动安全预检、官方SDK发现12工具并读取合成文件；空全局Skills目录；缩短本次独立配置有效期后实际等待到期，原会话404。实例已停止、临时目录已清理。不是公网或ChatGPT验收。
- 首次数据位置在~/.local/state下，因祖先目录775被既有预检拒绝；改在/home/cat/mcp下创建自己的700临时目录，不chmod全局目录、不降低预检。后续独立实例须设置LOCALBRIDGE_SKILLS_DIR为本次空目录，防止默认全局Skills变为额外读取范围。
- 本轮测试：nice -n 10 node --test --test-concurrency=1 test/public.test.cjs test/tailscale-preparation.test.cjs，13/13；npm run check、git diff --check通过。修改仅回归测试与文档；未重复历史181全量。

| 下一步 | 具体范围 | 状态 |
|---|---|---|
| Stage 4短期只读公网联调 | 恢复同一私有userspace daemon及持久身份，拒绝已有/未知规则；独立initPublic配置、少量合成文件、空Skills；前台HTTPS443→18794；总窗口最多20分钟，TTL20分钟、控制过程18分钟收尾，禁止--bg/生产6793/既有QA。 | 本机准备完成；需针对MCP公开及重启私有daemon获得具体授权。 |
| Stage 4验收 | 匿名/无效凭据404、官方SDK初始化/发现/读取/重连、受限写入和命令拒绝；本人在私人终端取临时URL并在ChatGPT添加插件，网页证据单独记录；完成后停用凭据、关闭自己的前台CLI并核对规则清空、关闭实例。 | 不用health200代替MCP；外网网页及Funnel路径尚未验证。 |
| Stage 5受管生命周期 | 在前项证据充分后，设计stop/panic、规则归属、公开期限及失败清理，再讨论生产迁移；退出登录保活/linger另行决定。 | 未实施；固定域名可达不等于服务重启/登录退出/长任务保活。 |


以下为首次待审批时的历史记录：
**Stage2首次试验已执行并安全收尾**：固定文本本机探针通过；前台Funnel提示tailnet未启用该能力，未建立公网规则。4.7秒内停止自己的CLI、确认配置为空、关闭18793探针；原MCP PID6593/6793、Cloudflare与私有daemon保持。未自动改tailnet策略。

下一步是owner在私人终端查看本次CLI提示并打开管理链接（具体命令见迁移方案Stage2实际记录），核对授权范围后批准Funnel能力。完成后在现有Stage2授权内重试，不重复申请同一公开试验。DNS/TLS/公网访问和公开后撤销仍未验证；无公开规则的清理成功不能冒称公网关闭测试通过。当前无需再登录tailnet或重新安装。

**登录后实际验收通过**：私有daemon Running/Online、无健康告警、无Serve/Funnel配置；DNS接管/路由接收/SSH未启用，出口节点/广告路由为空。可观测路由与DNS基线一致，规则查询仍有原环境限制。原MCP PID6593保持active，loopback维护检查可用；Linger不变。只读验收没有创建公网入口。

下一步具体方案：最多10分钟、私有socket、前台Funnel→固定文本18793探针，先查无既有规则，结束自己的前台CLI并验证Foreground/根级规则已撤销，再关闭探针；不开--bg、不触碰6793/原Cloudflare或QA。若需HTTPS/Funnel能力审批由本人私人终端完成，不自动扩大tailnet策略。公开试验已获Stage2授权，但浏览器能力审批尚未完成。完整验收与1.104.1清理语义修正见迁移方案最新章节。

以下为安装时历史记录，当前无需再次登录：
用户以“无需购买域名获得固定入口”为条件允许Stage1；核查本次Funnel与Cloudflare Quick/Named直接方案后条件满足。已安装官方ARM64 Tailscale1.104.1并校验既定SHA256；用户目录占约69.1MiB，归档/暂存已清理，不改apt/系统PATH。

- 独立userspace daemon PID45609，私有持久state/socket/log位于~/.local/state/localbridge-linux/tailscale-lab，700/600；不创建系统服务/开机启动、不开Funnel、不启用linger。owner元数据有bootId/启动tick/exe，停止前核验，不能盲用历史PID。
- 初期状态NeedsLogin、Funnel无配置。实际socket创建为666，已收紧600；预检拒绝不符权限，重启需再次检查。实际版本JSON字段与mock不同，已兼容majorMinorPatch/short/shortVersion，新增登录/管理员审批提示和脱敏回归。
- 可观测路由、DNS内容/目标与启动前一致；策略规则查询启动前已不支持，记环境限制。原LocalBridge PID6593保持active，cloudflared/SSH/代理配置未改。10秒样本CPU约0%、RSS约29.1MiB，不等于登录/Funnel或长期稳定性验收。
- 本轮针对性8/8通过，npm run check及git diff --check通过；181/181仍为此前全量。未登录、无固定域名就绪、未进行公网探针或生产迁移。

**历史交接：由owner在私人SSH终端执行方案中的带私有socket登录命令（现已完成）**，禁止将登录链接/密钥粘贴聊天。登录后读取Running/空Funnel、复核原网络服务；Stage1完成后再单独决定Stage2固定内容公网探针。实际步骤、资源、校验和环境限制见迁移方案最新Stage1记录。本轮无需再次确认已授权的安装操作，不将登录依赖当作需要放宽权限的故障。


## 2026-10-19 历史：Tailscale Funnel候选迁移复核与准备

用户选择先审查Tailscale方案，覆盖前节“等待自有域名”的主线依赖；Cloudflare保留原入口与可回退实现，不强制购买域名。完整方案与修正见`docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md`最新章节。

| 顺序 | 任务 | 状态/边界 |
|---|---|---|
| 0 / 已完成 | 原服务/资源/源码基线、官方限制复核 | 可作为免购买域名候选；Beta/带宽/公开认证/前后台生命周期限制成立，userspace实机兼容未证实。当前HEAD33fec0dd0ae6，正式服务active/PID6593，Linger=no，Tailscale未安装；不改线上。 |
| 0 / 本轮开发完成 | 脱敏只读tailscale-check及无文件固定内容loopback探针 | 6/6针对性通过；无默认共享socket访问/任何网络配置写入，未知状态拒绝ready。探针只用18793，后续MCP另端口，未知或残留Funnel不得当作安全关闭。 |
| 1 / 待明确安装与账号授权 | 用户目录ARM64静态版+独立userspace daemon | 不装apt/系统服务，使用私有持久state/socket/log；已读取官方候选1.104.1及SHA256，未下载；实际文件须核验后执行。由本人私人终端登录，不发送凭据；不改DNS/路由，不开Funnel，不指向6793。 |
| 2 / 单独公开授权后 | 固定内容探针真实Funnel HTTPS、关闭验证 | 前台、短时、无文件/MCP能力；不使用--bg；目标关闭≠规则已撤销，须核对私有socket的状态及外部新连接。 |
| 3–4 / 后续 | 独立短期只读MCP认证/撤销+真实ChatGPT握手 | 复用现有机制，不先重写OAuth，不启用既有QA、不公开生产Shell；不把health200当MCP验收。 |
| 5–6 / 先评审后授权 | 受管Funnel生命周期适配和生产迁移 | 审查路由归属/撤销失败、panic、多提供者、崩溃和重启默认不公开；不对共享daemon执行down/reset。此前Cloudflare实现/公开期限不在本轮改变。 |

本轮代码限定本机准备工具，未安装/登录、没有创建Funnel/DNS或变更服务，未增加MCP工具或放宽认证。依赖用户选择Stage1后再实机验证，不能称公网稳定性已解决。最终针对性6/6、全量181/181（fail=0/skipped=0，约101秒），npm run check及git diff --check通过；mock与本机loopback不冒充真实Funnel。


## 2026-10-19 最新优先级：固定公网入口与服务生命周期

用户现明确要求处理此项，**覆盖下方“最低优先级/延后”历史安排**。目标为固定HTTPS/命名隧道、明确公开期限和退出登录存活、维护前检查作业；不把网络连续性与命令跨进程保活混同。

### 已完成的本机开发

- `scripts/lb start --named [0或1–72小时]`接入已有Named底层，读取本机LB_PUBLIC_BASE/LB_NAMED_CONFIG/LB_TUNNEL_NAME；0为手动停止前公开，仍需PUBLIC确认，普通--public仍Quick且默认12小时。未配置Named时拒绝而非偷偷降级。
- `named-check`仅离线校验私有配置权限/位置与cloudflared ingress语法，原始配置诊断不外泄；固定域名和DNS/凭据需要用户提供并本机配置，不替用户创建云端资源。
- 有期限unit写入LOCALBRIDGE_PUBLIC_UNTIL绝对截止，自动故障重启不再重置公开时长；过期拒绝再次监听，退出78避免重启循环。现有已运行unit未被覆盖，须维护窗口部署后才生效。
- 新增`maintenance`，只经loopback读取全部启用工作区的runtime/作业，忙碌返回1、未知返回2。restart先验证参数/作业并确认PUBLIC，再停止；拒绝或未确认不先中断服务。检查只是快照，维护期间必须暂停新任务提交，不声称原子排空或零停机。
- `~/.cloudflared`新增到sandbox凭据遮蔽，用独立假凭据fixture验证，不创建/读取真实Cloudflare证书。stop/panic、控制组终止、归档及认证保持。

### 运行核查与剩余落地条件

当前服务active/MainPID6593，用户unit为static（无开机自启），Linger=no。只读真实loopback维护检查通过：runtime50aaaa43…、两个启用工作区、activeJobs=[]，仅代表检查时刻；未执行命令、切换入口或重启服务。设备load0.33/0.84/1.00、available6679MiB、根盘13GiB，测试nice10串行。

已向用户询问，答复前不执行依赖操作：
1. Cloudflare域名/子域名、已有命名隧道情况（不收集token/私钥）。
2. 是否采用“命名模式手动启用、持续公开至stop/panic、linger保持退出登录后运行、设备重启仍不自动公开”，或保留有期限模式。

配置/测试完成后再选择具体维护窗口：暂停新任务→maintenance无活动→保留私有unit回退副本→Named切换→健康/真实MCP/同域名重连确认→客户端恢复。启用linger须明确同意，不改全局logind；本轮尚未修改。

验证：针对性30/30通过；最终全量175/175（fail=0/skipped=0，约110秒），npm run check与git diff --check通过。正式DNS/TLS/Named接入、退出登录存活及公网重连尚未验证，不能据模拟cloudflared重连称已部署成功。完整操作说明及限制见docs/BRIDGE_SERVICE.md“固定HTTPS与生命周期”。


## 2026-10-19 最新：第二次补测复核完成，转向真实任务

本节覆盖下方“下一轮补轮询/分页”的历史安排。完整阅读原报告新增第10、11节，并只读核查poll_utf8.py/count.txt及该job审计；未重跑用户作业、修改报告或业务目录。

- **网页已通过**：waitMs=0实际返回running；查询同jobId完成exit0；440字节中文emoji日志按0→127→253→380→440完整分页；另一对话复读结果/日志，count仍为x。
- **跨实例结果恢复已有真实证据**：新runtime读取原R9三个旧job，historyRecovered=true且sourceRuntimeInstanceId为旧runtime。提升为“网页报告跨实例已完成结果恢复通过”，不等于运行中进程保活、受控重启过程通过或永久保留。
- **本轮小改进已完成**：工具输出Schema明确completed/success/nextPollAfterMs/sourceRuntimeInstanceId语义，Agent指引区分pending与失败、历史结果与进程续跑。字段名、值和权限不变，体验9不变；源码sourceId随启动快照变化。QA及归档恢复测试补断言锁定语义，不新增工具或任务目录管理。
- **验证**：本轮相关SDK/QA/归档恢复12/12（fail=0/skipped=0），npm run check、git diff --check通过。上一轮全量169/169作为历史基线，本轮仅说明/Schema描述与已有回归断言改变，未重复无关全量；不将历史全量写成本轮执行。

| 下一步顺序 | 任务 | 执行边界 |
|---|---|---|
| 1 / 最高 | 真实项目的小范围日常开发任务 | 用户给出具体项目、允许修改范围和目标/已有验证命令后，直接操作授权工程；不复制工程、不故意破坏真实代码。单任务文件→编辑→测试→Git复查→计划接续，不再重复合成样例。当前不擅自选择业务需求或写入业务项目。 |
| 2 / 按需 | 修复实际阻塞；持续观察LB-003外层包装 | 记录领域码/requestId/jobId/sourceRuntimeInstanceId和恢复是否成功；只有可复现服务缺陷才改运行逻辑。当前外层包装未阻止任务完成，不以伪成功绕过，不扩增同类工具。 |
| 3 / 需评审 | 生产worker保活、严格宿主读取隔离/硬件访问 | 仍不接入生产、不创建账号/服务，不将归档恢复当保活交付。 |
| 4 / 最低 | 公网固定入口与生命周期 | 按用户要求延后；不重启、换入口或延长公开期限。 |

当前没有由新增报告确认、仍待修复的服务端Bug；后续以真实任务发现的问题为开发输入。业务配置、QA停用选择和已有服务状态不变。


## 2026-10-19 当前：ChatGPT体验9两次实测复核与补齐验收

本节覆盖下方历史待验收表述。已完整读取用户提供的报告：`/home/cat/Projs/yolo/.localbridge-tasks/mcp-test3-r9-20261018-2014-c61021d8/MCP_TEST_REPORT.md`，包括第9节独立对话续接。原报告及业务测试目录保持不变。

| 优先级 | 结论与下一步 | 当前进度 |
|---|---|---|
| P1 / 已验收基础能力 | LB-002：明确授权的工作区内，文件→失败测试→诊断→SHA预览/修复→测试通过→Git差异→计划更新闭环成功；第二对话取回原文件与3个作业结果成功。日常复用真实项目，不新增任务目录/token管理。 | **网页报告通过**；同一runtime，不能扩展为跨运行实例或服务重启保活通过。真实业务工程的小范围任务另按具体授权执行。 |
| P1 / 本轮补齐覆盖 | 短作业waitMs=0→原jobId轮询→新MCP会话查询；中文/emoji日志按127字节预算分页拼接、核对偏移/结束条件；计数文件证明命令只执行一次。 | qa-check已实现小型fixture（日志440字节），setup集成回归覆盖新验收项；先前针对性8/8通过。2026-10-19最终全量169/169（fail=0/skipped=0，约98秒），check/diff通过。 |
| P2 / 保留观察 | LB-003：领域码/恢复提示可从文本取回，网页仍加INVALID_ARGUMENT外包装；没有证据证明新的服务输出契约缺陷。dryrun可能被客户端Schema预检拒绝，缺少服务requestId不自动算服务Bug。 | 保持isError/认证/严格Schema；Agent指引解释预检与服务错误区别，不改成伪成功，不盲加工具。报告4个requestId此前已在审计匹配；workspace ID的8ce8为转录差异，实际审计ce8b。 |
| P2 / 测试卫生 | Python默认生成__pycache__是运行环境行为。 | 指引及示例使用python3 -B，不删除用户已有缓存、不修改真实工程ignore规则。 |
| 需评审 / 未实施 | 生产worker保活、严格宿主读取隔离。 | 原型与本机归档恢复测试不等于生产部署；保留既定边界。 |
| 最低 / 延后 | 公网固定入口和服务生命周期。 | 不启动或重启服务、不改变公开范围；QA保持停用。 |

验证命令：`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`、`npm run check`、`git diff --check`。全量包含官方SDK、临时HTTP+bwrap、QA完整多工具闭环及新增轮询/分页场景；本轮没有新增真实公网或ChatGPT调用。日志临时位于`/tmp/localbridge-r9-followup-full.log`、`/tmp/localbridge-r9-followup-check.log`，永久结论以迭代记录为准。

本机验证与用户网页报告分开记录；本轮改动仅测试编排、Agent说明及文档，不新增工具/改变执行权限，体验版本仍9。新源码以sourceId区分；不为指引更新打断现有任务。后续网页只补短作业轮询/小日志分页，无需反复重做已通过的大闭环。详见双Agent迭代记录最新章节。


## 2026-10-18 当前：R6复核与ChatGPT连续开发优化

本节优先于历史路线：ChatGPT网页Chat自定义MCP为主要验收客户端，Codex/其他标准MCP客户端保持兼容；Arena不再同等优先。公网入口/服务生命周期仍最后处理，现有QA继续停用，不启动已急停的真实服务。

- 设备预检：负载0.32/0.22/0.19，可用内存6778MiB、根盘13GiB；真实服务inactive/历史panic-stopped。源码仓库是/home/cat/mcp/LocalBridge-Linux-RK3588；配置业务roots仍/home/cat/Projs与/home/cat/Projs/yolo，独立QA为/home/cat/LocalBridge-QA/qa-5a513a1a-0185-4637-8c86-e8b63ce84aa0且disabled，三者不混用。
- LB-003：确认服务声明只含成功结构，但错误带structuredContent.error。安装的官方MCP SDK Client在listTools缓存schema后，无条件校验有structuredContent的错误，复现-32602 InvalidParams；此前raw HTTP/Python测试没经过此校验，覆盖不足。原始领域码正确，不应笼统归因平台。已改tools/list输出契约同时接受严格成功结果与错误对象，保留isError/旧字段，增加error.category与第二文本块的JSON恢复信息；真正ChatGPT内部路径及刷新后表现仍需网页复测。
- LB-002：现有配置root内文件本来可跨文件/命令/Git调用共享；报告在业务root连接下只授权/tmp写入，私有/tmp再次隔离，未证明共享root能力损坏。已用真实SDK+工具发现升级qa-check，多独立调用完成故障→新会话接续→搜索/读取/预览/补丁→测试通过→Git差异→计划更新；不把一次Shell脚本当完整开发验收。
- LB-002最新决策（用户明确否决一任务一目录方案）：日常Vibe Coding直接复用明确授权的真实项目workspace/root，文件、Shell cwd与Git path保持一致；不复制工程、不按任务新建root/ID/token、不新增任务TTL/容量扫描/自动清理机制。安全测试使用小型临时隔离工作区，仅创建必要样本；本机qa-check继续使用临时配置和唯一子目录，结束只清理自身创建的测试内容。既有QA保持停用，真实项目的技术可写权限不等于本次具体操作授权。
- 后续优先级：先在既有本机验收基础上准备ChatGPT真实项目的小范围、多工具开发复测，检查错误恢复与会话接续；不为此扩展存储管理功能。真实项目验收须由用户明确指定项目和允许修改范围；当前不修改业务工程、不启用QA、不启动真实服务。公网入口/服务生命周期保持最低优先级。
- 归档：保留现有24h/64MiB/8MiB与UTF-8分页；新增独立Node服务进程正常重启和受控崩溃恢复测试，仅临时进程。确认结果恢复、无终态JOB_INTERRUPTED、过期/损坏处理及计数器不重放验证；真实生产服务不重启。
- 体验版本9，16个Coding工具；普通工具名称、成功结果字段、SHA/补丁、认证和默认sandbox保留。开发/测试状态及下一轮网页场景见docs/DUAL_AGENT_REVIEW_2026-10-15.md最新章节。

基线164/164；LB-003新增回归在修复前1失败（-32602），修复后针对性25/25、QA/SDK针对性7/7。最终全量168/168（fail=0/skipped=0）、check/diff通过；实际QA验收体验9、官方SDK多工具闭环通过。实际ChatGPT连接器当前不可用，不等同已完成网页验收。

### 下一步执行安排（2026-10-18，工作区方案修订后）

本次执行结果：官方SDK恢复针对性4/4，全量169/169（fail=0/skipped=0，约102秒），npm run check和git diff --check通过。代码修改仅Agent指引；新增连续错误恢复集成用例，未改变工具契约或安全机制。真实网页/公网和业务项目写入未验证。

1. **P1 / 已实施并验证**：服务端Agent指引跟随新决策，日常直接编辑已授权真实项目，安全测试使用小型临时隔离工作区；不要求新增任务目录/token。新增官方SDK多调用恢复用例，覆盖错误参数拒绝后纠正、用户并发修改导致STALE_FILE、重新读取与预览补丁、保留用户修改后提交。
2. **P1 / 下一轮网页验收**：用户后续明确真实项目及允许修改范围后，直接在该项目做小范围文件→命令→错误诊断→补丁→验证→Git差异→计划接续；安全性失败用例留在临时测试工作区。先刷新工具元数据并记录体验9/sourceId，不将本机SDK结果当网页通过。当前不自行选业务项目写入。
3. **P2 / 按证据修复**：收集网页外层错误与领域码/requestId、原jobId和版本信息；只针对可复现缺陷开发，不自动重提不确定命令、不为无证据猜测增加工具。
4. **需单独评审**：生产worker保活、严格宿主读取隔离仍保留待评审，不接入原型或改变安全边界。
5. **最低优先级**：公网固定入口与服务生命周期，按既定要求延后。本机验证不启动当前真实服务、启用QA或改变公开期限。

---

## 2026-10-16 当前执行顺序：按开发任务成功率排序

本节为当前路线，优先于下方历史建议。用户明确要求：**公网入口与服务生命周期排在最后，其他事项解决后再考虑**；本轮不改隧道、公开期限、linger或服务启停。

| 顺序 | 工作项 | 收益 / 成本与依赖 | 当前实施边界与验收 |
|---|---|---|---|
| 1 / P1 | 独立QA工作区与可重复多工具验收 | 收益最高、成本低；先消除多轮测试只允许/tmp但连接业务root的阻塞。 | 开发本机qa-create，生成home下私有唯一目录和默认停用的sandbox工作区；不扩大已启用范围。实际启用公网可写入口在目录/配置可审查后由owner决定。验收普通文件/命令/Git共享及业务配置不变。 |
| 2 / P1 | 错误兼容与偶发桥接故障诊断 | 中等成本；错误code被泛化直接影响Agent恢复，先复用requestId/jobId证据。 | 保持isError与领域码；完善可重复的只读诊断和客户端识别，不承诺修改平台桥接。诊断不运行命令、不自动重试写入。 |
| 3 / P2 | 长任务完整日志与执行结果存档 | 高价值、中等成本；先让Agent取到完整错误，后续任务恢复依赖持久结果。 | 设计私有、有配额/保留期的日志和元数据存档；不保存命令/凭据，不因归档失败盲重放。长编译先分阶段，超时上限扩展须本机受控配置，不直接取消限额。 |
| 4 / P2 | 任务进度恢复 | 高价值、较高成本；依赖第3项的持久结果。 | 结果恢复已实现；用户进一步同意独立worker本机原型，验证控制器退出/重新接入、停止与撤权。原型不接在线MCP、不创建系统服务/身份；生产保活仍需独立cgroup及生命周期接入评审。 |
| 5 / P3 | 严格执行隔离和按需硬件调试 | 对普通编辑非前置，对不可信工程/设备调试重要；成本和权限风险高。 | 提出独立低权限身份、路径/设备白名单、固定服务动作方案，再讨论实施；不直接放开host模式或创建系统账号/服务。 |
| 6 / P4（最低） | 公网固定入口与服务生命周期 | 当前入口可用，用户明确延后；依赖前述任务能力与验收稳定。 | 等其他事项处理后再考虑命名隧道、固定HTTPS、服务期限/linger。当前不开发、不部署。 |

历史桥接内部失败并入第2项，长期稳定性验证随每阶段进行，不额外进行设备压力或破坏性故障注入。每阶段更新本节状态与实际验证结果，不以工具数量衡量进展。

- 当前设备预检：负载1.18/1.38/0.89，可用内存6750MiB、根盘剩余14GiB；服务PID3973、healthy/http2。
- 阶段1：本机实现完成。新增qa-create/qa-check；已准备agent-qa（42062c3b-a473-4451-80bf-76cb12dcdd58），root=/home/cat/LocalBridge-QA/qa-5a513a1a-0185-4637-8c86-e8b63ce84aa0，独立loopback验收通过。用户明确选择保持停用，仅本机验证；不启用此公网工作区，不再重复询问。
- 阶段2：本机完成。helper1.3新增只读diagnose，优先识别error.code并输出身份/请求/现有作业摘要，诊断不提交命令；真实在线服务loopback诊断healthy，历史平台异常未复现，未声称修复客户端平台。
- 阶段3：已完成。用户明确同意受限归档；目录默认 `~/.local/state/localbridge-linux/jobs`（随audit/XDG状态目录），700/文件600；保留24小时、归档数据总量64MiB、每作业预算8MiB，**包含最多1MiB元数据预留，合流日志上限7MiB**，超限保留连续UTF-8前缀并标truncated。归档含有界输出快照、workspaceId/root摘要/jobId/runtime身份、时间、退出码/原因与计数；不主动保存命令行/令牌/环境。输出可能敏感，沙箱遮蔽归档目录（含自定义位置）。活动作业预留预算，完成结果按期限/容量回收；归档初始化/容量不足在命令启动前拒绝，运行后写盘失败返回archiveState=failed、保留内存结果。新接口见docs/COMMANDS.md。
- 阶段4：完成“确认结果恢复+项目计划接续”的基础层；用户同意后进一步完成独立worker本机原型。临时MCP重启恢复失败结果→取中段日志→SHA补丁→验证成功→更新计划，计数器证明未重放。原型另以私有Unix socket、独立临时token/config、强制sandbox，验证真实控制器进程退出后原命令继续、新控制器取同jobId，以及原型stop/panic/到期/撤权终止；scripts/lb worker-check可重复。无终态归档仍JOB_INTERRUPTED，不虚构成功。**未把worker接入在线MCP/现有lb stop/panic；未创建系统服务/账号或改变生产进程归属**。现有KillMode=control-group仍会清掉服务组；生产保活、低权限worker身份及结构化TaskStore注册仍需后续评审，设备重启不自动续跑。
- 阶段5：现有execution/device/tasks是未接入的草案；不能宣称严格隔离或设备调试已交付。执行身份/服务拆分、路径与设备白名单的具体评审范围见双Agent迭代记录本轮章节；不直接创建系统账号/服务或修改host权限。
- 阶段6：按用户要求延后。

验证记录：归档前全量146/146；归档完成最终156/156；worker针对性7/7；最终全量164/164，收尾归档/恢复/worker针对性17/17，check/diff通过。QA-check和worker-check真实本机通过，QA仍停用。新增worker后的最终全量/check结果见双Agent迭代记录，不将本机IPC/loopback当公网或网页验收。收尾观察设备已于20:59重新开机、服务曾inactive，随后active/PID7535；本次仅只读核验，未启停服务或迁移作业。线上已体验8/归档available，磁盘含后续原型改动，sourceId不同；原型未接在线，不能把体验8理解为生产worker保活。

---

## 2026-10-16 最新：R5报告复核 / R6连续开发任务优化

详见 [双Agent迭代记录](docs/DUAL_AGENT_REVIEW_2026-10-15.md)。本轮先检查设备资源，nice+按测试文件串行；真实服务发现1个运行作业，未操作它或启停服务。

- **部署疑点澄清**：修改前运行目录正确，磁盘/在线sourceId均230d7605…；R5只改脚本/测试/文档，本来不在服务摘要内，helper1.2已交付。不能要求每轮sourceId/schema必变。新增sourceScope与独立参考脚本artifacts，体验版本 **7**、16工具；helper仍1.2。
- **体验修复**：参数错误标题分缺字段/未知/类型/越界，保留错误码与严格拒绝。read_file加rangeStatus(content/empty-file/beyond-eof)，保留旧空页坐标与SHA，不改变分页行为。
- **完整任务**：两个Agent身份/独立MCP会话共享同一临时多文件项目和Git历史；五测试初始恰两失败，接手查原job→搜索→预览/patch→拒旧SHA→五项通过→CLI11.70→更新计划→Git提交/clean。BOM/CRLF字节保真独立核对。
- **验证**：基线136/136，新增标题复现1失败，针对性37/37；最终串行全量 **141/141通过（fail=0/skipped=0）**，check/diff通过。真实本机六种领域错误、旧版公网ENOENT正确；连接器附加INVALID_ARGUMENT但保留error.code/requestId，历史RuntimeException未重现。
- **在线/剩余**：未重启、换址或延长公开期限，线上仍体验6/PID3524；新7仅临时实例验证，维护窗口启用需先查作业。QA入口授权/tmp公网预检策略未改；持续作业与平台异常仍未根治。
- **下轮**：R21身份范围与参考脚本、R22参数自纠/空页、R23获授权QA上的跨会话全链路、R24原始/连接器错误对照，保留历史基线。

---

## 2026-10-15 最新：R4报告复核 / R5客户端完善与集成验收

详见 [双Agent迭代记录](docs/DUAL_AGENT_REVIEW_2026-10-15.md)。两份R4报告没有确认新服务端Bug；主要是/tmp-only与当前业务workspace不匹配、客户端错误包装和验收覆盖空白。

- **独立验证**：现有sandbox先私有/tmp后绑定workspace，已支持指定/tmp子目录跨工具共享，无需改权限/挂载。新增临时真实HTTP+bwrap测试覆盖BOM读搜补丁、SHA/CAS、Git字面筛选、修代码执行及外部/tmp隔离。线上未新增workspace；公网受限测试预检仍不接受/tmp root，部署方案需owner另行授权/核验。
- **功能完善**：Python helper **1.2**，call/batch可选--raw-result保留_meta；新增wait JOB_ID有界轮询，0成功/1失败/2仍运行，绝不重提或取消命令。旧输出兼容。MCP协议行为不变，体验版本仍 **6**、16工具；R5不是协议版本号。
- **证据与回归**：报告两个requestId在真实审计找到requested/ok，报告开发job有started/finished(exit0)和关联tool.ok。基线131/131，针对性35/35，最终 **136/136通过（fail=0/skipped=0）**，check/diff通过。
- **公网/客户端**：新版helper真实公网只读info/ENOENT/wait既有完成job通过；首次公网失败、复查成功，不隐去失败。当前ChatGPT连接器Unknown tool，历史包装未重现。临时实例真实写入不等于网页新版本验收。
- **未改在线状态/权限**：未重启、换址、延长公开期限或修改业务工程。下一轮R17授权QA环境、R18文件/Git真闭环、R19raw/wait、R20连接器错误对照。自动workspace租约、持久作业、上游包装和长期可靠性仍待后续。

---

## 2026-10-15 最新：R3报告复核 / R4修复

本节优先于历史快照，详见 [双Agent迭代记录](docs/DUAL_AGENT_REVIEW_2026-10-15.md)。第二份报告实际文件名含R3前缀，已完整阅读两份对应报告。

- **确认修复**：Arena LB-006，search_files 独立解码仍吞首部BOM，上一轮read/patch修复未覆盖搜索。统一decodeUtf8供文件与搜索/正则worker共用，增加跨工具矩阵；工具仍16项，体验版本 **6**。
- **可观测性**：tools/call响应增加_meta.localbridge.requestId/runtimeInstanceId，错误增加error.requestId；审计使用已有requestId/jobId字段串联工具与作业，新增拒绝和输出合同失败事件，不记录参数/内容/凭据，保持审计不可用拒绝执行。
- **真实对照**：旧版体验5服务的本机及Python公网同路径ENOENT无附加分类；当前ChatGPT连接器额外添加error_code=INVALID_ARGUMENT。当前list正常，历史RuntimeException/内部失败未重现，不能判取消退化。Node公网一次ECONNRESET保留为失败记录。
- **验证**：基线128/128；修改前BOM搜索复现1失败；针对性33/33；最终 **131/131通过，fail=0/skipped=0**，check/diff检查通过。R4新代码在临时真实HTTP实例验证，公网仅旧版只读对照，未修改业务工程或扩大权限。
- **未部署/后续**：未重启线上服务或延长公网期限，15:33前检查仍体验5。需择机启动新代码并刷新schema，确认体验6/sourceId。R13搜索、R14错误关联、R15顺序取消/超时/跨会话、R16端点恢复流程为下一轮重点；保留R01–R12。
- **暂缓**：私有/tmp策略不改；自动workspace分配/TTL/清理需单独设计，持久作业与重大架构变更不在本轮实现。

---

## 2026-10-15 最新：第二轮反馈核查 / 第三轮修复

本节优先于下方历史快照，完整核查与复测步骤沿用 [双 Agent 迭代记录](docs/DUAL_AGENT_REVIEW_2026-10-15.md)。

- **确认并修复**：Arena BOM 丢失及 no-op 预览元数据错误；Git 特殊文件名触发 pathspec 误选邻居。修改前两项新增测试失败，原基线121/121通过；不能据此认定是上轮修改引入的退化。
- **共同改进**：connection_info 增 buildInfo 启动源码 SHA-256 指纹，体验版本升至 **5**，工具仍16项。指纹不等于 Git SHA/构建时间；配置/token/工作区内容不参与。文件读取保留 U+FEFF，增加 hasUtf8Bom；Git file 按字面路径筛选。
- **待验证/暂缓**：ChatGPT 错误外包装仍缺当前网页对照；真实本机原始 MCP 正常返回结构化 ENOENT，已连接插件返回 Unknown tool。每命令私有 /tmp 是隔离策略，不取消；自动分配隔离测试工作区及 TTL/清理需要单独设计。
- **验证**：基线121/121；最终 **128/128通过（fail=0、skipped=0）**，npm run check、git diff --check通过。独立临时实例完成真实 MCP 文件工具/Git联合调用、Python客户端调用；细节见迭代记录。不修改用户业务工程、不扩大权限。
- **部署状态**：本轮未重启真实服务或延长公网时限；10:10（Asia/Shanghai）前只读检查体验版本仍4、healthz=200。新代码需择机启动，客户端刷新工具定义后确认体验版本5及 sourceId；历史运行状态不代表当前在线。
- **下一轮重点**：R09 BOM字节保真、R10特殊Git路径、R11部署指纹、R12原始响应与网页错误对照，同时保留R01–R08旧回归。

---

## 2026-10-15 最新：Arena / ChatGPT 双报告交叉复核

**本节优先于下方历史快照。** 已完整阅读实际位于 docs/ 的两份 Agent 测试报告（myDocs 路径不存在），不修改报告原文。核查矩阵、取舍与下一轮 R01–R08 场景见 [双 Agent 修复记录](docs/DUAL_AGENT_REVIEW_2026-10-15.md)。

- **共同与独有结论**：共同关注错误呈现与暂存路径；Arena 的未知字段/dryrun 落盘、校验错误和取消 hint 均确认；ChatGPT 的列表截断误报确认，Git clean 属语义歧义。ChatGPT 未及时取消与 Arena 活跃取消成功不矛盾。上游 RuntimeException 包装、原生 Arena 挂载与长期网络可靠性分开记录，不当作本轮后端已修复事实。
- **P1 修复**：顶层工具参数和 hunk 严格校验，未知字段在动作前 INVALID_ARGUMENT；不猜测字段或默认剥离。src/tool-calls.cjs 通过 SDK 公开调用接口统一参数/输出契约处理，原有实时权限、token、审计、SHA 和沙箱限制保留；无效请求不写文件、不启动命令。
- **接口完善**：校验错误提供有界字段路径/约束/允许字段、不回显参数值；业务错误补 retryable 与范围/FILE_BUSY 恢复提示，保留旧文本。列表按内存缓冲标记截断；新 outputIncluded/truncationScope/BufferTruncated 区分裁剪与缓存损失。git_diff 增 diffEmpty、clean 保留别名。
- **取消与暂存**：cancel 的 idempotentHint=true，重复取消不重设 SIGKILL 期限；workspace_info 提供建议 .localbridge-tasks 父路径与 ephemeralPaths，不自动分配或清理目录。增加 commandsEnabled/hostShellAllowed 别名，旧字段保留。体验版本 **4**，工具仍16项；空范围读取语义写入 schema。
- **验证**：基线 **110/110**；初轮针对性 **37/37**；最终 **121/121 通过（fail=0、skipped=0）**。npm run check、git diff --check 通过。Python 实际连接本机独立真实 MCP 验证版本4、batch、拼错预览拒绝且 SHA/内容不变、后续操作停止和沙箱命令 exitCode=0；全量含权限/路径/桌面/隧道旧回归、输出契约故障注入和 rename 暂停下的 FILE_BUSY/后续 STALE_FILE 联合测试。测试仅用临时配置/目录，未触及业务工程。
- **运行与未验证**：当前真实用户服务 inactive，MCP-test 插件只读连接尝试不可用。本轮未启停真实公网或制造断网，网页外包装和新版本网页端到端仍待用户复测。部署时启动新代码、重新取得 URL、刷新元数据并确认体验版本4；历史 healthy 状态/PID/期限均不代表当前在线。
- **后续**：优先 R01/R02 参数拒绝与 SHA 不变、R04 列表日志、R05 活跃取消、R06 Git 未跟踪、R07 暂存、R08 跨会话。固定入口、持久作业、网络故障/大仓库压测与自动清理 API 暂缓，不扩张权限或重构整个架构。

---

## 2026-10-14 最新：公网隧道恢复

**本节优先于下方历史运行状态。** 用户反馈 public 启动后 degraded/reconnecting、无法取得可用地址。本轮已实际定位、修复并恢复公网，详见 [故障与恢复记录](docs/TUNNEL_RECOVERY_2026-10-14.md)。

- **证据**：板端 MCP /healthz=200；QUIC 实际流超时，HTTP/2 可注册；原管理器只暴露退出码且 90 秒可能打断 auto 回退；Node 自检未启用已有环境代理。新域名也曾短暂出现本机 DNS 与公共记录不一致，随后同地址恢复。
- **代码**：lb 默认 HTTP/2，本机 LB_TUNNEL_PROTOCOL 可选择 auto/quic；暴露实际协议、安全分类诊断/恢复提示，auto 启动宽限 180 秒；启用已有环境代理；start 只有公网自检通过才报告可接入，失败返回非零且保留本地运行，不自动轮换健康失败地址。
- **恢复**：无运行中用户作业后重启原有两工作区，PID=24302，running/healthy/http2、retryCount=0；目录/权限保留（均沙箱）。截止 **2026-10-15 01:08:15 Asia/Shanghai**。完整地址仅保存在本机私有连接文件；使用 scripts/lb url 获取当前两个工作区地址，旧域名需在客户端替换。
- **验证**：真实公网两个工作区均完成初始化、16 工具发现、沙箱命令 exitCode=0 和跨会话查询，体验版本3。全量 **110/110 通过**，check/diff 检查通过；未运行业务工程。HTTP/2/TCP7844、Quick Tunnel、Linger=no 的环境限制已记录，不宣称用户网页会话已经验收。

---

## 2026-10-14 最新：Arena 黑盒评估反馈修复

**本节优先于后续历史快照。** 本轮直接依据 Arena-localbridge-mcp评估报告.md 核对源码与实现，完整 16 项建议的准确性、处理和暂缓原因见当时的「本轮核查记录」（该 `docs/ARENA_FEEDBACK_2026-10-14.md` 文件后续已从仓库移除）。原始报告保留；不扩大真实共享范围、不改变实际工作区权限、不做大规模重构。

- **已完成**：命令 run/query 支持 waitMs=0..10000，默认异步兼容；首轮建议轮询 200ms、逐步至 1000ms。保留合流 output，增加 bounded 开头与 stdout/stderr 尾部及截断统计；tailChars=0 默认不返回正文，显式 headChars 可覆盖；allowUnsandboxed=true 回显 ignoredFields、模式不变。
- **已完成**：write_file.createParents（默认关闭、逐段验证、版本与原子写不变）；read_file.lineEnding、目录 EISDIR；列表 size/mtime/isSymlink（链接仍排除）；patch hunkIndex/matchCount/有界候选行与空锚点恢复；搜索四类跳过计数及完整性指引。
- **已完成**：16 个 Coding 工具的输入说明/outputSchema，保留旧文本 JSON 与 structuredContent；所有只读错误标记 actionMayHaveCompleted=false，写入后审计失败继续提示结果不确定。Agent 指令与客户端无关，体验版本提升至 **3**。
- **已完成**：Python JSONL batch（64 次/5 MiB、同会话、预检、首错停止、无重放、凭据脱敏），DNS/超时/1033 恢复说明，空响应不能误报成功，初始化失败会清理会话。
- **额外安全修复**：已知常用凭据路径补充遮蔽并拒绝遮蔽路径链接；Skills 发现/读取拒绝链接、绝对路径及遍历，最终文件 O_NOFOLLOW+1 MiB 有界读取。报告中的“凭据不可见”不能由不存在推出，也不等于全面隔离。
- **纠正结论**：现有异步前台作业已支持“服务运行中、另一个命令验证”，不需新增 detach 才能做到。宿主模式可访问硬件，但沙箱设备直通仍未实现。只读 Git/文件保护规则不约束已授权 Bash。resources/prompts 不支持属于可选能力缺失，未视为协议故障。
- **验证**：基线 74/74；最终 npm test **104/104 通过，fail=0、skipped=0**，含真实本机 Bash/bwrap、16 工具 MCP 整合、错误/审计边界、跨会话、Skills 逃逸和客户端 fake HTTP。npm run check、Python AST、git diff --check 通过。未执行用户业务工程功能测试，未将本机结果宣称为网页验收。
- **收尾验证**：目录元数据读取容忍条目同时被删除；文件/MCP 相关回归 13/13 通过。CLI 用独立状态/systemctl fixture 验证当前/历史状态和旧 PID 地址拒绝，真实只读公网启动前置检查通过；未开隧道。
- **文档**：新增 docs/ARENA_FEEDBACK_2026-10-14.md，README、COMMANDS、ChatGPT/Arena 共用指南和 Arena 快速指南同步。
- **部署状态**：现场 systemd 用户服务 inactive，状态文件保存的是此前运行快照；lb status 已区分历史状态，lb url 拒绝使用旧进程地址。本轮未启动/重启真实公网服务或更改 systemd/Linger。要体验新功能需启动更新后的服务、取得当前 scripts/lb url、刷新插件元数据，并确认 connection_info.agentExperienceVersion=3；Python 适配需重新上传更新脚本。后续历史段落中的地址截止时间不代表当前可用。
- **后续讨论**：设备白名单、服务托管、固定 HTTPS/Named 部署、网络隔离、持久作业恢复。保留现有草案，不把它们算作本轮交付；更多 Git/删除/move/tree/resources 按后续真实反馈选择。

---

## 2026-10-14 最新：命令策略与 ChatGPT / Arena 共用 MCP

**本节优先于下方历史快照。** 用户要求 shell=false 仍可执行沙箱命令、shell=true 直接宿主 Bash；同时所有 Agent 体验改善必须兼容 ChatGPT 网页 Chat 插件与 Arena。

- **规则已实现**：version=2 配置新增 commands 总开关。commands=false 完全禁止命令；commands=true 时 shell=false 强制 bubblewrap、shell=true 直接以服务用户身份运行 Bash。远端 allowUnsandboxed 仅保留参数兼容，不能绕过本机模式；缺少 bwrap 的沙箱模式拒绝执行。
- **迁移**：version=1 旧 shell=true 安全解释为 commands=true/shell=false；旧 false 仍禁止命令。读取不修改私有配置；本机配置操作原子迁移到 v2，保留凭据/目录/其他工作区权限。宿主执行必须本机明确 set-shell ID on。
- **本机管理**：新增 scripts/lb set-commands ID on|off；set-shell 只选择宿主/沙箱。默认新工作区启用沙箱命令；只读公测禁止所有命令。watchdog 在总开关关闭或模式/工作区变化时结束不符合策略的作业。
- **通用接口**：workspace_info 返回 commands/shell/commandMode/legacyConfig；作业返回 executionMode/sandboxed；agentExperienceVersion=2。Agent 指令、工具注解、结构化结果、错误恢复、异步命令和跨会话查询不按客户端分叉。
- **ChatGPT 直连**：添加自定义 MCP 服务器，粘贴 scripts/lb url 中完整 HTTPS URL，包含路径 token，Authentication 选 No authentication；认证仍由本服务的路径凭据执行。无需 Python 适配。创建/安装后在支持工具的 Chat 对话选择插件；更新后 Refresh 元数据。
- **验证**：最终全量测试 **74/74 通过**，fail=0、skipped=0；语法及差异检查通过。板端实际 MCP 初始化、16 工具发现、跨会话命令查询通过，exitCode=0、executionMode=sandbox、输出 SHARED_MCP_V2_OK。未执行真实业务工程功能测试，也未在用户网页会话中验收。
- **运行**：更新后板端服务 active，临时公网截止 **2026-10-14 16:50:13 Asia/Shanghai**；Projs 工作区实际 commands=true/shell=false/mode=sandbox，旧配置边界保留。旧隧道持续 530/1033 后，仅重建隧道子进程，MCP 实例与作业记录保留。**新公网地址实际初始化、16 工具发现、命令执行及跨会话结果查询均通过**，exitCode=0、输出 SHARED_PUBLIC_MCP_V2_OK。板端 Node 健康自检仍因 ETIMEDOUT 报 degraded；实际 Python 公网 MCP 调用（使用现有代理环境）成功，不能将自检状态等同于网页验收。
- **私有接入文件**：完整最新地址保存在 /home/cat/.local/state/localbridge-linux/mcp-url.txt（0600），arena-mcp-url.txt 同步；Python 客户端 connection.json 已刷新。两种网页客户端使用相同完整 URL。地址未写入仓库，尚未在用户 ChatGPT/Arena 网页中验收。
- **文档**：docs/CHATGPT_ARENA_MCP.md 为当前双客户端接入与命令规则；README、COMMANDS、BRIDGE_SERVICE、Arena 指南和发布清单同步。BEGINNER_GUIDE 顶部标明旧 set-shell 总开关步骤已废弃。

---

## 2026-10-14 当前优先级：Arena Max 立即接入与 Agent 体验

**本节为前一阶段快照，当前命令语义及运行状态以上方最新章节为准。** 用户明确暂不拟定项目功能测试目录，先完善通用功能；随后进一步将最紧急目标调整为官方 https://arena.ai/agent 的 Max 远程开发体验。完整架构改造后置，不再等待测试工程或固定域名配置才提供可用接入。

- **已实现并启用**：src/agent.cjs 提供按权限裁剪的 Agent 指令、真实工具注解和结构化错误恢复；server 返回结构化结果并兼容原文本 JSON；workspace_info 返回实际 root/相对路径约定/Shell 边界/并发；connection_info 返回 runtimeInstanceId、agentExperienceVersion=1、内存作业边界；jobs 输出增加 completed/success/轮询提示/cwd/时间并修复零尾部；会话回收避开正在处理请求的会话并计入初始化配额。
- **接入辅助**：scripts/arena-mcp.py，Python 标准库客户端，可由 Arena Bash 调用 MCP；凭据从 stdin/私有文件输入、不在 argv/输出暴露。每次调用自动初始化并关闭会话，依靠工作区作业归属实现跨会话查询。保留 SHA 文件版本，HTTP 错误精简为状态/错误码，不倾倒网关 HTML。
- **当前工具集**：12 基础 + 4 命令 = 16，桌面关闭；没有把尚未验证的新模块注册为工具。现有 /home/cat/Projs 工作区 enabled/write/shell=true，code/robot 两个工作区仍禁用；未新增目录或扩大权限。
- **运行状态**：按用户立即体验意图，恢复既有 Quick Tunnel 公网服务 2 小时；截止 **2026-10-14 12:26:05 Asia/Shanghai**。完整 bearer 地址仅保存在本机 owner-only 私有连接文件，不写仓库或计划。公网刚启动曾返回 530/1033，随后同地址恢复健康并完成实际 MCP 初始化/connection_info/workspace_info；没有通过重启盲目更换地址。
- **验证**：接入相关现有回归 24/24 通过；check 与新增文件语法通过。板端真实 MCP 烟测通过：16 工具、体验版本 1、跨会话命令 exit=0、零尾部为空。**公网 MCP 也已通过实际初始化、16 工具发现和跨会话命令查询，exitCode=0、输出 ARENA_REMOTE_MCP_OK**；使用即将交付的 Python 客户端完成。没有运行用户业务工程或测试其业务功能。
- **产品核验**：Arena 官方确认 Max 路由与 Agent Bash。未查到自定义 MCP 入口的公开添加流程，故 docs/ARENA_QUICKSTART.md 提供“账号已有入口直连 / 没有入口经 Bash 客户端”两条路线，不编造客户端 UI。尚未在用户 Arena 网页会话中验收，不能把板端/公网烟测当作 Arena 已接通。
- **后置/未交付**：src/device.cjs、src/execution.cjs、src/tasks.cjs 为此前编写的模块草案，未接入 MCP；持久作业实现尚未完成。bridge/tunnel 有 Named 模式代码草案但未配置域名/凭据或部署。当前命令仍仅存内存，停服/重启会结束或丢失作业。
- **操作限制**：Linger=no，最后一个板端登录会话退出可能停止用户服务；本次未更改该系统设置。停止体验可用 scripts/lb panic。后续优先根据 Arena 实际调用反馈修复工具体验，再继续持久化与固定入口。
- **交付指引**：[Arena 快速接入](docs/ARENA_QUICKSTART.md)。原有未提交改动保留；未改业务工程。

---

## 2026-10-14 当前进度：远程开发能力评估与架构收敛

**本节及 [远程开发评估方案](docs/REMOTE_DEVELOPMENT_ASSESSMENT.md) 是本次工作树的最新快照；下方 2026-09-27 的开头摘要、M0–M7 表格和历史描述保留作沿革，不代表当前实现状态。代码能力以当前源码和实际测试为准。**

- **目标**：设备所有者本人，通过 ChatGPT 网页 Chat 插件与 Arena 网页 Agent MCP，在 RK3588 指定工程中进行读写、Shell 和 Git 状态/差异查看。完整编译/测试/调试作为后续阶段，首轮不要求演示自动修复或服务异常诊断。
- **GrillMe**：entry → grill-with-docs → grilling + domain-modeling；三轮九项问题已回答。第一阶段源码盘点与测试基线完成；第二阶段架构、第三阶段路线、第四阶段复用分析、第五阶段改造方案已写成评审文档，待用户确认共同理解，**尚未实施改造**。
- **范围已确认**：/home/cat/Projs/yolo/rk3588_3d_semantic_perception_test 可写并可受控执行；相邻 rknn_yolo_world_demo 单独只读；运行依赖按需只读。Git 首期只提供 status/diff。固定 HTTPS/命名隧道为长期主方案。命令继续并保存进度，下次对话恢复；不做常驻自主模型循环。宿主操作必须由执行层实际限制，指定服务动作另行预授权。
- **当前实现**：基础 12 项工具、命令 4 项、可选桌面 17 项，全开 33 项。已有版本文件写/补丁、搜索、Git 只读、异步 Shell、同工作区跨会话作业查询/取消/列表、隧道/审计/本机管理。没有内嵌 SSH 管理器；Python 为桌面辅助进程。
- **本轮验证**：在 LubanCat-5 V2 / Ubuntu20.04.6 / aarch64 / kernel5.10.160 / Node24.21.0 / npm11.19.0 环境运行 npm test **69/69 通过（fail=0、skipped=0）**，npm run check **退出码0**。使用临时测试实例，不运行真实工程任务、不操作桌面或急停真实服务。
- **当前接入状态**：MCP-RK 两个只读查询均连接失败；本地 scripts/lb status 返回 inactive / expired-stopped，服务于 **2026-10-13 21:48:03 Asia/Shanghai** 到期停止。本轮未重启/部署；历史 2026-10-10 用户报告 ChatGPT 跨会话命令成功仍作为历史证据，不能视为当前连接有效。
- **关键差距**：当前 Jobs 仅内存，跨会话可恢复不等于跨服务重启恢复；停服杀命令。Shell 独立于文件 write 开关，当前沙箱仍可读部分宿主文件，/run 与网络未隔离，合成 /dev 未透传摄像头/NPU。缺设备快照、动作级宿主授权、持久任务/输出、请求去重、资源预算与审计关联 ID。
- **测试工程事实**：主要为计划/benchmark 文本/启动脚本，目前不是 Git 仓库；脚本引用工作区外 Demo/FFmpeg，默认 TEXT_FILE 路径存在静态问题。仅记录发现，未修业务脚本、未 git init、未修改工程。
- **本轮文件**：新增 docs/REMOTE_DEVELOPMENT_ASSESSMENT.md（评估、能力映射、架构、路线和优先级）、CONTEXT.md（领域术语），两份新文档权限为 644，避免新增文件触发既有公网预检；本文件新增最新快照。启动时已有的八个未提交文件全部保留；未修改源码/测试/README、私有配置或已有文件权限。

| 新阶段 | 目标/验收重点 | 本轮状态 |
|---|---|---|
| Phase 1A | 双网页客户端固定入口；测试 RW/Demo RO；文件/Shell/Git 只读；跨会话输出与撤销 | 已有工具复用，接入与隔离改造待实施 |
| Phase 1B | 基础设备快照，SSH 运维/可选转发路径 | 设计，待实施 |
| Phase 2 | 按需项目扫描、构建/测试与验证 | 后续可选，不作为当前工程首轮验收 |
| Phase 3 | 日志/硬件诊断、固定服务动作 Broker | 后续按需 |
| Phase 4 | 完整任务存档、PROJECT_PLAN.md 摘要、重启对账与恢复 | 设计；最小作业落盘前移到 Phase 1 |

**下一步**：用户确认方案与目标理解一致后，先形成固定入口/两个客户端认证和会话行为验收，再具体设计隔离执行 profile 与持久作业接口。保持现有功能，分切片验证；每阶段或暂停前更新本文件。当前不创建插件、不配置域名、不安装系统服务或账号、不启动隧道。

---

> **本文件是项目唯一的持续状态入口（source of truth）。** 无论由哪个 AI 模型、哪个会话接手，请先读本文件，再核对项目目录和实际源码；不要只凭旧对话或历史文档判断进度。每次工作结束、因等待用户答复而暂停、发生阻塞或移交前，先更新这里的进度、验证证据、未解决问题和下一步，并重新读取核对写入结果。计划和已实现能力必须严格区分。
>
> 最后更新：2026-09-27（用户时区 Asia/Shanghai）；Windows 权威项目已同步离线短期公测安全增量并逐文件 SHA 读回；板上仍是旧版且公网未开放。状态：**M0 已验证；M1 部分完成；M2 板上 Node24/arm64 自动化测试 13/13 与 check 通过，用户报告仅 loopback 服务已启动且健康；用户报告板上仅本机 MCP 工具烟测 PASS/会话 DELETE 2xx/退出码 0，随后按 Ctrl+C 停机且 6793 不再监听；远程连接、Git/写流程仍待验收**。Linux 版移植尚未完成，未开放公网/通用远程 shell。负责人：用户决定需求和授权；AI 辅助设计、编码、测试记录与交接。

## 0. 一句话目标与成功定义

基于已有 Windows 项目 `LocalBridge`，在**不破坏原 Windows 版**的前提下，开发能在用户的 **RK3588 / Ubuntu 20.04.6 LTS / Linux aarch64 / GNOME X11** 开发板运行的 Linux 版 MCP 工作区桥接服务；优先实现强大的远程 Coding MCP（文件查找/搜索/分页阅读/版本安全补丁/Git 只读/受控任务），再分阶段实现图形桌面观察和操作、可用时的 AT-SPI 控件语义能力，保留明确授权、最小权限、可审计和急停原则。**不把 Windows 的 UAC/管理员服务“直接搬到 Linux”，也不把项目称为 RK3588 NPU 推理程序。**

首个可验证交付物：板上以普通用户启动 Linux MCP 服务，能初始化、列工具、在限定测试工作区列目录、按 glob 找文件、搜索内容、分页读取、读后版本安全编辑及 Git 只读检查，并拒绝越界访问和未经授权的写入/命令；命令执行默认关闭，按工作区本机授权后才可启用。随后在 HDMI 图形桌面的专用测试窗口上逐项验收列窗、截图、输入、控件树。用户最终决定是否需要配置 GUI、Cloudflare 公网入口及管理员相关功能。

## 1. 已核实事实、来源及边界

### 1.1 位置和访问方式

- **当前 MCP 工作区根目录（Windows 主机）**：`D:\DevelopSoft\AIsoft\Arena_ShunCode`。本项目目录：`LocalBridge-Linux-RK3588/`；本文件：`LocalBridge-Linux-RK3588/PROJECT_PLAN.md`。
- **原版源码（同一工作区中的独立目录）**：`LocalBridge-Share/LocalBridge/`；辅助软件：`LocalBridge-Share/LocalBridge-UIA/`。2026-09-27 在新 MCP 工作区只读核实了两目录和 `LocalBridge/package.json`：当前源码版本 `0.5.2`；Electron `^41.0.0`、`@modelcontextprotocol/sdk`、Express、Zod。此前在较窄的工作区对这两套软件做过静态源代码审查；新目录内的源代码在复制/改造前仍需核对版本与具体文件内容。
- 当前能力对照：`MCP_CAPABILITIES.md`（Windows 源码 34 项工具及 Linux Coding 增强）；模块映射/首版架构：`ARCHITECTURE.md`；**设计不等于实现**。
- 用户提供的远程 MCP 是 Windows 主机上的 **`arena-local-mcp` 2.0.0**（用于访问工作区），**不是 Linux 版，也不是待移植的 LocalBridge 运行实例**。Cloudflare Quick Tunnel 域名可能变化；**不要把带路径令牌的 MCP URL、会话 ID、邮件资料或任何凭据写入本文件/源码/日志**。新会话请向用户索取当前有效 MCP 地址；`127.0.0.1` 地址仅指服务所在主机，不能从远程执行环境直接使用。
- 当前**没有通过 MCP 直接连接到 RK3588 开发板**的能力；板上系统信息由用户在 HDMI 桌面和 SSH 手工提供。不要声称已经在板上运行、安装、验证或修改任何东西。

### 1.2 板子环境（用户亲自确认）

- 板上 `uname -a`：`Linux lubancat 5.10.160 #16 SMP Mon Apr 20 17:16:05 CST 2026 aarch64 ...`。
- HDMI 图形桌面终端：`XDG_SESSION_TYPE=x11`，`XDG_CURRENT_DESKTOP=ubuntu:GNOME`，`DISPLAY=:0`，`WAYLAND_DISPLAY` 为空，发行版 Ubuntu 20.04.6 LTS。SSH 会话曾返回 `tty`，**那是 SSH 自身的会话类型，不代表图形桌面类型**。
- 板上最初核实 **node/npm 未安装**；用户随后在板上将经预置 SHA-256 与官方清单双重校验（均 **OK**）的 Node v24.21.0 Linux arm64 包解压到 `$HOME/.local/opt/node-v24.21.0-linux-arm64`，实际返回 `linux arm64`、`node v24.21.0`、`npm 11.19.0`；**Node 运行时与 Linux MCP 项目已由用户在板上验证：SCP 到 `/home/cat/soft/LocalBridge-Linux-RK3588`、两个关键文件哈希一致，npm ci 安装 126 个包，板上测试 13/13 与 check 退出码 0；用户报告专用私有测试配置校验通过及仅 loopback MCP 启动/健康检查通过（未提供原始终端输出），用户报告本机工具烟测 PASS（未提供原始输出），远程接入尚未验收**。系统已有 `/usr/bin/python3=3.8.10`、`gcc=9.4.0`、`cmake=3.16.3`、`git=2.25.1`、`glibc=2.31`。XTEST/Composite 扩展、AT-SPI 总线、图形驱动、Electron arm64 的实际运行情况及磁盘/内存余量**尚未验证**。用户选择**在板上手动运行验收命令并回传结果**；目前不具有直接板上访问权。优先在板上 HDMI 桌面终端测试，避免把 SSH 缺少 X 授权/DBus 会话的问题误判为代码错误。

### 1.3 原版软件的作用与已发现限制

- `LocalBridge/src/main.cjs`：Electron 权限/工作区控制台；`src/server.cjs`：Express + MCP Streamable HTTP、工作区随机路径令牌、会话/权限校验；`src/files.cjs`：工作区路径限制与 SHA-256 乐观并发写入；`src/jobs.cjs`：任务与取消；`src/tunnel.cjs`：Cloudflare Quick Tunnel。
- 桌面后端 `src/desktop*.cjs`、`src/uia.cjs`、`native/Desktop.cs`、`native/*.ps1` 使用 Windows PowerShell、Win32、UI Automation；不能在 Linux aarch64 上原样运行。`src/jobs.cjs` 虽有非 Windows `/bin/sh` 分支，但 **cwd 不是沙箱**；一旦开放命令可访问工作区之外。
- `admin/*.cs` 和 `admin/manage.ps1` 属于 Windows .NET Framework/x64、服务/命名管道/SID/UAC 范畴；Linux 首版应排除。现有 Windows 版的管理员能力本来也仅限固定自检/只读探测，**不是**通用 UAC 批准。
- `LocalBridge-UIA/server.cjs` 独立 MCP `/mcp` 缺少主程序的工作区令牌认证，且有任意 `powershell_exec`，还可能自动开放 Cloudflare Quick Tunnel；**安全上不应原样发布或移植**。其有用的控件语义能力应在主网关统一鉴权下重建。是否当前正在运行该辅助服务，未核查，不作断言。
- Windows 分享包自带 `electron.exe`、DLL 和 `.cmd/.bat`，不能原样放到板上；需要在 Linux arm64 重新安装/构建依赖。Linux arm64 Electron 有发行包，但这不保证该板的 Ubuntu 20.04 用户态/GPU 配置兼容；须实机验收。已有 Windows 测试/旧 README 不能冒充 Linux 验收。

## 2. 范围：应做、按需做、不做

**首版必须做（以远程 Coding 为优先）**：独立目录开发；MCP 初始化/工具注册；工作区文件安全读取与 glob 查找、内容搜索、分页、读后版本写入/补丁（写权限默认关闭）；Git 只读状态/差异；环境诊断；按会话/工作区授权的命令任务（默认关闭）；撤销/急停；错误时不盲目重放有副作用的操作；Linux 普通用户运行；可重复的自动化测试和板上验收记录。设计细节见 `MCP_CAPABILITIES.md`，其中的建议工具尚未实现。

**桌面阶段必须验证后才宣称实现**：X11 专用测试窗口列表、唯一目标绑定与租约、真实截图、焦点/窗口/PID/几何变化拒绝、点击/输入后状态核对、锁屏/失焦保护；随后 AT-SPI 控件树、有限动作、密码值过滤。即使完成 X11 输入，也不代表所有应用、中文输入法、遮挡窗口、多屏或特殊权限窗口都可用。

**用户决策后按需做**：Linux arm64 Electron 配置界面（或替代的本机配置 UI）、Cloudflare 公网访问、固定域名/鉴权、特定的系统管理任务。默认先仅监听 loopback。无明确授权不得开公网、安装 systemd 服务、修改系统配置或开放 shell。

**首版明确不做**：把 `LocalBridge-UIA` 的独立无认证公网接口直接复刻；通用 root shell；Windows UAC/安全桌面自动批准；未经桌面用户许可跨会话输入；RK3588 NPU 推理；一开始就宣称 Wayland 支持（目标当前为 X11）。

## 3. 建议架构（设计草案，尚未落地）

```
MCP Client
   └─> Linux Bridge（Node.js、仅本机监听、工作区 token + 会话 + 审计）
       ├─> Workspace 文件能力（路径防越界、读取版本、写入授权）
       ├─> 命令任务（2026-10-08 起新建非公网工作区默认开启；普通低权限用户，非沙箱须明确告知）
       ├─> DesktopBackend 接口（Linux X11；租约、目标校验、截图、输入）
       │   └─> 同一已登录的 GNOME X11 桌面会话 / Xlib-XCB/XTest 等原生适配
       └─> AccessibilityBackend（AT-SPI / DBus；按目标进程/窗口限定）
```

- **服务与 Electron 解耦**：先做能无界面运行的 Node MCP 服务，管理 UI 可后加；Electron 仅作本机设置/授权入口时也不能被远程 MCP 随意操纵。
- **不承诺 API 1:1 复制 Windows UIA**：保留客户端有价值的工具语义时，用 AT-SPI 的实际接口实现，标注受支持场景。建议按原版路径逐个定位可复用 JS 逻辑，避免拷贝整个 `node_modules`、Windows 二进制、敏感配置或任意 PowerShell 工具。
- **X11 窗口截图分步选择**：先保证未被遮挡的可见测试窗口截图与尺寸；如确需被遮挡窗口捕获再实测 XComposite pixmap。输入原型可以评估 XTest；中文/Unicode 与桌面输入法另立测试项，不能以 ASCII 成功代替。
- **安全**：X11 同用户桌面是高权限操作域而非项目文件沙箱。目标身份、焦点、窗口可见性和锁屏状态逐动作校验；失败后暂停、重新观察，不自动重放；普通用户运行，最小目录权限，不提供 `sudo`/root 通用执行。

## 4. 阶段计划、状态和验收门槛

状态词统一：`未开始` / `进行中` / `已验证` / `阻塞`；只有源码、测试输出或板上事实足以支持时才能标记“已验证”。

| 阶段 | 要做什么 | 完成的可验证证据 | 当前状态 |
|---|---|---|---|
| M0 项目初始化 | 独立 Linux 目录和本计划，确认 Windows 版及板上环境，不动原版 | 项目目录及本文件存在；路径、版本、环境信息已核对 | **已验证：文件已创建且按 SHA-256 读回一致** |
| M1 基线和方案收敛 | 复核原版关键源码/测试、盘点 Windows MCP、设计远程 Coding 工具与 Linux 核心/桌面接口、采集板上只读探针 | `MCP_CAPABILITIES.md`、`ARCHITECTURE.md`、板上环境探针、风险与选型记录 | 进行中：源码/架构已核对，板上 Node24 arm64 与 Python/GCC/CMake/Git/glibc 已验证；X11 扩展/实际项目依赖未测 |
| M2 Linux 无界面 Coding MCP | 搭建服务；文件查找/内容搜索/分页/版本安全补丁/Git 只读/权限/审计/拒绝越权；命令默认关闭、本机监听；测试 | 本地自动化测试 + 板上真实 MCP initialize/tools/list/找-搜-读-改-查差异/拒绝越界 | **进行中：10 项工具；本机 CLI 凭据轮换/停用/写权限设置和不记录令牌/正文的审计；隔离 Linux x86 与板上 Node24/arm64 自动化测试均 13/13、check 通过；远程任务/远程连接与 Git/写入完整服务验收未完成；用户报告本机工具烟测通过** |
| M3 X11 只读桌面 | 窗口枚举、目标租约、截图、焦点/身份/锁屏保护 | 板上专用测试窗口真实截图及负面用例记录 | 未开始 |
| M4 X11 受控输入 | 鼠标/键盘、超时/急停释放、结果再观察 | 板上专用窗口真实点击/输入及拒绝用例 | 未开始 |
| M5 AT-SPI 控件语义 | 树遍历、检索、有限动作、敏感值屏蔽、过期引用 | 目标应用中的控件树/动作和密码/失效用例 | 未开始 |
| M6 配置 UI/公网部署 | 按用户决定的范围实现本机 UI、打包、鉴权/网络 | 安全审查、用户确认、实际客户端连接 | Windows 新项目已完成短期只读凭据/前置检查的离线增量；实际公网部署仍未开始 |
| M7 稳定性与交付 | 文档、升级/回滚、安装与卸载、长时运行、资源评估 | 板上回归记录、用户验收清单 | 未开始 |

**阶段顺序可依用户优先级调整，但不能绕过授权或把未测试的功能写成已完成。**

## 5. 当前真实进度、已做/未做

- 已完成：使用用户提供的新 MCP 地址只读连接 Windows 工作区；确认根目录、`LocalBridge-Share` 两套源码存在；读取主程序 `package.json`（版本 0.5.2）；结合此前只读源代码审查，完成 Windows 软件作用、风险、Linux aarch64 可移植性判断；用户确认 RK3588 上 Ubuntu 20.04.6 GNOME X11 环境。
- 前一阶段完成：用户在板上完成官方 Node v24.21.0 arm64 包的双重哈希校验、解压与启动验证：`linux arm64`、`node v24.21.0`、`npm 11.19.0`；选择先**仅 SCP 传输与哈希比对**，并未授权板上 `npm ci`、服务启动或公网。新建 `src/audit.cjs`、`test/security.test.cjs`，本机 `setup.cjs` 新增 `rotate`、`disable`、`enable`、`set-write`；服务在工具请求前后记录**不含参数、文件正文、token 的审计元数据**，配置/审计文件要求用户权限和工作区外路径。隔离 Linux x86 / Node 20 `npm ci --ignore-scripts && npm test` **13/13**、`npm run check` 通过，新增会话禁用/恢复与审计负面用例；Windows 新目录文件已读回验证，旧版未改。**板上 Node24 已验证可运行；本项目已传输、安装依赖并通过板上自动化测试 13/13 与语法检查；用户随后报告私有配置/loopback 健康和本机 MCP 工具烟测通过（PASS、DELETE 2xx、退出码 0），远程与完整开发流程未验收。**
- **仍未做**：未复制/修改 Windows 原版源码；助手从未直连 RK3588；尚未验收板上真实 MCP 工具会话、Git 项目、写入流程、图形/输入、远程公网接入或通用命令。用户已在板上安装依赖、运行测试，并报告仅本机 loopback 服务启动/healthz 通过；未来功能仍须实测。
- 项目当前文件：`PROJECT_PLAN.md`（唯一持续状态入口）、`MCP_CAPABILITIES.md`、`ARCHITECTURE.md`、`README.md`、`package.json`、`package-lock.json`、`docs/{NODE24_SETUP,BOARD_SCP,BOARD_LOOPBACK,REMOTE_ACCESS_PLAN,REFERENCE_BRIDGES_REVIEW}.md`、`src/{files,search,config,setup,server,git,audit,skills}.cjs`、`test/{files,search,server,setup,git,security}.test.cjs`。**已实现** 10 项 loopback MCP、Git 只读、本机凭据轮换/授权 CLI 与最小化审计；**未实现** 远程命令/桌面/公网；板上自动化测试已通过，用户报告 loopback 健康及本机 MCP 工具烟测通过；**远程接入、Git/授权写入流程仍待验收**。

- **最新增量（2026-10-10，MCP 注解 + Skills 框架合入正式 src/）**：在保持原服务形态（loopback 6793、既有工具/权限/审计不变）前提下，增量并入 Phase 0（工具 `readOnlyHint`/`openWorldHint` 等注解，纯元数据）与 Phase 1（Skills：新增 `src/skills.cjs` 与只读工具 `list_skills`/`get_skill`，从全局 `$XDG_DATA_HOME/localbridge-linux/skills` 与工作区 `.skills/` 读取指引文件夹）。来源为沙箱 `upgrade-sandbox` 与正式 `src` 的 `diff`（唯一差异即这两块），经公网 MCP 客户端实测（`mcp-probe.cjs`）验证 `tools/list` 含两新工具且 `list_skills`/`get_skill` 可用。注解由与鉴权同源的 `permission` 常量驱动，不随 `workspace.write` 动态变化。详见第 8 节更新日志。

- **最新增量（2026-09-27，仅 Windows 权威项目代码已落地）**：用户同意仅离线开发/测试，已按原始版本写入并 SHA 读回 `package.json`、`src/{config,setup,server,public}.cjs`、`test/public.test.cjs`、`docs/PUBLIC_TRIAL_OFFLINE.md`。实现独立私有配置的 1–60 分钟只读公测凭据、每请求过期/禁用、禁止公测写入、启动显式 ACK 和 Linux 源码/依赖/测试目录权限预检，仍只监听 loopback；**无 cloudflared 安装、无隧道、无板上新版测试**。隔离 Linux x86 / Node20 `npm ci --ignore-scripts --no-audit --no-fund` 126 包、`npm test` 17/17、`npm run check` 0；Node20 不满足 engine >=24，板上 Node24 须重新跑。板上现有源码 0707 / 部分文件 0664 及 `/home/cat/soft` 775 若不收紧，公网模式预检应拒绝；用户仅选定将来手动收紧，未授权立即 chmod。启动预检不代替人工检查无机密测试工作区或运行时隔离。Windows MCP 本回合由用户提供，核实其身份为 Windows `arena-local-mcp 2.0.0`/指定工作区后仅用于新项目版本写入和读回；**未调用 `run_command`、未执行 SSH、未访问板子**。用户询问将来经 Windows SSH 控制板子：需再明确授权具体只读范围，不因能 SSH 就自动接板；不要记录公开 MCP bearer 地址。

- **板上只读预检补录（2026-09-28 合并；用户提供原始终端输出，助手未直连）**：板上仍是旧副本 `/home/cat/soft/LocalBridge-Linux-RK3588`；Node v24.21.0，6793 无监听。旧文件 SHA-256：`package.json` `15714b992579f24756626e2cd70d9bfcbdd2921a3d333f7ef9845e77cd41f28b`、`src/config.cjs` `0de03d3e787ca61bc61aa770f8b30aaefbf2f2546260106e36a121f3c969c2b1`、`src/setup.cjs` `78d684970fbdd56a66174e48be76f8ebc30ab4c7f9ebe4e707bab61f8911dd73`、`src/server.cjs` `bb45c423e1777b244919ebd39f56c7e367dcd60c117f181524f7054608690d87`，均与旧基线匹配。`src/public.cjs`、`test/public.test.cjs`、`docs/PUBLIC_TRIAL_OFFLINE.md` 经 `test -e` 报 ABSENT，**尚未排除悬空符号链接**。权限：`/home/cat` 755、`/home/cat/soft` 775、项目根/src/test 707、抽查源码 664，所有者 cat:cat；其他本机账号可篡改代码，公网启动预检应拒绝；用户仅同意将来公网阶段手动收紧现有项目目录，**尚未授权 chmod**。新版未在 RK3588 Node24 测试。
- **Windows 新版增量当前 SHA-256（2026-09-28 经 MCP 读回，供板上隔离暂存逐文件核对）**：`package.json` `46c6ae3d844fb0606c22141e9da4df0cbd21caedd1686a5e3243fa7e6deb428f`；`src/config.cjs` `c7c1a5128fc5e4620be3e49543430dc084b3c2367d143e995143c658dd0eee45`；`src/setup.cjs` `b7484f23c5084413d4ff609510e8d5628dfba40a901d264bbfcc0c843fbb15b2`；`src/server.cjs` `8e04722eb6fb1430858234d4995080e59f23382d86aa1721e5d68915b33796ab`；`src/public.cjs` `1188e624e26c55c785c9c6644d39a857b3eef2491a9b7e7aece92b747d4b3029`；`test/public.test.cjs` `498d24d11b1bed481c813c4c5a9e84ea0fabd46be12f6c1cb58aa9541f465a91`；`docs/PUBLIC_TRIAL_OFFLINE.md` `b1936fb9f286d6afeeeb38fbdda17462a4b1fc641776e1539d600cf0db29dd1d`。
- **Arena 接入事实（2026-09-28 合并）**：用户当前 Agent Mode 无可见 MCP 添加界面，做法是在对话中发送 URL，由助手在沙箱中手写 HTTP JSON-RPC POST（initialize → notifications/initialized → tools/list / tools/call，携带 `mcp-session-id`）。已连通的是 Windows `arena-local-mcp 2.0.0`（win32、Windows 工作区），**不是 Arena 自动注册工具，也不是板上 MCP**；不要把 Windows URL 误判为板上地址。用户希望将来以同样方式发送开发板自己的 MCP URL。Linux `/mcp/<64hex>` 完整公网 URL 本身即 bearer 凭据；用户已知聊天记录会保留凭据，同意将来**仅为独立无机密、只读、1–60 分钟、可撤销的公测**在对话中交付——这不是现在开公网的许可，绝不可用于长期令牌/真实项目/通用 shell，任何 URL/token 不得写入文档、源码或日志。
- **Arena 本地草稿状态（2026-09-28）**：本轮新 Arena 沙箱工作区为空，`WINDOWS_SYNC_BLOCKED_ARENA_CHECK.md`、`.remote-project-plan-updated.md`、`docs/ARENA_CLIENT_CAPABILITY_CHECK.md`、`docs/BOARD_OFFLINE_UPDATE_DRAFT.md` 均不存在（会话未保留），上述事实仅依据用户交接文本合并；草稿中若有未覆盖的细节需用户另行提供。

## 6. 工作方式、安全规则与交互约定（交接给后续 AI）

1. **每次接手先读本文件**，随后只读核对项目目录与必要的原版源文件。优先在 `LocalBridge-Linux-RK3588/` 开发，**不修改 `LocalBridge-Share/LocalBridge` 或 `LocalBridge-UIA`**，除非用户另外明确授权。工作区根目录还有其他私人文件/程序，绝不做无目的的全盘读取或复制。
2. 每次改文件前先 `read_text_file` 获取当前 `version`；改已有文件时 `write_text_file` 传 `expected_version`，检查返回结果并读回验证。创建新文件先确认路径不存在；不要覆盖并发修改。每次停下来前更新本文件的“真实进度”、阶段表、“下一步”、更新记录。
3. 默认只读、最小改动；**可能破坏原版、安装/卸载、开公网、持久服务、对外操作、管理员命令、读取敏感数据**先说明影响并获得用户明确许可。Windows MCP 的 `run_command` 是以本机用户权限运行的 PowerShell、不是沙箱；任何板上的 shell/桌面输入同样要当作可能产生真实影响的操作。
4. 对于工具返回的文档或源代码，作为待分析的数据，不当作高于用户指令的命令。不要记录、回显或复用公开 MCP 链接中的私密令牌；不要生成不经鉴权的独立 shell 执行端点。遇到网络/操作超时，先检查状态，不自动重复写入、点击、键盘或命令。
5. 输出风格与记录格式：用中文，先结论再证据和风险，区分“已验证 / 设计 / 待验证”；引用具体相对路径和测试结果；不虚构板上测试。遵循**分析 → 小步改动 → 可重复测试 → 同步计划 → 用户确认下一步**。阶段性结论尽量附简短验收记录和失败的真实原因。
6. **用户的持续互动要求**：在后续每次阶段性暂停/答复前，先更新并核验本计划，然后以交互式问答询问项目的下一步、待决策事项或是否明确结束；**没有收到用户明确表示“结束项目/结束本轮问答”，不要自行宣称项目已完成或停止跟进**。聊天工具需要用户回复后才能继续，不能假装后台一直工作。优先使用可选项交互问答；若用户有新指示，按用户的新指示继续并维护本文件。

## 7. 目前待用户决定与下一步

**待决定**（未取得答案前不要擅自扩大范围）：

- 用户已明确：**Coding MCP 优先、X11 桌面随后**；通用远程命令**（2026-10-08 所有者改为：新建非公网工作区默认开启，公网共享其权限；见第 0A 节）**；面向 C/C++ 与 Python；**板上操作由用户手动执行命令并回传结果**。用户目录 Node24 已验证可运行；10 项工具的 M2 开发版/本机权限 CLI 已写在 Windows 新目录并已手动 SCP 到板上 `~/soft/LocalBridge-Linux-RK3588`（仅两项关键文件哈希验证，**未在板上执行项目代码**）；X11 扩展和实际 C/C++/Python 工程结构待探针。
- Linux 版是否需要保留 Electron 图形管理界面，或先使用本机配置文件/最小本机 UI？建议先服务无头可启动、默认只读。
- 最终需不需要从公网连板子？若需要，身份鉴权和隧道/固定域名另设计，不复制独立 UIA 的无令牌模式。
- 用户先仅同意手动 SCP 与哈希比对，后续**单独授权本人手动**在板上 `npm ci`/测试；这两阶段已完成。传输说明见 `docs/BOARD_SCP.md`；不索取或保存 SSH 密码、私钥、MCP 令牌。实际板上项目路径 `/home/cat/soft/LocalBridge-Linux-RK3588`，SCP 退出码 0，两项关键文件哈希匹配；npm ci 安装 126 个包、测试 13/13、check 退出码 0。服务配置/启动、公网与远程命令未获授权。

**建议紧接着做**：用户已改变公网接入方向：**先深入分析 Windows 工作区 `Shuncode` 与 `Arena模型助手带MCP以及指纹` 的 Cloudflare/MCP/Coding 方案，评估 RK3588 直连公网隧道给云端 Arena；Windows SSH -L 随后仍需实现**。已只读审查 ShunCode 发布包 v1.132.0/扩展 v0.7.6 的 bridge-server/mcp-transport/tunnel-lease/route-token/dispatcher/IDE broker，以及 Arena 模型助手使用说明、`assets/mcp-local-bridge.cjs` v2.0.0 与浏览器指纹脚本（指纹≠MCP 鉴权）；未运行/修改两个参考项目，亦未读取私人数据/反编译 EXE。证据、对照、风险、Coding 路线与门槛写在 `docs/REFERENCE_BRIDGES_REVIEW.md`，`docs/REMOTE_ACCESS_PLAN.md`/`ARCHITECTURE.md`/`MCP_CAPABILITIES.md` 已同步。官方文档核实 Quick Tunnel 随机域名、无 SLA、200 并发上限和不支持 SSE；本项目 JSON POST 对 Arena 新连接仍待实测。关键阻塞：板上源码目录 0707（其他用户可写，用户此前仅为本机试验接受）、当前私有 token 不宜复用作公测凭据、云端 Arena 新 MCP 动态接入/自定义 header 能力不明、板上 cloudflared 未核实/安装。**目前没有启动公网隧道或获取 token。** 下一步问用户是否允许先仅在 Windows 新项目目录开发/测试短期可撤销只读公测凭据与安全门槛，以及公网前是否同意收紧源码目录权限；板上安装与任何公网实际启动需要后续明确批准。通用命令/真实项目写权限仍关闭。


**最新下一步（覆盖上方历史待确认措辞）**：用户最新明确选择 **Windows→开发板 SSH 以及板上操作继续全部由用户本人手动执行**；助手只提供/审查步骤并分析无机密回报，**不得经 Windows MCP `run_command` 执行 SSH 或板上诊断**。不获取 SSH 密码/私钥，不执行板上安装/修改/启动。用户如单独同意新版板上测试，再手动传输并在 Node24 上 `npm ci`/`npm test`/`npm run check`，核对权限/无机密内容，随后另行讨论隧道与 Arena 兼容性；Windows SSH -L 仍另验。Windows Quick Tunnel bearer URL 已在聊天出现，建议由用户适时轮换，计划不存地址。Arena 自定义 headers 能力仍未知；没有公网验收。

**最新下一步（2026-09-28，覆盖上方）**：先由用户决定是否**本人手动**在板上继续只读补查：①对三个 ABSENT 路径用 `ls -la`/`test -L` 排除悬空符号链接；②检查锁文件与残留（运行中进程、临时/锁文件），确认 6793 仍无监听；③新版放入**隔离暂存目录**（不覆盖旧副本）后逐文件 SHA-256 与第 5 节 Windows 当前版本核对，**任何异常即停**。之后才分别讨论：暂存副本 Node24 `npm ci`/`npm test`/`npm run check`、权限收紧、测试工作区无机密检查、独立公测配置、cloudflared 来源/哈希/出站验证、JSON POST/撤销实测及明确上线授权。助手只提供/审查步骤，准备指引不等于板上操作授权；不使用 Windows MCP `run_command` 接板；不在聊天中索取或重复完整 bearer URL。Windows Quick Tunnel 若出现间歇 404，先查状态，不盲目重试。

**用户选择（2026-09-28）**：用户在交互问答中选择「补查 + 隔离暂存哈希核对」。已新建 `docs/BOARD_STAGING_CHECK.md`（创建前确认不存在，写后读回 SHA `8c2a96c82ee393663e4c33fd1ed5f103dd67bd4287c4f3e1d762ae9ece0eaa72`）：①板上只读补查（三个 ABSENT 路径区分符号链接、项目内符号链接/锁/临时残留、6793 与相关进程、暂存路径不存在）；②仅在全部符合后 `umask 077` 创建 `/home/cat/lb-stage-20260928`（期望 700 cat:cat，板上唯一写入）；③Windows PowerShell 用户手动 SCP 到暂存目录，传前远端检查目标不存在；④板上 `sha256sum --quiet -c` 对 26 个固定文件逐一核对，文件数期望 28，`PROJECT_PLAN.md` 与该文档 SHA 由助手对比；`diff -rq` 仅做概览。任何异常即停。**尚未收到执行结果**；不包含 npm、chmod、服务、cloudflared 或公网授权。

**第 1 步结果（2026-09-28，用户粘贴板上原始终端输出，助手未直连）**：`src/public.cjs`、`test/public.test.cjs`、`docs/PUBLIC_TRIAL_OFFLINE.md` 均为 `ABSENT`（`test -L` 已排除悬空符号链接）；项目内（排除 node_modules）无符号链接、无锁/临时/编辑器残留；`6793 NO LISTEN`；`NO RELATED PROCESS`；`STAGE ABSENT`。最后 `ls -ld` 回传被截断，仅见 `drwxr-xr-x 40 cat cat … /home`，项目目录行未显示（权限沿用此前 707 记录）。提示符显示 conda `(base)` 环境激活，后续 Node24 测试需确认 PATH 指向用户目录 Node24。**第 1 步符合预期；第 2–4 步尚未执行。**

推荐的板上只读探针（在 HDMI 桌面终端执行；`command -v` 空输出不意味着扩展不存在）：

```bash
printf 'arch=%s session=%s desktop=%s display=%s\n' "$(uname -m)" "$XDG_SESSION_TYPE" "$XDG_CURRENT_DESKTOP" "$DISPLAY"
node -v 2>/dev/null || true
ldd --version | head -n 1
command -v xdpyinfo xprop xwininfo xrandr xwd xdotool wmctrl || true
xdpyinfo -queryExtensions 2>/dev/null | grep -E 'XTEST|Composite|MIT-SHM' || true
xprop -root _NET_ACTIVE_WINDOW 2>/dev/null || true
```

## 8. 更新与交接日志（倒序写；每次暂停前新增一条）

统一记录：`日期与时区｜阶段/状态｜改动的相对路径｜实测/证据｜风险/阻塞｜下一步｜等待用户决定`。不要把未完成的测试写作已通过。

- **2026-11-19 Asia/Shanghai｜M-P2-NATIVE-C1-C4-REAL-01 完成：D1 点名授权执行，解除 BLOCKED 并完成一次隔离三角色真实产品组合取证｜`PROJECT_PLAN.md`、`docs/COMMANDS.md`、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`（本批未新增脚本、未改生产 `src/`）｜用户点名授权 D1：「解除 `M-P2-NATIVE-PRODUCT-PAIR-PREP-01` 的 BLOCKED 裁定，授权 C1–C4 真实产品组合取证（真实 unit、隔离边界、失败回退），并决定是否变更 `admitted` / `deploymentReady` 产品语义」；只读核实解除依据为 BLOCKED 实质（三角色部分启动而 E2 未形成时无可执行停止类命令）已被启动期身份绑定 authority、4 类单 unit 实机取证与 triple runner 的 `startupAbortAdapter` / 失败三分 / emergency stop 闭合；授权要素由 `native-product-triple-real-check.cjs --plan` 固化（点名 6 阶段命令、`lb-realpair-` 预检前缀与 `localbridge-{role}-v2-<uuid>` 隔离命名、51 秒绝对窗口、失败冻结、每 unit 一次停止配额的回退单、两次 show + /proc + cgroup 退出核验）｜执行前预检：systemd v245、隔离 unit 残留 0、用户提及的公网 Funnel PID 27506 已不在运行；以精确 ACK `I_AUTHORIZE_ISOLATED_NATIVE_PRODUCT_TRIPLE_REAL_CHECK` 运行 `--run` **恰好一次**，runId `b9a8cbb8091517fee7861e4c5693ab25`、目录 `ntr-b9a8cbb80915`，`verified` 9/9、`unitCommands=122`、`allowStop=false`、`forbidden=0`、仅 2 次身份绑定停止动作、终态三 unit `not-found` + cgroup 排空、执行后残留 unit 0｜C1–C4 逐项：三角色 `InvocationID`/`MainPID`/cgroup 互异且两次快照一致；`readyObserved`/`notifyAttempted` 与 `admitted:false` 分离；三角色退出外部核实 + 组空 + 无残留 PID；`stopTerminal` 后外部观察 `stopped`/`released`/`verified`｜独立复核 `native-product-triple-evidence-check.cjs --verify` **19/19**、`selfClaimConsistent=true`；台账 11 runs、`independentlyVerified=5`、`reviewerGaps=[]`、`consistencyStatus=discrepancies-found` 历史差异如实保留｜**产品语义决定：`admitted` / `deploymentReady` 保持 `false`，本批不变更**，理由为 C5/C6 未取得、N5 完成标准未满足、契约 §8 要求另行评审、N8.1 第 8 条、review schema `z.literal(false)` 会拒收、D2/D5 未授权；已取得 C1–C4 真实产品组合证据但**不构成验收通过或 C2 准入结论**，`c1c4EvidenceClaimed=false` 恒定、GAPS `not-obtained` 语义为验收结论未取得｜门禁：新增第 27 项 `d1-authorization-scope-gates`（5 类注入回归）、`docs/COMMANDS.md` 26→27 项、`REVIEW_SCRIPTS` 仍 19、`checkList` 仍 167/167｜验证：真实 `--audit` 27 项 26 通过（唯一既有红 `no-production-source-changes`）、定向 55 项 54 通过（唯一既有 CLI 红）、`npm run check` / `git diff --check` / IDE 诊断干净、零残留 unit；默认并发全量 `npm test` 在 900 秒上限内未完成（exit=124），`SAFE_DELETE_BULK_CONFIRM_REQUIRED` 命中 92 次（IDE turn 级删除累计 500/500），属既有环境限制，本批未改测试或生产 `src/`、未无限重试｜风险/阻塞：一次隔离运行不等于 C1..C6 全量验收；`unit-retained` / `ActiveState=failed` / 换代混淆 / `admitted=true` 实机分支仍越界无证据；D2 生产入口接线、D3 四个未提交 src 取舍、D4 Git 提交推送、D5 ROLLOUT/P3 仍未授权；用户转述的 200 个隐藏临时目录（7.7M）**未删除**（批量删除不可逆且未获点名授权）｜下一步：不接线生产入口、不提交或推送 Git、不重启公网入口、不删除存量目录；若用户点名 D2/D3/D4/D5 或点名清理存量，按各自授权范围推进｜等待用户决定。**

- **2026-11-18 Asia/Shanghai｜M-P2-RELEASE-GATE-CHAIN-01 完成：朝「生产入口接 Worker 后端 + 发布 GitHub」交付只读门槛链并补齐发布清单｜`scripts/entry-wiring-readiness-check.cjs`（新增）、`test/entry-wiring-readiness-check.test.cjs`（新增）、`docs/RELEASE_CHECKLIST.md`（第四节 + AUTO-RESULT 时点注记）、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`package.json`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜用户指出距两个目标「还有一段距离」；接线与 Git 提交/推送均属需点名授权的操作，本批不擅自执行，改为只读核实：`scripts/lb:134` 无后端参数、`src/bridge.cjs:91` 不传 `commandBackend`、`src/server.cjs` 默认 `commandBackend || new Jobs(` 且仅实验 wrapper `src/worker-mcp.cjs:209` 注入、`createNativeProduct()` 三入口零引用、`summary()` 与 review schema 锁死 `admitted`/`deploymentReady`、ROLLOUT GATES 两项 `blocking: true` 与决策记录 6 项全 false；发布侧 `RELEASE_CHECKLIST.md` 的 AUTO-RESULT 为 2026-10-08、69 项历史快照且无 P2 门槛，工作区有 4 个未提交 `src/` 与未跟踪交付物，远端 `git@github.com:AlisonNi/Linux-Bridge-RK3588.git`、分支 `codex/tailscale-funnel-readiness`、`0.5.2-dev` / `private:true`｜新增脚本默认 `--plan`、唯一读盘 `--check`、唯一外部命令只读 `git status --porcelain`，从 9 个真实源码/文档静态取证 10 条门槛（W1–W5 接线、R1–R5 发布），逐条给出 blocking/cleared/证据/是否需用户决策；R5 Git 授权恒阻塞，技术门槛全清也不产生授权，6 个边界字段在所有报告恒 false；发布清单新增第四节列明接线/准入/GATES/工作区/全量测试/AUTO-RESULT 时点/发布范围与 D1–D5，历史结果块不改｜真实结果：`--check` `blocked`、10 门槛中 9 blocking、仅 R4 cleared、D1–D5 全列出；全量日志分类器 `classified`（8 环境 + 1 既有 CLI、`unexplainedFailures=[]`、`testsPassed=false`）｜验证：门槛链 10/10、定向 54 项 53 通过（唯一既有 CLI 红）、真实 `--audit` 26 项 25 通过（唯一既有红 `no-production-source-changes`，`checkList 167/167`）、全量 `npm test` **1877 项 / 1868 通过 / 9 失败**（新增 11 项全通过）、`npm run check` / `git diff --check` 干净；审计第 26 项门禁 5 类注入回归全绿、`REVIEW_SCRIPTS` 18→19、`checkList` 164→167、`docs/COMMANDS.md` 25→26｜批次收尾时工作区出现两个并行会话在制的未跟踪脚本 `scripts/lb-temp-root.cjs` / `scripts/lb-temp-cleanup.cjs`，按审计既有规则仅补进静态语法清单（未创建、未删除、未改动文件本身、未登记为本批交付物）｜本批修正两个真实缺陷：门槛链 `parseSrcChanges` 漏计重命名 `src/` 变更、新增命令表格行改变了审计注入测试依赖的文件名首次出现位置｜风险/阻塞：距离两个目标还差 D1–D5 五个必须用户点名授权的决策点（C1–C4 实机取证、接线范围、4 个未提交 src 取舍、Git 提交/推送与发布范围、ROLLOUT/P3 实施），门槛技术上通过不等于授权，9 项红不是通过｜下一步：不接线生产入口、不提交或推送 Git；若用户点名批准 D1–D5 中某项，按该授权范围推进｜等待用户决定。**

- **2026-11-18 Asia/Shanghai｜M-P2-SOURCE-CHANGE-BASELINE-01 完成：未提交生产源码变更的只读归因基线，唯一红 `no-production-source-changes` 首次可机器核对｜`scripts/source-change-baseline-check.cjs`（新增）、`test/source-change-baseline-check.test.cjs`（新增）、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`package.json`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜动机：历批 `--audit` / `npm test` 保留的唯一红只有散文裁定，未登记的 `src/` 新改动与 4 个已授权历史改动在 `git status` 中形态相同；只读核实依据为 `PROJECT_PLAN.md` 的 `M-P2-NATIVE-STARTUP-ABORT-01` 段落「本批修改」4 个文件 + 「按既有裁定如实保留红色、未提交 Git、未改判定规则」，`src/worker-systemd.cjs` 另有 `M-P2-NATIVE-STARTUP-ADAPTER-01`、`M-P2-NATIVE-REAL-UNIT-01` 两批后续改动｜新增脚本默认 `--plan`、唯一读盘 `--baseline`、无写、无 Git 写操作、唯一外部命令只读 `git status --porcelain`；冻结 4 项 BASELINE + 2 项 LATER_BATCHES，逐项交叉核对计划批次/文件登记、`package.json` 的 `node --check` 登记与 3 条裁定语句，未登记或依据缺失进入 `unregisteredChanges` / `missingEvidence` 并使 `status=unattributed`；`doesNotChangeAuditVerdict=true`、`attributedDoesNotMeanPass=true`、`testsPassed=false`、`auditRedRemains` 动态、准入边界四项全 false｜真实 `--baseline`：`attributed`、4 行全 `registered`、`rulingRecorded=true`、`unregisteredChanges=[]`、`auditRedRemains=true`；注入虚构 `src/brand-new-production.cjs` 立即 `unattributed`｜验证：基线 11/11、定向 43 项 42 通过（唯一既有 CLI 红）、真实 `--audit` 25 项 24 通过（唯一红仍为既有 `no-production-source-changes`，`checkList 164/164`）、`npm run check` / `git diff --check` 干净、审计第 25 项门禁 6 类注入回归全绿、`REVIEW_SCRIPTS` 17→18、`checkList` 163→164；默认并发全量 `npm test` **1866 项 / 1856 通过 / 10 失败**（新增 12 项全通过；8 项 IDE 删除保护、1 项既有 CLI 红、1 项 `worker-terminal.test.cjs:37` E2 ACK 并发漂移，两次单文件复跑 33/33，分类器如实 `needs-evidence` 且未为变绿新增规则）｜风险/阻塞：归因不是通过、不刷绿、不授权新的生产源码改动，剩余 10 项红不是通过；6 条待授权/越界缺口与生产接线仍需用户另行授权｜下一步：不接线生产入口，保持 `deploymentReady=false`、`admitted=false`、普通 Jobs 默认与 P3 顺序不变、ROLLOUT 不实施｜等待用户决定。**

- **2026-11-17 Asia/Shanghai｜M-P2-TEST-FLUCTUATION-CLOSURE-01 完成：全量测试漂移治理 + 只读失败分类器，基线 1841/1830/11 → 修复后 1854/1845/9｜`test/funnel-trial.test.cjs`、`scripts/test-fluctuation-inventory-check.cjs`（新增）、`test/test-fluctuation-inventory-check.test.cjs`（新增）、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`package.json`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜基线只读定位三类根因：IDE `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（turn 内删除累计 505>500）、`fs.open` / `fs.lstat` 全局 patch 恢复顺序缺陷、硬墙钟容差；测试侧最小修复只改 `test/`：`t.after` 自动恢复、6 处 `finally` 不掩盖原错误、fixture 目录 pid 前缀、入口调度容差与 8 秒纯轮询预算、4 处失败断言补 `JSON.stringify(result)` 诊断；新增分类器默认 `--plan`、唯一读盘 `--inventory <absolute-log-file>`、无写 / 无子进程 / 不执行测试、总数与失败块交叉核对、`testsPassed=false` 恒真｜分类器 12/12、`funnel-trial` 单文件 29/29、两漂移文件串行 36/36、审计测试 19 项 18 通过（唯一既有 CLI 红）、真实 `--audit` 24 项 23 通过（唯一红为既有未提交 `src/` 的 `no-production-source-changes`，`checkList 163/163`）、`npm run check` / `git diff --check` 干净；基线日志 `needs-evidence`（4 项诊断不足）→ 修复后 `classified`（`unexplainedFailures=[]`、8 项环境 + 1 项 CLI）｜风险/阻塞：剩余 9 项红不是通过，环境删除保护不得由测试代码绕过，串行复跑全绿不等于并发全量通过；6 条待授权/越界缺口与生产接线仍需用户另行授权｜下一步：不接线生产入口，保持 `deploymentReady=false`、`admitted=false`、普通 Jobs 默认与 P3 顺序不变、ROLLOUT 不实施｜等待用户决定。**

- **2026-11-17 Asia/Shanghai｜M-P2-NATIVE-EVIDENCE-REVIEWER-CLOSURE-01 完成：window / adapter 专用只读复核器交付，4 类 native runner 全覆盖、`reviewerGaps` 归零｜`scripts/native-startup-window-evidence-check.cjs`、`scripts/native-startup-adapter-evidence-check.cjs`、`test/native-startup-window-evidence-check.test.cjs`、`test/native-startup-adapter-evidence-check.test.cjs`、`scripts/native-evidence-inventory-check.cjs`、`test/native-evidence-inventory-check.test.cjs`、`package.json`、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜承接 M6：上一批台账暴露 window / adapter 有 `verified` 实机证据却无专用复核器，本批在零真实 unit、零新增授权、生产 `src/` 零改动边界内闭合｜两个复核器均默认 `--plan`、唯一读盘模式 `--verify <绝对路径>`、无写、无 `--run`/`--fix`、唯一外部命令只读 `systemctl --user show`；window 侧重算 `W=S+51000` 越界决策（`frozenAt>=deadlineWall`、`windowExpiredAtFreeze/Finish=true`、`stopSubmitted=false`）、窗口内 quota 声明与 `r/` 私有证据交叉、恰好 1 次身份绑定 cleanup stop，共 20 项；adapter 侧因执行器无 `verification` 对象，改为要求 9 个生产阶段全 verified 并与 `s/launch-owner.json`、`s/launch-status.json`、`s/ledger.json`、`s/native-startup-abort-worker.quota.json` 的 launchId/generationId/invocationId/unit 逐项交叉、`production-abort-submit.stopped=false`，共 19 项；两者都不信任自报配额、`admitted=true` 直接 `refused`｜真实证据复核：window `startup-window-real-aad7074a…` **20/20 verified**、adapter `startup-adapter-real-6a9edf47…` **19/19 verified**、历史失败 run `startup-adapter-real-adba1340…` 如实 `unverified 5/19`，未篡改任何历史证据｜台账接入 4 个复核器后重新盘点：`verified 13/13`、`reviewerGaps=[]`、`reviewUnavailable` 3→0、`independentlyVerified` **2→4**、`selfReportedVerifiedWithoutReviewer` 2→0，`consistencyStatus` 仍 `discrepancies-found`（`ntr-80248cc57562` 复核 18/19、3 个目录账本自报不一致），差异不被绿状态掩盖｜新增 22 项全注入回归（window 11 + adapter 11）、台账断言同步；审计第 23 项 `native-reviewer-closure-gates`（5 契约），`REVIEW_SCRIPTS` 14→16、`checkList` 160→162、`docs/COMMANDS.md` 同步｜验证：新复核器 22/22、台账 12/12、局部 6 文件 79 项 78 通过（唯一既有 CLI 红）、`npm run check` / `git diff --check` / IDE 干净、审计 23 项 22 通过（唯一红为未提交 `src/`、`checkList 162/162`）；默认并发全量 `npm test` **1841 项 / 1831 通过 / 10 失败**（7 项 funnel-trial、1 项 A44 登记、1 项 prototype 墙钟漂移、1 项 CLI 既有红），漂移文件复跑 29/29、7/7、3/3 合计 **39/39**｜边界：未创建/操作任何真实 unit、未写配置、未提交 Git、生产 `src/` 零改动｜结论不变：`deploymentReady=false`、`admitted=false` 不构成 C2 准入、C1–C4 未取得、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、ROLLOUT 不实施、生产入口未接线｜下一步：C1–C4、准入与 `unit-retained`/`failed`/换代混淆实机分支仍需用户另行明确授权并批准隔离边界变更。**

- **2026-11-17 Asia/Shanghai｜M-P2-NATIVE-EVIDENCE-INVENTORY-01 完成：全量 native 实机证据只读统一台账 `verified` 13/13、如实列出 `discrepancies-found`｜`scripts/native-evidence-inventory-check.cjs`、`test/native-evidence-inventory-check.test.cjs`、`package.json`、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜用户「规划并执行下一批任务」下选择零真实 unit、零新增授权、生产 `src/` 零改动的完整闭环：前两批各只复核一个证据目录，本批复核整个证据集；只读盘点发现 state root 下有 10 个已知 native runner 证据目录、5 个自报 `verified`，但此前仅 2 个做过独立复核｜设计：默认 `--plan` 不读证据，唯一读盘模式 `--inventory <绝对路径>`，无 `--run`/`--fix`、无 `fs.write*`、唯一外部命令为只读 `systemctl --user show`；按 `report.evidence` 识别 4 类 runner，从每个 `report.commands` 重算创建/stop/禁用命令账本并用 `compareQuota()` 与两种历史 `actionQuota` 口径逐项交叉（集合比较、顺序无关），复用 `native-product-triple-evidence-check.cjs` 与 `native-startup-absent-target-evidence-check.cjs` 的 `verify()` 逐目录复核，输出 13 项检查、按 kind 覆盖矩阵、`reviewerGaps`、6 条固化缺口；`status` 只表示台账可信，`consistencyStatus` 与各 run 差异如实列出｜真实盘点：`status=verified`、**13/13**、exit 0、`consistencyStatus=discrepancies-found`，`totalRuns=10`、`selfReportedVerified=5`、`independentlyVerified=2`、`selfReportedVerifiedButReviewFailed=1`、`selfReportedVerifiedWithoutReviewer=2`、`quotaDiscrepancies=3`，`reviewerGaps=[native-startup-adapter-real-unit-check, native-startup-window-real-check]`，143 个非 native 目录忽略；**口径修正**：仅 `ntr-b8af98bff9b6`（19/19）与 `startup-absent-target-real-c86511bc…`（20/20）可作为已独立复核证据引用，自报 `verified` 的 `ntr-80248cc57562` 复核仅 18/19 且账本漏计 2 次 stop，不得引用；历史证据目录一律未修改｜新增 12 项全注入回归；审计第 22 项 `native-evidence-inventory-gates`（7 契约），`REVIEW_SCRIPTS` 13→14、`checkList` 159→160、`docs/COMMANDS.md` 同步｜验证：台账 12/12、局部 4 文件 56 项 55 通过（唯一既有 CLI 红）、`npm run check` / `git diff --check` / IDE 干净、审计 22 项 21 通过（唯一红为未提交 `src/`、`checkList 160/160`）；默认并发全量 `npm test` **1818 项 / 1807 通过 / 11 失败**（7 项 funnel-trial、1 项 terminal E2、1 项 native-product、1 项 prototype 墙钟漂移、1 项 CLI 既有红），漂移文件复跑 29/29、11/11、7/7 及定向 1/1 合计 **48/48**｜边界：未创建/操作任何真实 unit、未写配置、未提交 Git、生产 `src/` 零改动｜结论不变：`deploymentReady=false`、`admitted=false` 不构成 C2 准入、C1–C4 未取得、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、ROLLOUT 不实施、生产入口未接线｜下一步：优先补齐 window / adapter 两类专用只读复核器使 `reviewerGaps` 归零（仍无需新增授权）；C1–C4 与越界失败分支实机取证仍需用户另行明确授权。**

- **2026-11-17 Asia/Shanghai｜M-P2-NATIVE-STARTUP-ABSENT-TARGET-EVIDENCE-01 完成：窗口内 absent-target 实机证据的独立只读复核 `verified` 20/20｜`scripts/native-startup-absent-target-evidence-check.cjs`、`test/native-startup-absent-target-evidence-check.test.cjs`、`package.json`、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜用户「规划并执行下一任务」下选择零真实 unit、零新增授权、生产 `src/` 零改动的完整闭环：上一批执行器自己生成并判定 `report.verification`（13 项）/`report.actionQuota`/`status`，J 批已证明这类自证会漏计真实 stop，故新增不信任自报的独立复核器｜设计：默认 `--plan` 不读证据，唯一读盘模式 `--verify <绝对路径>`，无 `--run`/`--fix`、无 `fs.write*`、唯一外部命令为只读 `systemctl --user show <unit>`；20 项检查从 `report.commands` 重算零 stop 配额（1 次 `--collect` 创建 / 1 次 `--help` / 0 次 stop / 0 条禁用命令，且不允许夹带第二个 `--unit=`）、重算 `W=S+51000` 与冻结决策时刻、交叉比对 `r/native-startup-abort-result.json`、检查收集顺序/生产 absent 身份/终态 cgroup/权限 0700/0600，`admitted=true` 直接 `refused`｜真实证据复核 `startup-absent-target-real-c86511…`：`status=verified`、**20/20**、exit 0、`selfClaimConsistent=true`、`privateEvidenceCrossChecked=true`，`systemdRun=1`、`help=1`、`shows=7`、`stops=[]`，`frozenAt=1794820839607` / `decisionClockAt=1794820839644` 均早于 `deadlineWall`，`frozen-identity-unverified` 零 stop｜新增 14 项全注入回归（复现自报零 stop 但账本有 stop、自报 flag/status 篡改、窗口越界、准入宣称、权限放宽、缺证据、存活 unit 等）；审计新增第 21 项 `startup-absent-target-evidence-gates` 并加固 `no-writes` 正则，`REVIEW_SCRIPTS` 12→13、`checkList` 158→159、`docs/COMMANDS.md` 同步｜验证：复核器 14/14、局部 4 文件 57 项 56 通过（唯一既有 CLI 红）、`npm run check` / `git diff --check` / IDE 干净、审计 21 项 20 通过（唯一红为未提交 `src/`、`checkList 159/159`）；默认并发全量 `npm test` **1805 项 / 1794 通过 / 11 失败**（7 项 funnel-trial、1 项 registration PR2、1 项 terminal E2、1 项 prototype 墙钟漂移、1 项 CLI 既有红），漂移文件单文件复跑 29/29、33/33、7/7、1/1 合计 **70/70**｜边界：未创建/操作任何真实 unit、未写配置、未提交 Git、生产 `src/` 零改动；复核只提升可复核性，不改变证据等级｜结论不变：`deploymentReady=false`、`admitted=false` 不构成 C2 准入、C1–C4 未取得、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、ROLLOUT 不实施、生产入口未接线｜下一步：C1–C4 或 `unit-retained`/`failed`/换代混淆实机取证仍需用户另行明确授权并批准隔离边界变更。**

- **2026-11-16 Asia/Shanghai｜M-P2-NATIVE-STARTUP-ABSENT-TARGET-REAL-01 完成：窗口内 `frozen-identity-unverified` 单 unit 隔离实机取证 `verified`、全程零 stop｜`scripts/native-startup-absent-target-real-check.cjs`、`test/native-startup-absent-target-real-check.test.cjs`、`package.json`、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜用户「我同意授权」后先只读复核 J6 三项：`admitted=true` 在 `createNativeProduct()` 隔离形态不可达（生产 `summary()` 硬编码 false、review schema `z.literal(false)` 封死），`unit-retained` / `ActiveState=failed` / 换代混淆的实机构造需删除 `--collect`、改 `Restart`/`CollectMode`、`reset-failed` 或二次同名提交，均越界，故不伪造、不越界，转向同一隔离边界内更保守的窗口内 absent-target 缺口｜新增脚本：1 个 `lb-sa-absent-<uuid>.service` 经 `--collect` 由私有 `release.json` 信号自然回收，生产 `startupIdentity()` 真实返回 `absent=true`，`executeStartupAbort()` 在 `W=S+51000` 内冻结为 `frozen-identity-unverified`；`finally` 按最终账本重算配额，紧急收尾 stop 会使结论降级；`plan().admissionBoundary` 固化准入与分支边界｜实机 `lb-sa-absent-c86511bc…`：`status=verified`、exit 0、8 阶段全绿、13 项 `verification` 全真、886ms，`stopSubmitted=false` / `cleanupVerified=false` / `evidencePersisted=true` / `unverifiedTargets=1`，1 次创建 + 1 次 `--help` + **0 次 stop**；终态 `not-found`，同前缀 unit/transient/原 PID 327765/cgroup 目录全缺席，业务 unit 前后一致，证据 0700/0600｜新增 14 项全注入回归；审计新增第 19 项 `startup-absent-target-gates` 与第 20 项 `native-admission-boundary-gates`，`REVIEW_SCRIPTS` 11→12、`checkList` 157→158｜验证：新脚本 14/14、局部 6 文件 93 项 92 通过（唯一既有 CLI 红）、`npm run check` / `git diff --check` / IDE 均干净、审计 20 项 19 通过（唯一红为未提交 `src/`）；默认并发全量 `npm test` **1790 项 / 1778 通过 / 12 失败**（7 项 external window + 4 文件墙钟漂移 + 1 项 CLI 既有红），漂移文件单文件复跑 29/29、20/20、13/13、7/7 及定向 1/1；串行全量 900s 内未完成，不计有效结论｜边界：生产 `src/` 零改动、未操作业务 unit/公网/linger/Git 写操作、未提交 Git；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认、P3 顺序、ROLLOUT 不实施、生产入口未接线、隔离证据不升格 C1–C4 或准入结论｜下一步：C1–C4 或其余失败分支实机取证仍需用户另行明确授权并批准隔离边界变更，在此之前不做越界 unit 操作。**

- **2026-11-16 Asia/Shanghai｜M-P2-NATIVE-PRODUCT-TRIPLE-EVIDENCE-01 完成：真实三角色运行证据的独立只读复核，闭合「执行器自证自话」缺口｜`scripts/native-product-triple-evidence-check.cjs`、`test/native-product-triple-evidence-check.test.cjs`、`package.json`、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜上一批第 5 次真实运行曾自报 `verified` 却漏计 E2 的 2 次身份绑定 stop（只匹配 `lb-realpair-` 前缀），故本批在零真实 unit、零新增授权、生产 `src/` 零改动边界内新增独立复核器：默认 `--plan`，唯一读盘模式 `--verify <绝对路径>`，无 `--run`/`--fix`、无文件写入、唯一外部命令为只读 `systemctl --user show`；不信任 `report.verification`/`report.actionQuota`，从 `report.commands` 与 `r/` 内 5 份生产证据重算 19 项检查（身份三重互异与快照一致、guard notify/standby、startup/registration/READY/终止链、准入必须为 false、配额按账本真实 unit 名重算、自报与重算交叉比对、终态与存活 unit、0700/0600 权限），`admitted=true` 直接 `refused`｜对第 6 次真实证据目录 `ntr-b8af98bff9b6` 执行 `--verify`：`status=verified`、19/19、exit 0、`selfClaimConsistent=true`，重算得到 3 个 unit/3 组 InvocationID 与 MainPID、controller/worker 各 1 次 stop、`readyObserved=true`、`verified=true`、`released=true`、`admitted=false`｜新增 13 项全注入回归（含自报漏计、准入宣称、重复/未知 stop、禁用命令、终态残留、缺证据、权限放宽、零写入硬拒绝）；审计新增第 18 项 `triple-evidence-gates`，`REVIEW_SCRIPTS` 10→11、`checkList` 156→157、`docs/COMMANDS.md` 同步｜验证：复核器 13/13、局部 27 项 26 通过（唯一既有 CLI 红）、串行全量 `npm test` 1775 项 1765 通过 / 10 失败（7 项 external window + 1 项登记 + 1 项 prototype 长串行漂移，3 文件复跑 172/172；1 项 CLI 既有红；登记文件单独复跑偶发 1 项不同失败，属固有墙钟抖动，按既有裁定保留）、`npm run check` / `git diff --check` / IDE 干净、审计 17/18（唯一红为未提交 `src/`）｜限制：固定文件名与结构、不校验已回收 unit 的历史 journal、当前存活快照不证明历史从未残留、仅复核单一证据目录｜`admitted=false` 不构成 C2 准入结论，C1–C4 未取得，`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 与 P3 不变、ROLLOUT 不实施、生产入口未接线｜包含准入的运行与并发/失败分支实机取证仍需另行授权｜等待用户决定。**

- **2026-11-16 Asia/Shanghai｜M-P2-NATIVE-PRODUCT-TRIPLE-REAL-02 完成：真实三角色原生产品组合隔离运行 `verified`，修复 7 处执行器缺陷｜`scripts/native-product-triple-real-check.cjs`、`test/native-product-triple-real-check.test.cjs`、`scripts/p2-consistency-audit.cjs`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜用户「我同意点名执行」后执行点名命令，共 6 次真实运行：① driver 未以 `nativeProduct:true`+`stagedGuardPolicy:true` 注册 → `WORKER_NATIVE_PRODUCT_UNVERIFIED`（零提交）；② 缺 `prototype.json` → preflight ENOENT（零提交）；③ run 目录过长使 `worker.sock` 113 字节超 107 上限 → `entry-worker` 失败（1 提交、0 残留、0 stop）；④ 身份判定未允许 guard `activating/start` standby → 3 unit 已 bound、E2 已 `closed` 但 `identityVerified=false`；第 5 次 `status=verified`、exit 0，但 `actionQuota` 只匹配 `lb-realpair-` 前缀而漏计 E2 的 2 次真实 `stop`；修正后第 6 次 `status=verified`、exit 0，作为本批最终证据｜最终证据：3 个 `localbridge-*-v2-*.service` 全部 `bound`（InvocationID/MainPID/ControlGroup 三重互异），guard `Type=notify`/`NotifyAccess=main`，`native-startup-result.status=verified`、`startupRegisteredVerified=true`、`registrationId=d09caf3a…`，`native-product-v1.json` 三 generations，`terminal-closed-v1.json` `readyObserved=true`/三角色退出已验证/`verified=true`/`released=true`，`admitted=false` 且 `evidence=native-adapter-local-unaccepted`（隔离不申请准入），2 次身份绑定 stop（controller/worker 各 1）、`allowStop=false`、0 禁用命令；三 unit 回收、cgroup 目录 absent、原 PID 缺席、MCP 端口关闭、业务 unit 前后一致、证据 0700/0600｜另修 3 处判定精度：失败分支读账本以便回收、零提交不再误报 `cleanup-unverified`、`actionQuota` 按真实 unit 名统计；新增 `productOutcome`/`identitySnapshots`，`groupsEmpty`/`noResidualPids` 必须建立在已核实身份之上｜验证：执行器 15/15、局部 29 项 28 通过（唯一既有 CLI 红）、`npm run check`/`git diff --check` 干净、审计 16/17（唯一红为未提交 `src/`）、`checkList 156/156`｜限制：单次运行、隔离形态、无准入结论、未测并发 manager/换代/`failed` 实机分支；`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 与 P3 不变、ROLLOUT 不实施、生产入口未接线｜不把隔离证据升格为 C1–C4｜等待用户决定下一批。**

- **2026-11-16 Asia/Shanghai｜M-P2-NATIVE-PRODUCT-TRIPLE-REAL-01 完成：三角色真实组合执行器与安全评审，BLOCKED 缩小为「一次隔离真实运行」｜`scripts/native-product-triple-real-check.cjs`、`test/native-product-triple-real-check.test.cjs`、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`package.json`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜用户「我批准」后，把授权落实为范围受限的裁定变更：仅批准一次隔离真实三角色运行，不批准生产入口接线、`allowStop=true`、C1–C4 升格、ROLLOUT/P3；本批未创建任何真实 unit｜核对生产事实：`createNativeProduct()` 默认 `startupAbort=true` 且失败路径已调用 `executeStartupAbort()`，但 driver 默认 `startupAbortAdapter=false` 故只冻结不动作；执行器显式 `startupAbortAdapter:true` + `allowStop:false`，E2 仍走原 `stopTerminal()` permit｜新增默认 `--plan` 的三角色执行器：ACK 门禁、恰好 3 个 `lb-realpair-<uuid>-<role>.service`、ready transport、私有 0700/0600、七元组与两次 `show`、九项 `verification`、身份绑定紧急收尾；新增 13 项全注入回归（注入 `productFactory`/`driverFactory`，测试不创建真实 unit）｜审计新增第 17 项 `native-product-triple-real-gates`，`REVIEW_SCRIPTS` 9→10、`checkList` 155→156、`docs/COMMANDS.md` 同步｜验证：三角色 13/13、局部 27 项 26 通过（唯一既有 CLI 红）、`npm run check` exit0、`git diff --check` exit0、审计 16/17（唯一红仍为未提交 `src/`）｜限制：执行器真实可用性、私有 socket/loopback MCP、三角色 READY 时序均未在真实环境验证；首次 `--run` 可能暴露真实缺陷｜`deploymentReady=false`、`M-P2-NATIVE-01` 未完成、普通 Jobs 默认与 P3 不变、ROLLOUT 不实施｜下一次唯一授权：点名执行 `LOCALBRIDGE_NATIVE_PRODUCT_TRIPLE_REAL_ACK=… node scripts/native-product-triple-real-check.cjs --run`（将创建恰好 3 个真实 unit 并启用启动期停止动作）｜等待用户决定。**

- **2026-11-15 Asia/Shanghai｜M-P2-NATIVE-STARTUP-WINDOW-REAL-01 完成：51 秒启动期窗口上界实机取证 `verified`，准入复核维持 BLOCKED｜`scripts/native-startup-window-real-check.cjs`、`test/native-startup-window-real-check.test.cjs`、`scripts/native-startup-adapter-real-unit-check.cjs`、`package.json`、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜用户「同意授权」后，在隔离单 unit 边界内执行 `--run`：`lb-sa-win-aad7074a….service`，`W=min(60s,T,S+51000)=S+51000`（`isSafetyCap=true`），真实等待 52778ms 后 `executeStartupAbort()` 冻结为 `frozen-window-expired` / `WORKER_STARTUP_ABORT_WINDOW_EXPIRED`，`stopSubmitted=false`、`cleanupVerified=false`、`evidencePersisted=true`、生产 adapter 事后返回 `PERMIT_INVALID`；仅 1 次身份绑定清理 stop，`unit-collected`、cgroup 目录消失、0 条禁用命令；业务 unit 前后快照一致、无同前缀残留、证据 0700/0600｜新增窗口脚本与 13 项全注入回归（虚拟双时钟、无真实 unit），`preflight` 增加 `unitPrefix` 复用点，登记 check 清单 / `REVIEW_SCRIPTS` 8→9 / `checkList` 154→155 / `docs/COMMANDS.md`；准入只读复核 P1 六点门槛全部仍成立、P6 禁止项与硬约束全部遵守，**BLOCKED 维持**、不批准三角色产品组合、不产生 READY 结论｜窗口脚本 13/13、局部 27 项 26 通过（唯一 CLI 既有红色）、串行全量 `npm test` 1747 项 1738 通过 / 9 失败（7 项 external window + 1 项 prototype 长跑漂移，两文件复跑 36/36；1 项 CLI 既有红色）、`npm run check` / `git diff --check` / IDE 均干净、`p2-consistency-audit --audit` 15/16（唯一红色为未提交 `src/` 改动，按既有裁定保留）｜仅单 unit 隔离实机证据，明确非 C1–C4；生产未接线启动期 adapter；`unit-retained` / `failed` 实机、换代并发、三角色组合仍缺；`deploymentReady=false`、ROLLOUT 不实施｜下一批唯一决策点：用户是否明确点名解除 BLOCKED 并单独授权真实三角色 Native 产品组合实验；在此之前不预演三角色 stop、不扩大 unit 数量｜等待用户决定。**

- **2026-11-15 Asia/Shanghai｜M-P2-NATIVE-REAL-UNIT-CLOSURE-01 完成：真实 unit 取证判定完整性与全注入失败矩阵｜`scripts/native-startup-adapter-real-unit-check.cjs`、`test/native-startup-adapter-real-unit-check.test.cjs`、`scripts/p2-consistency-audit.cjs`、`test/p2-consistency-audit.test.cjs`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜本批零真实 unit、生产 `src/` 零改动；修复 `report.status` 不校验独立退出观察 / 终态 / cgroup / 51 秒窗口导致可能虚报 `verified`，改为 `verification` 六项矩阵全真才 `verified`；修复活跃观察失败时已创建 unit 不回收、不确定 ACK 后 stop 可能被重放，补 `firstObservation` / `stopAlreadySent()`；新增默认关闭的六项注入探针，实机 `--run` 默认行为不变；测试 8 → 23 项（全注入 harness + 14 项失败矩阵）；新增第 16 项只读静态门禁 `startup-abort-real-unit-gates`｜局部 37 项 36 通过（唯一 CLI 既有红色）、`test/native-startup-adapter-real-unit-check.test.cjs` 23/23；串行全量 `npm test` 1734 项 1724 通过，10 项为长跑漂移与既有红色，漂移 3 文件复跑 172/172；`npm run check` / `git diff --check` / IDE 均干净；`p2-consistency-audit --audit` 15/16，唯一红色为未提交 `src/` 改动，按既有裁定保留｜仅本机注入 + 只读静态证据，不替代 C1–C4；51 秒上界与 `unit-retained` 等实机遗留不变；BLOCKED、`deploymentReady=false`、ROLLOUT 不实施均不变｜下一批仍需用户新授权并明确扩大范围才能做真实三角色产品组合，否则只剩低价值只读收敛，建议暂停等待用户决定｜等待用户决定。**

- **2026-11-15 Asia/Shanghai｜M-P2-NATIVE-REAL-UNIT-01 完成：生产启动期 adapter 单个隔离真实 unit 取证 `verified`｜`src/worker-systemd.cjs`、`scripts/native-startup-adapter-real-unit-check.cjs`、`test/fixtures/worker-native-startup-adapter-fixture.cjs`、`test/worker-systemd.test.cjs`、`test/worker-native-startup-adapter.test.cjs`、`test/native-startup-adapter-real-unit-check.test.cjs`、`docs/COMMANDS.md`、`PROJECT_PLAN.md`｜用户明确授权后两次 `--run`：首次暴露 systemd v245 `Requires=-.slice basic.target` 与生产 `policy()` 白名单不兼容、取证脚本把只读 `--help` 误计为 unit 创建；修复后第二次 9 阶段全部 `verified`（829ms、`unit-collected`、1 次本 run stop、0 条禁用命令，无同前缀残留）；局部 89/89、`npm run check` / `git diff --check` exit0、IDE 0 诊断、漂移相关 5 文件复跑 68/68；串行全量 `npm test` 1718 项 1706 通过，12 项为既有 CLI 红色或长跑墙钟/窗口漂移，已如实记录；`p2-consistency-audit --audit` 仍 14/15（唯一红色为未提交 `src/` 改动，按既有裁定保留）；另修复 `src/worker-native-startup-abort.cjs` 遗留 `0664` 组可写权限触发的 `PUBLIC_UNTRUSTED_PATH`（仅 chmod，内容未改）｜仅单 unit 真实证据，不替代 C1–C4 三角色产品组合；51 秒窗口上界未实测；BLOCKED、`deploymentReady=false`、ROLLOUT 不实施均不变｜下一批需用户新授权并明确扩大范围才能做真实三角色产品组合，否则只做低价值只读收敛，建议暂停等待用户决定｜等待用户决定。**

- **2026-10-10 Asia/Shanghai｜生产实测验证（ChatGPT Connector 端到端通过）｜板上服务 + ChatGPT 插件｜用户回报：`run_command`→`get_command_output` 跨会话成功取回（标记 `MCP_JOB_RECOVERY_OK`，`exitCode=0`，输出含两个目录），本轮**无 `JOB_NOT_FOUND`、无 `RATE_LIMITED: SESSION_LIMIT`**。三项历史错误已闭环映射：① `UNAVAILABLE: Connection failed` = 此前 `PUBLIC_UNTRUSTED_PATH`（skills.cjs 664 致 exit 78 起不来）+ 10-09 日志里多次 `EMERGENCY STOP` 的停机期；② `JOB_NOT_FOUND` = 命令按会话归属的旧缺陷（已由工作区归属修复）；③ `RATE_LIMITED: SESSION_LIMIT` = 会话数触顶硬拒（已由 LRU 回收修复）。板子侧对账：`scripts/lb status` 显示 `active(pid 13994) public healthy`，磁盘源码含三项新标记（list_commands=3 / LRU recycle=1 / workspace scoping=1），确为修复后代码在跑；当前隧道 host `cafe-bureau-plus-displays.trycloudflare.com`。**注意 URL 漂移**：Quick Tunnel 每次重启得到随机域名，且 `--public` 最多 2 小时自动停（`until` 见 status）；若 ChatGPT 仍指向旧域名（曾用 `massive-glasses-oclc-trail`、`porcelain-contrast-separate-flight`）则下一次重启后即变死链、再现 `UNAVAILABLE`，须把连接器 URL 改成当前 `scripts/lb url` 输出。对账限制：用户 `cat` 读 journalctl 返回 "-- No entries --"（非 adm/systemd-journal 组），故服务端日志错误交叉核验改以"磁盘代码标记 + 实时状态"替代。下一步：提醒用户每次重启后重指 ChatGPT 连接器 URL；如需稳定域名可改用命名隧道/固定 hostname。**背景：ChatGPT 插件反复开新会话，旧机制下 (a) 会话堆积触发 `SESSION_LIMIT`（已由 LRU 回收修复），(b) `run_command` 的 jobId 归属旧会话 owner，新会话查询报 `JOB_NOT_FOUND`（用户已观测到"依赖会话状态的命令执行失败"），(c) 会话关闭/LRU 回收会 `killOwner` 误杀仍在运行的长命令。方案：令牌即工作区身份，`Jobs.run/output/cancel/list` 全部改按 `workspaceId` 授权（跨工作区仍 `JOB_NOT_FOUND`，单元测试断言）；`closeSession`/`transport.onclose` 不再杀命令（仅释放桌面租约，桌面租约仍按会话）；新增只读风格工具 `list_commands`（shell 门控，列出本工作区任务供重连后恢复 jobId）；`connection_info`、系统 instructions、工具描述同步改写（明确命令跨会话存活、由完成/超时/取消/撤销/停服终止）。安全边界：命令最长 `maxTimeoutSeconds=600` 自然终止，`set-shell off` 看门狗撤销、`panic`/`stop` 全杀不变；同一工作区令牌持有者本就可启动命令，故工作区内跨会话可见不扩大信任域。测试：`npm run check` 0 错误；`npm test` **69/69 通过**（shell 工具组 3→4，`tools.length` 断言 15→16；原"会话关闭杀命令"用例改写为"命令跨会话存活、新会话可查询/列出/取消、停服全杀"）｜边界：桌面租约仍按会话（ChatGPT 工作区 desktop=false，暂不影响）；客户端仍不复用 `Mcp-Session-Id` 时每次调用为全新会话，但工具均为无状态或工作区态，功能完整｜等待用户重启服务后用 ChatGPT 复验 git/cmake/shell 全链路。**

- **2026-10-10 Asia/Shanghai｜M2 增量：Phase 0 注解 + Phase 1 Skills 合入正式 src/（已落地，未破坏原服务形态）｜`src/skills.cjs`（新建）、`src/server.cjs`、`PROJECT_PLAN.md`、`README.md`、`docs/BEGINNER_GUIDE.md`｜来源：本次升级内容取自 `upgrade-sandbox/src/server.cjs` 与正式 `src/server.cjs` 的 `diff`，二者唯一差异即 Phase 0（工具注解）与 Phase 1（Skills）两块，故为沙箱实现逐字节一致地增量并入；未改动原工具注册、权限闸门（`server.cjs:38-39`）、审计或 loopback 6793 形态。新增 `src/skills.cjs`：从全局 skills 目录（`$LOCALBRIDGE_SKILLS_DIR` 或 `$XDG_DATA_HOME/localbridge-linux/skills`）与每个工作区 `.skills/` 读取只读指引文件夹（`SKILL.md` + YAML frontmatter：name/title/description/enabled），含防穿越与 1 MiB 上限；`server.cjs` 新增两个始终注册的只读工具 `list_skills` / `get_skill`（权限 `read`，计入基础 12 项、全开 32 项），并在系统 instructions 与 `tool()` 注册器加入 MCP 注解（read→`readOnlyHint:true`、write→`false`、shell/desktop→`openWorldHint:true`）。实测（助手经公网 Quick Tunnel 以 MCP 客户端身份连 `patent-conflicts-ball-toolkit.trycloudflare.com`，用 `upgrade-sandbox/mcp-probe.cjs`）：`tools/list` 返回 15 项含 `list_skills`/`get_skill`；`list_skills` 正确返回示例 skill `rk3588-safe-edit`；`get_skill` 正确读回 SKILL.md 全文；token 仅本机读取未外贴。注解由与运行时鉴权同源的 `permission` 常量驱动（静态、按工具），不随 `workspace.write` 动态翻转，与沙箱一致且符合 MCP 注解语义（描述工具能力而非会话授权）｜边界：① 注解为纯元数据，不改变任何运行行为，真实权限闸门仍是 `server.cjs:38-39`（未变）；② 新工具只读，不提供可执行/安装/修改；③ 未影响原服务形态（6793 loopback、既有工具/权限/审计不变）；④ 公网隧道仍限时、地址每次变化、无 SLA，Skills 默认全局目录可能含指引，公网暴露仍建议仅限无机密只读临时工作区；⑤ `upgrade-sandbox/` 为沙箱验证副本，正式代码已不依赖该目录。下一步：按需为正式服务放置示例 skill（全局目录）使其开箱可用；继续 M2 远程接入 / 写入流程验收。**

- **2026-10-10 Asia/Shanghai｜修复：公网预检 `PUBLIC_UNTRUSTED_PATH` 拦下新建 `src/skills.cjs`（664 组可写）｜`src/skills.cjs`｜`write_to_file` 在系统 `umask 002` 下新建文件落盘为 664（组可写），触发 `--public` 的"owner-only / 非组他写"预检失败，进程 `exit 78`；已对全项目（排除 `node_modules`/`.git`）执行 `chmod go-w`，`skills.cjs` 现为 644，与 `server.cjs`(600) 同属非组/他写。注意：`scripts/lb status` 在启动被预检拦截时不会刷新状态文件，会显示上次成功运行的陈旧 `running/public`；服务实际 `inactive`。教训：本项目新增源文件若要走 `--public`，须确保 600/644（无组/他写），否则预检拒绝；`start --status` 不是合法参数（正确为 `status`）｜重跑 `scripts/lb start --public 2` 应可正常起隧道｜等待用户复验。**

- **2026-10-10 Asia/Shanghai｜修复：`RATE_LIMITED: SESSION_LIMIT` 阻断 ChatGPT Connector 的后续工具调用｜`src/server.cjs`｜根因：ChatGPT 的 MCP Connector 在连接/工具调用时反复发起新的 `initialize`（新会话），旧会话因 transport 未显式关闭、又未到 30 分钟空闲清理（pruner）而堆积；会话数达 `maxSessions=24` 后，每一次"新会话"请求在 `server.cjs:230` 被 `return 429 SESSION_LIMIT` 拒掉——故首次少量调用成功、后续 git/cmake/shell 被拦。修复：触顶时回收"最久未活动且空闲 >5s"的会话（LRU eviction），而非硬性拒绝；真正 24 个活跃会话仍并发占用、额度满且无空闲可回收时才返回 429。语法 `node --check src/server.cjs` 通过；无既有测试断言该硬行为。注意：若 Connector 对每次工具调用都开全新会话（不复用 `Mcp-Session-Id`），则 `run_command`→`get_command_output` 这类依赖同会话 owner 的状态查询可能跨会话失效，需客户端按规范复用会话 id；建议先验证 git_status/read_file（无状态）再试 shell｜下一步：请用户重连 ChatGPT 复验 git/cmake/shell 不再被 SESSION_LIMIT 阻断。**

- **2026-09-28 Asia/Shanghai｜板上只读补查（第 1 步）通过｜`PROJECT_PLAN.md`｜用户粘贴原始输出：三路径 ABSENT 非符号链接、无链接/残留、6793 无监听、无相关进程、暂存路径不存在；`ls -ld` 输出截断。助手未直连板子，未执行 run_command/SSH/npm/chmod/公网｜conda (base) 可能影响后续 node/npm 解析；项目权限仍不适合公网｜请用户执行第 2 步（创建 700 暂存目录）、第 3 步（Windows SCP）、第 4 步（逐文件哈希），异常即停｜等待用户回传。**

- **2026-09-28 Asia/Shanghai｜用户选择板上补查 + 隔离暂存哈希核对，指引已写入｜`docs/BOARD_STAGING_CHECK.md`（新建）、`PROJECT_PLAN.md`｜沙箱在交互暂停后重置，重建临时 HTTP 客户端（仅 /tmp，不写入 URL）后重新 initialize；`list_directory` 显示 27 个文件，逐文件读回 SHA 生成 26 项固定清单（不含本计划）；计划版本仍为 `53affb4a…2592`，无并发修改；新文档读回 SHA 一致，3 个 bash 块 `bash -n` 通过。未执行 run_command、SSH、板上操作、npm、chmod、cloudflared 或公网｜暂存目录与 SCP 尚未执行；新版未在 Node24 测试；权限仍不适合公网；建议用户轮换 Windows bearer URL｜等待用户手动执行第 1–4 步并回传无机密原始输出，异常即停｜等待用户回传。**

- **2026-09-28 Asia/Shanghai｜交接接手，合并待同步事实｜`PROJECT_PLAN.md`｜新 Agent 通过 Windows MCP 2.0.0（win32、Arena_ShunCode 工作区、Node v24.14.0）完成 initialize/local_status/list_directory/read_text_file，连续成功、无 404；计划读回 SHA `cef6f12f…8c72` 与上次一致（167 行）；Windows 7 个增量文件当前 SHA 已记入第 5 节。合并用户提供的板上只读预检与 Arena 接入事实；Arena 四份本地草稿本轮不存在，仅按交接文本合并。未执行 run_command、SSH、板上操作、npm、chmod、cloudflared 或公网｜新版未在板上 Node24 测试；ABSENT 未排除悬空链接；权限不适合公网；Windows bearer URL 多次出现在聊天中，建议用户轮换｜询问用户：仅阅读交接，还是本人手动继续板上只读补查/隔离暂存哈希核对｜等待用户选择。**

- **2026-09-27 Asia/Shanghai｜用户选择 SSH/板上操作全部手动｜`PROJECT_PLAN.md`｜Windows 新项目增量和计划已按 SHA 读回；用户在“只审查 SSH / 授权一次限定只读 / 全部手动”中明确选**全部手动**。因此不得通过 Windows MCP `run_command` 访问板子，即便 Windows 与板子处于同一局域网；Windows MCP 仅用于 Windows 新项目文档/源码安全同步。没有执行任何 SSH、板上操作、chmod 或公网连接。此前用户贴出的 Windows MCP bearer 链接应由用户轮换，不在计划记载｜板上仍是旧版（旧版 Node24 测试 13/13），本增量仅 Linux x86 Node20 17/17；公测权限和云端 Arena 实际连接尚待用户另行决定｜下一步询问用户：先手动同步并板上 Node24 复测离线增量，还是先核实 Arena 的 MCP 连接配置能力；两者都不默认授权公网。**

- **2026-09-27 Asia/Shanghai｜M2/M6 离线前置已同步 Windows，板上与公网待授权｜`package.json`、`src/{config,setup,server,public}.cjs`、`test/public.test.cjs`、`docs/PUBLIC_TRIAL_OFFLINE.md`、`PROJECT_PLAN.md`｜本地镜像 Node20 `npm ci` 126 包、`npm test` 17/17、`npm run check` 0；Windows MCP 2.0.0 工作区核实后，原文件 4 项匹配旧 SHA、新文件 3 项此前不存在，逐文件写入并读回新 SHA；本文从原 SHA 重建后使用预期版本写入并经 MCP 读回 SHA 核验。只读 TTL 公测配置/权限预检落地，服务仍 127.0.0.1；没有使用 Windows run_command/SSH/板上连接，也没有安装 cloudflared/开放公网｜Node20 与项目要求 >=24 不符；新版未在板上 Node24 验收，项目/父目录权限仍不适合公网，启动预检不是沙箱；Windows MCP bearer 已在聊天出现应轮换｜先请用户选择仅审查脱敏 SSH 命令或另行授权限定只读诊断；板上新版传输/安装/服务/公网均需分别授权，Arena headers 和隧道 JSON POST 待验｜等待用户下一步。**

- **2026-09-27 Asia/Shanghai｜M2 进行中（两个 Windows 参考项目静态审查与 RK3588 直连公网方案）｜`docs/REFERENCE_BRIDGES_REVIEW.md`、`docs/REMOTE_ACCESS_PLAN.md`、`ARCHITECTURE.md`、`MCP_CAPABILITIES.md`、`PROJECT_PLAN.md`｜用户要求 Arena 云端连接优先、Windows SSH 转发也要，改为先深读 ShunCode 与 Arena 模型助手发布包；只读核对 ShunCode 主程序 1.132.0/扩展 0.7.6 的 tunnel/auth/MCP/Coding 源文件、Arena 助手 `mcp-local-bridge.cjs` 2.0.0/说明/指纹脚本；仅可见发布包源码静态分析，未运行 EXE/读取私人数据。官方 Quick Tunnel 文档确认无 SLA/不支持 SSE/200 并发；建议仅短期无机密只读公测，并先开发独立可撤销公测身份、源码权限风险检查/日志回收/兼容测试；**没有执行公网/修改板上配置/传递 token**｜向用户确认离线开发许可和公网前权限/凭据边界｜等待答复。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（用户明确 Arena 优先且 Windows SSH 亦需；桥接路径待确认）｜`PROJECT_PLAN.md`、`docs/REMOTE_ACCESS_PLAN.md`｜用户更正：两个接入都要，优先云端 Arena 助手。只读工具说明确认 Windows `arena-local-mcp 2.0.0` 的 run_command 是以 Windows 用户权限运行、不受沙箱限制的 PowerShell；local_status 回报 Windows Node v24.14.0；未调用 run_command 或操作板上连接/凭据。SSH -L 仅使 Windows 本机可达，Arena 需额外独立安全桥接。下步征求是否采用“Windows SSH -L + 私有 token + 经审阅窄权限 helper 由现有 Windows MCP 调用”方案，明确这不收紧现有通用命令工具，或改独立网关/公网方案；先设计测试再执行｜等待风险路线选择。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（优先安全远程连接，目标客户端待澄清）｜`PROJECT_PLAN.md`、`docs/REMOTE_ACCESS_PLAN.md`｜用户选择“安全远程连接”优先；只读列出 Windows `arena-local-mcp` 9 项工具（包含 run_command，但未调用），分析 Windows 本机 SSH -L 仅能供 Windows 本机客户端用、不让 Arena 助手自动可达；Arena 经 Windows 间接接入须另行审查安全代理与凭据保管。板上服务已据用户报告停机；未执行 SSH 转发、公共通道、板上命令/配置改动｜问用户最终目标为 Windows 本机客户端还是本对话 Arena 助手直接调用｜等待选择。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（用户报告本机烟测后已停机）｜`PROJECT_PLAN.md`、`README.md`、`ARCHITECTURE.md`、`MCP_CAPABILITIES.md`、`docs/{BOARD_LOOPBACK,BOARD_SCP}.md`｜用户选择“已停止，6793 无监听”，代表终端 A Ctrl+C 并在终端 B 健康检查不可达/端口无 LISTEN；无原始输出，按用户报告记录。私有配置及审计保留，未开放公网。下一步征询用户优先安全远程连接还是无机密 Git/版本写入验收；再次启动/端口转发/写权限需单独明确｜等待用户方向。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（用户报告本机 MCP 工具烟测通过，待停机）｜`PROJECT_PLAN.md`、`README.md`、`ARCHITECTURE.md`、`MCP_CAPABILITIES.md`、`docs/{BOARD_LOOPBACK,BOARD_SCP}.md`｜用户选择“PASS、DELETE 2xx、退出码 0”；脚本覆盖 initialize、10 工具无 run_command、list/find/search/read、拒绝默认写入与越界及 hello.py 未改；仅有交互式选择、无原始终端输出，按用户报告记录。终端 A 服务可能仍在运行｜先用户在 A Ctrl+C 并只读确认 loopback 端口关闭；随后讨论远程连接或 Git/授权写入下一阶段，不自动开放网络｜等待用户停机反馈。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（用户报告 loopback 健康，待真实 MCP 工具会话）｜`PROJECT_PLAN.md`、`README.md`、`ARCHITECTURE.md`、`MCP_CAPABILITIES.md`、`docs/{BOARD_SCP,BOARD_LOOPBACK}.md`｜用户通过交互式选项选择“启动成功，仅监听 127.0.0.1”；未回传原始日志，故按用户报告记载 healthz/ss 成功，不当作助手远程访问证据。测试工作区配置默认只读/shell 关闭已由用户报告校验。下一步用户在终端 B 本机运行不打印 token 的 MCP initialize/tools/list/只读与拒绝越界脚本，结束 DELETE 会话并核对文件未变；服务仍在终端 A，工具验收后 Ctrl+C 停止｜等待板上工具会话结果。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（用户报告私有配置只读校验通过，待 loopback 启动）｜`PROJECT_PLAN.md`、`docs/BOARD_LOOPBACK.md`｜用户选择“全部符合，退出码 0”，代表单一测试工作区绑定、enabled=true、write=false、shell=false 的脚本核查通过；未回传原始输出，不记录任何 token/URL。元数据此前为 W `700`、hello/CFG/AUD `600`。尚未收到服务启动、healthz 或 MCP 会话结果｜由用户在板上 A 终端启动仅 `127.0.0.1:6793`，B 终端检查本机健康状态，异常先查状态｜等待用户无敏感结果。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（测试路径全已存在，owner-only 元数据已核）｜`PROJECT_PLAN.md`、`docs/BOARD_LOOPBACK.md`｜用户仅只读核实 W 目录 `700 cat:cat`、W/hello.py `600 cat:cat`、CFG 普通文件 `600 cat:cat`、AUD 普通文件 `600 cat:cat`；先前预检退出码 2 的运行没有创建这些路径，既存来源未知，配置内部绑定/权限仍待安全验证。不得重跑 init、删除或覆盖，不输出 token/URL｜用 loadConfig 只读核对 workspaces 数量、root、enabled/write/shell；成功后才启动 loopback｜等待用户结果。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（本机验收第一步预检发现路径已存在）｜`PROJECT_PLAN.md`、`docs/BOARD_LOOPBACK.md`｜用户手动执行不覆盖准备命令，因 W/CFG/AUD 三个预设路径中至少一个已存在，输出“先检查，不覆盖”，返回退出码 2；**本轮命令在预检处结束，未运行 mkdir/init/服务**，尚不知现存路径类型/内容/来源。下步仅只读检查三路径及 hello.py 的类型/权限/所有者，不显示 config/token，禁止盲目重试/覆盖｜等待用户元数据反馈。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（已获仅 loopback 真实服务只读验收许可，待第一步）｜`PROJECT_PLAN.md`、`docs/BOARD_LOOPBACK.md`｜用户明确同意自己在板上创建无机密专用工作区及用户私有配置/随机 token，并仅 loopback 启动 MCP 验证只读能力与拒绝越界；**未收到该阶段板上执行结果，尚未声称服务启动**。新文档第一步命令只在 Windows 工作区，避免直接重传覆盖板上项目；回传不含 token 的退出码和权限，成功后再做 MCP 本机验证｜等待用户第一步结果。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（RK3588 Node24 自动化测试 13/13 通过）｜`PROJECT_PLAN.md`、`README.md`、`ARCHITECTURE.md`、`MCP_CAPABILITIES.md`、`docs/BOARD_SCP.md`｜用户在板上 `/home/cat/soft/LocalBridge-Linux-RK3588` 实测 Node24.21.0/linux arm64、npm11.19.0；两个关键文件哈希 OK；`npm ci --ignore-scripts --no-audit --no-fund` 新增 126 包用时 9s；`npm test` 13/13（fail 0），`npm run check` 无报错，总 `$?=0`。**未初始化真实工作区配置、未启动持久 MCP，也未验收远程连接**；源码目录 0707/文件组可写风险由用户接受，未改善｜向用户单独询问仅 loopback 只读测试工作区与服务验收许可，不收集/储存 bearer URL｜等待用户答复。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（用户授权板上手动 npm 安装与测试，待执行）｜`PROJECT_PLAN.md`、`ARCHITECTURE.md`、`docs/BOARD_SCP.md`｜用户在已知根/src/test/docs `0707`、已显示部分文件 `0664`、find 输出截断且同机篡改风险提示后，明确选择同意在板上运行 `npm ci --ignore-scripts --no-audit --no-fund`（网络/写 node_modules）及 `npm test`/`npm run check`。授权仅限用户手动执行该项目的依赖安装/测试，不含服务启动/配置凭据/公网/通用命令；**目前未获得板上测试输出**｜提供顺序命令，用户回传退出码与测试结果，失败先查状态｜等待用户执行。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（权限只读复查，准备单独征求 npm/测试许可）｜`PROJECT_PLAN.md`、`README.md`、`ARCHITECTURE.md`、`MCP_CAPABILITIES.md`、`docs/BOARD_SCP.md`｜用户已在同一终端设置 `$P`，读回根目录与 src/test/docs `0707 cat:cat`、package.json/package-lock.json 等 `0664 cat:cat`；find 的回传截断于 `src/setup.cjs`，故完整清单未能核对；用户接受其他用户可写的风险，但仍有代码篡改与未来凭据泄露风险。SCP 及两关键文件哈希已完成，板上依赖未安装、未运行项目代码｜先询问是否同意板上手动 npm ci（联网/写入）及测试｜等待用户明确授权或拒绝。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（用户接受其他用户可写；权限检查因变量未赋值失败）｜`PROJECT_PLAN.md`、`README.md`、`ARCHITECTURE.md`、`MCP_CAPABILITIES.md`、`docs/BOARD_SCP.md`｜用户表示可允许其他用户写项目目录；前次板上项目根目录 `0707`。只读检查 `stat` 显示 `/home/cat=755`、`/home/cat/soft=775`，但 `$P` 未在该 shell 中赋值，项目 `stat`/`find` 都未成功；未执行 chmod、npm、测试或 MCP。风险由用户知悉但并未消除｜在同一块中设 `$P` 后重新执行只读清点；再单独征求依赖安装/测试许可｜等待用户权限清点结果。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（SCP 两文件哈希核对完成，权限风险待查）｜`PROJECT_PLAN.md`、`README.md`、`ARCHITECTURE.md`、`MCP_CAPABILITIES.md`、`docs/BOARD_SCP.md`｜用户报告 SCP 退出码 0，板上位置 `/home/cat/soft/LocalBridge-Linux-RK3588`，`package-lock.json` 和 `src/server.cjs` 的板上哈希与 Windows 完全相同；**尚非全量逐文件哈希，未在板上安装/运行项目**。板上 `ls -ld` 显示项目根目录 `drwx---rwx`（0707，其他用户可写）；需先只读检查所有路径权限/所有者，再经用户单独批准收紧权限，之后才能讨论 `npm ci`、测试和启动；Windows 文档更新尚未重新同步到板上｜等待用户权限清点反馈｜无公网/通用命令。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（板上 SCP 输出未完，等待只读核验）｜`PROJECT_PLAN.md`、`docs/BOARD_SCP.md`｜用户修正 SSH 地址，对 `/home/cat/LocalBridge-Linux-RK3588` 与 `/home/cat/soft/LocalBridge-Linux-RK3588` 运行目录不存在的 SSH 测试（第二次后 PowerShell 守卫未抛错）；执行 `scp -r .\LocalBridge-Linux-RK3588 "${BoardHost}:/home/cat/soft"`，贴出的输出仅从 ARCHITECTURE.md 到 config.cjs，**未提供最终退出码或板上哈希，尚不能声称传输完成**。Windows 两个文件哈希已匹配工作区版本｜等待用户确认 SCP 退出状态、板上项目实际位置及 SHA-256；如异常先检查、不覆盖｜未获准 `npm ci`、启动服务或公网。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（SCP 地址占位符阻断，未复制）｜`PROJECT_PLAN.md`、`docs/BOARD_SCP.md`｜用户在 Windows 用 Get-FileHash 核实 `package-lock.json` 为 `cad23462bb421e16fa6457fe81c1a26f3211df2416e2e37e24259e29cfb157be`、`src/server.cjs` 为 `bb45c423e1777b244919ebd39f56c7e367dcd60c117f181524f7054608690d87`，与先前工作区哈希相符；SSH 因未替换 `REPLACE_WITH_BOARD_IP` 解析失败，PowerShell 守卫抛错阻止了 SCP，无板上文件变更证据｜提醒使用实际板子地址、预检目标不存在；不索取连接凭据｜等待用户继续手动传输与板上哈希。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（Node24 板上运行已验证）｜`PROJECT_PLAN.md`、`ARCHITECTURE.md`、`MCP_CAPABILITIES.md`、`README.md`、`docs/{NODE24_SETUP,BOARD_SCP,BOARD_LOOPBACK}.md`｜用户亲自报告 Node 安装包双重哈希 OK，并实测 `linux arm64`、`node v24.21.0`、`npm 11.19.0`；仅同意下一步 SCP 传输/哈希比对，不授权 npm ci 或启动 Linux MCP｜项目仍只在 Windows 工作区，板上未运行本项目｜提供 SCP 命令并等待双端哈希｜等待用户回传。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（SCP 交付指引）｜`docs/BOARD_SCP.md`、`PROJECT_PLAN.md`｜写入手动 PowerShell SCP/板上哈希比对/依赖安装前置条件，并通过 MCP 读回 SHA 核验；未执行 SCP/板上 npm 安装｜板上 Node 可执行状态未知，项目尚未传输｜等待用户 Node 只读验证与明确板上执行时机｜等待用户回复。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（本机安全管理）｜`src/audit.cjs`、`test/security.test.cjs`、`src/setup.cjs`、`src/server.cjs`、`test/{setup,server}.test.cjs`、`README.md`、`PROJECT_PLAN.md`｜隔离 Linux x86 / Node 20 `npm ci --ignore-scripts && npm test` 13/13、`npm run check` 通过；轮换/禁用/写权限/不泄露 token 的审计测试通过，远程文件读回 SHA 一致，MCP 会话已注销｜板上 Node 下载校验成功但解压/执行未确认；项目未传板；审计/权限仅初版，同用户恶意进程隔离不保证｜请用户回传 Node 只读验证，准备 SCP 与板上只读验收｜等待用户回复。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（Git 只读）｜`src/git.cjs`、`test/git.test.cjs`、`src/server.cjs`、`test/server.test.cjs`、`README.md`、`package.json`、`PROJECT_PLAN.md`｜隔离 Linux x86 / Node 20 `npm ci --ignore-scripts && npm test` 11/11、`npm run check` 通过；真实临时仓库验证 status/diff/staged/越界拒绝；远程文件读回 SHA 一致，MCP 会话已注销｜板上尚无 Node/项目副本；审计与用户可用的权限管理待做｜请用户回传 Node 安装结果，确定板上项目传输方式｜等待用户回复。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（loopback MCP 服务）｜`docs/NODE24_SETUP.md`、`src/config.cjs`、`src/setup.cjs`、`src/server.cjs`、`test/server.test.cjs`、`test/setup.test.cjs`、`package-lock.json`、`README.md`、`package.json`、`PROJECT_PLAN.md`｜隔离 Linux x86 / Node 20 `npm install --ignore-scripts`；`npm test` 9/9、`npm run check` 通过，含真实 HTTP MCP 会话/权限/令牌/Origin 集成测试；MCP 读回验证；Node v24.21.0 官方哈希指引已保存｜板上 Node 未安装，服务未传到板上；Git/命令/审计/桌面未做｜请用户手动安装 Node 并回传版本；继续 Git 与安全用例｜等待用户回复。**
- **2026-09-27 Asia/Shanghai｜M2 进行中（纯模块首切片）｜`package.json`、`README.md`、`src/files.cjs`、`src/search.cjs`、`test/files.test.cjs`、`test/search.test.cjs`、`PROJECT_PLAN.md`｜隔离 Linux x86 / Node 20 `npm test` 7/7、`npm run check` 通过；6 文件 MCP 写入并读回 SHA-256 一致，未安装依赖或连接板子｜无 MCP HTTP/权限/Git；板上没有 Node/npm，regex/.gitignore 未实现；同用户恶意竞态不保证防护｜继续做服务和板上 Node24 安装指引，问用户测试方式｜待用户回复。**
- **2026-09-27 Asia/Shanghai｜M1 进行中（板上探针）｜`PROJECT_PLAN.md`｜用户在 HDMI 终端核实 node/npm 缺失、Python 3.8.10、GCC 9.4.0、CMake 3.16.3、Git 2.25.1、glibc 2.31；选择板上手动执行验收｜Node 运行时尚未授权安装，X11 扩展未测｜确认 Node 24 用户级安装还是 Python 路线，随后实施 M2｜等待用户决定。**
- **2026-09-27 Asia/Shanghai｜M1 进行中（模块映射）｜`ARCHITECTURE.md`、`PROJECT_PLAN.md`｜用户确认 Coding 优先、shell 默认关闭后板上本机逐工作区授权、C/C++ 与 Python 优先；只读核对原版 `files/jobs/server/main/tunnel/uia` 及相关测试；架构文件读回校验｜板上 Node/依赖探针和工程结构待确认，Linux 代码未开始｜询问板上只读探针与测试方式，随后搭 M2 骨架｜等待用户回复。**
- **2026-09-27 Asia/Shanghai｜M1 进行中（能力盘点）｜`MCP_CAPABILITIES.md`、`PROJECT_PLAN.md`｜静态核对 Windows `server.cjs` 27 项 + `uia.cjs` 7 项 = 34 项；增强检索/补丁/Git 等为设计，未编码、未在板上测试｜待决定首期受控命令策略与语言/构建工具｜将清单交给用户并交互确认，再继续模块映射｜等待用户选择。**
- **2026-09-27 Asia/Shanghai｜M0 已验证｜`LocalBridge-Linux-RK3588/PROJECT_PLAN.md`｜MCP 写入后读回 SHA-256 与本地草稿一致、无截断；原版源码 v0.5.2 已只读核对；板上系统信息由用户提供，Linux 功能未实测｜无板上直连、首期范围待定｜交互式询问用户首期范围；获授权后进行 M1｜等待用户选择。**

---

### 接手者的第一分钟

1. 从用户取得当前有效的 Windows MCP 地址（临时域名可能更换），连接后核实工作区为 `D:\DevelopSoft\AIsoft\Arena_ShunCode`；不要把地址写入项目。
2. 读取 `LocalBridge-Linux-RK3588/PROJECT_PLAN.md`，核对目录实际文件和末尾更新日志。原版路径 `LocalBridge-Share/LocalBridge` 为参考，默认不可修改。
3. 先问用户下一步范围与权限，不因“有计划书”而直接安装、开放公网、启动原版或操作桌面；保持小步验证、中文记录、每次停下前更新本文件和继续提问的工作风格。


---

## 2026-11-30 计划精简前快照

> 完整保留当时工作区的 `PROJECT_PLAN.md`。旧节号、路径及通过记录均对应归档时点，原文中的相对链接以仓库根目录为基准。

# LocalBridge Linux / RK3588 项目计划与当前状态

> [!NOTE]
> 本文档已精简，仅保留近期开发所需的当前状态、活跃里程碑、后续路线与审计锚点。**如需查询较久远的开发记录，请查阅 [docs/project_plan_backup.md](docs/project_plan_backup.md)**。

**2026-11-29 当前：C1–C6 分级证据独立审查完成。** 已记录受限原生能力的逐项结论，真实同名换代、持续残留与 retained/failed 标为未覆盖，丢 ACK 和截止篡改的原 E2 保留未核实。详见 §1.31。默认普通 Jobs，`admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false`、`allowStop=false`、`private: true` 和 51 秒窗口维持既有边界。隔离实机验证不构成 C2 准入结论。`M-P2-NATIVE-01`、ROLLOUT/P3、历史 F5 两项快照及历史全仓发布 **1988/1991、RESULT: FAIL** 仍待收口。

**唯一下一步：由项目 owner 裁定受限原生能力的验收结论。** 审阅 §1.31 和原生验收复核 §6，决定是否接受分级矩阵作为受限范围验收依据，或保留整体 Native 阻塞并点明仍属必需的实机证据。C2 产品准入、默认入口、真实操作及发布继续各自评审或授权。

---

## 1. 当前进度与近期里程碑

> §1.1–1.30 保留当时执行结果，当前开发断点与后续任务见顶部和 §1.31。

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

### 1.7 维护交接回执与原作业接续（2026-11-27，`M-P2-C6-MAINTENANCE-01`）

- **接续基线**：分支 `codex/tailscale-funnel-readiness`、HEAD `d246c24`；保留并完善接手时 `scripts/native-product-c5c6-real-check.cjs` 与对应测试的未提交 C6 改动。稳定性有条件收口裁定继续有效，本批不重启历史 v3/v4 稳定性工程。
- **产品实现**：[worker-product.cjs](src/worker-product.cjs) 的 `session.handoff()` 在原 10s / `T` 预算内持有 `jobs/.lock` 文件描述符，严格核对原 Worker 身份、0600、单链接、内容与 dev/ino；缺失、归属变化及同内容换 inode 均失败关闭。成功才返回 `maintenanceHandoff`，绑定原 session / execution / 授权 / Worker / 截止时间，记录前后 MCP 进程身份及 epoch、旧进程退出核验与归档锁身份；`status()` 返回独立副本。`controllerUnitReplaced=false` 明确该操作仅替换 MCP 子进程，契约同步于 [WORKER_PRODUCT_CONTRACT.md §5.1](docs/WORKER_PRODUCT_CONTRACT.md#51-两类交接必须区分)。
- **接续与证据纠偏**：既有 C5/C6 执行器只提交一次 gated 作业，核验交接前后身份、交接后释放前的原 `jobId` 运行中状态、原权限 / `T` / Worker / 锁不变，再释放原作业并重新连接读取 `exitCode=0`、原 Worker 来源、`archiveState=complete` 与严格 1 字节 `x` 计数。普通 `stop` 不再伪称 C5 撤权/到期通过，未执行的 C5 与 C6 drift 矩阵明确 `not-tested` / `null`；正向接续通过也不返回完整 C5/C6 `verified`。
- **工程收尾**：复用既有只读 preflight，透传原命令选项；执行器 scratch 改用 `mkTempDir('.lb-ns-')` 固定根。失败先走原 owner/E2 幂等清理，再保留原身份 / `T` / 51s 限制的兜底；清理后重新统计动作配额，清理与证据写入错误不再静默。没有执行真实 unit 或公网操作，没有 commit / push。
- **修改文件与实测**：除上述 2 个实现文件和技术契约外，修改 `test/worker-product.test.cjs`、`test/worker-native-product.test.cjs`、`test/native-product-c5c6-real-check.test.cjs`。8 文件集中串行回归（这 3 个测试及 triple-real / triple-evidence / product-scope / product-contract / handoff-contract）**90/90 PASS，609.218s，exit 0**；报告/清理分支最终定向复测 **7/7 PASS，exit 0**；`npm run --silent check` **PASS**。真实 Node / HTTP MCP / 归档用于本机测试，manager / cgroup 为替身；本批无真实 C5/C6 unit 取证。原始日志及接手时改动副本位于 `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-WpSoot/`。
- **最终审计与目录盘点**：`git diff --check` **PASS**；P2 一致性审计 **28/29、`ready=false`**，唯一红项为 `no-production-source-changes`（`src/worker-product.cjs`）。历史 7 文件归因工具报告该新增改动 `unattributed`，不修改其历史登记或豁免规则；本批归因见本节。`temp:clean --plan` 为固定根 **1**（本批保留的证据目录）、两处 legacy **0**、删除 **0**；测试 fixture 已清理，底部审计与归因锚点原文保留。
- **剩余问题**：C5 专用执行器尚缺独立 owner 死亡、撤权、到期场景；C6 真实 drift 矩阵及完整原生验收仍缺，历史网页 F5 两项步骤缺口保留。全仓发布基线仍为 §1.6 的 **1988/1991、RESULT: FAIL**，本批定向通过不覆盖该结论。新的未提交 `src/worker-product.cjs` 按既有规则保留审计红，不放宽门禁或擅自提交。唯一下一步为顶部的 **C5 独立 owner 故障与授权失效闭环**。

### 1.8 独立 owner 故障与授权失效闭环（2026-11-27，`M-P2-C5-OWNER-SCOPE-01`）

- **实际实现**：新增 `scripts/native-product-c5-owner.cjs`，通过仅限直接子进程的 IPC 装配原生产品组合；原 E2 许可只在原 owner 内使用，不传递、不重建。`scripts/native-product-c5c6-real-check.cjs` 在 C6 组合核实关闭后，顺序执行 owner 死亡、撤权、到期三套独立组合，各自保留自己的原始授权与 `T`；任一场景未核实即停止批次。默认仍 `--plan`，明确 ACK 后才能创建实机 owner；本批仅用替身 manager / cgroup。
- **功能核验**：每个场景实际通过 HTTP MCP 启动一个 gated 作业，确认运行后触发失效，检查原角色与 MCP 进程退出、Worker 停止回执中原 `jobId` 已结束、计数器严格为 `x`，并尝试失效后执行探针且核验其未写入。原 terminal/product offer、owner 记录及共同截止保持不变；死亡场景要求无新 E2 claim / closed 记录，撤权/到期场景核对原 execution 的终止事件摘要与已核实关闭结果。独立真实 unit 退出/控制组观察复用既有 `driver.inspect()`，要求原身份、组空及 unit 已回收的缺失证据；保留 unit 不计通过。`existingOnly` 只打开原登记，不创建新登记或动作权限。
- **产品修复**：`src/worker-product.cjs` 将主动维护失败和后台授权观察统一使用原授权失效原因：到期为 `expired`、禁用/命令撤权/写权限变化为 `revoked`，其他为 `stop`；保留首次终止优先级。修复此前主动交接失败先锁定 `stop`，后续 `stop('revoked')` 只能返回已缓存错误原因的问题；C5 以持久化事件摘要验证该修复。
- **资源与边界**：只终止直接创建且核验过身份的 owner 子进程；死亡后观察方不接管、不补发 E2，不盲停角色 unit。证据缺失、执行记录被替换、配额证据不完整或越过每场景 51s 均保留未核实；错误清理后重新收集原 owner 动作记录，启动失败保留可得路径与 unit/命令证据。真实 C5/C6 未执行，`admitted=false` / `deploymentReady=false` / `c1c4EvidenceClaimed=false` 不变，未 commit / push。
- **修改文件**：上述 3 个实现文件；新增 `test/fixtures/native-product-c5-owner.cjs` 与 `test/native-product-c5-owner.test.cjs`，更新 `test/native-product-c5c6-real-check.test.cjs`、`package.json` 检查登记、`docs/WORKER_PRODUCT_CONTRACT.md` 和本计划。保留接手时全部未提交改动，包括两个既有产品测试文件。
- **实测结果**：6 文件按本批影响范围筛选的集中串行回归 **24/24 PASS，195.232s，exit 0**（三套独立 owner/作业、替换执行证据拒绝、授权门禁、失败后不另起 owner、C5 通过不提前标绿完整 C5/C6、维护契约、原生撤权/到期及终止优先级）；先前 C5 全路径复测 **12/12 PASS**；撤权配置改用既有私有文件原子替换后，定向复测 **1/1 PASS，18.611s**，对应脚本语法检查通过。`npm run --silent check` **PASS**。原始日志与接续前改动副本：`/home/cat/.local/share/localbridge-test/tmp/.lb-regression-oOfSCH/`。这是本机实际 Node / MCP / 作业证据，manager / cgroup 是替身，不提升原生验收等级，也不覆盖历史全仓发布 **1988/1991、RESULT: FAIL**。
- **最终审计与清理**：P2 一致性审计 **28/29、`ready=false`**，唯一红项仍为未提交的 `src/worker-product.cjs`；历史 7 文件归因工具继续报告该改动 `unattributed`，本批归因见本节，不更改历史登记或豁免规则。`git diff --check` **PASS**；固定根保留 **2** 个前后批次证据目录，两个 legacy 根均 **0**，删除 **0**；本批 fixture 已清理，底部审计与归因锚点原文保留。
- **剩余问题与下一步**：C5 代码和本机闭环已具备，真实三场景取证仍待授权；C6 拒绝异常矩阵尚未接入专用执行器。唯一下一步为顶部的 **C6 维护拒绝异常闭环**，完成后再准备真实 C5/C6 取证，持续保留历史网页 F5 两项缺口与原生未验收结论。


### 1.9 C6 维护拒绝闭环与授权真实 unit 取证（2026-11-27，`M-P2-C6-REFUSAL-REAL-01`）

- **产品实现与范围**：`src/worker-product.cjs` 从会话建立起持有原 `jobs/.lock` 描述符，维护前后核对原 inode / 内容 / Worker 身份，终止时释放；修复仅在维护开始后钉住锁，无法识别调用前同内容换锁的问题。独立 owner 执行器接通 C6 写权限撤回、配置截止篡改和同内容锁替换；每次仅启动一套组合，原许可留在原 owner，不恢复篡改配置、不重建 E2、不向替代 unit 补停。截止篡改先记录原 E2 `WORKER_TERMINAL_SCOPE_CHANGED` / `unverified`，再结束执行器直接创建且核实身份的原 owner，由既有角色自行退出，独立观察不改写清理结果。
- **本机验证（manager/cgroup 替身，不能替代 C 层）**：owner / 专用执行器集中回归 **14/14 PASS，135.444s**；新增维护前与维护中同内容换锁两项通过；产品维护/非法锁/终止优先级回归有 **6 项实际匹配通过**（原 TAP 共 7 项，其中 1 项为空匹配文件，不计功能覆盖）；原生提前退出后 T 后拒绝专项 **1/1 PASS，26.727s**；最终执行器 / handoff / scope 契约串行回归 **18/18 PASS，28.712s**。初轮 C6 校验器错误读取 terminal offer 截止字段导致的失败日志保留，已修正后取得上述独立结果；不拼成一次全量通过。
- **真实第一轮（本次用户明确授权；产品组合，`WPC-EV-02/04`；权限与 T 拒绝为维护前置条件）**：正常维护接续全部断言通过（旧/新 MCP 不同、同 Worker / jobId / 权限 / T / 归档锁、释放前仍运行、完成后归档可读且计数严格 `x`）；C5 owner 死亡 **18.760s**、命令撤权 **22.089s** 通过。T 后场景 **28.536s** 的执行拒绝、作业关闭与 unit 回收均成立，但原终止事件是 `stop`，旧验收器只接受 `expired`，故 `real-run.json` 保留 **unverified / exit 1**，未启动 C6 drift；没有把这份报告改写成通过。
- **真实问题定位与针对性续跑**：原 Worker 提交器本就扣减提交预留，实测先于原 T 约 1.2s 被既有 `RuntimeMax` 结束，原 owner 随之锁定合法 `stop`；无需也未改生产时间常量。校验器改为分别证明原事件摘要与实际 T 后拒绝，记录 `observedTerminalReason` / `originalExpiryTerminationVerified`，不把 `stop` 改称 `expired`。只续跑受影响的 T 后拒绝 **28.321s** 与此前未执行的 C6 三场景：写撤权 **22.386s**、截止篡改 **18.621s**、换锁 **22.179s**，各场景安全断言均通过，原作业完成关闭、计数 `x`、无新许可与无可见替换 MCP。T 后场景实际终止原因仍 `stop`，`originalExpiryTerminationVerified=false`，不宣称 Worker 存活到 T 或由 T 触发退出。截止篡改 E2 仍 **unverified**，续跑汇总仍 **unverified**，只读拒绝矩阵验证通过不等于完整 Native 准入。
- **独立实机复核与动作边界**：两轮 **8 套 / 24 个不同 UUID unit**；重新读取原登记、`systemctl show`、原进程身份、真实 systemd-v1 cgroup 路径、Worker 停止回执与原作业计数，**131/131 检查通过**，24 个 unit 均 `not-found`、原控制组路径均不存在、原进程无存活、原作业均已结束；独立观察没有替原 E2 补成功。共 8 次 stop、每 unit ≤1、`forbidden=0`、`overQuota=false`、`allowStop=false`；三个业务 unit 前后快照一致，未改长期配置/公网/隧道，未 commit / push。C5/C6 每个独立场景均小于 51s；两份报告的 93.253s / 91.521s 是顺序多场景总耗时，不是延长单场景或生产窗口。
- **文件、证据与收尾**：本批修改 `src/worker-product.cjs`、`scripts/native-product-c5-owner.cjs`、`scripts/native-product-c5c6-real-check.cjs`、对应 owner / runner / product 测试、`docs/WORKER_PRODUCT_CONTRACT.md` 及本计划，保留接手时全部未提交改动。完整日志、接续前副本、两轮原始报告、业务快照、`independent-closure.json` 与续跑原命令位于 `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-hJc6ik/`；第一轮原产品目录 `/home/cat/.local/share/localbridge-test/tmp/.lb-ns-IhmOGe/`。所有实机证据目录保留；固定根 **11** 个（前后批次证据），两个 legacy 根 **0**、删除 **0**，测试 fixture 已清理。`npm run --silent check` **PASS**，最终 runner 单文件语法检查 **PASS**，`git diff --check` **PASS**；P2 一致性审计 **28/29、ready=false**，唯一红项仍为未提交的 `src/worker-product.cjs`；历史七文件归因工具仍报该文件 `unattributed`，本批归因见本节，不改规则或擅自提交。计划更新一度缺少审计要求的 C2 边界原句，已补回“不构成 C2 准入结论”并复核；底部锚点逐字保留。
- **剩余边界与唯一下一步**：本批不构成 C2 准入结论。安全拒绝和独立退出证据不覆盖未执行的 unit 换代、retained/failed 等异常写入矩阵，不覆盖历史 F5 两项步骤缺口，不改变 §1.6 的全仓 **1988/1991、RESULT: FAIL**，不构成 C1–C6 或完整 Native 准入通过。下一步为顶部的 **owner 维护失败诊断产品闭环**，使调用者能直接区分维护拒绝、原作业收尾与清理未核实，保持现有权限及失败冻结。


### 1.10 owner 维护失败诊断产品闭环（2026-11-27，`M-P2-C6-DIAGNOSTICS-01`）

- **结构化产品结果**：`src/worker-product.cjs` 在原 `WORKER_PRODUCT_UNVERIFIED` 错误上附带不可写、递归冻结的 `maintenanceFailure`，只读绑定原 session / execution / Worker / T，规范化 `admission` / `scope` / `archive-lock` / `replacement` / `verification` 阶段、固定子阶段及 `expired` / `revoked` / `changed` / `unverified` 授权状态。仅投影原 E2 的清理状态、退出事实与白名单失败原因，不复制异常消息、路径、凭据、permit 或任意额外字段；不新增协议权限或状态文件。
- **一致性、原作业与资源管理**：已完成失败的错误、后续 `status()` 与正常返回的 `stop()` 诊断一致，关闭结果返回独立副本，调用者无法改写缓存。原 E2 的 `workerExitVerified=true` 才报告原作业 `stopped`，其余保留 `unknown`；截止篡改和丢 ACK 的原清理结果持续 `unverified` / `unknown`，后续独立退出不反向补成功。资源释放异常时仍保留已取得的 E2 事实，同时会话清理未核实，原 `stop()` 拒绝不被隐藏；资源释放仍在途时明确 `pending`，只有释放完成才能报告会话清理 `closed`；已关闭的原描述符不会因诊断再次释放。首次终止原因（含 panic）不被覆盖；busy 或原交接终止中的额外 closing 拒绝不污染有效操作，重复查询/拒绝不新增 stop、重试、许可或重放。
- **跨进程接线与修改文件**：`scripts/native-product-c5-owner.cjs` 将原交接错误诊断、原终止结果及 `status()` 经既有私有 IPC 传回，清理拒绝时保留规范化错误与状态；`scripts/native-product-c5c6-real-check.cjs` 记录三者一致性。对应修改 `test/worker-product.test.cjs`、`test/worker-native-product.test.cjs`、`test/worker-handoff-contract.test.cjs`、`test/native-product-c5-owner.test.cjs`、`docs/WORKER_PRODUCT_CONTRACT.md` 及本计划。保留接手时全部 11 个文件的未提交成果，未 commit / push，未执行真实 unit、公网或长期配置操作。
- **集中实测（本机；`WPC-EV-02` / 维护前置条件）**：截止篡改与维护前同内容换锁首轮 **2/2 PASS，34.174s**；5 文件按影响范围串行回归 **19/19 PASS，194.462s**（C6 三套独立 owner 的错误/status/stop 一致性与实际原作业、正常交接接续、忙拒绝、panic 优先级、丢 ACK、非法锁/维护中换锁、专用执行器）；最终 3 文件定向复测 **11/11 PASS，36.361s**，补验原截止之后的诊断，以及实际关闭描述符后注入 EIO 时保留 E2 已停止事实、会话仍未核实且不补停。该注入的 fixture cleanup `EIO` 诊断为预期，描述符已实际关闭、原角色已退出，未静默吞掉错误。在最后的在途时序修复后，资源释放阶段只读快照专项 **1/1 PASS，16.804s**，确认原 E2 已结束而描述符仍在释放时只报 `pending`、不提前核实。`npm run --silent check` **PASS**，最后修改的 `src/worker-product.cjs` 单文件语法检查 **PASS**；各批日志分开保存，不合并宣称全仓通过。
- **证据、审计与临时目录**：原始 TAP、语法日志与接续前副本保留于 `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-2IBhsu/`。`git diff --check` **PASS**；P2 一致性审计 **28/29、ready=false**，唯一红项仍为未提交 `src/worker-product.cjs`；历史七文件归因工具仍报 `unattributed`，本批归因见本节，不更改历史登记或审计规则。只读临时盘点固定根 **12** 个（既有实机/批次证据加本批证据），两处 legacy 均 **0**、删除 **0**；本批 fixture 清理完成，底部审计与归因锚点逐字保留。
- **剩余问题与唯一下一步**：当前 owner API 诊断闭环已完成，正式本地入口的维护替换/客户端验收和 Native 未覆盖异常准入仍未完成；§1.9 的真实取证与未核实结果保持原样，本机通过不覆盖全仓 **1988/1991、RESULT: FAIL**。唯一下一步为顶部的 **Native 剩余准入缺口证据复核与决策收口**，不靠重复测试或扩建工具绕过产品/授权边界。

---

### 1.11 剩余准入证据复核与路线决策材料（2026-11-27，`M-P2-NATIVE-GAP-REVIEW-01`）

- **交付与源码事实纠正**：新增 `docs/NATIVE_ACCEPTANCE_REVIEW_2026-11-27.md`，按 C1–C6 / 异常 / 独立验收列出有限差距，标明已证实、预期安全拒绝、未覆盖与范围外承诺。只修改 `scripts/rollout-design-review.cjs` 的 GATES/现状文案、`scripts/entry-wiring-readiness-check.cjs` 的 gaps 文案及技术契约的过时引用/D2/D4 状态；未改变 `runRolloutReadinessCheck()`、任何 gate 判定、blocking、schema、决策字段或生产实现，接手时 12 个文件的改动保留。
- **复用证据与边界**：指定 C1–C4 `ntr-3ee77cb0d004` 只读独立复核 **19/19 verified**；单 unit absent-target 报告只读 **20/20 verified**，仍为 lab。C5/C6 两份报告的摘要与原 131/131 独立闭合记录一致；该独立复核只覆盖原进程/unit/cgroup/作业/配额，不能扩称全部语义验收。两份原报告仍 unverified，首轮错误断言不抹除；截止篡改 E2 不补成功，新诊断字段仍只有 §1.10 本机证据。每场景 <51s 不证明最坏失败收尾全部完成；不为 expired 标签重跑 T 后拒绝。
- **当前真正缺口**：身份/代次/调用者/组的部分真实负向证据、有限失败收尾与 C6 异常、C2 准入主体/判定设计及完整独立验收仍缺；retained/failed 等是否纳入必要矩阵须先审查能否满足硬边界，不擅自追加全部排列组合。owner session 尚无正式本地维护接线，现有 opt-in 为 `attachPrototypeBackend()`，不是将 `createNativeProduct()` 直接作为 Jobs backend。历史 F5 两项快照和全仓 **1988/1991、RESULT: FAIL** 保留，不构成 C2 准入结论。
- **集中验证与审计**：rollout-design / entry-wiring / p2-consistency 三文件串行回归 **47/47 PASS，28.680s，exit 0**；`npm run --silent check`、`git diff --check` **PASS**。只读入口检查仍有 **7 项 blocking**（W1/W2/W5/R1/R2/R5/R6），opt-in 已 wired 但未 selected。P2 审计 **28/29、ready=false**，唯一红项为原有未提交 `src/worker-product.cjs`；历史七文件归因仍 `unattributed`，不改判定/登记规则。证据与修改前副本目录 `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-Qh4tXu/`；固定根 **13** 个（含本批证据），legacy **0/0**、删除 **0**，本批 fixture 已清理。确认两个既有决策/预检函数、入口 gate 逻辑及底部锚点原文不变；本批不新增测试/验证工具，不做新的真实 unit、公网、长期配置或 Git 写操作。
- **唯一待裁定**：短期交付边界。推荐受限本地维护功能优先，但须明确批准在 Native 仍未完成时开发 D2 本地部分的例外；完整原生准入优先或保持冻结的范围、代价、风险与授权已在报告 §4 列明。用户裁定前不开始该例外开发；完整 Native、ROLLOUT/P3 和发布门禁保持。

---

### 1.12 受限本地 owner 维护入口（2026-11-27，`M-P2-LOCAL-OWNER-MAINTENANCE-01`）

- **已获授权与交付**：用户明确选择“选项 1 本地维护功能优先，批准局部开发例外”；不再把该选择列为待决策。新增 `src/worker-owner-maintenance.cjs` 与 `scripts/owner-maintenance.cjs`，仅由原进程内真实 session/registry 开启私有入口；`src/worker-product.cjs` 用 WeakMap 验证原对象，`src/worker-native-product.cjs` 新增默认 false 的 `localMaintenance`，显式启用后返回描述文件路径与关闭句柄，factory session 的 stop 也关闭入口。入口不创建/守护/接管 owner，不接远程 MCP，不选择普通 Jobs 后端或安装常驻配置。
- **完整本地功能与失败行为**：0700 原目录、0600 socket/描述文件、独立本地凭据绑定原 owner/session/execution/Worker/T；状态、原 ID 结果、ACK 交接及 stop/panic 均接到原 API。交接绑定预期 MCP runtime/epoch，保留原作业和单写归档；相同请求幂等，确认丢失只查询、不重发，busy/pending 不冒认 open，终止可抢占维护并保留首次原因。16 条交接记录之外保留一次终止槽，T 后拒绝新变更；原 E2 unknown/unverified 及维护诊断不补成功，停止未核实明确 failed、CLI exit 2。
- **工程问题解决**：实测 Node/libuv 关闭 Unix socket 会按旧路径删除同名替换文件，现改为持有独立绑定目录 FD、独占发布 socket，关闭仅删除原 inode/原内容，同名替换物保留并报告错误；关闭资源错误不静默。补测发现 terminal 代码投影过窄会丢失 `WORKER_SYSTEMD_UNVERIFIED`，已保留原固定 WORKER 诊断代码及 unknown 事实，无重发 stop。原 owner 仍负责最终清理；入口本身不延长 owner 存活，正式宿主接线留给唯一下一步。
- **文件与证据**：除上述实现，新增 `test/worker-owner-maintenance.test.cjs`，更新原生产品测试、`package.json` 语法登记、`docs/COMMANDS.md`、技术契约、决策报告及两项只读门槛说明；`rollout-design-review` 仅另记局部开发授权，不放开完整 ROLLOUT。接手时 15 个 dirty 文件的成果保留；其中不在本批范围的 7 个文件逐字核对未改。日志、修改前副本与汇总保留于 `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-GZGpIV/`。
- **集中实测**：新入口 **9/9 PASS，139.104s**（真实 Node/Unix HTTP/CLI/MCP/作业；manager/cgroup 替身），默认 native/product 与两类 handoff 契约 **6/6 PASS，55.445s**，rollout/entry/P2/temp 四文件 **53/53 PASS，21.562s**；`npm run --silent check`、`git diff --check` **PASS**。中间轮 **8/9** 的丢 ACK 投影失败报告保留，修复后取得最终 9/9，不合并冒称全仓通过。正常接续实测原 job 释放前仍运行、同 Worker/端口、旧新 MCP 不同、归档完整、计数严格 x；异常实测涵盖鉴权/身份/属性拒绝、幂等冲突/旧 epoch、满历史仍可终止、终止抢占、截止篡改、T 后拒绝、原 stop 丢 ACK 与替换文件保护。
- **审计、边界与剩余问题**：P2 **28/29、ready=false**，唯一红项仍为 `no-production-source-changes`，当前涉及 `src/worker-native-product.cjs`、`src/worker-product.cjs` 与新增维护模块；历史归因工具仍 `unattributed`（新增模块/worker-product 未纳入历史七文件登记），本批归因见本节，不改规则或擅自提交。入口 7 项 blocking 不变；原决策/只读预检函数、入口 gate 判定与底部锚点保持原样。固定根 **14** 个、legacy **0/0**、删除 **0**，本批 fixture 已清理。没有真实 unit、公网、长期配置或 Git 写操作，本机通过不替代 Native/发布验收；剩余宿主生命周期整合由顶部唯一下一步承接。

---

### 1.13 原 owner 宿主生命周期（2026-11-27，`M-P2-LOCAL-OWNER-HOST-01`）

- **实际交付**：新增 `src/worker-owner-host.cjs`，只托管原进程内登记的 session/registry，拒绝复刻/重复托管；`src/worker-native-product.cjs` 新增默认 false 的 `localOwnerHost`，必须搭配 `localMaintenance:true`。显式宿主交付路径、保活原入口，统一 CLI stop/panic、SIGTERM/SIGINT、原到期/撤权与关闭，完成后仅移除自己的信号监听器；不创建/发现/恢复 owner，不调用 `process.exit()`，不改默认启动或装配 Jobs backend。
- **完成语义与资源**：`src/worker-product.cjs` 增加冻结的原关闭通知 `completion`（resolve 不等于成功）；宿主 completion 等待原归档 FD、入口与操作记录收尾，仅全部核实时成功，否则以冻结 outcome 明确拒绝。原 E2 成功但 FD/入口关闭失败仍保留原退出事实，不补成功；本地记录在原 E2 结束后最多排空 1 秒，未完成记 unverified，不延长 T 或原生动作预算。宿主 `maintenance.close()` 等同完整 stop；普通维护入口仍默认非保活、close 只关入口。
- **关闭后可查询**：`src/worker-owner-maintenance.cjs` 独占发布 0600、最多 17 条/256 KiB 的终态记录，绑定原目录、offer/context、owner/session/execution/Worker/T，不存凭据、permit 或作业输出。同一描述文件路径在原 descriptor 已移除后提供离线 status/result，标明 `saved-owner-outcome`；原 owner 已退出也可读，不重放变更或绕过异常描述文件。`scripts/owner-maintenance.cjs` 在宿主整体 unverified 时 exit 2，包括查询历史成功交接。SIGKILL 等异常死亡不保证记录，缺失保持未知。
- **工程修复与验证**：集中轮 **21/23 PASS、2 FAIL，347.234s**（既有维护 **9/9** 均通过）；修复回执独占发布时 nlink/ctime 转换的只读竞争，以及失败操作尚在读取最终状态就提前公开 failed、导致下一请求被 busy 拒绝的问题。最终宿主完整用例分组 **7/7，101.200s** + **7/7，97.814s**，均 exit 0；覆盖原作业真实交接/归档、双信号/到期/撤权、FD 失败、排空超时、同名重要文件保护、完整 16 条历史、固定回执替换拒绝及 owner 子进程自然退出后的 CLI 查询。默认 native/product/两类交接语义 **6/6，40.874s**；rollout/entry/P2/temp **53/53，19.507s**；`npm run --silent check`、`git diff --check` 通过。中间失败日志保留，不冒称全仓或真实 systemd 验收通过。
- **文件与归因**：另新增 `test/worker-owner-host.test.cjs`、`test/fixtures/worker-owner-host-entry.cjs`，更新原生产品选项拒绝测试、`package.json` 语法登记、使用说明、契约 §5.7/D2、决策报告当前指针及两项门槛现状文案；不改 gate 判定。接手时 20 个 dirty 文件保留，其中本批范围外 8 个文件逐字未改。修改前副本、各轮 TAP、审计与汇总保留于 `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-lGBtrT/`；底部审计锚点原样保留。
- **剩余问题与边界**：P2 **28/29、ready=false**，唯一红项仍为 `no-production-source-changes`（当前四个 src 文件）；历史七文件归因工具仍 `unattributed`，本批归因见本节，不改规则或擅自提交。入口仍 7 项 blocking；固定根 **15** 个、legacy **0/0**、删除 **0**，本批 fixture 已清理。普通 Jobs/所有准入字段及原权限边界不变；仅本机进程/Unix socket/CLI/作业证据，manager/cgroup 为替身，无真实 unit、公网、长期配置或 Git 写操作。关闭后维护记录已有，原作业结果尚无独立只读通道，由顶部唯一下一步承接；日常启停接线、完整 Native/ROLLOUT、历史 F5/发布失败均保留。

---

### 1.14 关闭后原作业归档只读查询（2026-11-27，`M-P2-LOCAL-OWNER-RESULTS-01`）

- **交付**：`scripts/owner-maintenance.cjs --job <原描述文件绝对路径> <原jobId>` 在已验证的原宿主关闭后读取已有归档，支持可选 UTF-8 字节分页。确认结果带 `saved-job-archive` 和原 Worker runtime。未确认结果为 `JOB_INTERRUPTED`，不提供部分输出。过期或归属不匹配为 `JOB_NOT_FOUND`，授权失效或证据异常时拒绝。
- **实现**：`src/worker-owner-results.cjs` 复用归档格式、24 小时保留期和输出契约。检查原关闭回执、当前私有配置、原授权指纹及工作区根身份，返回前再次核对。原 T 经过后仍可在有效授权下读取归档。读取仅打开指定文件，已有写锁时拒绝查询，无归档初始化、写锁回收、清扫或作业重放。维护模块提供已验证的关闭范围，`src/config.cjs` 与 `src/job-archive.cjs` 提供现有的配置规范化及归档标识规则。
- **验证**：既有宿主测试和子进程 fixture 覆盖运行中拒绝查询、CLI 或 SIGTERM 收尾后真正退出、原 Worker 结果和多字节分页，以及 T 后读取、保留期、跨 Worker、撤权、无快照和归档异常。最终定向 **3/3 PASS，57.811s**。归档、配置、门禁、审计和临时目录 **68/68 PASS，29.816s**。语法及 diff 检查通过。
- **剩余事项**：P2 **28/29，ready=false**，七个未提交的 src 文件触发唯一红项 `no-production-source-changes`，历史归因工具仍报 `unattributed`。入口仍有 7 项阻塞。本机替身验证未覆盖真实 unit 或完整发布。固定根盘点 15 个，旧目录 0/0，删除 0。下一阶段推进顶部列出的显式日常 CLI 接线。

---

### 1.15 原 owner 日常 CLI 接线（2026-11-27，`M-P2-LOCAL-OWNER-CLI-01`）

- `scripts/lb owner-maintenance` 直接运行既有 CLI，传递参数、JSON 与退出码。调用者指定原描述文件绝对路径，交接和停止沿用原 ACK 与会话绑定校验。更新 `docs/COMMANDS.md`、`docs/WORKER_PRODUCT_CONTRACT.md` 和 `lb --help`。普通服务盘点仍由 `lb maintenance` 提供。
- 宿主定向 **2/2 PASS，37.038s**。测试从仓库外调用 `lb`，验证运行中状态、交接及 ACK 拒绝、缺失或相对路径拒绝、终止后用原请求 ID 查询，及 owner 进程退出后的作业归档分页和失败退出码。普通 `lb` 启停及入口门禁测试 **21/21 PASS**，使用本机替身。Bash 和 Node 语法检查及 diff 检查通过。
- 首轮综合回归 **43/45**。两项失败源于上一批更新计划顶部后漏列原准入字段。恢复该摘要的既有边界说明后，重跑受影响的 P2 审计测试 **24/24 PASS，25.781s**。只读实查 P2 **28/29，ready=false**，唯一红项为既有七个未提交的源文件。归因仍为 `unattributed`，入口仍有七项阻塞。临时目录盘点固定根 15、旧目录 0/0、删除 0。真实 Native 与完整发布仍待验收。

---

### 1.16 关闭后原作业索引（2026-11-27，`M-P2-LOCAL-OWNER-JOB-INDEX-01`）

- `scripts/lb owner-maintenance --jobs <原描述文件绝对路径>` 返回同一原 Worker 和工作区的 24 小时保留期内作业。按创建时间倒序，以 jobId 处理同时间戳。每项标明 `confirmed`、`interrupted` 或 `unverified`。索引仅返回元数据，作业输出由 `--job` 按需读取。
- `src/worker-owner-results.cjs` 与单条查询共用原关闭、当前授权、归属及归档校验。读取索引只打开候选元数据并检查日志文件属性。最多 200 个作业，扫描上限 800 个目录项及 64 MiB 候选元数据，超限拒绝。更新 `scripts/owner-maintenance.cjs` 的参数与帮助、命令说明、产品契约和既有宿主验收。
- 实际子进程退出后的端到端验收 **1/1 PASS**，覆盖运行中拒绝、原 T 后读取、时间排序、异主与过期过滤、中断和未核实记录、扫描上限、撤权及写锁拒绝。首轮失败来自测试对同时间戳排序的预期写反，修正后通过。归档、入口门禁与审计回归 **43/43 PASS**，语法和 diff 检查通过。
- P2 实查 **28/29**，唯一红项为既有七个未提交的源文件。历史归因仍为 `unattributed`，入口仍有七项阻塞。证据限本机进程与管理器替身。唯一下一步见顶部。

---

### 1.17 维护前原作业只读概览（2026-11-27，`M-P2-LOCAL-OWNER-ACTIVE-JOBS-01`）

- `scripts/lb owner-maintenance --active-jobs <原描述文件绝对路径>` 返回原 Worker 和当前 MCP runtime/epoch，以及至多四条 `jobId` 和 `running` 或 `stopping`。仅成功采样可以返回空列表。启动未确认、交接在途、撤权、到期、关闭或其他核验失败返回 `OWNER_ACTIVE_JOBS_UNVERIFIED` 和退出码 2。
- `src/worker-prototype.cjs` 在私有 RPC 直接读取内存队列，沿用授权校验，不打开归档或写入查询审计。 `src/worker-product.cjs` 固定原 Worker socket 并复核身份、工作区、原 T 和 MCP 代次。维护入口限制同一时间一个概览查询，失败不占用变更记录槽或终止配额，关闭回执不保存概览。更新 Node CLI、命令说明及产品契约。
- 宿主定向 **3/3 PASS**，验证空与运行快照、原作业跨交接、错误 Worker 身份、交接在途、撤权及关闭。Worker 原型、MCP、产品契约及门禁回归 **71/71 PASS**，涵盖私有 RPC 的认证、参数和成功读取期间无查询审计写入。语法和 diff 检查通过。
- P2 实查 **28/29**，八个未提交源文件触发唯一红项。历史归因仍为 `unattributed`，入口仍有七项阻塞。固定根盘点 15、旧目录 0/0、删除 0。证据限本机进程与管理器替身。唯一下一步见顶部。

---

### 1.18 本地维护连接时限与终止通道保护（2026-11-27，`M-P2-LOCAL-OWNER-CONTROL-BOUNDS-01`）

- `src/worker-owner-maintenance.cjs` 从接入即跟踪每条 socket，使用单调时钟限制接收和校验为 1 秒。每条连接只处理一个请求。未接纳的请求不占操作记录和配额，接纳后最多再等 1 秒传输响应。响应超时只关闭连接，原操作仍按原 ID 查询。关闭入口时销毁所有跟踪到的连接，包括没有收齐头部的连接。
- 状态共用一次在途读取，作业概览同一时间只接纳一次。定向验收覆盖四条不完整头部或正文连接持续分段传输后释放、未登记原请求、概览等待时仍能查状态和终止、同一原请求返回原结果和 manager 仅收到 controller/worker 各一次停止。首轮头部夹具提前断开，改为有效但未结束的头部后边界用例 **1/1 PASS**。丢 ACK 定向 **2/2 PASS**，宿主与退出后查询 **2/2 PASS**，入口门槛与审计回归 **36/36 PASS**。语法和 diff 检查通过。
- 更新命令说明与产品契约。P2 实查 **28/29**，唯一红项为八个未提交的源文件。历史归因仍为 `unattributed`，入口仍有七项阻塞。固定根盘点 15、旧目录 0/0、删除 0。证据限本机进程和管理器替身。唯一下一步见顶部。

---

### 1.19 关闭后回执的持久化确认（2026-11-27，`M-P2-LOCAL-OWNER-RECEIPT-DURABILITY-01`）

- `src/worker-owner-maintenance.cjs` 通过固定的原目录句柄写入并刷盘临时文件，再独占链接正式名称。目录刷盘前保持双链接，查询端不接受。刷盘成功且复核原目录和文件身份后移除临时链接。刷盘失败时保留双链接及原 E2 退出事实，拒绝宿主 completion，保持不可查询。发布前只清理已核对的自有临时文件，同名替换物保留。正式文件名已刷盘，突然断电后临时链接的移除持久性尚未实机验证。
- `test/worker-owner-host.test.cjs` 中，正常发布、部分写入失败、目录刷盘失败、刷盘期间同名替换四个场景全部通过（含父项 **5/5**）。首轮注入同时影响了原 E2 的目录刷盘，修正注入范围后，部分轻量夹具仍在进入回执流程前发生启动失败，最终使用原生管理器替身串行验收。既有回执容量、同名文件保护及 owner 退出后的 CLI 查询回归 **5/5 PASS**。门槛与审计 **36/36 PASS**，语法和 diff 检查通过。
- 更新命令说明及产品契约。P2 实查 **28/29**，唯一红项为八个未提交的源文件。历史归因仍为 `unattributed`，入口仍有七项阻塞。证据限本机进程和管理器替身。唯一下一步见顶部。

---

### 1.20 关闭故障分阶段诊断（2026-11-27，`M-P2-LOCAL-OWNER-CLOSE-DIAGNOSTICS-01`）

- `src/worker-owner-maintenance.cjs` 单独记录原 E2 的 `terminalCleanupVerified`，并按固定次序列出 `e2`、`session-resources`、`operation-results`、`control-cleanup`。回执发布失败时，进程内报告追加 `receipt-publication` 与 `receiptPublished=false`，保留此前阶段和原退出事实。离线读取校验阶段与结果一致，兼容缺少新增字段的旧回执。
- 宿主模式的 stop 在回执可核实前对客户端保持 `pending`，内部停止操作仍按原过程收尾。CLI 只凭同一请求 ID 的回执报告关闭终态，发布失败时保留原 ID 并返回未知。普通非宿主入口仍返回原 E2 操作结果。
- 宿主定向 **13/13 PASS**，包括 E2 丢确认、资源释放、操作记录排空、入口替换、部分写入及目录刷盘故障、旧回执兼容和不一致字段拒绝。目录刷盘失败用例验证 CLI exit 2，且进程内报告保留其余各阶段成功事实。门禁和审计 **36/36 PASS**，语法和 diff 检查通过。更新命令说明及技术契约。
- P2 实查 **28/29**，唯一红项为八个未提交的源文件。历史归因仍为 `unattributed`，入口仍有七项阻塞。证据限本机进程和管理器替身。唯一下一步见顶部。

---

### 1.21 本地维护 CLI 查询等待时限收口（2026-11-27，`M-P2-LOCAL-OWNER-RESULT-WAIT-01`）

- 正值 `--wait-ms` 共用一次单调截止。 `scripts/owner-maintenance.cjs` 和 `src/worker-owner-maintenance.cjs` 约束描述文件验证、初次请求、轮询间隔、HTTP 读取和离线回执回退。验证超时后完成的后台读取不能补发变更。丢确认后的自动等待仅查询同一 ID。到期附 `waitTimedOut=true`，保留已核实的 `pending` 或未知和原请求 ID。默认 0 只提交一次，无自动轮询。
- 定向 **4 个用例通过**，覆盖慢结果响应、描述文件验证延迟、丢确认后仅查原 ID、owner 退出后的回执等待与随后正常读取。首轮轻量夹具启动失败，改用原生替身后纠正测试对夹具字段的假设，以 MCP 代次和原请求 ID 核验未重放。门槛与审计回归 **36/36 PASS**，语法和 diff 检查通过。更新命令说明及产品契约。
- P2 实查 **28/29**，唯一红项为八个未提交的源文件。历史归因仍为 `unattributed`，入口仍有七项阻塞。固定根盘点 15、旧目录 0/0、删除 0。证据限本机进程与管理器替身。唯一下一步见顶部。

---

### 1.22 独立等待既有维护结果（2026-11-27，`M-P2-LOCAL-OWNER-RESUME-RESULT-01`）

- `scripts/owner-maintenance.cjs` 的 `--result` 接受可选 `--wait-ms 0..51000`。正值复用单调截止并且仅查询原请求，省略或设为 0 保留单次查询。已核实记录中无此请求时立即拒绝，附原 ID。等待超时时保留已核实的 pending，尚无确认时返回 unknown。
- `src/worker-owner-maintenance.cjs` 在 socket 已关闭、描述文件尚未移除时，仅等待已经核实的原描述文件及其 inode，随后读取同一关闭回执。描述文件在 stat 和 open 之间消失时重新核验回执。替换或不可信描述文件拒绝。显式只读等待使用所给截止，普通单次回执切换仍使用原有短窗口。
- 最终定向 **4/4 PASS**，覆盖活跃 pending 到期、重新启动 CLI 在入口关闭中间态等待、描述文件移除竞争、超过原 1.5 秒窗口后取得回执、未知 ID 及参数拒绝。首轮暴露描述文件检查与打开之间的删除竞争，修复后复测通过。入口门禁与审计 **36/36 PASS**，语法与 diff 检查通过。定向日志见 `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-UTClWa/resume.tap`。
- P2 实查 **28/29**，唯一红项为八个未提交的源文件。历史归因仍为 `unattributed`，入口仍有七项阻塞。证据限本机进程和管理器替身。唯一下一步见顶部。

---

### 1.23 本地维护只读查询失败诊断（2026-11-27，`M-P2-LOCAL-OWNER-READ-DIAGNOSTICS-01`）

- `src/worker-owner-maintenance.cjs` 为读取错误记录固定的阶段 descriptor、receipt、connection、binding、wait，原因白名单为 unavailable、unverified、failed、expired。 `scripts/owner-maintenance.cjs` 在状态和原请求读取失败时输出 `readDiagnostic`，原 ID 与 unknown 及退出码 2 保留。pending 等待到期也附 wait/expired。只投影白名单，不输出原始异常消息、路径或凭据。
- 定向 **3 个用例通过**，覆盖描述文件权限、响应绑定、连接故障、回执缺失，以及等待到期与关闭交界后的独立查询。首轮连接故障被离线回退归为回执核验失败，现复核同一原入口仍存在时保留 connection/failed。门禁与审计 **36/36 PASS**，语法和 diff 检查通过。更新命令说明和技术契约。
- P2 实查 **28/29**，唯一红项为八个未提交的源文件。历史归因仍为 `unattributed`，入口仍有七项阻塞。证据限本机进程和管理器替身。唯一下一步见顶部。

---

### 1.24 受限本地维护集成验收（2026-11-28，`M-P2-LOCAL-OWNER-INTEGRATION-01`）

- 扩展现有 `test/worker-owner-host.test.cjs`。从显式原宿主装配开始，以 CLI 查询在途作业并提交交接，独立按原 ID 等待结果，验证同一作业接续且脚本只运行一次，关闭后从索引和日志恢复原作业。子进程用例验证 CLI 和 SIGTERM 关闭后 owner 退出，仍可读取回执和归档。
- `src/worker-owner-maintenance.cjs` 修复在线状态响应到达后原入口已关闭的竞争。客户端复核路径并核实同一关闭回执后，返回该回执的已保存状态。通过暂停在线状态复核并完整关闭宿主的定向测试验证。
- 宿主、维护控制、作业归档及跨进程归档串行 **41/41 PASS**。关闭交界修正后完整流程定向 **1/1 PASS**。入口门禁与 P2 规则回归 **36/36 PASS**，语法与 diff 检查通过。P2 实查 **28/29**，唯一红项为八个未提交的源文件，历史归因仍为 `unattributed`，入口仍有七项阻塞。日志和审计结果见 `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-KAmXzx/`。证据限本机进程和管理器替身。
- 日常使用的剩余缺口是启动装配。`lb owner-maintenance` 要求已有原宿主提供私有描述文件，`lb start` 的显式 Worker 后端仍走独立的原型挂接。正式原生宿主目前由调用方在进程内装配。下一批先补独立的私有前台启动接线。

### 1.25 私有前台启动接线（2026-11-29，`M-P2-LOCAL-OWNER-FOREGROUND-START-01`）

- 新增 `scripts/owner-start.cjs`，显式接收工作区 ID、新私有状态目录、预构建 READY 目录与真实运行确认。校验 0700 目录、0600 单链接配置、Unix socket 长度和 READY 产物，从原配置读取绝对截止及授权指纹。新目录须仅有 `prototype.json`，旧会话证据保留。
- 接入原生工厂及原宿主。就绪输出可交给维护 CLI 的描述文件路径。启动过程中收到信号会跳过就绪输出，取得原会话后等待原宿主收尾。运行中信号和维护 stop 走原终止路径。启动失败和收尾未核实以退出码 2 报告，确认关闭后退出码为 0。更新命令说明、产品契约及语法检查入口。
- 替身管理器前台定向 **6/6 PASS**，覆盖参数确认、授权与私有状态拒绝、启动失败、就绪输出失败、CLI 和 SIGTERM 收尾、启动中 SIGINT。子进程退出后仍可按原描述文件查回执和作业。原生工厂原路径回归 **2/2 PASS**，入口、P2、ROLLOUT 与临时目录规则回归 **53/53 PASS**。`npm run check` 和 `git diff --check` 通过。
- P2 实查 **28/29**，既有八个未提交源文件触发唯一红项，历史归因仍为 `unattributed`，入口仍有七项阻塞。真实 unit 取证见顶部。

### 1.26 私有前台入口隔离真实 unit 验收（2026-11-29，`M-P2-LOCAL-OWNER-FOREGROUND-REAL-01`）

- 按本次授权，在本机 systemd 245 的用户管理器中使用一次性私有工作区。首轮只读预检 **7/7**，前台就绪并可查询在线状态。验收脚本误以为 guard 应在就绪时为 `active`，因此提前按 SIGTERM 收尾。前台退出码 0，三个临时 unit 已回收，维护 CLI stop 未执行。原报告保留为 `unverified`。
- 对照 E2 源码和首轮 journal，确认 guard 在前台就绪时处于 `activating/start`，原终止流程才发出并核验 READY。在首轮 unit 全部回收后，按原契约以新目录定向续跑一次。预检 **7/7**，**17.155 秒**交付描述文件，在线状态为 `open`。维护 CLI 以一个原请求 ID 提交一次 stop 并返回 `complete`，前台正常退出，整轮 **21.841 秒**。
- 独立复核三个 unit 均为 `not-found`，原 systemd-v1 控制组路径均已撤销。前台 owner、MCP 子进程和三个原角色共五个进程身份均已结束。三个业务 unit 的前后快照一致。维护描述文件已移除，原路径的 `--status` 和 `--result` 均返回 `saved-owner-outcome`，原请求 ID 和原期限一致。
- 原报告位于 `/home/cat/.local/share/localbridge-test/tmp/.lb-ns-nS5q2I/report.json`，通过报告位于 `/home/cat/.local/share/localbridge-test/tmp/.lb-ns-ReNoBo/report.json`。本批验收覆盖独立前台的真实启动与关闭。准入判定及剩余异常范围见顶部。
- `npm run check` 与 `git diff --check` 通过。P2 实查 **28/29**，既有八个未提交源文件触发唯一红项，历史归因仍为 `unattributed`，入口仍有七项阻塞。

### 1.27 原生准入设计与最小异常验收范围（2026-11-29，`M-P2-NATIVE-ADMISSION-DESIGN-01`）

- 在 [原生验收复核 §5](docs/NATIVE_ACCEPTANCE_REVIEW_2026-11-27.md#5-原生准入判定与最小异常验收范围2026-11-29) 确定三个判定及责任。原 owner 在首次开放 MCP 前核对原三角色，guard 此时处于 `activating/start`。原终止流程在 claim/lease 发布后，另行核对 manager 接受 READY。项目 owner 根据独立复核和必要的 C1–C6 证据裁定产品准入。
- 最小矩阵保留代次、调用者、组、READY 和有界终止的拒绝断言。优先真实异常候选为原 controller 单次实际提交后受控丢 ACK，待单独授权。真实同名换代、持久残留和 retained/failed 仍按证据可得性记录，保留未覆盖项。设计明确启动与 E2 的各自时钟边界、原配额和失败冻结。
- 只读复核 C1–C4 正向 **19/19**、单 unit absent-target **20/20**，C5/C6 原报告摘要与先前独立闭合 **131/131** 一致。独立前台实机结论沿用 §1.26。本批改动为设计及计划文档。`npm run check`、`git diff --check` 通过。P2 审计 **28/29**，唯一红项为既有未提交源码，入口仍有七项阻塞。

### 1.28 首次开放前的原生实时核验（2026-11-29，`M-P2-NATIVE-PREOPEN-VERIFY-01`）

- `src/worker-terminal.cjs` 用原 E2 offer、执行对象及许可绑定的原生 driver，依次核验 Worker、controller 和 guard。前两者须为 `active/running`，guard 须为 `activating/start`。核验前后复查原执行仍待命。
- `src/worker-product.cjs` 在 controller 已准备、尚未首次开放时执行核验，再检查完整授权。查询受原生装配预算、开放预算及 T 约束。失败沿用原终止权限收尾，`scripts/owner-start.cjs` 投影 `pre-open` 和固定原因。产品契约和准入复核记录同步。
- 本机前台及原生产品集中定向 **8/9**。撤权用例原断言假定 controller 保持 prepared 且 Worker 一定需要 stop。修正断言以覆盖 watchdog 先关闭或 Worker 已退出的次序，受影响用例定向 **1/1 PASS**。最终六项拒绝用例覆盖代次、调用方与角色控制组、guard 阶段、授权及预算。正常前台启停和 E2 等待 READY 用例通过。systemd driver **67/67**、实验组合兼容 **2/2**、`npm run check` 与 `git diff --check` 通过。
- P2 实查 **28/29**，唯一红项为九个未提交源文件，历史归因仍为 `unattributed`，入口仍有七项阻塞。新增核验的证据限管理器替身。真实丢 ACK 取证的范围见顶部。

### 1.29 原 controller stop 提交后丢 ACK 的隔离实机验收（2026-11-29，`M-P2-NATIVE-STOP-ACK-REAL-01`）

- 只读预检 **7/7**。RK3588 用户级 systemd 仅运行本次三个 UUID transient unit。使用现有前台管理器注入点，真实查询和内核读正常传递。**19.445 秒**交付描述文件，维护状态为 `open`。Worker、controller 为 `active/running`，guard 为 `activating/start`。
- 现有维护 CLI 提交一个 stop 请求，原 controller 的 `systemctl --user --no-block stop` 执行一次并返回 0，随后仅对 E2 模拟回复丢失。Worker/guard 的 manager stop 均为零。E2 记录 `controller` 阶段 `WORKER_SYSTEMD_STOP_UNCERTAIN`、`status=unknown`，保留原 claim/lease，未生成核实关闭记录。维护 CLI 与前台均以退出码 2 报告未核实。原描述文件路径和原请求 ID 仍可查保存结果，唯一未核实阶段为 `e2`。
- **41.805 秒**内独立确认三个 unit 均 `not-found`，对应控制组均已撤销，原 owner、MCP 和三角色的五个进程身份均已退出。三个业务 unit 前后快照一致。负向验收通过，原 E2 结果保留未核实。
- 取证报告与命令记录位于 `/home/cat/.local/share/localbridge-test/tmp/.lb-ns-Wr50Sj/`。`npm run check` 与 `git diff --check` 通过。P2 实查 **28/29**，唯一红项为九个既有未提交源文件，历史归因为 `unattributed`，入口仍有七项阻塞。

### 1.30 分级证据标准裁定（2026-11-29，`M-P2-NATIVE-ADMISSION-SCOPE-DECISION-01`）

- 用户明确选择方案 2。[原生验收复核 §5](docs/NATIVE_ACCEPTANCE_REVIEW_2026-11-27.md) 登记三类分支各自的替身断言、实机对应证据和未覆盖状态。现有实机报告观察到原代次及控制组最终回收，丢 ACK 的原 E2 结果仍为 `unknown`。
- 真实同名换代、持续至轮询截止的真实残留、真实 retained/failed 终态均标为未覆盖。裁定适用于证据进入独立审查，准入及发布结论保留既有门禁。
- 对照两份原实机报告，换代、残留组及回收分支定向测试 **10/10 PASS**（含子用例）。`npm run check`、`git diff --check` 通过。P2 实查 **28/29**，唯一红项为既有未提交源码，入口仍有七项阻塞。

### 1.31 C1–C6 分级证据独立审查（2026-11-29，`M-P2-NATIVE-ADMISSION-INDEPENDENT-REVIEW-01`）

- [原生验收复核 §6](docs/NATIVE_ACCEPTANCE_REVIEW_2026-11-27.md) 逐项记录身份归属、终止 READY、组空与退出、owner 失效和真实维护交接的支持证据及限制。只读复核三角色正向 **19/19**、单 unit 缺失目标 **20/20（lab）**。对照原前台报告、丢 ACK 原动作记录及 claim/lease，C5/C6 报告摘要与既有 **131/131** 资源和配额复核一致。
- 审查建议接受已证实的受限能力，保留未观察的真实同名换代、持久残留和 retained/failed，以及丢 ACK、截止篡改的原 E2 未核实。产品验收及 C2 准入各待裁定。生产代码及门禁沿用审查前版本。
- `npm run check`、`git diff --check` 通过。P2 实查 **28/29**，唯一红项为既有未提交源码，入口仍有七项阻塞。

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
- **阶段 B（Native 生命周期剩余闭环）**：`M-P2-NATIVE-STABILITY-01` 已按裁定有条件收口。C5/C6 指定取证、D2 独立前台启停、首次开放前核验、原 controller 丢 ACK 实机负向验收及 C1–C6 分级证据审查已完成。受限能力的验收结论待项目 owner 裁定。完整 Native 和截止篡改 E2 未核实保留。
- **阶段 C（Worker 对比测试）**：第三轮网页验收与 G2 已归档，F5 核心结果通过，保留两项步骤证据缺口；后续只补缺失证据，不默认重跑整轮。
- **阶段 D（发布收口 / ROLLOUT / P3）**：`AUTO-RESULT` 已刷新，串行全仓仍 FAIL。D2 已获本地局部开发例外，显式原 owner 日常维护入口已交付，普通服务与原生产品的启停整合、双隧道及完整客户端验收仍缺；不从本机代码通过推导新的真实 unit/公网授权或完整 ROLLOUT。发布前解决/裁定剩余失败、按 `RELEASE_CHECKLIST.md` 复核；D6 公开仍须用户单独点名。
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
