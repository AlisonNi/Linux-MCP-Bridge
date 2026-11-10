# Windows LocalBridge MCP 能力清单与 RK3588 远程 Coding 增强规划

 > 状态：**源码审计 + Linux 能力设计；M2 loopback HTTP MCP 10 项已编码；板上 Node24/arm64 自动化测试 13/13，用户报告本机只读 MCP 烟测通过；公网/远程尚未验收**。核对时间：2026-09-27（Asia/Shanghai）。原版位置：工作区 `LocalBridge-Share/LocalBridge/`；本文件位于 Linux 项目目录。优先目标来自用户：**通过板上 MCP 高效、可靠地远程开发 RK3588**。Windows 源码注册了 34 个工具；这不等于本次连接的 `arena-local-mcp` 工具，也不保证用户正在运行的旧 Windows 进程已加载这一版源码。

## 1. Windows v0.5.2 源码中实际定义的 34 个 MCP 工具

核对依据：`LocalBridge-Share/LocalBridge/src/server.cjs:38-121` 和 `LocalBridge-Share/LocalBridge/src/uia.cjs:19-55`。前者直接注册 27 个，并调用 `registerUia` 注册后者 7 个，合计 **34 个且名称无重复**。权限开关关闭时，工具仍可能出现在工具列表，但调用会被拒绝。历史文档 `docs/computer-use-performance-v0.5.2.md` 说 27 项，对应主文件注册的 27 项，不是当前两文件合计；未通过真实 LocalBridge 运行进程做 `tools/list` 验证。

### 连接与权限（2 项）

| 工具 | 作用 | Linux 去向 |
|---|---|---|
| `connection_info` | 连接/会话恢复提示、超时后禁止盲目重放副作用操作 | 保留并扩充协议与环境诊断 |
| `workspace_info` | 工作区身份及 read/write/shell/desktop 等当前权限 | 保留；返回 Linux 能力开关 |

### 文件与命令（6 项）：当前可用于编码的基本盘

| 工具 | 作用 | Linux 去向 |
|---|---|---|
| `list_directory` | 列指定工作区目录，最多 500 项，排除保护路径及链接 | 保留；加分页/排序和可控深度 |
| `read_file` | 读 UTF-8 文本，原版上限 512 KiB，返回 SHA-256 版本 | 保留；加按行/字节分页、大文件安全处理 |
| `write_file` | 整文件覆盖；必须提交读到的版本或新建标记；父目录原版须已存在 | 保留强制版本前提，另设计原子补丁/目录创建 |
| `run_command` | 工作区目录启动 PowerShell/非 Windows `/bin/sh`；2026-10-08 起新建非公网工作区默认开启（所有者决定），上限 600 秒 | 保留受控能力，**执行 shell 不是文件沙箱**，专用低权限账户与资源限制优先 |
| `get_command_output` | 按会话归属获取输出，原版只保留末尾约 64K 字符 | 保留，增加分页/日志截断信息，不泄露他人任务 |
| `cancel_command` | 按会话归属请求结束进程树 | 保留，失败/超时结果可能不确定，不能盲目重试 |

### Windows 管理员与安全桌面只读诊断（8 项）

| 工具 | 原版用途 | Linux 去向 |
|---|---|---|
| `admin_status` | Windows 管理员 Broker 可用状态 | 不作为 Linux 必备；可改为 Linux 平台能力诊断 |
| `admin_list_tasks` | 列本机预批准的固定管理员自检任务 | 不直接移植 |
| `admin_run_task` | 仅执行预批准固定自检任务 ID | 不直接移植 |
| `admin_get_output` | 读取本会话管理员任务结果 | 不直接移植 |
| `admin_cancel_task` | 请求取消本会话管理员任务 | 不直接移植 |
| `secure_desktop_probe` | Windows Winlogon 桌面只读兼容性探测 | Linux 不适用 |
| `secure_desktop_probe_output` | 获取上述探测结果 | Linux 不适用 |
| `secure_desktop_probe_cancel` | 取消上述探测 | Linux 不适用 |

原版管理员任务范围是固定身份自检，并非可供开发的通用管理员命令；不能为了“更强”在板上补成公网可调用的 `sudo`/root shell。

### Windows 普通桌面 Computer Use（11 项）

| 工具 | 原版用途 | Linux 去向 |
|---|---|---|
| `desktop_list_windows` | 枚举可见窗口 | X11 后端重建 |
| `desktop_acquire` | 独占目标窗口并聚焦、建立约 120 秒租约 | X11 后端重建并绑定目标身份 |
| `desktop_release` | 释放租约及输入状态 | X11 后端重建 |
| `desktop_screenshot` | 捕获目标窗口 PNG + 尺寸 | X11 实机验收，不直接套 Windows 截图回退 |
| `desktop_wait_window` | 等待同进程或指定 PID 的精确标题窗口并接管/截图 | X11 分阶段重建 |
| `desktop_move` | 窗口相对坐标移动鼠标 | X11 分阶段重建 |
| `desktop_click` | 有焦点/目标守卫的点击 | X11 分阶段重建 |
| `desktop_drag` | 窗口内限时拖拽及失败释放 | X11 后期重建 |
| `desktop_scroll` | 在窗口内滚动 | X11 分阶段重建 |
| `desktop_type_text` | 文本输入，原版最多 200 UTF-16 单元/次 | X11 重建；中文输入另测 |
| `desktop_press_keys` | 短暂按下并释放快捷键 | X11 分阶段重建 |

### Windows UI Automation（7 项）

| 工具 | 原版用途 | Linux 去向 |
|---|---|---|
| `uia_list_windows` | 为 `desktop_acquire` 枚举窗口 | 可兼容别名；避免两套独立列表冲突 |
| `uia_dump_tree` | 输出目标窗控件树和短期元素引用 | 由 AT-SPI 实际能力重建，不能等同 Windows UIA |
| `uia_find_elements` | 按名称/AutomationId/控件类型查元素 | Linux 选择器需要新定义并有边界 |
| `uia_invoke` | InvokePattern | 按目标应用支持的 AT-SPI Action 重建 |
| `uia_toggle` | TogglePattern | 按 AT-SPI 状态和动作验证后实现 |
| `uia_set_value` | 非密码可编辑控件 ValuePattern | 按 AT-SPI EditableText 等能力验证后实现 |
| `uia_click_element` | 对已检查元素中心点击 | 必须保留目标租约/窗口/可见性验证 |

**不计入上面 34 项**：独立的 `LocalBridge-UIA/server.cjs` 是第二个 MCP 服务，另有 `powershell_exec` 等工具；它无主网关的令牌保护、可能开放公网，**不得直接并入 Linux 的公开能力**。本次用于读取 Windows 工作区的 `arena-local-mcp` 又是第三个独立服务，其 `find_files`、`search_files` 和分页 `read_text_file` 为可借鉴的工具语义，不代表原版 LocalBridge 已实现它们。

## 2. 为“远程 Coding RK3588”建议新增/强化的工具

原则：原版 6 个文件/命令工具只是基础。更强的开发体验主要靠**安全检索、局部编辑、差异审查、可追踪的构建/测试和环境诊断**，而不是无条件开放更高权限。下表是**设计目标，非已实现清单**；具体输入输出/限制应在 M1 设计并经用户确认。

| 优先级 | 拟新增/改进能力 | 建议工具/语义 | 要点和守卫 |
|---|---|---|---|
| P0 | 工作区目录与文件索引 | `find_files`（glob）、增强 `list_directory` | 遵守 `.gitignore`/排除 `node_modules` 等大目录；最大深度、结果数和时间限制；不能沿符号链接跳出根目录 |
| P0 | 代码内容搜索 | `search_files`（字面量/regex、包含 glob、行号、少量上下文） | 大文件/二进制跳过；限制输出；不自动搜索凭据目录；结果以相对路径呈现 |
| P0 | 大文件精确阅读 | `read_file` 增加 `start_line/end_line/max_bytes`，返回 total_lines/has_more/version | 仍保留一致的 SHA-256 版本；新旧客户端参数兼容；避免把大仓库全文塞入模型上下文 |
| P0 | 安全局部修改 | `apply_patch`（或带精确版本前提的分块替换）+ `diff_preview` | **强制 expected_version**；校验 hunks、路径、编码；原子写、变更摘要；冲突即失败，超时后先检查文件不盲重试 |
| P0 | 项目结构操作 | `make_directory`；受控 `move_path` / `delete_path` 后置 | 新建目录不应借不受限 shell 绕过文件边界；移动/删除是高风险，加入显式授权、版本/预览与回滚策略后再开放 |
| P0 | Git 只读协助 | `git_status`、`git_diff`、`git_log`/分支信息 | 仅在指定仓库工作树；限制输出；不随便把 token、`.git/config` 或凭据回传 |
| P0 | 环境与权限诊断 | `system_info`/`capabilities` | 只读返回架构、发行版、Node、会话桌面、MCP 状态、磁盘余量摘要；避免泄露敏感环境变量 |
| P1 | 受控构建、测试与输出 | 增强 `run_command` + `get_command_output`，或 `run_task` + `task_output` | 新建非公网工作区默认开启（2026-10-08 所有者决定），公网共享其权限；任务限并发/CPU/内存/时间/输出，进程树取消；构建脚本仍可能产生副作用，不能冒充沙箱 |
| P1 | 工作区管理 | `workspace_list`、`workspace_permissions`、工作区状态/拒绝原因 | 每个工作区独立随机凭据；按工具细分 read/write/task/desktop；可轮换、撤销、审计 |
| P2 | 代码符号导航 | 可选 `code_symbols`、`references` 或 LSP 集成 | 要先选语言/索引器，不在首版假装所有语言通用；不允许索引越界或后台无限吃内存 |
| P2 | 图形开发辅助 | X11 `desktop_*`，AT-SPI 控件能力 | 对真实板上 IDE/终端或目标应用做分阶段验收；图形输入不是远程编码所必需的 M2 前置项 |

**不要误把工具数量当质量**：一个无保护的 `bash_exec` 虽然“万能”，却会摧毁工作区隔离。更强的 MCP 应体现为可搜索、可分页、可局部提交、有权限边界和可恢复的工具组合。

### 首版 P0 建议公开的工具子集（设计，不代表实现）

- 基础：`connection_info`、`workspace_info`、`list_directory`、`find_files`、`search_files`、`read_file`、`write_file`、`apply_patch`、`git_status`、`git_diff`、`system_info`。
- 分开授权：`run_command`、`get_command_output`、`cancel_command`；默认禁用，启用须本机确认。`make_directory` 可随写权限一同授权；`delete_path`、`move_path` 不在首版默认集合。
- 之后依据板上验收加入 `desktop_*`、AT-SPI 工具；Windows 管理员/UAC 系列不发布。公网访问需另行审批，默认只监听 127.0.0.1。

## 3. 成功验收与实施次序

**Coding MVP（先于桌面）**：板上真实 HTTP MCP initialize/tools/list；在选定的测试仓库可列目录、glob 找文件、搜索文字、分页读取、获得 SHA-256、局部补丁；旧版本冲突拒绝；越界/符号链接/凭据路径拒绝；Git status/diff 正确；命令禁用时拒绝；撤销 token 和急停后拒绝新调用。真实测试记录每条均附命令/工具名、结果，不以 Windows 原版测试替代。

**下一阶段**：命令/测试任务按工作区授权并限制资源，结果按会话归属，客户端网络错误后不自动重放写操作。板上图形电脑控制在完成编码 MVP 之后逐步验收。

**工程步骤**：M1 只读核对原版六项核心工具的边界和现有 Windows MCP 的 `find_files/search_files` 行为（作为设计参考、不是复刻漏洞）→ 设计 Linux 新工具 schema、性能与权限限制 → M2 在新目录实现独立 Node 服务与自动化测试 → 用户在板上手动实测 → M3/M4/M5 桌面与 AT-SPI。

## 4. 未决策项（下次问用户）

1. **首个交付物是否以“远程 Coding MCP（搜索 + 分页 + 局部补丁 + Git 只读 + 受控命令）”为核心，桌面 GUI 第二阶段？** 当前按此建议排序，需用户确认。
2. `run_command` 是否必须在第一版开放给远程 Agent？建议代码完成后由板子本机用户逐工作区手动授权，绝不默认开放；是否可以先只读/检索后再启用。
3. 首期面向哪些代码语言/构建工具？例如 Node、Python、C/C++、Rust、Docker 等，用于确定任务模板和必要的索引器，不要推测用户仓库内容。

**当前状态**：新目录已有 `src/{files,search,config,setup,git,audit,server}.cjs`，在本机 loopback HTTP MCP 注册 **10 项**工具（8 项文件/连接能力 + Git 只读 2 项）。已具备默认只读的本机配置、glob、字面量搜索、分页读、版本写入/精确补丁、Git 差异，以及本机 CLI 凭据轮换/禁用/开启写权限和不记录令牌/正文的基础审计。**尚未实现** 远程任务/通用 shell、regex、`.gitignore`、X11、AT-SPI、权限 GUI 或公网；自动化测试 **13/13** 已在隔离 Linux x86 / Node 20 和 RK3588 Linux arm64 / Node24 双环境通过，板上 `npm run check` 也通过；用户报告私有测试配置校验通过、仅 loopback 服务启动/healthz 成功；用户报告本机 MCP 工具会话 PASS、DELETE 2xx、退出码 0，随后停机且 6793 无监听；远程与真实开发工作流仍待验收。用户板上已确认官方 Node v24.21.0 arm64 包哈希、解压和 `linux arm64` / npm 11.19.0 运行；**Linux MCP 项目已 SCP 到板上 `~/soft/LocalBridge-Linux-RK3588`，两个关键文件哈希匹配；已安装依赖并通过板上自动化测试，用户报告本机健康检查成功且用户报告本机 MCP 工具烟测通过，但远程开发尚未验收；根目录权限 0707（其他用户可写）；用户表示可接受，但不可信同机账号仍可能篡改代码，项目内只读权限清点已返回多项 0707 目录和 0664 文件，但回传截断，仍存本机篡改风险**。实际进度以 `PROJECT_PLAN.md` 为准。
## 4. 公网 Coding 优先增量（设计，不代表已注册）

参考 `docs/REFERENCE_BRIDGES_REVIEW.md`。发布面仍只含已实现的 10 工具，无 `run_command`/桌面；公测凭据仅指向专用无机密只读工作区，且要独立撤销。Coding 体验下一批候选：遵循 `.gitignore`/排除清单、受限正则与批量分页读、C/C++/Python 的 clangd/pyright（或等价工具）可用性探针、Git 只读误差测试、已授权版本写入在独立测试根中的冲突/回滚验证；一切新工具须分别实现、测试、登记，不能因 ShunCode 提供 LSP/终端就称 Linux 已具备。命令/任务未来必须在板上本机逐工作区授权、限制可执行项与资源，绝不能照搬参考 Windows 任意 shell。
