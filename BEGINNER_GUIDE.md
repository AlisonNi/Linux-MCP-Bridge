# LocalBridge 从零到第一次连接

先选一个场景：[本机体验](#场景-a本机快速体验)、[多设备私有接入](#场景-b个人多设备私有接入)、[固定公网地址](#场景-c网页或云端-ai-接入)、[团队共享目录](#场景-d多人共享目录)。

## 四个概念先弄明白

1. **普通 Bridge / Native Worker**。普通 Bridge 适合快速体验。Native Worker 把作业放在独立的 systemd 用户级进程里，交接时可以换 MCP 前台并继续查询原作业。已经停止的 Worker 可另开只读归档。
2. **Serve / Funnel**。Serve 只服务同 Tailnet 内获准的设备。Funnel 让公网客户端用专用节点的 Tailscale HTTPS 域名访问，客户端可以不装 Tailscale。两者都用 URL 路径里的工作区 Token。
3. **目录与配置**。工作区根、`ENTRY_DIR`、`TRANSPORT_DIR` 三个目录互不嵌套，Private 示例均为 `0700`。 `CONFIG_PATH` 是另一个 `0600` 的文件。入口用短绝对路径，因为运行时会在它下面生成 Unix socket。
4. **确认、租期和端口**。ACK 明确开启对应能力，`--duration-ms` 为 Worker 或归档 MCP 授权时长，`--max-duration-ms` 为 Ingress 上限。在线路由取两者较早的截止。以下用 `8443`，地址要带 `:8443`。Serve 默认端口为 `443`，使用 `--https-port 443` 即可。获批用 Funnel 的 `443` 时须传 `--https-port 443 --allow-port-443`，URL 可省略端口。两者也支持 `10000`。

## 场景 A：本机快速体验

使用普通用户，准备 Node.js 24+、Git、bubblewrap 和用户级 systemd。先安装项目：

```bash
git clone https://github.com/AlisonNi/Linux-MCP-Bridge.git
cd Linux-MCP-Bridge
node --version
command -v bwrap
npm ci --omit=dev
```

首次体验可创建一个空项目。以下路径应尚未使用。已有配置时，改用 `./scripts/lb add "$HOME/localbridge-demo" local-demo` 注册新工作区。

```bash
mkdir -m 700 "$HOME/localbridge-demo"
printf 'Hello LocalBridge\n' > "$HOME/localbridge-demo/probe.txt"
./scripts/lb init "$HOME/localbridge-demo" local-demo
./scripts/lb start
./scripts/lb status
./scripts/lb list
```

在私有终端运行以下命令，按工作区名称或 ID 选出演示项目的地址。在同机客户端添加 Streamable HTTP 服务器并尝试读取 `probe.txt`。

```bash
./scripts/lb url
```

本机地址使用 `127.0.0.1`。客户端若有认证下拉框且只使用路径 Token，可选 “No authentication”。使用完整地址仍需要保密。用完运行 `./scripts/lb stop`，紧急停止普通 Bridge 则用 `./scripts/lb panic`。权限管理和普通 Bridge 的 Quick、Named、Funnel 见[命令参考](COMMANDS.md#高频启停)。

## 场景 B：个人多设备私有接入

### 首次准备

复用场景 A 的依赖，额外准备 C 编译器、Node.js 开发头文件、OpenSSL CLI 和可用的 `systemctl --user`。选择你拥有、符合 Runtime Trust 的安装路径。准备已登录、在线且开启 HTTPS 的专用 Tailscale daemon，取得 CLI 和 socket 的绝对路径。本例的 shell 变量需要在每个终端设置一致，可把下面的模板保存为私有环境文件并在各终端用 `source` 加载。

```bash
export NATIVE_BASE="$HOME/.lbn"
export WORKSPACE_ID='native-demo'
export WORKSPACE_ROOT="$NATIVE_BASE/work"
export CONFIG_PATH="$NATIVE_BASE/config.json"
export ENTRY_DIR="$NATIVE_BASE/entry"
export TRANSPORT_DIR="$NATIVE_BASE/transport"
export TAILSCALE_BIN='/absolute/path/to/tailscale'
export TAILSCALE_STATE="$HOME/.local/state/localbridge-linux/native-demo-tail"
export TAILSCALE_SOCKET="$TAILSCALE_STATE/tailscaled.sock"
```

把 Tailscale CLI 路径替换成实际值。已有专用 daemon 时，填写它的实际 socket 路径。专用状态和 socket 必须位于 `$HOME/.local/state/localbridge-linux/` 下且在工作区外，目录和 socket 都只允许当前用户访问。

若还没有专用 daemon，可在单独的前台终端用已安装的 `tailscaled` 建立用户态节点。保留系统或生产节点的既有设置。

```bash
TAILSCALED_BIN='/absolute/path/to/tailscaled'
(umask 077; mkdir -p -- "$TAILSCALE_STATE")
"$TAILSCALED_BIN" --tun=userspace-networking --statedir="$TAILSCALE_STATE" --state="$TAILSCALE_STATE/tailscaled.state" --socket="$TAILSCALE_SOCKET"
```

在另一终端执行 `chmod 600 "$TAILSCALE_SOCKET"`，再用 `"$TAILSCALE_BIN" --socket "$TAILSCALE_SOCKET" up` 登录或完成节点注册。确保 Tailnet 管理员已启用 HTTPS 证书，并为 Serve 配好设备访问规则。场景 C 还需节点具备 Funnel 能力。此处只准备专用节点，HTTPS 路由由后续 Native Ingress 命令建立。

首次在尚未使用的 `NATIVE_BASE` 下准备文件。场景 B 和 C 共用这一配置格式。

```bash
(
set -eu
umask 077
mkdir -m 700 -- "$NATIVE_BASE"
mkdir -m 700 -- "$WORKSPACE_ROOT" "$ENTRY_DIR" "$TRANSPORT_DIR"
printf 'Hello Native Worker\n' > "$WORKSPACE_ROOT/probe.txt"
token=$(openssl rand -hex 32)
TOKEN="$token" node - <<'JS'
const fs = require('node:fs');
const { WORKSPACE_ID, WORKSPACE_ROOT, CONFIG_PATH, TOKEN } = process.env;
if (!/^[0-9a-f]{64}$/.test(TOKEN || '')) throw new Error('Token generation failed');
const workspaces = [{
  id: WORKSPACE_ID, name: 'Native demo', root: WORKSPACE_ROOT, token: TOKEN,
  enabled: true, commands: true, write: false, shell: false, desktop: false
}];
fs.writeFileSync(CONFIG_PATH, JSON.stringify({ version: 2, workspaces }, null, 2) + '\n',
  { mode: 0o600, flag: 'wx' });
JS
unset token
chmod 600 "$CONFIG_PATH"
./scripts/lb native-build-transport "$TRANSPORT_DIR"
)
```

这份最小配置仅启用一个 Private 工作区，允许沙箱作业，关闭 MCP 文件写入、宿主 Shell 和桌面。测试工作区应只放演示文件。长期使用前按实际需求选择工作区授权。

### 日常启动（3 步）

**1. 在终端 A 检查并启动。** 预检应返回 `preflight-verified`，启动应返回 `ready`。保持前台运行。

```bash
./scripts/lb native-check --workspace "$WORKSPACE_ID" --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --transport-dir "$TRANSPORT_DIR" &&
./scripts/lb native-start --workspace "$WORKSPACE_ID" --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --transport-dir "$TRANSPORT_DIR" --duration-ms 900000 --ack I_UNDERSTAND_NATIVE_ENTRY_OPT_IN
```

**2. 在终端 B 检查专用 daemon。** `serve status` 应显示 `No serve config`。确认后启动私有 Serve，保持前台运行。

```bash
"$TAILSCALE_BIN" --socket "$TAILSCALE_SOCKET" status
"$TAILSCALE_BIN" --socket "$TAILSCALE_SOCKET" serve status
./scripts/lb native-https-ingress --workspace "$WORKSPACE_ID" --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --transport serve --https-port 8443 --tailscale "$TAILSCALE_BIN" --socket "$TAILSCALE_SOCKET" --max-duration-ms 900000 --ack I_UNDERSTAND_ISOLATED_NATIVE_HTTPS_INGRESS
```

**3. 在终端 C 查 origin。** 将 `native-https-status` 的 origin 原样填入 `HTTPS_ORIGIN`（例如 `HTTPS_ORIGIN='https://<你的节点域名>.ts.net:8443'`），在私有终端获取地址，在另一台获准的 Tailnet 设备上验证初始化、工具列表和 `read_file`。

```bash
./scripts/lb native-https-status --entry-dir "$ENTRY_DIR"
./scripts/lb native-url --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --origin "$HTTPS_ORIGIN"
```

### 用完关闭（2 步）

1. 运行 `./scripts/lb native-https-stop --entry-dir "$ENTRY_DIR"`，确认 `routeRevoked=true`，再从原独立客户端确认无法建立新会话。
2. 运行 `./scripts/lb native-stop --entry-dir "$ENTRY_DIR"`，再用 `./scripts/lb native-evidence --entry-dir "$ENTRY_DIR" --config "$CONFIG_PATH"` 检查 `closed`、关闭回执和终态清理。出现 `cleanup-warning` 时保留证据并核查原 daemon 的路由所有权。

## 场景 C：网页或云端 AI 接入

获得独立公网授权后，使用场景 B 的单工作区 Private 配置、随机 Token 和 `0600` 权限完成第 1 步。确认 Tailscale 管理侧已启用 HTTPS 和节点 Funnel 能力，专用 daemon 当前无路由。在终端 B 执行以下命令替代 Serve 步骤：

```bash
./scripts/lb native-https-ingress --workspace "$WORKSPACE_ID" --config "$CONFIG_PATH" --entry-dir "$ENTRY_DIR" --transport funnel --https-port 8443 --tailscale "$TAILSCALE_BIN" --socket "$TAILSCALE_SOCKET" --max-duration-ms 900000 --ack I_UNDERSTAND_ISOLATED_NATIVE_HTTPS_INGRESS
```

按场景 B 第 3 步用 `native-url` 生成完整地址。公网 origin 形如 `https://<你的节点域名>.ts.net:8443`。在支持自定义远程 Streamable HTTP MCP 的网页或云端客户端粘贴完整地址。客户端若需要认证配置，按其路径 Token 接入方式配置，完整 URL 只进入私有配置。先从未接入该 Tailnet 的独立网络验证 DNS、TLS 和 MCP 会话。用完执行场景 B 的两步关闭顺序，本场景的不可达确认也从独立公网完成。

## 场景 D：多人共享目录

由管理员准备受信 GID，并确认实际服务用户属于该组。用 `getent group "$COLLAB_GROUP"` 查询数字 GID，用 `id` 检查当前账号组成员。先用独立的样例树验证权限。以下是场景 B 的工作区条目中需要调整的字段，保留原来的 `id`、`name`、`root`、`token` 和 `enabled`。

| 模式 | 配置字段 | 文件权限和用途 |
| --- | --- | --- |
| Group Read | `filesystemTrust: {"mode":"group-read","gid":1234}`，`write=false` | 目录 `0750`、文件 `0640` 或 `0750`，用于按组查看。 |
| Trusted Group | `filesystemTrust: {"mode":"trusted-group","gid":1234,"owners":[1001]}`，按需 `write=true` | 目录 `2770`、文件 `0660` 或 `0770`，需要 owning-group Default ACL。MCP 允许根层排他新建。 |

`1234` 和 `1001` 是示例数字，请替换为受信的 GID 和协作者 UID。两种模式均设 `commands=false`、`shell=false`、`desktop=false`。在服务用户可以创建目录且协作组可安全遍历的父目录下，用尚未使用的 `SHARED_ROOT` 准备测试树。以下两段选一段，`COLLAB_GROUP` 填实际组名。

```bash
# Group Read
install -d -m 0750 -g "$COLLAB_GROUP" "$SHARED_ROOT"
# Trusted Group（单独使用，系统须安装 setfacl）
install -d -m 2770 -g "$COLLAB_GROUP" "$SHARED_ROOT"
setfacl -m d:u::rwx,d:g::rwx,d:o::--- "$SHARED_ROOT"
```

将共享目录填为工作区绝对 `root`，用 `getfacl "$SHARED_ROOT"` 核对 ACL。已有数据应由管理员按共享策略逐项核对权限。检查配置和 ACL 后使用 Native `native-check` 和实时入口流程。普通本地 Bridge 与停机归档不能沿用共享授权。[完整共享策略](COMMANDS.md#共享工作区权限)

## 日常维护与报错自查

- 看状态时运行 `./scripts/lb native-status --entry-dir "$ENTRY_DIR" --config "$CONFIG_PATH"`。暂停接新任务并记下原作业 ID 后，用 `./scripts/lb native-handoff --entry-dir "$ENTRY_DIR"` 替换 MCP 前台。新客户端会话用原 ID 查作业，避免重复提交。
- 停机后核实关闭回执，再用 `./scripts/lb native-jobs --entry-dir "$ENTRY_DIR" --config "$CONFIG_PATH"` 列历史，用 `./scripts/lb native-job "$JOB_ID" --entry-dir "$ENTRY_DIR" --config "$CONFIG_PATH"` 读取指定结果。
- 需要临时 MCP 读取归档时，运行 `./scripts/lb native-archive-mcp --entry-dir "$ENTRY_DIR" --config "$CONFIG_PATH" --duration-ms 900000 --ack I_UNDERSTAND_NATIVE_ENTRY_OPT_IN`。需要远程访问且已独立授权时，用原 Ingress 示例加 `--archive-mode`。先撤归档路由并独立复核，再停止归档前台。归档路由与 MCP 使用独立租期。

| 报错 | 原因 | 检查或处置 |
| --- | --- | --- |
| `untrusted Native runtime` | 可执行文件、依赖或祖先路径权限不符合要求。 | 确认是自己的私有安装目录后，可运行 `chmod -R go-w -- "$INSTALL_DIR"`。对共享工作区保留其专用权限，另外检查安装路径的祖先。 |
| `NATIVE_ENTRY_PATH_LIMIT` | 入口路径加上 Socket 名称过长。 | 新会话使用较短的私有路径，例如 `export ENTRY_DIR="$NATIVE_BASE/e"`。后续命令使用同一路径。 |
| `NATIVE_HTTPS_INGRESS_WORKSPACE_NOT_ISOLATED` | 配置中启用了多个工作区。 | 使用独立配置，仅留一个 enabled 工作区并运行 `chmod 600 "$CONFIG_PATH"`。 |
| `FUNNEL_CREDENTIAL_SCOPE_INVALID` | 专用 socket 的父目录不在受保护状态树内，或与工作区重叠。 | 用 `realpath "$(dirname "$TAILSCALE_SOCKET")"` 检查路径，使用受保护状态树内的专用 daemon。 |
| `FUNNEL_PRIVATE_SOCKET_INVALID` | socket 路径或归属不符。 | 用 `stat "$TAILSCALE_SOCKET"` 核对专用 socket，同一绝对路径传给 `--socket`。 |
| HTTPS 或 Funnel 不可用 | 节点未登录、HTTPS 未启用或缺少 Funnel 能力。 | 用 `"$TAILSCALE_BIN" --socket "$TAILSCALE_SOCKET" status --json` 核对节点在线与能力，再由 Tailnet 管理员处理策略。 |
| `NATIVE_HTTPS_INGRESS_DAEMON_NOT_IDLE` | 专用 daemon 已有路由。 | 用 `"$TAILSCALE_BIN" --socket "$TAILSCALE_SOCKET" serve status` 查现有路由并核实归属。 |
| `NATIVE_ENTRY_MANAGER_TIMEOUT` | 用户级 manager 响应超时。 | 用同一普通用户执行 `systemctl --user show -p Version` 检查总线。 |
