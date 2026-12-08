# LocalBridge Linux / RK3588

[English](#english) | [简体中文](#简体中文)

---

<a id="english"></a>

## English

**LocalBridge Linux / RK3588** is a workspace-scoped MCP (Model Context Protocol) bridge for Linux `aarch64` (RK3588) and `x86_64`. It safely exposes authorized project directories, bounded Linux observation/builds, and isolated RK3588 hardware tests to remote AI coding assistants (ChatGPT, Arena, etc.) over HTTPS.

### Native Worker in 0.6.0

Ordinary Jobs remain the default. Native Worker is an explicit opt-in for a single managed workspace over loopback Streamable HTTP. Use `lb native-start` with explicit acknowledgement, then `lb native-status`, `lb native-handoff`, and `lb native-stop` for lifecycle management. If shutdown or a receipt is unverified, keep the session frozen for reconciliation by the original owner. Return to ordinary Jobs manually after verifying closure. Native Tailscale Serve and Funnel passed isolated end-to-end acceptance on ARM64 with systemd 245. Production deployment requires separate approval. See the [release notes](RELEASE_NOTES.md) for the support boundaries. OpenAI Secure MCP Tunnel and Gemini OAuth are outside this release scope.

[Operator guide](COMMANDS.md#32-执行后端与-native-worker-运维) · [Release notes](RELEASE_NOTES.md)

### Three Core Tracks

| Track | Capabilities | Default State |
|---|---|---|
| **1. Coding MCP** | Directory listing, glob/regex search, line-paged UTF-8 reads (with SHA-256 versions), version-checked writes & patches, read-only Git (`status`/`diff`), sandboxed `run_command` (bubblewrap) with workspace-scoped async jobs & bounded result archive, read-only Skills, optional X11 + AT-SPI desktop control | Enabled per workspace (`write`/`commands` on; `shell`/`desktop` off by default) |
| **2. General Linux MCP** | Bounded host observation (`list_capabilities`, `inspect_environment`), allowlisted systemd unit status & current-boot journal (`query_diagnostics`), offline sandboxed build profiles (`run_build`) with ELF/receipt verification | **Off by default** (private v2 workspace opt-in; omitted on public ingress) |
| **3. Embedded Linux / RK3588 MCP** | Unified `run_hardware_test` for V4L2 (`/dev/video*`), RKNN (`/dev/dri/renderD*`), and RGA (`/dev/rga`) with sysfs/TOCTOU/cleanup verification, lock-group quarantine, and capability verification states (`not_tested` / `verified` / `expired`) | **Off by default** (private v2 workspace + explicit `LOCALBRIDGE_RK3588_HARDWARE=1` opt-in; fail-closed) |

Default command execution uses in-process **ordinary Jobs** (`commandPersistence=memory`). The isolated Worker backend is **experimental and strictly opt-in** (`LOCALBRIDGE_WORKER_BACKEND=1`).

### Requirements

- **OS / Arch**: Linux `aarch64` (verified on RK3588 / Ubuntu 20.04.6 LTS) or `x86_64` (Coding & Linux tracks).
- **Node.js**: **>= 24** (`node --version`).
- **Sandbox**: `bubblewrap` (`bwrap`) required for sandboxed `run_command` (`shell=false`) and `run_build`.
- **Remote Tunnel (optional)**: Tailscale Funnel (fixed `*.ts.net` hostname, recommended) or `cloudflared` (Quick / Named Tunnel).
- **Desktop Control (optional)**: X11 session + system `python3`, `python3-gi`, `gir1.2-atspi-2.0`, `gir1.2-gtk-3.0`.

### Quick Start (Step-by-Step for Beginners)

> For detailed Chinese walkthroughs, permission tuning, and troubleshooting, see [BEGINNER_GUIDE.md](BEGINNER_GUIDE.md).

**Step 1 — Clone & install dependencies**

```bash
git clone https://github.com/AlisonNi/Linux-MCP-Bridge.git
cd Linux-MCP-Bridge
node --version          # Must be >= v24
command -v bwrap        # Install bubblewrap if missing: sudo apt install bubblewrap
npm ci --omit=dev
```

**Step 2 — Register a project folder (workspace)**

Pick a specific project directory (absolute path; never `$HOME` or `/`):

```bash
# First-time setup (creates config and adds your first workspace)
./scripts/lb init /abs/path/to/your/project my-project

# Add more projects later (path first, optional name second)
./scripts/lb add /abs/path/to/another/project project-2

# View workspace IDs and permissions
./scripts/lb list
```

**Step 3 — Start LocalBridge**

- **Local only** (loopback `127.0.0.1:6793`, not reachable from the internet):
  ```bash
  ./scripts/lb start
  ./scripts/lb status
  ```
- **Temporary public HTTPS access** (required for ChatGPT Web / Arena; all public modes require typing `PUBLIC`; `--public` and `--funnel` auto-stop after 1–72h, while `--named` defaults to `0` = runs until manual `stop`/`panic`):
  ```bash
  # Option A: Cloudflare Quick Tunnel (2 hours, no domain needed)
  ./scripts/lb start --public 2

  # Option B: Tailscale Funnel (fixed *.ts.net domain, requires private tailscaled)
  LB_TAILSCALE=/path/to/tailscale \
  LB_TAILSCALE_SOCKET=$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock \
  ./scripts/lb start --funnel 2
  ```

**Step 4 — Connect from ChatGPT / Arena**

```bash
# Copy the workspace UUID from `./scripts/lb list`
./scripts/lb show-url <WORKSPACE_ID>
```

1. Copy the printed HTTPS URL (`https://.../mcp/<64-hex-token>`).
2. In ChatGPT / Arena → **Add Custom MCP Server**, paste the full URL and choose **No authentication** (the path token is the bearer credential).
3. **Never** open the URL directly in a browser (it will return `INITIALIZE_REQUIRED`) and **never** paste your token into chat.

**Step 5 — Stop when done**

```bash
./scripts/lb stop    # Graceful stop (closes tunnel & local server)
./scripts/lb panic   # Emergency stop (immediately kills tunnel & all running commands)
```

> **Tip**: If `--public` or `--funnel` refuses to start with `PUBLIC_UNTRUSTED_PATH`, ensure no group/other write permissions exist on runtime files (`chmod go-w src/*.cjs scripts/*.cjs scripts/*.py`) and your workspace directory is owned by your user (`0700`).

### Security Model

- **Loopback by default**: listens on `127.0.0.1:6793`; browser requests carrying an `Origin` header are rejected.
- **Per-workspace isolation**: independent 64-hex token and explicit permissions (`enabled`, `write`, `commands`, `shell`, `desktop`). MCP tools cannot alter permissions.
- **Fail-closed boundaries**: `bubblewrap` mounts the host read-only, masks credential directories (`~/.ssh`, `~/.gnupg`, etc.) with empty `--tmpfs`, and isolates `/tmp` per command. Linux observation, builds, and RK3588 hardware tests are off by default and never exposed on public ingress. Audit logs record metadata only (no tokens, file bodies, or command outputs).

### Documentation

- [BEGINNER_GUIDE.md](BEGINNER_GUIDE.md) — Beginner walkthrough, tunnel setup, and troubleshooting (Chinese).
- [COMMANDS.md](COMMANDS.md) — Complete `scripts/lb` CLI reference, `workspaces.json` opt-in schemas, and environment variables.
- [ARCHITECTURE.md](ARCHITECTURE.md) — Three-track architecture, MCP tool inventory, and isolation boundaries.
- [LICENSE](LICENSE) — MIT License.

---

<a id="简体中文"></a>

## 简体中文

**0.6.0 Native Worker** 通过显式 opt-in 提供单工作区受管回环 Streamable HTTP。普通 Jobs 继续作为默认后端。启用、维护交接、E2 停机、授权归档恢复和人工回退见 [运维命令](COMMANDS.md#32-执行后端与-native-worker-运维)。Native Tailscale Serve 和 Funnel 已在原生 ARM64 / systemd 245 上通过隔离端到端验收，正式部署须另行审批。OpenAI Secure MCP Tunnel 和 Gemini OAuth 不在本版支持范围内。详见 [0.6.0 发布说明](RELEASE_NOTES.md)。


**LocalBridge Linux / RK3588** 是面向 Linux `aarch64`（RK3588）与 `x86_64` 的工作区级 MCP（Model Context Protocol）网桥。它让你通过受控的 HTTPS 入口，将指定项目目录、有界 Linux 观察/构建能力以及隔离的 RK3588 硬件测试安全地接入 ChatGPT、Arena 等远程 AI 助手。

### 三大核心方向

| 方向 | 核心能力 | 默认状态 |
|---|---|---|
| **1. 基础 Coding MCP** | 列目录、glob/正则搜索、按行分页读取（带整文件 SHA-256 版本）、版本校验写入与补丁、只读 Git（`status`/`diff`）、`bubblewrap` 沙箱命令与异步作业/有界归档、只读 Skills、可选 X11 + AT-SPI 桌面控制 | 按工作区启用（默认 `write`/`commands` 开，`shell`/`desktop` 关） |
| **2. 通用 Linux MCP** | 有界宿主观察（`list_capabilities`、`inspect_environment`）、白名单 systemd unit 状态与当前启动日志（`query_diagnostics`）、断网沙箱构建 Profile（`run_build`，含 ELF 与 `receipt.json` 校验） | **默认关闭**（仅私有 v2 工作区显式配置；公网入口不注册） |
| **3. Embedded Linux / RK3588 MCP** | 一体化 `run_hardware_test`，覆盖 V4L2（`/dev/video*`）、RKNN（`/dev/dri/renderD*`）与 RGA（`/dev/rga`），含 sysfs/TOCTOU/释放确认、锁组冻结及能力验证状态（`not_tested` / `verified` / `expired`） | **默认关闭**（需私有 v2 工作区 + 显式设置 `LOCALBRIDGE_RK3588_HARDWARE=1`；fail-closed） |

命令执行默认采用进程内**普通 Jobs**（`commandPersistence=memory`）；隔离 Worker 后端处于**实验阶段且严格 opt-in**（`LOCALBRIDGE_WORKER_BACKEND=1`）。

### 运行环境要求

- **系统与架构**：Linux `aarch64`（已在 RK3588 / Ubuntu 20.04.6 LTS 实测）或 `x86_64`（Coding 与通用 Linux 方向）。
- **Node.js**：**>= 24**（运行 `node --version` 确认）。
- **沙箱工具**：`bubblewrap`（`bwrap`），沙箱命令（`shell=false`）与 `run_build` 必需。
- **公网隧道（按需）**：Tailscale Funnel（固定 `*.ts.net` 域名，推荐）或 `cloudflared`（临时 / 固定域名隧道）。
- **桌面控制（可选）**：X11 图形会话 + 系统 `python3`、`python3-gi`、`gir1.2-atspi-2.0`、`gir1.2-gtk-3.0`。

### 新手快速上手（Quick Start）

> 更详细的权限说明、Tailscale 私有守护进程启动与排障，请查阅 [BEGINNER_GUIDE.md](BEGINNER_GUIDE.md)。

**第 1 步：克隆仓库并安装依赖**

```bash
git clone https://github.com/AlisonNi/Linux-MCP-Bridge.git
cd Linux-MCP-Bridge
node --version          # 需 >= v24
command -v bwrap        # 如缺失可执行：sudo apt install bubblewrap
npm ci --omit=dev
```

**第 2 步：注册你要授权的项目目录（工作区）**

选择一个具体项目目录（必须用绝对路径，不能选 `$HOME` 或 `/`）：

```bash
# 首次使用：初始化配置并添加第一个工作区
./scripts/lb init /abs/path/to/your/project my-project

# 后续追加更多项目（路径在前，名称在后）
./scripts/lb add /abs/path/to/another/project project-2

# 查看已登记的工作区 ID 与权限
./scripts/lb list
```

**第 3 步：启动服务**

- **仅本机启动**（只监听 `127.0.0.1:6793`，不开放公网）：
  ```bash
  ./scripts/lb start
  ./scripts/lb status
  ```
- **临时公网 HTTPS 启动**（供 ChatGPT 网页版 / Arena 远程连接；所有公网模式均需交互键入 `PUBLIC`，`--public`/`--funnel` 为 1–72 小时自动停止，`--named` 默认 `0` 即持续运行直至手动 `stop`/`panic`）：
  ```bash
  # 方式 A：Cloudflare 临时隧道（2 小时，免域名）
  ./scripts/lb start --public 2

  # 方式 B：Tailscale Funnel（固定 *.ts.net 域名，需先启动私有 tailscaled，见 BEGINNER_GUIDE.md）
  LB_TAILSCALE=/path/to/tailscale \
  LB_TAILSCALE_SOCKET=$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock \
  ./scripts/lb start --funnel 2
  ```

**第 4 步：获取地址并接入 ChatGPT / Arena**

```bash
# <WORKSPACE_ID> 为 ./scripts/lb list 中显示的 UUID
./scripts/lb show-url <WORKSPACE_ID>
```

1. 复制输出的完整 HTTPS URL（形如 `https://.../mcp/<64位随机token>`）。
2. 在 ChatGPT / Arena 中打开「添加自定义 MCP 服务器」，粘贴完整 URL，Authentication 选择 **No authentication（无需身份验证）**。
3. **切勿**在浏览器直接打开该 URL（会返回 `INITIALIZE_REQUIRED`），也**切勿**将 token 发进聊天内容。

**第 5 步：用完关闭服务**

```bash
./scripts/lb stop    # 正常停止服务与公网隧道
./scripts/lb panic   # 紧急停止：立即切断隧道并终止所有运行中的命令
```

> **常见提示**：若公网启动报 `PUBLIC_UNTRUSTED_PATH`，请对运行脚本移除组/他写权限（`chmod go-w src/*.cjs scripts/*.cjs scripts/*.py`）并确认工作区目录权限为 `0700`。

### Native Worker 与 Tailscale HTTPS 快速上手

普通 Bridge 默认使用 Ordinary Jobs，提供项目文件、沙箱命令、Linux 观察与可选 RK3588 工具。Native Worker 是单工作区显式 opt-in，由用户级 systemd 管理 Worker、Controller 和 Guard。Filesystem Trust Policy 提供 Private、Group Read 和 Trusted Group，后两种共享模式关闭命令执行。Native HTTPS Ingress 使用 Serve 提供 Tailnet 私有接入，或在独立授权下使用 Funnel 提供稳定的公网 Tailscale HTTPS 域名。

先按[新手指南](BEGINNER_GUIDE.md#6-native-worker-与-tailscale-https-入口)准备独立配置、短入口目录和专用 daemon。以下变量均为占位参数。Serve 取 `TRANSPORT=serve`，获批公网联调时取 `TRANSPORT=funnel`。命令使用实测的 `8443`，Funnel 如选用 `443` 须同时传入 `--allow-port-443`。

```bash
./scripts/lb native-build-transport "$TRANSPORT_DIR"
./scripts/lb native-check --workspace "$WORKSPACE_ID" --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --transport-dir "$TRANSPORT_DIR"
# 在前台启动，等待 ready
./scripts/lb native-start --workspace "$WORKSPACE_ID" --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --transport-dir "$TRANSPORT_DIR" --duration-ms 900000 --ack I_UNDERSTAND_NATIVE_ENTRY_OPT_IN
# 另一个前台终端
./scripts/lb native-https-ingress --workspace "$WORKSPACE_ID" --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --transport "$TRANSPORT" --https-port 8443 --tailscale "$TAILSCALE_BIN" --socket "$TAILSCALE_SOCKET" --max-duration-ms 900000 --ack I_UNDERSTAND_ISOLATED_NATIVE_HTTPS_INGRESS
./scripts/lb native-https-status --entry-dir "$ENTRY_DIR"
# HTTPS_ORIGIN 取状态返回的 origin。完整 URL 仅在私有终端查看
./scripts/lb native-url --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --origin "$HTTPS_ORIGIN"
./scripts/lb native-handoff --entry-dir "$ENTRY_DIR"
./scripts/lb native-https-stop --entry-dir "$ENTRY_DIR"
# 独立客户端确认撤路后再停 Worker
./scripts/lb native-stop --entry-dir "$ENTRY_DIR"
./scripts/lb native-evidence --entry-dir "$ENTRY_DIR" --config "$CONFIG_PATH"
# 关闭回执与终态清理验证通过后，可启动只读归档
./scripts/lb native-archive-mcp --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --duration-ms 900000 --ack I_UNDERSTAND_NATIVE_ENTRY_OPT_IN
```

Handoff 后用原 HTTPS origin 和工作区授权建立新 MCP 会话，按原 `jobId` 查询。需要远程归档时，可在专用 daemon 回到空闲状态后用同一 Ingress 命令加 `--archive-mode`。先撤归档路由并从独立客户端复核，再停止归档 MCP。

| 环境 | 验收范围 |
| --- | --- |
| 原生 ARM64 / systemd 245 | Private、Group Read、Trusted Group 隔离。独立 Private 工作区完成跨设备 Tailnet Serve 和非 Tailnet 公网 Funnel，公网验收 11/11。 |
| systemd 255.4 | 已验证 Worker unit 属性兼容，全生命周期待原生硬件或 KVM 复验。 |

归档 MCP 与归档路由各自计算租期。路由标示截止可能稍晚，后端退出后由后台健康检查撤路，属于已知 P3 运维项。[验收细节](RELEASE_NOTES.md#验收范围与已知边界)

### 安全边界

- **默认回环监听**：仅绑定 `127.0.0.1:6793`，拒绝携带 `Origin` 头的浏览器直连请求。
- **工作区级隔离**：每个工作区拥有独立 64 位十六进制 token 与细粒度开关（`enabled`、`write`、`commands`、`shell`、`desktop`），MCP 工具无法修改权限。
- **默认关闭与失败关闭**：`bubblewrap` 沙箱将宿主系统只读挂载、用空 `--tmpfs` 遮蔽凭据目录（`~/.ssh`、`~/.gnupg` 等）并为每条命令分配私有 `/tmp`；Linux 观察、构建与 RK3588 硬件测试默认关闭且不暴露于公网入口；审计日志仅记录元数据，不保存 token、文件正文或命令输出。

### 文档导航

- [BEGINNER_GUIDE.md](BEGINNER_GUIDE.md) — 新手完整使用指南、公网隧道配置与排障速查。
- [COMMANDS.md](COMMANDS.md) — `scripts/lb` 命令大全、私有 v2 `workspaces.json` 扩展配置与 opt-in 环境变量。
- [ARCHITECTURE.md](ARCHITECTURE.md) — 三大方向架构设计、MCP 工具清单与安全隔离模型。
- [LICENSE](LICENSE) — MIT 开源许可协议。
