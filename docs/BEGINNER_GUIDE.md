# LocalBridge 新手指南（RK3588 开发板）

当前普通服务已支持文件读写、沙箱命令、异步jobId查询和结果归档。Cloudflare `--public` 与 Tailscale `--funnel` 使用同一套MCP工具；`--funel`拼写无效。

2026-10-25新增受限systemd适配层的本机代码与回归，默认禁止实际stop，没有开启自启或公网。普通入口仍使用进程内Jobs；正式跨MCP重启保活还需完整运行时、真实unit验收和后端接入。现已补充短窗口启动编排及本机MCP回归，但仍未接入真实启动器。详细进度与证据见[PROJECT_PLAN](../PROJECT_PLAN.md)的C3-A7节，流程解释见本页末尾。

更新日期：2026-10-26。以下说明以当前配置v2和源码为准；2026-10-08的旧实测步骤不再作为当前操作规则。

LocalBridge让已配置自定义MCP连接的ChatGPT/Arena，在你授权的项目目录中读写文件、执行命令和使用Git。所有本机管理命令都由你在开发板私人终端执行：

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
```

完整MCP地址含访问令牌，效果类似密码。只在私人终端取址、复制到指定客户端，不贴到对话、报告、Git或截图中。

## 1. 当前进度：能做什么，还没有部署什么

| 项目 | 当前情况 |
|---|---|
| Quick Tunnel临时入口 | 已有能力，`--public`；重新建立隧道可能换主机名。 |
| Tailscale Funnel固定主机名 | 合成只读已完成网页读取/错误恢复、同域名CLI恢复；10月22日新增受管身份下15分钟上限窗口、自然到期收尾及独立外网关闭全流程通过。 |
| 真实工程Coding与日常切换 | ChatGPT实际读写、沙箱构建/测试及文档更新（Python12/12、CTest61/61）、本机到期清理与独立外网关闭均已核验，本轮限时验收完成。日常常驻业务切换仍未实施，非Git工程未验收Git。 |
| daemon交给systemd管理 | 2026-10-21完成真实私有交接；unit已安装，依赖停止/同身份恢复/显式MCP复读已通过。2026-10-22本轮只读核验daemon与普通MCP均inactive/MainPID0；仍为手动启动、无开机启用。 |
| 退出最后SSH后继续服务 | 当前`Linger=no`，尚未验收；不能依赖对话或SSH退出后一定存活。 |
| 开机自动公开 | 没有启用；固定域名不代表服务自动启动，也不代表开发板关机时可访问。 |
| Agent可见的截止信息 | 本轮源码新增`accessWindow`，连接/工作区/命令响应提示已知截止及临近关闭；只读提示，不自动续期。线上是否已有该字段取决于实际运行源码，见下节。 |
| 单工程限时管理CLI | 新增coding-check/start/status/url/stop，本机全量362/362通过；新CLI的真实公开启动未执行，完整操作见第5节。 |
| 命令跨正式MCP重启保活 | 尚未实现。P2-A完成RPC契约，P2-B已完成仅本机可选MCP适配和显式维护交接，P2-B当轮针对性33/33、全量388/388通过；普通入口仍使用原后端，真实控制组/部署仍待评审。测试命令见COMMANDS，不能按“有worker文件”理解为日常服务已保活。 |
| worker部署只读评审 | （worker 是"真正在宿主上跑命令的那个独立进程"，跟"接收 AI 工具调用的 MCP 控制器"分开。）已新增`scripts/lb worker-plan`，P2-C1相关23/23通过；只读取固定unit/proc快照，不启动worker，deploymentReady始终false。 |
| worker独立守卫原型 | A4登记与A5显式v2事件接线已有本机MCP矩阵；真实driver/组验收仍缺；C3-A2已补注入manager的独立执行/失败隔离，未接真实停止服务；C3-A1的`scripts/lb worker-guard-plan`，无需活跃backend即可核对旧绑定/回执；不读token、不发RPC、不消费许可或执行停止，真实组清空仍未核实。 |
| worker生命周期本机原型 | P2-C2补一次性交接、工具排空、停止优先；针对性73/73、当前全量428/428通过。真实manager/自动停机守卫未接入，不代表网页生产命令已能跨服务重启保活。 |

P2-B可以理解为把“接收工具调用的控制器”和“真正跑命令的worker”分成两个本机进程。受控交接时换控制器，原命令仍由同一个worker执行；普通停止依然终止它。当前只做独立小型工程的本机验收，没有切换你的日常服务。systemd可能一次清理同一控制组内的所有进程，所以本机进程交接成功还不能证明真实服务重启保活；后续须单独验证控制组、急停和回退。

如果想检查worker部署准备情况，可在板端执行`scripts/lb worker-plan`。它只读，不会启动服务。`inspectionComplete=true`表示这次信息读全了，`deploymentReady=false`表示仍不能按此自动部署；候选worker为`not-found`是当前预期，不能把默认显示的KillMode或空控制组当作已有worker。检查器也不会帮你自动开启linger。

P2-C2现已完成本机生命周期原型：维护交接先停止接收新工具调用，等已接纳的请求结束，再发放最多30秒、只能消费一次的交接记录；已启动命令可以保留。普通停止、急停、到期和撤权始终要求终止任务，不能使用维护记录绕过。类比交接条只对指定执行者和这一次交接有效，不能拿旧条反复保活。目前只用临时工程、真实本机MCP/worker与manager替身验证；没有接入真实systemd或日常公网服务，不能把它理解为当前网页命令已能跨服务重启继续运行。

这里的30秒是消费交接记录的时间，不是命令时限；原命令上限和工作区绝对截止都保持不变。

接线准备还新增了`scripts/lb worker-guard-plan --help`。有自己的私有worker原型状态目录时，可用`--state-dir /绝对路径/worker-state`只读核查；目前默认原型尚未部署，提示WORKER_GUARD_STATE_NOT_FOUND、退出码2属于预期。检查器即使返回exit0也不代表可以安装服务：一张“已停止”回执能证明原任务的终态，不能单独证明所有子进程都已退出；界面仍明确groupEmpty未核实、deploymentReady=false。该命令不会启动worker、读取token、发MCP/RPC、终止任务或打开公网。

### 让Agent在关闭前保存进度

`connection_info`、`workspace_info`及四个命令工具的成功响应现在带有`accessWindow`：

| 字段 | 如何理解 |
|---|---|
| deadlineKnown / expiresAt | 是否知道截止时间及对应UTC时间；null表示没有提供信息，不能理解为无限期。 |
| remainingSeconds / observedAt | 按开发板时钟计算的剩余秒数，以及本次快照生成时间。每次调用重新计算。 |
| endingSoon / state | 进入最后五分钟时endingSoon=true、state=ending-soon，应先保存进度。 |
| advisoryOnly / mayCloseEarlier | 都为true：这是提示，手动停止、撤权或故障仍可提前关闭；不是保活承诺。 |

限时Coding返回的是预留清理后的计划关闭时间，可能早于本机取址中显示的授权绝对截止。Agent应通过现有文件工具、最新SHA版本保存当前修改和PROJECT_PLAN.md，写明原jobId、已确认结果、下一步；不应临近关闭再启动无法完成的长任务。关闭后从计划和原作业恢复判断，不盲重跑。

该字段不会自动写计划、续期或延长600秒命令上限。结果归档中不保存这份实时倒计时，查询历史作业时附加的是当前入口快照。旧实例或客户端缓存可能看不到新字段；本轮只做本机验证，不自动重启或公开在线服务，后续在正常维护/验收窗口更新实例和工具元数据。

本轮LocalBridge针对性22/22、全量串行349/349与静态检查通过，包含工具发现后的本机SDK调用；不将本机结果当作新一轮ChatGPT/Arena网页验收。当前功能清单、原型边界与优先级见PROJECT_PLAN顶部。

本机维护验收器和补丁已完成历史真实本机复验，13项通过。2026-10-22本轮只读检查显示普通MCP及私有daemon均inactive，6793/18793/18794无监听、Linger=no；没有为代码验证恢复daemon或公开MCP。安装完成与当前运行是两回事，实时状态以本机检查为准：

```bash
scripts/lb status
scripts/lb list
systemctl --user show localbridge-tailscaled.service -p LoadState -p ActiveState -p MainPID
loginctl show-user cat -p Linger --value
```

交接成功当时daemon为loaded/active；设备或会话停止后可能为loaded/inactive。UnitFileState=static表示没有开机自动启动配置，并非故障，不能仅据“已安装”推断正在运行。重启后不要把旧socket文件当成连接存活，也不能按历史PID发信号或盲删残留；恢复前使用既有归属预检和维护流程。

## 2. 先理解四个权限

| 配置 | 含义 |
|---|---|
| enabled | 该工作区地址是否可用。 |
| write | 文件工具能否创建、改写文件及应用补丁。 |
| commands | 命令执行总开关，关掉后不能提交新命令。 |
| shell | commands开启时，false选择沙箱；true选择宿主Bash。 |
| desktop | 可选桌面工具权限，日常coding通常关闭。 |

最常用的三种状态：

| commands | shell | 实际效果 |
|---|---|---|
| false | 任意 | 命令禁用，commandMode=disabled。 |
| true | false | 必须通过bubblewrap沙箱，commandMode=sandbox。 |
| true | true | 直接以服务用户身份执行宿主Bash，commandMode=host。 |

**`shell=false`不会禁止命令。** 沙箱不可用时会拒绝执行；Agent传`allowUnsandboxed=true`也不能覆盖本机策略。只有你在本机显式选择宿主模式才会改变边界。

沙箱允许写项目根目录，其他宿主路径一般只读，并遮蔽已知身份/LocalBridge状态目录；它不是严格的跨项目读取隔离。`write=false`也不会禁止Shell写入项目。需要仅允许读取时，同时关闭write、commands和desktop。

把下面的`ID`替换成`lb list`中的真实工作区ID：

```bash
scripts/lb set-write ID off
scripts/lb set-commands ID off       # 禁止全部命令
scripts/lb set-desktop ID off

# 明确授权项目coding时，采用沙箱命令：
scripts/lb set-shell ID off
scripts/lb set-write ID on
scripts/lb set-commands ID on
```

`scripts/lb set-shell ID on`会选择宿主Bash，权限更广，不作为排错或绕过沙箱错误的默认步骤。

## 3. 日常启动、取址和停止

### 先确认要公开的目录

```bash
scripts/lb list
```

常规公网模式会公开配置中**全部已启用工作区**，各自使用独立token及原权限。先检查范围；停用不需要公开的工作区，既有QA工作区继续保持停用，除非你另行明确授权。

### 本机模式

```bash
scripts/lb start
```

只监听开发板loopback端口，云端客户端不能直接访问该地址。本机启动不等于公开。

### 临时Quick Tunnel（按需手动运行）

```bash
scripts/lb start --public 2
scripts/lb status
scripts/lb url
```

`2`表示最多公开2小时，常规默认12小时，允许1–72小时；到期会停止服务及在线命令。启动时先列出范围并要求输入`PUBLIC`。不要把主机名变化描述为每次重启必然发生，但应重新检查实际地址。

### 固定Funnel入口（完成并批准接入后使用）

目前不要把下面命令当作本轮部署操作。专用daemon准备好、空规则/归属核验通过，并明确同意公开范围后，使用既有私有CLI/socket：

```bash
export LB_TAILSCALE="$HOME/.local/opt/tailscale-1.104.1/tailscale"
export LB_TAILSCALE_SOCKET="$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock"
scripts/lb funnel-check
scripts/lb start --funnel 4
scripts/lb status
scripts/lb url
```

这里显式选择4小时；Funnel仍默认12小时、范围1–72，不支持0或无限公开。同一Tailscale身份通常保持主机名；token轮换后完整MCP地址仍会改变。`systemctl restart`保留unit原绝对截止，`lb restart`经过检查和再次PUBLIC确认会生成新的期限，应按显式续期/维护操作对待。

**固定地址、进程保活、公开期限是三件事。** 保存身份解决主机名连续性；systemd和linger解决进程管理；公开期限仍独立限制外网访问。当前只安装了手动启动的私有daemon unit；未启用linger、开机启用或业务Funnel切换。

### 取址与客户端确认

`lb url`每行包含工作区名称、ID和地址。只复制目标工作区从`https://`开始的完整URL，不复制名称、方括号或末尾提醒，不自己拼token。不同工作区必须使用各自地址；旧token的`workspace_info`不会因新加目录而自动切换工作区。

在已具备自定义MCP入口的ChatGPT/Arena中填入该URL，沿用已验证的连接方式安装/连接。先让Agent调用`connection_info`和`workspace_info`，核对名称、根目录和实际权限，再开始任务。不要只让Agent“根据前文判断已连接”。

直接把MCP地址放进浏览器，看到`INITIALIZE_REQUIRED`不能证明服务故障；浏览器没有执行MCP initialize握手。普通浏览器只适合检查不含令牌的`/healthz`。健康JSON可达也不能代替真实工具调用。

### 正常停止和急停

```bash
scripts/lb stop
scripts/lb panic
```

两者均会关闭在线服务并结束在线命令；panic用于紧急情况。Funnel还需确认自己的规则已撤销。若显示cleanup-warning，不能把服务退出当作公网规则已清理，保留提示并核查；不要删除未知配置或运行全局reset。停止MCP不会自动删除Tailscale身份。

## 4. 添加、停用和撤销工作区

真实项目用于日常开发，临时隔离目录用于安全测试，不要求为每个日常任务复制一套工程。

新增工作区默认enabled=true、write=true、commands=true、shell=false、desktop=false。为防止正在公开的实例即时暴露新目录，先安排停止服务，再添加并检查：

```bash
scripts/lb stop
scripts/lb add /home/cat/projects/demo "演示项目"
scripts/lb list
```

目录须事先存在，指向你明确授权的具体项目，不共享整个home或凭据目录。配置操作后查看返回的ID，再按第2节设置权限；这些示例由你决定何时执行，本轮没有创建该目录或工作区。

```bash
scripts/lb disable ID       # 撤销该工作区当前访问
scripts/lb enable ID        # 重新启用，公开期间会影响外网可达性
scripts/lb rotate ID        # 更换token，旧地址撤销，需要给客户端新地址
scripts/lb remove ID        # 删除配置，不删除项目文件
```

权限调整通常即时生效；撤销commands/禁用工作区会停止相关在线作业。新增目录有独立token，必须取它自己的URL；不用为配置变更一律重启服务。

## 5. 让Agent完成一个coding任务

### 先做本机闭环复验

已有停用的专用 QA 工作区时，可在私人终端运行：

```bash
nice -n 10 node scripts/qa-check.cjs 42062c3b-a473-4451-80bf-76cb12dcdd58
```

此 ID 是本板现有 QA 配置，其他设备应使用自己的 QA ID。脚本要求 QA 停用、具备本机写入/沙箱命令权限及正确归属标记；不会启用它或开启隧道。它仅创建小型临时子目录，经官方 SDK 连接随机 loopback 端口，验证身份/权限→写代码→测试失败→新会话恢复→补丁修复→测试通过→只读 Git 差异→计划更新；也检查运行中作业跨会话查询、UTF-8 日志分页与不重复执行。最后删除自己创建的子目录和临时状态，不复制真实工程。

成功报告应有 `passed=true`、`executionMode=sandbox`、`publicWorkspaceEnabled=false`；保留 `runtimeInstanceId/sourceId` 便于比对。`processRestartTested=false`、`publicMcpTested=false` 明确表示本机闭环不证明服务重启保活或公网 Coding 通过。运行前确认设备空闲；QA 被启用、归属异常或沙箱不可用时，应检查本机配置而不是改为宿主 Shell。

### 再选真实工程与具体任务

2026-10-22 已选工程 `/home/cat/Projs/yolo/rk3588_3d_semantic_perception_test`，任务卡在该工程 `docs/LOCALBRIDGE_C2_TASK.md`。现有 Completion Hub 编译接入遗漏是待网页Agent修复的真实失败基线；不必人为给工程植入错误。工程非Git仓库，本轮用选定文件基线/哈希与实际差异验收，不执行git init。项目IMX415异常发热门禁仍有效，首轮只做Host/CPU构建和测试。

`scripts/coding-trial.cjs` 是新增的**仅本机验收控制器**，目前只有 `--local-check` 和 `--help`，没有公网选项：

```bash
node scripts/coding-trial.cjs --help
```

它复用真实工程根，不复制工程；另建私有临时配置，固定为一个可写、可命令、强制沙箱、无桌面的工作区。内存中的工作区/权限/原绝对期限约束用于每次调用和命令启动，修改配置或调用方描述对象不能扩大权限/延长窗口。外部停止、SIGTERM/SIGINT、SIGUSR1（该控制器自己的panic信号）和最多30分钟原截止走同一收尾路径。已经进入文件系统操作的写入不承诺回滚，遇到中断仍要核对文件版本。

本轮针对性10/10、全量327/327通过；另在选定真实工程上完成CLI预检和实际SIGTERM收尾，5项检查通过，核对文件及业务配置/服务实例保持。本机SDK预检只检查连接/权限并在沙箱执行固定printf，不修改工程代码。私有取址文件含bearer token，不能展示或收集到报告；结束时旧/新会话404、命令终止、随机loopback端口关闭，临时配置/取址目录按归属删除。真实工程和代码改动始终保留。审计和受限作业归档留在 `~/.local/state/localbridge-linux/coding-trials/`：审计按现有2MiB轮换，jobs复用24小时/64MiB总量/8MiB单作业预算；不会把归档当作进程保活或把新窗口当作旧任务授权。

### 单工程限时Coding：新的本机管理入口（P1）

新增命令复用已有受管控制器，减少手工拼接临时unit参数。它不会复制工程、修改普通工作区配置、安装常驻服务或恢复daemon；仍只选一个已授权根目录，write/commands=true、shell/desktop=false，强制沙箱，最长30分钟。日常常驻/更长期限和最后登录存活尚未实施。下方旧的直接脚本接口保留兼容。

**第一步：只读预检。** 在私人终端设置已经安装并经核验的CLI/socket路径；先确认私有daemon已按既有维护方案就绪。示例项目路径和主机名必须替换成自己明确授权的实际值：

```bash
export LB_TAILSCALE="$HOME/.local/opt/tailscale-1.104.1/tailscale"
export LB_TAILSCALE_SOCKET="$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock"
scripts/lb coding-check \
  --root '/绝对路径/已授权工程' \
  --origin 'https://device.example.ts.net' \
  --minutes 30
```

`--minutes`只在check接受，默认30、可选2–30；也可用`--until`指定原UTC绝对截止，两者不能同时给。输出包含ready/code、选定范围、原until、reviewDigest、待审查plan、startCommand和通用agentPrompt。没有创建窗口、凭据或保存计划，authorizationGranted=false。启动时间也计入同一截止；不要等到准备时间不足再复用旧命令。

ready=false时先看code/recovery：daemon未就绪按原维护方案检查，不因预检失败自动启动它；已有control登记可能是活跃窗口或清理未核实，先看coding-status，不能盲删登记；普通业务活跃时安排维护，不擅自停止其他任务。`LB_CODING_STATE_DIR`不允许给check/start另选状态目录，避免启动与控制目标不同。

**第二步：明确启动。** 检查范围、绝对截止和摘要，手动复制执行输出的startCommand；不要把整个JSON作为Shell执行，也不使用eval。命令大致为：

```text
scripts/lb coding-start --root <同一绝对目录> --origin <同一HTTPS主机名> --until <原UTC截止> --expect-review <原摘要>
```

启动会再次预检，展示范围并要求输入PUBLIC；输入其他内容或结束输入则不提交unit。确认后重新检查摘要、控制登记和剩余准备时间，再以参数数组提交原受限systemd-run方案。摘要过期或期限不足时拒绝，重新check、审查并确认，不能自动生成新截止。CLI保持前台等待该临时unit结束；返回码反映控制器退出，不等于外网客户端已经通过验收。不要依赖关闭终端作为关闭证明，停止请使用下面的明确命令。

**第三步：另一私人终端查看和取址。**

```bash
scripts/lb coding-status
scripts/lb coding-url
```

status不显示token，报告阶段、选定root与原until；没有登记则明确inactive。url仅在自己的已核验external-ready窗口返回完整bearer地址，未就绪/到期/关闭/归属不可信就失败，**不会回退普通工作区URL**。仅将该地址复制到指定MCP客户端，不贴入对话或报告。`external-ready`不证明ChatGPT/Arena已连通。

check输出的agentPrompt只包含身份/权限核验、accessWindow、计划与原jobId接续规则；用户仍须补充真实任务目标和允许修改范围。它不指定其他业务工程的研发任务，也不把文件中的计划当作新增授权。MCP断线后先比较runtimeInstanceId、读计划、list/get原作业和最新文件version，不盲重跑；新窗口凭据可能变化，旧URL不能复用。

**第四步：保存与关闭。**

```bash
scripts/lb coding-stop
scripts/lb coding-status
```

coding-stop仅关闭该Coding窗口，等待自己的规则/作业/凭据清理，不调用普通服务停止或daemon恢复。重复停止无登记时为no-op；清理未核实返回失败且保留阻塞登记，需要检查。`lb stop`/`panic`仍按既有语义处理Coding及普通服务，panic是急停。停止不回滚工程改动；即使命令输出已归档，进程也不保证跨服务重启存活。真实公网使用后仍应核对外网关闭，不能只看本机退出码。

本轮新增管理入口的独立测试12/12、CLI/Funnel/lb针对性36/36、全量串行362/362及静态检查通过。实机只读预检在daemon已停时预期拒绝，未主动恢复；新CLI的真实公开启动未执行，不因示例命令而自动启动公网。实际使用时PUBLIC是本机操作者对该选定范围和原截止的明确选择。

### 真实工程Funnel底层接口（保留兼容；下方为各阶段记录）

`scripts/coding-funnel-trial.cjs`负责受管公网试验；原`coding-trial.cjs`仍只有loopback模式，原合成只读trial也不改变权限。

```bash
node scripts/coding-funnel-trial.cjs --help
```

- `--check --root 绝对工程路径 --origin 固定HTTPS主机名 --until UTC截止时间`只读核验固定daemon、同节点/安全偏好/空规则、运行时权限及普通业务停止状态，生成带摘要的待审查临时unit方案，不执行systemd-run，不表示已获公开授权。需要原LB_TAILSCALE/LB_TAILSCALE_SOCKET配置。
- `--run`只允许在本轮明确批准的窗口、与摘要匹配的临时unit内运行；核验自己的MainPID/依赖/无自动重启/控制组回收/有界运行时间后，再启动选定根的后端和自己的前台Funnel。实际最长30分钟，准备/失败重试不重置原截止。
- 启动途中或运行时收到停止、到期、撤权、daemon实例变化或隧道归属异常，都收尾自己的规则/作业/凭据；无法证明规则已撤销时报告失败，保留阻塞记录，不自动reset其他规则或按历史PID杀进程。工程文件保留，不能把这个临时执行单当日常生产服务。

已接入已有管理命令：`scripts/lb status`查看`coding window`行；`scripts/lb url`只在本轮窗口就绪时从私有通道获取这个工程的完整地址，仍只在私人终端执行；`scripts/lb stop`/`panic`等待本次清理结果，再处理普通服务。普通localbridge.service显示inactive不代表独立Coding窗口没有运行。窗口尚未就绪、已关闭或控制记录不可信时不会回退输出其他工作区地址。保留原普通服务的用法，不公开全部enabled工作区。

控制通道为700目录/600 Unix socket和登记文件，核验boot/PID启动时间并使用随机nonce；不是新的远程MCP授权工具，不接收公网停止请求。`LB_CODING_STATE_DIR`仅供隔离本机测试，默认固定在受沙箱遮蔽的state目录；日常不要改成其他目录。清理未核实留下的control记录需要保留证据后另行评估，不能通过盲删记录宣布入口已关闭。

本轮全量342/342、静态检查通过，真实只读--check也已就绪；生成方案未执行。当前只完成代码/loopback及替身集成，尚未运行新的真实Funnel或受管公网unit。`external-ready`表示本机预检及规则登记就绪，不证明ChatGPT已连接；`lifecyclePassed`只记录本机收尾，`success/externalMcpVerified`不会自动改成网页成功。用户反馈与外网关闭证据另记。下一步为新的30分钟窗口，不能使用历史临时URL。

2026-10-22 本轮真实公网任务已交叉核查：ChatGPT通过mcp-test1修复两个构建列表，补两项Host生命周期场景，Python12/12、CTest61/61；作业归档与审计匹配。第一次CTest退出0却显示No tests were found，Agent改为在构建目录内执行后取得有效结果，前次不计通过。工程任务卡现已使用本板3.16.3兼容命令并拒绝注册测试数为0；以后仍应核对实际执行数/失败数，不只看退出码。未运行全量Python或硬件，本次Git未测试。入口已经自然到期关闭，旧URL失效；owner独立外网反馈“显示无法访问此页面”，关闭证据已齐全，本轮限时验收完成。原程序结果保留，综合结论另存acceptance-summary.json；后续不要沿用本节历史窗口或地址。

先限定真实项目和权限。例如：

> 只使用当前LocalBridge插件。先实际调用connection_info和workspace_info核对工作区及权限，然后检查Git状态和项目说明。修改前读取文件并保留version；只修改本任务相关文件，按需编译和测试。命令超时、输出截断或工具报错时，先查询原作业/错误详情，不自动重复有副作用的命令。不得自行扩大权限、重启设备或修改关键系统服务。最后说明变更、测试结果和未完成事项，不输出连接地址或令牌。

操作要点：

- 修改已有文件前读取完整内容/获取版本；`expectedVersion`使用最新完整文件的sha256版本，创建新文件使用`new`。版本冲突时重新读取并合并，不能盲目覆盖。
- 写入新子目录可用`write_file(createParents=true)`；默认不会自动建父目录。无需为了创建目录就切换宿主Shell。
- 长命令返回jobId后跟踪同一作业；不要因网页等待结束就再次提交编译。当前普通命令默认超时60秒，可显式设置最多600秒；长输出需按返回的截断/分页指引继续读取。
- 关闭对话不代表命令立即停止，但命令自身超时、权限撤销、MCP停止/到期仍会结束作业。归档能保存部分结果，不等于生产命令可以跨MCP重启继续；独立worker仍属本机原型。
- Git能力也受工作区和相关写权限约束；测试只读Git时，限定状态/差异，不要求Agent提交、推送或初始化真实目录。

## 6. 常见故障怎么区分

| 现象 | 先做什么 |
|---|---|
| 无法连接MCP | 看lb status，核对公开期限和本轮完整URL，再比较独立外网health与实际客户端连接结果。 |
| 健康页可达、客户端失败 | 记录添加/initialize/调用哪个阶段失败及不含token的错误/requestId，先检查地址和协议；不一律重启服务。 |
| 板端公网回访失败、网页却成功 | 项目已出现过这种路径差异；保留两侧证据，不能仅凭板端ECONNRESET宣布入口全面失效。 |
| service already running | 先看状态。确需维护重启时暂停新任务，执行lb maintenance查看快照、等待作业结束，再明确重启；不为“换地址”随意打断任务。 |
| SANDBOX_UNAVAILABLE | 检查本机bubblewrap及沙箱环境；Agent确认或allowUnsandboxed不能绕过。 |
| ENOENT / 文件不存在 | 检查相对路径、目录、createParents；错误后可再次读取正常文件确认恢复，不必重启整个MCP。 |
| STALE_FILE / VERSION_REQUIRED等版本错误 | 重新读取最新内容和版本后再合并修改。 |
| 退出SSH后服务消失 | 检查Linger和用户服务状态；当前未承诺退出最后登录后的存活。 |
| 无法取得URL | 当前可能未公开、Funnel仍在连接、服务已停止或状态属于旧实例；看状态及脱敏日志，不拼接历史地址。 |

日志只在私人终端查看：`scripts/lb logs 50`。反馈时只提供必要错误码、requestId、版本和调用顺序，删去token、完整URL及项目敏感输出。

## 7. 受管daemon维护：初学者先理解，不直接照抄部署

`daemon`是维持Tailscale连接与节点身份的后台进程，LocalBridge另行运行。systemd接管时会产生新PID，旧归属记录必须在核验后更新；只看名字或PID不足以防止认错进程。

维护顺序是：记录当前状态→确认无公网规则/业务作业→核验并停止旧daemon→安装手动启动unit→用原身份启动新daemon→等待并收紧其socket到600→核验同节点与网络偏好→刷新归属记录→再次只读检查。实际停止、安装与启动必须先确认维护范围；初次不同时开启公网、linger或业务工作区。

相关工具：

| 工具 | 用途 |
|---|---|
| funnel-trial-check.cjs | 迁移前核验现有私有daemon，查询状态/偏好/空规则，不公开。 |
| daemon-socket-ready.cjs | 受管unit的ExecStartPost步骤，等待自己的socket并收紧权限；不是日常手动开公网命令。失败会让该unit启动失败。 |
| daemon-owner-check.cjs --check | 受管daemon启动后的只读归属检查；不属于该unit的手动daemon会被拒绝，本板目前已受管。 |
| daemon-owner-check.cjs --refresh | 需要本机确认、前次摘要和服务实例匹配，才刷新归属记录；不启停进程或创建公网规则。 |

启动模板保留Restart=no和无[Install]，不enable、不自动开机公开；TimeoutStartSec=20限制启动过程。详细参数、失败处理和回退见[服务使用文档](BRIDGE_SERVICE.md)及[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)。

本轮补充启动检查，专用unit使用ExecStartPost等待自己的监听socket、校验MainPID/实例/cgroup/精确参数及socket持有者后，再收紧为600；不凭文件名直接chmod。helper等待socket预算10秒，unit整体TimeoutStartSec=20，失败阻止该unit正常启动。

Stage6-B1已于2026-10-21 08:49在明确批准的窗口通过：清理核验后的旧boot socket、安装并手动启动私有daemon，保留原身份/域名，收紧socket并刷新归属记录。当前没有安装MCP依赖drop-in、启动业务MCP、开Funnel或启用linger。可以用第1节的只读命令查看状态；不要为了检查而反复restart。

设备下次重启不会自动启动这个static unit。先核对没有其他daemon、未知规则或被替换的路径，再按维护方案由本机明确启动；新进程产生后需重新--check并按当前摘要/实例--refresh，不能复用旧InvocationID。若发现状态不明，保留现场而不是新建身份。

本轮已增加真实systemd私有daemon启动、ExecStartPost和归属刷新证据。随后又用独立临时unit和真实本机MCP验证了依赖停止：停止合成依赖后MCP端口关闭，恢复依赖后MCP不自动启动，明确启动后可继续读取同一文件。它没有停止当前真实daemon或安装业务drop-in，也没有执行退出最后登录或生产公网验收。遇到旧进程仍在、未知规则/租约、身份变化或文件权限异常时应停下来保留证据，不能通过删state、重新登录或开宿主Shell“修复”。

## 8. 隐藏文件和范围

普通隐藏文件以及`.git`可按工作区权限访问；文件工具仍保护`.ssh`、`.aws`、`.azure`、`.gnupg`、`.env`/`.env.*`、私钥及凭据名称、node_modules、.venv等。搜索默认跳过部分依赖和Git目录，直接文件访问与搜索排除规则不是一回事。

文件工具的路径保护不等于Shell中的逐文件读取限制。沙箱对项目根目录具有写权限，可能读取项目里的敏感文件；不要把密钥放在授权项目中，也不要在`.git/config`远端地址里嵌入token。

高级的独立只读会话、Named Tunnel和多实例配置请参见[共用MCP指南](CHATGPT_ARENA_MCP.md)和[服务文档](BRIDGE_SERVICE.md)，不在新手流程中并行启动多个隧道或手工编写含token的配置。

## 9. 验证记录和下一步

2026-10-20已完成合成只读ChatGPT真实调用、错误恢复、自然到期关闭及同域名CLI恢复后的同插件复读，独立外网关闭也已确认。它们不代表真实业务目录写入/Shell/Git、独立公网SDK或长期稳定性全部通过。

最新维护就绪修复回归306/306、针对性43/43及静态检查通过；此前300/300、37/37和默认合成模式真实临时systemd/SDK的11项通过属于上一阶段证据。这些自动化成绩与B1的真实私有daemon启动证据分开记录，详细范围见[项目总计划](../PROJECT_PLAN.md)顶部。当前公网保持关闭，QA保持停用；补丁后真实本机维护13项通过、daemon正常运行；历史本机受管交接和合成依赖停止/恢复已通过；后续分别评审真实daemon依赖维护、退出登录、公开与日常开发。

## 10. 可选的本机依赖验收（不连接网页、不操作真实daemon）

这项检查用于理解“依赖断开后MCP如何停止”。它创建两个带随机名字的临时用户unit，一个模拟依赖，一个运行真实的loopback只读MCP；全程使用少量合成文件，不需要复制真实工程。当前私有daemon不参与启停。

需要你在本机明确决定运行，命令为：

```bash
LOCALBRIDGE_DEPENDENCY_ACK=I_APPROVE_LOCAL_SYNTHETIC_DEPENDENCY_CHECK node scripts/dependency-check.cjs --run
```

本轮实测11项检查全部通过；完整回归280/280后仅增强了失败收尾，并以最终针对性25/25及实际脚本再次验证。成功返回LOCAL_DEPENDENCY_CHECK_PASSED、success=true、cleanupVerified=true、fixtureRemoved=true；它会清除自己的临时配置/token和目录，不输出完整MCP地址。如果出现清理未确认，保留报告，不能用通配符停掉其他unit或删除未知目录。每个测试unit有120秒运行上限，但时间到不等于清理证据完整。

脚本已校验BindsTo+After+Restart=no，真实测试结果是“依赖恢复不会自动启动MCP”；systemd仍允许你明确手动启动MCP。生产业务依赖drop-in目前未安装，所以不要把测试结果理解为现有业务服务已经配置这一关系。

截止时间另有控制器回归：同一个绝对截止在stop后再次启动时保持，到期后拒绝用旧期限启动。该测试使用Funnel替身；本机依赖脚本不打开公网，也不证明退出SSH或断电后任务仍可继续。最新结果见[项目总计划](../PROJECT_PLAN.md)和[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)。

## 11. 真实daemon维护验收器与下一步（2026-10-21）

真实daemon本机依赖维护已通过；本轮已完成退出登录策略的只读清点。当前同时有GNOME自动登录和SSH会话，Linger=no；logind的用户管理器退出延迟为10秒。关闭一条SSH后服务仍在，并不能证明退出全部登录后也会存活。

启用linger是让cat的用户服务管理器继续存在，会影响共用它的其他用户单元；各单元仍按自己的依赖和条件运行。它不会替你开启LocalBridge公网，也不会取消公开截止。长期是否需要“完全没有登录仍可使用”尚待你选择，本轮没有改设置。

下一步先做受管合成只读公网验收的本机准备，可按“至少保留一个cat登录、开发板持续在线”的条件设计。若以后需要真正无登录运行，再评审linger和退出全部登录的维护；那时必须有cat会话之外的独立观察/回退通道。不要为做测试而关闭GDM、终止全部用户进程或断电。具体执行单见迁移方案顶部。

本机维护模式已经实现并完成隔离回归，入口为`scripts/managed-dependency-check.cjs`。它与第10节合成脚本不同：`--check`只检查状态；`--run`会中断真实daemon一次，必须另行确认维护窗口。业务MCP依赖drop-in仍未安装。

只读检查可在私人终端执行，不会启动daemon或开公网：

```bash
LB_TAILSCALE="$HOME/.local/opt/tailscale-1.104.1/tailscale" \
LB_TAILSCALE_SOCKET="$HOME/.local/state/localbridge-linux/tailscale-lab/tailscaled.sock" \
node scripts/managed-dependency-check.cjs --check --origin https://localbridge-rk3588-lab.tail71b277.ts.net
```

`ready=true`只代表当前快照符合条件，不表示已授权维护。`reviewDigest`类似这次检查的指纹，服务、配置或源码变化后必须重新取。设备重启后daemon停止时，返回`DEPENDENCY_MANAGED_POLICY_UNVERIFIED`符合预期；本轮维护已恢复daemon并核验归属。不要反复restart、删身份文件或沿用历史摘要绕过检查。

前次真实维护因恢复核验失败而未通过；补丁后于15:14完成新的真实本机复验，13项全部通过。6次只读就绪检查后确认上线，未重复启动daemon。真实维护完整目标是“daemon停下→临时MCP随停→daemon恢复后MCP仍关闭→明确启动临时MCP可继续读取”。恢复最多尝试一次，维护期限不会刷新；失败报告会分开说明daemon是否恢复、临时文件是否清理。若期限不足或身份核验失败，它可能保留daemon停止状态供人工处理，不承诺无限自动修复。实际操作契约见[服务文档](BRIDGE_SERVICE.md)。维护期间不要并行开Funnel或运行其他管理命令。

之后如果需要退出所有SSH/桌面登录后继续运行，再讨论linger。它影响cat用户的所有用户服务，不能当作无影响的小开关，也不能只退出一个终端就宣布验收通过。固定域名、退出登录保活和公开截止仍分别管理。如果你暂时接受保持登录，可以继续Linger=no并保留这一限制，不必为了立即体验coding先启用linger。

最后在你选定的真实项目中测试小型“读代码→修改→沙箱运行/测试→查看Git差异”任务，复用日常项目工作区，不要求复制整个工程。启动常规公网前仍需逐个确认全部enabled工作区及权限；QA保持停用，Git先只读status/diff，不顺带提交、推送或重启设备。

详细验收门槛、失败后状态与下一步授权范围见[项目总计划](../PROJECT_PLAN.md)和[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)顶部。

## 12. 受管公网试验的本机准备（C1-A）

新增只读命令`scripts/managed-funnel-check.cjs --check --origin https://localbridge-rk3588-lab.tail71b277.ts.net --minutes 15`；运行前按第11节设置LB_TAILSCALE和LB_TAILSCALE_SOCKET。它检查当前受管身份、空规则、业务停止及快照一致，再给出临时unit方案。它没有--run，也不会发布MCP。

`readyForManagedTrialReview=true`只表示当次条件满足，`authorizationGranted=false`。方案的BindsTo/After用于daemon停止时让自己的临时试验随停，实际执行前仍需新窗口授权、新鲜实例核验和原截止；daemon已停止就拒绝提交，不用依赖启动关系恢复它。不要把旧JSON中的命令直接复制执行，也不要为此打开业务工作区或QA。

旧funnel-trial命令新增可选`--until ISO`，例如将已经批准的截止传给15分钟模式，内部不能因此重新获得15分钟。错误/过期截止会拒绝，原8分钟默认不变。本轮尚未开新公网窗口；真正的客户端只读提示词、取址与关闭核验步骤见[Tailscale迁移方案](<LocalBridge MCP — Tailscale Funnel 安全接入与迁移实施方案.md>)顶部C1-A节。

C1-A本轮最终自动化回归317/317、针对性43/43及静态检查通过；首次全量有一项本机短时限用例因准备阶段已到期而失败，保留失败证据后补足测试准备预算并重跑，未改变生产期限/权限。真实只读受管预检通过且前后实例不变。上述结果仍不代表新的公网或网页客户端验收通过，下一步须明确新15分钟窗口并准备客户端配合。

## 13. C1-B实网结果（2026-10-22，当前入口已关闭）

本次恢复同一私有节点后，受管合成只读公网窗口中的网页6次调用和本机12项检查通过，09:10:15按原绝对期限预留收尾自动关闭；你已确认独立外网无法访问或不再返回健康JSON。原私有daemon保持运行，业务MCP仍停止，Linger=no，QA未启用。临时取址文件/token已撤销，刚才的临时插件地址不能继续用。

下一步是明确真实项目和小型coding任务，再逐一确认公开哪些工作区及权限。合成只读通过不代表真实工程写入/命令/Git、无人登录保活或生产长任务已验收；常规lb公开全部enabled工作区，不能直接套用这次临时地址或跳过范围确认。详细证据见PROJECT_PLAN顶部。

### 两种公网入口与后台命令的关系（C3-A6）

日常文件读写、沙箱Shell、Git状态/差异、异步jobId和归档属于MCP服务本身。`--public`的Cloudflare临时地址和`--funnel`的固定主机名只是通往同一服务的两条入口，固定域名不会自动让运行中的命令跨MCP重启继续。

新增systemd driver相当于程序调用本机服务管理器的适配器，负责识别与核查自己的临时命令进程组。它不自动安装服务、不开机启动，也不会登录Tailscale。当前普通入口仍用原Jobs；正式“控制器重启而原命令不断”还缺长窗口运行时、实际控制组验收和bridge/lb接入。不要单独安装worker示例模板或把本机试验helper填入ExecStopPost。后续先完善这些共用执行能力，再安排真实本机和网页验收。

2026-10-26补充：短窗口启动编排已能按worker→guard→控制器的顺序核验，全部就绪才允许控制器接收任务；确认失败时只回收属于本次启动的进程，结果不明就保留记录。当前实验API只接受3～60秒窗口，防止把现有60秒事件守卫误用为长期待命守卫。它没有新用户命令，不改变普通lb窗口时长，也没有启动真实systemd服务。长任务正式保活仍需owner运行通道、事件触发及真实本机验收。

2026-10-27 C3-A17：新增同scope的controller/guard组合绑定，先让两个入口都暂停，再绑定、最后恢复，避免后续角色变更锁关闭前者；共用原1500ms边界，不新增阶段或权限。单角色/v1保持，普通Jobs未切换；registering、READY和admission仍未接入。结果与下一步契约见PROJECT_PLAN C3-A17。

2026-10-27 C3-A16：BR1/BR1-B经本机授权后实现显式“绑定自身后只读”与一次性私有屏障，修复自身变更锁误关闭；暂停最多1500ms且不超过原截止，暂停时拒绝查询，锁释放且身份一致才恢复。默认旧模式和普通MCP/Jobs保持，未增加READY/清理/放行或新公网能力。最终测试和限制见PROJECT_PLAN C3-A16。

2026-10-27 C3-A15：新增controller/guard只读身份发现与私有状态关联；controller须运行，guard须仍等待READY，核对原生身份/原代/授权和原截止。成功仅为当次reserved快照，不绑定、放行、通知或停止，完整后台保活尚未接入普通Jobs。真实子进程/Unix HTTP配合原生替身验证，无真实unit、公网或自启变更。结果与下一项见PROJECT_PLAN C3-A15。

2026-10-26 C3-A14：controller/guard新增固定受限提交与私有暂存入口，只以原凭据查询未放行的身份状态；不提供MCP、执行任意命令、发送READY或执行guard清理。queued不等于身份/就绪通过，撤权/原截止/owner或原状态变化关闭自己的入口。systemd仍为注入替身，普通Jobs/用户命令与公网、自启保持；实现、验证及下一项见PROJECT_PLAN C3-A14。

2026-10-26 C3-A13：worker身份发现、私有RPC关联、绑定后原截止核验已完成本机原型；成功仅形成当次worker只读就绪证据，控制器仍不放行。失败不自动重试/停止，绑定后失败保留未验证记录。真实worker/RPC配合systemd/cgroup替身验证，不代表真实单元或公网验收；普通Jobs未切换，无自启或新用户命令。测试、证据与下一项见PROJECT_PLAN C3-A13。

2026-10-26 C3-A12：新增仅本机worker固定提交与一次性独立入口，真实测试子进程/RPC通过；systemd提交为替身，不代表真实单元验收。无真实command默认实现，queued不等于身份/就绪通过；guard/controller原生入口与完整driver仍待完成。默认普通MCP/Jobs不变，无自启、公网或新lb命令。进度、命令与证据见PROJECT_PLAN C3-A12。

这次相当于先做“只允许启动登记过的worker”的专用提交器：它不能随意选择程序或系统服务。提交成功只说明请求排队，接下来仍要核对实际进程身份和就绪状态。超时不会自动再开一个worker；后台保存原记录，避免同一命令重复执行。本轮没有开启系统自启，不需要你运行新的启动命令。

2026-10-26 C3-A11：新增S原始单调时钟锚点及本机verifyActivation只读核验，检查manager观测的激活时间与配置期限是否越过原截止；缺锚点不自动重建，到期不阻断普通inspect/stop。返回readinessVerified=false，不是RPC/READY或硬退出证明。没有新增用户命令、自启、公网或普通Jobs切换；完整结果和下一项见PROJECT_PLAN C3-A11。

例如原截止为15:30，服务到15:25才真正开始，就不能仍给它“再运行30分钟”。这次增加的是检查该时间关系的只读代码；原始截止和计时基准一起保存，避免下一次检查重新计时。检查失败不会关闭诊断/清理通道，也不会自动延长授权。

2026-10-26 C3-A10：新增共享启动策略生成器和显式stagedGuardPolicy本机核验，要求v2守卫为notify/main且启动等待有限；默认命令与查询保持。只完成代码和替身回归，没有真实unit、自启或公网变更；native start、实际READY及原截止/激活时间核验仍待完成。测试结果统一见PROJECT_PLAN C3-A10。

这一步相当于检查“值守人员按哪种方式报到、最多等多久”：`Type=notify`表示需要明确报到，`NotifyAccess=main`限制由主进程报到。仅写好计划还不够，因此增加了对实际返回属性的核查；目前使用替身测试，并没有真的启动服务。无需执行新的用户命令，也不会开启开机自启。

2026-10-26 C3-A9：owner已批准方案S的本机原型与回归，现新增显式`staged-guard`代码路径：一次性只读启动登记、独立owner私有IPC、守卫待命/事件预算分离及外部退出核验。默认A6/A7与普通Jobs不切换；`worker-plan.runtimePolicy`只读标记`proposalApproved=true`、`approvalScope=LOCAL_PROTOTYPE_AND_REGRESSION_ONLY`，`runtimeMutationEnabled=false`、`deploymentReady=false`仍保持。实际sd_notify、原生start、真实控制组/外层owner期限和完整下一代守卫启动尚待开发/验收；不是自启服务或公网部署。详见PROJECT_PLAN C3-A9。

可以把本次原型理解为：控制器是接待窗口，worker负责执行命令，guard负责处理终止事件，独立owner负责核验它们的身份与退出。窗口开放前必须先登记值守人员，所以增加了一张只能登记一次、不能执行或停止命令的临时许可。值守等待时间不消耗收到事件后的处理预算；guard报告“处理完成”也不代表它已退出，最后仍由owner核实。

这轮没有新增你需要运行的启动命令，也没有开启开机自启。普通`scripts/lb start`仍使用原后端；Cloudflare或Funnel只是网络入口，不能让普通Jobs自动跨服务重启存活。待真实systemd启动和收尾验证完成，才会讨论正式切换。

**以下A8内容为批准前历史记录，最新状态以上述A9为准。**

2026-10-26 A8评审补充：已确认完整守卫登记在控制器放行前会被普通manager门禁拒绝，属于尚未修复的启动循环。本机负例证明拒绝后能回收已确认的进程，不能据此认为正式长任务已经可用。`scripts/lb worker-plan`新增runtimePolicy，以源码评审形式列出此问题、守卫待命预算及owner通道等阻断；仍只读，exit0也不是部署许可。下一阶段拟使用独立owner、分阶段守卫和只读启动登记许可，涉及生命周期/权限规则，须先确认具体方案，默认服务不受影响。
