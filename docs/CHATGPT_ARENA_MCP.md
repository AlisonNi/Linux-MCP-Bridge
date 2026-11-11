# ChatGPT 网页 Chat 远程开发：通用 MCP 与其他客户端兼容

2026-10-22 P1本机入口：owner可用`lb coding-check`只读生成范围、原截止、启动执行单与通用agentPrompt，`coding-start`经PUBLIC及复验后复用已有单工程限时控制器，`coding-status/url/stop`负责当前窗口。提示词不指定业务开发目标，用户须补充明确任务/范围；同一工作区用最新文件version和原jobId接续，窗口关闭后先核对新地址，不盲重跑。此轮仅本机回归，公网使用及新网页表现尚未验证；操作说明统一见BEGINNER_GUIDE第5节。

2026-10-22 当前主线：继续完善LocalBridge本身，外部工程只作为已有Coding验收证据。固定Funnel已完成受控同域名恢复、限时真实工程读写/构建与关闭验收；日常常驻、最后登录保活、正式worker仍未交付。下方更早“重连待测/没有30分钟实网”等按历史阶段阅读，当前总表见PROJECT_PLAN顶部。

本轮新增跨客户端通用`accessWindow`：先查询connection_info/workspace_info，命令响应也携带实时快照。deadlineKnown=true时按expiresAt/remainingSeconds安排任务；endingSoon=true表示进入最后五分钟，应保存代码、最新版本的PROJECT_PLAN、jobId、已确认结果及下一步，避免再启动预计超时的任务。Coding的截止含控制器预留收尾。unknown/null不意味着无限运行；提示不续期、不改变权限/命令超时或停止规则。归档不保存过期倒计时，查询时使用当前入口时间；错误仍保持原isError/error.code/requestId，不伪装成功。本轮仅本机SDK/回归，新网页表现须运行新版实例后另行验证，不自动打开公网。

2026-10-20 Stage6-B：专用daemon/登录退出/公开期限/维护回退方案和两个未安装systemd示例已形成，隔离systemd语法验证通过；当前没有安装unit、启用linger、停止原daemon或新开公网。首轮受管方案建议手动启动、Restart=no，保持绝对公开期限，实际交接及退出登录验收须后续明确授权。详情见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)顶部Stage6-B章节。

2026-10-20 20:37更新：30分钟授权上限内已完成一次真实所属CLI中断（约1.9秒恢复），ChatGPT同一插件前后三项只读调用通过，runtime/source/文件版本内容与权限一致；入口提前关闭、12项本机收尾和阶段记录通过，owner独立外网已确认无法访问，本轮综合验收完成。原业务/QA/网络未改，未部署常驻/linger/生产；下一步评审Stage6-B运行与维护策略。完整证据及限制见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)顶部章节；下方重连未测等为历史记录。

2026-10-20晚间更新：20:00新15分钟窗口的ChatGPT基线通过，但人工反馈近截止，CLI未中断；20:15:01自然关闭及本机/外网收尾通过。为改进协调，owner仅授权本机增加30分钟选项，现已实现显式--external-readonly-30m，默认8/15及权限、绝对到期、20秒收尾保护保持；39/39针对性、最终CLI2/2和静态检查通过。没有30分钟实网/生产部署，重连仍待新授权窗口。完整结果、时限与后续方案见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新20:00/30分钟准备章节。

2026-10-20第二轮更新：ChatGPT重连前基线通过，但owner确认主动断电，受控CLI中断尚未执行；新阶段记录正确显示unfinished/previous-boot。过期配置、取址文件、旧锁及合成目录已按归属撤销清理，owner外网确认无法访问。当前daemon/入口关闭，owner明确“暂不开公网，稍后再测”，不自动重开；第一轮自然到期通过结论保留。源码未改，完整证据与后续窗口前提见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新第二轮章节。

2026-10-20最新实网：第一轮15分钟自然到期验收已通过，ChatGPT真实只读与审计对应、活跃外网health成功；15:17:02按原计划关闭，12项本机检查/五阶段记录/空规则/端口与控制组/凭据及目录清理通过，owner外网确认无法访问。期间没有手工停止/CLI中断/续期。初次ChatGPT连接失败后恢复、板端SDK高延迟/目录超时仍待定位；同域名受控重连未测，常驻/生产未实施。当前公网入口关闭，私有daemon保持运行；详细分层证据与下轮边界见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新自然到期记录。

2026-10-20后续本机开发：ISSUE-TF-06增加600权限、无token的同步阶段记录及`funnel-trial.cjs --inspect-journal`只读检查；可识别unfinished/旧boot，停止时写入延迟不阻塞撤销/关闭，不自动恢复入口或清理未知文件。新增真实子进程SIGKILL及生命周期边界测试，最终全量254/254（198.77秒）和静态检查通过；本轮未公开公网、启动daemon或改生产/业务/QA。真实按期撤销和同域名重连仍待单独窗口，完整结果与使用方法见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新ISSUE-TF-06章节。

2026-10-20最新：15分钟合成只读试验已获ChatGPT真实目录/中文读取/ENOENT/恢复通过证据，requestId与服务审计对应；默认8分钟保留，新增显式15分钟试验参数，本轮针对性20/20、SDK7/7及静态检查通过。反馈处理时设备已重启，缺少正常到期最终报告且发现私有残留，已按归属核验撤销/清理，owner外网确认无法访问。不能判定正常到期或受控重连通过；当前daemon/端口关闭，未部署生产/常驻。ISSUE-TF-06与后续优先级、完整证据统一见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新15分钟记录；下方“未有网页结果”等仅是历史阶段。

2026-10-20最新实网：外网只读模式已按owner两次明确请求执行两个独立窗口（472.8秒、462.4秒），均已按期关闭。真实临时unit/凭据撤销/旧新本机404/空规则/锁释放/端口与控制组/取址文件及fixture清理通过，原配置与网络保持。尚无本轮ChatGPT结果，审计没有发布后工具事件，独立外网关闭待反馈；不能算网页或公网MCP通过。板端Node仍ECONNRESET、curl退出35/28，未改网络/权限。没有部署生产或常驻；后续优先收取客户端结果，再安排明确的新窗口验证完整MCP和同域名重连。详细证据与优先级统一见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新章节；下方“仅本机/未公开”是此前阶段记录。

2026-10-20更新：owner批准的可选外网只读联调模式已本机实现/回归，默认自动模式不变。新模式不以板端health失败提前关闭，仍保留原期限、权限/归属检查与本机停止；600取址文件仅在新授权窗口内有效。本轮没有公开入口、部署生产或新网页测试；具体模式、结果字段及下一次实网步骤见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新章节。

2026-10-20客户端验证准备：新增独立只读SDK验证器及合成工作区ChatGPT测试提示词，见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新章节。验证器不发布入口、不执行写入/Shell；板端运行不能冒充独立外网。当前入口关闭，原失败即关闭流程未改，外网联调模式仍待评审。

2026-10-20第三次实网已关闭：owner独立外网关闭前看到health JSON、关闭后不可达；板端Node/curl初次失败，后续GET曾200，但公网MCP initialize仍ECONNRESET，未到工具调用/重连。120.5秒安全收尾，原服务/工作区/网络未改；不能把health当MCP成功。具体观察时间、启动器修正和后续外网客户端验收边界见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新记录。

2026-10-20后续开发：新增只读试验预检与三脚本版本溯源，私有短期启动器已适配验证后复用现有daemon。实际只读检查通过，不代表已新开公网或正式部署；原服务与工作区配置保持。完整ISSUE-TF-05开发/测试和新窗口条件见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)。

2026-10-20开发补充：活跃入口的Node/curl只读对照和试验实时阶段通知已实现，仅本机回归；无新公网窗口、无生产切换。下一次应在ingress-active后、closing前取得独立外网观察，规则存在/curl或浏览器成功都不替代SDK验证。TF-14重置来源仍未确认；具体命令与边界见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)最新章节。

更新：2026-10-18。ChatGPT网页Chat自定义MCP是主要验收对象，保持Codex、Arena及标准MCP兼容。工具schema/注解、结构化结果、文件版本校验和跨会话命令查询由同一服务提供，不按客户端分叉。

## Tailscale入口进度（2026-10-19）

2026-10-20补充：新适配器首次Stage6-A真实试验的HTTPS health成功，但官方SDK在公网发现结果前失败，已安全关闭；本次未进行网页联调，不能据此判定ChatGPT插件本身失败，也不能沿用Stage4网页成功为新适配器全流程通过。已补请求阶段/HTTP状态/安全错误码诊断和SSE超时修正，待新明确短期窗口复测。原服务仍未部署；重启后私有daemon也未恢复。

后续第二个获准窗口使用诊断版实际运行，loopback SDK通过，但板端公网health连续ECONNRESET，未到公网MCP阶段，已关闭。daemon已恢复并留在线但无公开规则，原MCP仍inactive、临时凭据失效。本轮没有新的ChatGPT/Arena网页证据；下一步应在入口存活时做独立外网对照，不能仅凭板端自检判断网页客户端可达性。

Stage2固定文本及关闭通过；Stage4独立只读MCP的真实HTTPS SDK、owner ChatGPT网页工具调用/中文读取/错误后恢复及关闭复查均通过，requestId已与服务审计匹配。网页外层INVALID_ARGUMENT仍有，但领域ENOENT及恢复可见。本次是合成文件的短期连接，不是业务工程或生产长期入口。具体证据和Stage5受管生命周期设计统一维护在[迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)。

试验已经提前关闭：凭据撤销对本机/公网新旧会话四项404、规则为空、18794无监听，临时取址文件已移除，owner独立外网确认无法访问。原MCP仍inactive，私有Tailscale daemon在线但无公开规则。不要继续使用已失效的临时插件地址；生产Funnel适配、退出登录保活和长期稳定性尚未部署。

Stage5当前源码新增受管Funnel和lb显式入口，认证与MCP工具/权限/体验9不变，尚未部署。设备随后重启，上一段daemon在线是Stage4收尾时的历史快照；Stage5未恢复daemon或原服务。未来正式连接仍复制lb url给出的完整地址；现有私有节点身份保持时域名可复用，轮换路径token则客户端仍需更新。当前不是可长期使用的生产连接，部署/linger/期限策略另经评审。

### 浏览器打开MCP地址出现INITIALIZE_REQUIRED

含路径令牌的完整MCP地址应粘贴到ChatGPT“添加自定义MCP服务器”的Server URL；它不是普通网页。浏览器直接GET有效地址时，现有服务返回HTTP400/`{"error":"INITIALIZE_REQUIRED"}`，因为没有进行MCP initialize。该结果本身不是身份认证失效或隧道断开；不要为此重启服务、改认证或删除令牌路径。

区分操作位置：直接浏览器打开出现该错误属于预期；如果ChatGPT创建插件或真正的工具调用也出现该错误，则应记录脱敏HTTP错误、操作步骤及服务证据，不能仅凭相同错误文本就认定正常。现有官方SDK使用Streamable HTTP完成初始化、工具发现和调用已经真实公网通过；网页客户端仍需单独验证。无效令牌/过期/停用应是404，不是有效URL的GET400。匿名healthz200只证明健康路由可达，不代替MCP握手。


## 体验9：连续开发与错误恢复

先读取connection_info和workspace_info，核对真实root、errorContract、developmentContext、权限与实际命令模式。源码库/home/cat/mcp/LocalBridge-Linux-RK3588不等于连接的业务root/home/cat/Projs/yolo，也不等于已准备但停用的独立QA。

文件工具路径、sandbox run_command.cwd与Git工具path都指向同一个**已授权工作区**中的相对位置。例如同一项目用write_file(path="demo/calc.py")创建，run_command(cwd="demo",command="python3 -B -m unittest")测试，git_diff(path="demo")检查。工作区文件跨调用/会话存在；sandbox的/tmp和/dev/shm每命令私有。用户只授权/tmp而root不在该处时，应请求owner明确授权真实项目工作区，或提供用于安全测试的临时隔离工作区，不写业务root或用单Shell替代增量开发验收。子目录用于组织，不进一步限制Bash；真正独立写入边界应是独立配置root/token。

错误分三层：

| 层次 | 如何识别 | 恢复方式 |
|---|---|---|
| MCP工具执行错误 | isError=true；structuredContent.error，或第二文本块内error JSON | 按code/category/recovery处理；保留requestId。外层通用INVALID_ARGUMENT不能替代领域码 |
| Shell程序执行失败 | 工具正常返回，completed=true、success=false、exitCode非零或reason指定 | 分析stdout/stderr/归档；修改代码或环境后提交新的验证命令 |
| 传输/连接失败 | 没收到可确认的工具结果 | 结果不确定，先恢复连接并查文件SHA/list_commands；不盲重放写入/命令 |

ENOENT先列目录确认路径；STALE_FILE重新读取并协调修改；PATCH_CONFLICT确认唯一精确锚点；JOB_NOT_FOUND查同workspace的作业和runtime；参数错误修正schema字段。命令未完成只轮询原jobId，归档页跟随nextOffset，不重启命令来获取日志。

体验9修复成功schema与结构化错误不匹配的问题，保留原成功字段和isError，公告输出同时允许严格成功或完整错误。使用官方SDK先listTools再callTool已经验证领域错误不再被该SDK转换成-32602。ChatGPT实际桥接内部实现未证实相同，网页新版本仍需复测。工具元数据有变化时owner后续部署/启动新代码并刷新插件；本轮不会启动已急停服务或改变公开范围。[官方刷新指导](https://developers.openai.com/plugins/deploy/connect-chatgpt#refresh-metadata)

本机验收：scripts/lb qa-check QA_ID使用临时loopback实例、官方SDK工具发现和多个独立调用完成写文件→失败测试→新会话查原job→搜索/读取/预览/补丁→测试通过→Git差异→计划更新；不启用QA，不修改正式配置或业务工程。用户已否决一任务一目录/ID/token及任务TTL/容量管理方案：日常开发复用明确授权的真实项目，安全测试使用小型临时隔离工作区，不复制整个工程。决策见[最新迭代记录](DUAL_AGENT_REVIEW_2026-10-15.md)。

日常真实项目复测提示（先填写范围，不必新建或复制工程）：

> 本次授权的项目是【填写项目路径】，允许修改的文件/模块是【填写范围】，目标是【填写一个小型真实开发任务】，验证命令是【填写已有低负载命令】。先通过connection_info/workspace_info确认连接和项目相对路径，读取现有计划、Git状态及相关代码；如连接不覆盖授权项目，停止写入并说明原因。保留已有未提交修改，不复制工程、不创建新任务工作区、不改权限。使用独立工具调用完成检查、最小修改、测试、日志分析、必要的修复、Git差异复查，并经授权更新现有计划。遇到STALE_FILE先重读并保留用户改动；结果不确定时先查原jobId/文件版本，不盲重放。不要故意破坏真实代码来测试错误分支，不安装依赖、不提交/推送、不修改服务或系统。最后汇报实际验证、剩余问题和下一步；新对话从计划和既有作业接续。

可复制到下一轮ChatGPT对话的安全验收提示（仅在owner明确授权测试目录且已有可用连接后执行；当前QA停用不等于获准写业务root）：

> 请通过已连接的LocalBridge MCP完成一次跨工具开发验收。先connection_info、workspace_info和工具发现，核对体验9、errorContract、真实root及权限；连接的root必须覆盖我本次明确授权的测试目录，否则只读检查并说明阻塞，不自行扩权。仅在该测试目录操作；若它是业务root内的子目录，这是本次操作范围，不代表Bash已被技术隔离到该子目录。记录runtimeInstanceId/sourceId和工作区ID，不记录token。创建自己唯一的项目子目录，使用write_file分别写calc.py、两个unittest和PROJECT_PLAN.md，故意把加法写成减法。用独立run_command建立该子目录内的Git基线，另一次run_command用python3 -B -m unittest执行测试，确认预期失败。按原jobId取日志，用search_files/read_file定位，再以最新SHA用apply_patch先dryRun、回读版本不变、正式修复；新命令重跑两个测试，确认exit0。用git_status/git_diff检查真实修改并更新计划，逐项报告工具调用和证据。文件、命令cwd、Git path必须指向同一个项目；不能把创建、修复和验证压缩成一次Shell脚本。不要以私有/tmp作为跨调用存储，不重提命令来等待，不重启/取消其他人的作业，不修改服务或系统。随后在此测试工程内复测缺文件、旧SHA、缺失补丁锚点和不存在job，分别报告领域code/category/recovery/requestId与外层分类；错误后展示正确恢复动作。最后保留测试目录和计划供我审查，不擅自删除或推送远端。

## 最新验收状态（2026-10-19）

同一报告第10、11节已完成下方历史补测：短作业running→同job完成、4页440字节中文emoji日志、跨对话复读和计数不变均通过；新实例还读到了旧实例的已完成归档。下一轮不必再次创建样例，优先使用上方真实项目任务提示，填写具体授权范围和需求。

解释状态时先看completed：false且success=false表示尚未完成，不能当失败而重提；completed=true再看exitCode/reason/success。historyRecovered=true表示从磁盘恢复结果；sourceRuntimeInstanceId标识原执行实例，应与connection_info.runtimeInstanceId比较。它们不能证明进程跨重启续跑，也不能推断实例变化的具体原因。以下补测说明作为复现用例保留，不再是待完成任务。

## 本轮网页报告之后的专项复测

报告文件位于授权测试目录的MCP_TEST_REPORT.md（mcp-test3-r9-20261018-2014-c61021d8）。开发闭环、领域错误恢复、同一运行实例跨对话接续均通过；报告中的workspace ID有8ce8/ce8b转录差异，以工具返回和审计为准。跨对话不等于跨服务重启；不要为复测重启服务。

- 外层INVALID_ARGUMENT仍可能存在。分别记录客户端外层分类与模型可见的领域码/恢复提示；不能要求服务替客户端异常对象增加属性，也不能把isError改成成功来掩盖问题。
- 客户端按缓存Schema提前拒绝dryrun时，请求可能未到服务，因此没有服务端requestId并非缺陷。服务收到的参数错误仍有结构化错误和requestId；服务端回归已覆盖。
- 小型Python测试用python3 -B；本轮不删除已有测试报告或__pycache__，不擅自添加真实工程的.gitignore。

下一轮只需在明确授权的测试子目录补测两项，无需重做全部开发闭环：创建一个标准库脚本，写一次小计数文件、sleep约2秒、输出不超过1KiB的中文/emoji；以waitMs=0启动，按原jobId轮询，必要时在新对话恢复查询，确认计数只写一次。完成后用logOffset=0/logBytes=127逐页读取，跟随nextOffset，检查hasMore/truncated及字符完整性。逐页结果总量很小，不需要压力测试。网页看不到原始字段时如实记录，不自行计算或伪造服务返回的值。报告保存到原授权测试目录，经最新SHA更新；不要启停服务或重跑不确定的作业。

## 执行规则

配置 version=2：

| commands | shell | run_command 行为 |
|---|---|---|
| false | 任意 | 完全禁止执行命令 |
| true | false | 只能在 bubblewrap 沙箱中执行 Bash；缺少 bwrap 则拒绝 |
| true | true | 直接在宿主机以服务 Linux 用户身份执行 Bash，不使用 bubblewrap |

两种执行环境都是非交互 Bash；不是终端 GUI，不会自动获取 root，也不保存上一次命令的 cd/export。cwd 参数仍从工作区相对路径开始，但 host 模式中的 Bash 本身可以访问该 Linux 用户有权访问的宿主路径/设备。

本机管理命令：

```bash
scripts/lb list
scripts/lb set-commands WORKSPACE_ID on   # 命令总开关
scripts/lb set-shell WORKSPACE_ID off     # 沙箱模式
scripts/lb set-shell WORKSPACE_ID on      # 宿主 Bash
scripts/lb set-commands WORKSPACE_ID off  # 完全停用命令
```

commands 与 shell 独立；commands=false 时，即使 shell=true 也不能执行。关闭 commands、切换执行模式、禁用工作区或配置失效后，看门狗会在约 3 秒周期内终止不再符合策略的作业。

新工作区默认 commands=true、shell=false、write=true；短时只读配置三者均为 false。远端 allowUnsandboxed 参数已废弃，保留仅为 schema 兼容，不能切换模式或绕过沙箱。

## 旧配置兼容

version=1 的 shell 是旧命令总开关，不能直接按新语义解释，否则会把旧沙箱权限自动升级成宿主权限。

- 旧 shell=true 读取为 commands=true、shell=false：仍执行沙箱命令。
- 旧 shell=false 读取为 commands=false、shell=false：仍禁用命令。
- 读取不会重写配置；下一次本机配置操作原子迁移到 version=2，保留 token、目录及其他工作区边界。
- 要使用宿主 Bash，所有者明确执行 set-shell ID on；不因代码升级自行启用。
- workspace_info 返回 commands/shell/commandMode/legacyConfig；run_command 返回 executionMode/sandboxed；判断执行环境以这些实际结果为准。

## ChatGPT 网页 Chat 插件直连

1. 在板端启动公网服务，等待隧道健康，再在私人终端运行 scripts/lb url。
2. 在 ChatGPT 的“添加自定义 MCP 服务器”填写名称，将完整 HTTPS 地址作为 Server URL，包含 /mcp/ 后的路径令牌；仅复制 URL 部分。
3. Authentication 选择 No authentication / 无身份验证。该选项表示 ChatGPT 不额外发起 OAuth；本服务仍验证 URL 路径中的 bearer token。
4. 创建并安装插件，在支持该插件的 Chat 对话中用 @ 选择它。
5. 先调用 connection_info/workspace_info，再执行任务。更新部署后当前体验版本 agentExperienceVersion=7，并记录 buildInfo.sourceId；若仍返回 2/3/4/5/6，运行的是此前进程。sourceId 是启动源码快照，非 Git 提交或构建时间；代码更新后需择机重启，再刷新客户端工具定义。

这是 OpenAI 官方支持的自定义 MCP 连接方式；支持读写工具和 Streamable HTTP。客户端账号/工作区权限以及工具确认设置仍由 ChatGPT 管理。[官方说明](https://developers.openai.com/api/docs/guides/custom-mcp-server)

更新 schema、注解或指令后，在插件连接页 Refresh，必要时新建对话。Quick Tunnel 重启换域名时，先更新完整地址，不能只刷新已经失效的地址。[官方刷新流程](https://developers.openai.com/plugins/deploy/connect-chatgpt)

无需上传 Python 客户端到 ChatGPT，也不需要为 ChatGPT 单独部署另一份服务。不能省略路径令牌，也不能用板子自身的 127.0.0.1 地址让云端 ChatGPT 连接。

## Arena

若账号提供 MCP 添加入口，使用相同完整地址、相同工具集。没有原生入口时，可用 scripts/arena-mcp.py 经 Arena Bash 调用，见 ARENA_QUICKSTART.md；这只是客户端适配，不改变服务端权限或能力。

## 两端共用的执行习惯

- 工具路径相对于 workspace_info.root；不要混淆网页客户端沙箱与 RK3588。
- 写入前读取最新 SHA 版本；模型或 Agent 并行修改同一文件时，旧版本必须失败。
- 命令启动只表示接受了作业；查询到 completed=true，再判断 success/exitCode。
- 短命令可使用 waitMs 直接等待结果；未完成时继续查询同一 jobId，不重复启动。新版本工具有参数说明/outputSchema，更新后需刷新元数据。
- 同工作区可以跨客户端/会话查询已有 jobId；重连先 list_commands，避免重复执行。
- 作业目前仍在内存；服务停止/重启会结束或丢失作业，runtimeInstanceId 用于识别实例变化。
- 完整 URL 是凭据，不写入项目、日志或公开截图。
- 参数严格按 tools/list 使用；未知字段（如 dryrun）会在执行前拒绝。校验错误与业务错误都读取 structuredContent.error；上游客户端仍可能加外包装。
- 跨命令暂存使用 workspace_info.persistentScratchPath 下唯一任务子目录；它只是建议目录，不会自动创建/分配。按 commandsEnabled/hostShellAllowed 判断命令与宿主权限，旧字段仍兼容。
- list_commands 的截断标志针对保留缓冲，get_command_output 的旧标志针对本次响应；优先用 BufferTruncated 判断缓存是否完整。git_diff.diffEmpty 不代表整个仓库干净。

本轮改进和未解决项见当时的「Arena 反馈处理记录」（该 `ARENA_FEEDBACK_2026-10-14.md` 文件后续已从仓库移除，结论以 `PROJECT_PLAN.md` 对应历史节为准）。

最新双报告修复与 R01–R08 重复验证流程见 [2026-10-15 记录](DUAL_AGENT_REVIEW_2026-10-15.md)。


## 隧道或连接器失败后的恢复（R4）

1. 板端先 `scripts/lb status` 确认服务、隧道健康和公开期限；在私人终端 `scripts/lb url` 获取当前完整地址。Quick Tunnel换地址/过期后旧地址不能靠刷新工具恢复；不要为一次瞬时网络失败盲目重启健康服务。
2. 原生MCP连接器更新端点并刷新工具定义；Python方式把新的连接行存入私有文件，执行 `python3 scripts/arena-mcp.py connect --url-file /path/to/private-mcp-url.txt`，再 `info`。不把实际URL或令牌写入报告、命令参数或截图。
3. 重连后比较 connection_info 的 runtimeInstanceId 与 buildInfo.sourceId。源码相同不表示进程相同；仅会话变化时作业仍属于原工作区，运行时变化则内存作业不能假定保留。先 list_commands/get_command_output；不确定文件写入先读取最新内容/SHA，不自动重放命令或补丁。
4. 连接器报内部失败时先单独、顺序调用 connection_info/list_commands，避免把组合调用整体失败当作取消失败。保存已取得的jobId；不要为了重新等待而再run_command。
5. 体验版本6在MCP结果 `_meta.localbridge` 提供requestId/runtimeInstanceId，错误的 structuredContent.error 另含requestId；本机私有审计日志可按requestId定位工具事件，按jobId定位命令事件。客户端可能丢弃_meta或包装错误，领域错误以error.code为准。请求未抵达服务、响应丢失时可能没有ID；ID不是重试许可，也不证明动作完成。

本轮当前连接器曾对ENOENT附加error_code=INVALID_ARGUMENT，而原始本机/公网结果仅包含error。服务不通过取消isError绕过客户端包装。逐步记录原始返回、连接器显示和关联ID后再判断责任层。


## R5 测试环境与客户端版本

Python helper 1.2 的call/batch增加--raw-result，wait JOB_ID仅轮询已启动作业；原生MCP客户端仍使用get_command_output，无需Python脚本。MCP体验版本仍6，本轮未改变工具接口或隔离权限。服务sourceId不包含上传的Python脚本，因此另用 `python3 scripts/arena-mcp.py --version` 核对helper版本。

/tmp-only测试反复阻塞的根因是连接业务workspace与授权范围不匹配。现沙箱的具体workspace绑定位于私有/tmp挂载之后，独立/tmp子目录可以作为共享workspace；已通过临时实例真实测试，其他/tmp仍私有。部署仍需owner明确授权、独立私有目录和当前公网启动策略核验；scripts/lb start --public会对所有已启用workspace做预检，要求home下私有root；所以独立/tmp在临时loopback实例可用，不代表能直接配置到现有公网服务。推荐另行授权home下私有QA目录；坚持/tmp-only则须先讨论公网路径策略，不能跳过预检。本轮没有配置线上新workspace、改变mount或添加租约API。

下一轮必须先验证文件工具与两次命令确实访问同一获授权QA目录，再进行write/read/search/patch/Git联合验收。否则/tmp路径的PATH_DENIED仅证明边界有效，不能算正常文件操作通过或修复失败。


## R6：版本门槛、空页和参数自纠

服务新体验版本7，Python helper仍1.2。buildInfo.sourceScope说明sourceId仅覆盖顶层src和package清单，不能用“每轮sourceId/schema必须变化”验证客户端/测试更新。artifacts.pythonClient/controller是服务启动时设备参考脚本的独立摘要；不会随运行中磁盘变化更新，也不能证明Arena上传副本版本，副本需自行--version。

read_file.rangeStatus区分content、empty-file、beyond-eof。空页继续保留endLine=startLine-1，表示空区间而非一段倒序文本；hasMore=false时停止分页。参数校验区分missing required field、unknown field、invalid type、value out of range，但code仍INVALID_ARGUMENT；按issues里的字段和约束修正，不自动猜测拼错参数。

连接器可能额外添加通用error_code=INVALID_ARGUMENT；有structuredContent.error时，优先使用其中code/recovery/requestId作为领域错误。仅收到桥接异常或缺失响应时，不能推断动作未执行，先查原jobId/文件状态。本轮新版本未在真实公网启用，择维护窗口前先确认已有作业，不能为刷新元数据中断任务。


## Tailscale Funnel候选入口（2026-10-19，尚未部署）

用户正在评估免购买域名的ts.net接入。当前插件仍使用原Cloudflare入口，不能将迁移草案中的示例地址粘贴当作可用服务。阶段进度和官方限制见[迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)；先用户目录隔离验证，再无敏感HTTP探针和独立只读MCP，最后才讨论生产迁移。

Funnel不会替MCP提供用户身份；完整/mcp/token地址仍是凭据。新的HTTPS健康检查成功不等于工具调用获授权或可以公开业务工程；需要真实SDK与网页调用、撤销及关闭验收。旧入口不因本次方案评审失效，当前无需改插件配置。不要自行把Funnel指向6793、用--bg长期公开或把停止LocalBridge等同于已撤销外部Funnel。
