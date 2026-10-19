# Arena 评估核查与本轮改进

本轮依据根目录 `Arena-localbridge-mcp评估报告.md`，逐项对照当前源码并在板端临时实例验证。原始报告保留，不改写其黑盒观察；其测评环境、网络耗时与本轮测试环境不等同。本轮不扩大实际共享目录、不更改真实工作区权限、不部署固定入口或改宿主系统设置。

## 逐项核查与取舍

| 报告建议 | 核查结论 | 本轮处理 |
|---|---|---|
| 1. 沙箱设备直通白名单 | 沙箱使用合成 `/dev`，无法直接运行需硬件节点的程序，属实。但现有本机 `shell=true` 已支持宿主 Bash；访问还取决于服务账号设备权限，不等于所有项目都“只能编译”。 | 暂缓设备直通；需要先讨论设备集合、驱动接口和权限，不自动升级宿主权限。 |
| 2. 常驻作业/detach | `nohup ... &` 会随作业结束被清理，属实。但现有异步 `run_command` 可让前台服务在一个作业中运行，同时从另一个作业验证，不必塞进同一条命令。 | 补充正确调用流程；长期服务托管、独立生命周期暂缓，保留取消/超时/急停语义。 |
| 3. 固定入口与连接错误 | Quick Tunnel 是临时地址；报告的换域名/NXDOMAIN 是实际观察，但无法据此确定每次都是隧道进程故障，更不能一律重启。 | 客户端区分 DNS、超时和 1033；不自动重放。CLI 区分历史状态与当前服务，拒绝输出旧进程 URL。Named 模式已有草案，但域名/凭据未配置和验收，固定入口仍待后续。 |
| 4. 等待与轮询 | 立即返回作业后需再查询，且建议等待 1000ms，额外往返确实影响短命令。报告中“90%/40%”是估算，未经本轮基准证实。 | `run_command.waitMs`、`get_command_output.waitMs` 支持 0..10000ms；默认 0 保留异步方式。首次轮询建议 200ms，随后递增至 1000ms。 |
| 5. 文件原语 | 写入缺父目录时失败、列表缺元数据，属实。链接原先被排除，并非有链接但没标记。 | 增加 `write_file.createParents` 和列表 size/mtime/isSymlink；继续排除链接。删除、move、tree 暂缓，优先避免不必要的破坏性工具扩张。 |
| 6. 命令输出 | 原先合流且只留尾部，属实。 | 保留旧 `output`，新增开头、stdout/stderr 尾部及独立截断统计，固定内存上限；完整日志仍可由命令显式重定向到工作区。 |
| 7. 补丁诊断 | 原先冲突没有 hunk 序号和匹配数，属实；严格匹配是现有并发写入设计，并非应该自动容错。 | 返回有界候选行、匹配数、行尾/缩进提示和明确空锚点恢复说明；不自动归一化、不更改顺序应用语义。重叠不新增专用 code，提示检查前序 hunk。 |
| 8. Schema | 16 个 Coding 工具的参数说明与 outputSchema 确实不足。 | 全部补充参数说明与有效输出契约，保留文本 JSON 与 structuredContent；嵌套 hunk 字段也有说明。可选桌面工具不在本轮契约扩充范围。 |
| 9. 错误码/确定性 | 目录被报 FILE_LIMIT、ENOENT/LINE_LIMIT 被标记可能执行，属实。 | 目录改 EISDIR；所有只读工具错误标记 `actionMayHaveCompleted=false`，包括后置审计失败；写入后审计失败仍标记不确定。补充专用恢复说明。 |
| 10. 保护文件策略 | `.env.example` 被拒绝、Bash 可访问工作区 `.env` 而文件工具拒绝，属实。这是文件工具保护规则，不能声称约束已授权 Bash。 | 不放宽既有保护策略；搜索增加 skippedProtected 与其他排除计数，接口/指令/文档明确边界。可配置策略后续再讨论。 |
| 11. 新文件权限 | 新文件 0600 属实；这是既有默认，并非原子写缺陷。 | 保持 0600（新增父目录 0700），保留已有文件 mode；共享给其他系统账号的模式调整应明确授权，不静默改为 0644。 |
| 12. 更多 Git 工具 | 当前只有 status/diff 属实，符合此前确定的首期范围。只读 Git 工具不能约束已授权 Bash 运行 git commit。 | 明确边界；log/show/blame/stat 后续按真实使用反馈增加。 |
| 13. 网络隔离 | 沙箱共享网络和宿主 loopback 属实；缺少 seccomp，不能宣称完整容器隔离。 | 不改变网络行为以免破坏开发依赖；隔离选项与本地服务访问策略另行设计。 |
| 14. Resources/prompts | 未注册，Method not found 是不支持这些可选 MCP 能力，不是现有工具故障。 | 暂缓；项目计划/AGENTS.md 可用现有文件工具读取，Skills 使用已有专用工具。 |
| 15. 持久作业 | 服务重启会结束/丢失内存作业，属实；现有恢复仅限同一服务实例内跨会话恢复。 | 保留真实声明和 runtimeInstanceId；任务持久化/孤儿进程处理需要独立设计，不把落盘元数据误称为进程可恢复。 |
| 16. 客户端 batch | CLI 每次新会话的开销属实，Client 类本来就能在 with 中复用会话。 | 新增 JSONL batch，在同会话顺序执行；首错停止、无自动重试、会话清理与凭据脱敏。 |

## 另外确认并修复的问题

- **凭据遮蔽不能由“文件不存在”推导**：旧源码只显式遮蔽 LocalBridge 配置/状态、SSH 和 GPG 目录。报告称 `.netrc/.git-credentials/.aws/gh/docker` 都不可见，不能视作实现保证。本轮新增 AWS、Azure、GitHub CLI、Docker 目录及 `.netrc/.git-credentials` 文件内容遮蔽；只保证这些已知路径。遮蔽路径或其 HOME 内祖先是符号链接时拒绝沙箱启动，避免错误挂载。宿主模式仍遵循服务账号自身权限。
- **Skills 链接逃逸**：旧 `get_skill` 只做词法路径检查，发现和读取仍跟随符号链接，可能在 commands=false 时读取技能目录外的文件。本轮在发现/读取路径上拒绝链接组件并拒绝绝对/遍历路径，使用假私有文件验证；未读取真实凭据。
- **空响应误报成功**：Python 客户端原先把空响应当 `{}` 返回；现将其视为结果不确定，批处理停止，避免继续执行依赖前一步的操作。初始化通知失败也会清理已创建会话。
- **历史状态误导**：服务 inactive 时旧 bridge-status.json 可能仍为 running；`lb status` 现在标注 last recorded state，`lb url` 校验状态 PID 是否属于当前服务。没有修改 systemd/Linger 设置。

## 新接口与兼容性

短命令可一次取得完成结果：

```json
{"name":"run_command","arguments":{"command":"git status --short","waitMs":2000}}
```

若返回 completed=false，使用同一 jobId 调用 get_command_output（可带 waitMs），不要重复 run_command。waitMs 是本次请求的等待上限，timeoutSeconds 是作业总时限；到达前者不会取消命令。

输出 `output` 仍是合流尾部（65536 字符），`outputHead` 最多 4096 字符，`stdoutTail/stderrTail` 各最多 32768 字符，四个缓存合计最多 135168 个 UTF-16 字符/作业。中段仍可能丢失；独立字段的 `...Truncated` 与累计字符数如实表示各自内容是否完整。仅传 tailChars=0 时所有正文默认为空；显式 headChars 可单独请求开头。list_commands 不返回正文。allowUnsandboxed=true 仅回显 ignoredFields，不能改变执行模式。

read_file.lineEnding 基于整文件，值为 lf/crlf/mixed/none；孤立 CR 归 mixed。patch 错误 `error.details` 包括 1-based hunkIndex、精确 matchCount、最多 10 个 candidateLines、candidateLinesTruncated、lineEnding 和 diagnostics；行号针对该 hunk 执行前文本，可能已受前序 hunk 影响。候选仅用于诊断，未自动应用。

createParents 默认 false；开启后先验证路径与版本，再逐段创建。目录创建与最终文件写入不是同一个事务，写失败时已创建目录可能保留。所有版本校验、保护名称和原子文件替换继续生效。列表 size 为 lstat 字节大小（目录大小不是递归大小），mtime 为 ISO 时间，符号链接继续排除。

搜索增加 skippedProtected/skippedGitignored/skippedExcluded/skippedSymlinks。每个已遇到入口只计一类；跳过的目录计 1，不统计未遍历的子孙。visited 包含已遇到的全部入口。truncated/reason 仍需检查；搜不到且扫描不完整不能推导项目内没有该内容。

客户端复用示例（先按原流程 connect）：

```bash
python3 scripts/arena-mcp.py batch <<'JSONL'
{"name":"connection_info"}
{"name":"workspace_info"}
{"name":"list_directory","arguments":{"path":".","limit":30}}
JSONL
```

也支持 batch --file requests.jsonl；最多 64 次 / 5 MiB，整批预检后执行。输出每行含 index/name/ok/result；首错 batchStopped=true。不支持将前一步动态 jobId 自动注入后一步，不是常驻 Agent。已有 call/connect/info/tools 保持兼容。项目实际脚本名为 arena-mcp.py；用户消息中的 are-mcp.py 不对应当前文件。

ChatGPT/Arena 使用同一服务端契约，体验版本为 3；ChatGPT 直连不依赖 Python batch。更新部署后需刷新工具元数据/重新初始化。使用新增参数前先确认 connection_info 返回版本 3，避免向旧运行进程发送新参数后被忽略。

## 验证与运行状态

基线测试 74/74 通过；最终全量测试 **104/104 通过（fail=0、skipped=0）**。npm run check、Python AST 语法和 git diff --check 通过。新增 MCP 整合测试实际调用全部 16 个 Coding 工具、检查发现的参数/outputSchema、验证错误确定性与审计失败边界、等待复用与版本编辑；客户端 fake HTTP 验证单会话 batch、首错停止和凭据脱敏，Skills MCP 回归验证禁用命令时仍拒绝链接逃逸。测试仅在独立临时工作区、假凭据 HOME 和 loopback/fake HTTP 实例进行；覆盖真实 Bash/bwrap，不运行用户业务工程，不扩大公网或权限。

现场检查 systemd 用户服务为 inactive，磁盘状态文件仍保留此前 running；本轮未启停真实公网服务，也未声称 Arena/ChatGPT 网页端已验收新版本。部署须启动更新后的服务、重新取得 scripts/lb url，并刷新客户端元数据。Quick Tunnel、最后一个登录会话退出可能停用户服务（Linger=no）、服务重启丢作业等限制仍存在。

收尾文件/MCP 回归 13/13 通过（目录元数据读取容忍条目同时消失）；独立 CLI fixture 验证当前/历史状态和旧 PID 地址拒绝，真实只读公网启动前置检查通过，未开隧道。

后续优先根据真实网页调用反馈选择固定 HTTPS 入口、持久作业或设备白名单方案，再讨论各自的权限/恢复语义；不以本轮局部修复代替架构设计。
