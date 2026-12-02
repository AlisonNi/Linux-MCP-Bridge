# LocalBridge 命令与配置参考

本页汇总本机管理 CLI `scripts/lb`、私有 v2 `workspaces.json` 扩展配置，以及所有显式 opt-in 环境变量。

---

## 1. `scripts/lb` 本机管理命令

### 工作区配置

```bash
./scripts/lb init /abs/dir [name]          # 首次初始化配置并添加工作区
./scripts/lb add /abs/dir [name]           # 追加工作区（路径在前、名称在后）
./scripts/lb list                          # 列出全部工作区 ID、路径与权限（不打印 token）
./scripts/lb unreachable                   # 检查失效/未挂载的工作区路径
./scripts/lb enable <ID> | disable <ID>    # 启用或暂停工作区
./scripts/lb set-write <ID> on|off         # 控制文件写入工具
./scripts/lb set-commands <ID> on|off      # 控制命令执行（run_command）
./scripts/lb set-shell <ID> on|off         # off=bubblewrap 沙箱（默认）；on=宿主 Bash
./scripts/lb set-desktop <ID> on|off       # 控制 X11 + AT-SPI 桌面工具（默认 off）
./scripts/lb rotate <ID>                   # 轮换该工作区 token（旧 URL 立即失效）
./scripts/lb remove <ID>                   # 从配置移除工作区（不删磁盘文件）
./scripts/lb show-url <ID>                 # 显示该工作区当前完整 MCP URL
```

### 服务与隧道生命周期

```bash
./scripts/lb start                         # 仅本机 127.0.0.1:6793 启动
./scripts/lb start --public [hours]        # Cloudflare Quick Tunnel（1–72 小时，默认 12，到期自动停止；需键入 PUBLIC）
./scripts/lb start --named [hours]         # Cloudflare Named Tunnel（允许 0 或 1–72 小时，默认 0=持续运行直到手动 stop/panic；需键入 PUBLIC）
./scripts/lb start --funnel [hours]        # Tailscale Funnel（1–72 小时，默认 12，到期自动停止；需设 LB_TAILSCALE 与 LB_TAILSCALE_SOCKET 并键入 PUBLIC）
./scripts/lb status                        # 查看服务、隧道、截止时间与工作区汇总
./scripts/lb logs                          # 查看 systemd --user 服务日志
./scripts/lb stop                          # 正常停止服务与隧道
./scripts/lb restart [--public|--funnel N] # 停止后按指定模式重启
./scripts/lb panic                         # 紧急停止：立即断开公网并终止全部运行作业
```

### 单工程限时 Coding 窗口（Tailscale Funnel）

```bash
./scripts/lb coding-check --root /abs/project --origin https://<host>.ts.net --minutes 30
./scripts/lb coding-start --root /abs/project --origin https://<host>.ts.net --until <UTC_ISO> --expect-review <SHA256>
./scripts/lb coding-status | coding-url | coding-stop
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

### 3.2 实验性 Worker 后端（`src/worker-backend-optin.cjs` 与 `scripts/lb native-*`）

默认使用普通进程内 Jobs（`commandPersistence=memory`）。

- **实验性 Prototype Worker 接入（`src/worker-backend-optin.cjs`）**：仅在非公网模式下同时设置 `LOCALBRIDGE_WORKER_BACKEND=1`、`LOCALBRIDGE_WORKER_BACKEND_ACK=I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN` 及 4 项绑定参数（`LOCALBRIDGE_WORKER_CONFIG_PATH` / `LOCALBRIDGE_WORKER_SOCKET_PATH` / `LOCALBRIDGE_WORKER_RUNTIME_ID` / `LOCALBRIDGE_WORKER_UNTIL`）时生效，任意校验失败均 fail-closed，不静默回退。
- **实验性 Native Worker 受管入口（`scripts/lb native-*`，`admitted=false` / `deploymentReady=false`）**：显式在用户级 `systemd --user` 启动三角色 transient 单元与回环 `127.0.0.1` MCP 前台（拒绝直接 `--public`/`--named`/`--funnel`）：

```bash
# 1. 在私有 0700 目录构建/核验 READY=1 通知组件（首次构建，后续幂等校验）
./scripts/lb native-build-transport "$HOME/.local/state/localbridge-linux/ready-transport"

# 2. 启动受管 Native Worker 会话（可选 --port 指定回环端口，默认 0 随机端口；--duration-ms 为 10000..1800000）
./scripts/lb native-start \
  --workspace <ID> \
  --transport-dir "$HOME/.local/state/localbridge-linux/ready-transport" \
  --port 6799 \
  --duration-ms 1800000 \
  --ack I_UNDERSTAND_NATIVE_ENTRY_OPT_IN

# 3. 状态查询、地址输出、协议/审计脱敏取证、显式维护交接与受控停机
./scripts/lb native-status
./scripts/lb native-url                                  # 本机回环 MCP URL（若在已授权 HTTPS 隧道后可加 --origin https://<host>）
./scripts/lb native-evidence --capture-protocol          # 只读脱敏采集原始 tools/list、_meta.requestId 与 MCP/Worker 对账时间线
./scripts/lb native-handoff                              # 同端口显式替换 MCP 子进程，保持运行中作业与归档锁
./scripts/lb native-stop                                 # 正常 E2 停机并发布关闭回执（紧急停止用 native-panic）

# 4. 停机核实关闭后的只读归档恢复与最终闭环取证（默认复用原会话端口且零写锁）
./scripts/lb native-jobs
./scripts/lb native-job <JOB_ID> --log-offset 0 --log-bytes 16384
./scripts/lb native-archive-mcp --ack I_UNDERSTAND_NATIVE_ENTRY_OPT_IN
./scripts/lb native-evidence                             # 汇总交接记录、E2 关闭回执、Worker 执行对账与停机归档审计
```

`native-evidence` 的 `verified=true` 要求入口为 `ready` 或 `closed` 且适用检查通过。网页执行证据需要用网页实际返回的 `jobId` 对账。空作业清单只能证明本次未观察到作业。
