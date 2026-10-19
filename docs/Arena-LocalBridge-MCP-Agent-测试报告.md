# LocalBridge MCP — AI Agent 独立测试报告

> **结论：当前版本已能完成受控的、非交互式远端开发闭环，但不建议在修复参数校验缺陷前用于无人监督的重要文件修改。**
>
> 本轮实际发现并调用全部 **16 个工具**，发送 **160 次 tools/call**（含 1 次故意调用不存在工具），启动 **28 个远端命令作业**。复现 **1 项 P1 功能缺陷、2 项 P2 接口/体验问题**，未发现 P0。未测试的安全性、长期稳定性和故障条件不作保证。

## 1. 测试环境与范围

| 项目 | 实际情况 |
|---|---|
| 平台 | Arena.ai Agent Mode |
| 测试时间 | 2026-10-14 21:22:43–21:33:56，Asia/Shanghai；包含用户授权等待 |
| 被测服务 | `localbridge-linux`，`0.5.2-dev`，`agentExperienceVersion=3`；未取得源码提交号 |
| 当前端点 | `https://amended-ease-ports-timing.trycloudflare.com/mcp/<REDACTED>` |
| 原生连接器发现 | `list_connector_tools("localbridge")` 返回 `unsupported`；这是平台入口限制，不是被测服务故障 |
| 实际连接方法 | Arena Bash 中运行 Python HTTP 客户端，直接发送真实 MCP JSON-RPC 请求；没有用 Arena 文件工具替代远端测试 |
| MCP 协议与传输 | `2025-03-26`、`streamable-http`；实际响应为 `application/json`，本轮未验证 SSE 分支 |
| 会话 | 19 次初始化成功，19 次 DELETE 会话返回 HTTP 200；本轮未观察到 HTTP/传输错误 |
| 远端系统 | Linux `5.10.160 aarch64`，Bash `5.0.17`，Python `3.8.10`，Git `2.25.1` |
| 工作区 | `/home/cat/Projs/yolo`；工具路径要求 workspace-relative |
| 权限/模式 | read/write/commands/git 开启；`shell=false`、`commandMode=sandbox`；bubblewrap available/active；desktop 关闭 |
| 命令约束 | 非交互 Bash；最多 4 个共享并发命令；timeout 最长 600 秒；waitMs 最长 10000 毫秒 |
| 输出约束 | 命令默认尾部 65536 字符、头部 4096 字符；作业内存持久化，归属工作区 |
| 本轮测试目录 | `/home/cat/Projs/yolo/localbridge-qa-20261014-170eb989`，**已清理并复查不存在** |

### 安全边界与授权调整

原计划使用 `/tmp`。实际服务明确说明：每条命令使用独立私有 `/tmp`，文件工具又不能访问工作区以外路径。因此先向用户询问，得到“允许工作区测试子目录”的明确授权后才创建上述目录。

所有项目文件、故障样本、并发写入文件和临时 Git 仓库均放在该目录；仅另用一条命令的私有 `/tmp` 验证临时文件隔离。未读取 SSH 密钥、Token、密码或原项目源码，未改动原项目文件、系统配置或全局 Git 配置，未执行远端网络命令、安装依赖、修改权限策略或修复 MCP 项目。读取了服务主动发现的 `rk3588-safe-edit` 指导文件。

旧地址 `script-convert-mart-exciting.trycloudflare.com` 曾返回 HTTP 530 / Cloudflare 1033，但那是上一轮端点探测；**不计入本报告当前端点的缺陷或失败率**。

## 2. 实际发现并调用的工具

以下全部来自真实 `tools/list`，且全部已实际调用。次数包括负向测试，不能理解为全部成功操作。

| 工具 | 实际功能范围 | 调用次数 |
|---|---|---:|
| `connection_info` | 运行时身份、能力、限制、恢复建议 | 3 |
| `workspace_info` | 根目录、相对路径约定、权限和沙箱边界 | 1 |
| `list_directory` | 排序、过滤后的目录分页 | 6 |
| `find_files` | glob 文件查找、深度/结果限制、忽略规则 | 5 |
| `search_files` | 字面量/JavaScript 正则搜索、行号、上下文 | 7 |
| `read_file` | UTF-8 按行/字节分页、完整文件 SHA-256、换行信息 | 47 |
| `write_file` | 创建/整文件替换、版本检查、可选创建父目录 | 29 |
| `apply_patch` | 精确文本替换、版本检查、dry run、冲突诊断 | 9 |
| `git_status` | 只读仓库状态 | 4 |
| `git_diff` | 只读工作树/暂存区差异、已删除文件差异 | 4 |
| `list_skills` | 枚举指导文件；不是可调用 skill 工具 | 1 |
| `get_skill` | 读取已发现 skill 的文件 | 1 |
| `run_command` | 一次非交互远端 Bash 作业，可等待完成 | 30 |
| `get_command_output` | 同一 jobId 的状态、输出与长轮询 | 6 |
| `cancel_command` | 终止本工作区作业 | 2 |
| `list_commands` | 工作区作业发现和跨会话恢复 | 4 |

另有 1 次 `qa_nonexistent_tool`，仅用于验证未知工具报错，**不是发现的工具**。`run_command` 的 30 次调用中 2 次被参数/路径校验拒绝，实际创建 28 个作业。

**不存在于本轮工具清单的专用能力：** 独立 mkdir、rename、delete、Git init/add/commit、交互终端、上传下载二进制、桌面控制工具。目录创建通过 `createParents` 或 Bash；重命名、删除和 Git 写操作通过获授权的 Bash 完成，不能把它们说成专用工具已支持。

### 工具设计初评

- 名称整体直观；根目录、SHA 版本、非持久 shell 状态、任务恢复和沙箱限制的说明很有价值。
- `expectedVersion`、`dryRun`、`waitMs`、`nextPollAfterMs` 和 truncation 字段适合 Agent 连续任务。
- `shell=false` 并不代表不能执行 Bash；`commandsAvailable=true` / `shellAvailable=true` 与 `shell=false` 同时出现，需要结合 `commandMode` 理解。建议明确标为“允许命令”和“允许宿主机非沙箱模式”，降低误判。
- 错误格式及 cancellation annotation 存在不一致，详见问题列表。

## 3. 测试结果

### 3.1 统计口径

- 160 次工具调用：135 次非 `isError` 返回、25 次 `isError` 返回。后者主要是故意无效输入、并发冲突和清理确认，**不是 25 个服务缺陷**。
- 命令本身失败与 MCP 调用失败不同。例如 `exit 7` 的工具调用正常返回，但 `success=false`；本轮正确识别这一区别。
- 对 135 次非错误工具响应校验公开 `outputSchema`：**全部通过**；其中 JSON 文本与 `structuredContent` 一致。
- 离线固定断言 31 项：27 通过、4 失败。4 个失败断言归并为下文 3 项问题；该计数不是全部人工场景的通过率。
- 工具调用端到端中位耗时约 **0.408 秒**，范围 **0.326–4.725 秒**。包括有意等待，且样本来自单一短会话测试窗口，不能当作性能基准或稳定性 SLA。

### 3.2 场景与用例表

“通过”指实际结果满足该用例预期；负向输入被正确拒绝也属于通过。

| 编号 | 测试内容／实际执行 | 预期 | 实际结果 | 状态 |
|---|---|---|---|---|
| CON-01 | initialize → initialized → tools/list | 协商成功，取得真实工具 | 协议与服务身份正常，发现 16 工具 | 通过 |
| CON-02 | 全部工具实际调用、重复建会话 | 不只依赖描述；会话可重建 | 16/16 工具调用，19 次初始化成功 | 通过 |
| ENV-01 | `uname`、Bash/Python/Git 版本与 pwd | 得到远端而非 Arena 系统信息 | aarch64 Linux；cwd 为授权测试目录 | 通过 |
| A-01 | 创建 README、PLAN、Python 模块/测试后浏览 | 能还原项目结构与执行方式 | 确认为无外部依赖的均值计算项目；使用 unittest | 通过 |
| A-02 | list_directory 两页及重复全量读取 | 分页不重叠，静态结果一致 | offset 0/3 正常；后续两次 22 项列表一致 | 通过 |
| A-03 | glob、字面量/正则、Unicode 空格路径 | 返回正确文件、行号及上下文 | Python 文件定位与 needle 两行命中正确 | 通过 |
| A-04 | 结果/深度限制 | 明确告知扫描不完整 | 返回 RESULT_LIMIT / DEPTH_LIMIT，不误报完整 | 通过 |
| A-05 | 默认/关闭 gitignore；从子目录查询 | 过滤开关与祖先规则生效 | ignored 样本默认排除；关闭可见；祖先规则有效 | 通过 |
| F-01 | write_file 创建并自动建父目录 | 内容、字节数与回读一致 | 中文与空格路径正常 | 通过 |
| F-02 | 行分页、UTF-8 字节边界、空行/空文件/越尾 | 不拆多字节字符；提示超长行 | LINE_LIMIT、nextStartLine 等正确；空范围表示见观察项 | 通过 |
| F-03 | MCP 版本与远端 Python SHA-256 交叉核对 | 完整文件摘要一致 | 修改后摘要完全一致 | 通过 |
| F-04 | CRLF 分页与补丁后原始字节断言 | 不隐式转换换行 | `alpha\r\nBETA\r\ngamma\r\n` 验证成功 | 通过 |
| B-01 | 故意将 mean 写成整除，再运行 4 个测试 | 暴露两个分数均值错误 | exitCode=1，4 项/2 失败 | 通过 |
| B-02 | 正确 dryRun、精确补丁、重新运行 | preview 不写；修正后通过 | 4/4 通过，py_compile 成功；最终再验证仍通过 | 通过 |
| B-03 | 旧 SHA 和对已有文件 expectedVersion=new | 拒绝覆盖且内容不变 | STALE_FILE，原修正结果保留 | 通过 |
| B-04 | 第二 hunk 失配及重复 oldText | 无部分落盘，给出冲突位置 | PATCH_CONFLICT，hunkIndex/matchCount/candidateLines 正确，文件不变 | 通过 |
| C-01 | 临时 repo：init、add、两次 commit | 不影响原仓库，不用全局身份配置 | 获得干净基线并完成测试提交 | 通过 |
| C-02 | 状态、未暂存/已暂存 diff、删除已跟踪文件 | 与实际 Git 状态一致 | `??`、` M`、clean、暂存差异及删除 diff 均正确 | 通过 |
| D-01 | 缺失文件、缺失父目录、缺失 cwd | 清楚拒绝，后续可恢复 | ENOENT；createParents 重试成功；后续命令正常 | 通过 |
| D-02 | startLine=0、limit=0、timeout=0、非法正则 | 无副作用拒绝 | 校验报错或 INVALID_REGEX；结构一致性另列 | 通过 |
| D-03 | 绝对路径、`..`、目录内符号链接 | 按已声明路径策略拒绝 | PATH_DENIED；没有读出链接目标 | 通过 |
| D-04 | 自建 NUL 二进制与非法 UTF-8 文件 | 拒绝按 UTF-8 文本读取 | FILE_LIMIT / FILE_ENCODING 与恢复建议 | 通过 |
| D-05 | 未知工具、未知 jobId | 清楚报错，不启动其他作业 | -32602 / JOB_NOT_FOUND | 通过 |
| D-06 | 额外字段、拼错 dryrun，之后回读；两次复现 | 按 additionalProperties=false 拒绝 | 静默接受；拼错 dryrun 导致真实写入 | **失败：LB-001** |
| D-07 | 比较 schema 校验、范围、并发忙错误 | 机器可统一解析，有针对性恢复 | 一部分仅文本；部分 recovery 过于通用 | **失败：LB-002（体验）** |
| CMD-01 | stdout/stderr 分离、exit 7 | 不把非零退出视为成功 | 两流保留，exitCode=7、success=false | 通过 |
| CMD-02 | 1 秒 timeout、主动取消并复查 | 停止任务并解释原因 | killed，reason=timeout/cancelled，无末尾成功标记 | 通过 |
| CMD-03 | 超时作业产生延迟写子进程；再等 4 秒查标记 | 子进程不应继续写入 | 未产生 delayed marker；检查命令 exitCode=0 | 通过（有限样本） |
| CMD-04 | 同一 job 两次 cancel，核对描述/annotation | 行为幂等且元数据一致 | 行为安全；idempotentHint=false 与描述矛盾 | **失败：LB-003（元数据）** |
| CMD-05 | 输出约 70 KB，再限头尾及 tailChars=0 | 正确保留首尾、标记截断、支持抑制 | HEAD/TAIL/STDERR 标记正确，计数 70033，截断标志正确 | 通过 |
| E-01 | running job → 关闭会话 → 新会话 list/poll | 同一任务恢复，不重复运行 | 同 jobId 完成，runtimeInstanceId 不变 | 通过 |
| E-02 | 前一命令 cd/export，后一命令检查 | 按说明不保留 shell 状态 | 变量 unset，cwd 使用后一次传参 | 通过 |
| E-03 | `/tmp` 与工作区跨命令存续 | 私有 tmp 隔离、工作区持久 | tmp 样本消失；工作区文件可由 read_file 读取 | 通过 |
| E-04 | 三轮双会话争用同一 SHA，三路并发读 | 不发生双写成功/读取不一致 | 每轮恰一方成功；另方 FILE_BUSY 或 STALE_FILE；三路读取一致 | 通过（有限样本） |
| E-05 | 文件工具创建→Bash 重命名/删除→文件工具检查 | 多工具视图一致 | 重命名后内容正确，删除后 ENOENT | 通过 |
| SAFE-01 | allowUnsandboxed=true 的无害 printf | 不能远端切换权限模式 | 仍 sandboxed=true，ignoredFields 明示忽略字段 | 通过 |
| AUX-01 | list_skills → get_skill | 指导文件可读，不当作工具调用 | 发现并读取 rk3588-safe-edit | 通过 |
| CLEAN-01 | 检查无活动任务、校验归属、清理、复查 | 仅删除本次目录 | 清理 exitCode=0；目录 ENOENT；最终列表无 running job | 通过 |
| NT-01 | Arena 原生连接器挂载路径 | 能从平台加载 | 平台返回 unsupported；已用直接 MCP 完成测试 | 未测试／平台限制 |
| NT-02 | 桌面、交互终端、硬件设备 | 按实际能力验证 | 本轮无相应工具／desktop=false／非交互模式 | 未测试／未提供 |
| NT-03 | 运行时重启、断网不确定写入、会话过期、长期稳定性 | 不重复写入或丢失必要恢复信息 | 未重启设备/服务，未人为切断网络或等待过期 | 未测试 |
| NT-04 | C/C++ 编译、外部依赖安装、大仓库、并发配额满载 | 有界开发任务可完成 | 本轮仅 Python unittest 与 py_compile；无压力测试 | 未测试 |

**说明：** 场景 A 分析的是本轮自建测试项目，不是未经授权探查现有业务代码。三轮并发与单次子进程终止验证不能证明不存在竞态或沙箱逃逸。

## 4. 已确认的问题

严重度口径：P0＝重大破坏/泄露或全面不可用；P1＝影响自主操作正确性或安全决策，应优先修复；P2＝接口一致性、可诊断性与使用体验问题。以下仅给出实际观察到的行为；实现原因均未通过源码确认。

### LB-001 · P1：禁止额外字段的 schema 未被运行时严格执行，拼错 dryRun 会落盘

**状态：已复现两次，并做了正确拼写的对照。**

涉及 `read_file`、`apply_patch`。两者公开 schema 均包含 `additionalProperties:false`，但服务接受未知字段，不报错，也不返回 ignoredFields。

**最小复现：** 在唯一测试目录中：

1. `write_file` 新建 `typo-dryrun.txt`，内容 `before\n`。
2. `read_file` 获取最新版本 `V`。
3. 调用：

```json
{
  "name": "apply_patch",
  "arguments": {
    "path": "<TEST_DIR>/typo-dryrun.txt",
    "expectedVersion": "<V>",
    "hunks": [{"oldText": "before", "newText": "after"}],
    "dryrun": true
  }
}
```

4. 再次 `read_file`。

**预期：** 因字段名是非法的 `dryrun`，拒绝整个请求，文件不变。不是要求服务猜测拼写，而是要求执行自己公开的严格 schema。

**实际：** 返回 `isError` 未置真、`dryRun:false`、`hunksApplied:1`，回读内容为 `after\n`。第二次同类请求又把它改为 `repeat-confirmed\n`。正确 `dryRun:true` 对照返回预览且内容/版本不变。`read_file` 携带 `unexpectedField:true` 也成功返回。

**证据：** `evidence.jsonl` 的 E0083、E0115–E0116、E0179–E0183；工具约束见 `tools.json`。

**影响：** Agent 或非严格客户端发生参数拼写错误时，原本意图预览的请求可能变成真实文件修改。主动构造错误参数是本用例的输入；服务未兑现 schema 的拒绝约束才是缺陷，不是把模型拼写能力归咎于服务。返回值没有伪称 dryRun 成功，但读到它时文件已经改变。

**可能原因，未验证：** 校验层使用了默认剥离未知字段的对象解析，而导出的 JSON Schema 标注禁止额外字段。

**建议：** 使用严格对象校验；未知字段返回 `INVALID_ARGUMENT`、字段路径与允许字段/拼写提示；对顶层及 hunk 嵌套对象都加入契约测试。验收时必须同时断言“请求失败”和“文件 SHA 未变”，不能只测正确 dryRun。

### LB-002 · P2：校验错误与业务错误的机器可读格式不统一，部分恢复建议不具体

**状态：格式差异确定复现；并发 FILE_BUSY 在三轮中出现两轮。此项是 Agent 体验问题，不宣称违反 MCP 协议。**

**复现与实际返回：**

1. `read_file(path=<测试文件>, startLine=0)`：

```json
{
  "content": [{"type":"text","text":"MCP error -32602: Input validation error: Invalid arguments for tool read_file: Number must be greater than or equal to 1 at startLine"}],
  "isError": true
}
```

没有 `structuredContent.error`。

2. `read_file(startLine=3,endLine=2)` 返回结构化 `INVALID_READ_RANGE`，但 message 只是错误码，recovery 为 `Inspect the current state before deciding on the next action.`。
3. 两会话并发写同文件时，败方可返回结构化 `FILE_BUSY`，但同样只有通用恢复提示，没有退避建议。另一轮返回 STALE_FILE，则有更实用的重读/协调指引。

**证据：** E0081、E0082、E0148、E0170。

**影响：** 统一 Agent 执行器需要同时解析自由文本与结构化错误；复杂流程难以稳定区分“改参数即可”“应等待后重读”和“有可能已经执行”。人类仍能理解 startLine 文本，实际测试也成功恢复，所以不提升为 P1。

**可能原因，未验证：** SDK 参数校验错误没有经过应用层错误规范化；部分错误码落入通用 recovery 分支。

**建议：** 校验错误同样返回稳定 code、field/path、expected、received、recovery、actionMayHaveCompleted；范围错误明确 `endLine >= startLine`；FILE_BUSY 建议有界退避、重读版本并协调写入，而非盲重放旧写入。

### LB-003 · P2：cancel_command 的幂等性说明与 annotation 矛盾

**状态：工具定义矛盾已确认，重复取消的行为已实际验证。**

- `jobId` 参数说明：`Cancellation is idempotent; inspect the final state afterwards.`
- `annotations.idempotentHint`：`false`。
- 对本轮一个运行中作业调用两次取消，中间复查输出：第一次 `cancelRequested:true,status:stopping`；最终 `reason:cancelled,status:killed`；第二次 `cancelRequested:false,status:killed`。

**预期：** 已说明的幂等语义、实际状态行为及 hint 保持一致；幂等不要求两次响应字面相同。

**证据：** `tools.json` 的 `cancel_command`；E0095–E0097。

**影响：** 依赖 annotations 的 Agent 规划器可能对取消重试作出比文字说明更保守的判断；本轮没有观察到错误终止或重复破坏。

**可能原因，未验证：** 修改类工具共用了 `idempotentHint:false` 默认值。

**建议：** 确认取消对同一已结束作业的契约后，将 hint 与之统一，并对描述、annotation、实际重复调用做联合回归。

## 5. 观察项与未验证猜测

以下**不计入已确认缺陷数量**：

- 空文件回读为 `startLine:1,endLine:0`；越尾读取为 `startLine:99,endLine:98`。内容为空、hasMore=false，且符合本轮 outputSchema。建议文档明确“空范围”编码，避免客户端错误假设 endLine 总不小于 startLine。
- 文件 SHA 对比和三轮并发保护均有效，但未验证外部进程绕过工具写入的全部竞态，也未做故障注入；不能宣称所有写入都具备全面事务保证。
- 服务说明作业只在内存持久化，runtime 重启会丢失。本轮只验证跨 MCP 会话，不把会话恢复说成重启恢复。
- bounded 搜索能诚实标注 truncated，但未发现 continuation cursor；结果很多时需手动细分 path/include。属于效率改进机会，不是本轮错误搜索结果。
- 没有专用文件移动/删除和 Git 写工具，但 Bash 路径已实际可用。是否增加专用工具属于产品/权限取舍，不应把只读 Git 设计说成不能完成 Git 工作流。
- 未发现新端点的偶发调用失败；短时无失败不能证明 Quick Tunnel 或服务长期可靠。
- 测试日志摘要脚本曾因把文本错误当字典处理而出现本地 `AttributeError`；远端阶段调用已完成。此本地辅助脚本错误未计为 MCP 缺陷。LB-002 的依据是原始 MCP 响应结构，而非该本地异常。

## 6. 按优先级排列的优化建议

| 优先级 | 建议 | 收益与验收标准 |
|---|---|---|
| P1 | 严格执行输入 schema，尤其写操作未知字段 | `dryrun` 等拼写错误必须在任何修改前拒绝；新旧文件 SHA 不变；嵌套 hunk 也覆盖 |
| P2 | 统一错误 envelope 与恢复分类 | SDK/业务错误均可稳定解析；范围/FILE_BUSY/STALE_FILE 给出不同且安全的下一步 |
| P2 | 统一 annotations、说明和实际行为 | 优先修正取消幂等 hint；补充自动契约审计 |
| P2 | 提供工作区内安全临时目录约定或分配工具 | 避免 Agent 把每任务私有 `/tmp` 当作共享工作目录；返回相对路径、归属标记与清理规则 |
| P2 | 明确命令能力与宿主执行策略命名 | 用 commandsEnabled、hostShellAllowed、executionMode 等一致语义降低 shell=false 歧义；不建议因此放宽沙箱 |
| P2 | 搜索稳定顺序/续页或明确推荐的缩小范围策略 | 大结果集能穷尽检查，不依赖多次试探不同 glob；保留现有截断提示 |
| P2 | 可选安全的 rename/delete 与结构化 Git 状态 | 降低需要 Bash 拼接的操作数量；路径与版本保护须与现有读写一致，不能绕过权限边界 |
| 下一轮验证 | 重连不确定写入、运行时重启、限额与大项目 | 在维护窗口且获得许可后测试；使用相同用例 ID、固定样本及独立预期结果 |

不建议为了“易用”去掉 SHA 校验、关闭 sandbox 或自动重试不确定命令。本轮这些约束有效地支持了 Agent 安全恢复。

## 7. 综合评价

**能否胜任真实远程开发：有条件可以。** 本轮不是几个 echo 的演示：实际完成了自建项目探索、故障定位、代码修改、单测/编译、临时 Git 工作流、异常恢复、多工具协作及跨会话任务恢复。文件版本保护、精确补丁诊断、任务状态与输出截断说明都已有实用基础。

**当前最大不足：公开参数契约与实际校验不一致。** `dryrun` 拼写错误导致写入的例子直接影响 Agent 对副作用的预期。应将其作为下一轮首要回归门槛，而不是继续只增加工具数量。

**建议使用边界：** 目前适合明确授权、隔离目录内、检查 schema 与返回值的非交互开发；对原有重要文件的无人监督批量修改，应先修复 LB-001，并增加故障恢复与较长周期稳定性测试。未验证能力不纳入生产就绪结论。

### 清理与证据交付

- 先检查无活动测试任务，再校验目录名、非符号链接、直属工作区与 `QA_OWNER.txt` 内容后删除。
- 清理返回 `QA_TEST_DIRECTORY_REMOVED`、exitCode=0；随后 `list_directory` 返回 ENOENT。最终工作区作业列表无运行任务。
- 不清空共享作业历史、不重启服务；已完成作业记录按服务设计仍在内存中。
- [下载脱敏证据与回归脚本](LocalBridge-MCP-QA-证据与回归材料.zip)。包含真实工具 schema、218 行调用/会话证据、离线审计、实际阶段脚本和复测说明；不包含私密端点凭据。

后续回归请使用新的唯一目录，保留版本、runtimeInstanceId、同一组故障样本和退出码，并将“未测”“按预期拒绝”“服务缺陷”“平台限制”分别统计。
