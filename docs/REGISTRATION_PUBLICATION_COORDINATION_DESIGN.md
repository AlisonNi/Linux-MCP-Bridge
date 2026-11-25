# 登记发布协调可审阅设计方案（`M-P2-NATIVE-STABILITY-01` / NS3）

> **状态声明**：用户已于 2026-11-24 明确裁定批准 **选项 A1（`registration-publication-v1`）**；该协议已按 **默认关闭（`registrationPublicationCoordination: false`）**、仅在显式搭配 `v5`（`LIR1_REGISTRATION_POLICY`）与 `registrationReleaseCoordination: true` 时激活的方式实现于 `src/` 并完成本机回归验证。当前项目默认仍为普通 `Jobs`，`admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false`、`allowStop=false`，`15s` 登记窗口与 `51s` 原生收尾窗口常量未变更，`M-P2-NATIVE-01` 未完成，`ROLLOUT` 与 `P3` 未实施。

---

## 1. 源码核实：登记期间的 7 类文件与 3 个未受保护就地替换窗口

### 1.1 登记期文件全盘点

根据 `src/worker-control-registration.cjs`、`src/worker-instances.cjs`、`src/worker-bootstrap.cjs`、`src/worker-registration-gate.cjs`、`src/worker-registration-state.cjs`、`src/worker-registration-ledger.cjs` 与 `src/worker-submission.cjs`，在 `createControlRegistration().register()` 期间涉及以下 7 个状态/证明文件：

| # | 文件 | 写入方式与阶段 | 角色轮询期间是否读取 | 当前是否受协调保护 |
|---|---|---|---|---|
| 1 | `native-registration-request.json` | `publish(..., replace=false)`（`O_EXCL` 声明后 `rename`），在 `prepare-registration` 之前 | 是（进入 `paused` 前已存在，之后不可变） | 无需暂停（先发布后暂停） |
| 2 | `launch-status.json` | `publish(..., replace=true)`（`starting` → `registering`，`src/worker-control-registration.cjs:141`） | 是（`createPausedStateReader` 每次 `view()` 读取） | **否（未保护窗口 #1）** |
| 3 | `bootstrap-issued.json` | `once()`（`O_EXCL` 一次性创建，`src/worker-bootstrap.cjs:76`） | 仅在检测到非空时核验一次 | 一次性创建，无就地替换 |
| 4 | `lease.json` | `registry.lock('execution')` 创建；`manager.finish()` 期间 `registry.unlock()` 删除 | 是（`pausedLease` / `registrationLeasePause`） | 仅在开启 `bootstrap-lease-release-v1` 时于 `unlock` 阶段受保护 |
| 5 | `ledger.json` | `registry.save()` 两次原子 `rename`：`execution: null -> active`（`src/worker-instances.cjs:259`）与 `execution: active -> complete`（`src/worker-instances.cjs:298`） | 是（`createPausedLedgerReader` 在同一 `nativeLaunchScope` 中读取两次：主路径一次 + `ownerAlive()` 一次） | **否（未保护窗口 #2、#3）** |
| 6 | `bootstrap-complete.json` | `once()`（`O_EXCL` 一次性创建，`src/worker-bootstrap.cjs:87`） | 仅在 `finish-registration` 后由 coordinator 读取 | 一次性创建，无就地替换 |
| 7 | `native-registration-commit.json` | `publish(..., replace=false)`（`finish-controls` 之后，`src/worker-control-registration.cjs:166`） | 是（`finished` 阶段检测） | 一次性创建，无就地替换 |

### 1.2 已实测确认的 3 类竞争拒绝根因

在 `prepare-registration` 之后、`finish-registration` 之前，`controller` 与 `guard` 进程均处于 `createRegistrationGate()` 的 `state.phase === 'paused'` 状态，每 `100ms` 轮询一次 `check()` → `view()` → `nativeLaunchScope()`。当前 `bootstrap-lease-release-v1`（`src/worker-registration-release.cjs`）仅包住 `manager.finish()` 中 `registry.unlock()` 删除 `lease.json` 的临界区，而上述 3 次原子 `fs.rename` 全数发生在其**之前**：

1. **v3（`registration-readonly-v1`）`IDENTITY` 拒绝**：`identityRecheck=false`、`ledgerIdentityRecheck=false`。当父进程在角色 `h.stat()` 与 `fs.lstat()`（`NAMED` 或 `CURRENT`）之间执行 `fs.rename` 替换 `launch-status.json` 或 `ledger.json` 时，路径 inode 发生变化，角色立即以 `WORKER_PAUSED_STATE_FILE_INVALID`（`STATE_FILE / NAMED|CURRENT / IDENTITY`）或 `WORKER_PAUSED_LEDGER_UNVERIFIED`（`LEDGER_OBSERVATION / NAMED|CURRENT / IDENTITY`）拒绝并关闭端点。
2. **全策略 `LINKS`（`nlink === 0`）窗口**：在任意策略（含 v4/v5）下，若 `fs.rename` 发生在打开描述符之后的 `h.stat()`（`BEFORE`/`AFTER`/`FINAL`）前但已在替换瞬间失链，或极端场景下 `lstat` 观察到旧 inode 处于 `nlink=0` 过渡元数据（详见 [worker-registration-state.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-registration-state.test.cjs) 的 6 项 inode 元数据模型与 [worker-registration-publication-review.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-registration-publication-review.test.cjs) 用例 2），`requireFile(..., [1])` 会以 `LINKS` 拒绝，且**不消费恢复额度**。
3. **v5/LIR1 单次重开预算耗尽（`WORKER_PAUSED_LEDGER_UNVERIFIED` / `WORKER_PAUSED_LEDGER_REOPEN_LIMIT`）**：在同一次 `nativeLaunchScope()` 调用内（`src/worker-submission.cjs:93` 与 `111`），`ledgerReader.inspect()` 会被调用**两次**（主路径一次、`ownerAlive()` 一次），共享同一个由 `createPausedReadBudget(registry)` 创建的 `operationBudget`（`src/worker-registration-state.cjs:14-30`、`src/worker-registration-ledger.cjs:25,79-83`）。每次操作仅允许 1 次 `ledgerIdentityRecheck` 与 1 次 `ledger` 重开（`reopened.add('ledger')`）。当 `manager.acquire()` 的 `ledger.json`（`active`）与 `manager.finish()` 的 `ledger.json`（`complete`）两次 `rename` 落在同一次轮询周期内时，第一次消耗掉唯一重开额度，第二次将在 `claimPausedLedgerIdentityRecheck`（`NAMED`/`CURRENT` 身份变化路径，报 `WORKER_PAUSED_LEDGER_UNVERIFIED` + `ledgerObservation: { point, check: 'IDENTITY' }`）或 `claimPausedReopen`（`BEFORE`/`AFTER`/`FINAL` `nlink===0` 路径，报 `WORKER_PAUSED_LEDGER_REOPEN_LIMIT`）处耗尽预算并导致角色退出。

---

## 2. 明确否决的捷径方案

以下捷径已在设计与反例核查中明确否决，不得作为修复手段：

1. **禁止放宽 `LINKS` / `UID` / `MODE` / `TYPE` / `IDENTITY` 校验**：允许 `nlink === 0` 通过路径校验或跳过 `NAMED`/`CURRENT` 比对，会掩盖符号链接替换、硬链接、权限放宽（`0644`）或越权内容篡改（参见 [worker-registration-publication-review.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-registration-publication-review.test.cjs) 用例 4）。
2. **禁止简单提高重开次数上限（如把 `reopened` 放宽到 2 或 N 次）**：提高无协调单边重开额度只是把竞态窗口从 2 次推迟到 3 次，且在快速连发替换下同样可能命中 `READ_LIMIT` 或跨文件共享预算冲突，无法提供发布一致性保证。
3. **禁止将现有 v3/v4 旧测试静默切换为 v5**：`v3`（`registration-readonly-v1`）与 `v4`（`registration-readonly-ir1-v1`）的严格拒绝边界是既定兼容与安全契约，不能靠修改测试策略掩盖调度竞争。
4. **禁止对 `register()`、`prepare()` 或角色提交增加自动重试或延长 `15s`/`51s` 窗口**：不得重开新进程、不得重放动作、不得扩大 `allowStop`。

---

## 3. 候选协调协议设计（`registration-publication-v1`）

### 3.1 方案对比与推荐选择

| 方案 | 机制摘要 | 优点 | 成本与局限 | 推荐度 |
|---|---|---|---|---|
| **方案 A1（推荐）：按单次发布槽位作用域暂停屏障（`registration-publication-v1`）** | 仅在 v5 + `registrationReleaseCoordination: true` 下额外显式 opt-in；针对 3 个受保护槽位（`state-registering`、`ledger-active`、`ledger-complete`）依次执行 `prepare-registration-publication` → 排空在途读 → 单次原子 `rename` → `finish-registration-publication` 全量校验恢复 | 精准最小化暂停范围（每次仅暂停**单个**待改文件，其余身份/授权/未改文件与 `lease.json` 持续严格检验）；完全复用 `serial()` 队列与原 `15s` 预算；单调槽位不可回退或重放 | 3 次发布共增加 12 条本机 Unix socket 短报文（每角色每槽位 2 条），须由用户明确裁定新增协议字段与私有 RPC | **推荐** |
| **方案 A2（备选）：从 `launch-status.json` 到 `lease.json` 释放的粗粒度单窗暂停** | 在 `publish-registering` 前把 `launch-status.json` 与 `ledger.json` 共同置入较长暂停窗口，直到 `finish-registration-release` 后恢复 | 减少中间往返 RPC 次数 | 在 `prepare()` 全程（最长数秒）削弱对 `launch-status.json` 与 `ledger.json` 的持续实时校验，扩大观察盲区 | 备选（不推荐） |
| **方案 B（维持现状）**：保留现有严格原型 | 不修改核心协议与 `src/`；维持 `bootstrap-lease-release-v1` | 零协议复杂度、零 `src/` 变更 | 3 处合法发布与 100ms 轮询重叠时仍会保守拒绝，原生稳定性里程碑无法收口 | 保守基线 |

### 3.2 方案 A1 详细规范（未获批准前不落地 `src/`）

#### A. 选择开关、向后兼容与对称绑定
- 仅在本地组合工厂（`createNativeStartup`、`createControlRegistration`、`createNativeControlSubmitter`）新增显式布尔选项 `registrationPublicationCoordination`，**默认值 `false`**。
- `registrationPublicationCoordination: true` 必须同时满足：`registrationPolicy === LIR1_REGISTRATION_POLICY`（v5）且 `registrationReleaseCoordination === true`；对 v3/v4 或未开启释放协调的调用在构造器阶段即同步抛错拒绝，绝不静默降级。
- **零外部开关**：不提供 MCP 工具参数、CLI 参数、环境变量或普通 `Jobs` 配置开关。
- 开启时，两份角色请求（`native-controller-request.json`、`native-guard-request.json`）附加固定字段 `publicationCoordination: 'registration-publication-v1'`；该字段继续受 `controlRequestHashes` SHA-256 绑定，并在 `matchesRequests()` 校验双角色对称一致，混合模式或篡改重放一律拒绝。

#### B. 进程内品牌能力与防伪造边界
- 参考 [worker-registration-release.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/src/worker-registration-release.cjs) 的 `WeakMap` 品牌模式：
  - Owner 侧 `createPublicationCoordinator({ registry, record, states, pauses, sockets, barrierRequest })` 与 `createControlRegistration`、`bootstrapPermit` 绑定，仅限同一个 `owner.pid`、`launchId`、`registrationId` 与三代 `generations` 使用。
  - 角色侧 `createPublicationPause({ registry, role, spec, slot, stateReader, ledgerReader, validate })` 仅由 `createRegistrationGate` 在收到合法 `prepare-registration-publication` 且排空串行队列后实例化。
  - 任何可序列化 JSON、磁盘文件或外部传入回调均无法伪造 `observePublicationPause(...)` 令牌。

#### C. 私有 RPC 与单调槽位状态机
- 复用现有受权限保护的本机 Unix socket（`controller-control.sock` / `guard-control.sock`，`0600`、`nlink === 1`、Bearer 64-hex token、禁止 `Origin`/`Transfer-Encoding`、请求体 `<= 2KiB`、单次 RPC 超时 `<= 1s`）。
- 仅允许两个新私有端点：
  1. `POST /prepare-registration-publication`
  2. `POST /finish-registration-publication`
- 定义严格单调的三槽位顺序：
  `none` → `state-registering` → `ledger-active` → `ledger-complete`
  - 每个槽位在同一次登记会话中最多使用一次，禁止跳过、回退或重复进入已完成槽位。
  - `createRegistrationGate` 内部维持发布子状态：`idle → preparing(slot) → paused(slot) → verifying(slot) → idle`，任何校验失败、超时或非预期输入立即转为 `closed` 并停止端点。

#### D. 队列排空、最小化暂停范围与释放后核验
1. **在途读排空**：`prepare-registration-publication` 在 `createRegistrationGate` 现有 `serial()` 队列（`queued < 8`）中执行。由于轮询 `check()` 与 RPC 共享同一串行队列，任何正在进行的 `check()` 必然先完成并关闭其 `launch-status.json` / `ledger.json` 文件描述符，角色才会返回 `prepare` ACK。
2. **受控暂停范围**：
   - `slot === 'state-registering'`：仅暂停读取 `launch-status.json`（返回受品牌校验的 `PUBLICATION_PAUSED` 哨兵），此时 `ledger.json`、`lease.json`、owner/角色 `/proc/<pid>` 身份与 UID、工作区根目录 `dev/ino/realpath`、`prototype.json` 授权指纹以及单调/墙钟预算**继续严格实时核验**。
   - `slot === 'ledger-active' | 'ledger-complete'`：仅暂停读取 `ledger.json`，此时 `launch-status.json`（须为 `registering`）、`lease.json`、owner/角色身份、授权指纹与双时钟**继续严格实时核验**。
   - 整个 `paused` 期间，`GET /info`、新动作请求与 `finish-registration` **保持严格拒绝（404）**。
3. **写后哈希绑定核验**：
   - Owner 收到双角色 `prepare` ACK 并二次核验范围后，才执行单次原子写入 + `fs.rename` + `dir.sync()`，并计算落盘目标对象的新 SHA-256 摘要（`stateHash` 或 `ledgerHash`）。
   - `finish-registration-publication` 携带 `publicationNonce`、`slot` 与预期后置摘要。角色退出暂停遮蔽，恢复真实磁盘读取（`O_NOFOLLOW`、`uid`、`0600`、`nlink === 1`、`<= MAX_BYTES`），核验文件内容与预期摘要、阶段/租约字段完全一致后，才清除 `publication` 暂停状态并签发 `finish` ACK。
   - **不可合并消除旧保护**：在 `ledger-complete` 完成后，`manager.finish()` 仍必须通过既有的 `bootstrap-lease-release-v1`（`prepare-registration-release` → `registry.unlock` → `finish-registration-release`）才能生成 `bootstrapReceipt`。

---

## 4. 预算会计与故障/异常矩阵

### 4.1 时间预算会计（严格不超界）
- 所有 `prepare-registration-publication` / `finish-registration-publication` 等待、串行排队、目录同步及后置验证，**全部从原 `15s` 登记窗口（`record.until` / `record.untilMonotonicUs`）与原 `prototype.json` 授权期限扣减**。
- 每次发布子事务使用独立子截止：`subUntil = min(now + 5000ms, record.until)`（单调与墙钟双边界取小），单次 RPC 仍受 `<= 1s` 约束，且绝不延长上层 `createNativeStartup` 的 `45s` 或外层 `51s` 绝对收尾窗口。
- 零重试预算、零额外 `stop`、零自动解锁 `lease.json`。

### 4.2 故障与反例处理矩阵

| 注入场景 | 预期状态与磁盘真实性 | 严格禁止行为 |
|---|---|---|
| `prepare` 超时、丢 ACK 或单侧拒绝 | Owner **不执行** `fs.rename`；原文件保持 `starting` / `null` / `active`；返回 `unverified` 并携带固定 `publicationStage` | 禁止重试 `prepare`；禁止降级为无协调写入 |
| `fs.rename` 发生后 Owner `SIGKILL` 或进程退出 | 角色在原 `subUntil` / `record.until` 到期或 `ownerAlive()` 检测退出时立即关闭；若已有 `lease.json`，保持持久化隔离 | 禁止回滚 `rename`；禁止其他进程接管锁或补写 `bootstrap-complete.json` |
| `finish` 丢 ACK、错 nonce 或预期摘要不匹配 | Coordinator 拒绝推进；已发生的 `rename` 保留在磁盘供审计核对；`manager.finish` 走隔离路径而不产生 `bootstrapReceipt` | 禁止重发 `finish`；禁止忽略哈希差异继续提交 |
| 暂停期间将目标替换为符号链接、`0644`、`phase: 'admitted'` 或伪造字段 | `finish` 恢复真实读取时即在 `TYPE` / `MODE` / `DATA_CHANGED` 拒绝并保留现场文件 | 禁止依赖旧 unlinked fd 或忽略替换文件 |
| 暂停期间发生授权撤权（`prototype.json`）、根目录替换、时钟回退或角色死亡 | 未被暂停的通用范围校验在 `check()`、`validatePausedScope()` 或 `finish` 前立刻触发拒绝 | 禁止延迟到 `finish` 才检查撤权或跳过 `ownerAlive` |

---

## 5. 信任边界、非目标与待决策清单

### 5.1 信任边界与非目标
- 延续同 UID 协作模型：不宣称可防御同 UID 恶意进程或 root 在内核调度间隙删除又重建文件的攻击，也不把用户态协调宣称为内核事务。
- **本设计不改变**：普通 `Jobs` 默认路径、`admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false`、`allowStop=false`、`51s` 收尾窗口、`C1–C6` 验收口径或 `ROLLOUT`/`P3` 顺序。
- **实施进展（2026-11-24）**：选项 A1 已按上述边界在 `src/` 实现并保持默认关闭，完整验收矩阵见 [worker-registration-publication.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-registration-publication.test.cjs)；默认开启或默认切换仍需另行评审授权。

### 5.2 已获裁定的选项（2026-11-24 已选定 A1）

- **选项 A1（已由用户于 2026-11-24 裁定批准并实施）**：以默认关闭（`registrationPublicationCoordination = false`、仅显式搭配 v5 + `registrationReleaseCoordination: true`）方式在 `src/` 实现 `registration-publication-v1` 及完整实施验收矩阵。
- **选项 A2（未选用）**：粗粒度单窗暂停方案。
- **选项 B（未选用）**：不新增核心协议，保持现状严格原型。

当前可控复核与反例证据见 [test/worker-registration-publication-review.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-registration-publication-review.test.cjs)，实施验收测试见 [test/worker-registration-publication.test.cjs](file:///home/cat/mcp/LocalBridge-Linux-RK3588/test/worker-registration-publication.test.cjs)。
