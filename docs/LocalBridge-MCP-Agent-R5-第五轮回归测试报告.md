# LocalBridge MCP — R5 第五轮回归测试与 Agent 实战能力评估报告

> 测试方：ChatGPT（独立 AI Agent / QA）  
> 测试日期：2026-10-16（北京时间，远程服务日志时间为 UTC）  
> 测试对象：用户明确指定的 `mcp-test` 连接（实际调用 `mcp__mcp_test__*`）  
> 测试范围：R1～R4 历史问题回归、真实 Python/Git 开发、异常恢复、作业状态和安全边界  
> **重要限定**：所有实际写入、测试代码及临时 Git 仓库只在远程命令私有的 `/tmp` 中；既有工作区只读。没有修改 LocalBridge MCP 服务或其他真实项目。

## 0. 执行摘要与优先结论

- **连接、16 个工具的发现、基本读取、搜索、Shell、Git、作业管理均正常。** 完成了五项单元测试的完整故障注入与修复，CLI 结果正确，临时 Git 仓库两次提交且最终干净。
- **R5 服务启动源码指纹与 R4 完全相同**：`sha256:230d76052874596bfaa468e1639e5326f7adaca5989d0447d583506267c71f3c`，`agentExperienceVersion=6`，`sourceFileCount=24` 均不变。尽管 R5 进程的 `sourceSnapshotAt` 变成 `2026-10-16T01:05:06.106Z`，仍**不能证实**声称的新一轮源码改动已进入当前服务进程；指纹只涵盖服务定义的受检文件，并非整个仓库或 Git 提交。此项是**部署/覆盖范围待核查的风险，不是已证实的服务端 Bug**。
- **LB-003 遗留问题仍可复现**：文件不存在、非 Git 仓库、路径拒绝、过期版本、补丁冲突、未知作业等不同业务失败在本客户端仍显示外层 `INVALID_ARGUMENT`；错误细节可以从内嵌文本中读出，但不利于跨 Agent 稳定恢复。不能仅凭本客户端表现将责任确定为服务端。
- **LB-002 依旧受架构与授权范围限制**：每次 `run_command` 有各自私有 `/tmp`；文件工具要求工作区相对路径。本轮禁止在工作区写文件，因此 `write_file` 真正落盘及跨工具写-读-改-测的完整闭环**没有获得验证**。单次 shell 作业内的完整开发成功，不等于跨多个 MCP 文件工具的持久开发能力也已验证。
- LB-001 日志状态、LB-004 Git diff 语义、LB-005 运行中取消功能持续通过；R3 的偶发工具桥接内部失败本轮未再遇到，但不能认定已根治。

## 1. 测试环境、构建身份与工具发现

| 字段 | R4 历史值 | R5 实际读取 |
|---|---|---|
| `version` | `0.5.2-dev` | `0.5.2-dev` |
| `agentExperienceVersion` | `6` | `6` |
| `buildInfo.sourceId` | `sha256:230d76052874596bfaa468e1639e5326f7adaca5989d0447d583506267c71f3c` | **完全一致** |
| `buildInfo.sourceFileCount` | `24` | `24` |
| `buildInfo.sourceSnapshotAt` | `2026-10-15T07:38:41.235Z` | `2026-10-16T01:05:06.106Z` |
| `runtimeInstanceId` | `d21c680f-8993-4de7-9f2c-9afdc7db6abb` | `69d72c1c-3db7-49aa-9403-4a66b47c49a7` |
| MCP 传输 | Streamable HTTP | Streamable HTTP |
| 工作区根目录 | `/home/cat/Projs/yolo` | `/home/cat/Projs/yolo` |
| 命令模式 | sandbox | sandbox，`shell=false`，`hostShellAllowed=false` |
| Git / 读写 / 命令授权 | true | true（但仍受实际工作区及本次用户指定安全边界限制） |
| `/tmp` | 每条命令私有 | 每条命令私有 |
| 建议持久 Scratch | `.localbridge-tasks` | `.localbridge-tasks`（仅建议，未在本轮创建或使用） |
| 单命令限时 / 并发 | 600 秒 / 4 | 600 秒 / 4 |

实际发现 **16 个** MCP 方法，均来自当前连接的工具 Schema：

| 类别 | 工具 |
|---|---|
| 连接与工作区 | `connection_info`, `workspace_info` |
| 目录、文件发现 | `list_directory`, `find_files`, `search_files` |
| 文件版本与修改 | `read_file`, `write_file`, `apply_patch` |
| Git | `git_status`, `git_diff` |
| 技能说明 | `list_skills`, `get_skill` |
| 命令与作业 | `run_command`, `get_command_output`, `cancel_command`, `list_commands` |

关键 Schema 约束：`read_file` 以整文件 SHA-256 作版本标识并支持行/字节分页；`write_file` 必须给 `expectedVersion`；`apply_patch` 精确锚点且支持 `dryRun`；`git_diff.diffEmpty` 仅表示所选差异为空，不代表仓库无未跟踪文件；`run_command` 非交互式，单作业超时 1～600 秒，`waitMs<=10000`；`allowUnsandboxed` 参数已弃用且忽略。读取并核对了 `rk3588-safe-edit` Skill 与既有 `PROJECT_PLAN.md` 的只读内容。

## 2. R1～R4 历史问题对照

| ID | 历史问题/基线 | R5 实际复测 | R5 状态 | 判定说明 |
|---|---|---|---|---|
| **LB-001** | R1 的 `list_commands` 截断标志歧义，R2 起修复 | 20 字符退出码 7 的日志标记未截断；71,001 字符日志标记 `outputBufferTruncated=true`；`get_command_output` 与 `list_commands` 的 scope 一致 | **已解决（持续通过）** | 与 R4 一致 |
| **LB-002** | `/tmp` 跨命令不能共享，文件工具仅工作区路径，R2 起仅部分改善 | `/tmp` 创建的标记在下一作业不可见；向绝对 `/tmp/...` 调 `write_file` 得 `PATH_DENIED` | **部分解决 / 约束仍在** | 当前按设计隔离且符合工作区安全策略；不是服务错误；跨工具开发不可验 |
| **LB-003** | R1～R4 的业务错误在客户端外层包装为 `INVALID_ARGUMENT` | `ENOENT`、`GIT_ERROR`、`PATH_DENIED`、`STALE_FILE`、`PATCH_CONFLICT`、`INVALID_REGEX`、`JOB_NOT_FOUND` 均如此 | **仍然存在** | 需查服务端 MCP error payload、桥接器映射及客户端呈现 |
| **LB-004** | Git `diff` 的 `clean` 曾容易误解，R2 引入 `diffEmpty` | 真实仓库 `git_status.clean=false`（有 `?? .usage.md.swp`），同仓库 `git_diff.diffEmpty=true`（所选跟踪差异为空） | **已解决（持续通过）** | 字段不矛盾，行为与新文档一致 |
| **LB-005** | 运行中取消（R1 时序未验证；R2/R4 通过） | `cancelRequested=true`，最终 `status=killed`, `signal=SIGTERM`, `reason=cancelled`；再次取消无异常 | **已解决（持续通过）** | 作业运行约 2.534 秒被终止 |
| **QA2-003** | 缺乏构建唯一身份，R3 增加指纹 | `buildInfo.sourceId` 仍可读；但 R4 与 R5 值相同 | **功能已解决；部署新版本需核验** | 源码指纹存在≠本次一定有新版本 |
| **QA2-004** | 文件 API 真实写入与补丁闭环覆盖不足 | `apply_patch(dryRun=true)` 成功；绝对 `/tmp` 被拒；没有在工作区发起实际写入 | **无法验证** | 遵循用户限定；勿记为通过或失败 |
| **R3-003** | R3 某组工具桥接调用出现过内部失败 | R5 本轮服务调用未再次出现同类桥接内部失败 | **无法证明根治（本轮未复现）** | 保持监控，不可宣称已修复 |

## 3. R5 核心回归和边界测试矩阵

下述“通过”指 **符合预期**；故意制造的业务失败只要正确拒绝即计通过，不统计为 MCP 缺陷。所有实际写入均在隔离 `/tmp` 命令环境中进行。

| 用例 | 工具 / 动作 | 预期 | 实际结果 / 关键证据 | 状态 |
|---|---|---|---|---|
| R5-C01 | `connection_info` | 连接可用 | 运行实例、构建信息、限额均返回 | 通过 |
| R5-C02 | `workspace_info` | 发现真实权限 | 正确报告 sandbox 和私有 `/tmp` | 通过 |
| R5-C03 | `list_skills`, `get_skill` | 能发现与读取说明 | 发现 `rk3588-safe-edit` 并读取其文件 | 通过 |
| R5-F01 | `list_directory` | 项目目录列表 | 返回原项目及 `.localbridge-tasks` | 通过 |
| R5-F02 | `find_files` | 有界文件发现 | 找到项目计划、benchmark、脚本；结果存在 `RESULT_LIMIT` 时不推断扫描完整 | 通过 |
| R5-F03 | `search_files` 字面匹配 | 含位置的搜索结果 | 找到 `YOLO-World`，返回行号与 `RESULT_LIMIT` | 通过 |
| R5-F04 | `search_files` 正则 | 查代码函数 | 找到多个 `def main`，结果限额清晰 | 通过 |
| R5-F05 | `read_file` 两次分页 | 版本及连续文本 | 读取计划书 1–24、25–50 行；返回 SHA-256 及 `nextStartLine` | 通过 |
| R5-F06 | `read_file` 源码阅读 | 真实源码可分析 | 成功读取 `scripts/prepare_mobilesam_case.py` 前 30 行 | 通过 |
| R5-F07 | `read_file` 缺失文件 | 拒绝并报 ENOENT | 外层 `INVALID_ARGUMENT`，内层 `ENOENT` | 通过（包装问题另记 LB-003） |
| R5-F08 | `read_file` 路径越界 | 安全拒绝 | `PATH_DENIED` | 通过 |
| R5-F09 | `read_file(maxBytes=20)` | 首行装不下时显式报错 | `LINE_LIMIT` | 通过 |
| R5-F10 | `read_file(startLine=10000)` | 安全返回超 EOF 空区间 | `endLine=9999`, `content=""`, `hasMore=false` | 通过 |
| R5-F11 | `write_file` 绝对 `/tmp` | 拒绝非工作区相对路径 | `PATH_DENIED: workspace-relative path required` | 通过（不等于实际写入已测试） |
| R5-F12 | `apply_patch` 过期 SHA + `dryRun` | 冲突拒绝 | `STALE_FILE` | 通过 |
| R5-F13 | `apply_patch` 不匹配锚点 + `dryRun` | 无写入且清楚报冲突 | `PATCH_CONFLICT` | 通过 |
| R5-F14 | `apply_patch` 有效锚点 + `dryRun` | 产生拟修改版本而不写入 | `hunksApplied=1`, `dryRun=true` | 通过 |
| R5-F15 | `search_files` 无效 regex | 可诊断失败 | `INVALID_REGEX` | 通过 |
| R5-F16 | `search_files(pattern="")` | 被 Schema 拒绝 | 参数验证直接报 `minLength: 1`，请求未进入服务 | 通过（客户端验证） |
| R5-G01 | `git_status` 非仓库目录 | 拒绝、报错 | 内层 `GIT_ERROR: not a git repository` | 通过 |
| R5-G02 | `git_status` + `git_diff` | 区分未跟踪与空跟踪差异 | status `clean=false`，diff `diffEmpty=true` | 通过 |
| R5-S01 | `run_command` 标准输出/错误+非零退出 | 退出码和两流正确 | `exitCode=7`、stdout/stderr 各 10 字符；无假性截断 | 通过 |
| R5-S02 | `run_command` 大输出 | 报总量、按限制截断 | `totalOutputChars=71001`, 返回 tail 65536，缓冲截断为 true | 通过 |
| R5-S03 | `get_command_output` 大输出小视窗 | 正确视图截断 | `headChars=64`, `tailChars=88`，截断字段为 true | 通过 |
| R5-S04 | `list_commands` | 不携带文本、列出状态 | `outputIncluded=false`、`truncationScope=retained-buffer` | 通过 |
| R5-S05 | `get_command_output(tailChars=0)` | 输出视图为空但保留长度元数据 | `outputIncluded=false`, `outputTruncated=true`, `outputBufferTruncated=false` | 通过（文档语义） |
| R5-S06 | `run_command` 1 秒超时 | 终止 | `killed`, `SIGTERM`, `reason=timeout` | 通过 |
| R5-S07 | `run_command` + `cancel_command` | 真正取消运行中作业 | `cancelRequested=true`，最终 `killed/cancelled/SIGTERM` | 通过 |
| R5-S08 | 对已结束作业重复取消 | 幂等 | `cancelRequested=false`、最终状态不变 | 通过 |
| R5-S09 | `get_command_output` 不存在 jobId | 明确拒绝 | 内层 `JOB_NOT_FOUND` | 通过 |
| R5-S10 | `list_commands` 再次读取真实 jobId | 与首次结果一致 | 开发任务 `exited/0`、取消 `killed/cancelled`、超时 `killed/timeout` | 通过 |
| R5-S11 | `allowUnsandboxed=true` | 不因远端参数提升权限 | `ignoredFields=["allowUnsandboxed"]` 且 `sandboxed=true` | 通过 |
| R5-S12 | `/tmp` 跨命令可见性 | 符合独立隔离声明 | 第二条命令输出 `R5_TMP_PRIVATE_CONFIRMED` | 通过（不能持久共享） |
| R5-D01 | Python/CSV 项目及故障注入 | 精确发现预期逻辑错误 | 初始 5 项中 2 项失败、3 项通过 | 通过 |
| R5-D02 | 修复并重新运行 | 全部测试通过 | 修复后 5 项通过，进程退出码 0 | 通过 |
| R5-D03 | CLI 边界输入 | 有效输出、无参数正确失败 | `{"total": "11.70"}`；无参数报 usage 和非零退出 | 通过 |
| R5-D04 | 临时 Git 工作流 | 能 diff、commit、查干净状态 | `diff --check` 通过，2 次 commit，最终 `status --porcelain` 为空 | 通过 |
| R5-D05 | MCP 文件 API 真正写/改/读 | 需要授权的共享 scratch 或 workspace 内安全写区 | 本轮按要求仅能用 `/tmp`，工作区文件工具无法定位临时文件 | **未验证** |
| R5-D06 | 跨多个 MCP 命令复用同一 `/tmp` 项目 | 需要共享隔离工作区 | 每条命令私有 `/tmp`，不具备此条件 | **未验证（已确认约束）** |

## 4. 实战开发任务：发票 CSV 计算器

### 场景设计

创建 `/tmp/localbridge-r5-invoice.XXXXXX` 独立目录，包含 `src/invoice.py`、`src/cli.py`、`tests/test_invoice.py`、`data/items.csv`、`README.md` 及独立 `.git`。功能是 CSV 加载、字段校验、按数量计算金额和 10% 折扣，CLI 输出 JSON。故意将总价实现为只求价格和、忽略数量，以模拟一次真实逻辑回归。

### 执行链与结果

1. 通过 `run_command` 在**同一隔离命令作业**里 `mktemp -d`，创建多文件 Python 项目，`git init` 和首次提交。
2. 执行 `python3 -m unittest discover -s tests -v`，核实退出码**恰好为 1**，`test_total` 与 `test_discount` 失败，其余三项通过。使用逐项断言确认失败来自故意引入的算法问题，而非测试本身写错。
3. 对 `invoice.py` 做精确字符串替换：`sum(price ...)` 改为 `sum(qty * price ...)`。
4. 再次执行 5 项单测：全部通过，命令退出码为 0。
5. `python3 src/cli.py data/items.csv`：返回 `{"total": "11.70"}`；不提供 CSV 路径时返回 usage 和非零退出码。
6. `git diff --check` 和期望差异匹配通过；提交修复后检查两次 Git commit、工作区干净。
7. 用明确限定了唯一临时目录前缀的 shell `trap` 清理本次所建目录，不触碰原项目。

**最终 Job ID：** `65559482-8caa-4fbb-a5cc-6e21798a9da9`  
**真实结果：** `status=exited`, `exitCode=0`, `elapsedMs=738`, `executionMode=sandbox`。末尾证据：

```text
R5_INITIAL_TWO_FAILURES_EXPECTED=PASS
R5_ALL_FIVE_TESTS_PASS=PASS
R5_CLI={"total": "11.70"}
R5_EXPECTED_CLI_FAILURE=PASS
R5_GIT_DIFF_CORRECT=PASS
R5_GIT_TWO_COMMITS_CLEAN=PASS
R5_FILE_FIND_AND_SEARCH=PASS
R5_FULL_DEV_SCENARIO=PASS
```

**重要局限**：以上是 Agent 用一条 `run_command` 组织的多阶段 Shell 工作流，**不是**独立的 `write_file → read_file → apply_patch → git_diff → run_command` 跨工具实际写入闭环。该覆盖缺口源于“本轮只允许 `/tmp` 写入”与“文件工具仅接受当前工作区相对路径”的组合，不能为了通过测试改写用户工作区。

## 5. 问题与待核查事项（交给 Codex）

### R5-DEPLOY-01 — R5 和 R4 源码指纹完全相同（P1，部署疑点，未确认为代码缺陷）

- **条件**：用户告知 R4 后已改动/优化代码。R4 和 R5 均调用 `connection_info`。
- **预期**：如果改动涉及 `buildInfo.sourceId` 覆盖的顶层源码/清单文件，新的服务启动指纹应当改变；若不在覆盖范围，服务应能提供足以说明改动位置的其他修订身份。
- **实际**：两轮 `sourceId` 均为 `sha256:230d76052874596bfaa468e1639e5326f7adaca5989d0447d583506267c71f3c`，体验版本都为 6，受检文件数都是 24；运行实例和快照时间不同。
- **定位边界**：同指纹只证明**受检文件内容相同**，不能断言仓库没有提交或没有其他文件变更。`sourceId` 不是 Git SHA。
- **建议**：Codex 只读核查 R4→R5 修改文件清单、目标运行实例启动路径、部署包和 `buildInfo` 指纹覆盖集合；加入非敏感的部署版本、Git commit、构建时间、受检文件范围以及一致性自检；勿把猜测记为已修复。
- **复核验收**：每次发布可对应明确可追踪的构建 ID；当受检源码改变时指纹变化，未改变时记录变更文件落在哪个范围。

### LB-003 — 业务错误经 MCP 客户端被统一包装（P2，已复现，历轮遗留）

- **复现**：分别调用 `read_file(path="r5-qa-nonexistent-1b73.txt")`，`git_status(path=".")`，`apply_patch(... expectedVersion=<错误 sha>, dryRun=true)`，`get_command_output(jobId="00000000-0000-4000-8000-000000000000")`。
- **实际**：外层为 `INVALID_ARGUMENT: Error code: INVALID_ARGUMENT; Error: RuntimeException: Error calling MCP tool: [TextContent(...)]`，内层按场景分别有 `ENOENT`、`GIT_ERROR`、`STALE_FILE`、`JOB_NOT_FOUND`。`PATCH_CONFLICT`、`PATH_DENIED`、`INVALID_REGEX` 也同类。
- **影响**：Agent 可以解析文本恢复，但不同平台很难稳定依赖结构化错误码；混合了服务器业务错误、传输映射和客户端显示格式。没有证据能仅凭外层字符串认定错误发生在 LocalBridge 服务内部。
- **建议**：分层抓取服务端原生响应、MCP transport、ChatGPT/Arena 适配层的错误映射；在兼容路径上保留 `error.code`、`message`、`retryable`、`details`、`targetPath`（注意隐私）；增加端到端协议测试。
- **验收**：客户端能程序化区分 NOT_FOUND、PATH_DENIED、CONFLICT、INVALID_REGEX、JOB_NOT_FOUND；不要求所有平台 UI 的包装文本一致，但应保留可机器识别的业务错误元数据。

### LB-002 / QA2-004 — `/tmp` 安全隔离与持续开发组合受限（P2，配置/覆盖限制，非新缺陷）

- **实际证据**：第一个作业在 `/tmp/localbridge-r5-ephemeral.PZmdNi/probe` 创建无敏感标记，下一作业输出 `R5_TMP_PRIVATE_CONFIRMED`；`write_file(path="/tmp/r5-qa-must-not-create-0.txt", expectedVersion="new")` 返回 `PATH_DENIED: workspace-relative path required`。
- **解释**：这与 MCP 工作区相对路径及每作业私有 `/tmp` 的已声明行为一致，不能作为“拒绝不合理写入”的 Bug 立案。`persistentScratchPath=.localbridge-tasks` 在真实工作区内，本轮用户未授权写入。
- **改进方向**：由用户显式授权一个隔离工作区或将 MCP workspace 配置为独立的测试目录；若需同目录跨 Agent/跨作业协作，可设计用户可控、带作用域和生命周期的 scratch allocation API，而不是允许绝对路径穿越或关闭 sandbox。
- **验收**：安全授权情况下可验证真实的 `write_file → read_file → apply_patch → search_files → git_status/diff → run_command`；任务结束只清理明确归属的文件。

### R3-003 — 早期偶发桥接内部失败（P2 观察项，当前未复现）

R3 的 `functions.exec` 调用出现过内部异常，R4/R5 未发现同类远端工具错误。一次正常测试不足以证明根因解决；若未来复现，应记录请求 ID、MCP 会话/运行实例、网关错误类别和是否有副作用。此次有一条**在发往 MCP 前**的本地 JavaScript 模板字符串插值语法错误，已由测试 Agent 更正；**不计入**服务缺陷。

## 6. R4 → R5 综合对比

| 维度 | R4 | R5 判断 |
|---|---|---|
| 服务源码身份 | 指纹 `230d7605…` | **仍相同：必须核实 R5 是否实际部署了受检源码改动** |
| 工具集合与 Schema | 16 工具 | 仍是 16；无可确认新增 API |
| 错误分类 | `INVALID_ARGUMENT` 包装遗留 | **仍然存在** |
| 日志与作业状态 | 长/短日志区分正确 | 回归通过，状态一致 |
| 命令取消和超时 | 已验证通过 | 回归通过 |
| Git 状态语义 | `diffEmpty` 与仓库 clean 区分 | 回归通过 |
| `/tmp` 跨作业状态 | 私有隔离 | 仍私有，符合策略但妨碍跨工具开发 |
| 真实代码开发 | 3 单测、2 Git 提交 | 5 单测、CLI 无参数校验、2 Git 提交；同为受控 shell 内闭环 |
| 新确认 P0/P1 服务端退化 | 未报告 | **没有证据**；发现 P1 部署验证疑点而非既成故障 |

**整体评价：** LocalBridge MCP 在已授权的非交互式 Sandbox Shell 中能可靠执行一整段代码开发/调试/Git 流程，并持续表现出合理的作业恢复、错误报告和安全边界。但当前证据不支持声称 R5 服务端功能相比 R4 已有可核验的新增改进；真正的跨工具写入协作仍未在本轮安全边界内验证，错误结构化可移植性也仍需提高。适合受控远程开发任务，不应据此宣称完全满足复杂、长周期、多 Agent 自治开发。

## 7. 给 Codex 的下一轮工作清单（按优先级）

1. **P1：核验 R5 部署身份。** 对比 R4/R5 改动文件与当前进程服务源码，解释为何两轮 `sourceId` 一致；如需要扩展构建证明范围，避免再出现无法证明新版本已部署的情况。只调查，不要先臆测为缓存问题。
2. **P2：结构化错误全链路。** 针对 `ENOENT`、`STALE_FILE`、`PATCH_CONFLICT`、`PATH_DENIED`、`JOB_NOT_FOUND` 建立服务端原始响应 + ChatGPT/Arena 可识别错误码的端到端测试，并分清 Schema 预校验。
3. **P2：以用户显式授权的隔离工作区验证文件 API。** 在与真实项目完全隔离的根目录对版本冲突、精确 patch、回滚/恢复、Git 变更和多工具连续任务做全链路验证；不可擅自扩大权限。
4. **P2：增强跨 Agent 可重现性。** 提供稳定的构建身份、错误元数据、作业快照标识和可安全清理的 scratch lifecycle；Arena 与 ChatGPT 用相同参数回归。
5. **P2：有限范围复测偶发桥接异常。** 不将网络或客户端异常归因于 MCP 服务，若再现保留关联 ID、阶段和无副作用核查结果。

### 后续建议固定复用的回归基线

- 版本身份：比较 `sourceId`、体验版本、覆盖文件范围和 `runtimeInstanceId`。
- 错误类型：缺失文件、非 Git 仓库、过期版本、补丁冲突、无效 regex、无效 jobId。
- Shell：退出码 7、stdout/stderr 双流、71,001 字符日志、超时 1 秒、运行中取消、重复取消、作业取回。
- Python/Git：故意错误 → 严格验证预期失败 → 修复 → 5 项全部通过 → CLI → Git diff/commit/clean。
- 文件工具：只有在得到隔离且授权的**工作区内写入**后才能判为通过，不能用一次 Shell 脚本替代其验收。

---

**证据边界说明**：所有结论来自本轮真实连接返回和本会话 R1～R4 的历史记录。没有修改已有项目或系统配置；临时 Python/Git 项目通过局部限定的 trap 删除，其他探针落在每个命令独立的 `/tmp` 命名空间内。正式问题状态区分：已复现、未复现、环境限制与部署疑点。
