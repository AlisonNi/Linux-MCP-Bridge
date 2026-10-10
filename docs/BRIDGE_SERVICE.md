# 后台服务、隧道自动重连、多工作区与急停（v0.3.0-dev 起，本页更新至 v0.5.2-dev）

对应 Windows 原版 LocalBridge 的“隧道自动重启 + 健康检查 + 多工作区 + 紧急停止”。Linux 版没有图形管理界面，全部用板上本机命令 `scripts/lb` 控制。**这些命令只在板上本机终端运行，远程 MCP 客户端无法调用它们。**

## 组成

| 文件 | 作用 |
| --- | --- |
| `src/bridge.cjs` | 服务主程序：在 127.0.0.1:6793 同时服务所有已启用工作区；`--tunnel` 时再运行带自动重连的 Quick Tunnel |
| `src/tunnel.cjs` | 隧道管理（移植自 Windows `tunnel.cjs`）：解析地址 + 等到 `Registered tunnel connection` 才算连通；异常退出按 1/2/5/10/30 秒退避重启；每 15 秒自检公网 `/healthz`，自检失败只标记 degraded，**不会因此换地址** |
| `scripts/lb` | 控制命令：生成并控制 systemd **用户**服务 `localbridge.service`（不需要 root） |
| `src/setup.cjs` | 新增 `add` / `list` / `remove`，`show-url` 可接隧道域名 |

## 命令

在项目目录执行（下面用 `scripts/lb`）：

| 命令 | 说明 |
| --- | --- |
| `scripts/lb init /绝对路径 名称` | 首次创建配置（只读、命令关闭） |
| `scripts/lb add /绝对路径 名称` | 追加工作区（只读、命令关闭；最多 24 个；同一目录不能重复） |
| `scripts/lb list` | 列出工作区 id / 启用 / 写入 / 命令 / 名称 / 路径（**不显示令牌**） |
| `scripts/lb remove ID` | 删除工作区（它的地址立即失效；最后一个只能 disable） |
| `scripts/lb set-write ID on\|off`、`set-shell ID on\|off`、`enable ID`、`disable ID`、`rotate ID` | 同 `setup.cjs` |
| `scripts/lb start` | 仅本机启动（127.0.0.1:6793） |
| `scripts/lb start --public [小时]` | 同时开隧道：**所有已启用工作区**都可从公网访问，各用自己的令牌和权限（含 write/shell）。需要手动输入 `PUBLIC` 确认。公开时长 1–72 小时，默认 12；到时服务自动停止 |
| `scripts/lb status` | 服务 / 隧道状态 / 域名 / 地址是否变过 / 自检结果 / 公开截止时间（不含令牌） |
| `scripts/lb url` | 输出完整地址（**含令牌**），只在私人终端执行；隧道重连换地址后会提示重新发送 |
| `scripts/lb stop` | 正常停止 |
| `scripts/lb panic` | **急停**：关隧道、断开所有会话、终止所有命令、停止服务，并检查端口已关闭。服务本来就没在运行时（例如公网期限已到、服务已自行停止），会显示上次的状态和停止时间 |
| `scripts/lb logs [N]` | 服务日志（程序不打印令牌；cloudflared 输出只留在内存，不落盘） |

## 设计要点与安全

- **不开机自启**：生成的服务文件故意没有 `[Install]` 段，无法 `enable`；重启板子后需手动 `scripts/lb start`。
- **Linger**：没有 linger 时，用户的最后一个登录会话结束后，systemd 用户管理器会连同本服务一起停止。`scripts/lb start` 会提示当前 Linger 状态。是否执行 `loginctl enable-linger` 需要用户另行决定。
- `KillMode=control-group`：停止或急停时，systemd 会清掉服务控制组里的全部进程，包括用 `setsid` 脱离进程组的命令；`UMask=0077`，`NoNewPrivileges=yes`，`Restart=on-failure`（急停和到期退出码为 0，不会被自动拉起）。
- 公网模式前置检查（与 `public-session.sh` 相同）：运行时代码、依赖、node 必须在 HOME 下且不可被组或其他用户写；**每个已启用工作区根目录必须是 700**（板上 umask 为 0002，新建目录默认 775，需要先 `chmod 700 目录`）。
- 公网模式需要环境变量确认（由 `lb start --public` 在输入 PUBLIC 后写入服务文件），不能误开。
- 状态文件 `~/.local/state/localbridge-linux/bridge-status.json`（600）只含状态和隧道域名，不含令牌。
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

- Quick Tunnel 只适合测试：地址随机、每次重连会变、无可用性保证、200 并发上限、部分安全软件会拦截 trycloudflare。长期使用建议方案 C（Cloudflare Access 服务令牌 + 命名隧道）。
- 尚未实现“每个会话在本机逐次确认”；这是公网开放写入或命令时的后续安全措施。
- 命令执行默认在 bubblewrap 沙箱中（不是完整安全边界；bubblewrap 缺失时需用户确认才会无沙箱运行），详见 `docs/COMMANDS.md`。
