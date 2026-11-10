# 登记性能诊断工具

更新日期：2026-11-06。

这是维护 LocalBridge worker 原型的**本机开发工具**：创建小型临时工程，运行真实 Node 子进程及 Unix RPC，用替身提供 systemd/cgroup 观察。它不连接业务工程，不创建真实 systemd unit，不开启公网，也不接管当前 MCP 或 Tailscale 服务。

## 1. 运行一次完整对照

先进入仓库，使用 Node 24。其他机器请替换路径。

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
LB_NODE=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node
nice -n 10 "$LB_NODE" scripts/registration-profile.cjs --policy all --samples 1
```

默认串行执行 v3/v4/v5 各一个 500ms 短窗口和一个正常登记，最后输出一份 JSON。没有摄像头、NPU、真实业务命令或项目复制。样本耗时受机器负载影响，不要同时启动多份诊断。

再运行没有新增成本采样钩子的基线：

```bash
nice -n 10 "$LB_NODE" scripts/registration-profile.cjs --policy all --samples 1 --baseline
```

基线仍保留项目已有的 serverTiming 和 fixture 开销，不代表完全没有观察者影响。报告的 `observerMayAffectTiming` 仅标识新增成本采样是否开启；不要用两次小样本测量直接给策略排名或推算精确的采样开销。

| 参数 | 可用值及用途 |
|---|---|
| `--policy` | `all`（默认）、`v3`、`v4`、`v5`；仅选择本次合成实例的原有策略。 |
| `--samples` | `1`（默认）或 `2`；每种策略每个场景的样本数。全部策略最多12个场景，串行执行。 |
| `--baseline` | 不安装新增采样钩子，仍执行同样的真实本机流程。 |
| `--hierarchy` | `unified-v2`（默认）或 `systemd-v1`；选择替身观察，不更改宿主机层级。 |
| `--help` / `-h` | 显示用法，不启动 fixture。 |

不支持自定义工程目录、任意命令、模块路径、unit 名字或续期参数。按 Ctrl-C 或发送 SIGTERM 会标记中止，当前有界步骤结束后清理本次拥有的子进程。不要用断电测试它。

## 2. 先看结果，避免把到期当作握手成功

| 字段 | 含义 |
|---|---|
| `passed` | 诊断是否按预期完成；**不等于500ms握手一定成功**。 |
| `results[].handshakeAccepted` | 两角色是否都取得准备 ACK。 |
| `results[].registrationVerified` | 是否完成 bootstrap、证明和 commit；只有正常登记场景执行这条链。 |
| `results[].deadlineClosed` | 短窗口请求过的角色是否在原截止关闭，且没有 bootstrap/commit/lease。 |
| `results[].workerPreserved` / `noAdmission` | 测试 worker 仍在线，未因登记放行任务或 READY。 |
| `results[].cleanupVerified` | 本次 fixture 回收是否完成。只针对本次创建的 ChildProcess，不查询/停止外部 PID 或服务。 |
| `results[].profilesAvailable` | 开启采样时两角色是否提供了可验证快照。基线不要求快照。 |
| `results[].outcome` | `registered`、`acknowledged-then-expired`、`expired-before-ack`、`unexpected-refusal`、`registration-refused`、`sample-failed` 或 `aborted`。 |

短窗口观测只有截止检查通过，也可以返回 `passed=true`；判断它是否成功握手必须另看 `handshakeAccepted`。正常登记必须 `registrationVerified=true`，不能用预期关闭代替成功。

退出码：`0`表示上述诊断条件满足，`1`表示缺失采样/意外拒绝/回收等失败，`2`表示参数不合法，`130`表示主动中止。历史严格500ms验收仍在原测试中，工具没有改写它们的断言。

## 3. 阅读成本统计

新快照（`version=2`）中两角色分别有55个固定指标；解析器仍接受旧版52项快照，不把旧版缺失的细分数据当成零。每项记录 `calls`、`failed`、`inFlight`、`totalUs`、`maxUs`，时间单位为微秒。

| 分类 | 观察边界 |
|---|---|
| `scope.validate` | state reader原有读前/读后的完整作用域验证回调。 |
| `state.validate` | ledger reader原有验证回调；包含它调用的state读取及嵌套scope检查。不是整个state reader所有调用的总计。 |
| `entry.scope` | 被采样引用调用的nativeLaunchScope。 |
| `registry.check` / `registry.read` | 真正registry对象原方法的调用次数与耗时。 |
| `config.load` / `process.identity` | 装入钩子后所捕获引用的配置加载/进程身份函数。不是所有历史已捕获引用的全局追踪。 |
| `state.*` / `ledger.*` | 两固定文件的open/stat/read/close及路径检查。 |
| `proc.read` | 全部proc逻辑读取的原有合计，保留用于与旧快照对照；包括下列细分项，不能再与细分项相加。 |
| `proc.boot.read` | boot ID的新鲜读取：Linux本次启动周期的标识。没有缓存或复用结果。 |
| `proc.stat.read` / `proc.status.read` | 数字PID路径的进程身份与UID状态读取；其他proc路径只计入原合计。不输出PID或内容。新适配器的一次逻辑读取包含重新打开、全部分块、EOF及关闭；不是一次内核read系统调用。 |
| `root.*` / `config.*`等 | 固定路径类别的I/O，不输出路径、UID、token、状态内容或异常文本。 |

**耗时是包含嵌套调用的统计，不能把scope、registry和底层I/O全部相加。** 采样区间也包含背景轮询，不能把一次正常样本的全部调用数当作单次prepare或单次gate检查。

- `inclusive=true`：提醒存在上述嵌套/重叠。
- `inFlight>0`：截取快照时仍有在途操作；未完成部分不伪装成完整耗时，已停止的快照不会被迟到结果改写。
- `saturated=true`：触达计数/时长/256个同时在途句柄等采样边界，统计不完整。关闭句柄立即释放采样引用；累计打开260个已关闭句柄不会消耗并发额度。
- `summary[].costs`：按策略/场景/角色汇总计数及scope、state/ledger I/O、proc/root、配置等成本，同时保留缺失与不完整快照信息。`procDetails`按有效快照保留boot/stat/status的五项指标；旧版对应项为`null`（未知），不是零。

## 4. 隔离与复测

采样只通过fixture显式argv预加载。采样不会修改普通MCP/Jobs、工具权限、16次状态读取、重开额度和所有原截止。worker原型registry现按文件stat大小分配缓冲区，增长时一次扩展到原上限；大小只是分配提示，仍读到EOF或原65537字节哨兵，保留新鲜检查及错误规则。这是分配优化，不代表500ms握手时延已达标。返回的reader/budget仍是原不可伪造对象；诊断不复制它们、不缓存授权，也不发出READY。

采样通道不保持已到期角色存活。结束时撤销钩子，只回收本次拥有的进程，保留原错误/返回值，不重试原业务动作。旧读取者格式及拒绝规则继续由已有回归覆盖。

```bash
nice -n 10 "$LB_NODE" --test --test-concurrency=1 \
  test/worker-registration-cost.test.cjs test/worker-registration-profile.test.cjs
```

本机Node/Unix RPC与管理器替身通过不等于真实systemd或公网MCP验收。完整批次结果及后续工作以根目录`PROJECT_PLAN.md`的M-PERF-03为准。`--baseline`仅关闭新增采样，并不是修改前源码的对照；观察区间包含背景轮询及嵌套，不能据此宣称加速比例。


## 5. 对照新鲜 proc 读取实现

下面只读取本机当前进程的boot ID、stat和status；不会运行worker、接管服务或开启公网。

```bash
nice -n 10 "$LB_NODE" scripts/proc-read-profile.cjs
nice -n 10 "$LB_NODE" scripts/proc-read-profile.cjs --help
```

固定执行5轮，每轮每类文件每种实现64次，逐轮交替先后顺序、始终串行；不接受PID、目录、任意命令或次数参数。JSON记录两种实现的每轮微秒数、耗时中位数之比和更快轮数，并核对boot/进程启动标识/UID；不输出这些标识的值、路径或文件内容。`medianRatio<1`仅表示该组新读取循环更快；包含相同的结果核对，不是整个登记流程的加速比。当前验证版本为Node24.21.0，未实测其他Node补丁版本。

worker原型的boot/stat以及登记和提交入口的status已复用`src/worker-proc.cjs`：公开Node回调API、每操作独立4KiB缓冲和fd、读取至EOF并关闭，不缓存身份、不池化fd、不重试失败。省去的是通用readFile用于选择缓冲策略的内部fstat；项目自己的目录/权限/UID/进程/授权/原截止核验保持。4KiB不是文件大小上限，UTF-8跨块及大于128KiB的内容也有回归覆盖。读取与关闭同时失败时保留读取错误优先级、原code及两个错误；关闭完成前不返回成功。

采样钩子在fixture预加载时同时覆盖旧readFile及新适配器；每个逻辑读取只计一次，快照仍为v2/55项，旧格式兼容不变。真实systemd driver的注入读取接口、旧staged路径和普通MCP执行后端没有统一迁移到该适配器。

**限制：** 原500ms严格测试在本次最终验证通过，但带采样的v4/v5短窗仍有双ACK失败；到期关闭的测试通过不能证明握手成功。无需新增采样钩子的基线也不等于完全无观察者影响。不要凭一次对照承诺任意负载下500ms成功，更不能据此宣称正式跨MCP重启命令保活已实现。

## 6. 正常登记与 E1 完整链路检查

这个工具用于区分“登记没成功”和“登记成功后事件通道异常”，仍然只创建合成临时目录、本机 Node 子进程与 Unix socket，systemd/cgroup 为替身。

```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
LB_NODE=/home/cat/.local/opt/node-v24.21.0-linux-arm64/bin/node
nice -n 10 "$LB_NODE" scripts/registration-event-check.cjs --samples 1
nice -n 10 "$LB_NODE" scripts/registration-event-check.cjs --help
```

可选 `--policy all|v3|v4|v5`，默认 all；`--samples 1|2`，默认1、最多2。每种所选策略分别创建新实例，依次执行登记→E1投递→精确重复→只读查询→撤销本次offer→核对关闭及回执保留。最多6个实例，串行、不自动重试或切换策略；不支持工程路径、任意命令、unit、端口或续期参数。预期单次诊断需要数十秒，不要并行运行多份。中止后等待当前有界步骤结束并清理本次子进程。

报告同时包含60项可控文件交错：在真实旧文件句柄 `stat` 已取得快照、下一次路径检查之前，安排真实原子替换；不伪造inode/nlink、不改变生产reader或预算。这是读器层验证，不是真实guard RPC或历史失败逐时刻复刻。矩阵的`passed`表示接受/拒绝符合原策略，不能把预期拒绝当成旧策略已经修复。

| 字段 | 如何理解 |
|---|---|
| `interleavings.cases[]` | 三策略×state/ledger×NAMED/CURRENT×五种变更。相同JSON、合法阶段变化、错误数据、撤权、错误权限均覆盖；记录实际发布完成、打开次数及白名单拒绝信息。 |
| `expectedAcceptance` / `accepted` | 既有策略与实际结果是否一致。v3对这类身份错位保守拒绝；v4仅state可有界复核；v5覆盖state和ledger。错误数据/撤权/权限负例始终拒绝。 |
| `results[].stage` | 本次停在setup、registration、owner-prepare、guard-attach、deliver、repeat、query、close、complete或aborted；失败不会被改成成功后继续。 |
| `startupFailure` / `coordinatorFailure` | 经过白名单的登记内层阶段、固定原因、两角色准备/完成情况；拿不到信息则null，不推测原因。原生启动失败现在也保留相同摘要到调用返回值和私有result文件。 |
| `refusals` | 两实际控制子进程既有的安全拒绝记录；不含路径、令牌或原异常。可与上层阶段交叉核查。 |
| `registrationVerified` / `eventReceived` / `exactRepeatVerified` / `readbackVerified` | 分别证明登记、收到、重复不重写和查询结果一致；收到不表示执行。 |
| `closedVerified` / `receiptPreserved` / `cleanupVerified` | 本次E1关闭、回执保留及fixture进程回收；不是真实systemd控制组或公网关闭证明。 |
| `publications` / `ledgerWrites` | 仅记录固定文件类别、顺序、执行状态和内容是否改变。观察从空ledger已初始化之后开始，正常样本为2次state发布、8次ledger写入；不要把计数元数据当成授权缓存。 |
| `noAdmission` / `actualSystemd` / `publicMcp` / `automaticRetry` | 基于可见结果核验未放行；实际systemd、公网与自动重试均false。 |

观察钩子只在本次fixture的固定路径工作，仍可能影响调度，故 `observerMayAffectTiming=true`；小样本不能估计长期成功率或证明零竞争。退出码0要求交错矩阵符合原策略、每个正常实例完整链路和回收都成功；1表示有未通过项，2为参数错误，130为中止。即使某策略偶然运行成功，也不能否定矩阵中确定性的拒绝窗口。

新增诊断摘要只读每个不可信字段一次，再做白名单过滤，防止getter在检查后改变输出；摘要不是启动、事件或manager操作许可。该诊断工具不更改所选策略、原state/ledger各一次恢复、16次state读取及原截止。实际批次结果见 `PROJECT_PLAN.md` 的 M-P2-REG-01、M-P2-REG-02。

**本机启动组合的当前默认：** 经单独授权，`createNativeStartup`省略策略或传undefined时选择已有v5/LIR1，显式null仍非法；显式v3/v4保留。只有此组合工厂的默认改变，独立工厂/常量及普通MCP/Jobs不变。本页两个CLI始终显式选择`--policy`指定的策略（all就是分别运行三种），不会因工厂默认切换而把v3样本变成v5。旧v3/v4的保守拒绝仍保留；v5不保证多次替换或超额恢复一定成功。默认链路、证明及安全负例在本机回归中验证，不代表部署或正式跨MCP重启保活。
