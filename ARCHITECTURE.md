# RK3588 Linux MCP：M1 模块映射与首版架构

 > **状态：M1 设计 + M2 首个 loopback HTTP MCP 开发版已编码，尚未板上验收。** 2026-09-27（Asia/Shanghai）。本文件描述 Linux 版可复用边界和目标接口，不是功能完成声明。总进度以 `PROJECT_PLAN.md` 为准；工具清单与增量见 `MCP_CAPABILITIES.md`。本阶段只读核对了当前工作区 `LocalBridge-Share/LocalBridge` 下的源码和测试，未修改原版。

## 1. 用户已确定的方向

- 核心用途：通过板上的 MCP **远程 coding 开发 RK3588**，优先把文件发现/搜索、分页阅读、强制版本安全编辑、Git 差异和任务结果做好；X11 Computer Use 后续阶段做。
- 目标项目：**C/C++、Python** 为主，允许普通文本/其他语言项目，但不假设 Node 是用户项目语言（Node 只是 Bridge 自身实现语言）。
- 命令策略：**2026-10-08 起：新建非公网工作区默认 shell=true（所有者决定，不是沙箱）；已有工作区保持原设置；公网模式下所有已启用工作区共享其权限**；授权前远程 Agent 不可运行编译、安装、Python 脚本或任意 shell。即便叫“固定任务”，项目构建脚本仍可执行任意代码，必须同等看待。
- 环境：Ubuntu 20.04.6 / Linux aarch64 / GNOME X11 / RK3588。用户最初确认板上没有 node/npm，随后通过双重 SHA-256 校验后在用户目录安装了 Node v24.21.0，实测 `linux arm64`、npm 11.19.0；`/usr/bin/python3 3.8.10`、`gcc 9.4.0`、`cmake 3.16.3`、`git 2.25.1`、`glibc 2.31`。X11 扩展尚未测。运行时路线已定；Linux MCP 项目已手动传板并在 Node24/arm64 通过测试，用户报告专用 loopback 服务健康检查通过；用户报告本机工具烟测 PASS/DELETE 2xx/退出码 0，随后 Ctrl+C 停机并核对 6793 无监听（均无原始输出）；远程连接仍未验收。

## 2. 原版源文件 → Linux 模块映射

| 原版相对路径 | 现有作用与值得保留的约束 | Linux 版处理 |
|---|---|---|
| `src/files.cjs` | `parts/resolve` 工作区路径限制；拒绝链接；UTF-8/512 KiB；SHA-256、进程内锁、版本冲突与临时替换 | 移植语义并加 Linux 路径测试；做可分页读取、受限 glob/全文搜索、版本前提的 `apply_patch`；确认 Windows 专有路径规则如何适配，避免目录遍历、竞态、硬链接越界 |
| `src/jobs.cjs` | 会话归属、进程树取消、并发 4、120 秒、输出约 64K；非 Windows 分支用 `/bin/sh` | 保留归属/上限理念；2026-10-08 起新建非公网工作区默认开启远程 shell（所有者决定）；启用后用低权限身份、独立进程组、超时/资源限制与输出分页，cwd 限制不是沙箱 |
| `src/server.cjs` | 认证 `/mcp/:token`、`Origin` 拒绝、会话、工具注册、权限和急停；当前将 Windows 桌面/Admin 耦合在同一类 | 抽离不依赖 Electron、Windows native 的 Linux 核心服务；只注册已实现工具，不能列出必然拒绝的 Windows 管理员/桌面假工具；保留 Streamable HTTP 与会话所有权 |
| `src/main.cjs` + `src/preload.cjs` + `ui/*` | Electron 本机权限控制台、显式授权、凭据/审计、开关、急停 | 首版不依赖 GUI；需设计**只在板上本机可触达的**授权入口和配置权限，不允许远程 MCP 自我提升权限；之后再选 Electron arm64 或其他本机 UI |
| `src/tunnel.cjs` | 仅本机监听 + cloudflared Quick Tunnel、健康探测/重试 | 默认不开放公网；确认核心安全与用户明确决定后再接入带鉴权入口；隧道地址变化要重新配置客户端 |
| `src/desktop.cjs`、`src/desktop-worker.cjs`、`native/desktop.ps1`、`native/Desktop.cs` | Windows 窗口租约/截图/输入/拖拽、常驻 PowerShell、Win32 DLL | 不复制 Windows helper；M3/M4 实现单独的 X11 DesktopBackend，复用目标守卫和租约概念 |
| `src/uia.cjs`、`native/uia.ps1` | Windows UIAutomation 控件树/短期元素引用/Value/Invoke | M5 在 GNOME AT-SPI 上重建语义；部分工具可能保持兼容名但行为必须如实说明 |
| `src/admin.cjs`、`admin/*` | Windows .NET Framework/x64、SID、UAC、固定身份自检 | Linux 首版不移植；绝不以公网 root shell 替代 |
| `test/bridge.test.cjs` | MCP 权限、并发版本冲突、会话归属、急停、路径链接拒绝、命令上限等 | 将可跨平台的行为迁入新 Linux 单测/集成测试，增补分页、搜索、补丁、Git、权限/拒绝场景；Windows 用例不等于板上验证 |
| `test/desktop-routes.test.cjs` 等 | Windows 桌面工具注册/权限/模拟 native | 仅作为工具接口参考；板上 GUI 行为须实际 HDMI 会话验收 |

只读核对时，当前工作区 `package.json` 为 `0.5.2`；`server.cjs` 工具注册 27 项、`uia.cjs` 7 项。原版测试是参考，不复制整个 `node_modules`、`electron.exe`、Windows `.exe/.dll`、管理员规则或正式用户配置。

## 3. Linux 版目录（已建立部分文件；其余是待实现建议）

```
LocalBridge-Linux-RK3588/
  PROJECT_PLAN.md               # 唯一持续状态与交接入口
  MCP_CAPABILITIES.md            # 当前 Windows 34 项 + Linux 增强工具说明
  ARCHITECTURE.md                # 本文件
  package.json                  # 已建立；目标 Node >=24，依赖未在板上安装
  src/server.cjs                # 已建：独立 loopback HTTP MCP，当前 8 项工具
  src/config.cjs                # 已建：只读加载及校验本机用户配置
  src/audit.cjs                 # 已建：用户状态目录下记录不含凭据/正文的审计元数据
  src/setup.cjs                 # 已建：本机 CLI init/show-url/rotate/disable/enable/set-write
  src/files.cjs                 # 已建：路径、分页读取、版本写入、精确文本补丁
  src/search.cjs                # 已建：glob 查找，字面量/限时正则搜索，.gitignore 支持
  src/git.cjs                   # 已建：只读 status/diff；spawn 不拼 shell；拒绝 repo 根目录越界
  src/jobs.cjs                  # 默认关闭的受控任务
  src/desktop-x11.cjs           # M3/M4 再建
  src/accessibility-atspi.cjs   # M5 再建
  test/                         # 已建：纯单元 + HTTP MCP + CLI + Git + 审计/轮换合计 13 项
  docs/board-validation.md      # 板上验收记录；实测才填写结果
```

命名、目录层级是初步建议，可随着模块接口和 SDK 约束调整；每次变动同步总计划。板上的配置和 token 放 XDG 用户配置/状态目录，**不要**放项目源码目录/仓库，文件权限按本机用户最小化；不将公共 MCP token 写入日志。

## 4. 工具契约：强 Coding MCP 的底线

- **认证/会话**：每工作区独立随机 token；每次工具调用重新核对该工作区当前权限与会话所有权。默认只读；写、shell、桌面分别授权。需要新的本机授权入口，避免“初始化请求即可自开权限”。
- **路径**：所有文件/搜索/Git 工具都以指定根目录为界；相对路径规范化、禁止 `..`、绝对路径与 symlink/junction 出界；按深度、大小、超时与结果数限制；不扫描 `.git` 内部和明显凭据目录。文件工具的范围**无法约束**获得 shell 权限后的任意命令。
- **分页与版本**：`read_file` 返回行号、总行数、has_more 和 SHA-256；已有文件 `write_file/apply_patch` 强制最新 expected_version；新文件显式使用 `new`；修改前后回传新版本与变更摘要。补丁错位、文件变化、编码不支持一律拒绝，不猜测。读取+写入之间的进程外恶意竞态需 OS 隔离，不作“绝对防护”承诺。
- **find/search**：glob/regex 要限制复杂度和可读文件数，返回相对路径+行号+有限上下文；默认排除 `node_modules`、构建输出、二进制、超大文件和凭据目录。C/C++ 大仓库允许显式缩窄子目录或包含 glob，避免全盘扫描。
- **Git**：`git_status/git_diff` 只在工作区内指定仓库调用，不用 shell 拼接用户字符串；避免输出 `.git/config` 或 diff 中的秘密被滥发；`git add/commit/reset/clean` 属于变更操作，不在首版默认工具集。
- **任务**：2026-10-08 起新建非公网工作区默认开启命令（所有者决定）；远程工具不可修改自身开关；编译器、测试、Python 脚本和构建系统会运行项目代码，绝非“安全只读”。记录会话 owner、jobId、开始/结束/退出码；限制并发、时间、CPU/内存（可行时）、输出与结果保留；在失联后先查状态，写操作不盲重试。P0 无 shell 时依然可完成检索/编辑/Git 检查。
- **C/C++、Python 便利性**：识别 `CMakeLists.txt`/`Makefile`/`meson.build`、`pyproject.toml`/`requirements.txt` 等仅作只读提示；是否调用 `cmake`、`make`、`pytest`、`pip` 须在 shell 授权后由用户决定。不自动 `sudo apt install` 或改系统环境。Conda `(base)` 为用户 shell 环境，不保证 MCP 后台进程继承相同 Python。
- **MCP/HTTP**：默认 loopback、限制请求体和响应体、处理取消/断线、明确 idle/session 上限；认证令牌视为密码，Cloudflare URL 不等于鉴权方案。每类工具定义稳定 JSON schema 和拒绝码；只宣布实际可用工具。

## 5. 开发与验收顺序

1. **M1 文档与探针**：完成当前文件、能力清单，确认板上 Node、glibc、X11 扩展和目标 C/C++/Python 仓库类型；本阶段不安装、不开公网。
2. **M2-A 核心可访问**：在新目录落地独立服务和最小配置；用临时测试工作区验 HTTP MCP initialize/tools/list、无 token/错 token、会话隔离、Origin 拒绝、急停和只读文件。
3. **M2-B 强 Coding**：find_files、search_files、分页 read_file、版本 write_file、apply_patch、Git status/diff；测试 glob、正则、二进制/大文件、symlink、并发冲突、中文 UTF-8、输出上限、Git 非仓库及脏工作区；仅在 Linux x86 本地通过不算 RK3588 已验收。
4. **M2-C 受控命令**：经用户和板上本机授权后才启用；优先在测试工作区运行无破坏的编译/测试命令，校验任务输出、取消、超时、失联状态；确认实际用户身份、权限和资源限制。
5. **M3-M5 图形层**：在 HDMI GNOME X11 会话逐级实现只读窗口/截图、受控输入、AT-SPI。GUI 不是强 Coding MCP 的前置条件，不能让 Electron/桌面库失败阻断无头核心。

**当前验证边界**：隔离 Linux x86 / Node 20 与板上 Linux arm64 / Node 24 环境的 `npm test` 均 **13/13**、`npm run check` 通过（板上 `npm ci --ignore-scripts --no-audit --no-fund` 安装 126 包），包含真实 loopback MCP、Git、配置轮换/停用/写授权、审计不记录参数/token 的测试；服务仍注册 10 项工具。文件已写入 Windows 项目新目录并读回校验；**板上已确认 Node24 解压并正常运行（`linux arm64`、v24.21.0、npm 11.19.0），Linux MCP 项目已 SCP 至板上 `~/soft/LocalBridge-Linux-RK3588`，退出码 0 且两个关键文件哈希匹配，且已安装依赖并通过板上测试，且用户报告专用测试配置和仅 loopback 服务已启动并健康（无原始日志），且用户报告本机 MCP 工具会话烟测成功，但远程/真实开发工作流仍未验收**。项目根目录 `0707`，其他用户可写；用户表示可接受此风险，但遇到不可信本机账号仍应收紧权限，已在用户重新设置 `$P` 后得到部分权限清单：根/src/test/docs 为 `0707`，多项文件为 `0664`，回传末尾截断，不能视为全量检查。通用命令/X11/AT-SPI、公网均未实现；审计与同用户进程竞态仍非强隔离。用户已在板上手动执行 `npm ci --ignore-scripts --no-audit --no-fund`、`npm test`、`npm run check`，结果全部通过；仅 loopback 服务启动/健康由用户报告成功，本机工具会话由用户报告通过，远程接入与完整 Git/授权写入流程仍需单独验收。
## 6. Arena 直连公网方案边界（仅设计）

参考 `docs/REFERENCE_BRIDGES_REVIEW.md`：ShunCode 通过 VS Code 扩展管理 loopback MCP + cloudflared/ngrok、路由凭据/隧道生命周期；Arena 模型助手发布包的 Node 桥也是 loopback 256-bit 路由 token，外层 Cloudflare Quick Tunnel 在 EXE 中管理。Linux 版**不复制 Windows 二进制、任意命令/设备范围或 UI 指纹**。初步路线为板上 loopback HTTP → 用户明确授权的 cloudflared 出站 → 云端 Arena MCP；Quick 仅短时公测且 POST JSON 客户端兼容性待测，长期 Named + Access 需客户支持自定义认证 headers。新公网入口/权限修正/Token 交付尚未获执行许可。

公测阻塞条件：板上新项目/src `0707` 可由其他本机账号写入、当前私有配置不应直接作为公开凭据、cloudflared ARM64 尚未装/测、Arena 新 MCP 动态接入/GET SSE 能力未知。先实现可撤销公测身份、最小化日志、限流/会话/断连回归，再让用户手动板上验证；优先保留 Coding 的查找/读/版本写/Git 结构，通用命令维持未实现。Windows SSH `-L` 仍在路线图，但在 Arena 直连试验之后。
