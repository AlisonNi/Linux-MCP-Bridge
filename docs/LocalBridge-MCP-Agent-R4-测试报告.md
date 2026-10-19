# LocalBridge MCP — R4 回归测试与 Agent 使用体验报告

## 结论摘要

**本轮属于 `/tmp` 严格边界下的受限回归，不是完整修复验收。**

用户本轮明确选择仍仅允许 `/tmp`，未授权工作区测试子目录。当前 MCP 工作区仍是 `/home/cat/Projs/yolo`，专用文件/Git 工具只接受工作区相对路径，命令沙箱 `/tmp` 又按作业独立。因此：

- **R3 的 LB-006 修复效果无法验证。** 搜索说明已更新，但实际请求被 PATH_DENIED 阻断，不能把文档变化当作修复证据。
- **LB-004/BOM 保真、LB-005/Git 字面路径，以及可写文件上的完整版本保护流程同样未完成本轮验收。** 不用 Bash 的成功替代这些专用工具验证。
- 在允许范围内，实际完成了命令、错误/恢复、任务控制、输出、UTF-8 分块、新增 requestId，以及两阶段 `/tmp` Python/Git 开发任务。**未确认新的 MCP 服务缺陷。**
- 新增 requestId 已实测有效：所有调用都有 ID，样本内唯一，错误中的 ID 与响应元数据一致，客户端同名字段没有覆盖服务端 ID。
- **58 次工具请求，13 个本轮远端作业；34 项离线断言中 27 通过、7 未测试、0 失败。** 未测试项不能计为通过，也不能据此声称比 R3 更稳定。

**发布/修复验收意见：命令层局部验证通过；LB-006 等关键修复仍待可访问的隔离测试工作区，不能签署完整 R4 回归通过。**

## 1. 测试环境与安全范围

### 1.1 实际环境

| 项目 | R4 实测 |
|---|---|
| 平台 | Arena.ai Agent Mode |
| 原生连接器 | `list_connector_tools("localbridge")` 返回 unsupported；平台接入限制，不是服务缺陷 |
| 实际连接方式 | Python HTTP 客户端直接调用远端 MCP JSON-RPC；未把 Arena 本地执行当成远端结果 |
| 端点 | `https://emerging-engage-logs-stories.trycloudflare.com/mcp/<REDACTED>`；按用户链接及其后文本拼接 |
| MCP 协议/传输 | `2025-03-26`、streamable-http；本轮实际 JSON 响应 |
| 服务版本 | `localbridge-linux / 0.5.2-dev` |
| agentExperienceVersion | **6**，R3 为 5 |
| sourceId | `sha256:230d76052874596bfaa468e1639e5326f7adaca5989d0447d583506267c71f3c` |
| 构建身份 | `startup-source-sha256`，sourceFileCount=24，Node v24.21.0；服务自报，未读取源码独立重算 |
| runtimeInstanceId | `d21c680f-8993-4de7-9f2c-9afdc7db6abb`；本轮观察期间一致 |
| 远端系统 | Linux `5.10.160 aarch64`，Python `3.8.10`，Git `2.25.1`；均经远端命令取得 |
| 服务工作区 | `/home/cat/Projs/yolo` |
| 权限/模式 | write/commands/git 开启，commandsEnabled=true、hostShellAllowed=false、sandbox；非交互 |
| 本轮时间 | **2026-10-15 15:48:06–15:57:18，Asia/Shanghai**，包含确认范围与本地处理时间 |
| 连接结果 | 10 次初始化成功；未观察到 HTTP/传输错误；未做断网或长期稳定性测试 |

### 1.2 本轮没有沿用 R3 授权

发现工作区与 `/tmp` 限制冲突后，先询问用户。用户明确选择“仍严格限定 `/tmp`”。因此没有创建 `.localbridge-tasks/qa-r4-*`，没有修改原项目或 MCP 源码。

每个实际执行的测试载荷，都先通过引导程序分配：

```text
/tmp/localbridge-r4-<随机标识>
```

然后 `chdir` 到该目录才运行 Bash/Python/Git 载荷。后续载荷还设置 TMPDIR 为自己的目录，测试临时文件留在其中。正常退出时由 finally 删除本次创建的目录。

**重要区别：** `run_command.cwd` 为服务要求的工作区相对入口 `"."`；这只是引导进程的启动目录。实际测试的 pwd、文件写入、代码执行及 Git 仓库均位于新建 `/tmp` 子目录，有命令输出和 traceback 路径佐证；没有在工作区创建测试文件。

未读取敏感凭据、修改全局 Git 配置、安装依赖、执行远端网络测试或压力测试。Git 使用一次性提交身份，禁用 hooks/签名并排除系统/全局配置对测试写操作的影响。读取了已发现的 `rk3588-safe-edit` 指导文件，未将其当可执行工具。

### 1.3 真实边界阻塞证据

对 `/tmp/localbridge-r4-e793kof7` 路径调用以下工具，全部返回：

```json
{
  "error": {
    "code":"PATH_DENIED",
    "message":"PATH_DENIED: workspace-relative path required",
    "recovery":"Use a workspace-relative path; protected paths and symbolic links are refused.",
    "retryable":false,
    "actionMayHaveCompleted":false
  }
}
```

涉及 `read_file`、`list_directory`、`find_files`、`search_files`、`git_status`、`git_diff`、`write_file`、`apply_patch`，证据 **E0023–E0030**。

该临时样本已在命令中创建、读取并清理。因为一次客户端输出时序误判，路径探测发生在样本清理之后；因此这些结果**只证明绝对路径在路径策略层被拒绝**，不宣称证明两个文件系统视图能够共享活文件。返回是 PATH_DENIED 而非 ENOENT，与当前 schema/instructions 的约束一致。

这不是意外权限错误，也不是产品承诺失效；它是本轮用户边界与当前工作区配置不匹配所造成的测试阻塞。

## 2. 重新发现的工具与 R4 变化

重新执行 tools/list，仍为 16 个工具，全部名称均有实际调用。但其中 8 个专用文件/Git 工具本轮**只有边界或参数拒绝验证，没有成功功能操作**。

| 工具 | 调用数 | 本轮实际覆盖 |
|---|---:|---|
| connection_info | 7 | 身份、约束、构建摘要、requestId 控制试验 |
| workspace_info | 1 | 工作区、权限、scratch/私有 tmp 语义 |
| list_skills | 1 | 发现指导文件 |
| get_skill | 1 | 读取发现的指导文件 |
| run_command | 15 | 13 个作业；另 2 次非法参数拒绝 |
| get_command_output | 8 | 查询已有作业、恢复、取消后状态、限长输出 |
| cancel_command | 2 | 同一作业重复取消 |
| list_commands | 3 | 跨会话恢复、最终状态检查 |
| read_file | 7 | `/tmp` 路径拒绝、额外字段、范围/类型/缺参错误 |
| list_directory | 2 | `/tmp` 路径拒绝、非法 limit |
| find_files | 1 | `/tmp` 路径拒绝 |
| search_files | 3 | `/tmp` 路径拒绝、空 pattern、非法正则 |
| write_file | 1 | `/tmp` 路径拒绝；没有实际写入 |
| apply_patch | 3 | `/tmp` 路径拒绝、dryrun typo、嵌套额外字段拒绝 |
| git_status | 1 | `/tmp` 路径拒绝 |
| git_diff | 1 | `/tmp` 路径拒绝 |

合计 57 次已发现工具调用，另 1 次故意调用 `qa_r4_unknown_tool`，验证 TOOL_NOT_FOUND；它不是实际发现的工具。

### R4 变化

1. **搜索定义变化：** description/outputSchema 明确 search_files 保留 U+FEFF、去除 LF/CRLF 行结束符，显示每行最多 1000 字符。此处是发现结果，**不是 LB-006 功能通过结论**。
2. **requestId：** initialize instructions 声明 `_meta.localbridge.requestId` 由服务生成，错误也有 error.requestId；强调它不授权重试。
3. **恢复指引：** 新说明要求隧道/连接器失败后检查当前端点、比较 runtime/source 身份并 list_commands。说明可见，实际断网恢复本轮未测。
4. 主版本仍为 0.5.2-dev，但 experience 和 sourceId 与 R3 不同，版本材料可以区分。

## 3. R1～R3 历史问题复测

本表“本轮状态”指 R4 的证据能否重新验收完整问题，**不表示无证据地重新打开 R3 已关闭问题**。

| 问题 | 上轮已知状态 | R4 实际执行 | 本轮状态 |
|---|---|---|---|
| **LB-001 / P1** 未知字段被忽略、dryrun typo 落盘 | R2/R3 已解决 | dryrun、嵌套 unexpected、read_file 额外字段均返回 INVALID_ARGUMENT；但不存在本轮可供文件工具正常写入的测试文件，不能做有效路径上的前后 SHA 闭环 | **无法验证完整闭环；参数拒绝部分通过** |
| **LB-002 / P2** 错误格式和恢复提示 | R2/R3 已解决 | 本轮 23 个错误均结构化，范围/缺参/类型提示正常；FILE_BUSY 必须争用可写文件，本轮无法触发 | **无法验证完整覆盖；已测错误路径通过** |
| **LB-003 / P2** 取消幂等说明矛盾 | R2/R3 已解决 | hint=true；第一次请求终止，poll 得到 killed/cancelled；第二次 cancelRequested=false | **已解决，抽查未退化** |
| **LB-004 / P1** BOM 读写/补丁保真 | R3 已解决 | read/write/apply_patch 的 `/tmp` 样本路径均被拒绝；Python 对 BOM 的成功处理不能替代 MCP 文件工具测试 | **无法验证** |
| **LB-005 / P2** git_diff 的字面路径筛选 | R3 已解决 | 专用 git_diff 对 `/tmp` 路径拒绝；临时仓库原生 Git 成功不等于该工具通过 | **无法验证** |
| **LB-006 / P2** search_files 首部 BOM 语义不一致 | R3 仍存在 | 当前描述声称已保留 BOM；实际含 U+FEFF 的搜索请求在路径阶段 PATH_DENIED，未进入文件搜索 | **无法验证，不能签署关闭** |

没有把“无法验证”写成“仍然存在”，也没有仅凭更新的描述写成“已解决”。历史验收样本与问题编号保留，待具备安全测试工作区后继续。

### 已测输入错误证据

- **E0031：** 错拼 `dryrun:true` → INVALID_ARGUMENT，issue.path=`["dryrun"]`。
- **E0032：** hunk 内额外字段 → issue.path=`["hunks",0,"unexpected"]`。
- **E0034–E0038：** startLine=0、反向范围、字符串行号、null maxBytes/缺 path 等错误，返回具体字段或约束。
- **E0041：** 非法正则 `[` → INVALID_REGEX；未访问原工作区文件。

这些检查发生在执行/路径访问之前。它们提供输入校验的实际证据，但不能绕过本轮写入权限条件来扩大结论。

## 4. 核心功能回归结果

| 用例 | 工具/操作 | 预期 | 实际结果 | 状态 |
|---|---|---|---|---|
| 连接与发现 | initialize、tools/list、info | 获取真实版本与定义 | 16 工具，experience=6，10 次初始化成功 | 通过 |
| 系统与执行目录 | run_command 中启动 `/tmp` 载荷；uname、版本、pwd | 远端执行且目录合规 | aarch64 Linux，pwd 为 `/tmp/localbridge-r4-*` | 通过 |
| 文件/目录基础 | Python 在私有 `/tmp` 创建 9 个项目文件、目录、读取/定位源码 | 文件与运行内容一致 | 实际写入、目录列表、源码快照和 SHA 正常 | 通过，**仅 Shell 路径** |
| 专用文件工具 | 文件工具访问 `/tmp` | 当前策略应拒绝绝对路径 | 8 个文件/Git 路径请求均 PATH_DENIED | 边界检查通过；正常功能未测试 |
| 参数错误 | 空 command/pattern、缺 path、类型错误、timeout=0、limit=0 | 拒绝且有可诊断信息 | INVALID_ARGUMENT；额外字段严格拒绝 | 通过 |
| 不存在命令 | Bash 调用唯一不存在可执行名 | 正确失败，不误报成功 | exit=127，stderr 包含 command not found | 通过 |
| 不存在文件 | `/tmp` 内 Python 读不存在文件 | 正确失败并返回异常 | exit=1，FileNotFoundError | 通过，**非 read_file 正向测试** |
| 非零退出/流分离 | stdout OUT_MARK、stderr ERR_MARK、exit 7 | 两流和退出码准确 | exitCode=7，success=false，两流正确 | 通过 |
| 错误后恢复 | 后续正常命令 | 服务仍可执行 | recovered-after-errors，exit=0 | 通过 |
| 短超时 | timeout=1、sleep 3、后置标记 | 终止且不输出后置标记 | killed/timeout，无 BAD_AFTER_TIMEOUT | 通过 |
| 主动取消 | 新作业→cancel→poll→再次 cancel | 安全终止且重复安全 | killed/cancelled；第二次未重复请求终止 | 通过 |
| 跨会话恢复 | 启动→关闭会话→新会话 list/poll 同 jobId | 不重复提交命令 | 同 jobId 完成，输出 cross-session-done | 通过 |
| 长输出 | 约 70 KB 输出，head/tail 限制 | 首尾可读并标注截断 | HEAD_MARK/TAIL_MARK 与 buffer flags 正常 | 通过 |
| 抑制输出 | get_command_output tailChars=0 | 不返回输出内容 | outputIncluded=false，两流为空 | 通过 |
| UTF-8 分块 | 中文/emoji 每个字节间隔 80 ms 写 stdout/stderr | 正确拼接多字节字符 | 两流均为 `中😀`，无替换字符；整块写出对照也正确 | 通过 |
| Git CLI | `/tmp` 仓库 init/add/commit/status/diff/cached diff | 差异仅包含预期代码修正 | core.py 一行舍入表达式变化，暂存差异一致 | 通过，**非专用 Git 工具** |
| 新 requestId | 正常/错误/重复请求/客户端 meta | 服务端生成、唯一、关联正确 | 58/58 有 ID，58 个不同值，错误 ID 匹配，客户端未覆盖 | 通过（样本内） |
| 工作区共享开发 | 文件工具+命令共同操作同一项目 | 完整跨工具闭环 | `/tmp` 隔离与相对路径策略不满足测试条件 | **未测试／阻塞** |

### 结果口径

- 58 次请求中，35 次非 `isError`、23 次 `isError`；后者均为本轮有意负向输入或路径策略验证，不按“23 个 Bug”统计。
- 35 次非错误响应全部通过当前 outputSchema 校验，文本 JSON 与 structuredContent 相符。
- 命令 exit=1/7/127 与 MCP isError 是两层不同结果；例如人为引入的测试失败由命令工具正常返回，不算工具异常。
- 共 34 项离线断言：**27 PASS、7 NOT_TESTED、0 FAIL**。7 项未测均有明确边界原因。与 R3 的 40 项集合不同，不比较原始通过率。

## 5. 完整开发任务：在严格 `/tmp` 中的可行部分与绕行成本

### 5.1 任务与复用基线

复用 R3 的销售汇总逻辑及 6 项单测，以保持应用层条件可比：

```text
sales_report/{__init__.py,core.py,__main__.py}
fixtures/{sales.csv,invalid.csv}
tests/test_core.py
README.md、PLAN.md、.gitignore
```

功能：读取含 BOM/CRLF 的 CSV，用 Decimal 按行舍入到分，按 SKU 汇总，输出 JSON；不安装依赖。

### 5.2 两阶段实测

**阶段 A，E0051：**

1. 新建 `/tmp/localbridge-r4-u1dzcbc6`，创建上述 9 个文件并返回目录结构/README。
2. Git 初始化、建立正确基线提交。
3. **6/6 单测通过。**
4. 主动把 `rounding=ROUND_HALF_UP` 改成 `ROUND_DOWN`。
5. **2/6 单测失败，exitCode=1**：`1.23 != 1.24`，重复 SKU 明细为 `0.00` 而非 `0.02`。
6. 从远端返回完整故障 core.py 及 SHA，然后清理本作业目录。

故障源码 SHA-256：

```text
e8b08c808c9a138166c8bbb335d063b75c164ca378568209ddcde0fb070126ad
```

Agent 读取实际失败输出后，确定需要恢复 half-up 舍入。

**阶段 B，E0055：**

1. 新建 `/tmp/localbridge-r4-gs0yr3j9`，按返回的故障源码快照重建项目；远端计算 SHA，与阶段 A 完全相同。
2. 打印 ROUND_DOWN 所在行，确认第 12 行是金额计算；在新仓库提交故障基线。
3. 精确替换唯一的 `rounding=ROUND_DOWN` 为 `rounding=ROUND_HALF_UP`。
4. **6/6 单测通过，py_compile 成功**。
5. CLI 独立断言通过，输入 BOM 原始字节仍在：

```json
{"items":{"book":"4.20","苹果":"1.24"},"total":"5.44"}
```

6. 非法负数量输入按预期 exit=2，stderr 为 `input error: negative price or quantity`；再次运行有效输入成功。
7. 原生 Git status 仅 ` M sales_report/core.py`；工作树与暂存区 diff 均只显示预期的舍入表达式修正。
8. 输出 PROJECT_SUCCESS 并清理阶段 B 目录。

### 5.3 不应夸大的结论

**代码逻辑的开发—故障—诊断—修复—验证链条完成了，但不是同一远端共享项目的完整跨工具流程。**

每条命令有独立 `/tmp`，所以无法用下一次 run_command 直接修改上一次目录；本轮必须通过输出传回源码快照，在客户端保存，再在下一作业重建。两阶段 Git 仓库也是分别创建的，不是同一个连续仓库历史。

真实绕行成本：

- 项目文件与仓库重复初始化两次；跨阶段携带源码和校验和。
- 文件浏览、读取、修正与 Git 检查只能通过授权 Bash/Python 实现，不能使用更便利的专用工具。
- 多工具协作主要限于 run_command/get_command_output/list_commands/cancel_command，不足以验证 read_file→apply_patch→git_diff 的常规闭环。

这些是当前测试边界与部署配置造成的能力限制，不是已经证实的代码回归；也不能因为绕行后应用结果正确，就认为用户要求的全部开发体验已通过。

## 6. 新增 requestId 的实际验证

这是 R4 中本轮能够充分验证的新增能力。

- **58 次 tools/call 都有 `_meta.localbridge.requestId`，样本内 58 个不同值**，正常调用和错误调用均覆盖。
- 23 个错误的 `structuredContent.error.requestId` 均与该响应 `_meta.localbridge.requestId` 一致。
- `_meta.localbridge.runtimeInstanceId` 与本轮运行时一致。
- 对两次只读 connection_info 请求，在请求参数 `_meta` 中提供：

```json
{"localbridge":{"requestId":"qa-client-supplied-not-authoritative"}}
```

E0085/E0086 返回的服务端 requestId 分别为：

```text
0200e89c-75d5-4857-b744-64a49979ef06
3b208cc2-a348-447c-a532-70fea36f4c1a
```

没有采用客户端值，两个请求也没有复用 ID。

**结论边界：** 已验证的是对外 ID 生成与响应关联；未读取服务端审计日志，因此没有验证日志中是否完整记录了对应事件。requestId 不是幂等键，不能用作不确定写入的自动重试许可。

## 7. 新问题、疑似问题和环境/客户端限制

### 7.1 已复现的新服务缺陷

**本轮已测范围内：0 项。** 不新增 LB-007，避免把受限条件或客户端失误包装为服务 Bug。

这不意味着 R4 无缺陷，更不意味着 LB-006 已修复；主要待修验证对象恰好不在本轮可执行的文件工具范围内。

### 7.2 ENV-R4-01：测试环境阻塞（非产品缺陷）

- **表现：** 用户要求所有写入/运行/Git 测试在 `/tmp`，当前文件工具只支持非 `/tmp` 工作区，私有 `/tmp` 又不能跨作业共享。
- **证据：** workspace_info、工具 inputSchema，以及 8 个实际 PATH_DENIED 返回。
- **影响：** LB-004～006、有效文件上的 LB-001 完整闭环和 FILE_BUSY 无法验收。
- **建议：** 由设备所有者配置一个经确认由文件工具与命令共同可见的独立 `/tmp` 测试工作区，再运行固定用例；必须确认沙箱私有 `/tmp` 挂载不会遮蔽该工作区。不要让 Agent 通过软链接、路径穿越或宿主命令绕过边界。
- **优先级：** 下一轮修复验收的前置条件，不将它赋予产品 P0/P1 缺陷等级。

### 7.3 CLIENT-R4-01：异步输出被本地脚本过早解析（已恢复，非服务缺陷）

探针作业用 waitMs=200 启动时，返回已有 `QA_TMP`，但 SHA 输出尚未产生。本地脚本错误地假设两者同时出现，调用正则 `.group()` 导致 AttributeError。

- MCP 正确返回 `status=running,completed=false`；这是合法增量输出。
- 没有重新提交命令。使用已返回的 jobId 调用 get_command_output，恢复到 exit=0，取得完整 SHA 和清理记录。
- 后续路径请求仅作为路径策略验证；没有声称它们在活文件上验证了前后内容不变。
- **改进客户端建议：** 等待明确的输出标记或完成状态；不得根据首个字段出现就假定剩余字段已完整。这不要求修改 MCP 服务。

## 8. R3 与 R4 对比、Codex 下一轮建议

| 维度 | R3 | R4 可得结论 |
|---|---|---|
| 测试授权 | 获准工作区唯一子目录 | 本轮明确仅 `/tmp`，覆盖范围不同 |
| LB-006 | 实际复现搜索 BOM 漏检 | 描述和 schema 已更新；功能受阻，修复结论仍待验证 |
| BOM patch / literal Git | R3 实测修复 | 本轮专用工具无法重测，不推翻历史结论，也不新增“通过”证据 |
| 参数与错误 | 结构化错误、严格字段 | 已测参数/范围/缺参检查保持；FILE_BUSY 未测 |
| 命令任务控制 | 可用 | 退出码、超时、取消、会话恢复、长输出本轮通过 |
| 文本输出 | 已有 Unicode 场景 | 本轮新增逐字节 UTF-8 边界，中文/emoji 双流通过 |
| 审计关联 | 未提供本轮这种 requestId 验证 | 生成/唯一性/错误关联/客户端不可覆盖已通过 |
| 完整开发体验 | 专用文件工具与 Git 工具闭环 | 只能 Shell 绕行，跨作业需快照重建；不能直接比较体验提升 |
| 稳定性 | 有旧隧道中断后换址 | 本轮窗口未见传输错误；短时样本不足以证明长期改善 |

### 下一轮最值得优先处理的事项

1. **先补齐安全验收环境**：提供符合 `/tmp` 要求、文件工具与命令都能操作的测试工作区。否则继续增加 Shell 用例也无法回答 LB-006 是否真正修好。
2. **复跑 LB-006 原始矩阵，不降低标准**：
   - BOM+LF、BOM+CRLF、BOM-only、双 U+FEFF、行中 U+FEFF、普通 UTF-8 对照。
   - 字面 U+FEFF 应命中所有实际存在行；`^\uFEFFfirst$` 应命中首行；原文语义下 `^first$` 不应误匹配 BOM 首行。
   - read_file 行内容与 search_files.text 对齐，仅去除文档规定的行结束符。
   - 使用独立原始字节 oracle，不能用工具自证。
3. **同时抽查 LB-004/LB-005 与版本冲突**：防止搜索修复破坏已有保真或字面路径行为；本轮未验证，不能省略。
4. **保留 requestId 契约测试**：增加服务端日志关联的实现侧测试，并继续明确其不是重试/幂等授权。
5. **客户端改善**：根据 completed、nextPollAfterMs 和输出标记恢复，避免本轮 CLIENT-R4-01 这种误判；这是客户端事项，不应误派为服务修复。

## 9. 清理、证据和最终评价

### 清理结果

- 13 个本轮提交作业均有终态：11 个正常退出，1 个 timeout，1 个 cancelled；“正常退出”包含预设 exit=1/7/127，不表示业务成功。
- 11 个正常退出作业均在至少一次输出视图中记录 `QA_CLEANED=<本次目录>`；调用 tailChars=0 后看不到该标记不代表未清理。
- 2 个强制终止作业已确认结束，finally 清理代码没有完成记录。它们使用每作业私有 `/tmp`，其生命周期由沙箱处理；**本轮没有另行验证宿主侧临时挂载回收，不作已独立清理证明**。
- 最终 list_commands 无运行作业。共享列表可能含其他任务，报告只按实际提交的 13 个 jobId 统计；没有取消其他作业或删除其目录。
- 未在远端工作区创建测试文件，也没有清空共享作业历史。

### 最终评价

**R4 的命令接口、新增请求追踪及受限临时项目执行在本轮表现正常；但当前配置不能在用户坚持 `/tmp-only` 的前提下提供专用文件工具参与的跨作业开发体验。**

因此，本轮报告可以用于确认命令层与 requestId 的验证进展，也能明确下一轮验收前置条件；不能用于宣布 R3 全部问题关闭或 R4 完整回归通过。未知的修复状态应继续保持待验证，而不是为了得到更好看的结论转成通过。

[下载 R4 脱敏证据与测试材料](LocalBridge-MCP-R4-证据与回归材料.zip)

包含 **89 行**原始会话/调用证据、工具 schema 与 R3 差异、离线断言、两阶段项目脚本、故障源码快照和原始日志。报告中的 E#### 为本轮 evidence.jsonl 行号；不包含私密 MCP 路径或会话 ID。
