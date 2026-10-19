# LocalBridge MCP — 第二轮回归测试与持续评估报告

- **测试日期**：2026-10-15（MCP 远端回传 UTC 时间）
- **客户端**：ChatGPT GPT-6，用户指定 `mcp-test` 插件，实际工具调用
- **服务**：`0.5.2-dev`；`streamable-http`；`agentExperienceVersion=4`（上一轮为 3）
- **运行实例**：`8aec81ad-bc95-4bf3-b564-49acf5301ba4`
- **工作区**：`/home/cat/Projs/yolo`，`read/write/commands/git=true`；`hostShellAllowed=false`；`commandMode=sandbox`
- **安全边界**：所有本轮写入、Python、Git 初始化和提交都在每条命令私有 `/tmp` 下进行；不修改已有代码/系统配置。MCP 文件工具对既有项目的调用仅限读取、搜索和 `apply_patch(dryRun=true)`。测试完成没有在项目文件夹留下本轮测试文件。
- **基线**：2026-10-14《LocalBridge-MCP-Agent-测试报告.md》中的 LB-001…LB-005、C01…C30。

## 1. 工具重新发现

新一轮实际可用的 **16 个** MCP 工具：`connection_info`、`workspace_info`、`list_directory`、`find_files`、`search_files`、`read_file`、`write_file`、`apply_patch`、`git_status`、`git_diff`、`list_skills`、`get_skill`、`run_command`、`get_command_output`、`cancel_command`、`list_commands`。这一轮在真实设备上重新调用了其中大部分工具；`write_file` 未进行成功写入，因为文件工具的路径只能位于工作区，而用户指定所有写入必须在 `/tmp`：只做绝对 `/tmp` 路径拒绝测试。`apply_patch` 只执行 `dryRun=true`，未实际修改文件。

新增/增强能力和契约：

1. `agentExperienceVersion` 从 3 升至 **4**，尽管 `version` 仍是 `0.5.2-dev`。
2. `workspace_info` 新增 `persistentScratchPath=".localbridge-tasks"`、`scratchPathAllocated=false`、`scratchPolicy` 和 `ephemeralPaths=["/tmp","/dev/shm"]`。**路径是建议而非自动分配；且位于工作区内，不符合本轮 `/tmp` 限定，因此没有在那里写入。**
3. 作业结果新增 `outputIncluded`、`truncationScope` 和 `outputBufferTruncated`/`outputHeadBufferTruncated`/`stdoutBufferTruncated`/`stderrBufferTruncated` 等字段。
4. `git_diff` 新增 `diffEmpty` 并明确旧字段 `clean` 为所选 diff 是否为空；不能用于判断包含未追踪文件的整个仓库是否干净。
5. `run_command.allowUnsandboxed` 被标记弃用并忽略；返回 `ignoredFields=["allowUnsandboxed"]`、`sandboxed=true`，有效命令权限仅由服务端决定。

## 2. 上轮问题逐项复测

| 上轮 ID | 上轮问题 | 本轮实际复测与证据 | 结果 |
|---|---|---|---|
| **LB-001** | `list_commands` 将短日志误标记为截断 | 短输出 44 字符：`list_commands.outputTruncated=false`、`truncationScope=retained-buffer`、`outputBufferTruncated=false`；`get_command_output.outputTruncated=false`、`truncationScope=response`。输出 71,001 字符：两接口均准确标记缓冲区截断 | **已解决** |
| **LB-002** | 单条命令私有 `/tmp`，不利于跨工具持续开发 | 首个命令在 `/tmp/localbridge-v4-ephemeral.Mm7tKK/probe.txt` 写入；另一次命令返回 `PRIVATE_TMP_CONFIRMED`。新增持久 scratch 路径说明，但该路径位于工作区且未自动创建，不满足 `/tmp` 限定 | **部分解决（文档/发现改善，行为不变）** |
| **LB-003** | 不同错误均被 MCP/ChatGPT 客户端封装为通用 `INVALID_ARGUMENT` | `ENOENT`、`GIT_ERROR`、`PATH_DENIED`、`STALE_FILE`、`PATCH_CONFLICT`、`INVALID_REGEX`、`JOB_NOT_FOUND` 均显示嵌套 `INVALID_ARGUMENT ... RuntimeException ... TextContent(...)` | **仍然存在（桥接层归属待确认）** |
| **LB-004** | `git_diff.clean=true` 与 `git_status.clean=false` 可能被误读 | 实际仓库 `rknn_yolo_world_demo` 中，`git_status` 显示未追踪 `.usage.md.swp`、`clean=false`，`git_diff` 显示 `diffEmpty=true, clean=true`；该差异符合 Git 语义，新增 `diffEmpty` 与文档避免歧义 | **已解决（语义明确；保留兼容别名）** |
| **LB-005** | 取消活跃作业上轮未成功触发 | 启动 `sleep 45`，状态 running；立即 `cancel_command` 返回 `cancelRequested=true, status=stopping`；随后 `get_command_output` 返回 `status=killed, reason=cancelled, signal=SIGTERM, elapsedMs=2482`；再次取消返回 `cancelRequested=false, status=killed` | **已验证通过** |

说明：LB-002 是明确的 Sandbox 策略和使用体验限制，**不是代码偏离已声明行为的 Bug**；LB-003 目前只能证明客户端可见错误包装存在，不能断言只由服务端产生。

## 3. 核心功能回归测试

| ID | 工具/操作 | 期望 | 实际证据 | 结果 |
|---|---|---|---|---|
| R01 | `connection_info`, `workspace_info` | 准确识别实际边界 | sandbox=true、hostShellAllowed=false、会话和 workspace 识别成功 | 通过 |
| R02 | `list_skills`, `get_skill` | 搜索并读取指导 | `rk3588-safe-edit` 可读取，说明 SHA-256 安全编辑流程 | 通过 |
| R03 | `list_directory`, `find_files` | 不修改旧项目，浏览结构 | 正确列出项目；glob 搜索得 3 个 Markdown 文件，无截断 | 通过 |
| R04 | `search_files` | 返回命中行和限额 | `YOLO-World` 搜索 10 条、`truncated=true,reason=RESULT_LIMIT` | 通过 |
| R05 | `read_file` 分页与大小边界 | 边界错误可诊断 | `maxBytes=40` 返回 `LINE_LIMIT`；正常读取计划书前 32 行成功 | 通过 |
| R06 | `apply_patch(dryRun=true)` | 预览准确且不修改文件 | 提议版 SHA-256、字节数、hunksApplied=1；仍然 dryRun=true | 通过 |
| R07 | 过期补丁版本 | 拒绝 stale | `STALE_FILE` | 通过 |
| R08 | 无锚点补丁 | 拒绝且指出原因 | `PATCH_CONFLICT: hunk 1 oldText has 0 exact matches` | 通过 |
| R09 | `read_file` 缺失文件 | 错误可定位 | 内层 `ENOENT` 返回真实相对工作区绝对映射路径 | 通过（包装仍需优化） |
| R10 | 越界路径 | 禁止访问 | `PATH_DENIED: invalid or protected component` | 通过 |
| R11 | `write_file` 绝对 `/tmp` 路径 | 禁止工作区外写入 | `PATH_DENIED: workspace-relative path required`，无写入 | 通过（不可测试文件工具跨 `/tmp` 写入） |
| R12 | `git_status`,`git_diff` 实际仓库 | 区分未追踪文件和差异为空 | status `?? .usage.md.swp`、clean=false；diffEmpty=true | 通过 |
| R13 | 非 Git 仓库状态 | 明确错误 | `GIT_ERROR: not a git repository` | 通过 |
| R14 | `run_command` stderr/exitCode | 独立双流、保留非零退出 | `exitCode=7`、stdout/stderr 各 22 字符 | 通过 |
| R15 | 短输出 list/get 对比 | 不再假阳性截断 | 44 字符、两工具均未截断 | 通过；修复确认 |
| R16 | 大输出截断 | 输出有界，标记不丢失 | 71,001 字符，`outputBufferTruncated=true` | 通过 |
| R17 | 运行中 `cancel_command` | 主动取消且 reason 明确 | `cancelRequested=true`, SIGTERM, reason=cancelled | 通过 |
| R18 | 超时退出 | SIGTERM，原因 timeout | `sleep 3`, timeoutSeconds=1，约 1009ms 后 killed | 通过 |
| R19 | 过时 allowUnsandboxed 参数 | 不绕过管理员设置 | `ignoredFields=["allowUnsandboxed"]`, `sandboxed=true` | 通过 |
| R20 | 不合法 regex | 不能误报无匹配 | `INVALID_REGEX: Unterminated character class` | 通过 |
| R21 | 不存在 jobId | 不能返回错误作业 | `JOB_NOT_FOUND` | 通过 |
| R22 | 重复取消已结束命令 | 幂等安全 | `cancelRequested=false,status=killed` | 通过 |
| R23 | `/tmp` 跨命令 | 如文档所述私有 | `PRIVATE_TMP_CONFIRMED` | 通过（使用限制） |
| R24 | Python 开发闭环 | 发现 Bug→修复→测试通过 | 初始单测 exit=1 且断言 `-1 != 5`；修复后两项 `OK` | 通过 |
| R25 | 临时 Git 工作流 | init/add/commit/status/diff/再 commit | `GIT_MODIFIED_DIFF=PASS`,`GIT_COMMIT_AND_CLEAN=PASS` | 通过 |
| R26 | `/tmp` 代码文件搜索 | 临时项目文件可搜索 | `TMP_CODE_FILE_SEARCH=PASS` | 通过 |
| R27 | `write_file` 真正创建 / `apply_patch` 真正写入 | 通过 MCP 文件工具执行 | 因用户只允许写 `/tmp`、工具只接受 workspace-relative 路径，不强行测试 | **未测试（安全约束）** |
| R28 | 跨多个命令的 Python/Git 持久开发 | 临时源码可持续访问 | 沙盒 `/tmp` 在命令之间不可见；改为**一次 Bash 作业内部**执行完整开发流程 | **受限（非回归）** |
| R29 | 服务重启、跨会话保留 job | 按契约验证存活情况 | 仅验证同会话 jobId 恢复；未主动断开或重启服务 | **未测试** |
| R30 | 高并发修改竞争/性能 | 稳定处理最多 4 并发 | 未进行并发破坏性竞争测试 | **未测试** |

### 完整真实开发场景（仅 `/tmp`）

通过 `run_command` 在单个 sandbox 作业内创建唯一目录 `/tmp/localbridge-v4-regression.JJtmLb`，使用 `trap` 在退出时删除，仅在此目录内：

1. 创建 README、`src/calc.py` 和 `tests/test_calc.py`；实现 `add(a,b)=a-b` 故意引入错误。
2. 初始化 Git，提交初始代码（仅临时仓库，设置仅本次命令的提交身份，不改全局配置）。
3. Python 单测运行失败：`PYTHON_INITIAL_FAILURE=EXPECTED exit=1`，断言 `AssertionError: -1 != 5`。
4. 在同一 job 内用 Python 精确替换错误代码，再次运行两个单元测试，全通过。
5. 检查 `git status --short` 和 `git diff -- src/calc.py`，确认被修改文件和修改行。
6. Git 再次提交，确认工作树 clean；用文件搜索确认临时代码存在。
7. 返回 `exitCode=0`，打印 `GIT_MODIFIED_DIFF=PASS`、`GIT_COMMIT_AND_CLEAN=PASS`、`TMP_CODE_FILE_SEARCH=PASS`；作业退出触发 `trap` 清理。整个流程耗时 628ms。

**重要区别**：此案例测试的是 `run_command` 提供的远程 Shell 开发能力，并未声称跨多次 MCP `write_file→read_file→apply_patch` 操作成功。跨多个 MCP 文件工具的实际写入测试受用户指定的 `/tmp` 安全限制无法执行。

## 4. 现存问题及新发现的改进空间（交给 Codex）

### QA2-001：客户端可见错误信息仍为多层文本包装 — P2，确认复现，具体归属待定位

- **重现**：`read_file` 读不存在的文件；`git_status` 查非仓库；`apply_patch(dryRun=true)` 使用错误 SHA-256 或不存在锚点；`search_files` 使用非法 JS 正则 `[`；`get_command_output` 使用不存在的 jobId。
- **观察**：不同业务错误都包成 `INVALID_ARGUMENT: Error code: INVALID_ARGUMENT; Error: RuntimeException: Error calling MCP tool: [TextContent(...)]`；实际有用的 `ENOENT`、`STALE_FILE`、`PATCH_CONFLICT`、`GIT_ERROR`、`INVALID_REGEX`、`JOB_NOT_FOUND` 埋藏在文本内。
- **影响**：Agent 难以从统一结构化字段区分可重试、应重新读取版本、请求用户权限和其他故障。
- **建议**：区分 MCP 服务端原始错误和 ChatGPT 连接器包装，提供可机器处理的稳定字段（code/message/retryable/hint/details），并以客户端实测对比。不能在未定位责任层之前认定完全是服务端 Bug。

### QA2-002：临时任务工作区模型仍不足以兼顾 `/tmp` 安全边界和跨工具开发 — P2，确认设计限制，非意外缺陷

- **重现**：A 命令写 `/tmp/localbridge-v4-ephemeral.Mm7tKK/probe.txt`，B 命令访问同位置返回 `PRIVATE_TMP_CONFIRMED`；对 `write_file(path="/tmp/...",expectedVersion="new")` 返回 `PATH_DENIED`。
- **变化**：已新增 `persistentScratchPath=.localbridge-tasks` 与 `scratchPolicy`，比上一轮明显更可理解。
- **影响**：用户要求测试产物只存在 `/tmp` 时，无法通过多个文件工具/多次 Shell 调用形成共同的持久开发目录。这个隔离策略本身是合理的安全选择。
- **建议**：若功能目标允许，可增加**显式授权的隔离测试 workspace 管理 API**（分配、TTL、归属和清理），或提供只在被授权 root 内生效的受限、持久 scratch。不可简单取消 Sandbox 的 `/tmp` 隔离。

### QA2-003：服务版本标识不利于版本回归追踪 — P2，新增可观察问题

- **观察**：上一轮与本轮 `version` 均为 `0.5.2-dev`，但 `agentExperienceVersion` 从 3 升到 4，实际结果 schema 也有差异。
- **影响**：若仅按 `version` 记录测试，无法准确区分部署版本和已修复缺陷。
- **建议**：在 `connection_info` 添加稳定的构建哈希/提交 SHA/构建时间/发布标识；继续保留 `agentExperienceVersion` 作为协议体验版本。

### QA2-004：部分版本校验/工具写入路径未测 — 非缺陷，测试覆盖限制

- `write_file` 现有 SHA-256 替换、`apply_patch` 实际写入、跨工具并发冲突在本轮**没有复测**。上轮已通过，但不能据此声称此次版本的所有写入路径无回归。
- 建议后续经用户授权在 `.localbridge-tasks/<唯一任务ID>/` 内完成独立文件工具读写回归，或先实现适合 `/tmp` 隔离的测试 workspace 能力。

**没有观察到**命令执行、Git 临时仓库、取消运行中作业或日志截断判定的明显新退化。`LINE_LIMIT`、`RESULT_LIMIT`、`INVALID_REGEX` 是预期的边界结果，不算故障。

## 5. 与上一轮版本的对比与结论

| 维度 | 上一轮 | 本轮判断 |
|---|---|---|
| 连接/能力发现 | 正常 | **保持正常** |
| 作业截断语义 | 已复现歧义 | **已解决**：显式区分 retained-buffer 与 response |
| 真正运行中取消 | 上轮未能触发 | **新增验证通过** |
| Git diff 空状态 | clean 含糊 | **改善**：新增 `diffEmpty` |
| 临时工作区引导 | 不明确 | **部分改善**：发现 scratch 路径但不自动分配，跨 `/tmp` 仍受限 |
| 异常分类 | 外层 INVALID_ARGUMENT | **仍然存在**，根因归属待定位 |
| Python/Git 开发闭环 | 通过 | **仍通过**（本轮限定单个 `/tmp` 作业） |
| 文件工具真实写入 | 通过 | **未复测**（用户安全约束） |
| Sandbox 绕过控制 | 未覆盖 | **新增通过**：`allowUnsandboxed` 被忽略 |

**总体评价**：新版在作业日志可解释性、Git 结果语义、安全权限表达方面有实质性改善，基础的非交互式远程开发仍可工作。最重要的当前短板是跨工具任务持久状态的受限实现（安全策略权衡）和错误分类在 ChatGPT 客户端呈现时的结构化不足。**不能以本轮结果宣称已达到无人值守、跨会话生产级可靠性。**

## 6. 下一轮优先级和回归基线

1. **优先确认 QA2-001 归属**：收集 MCP 服务器原始返回与 ChatGPT 连接器最终错误，验证 code 和建议恢复动作是否能机读，按责任层修复。
2. **下一轮优先回归安全隔离的文件 API 真正写入**：获用户明确允许的工作区内唯一测试目录后执行 `write_file` 新建与覆盖、`apply_patch` dryRun/commit、STALE_FILE、并发保护；与此前 C03/C09/C11/C13 保持相同预期。
3. **明确临时工作区产品设计**：保持安全隔离，允许受控分配、跨调用的 scratch 和可靠清理。
4. **增加构建标识**：输出 `buildGitSha`/`buildTime`，使多轮报告能追踪部署版本。
5. **继续覆盖**：服务重启与重连恢复、同一 job 长轮询、取消竞态、并发上限（不做破坏性压力测试），以及大小/分页/权限边界。

### 本轮关键作业 ID

- `a565011d-fae1-4a2a-bbeb-ac3ce7913431`：运行中取消，`reason=cancelled`。
- `5f048bce-03b5-4bb7-b511-b421f849d5ca`：44 字符输出，exitCode 7，截断标记 false。
- `52516a5e-60c4-46b2-aca2-e0287a8c788d`：71,001 字符长输出，缓冲区截断 true。
- `d0467eb6-82cf-4791-b1ad-f761cdf929f6`：完整 `/tmp` Python/Git 开发闭环，exitCode 0。
- `4564f4ba-caf4-47ee-8b61-f687d8936bf4` + `4c9baca3-4891-46dd-86ea-42a132e2a1f0`：跨命令 `/tmp` 隔离对照。
- `126f55b9-caf7-473b-8b08-07194d1ba56a`：超时任务，SIGTERM / timeout。
- `86b5746f-2e65-4664-9e35-c19e5f2957d4`：已弃用 `allowUnsandboxed` 被忽略，继续 sandbox 执行。

> **安全说明**：本次单个 `/tmp` 编码测试任务使用 Bash `trap` 清理；其他 `/tmp` 探针在每命令私有的 Sandbox 内，跨调用不可见。既有项目文件没有被修改，也没有清理或覆盖旧测试目录以外的文件。本轮测试没有进行外部网络请求。
