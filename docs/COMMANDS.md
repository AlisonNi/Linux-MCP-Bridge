# 远程命令执行（2026-10-16 更新）

当前规则以 [ChatGPT / Arena 共用 MCP 与命令权限](CHATGPT_ARENA_MCP.md) 为准。

## 1. 总开关与执行环境

- version=2：commands=false 禁止命令；commands=true 时，shell=false 强制 bubblewrap 沙箱，shell=true 直接运行宿主 Bash。
- 新建普通工作区默认 commands=true、shell=false、write=true；短时只读配置 commands=false。
- 沙箱缺失/启动失败时不自动降级；allowUnsandboxed 已废弃，不能改变本机模式。
- 本机 set-commands ID on|off 控制执行总开关；set-shell ID on|off 选择宿主/沙箱。MCP 没有权限修改专用工具；宿主 Bash 仍拥有服务用户的文件权限，不能视为工作区强隔离。
- version=1 旧 shell=true 映射为“启用沙箱命令”，旧 false 映射为禁用。读取不改配置，本机配置操作时原子迁移，保留 token 和原边界。

## 2. 工具

| 工具 | 说明 |
|---|---|
| run_command | 非交互 Bash；默认异步返回 jobId，waitMs=0..10000 可在同一调用等待完成；检查 completed/success；cwd 为工作区相对目录 |
| get_command_output | 按 jobId 查询或长轮询（waitMs=0..10000）状态；返回合流开头/尾部和 stdout/stderr 尾部；仅传 tailChars=0 默认不返回正文，显式 headChars 可单独请求开头 |
| cancel_command | SIGTERM 进程组，3 秒后兜底 SIGKILL；继续查询终态 |
| list_commands | 本工作区运行中和近期完成作业，不返回输出；用于模型/客户端/会话切换后的恢复 |

命令工具在 commands=true 时注册；开启后客户端需要重新初始化/刷新插件元数据。每次调用及看门狗继续校验本机权限。

版本4区分截断口径：run/get 的旧 ...Truncated 仍针对响应视图，list 针对保留缓存，分别由 truncationScope 标识；outputIncluded=false 表示未附带正文。所有接口的 outputBufferTruncated/outputHeadBufferTruncated/stdoutBufferTruncated/stderrBufferTruncated 均直接表示内存保留内容是否丢失，不受请求头尾长度影响。取消 annotation 与行为幂等，重复取消不延后首次 SIGKILL 期限。

跨命令暂存可使用 workspace_info.persistentScratchPath 下唯一子目录；这是建议，不是自动分配/清理的资源。参数拼写错误会在执行前拒绝，详情见 [双 Agent 修复记录](DUAL_AGENT_REVIEW_2026-10-15.md)。

## 3. 执行与资源边界

- 两种模式都调用 bash -c（没有 Bash 时回退 /bin/sh），stdin 关闭，不是交互终端，不自动获得 root。
- 默认超时 60 秒、最大 600 秒；服务全局最多同时 4 个作业。输出合流尾部 65536、开头 4096、stdout/stderr 各 32768，全部缓存最多 135168 个 UTF-16 字符/作业；中段仍可能丢失。完成作业在内存保留约一小时/最多 200 个。
- waitMs 仅是本次请求的等待上限，不取消命令；未完成时继续查询原 jobId。nextPollAfterMs 从 200ms 递增到 1000ms。allowUnsandboxed=true 返回 ignoredFields，权限保持本机策略。
- 作业按工作区归属，网页断线、MCP 会话关闭不会杀命令。同工作区的 ChatGPT/Arena 会话可继续查询/取消。
- 超时、取消、命令关闭、模式切换、工作区禁用或服务停止时终止相关进程组；不自动重放。体验8新增受限结果归档，确认终态可跨重启查询，进程不保活，见下一节。
- 正常命令退出时也会清理残留同组子进程，不使用 nohup 维持业务常驻服务。

## 4. 私有结果归档与中段日志（体验8）

先查询connection_info.resultArchive：enabled/available及unavailableCode说明归档是否可用。正常服务启动时默认开启，目录是audit状态目录下的jobs（通常~/.local/state/localbridge-linux/jobs）；仅临时createApp测试实例可不传归档目录。旧commandPersistence=memory指进程状态，不能理解为支持后台worker恢复。

- 目录700/文件600、保留24小时、归档数据总量64MiB、最多200作业。每作业预算8MiB包含最多1MiB结果元数据，合流日志最多7MiB；超限保留连续UTF-8前缀并标truncated。运行作业预留容量，已完成记录按过期/最旧顺序回收。归档是有界结果，不是无限日志或永久备份。
- 不主动保存命令文本、令牌或环境；输出与输出快照仍可能敏感，按私有数据存储。默认及自定义归档目录均从sandbox遮蔽；host Bash仍有服务用户权限，不能向host命令保证同用户数据隔离。审计继续不记录输出。
- run/get/list增加archiveState=disabled/writing/complete/truncated/failed；与内存outputBufferTruncated是两种口径。complete表示归档成功，不等于命令exit0；仍看completed/success/exitCode。
- 旧get默认头尾行为不变。显式logOffset=0请求归档第一页；logBytes=4..65536（默认65536），offset与nextOffset均为UTF-8**字节**。跟随archivedLog.nextOffset直到hasMore=false，检查truncated/totalBytesKnown；不用字符数自行推算偏移。tailChars=0仍抑制旧输出，显式logOffset要求的日志页照常返回。

```json
{"jobId":"实际jobId","tailChars":0,"logOffset":0,"logBytes":16000}
```

归档初始化失败/活动预算不足时，新run在执行前返回JOB_ARCHIVE_UNAVAILABLE/FULL、actionMayHaveCompleted=false；已有内存结果仍可查。运行后归档失败标failed，不会重跑，不能承诺重启后还能拿到完整结果。

重连先list_commands再get原jobId。服务重启后，确认完成的记录带historyRecovered=true和原sourceRuntimeInstanceId；当前runtime由connection_info提供。无终态记录列于incompleteArchivedJobIds，get返回JOB_INTERRUPTED（没有虚构exitCode），显式logOffset仍可在error.details.archivedLog读取已存内容。此错误表示**最终结果未知**；actionMayHaveCompleted=false只表示本次查询未执行动作，不能推断之前命令未运行。先检查工程状态，不自动重放。

归档按workspaceId和root摘要绑定，仍需当前token/启用/命令权限；同ID换root不能读取旧历史。已过期、回收或损坏的记录可能不可取回。设备/服务重启不保活、不自动续跑；stop/panic/到期语义保持原样。
- 临时服务可单独使用 run_command 前台运行，同时另一个作业查询/验证，最后 cancel_command；它仍受超时和停服约束，不是服务托管。
- 环境只传白名单及必要运行变量，不自动继承桌面/DBus/SSH agent/SDK 环境；需要的环境在命令中显式设置。cd/export 不跨作业保存。
- 审计记录工具/工作区/结果/耗时，不记录命令文本、输出、文件正文或令牌。

## 4. 沙箱与宿主

沙箱：系统/主目录只读，工作区及每命令独立的 /tmp、/dev/shm 可写；桥接凭据、SSH/GPG、AWS/Azure、gh/Docker 的已知目录内容遮蔽，.netrc/.git-credentials 文件内容遮蔽；相关路径/祖先是链接则拒绝沙箱启动。合成 /dev，不透传摄像头/NPU。仍共享内核和网络（含宿主 loopback），且能读取 UID 可见的部分宿主文件，不是完整容器隔离。跨命令数据/缓存应保存工作区，不能依赖 /tmp。文件工具保护名称/只读 Git 工具不约束已授权 Bash；Shell 可读写工作区 .env、调用 Git 写操作。

宿主：以服务 Linux 用户权限运行，直接使用真实文件系统/设备，cwd 不是访问边界。文件工具 write 开关不约束已授权 Bash。取消针对进程组；直接运行 Node 时不保证清除故意 setsid 脱逃的子进程，通过 scripts/lb 停止时 systemd KillMode=control-group 额外清理服务控制组。

两端一律按 workspace_info.commandMode 和作业返回的 executionMode/sandboxed 判断真实模式。

本轮逐项核查、示例和待办见 [Arena 反馈处理记录](ARENA_FEEDBACK_2026-10-14.md)。
