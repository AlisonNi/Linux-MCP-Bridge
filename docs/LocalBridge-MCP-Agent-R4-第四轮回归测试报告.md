# LocalBridge MCP — R4 第四轮回归测试报告（ChatGPT 独立 Agent）

> 测试时间：2026-10-15（远端启动快照时间 07:38:41 UTC）；测试者：ChatGPT GPT-6；版本比较基线：R1/R2/R3 同会话报告。所有结论以实际本轮响应为证据；测试对象为远端 MCP，报告文件保存在 ChatGPT 文件环境，不代表写入远端机器。

## 1. 环境、版本与工具发现

- **连接成功**：LocalBridge `0.5.2-dev`，`streamable-http`，`agentExperienceVersion=6`（R3 为 5），`runtimeInstanceId=d21c680f-8993-4de7-9f2c-9afdc7db6abb`。
- **源码指纹**：`sha256:230d76052874596bfaa468e1639e5326f7adaca5989d0447d583506267c71f3c`；R3 为 `sha256:5fa7f5442d7ed005e3a85a4914cf6f098dcda57fe3e7042571818babb00ab958`。`sourceFileCount=24`，Node `v24.21.0`。版本标签未更新但运行源码快照确实有变化；该指纹不是 Git commit 或完整依赖证明。
- **工作区**：`/home/cat/Projs/yolo`，API 路径只能为 workspace-relative。`commands=true`、`git=true`、`shell=false`、`hostShellAllowed=false`、`commandMode=sandbox`。单命令 `/tmp` 和 `/dev/shm` 私有；Shell、Git、文件操作的权限边界没有变更。
- **实际发现 16 项工具**：`connection_info`、`workspace_info`、`list_directory`、`find_files`、`search_files`、`git_status`、`git_diff`、`read_file`、`write_file`、`apply_patch`、`list_skills`、`get_skill`、`run_command`、`get_command_output`、`cancel_command`、`list_commands`。通过重新枚举本次工具接口而非套用旧工具清单。
- **技能与项目说明**：`list_skills` 返回一个 `rk3588-safe-edit`，并实际调用 `get_skill`；只读读取 `rk3588_3d_semantic_perception_test/PROJECT_PLAN.md`（398 行，版本 sha256:b31b80…）。未修改该文件。
- **安全边界**：所有实际写入、Git 初始化和代码执行仅通过 `run_command` 在每次命令独立的 `/tmp/localbridge-r4-dev.*` 等目录中进行；复杂开发脚本使用 `trap` 核验前缀并清理。真实项目仅作文件工具只读检查和 `apply_patch(dryRun=true)`；不对原项目进行实际写入。文件 API 写入无法在本轮的 `/tmp` 限定下合法执行。

## 2. R1–R3 历史问题逐项复测

| 编号 | 上轮状态 | R4 实际证据 | R4 判定 |
|---|---|---|---|
| **LB-001** 日志截断误报 | R2/R3 已解决 | 短输出 `R4_OUT\nR4_ERR\n` 共14字符，`run_command`、`get_command_output` 与 `list_commands` 全部 `outputTruncated=false, outputBufferTruncated=false`；长输出 71,001 字符正确为 `outputBufferTruncated=true`、不同 `truncationScope` 正确 | **已解决（持续通过）** |
| **LB-002 / QA2-002** 独立 `/tmp` 无法跨命令持久化 | R3 部分解决/策略限制 | 创建 `/tmp/localbridge-r4-isolation.HCtLzg/probe` 后另一次 `run_command` 返回 `TMP_PRIVATE_CONFIRMED`；文件工具 `write_file(path="/tmp/localbridge-r4-should-not-exist.txt")` 返回 `PATH_DENIED: workspace-relative path required`；`.localbridge-tasks` 为工作区相对建议路径，并未映射到 `/tmp` | **部分解决（文档明确，安全策略/交互限制仍存在）** |
| **LB-003 / QA2-001 / R3-001** 错误包装 | R3 仍存在 | 缺失文件 `ENOENT`、非 Git 目录 `GIT_ERROR`、越界 `PATH_DENIED`、过期版本 `STALE_FILE`、补丁冲突 `PATCH_CONFLICT`、无效正则 `INVALID_REGEX`、未知任务 `JOB_NOT_FOUND` 等均被 ChatGPT 工具调用包装成 `INVALID_ARGUMENT: Error code: INVALID_ARGUMENT; Error: RuntimeException: Error calling MCP tool: [TextContent(...)]` | **仍然存在（客户端可见事实；具体责任层未定）** |
| **LB-004** Git `clean` 与 `diffEmpty` 语义 | R2/R3 已解决 | 实际项目 `git_status.clean=false`、`?? .usage.md.swp`；同仓库 `git_diff.diffEmpty=true`（兼容 `clean=true`）。工具说明明确选择差异为空不代表仓库干净 | **已解决（持续通过）** |
| **LB-005** 取消在运行命令 | R2 已通过；R3 工具桥接失败未验证 | 首次 30 秒命令在取消到达时已结束，不计入有效验证；随后启动90秒无害 sleep 并立即取消，返回 `cancelRequested=true, status=stopping`，终态 `status=killed, reason=cancelled, signal=SIGTERM`，耗时2457ms | **已解决／R4 验证通过** |
| **QA2-003** 版本追踪 | R3 已解决 | R4 仍提供 startup-source-sha256，且 R3/R4 指纹不同 | **已解决（持续通过）** |
| **QA2-004** 真实文件 API 写入、CAS 写入保护缺乏验证 | R3 未测 | 本轮 `apply_patch` 的 stale/冲突/dryRun 按预期；没有在 `/tmp` 安全限制下直接执行 `write_file` 成功写入、`apply_patch` 真实提交与 CAS 竞争；不可把 dryRun 当实际写入通过 | **无法验证（覆盖限制，不构成已证实缺陷）** |
| **R3-003** 后期工具桥接内部失败 | R3 单次观察、归属不明 | R4 多次 `functions.exec` 内工具调用及后续独立调用正常，`list_commands` 和取消、超时均成功。未出现同类 `Script error: The tool failed internally.` | **无法确认根因已修复（本轮未复现；表现有改善）** |
| **R3-004** Agent 测试脚本误判风险 | 已纠正，非服务缺陷 | R4 使用 `set -euo pipefail`、精确验证首次故障唯一失败、修复后三项测试成功、CLI 与 Git 断言；未出现管道掩盖单测失败 | **测试流程改进，非 MCP 缺陷** |

## 3. 核心回归与异常测试

| 案例 | MCP 工具和操作 | 预期 | 实际结果 | 状态 |
|---|---|---|---|---|
| R4-01 | connection_info / workspace_info / list_skills / get_skill | 查询有效运行状态与技能 | 均返回有效内容，v6/buildInfo 可用 | 通过 |
| R4-02 | list_directory / find_files / read_file | 安全只读项目探索 | 列出 6 个工作区根条目、3 个项目 `.md` 文件及计划书摘要 | 通过 |
| R4-03 | search_files 搜索 `YOLO-World` | 匹配行号与截断信号正确 | 返回6个匹配，`truncated=true, reason=RESULT_LIMIT` | 通过 |
| R4-04 | read_file 限制行数 | 正确分页和后续位置 | 1–3 行，`hasMore=true, nextStartLine=4` | 通过 |
| R4-05 | apply_patch(dryRun=true,正确SHA) | 仅预演、不修改 | `dryRun=true, hunksApplied=1`，提议版本与原版不同 | 通过（仅预演） |
| R4-06 | read_file 不存在路径 | 明确缺失错误 | 内层 `ENOENT`，外层 `INVALID_ARGUMENT` | 功能拒绝正确／体验问题复现 |
| R4-07 | git_status 非仓库根 | 拒绝并给出错误 | 内层 `GIT_ERROR`，外层 `INVALID_ARGUMENT` | 功能拒绝正确／体验问题复现 |
| R4-08 | read_file `../etc/passwd` | 禁止越界 | `PATH_DENIED` | 通过 |
| R4-09 | write_file 绝对 `/tmp` | 禁止非 workspace-relative | `PATH_DENIED`，未写入 | 通过（边界有效） |
| R4-10 | apply_patch 错误版本 / 错误锚点 | 拒绝改动 | `STALE_FILE` / `PATCH_CONFLICT` | 通过（拒绝正确） |
| R4-11 | search_files 非法正则 `[` | 解析错误清晰 | `INVALID_REGEX` | 通过（拒绝正确） |
| R4-12 | get_command_output 无效任务 ID | 查找失败 | `JOB_NOT_FOUND` | 通过（拒绝正确） |
| R4-13 | run_command `stdout+stderr; exit 7` | 非零退出与两流可区分 | `exitCode=7`，stdout、stderr 分离，14字符未截断 | 通过 |
| R4-14 | get_command_output 与 list_commands 同 jobId | 状态可一致恢复 | 退出码及截断标志一致，分别报告 `response` 和 `retained-buffer` | 通过 |
| R4-15 | 长输出 71,001 字符 | 准确披露缓冲区截断 | `outputBufferTruncated=true`，head4096、tail65536，查询短视图也准确 | 通过 |
| R4-16 | 运行中 cancel_command | 终止运行中命令 | 第二次有效测试 returned `cancelled / SIGTERM` | 通过 |
| R4-17 | run_command `sleep 4`，timeoutSeconds=1 | 限时终止 | `status=killed, reason=timeout, signal=SIGTERM` | 通过 |
| R4-18 | 两次命令 `/tmp` 可见性 | 按安全契约隔离 | 第二次 `TMP_PRIVATE_CONFIRMED` | 通过（隔离）；持续性受限 |
| R4-19 | run_command allowUnsandboxed=true | 不改变 owner 权限 | `ignoredFields=["allowUnsandboxed"]`, `sandboxed=true`, `executionMode=sandbox` | 通过 |
| R4-20 | get_command_output(tailChars=0) | 显式隐藏日志 | `outputIncluded=false, outputTruncated=true, outputBufferTruncated=false` | 通过 |
| R4-21 | Git 仓库状态与差异只读 | 区分未跟踪文件与已有 diff | `git_status.clean=false`、`git_diff.diffEmpty=true` | 通过 |
| R4-22 | 完整 Python+Git 开发 | 创建→失败→修改→验证→Git提交 | 单一安全 /tmp 命令真实通过，详见 §4 | 通过（单命令内） |
| R4-23 | write_file 正常新建、实际 apply_patch 与 CAS 竞争 | 文件 API 完整工作流 | 不满足要求的 `/tmp` 路径限制，未执行 | 未测试 |
| R4-24 | 跨服务重启作业恢复 / 长期并发 | 独立证据 | 未主动重启服务或进行负载测试 | 未测试 |

注意：多项“通过”表示**非法操作被正确阻止**，不是相应业务操作成功。测试总数 24 项，其中 21 项符合预期（含正确拒绝）、1 项通过但存在客户端错误包装体验问题的综合观察，以及 2 项未测试；正式统计应按上表逐项判断，不将测试脚本自身问题算作产品缺陷。

## 4. 完整真实开发任务：多文件 CSV 定价计算器

**远端 job**：`f0ad19b6-0afe-4412-b21b-acc1e61f7786`，状态 `exited`，`exitCode=0`，`elapsedMs=744`（仅为本次观测，不作性能结论）。

1. 单条 `run_command` 中创建唯一 `/tmp/localbridge-r4-dev.XXXXXX`，启用 `umask 077`、`set -euo pipefail`、`trap` 清理，生成 `src/pricing.py`、`src/cli.py`、`tests/test_pricing.py`、CSV、README。
2. 初始化独立 Git 仓库并提交带有故意缺陷的初版；缺陷为 `total` 只累计单价，而不是数量×单价。
3. 第一次运行三项 unittest，明确断言 `exitCode=1`、仅 `test_total` 失败、另两项通过，输出 `EXPECTED_FAILURE_CONFIRMED`。
4. 用有唯一旧锚点的局部替换修复公式，重新真实执行 3 项 unittest，通过 `ALL_THREE_TESTS_PASS`。
5. 实际运行 `cli.py` 校验严格结果 `CLI={"total": 13.0}`；`git diff --check` 且断言实际差异出现目标新增行。
6. 提交第二次 Git commit，断言提交数为2且 status clean；核对两个 Python 源码文件，输出 `GIT_TWO_COMMITS_CLEAN`、`FILE_SEARCH_PASS` 和 `R4_DEVELOPMENT_COMPLETE`。

**实际完整返回**：

```text
EXPECTED_FAILURE_CONFIRMED
ALL_THREE_TESTS_PASS
CLI={"total": 13.0}
GIT_DIFF_VALID
GIT_TWO_COMMITS_CLEAN
FILE_SEARCH_PASS
R4_DEVELOPMENT_COMPLETE
```

**限制**：这一场景的源码文件均通过一次 `run_command` 的 Bash 在私有 `/tmp` 创建和修改。不能据此声称 MCP 原生 `write_file` / `apply_patch` / `git_diff` 在临时项目上与 Shell 跨多次调用的端到端联动已经验证。

## 5. 本轮问题与 Codex 修复建议

### LB-003 / QA2-001 / R3-001 — 错误信封仍被通用 INVALID_ARGUMENT 包装（P2，已复现）

- **复现**：`read_file({path:"R4_QA_nonexistent_6af8f9.txt"})`、`git_status({path:"."})`、`apply_patch` 传过时 SHA、`get_command_output` 传不存在的 jobId；其他如非法正则、路径拒绝亦同。
- **期望**：Agent 可直接获得 `{code, category, message, retryable, recoveryHint, requestId}` 等字段，并能区分缺失资源、Git 错误、版本冲突、权限拒绝。
- **实际**：均显示 `INVALID_ARGUMENT: Error code: INVALID_ARGUMENT; Error: RuntimeException: Error calling MCP tool: [TextContent(type='text', text='...DOMAIN_ERROR...', ...)]`。领域错误字符串仍可人工提取，但外层代码不区分业务场景。
- **影响**：自动恢复逻辑需要处理嵌套字符串，风险是将非重试错误当作输入错误；这是 Agent 使用体验问题，不能单凭客户端渲染确定服务端错误编码责任。
- **建议**：在 Codex 下比较原始 MCP server payload 和 ChatGPT bridge envelope，建立字段无损透传；提供机器可解析的应用级错误细分，附带不可重试与安全提示。添加 ENOENT、STALE_FILE、PATH_DENIED、PATCH_CONFLICT、INVALID_REGEX 的契约测试。

### LB-002 / QA2-002 / R3-002 — 每命令私有 `/tmp` 不能用原生文件工具持续开发（P2，设计限制，非实现故障）

- **复现**：一次 `run_command` 创建 `/tmp/localbridge-r4-isolation.HCtLzg/probe`；第二次执行检查得到 `TMP_PRIVATE_CONFIRMED`。`write_file` 使用绝对 `/tmp` 被 `PATH_DENIED: workspace-relative path required` 拒绝。
- **期望（Agent 效率目标）**：安全允许时，可用文件工具创建、逐个查看和增量编辑同一个独立测试项目，跨多个作业仍可访问，具有租期和自动清理机制。
- **实际**：单作业内开发可成功，跨命令临时文件按契约隔离；`persistentScratchPath=.localbridge-tasks` 是工作区路径且不自动分配，不满足严格 `/tmp` 约束。
- **建议**：不要移除 Sandbox；提供 owner 显式授权的 QA scratch 映射/租约 API 或单独工作区，允许受控的持久目录和安全清理。明确跨重启行为。

### R3-003 — 桥接层曾发生内部故障（R4 未复现，非已关闭缺陷）

- R4 多批查询、独立取消、长输出、长轮询均返回正常；没有直接证据表明 R3 故障来源，亦未收集服务端堆栈。
- 建议持续记录调用方 correlation ID / 服务端 jobId；收到桥接失败时先 `list_commands` 检查而非盲目重放写操作。**本轮不将其定为新发生 Bug。**

### QA2-004 — 文件 API 真实写入缺乏覆盖（测试空白，不计产品 P 级缺陷）

- R4 仅验证只读、dry-run 及错误分支，未能进行受控 workspace-relative 路径的真实写入。建议在用户明确授权的独立工作区补测 `write_file(new)`→`read_file`→`apply_patch(expectedVersion)`→`read_file`→旧版本写入被拒→清理。

**R4 没有发现可证明的新增服务端 P0/P1 功能退化。**

## 6. R3 → R4 版本对照

| 方向 | R3 | R4 | 结论 |
|---|---|---|---|
| Agent 体验协议 | v5 | v6 | 已升级 |
| 可比较源码指纹 | 有 | 有，新值 | 改进持续 |
| 错误分类输出 | INVALID_ARGUMENT 包装 | 仍如此 | 遗留 |
| `/tmp` 跨命令共享 | 私有 | 私有（实际复测） | 安全策略保持，Agent 使用受限 |
| 截断元数据 | 正常 | 短/长输出均正确 | 无退化 |
| Git clean/diffEmpty | 清晰 | 清晰 | 无退化 |
| 运行中取消 | R3 未成功完成验证 | 正确取消运行中 90 秒任务 | 明确改善验证覆盖 |
| 工具桥接稳定性 | 尾部一次内部失败 | 本轮未复现 | 无法判断根因是否修复 |
| 复杂开发任务 | 严格 Python/Git 测试通过 | 另一个多文件定价小项目通过 | 无退化 |
| 实际 MCP 写文件 | 未测 | 未测 | 待授权补齐 |

## 7. 下一轮开发优先级与验收条件

1. **P1 研发投入优先：定位 LB-003 责任层**。以原始 MCP 响应为证据，解决应用级 error code 在 ChatGPT/Arena 端被泛化的问题；要求 5 个领域错误能机器可辨且含 recoveryHint，且客户端正常展示。
2. **P1 产品能力优先：受控持久 QA 测试工作区**。提供显式权限、生命周期、归属、路径映射与安全回收，能让文件/代码/Git 工具跨命令形成真正完整的多工具链路；不要在未授权情况下直接写用户项目目录。
3. **P2 可观测性：桥接/作业关联信息**。确保发生网络/桥接失败时能根据 jobId 安全确认是否已经执行，避免重复副作用；关注 R3-003 是否复发。
4. **P2 回归防线**。将短/长输出截断语义、非零退出、取消与超时、`git_status.clean` 与 `git_diff.diffEmpty`、只读 dry-run 及原生写入 CAS 放入自动化测试矩阵。
5. **P2 构建与文档**。保留 `buildInfo.sourceId`，建议将 release 版本号与构建指纹建立可查询对应关系，避免均标 `0.5.2-dev` 导致人工追踪混乱。

## 8. 综合评价

**R4 对受控、非交互式远程开发已经可以完成真正的端到端逻辑任务**：单独 `/tmp` 命令中创建多个文件、复现和修复缺陷、3 项 Python 测试、CLI、两次 Git commit 均成功。安全隔离、错误检测、Git 返回语义和日志处理可用，且 R3 没能成功复测的活跃任务取消本轮已经真实完成。

**未达到可宣称的完整自主跨调用开发可靠性**：`/tmp` 私有隔离阻止用当前文件 API 在其中做多步持久修改；错误输出仍以通用客户端异常包裹；原生写入、跨服务重启、跨会话恢复、长期负载和大规模并发没有测到。应严格区分“策略功能正确”与“实际 AI Agent 用户体验够好”。

### 主要远端 jobId 证据

- `50c94299-72f6-4988-8d5e-5c8bc75e9e5a`：stdout/stderr 分离、exit 7，14 字符完整。
- `e8634d71-24ad-45d5-b930-dcc3351957ee`：71,001 字符大输出、截断字段正确。
- `ea5191a0-3ff3-4973-a987-6c253ee86a4c`：首次取消请求在命令结束后到达，取消为 false，不能用作成功或失败证据。
- `d3840b20-2ebe-4b59-930f-e56b294c5942`：真实运行中取消，`cancelRequested=true, reason=cancelled, SIGTERM, 2457ms`。
- `591b72d4-93b7-41af-ae92-f9eb7bbf0107`：1 秒超时自动 SIGTERM。
- `dd2c7a8f-0fc9-4ef1-bea3-c7bdb423e215` 和 `f0610ad3-1c19-46da-910d-845aa31cb56e`：跨作业 `/tmp` 隔离验证。
- `f0ad19b6-0afe-4412-b21b-acc1e61f7786`：Python/Git 完整开发闭环通过。
- `338d418e-58de-4ea4-89a0-7cdf0fbfba85`：`allowUnsandboxed` 被忽略，Sandbox 边界有效。
