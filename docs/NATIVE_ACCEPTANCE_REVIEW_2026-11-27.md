# Native 准入证据复核与后续开发决策（2026-11-27）

**2026-11-29 更新：原生准入设计已定稿，原 controller stop 丢 ACK 的隔离实机负向验收通过。** §1–4 保留 11 月 27 日的证据、选项和用户裁定。当前准入设计和验收范围见 §5。隔离实机结果见 [项目计划 §1.26、§1.29](../PROJECT_PLAN.md)。

范围是复用现有报告、原始文件和当前源码，不新增真实 unit 窗口、异常写入、验证工具或准入授权。`M-P2-NATIVE-01` 仍未完成；本报告不构成 C2 准入结论。`admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false`、`allowStop=false`、默认普通 Jobs、`private: true`、51s 上限及生产时间常量全部不变。

## 1. 当前有效标准与证据

验收标准沿用 [契约 §8](WORKER_PRODUCT_CONTRACT.md#8-验收矩阵) 及 [归档 N2/N3/N5/N8](project_plan_backup.md#m-p2-native-01-验收范围重评2026-11-11)。N4 的方向性选择 A+C、拒绝 B 已裁定，不再次征求同一选择。历史“真实产品组合证据全部缺失”“45+15 必然耗完，故物理不可行”不能继续作为当前阻塞理由。60/70s 是上限，原生 `stopTerminal` 与普通 `allowStop` 是不同授权路径。

| 证据 | 等级与本次复核 | 能证明的范围及限制 |
|---|---|---|
| `/home/cat/.local/state/localbridge-linux/ntr-3ee77cb0d004/report.json` 及原私有文件 | **产品组合**；复用既有 `native-product-triple-evidence-check --verify`，19/19 verified；原运行 17.987s | 三角色原身份、guard notify、manager READY 独立观察、E2/外部退出/组空、配额；不是 C1–C4 全矩阵或运行准入。19 项包含拒绝冒认准入 |
| `ntr-b9a8cbb80915/report.json`（同 state 根） | **产品组合**；原有独立 19/19 报告保留，本批没有重复验证第二份正向报告 | 历史独立取证，不能与新报告拼成全覆盖 |
| `startup-absent-target-real-6dd47170c002e2c3dae5c5318d919146/report.json`（同 state 根） | **lab，单 unit**；既有只读 verifier 20/20 verified，原运行 0.622s | 真实身份已消失时零 stop、冻结、幂等；不是三角色产品异常验收 |
| `/home/cat/.local/share/localbridge-test/tmp/.lb-regression-hJc6ik/real-run.json` | **产品组合**；读取原报告，保留 `unverified / exit 1` | 正常维护接续、C5 owner 死亡与撤权成立；原到期断言只接受 expired，后续 drift 未执行，不能改写原报告 |
| 同目录 `real-continuation.json` | **产品组合**；读取原报告，保留 `unverified` | T 后拒绝、写撤权/截止篡改/换锁的安全断言成立；截止篡改原 E2 清理未核实 |
| 同目录 `independent-closure.json` | **产品组合的独立只读闭合复核**；既有 131/131，本批核对 scope、配额、原报告摘要 | 8 套/24 unit 的原进程、unit、cgroup、原作业、计数及动作配额；**不是 C5/C6 所有语义断言的独立验收** |
| `.lb-regression-2IBhsu/` 的 TAP 与当前源码（同受管 tmp 根） | **本机**；沿用上一批 19/19、11/11、资源释放 pending 专项 1/1 | 新 `maintenanceFailure` 的 API/IPC 一致性；真实报告早于本批诊断实现，不宣称这些新字段已实机取证 |

两份真实报告 SHA-256 与原独立复核记录一致：`real-run.json=4a6032ff96f1c5156087491cacf29854df1f0a01d5d42866ea10a140fa1998d4`；`real-continuation.json=f3121e1646f1fedca7f9ceb5e3da6817789bfdffcc48a8ecf56fad13d1668723`。原首轮 `actionQuotaOk=false` / `actionTraceComplete=false` 等自报仍保留；独立复核另行从原始命令证明总计 8 次 stop、每 unit ≤1、forbidden=0，并不覆盖或改写原首轮状态。

本批只读输出与修改前副本：`/home/cat/.local/share/localbridge-test/tmp/.lb-regression-Qh4tXu/`。没有重跑正常维护、owner 死亡/撤权或真实 T 后场景。

本批文案调整后的三文件集中回归 `rollout-design-review / entry-wiring-readiness-check / p2-consistency-audit` **47/47 PASS，28.680s**；`npm run --silent check`、`git diff --check` 通过。实际入口仍有 W1/W2/W5/R1/R2/R5/R6 共 7 项 blocking；P2 审计 28/29，唯一红项仍为既有未提交 `src/worker-product.cjs`，历史七文件归因仍为 unattributed。决策/预检函数、入口 gate 判定与计划底部锚点均确认原文不变。测试通过不覆盖历史全仓发布 FAIL。

## 2. 有限差距表

“已证实”只用于指定证据范围；“预期拒绝”不等于清理成功；“未覆盖”不意味着已发现代码缺陷。下表不擅自把全部未知排列组合追加成验收要求。

| 项目 | 已证实 / 预期拒绝 | 剩余缺口与后续处置 |
|---|---|---|
| C1 身份/代次/调用者/组 | 正向三角色真实绑定已有证据；本机身份不匹配严格拒绝 | 产品组合的换代、未知调用者、错误组负向证据不完整；需要先确定有限代表场景及可实现的隔离方法，不能用替身快照冒充真实换代 |
| C2 READY 与准入 | 原 guard 发送和 manager 独立接受已有证据；登记/notify 不冒充准入 | `worker-terminal.cjs:summary()` 与 `worker-terminal-review.cjs` schema 强制 admitted=false；重复测试不可能得到 admitted=true。准入主体、判定时点及与运行权限的关系仍需单独设计评审，不能删 literal/翻布尔值消除门禁 |
| C3/C4 终止、组空与外部退出 | 正向 E2 与外部闭合已有证据；缺失目标只读冻结为 lab 证据 | 真实组合丢 ACK、身份改变后拒绝补停、失败收尾的证据不完整；已有单场景 <51s 不证明最坏失败都能成功收尾。超时/未知必须有界返回未核实，不要求改常量或强停未知对象 |
| C5 owner 失效、撤权、T | 真实死亡/撤权/T 后拒绝、原 job 结束、无重放/新许可、原 T 不变已有证据 | T 后场景原事件是 stop，`originalExpiryTerminationVerified=false`。**不把存活至 T 或必须由 T 触发终止追加成门槛**；N2 不承诺该行为，无须为标签再跑一次 |
| C6 正常 EV-02 | 同 Worker/jobId/归档锁/权限/T、同端口、释放前作业仍运行、旧新 MCP 区分、归档计数 x 均已有真实证据 | 这是 MCP 子进程替换，`controllerUnitReplaced=false`，不证明 controller unit 替换、普通服务重启接管或生产入口维护接线 |
| C6 拒绝路径 | 写撤权、配置截止篡改、原锁同内容换 inode 的真实安全断言成立 | P1–P10 不能由一条正向路径推导出全部负向覆盖。角色代次变化、未知端口占用、busy/closing、服务排空失败等只有部分本机证据；应复用而非重造现有矩阵，并评审哪些必须补真实组合证据 |
| 截止篡改 E2 | 原 scope 改变拒绝终止，E2 unverified；随后仅结束执行器自己创建且核实身份的 owner，独立观察原角色退出 | **正确的安全拒绝，不是待“修绿”的清理缺陷**；仍为资源清理未核实事实。不能恢复配置、重建许可、另发 stop 或用独立退出补成功。接受该负向断言不等于接受完整 Native |
| retained / failed / generation-confusion | 当前真实 runner 明确排除；只读 absent 用例不构造这些状态 | 现有隔离方法不支持，不宣称一般性“物理不可能”。若作为必要准入场景，必须先证明方案不违背 collect、UUID、原 T/51s、动作配额与不补停约束；不可行则记录未覆盖，不能默认授权移除 collect/reset-failed/同名重提 |
| 独立验收与发布 | C1–C4 19/19 与 C5/C6 闭合131/131的 scope 已明确 | 未形成覆盖全部必要语义的独立验收结论；最新串行发布仍 1988/1991、RESULT: FAIL。dirty src 仍按原审计规则阻塞；不能以提交或忽略审计替代验收 |

## 3. 已有入口与正式产品之间的差距

`scripts/lb → bridge → server → resolveWorkerBackend()` 的显式 local-only opt-in 已存在，默认仍是普通 Jobs；它使用 `attachPrototypeBackend()` 连接 Worker 原型。`createNativeProduct().start()` 返回原 owner 持有的 session，含 `status/handoff/stop`，**并非 Jobs-compatible backend**，不能直接注入 `createApp(commandBackend)`。

`lb maintenance` 目前是维护盘点；服务侧 `maintenanceHandoff()` 是 quiesce/detach。它们不等于 owner session 的 MCP 子进程替换。已有 owner API 诊断闭环，不代表用户已有正式本地控制入口。D2 的 owner 生命周期/维护接线仍缺；D3 两条隧道与原生组合未验收；D4 已有阶段 C 网页原型成果，但历史 F5 的交接前 MCP 身份、交接后释放前 running 两项快照仍缺，不能用本次原生报告回填。D5/ROLLOUT/P3 不提前。

本批仅纠正 `rollout-design-review.cjs` 的 GATES/现状说明和 `entry-wiring-readiness-check.cjs` 的 gaps 文案；全部 blocking、判定函数、决策字段、false schema 和生产实现保持原样。阶段 D 路线中“刷新过期 AUTO-RESULT”已完成，不再重复排程；报告仍 FAIL 才是当前问题。

## 4. 唯一待裁定：短期交付边界与开发顺序

**推荐方案 1**，因为既定近期目标优先实际产品功能，继续重复正向验收不能解决入口缺口。但这需要对当前 ROLLOUT 实施冻结作出一个**明确且受限的开发范围例外**；不是宣布 Native 完成。以下三项是本次新路线，编号与历史 N4 选择无关；本报告不代用户选择。

| 方案 | 具体下一批与验收交付 | 范围、风险与需授权事项 |
|---|---|---|
| **1. 受限本地维护功能优先（推荐）** | `M-P2-LOCAL-OWNER-MAINTENANCE-01`：把已有原 owner session 的只读状态、显式 MCP 子进程替换、终止与失败诊断接到受限本地控制入口；只接受同一原 owner/授权/原 T，调用后重新初始化并按原 jobId 查询；集中验证正常接续、拒绝、原作业处置与关闭 | **需明确允许在 Native 未完成时进行 D2 本地部分的代码开发及本机替身验证**。复用现有私有 owner/传输与鉴权模式；设计若需新接口先在批次内明确权限，不能把现有测试 IPC 直接当生产入口。不开远程 MCP 维护工具，不扩大公开面，不自动启动/接管未知 Worker，不把 native session 直接冒充 Jobs backend。新增代码扩大本地控制面，仍须失败冻结和针对性测试；成果仅是受限本地功能，不获原生生产/发布资格 |
| **2. 完整原生准入优先** | `M-P2-NATIVE-ADMISSION-DESIGN-01`：基于上表确定有限的身份/失败代表场景、C2 准入主体与判定时点、原生 session 与入口的边界；对每个真实负向场景列出命令、隔离对象、51s 截止、配额、冻结与回退后再单独申请执行 | 保持 D2 实施冻结；先完成准入/异常方案，不新增通用验证工具，不重复已有正向实机；未覆盖 retained/failed 等不被默认豁免。收益是优先降低原生准入不确定性，代价是用户可用维护入口延后；如方案无法满足既有硬边界，仍须如实保留未完成。**选择本项不自动授权任何新的真实异常写入或翻转 admitted** |
| **3. 保持当前冻结** | 保留成果、证据与文档，不进入新的 Worker 实施批次 | 无新增运行风险，也不会完成本地维护产品或 Native 准入；若另有优先功能需另行指定。不是默认选择或通过结论 |

三项共同不授权 commit/push、业务 unit 启停、真实硬件/新真实 unit 场景、公网/隧道、长期配置/定时任务、allowStop、时间常量或准入字段变更。真实运行须按 AGENTS.md §4 点名范围另行授权；完整 C3-B、无 collect/固定名、51s 放宽等既有否决保持。方案 1 的例外在用户明确选择前不执行，GATES 也不自动改为 cleared。

**裁定已收到**：用户明确选择“选项 1 本地维护功能优先，批准局部开发例外”。允许 D2 受限本地入口的代码与本机替身验证；不包含新的真实异常 unit 写入或全面解除 ROLLOUT。后续任务以当前 `PROJECT_PLAN.md` 为准，不再重复询问同一局部开发授权。

## 5. 原生准入判定与最小异常验收范围（2026-11-29）

### 判定责任、时点与证据

| 判定 | 负责组件与时点 | 必须核实的证据 | 核验失败时的行为 |
|---|---|---|---|
| 独立前台可开放 MCP 会话 | 原 owner 的 `createNativeProduct()` 在原 E2 已待命后，把只读核验接进 `startLocalProductSession()` 的初次 controller `open` 之前。完成现有 `verifiedOpen()` 后才交付维护描述文件 | 原登记与启动授权交接记录、原 owner / 工作区 / 授权指纹 / 绝对 T、三个原代次的 manager 与内核证据。Worker/controller 为 `active/running`，guard 为 `activating/start`，`Type=notify`、`NotifyAccess=main`、`ActiveEnterTimestampMonotonic=0`。核验依次复用 `driver.verifyActivation()`，guard 显式用 `phase=standby`，用同一个既有开会话预算约束整个检查。开放后沿用现有 MCP 身份、父进程、端口与归档检查 | 拒绝开放或继续交付，投影固定失败阶段及代码。沿用原宿主关闭路径及原 E2 权限复核。身份、授权或时间已无法核实的对象保持未核实。首次开放和交接后身份分别由各自的现有流程核验 |
| C2 的终止 READY 与原 stop 动作门禁 | 原 E2 owner 接收一次终止事件并完成 claim/lease 发布后，原 guard 发 READY，随后由 `driver.verifyActivation()` 独立采样 manager，再由原 E2 核对动作目标 | 原 event、claim/lease、原 guard 的 PID/start time/boot ID、InvocationID、cgroup 和两次一致的 manager 快照。原 guard 为 `active/running`，激活时间大于零且在原单调时钟边界内。controller/worker 的 stop 分别在各自动作点重查身份与配额 | READY 证据缺失时对角色发出零次 stop。动作回复丢失或超时后保留原 claim/lease 和已知事实，结果为未核实。已提交的 stop 槽不重置 |
| 产品验收及正式入口授权 | 独立复核者在场景结束后交叉核对原始材料，项目 owner 在 C1–C6 所需证据和独立复核齐备后单独裁定。正式入口与发布继续走各自门禁 | 启动布局、原 guard 的 READY 证据、原进程与组的退出证明、C5/C6 守恒、必要异常、证据等级和配额。已有只读 verifier 负责复算事实。运行报告和 `worker-terminal-review.cjs` 的状态对象保持原 schema | 缺一项必要证据即保留阻塞，记录具体缺口。现有 `admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false` 继续有效 |

已通过的独立前台报告中，开放时 guard 为 `activating/start`，终止结果记录了 `readyObserved=true`，关闭回执确认释放及三角色退出。首次开放核验已接入原生会话，在 controller 首次开放前观察原三角色的代次、归组和 manager 状态，再读取完整的原命令授权。manager 查询与开放请求之间仍有时间间隔，`verifiedOpen()` 继续负责交付前复核。E2 每次动作按当前原身份核验。§1.29 的隔离实机已验证新增核验的正向开放路径，失配拒绝仍以替身测试为证据。

### 最小矩阵和取证方法

| 场景 | 最小做法和等级 | 判据及准入处理 |
|---|---|---|
| 首次开放前的身份、调用者和组 | 必做。本机替身以现有原生工厂和 `worker-systemd` fixture 覆盖：登记完成后 controller 的 InvocationID 变化、调用者/原 owner 失配、角色入组不符或 guard 阶段不符。每次只引入一个改变。沿用已取得的实机正向原身份和组证据 | controller 未收到 `open`，维护描述文件未发布，原不匹配对象没有 stop 或接管。必须有归因明确的拒绝。实际同名换代的并发实机分支仍未覆盖 |
| READY 未被接受 | 必做拒绝断言，沿用 `native READY packet without manager acceptance never permits a stop` 本机用例和已实机复核的正常 READY。需要补充时仅在已有 fixture 中缺失 manager 确认 | 终止失败、零角色 stop、原 claim/lease 保留。前台状态或 guard 通知回调只作为各自阶段的证据 |
| 原 controller 已提交但 ACK 丢失 | 2026-11-29 隔离实机负向验收通过。使用 `runOwnerForeground()` 的管理器注入点，保留真实 `show`、内核读和原 controller 的真实 stop。stop 命令返回 0 后，才向 E2 模拟回复丢失。维护 CLI 只提交一次请求 | controller 动作一次，Worker 和 guard 的 manager stop 为零。E2 保留 `unknown` 和原 claim/lease，原请求可查询未核实的保存回执。41.805 秒内独立核实 PID/控制组回收。证据等级为真实产品组合、受控丢 ACK |
| 残留组及有界收尾 | 必做安全断言，复用现有 `native residual group cannot retire a controller or stop the worker` 和 v1/v2 递归组、权限错误、本机时钟用例。让原 controller main PID 消失而原组或子组仍非空，观测到原轮询截止。实机候选仅接受原策略下自然观察到的残留 | 不 retire controller，不向 Worker 发 stop，不写已核实关闭。到截止时返回未核实并保存原阶段与身份。实机无法稳定复现持久残留时保留缺口，异步清理的中间态按其实际持续时间记录 |
| 真实同名换代、retained/failed | 同名负向拒绝有本机证据。实机读到原代次自然 retained 或 failed 时才记录。以 `systemctl --user show <原 UUID unit>` 两次只读快照配合原 PID 身份、原组及子组核对。当前 UUID 单次提交、`--collect`、`Restart=no` 和 `KillMode=control-group` 下缺少安全且可重复的实机构造 | 同名新代次不停止、不接管。retained/failed 只在原进程退出且递归组空后确认资源闭合。未采到的终态与真实换代竞争保留为未覆盖，进入完整准入前须有证据或明确范围裁定 |

时间与回退按两个原始时钟边界执行。启动从原采样起受 45 秒和 T 约束，启动期 abort 还受其原 51 秒硬上限。E2 的 51 秒从原 owner 首次接受事件起计，执行取 `min(事件接受+51s, T+60s, 事件接受+60s)`，观察还受原独立预算及 `T+70s` 限制。墙钟与单调时钟取更早到达者。真实故障候选另以首个操作前采样的 51 秒作为整轮外层上限。检查剩余预算，无法在上限内完成原动作和观察时结束该场景。截止时任何残留均登记为未核实，后续只有只读观察。从原进程身份和已登记的 unit/cgroup 追踪残留，原权限有效时只走现有单次清理路径。保留 UUID 和 `--collect`，原启动期与 E2 权限严格交接。无同名重提、强停、重置失败状态、续期或跨窗口补发。

设计批次的只读复核得到 C1–C4 正向 **19/19**、单 unit absent-target **20/20**。C5/C6 两份原报告的 SHA-256 与先前独立 **131/131** 记录一致。继续沿用已有撤权、owner 死亡、到期后拒绝、原作业守恒和截止篡改证据。截止篡改的原 E2 保留 `unverified`。前台正常启停报告为 `/home/cat/.local/share/localbridge-test/tmp/.lb-ns-ReNoBo/report.json`，受控丢 ACK 报告为 `/home/cat/.local/share/localbridge-test/tmp/.lb-ns-Wr50Sj/report.json`。

### 分级证据裁定（2026-11-29）

用户选择方案 2。真实同名换代、持久残留和 `retained/failed` 可依据替身测试与实机产品组合证据进入独立审查。每项审查保留证据来源、可支持的断言及未覆盖的实机现象。

| 分支 | 本机替身所验证的行为 | 实机组合证据及未覆盖项 |
|---|---|---|
| 同名换代 | 首次开放前发现 controller 的 InvocationID 变化时拒绝开放。终止时遇到 controller 换代维持未核实且零次 stop。单独的 Worker 换代用例确认不对该 Worker 发出 stop | 实机报告记录原 UUID、InvocationID、PID 和控制组的归属，动作仅面向原 controller。**真实同名换代及并发窗口未覆盖** |
| 持久残留 | 替身保留原 controller 控制组或子组中的成员时，E2 不核实 controller 退出，保留 lease，且不向 Worker 发出 stop。driver 单测核对递归控制组 | 正常关闭与丢 ACK 报告均记录原组最终消失。丢 ACK 后 E2 仍为 `unknown`。**持续到轮询截止的真实残留未覆盖** |
| `retained/failed` | v1/v2 替身覆盖 `loaded/failed`，核实原进程与递归组均已清空后才确认资源闭合。查询不提交 stop | 当前两个前台实机报告均观察到 `not-found`。**真实 retained/failed 终态未覆盖** |

独立审查按 C1–C6 逐项比对源码、原报告、独立 PID/cgroup 观察及替身断言，记录证据等级、适用范围和仍阻塞的条目。丢 ACK 及截止篡改的原 E2 结果按原记录保留。此次裁定允许上述证据进入审查。产品准入、正式入口及新增真实操作各自保留既有授权边界。

## 6. C1–C6 独立审查意见（2026-11-29）

审查依据为 [产品契约 §8](WORKER_PRODUCT_CONTRACT.md#8-验收矩阵)、历史 N2/N3/N5 和 §5 的方案 2 裁定。复跑已有只读复核器，三角色实机正向证据 **19/19 verified**，单 unit 缺失目标 **20/20 verified（lab）**。直接复核正常前台及丢 ACK 两份报告、丢 ACK 的原动作账本和 claim/lease/terminal 记录。两份 C5/C6 原报告的 SHA-256 均与此前 **131/131** 独立记录一致。该记录覆盖 8 套、24 个 unit 的资源闭合、作业和配额。以下替身结论采用已有测试，§1.30 的定向回归为 **10/10**。

| 项目 | 审查结论 | 覆盖边界及剩余条件 |
|---|---|---|
| C1 三角色身份和归属 | **实机正向成立，拒绝行为有本机证据。** 三角色登记与现场 UUID、InvocationID、PID、控制组一致。最新前台通过原生开放前检查。替身验证同名代次变化、调用者组重叠、角色归组错误会拒绝开放或对失配角色拒绝 stop。源码入口为 `verifyNativeProductStandby()` 和原生 driver 的身份复核 | 真实同名换代的并发行为未覆盖。原生动作仍逐次复核当前身份，manager 命令不提供按 InvocationID 原子停止 |
| C2 READY 与准入 | **终止阶段的 READY 技术证据成立，产品准入待裁定。** 原 guard 在前台开放时仍为 `activating/start`，E2 发起后由 manager 确认 `active/running`。原结果记录 `readyObserved=true`。本机 READY 未被接受时角色 stop 为零 | 该证据支持原 E2 的动作门禁。产品准入与正式入口由项目 owner 裁定，运行报告保留 `admitted=false` |
| C3 终止链与组空 | **正常收尾成立，异常冻结有分级证据。** 正常前台记录核实并释放，三个 unit 已回收，原组不存在。丢 ACK 实机报告记录原 E2 `unknown`，外部观察独立确认退出。替身在原 controller 组非空时保留 lease，拒绝宣布退出和向 Worker 发 stop，v1/v2 测试覆盖组空及回收分支 | 真实残留持续至轮询截止和真实 `retained/failed` 未覆盖。现有实机报告观察到 `not-found` |
| C4 原生动作后的退出证明 | **正向和受控丢 ACK 均有实机证据。** 正向独立复核将动作记录与原 PID/cgroup 退出配对。负向实际提交一次原 controller，命令返回成功后在 owner 侧模拟丢回复。Worker/guard 的 manager stop 为零。原 claim/lease 保留，原请求可查未核实回执。41.805 秒内独立观察到原资源回收 | 模拟发生在成功返回之后，证据范围为受控丢 ACK。物理退出观察与原 E2 未核实回执分别保存 |
| C5 owner 失效和共同截止 | **指定拒绝场景成立。** 实机原报告与原始闭合记录支持 owner 死亡、撤权和 T 后拒绝。续跑保留共同 T、无新 permit、原作业结束且无重放。首轮汇总保持 `unverified` | 续跑观察到的原终止原因为 `stop`，`originalExpiryTerminationVerified=false`。已裁定范围关注 T 后拒绝和原权限守恒，原进程是否一直存活到 T 保留为未证实 |
| C6 显式维护交接 | **正常接续和三项漂移拒绝成立。** 正常维护回执、作业及归档记录支持原 Worker、jobId、原授权、T 和归档锁守恒，MCP 子进程替换后读取原结果且无重放。`controllerUnitReplaced=false`。写撤权、截止篡改、归档锁替换均拒绝。截止篡改保留 `scopeFailurePreserved=true`、`terminalCleanupVerified=false` | C6 负向拒绝与原 E2 关闭分开判定。截止篡改后的观察只证明原资源随后退出；原 E2 仍未核实。普通服务重启和客户端接线另有验收范围 |

**提交项目 owner 的意见。** 以上逐项结论可以作为受限原生能力的验收依据。建议按现有产品承诺接受已证实的安全断言，并在适用范围内保留三个未观察到的真实状态和两处原 E2 未核实。项目 owner 可裁定将这份分级矩阵作为受限范围的验收依据，或继续保留整体 Native 阻塞并明确哪项剩余实机证据仍属必要条件。决定写入计划前，`M-P2-NATIVE-01` 仍待裁定。批准受限验收和批准 C2 产品准入、普通入口接线、部署或发布分别办理。
