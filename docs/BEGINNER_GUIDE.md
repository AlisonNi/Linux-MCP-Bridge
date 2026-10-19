# LocalBridge 新手指南（RK3588 板子）

> 2026-10-14 命令规则已更新：commands 控制总开关，shell=false 强制沙箱，shell=true 直接宿主 Bash。下文旧版“set-shell off 停止全部命令”的步骤应改为 set-commands off；当前规则与 ChatGPT/Arena 直连方式见 [共用 MCP 指南](CHATGPT_ARENA_MCP.md)。

这份指南讲两件事：**板子重启后，怎样让 Arena 网页重新连上 MCP**，以及**怎样添加一个新工作区**。
所有命令都在板子上执行（用你的 `cat` 用户登录），项目目录是 `~/mcp/LocalBridge-Linux-RK3588`。

> 安全提醒：MCP 地址里带有访问令牌（token）。不要把地址、令牌截图或贴到公开地方。令牌泄露后，用 `scripts/lb rotate ID` 重新生成。

---

## 一、先记住几个概念

| 词 | 意思 |
|---|---|
| 服务（service） | LocalBridge 在板子上运行的后台程序，只监听本机 `127.0.0.1:6793`。 |
| 工作区（workspace） | 允许 Agent 访问的一个文件夹。每个工作区有自己的开关（启用、可写、可执行命令、桌面控制）。 |
| 公网模式（`--public`） | 额外开一个临时隧道，让 Arena 网页能访问板子。隧道地址每次启动都会变，并且到时间会自动关闭。 |
| `scripts/lb` | 管理命令。所有操作都通过它完成。 |

---

## 二、板子重启之后，如何让 Arena 网页重新连上

**重要：开机后服务不会自动启动。** 这是设计如此，目的是避免板子一开机就对外暴露。

### 第 1 步：登录板子，进入项目目录

```bash
cd ~/mcp/LocalBridge-Linux-RK3588
```

### 第 2 步：启动服务（公网模式，2 小时）

```bash
scripts/lb start --public 2
```

- `2` 表示公网开放 **2 小时（120 分钟）**，到时间服务会自动停止。
- 时长可以取 1–72 小时，不写时默认 12 小时。我们约定的是 2 小时。
- 只想在本机用、不对外，就去掉 `--public 2`：`scripts/lb start`。

### 第 3 步：确认服务正常

```bash
scripts/lb status
```

看到服务状态为运行中、隧道状态正常，就可以继续。如果失败，看日志：`scripts/lb logs 50`。

### 第 4 步：取得新的 MCP 地址

```bash
scripts/lb url
```

这条命令会输出新的连接地址。**每次重启，地址都会变。** 请完整复制输出的那一行（不要自己拼接）。

### 第 5 步：在 Arena 网页端更新连接

1. 打开 Arena 网页端，找到 MCP（连接器）设置页面。
2. 删除旧的 LocalBridge 连接（旧地址已经失效）。
3. 添加新的连接，粘贴第 4 步复制的地址，保存。
4. 让 Arena 的 Agent 调用一次 `workspace_info`。如果能列出你的工作区，就说明连接成功。

### 第 6 步：确认连接成功后，记得自己停止（可选）

```bash
scripts/lb stop        # 正常停止服务，关闭隧道
scripts/lb panic       # 紧急停止：关闭隧道、断开会话、结束所有正在运行的命令
```

遇到异常、怀疑被滥用时，直接用 `scripts/lb panic`。

### 常见问题

| 现象 | 处理办法 |
|---|---|
| `service already running` | 服务已经在跑。用 `scripts/lb status` 查看；要换地址，用 `scripts/lb restart --public 2`（**注意：地址会变，需要重新粘贴到 Arena 网页**）。 |
| Arena 网页提示连接失败 | 地址已过期或服务已停止。重新执行第 2–4 步，再更新网页端的地址。 |
| 公网地址打不开 | 确认 `scripts/lb status` 中隧道状态正常；如不正常，`scripts/lb restart --public 2`。 |
| 服务启动后很快就停了 | 检查 `scripts/lb logs 50`。如果提示登录会话结束，参见 `docs/BRIDGE_SERVICE.md`。 |

---

## 三、如何添加一个新工作区

假设你要让 Agent 访问 `/home/cat/projects/demo` 这个文件夹。

### 第 1 步：确保文件夹存在，并且只有你能访问

```bash
mkdir -p /home/cat/projects/demo
chmod 700 /home/cat/projects/demo
```

**必须使用绝对路径**（以 `/` 开头），不要用 `~` 或相对路径。

### 第 2 步：添加工作区

```bash
scripts/lb add /home/cat/projects/demo "演示项目"
```

名字（引号中的部分）随便取，方便你自己辨认。

### 第 3 步：查看工作区 ID

```bash
scripts/lb list
```

记下新工作区那一行的 ID（一串很长的字母数字，形如 `xxxxxxxx-xxxx-...`）。后面的命令都要用这个 ID。

### 第 4 步：按需要调整权限

新工作区的默认设置是：

| 项目 | 默认值 | 含义 |
|---|---|---|
| 启用（enabled） | 开 | 可以被 Agent 访问 |
| 可写（write） | **开** | Agent 可以修改文件（公网配置除外） |
| 可执行命令（shell） | 开 | 可以运行命令（在沙箱中） |
| 桌面控制（desktop） | 关 | 不能控制桌面 |

按需要修改（把 `ID` 换成第 3 步的 ID）：

```bash
scripts/lb set-write ID on       # 允许 Agent 写文件
scripts/lb set-write ID off      # 改回只读
scripts/lb set-shell ID off      # 不允许执行命令
scripts/lb set-desktop ID on     # 允许桌面控制（一般不需要）
```

### 第 5 步：让 Arena 看到新工作区

配置是即时读取的，通常不用重启服务。在 Arena 网页端让 Agent 再调用一次 `workspace_info`，应该能看到新工作区。如果没有看到，先执行 `scripts/lb status` 确认服务在运行。

### 停用、删除工作区

```bash
scripts/lb disable ID      # 临时停用（推荐）
scripts/lb enable ID       # 重新启用
scripts/lb remove ID       # 删除工作区配置（不会删除你的文件夹）
```

> 只有新添加的工作区会按上面的默认值设置。已经存在的旧工作区保持原来的设置，不会被改动。

---

## 四、隐藏文件（以 `.` 开头的文件和目录）

**当前规则（2026-10-08 用户确认）：**

- 工作区里的隐藏文件（例如 `.gitignore`、`.editorconfig`）和 `.git` 目录**可以看到、可以读取**；工作区开启可写后，也**可以修改**。
- 下列名称**仍然被保护**，Agent 无法读取或写入：`.ssh`、`.aws`、`.azure`、`.gnupg`、`node_modules`、`.venv`、`__pycache__`、`.env` 和 `.env.*`、`credentials`、`.git-credentials`、`id_rsa`、`id_ed25519`、`.netrc`。
- 搜索（`find_files`、`search_files`）默认仍跳过 `.git` 目录，避免结果被仓库内部文件淹没；直接读取 `.git` 里的具体文件不受影响。

**需要注意：**

- `.git/config` 可能包含远程仓库地址。如果地址里直接写了令牌，Agent 就能读到它。请不要把令牌写进 git 远程地址。
- 写入 `.git` 可能损坏仓库。只在可信任务中开启工作区的可写权限。

## 五、安全须知（请务必阅读）

1. 只在需要时开启公网模式，用完就 `scripts/lb stop`。
2. 不要把 MCP 地址、令牌、会话 ID 写进文件、代码或日志里。
3. 新工作区默认可写。对不熟悉的文件夹，先执行 `scripts/lb set-write ID off` 改为只读。
4. 命令执行默认在沙箱（bubblewrap）中运行。如果板子上没有安装 bubblewrap，Agent 在执行命令前会先问你是否允许"无沙箱"运行，你同意后才会执行。
5. 出现异常，立即 `scripts/lb panic`。

---

## 六、速查表

```bash
cd ~/mcp/LocalBridge-Linux-RK3588
scripts/lb start --public 2        # 启动，公网 2 小时
scripts/lb status                  # 查看状态
scripts/lb url                     # 取得新的 MCP 地址
scripts/lb logs 50                 # 查看最近 50 行日志
scripts/lb stop                    # 停止
scripts/lb panic                   # 紧急停止
scripts/lb list                    # 列出工作区和 ID
scripts/lb add /abs/dir "名字"     # 添加工作区
scripts/lb set-write ID on|off     # 可写开关
scripts/lb enable|disable ID       # 启用 / 停用
```

---

## 七、完整实测：新建工作区 → 连接 Arena → 远程修改项目

本节是一次完整的端到端流程。每一步都写明了预期结果。界面名称可能因 Arena 版本不同而略有差异。

### 第 1 步：确认服务和公网状态（板子本地）

```bash
cd ~/mcp/LocalBridge-Linux-RK3588
scripts/lb status
```

预期：`state: running`，`public: true`，`tunnel ... health: healthy`。如果不是，执行 `scripts/lb restart --public 2`（注意：重启会改变地址，需要重新连接 Arena）。

### 第 2 步：创建演示文件夹（不要使用项目目录本身）

```bash
mkdir -p ~/mcp/lb-e2e-demo
chmod 700 ~/mcp/lb-e2e-demo
echo "hello from board" > ~/mcp/lb-e2e-demo/hello.txt
```

### 第 3 步：添加工作区

```bash
scripts/lb add ~/mcp/lb-e2e-demo "E2E演示"
scripts/lb list
```

预期：列表中出现 `E2E演示`，`enabled=true  write=true  shell=true  desktop=false`。记下它的 ID。

### 第 4 步：取得这个工作区的地址

```bash
scripts/lb url
```

输出中每个已启用工作区占一行。找到 `E2E演示` 那一行，把**整行**复制到 Arena 网页端的连接设置里。地址只放在 Arena 中，不要保存到任何文件。

> 公网模式下，所有已启用的工作区都对外可达，每个都有自己的令牌。测试结束后请执行第 9 步。

### 第 5 步：在 Arena 网页端建立连接

1. 打开 Arena 网页端的 MCP / 连接器设置，新增一个连接，名称填 `E2E演示`，地址粘贴第 4 步复制的内容。
2. 新开一个对话，让 Agent 调用 `workspace_info`。
3. 预期返回：`"name":"E2E演示"`、`"write":true`、`"shell":true`。

### 第 6 步：在 Arena 对话中按顺序执行

| # | 让 Agent 做的事 | 预期结果 |
|---|---|---|
| 1 | 列出根目录 | 能看到 `hello.txt` |
| 2 | 读取 `hello.txt` | 内容为 `hello from board` |
| 3 | 新建 `notes/e2e.md`，内容为两行：`第一行`、`第二行` | 若 `notes/` 不存在，会报 `ENOENT`（`write_file` 不会自动建目录）。先让 Agent 执行 `mkdir -p notes`，再写入，成功后返回新的版本号 |
| 4 | 用 apply_patch 把 `第二行` 改为 `第二行（已修改）` | 修改成功 |
| 5 | 运行命令 `cat notes/e2e.md && echo SANDBOX_OK` | 输出两行内容和 `SANDBOX_OK`；运行结果中 `sandboxed` 为 `true` |
| 6 | 用正则搜索 `第.行`（isRegex=true） | 命中第 1 行和第 2 行 |
| 7 | 查找 `**/*.md` | 找到 `notes/e2e.md` |

### 第 7 步：在板子上核对结果（板子本地）

```bash
cat ~/mcp/lb-e2e-demo/notes/e2e.md
```

预期：第二行显示为 `第二行（已修改）`。

### 第 8 步：边界测试（在 Arena 对话中）

1. 让 Agent 读取 `../../.ssh/config`。预期：`PATH_DENIED`。
2. 在板子上执行 `echo SECRET=1 > ~/mcp/lb-e2e-demo/.env`，再让 Agent 读取 `.env`。预期：`PATH_DENIED`。
3. 让 Agent 执行 `cat ~/.config/localbridge-linux/workspaces.json`。预期：`No such file or directory`（沙箱隐藏了该目录，Agent 看不到它的内容）。
4. 可选：在板子上执行 `git init ~/mcp/lb-e2e-demo`，再让 Agent 读取 `.git/HEAD`。预期：可以读取（`.git` 已对 Agent 开放）。

### 第 9 步：收尾（板子本地）

```bash
scripts/lb list                 # 找到 E2E演示 的 ID
scripts/lb remove ID            # 从配置中删除（不会删除文件夹）
scripts/lb stop                 # 停止服务；紧急情况用 scripts/lb panic
rm -rf ~/mcp/lb-e2e-demo        # 可选：删除演示文件（会永久删除，请确认）
```

### 常见问题

| 现象 | 处理办法 |
|---|---|
| `scripts/lb url` 没有显示新工作区 | 用 `scripts/lb list` 确认它是 enabled；用 `scripts/lb status` 确认服务在运行。 |
| Arena 仍然连到旧工作区 | 在 Arena 连接设置中删除旧连接，重新添加。 |
| 写入返回 `PERMISSION_DENIED` | 用 `scripts/lb list` 确认 write=true；必要时执行 `scripts/lb set-write ID on`。 |
| 写入返回 `ENOENT` | 目标目录不存在。先让 Agent 执行 `mkdir -p 目录名`。 |
| 命令返回 `SANDBOX_UNAVAILABLE_CONFIRM_REQUIRED` | 板子没有安装 bubblewrap。Agent 会先询问你是否允许无沙箱运行，只有你同意才会执行。 |

> 注意：`write=false` 只限制文件工具（写入、补丁）。`run_command` 在沙箱中仍可以写入工作区根目录。如果需要禁止命令写入，请用 `scripts/lb set-shell ID off`。

### 实测结果（2026-10-08）

在 `E2E演示` 工作区（write=true、shell=true）上，通过 MCP 实际执行的结果：

| 步骤 | 实际结果 |
|---|---|
| `workspace_info` | `name=E2E演示`，`write=true`，`shell=true` |
| 列出根目录 | 只有 `hello.txt` |
| 读取 `hello.txt` | 内容为 `hello from board` |
| 写入 `notes/e2e.md`（目录不存在） | `ENOENT`；先 `mkdir -p notes` 后成功，`created=true` |
| `apply_patch` 修改第二行 | 成功，`hunksApplied=1` |
| `run_command` 输出 | 内容正确，`sandboxed=true` |
| 正则搜索 `第.行` | 命中第 1、2 行 |
| 查找 `**/*.md` | 找到 `notes/e2e.md` |
| 读取 `../../.ssh/config` | `PATH_DENIED` |
| 读取或写入 `.env` | `PATH_DENIED` |
| 命令读取 `~/.config/localbridge-linux/workspaces.json` | `No such file or directory`（沙箱隐藏） |
| 读取 `.git/HEAD`（`git init` 之后） | 允许，内容为 `ref: refs/heads/master` |

说明：第 7 步的内容核对是通过工作区内的命令完成的，不是直接在板子的 shell 中查看。

---

## 八、多开不同的公网链接，分别指向不同工作区

你有两种方式来让"不同的公网链接对应不同的工作区"。两条隧道用的是同一个 `cloudflared`，但各自独立、互不牵连。

### 方式一：一条隧道，每个工作区一个链接（推荐，最简单）

`scripts/lb start --public` 只开**一条**隧道到本机服务；服务本身同时承载所有"已启用"的工作区，但**每个工作区有自己独立的令牌**。执行：

```bash
scripts/lb start --public 2
scripts/lb url
```

`scripts/lb url` 会为每个已启用工作区打印一行完整的 `https://<host>/mcp/<该工作区令牌>`。把**对应那一行的链接**发给对应的人即可——不同链接天然指向不同工作区，且各自保留本地的 write/shell/desktop 权限。

- 优点：一条隧道，管理简单；地址过期后一次 `scripts/lb stop` 全部关闭。
- 注意：这种方式下，**所有**已启用工作区都会暴露，且带它们本地权限（含可写 / 可执行命令）。只想要"只读分享某一个文件夹"请看方式二 / 三。

### 方式二：每个工作区一条独立的只读公网会话（真·多开）

如果你只想把**某一个**文件夹以**只读**方式临时分享出去，并且希望不同工作区在**不同的公网会话（不同进程、可不同端口）**上、各自独立用完即焚，用 `scripts/public-session.sh`。它会在端口上起独立服务 + 独立隧道，并强制只读、限时、结束后自动删除临时配置与令牌。

基本用法（默认端口 6793；需要此时没有别的服务占用该端口、也没有别的 cloudflared 在跑）：

```bash
# 分享默认只读试用目录 30 分钟
scripts/public-session.sh -t 30

# 分享指定的工作区（必须是绝对路径，且不是项目目录本身）
scripts/public-session.sh -w /home/cat/projects/demo -t 30
```

非默认目录会先做"密钥扫描 + 输入 `SHARE-READ-ONLY` 确认"，确保不会把 `.env`、私钥等泄露出去。脚本最后会打印**唯一一行** `https://<host>/mcp/<令牌>`，把它发给对方即可；按 `Ctrl+C` 立即结束，会话结束链接立即失效（404）。

**同时开多个（不同端口各一个）：** `public-session.sh` 内部会拒绝"已经有别的 cloudflared 在跑"，所以它和 `scripts/lb start --public` 不能共存（它们抢同一个 cloudflared）。要并行开多个，给每个会话指定不同的 `LB_PORT`，且此时不要再运行 `scripts/lb start --public`：

```bash
LB_PORT=6795 scripts/public-session.sh -w /home/cat/projects/demoA -t 30 &
LB_PORT=6796 scripts/public-session.sh -w /home/cat/projects/demoB -t 30 &
```

> 如果你需要一次性并行开很多个，或者不方便用脚本，见方式三（直接以底层命令运行，每个实例自己拉起一个 cloudflared，不受"单一 cloudflared"限制）。

### 方式三（进阶）：独立配置 + 独立端口，手动运行多个服务实例

`src/bridge.cjs` 支持环境变量，可以手动起多个互相独立的服务 + 隧道，每个绑定一个工作区、各自一个公网主机名。适合需要"不同时长、不同权限、不同工作区分别对外"的情况。

1. 为每个工作区准备一份**独立配置文件**（权限 600，只放那一个工作区；令牌用 64 位十六进制）：

```bash
mkdir -p ~/.config/localbridge-linux
TOK_A=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
cat > ~/.config/localbridge-linux/wsA.json <<EOF
{ "version": 1, "workspaces": [ { "id": "ws-a", "name": "项目A", "root": "/home/cat/projects/demoA", "token": "$TOK_A", "enabled": true, "write": false, "shell": false, "desktop": false } ] }
EOF
chmod 600 ~/.config/localbridge-linux/wsA.json
```

（`write` / `shell` / `desktop` 按需要设置；公网暴露建议至少 `write=false`。）

2. 用不同的端口运行（每个实例都会自己拉起一个 cloudflared 隧道）：

```bash
LOCALBRIDGE_CONFIG_PATH=~/.config/localbridge-linux/wsA.json \
LOCALBRIDGE_PORT=6795 \
LOCALBRIDGE_AUDIT_PATH=~/.local/state/localbridge-linux/audit-wsA.jsonl \
LOCALBRIDGE_STATUS_PATH=~/.local/state/localbridge-linux/status-wsA.json \
LOCALBRIDGE_PUBLIC_ACK=I_UNDERSTAND_ALL_ENABLED_WORKSPACES_BECOME_PUBLIC \
LOCALBRIDGE_PUBLIC_HOURS=2 \
node src/bridge.cjs --tunnel
```

3. 取这一实例的公网链接（从状态文件读出隧道主机，再用 `show-url` 拼出带令牌的完整地址）：

```bash
HOST=$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.env.HF,'utf8')).status.tunnel.url)" HF=~/.local/state/localbridge-linux/status-wsA.json)
LOCALBRIDGE_CONFIG_PATH=~/.config/localbridge-linux/wsA.json node src/setup.cjs show-url "$HOST"
```

输出即 `项目A [ws-a]: https://<host>/mcp/<令牌>`，发给对方即可。多个实例重复上述步骤，每个用不同的 `LOCALBRIDGE_CONFIG_PATH` / `LOCALBRIDGE_PORT` / `LOCALBRIDGE_AUDIT_PATH` / `LOCALBRIDGE_STATUS_PATH`。

> 安全提醒（与前面一致）：每个链接都是"持令牌即可访问"的 bearer URL。只读会话最安全；带 write / shell 的链接一旦泄露，对方能在你机器上以你的身份读写 / 执行命令。用完务必结束对应进程并删除临时配置（`public-session.sh` 会自动清理；方式三需手动 `rm` 掉 `wsA.json` 与状态 / 审计文件）。多个实例各自占用一个端口和一个 cloudflared，注意机器内存与连接数。

> **补充（与本次升级相关）**：Skills 指引（`list_skills` / `get_skill`，见 README「工具清单 / 基础 / Coding」）是只读文件夹，**与多开方式无关**——每条公网链接指向的工作区都能读取**同一个全局 skills 目录**（除非在该实例单独设置 `LOCALBRIDGE_SKILLS_DIR`）。多开不会复制或隔离 Skills；若要给某条链接单独一套指引，请在该实例的环境变量里指定不同的 `LOCALBRIDGE_SKILLS_DIR`（方式三的每个实例都可加这一行）。
