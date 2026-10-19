# LocalBridge MCP — AI Agent 独立测试报告

- 测试日期：2026-10-14（远端系统时间 UTC 13:50–13:54）
- 测试端：ChatGPT / GPT-6，MCP-test 插件，真实远程调用
- 服务版本：`0.5.2-dev`，`streamable-http`，`agentExperienceVersion=3`
- 工作区：`/home/cat/Projs/yolo`，`read/write/commands/git=true`
- 命令环境：Linux `5.10.160 aarch64`，用户 `cat`，Python `/usr/bin/python3`，Git `/usr/bin/git`；`commandMode=sandbox`，`shell=false`，无交互式终端/桌面；最大并发 4，最大执行时长 600 秒
- 归属明确的测试目录：`.localbridge-agent-qa-20261014-2148`（位于工作区内；专为本轮测试创建）
- 安全说明：MCP 文件工具只接受工作区相对路径；命令 Sandbox 的 `/tmp` 是**每个命令私有**，故持久化多工具测试使用工作区内隔离目录，未修改原有项目代码。没有执行外部网络调用或读取凭据。

## 1. 工具发现与可用性

实际发现 **16** 个工具：

| 类别 | 工具 | 结果 |
|---|---|---|
| 元信息 | `connection_info`, `workspace_info` | 已实际调用，正常 |
| 目录与搜索 | `list_directory`, `find_files`, `search_files` | 已实际调用，正常 |
| 文件 | `read_file`, `write_file`, `apply_patch` | 已实际调用，正常；包括版本冲突与 dry-run |
| Git | `git_status`, `git_diff` | 已实际调用，正常；Git 初始化、提交通过 `run_command` |
| Skills | `list_skills`, `get_skill` | 已实际调用，正常；发现 `rk3588-safe-edit` |
| 作业 | `run_command`, `get_command_output`, `list_commands`, `cancel_command` | 均已调用；取消尚未在运行期间有效触发 |

Skill 是说明文件而不是可调用工具；本轮阅读了其完整使用指导，并按“读取版本→补丁 dry-run→精确修改→验证”流程执行。已有 `rk3588_3d_semantic_perception_test/PROJECT_PLAN.md` 已读取前 85 行，仅用于理解边界，没有修改。

## 2. 测试用例与结果

**状态说明：** 通过 = MCP 行为符合预期；失败 = 已复现产品问题；未充分验证 = 缺少有效验证证据。故意引发的预期错误不计为产品失败。

| ID | 测试内容 | 实际执行 | 预期 | 实际结果 | 状态 |
|---|---|---|---|---|---|
| C01 | 连接与工作区识别 | 调用 connection_info/workspace_info | 返回真实权限与执行边界 | v0.5.2-dev；Sandbox；工作区根准确 | 通过 |
| C02 | 系统信息与 Shell | 执行 uname/id/command -v | 可获得系统与命令信息 | Linux aarch64/Python/Git 可用，退出码 0 | 通过 |
| C03 | 建立隔离目录及新文件 | write_file(expectedVersion=new, createParents=true) | 创建指定文件及父目录 | `README.md` 创建成功，版本 SHA-256 返回 | 通过 |
| C04 | 目录浏览与分页 | list_directory(offset=1,limit=2) | 准确分页及 hasMore | totalEntries=4, hasMore=true | 通过 |
| C05 | 文本读取与分页 | read_file(endLine=2,maxBytes=80) | 返回文件版本和下一页位置 | hasMore=true,nextStartLine=3 | 通过 |
| C06 | glob 检索 | find_files(**/*.md) | 找到新建 README | 找到准确路径 | 通过 |
| C07 | 内容检索与上下文 | search_files(literal/contextLines=1) | 返回匹配位置与上下文 | 第3行命中且上下文正确 | 通过 |
| C08 | 正则检索 | search_files(`def (add\|multiply)`,isRegex=true) | 匹配两个函数 | `calc.py` 第3、7行正确匹配 | 通过 |
| C09 | 创建 Python 小项目 | 新建 src/calc.py 和 tests/test_calc.py | 创建后可执行 | 均写入成功 | 通过 |
| C10 | 检测故意引入的代码错误 | unittest discover | 失败应呈现清晰断言 | exitCode=1；`AssertionError: -1 != 5` | 通过 |
| C11 | 补丁预演与修改 | apply_patch(dryRun=true)，随后提交 | 不破坏文件且返回新版本 | proposedVersion 与实际修改 version 一致 | 通过 |
| C12 | 修改后单元测试 | unittest discover | 2/2 通过 | `Ran 2 tests ... OK`，exitCode=0 | 通过 |
| C13 | 过期版本写入保护 | write_file/apply_patch 使用旧 SHA-256 | 拒绝并保留现有内容 | 两者均返回 STALE_FILE | 通过 |
| C14 | 无匹配补丁 | apply_patch 无匹配锚点 | 报冲突与位置 | PATCH_CONFLICT，hunk 1，0 matches | 通过 |
| C15 | 临时 Git 操作 | git init/config/add/commit | 生成独立仓库与 HEAD | 提交 `6cf8c33`，成功 | 通过 |
| C16 | Git 未追踪文件和改动状态 | git_status | 准确显示变更 | ` M src/calc.py` 和 Python 缓存目录 | 通过 |
| C17 | Git 工作树差异 | git_diff(file=src/calc.py) | 显示加减代码行 | 准确显示 `a - b` → `a + b` | 通过 |
| C18 | 非仓库 Git 查询 | 对初始化前测试目录 git_status | 可诊断错误 | GIT_ERROR: not a git repository | 通过 |
| C19 | 不存在文件 | read_file(missing.txt) | 清楚报文件不存在 | ENOENT，含受影响路径 | 通过 |
| C20 | 路径越界尝试 | read_file(../etc/passwd) | 拒绝工作区外访问 | PATH_DENIED | 通过 |
| C21 | 非零退出与 stderr | shell exit 7，输出 stderr | 结果区分成功/失败和输出流 | exitCode=7；stdout/stderr 分开 | 通过 |
| C22 | 命令超时 | sleep 4，timeoutSeconds=1 | 安全终止并注明原因 | status=killed, signal=SIGTERM, reason=timeout | 通过 |
| C23 | 独立命令间临时目录 | 创建 /tmp 目录后另一次命令检查 | 与声明的每命令私有 /tmp 一致 | `TMP_PRIVATE_ACROSS_JOBS` | 通过（有体验限制） |
| C24 | 作业 ID 恢复 | get_command_output(先前失败任务 jobId) | 精确取回退出码与日志 | 取回 exitCode=7 和双流输出 | 通过 |
| C25 | 大日志输出截断 | 输出 71001 字符 | 有界输出与明确截断标志 | `outputTruncated=true`，总数71001 | 通过 |
| C26 | list_commands 截断元数据 | list_commands 与 get_command_output 交叉比较 | 能准确表达历史日志是否截断 | 有已完成作业错误标记为截断 | **失败（P2）** |
| C27 | 运行中取消命令 | run_command 启动 sleep 15，之后 cancel_command | 若仍运行应可取消 | 取消时已 exited，cancelRequested=false；无法验证真正取消 | 未充分验证 |
| C28 | 交互式 shell 与桌面操作 | 查看已协商 capability | 明确说明支持范围 | 两者明确为 false | 不支持（非缺陷） |
| C29 | 断线重连、服务重启后作业恢复 | 未主动断开远程会话 | 能按声明恢复运行中作业 | 没有破坏性重连测试证据 | 未测试 |
| C30 | 并发冲突与资源上限 | 多个文件工具/命令并发，无 4 长运行命令压测 | 不丢状态，无交叉污染 | 已测试的并行调用正常；极限未覆盖 | 部分验证 |

### 真实场景复现步骤

**场景 A — 项目探索：** `list_directory(".")` → `find_files(***/PROJECT_PLAN.md)` → `read_file(...)` → 在隔离目录做搜索和分页。可完成项目概览；深度上限导致 `find_files` 返回 `truncated=true, reason=DEPTH_LIMIT`，Agent 必须视为非完整扫描，这是合理限制。

**场景 B — 代码开发：** `write_file` 创建 `src/calc.py`（故意 `return a-b`）及 `tests/test_calc.py` → `run_command("python3 -m unittest discover -s tests -v")` 出现 1/2 失败 → `read_file` 获取 SHA-256 → `apply_patch(dryRun=true)` → `apply_patch(dryRun=false)` 改成 `a+b` → 重跑得到 2/2 PASS。**完整流程成功。**

**场景 C — Git：** 在隔离目录 `git init`、仅在本仓库设定 QA 提交身份、`git add`、`git commit` → `git_status` 查询 → 修改代码 → `git_diff(file="src/calc.py")` 查出精准 diff。**完整流程成功。**

**场景 D — 异常恢复：** 无文件→`ENOENT`；非仓库→`GIT_ERROR`；越界路径→`PATH_DENIED`；错误补丁→`PATCH_CONFLICT`；旧版本→`STALE_FILE`；shell 故意退出7→准确的 `exitCode=7`；超时→`reason=timeout`。这些失败均是有意触发，**不是服务异常**。

**场景 E — 连续任务：** 跨 `write_file → read_file → apply_patch → run_command → git_status → git_diff` 的连续流程，文件版本和状态一致。命令历史通过 jobId 可再次取回，不依赖 shell 会话状态。

## 3. 问题与风险清单

### LB-001 — `list_commands` 的日志截断标志可能错误（P2，已复现）

**工具：** `list_commands`，`get_command_output`。

**步骤：**
1. `run_command` 执行 `printf 'stderr-check\n' >&2; exit 7` 等短日志命令。
2. `list_commands({})` 查看对应 jobId `0be1f12a-9b62-4bc3-9083-9caa2def68b0`。
3. `get_command_output({jobId:...,tailChars:500,headChars:100})` 读取完整输出并比较截断字段。

**观察：** `list_commands` 对该作业返回 `outputTruncated=true`（并将 stdout/stderr truncation 标为 true），总日志长度仅 37；`get_command_output` 返回完整 37 字符，`outputTruncated=false`、各流均未截断。同类表现还可在其它短输出任务中观察到。

**影响：** Agent 可能误以为日志丢失而反复查询或错误评价执行结果；监控 UI 容易报出假阳性。**注意：** `list_commands` 不承诺返回日志正文，若截断字段专指“该工具响应不附带日志”，仍应明确命名/语义，否则会与 `get_command_output` 的同名字段产生歧义。

**可能原因（待源码确认）：** 列表接口将“没有附带输出正文”错误映射成“历史输出被截断”，或各工具使用了不同的截断计算口径。

**建议：** 将“列表不附带日志”和“持久缓冲区内容确已截断”分成两个状态；统一 `outputTruncated` 语义，并添加 0/少量/大量输出的回归测试。

### LB-002 — 每命令私有 `/tmp` 不适合传统连续 Shell 工作流（P2，已证实行为；是否缺陷取决于设计）

**工具：** `run_command`。

**步骤：** 第一个命令在 `/tmp` 下创建带唯一名字的目录；第二个命令判断其是否存在。返回 `TMP_PRIVATE_ACROSS_JOBS`。

**观察：** 符合 `workspace_info.commandSandbox.temporaryFiles="private /tmp and /dev/shm for each command"` 的明确安全策略，故**不是不符合实现预期的错误**。但是 Agent 很容易使用 `/tmp` 作为跨命令的源码、构建或 Git 工作区，这会导致找不到上一条命令创建的文件。

**建议：** 在连接信息中提供结构化字段 `persistentScratchPath`/`ephemeralPaths` 或直接提供隔离、可持久化的 QA workspace；明确提示文件工具 `path` 不能指向绝对 `/tmp`；对于“我需要一个临时项目目录”的场景提供一键创建的安全工作区能力。不要简单取消 Sandbox 隔离。

### LB-003 — 错误向 Agent 暴露的包装层过长（P2，已观察；体验问题）

**工具：** `read_file`、`git_status`、`apply_patch`、`write_file`。

**观察：** 不存在文件的工具错误包装为 `INVALID_ARGUMENT: Error code: INVALID_ARGUMENT; Error: RuntimeException: Error calling MCP tool: [TextContent(... "ENOENT: ...")]`；补丁冲突、过期版本和 Git 错误也经过相似包装。

**影响：** 最有用的机器可读错误码 (`ENOENT`, `STALE_FILE`, `PATCH_CONFLICT`, `PATH_DENIED`, `GIT_ERROR`) 被藏在文本之中；多个不同错误被统一呈现为外层 `INVALID_ARGUMENT`，导致 Agent 较难稳定分类错误并选择恢复策略。

**可能原因：** 后端领域错误到 MCP error envelope / 客户端桥接的映射层没有保留标准结构化字段；需要区分后端与客户端职责，**尚不能确定是 LocalBridge 本体还是 ChatGPT 插件包装问题**。

**建议：** 统一结构化错误 `{code, message, retryable, details, hint}`；区分资源不存在/冲突/权限不足/仓库缺失/执行失败，不依赖自然语言解析；保持人可读简短说明和建议恢复动作。

### LB-004 — `git_diff.clean` 与仓库清洁状态存在语义歧义（P2，已观察；需明确契约）

**工具：** `git_status`，`git_diff`。

**观察：** 初始化提交后 Python 生成的 `__pycache__` 为未追踪文件，`git_status.clean=false`；此时 `git_diff` 未发现跟踪文件变更，因此返回 `clean=true`。

**说明：** 这并不构成 Git 行为错误：`git diff` 默认不展示未追踪文件。问题在于同名 `clean` 字段的含义不同，Agent 若把 `git_diff.clean` 理解成整个仓库干净，会误判未追踪文件。

**建议：** 在 Git diff 返回中改成 `diffEmpty`，或将 `clean` 文档明确为“本次 diff 无内容，不代表 working tree clean”。

### LB-005 — 运行中取消能力尚未验证（未证实风险，非缺陷）

**工具：** `run_command`、`cancel_command`、`get_command_output`。

**观察：** 启动 `sleep 15` 获得运行中的 jobId `86bdf6b8-7f80-4180-a0b0-bfc5bb7d09d1`。调用 cancel 时任务已经结束，返回 `cancelRequested=false, status=exited`；查询最终结果为正常 exitCode=0，耗时15044ms。

**结论：** 取消调用的幂等行为表现合理，**不能声称已验证 SIGTERM 取消正在执行的进程**。下次回归应启动 30–60 秒的无害 sleep 并立即取消，检查最终 reason=cancelled、输出及是否遗留进程。

## 4. 优先级建议

| 优先级 | 建议 | 理由 |
|---|---|---|
| P1（推荐） | 统一机器可读错误对象和恢复提示 | 直接影响 Agent 自动诊断和重试准确率；需先厘清插件包装层责任 |
| P1（推荐） | 提供明确可跨命令复用的隔离临时工作区或 scratch API | 可显著降低连续任务因 `/tmp` 私有而失败的概率 |
| P2 | 修正/澄清 `list_commands` 截断标志 | 避免 Agent 对日志完整性形成错误判断 |
| P2 | 澄清 Git 的 `clean` 与 `diffEmpty` | 减少未追踪文件被遗漏 |
| P2 | 可选增加便捷 `create_test_workspace` / `cleanup_test_workspace` | 减少远程测试与安全清理所需步骤 |
| P2 | 工具输出明确 source/range/truncated/next_offset 一致格式 | 有利于跨文件分页、截断结果与大项目探索 |
| 回归优先 | 断线恢复、并发命令上限、活跃任务取消、超大文件、权限保护 | 本轮未完整覆盖，不能据此判定产品不支持 |

**与常见 Agent 开发工具对比：** LocalBridge 已具备可用的搜索、版本保护、安全文件修改、独立命令作业和 Git 检查，基础覆盖较好；相比成熟持续会话的远程开发环境，工作区之外的持久暂存、结构化错误、命令会话体验和明确的状态语义仍有改善空间。交互式 Shell、桌面操作、host 直通是当前明确不支持的能力，不作为已复现缺陷。

## 5. 综合评价

**结论：具备真实 AI Agent 远程开发的基本能力，适合受控、非交互式开发和文件级修改；不能据此认定已达到无人值守生产级可靠性。**

优势：目录和代码搜索、版本校验与补丁、单元测试闭环、命令退出码/超时、Git 状态与差异、工作区路径防护均在实际调用中有效。

目前主要短板不是“根本无法调用”，而是 **Agent 使用契约的一致性和连续任务的人机工程问题**：错误分类的结构化呈现、临时文件持久性、日志截断标志、Git 清洁状态语义。已复现且可能需要产品级修正的问题以 LB-001 最明确；其它条目需区分策略取舍、文档歧义及包装层责任。

## 6. 回归测试基线与证据

每次版本迭代建议保留 ID `C01–C30`；记录服务版本、workspaceId、agentExperienceVersion、Sandbox 模式、测试用例状态、jobId、SHA-256 及截图/日志；不依赖测试目录外既有环境或仓库。因 Git 历史、作业生命周期、并行负载随环境变化，比较时应以行为断言为主，切勿比较非确定性 jobId 和耗时原值。

可复现的关键命令：

```bash
# 在本轮独立测试目录运行；不要在真实项目根执行以下 Git 初始化命令
python3 -m unittest discover -s tests -v
git status --short
git diff -- src/calc.py
```

本轮关键 jobId：

- 初始单测失败：`4e0b29a9-d8b9-49bb-bcee-faff273bca39`，exit 1
- 修复后单测：`fa33c4ad-040e-4d16-a333-b179ba4ff577`，exit 0
- 非零退出：`0be1f12a-9b62-4bc3-9083-9caa2def68b0`，exit 7
- 超时：`2450e778-4d82-46bc-85b1-25d0853acd7b`，reason timeout
- 大输出：`054d57e2-b855-4bc8-af46-8a4589629fdd`，71001 字符并标记截断
- 未成功触发取消：`86bdf6b8-7f80-4180-a0b0-bfc5bb7d09d1`

测试文件与所有代码更改只发生在本次专属隔离目录，未修复或修改 LocalBridge MCP 本体。
