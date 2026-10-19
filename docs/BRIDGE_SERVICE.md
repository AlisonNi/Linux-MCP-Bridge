# 后台服务、隧道自动重连、多工作区与急停（v0.3.0-dev 起，本页更新至 v0.5.2-dev / 2026-10-19）

对应 Windows 原版 LocalBridge 的“隧道自动重启 + 健康检查 + 多工作区 + 紧急停止”。Linux 版没有图形管理界面，用板上本机命令 `scripts/lb` 控制。MCP 没有对应管理专用工具；已授权宿主 Bash 仍具有服务账号的文件/命令权限，不能声称它无法调用本机命令。

## 组成

| 文件 | 作用 |
| --- | --- |
| `src/bridge.cjs` | 服务主程序：在 127.0.0.1:6793 同时服务所有已启用工作区；`--tunnel` 为Quick、`--named` 为固定域名命名隧道 |
| `src/tunnel.cjs` | 隧道管理（移植自 Windows `tunnel.cjs`）：解析地址并等到注册记录，公网可用仍需实际请求确认；异常退出按 1/2/5/10/30 秒退避重启；每 15 秒自检公网 `/healthz`，自检失败只标记 degraded，**不会因此换地址** |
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
| `scripts/lb named-check` | 离线检查命名隧道配置权限、位置与cloudflared ingress语法；不联网、不修改服务 |
| `scripts/lb maintenance` | 仅经loopback查询所有已启用工作区的作业；有活动作业退出1、无法确认退出2，无活动退出0；快照不代表已锁定维护窗口 |
| `scripts/lb restart [--public 小时 / --named 小时]` | 先校验参数、检查作业和确认公开，再停止并重新启动；忙碌或无法确认则拒绝。无参数按原行为启动为local，切勿用于保留公网配置 |
| `scripts/lb status` | 服务 / 隧道状态 / 域名 / 地址是否变过 / 自检结果 / 公开截止时间（不含令牌）；服务 inactive 或状态 PID 不符时标注历史快照 |
| `scripts/lb url` | 输出完整地址（**含令牌**），只在私人终端执行；隧道重连换地址后会提示重新发送 |
| `scripts/lb stop` | 正常停止 |
| `scripts/lb panic` | **急停**：关隧道、断开所有会话、终止所有命令、停止服务，并检查端口已关闭。服务本来就没在运行时（例如公网期限已到、服务已自行停止），会显示上次的状态和停止时间 |
| `scripts/lb logs [N]` | 服务日志（程序不打印令牌；cloudflared 输出只留在内存，不落盘） |

## 设计要点与安全

- **传输**：scripts/lb 默认 HTTP/2；本机 LB_TUNNEL_PROTOCOL=http2|auto|quic 可覆盖。auto 启动宽限 180 秒，显式协议 90 秒。HTTP/2 仍需 TCP 7844，auto/QUIC 可能受 UDP 链路影响。
- **就绪与诊断**：start 只有公网自检 healthy 才报告可接入；截止时仍失败返回非零并保留本地服务。status 显示配置/实际协议、重试次数和安全诊断；云端原始日志不落盘。Node 自检使用已有环境代理，保持 TLS 验证。实际排障与验证见 [公网恢复记录](TUNNEL_RECOVERY_2026-10-14.md)。
- **不开机自启**：生成的服务文件故意没有 `[Install]` 段，无法 `enable`；重启板子后需手动 `scripts/lb start`。
- **Linger**：没有 linger 时，用户的最后一个登录会话结束后，systemd 用户管理器会连同本服务一起停止。`scripts/lb start` 会提示当前 Linger 状态。是否执行 `loginctl enable-linger` 需要用户另行决定。
- `KillMode=control-group`：停止或急停时，systemd 会清掉服务控制组里的全部进程，包括用 `setsid` 脱离进程组的命令；`UMask=0077`，`NoNewPrivileges=yes`，`Restart=on-failure`（急停和到期退出码为 0，不会被自动拉起）。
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
