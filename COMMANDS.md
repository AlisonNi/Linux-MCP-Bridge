# LocalBridge 命令与配置参考

本页汇总本机管理 CLI `scripts/lb`、私有 v2 `workspaces.json` 扩展配置，以及所有显式 opt-in 环境变量。

---

## 1. 按使用频率查命令

[首次准备](#首次准备) · [高频启停](#高频启停) · [进阶维护](#进阶维护) · [诊断与体检](#诊断与体检)。变量和专用 daemon 的准备步骤见[新手指南](BEGINNER_GUIDE.md#场景-b个人多设备私有接入)。

### 首次准备

| 用途 | 示例 |
| --- | --- |
| 初始化普通 Bridge，登记第一个项目。 | `./scripts/lb init "$WORKSPACE_ROOT"` |
| 已有配置时添加项目。 | `./scripts/lb add "$WORKSPACE_ROOT"` |
| 查看工作区 ID 和权限。 | `./scripts/lb list` |
| 准备 Native READY 通知组件，可重复核验。 | `./scripts/lb native-build-transport "$TRANSPORT_DIR"` |
| 只读预检 Native 运行环境、工作区和 Transport。 | `./scripts/lb native-check --workspace "$WORKSPACE_ID" --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --transport-dir "$TRANSPORT_DIR"` |

### 高频启停

| 用途 | 示例 |
| --- | --- |
| 本机启动普通 Bridge。 | `./scripts/lb start` |
| 查看普通 Bridge 状态。 | `./scripts/lb status` |
| 在私有终端读取当前普通 Bridge 的工作区 URL。 | `./scripts/lb url` |
| 正常关闭普通 Bridge。 | `./scripts/lb stop` |
| 紧急切断普通 Bridge 隧道并终止作业。 | `./scripts/lb panic` |
| 查看 Native Worker 状态和截止时间。 | `./scripts/lb native-status --entry-dir "$ENTRY_DIR" --config "$CONFIG_PATH"` |
| 为已验证的 Ingress origin 生成 Native MCP URL。 | `./scripts/lb native-url --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --origin "$HTTPS_ORIGIN"` |
| 先撤 Native HTTPS 路由，再从独立客户端复核。 | `./scripts/lb native-https-stop --entry-dir "$ENTRY_DIR"` |
| 正常关闭 Native Worker，随后核对关闭回执。 | `./scripts/lb native-stop --entry-dir "$ENTRY_DIR"` |

Native 前台启动的完整示例见[执行后端与 Native Worker 运维](#32-执行后端与-native-worker-运维)，远程接入参数见 [Native HTTPS 入口](#native-https-入口)。

普通 Bridge 公网隧道各自需要相应依赖、配置与交互确认 `PUBLIC`。以下命令各选其一。Quick 和普通 Funnel 接受 1–72 小时，默认 12 小时。Named 接受 1–72 小时或 `0`，默认 `0` 会持续至手动停止。普通 Funnel 使用 `LB_TAILSCALE` 与 `LB_TAILSCALE_SOCKET` 指向专用 daemon。

```bash
# Cloudflare Quick，临时地址
./scripts/lb start --public 2
# Cloudflare Named，已配置的域名
./scripts/lb start --named 2
# 普通 Bridge 的 Tailscale Funnel，使用专用节点的域名
LB_TAILSCALE="$TAILSCALE_BIN" LB_TAILSCALE_SOCKET="$TAILSCALE_SOCKET" ./scripts/lb start --funnel 2
```

### 进阶维护

| 用途 | 示例 |
| --- | --- |
| 保留在途作业并交接 Native MCP 前台，客户端随后重连。 | `./scripts/lb native-handoff --entry-dir "$ENTRY_DIR"` |
| 关闭回执验证后列出保留的历史作业。 | `./scripts/lb native-jobs --entry-dir "$ENTRY_DIR" --config "$CONFIG_PATH"` |
| 用原作业 ID 读取结果，不重放命令。 | `./scripts/lb native-job "$JOB_ID" --entry-dir "$ENTRY_DIR" --config "$CONFIG_PATH"` |
| 已验证停机后临时启动只读归档 MCP。 | `./scripts/lb native-archive-mcp --entry-dir "$ENTRY_DIR" --config "$CONFIG_PATH" --duration-ms 900000 --ack I_UNDERSTAND_NATIVE_ENTRY_OPT_IN` |
| 启用或暂停普通工作区。 | `./scripts/lb enable "$WORKSPACE_ID"` / `./scripts/lb disable "$WORKSPACE_ID"` |
| 关闭文件写入、命令、宿主 Bash 或桌面能力。 | 分别用 `./scripts/lb set-write "$WORKSPACE_ID" off`、`./scripts/lb set-commands "$WORKSPACE_ID" off`、`./scripts/lb set-shell "$WORKSPACE_ID" off`、`./scripts/lb set-desktop "$WORKSPACE_ID" off`。 |
| 轮换默认配置中该工作区的 Token，使旧地址失效。 | `./scripts/lb rotate "$WORKSPACE_ID"` |
| 从普通配置注销工作区，保留磁盘文件。 | `./scripts/lb remove "$WORKSPACE_ID"` |

### 诊断与体检

| 用途 | 示例 |
| --- | --- |
| 查看普通 Bridge 用户级服务日志。 | `./scripts/lb logs 30` |
| 查找不可达的已登记目录。 | `./scripts/lb unreachable` |
| 查看 Native HTTPS 的 origin、状态与撤路记录。 | `./scripts/lb native-https-status --entry-dir "$ENTRY_DIR"` |
| 读取脱敏生命周期证据、关闭回执及作业记录。 | `./scripts/lb native-evidence --entry-dir "$ENTRY_DIR" --config "$CONFIG_PATH"` |
| 在线核验 MCP 协议与后端，另采协议快照。 | `./scripts/lb native-evidence --entry-dir "$ENTRY_DIR" --config "$CONFIG_PATH" --capture-protocol` |

### 单工程限时 Coding 窗口（Tailscale Funnel）

```bash
./scripts/lb coding-check --root "$WORKSPACE_ROOT" --origin "$HTTPS_ORIGIN" --minutes 30
./scripts/lb coding-start --root "$WORKSPACE_ROOT" --origin "$HTTPS_ORIGIN" --until "$UNTIL_UTC" --expect-review "$REVIEW_SHA256"
./scripts/lb coding-status
./scripts/lb coding-url
./scripts/lb coding-stop
```

---

## 2. 私有 v2 `workspaces.json` 扩展配置（默认全部关闭）

配置文件默认位于 `~/.config/localbridge-linux/workspaces.json`（权限须为 `0600`）。以下三项能力**仅在私有 v2 工作区生效**，公网入口（`publicReadOnly` / `publicIngress`）与实验性 Worker 路径均不注册；修改后需重新初始化 MCP 会话。

### 2.1 Linux 只读观察与诊断（`linuxObservation`）

启用 `list_capabilities`、`inspect_environment`、`query_diagnostics`：

```json
"linuxObservation": {
  "hostObserve": true,
  "sources": [
    {
      "id": "app",
      "unit": "example.service",
      "manager": "system",
      "status": true,
      "journal": true,
      "includeMessages": false
    }
  ]
}
```

- `manager` 可选 `system` 或 `user`；日志限当前启动、最长 1 小时、最多 50 条，正文默认关闭（`includeMessages: false`）。

### 2.2 沙箱构建 Profile（`buildProfiles`）

启用 `run_build`（独立于 Bash/`commands`），复用 `get_command_output` / `list_commands` / `cancel_command`：

```json
"buildProfiles": [
  {
    "id": "native",
    "requiredUid": 1000,
    "target": "aarch64",
    "sourceFiles": ["main.c"],
    "outputDir": "build-results",
    "compiler": "/usr/bin/gcc",
    "actions": {
      "build": [["@COMPILER@", "/source/main.c", "-o", "app"]]
    },
    "artifacts": [{ "path": "app", "type": "elf" }]
  }
]
```

- 管理员须在工作区预先创建由 `requiredUid` 持有的 `0700` 输出目录；构建在断网 `bubblewrap` 沙箱内执行，成功后生成含源码摘要、产物 SHA-256 与 ELF 架构校验的 `receipt.json`。

### 2.3 RK3588 硬件测试（`hardwareTests`）

启用一体化 `run_hardware_test`（支持 `v4l2` / `rknn` / `rga` 逻辑设备、场景与 ISO 期限授权），作业采用 `hw-` 前缀并在 `list_capabilities` 中追踪 `not_tested` / `verified` / `expired`：

```json
"hardwareTests": {
  "execution": "fixture",
  "timeoutMs": 3000,
  "cleanupMs": 1000,
  "verificationTtlMs": 300000,
  "devices": [
    {
      "id": "cam0",
      "kind": "v4l2",
      "lockGroup": "rkisp0",
      "v4l2": {
        "nodeName": "video11",
        "major": 81,
        "minor": 11,
        "name": "rkisp_mainpath",
        "sysfsDevice": "/sys/devices/platform/rkisp0-vir0",
        "allowedUids": [0],
        "allowedGids": [44]
      }
    }
  ],
  "scenarios": [
    {
      "id": "rgb",
      "capture": {
        "width": 2,
        "height": 1,
        "pixelFormat": "RGB3",
        "frameCount": 2,
        "expectedFrameSha256": "<64-hex-sha256>"
      }
    }
  ],
  "grants": [
    {
      "id": "grant-cam0",
      "deviceId": "cam0",
      "scenarioId": "rgb",
      "expiresAt": "2026-12-01T00:00:00.000Z"
    }
  ]
}
```

---

## 3. 显式 Opt-In 环境变量（默认关闭）

### 3.1 RK3588 硬件适配器接线（`src/rk3588-hardware-optin.cjs`）

默认不挂载真实硬件适配器（`run_hardware_test` fail-closed 返回 `HARDWARE_ADAPTER_UNAVAILABLE`）。仅在非公网、非 Worker 模式下同时设置下列变量才启用：

```bash
LOCALBRIDGE_RK3588_HARDWARE=1 \
LOCALBRIDGE_RK3588_HARDWARE_ACK=I_UNDERSTAND_RK3588_HARDWARE_ACCESS \
LOCALBRIDGE_RK3588_HARDWARE_KINDS=v4l2,rknn,rga \
node src/server.cjs
```

### 3.2 执行后端与 Native Worker 运维

默认使用普通进程内 Jobs（`commandPersistence=memory`）。默认启动前，确认当前终端和既有服务配置中的 Prototype opt-in 未启用。以下命令使用本机默认配置和端口。

```bash
LOCALBRIDGE_WORKER_BACKEND=0 ./scripts/lb start
./scripts/lb status
```

从客户端调用 `connection_info`，确认 `commandPersistence=memory`。对已运行的服务，先用 `lb status` 检查实例，再在授权维护窗口处理需要切换的实例。

- **实验性 Prototype Worker 接入（`src/worker-backend-optin.cjs`）**：仅在非公网模式下同时设置 `LOCALBRIDGE_WORKER_BACKEND=1`、`LOCALBRIDGE_WORKER_BACKEND_ACK=I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN` 及 4 项绑定参数（`LOCALBRIDGE_WORKER_CONFIG_PATH` / `LOCALBRIDGE_WORKER_SOCKET_PATH` / `LOCALBRIDGE_WORKER_RUNTIME_ID` / `LOCALBRIDGE_WORKER_UNTIL`）时生效，任意校验失败均 fail-closed，不静默回退。
- **Native Worker 受管回环入口（`scripts/lb native-*`）**：0.6.0 开发候选的显式 opt-in 支持 Linux 用户级 systemd 三角色、单工作区与回环 Streamable HTTP。产品发布由 owner 授权，运行与取证字段 `admitted=false`、`deploymentReady=false` 沿用原约束。使用非 root Linux 用户、Node.js 24 或以上和 bubblewrap，首次构建通知组件需本地 C 编译器。选用已启用且获授权的工作区，命令使用沙箱，宿主 Shell 和桌面权限关闭。启动前确认所选端口可用。若指定自定义 `--entry-dir`，后续管理命令沿用该路径，接受 `--config` 的查询也沿用原配置。

```bash
# 1. 在私有 0700 目录构建/核验 READY=1 通知组件（首次构建，后续幂等校验）
./scripts/lb native-build-transport "$HOME/.local/state/localbridge-linux/ready-transport"
./scripts/lb native-check --workspace "$WORKSPACE_ID" \
  --transport-dir "$HOME/.local/state/localbridge-linux/ready-transport"

# 2. 启动受管 Native Worker 会话（可选 --port 指定回环端口，默认 0 随机端口；--duration-ms 为 10000..1800000）
native_workspace_id='替换为实际工作区 ID'
./scripts/lb native-start \
  --workspace "$native_workspace_id" \
  --transport-dir "$HOME/.local/state/localbridge-linux/ready-transport" \
  --port 6799 \
  --duration-ms 1800000 \
  --ack I_UNDERSTAND_NATIVE_ENTRY_OPT_IN

# 3. 状态查询、地址输出、协议/审计脱敏取证、显式维护交接与受控停机
./scripts/lb native-status
./scripts/lb native-url                                  # 本机回环 MCP URL，含工作区 Token
./scripts/lb native-evidence --capture-protocol          # 只读脱敏采集原始 tools/list、_meta.requestId 与 MCP/Worker 对账时间线
./scripts/lb native-handoff                              # 同端口显式替换 MCP 子进程，保持运行中作业与归档锁
./scripts/lb native-stop                                 # 正常 E2 停机并发布关闭回执（紧急停止用 native-panic）

# 4. 停机核实关闭后的只读归档恢复与最终闭环取证（默认复用原会话端口且零写锁）
./scripts/lb native-jobs
native_job_id='替换为原 jobId'
./scripts/lb native-job "$native_job_id" --log-offset 0 --log-bytes 16384
./scripts/lb native-archive-mcp --ack I_UNDERSTAND_NATIVE_ENTRY_OPT_IN
./scripts/lb native-evidence                             # 汇总交接记录、E2 关闭回执、Worker 执行对账与停机归档审计
```

`native-start` 保持前台运行。在另一个终端查询状态，确认 `ready` 后才配置客户端。完整 URL 只在私有终端读取。客户端的 `connection_info` 应显示 `commandPersistence=worker-native` 和 `commandBackend.kind=native-worker-mcp-v1`。

安装或升级时，在单独目录准备候选源码和锁定依赖，确认受管安装的所有祖先、启动器、Node.js 和依赖符合 Runtime Trust。先核对旧实例的关闭回执，再从新安装目录显式启动。保留原入口状态及作业归档供回退和对账。

维护前暂缓新作业，通过 `native-status` 记录原 Worker 和截止时间，通过客户端 `list_commands` 记录仍在运行的 jobId。执行 `native-handoff` 后，确认 `ready`、同端口和原 Worker，以新 MCP 会话查原 jobId。正常停机用 `native-stop`，并核对 `state=closed`、`ownerOutcome.terminalCleanupVerified=true` 和已发布关闭回执。遇到需紧急停机的运行状态用 `native-panic`，同样核对终态。

遇到 `unverified`、owner 失联或关闭收据缺失时，冻结新作业并保存 `native-status` 和脱敏 `native-evidence`。涉及可能已提交的维护动作时，保留原 `operationId` 供 owner 对账。核实原代次已关闭后，才允许通过 `native-jobs`、`native-job` 或回环 `native-archive-mcp` 查询有授权的原作业和归档。切回普通 Jobs 时先完成上述关闭核对，再按本节的默认命令显式启动。恢复查询使用原 jobId，未确认执行结果保持未核实。

`native-evidence` 的 `verified=true` 要求入口为 `ready` 或 `closed` 且适用检查通过。关闭态还要求独立读取到的回执与 owner 已验证结果一致，并明确记录 `terminalCleanupVerified=true`。缺少此字段的历史回执仍可按原规则检查归档授权。网页执行证据需要用网页实际返回的 `jobId` 对账。空作业清单只能证明本次未观察到作业。

### Native HTTPS 入口

以下命令限独立授权的实验窗口。`native-start` 仅启动回环监听，并拒绝 `--public`、`--named` 和 `--funnel`。跨主机 Tailnet Serve 和非 Tailnet 公网 Funnel 已完成隔离端到端验收，平台和正式部署边界见 [发布说明](RELEASE_NOTES.md#验收范围与已知边界)。

先运行上面的 `lb native-start`，在另一个终端用 `lb native-https-ingress` 附着 HTTPS。两条命令使用同一工作区配置（仅一个已启用的工作区）和同一入口状态目录。自定义路径通过 `--config` 和 `--entry-dir` 传入。HTTPS 入口要求独立 ACK，使用显式指定的 Tailscale 可执行文件及私有 daemon socket（`--tailscale` / `--socket` 或 `LB_TAILSCALE` / `LB_TAILSCALE_SOCKET`）。daemon 应由本次入口独占，运行前应已完成 Tailscale 登录及该模式所需的 HTTPS 设置。

```bash
# Tailnet 内使用 Serve，默认 443，受 tailnet 访问规则及 MCP 工作区 Token 控制
./scripts/lb native-https-ingress --workspace "$WORKSPACE_ID" --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --transport serve \
  --tailscale "$TAILSCALE_BIN" --socket "$TAILSCALE_SOCKET" \
  --ack I_UNDERSTAND_ISOLATED_NATIVE_HTTPS_INGRESS

# 授权的公网联调使用独立 Funnel，以下使用实测端口 8443
./scripts/lb native-https-ingress --workspace "$WORKSPACE_ID" --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --transport funnel \
  --https-port 8443 --tailscale "$TAILSCALE_BIN" --socket "$TAILSCALE_SOCKET" \
  --ack I_UNDERSTAND_ISOLATED_NATIVE_HTTPS_INGRESS

./scripts/lb native-https-status --entry-dir "$ENTRY_DIR"
# 使用 status 返回的 origin，仅在私有终端获取含工作区 Token 的完整地址
./scripts/lb native-url --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --origin "$HTTPS_ORIGIN"
./scripts/lb native-https-stop --entry-dir "$ENTRY_DIR"
```

显式使用 Funnel 时默认端口为 8443，也支持 10000。使用 443 时须显式传入 `--https-port 443 --allow-port-443`。即使端口不同，只要目标 daemon 已有 Serve 或 Funnel 配置，入口就返回 `NATIVE_HTTPS_INGRESS_DAEMON_NOT_IDLE`。业务 443 Funnel 与 Native HTTPS 分别使用独立 daemon。需要同一 daemon 时，先在获授权的维护窗口核实原路由已撤销，再启动下一条入口。

正常交接期间，入口最多容忍 10 秒已核实的维护状态。新 MCP 身份挑战和原 daemon 路由核验均须在该窗口内完成。连接中断后，客户端使用同一 HTTPS origin 和原工作区授权创建新 Streamable HTTP 会话，重新执行 initialize 和 tools/list，再以原 jobId 查询作业，避免重放。在线入口在工作区撤权、owner 失联、绑定改变或租期截止时撤销路由，租期取原 Worker 截止时间与 `--max-duration-ms` 中较早者（上限 30 分钟）。收尾时先用 `native-https-stop` 核对 `routeRevoked=true`，从独立客户端确认不可达后再执行 `native-stop`。状态中的 `cleanup.scope=local-daemon` 仅记录本地配置清除的证据。Serve 需从独立 Tailnet 客户端复核，Funnel 需从 Tailnet 外网络复核。保留 `cleanup-warning` 及 daemon 租约证据，避免使用全局 reset。原 Worker 已核实关闭后，可以启动 `native-archive-mcp`，再用 `native-https-ingress --archive-mode` 建立有独立租期的只读归档入口。归档路由记录的截止时间可能晚于归档 MCP，后端停止后由 Ingress 健康检查撤路。正常收尾先撤归档路由并完成外部不可达复核，再从原前台会话停止归档 MCP。旧版本写入的 HTTPS 状态缺少进程身份时，使用原前台终端退出其进程。

省略 `--transport` 时使用 Tailnet 内的 Serve。使用公网 Funnel 须显式指定 `--transport funnel` 并确认公网访问范围。两种方式都要求专用私有 daemon，发现其他路由时拒绝启动。受管启动先检查 Runtime，入口再验证原 MCP 后端的身份挑战。

收尾状态分别记录 `childExitObserved`、本地 daemon 的 `routeRevoked` 和 `cleanup.externalReachability`。本地验证要求前台进程已退出，且从原 daemon socket 连续读到两次空配置。外部 Tailnet 或公网探测须单独取证。出现 `cleanup-warning` 时相关命令以 78 退出，并保留入口和 daemon 的所有权记录供本地复核。状态为 `none` 只表示找不到本地记录，无法据此确认撤路。自动恢复、重放和全局 reset 保持关闭。

`write_file` 更新既有文件及 `apply_patch` 的 `expectedVersion` 使用 `read_file` 返回的完整版本字串，格式为 `sha256:` 加 64 位小写十六进制。创建新文件时给 `write_file` 传 `new`。缺少前缀等格式错误会被拒绝（`write_file` 返回 `VERSION_REQUIRED`，`apply_patch` 返回 `INVALID_PATCH`）。格式正确但版本过期返回 `STALE_FILE`。

### 共享工作区权限

本地 owner 可在私有 v2 工作区配置中声明 `filesystemTrust`。省略该字段时使用 Private。受管公网和 Native 入口的 Private 根须由服务用户拥有，目录通常为 `0700`。

| 模式 | `filesystemTrust` 示例 | MCP 能力 |
|---|---|---|
| Private | 省略 | 沿用入口和工作区授权 |
| Group Read | `{"mode":"group-read","gid":1234}` | 读取、列表、搜索 |
| Trusted Group | `{"mode":"trusted-group","gid":1234,"owners":[1001]}` | 根层列表、文本读取、排他新建及创建子目录；写入还须启用 `write` |

共享条目须关闭 `commands`、`shell`、`desktop`。Group Read 还须关闭 `write`。共享模式适用于普通 Funnel、受管 Native Worker 和原生 HTTPS Ingress 的实时入口。关闭后的归档仍走独立私有授权。普通本地入口与 Prototype 不接收共享条目。

共享树使用指定数字 GID，实际服务进程必须属于该组。Group Read 的目录使用 `0750`，文件使用 `0640` 或 `0750`。Trusted Group 根由服务用户拥有，目录使用 `2770`，文件使用 `0660` 或 `0770`。其他受信协作用户拥有的文件须通过 `owners` 声明数字 UID。Trusted Group 目录的 Default ACL 为 `user::rwx,group::rwx,other::---`。首版支持纯 owning-group ACL，拒绝 named ACL、额外 mask、链接和未知挂载。祖先必须允许指定组遍历，并保护工作区目录项。

Trusted Group 的根层文件通过同文件系统的私有暂存目录发布。服务用户须能在工作区的受保护父目录创建该暂存目录。创建采用原子排他发布，并要求 `expectedVersion=new`。同名文件返回 `STALE_FILE`，MCP 不覆盖现有文件。Linux 协作用户可直接编辑现有文件，LocalBridge 不为外部编辑器提供跨进程原子 CAS。子目录继承 GID 和 Default ACL，当前 MCP 文件操作范围为根层。共享命令、Git、构建和递归共享写入尚未开放。进程继续使用 `UMask=0077`。

把移除组成员视为部署撤权操作。除修改本地授权外，还要核对旧服务、受管作业和协作者的存量进程，避免旧 Linux 凭据继续持有组权限。

`native-check` 只读检查候选 Runtime、工作区权限与 ACL、已构建通知组件、命令工作区的 bubblewrap 可执行文件、入口状态和实际用户 manager。bubblewrap 的运行隔离能力仍须通过实际作业验证。预检不启动 Worker，也不操作 Tailscale。
