# 远程命令执行（2026-10-26 更新）

普通start/bridge/lb使用进程内Jobs，支持异步查询及跨会话接续；运行中的命令尚不能跨该服务进程重启保活。C3-A6已补受限原生systemd适配代码与替身回归，默认禁止stop，不提供执行CLI或远程切换；长窗口运行时、实际unit验收和正式后端接入仍待完成。Cloudflare `--public` 与 Tailscale `--funnel`使用同一套命令工具。进度见[PROJECT_PLAN](../PROJECT_PLAN.md) C3-A6。

A7已新增仅代码注入的短窗口启动编排与本机MCP测试：未全部就绪前不接任务，失败不按名字盲停；不新增用户CLI或远程工具。实验API限3～60秒，普通MCP/命令时限保持原规则；长窗口运行时仍未交付。

开发原型可查看`node scripts/worker-guard-run.cjs --help`；默认缺manager时返回WORKER_GUARD_MANAGER_REQUIRED、exit2，不读取私有状态，不应单独配置为ExecStopPost。

当前规则以 [ChatGPT / Arena 共用 MCP 与命令权限](CHATGPT_ARENA_MCP.md) 为准。

本机worker接入准备可用`scripts/lb worker-plan`和`scripts/lb worker-guard-plan --help`。后者只读私有绑定、旧停止回执和固定lab unit快照，不读token/连接RPC/消费许可/执行停止；默认状态缺席时exit2属于预期，exit0也不是部署授权。完整接入边界见[BRIDGE_SERVICE](BRIDGE_SERVICE.md)，不属于新增MCP命令工具。

`worker-plan`的stopPolicy是C3-A3评审说明：automaticUnitStopAllowed=false、atomicCompareAndStopAvailable=false，不因快照完整或unit组分离而放开停止。该命令仍只有show/proc只读检查，不调用D-Bus状态变更方法，也不自动创建临时unit。

2026-10-28 C3-A24/DIAG2：原生控制原型的私有状态拒绝细分为固定逻辑类别及读取校验点，便于区分属性、链接数和JSON问题；不输出路径、内容或原异常。原拒绝、重开次数、权限、期限及用户启动方式保持，结果与限制见PROJECT_PLAN.md的C3-A24。

2026-10-28 C3-A23/DIAG1：本机原生控制原型新增一次性固定拒绝分类，便于区分租约、登记范围、超时及ledger再次替换；不输出路径、令牌或原始异常。夹具有界采集，不新增用户命令/公网工具，也不改变原停止、权限或期限。缺少诊断不代表无错误，最终验证与限制见PROJECT_PLAN.md的C3-A23。

2026-10-28 C3-A22/RR1：已按明确授权实现仅登记暂停期间的ledger有界重开；旧失链句柄丢弃、新句柄完整复核，最多一次，不重试命令/lease或延长期限。普通读取及登记后info规则保持；没有新增用户命令、自启或公网行为。最终验证与限制见PROJECT_PLAN.md的C3-A22。

2026-10-28 C3-A21：修复原生登记原型中后台核查与请求交错导致的阶段误判，同一gate改为有界串行处理，原期限与权限检查保持；失败结果增加固定步骤/角色/原因/耗时诊断，不回传下层私密文本。普通MCP与用户启动方式保持不变，E1事件通道仍待确认。详见PROJECT_PLAN.md的C3-A21。

2026-10-27 C3-A20：新增仅本机的登记后只读核查；确认三角色身份、登记回执和私有RPC仍不代表事件执行/READY/admission可用。修复owner bridge在时钟前进后小幅回退仍接受请求的问题，回退后保持拒绝且不释放未知租约。没有新增用户命令或改变现有启动方式；原owner/guard事件通道仅形成E1评审方案，尚未实现。

2026-10-27 C3-A19：仅本机新增显式原生启动组合，从空登记表完成三角色固定提交、私有启动证据、身份核验、绑定及RG1登记。排队ACK不算ready；attempt记录与固定launch-status分开，避免启动下一角色关闭已启动入口。必须代码注入command与driver，没有新增用户命令或默认执行器；登记结果仍未admit/READY，普通MCP与用户启动方式保持。后续原owner/guard事件通道及生产保活仍待完成。

2026-10-27 C3-A18/RG1：仅本机、显式新策略增加一次性登记屏障。两个控制角色先同时拒绝查询，由原owner以真实进程内许可完成只读登记；双方finish及共同提交后恢复只读，仍不发送READY或放行MCP。这里的登记是worker生命周期登记，不是添加ChatGPT插件或MCP工具发现；最多15秒是私有握手预算，不是公网/Coding窗口。旧v1/v2、普通Jobs和用户启动方式保持。完整原生启动、守卫事件和正式保活仍未交付；细节与测试见PROJECT_PLAN的C3-A18/RG1。

2026-10-27 C3-A17（历史）：新增同scope的controller/guard组合绑定，先让两个入口都暂停，再绑定、最后恢复，避免后续角色变更锁关闭前者；共用原1500ms边界，不新增阶段或权限。单角色/v1保持，普通Jobs未切换；registering、READY和admission仍未接入。结果与下一步契约见PROJECT_PLAN C3-A17。

2026-10-27 C3-A16：BR1/BR1-B经本机授权后实现显式“绑定自身后只读”与一次性私有屏障，修复自身变更锁误关闭；暂停最多1500ms且不超过原截止，暂停时拒绝查询，锁释放且身份一致才恢复。默认旧模式和普通MCP/Jobs保持，未增加READY/清理/放行或新公网能力。最终测试和限制见PROJECT_PLAN C3-A16。

2026-10-27 C3-A15：新增controller/guard只读身份发现与私有状态关联；controller须运行，guard须仍等待READY，核对原生身份/原代/授权和原截止。成功仅为当次reserved快照，不绑定、放行、通知或停止，完整后台保活尚未接入普通Jobs。真实子进程/Unix HTTP配合原生替身验证，无真实unit、公网或自启变更。结果与下一项见PROJECT_PLAN C3-A15。

2026-10-26 C3-A14：controller/guard新增固定受限提交与私有暂存入口，只以原凭据查询未放行的身份状态；不提供MCP、执行任意命令、发送READY或执行guard清理。queued不等于身份/就绪通过，撤权/原截止/owner或原状态变化关闭自己的入口。systemd仍为注入替身，普通Jobs/用户命令与公网、自启保持；实现、验证及下一项见PROJECT_PLAN C3-A14。

2026-10-26 C3-A13：worker身份发现、私有RPC关联、绑定后原截止核验已完成本机原型；成功仅形成当次worker只读就绪证据，控制器仍不放行。失败不自动重试/停止，绑定后失败保留未验证记录。真实worker/RPC配合systemd/cgroup替身验证，不代表真实单元或公网验收；普通Jobs未切换，无自启或新用户命令。测试、证据与下一项见PROJECT_PLAN C3-A13。

2026-10-26 C3-A12：新增仅本机worker固定提交与一次性独立入口，真实测试子进程/RPC通过；systemd提交为替身，不代表真实单元验收。无真实command默认实现，queued不等于身份/就绪通过；guard/controller原生入口与完整driver仍待完成。默认普通MCP/Jobs不变，无自启、公网或新lb命令。进度、命令与证据见PROJECT_PLAN C3-A12。

2026-10-26 C3-A11：新增S原始单调时钟锚点及本机verifyActivation只读核验，检查manager观测的激活时间与配置期限是否越过原截止；缺锚点不自动重建，到期不阻断普通inspect/stop。返回readinessVerified=false，不是RPC/READY或硬退出证明。没有新增用户命令、自启、公网或普通Jobs切换；完整结果和下一项见PROJECT_PLAN C3-A11。

2026-10-26 C3-A10：新增共享启动策略生成器和显式stagedGuardPolicy本机核验，要求v2守卫为notify/main且启动等待有限；默认命令与查询保持。只完成代码和替身回归，没有真实unit、自启或公网变更；native start、实际READY及原截止/激活时间核验仍待完成。测试结果统一见PROJECT_PLAN C3-A10。

2026-10-26 C3-A9：owner已批准方案S的本机原型与回归，现新增显式`staged-guard`代码路径：一次性只读启动登记、独立owner私有IPC、守卫待命/事件预算分离及外部退出核验。默认A6/A7与普通Jobs不切换；`worker-plan.runtimePolicy`只读标记`proposalApproved=true`、`approvalScope=LOCAL_PROTOTYPE_AND_REGRESSION_ONLY`，`runtimeMutationEnabled=false`、`deploymentReady=false`仍保持。实际sd_notify、原生start、真实控制组/外层owner期限和完整下一代守卫启动尚待开发/验收；不是自启服务或公网部署。详见PROJECT_PLAN C3-A9。

**以下A8内容为批准前历史记录，最新状态以上述A9为准。**

A8的`worker-plan.runtimePolicy`仅记录当前源码/方案评审，列出admission前登记、guard两阶段预算、owner通道等阻断；`proposalApproved=false`和`runtimeMutationEnabled=false`不是可修改的执行授权开关。普通manager提前租约继续拒绝。新负例通过不表示这些问题已修复；完整方案与47项相关回归见PROJECT_PLAN C3-A8。

## 1. 总开关与执行环境

- version=2：commands=false 禁止命令；commands=true 时，shell=false 强制 bubblewrap 沙箱，shell=true 直接运行宿主 Bash。
- 新建普通工作区默认 commands=true、shell=false、write=true；短时只读配置 commands=false。
- 沙箱缺失/启动失败时不自动降级；allowUnsandboxed 已废弃，不能改变本机模式。
- 本机 set-commands ID on|off 控制执行总开关；set-shell ID on|off 选择宿主/沙箱。MCP 没有权限修改专用工具；宿主 Bash 仍拥有服务用户的文件权限，不能视为工作区强隔离。
- version=1 旧 shell=true 映射为“启用沙箱命令”，旧 false 映射为禁用。读取不改配置，本机配置操作时原子迁移，保留 token 和原边界。
- **历史时点说明**：`ARCHITECTURE.md`、`docs/MCP_CAPABILITIES.md`、`docs/BOARD_LOOPBACK.md` 中「2026-10-08 起默认 shell=true / 默认开启远程 shell」是当时的方向记录；现行默认以本节为准——新建普通工作区 `commands=true`、`shell=false`（沙箱）、`write=true`，另见 `README.md` 与 `BEGINNER_GUIDE.md`。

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

- `connection_info`、`workspace_info`和四个命令工具的成功响应新增`accessWindow`实时提示：已知最早截止/remainingSeconds/observedAt、五分钟内endingSoon、保存计划与jobId指引。Coding含预留收尾时间；未知截止返回null，不能当作无限运行。只读提示，不修改请求的timeoutSeconds、撤权、stop/panic或到期行为，也不阻止权限范围内的新命令。服务仍可能提前关闭。历史归档不保存此倒计时，查询时按当前入口生成。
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

2026-10-22 P2-A补充：独立worker仍只用于本机原型，正式MCP没有接入。原型RPC客户端现保留实际领域错误的category/recovery/retryable/requestId/details；请求采用最多15秒总预算，持续分块响应也不能无限延长。RPC超时/损坏响应不表示命令未运行：run/cancel/stop标actionMayHaveCompleted=true，应查原作业，不重放；只读查询的false仅表示该次查询不产生副作用。该请求预算不取消远端原型作业、不延长600秒命令超时，也不创建生产保活能力。原型stop的接收响应不等于worker已退出，验收还须核对进程退出/归档终态。正式接入方案见双Agent核查记录的P2-B执行范围节。

2026-10-23 P2-B本机可选适配已开发，普通start/bridge/lb仍用进程内Jobs。仅独立原型的connection_info会返回commandPersistence=worker-prototype、commandBackend.workerRuntimeInstanceId及authorizationExpiresAt；该实例job.sourceRuntimeInstanceId标执行worker，而MCP runtime标当前控制器。resultArchive.processSurvivesRestart=false指worker自身重启仍不保活；不是把历史归档当作进程恢复。显式本机维护交接保留原作业，普通stop/panic/SIGTERM、到期和撤权仍终止；没有远程切换后端/交接工具。

隔离自验（只使用自身小型临时工程、Unix socket与loopback，不启动业务或公网）：

```bash
nice -n 10 node scripts/worker-mcp-check.cjs
nice -n 10 node --test --test-concurrency=1 test/worker-mcp.test.cjs test/worker-prototype.test.cjs test/worker-contract.test.cjs
```

原型外层until最多30分钟，worker独立截止必须已不晚于until减收尾预留，不满足直接拒绝、不编辑授权。停机回执保存已确认作业终态，适配器另查原PID/bootId/启动tick已退出；ACK不充分时返回WORKER_STOP_UNVERIFIED。RPC失败不自动重试；MCP错误requestId与details.workerRpcRequestId各自关联对应审计。控制器SIGKILL、真实systemd控制组、最后登录退出与正式公网接入未验收；不能以此自验承诺生产命令保活。

- 临时服务可单独使用 run_command 前台运行，同时另一个作业查询/验证，最后 cancel_command；它仍受超时和停服约束，不是服务托管。
- 环境只传白名单及必要运行变量，不自动继承桌面/DBus/SSH agent/SDK 环境；需要的环境在命令中显式设置。cd/export 不跨作业保存。
- 审计记录工具/工作区/结果/耗时，不记录命令文本、输出、文件正文或令牌。

## 4. 沙箱与宿主

沙箱：系统/主目录只读，工作区及每命令独立的 /tmp、/dev/shm 可写；桥接凭据、SSH/GPG、AWS/Azure、gh/Docker 的已知目录内容遮蔽，.netrc/.git-credentials 文件内容遮蔽；相关路径/祖先是链接则拒绝沙箱启动。合成 /dev，不透传摄像头/NPU。仍共享内核和网络（含宿主 loopback），且能读取 UID 可见的部分宿主文件，不是完整容器隔离。跨命令数据/缓存应保存工作区，不能依赖 /tmp。文件工具保护名称/只读 Git 工具不约束已授权 Bash；Shell 可读写工作区 .env、调用 Git 写操作。

宿主：以服务 Linux 用户权限运行，直接使用真实文件系统/设备，cwd 不是访问边界。文件工具 write 开关不约束已授权 Bash。取消针对进程组；直接运行 Node 时不保证清除故意 setsid 脱逃的子进程，通过 scripts/lb 停止时 systemd KillMode=control-group 额外清理服务控制组。

两端一律按 workspace_info.commandMode 和作业返回的 executionMode/sandboxed 判断真实模式。

本轮逐项核查、示例和待办见当时的「Arena 反馈处理记录」（该 `ARENA_FEEDBACK_2026-10-14.md` 文件后续已从仓库移除，相关结论见 `PROJECT_PLAN.md` 历史节）。

## P2 只读验收与设计评审工具（2026-11-10 补录）

以下脚本**默认零副作用**：不安装/启停 unit、不切换正式后端、不改生产 `src`、不开公网或 linger。除显式 `--run` + ACK 的隔离 unit 验收外，全部为只读。

| 脚本 | 可用模式 | 边界 |
|---|---|---|
| `scripts/c3b-window-plan.cjs` | `--plan`（默认）、`--assess`、`--check`、`--verify <dir>…` | C3-B 51 秒窗口授权材料；`executionAuthorized=false` |
| `scripts/real-unit-check.cjs` | `--plan`、`--run` | 单 unit 真实 READY 通知；`--run` 需 `LOCALBRIDGE_REAL_UNIT_ACK` |
| `scripts/real-unit-pair-check.cjs` | `--plan`、`--run` | 双 unit 协同；`--run` 需 `LOCALBRIDGE_REAL_UNIT_PAIR_ACK` |
| `scripts/real-unit-matrix-check.cjs` | `--plan`、`--run` | 五场景停止矩阵；`--run` 需 `LOCALBRIDGE_REAL_UNIT_MATRIX_ACK` |
| `scripts/real-unit-triple-check.cjs` | `--plan`、`--run` | 三 unit 真实身份；`--run` 需 `LOCALBRIDGE_REAL_UNIT_TRIPLE_ACK` |
| `scripts/worker-deployment-check.cjs` | `--check` | 只读 worker 部署快照，不是部署授权 |
| `scripts/rollout-design-review.cjs` | `--plan`（默认）、`--decision`、`--check` | M-P2-ROLLOUT-01 设计评审；无 `--run`、无 ACK，`implementationAuthorized=false` |
| `scripts/p2-consistency-audit.cjs` | `--audit`（默认） | P2 一致性只读审计；无 `--run`，仅 `git status --porcelain` 一条只读外部命令 |

完整 C3-B 三角色窗口仍未授权；`M-P2-NATIVE-01` 父里程碑未完成，`deploymentReady=false`，普通 `lb start` 仍使用普通 Jobs。状态以 `PROJECT_PLAN.md` 顶部「当前」段为准。
