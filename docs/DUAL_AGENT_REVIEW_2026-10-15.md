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

2026-10-23 P2当前拆分：**P2-A原型RPC契约核查完成；P2-B可选本机MCP后端与交接已完成，最终针对性33/33、全量388/388通过；P2-C1只读预检/模板/部署与回退执行单已完成（针对性23/23、全量400/400）；C2协调器及C3真实控制组/正式维护接入尚未实施。** 此前P2-A已修复WorkerClient丢失恢复/关联字段与只有空闲超时的问题，补“响应已丢失但命令已执行”的真实本机原型验证，针对性14/14、全量369/369、静态检查通过；P2-A当时未提供MCP适配；P2-B现新增显式注入，但普通start/bridge/lb仍不选择worker。具体结果统一见PROJECT_PLAN最新P2-B节。

#### P2-B具体执行范围：仅本机试验性MCP到worker适配层（已先讨论，owner随后要求执行）

- 仅新增可显式注入的原型后端与独立验收脚本，复用现有worker、Jobs、归档和四个命令工具名称。普通start/bridge/lb入口默认仍为进程内Jobs，不添加可由远程工具/参数切换后端的路径，不安装/启动真实unit或创建账号，不接业务配置/公网/设备。
- 先补worker私有info的workspaceId/root/原授权截止/workerRuntime身份核对，固定一工程、强制沙箱、关闭desktop/host。后端只连接事先创建且owner/权限合格的Unix socket，不自动拉起/替换worker，不因重连延长授权；超时最多600秒，授权取原窗口/预留收尾与worker截止的最早值。
- 原型控制器的**显式本机维护交接**可断开MCP而保留已启动作业；普通close/stop/panic必须要求worker终止。两者必须是不同的本机操作，不能按网络失败/普通SIGTERM猜“维护”。现有正式lb stop/panic与Coding到期不改成detach。
- 归档、jobId、状态/退出码/截断/错误合同保持；worker运行身份单独可见，不把MCP runtime变化或历史归档当进程保活。MCP requestId与worker RPC requestId分别保留，领域错误及uncertain标志不得丢失，断线不重提run。
- 本机多进程验收：MCP控制器A启动无害短作业并显式交接，控制器B通过同一原型worker查原jobId/结果，计数只增一次；补普通关闭/取消/stop/panic、控制器缺席时到期与撤权、worker断开/损坏响应、身份不符拒绝与归档中段分页。不能只测单工具成功；也不能以普通进程退出测试代替systemd控制组中断。
- 清理失败必须报未核实，不能把worker的`stop`接收响应当作进程已退出；真实退出/作业终态需要独立证据。测试只删除自身临时fixture，不取消或迁移现有作业，不为通过测试放宽认证/沙箱/期限。

P2-B已按上述本机范围开发与验证。最终全量388/388，随后仅强化验收脚本和断言：控制器A退出后原job仍pending，B经MCP写release才允许结束；最终针对性33/33与独立脚本均通过，执行后端未变。使用`nice -n 10 node scripts/worker-mcp-check.cjs`可重复运行隔离自验；它会创建并清理自己的小型fixture，不能作为网页插件地址。worker截止晚于外层until减预留时拒绝附着，避免仅在控制器内缩短截止而使独立worker超期；不自动修改授权。错误中MCP requestId与details.workerRpcRequestId分开；清理须回执和原进程退出同时成立，失败明确WORKER_STOP_UNVERIFIED。真实不同控制组、unit归属/退出登录、公开窗口与lb维护/急停联动仍留P2-C单独评审；普通入口未切换，控制器硬退出不保证立即终止worker。最终测试统一见PROJECT_PLAN P2-B节。

#### P2-C1：systemd部署/回退评审执行单（2026-10-23，本机只读与模板，不部署）

本节承接owner要求“执行下一项”，本轮完成只读主机核查、候选worker模板、检查器和自动回归。新增12项及相关CLI23/23通过，串行全量400/400、静态检查和设备245模板语法检查通过；源码/模板前后摘要一致，具体命令、耗时和证据统一见PROJECT_PLAN P2-C1节。P2-C整体仍未完成：当前正式入口没有切换worker，也没有安装/启动lab worker、修改已有unit或启用linger。运行`node scripts/worker-deployment-check.cjs --check`或`scripts/lb worker-plan`可复核；只读取固定unit属性、/proc进程身份/控制组和Linger，不读取工作区token、MCP地址、进程argv、Environment或配置正文，不调用MCP/网络。

**当前实机事实与缺口：** systemd245、hybrid cgroup，manager采用name=systemd层；普通localbridge.service和私有localbridge-tailscaled.service均loaded/inactive/MainPID0/static，候选localbridge-worker-lab.service为not-found。Linger=no。没有活跃控制器/worker可供比较，因此groupSeparation必须unverified，不能把空路径或两个不同字符串当成保活证据。源码lb stop/panic仍只处理原服务/Coding窗口；拆分后新增worker的联动停止尚未接入，是部署阻塞项。

**检查器判定：** 固定三个unit，systemctl只用show，loginctl只用show-user；命令有5秒/输出大小限制。已加载但未运行与未安装分开；运行中的unit须核对InvocationID、PID、UID、bootId、启动tick和/proc实际manager控制组，前后复查防PID复用/状态变化。同组或祖先/后代组均拒绝，memory层路径不作为manager证据；worker直接PartOf/BindsTo/Requires控制器或弱化KillMode也不得认为适合保活。即使“独立运行组快照”verified，survivalTested与workerAttachmentVerified仍false，deploymentReady固定false；它没有验证socket绑定或真实中断，更不是安装授权。exit0只表示本次快照完整，未知/失败exit2，不输出原始错误或传入秘密。

**候选模板：** `docs/examples/systemd/localbridge-worker-lab.service.example`仅供审查：独立用户service、单工程私有prototype.json、Restart=no、KillMode=control-group、SendSIGKILL=yes、TimeoutStopSec=15、RuntimeMaxSec=30min、UMask0077、NoNewPrivileges=yes，无Install或socket激活，无到控制器的反向依赖。真实部署前还须补完整控制器/停机守卫；**单独复制此worker模板不能完成安全接入，不给出现在安装/启动的操作命令。** RuntimeMaxSec只作为相对启动时刻的第二上限，原JSON绝对截止更早时仍必须先停止，重连/重启不延长它。继续同UID+现有sandbox，不宣称严格账号/跨项目隔离。

**选定的部署方向（设计，未作为已实现能力）：** 控制器与worker处于不同、互不包含的受管控制组，两边保留control-group清理；不靠setsid或KillMode=process/none实现保活。worker不以PartOf/BindsTo依附控制器，以免维护时被连带停止。控制器只附着到事先显式启动且身份合格的worker；候选Requisite+After可以要求它已存在，但不能替代运行期间的归属检查或停止联动，不允许自动拉起/替换worker。

| 场景 | 拟议责任与通过条件（尚待C2/C3实现、验证） |
|---|---|
| 浏览器会话关闭/重连 | 保持工作区作业归属，原jobId继续查询；不创建新作业、不改变绝对截止。 |
| 显式本机维护交接 | 先阻止新run并核清进行中的工具操作；核验同worker/工程/原截止后，由本机生成一次性、短有效期的交接许可，绑定boot、控制器/worker InvocationID、工程id/root inode、原截止和nonce。停机守卫只消费本次许可一次；新控制器只接回原worker和jobId，绝不重提run。 |
| 普通stop/panic、期限或撤权 | 必须覆盖交接意图，关闭入口、阻止新run、终止匹配worker作业并核对终态/回执、PID退出与控制组空；只处理已核验归属的固定unit。ACK、MainPID0或端口关闭单独都不算完整证据。 |
| 控制器异常退出/SIGKILL | 不能依赖进程内finally；C2现有本机guard原型，无有效交接许可默认停止匹配worker，已用真实控制器SIGKILL和外部调用guard验证。真实unit停机后自动调用守卫尚未接入，当前正式入口没有这项保证；manager/内核一同退出时不保证守卫执行。 |
| worker崩溃/重启 | 控制器关闭命令入口并明确报告失去执行者；不自动启动新worker/重放命令。已有归档仅恢复确认结果，缺失终态仍报告JOB_INTERRUPTED或未知，不生成exit0。 |
| 最后SSH登录退出/设备重启 | 当前Linger=no，用户manager与unit可能停止；本轮不改变它。独立控制组不等于跨退出登录/重启保活，之后须owner决定并单独验收。 |
| 清理/身份/控制组不明 | 返回未核实并保留私有证据、禁止自动重新公开/切换；不得为清理未知进程而杀同用户所有node/systemd unit。 |

**C2本机实现（2026-10-23，未部署）：** 新增`src/worker-lifecycle.cjs`，只能显式传入已验证的PrototypeBackend与本机manager接口，没有CLI、远程工具、环境变量或正式启动路径选择它。固定目标为`localbridge-worker-controller-lab.service`与`localbridge-worker-lab.service`，不拿业务`localbridge.service`做实验。manager只有注入契约，本轮用替身，不执行systemctl。

| 本机协议 | 已实现行为及边界 |
|---|---|
| 绑定 | 单工程id/root dev+ino、原绝对截止、worker runtime、两端unit/InvocationID/PID/boot/启动tick、互不包含的manager组及control-group策略；真实worker身份由私有RPC和/proc核对。manager必须提供可信快照，不能把本轮模拟组路径当作实际控制组。 |
| 排空 | 原型MCP先关闭新工具准入，再等待已接纳工具（含文件与命令）结束；最多5秒。排空失败转普通停止，不能发许可；只排空工具请求，不等待已启动长命令结束。 |
| 发放许可 | 本机`prepareHandoff`必须拿到正确的detached回执，再复查授权和worker。许可最多30秒且不超过原截止，绑定上述身份与随机nonce；同时检查墙上时钟和同boot uptime，时间倒退/到期不能授权。一次生命周期目录只发一张，不循环续期。 |
| 消费与幂等 | 独立guard对象只消费已退出的原控制器对应许可。consumed记录排他创建；同eventId的明确重试重新核验，另一事件不得重用。记录缺失/损坏/不匹配走停止；没有由网络断开推断维护。独立对象重开有测试，未声称已实现跨真实unit自动触发。 |
| 停止优先 | stop/panic/expired/revoked在等待交接时先写不可撤销stop记录，阻止其他guard放行旧许可；停止原控制器入口及worker，分别核对原进程退出、停止回执与manager的两组为空。stop记录损坏也尽力停止已核验目标，随后报告状态未核实。仅ACK或端口关闭不算通过；触发原因与worker真实receiptReason分别记录，不伪造终止原因。 |
| 身份未知/失败 | 不启动替代worker、不重提run、不按裸unit名杀进程。manager快照最多1.5秒、控制器关闭最多10秒、worker沿用1秒请求+6秒核实；失败返回未核实。manager动作自身还必须按完整expected身份做最后核对并有界，超时Promise不代表底层动作已取消。 |
| 私有状态 | 复用worker私有目录下lifecycle子目录700、少量JSON文件600，不保存token/命令/输出，不复制工程。拒绝符号链接、权限/目录inode变化与超限文件；不自动删除旧状态、清锁或创建新授权。文件排他写入并sync，写入中断造成不完整记录时拒绝保活；不宣称断电事务持久性或同UID防篡改隔离。 |

**本轮另确认并修复P2-B竞态：** 原`startWorkerMcp`把所有结束动作缓存为一个Promise，维护交接等待时后来的stop/panic会拿到detached而不是停止结果。原始新回归2/2失败；现分开维护与终止路径，终止可立即推进并覆盖维护，HTTP关闭独立幂等。增加真实MCP的已接纳run排空和新工具404拒绝测试，保持正常后端及工具接口不变。

**manager契约与尚未接线：** `snapshot()`返回可信的固定lab身份/组快照；`stopController(expected, reason)`和`stopWorker(expected)`必须在动作前再次比较完整身份，拒绝换代；停止后仍须重新快照确认组空及原InvocationID。C2注入替身对真实fixture进程执行受限关闭，实际systemd adapter、ExecStopPost/helper入口、异常守卫的自动调用及生产stop/panic路由均**尚未实现**。C1只读部署检查器仍deploymentReady=false，不能直接安装候选worker模板。本机测试结果统一见PROJECT_PLAN的P2-C2完成记录。

**下一项C3-A（先仅本机准备）：** 将上述契约落成固定lab unit的只读身份检查与有界compare-before-stop执行单，设计独立guard入口及ExecStopPost参数来源、首次绑定/换代/回退，补静态与替身回归；不得把config或token放argv/stdout，不自动安装服务。形成具体文件、摘要、绝对窗口、停止预算和回退清单后，C3-B真实unit安装/启动、中断验收仍单独讨论授权。普通systemctl stop不能默认为维护。

接线前还要处理：新guard进程在worker已退出时的旧回执核查；ExecStopPost仍属于控制器组，不能递归stop自身或等待自身组先空；systemctl查询与停止之间的换代竞态不能冒称原子比较；整体停止预算不能直接沿用现业务unit的15秒。C2的对象重开/替身组空测试没有消除这些真实manager问题。

### P2-C3-A1：独立检查入口与停机守卫接入执行单（2026-10-23，仅本机准备）

**本轮交付：** `scripts/lb worker-guard-plan [--state-dir /absolute/private/worker-state]`。默认读取`~/.local/state/localbridge-linux/worker-lab`，不创建它；未准备绑定时返回WORKER_GUARD_STATE_NOT_FOUND、exit2，是当前实机预期。`--help`和错误选项不检查主机，不回显输入值。它是**只读检查入口，不能作为ExecStopPost执行器安装**。

- 复用C2的700目录/600文件检查，从lifecycle/binding.json重建工程、原worker/控制器身份与原截止。重新检查固定lab角色、group相互关系、boot、inode格式；固定读取stop/permit/consumed及worker-stopped.json。读取前后核查目录和记录变化，不读prototype.json/token，不连接Unix RPC，不attach后端，不消费许可、不写记录。
- 复用C1的固定unit/proc检查，查询仅限lab controller/worker，systemctl只用show；单次查询1.5秒、输出64KiB，活跃unit检查两次身份与UID/manager层。普通worker-plan仍查询原固定三个unit、维持原5秒预算。读不清进程或观察期间身份/记录变化时快照失败，不自动杀进程或启动替代者。
- 旧回执必须匹配原runtime/workspace/deadline/PID+boot+启动tick、jobsIdle及真实终态，并独立确认原执行进程已退出。**回执+旧PID退出不证明控制组空**；groupEmpty为null、groupsVerifiedEmpty=false，始终deploymentReady=false/executable=false。worker仍活着时，即使有一份声称成功的回执也不能核实停止。
- 单独区分unit缺席、没有InvocationID、换代、同代inactive与同代running；不把inactive空ControlGroup或MainPID0当作清理成功。守卫位于目标组/其子组/祖先组、manager层不同、宿主根组、弱化KillMode/NoNewPrivileges、自动Restart或worker依附controller停止关系均不得生成可执行结论。
- 交接许可即使看上去新鲜，也仅返回LIVE_AUTHORIZATION_REQUIRED；本工具不读当前配置，**不具备重新核验授权的能力**。有停止标记、许可过期/消费/错绑或原截止已到时规划停止；归属未知则要求复核。任何decision都只是执行单，不触发动作，也不延长原授权。

**拟议接线方向（设计，尚未实现/安装）：**

| 部件 | 拟议职责与限制 |
|---|---|
| 控制器stop后通知 | ExecStopPost只做短时、非阻塞通知，不在自身组内循环等组空，不同步stop自己，不按网络掉线猜维护。通知只带固定私有登记位置/事件，不带token、命令或URL。 |
| 独立guard | 候选`localbridge-worker-guard-lab.service`位于独立且不重叠的组，Restart=no；控制器退出后，在原截止和一次性许可边界内重新检查。A1当时尚无执行helper；A2已补注入manager原型，仍无可安装的真实执行器，不能用只读工具替代。 |
| 活跃worker路径 | 由执行guard进行有限RPC握手和当前授权复核；没有有效许可默认停止匹配的原执行者。丢失run回复只查原jobId，不重新提交。 |
| 已退出worker路径 | 使用本轮离线绑定/回执读取能力，继续检查实际旧组和旧进程；不因attach失败重建worker，也不凭receipt宣布组空。 |
| 换代保护 | 必须先确定本机登记的独占生命周期与目标停止方式；两次show不是原子compare-and-stop。裸unit名stop存在换代窗口，本轮执行单明确atomicCompareAndStopAvailable=false，不给出可复制即执行的停止命令。 |
| 最终核实 | 独立guard或更外层owner在控制器结束后验证旧PID、旧组及回执。guard自身仍运行时，不要求guard自己的组先空；它的进程/组回收由调用它的更外层owner/manager核对。 |

选择独立guard的理由是避免在controller的ExecStopPost里等待controller所有清理先完成。systemd文档明确ExecStopPost参与Before/After排序，而systemctl的`--no-block`只等待请求入队，不证明目标已启动/完成；因此通知ACK不能用作停止完成证据。此处是基于文档的接线设计，设备仍是245，在线手册较新，尚未验证本机真实调度。[systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)、[systemctl](https://www.freedesktop.org/software/systemd/man/latest/systemctl.html)。

**预算草案（不改变现有服务）：** 通知1秒、初始快照6秒、等原controller退出15秒、worker停止15秒、最终快照6秒、回执核实3秒、余量5秒，共51秒；候选独立guard上限60秒。只读工具展示这份估算，**没有安装60秒unit，也没有将文件系统I/O变成可取消操作**。执行helper须有外层真实runtime约束并测算最坏情况；不能把这整个流程塞进现业务15秒TimeoutStopSec，不得延长worker原绝对截止或重提命令。

**之后的顺序（A2本机原型已完成）：** 独立执行helper已通过注入manager验证，见下节。真实manager缺失，不能直接安装。先评审真实lab实例换代互斥/停止策略、硬预算和回退，再单独申请C3-B真实unit窗口。

**C3-B候选执行/回退清单（未执行）：**

1. 复核owner维护授权、设备负载、原业务无干扰；拒绝既有lab文件/锁/身份不明，不改业务MCP/daemon/QA、账号、linger或公网。
2. 私有单工程、小型合成文件、原绝对截止及新鲜身份绑定；固定worker/controller/guard文件摘要，保留原unit状态和自己创建文件清单。controller/guard不自动拉起缺席worker。
3. 验证同worker/原jobId一次执行；依次验证维护、普通停止、panic、控制器硬退出、期限/撤权，记录真实PID与实际组成员/退役。任何ACK、MainPID0、receipt或空字符串单独均不够。
4. 失败后冻结新入口和新run，仅处理仍可核验的本次generation；不能按裸名字清理换代实例或杀同用户所有node。清理不明则标为未核实，不自动公开或恢复。
5. 保存项目改动/归档与失败证据；只移除本次创建且摘要相符的lab unit/登记，核对原PID、实际组、socket和端口。最后从外层确认guard自身退出，原业务恢复另按既有授权。

**C3实际本机维护验收门槛（须单独授权）：** C2测试、代码/模板摘要和具体回退单齐备后，再申请一个有绝对上限的本机窗口，使用固定、隔离的lab controller/worker unit验证归属、一次受控维护中断、普通stop/panic、控制器硬退出、到期/撤权及控制组回收。只用自己创建的小型fixture，普通服务/业务权限和公网不变；不自动以“继续开发”代替真实unit安装/启动授权。

**部署与回退顺序（不在本轮执行）：**

1. 记录正确unit/进程/boot与源码模板摘要；确认业务无运行作业且维护范围已获授权，拒绝身份不明或既有lab unit/锁冲突。单工程、原截止和临时凭据均需绑定，不复用未知配置。
2. 先仅本机运行lab worker，再核对私有socket/实际控制组/原截止，再启动独立lab控制器；通过完整停止矩阵后才考虑正式后端切换。worker或MCP启动失败都不自动改权限/启动公网/延长截止。
3. 失败时先阻止新动作，按核验归属终止本次控制器和worker；保存真实终态/未核实状态，核对原PID、控制组、端口及临时凭据撤销。保留工程改动和已确认归档，不能用清空日志掩盖未知作业。
4. 只撤销本次安装且摘要相符的lab文件与自己创建的临时登记；不要删除业务unit、Tailscale身份、其他作业或全局配置。默认进程内后端保持可选；回退不会自动恢复公网，恢复原服务另按既有明确授权进行。

依据：[systemd.kill](https://www.freedesktop.org/software/systemd/man/latest/systemd.kill.html)说明control-group会清理unit组内剩余进程；[systemd.unit](https://www.freedesktop.org/software/systemd/man/latest/systemd.unit.html)说明PartOf/BindsTo的停止关系；[systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)说明ExecStopPost可覆盖异常退出后的清理。在线文档是较新版本，不能直接等同设备245；本轮用设备245的systemd-analyze做隔离语法验证，实际控制组/停机守卫仍待C3验证。

2026-10-22 P1之后的P2候选执行单（设计记录，未作为实施授权）：先复用Jobs/受限归档与本机worker原型，在**独立临时配置、loopback、无公网**环境验证可选命令后端，默认正式MCP继续使用进程内Jobs。先保持单工程、强制沙箱、600秒命令上限及原绝对授权截止，不同时引入账号/设备直通/TaskStore/长期无人值守。现有原型的“一小时以内独立授权”不能直接当成正式公开窗口的授权，候选后端必须接受外层更早的截止与预留收尾。

| 场景 | P2候选语义与必要证据 |
|---|---|
| 普通MCP会话断开 | 沿用当前工作区归属，原jobId查询，不重放。 |
| 本机明确的控制器维护交接 | 仅在原授权仍有效且worker身份/同一root+workspace绑定可核验时继续；新控制器查原jobId，计数文件证明只执行一次。不将现有lb stop改成保活，也不依据进程消失猜测授权。 |
| stop/panic、Coding到期、撤权、身份变化 | worker必须独立终止对应作业并记录真实终态；控制器不在线也要生效。安全清理未确认时返回失败，不假成功。 |
| worker或设备重启 | 不自动重跑，按现有归档暴露已确认结果或JOB_INTERRUPTED；禁止生成假的exit0。 |
| 运行时身份 | 保留MCP runtime与原命令来源的含义，另显式标明worker/backend身份；归档恢复与运行进程恢复必须有不同字段/证据，不能只比较sourceRuntimeInstanceId就宣称保活。 |
| 进程/系统集成 | 最终需要与MCP不同的受管控制组；KillMode=control-group下只加setsid不能保活。真实用户unit、依赖和维护交接须先讨论，临时原型测试不等于已安装或已批准。 |

实施顺序候选：先命令后端接口与契约等价测试，再本机控制器交接/撤权/到期/失败恢复矩阵，最后提交真实控制组与lb stop/panic联动的可复查部署/回退方案。P1当时仅简化入口；P2-B现已新增仅本机显式后端和多进程交接自验，正式服务接入仍待评审。硬隔离和设备管理继续单独评审，不借P2扩大范围。

第4项若要求**生产服务重启后命令继续跑**，Controller应负责MCP/鉴权/审计，独立worker负责进程组与日志；任务由workspaceId+root身份+jobId绑定，Controller断连只查状态、绝不重提。上述本机原型已获批准并完成；生产拆分仍需进一步评审。停止/panic/公开到期/权限撤销必须同时终止worker对应作业，不能因“保活”绕过急停和授权。需要真实验证普通控制器重启与用户stop/panic的不同语义、孤儿进程、撤权和协议升级；本次没有修改现systemd控制组或主服务生命周期。

第5项建议与worker一起评审：独立非sudo低权限身份、项目唯一可写挂载、Demo/SDK显式只读挂载、凭据与状态目录不挂载、网络显式策略；设备先无直通，之后仅按任务挂载确定的camera/render/NPU节点及所需组。特权服务动作由独立受限broker固定白名单提供，不给通用sudo或任意systemctl。独立身份本身还需要挂载/网络/资源限额配合，不能仅凭换UID宣称已强隔离。src/execution.cjs/device.cjs/tasks.cjs仅可作为草案参考，需先验证实际RK3588驱动、SDK与IPC边界，不直接注册为可调用能力。

当前不会创建用户/服务、改sudoers/设备组、开放节点或放宽host模式；现有600秒上限也不取消，长构建优先分阶段。公网入口/服务期限/linger继续最低优先级。进入生产worker阶段前，应进一步确认系统服务/身份授权及真实急停/到期联动，再实施并在停用QA中回归。

### 下一轮重复验证（保留R01–R24，新增）

- **R25 / ENV-R4-01**：本机qa-check无需公开授权；网页仅在owner后续启用QA时测试同root下文件/搜索/BOM/补丁/Git和命令联动，QA停用期间不得写业务root替代验收。
- **R26 / C-LB-003**：helper1.3 diagnose与原始--raw-result、网页连接器同缺失文件对照，保留error.code/requestId/外层码与runtime/source；有桥接故障先查入口和已有job，不重提副作用。
- **R27 / 长日志**：确认体验8且resultArchive.available=true，在获授权工程执行有中段标记的有界输出；先核对内存截断，再logOffset=0按nextOffset分页，确认中段、totalBytesKnown/truncated/hasMore，不把缓存截断等同归档丢失。
- **R28 / 任务恢复**：先用test/job-history-mcp.test.cjs验证临时重启与不重放。真实服务重启须owner维护窗口且检查无运行作业；恢复时核对旧sourceRuntimeInstanceId、新runtime、historyRecovered和退出码。无终态JOB_INTERRUPTED只能报告不确定并检查工程，不能自行重跑。
- **R29 / worker原型（仅本机）**：scripts/lb worker-check验证独立控制器进程退出与新控制器接续；node --test test/worker-prototype.test.cjs另验证原型stop/panic/到期/撤权/认证/遮蔽。当前网页不提供worker入口；不能要求Arena/ChatGPT通过现有生产MCP复测保活，更不能擅自重启线上制造测试。

- **R30 / MCP-worker受控交接（仅本机）**：`nice -n 10 node scripts/worker-mcp-check.cjs`和`node --test --test-concurrency=1 test/worker-mcp.test.cjs`；核对不同MCP runtime/相同worker runtime、原jobId、计数一次及非零退出码→最新version修补→重新验证；另验stop/panic/普通SIGTERM、原截止、撤权、丢回复不重放、双requestId、归档分页与假ACK不成功。正式网页入口仍不提供该后端，不能用公网/真实unit替代本机范围。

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


### P2-C3-A2：独立执行守卫与协作租约原型（2026-10-23）

入口为`src/worker-guard.cjs`的代码注入API；`scripts/worker-guard-run.cjs --help`仅说明原型，无manager时默认exit2，在读取私有状态前拒绝。没有从argv/env动态加载manager，没有真实systemctl动作，也没有接入普通lb或MCP远程工具。

1. 活跃原后端在退出前建立私有登记：原绑定hash、完整授权指纹、原socket dev/ino。退出通知只写固定guard-event.json，UUID事件绑定登记和原代；清理窗口60秒，原worker授权截止独立保留。固定元数据不含原始token/命令/输出，不复制项目。
2. 独立guard检查当前boot、真实自身manager层及与目标组不重叠、私有文件/目录/原代。取得代码注入manager的协作租约后，等待原controller真正退出；活跃worker必须重新核对当前配置/权限/root/socket及RPC身份。没有有效一次性交接则收尾原代；stop/panic/到期/撤权优先。已退出worker仅核查原回执与真实旧PID退出，不重新attach/创建worker。
3. snapshot/stop均携带同一租约和完整expected原代；动作前再次检查，迟到/超时回调不得触发后续动作。**协作锁不是systemd原子compare-and-stop**，无法约束绕开它的同账号调用；没有解决真实manager的换代窗口，不能包装裸unit名stop为安全部署方案。
4. 私有claim、result、finish分开：先留结果后确认租约释放/隔离。未知动作/结果写失败/finish未知保持unverified并要求隔离；完整已成功事件重试仅只读复核，不重复消费/停止/运行命令。缺完成标记或未核实结果拒绝自动接管。若完成标记在已核实释放后写失败，保留不完整状态，不谎称锁仍持有。
5. 运行预算上限60秒、manager普通调用1.5秒、controller等待15秒，RPC与receipt轮询有界，壁钟和boot时钟共同约束；finish另留预算。仅缩短测试预算可注入。异步超时不代表底层操作被取消；真实外层unit硬超时、guard退出后组回收仍待C3-B设计/验收。

新增20项回归覆盖独立进程交接、同jobId接续且counter仅一次、停止/急停/撤权/到期、控制器硬退出、旧worker配置/socket缺席、重复只读复核、换代/迟到回调/时钟倒退/坏事件/不完整claim/完成ACK和落盘失败。真实Unix worker/MCP与实际PID检查已执行；manager/cgroup为空证据为替身。最终命令、计数与私有原始日志索引见PROJECT_PLAN的C3-A2记录。

**下一步评审输入：** 固定lab unit是否允许所有启停/换代均经过同一owner；若不能约束非参与者，如何拒绝自动stop而保留可诊断的未核实状态；真实实例停止句柄/外层期限及未知动作的人工回退。未形成可接受方案前不提供可安装自动执行器，不把控制器ExecStopPost直接连本原型。普通生产入口仍为进程内Jobs。


### P2-C3-A3：真实manager接线决策评审（2026-10-23，未部署）

**本轮结论：** 固定lab服务名不能被描述为“绑定某一InvocationID的停止句柄”。当前A2只适用于代码注入manager；不将它直接套一层systemctl后投产。现有`lb worker-plan`新增stopPolicy，明确realManagerImplemented/automaticUnitStopAllowed/atomicCompareAndStopAvailable/fixedNameGenerationRaceResolved均false；是源码评审说明，不是每次运行探测systemd新能力，也没有执行停止。

**设备与依据：** 本机systemd 245.4-4ubuntu3.24、hybrid，真实manager层name=systemd-v1；只读调用已有用户manager的Introspectable.Introspect，禁止自动激活，3秒预算，只保留选定方法签名与XML哈希，不读Environment或任意unit属性正文。本机StopUnit输入ss、输出o；GetUnitByInvocationID输入ay、输出o；KillUnit输入ssi；StartTransientUnit输入ssa(sv)a(sa(sv))。方法存在不表示已经调用或验证其运行效果。和[systemd v245源码接口表](https://github.com/systemd/systemd/blob/v245/src/core/dbus-manager.c#L2291)相符；新版本在线手册不代替设备实测。

**为什么现有补丁不足：** A轮show得到旧InvocationID，B轮重启同名unit，A再按名字stop时会操作B。再次show只能缩小窗口；GetUnitByInvocationID得到的是unit对象路径，不能推导出“附带旧InvocationID前置条件的停止”；RefUnit保留unit引用，不能据此保证一次运行不换代。按裸PID或读取cgroup.procs后逐个kill也有PID复用/子进程逃逸/组路径重用问题，不能作为等价安全回退。租约只约束遵循它的入口，不是同UID恶意进程的安全边界。

| 路径 | 具体行为 | 结论 |
|---|---|---|
| A：保留固定名，只有原RPC自动停止 | 钉住原socket/runtime/PID/授权，RPC失效、组残留或归属变化时返回unverified；禁止自动按名字兜底stop，保留原worker自身绝对期限。 | 可以保持拒绝误停的边界，但无法保证所有残留子进程及时回收，不满足正式stop/panic交付门槛；可作为诊断阶段，不宣称保活完成。 |
| B：每次执行实例专属临时unit，推荐先离线原型 | worker/controller/guard分别使用生成并登记的受限随机实例名；工作进程不随控制器换代；禁止自动Restart、旧名重用或静默重新创建。所有受管启停经同一owner登记/锁，超时动作隔离，不自动解锁接管。 | 减少受管流程之间误停新实例的风险，适合下一阶段；仍不是原子StopUnit，无法防同UID/root绕过owner重启同一名字。须先确认这个信任边界，不能保证强跨用户/跨项目隔离。 |
| C：独立身份/专用broker或更强隔离 | 将设备管理总线和执行身份分开，收紧D-Bus/文件/挂载权限。 | 更强边界但涉及账号、系统策略和较大架构调整，本轮不实施，也不以此拖延当前本机功能。 |

**推荐B的具体离线实施单（待owner确认，不是已授权系统操作）：**

1. 新增仅本机的v2 lab实例描述，严格限定三种角色前缀+随机标识+`.service`，不接受外部任意unit名；绑定实际InvocationID、boot/PID/tick、worker runtime、root inode、workspace及原绝对截止。v1固定名绑定和已有测试保持兼容；禁止把v1自动升级为可执行v2。
2. worker与controller分组，controller可在原worker授权内更换，guard独立组且不等待自身组变空。一次仅一个lab worker；只新增小型私有状态，不创建/复制工程工作区。完成记录和有界清理绑定本次实例，未知状态不得按前缀批量删除或杀同用户进程。
3. 先用注入manager验证命名碰撞、旧名重用拒绝、未登记名字拒绝、控制器换代、停止前换代、迟到ACK/租约持有者退出、原截止和失败回退。此阶段不调用StartTransientUnit/StopUnit/RefUnit、不新增unit文件、不联网/公开，不切普通Jobs。
4. 真正manager适配与实机实验另列维护单：所有启停经owner、实际cgroup成员核对、原jobId和计数一次、停止矩阵、guard硬退出及旧实例无残留；需要新的明确维护授权。若同UID外部调用无法排除，归属不明时拒绝自动stop并报告，不将B宣传为强安全隔离。

**预算与自动收尾约束（后续实机门槛）：**

- 原授权截止不变，worker自身到期定时器必须独立生效；启动时RuntimeMaxSec按剩余期限向下约束，不用固定30min替代更早的绝对截止。RuntimeMaxSec不是整个退出过程的墙钟上限，后面还有TimeoutStopSec/SIGKILL与不可中断I/O，不能承诺任意内核状态下瞬间退出。
- 独立guard逻辑预算最多60秒，外层候选RuntimeMaxSec=60秒、TimeoutStopSec=5秒、KillMode=control-group、Restart=no；外层owner至少预留70秒观测窗口，最终是否组空由真实组/进程核实。该数值是待测设计，不是本轮安装参数或强退出保证。超时语义已对照[systemd v245服务手册源码](https://github.com/systemd/systemd/blob/v245/man/systemd.service.xml#L513)，实机未触发任何期限实验。controller的ExecStopPost只通知，避免与guard形成排序/等待环。
- stop/panic/撤权/到期优先写原绑定终止标记、关闭该控制器入口，再停止可核验的原执行者；授权已撤销时不得为了清理重新取得新token。动作超时不代表已取消；冻结新run/换代并保留证据，禁止自动续期、重放、恢复公网或接管未知租约。
- RPC失败/回执缺失/旧组残留均unverified，不把ACK、MainPID0或空ControlGroup当作退出证据。失败回退只撤销本次已核验入口/凭据，保留工程改动和归档；没有可核验目标则停止自动动作，交owner处理。回退不启动普通服务或Tailscale。

**本轮执行与限制：** 只读方法签名核验、现有worker-plan报告改进及相关串行回归；没有真正停止/创建unit、修改持久配置/账号/linger/业务/QA，没有公网测试。测试命令、实际数量及证据索引见PROJECT_PLAN的C3-A3节。候选B改变私有实例模型和生命周期，依owner“重大架构/安全机制变更先讨论”的要求，下一步需确认后才开发离线v2原型，不自动进入C3-B。


### P2-C3-A4：v2实例登记与注入manager（2026-10-23，仅离线）

Owner已明确同意A3的B方案先做离线原型。本轮新增`src/worker-instances.cjs`，没有真实systemd驱动或远程工具；v1的严格固定名绑定保持不变。调用方显式提供既有私有目录、原boot/runtime/root inode/授权hash及原绝对截止，不能把这个代码API当成授权工具或自动恢复服务的入口。

**登记契约：** version=2；三个角色仅内部生成受限随机unit名，不接受外部任意名。先allocate保留名字，再bind不可变的InvocationID/PID+boot+tick/组路径/层级，实际启动未实现；同角色只能一个未退役登记，worker在本账本中永不重新分配。旧名字和InvocationID保留作为拒绝重用依据。manager以三种角色的登记generationId取得原代；注册缺席、身份变化、组关系不合格或原scope改变均拒绝，不隐式创建替代者。

**存储与并发：** 不复制工程，仅一个700私有目录内的600 ledger.json/lease.json，更新暂存ledger.next；账本64KiB和32条登记上限，达到上限拒绝，不删除旧名循环复用。文件O_NOFOLLOW/owner/单链接/有界读取，O_EXCL租约+文件/目录sync。账本另存execution.active/complete，消失的lease文件不是自动恢复许可；未知持有者、晚到ACK、进程退出均不自动解锁。没有对恶意同UID/root的文件修改或总线访问提供隔离，也不保证硬件断电或不可中断I/O下的强退出。

**动作契约：** driver仅由本机代码注入，只有inspect(expected)/stop(expected)，没有启动、命令重放或任意target接口。stop前后核对完整原代；driver必须在实际动作边界比较expected。读取超时/换代/ACK但旧组仍非空/完成确认失败时标为未核实，拒绝该lease后续动作。finish成功也会重新观测各登记；先记录complete再删除租约。已核实完成后的unlink/sync失败与未知在途动作不同，不谎称所有失败都意味着锁文件仍在。真实adapter最终仍需外层owner核实guard退出，不能在守卫自身组中等待自己清空。

**授权与截止边界：** 原截止/授权摘要不可在同账本中替换；到期拒绝新allocate/bind，清理原代有独立最多60秒动作预算。该摘要仅用于作用域一致性，v2管理器不读取实时业务配置，也没有命令执行能力；真正事件接线还要复用A2的当前授权与停止优先验证。默认进程内Jobs、v1 C2/A2和600秒命令上限不改变。

**实测与剩余接线：** 新回归含真实独立进程退出后lease拒绝接管；另用真实loopback MCP/Unix worker及实际PID运行一次门控命令，旧controller维护退出、登记新名字、原worker/jobId继续、计数x仅一次，最后清理自身fixture。unit/group/调度是注入证据，不是systemd；本轮不提供可安装unit或可执行管理CLI。数量、命令和原始日志索引见PROJECT_PLAN的A4节。下一步在已批准的离线范围内实现显式v2事件适配与完整停止矩阵，避免把只改schema当成完成集成；真实unit实验仍单独讨论。


A4最终验证：10月23日八文件针对性132/132、全量487/487通过，源码/权限前后相同；22项新增v2回归纳入两者。10月25日恢复收尾时确认全量已在23日正常结束且当前源码未变，因此不重复全量；重新只读核查实际unit名/端口/临时目录并更新静态/文档检查。两种日期/启动周期分开记录，不把本机模拟组状态描述为真实systemd结果。详细耗时和私有证据索引见PROJECT_PLAN A4。


### P2-C3-A5：v2事件适配和停止矩阵（2026-10-25，仅本机注入driver）

`createInstanceProtocol({registry,manager,generations,stateDirectory})`显式构建v2绑定；manager必须由同registry创建。prepare(realBackend)核查原授权指纹/运行身份，建立C2风格的严格v2绑定和私有登记，返回一次性交接issuer；writeEvent写有界事件；runEvent复用原A2的预算、当前权限/配置/socket钉住、终止优先与结果/完成确认。不存在新增远程工具、环境变量/CLI切换或默认后端选择。

v1的固定名schema、默认lifecycle目录和默认runner保持；v2单独存于`lifecycle-v2-<controller-generation>`，名字必须与登记的三种role/generation完全对应，不把名字映射伪装成v1。共享生命周期类显式接收v2许可/unit schema，默认仍为v1。元数据无命令/原token；沿用原有有界私有记录，新增目录数量受32条登记上限约束，不复制工程。

重要跨层修复：issuer交接期间持有v2 lease，terminal事件必须先落原绑定stop标记，再等manager；否则只在锁后写标记会错过许可发布检查。quiesce中panic的真实本机回归已验证：无permit落盘，原进程/作业停止，旧回执与v2观测全核实后才释放。重复已有事件写入先拒绝，不得额外落stop标记。成功事件重试使用readonly租约观察已退役原代，禁止任何stop与再次许可消费；初次终止处理允许幂等核对已退役原代，所有expected身份仍由driver动作边界核验。

新增回归含真正独立guard进程、真实MCP控制器/Unix worker接续同jobId与计数一次，另有stop/panic/撤权/到期/SIGKILL/变权/换代/伪协议拒绝。guard的组、unit身份与停止调度由注入driver模拟，不能宣称真实systemd控制组隔离、自动启动通知或公网通过；最终测试计数/命令及私有证据见PROJECT_PLAN A5。

后续是受限原生driver的本机代码与具体lab执行/回退单；默认不执行真实方法，旧入口不变。真实unit创建/启动/停止、自动触发和外层guard退出核查仍另需维护授权。协作租约不约束同UID/root绕过owner，systemd245的StopUnit仍没有expected InvocationID条件，前后查询不是原子保护。


A5最终结果：九文件针对性144/144（165.72秒）、全量499/499（463.47秒）通过，fail/cancelled/skipped均0，源码/权限前后及两轮之间一致；静态/最终diff通过。普通MCP/daemon inactive、三个正确名称的lab unit未安装，相关端口无监听、临时目录0。完整日志/命令/收尾索引集中在PROJECT_PLAN A5，不将独立本机进程+注入driver描述为真实systemd/公网验收。

### P2-C3-A6：受限原生driver与后续lab执行单（2026-10-25）

已实现`src/worker-systemd.cjs`，显式注入v2 manager；默认只读，默认Jobs/管理CLI/公网未切换。完整代码决策、最终测试与证据索引集中在PROJECT_PLAN A6。新增本机代码不是开机自启，也不是已授权实际StopUnit；worker-plan仍是只读生产接入评审，其realManagerImplemented=false指完整可部署manager仍未交付，不能据此误认为A6源代码不存在。

适配范围仅为本项目登记的生成unit、当前用户管理器树、原boot/root inode/InvocationID/PID启动标记/UID/manager cgroup。实际停止另须allowStop和本进程活动租约/选中generation；无命令行或MCP参数可启用。单次操作1秒总预算，最多128个组目录/64KiB单条文本；systemctl使用固定可执行路径和argv，无Shell。默认只读API可单独复查scope，所有未知状态拒绝，异常文本不会回传原生stderr。

同代残留组不等于已停止。unit接受stop、MainPID=0、父组cgroup.procs为空都不是完成证据；必须核实旧PID不再运行、对应真实manager层旧组和后代为空。协议仍需C2的真实worker停止回执/jobsIdle等证据，driver不代造回执。已删除组或inactive清空InvocationID只证明结合登记的旧PID/组已不运行，不声称重新读取到旧InvocationID。替身测试不等于实际systemd行为和时限验收。

**尚存限制：** systemd245 StopUnit没有expected InvocationID的原子条件（[v245 manager源码](https://github.com/systemd/systemd/blob/v245/src/core/dbus-manager.c)）；生成名字禁止重用+协作租约仍不能约束同UID/root绕过owner。1秒内尚未确认完成的stop将隔离而非重试，已入队动作可能稍后完成；未来真实lab须实测此保守预算并评估是否需要在既有60秒总预算内专门划分停止等待阶段，不能为了通过而跳过组空检查。RuntimeMax属性静态值也不能证明运行实例沿用原绝对截止，必须在启动编排中限制剩余时长。

**下一步本机编排与未来单次lab执行/回退清单（不是现在运行指令）：**

1. owner生成一套worker/controller/guard独立名字；小型临时配置固定原截止、工作区inode、源码与运行身份；不复制工程、不新增公网/业务可写范围，不沿用固定lab名字或旧租约。
2. 编排器仅构造并验证受限临时unit参数：独立组、无Restart、私有umask、原剩余RuntimeMax；guard独立外层硬期限。原生driver运行在被管理三组之外的owner，guard使用受限owner通道；禁止从自身组直接stop/核验自己的退出。owner通道与launcher均未交付。worker/controller完整身份读回后登记，guard就绪后才允许控制器接任务。启动失败逐个核实自己的原代再回收，不按名字盲stop、不接管未知实例。
3. 先替身验证创建/登记间失败、超时迟到、重复启动/名字冲突、guard缺席、租约未知、scope变化及有序回退；再复用本机MCP验证同jobId接续和stop/panic，不自行改变普通入口。
4. 待上述代码就绪，提交一次具体本机维护范围再获授权；此后才调用真实StartTransientUnit/StopUnit。只用合成命令验证分组、一次性交接、终止优先、硬退出、到期和残留检查；不启用真实公网、系统账号、linger或持久unit，不因“继续开发”自动执行。
5. 收尾只处理本次生成原代：RPC终止/回执、旧PID、每个旧组及unit状态分别核验，记录证据、撤销临时凭据，核实无运行作业才删除自己的fixture。不能核实则保留私有记录并报告未完成，不自动重启、续期或重放。
6. 本机实测通过后再讨论普通bridge/lb接入；Cloudflare与Funnel只改变传输，文件、命令、Git、归档、权限和终止规则使用同一套服务实现，避免针对平台分支。

A6最终结果（10月25日执行、10月26日复核）：针对性165/165（166.547秒）、全量520/520（471.541秒），fail/cancelled/skipped均0；源码/权限前后及两轮之间一致，当前版本再核对一致。静态/差异检查通过；另有真实systemd只读“合成登记目标不存在”的路径检查，不冒称真实停止。10月26日原服务/daemon仍inactive，无v2临时unit/相关监听或fixture残留；未开启公网或自启。命令、限制与私有证据统一见PROJECT_PLAN A6。

### P2-C3-A7：短窗口启动编排与剩余运行时问题（2026-10-26）

新增`src/worker-launch.cjs`，只由本机代码注入driver，默认没有原生start执行器。固定原context/生成名、持久owner与阶段、worker/guard/controller顺序、二次ready核验、admission门禁和已知原代的逆序依赖回退已实现。原manager在有启动记录时只接受admitted；旧无启动记录的v1/v2流程保持兼容。具体代码、测试计数/证据统一见PROJECT_PLAN A7，不重复建立新报告。

start必须返回读回的完整原代描述，ready必须证明同代、原runtime/授权/期限及控制器未接任务，admit也必须回读同代；accepted=false仅表示确认没有实际派发，其他异常/迟到/未知ACK不自动重试/清理。AbortSignal不能取消已经入队的外部动作，必须由将来的实际driver在动作边界核验；未知状态持久保留，跨进程不抢占。回退只处理已登记原代，guard最后，使用execution lease与停止后真实组空证据，不读命令行/令牌、不按名字stop未知对象。

**必须先解决的运行时矛盾：** A6的guard RuntimeMax=60秒是处理事件的候选硬预算；若在worker启动时将它作为普通常驻守卫启动，长于60秒的任务会失去守卫。本次明确限3～60秒lab窗口，长窗口启动前拒绝；普通MCP不受这个新实验API限制。正式运行时还缺独立owner通道、待命→事件执行状态、admission前生命周期登记与owner/guard自身退出的外层验证，A7未整体交付。

评审可比较“外部owner在事件时创建一次性guard”与“具备明确启动/就绪阶段的守卫”两种方案。不能仅改RuntimeMax常数解决。systemd v245明确区分启动超时和active运行期限，notify还允许EXTEND_TIMEOUT_USEC延长它们，因此不能未经约束把notify等同于硬期限（[v245 service手册](https://github.com/systemd/systemd/blob/v245/man/systemd.service.xml)）。本轮未选择/实现该新生命周期架构、发送notify或调用真实unit方法；应形成具体的owner崩溃/抢占/停止/期限矩阵再讨论。

17项新回归包含真实三子进程、私有worker RPC、loopback MCP文件写入/沙箱命令/新会话同jobId与计数一次；guard职责/控制组/unit身份由fixture模拟。不能把它描述为真实StartTransientUnit、跨控制器进程重启或公网通过。权限、原Jobs、业务/QA与Tailscale状态保持。

A7最终本机结果：十一文件针对性182/182（185.711秒）、全量537/537（492.280秒）通过，fail/cancelled/skipped均0，源码/权限前后及两轮间一致。静态和最终diff通过，实机只读核对原服务/daemon保持inactive、无v2 unit/相关端口/fixture残留。原始日志、命令与私有索引集中在PROJECT_PLAN A7；没有真实systemd启动/停止或公网动作，长窗口运行时与正式后端接入未交付。

### C3-A44：短窗口对照及拒绝日志修复（2026-10-30）

独立子进程复现了默认process.stderr.write异步error不受同步try/catch保护：关闭stderr后原exit1且未到清理标记。默认拒绝writer改用fs.write回调消费fd失败，保留一次性报告/隐私过滤/原格式、无stdout回退或重试，不改门禁与截止。补4项关闭/断开pipe/正常输出回归，另补三模式各一项截止观测与一项正常登记验收；观测明确记录ACK数而非假称握手通过。

两组对照7/8（38.560秒）、6/8（36.852秒），失败仍为原严格500ms前置；三策略正常登记共6/6。六次短窗观测仅3次有两ACK，另3次guard在paused核验期间因共同原截止关闭；没有公网参与。日志缺陷与历史短窗失败因果未证实，不能据修复宣称性能根治。最终相关八文件302/302（51.896秒）、静态检查通过，不掩盖两组窗口失败。无取消/跳过；具体ACK/时序表、真实命令与私有证据见PROJECT_PLAN C3-A44。下一C3-A45仅本机细分核验I/O成本，维持原权限、额度和期限；未接普通MCP/Jobs、启停真实unit或开公网。

### C3-A43 / PR2：显式v5本机实际角色接入（2026-10-30）

已获owner具体授权并实现。固定新策略registration-readonly-lir1-v1只由本机owner显式选择；request5、record/issued/complete/commit3通过既有封闭helper绑定两原角色请求及完整record，默认v3与原v4含义保持。native入口三处版本/策略检查一起更新，不允许未知模式退到binding-only。gate仅新模式选择ledger补查；scope通过不可伪造的私有reader元数据核对能力，新模式任一reader存在须同budget配对，皆空仍严格读。原state/ledger各一次重开、state16、补查一次、原权限/身份/截止与unknown lease规则保持。

真实Node子角色及私有RPC配合两种manager层级替身完成登记/证明/event-review；真实NAMED/CURRENT发布的账本旧模式拒绝、新模式恢复已有正向证据；状态与账本在同一操作相继发布也通过。混合v4/v5、错reader/预算、证明降级、后置请求变更、撤权/原期限等拒绝场景已补回归。最终相关15文件519/519（616.949秒）通过，fail/cancelled/skipped均0、源码与测试前后快照一致；npm run check（5.215秒）、修改文件/文档语法与diff检查通过。历史两项500ms场景此次原样通过，仍不能据此声称长期稳定性根治。普通MCP与私有daemon保持inactive/MainPID0，无相关端口监听、Linger=no。具体命令和私有证据见PROJECT_PLAN C3-A43。未操作真实unit、普通MCP/Jobs、公网/业务/QA/账号/linger；不宣称正式命令跨MCP重启保活或READY已交付。

### C3-A42 / PR2：显式角色策略与证明绑定评审（2026-10-30）

已核查owner→request→scope→coordinator→gate→bootstrap→commit→event-review链路，未改生产src。候选新模式registration-readonly-lir1-v1采用request5、record/issued/complete/commit3；原v3/v4及其它文件版本保持，新策略只由本机owner显式选择，不接受布尔权限字段。record3绑定两原request hash，issued/complete/commit3绑定完整record；摘要不是签名或授权，opaque permit、原scope与全部截止/lease核验保持。native入口有三处显式3/4条件须一起处理，不能仅扩版本白名单而落成binding-only。

方案还明确reader识别目前只证明对象/registry，不能证明能力和预算一致。拟以私有WeakMap元数据只读匹配原策略的state/ledger选项，新v5提供任一paused reader时须完整配对并共享同一原budget；皆空仍用严格读取，不能误拒绝finished/registered观察；不新增I/O、不缓存scope、不暴露可变预算。当前固定gate未启用ledger原型，不把这个低层接线约束描述为公网漏洞；也不能把同UID隔离当作此方案交付。

新增两项旧格式能力注入负例：即使两角色增加开关、重算一致摘要，旧请求/记录/issued仍拒绝，mode冻结且未修改的旧bundle仍有效。格式8/8（0.370秒）、相关六文件264/264（20.216秒）和静态检查通过；不声称新v5实现、真实新角色或公网通过。完整固定字段、传播点、reader约束、实现/验收矩阵与证据索引见PROJECT_PLAN C3-A42。下一C3-A43须获得超出reader范围的具体确认，才进行仅本机显式新策略/证明及替身manager回归；普通MCP/Jobs、真实unit、业务/QA、网络与linger均不在范围。

### C3-A41 / LIR1：默认关闭的reader原型（2026-10-30，已具体授权）

owner明确同意仅本机原型与回归。ledger reader新增boolean identityRecheck=false；true须同registry真实共享budget，仅NAMED/CURRENT合法属性后的身份错位可领取一次额外原fd核验。前后validate/registry检查、原dev/ino/UID/600/类型/大小及nlink=0完整成立，才丢弃旧fd并使用原ledger重开额度；新ledger仍完整验证，不返回旧快照。budget私有ledger标记在await前领取且失败不退还，跨reader/并发不重置，state标记独立；原各文件一次重开与state16上限保持。只增加两个固定RECHECK诊断点，不放宽原日志约束。

新增61项，最终四文件248/248（21.316秒）及旧角色兼容17/17（80.386秒）通过，静态与实际运行树只读权限预检通过。真实rename正向、真实仍链接/坏mode负例、属性替身矩阵、scope前后拒绝、错误/关闭、两次发布、数据变化、state/ledger交错及并发领取均验证。并发测试两次初始读取仅一个能补查并恢复，不能重复领取；额度限制额外恢复，不把多个正常观察的open合计误称单次inspect第三次打开。

正式gate构造ledger reader仍不传新选项，因此v3/v4未启用，A39子角色账本发布仍按原策略拒绝。原型的validate契约不等于自行证明正式paused/lease授权；无普通MCP/Jobs、request/proof、真实unit、业务/QA/公网/linger变更，MCP/daemon前后均inactive/MainPID0、相关端口无监听、fixture进程清空。全量/公网/新策略真实子角色及原500ms未测或未修复，不能以本地reader通过宣称正式命令保活交付。

详细阶段结果、源码与私有证据索引、实际命令见PROJECT_PLAN C3-A41。下一C3-A42先设计实际角色显式新策略与证明绑定及负例矩阵；获得超出reader范围的具体确认后才接入，不能静默改变旧v3/v4恢复含义。

### C3-A40 / LIR1：评审方案与保守拒绝基线（2026-10-30）

当前只修改测试和文档，未改变生产src或恢复行为。新增NAMED/CURRENT×两种实际文件操作负例：旧文件rename保留后发布新路径，旧fd仍600/nlink=1；或旧文件先chmod644再发布，旧fd失链但权限不合法。新路径均600/单链接且内容有效，当前仍拒绝、一次打开/关闭且无重开，说明路径有效不能代替旧fd复核。新增4/4（1.476秒）、相关四文件187/187（17.406秒）及静态检查通过；没有重跑500ms取最好结果，也没有公网或真实unit动作。

PROJECT_PLAN C3-A40已明确默认false的identityRecheck、显式true须真实共享budget、ledger每budget仅一次额外fd.stat、原额度与state16上限不变、旧fd必须失链且全部属性有效、前后scope验证与close失败拒绝。未知lease/正式paused仍依赖原scope契约，独立reader不能自证授权；不改v3/v4 gate、request/proof、普通Jobs、READY或生产部署。下一C3-A41须先确认，因为它会将限定的立即拒绝改为有界复核；当前仅完成方案和负例基线，不能描述为新恢复功能已交付。

### C3-A39：账本诊断与发布竞态复现（2026-10-29测试，2026-10-30收尾）

ledger原错误码及I/O/拒绝/重开规则保持，增加固定ledgerObservation点位与原因；私有reporter/parser仅接受白名单详情，保留旧记录、一次输出与512字节上限，不传播路径/原始异常/令牌。新增39项含27项属性/身份矩阵、真实rename前后对照及新旧角色×NAMED/CURRENT四项真实子进程用例，39/39通过。正常原子发布可以在fd.stat后、路径检查前换成新inode，旧快照仍显示nlink=1而拒绝；v4当前仅状态文件有IR1，ledger无此补查。证明了失败机制，不等于历史LEDGER_OBSERVATION每次同因，也没有启用恢复。

登记重点53/55（251.018秒），原两项500ms超时保留。扩展十文件254/256（148.025秒）：event proof-change用例在正常登记前置被旧STATE_FILE/CURRENT/IDENTITY拒绝，未进入proof改写；另一个是staged after-hook先live再kill的ESRCH竞态。仅修复后者，忽略已退出错误而保留其它信号错误，并用finally确保ctrl/env清理；新增确定性负例后staged全文件22/22（17.527秒）。不把单独修复后的通过数覆盖原扩展组失败。静态及真实运行树只读预检通过，源码/权限快照次日核对一致。

完整命令、失败与清理证据索引见PROJECT_PLAN C3-A39。10月29日测试前后普通MCP failed/MainPID0、daemon原PID10753 active；10月30日继续时两者均inactive/MainPID0，未恢复。没有真实unit/公网/业务/QA/linger操作；测试遗留目录经归属、标记及无Node/cwd/fd引用核验清除。下一C3-A40已列默认关闭的本机ledger补查原型方案和反例矩阵，须先讨论后实现：当前仍立即拒绝，不扩恢复额度或切普通Jobs，完整生命周期未交付。

### C3-A38：独立读取并行的限定交付与失败证据（2026-10-29）

仅本机原型：最终只在显式v4中并行两份角色请求与owner/角色的独立身份核验，复用readGroup等待全部已启动读取收尾并保留固定错误顺序；默认v3串行及提前拒绝保留。校验项目、读取数、原期限、恢复额度、state/ledger串行、租约和READY/admission保持。新增8项观察顺序、错误收尾、UID异常与请求绑定回归；固定成功路径5/2/73/47/11读取计数，未减少检查来提速。

中途同时并行新旧模式的候选版完整三文件112/114：旧模式正常登记出现LEDGER_OBSERVATION与STATE_FILE/NAMED/IDENTITY；旧码一次对照2/2不能证明候选版无回归，故收窄范围。新测试钩子曾按I/O完成顺序误判并行，已改为调用开始同步，未改1500ms信号上限。最终重点组50/51（179.639秒），8项新增全部通过，唯一失败原500ms握手ECONNRESET；九文件210/210（147.219秒）、静态及真实运行树只读权限预检通过。不能宣称短窗口根治、全仓全量或稳定提速，中途失败均保留，不重跑刷绿。

完整命令、各阶段结果、私有证据索引和下一C3-A39集中于PROJECT_PLAN同名章节。下一优先细分ledger观测拒绝点并建立受控交错证据，再讨论原500ms成本；不扩大恢复额度、不自动推广新模式。实际服务前后普通MCP failed/MainPID0、daemon PID10753 active、Linger=no、三相关端口无监听，测试子进程清空、源文件644。未启停真实unit、开公网、改业务/QA或外部视觉工程，普通MCP跨重启命令保活仍未上线。

### C3-A37 / PR1：显式v4登记的本机实现（2026-10-29）

owner已确认仅本机开发。新增共享固定格式模块，默认v3旧策略不变，本机owner显式选择才生成v4/registration-readonly-ir1-v1；两角色必须同一策略且info/requestHash一致。新登记记录v2绑定两请求hash，新issued/complete/commit v2绑定完整record的registrationRequestHash；gate及只读event-review严格分新旧格式，混合/未知版本、证明降级或跨请求使用拒绝。新模式只在原paused串行操作开启IR1，原恢复额度、16次、身份权限与截止保持；完成也不发READY或放行MCP。

实际子角色测试在测试argv显式加载有界IPC夹具，在真实stat→rename间交错，不修改生产启动器：NAMED/CURRENT下默认v3拒绝，新v4核实原fd失链后恰一次补查/重开并完成登记。完整启动、两层级、owner崩溃/撤权/角色退出/错误nonce/期限及证明改写等最终定向33/33（110.990秒）通过。首个相关组没有完整结束汇总，保留两项原500ms到期及中断证据，不宣布整组通过；补跑九文件210/210（127.415秒）、门禁/格式13/13（1.924秒）和静态检查通过，未声称全仓全量。完整收尾和Git范围见PROJECT_PLAN的C3-A37。

新增策略文件首次落盘664，导致真实普通服务在16:30:55以PUBLIC_UNTRUSTED_PATH/exit78拒绝启动；这是漏验源码文件权限，不能误归因隧道。当前源文件与新测试文件均644，实际源码/依赖只读门禁通过，安全检查保持。服务结束为failed/MainPID0，未擅自恢复；daemon同PID10753 active、相关端口无监听，不能称服务状态完全不变。实际预检曾因临时根的state祖先可写而拒绝，仅调整自建空测试根位置后通过，未放宽既有目录权限。期间出现a9cef1a提交保存代码及其他整理，保留其历史，本次仅追加最终文档记录。

没有真实systemd管理、公网、普通MCP/Jobs、业务/QA、账号或linger变更。本机登记成功不等于正式命令保活、事件守卫或部署已完成；后续先根据原阶段证据处理短窗口成本，再推进独立owner/guard事件及admission方案。

### C3-A36 / PR1：IR1真实登记的显式版本接入方案（2026-10-29，历史方案，已确认本机实施）

源码核查表、七项具体边界及验收矩阵集中在PROJECT_PLAN的C3-A36。本轮只设计，未接入gate/真实角色；旧500ms到期仍独立追踪。现有请求version3和registration-readonly-v1在入口/scope/coordinator/gate/info均固定，不能用同一策略标识悄悄改变恢复规则。

候选保留全部旧格式与默认v3，owner本机显式选择才生成两角色v4/registration-readonly-ir1-v1；新登记记录v2绑定两份controlRequestHashes及策略，新issued/complete/commit用严格v2并绑定完整record的registrationRequestHash，旧模式格式不变，混合/未知版本拒绝。IR1仍只在原paused串行操作创建reader时选择，次数/身份/授权/期限/lease规则保持，完成也不发送READY或开放MCP。新增格式不扩大manager许可；失败不重发、不自动降级或删除不确定lease。

实施须另行确认，第一范围仅真实本机Node/私有RPC与替身manager，不调用真实systemd或开公网；子角色正常发布交错、混合模式、proof重放和所有旧边界必须固定回归。普通Jobs/业务配置/账号/linger不改，不把设计或reader单元通过宣传成正式跨重启保活。

### C3-A35 / IR1：默认关闭本机原型（2026-10-29）

owner已确认A34范围。状态reader现有显式布尔identityRecheck选项，默认false；gate/真实角色未传参，普通MCP/Jobs不改。仅两个命名路径检查纯IDENTITY冲突可触发，按原操作共享标记最多一次补查原fd；原state重开额度已用时不补查。前后完整validate/registry.check，原fd属性和dev/ino必须有效且实际nlink=0，否则拒绝；成功也须关闭旧句柄、丢弃旧buffer，经原state额度完整重开验证，不接纳旧快照。旧fd仍有链接、重复尝试、属性/IO/关闭错误均不重试，ledger/lease、16次上限和所有原截止保持。

固定诊断只扩展NAMED_RECHECK/CURRENT_RECHECK白名单；不新增远程工具、路径或配置。修改前红测试0/2，首批单元134/134，最终相关240/241（336.885秒），新增61项全部通过；唯一原500ms short pause仍在guard ACK前到期，不重跑刷绿。原daemon PID10753 active与普通MCP inactive保持，无fixture残留。详细命令、服务快照和私有证据见PROJECT_PLAN的C3-A35。真实文件rename与受控属性/验证回调分开记录，不能当作真实unit/公网验收。IR1尚未接实际协调器/gate；下一步先形成可信模式选择及跨进程集成方案并评审，不静默启用，也不将额外I/O宣传为500ms提速。

### C3-A34 / IR1：状态身份冲突的有界复核候选（2026-10-29，历史方案，已确认本机原型）

完整方案与负例矩阵见PROJECT_PLAN的C3-A34。本轮仅设计，src/scripts/test未改，原状态/诊断单元67/67（3.592秒）；A33的相关179/180和500ms到期仍保留。

建议C3-A35先实现默认关闭的进程内reader选项，不接gate或真实角色。仅NAMED/CURRENT属性全部有效但IDENTITY不匹配，且原state额度尚未用时，按原操作共享标记最多一次补查原fd；复核前后完整validate/registry.check，fd类型/UID/600/大小/原dev/ino必须有效，且实际nlink=0才允许丢弃旧buffer，经原state额度重开并完整验证新文件。旧fd仍有链接、属性/身份异常或IO错误均拒绝；不能证明替换者可信，新文件仍需完整scope/JSON/阶段核验。不重复stat、不借ledger额度，ledger/lease不适用，16次/各文件一次/原截止不变，不发送READY/admission。

这是新的安全恢复边界，须具体确认后才能实现；普通Jobs、系统服务、业务/QA、Tailscale和公网入口均不改。同账号绕过管理器不在本方案隔离保证内；附加一次I/O不保证500ms更快，也不构成内核阻塞时间上限。

### C3-A33：状态文件拒绝点与正常发布复现（2026-10-29，仅本机）

STATE_FILE仍是原失败分类，现可选附带固定point/check，区分三个fd属性观察、BUFFER容量和两个命名路径检查；仅白名单枚举，不含路径、inode、实际UID或原异常。旧记录仍能解析，512字节上限及单条采集保持。不增加文件I/O，不改变拒绝/恢复额度/期限或普通MCP接口。

受控复现确认：真实协调器原子发布starting→registering时，若恰发生在旧fd.stat返回和路径lstat之间，额外观察gate会拒绝NAMED/IDENTITY或CURRENT/IDENTITY；两个场景实际协调器verified，观察gate拒绝且仅打开一次状态文件，READY/admission仍关闭。测试用真实Node子进程与私有RPC，systemd/proc/cgroup视图为替身；观察gate不冒充自然命中的子进程。历史STATE_FILE缺少详情，仍不追认同一因果。

新增28项状态故障/交错测试、2项诊断白名单测试、2项协调器发布复现，全部通过；定向72/72、八文件相关179/180（365.612秒），唯一原DIAG1 500ms用例仍在guard ACK前到期，两角色CLOCK_BUDGET，保留原失败不刷绿。本轮预检/收尾普通MCP及daemon均inactive、端口无监听、无fixture残留；完整命令/证据见PROJECT_PLAN的C3-A33。下一步先按实测失败分流，再评审IDENTITY窗口下有界复核原fd的具体方案；本轮没有新增stat/重读、放宽权限、增加恢复次数或延长500ms，没有真实unit操作或公网测试。

### C3-A32：真实握手阶段诊断（2026-10-29，仅本机）

新增每角色首次已鉴权prepare的一条有界记录：body/queue/bound/record/paused/ack固定阶段、单调微秒、最多60秒/768字节、正常返回阶段和中止点，无路径/身份/令牌/原异常。gate只加同步best-effort观察点，native控制入口保持原鉴权/路由/返回值/期限与停止顺序，不增加await或授权。服务端HTTP finish不冒充客户端收到ACK；两个侧面的耗时分别记录。

已捕获500ms真实失败样本：guard排队0.258ms、bound45.825ms，paused已花194.076ms时原期限关闭；正常样本paused约186～229ms，排队常为0.1～0.4ms。由此可定位本机样本主要成本在完整paused核验，而非排队；不能外推公网、统计性能或零采样开销。新默认logger的异步stderr故障也由独立子进程复现，改为单次fd异步写入并消费错误回调，新增关闭已初始化stderr后继续的固定回归，不等日志、不重试。

定向18/19，首轮12文件223/224，输出修正后四文件82/85；新增8项timing及2项真实fixture验证通过，原断言未放宽。遗留两次500ms前置到期、一次acquire前置controller/poll/paused/STATE_FILE，首轮lost-finish-ACK前置失败仍原因未确认，不能用最终单次通过覆盖。完整原始证据与命令在PROJECT_PLAN.md的C3-A32；下一优先级先细分/受控复现STATE_FILE和未解释登记拒绝，再评估有限并行的独立只读I/O，不自动追加恢复或改拒绝语义。

原MCP/daemon的PID/状态及6793监听保持，无fixture/worker残留，不启停真实unit、开新公网或切换普通Jobs，原权限/期限与READY/admission保持。实际Node/私有控制RPC及既有本机集成，不代表真实systemd或公网验收。

### C3-A31：协调器竞争与错误分类（2026-10-29，仅本机）

确认一条可发生路径：同进程的两个coordinator共用单操作driver，后来的native检查可与先行方bootstrap acquire相撞；原manager与coordinator的通用错误隐藏了SYSTEMD_BUSY。本轮先补固定cause/operationCause，受控复现6/6中先行方两个ACK后明确ACQUIRE_UNVERIFIED/SYSTEMD_BUSY，另一方EXCLUSIVE_CLAIM，prepare仅一次、活动租约保留且无commit。A30原日志缺底层分类，历史因果仍不追认。

实际修复为模块私有WeakSet提前拒绝共享registry或driver的重叠register，发生在首次I/O前，不排队、重试或扩大权限；持有方finally释放本机标记，被拒绝方不写结果或释放他人标记。磁盘声明、双时钟/角色期限、原租约与driver.busy保持。共享registry/共享driver两个正例要求先行方verified；独立直接driver调用的忙负例仍必须保留租约并拒绝，不能当作跨进程隔离。

首轮八文件159/160发现DIAG2为OTHER。受控“严格配置read后chmod、loadPrototype再次检查”的固定用例修复前0/1复现；给loadPrototype原类型/属性/大小拒绝附加固定错误元数据后，原DIAG2与新竞态断言均通过，最终定向10/10。没有修改接受条件或把未知错误猜为配置权限问题；原消息与字段保留，新增分类不输出异常文本、路径、凭据或任意代码，恶意及变化getter有回归。

最终九文件168/168（215.280秒）、定向10/10和静态检查通过。只读收尾确认原MCP/daemon仍为同PID active、6793原监听保持，无lab unit、fixture或worker入口进程残留。完整证据在PROJECT_PLAN.md的C3-A31统一记录，保留首轮159/160和修复前0/1，不用后续通过覆盖历史。预检原MCP与Tailscale已active，本轮不启停或重载它们，不新增公网窗口、改业务/QA/账号/linger或普通Jobs后端，也不发送READY/admission。所有服务管理视图为注入替身，本机真实Node/Unix RPC测试不等于真实unit/公网验收。下一步仍按完整回归分类，先处理新失败，再做真实角色握手成本分解。

### C3-A30：保留检查的独立读取并行（2026-10-28，仅本机）

登记paused作用域的三个固定私有文件、单个进程的identity/UID及根目录lstat/realpath分别分组并行；组间依赖和所有读前/读后校验保持。私有allSettled helper收齐本组结果后按原参数顺序抛首个读取错误，避免提前退出后仍有组内读取未结束。prototype仍先严格read再load，不缓存授权，不改普通Registry.read。SLR2各一次/合计两次、状态16、队列8和原双时钟/截止保持。

新增并行与失败收尾两个用例。首批33/34的新增用例注入点错误已修正，最终定向34/34；相关129/132（340.628秒），两种native startup与event只读等通过。改前单次gate213ms、改后160/169/142ms，计数均5次状态/2次ledger、73次目录检查/47次私有读取/11次owner读取，不能据样本宣称500ms稳定。

两项原500ms用例仍在guard ACK前原截止到期，第三项为并行协调器bootstrap-prepare拒绝，缺少底层分类。补充固定拒绝记录后的单次诊断1/1通过，尚未复现，不能覆盖整组失败或排除退化。下一P0先查此协调器异常，再分析真实握手成本；不放宽门禁、不增加恢复或延长期限。完整命令、原始证据目录和收尾见PROJECT_PLAN.md的C3-A30。仅本机替身管理/真实Node与Unix RPC，无真实unit、公网、daemon或READY/admission动作，普通Jobs未切换。

### C3-A29/SLR2：分别限一次已按授权实现（2026-10-28，仅本机）

owner明确批准后，仅将paused操作的私有预算改为固定state/ledger集合：每文件最多一次、合计最多两次；新reader不能重置，同文件第二次仍拒绝。16次状态尝试、原身份/授权/截止、lease和普通严格路径保持，旧SHARED_REOPEN_LIMIT解析保留。没有配置迁移、用户命令或普通Jobs后端切换。

定向31/31、七文件相关129/130，原正常发布相撞replica与coordinator均verified；无编排的两种native startup、event只读与原拒绝边界通过。唯一失败仍为500ms timeout用例在guard ACK前到期，两角色CLOCK_BUDGET；另一500ms用例成功但余12ms，不宣称时延问题已修复或整组通过。没有为了通过延长窗口、吞错或移除原断言。

下一P0为登记核验成本与短窗口握手优化；保留全部原读前/读后校验，先评估有限并行的独立I/O，不缓存授权或跳过核查。完整证据、命令、收尾及交付边界见PROJECT_PLAN.md的C3-A29。未启停真实unit/daemon、公开公网或放行E1/READY/admission；新源和fixture保持644、测试无残留。

### C3-A28：发布时序与500ms成本已取得证据（2026-10-28，仅本机）

生产代码、原预算/期限/权限/lease均未变。新增父进程固定分类profile，原coordinator与真实bootstrap/acquire发布正常状态和ledger，在replica单个操作中受控相撞；writer可verified，而读方明确SHARED_REOPEN_LIMIT。未伪造ledger或permit，未注入角色子进程。正常replica每次5状态/2 ledger打开、73次registry检查、47次私有读取；不把整个coordinator耗时当gate成本。

500ms采证已确认可在两角色ACK前耗尽：既有controller直接过期样本，也有controller先成功、guard后来过期的样本；另有两者均ACK成功样本。原CLOCK_BUDGET或过期前置拒绝和剩余时间同时记录，不能再笼统归因隧道；未延长窗口或吞掉原错误。native正向断言补安全分类，两个cgroup层级在不同轮次都曾取得自然SHARED_REOPEN_LIMIT。

相关62/63，最后加失败收尾采证后定向3/6；新两项复现通过，旧短窗口及自然登记失败保留。下一建议SLR2按状态/ledger各1、合计最多2，同文件再次变化仍拒绝，16次cap与原作用域不变；这是待明确确认的方案，并未实现。完整方案、原始日志/命令/收尾及限制见PROJECT_PLAN.md的C3-A28。没有真实服务、公网或后端切换。

### C3-A27/SLR1：已批准的暂停期状态重读（2026-10-28，仅本机）

owner明确批准后，新增固定状态读取器与真实registry关联的共享预算：仅登记paused期，状态和ledger合计一次重开、状态尝试最多16，完整复核原身份/授权/截止和前后文件路径，已完成阶段前进不能回退。scope状态读取与RR1回调均接入，view使用最近完成验证的快照；普通Registry.read、finished/registered、lease及普通Jobs保持原规则。固定诊断可区分文件自身重开耗尽和共同额度被另一文件消费，不输出私密数据。

初批35/35；追加边界用例后的首轮相关121/125，三项在目标故障之前因LEDGER_REOPEN_LIMIT未完成登记，一项500ms短窗口ECONNRESET。失败证据保留；补共同额度分类并去除重复前置核验后，最终116/125，其中SLR1/诊断37项通过。6项正常登记前置明确共同额度耗尽，2项native登记缺分类，1项500ms连接中断；整体验收未通过，不宣称整体成功率已改善或历史问题根治。下一P0先分析正常发布时序和读取成本，不自行放大额度。完整命令和私有证据统一见PROJECT_PLAN.md的C3-A27。没有放宽额度、身份、期限或lease，没有真实服务、公网或E1/READY/admission动作。

### C3-A26：启动状态一致性方案已形成（2026-10-28，仅本机）

确认正常owner在两角色暂停ACK后原子发布starting→registering，而角色仍轮询；scope读取及RR1验证回调均严格读launch-status，因此不能只补一个调用点。新增正常前进、前进发布撞上open、完成前进后观察旧phase三项当前行为基线，尚未实现重读或改动生产规则。

已在PROJECT_PLAN.md的C3-A26比较保持拒绝、修改写入/暂停poll和SLR1受限读取器；建议待确认后仅本机实现SLR1，精确限制登记paused期、状态/ledger每操作合计一次重开、状态尝试最多16、完整身份/授权/原截止及前后路径核验。lease不适用，finished/registered与普通Registry.read保持严格。基线3/3、相关24/24、静态及收尾通过，原77/79失败未改写。具体命令与私有证据统一记录在总计划；方案不等于实现或部署，也不将C3-A25的77/79改写为通过。

### C3-A25：登记暂停故障的分层复现（2026-10-28，仅本机）

新增3项父进程内暂停gate故障测试，并为原finish单请求预算用例增加确切错误分类断言。相同JSON启动状态原子替换对应PRIVATE_LAUNCH_STATE_LINKS；同请求再次失链对应LEDGER_REOPEN_LIMIT；半写lease在打开后被删除/替换均对应ENTRY_SCOPE，不能当成普通ENOENT或误认为Registry.read细分类。它们没有更改生产重开、暂停、权限、期限或租约规则，也没有证明历史自然失败的唯一根因。

定向8/8通过，其中4项继续验证真实Node控制子进程对租约/登记标识/超时/配置故障的停止诊断；前三类父进程fs.open注入不进入子进程，两层证据分开记录。相关回归77/79：其中一个测试在权限替换之前的register中自然捕获guard/paused/PRIVATE_LAUNCH_STATE_LINKS，另一个在绑定前置失败但未取得原因；已补安全绑定诊断断言，最终定向15/15通过，但不覆盖77/79整组失败或认定根治。完整命令、收尾与私有证据统一见PROJECT_PLAN.md的C3-A25。没有真实systemd服务或公网动作；下一步先准备启动状态一致性与恢复方案的处理矩阵，新增恢复例外仍须具体评审，E1未获实现授权。

### C3-A24/DIAG2：私有状态固定读取类别（2026-10-28，仅本机）

Registry.read只在原失败点附固定逻辑类别/校验点，错误码/message、ENOENT、正常JSON结果及原安全检查保持。日志仍是v1固定字段，新增PRIVATE_<类别>_<校验点>白名单原因，旧PRIVATE_STATE兼容；不输出真实文件名/路径/内容/原异常，不增加重试或控制动作。

真实文件系统用例确认相同JSON的ledger和启动状态原子替换仍被拒绝为LINKS；实际控制子进程能将配置属性故障报告为PRIVATE_CONFIG_ATTRIBUTES并关闭。相关123/123，随后复核发现并修复可变化getter重复取值问题，最终定向19/19；getter红测保留，不将加固前回归冒充最后全量结果。保留v1旧分类回退与原读取/拒绝规则。历史偶发拒绝未复现但未认定根治；该阶段安排的C3-A25受控复现现已完成，见上节。完整命令/源码快照/收尾及限制统一见PROJECT_PLAN.md的C3-A24。没有改变RR1范围、暂停/期限/lease规则或生产路由，没有真实unit/daemon及公网动作，不宣称历史偶发拒绝已根治。

### C3-A23/DIAG1：固定拒绝分类已接入（2026-10-28，仅本机）

原controller/guard在请求/poll/登记timer等已拒绝路径，通过原stderr最多输出一条固定role/stage/phase/reason；白名单分类、不输出原异常/路径/token/环境，不改变停止或恢复规则。输出错误不传播，不新增日志服务。夹具最多4KiB输入/一条≤512字节的严格记录，未知stderr不保留；缺失不代表没有故障。

初批8/8：5项脱敏/格式/输出失败/有界采集，3项真实控制入口的租约、登记状态及超时分类。八文件相关149/150；旧root change用例在执行root替换前的初始化登记即unverified，该断言未打印已采集的诊断，无法回溯具体分类。补上安全断言输出后单独1/1，不覆盖整组失败或认定根因已解决。下一P0为C3-A24/DIAG2的私有状态固定校验点，不改变拒绝或恢复语义。RR1再次替换明确返回LEDGER_REOPEN_LIMIT，保持拒绝。完整回归、源码快照与收尾证据统一见PROJECT_PLAN.md的C3-A23；普通MCP/Jobs和公网/真实unit均未接入或启停，不将日志功能宣称为偶发拒绝根因已解决。

### C3-A21：优先修复登记核查竞态（2026-10-28，仅本机）

新增可控时序回归确认：两个check可交错读取starting/registering，较旧快照晚返回被当作阶段回退。现将同gate的检查和请求串行化（最多8个在途/排队），并行handle仍拒绝，dispose阻止后续操作；所有原期限和身份/lease检查保持。不是跨进程锁，不放行MCP或普通manager。

登记失败新增固定diagnostic步骤/角色/原因/耗时，私有持久记录保持原600权限；下层任意错误文本/code/路径/token不进入诊断，不自动重放或清理。超时及含私密异常用例验证失败定位和脱敏。

原竞态先红后绿，新增3项最终3/3；七文件相关101/103，两项失败单独复测2/2，不能称本轮回归全绿。独立实验确认原子替换旧ledger句柄nlink=0会触发现有安全拒绝，因果仍待核对；下一P0为下方C3-A22/RR1候选评审。静态/收尾及证据目录统一见PROJECT_PLAN.md的C3-A21。上轮偶发失败与此竞态的因果尚不能确定，不将复测通过描述为唯一根因已查清。E1仍待明确答复，未实现事件投递、READY、admission或生产接入；没有真实unit/daemon、公网或业务/QA改动。

### C3-A22/RR1：已授权的登记暂停有界重开（2026-10-28，仅本机）

owner已同意“仅本机实现与回归”。新品牌读取器仅由v3 gate在phase=paused时使用，旧nlink=0句柄丢弃、最多一次重新打开固定ledger；严格复核文件属性/JSON/context/代号及owner/自身进程/root/授权/登记请求/原截止，不重试lease或命令。原scope/owner观测及同一串行请求内多轮view共享一次预算；finished/registered/info和普通registry.read保持原拒绝语义，无新远程参数/工具/用户开关。

关键实现为worker-registration-ledger、worker-registration-gate、worker-submission及Registry既有ledger校验提取。初批20/20通过；预算收紧前扩大212/212，收紧后最终77/79、其中新增23项全部通过；两项旧场景单独复测2/2，不将其覆盖整组失败。预算用例先红后绿，最新源码与权限快照一致；完整日志/命令、静态及收尾统一见PROJECT_PLAN.md的C3-A22。下一P0是C3-A23/DIAG1的原入口固定拒绝原因定位，不扩展重试范围。真实入口子进程/Unix RPC与文件系统只用于本机验证，systemd/proc/cgroup为替身；没有真实unit/daemon、公网、业务/QA/账号/linger动作，不将候选路径当作历史所有偶发拒绝的唯一根因。E1仍待确认，READY/admission未放行。

### C3-A20：登记后只读核查与事件通道设计（2026-10-27，仅本机）

**已完成：** 新增 `src/worker-event-readiness.cjs`，显式注入registry/原生driver，核对原owner、三角色完整身份、RG1登记回执、授权/root/原截止、私有socket及真实info。仅返回本次登记快照是否verified，事件执行、READY、admission和deploymentReady始终false；不提供CLI、默认执行器或普通MCP后端开关。总核查最多5秒，单步最多1秒，不给原截止续期。核查器不写登记/租约/事件；worker的既有info审计仍正常追加，不能声称整个系统没有写入。

**确认并修复：** `src/worker-staged.cjs` 的owner bridge原来只比较创建时钟，前进100ms再回退1ms仍会接受请求。现逐次比较最近一次墙钟/单调时钟，任一回退即永久拒绝该bridge后续动作；即使时钟恢复也不自动重试、清理或释放原租约。两项回归先复现失败再验证修复，没有扩大权限。

**针对性覆盖：** 新核查器12项覆盖两种cgroup视图、未登记/伪driver、owner/回执/租约/stop/待处理事件/root/授权变更、原生Invocation更换及并发busy。检测到待处理事件只拒绝，不消费、清除或代替guard执行。首轮11/12中授权变更用例与原worker独立撤权收尾竞争；已让用例先等待原worker退出，再比较核查前后状态，不排除或隐藏停止回执，也未放宽产品校验。另有墙钟/单调时钟回退2项固定回归。

**验证：** 本轮最终结果见下方验证记录；旧716/716仅为RG1历史全量基线，不计为本轮。当前新增模块没有接入默认MCP/Jobs，相关依赖链回归为本轮验证范围；未启动真实unit/daemon、公网、硬件或修改业务/QA/账号/linger。

**最终验证记录（C3-A20）：**

| 验证 | 实际结果 |
|---|---|
| 时钟问题复现/修复 | 初始2项均因未拒绝回退而失败；修复后2/2通过。早期仅有已审阅工具摘要，不冒充完整日志。 |
| 新核查器 | 12项最终全部通过；早期授权用例11/12竞争及单项复测已记录。 |
| 首轮五文件相关回归 | 85/86，exit1，213.788秒；一项已有 `bound-identity replacement` 在身份替换前的登记准备返回unverified。原始日志保留。 |
| 登记失败后续核查 | 增加准备结果的断言诊断；同场景单独1/1通过（约5.568秒），最终整组也通过。首次原因尚未定位，不能认定已修复或确定是环境/时序问题。下一轮优先保留并追踪这项偶发拒绝。 |
| 最终五文件相关回归 | **86/86，exit0，210.206秒**；fail/cancelled/skipped均0，源码摘要与权限前后一致。 |
| 静态与只读核查 | `npm run check`、新测试及staged测试语法、最终`git diff --check`通过；worker-plan inspectionComplete=true、serviceActionsPerformed=false，registeredEventReadinessReviewImplemented=true；nativeOwnerEventChannelImplemented/READY/runtimeMutation/deploymentReady均false。 |
| 收尾 | 原MCP/daemon均inactive/MainPID0，三lab unit未安装、v2列表空；6793/18793/18794无监听、相关fixture无残留、Linger=no，SoC33.307°C。 |

复现命令（Node24）：`nice -n 10 node --test --test-concurrency=1 test/worker-event-readiness.test.cjs test/worker-staged.test.cjs test/worker-native-startup.test.cjs test/worker-control-registration.test.cjs test/worker-deployment.test.cjs`。本轮仅运行相关回归，不将历史716/716写成本轮全量通过。测试启动自己的固定入口进程，systemd/proc/cgroup为注入替身，不是真实unit或公网验收。预检负载0.84/1.33/1.26、MemAvailable约6.72GiB、SoC36.076°C；nice10串行，无高负载或硬件测试。

证据目录：`~/.local/state/localbridge-linux/development-checks/event-readiness-ba6cdba2-a423-4c95-a18f-8afc189ad766/`，含两轮原始相关日志/命令/退出码/时间、最终源码与权限快照、单项复测、静态/只读worker-plan/收尾。新增源码/测试644，私有证据700/600。既有工作树改动保留，未创建Git提交。

**下一项评审：** C3-A20/E1拟只实现原owner与原guard的私有事件“投递/确认收到”通道，不执行事件。具体请求、身份、重复/断连/截止/失败矩阵见 `docs/DUAL_AGENT_REVIEW_2026-10-15.md` 同名节。需要显式新策略和生命周期协调，因此按owner此前要求先讨论；未批准前不实现。后续E2才讨论事件执行、READY/清理租约与admission顺序，不能把registering冒充admitted或放宽普通manager。

#### M-P2-EXEC-03：发布窗口确定性复现与失败证据闭环（2026-11-07）

**本批交付的是可复现根因、诊断修复与可评审发布方案；原发布窗口未消除。** 原规划明确要求“若确需修改发布协调或恢复权限，先提交具体方案讨论”，本批没有改动执行权限、租约发布顺序、角色轮询拒绝、单链接限制或原截止；不以测试符合预期来冒称发布稳定性已修复。

**真实文件/进程证据：** 新增`test/fixtures/worker-terminal-publication.cjs`，在原owner真实O_EXCL打开lease.json后、原FileHandle.writeFile写JSON之前等待真实guard轮询退出；不伪造stat、读取值、PID或诊断。分别保留空文件和真实写入截断JSON两种窗口，然后才完成原owner的原始JSON。两种情况下guard均报告poll→PRIVATE_STATE_INVALID→LEASE/JSON并关闭，owner随后在notify阶段因原guard已退出报告IDENTITY_CHANGED/not-started，实际通知/READY观察/stop计数均为0，原lease保留。独立只读观察器与owner固定失败摘要相同。正常完整发布对照到达ready-observation/READY_UNVERIFIED，通知/观察各一次、stop为0。

大白话解释：独占创建只保证别人不能抢占名字，不保证别人看到的内容已经写完。角色读取空JSON时的拒绝本身符合原安全规则；问题是正常writer会暂时让这种状态可见。上述真实交错证明可以产生历史同型现象；历史那次没有角色内层记录，仍不能逐时刻证明它一定来自这个窗口。延长公网窗口、重开隧道或给读器无条件重试不能解决这一协议问题。

**实际安全诊断改进：** 新增`src/worker-terminal-diagnostics.cjs`，分类严格固定：terminal原因、PRIVATE_STATE_INVALID及可选白名单kind/check、缺失/独占冲突/连接中断/无效JSON/超时等；不复制原异常、消息、路径、身份或凭据。所有不可信字段先读取一次再过滤。角色新增一次性`LB_TERMINAL_REFUSAL` stderr记录与可选onRefusal观察回调，轮询/请求/超时/监听错误可保留固定阶段；同步throw、异步reject、stderr关闭均不能绕过既有收尾。回调只观察，不参与授权或改变拒绝决定。取得初始scope之前的异常仍由原调用方处理，不承诺每个启动错误都能生成角色记录。

`worker-terminal.cjs`失败返回/私有result增加可选failure摘要，与failureStage一起给出上层原因；已有时限逻辑只增加固定TIMEOUT错误元数据，时长及控制流程保持。result已存在或持久化失败时不覆盖旧记录，故不保证所有较晚失败都落入result。`worker-terminal-review.cjs`严格接受旧无failure记录及新的固定可选摘要，并在只读输出中返回；未知/混合/额外字段仍拒绝。旧二进制的严格reader可能拒绝新可选字段，应配套使用本批模块，不据此放宽任意未知字段或改变公开MCP接口。

**验证边界：** 新diagnostics单元、真实发布交错、原终止模块及只读观察者统一回归，实际命令/计数和原始固定诊断在PROJECT_PLAN对应条目；所有原拒绝/权限/预算断言保留。没有真实systemd、sd_notify、服务、公网或普通MCP/Jobs后端接线。正式跨MCP重启保活仍未实现。

##### M-P2-PUB-01：本机E2一次执行发布屏障（原提案，已批准并实施）

**建议一次批次完成六项，不再增加登记reader/证明版本或拆成多个微型策略。** 仅对显式本机E2原型的run发布过程增加协调；原普通manager/MCP/Jobs、v5登记以及原E1默认不变。以下为本次已获用户明确批准的六项方案；现已在显式本机E2原型实施，仍不是普通MCP接口。

1. **固定配对准备/完成请求。** 在既有私有E2端点增加严格的publish-prepare、publish-finish两种请求；绑定原owner/两角色PID+boot+start/UID、scope/executionId、同一eventId/requestHash、原T、事先生成的唯一leaseId及本次双时钟截止，使用原私有能力值；无任意unit/路径/命令/续期。仅既有armed角色可接受，不新增远程授权入口或生产开关。
2. **先双角色暂停，后写入。** prepare前两角色完整核验原绑定、无未知lease/claim与原ledger，再仅暂停本次claim/lease/ledger的读取及所有普通响应。原owner/身份/root/固定证明/原授权范围与时钟检查继续，notify/READY/stop均禁止。owner须取得两ACK后才按原独占规则发布claim→lease→active ledger；任何ACK未知不自动补发或写入。
3. **完整核验后恢复。** finish只接受本次固定关联，要求两角色完整重读原身份/单链接/600/大小/JSON、精确本次claim/lease/ledger、原owner与原执行时限。已写文件不能单靠JSON创建新的许可。两个finish均确认后，owner才继续现有模拟notify→独立READY观察→固定停止/外部关闭；不提前admit或把收到消息当作执行成功。
4. **共同有界窗口。** 从第一prepare前开始，全部prepare、写入、finish合计最多5秒，同时不超过原执行截止（≤start+60秒且≤T+60秒），每请求仍≤1秒。结束后恢复原严格读取，不增加state/ledger重开、身份检查重试或16次预算。T/双时钟锚点不重置；在屏障期间只允许本次finish，不能对外宣称可用。暂停只是容纳已核验原writer的短暂发布，不是接受未知记录。
5. **失败一律保守。** 准备/发布/完成任一步失败、owner死亡、身份/根/固定证明变化、未知lease、超时或不完整JSON均关闭并保留证据/未知租约，不抢锁、不重试、不自动回退或解锁；观察回调失败不改变这一决定。权限撤销仍仅容许此前批准的原终止范围，不能新增项目任务。动作本身不重跑，guard不自stop。
6. **完整批次验证与范围。** 默认本机E2 run在批准后使用该屏障，无新登记策略版本；保留旧无协调发布的可重复负例（fixture直接模拟原始writer，不提供实际绕过屏障的用户选项）。覆盖双角色暂停、空/截断发布、原子ledger替换、丢ACK/冲突/并发、未知lease、部分写失败、两时钟/原截止、owner死亡、日志失败及owner/独立观察器一致性；统一回归后集中更新文档。只用本机Node/Unix通信/替身manager，不启停真实unit/daemon、发送真实READY、开公网、改业务/QA/账号/linger或提交Git。

**授权及实现状态（2026-11-07）：** 用户明确答复“同意，仅本机完整开发与回归”，已实施上述限定发布暂停与完整恢复。没有通过容忍空JSON、忽略lease或自动重读销案：prepare先排空旧轮询，finish校验本次精确记录及原截止，失败关闭保留；并发关闭等待同一清理完成。额外确认JSON null/false/0不等于路径缺失，terminal租约改为非阻塞有界读取，prepare按路径存在性拒绝未知记录。旧无协调O_EXCL writer负例继续保留，新受保护空/截断窗口能正常终止，未新增绕过屏障的产品选项。

**验证及后续：** 最终相关四文件 **123/123，exit0，487.215秒**，静态exit0；首批/修复后各次真实结果、具体文件与证据目录见根PROJECT_PLAN.md的M-P2-PUB-01节，不拼成全仓全绿。真实READY、systemd服务/控制组、公网、普通Jobs后端及正式跨MCP重启保活未验收/未接入，没有Git提交。下一完整M-P2-INTEGRATION-01核查前置v5登记finish-controls/MISSING并整合已有两条本机生命周期验收与安全摘要，不把E1升级为执行许可、不新增策略版本或恢复额度。

##### M-P2-INTEGRATION-01：本机生命周期验收工具（2026-11-07，已交付）

该工具只创建自身的合成项目目录、短命Node子进程和私有Unix连接，替代manager/READY/cgroup观察，不接业务配置、不查询或启停真实systemd服务，不开放公网或提交Git。它验证的是已有本机原型的完整路径，不是普通MCP后端，也不证明真实服务已就绪。生产脚本与权限/截止保持。

先切换到本板项目目录，使用Node24运行两个正常场景：

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
nice -n 10 /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node scripts/worker-lifecycle-check.cjs --path both --scenario normal
```

完整矩阵包含故障注入，只针对该命令自身创建的进程和文件：

```bash
nice -n 10 /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node scripts/worker-lifecycle-check.cjs
nice -n 10 /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node scripts/worker-lifecycle-check.cjs --path both --scenario registration-socket-missing
nice -n 10 /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node scripts/worker-lifecycle-check.cjs --help
```

其他机器替换Node及项目实际路径。默认串行10场景，每场景一个全新合成实例；不复制真实工程，结束后有界清理自身ChildProcess和合成目录。收到中断后不启动下一例，当前启动/请求返回时收尾；没有把中断当成对未知真实服务的清理许可。

| 参数/字段 | 含义 |
|---|---|
| --path both/e1/e2 | 默认both。E1验证收件/同事件重复或只读查询/通道关闭，始终不执行；E2验证本机预授权终止/外部关闭/结果查询与只读观察。两路径不共享执行许可。 |
| --scenario | 默认all。两路径共有normal、registration-socket-missing、registration-role-exit；E1另有conflict、lost-ack；E2另有ready-refused、lost-publish-ack。both时只选适用路径；不适用组合/任意目录或unit/重复参数一律拒绝。 |
| --samples 1/2 | 默认1，至多20个场景样本；不是失败自动重试。不要用反复通过取代失败证据。 |
| passed / summary | passed只表示所选场景符合预期。registrationSucceeded单计成功登记，expectedRefusals只计匹配的预期登记拒绝；READY拒绝、事件冲突等看场景明细。负例通过不等于启动成功。 |
| trace / traceDropped | 每例最多96条固定观察记录，提交/进入/原角色拒绝与计时/退出/启动结果/本机模拟动作/清理；不保存原始stderr、路径、token或PID。是收到事件的观察顺序，跨进程并非完整内核因果时序，observerMayAffectTiming始终true。 |
| noAdmissionVerified / event.noAdmission | E2按实际到达阶段核对startup/result/query返回的禁止admit标志及原registering状态；E1核对原回执不执行/不READY/admit和原状态。不是凭报告固定false字段刷绿，也不是实际systemd验收。 |
| cleanupVerified | 仅核实本次创建的子进程/临时目录收尾；未核实时场景失败，不替生产清理未知租约。 |
| 退出码 | 0：全部所选场景符合预期；1：至少一项失败；2：参数错误；130：收到中断并返回收尾报告。 |

**MISSING定位：** 失败摘要保留原stage/step/role并可增加固定operation，区分socket-stat、socket-attributes、barrier-rpc、barrier-response、proof-read及一般操作。额外字段读取一次后白名单过滤，旧缺字段摘要仍兼容；不参与权限判断，不携带路径/错误消息。两个真实文件/进程故障注入分别只移走controller的socket路径（不主动终止它），或让原controller先退出；都能产生finish-controls/MISSING，却有不同退出观察顺序。故历史MISSING不能仅凭errno认定程序已退出或公网故障；上一批v5的自然失败仍未证实同因。

**实际结果：** 四文件统一60/61（155.483秒），唯一失败为显式旧v3在paused阶段的LEDGER_OBSERVATION/NAMED/IDENTITY，原断言保留；最终新模块15/15（69.265秒）、真实本机CLI正常两路径2/2（15.096秒），静态exit0。这些是分次验证，不拼成全仓全绿。原始命令、证据与遗留项统一记录在PROJECT_PLAN.md本Milestone节。未进行真实MCP公网/systemd/READY验收，正式跨MCP重启保活仍未交付。下一M-P2-STABILITY-01复用该工具核查正常v5登记失败，不新增reader版本或放宽期限/恢复次数。

##### M-P2-STABILITY-01：租约失链证据与发布观察（2026-11-07）

**故障定位模块已交付；稳定性修复仍未交付。** 原属性拒绝新增可选白名单leaseObservation（STAT与TYPE/UID/MODE/LINKS/SIZE），仍是ENTRY_SCOPE/原错误码，不放宽lease检查，不改变v3/v4/v5或恢复预算。原缺字段诊断继续解析，额外/混合/异常getter数据不进入报告。

现有`node scripts/worker-lifecycle-check.cjs --path both --scenario normal`同时报告登记请求、state/ledger rename、issued/proof独占写入及lease创建/删除的父进程观察；仍是每例最多96条固定记录。`registrationObservation.complete`只表示未超过记录上限，不代表拿到了完整内核时序；`publicationObservations`为观察条数；每角色`firstRefusal`为首条已解析拒绝，`precedingPublication`为它前面最近的父进程发布观察，`exitObservedBeforeStartupResult`表示收到退出事件是否早于启动结果，无任一证据时为null。发布write-finished/rename-finished也不等于目录fsync完成。观察器影响调度，不用这些时间做性能结论或推断相邻事件因果。

可重复验证确定性场景（只创建自身合成状态与Node子进程）：

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
nice -n 10 /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node --test --test-concurrency=1 test/worker-registration-stability.test.cjs
```

该组保留原scope拒绝，使用真实unlink和真实fd stat，不伪造元数据。在原controller进程内，测试专用preload暂缓首次lease stat，父进程照常完成bootstrap execution lease释放后恢复；原controller以paused/ENTRY_SCOPE/STAT/LINKS拒绝并自行撤掉socket，父进程随后finish-controls/socket-stat/MISSING。没有人为移走socket或杀角色。测试IPC可能延续进程存活，只证明端点关闭；不证明自然退出或历史那次v5故障同因。直接scope测试还核对坏权限、硬链接、超大文件继续拒绝，文件缺失和未完成JSON语义保持。

**最终证据：** 七文件90/90、CLI正常两路径2/2（发布观察18/30、清理2）及静态通过；前次七文件因启动周期变化而无最终汇总/退出码，记中断而非通过。完整命令、耗时、原始日志及历史归因限制见PROJECT_PLAN同名节，不拼成全仓/公网/systemd验收。

**下一批评审边界：** 先设计原登记租约释放临界段的成对读写协调，复用原owner、固定本代记录、已有暂停与原截止，列清丢确认/撤权/到期/未知lease负例。原有state/ledger有界重读授权不涵盖lease；任何改变暂停门禁、协调协议或lease拒绝语义的方案先具体评审。不把新LINKS诊断当作自动重试/解锁许可，不增加reader策略版本。本批未启停真实服务/daemon、开放公网、改普通MCP/Jobs/业务/QA/linger或Git提交；正式跨MCP重启保活仍未实现。

##### M-P2-STABILITY-02：登记租约释放协调评审与验收设计（2026-11-07）

**历史评审批次已完成；其后owner已批准M-P2-STABILITY-03仅本机完整开发与统一回归，交付见下一节。** 本批只新增`test/worker-registration-release-review.test.cjs`并更新文档，没有修改src、package、配置或生产默认值。M-P2-STABILITY-01的历史自然v5/MISSING仍未定因，已确认的受控租约失链路径也尚未修复。

**源码依赖核查与实际证据**

实际顺序为：`worker-instance-events.prepare`取得bootstrap执行租约→完成只读登记→`manager.finish(verified=true)`核验各代、保存execution=complete→`registry.unlock`→返回进程内bootstrapReceipt→coordinator的`scope.complete(receipt)`才发布bootstrap-complete.json→原finish-registration/commit。`Registry.unlock`还供普通mutation、普通执行和失败收尾使用，不应直接为全部调用加入登记例外。

新增真实本机测试观察一次完整v5启动：执行租约释放前ledger已complete、issued存在、租约精确匹配，但最终proof不存在；释放后lease不存在，proof仍不存在；启动完成后proof才出现。因此，“等到最终proof存在才释放租约”会形成循环依赖。候选方案只协调**成功bootstrap finish的确切租约**，在原unlock周围完成，后续scope.complete与finish-registration的完整证明校验继续执行。

另一个真实文件测试在原scope打开lease后unlink，分别保留路径缺失、重建同字节文件、换入未知mutation租约和符号链接：四种情况都按原STAT/LINKS拒绝，替换inode/内容及符号链接目标保留。由此不能把“旧fd失链”直接当作“当前路径没有租约”，也不能依同样内容认定同一个文件。现有回归并未实现或验证下述新协调成功链。

**M-P2-STABILITY-03原评审方案：默认关闭的本机bootstrap释放屏障（实施状态见下一节）**

1. **选择与兼容。** 只给本机`createNativeStartup`/coordinator组合增加显式布尔`registrationReleaseCoordination`，默认false；true仅接受现有v5，v3/v4与普通v5保持原行为。显式true时，两份原角色请求增加同一个固定可选releaseCoordination标记，由已有controlRequestHashes绑定；两角色及owner选择必须一致。默认请求不增加字段，已有记录/证明版本与reader策略不变；旧实现/混合模式拒绝新请求，不静默降级。没有MCP/普通Jobs/环境变量/用户CLI开关。
2. **进程内权限接入。** 协调器在原bootstrap permit中绑定一次性释放协调器；manager仅在持有同registry、原owner、原registrationId/launchId/三代、原issued及确切bootstrap执行租约的成功finish分支调用。通过进程内品牌/私有状态关联，不能由反序列化JSON、任意函数或磁盘记录重建许可。普通`Registry.unlock`原样保留，普通manager、mutation及失败acquire收尾不进入此路径。通过scope私有释放方法串接原unlock，不能开放通用“跳过lease”参数。
3. **双角色先暂停。** 新增两个固定、受原token与固定请求Schema保护的私有请求`prepare-registration-release`、`finish-registration-release`，沿用请求体≤2KiB、无Origin和已有socket权限限制。prepare绑定原登记请求hash、registrationId、原角色nonce/请求hash、leaseId/完整lease hash、issued hash及complete ledger/entries的摘要；完整读验原lease的600/单链接/普通文件、原owner/授权/根目录/双时钟及本代登记，再在同一个gate串行队列排空本角色正在执行的lease读取后ACK。owner只有收到并核实两份ACK，且再次核实原作用域和确切租约后，才允许一次原unlock。ACK只表示暂停，不表示释放、READY或执行授权。
4. **暂停范围和预算。** 在原registration paused阶段增加私有release子状态；确认暂停后，仅暂停lease文件读取，原身份、授权、root、state/ledger检查及原计时器继续。普通响应/新请求/finish-registration/动作始终拒绝。lease读取例外只能由绑定原gate/角色/登记/租约/截止的进程内能力使用，不能用于普通nativeLaunchScope、其他reader或外部调用。共同窗口最多5秒且≤原登记/授权/角色截止，每RPC仍≤1秒；从首次prepare前计算固定共同墙钟/单调截止，排队与第二角色共用余量，不重置或续期。旧state/ledger各一次重开及16次状态读取上限不变；不增加lease重试/重开额度。
5. **释放后完整核验。** 原owner执行原`registry.unlock`并完成原目录同步，再发送finish。两角色在仍拒绝响应的状态下核对原owner/boot/start、授权/根目录、登记请求/请求hash、原issued、原complete ledger/entries及leaseId；确认lease路径确实不存在后才恢复原paused读取。文件存在但内容是JSON null/false/空文件、未知新租约、符号/硬链接均不能当“不存在”；不用仅返回null的JSON读取替代路径缺失证明。这里不要求尚未生成的bootstrap-complete。两份finish成功后原finish才返回released=true，协议生成原receipt，coordinator照常生成/验证原最终proof并完成原commit；仍不READY/admit。
6. **异常不接管。** prepare丢ACK/第一角色失败→不unlink，原complete ledger/租约保留；释放后finish失败/丢ACK→不重发、不重建租约、不发布成功receipt/proof，记录未核实并关闭。协调失败不能由`finish(verified=false)`再次释放或消耗第二次许可。到期/撤权/身份或root改变/未知lease/owner死亡→拒绝、关闭、保留实际证据；不抢锁、不清未知租约、不接管、不补写成功状态。已完成的unlink不回滚，不能在失败报告中谎称旧lease仍存在。两个角色可能处于不同子状态，但都保持原登记未完成、禁止admit。
7. **本机范围与验收。** 实施只用原Node角色、私有Unix通信/合成状态和替身manager；不启停真实unit/daemon、不发送真实READY、不开放公网、不改业务/QA/账号/linger、不提交Git。保留当前原模式失链→MISSING的严格用例；新显式模式验证同一交错不提前打开lease读者、两份释放确认及完整原登记成功，并执行下表负例。测试不得以mock成功/负例通过替代真实子进程新模式登记，也不能以通过声明普通命令跨MCP重启保活交付。

**拟定状态流与接线**

原registration保持paused；release子状态为unused→preparing→paused→verifying→finished。每角色prepare/finish均一次使用；未知/失败进入closed，不自动回到unused。原gate的串行队列与截止继续生效。

| 模块 | 后续获批后最小接线 |
|---|---|
| worker-native-startup / native-control / registration-policy | 传递显式选择；严格核验可选标记、请求hash和双方一致性；默认序列化保持。不是新reader策略或证明版本。 |
| worker-control-registration / bootstrap | 绑定原permit的专用释放协调器与共同预算；生成/核验两角色固定请求及回执，完成后才返回原finish。不能依赖未来proof。 |
| worker-instances / instance-events | 仅成功bootstrap finish调用私有协调释放；其他unlock、quarantine及普通manager保持；未核实不产生bootstrapReceipt。 |
| worker-registration-gate / submission / native-control | 原队列排空、一次性release子状态、固定私有请求与限定scope能力；例外期间拒绝响应，结束时完整校验后恢复，旧读取不放宽。 |
| diagnostics / fixtures / tests | 添加固定失败阶段白名单；默认/新显式、原子交错与负例、真实子进程收尾统一回归，原始证据保留。 |

**实施验收矩阵（待实现后执行，不能当作本批通过）**

| 场景 | 必须验证 |
|---|---|
| 默认false、显式v3/v4、旧证明 | 原行为/格式保持；v3/v4选择true在启动前拒绝；混合选择/旧证明重放拒绝。 |
| 正常与原fd交错 | 原模式仍安全拒绝；新模式真实排空旧读→双ACK→单次unlock→双finish→原最终proof/commit，期间无正常响应/READY/admit。 |
| ACK丢失、重复/冲突prepare或finish | prepare不确定不unlink；finish不确定不重试/回滚/成功receipt；原记录与单次许可保留。 |
| 伪造许可、错误role/registrationId/lease/hash/nonce | 原owner/本代/精确记录关联不成立则拒绝，不消费别的租约或调用其他manager。 |
| 同内容换inode、未知租约、JSON null/false/空文件、符号/硬链接 | 不把文件存在当缺失，不删替换证据，不恢复放行。 |
| 撤权/到期/短预算/时钟回退/owner或角色死亡/root替换 | 原截止生效，失败关闭，不续期、接管或猜测清理。覆盖两份ACK之间、unlink前后及finish间隙。 |
| 普通mutation/失败acquire/E1/E2与普通Jobs | 未选择的路径不受影响，不能把新许可转成stop/重跑/公开权限；不保证失败收尾中的相同errno消失。 |
| 收尾与持久状态 | 每个注入点都比较真实lease存在性/ledger/receipt/proof与未知状态；只清理本次拥有的测试进程，未核实不报完整成功。 |

**信任边界：** 方案沿用原协作型同UID模型，不提供同UID恶意操作者/root隔离；不承诺检测暂停期间被他人换入又删掉、在核验时已不在的临时文件，也不把用户态核验和unlink宣称为操作系统原子授权。需要独立身份/强隔离时另行设计。

**实施前具体评审依据（历史）：** 该方案将限定暂停期间的“每次都读lease，不确定即关闭”改为“双角色已确认暂停后临时停止读lease，原writer释放后完整核验”；还增加私有RPC、角色请求可选字段及进程内释放权限。这是PROJECT_PLAN前批要求具体评审的协调/安全语义变化，原state/ledger重读授权和普通“继续”不包括它。M-P2-STABILITY-02结束时仅完成材料和现有门禁实测；随后owner明确答复“同意，仅本机完整开发与统一回归”，M-P2-STABILITY-03已按此授权实施，不能据此推断生产启用。

##### M-P2-STABILITY-03：默认关闭的本机bootstrap释放屏障（2026-11-07，已交付）

**授权：** owner已明确答复“同意，仅本机完整开发与统一回归”，批准上一节七项方案。此实现只在原owner本机显式选择，默认仍关闭；不接普通MCP/Jobs，不启动真实服务、发送真实READY、公开公网或提交Git。前文“未实施/待批准”作为对应历史，不覆盖本节实际状态。

**实现链：** 真实v5原角色请求/nonce/本代记录→原permit一次性绑定→complete ledger→双角色串行排空旧租约读取并ACK→原owner再次验证身份、授权、root、原角色存活和确切lease→一次原unlock/同步→两角色完整确认lease路径缺失、原issued及complete ledger→原receipt→原最终proof与commit。最终proof仍不参与释放前条件，避免循环依赖。原模式失链fd仍按原规则拒绝，新模式从读写协调上避免在正常成功释放时制造这个fd窗口。

| 模块/接口 | 实际行为 |
|---|---|
| createNativeStartup / createControlRegistration | 新增`registrationReleaseCoordination=false`，只接受布尔；true仅允许现有v5。没有用户CLI、环境变量、MCP工具或业务配置开关。默认序列化请求无新字段。 |
| role requests / policy | 显式true时，两份原请求含固定`releaseCoordination=bootstrap-lease-release-v1`，仍为request5/record3/原proof版本；已有controlRequestHashes绑定整个请求。标记错误、旧策略携带标记、混合标记、改hash后重放均拒绝，未新增reader策略版本。 |
| worker-registration-release.cjs | 新本机私有模块：WeakMap品牌的owner协调器和暂停读取能力、固定真实Unix RPC、共同预算及严格结果核验。协调器只接受原进程owner及原固定transport，不用任意RPC回调伪造双ACK；每次完整复核owner/boot/start、授权/root/原三角色身份与UID、原记录/ledger和socket身份。令牌不持久化或输出。 |
| bootstrap / manager.finish | 只有同registry、原owner/登记/三代/issued及真实permit绑定的成功bootstrap finish进入`releaseBootstrapLease`；一次使用，失败不能借quarantine再次释放。普通Registry.unlock、mutation、失败acquire及未选择的新旧路径保持。协调未确认完成不能生成成功receipt/proof。 |
| gate / submission | 原串行队列排空旧读后才暂停；仅持有绑定本gate/原spec/两种真实reader的进程内能力可临时跳过lease读取，仍检查身份/授权/root/state/ledger/时钟并拒绝普通响应。prepare/finish严格固定字段且各一次；错误、重放、到期或撤权关闭。伪造JSON能力不能取得例外。 |
| 释放后校验 | finish在暂停响应状态恢复真实lease读取，再确认路径确实ENOENT、原issued/complete ledger和原身份；JSON null/false/空文件、未知文件、符号/硬链接均不当“缺失”。两份finish后仍走原finish-registration/proof/commit才登记成功；不READY/admit。 |
| 诊断 | 原安全摘要增加可选固定`releaseStage`，贯穿scope→coordinator→native结果及私有记录；角色固定RELEASE_CHECK原因。没有原错误消息、路径、凭据/nonce或任意字段；旧无该字段摘要兼容。 |

**预算与失败：** 共同墙钟/单调窗口≤5秒且不超过原登记、授权、角色截止；每个RPC继续≤1秒/请求体≤2KiB。文件系统unlock使用**共同剩余**窗口，不新开5秒或延长原T；原state/ledger各一次重开和16次状态读取上限不变，没有lease重试额度。超时/丢ACK/角色或owner退出后不重发、不回滚重建lease、不接管，不补成功receipt/proof。文件系统操作一经提交不能据JS超时承诺内核副作用已取消；unlock阶段不确定时只报未核实，实际lease状态需读证据。原同UID协作模型及其局限保持。

**实际验证：** 最终十文件143/143（272.829秒）、补充集成四项4/4（29.666秒）、未选择新模式的原CLI两路径2/2（14.396秒）、静态exit0（11.619秒），源码摘要期间保持。新主模块28项覆盖：两种替身拓扑、许可/模式拒绝、同一真实旧fd排空及暂停期间零lease-open、ACK丢失/超时/nonce或Schema错误、窗口扩张拒绝、父进程/角色侧路径替换保留、撤权/root替换、原owner实际SIGKILL、角色死亡、独立共同截止关闭、重复prepare/finish与安全诊断。额外四项确认两ACK后撤权/root变更在unlock前拒绝，以及显式新模式可完成原E1收件/关闭和E2终止/外部关闭/查询无重放；manager/cgroup/READY仍为替身。旧事件测试包含本机loopback MCP，不能称真实公网或systemd验收。未穷举所有故障与时间点的笛卡尔组合。

开发中接线2/3因测试wire默认变换误传row而失败，修正后3/3；模块首批23/24，v1替身的unlock钩子加入四次权限探测超过新实现逐步1秒限制，已按获批“每RPC≤1秒、共同操作≤5秒”纠正文件系统步骤预算。上述为开发中快照，原失败日志保留；最终冻结代码后才取得十文件统一结果。完整命令与证据索引见PROJECT_PLAN同名节，不拼接为全仓全绿。

**复测（只创建自身合成状态和本机进程）：**

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
nice -n 10 /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node --test --test-concurrency=1 test/worker-registration-release.test.cjs test/worker-registration-release-integration.test.cjs
```

这会包含针对自身测试进程的SIGKILL/故障注入，未指向业务或真实服务；不是部署命令。正常API由开发者显式选择，不提供用户CLI开关。

**遗留与后续：** 只修复已确认的成功bootstrap释放交错，默认仍保守旧路径；历史那次自然MISSING不能回溯证明同因，其他原子替换/极短窗口仍可能拒绝，不能承诺零失败。正式命令跨MCP重启保活、真实systemd/READY/cgroup及普通Jobs接入仍未完成。下一完整M-P2-STABILITY-04先整理默认采用的验收依据、故障状态/接入边界及回退方案，不自动把新开关变成默认或增加用户CLI；实际默认或生产/原生服务变更须按具体范围评审。

#### M-P2-STABILITY-04：默认采用与产品接入评审（2026-11-07）

**状态：评审及契约回归已交付；实际默认采用未实施。** 本节接续M-P2-STABILITY-03的本机授权，不扩大到真实systemd、普通Jobs、用户CLI或公网。新测试只用自身合成目录、Node子进程和私有Unix端点；替身manager/cgroup/READY不能证明操作系统已执行原生生命周期动作。

**当前入口与接入缺口：**

| 层次 | 源码事实 | 接入前需补齐 |
|---|---|---|
| 普通`lb start` / bridge | `src/bridge.cjs`调用`server.start`；后者配置普通Jobs和JobArchive，不调用createNativeStartup。关停仍killAll并等待命令退出。 | 明确用户选择的后端和生命周期契约；两种公网入口必须共用相同权限/截止/停止语义，不靠入口类型改变执行权限。 |
| 本机组合 | createNativeStartup默认v5、释放协调默认false；登记成功只返回snapshot，不READY/admit。 | 可先采用已实现的v5释放协调；这一项不等于让MCP执行命令或跨重启保活。 |
| 实验MCP包装 | worker-mcp的startWorkerMcp显式attach原worker，仅本机loopback；maintenanceHandoff独立于stop/panic，到期仍stop。createApp拒绝实验后端与归档/两类guard混用。 | 将来分别设计后端与归档、授权窗口、撤权监控的组合，不能删除现有拒绝条件绕过；区分输出归档恢复和运行中命令存活，查询原jobId不重跑。 |
| 原生执行与退出 | worker-systemd有受限适配能力，但E2明确拒绝真实systemd driver，READY是实验回调。 | 原生通知、单元身份/InvocationID/组空、原owner异常与到期收尾须独立授权并验收；不能把模拟动作包装成正式实现。 |

**故障状态和回退矩阵：**

| 实际位置/证据 | 应报告 | 允许的处理 |
|---|---|---|
| prepare失败或ACK不完整，原unlock未执行 | 登记未核实；实际原lease可能仍在 | 保留lease/记录，关闭本次角色；不以关闭开关重试原实例，不补成功proof。 |
| unlock超时/异常或owner中途退出 | 释放未核实，不能断言租约存在或已删除 | 只读核对原文件/进程身份；不能据超时声称内核操作已撤销，不重发unlock、重建lease或接管。 |
| 原unlock已完成，finish确认丢失 | lease可能已缺失，但登记仍未核实 | 缺失不是完成证明；保留结果、禁止自动补finish/receipt或重新提交角色。 |
| 登记verified但READY/admit均false | 本机登记成功，尚非已服务 | 只进入既有显式实验流程；不擅自放行MCP或借此宣称命令保活。 |
| 普通MCP重启后只有结果归档可读 | 已确认结果可恢复；未确认命令结果按原中断错误处理 | 查询原jobId和实际状态，不能把结果归档说成进程保活，更不能自动重跑。 |
| 希望退回旧释放策略 | 只改变下一独立启动的选择 | 原实例须按原身份/许可处理，不删除未知锁、不重用同名/同代、不重置截止。默认回退不是失败补偿。 |

新`test/worker-registration-adoption.test.cjs`六组对照（两种拓扑×省略/false/true）核对当前0/0/4次释放RPC、两角色标记/版本、原配置/deadline、一次提交/不可重复start、无READY/admit；第七项真实丢ACK后以同registry构造false工厂，仍在preflight拒绝，未改变原记录和lease。连同既有四项E1/E2/撤权/root集成及两项原释放顺序/严格路径回归，统一**13/13、exit0、86.096秒**；静态**exit0、11.934秒**。证据路径、完整命令见PROJECT_PLAN同名节。这不是稳定性概率试验，没有做真实systemd/公网验证；历史自然失败仍待证据，原短窗口等拒绝保持。

**M-P2-STABILITY-05当时的候选方案（后续已具体批准并完成，当前状态见下节）：**

1. 只在createNativeStartup省略registrationReleaseCoordination时按registrationPolicy计算默认：v5为true，显式v3/v4为false。不可简单写默认true，否则旧策略省略开关会被现有构造器拒绝。
2. 明确传false仍走旧路径；旧策略明确true仍拒绝。createControlRegistration/createNativeControlSubmitter的独立默认false及REGISTRATION_POLICY常量保持；不改变普通MCP/Jobs。
3. 更新默认选择测试，覆盖v5省略/false/true、v3/v4省略/false/非法true。成功登记依旧无READY/admit；保留旧严格失链拒绝和失败实例不能原地回退测试。
4. 不增reader/请求/证明版本，不变更共同≤5秒、单RPC≤1秒、原截止、重读预算或身份核验。原两角色标记与hash保持严格一致。
5. 统一原登记→E1→E2→关闭和异常矩阵；既有本机实验CLI仅因调用工厂而采用该选择，不增加CLI/环境/业务配置开关。不因偶发失败自动回退、重试或扩大时间。
6. 仅本机开发与回归，集中更新文档；不操作真实unit/公网、业务/QA/账号/linger，不Git提交。后端产品接入和原生验收分别安排后续完整里程碑，不能从默认采用推导已授权。

**评审结论：** 已有确定性交错修复和本机闭环证据，足以提出上述有限本机默认采用方案；不足以批准普通Jobs替换、无人值守运行或生产生命周期。真正的Coding体验交付还需后端接入及异常退出端到端验收，继续堆叠reader版本不能替代这些工作。

#### M-P2-STABILITY-05：本机组合默认采用与旧策略兼容（2026-11-08）

**已获明确授权并完成。** 用户答复“同意，仅本机开发与统一回归”，批准上节六项方案；本节取代旧批次对于组合工厂“当前默认false/尚未采用”的状态描述。普通Jobs、独立工厂与产品部署边界保持。

| 调用 | 当前实际选择 |
|---|---|
| createNativeStartup省略策略/开关，或v5开关省略/undefined | v5，释放协调true；原两角色请求带既有固定标记，仍为request5/record3及原证明版本。 |
| createNativeStartup的v5显式false | 原严格释放路径，不发两种新释放RPC。 |
| createNativeStartup的v3/v4开关省略或false | 原旧策略/原释放路径，不携带协调标记；不因v5默认采用失去兼容。 |
| v3/v4显式true、null/数字/字符串等无效开关或无效策略 | 在原构造器拒绝，不分配owner或dispatch。 |
| 独立createNativeControlSubmitter/createControlRegistration | 原默认false不变；REGISTRATION_POLICY常量和普通MCP/Jobs选择不变。 |

实际src改动仅组合工厂默认参数及解释注释，沿用原真实permit、请求hash、原owner/身份/授权、一次unlock和最终proof/commit链。没有新增reader、Schema/证明版本、恢复额度、RPC或用户CLI；共同≤5秒、每RPC≤1秒、原T及state读取上限不变。

**接口衔接与异常闭环：** 采用契约从7项扩至13项，两种替身拓扑核对省略/undefined/false/true和原截止，另核对旧策略省略/false及非法true。默认E1/E2集成不再用显式optIn包装，实际走省略参数路径；原native-startup身份证明加入协调标记检查。旧fd受控失链测试显式false，继续证明旧路径保守拒绝，未删原断言。丢ACK故障改用新默认后，原实例新建false工厂仍在preflight拒绝，原lease/失败结果保持；没有自动回退、重新提交或补成功证明。

**统一结果：** 八文件**108/108、exit0、383.475秒**（adoption、release、release-integration、stability、native-startup、native-control、registration-policy、lifecycle-check），fail/cancelled/skipped均0；包括正常链、事件丢确认/冲突、READY拒绝、发布确认丢失、角色/owner退出、未知路径/撤权/root替换及原截止。静态**exit0、9.866秒**。后续启动周期内补实际CLI `node scripts/worker-lifecycle-check.cjs --path both --scenario normal`：**2/2、exit0、9.819秒**，登记2、清理2、预期拒绝0。没有本批失败需重新验证。

继续时原PTY及/tmp指针已不存在，设备处于新启动周期；持久目录中统一日志与exit0已完整，全部src/test与受测摘要一致，故未重跑整批。不能仅凭启动周期变化推断断电原因，也不以该变化否定已完整记录的结果。证据路径及命令见PROJECT_PLAN同名节；未Git提交、真实服务/daemon启停、开放公网或改变业务/QA/账号/linger。

**仍然只是本机原型：** manager/cgroup/READY是替身；现有实验CLI跟随组合工厂的默认选择不等于普通`lb start`启用worker。没有普通MCP重启保活、原生systemd停止/组空/通知或公网验收；原自然MISSING和短窗口限制不销案。下一完整M-P2-PRODUCT-01先闭合后端选择、归档、原jobId查询、维护交接与终止优先级的接入方案及兼容/拒绝契约，不删除原createApp后端混用保护。实际产品接线或原生操作须根据具体方案讨论，不能从本次默认选择授权推断已批准。

#### M-P2-PRODUCT-01：产品后端接入方案与兼容契约（2026-11-08）

**评审及可执行契约已完成，实际产品接线未实施。** 本批新增`test/worker-product-contract.test.cjs`，不修改src、默认运行入口或原门禁。四文件统一57/57、exit0、74.373秒；静态exit0、12.339秒，完整命令及私有证据位置见PROJECT_PLAN同名节。以下“目标接入”是后续设计，不是已实现API/CLI或部署授权。

**已核实的数据与身份契约：**

| 项目 | 普通服务 | 独立实验worker |
|---|---|---|
| 当前创建路径 | bridge→server.start→Jobs+JobArchive | 显式startWorkerMcp→attachPrototypeBackend→createApp；不由lb start选择 |
| 正在执行的命令 | 服务进程持有，正常stop关闭后终止 | 原worker持有；仅显式维护交接可在控制器变化后继续，原截止/撤权仍终止 |
| 归档所有者 | 原Jobs持有单写者锁，stop并确认无运行作业后关闭 | 原worker持有锁；交接时控制器不得再次initialize同一归档，不转移/删除锁 |
| 身份含义 | runtimeInstanceId是MCP实例；sourceRuntimeInstanceId为产生该结果的原运行实例 | MCP runtime可以变化；commandBackend.workerRuntimeInstanceId独立标识worker，sourceRuntimeInstanceId指向worker |
| 查询恢复 | 已确认结果historyRecovered=true，沿用原jobId；不恢复进程 | 同一个仍活着的worker完成原job时historyRecovered=false，即使MCP实例已变 |
| 未确认结果 | incompleteArchivedJobIds及JOB_INTERRUPTED，可按页读已有日志 | 使用相同Jobs/归档契约，不能凭部分输出猜成功、重跑或接管原进程 |
| 设备/worker重启 | 不保活 | 不保活；固定域名不改变这个事实 |

新增真实loopback MCP验证普通服务已完成job和stop终止job在重启后的同ID恢复、UTF-8日志及一次性计数；不完整归档用明确的合成artifact经真实MCP验证，不能称作实际断电恢复。另一项维护交接验证新MCP/原worker、原job/锁/截止不变，第二归档初始化LOCKED且失败者close不释放原锁。最后一项使用真实品牌backend核对archive/publicGuard/codingGuard/其他config均拒绝，目录/锁不变、无新命令。读取返回的actionMayHaveCompleted=false只表示这次查询没有执行动作，不能推断旧命令从未运行。

**生命周期优先级与失败处理：**

| 情况 | 必须保持的规则 | 当前依据/限制 |
|---|---|---|
| 维护请求与在途工具 | 关闭新准入、排空已接受调用、原身份/授权仍有效才交接，不取消原截止 | 现有worker-MCP真实请求及drain回归通过；不能把普通SIGTERM当维护 |
| stop/panic与维护并发 | 终止请求优先于维护，不能给出detached成功后绕过终止；失败交接不授权继续运行 | 原两个方向的并发与生命周期stop latch回归通过；不同终止原因之间仍沿用现有首次终止锁定，不新增panic升级协议 |
| 到期/撤权而控制器不在 | worker原看门狗仍执行终止，不依赖新控制器连接 | 原无控制器expiry/revocation回归通过；原生系统守卫独立性另验 |
| RPC确认丢失 | 停止以原receipt+实际原进程退出核验；run不重发，查询原job | 丢run确认、停止ACK-only、缺失worker等回归通过；ACK不等于已停止/组空 |
| 未知PID/InvocationID/组或租约 | 不对替代目标stop，不清理未知锁，不补成功回执；报告未核实 | lifecycle中的manager/group为替身；真实systemd尚未验收 |
| 交接或接入失败 | 不自动切回普通Jobs重跑，不创建新worker接管旧job，不延长原T | 只读查证并保留原状态；新启动必须是另一个明确选择的、独立核验的实例 |

**目标接入方案与实施顺序：**

1. **先统一只读恢复描述（下一M-P2-PRODUCT-02）。** 在现有connection_info及Schema/Agent指引中增量表达“谁执行、何种恢复、原jobId/来源、归档与禁止重放”；保留旧字段，不改变实际权限/动作。普通服务如实显示无跨重启保活，实验能力只在实验实例报告；描述不能作为准入、停止或维护许可。
2. **再完成一个明确选择的本机后端组合闭环。** 普通Jobs继续默认；首个worker目标仅一个已授权sandbox工作区，shell/desktop关闭，不静默迁移正在执行的普通Jobs。原owner必须把同一registry/context、原三代/worker runtime、授权/root/最早截止和运行时许可关联起来；登记JSON或一个backend对象不能自行授权放行。createNativeStartup现在只到登记、不READY/admit，不能直接将其快照接在server.start后宣布可用。后续准入/维护/终止组合涉及生命周期，需先形成具体接口与失败矩阵评审。
3. **归档与截止随同后端组合设计。** worker始终单写者；控制器只通过既有worker接口查询，不启第二JobArchive、复制工程或给普通Jobs导入运行中job。取worker授权、服务公开窗口、Coding窗口及清理预留的最早截止，在worker创建前固定；若现有worker截止超过外层允许预算，沿用attach的拒绝而不是只改显示期限。不能删除createApp当前混用保护；只有新增经过评审的组合验证和真实对应测试后，才考虑具体受限接入路径。
4. **补齐原生动作闭环后才考虑正式入口。** E2实验driver拒绝真实systemd driver，模拟READY/组空不能顶替原生证据。先通过下方矩阵、受限本机试验，再分别讨论现有Cloudflare/Funnel入口的显式接入；同一后端权限/停止/截止规则不随域名改变，不新加远程授权工具，不默认开启自启或linger。真实unit/公网窗口仍须原有明确授权。

**原生验收矩阵（当前均不得据本批替身测试标为通过）：**

| 必须验收 | 所需独立证据 | 拒绝/回退条件 |
|---|---|---|
| 原三角色身份与归属 | 生成unit、PID/boot/start、InvocationID、所属cgroup及允许的属性确实匹配 | 同名换代、未知调用者、错误组或不确定状态不提交/不接管 |
| READY与准入 | 原guard确实发送，manager独立观察原代接受及正确状态；命令/文件写入准入仍需对应原授权 | 登记成功或notify回调返回不等于READY已接受；失败不放行MCP |
| 终止链 | 控制器入口/原进程关闭→原worker/jobs结束→组空→外部核验原guard退出 | 任一ACK、receipt或组观察缺失均未核实，不根据PID不存在单独宣布成功 |
| 原owner失效与共同截止 | guard不依赖旧owner会话，原T不变；终止预算仍有上界 | owner死亡不重建原permit、不接管；测试中断须保留原证据 |
| 真实维护交接 | 同worker/job/归档锁/授权及原T，新旧控制器身份可分辨；终止仍优先 | 交接前后权限/原代/截止变化拒绝，不回放命令 |
| 两类公网入口 | 受控窗口中的真实SDK/网页调用、到期关闭和外网关闭核对 | 固定域名或healthz成功不能替代工具调用/撤销证据 |

**回退与上线判断：** 目前仅能确认数据契约及独立原型的本机行为，尚不具备产品接入验收条件。未来失败实例保持未核实状态，由原许可处理；只有确认旧命令结束、归档释放及入口关闭后，才可另行手动选择普通后端新实例。换模式不重用旧运行中的job/lease，旧结果仅在原授权归档允许范围内查询。不能因本批没有测试失败就自动切后端、迁移业务或批准上线。

#### M-P2-PRODUCT-02：统一后端恢复描述与Agent契约（2026-11-08）

**已实现描述模块并完成统一回归，未接线产品后端。** 新`src/command-recovery.cjs`集中提供describeCommandRecovery及commandRecoverySchema；server在原connection_info调用完成活动工作区/审计/身份/归档准备检查后，按实际后端和当前命令权限生成commandRecovery。该模块不调用RPC、文件、manager或进程，不持有许可、不决定后端或改变生命周期。

| 字段 | 当前语义 |
|---|---|
| version=1 | 可选描述对象的格式版本；不升级worker请求、登记或证明。原agentExperienceVersion及旧字段保持。 |
| advisoryOnly=true / grantsPermissions=false / renewsAccess=false | 仅建议性事实描述，不能当执行、维护、停服、续期或准入许可。 |
| commandsEnabled | 当前工作区的命令开关；与原commandPolicy同源，不由远程参数覆盖。即使runningJobs描述某能力，commandsEnabled=false仍不得执行。 |
| executionOwner / executionRuntimeInstanceId | 普通后端为mcp-process及当前MCP ID，实验后端为worker-process及原worker ID；不替换历史job自己的来源ID。 |
| sourceRuntimeComparison | 明确历史sourceRuntimeInstanceId应与runtimeInstanceId还是commandBackend.workerRuntimeInstanceId比较。历史已确认结果可以来自旧ID，这不意味着原进程仍活着。 |
| runningJobs | 跨MCP会话为true；跨普通服务重启、执行方重启、设备重启均false。跨显式维护交接仅实验后端true，仍须本机合法交接、原worker/授权及截止有效，不证明当前job的存活。 |
| results | 归档启用/当前可用分开；confirmedResultsRecoverable跟随当前可用性，仍受原授权/保留期限/容量和记录完整性限制。未确认最终结果的错误码为JOB_INTERRUPTED，查询动作的无副作用不代表原命令没执行。 |
| automaticReplay=false | 不由描述推导自动重跑、进程重建或未知任务接管。 |

**兼容与错误：** tool-schemas在原connection_info中将新对象设为optional，服务器当前总是返回；旧响应删除该对象后仍可由新Schema解析，旧字段/工具名/参数不改。新对象内部固定结构及安全常量由Schema约束；描述构造器拒绝非法布尔、无效runtime或“归档可用但未启用”的内部矛盾。Agent指引提供无新字段时的旧版读法，明确描述不授权、historyRecovered不是进程恢复，继续查询同一个jobId。accessWindow仍是独立的原实时提示，不持久化或被描述模块续期。入门指南只新增实际使用解释，没有加入开发过程编号。

**验证：** 新14项模块/Agent检查（两种后端×三种归档状态×两种命令权限共12项，另无效参数和指引），增强原product-contract中真实MCP正常重启、原worker交接、tools/list和旧响应兼容；补2项真实MCP负例：归档被其他存活owner锁定时报告不可恢复、拒绝命令且保留原锁，commands撤销后描述更新且执行继续拒绝。七文件统一57/57、exit0、41.381秒，静态exit0、11.615秒；完整命令/私有证据见PROJECT_PLAN同名节。不是与上一批同为57项的结果相加；无本批失败、未运行全仓全量或公网/真实unit。

**worker接入判断和下一批：** 现有原型具有独立执行、受限归档、job恢复、登记协调及实验收尾证据，仍缺普通服务的完整产品组合与真实原生验收。当前收益是让不同Agent正确理解已存在的恢复能力，不是新增保活。PROJECT_PLAN同名节将余下工作收敛为三个完整门槛：M-P2-PRODUCT-03本机产品组合闭环→M-P2-NATIVE-01真实受管进程闭环→M-P2-ROLLOUT-01日常入口及网页客户端验收。第三项通过才适合列为正常显式可选功能；改默认值需更充分稳定性证据。不能给出可靠日期，也不把每项等同一次对话。后续应集中接入和实机验证，不继续扩增reader/登记版本；改变准入/生命周期或操作真实unit/公网按具体方案评审授权。

#### NATIVE-INTEGRATION-01：原生产品接线整批方案（2026-11-09 提出；本机整批接线于 2026-11-10 收尾）

**实际阻塞与已完成组件：** systemd245本机help显示systemd-notify是独立命令；辅助命令退出成功不能代替原guard MainPID的通知接受。已实现`ready-transport`同进程N-API机制，独立接收端内核凭据验证原Node身份，不改NotifyAccess=main。原systemd driver.stop仅接受普通execution lease，E2写terminal-execution；E2停止后立即观察退出的合同也不适合systemd --no-block。原controller runtime/guard启动等待受T内预算约束，因此不能仅换driver就声称到期E2可用。

**状态更新（2026-11-10）：** 下方八项合同已由 11-09 下午写入工作区的整批接线实现，并由 11-10 本轮批次补齐独立证据复核、manifest 清理策略驱动、角色 prepare 硬预算/取消、owner 产物预检与静态检查覆盖后完成统一回归；表格保留为当时的设计/拒绝边界历史，不再表示「未实现」。专项 22/22＋10/10＋56/56、`npm run check` exit0，全量 1529/1517/12 的失败归因见 PROJECT_PLAN 同名节。实机 unit 安装/启停、manager 实际通知接受、日常入口与公网接入仍分别需要完整维护授权；`deploymentReady` 始终 false。

| 整批合同（设计/实施边界，保留历史） | 实施/拒绝边界 |
|---|---|
| 1. 显式原生产品模式 | 独立本机工厂及固定角色入口；普通createNativeStartup、实验E2、Jobs/lb及两类隧道默认保持。新私有native产品manifest绑定原owner/context/三代/launch及清理策略，哈希进入原生专用进程内许可和作用域；原v5字段/证明保持，manifest文件本身不是许可。未知旧状态不采用。 |
| 2. 固定原角色接线 | 原owner使用一次性私有能力，通过原controller/guard各自600 Unix端点准备E2；仅固定prepare/status请求、≤4KiB、每RPC≤1秒、整个准备仍≤10秒且≤T。完整核对原登记/PID/boot/start/授权，原角色中创建真实terminal句柄并由controller管理MCP子进程，不把新PID冒充旧角色。重复只查同ID、不重发动作、失败关闭，旧模式不接此端点。 |
| 3. 收尾存活与许可分离 | 仅新原生模式，controller可仅为收尾存活至≤T+60；guard启动等待≤T+5，通知后RuntimeMax≤60秒、停止≤5秒，外部观察始终≤T+70。MCP/文件/命令授权仍在原T截止，不延长项目许可。新模式需单独校验这些实际native属性，不能修改普通v5的期限谓词或按新时间重新锚定。 |
| 4. 真正的原生E2权限 | 新专用driver绑定同registry的真实native观察器及原owner进程内E2许可；原terminal-execution lease、claim/ledger、执行ID/原三代及unit/InvocationID/PID/cgroup必须全部匹配才准发送一次stop。普通execution租约规则保持，不把原生driver包成lab driver、不以文件重建permit、不允许新owner接管。到期/撤权只能使用T前已armed的原收尾能力。 |
| 5. 主进程通知及独立接受观察 | 显式新guard入口加载可信本机编译产物，捕获原NOTIFY_SOCKET，仅在原E2的notify阶段回调一次；由注册MainPID自身发送固定READY=1。仍须查验原unit/InvocationID/MainPID/NotifyAccess及实际active/running/时间戳，不把sent=true当readyAccepted。普通模块不自动读取环境、不自动发送。 |
| 6. 异步停止与有界观察 | 每个controller/worker仅提交一次固定systemctl --user --no-block stop（≤1秒），随后仅只读观察退出/原控制组清空，每角色≤15秒并受原执行60秒及T+60共同限制。失败/丢ACK/未知替代/残留不再提交stop、不操作未知PID或释放lease；guard退出由外部核验≤T+70。旧实验E2的1500ms动作和原有判断保持不变。 |
| 7. 产品闭环和异常 | 接回已完成的产品工厂，保持同worker/job/归档锁/端口及原T；维护只换MCP子进程，终止优先。覆盖通知未接受、异步退出/残留、丢确认、原身份/root/权限/截止变化及owner死亡；不改变原无owner接管的边界，不补成功证明。 |
| 8. 仅本机完整实现与回归 | 用真实Node/Unix/loopback和自身测试通知socket、注入systemctl/proc/cgroup/manager完成整批。禁止操作真实unit/READY/socket、公网、业务/QA、账号/网络/linger/Git。实机unit安装/启停、真正manager接受和公网接入仍分别需维护授权；本批成功也不直接列为正常功能。 |

**审批原因：** 用户此前明确要求重大架构/安全机制变更先讨论；此处新增专用原生终止许可、私有角色准备入口、异步退出观察，以及T之后只收尾的受管进程存活策略，超出上一批仅本机产品组合及本批独立传输组件。不能以“任务继续”推导可以把普通lease检查改宽。批准后以完整接线/资源管理/故障回归为一个批次，不再逐条请求确认；若无法在保留原许可边界下整合，则记录阻塞，不伪报实机通过。

**当前传输组件交付：** `src/native/ready-transport.c`、`src/ready-transport.cjs`、显式build CLI及20个测试已完成。四文件相关65/65、静态通过；编译使用已有cc/Node头文件，不安装依赖。构建目标必须是当前用户700空目录，产物/receipt 600、单链接及摘要/架构/N-API一致；不覆盖已有输出。加载不发送、只接受显式socketPath，socket全为测试自建；每句柄一次有效尝试，无任意消息/环境发现/凭据冒充或自动重试。sent只代表内核接收了发送，不证明systemd接受；原生代码摘要校验不提供同UID恶意修改隔离。详细证据及限制见PROJECT_PLAN同名节。

仅构建的可复制命令（不会发送通知或启停服务）：

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
ready_build_dir=$(mktemp -d /tmp/localbridge-ready-build.XXXXXX)
/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node scripts/build-ready-transport.cjs "$ready_build_dir"
```

#### M-P2-PRODUCT-03：本机产品组合闭环（2026-11-09，已按授权完成本机组合）

**状态：用户明确同意十项方案，核心组合及本机回归已完成。** 下表为已批准并实施的合同；接线前核查保留作设计依据。新增产品门禁、稳定原 controller/MCP 子进程组合、同 job 维护和原 E2 终止已经落地；普通 MCP/Jobs、真实受管进程及公网仍不接入。详细进度、命令和最终验证以 PROJECT_PLAN.md 的同名节为准。

**确定性约束：** 新`test/worker-product-admission.test.cjs`4项验证原生v5角色在登记及readiness review成功后仍不准入，向原真实私有端点POST `/admit`返回404，原普通manager仍拒绝acquire；直接把launch-status.registering改为admitted使registered terminal scope拒绝，E2已武装后改phase也在notify/stop前返回not-started。另确认guard在activating/start待命状态即可完成E2双arm，未发送READY、未开MCP。旧worker-launch完整fixture已有另一套admitted状态机，其成功不能覆盖native-v5这些约束。

已按授权采用**稳定的原controller监护进程＋可重建的受管MCP子进程**。维护时只替换MCP子进程，保持原三角色PID/boot/start/InvocationID/三代及登记证明，避免把一个新PID冒充原controller。保留launch-status和v5原gate不变，以独立、默认不存在的产品门禁约束新入口；不把注册快照直接改成准入证明。

| 十项已批准合同（仅本机） | 本机实现/拒绝边界 |
|---|---|
| 1. 显式实验组合 | 新本机组合工厂只由原owner主动调用，单一原授权sandbox工作区；固定实验角色包装与受管子进程，不接普通Jobs/lb、环境变量或远程MCP授权工具。普通工厂/请求/证明/reader及默认行为保持。 |
| 2. 原身份与分层状态 | 原controller变为稳定监护进程，原guard保持待命/终止职责；MCP子进程是受管子进程而非新登记角色。旧launch-status/registering和PINNED文件不改；独立product-state元数据只描述产品门禁，不对旧模块伪报admitted。 |
| 3. 真正准入条件 | 原owner、registry/context、三代/原三角色身份、worker runtime、root、当前授权和原T完整复核；新增进程内真实E2会话绑定检查，确认原E2双arm，不以可伪造的offer JSON或任意adapter替代。原E2许可仍只在原owner内使用，不传给MCP子进程。guard standby是可服务前提，终止READY仅在原终止链中发送。 |
| 4. 固定私有控制面 | 产品专用prepare/open/quiesce/replace/close/status请求仅在原私有600 Unix端点，固定Schema/原目标及一次性本机能力，绑定原owner和操作ID；能力不暴露给工作区token持有者，不输出URL/token/原能力。消息和产品元数据各≤4KiB，普通/未知动作拒绝。数据文件不是许可，同UID协作不声称强隔离。 |
| 5. 预算及失败准入 | 原E2准备仍≤5秒，额外产品准入≤5秒，共≤10秒且≤原T；每产品私有RPC≤1秒，异步操作查询同ID，不重发动作。旧权限、reader恢复额度和E2执行/观察预算保持。部分准备/丢确认/身份变化进入未核实并保持关闭，不放宽读者、补成功记录或自动回退。 |
| 6. loopback与归档 | 只创建监护进程自己的MCP子进程，127.0.0.1监听、原workspace/token/worker及截止；原worker单写归档，不开启第二writer。首次可用内核分配端口，替换复用该固定私有端口；旧子进程未核实退出或端口被未知进程占用就拒绝，不换端口、不结束未知持有者，不增加公网代理。独立MCP握手核对实际runtime/root/权限后才报告成功。 |
| 7. 维护闭环 | 原owner明确发起，关闭新准入、按原≤5秒排空语义交接，核验旧MCP子进程退出后才能串行启动新子进程；总交接/替换≤10秒且≤原T。原controller/guard/worker、jobId、归档锁和原T保持，不重登记原角色；任意时刻最多一个受管MCP子进程。重复查询仅读原结果，未知/丢ACK不重试或创建替代进程，普通SIGTERM和意外退出不推断为维护。 |
| 8. 终止优先和资源核验 | stop/panic/到期/撤权先封闭产品入口，使用原E2许可完成controller→worker→外部guard退出。原controller退出必须包括其受管MCP子进程退出/组空，替身也不能仅查监护PID就冒称组空。原worker独立授权/截止看门狗保留，关闭请求不变成保活许可。 |
| 9. owner死亡/异常 | 不接管或重建原owner的E2许可；监护进程封闭自己的入口，结束自身持有的MCP子进程。该MCP实例只按既有backend.stop/原receipt机制尝试核实本来绑定的worker，不产生manager/E2新权限；不确定就保留未知及原证据，仍由原worker截止约束，不能承诺owner死亡已完整清理。未知/替代PID、socket、root或unit不操作。 |
| 10. 完整验收与操作范围 | 本批一次交付登记→E2武装→产品准入→文件编辑/沙箱命令→受管MCP交接/原job恢复→终止/退出；负例覆盖原身份/权限/根目录/截止、冲突/重放/丢确认、owner/监护/MCP子进程死亡、子进程残留/端口占用和终止优先。仅本机Node/Unix/loopback、注入manager及模拟READY/组空；不发真实READY、不操作真实unit/公网、不改业务/QA/账号/linger或提交Git。始终experimental/deploymentReady=false。 |

旧原型不新增产品路径，旧gate与registered scope不放松。产品门禁不能借普通lease绕过registering保护；新组合只持原专用E2动作能力，原manager普通acquire继续拒绝。实际原生dispatcher、系统级子进程组空与公网接入仍在后续既定Milestone，不能把本机受管MCP子进程替换称作整套操作系统服务任意重启保活。

**本次前置回归：** 首轮三文件29/30、exit1、69.211秒：新测试将原模块动作前拒绝错误期望为unknown，实际为not-started；修正精确断言，未改生产逻辑。最终三文件30/30、exit0、82.793秒，静态exit0、11.728秒。命令和证据见PROJECT_PLAN同名节；未运行全仓全量/真实服务/公网。新测试不开放MCP、不发送通知或操作manager；旧launcher对照仅在自身合成环境中包含loopback与沙箱任务。

**实际接口与权限边界：**

| 接口/模块 | 当前组合合同 |
|---|---|
| `prepareLocalProductSession({registry,driver,prepareRoles,clock})` | 原 owner 显式准备真实 E2，并创建产品组合；返回本机 `status()/handoff()/stop(reason)`、port及实验身份字段。已有真实 execution/permit 可交给 `createLocalProductSession`，伪造或跨 registry 对象拒绝；未知结果不通过重建工厂重试。 |
| `startLocalProductController({registry,terminal,onChild?})` | 仅在原 controller 中持有同 registry 的真实 terminal handle 才能安装私有端点；未双 arm、未收到原 owner 准备能力时不创建 MCP。当前真实角色接线由固定实验 wrapper 选择，不是原生 unit 启动入口。onChild只供本机观察，不授予权限。 |
| 原 E2 绑定检查 | WeakMap关联原对象、permit与registry；查验未使用、未终止、原权限/截止及当前scope。保留v5原证明、三角色身份、原phase和reader规则，数据文件不能替代原permit。 |
| 两类能力 | owner控制凭据只用于产品Unix请求；子进程只接收单独IPC能力并核对offer中的对应摘要。工作区token或子进程凭据调用owner端点均拒绝，新元数据不持久化两类原始能力。E2 permit仍只保存在原owner进程。 |
| 身份/时间与状态 | 子进程必须属于原controller，独立MCP initialize/connection_info/workspace_info复核实际runtime/root/权限/截止。准备/维护都计入前置与末尾验证，原T不续；维护期间、操作ID变化或终止竞态时不返回旧缓存实例。私有RPC有总超时、连接上限和结束连接规则。 |
| 一次执行与退出 | 每次操作ID只执行一次，重复可查原结果，冲突拒绝；丢ACK只读查回。终止先锁定，不允许再启动子进程；确认旧子进程退出后才创建下一个。原worker/归档锁/任务及截止不变。原角色、root或固定记录变化可能只能返回unverified，不能生成关闭成功证明。 |

**实际验证：** 十四文件相关统一 **172/172，exit0，835.461秒**。统一后收紧能力分层、计时、连接回收和状态一致性，最后两文件专项 **18/18，exit0，145.490秒**；4个私有读/RPC/时限单测、14个真实本机进程/loopback组合测试；最终静态 **exit0，13.232秒**。覆盖实际文件写入、沙箱命令、同端口/同worker/同jobId及归档锁维护、错误凭据/重复/冲突/丢ACK、原角色与子进程/owner死亡、root与原记录变化、端口未知占用、到期和终止优先/残留组拒绝。不是全仓全量，不把重复回归相加。一次设备启动周期变化造成的无最终退出码专项按中断保留，摘要核对后重新验证；最终日志/源码摘要见PROJECT_PLAN证据目录。

**保留限制与下一批：** 此处只有注入manager/通知/组空观察，不证明真实systemd或网页重连验收；同UID恶意绕过不在隔离承诺内。owner死亡不取得E2新权，未知/残留保留证据。下一完整M-P2-NATIVE-01须对接固定原生角色入口与受限真实driver，并经单独维护授权验证InvocationID/cgroup/通知、完整维护/终止和退出；通过后再开展日常lb/两类隧道及ChatGPT/Arena验收。本批未改账号/业务/QA/网络/linger、启停真实服务/公网、安装依赖或Git提交。

#### M-P2-EXEC-02：终止结果只读诊断与隔离集成验收（2026-11-07）

**已交付，未增加动作权限。** 新增`src/worker-terminal-review.cjs`；不调用RPC、notify、driver、manager动作或租约解锁，不修改原终止模块、MCP/Jobs及任何默认选择。独立观察进程只读固定元数据，输出是诊断，不能据此取得/恢复执行许可或宣称真实服务已验收。

| API | 当前行为与使用顺序 |
|---|---|
| `captureTerminalReviewAnchor({registry})` | 原owner在未执行的本机E2实例中、原T前、完整v5 scope仍成立时捕获。要求真实registry；保存执行ID、原context/三代/固定记录摘要及私有目录dev/ino，验证无claim/result/lease。返回可通过本机IPC传给观察者的冻结摘要数据，不含URL token/offer能力值，不是permit；不写文件或修改armed状态。 |
| `inspectTerminalExecution({directory,anchor,event?})` | 仅显式本机调用，不新增用户CLI、MCP工具或自动扫描目录。观察者不必是原owner；只打开白名单中的固定文件，关联调用者提供的原锚点。可选原event按既有事件Schema规范化后验证请求hash，未提供event时只报告记录间hash关联，不能还原未持久化的事件reason。 |
| 返回分类 | prepared（只有未执行记录，不证明运行时已armed）、claimed-incomplete、not-started、action-unknown、stopped-awaiting-close、release-unverified、closed-recorded。无效证据统一unverified/unavailable并给固定stage/code；不把缺失、JSON null/false/0/数组等伪装成不存在。 |
| 独立观察字段 | ownerState区分alive/exited/identity-changed/different-boot/unknown；rootState、leaseState与记录阶段分开。读取boot ID后再判断旧PID，避免设备重启且旧PID不存在时被误归为同周期退出。未知租约保持原样，只报告UNKNOWN_LEASE_PRESERVED。 |
| 记录与权限事实 | `recordedFacts`及`recordedCompletion`只描述一致记录；failureStage为已验证白名单字段。executionVerified、nativeEvidence、actionsAllowed、permitReconstructed、deploymentReady始终false，readOnly始终true。即使closed记录/ledger/无lease关联完整，也不单靠JSON证明操作系统控制组已空。 |

**读安全与一致性：** 目录须当前UID/700、真实目录且与原锚点dev/ino一致。原固定记录≤64KiB，新增terminal元数据≤4KiB；文件须当前UID/600/普通文件/单链接。使用只读NOFOLLOW/NONBLOCK，读到有限EOF，比较前后fd/path身份、大小、mtime/ctime；符号链接、硬链接、FIFO和超限拒绝。初始两次快照及owner/root观察后的最终快照不一致即返回SNAPSHOT_CHANGED，无自动重读、预算扩展或动作恢复。测试证明open无写标志，目录成员/文件内容/inode/mode/mtime/ctime保持；内核可能更新atime，不把它算作应用写操作。

**摘要与字段规范：** 原协议以既有序列化内容计算SHA-256，诊断时先严格校验但保留原context对象用于已有摘要比较，不用Zod重排后的对象重新推断原hash。事件输入则按原事件Schema规范化，故调用者的属性排列不影响匹配原运行中的规范化事件。所有错误只返回固定code/stage；不输出路径、token、能力值、原异常或原记录。捕获不可信错误的reviewCode只读取一次，避免getter通过“检查后换值”泄漏内容；缺失或throw null也使用固定回退。

**关系校验：** 校验固定记录与原锚点、三代不变、ledger/context、eventId/executionId/requestHash、claim原截止、READY/各角色退出顺序、result→finish→closed事实一致及退休/租约状态。释放前的finish不能被当成closed，closed缺finish、仍持lease或仍有bound角色均拒绝。没有自动清理未知lease、接管已退出owner、重建原permit、补发通知/停止或重跑任务。

**证据与局限：** 合成记录用于Schema/读器负例，并不证明真实v5登记；真实集成另用原Node角色与私有RPC的E2 fixture，让独立观察进程比较正常停止/关闭、丢确认、释放不确定与原owner实际SIGKILL后的记录。READY/cgroup仍为替身，没有真实systemd、原生通知、服务或公网验收。摘要锚点来自调用者选择的原owner，不是数字签名；同UID恶意篡改者可构造自洽的整套动态记录，诊断无法据此认证历史执行事实，故始终不返回executionVerified=true。观察只说明读取时的状态，不锁定进程未来存活。读取旧记录不延长原T或任何动作窗口。

**实际回归：** 首批三文件58/70，11项新诊断/夹具摘要顺序问题和1项原READY负例失败；修复后42/42，补错误字段快照后最终43/43；原READY负例仅做一次定向复核1/1，不能据此销案或拼成全仓全绿。原失败只保存到not-started和空动作计数，具体内层原因不足，未擅自归因负载/网络/诊断器；只增强原断言失败时的安全结果摘要。静态及收尾见PROJECT_PLAN的M-P2-EXEC-02，未改变原终止门禁。

**下一完整批次 M-P2-EXEC-03：终止发布一致性与失败证据闭环。** 集中复现READY前异常拒绝，串联原角色退出/固定失败原因、私有文件发布与lease状态、原owner及独立观察者的诊断和集成回归；先固定证据，不靠自动重试、放宽未知状态或继续添加登记reader版本。若修复需要改变发布/协调协议或恢复权限，再形成具体方案评审。生产接线、真实服务和正式跨重启保活仍后置。

#### M-P2-EXEC-01：本机专用终止执行与退出闭环（2026-11-06）

**授权与交付：** owner明确答复“同意，仅本机开发与统一回归”，批准下节八项方案。已实现默认关闭的本机E2组合，完整正常链路与故障回归见PROJECT_PLAN对应条目；下节“待批准/拟议”保留为设计历史，由本节授权和实际边界取代。E2仍非普通MCP/Jobs后端，不能据此宣称正式跨MCP重启保活可用。

**新增`src/worker-terminal.cjs`：**

| 接口 | 实际行为/边界 |
|---|---|
| `createTerminalLabDriver` | 显式包装inspect/stop/observeReady的本机注入实现并加进程内品牌，拒绝现有原生systemd driver。没有默认执行器、命令、unit选择参数、CLI/环境开关或远程工具。品牌不是同UID恶意调用者的安全隔离。 |
| `prepareTerminalExecution` | 仅原owner、真实已登记v5、原root/身份/时钟和空闲ledger/租约；独占offer并在共同≤5秒且≤T的准备预算内完成两角色接入，返回只在原进程内有效的一次性permit及闭环对象。记录不能重建permit；部分准备失败不回退/接管/重试，原记录保留，角色仍受自身固定截止约束。 |
| `startTerminalRole` | 显式在原controller/guard测试包装进程调用；核对原PID/boot/start、UID、原登记快照和offer后建立600私有Unix端点。arm时关闭旧只读控制端点，继续受E2的身份、记录和双时钟监控；不是修改真实unit。notify只由原guard调用注入回调，不能据其resolve宣称READY接受。 |
| `run(permit,event)` | 严格限定executionId/eventId及stop/panic/expired/revoked；拒绝controller-exit、额外字段和伪造permit。独占claim与执行关联租约后，guard模拟通知→owner独立observeReady→controller停止/原代退出及组空→worker同样核验。已按自身规则退出的角色只在原InvocationID、进程不存在且组空均确认后跳过无必要stop；不按同名新代操作。 |
| `expire(permit)` | 只使用armed时固定的本地expired模板，达到原墙钟或单调截止后才可触发；`run`在T后不能接新事件。执行分别取min(start+60秒,T+60秒)，读观察最多T+70秒。角色自身收到notify时也固定不超过60秒的本地执行边界；没有窗口续期或重新生成锚点。 |
| `query(permit,event)` | 仅读回原事件及精确持久结果；精确重复run也走此路径，不重通知/重stop。真实私有RPC丢确认后，notifyAttempted与readyObserved分开，停止链不继续。身份/原截止/未知lease或记录不可信时仍拒绝查询，不能为恢复而放宽作用域。 |
| `observeClosed(permit)` | 停止结果尚不等于完整完成。仅原owner独立观察原guard代退出与组空，重新核对claim/result后，将三代退休、持久化finish准备、完成ledger并释放确切本次lease，最后发布closed记录才返回verified/released。观察或释放不确定即unknown，不用普通manager重新acquire，也不由guard自stop。 |

**持久记录及失败语义：** 私有700目录，新增offer/claim/result/finish/closed固定600记录，各≤4KiB。offer中的私有能力值不进输出/URL；`terminal-execution`租约额外绑定executionId及原owner，用独占发布与原registry解锁核对，不碰旧未知租约。claim、result与请求hash绑定；finish先记released=false，实际释放后才发布closed的released=true。owner存活期间仍用内存原件复核磁盘记录，不能替换文件就把unknown改成成功。结果区分not-started/unknown/stopped，并提供固定failureStage、notifyAttempted、readyObserved、各角色退出事实和actionMayHaveCompleted；只有外部核验完成才verified。失败可能保留租约/证据，不能自动清理未知状态。

**撤权例外的精确范围：** armed之前要求原权限完全一致；之后只容许enabled/write/commands撤销及其派生commandMode变化，固定project/token/deadline/root/身份/其他配置仍核对。loadPrototype原规则继续禁止host shell/desktop。例外仅供T前原owner已准备的一次终止；没有新开发命令或新的普通manager许可。worker自身因撤权/到期退出时照常核验原代组空，不强求仍在运行再stop。普通项目工具、原授权逻辑和v5登记预算不变。

**与E1兼容：** `worker-event-scope.cjs`抽取同一只读核验，E1保留只允许owner/guard；单独导出仅准备阶段用的terminal scope，限定v5并允许原controller核验自身。存在本次terminal offer时E1拒绝接入，不能让E1回执升级执行权；无E2 offer的旧实例不受影响。普通manager的registering门禁完全保持，未加入通用布尔例外。

**真实与替身证据：** 新fixture用原固定Node角色完成v5登记后显式交接到E2，在真正原controller/guard PID内运行私有RPC；driver仅终止本次拥有的测试子进程，cgroup及READY状态为替身。覆盖原owner真实SIGKILL后的角色关闭/活跃租约保留；没有新owner接管、终止补发或自报完整完成。所有能力仍明确标记`evidence=local-injected-only`、admitted/deploymentReady=false。没有真实sd_notify、真实systemd服务/控制组或公网验收。

**本批发现并修复：** 首批138/140中，撤权后的commandMode由sandbox派生成disabled，原固定字段比较过严；将此派生值与commands一致性核对，保留固定身份及禁止host shell。另有测试fixture用替身覆盖原生driver引用，现分别保存并核验原生driver确实拒绝。补充已退出角色收尾、claim/result再次复核、guard外部退休与释放后完成记录，防误报成功。实际测试命令、分次计数和证据在PROJECT_PLAN统一记录，未把分次拼成全量全绿。

**仍未实现：** controller-exit保留/控制器重接、原owner死亡后自主终止、设备或MCP重启后重建许可、真实READY/硬期限/控制组竞态及普通MCP/Jobs接线。跨进程IPC断开只能算不确定；在途注入动作可能晚完成，因此超时后不继续下一动作、保留actionMayHaveCompleted，不宣称取消已撤回外部动作。失败记录和租约没有自动重跑/重置/清理。

**下一完整Milestone建议 M-P2-EXEC-02：终止结果只读诊断与隔离集成验收。** 复用本批固定记录，设计/实现只读状态审计，区分未开始、停止已验证、关闭未知、租约释放不确定、原owner退出和记录缺失/篡改；诊断不重建permit、不触发notify/stop/解锁、不启用普通后端。把独立观察者与部分完成/丢确认场景集中成一批；若需改变未知状态恢复或新增动作权限，仍先单独评审，不直接跳到生产部署。

#### M-P2-EVENT-02：E2执行许可与关闭闭环设计审查（2026-11-06）

**本节是设计交付，尚未实施E2。** 依照REG-02后继规划，审查现有源码、扩展已有A8离线模型核查，并给出下一完整实施批次；没有修改运行时门禁、READY行为、期限或租约。以下“拟”接口/记录不是可用命令，不能据此部署或调用。

初学者说明：E1像“签收通知”，E2才是“凭特定许可执行并核对现场”。签收、动作已发出、进程已退出、整个控制组已清空是四种不同证据，不能互相替代。固定入口、现有作业归档也不会补齐这些证据。

##### 1. 源码约束与已确认缺口

| 现有模块 | 实际约束/缺口 | 设计结论 |
|---|---|---|
| `worker-event-channel.cjs` / `worker-event-scope.cjs` | E1只收件；scope要求三角色bound、无租约、无终止记录、原owner活着、T之前，且绑定完整旧快照。 | E1保持不变。不能将其回执作为执行令牌，也不能让它在ledger变化、角色退出或T后继续宣称同一live scope。 |
| `worker-instances.cjs` startupGate/acquire/stop | 普通租约要求admitted；bootstrap许可只读，不能stop；未知lease保留。 | 不把registering提前改成admitted，不让bootstrap许可升级。E2须独立、一次性、限定本代的终止许可，普通acquire规则不变。 |
| `worker-native-control.cjs` / `worker-submission.cjs` | 入口持续核验原owner/状态/双时钟，T到期拒绝；guard为Type=notify，待命尚未发READY。 | 直接调用A8 trigger会与原入口关闭规则冲突；必须单独评审显式E2执行模式，并禁止默认登记v5因此自动获得执行能力。 |
| `worker-staged.cjs` createStagedGuard | A8只是注入回调模型，notify resolve后调用execute；接受回调的kept/stopped，不验证真正sd_notify/原生服务状态。 | 可复用预算、重复事件和abort行为的测试，不能直接充当原生执行器。新增反例证明：notify回调给出否定值仍可进入execute，panic的execute回调给kept也可在模型中verified；这是模型证据缺口，不代表现有MCP执行漏洞。 |
| `worker-guard.cjs` / `worker-instance-events.cjs` | 旧事件管线能区分controller-exit与终止原因，依赖已授权manager，记录claim/result/finish；不能绕过其租约前置。 | 保留原动作及持久记录语义；未来只通过严格适配接入，不能把E1 receipt改写成旧guard-event，或绕过manager直接按unit名stop。 |
| `worker-systemd-policy.cjs` / `worker-systemd.cjs` | 已有guard待命/执行时限模板、完整代身份观察；未完成真实通知、队列延迟、同名替换与外部控制组排空验收。 | 原生READY和stop仍独立验收，ACK不是退出证明；本机替身通过不能作为真实systemd保证。 |

##### 2. M-P2-EXEC-01原设计提案（已获授权，实际实现见上节）

**建议边界：默认关闭的本机终止执行闭环。** 不一次性纳入worker保留/控制器重接、生产后端或真实systemd。一个批次完成许可、角色协作、固定顺序、结果持久化、丢确认恢复、关闭观察和统一故障矩阵，不再逐个reader协议迭代。

1. **权限与调用者：** 仅原owner、已登记v5的原guard，显式注入本机替身driver/notify；不新增登记协议版本，不提供CLI参数、环境变量、普通MCP/Jobs或远程授权入口。E2是单独执行契约，不复用E1能力值、URL token或bootstrap许可；不自动把旧E1实例转成执行实例。默认登记仍只读。
2. **终止许可：** 原owner在T之前完成完整scope核验后，持有不可由JSON伪造的进程内一次性许可；关联固定executionId、launchId、runtime、三代、原owner/guard PID+boot+start、UID、root dev/ino、原授权hash及双时钟锚点。私有600持久记录仅证明状态，不作为可重建许可。只允许snapshot、先controller后worker的stop和finish；拒绝命令、重新启动、任意unit、guard自stop、换owner或新租约接管。普通manager的registering门禁不改变；增加的专用入口必须验证许可品牌与精确执行关联，不能只接收布尔标志。
3. **生命周期：** 登记/待命阶段不消耗60秒。显式E2准备须先核验无未知lease/事件/动作记录，独占固定执行offer并与两角色确认后方可armed；此后E1交付路径关闭而非放宽其reader。专用E2 reader按精确阶段和本次许可关联校验；只接受本次执行的ledger/lease及结果变化，其他状态漂移仍拒绝。执行模式不能静默插入当前E1/native入口。两角色确认丢失为unverified，不自动恢复旧模式或重新准备。
4. **事件与预算：** 首期只执行stop/panic/expired/revoked；controller-exit明确返回不支持，不能默认保留worker。事件只绑定本次执行；精确重复读同一结果，不重发动作/READY、重置预算或建立第二次执行。T之后不接受公网/owner新投递；若需要到期清理，仅由T前armed的固定本地expired模板触发，原owner必须仍可证明存活且所有专用条件成立，不能把E1延长到T之后。start=原墙钟/单调时钟同时取样；执行截止分别min(start+60秒,T+60秒)，任一到达即abort；外部观察最多T+70秒，不是新动作宽限。绝不由Date.now重新推导单调锚点。原资源限制与终止标记保持。
5. **READY与动作顺序：** 先持久claim并取得专用许可、核验原guard当前身份和待命属性，再由原guard主进程调用固定notify接口。notify返回/发送成功只记attempted，不当作READY已接受；原owner必须通过替身/未来native观察核对原InvocationID、MainPID、ActiveState/SubState及notify激活状态，核验截止后才能要求原owner manager执行controller stop→观察原代退出/控制组空→worker stop→同样核验。首期只允许verified stopped；kept一律unverified。普通admission始终false。真实sd_notify/systemd写入不属于首次本机授权。
6. **持久状态与异常：** 固定私有目录700、元数据600，单记录≤4KiB，单次通信≤1秒、操作≤5秒且受上述总截止；已有终止动作可以使用现有manager更短的1.5秒边界，不放大。一次执行保存claim/result/finish，原eventId+请求hash绑定，结果区分not-started/unknown/stopped。动作发出后超时/ACK丢失标记actionMayHaveCompleted，不因未收到响应而重试stop；只读查询同一结果。未知记录、失败发布、错代、错误权限、时钟回退或不确定lease均保留证据、关闭新请求且不能release为成功。撤销项目读写权限不授予新任务；T前明确授权的终止许可可仅核对冻结原身份和终止范围继续收尾，不能沿用会因撤权而拒绝的普通项目执行scope，更不能忽略变化继续开发。这一窄化终止例外须明确批准后才实现。
7. **关闭与owner死亡：** worker/controller退出结果不等于guard退出。guard完成结果落盘后关闭通道并结束自身；仅原owner在执行动作结束后，以独立只读观察核验原guard PID代退出、LastInvocationID及控制组空，才报告guardExitVerified。查不到服务、RPC断开、ACK或guard自报均不够。owner死亡/不可证明存活时拒绝后续动作，保留unknown和租约，不让新owner接管；不在此批授予无owner兜底执行。既有worker自身撤权/到期规则和原生硬期限仍生效，但本机测试不得宣称它们已在真实systemd验收。外部观察不能为自stop取得新普通租约，也不能像现有verifyGuardExit那样在registering阶段重新acquire后假设可行。
8. **范围与验收：** 只用本机Node/私有Unix通信/虚拟时钟/替身manager；不触碰真实unit/daemon、NOTIFY_SOCKET、生产MCP、业务/QA、账号/linger/公网。完成下表统一回归及本机完整终止链路后再更文档。真实控制组排空、同名服务替换竞态、controller-exit保留与MCP重启后接续作为后续独立完整里程碑；此批完成仍不宣称正式跨重启保活。

##### 3. 状态与证据契约（拟议，不是现成API）

| 状态 | 必须具备的证据 | 允许的下一步 |
|---|---|---|
| registered（现有） | 原登记/证明和live快照 | E1签收；没有执行权 |
| armed（拟新增独立E2状态） | 原owner进程内许可、两角色确认、独占offer、无未知lease | 原T前固定终止事件；原T时本地模板，不自动READY |
| claimed | 同一event/executionId独占claim，专用lease关联 | 一次notify尝试；并发或冲突拒绝 |
| notifying → executing | owner独立确认原guard激活，双时钟未超限 | 一次controller stop/观察，再worker stop/观察 |
| terminal-result | 结果与原request/三代一致；两控制组确证空 | 只读finish/通道关闭/guard退出；不接新任务 |
| externally-closed | 原owner独立确认guard原代退出与组空、成功finish | 本机闭环verified；deploymentReady仍false |
| unknown/unverified | ACK/结果/身份/时钟/lease任一不确定 | 保留证据、停止新动作；不补发、不换owner、不续期 |

拟输出始终区分received、notifyAttempted、readyObserved、controllerExitVerified、workerExitVerified、guardExitVerified、actionMayHaveCompleted；未提供证据写false或unknown，不能由单个verified字段推导。E1旧返回结构保持原样；E2自己的版本/严格字段在具体实现评审中固定，不靠修改登记v5表达执行权。

##### 4. 一次批次验收矩阵

| 场景 | 预期结果 |
|---|---|
| 正常四种终止原因 | 原身份、固定动作顺序、动作各最多一次、结果/finish持久化、外部guard退出观察；不admit |
| 重复/冲突/并发/超大/错能力 | 精确重复不更新inode/预算/次数；其他拒绝，原事件保留 |
| 错owner/UID/root/三代/证明；混用E1/旧登记 | 不取得许可、不notify、不动作；不能借旧文件重建品牌许可 |
| READY发送失败/ACK未知/激活未证实/激活晚到 | 不执行controller/worker动作；重复查询不重新notify |
| controller stop ACK丢失、进程仍活、组未空、错InvocationID | unknown或unverified，不触发下一worker动作、不按同名新服务重试 |
| worker stop后结果写入失败/finish失败 | actionMayHaveCompleted，不宣称完整成功或release未知租约 |
| guard自报退出/仅进程退出/残留控制组/LastInvocationID不明 | guardExitVerified=false；只读观察，不stop自己或替代实例 |
| 原T、T+60、T+70及wall/monotonic单独超限 | 分别停止新任务、执行、观察；不允许切换锚点或用重连续期 |
| 撤权/stop/panic/到期本地触发 | 仅原预授权终止范围；项目新任务关闭，不把终止例外泛化 |
| 原owner死亡/仅IPC断开/guard死亡/旧lease | 不推定接管或完整关闭；保留unknown和证据，不伪造原生兜底 |
| 未显式选择E2、普通manager/MCP/Jobs | 与当前版本相同，E1回执仍executed/ready/admitted=false |

##### 5. 本批离线核查交付

`test/fixtures/worker-owner-review.cjs`沿用已有A8注入模型，增加notify失败、execute失败、执行超时后晚到、dispose后晚到、T前controller-exit保留，以及两项上述证据反例；没有修改`src/`。反例通过表示准确观察模型边界，绝不表示原生READY或panic停止已通过。修正报告中陈旧的“原生事件投递未授权”措辞为“此模型没有验证原生事件传输”：E1已经单独授权并实现，模型CLI本身仍不使用它。实际验证与证据集中记录于`PROJECT_PLAN.md`的M-P2-EVENT-02条目。

#### M-P2-REG-02：本机启动默认v5与兼容交付（2026-11-06）

用户已明确批准原六项方案。`createNativeStartup`省略/undefined策略时现选择已有v5/LIR1；显式v3/v4仍可选择，`REGISTRATION_POLICY`常量、独立submitter/coordinator与普通MCP/Jobs默认不变。既有传参确保双角色request v5、record/commit v3及完整原owner/context/时钟身份一致；没有新增证明/reader版本、扩大state/ledger各一次恢复或16次state读取，不改变原T/15秒登记窗口。

原v3正常启动、E1与只读review测试保留为显式旧策略；新增默认链路和省略/undefined两层级证明核验。统一八文件337/341（362.026秒）：两项显式v3 ledger CURRENT身份竞争，另两项为新增测试误比较完整owner与嵌套PID记录；修正测试后启动整文件18/18（46.592秒）。保留旧失败断言和原始证据，不拼成341/341。实际CLI三策略各2次完整链路6/6（39.778秒），60项矩阵符合既有策略；静态通过。默认E1故障矩阵与原owner死亡验证通过，但不是长期可靠性估计或真实systemd/公网验收。

详细命令、文件、证据与限制集中于`PROJECT_PLAN.md`的M-P2-REG-02。没有启停真实服务、开放公网、改业务/QA/账号/linger或Git提交。以下REG-01“默认待评审”叙述为历史记录，已由本次明确授权及交付取代。下一完整阶段先设计评审E2执行许可、READY/关闭顺序及外部退出证明；E1仍仅确认收到，正式跨重启保活未实现。

#### M-P2-REG-01：正常登记竞争、诊断修复与完整链路核查（2026-11-05）

**状态：确定性复现、诊断和本机检查工具已交付；原默认v3的正常登记稳定性仍未解决。** 没有实施默认策略切换或新恢复例外。当前生产代码增量仅为登记失败摘要的白名单过滤及native启动传播；reader/gate/coordinator、普通MCP/Jobs和既有v3/v4/v5策略均保持。

根因用初学者的话说：读取者刚取得“旧文件编号和链接状态”的快照，另一进程用新文件原子替换路径；读取者随后查路径看到新编号，按原安全规则拒绝。延长窗口不会消除两次观察之间的替换机会。可控测试用真实fstat/rename安排该交错，不伪造Stat，也不声称准确还原历史每次失败。

| 策略 | 8项相同JSON/合法转换窗口 | 12项错误数据/撤权/权限负例 |
|---|---|---|
| v3 | 0接受、8拒绝 | 全拒绝 |
| v4 | 4接受（state）、4拒绝（ledger） | 全拒绝 |
| v5 | 8接受（现有有界复核） | 全拒绝 |

60项“符合预期”包含旧策略的保守拒绝，不等于已修复旧策略。六个实际正常样本各观察到2次state发布、8次ledger写入（空ledger初始化之后），所有ledger内容均改变；最后两次为原占用/完成标记。没有发现可直接安全删除的重复发布。必要状态仍持久化，不原地覆盖、不删检查、不扩预算或靠自动重试刷绿。

**实现：** 新增`registrationResultDiagnostic`，保留固定内层stage/step/cause、两角色准备/完成状态和有界耗时，供`worker-native-startup.cjs`在失败返回值及私有result中携带可选`registrationFailure`；不复制原异常/路径/token，摘要不构成许可。新增真实LEASE_HELD注入和getters负例；每字段读取一次后白名单过滤，防检查与输出之间变值。owner死亡fixture失败也会显示固定阶段和安全拒绝信息。

**完整工具：** `scripts/registration-event-check.cjs`结合两个新fixture，串行执行60项交错及最多6次实际本机登记→E1投递/精确重复/只读查询→关闭/回执保留→回收。固定参数、固定临时合成目录，无任意工程/命令/unit，不自动重投/续期/回退。使用、字段和边界集中在`docs/REGISTRATION_PROFILING.md`第6节；新增`test/worker-registration-workflow.test.cjs`，package静态检查已纳入新运行文件。

**实测：** 首批相关七文件320/323（335.474秒），保留三项失败：两项在登记前置捕获旧ledger身份观察拒绝，owner死亡fixture当时仅报REFUSED、根因仍未知。最终相关三文件44/44（72.107秒）；实际CLI `--samples 2` exit0、43.198秒，矩阵符合预期且三策略各2次完整链路、合计6/6；三项失败场景一次复核3/3（18.333秒）。`npm run check`通过（10.592秒）。没有把分次结果拼成一次323/323；正常小样本成功不能销掉确定性竞争，未运行全仓全量、真实systemd或公网验收。

证据：`~/.local/state/localbridge-linux/development-checks/registration-event-milestone-c5a2cd10-3a48-4712-8dd9-7e4e0b4a5113/`，700/600，保留首批失败、字段快照修改前0/1与修复后日志、最终相关测试、CLI原始JSON、静态和收尾。未安装依赖、操作硬件、启停真实unit/daemon、开放公网、改业务/QA/账号/linger或Git提交；已有用户工作树修改保留。

**下一方案已具体写入PROJECT_PLAN的M-P2-REG-02六项，尚未实施：** 只让本机`createNativeStartup`省略参数时使用现有v5，显式v3/v4保持，其他工厂/常量/普通后端默认值保持；同步审查默认与显式旧策略fixture，统一验证，不新增协议/证明版本、恢复额度或期限。当前计划明确默认策略变化须先评审，因此需要一次具体确认。v5不保证多次替换或超额恢复一定成功，原拒绝保持；若不批准该方案，再先评审发布/观察协调，而非擅自减少暂停期间检查。E2执行/READY/控制组退出及正式保活仍后置。

#### M-P2-EVENT-01：E1本机投递与持久回执交付（2026-11-05）

**授权：** owner已明确答复“同意，完成 E1 本机开发与统一回归（推荐）”。授权覆盖下方M-P2-OWNER-01六项E1边界；原E1“待批准”状态至此被本节取代。没有授权E2事件执行、实际READY、普通MCP/Jobs或真实unit/公网操作。

**状态：本机E1功能及故障矩阵已交付；整链稳定性验收仍有旧v3登记前置失败，不将相关回归写成全绿。** 新模块只供本机代码显式组合，不改变原生默认入口的参数、登记v3/v4/v5、普通MCP工具或Jobs后端。

| 闭环任务 | 实际实现及边界 |
|---|---|
| 共用登记核验 | `src/worker-event-scope.cjs`从既有只读review抽出原scope核验；默认仍要求原owner为当前进程。E1 guard侧额外要求当前进程就是原绑定guard，不能由其他进程冒充。`worker-event-readiness.cjs`保留原driver/激活/RPC及前后核验，报告仍是只读快照，不成为可序列化的事件许可。 |
| 原owner准备 | `createOwnerEventChannel({registry,driver})`要求真实品牌registry/driver，实际执行只读review；随后用独立随机本机能力、channelId和完整scopeHash独占发布`event-channel-v1.json`。不接受客户端提交的“已验证”报告，也不复用工作区URL/token。 |
| 原guard接入 | `startGuardEventReceiver({registry})`只能在原guard进程中显式调用；检查原owner及三角色PID/boot/start/UID、运行/launch/三代、绑定/登记证明、原root/授权、已有三个控制socket身份与原双时钟锚点。新增`owner-event-v1.sock`仅位于原700私有状态目录，最终模式600；没有网络端口或用户CLI开关。 |
| 固定通信 | 独立协议version=1；只接受`POST /deliver`与`POST /receipt`、固定字段、原五种reason及独立Bearer能力。消息/回复和各新增JSON文件最大4096字节，一个活动请求、至多四个短连接。单连接/请求最多1秒，操作与初始化最多5秒且受原T约束；无自动连接重试或续期。能力比对采用固定长度和timingSafeEqual。 |
| 一事件/持久回执 | 使用O_EXCL/NOFOLLOW独占写`event-received-v1.json`，文件及父目录fsync后复核，模式600。仅记录`received=true`；executed/ready/admitted/deploymentReady恒false。精确重复返回同一文件/回执，不重写、不扩大截止；冲突事件拒绝。中断/部分/未知记录保留并拒绝，不恢复写入或当成已消费动作。 |
| 丢确认/显式恢复 | 投递后传输失败返回`status=unknown, received=false`，这里false表示未取得确认，不保证远端没有收到。原owner可显式查询同一事件；未查询确认前再次deliver返回QUERY_REQUIRED。查询只读、不重投。测试实际丢掉第一次HTTP响应，随后读回原持久回执并核对inode不变。 |
| 期限和异常关闭 | 每次操作重新读取作用域；原锚点不重建，观测过的更短截止只会收紧。guard有250ms只读检查及原截止定时器，后台检查与前台发布协调；身份/root/授权/证明/租约/终止标记/文件变化或时钟回退则关闭。原owner真实退出只关闭通道，E1不执行已收到的stop事件，也不接管未知租约。 |
| 安全收尾 | owner只撤销仍匹配原inode/值的本次offer，保留receipt；guard只删除仍匹配本次inode的socket。Node正常关闭Unix listener会自动unlink绑定路径，独立探针已确认会删替换文件；当前通过持有目录fd的`/proc/self/fd/...`路径绑定，排空本模块回调后撤销绑定fd再关闭listener，最后显式核实发布路径。替换文件保留，关闭结果记unverified。同UID合作边界保持，不声称隔离同账号绕过入口或root。 |

**测试接线不冒充部署：** `test/fixtures/worker-native-startup-fixture.cjs`增加默认false的`eventGuard`选项，只有显式测试才改用`worker-event-entry.cjs`。该wrapper在同一个真实guard进程中调用既有native-control，再接E1；systemd/cgroup仍为替身。`worker-event-owner.cjs`用于真实原owner死亡场景。没有修改正式submitter默认命令或start/lb参数，也没有安装、启停真实unit。

**35项E1固定回归：** `test/worker-event-channel.test.cjs`覆盖三种既有登记策略和两种注入cgroup视图、幂等/inode、丢ACK恢复、严格字段/错能力/超限/冲突、身份/授权/root/原证明/旧租约/终止标记变化、双时钟回退与到期、截止收紧、未知文件/权限/符号链接/硬链接/部分写、socket替换、原guard退出、并发与慢请求、调用方对象修改、原owner真实SIGKILL及退出后清理。执行标记始终false；原普通manager在registering仍拒绝获取动作租约。

| 实际测试 | 结果，不混算 |
|---|---|
| 初始E1文件 | 22/31，191.382秒。9个失败均是断言把发送前拒绝错误地当成应返回unknown；已改断言要求拒绝，未放宽产品检查。 |
| 第一批六文件统一回归 | 121/124，356.361秒。两项在E1接入前的正常登记失败；旧review明确捕获LEDGER_OBSERVATION/CURRENT/IDENTITY。另一个为owner死亡测试删除目录时子进程尚未完全退出，晚到日志导致ENOTEMPTY；清理已改为验证原PID/boot/start退出后再删除。 |
| 最终源码六文件统一回归 | **124/125，exit1，415.789秒**；E1为34/35，其余90/90，cancelled/skipped均0。唯一失败是E1 mono-back用例尚未进入通道便被旧v3 guard登记门禁以STATE_FILE/NAMED/IDENTITY拒绝，failureStage=registration、两角色均已bound。保留原断言/15秒机制与拒绝日志，不能称整体全绿。 |
| 最终源码一次定向验证 | 被挡住的mono-back场景 **1/1，exit0，4.382秒**；没有重跑整批或自动重试启动。证明该场景可通过，不能据此宣布旧登记竞争已解决或合并成一次125/125。 |
| 静态与资源 | `npm run check` exit0，7.941秒；新增模块/两fixture已纳入，另核对新测试语法、diff、源码前后摘要和新文件644。私有证据700/600；最终只读服务/监听/linger及用户文件保护核验另存。 |

复现命令（仅本机临时进程/Unix通信，串行、nice10）：

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
PATH=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin:$PATH nice -n 10 node --test --test-concurrency=1 --test-reporter=tap test/worker-event-channel.test.cjs test/worker-event-readiness.test.cjs test/worker-native-startup.test.cjs test/worker-staged.test.cjs test/worker-launch.test.cjs test/worker-deployment.test.cjs
```

**遗留与下一完整批次 M-P2-REG-01：正常登记发布与E1组合稳定性。** 当前证据已超出“只有500ms余量不足”：正常窗口的旧v3也会在登记过程中出现STATE_FILE/NAMED/IDENTITY或LEDGER_OBSERVATION/CURRENT/IDENTITY拒绝。失败发生在E1创建前，不能归因公网，也没有证据证明是scope提取造成；不能因单项随后通过就销案。下一批次把发布/观察时序的确定性复现、正常窗口三策略对照、可安全消除的冗余发布/顺序问题、完整登记→E1接入→关闭集成及一次统一回归合并处理。保持原身份/权限/期限和拒绝断言，不缓存授权、不加reader/证明版本或自动重试。若必须改默认策略、恢复额度或跨进程协调门禁，先提出具体方案评审，不静默换成v5。E2执行许可/READY/外部控制组退出、真实服务及普通后端仍后置，正式命令跨MCP重启保活未实现。

证据目录：`~/.local/state/localbridge-linux/development-checks/event-milestone-ff13ea3d-dd66-4f55-80b2-5fd64e72542a/`，包含三次批次日志、最终定向日志、命令/退出码/耗时、源码/测试前后SHA和权限、静态及收尾。开始load约0.33、MemAvailable约6.65GiB；未安装依赖、复制业务工程或操作硬件，未改账号/业务/QA/linger、启停真实服务、开放公网或Git提交。保留用户原有移动/删除及未提交修改。

#### M-P2-OWNER-01：owner/guard 状态机、离线验收与下一批次边界（2026-11-05）

**交付范围：已完成现有模型审计、确定性缺陷修复、可运行的离线矩阵与具体设计；没有交付原生事件传输或正式命令保活。** A8 方案S已在下方A9记录获得本机原型授权；E1仍受原约束“未批准前不实现”。二者不能混为一个已授权的生产运行通道。这里更新E1的具体设计，后文原提案保留为历史依据，冲突处以本节为准。

**实际代码核查：**

| 模块 | 当前已实现 | 尚缺的连接 |
|---|---|---|
| `worker-staged.cjs` | 注入式guard待命/事件预算；owner bridge四个固定操作、固定代身份、请求去重和外部guard退出核验 | notify/execute是注入回调，不能证明systemd收到READY或真实控制组已排空 |
| `worker-event-readiness.cjs` | 真实登记/角色私有RPC与替身driver组合的只读快照核验 | 返回快照不是事件许可；event、READY、admission及deployment标记仍false |
| `worker-native-control.cjs` | 固定controller/guard入口，身份/授权/原截止检查与只读绑定/登记请求 | 没有事件接收器；当前入口到原T或原owner退出时关闭，不能直接套用模型的T后清理窗口 |
| `worker-instance-events.cjs` / manager | 已有独立原型的固定事件记录和受限执行；普通动作仍要求admitted | registering阶段不能直接获得普通动作租约；不得伪造admitted解决启动循环 |
| fixture内owner死亡兜底 | 原owner真实退出后核验身份并清理自己的测试进程，未知租约保留 | 仅fixture使用原始PID信号；尚未证明真实受管unit、原生死亡兜底或guard外部退出验收 |

**运行/停止状态机：** T始终指原授权的绝对截止，不随登记、重连或事件延长。

| 层次/状态 | 可发生的转移 | 时限及拒绝规则 |
|---|---|---|
| 现有原生入口 starting → bound → registering/registered快照 | 仅固定只读核验；身份/root/授权/时钟变化或T到期则关闭 | 登记成功不等于可执行事件或可接MCP；普通manager门禁保持 |
| 已授权注入模型 created → armed | 原guard/owner身份核验后待命 | 待命不消耗后续60秒执行预算；模型tick报告T到期，本身不代表原生入口能继续存活 |
| 注入模型 armed → executing → complete/unverified | 首个固定事件触发notify和execute回调；精确重复共享原Promise/result，冲突拒绝 | 两回调共用最多60秒，且不超过T+60秒；任一时钟回退/超时不能晚到继续执行；T后不能报告worker被保留 |
| 原owner外部观察/收尾 | 检查guard真实退出及控制组排空证据，不能信任guard自报 | owner bridge最多到T+70秒，双时钟约束；这是观察上限，不是新投递或新命令许可 |
| 拟议E1 registered → receipt-only/unknown → closed | 只传固定事件并确认收到；尚未实现 | 只允许T之前；不启动60秒、不READY、不执行、不admit；丢ACK是unknown，不自动重投 |
| 后续E2（另行评审） | registering下终止执行许可、READY顺序、原owner死亡处理及外部退出证明 | 必须形成单独完整闭环；不借E1提前放开门禁或重用未知租约 |

原生记录的墙钟毫秒/单调时钟微秒与A8注入模型的wall/boot毫秒须显式转换并保持原锚点，不能因重启重新计算授权窗口。IPC断开不等于owner死亡；无法证明原代退出、旧租约归属或外部控制组为空时保留不确定性，不自动接管/抢锁/重跑命令。到期、撤权和stop/panic仍是终止约束，收到消息不代表这些动作已经完成。

**本批次实际修复：** owner bridge原来持有调用方可变的generations对象；异步检查后才序列化请求，而嵌套lease也未独立保存。三个确定性回归在修改前均失败：改动调用方代号破坏原桥接作用域、检查期间改参数改变重复请求身份、改嵌套lease令已验证请求失效。现在构造时严格解析并冻结独立三代快照，请求在首次I/O前固定去重身份与动作数据；畸形/循环/超限请求统一拒绝，不能进入缓存或产生动作。新增四项回归。四个操作、原manager品牌、原租约、64项mutation缓存、16KiB请求上限、只读缓存回收及双时钟边界均保留，不新增权限或生命周期例外。

**可重复离线验收：** 新增`scripts/worker-owner-review.cjs`、`test/fixtures/worker-owner-review.cjs`和对应测试。仅导入已授权模型、读取自己/父进程身份和仓库目录属性，使用虚拟时钟、合成角色及注入回调，不创建socket/服务/事件记录或发送真实READY。默认运行或help；其他参数拒绝且不回显输入。输出`evidence=existing-A8-injected-model`，以下原生能力标记恒false，不将模型`passed`当作部署证明。

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
PATH=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin:$PATH nice -n 10 node scripts/worker-owner-review.cjs
```

| 离线场景 | 验收结果必须满足 |
|---|---|
| 待命10分钟后触发 | 仍有完整后续60秒；此前无notify/execute |
| 同事件重复、冲突事件 | 共享同一结果和截止；各回调最多一次；冲突拒绝 |
| notify延迟（wall/boot分别越界） | 未核实结果；延迟恢复后execute仍为0 |
| T+59秒收到终止事件 / T+60秒收到 | 模型分别受T+60封顶 / 不通知不执行；不意味着E1可在T后收件 |
| T后返回kept | 不得报告已核实保留 |
| 时钟回退、错误binding | 拒绝后续执行 |
| IPC断开而原owner仍活着 | 不得冒充owner死亡或触发动作 |

**下一完整批次 M-P2-EVENT-01（E1，待明确批准，不是已实现接口）：**

1. 仅本机显式fixture选择，默认及旧登记v3/v4/v5保持；采用独立事件协议version=1，不沿用旧提案“v4事件策略”来覆盖已有登记v4。原生入口目前只接受既有两个参数；任何新接入必须显式实现、测试，不假称当前可用。不提供CLI/环境开关、普通MCP/Jobs入口或远程授权工具。
2. 原owner与原guard使用700私有目录内600 Unix socket、独立本机能力值；不复用工作区URL/token。原PID/boot/start/UID、runtime、launchId、三代、bindingHash/registrationId、root设备/inode、授权和原T/双时钟锚点绑定同一运行。禁止任意路径/unit/命令/模块选择；仍为同UID合作边界。
3. 固定投递与只读回执查询；version/eventId/bindingHash/registrationId/reason严格schema，原因仅原五种。输入/回复及各事件元数据拟各不超过4KiB、单个活动请求、每请求最多1秒、操作总计最多5秒且受原T约束。只保存一个事件；精确重复返回原回执、不重写或续期，冲突拒绝。回执只承诺received，executed/ready/admitted始终false。
4. 先完整核验，再独占有界事件/回执记录；未知文件、租约/终止标记、错代、socket变化、身份/授权/root变化、时钟回退、T到期均拒绝，保留未知证据，不覆盖/抢锁/回退默认策略。没有T后收件宽限，expired只是字段，不是续期许可。
5. 发送后丢ACK记unknown，不自动重连/重投；原owner在T前可显式只读查询同一eventId及原证明，不取得执行许可。owner退出仍按旧入口规则关闭，不能由新owner/guard接手或触发清理；只收回自己能核实的本次资源。
6. 一次批次完成传输/身份、独占发布、回执幂等、丢ACK、异常收尾和统一回归。验收覆盖正常/重复/冲突、错能力/角色/代/证明、超大/并发、ACK丢失、socket替换、原owner/guard退出、双时钟/原T、旧租约/终止标记，以及READY/stop/admission全为禁止的负例。只用真实本机Node/私有RPC与替身manager，不启停真实unit或公网。

这六项形成一次完整E1授权范围；E2的执行许可、实际sd_notify、原生owner死亡兜底、控制组排空及admission/普通后端不包含其中。原E1明确要求先批准，因此本批次只完成设计与现有代码修复，没有先实现再寻求授权。

**统一验证与证据：** 修改前定向复现0/3；修复后八文件相关回归139/139（202.449秒），失败/取消/跳过均0，含真实本机MCP沙箱编辑/任务接续及独立owner死亡fixture，manager/systemd仍为替身。独立CLI矩阵10/10（0.336秒）；`npm run check`通过（9.538秒），测试语法及`git diff --check`通过。不是全仓全量、真实unit或公网验收；此前500ms问题未在本批次声称解决。证据在`~/.local/state/localbridge-linux/development-checks/owner-milestone-085210d4-66f9-4270-b6b1-ffeaa2734987/`，目录700/文件600，包含修改前失败、最终测试/CLI/静态原始日志及源码前后摘要。原用户工作树改动保留，未Git提交。

#### C3-A20/E1：受限事件投递与确认收到（拟议，待owner确认）

目的：先消除“已登记就当作guard已接上事件”的假设。E1只证明原owner能向原guard投递固定事件、取得原代确认；收到不等于执行成功、停止完成或任务可继续。不得以此放行MCP。

| 项目 | 拟实施边界 |
|---|---|
| 选择与版本 | 独立显式v4事件只读策略；v1/v2/v3、A7与普通Jobs默认不变，不增加用户CLI/远程工具。只在独立fixture中组合，不能自动接入生产启动。 |
| 通道 | 原owner与原guard主进程使用私有600 Unix socket、按运行生成的私有能力值；两端绑定原owner PID/boot/start、原runtime、launchId、三代完整身份、RG1 bindingHash/registrationId、原截止T。只核验自己本代，不任意选择unit/路径/命令/配置/续期。能力值不进日志/URL。 |
| 请求 | 固定version、eventId、bindingHash、registrationId、reason；reason仅stop/panic/expired/revoked/controller-exit。先做有限大小/固定字段校验，再核对原owner/guard进程与私有文件/socket归属。只允许一个不同事件，精确重复可读回同一确认，冲突拒绝。 |
| 记录与确认 | 少量有界600私有事件/确认记录，记录与原代hash绑定；确认只写received=true，executed/ready/admitted始终false。不取得普通动作租约、不消费旧事件、不覆盖未知文件、不重放动作。输入输出大小、一次请求和总等待均有上限。 |
| 阶段与期限 | 仍为registering，保持原T及原始墙钟/单调时钟锚点；只发送/收到事件不开始60秒执行预算、不发READY或修改unit。E1不增加T之后的收件宽限，真正到期执行留给E2；expired原因只作为有限协议字段验证，不能延长窗口。 |
| 断连/owner退出 | 断连仅表示本次确认未知，不据此推定owner死亡；不自动重连/重投。确认原owner退出时仍按旧控制入口规则关闭，保留未知/待处理证据，不替owner抢租约或发stop。旧已登记状态不得被新owner接管。 |
| 隔离声明 | 权限与能力只防误用/跨运行混淆，沿用同UID合作边界，不宣称能隔离绕过入口的同账号或root操作。 |

失败矩阵：身份/root/授权变化、时钟回退、原T到期均拒绝并保持入口关闭；发送后丢ACK保留unknown，不能称执行成功；socket/inode变化拒绝重绑；已有lease/终止标记/未知登记不得覆盖；guard退出不得由新guard接手原代；owner死亡不触发E1清理动作。既有worker独立撤权/到期规则保持。

本机验证方案：固定入口子进程、私有Unix socket及注入systemd/proc/cgroup；正常一次确认、精确重复、冲突事件、错误角色/代/能力、并发/超大输入、确认丢失、socket替换、owner/guard退出、双时钟/截止、旧租约和禁止READY/stop/admission负例。禁止真实unit/daemon、公网、业务/QA、账号/linger变化。

**E2另行评审，不包含在E1：** 事件如何取得有界执行许可、registering阶段终止动作如何授权、READY是否成功及先后顺序、owner死亡且有未知租约时如何保持安全、原guard退出如何由外部owner核实。不能通过把阶段提前改成admitted解决循环门禁。E1本身改变私有控制策略、增加固定协调消息与少量持久事件状态，因此需owner确认后才开发。

### C3-A19：显式原生启动组合（2026-10-27，仅本机）

**实际交付：** 新增 `src/worker-native-startup.cjs`，从空登记表/既有独立prototype配置开始，按原owner与原截止分配三代→固定worker提交→等待私有启动证据→原生发现/RPC/bind→分别提交controller、guard→组合发现/绑定→RG1真实登记。返回“本次已登记快照”，READY、admission、cleanupVerified及deploymentReady均false。仅显式代码注入且必须提供command与真正品牌driver，没有默认执行器、CLI/环境变量或普通MCP后端开关；A7旧启动器保持。

**解决的组合问题：** 原A7逐角色start/bind/ready无法直接容纳两个控制进程先启动后共同绑定。另一个隐患是控制入口已固定原starting快照，若后续启动时继续修改launch-status的attempted列表，会令前一个入口退出。本轮启动状态只发布一次，attempt分别写独占600文件；登记阶段仅由既有RG1执行授权的registering过渡。不暗启其他角色，也不将queued ACK转换成accepted/ready。

**预算与失败：** 原T保持，组合过程最多45秒且受原T约束；每次提交/启动证据/worker验证/组合绑定均有独立短上限。若45秒相对预算不足以容纳现有RG1窗口则不进入登记，不给窗口续期。每一步检查owner/root/授权/状态和双时钟；等待socket完成chmod时不给查询，要求同一UID、同一inode及最终600权限。缺启动证据、错原生身份、未知ACK、旧登记/旧lease、根替换或竞争owner均停止后续提交；保留attempt/queueAcknowledged/bound事实和不确定性，不自动重发、不抢旧租约、不按名字stop/retire、不宣称回退成功。源代码不能替代真实systemd硬期限验收。

**新增验证：** `test/worker-native-startup.test.cjs` 13项与新fixture，使用真实固定Node入口子进程、私有Unix RPC、真实bootstrap登记回执；systemd/proc-cgroup均为注入替身。覆盖两种控制组视图、无默认执行器/伪造driver、旧ledger/lease、过期及过短窗口、仅排队无进程、已就绪后丢回复、guard提交失败、错worker PID/guard阶段、root替换、竞争owner及禁止重放。最初扩展12/13：故障注入早于entry接受，worker按规则拒绝启动；已把该用例调整为进程确实ready后再丢响应，产品校验未放宽，随后13/13通过。早期仅保留已审阅工具摘要；最终完整相关日志另存。

**最终相关验证与证据：**

| 实际验证 | 结果与范围 |
|---|---|
| 新增编排独立复测 | **13/13，exit0，12.782秒**；早期工具摘要，不冒充最终日志 |
| 六文件最终相关回归 | **97/97，exit0，126.036秒**；失败/取消/跳过均0，含13项新用例、RG1、组合绑定、worker readiness、旧launcher及部署检查；旧launcher含实际本机MCP沙箱/接续集成 |
| 源码与权限 | 相关回归前后摘要一致；新增模块/测试/fixture644、私有证据700/600 |
| 静态与差异 | `npm run check`、新测试/fixture `node --check`、最终 `git diff --check`均exit0 |
| 只读worker-plan | exit0；inspectionComplete=true、serviceActionsPerformed=false，新增nativeStartupCompositionPrototypeImplemented=true，但完整nativeStart/READY/runtimeMutation/deploymentReady仍false |
| 收尾 | MCP/daemon inactive、MainPID0，三lab unit未安装，v2列表/相关fixture为空；6793/18793/18794无监听，Linger=no，SoC33.307°C |

本轮没有重复全量：新增编排是独立代码注入路径，原A7、RG1、普通MCP/Jobs和工具实现未修改，相关依赖链已覆盖；716/716仍是上一轮全量基线，不能写成本轮729/729通过。没有真实unit或公网验收；只启动本次固定入口子进程，manager/proc-cgroup为替身。预检MemAvailable约6.73GiB、负载0.29/0.89/0.99；nice10串行，收尾可用内存约6.25GiB，未进行并发压测或硬件操作。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-native-startup.test.cjs test/worker-control-registration.test.cjs test/worker-control-pair.test.cjs test/worker-readiness.test.cjs test/worker-launch.test.cjs test/worker-deployment.test.cjs`。证据：`~/.local/state/localbridge-linux/development-checks/native-startup-8f22a3c0-fafa-4ed6-81c7-6a0901508e07/`，含最终相关原始日志/命令/时间/退出码、源码与权限快照、静态/语法、只读worker-plan及收尾；早期12/13故障注入问题仅保留工具摘要。未创建Git提交，既有工作树改动保留。


**下一项：** 先具体设计“登记后原owner/guard受限事件通道、事件与READY/许可的先后顺序、原owner退出及不确定租约处理”，形成协议和失败矩阵，再按边界本机开发。不能简单把starting/registering改成通用动作阶段或通过伪造admitted放开manager；需要新增操作/阶段例外时先评审。实际READY通知、MCP admission、生产Jobs路由和原生控制组维护尚未交付；真实unit/公网/自启仍另列具体执行单，不自动部署。

### C3-A18/RG1：一次性登记屏障实现（2026-10-27，仅本机）

**授权与实际范围：** owner已明确同意RG1“仅本机实现与回归”。新增显式 `registration-readonly-v1` 策略：固定请求记录version=3，同时沿用BR1绑定策略；默认v1/v2、普通MCP/Jobs、A7旧启动器不变。不提供CLI/环境变量/远程工具选择新模式。原生systemd/proc/cgroup继续注入替身；测试只启动自己的本机进程/私有Unix socket，没有启停真实unit/daemon、开放公网、改业务/QA/账号/linger或外部工程。

**根因与改法：** A17完成bind后原控制入口仍只认starting，因此进入registering时退出。新入口必须先由两个固定角色分别确认一次性登记暂停，原owner才能切到registering。期间info一律拒绝；真实进程内bootstrap许可仍由原owner持有，使用现有prepareBeforeAdmission、manager.finish与bootstrap.complete生成并复核真实回执。登记成功只恢复只读信息，不发送READY、不admit、不启动MCP监听。

**主要文件与决策：**

- `src/worker-registration-gate.cjs`：固定prepare-registration/finish-registration，校验原owner/授权/root、全部原三代及完整绑定身份、原请求/单次登记ID；同一共享截止最多15秒，并取原T、worker运行预算、controller运行预算及guard启动预算的最早值；保守地从原dispatch扣减，不额外增加启动宽限。单调与墙钟不回退；定时器独立收尾。暂停中的半写lease只允许继续拒绝响应，已解析外来/错误关联锁立即关闭，完成必须无锁且execution=complete。
- `src/worker-control-registration.cjs`：仅代码注入的显式协调器，真实原生driver品牌检查、三角色只读身份/激活核查→双方暂停→原子保存registering→真实许可与回执→双方finish→再次核验→共同只读提交→只读复核。共同窗口从第一个prepare之前起，不给后续角色/重试新预算；单请求仍有短超时。每角色prepared/finished保留false/true/unknown，响应丢失不重试、不抢锁、不猜测回退。
- 双方finish后仍拒绝查询，直到共同 `native-registration-commit.json` 完整原子发布；因此第二finish ACK丢失不会让第一角色先恢复。发布使用独占700 claim目录和600临时文件原子rename，失败保留claim防止重放；避免读到半写JSON或link期间的nlink=2。请求/提交/结果是少量私有协调证据，不是授权能力，也不是跨账号安全隔离。
- `src/worker-bootstrap.cjs`、`src/worker-instances.cjs`：只对新登记许可增加registrationId/permitId/launch/三代关联；关联对象也有进程内品牌、时限和一次消费约束，JSON克隆不能生成锁。普通execution/mutation锁格式保持；真正准备许可仍是WeakMap对象，不能序列化。新许可同时遵守共同墙钟/单调截止，不从发行时重新计满15秒。准备租约仍只读，不能停止角色；失败保留不确定lease。
- `src/worker-native-control.cjs`、`src/worker-submission.cjs`及绑定/观察模块：只为显式version=3增加拒绝响应视图和登记后只读核查。starting/registering只在新屏障契约内过渡，观察到回退即关闭；登记后进入admitting仍关闭。默认旧策略仍按原门禁退出，不把原生身份观察方法变成动作许可。
- `test/worker-control-registration.test.cjs`、`test/fixtures/worker-registration-owner.cjs`及已有fixture：真实三角色子进程/Unix RPC，复用真正prepareBeforeAdmission回执；新增独立原owner SIGKILL场景。观测到owner死亡后两个暂停控制进程关闭，worker仍按原截止运行；不能把这一点冒充已清理整个真实控制组。deployment检查器只增加“登记屏障原型已实现”字段，完整nativeStart、READY、runtimeMutation、deploymentReady保持false。

**回归范围：** 正常v1/v2控制组替身链、旧模式拒绝、丢失第二prepare/finish ACK、伪造receipt与重复协调器、真实准备关联/JSON克隆拒绝、外来execution/错误ID/mutation锁、空半写锁、独立短截止/超过15秒拒绝、错误nonce、原生身份替换、owner/授权/root/绑定/proof/admitting变化、并发claim、准备租约stop拒绝、墙钟回退及真实owner SIGKILL。最终测试结果和证据见下表。

**最终验证：**

| 实际验证 | 结果与范围 |
|---|---|
| 修正前相关回归（过程证据） | 139/139、169.734秒；随后补齐三角色较短预算，不作为最终源码全量依据 |
| 预算补齐后的相关回归 | 140/142、229.896秒；2项失败源于测试夹具直接修改冻结策略对象，已改为复制对象，未放宽产品校验 |
| 预算边界修复复测 | **3/3，8.231秒，exit0**，分别核对worker/controller/guard原预算，不计入额外启动宽限 |
| 最终全量串行 | **716/716，780.554秒，exit0**；失败/取消/跳过均0，包含新增28项登记回归与前置3项 |
| 源码/权限 | budget复测与最终full的源码一致，各轮前后源码及权限不变；新模块/测试/fixture644，私有证据700/600 |
| 静态/语法/差异 | `npm run check`、新增测试及fixture语法、最终`git diff --check`均exit0 |
| 实机只读 `scripts/lb worker-plan` | exit0；inspectionComplete=true、serviceActionsPerformed=false；新登记屏障仅本机原型，nativeStart/READY/runtimeMutation/deploymentReady仍false |
| 实机只读收尾 | MCP/daemon inactive、MainPID0；三lab unit未安装、v2列表/相关fixture为空；6793/18793/18794无监听，Linger=no |

复现：`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。预算复测：`nice -n 10 node --test --test-concurrency=1 --test-name-pattern='shorter original grant' test/worker-control-registration.test.cjs`。均为LocalBridge本机测试，使用实际子进程/私有Unix RPC及注入systemd/proc-cgroup；不是真实unit或公网验收。nice10串行，未新增依赖、Git提交或外部工程改动。

最终证据：`~/.local/state/localbridge-linux/development-checks/registration-final-a190a796-ada9-483f-8038-42e4bb0eb88e/`，含140/142失败原始日志、修复后budget/full完整日志与命令/时间/退出码、源码/权限快照、静态检查、只读worker-plan和收尾。此前`registration-barrier-3f5f2e59-42d5-463c-88ed-fa9f92766684/`的full只记录489项通过、无结束记录，原因未确认，明确列为中断且不算通过；早期2/2、43/43、4/4仅保留工具摘要。

**当前边界与下一项：** 这里的15秒只限制私有登记握手，不是公网试验或Coding命令的时长，也不续期原T。成功返回registrationVerified仅代表本次登记/身份快照；不保证未来持续健康或原子stop。下一项应接显式原生启动编排：分配三代→worker提交/发现/bind→两个控制进程分别提交/发现→组合bind→本次登记；queued不能冒充accepted。先明确每阶段attempt、身份核查与部分失败，保持A7兼容，返回登记但未admit；再推进原owner/guard受限事件、一次READY及正式后端验收。真实维护和公网另行执行单，不因本机原型完成而自动部署。

### C3-A18前置核查：注册过渡与组合边界回归（2026-10-27，仅本机）

**前置核查当时（历史记录）：** 完整追踪A7启动器、A8进程内bootstrap许可、A16私有入口及A17组合绑定。新增 `test/worker-registration-boundary.test.cjs` 三项组合回归；未修改运行时授权、默认启动器或入口阶段门禁。当时注册屏障尚待评审；owner随后批准仅本机实现，当前交付与验证见上节。

**确认的根因：** A17只解决starting期间的两次bind共享锁。原启动器按worker→guard→controller逐个start/bind/ready，而原生组合需要两个控制进程先启动再共同bind，不能直接替换driver.start。更后面的登记还会改变launch-status到registering；私有入口仍只接受原starting快照，所以两个进程退出。真实本机子进程退出后，注入原生身份检查拒绝准备acquire，留下execution租约和active账本，符合当前保留不确定状态的规则。不能把这种结果描述为已登记、已清理或已回退。

最初探索用例曾假设原生prepare仍可成功，实际3项中2通过/1失败（ACQUIRE_UNVERIFIED）。据此把最终用例改为先核对自己两个子进程确实退出、再验证prepare失败及租约保留，并非修改产品绕过错误。另一个只读租约测试明确使用注入存活观察，单独核对禁止stop的协议，不将其冒充仍存活的原生控制进程。

**C3-A18-RG1原评审方案（历史；owner已批准，实现见上节）：**

1. **显式新模式，旧模式保持。** 只接受代码注入的新注册策略；不增加lb/环境变量/MCP开关。v1、BR1/BR1-B、普通Jobs/manager默认行为保持。原owner必须仍是原PID/boot/start，三角色均已bound，完整Invocation/PID/boot/start/cgroup、root dev/ino、授权指纹、launchId/runtime和原截止T固定。A17结果文件是证据，不是bootstrap能力。
2. **启动顺序单独编排。** 后续原生编排须显式记录：分配三代→worker提交/发现/bind→两个控制角色分别提交/发现→A17组合bind→本节登记→登记后仍禁止admission。每次提交分别记录attempt及已知/未知结果；禁止在一个role的start中暗启另一个role。当前A7保持，RG1先复用已启动/已绑定fixture，不声称交付完整native启动器。
3. **独立一次性登记屏障。** 两个固定私有Bearer请求prepare-registration/finish-registration，仅在新模式使用；不同于已消耗的1500ms绑定屏障，不能重用旧nonce。双方prepare确认后才原子保存registering。共同预算自第一个prepare前起，最多15秒，同时受原T、原activation预算及现有bootstrap预算约束；任一最早截止生效，后续角色/重试不得刷新。客户端每次请求仍有独立短超时。暂停期间info及操作均拒绝，只允许固定finish协调；原owner/root/授权/固定代改变立即关闭。
4. **准备租约精确关联，不能放行任意execution。** bootstrapPermit仍只存在原owner WeakMap；不放RPC/argv/JSON。拟在新的显式准备路径中，将本次单次登记ID/原launch/三代关联到bootstrap发行记录与准备租约，只有通过真实permit消费的manager路径可生成关联；普通锁格式/路径保持兼容。新入口只在拒绝响应的屏障内识别该关联，绝不授予stop。已解析的外来/错误租约立即关闭；创建中的半写或账本更新只能在屏障内等待且不给查询，finish必须完整可解析、锁已释放、账本complete。关联是本次协调证据，不能反向替代permit或抵御同UID绕过写文件。
5. **先验证回执再恢复只读。** 原owner依次完成prepareBeforeAdmission、manager.finish、bootstrap.complete，并复核真实receipt/recheck；确认无租约、全部原生身份不变后，再向两角色提交同一登记结果摘要与各自nonce。子进程只核对固定登记快照/原身份及完成文件，不能消费bootstrap能力或自主admit；一方finish失败，整体记unverified，不以另一方成功冒充全组通过。成功态仍保持launch=registering，仅新增“登记完成且未放行”的只读状态；info继续admissionClosed=true、READY=false、deploymentReady=false。admitting/admitted仍不接受，后续另行设计。
6. **失败和崩溃语义。** prepare响应丢失、部分成功、permit/receipt不确定、锁未释放、原owner退出、时钟回退或预算耗尽：不自动重试/重跑登记，不抢未知租约，不按名字stop/retire，不撤销已成功的真实动作。等待屏障截止关闭本次控制入口并保存每角色已知/未知状态；worker是否仍活着单独报告，原T不变。原生unit清理/外层硬期限未验收，不能宣传完整安全收尾。
7. **交付及测试门槛。** 获批后仅本机实现新模式、固定请求与协调器；覆盖正常登记、第二prepare/finish丢失、外来/半写锁、错误登记ID、permit克隆/重用、root/授权/owner/Invocation更换、原T/单调时钟耗尽、已登记但不可admit及默认兼容。仅自己的三进程/Unix RPC和注入systemd/proc/cgroup，不启停真实unit/daemon、不开公网、不改业务/QA/账号/linger/外部工程。READY通知、原生事件执行/清理通道、生产Jobs切换和真实维护仍待后续。

**本轮完成记录：**

| 实际验证 | 结果与证据边界 |
|---|---|
| 新增组合边界独立回归 | **3/3，exit0，6.493秒**；实际本机三进程/私有Unix RPC，systemd/proc-cgroup为注入观察 |
| 四文件相关回归 | **55/55，exit0，50.933秒**；失败/取消/跳过均0，覆盖新增组合、A17组合绑定、bootstrap/owner/guard及旧启动编排 |
| 代码与权限快照 | 相关回归前后均一致；新增测试644，私有证据700/600 |
| 静态/新增测试语法/差异 | `npm run check`、`node --check test/worker-registration-boundary.test.cjs`、`git diff --check`均exit0 |
| 只读收尾 | MCP/daemon均inactive、MainPID0；三lab unit未安装、v2 unit/临时fixture为空；6793/18793/18794无监听、Linger=no、SoC33.307°C |

复现命令：`nice -n 10 node --test --test-concurrency=1 test/worker-registration-boundary.test.cjs test/worker-control-pair.test.cjs test/worker-staged.test.cjs test/worker-launch.test.cjs`。本轮仅新增测试与文档，运行时未改，故未重复约10分钟的全量；685/685仍仅为A17历史记录，不宣称新增后全量688/688通过。

私有证据：`~/.local/state/localbridge-linux/development-checks/registration-review-82ed789a-476c-45ee-bb81-9ff1aa4f3af3/`，含初次探索失败摘要、targeted原始输出/命令/时间/退出码、源码/权限快照、checks/static/syntax/diff及postcheck.json。初次探索完整终端输出未另存，明确只保留摘要；最终55项有完整原始日志。未新增依赖、Git提交、真实systemd动作或公网测试。这份前置核查记录当时尚未实现RG1；之后的批准、实现与最终验证见上节。

**前置核查结束时的下一项（历史）：** 当时需先确认RG1例外；owner已随后明确批准仅本机实现与回归，当前实施结果见上节。普通MCP命令跨服务重启保活仍未正式接入。

### C3-A17：注册前多角色绑定组合核查与修复（2026-10-27，仅本机）

**本轮选择：** 原下一项是registering过渡契约。源码核查与真实三进程组合发现前置缺口：单角色BR1-B屏障成功后已消耗一次性暂停；另一个角色后续bind的共享mutation lease仍可能关闭先绑定入口。先修正同一scope的编排顺序，再讨论注册阶段，避免“单工具正常、完整任务失败”。本轮仅复用已批准BR1/BR1-B规则，没有增加私有请求、延长1500ms、扩大阶段/操作权限或改默认模式。

**实际实现：**

- 新增`src/worker-control-pair.cjs`，只接受真实品牌registry/native driver，没有CLI、MCP工具或生产选项。固定controller/guard两角色，要求同一原owner、launch/status/context、显式v2策略、两个reserved代号及已登记bound worker。worker条件仅是绑定前置，组合成功不是持续worker健康或完整系统就绪证明。
- 使用内部A15原生/私有观测，固定600 socket的dev/ino及原请求/进程/角色/截止/未放行信息；两个入口均ACK原一次性屏障后，才依次bindcontroller/guard；最后一个mutation结束后才分别finish，防止先恢复的入口遇到后续变更锁。复核两个原生身份、A11controller运行/guard待命阶段、私有绑定摘要和原scope。不消费bootstrap permit或提前获取执行租约。
- 全局逻辑预算5000ms；进入屏障后采用两个入口最早截止与客户端保守单调1500ms的更早者，所有后续bind/finish共用该边界，不能每角色重新获得1500ms。结束屏障后只做有界只读核验，原T不变。两份ACK有任一缺失就不开始bind。
- 独占600组事务登记避免竞争；部分成功或未知/晚响应逐角色保留bound/unknown，结果controlsBoundVerified=false，不宣称原子事务、不undo/retire、不按名字stop、不重放。未恢复的屏障按原截止自行关闭；已恢复入口仍只读，不代表整组获准。单角色API和v1默认保持，但完整两角色启动应采用组协调器，不能把两次单角色bind串成完整启动链。
- 新增三进程共享scope的fixture：先预分配全部代号、固定launch-status.generations，再验证/绑定worker，然后启动两个真实私有入口；systemctl/proc控制组和manager时序仍为替身。没有创建真实unit、开放公网、改业务/QA/外部工程/账号/linger或普通Jobs。

**新增回归11项：** 300ms原owner mutation锁复现先绑定角色关闭；v1/v2组三进程存活且原worker RPC可用；guard坏阶段前置拒绝；第二个bind失败/迟到；绑定中原生Invocation更换或原guard退出；竞争协调器只执行两次绑定；worker未绑定/伪造driver拒绝；手动改registering仍关闭两个入口。成功后全部三角色bound，但launch仍starting、无lease，普通manager.acquire拒绝STARTUP_INCOMPLETE，READY/admission/部署均false。

**最终验证：** 首轮复现1/1、正向组合3/3、扩展10/10为已审阅工具摘要；全部最终场景保存在下述日志，manager/cgroup替身没有计为原生unit或公网验收。

| 实际验证 | 结果与边界 |
|---|---|
| 四文件针对性 | **74/74，117.228秒，exit0**；失败/取消/跳过均0，包含新11项与单角色/原生观察/入口回归 |
| 全量串行 | **685/685，579.924秒，exit0**；失败/取消/跳过均0，覆盖A16分类加固后的674项及新增11项 |
| 源码/权限 | targeted/full前后与两轮之间一致，最终当前源码相符；新增模块/测试/fixture644，私有证据700/600 |
| `npm run check`、新测试/两fixture语法、最终diff | **exit0** |
| 实机只读`scripts/lb worker-plan` | **exit0**，inspectionComplete=true、serviceActionsPerformed=false、deploymentReady=false；只增加control pair原型标记，完整nativeStart/READY/runtimeMutation保持false |
| 实机只读收尾 | MCP/daemon inactive/MainPID0，3个lab单元未安装；v2列表/相关fixture为空，6793/18793/18794无监听，Linger=no |

证据：`~/.local/state/localbridge-linux/development-checks/control-pair-df383dd1-6e22-4c1f-a37f-2defe9b7296a/`，含targeted/full原始日志、命令/时间/退出码、源码与权限快照、static/语法/worker-plan/diff-check、postcheck.json与summary.json。预检负载0.23/0.40/0.20、MemAvailable约6.78GiB，nice10串行；收尾SoC34.230°C、可用内存约6.07GiB。未新增依赖、Git提交、真实unit/公网动作或外部工程改动。guard退出用例仅SIGTERM本次fixture子进程；不会控制真实服务。原生manager、控制组、硬期限和sd_notify仍未实测，普通MCP/Jobs未接入该原型。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-control-pair.test.cjs test/worker-control-binding.test.cjs test/worker-control-observation.test.cjs test/worker-native-control.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

**注册阶段核查与下一项契约：**

1. 现有createBootstrapScope/permit是原owner进程内的WeakMap对象能力，要求三角色bound及registering；prepareBeforeAdmission使用受限的只读准备租约。不能将普通JSON凭证或组结果文件当作该能力，不能把permit通过RPC序列化后假定等价。
2. 当前私有入口固定starting及原status，改registering会关闭；登记期间的准备租约与状态变化也会触发旧门禁。不能简单把scope.phase改成集合或容忍任意execution lease；BR1-B的一次性绑定暂停已消费，不能重用或延长为注册窗口。
3. 现有createInstanceLauncher按角色逐个start后立即bind/ready，与两个入口先启动再组合绑定的顺序不同。不能在某个单角色driver.start里偷偷预启另一个角色，必须明确记录各角色attempt、group绑定及部分启动失败的接线/回退契约；本轮不改旧launcher，也不把组辅助方法当作可直接替换的native start driver。
4. 下一项先形成显式选择的注册过渡执行单：固定原owner/launch、完整三角色代号/原生身份及原T，清楚区分“登记中的拒绝响应”“登记完成但未放行”和admission；明确原owner进程内permit的消费/回执复核责任、登记准备租约的核验、单次窗口/最迟截止以及崩溃/未知回执的处理。需要扩大阶段或操作例外时先按具体方案评审，再落代码；本轮未改变这些门禁。

后续仍需guard与原owner受限事件/清理通道、实际主进程一次READY/manager接收、owner外层期限、完整native driver与正式Jobs接入。当前普通MCP命令跨服务重启保活未正式落地；真实unit维护/公网按具体执行单单独授权。

### C3-A16：BR1与BR1-B绑定屏障实现（2026-10-27，仅本机）

**授权与状态：** owner分别批准BR1“显式绑定后只读”和BR1-B“私有绑定屏障”，范围均仅本机实现/回归。本轮两部分本机实现与回归已完成；全量673/673通过，随后锁分类加固的最终源码针对性51/51通过，详细顺序及限制如下。下方BR1草稿与BR1-B待评审段保留为当时历史，不代表仍待同一授权。未启停真实unit/daemon、公网、普通Jobs或业务/QA/外部工程/账号/linger。

**实际实现与兼容边界：**

- `src/worker-native-control.cjs`新增本机提交器显式bindingPolicy=pinned-readonly-v1，对应严格v2私有请求。默认仍写原v1请求，v1固定入口GET-only、绑定后关闭行为保持。非法版本/策略/额外字段拒绝；原scope、权限、owner和原截止不变，没有新增MCP工具或普通lb开关。
- v2仅在starting阶段接受reserved→自身原PID/boot/start的bound，固定完整原生observed身份；退回reserved、retired、换PID/start/Invocation/group或原代/配置/root/owner/status变化关闭自己的入口。原Bearer认证/600 Unix socket保持，v2 GET /info增加bindingState/固定字段身份摘要，不输出凭据；始终不放行MCP、命令、READY或admission。
- 新增`src/worker-control-binding.cjs`本机协调器：内部A15原生与私有双重观测，不接受外部JSON为证明；独占600文件登记、单次bind后复核原生inspect/A11阶段与期限/RPC绑定摘要及原scope。结果只表示identityBoundVerified，不是readiness；绑定后失败保留bound/unverified，未取得初始身份或绑定回执不确定时为unknown。不自动重试、退回reserved、重跑任务或按裸名stop。
- 修复经实际失败确认的锁竞态：registry.bind内部的mutation lease可能与入口100ms轮询相撞。BR1-B仅v2增加固定私有Bearer POST /prepare-binding与/finish-binding；prepare核对原scope无锁、原请求/代号及自身预期身份，进程内原子进入一次性paused并返回nonce，避免文件半写入通知。暂停期间普通GET /info拒绝，只有原nonce、锁已释放、绑定完整身份与原scope一致，才恢复只读查询。
- 屏障最多1500ms且取原截止/controller较短提交期限的更早者；独立定时器和前后双时钟核验兜底，不能重复prepare、延期或在过期后finish。暂停中的拒绝响应专用scope视图只供轮询检查，普通helper/提交/claim/manager仍拒绝租约；执行租约、其他owner锁、授权/owner/root/阶段或身份变化关闭。暂时半写入/不可解析锁只可在已确认的暂停窗口内保持拒绝响应，finish只要文件仍存在便拒绝，含空文件或JSON null；不会将不确定锁当作授权。
- 整体逻辑预算5000ms、普通步骤1000ms、bind最多1500ms；晚ACK不继续finish、保留unknown，入口暂停到期关闭，后续即使ledger晚绑定也不伪称已恢复。只新增少量私有记录，不复制工程。private POST是本机协调协议，不是远程操作工具；沿用同UID协作边界，不声称对同账号/root强隔离。

**验证进展与证据边界：** 首批v1/v2基本链7/7通过，扩展50项出现1次失败、随后21项3次失败；保存草稿22项原始日志为18通过/4失败，并用“原owner mutation锁300ms”确定复现入口关闭。均发生在绑定准备/后核验，不冒称安全失败回退。BR1-B完成后22/22及三文件43/43通过；独立定时器与故障矩阵补齐后结果如下。

| 实际验证顺序 | 结果与覆盖边界 |
|---|---|
| 初轮三文件针对性 | **50/50，63.282秒，exit0**；失败/取消/跳过0 |
| 全量串行 | **673/673，619.989秒，exit0**；失败/取消/跳过0，包含A15的636项、前置门禁2项和当时新增绑定35项 |
| 收尾分类加固的修改前复现 | **1项失败，exit1**，原始classification-red.log；JSON可伪造普通对象解析标记，使执行锁未及时关闭，但暂停期间始终无状态查询或操作权限 |
| 最终源码三文件针对性 | **51/51，66.145秒，exit0**；新增标记伪造用例通过，含最终绑定/门禁/worker提交回归，失败/取消/跳过0 |
| 最终静态、测试语法、只读worker-plan及diff | **exit0**；worker-plan inspectionComplete=true、serviceActionsPerformed=false、deploymentReady=false，仅本机绑定/屏障原型标记true |
| 实机只读收尾 | MCP/daemon inactive/MainPID0；3个lab单元未安装，v2列表/相关fixture为空，6793/18793/18794无监听，Linger=no |

**测试源码边界：** 初轮targeted/full前后及两轮之间源码/权限一致。全量之后只收紧了两个模块中的内部锁分类标记（改为JSON无法伪造的Symbol）并新增一项回归，默认路径/协议/时限未扩大；final回归前后与最终当前源码一致。未重复运行新增用例后的674项全量，因此不宣称最终全量674/674已通过。锁存在时finish仍拒绝，分类收紧只让伪造的执行锁更早关闭。

最终证据：`~/.local/state/localbridge-linux/development-checks/binding-barrier-0663e6ee-bbc1-499c-9e44-bb2fafe4283e/`，含targeted/full/final原始日志、退出码/时间、源码与权限快照、classification-red.log、final-static/语法/worker-plan/diff、postcheck.json、summary.json和最后文档摘要。新源/测试644，私有目录700/文件600。预检负载0.65/0.52/0.68、MemAvailable约6.69GiB；nice10串行，收尾SoC33.307°C、可用内存约6.73GiB。未安装依赖、复制工程、Git提交或真实unit/公网验收。此前失败日志保留在`development-checks/pinned-binding-c32b5879-ead9-4e6e-ac68-2c8eb60c751e/draft.log`，不以重跑掩盖问题。

新增测试覆盖两角色×v1/v2控制组、默认模式与未确认策略、完整固定身份/阶段/权限/root/owner/锁变化、绑定后RPC失败、未知/晚绑定回执、暂停时拒绝查询、部分锁、释放后恢复、nonce重复/错误、暂停绝对到期/晚finish、锁未释放/执行锁/空或null锁/其他owner锁/身份替换/撤权、旧模式不暴露POST及错误凭据不触发暂停。保留旧门禁两项回归；真实子进程/Unix HTTP与worker RPC为本机集成，systemctl/proc控制组/manager时序由替身提供，无真实unit、sd_notify或公网新证据。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-control-binding.test.cjs test/worker-control-binding-review.test.cjs test/worker-submission.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

**下一项：** 先形成registering阶段的具体授权/只读状态与固定代过渡契约，连接controller/guard在绑定后的生命周期登记；普通租约/admission仍禁止提前使用。随后补guard与原owner受限事件/清理通道、实际主进程一次READY与manager接收证据、owner外层期限和下一代编排。若涉及扩大阶段/操作权限，先形成具体评审；当前不直接扩展starting门禁。完整nativeStart、nativeReadyNotification、runtimeMutation、deploymentReady仍false，普通MCP命令跨服务重启保活仍未正式接入；真实unit维护/公网另列执行单。

### C3-A16/BR1 草稿阻断与BR1-B原评审（历史，BR1-B现已批准）

Owner已明确同意BR1仅本机实现与回归。本轮已实现显式v2/pinned-readonly-v1请求、严格原身份固定、可选bound只读检查及一次绑定协调器草稿，v1行为保持。新增`src/worker-control-binding.cjs`；默认旧请求仍在绑定后关闭，没有普通MCP/Jobs接入、READY、真实unit或公网动作。**本轮原型尚未验收通过，不标记绑定功能完成。**

**已实现：** v2仅通过本机提交器显式选定，严格请求版本/键集合与策略校验；原固定入口/argv/权限/截止不变。入口仅在starting中接受自身PID/boot/start的reserved→bound，固定完整observed身份，变化/退回/retired拒绝；v2 GET /info增加绑定状态与规范化身份摘要。协调器内部调用A15观测并再次核查原scope/socket，独占600登记、单次bind、绑定后原生inspect/A11/RPC及scope复核；超时后保留unknown，绑定后失败保留bound/unverified，不重试或回退。无法取得初始身份时也明确unknown，不冒称未绑定。

**实际发现的阻断：** 首批两角色×两控制组及旧模式7/7通过，但扩展矩阵50项出现1次准备绑定失败，随后21项出现3次post-bind/unverified。定位到`Registry.mutate()`调用`lock('mutation')`，创建普通lease.json；暂存入口100ms检查中的nativeLaunchScope拒绝任何租约，因此自己的正确bind有概率触发自己的关闭。新增确定性场景：仅由原owner持有mutation锁300ms，v2入口也关闭；解锁后不会自行恢复。这是未完成的绑定协调契约，不是通过重跑可证明消失的问题。已有失败仍保留，不把早期成功算作完整通过。

**当前验证记录：** 草稿/默认回归及静态/收尾结果待补；没有为此扩大期限、关闭租约校验或自动重新启动进程。worker-plan将nativeControlPinnedBindingPrototypeImplemented置false，并报告LOCAL_DRAFT_MUTATION_RACE_UNRESOLVED，完整启动/READY/部署标记仍false。

**BR1-B具体补充方案（待owner确认后实施）：**

- 仅对显式v2增加两个固定的私有、Bearer验证的绑定屏障请求：prepare-binding和finish-binding；不接收命令、任意路径/单元或操作选择，不注册MCP工具。v1保持GET-only和绑定后关闭。
- prepare要求当前无租约、原owner/scope/原代/授权/根/截止有效，预期绑定身份必须属于自身原PID/boot/start；一次性nonce绑定原请求与身份摘要。入口进程内原子进入paused，不依赖有部分写入窗口的文件通知；ACK后原owner才可调用普通registry.bind。每实例仅一次准备，暂停最多1500ms且不超过原截止，不重建时钟或重试窗口。
- paused期间所有普通状态查询拒绝，不提供MCP、命令、READY或admission；它仅避免将本次变更锁误当作需要立即销毁入口的事件。暂停时仍检查原授权、owner、根、阶段和原截止；发现执行租约/权限或身份变化立即关闭。暂时无法解析的锁只允许保持拒绝响应至暂停截止，不能视为有权限。**这会改变暂停期间“不确定租约立即关闭”的现有退出语义，故需追加评审。**
- finish必须携带原nonce，在暂停截止前确认锁已释放、原scope有效、ledger已绑定原预期完整身份，然后固定该身份恢复只读查询。锁未释放、未知绑定、身份不符或超时均关闭自己入口；不退回reserved、不按名字stop、不重跑命令，保留bound/unknown证据。暂停到期自动关闭，不自动恢复，晚finish无效。普通manager和全局lease规则不变。
- 协调器预算仍整体5000ms、每次普通请求1000ms、绑定及屏障绝对窗口最多1500ms；prepare/finish只限当前本机原型与替身/私有RPC验证，不启停真实unit、公网、业务/QA/账号/linger。需要新增prepare/finish/到期/未知锁/原owner消失/原nonce重复/身份替换及旧模式回归。私有凭据仍在原目录，沿用同UID协作约束，不宣称peer PID的内核认证或强隔离。

BR1-B未确认前不新增屏障接口、不容忍未知租约继续查询、不将草稿接入普通服务。下一步仅在确认后实现并验证该协议，再继续READY/事件和正式后端。

### P2-C3-A16：BR1原评审方案与门禁回归（BR1已批准，以下为批准前记录）

**本轮执行状态：** 已核查并准备具体过渡方案、补充现有门禁的真实子进程回归；没有修改运行时门禁或实现绑定协调器。A15要求“任何阶段例外须按具体方案评审”，owner也要求安全机制/重大生命周期变更先讨论，因此本轮先完成可复查结果，再请求批准接入。不是已完成绑定后核验。

**根因与现状：** `nativeLaunchScope`默认只接受reserved；`startNativeControl.check`还要求当前scope与进入时scope全等。仅在外层传allowBound无法解决：entry.state/observed改变仍会触发关闭。若直接删全等或统一扩大phase集合，会使身份换代或注册/放行阶段悄然进入暂存入口。当前bind只登记身份，不代表准许运行，不能把关闭误报为回退成功。

**拟议方案BR1（仅本机代码与替身回归，需确认）：**

1. **默认兼容与显式选择。** 保留当前v1请求和固定入口行为。仅由本机、显式注入command的提交器选择新的私有v2请求形状（固定bindingPolicy=pinned-readonly-v1），仍使用原固定程序/角色/私有目录argv。新请求严格校验与独占600记录、原请求摘要关联；未知版本/策略拒绝。无远程开关、MCP工具或用户配置迁移。
2. **唯一允许过渡。** 新模式仅接受starting阶段中的reserved→bound。owner、launch/status、代号/单元、workspace/runtime/授权/原截止和根inode保持；bound.observed必须匹配进入记录及当前进程自身的PID/boot/start。首次接受后在进程内固定完整observed身份，后续任一字段改变、退回reserved或retired均关闭自己入口。GET /info在新模式附加bindingState和规范化身份摘要供原owner核对，不返回原凭据或配置正文。v1不增加例外。
3. **先观测再绑定再复核。** 新本机协调器内部执行A15原生/私有双次观测，不接受调用方JSON作为绑定证明；核对原scope及socket后仅bind原代。绑定后重新核实原生身份、A11期限/角色阶段、私有进程自报的bound身份摘要及原scope。guard仍为activating/start，不发送READY；controller仍禁止MCP/命令/放行。
4. **失败与不确定性。** 一次事务独占私有记录，每步1000ms、bind最多1500ms、整体逻辑预算5000ms；超时/晚响应不自动继续或重试。绑定后失败保留bound/unverified，未知绑定回执保留unknown，禁止伪称回退、退回reserved或按裸名stop。原到期/撤权/owner变化/未知租约关闭规则保持，不重置时钟或期限。
5. **范围与未授权内容。** 只实现本机原型、注入manager/proc/cgroup和本次真实Node私有RPC测试，不创建/启停真实unit、不开放公网或改业务/QA/账号/linger。即使成功，controllerAdmitted/readyNotificationSent/deploymentReady仍false；不进入registering/admitting、不接guard事件/清理、不接普通Jobs。私有记录少量700/600，不复制工程；沿用同UID协作边界，不声称强隔离。

**接入前后回归要求：** 保留本轮v1绑定即关闭的两角色回归；新模式覆盖原生观测→bind→自报身份一致、换PID/start/Invocation/cgroup/代号/原owner/根/授权/状态拒绝、bound→reserved/retired拒绝、配置未选择仍关闭、晚ACK/未知绑定不重试及guard不提前READY。只有本机回归通过才考虑后续角色注册/事件/admission；真实unit维护另列执行单。

**已执行验证：** 新增`test/worker-control-binding-review.test.cjs`两项，真实独立controller/guard及私有GET /info，先取得A15快照，再在本次临时registry中绑定正确自身身份；验证旧门禁拒绝、自己的socket关闭、原bound记录保留、launch仍starting/无租约、worker RPC继续可用。原生show/cgroup由替身提供，无真实unit动作。三文件针对性 **29/29通过，31.840秒，exit0**，失败/取消/跳过均0；源码/权限前后摘要一致。`npm run check`、新增测试语法和最终`git diff --check`均exit0。与A15最终摘要比较，src/scripts/package及单元模板运行时代码未改变；本轮仅新增回归和更新文档，因此未重复全量，636/636仅为A15历史基线，不宣称本轮638项已跑。

只读收尾：MCP/daemon inactive/MainPID0，3个lab单元未安装，v2列表/相关端口/临时fixture为空，Linger=no；没有真实unit或公网动作。证据为`~/.local/state/localbridge-linux/development-checks/binding-review-17b583d5-088a-489a-be55-6c8b3d3941ca/`，含targeted原始日志/退出码/时间、源码与权限快照、static/语法/postcheck/diff-check、summary.json，目录700/文件600。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-control-binding-review.test.cjs test/worker-control-observation.test.cjs test/worker-native-control.test.cjs`。

**下一步门槛：** owner确认BR1后再实现新模式及绑定协调器；确认前保持当前运行时与v1关闭语义。未确认不自动启动真实服务或改门禁。

### P2-C3-A15：controller/guard身份发现与只读阶段核验（2026-10-27，仅本机原型）

**完成范围：** 承接A14，新增角色限定的`discoverControl`和`src/worker-control-observation.cjs`，把controller/guard的原生身份、私有GET /info及原截止阶段关联起来。结果是reserved阶段的当次只读快照，不bind、不发READY、不取执行租约、不admit或stop。未安装/启停真实单元、公网或daemon，不改业务/QA、普通Jobs、外部工程、账号/linger。

**核查与实际修改：**

- 核查发现A14暂存进程只在starting/reserved下提供状态；若现在直接bind，它会拒绝原状态继续查询并关闭。当前先完成只读身份/阶段证明，不为凑齐就绪流程而放宽入口门禁。绑定后如何继续核验、何时进入registering/admitting仍需显式过渡契约。
- `src/worker-native-control.cjs`抽出原请求验证供入口/发现共用；新增`inspectNativeControlStart`，只允许原owner当前进程，核对原boot/UID/PID/start、根inode、授权、原代/请求摘要、完整queued结果与进入记录、实际进程存活及原双时钟。未来派发时间拒绝；未知结果/租约、已bound代号和变化状态仍拒绝。未给普通submit/claim增加例外。
- `src/worker-systemd.cjs`新增默认关闭的`discoverControl(role)`，只接收controller/guard及本scope生成名。双次读取固定unit属性与真实形状proc/cgroup，核对MainPID/InvocationID/UID/start、独立组、成员、固定类型/通知范围、精确RuntimeMax/TimeoutStart、原私有scope前后一致。仅查询show，无启动/停止动作；旧inspect仍要求bound。
- controller严格要求exec/none、active/running；guard严格要求notify/main、activating/start且ActiveEnter=0。用A11原wall/monotonic锚点核对观测时间与原截止，按角色保存verifier，时钟回退后拒绝后续观测而不重新锚定。此阶段不接受guard已运行或提前ActiveEnter。
- 新观察器先发现，再用原Bearer读取固定600 Unix socket的GET /info，核对原角色/launch/代号/请求摘要/实际进程/runtime/截止与未放行/未通知标记；固定socket dev/ino，返回后再次发现并复核scope/socket。默认HTTP限1000ms和4096字节，单步1000ms/整体逻辑预算5000ms；并发观察拒绝，迟到响应不能启动绑定或后续阶段。仅输出白名单结果和失败阶段，不转发token、原始RPC或异常。
- 成功为identityVerified/phaseVerified=true，snapshotOnly=true；bound/readinessVerified/readyNotificationSent/controllerAdmitted/deploymentReady全部false。允许重新发起只读观察，不持久堆积快照或复制工程。worker-plan仅新增control discovery/observation原型标记，完整nativeStart/READY/runtimeMutation/deploymentReady保持false，普通MCP工具与用户命令不变。

**初学者说明：** 这一步是在比对三份“身份证”：启动时的私有登记、Linux进程/单元身份、进程自己返回的身份。三份匹配还需确认controller已运行、guard仍等待READY；它只证明当次看到的状态，尚未授予进程新的操作能力，也不代表已经完成跨服务重启保活。

**新增验证：** 16项，使用真实独立worker/controller/guard子进程和真实Unix HTTP；systemctl属性、manager时间戳和v1/v2控制组由注入替身提供。覆盖两角色×两控制组、默认关闭/伪造driver、PID/运行预算/启动预算变化、提前READY阶段、RPC错误角色/runtime/放行声明、发现中换代或状态变化、未知提交、过宽socket在送凭据前拒绝、迟到响应/并发以及时钟回退后持续拒绝。首批13/13、补齐后16/16通过，工具摘要已审阅；全部最终用例亦保存在下述原始日志中。

| 最终验证 | 实际结果与边界 |
|---|---|
| 四文件针对性回归 | **71/71，50.439秒，exit0**；失败/取消/跳过0，包含新增16项及原入口/worker就绪/原生适配回归 |
| 全量串行回归 | **636/636，560.752秒，exit0**；失败/取消/跳过0，包含原620项和新增16项 |
| 源码/权限摘要 | targeted/full前后及两轮之间一致，最终当前源码相符；新增模块/测试/fixture644，私有证据700/600 |
| `npm run check`、新增测试及fixture语法、最终`git diff --check` | **exit0** |
| 实机只读`scripts/lb worker-plan` | **exit0**；inspectionComplete=true、serviceActionsPerformed=false、deploymentReady=false；新增discovery/observation仅原型标记true |
| 实机只读收尾 | MCP/daemon inactive/MainPID0，3个lab单元未安装；v2列表/临时fixture为空，6793/18793/18794无监听，Linger=no |

私有证据：`~/.local/state/localbridge-linux/development-checks/control-observation-70e9cdc2-45e4-4ea9-8295-fc744e7eb316/`，含targeted/full原始日志、命令/时间/退出码、源码及权限前后摘要、static/测试语法/fixture语法/worker-plan/diff-check、postcheck.json与summary.json。预检负载1.41/0.80/0.32、MemAvailable约6.70GiB；nice10串行，收尾SoC34.230°C、可用内存约6.74GiB。无本轮测试失败、Git提交、依赖安装或真实unit/网络配置修改。真实私有HTTP与本机进程是集成证据，manager时序与控制组为替身；未执行新公网MCP/网页、sd_notify或真实manager硬期限验收，不能以本轮结果宣称正式保活落地。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-control-observation.test.cjs test/worker-native-control.test.cjs test/worker-readiness.test.cjs test/worker-systemd.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

**剩余与下一项：** 先明确并实现“绑定固定代后仍可只读核验、但继续禁止操作/放行”的入口过渡，确保绑定对象必须是自身原PID/boot/start且scope/原截止/授权不变；任何阶段例外须按具体方案评审，不直接放宽starting门禁。随后接guard与原owner的受限事件/清理通道、controller admission、实际主进程一次READY及manager接收证据、owner外层期限和下一代启动编排。完整native driver及正式Jobs接入仍未完成，真实unit维护与公网验收仍需独立执行单。权限模型继续是同UID协作约束，无跨账号或内核强隔离新证据；当次快照不能作为持续健康或原子停止证明。

### P2-C3-A14：controller/guard固定受限提交与私有暂存入口（2026-10-26，仅本机原型）

**完成范围：** 承接A13，补齐controller/guard的固定启动提交、一次性私有进入记录和可查询的未放行状态入口。新增`src/worker-native-control.cjs`，不把暂存入口冒充实际MCP controller或可执行清理的guard。无真实systemd-run、单元安装/启停、公网、普通Jobs切换、业务/QA/外部工程/账号/linger修改。

**实现与技术决策：**

- 提交必须显式注入command并选定controller或guard，没有真实执行默认值；拒绝root/非Linux、任意角色/单元/程序/额外属性、已中止请求、活动/未知租约和变化的根/授权/owner。`worker-submission.cjs`将原只读scope复用为角色限定的本机辅助方法，worker原默认与reserved门禁保持。
- 固定`systemd-run --user --no-block`、生成单元名、Node和内部入口，argv只含固定角色与私有目录。原owner须当前提交进程，原boot/PID/start/UID、launch、代号、根inode、授权摘要和starting阶段持续匹配。固定control-group、无重启、0077/NoNewPrivileges、PATH/用户bus，清除Node/LD/Bash启动环境注入项；不把token或任意命令放argv/回执。权限模型沿用同UID协作边界，未建立跨账号或内核身份隔离；仅新增少量私有记录，不复制工程。
- 从原wall/monotonic锚点扣除1500ms进入预算和5ms舍入余量。controller RuntimeMax不超过剩余原期限及调用方较短预算；guard固定Type=notify/NotifyAccess=main、RuntimeMax=60秒，启动等待取重新计算的原截止与较短调用方值，不重新给完整窗口。guard暂存入口不发送READY，事件执行预算尚未消费；其本机入口在原T到期关闭，不用60秒当常驻时长。启动排队的真实manager时序仍须A11核实和真实单元验收。
- request/outcome/entered均独占600写入并fsync；并发只允许一次派发。1000ms提交预算、异常/未知/非零/畸形或迟到ACK均保留unverified，不自动重试或按裸名字stop。queued仍然identityVerified/readinessVerified/deploymentReady=false，不形成可供launcher放行的start结果。
- 每角色独立600 Unix socket，仅允许带原Bearer凭据的GET /info，不开放TCP/MCP端口；拒绝Origin、请求体、POST、admit/stop等路径。状态只含原角色/代号/launch/进程身份/原截止/请求摘要，始终admissionClosed=true、readyNotificationSent=false、deploymentReady=false，不返回token或工程文件内容。限制连接数和请求等待，重复入口不能接管已有记录/socket。
- 每次有效查询重新检查原scope、授权和双时钟；100ms串行检查在撤权、owner消失、状态变化或到期后关闭自己的socket，controller额外遵守较短提交预算。关闭不删除原记录、不停止worker或其他进程。此暂存入口只接受starting阶段；未来过渡到正式注册/放行必须显式实现，不能靠放宽状态检查临时接线。

**初学者说明：** 可以把它看作后台进程的“报到窗口”：确认是谁、属于哪次运行、是否仍获授权。它还没有领取执行清理或提供MCP的权限。guard的Type=notify也不表示已经通知systemd就绪；本轮明确不发送READY，避免过早启动60秒执行计时。

**验证：** 新增11项，真实独立controller/guard暂存进程与Unix HTTP查询，systemd调用由替身转为本次Node子进程；原worker仍使用真实私有RPC/沙箱。覆盖固定参数/证据权限、不合法计划与默认拒绝、缺少/错误凭据、无操作路径、重复入口、并发一次提交、未知/迟到ACK、撤权、原时钟预算/较短controller期限与根/租约变化。早期测试文件缺一个闭合括号，首次测试加载失败；修正后初次三文件35/35通过。加入非root入口限制后的最终结果如下，未将本机结果计为真实单元、控制组、systemd通知或公网测试。

| 最终验证 | 实际结果与边界 |
|---|---|
| 三文件针对性回归 | **35/35，29.234秒，exit0**；包含新增11项和worker提交/就绪原24项 |
| 全量串行回归 | **620/620，555.844秒，exit0**；失败/取消/跳过均0，含原609项及新增11项 |
| 源码/权限摘要 | targeted/full前后及两轮之间保持一致；新增源文件与测试644，私有证据700/600 |
| `npm run check`、新增测试语法、最终`git diff --check` | **exit0** |
| 实机只读`scripts/lb worker-plan` | **exit0**；inspectionComplete=true、serviceActionsPerformed=false、deploymentReady=false；仅control submission/staging原型字段true，完整启动与READY标记仍false |
| 实机只读收尾 | MCP/daemon inactive/MainPID0，3个lab单元未安装，v2单元列表/临时fixture为空，6793/18793/18794无监听，Linger=no |

私有证据：`~/.local/state/localbridge-linux/development-checks/worker-control-23d56897-c655-40f8-b901-b122e856725f/`，含targeted/full原始日志、命令/时间/退出码、源码及权限前后摘要、static/测试语法/worker-plan/diff-check、postcheck.json和summary.json。预检负载1.01/1.32/1.12、MemAvailable约6.62GiB；串行nice10，收尾SoC27.769°C、可用内存约6.72GiB。未安装依赖、复制真实工程、Git提交或恢复服务。manager替身只表达固定提交参数，不证明实际systemd排队、TimeoutStart、READY计时或硬退出；完整原生链与公网仍待验证。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-native-control.test.cjs test/worker-submission.test.cjs test/worker-readiness.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

**剩余与下一项：** 先补controller/guard暂存进程的原生身份发现、私有状态关联及角色阶段核验，随后实现guard与原owner的受限事件/清理通道和controller放行门禁；继续补实际主进程一次READY与manager接收证据、owner外层期限及下一代admission。当前GET /info不是操作通道，不具备guard执行或controller MCP功能；完整nativeStart、nativeReadyNotification、runtimeMutation、deploymentReady仍false。普通MCP/Jobs和日常命令保持，不能宣称跨服务重启保活已正式落地。真实unit维护/硬期限验收和公网部署仍按具体执行单单独确认。

### P2-C3-A13：reserved worker身份发现与只读就绪证据（2026-10-26，仅本机原型）

**实际完成：** 承接A12下一项，新增`src/worker-readiness.cjs`，将原始私有提交/进入证据、原生身份发现、私有RPC、bind及A11激活期限核验组合为一次worker证据事务。未创建真实systemd单元，不安装服务、自启或公网；普通MCP/Jobs与业务/QA配置保持。源码检查器新增worker discovery/readiness原型字段，完整nativeStart、READY通知、runtimeMutation及deploymentReady仍为false。

- `src/worker-submission.cjs`复用严格请求校验，新增原owner进程限定的只读检查；要求原boot、根inode、授权摘要、starting状态、reserved代号、queued结果、进入记录与实际PID/start一致，无活动或未知租约。仅最终复核显式允许同代bound身份，不扩大普通submit/claim权限。
- `src/worker-systemd.cjs`新增默认关闭的`discoverWorker`，只查询原生成worker名。双次核对InvocationID、实际MainPID/UID/start、独立控制组、v1/v2组成员、Type=exec/active/running、固定启动预算与精确RuntimeMax；采样变化拒绝。发现只返回身份，不bind、不stop。旧inspect仍要求bound，不为reserved放宽旧门禁。
- 就绪事务先核对600私有socket的设备/inode、RPC运行实例/工程根/工作区/截止/真实进程身份/沙箱模式，再重做原生发现及私有状态核验。仅原身份完全一致后bind，随后运行A11激活时间核验并再次检查原生进程与RPC。单步1000ms、bind1500ms、整体逻辑预算5000ms；超时不继续后续阶段，迟到结果不自动恢复事务。
- 少量私有证据独占600写入并fsync，单事务只运行一次，不复制项目、不记录token/RPC正文。成功仅为workerReadinessVerified=true的当次快照，controllerAdmitted/deploymentReady=false。失败按固定阶段保留unverified；绑定后失败保留bound记录，绑定响应不确定则标unknown，不伪称回退，不按裸名称停止或自动重试。原控制器admission和普通租约门禁不变。

**初学者说明：** 启动器收到“已排队”并不表示正确进程已经就绪。本轮把“看到原生进程身份”“RPC确认同一worker”“登记身份”“核对原截止”分步衔接；只登记worker身份还不足以允许整套系统运行，controller和guard仍需完成各自契约。

**验证范围与结果：** 新增11项回归，使用真实独立Node worker与私有RPC，systemctl/proc控制组/manager时间戳由替身提供。覆盖v1/v2、默认关闭/伪造driver、PID/时长/类型不匹配、RPC运行实例错误、两次发现换代、绑定后激活或最终RPC失败，以及迟到RPC不绑定/不复用事务。早期2项中v2失败来自fixture漏模拟控制组根cgroup.procs，补全替身后11/11通过；未因此修改生产门禁。

| 最终验证 | 实际结果与边界 |
|---|---|
| 新增针对性回归 | **11/11，9.202秒，exit0**；工具输出摘要，原始最终用例亦包含在full.log中 |
| 全量串行回归 | **609/609，469.688秒，exit0**；失败/取消/跳过均0，包含原598项和新增11项 |
| 源码/权限快照 | full前后摘要一致，新模块/测试/fixture为644，私有证据700/600 |
| `npm run check`、新增测试/fixture语法、`git diff --check` | **exit0** |
| 实机只读`scripts/lb worker-plan` | inspectionComplete=true、serviceActionsPerformed=false、deploymentReady=false；discovery/readiness仅原型字段true |
| 实机只读收尾 | MCP/daemon inactive/MainPID0，三个lab unit未安装，v2列表/临时fixture/6793及18793/18794监听均空，Linger=no |

最终原始日志与快照：`~/.local/state/localbridge-linux/development-checks/worker-readiness-4a2b1df4-73ee-4243-b754-6b01255d3aad/`。包含full.log/full.json、源码及权限前后快照、静态/语法/worker-plan/diff-check日志、postcheck.json和summary.json。串行nice10，预检MemAvailable约6.67GiB、负载0.45/0.36/0.61；收尾约6.74GiB、SoC33.307°C。没有真实systemd-run/单元控制组验收、公网SDK/网页新测试、安装依赖、外部项目修改或Git提交。本机worker/RPC集成和manager替身的证据不能代替这些未执行项目。

复现：`nice -n 10 node --test --test-concurrency=1 test/worker-readiness.test.cjs`；全量`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`。

**下一项：** 补controller/guard固定私有控制入口与受限提交，关联原owner、代号、权限和期限；随后补实际guard主进程一次READY及manager接收证据、owner外层期限和下一代admission，才形成完整native start driver。A13证据不能作为普通Jobs切换或真实unit/公网部署依据，普通命令跨MCP服务重启保活仍未正式接入。真实unit维护仍按具体执行单另行确认。

### P2-C3-A12：worker固定提交与独立入口（2026-10-26，仅本机原型）

**范围与进度：** 本轮将下一项拆为可独立验证的worker链：固定原生提交→私有一次性记录→独立worker启动→RPC/作业验证。没有把尚未实现的guard/controller入口拼成可用启动driver，也没有运行真实systemd-run、安装/启停单元、开放公网、切换普通Jobs、修改业务/QA/外部工程/账号/linger。

**实际修改：**

- `src/worker-submission.cjs`新增worker专用提交器，必须显式注入command，没有真实执行默认值。只接受本scope中reserved的worker生成名/代号、原launch/status/context及admissionClosed计划；拒绝其他角色、任意程序、额外ExecStart/属性、坏根inode、活动/未知租约及原owner身份变化。原owner须为当前提交进程、同UID且未与三角色混同。固定`/usr/bin/systemd-run --user --no-block`和固定Node/内部worker入口，参数数组传递；不传token、命令正文或任意配置路径。
- 根据原时钟锚点重新计算剩余期限，预留1500ms激活预算和5ms保守舍入余量；RuntimeMax取重新计算值与调用方较短请求的较小值，不延期。CLI正确使用v245的RuntimeMaxSec/TimeoutStartSec设置名，而非把show输出的USec名字当作setter。固定Type=exec、control-group、无重启、0077/NoNewPrivileges和15秒停止上限；固定用户bus、PATH并清除NODE_OPTIONS等加载/启动注入环境项。原生私有路径拒绝控制字符及%/$，不影响文件工具或真实工程根名称。
- 请求/提交结果/进入记录均为私有600独占写入并fsync；并发仅一次提交。command预算1000ms，外部中止、异常/非零/畸形/过大回执或晚ACK均保留unverified，不自动重试、重放、接管或按名字stop。queued仅表示请求排队，identityVerified/readinessVerified/deploymentReady始终false；它不是launcher所需的完整start结果，不能直接接入放行路径。
- `src/worker-native-worker.cjs`为固定worker入口，只接收一个私有状态目录。`openInstanceRegistry(existingOnly=true)`拒绝缺失ledger，不替入口创建/迁移状态。入口核验原scope、配置授权摘要、boot/owner、原代与激活预算，一次性claim；owner自身不能兼任worker，重复入口/超时/配置改变或已知不确定提交拒绝。采用固定prototype.json与原runtime ID，复用既有沙箱、私有RPC、结果归档及停止回执。
- `src/worker-prototype.cjs`新增仅代码可传的verifyStartup和同步checkExecution回调，默认未传行为保持。native入口在监听前核验实际加载的工作区/根inode/原截止；RPC接收和beforeSpawn检查原双时钟执行期限，100ms有界轮询兜底停止，不仅依赖轮询防止过期新命令。启动拒绝时不开放RPC；没有新增MCP工具、远程授权开关或用户lb命令。
- 新增`test/worker-submission.test.cjs`13项；语法检查覆盖两模块，worker-plan增加nativeWorkerSubmissionPrototypeImplemented/nativeWorkerEntryImplemented。完整三角色nativeStartImplemented、READY发送及部署标记仍false。

**实现依据与未验证边界：** v245[systemd-run手册源码](https://github.com/systemd/systemd/blob/v245/man/systemd-run.xml)区分no-block排队与启动完成，[bus属性setter源码](https://github.com/systemd/systemd/blob/v245/src/shared/bus-unit-util.c)使用Sec设置名并转换为USec。真实提交只在注入替身中表达；集成测试由替身将固定ExecStart转为普通Node子进程，没有真实unit/cgroup隔离/manager环境验收。一次性记录是同UID协作约束，不是对同账号/root的强隔离。

**目录/控制契约：** 本轮新原型在同一私有目录放置ledger、原owner/status、单工作区prototype配置与少量启动记录，未拷贝工程或改已有业务配置。新入口在reserved阶段完成，后续driver必须先核实原进程/RPC与原生身份，再bind；不能在queued ACK后直接bind/admit。未知启动可能已运行，只保留证据并禁止重试；即使未绑身份，worker仍受原截止和独立执行门禁限制。本轮不承诺立即清理未知原生进程组。

**最终验证：** 针对性43/43（35.349秒）及全量598/598（392.783秒）通过，失败/取消/跳过0；静态/新增测试语法/只读worker-plan/收尾通过，源码及权限前后保持一致。首批9/9为早期摘要，中间会话53098未取得结果不计通过。完整命令、最终原始日志及边界集中见PROJECT_PLAN C3-A12。

**尚未接线的失效处理：** 本轮worker入口不负责在owner死亡后立即清理整个实例；完整S中的guard/外部owner责任尚未接入这条提交链，现有worker仅以原授权截止和执行门禁兜底。不能据此作为无人值守生产启动方式。

**下一项：** 实现原生启动后的受限身份发现：先在reserved阶段核实原生单元/PID/Invocation/group及私有RPC，再bind；随后调用现有要求bound身份的A11激活核验。绑定不等于admit，激活核验失败须保留未放行/隔离记录，不得伪称已经完整回退。组合完成后才形成worker只读就绪证据。然后补controller/guard固定私有控制、实际guard主进程READY与manager接收证据、owner外层期限和下一代admission，才可形成完整native driver。真实unit维护和正式后端/公网切换仍需具体执行单单独确认。当前普通MCP命令仍不能跨普通服务重启保活。

### P2-C3-A11：原生激活时间与原截止的只读核验（2026-10-26，本机开发）

**本轮选择：** 承接A10下一项，先实现实际manager时间戳与原截止核验，作为受限native提交的前置条件。A10只证明TimeoutStart/RuntimeMax配置有限，无法发现“排队/启动延迟后仍给完整运行时长”。本轮不扩展执行权限，不实现实际StartTransientUnit/systemd-run提交或READY发送，不切换普通Jobs，不启停真实unit/公网/daemon，不改业务/QA、外部工程、账号或linger。

**实际实现：**

- 新增`src/worker-activation.cjs`：S启动时采集原wall截止与Linux单调时钟锚点。`src/worker-launch.cjs`将clockAnchor随原v2 launch-owner记录独占600保存，绑定原boot/deadline；不新增工作区或复制工程。默认short-lab不增加字段，旧S记录不会自动补写/重置锚点。
- 激活校验使用BigInt微秒计算，拒绝缺失/0/未来/逆序/溢出的manager时间戳和无限/非整数微秒时长；不把原截止替换为“现在再给30分钟”。双时钟到期拒绝，时钟回退后当前verifier不再放行；墙钟前跳只能缩短有效截止。
- `src/worker-systemd.cjs`新增仅本机只读`verifyActivation`，默认关闭（沿用显式stagedGuardPolicy）。核对原owner完整PID/boot/start/UID及存活且不与三角色重合、私有launch/status/代号/根身份，复用现有真实形状的process/cgroup检查；对SubState、InactiveExitTimestampMonotonic、ActiveEnterTimestampMonotonic及配置前后两次读取一致性核验，返回前再次检查owner存活与原状态。
- worker/controller只接受active/running及simple/exec，实际ActiveEnter+RuntimeMax不得越过原截止；guard standby要求activating/start且未ActiveEnter，观测的InactiveExit+TimeoutStart不得越过原T+5秒；guard running的观测配置期限受T+60秒限制。核验只报告phaseVerified，始终readinessVerified=false、deploymentReady=false，不能作为RPC/READY成功证明。
- 时间校验未塞进普通inspect/stop：旧记录缺锚点或当前已过期时，新入口明确拒绝，但普通进程/组核实及停止路径保持可用。没有放宽普通manager提前租约，也没有新增MCP工具/CLI/认证开关。
- `worker-plan.runtimePolicy`新增nativeActivationTimingPrototypeImplemented=true及nativeReadyNotificationImplemented=false，保持nativeStartImplemented/runtimeMutationEnabled/deploymentReady=false；语法检查覆盖新模块。

**技术依据与实际限制：** v245[unit D-Bus源码](https://github.com/systemd/systemd/blob/v245/src/core/dbus-unit.c)提供单调时间戳；当前Node附带libuv1.52.1，[uv_hrtime调用](https://github.com/libuv/libuv/blob/v1.52.1/src/unix/core.c)与[Linux时钟实现](https://github.com/libuv/libuv/blob/v1.52.1/src/unix/linux.c)表明高精度单调时间与uptime不是可随意互换的来源，所以没有拿os.uptime直接比较manager单调时间。上述时间戳/配置只能给出观测关系，不能证明manager内部计时器未被EXTEND、服务会按墙钟瞬时退出、同UID绕过不存在或通知已接收；真实单元/时钟域和硬期限仍需单独验收。owner外层unit期限、完整下一代admission也未接线。

**新增回归：** activation模块9项、native文件8项，共17项。覆盖延迟激活而RuntimeMax仍有限、晚开始的guard启动等待、到期/回退/前跳、微秒精度、坏时间戳/锚点/boot/代号、默认入口关闭、owner替换/真实子进程中途退出，以及过期后普通inspect仍可用。manager返回与cgroup为替身；owner退出测试仅终止本次创建的fixture子进程，不操作真实服务。

**最终验证：** 全量585/585（511.106秒）、静态/测试语法/实机只读worker-plan及收尾通过；失败/取消/跳过0，源码/权限一致。新增17项全部纳入full原始日志；首轮61/61与40/40仅历史工具摘要。完整命令、证据、兼容与未验证边界集中见PROJECT_PLAN C3-A11。

**下一项执行内容及门槛：** 先将固定native提交方案与私有控制入口收敛成完整启动driver。派发时必须给激活留出有界预算并扣减运行时长，超预算拒绝，不能给原授权增加“启动容差”；用本轮核验阻止排队导致的相对期限延长。还须解决实际guard主进程的一次READY发送与manager接收证据、外部owner期限、未知启动结果隔离及下一代admission。当前仅是只读辅助方法，尚未接入生产就绪路径，不安装服务/自启；真实unit执行需另有维护单授权。

### P2-C3-A10：原生启动前的策略生成与分阶段守卫核验（2026-10-26，本机开发）

**范围与决策：** 按下一步顺序先完成原生start之前的策略层，不一次性提交真实启动driver。上一轮生成了Type=notify计划，但A6原生适配器只检查RuntimeMax/停止超时等公共属性，不核实Type/NotifyAccess/TimeoutStart；因此它不能证明实际guard与S计划一致。本轮补齐这层只读核验及共享策略生成。默认A6/A7、普通MCP/Jobs、鉴权、停止语义保持；不安装/启停真实unit，不开公网，不改业务/QA、外部工程、账号或linger。

**实际改动：**

- 新增`src/worker-systemd-policy.cjs`纯函数`stagedUnitProperties`与冻结LIMITS，只接受固定worker/controller/guard/owner角色和1～1800000的整数剩余毫秒，不执行命令、不接受unit名或ExecStart。worker/controller运行时限采用当前剩余值；guard独立生成Type=notify、NotifyAccess=main、剩余+5秒启动等待、60秒事件运行和5秒停止期限。
- owner仅生成Type=exec、5秒启动/10秒停止和“剩余+55秒”运行参数，配置期限算术合计为剩余+70秒；不是已部署owner单元，也不是任意延迟排队后仍满足原绝对截止的证明。未来dispatcher必须在实际提交前重算、拒绝过期，并核对实际激活时间；现有owner逻辑T+70秒上限不变。
- `src/worker-launch.cjs`显式staged路径在每次派发前复用同一生成器，仍先取墙钟/单调截止的较小剩余值。默认short-lab生成行为保留，无native start、用户CLI或MCP开关。
- `src/worker-systemd.cjs`新增仅本机代码可选`stagedGuardPolicy=false`。显式开启时仅为登记的v2 guard追加读取Type/NotifyAccess/TimeoutStartUSec，要求notify/main及有限正值且最多30分钟+5秒；缺失、无限/超限或前后快照变化均拒绝。原PID/Invocation/cgroup/UID/租约/默认禁stop/自身stop拒绝检查全部保留；普通worker/controller及默认查询不增加属性。测试中的原生show/proc/cgroup及stop命令为注入替身。
- `scripts/worker-deployment-check.cjs`的runtimePolicy增加nativePolicyPlanImplemented及stagedNativePolicyPrototypeImplemented，仅静态源码说明；nativeStartImplemented/runtimeMutationEnabled/deploymentReady仍false。`package.json`语法检查覆盖新模块。

**核验依据及局限：** systemd v245官方[服务D-Bus源码](https://github.com/systemd/systemd/blob/v245/src/core/dbus-service.c)公开Type、NotifyAccess、TimeoutStartUSec等字段。本轮校验配置值和快照一致性，不能证明READY实际发送/接收，不能拦截主进程发送EXTEND_TIMEOUT_USEC，也未核验实际启动时间与原T的关系；30分钟+5秒是配置总上限，不是把原授权重新设为30分钟。后续必须结合原绝对截止、实际manager时钟/激活时间和外部owner强制期限，不能只凭这些属性放行生产。

**自动化覆盖：** 新policy文件3项，native文件新增3项（内部覆盖两种cgroup层级、多种非法配置）；launcher原有22项继续验证共享策略接线。首轮三文件50/50、exit0、42.802秒，失败/跳过0，属于已审阅工具输出摘要；最终全量原始日志另存。

**最终验证：** 首轮50/50、全量568/568（525.012秒）通过，失败/取消/跳过0；源码/权限一致，静态、实机只读worker-plan及收尾通过。命令、完整证据与限制集中见PROJECT_PLAN C3-A10。

**后续通知验收约束：** 必须核实READY来自实际登记的guard主进程且manager确实接收；不得把辅助进程命令退出0当作通知成功，也不得将NotifyAccess扩大为all绕过来源检查。

**下一项与完成门槛：** 先设计/实现受限native提交的固定命令及私有控制入口，补实际激活时间/原绝对截止核验、仅一次READY通知、owner外层期限与未知启动结果隔离；补齐完整下一代guard/controller admission。上述本机代码与替身可继续准备，真实unit安装/启停及原生硬期限验收仍须具体维护单单独确认。通过后才评审正式Jobs切换，不提前承诺普通命令跨服务重启存活。

### P2-C3-A9：方案S本机原型（2026-10-26，已获授权，仅本机开发）

**授权及范围：** owner明确同意C3-A8方案S，仅本机原型与回归。保持默认A6/A7、普通Jobs与现有窗口；不安装/启停真实unit，不开公网，不改账号、业务/QA、linger或外部工程。A8的“待确认”是批准前历史记录，本节覆盖其当前状态。

**实际实现：**

- `src/worker-bootstrap.cjs`：本机WeakMap品牌许可绑定registry、三代身份、launchId及原scope；15秒以内且不越原截止，一次使用。只能取得只读登记租约，不能stop或签交接许可。固定issued/complete记录独占600写入并fsync，完成前核实无在途租约、真实登记摘要、原owner与根inode；完成证明改变或bootstrap期间终止标记会拒绝放行。JSON克隆/跨registry/过期许可均无效。
- `src/worker-launch.cjs`：新增显式`staged-guard`注入路径，三角色核验后进入registering，完成真正生命周期/守卫登记后才admit；失败依已有原代核实回退或隔离。默认short-lab仍3～60秒；新本机实验模式3秒～30分钟，不改变普通用户期限。guard生成计划使用Type=notify、NotifyAccess=main、有限TimeoutStart和60秒RuntimeMax；本轮只生成/核查计划，不提交systemd。
- `src/worker-staged.cjs`：独立owner私有IPC固定方法桥（acquire/snapshot/worker或controller stop/finish），绑定原guard PID/boot/start、UID和完整代号。拒绝任意unit、命令、模块、bootstrap及自身stop；变更请求有界幂等缓存，只读观测不耗尽该缓存，预算受原T+70秒与单调时钟约束。外部owner实际核实guard退出后才退役登记。
- 分阶段guard必须先armed；待命不发送READY，事件只执行一次，通知及执行共用最多60秒预算并受原T+60秒约束，不续期。重复同事件共享结果，冲突事件、时钟回退、超时/延迟READY拒绝。guard自己的结果始终`guardExitVerified=false`。
- `src/worker-instances.cjs`、`worker-instance-events.cjs`、`worker-lifecycle.cjs`：普通提前租约仍拒绝；新专用prepare返回品牌登记回执。admitted后普通prepare可以复核同一登记并恢复本代交接issuer，避免第二次创建生命周期目录失败。私有manager代理不传递启动许可。
- `src/worker-systemd.cjs`：默认规则不变；显式guardSelfObservation仅允许完整登记身份正是当前guard、控制组完全相等时自读，任何自身stop仍在动作前拒绝；worker/controller与祖先/子组无此例外。
- `scripts/worker-deployment-check.cjs`：runtimePolicy仅静态源码评审，标记S本机原型已获准，仍`runtimeMutationEnabled=false`、`deploymentReady=false`、`nativeStartImplemented=false`。不是授权开关或已部署探测。

**验证范围：** 新增`test/worker-staged.test.cjs`及独立owner/guard fixture；launch增加S完整登记→实际loopback MCP→执行→停止、bootstrap panic拒绝、交接后新controller找回原jobId且只执行一次、原截止到期收尾。owner硬退出使用真实独立子进程与SIGKILL：无未知租约时停止本次fixture子进程，未知在途租约时保持未核实且不重放/不抢锁。native自读仍使用show/proc/cgroup替身；长待命使用虚拟时钟。修复原launch fixture的IPC导致worker RPC关闭后进程不退，以及controller自然完成退出行为，没有放宽生产停止核验。

**尚未交付：** 实际sd_notify发送/Type属性核查、受限原生start、真实控制组/外层owner RuntimeMax及关闭验收、完整下一代guard/controller重新登记与admission、正式bridge/lb路由和生产回退。owner硬退出的本轮兜底只在fixture中用本次进程身份验证，不是生产native兜底；未知租约仍不自动接管，不承诺立即全组退出。新controller取回原job不等于完整受管下一代启动已完成。当前仍不能宣称普通MCP命令跨服务重启保活。

**下一步优先级：** 先做受限原生notify/start/owner外层期限的代码级方案与替身回归，补齐完整下一代admission并保持原scope/截止；接着单独评审一次不公开的真实unit验收维护单；通过后才评审正式Jobs后端路由及公网验收。用户本轮授权不覆盖真实unit、持久服务、自启或新的公网窗口。

**最终验证：** 针对性207/207（159.843秒）、全量562/562（462.634秒），exit0且失败/取消/跳过0。源码/权限前后不变，静态/关键测试语法/只读worker-plan/收尾通过；无unit、公网或业务变更。实际命令、原始日志及只读收尾统一记录在PROJECT_PLAN同名章节，不重复建立报告。

### P2-C3-A8：长窗口生命周期评审（2026-10-26，方案待确认）

**当前代码核查与实际证据**

1. A7的普通manager门禁要求launch-status=admitted，`createInstanceProtocol.prepare()`却在生命周期登记之前调用普通`manager.acquire()`。将两者真实接起来会返回`WORKER_V2_STARTUP_INCOMPLETE`，不能把fixture的armed/ready当作完整守卫注册。新增真实三进程/RPC/绑定/prepare负例已复现；MCP没有开放，拒绝后只回收已绑定原代，无活动租约/生命周期文件残留。这个负例通过表示门禁正确拒绝，不表示循环已经修复。
2. 新负例首先揭示A7 fixture授权摘要使用字符串deadline而真实backend使用毫秒数；已仅将fixture改为`Date.parse(deadline)`。未改变生产fingerprint/鉴权规则。早期未匹配到预期门禁的29/30已保留为摘要；修正后精确负例通过，最终日志以PROJECT_PLAN A8为准。
3. A6默认原生driver禁止观察包含自身的组，而A5 manager取得租约时会观察三角色。直接在guard自身进程调用它会拒绝；正常的guard自我“组已清空”判断本来也不成立，最后必须由三组之外的owner核实。源码确定此冲突，本轮没有改动原生driver或冒称实机验证。
4. 60秒守卫执行预算不能在长达30分钟的待命期耗掉。把RuntimeMax直接改成30分钟会改变终止预算，只扩大A7窗口则掩盖守卫缺席风险。A7仍限3～60秒实验上下文，普通lb时限不变。

**推荐方案 S（待owner确认；本轮不实施这些生命周期改变）**

保留worker/controller/guard三角色v2绑定，增加三组之外的独立本机owner。owner是本次运行的管理进程，不是AI模型或新的远程Shell。默认不安装持久服务、自启或linger，不启动隧道，不切换普通Jobs。

| 组件/阶段 | 方案与边界 |
|---|---|
| owner | 原scope内管理生成名字、私有通道、状态和事件；原截止T不变，最多预留到T+70秒的清理观察余量。owner身份和组登记在独立、显式版本的私有描述中，不把owner混成第四个v2执行角色，不自动迁移旧owner文件。原生driver在owner中时仍不得停自身或观察自身清空。 |
| guard待命 | 显式新模式使用Type=notify。进程先通过私有IPC报告armed，但此时不向systemd发送READY=1，不执行清理、不接AI任务。TimeoutStart按原剩余时间+最多5秒容错设置；不能无限等待或续期。它仍有真实PID/InvocationID，可供三角色绑定，不伪造尚未创建的guard身份。 |
| guard执行 | 接受本代事件后仅一次进入执行并发送READY=1，最多60秒逻辑预算、RuntimeMax最多60秒、TimeoutStop最多5秒；禁止EXTEND_TIMEOUT_USEC。逻辑截止同时受原T+60秒约束，不因晚到事件刷新。外部owner独立计时，不把notify当作不可绕过的硬期限。 |
| admission前登记 | launcher完成三角色身份核验后，仅签发本机品牌校验、绑定本代/原scope、有界且一次性的bootstrap只读许可，供专门prepare入口登记绑定/守卫。许可不出现在MCP参数/环境开关里；允许只读观测及固定注册文件写入，不允许run/stop/hand-off/修改授权/新实例登记。普通manager门禁不放宽。prepare完成且许可失效、无在途操作、登记摘要复核通过后才admit。 |
| guard需要核验自身时 | 仅显式新模式允许“登记的guard完整身份正是当前进程、控制组恰好相等”的只读观测；不允许祖先/任意子组的例外，不推广到worker/controller。stop自身在调用任何动作前始终拒绝。执行守卫可观察/停止同代controller/worker，不能证明自己已退出。A6默认模式继续拒绝自身组。 |
| owner通道 | 仅私有IPC/Unix socket；固定请求白名单、原runtime/boot/root inode/代号与事件ID绑定，有界输入/输出/时间、重复完成只读复核。不接受任意命令、unit名、配置路径、加载模块、续期或切后端。不是新的公网管理接口。 |
| 守卫退出 | guard结果与guard进程退出是两份证据；owner在外部核查原PID/完整组为空后才记录guard退役及完整收尾。kept事件不等于整个任务终止，后续控制器/guard换代仍须新名字、原截止和已确认退役记录。 |

systemd v245的启动等待与active RuntimeMax分别计时，notify还可能发送超时扩展。因此该模式只有在禁止扩展、外层owner单调时钟预算、原worker独立截止以及真实实验全部验证后才能交付（[v245服务手册源码](https://github.com/systemd/systemd/blob/v245/man/systemd.service.xml)）。上述5/60/70秒是拟验证上限，不保证不可中断I/O或设备断电时按墙钟瞬时结束；无法核验必须unverified。

**异常矩阵与不能绕过的边界**

| 触发 | 拟定动作与验证 |
|---|---|
| guard未armed/登记失败 | 控制器入口保持关闭；仅回收确认属于本次启动的原代；未知启动结果保留记录，不按名字盲stop。 |
| bootstrap期间stop/panic | 先写绑定本代的终止标记，拒绝admit/保活许可；不能用只读bootstrap许可执行stop，由owner正常终止路径处理已绑定原代。 |
| 控制器退出 | 触发一次事件；已有一次性维护许可和当前授权均核实才kept，否则终止。事件及权限仍复用A5，不新增远程保活开关。 |
| 到期/撤权/急停 | 终止优先，不签新许可，不取新token恢复旧任务；独立worker截止与RuntimeMax继续生效。 |
| owner退出且无未知租约 | guard通过IPC断开及原owner PID/boot/start复核触发终止事件；仅使用新模式受限自观测+原代manager路径，不能报告自己的退出已验证。 |
| owner退出且留有未知/在途lease | 不接管、删除或重放，不按裸PID/名字兜底。返回未核实，原worker截止与unit期限继续兜底；不能承诺立即全组清理。该风险须在真实验收中保留，不以放宽租约消除。 |
| guard退出/事件超时/notify缺失 | owner拒绝新任务或交接，通过原代终止路径处理；外部核实guard退出与组空。未知动作保持隔离；不重启/续期/重新公开。 |
| 归属改变/同UID绕过 | 拒绝变更与接管，保留诊断。生成名和私有租约不是强同UID/root隔离。 |

**建议下一阶段仅本机原型的具体范围**

先在独立小型fixture中实现S：显式新模式、固定接口owner/guard子进程、只读bootstrap许可与注册、一次性待命→事件执行、外部guard退出证据；用注入时钟/manager验证长待命不消耗事件预算、bootstrap stop竞态、owner硬退出/未知lease、guard超时及不续期。再复用真实loopback MCP确认门禁前注册、门禁后命令、同jobId及停止；先不提供原生start driver/用户执行CLI。保持默认A6/A7和普通Jobs行为，现有3～60秒限制不悄悄取消。

本机原型通过后再提出真实systemd新模式driver及一次本机维护执行单。S改变guard激活阶段、启动登记权限和自身观测规则，属于owner要求先讨论的生命周期/安全机制改动；不能从“执行下一步”推断已经同意此具体方案。确认仅覆盖本机原型，不授权安装/启停真实unit、公网、账号/linger/路由/DNS/SSH或业务/QA改动。

A8最终验证：launch/deployment/guard-check三文件47/47（9.899秒）、静态/最终diff与实机只读worker-plan通过；服务/daemon inactive，相关unit/端口/fixture无残留。本轮未改生产生命周期、未重跑全量或进行实网/实际unit启动；上轮537/537仅历史基线。完整原始日志与快照索引在PROJECT_PLAN A8；方案S等待owner明确确认。
