# LocalBridge MCP — R5 回归测试与 Agent 实战能力评估

## 结论摘要

1. **本轮最重要的发现（R5-001 / P1）：当前设备上运行的构建与 R4 完全相同，第五轮“代码修改与功能优化”没有出现在实际部署的实例中。** 证据：重启前后两个实例自报同一 `sourceId=sha256:230d7605…`（24 个源文件、startup-source-sha256），16 个工具 schema 与 R4 逐字节一致，initialize 指令文本逐字一致（4671 字符），workspace_info 逐字段一致。这意味着本报告的“R5 复测”实际上是对 R4 同一构建的加深回归；若 Codex 已写入修改，需先核对设备部署/启动的源码位置。
2. **R4 的核心阻塞依旧：** 用户本轮仍要求写入/执行/Git 测试限定 `/tmp`，而文件与 Git 工具仍只接受工作区相对路径（`/tmp` 绝对路径一律 PATH_DENIED）。因此 **LB-004（BOM 补丁保真）、LB-006（搜索首部 BOM）、LB-001 完整写入闭环、FILE_BUSY 均维持“无法验证”**，不能凭搜索工具的说明文字关闭 LB-006。
3. **已测范围内未发现新的服务运行缺陷。** 命令层回归全面通过：退出码与双流分离、缺失命令/文件、错误恢复、短超时、取消幂等（含已完成作业）、跨会话作业恢复、70k 长输出、100k 单行、UTF-8 逐字节分块、**BOM/CRLF 输出保真（本轮新增）**、4 并发与 BUSY 上限提示、参数边界严格拒绝。
4. **新增 requestId 契约继续成立：** 110 次调用全部携带 `_meta.localbridge.requestId`，样本内 109+ 全部不同；35 个错误的 `error.requestId` 与响应元数据 100% 对应；客户端伪造同名 `_meta` 字段不被采用。
5. **完整开发任务已完成**（9 文件 Python 项目 → 6/6 测试 → 注入 HALF_UP→DOWN → 2 失败 → 定位第 12 行 → 修复 → 6/6 + CLI + 坏输入 + Git 审查）。因 `/tmp` 按作业隔离，仍采用 R4 的“源码快照 + SHA 校验重建”绕行；两个临时仓库分别构建，不是共享持久工作区闭环。
6. 测试窗口内发生一次 Quick Tunnel 中断（Cloudflare 1033，用户说明系开发板重启）；官方参考客户端给出了正确的“不盲重试、先查状态”指引。重启后实例依旧与 R4 同构建。
7. 离线审计：**160 行证据、110 次工具调用、28 个作业（24 个正常退出并自带清理标记，2 超时 + 1 取消被强制终止，1 个无包装 `true` 作业正常退出）、33 PASS / 6 NOT_TESTED / 2 SUSPECT / 0 FAIL。** 未测试项不得计为通过。

## 1. MCP 连接与工具发现

### 1.1 连接与身份

| 项目 | R5 实测 |
|---|---|
| 端点 | `https://seminar-detective-darwin-functionality.trycloudflare.com/mcp/<REDACTED>`（令牌 64 位十六进制，按官方客户端校验规则拼接恢复；不入产物） |
| 接入脚本 | 用户提供的官方参考客户端（stdlib、无自动重试、密钥清洗、64 位令牌校验、NoRedirect）；QA 证据包装层只负责记录脱敏证据，不改变传输语义 |
| MCP 协议/传输 | `2025-03-26`、streamable-http |
| 服务版本 | `localbridge-linux / 0.5.2-dev`，agentExperienceVersion **6** |
| sourceId | `sha256:230d7605…`（与 R4 完全相同）；sourceFileCount=24；kind=startup-source-sha256 |
| 运行实例 | 重启前 `69d72c1c-…`（快照 2026-10-16T01:05:06Z）；重启后 `ad168a51-…`（快照 2026-10-16T02:05:22Z） |
| 工作区 | `model-test` / `/home/cat/Projs/yolo`（与 R4 相同 id `4f00f31e-…`） |
| 权限/沙箱 | write/commands/git 开启，hostShellAllowed=false、commandMode=sandbox；命令私有 `/tmp`、`/dev/shm`；持久 scratch 建议 `.localbridge-tasks`（未分配） |
| 命令限制 | maxRunning=4，maxTimeoutSeconds=600，maxWaitMs=10000，outputTailChars=65536，outputHeadChars=4096 |
| 测试时间 | 2026-10-16 09:33–10:27（Asia/Shanghai；证据 UTC 01:33:27Z–02:27:06Z） |
| 连接结果 | 22 次 initialize 成功；1 次传输错误（隧道 530/1033，见 ENV-R5-001）；请求 ID 由服务端生成 |

### 1.2 工具发现

16 个工具与 R4 同名同构：connection_info、workspace_info、list_directory、find_files、search_files、git_status、git_diff、read_file、write_file、apply_patch、list_skills、get_skill、run_command、get_command_output、cancel_command、list_commands。

- `schema-diff.json`（R4→R5）：**0 处差异**（description/inputSchema/outputSchema 全部一致）。
- initialize 指令仍声明：read_file 保留 UTF-8 BOM 为 U+FEFF、`hasUtf8Bom` 描述全文件、编辑需最新 SHA-256 版本等。**说明文字不作为修复证据。**
- `git_diff.file` schema 明确“literal path … no glob or Git pathspec expansion”（LB-005 修复语义的文档面；行为面见 §2）。

### 1.3 部署身份核对（R5-001 的事实基础）

| 观测面 | R4 | R5 重启前 | R5 重启后 | 结论 |
|---|---|---|---|---|
| sourceId | 230d7605… | 230d7605… | 230d7605… | 完全相同 |
| 工具 schema ×16 | 基线 | 与 R4 一致 | 与 R4 一致 | 无任何改动 |
| initialize 指令 | 4671 字符 | — | 逐字相同 | 无任何改动 |
| workspace_info | 基线 | 逐字段相同 | 逐字段相同 | 无任何改动 |
| runtimeInstanceId | d21c680f… | 69d72c1c… | ad168a51… | 每次启动新实例 |

### 1.4 测试范围与安全边界

按用户指令，所有写入、代码执行、Git 操作均在每作业新建的 `/tmp/localbridge-r5-*` 私有目录进行（引导脚本先 mkdtemp+chdir，正常退出 finally 清理并打印 `QA_CLEANED`）。**未在工作区创建或修改任何文件**；对工作区只做只读操作（list/read/search/git_status/git_diff 及技能文件），未读取凭据、未做压力测试或越权网络操作。`run_command.cwd` 仍是服务要求的工作区相对入口 `"."`，载荷实际在 `/tmp` 子目录运行（输出与 traceback 路径可证）。

## 2. R4 与历史问题复测

| 问题 | 上轮状态 | R5 实测 | 本轮状态 |
|---|---|---|---|
| **LB-001 / P1** 未知字段/dryrun 误写/版本保护 | R2/R3 已解决；R4 只测到参数拒绝 | `dryrun` 未知字段拒绝（E0021）；缺 `expectedVersion`、错类型 `createParents` 均命名具体 issue（E0009/E0014）；`/tmp` 写入被路径策略拦截，无法做成功写入的 SHA 闭环 | **无法验证完整闭环；已测子项通过（不推翻 R3 结论）** |
| **LB-002 / P2** 错误结构与恢复建议 | R2/R3 已解决；FILE_BUSY 未测 | 本轮 35 个错误全部结构化（code/message/recovery/retryable/actionMayHaveCompleted/requestId）；新增 BUSY、JOB_NOT_FOUND、INVALID_READ_RANGE 等提示质量良好；FILE_BUSY 仍无安全可测路径 | **无法验证完整覆盖；已测错误路径通过** |
| **LB-003 / P2** 取消幂等 | R2/R3 已解决 | 运行中取消：`cancelRequested=true/stopping`→poll 得 `killed/cancelled`→再次取消 `cancelRequested=false`（E0099–E0103）；**已完成作业取消也返回 `cancelRequested=false`**（本轮新测，语义一致） | **已解决，抽查未退化** |
| **LB-004 / P1** BOM 读写/补丁保真 | R3 已解决 | write/apply_patch 无法在 `/tmp` 落盘（PATH_DENIED）；命令输出侧 BOM 保真通过（见 §3），但不能替代文件工具 | **无法验证** |
| **LB-005 / P2** git_diff 字面文件名 | R3 已解决 | `file=':(attr:broken'`、`':(top)README.md'`、`'*README*'` 均原样回显、`diffEmpty`、无 Git pathspec 报错（E0069 一带）；`./README.md` 被 PATH_DENIED（受保护组件）；schema 明示字面语义。含改动文件的完整筛选差异因无可用测试仓库未重测 | **已解决，抽查未退化（成功差异路径未重测）** |
| **LB-006 / P2** search 剥首部 BOM | R3 仍存在；R4 无法验证 | 搜索说明仍声称保留 BOM；全库 U+FEFF 搜索 0 命中（863 文件访问、无截断），工作区无任何 BOM 样本；`/tmp` 无法用文件工具造样本；Python 原生处理不能替代 MCP 搜索 | **无法验证，不能关闭** |
| **R4 ENV-01** `/tmp`-only 与工具路径策略冲突 | 环境阻塞 | 服务未改（同构建），用户约束未变，冲突依旧 | **仍然存在（环境/授权组合）** |
| **R4 CLIENT-01** 异步输出过早解析竞态 | 客户端问题 | 官方参考客户端 `wait` 按 `completed`/`nextPollAfterMs` 轮询、校验 jobId、不重放；本轮多次长轮询未复现 | **已解决（新客户端语义正确）** |

**R4“明确失败”的测试：0 项**（R4 为 27 PASS / 7 NOT_TESTED）。R5 的优先目标因此是 7 个未验证项；本轮仅 LB-005 的行为面从“无法验证”提升为实测抽查，其余 6 项仍被同一边界阻塞。

## 3. 核心功能回归结果

| 场景 | 工具 | 预期 | 实际 | 状态 |
|---|---|---|---|---|
| 连接/发现 | initialize、tools/list | 16 工具、新版本信息 | 16 工具；22 次 initialize 成功 | 通过 |
| 只读文件浏览 | list_directory、read_file | 元数据+分页正确 | 193 行计划文档分页 10–12、192–193 内容正确；`lineEnding=lf`、`hasUtf8Bom=false`、version=SHA | 通过 |
| 搜索对齐 | search_files | 行号/行文与 read 一致 | `参考项目分析`→line 3 与 read_file 一致；visited=863、skippedGitignored=17、truncated=false | 通过 |
| 搜索边界 | search_files | 空 pattern 拒绝 | INVALID_ARGUMENT（minLength=1） | 通过 |
| `/tmp` 路径策略 | 8 个文件/Git 工具 + run cwd | 拒绝绝对路径 | 一律 `PATH_DENIED: workspace-relative path required`（E0010/E0011/E0018/E0019/E0054/E0055/E0133） | 边界一致；功能未测 |
| 参数严格性 | write_file 等 | 缺/错/未知字段拒绝 | missing `expectedVersion`→issue `receivedType: undefined`；`createParents` 错类型→`invalid_type`；`dryrun`→`unknown_field` 并提示 dryRun 命名 | 通过 |
| 退出码/双流 | run_command | 三态准确 | exit 7 双流标记分离；127 command not found；Python FileNotFoundError exit 1 | 通过 |
| 错误后恢复 | run_command | 服务可用 | `recovered-after-errors` exit 0 | 通过 |
| 短超时 | run_command | 终止无后置输出 | `killed/SIGTERM/reason=timeout`，无 `BAD_AFTER_TIMEOUT` | 通过 |
| 取消/重复取消 | cancel_command | 幂等 | 见 LB-003；取消后 poll 显示 `killed/cancelled` | 通过 |
| 取消已完成作业 | cancel_command | 幂等不报错 | `cancelRequested=false, status=exited` | 通过（本轮新增） |
| 跨会话 | list/get | 同 jobId 可恢复 | 关闭 MCP 会话后新会话 list+poll 得 `cross-session-done-r5` 与清理标记（E0135/E0139） | 通过 |
| 长输出 70k | get_command_output | 首尾可读+截断标注 | totalOutputChars=70104、outputTruncated=true、HEAD_MARK/TAIL_MARK 均在对应视图 | 通过 |
| tailChars=0 | get_command_output | 无内容 | outputIncluded=false（R4 同语义） | 通过 |
| 100k 单行 | run/get | 处理不丢 | 正常返回、截断标注一致 | 通过 |
| UTF-8 分块 | run/get | 双流拼接无损 | 逐字节 80ms 写 `中😀`，双流均为 `中😀`、无 U+FFFD（E0160） | 通过 |
| **BOM 输出保真** | run/get | U+FEFF 不丢 | `﻿BOM_HEAD` 原样返回（E0108） | 通过（本轮新增） |
| **CRLF 输出保真** | run/get | `\r\n` 不规范化 | `a\r\nb\r\n` 原样返回 | 通过（本轮新增） |
| 并发上限 | run_command | 明确拒绝第 5 个 | `BUSY: 4 running commands maximum`、retryable=true、提示等待（E0115）；4 并发作业全部正常退出并自清理 | 通过 |
| 参数边界 | get/run | 越界拒绝 | tailChars=-1/999999999、waitMs=-5/999999、timeoutSeconds=0、空 command、cwd=`..`/`/tmp` 全部结构化拒绝；`waitMs=15000` 超上限被拒（E0107，客户端修正为 10000 后通过） | 通过 |
| requestId | 全部调用 | 生成/唯一/关联 | 110/110 携带、全部不同、35/35 错误关联（E0147/E0148 伪造 `_meta` 不被采用） | 通过 |
| 官方 CLI | lb_client | 跨客户端可用 | `info/tools/batch/call/wait` 按文档工作；错误输出含恢复指引 | 通过 |
| 工作区写入闭环 | write/patch/search(BOM) | 正常功能 | 用户禁止工作区写入 | **未验证（授权限制）** |

## 4. 完整开发任务评估

**任务：** 9 文件销售汇总 Python 项目（BOM+CRLF CSV、Decimal 逐行舍入、JSON CLI、6 项单测），全流程在 `/tmp` 私有目录经 MCP 的 run/get 工具完成。

**阶段 A（作业 `2264bfe1…`，E0151/E0154）：** 创建 9 文件 + Git 基线提交 → **6/6 通过** → 注入 `ROUND_HALF_UP→ROUND_DOWN` → **2/6 失败（`'1.23' != '1.24'`、重复 SKU `0.00 != 0.02`，exit 1）** → 输出故障 core.py 全文与 SHA → 自清理。

故障源码 SHA-256（两阶段一致性锚点）：

```text
e8b08c808c9a138166c8bbb335d063b75c164ca378568209ddcde0fb070126ad
```

**阶段 B（作业 `…`，E0157）：** 新 `/tmp` 目录按快照重建项目 → 远端 SHA 与阶段 A 完全一致 → 定位 `LOCATED_LINE=12`（金额计算行，第 2 行为 import）→ 精确替换回 `ROUND_HALF_UP` → **6/6 通过、py_compile 通过** → CLI `{"items":{"book":"4.20","苹果":"1.24"},"total":"5.44"}`（BOM 原始字节断言通过）→ 坏输入 exit 2 `input error: negative price or quantity` → `git status --porcelain` 仅 ` M sales_report/core.py` → 暂存区 diff 仅该行舍入表达式 → `PROJECT_SUCCESS` → 自清理。

**体验评估：**

- 任务端到端完成；工具调用链稳定：`run_command`(启动)→`get_command_output`(轮询)→结果自证，无状态丢失。
- **被迫绕行依旧存在：** 每条命令私有 `/tmp` 不能跨作业共享，必须把故障源码+SHA 作为状态载体传回客户端，在下一作业重建；两个阶段是两个独立 Git 仓库。这是环境约束的成本，不能宣称“跨工具共享持久工作区闭环”。
- 本轮新增记录的 Agent 成本：官方 CLI/包装层的等待语义正确后，未再出现 R4 式输出竞态；但 `/tmp` 限制仍迫使全部文件/Git 操作走 Shell，无法演练 `read_file→apply_patch→git_diff` 的原生编辑链路。
- 两个本地脚手架错误（元组解包 KeyError、`waitMs` 超限）均为**客户端失误**，服务端校验与恢复提示正确，未产生不确定远端动作（详见 §5.4）。

## 5. 新发现的问题

### 5.1 R5-001 / P1 — 声称的第五轮修改未出现在部署构建中（部署/版本管理，非运行时缺陷）

- **复现步骤：** 任意会话执行 `connection_info`，读取 `buildInfo.sourceId`；执行 `tools/list` 与 initialize，取指令文本。
- **预期：** 项目已完成“第五轮代码修改与功能优化”后，sourceId 应与 R4 的 `230d7605…` 不同，工具 schema/行为应有可测变化。
- **实际：** 重启前后两个新实例的 sourceId、24 文件计数、16 个工具 schema、4671 字符 initialize 指令、workspace_info 全部与 R4 记录一致（`deploy-compare.json`、`schema-diff.json`）。仅 runtimeInstanceId/sourceSnapshotAt 变化（进程是新启动的）。
- **证据：** 本轮 connection_info 快照；R4 证据内同一 sourceId；schema-diff 为空。
- **可能原因（假设，未证实）：** ① 修改未写入设备上 `scripts/lb` 实际启动的源码树；② 修改在别处/别的分支，未部署；③ 修改不含在 sourceId 覆盖的 24 个文件内（可能性低：schema 与指令亦无变化）。
- **建议：** Codex 先核对设备端实际运行的源码目录与启动脚本，把 `connection_info.buildInfo.sourceId` 写入每轮变更记录做部署验收门槛；部署后先跑一次只读“sourceId 应变更”检查再开始回归。**在部署对齐前，任何“R5 修复通过/失败”的结论都不成立。**

### 5.2 R5-002 / P2 — read_file 越界分页返回倒挂区间（疑似体验问题）

- **复现：** `read_file {"path":"语义感知方向A_B开发计划.md","startLine":194,"endLine":196}`（文件 193 行）。
- **预期：** 越界提示，或 clamp 后 `startLine<=endLine`。
- **实际：** 成功响应 `{startLine:194, endLine:193, content:""}`——展示区间倒挂（内容为空是对的）。
- **建议：** 越界时返回 `INVALID_READ_RANGE` 或把 startLine 一并 clamp；至少保证返回区间单调。

### 5.3 R5-003 / P2 — “invalid field X” 措辞混用（疑似体验问题，历史同源）

- **复现：** `write_file {"path":"p.txt","content":"x"}`（缺必填 `expectedVersion`）。
- **预期：** “缺少必填字段 expectedVersion”。
- **实际：** `INVALID_ARGUMENT: invalid field expectedVersion`，issues 为 `invalid_type / receivedType: undefined`；waitMs 越界也用 “invalid field” 而 detail 为 `too_big`。详情准确，标题措辞易误导 Agent 去找“拼错的字段”。
- **建议：** 按 issue code 区分“missing required field / unknown field / value out of range / invalid type”。

### 5.4 环境事件与客户端失误（不计为 MCP 缺陷）

- **ENV-R5-001（环境）：** 02:02:27Z 起 Quick Tunnel 返回 530/Cloudflare 1033 约数分钟，用户说明系开发板重启；参考客户端提示“tunnel origin unavailable…a submitted write/command may still have run…inspect list_commands”，语义正确。本轮当时无运行作业，无不确定动作。重启后构建身份见 R5-001。
- **CLIENT-R5-001（客户端）：** QA 包装层两处失误——① `call_full` 返回元组未解包导致脚本 KeyError（已完成作业从 get_command_output 恢复快照，未重放）；② 一次 `waitMs=15000` 超上限被服务正确拒绝。均为本地脚手架问题，服务端校验/恢复文本对 Agent 自纠有帮助。
- URL 在粘贴中被换行截断（31+33 与 18+46 位两段）；按官方客户端 `/mcp/[a-f0-9]{64}` 规则拼接验证成功。建议发链时确保单行完整。

## 6. R4 与 R5 效果对比

| 维度 | R4 | R5 | 变化 |
|---|---|---|---|
| 构建 | 230d7605… | 230d7605… | **无变化（R5-001）** |
| LB-006 | 无法验证 | 无法验证（0 命中 BOM 搜索佐证无样本） | 无进展 |
| LB-004 | 无法验证 | 无法验证 | 无进展 |
| LB-005 | 无法验证 | 字面语义行为抽查通过 | **证据增强** |
| LB-001/002 完整闭环 | 无法验证 | 无法验证（参数/错误子项更全） | 证据增强 |
| LB-003 | 已解决 | 已解决+已完成作业取消语义 | 证据增强 |
| 取消/超时/跨会话/长输出 | 通过 | 通过 | 稳定 |
| BOM/CRLF/UTF-8 输出 | UTF-8 通过 | +BOM、+CRLF、100k 单行 | **覆盖扩大** |
| 并发上限 | 未测 | 4 并发+BUSY 提示 | **覆盖扩大** |
| requestId | 首次验证 | 契约复验（含伪造拒绝） | 稳定 |
| 客户端等待语义 | 有竞态失误 | 官方客户端正确 | **已解决** |
| 隧道稳定性 | 无中断 | 1 次重启中断 | 环境事件 |
| Agent 实战 | 绕行完成 | 绕行完成 | 持平（受限于同一边界） |

**总体：** 服务运行质量在已测范围内保持稳定、覆盖面有实际扩大；但作为“R5 修复验证轮”，其核心目标被 R5-001（部署未对齐）和 ENV-R4-01（`/tmp` 边界）双重阻塞，不能签署“第五轮修改已验证”。

## 7. 下一轮优化建议（按优先级）

1. **部署对齐与版本门槛（对应 R5-001）：** 核对设备运行源码；每轮开始前用 `connection_info.buildInfo.sourceId` 确认构建已更新，并把 sourceId 写进轮次变更记录。未对齐则本轮只做回归、不做修复验收。
2. **LB-006 验收通道（对应 ENV-R4-01）：** 二选一——① 允许一个专属 `/tmp` 测试工作区同时被文件工具与命令可见（需确认沙箱私有 `/tmp` 不遮蔽它）；② 或为文件工具增加受限的 `/tmp`/scratch 作用域。否则 LB-004/006、LB-001 闭环、FILE_BUSY 永远无法验证。验收矩阵沿用 R3 原始样本（BOM+LF、BOM+CRLF、BOM-only、双 U+FEFF、行中 U+FEFF、普通对照；字面 U+FEFF 应命中、`^\uFEFFfirst$` 应命中、`^first$` 不应误命中）。
3. **错误措辞分级（R5-003）与越界分页语义（R5-002）：** 小改动、对 Agent 自纠效率收益明显。
4. **保留并扩展 requestId 契约：** 现状良好；建议补服务端日志关联的实现侧测试（本轮仅验证对外行为）。
5. **强制终止作业的清理可见性：** 超时/取消的作业没有 `QA_CLEANED` 类标记（finally 未完成属预期）；建议 kill 后在状态里补充“临时目录由沙箱回收”的明确字段，避免 Agent 误判泄漏。
6. **发链规范：** Quick Tunnel URL 单行完整发送；令牌按 64 位十六进制校验，避免换行截断造成接入失败。

## 8. 清理、证据与最终评价

- 本轮 28 个作业：24 个正常退出并带 `QA_CLEANED`（含 1 个无包装 `true` 作业无标记属预期）；2 个超时、1 个取消被强制终止（无 finally 标记，其 `/tmp` 生命周期由沙箱说明处理，未做宿主侧独立验证）；最终 `list_commands` 无我方运行中作业。
- 一次性 Git 身份/hooks 禁用/`GIT_CONFIG_GLOBAL=/dev/null` 均在私有 `/tmp` 仓库内生效；未触碰工作区仓库与配置。
- 证据包 `LocalBridge-MCP-R5-证据与回归材料.zip`：160 行 `evidence.jsonl`（E#### 行号可引用）、工具 schema 与 R4 差异、部署比对、命令套件结果、两阶段开发结果与故障快照、离线审计（33 PASS / 6 NOT_TESTED / 2 SUSPECT / 0 FAIL）。报告与证据均经秘密扫描，无令牌/完整端点/会话 ID。

**最终评价：LocalBridge MCP 在本轮已测范围内表现稳定、可预期，Agent 能在严格 `/tmp` 约束下完成完整的开发—故障—修复—验证任务；但 R5 的核心诉求——验证第五轮修改——因部署构建与 R4 完全相同而无法进行。请 Codex 优先处理 R5-001 与 LB-006 验收通道，再安排下一轮复测。**

[下载 R5 脱敏证据与测试材料](LocalBridge-MCP-R5-证据与回归材料.zip)
