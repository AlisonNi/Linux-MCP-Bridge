# LocalBridge Linux / RK3588

> **开发版（development / reference implementation）**：用于在 Linux aarch64 开发板（RK3588）上，把指定项目目录以 MCP（Model Context Protocol）方式安全地暴露给远程 AI 编码助手。Coding 优先，桌面控制分阶段。

**English abstract:** A workspace-scoped MCP bridge for Linux aarch64 (RK3588). It serves a per-workspace token-authenticated Streamable-HTTP MCP endpoint on `127.0.0.1:6793`, with optional Cloudflare Quick/Named Tunnel or Tailscale Funnel transport. Provides file search / paged read / version-checked write / Git read-only / sandboxed command execution, plus optional X11 + AT-SPI desktop control. Managed Funnel acceptance has passed for synthetic read-only and bounded real-project coding windows; persistent daily deployment remains a separate rollout. Live access-window hints help agents save progress before shutdown. Default bind is loopback; web clients that send an `Origin` header are rejected by design.

---

## 这是什么

LocalBridge 是一个**工作区级**的 MCP 网桥服务：

- 每个"工作区"就是一个被授权给 AI 助手访问的项目文件夹。
- 每个工作区有独立的随机令牌（token），令牌直接写在连接 URL 路径里，即 `.../mcp/<token>`（这是 bearer 凭据）。
- 同一服务进程可以同时承载多个工作区，各用自己的令牌与权限。
- 默认只监听本机 `127.0.0.1:6793`；支持 Cloudflare Quick/Named Tunnel 和 Tailscale Funnel。Quick 地址可能变化；Funnel 已完成同域名重连及受管合成只读验收，业务切换仍单独推进，公开期限仍然生效。

它不是通用 root shell，也不是 Windows 版 LocalBridge 的 1:1 移植；它的设计目标是**可搜索、可分页、可局部提交、有权限边界、可审计、可急停**的远程 Coding MCP。

---

## 平台要求

| 项目 | 要求 |
|---|---|
| 架构 / 系统 | Linux `aarch64`（已在 RK3588 / Ubuntu 20.04.6 LTS / GNOME X11 验证） |
| Node.js | **≥ 24**（开发用 v24.21.0 linux-arm64 验证） |
| 命令环境 | `commands` 控制执行；`shell=false` 强制 bubblewrap，`shell=true` 直接宿主 Bash |
| 桌面控制 | 系统 `python3` + `python3-gi` + `gir1.2-atspi-2.0` + `gir1.2-gtk-3.0`，X11 会话且 X 服务器有 XTEST 扩展（**不能用 conda 的 python**） |
| 公网隧道 | 可选 `cloudflared`（Quick/Named）或 Tailscale Funnel；具体配置与已验收范围见迁移方案。 |

---

## 特性

- **强 Coding 工具集**：glob 查找、受限全文/正则搜索（遵守 `.gitignore`）、按行/字节分页读取（带 SHA-256 版本号）、版本校验的整文件写入与精确文本补丁、Git 只读 `status`/`diff`。
- **受控命令执行**：`run_command` 按本机策略运行：`shell=false` 使用 bubblewrap，`shell=true` 直接宿主 Bash，返回 jobId，支持超时、进程组取消和最多 10 秒等待完成；保留输出开头及 stdout/stderr 尾部。命令按**工作区归属**（令牌即身份），不随 MCP 会话结束而终止：跨会话/重连后可用 `get_command_output`、`list_commands`、`cancel_command` 继续管理。
- **桌面控制（可选）**：AT-SPI 控件操作（GTK 应用）＋ X11 截图/键鼠（任意顶层窗口），含锁屏保护、桌面快捷键拦截、系统界面不可控、独占租约。
- **多工作区 + 多会话**：一个服务承载最多 24 个工作区，最多 24 个并发 MCP 会话；每个工作区独立令牌与权限。
- **最小权限与可审计**：每工具按 `read / write / shell / desktop` 细分授权；审计日志不记录命令文本、文件正文或令牌。
- **ChatGPT连续开发（体验9）**：工具公告覆盖成功与错误结构，保留领域码和恢复信息；官方SDK多调用验收覆盖文件→命令→补丁→Git→计划接续。ChatGPT为主要验收客户端，其他标准MCP保持兼容，见 [共用开发指南](docs/CHATGPT_ARENA_MCP.md)。
- **到期前的任务接续提示**：连接、工作区和命令响应提供`accessWindow`，报告已知最早截止（包括Coding预留收尾）及剩余秒数；不足五分钟提示保存计划/作业ID。没有截止信息时明确返回unknown/null；只提示，不续期、不更改命令超时或停止规则。
- **受限命令结果归档（体验8）**：日志可分页取中段、确认结果可跨服务重启查询；目录700/文件600，24小时、64MiB总量、8MiB单作业预算（含元数据）。输出本身可能敏感；不保存命令/环境、不自动重跑、不提供进程保活，见 [命令文档](docs/COMMANDS.md)。
- **急停**：`scripts/lb panic` 立即关隧道、断会话、杀命令、停服务。
- **本机管理 CLI**：MCP 不提供权限修改专用工具，本机通过 `scripts/lb` 管理。宿主 Bash 具有服务账号文件权限，不能将它视作工作区隔离或配置文件不可修改的保证。
- **单工程限时入口**：`lb coding-check/start/status/url/stop`复用现有Funnel受管窗口，只读预检生成选定范围、绝对截止、启动命令与通用Agent提示词；PUBLIC确认前后核查，取址不回退普通业务。最长30分钟，不自动恢复daemon、安装常驻服务或续期，见[新手指南](docs/BEGINNER_GUIDE.md)。
- **Skills 指引框架**：新增只读工具 `list_skills` / `get_skill`，用于发现并读取安装在全局（`$XDG_DATA_HOME/localbridge-linux/skills`）或工作区 `.skills/` 的指引文件夹（`SKILL.md` + YAML frontmatter）。Skills 是给 Agent 跟随的操作手册，**不是可调用工具**，只读、不执行、不安装、不修改。
- **MCP 工具注解**：每个工具按 `read / write / shell / desktop` 权限自动暴露 `readOnlyHint` / `openWorldHint` 等注解（纯元数据，不改变任何运行行为），便于客户端在写 / 命令 / 越界操作前给出提示。
- **Agent 调用体验**：16 个 Coding 工具具备参数说明和输出契约；新增父目录创建、行尾/补丁诊断、搜索排除统计，Python 客户端支持同会话 JSONL batch。核查结论、兼容边界与待办见 [Arena 反馈处理记录](docs/ARENA_FEEDBACK_2026-10-14.md)。
- **R5 客户端完善**：Python helper 1.2 支持 `call/batch --raw-result` 保留请求关联，`wait JOB_ID` 仅查询已有作业。独立 `/tmp` 工作区的跨文件/命令/Git 集成回归通过，线上新增测试入口仍需单独授权配置。
- **R6 连续任务验证**：构建信息明确服务摘要范围与参考脚本身份；参数错误按原因提示，读取用rangeStatus标明空页。新增跨MCP会话、多文件、五测试故障修复与Git提交闭环回归。
- **双 Agent 反馈修复（体验版本7）**：读取与搜索统一保留 UTF-8 BOM，提供调用/作业审计关联；Git 按字面路径筛选并提供启动源码指纹；严格拒绝未知参数（包括 dryrun 拼错），统一结构化校验错误；区分列表缓存截断与响应裁剪，增加 Git diffEmpty 与工作区暂存路径约定。详见 [双报告核查与复测场景](docs/DUAL_AGENT_REVIEW_2026-10-15.md)。

---

## 架构概览

```
MCP 客户端（如 Arena / Claude / 任意支持 Streamable HTTP 的客户端）
   │  URL: http(s)://host/mcp/<workspace-token>
   ▼
LocalBridge 服务（Node.js，默认仅 127.0.0.1:6793）
   ├─ 令牌路由：/mcp/:token → 匹配唯一工作区（404 若不匹配）
   ├─ 每工作区权限：enabled / write / commands / shell / desktop
   ├─ 会话：每连接一个 McpServer 实例，最多 24 个（满时回收最久空闲会话）；命令按工作区归属、桌面租约按会话归属
   ├─ 文件能力：路径防越界、读取版本、写入授权、Git 只读
   ├─ 命令任务：bubblewrap 沙箱，非完整安全边界
   └─ 桌面后端：X11（截图/键鼠）+ AT-SPI（控件树/动作）
        │（公网时）Cloudflare Quick Tunnel（限时、地址随机变化）
```

服务基于 Express + `@modelcontextprotocol/sdk` 的 `StreamableHTTPServerTransport`（`enableJsonResponse`），无图形界面、可无头运行。

---

## 工具清单

随工作区权限动态注册：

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
| `list_skills` | 发现已安装的 Skills 指引文件夹（全局目录 + 工作区 `.skills/`），返回 name/title/description/目录/SKILL.md 路径；只读，不执行 |
| `get_skill` | 读取某个 Skill 文件夹内的文件（默认 `SKILL.md`，支持引用文件），只读、防路径穿越、1 MiB 上限 |

### 命令（仅 `commands=true` 工作区注册，共 4 项）

| 工具 | 说明 |
|---|---|
| `run_command` | 按本机沙箱/宿主策略启动 Bash，默认异步，waitMs 可等待完成；返回 jobId/执行模式/完整状态；命令跨会话存活 |
| `get_command_output` | 查询或长轮询状态，返回合流开头/尾部、stdout/stderr 尾部与截断标志；可跨会话查询 |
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
- 沙箱模式依赖 `bubblewrap`；缺失时拒绝执行。宿主模式必须由本机 `set-shell ID on` 显式选择。

---

## 快速开始（本机 loopback）

所有管理命令都在**板子本机**执行，项目目录下用 `scripts/lb`。

### 1. 初始化工作区

```bash
scripts/lb init /absolute/path/to/project "我的项目"
```

- 必须使用**绝对路径**。
- 配置写入用户目录 `~/.config/localbridge-linux/workspaces.json`（权限 600，不在项目目录内）。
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

> 本机客户端（与板子同一台机器，或通过 SSH 端口转发到本机）可直接用上面的 loopback 地址。

---

## 远程访问（公网隧道）

```bash
# 临时公开 2 小时（默认 12，范围 1–72）；需要手动输入 PUBLIC 确认
scripts/lb start --public 2
scripts/lb url          # 此时输出 https://<随机隧道域名>/mcp/<token>
```

- 所有已启用工作区同时对外，各用自己的令牌与本地权限（含 write/shell/desktop）。
- 到时服务**自动停止**；Quick Tunnel 地址每次重连都会变，旧地址立即失效，需在客户端更新。
- 公网模式前置检查：每个已启用工作区根目录必须是 `700`，运行时代码/依赖/node 必须在 HOME 下且不可被组或其他用户写，否则拒绝启动。

### 多工作区 / 多链接

- **一条隧道、每工作区一个链接（推荐）**：`scripts/lb start --public` 开一条隧道，服务承载所有已启用工作区；`scripts/lb url` 为每个工作区打印独立 `https://<host>/mcp/<token>`，天然指向不同工作区。
- **分端口真·多开**：用 `scripts/public-session.sh` 或环境变量 `LOCALBRIDGE_CONFIG_PATH` / `LOCALBRIDGE_PORT` / `LOCALBRIDGE_STATUS_PATH` 各起独立实例（详见 `docs/BEGINNER_GUIDE.md` 第八节）。

---

## 工作区与权限管理

```bash
scripts/lb list                       # 列出工作区（不显示令牌）
scripts/lb add /abs/dir "名字"        # 追加工作区（最多 24 个）
scripts/lb remove ID                  # 删除工作区（不会删文件夹；最后一个只能 disable）
scripts/lb set-write  ID on|off       # 文件写权限
scripts/lb set-commands ID on|off    # 命令总开关
scripts/lb set-shell  ID on|off       # on=宿主 Bash；off=强制沙箱
scripts/lb set-desktop ID on|off      # 桌面控制（需重启服务生效）
scripts/lb enable ID / disable ID     # 启用 / 停用
scripts/lb rotate ID                  # 立即作废旧地址，生成新令牌
scripts/lb stop                       # 正常停止
scripts/lb panic                      # 急停：关隧道、断会话、杀命令、停服务
scripts/lb logs 50                    # 查看最近 50 行日志
```

> `set-commands`/`set-desktop` 开启后，已连上的会话需重新 `initialize` 才能看到新工具；模式切换后也应刷新客户端元数据。配置改动会被看门狗按约 3 秒周期重新校验。

---

## 安全模型（务必阅读）

1. **默认仅本机**：服务只绑定 `127.0.0.1`，不靠在 SSH 端执行 `show-url` 就声称公网可达。
2. **令牌即凭据**：连接在 URL 路径里的 64 位十六进制令牌。泄露等同交出该工作区访问权；用 `rotate` 撤销。
3. **权限按工作区、按工具**：读默认开放；写、命令、桌面分别授权；配置 CLI 不注册为 MCP 工具；宿主 Bash 具有服务用户文件权限，不能以此宣称工作区强隔离。
4. **命令不是沙箱的安全边界**：bubblewrap 让系统目录只读、仅工作区与 `/tmp` 可写，但仍共享内核与网络；沙箱缺失时拒绝执行，只有本机选择 `shell=true` 才直接运行宿主 Bash。
5. **审计不记录敏感内容**：仅记录工具名、结果、工作区 id、耗时；不记录命令文本、输出、文件正文或令牌。日志在用户状态目录，不落项目内。
6. **桌面防护**：锁屏时截图/键鼠/切前台返回 `SCREEN_LOCKED`；`META`/`CTRL+ALT+…`/`ALT+TAB` 等系统快捷键被拒（`HOTKEY_BLOCKED`）；gnome-shell 等系统界面不可控；独占租约防止多会话抢同一窗口。
7. **公网限时、可撤销**：`--public` 有时限，到期自动停；`panic` 立即全断。
8. **开机不自动启动**：systemd 用户服务文件故意无 `[Install]` 段；重启板子后需手动 `scripts/lb start`。

---

## 已知限制与注意事项

- **网页端浏览器直连可能被拒（"Connection failed"）**：出于防浏览器跨域滥用的设计，服务端对带 `Origin` 头的请求一律返回 `403 BROWSER_ORIGIN_DENIED`（`src/server.cjs`）。如果 MCP 客户端是从**浏览器上下文**发起连接，请求会带 `Origin`，从而被拒绝。解决方式：使用**服务端/代理侧**连接（不经浏览器直连），或使用不发 `Origin` 头的 MCP 客户端；不要把公网 URL 当作浏览器可直连的地址。
- **仅 loopback 默认**：不开隧道时，只有本机或经 SSH 端口转发可达。公网必须 `--public` 或自建反向代理/隧道。
- **固定地址与进程保活分别管理**：Quick Tunnel 地址可能变化；Named Tunnel 或 Funnel 可配置固定入口，但不会自动延长公开期限、启用退出登录保活或让命令跨服务重启继续。Funnel 当前实测范围及部署门槛见[迁移方案](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)。额外的交互式访问认证层需要单独验证 MCP 客户端兼容性。
- **无 OAuth**：本项目用 token-in-path 认证，没有 OAuth 2.0 发现端点；要求 OAuth 握手的客户端无法连接。
- **每会话无逐次本机确认**：公网开放写/命令时的"每次确认"尚未实现，属于后续安全措施。
- **路径保护有边界**：文件工具的越界/符号链接/凭据目录限制对**已授权 shell**无效；shell 可访问工作区之外的用户文件。
- **沙箱模式不自动降级**：bubblewrap 缺失时拒绝；`allowUnsandboxed` 不能绕过本机模式。

---

## 测试

```bash
npm run check     # 全部源码语法检查 + 脚本 bash -n
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
# 开发板顺序运行，覆盖文件/搜索/Git/会话/权限/命令/沙箱/隧道等
```

2026-10-28 C3-A24/DIAG2：原生控制原型的私有状态拒绝细分为固定逻辑类别及读取校验点，便于区分属性、链接数和JSON问题；不输出路径、内容或原异常。原拒绝、重开次数、权限、期限及用户启动方式保持，结果与限制见PROJECT_PLAN.md的C3-A24。

2026-10-28 C3-A23/DIAG1：本机原生控制原型新增一次性固定拒绝分类，便于区分租约、登记范围、超时及ledger再次替换；不输出路径、令牌或原始异常。夹具有界采集，不新增用户命令/公网工具，也不改变原停止、权限或期限。缺少诊断不代表无错误，最终验证与限制见PROJECT_PLAN.md的C3-A23。

2026-10-28 C3-A22/RR1：已按明确授权实现仅登记暂停期间的ledger有界重开；旧失链句柄丢弃、新句柄完整复核，最多一次，不重试命令/lease或延长期限。普通读取及登记后info规则保持；没有新增用户命令、自启或公网行为。最终验证与限制见PROJECT_PLAN.md的C3-A22。

2026-10-28 C3-A21：修复原生登记原型中后台核查与请求交错导致的阶段误判，同一gate改为有界串行处理，原期限与权限检查保持；失败结果增加固定步骤/角色/原因/耗时诊断，不回传下层私密文本。普通MCP与用户启动方式保持不变，E1事件通道仍待确认。详见PROJECT_PLAN.md的C3-A21。

2026-10-27 C3-A20：新增仅本机的登记后只读核查；确认三角色身份、登记回执和私有RPC仍不代表事件执行/READY/admission可用。修复owner bridge在时钟前进后小幅回退仍接受请求的问题，回退后保持拒绝且不释放未知租约。没有新增用户命令或改变现有启动方式；原owner/guard事件通道仅形成E1评审方案，尚未实现。

2026-10-27 C3-A19：仅本机新增显式原生启动组合，从空登记表完成三角色固定提交、私有启动证据、身份核验、绑定及RG1登记。排队ACK不算ready；attempt记录与固定launch-status分开，避免启动下一角色关闭已启动入口。必须代码注入command与driver，没有新增用户命令或默认执行器；登记结果仍未admit/READY，普通MCP与用户启动方式保持。后续原owner/guard事件通道及生产保活仍待完成。

2026-10-27 C3-A18/RG1：仅本机、显式新策略增加一次性登记屏障。两个控制角色先同时拒绝查询，由原owner以真实进程内许可完成只读登记；双方finish及共同提交后恢复只读，仍不发送READY或放行MCP。这里的登记是worker生命周期登记，不是添加ChatGPT插件或MCP工具发现；最多15秒是私有握手预算，不是公网/Coding窗口。旧v1/v2、普通Jobs和用户启动方式保持。完整原生启动、守卫事件和正式保活仍未交付；细节与测试见PROJECT_PLAN的C3-A18/RG1。

2026-10-27 C3-A17（历史）：新增同scope的controller/guard组合绑定，先让两个入口都暂停，再绑定、最后恢复，避免后续角色变更锁关闭前者；共用原1500ms边界，不新增阶段或权限。单角色/v1保持，普通Jobs未切换；registering、READY和admission仍未接入。结果与下一步契约见PROJECT_PLAN C3-A17。

2026-10-27 C3-A16：BR1/BR1-B经本机授权后实现显式“绑定自身后只读”与一次性私有屏障，修复自身变更锁误关闭；暂停最多1500ms且不超过原截止，暂停时拒绝查询，锁释放且身份一致才恢复。默认旧模式和普通MCP/Jobs保持，未增加READY/清理/放行或新公网能力。最终测试和限制见PROJECT_PLAN C3-A16。

2026-10-27 C3-A15：新增controller/guard只读身份发现与私有状态关联；controller须运行，guard须仍等待READY，核对原生身份/原代/授权和原截止。成功仅为当次reserved快照，不绑定、放行、通知或停止，完整后台保活尚未接入普通Jobs。真实子进程/Unix HTTP配合原生替身验证，无真实unit、公网或自启变更。结果与下一项见PROJECT_PLAN C3-A15。

2026-10-26 C3-A14：controller/guard新增固定受限提交与私有暂存入口，只以原凭据查询未放行的身份状态；不提供MCP、执行任意命令、发送READY或执行guard清理。queued不等于身份/就绪通过，撤权/原截止/owner或原状态变化关闭自己的入口。systemd仍为注入替身，普通Jobs/用户命令与公网、自启保持；实现、验证及下一项见PROJECT_PLAN C3-A14。

2026-10-26 C3-A13：worker身份发现、私有RPC关联、绑定后原截止核验已完成本机原型；成功仅形成当次worker只读就绪证据，控制器仍不放行。失败不自动重试/停止，绑定后失败保留未验证记录。真实worker/RPC配合systemd/cgroup替身验证，不代表真实单元或公网验收；普通Jobs未切换，无自启或新用户命令。测试、证据与下一项见PROJECT_PLAN C3-A13。

2026-10-26 C3-A12：新增仅本机worker固定提交与一次性独立入口，真实测试子进程/RPC通过；systemd提交为替身，不代表真实单元验收。无真实command默认实现，queued不等于身份/就绪通过；guard/controller原生入口与完整driver仍待完成。默认普通MCP/Jobs不变，无自启、公网或新lb命令。进度、命令与证据见PROJECT_PLAN C3-A12。

2026-10-26 C3-A11：新增S原始单调时钟锚点及本机verifyActivation只读核验，检查manager观测的激活时间与配置期限是否越过原截止；缺锚点不自动重建，到期不阻断普通inspect/stop。返回readinessVerified=false，不是RPC/READY或硬退出证明。没有新增用户命令、自启、公网或普通Jobs切换；完整结果和下一项见PROJECT_PLAN C3-A11。

2026-10-26 C3-A10：新增共享启动策略生成器和显式stagedGuardPolicy本机核验，要求v2守卫为notify/main且启动等待有限；默认命令与查询保持。只完成代码和替身回归，没有真实unit、自启或公网变更；native start、实际READY及原截止/激活时间核验仍待完成。测试结果统一见PROJECT_PLAN C3-A10。

2026-10-26 C3-A9：owner已批准方案S的本机原型与回归，现新增显式`staged-guard`代码路径：一次性只读启动登记、独立owner私有IPC、守卫待命/事件预算分离及外部退出核验。默认A6/A7与普通Jobs不切换；`worker-plan.runtimePolicy`只读标记`proposalApproved=true`、`approvalScope=LOCAL_PROTOTYPE_AND_REGRESSION_ONLY`，`runtimeMutationEnabled=false`、`deploymentReady=false`仍保持。实际sd_notify、原生start、真实控制组/外层owner期限和完整下一代守卫启动尚待开发/验收；不是自启服务或公网部署。详见PROJECT_PLAN C3-A9。

**以下A8内容为批准前历史记录，最新状态以上述A9为准。**

2026-10-26 C3-A8评审：新增真实本机负例复现admission前生命周期登记循环，拒绝后原代回退通过；修正旧fixture的期限摘要类型，并为只读worker-plan增加runtimePolicy说明。相关47/47通过，未重跑全量；下列537/537是A7历史基线。独立owner/分阶段守卫/只读登记许可方案待确认，未改变默认生命周期、启停真实服务或开放公网。

2026-10-26 C3-A7：新增仅本机代码注入的短窗口启动编排、持久就绪门禁和已知原代失败回收；真实子进程+loopback MCP已验证文件写入、沙箱命令与跨会话同jobId。systemd启动/控制组由替身提供，guard长期待命/事件触发与owner通道、原生start driver、正式lb接入仍未交付；仅3～60秒lab API，不改变普通窗口或启用自启。

2026-10-25 C3-A6当前状态：已新增受限原生systemd适配代码，供v2 manager本机显式注入；默认禁止stop，只处理登记原代/活动租约，核对真实进程及完整控制组，不把停止请求被接受当作完成。尚无运行launcher/自动守卫与实机unit验收，普通入口仍用Jobs，未增加执行CLI、启动自启或开放公网。Cloudflare `--public` 与 Tailscale `--funnel` 将复用同一后端；`--funel`拼写无效。完整开发与验证见PROJECT_PLAN的C3-A6节。

2026-10-25 C3-A5：v2实例登记已显式接入事件守卫，12项新增回归覆盖独立guard进程、同jobId接续、stop/panic/撤权/到期与交接中急停。普通Jobs/v1保持兼容，没有真实unit或公网动作；该阶段原生systemd driver尚缺；A6已补本机适配代码，长窗口运行时、自动调度及真实组验收仍缺。

最近一次全量自动化基线为 **2026-10-26：537/537 通过**（RK3588 Linux arm64 / Node 24，串行执行），P2-C3-A7短窗口启动编排及原生适配/v2/v1/守卫/worker针对性182/182通过，详见 [PROJECT_PLAN.md](PROJECT_PLAN.md)。新增`scripts/lb worker-guard-plan`可在独立新进程中只读核查私有绑定和旧worker回执，不依赖活跃backend，不消费许可或执行停止；回执不能证明组空，deploymentReady/executable始终false。P2-C2本机原型已有一次性交接、工具排空和停止优先；C3-A2已补注入manager的独立执行守卫原型（交接、当前授权、失败隔离、重复只读复核），真实systemd manager/自动停机触发尚未接线。协作租约不是原子停止，不能直接安装部署；`node scripts/worker-guard-run.cjs --help`可查边界，默认无manager拒绝执行。`scripts/lb worker-plan`仍只读部署评审；普通start/bridge/lb仍用原后端，worker未接入真实服务控制组。此前本机交接、受管只读及限时真实工程Coding分别有对应证据。自动化、本机MCP、manager/隧道替身与真实公网分别记录；正式保活、日常常驻/最后登录存活及新CLI公网使用仍待分别验收。

---

## 目录结构

```
LocalBridge-Linux-RK3588/
  src/            # 服务与模块：server / bridge / config / setup / files / search / git / jobs / audit / desktop / tunnel / public / skills
  scripts/lb      # 本机管理 CLI（systemd 用户服务封装）
  scripts/*.cjs   # 验收脚本（bridge-check / desktop-check 等）
  docs/           # 详细文档（见下）
  test/           # 自动化测试
  ARCHITECTURE.md       # 模块映射与首版架构
  MCP_CAPABILITIES.md   # 工具能力清单与增强规划
  PROJECT_PLAN.md       # 持续状态与交接入口（含阶段计划）
```

## 文档索引

- [ChatGPT / Arena 共用 MCP 与命令权限](docs/CHATGPT_ARENA_MCP.md) — 直接粘贴 URL、认证选项、commands/shell 规则与旧配置迁移。

- [Arena Max 快速接入](docs/ARENA_QUICKSTART.md) — 现有 MCP 直连或经 Arena Bash 客户端调用、Agent 操作提示与当前边界。

- `docs/BEGINNER_GUIDE.md` — 板子重启后重连、添加工作区、端到端实测、多开链接
- `docs/BRIDGE_SERVICE.md` — 后台服务、隧道自动重连、多工作区、急停
- `docs/COMMANDS.md` — 命令执行与 bubblewrap 沙箱细节
- `docs/DESKTOP.md` — X11 + AT-SPI 桌面控制与安全设计
- `docs/NODE24_SETUP.md` — 板上 Node 24 用户目录安装与校验
- `docs/BOARD_SCP.md` / `BOARD_LOOPBACK.md` / `BOARD_STAGING_CHECK.md` — 板上传输、loopback 验收、暂存哈希核对
- `docs/REMOTE_ACCESS_PLAN.md` / `REFERENCE_BRIDGES_REVIEW.md` — 远程接入方案与参考桥接对比

---

## 状态与免责声明

- 当前为 **Coding 优先的开发版**；RK3588 上自动化测试通过，但远程/正式公网开发工作流的完整验收仍按 `PROJECT_PLAN.md` 推进。
- 不复制 Windows 原版的 UAC/管理员服务，不提供通用 root shell，不声称 Wayland 支持（当前目标为 X11）。
- 仅供在**你自己拥有且可信**的开发板上、对**无机密**的测试/项目工作区使用。令牌、URL、会话 ID 切勿写入代码、日志或公开聊天。
