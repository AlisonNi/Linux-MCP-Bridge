# LocalBridge 新手使用指南（RK3588 / Linux）

LocalBridge 通过受控的 MCP（Model Context Protocol）服务，让 ChatGPT、Arena 等支持自定义 MCP 的客户端安全访问你授权的项目目录，完成代码读写、沙箱命令、Linux 观察/构建及可选 RK3588 硬件测试。

```text
ChatGPT / Arena  ──HTTPS──▶  公网隧道（限时） ──▶  本机 LocalBridge (127.0.0.1:6793)  ──▶  授权项目目录
```

> **原则**：默认仅本机回环监听；公网入口有硬截止时间；所有扩展能力（Linux 观察、构建 Profile、RK3588 硬件测试、实验性 Worker、桌面控制）默认关闭，均需本机显式配置。

---

## 1. 环境准备

需要 **Linux（RK3588 `aarch64` 或 `x86_64`）**、**Node.js >= 24**、**`systemd --user`** 和 **`bubblewrap`（`bwrap`）**。

```bash
cd /path/to/Linux-MCP-Bridge
node --version          # 需 >= v24
command -v bwrap        # 沙箱命令必需
npm ci --omit=dev       # 首次安装运行依赖
./scripts/lb -h         # 查看 CLI 帮助
```

---

## 2. 注册与管理工作区

“工作区”即你授权给 AI 访问的单个项目目录（必须是绝对路径，不能是 `$HOME` 或 `/`）。

```bash
# 首次创建配置并添加第一个工作区
./scripts/lb init /path/to/your/project my-project

# 已有配置时追加更多工作区（路径在前，名称在后）
./scripts/lb add /path/to/another/project project-2

# 查看已登记的工作区 ID 与权限
./scripts/lb list
```

常用工作区管理命令（`<ID>` 为 `./scripts/lb list` 中的 UUID，不是 token）：

| 操作 | 命令 |
|---|---|
| 启用 / 停用工作区 | `./scripts/lb enable <ID>` / `./scripts/lb disable <ID>` |
| 开启 / 关闭文件写入 | `./scripts/lb set-write <ID> on\|off` |
| 开启 / 关闭命令执行 | `./scripts/lb set-commands <ID> on\|off` |
| 开启 / 关闭宿主 Bash（默认关，走沙箱） | `./scripts/lb set-shell <ID> on\|off` |
| 开启 / 关闭桌面控制（默认关） | `./scripts/lb set-desktop <ID> on\|off` |
| 轮换令牌（立即作废旧地址） | `./scripts/lb rotate <ID>` |
| 从配置移除（不删除项目文件） | `./scripts/lb remove <ID>` |

> **权限说明**：新工作区默认 `enabled=true, write=true, commands=true, shell=false (sandbox), desktop=false`。公网启动要求工作区及运行代码不存在符号链接或组/其他用户写权限（若遇到 `PUBLIC_UNTRUSTED_PATH`，对源码执行 `chmod go-w src/*.cjs scripts/*.cjs scripts/*.py` 即可）。

---

## 3. 启动服务与远程接入

### 3.1 仅本机启动（不开放公网）

```bash
./scripts/lb start
./scripts/lb status
```

### 3.2 临时公网启动（二选一）

两种模式都要求交互键入精确的 **`PUBLIC`**，并设置 1–72 小时硬截止期限，到期自动停止。

**方式 A：Tailscale Funnel（推荐，固定 `*.ts.net` 域名）**

需先启动你的私有用户态 `tailscaled`（带 `--statedir` 且 socket 权限 `0600`）：

```bash
umask 0077
/path/to/tailscaled \
  --tun=userspace-networking \
  --statedir=$HOME/.local/state/localbridge-linux/tailscale-lab \
  --state=$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.state \
  --socket=$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock &

LB_TAILSCALE=/path/to/tailscale \
LB_TAILSCALE_SOCKET=$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock \
./scripts/lb start --funnel 2
```

**方式 B：Cloudflare Quick Tunnel（免域名，地址随重启变化）**

```bash
./scripts/lb start --public 2
```

### 3.3 获取连接地址并接入 ChatGPT / Arena

```bash
./scripts/lb show-url <WORKSPACE_ID>
```

1. 复制输出的完整 HTTPS URL（包含 `/mcp/<token>`）。
2. 在 ChatGPT / Arena 的「添加自定义 MCP 服务器」中粘贴该 URL，Authentication 选 **No authentication（无需身份验证）**。
3. 不要把该 URL 当普通网页直接打开（会返回 `INITIALIZE_REQUIRED`），也不要把 token 发进聊天内容。

---

## 4. 停止、急停与排障

```bash
./scripts/lb status     # 查看服务、隧道健康状态与截止时间
./scripts/lb stop       # 正常停止服务与隧道
./scripts/lb panic      # 紧急停止：立即切断隧道并终止所有运行中的命令
```

常见报错速查：

| 现象 / 报错 | 原因与处理 |
|---|---|
| `PUBLIC_UNTRUSTED_PATH` | 运行文件或工作区存在组/他写权限；检查目录权限并对源码执行 `chmod go-w src/*.cjs scripts/*.cjs scripts/*.py`。 |
| `QUICK_API_RATE_LIMIT` / `EDGE_TCP_CONNECT_FAILED` | Cloudflare 临时限流或出站 TCP 7844 不通；等待退避或改用 `--funnel`。 |
| `FUNNEL_PRIVATE_SOCKET_INVALID` | `tailscaled.sock` 权限不是 `0600`；执行 `chmod 0600 <sock>`。 |
| `FUNNEL_PUBLIC_CHECK_FAILED` + `no TailscaleVarRoot` | 启动 `tailscaled` 时缺少 `--statedir=<dir>`，无法读取证书目录。 |
| `UNREACHABLE-ROOT` | 外部存储/挂载目录离线；恢复挂载或用 `./scripts/lb remove <ID>` 移除失效条目。 |

---

## 5. 进阶能力

如需启用 **通用 Linux 观察/诊断/构建 Profile**、**RK3588 硬件测试（V4L2/RKNN/RGA）** 或 **实验性 Worker 后端**，请参阅 [COMMANDS.md](COMMANDS.md)。


## 6. Native Worker 与 Tailscale HTTPS 入口

普通模式可继续按第 3 节操作。启用 Native 时，使用非 root Linux 用户、Node.js 24 或以上、可用的用户级 systemd manager 和 bubblewrap。首次构建通知组件还需要 C 编译器。

1. 准备独立的 v2 配置文件，权限设为 `0600`。只启用一个 Private 工作区，使用新生成的 64 位十六进制 Token，设置 `commands=true`、`shell=false`、`desktop=false`。只需读文件时设 `write=false`，省略 `filesystemTrust`。使用自己的文件和目录，避免暴露生产项目。
2. 使用三个互不嵌套的绝对路径作为工作区根、入口状态目录和 Transport 目录。入口和 Transport 目录使用 `0700`，入口路径尽量短。准备一个已登录、在线且 `serve status` 为空的专用 Tailscale daemon。使用可执行文件和该 daemon 的 socket 的绝对路径。
3. 按 [README 的命令序列](README.md#native-worker-与-tailscale-https-快速上手)构建 Transport，执行 `native-check`。看到 `preflight-verified` 后启动前台 Worker。看到 `ready` 后，在另一终端启动 HTTPS Ingress。Serve 仅供 Tailnet 设备访问。获批的公网 Funnel 使用显式 `--transport funnel --https-port 8443`。若获批使用标准 HTTPS 端口，传入 `--https-port 443 --allow-port-443`，URL 可省略端口。Funnel 使用专用节点的 Tailscale DNS 名称。
4. 从 `native-https-status` 获取 origin，再在私有终端使用 `native-url`。Serve 从另一台 Tailnet 设备验证，Funnel 从未接入该 Tailnet 的公网设备验证。成功连接后，若执行 Handoff，用新会话查询原 `jobId`。完整 MCP URL 的路径包含凭据。
5. 结束时先 `native-https-stop`。确认 `routeRevoked=true`、专用 daemon 无配置且独立客户端无法建立新会话，再运行 `native-stop` 并核对关闭回执。只读归档需另开窗口，步骤和租期见 [Native HTTPS 入口](COMMANDS.md#native-https-入口)。

| 现象 | 排查 |
| --- | --- |
| `untrusted Native runtime` | 核对 Node.js、启动器、源码、依赖及祖先路径。所有权须符合 Runtime Trust，移除非预期的组和其他用户写权限。 |
| `NATIVE_ENTRY_LOCATION_REFUSED` / `NATIVE_ENTRY_PATH_LIMIT` | 使用三处互不嵌套的规范绝对路径。入口过长时改用更短的私有目录。 |
| `FUNNEL_PRIVATE_SOCKET_INVALID` / `NATIVE_HTTPS_INGRESS_DAEMON_NOT_IDLE` | 确认 `--socket` 指向本次专用的本地 Unix socket，并用该 socket 只读查看现有路由。发现残留时核对所有权。 |
| `NATIVE_ENTRY_MANAGER_TIMEOUT` | 用当前普通用户检查 `systemctl --user show -p Version` 和用户总线响应。 |
