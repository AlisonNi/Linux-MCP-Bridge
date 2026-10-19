# LocalBridge MCP — R3 第三轮回归测试与 Agent 使用体验评估

- 测试时间：2026-10-15（远端启动快照 `2026-10-15T02:15:00.158Z`）
- 客户端：ChatGPT / GPT-6；用户指定 `mcp-test` 插件，通过真实远端 MCP 工具执行
- 版本：`0.5.2-dev`；`agentExperienceVersion=5`（R2=4、R1=3）
- **R3 关键构建指纹**：`sha256:5fa7f5442d7ed005e3a85a4914cf6f098dcda57fe3e7042571818babb00ab958`，`sourceFileCount=24`，Node `v24.21.0`。`sourceId` 是启动时的源码快照摘要，**不是** Git commit 或依赖安全证明。
- runtimeInstanceId：`4584fcb5-a771-4637-8b77-ebbee91ffffb`
- workspace：`/home/cat/Projs/yolo`（只读现有项目）；`commandMode=sandbox`、`hostShellAllowed=false`；`/tmp` 和 `/dev/shm` 均按每条命令隔离。
- 安全：全部写入、Git 初始化及 Python 执行发生在单次命令的独立 `/tmp` 测试目录，退出使用 `trap` 删除；从未编辑 LocalBridge 或原项目。工作区文件工具只读、搜索和 `apply_patch(dryRun=true)`。未发起联网操作。

## 1. MCP 连接与工具发现

成功调用 `connection_info`、`workspace_info`，实际重新发现 16 个工具：

`connection_info`、`workspace_info`、`list_directory`、`find_files`、`search_files`、`read_file`、`write_file`、`apply_patch`、`git_status`、`git_diff`、`list_skills`、`get_skill`、`run_command`、`get_command_output`、`cancel_command`、`list_commands`。

已调用并证实运行的工具包括：连接/工作区、目录、文件查找及内容搜索、只读 Git、分页读取、补丁 dry-run、Shell、命令查询；`write_file` 仅执行路径拒绝检查。`list_skills`、`get_skill` 实际发现并读取 `rk3588-safe-edit`。`cancel_command` 本轮最终状态因桥接调用失败未完成验证，详见下文。

新版变化：`buildInfo` 新增构建指纹、文件数量、捕获时间及 Node 版本，使部署版本可比。服务的 `version` 仍是 `0.5.2-dev`，不能单独用于识别发布。

## 2. R2 问题逐项复测

| ID | R2 结论与复测对象 | R3 证据 | R3 判定 |
|---|---|---|---|
| **LB-001** | 短输出被 `list_commands` 误报截断；R2 已解决 | R3 短命令（`exit 7`，20 字符）在 run/list/get 均 `outputTruncated=false`、`outputBufferTruncated=false`；71,001 字符大输出正确标记 retained-buffer=true，且 `truncationScope` 分别为 `retained-buffer` 和 `response` | **已修复，持续通过** |
| **LB-002** | 单命令 `/tmp` 私有、文件工具只接受 workspace-relative 路径；R2 部分解决 | R3 `workspace_info.commandSandbox.temporaryFiles` 继续为 `private /tmp and /dev/shm for each command`；`write_file(path="/tmp/localbridge-r3-rejected.md",expectedVersion="new")` 被 `PATH_DENIED` 拒绝；长任务使用单次命令中的私有 `/tmp` 工作流完成 | **部分修复：文档更清晰，限制仍存在**。本轮未用两个命令重新验证隔离文件的不可见性，符合已声明策略 |
| **LB-003** | 各领域错误被客户端包装为 `INVALID_ARGUMENT` | `ENOENT`、`GIT_ERROR`、`PATH_DENIED`、`STALE_FILE`、`PATCH_CONFLICT`、`INVALID_REGEX`、`JOB_NOT_FOUND` 均出现同样的 `INVALID_ARGUMENT: ... RuntimeException: ... TextContent(...)` | **仍然存在**（服务层还是 ChatGPT 桥接层造成尚不明确） |
| **LB-004** | `git_diff.clean` 容易与仓库 clean 混淆；R2 通过新增 `diffEmpty` 解决 | R3 实仓库 `rknn_yolo_world_demo`：`git_status.clean=false`，`status="?? .usage.md.swp\n"`；`git_diff.diffEmpty=true`、兼容别名 `clean=true` | **已修复，持续通过**。未追踪文件不是由测试创建 |
| **LB-005** | 运行中 cancel，R2 已通过 | R3 发起活跃任务取消的组合调用时工具桥接层返回 `Script error: The tool failed internally.`，随后 `list_commands` 重试同样失败；未获得可靠的 jobId / cancel 返回，因此不假定已取消，也不推测远端进程状态 | **无法验证（工具桥接失败；不是已证实服务缺陷）** |
| **QA2-003** | 缺少可比较的稳定构建标识 | `connection_info.buildInfo.sourceId` 为上述完整 SHA-256，含捕获时间、源码文件数和 Node 版本 | **已修复**（源码指纹已足以区分部署源码快照） |
| **QA2-004** | 文件工具实际写入/版本冲突防护 R2 因 `/tmp` 限制未测 | R3 仍被相同安全边界限制；仅复测过期版本和补丁锚点 dry-run | **无法验证（测试覆盖限制，不是失败）** |

## 3. 核心回归测试证据

| ID | MCP 工具 / 场景 | 预期 | R3 实际 | 状态 |
|---|---|---|---|---|
| R3-01 | connection/workspace | 正确披露版本、权限、sandbox | agentExperienceVersion=5，sourceId 返回，命令被 sandbox 限制 | 通过 |
| R3-02 | list_skills/get_skill | 可发现读取安全编辑指导 | 成功读取 `rk3588-safe-edit` | 通过 |
| R3-03 | list_directory/find_files | 可浏览旧项目，不修改内容 | 返回项目目录，glob 找到 3 个 Markdown 文件，`truncated=false` | 通过 |
| R3-04 | search_files | 有命中行号和截断警告 | `YOLO-World` 取 5 条，`truncated=true`、`reason=RESULT_LIMIT` | 通过 |
| R3-05 | read_file 分页 | SHA-256+页码与续读 | 1—3 行，`nextStartLine=4`，`hasUtf8Bom=false` | 通过 |
| R3-06 | read_file 小 maxBytes | 不截断行且报告原因 | `LINE_LIMIT: first selected line exceeds maxBytes` | 通过 |
| R3-07 | apply_patch(dryRun) | 有 proposedVersion、不落盘 | 返回 proposed SHA-256、bytesBefore/After、`hunksApplied=1,dryRun=true` | 通过 |
| R3-08 | apply_patch 过期 SHA | 拒绝，原文件不受影响 | `STALE_FILE` | 通过 |
| R3-09 | apply_patch 错误 anchor | 明确冲突位置 | `PATCH_CONFLICT: hunk 1 oldText has 0 exact matches` | 通过 |
| R3-10 | read_file 缺失 | 报告不存在 | 内部 `ENOENT`，外层 `INVALID_ARGUMENT` | 功能通过、体验问题持续 |
| R3-11 | read_file 路径逃逸 | 拒绝工作区越界 | `PATH_DENIED` | 通过 |
| R3-12 | write_file /tmp 绝对路径 | 遵守工作区访问策略 | `PATH_DENIED: workspace-relative path required` | 通过（不代表实际写入覆盖已测） |
| R3-13 | git_status/git_diff | 区分 untracked 与 diffEmpty | untracked swap 文件被 status 检出；`diffEmpty=true` 不误代表整个仓库 clean | 通过 |
| R3-14 | git_status 非仓库 | 不错误返回 clean | `GIT_ERROR: fatal: not a git repository` | 通过 |
| R3-15 | search_files 非法 regex | 拒绝并解释 | `INVALID_REGEX ... Unterminated character class` | 通过 |
| R3-16 | get_command_output 不存在 jobId | 明确 job 无效 | `JOB_NOT_FOUND` | 通过 |
| R3-17 | run_command 非零退出，分流 | exit 7、stdout/stderr 可分辨 | job `c4672549-3387-4c09-84a7-ead91ca8f445`，`exitCode=7`，两个流各有文本 | 通过 |
| R3-18 | list/get 短日志 | 不误报丢失 | 总 20 字符，截断标记全 false | 通过 |
| R3-19 | 71,001 字符日志 | 限额与实际丢失均明确 | job `55e64564-58cb-4bf4-a440-fe2be3179953`，`outputBufferTruncated=true` | 通过 |
| R3-20 | get_command_output(tailChars=0) | 隐藏正文但留状态 | `outputIncluded=false`、`outputTruncated=true`、`outputBufferTruncated=false` | 通过（契约一致） |
| R3-21 | Python + Git 真开发流程 | 注入 bug、精准失败、修复、测试、差异、两次提交 | job `b7c1f5be-13c5-4ac2-8fc1-30d2214cb429`，`exitCode=0`，3 tests pass，CLI total=13.0，Git clean | 通过 |
| R3-22 | Python 初版 QA 脚本 | 严格核验所有单测 | 首次脚本自身的换行转义导致额外断言失败，过滤管道掩盖退出码，随后修正并重跑 | Agent 测试问题，已纠正，不计 MCP 缺陷 |
| R3-23 | 命令取消和超时组合 | 运行中取消返回 reason=cancelled；超时 reason=timeout | 最终组合工具调用出现调用层内部错误，之后的 list_commands 也失败 | 无法验证 |
| R3-24 | 文件工具真实 write/patch commit | 变更仅限 /tmp | 文件工具不接受绝对 /tmp，未在实际项目中绕过边界 | 未测试（安全边界） |
| R3-25 | 重启服务与跨会话作业恢复 | 按契约区分持久性 | 未主动重启服务；服务明确宣称 job 仅在进程内存持续 | 未测试 |

### R3 真实开发闭环（严格通过的二次测试）

远端执行 job `b7c1f5be-13c5-4ac2-8fc1-30d2214cb429`，用 `mktemp -d /tmp/localbridge-r3-replay.XXXXXX` 新建安全私有目录，脚本设置 `set -euo pipefail`，退出用路径匹配的 `trap` 自动清理。本场景没有让 MCP 文件工具写工作区，也没有执行网络操作。

1. 创建 CSV 库存工具、3 个 Python 单元测试、输入数据、README；Git init 和首次 commit。
2. 故意让 `total_price` 只累计单价而未乘数量。要求首次测试退出码**恰为 1**，且 `test_total` 唯一失败，另外两个用例均通过。
3. 使用 Python 精确匹配唯一锚点后替换公式；再次运行 `python3 -m unittest discover -s tests -v`，要求真实命令退出码为 0、运行 3 tests、存在 `OK`、没有 FAIL/ERROR。
4. 用 `git diff --check` 和 diff 断言正确的新行，CLI 的 JSON 精确等于 `{"total": 13.0}`。
5. 第二次 Git commit，检查恰好两次提交及仓库 clean，`find` 项目文件成功。
6. 远端完整日志给出 `EXPECTED_FAIL_ONLY_total=PASS`、`THREE_TESTS_EXIT0_AND_OK=PASS`、`DIFF_CORRECT=PASS`、`CLI={"total": 13.0}`、`GIT_TWO_COMMITS_CLEAN=PASS`、`LOCAL_SEARCH=PASS`、`R3_END_TO_END_VERIFIED=PASS`。`exitCode=0`，746+毫秒量级，仅作为本轮观察，非性能指标。

首次尝试 job `d61dbdb3-c404-4332-b809-a64d0831aa4c` 存在 Agent 测试脚本问题：换行转义导致负数校验用例失败，同时 grep 管道使整个 job 退出码为 0。该现象不能归咎于 MCP；更不能把首次执行当作三个测试通过，已用严格模式重新运行并确认。

## 4. 持续问题与本轮新增观察

### R3-001 / LB-003 / QA2-001 — 错误外层包装仍不利于机器处理（P2，已复现）

- **复现**：`read_file` 不存在路径；`git_status` 非 Git 目录；`apply_patch(dryRun=true)` 传过期 SHA；`search_files` 传非法正则 `[`；`get_command_output` 传不存在的 jobId。
- **实际**：各自内部 `ENOENT`/`GIT_ERROR`/`STALE_FILE`/`INVALID_REGEX`/`JOB_NOT_FOUND` 都以 `INVALID_ARGUMENT: Error code: INVALID_ARGUMENT; Error: RuntimeException: Error calling MCP tool: [TextContent(...)]` 形式交给 Agent。
- **期望**：客户端能获取稳定的领域错误码、分类、恢复提示及 retryable 标记，不需解析英文文本。
- **修复建议**：Codex 对比服务端原始 MCP error payload 与 ChatGPT 插件桥接输出，定位包装责任层后再改；标准化 `{code,message,retryable,hint,details}`，细分输入错误、资源不存在、权限、版本冲突和执行异常；不要在未定位前将责任一概归因服务端。

### R3-002 / LB-002 / QA2-002 — `/tmp` 私有导致跨命令开发流程受限（P2，已确认设计限制，非实现错误）

- 当前契约 `temporaryFiles="private /tmp and /dev/shm for each command"`；文件工具要求工作区相对路径，绝对 `/tmp` 返回 PATH_DENIED。
- 仅通过单个 `run_command` 在私有目录中完成完整项目。**不能声称跨 MCP 文件工具的创建、编辑、运行已经验证**。
- 建议新增带授权、TTL/归属标记和清理机制的持久测试 scratch API 或安全映射功能；不要取消现有 Sandbox 隔离。

### R3-003 — 用户可见工具桥接内部失败、阻断末尾取消/超时复测（P2，单次观察，归属未确认）

- **复现经过**：先后在本轮成功运行 `run_command`、`get_command_output`、`list_commands` 及复杂 Python/Git 测试。随后尝试 `run_command`→`cancel_command`→`get_command_output`→`run_command(timeoutSeconds=1)` 组合；这一层整体返回 `Script error: The tool failed internally.`。随后独立调用 `list_commands({})` 同样返回内部错误。
- **未获得**：可靠的中间 jobId、cancelRequest、最终状态及 traceback，因此**不可声称服务端崩溃、取消失败或残留任务**；也可能是客户端 Code Mode 网关暂时异常。
- **建议**：结合桥接、服务端日志和请求 ID 对照，并提供调用层失败时的可诊断错误和 job 恢复通道。下一轮在连接正常时独立、顺序重试这组用例。必要时调查是否与长时间会话、并行工具组合有关，但目前没有因果证据。

### R3-004 — Agent 编写的 QA 测试脚本可能产生假阳性（质量流程问题，不计 MCP 缺陷）

- 首次设计中带错误换行转义的测试文件和 `pipe | grep` 隐藏了部分失败；job exitCode=0 不能代表所有单测通过。
- 已改用 `set -euo pipefail`、直接校验 `unittest` 真实退出码、指定精确通过数量与失败项，并在修复后的二次测试中全部通过。
- 建议 Codex 的验收脚本也避免 `pytest | grep` 等掩盖失败的管道，优先核对原始退出码和断言总数。

## 5. R2 → R3 对比

| 维度 | R2 | R3 |
|---|---|---|
| 服务协议版本 | 4 | 5 |
| 启动源码标识 | 不存在 | **新增 buildInfo.sourceId，已解决版本追踪需求** |
| 日志截断 | 已修复 | 继续通过 |
| Git diffEmpty | 已修复 | 继续通过 |
| 错误包装 | 遗留 | **仍存在** |
| `/tmp` 跨工具持续性 | 受限 | **仍受限，契约明确** |
| Python/Git 多步开发 | 通过（单次 /tmp job） | 严格验证后继续通过（单次 /tmp job） |
| 运行中取消 | R2 实际通过 | **本轮桥接失败，无法验证；不得判退化** |
| MCP 文件真实写入 | R2 未测 | 同样未测（安全边界） |

**本轮没有可确认的服务端功能退化。** 存在一次工具桥接内部失败，但归属、影响范围和可复现性尚不明。

## 6. 给 Codex 的下一轮改进清单

1. **P1 调查优先级**：对照 MCP 原始错误和插件桥接异常，消除 LB-003 的通用 INVALID_ARGUMENT 包装；同时排查 R3-003 末尾内部失败，但不可在没有后台证据时当作已复现服务端 Bug。
2. **P1 产品能力**：实现可明确授权、拥有生命周期和清理策略的持续 QA Scratch 工作区，用来支持安全的多调用开发和文件 API 回归。
3. **P2 安全与质量**：保留 `hostShellAllowed=false` 的管理员控制、私有 `/tmp` 隔离和 SHA-256 的 CAS 保护。补充专门的文件 API 写入回归 fixture，但须先取得用户对对应工作区路径的授权。
4. **P2 可靠性**：在可读取 jobId 的条件下分别验证取消运行中作业、超时、重复取消和跨会话 get_command_output；记录 client invocation、server jobId 与最终状态，不重复提交不确定命令。
5. **P2 可观测性**：保持 `buildInfo.sourceId`、`truncationScope`、`diffEmpty` 等新增良好字段；考虑稳定的请求/错误关联 ID，方便独立 Agent 回归对照。

## 7. 综合评价与局限

**结论：R3 的可验证部分表明 LocalBridge 仍能够执行受控的非交互式远程开发流程。** Python 错误定位、修复、测试及 Git 管理的真实完整闭环通过；连接、搜索、分页、CAS dry-run、非零退出和日志元数据继续正常。源码快照指纹是直接可观察的新改进。

距离稳定的长期 Agent 开发体验仍有两项明显缺口：结构化错误语义和安全、持续的跨调用测试目录。不能把 R3 最后出现的工具调用失败当成已定位的服务端故障，也不能据此断言原有成功的取消/超时功能发生退化。因用户限定写入必须在 `/tmp`，文件工具实际写入继续未测试；重启、跨会话 job 恢复和生产级并发稳定性也没有验证。

**建议下一轮先定位 R3-003 与 LB-003，再在授权隔离工作区补全文件工具真实写入场景。**

### 关键证据与 jobId

- `c4672549-3387-4c09-84a7-ead91ca8f445`：短命令 stderr/stdout，exit 7，20 字符。
- `55e64564-58cb-4bf4-a440-fe2be3179953`：71,001 字符大输出、缓冲区截断。
- `d61dbdb3-c404-4332-b809-a64d0831aa4c`：初版 Agent 测试脚本存在假阳性风险（已识别，非服务缺陷）。
- `b7c1f5be-13c5-4ac2-8fc1-30d2214cb429`：严格版 Python/Git 开发流程成功，exit 0。

**测试安全承诺**：没有改动项目代码、配置和真实 Git 内容。临时开发项目采用独立 `/tmp` 目录及 `trap` 清理，没有主动操作网络或敏感文件。
