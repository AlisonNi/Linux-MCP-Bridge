# 后台服务、隧道自动重连、多工作区与急停（v0.3.0-dev 起，本页更新至 v0.5.2-dev / 2026-10-19）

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
