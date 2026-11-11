# LocalBridge 新手使用指南（RK3588 开发板）

更新日期：2026-10-29

LocalBridge 让 ChatGPT、Arena 等支持自定义 MCP 的客户端，通过 HTTPS 访问你在 Linux 开发板上授权的项目目录，读写代码、运行命令和查看 Git 状态。

```text
ChatGPT / Arena → 公网 HTTPS 入口 → 板上 LocalBridge → 你授权的项目目录
```

**已有功能不等于当前在线，实时状态以本机检查为准。** 下文的命令由你在开发板的私人终端执行；聊天里的 AI 通过 MCP 工具操作项目。

## 1. 能做什么，有哪些限制

| 项目 | 能力与边界 |
|---|---|
| 文件读写 | 可列目录、搜索、分页读取、创建文件、按版本修改和应用补丁，受工作区权限及路径保护限制。 |
| 沙箱命令 | `commands=true` 且 `shell=false` 时，通过 bubblewrap 执行命令；沙箱不可用会拒绝执行。 |
| 异步命令 | 返回 `jobId`，可查询输出、等待完成、列出或取消作业；同一工作区可以跨对话查询原作业。 |
| 结果归档 | 可分页读取已保存的输出，重启后可查询符合条件的已确认结果；有保留期限和容量限制，不保证输出永久或完整保存。 |
| Git | 专用工具仅提供只读 `status`、`diff`；提交、推送和凭据管理不属于这些工具的能力。 |
| 桌面工具 | 可选的截图、键鼠及控件操作，需要另备 X11、系统 Python/AT-SPI 环境并开启 `desktop`，普通代码开发不需要。 |
| 本机入口 | `scripts/lb start`，默认仅监听开发板的 `127.0.0.1:6793`，云端客户端不能直接访问。 |
| Cloudflare 临时入口 | `scripts/lb start --public 4`，主机名可能随隧道重建改变。 |
| Tailscale 固定入口（推荐） | `scripts/lb start --funnel 4`，复用同一 Tailscale 身份的固定 `*.ts.net` 主机名，仍受公开期限限制。 |
| 命令跨 MCP 重启保活 | **未实现**；worker 仍是本机原型，不能因为有相关源文件就当作可用功能。 |
| 开机自启 | **没有启用**；开发板重启后需要手动启动私有 tailscaled 和 LocalBridge。 |
| 退出最后 SSH 后仍存活 | **未验收，当前 `Linger=no`**；应保留登录会话，不依赖退出所有登录后服务仍可用。 |

**固定域名 ≠ 永久公开 ≠ 进程常驻。** 域名决定“到哪里连接”，公开期限决定“开放多久”，进程和登录状态决定“服务是否还在运行”。开发板断电或离线时，固定域名也无法提供服务。

## 2. 第一次使用：准备环境和项目目录

### 2.1 进入仓库，检查依赖

本板使用以下路径；**其他机器换成自己的路径**，不要照搬用户名和安装目录。

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
export PATH="$HOME/.local/opt/node-v24.21.0-linux-arm64/bin:$PATH"
node --version
scripts/lb -h
```

需要 Node.js 24 或更高版本、可用的 `systemd --user`，以及已安装的项目依赖。沙箱命令需要 `/usr/bin/bwrap` 或 `/bin/bwrap`；可以检查：

```bash
command -v bwrap
```

若这是刚获取的仓库、还没安装 Node.js 项目依赖，在仓库目录执行一次：

```bash
npm ci --omit=dev
```

本板已备有 Tailscale CLI 和私有 daemon 用户单元，第 4 节直接复用它们；其他机器还需先准备对应二进制、私有身份与用户单元，不能只复制环境变量就使用 Funnel。

### 2.2 建立或查看工作区

“工作区”就是允许 AI 访问的项目文件夹。先查看已有配置：

```bash
scripts/lb list
```

如果配置尚不存在，用 `init` 创建第一份配置；已有配置就使用 `add`，不要重复 `init`。目录必须已存在，使用绝对路径，不能选整个家目录或磁盘根目录。

工作区可以直接位于 TF 卡等家目录外的挂载路径，例如 `/media/usb0/reference`，无需移动到 `$HOME`。公网启动和 Coding 预检会检查完整父目录链：不允许符号链接，父目录须由当前用户或 root 持有，且不可被组或其他用户写入；工作区本身仍须由当前用户持有并设为 `700`。检查不会自动修改权限。先挂载 TF 卡再使用；已在 `scripts/lb list` 中登记的目录不用重复 `add`。LocalBridge 运行代码和 Node 的原有家目录检查保持。

挂载路径暂时不存在时，对应工作区条目会被单独隔离，其余工作区和本机管理命令仍可使用：它没有可用 MCP 地址，`scripts/lb list` 标记 `UNREACHABLE-ROOT`，`scripts/lb status` 与 `scripts/lb unreachable` 会列出条目和修复提示。公网启动在存在已启用的失效条目时直接拒绝；如果所有已启用工作区都失效，本机服务也明确拒绝启动，不会留下看似在线却无法连接的状态。先恢复原路径，或在本机用 `scripts/lb remove ID` 删除该条目；不要用空目录顶替已启用的工作区，也不要放宽配置文件权限。

下面是本板的真实工程路径示例，**执行前确认这正是你愿意授权的目录，否则先修改它**：

```bash
PROJECT_DIR="/home/cat/Projs/yolo/rk3588_3d_semantic_perception_test"
```

二选一执行：

```bash
# 仅首次、配置不存在时使用：
scripts/lb init "$PROJECT_DIR" my-project
```

```bash
# 已有配置，增加另一个尚未登记的目录时使用：
scripts/lb add "$PROJECT_DIR" my-project
```

`init` 和 `add` 创建的普通工作区默认启用、可写、允许沙箱命令，桌面关闭。**先配置好权限，再开放公网；服务已公开时，新增的启用工作区也会成为可访问范围。** 不要把密钥或 LocalBridge 凭据目录作为项目分享出去。

### 2.3 工作区管理命令

先取得工作区 ID，并把它保存到当前终端变量；这里输入的是 ID，**不是 token 或完整 URL**：

```bash
scripts/lb list
read -r -p '输入要管理的工作区 ID：' WORKSPACE_ID
```

| 要做什么 | 命令 |
|---|---|
| 查看全部目录及权限 | `scripts/lb list` |
| 启用指定工作区 | `scripts/lb enable "$WORKSPACE_ID"` |
| 暂停指定工作区访问 | `scripts/lb disable "$WORKSPACE_ID"` |
| 更换该工作区的 token | `scripts/lb rotate "$WORKSPACE_ID"` |
| 从配置移除工作区 | `scripts/lb remove "$WORKSPACE_ID"` |

`remove` 只移除共享配置，不删除工程文件；最后一个工作区不能移除，可用 `disable` 停用。停用、撤销权限或轮换令牌可能中断访问和作业，应先保存进度。

每个工作区有独立 ID 和 token。**新增目录要取它自己的新 URL**，原来工作区的地址不会自动变成新目录的入口。令牌轮换后也要重新取址并更新客户端连接。

## 3. 权限怎么选

这里有五个配置项：`enabled` 是工作区总开关，另外四项控制具体能力。

| 配置项 | 含义 |
|---|---|
| `enabled` | 是否允许通过该工作区地址访问。 |
| `write` | 文件工具能否创建、修改文件及应用补丁。 |
| `commands` | 是否允许提交命令，是命令执行的总开关。 |
| `shell` | 命令开启时，`false` 使用沙箱，`true` 使用服务账号的宿主 Bash。 |
| `desktop` | 是否开放可选的桌面工具。 |

| 常用组合（`enabled=true`） | write | commands | shell | desktop |
|---|---|---|---|---|
| 只读查看代码 | false | false | false | false |
| 允许文件编辑，不运行命令 | true | false | false | false |
| 日常代码开发（推荐） | true | true | false | false |

**`shell=false` 不是禁用命令。** `commands=true, shell=false` 才是沙箱命令模式；`commands=false` 时才禁用命令。`shell=true` 会使用宿主 Bash，不应作为沙箱报错的默认修复办法。

选择只读：

```bash
scripts/lb set-write "$WORKSPACE_ID" off
scripts/lb set-commands "$WORKSPACE_ID" off
scripts/lb set-shell "$WORKSPACE_ID" off
scripts/lb set-desktop "$WORKSPACE_ID" off
```

选择日常代码开发：

```bash
scripts/lb set-shell "$WORKSPACE_ID" off
scripts/lb set-desktop "$WORKSPACE_ID" off
scripts/lb set-write "$WORKSPACE_ID" on
scripts/lb set-commands "$WORKSPACE_ID" on
scripts/lb list
```

注意两个限制：

- `write=false` 只限制文件工具，**不能阻止已获准的命令写入项目**。要仅允许读取，必须同时关闭 `commands` 和 `desktop`。
- 普通命令沙箱允许写项目目录，宿主其余文件系统通常只读并遮蔽部分凭据目录；它不是严格的跨项目读取隔离，也不是完整的安全边界。不要在授权项目中放密码、私钥或带 token 的 Git 地址。

## 4. 推荐：用 Tailscale Funnel 启动固定 HTTPS 入口

以下是本板日常手动启动流程。固定入口已可使用，不需要另外创建临时测试工作区。

### 第 1 步：在当前终端指定私有 CLI 和 socket

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
export LB_TAILSCALE="$HOME/.local/opt/tailscale-1.104.1/tailscale"
export LB_TAILSCALE_SOCKET="$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock"
```

socket 是本机程序之间的通信入口，不是网页地址。新开一个终端时，需要重新设置这两个变量；不要改用系统默认 socket 来凑通。

### 第 2 步：手动启动私有 tailscaled

tailscaled 是负责维持 Tailscale 连接的后台进程，先启动它，LocalBridge 才能建立 Funnel：

```bash
systemctl --user start localbridge-tailscaled.service
systemctl --user show localbridge-tailscaled.service -p LoadState -p ActiveState -p MainPID
"$LB_TAILSCALE" --socket="$LB_TAILSCALE_SOCKET" status --json
```

检查 JSON 中：

| 字段 | 应看到什么 |
|---|---|
| `BackendState` | `Running` |
| `Self.Online` | `true` |
| `Self.DNSName` | 以 `.ts.net` 结尾的主机名；使用时去掉末尾可能出现的点。 |

这只是手动启动已有用户单元，**不会启用开机自启，也不会单独公开 MCP**。私有目录中的 `tailscaled.state` 保存登录身份，正常启停通常不需要重新登录；不要删除它或每次新建身份。若一直不是 `Running`，先按第 7 节排查；需要重新登录时，在私人终端完成授权，不分享登录链接。

### 第 3 步：检查公开范围与 Funnel 条件

```bash
scripts/lb status
scripts/lb list
scripts/lb funnel-check
```

普通公网模式会使**全部 `enabled=true` 的工作区**分别通过各自 token 可访问，不是只公开列表中的第一个目录。先停用不需要开放的工作区，并确认剩余目录和权限。

`funnel-check` 是只读预检，不会启动 daemon 或创建公网规则。成功时会提示已检查私有 daemon、规则归属和凭据范围，且未应用公网变更。

若 `status` 已显示服务运行，不要重复 `start`。模式正确时直接进入第 5 步取址；确需切换模式或重新设定公开期限时，先让 AI 保存进度、等待命令结束，再停止旧服务并重新启动。已有或未知的 Funnel 规则也会让预检拒绝，不要清空其他应用的规则。

### 第 4 步：公开 4 小时

```bash
scripts/lb start --funnel 4
```

启动时会列出将开放的工作区。核对后，在终端提示处**手动输入 `PUBLIC`** 并回车。

- `4` 的单位是小时。Funnel 默认 12 小时，支持 1–72 小时，不支持 `0` 或无限公开。
- 到期会停止服务和运行中的命令；固定主机名不会取消期限。
- 启动命令会等待公网自检。自检未通过时可能返回失败，但保留本地服务供诊断，先查看 `status`，不要立即反复重启。

### 第 5 步：在私人终端取完整 MCP 地址

```bash
scripts/lb status
scripts/lb url
```

每个启用工作区会输出一行，包含名称、ID 和地址；只复制你要用的那个工作区的 **`https://.../mcp/...` URL 部分**，不要复制整行标签。若出现“自检未通过”提示，地址只代表已经登记，仍需独立外网和客户端验证。

固定的是 `*.ts.net` 主机名；同一身份和机器名称保持时可复用。**同一现有工作区的 token 不随普通启停变化，执行 `rotate` 才会主动轮换它**；删除后重建工作区会生成新 token，改变 Tailscale 身份或机器名也可能改变主机名。

## 5. 接入 ChatGPT / Arena，然后开始使用

### 5.1 添加连接

1. 在 ChatGPT 网页可用的“添加自定义 MCP 服务器”入口填写名称，例如 `LocalBridge`；界面位置和可用性以你的账号为准。
2. 将第 4 节私人终端取得的**完整 HTTPS URL**粘贴到服务器 URL 栏，保留 `/mcp/` 后面的 token。
3. 身份验证选择 **No authentication / 无需身份验证**。这表示客户端不额外走 OAuth，LocalBridge 仍会验证 URL 中的 token，并非匿名公开工具。
4. 创建连接，在支持该连接的聊天中选择或启用它，再发送下面的检查提示词。

Arena 同样在其 MCP 添加入口填写完整 URL；选择可用的自定义 MCP 连接方式，先核验工作区再执行任务。若客户端没有自定义 MCP 入口，需要先确认客户端功能和账号权限。

**不要把完整 MCP URL 当网页直接打开来测试。** 浏览器直接访问它可能显示 `INITIALIZE_REQUIRED`，表示没有进行 MCP 协议初始化，这本身不能证明服务断开。

### 5.2 第一次先只读检查

把下面提示词发给聊天里的 AI，替换项目路径：

> 只使用我选择的 LocalBridge 连接。先实际调用 connection_info 和 workspace_info，确认 root 是【我的项目绝对路径】，汇报 write、commands、shell、desktop、commandMode 和 hostShellAllowed。范围不符就停止。然后仅列出根目录，读取 README 或项目规划，不写入、不执行命令、不调用 Git，也不要输出连接地址或令牌。

确认工作区和权限都符合预期后，再发一个范围明确的小任务，例如：

> 允许修改【指定文件或模块】，目标是【具体功能或问题】，验证命令是【已有测试命令】。先读说明和相关代码，保留现有改动；修改前读取最新文件 version，冲突时重读并合并。命令返回 jobId 后查询同一作业，不重复提交。完成后汇报修改、实际验证和未完成事项，并按授权更新项目计划。不要安装依赖、提交或推送 Git、修改系统服务或重启设备。

### 5.3 长命令、输出与截止提示

| 遇到什么 | 怎么继续 |
|---|---|
| 命令尚未结束 | 让 AI 用原 `jobId` 调用 `get_command_output`，不要重复提交编译或测试。 |
| 新对话或重新连接 | 先确认工作区，再用 `list_commands` 和原 `jobId` 查状态；结果不确定时不盲目重跑。 |
| 输出截断 | 根据返回的分页位置继续读取归档；不能把截断输出当成全部日志。 |
| 文件版本冲突 | 重新读取最新文件并合并，不强行覆盖他人的改动。 |

普通命令默认超时 60 秒，可在工具参数中指定最多 600 秒。关闭聊天不一定立即停止命令，但命令超时、权限撤销、MCP 停止或公开到期仍会终止作业。

结果归档默认保留 24 小时，总预算 64 MiB、单作业预算 8 MiB（含元数据）；输出本身可能包含敏感信息。归档是“保存已产生的结果”，不是“让运行中的命令跨服务重启继续”。

重连后，先让 AI 调用 `connection_info`。若返回 `commandRecovery`，可按下表判断；旧服务没有该字段时，继续查看原有 `commandPersistence`、`resultArchive` 和作业状态。

| 字段 | 应怎样理解 |
|---|---|
| `executionOwner`、`executionRuntimeInstanceId` | 当前由哪个进程执行命令。历史作业还要看自己的 `sourceRuntimeInstanceId`，不能只比较新连接的编号。 |
| `runningJobs` | 区分会话重连、普通服务重启和显式维护交接；它是能力说明，不证明某个作业仍在运行，也不是远程开启保活的开关。 |
| `results.archiveAvailable`、`confirmedResultsRecoverable` | 当前归档是否可查询已确认结果，仍受保留期限和容量限制。`JOB_INTERRUPTED` 表示没有已确认的最终结果，应检查原 jobId 和已有输出，不自动重跑。 |

这些描述不授予权限、不续期、不自动重跑命令。无论描述如何，都应查询原 `jobId` 的实际状态。

`connection_info`、`workspace_info` 和命令响应中的 **`accessWindow` 是只读截止提示**：看 `expiresAt` 和 `remainingSeconds`；`endingSoon=true` 表示应先保存修改、项目计划、原 jobId 和下一步。没有截止信息时会返回未知，不能当作无限期。**它不会自动续期，也不保证服务一定运行到那个时间。**

## 6. 另外两种启动方式，以及停止服务

### 6.1 仅本机使用

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
scripts/lb start
scripts/lb status
scripts/lb url
```

输出为本机 HTTP 地址，仅供能访问开发板 loopback 的客户端使用。ChatGPT 网页等云端客户端不能直接连接它。

### 6.2 Cloudflare 临时公网入口

需要已安装 cloudflared；脚本默认位置为 `~/.local/opt/cloudflared-2026.9.3/cloudflared`，其他位置可用 `LB_CLOUDFLARED` 指定可执行文件绝对路径。

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
scripts/lb start --public 4
scripts/lb status
scripts/lb url
```

同样需要核对全部启用工作区并交互输入 `PUBLIC`。默认 12 小时，支持 1–72 小时，到期停止服务；临时主机名可能变化，变更后重新取址并更新客户端。**三种启动方式选一种，不要并行启动普通服务。**

### 6.3 用完停止，异常时急停

普通停止：

```bash
scripts/lb stop
scripts/lb status
```

怀疑误开放、失控命令或需要立即中断时：

```bash
scripts/lb panic
scripts/lb status
```

两者都会结束相关 MCP 访问及运行中的命令；急停不等待你完成开发任务。它们不会删除项目文件，也不要求退出 Tailscale 登录；私有 tailscaled 可以继续运行。

Funnel 停止后，查看 `public cleanup` 是否为 `verified`；若提示撤销未核实，保留错误，不能只看 `service: inactive` 就宣布公网规则已撤销。还可以用**未连接 Tailscale 的独立外网**访问该主机名的 `/healthz`，确认不再返回 LocalBridge 健康 JSON。

需要重新开始时，再按第 4 节启动；不要用重启解决正在执行的任务。固定域名不会让已到期的服务自行恢复，设备重启后也要手动启动。

## 7. Funnel 连接不上时，按顺序排查

先在设置了第 4 节环境变量的终端执行：

```bash
scripts/lb status
systemctl --user show localbridge-tailscaled.service -p LoadState -p ActiveState -p MainPID
journalctl --user -u localbridge-tailscaled.service -n 30 --no-pager
"$LB_TAILSCALE" --socket="$LB_TAILSCALE_SOCKET" status --json
```

这些状态和日志留在私人终端；反馈时只摘取不含凭据的错误码和必要摘要。

| 现象 | 含义与先做什么 |
|---|---|
| `FUNNEL_QUERY_UNAVAILABLE` | 无法完成私有 daemon 查询，常见原因是 tailscaled 未运行或 socket 为上次残留，也可能是查询超时。先核对单元和 CLI 状态，不据此直接删除 socket。 |
| `connection refused` / `no tailscaled process found` | 该 socket 没有可用响应；文件存在不等于进程活着。确认单元状态，再按正常流程手动启动。 |
| `SOCKET_HOLDER_UNVERIFIED` | 启动后未核实 socket 属于本次受管进程，可能是残留/未知占用，也可能是路径或归属异常；不能仅凭此错误断定“删除就好”。保留日志，核实占用者和路径；确认确属无人持有的旧残留后，由本机维护处理，再手动启动单元。 |
| `SOCKET_NOT_READY` | 等待期内未取得本次进程持有的 socket，且结束检查未发现对应内核登记；检查 daemon 启动日志。 |
| `FUNNEL_PRIVATE_SOCKET_INVALID` | 私有 socket 的类型、路径、归属或权限不符合要求；检查受管单元启动结果，不用放宽权限绕过。 |
| `BackendState` 不是 `Running` 或 `Self.Online=false` | 先等待网络连接并看日志；若提示需登录/设备授权，在私人终端完成，不删除身份文件反复注册。 |
| `FUNNEL_EXISTING_OR_UNKNOWN_CONFIG` / `FUNNEL_OWNER_ACTIVE` | 已有规则或其他仍运行的入口拥有者；先查明来源，不重置、抢占或清空未知规则。 |

**socket 残留处理原则：** 正常启动的 helper 会等待并核验本次进程是否真正持有 socket，不只看文件是否存在，也不会自动删除未知文件。不要照着历史 PID 杀进程、直接 `rm` socket、删除 `tailscaled.state` 或用宽权限“修复”。归属不明就保留现场，再做有针对性的维护。

### 分开看板端自检和外网实际访问

1. 用 `status --json` 中的 `Self.DNSName` 得到主机名，去掉末尾点。
2. 在未连接 Tailscale 的手机流量或独立外网浏览器，访问 `https://该主机名/healthz`，只检查是否返回 LocalBridge 健康 JSON；这个地址不带工作区 token。
3. 再看 ChatGPT 是否能添加连接，并实际调用 `connection_info` 和 `workspace_info`。

**板端 HTTPS 自检失败、网页却可用是已知现象。** 两条访问路径不同，不能仅凭板端连接重置就认定入口全面失效；也不能仅凭健康页成功就断言 MCP 工具调用成功。分别保留板端错误、外网健康结果和客户端实际调用结果，记录时间，不包含 token。

## 8. 其他常见故障

| 现象 | 先做什么 |
|---|---|
| `service already running` | 用 `scripts/lb status` 看现有模式；不要重复 start 或随意重启正在执行的任务。 |
| ChatGPT 提示无法连接 | 确认服务在线、公开未到期、使用正确工作区的完整新地址；再按第 7 节区分外网与客户端问题。 |
| 健康页正常，MCP 添加或调用失败 | 检查是否漏掉 `/mcp/` 后的 token，或复制了名称标签；记录失败阶段和不含凭据的错误/requestId，不盲目重启。 |
| 浏览器显示 `INITIALIZE_REQUIRED` | 改在自定义 MCP 服务器入口添加连接，不能用普通浏览器请求代替 MCP 初始化。 |
| `SANDBOX_UNAVAILABLE` | 检查 bubblewrap 是否安装、沙箱环境是否可用；不要直接开启宿主 Shell 绕过。 |
| `STALE_FILE` | 让 AI 重读最新内容和 version，再合并修改。 |
| `JOB_NOT_FOUND` | 确认是同一工作区、原 jobId，服务是否重启以及结果是否已过保留期；先核对项目文件和归档，不直接重复有副作用的命令。 |
| `LAST_WORKSPACE` | 用 `disable` 停用最后一个工作区，不能用 remove 移除它。 |
| `UNREACHABLE-ROOT` / `SERVER_NO_ENABLED_WORKSPACE` | 挂载路径未恢复或目录被移动，条目被隔离；全部已启用工作区都失效时服务明确拒绝启动。先执行 `scripts/lb status` / `scripts/lb unreachable` 确认条目，再恢复原路径或在本机 `scripts/lb remove ID`；不要用空目录顶替。 |
| `PUBLIC_WORKSPACE_ROOT_MISSING` | 有已启用工作区的 root 不可达，公网启动被拒绝以免暴露不完整的共享范围。本机 loopback 不受影响；按上一条修复后再启动公网模式。 |
| `CONFIG_PERMISSIONS` | 检查配置文件归属与私有权限；不要重建配置或放宽权限来跳过检查。 |
| 修改权限后工具列表仍旧 | 核对 `lb list` 和 `workspace_info`，刷新客户端工具定义，必要时新建连接或对话。 |
| 单元 `not-found`、Node/Tailscale 文件不存在 | 说明本机准备不齐；先补齐对应安装与路径，不启动另一份未知 daemon。 |

最后提醒：**完整 MCP URL 含 token，等同密码**，只在私人终端取址并粘贴到可信客户端的连接设置；不要贴进聊天、报告、截图或 Git。怀疑泄露时，先按需停用工作区或急停，再用 `rotate` 轮换并更新客户端。

开发进度与历史技术记录请查阅 [PROJECT_PLAN.md](PROJECT_PLAN.md)、[docs/DUAL_AGENT_REVIEW_2026-10-15.md](docs/DUAL_AGENT_REVIEW_2026-10-15.md) 和 [docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md](<docs/LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)。
