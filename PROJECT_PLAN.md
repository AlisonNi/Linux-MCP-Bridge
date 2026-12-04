# LocalBridge Native Worker 产品化开发计划

**2026-12-04 当前：P0 完成，P1 的 C1–C6 已按限定证据等级验收（§3.12），P2–P3 本机交付与隔离真机代表性取证已完成（§4.4–5.3），P4 已完成官方 SDK 和 ChatGPT 网页 EV-01／EV-02／EV-03 验收（§6.1、§6.2.7）。P5 修复后本板完整串行回归 2172 通过、6 失败、1 跳过，发布验证未通过，业务已恢复（§6.3.9）。** 普通 Jobs 为默认，正式应用现有 Worker opt-in 为 Prototype。Native 仍待 `M-P2-NATIVE-01` 产品准入，当前隔离证据不构成 C2 准入结论。按 owner 指示，本轮跳过 Gemini 网页测试，当前网页证据覆盖 ChatGPT。Codex / Antigravity 跨主机为独立的私有接入场景。owner 已将 GitHub 仓库设为公开，npm `private: true` 为包发布配置。`admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false`、`allowStop=false` 与 51 秒绝对安全窗口继续按现有约束执行。历史编号与证据等级保留。

## 1. 产品目标与范围

首轮 P4 隔离回环窗口的原停机结果为 `unverified`（§6.2.3）。后续隔离公网窗口完成 ChatGPT 网页 EV-01／EV-02／EV-03，并核实停机和路由撤销（§6.2.7）。

LocalBridge 部署在目标 Linux 主机上，通过标准 MCP 提供该主机的项目源码、编译测试、Linux 观察和获授权硬件能力。客户端可运行在不同设备上。保留 Coding、Linux 观察与构建、RK3588 硬件三条能力线的既有权限。历史客户端实验按各自证据范围追溯。Arena 已退出产品目标、后续里程碑和验收门槛。

- **场景 A · 云端网页访问开发板 A**。ChatGPT / Gemini 网页经公网 HTTPS Streamable HTTP 访问 A 上的 LocalBridge。优先复用 Cloudflare Quick / Named Tunnel 或 Tailscale Funnel，以及普通 Jobs 已有的网页接入基础、工作区 Token 和工具接口。Native 的真实网页验收另行取证。
- **场景 B · 开发板 A 上的客户端访问主机 B**。Codex / Antigravity 经 Tailscale 私网与 Serve、VPN 或 SSH 转发访问 B 上的 LocalBridge，实际执行在 B。Tailscale Serve 用于私有访问，Funnel 用于公网访问。该场景单独安排跨主机实测和支持范围。
- **三层边界**。通用网络接入层负责连通目标主机和 HTTPS 暴露面。MCP 层统一 Streamable HTTP、工具、Schema、工作区身份与 Token、权限、审计、作业提交和查询。执行层以普通 Jobs 为默认后端，Native systemd Worker 作为显式 opt-in 的可选命令后端，沿用原三角色、owner 授权与生命周期。
- **架构裁定（2026-12-02）**。OpenAI Secure MCP Tunnel 的相关提交仅保留历史状态，退出主线开发、集成和验收范围。ChatGPT 接入和 Native 准入均无此门槛。Gemini OAuth 2.1 / DCR 按实际客户端约束单独评估，默认无此开发任务。

| 产品状态 | 判定 |
|---|---|
| 实验性 Worker（当前） | 已有 Prototype 显式回环接入与 Native 隔离组合。两者各按其身份、路径和试验范围报告 |
| 生产级可选 Native（本计划目标） | 达成 §2–§6 的产品、运维和证据门槛，owner 单独批准私有应用入口准入。在已核实的传输和客户端范围内发布支持声明 |
| 默认 Native（后续独立决策） | 长期稳定性评估应覆盖重复启停和交接、故障恢复查询、资源残留、普通 Jobs 回归及运维成本。切换默认值另行裁定 |

公网、Cloudflare Quick/Named、Tailscale Funnel、开机自启、linger、生产持久 unit、新增真实硬件操作及发布均独立授权。核心 Native 生命周期和私有应用集成先行。平台确需远端可达时，先审查私有链路；若需公网，另立部署阶段，按现有公网拒绝机制和发布清单单独评审。owner 已将 GitHub 仓库设为公开。npm `private: true` 独立控制 npm 包发布。参见 [架构](ARCHITECTURE.md)、[Worker 产品契约](docs/WORKER_PRODUCT_CONTRACT.md)、[服务运维](docs/BRIDGE_SERVICE.md) 和 [发布清单](docs/RELEASE_CHECKLIST.md)。

## 2. P0 · 源码、分支与证据基线

- **源码基准**。接手时为 `release-prep@fb9ae916a8226e0694acd79c5df3126c1dc6f0ce`，跟踪 `origin/release-prep`，普通 Git 状态干净。只读 SSH 查询已配置的 `AlisonNi/Linux-Bridge-RK3588` 和指定的 `AlisonNi/Linux-MCP-Bridge`，两者均返回 `main=b40161948fd20048ae2bbc861348f0cb307c90cf` 与同一 `release-prep`。本地相对该 main 领先 3、落后 0，包含 `scripts/lb` 可移植性/发现、`server.cjs` 和工具输入上限、依赖及发布回归调整。HTTPS 未获访问，源码比较采用 SSH 已核实的 SHA 和本地对象。本轮并行工作先在 `src/server.cjs`、`test/release-prep.test.cjs` 出现未提交改动，随后提交为 `774364be9dd7cf798ba7821e1ce09527eed1a89e` 并快进至 `main`。该提交将 HTTP 请求认证移到 JSON 解析前并增加回归，Native 注入结构相同。收尾时 `main` 与两种 SSH 地址查询的远端 `main`、`release-prep` 均同 SHA，本地相对远端 main 为 0/0，普通 Git 状态干净。本轮计划修订只读取 Git。
- **文件基准**。`docs/PROJECT_PLAN.md` 存在、未跟踪，被 [`.gitignore`](.gitignore) 第 34 行 `docs/` 忽略。根目录计划已在 `918a934d5002015b160462c51c5f4ad97f50c913` 的文档重整中从 Git 移除，本机不存在根副本。以本地计划、源码和原始证据为准。文档路径迁移对审计的影响见 §7。
- **现有 MCP 基线**。普通 Jobs 在 [server](src/server.cjs) 进程内运行，按工作区、根目录和凭据控制原作业访问，已有跨 MCP 会话查询与可选私有归档。16 项 Coding 工具契约由 [目录夹具](test/fixtures/coding-main-catalog.json) 和 [工具回归](test/mcp-feedback.test.cjs) 固定。继续兼容 `run_command`、`get_command_output`、`list_commands`、`cancel_command`、`connection_info` 及其中的 `commandRecovery`。
- **现有证据分级**。本机包括真实 Node/私有 IPC、模拟 manager 或 cgroup；lab 为隔离或替代角色的真实 systemd；产品组合为真实 systemd 上的实际生产模块装配；应用和客户端实测还须核实实际选中的入口、后端和传输。每条记录保留源码 SHA/sourceId、平台、动作与配额、原始结果、独立复核及剩余缺口。单元、集成、真实 systemd、真实客户端证据分别记账。

| 组件或里程碑 | 当前实现和证据 | 待交付 |
|---|---|---|
| 普通 Jobs | `jobs.cjs`、`job-archive.cjs`、`server.cjs` 已提供沙箱、作业状态、取消、撤权看门狗和归档。2026-11-30 ChatGPT 网页普通 Jobs 实测 0 FAIL，另有 ARM64/x86_64 核心矩阵 | 双后端回归持续核对工具目录、错误语义与其他能力路由 |
| Prototype / `M-P2-PRODUCT-03` | 本机产品组合实验已完成。正式入口的 `resolveWorkerBackend()` 调用 `attachPrototypeBackend()`，回环限定、显式确认、失败拒绝。网页 Prototype 历史 **29 PASS / 6 REFUSED / 0 FAIL**；后补 G2 隔离通过，F5 原 jobId、完成及执行一次成立，缺交接前 MCP 身份与交接后释放前 running 快照 | 复用其 Jobs 客户端、维护和回复契约；网页结果仅计对应旧后端 |
| Native / `M-P2-NATIVE-01` | `worker-native-startup`、`worker-native-startup-abort`、`worker-native-product-scope`、`worker-native-product` 已组装启动、授权移交、原 E2 与 standby 核验。 `worker-systemd`、`worker-instances`、`worker-launch` 提供角色/代次/组约束，`worker-terminal` 与 `worker-terminal-review` 提供一次性终止及证据复核。实机 C1–C6 的边界见 §3 | 关闭剩余生命周期分支、提交有限实机缺口裁定与独立准入材料 |
| 受限本机 owner / D2 局部例外 | `worker-product`、`worker-product-controller`、`worker-owner-host`、`worker-owner-maintenance`、`worker-owner-results` 已有同 owner 的状态/维护/stop/panic/完成通知和关闭后只读归档查询。`owner-start.cjs`、`owner-maintenance.cjs` 提供受限工具 | 正常 `lb` 生命周期尚未选择 Native。现有 `lb owner-maintenance` 对接受限控制，`lb maintenance` 仍为盘点 |
| 应用 / `M-P2-ROLLOUT-01` | `scripts/lb → bridge.cjs → server.cjs` 已接 Prototype。 `createApp()` 对注入后端硬校验 `isPrototypeBackend()`。 `createNativeProduct().start()` 返回原 owner 产品会话，含 `status/handoff/stop`，其 controller 可启动私有 MCP 子进程 | Jobs-compatible 适配、应用所有权和健康/关闭契约、真实主流客户端矩阵及单独产品裁定 |

P0 只读验收以本表、§3 逐项证据和 §7 实测记录为交付。无新增单元或集成场景，无新增实机或客户端操作。原档缺失、校验不符和无法复验均保留原等级并标明来源。后续源码/测试开发、实机和外部账户操作分别授权。历史编号与证据入口见 [Native 独立审查](docs/NATIVE_ACCEPTANCE_REVIEW_2026-11-27.md)、[N2/N3/N5](docs/project_plan_backup.md#m-p2-native-01-验收范围重评2026-11-11)、[Prototype 报告](docs/CHATGPT_MCP_WORKER_OPTIN_REPORT.md) 和 [普通 Jobs 网页报告](docs/CHATGPT_MCP_BASELINE_REPORT_ROUND2.md)。

## 3. P1 · Native 生命周期与异常闭合 · M-P2-NATIVE-01

### 3.1 现有结论和剩余验收

| 契约 | 可沿用证据 | 下一批验证与通过条件 |
|---|---|---|
| C1 角色身份 | 两份三角色产品组合各 **19/19** 覆盖正向绑定及相关终止事实。首次开放前已核实 Worker/controller `active/running`、notify guard `activating/start`。换代、调用者错配、错误归组的拒绝有本机证据 | 固定原 owner、工作区/根及配置身份、UID/boot ID、PID/启动时刻、InvocationID、ControlGroup 和 generation；开放、交接、每次动作及收尾各自重查。补查首次开放与终止间的漂移、未知调用者和同名换代。`generation-confusion` 保留旧记录、冻结且对替代对象零动作。manager 停止接口缺少按 InvocationID 原子比较停止，独立评审读写间隔与 UUID 单次策略的剩余风险 |
| C2 READY | guard 原 READY + manager 独立接受已真实观察。未接受时零 stop 有本机证据 | 区分 standby 开放、E2 的 `active/running` 与产品准入。先提交原 claim/lease，再绑定 READY/有效的单调时间戳，核对原 guard 与两次一致的 manager 快照；拒绝路径维持零次 stop。产品准入由 P5 单独裁定，既有运行/取证 schema 的 false 保留 |
| C3 正常及失败终止 | 正常 E2 已见原 controller→worker→guard 退出和组回收。单 unit 目标已消失 **20/20（lab）**，覆盖无 stop、冻结和幂等；本机有持续残留和 v1/v2 递归观察 | 覆盖主 PID 已死但原组/子组仍有成员、读权限失效、阻塞/超时和非正常退出。仅在原身份退出和原组递归为空可独立核实时确认闭合。持续残留、不可读、结果落盘或归档锁释放不明时返回未核实，保留原 lease/证据；组不空时不 retire controller、不转停 Worker |
| C4 原生动作与独立退出 | 正常动作与原 PID/cgroup 退出已配对。受控丢 ACK 实机为真实 controller stop 成功返回后模拟回复丢失，controller 动作一次、Worker/guard manager stop 零次；41.805 秒内独立观察原资源退出，原 E2 为 `unknown` | 维持一次提交与相同操作查询。覆盖丢启动登记/提交 ACK、丢终止 ACK、延迟 ACK、无 READY、观测失败。对 `unit-retained`、`ActiveState=failed` 记录原代次和两次 manager 快照，结合内核递归组及 PID；这两类实机现象仍未覆盖。保留原 E2 的结果和随后物理观察两份状态 |
| C5 owner 失效、撤权与截止 | `real-run.json` / `real-continuation.json` 原样为 `unverified`。真实 owner 死亡、撤权、原 T 后拒绝、无新许可与无自动重放已有指定范围证据；原 T 后样例的终止原因是 `stop`，`originalExpiryTerminationVerified=false` | 验证应用拒绝 T 后新变更及撤权中的提交/在途作业，观察原运行与清理。覆盖正常本机自动到期和端到端入口状态；真实运行如先被现有 RuntimeMax 收尾，分别记录实际原因与 T 后拒绝。沿用既有裁定范围，无需为改变历史原因标签重跑 |
| C6 显式交接、归档及零重放 | 实机 EV-02 保持原 Worker、jobId、授权、T、归档锁、端口，MCP 子进程身份变化，原执行计数 `x`。`controllerUnitReplaced=false`。写撤权、截止篡改、同内容换锁均有拒绝证据 | 按 WPC-HO-P1–P10 核对 busy/closing、排空失败、端口占用、身份/锁/权限漂移和交接 ACK 丢失；有界失败及同请求只读对账。**截止篡改原 E2 仍为 `unverified`，`terminalCleanupVerified=false`**；原 `WORKER_TERMINAL_SCOPE_CHANGED` 安全拒绝和随后独立观察并列。保留原记录，禁止恢复已篡改配置后补发、补成功或延长 T |

C5/C6 独立 **131/131** 是 8 套、24 unit 的资源、原作业、计数与动作配额闭合。其断言与 C1–C4 独立复算、丢 ACK 场景和历史 lab 各自保留。历史 M3 合成角色观察过短时残留、旧 binding 拒绝与失败后快速回收，证据等级为 lab，实际生产三角色的并发换代、持续残留和 retained/failed 另计。既有分级裁定允许将替身与实机组合一并提交审查，真实同名换代、持续残留至轮询截止及 retained/failed 仍按未观察记载。C1–C6 各条必须交代证据范围，受限验收与正式 C2 产品准入分别裁定。参见 [2026-11-29 独立复核 §5–6](docs/NATIVE_ACCEPTANCE_REVIEW_2026-11-27.md)。

### 3.2 开发批次与安全门

1. 确认最小矩阵。用现有 `worker-native-startup*`、`worker-native-product*`、`worker-systemd*`、`worker-terminal*`、`worker-owner*`、`worker-handoff-contract` 测试逐格对照 §3.1，补单元和注入集成的确定性失败分支。特别核实分角色部分启动、启动/登记/交接超时、启动期记录不可读、E2 尚未形成以及启动期许可交接后的开放失败。启动失败只允许原 startup-abort 能力；经已验证的单向移交后只允许原 E2。未知角色/代次、窗口耗尽、落盘失败或动作不确定时冻结并保存现有证据。
2. 先写只读证据选取/执行计划，再评审实际可做的负向场景。沿用 [三角色执行器](scripts/native-product-triple-real-check.cjs)、[C5/C6 执行器](scripts/native-product-c5c6-real-check.cjs)、[单 unit 缺失目标执行器](scripts/native-startup-absent-target-real-check.cjs) 的隔离边界。复用 [三角色复核](scripts/native-product-triple-evidence-check.cjs)、[单 unit 复核](scripts/native-startup-absent-target-evidence-check.cjs)、[证据盘点](scripts/native-evidence-inventory-check.cjs)、[启动期动作复核](scripts/native-startup-adapter-evidence-check.cjs) 与 [时间窗口复核](scripts/native-startup-window-evidence-check.cjs)。对自然出现的 retained/failed/残留采集原 manager 与内核证据。若现有策略下无法安全而稳定地构造真实换代或某个终态，提交未覆盖、对应替身断言、真实正向/相邻证据和剩余风险，让 owner 裁定该范围是否可用于准入；若其要求该实机事实，则保留阻塞直至取得合规证据。
3. 每个真实候选单独列主机/账户、隔离工作区、私有状态目录、原 UUID unit、命令与配额、起止双时钟、取证、负向回退和触发停止条件。只允许点名授权的 transient 组合。两套 submitter 保留且均只加一次 `--collect`，保留 `Restart=no`、`KillMode=control-group`、原授权与共同 T、O_EXCL、原 claim/lease/receipt 和每 unit 至多一次允许的 stop。 `allowStop=false`。原 owner secret、子进程 capability 与工作区 token 分离，状态目录 0700，私有 socket 和证据文件 0600。禁止跨 generation 清理、裸 unit 名或裸 PID 终止、同名重提、补发 stop、`reset-failed`、重建许可、接管未知 lease 或删除未知锁。操作失败冻结并只读观察，晚到结果保留单独记录。
4. 原时间常量与时钟起点分别记录。启动从原采样起受 45 秒与 T 限制，15 秒登记包含其中；启动期 abort 还受原 51 秒上限。E2 从原 owner 首次接受事件起计，动作截止为 `min(接受+51s, T+60s, 接受+60s)`，最终观察继续受同一 51 秒帽、既有观察预算及 `T+70s` 约束，墙钟与单调钟取先到者。真实负向场景按首个操作前采样再套同一 51 秒整轮限制，预算不足即返回未核实。60/70 秒是上限。**历史完整 C3-B 保持禁行且未完成**；独立的 C1–C6 分级材料、lab 五场景及产品组合均不能替代或改写它。若未来要求历史完整窗口，须另由 owner 处理既有否决与合规可行性，禁止以改名、拆窗或重置时钟绕过。参见 [C3-B 只读规划器](scripts/c3b-window-plan.cjs) 与底部历史裁定。

**阶段门槛与交付**。源码范围为 Native 工厂/启动/启动 abort/scope、systemd 两个 submitter、登记/实例/启动器、E2/审查器和原 owner 控制层。涉及 `connection_info` 的状态事实、原作业查询和维护行为，MCP 工具 schema 由 P2 保持。通过条件为 C1–C6 逐格有可追溯、独立复核的证据或已裁定的分级范围，必要缺口无豁免时保持冻结。单元/本机集成先行，真实 systemd 只在点名授权后补最小缺口，产品 MCP 可用 SDK 检查但真实目标客户端留给 P4。交付证据矩阵、测试结果、关闭/未核实记录和供 P2/P3 使用的生命周期契约。未来源码/测试/执行器修改及每批真实 unit 操作均需授权。

### 3.3 P1 本机批次 · E2 待命后的启动失败收尾（2026-12-01）

- **完成条件与变更**。以 `main@774364be9dd7cf798ba7821e1ce09527eed1a89e` 为基线，闭合产品会话建立失败时「原失败原因、原 E2 终态、本地资源释放」的回报。产品 offer 或会话接线失败时使用仍有效的原 E2，进入会话准备后统一使用该会话的原停止路径，每次启动失败只选一次收尾路径。错误保留原阶段/拒绝原因，并附只读 `startupCleanup`，分别报告 `phase`、`verified`、`terminalStatus`、三角色退出核实及 `resourceCleanupVerified`。只有原 E2 终态核实且释放、本地资源也核实时才能报告 `closed`。归档描述符关闭失败仍保留原 E2 退出证据，并报告整体 `unverified`。受限 owner CLI 沿用失败退出并输出这些固定字段。涉及 [产品会话](src/worker-product.cjs)、[owner 前台](scripts/owner-start.cjs) 和 [Native 产品回归](test/worker-native-product.test.cjs)。MCP 工具、正常应用入口和后端选择维持现有实现。
- **本机证据**。注入产品 offer 创建失败、开放前身份/阶段/权限失配、开放预算耗尽、归档身份验证和描述符关闭双故障，核对原启动错误、零次或每个原角色最多一次动作、关闭证据及未发布维护入口。Native／共享产品两文件串行首跑 **45/46（exit 1）**。唯一失败发生在产品会话建立之前的 Native 登记 `after-publish/PUBLICATION_CHECK`，签名与归档的已知时序波动一致。该用例单独串行复跑 **1/1**，首跑失败按实保留。启动期许可与 systemd 替身 **95/95**，owner 前台定向 **6/6**，`npm run check`、`git diff --check` 均通过。已有三角色报告只读复算各 **19/19**，单 unit 缺失目标 **20/20（lab）**。 受管临时根只读盘点为 24 项既有满龄目录、0 项未满龄目录、无盘点失败，本轮删除 0 项。
- **审计与归因**。P2 原 CLI **21/29（exit 1）**，包含 P0 已记录的七项旧计划路径失败，以及本批尚未提交的 `src/worker-product.cjs`。注入实际计划路径诊断 **28/29**，仅剩同一源码门禁。旧归因 CLI 拒绝读取缺失的根计划，映射实际路径后将新增源码变更标为未登记。本段记录该变更的用途，保留历史归因规则。入口检查仍有 W1、W2、W5、R1、R2、R5、R6。全批只用本机替身及既有证据复核，保留 `allowStop=false`、原 51 秒、两套 `--collect`、原 T 与许可。完整 C3-B、截止篡改原 E2 和产品准入口径沿用 §3.1–3.2。
- **下一批**。先验证启动期许可释放后、E2 尚未待命时的 prepare 拒绝、ACK 丢失和超时。对照原三角色、startup/E2 独占记录和已消耗的动作槽，要求无新许可、无重发，无法核实则保留冻结。再对已待命 E2 补 `retained/failed` 和递归残留的端到端替身矩阵，确保终止状态依赖原身份及独立组空证明。根据现有证据和替身结果列最小的真实候选与缺口裁定材料。真实 systemd 操作须另行点名授权，历史真实同名换代、持续残留及 `retained/failed` 的证据缺口继续保留。

### 3.4 P1 本机批次 · 启动期许可释放后至 E2 待命（2026-12-01）

- **交付**。明确的角色 prepare 拒绝立即结束。prepare ACK 丢失仅查原 executionId，状态不明或 arm ACK 丢失保留原 offer 并冻结。prepare、状态查询和 arm 在核实 socket 后、发请求前复核原双时钟准备预算和 T，超时取消 owner 侧准备 RPC，不能由晚到回复推进待命。准备失败的 `nativePreparation` 仅投影阶段、固定错误码、启动许可释放状态、未交付 E2 许可、清理未核实；受限 owner 前台以原有失败退出码输出。原 offer 和原登记证据保留，失败路径没有新的启动/终止许可、READY、claim、lease 或 stop。涉及 [Native 工厂](src/worker-native-product.cjs)、[产品 RPC](src/worker-product-wire.cjs)、[终止编排](src/worker-terminal.cjs) 和 [owner 前台](scripts/owner-start.cjs)。
- **验收**。[Native 产品替身](test/worker-native-product.test.cjs) 注入 guard 明确拒绝、持续返回旧 pending 直至超时、guard arm ACK 丢失。三个场景均核实一次原提交、零 READY、零 startup/E2 stop、零配额消耗、无 MCP 维护入口且原工厂拒绝再次启动。定向矩阵 **6/6**，含既有双角色丢 prepare ACK 同一执行恢复、原 51 秒常量和 Native 正常关闭。最终版本的启动期许可及 E2 stop/revoked 定向 **30/30**。 收紧发请求前复核之前启动的扩展回归 **63/63**，作为该中间版本的记录。`npm run check`、`git diff --check` 均通过。该证据属于本机替身，部分准备后的实机资源退出保持未核实。
- **审计与边界**。承接 §3.3 的未提交改动。原 P2 审计 **21/29，exit 1**，含七项旧根计划路径问题及一项未提交源码门禁。只读映射路径后 **28/29**，剩余项列出本批 `worker-native-product.cjs`、`worker-product-wire.cjs`、`worker-terminal.cjs` 及上一批 `worker-product.cjs`。历史归因规则保持原样，映射后仍报告未登记文件。原时间常量、`allowStop=false`、两个 `--collect` 和原 T 保持有效。本批未获真实 systemd 或产品准入证据，完整 C3-B 与原截止篡改 E2 口径保持原样。
- **下一批**。对已待命 E2 补同代次 `unit-retained`、`ActiveState=failed` 及递归残留的端到端替身矩阵。原 PID 退出且原递归组空才可继续终止链；替代 generation、持续残留或 cgroup 读取失败时保留未核实与原 lease，后续角色零动作。给出可安全观察的最小实机候选及剩余风险，真实操作仍需点名授权。

### 3.5 P1 本机批次 · E2 终态与递归 cgroup（2026-12-01）

- **交付**。对仍加载的 unit，确认原角色退出须同时核实原身份、原 PID 已退出、递归组为空，以及 manager 状态为 `inactive` 或 `failed`。旧逻辑可能在 `active`、`MainPID=0` 且组空时宣布退出，现以 `WORKER_SYSTEMD_EXIT_STATE_UNVERIFIED` 拒绝。若退出轮询阶段读到 `deactivating` 且原组已空，仅走现有有界只读重采。原组仍有进程时，manager 必须仍报告原 `ControlGroup`，缺少组绑定时不得提交停止。保留既有已回收及终态字段已清除分支所需的独立原 PID/cgroup 核验。[systemd driver](src/worker-systemd.cjs)
- **本机验收**。实际 Native 角色和 E2，manager/cgroup 为替身。七条端到端用例覆盖加载的同代次 `inactive`（先观察 `deactivating`）、`failed`、停止后换代、`active` 但组空、两层子组残留后清空、持续残留至原轮询截止及读取子组遭 `EACCES`。通过路径才退休 controller 并继续停止 Worker；失败路径持有原 claim/lease、保留 `unknown`，重复 stop 不再执行动作且无后续角色 stop。新增 **7/7**，窗口及既有残留/换代定向 **4/4**，driver/启动许可 **96/96**。后者首跑 **95/96**，新增用例在拿到 lease 前注入失配，被前置检查拒绝。将注入移至取得 lease 后，验证预定的动作前拒绝，整组复跑通过。 `npm run check`、`git diff --check` 通过。旧三角色证据复算各 **19/19**，单 unit 证据 **20/20（lab）**。[Native 用例](test/worker-native-product.test.cjs) · [driver 用例](test/worker-systemd.test.cjs)
- **审计与边界**。原 P2 审计 **21/29，exit 1**，含七项旧路径问题和未提交源码门禁。只读映射实际计划路径后 **28/29**，剩余门禁包含本批的 `src/worker-systemd.cjs` 和前两批的四个源码文件。入口只读检查仍有 W1、W2、W5、R1、R2、R5、R6。沿用 `allowStop=false`、两个 `--collect`、原 T、既有 51 秒绝对窗口和原 permit。本轮未执行真实 systemd 写操作，历史完整 C3-B、截止篡改原 E2 与产品准入口径不变。

#### 最小实机观察候选 · 待点名授权

- 仅在另行授权的一次正常 Native 隔离窗口取样。沿用已复核的 RK3588 非 root user manager 与三个 UUID transient 角色布局，使用独立私有目录、一个隔离工作区、一套原许可和原截止。预检记录实际 UID、systemd/cgroup 版本、原 owner、三角色身份、manager/业务状态基线与双时钟。现有执行器 `--plan` 及旧 ACK 只供追溯，实际范围和命令须重新核准。
- 在一次原 E2 关闭期间观察 controller 的两轮 `systemctl --user show`（原 UUID，LoadState、ActiveState、SubState、InvocationID、MainPID、ControlGroup）及两轮原 PID 身份。读取原 cgroup 及子组的 `cgroup.procs`，cgroup v2 如仍可读，另记 `cgroup.events` 的递归 `populated` 供独立复核。保存 READY、原 claim/lease、原 stop 次数、动作前后身份和两种时钟，核对后续 Worker 动作是否位于原 controller 的退出证明之后。截止或证据不一致即冻结，保留原记录。[Linux cgroup v2 文档](https://docs.kernel.org/6.6/admin-guide/cgroup-v2.html)
- 优先取自然出现的 `retained/failed` 或短时残留。保留 `--collect` 时 unit 可被快速回收。仅观察到 `not-found` 仍按已回收分支记录，持续残留、真实换代和读取权限异常如果未出现仍记未覆盖。禁止为制造覆盖移除 `--collect`、重新提交同名 unit、修改 cgroup 权限或额外终止。重复 manager 取样仍有观察竞态，systemd 的 stop 缺少 InvocationID 原子条件，现有身份、动作配额和失败冻结一并纳入 owner 裁定。下一批据此形成 C1–C6 剩余证据与授权材料。[systemd-run 手册](https://www.freedesktop.org/software/systemd/man/249/systemd-run.html)

### 3.6 P1 审查批次 · C1–C6 分级裁定与实机授权草案（2026-12-01）

本批只读复核既有材料，更新本计划。基线为 `main@774364be9dd7cf798ba7821e1ce09527eed1a89e` 及进入本批前的 9 个未提交文件，`git diff --binary HEAD` 的 SHA-256 为 `69f09d56b5078406305a76ac3ac901547d8be3b2aa31d1f9ef6f0b5a35cfc069`。历史证据的等级和原始结论逐项保留，当前工作树的新增行为以 §3.3–3.5 本机回归为依据。参见 [独立审查 §5–6](docs/NATIVE_ACCEPTANCE_REVIEW_2026-11-27.md) 与 [Worker 契约](docs/WORKER_PRODUCT_CONTRACT.md)。

| 契约 | 可交付裁定的证据 | 实机缺口及处置建议 |
|---|---|---|
| C1 原角色身份 | 两份三角色报告独立复算各 **19/19**，支持原 owner、原角色与 manager 正向绑定。§3.4–3.5 支持待命失败冻结及退出期间换代拒绝 | 并发同名换代、错误组和未知调用者的真实负向覆盖有限。暂以本机分级提交；自然观察到代次不符时立即冻结。按名 stop 仍有身份重查到提交之间的竞态，点名裁定需记录这一限制 |
| C2 READY | 原 guard standby 至 E2 notify、manager 独立确认及 stop 顺序有实机正向证据。未取得 READY 时零 stop 有本机证据 | READY 技术断言与产品准入分别审查。P1 文件、CLI 和证据继续保留 `admitted=false`，产品准入留 P5 |
| C3 退出与递归组空 | 三角色正常 E2 退出已核实。单 unit 目标缺失报告 **20/20（lab）**。§3.5 对 `retained/failed`、短时/持续子组残留、读取失败、仍为 active 的拒绝/收尾均有本机覆盖 | 真实同代次终态仍加载、`failed`、持续到轮询截止的残留与子组权限错误尚无三角色实机证明。最小候选只旁观自然状态；缺失则列为未覆盖 |
| C4 动作与独立退出 | 正常 E2 有实机终态。受控丢 ACK 真实 controller 提交一次，Worker/guard 零次。原 E2 `unknown` 且原 lease 保留，外部观察在 **41.805 秒**核实三个原组与进程退出 | 受控丢 ACK 在真实动作成功返回后注入。保留原 E2 和独立观察两份状态。prepare/arm 丢包与时间界限的新增证据为本机，禁止用后续退出把 `unknown` 改写成关闭 |
| C5 owner 失效、撤权及截止 | owner 死亡、撤权、原 T 后拒绝、保留原授权、零重放有指定场景证据。独立 **131/131** 复核涉及 **8 套/24 unit** 的资源、作业及动作配额，原报告摘要匹配 | `real-run.json` 和 `real-continuation.json` 均保持 `unverified`。原 T 后样例终止原因为 `stop`，`originalExpiryTerminationVerified=false`；按已裁定范围保留 T 后拒绝。正常应用入口到期和状态核对留 P3 |
| C6 显式交接与归档 | 真实 EV-02 保留原 Worker/jobId/归档锁/权限/T/端口，替换 MCP 子进程并验证原输出和一次执行。写撤权、截止篡改、同内容换锁均有实机安全拒绝证据 | `controllerUnitReplaced=false`，完整应用交接路径留 P3；其他 WPC-HO 失败分支按各自证据。截止篡改场景的安全拒绝成立，原 E2 仍 `unverified` 且 `terminalCleanupVerified=false`；原记录保持不变 |

**当前执行阻塞**。旧三角色执行器的通过条件要求 `not-found`，最后仅从固定候选挂载读父组 `cgroup.procs`，读取异常会被吞掉；其 `finally` 还有直接提交 `systemctl stop` 的应急分支，未使用原角色的 startup-abort/E2 动作接口。旧复核器同样要求 `not-found`，并要求正向关闭恰好两次 stop。旧 `--run`、原 ACK 和历史报告只可按原范围追溯。它们不能执行下表候选，也不能判定新终态或未知结果。应先对一次性观察入口独立评审和本机演练。有界只读探测应区分已验证的 `ENOENT`、`EACCES`/I/O 错误和未知层级，并证明所有失败分支不会补停。[旧执行器](scripts/native-product-triple-real-check.cjs#L300) · [旧复核器](scripts/native-product-triple-evidence-check.cjs#L199)

#### 点名申请草案 · P1-E2-OBS-01

| 授权字段 | 一次性范围与通过条件 |
|---|---|
| 主机、身份、来源 | 候选为当前 RK3588 aarch64 / Linux 5.10.160 / systemd 用户 manager **245.4-4ubuntu3.24** / UID **1000**，本轮只读确认可达；该账户可见 `name=systemd` 及统一层级条目，实际每角色 manager 层级仍由现场核验。正式申请须附主机标识、当次 HEAD 和工作树摘要、审查后执行入口/参数/摘要、有效时段和只用一次的批准记录 |
| 隔离状态与对象 | 一次新运行，利用受管 `mkTempDir('.lb-ns-')` 建 0700 根，`r` 原 registry、`w` 隔离工作区、`transport` 受校验的独立 READY 工件目录。按当前根测得最长候选 registry socket 路径 **90 字节**，现场重新核对 100 字节限制。仅原 ledger 登记的三个 UUID transient user service，配置和证据 0600，业务 unit 只采前后只读快照 |
| 允许的动作 | 执行入口经审核后，通过生产 submitter 每角色最多提交一次，保留两个 `--collect`、`Restart=no`、`KillMode=control-group` 和 `allowStop=false`。成功打开后在原 owner 会话发一次正常 E2 stop 请求，由原 E2 决定 controller/worker 各至多一次身份绑定 stop，guard 的 manager stop 为零。若在许可交接前失败，只能走尚有效的原 startup-abort，原代次每角色最多一次，且与 E2 互斥。只读命令范围为用户 manager 预检、业务/目标状态快照以及原 UUID 的 `systemctl --user show`；原 `/proc`、`mountinfo` 和 cgroup 使用只读文件探测 |
| 时间与封锁 | 只读预检后、首次启动动作前记整轮单调与墙钟起点，整轮最晚在 **51 秒**硬截止停止任何动作；同时服从原启动预算、原 T、原 startup-abort、E2 接受时刻与既有动作/观察截止，取最早。执行入口必须在每次提交/停止前执行该边界，按剩余预算约束等待及 IPC；任一门禁不满足、预算不足、身份变化或结果未知均保留原 lease/配额/报告并冻结。晚到退出可另记为只读观察；禁止换代清理、同名重提、额外 stop 及续期 |
| 时序与判定 | 两轮原 UUID manager 快照（含 LoadState、ActiveState、SubState、InvocationID、MainPID、ControlGroup）、原进程身份及递归组观测夹住退出证明；如 v2 层级且文件可读，补采 `cgroup.events populated`。记录 guard READY 接受、原 claim / lease、各动作用量、双时钟、后续 Worker 动作与退出证明先后、最终清理及业务快照。自然出现时才登记 `retained/failed` 或残留；只见 `not-found` 则仅计回收证据。独立审查报告注明未覆盖项，不延长探测和执行窗口 |

**待项目 owner 裁定**。可以按上表 C1–C6 接受有证据支持的受限断言，继续保留未覆盖实机场景、原 `unknown/unverified` 及全部产品准入门禁。若某一真实场景必须补证，请明确该断言，再完成观察入口及用例评审，提交确切命令、摘要和一次性执行范围另行点名授权。就当前缺口，建议先审分级断言，暂不重复正向实机；如果选择候选，则下一批仅设计并验证受限观察入口，待独立复核后再决定实机执行。P1 整体保持开放，历史完整 C3-B 保持禁行。

**本轮复核**。原始 C5/C6 两份 SHA-256 与既有独立闭合记录相符，原记录为 **131/131**、8 次 stop、每 unit ≤1、禁用动作 0。历史正常前台报告为 **21.841 秒**，三组最终均被回收；丢 ACK 报告的外部闭合与原 `unknown` 分开核对。实机证据只读盘点 **13/13 检查、13 份报告**，其中 7 份独立验证、3 份配额差异、1 份自报通过但独立复核未通过，整体 `discrepancies-found`。`c3b-window-plan --assess` 仍为 `blocked-by-hard-constraints`、`executionAuthorized=false`。盘点和历史规划器定向 **23/23**，`npm run check`、`git diff --check` 通过。P2 原 CLI **21/29（exit 1）**，只读映射实际计划路径 **28/29**，剩余为之前未提交源码门禁。未执行真实 systemd 写操作、源码编辑或 Git 写入。

### 3.7 P1 本机批次 · 原代次只读退出观察（2026-12-01）

- **入口与权限**。`createNativeExitObserver()` 在原 owner 存活且三角色均已绑定时固定原 manifest 和 ledger 身份。对调用者只暴露 `observe(role)`，manager adapter 必须显式传入，实际命令限定为原三个 UUID unit 的 `systemctl --user show` 与既有属性白名单。观察前后核对 manifest，driver 重查原 ledger 身份、boot、工作区和层级。已固定的观察器可在原 owner 退出后采样，普通 Native 执行继续要求原 owner 活着。接口不启动/停止 unit，不写原 claim、lease、结果或完成回执。[只读观察接口](src/worker-systemd.cjs#L505) · [原始 manifest 核对](src/worker-native-product-scope.cjs#L31)
- **采样与判定**。每次观察限一个原角色，记录双时钟起止、两轮 manager 快照、两次原 PID 状态和递归 cgroup 结果。可读层级验证后区分已消失、已空和仍有成员。子组读取拒绝、I/O 错误、未知层级、换代及快照变化各保留未核实证据。v2 树扫描为空时补采可用的 `cgroup.events populated`，与走查冲突则冻结。单次观察沿用 1 秒上限，可接收外层取消信号。超时后的迟到读取不能触发新的查询或把返回结果改成成功。物理退出观测与原 E2 `unknown/unverified` 并列存放。
- **验收与边界**。最终 driver/启动许可 **100/100**，含四个观察验证用例，覆盖同代次保留与回收、子组残留、`EACCES`/`EIO`、未知层级、v2 `populated` 冲突、换代、原 owner 退出、manifest 漂移及读取超时。最终 Native 三角色/E2 本机接入 **1/1**，核实原 controller 退休后仍可独立观察且 stop 次数不变。加入查询取消信号之前，含 `failed` 和不可读子组的 Native 扩展定向 **3/3**。`npm run check`、`git diff --check` 通过。P2 审计原命令 **21/29，exit 1**，只读映射实际计划路径 **28/29**，仍为先前路径问题和当前未提交源码门禁。本批变更在 Native scope、systemd driver 及两份测试。未运行实机写操作或迁移历史归因规则。[driver 回归](test/worker-systemd.test.cjs) · [Native 组合回归](test/worker-native-product.test.cjs)
- **下一步**。请项目 owner 裁定 §3.6 的分级范围。如果确需实机补证，须先将本接口接入一次性 `P1-E2-OBS-01` 候选入口，完成从首次提交前起算的 51 秒整轮约束、原许可动作白名单和报告独立复核，再提交确切命令和摘要点名授权。本机接口未装配实机启动/停止入口，旧 runner 保持历史用途。P1、完整 C3-B 和产品准入状态沿用既有裁定。

### 3.8 P1 本机批次 · 一次性观察候选装配与复核（2026-12-01）

- **范围**。`createNativeObservationRun()` 是显式注入 manager 的一次性候选模块，仅接受受管 `.lb-ns-*` 私有根的 `r/w/transport` 布局和新 registry。打开 Native 原会话后固定原代次观察器，请求一次正常 E2 关闭，再分别读取原三角色的物理退出。出错时保留已经发生的动作和原记录，观察失败或超时都没有应急 stop 通道。模块没有默认 manager 或真实执行 CLI。本批入口 SHA-256 为 `ff8cafb8b414730a81724ba06d34700081f5449349043bd42359f7915cf2e540`。[候选入口](scripts/native-e2-observation-run.cjs)
- **动作与整轮界限**。在首次可能提交前采双时钟，以原 T 和 51 秒取早，逐命令在查 ledger 前及派发前复核，并将余量与取消信号传入 manager。E2/启动期收尾使用同一外层时钟约束，原角色自身预算继续有效。动作槽在发请求前消费。提交按 ledger 中原 worker/controller/guard 顺序核对完整 argv 与原请求，两套 submitter 使用同一 argv 构造函数。启动期 stop 和 E2 stop 只在各自原授权路径可达且互斥。E2 必须匹配原 claim/lease，guard 无 manager stop 槽，Worker stop 前核对原 controller 已退休。截止只封锁后续动作和报告成功，已经提交给 manager 的动作仍须独立观察。原 `allowStop=false`、两套 `--collect` 和原 T 保持。
- **报告复核**。`reviewNativeObservation()` 单独复算双时钟和提交/停止配额，核对 argv、原代次、controller 退休顺序、原 claim/result/closed 及三角色只读样本。只有 E2 原回执与退出证据一致才给候选验证通过。丢 ACK 保留原 `unknown`、lease 和已花费的槽。复核依赖候选采样和原记录，现场仍须另存原始证据并独立核对，不构成 C2 产品准入。[报告复核入口](scripts/native-e2-observation-run.cjs#L161)
- **实测**。最终候选 **6/6**，覆盖正常 E2、禁止重用、篡改时间/argv/回执/代次、部分启动只使用原启动期 stop、墙钟与单调钟分别越界、E2 丢 ACK 无后继动作。两个 submitter 回归 **24/24**，`npm run check`、`git diff --check` 通过。P2 原 CLI **21/29，exit 1**，只读映射实际计划路径 **28/29**，剩余项为先前及本批未提交源码门禁。历史归因规则保持原样。以上均为本机，未执行真实 systemd 写操作或 Git 写入。[候选本机用例](test/native-e2-observation-run.test.cjs)
- **待裁定**。优先按 §3.6 审查已具备的分级断言。若裁定应补实机，现有候选须做独立审查，核定真实前置检查、明确的 manager 绑定、私有报告落盘及确切命令/摘要，之后才接受一次性点名授权。P1 仍开放，历史完整 C3-B 保持禁行。

### 3.9 P1 审查批次 · 实机候选入口与授权绑定（2026-12-01）

- **审查与修复**。对 §3.8 的复核器构造反序报告，确认旧逻辑可在伪造的退休标记下接受 Worker stop 先于 controller stop。现拒绝反序，并回归该篡改。候选仍服从原角色、原 stop 配额与整轮 51 秒。真实 manager 适配进一步固定绝对二进制、用户 bus、受控环境和 bounded subprocess 参数。正常 E2/启动失败权限仍由原实现校验，业务 unit 在预检和事后仅执行白名单只读查询。[候选复核](scripts/native-e2-observation-run.cjs#L161) · [实机候选入口](scripts/native-e2-observation-check.cjs)
- **执行前与报告**。`--preflight` 只读取 v245 用户 manager、`--collect` 支持、已有 Native unit 冲突、业务快照、构建依赖和源码摘要。`--run` 要求 owner 同意后提供唯一受管 `.lb-ns-*` 0700 根中的 0600 `approval.json`，对象仅含 `version: 1`、`root`（该根绝对路径）、`binding`（当次预检原样）和 `notAfter`（有截止的时间）。执行前核对同一 UID、主机/boot、Node、manager 版本与源码摘要，排他创建并同步 `approval-used.json`，并发请求只允许一次进入。创建私有 `r/w/transport`，READY 构建复核完再次核对预检，原 T 取当次时刻＋90 秒与审批截止中较早值，51 秒动作帽仍独立有效。流程结束以 0600 独占落盘 `report.json`，包含业务状态前后快照和候选报告。中断后只有标记而无报告视为结果未知，原目录保留且禁止重试。`--verify` 只读复算持久报告，并回读原 claim/result/closed、核对原 lease 确真不存在。报告和原记录不一致时维持未核实。
- **候选指纹与边界**。在 `main@774364be9dd7cf798ba7821e1ce09527eed1a89e` 及本地改动上，净环境 `--preflight` 通过。主机 `lubancat`、UID **1000**、arm64、Node **24.21.0**、manager **245.4-4ubuntu3.24**、boot ID `306ad4d4-ccc1-48d3-9239-5d4e0ce9a6fd`。入口文件 SHA-256 `9dbae1d3ca599821986e4c8a2f6af3b7ecec4b882e2f9df285c7b9c52929ab25`，候选模块 SHA-256 `eb19337af20c1aae6954850a2e56be0f9880134ad9dabfd9c3efe23085ad8bee`，预检源码及锁文件摘要 `7078d300661f3055709bef7fd6171e5130798e94117abd79a04fceaa0c7a3d09`。任一绑定变化重新评审。锁文件摘要不覆盖已安装依赖树，环境复原须使用审查过的同一依赖安装。用户级 systemd 按名提交仍有原代次重查到 manager 生效之间的竞态。
- **实测**。实机 CLI 适配和候选组合 **12/12（本机替身）**，覆盖已过期/摘要失配的拒绝、并发同一授权只消费一次、业务写命令拒绝、二次预检漂移、报告私有权限、原回执改变时拒绝，以及 §3.8 候选回归。最终 CLI 适配重跑 **6/6**。实际板上只运行 `--preflight`，未写 systemd 状态或创建真实审批。 `npm run check`、`git diff --check` 通过。P2 原 CLI **21/29（exit 1）**，映射实际计划路径后 **28/29**，旧路径问题与未提交源码门禁保持。生产接线、完整 C3-B、历史 `unknown/unverified` 和 Git 状态沿原裁定。[CLI 本机用例](test/native-e2-observation-check.test.cjs) · [E2 组合本机用例](test/native-e2-observation-run.test.cjs)

#### 点名命令 · 授权前记录

以下命令以仓库根为工作目录。只读预检已验证。真实执行中的 `APPROVED_RUN_DIR` 由 owner 批准的本次私有根填入，本节记录执行前的命令，实际授权和结果见 §3.10。

```bash
/usr/bin/env -i PATH=/usr/bin:/bin HOME=/home/cat /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node scripts/native-e2-observation-check.cjs --preflight
/usr/bin/env -i PATH=/usr/bin:/bin HOME=/home/cat /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node scripts/native-e2-observation-check.cjs --run "$APPROVED_RUN_DIR/approval.json"
/usr/bin/env -i PATH=/usr/bin:/bin HOME=/home/cat /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node scripts/native-e2-observation-check.cjs --verify "$APPROVED_RUN_DIR/report.json"
```

项目 owner 已批准一次 `P1-E2-OBS-01` 并委托确定范围和时段。该次授权已消费，执行及复核结果见下节。

### 3.10 P1 实机批次 · 单次正常 E2 原代次退出观察（2026-12-01）

- **授权与实际动作**。按 owner 授权，仅在当前 RK3588 `lubancat` 的 UID 1000 用户 manager 上执行一次。净环境预检及入口/候选摘要与 §3.9 一致。审批窗口为北京时间 **10:16:26.495–10:21:26.495**，实际执行报告为 **10:16:27.831–10:16:48.447**，原 T 为 **10:17:57.687**。墙钟 **20.616 秒**、单调钟 **20.616305 秒**，均在 51 秒硬上限内。按原 ledger 提交 Worker、controller、guard 各一次，三个实际 argv 均含 `--collect`。原 E2 仅按顺序执行 controller stop 一次、确认其退休后执行 Worker stop 一次。guard manager stop、startup-abort stop、重试均为零。
- **报告与原始回执**。`--run` 与单独的 `--verify` 均 exit 0；复核结果为 `verified`、`rawReceiptsMatch=true`。原 guard READY 已被 manager 观察，原 E2 `status=stopped`，三角色退出均核实，原 claim/result/closed 相符，原 lease 已释放。三份原代次夹取样本均为 `exited`、`groupState=absent`；事后用报告中三个 UUID 分别只读查询，均为 `LoadState=not-found`、`ActiveState=inactive`、`SubState=dead`，原 PID 与原 systemd-v1 cgroup 路径均返回 `ENOENT`。业务快照前后一致：`localbridge.service`、`localbridge-tailscaled.service` 为 `inactive/dead`，`localbridge-worker-lab.service` 为 `not-found`。私有报告和原记录保留在 `/home/cat/.local/share/localbridge-test/tmp/.lb-ns-ETVMkM/`（目录 0700，`report.json` 0600）。报告 SHA-256 为 `7fc0f2d536eec8e1cd4e64aeca01c70b027d72b32e7c403deba37036d9036066`。
- **证据范围**。本次补充 C1 原角色身份、C2 正常 E2 READY 技术断言、C3 三个原组回收和 C4 正常原动作与独立退出。实机仍未观察到 `unit-retained`、`ActiveState=failed`、同名换代、持续递归残留至轮询截止、读取失败、部分启动或 ACK 异常。§3.3–3.7 的本机及历史证据各按原等级适用。C5/C6 原报告及 E2 截止篡改仍保留 `unverified`，完整 C3-B 保持禁行。原许可/代次绑定、`allowStop=false`、两个 submitter 的 `--collect`、51 秒、原 T 和失败冻结均照旧。产品仍为 `admitted=false`、`deploymentReady=false`，未进行真实 MCP 客户端或公网联调。
- **收尾与下一步**。候选和 CLI 的本机替身回归 **12/12**，`npm run check`、`git diff --check` 通过。P2 原审计 **21/29（exit 1）**，只读映射实际计划路径后 **28/29**，唯一剩余门禁为既有未提交生产源码。此批仓库内只更新本地忽略的计划。将本节证据与 §3.6 的 C1–C6 分级矩阵一并交 owner 裁定；如认定必须再补某个实机分支，先核定该分支的安全方法和独立验证条件，再另行点名授权。本次审批已消费，P1 保持开放；P2 依 §4.2 的阶段门槛推进。

### 3.11 P1 收尾批次 · 分级验收裁定包（2026-12-01）

**复核结果**。单独运行 `P1-E2-OBS-01 --verify` 通过，`rawReceiptsMatch=true`，报告摘要与 §3.10 一致。另用原私有记录交叉复算审批绑定和消费时点、原 T、双时钟、五个动作的次序和原 claim、三个原组消失样本及业务快照，均与报告一致。两份历史三角色正向报告重新复算各 **19/19**，单 unit 目标缺失 **20/20（lab）**。两份 C5/C6 原始报告的 SHA-256 与独立闭合文件一致，该文件记录 **131 项检查、0 错误、8 套/24 unit**，8 次 stop、每 unit 至多一次、禁用动作零。历史盘点通过 **13/13** 项盘点检查，13 份报告中 7 份独立核实、3 份有配额差异、1 份自报通过但独立复核失败。该盘点只识别旧 runner 和旧状态根，最新 E2 的原回执单独复核。[历史独立复核](docs/NATIVE_ACCEPTANCE_REVIEW_2026-11-27.md) · [单次 E2 复核器](scripts/native-e2-observation-check.cjs)

| 契约 | 建议接受的有限断言 | 仍须保留的缺口与依赖 |
|---|---|---|
| C1 身份与代次 | 真实正向三角色绑定和原目标断言，连同本机换代、错误归组、调用者不符的拒绝 | 三角色真实同名换代的拒绝未覆盖。按名 stop 的身份重查和 manager 执行之间存在竞态，原 UUID、重查和一次性槽继续作为约束 |
| C2 READY | 原 guard 的正常 READY 及 manager 独立确认；未就绪时零 stop 按本机证据 | 产品准入留 P5 单独裁定；现有运行及审查状态仍为 `admitted=false` |
| C3 正常退出与清理 | 原三角色正常终止和组回收为实机，目标已消失的零 stop 为单 unit lab，§3.5 异常拒绝和冻结为本机 | 三角色真实 `unit-retained`、`ActiveState=failed`、持续递归残留和读取失败仍未覆盖。必要分支未获分级接受则保留 P1 阻塞 |
| C4 原动作与不确定结果 | 正常 E2 的原许可动作和三角色退出为实机。历史受控丢 ACK 在真实 controller stop 成功返回后注入，controller 动作一次、后续 worker/guard 动作零；41.805 秒观察到原资源退出，原 E2 保留 `unknown` 和 claim/lease | 部分启动、prepare/arm 丢 ACK、超时和拒绝的新增验证以本机替身为限。迟到观察不改写原回执 |
| C5 owner、撤权与截止 | 已观察的 owner 死亡、撤权、原 T 后拒绝及零重放；独立闭合只覆盖所列资源、作业和配额 | 原报告均保留 `unverified`，原 T 后停因仍为 `stop`，`originalExpiryTerminationVerified=false`。正常应用入口自动到期和撤权期间的提交/在途作业留 P2–P3 |
| C6 交接、归档与零重放 | EV-02 保留原 Worker、jobId、权限、T、锁、端口和单次执行；真实替换范围为 MCP 子进程 | `controllerUnitReplaced=false`。原截止篡改 E2 保留 `unverified`、`terminalCleanupVerified=false`；剩余交接失败矩阵和正常应用入口连续性留 P2–P3 |

**待裁定和回退**。建议 owner 接受上表已限定等级的代表断言，以这些结论冻结 P1 向 P2 交付的生命周期约束，并单独授权 P2 本机 Jobs 适配和测试。若某个实机分支必须补证，请点名该分支；P1 暂保持开放，先证明可在原安全门内取得可区分的观察，再单独申请当次授权。直接重复正常 E2 只增加同类证据。历史完整 C3-B 规划器仍为 `blocked-by-hard-constraints`、`executionAuthorized=false`。保留原代次/许可、`allowStop=false`、两个 submitter 的 `--collect`、51 秒硬上限、原 T、失败冻结及零自动重放。真实环境仅使用既有报告复核器的只读查询。无新增审批、systemd 写操作、客户端连接或 Git 写入。

**P2 可独立确认的接口差距**。Native Worker 当前复用 `startPrototype()`，私有 `run` 请求直接进入 `jobs.run`，服务端每请求生成的 `requestId` 随回复返回，丢 ACK 时无法充当调用方可复查的稳定提交关联。P2 首个本机实作应先证明「提交前可持有的关联 → Worker 单次受理和原 jobId → 只查询对账」，覆盖并发重复、回复丢失和受理结果未知三种情况。现有 `createApp()` 只认可 `isPrototypeBackend()`，不能以 Native 产品会话代充；入口审计的 W4/W6 仅证明既有 opt-in 链路。待命、停止与交接继续由原 owner 管理，命令 RPC 和产品控制各自鉴权。[命令服务](src/worker-prototype.cjs) · [Native Worker](src/worker-native-worker.cjs) · [应用入口](src/server.cjs)

**收尾检查**。`npm run check`、`git diff --check` 通过。入口只读检查仍为 `blocked`（W1、W2、W5、R1、R2、R5、R6）。四个审查工具定向回归 **52/59（exit 1）**，7 个失败均在 P2 审计测试，包含 5 个直接读取旧根计划的 `ENOENT` 和 2 个依赖该路径的断言失败。P2 原 CLI **21/29（exit 1）**，只读映射到本计划后 **28/29**，仅既有未提交源码门禁。工作分支和既有未提交改动保持原状，本批仓库内仅更新未跟踪且被忽略的本计划。

### 3.12 P1 裁定 · 按证据等级完成有限验收（2026-12-01）

依据项目 owner 对本次 P1 裁定的委托，接受 §3.11 的六项有限断言，作为 Native 生命周期交付给 P2 的基线。C1 接受实机正向绑定与本机错绑/换代拒绝。C2 接受实机正常 READY 技术断言与本机未就绪零 stop。C3 接受真实正常终止和回收、单 unit lab 目标缺失以及本机异常冻结。C4 接受实机正常动作与退出，另接受真实 controller stop 成功返回后受控丢 ACK 的独立退出观察，原 `unknown` 保留。C5 接受已观察的 owner 死亡、撤权、T 后拒绝及原配额/作业闭合。C6 接受实机 EV-02 的 MCP 子进程交接与原 jobId、锁、授权及执行计数守恒。

**范围与后续门槛**。三角色真实 `unit-retained`、`ActiveState=failed`、同名换代、持续递归残留、读取失败及部分启动异常继续按未覆盖记账。代表性本机异常证据可以支撑 P2 开发，真实部署接受的风险范围仍在 P5 裁定。历史 C5/C6 两份报告仍为 `unverified`，原到期停因及截止篡改原 E2 的未核实结论均保留。C1–C4 与 C5/C6 的证据等级各自独立。完整 C3-B 未完成且保持禁行。原许可/身份绑定、`allowStop=false`、51 秒上限、双 `--collect`、原 T、失败冻结和零自动重放保持。P1 有限验收完成，`M-P2-NATIVE-01` 的完整产品准入、`admitted=false` 与 `deploymentReady=false` 的裁定边界保持。本轮未新增任何真实 systemd 操作。

## 4. P2 · Jobs-compatible 生产适配

### 4.1 应用接口与单一执行权

沿用 [server](src/server.cjs) 的工具鉴权、工作区策略、输入/输出 schema、注解、请求审计与错误格式。由可信入口构造和验证明确区分的后端类型，保持普通 Jobs 由原入口创建，Prototype opt-in 使用原契约。Native 后端通过原 owner/controller 管理的私有通道交给当前已绑定的 Worker 执行；Worker 内复用 `Jobs` 和 `JobArchive` 及沙箱策略。现有 `worker-native-worker` 已复用 `worker-prototype` 命令服务，`worker-mcp` 可供对照其 RPC、参数和错误映射。未来适配器负责命令作业接口，生命周期仍由原 owner 会话负责；`createNativeProduct()` 的会话对象、Prototype 的实例标记与测试 IPC 均不得用于冒认 Native Jobs 后端。

`server.cjs` 当前对 Prototype 有 `allows`、`beginOperation`、`prepare`、`run`、`getOutput`、`listResult`、`cancel`、`description` 和 `errorResult` 等调用形态，普通 Jobs 还有独立看门狗/归档行为。以实际调用点和下表定义所需能力，P2 可选择共用的窄适配接口。关闭时由应用排空会话，原 owner 持有 unit 终止权限；MCP 层和客户端均只持工作区授权。当前 Native 的单工作区/原 config/绝对 T 是首批支持范围，多工作区扩展另行证明隔离。普通 Jobs 的多工作区、v1/v2、现有 Shell 策略与 build/hardware 等独立作业继续按原权限路由。Native 默认沿用 Worker 模式已排除的 Linux 观察、构建、硬件和公网能力范围，若将来开放，先交权限与独立回归证据。

| MCP 契约 | Native 适配与验收要求 |
|---|---|
| `run_command` | 标准输入经现有策略、并发/超时限额和 bwrap 检查后提交，私有 RPC 绑定工作区 ID、根及身份、凭据/权限指纹、运行代次与原 T。Worker 的 Jobs 生成并保留 UUID，运行期间沿用原 `jobId`。提交关联使用独立操作标识，获授权后在可能产生外部副作用前原子登记提交意图及分配的 jobId，接受结果另行记录；ACK 丢失、并发或崩溃后只查询原操作。若崩溃时只留有意图和 ID，按无确认结果保留。JSON-RPC 请求 ID、相同命令与 TCP 连接都不足以判定同一次执行。有界返回 jobId 后轮询，保留既有 `waitMs`、命令超时、输出限制、sandbox/exit 字段 |
| `get_command_output` / `list_commands` | 用当前工作区授权查询原 Worker 的运行态、已确认完成结果、分页日志及 `incompleteArchivedJobIds`。保留 `sourceRuntimeInstanceId`、`historyRecovered`、`archiveState`、截断与分页含义，核对授权变更期间的读回结果。作业按既有策略路由，历史 ID 不重写、普通 Jobs 和 Native 档案不用同一活跃写锁。旧档、缺记录、损坏、满额、只读查询与进行中记录均有用例 |
| `cancel_command` | 对原工作区的原 jobId 取消其作业，保持确定的取消/完成竞态语义和幂等查询；工作区取消与 owner 终止整套 unit 是两条独立路径。执行期间撤权、权限/根漂移、T 前后比赛和 MCP 断开分别测试。未授权/不可达时保留失败状态，通过内部观察区分动作提交与退出 |
| `connection_info` / `commandRecovery` | 投影当前后端、MCP runtime、Worker runtime/代次、窗口、归档可用、关闭核实和真实支持的恢复范围。原 `commandRecovery` 的 `advisoryOnly=true`、`grantsPermissions=false`、`renewsAccess=false`、`automaticReplay=false` 保持。EV-01 重新 initialize 后按原 ID 查；EV-02 原 owner 显式交接且前置条件齐备后查原 ID；EV-03/04/05 仅按原授权读取已确认结果，未知运行态无自动接管 |

归档复用 `job-archive.cjs` 的工作区归属、私有目录、限额、锁与已确认结果验证。仅当前 Worker 作为命令档案写者，维持原归档锁 inode 和 `sourceRuntimeInstanceId`。已有 `worker-owner-results.cjs` 是关闭后只读查询依据；应用恢复入口要独立证明授权、目录/inode、已确认记录完整性和日志分页，桥接进程不得持第二把写锁。跨 MCP 会话断开不影响已受理任务；显式维护不改变 jobId、Worker、锁或原期限。任务接受但结果不明时使用原有错误信封（`code/category/recovery/retryable/actionMayHaveCompleted/requestId/details`），`JOB_INTERRUPTED` 表示无确认结果，`JOB_NOT_FOUND` 不承诺旧请求未执行。路由歧义、归档不可用与传输丢 ACK 分别投影；已提交或可能已提交的请求拒绝自动重放，保存可得的原 ID/关联码供查询，缺关联时先列举并人工核对。

### 4.2 阶段门槛

当前已交付 Worker 提交对账、存活原 Worker 的 MCP 应用注入、停机后经授权的只读归档恢复及原 owner/controller 维护交接接线（§4.4–4.6）。P1 有限验收已完成（§3.12）。P2 本机适配门槛已闭合，接下来进入 P3 正常 `lb` 应用入口与宿主管理验收，真实 systemd 与客户端实测分别在 P3/P4 单独授权执行。源码涉及 `server.cjs`、`worker-mcp.cjs`、`worker-prototype.cjs`、`worker-native-worker.cjs`、`worker-product-controller.cjs`、`worker-product-mcp.cjs`、`worker-owner-results.cjs`、`jobs.cjs`、`job-archive.cjs`、`command-recovery.cjs`、`tool-schemas.cjs` 及相关适配层。

- **单元**。jobId/操作映射、并发、提交前后崩溃、迟到回复、旧归档、分页和坏档、撤权/取消/超时、重复查询及错误信封。
- **集成**。普通 Jobs、Prototype opt-in、Native 注入三条路径分别回归。用真实 Node 进程、私有 socket、可控 manager 和 MCP SDK 对比工具目录及响应，验证文件版本写入/拒绝、多会话断联、同 ID 重查、跨工作区拒绝、单写及执行只一次。沿用 `jobs`、`job-archive`、`job-history-mcp`、`shell-mcp`、`server`、`mcp-feedback`、`worker-baseline-diff` 定向用例。
- **真实 systemd / 客户端**。经单独实机授权，在 P3 的同一正常入口窗口验证受理、取消、撤权及关停后原档，只取一份可复用证据。真实客户端记录由 P4 补齐。这一阶段的 SDK 工具回归按本机集成记账。
- **交付与回退**。提交适配契约、逐项返回对照、隔离 TAP、双后端基线及失败样本。Native 缺健康证明或操作结果不明时拒绝新执行，保留原证据和档案。回退由操作者显式选择普通 Jobs，在核实该实例关闭后启动，作业和授权各守原归属。阶段需新的开发/测试授权，真实窗口单独审批。

### 4.3 P2 设计批次 · 提交关联、原 jobId 与只读对账（2026-12-01）

**源码核对**。普通 Jobs 在 `Jobs.launch()` 校验配额和工作目录后分配 UUID，调用 `beforeSpawn`，打开作业归档，再 `spawn` 并登记内存作业。归档初始记录独占创建且 `snapshot=null`，没有请求关联字段；归档结束时同步日志并替换元数据。现有归档可找回确认结果或返回 `JOB_INTERRUPTED`，无法单凭初始档证明是否已执行。Worker 私有 RPC 在收到请求后生成审计 `requestId`；客户端在超时或断线时得不到该 ID。既有 Prototype 丢回复测试证明用 `list_commands` 找到原作业且只执行一次，其中精确原 ID 的对照来自测试代理。应用 `tool.ok` 审计失败也可在任务实际开始后遮住成功回复，须纳入同一个对账契约。[Jobs 启动](src/jobs.cjs) · [归档](src/job-archive.cjs) · [Worker RPC](src/worker-prototype.cjs) · [应用调用层](src/server.cjs) · [Prototype 丢回复回归](test/worker-mcp.test.cjs)

**首批实施契约**。受信适配器在发请求前持有随机提交标识，MCP 工具输入继续沿用现有 schema。Worker 用当前工作区授权、根身份、原 Worker runtime/代次、原 T 和经校验的命令与执行参数绑定标识。同一 scope 下两个并发请求必须汇入一个原 jobId；同标识换执行参数立即拒绝。相同命令使用新标识仍代表一次新提交。等待预算与命令执行预算分开，重复查询和 MCP 断线不会延长原任务或原 T。提交关联与作业 ID 持久对应后才允许一次派发；必须在最终执行点再次核对权限、根身份、关闭阶段及原 T。原子可见性和掉电持久性分别验证。实现可复用归档记录或同一写者管理的私有记录，须验证同步、旧档兼容、配额及保留期；具体文件格式、RPC 和内部接口由实现者选择。旧关联过期、不可读或归属不明时不得重新解释为可执行请求。保留期限须覆盖该代次可受理相同标识的全过程，或由协议证明超龄标识在清理后仍可拒绝；运行中关联不可因清理归档丢失。

| 故障注入点 | 可观察验收结果 |
|---|---|
| 持久登记前明确拒绝，或最终执行检查发现撤权、换根或到期 | 零子进程、零副作用，返回原权限或明确拒绝。若无法明确证明请求未受理，按未知处理 |
| 已登记、实际派发结果未知 | 保留原 jobId 及关联，只查询。即使只查到预留记录，仍投影无确认结果；Worker、应用重启和新 generation 都不得续跑或重放 |
| 同关联并发、派发后 ACK 丢失、应用成功审计失败 | 实际执行计数一次。当前授权下用原关联拿到原 jobId，确认运行或归档后经原工具读回；受理后丢 ACK 的返回保留 `actionMayHaveCompleted=true` 和安全的关联信息。无相同关联的 MCP 新请求无法被识别为同一次调用；全响应丢失时按现有工作区列表及已知 jobId 安全查询 |
| 完成快照缺失、对账记录损坏、配额耗尽或旧代次重连 | 按既有错误契约返回中断、不可用或拒绝，保留原证据。只有确认的快照可给完成结果，只有当前授权可读可见字段，历史查询不得触发新执行。普通 Jobs 与 Prototype 的回归语义照旧 |

**交付方式**。先在隔离的 Native 命令服务、真实 Node 私有 socket 与可控 manager 内验证上述故障点。用记录写入点和执行计数断言副作用为零或一次，跨 MCP 连接和维护交接看同一原 jobId。再验证应用注入的返回/错误映射及不变的 MCP 工具形态。P3 才验证正式 `lb` 入口生命周期，真实 systemd 写操作及 P4 真实客户端都单独授权。本设计没有改变 P1 的 C1–C6 裁定、原生命周期许可和冻结条件。本小节保留授权前设计和回归基线，实施见 §4.4。

**基线实测**。`jobs`、`job-archive`、`command-recovery`、`job-history-mcp`、`worker-mcp` 五组现有用例 **59/59**，`npm run check` 与 `git diff --check` 均通过。P2 原审计 **21/29（exit 1）**，只读映射到实际计划路径后 **28/29**，仅余既有未提交源码门禁。本批只修改被忽略的计划，分支、HEAD 与既有改动保持原状。

### 4.4 P2 本机批次 · Native 私有提交与对账（2026-12-01）

- **命令服务**。Native 固定 Worker 入口核实启动时登记的 runtime、generation 和授权后启用私有 `submit-command` 与 `command-submission`。适配调用者提供同一 runtime 下的随机提交标识。每代次的私有目录最多保留 1024 个标识，到原代次结束都不逐条淘汰。记录包含原 jobId、代次与授权、执行参数摘要。临时文件先同步，再排他发布并同步目录。任一步失败保留已写证据并阻断该标识。配置文件、原根身份、单调期限以及关闭状态在实际派发前重查。既有 Prototype 和 Native owner 试验会话仍可走原有 RPC，新增提交能力只在 Native 启用。
- **对账与拒绝**。匹配的重复请求和独立查询都读回原作业视图。不同执行参数的同标识、错 runtime、错凭据或原记录不可验证时拒绝。没有确认结果时以原 jobId 返回 `JOB_INTERRUPTED`，对账不清理归档。私有 RPC 的传输不确定错误保留调用方原提交标识。Worker 成功审计落盘失败提供原 jobId 与不确定结果标记。读取当前授权失效时不交付结果。新 Worker 的 scope 拒绝旧关联，同原 registry 不可重新打开已用 journal，故障后保留记录供后续经授权的只读恢复。
- **边界**。这是 P2 Worker 侧作业能力。正式 `createApp()`/MCP 工具鉴权、后端选择、应用审计回包、应用重连及 maintenance 接线留给 P2 后续批次。当前 lookup 依赖原存活 Worker，跨 Worker 退出的授权结果查询仍待接入。实机生命周期、产品准入、MCP schema、默认 Jobs 和公网权限按原裁定执行。§3.9–3.10 的源码指纹仅对应历史实机记录。此批源码已有变更，若后续获实机授权须重新审查该轮指纹。[Native 入口](src/worker-native-worker.cjs) · [提交记录](src/worker-command-submissions.cjs) · [私有 RPC](src/worker-prototype.cjs) · [Jobs 执行](src/jobs.cjs) · [故障注入](test/worker-command-submissions.test.cjs)

- **本批验证**。新增定向 **5/5**，覆盖实际 Native 固定入口与模拟 manager、并发与丢回复、断连后同一 jobId、旧 runtime/错凭据、文件及目录同步失败、记录篡改或消失、最终授权拒绝、成功审计失败及 Prototype 拒绝新 RPC。普通 Jobs/归档/恢复/Prototype 回归 **59/59**。新增测试与 Native 启动/产品生命周期的合并串行替身回归 **58/58**（约 611.5 秒，含该五项）。`npm run check`、`git diff --check` 通过。P2 原 CLI **21/29（exit 1）**，映射实际计划路径 **28/29**，剩余为未提交源码门禁，含本批开发文件与既有改动。分支、HEAD 和原有改动保留，无 Git 写入。

### 4.5 P2 本机批次 · Native Jobs 适配与 MCP 应用注入（2026-12-01）

- **适配与权限**。新增 `attachNativeBackend()`，由可信调用者提供实际原 registry。附着核对原 Worker 的 ledger generation、InvocationID、PID/启动时刻/boot ID、runtime、原 T、工作区根 inode 与授权指纹、私有目录和 socket。Native 私有 RPC 每次携带预期 runtime 和 generation，目标不符时零执行或取消。 `createApp()` 只接受受信工厂发行的 Native 或 Prototype 实例。Native 注入要求原配置，拒绝公网入口、独立归档和其他模式的权限门禁。普通 Jobs 默认不变，正式 `start()` 仍要求未来的 Native owner 集成。
- **MCP 契约**。保留现有工具、命令参数和作业输出。Native `run_command` 由适配器生成私有提交标识，丢回复只发有界 `command-submission` 查询，原错误仍标记结果不确定且不可自动重试。应用成功审计失败时，在当前授权下保留已知原 jobId，客户端可用列表和输出工具核对。 `connection_info` 可辨别 `worker-native`、原 runtime/generation 和原 T，`commandRecovery` 保留零自动重放和仅建议语义。此入口尚无 owner 维护交接能力，显式交接字段为 false。
- **生命周期边界**。注入应用关闭仅关闭本地 MCP 会话并解除附着，返回 `appDetached`。停止原 Worker、panic、维护交接以及停止后归档读取继续归原 owner。Native Worker 不可用时 `/healthz` 返回 `503`（`worker-unavailable`），`connection_info` 和新命令均失败；存活期间 `/healthz` 复核工作区、Worker 连通与附着状态后返回 `200`。重建本机 MCP 注入后可查询仍存活的同一 Worker 上的原 jobId，此证据覆盖应用重新附着。真实 owner 交接和 P3 `lb` 就绪状态仍待验收。[应用服务](src/server.cjs) · [Worker 适配](src/worker-mcp.cjs) · [本地 MCP 验收](test/worker-native-mcp.test.cjs)
- **剩余交付**。消费已有 owner 关闭回执与确认归档，接通原授权下的只读恢复。随后用原 owner/controller 取代旧实验 MCP 附着，在本机验证交接期间原 jobId、锁和窗口守恒，再进入 P3 的正常入口、状态和关闭验收。产品门禁、安全时间、真实 systemd 与客户端授权范围沿用现有裁定。

- **验证**。Native 本地 MCP 与提交回归 **7/7**，覆盖 initialize、工具目录、`/healthz` 200/503、原 ID 重连与输出归档、文件读写、取消、错代次拒绝、撤权、Worker 退出和两个不确定结果路径。补入 `/healthz` 校验后，现有普通 Jobs、归档、恢复、历史/Shell/Feedback MCP、`server`、Prototype 及 opt-in/baseline 串行回归 **101/101**（此前不含 `jobs`/`job-archive`/`server` 为 **81/81**，首跑 **80/81** 发现贴近 T 的异步权限检查误将到期归为撤权，已按时钟到期归因修复并复跑通过）。`npm run check` 和 `git diff --check` 通过。P2 原审计 **21/29（exit 1）**，读取实际计划路径后 **28/29**，剩余项为本批及既有未提交源码门禁。受管临时根只读盘点为 25 项既有满龄目录、0 项未满龄、0 清理失败、本轮删除 0 项。无 Git 写入、真实 systemd 或外部客户端操作。

### 4.6 P2 本机批次 · 停机只读归档恢复与 owner/controller 维护交接接线（2026-12-01）

- **owner/controller 维护交接接线**。`worker-product-mcp.cjs` 由旧实验 Prototype `startWorkerMcp()` 切换为 `startNativeProductMcp({ registry, port })`，受原 owner/controller 管控的 Native MCP 子进程仅经受信内部标记启用 `explicitMaintenanceHandoff: true` 与 `handoffSemantics: 'owner-child-replace'`；直接调用 `attachNativeBackend(registry)` 仍保持 `explicitMaintenanceHandoff: false` 并拒绝直接 `handoff()`/`stop()`。交接排空在 `NativeBackend.handoff()` 中复用有界排空并复核原配置、ledger 绑定代次和 Worker `nativeCommandGenerationId`；子进程 `stop()` 仅解除应用附着并关闭本地 HTTP/MCP 会话，不向 Worker 发送停机 RPC。`probeProductMcp()` 及 controller/owner 开放校验同步核对 `commandPersistence: 'worker-native'`、`native-worker-mcp-v1`、原 `workerGenerationId` 与 `owner-child-replace` 语义。[产品 MCP 子进程](src/worker-product-mcp.cjs) · [产品校验](src/worker-product-wire.cjs) · [控制器](src/worker-product-controller.cjs) · [产品会话](src/worker-product.cjs)
- **停机后只读归档恢复**。新增 `attachNativeClosedArchiveBackend(descriptorPath)` 与 `native-worker-archive-v1` 只读后端，仅在消费已验证的 `owner-maintenance-closed.json`（`ownerOutcome.phase === 'closed'`）、原 `prototype.json` 授权指纹、工作区根 inode、0700 `jobs/` 目录且无 `.lock`/`.lock-recovery` 后允许附着，零写锁、零子进程。`worker-owner-results.cjs` 补充单次原子钉扎的 `verifyClosedArchiveScope()` 与 `listOwnerJobsForMcp()`。`createApp()` 在 `native-worker-archive-v1` 模式下关闭写/执行/取消工具（不注册 `run_command`、`cancel_command`、`write_file`、`apply_patch` 与桌面工具），仅开放只读查询、文件读取与 `list_commands`/`get_command_output`（含 UTF-8 字节分页、`historyRecovered: true`、未确认记录投影至 `incompleteArchivedJobIds` 并返回 `JOB_INTERRUPTED`）。`/healthz` 返回 `200 read-only-archive` 或在出现伪造 `.lock`/授权撤销时返回 `503 archive-unavailable`；`start()` 继续以 `WORKER_NATIVE_ENTRY_OWNER_REQUIRED` 拒绝未走正式入口的直接启动。[只读归档查询](src/worker-owner-results.cjs) · [Worker 适配](src/worker-mcp.cjs) · [应用服务](src/server.cjs) · [工具契约](src/tool-schemas.cjs) · [端到端验收](test/worker-native-mcp.test.cjs)
- **验证**。新增 Native owner/controller 交接与停机后只读 MCP 恢复端到端用例，实测交接前后同端口、新 MCP runtime/epoch、原 Worker/代次/原 T/归档 `.lock` inode 守恒、原运行作业跨交接完成且单次执行，以及停机后消费关闭回执的只读工具集、UTF-8 分页、`JOB_NOT_FOUND`/`INVALID_LOG_RANGE`/`JOB_INTERRUPTED`、伪造 `.lock` 与撤权拒绝。合并串行回归（`worker-native-mcp`、`worker-command-submissions`、`worker-handoff-contract`、`worker-owner-host`、`worker-owner-maintenance`）**51/51 通过**（0 失败、0 跳过；首跑新增用例因 `mcpListRow` 缺少 `nextPollAfterMs` 和 `*BufferTruncated` 字段被 `list_commands` 输出契约拒绝，补齐后整组通过）。现有普通 Jobs、归档、恢复、历史/Shell/Feedback MCP、`server`、Prototype 及 opt-in/baseline 10 组串行回归 **101/101 通过**。`npm run check`、`git diff --check` 通过；P2 原审计 **21/29（exit 1）**，映射实际计划路径 **28/29**，仅余未提交源码门禁。受管临时根只读盘点为 25 项既有满龄目录、0 项未满龄、0 清理失败、删除 0 项。无 Git 写入、真实 systemd 或外部客户端操作。
- **下一步**。P2 本机交付已闭合，进入 P3（§5）：先明确 `lb`、Bridge 与原 owner 的单一前台/进程树/关闭所有权关系，再分批接入 `lb start`/`status`/`stop`/`panic`/`restart` 与维护交接控制。真实 systemd 窗口与产品准入继续保持独立授权门禁。

## 5. P3 · LocalBridge 正常入口与宿主管理 · M-P2-ROLLOUT-01 本地 D2

当前 `lb` 写/管既有 Bridge user unit，`bridge.cjs` 与 `server.cjs` 只作 Prototype 附着，已有 `worker-entry-lifecycle.cjs` 的 stop/panic/到期/撤权观察及 quiesce/detach。现有 owner 另有可核实的真实 MCP 子进程替换语义。本阶段把原 owner 承接到正常 `lb` 入口，保持现有单写、身份和原 T。

**目标所有权**。Native 应用由一个受管的原 owner 协调三角色、执行权、MCP 前台和最终回执。优先复用现有 controller 下的 MCP 子进程和私有 socket，Bridge 负责配置、运维、可观察状态和入口协调；实施前用 PID/进程树、监听端口、凭据与关闭关系图确认唯一 MCP 前台和唯一启动/关闭责任。若 Bridge 保留稳定入口，后面仍只有一套活动 MCP 会话实现与一套 Worker 执行权；维护事务由原 owner 完成并核实前台 runtime 变化。正常启动 Native 角色使用现有 transient 策略。Native 进程/Bridge 的托管设计与现有普通 Jobs 的 unit 并存，P3 无新增持久 unit 或开机启动义务。

| 运维入口 | 一致性、失败与取证 |
|---|---|
| `lb start` | 显式选择 Native + 预检/确认。验证配置、用户 manager、前台端口、归档和原授权，私有状态路径原子落盘，按 P1 走 startup/E2 移交。只有原 owner、Worker/controller/guard 和 MCP 前台身份均核实且真实会话 `initialize` 可用后才报告 ready。Worker 部分启动用 startup-abort；Bridge/MCP 在 E2 待命后启动失败由原 E2 对账。歧义冻结、状态为 failed/unverified、退出非零，禁止静默改用普通 Jobs |
| `lb status` | 对照实时 manager、原 owner/前台/Worker 的身份、原 T、工作区授权、归档和终止回执。区分启动、可用、维护、停止中、已核实关闭、失败未核实与历史快照。仅活动 Bridge 或状态文件存在时保持有界探测；Worker 异常退出或双方状态冲突时撤下 ready 并拒绝新运行，保留诊断和可授权的原档读回 |
| `lb stop` / `lb panic` / 信号 | `SIGTERM`、`SIGINT` 与显式 stop 汇入原 owner 的有界关闭。需要兼容 `SIGUSR1` 时，只向经身份校验的原 Bridge/owner 送达控制意图，或走已认证本地控制通道。panic 先阻断新入口，可抢占维护，首次终止原因与一次性动作保留。Native 禁用按固定 unit 名/裸 PID 兜底。等待 E2、原 cgroup、MCP 端口、归档锁和操作回执确认；未核实写独立结果并退出非零，应用退出后仍能查询该原结果 |
| `lb restart` | 先盘点活跃作业及未核实状态，只有用户选择的同模式、原代次完成核实关闭且有新授权时才开始新 generation。原 ID 通过归档查询，运行中状态不接管、不重放。停止结果不明则阻止 restart |
| maintenance handoff | 明确区分 `lb maintenance` 只读盘点、服务端排空脱离与原 owner 的显式替换。通过正式本地控制请求完成排空、断开旧 MCP、受控替换新 MCP、校验 runtime/epoch 和同端口。保留 Worker/jobId/锁/授权/T，原运行任务继续。终止抢占、丢 ACK、busy、旧/新启动失败都保存原回执，后续查询该请求，不二次发送 |
| 自动到期、撤权和角色异常 | Watcher 与原 T、运行中撤权复核和 owner 子进程 completion 联动。区分新请求拒绝、MCP 前台关闭、作业归档、原 E2 和独立资源观察。任一清理证明缺失保留失败并冻结启动冲突范围。原 owner 死亡后的只读归档恢复与状态核对独立处理，禁止重建原许可 |

**阶段验收**。依赖 P1 可用生命周期和 P2 适配。涉及 `scripts/lb`、`bridge.cjs`、`server.cjs`、`worker-entry-lifecycle.cjs`、`worker-backend-optin.cjs`、`worker-owner-host.cjs`、`native-entry.cjs`、owner 维护/结果模块，以及与 `connection_info`、原 jobId 查询/取消的接线。单元检查配置/显式选择、状态与完成码、锁和信号竞态，复用 `worker-entry-lifecycle`、`worker-backend-optin`、`worker-owner-host`、`bridge`、`release-prep`。本机集成覆盖全表含崩溃注入。点名授权后在隔离 user manager 用**正常应用入口**取得真实三角色、启动失败/出错/过期、交接与核实停止的代表性证据，复用 P1 已证实底层分支。SDK 先跑完整工具调用，真实客户端在 P4 记录。所有失败按表冻结；关闭核实后才允许人工选择普通 Jobs，禁止自动切换。交付入口命令说明、状态和关闭记录、双后端 TAP、实机原始记录及资源审查。完整 D2 开发/真实 Native 应用入口验证需单独授权；旧 owner 例外仅覆盖已完成的受限功能。

### 5.1 P3 本机批次 · Native 正式入口协调器与 `lb native-*` 生命周期接线（2026-12-01）

- **单一所有权与进程树**。新增 [Native 入口协调器](src/native-entry.cjs) 与 [本地 CLI](scripts/native-entry.cjs)，由单个受管原 owner 进程统一协调三角色 transient unit、唯一 controller 托管的 `worker-product-mcp.cjs` HTTP 前台（`127.0.0.1:<port>`）以及私有控制通道（`owner-maintenance.json` / `om-*.sock`）和关闭回执（`owner-maintenance-closed.json`），不引入第二套 Bridge MCP 前台或第二把归档写锁。私有入口状态根（0700，位于工作区外）原子落盘 0600 `native-entry-status.json`，按代次在 0700 子目录 `r<4hex>` 中隔离运行状态并提前核对 100 字节 Unix socket 路径上限。普通 Jobs 默认路径及既有 Prototype opt-in（`LOCALBRIDGE_WORKER_BACKEND=1`）保持不变，无新增持久 unit 或开机启动义务。
- **运维入口闭环**。在 [scripts/lb](scripts/lb) 接入 `native-start`、`native-status`、`native-stop`、`native-panic`、`native-handoff`、`native-restart`、`native-jobs`、`native-job`，并在 `lb start --native` 时明确拒绝、指引使用 `lb native-start`（禁止静默回退普通 Jobs）。
  - `start`：要求显式 `I_UNDERSTAND_NATIVE_ENTRY_OPT_IN`、非 root Linux 与纯本地模式（拒绝 `--public`/`--named`/`--funnel`）；若上一代次仍活跃或处于 `unverified`/`failed` 则返回 `NATIVE_ENTRY_CONFLICT` 冻结；仅在原 owner、三角色、真实 MCP `initialize`/`connection_info`（含 `workerGenerationId` 与 `owner-child-replace`）及 `/healthz` `200` 全部核实后才发布 `ready`。
  - `status`：结合 `native-entry-status.json`、原 owner 私有控制通道及实时 `/healthz` 区分 `none`/`starting`/`ready`/`maintaining`/`stopping`/`closed`/`failed`/`unverified`；`/healthz` 失效或绑定冲突立即撤下 `ready` 报 `unverified`；仅在核实 `closed` 且通过 `verifyClosedArchiveScope()` 时报告 `archiveRecoveryAvailable: true`。
  - `stop` / `panic`：经原 owner 认证控制通道以单次 `operationId` 触发原停止闩锁并等待已保存关闭回执，禁用裸 PID/固定 unit 名兜底；仅 `ownerOutcome.phase === 'closed'` 返回 `closed`。
  - `handoff`：与只读 `lb maintenance` 分离，钉扎当前 `runtimeInstanceId`/`epoch` 后请求显式替换并核实新 runtime、epoch+1、同端口、原归档锁守恒、旧 MCP 退出、`controllerUnitReplaced=false` 与 `/healthz` `200`。
  - `restart`：先盘点 `active-jobs`，有运行中作业或状态不明直接拒绝（`NATIVE_ENTRY_ACTIVE_JOBS_REFUSED` / `NATIVE_ENTRY_RESTART_BLOCKED`）；先核实 `closed` 再在新代次目录启动，不接管或重放旧运行态。
  - `jobs` / `job`：停机后消费已核实关闭回执进行只读归档列举与 UTF-8 字节分页查询。
- **本机验证与审计**。新增 [P3 Native 入口集成回归](test/native-entry.test.cjs)（3/3，实测真实 Node 进程、私有 socket、MCP SDK 与替身 manager），覆盖缺 ACK/公网/`lb start --native` 拒绝、`start`→`status`→活跃作业阻止 `restart`→`handoff`（同端口/新 runtime/原运行作业跨交接完成且单次执行）→`stop`→停机只读 `native-jobs`/UTF-8 分页→新代次 `restart`+`panic`，以及启动失败冻结与 Worker 异常失活撤下 `ready`。合并 7 组串行回归（`native-entry`、`worker-entry-lifecycle`、`worker-backend-optin`、`bridge`、`release-prep`、`entry-wiring-readiness-check`、`worker-native-mcp`）**60/60 通过**（0 失败、0 跳过）；另跑 `p2-consistency-audit.test.cjs` 录得 7 项既有历史根路径 `PROJECT_PLAN.md` 迁移缺口（非本批回归）。`npm run check`、`git diff --check` 通过；`scripts/entry-wiring-readiness-check.cjs --check` 维持 `productionEntryWired=true` 与既定门禁；P2 原审计 **21/29（exit 1）**，映射实际计划路径 **28/29**（`startup-abort-production-unarmed` 与 `check-list-complete` 均通过，仅余未提交源码门禁）。受管临时根只读盘点为 25 项既有满龄目录、0 项未满龄、0 清理失败、删除 0 项。全程无 Git 写入、真实 systemd unit 写操作或外部客户端操作。
- **剩余门槛**。P3 本机入口与宿主协调已闭合；在隔离 user manager 上经正式 `lb native-*` 入口采集真实三角色代表性实机证据见 §5.2，真实客户端矩阵进入 P4（§6）。

### 5.2 P3 实机批次 · 隔离 user manager 正式 `lb native-*` 入口取证（2026-12-01）

- **授权与环境指纹**。按本次单次隔离实机授权，在当前 RK3588 `lubancat`（UID **1000**、arm64、Linux `5.10.160`、Node `v24.21.0`、systemd `245.4-4ubuntu3.24`、boot ID `4ab837d1-56be-4d70-94d1-9f7c3696707d`）上执行一次。基线 HEAD `774364be9dd7cf798ba7821e1ce09527eed1a89e` 加当前工作树；入口关键文件 SHA-256：`src/native-entry.cjs` 为 `e4f7e8f436a18d8432601738cdf662c98b495def636d2661a4dab1c81d1e2693`，`scripts/native-entry.cjs` 为 `6ca163f445465e33816b6e0de473e49e5de697b5f2fe9bb3a5a0229fbe88028a`，`scripts/lb` 为 `41c176fc88010981361d1bf17bc93ded73e9530d3ce6de515c303d4e25fbee91`。独立私有根为受管目录 `~/.local/share/localbridge-test/tmp/.lb-ns-3YA4sx`（0700），不触碰 `~/.config/localbridge-linux/` 或业务 unit。
- **实际执行与核实结果**。
  - **正式入口启动与真实三角色**：`scripts/lb native-start --workspace p3-real-ws --duration-ms 90000 --ack I_UNDERSTAND_NATIVE_ENTRY_OPT_IN` 于北京时间 `18:19:54.869` 启动原 owner（PID `54958`），按原 ledger 启动三个真实 UUID transient user service（Worker `localbridge-worker-v2-0bf5bb47304c45318a05320f5d012932.service`、Controller `localbridge-controller-v2-ca5090927dce420089542ae12b0dc1ea.service`、Guard `localbridge-guard-v2-48aeebdf3be04ed4b9b5ef8afcd724b2.service`）及 controller 托管的唯一 MCP 前台（`127.0.0.1:40485`、`runtimeInstanceId=b7896171-e4b4-4aa5-afc2-22d5f3d6270c`、`epoch=1`），`lb native-status` 报告 `ready`。
  - **真实 MCP 受理与沙箱作业**：经真实 MCP 客户端完成 `initialize`、`connection_info`、`write_file` 与 `run_command`，在真实 Worker 沙箱内受理作业 `0f903e3e-cd9a-4917-8578-e37ae4da0661`（`workerRuntimeInstanceId=6dc4caae-16af-445a-bf8a-41b578ce9ceb`、`executionMode=sandbox`，运行 25.014 秒后按自身 `timeoutSeconds=25` 终止并确认落盘 `archiveState=complete`）。
  - **到期自动收尾与三角色回收**：因外层临时驱动脚本将 `ledger.json` 误写为 `instance-ledger.json` 提前中止，本次单次运行未进入外层显式 `lb native-handoff` 与 `lb native-stop` 调用；但原 owner 进程严格按原截止时间 `T=18:21:24.866` 自动收尾，于 `18:21:26.397` 完成 E2 闭合并发布 0600 `owner-maintenance-closed.json`（`ownerOutcome.phase=closed`、`terminalCleanupVerified=true`、`sessionResourceCleanupVerified=true`、`controlCleanupVerified=true`、`operationResultsVerified=true`、`failureStages=[]`、`receiptPublished=true`）。事后 `systemctl --user show` 核验三个 UUID unit 全部为 `LoadState=not-found` / `ActiveState=inactive` / `MainPID=0`，`jobs/.lock` 已消失，业务 `localbridge-linux.service` 前后均为 `not-found` 未受影响。
  - **停机后只读归档恢复**：`lb native-status` 报告 `state=closed`、`archiveRecoveryAvailable=true`；`lb native-jobs`、`lb native-job` 与 `attachNativeClosedArchiveBackend()` 只读 MCP 应用均成功读回该确认作业（`kind=native-worker-archive-v1`、`shutdownVerified=true`、`readOnlyRecovery=true`、`historyRecovered=true`、`sourceRuntimeInstanceId=6dc4caae-16af-445a-bf8a-41b578ce9ceb`）。
- **第二次授权运行（完整交接与显式停机闭环）**。修正驱动脚本文件名后按再次点名授权，在独立隔离目录 `~/.local/share/localbridge-test/tmp/.lb-ns-9HE5bO`（0700）执行一次完整端到端取证，报告 `evidence-p3-real.json`（0600，SHA-256 `9fef5628dee00a5de0d5ac48d646ea0ea75d72cc813cbb4d998f0aa05abd5770`）。整轮北京时间 `18:39:14.651–18:39:37.893`，墙钟 **23.242 秒**、单调钟 **23.242271 秒**，均在 51 秒硬上限内，原 T 为 `18:40:44.976`。
  - **启动与三角色**：`lb native-start` 启动真实三角色（Worker `localbridge-worker-v2-0e52c85e7f02440a940eb7c146b8b2cd.service` PID 56540、Controller `localbridge-controller-v2-ce8c18f58b1345fc9f8dad546d76112a.service` PID 56562、Guard `localbridge-guard-v2-2a1c729fd5c3422cabcd030c194fb505.service` PID 56574）与唯一 MCP 前台（`127.0.0.1:40465`、`runtimeInstanceId=31de5546-7bfc-4d0c-bf8a-0bd2d1cfd421`、PID 56714、`epoch=1`），`lb native-status` 为 `ready`/`health=ok`。
  - **真机 `lb native-handoff`**：在沙箱作业 `2dc01733-67c2-495e-83ab-c27224adb844` 运行期间执行 `lb native-handoff`，同端口 `40465` 替换为新 MCP 子进程（`runtimeInstanceId=df432718-f06e-4e9b-8817-a676b5157644`、PID 56779、`epoch=2`），核实 `archiveLockPreserved=true`（`.lock` `dev`/`ino` 不变）、`oldMcpExitVerified=true`、`controllerUnitReplaced=false`、`workerGenerationId=0e52c85e-7f02-440a-940e-b7c146b8b2cd` 不变；交接后新 MCP 会话查得原 `jobId` 仍 `running`，释放屏障后完成并返回 `P3-REAL-OK-中文\n`，执行计数文件 `counter` 为 `x`（严格一次、零重放）。
  - **真机显式 `lb native-stop` 与停机只读恢复**：`lb native-stop` 返回 `state=closed`、`ownerOutcome.phase=closed`、`terminalCleanupVerified=true`、`sessionResourceCleanupVerified=true`、`controlCleanupVerified=true`、`operationResultsVerified=true`、`failureStages=[]`，owner 进程以 `code=0` 退出；事后三个 UUID unit 全部为 `LoadState=not-found` / `MainPID=0`，`jobs/.lock` 已消失，业务 unit 前后均为 `not-found`。`lb native-status` 为 `closed`/`archiveRecoveryAvailable=true`；`lb native-jobs`、`lb native-job --log-offset 0 --log-bytes 12`（在 UTF-8 边界截于 11 字节、`hasMore=true`）与 `attachNativeClosedArchiveBackend()` 只读 MCP 应用均读回原确认作业与完整中文日志。
- **边界**。两次授权运行分别覆盖原 T 自动到期与显式交接/显式停机闭环，均保留 `admitted=false`、`deploymentReady=false`、`automaticReplay=false` 与 `private: true`，不构成 C2 产品准入结论。P3 阶段目标已闭合，下一步进入 P4（§6）主流客户端与传输实测矩阵。

### 5.3 P3/P4 产品入口完备化批次 · 固定端口、地址输出、停机只读归档 MCP 服务与实时撤权闭环（2026-12-02）

- **背景与产品差距裁定**。基于 `645bf0c72b6e6f3b381b93e8bdaad39b9600b4d6` 审计复核，Native 核心执行与生命周期已闭合，但面向日常运维及下一阶段云端网页客户端（ChatGPT 网页 / Gemini Spark）端到端验收仍存在四项产品入口缺口：① `worker-product-controller` 初始仅支持随机端口（`port=0`），无法固定回环端口对接本地配置或已授权外部隧道，重启与停机归档恢复也无法保持同端口连续性；② `attachNativeClosedArchiveBackend()` 仅限测试代码直接调用，`scripts/lb` 无停机只读归档 MCP 服务入口，导致真实网页客户端无法在 `lb native-stop` 后经 MCP 验证 EV-03 只读归档恢复；③ 缺少 `lb native-url` 地址查询与 `lb native-build-transport` 幂等构建入口，用户文档 [COMMANDS.md](COMMANDS.md) 亦未覆盖 `lb native-*`；④ `startNativeEntry` 仅在启动时单次拷贝 `workspaces.json` 至 `prototype.json`，运行期或停机后通过 `lb disable`/`rotate`/`set-commands` 等撤权未能实时联动 Native 会话与停机归档访问。
- **工程交付**。
  - **确定性回环端口与端口冲突闭环**：在 [产品作用域](src/worker-product-scope.cjs)、[产品会话](src/worker-product.cjs)、[产品控制器](src/worker-product-controller.cjs)、[Native 工厂](src/worker-native-product.cjs)、[Native 入口协调器](src/native-entry.cjs) 与 [Native CLI](scripts/native-entry.cjs) 贯通可选 `--port <0..65535>`（默认 `0` 保持兼容）。指定固定端口时，首次 `open`、`lb native-handoff` 与 `lb native-restart` 均钉扎并核实同一回环端口；端口被占用时触发原 E2 启动收尾（`startupCleanup.phase=closed`）并以 `failed` 关闭，绝不静默漂移端口。同时修复 `native-entry` 对 `owner-maintenance` 100ms 软轮询 `pending` 状态的单次采样竞态及启动后置校验异常时的 `session.stop()` 收尾闭合。
  - **停机后同端口只读归档 MCP 服务（`lb native-archive-mcp`）**：新增 `serveNativeEntryArchive()` 与 `scripts/lb native-archive-mcp`（须显式 `--ack I_UNDERSTAND_NATIVE_ENTRY_OPT_IN`，拒绝公网参数），仅在核实 `closed` 且 `archiveRecoveryAvailable=true` 时消费原关闭回执挂载 `native-worker-archive-v1`，默认自动复用原会话记录的回环端口（支持 `--port` 覆盖与有界 `--duration-ms`），核验 `/healthz` `200 read-only-archive` 后对外提供只读 Coding/归档查询工具集，全程零写锁（不创建 `jobs/.lock`）、零 Worker 子进程，支持 `SIGINT`/`SIGTERM`/到期干净退出。
  - **安全地址输出与传输组件幂等准备（`lb native-url` / `lb native-build-transport`）**：新增 `resolveNativeEntryUrl()` 与 `scripts/lb native-url`，状态文件继续零 token 落盘；仅在操作者显式执行且实时核验 `/healthz`（区分 `live` 与 `read-only-archive` 模式）及当前 `workspaces.json` 授权一致后输出完整 URL，可选 `--origin https://<host>` 严格校验纯 HTTPS Origin（无路径/查询/凭据）以供获授权隧道窗口拼装连接地址。新增 `prepareNativeTransport()` 与 `scripts/lb native-build-transport <abs-dir>`，首次在 0700 目录构建 `READY=1` 组件、后续幂等校验摘要，遇到非预期文件立即拒绝且不覆盖。同步补充 [scripts/lb](scripts/lb) 分发与 [COMMANDS.md](COMMANDS.md) 运维说明。
  - **运行期与停机后 `workspaces.json` 实时撤权联动**：`startNativeEntry` 记录原 `configPath` 并建立有界配置看门狗（250ms），一旦检测到 `workspaces.json` 中目标工作区被禁用、移除、轮换 token 或变更执行权限，立即原子收紧 `prototype.json`（`enabled=false, commands=false`）并触发 `session.stop('revoked')` 终止在途沙箱作业、完成 E2 关闭且封锁后续归档恢复。停机状态下 [worker-mcp.cjs](src/worker-mcp.cjs) 的 `attachNativeClosedArchiveBackend`、`inspectNativeEntry`、`listNativeEntryJobs` 与 `readNativeEntryJob` 同步核验原 `configPath`，停机后轮换 token 或禁用工作区立即使 `/healthz` 返回 `503` 并拒绝 MCP/CLI 归档读取。
- **验证与审计**。
  - 扩展 [test/native-entry.test.cjs](test/native-entry.test.cjs) 至 **6/6 通过**，与 [test/p4-mcp-sdk-conformance.test.cjs](test/p4-mcp-sdk-conformance.test.cjs)（**2/2**）及 8 组关联套件（`worker-native-mcp`、`worker-product`、`worker-native-product`、`worker-backend-optin`、`worker-entry-lifecycle`、`bridge`、`release-prep`、`entry-wiring-readiness-check`，**113/113**）合并 10 组串行回归 **121/121 全部通过**（0 失败、0 跳过；首跑定位并修复 `queryOwnerStatus` 软轮询 `pending` 竞态后整组一次通过）。
  - `npm run check`、`git diff --check` 通过；`npm run temp:clean` 只读盘点 `retainedTooNew=0`、`failures=[]`（既有满龄 27 项不变，无新增残留）。
  - `node scripts/p2-consistency-audit.cjs --audit` 为 **28/29**（`check-list-complete`、`doc-links-resolve`、`no-overclaim`、`startup-abort-*` 等 28 项全绿，唯一红项为 `no-production-source-changes` 检出本批尚未获授权提交的 6 个 `src/*.cjs` 文件：`src/native-entry.cjs`、`src/worker-mcp.cjs`、`src/worker-native-product.cjs`、`src/worker-product-controller.cjs`、`src/worker-product-scope.cjs`、`src/worker-product.cjs`；`source-change-baseline-check.cjs --baseline` 按原规则报告 `unattributed`）。`entry-wiring-readiness-check.cjs --check` 维持 `productionEntryWired=true`、`productionEntrySelected=false`。注意宿主当前 `localbridge.service` 与 `localbridge-tailscaled.service` 处于活跃运行态（`rollout-design-review.cjs --check` 如实报告 `production-units-inactive=false`），本轮严守授权边界未触碰任何真实 systemd 服务、配置或公网隧道，保持 `admitted=false`、`deploymentReady=false`、`allowStop=false`、`private: true`。

## 6. P4–P5 · 客户端验收与可选后端准入

### 6.1 P4 · 主流客户端与传输矩阵

当前 [server.cjs](src/server.cjs) 提供 loopback 上的 Streamable HTTP（JSON 响应）及 `/mcp/<token>`/workspace token 鉴权；没有正式通用 stdio、旧 HTTP+SSE 或 OAuth 服务端。以私有 Streamable HTTP 为首条应用链路。确需 stdio 时，做薄的本地前端适配同一应用权限与同一后端，stdout 只承载 MCP 帧，客户端 EOF/退出只关其连接。旧 SSE 仅在确认现有客户端需求时规划独立兼容传输及协议差异测试。所有新传输须保持同一工具目录、工作区授权、错误格式与审计。路径令牌视为秘密并脱敏。标准认证需要时增加独立认证边界，将核实的主体和作用域映射到显式批准的工作区；保留 Origin、访问期限、撤权和公开入口拒绝。参见 [MCP 传输规范](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) 与 [认证规范](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)。

| 客户端 | 官方连接方式、认证与配置 | 本项目适配、实测状态与依赖 |
|---|---|---|
| ChatGPT 网页自定义 MCP | 使用目标工作区允许的自定义 MCP 功能，经可达的 HTTPS Streamable HTTP 扫描工具和调用 | 普通 Jobs 及 Prototype 有历史网页实测。Native 在获授权的标准 HTTPS 443 Funnel 隔离窗口完成 EV-01／EV-02／EV-03，归档工具目录的网页缓存差异见 §6.2.7。批次 2 的入口改动有本机回归证据，当前版本的真实公网交接另行取证。 [ChatGPT 接入说明](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) |
| OpenAI Codex CLI / IDE | `config.toml` 的 `[mcp_servers.<name>]` 或 `codex mcp` 配置。`command`/环境变量用于 stdio，`url` 用于 Streamable HTTP，可配置 Bearer 或 OAuth；检查实际执行器所在网络与项目可信配置 | Native **待验证**。本机已盘点到 `codex-cli 0.172.0`（`/home/cat/.local/bin/codex`），场景 B 优先对主机 B 的私有 Streamable HTTP 开展协议和 Token 鉴权验证，真实跨主机窗口另行授权。配置 Bearer/OAuth 时复测鉴权映射和实际握手。 [Codex MCP 官方文档](https://developers.openai.com/codex/mcp) |
| Gemini CLI | `settings.json` 中 `mcpServers` 或 `gemini mcp add`；`command` 是 stdio、`httpUrl` 是 Streamable HTTP、`url` 是旧 SSE。远程可用 headers、OAuth，工作区信任和工具确认需按实际版本核对 | Native **待验证**。本机未安装 `gemini` CLI，需安装/授权环境后首测 `httpUrl` 回环，再测通用 stdio；旧 SSE 按实际需求、独立证明兼容性。记录 Gemini 对 schema 的处理和响应渲染。 [Gemini CLI MCP](https://geminicli.com/docs/tools/mcp-server/) |
| Gemini 网页自定义应用（Spark） | 在具备资格的账号上通过 Connected Apps 添加 MCP URL，以实际测试核实认证、工具发现和写确认 | Native **待验证**。优先验证现有工作区 Token 和获授权的 HTTPS 入口。仅当实际客户端要求额外认证时记录阻塞并单独评估。 [Gemini Spark 官方帮助](https://support.google.com/gemini/answer/17209137) |
| Google Antigravity IDE / CLI | IDE 用 MCP Store 管理和 raw config；CLI 用 `/mcp` 或全局/工作区 `mcp_config.json`。本地 stdio；远程 Streamable HTTP 用 `serverUrl`（`url` 别名），CLI 无旧 SSE/`httpUrl` 支持。可配置 headers，按版本验证 OAuth PKCE、CIMD/DCR 或手工客户端 | Native **待验证**。本机已盘点到 `agy 1.5.20`（`/home/cat/.local/bin/agy`），场景 B 优先验证对主机 B 的私有 Streamable HTTP 访问，真实跨主机窗口另行授权。 [Antigravity MCP 官方文档](https://antigravity.google/docs/mcp?tab=ide) |
| 其他标准 MCP 客户端 | 按实际版本和传输、认证和网络逐项登记，先用独立 MCP SDK 客户端做规范核对 | 官方 `@modelcontextprotocol/sdk` **v1.32.2**（`Client` + `StreamableHTTPClientTransport`）一致性回归 **通过（2/2，本机）**，详见 §6.2.1；真实第三方客户端另选实际可用代表单独记录。支持声明限定到已验证版本和传输。 [MCP 传输规范](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) |

### 6.2 P4 · 每个真实客户端的验收

依赖 P3 已核实的私有应用入口和客户端运行环境。源码范围是 `server.cjs`、`bridge.cjs`、`worker-entry-lifecycle.cjs`、鉴权/会话及必要的薄传输适配。无可用云端环境时，私有 HTTP 及本机客户端可先验收；必须对外开放时，单独查证 TLS、凭据隔离、租期、网络暴露面、外部日志与断开收尾，保留现有公网安全拒绝。单元覆盖配置判定、协议/认证错误和敏感字段脱敏；集成以 SDK 检查 `initialize`/ `notifications/initialized`、`tools/list`、`tools/call`、协议版本和 session 头、支持的响应类型、超时、错误及重连。真实 systemd 用 P3 的正常入口实机矩阵建立原 Worker/owner/终态基线；获授权后客户端取证关联该类真实 Native 入口。

1. 固定客户端版本/产品面/计划、权限、传输、认证模式、后端、源码 SHA/sourceId、环境与脱敏请求关联号。采集 initialize、原始 tools/list/schema/注解、典型 tools/call 结构和客户端可见结果。无法从网页获得原始协议时，经授权用服务侧脱敏记录交叉证明，并逐项标明观察方式。
2. 用隔离工作区验证读、版本化写及拒绝、沙箱长命令取得 jobId/轮询、日志分页、业务非零退出、超时、取消及授权撤销。长命令用有界同步屏障取得交接前 MCP 身份和 running，执行显式维护并重新 initialize；采新 MCP 身份、原 Worker/代次/T/锁及释放前原 jobId running，释放后完成并读原归档，以单次计数核实无重放。另测普通 MCP 断开重连、重复查询、归档恢复和故障后的不确定结果。核实命令实际由 MCP 后端执行，避免客户端本地工具代做。
3. 在独立样例验证 Worker 意外退出、入口拒绝继续执行及 `lb stop` 后 manager/原进程/递归 cgroup/端口/归档状态。真实负向动作必须处于已授权的隔离范围。权限撤销和连接丢失后禁止重发不确定调用，按原 jobId 或同次关联对账。每种支持的客户端/传输组合分别记录 **通过 / 预期拒绝 / 失败 / 待验证**、缺项、回退结果和复测条件。失败保持受影响路径关闭，客户端配置由获授权的操作者移除或恢复；后端回退依 P3 原代次核实流程。

客户端账号/安装及配置、凭据、外部数据操作、私有隧道、以及真实公网分别请求授权。无法取得实际环境时，记录原因、所需账户/版本/网络、负责人和补测项；SDK 和历史网页报告仅计各自证据。提交 P5 的是每行可复现的配置说明、脱敏协议记录、作业/交接时间线、关闭核对以及未验证项。云端客户限制只阻塞对应支持声明。若必需客户端仍未验证，由 owner 决定先发布已验证的私有可选范围还是保持整体冻结；完整目标的实际客户端清单继续保留待验证项。

#### 6.2.1 P4 本机批次 · 官方 MCP SDK 协议一致性与客户端环境盘点（2026-12-01）

- **官方 SDK 一致性实测**。新增 [P4 SDK 一致性回归](test/p4-mcp-sdk-conformance.test.cjs)，使用官方 `@modelcontextprotocol/sdk` **v1.32.2** 的 `Client` 与 `StreamableHTTPClientTransport` 对接 P3 Native 入口（`startNativeEntry` / `handoffNativeEntry` / `stopNativeEntry`）及停机只读归档后端（`attachNativeClosedArchiveBackend`），**2/2 通过**（0 失败、0 跳过；首跑因 `coding-main-catalog.json` 的 `tools` 为键值对象而非数组触发测试脚本读取错误，修正后整组通过）：
  - **传输与鉴权边界**：核实 `Origin` 跨域请求 `403`、错 token `404`、未初始化直调 `400`、无效 `Mcp-Session-Id` `404`；官方 SDK 自动完成 `initialize` + `notifications/initialized` + session 头管理与 `terminateSession()`。
  - **16 工具目录与读写/命令契约**：与 [coding-main-catalog.json](test/fixtures/coding-main-catalog.json) 精确对齐且不泄漏 `submissionId`；覆盖 `write_file`/`apply_patch`、`STALE_FILE`/`PATCH_CONFLICT`、业务非零退出（`exit 7`）、命令超时（`reason=timeout`）、EV-01 断连重连取消（`reason=cancelled`）。
  - **EV-02 屏障交接与 EV-03 停机只读恢复**：长命令屏障同步下执行 `handoffNativeEntry`，核实同端口、新 MCP `runtimeInstanceId`、原 Worker/代次/原 T/`.lock` inode 守恒、释放前原 `jobId` 仍 `running`、释放后 UTF-8 分页完整还原 `SDK-HANDOFF-UTF8-中文\n` 且 `counter=x`（零重放）；`stopNativeEntry` 闭合后经官方 SDK 客户端验证只读归档工具集（无写/执行工具）与 `historyRecovered=true`。
  - **异常退出拒绝**：独立用例强杀 Worker 后 `/healthz` 返回 `503`、`inspectNativeEntry` 撤下 `ready`、SDK `run_command` 拒绝且工作区零副作用。
- **本机客户端环境只读盘点**。本机 `lubancat` 可用本地 CLI 为 `codex-cli 0.172.0`（`/home/cat/.local/bin/codex`）与 `agy 1.5.20`（`/home/cat/.local/bin/agy`）；未安装 `gemini` CLI；ChatGPT 网页与 Gemini Spark 需外部账号及获授权的 HTTPS/私有隧道入口。遵循不擅自修改用户客户端配置或发起外部调用的约束，真实客户端接入实测留待点名授权后按表逐项记录。
- **静态与边界**。`npm run check`、`git diff --check` 通过；受管临时根只读盘点无新增未清理残留（不含前两轮有意保留的真机取证根）。本批证据等级为「官方 MCP SDK 本机一致性」，不替代真实 CLI/网页客户端实测，亦不改变 `admitted=false`、`deploymentReady=false`、`private: true`。

#### 6.2.2 P4 云端网页客户端验收准备批次 · 服务端脱敏对账取证与双网页客户端规程（2026-12-02）

- **阶段推进边界与独立交付目标**。下一阶段核心任务为云端网页客户端（ChatGPT 网页版与 Google Gemini Spark）自定义 MCP 端到端实测及本批代码 Git 归档；因 Git 提交/推送、真实 `systemd --user` 单元启停、公网/私有隧道开放及外部云端账户交互均属须由用户单独点名授权的操作边界（且宿主当前 `localbridge.service` 与 `localbridge-tailscaled.service` 处于活跃态），本批次先行闭合 §6.2 要求的**服务端脱敏协议/审计交叉证明工具链**与**双网页客户端标准验收规程**，消除云端网页端隐藏原始协议层带来的取证盲区。
- **服务端只读脱敏取证与跨层对账（`lb native-evidence`）**。在 [Native 入口协调器](src/native-entry.cjs)、[Native CLI](scripts/native-entry.cjs)、[scripts/lb](scripts/lb) 与 [COMMANDS.md](COMMANDS.md) 新增只读 `inspectNativeEntryEvidence()` 与 `scripts/lb native-evidence [--entry-dir <dir>] [--config <file>] [--port <n>] [--probe <rel-path>] [--capture-protocol]`：
  - **跨层执行与生命周期对账**：在可选协议探针发起前先行采样私有 `mcp-audit.jsonl`、`worker-audit.jsonl`、`archive-mcp-audit.jsonl`、`command-submissions/` 与 `owner-maintenance-closed.json`，不污染客户端调用计数；自动核验 `backendExecutionVerified`（MCP 受理的全部 `run_command` `jobId` 均在当前 Native Worker 内真实执行，排除云端客户端本地容器代跑）、`submissionJournalConsistent`、EV-02 `handoffs` 链（`previousMcp`→`currentMcp`、`archiveLockPreserved=true`、`controllerUnitReplaced=false`）、`closedReceiptVerifiedIfClosed`、`archiveLockReleasedIfClosed` 以及停机后归档只读查询轨迹。
  - **双模式原始协议脱敏快照（`--capture-protocol`）**：针对网页端隐藏原始 JSON-RPC 层的限制，支持在 `live`（16 项工具、`native-worker-mcp-v1`）与 `read-only-archive`（12 项只读工具、`native-worker-archive-v1`）两种回环监听状态下执行只读握手，采集原始 `tools/list` 目录/必填入参/注解、`connection_info` 的 `_meta.localbridge.requestId`、以及缺失文件探针的 `isError` + `structuredContent.error` + `content[]` 序列化，完成后立即 `DELETE` 临时会话。
  - **硬脱敏断言**：不输出文件内容或命令标准输出正文，序列化前强制校验零 token 与零 `/mcp/<64-hex>` 泄漏（违例直接以 `NATIVE_ENTRY_EVIDENCE_REDACTION_FAILED` 拒绝输出）。
- **双云端网页客户端标准验收规程与提示词**。新增 [P4 云端网页客户端验收方案与提示词](docs/NATIVE_CLOUD_WEB_MCP_TEST_PROMPT.md)（`0600` 权限，位于 `.gitignore` 覆盖的 `docs/`），提供从隔离工作区初始化、`lb native-build-transport`、`lb native-start --port 6799`、受控 HTTPS 隧道接入、在线与归档双阶段 `--capture-protocol` 取证、ChatGPT 网页版 / Gemini Spark 通用的「在线 16 工具 + 乐观锁 + 沙箱隔离 + EV-01 + EV-02 屏障交接」与「EV-03 同端口停机只读归档恢复」两段复制即用提示词，到最终 `lb native-evidence` 服务端脱敏对账及零残留收尾的完整操作闭环。
- **验证与审计**。
  - 新增端到端取证对账回归，[test/native-entry.test.cjs](test/native-entry.test.cjs)（**7/7 通过**）与 [test/p4-mcp-sdk-conformance.test.cjs](test/p4-mcp-sdk-conformance.test.cjs)（**2/2 通过**）串行复跑 **9/9 全部通过**（0 失败、0 跳过）。
  - `npm run check`、`git diff --check` 通过；`npm run temp:clean` 只读盘点 `retainedTooNew=0`、`failures=[]`（无新增残留）。
  - `node scripts/p2-consistency-audit.cjs --audit` 维持 **28/29**（28 项全绿，唯一红项仍为 `no-production-source-changes` 检出 §5.3–6.2.2 尚未获授权提交的同一组 6 个 `src/*.cjs` 文件；模拟干净工作树为 **29/29 `ready=true`**）。全程未执行 Git 写入、真实 systemd 单元操作或隧道/外部客户端调用，保持 `admitted=false`、`deploymentReady=false`、`allowStop=false`、`private: true`。

#### 6.2.3 P4 隔离真机窗口 · 回环协议、远端接入阻塞与停机复核（2026-12-02）

- **真机在线证据**。授权窗口在 RK3588 上使用独立工作区与用户级三角色 transient unit。首次启动记录为 `pair-binding` 未核实，原记录保留。随后独立启动在 `127.0.0.1:6799` 达到 `ready`，原 T 为北京时间 15:48:59。`p4web/evidence-1-live-protocol.json` 在 15:25 采到 16 项 Coding 工具、`commandPersistence=worker-native`、`native-worker-mcp-v1`、请求关联号与结构化 `ENOENT`。采集时 MCP/Worker 审计中均无 `run_command` 作业，证据等级为真机回环协议。
- **远端接入阻塞**。Cloudflare Quick Tunnel HTTP/2 到边缘重复报 `TLS handshake with edge error: EOF`，无注册成功记录，随后核实本轮专用进程已退出。该结果归入待诊断的网络接入问题。ChatGPT 网页和 Gemini Spark 均待验证。本轮非秘密参数及 EV-02/EV-03 取证步骤见[验收规程](docs/NATIVE_CLOUD_WEB_MCP_TEST_PROMPT.md)。
- **终止与复核**。向原 owner 单次发起 `lb native-stop`，原 E2 回执为 `unknown` / `WORKER_SYSTEMD_PROCESS_CHANGED`（`failureStage=controller`），入口为 `unverified`。15:29 的 manager 日志记录原 controller 单元停止，三角色单元结果均为 `Succeeded`。事后独立观察原 owner 和三个 PID 均已退出，三个 UUID 单元均 `not-found`、原 cgroup 路径与归档锁均不存在，`6799` 无监听。业务 `localbridge.service` 与 `localbridge-tailscaled.service` 均保持 `active/running`。保留原结果与物理观察。归档尝试预期返回 `NATIVE_ENTRY_ARCHIVE_UNAVAILABLE`，本次真机 EV-03 待验证。
- **取证判定与复跑**。修正 `lb native-evidence` 总判定，只有入口状态为 `ready` 或 `closed` 且适用检查通过时才报告 `verified=true`。修复前后两份停机对账在私有状态根分别保留为 `evidence-2-stop-reconciliation.json` 与 `evidence-3-stop-reconciliation.json`。实测修复后的汇总为 `verified=false`。五组串行首跑 46/48，两个 Native entry 用例分别在固定端口冲突场景准备阶段和 P4 取证用例登记阶段失败，后者记录 `bootstrap-prepare/STEP_TIMEOUT`。连同失败态取证回归定向复跑 3/3。最终五组串行复跑 **48/48**（Native entry 7、SDK 2、Native MCP 3、两组审计测试 36），保留首跑结果。
- **审计**。`npm run check`、`git diff --check` 和规程里的 Bash 示例语法检查通过。P2 审计 28/29，唯一失败为 `no-production-source-changes`，对应仍未提交的同一组 6 个 `src/` 文件。入口审查保持 `productionEntryWired=true`、`productionEntrySelected=false`，发布评审为 `deploymentReady=false`。受管临时根盘点无清理失败，保留本轮隔离工作区及私有证据供复核。

#### 6.2.4 E2 停机观察复核与通用远程接入（2026-12-02）

- **原始证据与事后观察**。原 E2 已接受 guard READY，在 controller 阶段报 `WORKER_SYSTEMD_PROCESS_CHANGED`，持久化 `status=unknown` 和 `actionMayHaveCompleted=true`。controller 未退休，原 terminal lease 仍保留，缺少 `terminal-closed-v1.json`。后续观察支持物理资源已消失。归档只读入口仍需经过原 E2 已核实闭合及工作区授权检查，因此 `native-evidence` 汇总为 `verified=false` 符合契约。保留原回执和独立核验证据。
- **本机复现与修复**。Linux 5.10 的 cgroup v1 会为 `PF_EXITING` 进程在 `/proc/<pid>/cgroup` 报告 `/`，可早于 `stat` 显示 zombie。旧代码在第二次校验原 PID 和启动时刻之前把该样本判为进程变更。本机注入复现了同一失败码。原实机记录缺少瞬时 `/proc` 读数，无法唯一归因于该分支。[观察器](src/worker-systemd.cjs) 现在仅在 cgroup v1 根路径且二次 `stat` 证实同一 PID、原启动时刻与 `PF_EXITING` 时，交给原有的有界只读轮询重新采样。原 cgroup 递归为空、原代次和 manager 的核验仍须独立通过。权限、E2 配额及 51 秒窗口沿用原约束。 [Linux cgroup 实现](https://raw.githubusercontent.com/torvalds/linux/v5.10/kernel/cgroup/cgroup.c#L5494-L5514) · [Linux proc stat 实现](https://raw.githubusercontent.com/torvalds/linux/v5.10/fs/proc/array.c#L508-L532)
- **定向验证**。板上用普通子进程观察到原 PID 和启动时刻保持一致，退出后的 cgroup v1 路径为 `/`，且 `PF_EXITING` 已置位。观察器替身测试 **79/79**，含 7 个新增场景。E2 和 Native 入口定向回归 **6/6**，覆盖丢 ACK 零重试、残留、代次替换、保留单元、active/empty 拒绝及失败态取证。原记录的只读重算仍为 `verified=false` 和 `archiveRecoveryAvailable=false`。`npm run check`、`git diff --check` 通过。P2 审计 **28/29**，红项仍为 `no-production-source-changes`，当前工作树共有 7 个未提交的 `src/` 文件。受管临时根只读盘点无清理失败。
- **通用远程接入待交付**。当前 Native 入口只绑定回环，Native `publicMode` 和 Bridge 的 `WORKER_BACKEND_PUBLIC_REFUSED` 仍生效。先评审用已有网络接入连接该受管入口的方案，优先验证私有 Streamable HTTP，并明确公网场景所需的租期、Token 隔离和独立授权。验收覆盖固定 MCP Endpoint、单工作区绑定、原 owner 与原 T、撤权、断连及维护交接、停机后受控归档和不确定调用零重放。Cloudflare EOF 独立诊断。逐层记录回环 MCP、边缘注册、公网 HTTPS、客户端 MCP 会话和工具发现及实际执行。真实隧道或入口开放、隔离实机窗口、两个网页账号配置及实际工具调用均需单独授权。

#### 6.2.5 修复后 RK3588 隔离预检与后续交付顺序（2026-12-02）

- **已实测**。本次授权下，经正式 `lb native-*` 入口在 RK3588 上完成固定回环端口 `6799` 的 Native 预检。SDK 发现 16 项在线工具。原沙箱作业交接前后均为 `running`，原 Worker、代次、T 与锁 inode 守恒，计数 `x`。一次 E2 停机返回 `closed`，终态核实并释放，原 owner、三个角色 PID/cgroup、lease 和归档锁均已消失。同端口 12 项只读工具读回原作业，最终 `native-evidence` 返回 `verified=true`。两项业务服务 PID 前后相同。证据位于受管私有根 `~/.local/share/localbridge-test/tmp/.lb-ns-SbpPwn`，源码摘要见 `live-protocol.json`，总览及独立退出观察见 `loopback-summary.json` 和 `close-observation.json`。§6.2.3 的原始 `unverified` 保留。
- **通用网络接入诊断**。两组 Cloudflare 边缘各取一个 DNS 返回地址，TCP 7844 成功，经 `h2.cftunnel.com` SNI 发起的 TLS 握手均返回 EOF。该结果没有进一步确定断开位置。当前 Native 公网拒绝门禁有效，两端网页均待实测。 [Cloudflare 出站要求](https://developers.cloudflare.com/tunnel/configuration/)
- **后续开发任务与验收顺序**。① 先形成通用入口的单工作区绑定和生命周期契约，再经私有跨主机 Streamable HTTP 验证固定端点、正确/错误 Token、原 Worker 与 T、断连查询及撤权。② 并行诊断边缘 TLS EOF。公网阶段采用经过评审的通用 HTTPS 方案，验证唯一授权工作区、入口租期、脱敏、交接与停机后只读归档，沿用现有拒绝默认值。③ 入口就绪后按[验收规程](docs/NATIVE_CLOUD_WEB_MCP_TEST_PROMPT.md)分别联调 ChatGPT 和 Gemini，以网页作业 ID 对齐 Worker 执行与归档。只有完成对应证据后才进入 P5 准入裁定。
- **本轮回归**。公网拒绝与 MCP SDK 定向测试 **3/3**。`npm run check`、`git diff --check` 及规程内 7 段 Bash 示例语法检查通过。P2 审计 **28/29**，唯一红项为既有工作树源码改动。受管临时根只读盘点无清理失败，保留本轮证据和已分配的两个网页隔离工作区。

#### 6.2.6 通用 HTTPS 接入的实施边界（2026-12-02）

- **链路现状**。既有业务 Funnel 的公开 `/healthz` 实测 HTTPS 200，指向业务 `6793`。隔离 Native `6799` 无监听，公网拒绝定向测试通过。Funnel 是可达的通用传输候选，业务路由及工作区凭据不用于隔离验收。
- **下一处代码接线**。现有 `createApp()` 同时接收 Worker 后端和 `publicIngress`、`publicGuard` 或 `codingGuard` 时拒绝初始化。通用接入需要独立、显式的隔离入口契约，绑定单工作区、原 owner、代次和原 T，入口期限与原授权取较早值。只转交该工作区的 MCP 请求。以撤权、过期、回环服务失联和交接为负向用例，维持公网默认拒绝与原 E2 动作配额。在实现并验证该契约之前，隔离 Native 公网地址待交付。

#### 6.2.7 隔离 Native HTTPS 入口落地与公网 MCP 实测（2026-12-02）

- **实现与隔离边界**。新增 [隔离 HTTPS 入口](src/native-https-ingress.cjs)、[CLI](scripts/native-https-ingress.cjs) 及 `scripts/lb native-https-ingress|native-https-status|native-https-stop`，保留 `WORKER_BACKEND_PUBLIC_REFUSED` 与 `NATIVE_ENTRY_PUBLIC_REFUSED` 门禁不变。显式要求独立 ACK（`I_UNDERSTAND_ISOLATED_NATIVE_HTTPS_INGRESS`），仅允许 Tailscale Funnel 独立端口 `8443` 或 `10000`（硬拒绝 `443`），前台模式运行（无 `--bg`/永久配置），绑定单工作区、原 owner、代次与原 T，停机/失联/到期自动撤销路由并退出，支持维护交接短暂宽限。
- **公网实测与取证**。在 RK3588 受管隔离目录 `~/.local/share/localbridge-test/tmp/.lb-ns-BVX1EY` 启动 `p4-chat-02` Native Worker（`127.0.0.1:6799`）与独立 Tailscale Funnel `:8443`（`https://localbridge-rk3588-lab.tail71b277.ts.net:8443`）。实测：公网 HTTPS `/healthz` 返回 `200`（`status=development`）；官方 MCP SDK 经公网 URL 完成 `initialize`、`tools/list`（16 项工具与本地 `127.0.0.1:6799` 完全一致）、`workspace_info`（`p4-chat-02`）和 `connection_info`（`commandPersistence=worker-native`）；错误/缺失 Token 均返回 `404` 拒绝；`lb native-handoff`（epoch 2→3）后公网 16 项工具仍正常；入口退出后 `:8443` 公网连接超时无残留。
- **并发限制说明**。共享同一 `tailscaled` 实例时，日常业务 `localbridge.service` 内 `src/funnel.cjs` 的 `ownedRoute()` 校验 `Foreground` 仅含 1 条会话，故当第二条 `:8443` 前台会话出现后，业务 `localbridge.service` 主动平滑退出（`Succeeded`），未修改其 systemd unit 或业务工作区配置。
- **ChatGPT 网页端真实公网验收（`p4-chat-02`）**。实测发现 ChatGPT 网页自定义 MCP 出站仅放行标准 `443` 端口（`:8443` 未达本机）；经用户授权在空闲 `443` 端口以 `--allow-port-443` 启动隔离入口后，ChatGPT 网页成功接入并完成 **Step 1–4、EV-01 与 EV-02 显式维护交接**：发现 16 项工具，核实 `worker-native` / `native-worker-mcp-v1` / `sandbox`；完成路径逃逸拒绝、乐观锁（`sha256:` 前缀触发 `STALE_FILE`，裸 64 位零串触发 `VERSION_REQUIRED` 属格式校验）、补丁冲突、沙箱 `/tmp` 隔离、`~/.ssh` 遮蔽、非零退出/超时/取消；经本机 `lb native-handoff`（`M1=ebd1dab2...` → `M2=c9eef4b7...`，epoch 1→2）后 `W1=dce0b7dc...`、`G1=0d309bc9...`、`T1` 完全守恒，原屏障作业 `14f2af66-64d9-4a59-bc3b-d906cdee0afe` 保持 `running`、释放后分页还原 36 字节 UTF-8 输出且 `counter` 严格为 `"x"`（零自动重放）。停机后 `lb native-https-stop` 与 `lb native-stop` 均正常闭合（`routeRevoked=true`、`terminalCleanupVerified=true`），服务端 `lb native-evidence` 返回 `verified=true`（全部 5 项 checks 为 `true`），且网页 `jobId` 与 Worker 审计及归档完全对账。证据存于 `~/.local/share/localbridge-test/tmp/.lb-ns-BVX1EY/p4-chat-02-final-evidence.json`。
- **ChatGPT 网页端 EV-03 停机后只读归档恢复验收（`p4-chat-02`）**。在不重启 Native Worker、不恢复普通业务服务的前提下，通过 `lb native-archive-mcp`（`attachNativeClosedArchiveBackend`）挂载原 `p4-chat-02` 已关闭归档于 `127.0.0.1:6799`，并经 `lb native-https-ingress --allow-port-443 --archive-mode` 暴露标准 `443` 端口。公网官方 MCP SDK 预检确认服务端 `/healthz` 为 `read-only-archive`、`tools/list` 严格收敛为 **12 个只读工具**（`hasWriteOrExec=false`）。ChatGPT 网页端实测 **10 PASS / 1 REFUSED / 1 客户端缓存差异**：`native-worker-archive-v1`、`shutdownVerified=true`、`readOnlyRecovery=true`、`W1=dce0b7dc...`、`write=false`、`commands=false`、`commandMode=disabled` 均通过；`list_commands` 返回 6 条历史任务并命中 `14f2af66-64d9-4a59-bc3b-d906cdee0afe`（`historyRecovered=true`）；`get_command_output` 完整还原 36 字节 UTF-8 日志 `NATIVE-HANDOFF-OK-中文-p4-chat-02\n`；随机不存在 UUID 返回 `JOB_NOT_FOUND`（`retryable=false`）；`read_file("_p4_p4-chat-02/counter")` 返回 `"x"`。ChatGPT 网页 UI 仍显示 16 个工具属客户端插件缓存未刷新（服务端原始 `tools/list` 已独立实测为 12 个）。测试结束后已执行 `lb native-https-stop` 与停机清理，`routeRevoked=true`、`state=archive-closed`，`6799` 无监听、`tailscale serve` 无残留路由、无残留 Native transient unit。
- **验证与审计**。[定向用例](test/native-https-ingress.test.cjs) **4/4 通过**，`npm run check`、`git diff --check` 通过，P2 审计维持 **28/29**（唯一红项仍为未提交 `src/` 改动）。未引入 OpenAI Secure MCP Tunnel。

### 6.3 P5 · 独立验收与产品裁定 · M-P2-ROLLOUT-01

当前为待准入。依赖 P1 必要的 C1–C6 和异常范围、P2 普通 Jobs/Native 回归、P3 正常入口真机证据、P4 实际目标客户端证据。P1 的限定证据可先审；没有足够覆盖时维持原门禁。对 `M-P2-PRODUCT-03` 只保留历史本机完成；`M-P2-NATIVE-01` 按重新核定的生命周期交付独立结论；`M-P2-ROLLOUT-01` 继续分别管理 D1 原隔离证据、D2 正式入口、D4 客户端、D5 准入/发布。D3 双隧道属于独立部署阶段，历史门禁留待相应授权后更新。

- **评审范围**。`worker-terminal-review.cjs`、`rollout-design-review.cjs`、`entry-wiring-readiness-check.cjs`、`source-change-baseline-check.cjs`、`p2-consistency-audit.cjs`、发布检查和对应回归。独立审查保留原测试记录、失败条件、预期拒绝、证据等级、配额及来源，区分技术就绪、项目 owner 正式授权和上线能力范围。Native 运行报告、旧 verifier schema 与历史隔离记录保留原 false。正式可选状态以另有来源、版本和范围的准入记录及入口策略实现，禁止仅改布尔字段使实验证据看似已验收。
- **通过条件**。完整通过适用单元/集成与串行发布回归、`npm run check`、`git diff --check`、归因/静态审计；并发结果独立记录。对历史串行 **1988/1991、exit 1** 先重现和定位（旧登记竞争、历史入口断言和既有波动见归档），修复或由 owner 裁定发布范围，原 FAIL 保留。真实 systemd 与每个宣称支持的真实 MCP 客户端证据独立通过；失败退出、清理未核实、未知恢复、双后端、审计路径和公网拒绝均可复验。以 `run_command`、输出/列表/取消和 `connection_info.commandRecovery` 复核实际准入后一致性。
- **授权、回退与交付**。明确批准生产级可选范围、版本与已验证客户端/传输后才启用 Native 正式选项。研发、真实 unit 窗口、受限范围认可、C2 准入、入口选择、部署和 Git 发布分别授权。缺必要证据、权限或曾经关闭未核实即保持对应门禁。撤回可选能力时冻结新提交并核实原代次，保留归档和原作业查询，允许显式选择普通 Jobs。交付独立意见、准入记录、可重复运维说明、客户端支持矩阵和剩余事项。默认值、长期运行、双隧道/公网与生产发布各有独立决策。

#### 6.3.1 P5 独立验收复核与全仓串行回归汇总（2026-12-01）

- **全仓串行回归实测**。执行 `node --test --test-concurrency=1 test/*.test.cjs`（耗时约 93.1 分钟），共 **2150 项：2098 通过 / 51 失败 / 1 跳过（exit 1）**。跳过项为 `test/build.test.cjs` 的 x86_64 专用交叉编译用例（ARM64 预期跳过）。51 项失败按根因分类如下：
  1. **环境权限限制（31 项，非回归）**：`coding-funnel.test.cjs`（11）与 `funnel-trial.test.cjs`（20）均因工作树 `package.json` 为 `0664`（组可写）触发 `PUBLIC_UNTRUSTED_PATH` 安全拒绝。
  2. **历史计划路径迁移与未提交源码基线（16 项，非回归）**：`p2-consistency-audit.test.cjs`（7）与 `source-change-baseline-check.test.cjs`（8）因根 `PROJECT_PLAN.md` 已迁移至 `docs/PROJECT_PLAN.md` 报 `ENOENT`；`rollout-design-review.test.cjs`（1）因当前工作树存在 P1–P4 新改动报 `source-digests-recorded=false`。
  3. **架构语义变更导致的旧用例差异（2 项，待确认对齐）**：`worker-product.test.cjs:248` 与 `worker-native-product.test.cjs:523`（owner 意外死亡用例）仍按旧 Prototype 行为断言 MCP 子进程顺带停机 Worker；§4.6 切换 `worker-product-mcp.cjs` 为 `NativeBackend` 后，MCP 子进程仅解除附着而不代替 E2 停机 Worker，需按 Native 语义决定保持隔离或由 owner 死亡路径显式收口。
  4. **长跑时序波动（2 项）**：`worker-native-product.test.cjs:327`（pre-open 共享预算超时）与 `worker-owner-host.test.cjs:69`（后者在 §4.6 独立串行回归中已通过）。
- **只读静态与审计复核**。`npm run check`、`git diff --check` 均通过；`scripts/entry-wiring-readiness-check.cjs --check` 维持 `status=blocked`、`productionEntryWired=true`；`scripts/rollout-design-review.cjs --check` 维持 `deploymentReady=false`；`scripts/p2-consistency-audit.cjs --audit` 为 **21/29（exit 1）**，映射实际计划路径为 **28/29**（仅余未提交源码门禁）；`npm run temp:clean` 只读盘点 27 项满龄目录（含 P3 两份真机取证根）、0 项未满龄、0 清理失败、删除 0 项。
- **阶段准入结论与用户裁定（2026-12-01）**。
  1. **owner 死亡语义与时序复跑闭合**：在 [worker-native-worker.cjs](src/worker-native-worker.cjs) 独立看门狗中补入原 owner 存活核验（`live(ownerIdentity)`），使 Worker 在原 owner 意外死亡时自主停机，同时保持 MCP 子进程不发停机 RPC、不伪造 E2 许可。上述 2 项 owner 死亡用例与 2 项长跑时序波动用例定向串行复跑 **4/4 通过**（0 失败）。
  2. **客户端支持范围裁定**：用户明确授权后续开展**云端网页客户端（ChatGPT 网页 / Gemini Spark）**实测，**不开展**本机 CLI（`codex-cli 0.172.0`、`agy 1.5.20`）实测；对应条目在支持声明中保持不覆盖/不声明本地 CLI。
  3. **Git 保存与推送**：按用户明确授权，已将 P1–P4 全部代码与测试提交并推送至 `origin/main`（`ea893cd`）；随后用户将 `PROJECT_PLAN.md` 移回仓库根并纳入 Git 跟踪，已修复 117 处相对链接（0 断链），`scripts/p2-consistency-audit.cjs --audit` 恢复 **29/29（`ready=true`，exit 0）**，`p2-consistency-audit.test.cjs` 与 `source-change-baseline-check.test.cjs` 复跑 **36/36 通过**。仓库保持 `private: true`、`admitted=false`、`deploymentReady=false`、`allowStop=false`。
  4. **下一步（网页接入、Git 归档与准入裁定）**。按 §6.2.4 查清通用网络路径和 Native 入口的边界，再在获授权窗口分别完成两家网页客户端实测。Git 归档和可选后端正式准入分别由 owner 裁定。

#### 6.3.2 P5 批次 1 · Native HTTPS 入口编排和交接宽限（2026-12-02）

- **入口契约**。使用 `lb native-start` 管理原 owner 和回环 MCP，以 `lb native-https-ingress --transport serve|funnel` 显式附着前台 HTTPS。Serve 面向 tailnet 私有访问，默认 443。Funnel 面向授权的公网窗口，兼容默认 8443、支持 10000，443 要求额外的 `--allow-port-443`。两种传输均要求独立 ACK、独占空闲 daemon 和同一单工作区配置。已有业务 Funnel 的 daemon 即使端口不同也在启动前拒绝。前台会话 ID、HTTPS 模式、目标回环端口和工作区绑定在运行期间持续校验。入口使用自身前台进程撤销路由并查询核实。普通 Jobs 和 Bridge 继续按原公网门禁执行。[入口实现](src/native-https-ingress.cjs) · [运维命令](COMMANDS.md#native-https-入口)
- **交接边界**。从首次观察到同一工作区、原代次、原 Worker、原截止时间与同一回环端口的 `maintaining` 状态起，以单调时钟容忍 10 秒。恢复 `ready` 后重置计时。原 T 或入口租期先到即撤销。停机、owner 失联、工作区撤权、绑定不符和范围不可核实均触发撤销。保持 HTTPS 路由可以避免因超时重建入口。MCP 子进程换代期间客户端可能需要重新连接，原作业用 jobId 查询。对只读归档复核关闭证明、授权和监听健康；旧版入口状态缺少 supervisor 身份时使用原前台终端退出。运维命令同时记录 `expectedVersion` 的 `sha256:` 格式。
- **本机验证**。Native 入口、HTTPS、官方 SDK 和 MCP 定向串行 **26/26**，最终版 HTTPS 独立复跑 **14/14**。普通 Jobs、业务 Funnel、Prototype opt-in 与 release-prep 串行 **66/66**，审计和入口门禁回归 **59/59**。`npm run check` 与 `git diff --check` 通过。P2 实际审计 **28/29**，唯一红项是 `no-production-source-changes`，归因检查将本批 `src/native-https-ingress.cjs` 记为 `unattributed`。仅注入空 Git 状态时为 **29/29**。入口评审仍为 `blocked`，发布评审为 `deploymentReady=false`。真实公网连续性与跨主机私网 Serve 待获授权后独立取证。
- **后续批次**。批次 2 完成发布串行回归和历史失败定向收口。跨主机私网验证按实际支持范围安排，Gemini 本轮跳过。批次 3 汇总限定 C1–C6、51 秒窗口、入口回退、ChatGPT 网页证据与已验证范围，提交 owner 确认准入和版本。普通 Jobs 作为默认后端，Native 只在准入裁定后成为正式显式选项。

#### 6.3.3 P5 批次 2 · 回归收尾与公开仓库安全检查（2026-12-02）

- **首轮 51 项失败复核**。以 §6.3.1 的历史记录、提交与上一批串行回归为证据。原始全仓 TAP 未在现有仓库和已检索的受管测试日志中找到，保留原来的 51 项失败计数。

  | 数量 | 归因 | 当前证据 |
  |---:|---|---|
  | 31 | 工作树 `package.json` 为 0664，公网路径守卫按预期拒绝 | 当前 `package.json`、`package-lock.json` 均为 0644。批次 1 普通 Jobs／Funnel／发布组合 66/66 覆盖相同的 Funnel 测试文件 |
  | 15 | 根计划临时迁移导致审计测试引用路径失效 | `645bf0c` 恢复根计划和链接，批次 1 审计组合 59/59 |
  | 1 | 当时未提交的 P1–P4 源码导致发布审计基线判定失败 | 批次 1 审计组合 59/59 覆盖该文件。当前工作树源码门禁见本段实测 |
  | 2 | owner 意外死亡后，原 Worker 的独立退出链缺失 | `ea893cd` 中可核实原 owner 存活看门狗。原断言继续要求退出且不制造 E2 许可，§6.3.1 定向复跑覆盖两项 |
  | 2 | 长跑时序波动，涉及 pre-open 共享预算与 owner host 交接 | §6.3.1 定向复跑覆盖两项。本轮未改变预算或测试断言，长跑稳定性待发布回归 |

- **本轮实际修复**。HTTPS 入口为原租期和 10 秒交接宽限设置独立定时器，避免在途探测拖过截止时间。退出信号处理覆盖前台路由建立阶段，等待已发出的状态写入后再保存关闭状态。Serve/Funnel 继续要求独占空闲 daemon，校验会话和权限，撤权、owner 失联、代次或绑定变化进入撤销。普通 Jobs 与业务 Funnel／Bridge 的入口代码无本批变更。增加三项定向回归，覆盖交接期间挂起的路由查询、启动信号中断和启动期租期到期。HTTPS 串行 **17/17**，`npm run check`、`bash -n scripts/lb`、`git diff --check` 均通过。批次 1 的独立测试结果沿用，本轮未执行全仓串行。[HTTPS 入口](src/native-https-ingress.cjs) · [前台 CLI](scripts/native-https-ingress.cjs) · [定向用例](test/native-https-ingress.test.cjs)
- **公开仓库扫描**。GitHub 确认公开的 `main`、`basic`、`release-prep` 头与本地跟踪引用一致。扫描 374 个跟踪文件、34 个仓库内未跟踪或忽略文件，以及公开分支可达的 975 个和仅本地可达的 58 个内容对象（含提交和 reflog 可达内容）。索引无暂存变更。检查完整带 Token 的 MCP URL、工作区 Token、常见 API Key、私钥和日志文件标记。公开分支可达历史和工作区未检出真实凭据或敏感原始测试日志。仅本地历史中有四个旧测试夹具的 API Key 形态命中。扫描排除依赖目录，范围限于上述分支和本地可读 Git 内容，远端标签、发布附件及外部分叉未核实。
- **真实审计**。`p2-consistency-audit.cjs --audit` 实测 **28/29，exit 1**，唯一失败为 `no-production-source-changes`，对应未提交的 `src/native-https-ingress.cjs`。入口评审为 `blocked`，`productionEntryWired=true`、`productionEntrySelected=false`。发布评审为 `deploymentReady=false`，本次宿主的 `production-units-inactive` 未通过。Git 基线为 `main@c57434e`，保留批次 1 和本批工作树修改。
- **跨主机与批次 3**。A 上的 Codex／Antigravity 可配置远程 Streamable HTTP，B 可用独立 daemon 的 Serve 转发原回环 MCP。A 需要到 B 的 tailnet 授权和 HTTPS 连通，客户端完整 endpoint 含工作区 Token，应保存在私有客户端配置。协议上可行，受限准入可先采用已有客户端证据。跨主机支持声明须先验证两款客户端的 TLS、工具发现、原 Worker 执行和撤权。真实公网交接连续性、真实 Serve 和宿主强制终止后的路由收尾仍待实测。批次 3 可以开始独立证据审查，发布裁定仍待干净基线审计和适用发布回归、证据及支持范围确认、版本和回退手册，以及 owner 正式授权。[Codex MCP](https://developers.openai.com/codex/mcp) · [Antigravity MCP](https://antigravity.google/docs/mcp/) · [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve)

#### 6.3.4 P5 批次 3 · 独立证据审查与准入意见（2026-12-03）

**审查意见**。现有证据支持把受管回环 Native 入口列为限范围显式 opt-in 候选。候选代码沿用包版本 `0.5.2`，正式版本和支持范围由 owner 裁定。普通 Jobs 继续作为默认后端。正式准入还需要适用的发布串行回归及 owner 决定是否接受下表的实机覆盖缺口。公网和跨主机支持分别按实测范围审批。

| 契约 | 本轮复核 | 仍待裁定的范围 |
|---|---|---|
| C1 身份与代次 | 两份三角色原报告独立复算各 19/19，三角色身份和绑定有真实正向证据 | 三角色同名换代、错误归属拒绝主要依赖本机替身 |
| C2 READY | 两份报告中的原 guard READY 和 manager 独立确认通过；P1 未就绪零 stop 保留本机证据等级 | E2 的技术 READY 与产品准入分别裁定 |
| C3 终止与回收 | 正常终止、原 unit 和 cgroup 回收有真实证据，缺失目标复算 20/20 属单 unit lab。P3 原报告再次确认三角色回收 | 三角色长期残留、读取失败、`unit-retained` 和 `failed` 实机场景未覆盖，完整 C3-B 仍禁行 |
| C4 原动作与不确定结果 | 正常 E2 有实机动作及退出证据，受控丢 ACK 的原 `unknown` 与外部退出观察分别保留 | 部分启动异常、迟到结果和最坏收尾时长的覆盖有限。E2 的 51 秒从原 owner 接受事件起算，原 T、双 `--collect` 与动作配额维持 |
| C5 owner、撤权和期限 | 复核了原 C5/C6 两份报告摘要及独立闭合记录（131 项、8 套、24 unit、0 错误）。P3 单独记录正常应用入口原 T 自动收尾 | 原历史报告的 stop 停因和 `originalExpiryTerminationVerified=false` 按原样保留 |
| C6 交接与归档 | P3 原报告核对同端口、新 MCP、原锁、原运行作业、单次执行、已核实关闭及原 jobId 归档恢复。ChatGPT 证据的 6 个 MCP 提交均与同一 Worker 启动记录匹配，归档有 6 项。另核对后来生成的 18 条归档审计记录 | 交接仅覆盖 MCP 子进程，原 `controllerUnitReplaced=false`。截止篡改 E2 仍为 `unverified`。网页缓存显示 16 工具的差异保留，服务端 12 个只读工具沿用 §6.2.7 的独立 SDK 取证 |

**支持范围与回退**。回环 Streamable HTTP 有 SDK 和隔离真机证据。ChatGPT 网页证据限原隔离 443 Funnel 测试窗口。本批 HTTPS 改动只有本机证据，新的真实公网交接、Serve 跨主机、强制终止后路由收尾待单独验证。Gemini 跳过，Codex／Antigravity 跨主机仅有方案评估。撤回时先冻结新提交，核实 `native-https-stop` 的 `routeRevoked=true`，再对原代次执行 `native-stop` 并核实关闭回执。核实关闭后可显式选择普通 Jobs，并以 `native-jobs`、`native-job` 或已授权的只读归档入口查询原 jobId。未知关闭维持冻结，不恢复写入或重放，保留诊断供 owner 处理。[入口与回退命令](COMMANDS.md#native-https-入口)

**候选基线验证**。HTTPS、Prototype opt-in 与 release-prep 定向串行 33/33，审计与发布门禁定向串行 59/59。`npm run check`、`bash -n scripts/lb` 和 `git diff --check` 均通过。候选提交 `4ecb014` 的干净工作树实测 P2 审计 **29/29**（`ready=true`，exit 0），源码归因检查无遗留红项。入口评审继续为 `blocked`，发布运行前置核验的 `production-units-inactive` 未通过。本轮沿用批次 2 的公开分支扫描，提交前复查待发布差异。新一轮全仓串行结果仍待发布基线取证。GitHub 推送交付批次 1–3 的代码与审查记录。真实运维操作及正式启用分别走各自授权。

#### 6.3.5 P5 最终发布验证 · 候选 54e9f70（2026-12-03）

- **基线和结果**。本地 `main`、`origin/main` 与 GitHub `main` 均为 `54e9f7085b54265585df55ad41f80600064b804f`。主工作区已有 `scripts/funnel-check.cjs` 和 `test/funnel.test.cjs` 的未提交修改，原样保留。受管临时目录检出该 SHA，补齐现有依赖和 Git 忽略的本机审计资料，检出前后核对候选内容干净。执行 `scripts/release-check.sh` 使用的串行命令 `npm run test:serial`，即 `node --test --test-concurrency=1 --test-reporter=tap test/*.test.cjs`。不调用业务服务探针。RK3588 ARM64、Node `v24.21.0`，北京时间 10:53:13 至 12:15:22，约 82 分钟。全量 **2178 项，2171 通过、6 失败、1 跳过、0 取消，exit 1**。跳过项是 x86_64 交叉编译用例的架构条件。完整 TAP 和结果保存在受管目录 `.lb-regression-T8LEhS` 的 `release-serial.tap` 和 `result.txt`。TAP 为 569460 字节，SHA-256 为 `28120c3e116d8f1a875fe7fb79eb19eb1a1de6a55f92d233e5a5f6736459d14c`。

  | TAP 编号 | 本轮失败调查 | 六项定向复测 |
  |---|---|---|
  | 911、912 | 两种登记暂停策略的 owner SIGKILL 用例均在原 Worker 的 `info` 处返回 `WORKER_CONNECTION_UNCERTAIN`。旧契约要求暂停控制退出后原 Worker 仍可查询。自 `ea893cd` 起，固定 Native Worker 的原 owner 看门狗在登记阶段也会触发自主停止。已开放产品会话的 owner 死亡测试在同一次全量回归通过 | 两项均复现。须对齐登记暂停阶段的契约和自主停机的适用阶段 |
  | 1709、1899、2147 | 运行器为私有日志设置的 `umask 077` 被测试继承，三个用例的错误模式样本从 `0644` 变为 `0600` | 恢复宿主 `umask 0002` 后三项通过。下一次发布验证单独设置日志权限，使进程沿用宿主 umask |
  | 1734 | 在租约换代断言前，登记 bootstrap 准备步骤约 1023 毫秒返回 `ACTION_UNCERTAIN`，未进入目标场景 | 定向复测通过，暂按时序波动记录，原全量失败保留 |

  六项复测 **4 通过、2 失败，exit 1**，原始日志为同目录的 `failed-case-diagnostic.tap`。所有断言及候选源码保持原状。本轮 `npm run check`、`bash -n scripts/lb`、`git diff --check` 通过。干净候选 P2 审计 **29/29，ready=true**，源码归因无红项。入口评审仍为 `blocked`，宿主发布预检的 `production-units-inactive` 仍未通过。

- **保留的证据与建议支持范围**。P1 的 C1–C6 按 §3.11–3.12 的分级结论，P2 采用 §4.4–4.6 的命令和归档协议，P3 采用 §5.1–5.3 的本机及隔离真机入口，P4 采用 §6.2.1 的 SDK 和 §6.2.7 的 ChatGPT EV-01／02／03。历史 `unknown`、`unverified` 和网页工具缓存差异维持原结论。普通 Jobs 为默认。Native 的拟准入范围为生产级显式 opt-in，仅限受管回环 Streamable HTTP、单工作区及原 owner 控制的运维命令。当前版公网 HTTPS 交接、强制终止后路由撤销及跨主机 Serve 待独立实测。OpenAI Secure MCP Tunnel 在主线范围外，Gemini OAuth 无准入依赖。
- **版本与运维**。候选保持 `0.5.2`。建议批准后将首个正式受管 Native 可选后端版本定为 `0.6.0`，并在发布基线同步包清单、锁文件和服务运行时版本。[运维命令](COMMANDS.md#32-执行后端与-native-worker-运维) 记录默认 Jobs、受管 Native 启动和状态、交接、正常停机、紧急停机、异常冻结、只读恢复及回退顺序。
- **准入建议：不通过**。先明确登记暂停与已开放产品会话的 owner 死亡契约，落实一致的实现和可验证断言，再以适用环境取得干净候选的完整发布串行通过记录。发布前置条件与最终版本、风险和支持范围交由 owner 确认。`admitted=false`、`deploymentReady=false` 等原有门禁维持。本轮仅执行仓库回归和只读预检，未重复历史真实客户端或实机验收。

#### 6.3.6 P5-REMEDIATION-01 · 登记暂停生命周期与发布预检（2026-12-03）

- **TAP 911、912**。历史 C3-A18/RG1 证明原 owner 消失后暂停控制退出，早期 Worker 当时仍按原 T 运行。历史登记屏障只用于原 owner 的有界登记、只读观察和失败冻结。`ea893cd` 将原 owner 存活检查并入固定 Native Worker 入口，覆盖登记及已开放阶段。旧用例把早期 Worker 存活这一观察固化为断言，现已过时。登记暂停期间采用与正常产品会话相同的 owner 丢失边界，原 Worker 自主撤权停机，原控制进程退出，已保存的证据保持冻结。[RG1 历史记录](docs/project_plan_backup.md#c3-a18rg1一次性登记屏障实现2026-10-27仅本机) · [Worker 看门狗](src/worker-native-worker.cjs)
- **断言修复**。两种登记策略先验证原 Worker 可查询且状态为 `registering`，再对测试自己的原 owner 发送 `SIGKILL`。核对原三角色按原身份退出、旧 RPC 拒绝连接、原 T 尚未到期，Worker 停机审计恰有一次 `revoked` 且没有停机 RPC。同时核对无法重建 bootstrap scope、登记记录和租约不变，无登记提交、E2 claim 或关闭回执。生产看门狗及原身份、截止和许可约束继续按既有实现执行。[登记回归](test/worker-control-registration.test.cjs)
- **TAP 1709、1899、2147**。三个反例在私有测试目录内先写入暂存文件，再显式设为 `0644` 并原子换名。禁止权限样本不再受进程 umask 掩码影响。原错误拒绝断言继续执行。`umask 077` 下三项通过，含同批 NS9 正常重读对照。生产文件权限校验维持原实现。
- **TAP 1734**。历史失败发生在 `bootstrap-prepare`，租约替换断言尚未运行。`createInstanceManager` 会将时限及作用域等不同错误归为 `ACTION_UNCERTAIN`，原记录的约 1023 毫秒不足以定位具体触发点。恢复宿主 `umask 0002` 后对原用例连跑三次，**3/3** 通过，暂保留为未复现的时序异常，原始失败维持。
- **本机回归与审计**。第一组定向串行 **9/9**，含两种登记暂停、三个相关 owner 死亡场景、三个权限反例及 NS9 正常对照。加入 Worker 自主停机审计断言后，登记定向复跑 **2/2**。`npm run check`、`bash -n scripts/lb` 与 `git diff --check` 通过，P2 审计 **29/29，ready=true，exit 0**。本轮日志在受管目录 `.lb-regression-XuQyxH`，§6.3.5 的原始全量 TAP 摘要已复核一致。
- **宿主与准入**。发布预检 **exit 1**，唯一失败为 `production-units-inactive`。真实用户 manager 中 `localbridge.service` 和 `localbridge-tailscaled.service` 均为 `loaded/active/running`，核对活进程 19294（Node）和 9256（tailscaled）归属各自 unit 的 cgroup。残留 lab unit 和状态锁检查均通过。该条件阻塞本轮发布验证。依约先在匹配发布环境的独立宿主通过原预检，或在 owner 授权的维护窗口由运维使两个服务均停止并核对 `MainPID=0`，再运行完整串行回归。当前未执行修复后的全量串行，准入仍待发布回归和正式裁定。拟支持普通 Jobs 默认、Native 显式 opt-in、单工作区受管回环 Streamable HTTP。公网维护交接、跨主机 Serve、OpenAI Secure MCP Tunnel 和 Gemini OAuth 均不在本轮准入范围内。准入字段、真实业务服务及网络配置维持原状。

#### 6.3.7 P5-FINAL-RELEASE · 发布环境准备（2026-12-03）

- **候选快照**。本地基线为 `54e9f7085b54265585df55ad41f80600064b804f`，暂存区为空，8 个跟踪文件有未提交修改，无未跟踪文件。受管目录 `.lb-regression-DXmKL2` 保存 `worktree.patch`、`snapshot.json` 和本地审计资料清单。使用该提交加补丁重建候选，并复核逐文件摘要。完整候选包含本次准备记录、此前的运维文档、Funnel 修改和 P5 测试修复。依赖和 Git 忽略的本机审计资料在发布环境单独准备。
- **宿主资格**。已连接工具中的历史 VMware 候选两次连接失败，另外两个 MCP 连接返回 404。当前没有可核实且已获授权的独立发布宿主。RK3588 `lubancat` 为 Linux ARM64，Node `v24.21.0`，原发布预检 **10/11，exit 1**。唯一红项为 `production-units-inactive`，`localbridge.service` 和 `localbridge-tailscaled.service` 均在运行，MainPID 分别为 19294 和 9256。残留 lab unit 和状态锁检查通过。
- **验证及结论**。P2 审计 **29/29**，`npm run check`、`bash -n scripts/lb` 和 `git diff --check` 通过。发布验证停在环境准备阶段，本轮全量的通过、失败和跳过数均待实测。§6.3.5 的旧全量 TAP 与 §6.3.6 的定向证据保留，历史 `ACTION_UNCERTAIN` 仍未定位。当前不足以建议批准正式准入。拟支持范围为普通 Jobs 默认及 Native Worker 显式 opt-in 的单工作区受管回环 Streamable HTTP，准入状态待原授权流程确认。
- **维护窗口**。优先由 owner 提供独立 Linux 发布宿主的访问方式及写入临时检出、执行预检与串行回归的授权。若使用本板，建议以此前约 82 分钟耗时为基准预留约两小时，确认业务作业已排空、具备独立管理连接并记录当前服务模式。由 owner 或获明确授权的运维先停止 `localbridge.service`，再停止 `localbridge-tailscaled.service`。确认两者为 `inactive` 且 `MainPID=0`，原预检通过后执行 `npm run test:serial`，使用私有日志文件并保留完整 TAP、失败、跳过原因、退出码和 SHA-256。使用原配置先恢复 Tailscale daemon，再恢复 LocalBridge，并核对两者状态和原业务链路。启动全量回归前复核补丁、依赖及文件摘要，收尾更新本节实际结果。

#### 6.3.8 P5-FINAL-RELEASE · RK3588 维护窗口与恢复（2026-12-03）

- owner 授权在 RK3588 `lubancat` 执行维护窗口。临时检出以 `54e9f70` 加 §6.3.7 冻结补丁重建，核对 374 个候选文件和 33 个本机审计文件。使用 Node `v24.21.0`、ARM64 和宿主 `umask 0002`。北京时间 15:27:14 按 LocalBridge、Tailscale 顺序停服，均为 `inactive`、`MainPID=0`。发布预检 **11/11**，P2 审计 **29/29**，`npm run check`、`bash -n scripts/lb` 和 `git diff --check` 通过。
- `npm run test:serial` 于 15:27:15 启动。TAP 最后写入时间为 16:23:56，宿主于 16:26:13 重启。回归进程及负责恢复的脚本均已退出，完整汇总和退出码缺失。残存 TAP 含 **1430 条顶层结果（1428 通过、1 失败、1 跳过）**，跳过项为 x86_64 交叉编译。第 1297 项的 Native owner/controller 交接在启动登记发布后的复核处返回 `WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED`，同一快照定向复测 **1/1** 通过，具体触发原因未定位。原始 TAP、复测及维护记录均在受管目录 `.lb-regression-weCYwc`。原始 TAP SHA-256 为 `32265af4d77aaafe14280890f486ec0cba547ca73c4526d20c8ffc82722239b5`。
- 会话恢复后先启动原 Tailscale daemon，再启动 LocalBridge。回环与本机 MCP 先恢复，公网 Funnel 初次探测超时。按原 unit 配置重试后，18:43 复核回环与公网 `/healthz` 通过、Funnel 为 `healthy`，原公开截止时间及两个 unit 文件的 SHA-256 一致，本机 MCP 能读取工具及作业列表。两个 unit 均为 `active/running`。本轮恢复采用原业务配置。
- 正式准入仍待一次完整串行通过记录。当前业务已经恢复，重新运行须安排新的维护窗口或提供已授权且预检通过的独立宿主。原拟准入范围为普通 Jobs 默认、Native 显式 opt-in 和单工作区受管回环 Streamable HTTP。

#### 6.3.9 P5-FINAL-RELEASE · 本板完整串行回归（2026-12-04）

- owner 授权本板停服并执行全量回归。候选为 `54e9f70` 加现有未提交补丁，工作区与隔离候选的 374 个文件摘要一致，清单 SHA-256 为 `61110cbd643ad975d81274ab35a3af4248725485237d9952bd1b91ad3e2fdcb9`。17:15:53 按原顺序停服，两个 unit 均 `inactive`、`MainPID=0`，发布预检通过。第一次串行运行因会话中断而终止，残存 264 条顶层结果、0 失败、1 跳过，无完整汇总；TAP SHA-256 `06881554669790a0e4f51d52745d79b4bd7a7a41d24c7acd8fadb7dd582bbf15`，保存在 `.lb-regression-DuxiIp`。中断同时使原恢复脚本退出，接手时两服务仍停运。
- 在同一候选重新核对预检后，17:20:57 执行 `npm run test:serial`，18:57:36 完成，**2179 项：2172 通过、6 失败、1 跳过、0 取消，exit 1**。跳过项为 ARM64 宿主上的 x86_64 交叉编译用例。完整 TAP 位于受管目录 `.lb-regression-QyV6vc/serial.tap`，SHA-256 `784986863c4d5a2765edd55b6dd0b7dc274425a9572fb8b5840cccbd8e6437ce`。P2 审计 **29/29，ready=true**，`npm run check` 和 `git diff --check` 通过。
- **失败和归因边界**。E1 owner drift、Native maintenance、adoption contract unified-v2、adoption compatibility v3、v5 profile integration 和 release barrier owner death 各失败一次。前五项分别在启动登记或准备阶段未达到预期，其中可见 `ACTION_UNCERTAIN`、`ACQUIRE_UNVERIFIED` 或登记未核实；E1 同时记录 guard 状态文件 `CURRENT/LINKS` 拒绝。最后一项的清理 hook 报 `kill ESRCH`。这些原始结果不能由既有定向通过替代；当前未定位共同根因，也未将其断言为本批回归或历史时序问题。正式准入仍受完整回归失败阻塞，后续须逐项分析、修复及重新验证。
- **恢复**。测试后先启动原 Tailscale daemon，再启动 LocalBridge；首次启动因 daemon 未就绪返回 `FUNNEL_DAEMON_NOT_READY`。确认 daemon `Running`、在线后重试成功，两个 unit 均 `active`，原 unit 文件摘要一致，Funnel `healthy`，原公开截止 `2026-12-04T16:00:44.079Z` 保持，回环和公网 `/healthz` 通过，`lb maintenance` 返回安全快照且无活动作业。首次拒绝与重试均保留，不将服务首次启动记为成功。

#### 6.3.10 P5 回归失败分析 · 部分修复（2026-12-04）

- **逐项证据**。TAP 1065 在 `bootstrap-prepare` 期间 guard 报状态 `CURRENT/LINKS`；1537 同阶段报账本 `CURRENT/LINKS`；1702 的 guard 报状态 `CURRENT/LINKS`。1545 使用旧 v3 策略，controller 报状态 `CURRENT/IDENTITY`，原策略不启用身份复核。1314 的关联测试诊断报告 `publish-registering` 的 `after-publish/PUBLICATION_CHECK`；该异常在屏障内被归一化，原始日志未提供具体失败检查。上述失败均发生在各用例预期验证之前；仅凭现有日志无法证明是哪一次换名、原对象是否合法或五项具有同一根因。`CURRENT/LINKS` 与路径查找和换名交错的模型相符，但不是对当次内核调度或合法发布的证明。
- **安全约束**。状态与账本读取器对零链接和未知身份按既定策略拒绝；NS1、发布复核等反例明确覆盖真实已解除链接的 inode。直接忽略链接数、扩大重试或将未知替换视为正常发布会削弱拒绝边界。现有 v5 发布屏障仅在双方显式协商时启用，旧 v3 兼容用例和无屏障实验不能静默改为另一协议。1314 虽已使用屏障，`after-publish` 的具体原因仍待补充可安全归因的诊断及确定性交错复现后修复。上述五项尚未修复，正式准入仍阻塞。
- **已修复的清理竞争**。1759 的测试清理在核验自有原进程身份后，该进程可能自行退出，使 `SIGTERM` 报 `ESRCH`。清理仅将该错误视为已消失，其他信号错误仍抛出，后续仍按原身份轮询退出并清理目录；不改变生产生命周期或动作许可。
- **跳过项**。第 51 项明确要求 x86_64 宿主及 owner 提供的 AArch64 交叉编译器和 sysroot，本机为 ARM64，跳过是架构条件而非失败。历史 x86_64 VMware 的真实交叉编译证据见 §1.3 历史明细；本轮未在 x86_64 重新执行，不将其记为本轮通过。
- **本批验证与后续**。六个原失败名称在本板定向串行复测 **6/6**，只能证明本次未复现，不能改写原全量失败或证明五项已修复。NS1 六项、发布复核和 owner death 共 **8/8**；`npm run check`、`git diff --check`、P2 审计 **29/29** 通过。下一步需对五项补足可区分的拒绝原因，构造合法发布与敌意替换的确定性交错，设计不扩大原授权、截止和身份边界的修复，再在获授权维护窗口完成完整串行回归。

依赖顺序为 **P0 → P1 → P2 → P3 → P4 → P5**。每批使用仓库规定的受管临时根、已登记前缀及逐用例清理，记录残留和不可核实结果。真实补证按 §3.9 对当次批准根、命令、指纹和有效时段点名授权。

## 7. P0 验证与历史入口

- **本轮证据复算**。只读复核器对两份 Native 三角色证据分别 **19/19，exit 0**，单 unit 缺失目标 **20/20，exit 0**。C5/C6 两份源报告 SHA-256 与独立审查记录一致（`4a6032ff…d4`、`f3121e16…72`），闭合报告和正常/丢 ACK 样本均可读取。沿用既有 **131/131**，本轮未重新执行其真实场景；未开展真实 systemd/客户端/公网试验。
- **本轮静态验证**。`npm run check` 与 `git diff --check` 均 exit 0；另对 Git 忽略的计划做全文空白和本地文件链接检查，未发现问题。P2 审计 CLI 只读定向用例 **1/1**，发布准备定向回归 **4/4**。原命令 `node scripts/p2-consistency-audit.cjs --audit` 接手及最终均 **22/29，ready=false，exit 1**，7 项源于迁移前路径 `PROJECT_PLAN.md` 已不存在（含旧文档链接）。并行源码改动尚未提交时曾为 **21/29**，额外红项是 `src/server.cjs` 工作区变更。用现有 `readText` 注入将旧路径映射到本页，最终诊断 **29/29**；原 CLI 及旧链接继续报告真实路径缺口，待另行授权处理。入口只读检查最终仍为 blocked，含 W1、W2、W5、R5、R6。
- **历史入口**。[历史计划与 N2/N3/N5/N8、W6/W9、REAL、D1–D5 和各批证据](docs/project_plan_backup.md)；[精简前快照](docs/project_plan_backup.md#2026-11-30-计划精简前快照)；[真实 Native 复核](docs/NATIVE_ACCEPTANCE_REVIEW_2026-11-27.md)；[Worker 网页报告](docs/CHATGPT_MCP_WORKER_OPTIN_REPORT.md) 与 [G2/F5 取证说明](docs/CHATGPT_MCP_G2_F5_SUPPLEMENT_PROMPT.md)。旧文档中的根目录链接或节号用于追溯，按本页或归档中对应标题定位。
- **2026-11-30 发布和网页记录**。旧计划 §1.11–1.13 记载 owner 生命周期、Linux 构建、RK3588 批次已分类收口，以及选定「普通 Jobs 默认 + 实验性 Worker opt-in」首版形态。ChatGPT 网页对 0.5.2 普通 Jobs 在授权隔离窗口测得 **0 FAIL**，覆盖 A–G/I/K/L、16 工具、`STALE_FILE`/`PATCH_CONFLICT`、沙箱及凭据遮蔽；服务已关闭。原报告 `BASELINE_REPORT.md`（18,024 字节，SHA-256 `c90b6c528d49fa4d9a2dbbef27b41053a753ed1c606a251abc2712a832446177`），运行 ID `3a617492-cfc1-4409-b536-1c4b0c84a987`，源码 `sha256:09524cf1ffe808e87174092f63a62907d23a27601db8d9af66571a0e615c4aa6`，源码差异以本轮 P0 为准。此前推送/公开指令作为历史，本文不授权 Git 写入或改变可见性。
- **旧验证与发布差异**。旧计划的 P2 **29/29** 对应当时可读的计划路径和提交后状态；历史未提交源码时的 **28/29**、旧定向 Native **108/109**（原生 pre-open 撤权时序波动）及入口裁定阻塞原样保留。后续按新的代码基线重新确认适用测试与发布结论。

<details>
<summary>历史交付明细 · Coding、Linux、RK3588（旧计划 §1.1–1.10）</summary>

#### 1.1 批次 1 · Coding 兼容基线

- **合约**：从 `main@33fec0d` 的隔离回环实例采集原始 `tools/list`，将 16 个 Coding 工具的名称、参数名、必填入参、成功响应必填字段和注解固定为[测试夹具](test/fixtures/coding-main-catalog.json)。[MCP 回归](test/mcp-feedback.test.cjs)校验必填契约、结构化错误分支及默认普通 Jobs。[HTTP 回归](test/server.test.cjs)验证 v1 只读拒绝、跨工作区 session 拒绝、`STALE_FILE`、请求 ID 与审计关联，以及被拒绝调用未产生副作用。
- **本机实测**：集成基准 `d246c24` 加当前工作区源码，`sourceId=sha256:7b16f89518916f18c73825ec41eb522c93b29c76ffafd6ab3482e730df484a34`。Ubuntu 20.04.6 / ARM64 / Linux 5.10.160 / Node 24.21.0 / bwrap 0.4.0。15 文件串行回归 **108/108 通过**，覆盖文件、Git、v1/v2、真实 bwrap 沙箱、同作业重连与结果归档、回环公网守卫、隔离本地 Worker opt-in。`npm run check` 和 `git diff --check` 通过。P2 审计 **28/29**，入口仍有原七项阻塞，历史源码归因无新增未登记项。
- **x86_64 VM 实测**：VMware / Ubuntu 20.04.6 / Linux 5.15.0-139-generic / Node 24.21.0 / bwrap 0.4.0，非 root 用户。用受管临时目录运行与 ARM64 相同 `sourceId` 的源码和测试，核验传输摘要和依赖锁文件后复用 VM 已安装依赖。相同的 15 文件串行矩阵 **108/108 通过，exit 0，0 跳过，44.989 秒**。只读拒绝、bwrap 外部写入拒绝、归档恢复和隔离 Worker opt-in 均通过。VM 与本机传输目录已清理，复核 VM 现有连接服务仍为原实例。
- **VM 证据索引**：平台探测作业 `480c54a8-7b1e-4f24-b004-92c6cb6e0c20`。回归作业 `d5b10236-209a-43c4-8dda-eedfdfb827f9` 的归档含源码与依赖预检及完整 TAP，共 25,096 字节，无截断。SHA-256 `be9c7417b69b859ce973df82a1cb7a7f54f43ee9398f06024b3e488d250f32ec`。本轮本地 `npm run check` 与 `git diff --check` 通过，P2 审计与入口门禁结果同前。

```bash
node --test --test-concurrency=1 test/{server,mcp-feedback,command-policy,files,search,git,jobs,job-archive,job-history-mcp,shell-mcp,sandbox,unsandboxed,public,worker-backend-optin,worker-baseline-diff}.test.cjs
```

#### 1.2 批次 2 · Linux 只读观察与诊断

- **交付**：[`list_capabilities`、`inspect_environment`、`query_diagnostics`](src/linux-observation.cjs) 复用既有 MCP 验证、审计和 [Linux 探针](src/device.cjs)。发现结果报告工作区授权与验证状态。快照包含系统、CPU、内存、工作区磁盘、进程压力、网络聚合和工具存在性，隐藏接口地址、绝对工具路径和设备拓扑。
- **启用方式**：管理员在私有 v2 工作区条目中添加 `linuxObservation`，例如 `{"hostObserve":true,"sources":[{"id":"app","unit":"example.service","manager":"system","status":true,"journal":true}]}`。宿主、unit 状态和日志独立授权，`manager` 可选 `system` 或 `user`。配置后重新初始化 MCP 会话。公网、短期 Coding 和 Worker 路径不注册这三个工具，撤权在每次调用及读取完成后复核。
- **诊断边界**：只接受本地批准的来源别名和精确服务名，通过固定的 `systemctl show` 及 `journalctl` 读取。日志限当前启动、最长一小时、最多 50 条，报告截断，当前通过调整回看窗口查询。正文默认关闭，仅在来源显式配置 `includeMessages:true` 时返回有界正文。可见性由服务账户权限决定，日志内容不写入审计。
- **实测**：在 §1.1 矩阵上加入 `linux-observation`、`bridge` 和 `coding-trial`，共 18 文件，ARM64 与 x86_64 VMware 各 **129/129 通过，0 跳过**。两端源码指纹均为 `sha256:8755442468202304d7de1ab323b39e6048a31da583464783255e2efd33797988`。两端真实只读探测均区分不存在的 unit，ARM64 测试账户的 journal 返回 `ACCESS_DENIED`，VM 返回授权范围内的空日志，并确认回看窗口精确为一秒。非空日志、正文过滤和跨来源拒绝由替身验证。
- **证据**：VM 回归作业 `1cee78bf-17e4-4c5b-9fce-91e7f8a95223`，完整归档 30,621 字节，SHA-256 `9ea0b5186d9de618a110d152c540106540a41351a9ab70620c3df14609cf6b9d`。Linux 定向复测两端各 **5/5**。本地审计回归 **36/36**，`npm run check` 与 `git diff --check` 通过。P2 审计仍为 **28/29**，红项由工作区未提交源码触发，入口仍有原七项阻塞。

#### 1.3 批次 2 · 构建 Profile 与产物身份

- **交付**：[`run_build`](src/build.cjs) 接受 `profileId`、`action`、`idempotencyKey` 和可选 `waitMs`。`workspace_info` 显示获准的 Profile，沿用 `get_command_output`、`list_commands` 和 `cancel_command`。构建授权独立于 Bash。公网、短期 Coding 和 Worker 路径关闭。按工作区、凭据和 Profile 绑定结果，撤权后拒绝查询并由看门狗终止运行作业。
- **配置示例**：管理员在私有 v2 工作区添加下列 `buildProfiles` 条目，将 UID 和目标架构填为实际值，并在工作区预建该 UID 所有的 0700 输出目录。重新初始化 MCP 会话后使用。`configure`、`build`、`test` 各自获得新目录，需要前置步骤时把对应 argv 加入该动作。源码变更后使用新幂等键。

```json
{"id":"native","requiredUid":1000,"target":"aarch64","sourceFiles":["main.c"],"outputDir":"build-results","compiler":"/usr/bin/gcc","actions":{"build":[["@COMPILER@","/source/main.c","-o","app"]]},"artifacts":[{"path":"app","type":"elf"}]}
```

- **边界与凭证**：显式选取至多 128 个普通文件和 64 MiB 源码，固定只读快照挂载为 `/source`，断网沙箱以本次产物目录 `/build` 作为唯一可写宿主挂载，采用合成设备和私有运行目录。设置超时、单文件 32 MiB 和单进程地址空间上限，整作业的磁盘和内存硬配额依赖宿主配置。成功构建生成工作区 `receipt.json`，包含源码与 Profile 摘要、产物字节数、SHA-256 及 ELF 头架构。构建日志在本进程有界保留，重启后按已有输出预留拒绝同键重放。Broker 将来读取实际产物时仍需复核摘要。
- **验收**：在 §1.2 矩阵加入 [构建回归](test/build.test.cjs)，19 文件串行。ARM64 **134 通过、1 跳过**，跳过项仅适用于 x86_64 交叉编译。x86_64 VMware **135/135 通过**，用 GCC 9.4 和已装 sysroot 真实生成 ARM64 ELF 可重定位目标。两端均通过 CMake/GCC 原生构建、Python 沙箱检查、取消、撤权、重启后防重放以及架构不匹配拒绝。交叉证据覆盖编译与 ELF 校验，板上加载和业务运行留待后续专项验收。
- **证据**：两端源码指纹 `sha256:78a9123c657851f6c0e5dd4edfe6524468ecdb21eb2ac03d67816e775db069c5`。VM 作业 `59928ae2-c6e0-4e60-aa3f-2a53e56c21bf`，完整归档 31,659 字节，SHA-256 `2ae7acb855e1fc2dbb73202d5811129e6f9a791a8a7dfcf8fb78f554d33a806e`。本地 `npm run check`、`git diff --check` 通过，审计回归 **36/36**。P2 审计 **28/29**，入口仍有原七项阻塞。两端传输目录已清理，VM 服务仍为原实例。

#### 1.4 批次 3 · Broker 与 V4L2 替身

- **交付**：[`HardwareFixtureBroker`](src/hardware-broker.cjs) 按预置工作区、逻辑设备、场景和期限授权，在打开设备替身前拒绝越权参数。共享采集管线按组互斥，幂等键在 Broker 实例内防重。取消、撤权、超时和退出统一等待有界清理。清理未确认时状态为 `unknown`，整组冻结，迟到回执保留原判定。
- **证据边界**：[`v4l2-fixture.cjs`](src/v4l2-fixture.cjs) 用已知 RGB3 图案验证打开身份、协商尺寸、步幅、连续序号、帧字节数和 SHA-256。结果标记 `execution=fixture`，只发布帧元数据与摘要，清理确认来自替身。跨进程补充验收见 §1.5。
- **验证**：ARM64 和 x86_64 VMware 的[替身用例](test/hardware-broker.test.cjs)各 **8/8 通过**，三份源码与用例文件摘要一致。ARM64 20 文件串行回归 **142 通过、1 跳过**，跳过的是 x86_64 专用交叉编译用例。VM 作业 `a846083c-9bd7-41b2-a2d3-f8b9c0adecc0`，完整归档 2,281 字节，SHA-256 `ca59bc3251f3793c674b94e0dcfb73c461ac89ae93ae3d8a1b0ebb26a4fea7e6`。本地审计回归 **36/36**，`npm run check`、`git diff --check` 通过。P2 审计 **28/29**，入口仍有原七项阻塞。真实摄像头采帧待专项授权。

#### 1.5 批次 3 · Broker 进程、IPC 与重启锁恢复

- **进程与身份**：[`hardware-fixture-ipc.py`](scripts/hardware-fixture-ipc.py) 仅通过 `--fixture-only` 启动隔离 Node Broker。0700 状态目录内使用 0600 Unix socket，以内核 `SO_PEERCRED` 的 PID、UID、GID 和启动时刻校验直接启动进程。跨进程测试拒绝了另一个同 UID 的进程及伪造工作区字段。此次 Gate 与 Broker 均运行在同一非 root 测试账户，专用 UID 部署与真实适配器仍待验收。
- **恢复语义**：[`hardware-fixture-journal.cjs`](src/hardware-fixture-journal.cjs) 在替身打开前持久化请求和锁组，确认释放后落盘终态。目录 `flock` 贯穿两个进程的生命周期。强杀 Broker 后重启会冻结未确认释放的原组，相邻逻辑设备也拒绝，独立组仍可执行。强杀 IPC 进程而 Broker 尚存时，第二实例无法接管。已确认释放的旧请求仍拒绝重放，已初始化账本缺失或为链接时拒绝启动。持久层保留锁和请求判定，完整结果仍由当前 Broker 实例提供。
- **验证**：[定向用例](test/hardware-fixture-ipc.test.cjs)合计两端各 **13/13 通过**，其中 5 项经过真实 Unix socket 和独立进程，设备数据来自 RGB3 替身。ARM64 21 文件回归 **147 通过、1 跳过**，跳过的是 x86_64 交叉编译项。VM 作业 `c51c9a95-2b09-49fc-9a46-c2c9dc81afd8`，完整日志 3,312 字节，SHA-256 `f0d6ea6ae54dccbaf1a08b3493d1fb9a3457d76ef717a10328da2220d607dbc3`。审计回归 **36/36**，`npm run check` 与 `git diff --check` 通过。P2 审计 **28/29**，入口仍有原七项阻塞。替身入口保持独立，正式 MCP 和真实设备验收待后续批次。

#### 1.6 批次 3 · 专用 UID 边界与 V4L2 节点身份/访问边界

- **专用 UID 与 IPC 目录分离**：[`hardware-fixture-ipc.py`](scripts/hardware-fixture-ipc.py) 新增 `--socket-dir`、`--socket-mode`（`0600`/`0660`）、`--broker-uid`/`--broker-gid`、`--peer-uid`/`--peer-gid` 与 `--peer-pid` 策略参数。拒绝 root（UID 0）和 `65534`（overflowuid），要求跨 UID 或 `0660` socket 必须与 `0700` 账本目录物理分离，禁止世界权限与组写权限目录，并在 `SO_PEERCRED` 层拒绝不匹配的调用方 UID/GID。在不改宿主账户的前提下，通过 `bwrap --unshare-user --uid 2000 --gid 2000` 验证了非宿主非 root 专用 UID 运行与分离目录（`0700` 账本 + `0750`/`0660` socket）；真实双宿主账户跨 UID `SO_PEERCRED` 仍待宿主账户部署阶段验收。
- **V4L2 节点身份与访问边界**：[`src/v4l2-node.cjs`](src/v4l2-node.cjs) 仅接受规范节点名 `/^video\d+$/`，拒绝符号链接（如 `/dev/video-camera0`）与非字符设备，按 Linux 64 位 `dev_t` 解码校验 `major=81` 与预期 `minor`，核验允许的 `uid`/`gid` 并禁止世界权限，同时绑定 `/sys/class/video4linux/<node>/{dev,name,device}` 平台拓扑防设备重排。`createV4l2BoundaryAdapter` 在打开后立即以 `fstat` 比对 `dev/ino/rdev/uid/gid` 防 TOCTOU 替换，支持 `VIDIOC_QUERYCAP` 驱动/总线/采集能力钉住，并将显式关闭确认接入 `HardwareFixtureBroker`，关闭未确认时进入 `unknown`（`CLEANUP_UNVERIFIED`）并冻结整组（含同 ISP 兄弟节点）。
- **验证**：[边界用例](test/v4l2-boundary.test.cjs) **5/5 通过**，批次 3 合计 **18/18 通过**。ARM64 22 文件串行回归 **152 通过、1 跳过**（跳过 x86_64 交叉编译项）。RK3588 只读元数据核验（未打开任何 `/dev/video*`）确认 `/dev/video11`（`81:11`、`0:44`、`0660`）与 `/sys/class/video4linux/video11`（`rkisp_mainpath`、`/sys/devices/platform/rkisp0-vir0`）一致。审计三项回归 **48/48**，`npm run check` 与 `git diff --check` 通过。P2 审计仍为 **28/29**，红项由工作区未提交源码触发，入口仍有原七项阻塞。本轮未打开真实摄像头，x86_64 VM 复测与真机采帧留待后续。

#### 1.7 批次 3 · 私有 MCP `run_hardware_test` 接入与适配器边界

- **交付**：[`src/hardware-test.cjs`](src/hardware-test.cjs) 提供配置校验 `normalizeHardwareTests`、V4L2 适配器工厂 `createV4l2DeviceOpener` 与 `HardwareTestJobs`，通过 [`src/server.cjs`](src/server.cjs) 薄接线注册 `run_hardware_test`，并在 `workspace_info` 暴露获准的逻辑设备、场景与期限。作业 ID 统一采用 `hw-` 前缀，复用 `get_command_output`、`cancel_command` 与 `list_commands`，不依赖 `commands=true` 或 Bash。
- **权限与安全边界**：仅限私有 v2 工作区显式配置 `hardwareTests` 启用，默认关闭；公网入口、短期 Coding 与 Worker 路径均不注册。未挂载已授权适配器时 fail-closed 返回 `HARDWARE_ADAPTER_UNAVAILABLE`，不回退伪帧，也不主动打开 `/dev/video*`。幂等键防重放，配置撤权或变更后立即隐藏/拒绝原作业并由看门狗及服务关闭路径终止并等待有界清理。
- **验证**：[MCP 硬件集成用例](test/hardware-mcp.test.cjs) **4/4 通过**，批次 3 四测试文件合计 **22/22 通过**。ARM64 23 文件串行兼容回归 **156 通过、1 跳过、0 失败**（跳过 x86_64 交叉编译项）。审计三项回归 **48/48**，`npm run check` 与 `git diff --check` 通过。P2 审计仍为 **28/29**，入口仍有原七项阻塞。本轮仅使用隔离虚拟节点与替身帧，真实摄像头采帧与双宿主账户部署留待专项授权。

#### 1.8 批次 4 · RKNN、RGA 适配器边界与工程端到端复验

- **RKNN 适配器边界**：[`src/rknn-adapter.cjs`](src/rknn-adapter.cjs) 校验 DRM 渲染节点（`/dev/dri/renderD*`、`major=226`、指定 `minor`、禁符号链接与世界权限）、`/sys/class/drm/<node>/{dev,device}` 平台拓扑与 `/usr/lib/` Runtime 路径。`runRknnInference` 核验打开后 `fstat` 防 TOCTOU 替换、钉住模型与输入 SHA-256、记录 Runtime/驱动版本，并与黄金输出比对 `maxAbsError` 与 `cosineSimilarity`；关闭未确认时标记 `unknown`（`CLEANUP_UNVERIFIED`）。
- **RGA 适配器边界**：[`src/rga-adapter.cjs`](src/rga-adapter.cjs) 校验 `/dev/rga`（`major=10`、指定 `minor`、`/sys/class/misc/rga/dev` 与 `librga` 路径），提供 `rgb_to_bgr`、`rotate90`、`crop` 确定性软件参考实现，核验实际硬件后端（拒绝静默 CPU 回退 `RGA_BACKEND_MISMATCH`）并计算 `maxChannelError`/`meanAbsError` 容差与 TOCTOU/释放确认。
- **工程端到端复验**：[`src/reverify.cjs`](src/reverify.cjs) 以 `createReverificationRecord` 将原失败基线与修复复验按构建/运行作业 ID、源码摘要、固定输入 SHA-256、ELF 产物 SHA-256 与证据摘要强关联，拒绝未编辑、源码未变、输入漂移或作业复用的伪复验。
- **验证**：[批次 4 用例](test/batch4-rknn-rga-e2e.test.cjs) **3/3 通过**，包含真实 MCP 闭环（GCC 原生构建 ELF → 固定输入失败 → 诊断与版本化 `apply_patch` 修复 → 重建新 ELF → 同输入通过 → 生成复验摘要）。RK3588 只读元数据核验（未打开任何设备节点）确认 `/dev/dri/renderD129`（`226:129`、`/sys/devices/platform/fdab0000.npu`、`/usr/lib/librknnrt.so`）与 `/dev/rga`（`10:124`、`0:44`、`0660`、`/usr/lib/aarch64-linux-gnu/librga.so.2.1.0`）一致。ARM64 24 文件串行回归 **159 通过、1 跳过、0 失败**（跳过 x86_64 交叉编译项），审计三项回归 **48/48**，`npm run check` 与 `git diff --check` 通过，P2 审计仍为 **28/29**。真实 NPU 推理与 RGA 硬件运算留待专项授权。

#### 1.9 RK3588 专项授权真机硬件与双宿主账户验收

- **真实 V4L2 采帧**：在 `/dev/video11`（`81:11`、`uid=0/gid=44`、`0660`、`rkisp_v6`、`rkisp_mainpath`、`platform:rkisp0-vir0`、`Device Caps 0x04201000`）先通过 `verifyV4l2NodeBoundary` 校验，再用 `v4l2-ctl` 协商 `640x480 NV12` 多平面采帧 3 帧（每帧 `460800` 字节，每帧 7200/7200 抽样字节非零，三帧 SHA-256 分别为 `af1d2c98...`、`5cf8a2be...`、`94ab41d1...`），采帧结束后复核设备释放无占用（`cleanupVerified=true`）。
- **真实 RKNN NPU 推理**：以 `/dev/dri/renderD129`（`226:129`、`/sys/devices/platform/fdab0000.npu`）+ `/usr/lib/librknnrt.so` 运行固定模型 `/usr/share/model/RK3588/mobilenet_v1.rknn`（SHA-256 `9507a037...`）与固定 `1x224x224x3` uint8 输入（SHA-256 `b84f1328...`）。实测 Runtime `2.3.0 (c949ad889d@2024-11-07T11:35:33)`、驱动 `0.9.8`，经 `runRknnInference` 校验两次连续 NPU 推理输出完全一致（SHA-256 `a32873ae...`、`maxAbsError=0`、`cosineSimilarity=1`、`rknn_destroy=0`）。
- **真实 RGA 硬件运算**：在 `/dev/rga`（`10:124`、`0:44`、`0660`）+ `librga v1.10.0_[9]`（`RGA_2_Enhance RGA_3`）上使用 `im_handle_param_t` + `importbuffer_virtualaddr` 对固定 `128x128 RGB888` 图案（SHA-256 `7b51e727...`）执行真实硬件 `imcvtcolor_t`（`RGB888→BGR888`）与 `imrotate_t`（`ROT_90`）。经 `runRgaTransform` 比对确定性软件参考，`rgb_to_bgr`（`a55167ec...`）与 `rotate90`（`1689c22d...`）均达到 `maxChannelError=0`、`meanAbsError=0` 且 `releasebuffer_handle` 释放确认。实测同时确认 RK3588 RGA 驱动要求 `importbuffer_virtualaddr` 句柄导入及合规尺寸（未导入虚拟地址的 `64x64` 会返回 `EINVAL`）。
- **真实双宿主账户部署验收**：在不修改 `/etc/passwd` 的前提下，以 `setpriv` 运行 Broker 为宿主 `daemon`（`uid=1, gid=1000`，独占 `0700` `stateDir` 与 `0750` `socketDir`/`0660` `broker.sock`），Gate 为宿主 `cat`（`uid=1000, gid=1000`），第三方宿主账户 `bin`（`uid=2, gid=1000`）模拟同组越权调用。实测：① Gate 访问 Broker `0700` 账本目录被内核拒绝（`EACCES`）；② Gate 经 `SO_PEERCRED` 通过并完成作业（`state=passed`、`cleanupVerified=true`）；③ 同组第三方 `uid=2` 被真实内核 `SO_PEERCRED` 拒绝（`PERMISSION_DENIED`）。临时目录已完全清理，无残留进程或宿主配置改动。

#### 1.10 RK3588 统一硬件能力发现与 V4L2/RKNN/RGA 一体化 MCP 闭环

- **统一硬件调度**：[`src/hardware-test.cjs`](src/hardware-test.cjs) 扩展 `normalizeHardwareTests`、`createRk3588AdapterFactory` 与 `HardwareTestJobs`，在同一 `run_hardware_test` 与 `hw-*` 作业契约下统一支持 `v4l2`、`rknn`、`rga` 三类 RK3588 设备与场景（向后兼容既有 V4L2 配置）。拒绝跨类型授权错配，未挂载对应适配器时 fail-closed 返回 `HARDWARE_ADAPTER_UNAVAILABLE`，并统一提供 `lockGroup` 互斥、未确认清理冻结（`DEVICE_QUARANTINED`）、取消与实时撤权。
- **统一发现状态机**：[`src/linux-observation.cjs`](src/linux-observation.cjs)、[`src/tool-schemas.cjs`](src/tool-schemas.cjs) 与 [`src/server.cjs`](src/server.cjs) 落地统一发现契约。未配置 `hardwareTests` 时 `list_capabilities` 保持既有 3 项输出不变；启用 `hardwareTests` 后同时在 `list_capabilities` 与 `workspace_info.hardwareTests` 中报告 `hardware.v4l2`、`hardware.rknn`、`hardware.rga` 的 `support`、`access` 及实时 `verification` 状态（`not_tested` → 清理确认通过后 `verified` → `verificationTtlMs`/授权到期后 `expired`）。
- **验证**：[一体化用例](test/rk3588-unified-hardware.test.cjs) **3/3 通过**，覆盖 V4L2/RKNN/RGA 同工作区调度、`list_commands` 统一查询、`not_tested → verified → expired` 跃迁、跨类型错配拒绝与 RKNN 未确认清理冻结整组。ARM64 25 文件串行回归 **162 通过、1 跳过、0 失败**（跳过 x86_64 交叉编译项），审计三项回归 **48/48**，`npm run check` 与 `git diff --check` 通过，P2 审计维持 **28/29**。

</details>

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
