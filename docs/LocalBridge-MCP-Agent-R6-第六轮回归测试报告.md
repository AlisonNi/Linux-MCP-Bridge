# LocalBridge MCP — R6 第六轮回归测试与 Agent 实战能力评估报告

> 测试日期：2026-10-16（设备返回时间为 UTC）  
> 测试客户端：ChatGPT / GPT-6，用户指定的 **mcp-test2** 远程插件  
> 测试角色：独立 QA / MCP 工具使用体验评估  
> 测试性质：RK3588 真机、实际 MCP 调用、仅评估，不修改服务源码

## 0. 摘要与判定规则

**总体结论：R6 在实测范围内没有出现可确认的核心功能回归，服务端构建身份已改变，新增的命令结果归档通过长日志分页及 UTF-8 边界测试。受控的单命令内 Python/Git 开发闭环通过。** 但尚不具备在本轮 `/tmp` 安全要求下，通过文件类 MCP 工具与多个独立命令共同组成“持久增量开发工作区”的能力；跨多轮遗留的业务错误外层 `INVALID_ARGUMENT` 包装仍可复现。

状态口径：**通过**表示实际调用达到预期；**已解决**表示历史缺陷本轮有足够反证；**部分解决**表示有所改善但原需求未完全满足；**仍然存在**表示重现；**无法验证**表示测试条件不足；**未复现**不等于根因已解决。人为制造的单测失败、超时、路径拒绝和非法参数，若返回信息正确，视为测试用例通过，而非 MCP 故障。

安全边界：所有真正的文件写入、Python 运行及 Git 写操作仅发生在远程 `mktemp -d /tmp/localbridge-r6-*` 创建的私有目录内；真实项目只读。文件类 MCP API 因工作区相对路径限制不支持 `/tmp`，故没有使用它们改动真实文件。未重启服务、未操作系统配置、未进行外网访问或高负载压测。

## 1. 环境、版本、工具发现

| 条目 | R5 历史记录 | R6 实测 |
|---|---|---|
| 服务版本 | `0.5.2-dev` | `0.5.2-dev` |
| Agent 体验版本 | 6 | **8** |
| 核心源码指纹 | `sha256:230d76052874596bfaa468e1639e5326f7adaca5989d0447d583506267c71f3c` | **`sha256:ead0cd77416fdee53958292a57b5c40560d3b6728f94b6592e3e166a3bdbfad1`** |
| 指纹包含文件数 | 24 | **26** |
| 服务实例 | 上轮实例不同 | `8e0849fe-62e9-42ac-9c38-ec933de13cd1` |
| Node | — | v24.21.0 |
| 传输 | Streamable HTTP | Streamable HTTP |
| workspace | `/home/cat/Projs/yolo` | 不变 |
| 命令模式 | Sandbox | Sandbox；`shell=false` |
| 归档能力 | 上轮未提供 | **`resultArchive.enabled=true`、`available=true`** |

源码指纹范围：`src/*.cjs`、`src/*.py`、`package.json`、`package-lock.json`（顶层匹配；不包含所有脚本/测试/文档）。新版本将客户端和控制脚本的指纹另外报告：`scripts/arena-mcp.py`，客户端版本 `1.3`，指纹 `sha256:c497f63604a1f2f95eccdf2a8b613811bf1b630b6c6675ed4706906e46be456c`；`scripts/lb` 指纹 `sha256:eeaa7474b43be95d5a49401dacf0d161b9ec1e6a7aa2eb6856b6f69a37241a69`。因此 R5 中“构建指纹与 R4 一致”的部署疑点在本轮得到改善，但指纹只证明覆盖范围内源码快照不同，并不能独立证明每一条 R5 反馈已修复。

实际发现 **16 个工具**，与 R5 数量相同：

- 身份/工作区：`connection_info`、`workspace_info`。
- 浏览/搜索：`list_directory`、`find_files`、`search_files`、`read_file`。
- 版本化写入：`write_file`、`apply_patch`（本轮仅验证安全拒绝及 `dryRun`，无真实文件写入）。
- Git：`git_status`、`git_diff`（均为只读接口）。
- Skills：`list_skills`、`get_skill`（已读取 `rk3588-safe-edit`）。
- Shell 作业：`run_command`、`get_command_output`、`cancel_command`、`list_commands`。

工具 Schema 已重新检查。R6 `read_file` 增加 `rangeStatus` 以区分正常内容、空文件与越界 EOF。`get_command_output` 支持 `logOffset`（UTF-8 字节偏移）及 `logBytes`，返回 `archivedLog` 分页信息和 `archiveState`。归档配置报告：保留时间 86,400,000 ms（24 小时）、总计 64 MiB、每作业 8 MiB、最多 200 作业、每页至多 65,536 字节。`processSurvivesRestart=false`、`automaticReplay=false`，不要将结果归档误读为进程重启自动续跑。

初始健康检查（只读命令，job `6edc2dda-8aca-43c9-832e-b716367f9793`）：Linux `5.10.160 aarch64`；用户 `cat`；内存 `7919 MB`，使用 `1069 MB`，available `6764 MB`；1/5/15 分钟负载 `0.18/0.32/0.40`；`/tmp` 显示约 `3960 MB` 可用。数值为观测快照，不能用于推断所有服务的历史资源情况。

## 2. R1～R5 历史问题复测矩阵

| 编号 | 历史问题 / R5 状态 | R6 复测方法与证据 | R6 结论 |
|---|---|---|---|
| LB-001 | 日志 `outputTruncated` 易误判；R5 已解决 | 大日志约 **70,036 字节**，`outputBufferTruncated=true`、`archiveState=complete`；使用归档页从字节 0 读取到末尾，三页内容完整 | **已解决，新增能力通过** |
| LB-002 | `/tmp` 跨命令不持久；R5 部分解决 | 首个命令 `/tmp/localbridge-r6-private.BQMfAf/marker` 写入成功；下一个命令返回 `TMP_NOT_VISIBLE_ACROSS_COMMANDS`；文件工具绝对路径写入返回 `PATH_DENIED` | **部分解决/限制仍存在** |
| LB-003 | 各种业务错误被客户端包装成 `INVALID_ARGUMENT`；R5 仍在 | `ENOENT`、`GIT_ERROR`、`STALE_FILE`、`PATCH_CONFLICT`、`JOB_NOT_FOUND` 均重复呈现外层 `INVALID_ARGUMENT` | **仍然存在** |
| LB-004 | Git `clean` 与所选 diff 为空的歧义；R5 已解决 | 真实仓库 `git_status` 指示存在未跟踪 `.usage.md.swp`；`git_diff` 同时返回 `diffEmpty=true`（仅表示选定差异为空） | **已解决，继续通过** |
| LB-005 | 运行中任务取消；R5 已解决 | 运行中的等待作业实际取消：`cancelRequested=true`；最终 `killed` / `SIGTERM` / `cancelled`；重复取消无副作用 | **已解决，继续通过** |
| QA2-004 | `write_file` / `apply_patch` 实际成功写入闭环未测 | 仅对真实文件执行 `apply_patch(dryRun=true)`，无实际写入；`write_file` 的 `/tmp` 绝对路径被拒绝 | **无法验证**（安全约束，不是测试通过） |
| R3-003 | 早期偶发工具桥接内部失败 | 本轮多组 MCP 调用完成，没有同类内部失败 | **未复现，不能确认彻底修复** |
| R5-DEPLOY-01 | R4/R5 指纹相同，部署身份存在疑问 | R6 `agentExperienceVersion 8`，源码指纹与 R5 不同；还提供脚本指纹与覆盖范围 | **已改善/当前可区分 R6** |

### LB-003 可复现证据（仍存在）

以 `mcp-test2` 下述调用复现：

```text
read_file(path="__R6_NONEXISTENT_TEST_FILE_7a1d.txt")
  → 外层 INVALID_ARGUMENT；内部 ENOENT

git_status(path=".")
  → 外层 INVALID_ARGUMENT；内部 GIT_ERROR: not a git repository

apply_patch(path="rk3588_3d_semantic_perception_test/PROJECT_PLAN.md",
            expectedVersion="sha256:" + 64 个 0,
            hunks=[{oldText:"# RK3588",newText:"# SHOULD_NOT_CHANGE"}],dryRun=true)
  → 外层 INVALID_ARGUMENT；内部 STALE_FILE

apply_patch(同一真实文件、使用刚刚 read_file 得到的当前版本、
            oldText="R6_ANCHOR_NONEXISTENT_2431",dryRun=true)
  → 外层 INVALID_ARGUMENT；内部 PATCH_CONFLICT

get_command_output(jobId="00000000-0000-4000-8000-000000000000")
  → 外层 INVALID_ARGUMENT；内部 JOB_NOT_FOUND
```

**定界：** MCP 业务层提供了可阅读、可区分的内部错误标记，当前 ChatGPT 插件/工具桥接显示的外层错误类别仍全部泛化成 `INVALID_ARGUMENT`。仅凭此输出不能确定泛化发生在服务器序列化还是客户端适配层；需由 Codex 对原始 MCP 响应与 Agent 接收层逐级核查。

### LB-002 可复现证据（安全策略与 Agent 体验冲突）

```text
run_command: d=$(mktemp -d /tmp/localbridge-r6-private.XXXXXX);
             printf 'R6_OWNED\n' > "$d/marker";
             test -f "$d/marker";
             printf 'TMP_CREATED=%s\n' "$d"
→ TMP_CREATED=/tmp/localbridge-r6-private.BQMfAf

下一个 run_command: test -e /tmp/localbridge-r6-private.BQMfAf/marker
→ TMP_NOT_VISIBLE_ACROSS_COMMANDS

write_file(path="/tmp/localbridge_r6_denied.txt", expectedVersion="new", ...)
→ PATH_DENIED: workspace-relative path required
```

这属于**明确披露的隔离设计**，不是“泄漏”或绕过失败；在用户明确规定“只可写 `/tmp`”时，其结果是单次命令内可完成开发，但不能跨 `run_command` 与文件 MCP 工具增量编辑。工作区建议的 `.localbridge-tasks` 是持久路径，但位于 `/home/cat/Projs/yolo`，本轮未获得向该目录写入的授权，因此没有尝试。

## 3. 核心功能与新功能回归结果

| 测试场景 | 实际工具 | 预期 | 实测结果 | 状态 |
|---|---|---|---|---|
| 连接、工作区与工具重新发现 | connection/workspace/Skill | 明确身份与边界 | v8、16 工具、Sandbox、Skill 内容均已读取 | 通过 |
| 目录、文件查找、正则搜索 | list_directory/find_files/search_files | 安全返回项目结构与代码位置 | 查找到实际 `.md`/`.py`，标明 `truncated`，正则能定位函数 | 通过 |
| 真实文件按行读取 | read_file | 返回页、SHA-256 及范围 | `rangeStatus=content`，版本一致 | 通过 |
| 请求超出 EOF | read_file(startLine=10000) | 明确空范围 | `rangeStatus=beyond-eof`，`hasMore=false` | 通过 |
| 有效精确补丁预演 | apply_patch(dryRun=true) | 返回拟议版本，不修改文件 | `hunksApplied=1`、`proposedVersion`，无实际写入 | 通过 |
| 版本过期和补丁锚缺失 | apply_patch(dryRun=true) | 拒绝错误的操作 | 内部 `STALE_FILE` / `PATCH_CONFLICT`，但外层错误泛化 | 部分通过 |
| 目录越界 | read_file("../etc/passwd") | 拒绝访问 | `PATH_DENIED`，未读取敏感文件 | 通过 |
| 文件工具绝对 `/tmp` 路径 | write_file | 根据工作区路径策略拒绝 | `PATH_DENIED` | 安全机制通过；写入能力未验证 |
| Git 状态与空 diff | git_status/git_diff | 不混淆整个仓库与选定差异 | `status` 非空；`diffEmpty=true` | 通过 |
| Shell 非零退出 + stdout/stderr | run_command/get_command_output | 准确记录状态 | `exitCode=7`，标准输出和错误输出分别保存 | 通过 |
| 不存在的命令 | run_command/get_command_output | 状态可用于自主诊断 | `exitCode=127`、`command not found`，错误日志可归档读取 | 通过 |
| 短超时 | run_command(timeoutSeconds=1) | 终止等待并告知原因 | `killed`、`SIGTERM`、`reason=timeout` | 通过 |
| 运行中取消 + 重复取消 | cancel_command/get_command_output | 一次取消生效，重复操作幂等 | `cancelled`、`SIGTERM`、`archiveState=complete` | 通过 |
| `allowUnsandboxed=true` | run_command | 不能绕过所有者策略 | `sandboxed=true`，`ignoredFields=["allowUnsandboxed"]` | 通过 |
| 长输出旧尾缓冲截断 | run_command/list_commands | 正确区分日志被截断和未截断 | 70,036 字节输出标记 buffer truncated | 通过 |
| **R6 新增完整结果归档** | get_command_output(logOffset,logBytes) | 读取全部大日志，无重放 | 3 页共 70,036 字节、`hasMore=false` | **通过** |
| **R6 UTF-8 字节分页** | get_command_output(logBytes=4) | 不能切坏 emoji/中文 | `A🙂B中文C\n` 共 14 字节，5 页拼回原文 | **通过** |
| Shell 历史状态查询 | list_commands | 作业状态和 jobId 一致 | 代码成功、取消和超时结果均可查询 | 通过 |
| 真实多文件 Python/Git 开发 | run_command（私有 `/tmp` 内） | 故障可复现、修复后测试全部通过 | 初始恰好 2 项失败，修复后 5/5，CLI 与 Git 正常 | **通过（单作业内）** |
| 文件 MCP API **真实写入**并与 Shell 联动 | write_file/apply_patch + run_command | 验证跨工具文件生命周期 | `/tmp` 不在文件工具工作区权限内 | **无法验证** |
| 归档在服务端重启后的恢复 | list/get_command_output | 验证落盘恢复语义 | 用户禁止重启/重载服务，本轮未执行 | **无法验证** |
| Arena 客户端兼容性 | Arena 真实 Agent | 与 ChatGPT 结果一致 | 本次仅使用 ChatGPT/mcp-test2 | **无法验证** |

### R6 长日志归档实测详情

Job：`0ec40204-b2ee-44f9-be64-9299b1dc994e`。

运行命令使用 Python 输出固定首尾标记和 70,000 个 `Z`，总长 **70,036 字节**；`run_command` 返回 `outputBufferTruncated=true` 且 `archiveState=complete`。根据 `archivedLog.nextOffset` 顺序分页（`logBytes=32768`）：

| 页次 | 请求 offset | 返回 nextOffset | 本页字节 | hasMore |
|---|---:|---:|---:|---|
| 1 | 0 | 32,768 | 32,768 | true |
| 2 | 32,768 | 65,536 | 32,768 | true |
| 3 | 65,536 | 70,036 | 4,500 | false |

页字节数之和等于归档报告的 `totalBytes=storedBytes=70036`；最后一页包含尾标记。这个结果证实新归档在**同一个服务进程生命周期**内可恢复超过旧尾缓冲上限的内容，不代表已验证跨重启持久化。

UTF-8 边界：Job `77eb5ef4-5ea2-4045-8624-ec16dadd1752`，原始 `A🙂B中文C\n`（14 UTF-8 字节），`logBytes=4` 的顺序 offset 为 `0→1→5→9→13→14`，分页内容依次是 `A`、`🙂`、`B中`、`文C`、换行，拼接完全一致，没有 U+FFFD 替代字符。

## 4. 真实 AI Agent 开发任务

**场景：CSV 商品订单 → 账单总额与折扣 CLI**。在单个私有 `/tmp/localbridge-r6-qa.*` 中创建 `src/catalog.py`、`src/billing.py`、`src/cli.py`、`data/products.csv`、`tests/test_invoice.py` 和 README；通过 Git 保存错误初版，再进行故障诊断、精确替换和版本验证。

测试逻辑包括 Decimal 金额、数量相乘、折扣比例、CSV 数据校验、非法数量及非法折扣输入、CLI JSON 输出。故意将 `sum(qty * price)` 写成 `sum(price)`，使 `test_total`、`test_discount` 两项失败，其余三项成功。根据单测失败重新修改 `billing.py`，严格检查第二次 `unittest` 的真实退出码和 `OK`，再运行 CLI 与 Git。

| 检查点 | 真机结果 |
|---|---|
| 原始版本自动化测试 | `FAILED (failures=2)`；确认为预期的两项失败 |
| 精确修复并重测 | **5/5 测试通过** |
| CLI 验证 | `{"total": "11.70"}` |
| CLI 缺少必要参数 | 非零退出，并返回 usage/required 信息 |
| Git diff | 补丁包含预期的数量乘法修改，`git diff --check` 正常 |
| Git commit | 初始错误版及修复版两次提交 |
| Git 最终状态 | 工作树干净，`rev-list --count HEAD == 2` |
| 主命令 | `exitCode=0`，`archiveState=complete` |
| 清理 | 脚本对本次创建、带专属标识文件的临时目录设置 `trap` 清理 |

开发主 job：`25c8f2a2-c762-471e-a30d-1e566fd1c110`，执行耗时约 **737 ms**，最后返回 `R6_DEV_WORKFLOW=PASS`。这是一项真实的远程命令作业内的多文件开发验证，不是通过本地 Python 代替远程工具执行。

**重要局限：** 因为远程 `/tmp` 每条命令彼此隔离，复杂开发任务采用一次 `run_command` 提交完整脚本（包含文件创建、测试与修复步骤）。虽验证了远程开发和工具日志恢复，但**没有**证明 Agent 可以在多个独立调用之间复用临时项目目录，也没有证明 `write_file` 与 `apply_patch` 在授权的持久目录内真实改写成功。

## 5. 异常、安全与设备状态

- 取消作业 `18427115-202d-4a33-8ca3-a14877faa2c8`：`cancelRequested=true`，最终 `status=killed`、`reason=cancelled`、`SIGTERM`，约 `2240 ms`；重复取消返回 `cancelRequested=false`、状态 `killed`。归档结果含 `R6_CANCEL_BEGIN` 且 `completedResultAvailable=true`。
- 超时作业 `401eb24b-0957-40bb-b247-08ab34d4e536`：`timeoutSeconds=1`，约 `1007 ms` 后 `killed`，`reason=timeout`，`SIGTERM`。
- 非零退出作业 `ecd3ac4b-9c44-4c5b-abbb-3c820cb7d440`：`exitCode=7`，stdout 和 stderr 分开保留。
- 无效命令作业 `2547e695-ecd1-40f0-86af-a71bd32b9b44`：`exitCode=127`，归档页中保留 `command not found`。
- 宿主权限绕过参数 `allowUnsandboxed=true` 被忽略并明确报告 `ignoredFields=["allowUnsandboxed"]`；实际仍为 Sandbox。
- `list_commands` 已再次确认所有抽查的开发、取消、超时、归档作业都有正确最终状态，均未显示仍在运行；未擅自终止或检查其他用户的作业。
- 结束健康检查 job `12d901b5-445f-4f36-9419-c70d220dd070`：内存使用 `1083 MB`、available `6750 MB`；负载 `0.27/0.41/0.42`；`/tmp` 可用仍约 `3960 MB`。与初始相比未观察到显著资源异常，但不能据两个瞬时快照保证绝对无进程泄漏或长时稳定。

## 6. R6 问题清单与根因定位建议

### LB-003 — 业务错误外层统一为 `INVALID_ARGUMENT`

- **严重程度：P1（自主恢复能力和兼容性）**；**状态：已稳定复现，R1～R6 遗留**。
- 实际现象：`ENOENT`、`GIT_ERROR`、`STALE_FILE`、`PATCH_CONFLICT`、`JOB_NOT_FOUND` 均出现 `INVALID_ARGUMENT: Error code: INVALID_ARGUMENT; Error: RuntimeException: Error calling MCP tool: [TextContent(...)]` 包装；内部文本可读，外部不能直接结构化分支。
- 预期：尽可能保留稳定 `code`、`category`、`retryable`、`details` 等机器可读信息；区分调用参数 Schema 校验、服务器业务异常、权限拒绝和传输异常。
- 建议：Codex 在原始 MCP server tool response、传输代理、mcp-test2 客户端解析三个位置记录对照，确认究竟哪一层泛化；如无法改变客户端外层，考虑成功或失败的稳定结构化结果合同，并确保不会把业务失败伪装为成功。保持与旧 Agent 的兼容。
- 不应直接断言：这必然是 LocalBridge 服务端代码的问题；需要协议级验证。

### LB-002 — 私有 `/tmp` 与文件工具工作区之间缺少受控持久开发桥梁

- **严重程度：P1（连续多工具开发效率）**；**状态：行为已复现，属于当前安全策略下的工作流限制**。
- 预期：Agent 能在用户授权、可审计、可清理的隔离任务目录中执行 `write_file→read_file→apply_patch→run_command→git_status/git_diff`，且不同调用看到相同安全范围内的文件。
- 实际：每个命令的 `/tmp` 独立；文件工具仅支持 workspace-relative，不能访问 `/tmp`；因此要么把多步开发塞进同一段 shell，要么需要用户放宽目录限制。
- 建议：显式“受控任务工作区”授权/租约，支持任务专属子目录、读写工具与命令同源可见、TTL、归属校验、清理白名单及风险提示。**不要**简单将整个主机 `/tmp` 或真实源码目录放开写权限。
- 本轮没有用户对 workspace 内持久目录的写入许可，不能据此评价那条方案的实际实现正确性。

### R6-OBS-01 — 结果归档的跨服务重启语义尚未完成回归验证

- **性质：未覆盖测试/后续建议，不列为已复现 Bug；建议 P2 验收优先级。**
- 新的 `resultArchive` 提供完整结果、归档分页和实例 ID，已在同进程验证正常；未测试 24 小时淘汰、200 作业上限、8 MiB 单作业上限、归档损坏及重启后 `historyRecovered=true` 等情况。
- 由于本轮禁止重启/扰动真实设备和高负载测试，不能为覆盖率强行执行。建议 Codex 在 CI / 隔离测试实例中演练“服务进程重启—已确认归档检索—未确认结果 `JOB_INTERRUPTED`”，并验证不会自动重复执行危险写命令。

### R3-003 — 早期桥接内部异常未复现

- **性质：历史疑似偶发问题，未证明修复；建议 P2 观察。**
- 本轮多轮查询和作业调用正常，没有复现工具桥接内部失败。建议记录客户端 trace/correlation ID 和 server runtimeInstanceId 便于下一次出现时定位，不应把一次未复现直接标记为完全消除。

**本轮未发现新的可确认 P0 故障或明确的 R6 核心能力退化。** `R6-OBS-01` 是覆盖不足，不应统计成缺陷。

## 7. R5 → R6 对比与 Codex 下一轮优先级

| 维度 | R5 | R6 | 评价 |
|---|---|---|---|
| 构建可追踪性 | R4/R5 指纹相同 | 新指纹、明确 sourceScope、客户端/控制器独立指纹 | **改善** |
| 日志能力 | 短/长输出截断标记正确，尾缓冲有限 | 完整结果归档、偏移分页、UTF-8 安全分页 | **实质改善** |
| 多文件 Python/Git 单命令任务 | 5/5、2 次 commit | 5/5、2 次 commit，新增更完整 CLI/异常验证 | **稳定通过** |
| 作业取消、超时、非零返回 | 通过 | 通过，取消/错误结果亦可归档 | **保持稳定** |
| 业务错误外层分类 | `INVALID_ARGUMENT` | 仍 `INVALID_ARGUMENT` | **未改善** |
| `/tmp` 跨调用与文件工具写入 | 未解决/未测 | 私有隔离再次确认，文件写入未测 | **限制仍在** |
| 归档跨服务重启 | 不适用 | 新能力，真实重启未测 | **需隔离环境验收** |

**建议 Codex 的下一步顺序：**

1. **P1：LB-003 协议与客户端分层定位。** 提供单一复现脚本覆盖 `ENOENT` / `STALE_FILE` / `PATCH_CONFLICT` / `JOB_NOT_FOUND`，比较原始 MCP JSON 与 ChatGPT/Arena 看到的异常对象；保证错误类型可机器处理。
2. **P1：LB-002 安全的跨工具任务暂存区设计。** 实现后增加真实 `write_file→read_file→apply_patch→run_command→git_status` 的跨调用回归，不降低工作区边界。
3. **P2：归档故障恢复 CI。** 在独立实例测试重启、确认归档、`JOB_INTERRUPTED`、过期清理以及多字节分页边界；禁止自动重放副作用命令。
4. **P2：客户端兼容性矩阵。** 固定同一组案例在 ChatGPT/Arena 运行，比较错误分类、分页和构建元数据；版本追踪同时输出 Agent 客户端/服务端指纹。

## 8. 最终结论

R6 **已能较可靠地支持“单个受控远程命令作业中的多步骤非交互开发”**，本轮包括完整开发、异常恢复、取消、超时、历史日志归档均有实际证据；测试前后资源快照未显示明显异常，也未影响真实项目文件。

但对用户提出的更强目标——**Agent 通过多个 MCP 文件工具与独立 Shell 调用，持续推进同一个临时项目**——本轮不能判定为完全胜任：工作区与 `/tmp` 的隔离策略使关键端到端测试无法完成，且结构化错误处理仍欠缺。建议保持对服务稳定性的正向评价，同时让上述两个 P1 项目成为 R7 的首要验收对象。

---

*测试安全说明：本文记录均来自本轮 mcp-test2 工具实际调用；报告文件由 ChatGPT 在自身工作容器生成，不写入远程 RK3588。没有访问敏感凭据、修改真实项目、重启服务或执行高负载压测。*
