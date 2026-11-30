# Worker 产品语义与生命周期技术契约

**文档编号**：`WPC-01`　**版本**：`v1`（2026-11-11）　**状态**：当前有效
**事实同步日期**：2026-11-27（契约/协议版本不变）
**所属里程碑**：`M-P2-WORKER-CONTRACT-01`
**上位决策**：`PROJECT_PLAN.md` 的 `M-P2-WORKER-DECISION-01`（W1–W12），正式选择 C：产品语义重构

> **本文件是独立技术契约，不是开发日志、不是验收结论、不是授权书。**
> 适用范围：后续所有 Worker 相关设计、实现、回归与验收。与历史批次记录中的旧目标表述冲突时，以本契约与**实际代码**为准；历史记录保留用于追溯。
> 本契约**不授权**任何真实 unit 操作、公网窗口处置、生产时间常量修改、`allowStop=true`、完整 C3-B、正式后端切换、开机自启/linger 或 Git 写操作；上述事项仍需逐项单独授权。
> `deploymentReady=false` 在本文生效期间始终有效。

---

## 0. 文档状态与边界

| 项 | 内容 |
|---|---|
| 契约性质 | 产品语义 + 生命周期状态 + 恢复/交接/职责边界 + 验收矩阵；**不改变任何现有代码行为** |
| 优先级 | 本契约 > 历史批次中的目标表述；实际代码事实 > 任何文档推断 |
| 证据等级 | `生产`＝默认入口实际使用；`本机`＝真实 Node 进程/私有 socket/临时目录但 manager 为替身；`lab`＝隔离角色/替代组合的真实 systemd 证据；`产品组合`＝生产模块实际装配在真实 unit 上的隔离取证；`未验收`＝验收结论尚未成立（即使已有部分证据） |
| 契约状态 vs 代码字段 | 第 3 节的状态是**产品语义定义**，不是宣称代码中已存在同名枚举；第 3.4 节逐项标注现有实现与差距，**不为文档新增代码状态枚举** |
| 初次交付（2026-11-11） | 仅本文件与 `PROJECT_PLAN.md` 的进度同步；未改生产 `src`、测试、脚本、运行入口或配置 |

---

## 1. 产品定位与承诺边界

### 1.1 目标定义

长期目标为「**显式维护交接 + 已确认结果归档 + 严格失败关闭**」的受管任务执行架构。已停用为当前目标的原表述：「完整、持续、能够应对任意 MCP 重启和 owner 异常的受管 Worker 生命周期」——仅保留为历史目标。

### 1.2 核心能力（`WPC-CAP-01` … `06`）

| 编号 | 能力 | 边界 |
|---|---|---|
| `WPC-CAP-01` | 受限工作区内的独立命令执行 | 沙箱、权限、超时按既有 `Jobs` 与工作区授权 |
| `WPC-CAP-02` | 稳定 `jobId` 与单写归档 | 同一工作区令牌持有者可查询原 `jobId`；单写者不变 |
| `WPC-CAP-03` | 显式维护交接 | 仅在第 5 节全部前置条件成立时允许 |
| `WPC-CAP-04` | 客户端重新初始化后按原 `jobId` 查询 | 在原授权允许范围内 |
| `WPC-CAP-05` | 已确认结果恢复 | 受归档可用性、授权、保留策略、容量与记录完整性约束 |
| `WPC-CAP-06` | 严格异常状态处理与失败关闭 | 执行中断、结果未确认、终止已提交未核实、清理未核实均如实保留 |

### 1.3 非目标（`WPC-NON-01` … `06`）

任意服务重启后的自动接管；任意 owner 死亡后的自动恢复；未知 Worker 或 lease 的自动接管；命令自动重放；无限制进程保活；通过放宽授权或延长截止时间实现表面上的恢复成功。

### 1.4 产品承诺表

| 承诺 | 不承诺 |
|---|---|
| MCP 会话断开/重新初始化后可按原 `jobId` 查询状态与已确认结果 | 旧 MCP session 自动延续 |
| 原授权与身份有效时可做**显式**维护交接 | 任意重启后自动接管运行中 Worker |
| 已确认最终结果可从归档恢复查询 | 运行中进程、命令或未知结果自动恢复 |
| 未确认结果明确为执行中断/未核实 | 自动重试、自动重放、自动补成功回执 |
| 终止请求可被提交并保留证据 | 提交停止即等于实际退出或控制组为空 |
| 普通 `Jobs` 始终为默认生产后端 | 静默迁移运行中普通 Jobs 到 Worker |

### 1.5 硬闸门

`deploymentReady=false`；`M-P2-NATIVE-01` 未完成；`M-P2-ROLLOUT-01` 实施未授权；`P3` 仍排在 P2 之后；普通 `Jobs` 默认；正式 `lb`/bridge/server 已具备显式 local-only Worker opt-in（2026-11-19），Cloudflare/Funnel 与 Worker 组合仍拒绝，默认未切换。任何组件返回 `deploymentReady=true` 均视为越权或伪造。

**2026-11-27 局部开发例外**：用户明确选择本地维护功能优先，批准 D2 中受限本地 owner 维护入口的代码开发与本机替身验证。该例外不解除完整 Native/ROLLOUT/P3 门禁，不授权新的真实 unit、公网、长期配置、Git 写操作或准入字段变更。

---

## 2. 术语与生命周期事件模型

### 2.1 术语

| 术语 | 含义 | 不得混用为 |
|---|---|---|
| 维护交接 | 原 Worker/owner/`permit`/授权/`T` 有效时，MCP 子进程的受控显式替换（owner 侧）或服务侧排空脱离 | 任意重启后的自动恢复、进程永生 |
| 结果恢复 | 已确认最终结果从归档读回 | 运行中进程或命令恢复 |
| 执行中断 | `JOB_INTERRUPTED`，无确认最终结果 | 命令重放、自动重试 |
| 未核实 | `unverified` / `unknown`，状态不确定、保留证据 | 失败完成或成功完成 |
| 原生验收 | 真实 unit/READY/终止/控制组证据 | 本机替身测试、隔离 lab 证据 |
| MCP 会话恢复 | 同一服务进程内重新 `initialize` 后按原 `jobId` 查询 | MCP 服务进程重启、Worker 进程重启、主机重启 |

### 2.2 五类生命周期事件（`WPC-EV-01` … `05`）

| 编号 | 事件 | 作用域 | 契约态度 |
|---|---|---|---|
| `WPC-EV-01` | MCP 会话断开 / 重新初始化 | 同一服务进程内 | 允许按 `jobId` 查询（`acrossMcpSessions=true`） |
| `WPC-EV-02` | MCP 子进程受控维护替换 | 原 Worker 内部 | 仅显式交接，条件见第 5 节 |
| `WPC-EV-03` | MCP 服务进程重启 | 进程级 | 不承诺接管或恢复未知任务（`acrossOrdinaryServiceRestart=false`） |
| `WPC-EV-04` | Worker / controller / owner 执行进程重启 | 执行方级 | 不重建 `permit`、不接管未知 lease（`acrossExecutionOwnerRestart=false`） |
| `WPC-EV-05` | Linux 主机重启 | 设备级 | 不承诺运行中任务恢复（`acrossDeviceRestart=false`） |

**这五者不是同一个生命周期事件，任何文档、接口字段或错误恢复指引不得合并表述。**

### 2.3 六类重启/恢复场景矩阵

| 场景 | 对应事件 | 产品承诺 | 代码依据 | 证据等级 |
|---|---|---|---|---|
| MCP 会话断开 / 客户端重新初始化 | `WPC-EV-01` | 可按原 `jobId` 查询任务状态与已确认结果 | `src/jobs.cjs:5-7,248-252`；`src/command-recovery.cjs:10,26` | 生产 |
| 受控 MCP 子进程维护替换 | `WPC-EV-02` | 全前置条件成立时允许显式维护交接；不换 Worker/归档锁、不延长 `T` | `src/worker-product.cjs:102-111`；`src/worker-mcp.cjs:128-138` | 本机 |
| MCP 服务进程意外重启 | `WPC-EV-03` | 不承诺自动接管原 Worker 或恢复未知运行任务 | `src/command-recovery.cjs:10,26`；`src/jobs.cjs:110-125` | 生产 |
| Worker / controller / owner 意外退出 | `WPC-EV-04` | 不自动重建 `permit`、不接管未知 lease，保留未核实状态 | `src/worker-terminal.cjs:326-327,368-369`；`src/worker-product.cjs:62-81,133-150` | 本机 |
| Linux 主机重启 | `WPC-EV-05` | 不承诺运行中任务自动恢复 | `src/command-recovery.cjs:12,27`；`src/worker-mcp.cjs:16` | 生产 |
| 已确认结果归档 | — | 在归档可用性、授权、保留策略允许时恢复查询 | `src/jobs.cjs:105-140` | 生产 |

`src/command-recovery.cjs` 的 `runningJobs` 为上述事件提供**只读描述**，且 `advisoryOnly=true`、`grantsPermissions=false`、`renewsAccess=false`、`automaticReplay=false`；它不是授权、存活证明或续期。代码未提供比本表更宽的产品保证，故不额外承诺。

---

## 3. 生命周期状态契约

### 3.1 正常路径

```text
任务创建 → 授权与登记 → 执行 → 显式维护交接（可选）
        → 重新初始化客户端 → 查询原 jobId → 结果确认与归档 → 终止与清理
```

### 3.2 状态定义（产品语义，非代码枚举）

| 编号 | 状态 | 定义 | 允许的后续 |
|---|---|---|---|
| `WPC-ST-01` | 已创建 | 任务与 `jobId` 已建立，尚未进入授权登记 | 授权与登记、拒绝 |
| `WPC-ST-02` | 已授权与登记 | 原 owner/context/授权/截止 `T` 已绑定；登记完成**不等于**准入或保活 | 执行、拒绝、到期 |
| `WPC-ST-03` | 执行中 | 仍在原授权内运行，`T` 未到、授权未撤 | 完成、显式维护交接、终止、到期 |
| `WPC-ST-04` | 维护交接成功 | 同 Worker/`jobId`/归档锁/授权/原 `T`，新旧控制器身份可分辨 | 继续执行、查询、终止 |
| `WPC-ST-05` | 已确认完成 | 终态已写入且可归档 | 归档、查询 |
| `WPC-ST-06` | 执行中断 | 无确认最终结果，禁止重放（`JOB_INTERRUPTED`） | 只查询、保留证据 |
| `WPC-ST-07` | 结果未确认 | `actionMayHaveCompleted` 可能为 true，不补成功回执 | 只查询、保留证据 |
| `WPC-ST-08` | 终止已提交但尚未核实 | stop 已下发，退出/组空未证明 | 继续观察、保留未核实 |
| `WPC-ST-09` | 资源清理未核实 | 保留 `unverified`/`unknown`，不重试、不补成功记录 | 只保留证据、人工复核 |

### 3.3 允许与禁止的转移

| 规则 | 内容 |
|---|---|
| `WPC-TR-01` | `WPC-ST-02` 不得直接跳到「已准入/可用」；READY 与准入须独立证据 |
| `WPC-TR-02` | `WPC-ST-04` 只能由 `WPC-ST-03` 在第 5 节全部前置条件成立时进入，且失败即按 `WPC-ST-06/07/08/09` 关闭，不回滚到 `WPC-ST-03` 重试 |
| `WPC-TR-03` | `WPC-ST-06/07/08/09` 为**终态证据状态**：不得自动转为 `WPC-ST-05`，不得强制转成功 |
| `WPC-TR-04` | 终止优先于维护：任一终止原因（`stop`/`panic`/`expired`/`revoked`）锁定后，不再接受交接 |
| `WPC-TR-05` | 任何 `WPC-EV-03/04/05` 不得触发自动回到 `WPC-ST-03`；新任务必须是另一个明确选择、独立核验的实例 |
| `WPC-TR-06` | 不通过延长 `deadline`、重建 `permit` 或放宽权限使状态看起来恢复成功 |

### 3.4 与现有代码字段的对应和差距

| 契约状态 | 现有实现 | 证据等级 | 差距 |
|---|---|---|---|
| `WPC-ST-01/02` | `src/worker-native-startup.cjs:145-147` 的 `startupRegisteredVerified=true`，同时固定 `readyNotificationSent=false`、`controllerAdmitted=false`、`cleanupVerified=false` | 本机 | 无生产入口；不 READY/admit |
| `WPC-ST-03` | `src/jobs.cjs:146-147,263-276` 运行集合与 `status()`；Worker 侧 `src/worker-terminal.cjs:330-345` 的 `budget` | 生产 / 本机 | Worker 侧仅本机 |
| `WPC-ST-04` | `src/worker-product.cjs` 的 `session.handoff()`；服务侧 `src/worker-mcp.cjs:128-138` 的 `handoff()` | 本机 | 两者是**不同层级的动作**，见 5.1；真实原生未验收 |
| `WPC-ST-05` | `src/jobs.cjs:203-212,263-276` 的 `completed=true` 与 `archive.finish` | 生产 | Worker 侧仅本机 |
| `WPC-ST-06` | `JOB_INTERRUPTED`（`src/jobs.cjs:137-140`） | 生产 | — |
| `WPC-ST-07` | `src/worker-submission.cjs:176`；`src/worker-terminal.cjs:383-384` | 本机 | — |
| `WPC-ST-08` | `src/worker-systemd.cjs:333-334` 的 `submitted=true, stopped=false` | 本机 | 原生观察未验收 |
| `WPC-ST-09` | `src/worker-product.cjs:70-78` 的 `phase:'unverified'`；`src/worker-terminal.cjs:484-509` 的 `observeClosed` 失败返回 `summary('unknown')` | 本机 | 真实 cgroup 未验收 |

### 3.5 终止与清理的判定规则

- 提交停止请求 ≠ 实际退出 ≠ 控制组为空（`src/worker-systemd.cjs:333-334`）。
- 停止确认丢失时，以原 receipt + 实际原进程退出核验为准，不向替代 socket 重发 stop（`src/worker-mcp.cjs:142-160`）。
- 组空不能只凭 manager ACK；未知 PID / `InvocationID` / 组 / 租约一律不 stop、不清理、不补成功回执，报告未核实。

---

## 4. 恢复契约

### 4.1 `jobId` 归属与查询

`jobId` 按工作区归属而非 MCP 会话归属（`src/jobs.cjs:5-7,248-252`）；同一工作区令牌持有者可查询。会话关闭、空闲回收、LRU 回收**不得**终止运行中的命令（`src/server.cjs:308-318`）。客户端重新 `initialize` 后按原 `jobId` 查询，不承诺旧 MCP session 延续。

### 4.2 已确认结果恢复（`WPC-REC-01`）

仅恢复 `completed=true` 且 `status` 为 `exited`/`killed`、时间戳有效的 snapshot（`src/jobs.cjs:110-125`）；受归档可用性、保留策略、容量、记录完整性与原授权约束。归档是「保存已产生的结果」，不是让运行中的命令跨服务重启继续。

### 4.3 未确认结果与执行中断（`WPC-REC-02`）

归档中存在无 snapshot 的记录时返回 `JOB_INTERRUPTED: no confirmed final result; command will not be replayed`（`src/jobs.cjs:127-140`）。查询动作的「无副作用」不代表原命令没有执行。

### 4.4 禁止项（`WPC-REC-03`）

不自动重放；不创建新 Worker 接管未知任务；不由描述推导进程重建；不把 `actionMayHaveCompleted=false` 解释为「原命令未执行」；不把 `historyRecovered=true` 解释为「原进程仍存活」。

### 4.5 `commandRecovery` 字段契约

`src/command-recovery.cjs` 的 `describeCommandRecovery()` 生成 `connection_info` 的只读字段（`src/server.cjs:27,80-82`）：`version=1` 是**描述格式版本**，不是 worker 协议或许可版本；`runningJobs` 六类标志与 `results`、`automaticReplay=false` 必须与第 2.3 节一致；后续实现不得新增「自动恢复」类字段或把 `acrossExplicitMaintenanceHandoff` 解释为自动能力。

---

## 5. 维护交接契约

### 5.1 两类交接必须区分

| 类型 | 代码位置 | 动作 | 契约定位 |
|---|---|---|---|
| 服务侧排空脱离 | `src/worker-mcp.cjs` 的 `PrototypeBackend.handoff()`；由 `src/server.cjs:370-384` 的 `close('handoff')` 调用 | 排空在途操作（`operations` 归零，≤5s）→ 重新 `checkAuthorization()` + `info()` → `state='detached'`，关闭客户端 | **不是**新 Worker 接管，**不是**任意重启恢复 |
| owner 侧子进程替换 | `src/worker-product.cjs` 的 `session.handoff()` | ≤10s 且 ≤原 `T`；`check()` + `inspectTerminalProductExecution()` → `replace` → `verifiedOpen()` | 仅替换 MCP 子进程，复用同端口，不换 Worker/归档锁/授权/原 `T` |

**实验产品组合已有跨进程编排**（2026-11-12 纠偏；本机静态证据，关联 `WPC-EV-02`）：`session.handoff()` → `replace` → controller `closeChild('handoff')` → MCP 子进程 `instance.maintenanceHandoff()` → `bridge.handoffForMaintenance()` → `PrototypeBackend.handoff()`；controller 核验旧子进程退出后 `spawnChild()`，owner 最后 `verifiedOpen()`。服务侧 detached 回执只是其中一步，不代表整个替换成功。正式入口已有 local-only opt-in 接线，但正式维护替换流程及真实产品组合完整验收仍缺失；实验编排不代表上述能力已经验收。契约要求：任一失败都不得给出 detached 成功后绕过终止，也不得把服务侧脱离当作 owner 侧替换成功的证据。

**C2 已落地的分层语义对齐（2026-11-11）**：`src/worker-mcp.cjs` 导出冻结常量 `HANDOFF_SEMANTICS`（`service-quiesce-detach` / `owner-child-replace`）与 `HANDOFF_ERRORS`（`WORKER_HANDOFF_DRAIN_TIMEOUT` / `WORKER_HANDOFF_OVERRIDDEN`）；`description()` 及 `handoff()` 返回值新增可选字段 `handoffSemantics: 'service-quiesce-detach'`。`src/worker-product.cjs` 导出 `OWNER_HANDOFF_SEMANTICS`，并在 `verifiedOpen()` 结果与 `session` 上返回 `handoffSemantics: 'owner-child-replace'`。`WORKER_` 前缀的错误恢复文案明确「服务侧排空脱离不是 owner 侧子进程替换，也不证明替换成功」；`src/worker-product-mcp.cjs` 与 `src/worker-product-controller.cjs` 在 `detached` 桥接点加了同样的说明注释。**错误码保持分层**：owner 侧仍为 `WORKER_PRODUCT_UNVERIFIED`（含 `productStage` / `productFailureStep`），服务侧码不得挪用到 owner 侧。`test/worker-handoff-contract.test.cjs` 锁定两侧常量一致、运行时字段可查、错误码不串用，以及分层字段不得进入 `.strict()` 的 `commandRecovery` 视图。

**owner 侧维护回执（2026-11-27）**：成功的 `session.handoff()` 及其后的 `status()` 返回 `maintenanceHandoff`（`version: 1`）。它绑定原 `sessionId` / `executionId` / Worker runtime / 授权摘要 / `deadline`，记录 `previousMcp` 与 `currentMcp` 的 runtime、进程身份、递增 epoch，只有核验旧进程退出后才给出 `oldMcpExitVerified=true`。交接全程持有原 `jobs/.lock` 文件描述符，核对单链接、0600、属主、原 Worker 身份、锁内容及 dev/ino；缺失、换锁或归属变化均失败关闭，不返回成功回执。`archiveLockPreserved=true` 与 `archiveLock` 记录该次核验，`controllerUnitReplaced=false` 明确仍是 MCP 子进程替换。回执是返回值的独立副本，不新增持久化令牌、续期或执行权限；它不证明任意 controller unit 替换、真实 C5/C6 矩阵或产品准入通过。

**owner 侧失败诊断（2026-11-27）**：`session.handoff()` 仍以 `WORKER_PRODUCT_UNVERIFIED` 拒绝，保留规范化的 `productFailureStep`，新增不可写、递归冻结的 `error.maintenanceFailure`。`version: 1` 仅为诊断格式；原 session / execution / Worker runtime / 截止绑定固定，`automaticReplay=false`、`grantsPermissions=false`。仅投影固定字段，不复制异常消息、路径、工作区 token、secret、capability、permit、事件信封或任意额外属性；不写新状态文件或修改角色 RPC / `commandRecovery` 协议。

| 字段 | 语义与边界 |
|---|---|
| `operationAccepted` / `stage` / `reason` | 是否进入原交接操作；阶段为 `admission` / `scope` / `archive-lock` / `replacement` / `verification`，原因为 `busy` / `closing` / `refused`；子阶段只接受既有固定 `productFailureStep` |
| `authorizationState` | 故障判定时的 `expired` / `revoked` / `changed` / `unverified`；未核实不等于授权仍有效，不回显被修改的配置或新截止 |
| `cleanup` | 仅来自原 E2：`phase` 为 `not-requested` / `pending` / `closed` / `unverified`，`status` 保留 `stopped` / `unknown` / `not-started` 等结果；首次 `requestedReason` 不被后续请求覆盖，也不伪称实际终止事件原因；退出标志、规范化失败原因及可识别的原 terminal 代码按白名单投影 |
| `originalJobs` | 仅原 E2 的 `workerExitVerified=true` 才报告 `state=stopped`、`evidence=original-worker-exit`；否则为 `unknown` / `unverified`。不据配置变更、RPC ACK、独立后续观察或归档内容推断原作业已结束，也不声明归档可读 |

已接受的交接失败会在错误、后续 `status()` 与正常返回的 `stop()` 上提供相同的已完成诊断；关闭结果均返回独立副本，调用者修改不能污染缓存。原 E2 已核实结束而归档锁描述符释放报错时，会话仍为 `unverified`，原 E2 退出事实保留，`stop()` 仍可拒绝；诊断通过交接错误与 `status()` 可得，IPC 保留规范化清理错误，不将资源异常改报成功。重复维护拒绝或查询不重发 E2、stop、handoff 或重放作业。忙拒绝，以及原操作仍在终止中的额外 closing 拒绝，仅是该请求的只读快照，不覆盖正在进行的操作；其中 `pending` 不是终态，后续查询等待原有关闭操作后反映其结果。没有在途维护时的 closing 拒绝可保存为当前诊断。C5/C6 私有 owner IPC 传递原错误诊断和状态供一致性核验，不向观察方授予许可；本机取证不提升真实准入或部署状态。

### 5.2 前置条件（`WPC-HO-P1` … `P10`）

| 编号 | 前置条件 | 代码依据 |
|---|---|---|
| `P1` | 原 owner 进程存活且身份未变 | `src/worker-product.cjs:49-56`；`src/worker-terminal.cjs:323` |
| `P2` | 原 Worker、controller、guard 身份与代次未变 | `src/worker-product.cjs:48-61`；`src/worker-instances.cjs:83-90` |
| `P3` | 原 `permit` 为原进程内的原对象，未被重建 | `src/worker-terminal.cjs:326-327,357` |
| `P4` | 原 `registry`/`context`/授权/root/工作区绑定未变 | `src/worker-product.cjs:26-27`；`src/worker-terminal.cjs:337-344` |
| `P5` | 原始截止时间 `T` 未到，且不延长 | `src/worker-product.cjs:105`；`src/worker-terminal.cjs:330` |
| `P6` | 归档单写者与归档锁 inode 未变 | `src/worker-product.cjs:20-25`；`M-P2-PRODUCT-03` 批次记录 |
| `P7` | 同 `jobId` 可查询，命令未自动重跑 | `src/jobs.cjs:137-140`；`M-P2-PRODUCT-03` 批次记录 |
| `P8` | 替换复用同端口，先核验旧子进程退出再新建，未知端口占用不换端口 | `src/worker-product.cjs:48-59`；`M-P2-PRODUCT-03` 批次记录 |
| `P9` | 无并发 `busy`/`closing`，终止 latch 未锁定 | `src/worker-product.cjs:96-109,113-130` |
| `P10` | 服务侧在途操作排空完成且授权复核通过 | `src/worker-mcp.cjs:128-138` |

任一条件不成立即拒绝交接并进入第 3.2 节的失败关闭状态，不重试、不回退普通 `Jobs` 重跑。

### 5.3 允许与禁止动作

允许：单序 `prepare/open/replace/close/status`；丢 ACK 后只查询原 `operationId`；固定 600 私有 socket；同端口子进程替换；维护后要求客户端重新 `initialize`。

禁止：第二次 `prepare`、重放旧事件、更换 Worker/归档锁、延长 `T`、放宽权限、自动切回普通 `Jobs` 重跑、按裸 unit 名批量清理、对替代目标发送 stop。

### 5.4 失败矩阵（`WPC-HO-F1` … `F9`）

| 编号 | 失败场景 | 契约处置 |
|---|---|---|
| `F1` | 维护请求与在途工具并发 | 关闭新准入、排空已接受调用、原身份/授权仍有效才交接，不取消原 `T` |
| `F2` | `stop`/`panic` 与维护并发 | 终止优先；不得给出 detached 成功后绕过终止 |
| `F3` | 到期/撤权而控制器不在 | 原看门狗仍执行终止，不依赖新控制器连接 |
| `F4` | RPC 确认丢失 | 停止以原 receipt + 实际退出核验；`run` 不重发，查询原 `jobId` |
| `F5` | 未知 PID / `InvocationID` / 组 / 租约 | 不对替代目标 stop，不清理未知锁，不补成功回执，报告未核实 |
| `F6` | 交接超时或预算耗尽 | 保留 `unverified`，失败关闭，不回滚重试 |
| `F7` | 子进程崩溃或端口身份不符 | 不换端口、不结束未知持有者；`WPC-ST-07/09` |
| `F8` | owner 死亡 | 不重建 `permit`、不接管 E2，仅关闭自己的入口，使用原 backend/receipt 机制 |
| `F9` | 交接或接入失败 | 不自动切回普通 `Jobs` 重跑、不创建新 Worker 接管旧 `jobId`、不延长原 `T`；新启动必须是另一个明确选择、独立核验的实例 |

### 5.5 终止优先级

`stop` / `panic` / `expired` / `revoked` 任一首次锁定后即优先于维护；不新增 panic 升级协议，不因维护失败授权继续运行（`src/worker-product.cjs:62-81`；`docs/DUAL_AGENT_REVIEW_2026-10-15.md:1361-1368`）。

**失效原因与 C5 独立 owner（2026-11-27）**：owner 侧维护失败和后台授权观察共用原授权的失效原因判定：原 `T` 已到记为 `expired`，工作区禁用、命令撤权或写权限变化记为 `revoked`，其他失败记为 `stop`；已锁定的首次终止原因不被覆盖。C5 执行器分别创建三个独立 owner，每个 owner 仅启动一次原生产品组合，许可对象始终留在原进程；IPC 只传递状态、终止请求与证据。owner 死亡场景仅终止该次直接创建且核验过身份的 owner 子进程，由原有角色关闭入口与作业，观察方不重建 owner / `permit` 或补交 E2 成功记录。撤权和到期仍由原 owner 使用原许可结束。前一组合未核实关闭时不启动下一组合；本机进程回归与隔离真实 unit 证据分别记录；2026-11-27 已取得 owner 死亡、命令撤权与 T 后拒绝的真实产品组合取证，完整原生准入仍未完成。

**C6 拒绝与清理分开取证（2026-11-27）**：独立原 owner 分别验证写权限撤回、配置截止时间篡改和同内容归档锁换 inode。会话建立时即持有原归档锁描述符，维护前后均核对该原 inode 与内容，关闭会话时释放描述符。拒绝后核验原作业收尾、无重放、无可见新 MCP epoch、原 offer / execution / 授权截止不变及独立 unit/cgroup 缺失证据。配置中的伪截止不替代原 `T`；`WORKER_TERMINAL_SCOPE_CHANGED` 的 E2 结果必须保留 `unverified`，不得恢复配置或重建许可换取成功。执行器可在记录该结果后结束自己创建的原 owner，另行观察既有角色退出；独立退出证据不提升 E2 清理结果，汇总仍保留 `c6TerminalCleanupVerified=false` 和 `status=unverified`。这类拒绝矩阵通过仅证明安全断言，不等于完整原生准入。

**T 后拒绝不等于存活至 T**：原生 Worker 的既有 `RuntimeMax` 按提交预留保守扣减，可能先于原 `T` 结束并使原 owner 锁定 `stop`。C5 到期场景必须实际等到原 `T` 后再次探测执行，验证拒绝、无重放及原 execution 的事件摘要；分别记录 `observedTerminalReason` 与 `originalExpiryTerminationVerified`。原事件为 `stop` 时不得改称 `expired`，也不得宣称已证明 T 触发终止；不延长 Worker 时限以迎合测试。

---

### 5.6 受限本地 owner 维护入口（2026-11-27）

`src/worker-owner-maintenance.cjs` 的 `startOwnerMaintenance({registry, session})` 只接受原进程内已登记的真实 session 与其原 registry，拒绝复刻对象、其他 owner 或未知 session。`createNativeProduct({localMaintenance: true, ...})` 显式启用，默认 false；返回 `session.maintenance.descriptorPath` 与 `close()`，原 factory session 的 `stop()` 也关闭入口。它不是独立 owner 启动器或 Jobs-compatible backend，不改变既有 `lb maintenance` 的只读盘点语义。

- 入口为 0700 原登记目录中的 0600 Unix socket 与 0600 `owner-maintenance.json`。描述文件包含仅限该入口的随机凭据、原 owner 进程身份、session/execution/Worker/原 T、目录与 socket 身份；该凭据只请求原 owner 调用现有 API，**不是 E2 permit**，不能重建终止许可、换代、续期或创建 Worker。不得把描述文件或凭据放进 argv、日志或远程 MCP 输出。
- 仅支持 `status`、按原请求 ID `result`、显式 `handoff` 与 `stop(stop|panic)`。变更请求必须 ACK，交接还绑定预期 MCP runtime 与 epoch；新变更到原 T 即拒绝。原 owner/API 仍负责所有授权复核与 E2，读终态不恢复运行权限。
- 同一请求 ID 的相同请求只返回原操作，内容冲突拒绝；确认丢失只查询原 ID，不自动重发。最多保留 16 条交接记录，另保留一次终止槽；历史填满不阻断原终止。busy 返回忙，终止可抢占维护，首次终止原因不变。关闭仍在途时返回 pending，不把旧 open 快照当当前证据。
- 正常交接返回旧新 MCP 身份及原 Worker/锁/T 守恒回执，客户端必须重新 initialize 并按原 jobId 查询；未核实 stop 明确 `failed / OWNER_MAINTENANCE_CLEANUP_UNVERIFIED`，保留原 terminal 与维护诊断，CLI exit 2，不补成功。
- 描述文件与 socket 被替换或不再私有即拒绝。绑定 socket 使用原目录句柄下的独立绑定目录，再独占发布；关闭时只删除原 inode/原内容，保留同名替换文件并报告清理异常。关闭失败不静默吞掉，也不补发 E2。
- 单独的维护入口默认不保活，调用方须在自己的清理流程调用 `session.stop()` / `maintenance.close()`；可选宿主接线见 §5.7。它不安装常驻服务或自动发现/接管旧描述文件；非正常退出后的残留只作为未核实证据，不自动清扫或恢复。

协议是独立的本地控制格式 v1，不改变 Worker/MCP 协议或原许可版本。输出只投影固定状态、身份、维护回执和白名单失败字段，不传递工作区 token、permit、原始异常或内部控制凭据。实现/本机验证不构成 C 层准入或 D2 完整原生部署验收。

`scripts/lb owner-maintenance` 直接执行这一本地 CLI，由同一处实现解析参数、校验描述文件和 ACK、输出 JSON 及退出码。调用方提供原描述文件绝对路径。`scripts/lb maintenance` 仍提供普通服务的只读盘点。

### 5.7 原 owner 宿主与关闭后只读记录（2026-11-27）

`hostOwnerSession({registry, session})` 只托管已明确选定的原进程内 session/registry，同一 session 不重复托管。`createNativeProduct({localMaintenance: true, localOwnerHost: true, ...})` 显式接线，两项默认 false，缺失前项即拒绝。宿主提供描述文件路径、`stop()`、`completion` 与 `maintenance.close()`；保持原本地 listener 存活直至原关闭通知到达，不创建新 owner、unit、Jobs backend 或 `process.exit()`。SIGTERM/SIGINT 与显式 stop 共用原终止 latch；到期/撤权沿用原 watchdog，首次原因、原 T、动作配额与 E2 许可不变。

底层 `session.completion` 只通知原关闭尝试已经结束，递归冻结 `{reason, result, resourceCleanupVerified}`，包括归档句柄释放失败；原 `stop()` 的拒绝行为与 E2 退出事实保留。宿主 completion 进一步等待入口关闭与本地操作记录收齐，移除自己的信号监听器，仅全部核实时 resolve；否则拒绝 `WORKER_OWNER_HOST_UNVERIFIED` 并给出冻结 `error.outcome`。宿主模式的 `maintenance.close()` 等同完整 stop；普通维护入口的 close 仍只关闭入口。原 E2 结束后本地记录排空最多 1 秒，不扩展原生执行/收尾预算；排空未完成或资源释放失败不能宣布宿主成功。

宿主独占发布 0600 `owner-maintenance-closed.json`，最多 17 条操作记录、256 KiB，不覆盖既有文件。它只保存白名单维护结果与原关闭事实，不保存凭据、permit、命令或作业日志。校验原目录身份、owner/context/offer、session/execution/Worker/T、终态一致性与私有属性后，同一个描述文件路径可在原描述文件已移除时提供离线只读 status/result；已有异常描述文件不得绕过。已读取的回执若换 inode/内容/时间戳即拒绝。`evidence=saved-owner-outcome` 明确是历史记录，旧操作成功不等于原进程仍存活；当整体 `ownerOutcome.phase=unverified` 时，CLI exit 2，包括查询历史成功操作。丢确认只读查询原 ID，不重试变更，不从记录重建会话或终止许可。

原 E2 成功而入口清理失败时，独立退出事实与宿主未核实并存。回执先刷盘文件内容，再在原目录句柄下独占发布文件名并刷盘目录。目录刷盘成功前保留临时链接，读取端只接受单链接回执。刷盘、身份核验或发布失败时宿主 completion 拒绝。发布前仅清理已核对的自有临时文件，发布后保留未核实的双链接和异常现场。此顺序确认正式名称的刷盘，未验证突然断电后临时链接的移除是否持久。任何残存双链接、缺失或不安全回执均保持未知。

关闭报告的 `ownerOutcome.terminalCleanupVerified` 独立于会话资源释放。固定阶段 `e2`、`session-resources`、`operation-results`、`control-cleanup` 分别表示各自未核实，按这个顺序列在 `failureStages` 中。宿主的进程内报告额外给出 `receiptPublished`。发布失败时追加 `receipt-publication`，保留此前各阶段的结果。旧版回执缺少阶段字段时仍按既有规则读取。普通非宿主入口仍按原 E2 操作返回结果。

`scripts/owner-start.cjs` 提供独立实验前台装配。它以显式工作区 ID、已有私有 `prototype.json` 和已核验的独立 READY 产物为输入。注册上下文使用原绝对截止、当前工作区和授权指纹，以新身份初始化未使用的状态目录。就绪只公开描述文件路径、工作区 ID 和截止。启动期间的 SIGTERM/SIGINT 由前台入口记录，随后由原宿主执行单次收尾。启动失败沿用原启动期凭据和冻结规则，只有宿主 `completion` 核实时才报告成功关闭。2026-11-29 隔离实机已验证前台启动、在线状态、维护 CLI stop 和退出后的保存回执。前台就绪时 guard 为 `activating/start`，原 E2 终止流程再观察 manager 接受 READY。默认入口接线仍待裁定。

原生会话在首次请求 controller 开放 MCP 前，以原 E2 待命绑定逐一核验 Worker、controller 和 guard 的当前代次、控制组和 manager 状态。Worker 和 controller 应为 `active/running`，guard 应为 `activating/start`。随后复核原工作区命令授权和截止。查询共用原装配和开放预算，失败在前台诊断中标记 `productStage=pre-open` 并按现有终止权限收尾。原 E2 终止阶段再单独核实 manager 接受 READY。

### 5.8 关闭后原作业归档查询

本地 `owner-maintenance --job` 接受原描述文件绝对路径和原 jobId。已核实的宿主关闭记录绑定原目录、会话和 Worker。归档独立验证版本、原 Worker runtime、工作区 ID/根路径及当前根目录身份。当前私有 `prototype.json` 仍须匹配原授权指纹并允许命令访问。原截止只限定执行权限，查询按既有 24 小时归档保留策略判断。

读取使用既有私有归档格式和固定大小边界，要求归档目录无写锁，按 UTF-8 字节分页。返回前复核授权、关闭记录和归档。缺失确认快照时返回 `JOB_INTERRUPTED`，不返回部分日志。维护记录和作业结果使用各自的证据字段。该入口使用本机替身验证，正式启停与完整 Native/ROLLOUT 验收仍待完成。

`--jobs` 使用相同的关闭、当前授权、归档归属及保留期校验，按创建时间倒序返回作业索引。每行只包含 jobId、时间和结果状态，确认结果附退出状态与归档状态。索引只按文件属性检查日志是否匹配归档，正文通过 `--job` 查询。扫描有界，超限或候选元数据无法核验时退出 2。可确认归属但缺少终态或日志证据的记录分别标记 `interrupted` 或 `unverified`。

### 5.9 维护前在途作业概览

`--active-jobs` 通过私有维护入口查询原 Worker 的内存队列。仅列当前工作区内至多四项在途作业的 jobId 和运行或停止中状态。查询绑定原 Worker 进程、socket、工作区和原截止时间，响应绑定当前 MCP runtime/epoch，且在读取前后核验原会话。概览不占用变更操作记录或终止配额，不装载归档，也不保存在关闭回执中。

概览是采样结果，作业启动未确认、交接在途、关闭、撤权、到期或核验失败时返回未知。之后的交接或终止仍使用原有授权检查和首次终止规则。

### 5.10 本地维护连接时限

私有入口最多同时接入四条连接，每条只承载一个请求。从接入开始给请求 1 秒完成 HTTP 接收和校验，逾期连接释放，未接纳的请求不占用操作记录或终止配额。接纳后的响应传输另有 1 秒窗口。响应窗口结束只释放连接，已接纳操作沿用原 T、原 E2 和原请求 ID。状态查询共用在途读取，在途作业概览最多同时执行一次，均不消耗终止配额。

CLI 的正值 `--wait-ms` 自查找描述文件开始计算单调截止，覆盖初次提交确认、每次结果请求和回执发布等待。后续请求只查询原操作 ID。预算到期附 `waitTimedOut=true`，保留已核实的 pending 或提交确认未知。默认 0 只执行一次提交尝试。客户端停止等待后，已接纳操作仍按原权限和截止处理。

独立 `--result --wait-ms` 共用相同上限，启动后仅查询原操作。socket 已关闭但描述文件仍在时，仅能等待已核对身份、内容和 inode 的同一描述文件移除，之后读取原关闭回执。未知请求在查到已核实的操作记录后终止查询。若截止前无法核实，保留已取得的 pending 或返回 unknown，并带原请求 ID。

只读状态与原请求查询以 `readDiagnostic` 投影本次失败阶段和固定原因，阶段限定为 descriptor、receipt、connection、binding、wait。等待截止优先标为 wait/expired，缺失或仍有发布链接的回执标为 receipt/unavailable，已观测的连接错误标为 connection/failed。身份或内容核验失败保持 unverified。输出经白名单校验，只含阶段与原因，保留原请求 ID 和现有状态及退出码语义。

## 6. 普通 `Jobs` 与 Worker 职责边界

### 6.1 默认后端（`WPC-BND-01`）

`src/server.cjs createApp()` 默认 `commandBackend=null`，`jobs = commandBackend || new Jobs(...)`；`scripts/lb` 白名单透传显式 opt-in 环境，`src/bridge.cjs resolveWorkerBackend()` 经 `src/worker-backend-optin.cjs` 校验精确 ACK/路径/身份/期限后装配 `attachPrototypeBackend()`，`server.start()` 经 `appOptions()` 投影；错误请求失败关闭、不回退，公网组合拒绝。无 opt-in 时仍为普通 Jobs。`createNativeProduct().start()` 返回 session，不是可直接注入的 Jobs backend，入口无需为“完成接线”而直接调用该工厂。**普通 Jobs 默认及准入/部署闸门不变。**

### 6.2 选择规则（`WPC-BND-02`）

Worker 只能通过显式 opt-in 进入；`createApp` 的混用保护 `WORKER_BACKEND_OPT_IN_INVALID` 不得删除（`src/server.cjs:233-234`）：`commandBackend` 与 `archiveDirectory`/`publicGuard`/`codingGuard`/不一致的 `configPath` 混用时直接拒绝。每请求经 `commandBackend.allows(w, list)` 复核（`src/server.cjs:298`）。`PrototypeBackend.description()` 始终为 `experimental: true`（`src/worker-mcp.cjs:97-101`）。

### 6.3 迁移禁令（`WPC-BND-03`）

不静默迁移正在执行的普通 `Jobs`；不在失败时自动回退普通 `Jobs` 重放原命令；换模式不重用旧运行中的 `jobId`/lease；旧结果仅在原授权归档允许范围内查询。

### 6.4 职责划分

| 职责 | 普通 `Jobs` | Worker（显式 opt-in） |
|---|---|---|
| 命令执行与 `jobId` 归属 | 生产默认 | 实验/受限实例 |
| 已确认结果归档 | `JobArchive` 单写 | 同契约，不引入第二归档 |
| 跨 MCP 会话查询 | 支持 | 支持（本机证据） |
| 显式维护交接 | 不适用 | 第 5 节条件 |
| 跨服务/设备重启续跑 | 不支持 | 不支持（非目标） |
| 公网入口与期限 | `src/bridge.cjs` 管理 | 同一权限/停止/截止规则，不随域名改变 |

---

## 7. 模块分类与复用决策

分类定义：`保留`＝保持现状、作为契约基线；`限制使用`＝仅在显式实验/隔离边界内；`待重构`＝契约确立后需改接口语义，须单独方案与授权；`暂不接入`＝代码保留但不接生产入口；`非目标`＝不纳入新产品范围。

| 模块 | 类别 | 理由 | 后续动作 |
|---|---|---|---|
| `src/worker-native-product.cjs` | **保留 · 限制使用 · 暂不接入** | `used` 一次性门闩（`:14,17`）、`createNativeStartup` 的 `WORKER_NATIVE_STARTUP_ALREADY_USED`（`src/worker-native-startup.cjs:42-45`）与 `once()` 的独占 claim + `wx` 写入（`:25-35`）已实现「新实例需独立核验、失败冻结、不重试同一 registry」，与 `WPC-TR-05` 及非目标 1–5 **一致**，不是缺陷 | C3 重评后取消「待重构」分类；保留代码、不删除或大规模重写；若未来需要同一 registry 多次显式启动，属新产品需求须另行评审 |
| `src/worker-native-startup.cjs` | 保留 | 默认 v5/LIR1；只到 `startupRegisteredVerified`，明确不 READY/admit/清理，与新契约一致 | 复用作「授权与登记」证据链 |
| `src/worker-product.cjs` | **保留（契约基线）** | `handoff()`、`verifiedOpen()`、watchdog、`stop()` 与 `discardPrepared()` 已实现第 5 节多数失败关闭语义；C2 已导出 `OWNER_HANDOFF_SEMANTICS` 并返回 `handoffSemantics` | C1 已按 `WPC-HO-P1..P10` / `F1..F9` 编号化回归；不放宽预算 |
| `src/worker-terminal.cjs` | 保留 | E2 准备/执行/终止/观察、`observeClosed` 失败返回 `unknown` | 保持「提交 ≠ 退出」「不重发 E2」 |
| `src/worker-systemd.cjs` | **限制使用** | `allowStop=false` 默认拒绝普通 stop；`stopTerminal` 独立权限路径、丢 ACK 永久消耗 generation | 真实 unit/READY/终止证据范围由 `M-P2-NATIVE-01` 重评；不得据 lab 证据标为原生验收通过 |
| `src/worker-native-product-scope.cjs` | 保留 | 私有 manifest 固定 `60000/5000/70000`，是时间不变式单一来源 | 常量值在长期约束下不变 |
| `src/worker-instances.cjs` | 保留 | `700/600` 私有状态、`O_NOFOLLOW`、bootId/context/generation 校验 | 复用作身份与代次状态基座 |
| `src/worker-mcp.cjs` | 保留 | `PrototypeBackend` 的 `handoff()`/`stop()`/`description()` 已具服务侧契约；C2 已落地 `HANDOFF_SEMANTICS` / `HANDOFF_ERRORS` 与分层 recovery 文案 | 与 `WPC-BND-02` 对齐；普通入口仍不选择它 |
| `src/command-recovery.cjs` | **保留（生产）** | 只读描述已接入 `connection_info`，六类标志与新契约一致 | 后续实现不得新增「自动恢复」字段 |
| `src/jobs.cjs` | **保留（生产）** | 默认后端、只恢复 confirmed snapshot、`JOB_INTERRUPTED` | 默认不变，不静默迁移 |
| `src/server.cjs` | **保留（生产）** | `createApp` 默认与混用保护、`close('handoff')` 编排 | local-only 显式 opt-in 已接线；公网与日常维护验收仍待 ROLLOUT |
| `src/bridge.cjs` | **保留（生产）** | 公网期限、`PUBLIC_ACK`/`assertPublicReady`、隧道启停 | 暂不接 Worker 后端；外网关闭证据由 ROLLOUT 单独核验 |
| `scripts/rollout-design-review.cjs` 等只读评审脚本 | 暂不接入 | `GATES` 仍是旧四门槛、固定行号会随文档偏移 | 需单独授权同步门槛链，见第 11 节 |

---

## 8. 验收矩阵

> **证据不得跨层替代**（`M-P2-WORKER-DECISION-01` W7）：分阶段隔离证据链只是研发取证方法，不等于完整真实 Native 产品组合验收；本机替身测试、真实 unit 隔离测试、产品组合测试须分别标注等级。

### A 层：生产现成能力（可直接复核）

| 编号 | 验收项 | 证据类型 | 通过条件 | 当前状态 |
|---|---|---|---|---|
| `WPC-ACC-A1` | 默认后端仍为普通 `Jobs` | 源码 + 只读启动核验 | `commandBackend=null`；`createApp` 混用保护在位 | 默认已具备；local-only Worker opt-in 已另行接线 |
| `WPC-ACC-A2` | 跨 MCP 会话按 `jobId` 查询 | 生产回归 | 会话关闭/重建后仍可查，命令不被误杀 | 已具备 |
| `WPC-ACC-A3` | 已确认结果恢复 | 生产回归 | 仅 `completed=true` snapshot 可恢复 | 已具备 |
| `WPC-ACC-A4` | 未确认结果为 `JOB_INTERRUPTED` | 生产回归 | 不重放、不补终态 | 已具备 |
| `WPC-ACC-A5` | `commandRecovery` 描述一致 | Schema + 回归 | 六类标志、四个 `false` 常量与第 2.3 节一致 | 已具备 |

### B 层：本机契约（不得标为生产可用）

| 编号 | 验收项 | 证据类型 | 通过条件 | 当前状态 |
|---|---|---|---|---|
| `WPC-ACC-B1` | 维护交接前置条件 | 本机受控用例 | `P1..P10` 逐项成立才交接；缺一即失败关闭 | C1 已编号化 10 条并锚定证据；`P9`/`P10` 已补真实用例，其余由既有回归锚定，仍为本机证据 |
| `WPC-ACC-B2` | 交接失败矩阵 | 本机 9 场景 | `F1..F9` 全部保留 `unverified`/`unknown`，无自动重放 | C1 已编号化 9 条；`F6`/`F9` 已补真实用例，其余由既有回归锚定，仍为本机证据 |
| `WPC-ACC-B3` | 终止优先于维护 | 本机双向并发 | 终止 latch 锁定后交接被拒 | 已有本机证据；C1 补 `F2/F9` 停止后拒绝交接断言 |
| `WPC-ACC-B4` | 丢 ACK 只查询原 `operationId` | 本机 RPC 注入 | 不重发动作、不向替代 socket 发 stop | 已有本机证据 |
| `WPC-ACC-B5` | 原 `T` 与授权不变 | 本机预算/撤权用例 | 不延长、不放宽、不重建 `permit` | 已有本机证据；C1 补 `P10` 授权复核失败拒绝 detached |
| `WPC-ACC-B6` | 结果未确认与清理未核实 | 本机状态核验 | 不补成功回执、不重试、保留证据 | 已有本机证据；C1 补 `F6` 排空超时保留 `unverified` |
| `WPC-ACC-B7` | 两类交接语义分层 | 本机常量/运行时字段 + 源码锚点 | 服务侧与 owner 侧语义标识不同且冻结，错误码不串用，分层字段不进入 `commandRecovery` | C2 已实现并有回归（`test/worker-handoff-contract.test.cjs`） |

### C 层：原生证据（`M-P2-NATIVE-01` 重评后确定范围）

> **交叉引用**：本层 `WPC-ACC-C1..C6` 的有效范围、证据规则与完成标准，见 [归档 N2/N3/N5](project_plan_backup.md#m-p2-native-01-验收范围重评2026-11-11)；当前逐项差距与决策材料见 [2026-11-27 准入复核](NATIVE_ACCEPTANCE_REVIEW_2026-11-27.md) 和 `PROJECT_PLAN.md` §1.11。本表要求不变，不将历史“证据未取得”快照作为当前结论；本次仅同步事实，未提升验收状态。

| 编号 | 验收项 | 证据类型 | 通过条件 | 当前状态 |
|---|---|---|---|---|
| `WPC-ACC-C1` | 三角色身份与归属 | 真实 unit / `InvocationID` / `MainPID` / cgroup | 同名换代、未知调用者、错误组一律不提交/不接管 | 已有真实产品组合正向身份取证；异常矩阵与完整验收未完成 |
| `WPC-ACC-C2` | READY 与准入 | 原 guard 发送 + manager 独立观察 | 登记成功或 notify 回调不等于 READY 已接受 | 已有真实产品组合 READY 取证；`admitted=false`，不构成准入 |
| `WPC-ACC-C3` | 终止链与控制组排空 | 原进程退出 + cgroup 组空 + 外部核验 | ACK/receipt/组观察任一缺失即未核实 | 已有真实产品组合终止/组空正向取证；完整矩阵未验收 |
| `WPC-ACC-C4` | 原生退出证明 | `stopTerminal` 提交后的外部观察 | `submitted=true` 不得单独宣布成功 | 已有原生提交后外部退出正向取证；未标验收通过 |
| `WPC-ACC-C5` | owner 失效与共同截止 | 原 `T` 不变、guard 不依赖旧 owner 会话 | owner 死亡不重建 `permit`、不接管 | 11-27 已有独立 owner 死亡/撤权/T 后拒绝真实取证；提前结束的事件保留 stop，不证明由 T 触发终止；完整准入未验收 |
| `WPC-ACC-C6` | 真实维护交接 | 同 Worker/`jobId`/归档锁/授权/原 `T` | 前后身份/权限/截止变化即拒绝 | 11-27 正常维护与写撤权/截止篡改/换锁拒绝已取真实证据；截止篡改 E2 仍 unverified，完整异常矩阵与准入未完成 |

**移出当前产品范围**（原六项矩阵中与「完整持续保活」绑定的部分）：任意 MCP 服务重启自动接管、owner 死亡自动恢复、跨主机重启任务连续性，以及以进程永生为前提的长期稳定性证明。这不等于降低安全验收标准；C1–C4 的真实证据仍不可缺少。

### D 层：入口与客户端（`M-P2-ROLLOUT-01`，实施未授权）

| 编号 | 验收项 | 通过条件 | 当前状态 |
|---|---|---|---|
| `WPC-ACC-D1` | 显式 opt-in 开关 | 关闭时行为与现状逐项一致；开启时仍不改默认后端 | local-only 实现与本机回归已交付；完整 D 层未验收 |
| `WPC-ACC-D2` | 普通启停接线 | `start`/`stop`/`restart`/`panic`/maintenance 下 owner 绑定、截止、失败冻结、有界清理回归通过 | 用户批准局部开发例外。独立前台启动、私有维护 CLI stop 和关闭后只读回执已通过隔离真实 unit 验收。普通服务启停入口与完整原生部署仍待验收 |
| `WPC-ACC-D3` | Cloudflare 与 Funnel 分别核验 | 两条路径均过 `PUBLIC_ACK` + `assertPublicReady`；退出后规则/端口/租约无残留且外网关闭 | 未开始 |
| `WPC-ACC-D4` | 真实 ChatGPT/Arena 联调 | 长 job 交接/恢复、错误后查询、到期/撤销与外网关闭核对，含独立复核 | 阶段 C 已有 ChatGPT 网页原型验收与 F5 核心结果；F5 两项步骤缺口保留，原生组合/Arena 完整验收未完成 |
| `WPC-ACC-D5` | 长期稳定性与准入决定 | 仅在 S0–S4 全通过且证据充分后评审；改默认值另行评审 | 未开始 |

### 8.1 验收判定规则

- 任一层失败即冻结后续层，只处理仍可核实的当前 generation；`unverified` 如实记录，不自动公开、重启、续期或重放。
- C 层不得由 A/B 层替代；D 层不得由 A/B/C 层替代。
- `deploymentReady` 的变更只在全部必要门槛完成并独立复核后另行评审，不由任何单层通过推导。

---

## 9. 不变式与长期约束

| 编号 | 不变式 |
|---|---|
| `WPC-INV-01` | 失败关闭并保留 `unverified` / `unknown` |
| `WPC-INV-02` | E2 不重发；丢失 ACK 后只查询原 `operationId` |
| `WPC-INV-03` | owner 死亡不重建 `permit` |
| `WPC-INV-04` | 不接管未知 lease，不清理未知锁 |
| `WPC-INV-05` | 终止优先于维护 |
| `WPC-INV-06` | 单写归档；归档锁 inode/内容在交接前后一致 |
| `WPC-INV-07` | 原始 `T` 不放宽，不延长 deadline |
| `WPC-INV-08` | owner secret、`childCapability`、工作区 token 相互隔离 |
| `WPC-INV-09` | 私有 `600` socket 与 `O_EXCL` 状态写入机制保持 |
| `WPC-INV-10` | 不自动回退普通 `Jobs` 重跑 |
| `WPC-INV-11` | 提交停止请求不等于实际退出或控制组为空 |
| `WPC-INV-12` | 不按裸 unit 名批量清理，不结束该用户全部 node 进程 |

长期不变约束（`M-P2-WORKER-DECISION-01` W6，正式拒绝 B）：不放宽 51 秒绝对验收窗口；不修改生产时间常量；不开启 `allowStop=true`；不执行完整 C3-B；不绕过原 owner/`permit`/E2/终止授权；不改变普通 `Jobs` 默认；不自动回退重放；真实 unit、公网窗口、开机自启/linger 操作始终须单独授权。

**C 是产品语义调整，不代表上述机制已全部通过真实生产环境验收。**

---

## 10. 生产代码改造的准入条件与建议分批

> **授权按批次逐项确认。** 用户先要求「交付独立技术契约文档」，再授权 `C1 → C2 → C3/C4 必要性重评`。截至 2026-11-11：`C1`/`C2` 已按 `G1..G6` 实施并回归，`C3`/`C4` 经重评**不实施**（见 10.3）。本契约本身不授权任何真实 unit、公网窗口、时间常量、`allowStop`、正式后端切换或 ROLLOUT/P3 工作。

### 10.1 准入条件（`WPC-IMP-G1` … `G6`）

1. 本契约经用户确认，或明确指出需修订的条款。
2. 改造范围点名到文件、函数与接口，并列出失败矩阵与回归范围。
3. 明确不触碰 W6 长期约束（时间常量、51 秒、`allowStop`、普通 Jobs 默认、完整 C3-B）。
4. 明确不触碰真实 unit、现有 12 小时 Funnel 公网窗口、凭据/权限/linger/服务配置。
5. 明确不改 `scripts/lb` 运行入口、不切正式后端、不进入 ROLLOUT 实施或 P3。
6. 明确回归方式与「不虚构全绿」的记录口径。

### 10.2 建议分批与实际状态

| 批次 | 状态（2026-11-11） | 范围 | 依据 | 明确禁止 |
|---|---|---|---|---|
| `WPC-IMP-C1` | **已实施** | 把 `WPC-HO-P1..P10` 前置条件与 `F1..F9` 失败矩阵固化为可复核的本机契约回归（复用既有 fixture，不新增协议版本） | 第 5 节、B 层 | 不改生产入口、不改时间常量 |
| `WPC-IMP-C2` | **已实施** | 统一 `PrototypeBackend.handoff()`（服务侧排空脱离）与 `worker-product.cjs` 的 `handoff()`（owner 侧替换）的语义描述与错误码 | 5.1、B7 | 不改后端选择、不新增自动恢复 |
| `WPC-IMP-C3` | **评估后不实施** | 原拟为 `createNativeProduct` 的一次性语义设计「新实例需独立核验、失败冻结、不重试同一 registry」的显式边界 | 第 7 节、10.3 | 不删除或大规模重写该工厂 |
| `WPC-IMP-C4` | **评估后不实施** | 原拟把 `commandRecovery` 字段与第 2.3 节对齐 | 4.5、10.3 | 不新增「自动恢复」字段、不改默认后端 |

`M-P2-NATIVE-01` 的验收范围重评、ROLLOUT 的显式 opt-in 接线不属于本里程碑的代码改造，须在新契约稳定后分别安排。

### 10.3 C3 / C4 必要性重评（2026-11-11，只读评估，不实施）

**结论：`WPC-IMP-C3` 与 `WPC-IMP-C4` 均不需要生产代码改造**，本批未改这两个模块的生产代码。

#### C3：一次性语义不是缺陷

原动机是在旧目标（进程永生、任意重启后同一 Worker 继续）下，把「同一 registry 不可二次启动」视为待解决问题；该目标已由 `M-P2-WORKER-DECISION-01` 停用。按新契约逐项核对实际代码：

| 契约要求 | 现有实现 | 判定 |
|---|---|---|
| 新实例需独立核验 | `src/worker-native-product.cjs:13` 校验 driver / `command` / 绝对 `transportDirectory`；`src/worker-native-startup.cjs:38-41` 校验 registry、driver、登记策略 | 已满足 |
| 失败冻结、不重试同一 registry | `src/worker-native-product.cjs:14,17` 的 `used` 门闩；`src/worker-native-startup.cjs:42-45` 的 `used` 与 `WORKER_NATIVE_STARTUP_ALREADY_USED`；`once()` 独占 claim + `wx` 写入（`:25-35`，注释明确 "Exclusive claim survives failure"） | 已满足 |
| 不自动接管、不重放 | `WPC-TR-05`、`WPC-NON-01..05`；`deploymentReady:false, experimental:true`（`src/worker-native-product.cjs:15`） | 已满足 |

因此「显式边界」已存在，重复实现只会引入第二个状态来源。第 7 节已把该模块从「待重构」纠正为「保留 · 限制使用 · 暂不接入」。**仅保留为产品需求备选**：若未来需要同一 registry 多次显式启动，必须以新的产品需求单独评审，不属于本里程碑。

#### C4：只读描述与契约已逐项一致

`src/command-recovery.cjs` 的 `describeCommandRecovery()` / `commandRecoverySchema` 与 2.3、4.5 逐项比对：六类 `runningJobs` 标志分别对应 `WPC-EV-01..05` 与显式交接；`advisoryOnly=true`、`grantsPermissions=false`、`renewsAccess=false`、`automaticReplay=false`、`results.unconfirmedResultCode='JOB_INTERRUPTED'` 均一致；`.strict()` schema 与 `.describe()` 已明确「Maintenance survival requires an explicit local handoff within the original authorization」。`test/command-recovery.test.cjs:22-23` 固定了额外字段必须被拒，C2 新增的分层字段也已由 `test/worker-handoff-contract.test.cjs` 断言不得进入 `commandRecovery`。

唯一潜在误读是 `acrossExplicitMaintenanceHandoff=true`（`workerPrototype=true` 时）被当作自动能力；字段名含 `Explicit`，且 2.3 / 4.5 / W12 术语表已澄清。改动描述或加「Schema 兼容字段」反而会触碰 `.strict()` 边界并增加歧义。**结论：无实质歧义，不改代码、不改 schema、不新增字段。**

> 重评依据为只读源码核对与既有回归（`test/command-recovery.test.cjs`、`test/worker-native-product.test.cjs`），未新增或改写 C3/C4 的任何生产代码。

---

## 11. 待核实项

以下逐项区分已核实实现与尚缺的真实证据（2026-11-21 更新）；不以本机实现替代产品组合验收：

1. 实验组合两类交接的编排已由第 5.1 节源码调用链确认（本机，`WPC-EV-02`）；正式 local-only opt-in 已接线，C1–C4 已有真实组合正向取证；剩余为正式维护替换、完整异常矩阵与准入验收，不再列为“无共同编排者”。`prepareHandoff(quiesce)` 是另一条接收 callback 的生命周期机制，未确认其 callback 与本链的具体接线，不能借它证明或否定本链。
2. 三入口 opt-in 已由 `worker-backend-optin.test.cjs` 本机验证；无 opt-in 默认普通 Jobs，公网组合拒绝。该实现不等于全生命周期与真实客户端已验收。 2026-11-22 的 `worker-entry-lifecycle.test.cjs` 进一步覆盖正式 `start` / `runBridge` 本地接口：会话重连、显式 detach 后 attach 原 Worker、原 jobId/归档锁/截止时间、stop/panic、到期/撤权、交接竞争/失败和执行 owner 丢失；共享入口生命周期关闭 listener 并保留未核实结果，状态中的 `ownerChildReplacementConfirmed=false` 明确不证明 owner 子进程替换。`lb maintenance` 仍是只读盘点，本批没有实现真实 unit 维护替换，也没有执行主机重启或客户端验收。
3. GATES 的 A–D 证据等级已同步，本批进一步修正阻塞理由和目标/配置清点引用；`runRolloutReadinessCheck()` 不变。尚不能由元数据同步推断门槛通过。
4. 现有外部 12 小时 Funnel 公网窗口在第十四批之后的到期处置与实际状态——本批未做任何运行期核查，不推断。
5. 原六项矩阵范围重评已交付，见 `PROJECT_PLAN.md` N2/N3/N5；待完成的是符合全部硬约束的真实产品组合证据，而非重复重评范围。
6. C1–C4 正向真实产品组合证据已取得，本日复核指定运行 19/19；11-27 已补 C5/C6 隔离真实产品组合证据（详见当前 `PROJECT_PLAN.md` §1.9），截止篡改 E2 未核实、剩余异常矩阵和完整验收结论仍保留，`admitted=false` / `deploymentReady=false` / `c1c4EvidenceClaimed=false`。证据取得不能解释为验收完成。

---

**文档结束。** 本文件与 `PROJECT_PLAN.md` 的 `M-P2-WORKER-DECISION-01` 共同构成后续开发的当前有效依据；历史批次记录、真实验收结果与授权记录按原文保留。
