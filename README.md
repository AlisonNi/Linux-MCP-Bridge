# LocalBridge Linux / RK3588

LocalBridge 把你授权的 Linux 项目目录接到支持 Streamable HTTP 的 AI 客户端。它可以读写文件、运行沙箱命令，也提供可选的 Linux 观察、构建和 RK3588 硬件测试。支持 Linux ARM64 和 x86_64，具体 Native 验收平台见下方。

## 先选模式

**只想试一下**，选普通 Bridge + 本机回环。**经常从个人电脑连开发板**，选 Native Worker + Private + Tailscale Serve。**要让支持远程 MCP 的网页或云端 AI 接入**，在独立授权后选 Native Worker + Private + Tailscale Funnel。**只想回看已停止的 Worker 的任务**，选只读归档。

### 选运行模式

| 模式 | 适合什么 | 使用体验 |
| --- | --- | --- |
| 普通 Bridge（默认） | 初次体验、轻量本机或临时连接 | 配置简单，启动后直接连接。 |
| Native Worker | 经常使用的服务器、开发板或重要项目 | 用户级 systemd 监督。命令作业有显式超时和授权截止，Handoff 可换 MCP 前台并保留符合条件的在途作业。正式生产部署须单独审批。 |
| 停机只读归档 | 回看已关闭 Worker 的保留日志、排错或审计 | 关闭回执验证后可查询历史，工具清单移除命令提交、取消、写入和补丁。 |

### 选网络接入

| 接入方式 | 谁能连 | 适合什么 |
| --- | --- | --- |
| 本机回环 `127.0.0.1` | 与服务同机的客户端 | 首次练习、完全本机使用。 |
| Tailscale Serve | 同 Tailnet 内获访问规则许可的设备 | 私有 HTTPS，从自己的电脑连家中服务器。 |
| Tailscale Funnel | 能直接访问公网 HTTPS 的客户端，可不安装 Tailscale | 使用专用节点的稳定 `*.ts.net` 名称连接网页或云端 AI。Native 入口要求单工作区、独立 ACK 和限时租期。 |
| Cloudflare Quick / Named Tunnel | 允许访问对应公网入口的客户端 | 普通 Bridge 的隧道选项。Quick 适合临时地址，Named 用已配置的域名。 |

普通 Bridge 也有自己的 Tailscale Funnel 启动方式，参数和租期与 Native HTTPS Ingress 分开。见[命令速查](COMMANDS.md)。

### 选目录权限

| 权限模式 | 适合什么 | MCP 文件能力 |
| --- | --- | --- |
| Private（`0700`，推荐） | 个人项目、首次配置 | 由本工作区开关决定。 |
| Group Read（`0750`） | 让指定 Linux 用户组查看共享资料 | 读取、列表、搜索。 |
| Trusted Group（`2770`） | 已受信的开发组协作 | 根层读取，显式启用写权限后可排他新建文件及目录。两种共享模式均关闭命令、宿主 Shell 和桌面工具。 |

## 5 分钟本机上手

先安装 Node.js 24+、Git 和 bubblewrap，准备可用的 Linux 用户级 systemd。下面在自己的用户目录创建演示项目。已用过 LocalBridge 的读者请沿用现有配置并按教程追加目录。

```bash
git clone https://github.com/AlisonNi/Linux-MCP-Bridge.git
cd Linux-MCP-Bridge
npm ci --omit=dev
mkdir -m 700 "$HOME/localbridge-demo"
printf 'Hello LocalBridge\n' > "$HOME/localbridge-demo/probe.txt"
./scripts/lb init "$HOME/localbridge-demo" local-demo
./scripts/lb start
./scripts/lb status
./scripts/lb list
```

在私有终端运行 `./scripts/lb url`，按 `list` 显示的名称或 ID 选出演示工作区的地址。在同机 MCP 客户端添加该 Streamable HTTP 地址，尝试让客户端读取 `probe.txt`。用完运行 `./scripts/lb stop`。

## 继续下一步

- [新手指南](BEGINNER_GUIDE.md) 按本机、私有 HTTPS、公网 HTTPS 和共享目录四种场景逐步操作。
- [命令速查](COMMANDS.md) 查首次准备、常用启停、维护归档和诊断命令。
- [安全边界](SECURITY.md) 查看凭据、共享权限和公网撤路要求。
- [架构原理](ARCHITECTURE.md) 查看 Native Worker 生命周期与隔离设计。

## 支持矩阵与已知边界

| 环境 | 验收范围 |
| --- | --- |
| 原生 ARM64 / systemd 245 | Private、Group Read、Trusted Group 隔离。独立 Private 工作区完成跨设备 Tailnet Serve 和非 Tailnet 公网 Funnel，公网验收 11/11。 |
| systemd 255.4 | 已验证 Worker unit 属性兼容，全生命周期待原生硬件或 KVM 复验。 |

归档 MCP 与归档路由各自计算租期。路由标示截止可能稍晚，后端退出后由后台健康检查撤路，属于已知 P3 运维项。[验收细节](RELEASE_NOTES.md#验收范围与已知边界)
