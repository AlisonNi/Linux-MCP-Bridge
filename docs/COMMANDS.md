# 远程命令执行（2026-10-26 更新）

2026-11-22 原生观察修复：同一已核验进程在多次 proc 读取间消失，或末次 stat 进入同身份 Z/X 时，只报告快照变化，由既有受原期限约束的只读轮询重新核验；不直接证明退出，不增加 stop、权限或时限。权限/I/O、PID/UID/cgroup 变化继续拒绝。公共 native 测试 fixture 统一输出固定启动诊断，原错误保持。相关批次 549 项仍有 5 项失败，登记发布协调仍待评审；定向复跑通过不构成全仓通过或准入结论，详见 PROJECT_PLAN.md 的 NS 专章。

2026-11-22 本机回归：新增 `npm run test:serial`（`node --test --test-concurrency=1 --test-reporter=tap test/*.test.cjs`），逐文件串行且保留原场景断言，默认 `npm test` 不变。串行也可能暴露原生登记/退出观察拒绝，定向复跑通过不等于全仓通过；当前结果以 PROJECT_PLAN.md 的 LR 专章为准。审计 CLI 的 exit0/1 分别对应 ready=true/false；测试核对这个契约，不改变真实审计阻塞。回归日志用受管 `.lb-regression-` 固定根目录，属于测试产物，未自动清理或长期归档。MCP R5 私有 /tmp 用例因验证 bwrap tmpfs 语义，显式使用 `.lb-sbx-` 的 system-tmp 例外；其余普通 fixture 保持固定根。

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

## 原 owner 本地维护控制（2026-11-27，受限开发例外）

原 owner 可在既有授权装配的 `createNativeProduct()` 中显式设置 `localMaintenance: true, localOwnerHost: true`（两者默认 false；后者必须搭配前者），从 `session.maintenance.descriptorPath` 获取私有描述文件路径，并等待 `session.completion`。宿主保持本地入口存活，SIGTERM/SIGINT、CLI stop/panic、原授权到期或撤权均由原 session 的一次终止流程处理；完成后关闭入口、释放原资源并移除自己注册的信号监听器。它不调用 `process.exit()`，也不安装常驻服务。真实 unit 运行仍须另行授权。

也可在**原 owner 进程内**对已有原 session 调用 `hostOwnerSession({registry, session})`（`src/worker-owner-host.cjs`），取得 `descriptorPath`、`completion`、`stop()` 与 `maintenance`。只接受已登记的原对象，同一 session 不能重复托管；不发现、恢复或接管旧 owner。宿主的 `stop()` / `maintenance.close()` 均等待完整收尾，只有所有关闭条件核实才 resolve，否则以 `WORKER_OWNER_HOST_UNVERIFIED` 拒绝，固定事实见 `error.outcome`。底层原 session 的 `completion` 则是冻结的原关闭通知，包含 `reason`、`result`、`resourceCleanupVerified`，**resolve 本身不表示成功**。

仅设置 `localMaintenance: true` 或直接调用 `startOwnerMaintenance({registry, session})` 时仍是原有非保活入口：调用方负责 owner 生命周期和最终清理，`maintenance.close()` 只关闭入口。

#### 独立私有前台启动

`node scripts/owner-start.cjs --help` 查看参数。真实启动需要单独授权并确认 `--ack I_UNDERSTAND_NATIVE_OWNER_START`。在非 root Linux 用户下执行，显式给出以下参数。

- `--state-dir <绝对路径>` 指向权限为 0700 的新会话目录，目录内只放现有的 0600 `prototype.json`。配置须启用命令并包含一个私有隔离工作区和已授权的绝对截止时间。启动时剩余期限须在 3 秒至 30 分钟之间。请使用短目录名以适配 Unix socket 的路径限制。
- `--workspace <ID>` 与配置中的工作区 ID 一致。
- `--transport-dir <绝对路径>` 指向通过 `node scripts/build-ready-transport.cjs <目录>` 预先构建的私有 READY 产物目录，位于状态目录和工作区以外。

保持前台进程运行，读取 stdout 首行 JSON 的 `status=ready` 和 `descriptorPath` 后，在另一终端调用下方维护 CLI。原生启动完成前收到 SIGTERM 或 SIGINT 时，入口跳过就绪输出，若取得会话则通过原宿主收尾。成功收尾时 stdout 输出 `status=closed` 和关闭结果，退出码为 0。拒绝、启动失败、就绪输出失败或收尾未核实时退出码为 2。失败现场保留供核查，每次启动使用独立的新目录。2026-11-29 已在 RK3588 的三个隔离用户级 transient unit 上验证启动、维护 CLI stop、退出和保存回执，范围见 [项目计划](../PROJECT_PLAN.md) §1.26。

通过 `scripts/lb owner-maintenance` 操作明确选定的原会话。`<descriptor>` 使用原 owner 提供的 `owner-maintenance.json` 绝对路径。也可直接运行 `node scripts/owner-maintenance.cjs`，两种入口接受相同参数并返回相同的 JSON 和退出码。

```text
scripts/lb owner-maintenance --status <descriptor>
scripts/lb owner-maintenance --active-jobs <descriptor>
scripts/lb owner-maintenance --handoff <descriptor> --request-id <uuid> --expect-runtime <当前MCP-runtime-uuid> --expect-epoch <当前epoch> --ack I_UNDERSTAND_LOCAL_OWNER_MAINTENANCE --wait-ms 30000
scripts/lb owner-maintenance --stop <descriptor> --request-id <uuid> --reason stop --ack I_UNDERSTAND_LOCAL_OWNER_MAINTENANCE --wait-ms 30000
scripts/lb owner-maintenance --result <descriptor> --request-id <原请求uuid> --wait-ms 30000
scripts/lb owner-maintenance --jobs <descriptor>
scripts/lb owner-maintenance --job <descriptor> <原jobId> --log-offset 0 --log-bytes 4096
```

交接前通过 `--status` 取得 MCP runtime/epoch，成功后客户端须重新 initialize 并按原 jobId 查询。`--reason panic` 使用同一个原终止通道。`--wait-ms` 默认 0，只提交一次。设置正值时，描述文件查找、提交确认、轮询和关闭回执读取共用同一等待预算，最多 51000 毫秒。预算到期时输出 `waitTimedOut=true`，附原请求 ID 和最后核实的状态。确认丢失时，仅在剩余预算内按原 ID 查询。CLI 返回 `unknown` 时可用 `--result` 手动查原 ID。`pending` 表示已登记但未完成，`busy` 表示维护在途，`failed/refused/unknown` 时退出码为 2。原 T、执行许可及终止未核实的证据沿用原契约。

重连 CLI 后，`--result --wait-ms` 可以继续等待原请求。它只读取结果，并在原 socket 关闭后等待同一关闭回执。请求不在已核实的操作记录中时立即返回 `OWNER_MAINTENANCE_UNKNOWN_OPERATION`。省略 `--wait-ms` 保持单次查询。等待到期会保留已确认的 `pending`，未核实结果则保留 `unknown`。

`--status` 和 `--result` 的读取失败输出 `readDiagnostic`。阶段为 `descriptor`、`receipt`、`connection`、`binding` 或 `wait`，原因限定为 `unavailable`、`unverified`、`failed`、`expired`。例如 `receipt/unavailable` 表示当前没有可读回执，`wait/expired` 表示等待预算到期。诊断反映本次核验失败点，供操作者检查原路径和原 ID。未知结果退出码为 2。等待到期也可能保留已确认的 pending 并附此诊断。

每条本地连接仅承载一个请求。请求须在接入后 1 秒内收齐并通过校验，接入后持续分段发送也使用同一时限。入口接受请求后另给 1 秒传输响应。响应丢失时仍按原请求 ID 查询，客户端等待参数只控制查询，不改变执行与终止权限。

描述文件与 socket 只对同用户开放，并绑定原 owner、session/execution/Worker/截止 T；描述文件包含本地控制凭据，**不要 cat、复制进 argv、日志或远程工具**。输出不包含该凭据、工作区 token 或 E2 permit。每个入口最多登记 16 次交接，另有一次原终止槽；重复请求不重复动作。身份变化、描述文件/socket 替换或私有属性不符即拒绝；新变更在 T 后拒绝。该控制命令与 `lb maintenance` 只读盘点、服务侧 quiesce/detach 不同，未增加远程 MCP 维护工具。

启用宿主后，关闭流程独占发布同目录的 0600 `owner-maintenance-closed.json`（最多 17 条操作记录、256 KiB），不覆盖已有文件。同一个 `<descriptor>` 路径在描述文件已移除后仍可执行 `--status` / `--result`，包括 owner 已退出的情况；回执绑定原目录、owner/session/execution/Worker/T 与原 offer，标记 `evidence=saved-owner-outcome`，不含控制凭据或作业日志。它是历史收尾事实，不证明旧 MCP 仍可连接，也不能再次提交 handoff/stop。存在异常描述文件或回执时不绕过校验或清扫。

`ownerOutcome.phase=unverified` 时，即使所查历史交接曾成功，CLI 仍 exit 2。宿主只等待原终止完成后的本地操作记录至多 1 秒；记录未收齐、原归档句柄释放或入口清理失败均保留未核实，并保留原 E2 的独立退出事实，不补发动作、不延长原 T 或原生权限预算。回执内容与正式文件名依次刷盘，目录刷盘完成后才移除临时链接并开放查询。发布失败时宿主 completion 明确拒绝，双链接回执保持不可读。未验证断电后临时链接移除的持久性。SIGKILL 等非正常 owner 死亡不保证回执，缺失记录不得推断成功。

宿主模式的 `--stop` 在回执可核实前保持 `pending`，用原请求 ID 轮询。已保存的回执分别标记原 E2、会话资源、操作记录收尾和入口清理。任一未核实阶段会列入 `ownerOutcome.failureStages`。回执发布失败时，进程内的宿主错误会报告 `receipt-publication` 并保留已验证的阶段。CLI 读不到有效回执时保持未知。

`--active-jobs` 在交接或终止前查看原会话的在途作业。每项只有 `jobId` 和 `running` 或 `stopping` 状态，外层标明原 Worker 和当前 MCP runtime/epoch。成功的空列表表示采样时没有在途作业。查询结果可能随作业执行变化。作业启动未确认、会话交接或关闭、撤权、到期或读取失败时返回 `OWNER_ACTIVE_JOBS_UNVERIFIED`，退出码为 2。

`--job` 读取已核实关闭的原会话中单个作业的归档。输出标记 `saved-job-archive`，结果包含原 Worker runtime。查询要求原目录的当前配置仍授权同一工作区和命令访问。原执行截止已过时仍可读取 24 小时保留期内的已确认结果。已完成的非零退出也可读取，执行是否成功见 `result.success`。

手头没有原 jobId 时，用 `--jobs` 查询同一关闭会话的保留期内作业。索引按创建时间从新到旧排列，只列 ID、时间和结果状态。确认结果还包含退出状态、成功标志和归档状态。记录的 `resultState` 为 `confirmed`、`interrupted` 或 `unverified`，用对应 jobId 继续执行 `--job`。索引最多返回 200 项，目录扫描超过 800 个条目或候选元数据累计超过 64 MiB 时返回 `OWNER_JOB_INDEX_LIMIT`，退出码为 2。

省略日志参数时返回保存的结果和输出摘要。按字节翻页时从 `--log-offset 0` 开始，后续用 `archivedLog.nextOffset`。每页 4–65536 字节，默认 65536，保留 UTF-8 边界。无最终快照返回 `JOB_INTERRUPTED`，过期或归属不匹配返回 `JOB_NOT_FOUND`，撤权返回 `OWNER_JOB_ACCESS_REFUSED`，不可核实归档返回 `OWNER_JOB_UNVERIFIED`。这些结果均 exit 2。查询只读访问私有归档和配置。

## P2 只读验收与设计评审工具（2026-11-10 补录）

以下脚本**默认零副作用**：不安装/启停 unit、不切换正式后端、不改生产 `src`、不开公网或 linger。除显式 `--run` + ACK 的隔离 unit 验收外，全部为只读。

| 脚本 | 可用模式 | 边界 |
|---|---|---|
| `scripts/c3b-window-plan.cjs` | `--plan`（默认）、`--assess`、`--check`、`--verify <dir>…` | C3-B 51 秒窗口授权材料；`executionAuthorized=false` |
| `scripts/real-unit-check.cjs` | `--plan`、`--run` | 单 unit 真实 READY 通知；`--run` 需 `LOCALBRIDGE_REAL_UNIT_ACK` |
| `scripts/real-unit-pair-check.cjs` | `--plan`、`--run` | 双 unit 协同；`--run` 需 `LOCALBRIDGE_REAL_UNIT_PAIR_ACK` |
| `scripts/real-unit-matrix-check.cjs` | `--plan`、`--run` | 五场景停止矩阵；`--run` 需 `LOCALBRIDGE_REAL_UNIT_MATRIX_ACK` |
| `scripts/real-unit-triple-check.cjs` | `--plan`、`--run` | 三 unit 真实身份；`--run` 需 `LOCALBRIDGE_REAL_UNIT_TRIPLE_ACK` |
| `scripts/native-startup-adapter-real-unit-check.cjs` | `--plan`（默认）、`--run` | 单个隔离 UUID transient unit 上取得生产启动期 adapter 的真实身份/提交/退出三元组；`--run` 需 `LOCALBRIDGE_STARTUP_ADAPTER_REAL_UNIT_ACK`，且先通过 7 项只读预检；systemd v245 的 `Requires=-.slice basic.target` 由生产 `policy()` 白名单与脚本期望双重校验，报告写入私有 0700 目录的 `report.json`，且仅在 `verification` 六项矩阵（阶段 / 独立退出 / unit 已回收 / cgroup 清空 / 动作配额 / 51 秒窗口）全真时为 `verified`；失败路径由全注入回归覆盖，测试不创建真实 unit；不碰业务 unit、不做三角色产品组合 |
| `scripts/native-startup-window-real-check.cjs` | `--plan`（默认）、`--run` | 单个隔离 UUID transient unit 上实测启动期 51 秒绝对窗口上界；`--run` 需 `LOCALBRIDGE_STARTUP_WINDOW_REAL_UNIT_ACK`，先过 7 项只读预检，再真实等待越过 `W = S + 51000`，验证 `executeStartupAbort()` 冻结为 `frozen-window-expired`、`stopSubmitted=false`、`cleanupVerified=false`、生产 adapter 事后拒绝、且仅一次身份绑定的清理 stop；`RuntimeMaxSec=75` 保证合成角色活过窗口；不是三角色产品组合、不是 C1–C4 证据 |
| `scripts/native-startup-absent-target-real-check.cjs` | `--plan`（默认）、`--run` | 单个隔离 UUID transient unit 上实测**窗口内** `frozen-identity-unverified`：`--run` 需 `LOCALBRIDGE_STARTUP_ABSENT_TARGET_REAL_ACK`，先过只读预检；合成角色在观察到真实 InvocationID/MainPID/ControlGroup 后由私有 `release.json` 信号正常退出，`--collect` 自然回收 unit；生产 `startupIdentity()` 真实返回 `absent=true`，`executeStartupAbort()` 在 `W = S + 51000` 内冻结为零 stop、`cleanupVerified=false`、`evidencePersisted=true`，二次调用幂等；不删除 `--collect`、不 `reset-failed`、不改 `Restart`/`CollectMode`、不二次同名提交，全 run `stopCalls=0`；`plan().admissionBoundary` 固化「隔离形态 `admitted=true` 不可达、`unit-retained`/`failed`/换代混淆实机构造越界」；不是三角色产品组合、不是准入或 C1–C4 证据 |
| `scripts/native-startup-absent-target-evidence-check.cjs` | `--plan`（默认）、`--verify <dir>` | **只读**独立复核窗口内 `frozen-identity-unverified` 实机证据；不信任 `report.verification` / `report.actionQuota` / `report.status`，从 `report.commands` 重算零 stop 配额（1 次 `--collect` 创建、1 次 `--help`、0 次 stop、0 条禁用命令），重算 `W=S+51000` 与冻结决策时刻，并与 `r/native-startup-abort-result.json` 交叉比对 20 项检查（真实身份与快照、unit 命名隔离、收集顺序、生产 `startupIdentity()` absent、终态与 cgroup、准入必须为 false、自报与重算一致性、证据 0700/0600）；唯一外部命令是只读 `systemctl --user show <unit>`；无 `--run`/`--fix`、无文件写入；`admitted=true` 直接 `refused`，不宣称 C1–C4 |
| `scripts/native-evidence-inventory-check.cjs` | `--plan`（默认）、`--inventory <state-root>` | **只读**统一台账：扫描私有 state root 下全部 4 类 native 实机证据目录，从各 `report.commands` 重算创建/stop/禁用命令账本并与 `report.actionQuota` 逐项交叉，复用 `native-product-triple-evidence-check.cjs` 与 `native-startup-absent-target-evidence-check.cjs` 逐目录独立复核，输出 13 项检查、按 kind 的覆盖矩阵（`selfReportedVerified` / `independentlyVerified` / `selfReportedVerifiedButReviewFailed` / `selfReportedVerifiedWithoutReviewer` / `quotaDiscrepancies`）、`reviewerGaps` 与 6 条证据/范围事项（准入实机、`unit-retained`、`failed`、换代混淆、C1–C4 证据可用性、生产接线范围）；`status` 只表示台账可信，`consistencyStatus` 与各 run 的 `quotaDiscrepancies`/`review` 如实列出差异；唯一外部命令为只读 `systemctl --user show`，无 `--run`/`--fix`、无文件写入；不宣称 C1–C4 或准入  C1–C4 可用性从本次独立复核和配额结果派生，取得证据不等于验收；生产入口接线不属本工具扫描范围。 |
| `scripts/native-startup-window-evidence-check.cjs` | `--plan`（默认）、`--verify <dir>` | **只读**独立复核 51 秒启动期窗口上界实机证据（`frozen-window-expired`）；不信任 `report.verification`（10 项）/`report.actionQuota`/`status`，从 `report.commands` 重算恰好 1 次 `--collect` 创建、1 次 `--help`、**1 次身份绑定 cleanup stop** 且目标只能是本 run unit、0 条禁用命令；重算 `W=S+51000` 并要求 `frozenAt >= deadlineWall`、`windowExpiredAtFreeze/Finish=true`、`withinWindow=false`、`stopSubmitted=false`，与 `r/native-startup-abort-result.json`、`r/native-startup-abort-worker.quota.json` 交叉；检查真实身份与快照、`wait-past-51s-upper-bound`（`waitMs>=52000`、`elapsedMs>51000`）、窗口内 quota 声明、闭包后拒绝、终态与证据 0700/0600，共 20 项；无写、无 `--run`/`--fix`，`admitted=true` 直接 `refused`，不宣称 C1–C4 |
| `scripts/native-startup-adapter-evidence-check.cjs` | `--plan`（默认）、`--verify <dir>` | **只读**独立复核生产启动期 adapter 三方法的单 unit 实机证据；该执行器**没有** `verification` 对象，只靠 `status` 与阶段判定自证，故本复核器要求 9 个生产阶段全部 `verified` 并与私有 `s/launch-owner.json`、`s/launch-status.json`、`s/ledger.json`、`s/native-startup-abort-worker.quota.json` 逐项交叉（launchId / generationId / invocationId / unit / `deploymentReady=false`）；从命令账本重算恰好 1 次身份绑定 cleanup stop；检查 `production-startup-identity`、`one-shot-quota-and-verification`、`production-abort-submit`（`stopped=false`）、独立退出观察、终态与证据权限，共 19 项；无写、无 `--run`/`--fix`，`admitted=true` 直接 `refused`，不宣称 C1–C4 |
| `scripts/native-product-triple-real-check.cjs` | `--plan`（默认）、`--run` | 真实三角色原生产品组合（worker/controller/guard，guard `Type=notify`、READY、E2 终止链）在恰好三个隔离 transient unit 上的一次性执行器；`--run` 需 `LOCALBRIDGE_NATIVE_PRODUCT_TRIPLE_REAL_ACK`，先过 7 项只读预检；`allowStop` 保持 `false`，启动期只走单次身份绑定 authority，E2 走原 `stopTerminal()` permit。driver 必须以 `nativeProduct:true`+`stagedGuardPolicy:true` 创建，否则 `isNativeProductDriver()` 不认；私有 run 目录用 `ntr-<12 hex>` 并静态校验 5 个 socket 路径 ≤107 字节；`prototype.json` 按 `workspaces.json` v2 写入且授权指纹取自 `loadPrototype()` 规范化结果。九项 `verification` 全真才 `verified`；`productOutcome.admitted=false` 是隔离不申请准入的预期，不得读作 C2 结论；`actionQuota` 以账本真实 unit 名统计 `stop`。报告落私有 0700 目录，不接入 `lb`/`server`，不宣称 C1–C4 |
| `scripts/native-product-triple-evidence-check.cjs` | `--plan`（默认）、`--verify <dir>` | **只读**独立复核真实三角色运行证据；不信任 `report.verification` / `report.actionQuota`，从 `report.commands` 与 `r/` 内 5 份生产证据独立重算 19 项检查（身份三重互异、guard notify/standby、startup/registration/READY/终止链、准入必须为 `false`、配额按真实 unit 名重算、自报与重算交叉比对、终态与存活 unit、权限 0700/0600），并只读 `systemctl show` 复核三 unit `not-found`；无 `--run`/`--fix`、无文件写入、无 unit 动作；`admitted=true` 直接 `refused`，`c1c4EvidenceClaimed=false`、`deploymentReady=false` |
| `scripts/test-fluctuation-inventory-check.cjs` | `--plan`（默认）、`--inventory <absolute-log-file>` | **只读**解析一次默认并发 `npm test` 的保存日志：优先取 `failing tests:` 详细段，按失败块中真实存在的字面证据把每项红归类为 IDE 批量删除保护、既有审计 CLI 红、登记竞争保守拒绝、墙钟/装配超时或诊断不足；总数与失败块数不一致即 `refused`；无法解释的失败一律列入 `unexplainedFailures` 并使 `status=needs-evidence`。`testsPassed` 恒为 `false`、`classificationIsNotAdmission=true`、每类已知红仍要求独立单文件复跑；无写入、无子进程、不执行测试、不构成 C1–C4 或准入结论 |
| `scripts/source-change-baseline-check.cjs` | `--plan`（默认）、`--baseline` | **只读**归因历批保留的 `no-production-source-changes` 红：以唯一外部命令 `git status --porcelain` 列出工作区 `src/*.cjs` 变更，逐项与冻结基线（`M-P2-NATIVE-STARTUP-ABORT-01` 登记的 4 个文件及 `src/worker-systemd.cjs` 的两个后续批次）、`PROJECT_PLAN.md` 的「保留红色 / 未提交 Git / 未改判定规则」裁定、`package.json` 的 `node --check` 登记交叉核对；未登记的新 `src/` 改动进入 `unregisteredChanges` 并使 `status=unattributed`。归因**不改变审计判定**、不提交 Git、不写文件、不是测试通过、不构成 C1–C4 或准入结论 |
| `scripts/entry-wiring-readiness-check.cjs` | `--plan`（默认）、`--check` | **只读**核对 12 条接线/发布门槛与 D1–D6 历史授权/待决策点。`productionEntryWired` 从真实 opt-in 源码派生，`productionEntrySelected=false`；W3 要求普通 Jobs 默认保留，W4 检查 opt-in 装配完整性，不要求直接调用返回 session 的 `createNativeProduct()`。R5/R6 恒阻塞，所有授权与 admitted/deploymentReady 字段仍 false；只执行 `git status --porcelain`，不写文件、不启停服务、不授予任何新授权 |
| `scripts/worker-deployment-check.cjs` | `--check` | 只读 worker 部署快照，不是部署授权 |
| `scripts/rollout-design-review.cjs` | `--plan`（默认）、`--decision`、`--check` | M-P2-ROLLOUT-01 设计评审；无 `--run`、无 ACK，`implementationAuthorized=false` |
| `scripts/lb-temp-cleanup.cjs` | `--plan`（默认）、`--prune`、`--min-age-minutes N`、`--include-system-tmp` | **只读**盘点 `.lb-*` 测试临时目录残留：扫描唯一固定根 `~/.local/share/localbridge-test/tmp/` 与两个历史遗留根（`$HOME`、项目父目录），按 `MANAGED_PREFIXES` 白名单匹配，排除 symlink、非属主条目和过新条目；`--prune` 仍须显式 `LOCALBRIDGE_TEMP_PRUNE_ACK=I_UNDERSTAND_TEST_TEMP_CLEANUP` 才删除，默认只清 60 分钟以上目录。不触碰真实 state root、unit、配置或公网窗口；规则见 `AGENTS.md` 第 9 节 |
| `scripts/baseline-evidence-capture.cjs` | `--plan`（默认）、`--capture <endpoint-file>`、`--probe <relative-path>`、`--timeout-ms N` | **只读**补基线取证：默认 `--plan` 零副作用；`--capture` 从私有 0600 文件读取唯一 `/mcp/<64hex>` URL（https 远端或 http loopback，URL 不经 argv、不落盘、输出全脱敏），本地直连抓网页版未展示的原始协议字段——`tools/list` JSON、成功调用 `_meta.localbridge.requestId` / `runtimeInstanceId`、错误调用 `isError` / `structuredContent.error` / `content[]` 序列化；stdout JSON、无任何文件写入、不启用 Worker、不改生产默认、不启停服务；`--probe` 为工作区相对缺失文件名（默认 `__baseline_missing_probe__.txt`）。**不把 NOT_TESTED 冒充通过**，不构成完整基线验收、C1–C4、准入或发布授权；校验 JSON-RPC 版本/响应 ID，拒绝重定向且异常不输出原始 URL；字段不完整为 `incomplete`（CLI exit1），不冒充已取齐。 |
| `scripts/p2-consistency-audit.cjs` | `--audit`（默认） | P2 一致性只读审计，共 29 项检查（12 项基础 + 17 项静态门禁：生产入口零接线、E2 交接边界、fixture 硬拒绝、单 unit 取证判定矩阵、三角色执行器授权/配额/身份门禁、独立证据复核器只读/重算门禁、窗口内 absent-target 取证零 stop 门禁、准入不可达与失败分支越界固化、absent-target 证据独立复核器零 stop 重算门禁、统一证据台账全量覆盖/账本重算/缺口显式化门禁、4 类 runner 专用复核器全覆盖门禁、全量测试漂移分类器只读/不洗白/总数交叉核对门禁、未提交生产源码变更只读归因基线不改判定门禁、生产入口接线/发布门槛链只读不授权门禁、D1 授权范围/产品语义不变/取证不等于通过门禁、生产入口 Worker opt-in 安全不变式/精确 ACK/失败关闭/公网互斥/默认未选中门禁、版本正式化/保持私有/公开仓库前置条件/评审材料排除门禁）；无 `--run`，仅 `git status --porcelain` 一条只读外部命令 |

**测试临时目录开发约定（2026-11-22）**：测试/验证 scratch 一律用 `scripts/lb-temp-root.cjs` 的 `mkTempDir(prefix)`，默认落在唯一 0700 根 `~/.local/share/localbridge-test/tmp/`，prefix 必须登记 `MANAGED_PREFIXES`。两个受限位置不是任意路径覆盖：只有 `.lb-sbx-` / `.lb-external-unsafe-` 可指定 `{ location: 'system-tmp' }`，分别用于 bwrap 私有 `/tmp` 与不可信祖先反例；只有 `.lb-state-fixture-` 可指定 `{ location: 'credential-state' }`，用于不能移出 state root 的凭据/socket fixture。调用处必须说明理由，所有 fixture 由自己的 after/finally 清理且失败不吞掉。`coding-control` / `coding-trial` 的注册目录是既有运行期协议状态，保留原 stateParent 与校验；ready transport 的 `.build-` 是用户指定构建产物的相邻发布 staging，保持生产路径，其 finally 仍清理，不属于可重定位的测试 scratch。全仓创建点与前缀由 `test/lb-temp-root.test.cjs` 防回退扫描。`temp:clean` 仍只读且不扫描真实 state root；不自动 prune 或安装定时任务。

**2026-11-22 本机入口生命周期补齐**：显式 opt-in 的 `start()` 与 `runBridge()` 复用 `src/worker-entry-lifecycle.cjs`，提供本地编程接口 `maintenanceHandoff()` 和 `completion`。成功交接会排空操作并关闭原 HTTP listener，返回 `service-quiesce-detach`；调用方仍须显式 attach 原 Worker，回执不证明 owner 侧子进程已替换。原 Worker/runtime、jobId、归档锁及绝对截止时间保持。`start().handoffForMaintenance()` 兼容别名也关闭 listener。到期/撤权会收尾并完成 `completion`；普通 stop、panic（SIGUSR1）保持各自终止原因，终止须有原进程退出与收据核验，失败仍关 listener 并保留 `WORKER_STOP_UNVERIFIED`。`runBridge` 保存 `maintenance-detached` / `stop-failed` 等状态和 `commandBackend.shutdownVerified`；`lb status` 展示附件状态、原 runtime 与截止时间，历史状态不证明 Worker 存活。

`lb maintenance` **仍仅只读盘点**，`lb restart` **仍是终止后重启**；本批没有增加远程交接工具、unit 维护替换命令或把 SIGTERM 当交接。上述本地编程接口验证不代替正式 unit 维护替换、真实 C5/C6 或 ChatGPT 客户端对比验收；普通 Jobs 默认与公开前置不变。

**当前状态（2026-11-21）**：三入口 local-only opt-in 已接线，默认普通 Jobs；C1–C4 指定运行已有独立复核正向证据，完整 NATIVE/客户端/发布验收未完成，所有部署/准入/公开闸门保持。下段是 11-16 至 11-19 的历史演进记录，“生产入口仍未接线”和旧门槛数量只描述当时；其中“完整 C3-B”是旧材料的名称，不代表已授权或通过长期约束禁止的完整 C3-B 验收。当前数据以 PROJECT_PLAN 的 PC1–PC5 为准。

完整 C3-B 三角色真实组合已在 2026-11-16 完成一次隔离运行（`status=verified`、三 unit 回收、E2 `closed`、`readyObserved=true`，但 `admitted=false`、`deploymentReady=false`，不构成 C1–C4 或准入结论）；生产入口仍未接线；`M-P2-NATIVE-01` 父里程碑未完成，`deploymentReady=false`，普通 `lb start` 仍使用普通 Jobs。另于 2026-11-16 完成一次窗口内 `frozen-identity-unverified` 的单 unit 隔离实机取证（`verified`、全程 0 次 stop、unit 由 `--collect` 自然回收、生产 `startupIdentity()` 真实返回 `absent=true`）；`admitted=true` 在 `createNativeProduct()` 隔离形态中不可达，`unit-retained` / `ActiveState=failed` / 换代混淆的实机构造需要删除 `--collect`、改 `Restart`/`CollectMode`、`reset-failed` 或二次同名提交，均属越界、未执行；该证据同样不升格为 C1–C4 或准入结论。2026-11-17 起三角色运行证据与窗口内 absent-target 证据各有独立只读复核器（默认 `--plan`、唯一读盘模式 `--verify`，不信任执行器自报并重算命令账本）；复核只提升可复核性，不改变证据等级、C1–C4 或准入结论。2026-11-17 统一只读台账 `--inventory` 全量盘点后确认：只有 `ntr-b8af98bff9b6`（三角色 19/19）与 `startup-absent-target-real-c86511bc…`（20/20）具备完整独立复核；自报 `verified` 的 `ntr-80248cc57562` 独立复核仅 18/19 且命令账本漏计 2 次 stop，**不得作为已复核证据引用**；后续批次已补齐 `startup-window-real-*` 与 `startup-adapter-real-*` 的专用只读复核器（window 20/20、adapter verified 19/19），统一台账 `reviewerGaps` 归零、`reviewUnavailable=0`、`independentlyVerified` 升至 4；历史失败 run 仍如实为 `unverified`；6 条待授权/越界缺口与 4 类 runner 全覆盖由审计第 22、23 项机器固化。2026-11-17 起默认并发全量 `npm test` 的红另有只读分类器 `scripts/test-fluctuation-inventory-check.cjs --inventory <log>` 逐项归类；分类**不等于通过**，`testsPassed=false` 恒真，诊断不足或无法解释的失败使 `status=needs-evidence`，IDE 注入的 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`（turn 内删除累计 >500）是环境限制、不得由测试代码绕过；该门禁由审计第 24 项固化。2026-11-18 起 `no-production-source-changes` 的唯一红另有只读归因基线 `scripts/source-change-baseline-check.cjs --baseline`，说明 4 个未提交 `src/` 文件分别来自哪个已授权批次、是否有计划文档与 `check` 清单依据，并能把新出现的未登记 `src/` 改动报成 `unattributed`；归因**不改变审计判定**、不提交 Git、不刷绿，该边界由审计第 25 项固化。同日 `docs/RELEASE_CHECKLIST.md` 新增第四节「P2 阶段接线与发布门槛」并为历史 AUTO-RESULT（2026-10-08、69 项）加时点注记；`scripts/entry-wiring-readiness-check.cjs --check` 只读核对 5 条接线门槛与 5 条发布门槛，当前 9 条阻塞、仅「P2 门槛已记录」一条 cleared，并列出 D1–D5 五个必须用户点名授权的决策点。技术就绪**不等于**接线或发布授权，该边界由审计第 26 项固化。2026-11-19 用户点名授权 D1 后，`native-product-triple-real-check.cjs --run`（精确 ACK）完成一次隔离三角色真实取证 `ntr-b9a8cbb80915`：`verified` 9/9、独立复核 19/19、零残留 unit；**已取得 C1–C4 真实产品组合证据但不构成验收通过或 C2 准入结论**，`admitted` / `deploymentReady` 产品语义保持 `false`，`c1c4EvidenceClaimed=false` 恒定，51 秒绝对窗口与 `allowStop=false` 未变，该范围由审计第 27 项固化。状态以 `PROJECT_PLAN.md` 顶部「当前」段为准。

2026-11-19 起（批次 `M-P2-ENTRY-WORKER-OPTIN-01`，用户点名授权 D2/D3）：上文「生产入口仍未接线」「4 个未提交 `src/`」「9 条阻塞中的 W1–W5 零接线」均为**旧批次的时点描述**，当前状态如下。三个生产入口（`scripts/lb` → `src/bridge.cjs` → `src/server.cjs`）已具备**显式 opt-in** 的 Worker 后端路径，但**默认仍普通 Jobs**：必须同时设置 `LOCALBRIDGE_WORKER_BACKEND=1`、精确 ACK `I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN`、`LOCALBRIDGE_WORKER_CONFIG_PATH` / `LOCALBRIDGE_WORKER_SOCKET_PATH` / `LOCALBRIDGE_WORKER_RUNTIME_ID` / `LOCALBRIDGE_WORKER_UNTIL` 四个字段才生效；字段不合格抛 `WORKER_BACKEND_OPT_IN_*`、attach 失败抛 `WORKER_BACKEND_ATTACH_FAILED`，**失败关闭且不静默回退**；与公网窗口或短期公网只读 guard 组合分别由 `WORKER_BACKEND_PUBLIC_REFUSED` / `WORKER_BACKEND_PUBLIC_GUARD_REFUSED` 拒绝。`scripts/lb write_unit` 按白名单透传这 7 个变量，未 opt-in 时生成的 unit 与原来字节一致。**不要在日常启动中设置这些变量**：接线不等于默认切换，不等于准入，不等于发布授权。`npm run check` 清单 168 项；`scripts/entry-wiring-readiness-check.cjs --check` 现为 11 条门槛（新增 W6 opt-in 安全不变式，真实 `cleared`）、`status=blocked`、`productionEntryWired=true` / `productionEntrySelected=false`；`scripts/source-change-baseline-check.cjs --baseline` 归因 7 个未提交 `src/` 变更；`p2-consistency-audit --audit` 28 项 / 27 通过，唯一既有红仍是 `no-production-source-changes`。D4（Git 提交/推送与发布范围）与 D5（公网联调）**未执行**。

2026-11-19 后续裁定（`M-P2-RELEASE-SCOPE-01`）：用户解除 `no-production-source-changes` 既有裁定并允许提交，7 个 `src/` 变更已按显式白名单做**本地** `git commit`；审计判定规则一字未改，工作区 `src/` 干净后该检查自然变绿（`--audit` 现返回 `exit=0`）。`-dev` 版本号正式化为 `0.5.2`（`package.json`、`src/server.cjs`、`src/atspi_helper.py`），`private: true` 保持不变。历史取证评审材料不纳入发布范围，排除清单见 `docs/RELEASE_CHECKLIST.md` 第四节。**暂不公开仓库、也未推送 `origin`**：公开须等 Worker 服务功能开发完毕 → ChatGPT 插件接入自定义 MCP 服务测试 → 确认功能一切正常 → 用户单独点名授权，四者缺一不可；门槛链新增 `R6-public-repository-preconditions` 恒定阻塞、D6 决策点，审计新增第 29 项 `public-repository-preconditions`。`p2-consistency-audit --audit` 现为 **29 项**，`entry-wiring-readiness-check --check` 现为 **12 条门槛**（R5/R6 恒定阻塞），`npm run check` 清单 168 项。状态以 `PROJECT_PLAN.md` 顶部「当前」段为准。

2026-11-19 新增交付物 `docs/CHATGPT_MCP_BASELINE_TEST_PROMPT.md`：给网页版 ChatGPT 的可整段复制提示词，用于在正式启用 Worker 后端之前系统验收普通 Jobs 默认路径的各项能力（A–L 共 12 组场景 + 事实附录），并冻结「Worker 接入前基线快照」供后续 Worker 测试逐项对比。owner 侧前置是隔离测试工作区、`lb coding-check` / `lb coding-start`（交互键入精确 `PUBLIC`、`--expect-review` 等于 `reviewDigest`）与自定义 MCP 连接选 No authentication；提示词本身禁止启用 Worker opt-in、禁止输出 token、禁止改权限/开公网/提交 Git，网页未展示原始字段时不得伪造服务返回值。测试**尚未执行**，其报告只是人工复核输入，不构成公开仓库授权；四道公开前置条件见 `docs/RELEASE_CHECKLIST.md` 第四节。

---

## 通用 Linux 观察/构建与 RK3588 硬件测试（私有 v2 工作区显式配置）

以下三项扩展能力**默认全部关闭**，仅在**私有 v2 `workspaces.json`** 中显式配置后生效；公网入口（`publicReadOnly` / `publicIngress`）、短期 Coding 窗口与实验性 Worker 路径均不注册：

- **`linuxObservation`**：启用 `list_capabilities`、`inspect_environment`、`query_diagnostics`（需在修改配置后重新初始化 MCP 会话）。示例：`{"hostObserve":true,"sources":[{"id":"app","unit":"example.service","manager":"system","status":true,"journal":true}]}`。
- **`buildProfiles`**：启用 `run_build`（独立于 `commands` / Bash，断网沙箱构建并生成 `receipt.json`）。管理员须在工作区预建 `requiredUid` 所有的 `0700` 输出目录。
- **`hardwareTests`**：启用一体化 `run_hardware_test`（支持 `v4l2` / `rknn` / `rga` 逻辑设备、场景与 ISO 期限授权），作业以 `hw-` 前缀复用 `get_command_output` / `list_commands` / `cancel_command`，并在 `list_capabilities` 中追踪 `not_tested` / `verified` / `expired` 状态。

### RK3588 硬件适配器显式 opt-in 环境变量（默认关闭）

默认启动服务时不挂载真实硬件适配器，任何 `run_hardware_test` 请求均 fail-closed 返回 `HARDWARE_ADAPTER_UNAVAILABLE`。仅在非公网、非 Worker 模式下同时设置下列环境变量时才启用受控 RK3588 适配器接线（`src/rk3588-hardware-optin.cjs`）：

```bash
LOCALBRIDGE_RK3588_HARDWARE=1 \
LOCALBRIDGE_RK3588_HARDWARE_ACK=I_UNDERSTAND_RK3588_HARDWARE_ACCESS \
LOCALBRIDGE_RK3588_HARDWARE_KINDS=v4l2,rknn,rga \
node src/server.cjs
```

- 缺失或错误 ACK 拒绝启动（`RK3588_HARDWARE_ACK_REQUIRED`）；
- 与公网入口组合拒绝启动（`RK3588_HARDWARE_PUBLIC_REFUSED`）；
- 与实验性 Worker 后端组合拒绝启动（`RK3588_HARDWARE_WORKER_REFUSED`）。
- 许可协议见仓库根目录 [LICENSE](../LICENSE)（MIT）。
