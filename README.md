# LocalBridge Linux / RK3588

> **开发版（development / reference implementation）**：在 Linux aarch64 开发板（RK3588）上，把指定的项目目录以 MCP（Model Context Protocol）方式安全地暴露给远程 AI 编码助手。覆盖**基础 Coding MCP**、**通用 Linux 观察/诊断/构建 MCP** 与 **Embedded Linux（RK3588）硬件测试 MCP** 三大基础方向；所有扩展能力默认关闭，默认普通 Jobs（实验性 Worker 仅显式 opt-in）。

**English abstract:** A workspace-scoped MCP bridge for Linux aarch64 (RK3588) covering three foundational tracks: (1) Coding MCP (file search, paged reads, version-checked writes/patches, read-only Git, sandboxed command execution, optional X11 + AT-SPI desktop control), (2) General Linux MCP (opt-in bounded host observation, restricted systemd unit status/journal diagnostics, and sandboxed build profiles with ELF/receipt verification), and (3) Embedded Linux / RK3588 MCP (opt-in isolated V4L2/RKNN/RGA hardware test boundary, unified capability discovery, and fail-closed hardware adapter opt-in). Serves a per-workspace token-authenticated Streamable HTTP MCP endpoint on `127.0.0.1:6793` with optional Cloudflare Tunnel or Tailscale Funnel transport. Default execution uses ordinary Jobs; experimental Worker backend and RK3588 hardware adapters are strictly opt-in and off by default.

---

## 这是什么

LocalBridge 是一个**工作区级**的 MCP 网桥服务：

- 每个「工作区」就是一个被授权给 AI 助手访问的项目文件夹。
- 每个工作区有独立的随机令牌（token），令牌直接写在连接 URL 路径里，即 `/mcp/<token>`，它本身就是 bearer 凭据。
- 同一服务进程可同时承载多个工作区，各用自己的令牌与权限。
- 默认只监听本机 `127.0.0.1:6793`；需要远程接入时再按需启用公网隧道，并设定公开期限。

它不是通用 root shell，也不是 Windows 版 LocalBridge 的 1:1 移植；目标是提供**可搜索、可分页、可局部提交、有权限边界、可审计、可急停**的远程 Coding MCP。

---

## 平台要求

| 项目 | 要求 |
|---|---|
| 架构 / 系统 | Linux `aarch64`（已在 RK3588 / Ubuntu 20.04.6 LTS / GNOME X11 验证） |
| Node.js | **≥ 24**（开发用 v24.21.0 linux-arm64 验证）；依赖 Express、`@modelcontextprotocol/sdk`、Zod |
| 命令环境 | `commands` 控制执行；`shell=false` 强制 bubblewrap 沙箱，`shell=true` 直接运行宿主 Bash |
| 桌面控制 | 系统 `python3` + `python3-gi` + `gir1.2-atspi-2.0` + `gir1.2-gtk-3.0`，X11 会话且 X 服务器有 XTEST 扩展（不能用 conda 的 python） |
| 公网隧道 | 可选 `cloudflared`（Quick / Named Tunnel）或 Tailscale CLI + 私有 `tailscaled`（Funnel） |

---

## 功能概览

**工作区与连接**

- 一个服务最多承载 24 个工作区、24 个并发 MCP 会话；会话满时回收最久空闲者。
- 每工作区独立令牌与权限：`enabled / write / commands / shell / desktop`。
- 令牌用定时安全比较匹配；`rotate` 可立即作废旧地址。
- 传输为 Streamable HTTP（JSON 响应），令牌在 URL 路径中，不需要 `Authorization` 头；带 `Origin` 头的浏览器请求一律拒绝。

**Coding 工具集**

- glob 查找、受限全文/正则搜索（遵守 `.gitignore`）、按行分页读取（`startLine` / `endLine`，受 `maxBytes` 有界；返回行号、总行数、SHA-256 版本与行尾信息，保留 UTF-8 BOM）。
- 版本校验的整文件写入与精确文本补丁（已有文件需最新 `expectedVersion`，新文件用 `new`），支持 `createParents`、dry run 与冲突诊断。
- Git 只读 `status` / `diff`；不提供专用删除/重命名工具，也不提供 Git 写工具。
- 严格参数校验（拒绝未知字段）、结构化错误契约（领域错误码、恢复建议、`requestId`）、工具注解 `readOnlyHint` / `openWorldHint`。

**命令执行**

- `run_command` 默认异步返回 `jobId`；`waitMs` 最多等待 10 秒，命令超时上限 600 秒，支持进程组取消。
- 结果返回合流输出开头、stdout/stderr 尾部与截断标志；作业按**工作区归属**，不随 MCP 会话结束而终止，重连后可用 `get_command_output` / `list_commands` / `cancel_command` 接续。
- 沙箱模式（`shell=false`）用 bubblewrap 将系统目录只读、仅工作区与私有 `/tmp` 可写，并隐藏常见凭据目录；缺失 bubblewrap 时拒绝执行。宿主模式（`shell=true`）由本机 `set-shell ID on` 显式选择，具备服务账号的文件权限。

**命令结果归档**

- 已确认结果可跨服务重启查询，日志支持按 UTF-8 字节偏移分页取中段。
- 归档目录 `700`、文件 `600`，保留 24 小时、总量 64 MiB、单作业 8 MiB。
- 只保存已确认结果：不保存命令文本与环境、不自动重跑、不提供进程保活；运行中的作业在服务重启后不会恢复。

**单工程限时 Coding 窗口**

- `lb coding-check / coding-start / coding-status / coding-url / coding-stop`：复用现有受管 Funnel 窗口，为**单个工程**提供只读预检、绝对截止、显式 `PUBLIC` 确认、独立取址与收尾。
- `coding-check` 只生成可复查范围、摘要、启动命令与通用 Agent 提示词，不授权、不公开；`coding-start` 在确认前后重新预检。
- 窗口最长 30 分钟，不自动恢复 daemon、不安装常驻服务、不续期；`coding-url` 在窗口结束后拒绝取址，也不回退到普通业务地址。

**远程接入**

- Cloudflare Quick Tunnel（地址随机变化）、Named Tunnel（固定 HTTPS）与 Tailscale Funnel（固定 `*.ts.net` 主机名）三种模式。
- 公网启动前执行路径/权限预检并需键入 `PUBLIC` 确认；公开期限 1–72 小时（默认 12），到期服务自动停止；`panic` 可立即全断。

**通用 Linux 观察、诊断与构建（默认关闭，仅私有 v2 工作区显式启用）**

- **只读观察与受限诊断**：在私有 v2 工作区配置 `linuxObservation` 后启用 `list_capabilities`、`inspect_environment`、`query_diagnostics`，提供有界系统快照以及白名单 unit 的状态与当前启动日志（正文默认关闭，公网与 Worker 路径不注册）。
- **构建 Profile 与产物身份**：在私有 v2 工作区配置 `buildProfiles` 后启用 `run_build`（独立于 Bash），在断网 `bubblewrap` 沙箱中执行 `configure`/`build`/`test`，输出带源码/Profile 摘要与 ELF 架构校验的 `receipt.json`，复用 `get_command_output` / `list_commands` / `cancel_command`。

**Embedded Linux / RK3588 硬件测试边界（默认关闭，显式 opt-in）**

- **一体化 `run_hardware_test`**：在私有 v2 工作区配置 `hardwareTests` 后启用 `run_hardware_test`，统一调度 V4L2、RKNN、RGA 逻辑设备与场景授权，复用 `hw-*` 作业查询/取消及锁组互斥/未确认清理冻结（`DEVICE_QUARANTINED`）。
- **统一能力发现**：`list_capabilities` 与 `workspace_info` 区分 `support`、`access` 与实时 `verification`（`not_tested` / `verified` / `expired`）。
- **Fail-closed 硬件适配器开关**：默认不挂载真实硬件适配器（调用返回 `HARDWARE_ADAPTER_UNAVAILABLE`）；仅在非公网、非 Worker 路径下显式设置 `LOCALBRIDGE_RK3588_HARDWARE=1` 与 `LOCALBRIDGE_RK3588_HARDWARE_ACK=I_UNDERSTAND_RK3588_HARDWARE_ACCESS` 才启用受控适配器接线，详见 [docs/COMMANDS.md](docs/COMMANDS.md)。

**桌面控制（可选）**

- X11 截图/键鼠（任意顶层窗口）＋ AT-SPI 控件树/动作（GTK 应用），共 17 个工具。
- 锁屏保护、系统快捷键拦截、系统界面不可控、独占租约防止多会话抢同一窗口。

**Skills 指引（只读）**

- `list_skills` / `get_skill` 发现并读取安装在全局（`$XDG_DATA_HOME/localbridge-linux/skills`）或工作区 `.skills/` 的指引文件夹（`SKILL.md` + YAML frontmatter）。
- Skills 是给 Agent 跟随的操作手册，**不是可调用工具**；只读、不执行、不安装、不修改。

**Agent 协作与运维**

- `accessWindow` 在连接、工作区与命令响应中报告已知最早截止和剩余秒数；不足五分钟提示先保存计划、已确认结果与原 `jobId`。没有截止信息时明确返回 unknown/null；只提示，不续期、不改命令超时或停止规则。
- 审计日志只记录工具名、结果、工作区 id、耗时等元数据，不记录命令文本、文件正文、输出或令牌。
- 本机管理 CLI `scripts/lb` 负责配置与启停；MCP 不提供权限修改工具。`scripts/arena-mcp.py` 是可选的纯标准库 Python MCP 客户端，供 Agent Bash 环境使用。

---

## 架构概览

```
MCP 客户端（ChatGPT / Arena / 任意支持 Streamable HTTP 的客户端）
   │  URL: http(s)://host/mcp/<workspace-token>
   ▼
LocalBridge 服务（Node.js，默认仅 127.0.0.1:6793）
   ├─ 令牌路由：/mcp/:token → 匹配唯一工作区（404 若不匹配）
   ├─ 每工作区权限：enabled / write / commands / shell / desktop
   ├─ 会话：每连接一个 McpServer 实例，最多 24 个（满时回收最久空闲会话）；
   │         命令按工作区归属、桌面租约按会话归属
   ├─ 文件能力：路径防越界、SHA-256 读取版本、写入授权、Git 只读、Skills 只读
   ├─ 命令任务：进程内 Jobs + bubblewrap 沙箱（非完整安全边界）+ 有界结果归档
   ├─ 桌面后端：X11（截图/键鼠）+ AT-SPI（控件树/动作），系统 python3 辅助进程
   └─ 公网传输：Cloudflare Quick / Named Tunnel 或 Tailscale Funnel（限时）
```

服务基于 Express + `@modelcontextprotocol/sdk` 的 `StreamableHTTPServerTransport`（`enableJsonResponse`），无图形界面、可无头运行。管理 CLI 通过 systemd **用户服务**封装，服务文件刻意不带 `[Install]` 段，不会开机自启。

---

## 工具清单

工具随工作区权限在会话建立时动态注册：

### 基础 / Coding（始终可用，共 12 项）

| 工具 | 说明 |
|---|---|
| `connection_info` | 连接/会话恢复信息；提示副作用操作不要盲目重放 |
| `workspace_info` | 当前工作区身份与权限（read/write/shell/desktop/git） |
| `list_directory` | 安全目录列表（分页、size/mtime、排除保护路径与链接） |
| `find_files` | 受限 glob 查找（排除 `node_modules`、构建产物、凭据目录） |
| `search_files` | 受限文本搜索（默认字面量，`isRegex` 时为限时正则，遵守 `.gitignore`） |
| `read_file` | UTF-8 分页读取，返回行号、总行数、SHA-256 版本与 lineEnding |
| `write_file` | 版本校验的整文件替换（已有文件需最新 `expectedVersion`，新文件用 `new`），可选 createParents |
| `apply_patch` | 版本校验的精确文本补丁（每处 oldText 必须唯一，支持 dry run），失败提供 hunk/匹配数/候选行 |
| `git_status` | 工作区内只读 Git 状态（不拼 shell） |
| `git_diff` | 工作区内只读、受限 Git diff；diffEmpty/旧 clean 仅表示本次 diff 为空 |
| `list_skills` | 发现已安装的 Skills 指引文件夹，返回 name/title/description/目录/SKILL.md 路径；只读，不执行 |
| `get_skill` | 读取某个 Skill 文件夹内的文件（默认 `SKILL.md`，支持引用文件），只读、防路径穿越、1 MiB 上限 |

### 命令（仅 `commands=true` 工作区注册，共 4 项）

| 工具 | 说明 |
|---|---|
| `run_command` | 按本机沙箱/宿主策略启动 Bash，默认异步，waitMs 可等待完成；返回 jobId/执行模式/完整状态；命令跨会话存活 |
| `get_command_output` | 查询或长轮询状态，返回合流开头/尾部、stdout/stderr 尾部与截断标志；归档启用时可用 logOffset 分页 |
| `cancel_command` | SIGTERM 后兜底 SIGKILL 终止进程组 |
| `list_commands` | 列出本工作区的命令任务（运行中在前），用于重连/会话重置后恢复 jobId |

### 桌面（仅 `desktop=true` 工作区注册，共 17 项）

`desktop_list_windows`、`desktop_acquire`、`desktop_release`、`uia_dump_tree`、`uia_find_elements`、`uia_invoke`、`uia_set_value`、`uia_read_text`、`uia_focus`、`desktop_screenshot`、`desktop_wait_window`、`desktop_move`、`desktop_click`、`desktop_drag`、`desktop_scroll`、`desktop_type_text`、`desktop_press_keys`。

> 全部开启时共 **33 项**工具（基础 12 + 命令 4 + 桌面 17）。工具的权限在会话建立时确定，修改权限后客户端需重新 `initialize`。

---

## 安装

```bash
# 1) 准备 Node.js ≥ 24（arm64），并将其加入 PATH
export PATH="$HOME/.local/opt/node-v24.21.0-linux-arm64/bin:$PATH"
node -v   # 期望 v24.x

# 2) 获取项目并安装依赖（不要复制 Windows 二进制 / node_modules）
cd LocalBridge-Linux-RK3588
npm ci --ignore-scripts --no-audit --no-fund

# 3) 运行语法检查与自动化测试
npm run check
npm test
```

- 桌面控制依赖系统 `python3` 与 `gir1.2-atspi-2.0` / `gir1.2-gtk-3.0`，见 `docs/DESKTOP.md`。
- 沙箱模式依赖 `bubblewrap`；缺失时拒绝执行。宿主 Bash 必须由本机 `set-shell ID on` 显式选择。

---

## 快速开始（本机 loopback）

所有管理命令都在**板子本机**执行，项目目录下用 `scripts/lb`。

### 1. 初始化工作区

```bash
scripts/lb init /absolute/path/to/project "我的项目"
```

- 必须使用**绝对路径**，且不能是磁盘根或 HOME 本身。
- 配置写入 `~/.config/localbridge-linux/workspaces.json`（权限 600，不在项目目录内）。
- 新建**非公网**工作区默认：`enabled=true`、`write=true`、`commands=true`、`shell=false`（沙箱）、`desktop=false`。已存在的工作区保持原设置。

### 2. 启动服务（仅本机）

```bash
scripts/lb start
scripts/lb status      # 确认 state: running
```

### 3. 取得连接地址（含令牌，注意保密）

```bash
scripts/lb url
```

输出形如 `我的项目 [<id>]: http://127.0.0.1:6793/mcp/<token>`。**这就是 bearer 凭据，不要截图、不要贴进聊天或仓库。**

### 4. 在 MCP 客户端中连接

- 传输方式：**Streamable HTTP**。
- 地址：上一步输出的完整 `http://127.0.0.1:6793/mcp/<token>`（公网见下一节）。
- 令牌在 URL 路径里，不需要单独的 `Authorization` 头。
- 本机客户端（与板子同一台机器，或通过 SSH 端口转发到本机）可直接用上面的 loopback 地址。

---

## 远程访问

### 三种公网模式

| 模式 | 命令 | 入口 | 前置条件 |
|---|---|---|---|
| Quick Tunnel | `scripts/lb start --public 2` | `https://<随机域名>/mcp/<token>` | 有 `cloudflared`；输入 `PUBLIC` 确认 |
| Named Tunnel | `scripts/lb start --named 4` | 固定 HTTPS | `LB_PUBLIC_BASE`、`LB_NAMED_CONFIG`、`LB_TUNNEL_NAME` + `cloudflared` |
| Tailscale Funnel | `scripts/lb start --funnel 4` | 固定 `https://<host>.ts.net/mcp/<token>` | 私有 `tailscaled` 已就绪、`LB_TAILSCALE`、`LB_TAILSCALE_SOCKET` |

```bash
# 临时公开 2 小时；参数范围 1–72（默认 12），需手动输入 PUBLIC 确认
scripts/lb start --public 2
scripts/lb url          # 此时输出 https://<隧道域名>/mcp/<token>

# Funnel 需先在当前终端指定私有 CLI 与 socket，并做只读预检
export LB_TAILSCALE=/abs/path/to/tailscale
export LB_TAILSCALE_SOCKET=/abs/path/to/tailscaled.sock
scripts/lb funnel-check
scripts/lb start --funnel 4
```

- 所有已启用工作区同时对外，各用自己的令牌与本地权限（含 write/shell/desktop）。
- 到时服务**自动停止**；Quick Tunnel 地址每次重连都会变，旧地址立即失效，需在客户端更新。Named 与 Funnel 为固定入口，但不会自动延长公开期限。`--named 0` 表示不设到期（直到手动停止）。
- 公网模式前置检查：每个已启用工作区根目录必须是 `700`，运行时代码/依赖/node 必须在 HOME 下且不可被组或其他用户写，否则拒绝启动。
- Funnel 模式停止后请查看 `status` 中 `public cleanup` 是否为 `verified`；详细步骤与故障排查见 `BEGINNER_GUIDE.md` 与 `docs/BRIDGE_SERVICE.md`。

### 多工作区 / 多链接

- **一条隧道、每工作区一个链接（推荐）**：`scripts/lb start --public` 开一条隧道，服务承载所有已启用工作区；`scripts/lb url` 为每个工作区打印独立 `https://<host>/mcp/<token>`，天然指向不同工作区。
- **分端口真·多开**：用 `scripts/public-session.sh`，或通过 `LOCALBRIDGE_CONFIG_PATH` / `LOCALBRIDGE_PORT` / `LOCALBRIDGE_STATUS_PATH` 各起独立实例（见 `BEGINNER_GUIDE.md`）。

### 单工程限时 Coding 窗口

复用已就绪的受管 Funnel 依赖，为**单个工程**开启最长 30 分钟的限定 Coding 窗口（只读预检 → 受限写入与沙箱命令，`shell/desktop=false`）：

```bash
# 0) 事先准备（在私有终端）
export LB_TAILSCALE=/abs/path/to/tailscale
export LB_TAILSCALE_SOCKET=/abs/path/to/tailscaled.sock
ORIGIN=https://your-host.ts.net
ROOT=/abs/project

# 1) 只读预检：输出可复查范围、绝对截止、reviewDigest、startCommand 与通用 Agent 提示词
scripts/lb coding-check --root "$ROOT" --origin "$ORIGIN" --minutes 30

# 2) 填入上一步输出的 until 与 reviewDigest 后启动；需输入 PUBLIC，确认前后会重新预检
UNTIL="替换为上一步的 until（UTC ISO 时间）"
REVIEW_DIGEST="替换为上一步的 reviewDigest（64 位十六进制）"
scripts/lb coding-start --root "$ROOT" --origin "$ORIGIN" \
  --until "$UNTIL" --expect-review "$REVIEW_DIGEST"

# 3) 在另一私人终端查询与取址，收尾时关闭窗口
scripts/lb coding-status
scripts/lb coding-url
scripts/lb coding-stop
```

- `--minutes` 范围 2–30（默认 30），也可直接给 `--until` 绝对截止；两者不能同时用。
- 依赖私有 `tailscaled` 已由既有维护流程启动并核验归属；这些命令不会启动或修复 daemon、不会安装常驻服务、不会续期。
- `coding-url` 只取本次已核验的 Coding 入口，窗口结束后报 `URL_NOT_READY`，不回退普通业务地址。任务接续依赖 `PROJECT_PLAN.md` 与原 `jobId`，不自动重放。
- 完整流程与 Agent 提示词见 `BEGINNER_GUIDE.md` 与 `docs/CHATGPT_ARENA_MCP.md`。

---

## 工作区与权限管理

```bash
scripts/lb list                       # 列出工作区（不显示令牌）
scripts/lb unreachable                # 列出 root 不可达的工作区（不显示令牌）
scripts/lb add /abs/dir "名字"        # 追加工作区（最多 24 个）
scripts/lb remove ID                  # 删除工作区（不会删文件夹；最后一个只能 disable）
scripts/lb set-write  ID on|off       # 文件写权限
scripts/lb set-commands ID on|off     # 命令总开关
scripts/lb set-shell  ID on|off       # on=宿主 Bash；off=强制沙箱
scripts/lb set-desktop ID on|off      # 桌面控制
scripts/lb enable ID / disable ID     # 启用 / 停用
scripts/lb rotate ID                  # 立即作废旧地址，生成新令牌
scripts/lb stop                       # 正常停止
scripts/lb panic                      # 急停：关隧道、断会话、杀命令、停服务
scripts/lb logs 50                    # 查看最近 50 行日志
```

> 权限改动由看门狗按约 3 秒周期重新校验；已连上的会话需重新 `initialize` 才能看到工具集变化，模式切换后也应刷新客户端元数据。配置 CLI 只在本机可用，不注册为 MCP 工具。

其他只读预检与核查命令：`scripts/lb tailscale-check`、`funnel-check`、`named-check`、`worker-plan`、`worker-guard-plan`。其中 `worker-plan` / `worker-guard-plan` 只输出本机部署评审与绑定快照，**不执行任何服务动作**，也不代表命令保活能力已交付。

---

## 安全模型（务必阅读）

1. **默认仅本机**：服务只绑定 `127.0.0.1`，不靠在 SSH 端执行 `show-url` 就声称公网可达。
2. **令牌即凭据**：连接在 URL 路径里的 64 位十六进制令牌。泄露等同交出该工作区访问权；用 `rotate` 撤销。
3. **权限按工作区、按工具**：读默认开放；写、命令、桌面分别授权；宿主 Bash 具有服务用户文件权限，不能以此宣称工作区强隔离。
4. **命令不是沙箱的安全边界**：bubblewrap 让系统目录只读、仅工作区与 `/tmp` 可写，但仍共享内核与网络；沙箱缺失时拒绝执行，只有本机选择 `shell=true` 才直接运行宿主 Bash。
5. **审计不记录敏感内容**：仅记录工具名、结果、工作区 id、耗时；不记录命令文本、输出、文件正文或令牌。日志在用户状态目录，不落项目内。
6. **桌面防护**：锁屏时截图/键鼠/切前台返回 `SCREEN_LOCKED`；`META`/`CTRL+ALT+…`/`ALT+TAB` 等系统快捷键被拒（`HOTKEY_BLOCKED`）；gnome-shell 等系统界面不可控；独占租约防止多会话抢同一窗口。
7. **公网限时、可撤销**：`--public` / `--funnel` 有时限，到期自动停；`panic` 立即全断。
8. **开机不自动启动**：systemd 用户服务文件故意无 `[Install]` 段；重启板子后需手动 `scripts/lb start`。

---

## 已知限制

- **浏览器直连会被拒**：服务端对带 `Origin` 头的请求一律返回 `403 BROWSER_ORIGIN_DENIED`（`src/server.cjs`）。从浏览器上下文发起的 MCP 连接会被拒绝；请使用服务端/代理侧连接，或不发 `Origin` 头的 MCP 客户端。
- **无 OAuth**：本项目用 token-in-path 认证，没有 OAuth 2.0 发现端点；要求 OAuth 握手的客户端无法连接。
- **仅 loopback 默认**：不开隧道时，只有本机或经 SSH 端口转发可达。
- **命令不跨服务重启续跑**：进程内 Jobs 可跨 MCP 会话查询，但服务停止会结束运行中的作业；归档只保留已确认结果。`processSurvivesRestart=false`、`automaticReplay=false`。
- **正式保活与常驻未交付**：跨 MCP 重启的命令保活、原生 systemd 启动驱动、自动守卫、日常常驻/最后登录存活与自动任务调度均未接入生产入口；`src/worker-*.cjs` 系列仅为本机原型与只读评审代码。
- **桌面与硬件边界**：当前目标为 X11，不声称 Wayland 支持；不提供设备/NPU 观测或管理、内置 SSH 连接管理、独立执行账号或严格跨项目读取隔离。
- **路径保护有边界**：文件工具的越界/符号链接/凭据目录限制对**已授权 shell** 无效；shell 可访问工作区之外的用户文件。
- **公网写/命令无逐次本机确认**：目前按工作区权限一次性授权，尚无每次调用的本机确认机制。
- **沙箱模式不自动降级**：bubblewrap 缺失时拒绝；远程 `allowUnsandboxed` 被忽略。
- **外部存储路径失效**：工作区 root 不可达（例如 TF 卡未挂载）时，该条目会被隔离而不拖垮其余工作区或本机 CLI；`scripts/lb list` 标记 `UNREACHABLE-ROOT`，`scripts/lb status` / `scripts/lb unreachable` 给出修复提示。所有已启用工作区都不可达时服务拒绝启动；公网启动在任何已启用条目不可达时直接拒绝。恢复原路径或在本机用 `scripts/lb remove ID` 移除条目，不要用空目录顶替已启用的工作区。
- **固定入口与保活分别管理**：Named Tunnel / Funnel 提供固定地址，但不会自动延长公开期限，也不会让命令跨服务重启继续。

---

## 验证

```bash
npm run check     # 全部源码语法检查 + scripts/lb 的 bash -n
npm test          # node --test test/*.test.cjs
# 开发板建议串行、降低优先级运行：
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
npm run temp:clean  # 只读盘点测试临时目录残留（默认 --plan）
```

测试覆盖文件/搜索/Git/Skills、会话/权限、命令/沙箱/归档、桌面、隧道/Funnel/Coding 等模块。最近一次全量回归结果、私有证据与开发进度记录在 `PROJECT_PLAN.md`，本文件只保留使用者需要执行的命令。

---

## 项目结构

```
LocalBridge-Linux-RK3588/
  src/                    # 服务与模块
    server.cjs            # MCP 服务端、工具注册、会话与公网/Coding 窗口守卫
    bridge.cjs            # 长驻服务入口、状态文件、公开期限与停止/panic
    config.cjs / setup.cjs# 工作区配置加载、严格权限校验、本机配置 CLI 后端
    files.cjs / search.cjs / git.cjs / skills.cjs   # 文件、搜索、Git 只读、Skills 只读
    jobs.cjs / job-archive.cjs / command-policy.cjs # 命令任务、结果归档、执行策略
    agent.cjs / tool-schemas.cjs / tool-calls.cjs   # Agent 指令、工具 schema、参数校验
    access-window.cjs / build-info.cjs / audit.cjs  # 截止提示、构建指纹、审计
    desktop.cjs / atspi_helper.py                  # X11 + AT-SPI 桌面后端
    tunnel.cjs / funnel.cjs / tailscale.cjs / public.cjs  # 公网传输与预检
    worker-*.cjs          # 仅本机原型/替身：命令保活研发，未接入生产入口
    device.cjs / tasks.cjs / execution.cjs        # 未注册的草案模块
  scripts/lb              # 本机管理 CLI（systemd 用户服务封装）
  scripts/*.cjs / *.py / *.sh                   # 预检、验收、Coding 窗口与辅助客户端
  test/                   # node:test 自动化回归与替身 fixtures
  docs/                   # 使用与专题文档（见下）
  ARCHITECTURE.md         # 模块映射与首版架构
  BEGINNER_GUIDE.md       # 新手入门：环境、工作区、Funnel、客户端接入与排障
  CONTEXT.md              # 领域术语
  PROJECT_PLAN.md         # 持续状态、开发计划与交接入口
  README.md               # 本文件
```

---

## 文档索引

**入门与客户端接入**

- [新手使用指南](BEGINNER_GUIDE.md) — 环境准备、工作区管理、Funnel 固定入口、ChatGPT/Arena 接入与故障排查
- [ChatGPT / Arena 共用 MCP 与命令权限](docs/CHATGPT_ARENA_MCP.md) — 连接 URL、认证选项、commands/shell 规则与旧配置迁移
- [Arena Max 快速接入](docs/ARENA_QUICKSTART.md) — 直连或经 Bash 客户端调用的操作提示与边界
- [Node 24 安装](docs/NODE24_SETUP.md) — 板上 Node 24 用户目录安装与校验

**服务与能力**

- [后台服务与隧道](docs/BRIDGE_SERVICE.md) — 服务状态、隧道自动重连、多工作区、急停
- [命令与沙箱](docs/COMMANDS.md) — 命令执行、bubblewrap 沙箱与结果归档
- [桌面控制](docs/DESKTOP.md) — X11 + AT-SPI 桌面控制与安全设计
- [工具能力清单](docs/MCP_CAPABILITIES.md) — 能力对照与增强规划

**远程接入与评审资料**

- [远程接入方案](docs/REMOTE_ACCESS_PLAN.md) / [参考桥接对比](docs/REFERENCE_BRIDGES_REVIEW.md)
- [Tailscale Funnel 安全接入与迁移实施方案](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>) — 固定入口的迁移方案与验收门槛
- [短期只读公测](docs/PUBLIC_TRIAL_OFFLINE.md) / [loopback 验收](docs/BOARD_LOOPBACK.md) / [隧道恢复记录](docs/TUNNEL_RECOVERY_2026-10-14.md)
- [远程开发能力评估](docs/REMOTE_DEVELOPMENT_ASSESSMENT.md) / [双报告核查记录](docs/DUAL_AGENT_REVIEW_2026-10-15.md)
- [登记性能诊断](docs/REGISTRATION_PROFILING.md) / [发布检查清单](docs/RELEASE_CHECKLIST.md)

**架构与计划**

- [ARCHITECTURE.md](ARCHITECTURE.md) — 模块映射与首版架构
- [CONTEXT.md](CONTEXT.md) — 领域术语
- [PROJECT_PLAN.md](PROJECT_PLAN.md) — 唯一持续状态入口，含阶段计划、验证证据与未完成事项

---

## 状态与免责声明

- 当前为 **Coding 优先的开发版**；默认生产链路（`scripts/lb` → `src/bridge.cjs` → `src/server.cjs` → 进程内 `Jobs`）功能完整，但正式命令保活、日常常驻部署与长期无人值守尚未交付，远程/公网工作流的进一步验收仍按 `PROJECT_PLAN.md` 推进。
- 不复制 Windows 原版的 UAC/管理员服务，不提供通用 root shell，不声称 Wayland 支持。
- 仅供在**你自己拥有且可信**的开发板上、对**无机密**的测试/项目工作区使用。令牌、URL、会话 ID 切勿写入代码、日志或公开聊天。
