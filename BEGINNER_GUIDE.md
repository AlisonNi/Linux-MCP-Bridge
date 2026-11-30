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
cd /path/to/LocalBridge-Linux-RK3588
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
