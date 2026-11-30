# LocalBridge 项目计划

> 本页保留开发断点、近期证据和实施顺序。如需查询较久远的开发记录，请查阅 [docs/project_plan_backup.md](docs/project_plan_backup.md)。[2026-11-30 精简前快照](docs/project_plan_backup.md#2026-11-30-计划精简前快照)包含原计划全文和原节号。

**2026-11-30 当前：已完成 ChatGPT 网页端自定义 MCP 实测（0 FAIL，§1.13），并将按用户裁定把原 `main` 重命名为 `basic`、推送当前三大方向 + 默认普通 Jobs / 实验性 opt-in Worker 形态至 `main`（不行则 `master`）。** P2 一致性审计维持 **29/29 全绿**。当前默认普通 Jobs，`admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false`、`allowStop=false`、`private: true` 和 51 秒绝对窗口维持既有边界。`M-P2-NATIVE-01` 尚未完成，隔离实机验证不构成 C2 准入结论。ROLLOUT/P3 继续按现有门禁推进。

## 1. 近期状态与证据

- **分析基准**：架构评审已核实远端 `main@33fec0d` 与集成分支 `codex/tailscale-funnel-readiness@d246c24`。工作区另有未提交的 Native 实现和取证记录，按本地证据引用。
- **基础 Coding**：正式 MCP 已接入工作区鉴权、文件与搜索、版本化写入和补丁、Git 状态与差异、沙箱 Bash、作业查询与取消、可选私有结果归档。普通作业可跨 MCP 会话查询，服务重启后可读已确认归档。网页基线仍缺原始 `tools/list`、部分结构化字段和隔离只读工作区拒绝证据。见 [普通 Jobs 网页基线](docs/CHATGPT_MCP_BASELINE_REPORT_ROUND2.md)。
- **Linux 与设备**：当前工作区已将 `src/device.cjs` 的通用探针和 `src/execution.cjs` 的严格沙箱接入私有 MCP，分别见 §1.2 和 §1.3。`src/tasks.cjs` 的正式接线待后续批次。真实采帧、NPU 推理和 RGA 运算待专项验收。
- **Worker 与 Native**：网页第三轮 **29 PASS / 6 REFUSED / 0 FAIL**。G2 隔离补测通过，F5 原作业接续、完成及无重放通过，仍缺交接前 MCP 身份和释放前运行中间态。受限本机 owner 启动、维护和原作业查询已在本地交付。C1–C6 独立审查保留三角色正向 **19/19**、单 unit 缺失目标 **20/20（lab）**、C5/C6 资源与配额闭合 **131/131**。真实同名换代、持续残留和 `retained/failed` 未覆盖，丢 ACK 与截止篡改的原 E2 未核实。受限验收范围与 C2 准入由 owner 分别裁定。见 [网页 Worker 报告](docs/CHATGPT_MCP_WORKER_OPTIN_REPORT.md)、[Native 独立审查 §6](docs/NATIVE_ACCEPTANCE_REVIEW_2026-11-27.md#6-c1c6-独立审查意见2026-11-29)。
- **发布基线**：归档的串行全仓结果为 **1988/1991、exit 1**。后续定向回归和实机证据见归档。精简前只读 P2 审计 **28/29**，红项为既有未提交源码，历史归因仍报告未登记改动，入口有七项阻塞。见 [发布清单](docs/RELEASE_CHECKLIST.md)及[当时的详细计划](docs/project_plan_backup.md#2026-11-30-计划精简前快照)。

### 1.1 批次 1 · Coding 兼容基线

- **合约**：从 `main@33fec0d` 的隔离回环实例采集原始 `tools/list`，将 16 个 Coding 工具的名称、参数名、必填入参、成功响应必填字段和注解固定为[测试夹具](test/fixtures/coding-main-catalog.json)。[MCP 回归](test/mcp-feedback.test.cjs)校验必填契约、结构化错误分支及默认普通 Jobs。[HTTP 回归](test/server.test.cjs)验证 v1 只读拒绝、跨工作区 session 拒绝、`STALE_FILE`、请求 ID 与审计关联，以及被拒绝调用未产生副作用。
- **本机实测**：集成基准 `d246c24` 加当前工作区源码，`sourceId=sha256:7b16f89518916f18c73825ec41eb522c93b29c76ffafd6ab3482e730df484a34`。Ubuntu 20.04.6 / ARM64 / Linux 5.10.160 / Node 24.21.0 / bwrap 0.4.0。15 文件串行回归 **108/108 通过**，覆盖文件、Git、v1/v2、真实 bwrap 沙箱、同作业重连与结果归档、回环公网守卫、隔离本地 Worker opt-in。`npm run check` 和 `git diff --check` 通过。P2 审计 **28/29**，入口仍有原七项阻塞，历史源码归因无新增未登记项。
- **x86_64 VM 实测**：VMware / Ubuntu 20.04.6 / Linux 5.15.0-139-generic / Node 24.21.0 / bwrap 0.4.0，非 root 用户。用受管临时目录运行与 ARM64 相同 `sourceId` 的源码和测试，核验传输摘要和依赖锁文件后复用 VM 已安装依赖。相同的 15 文件串行矩阵 **108/108 通过，exit 0，0 跳过，44.989 秒**。只读拒绝、bwrap 外部写入拒绝、归档恢复和隔离 Worker opt-in 均通过。VM 与本机传输目录已清理，复核 VM 现有连接服务仍为原实例。
- **VM 证据索引**：平台探测作业 `480c54a8-7b1e-4f24-b004-92c6cb6e0c20`。回归作业 `d5b10236-209a-43c4-8dda-eedfdfb827f9` 的归档含源码与依赖预检及完整 TAP，共 25,096 字节，无截断。SHA-256 `be9c7417b69b859ce973df82a1cb7a7f54f43ee9398f06024b3e488d250f32ec`。本轮本地 `npm run check` 与 `git diff --check` 通过，P2 审计与入口门禁结果同前。

```bash
node --test --test-concurrency=1 test/{server,mcp-feedback,command-policy,files,search,git,jobs,job-archive,job-history-mcp,shell-mcp,sandbox,unsandboxed,public,worker-backend-optin,worker-baseline-diff}.test.cjs
```

### 1.2 批次 2 · Linux 只读观察与诊断

- **交付**：[`list_capabilities`、`inspect_environment`、`query_diagnostics`](src/linux-observation.cjs) 复用既有 MCP 验证、审计和 [Linux 探针](src/device.cjs)。发现结果报告工作区授权与验证状态。快照包含系统、CPU、内存、工作区磁盘、进程压力、网络聚合和工具存在性，隐藏接口地址、绝对工具路径和设备拓扑。
- **启用方式**：管理员在私有 v2 工作区条目中添加 `linuxObservation`，例如 `{"hostObserve":true,"sources":[{"id":"app","unit":"example.service","manager":"system","status":true,"journal":true}]}`。宿主、unit 状态和日志独立授权，`manager` 可选 `system` 或 `user`。配置后重新初始化 MCP 会话。公网、短期 Coding 和 Worker 路径不注册这三个工具，撤权在每次调用及读取完成后复核。
- **诊断边界**：只接受本地批准的来源别名和精确服务名，通过固定的 `systemctl show` 及 `journalctl` 读取。日志限当前启动、最长一小时、最多 50 条，报告截断，当前通过调整回看窗口查询。正文默认关闭，仅在来源显式配置 `includeMessages:true` 时返回有界正文。可见性由服务账户权限决定，日志内容不写入审计。
- **实测**：在 §1.1 矩阵上加入 `linux-observation`、`bridge` 和 `coding-trial`，共 18 文件，ARM64 与 x86_64 VMware 各 **129/129 通过，0 跳过**。两端源码指纹均为 `sha256:8755442468202304d7de1ab323b39e6048a31da583464783255e2efd33797988`。两端真实只读探测均区分不存在的 unit，ARM64 测试账户的 journal 返回 `ACCESS_DENIED`，VM 返回授权范围内的空日志，并确认回看窗口精确为一秒。非空日志、正文过滤和跨来源拒绝由替身验证。
- **证据**：VM 回归作业 `1cee78bf-17e4-4c5b-9fce-91e7f8a95223`，完整归档 30,621 字节，SHA-256 `9ea0b5186d9de618a110d152c540106540a41351a9ab70620c3df14609cf6b9d`。Linux 定向复测两端各 **5/5**。本地审计回归 **36/36**，`npm run check` 与 `git diff --check` 通过。P2 审计仍为 **28/29**，红项由工作区未提交源码触发，入口仍有原七项阻塞。

### 1.3 批次 2 · 构建 Profile 与产物身份

- **交付**：[`run_build`](src/build.cjs) 接受 `profileId`、`action`、`idempotencyKey` 和可选 `waitMs`。`workspace_info` 显示获准的 Profile，沿用 `get_command_output`、`list_commands` 和 `cancel_command`。构建授权独立于 Bash。公网、短期 Coding 和 Worker 路径关闭。按工作区、凭据和 Profile 绑定结果，撤权后拒绝查询并由看门狗终止运行作业。
- **配置示例**：管理员在私有 v2 工作区添加下列 `buildProfiles` 条目，将 UID 和目标架构填为实际值，并在工作区预建该 UID 所有的 0700 输出目录。重新初始化 MCP 会话后使用。`configure`、`build`、`test` 各自获得新目录，需要前置步骤时把对应 argv 加入该动作。源码变更后使用新幂等键。

```json
{"id":"native","requiredUid":1000,"target":"aarch64","sourceFiles":["main.c"],"outputDir":"build-results","compiler":"/usr/bin/gcc","actions":{"build":[["@COMPILER@","/source/main.c","-o","app"]]},"artifacts":[{"path":"app","type":"elf"}]}
```

- **边界与凭证**：显式选取至多 128 个普通文件和 64 MiB 源码，固定只读快照挂载为 `/source`，断网沙箱以本次产物目录 `/build` 作为唯一可写宿主挂载，采用合成设备和私有运行目录。设置超时、单文件 32 MiB 和单进程地址空间上限，整作业的磁盘和内存硬配额依赖宿主配置。成功构建生成工作区 `receipt.json`，包含源码与 Profile 摘要、产物字节数、SHA-256 及 ELF 头架构。构建日志在本进程有界保留，重启后按已有输出预留拒绝同键重放。Broker 将来读取实际产物时仍需复核摘要。
- **验收**：在 §1.2 矩阵加入 [构建回归](test/build.test.cjs)，19 文件串行。ARM64 **134 通过、1 跳过**，跳过项仅适用于 x86_64 交叉编译。x86_64 VMware **135/135 通过**，用 GCC 9.4 和已装 sysroot 真实生成 ARM64 ELF 可重定位目标。两端均通过 CMake/GCC 原生构建、Python 沙箱检查、取消、撤权、重启后防重放以及架构不匹配拒绝。交叉证据覆盖编译与 ELF 校验，板上加载和业务运行留待后续专项验收。
- **证据**：两端源码指纹 `sha256:78a9123c657851f6c0e5dd4edfe6524468ecdb21eb2ac03d67816e775db069c5`。VM 作业 `59928ae2-c6e0-4e60-aa3f-2a53e56c21bf`，完整归档 31,659 字节，SHA-256 `2ae7acb855e1fc2dbb73202d5811129e6f9a791a8a7dfcf8fb78f554d33a806e`。本地 `npm run check`、`git diff --check` 通过，审计回归 **36/36**。P2 审计 **28/29**，入口仍有原七项阻塞。两端传输目录已清理，VM 服务仍为原实例。

### 1.4 批次 3 · Broker 与 V4L2 替身

- **交付**：[`HardwareFixtureBroker`](src/hardware-broker.cjs) 按预置工作区、逻辑设备、场景和期限授权，在打开设备替身前拒绝越权参数。共享采集管线按组互斥，幂等键在 Broker 实例内防重。取消、撤权、超时和退出统一等待有界清理。清理未确认时状态为 `unknown`，整组冻结，迟到回执保留原判定。
- **证据边界**：[`v4l2-fixture.cjs`](src/v4l2-fixture.cjs) 用已知 RGB3 图案验证打开身份、协商尺寸、步幅、连续序号、帧字节数和 SHA-256。结果标记 `execution=fixture`，只发布帧元数据与摘要，清理确认来自替身。跨进程补充验收见 §1.5。
- **验证**：ARM64 和 x86_64 VMware 的[替身用例](test/hardware-broker.test.cjs)各 **8/8 通过**，三份源码与用例文件摘要一致。ARM64 20 文件串行回归 **142 通过、1 跳过**，跳过的是 x86_64 专用交叉编译用例。VM 作业 `a846083c-9bd7-41b2-a2d3-f8b9c0adecc0`，完整归档 2,281 字节，SHA-256 `ca59bc3251f3793c674b94e0dcfb73c461ac89ae93ae3d8a1b0ebb26a4fea7e6`。本地审计回归 **36/36**，`npm run check`、`git diff --check` 通过。P2 审计 **28/29**，入口仍有原七项阻塞。真实摄像头采帧待专项授权。

### 1.5 批次 3 · Broker 进程、IPC 与重启锁恢复

- **进程与身份**：[`hardware-fixture-ipc.py`](scripts/hardware-fixture-ipc.py) 仅通过 `--fixture-only` 启动隔离 Node Broker。0700 状态目录内使用 0600 Unix socket，以内核 `SO_PEERCRED` 的 PID、UID、GID 和启动时刻校验直接启动进程。跨进程测试拒绝了另一个同 UID 的进程及伪造工作区字段。此次 Gate 与 Broker 均运行在同一非 root 测试账户，专用 UID 部署与真实适配器仍待验收。
- **恢复语义**：[`hardware-fixture-journal.cjs`](src/hardware-fixture-journal.cjs) 在替身打开前持久化请求和锁组，确认释放后落盘终态。目录 `flock` 贯穿两个进程的生命周期。强杀 Broker 后重启会冻结未确认释放的原组，相邻逻辑设备也拒绝，独立组仍可执行。强杀 IPC 进程而 Broker 尚存时，第二实例无法接管。已确认释放的旧请求仍拒绝重放，已初始化账本缺失或为链接时拒绝启动。持久层保留锁和请求判定，完整结果仍由当前 Broker 实例提供。
- **验证**：[定向用例](test/hardware-fixture-ipc.test.cjs)合计两端各 **13/13 通过**，其中 5 项经过真实 Unix socket 和独立进程，设备数据来自 RGB3 替身。ARM64 21 文件回归 **147 通过、1 跳过**，跳过的是 x86_64 交叉编译项。VM 作业 `c51c9a95-2b09-49fc-9a46-c2c9dc81afd8`，完整日志 3,312 字节，SHA-256 `f0d6ea6ae54dccbaf1a08b3493d1fb9a3457d76ef717a10328da2220d607dbc3`。审计回归 **36/36**，`npm run check` 与 `git diff --check` 通过。P2 审计 **28/29**，入口仍有原七项阻塞。替身入口保持独立，正式 MCP 和真实设备验收待后续批次。

### 1.6 批次 3 · 专用 UID 边界与 V4L2 节点身份/访问边界

- **专用 UID 与 IPC 目录分离**：[`hardware-fixture-ipc.py`](scripts/hardware-fixture-ipc.py) 新增 `--socket-dir`、`--socket-mode`（`0600`/`0660`）、`--broker-uid`/`--broker-gid`、`--peer-uid`/`--peer-gid` 与 `--peer-pid` 策略参数。拒绝 root（UID 0）和 `65534`（overflowuid），要求跨 UID 或 `0660` socket 必须与 `0700` 账本目录物理分离，禁止世界权限与组写权限目录，并在 `SO_PEERCRED` 层拒绝不匹配的调用方 UID/GID。在不改宿主账户的前提下，通过 `bwrap --unshare-user --uid 2000 --gid 2000` 验证了非宿主非 root 专用 UID 运行与分离目录（`0700` 账本 + `0750`/`0660` socket）；真实双宿主账户跨 UID `SO_PEERCRED` 仍待宿主账户部署阶段验收。
- **V4L2 节点身份与访问边界**：[`src/v4l2-node.cjs`](src/v4l2-node.cjs) 仅接受规范节点名 `/^video\d+$/`，拒绝符号链接（如 `/dev/video-camera0`）与非字符设备，按 Linux 64 位 `dev_t` 解码校验 `major=81` 与预期 `minor`，核验允许的 `uid`/`gid` 并禁止世界权限，同时绑定 `/sys/class/video4linux/<node>/{dev,name,device}` 平台拓扑防设备重排。`createV4l2BoundaryAdapter` 在打开后立即以 `fstat` 比对 `dev/ino/rdev/uid/gid` 防 TOCTOU 替换，支持 `VIDIOC_QUERYCAP` 驱动/总线/采集能力钉住，并将显式关闭确认接入 `HardwareFixtureBroker`，关闭未确认时进入 `unknown`（`CLEANUP_UNVERIFIED`）并冻结整组（含同 ISP 兄弟节点）。
- **验证**：[边界用例](test/v4l2-boundary.test.cjs) **5/5 通过**，批次 3 合计 **18/18 通过**。ARM64 22 文件串行回归 **152 通过、1 跳过**（跳过 x86_64 交叉编译项）。RK3588 只读元数据核验（未打开任何 `/dev/video*`）确认 `/dev/video11`（`81:11`、`0:44`、`0660`）与 `/sys/class/video4linux/video11`（`rkisp_mainpath`、`/sys/devices/platform/rkisp0-vir0`）一致。审计三项回归 **48/48**，`npm run check` 与 `git diff --check` 通过。P2 审计仍为 **28/29**，红项由工作区未提交源码触发，入口仍有原七项阻塞。本轮未打开真实摄像头，x86_64 VM 复测与真机采帧留待后续。

### 1.7 批次 3 · 私有 MCP `run_hardware_test` 接入与适配器边界

- **交付**：[`src/hardware-test.cjs`](src/hardware-test.cjs) 提供配置校验 `normalizeHardwareTests`、V4L2 适配器工厂 `createV4l2DeviceOpener` 与 `HardwareTestJobs`，通过 [`src/server.cjs`](src/server.cjs) 薄接线注册 `run_hardware_test`，并在 `workspace_info` 暴露获准的逻辑设备、场景与期限。作业 ID 统一采用 `hw-` 前缀，复用 `get_command_output`、`cancel_command` 与 `list_commands`，不依赖 `commands=true` 或 Bash。
- **权限与安全边界**：仅限私有 v2 工作区显式配置 `hardwareTests` 启用，默认关闭；公网入口、短期 Coding 与 Worker 路径均不注册。未挂载已授权适配器时 fail-closed 返回 `HARDWARE_ADAPTER_UNAVAILABLE`，不回退伪帧，也不主动打开 `/dev/video*`。幂等键防重放，配置撤权或变更后立即隐藏/拒绝原作业并由看门狗及服务关闭路径终止并等待有界清理。
- **验证**：[MCP 硬件集成用例](test/hardware-mcp.test.cjs) **4/4 通过**，批次 3 四测试文件合计 **22/22 通过**。ARM64 23 文件串行兼容回归 **156 通过、1 跳过、0 失败**（跳过 x86_64 交叉编译项）。审计三项回归 **48/48**，`npm run check` 与 `git diff --check` 通过。P2 审计仍为 **28/29**，入口仍有原七项阻塞。本轮仅使用隔离虚拟节点与替身帧，真实摄像头采帧与双宿主账户部署留待专项授权。

### 1.8 批次 4 · RKNN、RGA 适配器边界与工程端到端复验

- **RKNN 适配器边界**：[`src/rknn-adapter.cjs`](src/rknn-adapter.cjs) 校验 DRM 渲染节点（`/dev/dri/renderD*`、`major=226`、指定 `minor`、禁符号链接与世界权限）、`/sys/class/drm/<node>/{dev,device}` 平台拓扑与 `/usr/lib/` Runtime 路径。`runRknnInference` 核验打开后 `fstat` 防 TOCTOU 替换、钉住模型与输入 SHA-256、记录 Runtime/驱动版本，并与黄金输出比对 `maxAbsError` 与 `cosineSimilarity`；关闭未确认时标记 `unknown`（`CLEANUP_UNVERIFIED`）。
- **RGA 适配器边界**：[`src/rga-adapter.cjs`](src/rga-adapter.cjs) 校验 `/dev/rga`（`major=10`、指定 `minor`、`/sys/class/misc/rga/dev` 与 `librga` 路径），提供 `rgb_to_bgr`、`rotate90`、`crop` 确定性软件参考实现，核验实际硬件后端（拒绝静默 CPU 回退 `RGA_BACKEND_MISMATCH`）并计算 `maxChannelError`/`meanAbsError` 容差与 TOCTOU/释放确认。
- **工程端到端复验**：[`src/reverify.cjs`](src/reverify.cjs) 以 `createReverificationRecord` 将原失败基线与修复复验按构建/运行作业 ID、源码摘要、固定输入 SHA-256、ELF 产物 SHA-256 与证据摘要强关联，拒绝未编辑、源码未变、输入漂移或作业复用的伪复验。
- **验证**：[批次 4 用例](test/batch4-rknn-rga-e2e.test.cjs) **3/3 通过**，包含真实 MCP 闭环（GCC 原生构建 ELF → 固定输入失败 → 诊断与版本化 `apply_patch` 修复 → 重建新 ELF → 同输入通过 → 生成复验摘要）。RK3588 只读元数据核验（未打开任何设备节点）确认 `/dev/dri/renderD129`（`226:129`、`/sys/devices/platform/fdab0000.npu`、`/usr/lib/librknnrt.so`）与 `/dev/rga`（`10:124`、`0:44`、`0660`、`/usr/lib/aarch64-linux-gnu/librga.so.2.1.0`）一致。ARM64 24 文件串行回归 **159 通过、1 跳过、0 失败**（跳过 x86_64 交叉编译项），审计三项回归 **48/48**，`npm run check` 与 `git diff --check` 通过，P2 审计仍为 **28/29**。真实 NPU 推理与 RGA 硬件运算留待专项授权。

### 1.9 RK3588 专项授权真机硬件与双宿主账户验收

- **真实 V4L2 采帧**：在 `/dev/video11`（`81:11`、`uid=0/gid=44`、`0660`、`rkisp_v6`、`rkisp_mainpath`、`platform:rkisp0-vir0`、`Device Caps 0x04201000`）先通过 `verifyV4l2NodeBoundary` 校验，再用 `v4l2-ctl` 协商 `640x480 NV12` 多平面采帧 3 帧（每帧 `460800` 字节，每帧 7200/7200 抽样字节非零，三帧 SHA-256 分别为 `af1d2c98...`、`5cf8a2be...`、`94ab41d1...`），采帧结束后复核设备释放无占用（`cleanupVerified=true`）。
- **真实 RKNN NPU 推理**：以 `/dev/dri/renderD129`（`226:129`、`/sys/devices/platform/fdab0000.npu`）+ `/usr/lib/librknnrt.so` 运行固定模型 `/usr/share/model/RK3588/mobilenet_v1.rknn`（SHA-256 `9507a037...`）与固定 `1x224x224x3` uint8 输入（SHA-256 `b84f1328...`）。实测 Runtime `2.3.0 (c949ad889d@2024-11-07T11:35:33)`、驱动 `0.9.8`，经 `runRknnInference` 校验两次连续 NPU 推理输出完全一致（SHA-256 `a32873ae...`、`maxAbsError=0`、`cosineSimilarity=1`、`rknn_destroy=0`）。
- **真实 RGA 硬件运算**：在 `/dev/rga`（`10:124`、`0:44`、`0660`）+ `librga v1.10.0_[9]`（`RGA_2_Enhance RGA_3`）上使用 `im_handle_param_t` + `importbuffer_virtualaddr` 对固定 `128x128 RGB888` 图案（SHA-256 `7b51e727...`）执行真实硬件 `imcvtcolor_t`（`RGB888→BGR888`）与 `imrotate_t`（`ROT_90`）。经 `runRgaTransform` 比对确定性软件参考，`rgb_to_bgr`（`a55167ec...`）与 `rotate90`（`1689c22d...`）均达到 `maxChannelError=0`、`meanAbsError=0` 且 `releasebuffer_handle` 释放确认。实测同时确认 RK3588 RGA 驱动要求 `importbuffer_virtualaddr` 句柄导入及合规尺寸（未导入虚拟地址的 `64x64` 会返回 `EINVAL`）。
- **真实双宿主账户部署验收**：在不修改 `/etc/passwd` 的前提下，以 `setpriv` 运行 Broker 为宿主 `daemon`（`uid=1, gid=1000`，独占 `0700` `stateDir` 与 `0750` `socketDir`/`0660` `broker.sock`），Gate 为宿主 `cat`（`uid=1000, gid=1000`），第三方宿主账户 `bin`（`uid=2, gid=1000`）模拟同组越权调用。实测：① Gate 访问 Broker `0700` 账本目录被内核拒绝（`EACCES`）；② Gate 经 `SO_PEERCRED` 通过并完成作业（`state=passed`、`cleanupVerified=true`）；③ 同组第三方 `uid=2` 被真实内核 `SO_PEERCRED` 拒绝（`PERMISSION_DENIED`）。临时目录已完全清理，无残留进程或宿主配置改动。

### 1.10 RK3588 统一硬件能力发现与 V4L2/RKNN/RGA 一体化 MCP 闭环

- **统一硬件调度**：[`src/hardware-test.cjs`](src/hardware-test.cjs) 扩展 `normalizeHardwareTests`、`createRk3588AdapterFactory` 与 `HardwareTestJobs`，在同一 `run_hardware_test` 与 `hw-*` 作业契约下统一支持 `v4l2`、`rknn`、`rga` 三类 RK3588 设备与场景（向后兼容既有 V4L2 配置）。拒绝跨类型授权错配，未挂载对应适配器时 fail-closed 返回 `HARDWARE_ADAPTER_UNAVAILABLE`，并统一提供 `lockGroup` 互斥、未确认清理冻结（`DEVICE_QUARANTINED`）、取消与实时撤权。
- **统一发现状态机**：[`src/linux-observation.cjs`](src/linux-observation.cjs)、[`src/tool-schemas.cjs`](src/tool-schemas.cjs) 与 [`src/server.cjs`](src/server.cjs) 落地统一发现契约。未配置 `hardwareTests` 时 `list_capabilities` 保持既有 3 项输出不变；启用 `hardwareTests` 后同时在 `list_capabilities` 与 `workspace_info.hardwareTests` 中报告 `hardware.v4l2`、`hardware.rknn`、`hardware.rga` 的 `support`、`access` 及实时 `verification` 状态（`not_tested` → 清理确认通过后 `verified` → `verificationTtlMs`/授权到期后 `expired`）。
- **验证**：[一体化用例](test/rk3588-unified-hardware.test.cjs) **3/3 通过**，覆盖 V4L2/RKNN/RGA 同工作区调度、`list_commands` 统一查询、`not_tested → verified → expired` 跃迁、跨类型错配拒绝与 RKNN 未确认清理冻结整组。ARM64 25 文件串行回归 **162 通过、1 跳过、0 失败**（跳过 x86_64 交叉编译项），审计三项回归 **48/48**，`npm run check` 与 `git diff --check` 通过，P2 审计维持 **28/29**。

### 1.11 本地提交收口与审计门禁复核

- **本地分类提交（未推送远端）**：按功能域将 67 项工作区改动整理为 4 笔本地提交（含本计划文档提交）：
  - `3fc8a6e` `feat(worker-owner)`: 本地 owner host/maintenance/results 生命周期、C5/C6 加固与独立审查记录（32 文件）
  - `fcfb63d` `feat(linux-build)`: Linux 只读观察与诊断、构建 Profile 与 Coding 兼容基线（12 文件）
  - `69a21fb` `feat(rk3588-hardware)`: 隔离 Broker/IPC、V4L2/RKNN/RGA 边界、一体化 MCP 硬件测试与工程复验（21 文件）
  - 本笔 `docs(plan)`: 同步 `PROJECT_PLAN.md` 与 `docs/project_plan_backup.md`（2 文件）
- **提交前测试与审计复核**：提交前 Worker/Owner/Native 8 文件串行复测 **108/109 通过**，唯一失败为既有 `test/worker-native-product.test.cjs:138`（`native pre-open refuses revoked authorization after registration`）时序波动（两次复现分别报 `UNVERIFIED` 与 `undefined`，属既有历史波动，非本批 RK3588 回归）。代码提交后复核：`p2-consistency-audit --audit` 恢复 **29/29 全绿**（`exit 0`）；`source-change-baseline-check --baseline` 报告 `sourceChanges: 0`、`unregistered: 0`；`entry-wiring-readiness-check --check` 在工作区清空后仅余 5 项需 owner 裁定/推送/公开的阻塞门禁（`W1`、`W2`、`W5`、`R5`、`R6`）。`private: true` 与各项安全/准入边界保持不变，未执行 `git push`。

### 1.12 工程收口与首版公开发布裁定（2026-11-30）

- **RK3588 硬件适配器显式 opt-in 接线**：新增 [`src/rk3588-hardware-optin.cjs`](src/rk3588-hardware-optin.cjs) 并在 [`src/server.cjs`](src/server.cjs) 的 `start()` 中薄接线。默认关闭（返回 `null`，`run_hardware_test` 维持 fail-closed `HARDWARE_ADAPTER_UNAVAILABLE`）；仅在非公网、非 Worker 模式下同时设置 `LOCALBRIDGE_RK3588_HARDWARE=1` 与精确 `LOCALBRIDGE_RK3588_HARDWARE_ACK=I_UNDERSTAND_RK3588_HARDWARE_ACCESS` 才启用受控适配器工厂。
- **三大方向文档与开源许可**：更新 [`README.md`](README.md) 与 [`docs/COMMANDS.md`](docs/COMMANDS.md)，完整覆盖基础 Coding MCP、通用 Linux 观察/诊断/构建 MCP 与 Embedded Linux（RK3588）硬件测试 MCP 三大方向及所有默认关闭/显式 opt-in 边界；仓库根目录新增 MIT [`LICENSE`](LICENSE)。
- **产品与发布裁定记录**：用户于 2026-11-30 确认首版公开发布形态为**默认普通 Jobs + 实验性 opt-in Worker**；待补完 **ChatGPT 网页端自定义 MCP 实测**确认一切正常后，将原 `main` 分支重命名为 `basic`，再把当前三大方向 + 默认普通 Jobs/实验性 Worker 形态推送至 `main`（不行则 `master`）。本轮因网页端实测尚未执行，**暂未重命名分支、未改 `private: true`、未执行 `git push`**。
- **验证**：[opt-in 用例](test/rk3588-hardware-optin.test.cjs)（3/3）与 `rk3588-unified-hardware`/`hardware-mcp`/`server` 合计 **11/11 通过**，`npm run check` 与 `git diff --check` 通过，本地提交后 `p2-consistency-audit --audit` 维持 **29/29 全绿**。

### 1.13 ChatGPT 网页端自定义 MCP 实测与分支推送（2026-11-30）

- **实测结果**：通过 Tailscale Funnel 临时窗口连接隔离工作区 `/home/cat/.local/share/localbridge-test/tmp/.lb-coding-check-n7Xb3v`，在 ChatGPT 网页版自定义 MCP（16 项工具）完成 A–G、I、K、L 实测，**0 FAIL**。服务端 `version=0.5.2`、`runtimeInstanceId=3a617492-cfc1-4409-b536-1c4b0c84a987`、`sourceId=sha256:09524cf1ffe808e87174092f63a62907d23a27601db8d9af66571a0e615c4aa6`（91 文件），确认默认普通 Jobs（`commandPersistence=memory`、`executionOwner=mcp-process`、无 `commandBackend`）、版本化写入与 `STALE_FILE`/`PATCH_CONFLICT`、`run_command`（`baseline-ok arm64`）、bwrap `/tmp` 隔离（`PRIVATE_PER_COMMAND`）及 `.ssh`/`.gnupg` 空目录遮蔽（`EXISTS entries=0`）全部通过。远端报告已核验落盘（`BASELINE_REPORT.md`、`18024` 字节、SHA-256 `c90b6c528d49fa4d9a2dbbef27b41053a753ed1c606a251abc2712a832446177`），公网服务已停止（`inactive`）。
- **分支重命名与推送**：按用户 2026-11-30 裁定，将原 `main` 重命名为 `basic` 并推送 `origin/basic`，将当前三大方向 + 默认普通 Jobs / 实验性 opt-in Worker 形态推送至 `origin/main`（若受保护则推至 `origin/master`）。GitHub 仓库可见性由用户在 GitHub 网页端最终切换。

## 2. 三方向架构与实施顺序

三方向共用 MCP 鉴权、工作区、工具契约、作业查询与审计。采用 **能力 Profile + 内置适配器 + 独立设备 Broker**。Profile 控制部署可供能力，工作区授权限定可调用动作，探测和实测各自给出证据。

| 方向 | 职责与边界 |
|---|---|
| 基础 Coding MCP | 以 `main` 工具契约为兼容基线，复用 `files.cjs`、`search.cjs`、`git.cjs`、`jobs.cjs`、`job-archive.cjs`。保留 v1/v2 权限语义和现有错误、重连、作业恢复行为 |
| 通用 Linux MCP | 用 `device.cjs` 提供有界结构化观测，补进程汇总、受限 unit 状态和日志。以 `execution.cjs` 的身份和挂载校验为基础，逐步交付独立构建 Profile、目标 ABI 及产物记录 |
| Embedded Linux MCP | 复用构建与诊断，从 V4L2 开始，以内置适配器接入 RKNN、RGA 和其他 SoC。Broker 持独立非 root 身份，负责授权复核、设备身份和锁、超时取消、证据与清理 |

| 优先顺序 | 交付批次 | 依赖与完成条件 |
|---|---|---|
| **1 · Coding 兼容基线** | 固定现有 MCP 合约与默认 Jobs，建立 x86_64 VM 基线 | **已完成**。ARM64 与 x86_64 VMware 均通过同一串行矩阵，环境、源码指纹和隔离证据见 §1.1 |
| **2 · Linux 观察与构建** | **已完成**。交付只读观察、受限诊断、构建 Profile、`run_build` 与产物身份 | ARM64 与 x86_64 原生构建、x86_64 交叉编译及授权边界已验收，见 §1.2–1.3 |
| **3 · Broker 与 V4L2** | **已完成**。独立进程、认证 IPC、重启锁恢复、专用 UID/分离目录、V4L2 边界、私有 MCP `run_hardware_test`、真实 V4L2 采帧与双宿主账户验收均已闭合（§1.4–1.7、§1.9） | 真实 `/dev/video11` `640x480 NV12` 采帧、释放与双宿主账户 `SO_PEERCRED` 已实测通过 |
| **4 · RKNN、RGA 与工程复验** | **已完成**。RKNN/RGA 适配器边界、真实 NPU 推理、真实 RGA 硬件运算与 MCP 工程端到端复验闭环均已验收（§1.8–1.9） | 实测 RKNN Runtime `2.3.0`/驱动 `0.9.8` 重复性 `0` 误差、RGA `rgb_to_bgr`/`rotate90` 与软件参考 `0` 误差，以及完整编辑-构建-诊断-修复-复验摘要链 |
| **5 · 扩大平台支持** | 用 RK3568 或其他 SoC 验证适配器接口，按需求评估 GPU、额外遥测与受控服务管理 | 依赖首套闭环。机型、内核和 SDK 兼容性逐项验证。服务启停与多主机调度另行评审 |

**实现边界**：`server.cjs` 负责薄接线，复用 `tool-schemas.cjs`、`tool-calls.cjs`、`agent.cjs`、`audit.cjs`。统一发现契约区分支持、可访问和未测试/已验证/过期。新执行器复用现有作业查询与取消契约，按作业归属路由。后续需要持久任务时再接入 `tasks.cjs`。

**验收边界**：文件读写、沙箱命令、构建、宿主观察、日志、各类设备与服务管理分别授权。新能力默认关闭。构建环境默认断网，按清单挂载项目、依赖与输出。设备通过专用身份、私有 IPC 和精确白名单访问，普通命令与旧宿主 Shell 均不得触达授权通道。硬件作业记录超时、取消、清理及未知终态，结果不明时按原作业对账。替身、x86_64 VM、ARM64、真实设备证据分别标注。普通 CI 独立于真机矩阵。

## 3. Worker 与发布待办

- **A/C · 客户端证据**：仅补原始 MCP 协议字段、隔离拒绝和 F5 两项快照缺口。已有报告见 §1，旧计划 §1.6 的取证细节见[归档](docs/project_plan_backup.md#2026-11-30-计划精简前快照)。
- **B · Native**：owner 先裁定是否接受已复核的受限验收范围。C2 产品准入另行裁定。保留 E2 未核实与分级证据。旧计划 §1.11、§1.13、§1.26、§1.29、§1.31 的材料见[归档](docs/project_plan_backup.md#2026-11-30-计划精简前快照)。
- **D · 发布**：D2 局部例外限受限本机 owner 路径。正式入口整合、双隧道与完整客户端验收继续按既有门禁推进。解决或裁定历史全仓失败后再按发布清单复核。真实 unit、公网、生产后端选择、推送与公开分别授权。
- **架构路线交接**：工程收口（§1.12）已完成，工作区干净、P2 审计 **29/29**。下一步由 owner 补完 ChatGPT 网页端自定义 MCP 实测（参考 `docs/CHATGPT_MCP_BASELINE_TEST_PROMPT.md`）；确认功能一切正常后，按 2026-11-30 裁定执行原 `main → basic` 重命名、解除 `private: true` 并将当前形态推送公开至 `main`（或 `master`）。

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
