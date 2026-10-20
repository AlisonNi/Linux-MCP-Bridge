# LocalBridge 双 Agent 反馈复核与迭代记录

2026-10-20 Stage6-B：专用daemon/登录退出/公开期限/维护回退方案和两个未安装systemd示例已形成，隔离systemd语法验证通过；当前没有安装unit、启用linger、停止原daemon或新开公网。首轮受管方案建议手动启动、Restart=no，保持绝对公开期限，实际交接及退出登录验收须后续明确授权。详情见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)顶部Stage6-B章节。

2026-10-20 20:37更新：30分钟授权上限内已完成一次真实所属CLI中断（约1.9秒恢复），ChatGPT同一插件前后三项只读调用通过，runtime/source/文件版本内容与权限一致；入口提前关闭、12项本机收尾和阶段记录通过，owner独立外网已确认无法访问，本轮综合验收完成。原业务/QA/网络未改，未部署常驻/linger/生产；下一步评审Stage6-B运行与维护策略。完整证据及限制见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)顶部章节；下方重连未测等为历史记录。

2026-10-20晚间更新：20:00新15分钟窗口的ChatGPT基线通过，但人工反馈近截止，CLI未中断；20:15:01自然关闭及本机/外网收尾通过。为改进协调，owner仅授权本机增加30分钟选项，现已实现显式--external-readonly-30m，默认8/15及权限、绝对到期、20秒收尾保护保持；39/39针对性、最终CLI2/2和静态检查通过。没有30分钟实网/生产部署，重连仍待新授权窗口。完整结果、时限与后续方案见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新20:00/30分钟准备章节。

2026-10-20第二轮更新：ChatGPT重连前基线通过，但owner确认主动断电，受控CLI中断尚未执行；新阶段记录正确显示unfinished/previous-boot。过期配置、取址文件、旧锁及合成目录已按归属撤销清理，owner外网确认无法访问。当前daemon/入口关闭，owner明确“暂不开公网，稍后再测”，不自动重开；第一轮自然到期通过结论保留。源码未改，完整证据与后续窗口前提见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新第二轮章节。

2026-10-20最新实网：第一轮15分钟自然到期验收已通过，ChatGPT真实只读与审计对应、活跃外网health成功；15:17:02按原计划关闭，12项本机检查/五阶段记录/空规则/端口与控制组/凭据及目录清理通过，owner外网确认无法访问。期间没有手工停止/CLI中断/续期。初次ChatGPT连接失败后恢复、板端SDK高延迟/目录超时仍待定位；同域名受控重连未测，常驻/生产未实施。当前公网入口关闭，私有daemon保持运行；详细分层证据与下轮边界见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新自然到期记录。

2026-10-20后续本机开发：ISSUE-TF-06增加600权限、无token的同步阶段记录及`funnel-trial.cjs --inspect-journal`只读检查；可识别unfinished/旧boot，停止时写入延迟不阻塞撤销/关闭，不自动恢复入口或清理未知文件。新增真实子进程SIGKILL及生命周期边界测试，最终全量254/254（198.77秒）和静态检查通过；本轮未公开公网、启动daemon或改生产/业务/QA。真实按期撤销和同域名重连仍待单独窗口，完整结果与使用方法见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新ISSUE-TF-06章节。

2026-10-20最新：15分钟合成只读试验已获ChatGPT真实目录/中文读取/ENOENT/恢复通过证据，requestId与服务审计对应；默认8分钟保留，新增显式15分钟试验参数，本轮针对性20/20、SDK7/7及静态检查通过。反馈处理时设备已重启，缺少正常到期最终报告且发现私有残留，已按归属核验撤销/清理，owner外网确认无法访问。不能判定正常到期或受控重连通过；当前daemon/端口关闭，未部署生产/常驻。ISSUE-TF-06与后续优先级、完整证据统一见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新15分钟记录；下方“未有网页结果”等仅是历史阶段。

2026-10-20最新实网：外网只读模式已按owner两次明确请求执行两个独立窗口（472.8秒、462.4秒），均已按期关闭。真实临时unit/凭据撤销/旧新本机404/空规则/锁释放/端口与控制组/取址文件及fixture清理通过，原配置与网络保持。尚无本轮ChatGPT结果，审计没有发布后工具事件，独立外网关闭待反馈；不能算网页或公网MCP通过。板端Node仍ECONNRESET、curl退出35/28，未改网络/权限。没有部署生产或常驻；后续优先收取客户端结果，再安排明确的新窗口验证完整MCP和同域名重连。详细证据与优先级统一见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新章节；下方“仅本机/未公开”是此前阶段记录。

## 外网只读联调模式本机实现（2026-10-20）

owner已确认仅本机实现/回归。funnel-trial新增显式external-readonly与独立确认值，默认自动流程保持；本机预检/loopback失败不发布，板端公网health仅诊断，原截止/stop-panic/权限撤销/归属异常仍关闭。私有socket目录600取址文件，先关闭后端再核实晚写清除，路径替换不删未知对象；摘要限64条元数据且不自动归因为外网。外窗success/externalMcpVerified固定false，windowClosedCleanly仅表示本机安全收尾。私有控制器支持显式新模式并以双模式完整替身验证，未实际创建unit。针对性26/26（55.3秒）、全量243/243（189.0秒，失败/跳过0）及静态/diff检查通过。未开放公网、未动业务/QA/网络或生产；后续具体窗口/取址/关闭与证据边界集中在迁移方案最新章节。

## 独立只读SDK客户端与代理只读排查（2026-10-20，本机完成）

当前mihomo为rule模式，域名匹配候选指向配置策略、无直接主机名REJECT；仅关闭后只读快照，不能还原失败请求的实际出口/IP规则命中，未修改网络。新增mcp-readonly-check：私密stdin地址、合成只读scope保护、四个只读工具、七项流程/两会话、30秒总期限、限量脱敏诊断及本机/远端源码区分；不创建入口、不改权限，运行位置不自动认证。针对性7/7、全量233/233（135.3秒，失败/跳过0）；随后仅补客户端起止时间，最终针对性7/7复验及静态/diff检查通过，未重复全量。外网联调可选模式只形成评审方案，未改变原失败即关闭或新开公网；详细命令/ChatGPT提示词与边界集中在迁移方案最新章节。

## Stage6-A第三次实网对照（2026-10-20，已关闭）

获新单次10分钟授权后复用已核实私有daemon；首次复用控制器把Path当Popen取proc.pid，发布前退出，无unit/规则。修正后沿同一trial/原截止继续，总120.5秒收尾。真实unit8分钟/控制组/无重启，loopback八项通过。初次板端Node/curl均失败，后续health曾200，紧接公网initialize约607ms ECONNRESET；公网工具和受控重连未到达。owner确认关闭前独立外网看到health JSON、关闭后不再可达；答复到达时已关闭，随后核对实际观察时间，不伪称精确同步或外网MCP通过。

实际空规则/锁释放、端口关闭、单元inactive/MainPID0、控制组0进程、凭据停用及本机旧新404、fixture清除、网络/原配置及daemon身份保持。TF-14为间歇传输失败、来源待验证；不等同全球不可用。修正私有控制器跨分支PID引用并新增完整main替身回归，服务/诊断三脚本未改，原226/226未重跑。实际证据、失败/收尾、观察时间和后续外网MCP验收评审集中在迁移方案第三次记录。

## ISSUE-TF-05：短期启动器复用与试验溯源（2026-10-20，本机完成）

新增只读funnel-trial-check，以当前boot/PID启动标记/UID/真实可执行文件/精确私有userspace参数核验已有daemon，再查私有state、空规则/锁、网络偏好、期望节点和能力；实际只读预检已通过。新判断最初漏认1.104.1的能力短名funnel，已按实际字段兼容并补回归，未改账号策略。验收报告及私有控制器现在核对三脚本hash，已有实例验证后复用，未知拒绝；缺少新窗口确认或外网观察者就绪则不执行。控制器仅语法/拒绝路径/替身分支检查，未启动新的unit或公开。针对性16/16（34.0秒）、全量226/226（161.0秒，失败/跳过0）及静态/diff检查通过。TF-14网络根因仍未确认，具体边界与命令集中在迁移方案ISSUE-TF-05章节。

## TF-14对照工具开发（2026-10-20，本机完成）

新增只读funnel-health-check，在原试验的活跃入口阶段并行取Node/curl健康样本；验收器新增同trialId的实时阶段通知，便于owner在closing之前提供独立外网观察。未改变SDK门槛、TLS/权限/原期限或失败收尾，不重新公开。针对性14/14（34.8秒）、全量219/219（145.3秒，失败/跳过0）及静态/diff检查通过。根因仍未知，常驻/linger/生产切换未实施；具体操作、证据分类和下一次窗口前置条件集中在Tailscale迁移方案最新TF-14章节。

## Stage6-A第二次实网诊断结果（2026-10-20）

新获准10分钟窗口运行诊断版真实CLI/HTTPS，trial e5c328db-9231-49b3-b9c4-99bc6161443a在123.1秒安全收尾。实际脚本hash与已回归版一致；原身份、规则/网络偏好和临时控制组核验通过。loopback SDK八项通过，公网health未通过，trace为HTTP响应头之前的ECONNRESET。没有进入公网SDK和CLI重连，不将该结果当SDK兼容性失败或公网MCP成功。

关闭确认：凭据停用/本机旧新404、空规则/锁释放、端口关闭、单元inactive/MainPID0、控制组0进程、自己的合成目录删除、原配置/unit及网络摘要不变。私有daemon保留在线且无公开规则；原服务和QA保持停用。关闭后同环境Node/curl/Python对普通HTTPS均200、对已关闭Funnel均失败，只能说明通用出口可用，不能证明活跃入口故障来源。没有新代码改动、没有重复213项本机测试或重开公网，diff检查通过。

新增TF-14跟踪板端公网访问路径，标为部分确认/来源待验证。下一步已改为活跃规则下的独立外网与板端双侧对照，再按结果处理网络或入口；旧“health已通过”的首次记录不覆盖这次差异。完整边界/证据和新的短期窗口条件见迁移方案最新章节。

## Stage6-A真实失败复核与安全诊断（2026-10-20）

owner批准后真实运行短期临时单元/新适配器；首次launcher环境块被旧systemd拒绝（未公开），修正为显式NAME=VALUE后仍沿同一原截止。实际原身份、空规则、网络偏好、8分钟控制组边界均核实。loopback SDK所有步骤、公网health通过；公网SDK在发现结果前失败，受控CLI重连尚未执行。缺少请求细分，不能武断认定为Funnel/SDK/超时原因。

实际105.4秒内提前关闭，独立凭据停用/本机旧新404、规则为空、18794关闭、单元退出、自己的合成目录清除、原配置/unit和网络摘要一致；没有公网MCP或公网撤销404通过证据。保留私有stage6-43727532-974c-40a9-a657-a215d48af139结果及初次未启动记录。今早设备另行重启，当前daemon未运行、旧owner不匹配本boot，未自动恢复或操作旧PID。

新增TF-11：旧健康探针不能把已退出的自己的CLI正常撤销判为漂移，修复前精确mock可复现，修复后Funnel18/18通过；存活CLI的缺失/外来规则仍拒绝。TF-12：验收脚本对后台GET SSE的5秒body超时已修正为transport/总期限；普通HTTP/RPC保持5秒。TF-13：补分阶段、限量、白名单HTTP/SDK诊断和502初始化失败回归，严格不保存URL/token/会话值/正文/异常文本。TF-12属确认缺陷，但首次失败根因仍待新实网证据，不把本机修复当公网通过。首组25/25；最终全量213/213（137.4秒，失败/跳过0，含Funnel18和验收器8项）、npm run check和git diff --check通过。当前没有再公开。细节、日志/命令及后续一次短期试验条件统一见迁移方案最新章节。

## Stage6-A验收脚本本机开发（2026-10-19，真实公开待确认）

新增scripts/funnel-trial.cjs，使用新Funnel与现有短期只读配置/服务及官方SDK形成可重复验收：合成目录/空Skills、原TTL、单次自己CLI中断后同域名重连、领域错误恢复、凭据停用后各会话404、规则与后端独立清理状态、脱敏JSON。没有放宽runBridge对试验配置的拒绝或增加远程授权/MCP工具。新增test/funnel-trial.test.cjs最终5/5本机集成通过（16.0秒），真实路径预检/HTTP/SDK配模拟CLI及回环出口，明确不是公网证据。全量208/208（136.5秒，失败/跳过0）；随后仅CLI复用bridge的环境代理设置与对应脱敏断言，最终5/5已重跑，没有再次重复全量。npm run check/git diff --check通过；日志与命令统一见迁移方案Stage6-A。

独立真实预检发现Stage5新src/funnel.cjs、src/tailscale.cjs为664而无法公开，已仅收紧这两个新增文件为644，未改预检/系统或业务目录。新脚本白名单错误码保留PUBLIC_*前缀和阶段，避免把权限拒绝隐藏成通用连接错误。部署前方案已具体到原私有daemon恢复、8分钟临时用户单元/控制组、18794合成只读服务、最多10分钟总窗口及提前关闭检查，集中在迁移方案最新Stage6-A章节；尚未启动真实daemon/临时单元、未开公网/改原服务或linger。

## Stage5受管Funnel本机实现（2026-10-19，未部署）

owner明确授权本机开发/隔离回归，继续指令沿用此范围。实现独立src/funnel.cjs、共享src/tailscale.cjs及只读funnel-check，bridge/lb增加显式funnel模式、原deadline、并行停止后端与有界撤销核实；清理未知保留warning，stop/panic非零、restart不越过。凭据固定在既有遮蔽state树，归属锁含PID/boot/tick/CLI/Foreground，存活不抢占，失效仅空规则且无活进程时回收，不杀历史PID或reset共享。普通健康失败不换地址，归属漂移/启动异常停止自己的后端并保存原因；已有Quick/Named路径及MCP认证/工具/体验9不变。

核查修正正常restart误拒自身规则：只读验证当前服务/锁/Foreground后才允许进入maintenance/PUBLIC，重启后的首次publish仍需空配置；Funnel预检后复核绝对deadline，截止后不开监听。新增适配器、真实fake-CLI子进程、临时HTTP/sandbox sleep命令急停、期限/漂移/未知清理、CLI及兼容回归。设备重启后重做验证并将日志保存在私有持久development-checks目录。

最终适配器/CLI针对性24/24（27.1秒）；全量203/203（129.1秒，失败/跳过0），`npm run check`及`git diff --check`通过。首次全量200/203，3个旧拒绝权限fixture在umask077下的755变700而不再“不安全”，已显式chmod仅自身临时fixture，相关14/14通过，未改安全实现。一次后续全量202/203暴露panic测试等待2秒短于原SIGKILL宽限3秒；改用可控查询门闩，验证查询阻塞期间已开始终止且实际作业结束，再放行清理，未改生产宽限。最终全量也覆盖归属boot/tick缺字段时拒绝受管重启。

测试命令和逐层证据统一记录在迁移方案Stage5章节；最终日志为私有development-checks/stage5-full-final.log，早期失败日志保留以便复查。真实已安装Tailscale/公网/生产unit/linger/业务/QA均未操作；Stage4公网证据不冒称新适配器验收。只读收尾核对原服务inactive/MainPID0、6793/18793/18794无监听、2个启用工作区及QA停用状态不变。详细实现、限制和Stage6门槛集中在迁移方案最新章节。


## Stage4真实HTTPS SDK/ChatGPT只读联调与关闭完成（2026-10-19）

用户按20分钟具体范围回复继续，复用原私有身份恢复userspace daemon，原MCP仍inactive；未动业务/QA/unit/网络/SSH/linger。首次公网SDK未成功且15.4秒安全收尾；第二次沿最初绝对截止，早期SSLEOFError后health200，真实HTTPS SDK发现12工具/读回/错误与写入拒绝/空Skills/独立会话重连通过。没有放宽TLS或无限重试。

owner添加ChatGPT自定义插件并实际通过connection_info/workspace_info/list_directory、中文emoji读回、missing.txt领域错误后再读恢复、unicode.txt前5行；全部权限关闭。请求c4c96dc8-281b-4797-a48a-7b16dcc31a93已匹配本次服务read_file requested/error审计。外层INVALID_ARGUMENT仍有，领域ENOENT和恢复有效，LB-003继续观察。INITIALIZE_REQUIRED已明确是直接浏览器GET的预期行为，非插件失败；补说明及GET400/无效tokenGET404回归。

网页完成后提前撤销：本机/公网旧会话和新initialize四项404，结束自己的CLI后配置为空/Foreground0，关闭18794并清除合成目录/凭据/取址文件。第二trial843.5秒，整体未超首次20分钟期限。板端新HTTPS取不到health，owner独立外网也确认无法访问/不再返回JSON；私有daemon保留在线且无公开规则，原服务仍inactive，网络基线匹配。最终证据聚合在私有trial/final-result.json。

本轮自动化13/13、npm run check/diff通过；自动化、本机start预检、真正公网SDK、owner网页及外部关闭证据分开记录。没跑历史181全量、没测本轮Arena/命令保活或公网自然TTL/轮换。Stage5源码级受管Funnel/stop-panic设计已准备，进程和停止语义修改按原要求另行评审，不因试验通过自动部署。详细覆盖TF-05～10及设计集中在迁移方案。


## Stage3本机只读MCP准备与设备重启后状态（2026-10-19）

owner独立外网确认Stage2关闭（无法访问），TF-03/04通过。之后设备已重新开机：原服务inactive、6793/18793/18794无监听；私有daemon旧boot记录、残留socket状态不可用。未操作旧PID、恢复生产或开启Funnel；历史PID/健康状态只描述试验时刻。

新增test/public.test.cjs官方SDK只读流程：发现12工具后验证中文读取、错误Schema/领域码/requestId、写入/命令拒绝、重连读取与停用后新旧会话拒绝、令牌不入审计。针对public/tailscale-preparation共13/13；另用真正start/路径预检启动18794，验证空全局Skills及实际等待短TTL到期后原会话404，清理完成。首次测试目录祖先775被预检拒绝，改用/home/cat/mcp下700临时目录，不改宿主权限。未知工具测试先前误预期JSON-RPC error，按既有isError+TOOL_NOT_FOUND纠正断言，未改变服务。

本轮npm run check/git diff --check通过；代码仅新增回归，未重跑历史181全量。完整Stage4待授权20分钟只读公网边界和网页提示词集中在迁移方案，不公开业务/QA或默认全局Skills；生产生命周期和linger尚未实施。


## Tailscale Stage2真实公网与关闭验证（2026-10-19）

owner启用Funnel能力后重试，trial-7d25ff9c-59eb-4205-af67-5ec5f29f68b3实际建立前台HTTPS443→本机固定文本18793，无MCP/文件工具。公网DNS解析成功，证书验证开启的GET内容SHA匹配、HEAD200/空正文、未知路径404、POST405；owner独立外网看到匹配probeId。首次两次HTTPS为URLError，后续成功，原因未捕获不武断归因；请求约2.3–2.8秒样本，不代表长期性能。web抓取工具仍不可访问，记录为工具限制，未将板端调用伪装独立外网。

总205秒后只结束自己的前台CLI，验证Serve/Funnel为空，再关闭探针；18793关闭，板端新HTTPS连接不能取回文本。owner以独立外网无痕复查回复“显示无法访问该网站”，人工外部关闭验证通过；TF-03/TF-04完成。原MCP PID6593、Cloudflare running/healthy、可观测路由/DNS基线不变。没有生产代码更改/重复单测，没有变更原QA、unit、认证或令牌。完整证据及限制集中在迁移方案最新Stage2记录。

后续仅为拟议独立只读MCP联调；公开前需具体授权，不直接接6793，不把探针成功当生产生命周期迁移完成。


## Tailscale Stage2已授权首次试验（2026-10-19）

私有daemon无既有配置/18793空闲后，启动固定文本Node探针，本机SHA核对通过。前台Funnel仅指向18793，发现tailnet能力未启用，未自动批准策略。立即关闭本次CLI、确认无配置、再关闭探针；实际4.7秒，无新公网入口，原MCP PID6593及Cloudflare未改。试验元数据在私有trial-ff4d1ea0-bc3d-409a-9a49-a420b86e0678，管理链接未写入文档或聊天。

等待owner在私人终端打开CLI所给管理链接、核对范围并批准；本次Stage2授权仍有效，完成后可继续同范围试验。当前本机探针通过，真实公网/DNS/TLS/公开后撤销未验证。本轮无生产代码变化、未重复无关单测；具体交接集中在迁移方案Stage2实际章节。


## Tailscale Stage 1登录后只读验收（2026-10-19）

owner完成私人终端登录，私有socket实际检查Running/Online、健康告警0、Serve/Funnel为空；CorpDNS/RouteAll/RunSSH均false，无出口节点或广告路由。原可观测路由/DNS基线不变，规则查询仍不可用；daemon身份匹配、socket600；原MCP PID6593保持active，维护查询两个workspace可用。未申请HTTPS证书、变更Funnel能力、开公网或动原Cloudflare。无代码修改，仅实际验收与文档更新，diff检查通过，不重复无关测试。

Stage1完成，Stage2仍待单独授权。已按1.104.1官方源码修正清理预案：前台watch/Foreground须结束本次CLI并验证消失，根级off不能代替前台会话撤销；不重置共享配置。完整方案与实际数据集中在迁移方案最新章节。


## Tailscale Stage 1实机隔离试运行（2026-10-19）

用户条件授权后完成官方1.104.1 ARM64静态安装（SHA256匹配，约69.1MiB、不留归档）及私有userspace daemon启动，未改apt/系统服务/路由/DNS/原MCP。当前NeedsLogin，无Funnel配置；原服务PID6593保持active。可观测路由与DNS摘要不变，ip rule查询启动前即不可用，不能冒称该项全面通过。完整资源、启动身份、登录及回退边界集中在迁移方案Stage1实际记录，不读/输出真实身份文件或日志。

实机发现并修复预检版本字段兼容缺口（官方majorMinorPatch/short而非mock shortVersion）；新增NeedsLogin/NeedsMachineAuth操作提示与脱敏回归。另将daemon新建私有socket从666收紧到600，保持检查严格。针对性8/8通过；本轮未重复历史181全量，npm run check和git diff --check通过。下一步本人私人终端登录后继续只读验证，Stage2仍未授权；没有以此原型替换生产或开启公网。


## Tailscale Funnel迁移方案复核与准备（2026-10-19）

用户要求评审免购买域名方案，完整核查与阶段边界集中在[方案最新复核章节](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)，不重复另建报告。结论为候选可行，userspace+Funnel实机兼容、DNS/TLS和生命周期尚未验收。纠正Cloudflare Tunnel本身必须付费、OAuth必须先重写、固定域名等于永久地址/可用性的误解；保留生产公开策略待选。

当前HEAD33fec0dd0ae6，分支codex/tailscale-funnel-readiness。Stage0真实loopback维护检查两个workspace无活动作业，正式服务PID6593不变，Linger=no，未安装Tailscale或开Funnel。新增只读脱敏scripts/tailscale-check.cjs（CLI入口lb tailscale-check）及固定文本/自动关闭的scripts/funnel-probe.cjs，不接生产隧道控制。前者只检查明确的私有socket，识别Foreground/未知状态；后者不读取目录、不回显URL、不记access日志。

test/tailscale-preparation.test.cjs针对性6/6；全量181/181（fail=0/skipped=0，约101秒），check/diff通过。CLI状态解析用mock，探针只在随机loopback端口测试，不等于真实Tailscale部署。候选下一步是明确授权后的Stage1私有静态版/userspace daemon，保留持久身份，私人终端登录；公网探针及生产适配另行决定。未修改MCP工具接口、认证、工作区权限、线上unit或路由。


## 固定入口与生命周期专项（2026-10-19）

用户将公网稳定性提升为当前任务，覆盖此前最低优先级安排。独立核查：Named底层已有初步实现但lb CLI未接通；运行unit=static/MainPID6593、Linger=no；未配置Cloudflare私有目录，不假定有域名/凭据。未启停运行实例，业务/QA权限未改变。

### 确认问题及修改

| 问题 | 根因与修改 | 验证边界 |
|---|---|---|
| Quick重连可能换域名 | CLI新增--named配置路径和固定HTTPS base/name，保留已有底层重连；Named固定域名不受Quick输出影响。 | fake cloudflared崩溃/重连验证同域名且addressChanged=false；DNS与真实Named未验收。 |
| 自动重启刷新公开时长 | 原桥接每次以Date.now()+hours产生新期限。unit新增绝对PUBLIC_UNTIL；runBridge启动验证有效/未过期，按原deadline停服；expired退出78不自动拉起。 | 纯函数模拟同deadline先后重启、到期拒绝、Quick不能0、Named显式0，以及原真实临时HTTP到期停止回归。CLI unit验证固定时间。 |
| 维护容易误杀作业 | 原restart先stop再验证参数。新增只读本机maintenance，跨所有启用workspace查作业；忙碌/未知拒绝，先参数校验和公开确认再stop。 | 实际临时MCP中检查运行作业、结束后空闲、不提交新命令/泄露输出，计数仅一次；非法restart参数不停止fake服务。无排空锁，检查后新请求仍需维护纪律。 |
| 退出登录存活 | Linger=no，用户管理器可能随末个会话退出。 | 准备策略与检查说明，待用户明确同意；未执行enable-linger、不改变boot默认、不改logind。 |
| 新增云端凭据 | 默认~/.cloudflared原未在mask列表。 | 加入现有sandbox遮蔽，真实bwrap+假home凭据测试证明不可读；host模式不提供此隔离。凭据必须留私有默认目录或现有LocalBridge隐藏目录。 |

主要文件：src/bridge.cjs、scripts/lb、scripts/named-check.cjs、scripts/maintenance-check.cjs、src/jobs.cjs、package.json，新增test/lifecycle.test.cjs并扩充CLI/Named/sandbox测试；docs/BRIDGE_SERVICE.md给出配置模板、生命周期、窗口和回退。协议工具名称/数量/权限不变，体验9；新管理脚本不是远程授权工具。

Named公开仍需要原PUBLIC opt-in/全启用workspace公网预检，start --named默认0=手动停止前公开，只有显式本机命令可选；本次仅准备实现和隔离验证，**没有改变在线公开期限或当前unit**。用户尚未选择长期策略，不能把代码支持视为授权已部署。

### 测试及落地状态

- 资源预检load0.33/0.84/1.00、available6679MiB、根盘13GiB；nice10文件串行。
- 针对性30/30通过（life/bridge/lb-startup/tunnel/sandbox），约25秒。新CLI覆盖Named默认0/路径空格与百分号unit转义、定时unit绝对deadline、非法restart不停止；Named重连使用fake子进程，不能当真实云端验证。
- `scripts/lb maintenance`实际在线loopback只读通过：checkedWorkspaces=2、activeJobs=[]、runtime=50aaaa43…；只调用connection_info/list_commands，不运行Shell、不重启服务。快照后可能有新作业，不据此自动切换。
- 最终全量175/175通过（fail=0/skipped=0），约110秒；npm run check和git diff --check通过。临时日志/tmp/localbridge-lifecycle-target2.log、/tmp/localbridge-lifecycle-full.log、/tmp/localbridge-lifecycle-check.log。

复现：`nice -n 10 node --test --test-concurrency=1 test/lifecycle.test.cjs test/bridge.test.cjs test/lb-startup.test.cjs test/tunnel.test.cjs test/sandbox.test.cjs`、`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`、`npm run check`、`git diff --check`。

尚需用户域名/命名隧道信息及持续公开/linger策略选择，然后准备私有配置和具体维护窗口。正式DNS/TLS/HTTPS、长期运行/退出登录和真实重连均未验收；不能宣称此问题已经在线解决。参见服务文档的官方Cloudflare和systemd参考链接。命令跨服务崩溃保活仍属于未部署worker范围。


## 两次补测复核完成 / 状态语义完善（2026-10-19）

完整读取同一MCP_TEST_REPORT.md新增第10、11节，保留用户原报告。网页补测连接器标为Mcp-test4，此处记录用户报告证据，不宣称本次Codex执行了网页调用。

### 已核实与限制

- 第10节：job a594fd10-e950-435d-90df-12bc0b20c7d4初次completed=false、success=false、exitCode=null，随后同job完成exit0；4页440字节UTF-8日志准确复原，count=x。
- 第11节：新对话同runtime 50aaaa43…复读该job和分页，count SHA不变；还在该runtime读取原runtime c61021d8…的3个已完成job，historyRecovered=true。跨实例已完成结果恢复提升为有网页报告证据；运行中作业跨重启保活/受控重启因果过程仍未测。保留24小时/容量淘汰限制，不作永久可读承诺。
- 本机只读检查原poll_utf8.py确为追加一次x/sleep2/打印40行；count字节=1且SHA=2d711642…a4881。审计该job有command.started和command.finished(exit_0)，workspace ID仍ce8b；报告8ce8转录差异沿用此前结论。计数/审计与报告一致，不能仅靠审计推断每页返回内容，分页正确性还依赖网页记录与已有自动化覆盖。
- 报告没有新服务端失败反例；外层INVALID_ARGUMENT仍是观察项，没有为之弱化错误或Schema控制。

### 本轮实际修改

1. src/tool-schemas.cjs为completed/success/nextPollAfterMs/sourceRuntimeInstanceId补描述，明确先看completed，pending并非失败，来源runtime不是恢复进程。没有新增字段、改变类型/值或成功判定。
2. src/agent.cjs明确状态解释与身份比较，防止Agent把pending当失败重提命令，或把historyRecovered当进程续跑。体验版本仍9；部署后的工具元数据可刷新，但本次不操作服务部署。
3. scripts/qa-check.cjs增强已有真实SDK多调用验收：检查pending的success=false/exitCode=null，完成success=true，换会话后historyRecovered=false且sourceRuntime身份不变。
4. test/job-history-mcp.test.cjs增强真实临时HTTP归档恢复场景：失败结果completed=true/success=false/historyRecovered=true，来源runtime不同于当前；原计数器验证不重放继续保留。

### 验证与后续

资源预检load1.46/1.32/1.15、available6647MiB、根盘13GiB。nice10按测试文件串行；`nice -n 10 node --test --test-concurrency=1 test/setup.test.cjs test/chatgpt-contract.test.cjs test/job-history-mcp.test.cjs` **12/12通过（fail=0/skipped=0）**，约9.3秒；npm run check与git diff --check通过。测试仅本机临时SDK/HTTP/bwrap及归档，未启停真实服务、启用QA或重跑用户job。上一轮169/169为全量历史基线，本轮修改是元数据/指引及验收断言，运行针对性回归，没有将历史全量冒称本轮新结果。临时日志/tmp/localbridge-r9-status-target.log、/tmp/localbridge-r9-status-check.log。

下一步转向用户指定真实工程中的一个小型日常任务；停止重复已通过的合成补测。保留LB-003领域错误包装证据，按实际阻塞修复；生产worker/严格隔离先评审，公网入口与生命周期仍最低。真实项目具体目标尚未给出，本轮不代替用户选择需求或扩大业务写入范围。


## ChatGPT体验9真实报告复核与验收补齐（2026-10-19）

输入：用户授权读取的`/home/cat/Projs/yolo/.localbridge-tasks/mcp-test3-r9-20261018-2014-c61021d8/MCP_TEST_REPORT.md`（含第9节独立对话补记）。不修改原报告、测试工程或服务配置。“R9”在此为报告名称/体验9，不另造R8/R9发布轮次。

### 独立复核结论

| 跟踪项 | 核实与证据 | 处理 |
|---|---|---|
| LB-002 / 跨工具开发 | 报告记录独立文件编辑、测试exit1→定位/预览/修复→exit0、专用Git复查、计划保存；已有真实bwrap+SDK回归与之吻合。第9节在新对话取回同root文件和3个原job，不重提命令。 | 工作区共享与同runtime跨对话恢复不再列作当前阻塞。未测试服务重启不等于归档失效或作业保活已交付；日常直接复用授权真实项目。 |
| LB-003 / 外层错误 | 原始领域JSON、恢复提示和requestId均可从异常文本获得，模型全部正确恢复且保留模拟用户注释。服务tools/list同时声明成功/错误；SDK发现后领域错误回归通过。 | 网页外层INVALID_ARGUMENT仍是实际体验不足，具体适配层未证实；不声称已修复或纯属某平台，也不牺牲isError来绕过包装。没有新增服务端Bug反例。 |
| 参数预检 | 错误dryrun被客户端Schema拒绝，报告未获得requestId；源码服务端safeParse拒绝会生成requestId并审计，可能根本没收到这次请求。 | 解释客户端预检和服务错误的区别；不对未到服务的请求伪造审计/ID。缺requestId不足以认定服务异常。 |
| Python缓存 | python3普通导入生成__pycache__，不属于MCP错误。 | 小测试建议python3 -B；不删除现有测试样本，不改业务.gitignore。 |
| 身份转录 | 之前只读审计定位报告4个requestId（ENOENT、STALE_FILE、PATCH_CONFLICT、JOB_NOT_FOUND）均有requested/error；日志workspace ID为4f00f31e-ce8b-4a0b-abb8-24da38f8d240，报告写8ce8。 | 记录转录差异，不据此宣称工作区路由错乱。审计只有有界白名单元信息，不能单独证明客户端展示内容。 |

### 本轮实际开发

- `scripts/qa-check.cjs`：复用现有默认停用QA和临时配置/loopback实例，不新增正式工作区。新增标准库小脚本，写一次计数标记、sleep1秒后输出40行“归档😀”（440字节）；waitMs=0先确认未完成，结束原会话再建立新会话，list/get原jobId并有界轮询。
- 完成后每页logBytes=127按nextOffset读取归档，核对UTF-8完整拼接、字节偏移前进、hasMore结束、truncated=false和总字节一致；最多8页，计数标记必须仅为x，证明没有重提命令。全部Python均-B，检查不生成__pycache__。
- `test/setup.test.cjs`：集成测试要求新的验收项目及多次get_command_output；继续验证正式配置字节不变、QA根内容不变和只清理自己的临时子目录。
- `src/agent.cjs`：增加客户端可提前校验参数、无服务requestId时如何解读，以及小Python验证使用-B的说明。无新工具、Schema变更或权限放宽；体验9保持，源码摘要可区分指引变更。
- `docs/CHATGPT_ARENA_MCP.md`：补充小规模网页复测与缓存建议。没有为了测试启停真实服务、启用QA、删除用户产物或接入worker。

### 验证记录

2026-10-18针对性官方SDK/QA测试8/8通过；随后全量启动但未在中断前收尾。2026-10-19续作时临时日志已不存在，不能推断该次全量通过，重新运行。预检load0.79/0.35/0.13、available6893MiB、根盘13GiB，未发现遗留测试或src/server.cjs进程；nice10按测试文件串行，不做压力测试。

2026-10-19最终全量**169/169（fail=0/skipped=0）**，约98秒，包含本机QA新增轮询/分页/不重放场景；npm run check与git diff --check通过。没有新增工具或弱化安全机制，未见自动化回归退化。全量日志/tmp/localbridge-r9-followup-full.log，语法日志/tmp/localbridge-r9-followup-check.log；临时日志可能被清理，不作为唯一永久证据。上述网页通过来自用户报告，本次执行是本机SDK/HTTP+bwrap及子进程验证，没有冒充新公网/ChatGPT实测。复现命令：

```bash
nice -n 10 node --test --test-concurrency=1 test/setup.test.cjs test/chatgpt-contract.test.cjs
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
npm run check
git diff --check
```

### 下一轮只补缺失场景

网页在既有明确授权测试子目录补短作业waitMs=0/原jobId轮询、小型中文emoji归档分页；必要时换对话查询作业，不为此重启服务。区分“运行中换MCP会话”的本机集成验证与真正ChatGPT跨对话调用。真实项目日常任务依照用户单独指定路径、修改范围和已有验证命令执行；不再为了重复验收复制工程或增加存储管理功能。


## R7：ChatGPT专项优化 / R6报告复核（2026-10-18）

主要客户端调整为ChatGPT网页Chat自定义MCP，继续兼容标准MCP/Codex及既有Python客户端，不为Arena维护不同协议。完整阅读docs/LocalBridge-MCP-Agent-R6-第六轮回归测试报告.md，不修改原报告。源码库、被管理的项目和测试环境分别处理。

### 复核与根因

| 项目 | 证据与结论 | 本轮处理 |
|---|---|---|
| LB-003（沿用C-LB-003/QA2-001） | **确认存在服务端输出契约缺口和客户端二次校验泛化机制**。旧tools/list声明只有成功输出，错误却带structuredContent.error。官方SDK1.27 Client.callTool在listTools缓存schema后，对任何存在structuredContent的结果校验，即使isError=true；原始响应里的ENOENT因此转换为-32602 InvalidParams。此前raw HTTP和Python未执行此校验，测试遗漏。 | 新增回归先准确失败，再修复公告schema：严格成功或完整错误二选一。保留原始领域码/isError，不伪装成功。SDK路径确认修复；ChatGPT内部是否相同代码路径仍无法从报告证明，刷新后的网页表现待验收。 |
| LB-002（沿用ENV-R4-01/QA2-004） | **配置/授权与临时目录策略组合造成的真实工作流阻塞；不是root内跨工具共享失效**。R6连接/home/cat/Projs/yolo但只准写/tmp；现有sandbox为每条命令私有/tmp，文件工具只认root相对路径。单Shell内成功不能证明增量开发；报告对此定界正确。 | 复用独立QA+原有workspace ID/token/root，实现真实SDK工具发现后的多调用闭环，明确共享root、cwd及授权规则，不开放全tmp/home、不写业务root。用户否决一任务一目录的新类型方案；日常使用明确授权的真实项目，安全测试使用小型临时隔离工作区；既有QA继续停用。 |
| R6-OBS-01 | 网页未测试重启是覆盖不足，不是归档Bug。旧自动化已覆盖同Node进程内新runtime以及配额/过期，但还缺真正服务进程退出/重启。 | 新增独立Node进程正常退出与受控崩溃恢复；已确认结果恢复、无终态JOB_INTERRUPTED、UTF-8分页、模拟过期、损坏记录忽略和计数器不重放。只操作本测试启动的临时服务/子进程，真实服务不启停。 |
| Git clean/diff、BOM、取消/超时、UTF-8归档 | 报告无新退化反例；这些能力与新增错误/schema行为一起保留回归。 | 不再重复修已解决逻辑，不取消限额或更改sandbox。 |
| R3-003偶发桥接异常 | R6未复现不等于根治；当前设备服务已急停，连接器不可用。 | 保留观察项，不能将本机SDK或HTTP测试称为真实ChatGPT网页端到端通过。 |

### 技术实现与兼容性

1. `src/tool-calls.cjs`经MCP公开request-handler API提供tools/list，使用安装SDK导出的Zod→JSON Schema转换器。输出根仍type=object并保留原成功properties，通过anyOf保留严格成功required集合、增加完整error分支；不是把所有成功字段改为可选。服务端仍用原成功Zod schema验证成功结果，畸形成功会返回isError=true/OUTPUT_VALIDATION_FAILED。接口升级需客户端刷新元数据。
2. `src/agent.cjs`的错误增加category：validation/filesystem/conflict/permission/git/job/storage/internal；code、message、recovery、retryable、actionMayHaveCompleted不变。参数错误与ENOENT/STALE_FILE/PATCH_CONFLICT/JOB_NOT_FOUND不合并。原content[0]文本保持；content[1]新增含requestId的错误JSON，结构化对象同样保留，供隐藏structuredContent的host读取。传输失败仍是没有工具结果，不能伪造为文件或参数错误。
3. `src/server.cjs`/`src/tool-schemas.cjs`：体验版本9，16个Coding工具。connection_info.errorContract明确工具失败、已执行命令非零退出和无响应的传输失败；workspace_info.developmentContext明确同一root、相对cwd、跨调用/会话文件持久性，以及“子目录不收紧Bash权限”。工具描述强化SHA冲突处理、预演/正式修改区分、同项目Git和原jobId轮询。权限只是技术能力，不能推断当前用户授权了业务root写入。
4. `scripts/qa-check.cjs`升级为官方SDK Client，先listTools缓存schema再调用，保证错误分支实际经客户端验证。所有编辑与执行都是独立MCP调用；CLI只编排，不在一个Shell里创建/修改/验证整个工程。一次Git初始化/基线提交是单独的环境准备步骤；其余代码编辑、测试、错误检查、Git查询、计划写入分别调用各工具。QA本身仍停用，仅唯一子目录由临时配置绑定给临时loopback实例，结束清理自己创建的内容，保留QA根及本机正式配置。

OpenAI官方工具结果指导要求structuredContent与声明outputSchema匹配，并区分content/structuredContent和隐藏_meta；本轮因此把错误也纳入声明，并将恢复信息放入模型可见内容，而不依赖_meta：[工具结果规范](https://developers.openai.com/plugins/reference#tool-results)。连接指南要求更新工具schema后刷新元数据并重新验收：[官方接入与刷新流程](https://developers.openai.com/plugins/deploy/connect-chatgpt#refresh-metadata)。这些指导不证明ChatGPT桥接内部实现，也不保证外层分类一定消失。

### 跨工具Vibe Coding实际验证

QA验收在独立workspace中依次通过SDK发起工具调用：

1. 文件工具创建BOM/CRLF样本与calc.py/test_calc.py/PROJECT_PLAN.md，验证读取、literal/regex搜索、补丁预览不落盘、正式补丁字节保真及旧SHA拒绝。
2. 单独命令建立临时Git基线；另一命令运行两个unittest，确认恰好1失败、1通过，没有导入/语法失败。
3. 关闭测试MCP会话，以另一个clientInfo建立新会话；list_commands找原失败jobId，get_command_output查看同一归档，不重提旧命令。
4. search_files定位a-b；read_file读最新SHA；apply_patch先预览并回读SHA不变，再正式改为a+b。
5. 新命令运行两个测试全部通过；专用git_status/ git_diff证实calc.py发生预期修改；以原文件版本更新PROJECT_PLAN，记录实际验证jobId。
6. 继续Git特殊文件名字面筛选及/tmp跨命令隔离检查。共享的是授权的workspace/root，不是全局/tmp；并不将单命令内开发等同于上述闭环。

### LB-002工作区决策（2026-10-18用户修订，覆盖此前待确认方案）

用户认为一任务一独立目录/ID/token的管理方案不符合板端存储与开发效率要求，明确不同意；撤销该开发计划。未新增任务分配模块、CLI、TTL、容量监测或清理机制，不将此前误点回答作为授权。

- **日常开发**：直接操作owner明确授权的真实项目工作区，不复制已有代码、模型、数据或构建产物。复用现有workspace ID/token/root；文件路径、命令cwd与Git path指向同一项目。任务进度可写在经授权的项目计划中，不要求每个任务独立目录。配置允许写入只是技术能力，每次任务仍须遵守用户指定的修改范围。
- **安全测试**：使用小型临时隔离工作区和必要样本，不复制真实工程。现有qa-check通过临时配置、loopback实例和唯一子目录完成多工具验证，结束仅清理自身创建的内容；不启用正式QA、不清理真实项目。测试失败后的残留先确认归属和运行状态，再处理，不能按目录名批量删除。
- **边界说明**：临时工作区限制测试写入范围；沿用现有sandbox的宿主只读视图，不宣称严格跨任务读取隔离或硬资源配额。真实项目使用同一root即可跨工具/会话接续，无需把所有开发压进单次Shell，也不使用每命令私有/tmp保存跨调用文件。

现有QA保持停用、业务配置和公网服务保持不变。下一步优先验证已有工具在明确授权的真实项目上的小范围开发与错误恢复；不先增加存储管理功能。真实项目路径及具体修改授权未确定前，不自行选业务工程实施写入。此次调整仅文档，不产生新的运行时测试结果；下方168/168为此前R7代码验证记录。

### 工作区方案修订后的本机执行（2026-10-18）

修改src/agent.cjs的初始化指引：日常在明确授权的真实项目原地开发，不要求项目副本或新任务目录/token；小型临时隔离工作区用于安全测试。保留现有工具接口、权限、sandbox与临时文件建议字段；没有新增工作区分配功能。工具数量与体验版本仍16/9，此次指引修改由启动源码sourceId区分。

新增test/chatgpt-contract.test.cjs的连续恢复用例，实际通过官方SDK发现工具后依次调用：创建代码→误拼dryrun被拒且文件不变→模拟用户独立修改→旧SHA正式补丁被拒→重读并保留用户注释→dryRun不落盘→新SHA补丁成功。验证恢复后的最终内容同时包含修复和用户修改，而非仅断言单次工具错误。此场景是本机临时loopback MCP集成验证，没有调用模型或真实公网客户端，不能据此宣称ChatGPT已自主恢复。

复现命令：`nice -n 10 node --test --test-concurrency=1 test/chatgpt-contract.test.cjs`、`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`、`npm run check`、`git diff --check`。本机完整日志：/tmp/localbridge-next-recovery-full.log，语法检查日志：/tmp/localbridge-next-recovery-check.log；临时日志不是永久归档。

资源预检load0.00/0.01/0.12，可用内存6764MiB、根盘13GiB；测试使用nice10、测试文件串行，无高负载压力测试。SDK针对性4/4通过；全量169/169（fail=0/skipped=0），约102秒；npm run check和git diff --check通过。全量包含本机QA多工具闭环，未见测试退化。本次不启停真实服务、不改正式配置或QA状态，不写业务工程。

### 测试与运行边界

设备预检：load0.32/0.22/0.19、available6778MiB、根盘13GiB。正式服务inactive，保存状态panic-stopped；本轮不启动、重启或扩展公开期限。配置读取未打印token。源码库/home/cat/mcp/LocalBridge-Linux-RK3588，业务roots/home/cat/Projs与/home/cat/Projs/yolo，独立QA/home/cat/LocalBridge-QA/qa-5a513a1a-0185-4637-8c86-e8b63ce84aa0（停用）清晰区分。

- 基线164/164，fail=0/skipped=0。
- 修复前新增SDK回归1失败，精确-32602/成功schema缺少path/version等必填项；修复后该用例通过。LB-003+原MCP反馈针对性25/25；QA/SDK针对性7/7。
- 独立服务进程恢复1/1：临时服务正常退出→新PID/runtime恢复确认结果；临时服务受控SIGKILL→读取未确认日志，JOB_INTERRUPTED；模拟25小时前记录淘汰；损坏JSON不伪造成功；两个计数器都仍只写一次。异常注入只针对本测试创建的进程，校验子进程启动身份后清理自己的组，未操作真实服务。
- 当前mcp-test2连接器只读connection_info尝试不可用。没有修改其连接，也没有为了网页验证启动已急停服务；不宣称ChatGPT网页或公网新版本已验收。
- 最终全量**168/168（fail=0/skipped=0）**，约100秒；npm run check与git diff --check通过。实际scripts/lb qa-check在已停用QA的唯一子目录验证通过：体验9、官方SDK、多工具开发、跨会话恢复、Git代码差异及计划更新；正式配置未修改，QA仍停用。日志/tmp/localbridge-r7-full.log、/tmp/localbridge-r7-check.log，实际QA摘要/tmp/localbridge-r7-qa-actual.json；临时日志不作为永久证据，复现命令与计数以本节记录为准。

复现命令：

```bash
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
nice -n 10 node --test --test-concurrency=1 test/chatgpt-contract.test.cjs test/archive-process.test.cjs test/setup.test.cjs
scripts/lb qa-check 42062c3b-a473-4451-80bf-76cb12dcdd58
npm run check
git diff --check
```

### ChatGPT下一轮重点场景

- **R30 / LB-003**：owner后续部署9并刷新MCP元数据；先connection_info/workspace_info确认实际root/errorContract。复测ENOENT、GIT_ERROR、旧SHA、缺锚点、未知job与参数错，保存原始error.code/category/requestId、第二文本块和外层分类。若仍外层INVALID_ARGUMENT，检查模型是否能从领域码自主恢复；不要把未刷新旧schema当新代码无效。
- **R31 / LB-002**：安全测试只在owner明确授权的临时隔离工作区创建小型样本；日常开发直接操作明确授权的真实项目，不要求另建工程；文件工具创建Python代码/测试/计划，分别用Shell执行测试、搜索/读取日志、SHA补丁、重测、专用Git差异/状态、更新计划。不能写业务root替代授权，不能把整个开发塞入一次run_command。QA仍停用时标未验收，不绕过限制。
- **R32 / 命令与错误分层**：命令非零退出是completed=true/success=false，继续分析stderr或归档；MCP工具错误看isError及error.category；断网没有结果时先检查状态，不重复执行不确定的命令。
- **R33 / 跨会话接续**：新对话先读计划并list/get已有jobId，保持相同授权workspace；文件SHA和Git差异都应连续。网页不测试未接入的worker保活，不擅自重启真实服务制造恢复场景。

## 剩余事项按优先级实施（2026-10-16，R6之后）

依据用户指示调整PROJECT_PLAN：QA验收→桥接诊断→受限归档→任务恢复→严格隔离/设备→公网入口与生命周期（最低）。用户确认QA保持停用、仅本机验证；明确同意24小时/64MiB总量/8MiB单作业私有归档。未改报告原文、业务目录、隧道、公开期限、服务生命周期或已有两工作区权限。

### 已交付与历史问题状态

| 历史追踪 | 核查与实施 | 当前边界 |
|---|---|---|
| ENV-R4-01/C-LB-002/QA2-004：没有适合全链路写入的QA环境 | setup新增qa-create；home下唯一私有根，默认停用、sandbox/write/commands开启、desktop关闭。qa-check仅为该停用QA的唯一子目录创建临时配置/loopback MCP，测试后清理自己的子目录和状态。原有配置对象逐项不变。 | 实际准备ID42062c3b-a473-4451-80bf-76cb12dcdd58，root=/home/cat/LocalBridge-QA/qa-5a513a1a-0185-4637-8c86-e8b63ce84aa0；用户选择不启用公网，不重复申请。保持目录供后续验收，不自动删除整个QA。 |
| C-LB-003/QA2-001/R3-001：错误包装/偶发桥接失败 | Python helper1.3新增diagnose：初始化→身份/工作区→工具发现→随机缺失文件只读探针→现有作业摘要，优先领域error.code、保留外层分类/requestId，无命令提交/取消/写入/重放。 | 本机真实在线loopback诊断healthy、ENOENT且有requestId；上游历史异常未复现，无平台内部修复权限，不把诊断等同根治。 |
| 长日志中段丢失与服务重启后历史丢失 | src/job-archive.cjs + Jobs/server接入受限磁盘归档；get_command_output新增可选logOffset/logBytes，旧默认头尾返回不变。 | 已实现日志分页、明确截断/失败与确认终态恢复；不延长600秒命令限时，不修改worker，进程不跨服务重启保活。 |
| 任务恢复 | 已确认归档结果可跨运行时恢复，含原sourceRuntimeInstanceId/historyRecovered；无终态记录列于incompleteArchivedJobIds，查询JOB_INTERRUPTED，可从error.details.archivedLog取已存日志。用户进一步批准独立worker本机原型，已实现并验证控制器进程退出后原命令继续、同jobId恢复、不重放和停止/撤权。 | 没有自动重跑；PROJECT_PLAN仍以文件SHA安全更新。原型未接入生产MCP或现有lb stop/panic，TaskStore草案尚未注册，不宣称有新增任务工具/生产保活。 |
| 严格执行隔离/设备与公网 | 保持现有身份/执行模式；新归档位于私有状态区并从sandbox遮蔽，含自定义audit/XDG路径；root重绑不授予旧归档。 | 独立身份、设备白名单和常驻worker需架构评审；固定域名/隧道/期限/linger按用户指示最后处理。 |

### 实现决策与使用语义

- **为什么需要归档**：原输出像固定长度的便签，打印很多后只剩开头和末尾，中间报错可能被覆盖；服务重启还会丢内存中的jobId和结果。本轮把有界日志和确认结束的结果保存为私有文件，查询历史不会执行命令。记录结果不等于让进程复活。
- 默认jobs目录是audit所在状态目录下的jobs；正常为~/.local/state/localbridge-linux/jobs。目录700、文件600，拒绝链接、非owner或公开权限，不与任何配置workspace重叠。后续把workspace改到归档范围也拒绝接入。沙箱仍原策略，仅额外遮蔽新归档目录；host模式仍为服务用户权限，不能承诺向host命令隐藏同用户数据。
- 24小时保留、总归档数据64MiB、最多200个记录，单作业8MiB预算（元数据最多1MiB，合流UTF-8日志最多7MiB）。活动作业先预留预算，不能为新作业删活动日志；完成结果按过期/最旧顺序回收。崩溃遗留的已识别文件也计入容量，按期限清理。锁禁止第二实例把现有runtime的日志当成可清理历史；过期PID锁可恢复，Linux bootId/进程启动tick区分设备重启与PID复用，避免旧锁误挡新实例；并发清理旧锁有单独互斥。无法核实的旧锁保守拒绝，不发送终止信号。
- 不主动保存命令文本、环境、token；保存的输出快照/日志本身可能含代码和敏感信息，这是用户明确批准的数据变化。审计继续只记元数据，不混入输出。数据超限保留连续UTF-8前缀（不截断中文字符）并明确truncated；不承诺无限完整日志。目录中的锁等控制文件有少量固定开销，不计为日志容量。
- 初始化失败或活动预算占满时，run_command执行前返回JOB_ARCHIVE_UNAVAILABLE/FULL、actionMayHaveCompleted=false；connection_info.resultArchive给available/unavailableCode和限额。运行后写盘失败不重跑、不掩盖命令结果，archiveState=failed；本次内存结果仍可查，重启后只能按实际保存内容恢复。损坏元数据不伪装为成功结果。
- MCP体验版本**8**，仍16工具；commandPersistence='memory'保留旧进程语义，resultArchive明确processSurvivesRestart=false/automaticReplay=false。默认get/run字段保留，增加archiveState/historyRecovered/sourceRuntimeInstanceId；分页仅显式logOffset时返回archivedLog。offset/nextOffset是UTF-8字节位置，不是字符位置，logBytes=4..65536。waitMs后再取日志，避免同一响应终态与日志页不一致。
- 新/改主要文件：src/setup.cjs、scripts/lb、scripts/qa-check.cjs、scripts/arena-mcp.py、src/job-archive.cjs、src/jobs.cjs、src/server.cjs、src/tool-schemas.cjs、src/agent.cjs；原型另有src/worker-prototype.cjs、scripts/worker-check.cjs、test/worker-prototype.test.cjs。关键回归另见test/job-archive.test.cjs、test/job-history-mcp.test.cjs、test/sandbox.test.cjs、test/setup.test.cjs、test/arena-client.test.cjs。

### 用户批准后的独立worker本机原型

用户明确同意“先开发仅本机验证的worker原型，不创建系统账号/服务、不接入在线实例”。已按此范围实施：

- src/worker-prototype.cjs通过私有目录内600权限Unix socket提供info/run/output/list/cancel/stop；不监听TCP，不作为MCP工具公开。仅接受带isolated-worker-v1标记的独立600配置，限一个sandbox工作区、非root Linux身份、明确至多1小时的授权截止；普通生产配置会被拒绝。每次请求验证专用临时token和严格参数，不接受切host或延长deadline的远端参数。
- Jobs沿用原执行/超时/进程组/归档语义。新增仅本机内部的privateStateDirectories和同步beforeSpawn钩子用于原型：隐藏整套IPC配置/socket/日志，且原型进入停止或到期后，尚在解析cwd的请求不得再启动命令；默认生产构造不传钩子，行为保持。
- worker独立检查固定deadline和配置撤权，控制器缺席仍生效；原型自身stop/panic RPC先终止作业、等待终态归档，再关闭socket。错误/网络不确定时Client绝不重试run。没有设备重启自动续跑，确认结果归档不等于进程恢复。
- scripts/lb worker-check只创建自己唯一临时工程/配置，启动测试worker，再让**独立控制器进程**提交作业后退出；新控制器查询同worker runtime和jobId，计数文件只写一次，取回归档、停止并清理全部本次测试内容。不会接入在线MCP，也不启动系统服务。
- **生产边界**：现有scripts/lb stop/panic/公开到期尚未与原型联动；测试的是原型自身协议与授权定时器。当前systemd KillMode=control-group不会因setsid自动豁免worker；正式MCP重启保活需要另一个控制组/独立服务，以及真实急停/到期/撤权接入。不能拿此次控制器进程退出测试宣称现有MCP服务重启已经保活，不应用原型运行真实长期业务任务。

### 验证记录

先检查设备：负载1.18/1.38/0.89，可用内存6750MiB、根盘14GiB；在线服务PID3973且healthy/http2，有1个运行作业，未操作它。使用nice -n10、按文件串行，不重启真实服务或做压力测试。

- 归档前全量**146/146**，归档初版**153/153**；收尾针对性**34/34**（fail=0/skipped=0）。初次参考客户端集成出现1个失败，为测试仍预期体验7而服务已8；更新版本断言后回归，未改业务行为绕过失败。
- 单元：中文/emoji分页逐字节完整、错误字节偏移拒绝、权限/链接/目录重叠拒绝、8MiB预算模型的小配额复现、活动预留/最旧回收/TTL、跨workspace/root拒绝、损坏记录和写盘失败、死PID/设备重启/PID复用锁恢复与失败申请者不得释放现有锁。
- 本地真实HTTP MCP+bwrap：执行有意失败的Python工程→内存尾部已不含中段MIDDLE_ERROR→停止**临时实例**→新runtime查询同jobId并分页找回中段/AssertionError→SHA补丁→成功退出→更新项目计划。计数文件先1后2，证明历史查询不重放；另外验证无终态JOB_INTERRUPTED、commands撤销仍拒绝、root重绑不泄露、配额不足不产生touch副作用、wait后页含最终输出。
- 自定义归档目录：在home内自建唯一临时夹，真实bwrap命令看不到其中测试标记，宿主标记仍在；仅清理该测试夹。不是读取/搬运真实私有数据。
- 归档完成全量**156/156**；补入原型后最终全量**164/164（fail=0/skipped=0）**，约90秒，命令与下方一致，日志/tmp/localbridge-priority-worker-full.log。原型针对性**7/7**、收尾归档/恢复/原型针对性**17/17**；npm run check、git diff --check通过，worker-check及实际qa-check均passed=true。QA-check确认体验8、文件/BOM/搜索/预览/旧SHA/修代码/Git/私有tmp/归档，QA仍停用；worker-check确认独立控制器退出、同作业继续、单次执行、归档、未改服务。测试日志位于临时目录，可能因重启或系统清理消失，实际计数和复现命令记录在这里。
- 原型回归还包括错误token拒绝、未知allowUnsandboxed字段执行前拒绝、home自定义状态目录真实沙箱遮蔽、原型stop/panic终止活动作业、控制器缺席时到期/撤权杀作业、生产格式配置拒绝。不是模拟公网测试。
- 状态复查：期间设备20:59重新开机，服务曾inactive；随后只读观察active/PID7535、healthy/http2。真实loopback的connection_info/list_commands确认**体验8、resultArchive.available=true、24h/64MiB/8MiB、无运行作业、QA停用**。当前磁盘含后续原型改动，sourceId与启动实例不同；新原型并未接入在线MCP。本次未启停服务/重启设备/迁移作业/更改期限或隧道，不推断状态变化由本轮操作造成。所有写入仅临时工程/独立QA子目录，本机MCP/IPC不替代公网或网页验收。

可重复命令（在项目目录）：

```bash
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
npm run check
git diff --check
scripts/lb qa-check 42062c3b-a473-4451-80bf-76cb12dcdd58
scripts/lb worker-check
python3 scripts/arena-mcp.py --version
# 已连接自己的私有端点后；只读，不运行/取消命令
python3 scripts/arena-mcp.py diagnose
```

### 架构评审与尚未接入生产的范围

第4项若要求**生产服务重启后命令继续跑**，Controller应负责MCP/鉴权/审计，独立worker负责进程组与日志；任务由workspaceId+root身份+jobId绑定，Controller断连只查状态、绝不重提。上述本机原型已获批准并完成；生产拆分仍需进一步评审。停止/panic/公开到期/权限撤销必须同时终止worker对应作业，不能因“保活”绕过急停和授权。需要真实验证普通控制器重启与用户stop/panic的不同语义、孤儿进程、撤权和协议升级；本次没有修改现systemd控制组或主服务生命周期。

第5项建议与worker一起评审：独立非sudo低权限身份、项目唯一可写挂载、Demo/SDK显式只读挂载、凭据与状态目录不挂载、网络显式策略；设备先无直通，之后仅按任务挂载确定的camera/render/NPU节点及所需组。特权服务动作由独立受限broker固定白名单提供，不给通用sudo或任意systemctl。独立身份本身还需要挂载/网络/资源限额配合，不能仅凭换UID宣称已强隔离。src/execution.cjs/device.cjs/tasks.cjs仅可作为草案参考，需先验证实际RK3588驱动、SDK与IPC边界，不直接注册为可调用能力。

当前不会创建用户/服务、改sudoers/设备组、开放节点或放宽host模式；现有600秒上限也不取消，长构建优先分阶段。公网入口/服务期限/linger继续最低优先级。进入生产worker阶段前，应进一步确认系统服务/身份授权及真实急停/到期联动，再实施并在停用QA中回归。

### 下一轮重复验证（保留R01–R24，新增）

- **R25 / ENV-R4-01**：本机qa-check无需公开授权；网页仅在owner后续启用QA时测试同root下文件/搜索/BOM/补丁/Git和命令联动，QA停用期间不得写业务root替代验收。
- **R26 / C-LB-003**：helper1.3 diagnose与原始--raw-result、网页连接器同缺失文件对照，保留error.code/requestId/外层码与runtime/source；有桥接故障先查入口和已有job，不重提副作用。
- **R27 / 长日志**：确认体验8且resultArchive.available=true，在获授权工程执行有中段标记的有界输出；先核对内存截断，再logOffset=0按nextOffset分页，确认中段、totalBytesKnown/truncated/hasMore，不把缓存截断等同归档丢失。
- **R28 / 任务恢复**：先用test/job-history-mcp.test.cjs验证临时重启与不重放。真实服务重启须owner维护窗口且检查无运行作业；恢复时核对旧sourceRuntimeInstanceId、新runtime、historyRecovered和退出码。无终态JOB_INTERRUPTED只能报告不确定并检查工程，不能自行重跑。
- **R29 / worker原型（仅本机）**：scripts/lb worker-check验证独立控制器进程退出与新控制器接续；node --test test/worker-prototype.test.cjs另验证原型stop/panic/到期/撤权/认证/遮蔽。当前网页不提供worker入口；不能要求Arena/ChatGPT通过现有生产MCP复测保活，更不能擅自重启线上制造测试。

## R6：R5 双报告复核与连续开发任务验证（2026-10-16）

本节优先于下方历史记录。完整阅读 `LocalBridge-MCP-Agent-R5-测试报告.md`（Arena）与 `LocalBridge-MCP-Agent-R5-第五轮回归测试报告.md`（ChatGPT），保留报告原文。不同报告的 LB 编号重名，仍按 A-/C- 前缀及已有 ENV/QA/R5 编号追踪，不把未测项改称故障。

### 设备状态与测试边界

开始前只读检查：负载0.14/0.13/0.05，可用内存6822MiB，根盘剩余15GiB，/tmp剩余3.9GiB，MCP PID3524、healthy/http2。原始MCP查询发现1个运行中作业，未取消、重新提交或等待它。测试使用nice -n10、Node test-concurrency=1按文件串行，保持原有短时有界并发测试；不做额外压力测试。所有写入与Bash开发测试仅在独立临时实例/私有目录，真实服务只读或dryRun。测试结束后负载0.20/0.52/0.42、可用内存6766MiB，MCP仍同PID且healthy。未重启设备、服务或隧道，未改权限/公开期限/业务工程。

### 交叉核查与根因

| 追踪项 | 本轮证据与结论 | 处理/状态 |
|---|---|---|
| R5-001 / R5-DEPLOY-01：R5“未部署” | **同服务指纹的观测正确，推断R5改动未交付不成立**。修改前磁盘sourceSnapshot与运行实例同为230d7605…；/proc/3524/cwd为本项目，入口为src/bridge.cjs。R5只改Python脚本、测试和文档，均不在原sourceId集合；本机helper已是1.2，Arena报告也承认新版wait正常。R5既有记录已声明服务体验仍6。ChatGPT保留覆盖范围疑点的表述更准确；Arena将排除文件范围解释视为低概率、要求schema必须变化，缺少依据。 | 不做无依据重启。保留sourceId算法/范围，新增sourceScope和独立参考脚本身份，防止把协议版本或服务摘要当成整仓库发布号。 |
| R5-002：越界页startLine>endLine | **观测成立，属于已有空区间约定，不是读取内容错误**。read_file源码及outputSchema已声明空页endLine=startLine-1；ChatGPT的startLine=10000/endLine=9999也符合约定。强制clamp坐标或改成异常会改变旧分页行为。 | 增加rangeStatus=content/empty-file/beyond-eof，保留旧坐标、空内容和hasMore=false；明确遇空页停止分页。 |
| R5-003：所有参数问题标题均invalid field | **确认可改进**。修改前新增测试准确复现缺expectedVersion却显示invalid field；结构化issues原本正确，不是校验放行。 | 按missing required field/unknown field/invalid type/value out of range分类措辞；错误码INVALID_ARGUMENT、issues、脱敏及执行前拒绝保持。 |
| C-LB-003 / QA2-001 / R3-001：多轮错误包装 | 原始本机6种领域错误均有code/recovery/requestId，actionMayHaveCompleted=false。真实公网同缺失路径仅有structuredContent.error=ENOENT；当前连接器额外加error_code=INVALID_ARGUMENT，同时保留error.code/requestId，没有RuntimeException。 | **服务外附加分类确认，历史多层异常本轮未复现**。使用嵌套error.code/recovery/requestId区分恢复动作，不把外层通用码当领域码。不改isError或伪装成功，平台包装未宣称根治。 |
| ENV-R4-01 / C-LB-002 / QA2-004：/tmp-only长期阻塞 | 当前连接仍业务workspace，用户未授权写入；改变客户端脚本不会自动分配新root。R5已证实具体/tmp workspace绑定可跨命令共享，但现有公网预检仅接受home下私有root；这是权限/配置与验收范围组合，非搜索代码反复失效。 | 不绕过路径、认证和公网预检，不增scratch租约API；下一轮需要owner单独授权QA入口或讨论/tmp-only策略。 |
| A-LB-004/005/006：BOM、Git字面路径、BOM搜索 | R5网页无可写样本，不能签署验收，也没有新的反例。旧单元/HTTP矩阵继续通过；本轮新多文件场景验证BOM+CRLF源文件在接手/预览/正式patch/旧SHA拒绝后逐字节保真，并使用专用文件、搜索、Git及命令工具联合开发。 | 本地实现与集成证据增强；仍不冒充真实网页文件写入验收。 |
| R3-003、ENV-R5-001与QA脚手架失误 | R5重启导致1033有用户说明；元组未解包、waitMs=15000和本地JS模板错误是Agent脚手架问题。取消/超时/跨会话/输出旧回归无退化证据。 | 不以短时正常宣称长期根治，不故障注入线上服务。 |
| 强制终止后的“已清理”建议 | 缺finally标记不等于泄漏；仅凭作业终态无法独立证明所有挂载/残留资源已回收。 | 未增加虚假的cleanupVerified字段，保留需专项环境验证的边界。 |

### 实际实现与兼容性

1. `src/build-info.cjs`：新增buildInfo.sourceScope，明确顶层src/*.cjs、src/*.py和package清单；scripts/tests/docs/config不在sourceId中。新增artifacts.pythonClient/controller，分别记录启动时设备上的scripts/arena-mcp.py和scripts/lb的原始SHA；Python版本从固定CLIENT_VERSION声明读取，不执行脚本。可选脚本缺失、超限或链接时返回null，服务不因辅助身份读取失败停止。元数据不含token、环境或绝对宿主路径。
2. artifacts与buildInfo均在模块加载时固定；运行中改磁盘脚本不能重新标记旧实例。**pythonClient代表设备参考脚本，不代表Agent上传副本**，副本仍需自己运行--version。kind/sourceId含义及算法不变；没有伪造Git SHA、构建时间或依赖完整性证明。
3. `src/files.cjs`、`src/tool-schemas.cjs`：read_file增加rangeStatus，正常页content、空文件empty-file、越界beyond-eof；仍保留旧endLine=startLine-1、nextStartLine=null和完整文件SHA。BOM/字节限额行为不变。
4. `src/tool-calls.cjs`：仅调整校验错误标题，不改变严格Zod校验、原错误码、issues的code/path/expected/receivedType或审计。缺字段与错类型分别提示，未知字段仍执行前拒绝；不回显参数值。
5. `src/server.cjs`、`src/agent.cjs`：说明源码范围、参考脚本与空页语义；体验版本 **7**，仍16个Coding工具。Python helper保持 **1.2**，本轮不要求重新上传不同版本脚本。

### 连续开发任务验证

新增真实loopback MCP场景，两个不同clientInfo、不同会话共享**同一临时工作区和同一Git历史**：

- Arena会话通过文件工具创建带BOM/CRLF的invoice模块、CSV、CLI、五项unittest、README、PROJECT_PLAN和.gitattributes；提交故障基线。
- 真正运行五项测试，核实exit1且恰好test_total/test_discount两项失败，另外三项通过，没有错误的导入/语法失败。
- ChatGPT会话先list/get原jobId，不重提交旧命令，确认同runtime；search/read定位表达式，dryRun后回读SHA不变，正式patch，再次提交旧SHA被STALE_FILE拒绝。
- 独立fs.readFile比对实际BOM/CRLF字节与预期；重跑五项全通过，CLI精确输出total=11.70，无参数按预期exit2。
- 专用git_diff显示正确修正；版本检查后更新临时PROJECT_PLAN，真实Git diff --check/add/commit，最后专用git_status确认clean=true。

初次新测试在最后diff --check失败：测试源文件用CRLF但仓库未声明行尾策略，Git将CR判为尾随空白。已在该临时项目.gitattributes声明invoice.py text eol=crlf后通过；没有关闭whitespace检查或改安全限制。这是测试配置错误，不是MCP文件保真失败。

该场景证明从工具协作、版本冲突和会话接手到实际任务完成的集成能力；clientInfo名称仅模拟不同Agent身份，**不等同Arena/ChatGPT网页模型实际验收**。

### 实际测试、运行状态与身份

- 修改前：`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` **136/136**通过，fail=0/skipped=0，约76秒；日志/tmp/localbridge-r6-baseline.log。
- 修改前最小复现：`--test-name-pattern='MCP R6 validation'`新增测试 **1失败**，标题为invalid field expectedVersion，日志/tmp/localbridge-r6-repro.log。
- 最终针对性：`nice -n 10 node --test --test-concurrency=1 test/build-info.test.cjs test/files.test.cjs test/mcp-feedback.test.cjs` **37/37**通过；日志/tmp/localbridge-r6-targeted.log。覆盖脚本身份独立变化/缺失/链接、原身份稳定、三类页、四类校验、双会话多文件闭环及旧权限/版本/日志回归。
- 最终全量同一串行命令 **141/141通过，fail=0/skipped=0**，约82秒；日志/tmp/localbridge-r6-full.log。语法 `npm run check`、`git diff --check`通过，日志/tmp/localbridge-r6-check.log。全量含原有认证/权限/沙箱/文件/Git/日志/取消/桌面/隧道回归；不增加设备压力测试。临时日志可能被系统清理。
- **真实服务本机只读/dryRun**：ENOENT、PATH_DENIED、JOB_NOT_FOUND、INVALID_REGEX、STALE_FILE、PATCH_CONFLICT均返回正确领域码、恢复提示、requestId、不可自动重试及无副作用标志。未实际修改计划或运行新命令。
- **真实公网只读**（11:20前，Asia/Shanghai）：体验仍6、sourceId=230d76052874596bfaa468e1639e5326f7adaca5989d0447d583506267c71f3c；缺失文件ENOENT且structuredContent只有error。连接器同请求额外error_code=INVALID_ARGUMENT但保留error.code和requestId，未出现RuntimeException。
- **新代码启动快照的预期值**：sourceId=`sha256:5c4ff84820af343634e03855f058df87b5d14131ffcb8c259a356b989f673980`，sourceFileCount=24；pythonClient.version=1.2，script sourceId=`sha256:e906fbed616ccf597772cd6bc9ae7e7d1cadf9f105b86ec0829ad3b9379fea42`；这是本轮最终源码采样值，不代表当前在线服务已重启加载。后续改源文件时应重新核对，不能永久硬编码此值。
- **部署未进行**：在线仍PID3524/体验6，原有作业与权限不动；新体验7仅在独立临时实例验证。启用需维护窗口，先查作业，再由owner决定启停和刷新工具定义。本轮没有申请或执行重启。

### 下一轮R6反馈测试重点

- **R21（R5-001/DEPLOY-01）身份门槛**：新服务启动后确认体验7/sourceScope/artifacts；上传客户端用自己的--version核对，脚本变化不要求服务sourceId或schemas变化。相同源码重启应sourceId相同但runtime变化，测试/文档改动也不要求sourceId变化。
- **R22（R5-002/003）自纠**：缺expectedVersion→missing required field；字符串行号→invalid type；waitMs15000→out of range；dryrun→unknown field，均无动作。193行样本读194–196应rangeStatus=beyond-eof、空内容、hasMore=false，保留旧空页坐标；正常最后一页与空文件分别验证。
- **R23（ENV-R4-01、QA2-004）多工具真实任务**：owner授权独立QA入口后执行与本轮相同的五测试项目，跨会话接手、查看原job、dryRun/实际patch/stale、BOM字节、CLI、计划和Git提交。未有此授权时继续标未测，不能用单Bash任务替代文件API验收。
- **R24（C-LB-003/R3-003）错误分层**：同路径用原始HTTP与连接器对照，以structuredContent.error.code/recovery/requestId为领域依据；外层error_code可能是通用分类。保留脱敏证据；未取得响应时先查作业/文件，绝不盲重放副作用。

剩余：线上QA入口授权、公网/tmp-only策略、历史平台包装/桥接内部异常根因、跨重启持久作业及长期可靠性。本轮不扩展工具数量、不弱化认证/路径/沙箱，不以模拟身份测试冒充网页或新版本公网验收。

---

## R5：R4 双报告复核、客户端完善与验收补齐（2026-10-15）

本节优先于下方历史记录。已完整阅读 `LocalBridge-MCP-Agent-R4-测试报告.md`（Arena）与 `LocalBridge-MCP-Agent-R4-第四轮回归测试报告.md`（ChatGPT），并对照源码、现有测试及真实私有审计。报告原文不修改。两份均未确认新的服务端缺陷，不能为满足迭代要求虚构 LB-007 或把未测项计为失败。

### 统一历史编号与核查结果

不同报告的 LB 编号存在重名，继续用 A-/C- 标明来源；ENV/CLIENT 编号沿用 Arena 报告。

| 统一追踪项 | R4结论与本轮独立核查 | R5处理 |
|---|---|---|
| A-LB-006：BOM搜索 | R4因/tmp-only无法验收，并非确认修复失败。现代码read/search共用decodeUtf8，旧搜索矩阵与新增/tmp工作区真实HTTP链路通过。 | 不再改解码实现，补完整多工具回归；网页原生新一轮验收仍待可访问的独立workspace。 |
| A-LB-004/005、QA2-004：BOM补丁、Git字面路径、真实文件写入覆盖 | R4未覆盖正向路径，不能视为退化。 | 新增独立/tmp工作区write/read/search/patch/Git/运行联合测试，保持SHA/CAS与旧矩阵。 |
| C-LB-003 / QA2-001 / R3-001：ChatGPT错误包装 | **历史客户端可见问题保留**。本轮原始本机和真实公网均返回error.code=ENOENT、requestId，structuredContent只有error，无通用INVALID_ARGUMENT字段。当前连接器返回Unknown tool，未取得领域响应；无法在本轮重现RuntimeException链路。 | 不修改正确的后端isError，不伪装成功。本项目无法直接修平台桥接；完整响应/关联ID可用于下轮对照，不能声称包装已经修好。 |
| ENV-R4-01 / C-LB-002：/tmp-only与业务workspace不匹配 | **测试配置阻塞成立，但不是需要取消/tmp隔离的底层缺陷**。sandboxArgs先tmpfs /tmp，再bind具体workspace，所以明确配置的独立/tmp子目录可见。新增真实bwrap+HTTP测试证实工作区跨作业共享，其他/tmp仍私有。 | 不修改挂载/权限机制，不增加租约API。记录owner配置前置条件；未把新目录加入线上服务。 |
| CLIENT-R4-01：过早解析增量输出 | MCP正确返回completed=false，报告本地脚本却假定SHA已完整，属于调用策略问题。 | Python客户端增加wait，按jobId查询已有作业至完成/预算到期，避免重提命令。 |
| R4 requestId审计完整性 | 对报告给出的0200e89c…与3b208cc2…，真实审计均存在connection_info的requested/ok；报告job f0ad19b6…有started/finished(exit_0)和带requestId/jobId的tool.ok。 | 补齐报告未读取服务端日志的证据，不仅重复检查响应字段。ID不是幂等键。 |
| R3-003桥接内部失败、取消/超时/日志退化 | R4两端相关路径通过或未重现；本轮没有新的服务崩溃证据，旧自动化仍通过。 | 不重复开发、不归因于未知根因。保持取消、超时、跨会话和截断回归。 |
| CLIENT-R5-01：项目Python helper成功时丢失_meta | 代码检查确认Client.call默认展开structuredContent，丢弃外层_meta；这是现有简化输出与追踪需求之间的限制，Arena原始HTTP报告本身没有此失败。 | 增加可选--raw-result，不改变默认输出格式；不是新MCP服务缺陷。 |

### 实际代码改进

- `scripts/arena-mcp.py`：客户端版本 **1.2**，可用 `--version` 查询；call/batch新增 `--raw-result` 保留完整MCP结果，含content、structuredContent与_meta。默认展开行为和已有工具错误退出码保留；凭据/会话脱敏和批次首错停止保持。
- 新增 `wait JOB_ID --max-wait-seconds 0..600 [--raw-result]`。仅调用get_command_output，waitMs不超过服务10000ms和剩余轮询预算；未完成时按nextPollAfterMs有界等待，验证返回jobId与completed类型。只打印最后一次状态，raw模式保留最后查询requestId。**不调用run_command、不自动取消、不重放命令**。
- wait退出码：0=作业已完成且success=true；1=作业失败、工具错误或客户端故障；2=轮询预算到期而作业仍未完成，JSON仍返回当前状态，保留jobId继续查询。网络请求自身超时/关闭会话可能额外耗时，因此轮询预算不是严格的网络墙钟deadline。call/batch的原有退出码语义不变。
- 没有修改服务工具合同、挂载策略、认证或工作区权限，Coding工具仍16个，`agentExperienceVersion`仍 **6**；R5是反馈迭代编号，并非要求协议版本每轮递增。服务器sourceId不包含scripts/客户端，故这次客户端升级应另记录client version=1.2，不能仅凭server sourceId判断上传脚本版本。

### 实际测试与限制

- 基线 `npm test`：**131/131**通过（fail=0/skipped=0），日志 `/tmp/localbridge-r5-baseline.log`。
- 客户端fixture `node --test test/arena-client.test.cjs`：**11/11**通过。该文件使用模拟HTTP响应，验证raw/default兼容、同job轮询、完成前不误判、预算到期、失败exitCode、JOB_NOT_FOUND、错jobId拒绝、非法预算执行前拒绝，以及已有脱敏/首错停止。**不将此称为真实MCP服务验证。**
- 针对性 `node --test test/mcp-feedback.test.cjs test/search.test.cjs test/arena-client.test.cjs`：最终 **35/35**通过，日志 `/tmp/localbridge-r5-targeted.log`。初次新增QA脚本的JS/Python换行转义错误导致SyntaxError，已使用String.raw修正；这是本轮测试编写错误，未计作MCP缺陷。
- **独立真实MCP集成**：临时配置/root位于/tmp，仅监听loopback随机端口；真实文件工具→BOM搜索→typo拒绝/SHA不变→no-op→dryRun→正式patch→Python原始字节/hashlib oracle→旧SHA拒绝；真实Bash/Git验证literal*.txt不误选邻居（含暂存）；跨工具修复calc并实际从失败exit1到成功exit0；两条命令共享授权workspace文件，而workspace外/tmp标记不可跨命令访问。临时配置和目录在测试后清理，未写业务工程。
- **真实Python CLI对临时MCP**：call run_command一次，随后wait同jobId到BEGINEND完整输出，raw requestId可对上真实审计；确认只有一次run_command请求，不是模拟返回或重复提交。
- 最终 `npm test`：**136/136**通过（fail=0/skipped=0），日志 `/tmp/localbridge-r5-full.log`；`npm run check`、`git diff --check`通过，语法日志 `/tmp/localbridge-r5-check.log`。测试命令保留npm/node原始退出码，不以tail/grep的退出码代表测试通过。临时日志可能被系统清理。
- **真实公网只读验证**（2026-10-15 16:23 Asia/Shanghai前）：使用当前公开HTTPS入口及新版Python1.2 helper读取connection_info(raw有ID、体验6)、同路径ENOENT(raw含requestId、无附加error_code)，list后仅wait一个已完成成功作业，code0、同jobId且查询ID保留；没有提交命令或取消他人任务。本机原始调用结果一致。第一次公网检查RuntimeError失败（当次未保存细分消息），原入口复查成功；不推断失败根因或长期稳定性。
- **当前ChatGPT连接器**：两次只读缺失文件请求均未取得结构化业务响应，复查为Unknown tool；不能重现或宣称关闭报告中的历史RuntimeException包装。Arena真实网页再次上传新版脚本及ChatGPT连接器端到端尚未验收。

### 下一轮验收环境与重点

**独立/tmp workspace无需改变现有沙箱实现，但必须由owner单独授权配置。** 当前线上workspace仍为Projs/model-test，未新增测试root、未重启服务/隧道、未延长公开期限。owner若同意，应选择私有唯一目录（非整个/tmp）、确认普通用户可读写、在工作区清单中单独配置并保持shell=false，再确认文件工具与两次命令都访问相同内容。不得把/tmp/其他任务目录一并开放；自动分配/TTL/回收API涉及权限与生命周期，仍暂缓。现有 `scripts/lb start --public` 会对所有已启用工作区调用 assertPublicReady；它要求home下私有root，**/tmp root不满足公网启动预检**。这不只是短时只读测试的限制，也意味着仅把/tmp目录加入清单不能完成公开接入。不应绕过预检。推荐下一轮另行授权home下独立私有QA目录，沿用现有安全策略；若坚持/tmp-only，需先讨论并批准公网路径策略的安全调整，本轮没有实施。

- **R17（ENV-R4-01）**：明确授权专用QA工作区后，验证workspace_info.root、commands/shell、两次命令与文件工具共享同一标记；工作区外/tmp仍不可共享。未满足此条件则标未测，不重复用PATH_DENIED证明正常功能通过。
- **R18（A-LB-004～006、QA2-004）**：复跑BOM全矩阵、typo预览拒绝且SHA不变、dryRun/no-op/实际patch、stale/并发CAS和Git特殊字面文件名，以原始字节和原生Git为oracle；继续已有R09/R10/R13。
- **R19（CLIENT-R4-01/CLIENT-R5-01）**：上传helper1.2，检查--version；run_command返回jobId后wait，不重提；测试max-wait=0返回2、完成后返回0、失败作业返回1，--raw-result保留最终requestId与服务审计对应。
- **R20（C-LB-003/R3-003）**：相同错误在原始HTTP与网页连接器对照，记录领域code/requestId和客户端附加包装；检查Unknown tool时重新发现/刷新连接器，不能归咎服务错误信封。历史内部失败仍需平台请求证据，不盲重放副作用。

仍未解决：线上独立QA入口授权/配置、ChatGPT上游错误包装与工具发现异常、跨运行时持久作业、自动租约/清理和长期公网稳定性。新增回归证明实现层可用，不替代Arena/ChatGPT真实网页验收。

---

## R4：R3 双报告复核与修复（2026-10-15）

本节为最新结果；下方 R3 及更早记录保留为历史。完整阅读 `LocalBridge-MCP-Agent-R3-测试报告.md`（Arena）与实际存在的 `LocalBridge-MCP-Agent-R3-第三轮回归测试报告.md`（ChatGPT）；用户所写的第二个无 R3 前缀路径不存在，使用内容对应的实际文件。报告原文保留，未把报告断言统计视为独立验证结果。

### 交叉核查

| 问题/来源 | 独立结论 | 本轮处理 |
|---|---|---|
| Arena LB-006：search_files 吞首部 BOM | **确认 P2**。修改前新测试得到 literal 命中行 [2] 而不是 [1,2]；源码仍使用默认 TextDecoder。上轮只修 read/patch，搜索独立解码遗漏，属于相关链路未统一；没有旧版本同样样本，不能断定是上轮新引入。 | read/patch/search/正则 worker 共用 decodeUtf8，保留首部和行中 U+FEFF，补跨工具契约矩阵。 |
| ChatGPT LB-003 / R3-001：通用 INVALID_ARGUMENT 包装反复出现 | **服务外附加分类已验证，历史嵌套异常未重现**。对同一工作区、同一缺失路径：本机原始 HTTP 及 Python 真实公网响应仅有 structuredContent.error.code=ENOENT；当前 ChatGPT 连接器返回同样领域错误，额外加入 structuredContent.error_code=INVALID_ARGUMENT。三者均 isError=true，当前无 RuntimeException。 | 不伪装成功、不重写领域错误。新增服务调用关联 ID，保留原始错误结构和文本；连接器附加分类和历史 RuntimeException 仍需平台侧证据，不宣称本项目已消除包装。 |
| ChatGPT R3-003：组合取消/超时调用内部失败 | **尚未复现**。当前原始本机 list_commands 与连接器 list_commands 均正常，返回34个历史作业。旧审计没有请求/job关联 ID，无法将报告 jobId 对上调用链，也没有桥接 traceback；不能认定服务崩溃、取消退化或残留进程。 | 工具响应/审计/命令事件关联；已有取消、超时和跨会话回归继续通过。公网不制造取消/断网故障，下一轮顺序执行并记录中间 jobId。 |
| ChatGPT LB-002 / R3-002：私有 /tmp 限制 | **已声明策略及测试授权差异**。ChatGPT只获准在单命令 /tmp 写入，Arena另获准唯一工作区子目录，二者结论不矛盾。 | 不取消隔离；分配/TTL/归属/自动清理 API 暂缓，涉及权限和生命周期需单独讨论。使用独立临时 fixture 验证跨工具读写。 |
| Arena：旧 Quick Tunnel 1033，需用户提供新地址 | **部署/生命周期现象，未证实 MCP 内部故障**。临时入口失效不等于源码功能退化；新 source 相同也不表示 runtime 相同。 | 共用客户端指南补明确重连流程：本机 status/url、新端点、runtime/source对照、先查原作业与文件状态。不自动重放写入或擅自轮换隧道。 |
| ChatGPT R3-004：QA 管道掩盖失败 | **Agent 测试方法问题**。报告已纠正；不能算 MCP 单测通过或缺陷。 | 本轮直接运行 node --test/npm test，记录原始日志及 fail/skipped，避免用 grep 的成功码作为测试成功依据。 |
| BOM补丁、Git字面路径、严格输入、截断和版本追踪 | Arena实际复测通过；ChatGPT未覆盖某些真实写入，属于覆盖不足。没有服务退化证据。 | 保留旧测试与16工具接口；本轮全量回归及两客户端身份的真实 HTTP fixture 继续验证。 |

### 实现与技术决策

1. **统一文本解码**：`src/files.cjs` 导出 decodeUtf8，readRaw 与 `src/search.cjs` 共用 fatal UTF-8 + ignoreBOM=true。这里 ignoreBOM=true 表示解码器不消费 BOM，字符串仍含 U+FEFF。字面及 worker 正则从相同原文匹配；search 为逐行搜索，会去除 LF/CRLF 行尾，返回 line text/context 仍受原1000字符上限，不进行内容字符归一化。无效 UTF-8/NUL 跳过、gitignore、路径保护、正则超时和扫描限额保持。
2. **调用关联**：`src/tool-calls.cjs` 为每次进入 tools/call 处理器的请求生成新 UUID，返回 `_meta.localbridge={requestId,runtimeInstanceId}`，领域/校验错误另加 `structuredContent.error.requestId`。成功 structuredContent 和文本 JSON 不增加关联字段，错误旧文本不附加 ID，以保留兼容性。关联 ID 不等于 JSON-RPC 请求ID、会话ID、幂等键或重试许可；网关若没把请求送到服务、丢弃响应或未展示 _meta，Agent 可能拿不到它。
3. **复用现有审计字段**：`src/server.cjs` 给 tool.requested/tool.ok/tool.error 记录同一 requestId，tool.ok 提供合法 jobId，command.started/finished 也记录 jobId。输入拒绝追加 tool.rejected；输出合同异常追加 tool.output.invalid，避免只看到 tool.ok 就误认为响应验证通过。全部使用原 AuditLog 白名单字段，仅记录元数据，不记录参数、路径、命令、输出、token 或 URL。审计不可用仍在执行前拒绝；动作后失败仍保留“可能完成”的提示。首轮针对性检查发现新事件误用了下划线、不符合已有审计 event 规则，已改为点分事件名；故障注入旧回归通过。
4. **跨客户端合同**：`src/agent.cjs`、`src/tool-schemas.cjs` 与工具说明明确 BOM、逐行搜索和恢复语义；体验版本升至 **6**，仍16个 Coding工具，没有针对 Arena/ChatGPT 的行为分支，没有新增工作区权限或持久作业架构。

### 验证记录与范围

- 修改前 `npm test`：**128/128** 通过，fail=0/skipped=0；日志 `/tmp/localbridge-r4-baseline.log`。
- 修改前新增复现：`node --test test/search.test.cjs`：**4通过、1失败**，首行 BOM 漏检与报告一致；日志 `/tmp/localbridge-r4-repro.log`。
- 修复后 `node --test test/search.test.cjs test/files.test.cjs test/mcp-feedback.test.cjs`：**33/33** 通过；日志 `/tmp/localbridge-r4-targeted.log`。
- 最终 `npm test`：**131/131** 通过，fail=0/skipped=0；日志 `/tmp/localbridge-r4-full.log`。`npm run check` 与 `git diff --check` 通过，语法日志 `/tmp/localbridge-r4-check.log`。临时日志可能被系统清理。
- 新覆盖：BOM+LF、BOM+CRLF、BOM-only、双U+FEFF、行中U+FEFF和普通文件；literal/worker regex 与 read_file 原文对照、^first$ 不误匹配、含BOM锚点、context、大小写、过滤、gitignore和RESULT_LIMIT组合。两种 clientInfo 的真实独立 HTTP 实例验证 write/read/search/patch 链路；Python HTTP客户端旧回归也在版本6实例通过。
- 关联回归：成功/领域错误/校验拒绝/未知工具均有不同requestId，与审计对应；工具及命令事件通过jobId相连，日志不含测试敏感标记/URL/路径。故障注入验证审计不可用不写盘，输出合同错误与动作不确定性保持。全量继续覆盖真实 Bash/bwrap、取消/超时/跨会话、认证、权限、Git、桌面及隧道。
- **真实运行服务的只读对照**（2026-10-15 15:33 Asia/Shanghai 前）：PID3602、体验版本5、runtime=216933eb-b3be-4099-9c59-5342932d98ba，status为healthy/http2。loopback缺失文件返回原始ENOENT且list_commands正常；Python客户端通过当前公开HTTPS入口取得原始ENOENT，structuredContent仅error。连接器同路径返回ENOENT并附加error_code=INVALID_ARGUMENT，独立list_commands也正常。Node公网探测有一次ECONNRESET，随后Python公网探测成功；不能把该次失败隐去或推断长期稳定。
- 真实服务当前审计中今日 command.started/finished 各84条，但旧格式没有jobId/requestId，**计数相等不代表所有任务正确或无残留**。未取得历史桥接内部错误traceback，不能重建其因果链。
- 本轮未重启或重新公开真实服务、未延长公开时限、未运行用户业务工程；R4新代码只在独立临时实例验证，不能把旧版公网对照说成版本6公网验收。通过现有 assertPublicReady 对 Projs、model-test 两个已启用工作区执行只读启动预检，均 ready=true；这没有启动隧道、扩大公开范围或验证版本6的公网行为。

### R4 双客户端下一轮门槛

- **R13 搜索保真**：先确认体验版本6和sourceId。在明确授权的唯一工作区临时子目录创建 `\ufefffirst\ninside\ufeffmarker\n` 与 BOM-only 文件；read_file→literal U+FEFF 搜索命中1/2行，含BOM正则命中首行，^first$不命中BOM首行；用独立read_bytes/UTF-8 decode核对。继续R09补丁保真、R10 Git字面筛选。
- **R14 错误与审计对照**：相同缺失路径分别用Python原始HTTP和网页连接器读取，保留领域code、客户端附加error_code、error.requestId及可见_meta，不记录私密地址。用本机私有audit.jsonl对应requestId/event；没有ID不能自动判请求未执行。仍有外包装时保存脱敏原始响应及客户端显示。
- **R15 单步任务恢复**：顺序启动 sleep 作业→保存jobId→确认未完成→取消→查询cancelled→重复取消；单独启动1秒超时作业，确认timeout。切换MCP会话再查同jobId；桥接内部失败时先独立list_commands，禁止重放不确定run_command。记录requestId/jobId/runtime，测试只操作自己提交的作业。
- **R16 端点恢复**：常规入口失效时按共用指南获取当前URL；对比runtime/source后查作业和文件，不把换地址当作自动恢复。若需人为断网/重启故障注入，另约维护窗口；普通本轮复测不要求破坏在线连接。

仍未实现：自动隔离workspace分配/TTL/清理、跨运行时持久作业、固定域名部署、交互终端；历史RuntimeException/内部调用失败的完整责任链仍未定位。没有降低认证、SHA CAS或沙箱限制来满足测试。

---

## 第三轮修改：第二轮报告交叉复核（2026-10-15）

本节为最新结果，下方第一轮反馈修复记录保留为历史。完整阅读 `LocalBridge-MCP-Agent-回归测试报告-R2.md`（Arena）及 `LocalBridge-MCP-Agent-第二轮回归测试报告.md`（ChatGPT），依据当前源码、隔离复现和真实 HTTP 调用核查，不修改报告原文。本轮没有运行用户业务工程、修改工作区权限或重启真实用户服务。

### 核查与取舍

| 来源 | 独立核查结果 | 本轮处理 |
|---|---|---|
| Arena LB-004：BOM 丢失及 no-op 元数据错误 | **确认 P1**。新增测试在修改前失败：读回内容缺少 U+FEFF。源码中的 TextDecoder 默认消费 BOM，补丁重编码随之少三个字节；无变化补丁不落盘但预览 SHA/字节数错误。 | 保留解码后的 BOM；增加全文件 hasUtf8Bom 元数据；补丁、预览及 no-op 使用保真文本计算 SHA/字节数。no-op 补充实际 version。 |
| Arena LB-005：git_diff.file 误选邻居文件 | **确认 P2**。目标 literal*.txt 干净时返回 literalX.txt/literala.txt 差异，新增测试在修改前失败。`--` 只结束选项解析，Git 仍解释 pathspec。 | Git 全局 --literal-pathspecs，file 明确为字面路径；保留已删除文件筛选及现有 external diff/textconv/路径限制。 |
| 两份报告：部署版本无法准确追溯 | **共同确认可改进**。0.5.2-dev 与体验版本无法区分同一体验版本内的多次修改。 | connection_info 新增 buildInfo 启动源码指纹，体验版本升至 5；没有伪造 Git SHA 或构建时间。 |
| ChatGPT QA2-001：错误被外层 INVALID_ARGUMENT 包装 | **报告现象保留，根因尚未复现**。真实服务本机 HTTP 返回 isError=true、structuredContent.error.code=ENOENT、recovery，文本没有 RuntimeException；新版本独立实例及 Python 客户端也保持原始业务错误。当前已连接插件只返回 Unknown tool，无法完成同一请求的网页连接器对照。 | 不更改 isError 或伪装成功；连接器包装待真实网页复测，不能声称已修复。 |
| ChatGPT QA2-002：跨命令 /tmp 不共享 | **已声明的隔离策略，非功能退化**。文件工具只能访问工作区；该次测试只授权 /tmp，因此没有完整测试文件工具写入。Arena 的获授权工作区临时子目录测试与此不矛盾。 | 保留私有 /tmp 与建议 .localbridge-tasks。自动分配/TTL/归属/清理 API 涉及权限和生命周期设计，暂缓，需单独讨论。 |
| ChatGPT QA2-004：文件写入路径未测 | **覆盖限制，非失败证据**。单个 Bash 作业内修代码不能代替跨文件工具读写回归。 | 新增独立临时工作区真实 MCP 写入、预览、正式补丁和 Git 联合测试，不写用户工程。 |
| 两份报告：上轮截断、取消、严格参数和 Git 空状态 | 报告共同/各自复测通过，未证明旧缺陷复发。LB-004/005 是新增样本发现，缺少旧版本同样测试，不能定性为上轮改动引入。 | 保留旧回归、严格输入拒绝、并发 FILE_BUSY/STALE_FILE、取消及权限测试；不重复开发或扩大权限。 |

### 实现与边界

- `src/files.cjs`：`TextDecoder(..., { fatal:true, ignoreBOM:true })` 中 ignoreBOM=true 的含义是**不消费 BOM 标记**，因此 content 在选中第一行时保留 U+FEFF；分页拼接可以重建原文本。hasUtf8Bom 描述整个文件，第二页仍可为 true，但不会往每页插入 BOM。maxBytes 计入真实 BOM 三个字节。显式锚点修改或删除 BOM 仍然允许；write_file 整体替换按调用者提供的完整内容写入，不擅自添加标记。
- `src/git.cjs`：在 Git 子命令前加 --literal-pathspecs，避免 `*`、`?`、`[]` 和 `:` 的 pathspec 语义；不引入 Shell 转义或改变工作区权限。file 继续可选；省略时返回所选工作树/暂存区全部 diff。
- `src/build-info.cjs`：进程加载时对顶层 src/*.cjs、src/*.py、package.json 和 package-lock.json 按排序、文件名和字节数分帧计算 SHA-256。buildInfo 包括 sourceId、sourceFileCount、sourceSnapshotAt、kind、nodeVersion。相同源码的不同进程 sourceId 相同；代码/清单改变后重启产生新指纹；运行中修改磁盘源码不会更新旧进程的指纹。配置、token、文档和工作区内容不参与，不暴露它们。无法读取快照时 sourceId=null/count=0，不阻断原服务；这不是 Git 提交、安装依赖完整性证明、可复现构建证明或真实 buildTime。runtimeInstanceId 继续单独表示进程内作业身份。
- `src/server.cjs`、`src/tool-schemas.cjs`、`src/agent.cjs`：新增字段及说明，体验版本 5；工具仍 16 个，没有按客户端名字分支。保留旧文本 JSON、structuredContent、认证、实时权限、SHA 检查和沙箱。

### 实际验证

- 修改前：`npm test` **121/121**，fail=0、skipped=0；`node --test test/files.test.cjs test/git.test.cjs` 新复现测试 **13 通过、2 失败**，分别证实 BOM 丢失和邻居 diff 误选。日志 `/tmp/localbridge-r3-baseline.log`、`/tmp/localbridge-r3-repro.log`，临时日志可能被系统清理。
- 修复后：同两文件 **15/15**；加入源码指纹和现有 MCP 合同回归后的针对性测试 **29/29**（此时尚未加入两客户端 R3 联合及 Python 实例测试）。
- 最终：`npm test` **128/128 通过，fail=0、skipped=0**；`npm run check` 与 `git diff --check` 通过。测试日志 `/tmp/localbridge-r3-full.log`，语法检查 `/tmp/localbridge-r3-check.log`。调用现有 assertPublicReady 对 Projs、model-test 两个已启用工作区执行只读公网启动预检，均 ready=true（没有启动或扩大公开范围）。全量包含原有认证、路径、权限、沙箱、作业、桌面及隧道回归；新增测试只使用临时实例和临时仓库。
- 新增覆盖：BOM + LF/CRLF、原始字节/文件工具两种创建方式、分页和字节限额、dryRun、不变补丁、实际落盘 SHA/字节、明确删除 BOM、过期版本；Git 特殊文件名（星号、问号、方括号、冒号、空格、中文）、目标干净/修改/删除、暂存和未暂存、根目录与子目录，并以原生 Git --literal-pathspecs 的结果为 oracle；指纹稳定性、配置/文档排除、源码/清单变化、运行中磁盘变化与新进程对照。
- MCP 实测：独立 loopback HTTP 实例，Arena/ChatGPT 两种 clientInfo 执行真实文件读写、补丁、Git 筛选与结构化 ENOENT；仅代表协议兼容测试，不等同真实网页端到端。`scripts/arena-mcp.py` 的实际 Python HTTP 客户端也连接独立实例核查 BOM 与错误字段。
- 真实用户服务：2026-10-15 10:10（Asia/Shanghai）前只读检查 /healthz=200、体验版本仍 **4**，缺失文件正确返回结构化 ENOENT。插件调用为 Unknown tool，未验证其网页错误外包装。没有启停隧道或用户服务，没有扩展公开时限；历史在线状态不代表之后仍在线。

### 下一轮双客户端复测（保留 R01–R08，新增 R09–R12）

1. **R09 BOM 保真**：获授权的唯一临时子目录中分别创建 BOM+LF、BOM+CRLF 文件，read_file 返回首字符 U+FEFF、hasUtf8Bom=true；dryRun 和 no-op 不改原 SHA/字节；只改中间词后由 Python read_bytes 独立核对 BOM、行尾、SHA 和字节数。
2. **R10 Git 字面筛选**：独立临时仓库提交 literal*.txt 与 literalX.txt，只改邻居，git_diff(file="literal*.txt") 必须 diffEmpty=true；暂存后重测，再实际修改/删除目标，用原生字面 Git diff 对照。只在获授权临时仓库中创建提交身份，不碰全局 Git 配置。
3. **R11 部署身份**：择机停止旧服务并启动新代码，刷新客户端工具定义，确认体验版本5及非空 buildInfo.sourceId；不同会话的指纹一致，记录该指纹和 runtimeInstanceId。旧体验4进程不会自动加载新代码；Quick Tunnel 重启后需重新获取 scripts/lb url，不使用旧域名。不要在有活跃作业时重启。
4. **R12 错误责任层**：在相同工作区用原始 HTTP/Python 与网页插件读同一个不存在文件，脱敏记录 isError、content 文本及 structuredContent.error(code/recovery/retryable/actionMayHaveCompleted)。如果网页仍产生 INVALID_ARGUMENT 外包装而原始字段正常，保留连接器证据继续定位；不得盲目重放写入。

长期公网可靠性、网页原生挂载、断网写入结果不确定、运行时重启丢失内存作业以及隔离工作区分配 API 仍未宣称通过。没有通过取消认证、私有 /tmp 或权限限制来使测试通过。

---

## 证据范围与交叉结论

用户指定的 myDocs 路径不存在；实际报告是 docs/ChatGPT-LocalBridge-MCP-Agent-测试报告.md 与 docs/Arena-LocalBridge-MCP-Agent-测试报告.md。两份均已完整阅读并保留原文。Arena 引用的证据 ZIP 未在仓库找到，故未独立核对其 E 编号原始记录、统计数量和耗时；以下确认项以当前源码和本轮独立测试为依据。

两份报告都证明版本 3 能完成探索、版本编辑、执行测试与 Git 查看闭环。共同关注错误呈现和跨命令临时文件；各自的 LB-001 并非同一问题，以下使用 C-/A- 前缀区分，避免合并错项。

| 来源/问题 | 本轮核查 | 处理 |
|---|---|---|
| A-LB-001：未知字段被丢弃，dryrun 拼错后落盘 | **确认 P1**。SDK 将原始字段 shape 转为默认 Zod object，未知字段被剥离；公开 schema 却是 additionalProperties=false。局部复现 `{dryrun:true}` 解析后 dryRun=false，解释了真实写入。 | 顶层和 hunk 严格校验，未知字段执行前拒绝；两种客户端身份的 MCP 回归同时检查错误和文件 SHA/内容不变。 |
| A-LB-002、C-LB-003：错误结构/恢复提示 | **部分共同确认**。SDK 的参数错误未经过应用错误处理，只有文本；INVALID_READ_RANGE/FILE_BUSY 缺具体恢复说明。C 报告所见 RuntimeException/TextContent 外包装并非服务源码生成，客户端责任待验证。 | 用统一工具调用入口返回结构化校验错误，保留原有简短文本；新增字段路径、允许字段、retryable 和有界 issues。原始 MCP 已验证，不能宣称上游网页包装已修复。 |
| C-LB-001：list_commands 截断标志 | **确认**。列表调用 status(job,0,0)，长度 0 与累计输出比较，短输出也被置为截断。Arena 只证明头尾查询截断正确，未证明列表一致，因此不矛盾。 | 列表标志按保留缓存计算；新增 outputIncluded、truncationScope、四项 BufferTruncated，区分缓存损失与响应裁剪。 |
| A-LB-003：取消 annotation | **确认**。行为和文字说明幂等，idempotentHint 却为 false。还发现重复取消会重设 SIGKILL 计时器。 | 修正 hint，重复取消不延后首次强制终止期限；保留最终 reason。 |
| C-LB-005：未取消到运行中作业 | **不是已复现故障**。ChatGPT 在 sleep 15 结束后调用取消；Arena 在任务运行中成功取消。 | 补充活跃作业取消与重复取消联合测试；未来测试先确认 completed=false，避免把过晚调用当取消失效。 |
| C-LB-004：git_diff.clean 与 git_status.clean 不同 | **语义歧义，非 Git 执行错误**。git diff 默认不含未跟踪文件，选定文件/暂存区也只是局部差异。 | 添加 diffEmpty；保留 clean 兼容别名，描述和 schema 明确其仅表示本次 diff 为空。 |
| C-LB-002、Arena 暂存建议 | **共同的策略体验限制**。每命令独立 /tmp 是已声明的沙箱策略。 | workspace_info 提供建议 persistentScratchPath、scratchPolicy、ephemeralPaths；文件工具可创建唯一子目录。没有取消隔离或自动分配/清理。 |
| Arena 命令/宿主命名 | **体验歧义**。shellAvailable 是旧命令可用别名，shell 表示宿主模式。 | 增加 commandsEnabled、hostShellAllowed，旧字段继续保留，按 commandMode 判断实际模式。 |
| ChatGPT“host/桌面不支持” | 仅对被测工作区配置成立。项目已有本机选择的宿主执行与可选桌面工具，不等于全项目不支持。 | 明确工作区协商能力与全项目能力的区别，不启用实际宿主/桌面权限。 |
| 原生 Arena unsupported、网络与长期稳定性 | 原生平台入口限制不是 MCP 服务缺陷；短时无故障也不是可靠性证明。 | 保留原生/脚本两种接入说明，不增加针对某 Agent 的服务分支。公网、断网不确定写入与长期运行留待真实环境复测。 |

## 根因与最终实现

### 输入合同必须与实际校验相同

JSON Schema 是对客户端公开的参数合同；Zod 才负责实际解析。旧版“禁止未知字段”的合同与 Zod 默认“剥掉未知字段”不一致，导致 dryrun 被丢掉、dryRun 取默认 false。

现在同一个严格 Zod object 用于工具发现与执行，补丁 hunk 也 strict。src/tool-calls.cjs 使用 SDK 公开的 setRequestHandler 接口统一调用入口，不依赖 SDK 私有方法；在动作前校验输入，在成功回复前继续校验 outputSchema。已有 token/会话路由、实时权限、审计、SHA、路径校验及沙箱策略继续执行。工具数量仍为 16（本轮不增新工具）。

无效参数返回 isError=true 和 error.code=INVALID_ARGUMENT，actionMayHaveCompleted=false；details.issues 最多 12 项，提供 path/expected/receivedType，以及 allowedFields/截断标记，不回显用户参数值。未知字段不猜测、不自动纠错。只有 MCP 工具参数错误归一化；畸形 JSON-RPC/协议错误仍由 SDK/传输层按协议处理。

原有业务错误的 content 文本保留，structuredContent.error 补 retryable；FILE_BUSY 建议短暂有界等待、协调写入、重读版本，INVALID_READ_RANGE 说明 endLine>=startLine。retryable 不表示可以原样自动重放写入。审计或输出契约在动作之后失败时，写动作仍标记可能已经执行；读取标记无副作用。

### 两种“截断”分开理解

- run_command/get_command_output：旧 ...Truncated 仍表示本次响应视图不完整，保留限头尾及 tailChars=0 的旧语义；truncationScope=response。
- list_commands：不附带正文，outputIncluded=false；旧 ...Truncated 改按保留的内存缓冲计算，truncationScope=retained-buffer，短日志不再误报。
- 三个工具均提供 outputBufferTruncated、outputHeadBufferTruncated、stdoutBufferTruncated、stderrBufferTruncated，直接表示各保留缓冲是否少于累计输出，与请求裁剪无关。

例如 13 字符短日志只请求尾部 1 字符：查询的 outputTruncated=true，但 outputBufferTruncated=false；列表的 outputTruncated=false，不表示列表附带了正文。输出上限及中段可能丢失的限制保持。

### 暂存与兼容字段

workspace_info.persistentScratchPath 为 `.localbridge-tasks`，仅是工作区相对的建议父目录。scratchPathAllocated=false 表示没有自动创建或预留；用唯一任务 ID 子目录和 QA_OWNER.txt 记录归属。普通文件可跨命令保存；这不是独立权限沙箱，也不能保证别人不删文件。清理只针对自己获授权的子目录，不清空整个父目录。

commandsEnabled/hostShellAllowed 补足旧字段的含义，不替换 commands/shell/commandsAvailable/shellAvailable；hostShellAllowed 表示当前有效宿主能力，仅在命令总开关与 shell 许可同时开启时为 true。git_diff.diffEmpty 是推荐字段，clean 为兼容别名；git_status.clean 包括未跟踪状态。空文件或越尾 read_file 保持 endLine=startLine-1、content为空、hasMore=false，已写入输出描述。

体验版本提升至 **4**。部署后刷新工具元数据/重新初始化；先检查 connection_info。真实配置没有扩大，未开启宿主或桌面权限。

## 测试命令与结果

| 命令/验证 | 结果 |
|---|---|
| 修改前 npm test | 110/110 通过 |
| node --test test/mcp-feedback.test.cjs test/jobs.test.cjs test/git.test.cjs test/desktop.test.cjs | 初轮针对性 37/37 通过（包括两种客户端身份的子用例）；之后故障注入与并发用例纳入全量 |
| 最终 npm test | **121/121 通过，fail=0、skipped=0** |
| npm run check、git diff --check | 通过 |
| Python scripts/arena-mcp.py 连接本机独立真实 SDK MCP 实例 | 体验版本4、批量发现/读写、拼错预览拒绝且文件不变、批处理未执行后续命令、沙箱命令 exitCode=0 |
| 已连接 MCP-test 插件 connection_info | 连接不可用；未拿到服务工具响应，不能复测 ChatGPT 上游错误包装 |

新增回归覆盖严格顶层/hunk、拼错 dryRun 与 SHA 不变、无效命令不创建作业、16 工具未知字段拒绝、校验值不回显/错误详情有界、少量/空/大日志列表、局部查询与缓存截断区别、重复取消的说明/hint/实际行为、忽略 TERM 的宿主 fixture 不延后 SIGKILL、未跟踪文件与空 diff、建议暂存路径不自动创建但可跨命令保存、输出契约故障后的副作用确定性。并发用例在真实文件原子写的 rename 前注入暂停，确定复现 FILE_BUSY，检查其恢复建议与动作未执行标志；胜方完成后，败方原 SHA 必须 STALE_FILE，胜方内容保留。原有路径、权限撤销、跨会话恢复、设备/凭据遮蔽、桌面与隧道回归保留。

测试都使用独立临时目录、临时配置和本机 loopback 实例；宿主模式仅用于专门的受控 TERM 测试 fixture。没有操作用户业务工程，也未启停真实公网服务。当前用户服务 inactive，历史状态文件不代表当前公网可用。

## 两端可重复验证的下一轮场景

先确认版本4、workspace_info 和工具列表。在已授权工作区中选择 `.localbridge-tasks/<唯一ID>`，通过 write_file(createParents=true) 创建 QA_OWNER.txt，保存本轮归属。示例中的 TASK_DIR、SHA、jobId 必须替换，不能沿用报告的旧值。可先阅读 test/mcp-feedback.test.cjs 的 dual-agent 测试作为自动化预期。

| 场景 ID | 操作 | 必须核对的预期 |
|---|---|---|
| R01 预览拼写 | 新建 before 文件，读最新 SHA；apply_patch 使用 dryrun:true；再回读 | INVALID_ARGUMENT，actionMayHaveCompleted=false，内容和 SHA 不变；正确 dryRun:true 同样不变，false 才落盘 |
| R02 嵌套字段 | hunks[0] 加未知字段或把 newText 拼成 newtext | 拒绝且 SHA 不变；检查 error.details.issues 中路径 |
| R03 错误呈现 | startLine=0；startLine=3/endLine=2；未知 jobId；两会话争用同一 SHA | 分别可解析 INVALID_ARGUMENT/INVALID_READ_RANGE/JOB_NOT_FOUND/FILE_BUSY或STALE_FILE；失败不能导致双写；保留脱敏原始响应和客户端包装差异 |
| R04 日志口径 | true；短 stderr+exit 7；约 70KB 输出，按 jobId 比较 list 与 get | 小日志列表不截断、大日志缓存标志为真；列表无正文；限 tailChars=1 不改变 BufferTruncated |
| R05 活跃取消 | run_command 启动 sleep 120，timeoutSeconds=180、waitMs=0，先确认未完成，再立即 cancel 两次 | hint=true；首次请求生效，随后 false；最终 killed/cancelled，不执行 sleep 后标记；若首次调用前已完成，记未充分验证而非故障 |
| R06 Git 语义 | 仅在自建仓库提交基线，再增加未跟踪文件；查 status/diff | status.clean=false；diffEmpty=true、legacy clean=true；有跟踪改动时 diffEmpty=false |
| R07 连续暂存 | 读取建议父路径，唯一子目录写文件；两个独立命令读取 | 工作区文件持续可见；/tmp 的独立性保持；不假设建议父目录已被创建 |
| R08 客户端切换 | 运行中无害作业，在同工作区换 MCP 会话/Agent，list后按原jobId查询 | 同实例原任务可恢复、不重启命令；记录 runtimeInstanceId；这不是进程重启恢复测试 |

每次记录版本、客户端接入方式、runtimeInstanceId、测试 ID、脱敏工具请求/响应与 SHA/退出码，不保存完整 MCP URL、凭据或用户文件正文。客户端若先拦截无效参数，可记客户端拒绝，但服务端拒绝应再通过 raw MCP/Python 验证。测试结束先检查活动作业和归属，再按授权清理自己的子目录。

## 未解决与未采纳

- ChatGPT 外层 RuntimeException/INVALID_ARGUMENT 包装仍需网页新版本调用与脱敏原始响应对照；不能从源码推断平台已改好。
- 没有新增自动分配/删除 scratch 的 API，避免引入清理权限和生命周期复杂度；本轮只提供可执行的目录约定。
- 没有重命名旧字段、取消 SHA 校验、放宽保护名称或沙箱。没有新增 Git 写、rename/delete、交互终端、设备直通或服务托管工具。
- 搜索续页、稳定快照、超大项目压测、断网不确定写入、会话过期/运行时重启后的恢复与长期公网可靠性继续待验证/设计；本轮未通过重启真实设备或公网制造故障。
- 当前仍为内存作业；跨会话可恢复，运行时重启会丢失作业记录。原生 Arena 挂载限制与 Quick Tunnel 生命周期不因本轮工具合同修复而改变。
