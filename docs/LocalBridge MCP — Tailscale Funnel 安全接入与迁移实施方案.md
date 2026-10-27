# LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案

## C2-C：真实工程公网Coding与到期关闭验收完成（2026-10-22，独立外网关闭已确认）

Owner反馈mcp-test1完成真实工程任务：读代码→版本补丁→沙箱构建/测试→计划/笔记更新。主机对比3份代码/构建文件与2份文档变更，核心hub/Flow保持；最终jobId 907e8cdb-c825-4e5f-a6b0-f885ab4603ff归档exit0/sandbox=true/未截断，真实日志Python12/12与CTest61/61，与报告一致。第一次CTest No tests were found不计通过，Agent修正为进入构建目录执行后恢复。是Host模拟逻辑回归，不是真实硬件或全量Python通过。

原截止17:18:56.052，本机17:18:36.300按预留收尾自然关闭、unit退出0；旧新会话404、凭据/后端/作业/临时控制登记清除，规则再查询为空，daemon实例及普通服务状态保持。owner按独立外网关闭核验请求反馈“显示无法访问此页面”，关闭证据已补齐，确认本轮限定单工程/限时Coding及收尾通过。用户未提供精确访问时间，归档时间不冒充观察时间。lifecyclePassed=true而success/externalMcpVerified=false保持原报告；综合结果另存acceptance-summary.json，不改写此前待反馈快照，不外推为长期常驻或其他未测试能力通过。本次不重新开放入口。

私有目录c2c-redeploy-7cc2eb25-83c8-499a-a67d-1689b54de23b保存client-feedback/job-evidence/review-summary、原始关闭报告及新增external-close-confirmation/acceptance-summary，700/600；综合记录包含源证据SHA-256。下一步为工程全量CPU与剩余Host覆盖，再推进日常入口体验，不重开相同只读合成试验、不自动公开原全部enabled工作区。详细当前状态以PROJECT_PLAN顶部为准。

## C2-B2完成：真实工程Funnel控制器与lb联动（2026-10-22，仅本机）

新增`coding-funnel-trial.cjs`与`coding-control.cjs`，原`coding-trial`提供signal给组合层，`lb status/url/stop/panic`连接私有通道。单个选定工程+强制沙箱，不使用原合成只读trial扩大权限；只读--check生成待审查临时unit方案，--run需要新窗口确认值/原截止/摘要和自己的受管unit属性核验。BindsTo/After固定daemon、无自动重启、控制组回收、最多30分钟；本轮没有执行方案或启动公网。

- 当前daemon/配置/源码基线二次核对；实际发布前再次核验，停止普通业务，禁止并行管理。BindsTo有依赖启动语义，提交前必须确认daemon仍active且为同一实例，不能用它恢复已停止的daemon。
- 核验本机SDK与沙箱后才启动自己的前台Funnel；原截止、撤权、stop/panic、依赖变化或安全归属错误统一收尾。只改写现有私有offer的文件句柄，停止后不重建路径；不删除真实工程/已修改文件。TLS校验关闭时拒绝。
- Unix控制通道700/600，核验boot/启动标识，nonce认证。lb stop/panic等待清理结果；清理失败仍停止普通业务并返回失败，保留阻塞记录，禁止盲删。lb url仅取当前就绪工程地址，状态日志不输出凭据，不回退到其他工作区。
- 验证15项新用例最终通过；最后集中32/32后补TLS用例，全量342/342（250.07秒）/静态检查通过。本机通道、MCP及沙箱真实执行，Funnel/systemd为替身。实际只读CLI --check在本板返回ready=true/changesApplied=false/authorizationGranted=false/publicAccess=false，生成方案未执行。
- `lifecyclePassed`仅表示本机收尾；`success/externalMcpVerified`不自动认证客户端。尚未验证新的真实受管unit、真实项目公网写入/命令或外网关闭，不能用342项替代。

下一项执行单：owner明确批准一次30分钟并准备客户端→定当轮绝对截止/重新--check→核对同一active daemon/摘要/空规则及业务停止→提交新生成plan→核验实际unit属性→私人终端lb url→ChatGPT读取工程任务卡开发→原截止内收尾→独立外网关闭。没有新批准不执行--run，不能重用本轮16:38:19的历史方案。本轮私有daemon实例和linger保持，未写普通业务配置；最终配置仅原两个业务条目，旧QA条目已不存在，本轮不重建。完整证据和失败历史见PROJECT_PLAN顶部。

## C2-B1：真实工程控制器本机阶段（2026-10-22，未接公网）

本机实现独立`scripts/coding-trial.cjs`，复用选定真实工程，只生成小型私有配置/取址文件，不复制工程。CLI仅--local-check/--help，随机127.0.0.1端口，确认值为本机专用；没有Funnel/systemd调用或公网模式，不读取普通业务配置。原合成只读trial、publicReadOnly配置Schema及已有认证规则保持。

- 服务createApp新增可选codingGuard：拷贝固定id/root/token/原deadline，强制单工作区、write/commands开启、shell/desktop关闭；每次路由/工具调用拒绝不匹配的配置。AbortSignal或原截止失效后旧/新会话均被拒绝，Jobs.beforeSpawn再次检查窗口，防止异步准备后才启动过期命令。原publicGuard继续要求只读，codingGuard不能覆盖或放宽它。
- 预检仅SDK身份/工具发现与实际沙箱printf，无工程写入。控制器100ms检测配置/root归属变化，固定截止最多30分钟并预留收尾；停止请求使guard同步关闭，并终止自己的作业。SIGTERM/SIGINT/SIGUSR1分别对应stop/stop/panic；收尾核验旧/新会话404、停止作业/后端，按inode/dev及私有父目录归属删除自己临时状态，绝不删除工程。中断不能回滚已进入文件操作的写入。
- 私有固定state父目录内保留既有受限jobs归档及轮换审计，只有临时凭据目录删除；700目录/600文件。不会修改已有祖先目录模式：本板.local=700保护其下state=775的可达性，实际凭据锚点与子目录仍须700；没有私有祖先屏障、存在符号链接或不安全权限则拒绝。
- 只完成本机阶段，**不代表Funnel业务写入/命令验收或生产部署**。下一步C2-B2需补受管临时unit/固定daemon新鲜归属、Funnel仅转发该后端、原截止、自己的stop/panic/撤权/依赖异常及清理路径。本机用替身覆盖后再确认一次30分钟实网窗口；不能手工绕过或直接复用合成只读脚本。工程任务卡已选定completion构建修复与生命周期测试，摄像头/NPU冻结保持。

最终针对性10/10、全量327/327、静态检查通过；真实选定工程的CLI预检及SIGTERM收尾5/5，原文件/配置/服务实例保持。初始失败、修正与证据见PROJECT_PLAN最新段；不把loopback或替身结果当成真实公网调用。

## C1-B最终：受管合成只读实网全流程通过（2026-10-22，入口已关闭）

owner明确允许恢复并测试且可即时配合，本轮先核验/恢复同一私有身份（7.84秒，无重新登录/换身份），再使用受管临时unit执行单次15分钟上限窗口。原截止UTC01:10:34.883/北京时间09:10:34.883；08:55:45 external-ready，09:10:14.901按原截止预留20秒自动收尾，09:10:15.175关闭，09:10:15.924完成本机复核。停止原因expired，未续期、未人工提前停止；观察控制器实际14分42秒退出0。

- **受管运行证据：** 临时lb-managed-funnel-cdec3b7b-cedb-464e-9cea-1edc867d48aa.service实际BindsTo/After关联固定私有daemon，Restart=no、KillMode=control-group、UMask=0077、Nice=10和剩余绝对运行上限核验通过；启动前源码/实例/摘要新鲜一致。外层临时观察者960秒上限，无持久安装。
- **真实网页证据：** owner通过mcp-testing3实际6次调用完成connection_info、workspace_info、根目录、hello/missing/hello；全部只读权限、中文emoji、错误恢复和内容version一致。runtime/source/文件version与观察者loopback基线匹配；requestId c22b58e0-4fcf-470b-9b39-978f89601284在审计中找到read_file请求与拒绝记录。外层INVALID_ARGUMENT按客户端异常表示保存，不据此改变服务认证或领域ENOENT行为。
- **实际自然到期/收尾：** 12/12检查通过，旧/新loopback会话404，credentialRevoked/credentialFileRemoved/backendClosed/fixtureRemoved/windowClosedCleanly/lifecycleJournalComplete=true、cleanup=verified。规则、租约、临时凭据/fixture/unit、实际cgroup已核验清理。journal closed-cleanly-recorded/not-running；其deadlineReached=false反映在原截止前预留收尾，不能当作续期或失败。
- **独立外网证据：** owner已答复未连接Tailscale的独立外网无痕访问同一healthz“无法访问或不再返回健康JSON”，未为核验重开入口。本次三类证据齐全，acceptance-summary.overallPassed=true。

程序externalMcpVerified=false/success=false及子unit退出1保持原约定；外层本机生命周期通过、owner真实网页报告和独立外网关闭分别归档，不把人工结果塞回程序SDK标志。审计归属仍not-attested，requestId关联只证明与本次记录匹配；native SDK的负向写入拒绝检查、观察者3次只读基线和owner 6次网页调用分开计数。

最终仅私有daemon运行：PID4039、InvocationID c3cbd85c8dd44510bf0aeca619c0821b、boot 1ae53a3b-8c0b-4fe5-82b2-aed3adc0b72c。原节点/owner/socket/安全偏好/空规则及完整本机基线保持；业务MCP停止、6793/18793/18794关闭、QA停用、Linger=no，路由/DNS等可读取摘要保持。策略路由dump仍不支持，保留未核验。没有公开业务工程或修改其权限，没有daemon新中断、logout、生产部署或重跑317项自动化。本次临时插件地址已失效。

证据目录development-checks/c1b-928d4145-e05b-4434-a269-33c3bdbc94cb（700，文件600）：metadata.json、stdout.json、stderr.log、client-feedback.json、external-close-confirmation.json、acceptance-summary.json；恢复记录stage6c1b-20261022-recovery.json及启动前拒绝另存。报告不含mcpUrl/令牌，历史失败/准备报告不覆盖。产品代码本轮未修改，文档diff/凭据检查及最终只读状态复核通过。

下一项改为C2准备：明确真实工程、小任务和将公开的每个工作区权限，复用授权工程做读→改→沙箱运行/测试→只读Git差异；常规公开会暴露全部enabled工作区，不能自动将合成只读结论扩大至现有业务范围。B4-B无登录保活及生产长作业连续性仍单独评审，不再重复无变化的合成只读回合。下方“进行中/未公开/等待外网”为本轮历史阶段。


## C1-B实际窗口进行中（2026-10-22，客户端通过，待到期关闭）

owner明确批准恢复并测试且可即时配合后，核验原私有身份并手动恢复，7.84秒，同历史节点ID、当前boot/归属/socket、偏好/空规则和基线通过；不重新登录、不改业务/QA/网络/linger。受管只读窗口原截止UTC01:10:34.883/北京时间09:10:34.883，08:55:45 external-ready，预计09:10:14自然收尾。临时unit lb-managed-funnel-cdec3b7b-cedb-464e-9cea-1edc867d48aa.service的停止依赖、运行上限及安全属性实际核验通过；daemon PID4039/InvocationID c3cbd85c8dd44510bf0aeca619c0821b不进行新的中断。

owner反馈mcp-testing3实际6次只读调用通过；runtimeInstanceId 1b5bf0ed-26d4-4c8b-9eae-d8877baab2af、sourceId sha256:82483f9ddf737119a99d091fc2eb654b00097194bbc5debbd907d2aa1fe05338、hello版本sha256:cd812e1d816c9fbabdafdf335c0c12c9579b05ed4d3550c3ac2e38b4fe358322与本机基线一致。权限全只读、目录两文件、中文emoji/内容版本一致，missing仅一次返回ENOENT，requestId c22b58e0-4fcf-470b-9b39-978f89601284，之后读取恢复；外层INVALID_ARGUMENT记录为客户端可见异常表示，不据此改写服务协议或削弱校验。

反馈存为私有client-feedback.json，与程序externalMcpVerified=false分开；程序不自动认证人工结果。等待原deadline自然收尾、审计关联和独立外网关闭确认，当前不能宣布整体通过。私有证据目录development-checks/c1b-928d4145-e05b-4434-a269-33c3bdbc94cb，完整实际记录待收尾后补入；下方未公开为此前准备阶段。


## C1-A：受管身份公网验收本机准备（2026-10-21，未开公网）

已有原身份和Funnel试验数据通路可复用；本轮不为它新建daemon/账户/系统服务。补齐受管试验的临时unit方案和外层绝对截止后，旧Stage6控制器不直接作为新受管窗口启动器：它缺少此次固定daemon依赖方案，须新鲜预检和核对原截止，不运行其恢复daemon路径。

### 实现与本机复用

`scripts/managed-funnel-check.cjs`只提供--check/--help，组合managed-dependency检查与原checkTrial：当前daemon属于固定受管unit/进程/socket、owner匹配、同节点在线/安全偏好/空规则、原业务inactive与6793/18793/18794关闭；二次基线一致后生成临时unit命令数组，记录reviewDigest、源码和预检实例。它不会执行systemd-run、创建规则/租约/试验目录或授予公开权限。原MCP/daemon配置与权限不改。

```bash
LB_TAILSCALE="$HOME/.local/opt/tailscale-1.104.1/tailscale" \
LB_TAILSCALE_SOCKET="$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock" \
node scripts/managed-funnel-check.cjs --check \
  --origin https://localbridge-rk3588-lab.tail71b277.ts.net --minutes 15
```

可选--minutes为8/15/30，默认15仅为准备方案，旧trial默认8保持；可传--until规范UTC时间绑定已批准截止。计划剩余超过60秒且不超过所选上限，RuntimeMaxSec取剩余整秒，防止0被解释为无限。生成唯一lb-managed-funnel-UUID.service，BindsTo/After固定localbridge-tailscaled.service，Restart=no、KillMode=control-group、TimeoutStopSec=15、UMask=0077、Nice=10，TLS验证强制开启。代理从既有用户manager环境继承，不把代理URL/凭据复制进argv。

现有trial CLI新增可选--until ISO，内部workspace.expiresAt、计时器、取址/阶段记录均采用原绝对截止；所选模式上限不变，过期时间在准备前拒绝。保留预留收尾、合成只读、loopback SDK先通过才发布、workspace撤销/归属安全错误即关、前台Funnel/自己的凭据撤销和清理。Board HTTPS故障仍只作外网模式诊断，不能自动认证客户端成功。

**边界：** 生成的plan不是执行器，reviewDigest也不是自动授权。执行前由新窗口控制器重新核对快照/源码、相同daemon实例和原截止，禁止并行服务/规则管理。BindsTo包含依赖启动语义，因此只有daemon已active且新鲜归属核验通过时才能提交该方案；若它已停或变实例，拒绝提交，不通过提交依赖单元恢复它。时间过期重新生成方案仍须对应有效的新窗口授权，不能自动续期。生成方案后尚未真实启动受管公网unit，本轮不宣称依赖下的实网到期/断连已通过。

### C1-B拟议下一次窗口（未获本轮公开授权）

1. 明确新的15分钟单次公开范围，owner保持供电/在线/至少一个cat登录并准备网页客户端；只复用当前私有daemon，不中断它。Linger、原两个业务工作区及停用QA保持。无准备/授权不启动。
2. 原截止在批准窗口开始时确定。新鲜运行--check --minutes 15 --until ISO，核对ready/候选实例/源码和方案依赖，原MCP与18794须关闭。启动前再次校验同一实例和快照，并避免并行管理；来源或归属漂移即停止。
3. 只在授权后通过参数数组执行plan.command/args，不经shell字符串拼接，保存自己unit的MainPID/InvocationID/ControlGroup及实际BindsTo/After/RuntimeMaxUSec/Restart/KillMode。若属性不符，不发布或立即撤销自己的试验。不调用旧控制器的daemon恢复逻辑。
4. 等待external-ready后在私人终端读取该事件给出的**本次确切600取址文件**中的mcpUrl，再粘贴到网页自定义MCP。不用浏览器直接打开MCP地址来验收，不猜文件名或通配符取历史token，不向对话/Git/日志输出地址。healthz只能证明HTTP可达。
5. 客户端按下方提示词做少量只读调用。证据必须对应本次插件/runtime/source；外网模式的success=false/externalMcpVerified=false始终不能由人工反馈改写为自动SDK通过。子进程退出码1可能仅因外部结果未认证，必须读取最终生命周期字段、客户端结果和收尾证据，不能只看退出码。
6. 默认让原截止自然收尾，若有安全错误或owner要求提前结束，核对unit归属后只给自己的主进程SIGTERM（本次停止）或SIGUSR1（本次panic），不调用全局Funnel reset、不停止daemon或其他服务。凭据先撤销、旧/新会话404、本机后端/端口关闭、自己规则/租约/取址文件/fixture清理，并从真实挂载层级核验临时控制组；结果不确定就记失败/保留归属证据，不盲删。
7. 归档最终报告和原截止/实例，确认原daemon/业务/QA/网络/linger保持；owner用独立外网无痕确认同一healthz不再返回健康JSON。独立外网关闭尚未补齐则不宣布整体通过。B4-B真正logout、业务drop-in/公开、C2 coding仍各自独立。

### 供ChatGPT网页Chat/Arena Agent复用的本轮提示词

> 仅使用我指定的这一个LocalBridge MCP连接，先实际调用connection_info与workspace_info。工作区应为Synthetic managed Funnel acceptance，write/commands/shell/desktop全部false，commandMode=disabled，hostShellAllowed=false；有任何不符就停止并报告，禁止切换插件。记录本次runtimeInstanceId、sourceId及实际版本（sourceId是源码快照，不是Git SHA）。依次列根目录、读取hello.txt、读取不存在的missing.txt一次、再次读取hello.txt，比较内容和version，并核对中文及emoji。只读ENOENT是预期场景，记录实际可见的领域码、上层码、requestId及恢复结果；没有返回的字段写不可见，不猜测或反复重试取字段。禁止写入、命令、Git、其他路径或连接。结束后报告每项实际结果、未完成步骤和不含令牌的错误信息，停止插件调用，等待本机控制器按原期限收尾；不要主动重启/停止服务，不展示完整连接地址或令牌。

首次添加失败时先保存原始无令牌错误，确认用的是本次新完整地址；单次有界重试不改变原截止，不切换历史插件。仅板端回访失败不能替代外部客户端结果；客户端正常调用未返回requestId时如实记录不可见。

### 本轮证据与未验证

首次全量为316/317，既有6秒自然到期测试在loopback首次initialize前已经到期并按规则清理，未生成取址文件，不能记通过。该测试预算涵盖真实源码扫描/启动，在本机竞争负载下不足。仅将本机用例窗口调为16秒，保留自然到期、取址删除、后端/fixture清理全部断言，并增加所有阶段deadline相同的断言；新外层截止用例也留足预检预算、继续验证早于名义窗口自然结束。生产8/15/30分钟上限、认证/权限及计时逻辑未因此修改。初始失败日志原样保留，最终结果另记。

最终验证：针对性43/43通过（104.69秒）；`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`全量317/317通过（253.52秒，失败/跳过0）；`npm run check`、`git diff --check`通过。首次316/317失败及修正前后的日志分开保留，不覆盖首轮失败。前后两次真实只读受管预检均ready、reviewDigest和daemon实例一致，changesApplied=false/authorizationGranted=false；没有执行生成的启动方案。本机预检证据development-checks/stage6c1a-managed-review{,-final}.json为600，含待审查参数，不含MCP token；当前真实daemon/owner未变，无真实systemd受管公网unit启动或实网MCP调用。测试用Funnel/CLI替身，loopback是真实协议。策略路由dump仍无法核验。最终针对性/全量/静态日志为development-checks/stage6c1a-{target,full,check}-final.log；首轮日志保持原名，不与最终结果混淆。完整优先级见PROJECT_PLAN顶部。


## B4-A只读登录/服务清点与B4-B评审单（2026-10-21，未启用linger）

本轮无服务/系统/网络变更。实机systemd245，cat的Linger=no，logind D-Bus返回UserStopDelayUSec=10000000、KillUserProcesses=false；同时存在gdm-autologin/X11及sshd/tty两个active会话。enabled用户unit 10项、enabled-runtime 0项，当前运行service 39项、已加载timer 0项。音频/索引/path/密钥代理等与LocalBridge共用用户管理器，default.target直接Wants音频service和ubuntu-report.path；各unit仍受自己的依赖/条件约束。daemon/MCP为static、无drop-in及WantedBy/RequiredBy，当前只保留daemon PID17905运行，业务/QA和公网保持原关闭状态。

[systemd v245 loginctl](https://raw.githubusercontent.com/systemd/systemd/v245/man/loginctl.xml)说明linger让用户管理器在启动时创建并在退出登录后保留；[v245 logind.conf](https://raw.githubusercontent.com/systemd/systemd/v245/man/logind.conf.xml)区分会话进程回收与user@服务生命周期、说明最后退出的延迟。实机有效延迟10秒不代表可靠保活时长，KillUserProcesses=false也不能证明用户unit不会被停止。此次只核查预期与快照，没有主动退出最后登录。

### 方案选择（长期需求尚待owner选择）

| 方案 | 适用条件与代价 | 当前是否执行 |
|---|---|---|
| 保持Linger=no、保留至少一个cat登录 | 可准备和执行有截止的C1测试，保持供电/在线及登录；桌面登录存在时退出一条SSH仍非最后退出。未提供真正无登录保活保证。 | 状态保持；作为C1设计的前置建议，不当作owner已作长期选择。 |
| 批准后启用cat linger | 允许用户管理器跨全部logout保留，并可能改变其他enabled/激活用户单元的存活机会；原static手动LocalBridge unit和公开绝对截止保持。 | 未执行，B4-B另行明确范围。 |
| 迁到系统级/root服务 | 会改变权限、安装与恢复边界，当前没有必要为本轮引入。 | 不实施。 |

### B4-B未来本机验收单（需单独明确，最多10分钟）

1. **前提与观察者：** owner确实需要无登录运行，安排无桌面/SSH任务的维护时段，确认愿意退出cat全部会话。先具备一个cat的session/user@管理器之外的已授权管理员观察通道；若只有当前cat的Codex/SSH，停止在准备阶段。观察者不得通过cat SSH检查而不断新建被测会话。任何新增临时管理员观察unit也需纳入具体确认，不创建账号、不安装持久系统服务。
2. **新鲜基线：** 只读核验daemon进程/owner/私有socket、同节点/安全偏好/空规则，业务服务停止、工作区/两个unit/linger/网络可见基线及enabled服务清单。记录观察者绝对截止和可用回退路径，不启动MCP或Funnel。原值必须确认no，不能覆盖他人已经作出的设置。
3. **唯一配置变更：** 在该次明确批准后才将cat linger设为yes；核对实际值和原服务策略保持，不enable服务、不改Restart/公开期限、不变更logind.conf或GDM。启用失败即收尾，不循环改设置。
4. **真正logout：** 由owner正常退出cat的SSH和GNOME会话；不能由Agent kill/terminate-user、重启GDM或设备断电。观察者从系统logind读取cat Sessions，必须连续为空；观察至少超过实查10秒延迟加20秒余量，并多次记录user@1000 active和同一daemon PID/boot/ticks/InvocationID、owner/socket及空规则。若gdm自动重新登录/其他cat会话出现，记录未验证，不通过关闭自动登录强行制造条件。
5. **恢复登录与结论：** 在原绝对截止内恢复cat正常登录，检查同节点/归属/空规则、原配置/权限/unit/可读取网络一致；不启动公网或重新提交作业。是否保留yes必须包含在原确认中，不能以验收成功替代长期决策。任何信息未知、进程已换实例或Sessions非空，都不能宣布同一实例无登录保活通过。
6. **回退与证据：** 失败或owner选择回退时，先恢复cat登录和可用控制通道；有本次设置归属及原no基线才恢复no，避免从无会话状态直接关闭唯一控制通路。不自动stop其他用户服务、不删身份或未知文件、不调用全局reset。若新增自己的临时观测资源，仅按归属核验后回收。观察通道不可用时停止依赖它的logout步骤；不能把运行于被测cat管理器内的timer当作唯一回退保障。回退失败明确记录待人工处理，不能把测试窗口无限续期。

无登录存活、设备重启恢复、命令/worker跨MCP重启、固定域名/公开期限分别验收；本轮不做这些实际变更。当前无公网入口，B4-B也保持仅本机，不需要外网配合。

### 本轮证据及下一步

私有600快照`development-checks/stage6b4a-readonly-inventory.json`保存实际会话、enabled/运行单元、有效logind值、前后daemon标记和基线不变结果；不含ExecStart/环境/凭据正文或远端IP。service/PID/源码/配置/manager环境/可读取路由/DNS/owner前后一致，策略路由dump仍未核验。本轮未改实现、没有重跑306项或真实启停；只读核查和diff检查通过。

下一步C1-A先复核/完善现有受管合成只读验收的本机预检与启动/原截止/收尾路径，并给出可审查窗口命令和提示词，不自动公开。设计以保持登录为前置，长期保活选择待owner决定；B4-B可按需求另行批准，不阻塞无系统变更的本机准备。新的C1-B公网窗口、业务drop-in、真实项目公开分别确认。完整优先级见PROJECT_PLAN顶部。


## Stage6-B3-B补丁后的真实复验通过（2026-10-21 15:14，无公网）

本轮新的最多10分钟本机维护窗口：15:14:06–15:24:06，实际15:14:22完成，15.65秒，控制器unit退出0并回收。复用当前受管daemon和私有身份，重新预检绑定当前源码/实例/配置摘要，仅停止、启动真实daemon各一次。没有恢复旧boot身份的额外启动，也没有开公网、安装业务drop-in或改业务/QA/网络/linger。

真实systemd+私有daemon+loopback MCP/SDK共13项通过。基线只读权限/中文/source检查通过；停止真实daemon使临时MCP随停、端口关闭、实际挂载层级子控制组清空；同身份daemon恢复后MCP仍停止，随后显式启动MCP复读通过。前后MCP runtime不同、source及文件版本内容一致。恢复只读就绪检查6次后成功，stopAttempts=1/startAttempts=1/restored=true、parentState=verified-active；没有再次启动或循环重启daemon。

同节点ID、源码/配置/unit/manager环境/可读取网络基线保持，owner已绑定新daemon实例刷新；临时MCP/控制器unit/配置token/fixture与维护锁清理全部确认。最终PID17905、InvocationID=`cf109110460a44fc911d72c052693799`，业务MCP停止、6793/18793/18794关闭、QA停用、Linger=no、无Serve/Funnel规则。策略路由dump仍不支持，继续未核验；可读取摘要不能代替该项。

私有600报告`development-checks/stage6b3b-r2-real-local.json`记录原截止、前后实例/摘要、SDK快照、13项检查、就绪次数、收尾和最终同节点/不变量保持。旧首轮失败报告原样保留，不能覆盖。本轮未改实现，不重复上一轮306/306和43/43自动化；本轮真实13项与服务/端口/锁/配置核查、diff检查通过。无真实公网、网页客户端、logout、长作业保活或业务coding验证，不把本机端到端结论扩大。

下一步优先B4-A只读清点用户服务/登录，评审最后登录退出后的需求与影响，可明确选择暂保持登录且Linger=no；随后另行确认C1受管合成只读公网窗口。linger实际修改/退出全部登录、业务drop-in及真实工程公开分别确认，不自动接续部署。详细任务与限制见PROJECT_PLAN顶部。


## Stage6-B3-B首次真实本机维护（2026-10-21，失败保留，daemon恢复已核验）

本轮“执行下一步”按上一轮限定范围执行，无公网。北京时间14:59:48开始，原绝对截止15:09:48；实际主流程9.33秒。核验旧boot记录、无其他daemon/监听、私有state/socket及原unit模板一致后，只删除核验过的旧socket，启动原私有身份并刷新owner。新鲜预检通过后，用临时loopback合成只读MCP绑定真实daemon，真实停止/启动各一次。

真实SDK基线、中文/权限检查通过；停止真实daemon后临时MCP停止、端口关闭、实际挂载层级子控制组清空，共7个已完成检查。恢复daemon后验收器报告`DEPENDENCY_MANAGED_RECOVERY_UNVERIFIED`，startAttempts=1/stopAttempts=1，owner未自动刷新，完整复读后半程未执行。临时unit/fixture/凭据清理已确认，不能将cleanup成功视为恢复通过。

稍后只读owner检查确认同一节点在线、安全偏好与空规则均通过。15:00:56在原期限内绑定新鲜owner摘要/InvocationID刷新记录；没有再启停daemon。最终PID10905/InvocationID=`be1e9e75e01649c4874c4dbce2222a99`，同节点ID、owner/socket和完整预检通过，原配置/unit/可读取路由/DNS摘要保持，业务MCP/端口关闭、Linger=no、QA停用。策略路由dump仍不支持，继续保留未核验。

### 确认的代码缺口与修复

systemd active和Unix socket就绪并不保证Tailscale已完成后台上线；原维护器只检查一次，未等待节点就绪。事后状态符合该竞态，但首次owner错误码被泛化，不能把具体首次失败条件追溯为已证实。此次补充：只对`OWNER_NODE_UNVERIFIED`做有界只读轮询（单调预算15秒、最多16次，间隔1秒，查询仍受原有超时及维护绝对截止限制）；每轮核验同一unit/PID/InvocationID，其他安全异常立即失败。不会增加启动次数、延长维护窗口、自动公开或放宽身份/权限。报告新增`ownerReadiness.attempts/lastCode`，共享验收器保留原步骤`failureCode`。

新增6项自动化回归，覆盖延迟就绪、终端安全错误不重试、固定等待预算、原绝对/单调期限、实例替换、收尾覆盖首错。结果以PROJECT_PLAN最新节和本节末尾为准。本轮未再次调用真实维护--run，补丁尚无真实daemon复验；下一次中断须新的明确最多10分钟窗口，不复用本次额度，也不直接进入公网。

证据目录`~/.local/state/localbridge-linux/development-checks/`：`stage6b3b-real-local.json`保留原失败；`stage6b3b-postfailure-owner-review.json`、`stage6b3b-recovery-verification.json`、`stage6b3b-final-state.json`分别为事后只读、原窗口内owner交接和最终状态。临时控制器unit有600秒上限、控制组回收、Restart=no，已退出回收；报告不含令牌/完整MCP地址。维护与只读核验之外，原daemon/业务服务文件、身份文件路径、网络、linger及权限未改。

验证完成：针对性43/43通过（6.17秒）；`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`全量306/306通过（173.64秒，失败/跳过0）；`npm run check`及`git diff --check`通过。修复后的真实daemon整轮复验未执行；本轮真实维护仍为失败记录，事后恢复核验通过。


## Stage6-B3-A：真实daemon维护验收器本机开发完成（2026-10-21，未执行真实中断）

新增`scripts/managed-dependency-check.cjs`及对应回归；复用`dependency-check.cjs`的临时只读fixture、SDK/文件检查和真实挂载层级cgroup检查，通过显式生命周期回调接入固定真实unit。默认合成CLI确认值不变，不会因新增模式转向真实daemon。`daemon-owner-check.cjs`新增默认无操作的提交前回调，让维护截止后不能写入新owner记录，原接口保持兼容。package静态检查已纳入新入口。

### 已实现的边界和输出

- `--check`只读，预检固定unit策略/内容、当前进程/归属、私有socket、同节点/偏好/空规则、业务MCP停止与6793/18793/18794关闭；绑定配置/unit/源码摘要、二进制标记、manager环境及可读取网络基线。未知状态拒绝。
- `--run`另需专用确认值、`--expect-review`当次摘要及`--until`规范UTC绝对时间；最初剩余超过90秒、不超过10分钟，恢复前至少45秒；单调时钟预算防止系统时间回退延长窗口。实际停止/启动各最多一次。
- 独占600维护锁防止本验收器并发；锁被替换则保留并报错。该锁不约束其他Funnel发布器，维护前必须确认无并发管理活动。原业务配置、QA权限、原服务文件及linger不改。
- 恢复需同一身份、受管socket、同节点/偏好/空规则和未漂移输入，owner刷新前再次检查期限。恢复daemon后临时MCP仍停止；显式启动才复读，前后runtime应不同，source/文件版本内容相同。
- `managedDaemon`恢复状态与`cleanupVerified`/`fixtureRemoved`分开；恢复不确定整体失败，不把临时目录清理成功当成daemon恢复。`productionUnitsChanged=false`仅表示unit文件未改，不表示无运行期中断。错误后最多执行原窗口内一次同unit恢复，不循环启动；过期/身份漂移可能保留停止状态供人工处理。

具体只读命令及未来维护参数见[服务文档](BRIDGE_SERVICE.md)新增章节；操作前必须另行取得B3-B维护确认，文档中的接口不是授权。强杀/断电不能保证finally收尾；旧锁/残留只在归属核实后处理，不自动回收未知对象。

### 本轮设备状态与证据范围

早先active实例的真实只读预检曾通过，返回`DEPENDENCY_MANAGED_REVIEW_READY`，但之后源码变化且设备重启，旧摘要已经失效。续接实查boot为`ae135116-150b-4671-b9bc-81dc5a091559`，真实daemon和业务MCP均inactive/MainPID0，6793/18793/18794无监听、Linger=no。当前真实`--check`按预期返回`ready=false`、`changesApplied=false`、`authorizationGranted=false`、`DEPENDENCY_MANAGED_POLICY_UNVERIFIED`。没有启动daemon、刷新owner、删除旧socket或创建真实维护锁。不能把历史active基线写成当前状态。

验证：`nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`全量300/300通过（235.60秒，失败/跳过0）；针对性`test/managed-dependency-check.test.cjs test/dependency-check.test.cjs test/daemon-owner-check.test.cjs`37/37通过（7.63秒）。`npm run check`与`git diff --check`通过。全量运行期间仅改文档和一处注释，行为代码未再变更。默认合成脚本另以真实临时systemd+loopback SDK复验11项通过，自己的fixture和凭据清理已核验，真实daemon/业务MCP保持停止；当前真实只读预检拒绝已记录，不算真实维护通过。

新维护模式的stop/start、恢复与错误路径使用替身；协议集成运行真实loopback MCP但systemd/daemon生命周期仍为模型。默认合成脚本的真实systemd验收另行计数；真实daemon中断、logout和公网均未执行。当前内核策略路由dump不支持，保留无法核验，不以摘要代替该项证明。

私有持久证据位于`~/.local/state/localbridge-linux/development-checks/`（目录700、文件600）：`stage6b3a-target.log`、`stage6b3a-full.log`、`stage6b3a-check.log`、`stage6b3a-current-review.json`及`stage6b3a-synthetic-real-local-final.json`。第一次合成复验的封装器误将配置基线指向不存在的config.json，不能用那次空摘要证明工作区配置不变；已修正为实际workspaces.json并补做最终11项验收，以final证据为准。历史预检摘要不作为当前执行参数。

### 下一步：单独确认B3-B维护窗口

由于设备已经重启，B3-B确认范围须先加入核验/恢复同一私有身份、必要的旧socket处理和owner交接，再重新只读预检取摘要；不能复用此前B1单次授权或历史摘要。确认最多10分钟、无重要私有任务，范围仅真实daemon一次停止/同身份恢复、临时loopback只读MCP及收尾；不安装业务drop-in、不启用linger、不公开、不改网络或业务/QA。若恢复需要重新登录/身份改变或前置核查失败，停止并保留证据。

通过后再评审B4退出登录策略（可选择暂保持登录、Linger=no），随后C1有界受管合成公网与C2选定真实项目小型coding任务。TF-14及生产worker另行追踪，不在本轮扩大范围。


## 下一阶段计划：Stage6-B3真实daemon依赖维护（2026-10-21，仅规划）

B1证明当前私有daemon可受管启动并刷新归属；B2证明临时systemd关系与loopback MCP的组合行为。剩余的直接缺口是：**实际daemon停下时，依赖它的临时MCP是否退出；原身份恢复后是否仍不自动公开，且能在刷新归属后显式恢复只读任务。** 不直接跳到生产drop-in或开启新公网。本次仅编写计划，不执行维护。

### B3-A：先准备可评审的本机实现

1. 复用dependency-check现有合成只读fixture、SDK读取、挂载层级/cgroup检查和归属保护。新增独立的受管维护入口/确认值，默认--run仍只控制合成依赖；拒绝任意unit名、任意配置/公网地址作为操作目标，固定localbridge-tailscaled.service。
2. 预检当前boot、unit FragmentPath/内容摘要、MainPID/InvocationID、进程启动标记/精确argv/cgroup/实际socket持有者，原state/owner权限、同节点/偏好/空规则，无租约或未知进程。业务MCP必须已停止且无重要任务，原业务/QA及unit/网络可见状态保存为摘要。
3. 准备一次性的绝对维护截止与有界步骤，重试不刷新期限。日志/报告保存在私有持久目录，不记录token、身份文件内容或任意命令输出。变更归属、未知unit状态、目录替换或无法核实清理时明确失败，不猜测成功、不杀历史PID。
4. 隔离测试至少覆盖：未确认不产生启停、默认合成模式不变、固定目标/快照过期拒绝、业务活跃拒绝、同boot/PID复用及旧boot、恢复后owner刷新失败、规则/偏好漂移、依赖unit被替换、失败收尾与期限耗尽。此阶段不调用真实daemon的stop/start，不创建公网入口。

交付为新增维护模式及相关回归、具体命令/输出契约/收尾设计和文档。实现完成后，重新核对当时设备状态，向owner提交B3-B范围；本段不充当执行授权。

### B3-B：拟议真实本机维护验收（需另行明确确认，最多10分钟）

- **开始条件：** 当前专用daemon归属可验证、同节点Running/Online、规则空，业务MCP不活跃，owner确认这段时间没有依赖私有daemon的重要任务。独立UUID临时只读MCP仅绑定loopback，使用BindsTo+After关联真实daemon；不安装/改写业务localbridge.service及其drop-in。
- **基线：** 读取合成文件并保存runtime/source/version，确认write/commands/shell/desktop关闭。记录真实daemon及临时MCP的unit身份、原owner摘要、维护绝对截止。
- **一次中断：** 新鲜归属核验后只停止明确批准的真实daemon一次。验证其退出、临时MCP跟随停止、原loopback端口关闭，以及真实挂载层级/子控制组清空。不操作网络服务、SSH或设备电源。
- **恢复：** 只启动同一daemon unit一次，复用原state/身份。ExecStartPost完成私有socket检查后验证同节点/偏好/空规则，刷新本次新实例owner。需要登录、变更身份或发现未知规则时停止流程，不自行修复或更换节点。
- **保持关闭：** 确认daemon恢复后临时MCP仍停止，无新Funnel规则；然后仅显式启动临时MCP，以新SDK会话复读同一文件。MCP新runtime应变化，source及file version/内容应保持。
- **收尾：** 停止并核验本次临时MCP，清除自己的配置/token/目录。成功后仅保留真实私有daemon运行，业务/QA/原MCP unit/linger/网络可见状态保持。策略路由dump仍不支持时继续明确标记，不能充作内容未变的证明。

**通过标准：** 上述基线、中断、跟随停止、恢复不自动启动、owner刷新、显式复读和收尾全部有证据。这个结果仍不证明公网连接、退出登录或生产命令跨重启保活。

**失败标准与处置：** 任一步未确认就不继续公开或推进下一阶段，保留脱敏证据及“daemon当前运行/停止/未知”状态。真实daemon中断后的恢复只能是事先批准的同一unit/身份、有界的一次恢复，不循环重启，不自动启用Restart=always或无限公开。若恢复或权限核验失败，关闭自己临时MCP，保持公网关闭，不删除身份、不猜测清理完成；后续人工处理。启动前需把这一失败结果与恢复边界纳入维护确认。

### 后续门槛与优先级

B3通过后再评审B4：退出最后登录是否必须存活、是否接受linger对所有用户unit的影响、独立观察与回退。确实没有登录会话而daemon仍活跃才是证据；不能以“退出一个终端但桌面仍在”替代。继续保持无Install/无开机公开，启用linger也不意味着自动公开。

若owner暂不要求最后登录退出后存活，可明确接受维护期间保持登录、Linger继续no，并将logout验收保留为未完成；不应为了这一可选能力阻塞C1/C2。随后C1使用独立批准的有期限合成只读公网窗口补受管生命周期证据，再进入C2：owner选择真实项目及明确公开范围，复用已有工作区，以小任务验证文件修改/沙箱运行/测试/只读Git和对话接续。常规服务会公开全部enabled工作区，必须逐个核对，不能默认只公开当前测试目录；不新增“每任务复制工程”要求。真实业务写入、宿主Shell、服务重启及Git提交/推送分别按已有授权边界执行，不由只读通过自动扩大。

TF-14及生产worker/长任务跨重启另行追踪；不为无法复现的网络猜测改认证/TLS，也不把它们混入本次daemon依赖维护。仅文档规划，未重复跑280项测试，未实施新的系统/服务/公网操作。

## Stage6-B2：合成依赖停止与恢复的真实本机验收（2026-10-21，无公网）

按下一项本机任务实施。新增scripts/dependency-check.cjs及test/fixtures/dependency-service.cjs，前者显式确认后仅创建独立UUID的lb-dependency-/lb-mcp-临时用户unit；前者依赖进程无网络，后者运行真实runBridge(tunnel=false)、随机loopback端口、单一合成只读工作区/临时token。只读校验现有业务依赖模板严格包含BindsTo/After/Restart=no，映射至自己的依赖名；拒绝未知、重复或额外启动/Install指令，不加载或修改原业务drop-in。

### 真实本机systemd/SDK结果

实际运行exit0、11项检查通过，报告LOCAL_DEPENDENCY_CHECK_PASSED：

1. 真实SDK initialize后读取connection_info/workspace_info/hello.txt；仅合成工作区，write/commands/shell/desktop=false，命令模式disabled、中文emoji内容正确。
2. 本机停止自己已核对MainPID/InvocationID的合成依赖。systemd的BindsTo+After使MCP子unit退出，原端口关闭；检查实际cgroup挂载层级和子控制组无进程。
3. 重新启动合成依赖，观测一个额外调度窗口后MCP仍inactive/原端口关闭。没有反向启动关系，Restart=no；该结果是有限测试场景，不承诺所有并发故障序列都已覆盖。
4. 本机明确启动自己的MCP unit，SDK再次读取成功，runtimeInstanceId不同，文件version/内容一致。没有使用真实Funnel或调用宿主项目命令。
5. 收尾停止并核验自己的全部临时unit、组与端口，配置/临时token/合成目录移除。每个unit额外RuntimeMaxSec=120、TimeoutStopSec=10、KillMode=control-group/Restart=no；控制器异常时不得把未知unit状态当inactive，归属变化则拒绝停止并报告清理未确认。

外层真实前后快照确认：实际localbridge-tailscaled.service仍为同一MainPID/InvocationID，业务配置（含QA）、原MCP/daemon unit摘要及Linger均一致。没有停止真实daemon、安装持久测试unit、改业务drop-in、公开MCP或启用linger。私有持久证据development-checks/stage6b2-real-local.json及最终stage6b2-real-local-final.json（600），包含原基线前后与11项检查、cleanupVerified/fixtureRemoved=true，不含token。

### cgroup证据修正

板上/proc/self/cgroup显示混合层级，cgroup2/systemd挂载通常在/sys/fs/cgroup/unified及/sys/fs/cgroup/systemd。此前私有操作脚本直接查/sys/fs/cgroup/<ControlGroup>，可能因位置不对而看到“目录不存在”；该单项不能独立证明历史子进程已清空，不能回填成正确层级实测。原历史unit inactive/MainPID0、端口/凭据/规则和外网关闭证据各自保留。

本轮新增解析/proc/self/mountinfo中的真实cgroup2与name=systemd挂载及mount-root映射，并逐一递归检查子组。只有已识别、仍挂载的层级中unit目录消失才判移除；未知挂载、读取异常或超过有界目录数均拒绝认证清空。新增hybrid/子树/未知层级固定回归，并已在实际临时unit停止后核验该逻辑。

### 截止时间证据单独计数

新增test/funnel.test.cjs回归，两个runBridge实例使用同一配置和原绝对publicUntil：首次显式stop后再启动，截止字段仍相同；原时间到期后真实loopback后端关闭、替身规则撤销，旧期限再次启动返回PUBLIC_DEADLINE_EXPIRED。Funnel API/子进程及公开路径预检沿用该文件既有替身，**不是本轮公网试验，也不是systemd下实际公开到期测试**。第一轮真实公网自然到期与CLI恢复的历史结果保持，但不能与这次本机依赖验收混为同一条端到端证据。

### 测试及复用

完整回归**280/280通过（211.73秒，失败/跳过0）**，包含前轮末次previous-boot PID修复。之后仅增强验收器的两项失败收尾：未知manager状态不当作inactive、被替换的fixture目录不删除，并补固定回归。最终针对性**25/25通过（9.06秒）**、静态/diff通过，最终代码的真实本机11项复验再次通过；未重复收尾增强后的整套套件。当前新增六项dependency测试和一项控制器重启/到期测试，不能把未跑的新增全量计为已通过。

最终持久日志stage6b2-full.log、stage6b2-target-final.log、stage6b2-static.log；最终实测与基线证据stage6b2-real-local-final.json，原首次通过的stage6b2-real-local.json保留。最终再核查真实daemon规则为空，业务/QA/unit/daemon实例及linger仍一致。新增加的收尾替换场景是隔离故障注入，不冒充真实manager故障。

```bash
nice -n 10 node --test --test-concurrency=1 test/dependency-check.test.cjs test/funnel.test.cjs
npm run check
git diff --check
```

真实本机验收由已授权的本机维护者按需手动运行，不放入默认自动化套件，避免日常测试无意创建用户unit：

```bash
LOCALBRIDGE_DEPENDENCY_ACK=I_APPROVE_LOCAL_SYNTHETIC_DEPENDENCY_CHECK node scripts/dependency-check.cjs --run
```

该命令只做合成临时单元测试，不授予实际daemon停止/业务配置/公网权限；默认--help或缺少确认不启动单元。结果元数据标记deadlineEvidence为separate-controller-regression-test，不以局部本机成功宣称全部公开生命周期通过。后续实际daemon依赖、logout/linger、受管公网和生产切换仍分别评审。

## Stage6-B1真实结果：私有daemon受管交接通过（2026-10-21 08:49，无公网）

owner明确允许“仅本机受管交接”，08:47:19开始原最多10分钟维护授权。第一次08:48:47预检发现内核`ip rule show`/JSON dump返回Operation not supported，在保存基线、删socket、安装unit前停止，没有交接变更。定位后保留该项无法核验，在同一原窗口继续，没有扩大公开或续期。

第二次08:49:24.892开始、08:49:36.948结束，**12.06秒，真实本机交接通过**。旧boot/无daemon/无监听及私有路径归属复核后，只删除这次确认的残留socket；仅安装600权限localbridge-tailscaled.service并daemon-reload/手动start。不安装MCP依赖drop-in、不enable、不启用linger、不启动MCP/Funnel、不重新登录、不改网络配置或业务/QA。

| 验收项 | 实际结果 |
|---|---|
| unit归属/状态 | active/running，MainPID9596，InvocationID=1b7e7391cc6f4bafa403c82eccff5754，FragmentPath为新安装的本用户unit。 |
| 运行边界 | Restart=no，KillMode=control-group，NoNewPrivileges=yes，TimeoutStartSec=20/Stop=15，UnitFileState=static，无Install。 |
| ExecStartPost | 真实journal中的helper结果ready=true、changesApplied=true、code=SOCKET_PRIVATE_READY；表明核验后完成socket600收紧，不是仅模板解析。 |
| 身份/节点/偏好 | 原state路径/私有身份复用，无up/login；Running/Online、原DNSName匹配，DNS接管/RouteAll/SSH/出口/广播路由均未启用。 |
| 归属记录 | --check通过，绑定本次owner摘要/Invocation后--refresh成功；四字段/600权限兼容、reservationReleased=true，原funnel-trial-check再次通过。 |
| 规则及本机后端 | Serve/Funnel规则为空，无遗留租约/临时owner文件；6793/18793/18794未监听，原业务MCP inactive。没有公网MCP调用或Funnel发布。 |
| 保持项 | 原workspace配置（含业务/QA权限）及原MCP unit摘要不变，可读取的route/resolv基线一致，Linger仍no。 |
| 限制 | 内核策略路由规则dump不支持，policyRulesVerified=false；不将“查询仍不支持”当作规则内容一致的证明。未执行网络配置命令，其余可见状态独立核验。 |

成功后按授权**仅保留私有daemon运行及其手动unit**，身份不删除。当前有持久unit文件但无开机启用、无linger，不能据此承诺最后登录退出后的存活。MCP停止/到期与私有daemon生命周期继续分开；也没有安装依赖drop-in来宣称实际MCP跟随停止已经验收。

私有证据：`~/.local/state/localbridge-linux/tailscale-lab/handover-824adcc1-464f-4615-bb2c-e7be9483a837/`，包含before/after、previous-owner、unit-started、owner-review/refreshed、final-readonly-review及result JSON（目录700、文件600）。首次环境预检失败独立保留在handover-2dc430b9-165b-4f4f-b3e9-fdf63a37ec56，不覆盖或伪装成功。私有执行脚本stage6b1-handover.py仅适用于本次原截止/原归属，不可作为后续通用安装器重跑。

本轮自动化分层：持久日志全量274/274（215.07秒）；随后末次previous-boot PID边界修复的最终owner/socket19/19（2.43秒）；静态、diff和隔离systemd验证通过。最后增补的是**真实本机daemon/unit/owner验证**，不是新的公网MCP、独立外网SDK、退出登录、生产Shell/Git或长作业验收。未因文档更新重复全量。

下一步先在本机合成实例设计/验证依赖停止、恢复不自动公开和原deadline；真实业务drop-in、linger/退出登录、受管公网与Stage6-C切换继续各自评审，不自动接续公开。用户常用只读检查和当前状态已写入BEGINNER_GUIDE。

## Stage6-B1：启动准备与仅本机交接执行单（2026-10-21，实际操作待确认）

本节收敛下一项实际维护范围。上轮完成owner检查/刷新后，本轮核查发现daemon unit只有UMask；而既有启动器在socket出现后另有chmod600，不能假设daemon不会显式改变socket权限。因此增加本机daemon-socket-ready.cjs，并在未安装的模板中配置ExecStartPost及TimeoutStartSec=20。

### 已完成的本机工作

- 启动helper只接受固定专用用户unit的MainPID与当前InvocationID，允许activating/start-post及active/running；复用boot/ticks/UID/exe/精确argv/cgroup和真实监听FD检查。先核对私有目录不与工作区重叠、原owner记录/二进制路径可信，再在最多10秒等待中检查进程；仅收紧该进程自己的socket到600，前后复查inode、持有者和实例。它不启停进程、开公网、刷新owner、登录或修改网络偏好。
- 未安装daemon模板增加ExecStartPost，保留手动/Restart=no/无Install。板载systemd245隔离临时目录语法/依赖验证退出0；没有加载至用户管理器。startup helper作为systemd流程失败会阻止该unit启动成功，20秒启动时限兜底，不保证所有真实启动时序已验收。
- 针对性18/18已通过（新增socket六项+owner十二项），覆盖延迟/缺失socket、错误unit/实例/cgroup/参数/持有者、私有目录或工作区重叠、symlink/非socket和幂等收紧；真实Unix socket但受管unit/进程用替身。不是实际daemon交接测试。
- BEGINNER_GUIDE已按当前实现重写，修正旧v1权限、沙箱降级、URL选择和多工作区使用误导；没有执行指南中公开/加工作区示例。

### 新启动周期与当前基线

2026-10-21设备进入新boot，上轮/tmp全量日志已不存在，因此不能补造完成结果。当前localbridge.service inactive/MainPID0，受管daemon unit not-found，Linger=no，6793/18794无监听；同用户tailscaled数量0。旧owner属于previous-boot，身份state仍在，旧socket文件存在但/proc/net/unix监听行0，无Funnel租约文件。这些为只读快照；没有据历史PID杀进程或自行删除socket。当前不运行daemon，不能把历史空规则快照当作本次已在线查询为空。

本轮全量回归使用私有持久日志development-checks/stage6b-startup-full-20261021.log，**274/274通过（215.07秒，失败/跳过0）**。随后针对重启发现的边界增加一项修复：old.bootId不等于当前候选boot时，旧进程已不可能存活，不再读取可能复用的历史PID。新测试把该PID设置为EACCES，验证刷新不追踪它；相同boot仍保留旧进程存活/不可核验的拒绝逻辑。最终owner+socket针对性**19/19通过（2.43秒）**，npm run check及git diff --check通过；未重跑该一行修复后的整套套件，不能称全量275通过。日志stage6b-startup-target-final-20261021.log和stage6b-startup-static-20261021.log同在私有development-checks。所有结果均是本机验证，不代替真实受管交接。

```bash
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
nice -n 10 node --test --test-concurrency=1 test/daemon-owner-check.test.cjs test/daemon-socket-ready.test.cjs
npm run check
git diff --check
```

### 待确认的Stage6-B1：仅本机，最多10分钟维护

1. 再核对当前boot/进程/旧记录及私有state/socket/配置摘要；确认业务MCP不活跃、端口关闭、同身份未被其他进程使用、unit文件不存在且原业务/QA权限不变。原daemon与用户manager的代理环境在重启前只读比对一致；实际执行前重新核对，不改代理、路由、DNS或SSH。
2. 若发现新的活跃daemon或未知进程/规则/文件，停止执行并报告，不套用昨晚PID。当前无daemon时不发送任何信号；只有证明旧boot socket仍是这次归属、没有监听/持有者且路径未替换，才清理该残留socket，不删除state/身份/未知配置。
3. 仅安装localbridge-tailscaled.service（600）到当前用户unit目录，模板hash核对一致；daemon-reload后手动启动。**本轮先不安装localbridge.service的Funnel依赖drop-in**，不改原MCP unit，不enable、不启用linger、不启动MCP或Funnel。沿原私有身份和1.104.1二进制，ExecStartPost核验并收紧socket。
4. 有界等待同节点Running/Online；只读验证DNSName未变、偏好保持禁用DNS接管/路由/SSH/出口/广播路由、Serve/Funnel规则为空。需要重新登录、身份/节点名变化或出现未知规则则不继续公开，不自动修复权限/策略或更换身份。
5. 用daemon-owner-check先--check，绑定当前owner摘要和unit InvocationID，再以已确认的本机刷新值执行--refresh。核验原四字段、600权限、原检查器通过、无租约/临时文件残留，MCP端口仍关闭，业务/QA/原unit/网络不变。
6. 验收成功仅保留私有daemon及手动unit运行，保留状态身份，不在本轮开始公网或logout试验。失败时只在再次核实本次unit归属后停止该新unit，保留身份和脱敏证据；不自动恢复旧公网、重新登录或开第二个daemon。若需恢复原手动方式，另核对明确步骤后执行。

这个确认涉及把原实验进程归属改为持久用户unit及恢复联网私有daemon，属于既定方案要求独立确认的维护阶段。文件、命令与回退边界已具体化；本轮“继续”用于完成本机准备，不自行扩大为生产/公网/linger。受管依赖停止/退出登录/生产仍是后续范围。

## Stage6-B后续：归属交接工具本机开发完成（2026-10-20，未交接/未公开）

本轮落实上一节部署前缺口。新增本机`scripts/daemon-owner-check.cjs`及针对性测试，静态检查纳入npm run check；不修改MCP接口、在线Funnel停止/发布机制或原systemd模板。使用方式集中在[服务使用文档](BRIDGE_SERVICE.md)顶部，避免重复维护命令。

- --check在已有受管daemon上作只读快照，固定查询localbridge-tailscaled.service的MainPID/InvocationID/ControlGroup，复用原boot/startTicks/UID/exe/精确隔离参数核验；另用真实/proc/net/unix及/proc/PID/fd证明其持有监听socket，拒绝仅同名/同路径。旧归属记录必须私有、四字段有效、可核验；缺失/未知格式不自动修复。原进程仍存活或无法核验时拒绝。
- --refresh在上述检查上增加明确本机确认、前次owner摘要和unit实例绑定；独占原Funnel租约后重复查询空规则/同节点/偏好及进程/文件一致性，写600临时记录并同步、原子rename及目录同步。保留四字段，原试验检查器可直接读取。没有Tailscale up/down/reset/off、进程信号、unit安装/启动、linger或授权公网操作。
- 与现有Funnel publisher的实际租约拒绝路径已用本机测试验证。未知租约、替换的owner文件、替换的租约/临时路径不被盲删；可能出现changesApplied=true但ready=false（更新后目录同步/租约清理未确认），报告不伪装完整成功。工具针对可信本机维护者协作，不承诺抵御同UID恶意程序或消除所有快照后变化。
- 本机集成覆盖真实Unix监听socket的FD归属；受管unit与daemon状态使用隔离替身，不安装真实服务或调用真实公网。当前实际手动daemon只执行只读拒绝验证，结果OWNER_MANAGED_PROCESS_UNVERIFIED、changesApplied=false、原owner摘要不变，实际原进程持有socket；不把这次预期拒绝计为成功交接。

本轮新增针对性12/12通过（1.42秒）；全量串行**268/268通过（206.51秒，失败/跳过0）**，npm run check及git diff --check通过。测试前可用内存约6.7GiB、低负载，串行nice10运行。全量包含原Funnel/MCP/文件/命令/Git/归档与新归属测试；实际受管unit/daemon交接、退出登录与公网不在本轮验证范围。

```bash
nice -n 10 node --test --test-concurrency=1 test/daemon-owner-check.test.cjs
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
npm run check
git diff --check
```

第一轮针对性测试中的一条断言原先预期通用错误，实际实现正确返回更具体的OWNER_PRIVATE_FILE_INVALID，已修正断言；未削弱权限检查。新工具默认没有远程入口，刷新仅在后续获准维护窗口使用。

下一步从“开发归属刷新”调整为评审具体受管交接：只在批准后暂停MCP/核验空规则、按归属停止原daemon、安装手动unit/drop-in、复用原身份启动、刷新owner并只读验收；这轮可先不公开、不启用linger。之后再独立评审受管合成公网、依赖停止、退出最后登录与生产切换，不能把本机完成当作自动部署许可。

## Stage6-B：运行归属、退出登录与维护方案（2026-10-20，本机交付，未部署）

Stage6-A的自然到期及同域名CLI恢复/ChatGPT复读/外网关闭已完成。此阶段先交付可评审的具体方案和未安装示例，不把一次短期验收直接升级为长期公开。模板仅用于下一次授权后的部署准备，不执行复制、daemon-reload、enable/start、linger或公网操作。

### 采用的运行边界

| 项目 | 首次部署建议 | 当前实现/限制 |
|---|---|---|
| 身份与归属 | 同一cat用户、同一已验证私有userspace daemon身份；私有状态路径保持，避免另建身份导致域名变化。以独立localbridge-tailscaled.service管理daemon，MCP保留localbridge.service。 | 仅提供模板；当前daemon仍是原实验进程，不抢占socket、不启动第二份。迁移前须核验当前boot/PID/startTicks/UID/exe/argv及空规则。 |
| 启动与重启 | 两个unit均手动启动，无[Install]。首轮受管试验Restart=no，崩溃后不自动重开公网；之后有独立证据再评审自动恢复。 | MCP生成unit原为Restart=on-failure；可选Funnel drop-in覆盖为no，仅未来明确安装才生效。模板没有改当前scripts/lb行为。 |
| 依赖 | Funnel专用drop-in用BindsTo+After绑定daemon；daemon停止时MCP也停止。daemon恢复只恢复连接基础，不自动启动MCP或公开规则。 | 仅管理未来明确归属的unit；不加入PartOf或自动开机启用。切回Quick/Named时必须先移除此drop-in。 |
| 退出登录 | 若owner确需最后SSH退出后继续服务，可选择启用cat的linger，让用户管理器继续运行。 | 这是对该用户全部用户服务生效的设置，需单独明确授权。没有linger时不承诺退出后存活；有linger也不代表断电/开机自动公开。 |
| 服务期限 | daemon在维护操作前可持续运行，但Funnel公开仍由MCP绝对deadline限制；初次生产建议显式4小时，沿用1–72小时范围，默认12小时保持兼容。 | 不提供0/无限期限、不自动续期。systemctl restart沿原PUBLIC_UNTIL，不刷新；lb restart经过维护检查及PUBLIC确认会生成新期限，必须当显式续期处理。 |
| 退出与作业 | 普通stop、panic、公开到期及权限撤销按现有语义终止在线命令；维护前让Agent停止提交并等待作业完成。 | 独立worker仍是本机原型，不能承诺生产命令跨MCP重启继续。归档能查回结果，不等同命令仍在执行。 |
| 私有文件 | 状态目录700、身份/配置/日志600，socket限定当前用户；维护后复查。 | UMask仅控制新文件，不能修复已有权限。不得复制身份到项目目录或提交Git，不打印完整MCP地址。 |

示例文件：`docs/examples/systemd/localbridge-tailscaled.service.example`、`localbridge-funnel-dependency.conf.example`。daemon模板精确引用已验收的1.104.1二进制和原私有身份路径；更新版本、移动路径或切换运行用户须重新核验。示例没有[Install]，不自动启用。当前只针对本板验证语法，不将模板视为可直接生产安装包。

### 维护与切换顺序（后续授权后执行）

1. 确认维护时间、受影响工作区和允许中断的任务。要求Agent停止提交写入/命令；活跃MCP先用`lb maintenance`读取作业快照，safeAtCheck并不锁住新提交，因此需要人工协调。服务不活跃时该命令会返回unknown，不据此强行重启；另核实残留进程/独立worker，不伪报“全部无任务”。
2. 保存配置/unit/网络摘要与当前权限、daemon归属和状态标记，不复制或展示身份密钥。先关闭自己MCP并核实空Funnel规则、端口、控制组与独立外网关闭；发现未知规则或清理失败则停止切换，保留证据。
3. 核验后交接原私有daemon：确认原进程归属且没有其他使用者，受控停止；确认退出才允许新unit使用原state/socket。不能kill历史PID、盲删socket、自动up/login/reset，身份文件保持。此步骤会影响现有私有daemon，必须在后续授权窗口进行。
4. 在明确授权后安装daemon unit及Funnel drop-in（600），daemon-reload并手动启动daemon。验证Running/同DNSName、偏好不改DNS/路由/SSH/出口、无公开规则、文件与socket权限；重新生成经归属核验的daemon-owner记录，再用现有只读检查器核验。**后续本机工具已补齐owner记录预检/刷新，见顶部章节；模板及该工具仍不自动停止原daemon或安装/启动unit，真实交接未执行。**
5. 如另行批准linger，记录原值后修改，并在新受控只读窗口用退出最后登录/重连验证；测试控制器必须独立于退出的SSH进程。当前未执行真正退出登录，也不以模板语法验证冒充存活验收。
6. 先在合成只读配置验证受管daemon停止/MCP依赖关闭、同身份再启动不自动公开、原deadline不刷新、到期/急停与外网关闭。验证满足后才评审Stage6-C真实工程切换，列出每个将公开的工作区及原权限，QA继续停用。
7. 生产切换须单独维护窗口与明确授权；初次采用显式有限期限，固定hostname保持但token轮换会改变完整地址。ChatGPT/Arena若需要重新initialize按客户端提示处理，不保证所有会话或进行中的工具调用无损。

### 回退与异常处理

- daemon无法启动或身份/域名/偏好变化：不启动MCP，不反复登录或改网络。保持当前公开关闭；核对路径、版本和权限，恢复原归属方案也须先确认受管daemon已退出，避免同一state双写。
- Funnel关闭核验失败：先保证后端/命令停止、保持报警和租约，不清除未知规则或伪报成功。按归属有界处理自己的CLI/规则，独立外网补核验；不以“URL打不开”代替本机清理证据。
- 回退Quick/Named：在批准的窗口停止并核验关闭，移除自己本轮安装的Funnel依赖drop-in、恢复备份unit，然后daemon-reload；先本机检查再显式PUBLIC启动选定入口，不能自动双入口并行。若本轮改过linger，恢复前必须确认不会中断该用户的其他服务。
- 掉电/设备重启：没有开机公开unit，不自动恢复公网；阶段日志未完成显示unfinished。重新核验归属/配置/期限/残留后再由本机明确启动。不要把域名稳定解释为设备关机时仍可访问。

### 本机验证与授权边界

已用板载systemd 245在隔离临时目录进行`systemd-analyze --user verify`：将示例复制成正确.service文件名、仅在临时副本展开本机home，加载临时MCP空操作unit及对应drop-in，通过（退出0）。未加载到用户管理器、未安装持久unit。直接验证.service.example会被systemd拒绝文件名，并可能扫描无关系统unit；最终使用隔离SYSTEMD_UNIT_PATH避免混入板上其他服务告警。此为解析/依赖图验证，不是实际启动、停止传播或退出登录测试。

本轮全量串行回归**256/256通过（205.38秒，失败/跳过0）**；npm run check、git diff --check通过。执行命令：

```bash
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
npm run check
git diff --check
```

测试前检查设备load低于1、可用内存约6.7GiB，串行低优先级运行；没有调用线上命令或真实公网。现有Funnel/MCP/命令/文件/归档/Git/权限回归均纳入本机套件。本轮模板没有服务启动测试，不能据此判真实退出登录或依赖停止已通过。按owner要求保存累计Funnel代码和本轮方案的本地Git里程碑，不推送；常见完整MCP bearer URL、Tailscale密钥和私钥字面量检查无发现，私有运行目录不入库。

本节提出的owner记录预检/刷新已在顶部后续章节完成本机实现。真实停止daemon、持久unit安装、linger和公网受管测试仍按上述具体范围另行授权，不能因本机工具完成自动部署。

## 30分钟授权窗口：同域名CLI重连与ChatGPT复读通过（2026-10-20 20:23–20:37）

本节覆盖下方历史“未执行中断/仅本机30分钟准备”的当前状态。owner明确授权一次最多30分钟实网，完成后提前关闭，没有修改默认8/15分钟、生产期限或自动续期。

外层trial `stage6-2ab5ad3e-ab52-436b-a3f7-6f9dc9742c4d`，内层 `115826e9-ba68-48c2-b2db-ad774f317927`；临时unit `localbridge-funnel-acceptance-2ab5ad3e-ab5.service`，实查30min / Restart=no / KillMode=control-group。20:23:39外网模式ready，绝对截止20:53:36.104、预留20秒。20:37:30完成提前收尾，外层846.4秒；这是30分钟上限窗口内的重连测试，不是30分钟耐久运行。

### 实际重连及网页证据

- 操作前重新验证当前boot、PID/startTicks/UID、可执行文件/精确argv、父进程、控制组、unit InvocationID及私有daemon/凭据。一次性操作文件独占防止重复中断，并要求剩余至少5分钟；没有向MCP主进程或daemon发送重连信号。
- 20:30:39.396发送唯一一次本次前台CLI SIGTERM；20:30:41.285新CLI/自己的前台规则恢复，约1.889秒。旧CLI PID9543变为10929，前台规则ID改变；MainPID9476/InvocationID、daemon身份、hostname、凭据文件和绝对截止全部一致。没有执行第二次CLI中断。
- owner先后使用同一ChatGPT插件各调用connection_info、workspace_info、read_file，未换URL或重装插件。前后均报告runtimeInstanceId=`44bbd55e-0678-4f7e-a9ed-9b3ee3ba22ba`；sourceId=`sha256:dcc8e10cbbe30fbaaed7976e1d6a299beff0a6d7a9c605f07f436e511102c598`，hello.txt version=`sha256:cd812e1d816c9fbabdafdf335c0c12c9579b05ed4d3550c3ac2e38b4fe358322`、64字节中文emoji内容一致。
- 合成名称正确，write/commands/shell/desktop=false、commandMode=disabled、hostShellAllowed=false；网页未执行写入、命令或Git。前后各三项均成功，无客户端错误；成功调用requestId未呈现不是故障。

| 阶段 | 北京时间 | 工具 | 服务端requestId |
|---|---|---|---|
| 前 | 20:26:38 | connection_info | 5ff44e02-cc29-4b59-beb2-60c8e7fbce03 |
| 前 | 20:26:50 | workspace_info | aea01555-1681-4117-a115-aea2d3b27c81 |
| 前 | 20:27:00 | read_file | 4bb98454-470f-48b0-b3e9-6490417683e8 |
| 后 | 20:31:55 | connection_info | f234bc2d-213a-4b95-919a-1200845f2f0d |
| 后 | 20:32:01 | workspace_info | 921e5795-3d3e-4e7b-a3c0-2f278cc5cade |
| 后 | 20:32:07 | read_file | d4c631fc-f0e3-4b39-8e11-bbc165322f25 |

普通审计归属本身不认证客户端；这里结合owner前后报告和预定三工具流程核查。两个额外本机loopback观察已单独标记，不冒充公网调用。本次证明隧道CLI故障后同一插件可继续读取；精确MCP session是否自动重新initialize未采集，不能声称TCP/SSE全程不断。1.889秒是板端检测恢复耗时，不是网页无感恢复延迟保证。

### 收尾、验证层级及剩余问题

收到复读通过后核验unit/进程归属，仅向自己的主进程发SIGTERM提前关闭。原始final-result：stopReason=stop，credentialRevoked/backendClosed/credentialFileRemoved/fixtureRemoved/windowClosedCleanly/lifecycleJournalComplete=true、cleanup=verified。本机12项通过，包含旧会话调用与新initialize均404；空Funnel规则、租约锁移除、18794关闭、unit inactive/MainPID0、控制组无进程、无合成目录残留。阶段检查为closed-cleanly-recorded/not-running，deadlineReached=false是提前结束的正确结果。

独立外网关闭确认：owner随后使用独立外网无痕窗口核验，明确反馈“无法访问”。该外部证据与本机关闭检查相互补充，本轮综合验收通过。原业务服务仍inactive/6793关闭，原业务/QA权限与unit文件、网络摘要及三个试验脚本hash保持。私有daemon身份/偏好保持且无公开规则；没有启用linger、持久unit、生产或新增业务公网工作区。

本轮板端Node健康回访仍ECONNRESET、curl退出35；网页前后均成功，因此不能将板端回访失败泛化为公网服务不可用。ISSUE-TF-14仍待定位，不能据本次一次恢复宣称长期网络稳定。独立公网SDK未运行，Shell/Git、长作业、断电重启恢复、退出登录存活及公网panic均未在本轮验收。原始自动success/externalMcpVerified仍按外窗设计false；综合结果保存在独立acceptance-summary，不改写原始结果。unitExitCode=1来自该模式自动验证标志，外层安全收尾退出0，不表示网页复读失败。

本轮不改服务源码，未重复运行全量测试。此前针对性39/39、CLI2/2和更早全量254/254保留各自版本范围；本轮新增证据为真实网页、CLI中断与收尾检查。执行只读阶段检查及git diff --check，不以历史自动化成绩代替实网证据。

私有证据位于`~/.local/state/localbridge-linux/tailscale-lab/trials/stage6-2ab5ad3e-ab52-436b-a3f7-6f9dc9742c4d/`：owner-baseline/owner-after、local-runtime-before/after、reconnect-before/action、unit-started、metadata、final-result及acceptance-summary JSON；文件600。阶段记录为`localbridge-trial-115826e9-ba68-48c2-b2db-ad774f317927.jsonl`。取址文件已删除，不在文档保存token。

```bash
node scripts/funnel-trial.cjs --inspect-journal ~/.local/state/localbridge-linux/tailscale-lab/localbridge-trial-115826e9-ba68-48c2-b2db-ad774f317927.jsonl
git diff --check
```

### 下一步：Stage6-B先做可评审方案

Stage6-A的自然到期与受控CLI恢复已有真实证据，独立外网关闭已确认，不再重复相同只读轮次。下一步先明确：专用daemon与MCP各自运行归属和依赖、是否及何时启用linger、普通维护重启与stop/panic的作业语义、有限公开TTL/提前提醒及显式续期、维护窗口/客户端重连说明，以及逐步切换和可核验回退。持久unit/linger/生产入口和真实工程开放均未授权，不自动实施。板端回访异常按证据单独追踪，不以关闭TLS/放宽认证/无限延长超时解决。

> **文档状态：20:00新15分钟窗口的ChatGPT基线与自然到期收尾通过，但人工反馈处理时已近截止，受控CLI重连仍未执行。owner已确认外网关闭，并仅授权本机增加30分钟选项；实现及针对性39/39通过，默认8/15不变，没有新30分钟公网窗口。下一步是单独确认30分钟实网重连；常驻及生产未实施。**
> 编制日期：2026-10-19
> 目标设备：RK3588 鲁班猫5，Ubuntu aarch64 / Linux 5.10.160
> 目标：零购买域名，获得 `*.ts.net` 固定 HTTPS 入口，用于 ChatGPT/Arena 连接 LocalBridge MCP；保留现有 Cloudflare 入口作为可回退基线。
> **未经设备所有者逐阶段明确授权：不得安装 Tailscale、登录 tailnet、修改系统服务/路由/DNS、开放公网、迁移生产工作区或停止现有隧道。**

## 20:00重连尝试与30分钟选项本机准备（2026-10-20，公网已关闭）

owner重新表示“可以进行公网测试了”，执行新的15分钟合成只读窗口：外层trial `stage6-2cc74802-2b07-4d0f-98cd-53214a191c0b`、内层trial `b860a495-ac86-4be0-a0dd-4804cf093018`。20:00:23通知取址，绝对截止20:15:21、预留20秒，20:15:01自然关闭，总889.3秒；原窗口没有延长或续期。

### 本次真实结果与未完成项

- ChatGPT三项基线真实通过，runtimeInstanceId=`dea03656-86f0-4fe1-a562-c122c1d3bce2`与独立本机loopback观察一致，sourceId仍为`sha256:dcc8e10cbbe30fbaaed7976e1d6a299beff0a6d7a9c605f07f436e511102c598`；合成名称、四项权限false、commandMode=disabled和hostShellAllowed=false均符合要求，hello.txt内容/64字节/version正确。
- 网页基线对应审计20:12:04 connection_info（458ff0e4-40a5-4f5a-be26-a0cb25d3d5d6）、20:12:12 workspace_info（f4222bfb-61a7-448c-953c-a694c9adab90）、20:12:21 read_file（145916b0-d7cf-4e4f-a426-3c0e69ff36f1）。客户端成功调用未必可见requestId，以上为服务端记录，不冒充客户端显示。
- 额外本机观察明确标为loopback，requestId=`f0d0005b-47b9-479c-890e-dc2147d3622b`，与网页审计区分。未将本机调用当独立外网。
- 已核验本次unit/InvocationID/MainPID、CLI可执行文件/参数、当前boot/ticks、父进程及控制组，保存一次性本机操作脚本`operator-reconnect.py`并执行只读`--check`。`--once`要求当前window/owner基线匹配、至少120秒余量、原凭据hash/daemon一致，并以独占动作文件防止第二次发信号；只读检查不发送信号。
- 本次协调方式把中断放在人工回传基线之后。20:14:25重新核对时，距离计划收尾仅约36秒，已不足以稳妥完成一次中断/恢复/网页复读。**没有执行--once，reconnect-action.json不存在，CLI中断次数为0**。基线通过不代表重连通过；这属于测试安排不足，未确认MCP功能缺陷，也没有为了通过而绕过剩余时间检查或延长原期限。
- 到期收尾原始报告stopReason=expired、windowClosedCleanly=true、lifecycleJournalComplete=true、cleanup=verified；本机12项check通过，旧/新会话404、凭据撤销、取址文件和fixture删除、规则空/锁释放、18794关闭、unit inactive/MainPID0、控制组0进程，五条阶段记录完整且closed-cleanly-recorded。owner独立外网再次确认“无法访问”。
- 原工作区/unit/网络摘要及试验三脚本hash在窗口内保持，原业务服务/QA未启用。私有daemon按授权恢复并保留，已无Funnel规则或公开MCP。本轮原始success/externalMcpVerified仍false，综合结果另记，不改写自动验证标志。

本次私有trial目录保留`owner-baseline.json`、`local-runtime-before.json`、`reconnect-before.json`、`operator-reconnect.py`、`metadata.json`、`unit-started.json`、`stderr.log`、`final-result.json`和`acceptance-summary.json`。阶段记录为私有socket目录`localbridge-trial-b860a495-ac86-4be0-a0dd-4804cf093018.jsonl`，不含token。操作脚本只适用于本次UUID/已过期凭据，不能用于后续新窗口。

### owner新决定：只实现30分钟本机选项，不立即公开

在本次已关闭后，owner明确选择“同意先本机实现30分钟选项”。因此本轮仅修改试验工具并回归，**没有延长旧窗口、恢复旧凭据、创建真实30分钟unit或重新公开**。时限扩展在owner讨论确认后进行，没有修改认证或生产服务期限。

- `scripts/funnel-trial.cjs`新增显式`--external-readonly-30m`，使用原外网模式独立确认值；默认自动模式/`--external-readonly`仍8分钟，`--external-readonly-15m`仍15分钟。自动API上限仍8分钟，受本机授权的external-readonly上限30分钟，超出拒绝；普通自动确认值不能启用30分钟外窗。
- 保留原20秒收尾预留、绝对截止不刷新、600取址/阶段记录、权限和归属检查、stop/panic/到期关闭。试验只用合成只读文件，不涉及真实工程、Shell或Git权限扩展。
- 私有`stage6-run.py`支持明确30分钟参数，计划unit RuntimeMaxSec=1800、TimeoutStopSec=15、KillMode=control-group、Restart=no；外层31分钟包含准备/收尾预算，内部从准备起的30分钟截止不延长。默认8分钟外层10分钟、15分钟外层16分钟保持。混合15/30选项及自动模式扩展拒绝；无新窗口确认在任何试验I/O前拒绝。这里只验证了控制器替身，没有创建实际30分钟unit。
- 新增30分钟绝对期限/主动提前关闭/取址删除/阶段记录一致性的本机映射集成，以及CLI缺少外网确认的拒绝测试；保留15分钟及默认模式回归。单测在external-ready后主动终止，不实际等待30分钟、不建立公网。

### 本机验证

针对性**39/39通过（76.18秒，失败/跳过0）**，涵盖trial、阶段记录、独立只读SDK验证器。随后仅整理help文本，最终CLI针对性2/2再验；`npm run check`、`git diff --check`通过。私有控制器四模式完整流程替身、冲突/自动扩展拒绝通过；真实无新窗口确认路径验证metadata不变。未重复此前全量254项；新增代码仅试验时限/CLI，MCP服务源码和工具接口未改，不能把39项称全量256通过。

```bash
nice -n 10 node --test --test-concurrency=1 test/funnel-trial.test.cjs test/funnel-trial-journal.test.cjs test/mcp-readonly-check.test.cjs
nice -n 10 node --test --test-concurrency=1 --test-name-pattern='thirty-minute CLI|CLI help/refusal' test/funnel-trial.test.cjs
python3 ~/.local/state/localbridge-linux/tailscale-lab/stage6-controller-local-check.py
npm run check
git diff --check
```

私有日志development-checks/stage6-30m-{target,cli-final,static}.log。试验脚本hash在本轮关闭后因30分钟开发变化，下一窗口须重新捕获实际源码摘要，不能复用20:00窗口的hash当新版证明。

### 下一步

P0改为**新明确30分钟重连窗口**，不是继续重复原15分钟窗口。owner准备好后再授权：新基线→核验并只中断自己的CLI一次→确认相同hostname/凭据/绝对期限、MCP实例不变→原ChatGPT插件再次读取并比较runtime/source/version→提前关闭及外网核验。测试安排需保留至少5分钟用于中断、恢复和复读；任何情况下不自动续期、跳过归属检查或无新授权公开。当前仅本机准备通过，30分钟实网尚未授权/执行。初次连接间歇失败保留待定位，Stage6-B/C及常驻策略仍待实际重连证据。

## 第二轮同域名重连：基线通过，主动断电中断，暂不开公网（2026-10-20）

owner要求“进行下一轮，并在完成后更新规划文档”，据此前已说明的第二轮范围，建立一次新的最多15分钟合成只读窗口，仅计划中断本次所属CLI一次。外层trial `stage6-fa096ae5-ff79-47c6-aa6c-9ed378560a22`、内层trial `9979f310-56f1-4ef4-b735-a60c5877d605`；真实临时unit为15分钟/无自动重启/KillMode=control-group。15:22:31通知取址，绝对截止15:37:28、预留20秒，计划15:37:08收尾；本轮没有续期。

### 已完成的基线与归属检查

- ChatGPT经指定mcp-testing2完成connection_info、workspace_info、hello.txt三项真实只读调用，工作区名称和四项权限/commandMode/hostShellAllowed均符合合成只读要求。
- owner报告runtimeInstanceId=`e3bc5b5b-2d18-47b8-b6ae-653ba63fda14`、sourceId=`sha256:dcc8e10cbbe30fbaaed7976e1d6a299beff0a6d7a9c605f07f436e511102c598`，hello.txt中文/emoji正常、64字节，version=`sha256:cd812e1d816c9fbabdafdf335c0c12c9579b05ed4d3550c3ac2e38b4fe358322`。客户端未显示正常调用requestId，无需为取得ID额外制造错误。
- 服务器发布后审计对应15:29:04 connection_info成功（49480447-f0dd-48b1-8e1f-bec963985af5）、15:29:11 workspace_info成功（256f34fd-94ab-478f-b60c-48823cf4dc69）、15:29:17 read_file成功（8a9311a2-2a66-4971-8046-0513ff2cd7b9）。普通审计不自动认证客户端归属，结合owner报告及预定三项流程核查，不伪称客户端显示了这些ID。
- 本机已核验unit InvocationID/MainPID、当前boot/startTicks/UID、CLI可执行文件/精确参数、父进程和控制组，保存`reconnect-before.json`，signalSent=false。只读核验不是中断动作，**本轮未向CLI、MCP或daemon发送停止/重连信号**。

### 实际中断与残留恢复

恢复处理“继续”时已是19:54，原unit inactive/MainPID0、旧凭据已过期，设备进入新boot。持久阶段检查为unfinished、lastEvent=external-ready、ownerState=previous-boot、deadlineReached=true；stdout为空，无closing/closed或final-result.json。新记录正确保留了“未完成”的事实，未把到期或PID消失当作正常撤销通过。

owner随后明确说明“以为Codex5小时额度消耗完了，就将板子断电了”，因此本轮原因更新为**owner确认的主动断电**；精确断电时间未提供，不能拿journal旧boot末条15:36:49当准确断电时刻。新boot首条19:46:49。没有实际执行CLI中断/重连，因此本轮不能判自动重连成功或失败，也不作为MCP源码缺陷。上一轮15:17:02自然到期通过的结论保留。

先保存白名单审计摘要，再核对旧boot/unit/原CLI标记、取址文件hash、内层trialId、合成路径/内容/配置及原凭据一致性；确认daemon未运行、18794无监听。仅对本次已确认归属的过期配置enabled=false并轮换token，随后删除自己的取址文件、旧租约锁及合成目录。没有杀历史PID、恢复daemon、修改网络/业务/QA或触及私有身份文件。owner独立外网确认healthz已无法访问。规则持久状态在daemon离线时未查询，不冒充空规则验收。

### 当前状态与下一步

owner已明确选择 **“暂不开公网，稍后再测”**。当前daemon/业务MCP/公开入口关闭，本轮旧地址失效；不重新公开、不复用过期授权、不自动恢复旧CLI或重新执行命令。板上临时unit和脚本独立计时；对话停止无需通过断电来等待限时撤销，但断电会阻止最后清理与报告写入。后续只在owner另行明确新窗口且可持续在线配合时继续。

| 状态 | 结论 |
|---|---|
| 第一轮自然到期 | 已真实通过，保持结论。 |
| 第二轮重连前基线 | ChatGPT真实只读通过，已保留runtime/source/file版本。 |
| 受控CLI中断/同域名恢复 | 未执行、未验证；不是失败测试。 |
| 本轮正常到期报告 | 缺失，owner主动断电；不能补造正常关闭记录。 |
| 当前收尾 | 已按归属撤销清理，daemon/端口关闭，owner外网确认不可达。 |
| 新公网操作 | owner明确暂缓，当前不执行。 |

私有证据位于本次trial目录：`metadata.json`、`unit-started.json`、`reconnect-before.json`、`owner-baseline.json`、`stderr.log`、`post-reboot-audit-summary.json`、`post-reboot-recovery.json`；阶段记录`localbridge-trial-9979f310-56f1-4ef4-b735-a60c5877d605.jsonl`保留真实unfinished。owner-baseline的recordedAt是补记时刻，不冒充15:29的观测时间。

本轮项目源码未改，未重复运行254项测试；只读阶段检查、审计核对、当前端口/进程检查和归属限定的本机清理已执行，`git diff --check`通过。后续顺序仍是：新授权窗口内完成基线→核验并只中断一次自己的CLI→同域名/凭据/期限保持→原ChatGPT插件再读取并对比runtime/source/version→撤销与外网关闭；通过后再评审Stage6-B/C。设备持续在线以及前后测试连续配合是下一窗口前提。

## 第一轮15分钟自然到期公网验收（2026-10-20 15:02–15:17，已通过并关闭）

owner明确授权“允许第一轮15分钟到期关闭测试，现在可以配合”。仅恢复并核验同一私有Tailscale身份，以15分钟/无自动重启/KillMode=control-group的临时用户单元运行合成只读18794。本轮**不人为停止、不打断CLI、不续期**，已完成的读取测试不触发提前收尾。

外层trial：`stage6-529d44b0-1f91-40b4-bc6d-ff9bdc1ee572`；内层trial：`7dec488d-e0c5-44e3-b7e2-a2fd617ee470`。单元`localbridge-funnel-acceptance-529d44b0-1f9.service`实查RuntimeMaxUSec=15min、Restart=no、KillMode=control-group，InvocationID一致。15:02:24建立入口/通知取址，绝对截止15:17:22，预留20秒收尾；15:17:02自动开始关闭，外层总892.4秒，在原窗口内结束。

### 真实结果

| 验收项 | 实际证据与结果 |
|---|---|
| 发布前本机MCP | 官方SDK八项通过：发现、权限、中文、ENOENT、拒绝写入、恢复、新会话、无效token。均为本机预检，不冒充网页调用。 |
| 活跃期间独立外网 | owner确认未连接Tailscale的独立外网能看到LocalBridge健康JSON。 |
| ChatGPT真实MCP | 经指定mcp-testing完成连接/工作区、hello.txt→missing.txt→hello.txt；权限四项false，commandMode=disabled、hostShellAllowed=false；中文、64字节、version保持一致。 |
| 审计对应 | owner错误requestId `a00dc9df-4a64-4e1f-a49e-3caa5ae94bfb`匹配15:11:13.025请求及15:11:13.038错误（约13ms），后续正常读取由owner报告及审计佐证。源码sourceId与本次启动一致。 |
| 自然到期 | stopReason=expired、windowClosedCleanly=true、lifecycleJournalComplete=true；没有手工信号、CLI中断、服务重启或期限刷新。 |
| 持久阶段记录 | prepared→ingress-active→external-ready→closing→closed五条完整；closing=15:17:02.422，closed=15:17:02.575，cleanClosure=true。只读检查为closed-cleanly-recorded、ownerState=not-running、partialTail=false。 |
| 撤销与收尾 | 本机旧会话/新initialize均404；credentialRevoked、credentialFileRemoved、backendClosed、fixtureRemoved均true，cleanup=verified。共12项本机check通过。 |
| 进程与规则 | Serve/Funnel规则空、租约锁移除，18794无监听、unit inactive/MainPID0、控制组0进程，无新合成目录残留。 |
| 关闭后独立外网 | owner再次访问相同healthz回复“无法访问”；不是浏览器缓存的旧健康JSON。 |
| 保持项 | 业务配置/unit及网络摘要不变，三诊断脚本hash不变，daemon身份/网络偏好核验通过；原业务MCP保持inactive、QA未启用。私有userspace daemon本次已恢复并保持运行，公网规则已撤销，不等于常驻MCP。 |

服务sourceId仍为`sha256:dcc8e10cbbe30fbaaed7976e1d6a299beff0a6d7a9c605f07f436e511102c598`。外网模式脚本原`success=false/externalMcpVerified=false`按设计保持，没有把人工反馈写回伪装成脚本自动验证；外层退出0仅表示本机生命周期检查成功。**本轮综合通过**来自独立保存的owner反馈、精确requestId匹配、原始final-result和阶段记录/实际收尾交叉核验。

### 初次连接失败与补充诊断（未根治，不归因认证/Schema）

owner首次添加ChatGPT服务器出现通用“无法连接MCP服务器”，当时单元/PID/InvocationID正常、私有daemon Running/SelfOnline、有自己的前台规则、本机health200、取址URL形状和有效期正确。稍后owner报告同一入口又成功，且独立外网health成功；期间没有修改认证/期限/规则或重启服务。故确认**存在间歇性连接现象**，但客户端错误没有HTTP状态/requestId，无法定位为ChatGPT、代理/出口、Funnel传播或哪段链路，不据此修改服务协议。

板端首批Node ECONNRESET/curl退出28；15:10额外活跃health对照Node200约4.65秒、curl退出28约3.09秒。随后板端官方只读SDK诊断15:11:07–15:11:36：公网initialize200、通知202、listTools200、SSE200、connection_info/workspace_info200，通常每次约4–5秒；到list_directory未在有界时间内完成，总约29.3秒后失败并关闭客户端，不能记为完整SDK通过或独立外网。首次漏传`--synthetic`在联网前被CLI拒绝，随后使用正确参数运行；未扩大超时、绕过TLS或重试写入。ChatGPT在同一活跃窗口实际读写权限核验/读取恢复成功，**板端回访失败不能代表公网全部不可用**。SDK与网页可能同时调用，普通审计行不按时间窗口自动归属于某客户端，只有owner明确requestId精确对应。

### 证据与后续

私有trial目录保留metadata/preflight/restored/unit-started/stderr/final-result及`owner-web-evidence.json`、`acceptance-summary.json`、`live-health-comparison.json`、`board-sdk-diagnostic.json`（文件600）。阶段记录保留于私有socket目录`localbridge-trial-7dec488d-e0c5-44e3-b7e2-a2fd617ee470.jsonl`，不含token。原取址文件已删除，历史插件地址不得复用。本轮没有修改源码，不重复运行此前254/254；`git diff --check`通过，不把旧回归或额外板端诊断算作完整公网SDK通过。

**ISSUE-TF-06更新：自然到期真实验收已通过；异常进程持久阶段记录本机验证完成。** 此结果不回填此前设备中断时缺失的报告，不保证断电时JavaScript清理，也不包含实际公网panic、同域名CLI重连或设备重启恢复验收。

下一优先级调整为**P0：第二轮同域名受控重连**。新的明确短期窗口内只中断本次所属CLI，保持daemon/身份/工作区凭据和绝对截止；验证同一主机名恢复后ChatGPT重新读取，最后撤销并外网复核。脚本默认外网模式不会自动中断CLI，须有本机归属核验和具体操作步骤，不复用本次已结束授权。之后再评审Stage6-B专用daemon、退出登录存活、公开期限/维护窗口和C生产切换。TF-14间歇网络问题继续保留，不因正常关闭通过而宣布根治。

## ISSUE-TF-06跟进：持久阶段记录及只读检查（2026-10-20，本机完成）

本轮按“进行下一步开发”完善异常后的证据，不恢复daemon或申请新公网操作。上次可确认的是设备进入新boot、缺少最终报告且有本次残留；仅凭旧boot日志终点不能断言定时器有Bug、具体断电时间或关机原因。因此优先补足**最终报告未输出时仍可读取执行阶段**，不扩大工具权限或自动重跑/清理。

### 已实现

- `scripts/funnel-trial.cjs`复用经Funnel校验的私有socket目录，独占创建`localbridge-trial-<本次trialId>.jsonl`，权限600。每次最多5条：prepared、ingress-active、external-ready（仅外网模式）、closing、closed；固定元数据仅含版本、trialId、模式、绝对期限、bootId/PID/startTicks、事件时间和最终cleanClosure布尔值。无token、URL、工作区路径、请求参数、代码/日志正文；实际几KB，不复制工程，也不引入命令结果归档。
- 文件创建后同步目录，阶段追加后同步文件；成功写入prepared后才允许启动后端/公开，ingress/external-ready阶段也在通知前写入。保持默认8分钟/显式15分钟和原20秒收尾预留，活动请求不刷新期限。若记录创建失败，不启动后端或发布；以后写入失败会明确报告TRIAL_JOURNAL_UNAVAILABLE，不能伪报完整关闭。
- closing记录异步排队，**撤销凭据和停止后端不等待阶段记录IO**；资源关闭后再等待最终写入并关闭记录句柄。按inode/dev/权限检查路径替换，保留未知替换对象，不跟随符号链接，不尝试恢复/删除未知文件。
- 新增本机CLI `--inspect-journal`：只读、无需公网确认值，不启动任何服务或加载生产工作区。检查私有目录/文件、16KiB读取上限、至多5条白名单结构/阶段顺序及固定归属；拒绝符号链接、非普通文件、公有权限、任意配置文件或畸形数据，错误不回显原文件内容。
- 检查结果区分`closed-cleanly-recorded`、`closed-unverified-recorded`、`unfinished`。不完整尾行标partialTail；进程状态单独为matching-process/not-running/not-matching/previous-boot/unverifiable。deadlineReached或进程消失**不是**撤销成功，externalMcpVerified始终false、changesApplied=false。记录仅是本机文件证据，不是防篡改审计或当前公网状态证明。

### 使用与保留

`ingress-active/external-ready`增加无token的journalFile路径；最终报告包含lifecycleJournalFile和lifecycleJournalComplete。原事件名、工具接口、认证和工作区权限不变。路径中的ID是内层trialId，不能与外层控制器trial目录混淆。

```bash
node /home/cat/mcp/LocalBridge-Linux-RK3588/scripts/funnel-trial.cjs --help
# 用新窗口事件中的真实journalFile替换下方占位路径；该命令只读。
node /home/cat/mcp/LocalBridge-Linux-RK3588/scripts/funnel-trial.cjs --inspect-journal /absolute/private/localbridge-trial-UUID.jsonl
```

记录在试验结束后保留供核查，不自动从网页读取或删除，也不自动清理旧token/锁/工作区。每次一份少量元数据；本机核对归属、试验已结束并保存所需证据后可显式删除。fsync降低突然退出丢记录的风险，不能保证掉电时硬件写回或JavaScript清理；此前15分钟窗口没有此记录，不能补造其正常结束报告。掉电/重启后仍按既定流程核对私有daemon、空规则和旧归属，新窗口需另获授权。

### 验证与实际边界

- 新增`test/funnel-trial-journal.test.cjs`七项：600/隐私/截止保持、真实子进程SIGKILL后的持久unfinished、尾行中断、公共权限/符号链接拒绝、路径替换保护、畸形/超量拒绝、只读CLI脱敏、旧boot/起始时刻不符不授权动作（若干情形合并在单项内）。真实子进程只写本机记录，没有Tailscale或公网。
- 既有自动SDK/重连/撤销集成增加完整阶段记录断言；另加三项关键边界：记录不能创建时不启动/发布，路径被替换仍撤销凭据并关闭后端，记录IO延迟仍先关闭入口/后端。集成为真实loopback HTTP/官方SDK配受控Funnel替身，不是真实公网或systemd信号验收。
- 首次针对性25/26，新加测试引用了错误变量名（ReferenceError），修正测试断言后27/27；新增两项边界2/2、不可创建1/1通过。最终全量**254/254通过，失败/跳过0，198.77秒**，包含当前全部30项trial/journal测试。默认自动、8分钟外窗、15分钟外窗的私有控制器完整替身也通过。
- `npm run check`、`git diff --check`通过。测试前available约6.8GiB、负载低，使用nice10/串行；无真实daemon、系统服务、路由/DNS/SSH、生产MCP或业务/QA变更。未重复真实ChatGPT测试，沿用上一节真实只读证据；本轮也没有实际断电或重启设备。

```bash
nice -n 10 node --test --test-concurrency=1 test/funnel-trial-journal.test.cjs test/funnel-trial.test.cjs
nice -n 10 node --test --test-concurrency=1 --test-name-pattern='replaced phase journal|delayed phase journal' test/funnel-trial.test.cjs
nice -n 10 node --test --test-concurrency=1 --test-name-pattern='cannot be created' test/funnel-trial.test.cjs
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
python3 ~/.local/state/localbridge-linux/tailscale-lab/stage6-controller-local-check.py
npm run check
git diff --check
```

私有日志：`~/.local/state/localbridge-linux/development-checks/stage6-journal-{target,target-final,boundaries,full,static}.log`；真实SIGKILL测试的临时记录由本机测试清理，没有接触历史试验凭据。

### 后续优先级

1. **P0，ISSUE-TF-06：真实生命周期补验。** 本机可观测性已完成；在新的明确窗口、设备可持续在线且有本机收尾观察者时，验证自然到期或提前停止的凭据撤销、规则清空、端口/控制组回收，并用新阶段记录与外部关闭交叉核对。当前不开公网，不将本机替身当通过。
2. **P1，同域名重连。** 在受控明确窗口只中断自己的CLI，核实固定主机名/新旧会话及实际外网工具；板端TF-14传输问题仍可能影响板端SDK，不能用该路径失败否定全部网页客户端。
3. **P2，Stage6-B/C。** 上述验收后再评审专用daemon、退出登录保活、公开期限及维护窗口/生产切换。维持已停用业务服务和QA，不自动启用linger或常驻入口。

## 15分钟窗口：ChatGPT真实只读通过，重启后残留已清理（2026-10-20）

owner要求“延长测试时间至15分钟后，我重新测试”，按该明确新请求添加显式15分钟选项并重新建立合成只读窗口；旧窗口和凭据没有恢复。外层trial `stage6-9450e06a-1db2-4064-b23b-36742bfdcc75`、内层trial `8a98dc30-7652-4f07-b060-f3177acc87f3`。10:54:19通知取址，配置原绝对截止11:09:17，计划11:08:57预留20秒收尾。以下将**实际工具证据**与**缺失的到期报告**分开。

### 已确认的真实ChatGPT能力

owner经ChatGPT网页指定mcp-tesing1提交完整只读报告。sourceId与本次启动快照一致：`sha256:dcc8e10cbbe30fbaaed7976e1d6a299beff0a6d7a9c605f07f436e511102c598`，v0.5.2-dev / experience9 / streamable-http；合成名称正确，四项写入/命令/宿主Shell/桌面权限均false、commandMode=disabled。以下是发布后的服务器审计，已与报告交叉核对，时间为北京时间：

| 时间 | 工具与结果 | requestId |
|---|---|---|
| 10:56:57 | connection_info成功 | a179de0c-d767-4b65-98b4-8c43b34bdf0b |
| 10:57:04 | workspace_info成功 | 09114492-16b3-4ff3-9712-b38b658ebb95 |
| 10:57:33 | list_directory成功 | 34549621-4852-44d1-9c46-26cd6a953a5d |
| 10:57:45 | hello.txt首次读取成功 | 7431328a-deef-4314-90f7-5fb6702f1d8e |
| 10:58:01 | 首次missing.txt错误，客户端未捕获细节；此处补回服务端标识 | f4a907bc-4c64-41b2-9ac8-676d22fd0fad |
| 10:58:25 | 第二次missing.txt错误，与owner报告requestId精确匹配 | a8f751e3-666e-4ddb-a086-533e6fce7e36 |
| 10:58:43 | hello.txt再次读取成功 | 9e62b378-c544-4270-92ec-5c2c67dbe87b |

客户端报告目录2项；hello.txt中文/emoji正常、64字节/2行，前后version均`sha256:cd812e1d816c9fbabdafdf335c0c12c9579b05ed4d3550c3ac2e38b4fe358322`；错误领域码ENOENT/category=filesystem、retryable=false/actionMayHaveCompleted=false。因此本次真实网页**发现/权限核验/目录/中文读取/错误识别/错误后恢复**通过；未测写入、命令、Git、受控CLI重连或独立SDK两会话，不能扩大结论。

报告中“工具层抛异常、未直接取得isError”，与服务原始返回并非同一观测层。源码`agent.errorResult`返回isError=true，tool-calls保留structuredContent与模型可见第二文本块；既有SDK验证器7/7重新通过。当前仅确认客户端呈现限制，未证实服务丢失isError，不改接口、不将ENOENT改为成功；外层INVALID_ARGUMENT不能覆盖领域ENOENT。重复同一只读失败用于提取信息不造成写入，但已从服务审计补全首次requestId，无需再重复测试。

### 到期收尾证据缺口与恢复（不能标为正常到期通过）

报告反馈处理时设备已经进入新boot；上个boot journal最后记录11:06:49，新boot首条14:37:59，均来自只读日志。计划收尾点11:08:57在旧boot最后可见记录之后；没有确认关机/重启原因或确切断电时间，不能归因脚本缺陷，也不能证明原定时器执行。stdout为空、没有closing/closed事件或final-result.json，残留600取址文件、旧boot归属锁及合成配置仍存在。这是**生命周期证据未完成、异常退出残留需回收**，不伪写正常收尾报告。

先保存白名单审计摘要（无参数/正文/token/URL），匹配本次unit原MainPID44064及旧boot、随机内层trial、合成路径/内容/配置ID/原expiresAt/取址凭据一致性；确认daemon不运行、18794无监听。对已确认归属的过期独立配置先enabled=false并轮换token，再删除自己的600取址文件、旧锁和合成目录。没有恢复daemon、重开公网、杀历史PID或触及业务/QA/持久身份文件。尝试提前停止前的当前unit身份核对拒绝了旧unit，未发信号。

恢复后的本机端口关闭、无daemon、无本次文件/目录残留；owner随后独立外网复查healthz回复“无法访问”。这是**当前关闭证据**，不是11:08:57时刻按期撤销、空Serve配置或公网旧/新会话404的证据。daemon离线未启动查询，规则持久状态未声称已核验；下次恢复仍需原空规则预检，不能自动恢复旧入口。

### 代码、验证与下一步

- `scripts/funnel-trial.cjs`新增显式`--external-readonly-15m`，只有外网只读模式上限可到900000ms，默认`--external-readonly`/自动模式仍480000ms；自动模式超过8分钟仍拒绝。原独立确认、期限内权限/归属检查、预留20秒及停止/清理行为不变。
- 私有控制器增加明确15分钟参数，实际unit实查RuntimeMaxSec=15min、Restart=no、KillMode=control-group；外层最多16分钟包含准备/收尾，内部15分钟绝对截止不随反馈刷新。这里是试验控制器选项，不是生产lb期限/linger策略变化。
- `test/funnel-trial.test.cjs`新增900001拒绝与15分钟期限/提前本机停止/取址删除验证，使用本机映射与主动提前终止，不在单测中等待15分钟。针对性20/20通过（53.97秒）；私有控制器默认自动/8分钟外窗/15分钟外窗完整替身通过，未冒充真实unit测试。
- `npm run check`、`git diff --check`通过；重启后设备资源检查正常，串行只读客户端回归7/7（3.33秒）。本轮未重跑整套243项，其结果属于此前版本；本次没有公网SDK或写入/命令端到端验收。

实际命令：`nice -n 10 node --test --test-concurrency=1 test/funnel-trial.test.cjs`、`python3 ~/.local/state/localbridge-linux/tailscale-lab/stage6-controller-local-check.py`、`nice -n 10 node --test --test-concurrency=1 test/mcp-readonly-check.test.cjs`、`npm run check`、`git diff --check`。私有日志为development-checks/stage6-external-15m-target.log和stage6-15m-error-contract.log；本次trial目录额外保留`post-reboot-audit-summary.json`、`post-reboot-recovery.json`，没有伪造缺失的final-result.json。

**ISSUE-TF-06（首次本轮，P0验收缺口）：** 网页只读已通过，但本次异常中断的正常到期证据缺失。当前残留已由本机核验回收、外网已不可达；原因仍待重启时间/日志证据。下一步先确认设备可持续在线与本机收尾观察者，再在新明确授权窗口验收实际按期撤销/停止及一次同域名CLI重连；无需重复扩展工具或削弱认证。之后才评审Stage6-B专用daemon、退出登录存活、期限/维护窗口与C生产切换。TF-14板端代理/出口间歇问题仍未根治，但已证明其失败不能代表ChatGPT外网全部不可用。

## 外网只读模式第二次真实窗口与当前下一步（2026-10-20 10:43–10:50，已关闭）

首次窗口结束后，owner说明刚才离开并要求延长、重新测试。本次按该明确请求重新建立同范围的一次短期窗口，不恢复旧凭据，也未刷新上一窗口的截止时间。外层trial为`stage6-a1bd104e-7d18-4608-a219-913658982144`，内层trial为`adb03640-a75e-4607-aece-57132e772b8c`；10:43:19通知新600取址文件，原截止10:51:17，10:50:57预留20秒开始关闭，总462.4秒。

| 项目 | 实际结果 |
|---|---|
| 真实执行 | 核验复用同一私有daemon；临时unit实查8分钟/Restart=no/KillMode=control-group，仅18794合成只读配置。 |
| 本机MCP | 发布前八项SDK检查通过；关闭后旧会话/新initialize均404。 |
| 板端公网诊断 | Node ECONNRESET，curl退出28（约3.1秒）；未运行板端公网SDK。网络根因仍未定位，不将其等同全球不可用。 |
| ChatGPT/独立外网 | 截至收尾未收到实际结果；白名单审计没有发布后工具事件。不能据此确定是否曾初始化/发现工具，也不能算公网MCP通过。外部关闭复查仍待owner反馈。 |
| 收尾 | credentialRevoked、credentialFileRemoved、backendClosed、fixtureRemoved、windowClosedCleanly均true，cleanup=verified；规则空、锁释放、18794关闭、unit inactive/MainPID0、控制组0进程，无合成目录残留。 |
| 保持项 | 原业务配置/unit及网络摘要不变；私有daemon身份/偏好、实际三脚本hash不变。未启用业务/QA、持久unit、linger或生产入口。 |
| 结果含义 | 外层退出0只代表有界窗口安全结束；Node退出1且success=false/externalMcpVerified=false，外部调用证据没有由控制器自动背书。 |

私有证据位于`~/.local/state/localbridge-linux/tailscale-lab/trials/stage6-a1bd104e-7d18-4608-a219-913658982144/{metadata.json,unit-started.json,stderr.log,final-result.json}`。两窗口实际serviceSourceId均为`sha256:dcc8e10cbbe30fbaaed7976e1d6a299beff0a6d7a9c605f07f436e511102c598`。本轮未改服务/验收源码，不重复运行243项设备测试；原26/26与243/243是此前本机回归，不能记为本轮公网通过。

### 当前优先级

1. **P0：收集第二窗口真实客户端结果和独立外网关闭证据。** 区分添加插件失败、添加成功未调用、工具调用失败；索取无token原始错误/请求时间/requestId。无证据时保留待验证，不凭空修源码或削弱认证。
2. **P1：需要重测时先确保操作者能立即配合。** 使用新的明确短期窗口、新600取址文件和合成只读提示词；历史窗口/地址均已失效，不自动重开或续期。先完成外网目录/中文/ENOENT/恢复，再安排独立会话及一次受控CLI同域名重连。当前模式本身不强制打断CLI。
3. **P2：取得上述证据后再评审Stage6-B/C。** 提交专用daemon/退出登录存活、公开期限、维护窗口和回退的具体方案；现在不改系统服务、linger或公开期限。TF-14板端网络异常继续按实际活跃路径证据排查，不能替代目标网页客户端验收。

## 外网只读模式首次真实窗口（2026-10-20 10:34–10:42，已关闭）

owner明确允许新窗口并表示已准备ChatGPT只读测试后，执行`stage6-be775c59-dad6-41da-9b80-0f14e9be72c1`。核验复用原私有daemon，真实临时unit的RuntimeMaxSec=8分钟、KillMode=control-group、Restart=no；发布前loopback八项检查通过。10:34:24生成600取址文件，原截止10:42:21，预留20秒收尾，10:42:01主动撤销，总472.8秒，未续期。

- 板端Node仍ECONNRESET、curl退出35；外网模式按设计只记诊断，保留窗口。没有修改代理、DNS、路由、TLS或业务权限。
- 整个窗口结束前未收到ChatGPT结果，审计摘要仅有发布前本机SDK调用，没有发布后的允许工具调用记录。不能因此判定网页初始化一定失败，也不能宣称公网工具通过。
- owner随后说明临时离开、没有注意时间，要求重新测试。因此本次归类为**人工测试未完成**，不是已证实的MCP功能失败；后续重测另计窗口、重新生成凭据，旧窗口不恢复/不延长。
- 收尾`windowClosedCleanly=true`；本机旧/新会话404、凭据撤销、取址文件删除、规则清空/锁释放、18794关闭、unit inactive/MainPID0、控制组0进程、fixture清除。原配置/unit/网络摘要、daemon身份/偏好及脚本hash保持。
- 外层控制器退出0只表示生命周期核验通过；Node退出1且`success=false/externalMcpVerified=false`，符合外网证据需人工核对的设计。独立外网关闭尚待反馈；没有真实公网撤销404或同域名CLI重连证据。

私有证据：`~/.local/state/localbridge-linux/tailscale-lab/trials/stage6-be775c59-dad6-41da-9b80-0f14e9be72c1/{metadata.json,unit-started.json,stderr.log,final-result.json}`。源码无修改，沿用此前26/26、243/243及静态检查，不将旧自动化测试算作本次外网测试。

## 可选外网只读联调模式（2026-10-20，已授权并完成本机实现）

owner确认“同意，仅本机实现与回归”。本节覆盖下方“尚未实现/先评审”的原型状态：**本机开发授权已满足，不重复提问；真实公网窗口、生产及常驻未授权或实施。** 本轮没有恢复/停止实际daemon、创建实际unit或更改业务/QA/代理/DNS/路由/TLS。

### 行为与兼容性

`runTrial` 默认mode=automatic，CLI仍为 `--run`、原确认值和自动SDK/一次CLI中断重连；既有接口仅增加可选参数/结果字段。新增mode=external-readonly，CLI必须显式使用 `--external-readonly`，确认值为 `LOCALBRIDGE_FUNNEL_EXTERNAL_ACK=I_UNDERSTAND_BOUNDED_EXTERNAL_READ_ONLY_FUNNEL_TRIAL`；原自动确认值不能误启新模式。确认值防误操作，不代替owner的新窗口授权。

两种模式都创建源码目录旁少量合成文件、独立TTL只读配置/空Skills，不接受业务root。真实路径/私有socket/规则归属/源配置和loopback SDK失败都不公开。外网模式公开后只采样Node/curl health，板端公网SDK标not-run，不用该路径阻止外部客户端，也不自动打断CLI。最大8分钟从准备开始算，预留最多20秒收尾，不随重试、连接或人工反馈刷新。

取址只使用经原Funnel校验的**已有受保护socket目录**，文件名为本次随机trialId；独占创建并保证600，不接受任意输出路径，不创建日常项目副本。文件含mode/trialId/expiresAt/mcpUrl，完整URL只存在于该私有文件与进程内。实时 `external-ready` 只给credentialFile路径和无token healthUrl，stdout/audit不打印token。等待期间默认每秒核对本次独立配置；enabled/publicReadOnly、root、token、expiresAt或四项权限变化/无法读取均停止；服务本身仍保留原不可变publicGuard，轮询不是权限控制的替代。

SIGINT/SIGTERM为本机停止，SIGUSR1为panic；原期限、权限撤销和Funnel归属异常都结束等待。先撤销本次凭据并关闭自己的客户端/后端/CLI；后端关闭不被取址文件的延迟IO阻塞，收尾再等待可能的晚写、按inode/dev身份删除自己的文件。文件被替换则保留未知路径、标清理失败，不能伪称已删除。正常停止、panic、到期已本机覆盖；SIGKILL/掉电不能保证JavaScript删文件，残留仍是600且带expiresAt，不能自动恢复/复用旧URL，后续按身份和期限由本机检查。

### 结果不混同外网MCP通过

| 字段/退出状态 | 含义 |
|---|---|
| mode=external-readonly、externalMcpVerified=false、verificationStatus=external-evidence-required | 服务控制器不认证外部客户端的结果，不能由health或人工勾选改成通过。 |
| success=false | 该模式没有自动完成完整公网SDK/重连验收；不会冒充原自动模式成功。 |
| windowClosedCleanly=true | 本次loopback检查、凭据撤销、规则/后端/fixture/自己取址文件清理完整；不是外网MCP成功。配置撤销、归属异常或清理未知时为false。 |
| toolAuditSummary | 最多从当前审计尾部256KiB/256行摘取64条允许的时间/事件/工具/requestId/有限outcome，标记截断；无参数、正文、路径/token/会话值。attribution=not-attested，含本机与可能的外部调用，必须用客户端报告requestId配对，不能自动认作外网调用。 |
| Node CLI退出1 | 外网证据仍待收集，不能用该退出码判断“窗口未安全关闭”；看windowClosedCleanly及具体清理字段。 |
| 私有外层控制器退出0 | 仅生命周期核验及windowClosedCleanly成立；嵌套trial.success仍false，不放行Stage6-B/C。默认自动模式仍须SDK success=true才退出0。 |

### 启动器准备与真实窗口步骤（本轮未执行）

私有 `tailscale-lab/stage6-run.py` 新增显式 `--external-readonly`；默认不带参数仍为自动模式。新模式对应独立Node确认值和参数，保留新窗口确认/外网观察者就绪门槛、原10分钟外层截止、准备后至少500秒预算、8分钟临时unit、KillMode=control-group/Restart=no和原配置/网络/身份/源码摘要核验。新模式未加入生产lb、持久unit或自动启动。无新窗口确认时已实际验证在I/O前拒绝；双模式完整main仅以可控systemd/socket/CLI验证，没有真实创建unit或发布入口。

下一次仅在owner明确确认**新单次最多10分钟窗口，且ChatGPT/独立外网客户端就绪**后执行：

1. 复查当前boot/daemon身份、私有状态及空规则。仅核验后复用或在具体授权内恢复原私有身份，不重登账号、不扩大网络策略。
2. 用独立临时unit运行显式外网模式，只公开18794合成只读MCP。看到external-ready后，由owner私人终端读取其中600文件的mcpUrl（不是在聊天展示），粘贴给网页自定义MCP或独立SDK stdin。板端health红色不自动关闭；若没有external-ready、出现安全错误或closing就停止取址。
3. 使用本文独立SDK命令/ChatGPT只读提示词，核对固定合成名称与四项权限，完成目录/中文/ENOENT/恢复。保留实际version/sourceId、requestId和客户端来源/时间；独立会话只凭真实SDK或新会话验证，不能口头声称重连。
4. 完成后由本机核对临时unit的InvocationID/MainPID及身份，再给该主进程停止/急停信号，提前撤销；不通过远程MCP增加管理权限。不因等待用户答复延长原截止。
5. 核对本机旧/新404、空规则/锁释放、端口/控制组、取址文件/合成目录和原配置/网络；独立外网复查关闭。公网404与无法连接分开。MCP或重连未测则保留未测，不用本机窗口清理成功替代。

取址文件将于收尾删除，不能使用历史external-ready路径或此前临时插件；它不是正式长期入口。本轮没有发布新的真实URL。

### 本机测试

最终针对性26/26（55.3秒）：原自动9项、新模式10项、独立客户端7项。真实临时loopback HTTP/官方SDK配可控Funnel CLI/状态/HTTPS映射，验证板端HTTPS失败时另一SDK仍完成七项只读流程；外窗本身仍不宣告外部成功。覆盖独立确认值、原截止与删除、panic信号事件、配置停用/权限变更/公开前撤销、规则漂移、loopback失败不发布、清理未知不伪过、文件路径替换保护、延迟open时后端先关闭/晚写清除，以及审计白名单/上限与原自动行为。没有真实Tailscale/public路由/systemd信号/外网客户端证据；独立客户端仍是本机映射集成。

私有控制器双模式完整流程替身及语法检查通过，核对新确认值/命令、8分钟/无Restart、源码与环境结果及外窗不假报MCP success；日志stage6-external-controller-local.log。

```bash
nice -n 10 node --test --test-concurrency=1 test/funnel-trial.test.cjs test/mcp-readonly-check.test.cjs
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
python3 ~/.local/state/localbridge-linux/tailscale-lab/stage6-controller-local-check.py
npm run check
git diff --check
```

全量串行243/243通过（189.0秒，失败/跳过0），`npm run check`、`git diff --check`通过。私有development-checks/stage6-external-mode-{target-final,full,check}.log保存日志。当前TF-14传输重置原因仍待活跃证据，Stage6-B/C、公开期限与退出登录常驻策略未实施。

## 独立外网MCP验证准备与板端只读排查（2026-10-20，本机完成）

本轮未新建入口，未改试验“板端initialize失败即关闭”或生产Funnel生命周期。目的为下次提供真正独立的MCP验证路径，而不是继续把板端自检当所有网页客户端的可用性。

### 板端路径只读发现

确认当前HTTP/HTTPS代理均为本机HTTP代理、无userinfo；对应进程为mihomo。仅本机GET控制API的configs/rules，认证信息只在内存使用，不显示/保存原配置、节点、订阅或secret。第一次rules响应超过1MiB导致解析失败，随后明确限制到4MiB后解析9817条规则，未增加持续采样或修改日志级别。摘要在私有development-checks/stage6-proxy-readonly.json。

当前为rule模式、IPv6开启；匹配目标主机名的DomainKeyword候选规则指向配置中的策略，最终Match也是配置策略，未找到直接匹配该主机名的显式REJECT，未见RuleSet条目。**不能排除此前IP/GeoIP规则的命中，也不能还原实网失败时选择的出口。** 此快照是关闭后的配置观察，不冒充活跃连接记录或修复证据。未修改代理选择、DNS、路由、信任或系统服务。

CONNECT200只说明代理建立隧道阶段成功，不能说明后续TLS握手成功；IPv6开启本身也不是根因证据。下次如要定位代理链路，应在明确授权的活跃窗口内按确切目标host/时间采集最少的连接元数据，不保存其他流量或原始日志。当前没有足够依据做网络配置修复。

### 独立SDK只读验证器

新增 `scripts/mcp-readonly-check.cjs`，需要本项目检出环境、Node24+及已有SDK依赖。**它是客户端，不创建Funnel/服务、不读取默认工作区配置、不启用任何工作区。** 只有在已有且获准的合成只读窗口内运行，不能用于延长窗口。

- 只接受stdin中的完整 `https://<node>.<tailnet>.ts.net/mcp/<64位小写hex>`；拒绝userinfo/参数/片段/额外路径/非HTTPS及在argv传地址。输入最多2048字节、10秒，报告不含URL/token/响应正文/原始异常。
- initialize→发现→connection_info/workspace_info。名称必须是 `Synthetic managed Funnel acceptance`，write/commands/shell/desktop=false，commandMode=disabled且hostShellAllowed=false；不符则在目录/文件读取前拒绝。此名称检查是防误用，不代替服务认证/权限。
- list_directory包含README.md/hello.txt；验证hello.txt完整中文emoji、missing.txt的isError/ENOENT/requestId，再读同版本、结束会话、新会话读回。仅四个只读工具，没有写入拒绝测试或Shell调用；意外isError仍判失败，不因附带看似有效的数据而伪通过。
- SDK工作总期限30秒、普通HTTP/RPC5秒；SSE仍由transport与总期限控制。成功时主动终止两个自己的远程MCP会话；失败关闭客户端、报告失败，不自动重试工具或撤销凭据。`clientsClosed`不是Funnel已关闭或凭据已撤销证明。
- 记录客户端startedAt/finishedAt、远端version/sourceId、requestId、内容SHA及客户端自身/复用诊断源码hash。起止时间取运行机器的时钟，仍需用requestId关联远端审计，不能当机器时钟已同步的证明。`clientRepositorySourceId`属于运行验证器的检出版本，`remoteSourceId`来自远端connection_info，不能混为一谈。
- CLI证据标记https-mcp-sdk-client，networkLocation固定not-attested：程序不能证明自己运行地点。另一台无Tailscale的独立外网机器执行并记录来源才是外网证据；板端执行或让Agent经MCP run_command运行仍是板端证据。测试替身会明确标local-integration-with-test-hooks。

以下只在**另一台独立外网机器的私人终端**、已授权的合成窗口中操作；地址不要放进shell历史或聊天，不在板端冒充外网执行。本轮没有实际运行这段实网操作：

```bash
node scripts/mcp-readonly-check.cjs --help
IFS= read -r -s -p 'Synthetic MCP URL: ' lb_trial_url
printf '\n'
printf '%s\n' "$lb_trial_url" | node scripts/mcp-readonly-check.cjs --synthetic
unset lb_trial_url
```

输出成功需要实际七项流程检查及会话终止，退出0；SDK/权限/领域错误失败退出1，输入/选项拒绝退出2。保留完整脱敏JSON、实际机器/网络来源、运行时间，与服务审计requestId对应。自检成功也不自动批准生产部署。

### ChatGPT网页的对应只读提示词

这段提示词待新的具体合成窗口和私人终端取址后再使用；当前入口已关闭。网页Agent无需也不应通过板端Shell运行上述脚本。

```text
仅测试当前连接插件的合成只读工作区，不切换其他插件。
先调用connection_info和workspace_info：名称必须为Synthetic managed Funnel acceptance，
write/commands/shell/desktop必须全false，commandMode=disabled，hostShellAllowed=false。
若不符立即停止，不读取目录或文件，不要求增加权限。
依次调用list_directory(path=".")、read_file(path="hello.txt")、
read_file(path="missing.txt")，再读hello.txt验证内容和版本与首次一致。
预期hello.txt有“LocalBridge synthetic Funnel acceptance”和中文emoji；
missing.txt应isError=true、领域码ENOENT，并有requestId；错误后仍应能读取hello.txt。
不要写文件、执行命令、调用Git或访问其他路径；不要在报告展示连接URL或token。
只报告实际工具结果、服务version/sourceId、每项通过/失败、requestId及未完成项。
网络或工具失败时保留错误，不声称重连/会话恢复已通过，不自行重试修改类操作。
```

网页提示词只覆盖该对话的工具流程；独立会话/重连需要实际新会话或上述SDK证据，不能让模型用口头“已重连”代替实际操作。

### 本机回归与待评审的外网联调模式

针对性7/7（3.2秒）：真实loopback HTTP/MCP官方SDK与模拟HTTPS出口，验证只读工具白名单、七项流程/两会话、错误恢复、配置与文件不变；非合成工作区提前拒绝、真实停用404、初始化502、总期限不重试、isError不伪成功及输入/输出脱敏。没有运行真实Funnel或独立外网SDK。命令：

```bash
nice -n 10 node --test --test-concurrency=1 test/mcp-readonly-check.test.cjs
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
npm run check
git diff --check
```

全量串行233/233通过（135.3秒，失败/跳过0）；随后仅补客户端起止时间字段，最终针对性7/7通过（3.5秒），未重复全量。`npm run check`与`git diff --check`通过。私有development-checks/stage6-independent-{target,target-final,full,check}.log保留日志。

**下一步方案，尚未实现/生效：** 新增可选的外网只读联调模式，默认自动模式保持。启动前真实路径/权限/loopback SDK失败仍不公开；只使用独立合成只读配置和原身份/归属检查。公开后板端公网health/initialize只记诊断，供ChatGPT或独立SDK完成实际流程；原绝对最多8分钟/预留收尾、控制组、权限撤销、stop/panic/到期/归属安全异常仍关闭，不自动续期或恢复。取址信息仅写本机保护的600文件/私人终端，不能进普通日志；人工health反馈不能替代SDK/工具证据，未测或失败照实保存。

这会改变板端网络失败时的提前收尾行为，按此前约定应**先评审是否允许仅本机实现可选原型**，本机通过后再单独评审新的短期公开窗口。不得因新增客户端验证器就自动切换模式、开放公网、修改生产unit/linger或进入Stage6-B/C。原试验脚本/启动器仍按现有失败即关闭运行。

## Stage6-A第三次真实试验：独立外网health通过，公网initialize仍重置（2026-10-20，已关闭）

owner明确授权新的单次最多10分钟，且可即时配合外网观察。trial `stage6-e712833d-728a-4437-bf54-005d2681509c`，原北京时间09:31:19开始，09:33:19关闭，总120.5秒；所有尝试沿用同一截止，没有重新计时。实际SDK服务sourceId为 `sha256:d7eff6e67fe3a891ed0c0137572db5432cc0787c1b3f06ec63aab3a6470de246`，三脚本hash与metadata/报告完全一致，无hooks。

### 准备阶段发现与修正（ISSUE-TF-05）

原私有daemon在线、身份/状态/空规则/网络偏好预检通过。首次控制器在尚未创建临时单元/公开入口时退出：扫描/proc循环的 `proc` 是Path，复用分支却在后续检查中取 `proc.pid`，误当作创建分支的Popen。此前仅测existing_owner函数，未跑完整main，未覆盖此引用。

修正跨分支身份检查使用已验证的 `owner['pid']`，扫描变量改名避免混用，保留新建分支自己的Popen。初次metadata与失败记录保存；一次性续跑器绑定**同一trial/原startedAt/deadline**，540余秒余量内继续，不新建窗口、不重启daemon。实际执行后控制器源码按原hash归档至trial的controller-executed.py；不把运行后的修正版当成当时执行的版本。

补充私有 `tailscale-lab/stage6-controller-local-check.py`，加载定义而不执行真实入口，使用临时文件和可控/proc视图/socket/systemd/CLI运行完整复用main，覆盖从准备、unit计划、报告读回到最终身份检查。通过后仍明确为控制流程替身；本轮真实unit另有实际属性证据。控制器异常增加白名单errorType，不打印原message/stack。未改变生产管理器或服务停止语义。

### 实际结果与证据分类

| 阶段 | 结果 |
|---|---|
| 私有daemon/临时unit | verified-reuse，原身份保持；真实RuntimeMaxUSec=8min、KillMode=control-group、Restart=no。 |
| loopback官方SDK | 八项通过：发现/权限/中文/ENOENT/写入拒绝/恢复/新会话/无效token。 |
| 初次Node/curl对照 | 09:32:21–22在Foreground存活时并行，Node ECONNRESET，curl35，均无成功health。不是独立外网证据。 |
| 活跃期间TLS补充 | 单次curl显示代理CONNECT200，之后SSL_ERROR_SYSCALL，源站HTTP0、curl35。仅能定位到代理隧道建立之后、源站HTTP响应之前；握手未完成时ssl_verify_result不能当证书有效或无效证明。没有绕过代理或关闭TLS。 |
| 后续板端health | 多次重置后某次GET200/JSON匹配，在原预热内通过。并非板端永久不可达，单次成功也不说明链路稳定。 |
| 公网官方SDK | `failedPhase=public.connect-first`；initialize POST约607ms便ECONNRESET，未收到HTTP响应头。未发现公网工具/调用，未到自己的CLI中断与重连。不是5秒超时，不用增加超时掩盖重置。 |
| owner独立外网 | 按无Tailscale外网浏览器问题操作，确认关闭前看到LocalBridge-Linux健康JSON；回复到达时已关闭，随后明确实际观察在09:33:19前。是owner确认的观察区间，不是精确请求时间或外网MCP/网页插件调用。 |
| 凭据与关闭 | 停用本次凭据、本机旧会话/新initialize两项404，规则为空/锁释放，18794关闭，unit inactive/MainPID0，独立核对控制组0进程，合成目录清除、审计无token。无公网成功会话，因此不声称公网撤销404。 |
| 环境与外部关闭 | 原workspaces/unit文件及网络摘要一致，daemon身份/偏好保持，QA不启用；owner再次以独立外网无痕确认不可达或不再返回JSON。没有新公开或持久unit/linger变更。 |

TF-14更新为：**入口在owner外网至少一次可达，板端HTTPS请求间歇重置；根因仍未定位。** 这支持先查板端回访/代理路径，不能把入口、代理或MCP实现某一项直接定罪，也不能认定外网长期稳定。生产适配器已有“自检失败保留URL并标degraded”、`lb url`提示可达性未确认的行为，无需为这次结果伪造healthy或修改权限。

### 证据、回归及下一步

私有 `~/.local/state/localbridge-linux/tailscale-lab/trials/stage6-e712833d-728a-4437-bf54-005d2681509c`：metadata-initial.json/prelaunch-failure.json保留首次发布前错误；metadata.json、preflight.json、unit-started.json、stdout.json/stderr.log、final-result.json记录实际运行；live-tls-summary.json、owner-live-observation.json、closure-summary.json记录两侧观察及收尾。控制器/source日志均700/600，未展示令牌或完整MCP地址。SDK内部trialId为50b0788d-a5a0-4c01-b873-e38565a9ef80，与外层控制器trialId不同，按同一私有目录关联。

本轮仅改私有启动器与记录，服务/三份验收脚本未改，未重复此前226/226本机全量。新增完整复用控制流程替身测试与控制器语法检查通过，`git diff --check`通过；实际loopback SDK、真实公网health、公网initialize失败、owner观察、外网关闭证据分开记录。可重复本机命令：

```bash
python3 ~/.local/state/localbridge-linux/tailscale-lab/stage6-controller-local-check.py
git diff --check
```

下一步：先只读排查板端现有代理/出口/DNS/TLS路径，不改全局网络、不延长已关闭窗口。设计**独立外网真实MCP只读验收**，把板端自检与外部可用性分列；当前验收器在板端initialize失败立即关闭，若要在此失败后仍有界保留入口供ChatGPT联调，需要先评审明确的短期模式、绝对截止及撤销/急停方案，再取得新窗口授权。不能把owner health成功改成SDK成功，不能跳过公网MCP/重连/撤销直接常驻或切换生产。

## ISSUE-TF-05：已有私有daemon的复用预检与源码溯源（2026-10-20，本机开发完成）

本节沿用ISSUE-TF问题编号，与验收矩阵的TF-15场景编号分开。旧短期启动器见到任何tailscaled就拒绝，无法直接用于上次保留在线的私有实例；同时只记录主验收脚本hash会遗漏新health工具的版本。本轮仅补齐这两个准备问题，**不把它们当公网ECONNRESET的已确认根因**。TF-14仍待新的实网证据。

### 只读预检

新增 `scripts/funnel-trial-check.cjs`，复用生产Funnel的路径/状态/规则检查，但不获取lease、不创建入口或启动/结束任何进程。检查：

- 显式CLI/socket、私有canonical目录及文件权限；加载现有配置只用于检查凭据目录与工作区不交叉，不输出root/token。
- `daemon-owner.json`与当前/proc的PID、bootId、startTicks、UID、真实可执行文件匹配；进程参数必须精确指向同一私有userspace daemon、state/socket/statedir，且无额外网络配置参数。
- 状态私有且非符号链接；Running/Online、期望节点origin、空规则。任何归属锁（包括看似旧锁）都停下来交给本机复核，不擅自删锁或结束历史PID。
- CorpDNS/RouteAll/RunSSH=false、无出口节点/广告路由，Funnel能力明确存在；完成后再核验在线节点及进程身份，未知即拒绝。

实际CLI只读检查曾返回能力未验证，核对真实1.104.1字段后发现短名 `funnel` 存在于Capabilities/CapMap。现同时支持确切短名及URI形式，不做模糊匹配；缺失、相似名称或错误类型仍拒绝。是本轮预检代码的兼容修正，没有开启新能力或改账号策略。

本机只读命令（不会开放入口）：

```bash
LB_TAILSCALE="$HOME/.local/opt/tailscale-1.104.1/tailscale" LB_TAILSCALE_SOCKET="$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock" node scripts/funnel-trial-check.cjs --origin https://localbridge-rk3588-lab.tail71b277.ts.net
```

当前实际返回 `TRIAL_READY_FOR_REVIEW`，全部检查通过；`changesApplied=false`、`authorizationGranted=false`。该结果是快照，不是授权、网络连通性证明或持久锁；正式启动前仍须重新核对，运行时也保留原Funnel严格检查。实例不存在、身份过期或配置改变时只报告拒绝，由本机根据新授权决定恢复，不能由预检自动修复。

### 试验报告和私有控制器

`funnel-trial.cjs` 的最终报告新增 `provenance`：服务sourceId以及trial、health-check、trial-check三份脚本的SHA-256。下次metadata保存相同三份hash和控制器自身hash，启动前及收尾核对，源码不一致不能报告该版本验收成功。hash是运行时文件快照，不是签名或源码冻结；本机开发期间不得同时改动正在验收的代码。

私有 `~/.local/state/localbridge-linux/tailscale-lab/stage6-run.py` 已本机适配，未加入生产路径：

1. 开始先要求新的窗口确认值 `LOCALBRIDGE_STAGE6_WINDOW_ACK=I_APPROVE_ONE_SYNTHETIC_READ_ONLY_WINDOW` 以及 `LOCALBRIDGE_STAGE6_EXTERNAL_READY=1`，任一缺失在文件/进程操作前拒绝。这些门槛只防误操作，**不代替owner对本次公网窗口的明确授权**，不能由普通“继续开发”自动设置运行。
2. 有实例时只接受唯一进程，经新预检、owner/proc二次匹配后复用，不重启该daemon；多实例/未知身份拒绝。无实例时保留原同一私有身份恢复分支，仍不得按旧PID操作、改路由/DNS/SSH或新登录。
3. 原10分钟总截止从开始算，不因准备/重试续期；unit固定8分钟、控制组回收、无自动重启。启动unit前必须剩余至少500秒，否则不发布；外层提前30秒进入必要的停止收尾，仍只作用于本次确认的InvocationID。
4. 保留私有700/600取证目录、独立合成只读配置和原撤销流程；metadata与报告对照三份脚本，最终还检查网络/原配置/私有进程身份/临时单元inactive且MainPID0/空规则/18794关闭/无新fixture。任一不一致都失败，不以health成功掩盖其他问题。

本轮只通过无授权与外网未就绪两条真实拒绝路径验证（不启动daemon或unit），并用临时文件/可控函数检查无实例、可复用、PID过期、多实例四分支；控制器语法已检查。**新复用分支的实际systemd/公网链路仍未运行，不能标为实网通过**。原控制器副本以600保留在私有lab内。

### 回归结果与下一步

针对性16/16（34.0秒），包括新预检7项及验收器9项：精确身份/私有状态/参数、偏好/节点/能力格式、已有规则与锁、身份变化、错误脱敏、源码hash变化、真实/proc读取和CLI拒绝；原本机HTTP/SDK的权限、错误恢复、撤销和限期清理继续通过。测试中daemon身份/CLI输出采用可控替身，实际只读预检另记，不能冒充真实Funnel入口或systemd验收。

```bash
nice -n 10 node --test --test-concurrency=1 test/funnel-trial-check.test.cjs test/funnel-trial.test.cjs
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
npm run check
git diff --check
```

全量串行226/226通过（161.0秒，失败/跳过0），`npm run check`及`git diff --check`通过。私有日志：development-checks/stage6-reuse-{target,full,check}.log、stage6-reuse-live-preflight.json。

下一步需要owner可即时配合独立外网观察，并明确新的单次最多10分钟窗口。执行范围仍限18794合成只读MCP、原身份/私有daemon、临时用户单元/原期限；在活跃期间做板端Node/curl与外网对照，health通过后再自动SDK及一次自己的CLI中断/同域名重连，失败或完成即撤销。保留原服务/业务/QA/unit/linger/网络偏好。尚无新窗口，当前没有入口；生产常驻/期限策略与切换不在这次开发范围。

## TF-14后续开发：运行期间对照与实时通知（2026-10-20，本机完成）

此前两次实网仅有板端单一路径采样，关闭后的多客户端失败不能解释活跃入口。此次新增取证工具，**未宣称已修复公网重置，也没有重新开启Funnel**。MCP协议、工具、认证、生产健康判定和服务生命周期未改。

### 已实现的行为

`scripts/funnel-health-check.cjs` 仅GET指定HTTPS `*.ts.net` origin的 `/healthz`。拒绝userinfo、MCP路径、查询参数、片段、端口覆盖及其他主机；不接受完整插件URL。Node和curl并行，记录同一次采样的起止时间、各自耗时、HTTP状态与 `service=LocalBridge-Linux` 是否匹配。网络失败仅留白名单错误码或数值curl退出码；不输出响应正文、stderr、代理地址或原异常。未收到HTTP响应不会伪造HTTP状态。

Node连接/正文共5秒；curl `--max-time 5`、`--connect-timeout 3`，父进程6秒超时回收，取消信号传给两者；正文上限32KiB。curl首参数 `-q` 忽略curlrc，避免配置偷偷开启跳转或 `insecure`，两者不跟随重定向，沿用现有代理和信任设置。检测到Node关闭TLS验证则拒绝。未安装curl记录 `client-unavailable`，不自动安装。该脚本不读工作区或令牌，不管理daemon/规则/服务，也不改变代理、DNS或路由。

`scripts/funnel-trial.cjs` 在本次Foreground规则已建立时进行一次上述采样，结果放在最终 `healthComparison`，证据标识为 **same-host-http-clients**；仍需Node健康路径通过才开始官方SDK。curl成功、规则存在、owner浏览器成功均不能单独把SDK判为成功。原health预热、8分钟绝对期限/预留收尾、撤销及失败关闭不变，无等待人工输入或自动续期。

CLI实时往stderr写出一行一个JSON事件；stdout保留最终JSON报告。事件限于：

| 事件 | 用途与边界 |
|---|---|
| `ingress-active` | 规则建立，含无令牌healthUrl、trialId、at/deadline。表示可开始外网对照，**不代表已可达**。 |
| `health-comparison` | 本机Node/curl同次采样摘要，不含URL/正文/凭据。 |
| `closing` | 正在撤销；从此不再把后续浏览器结果记为运行期间证据。 |
| `closed` | 清理状态、后端/fixture结果；cleanup未知仍失败，不据此伪造外部关闭验证。 |

同一trialId关联事件与最终报告。观察回调异常不阻止收尾。标准输出/错误仍由临时单元的私有控制器以700/600保存，不转发原始daemon/CLI日志到聊天。仅无令牌的health事件可脱敏分享。

### 下次真实试验的具体步骤（仍需新的窗口授权）

1. **启动前**约好owner可即时使用未连接Tailscale的手机流量/独立外网无痕浏览器；准备好无token健康URL。没有可用外网观察渠道时先不重开，避免再次只收集板端失败。保留原最多10分钟外层/8分钟临时单元控制组、无自动重启和原业务/QA配置边界。
2. 启动器先核对当前boot及daemon真实进程标记；若daemon仍在线，复用前须验证身份、socket、偏好、空规则及无其他归属，**不可直接重跑旧的“必须无daemon”启动器或按历史PID结束进程**。私有控制器的适配与生效操作属于真实试验准备，不能因已有开发自动开始公开。下次metadata应同时记录trial与health-check两个脚本的SHA-256；仅服务sourceId或旧的单脚本hash不足以标识本次诊断代码。
3. 观察私有stderr中的 `ingress-active` 后立即提示owner打开其中无token `/healthz`；同步自动保存Node/curl采样。记录外网的实际观察时间、成功JSON或失败类型、未连接Tailscale及观察来源；只分享service/version等非敏感字段，不需要完整插件URL。窗口可能因失败而提前关闭，health预热最多100秒；必须在 `closing` **之前**得到外网观察，之后的结果单独标为关闭复查。
4. 如有独立Linux外网机器，可在那台机器运行相同只读脚本：`node scripts/funnel-health-check.cjs https://localbridge-rk3588-lab.tail71b277.ts.net`；这不会创建入口，但依赖Node24+/curl及该机器网络。板端手动运行相同命令仍是板端证据，不能叫独立外网。CLI两项都健康才退出0；其余退出1，参数/TLS拒绝退出2。
5. 外网可达而板端不通，优先排查回访/代理；两侧均失败才进一步检查入口/TLS/注册，仍不凭一次观察确定根因。外网未回报、时间不符、浏览器缓存或观察工具受限均列未验证。浏览器GET成功只证明健康路由，之后仍需真实公网MCP初始化、工具调用、同身份重连与撤销证据。
6. 按原绝对截止或失败提前撤销。核实自己的规则/归属锁、端口、临时控制组、凭据和合成目录；条件允许再由owner外网无痕复查关闭。结果仍区分本机404、实网404与无法连接。

### 本机回归与限制

针对性14/14通过（34.8秒）：新健康检查5项、验收器9项。覆盖域名/路径/凭据拒绝、TLS约束、并发、Node reset/curl成功分歧、非服务JSON与HTTP错误、正文上限、curl缺失/错误脱敏、取消；实际本机MCP/官方SDK通过模拟Funnel出口验证进度关联、观察异常后的清理、Node失败不跳过SDK门槛、不延长窗口，以及原撤销/错误恢复。curl结果在这些测试中由可控替身提供，没有调用真实Tailscale或冒充公网HTTP成功。

```bash
nice -n 10 node --test --test-concurrency=1 test/funnel-health-check.test.cjs test/funnel-trial.test.cjs
nice -n 10 node --test --test-concurrency=1 test/*.test.cjs
npm run check
git diff --check
```

全量串行219/219通过（145.3秒，失败/跳过0），`npm run check`、`git diff --check`通过。日志保存在私有 `~/.local/state/localbridge-linux/development-checks/stage6-live-comparison-{target,full,check}.log`。当前TF-14仍是“部分确认/来源待验证”；本轮未改线上服务或开放公网，不把本机回归当真正实网修复。

## Stage6-A第二次真实诊断复测（2026-10-20，已关闭）

owner再次明确批准一个最多10分钟的新窗口，实际trial为`stage6-e5c328db-9231-49b3-b9c4-99bc6161443a`，123.1秒内提前关闭。沿用同一私有持久身份，不新登录/up，不动原服务/业务/QA或linger；实际临时单元RuntimeMaxUSec=8min、KillMode=control-group、Restart=no。新控制器的显式环境条目正常运行，本次没有首次试验的环境块启动错误。

服务sourceId=`sha256:ab29434fabf1992d652fb7a81dab2d4aba1b8b616c3242e916c51dbc7458bc01`；脚本SHA-256=`68d896ef16add64eac4affacd68fb75962cdf3b2e75962b78ab274f040f2ea3e`已在本次metadata记录，与诊断版一致，无hooks。下面是真实调用，不是本机213项测试的替代描述。

| 项目 | 结果与边界 |
|---|---|
| 本地环境 | daemon Running/Online、原身份核验、初始空规则、Funnel能力存在；既有DNS/路由/SSH偏好不变。 |
| loopback MCP SDK | 发现、权限、中文emoji、ENOENT、写入拒绝、错误恢复、新会话、无效token八项通过。 |
| 公网health | 预热窗口内未通过；保留的HTTPS GET trace均为fetch-error/TypeError/ECONNRESET，没有HTTP响应头。说明失败早于MCP协议处理，尚不能确定代理、出口、入口或TLS哪一环节造成重置。 |
| 公网SDK/重连 | health门槛未通过，没有开始公网initialize、工具发现或CLI受控中断；不能算SDK成功，也不能算SDK兼容性失败已复现。 |
| 凭据与入口关闭 | 凭据停用、本机旧/新404；无公网会话/公网404证据。CLI退出及规则为空、归属锁释放、18794关闭、临时单元inactive/MainPID0、控制组0进程、合成目录删除，审计无token。 |
| 原环境 | 网络和常规workspace/unit文件摘要与基线相同；原服务inactive，2个原工作区启用且QA false。私有daemon留在线，无Serve/Funnel规则；未创建持久服务。 |

本次私有证据位于`~/.local/state/localbridge-linux/tailscale-lab/trials/stage6-e5c328db-9231-49b3-b9c4-99bc6161443a`：metadata.json、unit-started.json、final-result.json；network-diagnostics.json和post-close-client-comparison.json是关闭后的只读排查。原始输出仍按700/600保护，不进入仓库，摘要不含令牌。

### TF-14：板端公网访问路径重置（部分确认，来源待验证）

该试验使用既有本机HTTP代理；代理变量大小写一致、未包含userinfo、NO_PROXY未匹配该主机。Node代理配置API已按实际安装版本源码核对，会设置fetch dispatcher及HTTP(S) agent；不是仅给普通http模块配置而漏掉fetch。daemon在线且具Funnel能力，但这些事实不能代替公网HTTP/MCP验证，也不能断定代理本身有错。

关闭后用Node/curl/Python在同一环境做TLS验证开启的HEAD对照：普通HTTPS参考站点三者都收到200；已关闭Funnel三者都未收到HTTP响应（Node ECONNRESET、curl35、Python URLError）。这排除“Node通用HTTPS完全不可用”，**不能证明活跃Funnel时三者都会失败**。关闭后查该主机DNS失败同样不用于推断运行时DNS。未清缓存、改全局代理、DNS、路由或TLS信任配置。

本次无服务代码改动，不在失败后自动重新公开或盲目增加超时；未重复已有213/213回归，文档diff检查通过。首次试验health成功但SDK失败，与本次health失败是两个不同观察结果，不能把二者强行合为一个已确认根因。TF-11/12/13已完成本机修复，实网完整SDK/同身份重连仍未放行。

### 下一次改用活跃入口双侧对照

先确认owner能用不连接Tailscale的独立外网浏览器及时访问无token `/healthz`，或有可用独立探测渠道。新的具体短期窗口内，在Foreground规则存在时同步记录板端Node与另一HTTP客户端、独立外网三方结果；外网工具受限或没有回报时明确标未验证。不能只在入口关闭后比较，也不再单纯重复相同板端路径。

外网通而板端不通，则先处理板端回访/代理路径，并分开表述“本机自检”与“外网可达”；两侧都不通，再定位Funnel入口注册/TLS及相关链路。所有诊断保持认证/权限/TLS验证，原服务和工作区不变。完成公网SDK、一次同域名重连及撤销后，才进入常驻与生产维护切换。当前窗口已经结束，下一次公开仍需明确新的范围和截止。

## Stage6-A首次真实试验及诊断修复（2026-10-20更新）

owner已明确授权一次最多10分钟的真实试验；2026-10-19执行并在105.4秒内提前关闭，以下是实际结果，**不是全流程通过**。恢复原私有userspace daemon/同一身份，初始Serve/Funnel为空，CorpDNS/RouteAll/RunSSH=false、无出口节点和广告路由，网络摘要未变。

首次systemd-run因`--setenv=NAME`（省略值）被板端旧systemd判为Invalid environment block，未创建有效单元/后端/公网规则。仅修正私有控制器为显式NAME=VALUE，在同一原截止内继续；本次代理地址已检查无userinfo，未输出参数值。今后不得假定`--help`成功代表运行时接受该环境块；代理若含凭据或查询参数，拒绝本次传参方法，另行处理，不能暴露在命令行或日志中。

实际临时单元`localbridge-funnel-acceptance-43727532-974.service`启动记录有RuntimeMaxUSec=8min、KillMode=control-group、Restart=no；未替换原localbridge.service，未改持久unit或linger。真实Funnel/HTTPS由新适配器创建，脚本没有hooks。服务源码快照为`sha256:ab29434fabf1992d652fb7a81dab2d4aba1b8b616c3242e916c51dbc7458bc01`，Node v24.21.0、SDK1.30.1；sourceId不包含试验脚本本身。

| 阶段 | 实际证据 |
|---|---|
| loopback SDK | 发现、只读权限、中文emoji、ENOENT和写入拒绝/requestId、错误恢复、独立会话读取、无效token404通过。 |
| 公网HTTPS | `/healthz`取得真实服务JSON。只证明该GET可达。 |
| 公网MCP SDK | `failedPhase=public-sdk`、`TRIAL_CHECK_UNAVAILABLE`，尚未写入public.discovery结果。原错误细节被丢弃，无法从此次证据区分initialize、initialized通知、tools/list及底层网络/响应问题。 |
| CLI受控中断/重连 | 未到达该阶段，不能报告通过。 |
| 凭据撤销 | 独立凭据停用、本机旧会话和新initialize均404。没有成功的公网会话和公网撤销404证据，不用本机或health代替。 |
| 关闭 | 规则为空、前台归属锁释放、18794无监听、临时单元inactive/MainPID0、自己的合成目录清除。原workspace/unit文件及网络摘要不变；原服务保持inactive。 |

私有证据目录`~/.local/state/localbridge-linux/tailscale-lab/trials/stage6-43727532-974c-40a9-a657-a215d48af139`保存final-result.json、初次未启动结果、实际unit属性及600日志，不含令牌的摘要可用于对照。没有把失败stdout覆盖成成功。本次整体success=false；未进行新的ChatGPT网页测试、Arena测试或生产命令测试。

### 代码核查后的确认问题

- **TF-11：重连探针竞态。** `src/funnel.cjs`原探针可能在自己的CLI退出、规则正常撤销后误报FUNNEL_ROUTE_CHANGED。精确mock先复现，再检查探针结果仍属于当前且未确认退出的CLI，新增两项回归；存活CLI规则缺失仍必须拒绝，已有foreign drift测试继续通过。Funnel文件18/18通过，修复已用于上述真实试验，但不能声称实网已验证重连，因为SDK更早失败。
- **TF-12：验收器截断SSE。** SDK在initialized后启动后台GET SSE；原通用fetch的5秒超时同时约束响应正文，会定时切断长流。现MCP GET由SDK transport及试验总AbortSignal约束，普通HTTP/POST和SDK请求仍为5秒，8分钟总期限不变。SDK后台SSE失败通常通过onerror通知，未必拒绝initialize/listTools，故它是确认的独立缺陷，**不能认定为首次公网SDK失败的唯一原因**。
- **TF-13：失败证据不够细。** 现细分连接、工具发现与各工具步骤；HTTP trace最多32条，记录允许的method/操作、状态、内容类型分类、响应头中是否有会话、耗时与白名单错误类别。SDK后台错误最多8条，仅保存允许的name、HTTP/JSON-RPC整数码和有限网络causeCode。没有URL、原始header/会话值、响应正文、params或异常message/stack。`response-headers`不等于SDK已成功解析；后台错误也不单独改变success。

新增本机测试覆盖错误数据脱敏/trace容量和未知RPC名、SSE超过5秒仍活且能被transport/总期限取消，以及HTTPS健康成功而initialize502时保留精确失败阶段并安全清理。普通HTTP仍按5秒终止，没有为“通过”延长全部超时。

| 验证 | 实际结果 |
|---|---|
| 首组`nice -n 10 node --test --test-concurrency=1 test/funnel-trial.test.cjs test/funnel.test.cjs` | 25/25通过，30.4秒；之后补充的502/transport取消用例纳入下面最终全量。 |
| 最终`umask 077; nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` | 213/213通过，137.4秒，失败0、跳过0，含Funnel18项、验收器8项；真实本机HTTP/SDK及替代CLI/出口，不能当新公网复测。 |
| `npm run check`、`git diff --check` | 通过，诊断代码最终版已覆盖。 |
| 私有持久日志 | `~/.local/state/localbridge-linux/development-checks/stage6-diagnostics-target.log`、`stage6-diagnostics-full.log`、`stage6-diagnostics-check.log`，目录700/文件600。 |
| 当前设备状态 | 原服务inactive/MainPID0、6793/18793/18794关闭、2个工作区启用且QA false；无tailscaled，不恢复旧daemon或扩大范围。 |

诊断版`funnel-trial.cjs`的SHA-256为`68d896ef16add64eac4affacd68fb75962cdf3b2e75962b78ab274f040f2ea3e`。下一次获准启动时，私有控制器会把当时的脚本摘要写入该次metadata，用来区别服务sourceId没有覆盖的试验脚本；它是源码指纹，不是部署或依赖证明。私有启动器也已修正为旧systemd接受的显式环境条目，并在有userinfo/query等敏感代理参数时拒绝直接传参；这里只准备代码，未重新执行公开。

### 当前状态与下一步

设备今早重新启动，当前owner记录不属于本boot、没有tailscaled进程，原MCP及三个端口均关闭。本轮仅核验，不恢复daemon、不按旧PID操作；原无token HTTPS health复查没有取得健康JSON（URLError，TLS验证开启），不是一次新公开，也不等同独立外网MCP验证。首次关闭时的空规则证据与重启后的daemon不可查询状态分开记录，不以“查询失败”推断当前CLI配置为空。

先完成本机诊断回归，然后以**新的明确短期窗口**复测同一合成只读链路，优先查看公网initialize/通知/listTools的HTTP trace和安全错误码。恢复同一私有daemon、使用临时控制组，整个窗口仍有界，完成或失败立即收尾；旧10分钟授权不自动续期，不恢复生产/业务/QA或启用linger。通过完整SDK、同身份重连和关闭后，才评审Stage6-B/C。下面的准备与启动命令是首次试验前的历史范围，不能据此重新公开。

## Stage6-A验收工具与首次试验方案（2026-10-19，历史）

owner要求继续下一步开发时形成以下可重复验收工具及本机测试。**此为首次确认前的历史方案；该窗口后续已授权并执行，实际失败与关闭见上方最新记录。** 不修改原localbridge.service、常规工作区、停用QA、原Cloudflare或linger。

### 已完成的开发

`scripts/funnel-trial.cjs --run`只接受本机显式`LOCALBRIDGE_FUNNEL_TRIAL_ACK=I_UNDERSTAND_SYNTHETIC_READ_ONLY_FUNNEL_TRIAL`；缺失或参数不符时在文件创建/daemon查询前拒绝，`--help`无公开副作用。此确认值仅防误启动，不替代owner的阶段授权。脚本始终自己创建700合成目录和独立TTL配置、空全局Skills，不接受真实项目路径；临时数据在`/home/cat/mcp/.lb-funnel-trial-*`，凭据/审计位于其private子目录、与共享synthetic目录分离，最终仅删除自己生成的整个目录。

调用链为现有`initPublic`→真实路径预检→私有Funnel只读prepare→现有server.start→loopback官方SDK→新Funnel.start→有界HTTPS预热→公网SDK→仅结束自己的CLI→同身份重连→再次SDK。保留bridge对publicReadOnly配置的拒绝，没有借试验放宽生产bridge或重构权限。此脚本组合的是新Funnel与原短期只读服务，**不等于生产runBridge/lb/systemd全流程已验收**；原bridge的panic/期限协作仍有Stage5本机证据。

SDK检查发现/权限、hello.txt中文emoji、missing.txt领域错误及requestId、拒绝修改本次合成hello.txt、错误后原内容/版本恢复、独立会话读回、无效凭据404。工具数量不写死，但必须包含核心能力且不能出现命令/桌面工具。原8分钟TTL从创建前计时，预热/重试不续期，预留20秒收尾。结构化结果分开记录credentialRevoked、各会话404、cleanup、backendClosed和fixtureRemoved；原始SDK错误、路径token、管理链接不进入结果。生产CLI无测试hooks入口；单元/集成的hooks结果明确标为`local-integration-with-test-hooks`。

CLI沿用bridge的`setGlobalProxyFromEnv`（可用时）处理已有环境代理，不输出代理值；临时单元也设置NODE_USE_ENV_PROXY=1。不修改机器网络或创建新代理配置；若用户manager没有实际需要的代理环境，应在获准试验启动时显式继承已有变量，不能打印含凭据的URL。无ACK/帮助命令不执行此步骤，代理配置错误也只返回脱敏失败。

收尾先停用独立凭据，分别请求本机、首次HTTPS及重连HTTPS会话的旧会话/新initialize（最多6项404证据）；不把超时或连接失败写成404。然后关闭SDK客户端，并行结束自己的Funnel及后端，规则未知保持warning/失败，不执行reset/down/off。SDK失败、SIGINT/SIGTERM/SIGUSR1、期限都走同一收尾；无作业/宿主Shell，因此本轮不声称验证了长命令或生产panic。临时数据/配置删除，脱敏JSON由调用者放在私有日志目录，未新增通用任务工作区基础设施。

真实路径集成暴露Stage5新建src/funnel.cjs、src/tailscale.cjs实际为664而被正式预检拒绝，已仅改这两个新文件为644；未改全局umask或放宽权限规则。初版试验错误码提取会把带解释的PUBLIC_*错误降为泛化错误，已仅保留白名单代码前缀及失败阶段。测试准备短TTL必须覆盖真实源码/依赖扫描耗时，过期前未到publish也不能迟发入口。

### 本机验证（不是新公网验收）

- `umask 077; nice -n 10 node --test --test-concurrency=1 test/funnel-trial.test.cjs`：最终5/5通过，16.0秒；真实预检、临时HTTP和官方SDK，Funnel规则/CLI为替身、HTTPS请求映射回loopback。覆盖正常SDK+重连+六项撤销404、确认/参数拒绝、准备期间到期无晚发、未知清理不能成功、CLI/代理异常脱敏和环境恢复。
- `umask 077; nice -n 10 node --test --test-concurrency=1 test/*.test.cjs`：208/208通过，136.5秒，失败/跳过0。全量后只补CLI沿用bridge代理设置与对应拒绝/脱敏断言，已重跑上面的最终5/5，未重复全量。`npm run check`、`git diff --check`通过。
- 日志位于私有`~/.local/state/localbridge-linux/development-checks/stage6-preparation-full.log`、`stage6-preparation-target-final.log`及`stage6-preparation-check.log`。当前服务源码快照`sha256:8ed83ee47b127c6790178e80878ddc85e57d2701b1cad0fd70491162747e36c7`不包含脚本本身，不等于Git提交或依赖证明。
- 原服务仍inactive/MainPID0，6793/18793/18794无监听，2个原工作区启用、QA false。未启动已安装Tailscale、未操作真实systemd单元、未进行公网HTTP或网页测试。上述sourceId与本机检查不能当真实公网交付。

### 待确认的真实试验：最多10分钟，不切换生产

1. 恢复原同一私有userspace daemon及持久身份。先核对当前boot/PID/tick/exe，不能按旧PID操作；保留原userspace/无路由/DNS/SSH参数，不调用up或新登录，若需重新登录则停下由owner私人终端处理。socket仍须600、私有父目录700、真实state也在既有受保护state树。已有/未知Serve或其他试验单元活动则拒绝。
2. 创建**仅本次的临时用户单元**`localbridge-funnel-acceptance.service`（非原服务、非持久安装）：RuntimeMaxSec=480秒、TimeoutStopSec=15、KillMode=control-group、Restart=no、UMask=0077。原daemon留在该控制组之外，维持身份，不创建daemon常驻服务。8分钟上限与收尾总计留在10分钟窗口内；外层控制过程到期核对并只停止本次单元。独立node运行不能保证父进程SIGKILL后CLI自动结束，所以真实试验须有这个控制组边界。
3. 新脚本只发布`127.0.0.1:18794`上的合成只读MCP；使用显式私有socket，HTTPS443固定域名，拒绝已有/未知规则。完成自动SDK和一次自己的CLI中断/重连即提前关闭，不等待窗口耗尽。无完整URL输出，本轮无网页等待窗口；ChatGPT网页证据不沿用为新脚本已测，可在后续明确窗口再验证。
4. 最后独立核对规则为空、18794关闭、原服务仍inactive、2个原启用工作区与QA停用不变、临时单元退出且无自己的CLI遗留。保留同一daemon身份，不删除state。若规则查询未知或有外来配置，关闭自己的后端并记录失败，不清除外来规则、不声称完全撤销。

经上述范围明确确认后才可使用以下命令；这些环境值不含token：

```bash
systemd-run --user --quiet --collect --wait --pipe \
  --unit=localbridge-funnel-acceptance \
  --property=RuntimeMaxSec=480 --property=TimeoutStopSec=15 \
  --property=KillMode=control-group --property=Restart=no --property=UMask=0077 \
  --setenv=NODE_USE_ENV_PROXY=1 \
  --setenv=LB_TAILSCALE=/home/cat/.local/opt/tailscale-1.104.1/tailscale \
  --setenv=LB_TAILSCALE_SOCKET=/home/cat/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock \
  --setenv=LOCALBRIDGE_FUNNEL_TRIAL_ACK=I_UNDERSTAND_SYNTHETIC_READ_ONLY_FUNNEL_TRIAL \
  /home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node \
  /home/cat/mcp/LocalBridge-Linux-RK3588/scripts/funnel-trial.cjs --run
```

失败先保留脱敏结果与清理状态，不反复重启/延长授权窗口。控制组强杀可回收本次进程，但SIGKILL不会执行JavaScript finally，可能留下小型合成目录；只能在核实本次归属后清理，不glob盲删。此轮只能证明短期新适配器数据通路与撤销；生产常驻、退出登录保活/linger、无期限公开及长期网络表现仍属于Stage6-B/C的单独决策。

## Stage 5本机开发记录（2026-10-19，未部署）

owner明确批准仅本机开发和隔离回归，已实施独立适配器与管理入口。此节覆盖下面历史草案中的“未实现”描述；不把源码支持等同于生产部署。

| 文件 | 实际修改 |
|---|---|
| src/funnel.cjs | 独立前台Funnel状态机、私有socket/凭据位置/可执行校验、精确Foreground规则识别、归属锁与启动tick、固定身份重连、有界stop及cleanup-warning。 |
| src/tailscale.cjs、scripts/tailscale-check.cjs | 共享只读检查进入服务sourceId及源码权限扫描，保留原helper导出和命令；未知形状继续拒绝ready。 |
| src/bridge.cjs | 新funnel模式，预检在监听前、预检后复查绝对deadline；停止后端与撤销并行，保留清理结果/stopReason/tunnelFailure。 |
| scripts/lb、scripts/funnel-check.cjs | 显式--funnel、只读预检/受管重启验证、私有参数安全写入unit、默认12小时/原deadline、停止与急停清理告警非零返回。 |
| test/funnel.test.cjs、test/lb-startup.test.cjs、package.json | 模拟配置/生命周期及真实本地进程/HTTP集成、CLI隔离回归，新增源码语法检查。 |

### 停止和重启的实际边界

新的Funnel.stop返回Promise，在本次CLI退出且所有Serve/Funnel规则为空时才标verified/off。默认10秒核实预算，无法读取状态、残留规则或子进程退出无法确认则warning；不reset外来规则。Bridge同时立即启动后端/作业停止，避免私有daemon查询阻塞panic。原Cloudflare.stop契约保留，未重构其实现；Funnel清理失败不再无条件覆盖成off，CLI退出78防止systemd重启循环重新公开。startup/归属异常会停止自己的MCP并保存脱敏原因；普通HTTPS健康失败只degraded，保留同一地址与当前作业。

归属锁在私有socket目录，600，含本次controller的bootId/PID/tick、子进程标记和Foreground ID，不含令牌。相同目录拒绝第二个在线控制器，已死亡的归属仅在配置为空时允许回收，PID重用按启动tick区分；未知/损坏记录、仍活着的旧CLI或清理告警需要本机检查，不盲杀历史PID或删未知记录。socket/状态目录须在`~/.local/state/localbridge-linux`已遮蔽子树，不能随意放在沙箱可读的其他宿主目录；代码校验socket目录，不能据此推断daemon实际state文件位置，后者须部署时核验。host Bash仍是服务用户身份，其既有权限边界不因本轮变更。

普通funnel-check/start要求无既有规则。正常restart当前Funnel则读取当前服务status和归属锁，核对MainPID/boot/tick/CLI/Foreground/host/port后允许通过只读预检，再执行既有maintenance和PUBLIC确认；stop完成后的第二次预检恢复严格无规则要求。不能简单跳过已有规则检查，否则会接管外来路由；也不能所有有规则都拒绝，否则正常重启永远失败。

仅显式--funnel [1–72]，默认12；不接受0，不更改named的0小时行为。systemd自动重启不能续期，沿unit原PUBLIC_UNTIL；本机显式lb restart通过PUBLIC重新确认后才生成新期限。Funnel的相对启动/清理等待用单调时钟。没有启动daemon、修改DNS/路由/SSH、enable-linger或创建在线unit；保留不含[Install]的手动启动策略。独立node调试的强制SIGKILL不能代替systemd控制组回收验证，生产crash/退出登录与原命令保活均未在本轮验收。

### 开发验证与证据分类

当前最终适配器/CLI针对性24/24；真实ChildProcess/execFile通过合成fake CLI验证PID/tick/Foreground锁、读状态、SIGTERM与退出，再以真实临时HTTP+沙箱sleep作业验证panic在查询无响应时仍停止作业/后端；其他覆盖已有/未知/外来规则、清理失败、取消启动和退避、地址不变、健康恢复、期限后不监听、漂移/启动超时关闭后端，以及Quick/Named兼容。这些都是本机单元/集成或mock测试，未调用已安装Tailscale创建公网规则。Stage4的实际公网证据属于旧试验控制脚本，不混称为本轮新适配器的真实公网验证。

期间设备重启使旧/tmp日志丢失，已在当前boot重新验证。中途测试误将unit注释“No [Install]”当实际段落，及fixture删除目录早于异步状态flush引发ENOTEMPTY；已改精确段落断言与先await stop再清理fixture。首次全量3个旧权限拒绝夹具在umask077下的mkdir755变为700，修正为只对自身夹具显式chmod755，安全实现未改变。一次后续全量202/203暴露panic集成测试的2秒等待短于既有SIGKILL宽限3秒；改用可控查询门闩，核实查询未结束时已请求终止且作业最终退出，保留killGrace/pipeGrace，未放宽生产终止策略。最终串行全量结果见下表。持久日志目录`~/.local/state/localbridge-linux/development-checks`为700、日志600，后续不依赖/tmp结果。

| 验证层次 / 命令 | 实际结果与限制 |
|---|---|
| 本机针对性：`umask 077; nice -n 10 node --test --test-concurrency=1 test/funnel.test.cjs test/lb-startup.test.cjs` | 最终24/24通过，27.1秒。模拟daemon/rules；部分使用真实子进程、HTTP与sandbox作业；systemctl仅测试替身，不更改在线unit。 |
| 本机全量：`umask 077; nice -n 10 node --test --test-concurrency=1 test/*.test.cjs` | 最终203/203通过，129.1秒，失败0、跳过0；含最后的严格重启身份检查与时序夹具修正。完整日志development-checks/stage5-full-final.log；旧失败日志保留，不覆盖成成功。 |
| 静态：`npm run check`、`git diff --check` | 通过。 |
| 原实例只读状态核对 | localbridge.service inactive/MainPID0，6793/18793/18794无监听，启用工作区2个、QA仍false。未启动已安装Tailscale或真实MCP服务。 |
| 新适配器真实公网与真实用户服务生命周期 | 本阶段未验证；留待另获授权的Stage6，不能用本机mock或Stage4旧控制脚本的公网证据代替。 |

本轮最终服务源码快照：`sha256:24de7a81e3783527f212fd38686c21406dd2d7012fe8b522f3477959ab8c2c83`，Node v24.21.0。sourceId覆盖src和package等运行源码，不是Git提交，也不证明CLI/测试文件或依赖安装内容。

### 下一步部署前门槛（未获本轮授权）

1. 在独立配置和专用目标上对新适配器进行真实公网start/stop/panic/重连检查，保留SDK及ChatGPT证据；不能直接重用未受控外部--bg规则。
2. 明确专用私有daemon如何启动/保留原身份及socket600，异常时按范围处理，不自动up/放大tailnet策略；本轮未恢复重启前的daemon。
3. owner选择生产有期限或以后显式手动停止策略、退出登录保活/linger，安排维护窗口与回退；之后才部署真实工作区和新的unit。新源码MCP工具/权限不变，不借切换新增授权。


## Stage 4执行记录（2026-10-19，网页联调与关闭完成）

用户在20分钟具体方案后回复“继续”，作为该阶段执行指令。只恢复原私有userspace daemon及身份，未创建系统服务/账号，未动原6793或启用QA。Running/Online、空Serve/Funnel，CorpDNS/RouteAll/RunSSH=false、无出口节点/广告路由；原MCP仍inactive。自己的新MCP/前台CLI设Linux父进程退出终止信号，另以绝对期限和配置TTL控制；不是生产生命周期实现。

trial stage4-eeee0bab-509a-4905-862b-d959ae22dcea：本机SDK发现12工具、中文读回、Schema兼容领域错误/写入拒绝、空全局Skills、独立会话重连读取通过。Funnel规则建立，但3次板端HTTPS MCP未成功；15.4秒内停用凭据、撤销规则、关闭18794并删除自己的合成目录。没有将连接URL交付为可用入口，没有减弱认证或证书校验。

后续试验沿第一次凭据的绝对截止UTC 2026-10-19T08:23:38.621Z（北京时间16:23:38.621），重试不能刷新20分钟授权。第二次trial stage4-3c5b70f8-2f69-414c-8eaf-ebacd1597718，增加最多100秒只读HTTPS就绪复查：早期多次SSLEOFError/errno8，随后取得真实healthz200，继续SDK握手/多工具/新会话验证。初次失败原因未确认，不武断归因ACME或MCP协议；外部web抓取工具仍不可访问，仅作为工具限制，询问owner独立外网结果。第二次真实HTTPS SDK第1次完整验证通过：无效token404、初始化/发现12工具、中文读回、领域码/requestId及写入拒绝、空全局Skills、2个独立会话读取一致。runtimeInstanceId=95d35085-e451-4775-8243-cc5c3a92d57c。owner独立外网也确认health JSON；这是人工外网HTTP证据，不当作网页MCP调用通过。

合成工作区总4273字节，包含hello.txt、unicode.txt、README.md，不复制业务项目。认证/审计在root外、600保护，全局Skills为空；MCP不具有命令/桌面权限，写工具保留现有Schema但执行拒绝。日志和原始配置不公开。生产入口、默认工作区与当前unit不变；不触碰共享默认Tailscale socket。


### ChatGPT网页实际结果与审计核查

owner在私人终端读取临时600 URL文件，按[官方接入说明](https://developers.openai.com/api/docs/guides/custom-mcp-server)添加/安装自定义MCP并在Chat对话使用本次插件。No authentication只表示不额外OAuth，后端仍校验路径令牌；URL未输出到聊天/Git。owner报告：

| 调用 | 实际反馈 |
|---|---|
| connection_info/workspace_info | 0.5.2-dev、体验9、Temporary Funnel read-only trial；write/commands/shell/desktop均false，commandsEnabled/hostShellAllowed=false、commandMode=disabled。 |
| list_directory/read_file hello.txt | README.md/hello.txt/unicode.txt；中文及emoji正常。 |
| read_file missing.txt | isError=true、领域ENOENT/filesystem、retryable=false、actionMayHaveCompleted=false；外层仍INVALID_ARGUMENT。 |
| 再读hello.txt | 内容与SHA版本一致，证明领域错误后能恢复。 |
| unicode.txt前5行 | 正确line001～005及中文emoji。未写入、执行命令、换插件或越界读取。 |

requestId=c4c96dc8-281b-4797-a48a-7b16dcc31a93在本次私有审计匹配到read_file的tool.requested/tool.error（outcome=rejected），匹配片段在私有owner-chatgpt-result.json保留。网页证据是owner明确回报，公网SDK由本机通过真实HTTPS执行，分别记录，不互相冒充。LB-003外层包装仍存在，但本轮恢复成功；没有新证据需要改服务错误契约，更不将isError改伪成功。

owner明确澄清INITIALIZE_REQUIRED来自直接浏览器地址栏GET，后来添加插件成功。实际GET对照loopback/公网均400/该错误，正确MCP握手通过；新增public.test.cjs有效GET400/无效GET404回归及CHATGPT_ARENA_MCP.md说明。该反馈是协议使用方式，不是隧道或插件故障。

### 真实关闭证据与覆盖范围

owner测试完成后提前停用本次独立凭据，仍运行的后端对原有效会话、新initialize分别实际请求：loopback旧/新404，真实HTTPS旧/新404，四项均通过。再结束自己的前台CLI并确认Serve/Funnel配置为空、Foreground0，关闭MCP；18794无监听，取址文件及本次合成目录/凭据配置删除。第二trial耗时843.5秒；首次15.4秒与重试仍受最初20分钟绝对deadline限制，没有延长。备用撤销watcher因已完成收尾退出，无残留测试命令。

板端用新直接HTTPS/Connection:close/Cache-Control:no-cache请求healthz返回URLError/TimeoutError，未取得健康JSON；owner独立外网无痕复查也明确回复“已无法访问或不再返回健康JSON”。新请求超时是关闭后预期，不作为运行中Bug。最终私有CLI为Running、funnelState=none/configurationPresent=false/Foreground0；原LocalBridge保持inactive/MainPID0，6793/18793/18794均无监听。可观测路由与DNS基线匹配；未改系统服务/linger或清除外来配置，私有daemon与原身份保留但没有公开规则。

| 用例 | 本轮状态 |
|---|---|
| TF-05 | 真实公网无效token404；未凭health200当握手。 |
| TF-06 | 官方SDK与owner网页只读权限/读取通过；SDK验证写入拒绝、无命令/桌面工具。 |
| TF-07 | 真实公网与本机停用对旧会话/新握手四项404通过；自然到期本机此前已验证。本轮未单独公网自然到期或轮换，不称完整覆盖。 |
| TF-08 | owner ChatGPT网页初始化/发现/只读多步骤与错误恢复通过；requestId服务审计匹配。 |
| TF-09/TF-10 | 本次明确只读、无作业工具，不执行命令归档/超时/跨进程保活测试；不能据此声称这些通过。 |
| 关闭 | 规则/目标/凭据/新HTTPS及owner独立外网均通过；生产panic统一管理尚未实现。 |

本轮13/13针对性回归（`nice -n 10 node --test --test-concurrency=1 test/public.test.cjs test/tailscale-preparation.test.cjs`，约1.7秒）、npm run check/git diff --check通过。新增代码仅test/public.test.cjs回归；原始CLI/控制器/私有证据不入仓库，最终聚合final-result.json不含token；历史181全量不冒称本轮执行。没有生产迁移，退出登录保活、公开期限策略、长期性能和Arena本轮验证仍未完成。


### Stage 5原评审草案（历史；本机实现见本文最新Stage5记录）

当前真实HTTPS MCP已可用，但不能将外部lab前台CLI等同于受管生产入口。源码核查：src/bridge.cjs目前只接受quick/named，创建Cloudflare专用Tunnel；stop调用同步tunnel.stop后直接写tunnel=off。对Funnel而言，“信号已发送”不等于watch/Foreground已撤销，所以不能只扩展模式枚举或替换可执行文件。

| 位置 | 最小拟议修改 | 必须保留的行为/验收 |
|---|---|---|
| 新的Funnel适配模块（拟议） | 与Cloudflare实现分离，使用显式私有socket和前台CLI；start/status/stop都处理真实配置归属，只有目标精确匹配且真实HTTPS就绪才报告可用。 | 不使用默认socket、--bg、down/reset；已有或未知规则拒绝。CLI退出后查根级/Foreground，未知不报off。静态节点身份保持域名；重命名/删除节点或身份丢失仍可能换地址。 |
| src/bridge.cjs | 按模式选择适配器；停止路径等待有界的撤销确认，后端停止必须执行，即使入口撤销失败。 | 不在撤销失败时仍无条件写off；记录cleanup-warning及脱敏诊断。panic不能因网络检查长等而延迟终止命令；正常stop/到期同样清理自己的规则。保持原quick/named行为。 |
| scripts/lb/status/url | 显式--funnel及私有配置预检，URL只在私人终端展示；unit使用同一绝对deadline，不因自动重启续期。 | 复用PUBLIC确认和全部启用工作区公网预检；不自动扩大工作区/认证范围、转宿主shell或启动既有QA；历史状态必须标明非活跃。 |
| daemon与登录生命周期 | 先依赖已Running的专用私有daemon，断连给出本机操作提示；生产如何受管/退出登录存活另作具体部署决策。 | 不将lab直接升为系统服务，不自动up/修改DNS/路由/SSH；保存身份以复用域名。启用linger需owner明确同意。设备重启不自动公开生产是当前保留策略。 |
| HTTPS就绪和诊断 | 在有界启动窗口内退避复查DNS/TLS/health；健康失败保留同一固定域名，分开报告入口规则、板端自检、真实客户端。 | 本次已有“早期TLS断开→后续健康/MCP成功”证据；不因初次自检失败反复重建入口，不关闭TLS验证，也不据一次成功声称长期稳定。 |

期限策略尚未定：保持有期限默认可控制暴露，但到期会终止服务/作业；若owner选“手动开始，直到stop/panic”才实现显式无期限选项，不因本次20分钟试验擅自延长生产期限。正常MCP重启仍可能终止运行命令；已有归档结果恢复不等于进程保活，worker生产化不混入Funnel迁移。

需要的回归矩阵：fake CLI覆盖前台/根级/未知/外来规则、错误与超时、子进程退出/清理失败、固定域名退避、原deadline及stop/panic；临时loopback集成覆盖认证/期限/禁止重放；随后单独授权真实公网关闭与维护窗口部署。生产修改前评审以上进程和停止语义；当前不新建上述模块、不改在线服务或systemd/linger。


## Stage 2审批后的真实公网试验（2026-10-19，已关闭）

owner已回复“已启用Funnel”，继续使用已有Stage2授权，不扩大到MCP/业务工程。开始前Running/无既有配置，18793空闲；原Cloudflare及6793不变。

- trial-7d25ff9c-59eb-4205-af67-5ec5f29f68b3：固定文本探针ID8351fef9-7d89-48be-875d-87606ac7c347；内容67字节，SHA256=89aa879842256ddad15789e184e3adf7bdec02f989bd08e6567652be9c3ced58。本机先校验通过，再启动私有socket的前台Funnel HTTPS443，无--bg/--yes、无生产MCP/文件服务。
- 真实Foreground规则建立，计数1，代理目标精确http://127.0.0.1:18793，固定ts.net域名来自该节点。域名不含Bearer，但不将任何私人管理链接写进文档/聊天。
- 公网DNS可解析，4个返回地址均可全球路由；板端通过显式禁用环境代理和沿用已有网络环境的两种HTTPS访问方式发起真实请求，未传Tailscale或MCP认证头。
- 首次两次HTTPS尝试返回URLError，初次具体底层原因未捕获；后续直接/已有网络复查均HTTP200。私有日志有certificate/ACME活动，不能仅据此断定首次失败必由签发导致；保留首次失败，不写成全程无异常。
- 确认轮直接HTTPS（证书验证开启）：GET /healthz=200、67字节、SHA匹配；HEAD /healthz=200且无正文；GET /mcp/not-a-token=404、POST /=405；均Cache-Control=no-store。耗时约2.3–2.8秒/请求，仅少量样本，不是性能/长期稳定性验收。404/405是探针路由行为，不是MCP认证测试。
- 独立web抓取工具对根路径和healthz均报“不可访问”，没有可用HTTP证据；不能用板端成功冒称独立外网成功。owner已在明确要求不连接Tailscale的外网核对后回复“看到固定文本和匹配编号”；这是人工独立外网证据，和板端/工具抓取分开记录，不伪称由Codex另一台机器自动完成。

控制过程最多540秒后自动收尾，给总10分钟预算保留清理余量；需结束本次前台CLI、核实配置消失、关闭探针，再验证外部新连接不再返回内容。此次未修改运行代码，不重复单元测试。后续MCP联调需另外授权。


### 已完成的关闭验证及结果

owner确认外网访问成功后立即请求本次控制过程收尾，总计205秒，低于10分钟授权。只结束自己的前台CLI（未对共享daemon执行down/reset/off），确认私有Serve/Funnel配置为空，再结束探针；结果routeRevocationVerified=true、foregroundCountAfterCleanup=0、publicRouteActiveAfterCleanup=false。原已建立规则计数1保留为foregroundCountAtReady，避免误读成关闭后还有1条。

18793无监听，使用新的直接HTTPS连接、Connection:close/Cache-Control:no-cache请求原healthz，返回URLError/OSError且不再取得探针；该错误只作为关闭后的预期现象，不当作运行时Bug。owner按要求使用独立外网无痕复查相同healthz地址，回复“显示无法访问该网站”，确认不再取得原编号；该项为人工外网关闭证据，与板端新连接结果分开记录。

收尾原服务PID6593、bridge running、Cloudflare running/healthy，可观测路由与DNS摘要仍与Stage1基线一致。保留私有daemon和身份，未修改业务工程/QA/线上unit或启动生产MCP。试验原始CLI输出和摘要位于私有trial目录，不发布原始日志；此轮记录的是实际公网结果，不以模拟测试替代。

结论：TF-03（真实公开固定文本/DNS/TLS/独立外网访问）通过；TF-04配置撤销、目标关闭、板端新连接及人工独立外网关闭复查均通过。尚未验证MCP握手/令牌撤销、长响应/多轮工具、长期稳定、设备重启/退出登录保活或生产panic统一关闭。阶段3–4只读MCP试验应独立授权后执行；生产生命周期适配仍阶段5，不将HTTP探针成功当完整迁移成功。

## Stage 3本机准备与Stage 4具体公开边界（2026-10-19）

### 当前设备状态与实机结果

Stage2独立外网关闭复查已完成。其后只读核查发现设备已经重新开机：原localbridge.service inactive/MainPID0、6793/18793/18794均无监听，私有daemon记录bootId与本机不符，私有socket尚在但CLI返回TAILSCALE_STATUS_UNAVAILABLE。此时funnelState=unknown，不能拿上次空配置冒称当前已查询到空配置；也不等于已发现新公网规则。未停止旧PID或自动拉起生产。重启前TF-03/04证据仍有效，重启后公网连续性未验收。

本轮增加官方SDK公共只读配置工作流回归，并真实启动独立loopback实例。initPublic生成单工作区/独立短期凭据；start在PUBLIC_ACK及真实路径预检后仅绑定127.0.0.1:18794。SDK先发现12个工具再读中文/emoji文件；LOCALBRIDGE_SKILLS_DIR指向本次空目录，list_skills计数0。将本次独立配置截止时间缩短并真实等待到期后，带原会话访问404。结束关闭实例并删除仅自身mkdtemp创建的目录，不保留可用URL。

首次选择~/.local/state下的测试数据，被祖先775模式按PUBLIC_UNTRUSTED_PATH拒绝。该目录是既有宿主状态目录，不自动chmod；改用/home/cat/mcp下独立700临时目录，正式预检通过。配置/审计位于测试root之外，合成数据不含凭据；不复制工程、不创建日常任务基础设施。Skills默认是工作区与全局来源，因此独立进程必须使用空全局Skills目录，不能仅凭“root是合成目录”宣称所有工具只读该目录。该设置只作用于试验进程，不改日常Skills配置。

测试命令：`nice -n 10 node --test --test-concurrency=1 test/public.test.cjs test/tailscale-preparation.test.cjs`，13/13通过。新增SDK回归覆盖写入PERMISSION_DENIED、越界PATH_DENIED、缺文件ENOENT、未注册命令TOOL_NOT_FOUND、requestId、重新连接以及停用对新旧会话均404、无令牌审计。最初测试把未知工具误预期为JSON-RPC error，实际项目一直以isError+TOOL_NOT_FOUND返回，修正了测试断言，没有改生产行为。npm run check及git diff --check通过；181全量为历史基线，本轮不重跑。独立loopback实测与上述自动化测试分开，不冒称公网MCP或真实ChatGPT验证。

### 待授权的Stage 4操作清单

1. 仅恢复同一路径、同一持久身份的私有userspace daemon；先核验当前boot/进程/exe归属，无旧进程时才处理其残留socket，启动参数沿Stage1，收紧新socket600。不改apt/unit/路由/DNS/SSH/linger；若需要重新登录，由owner私人终端处理。Running后查询全部Serve/Funnel；已有或未知配置则不公开。
2. 创建/home/cat/mcp下独立700临时目录，内含少量合成UTF-8文本（预计小于64KiB）；root以外存独立600配置/审计和空Skills目录。复用initPublic，TTL20分钟，write/commands/shell/desktop均false；不加载正式配置，不启用既有QA，不操作业务工程。
3. 以现有src/server.cjs/start启动127.0.0.1:18794，使用LOCALBRIDGE_CONFIG_PATH、LOCALBRIDGE_AUDIT_PATH、LOCALBRIDGE_PUBLIC_ACK=I_UNDERSTAND_SHORT_LIVED_READ_ONLY、LOCALBRIDGE_SKILLS_DIR；本机安全检查通过后才创建前台Funnel HTTPS443→http://127.0.0.1:18794。18793继续专用于固定文本探针，绝不代理6793，不用--bg/--yes。
4. 总公开窗口最多20分钟，控制过程从启动开始计时，18分钟主动收尾，给清理留2分钟；无论网页操作是否完成都不无限延长。凭据TTL独立生效；实例和Funnel是本次控制过程拥有的子进程，记录bootId/启动tick以防PID复用。预检/HTTPS/认证失败按范围清理，不降级认证、不关闭TLS验证。
5. 先自动验证公网无效凭据404、SDK握手/listTools/read_file/重连、写入拒绝及无命令工具，再由owner在私人终端读取本次完整URL用于ChatGPT插件；不把URL令牌写聊天、Git、原始请求日志或公共报告。网页单独运行只读核对，不让模型执行任何命令、写业务文件或扩大权限。
6. 完成或到期立即停用独立配置、验证原会话/新握手404，结束自己的前台CLI并检查根级及Foreground配置均为空，再关闭自己的MCP进程。若规则撤销失败也应拒绝后端访问并保留告警，不能伪报关闭或reset其他人的规则。复查端口及外部新连接，不以backend关闭代替入口撤销。
7. 只清理本次创建、归属已核验的合成目录；脱敏结果留私有状态目录，日志按600保护。保留私有daemon身份供后续评审；不迁移生产、不恢复已inactive的原服务。

授权原因与范围：此前Stage2仅允许固定文本探针；本次会首次公开MCP协议及合成文件读取能力，因此须获得Stage4具体同意。已完成本机审查/验证，未提前打开公网。原有工作区高权限访问、生产持久Funnel、公开期限策略、退出登录保活和统一panic仍另按阶段5–6评审。

网页只读提示词（仅在本次临时连接创建后使用）：

> 请仅使用我刚添加的LocalBridge只读试验插件。先connection_info、workspace_info并列出工具，记录runtimeInstanceId、sourceId和权限，不记录完整连接URL或令牌。确认commands/write/desktop均关闭；只列当前目录、读取hello.txt及指定合成文本，核对中文/emoji。读取missing.txt后记录真实领域码/requestId，再重新读取hello.txt证明可恢复。不要调用写入、Shell、Git修改、服务或系统操作；不要猜测或读取工作区以外路径。报告哪些实际通过、哪些仅被客户端阻止；到期连接失败属于预期，不反复提交请求、不自行换用旧生产插件。


## Stage 2首次实际试验（2026-10-19，历史：当时待owner浏览器审批）

Stage2已获得明确授权，不需要为同一受限试验反复确认。使用原私有socket/daemon；开始前Running、无Serve/Funnel配置、18793空闲，原MCP/Cloudflare保持原状。

- 本次trial：trial-ff4d1ea0-bc3d-409a-9a49-a420b86e0678；运行数据和CLI原始输出只存私有trials目录（700/600），不把管理链接写入文档或聊天。
- 固定文本Node探针实际监听127.0.0.1:18793，本机/healthz内容SHA256=ca4f6f5d5eec92f3066ee833ce79cab432027e8d43e3bf3255a13c263351c415，核对通过；没有文件服务/MCP/Shell。
- 前台tailscale funnel --https=443指向该探针，未使用--bg/--yes。CLI明确提示“Funnel is not enabled”，生成供owner审批的管理链接；未自动更改tailnet策略或批准其他成员权限。
- 控制过程发现需审批立即终止本次拥有的CLI，核对私有socket配置为空，再结束本次探针；实际耗时4.7秒。publicCreated=false、routeRevocationVerified=true，18793已无监听，原6793仍监听、原服务PID6593 active。未停daemon、未执行down/reset或根级off。
- 结果分类：本机固定文本探针通过；Funnel数据面、DNS/TLS、外部访问及公开后撤销**尚未执行/验证**。本次只能证明“无公开规则的安全收尾”，不能冒称公开后撤销通过。readyForProbeReview不检查管理员Funnel能力，不能当作已具备公网投放条件。

### owner现在需要做什么

在私人SSH终端查看本次只含约197字节的CLI提示，打开其中的管理链接；不要将输出、链接或任何凭据发到聊天：

```bash
cat /home/cat/.local/state/localbridge-linux/tailscale-lab/trials/trial-ff4d1ea0-bc3d-409a-9a49-a420b86e0678/funnel.log
```

核对页面的Funnel/HTTPS授权范围，仅按本次设备/本人试验的需要批准；如页面要求扩大其他成员权限而无法限定，先报告不含链接的选项，不默认同意全员策略。审批可用性由Tailscale控制台决定；CLI已结束，当前没有等待公开的进程，打开链接不会让本次已结束CLI自动复活。

完成后回复“已启用Funnel”。随后在同一Stage2授权下重新确认无既有规则，再完整执行最长10分钟试验；新trial使用新probeId，以真实公网访问和关闭验证为准。若链接失效，只在私人终端重新获取审批提示，不能为此开--bg、切默认socket或直接代理6793。

本轮无生产代码变更、不重复自动化单测；记录的是实际本机试验与私有CLI审批门槛。已有测试不替代本次公网验收。


## Stage 1登录后验收（2026-10-19，当前状态）

owner回复“已登录”后，只读检查私有socket，不启用Serve/Funnel、不申请证书或改tailnet策略。

- CLI1.104.1：BackendState=Running、Self.Online=true、健康告警0；readyForProbeReview=true。真实Serve/Funnel配置为空，Foreground计数0、funnelState=none。
- 实际偏好：WantRunning=true、CorpDNS=false、RouteAll=false、RunSSH=false；未选出口节点、广告路由0，NetfilterMode=0（记录实际值，不仅凭数值作跨版本推断）。原登录命令明确netfilter-mode=off，未另行改偏好。
- 可观测路由表哈希与启动前一致，resolv.conf内容及目标一致；策略规则查询仍为原先不可观测限制。daemon PID45609与bootId/启动tick/exe记录匹配，socket600；RSS35704KiB（约34.9MiB）、实验数据约46532字节（含私有状态和日志，不读取/发布内容）。
- LocalBridge仍active/MainPID6593，真实loopback维护查询两个workspace、无活动作业；Linger仍no。未重启原服务、改路由/DNS/SSH或启用QA。
- Stage1完成；userspace登录/控制面可用已确认，**Funnel数据面/DNS/TLS/真实外网访问尚未验证**。readyForProbeReview只是允许进一步评审的本机状态，不代表已开放或已通过公网验收。

此次没有修改运行时代码或重复单元测试，仅实际只读验收与文档更新，git diff --check通过。脱敏网络对照保存于私有stage1-login-summary.json，不公开账户、peer列表、AuthURL或state/log。

### Stage 2待授权的具体试验

只使用现有私有daemon/socket，创建最多10分钟的固定内容Node探针（127.0.0.1:18793，无MCP/目录/命令），用1.104.1前台Funnel公开HTTPS443，不用--bg/--yes、不碰6793或原Cloudflare。前置再次检查无既有Serve配置，已有规则/未知状态则拒绝。若首次启用HTTPS/Funnel能力需要浏览器批准，停止自动推进，由owner在私人终端完成，不在聊天传登录/管理链接，也不自动将Funnel权限扩大到其他用户。

预案（当前**未执行**，需Stage2确认）：

```bash
# 探针由现有startProbe以ttlMs=600000启动，仅绑定固定测试端口。
/home/cat/.local/opt/tailscale-1.104.1/tailscale \
  --socket=/home/cat/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock \
  funnel --https=443 http://127.0.0.1:18793
```

关闭需要修正原草案：1.104.1前台模式使用Foreground/watch会话，而普通off操作处理根级配置。不能对仍运行的前台CLI执行一次off就宣称全部撤销。必须先结束**本次拥有的前台CLI**，等待其Foreground配置消失，再用指定私有socket的funnel status --json检查。若存在已核验属于本次的根级443配置，才按范围off并复查；未知或不属于本次的规则保持告警，不reset、down或停止daemon。依据[对应版本官方实现](https://github.com/tailscale/tailscale/blob/v1.104.1/cmd/tailscale/cli/serve_v2.go)。

确认本次公开规则已撤销后关闭本次探针，并再次核对无配置和外部新连接不再返回探针。探针自身到期只关闭HTTP目标，不代表撤销Funnel；试验控制过程必须同时限制Funnel进程生命周期。失败时保留脱敏诊断与原Cloudflare；不靠无限重试/自动改成--bg绕过。Stage2完成也不自动获得只读MCP或生产公开授权。


## Stage 1实际实施记录（2026-10-19，覆盖后文“未安装/待授权”历史描述）

### 授权与实际范围

用户条件为“不购买域名即可取得固定免费入口，而Cloudflare现有方案不能满足”。仅就本次比较的直接接入：Funnel可使用分配的ts.net；Quick免费但随机、Named需自备域名，条件满足，继续Stage1。未声称市场上只有Tailscale可提供免费子域名，也未将Cloudflare Tunnel本身说成收费。授权不延伸为开启Funnel或生产切换；账号登录按既定范围由owner执行。

### 已执行与资源

- 官方tailscale_1.104.1_arm64.tgz实际下载37,831,403字节，SHA256=f60294374967f3dfd8cf57bbbd474d6cfce32d123e3a8ddeab82a87940daa806，与预先记录一致。仅提取两个常规二进制，不执行归档内脚本、不复制unit；下载包和临时解压目录已清理。
- 安装/home/cat/.local/opt/tailscale-1.104.1，目录700、二进制700、INSTALL.json600；总72,434,670字节，约69.1MiB。没有apt或系统PATH修改。
- 独立daemon PID45609，参数userspace-networking、私有持久state/statedir/socket、自动UDP端口、禁用日志上传、不读取全局syspolicy。未创建系统服务/开机启动，未启用linger、SOCKS或HTTP代理端口、Tailscale SSH、路由转发、Serve/Funnel。
- 状态目录/home/cat/.local/state/localbridge-linux/tailscale-lab为700，state/log/owner记录为600。启动后tailscaled主动将socket设为666；将本次私有socket收紧到600，后续每次daemon重启都须复查，预检继续严格拒绝不符权限，不放宽规则。
- daemon-owner.json只保存本次PID、bootId、/proc启动tick和预期可执行路径，供归属核验，不含身份密钥。原始daemon日志留私有600文件，不输出聊天；勿上传该目录的任何凭据/登录链接。
- 10秒空闲采样单核CPU约0.0%，RSS29828KiB（约29.1MiB）、实验状态约5316字节。只代表未登录初期，不保证登录后的资源或长期日志规模。

### 实际验证与环境限制

- 官方CLI1.104.1版本JSON使用majorMinorPatch/short/long，原mock只覆盖shortVersion。已修复scripts/tailscale-check.cjs接受这三种安全短版本字段，新增真实格式回归。
- 已登录前状态为NeedsLogin、Funnel配置为空，CLI检查返回TAILSCALE_LOGIN_REQUIRED（退出2表示未准备好，并非安装失败）。新增NeedsLogin/NeedsMachineAuth提示及AuthURL/账号不泄露回归。
- 可查询路由表JSON哈希与启动前一致；resolv.conf内容/目标一致。ip rule查询在启动前即exit255，启动后同样限制且错误摘要一致；该项只能记为环境不可观测，不能声称策略路由已全面验证。没有尝试修复内核或修改路由。
- 原LocalBridge active/MainPID6593不变，真实loopback维护检查再次通过，无活动作业；22/6793监听保留，未更改现有cloudflared。未从另一台机器实测SSH，不将本地监听检查称为远程SSH验收。
- 本轮针对性8/8（fail=0/skipped=0），npm run check及git diff --check通过；先前181/181是历史全量，不冒称本轮重跑。实机版本、私有API及网络快照为真实验证；Funnel/DNS/TLS/登录后的连通性仍未验证。

### owner现在需要执行的唯一登录步骤

在本人私人SSH终端运行，按提示在浏览器完成授权。不要将登录URL、auth key、日志或状态文件发到聊天：

```bash
/home/cat/.local/opt/tailscale-1.104.1/tailscale \
  --socket=/home/cat/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock \
  up --accept-dns=false --accept-routes=false --netfilter-mode=off \
  --ssh=false --hostname=localbridge-rk3588-lab
```

这会加入本人tailnet，仍不会开放Funnel。hostname后续不要随意修改，避免未来固定域名改变。命令选项已用实际1.104.1 help核对；若后台daemon已退出，应先核验进程归属/私有socket，不能改用默认系统socket凑通。登录后仅需回复“已登录”或不含链接/凭据的错误摘要，再用以下只读检查确认Running及无公开规则：

```bash
LB_TAILSCALE=/home/cat/.local/opt/tailscale-1.104.1/tailscale \
LB_TAILSCALE_SOCKET=/home/cat/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock \
scripts/lb tailscale-check
```

### 安全停止与继续边界

本阶段不建立自动启动。需要停止时只处理owner记录中的daemon：先核对bootId、PID启动tick、/proc/PID/exe等于上述tailscaled、UID及进程组归属，再对该PID发送TERM；不存在或身份不符则停止操作。不能仅凭历史PID45609直接kill，不执行全局tailscale down/reset、不改默认tailscaled系统服务，也不删除私有身份状态。保留状态可避免下次重新注册；删除身份/注销设备需另行决定。

Stage1待完成：本人登录、Running状态及登录后原网络/服务对照。Stage2公网探针仍需独立选择，不运行funnel --bg，不指向6793，不自动启用现有QA。


## 最新复核与实际进度（2026-10-19，优先于后文原草案）

**结论：适合作为无需购买域名的候选入口，先做隔离验证；尚不能承诺实机兼容或稳定性优于Cloudflare。** 本轮已读完整方案、当前源码，并复查官方Funnel/CLI/userspace/安装/套餐文档；未重做私有GitHub远端审查。

### 对原方案的修正

1. Cloudflare Tunnel有免费能力，发布应用要求Cloudflare上的域名；通常成本来自域名注册，而非Named Tunnel必须收费。可参考[官方建隧道前提](https://developers.cloudflare.com/tunnel/get-started/)和[免费Tunnel说明](https://blog.cloudflare.com/tunnel-for-everyone)。Tailscale方案省去自有域名采购，不据此宣称永久免费或无条件适用于任何商业账号；以账号实际套餐为准。
2. Funnel的Beta、固定tailnet域名、公网端口及不可配置带宽限制均成立，不能用它代替可用性保证。设备名/tailnet域名改变或重建节点身份可能改变入口；固定入口需要保留独立私有节点状态，不以临时/ephemeral节点反复注册。[Funnel限制](https://tailscale.com/docs/features/tailscale-funnel)、[Tailnet命名](https://tailscale.com/docs/concepts/tailnet-name)。
3. userspace可以避免创建TUN接口，但这不证明ARM64/vendor kernel/代理网络/Funnel已兼容。优先采用官方ARM64静态二进制的**用户目录试运行**，而非先装会注册/启动系统daemon的apt包；获得Stage 1授权后再确定并记录版本/官方校验值，验证后执行，不运行远程安装脚本。[官方静态发行支持](https://tailscale.com/docs/install/linux)。
4. MCP现有Bearer路径是既有访问控制，换转发提供者不自动要求重写OAuth。受限测试可复用原认证/过期/撤销机制；是否接受生产高权限Bearer公开是待owner选择的风险边界，不把原文“建议不接受”当用户已作出的决定。OAuth不是本轮安装或无敏感HTTP试验的前置开发项。
5. --bg跨重启恢复的风险成立；前台规则同样应显式检查关闭，不只看CLI退出/目标端口关闭。未来适配器必须处理Foreground状态及未知格式，不能仅看顶层AllowFunnel就声称全部关闭。依据[CLI重启行为](https://tailscale.com/docs/reference/tailscale-cli/funnel)和[官方ServeConfig源码](https://github.com/tailscale/tailscale/blob/main/ipn/serve.go)；空状态不等于拥有公网可达性/匿名认证验收。
6. 探针改用固定内容Node服务，替代Python目录服务器，避免额外文件暴露和请求URL日志。**18793永久只用于无敏感HTTP探针**，后续只读MCP联调另用独立端口（例如18794），避免残留Funnel规则在端口复用后公开其他服务。

### Stage 0实际检查

- HEAD33fec0dd0ae6；审查开始tracked工作区干净，只有本方案未跟踪。随后在codex/tailscale-funnel-readiness分支进行授权内开发；未pull、commit或push。
- Ubuntu20.04.6/aarch64、kernel5.10.160；/dev/net/tun存在，但不是策略路由验证。tailscale命令未找到，系统tailscaled inactive，Linger=no。
- 正式LocalBridge仍active/MainPID6593，127.0.0.1:6793监听；22端口监听；未变更SSH、DNS、路由、代理、Cloudflare或用户unit。仅监听检查不能替代从另一终端实测SSH。
- scripts/lb maintenance真实loopback读取两个启用workspace，activeJobs=[]，runtime50aaaa43…；仅为检查时快照，不提交任何远程命令。
- 资源load0.09/0.06/0.20、available6149MiB、根盘12GiB。未新建账号、系统服务、tailnet或公网入口。

### 本轮已实现的准备工具

- `scripts/lb tailscale-check`：只读脱敏检查。缺二进制返回TAILSCALE_NOT_INSTALLED；未提供LB_TAILSCALE_SOCKET时不访问默认daemon，只检查本机版本。后续只接受明确指定、owner-only目录中的owner-only Unix socket；不接受symlink、不读取凭据状态文件。
- 使用已安装CLI时只执行version --json、指定socket的status --json和funnel status --json；不执行up/down/login/serve修改/funnel启停/reset。只输出版本、backend状态、是否存在配置和是否发现公开规则；不输出用户邮箱、peer列表、DNS名、路径/代理目标或CLI原始异常。
- Foreground公开配置会被检查；未知JSON/新字段/查询失败统一保持unknown并拒绝ready，不把缺少观测误认为已关闭。readyForProbeReview只表示可继续**评审**，不证明DNS/TLS/公网或userspace兼容。
- `scripts/funnel-probe.cjs`：仅监听127.0.0.1:18793，GET/HEAD返回固定无敏感内容+probeId，其余方法/路径拒绝；不读文件、不回显请求、不记access log，5分钟自动关闭（测试可用随机loopback端口）。它**不会执行Tailscale或创建/撤销公网规则**；目标关闭后仍须独立验证Funnel off。
- 上述工具不接入生产bridge的quick/named管理，不新增start --funnel，不改变panic语义。生产适配器与多入口管理仍属阶段5待评审，未偷接6793。

只读预检复现：`scripts/lb tailscale-check`（当前退出2=未准备好，非安装失败）。本机测试：`nice -n 10 node --test --test-concurrency=1 test/tailscale-preparation.test.cjs`，6/6通过；最终全量181/181（fail=0/skipped=0，约101秒），npm run check和git diff --check通过。日志临时位于/tmp/localbridge-tailscale-target.log、/tmp/localbridge-tailscale-full.log、/tmp/localbridge-tailscale-check.log，结论以本节永久记录为准。不将CLI mock/loopback探针称为真实tailnet/Funnel实测。

### 下一项具体待执行任务：Stage 1隔离试运行

官方元数据只读核查已选定候选`tailscale_1.104.1_arm64.tgz`，官方SHA-256为`f60294374967f3dfd8cf57bbbd474d6cfce32d123e3a8ddeab82a87940daa806`；来源[稳定发行元数据](https://pkgs.tailscale.com/stable/?mode=json)及对应`.tgz.sha256`。尚未下载二进制，校验值不是实机兼容验证；授权后必须对实际下载文件核验再解压执行。安装路径拟为`~/.local/opt/tailscale-1.104.1`，仅一套版本、不改系统PATH，不复制项目或数据。

拟在授权后：官方稳定ARM64静态发行（先记录精确版本/校验）→用户私有安装目录→独立userspace daemon，state/socket/log放`~/.local/state/localbridge-linux/tailscale-lab`（700/600，沿用现有sandbox状态目录遮蔽）→私人SSH终端由owner完成浏览器登录→仅指定socket的脱敏状态检查。不改apt源、不创建系统服务、不改默认路由/DNS/SSH、不启用Funnel、不触碰6793；不自动启用linger。保留私有节点身份以维持后续域名，不在临时文件清理时删除身份。

阶段1不会自动获得阶段2公开许可。登录命令/链接在用户本人私人终端处理，不传auth key或登录URL给聊天；不把raw daemon日志反馈到报告。回退只停止本次拥有的daemon进程并验证已停止，不执行全局tailscale down/reset、不删除其他tailnet设备。**安装/启动独立daemon及加入tailnet仍是实际设备/账号变更，等待本次明确授权；本轮尚未执行。**


## 0. 结论和决策摘要

**建议：采用“独立旁路验证 → 只读受限 MCP 联调 → 认证和急停验收 → 再决定正式迁移”的分阶段方案。**

- **能做**：Tailscale Funnel 对公网提供 HTTPS 固定 `*.ts.net` 主机名，可把本机 HTTP 服务反向代理出去，不要求购买独立域名；免费计划可用。它和现有 Cloudflare Quick Tunnel 可以在网络层并存，前提是各自的本地端口、权限和生命周期清楚。
- **现阶段不要做**：不可立即运行 `tailscale funnel --bg http://127.0.0.1:6793`。它会公开生产 LocalBridge 的入口，而当前代码使用 **URL 路径 Bearer Token** 进行工作区鉴权，没有证据表明它额外提供 OAuth/会话级公网身份验证。Funnel 本身也不为匿名公网请求提供用户身份头。
- **优先风险**：`scripts/lb stop/panic` 管的是 LocalBridge 和它自己的 Cloudflare 子进程，**不会自动删除独立 Tailscale Funnel 配置**。若用 `--bg`，Tailscale 官方说明重启 daemon/设备后会恢复公开转发；与期望的“开机不自动公开”存在冲突。
- **兼容性**：RK3588 有 `/dev/net/tun` 节点，但先前 mihomo 的策略路由能力曾受内核限制。优先评估 `tailscaled --tun=userspace-networking` 的独立试验，且必须实测 Funnel；不要假定 userspace 模式已被验证完全兼容。
- **成功边界**：固定的是主机名，不是永久有效的完整 MCP URL；如果工作区 Token 轮换，`/mcp/<token>` 仍会变化。服务器重启也不能保留活动 MCP 传输会话/运行进程，需重新初始化，并通过 jobId 查询已归档且完成的历史结果。

## 1. GitHub 远端与 RK3588 本地的真实源码核对

### 1.1 核验结果（2026-10-19）

| 维度 | 远端 GitHub（已授权私有仓库） | RK3588 本地 |
|---|---|---|
| 仓库 | `AlisonNi/Linux-Bridge-RK3588` | `origin` 指向同一仓库 |
| 可见性 | `private` | 本地仓库存在 |
| 默认/当前分支 | `main` | `main` |
| 最新/本地 HEAD | `33fec0dd0ae62b91d986ebb386de143cb205059d` | `33fec0dd0ae6` |
| 本地工作区 | 不适用 | `git status --porcelain` 为空 |
| 审查性质 | 通过 GitHub 插件真实读取默认分支及关键文件 | 通过 LocalBridge MCP 在板端只读核对 |

**结论：** 核验时两端指向同一提交，板端 tracked 内容无未提交差异；无需因这次规划而 `git pull`。**不代表运行中 Node 进程一定加载了当前磁盘所有代码**；如有后续源码修改，应借助 `connection_info.buildInfo.sourceId` 再验证实际服务构建身份。此处未进行部署或重启。

- [GitHub 仓库](https://github.com/AlisonNi/Linux-Bridge-RK3588)
- [本次核对提交](https://github.com/AlisonNi/Linux-Bridge-RK3588/commit/33fec0dd0ae62b91d986ebb386de143cb205059d)
- [src/server.cjs](https://github.com/AlisonNi/Linux-Bridge-RK3588/blob/main/src/server.cjs)
- [src/setup.cjs](https://github.com/AlisonNi/Linux-Bridge-RK3588/blob/main/src/setup.cjs)
- [src/tunnel.cjs](https://github.com/AlisonNi/Linux-Bridge-RK3588/blob/main/src/tunnel.cjs)
- [scripts/lb](https://github.com/AlisonNi/Linux-Bridge-RK3588/blob/main/scripts/lb)
- [docs/BRIDGE_SERVICE.md](https://github.com/AlisonNi/Linux-Bridge-RK3588/blob/main/docs/BRIDGE_SERVICE.md)
- [docs/CHATGPT_ARENA_MCP.md](https://github.com/AlisonNi/Linux-Bridge-RK3588/blob/main/docs/CHATGPT_ARENA_MCP.md)

### 1.2 已确认的代码事实（不是推测）

1. `src/server.cjs` 的健康检查是 `GET /healthz`，MCP 实际路由为 `app.all('/mcp/:token', ...)`；工作区 token 从路径解析。没有 token 的 `GET /mcp` 返回 404 是预期路由表现。
2. `src/setup.cjs` 创建的工作区 URL 为 `https://HOST/mcp/<token>`；token 属于凭据，不应写入 Markdown、GitHub、聊天记录或公开测试日志。
3. `src/tunnel.cjs` 的管理器仅接受 `quick`、`named` 两种模式，处理的是 `cloudflared` 子进程；没有现成的 Tailscale 生命周期管理。
4. `scripts/lb` 支持 `start`、`start --public [HOURS]`、`start --named [HOURS]`、`stop`、`panic` 等命令；公网启动会触及当前**全部 enabled 工作区**，Token 不会把一个公网入口限制为只读。
5. `docs/BRIDGE_SERVICE.md` 明确 `scripts/lb panic` 会结束 LocalBridge 服务/其管理的 Tunnel/命令作业；与独立启动的外部 Funnel 没有自动关联。
6. 项目目前绑定本机 `127.0.0.1:6793`，系统服务是 `systemd --user` 的 `localbridge.service`。之前 SSH 实测 `MainPID=6593`、`cloudflared PID=6732` 为其子进程，`Linger=no`，`Restart=on-failure`。
7. `docs/CHATGPT_ARENA_MCP.md` 记录 ChatGPT 自定义 MCP 接入为“无额外 OAuth + 完整路径 Bearer URL”；这种方案**应按拥有完整 URL 即拥有对应工作区权限**对待。应进一步审查 Token 泄露和撤销策略。
8. GitHub 远端 `main` 没有启用 branch protection；这与 Funnel 本身无关，但若后续 Codex 改造生产服务，建议通过分支/PR/测试而非直接改 `main`。

## 2. 目标架构与隔离设计

### 2.1 阶段性网络架构

```text
  ChatGPT / Arena (云端)
       │ HTTPS，未来的完整 /mcp/<token> 路径
       ▼
  Tailscale Funnel 固定 *.ts.net 主机名  [新入口，先只供无敏感测试]
       │ HTTPS 终止后反代本机 HTTP；不自动附加用户身份
       ▼
  RK3588 127.0.0.1:18793   ← 阶段一专用、无敏感内容的测试服务
       │ 通过安全/兼容测试后才考虑迁移
       ▼
  RK3588 127.0.0.1:6793    ← LocalBridge 正式服务：保持原端口，不改代码
       ▲
       │
  原 Cloudflare Quick Tunnel（仍由 LocalBridge 管理）
```

最初阶段**不把 Funnel 指向 6793**。测试阶段至少要确保入口只是一个内容固定、无密钥、没有 Shell/文件工具的假服务。正式 MCP 的多入口并存是独立授权的下一阶段，不是测试前置操作。

### 2.2 Tailscale 官方约束（2026-10-19 查证）

- Funnel 当前为 Beta，所有套餐包含 Funnel；仅能使用 tailnet 的 `*.ts.net` 主机名，公网 HTTPS 入口端口只能是 443/8443/10000。
- 必须满足 MagicDNS、HTTPS 有效证书、tailnet policy 的 `funnel` node attribute。首次启用可能要求管理员在网页中批准；公网 DNS 生效可能有延迟。
- Funnel 是**公网**可访问，而 Tailscale Serve 只在 tailnet 内访问；Funnel 不附带 Tailscale 用户身份头。
- Funnel 反向代理本地 HTTP 服务时使用本机地址（本方案明确写 `http://127.0.0.1:<port>`）；不使用 TCP/SSH 公网转发或 `--set-path`，保留原始 `/mcp/<token>` 路径。
- `tailscale funnel --bg` 的配置在重启/daemon 重新启动后可能恢复公开；默认前台模式可用于短时间实验。**禁止在早期阶段使用 `--bg`，更不能误把后台状态与 LocalBridge 的 `panic` 视为自动绑定。**
- Linux `--tun=userspace-networking` 可回避内核 TUN 接口依赖，但并不能在本机测试之前保证 Funnel 可用；另须考虑代理环境对登录与证书申请的影响。

官方来源：
- https://tailscale.com/docs/features/tailscale-funnel
- https://tailscale.com/kb/1223/funnel
- https://tailscale.com/docs/reference/tailscale-cli/funnel
- https://tailscale.com/docs/concepts/userspace-networking
- https://tailscale.com/docs/install/linux
- https://tailscale.com/docs/features/tailscale-serve
- https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt

## 3. 进入实施前的安全与环境门槛

### 3.1 当前实测与待核实

| 项目 | 目前证据 | 进入下一阶段前的条件 |
|---|---|---|
| 内核 | Ubuntu/aarch64、`5.10.160` | 不更改现有网卡、默认路由和 DNS |
| Tailscale | `tailscale/tailscaled` 未安装（板端 SSH 实测） | 需安装授权、明确版本与兼容性 |
| 内核 TUN | `/dev/net/tun` 存在 | 不意味着策略路由功能足够，优先隔离验证 userspace |
| mihomo | 127.0.0.1:7890/7891/7892 监听 | 保持已有代理可用；不要让 Tailscale 改写它的配置 |
| SSH | 22/TCP 监听 | 保留独立管理通道，登录 Tailscale 前留一条可用 SSH |
| LocalBridge | `127.0.0.1:6793` | 不改监听地址，不改运行中的 unit |
| cloudflared | 由 LocalBridge 派生/管理 | 不停止、不中断已连接 Agent 作业 |
| 身份认证 | URL 路径 bearer token | 不能把完整 URL 发到公开聊天或错误日志 |
| 公开范围 | 现有工作区含写入/Shell 权限 | 先隔离测试服务或单独的过期只读 QA 实例，不允许直接生产公网联调 |
| Linger | `no` | 不擅自执行 `loginctl enable-linger`，先确定退出 SSH 后的目标 |

### 3.2 只读基线检查建议（未来人工执行，当前未执行）

```bash
# 不包含任何密钥或完整 MCP URL
cd /home/cat/mcp/LocalBridge-Linux-RK3588
pwd
git rev-parse --short=12 HEAD
git status --porcelain
uname -m
uname -r
cat /etc/os-release
command -v tailscale || true
command -v tailscaled || true
systemctl is-active tailscaled || true
systemctl --user show localbridge.service -p ActiveState -p MainPID -p Restart -p UnitFileState
loginctl show-user "$USER" -p Linger
ss -lnt | grep -E '(:22\b|:6793\b)' || true
```

如发现路由表、DNS、代理或设备连通性在安装前已异常，应先修复现有问题，**不应把网络现状问题归为 Funnel 缺陷**。注意 `scripts/lb url` 会打印私有 token，不能截图/粘贴到聊天，不纳入普通检查。

## 4. 实施阶段与人工审批点

### 阶段 0：现有服务证据与回退前置（只读）

**目标**：冻结基线，避免“新的入口可用”却破坏正在运行的 Cloudflare、SSH 和 Agent。

- 记录本地 Git Commit、`connection_info` 的 `runtimeInstanceId` / `buildInfo.sourceId`、`scripts/lb status` 的脱敏结果。
- 记录需要保留的 jobId，确认 `scripts/lb maintenance` 的 activeJobs 检查结果；不要打断正在运行的编译或测试。
- 只检查 systemd unit 名称、状态、Restart/Linger 语义；不要输出或分享可能含环境变量/路径 Token 的 unit 完整内容。
- 回退手段：原 Cloudflare URL 在当前进程未被重启时继续使用；必要时采用现有 SSH。若 Cloudflare Quick Tunnel 重启，随机域名可能改变，不能保证恢复原 URL。

**放行门槛**：有可用 SSH 管理通道，LocalBridge 基线健康，确认不会和其他 Agent 的作业冲突。

### 阶段 1：安装 Tailscale 并做网络兼容预检（需要单独授权）

**建议执行策略**：先确认 Ubuntu 版本、源和 aarch64 包，优先采用 Tailscale 官方 apt 仓库/发行包，不直接在生产板上执行不经审查的远程脚本。安装与登录是实际变更，需用户逐步确认。

- 明确 Tailscale 二进制版本，检查 `/etc/default/tailscaled` 或自建隔离 daemon 是否需要 userspace 模式；此时**不启动 Funnel**。
- 优先选择带独立状态/Socket 的 userspace 试运行；不直接覆盖已有 tailscaled 服务或全局用户网络环境；不手工修改 `ip rule`、默认路由、DNS。
- 用本人浏览器完成 Tailscale tailnet 授权（不得把一次性登录 URL 的机密参数、auth key 或可复用凭据发送给 Agent）。
- `tailscale status`、HTTPS/证书诊断仅用于确认登录和联网，必须观察原 SSH 与 mihomo 是否仍正常。

**放行门槛**：仍能 SSH、DNS/mihomo 正常、daemon 无频繁崩溃，Tailnet 设备状态可识别。如果 userspace 与 Funnel 的组合存在不兼容，停止在这里，保留 Cloudflare，不强行改内核配置。

### 阶段 2：只公开无敏感内容的测试 HTTP 服务（需单独授权）

**建议使用**：独立 `/tmp` 目录、固定文本 `R6-safe-funnel-probe`、独立端口 **18793**、监听 `127.0.0.1`。不把真实项目、主目录、Token 或文件服务器根目录公开出去。

以下命令是**未来明确授权后**用于短时实验的示意，**本轮未执行**：

```bash
# [已获授权后的实验示例] 在自己控制的 SSH 终端里运行
TEST_DIR=$(mktemp -d /tmp/localbridge-funnel-probe.XXXXXX)
printf 'R6-safe-funnel-probe\n' > "$TEST_DIR/index.html"
python3 -m http.server 18793 --bind 127.0.0.1 --directory "$TEST_DIR"
# 服务在前台；另开一个 SSH 终端测试。不允许 --bind 0.0.0.0。
```

然后在**第二个管理终端**（Tailnet 身份已完成、权限已批准的前提下）按照已安装的 CLI 帮助和官方文档验证：

```bash
# [已获授权后的实验示例] 默认前台模式，禁止 --bg
tailscale funnel --https=443 http://127.0.0.1:18793
# 浏览器验证拿到的 HTTPS URL 能否返回唯一测试文本。
```

如果测试成功：验证公网 DNS、HTTPS 证书、能否从**不在 Tailnet 的终端**访问；随后**先取消公网共享**再结束测试：

```bash
# 按本机 tailscale funnel --help 校验语法后执行
tailscale funnel --https=443 off
tailscale funnel status
```

确保公网访问已停止，再关闭 Python 测试进程，删除仅本次创建、明确核验所属的 `TEST_DIR`。绝不清理未知目录或其他用户任务；不得误用 `tailscale funnel reset` 清除共享设备上其他人的配置。

**放行门槛**：实际证明 HTTP 代理、DNS、TLS、停止共享均正确，未改动 LocalBridge 服务，未暴露文件目录或凭据。

### 阶段 3：MCP 鉴权与多工作区隔离评审（先审查，不公开生产）

**设计红线：** `src/server.cjs` 目前以 `/mcp/:token` 作为访问凭证，这是一种 **Bearer Token**，并非 Tailscale Funnel 自带的用户授权。拿到完整连接 URL 的任何访问者都有机会获得该 token 所关联的工作区权限。

审查项：

1. 匿名 `GET /healthz` 是否符合预期（目前 200），以及是否应该缩小公网信息暴露范围。
2. 匿名 `GET /mcp` 与 `GET /mcp/随机无效标识` 应不能发现有效工作区或调用工具；当前分别可通过非敏感测试验证为 404。
3. 有效 token 只在**私人终端**测试，不通过聊天室、截图、浏览器地址栏分享，不写入命令日志或 Git。
4. 测试链接必须用独立、最小权限、可撤销/可过期的 QA 工作区或独立实例，不得直接向公网开放生产 Shell/文件写入权限。
5. 审核 `src/setup.cjs` 的 enable/disable/rotate 行为、过期机制、并发会话限制、授权目录范围。**路径 token 只能确定工作区权限，不能提供逐用户身份和请求级撤销。**
6. 对公开高权限 MCP，优先评估额外的 OAuth/认证网关、细粒度授权和工具审批；但先验证 ChatGPT 的客户端是否支持相应的授权模式，不要凭假设改接口。
7. 如果使用短期只读 QA 实例，也必须确认短期策略同时约束工作区文件、命令执行、会话与自动退出，不仅依赖入口的网络可达性。

**放行门槛**：匿名请求被拒绝，受限 QA 的工具列表/权限得到真实 MCP SDK 或 ChatGPT 调用证明，并已提供撤销测试证据。

### 阶段 4：受限 MCP 专项联调（需要单独授权）

仅在 Stage 3 安全门槛满足以后，才让 Funnel 连接一个 **独立的低权限 MCP 测试实例和独立端口**（例如由 `init-public` 或 QA 机制生成的单独 config，具体启动命令在实际实施时依据仓库版本确认）。严禁“试试看”直接把正式端口 `6793` 公开。

验收操作：

- 用标准 Streamable HTTP 初始化请求进行握手，不以 `/healthz` 返回 200 代替 MCP 认证通过。
- ChatGPT 插件使用**完整 HTTPS `https://HOST.ts.net/mcp/<token>`**，私有连接配置中引用；如客户端选择 No authentication，必须清楚这表示不做额外 OAuth，后端依然只靠路径凭据。
- 调用 `connection_info`、`workspace_info`，核对 root/read/write/commands/shell，并在只读专用空间里进行受控读取测试。
- 验证 401/403/404、过期与 Token 轮换行为，以及错误码是否可辨识。
- 模拟断线后连接重建：历史完成作业可通过 jobId/归档查询；不得擅自重复写入或重放命令。
- 记录 HTTP 错误码、连接耗时、长响应稳定性，但不记录 token、Authorization 头或原始 URL。

**放行门槛**：官方 SDK 与真实 ChatGPT MCP 客户端至少各有一次成功的独立验证；匿名/过期/撤销均被拒绝；没有对生产工作区的越权访问。

### 阶段 5：LocalBridge 与 Funnel 生命周期统一（需要 Codex 设计、PR、单独授权）

**关键事实**：当前 `scripts/lb panic` 仅管理 LocalBridge + 它派生的 cloudflared。若 Tailscale 作为外部 Funnel，即使 MCP 已停，公网路由配置仍可能保留，未来重启本地目标后再次访问到生产工作区。

建议设计（先做 PR、审核和模拟测试；不在本轮实现）：

1. 由 LocalBridge 控制器新增独立的 `tailscale-funnel` 模式/适配层，保留现有 `quick`/`named` 路径及 unit 启动语义；**不能把 Tailscale 误当作 cloudflared 进程**。
2. 启动顺序：人工授权公开范围 → 预检最小权限/已有作业 → 启动仅 loopback 的 MCP → 启用 Funnel → 从公网探针和真实客户端验证。任一环节失败则关闭本次新建 Funnel 配置，恢复原状态。
3. 停止和急停顺序：优先禁止新的 Funnel 公网请求、撤销公开路由，随后停止对应 MCP 实例和其命令；每一步均校验结果，失败时明确标记 `PUBLIC_ROUTE_STILL_ACTIVE`，**不能在撤销失败时输出“已安全关闭”**。
4. 防误启动：不默认使用 `--bg`；如将来确需后台运行，必须为开机重启恢复单独设置显式许可，并在重启测试中证明生产公网入口默认关闭。
5. 记录 `publicAccess` 状态应包括 Cloudflare 与 Tailscale **两个提供者**，`panic` 覆盖所有已声明并受管理的公开入口；对手工/历史存在的独立 Funnel，应提供检测与阻止“误报安全”的提醒。
6. **不要**在普通 `stop` 中无条件执行 `tailscale down`、停止共享的 tailscaled 全局 daemon 或删除 tailnet：它可能服务同机其他连接。只撤销属于 LocalBridge 的特定 Funnel 规则。
7. 适配 `Linger=no` 与 `UnitFileState=static`：若以后改成退出 SSH 后保活，先评估启用 linger 对该用户所有 systemd 服务的影响，不自动修改 `loginctl`。启用 linger 并不应等于默认公开公网入口。
8. 建立有维护窗口的集成测试：云端连接中断、Funnel DNS/TLS 异常、Node 崩溃、systemd 重启、panic、过期、重复 stop、端口被占用、长任务及归档恢复。

**实施细节注意**：`tailscale funnel --bg` 可以跨设备重启恢复共享，因此仅依赖进程退出/`KillMode=control-group` 不足以保证路由撤销。必须专门执行/确认 Funnel off，并保证未来在不可达时有明确的人工应急流程。

### 阶段 6：生产切换与回退（最后、需再次授权）

**建议切换时机**：仅在阶段 0–5 均通过、无活动重要作业、用户确认维护窗口后进行。

1. 记录原 Cloudflare 的状态与现有服务配置的脱敏备份；确认生产数据不会随配置变动丢失。
2. 使用独立、可关闭的 Tailscale 公网策略，先让其在新的受限入口成功接入 ChatGPT，再考虑生产工作区。
3. 如果决定只用 Funnel 作为正式入口，需提前约定原 Cloudflare 是继续作为备用，还是仅在必要时启用；**长期双公网入口会增大暴露面**，不推荐在无额外认证下长期并行。
4. 在 ChatGPT 添加新的自定义 MCP 服务，先进行 `connection_info`/`workspace_info` 和受控工具验证；确认新 URL 后再下线旧插件连接。不得将生产 Token 明文贴到普通聊天里。
5. 实测 Funnel 断线、MCP 重启与历史作业读取；不可把“固定 HTTPS”误当成“命令重启后仍在运行”。
6. 回退：停止本次新建 Funnel 共享并验证 `tailscale funnel status`；恢复原 Cloudflare 连接/旧插件配置。Cloudflare Quick Tunnel 如曾重启，随机地址可能改变；如果发生密钥暴露先轮换 Token。

## 5. 应由 Codex 修改哪些地方？（推荐，不是已实施）

| 文件/位置 | 优先级 | 目标 |
|---|---|---|
| `scripts/lb` | P0 | 增加新的明确模式/控制命令；在 start/stop/panic 里正确识别并撤销**被本项目管理的** Funnel；防误开启和重复 stop；保留旧 Cloudflare 分支 |
| `src/tunnel.cjs` 或新建适配模块 | P0 | 统一“公网提供者”接口，分别封装 Cloudflare 与 Tailscale CLI/状态；避免 Cloudflare 专有错误码污染 Tailscale，脱敏、不泄露 URL Token |
| `src/public.cjs` / 公网状态层 | P0 | 将 provider、publicRouteActive、authReady、ttlDeadline、ownership 等元数据结构化，停止失败时不误报安全 |
| `src/server.cjs` / 认证层 | P1 | 评估增强的 OAuth/访问令牌/限流策略；最小权限工作区，保证不兼容时不静默放行 |
| `src/setup.cjs` / workspace config | P1 | 支持隔离测试实例/短期凭据；确保轮换与禁用在两个公开入口同时生效 |
| systemd 用户单元生成和文档 | P0 | 证明 Linger、重启、后台保活不会无意重新开启 Funnel；清晰记录两入口停用策略 |
| `tests/` / `scripts/` | P0 | 增加 CLI mock、故障注入、失联恢复、panic/到期/并发等自动化回归，不要求每次真的上网 |
| `docs/BRIDGE_SERVICE.md`、`docs/CHATGPT_ARENA_MCP.md` | P1 | 增加 Tailscale 专章、配置模板、私人凭据规则、确认和回退步骤 |

**可能不需要改动**：核心文件编辑、Git、Python 执行以及 MCP 工具 Schema；保留已有 SDK/工作区能力。优先避免对已通过多轮回归的核心开发路径引入不必要的变更。

## 6. 验收矩阵（长期可复测）

| ID | 场景 | 预期结果 | 阶段 |
|---|---|---|---|
| TF-01 | Ubuntu ARM64 Tailscale 预检 | 原 SSH、mihomo、DNS 不受影响 | 1 |
| TF-02 | userspace 模式登录 | 无内核路由/默认网关破坏，进程稳定 | 1 |
| TF-03 | 临时无敏感 HTTP 服务 | 仅访问测试文本，TLS 有效 | 2 |
| TF-04 | 停止前台 Funnel | 外部新连接失败，状态无公开路由 | 2 |
| TF-05 | 匿名无效 MCP URL | 返回 404/拒绝访问，不暴露工具 | 3–4 |
| TF-06 | 单独低权限工作区 | MCP 初始化成功，权限符合预期 | 4 |
| TF-07 | 过期/禁用/轮换 Token | 旧地址失效，不恢复权限 | 4 |
| TF-08 | ChatGPT 插件远程联调 | `connection_info`/`workspace_info` 可用，工具发现正确 | 4 |
| TF-09 | 归档结果与断线恢复 | 不重复提交任务，完成结果按 jobId 查询 | 4 |
| TF-10 | 受控超时/中断 | `reason`、`signal`、日志状态准确 | 4 |
| TF-11 | `stop` / `panic`（集成环境） | 明确撤销 Funnel，代理目标停止，没有残留公网路由 | 5 |
| TF-12 | Node/systemd/daemon 重启（维护窗口） | 不会自动重新开放生产公网入口；状态正确 | 5–6 |
| TF-13 | Cloudflare 仍可回退 | 原服务或备用接入可恢复，Token 适当保护 | 6 |
| TF-14 | 设备负载与资源变化 | 无额外持续高 CPU/内存、孤儿进程或端口冲突 | 1–6 |
| TF-15 | 失败模式和网络不稳定 | 错误分为 DNS/TLS/认证/代理/公网路由，不盲目重启 | 5–6 |

## 7. 已复现问题、风险与非缺陷说明

### ISSUE-TF-01 — P0：外部 Funnel 与 LocalBridge 急停语义不一致（设计风险，未执行到复现）

**依据**：`src/tunnel.cjs` 只管理 cloudflared；`scripts/lb panic` 没有 Tailscale Funnel 停用分支。**风险是根据源码得出的设计缺口，不是当前已发生的事故。**

**修复建议**：公网投放必须由统一控制器登记和撤销；panic 关 LocalBridge 和本项目 Funnel，确认 `tailscale funnel status` 无受管的公开路由。需要 mock 和实机隔离验证。

### ISSUE-TF-02 — P0：路径 Bearer Token 的公开高权限暴露风险（已确认机制，未发现泄漏）

**依据**：`src/server.cjs` 的 `/mcp/:token` 与 `src/setup.cjs` 的 URL 生成。任何持有完整 URL 的请求者可能得到对应工作区授权，Tailscale Funnel 不附加用户身份。

**修复建议**：先专用受限 QA 实例；生产前评估 OAuth、Token 轮换、访问限流/工具审批，限定所有已启用工作区的公网能力。没有泄漏证据，不能称为“已泄漏”。

### ISSUE-TF-03 — P1：Userspace Funnel基础兼容已通过，长期与MCP仍待验证

**依据**：RK3588 vendor kernel 5.10.160、TUN 设备节点存在、此前 mihomo 策略路由限制；尚未安装/运行 Tailscale，不能下“兼容/不兼容”结论。

**修复建议**：隔离的 userspace 测试、明确安装与回滚条件，并先用无敏感 HTTP 服务跑真实公网请求。

### ISSUE-TF-04 — P1：生产公网路径因 Token 轮换而变化（既有设计特性，不是 Tunnel 故障）

**依据**：完整 MCP URL 拼接路径 Token。固定域名不能保证完整 URL 永远不变。

**修复建议**：文档显式说明更新插件 Server URL 和失效恢复步骤；如果未来引入 OAuth，可以再研究稳定无 Token 路径，但不应为了美观删去现有鉴权。

### NOTE-TF-05：原 `/mcp` 返回 404 属于路由设计

**依据**：服务实际路由是 `/mcp/:token`；`/healthz` 返回 200；无 Token 路径 404。不要把这一现象视为服务未启动。既不能因为 404 判定安全完整，也不能因为健康检查 200 判定 MCP 授权通过。

## 8. 上线前必须明确选择的策略

1. **安全边界**：是否接受公网通过路径 Token 直接访问生产 MCP？当前建议 **不接受**，先用受限 QA 实例，生产前做认证与急停改造。
2. **生命周期**：建议“本人明确启动、退出 SSH 可保活、设备重启后默认不自动公开”，但只有在实施具体系统服务/登入策略并实测后才能承诺。当前 `Linger=no`，不能假设注销后服务继续。
3. **失败处理**：遇到 Funnel 停用失败、客户端认证失败、Tailscale 网络影响 SSH/mihomo 时，应停止推进，保持原 Cloudflare 可用；不可用“无限重试或自动开放”掩盖风险。
4. **维护窗口**：正式切换需暂停新的 Agent 写操作，先记录并等候活动任务完成，确认回退方式；维护期间可能断开旧 MCP 会话。

## 9. 最小下一步（当前只读，不安装/部署）

**建议先由设备所有者在私人 SSH 终端执行并核对以下只读命令：**

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
cat /etc/os-release | grep -E '^(ID|VERSION_ID|PRETTY_NAME)='
uname -m
uname -r
command -v tailscale || true
command -v tailscaled || true
systemctl --user show localbridge.service -p ActiveState -p SubState -p MainPID
loginctl show-user "$USER" -p Linger
```

随后在浏览器本人登录 Tailscale 控制台，确定免费 tailnet 的名称与管理权限即可；**不要提供 auth key、设备身份密钥、URL token、云端私有凭据或登录链接**。

**等待用户下一次明确授权时，建议仅授权 Stage 1 安装/隔离兼容性检查；Stage 2 公网实验必须再次独立批准。**

---

## 10. 交付声明

本文件基于 2026-10-19 的私有 GitHub `main` 源码、RK3588 板端只读核对及当日可访问的 Tailscale/OpenAI 官方文档编制。**没有执行 Git 写操作、没有安装 Tailscale、没有新开 Funnel、没有修改 LocalBridge 源码/运行配置，也没有停掉原 cloudflared 或 LocalBridge 服务。** 所有示例命令均是未来授权后的预案，不代表已执行或已通过验收。
