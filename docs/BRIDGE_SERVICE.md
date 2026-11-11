# 后台服务、隧道自动重连、多工作区与急停（v0.3.0-dev 起，本页更新至 v0.5.2-dev / 2026-10-26）

2026-10-25 C3-A6：受限原生systemd driver已完成本机代码与替身回归，可显式注入v2 manager；默认禁止实际stop，普通start/bridge/lb继续使用进程内Jobs。长窗口运行时、独立owner通道、真实控制组验收和正式后端接入尚未完成，不能直接安装部署。Cloudflare `--public` 与 Tailscale `--funnel`共用MCP工具/权限；本轮未改变公网、自启或linger。完整方案见[集中评审C3-A6](DUAL_AGENT_REVIEW_2026-10-15.md)，测试与下一项见[PROJECT_PLAN](../PROJECT_PLAN.md)。

`lb worker-plan`和`lb worker-guard-plan`仍只读；`worker-guard-run.cjs`默认缺manager时拒绝执行，不能单独配置为ExecStopPost。systemd245没有绑定expected InvocationID的原子StopUnit，生成名字和协作租约不能防同UID/root绕过owner；真实维护必须另行确认具体范围。

2026-10-26 A7补充：新增短窗口编排API，具备持久启动门禁、原代就绪核验及已知失败回退；没有原生start driver或执行CLI，普通Jobs未切换。仅接受3～60秒独立lab上下文，guard长期待命与事件触发/owner通道待设计，不能提前转为真实部署。代码/回归及下一项集中在[PROJECT_PLAN A7](../PROJECT_PLAN.md)。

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

A8新增runtimePolicy只读评审字段（非运行时能力探测/授权）：明确admission前登记循环、守卫待命与执行预算、自身观测及owner退出问题。新真实本机负例已复现并确认拒绝后回退；没有修复或放宽门禁。独立owner/分阶段guard/一次性只读bootstrap方案待确认，详见集中评审C3-A8；普通服务及A6/A7默认规则保持。

## 2026-10-23 P2-C1：worker部署前只读核查（未部署）

P2-C2已补本机生命周期协调器原型及一次性交接记录，修复维护交接等待时stop/panic未生效的竞态；仅隔离worker/MCP与manager替身验证。真实systemd adapter、自动停机守卫和业务stop/panic路由尚未接入，普通服务后端保持原样。请勿仅安装worker候选模板尝试生产保活；后续执行单见[集中评审记录](DUAL_AGENT_REVIEW_2026-10-15.md)。

P2-C3-A新增独立只读检查：`scripts/lb worker-guard-plan --help`，或显式`--state-dir /absolute/private/worker-state`。它能在worker已退出、配置/socket缺席时核查旧绑定和回执，但不会读token/发RPC/消费交接许可/执行stop。默认尚无绑定时exit2、WORKER_GUARD_STATE_NOT_FOUND是预期；exit0仅表示快照读全，deploymentReady/executable仍false。不能把这个检查器配置成ExecStopPost执行器，也不能据旧回执推断控制组已空。

```bash
scripts/lb worker-plan
# 等价：node scripts/worker-deployment-check.cjs --check
scripts/lb worker-plan --help
```

该命令只查看固定的localbridge.service、localbridge-tailscaled.service、候选localbridge-worker-lab.service与/proc身份/控制组、Linger；不读取token/配置正文/进程参数/Environment，不连接MCP、不写服务或执行start/stop。exit0只表示快照完整；deploymentReady固定false。unit缺席或inactive时不能证明控制组分离，running的两个不同路径也须核对真实PID/InvocationID/manager层并排除祖先关系。未知信息exit2，不将状态未知当作已停止。

新增候选模板[localbridge-worker-lab.service.example](examples/systemd/localbridge-worker-lab.service.example)仅供审查，**不应单独安装启动**：独立worker尚未接入现有lb stop/panic，控制器停机守卫/一次性交接与真实控制组验收仍未完成。当前普通入口继续使用进程内Jobs。本机P2-B交接成功不代表systemd或最后登录退出后保活；Linger保持no。

详细责任矩阵、C2仅本机开发范围、C3实际维护授权门槛及回退执行单统一见[双Agent核查记录的P2-C1节](DUAL_AGENT_REVIEW_2026-10-15.md)。本轮只开发检查器/模板、做本机回归，不安装unit、修改业务或公开入口。

2026-10-22 P1：新增`lb coding-check/start/status/url/stop`，把既有单工程、限时、强制沙箱的受管Funnel方案接入本机操作流程。check只读返回范围/摘要/原截止及可复制命令，start要求PUBLIC并在确认前后复验，仍由原受限临时unit执行；不主动执行daemon恢复或新增持久服务。coding-stop只关闭此窗口，coding-url关闭后不回退普通服务；普通stop/panic兼容。独立12/12、针对性36/36、全量362/362、静态检查通过；实机预检对未运行daemon正确拒绝，新CLI未作真实公开启动。详细使用、接续和关闭步骤见[新手指南](../BEGINNER_GUIDE.md)第5节；本机/替身回归不代表新的实网公开。

2026-10-22 C2-C：真实ChatGPT工程开发完成并与归档核对（Python12/12、CTest61/61），固定原截止下已自然关闭，规则空/凭据撤销/后端作业停止/控制登记清除均本机核验。owner独立外网反馈“显示无法访问此页面”，本轮限时单工程开发与关闭验收完成。原程序lifecyclePassed及外部验证标志保持原值，客户端/审计/关闭证据的综合结论另存acceptance-summary.json。当前无公网Coding窗口，旧URL失效，工程改动保留，私有daemon保持。本次仅补归档和文档；具体边界和证据见PROJECT_PLAN顶部。

2026-10-22 C2-B2：真实工程受管Funnel控制器与`lb status/url/stop/panic`的本机集成已完成，全量342/342、静态检查及真实只读--check通过。普通service inactive时可另有Coding窗口，status会显示其状态；url只取当前就绪窗口，stop/panic等待其清理后继续处理普通服务，失败明确返回且不回退到其他工作区URL。私有Unix通道不按历史PID杀进程，清理不明保留阻塞记录。当前没有Coding窗口或公网；下一轮需新的30分钟授权、当轮摘要/原截止和实际unit核验，详见PROJECT_PLAN及迁移方案顶部。下方只读历史通过不等于业务Coding已实测。

2026-10-22最新：C1-B受管合成只读实网全流程通过并已关闭。owner明确授权同身份恢复及单次15分钟窗口，网页6次调用通过且runtime/source/version与基线一致，ENOENT requestId匹配审计；09:10:15按原期限预留收尾自然关闭、本机12/12、独立外网关闭已确认。只保留私有daemon PID4039，业务停止、端口关闭、QA停用、Linger=no；程序外网成功标志不改写。本轮未改产品实现，下一步明确真实项目/公开范围后准备C2，不直接开启现有业务。证据与限制见PROJECT_PLAN及迁移方案顶部；下方未公开/进行中为历史阶段。

2026-10-21 C1-A：受管合成公网试验本机准备已实现，尚未公开。managed-funnel-check.cjs仅--check生成待审查临时unit方案，绑定固定daemon的BindsTo/After和运行上限；原funnel-trial新增可选--until ISO承接外层绝对截止，旧接口和8分钟默认保持。生成计划不执行、不授权；真正启动前须新窗口、新鲜active实例/摘要核验，不能用BindsTo启动已停daemon。执行单/提示词和证据边界见迁移方案C1-A及PROJECT_PLAN顶部。

2026-10-21 15:24：B4-A只读清点完成，Linger=no、有效UserStopDelay=10秒，cat同时有GNOME自动登录与SSH；enabled用户单元10项、运行service 39项，共用用户管理器。没有实际logout/启用linger；daemon PID17905、业务停止/公网关闭保持。仅断开SSH不构成最后登录退出验收。下一步C1-A仅做保持登录条件下的本机准备；长期策略待owner选择，真正logout验收须独立观察/回退通道，详见迁移方案与PROJECT_PLAN顶部。

2026-10-21 15:14最新：B3-B补丁后真实本机复验13项通过（15.65秒）。真实daemon停止后临时MCP随停，恢复后MCP仍关闭，显式启动后SDK复读成功；只读就绪检查6次，没有增加daemon启动次数。当前daemon PID17905、同节点/空规则、业务关闭、Linger=no，临时资源已清理。未改实现，不重复上一轮306/306；未开公网、做logout或业务coding。下一步只读评审最后登录存活策略，详细证据见PROJECT_PLAN及迁移方案顶部；下方失败/inactive记录为此前阶段。

2026-10-21 Stage6-B3-A：真实daemon维护验收器已完成本机开发，真实中断未执行。续接时设备已重启，daemon/业务MCP当前inactive、端口关闭、Linger=no；本轮不恢复daemon、不安装业务drop-in或开公网。下方active/未安装记录按各阶段时间阅读，当前状态以本段和本机查询为准。下一步是单独评审B3-B最多10分钟本机维护，包含同身份恢复及新鲜预检；之后再决定linger、受管合成公网和真实项目coding。

2026-10-21 Stage6-B2：独立临时systemd依赖+真实loopback只读MCP的11项实测通过：停止合成依赖关闭后端，恢复依赖不自动启动，明确启动后新实例读取同一版本；实际cgroup挂载/子组与临时凭据清理核验通过。原daemon实例/业务/QA/unit/linger不变，不安装业务drop-in或开公网。另有原绝对截止跨控制器重启的Funnel替身回归，证据分开计数。详细复用命令与限制见[新手指南](../BEGINNER_GUIDE.md)第10节及迁移方案顶部。

2026-10-21 08:49实际更新：Stage6-B1获明确授权后完成真实私有daemon受管交接（12.06秒）。unit active/running、Restart=no、static；ExecStartPost收紧600及owner刷新/原检查器通过，规则空、MCP端口关闭、Linger=no、原业务/QA配置不变。只安装daemon unit，没有MCP依赖drop-in或公网；策略路由dump不支持独立保留未核验。详情见迁移方案顶部真实结果和[新手指南](../BEGINNER_GUIDE.md)；下方未安装/未交接为此前阶段。

2026-10-21补充：专用daemon模板增加daemon-socket-ready.cjs作为ExecStartPost，只在验证unit/进程/socket归属后等待并收紧600，TimeoutStartSec=20，未安装。旧boot的owner刷新不读取历史PID，避免复用误判。全量274/274（该边界修复前）、最终owner/socket19/19和静态检查通过。设备已重启、daemon当前未运行，旧socket仅为残留；真实受管交接待明确维护范围，详见迁移方案顶部Stage6-B1与[新手指南](../BEGINNER_GUIDE.md)。

## 真实daemon依赖维护验收器（Stage6-B3-A，本机开发完成）

`scripts/managed-dependency-check.cjs`是独立维护入口，固定操作`localbridge-tailscaled.service`，不接收任意unit名，不安装业务依赖drop-in。原`scripts/dependency-check.cjs --run`及其合成确认值保持兼容，仍只操作自己的临时合成unit。两者均不开公网。

只读预检命令（不启动daemon、不写owner/锁）：

```bash
LB_TAILSCALE="$HOME/.local/opt/tailscale-1.104.1/tailscale" \
LB_TAILSCALE_SOCKET="$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock" \
node scripts/managed-dependency-check.cjs --check --origin https://localbridge-rk3588-lab.tail71b277.ts.net
```

成功返回`DEPENDENCY_MANAGED_REVIEW_READY`、`ready=true`、`changesApplied=false`、`authorizationGranted=false`、`reviewDigest`及候选实例标识。它绑定当次unit/owner/配置/源码/环境/可读取网络状态；不是授权凭证，设备重启、服务或源码变化后必须重新取。当前daemon inactive时返回`DEPENDENCY_MANAGED_POLICY_UNVERIFIED`且退出1符合预期。本轮没有通过启动服务绕过该拒绝。

**以下仅为单独批准B3-B后使用的接口契约，不是现在执行的命令：** 在相同CLI/socket环境下，`--run --origin ORIGIN --until ISO --expect-review SHA256`同时要求环境变量`LOCALBRIDGE_MANAGED_DEPENDENCY_ACK=I_APPROVE_ONE_PRIVATE_MANAGED_DAEMON_INTERRUPTION`。ISO必须为规范UTC绝对时间，距调用超过90秒且不超过10分钟。没有确认值、摘要过期、业务MCP活跃/本机端口占用、未知unit策略/归属或期限不足时拒绝。恢复前至少保留45秒；系统时钟回退也不能延长原预算。

维护先在随机loopback端口建立临时只读MCP并绑定真实daemon；只停止daemon一次，核验子MCP随停/控制组清空；只尝试同一unit启动一次，核验同身份/偏好/空规则并刷新owner。daemon恢复后临时MCP必须仍停止，再显式启动临时MCP复读。前后`mcpSnapshots`记录runtime/source/文件版本，预期runtime变化、source和文件不变。

恢复时仅对`OWNER_NODE_UNVERIFIED`做只读就绪轮询，最多16次、单调预算15秒、间隔1秒，保留查询超时和原维护绝对期限；每轮确认同一实例。其他安全错误立即失败，不增加启动次数。`managedDaemon.ownerReadiness`记录检查次数和最后错误码，`failureCode`保留首个步骤失败，不能用最终收尾错误覆盖诊断。

`managedDaemon`单独记录`stopAttempts`、`startAttempts`、`restored`、`parentState`、`maintenanceLockReleased`、`deadline`；临时MCP/目录收尾由`cleanupVerified`、`fixtureRemoved`单独表示。`productionUnitsChanged=false`表示未改生产unit文件，不表示真实daemon没有被停止。恢复未确认时整体失败，即使临时文件已清理；`active-unverified`不能读成已恢复通过。一次启动失败不循环重试，不因期限耗尽继续恢复，不删除身份重新登录。未知锁/替换目录保留，不盲删。

维护锁只串行本验收器，不能阻止其他本机管理器发布Funnel。维护期间必须停止其他管理操作、确认无重要私有任务；本机进程被强杀/设备断电不保证执行finally，剩余锁及身份由后续只读核查处理。当前内核策略路由dump不支持，保留未核验标记，不能称网络所有状态已验证。真实中断、logout和公网结果仍未完成；完整证据见迁移方案顶部。

## 专用daemon交接：只读预检与归属记录刷新（Stage6-B，本机工具）

新增本机维护工具`node scripts/daemon-owner-check.cjs`。它解决的是：原手动daemon被受控停止、新systemd daemon启动后，旧`daemon-owner.json`仍指向旧进程，导致检查器拒绝继续。工具在确认旧进程退出、新进程确实属于固定的`localbridge-tailscaled.service`且持有指定socket后，更新这份小型归属记录。它**不停止或启动daemon、不安装unit、不启用linger、不登录、不创建公网规则，也不是远程MCP工具**。

当前只完成本机开发/隔离测试，原daemon尚未交给systemd；实际交接需按迁移方案另行批准维护窗口。不要为了让预检通过而直接启动第二份daemon。现有手动daemon的迁移前只读核验仍使用原`funnel-trial-check.cjs`；下面的新预检适用于新受管daemon已在批准窗口中启动之后。

### 使用前提

- 同一已验收用户、版本及私有身份目录；设置原来的绝对`LB_TAILSCALE`、`LB_TAILSCALE_SOCKET`，需要时明确`LOCALBRIDGE_CONFIG_PATH`。不移动身份到工程目录。
- 原MCP/公网已按维护步骤关闭，旧daemon已按归属停止；不允许同时使用同一state/socket。旧归属记录必须存在、格式正确且私有，工具不自动修复未知或损坏记录。
- 新daemon必须处于固定用户unit的active/running状态。工具核对MainPID、InvocationID、当前boot/startTicks/UID/exe/完整参数、cgroup，以及`/proc/net/unix`与目标进程FD中的实际监听socket；仅有同名进程或socket文件不足以通过。
- 必须仍是预期的ts.net节点，Running/Online、Funnel能力存在，DNS/路由/SSH/出口偏好保持，Serve/Funnel规则及租约为空。未知配置、旧租约、权限异常一律拒绝，不主动清理。

### 第一步：只读检查

以下命令仅供实际维护批准、受管unit已启动后使用；当前未部署时拒绝是预期结果。

```bash
export LB_TAILSCALE="$HOME/.local/opt/tailscale-1.104.1/tailscale"
export LB_TAILSCALE_SOCKET="$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock"
daemon_pid="$(systemctl --user show localbridge-tailscaled.service -p MainPID --value)"
node scripts/daemon-owner-check.cjs --check --pid "$daemon_pid" \
  --origin https://localbridge-rk3588-lab.tail71b277.ts.net
```

检查成功返回`OWNER_REVIEW_READY`、`changesApplied=false`及`readyForHandover=true`；输出含非令牌的`ownerSha256`和`candidate.invocationId`，供下一步绑定刚才检查的记录与服务实例。此处ready只代表当次快照满足条件，`authorizationGranted=false`，不授予开公网或停止进程的权限。没有新建或改写文件。

### 第二步：显式刷新记录

只有上述前提满足、已批准实际交接时执行；把两个占位值替换为刚才只读输出，不使用历史窗口的值。

```bash
LOCALBRIDGE_DAEMON_OWNER_ACK=I_APPROVE_LOCAL_DAEMON_OWNER_REFRESH \
node scripts/daemon-owner-check.cjs --refresh --pid "$daemon_pid" \
  --origin https://localbridge-rk3588-lab.tail71b277.ts.net \
  --expect-owner '<刚才的ownerSha256>' \
  --expect-invocation '<刚才的candidate.invocationId>'
```

刷新会重新核验，先独占现有`localbridge-funnel.lock`租约，再复查节点、权限偏好、空规则、原记录inode/内容及进程身份，将600权限临时记录fsync后原子rename到`daemon-owner.json`。该租约与正常Funnel发布共用，可阻止配合该协议的发布器在交接中创建入口。文件只含pid/bootId/startTicks/executable，不复制Tailscale身份或保存令牌。目录同步及自己的租约撤销都成功才判完整成功。

成功为`OWNER_RECORD_REFRESHED`、`changesApplied=true`、`reservationReleased=true`。记录已匹配当前进程则返回`OWNER_ALREADY_CURRENT`且不写入。随后运行原只读`funnel-trial-check.cjs --origin ...`再次核验，仍不代表可自动开启生产。即使指定确认值也不能跳过任何检查。

### 拒绝与恢复

| 返回码 | 含义与处理 |
|---|---|
| OWNER_MANAGED_PROCESS_UNVERIFIED / OWNER_PROCESS_CHANGED | unit、进程或socket归属不足/变化；当前手动daemon会被拒绝。先查维护状态，不直接强制刷新。 |
| OWNER_PREVIOUS_PROCESS_ACTIVE | 旧进程仍存活，禁止双重交接；只在后续批准的维护流程内核验处理旧进程。 |
| OWNER_REVIEW_STALE | 记录摘要或unit实例与前次预检不符；重新只读检查，先解释变化，不盲目重试旧命令。 |
| OWNER_EXISTING_LEASE_REVIEW_REQUIRED / OWNER_ROUTES_PRESENT_OR_UNKNOWN | 存在租约、Serve/Funnel规则或未知结构；工具不接管、不删除。 |
| OWNER_PRIVATE_FILE_INVALID / OWNER_RECORD_INVALID | 私有权限、文件类型或记录格式异常；保留现场，由本机核验原件，不能用新空记录绕过。 |
| OWNER_LEASE_CLEANUP_UNVERIFIED / OWNER_TEMP_CLEANUP_UNVERIFIED | 自己创建的路径被替换或无法确认清理；保留未知对象并报告，不盲删、不自动发布。 |
| OWNER_REFRESH_CONFIRMATION_REQUIRED | 缺少明确确认或摘要/实例参数不合规；检查调用方式。 |
| OWNER_REVIEW_UNAVAILABLE | 无法读取必要状态或查询失败；错误输出已脱敏，先查本机权限/服务状态。 |

`changesApplied`专指owner记录是否已替换；刷新失败仍可能留下需核验的租约，必须同时检查`reservationReleased`和错误码。如果`changesApplied=true`而`readyForHandover=false`，可能记录已原子更新但目录同步或后续租约清理未能确认；**这不是完整成功**。先重新只读检查记录、租约和unit，保留错误，不自动重跑写操作。不同本机维护者必须串行协调；租约与文件比对不是对同一UID恶意程序的隔离，也不能保证快照后进程永久存活。

本轮验证：新增针对性12/12、全量串行268/268及静态/差异检查通过。受管unit/daemon使用隔离替身测试，Unix socket归属使用真实本机监听；当前手动daemon的只读拒绝验证通过且原记录未变。尚未实际停旧daemon、安装/启动受管unit、退出登录或开放公网。

退出码：0表示当次检查/刷新完整满足条件，1表示核验拒绝或收尾未确认，2表示CLI用法无效。帮助命令`node scripts/daemon-owner-check.cjs --help`不访问daemon；不得把真实MCP地址或token作为参数。使用示例不等于本轮已经授权安装/交接/公开。

2026-10-20 Stage6-B：专用daemon/登录退出/公开期限/维护回退方案和两个未安装systemd示例已形成，隔离systemd语法验证通过；当前没有安装unit、启用linger、停止原daemon或新开公网。首轮受管方案建议手动启动、Restart=no，保持绝对公开期限，实际交接及退出登录验收须后续明确授权。详情见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)顶部Stage6-B章节。

2026-10-20 20:37更新：30分钟授权上限内已完成一次真实所属CLI中断（约1.9秒恢复），ChatGPT同一插件前后三项只读调用通过，runtime/source/文件版本内容与权限一致；入口提前关闭、12项本机收尾和阶段记录通过，owner独立外网已确认无法访问，本轮综合验收完成。原业务/QA/网络未改，未部署常驻/linger/生产；下一步评审Stage6-B运行与维护策略。完整证据及限制见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)顶部章节；下方重连未测等为历史记录。

2026-10-20晚间更新：20:00新15分钟窗口的ChatGPT基线通过，但人工反馈近截止，CLI未中断；20:15:01自然关闭及本机/外网收尾通过。为改进协调，owner仅授权本机增加30分钟选项，现已实现显式--external-readonly-30m，默认8/15及权限、绝对到期、20秒收尾保护保持；39/39针对性、最终CLI2/2和静态检查通过。没有30分钟实网/生产部署，重连仍待新授权窗口。完整结果、时限与后续方案见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新20:00/30分钟准备章节。

2026-10-20第二轮更新：ChatGPT重连前基线通过，但owner确认主动断电，受控CLI中断尚未执行；新阶段记录正确显示unfinished/previous-boot。过期配置、取址文件、旧锁及合成目录已按归属撤销清理，owner外网确认无法访问。当前daemon/入口关闭，owner明确“暂不开公网，稍后再测”，不自动重开；第一轮自然到期通过结论保留。源码未改，完整证据与后续窗口前提见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新第二轮章节。

2026-10-20最新实网：第一轮15分钟自然到期验收已通过，ChatGPT真实只读与审计对应、活跃外网health成功；15:17:02按原计划关闭，12项本机检查/五阶段记录/空规则/端口与控制组/凭据及目录清理通过，owner外网确认无法访问。期间没有手工停止/CLI中断/续期。初次ChatGPT连接失败后恢复、板端SDK高延迟/目录超时仍待定位；同域名受控重连未测，常驻/生产未实施。当前公网入口关闭，私有daemon保持运行；详细分层证据与下轮边界见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新自然到期记录。

2026-10-20后续本机开发：ISSUE-TF-06增加600权限、无token的同步阶段记录及`funnel-trial.cjs --inspect-journal`只读检查；可识别unfinished/旧boot，停止时写入延迟不阻塞撤销/关闭，不自动恢复入口或清理未知文件。新增真实子进程SIGKILL及生命周期边界测试，最终全量254/254（198.77秒）和静态检查通过；本轮未公开公网、启动daemon或改生产/业务/QA。真实按期撤销和同域名重连仍待单独窗口，完整结果与使用方法见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新ISSUE-TF-06章节。

2026-10-20最新：15分钟合成只读试验已获ChatGPT真实目录/中文读取/ENOENT/恢复通过证据，requestId与服务审计对应；默认8分钟保留，新增显式15分钟试验参数，本轮针对性20/20、SDK7/7及静态检查通过。反馈处理时设备已重启，缺少正常到期最终报告且发现私有残留，已按归属核验撤销/清理，owner外网确认无法访问。不能判定正常到期或受控重连通过；当前daemon/端口关闭，未部署生产/常驻。ISSUE-TF-06与后续优先级、完整证据统一见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新15分钟记录；下方“未有网页结果”等仅是历史阶段。

2026-10-20最新实网：外网只读模式已按owner两次明确请求执行两个独立窗口（472.8秒、462.4秒），均已按期关闭。真实临时unit/凭据撤销/旧新本机404/空规则/锁释放/端口与控制组/取址文件及fixture清理通过，原配置与网络保持。尚无本轮ChatGPT结果，审计没有发布后工具事件，独立外网关闭待反馈；不能算网页或公网MCP通过。板端Node仍ECONNRESET、curl退出35/28，未改网络/权限。没有部署生产或常驻；后续优先收取客户端结果，再安排明确的新窗口验证完整MCP和同域名重连。详细证据与优先级统一见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新章节；下方“仅本机/未公开”是此前阶段记录。

2026-10-20更新：owner批准的可选外网只读联调模式已本机实现/回归，默认自动模式不变。新模式不以板端health失败提前关闭，仍保留原期限、权限/归属检查与本机停止；600取址文件仅在新授权窗口内有效。本轮没有公开入口、部署生产或新网页测试；具体模式、结果字段及下一次实网步骤见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新章节。

2026-10-20第三次实网已关闭：owner独立外网关闭前看到health JSON、关闭后不可达；板端Node/curl初次失败，后续GET曾200，但公网MCP initialize仍ECONNRESET，未到工具调用/重连。120.5秒安全收尾，原服务/工作区/网络未改；不能把health当MCP成功。具体观察时间、启动器修正和后续外网客户端验收边界见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新记录。

2026-10-20后续开发：新增只读试验预检与三脚本版本溯源，私有短期启动器已适配验证后复用现有daemon。实际只读检查通过，不代表已新开公网或正式部署；原服务与工作区配置保持。完整ISSUE-TF-05开发/测试和新窗口条件见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)。

2026-10-20开发补充：活跃入口的Node/curl只读对照和试验实时阶段通知已实现，仅本机回归；无新公网窗口、无生产切换。下一次应在ingress-active后、closing前取得独立外网观察，规则存在/curl或浏览器成功都不替代SDK验证。TF-14重置来源仍未确认；具体命令与边界见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新章节。

对应 Windows 原版 LocalBridge 的“隧道自动重启 + 健康检查 + 多工作区 + 紧急停止”。Linux 版没有图形管理界面，用板上本机命令 `scripts/lb` 控制。MCP 没有对应管理专用工具；已授权宿主 Bash 仍具有服务账号的文件/命令权限，不能声称它无法调用本机命令。

## Stage 5–6当前状态（2026-10-19）

源码已实现受管Funnel，但本轮只做本机隔离验证，尚未部署。设备重启后原服务仍inactive；不因新命令存在就认为固定入口已经常驻。Stage4真实只读SDK/ChatGPT及公网关闭证据有效，属于此前试验控制器；新适配器仍需另行授权的真实公网/维护窗口验收。完整执行记录见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)。

Stage6-A新增`scripts/funnel-trial.cjs --help`和隔离集成测试，自动验证新适配器的合成只读SDK流程、单次CLI重连及撤销；只在明确确认值和阶段授权后运行`--run`。真实公开拟使用专用短期临时用户单元及控制组，避免独立Node被强杀后CLI遗留；不创建持久服务、不改原unit/linger。具体命令与关闭预案统一见迁移方案Stage6-A，不将本机模拟当成生产迁移验收。

2026-10-20更新：首次真实Stage6-A已运行并关闭，公网health成功、SDK失败，重连尚未到达，因此不能进入生产切换。已修正已退出CLI的旧探针竞态，并为验收器增加有界脱敏HTTP/SDK诊断、修正SSE固定5秒中断；普通请求和试验总期限仍有界。设备今早重启后没有恢复daemon或原服务。实际证据、限制及新的短期复测门槛见迁移方案最新记录；旧窗口不能用于再次启动。

同日第二次获准试验恢复了私有daemon，运行诊断版后123.1秒收尾：loopback通过，公网health在HTTP响应前ECONNRESET，未开始公网SDK/重连。关闭后空规则、端口关闭、控制组无进程、原服务仍inactive；daemon留在线但不公开。当前优先做活跃入口的独立外网与板端对照，不据板端失败直接认定全球不可达，也不把规则存在当实网成功。两次结果和区别统一见迁移方案。

## 组成

| 文件 | 作用 |
| --- | --- |
| `src/bridge.cjs` | 服务主程序：在 127.0.0.1:6793 同时服务所有已启用工作区；`--tunnel` 为Quick、`--named` 为固定域名命名隧道，`--funnel` 为专用私有Tailscale前台Funnel |
| `src/tunnel.cjs` | 隧道管理（移植自 Windows `tunnel.cjs`）：解析地址并等到注册记录，公网可用仍需实际请求确认；异常退出按 1/2/5/10/30 秒退避重启；每 15 秒自检公网 `/healthz`，自检失败只标记 degraded，**不会因此换地址** |
| `src/funnel.cjs` | 前台Funnel适配器；严格规则归属、固定域名重连、有界撤销核实；未部署 |
| `src/tailscale.cjs` | 共享私有socket和只读状态检查，不启动daemon或修改网络 |
| `scripts/lb` | 控制命令：生成并控制 systemd **用户**服务 `localbridge.service`（不需要 root） |
| `src/setup.cjs` | 新增 `add` / `list` / `remove`，`show-url` 可接隧道域名 |

## 命令

在项目目录执行（下面用 `scripts/lb`）：

| 命令 | 说明 |
| --- | --- |
| `scripts/lb init /绝对路径 名称` | 首次创建配置（可写、commands=true、shell=false 沙箱） |
| `scripts/lb add /绝对路径 名称` | 追加工作区（可写、沙箱命令；最多 24 个；同一目录不能重复） |
| `scripts/lb list` | 列出工作区 id / 启用 / 写入 / 命令 / 名称 / 路径（**不显示令牌**） |
| `scripts/lb qa-create [名称]` | 创建home下私有唯一QA目录和默认停用的沙箱工作区；不开放公网、不改业务工作区 |
| `scripts/lb qa-check ID` | 只接受停用QA；创建临时loopback实例，通过官方SDK验证文件/搜索/补丁/命令/Git/跨会话计划接续，并验证短作业轮询、原jobId续查、440字节UTF-8日志分页与不重放，清理本次子目录，不启用QA或重启线上 |
| `scripts/lb worker-check` | 独立worker本机原型验收：唯一临时配置/工程、私有Unix socket、控制器退出后接续；只清理本次内容，不接在线MCP/现有stop或panic/系统服务 |
| `scripts/lb remove ID` | 删除工作区（它的地址立即失效；最后一个只能 disable） |
| `scripts/lb set-write ID on\|off`、`set-commands ID on\|off`、`set-shell ID on\|off`、`enable ID`、`disable ID`、`rotate ID` | 同 `setup.cjs` |
| `scripts/lb start` | 仅本机启动（127.0.0.1:6793） |
| `scripts/lb start --public [小时]` | 同时开隧道：**所有已启用工作区**都可从公网访问，各用自己的令牌和权限（含 write/shell）。需要手动输入 `PUBLIC` 确认。公开时长 1–72 小时，默认12；新生成unit写入固定截止时间，自动故障重启不刷新期限；到时服务自动停止 |
| `scripts/lb start --named [小时]` | 命名隧道固定HTTPS，默认0=手动停止前持续公开；也可1–72小时。要求本机提供LB_PUBLIC_BASE/LB_NAMED_CONFIG/LB_TUNNEL_NAME，仍须输入PUBLIC；不会自动修改DNS或创建云端隧道 |
| `scripts/lb start --funnel [小时]` | **本机实现，尚未部署**；显式LB_TAILSCALE/LB_TAILSCALE_SOCKET，已有私有daemon Running且无既有规则；所有启用root仍须公网预检/PUBLIC。1–72小时，默认12，不接受0 |
| `scripts/lb funnel-check` | 只读检查专用daemon/socket、已遮蔽凭据位置、工作区不交叉和空规则；不创建锁或入口、不登录/安装/修改网络 |
| `scripts/lb named-check` | 离线检查命名隧道配置权限、位置与cloudflared ingress语法；不联网、不修改服务 |
| `scripts/lb maintenance` | 仅经loopback查询所有已启用工作区的作业；有活动作业退出1、无法确认退出2，无活动退出0；快照不代表已锁定维护窗口 |
| `scripts/lb restart [--public 小时 / --named 小时 / --funnel 小时]` | 先校验参数、检查作业和确认公开，再停止并重新启动；忙碌或无法确认则拒绝。无参数按原行为启动为local，切勿用于保留公网配置 |
| `scripts/lb status` | 服务 / 隧道状态 / 域名 / 地址是否变过 / 自检结果 / 公开截止时间（不含令牌）；服务 inactive 或状态 PID 不符时标注历史快照 |
| `scripts/lb url` | 输出完整地址（**含令牌**），只在私人终端执行；隧道重连换地址后会提示重新发送 |
| `scripts/lb stop` | 正常停止；Funnel撤销无法确认时告警并非零退出，不能用后端已停代替规则已撤销 |
| `scripts/lb panic` | **急停**：关隧道、断开所有会话、终止所有命令、停止服务，并检查端口已关闭。服务本来就没在运行时（例如公网期限已到、服务已自行停止），会显示上次的状态和停止时间 |
| `scripts/lb logs [N]` | 服务日志（程序不打印令牌；cloudflared 输出只留在内存，不落盘） |

## 设计要点与安全

- **传输**：scripts/lb 默认 HTTP/2；本机 LB_TUNNEL_PROTOCOL=http2|auto|quic 可覆盖。auto 启动宽限 180 秒，显式协议 90 秒。HTTP/2 仍需 TCP 7844，auto/QUIC 可能受 UDP 链路影响。
- **就绪与诊断**：start 只有公网自检 healthy 才报告可接入；未就绪返回非零；Cloudflare路径保留本地服务，Funnel在启动/归属无法确认时停止自己的后端并保留脱敏原因。status 显示配置/实际协议、重试次数和安全诊断；云端原始日志不落盘。Node 自检使用已有环境代理，保持 TLS 验证。实际排障与验证见 [公网恢复记录](TUNNEL_RECOVERY_2026-10-14.md)。
- **不开机自启**：生成的服务文件故意没有 `[Install]` 段，无法 `enable`；重启板子后需手动 `scripts/lb start`。
- **Linger**：没有 linger 时，用户的最后一个登录会话结束后，systemd 用户管理器会连同本服务一起停止。`scripts/lb start` 会提示当前 Linger 状态。是否执行 `loginctl enable-linger` 需要用户另行决定。
- `KillMode=control-group`：停止或急停时，systemd 会清掉服务控制组里的全部进程，包括用 `setsid` 脱离进程组的命令；`UMask=0077`，`NoNewPrivileges=yes`，`Restart=on-failure`（正常急停/到期为0，Funnel清理告警或后端停止失败为78并禁止自动重拉）。
- 公网模式前置检查（与 `public-session.sh` 相同）：运行时代码、依赖、node 必须在 HOME 下且不可被组或其他用户写；**每个已启用工作区根目录必须是 700**（板上 umask 为 0002，新建目录默认 775，需要先 `chmod 700 目录`）。
- 公网模式需要环境变量确认（由 `lb start --public` 在输入 PUBLIC 后写入服务文件），不能误开。
- 状态文件 `~/.local/state/localbridge-linux/bridge-status.json`（600）只含状态和隧道域名，不含令牌。
- 体验8新增私有命令结果归档（jobs目录，700/600、24小时、64MiB总量/8MiB每作业）；输出可能敏感，独立于仅元数据审计。分页/终态恢复见[命令文档](COMMANDS.md#4-私有结果归档与中段日志体验8)。这不改变stop/panic/公开到期，不提供命令跨服务重启保活。
- 审计新增事件：`tunnel.connected` / `tunnel.disconnected` / `tunnel.retry` / `tunnel.changed` / `tunnel.unhealthy`（首次和每 40 次记录一次）/ `bridge.panic` / `bridge.expired`。
- 命令脱逃修正：bash 退出后，若有后台进程仍占着输出管道，2 秒后强制结束该任务（输出末尾会注明），不再永久占用并发名额。
- `public-session.sh` 的短时只读试运行配置不能交给本服务（会被拒绝）；两者同时只能运行一个（端口相同）。

## 部署、更新与正式目录（v0.5.2 起）

- 正式目录：`~/mcp/LocalBridge-Linux-RK3588`（2026-09-29 用户决定；此前的试用目录是 `~/mcp/lb-stage-20260928/LocalBridge-Linux-RK3588`）。`scripts/lb start` 每次都按脚本所在目录重新生成服务文件，所以搬目录后只要从新目录启动一次即可。
- 从 Windows 更新文件（在 Windows 项目目录的 PowerShell 里执行）：远程路径写成相对家目录的 `mcp/…`，不要写 `~`（新版 scp 走 SFTP，老版本服务端不展开 `~`），例如 `scp src/desktop.cjs cat@板子IP:mcp/LocalBridge-Linux-RK3588/src/`。
- 板子的 umask 是 0002，scp 新建的文件是 664。**复制后必须执行** `chmod go-w 文件…`，否则公网前置检查会拒绝启动。然后检查：`find src scripts test docs -perm /022 -not -type l` 应该没有输出（`-not -type l` 用来排除符号链接，符号链接的权限位永远是 777）。
- 核对：`sha256sum 文件…`，前 8 位与助手给出的一致。然后 `scripts/lb stop`、`scripts/lb start`（先在本机验收），再 `npm test`。
- 急停后的检查 `node scripts/bridge-check.cjs after-panic`：服务状态为 `panic-stopped`（急停）或 `expired-stopped`（公网期限先到，服务已自行停止）都算通过；审计按**本次运行最近一条**停止事件核对（`bridge.panic` 或 `bridge.expired`，时间不早于本次启动时间），旧记录不再算数。

## 限制

- Quick Tunnel 只适合测试：地址随机、每次重连会变、无可用性保证、200 并发上限、部分安全软件会拦截 trycloudflare。长期使用采用命名隧道和固定域名。若额外叠加Cloudflare Access，必须先核验客户端是否能提供所需认证；不能假定只粘贴MCP地址的客户端能通过Access登录或自定义header校验。
- 尚未实现“每个会话在本机逐次确认”；这是公网开放写入或命令时的后续安全措施。
- commands 是命令总开关；shell=false 强制 bubblewrap，shell=true 直接宿主 Bash；沙箱缺失不自动降级，详见 `docs/COMMANDS.md`。

## 固定 HTTPS 与生命周期（2026-10-19）

### 已实现与默认边界

- `start --public`仍为Quick临时入口；`start --named`才选择固定HTTPS，不会因缺少命名配置而自动降级到随机地址。
- 命名模式复用同一workspace token和MCP路径，固定的是域名；token轮换仍会改变完整连接地址。服务重启仍会失去MCP会话，需客户端重新连接，但不必因隧道重连更换域名。
- 有期限模式仍到期停止整个服务并终止命令；新unit固定绝对截止时间，自动崩溃重启不续期。截止后以配置错误退出78，systemd不无限重拉；只有本机重新明确启动才创建新期限。
- 命名模式显式选择0小时则不设公开截止时间，持续到stop/panic/退出登录导致用户管理器停止/设备断电。仍需手动PUBLIC确认，不是部署后自动启用。
- 保留KillMode=control-group、Restart=on-failure、RestartPreventExitStatus=78，不把任意重启伪装为命令保活。正常stop/panic/期限结束不自动重拉。

### 域名与本机配置准备（尚未替用户执行）

前提：用户拥有Cloudflare托管域名及可用子域名、能在私人终端完成账号授权。不要把账户证书、TunnelSecret或token发到聊天中。本次尚未获具体域名/云端凭据，不创建DNS或云端资源。

本地管理流程按[Cloudflare创建指南](https://developers.cloudflare.com/tunnel/features/locally-managed-tunnels/create-local-tunnel/)执行：用已有cloudflared进行`tunnel login`、`tunnel create localbridge-rk3588`，记下UUID；创建DNS路由前确认域名归属以及不会覆盖已有服务，再执行`tunnel route dns UUID mcp.example.com`。浏览器登录需用户本人完成。不要另装cloudflared system service，避免与本项目隧道重复运行。

在私有目录建立配置（下面是模板，不是现成可用域名/UUID）：

```yaml
# ~/.config/localbridge-linux/named-tunnel.yml
# directory 700, file 600; UUID and hostname must be replaced locally.
tunnel: REPLACE_WITH_TUNNEL_UUID
credentials-file: /home/cat/.cloudflared/REPLACE_WITH_TUNNEL_UUID.json
ingress:
  - hostname: mcp.example.com
    service: http://127.0.0.1:6793
  - service: http_status:404
```

凭据目录`~/.cloudflared`须700、证书/凭据文件600；本轮已将该默认目录纳入sandbox遮蔽，不读取真实凭据做测试。配置和凭据都放在工作区外的上述私有目录，不放项目仓库、共享root或其他未遮蔽宿主位置。host模式仍可读取服务用户有权访问的宿主文件，不能宣称该模式对凭据隔离。配置不启用logfile、debug、metrics公网监听或其他额外ingress，不能关闭TLS校验。

配置规则与末尾404兜底见[Cloudflare配置指南](https://developers.cloudflare.com/tunnel/features/locally-managed-tunnels/configuration-file/)。正式切换前，在私人终端填入真实值：

```bash
export LB_PUBLIC_BASE=https://mcp.example.com
export LB_TUNNEL_NAME=REPLACE_WITH_TUNNEL_UUID
export LB_NAMED_CONFIG="$HOME/.config/localbridge-linux/named-tunnel.yml"
scripts/lb named-check
# 以下命令仅在维护窗口、确认公开范围后执行：
scripts/lb start --named 0
# 或有明确截止时间：scripts/lb start --named 24
scripts/lb status
scripts/lb url
```

named-check只校验文件权限/位置和ingress语法，不证明DNS、凭据有效、目标端口正确或公网可达；用cloudflared的`ingress rule https://mcp.example.com/healthz`离线核对首条规则，再在正式启动后做健康与真实MCP验证。启动仍要求所有启用root通过现有公网预检；不自动启用QA、不扩展权限。

unit会保存域名、配置路径、隧道ID、公开策略，自动重启可复用，无需交互登录；不将凭据内容写进unit。重新运行lb start/restart会重新生成unit，因此每次命名启动须使用上述环境和--named，不应直接执行无参数restart。status仅显示状态/公共域名，完整bearer URL仅由url在私人终端显示。

### 退出登录后的存活策略

推荐方案待用户明确选择：**手动公开、退出登录继续运行、设备重启后不自动公开**。本次检查Linger=no，未修改。获得授权后由用户或经授权的本机操作执行`loginctl enable-linger cat`；这会让用户管理器开机启动并在退出登录后保持，而本项目unit没有[Install]，不会因此自动启动LocalBridge。[systemd loginctl说明](https://www.freedesktop.org/software/systemd/man/257/loginctl.html)

启用后核对`loginctl show-user cat -p Linger --value`为yes，并在有第二个管理通道、无活动任务时验证退出原SSH会话仍可访问。无必要不要修改全局KillUserProcesses或logind。撤回linger会影响该用户其他后台服务，应另行确认，不在回退脚本中自动执行。

### 维护窗口和回退

1. 约定维护时间，暂停Agent提交新任务；记录当前jobId、PROJECT_PLAN、runtime/sourceId。
2. 执行`scripts/lb maintenance`，必须所有已启用workspace可查且activeJobs为空；返回非零则等待原作业结束或由用户另行决定。它是只读快照，不能保证检查后没有新请求，不声称零停机或排空锁已实现。
3. 备份原unit（私有600，不展示环境内容）及无机密的状态信息；保留原workspace配置/token。
4. 在同一终端保持命名环境变量，执行`scripts/lb restart --named 0`（或指定小时）。命令会再次检查作业并要求PUBLIC；拒绝/参数错误不会先停掉服务。维护期间客户端会断开，需重新连接。
5. 检查固定域名健康、私人终端url、实际connection_info/workspace_info及历史job读取，再恢复任务提交。不要仅凭cloudflared Registered或named-check声称公网验收通过。
6. 失败时保留诊断，不反复重启随机地址。用户决定回退后在无活动作业窗口恢复原unit或显式`restart --public N`；Quick回退会换地址，必须重新连接客户端。panic仍可立即终止所有作业和公开。

固定域名不保证网络永不掉线，也不保证运行中的命令跨MCP进程崩溃保活。现阶段可恢复确认结果和日志；未接入生产的独立worker仍需单独评审。命名重连固定地址由模拟cloudflared回归验证，本机维护检查由真实loopback调用验证；域名/DNS/TLS/退出登录存活须部署后单独记录结果。

## Tailscale Funnel候选路径（2026-10-19，未部署）

没有自有域名时可评估Tailscale提供的ts.net入口，官方要求和限制、逐阶段范围见[迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)。当前仅完成只读/本机准备；quick/named仍是生产bridge现有模式，不支持start --funnel。

- `scripts/lb tailscale-check`：只检查版本；用LB_TAILSCALE_SOCKET明确指定本机私有lab socket后，才读取daemon/Funnel状态。未安装/未登录/未知或已有规则时非零；不会自动安装、登录、开启或关闭共享。CLI原始输出含身份信息，不在结果中转发。
- `node scripts/funnel-probe.cjs`：只启动127.0.0.1:18793固定文本探针，5分钟关闭；不服务目录、不记请求日志、不执行tailscale。此命令本身不会开放公网；阶段2授权后才可与前台Funnel配合。测试只在随机loopback端口进行。
- 不要直接将Funnel指向6793或使用--bg。当前lb stop/panic不管理外部Funnel；探针退出不代表Funnel配置已撤销。未完成受管生命周期适配和验证前，不生产迁移。
- 默认建议的后续原型是用户目录静态二进制+独立userspace/state/socket，不先安装系统tailscaled或改默认DNS/路由；安装、浏览器登录、公开探针分别按方案范围执行。

### Stage 1本机实际状态（2026-10-19）

已按条件授权安装用户目录静态版1.104.1并运行独立userspace daemon，当前NeedsLogin，无Funnel配置，原服务不变。登录与状态检查命令在[迁移方案Stage1记录](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)；只用明确的私有socket，不切到默认daemon。tailscaled启动会将socket置666，本机已收紧600，每次重启都要复查。不要把预检退出2/TAILSCALE_LOGIN_REQUIRED当作安装失败，也不要为了通过预检开放目录权限。

### Stage 1登录后（2026-10-19）

私有daemon已Running/Online，无健康告警、Serve/Funnel配置为空，原MCP服务和可观测网络基线不变。Stage1完成；下一步最多10分钟固定文本公网探针仍待授权，不将“已登录”视为公开许可。1.104.1前台Funnel撤销需结束本次CLI并验证Foreground消失，不能只执行根级off便声称安全关闭；具体试验与清理预案见迁移方案最新章节。

### Stage 2固定文本公网试验（2026-10-19，已关闭）

真实Funnel HTTPS固定文本访问已通过（含owner独立外网确认），205秒后终止本次前台CLI、确认规则为空并关闭18793。板端新HTTPS请求已不再取得文本，owner独立外网无痕复查也回复无法访问，TF-03/TF-04通过。原MCP/Cloudflare未变；尚无MCP联调或生产适配。首次HTTPS失败/随后成功及性能样本、关闭限制见迁移方案当前记录。

### Stage 4独立只读MCP验收（2026-10-19，已关闭）

真实公网SDK及owner ChatGPT网页工具调用、中文读取、ENOENT后恢复通过；本机/公网停用对旧会话/新握手四项404后，规则清空/Foreground0、18794关闭，owner独立外网关闭复查通过。浏览器直接GET完整MCP地址的INITIALIZE_REQUIRED属于协议预期，不能当插件失败。试验后原服务仍inactive、私有daemon在线但没有Serve/Funnel，临时URL/配置/合成目录已移除。

以上为Stage4结束时的历史状态。当时lb不管理独立lab的外部CLI；后续Stage5已在源码中增加受管Funnel支持，见下一节，仍未部署、未改变线上unit/linger或无期限公开策略。

## Stage 5受管Funnel使用边界（本机实现，未部署）

Funnel与cloudflared是独立适配器，不能互换二进制参数。显式CLI必须是可信绝对路径，socket须canonical/owner-only、父目录700/socket600，且位于`~/.local/state/localbridge-linux`已被沙箱遮蔽的子树；与全部工作区不交叉。预检不能从socket推断daemon身份文件所在位置，部署时还须核验真实state文件也在该受保护子树中。daemon必须预先Running/Online，代码不安装/登录/up、不修改DNS/路由/SSH、不开--bg、不reset/down/off其他规则。新的daemon服务/linger仍待Stage6评审。

以下仅供**之后单独授权的维护窗口**使用，不是本轮已执行命令：

```bash
export LB_TAILSCALE=/home/cat/.local/opt/tailscale-1.104.1/tailscale
# 指定经评审、原身份已登录且Running的专用私有socket，例如原lab路径；不要切默认daemon。
export LB_TAILSCALE_SOCKET=/home/cat/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock
scripts/lb funnel-check
scripts/lb start --funnel 12
scripts/lb status
scripts/lb url  # 仅私人终端；含路径令牌
```

当前设备重启后的daemon不由本轮自动恢复，上述预检可能报告未就绪，这是阶段边界，不应通过放宽socket权限或改认证绕过。funnel-check成功也不是HTTPS或MCP公网验收。

- 普通start严格拒绝已有/未知Serve规则。restart当前已运行的Funnel则只读核实MainPID、boot/tick、归属锁、CLI子进程及精确Foreground/host/port；通过后仍需maintenance空闲快照和PUBLIC。停止后再次启动恢复严格空规则检查；拒绝/参数错误不先停原服务。
- 前台CLI异常退出且规则为空时退避重连，节点身份/域名变化则拒绝静默换地址。HTTPS健康失败只degraded，不反复重建入口；归属漂移或不能安全重连会停止自己的MCP并记录stopReason/tunnelFailure。
- stop/panic/期限到达并行发起自己的CLI撤销和后端/命令停止。默认10秒撤销核实；status的cleanup=verified才表示本次CLI退出且查到空规则，unknown/残留/超时为cleanup-warning。lb stop/panic对此返回非零；restart不会越过告警自动重新公开。历史状态仍不是当前全局路由的实时证明。
- 私有归属锁记录PID/bootId/启动tick、CLI及Foreground，不含token；存活归属不抢占，损坏/未知锁不盲删。旧controller与CLI均已死亡且规则为空时才回收；systemd保留KillMode=control-group，独立node调试的SIGKILL残留不能冒充控制组回收已验证。
- Funnel默认12小时，systemd自动重启仍按unit原绝对PUBLIC_UNTIL到期关闭整个服务和命令，不刷新期限；本机显式lb restart经过PUBLIC重新确认后生成新期限。0拒绝，退出登录保活/无期限公开未在本轮新增。相对启动/撤销预算使用单调时钟；不将结果归档恢复当作运行中命令保活。
