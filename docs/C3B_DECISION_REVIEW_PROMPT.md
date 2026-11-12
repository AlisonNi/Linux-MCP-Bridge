# C3-B 三选项决策评审：给 ChatGPT 的提示词与事实附录

> **决策状态（2026-11-10 第十批补记）**：本文件是第九批时点为征求外部意见而写的评审材料，**第 2 节提示词正文保持原样**以便复核。用户已于 2026-11-10 就三个选项作出决定：三项已全部否决（不放宽 51 秒绝对上限、不修改生产时间常量、不开启 `allowStop=true`），即选择 A「转 M-P2-ROLLOUT-01 设计评审」。M-P2-ROLLOUT-01 设计评审已完成，结论见 `PROJECT_PLAN.md` 第十批节；完整 C3-B 窗口仍未授权、未执行，`deploymentReady=false`。第 2、3 节中「未推进 / 待决策 / 待评审建议」等表述均为该历史时点快照。
>
> **2026-11-12 补记（N4 方向性裁定与编号差异）**：本节的「A」是 C3-B 三选项评审中「三个都否、转 `M-P2-ROLLOUT-01` 设计评审」，与 `M-P2-NATIVE-ARCH-01` 的 A/B/C 长期架构方向、以及 `PROJECT_PLAN.md` 重评专章的 `N4-A..D` 选项**不是同一组编号**，不得互相替代解释。用户于 2026-11-12 明确「N4 决策沿用既有结论：A+C、拒绝 B」，`N4-D` 仅作当前临时冻结执行状态、不覆盖方向性决策；8 条硬约束（51 秒绝对窗口、生产时间常量、`allowStop`、固定名 unit、完整 C3-B、lab 等价验收、`deploymentReady=false` 等）不变。此前的明确选择及理由、以及本地决策记录与 N4 选项定义的完整差异清单，见 `PROJECT_PLAN.md` 的 `### N8 N4 方向性裁定与本地记录差异（2026-11-12）`。本文件第 2 节提示词正文继续保持原样。

> **2026-11-12 独立复核纠偏**：第 2/3 节及此前“六条硬冲突”为历史材料，不能继续作为当前可行性证明。当前源码 `stopTerminal()` 使用原 execution/permit 独立授权，不依赖普通 `stop()` 的 `allowStop`；实验 owner→controller→MCP 子进程→服务侧排空的编排已存在；60/70 秒是清理/观察上限，登记 ≤15 秒位于启动 ≤45 秒内，不能相加为必耗时。当前阻塞是完整 C3-B 禁止、submitter 未使用 `--collect`、51 秒内最坏失败收尾尚未证明，以及真实产品组合证据/操作授权缺失。历史正文不改写；当前决定见 `PROJECT_PLAN.md` 的 `M-P2-REVIEW-REPAIR-01` 专章，`--assess` v2 只读输出分开列出实现事实、硬约束、工程缺口和授权条件。8 条硬约束与 C/D 层证据规则不变。

## 1. 使用方式

- 仓库：`AlisonNi/Linux-Bridge-RK3588`
- 分支：`codex/tailscale-funnel-readiness`（不是 `main`；GitHub 插件如支持指定分支，请填这个分支）
- 把下面第 2 节整段复制到已连接 GitHub 插件的 ChatGPT 对话中；也可以直接让插件读取本文件。
- 第 3 节是供核对的事实附录，提示词里已引用，不需要单独复制。

## 2. 提示词（复制以下全部）

````
你是 systemd user unit 与 Node.js 可靠性方向的独立技术评审。请用简体中文回答。

【背景】
仓库 AlisonNi/Linux-Bridge-RK3588（分支 codex/tailscale-funnel-readiness）是一个本地 MCP 桥项目，用 systemd user unit 管理 worker 生命周期。当前在推进 C3-B 验收：一次性、有绝对时间上限的真实 unit 维护窗口，用来验证完整的 createNativeProduct 三角色（worker / controller / guard）产品组合。项目当前状态是 deploymentReady=false，父里程碑 M-P2-NATIVE-01 未完成，M-P2-ROLLOUT-01 与 P3 未推进。

【请先阅读这些文件，再下结论】
1. PROJECT_PLAN.md 顶部：当前状态、上一批 M-P2-REAL-04 交接节，以及各批「边界与未完成」。
2. docs/DUAL_AGENT_REVIEW_2026-10-15.md 第 448-460 行：51 秒预算草案（1+6+15+15+6+3+5）、C3-B 候选执行/回退清单、必须单独授权的要求。
3. scripts/c3b-window-plan.cjs：assessC3BWindow() 的 6 条硬冲突，以及 --plan / --check / --assess 的语义（默认零副作用、executionAuthorized=false）。
4. 生产约束源码：src/worker-instances.cjs、src/worker-submission.cjs、src/worker-native-control.cjs、src/worker-native-product-scope.cjs、src/worker-systemd.cjs、src/worker-product-controller.cjs、src/worker-product.cjs。重点看固定 unit 名、allowStop、O_EXCL 一次性状态、私有 loopback MCP 子进程，以及 cleanupMs=60s / observationMs=70s / guard RuntimeMaxSec=60s / startup 45s + registration 15s。
5. 已完成的隔离验收脚本与测试：scripts/real-unit-check.cjs、real-unit-pair-check.cjs、real-unit-matrix-check.cjs、real-unit-triple-check.cjs，以及 test/ 下对应测试。

【已确认的硬冲突摘要】
- fixed-unit-names：产品硬编码 localbridge-<role>-v2-<id>.service 且无 --collect，validatePlan 会拒绝 UUID 名。
- allow-stop：stopTerminal 需要 allowStop=true 加 execution/permit；丢失 ACK 会永久消耗该 generation。
- one-shot-state：O_EXCL 的 manifest/outcome/entered/lease 写入不可重写或重放。
- private-mcp-child：产品会 fork 私有 loopback MCP 子进程并开端口。
- budget-overrun：60/70 秒内部预算与 45+15 秒启动注册链都超过 51 秒绝对窗口。
- authorization-scope：单独授权必须写明命令、隔离范围、绝对窗口、失败冻结与回退；一句「继续」不能放宽窗口或改生产常量。

【已完成的替代验收，不要当作失败】
M-P2-REAL-01 单 unit 真实 READY 通知；M-P2-REAL-02 双真实 transient unit 协同 9/9；M-P2-REAL-03 五场景隔离停止矩阵与期限撤权；M-P2-REAL-04 三个 UUID transient unit 真实身份验收，最终 exit0 / 9/9（worker/controller/guard 三个 MainPID、三个独立不嵌套的 InvocationID/ControlGroup、guard 由自身 MainPID 发送固定 READY=1、三个 cgroup 组空、socketRemoved=true、cleanupVerified=true），相关四套回归 36/36。这些都在「不改生产 src、不装持久 unit、不开公网/linger」的边界内完成。全量 npm test 的少数红项是并发时序与本机批量删除保护造成的环境噪音，串行复核通过，不是代码缺陷。

【需要你决策的三个选项】
① 是否放宽 51 秒绝对上限，以覆盖 60-70 秒内部预算（若选是，是否接受助手建议的单次 120 秒硬上限）。
② 是否允许在本次一次性窗口内使用固定名 unit、无 --collect、allowStop=true，并配套 digest 校验的显式回收步骤与回退清单。
③ 是否允许修改生产代码里的时间常量（这属于架构变更，需要单独评审）。

【输出要求】
1. 先给结论：明确写出你推荐的一组选择，形如「①是/否 ②是/否 ③是/否」，不要只列利弊而不做决定。
2. 逐项分析三个选项：收益、风险、可逆性、对既有安全边界（owner 绑定、cgroup 核验、失败冻结、私有证据权限）的影响；用表格呈现。
3. 给出分支推荐：如果「必须完成完整 C3-B 产品组合验收」和「并非现在必须」两种目标下推荐不同，请分别写明；后者请评估转向 M-P2-ROLLOUT-01 设计评审是否合理。
4. 若你推荐执行完整窗口，列出必须写进单独授权书的条目：具体命令、隔离范围、绝对时间上限、失败冻结条件、回退清单、退出后核验项；并说明 120 秒是否足够、依据是什么。
5. 明确指出哪些动作不能仅凭「同意/继续」授权（放宽绝对窗口、修改生产时间常量、触碰生产 unit），以及为什么。
6. 区分「代码缺陷」与「产品/架构决策」，并判断当前阻塞属于哪一类。
7. 不要建议绕过 ACK 门禁、跳过 owner 绑定或 cgroup 核验、安装持久 unit、开启公网或 linger、提交未授权的 Git 操作。
8. 如果仓库信息不足以支持某个判断，请明确指出还需补充什么证据，不要猜测。

【回答格式】
中文。顺序：结论 → 逐项分析表 → 分支推荐 → 执行前置条件（若适用）→ 风险与仍未决项。保持简洁但给出理由。
````

## 3. 事实附录（供核对）

### 3.1 关键文件索引

| 主题 | 文件 |
| --- | --- |
| 当前状态与批次交接 | `PROJECT_PLAN.md` 顶部、第九批节 |
| 51 秒预算与 C3-B 清单 | `docs/DUAL_AGENT_REVIEW_2026-10-15.md:448-460` |
| 51 秒窗口方案 / 前置核验 / 证据复核 / 冲突评估 | `scripts/c3b-window-plan.cjs`（`--plan` / `--check` / `--verify` / `--assess`） |
| 产品组合入口 | `src/worker-native-product.cjs`、`src/worker-native-product-scope.cjs`、`src/worker-native-role.cjs` |
| 固定 unit 名与提交链 | `src/worker-instances.cjs`、`src/worker-submission.cjs`、`src/worker-native-control.cjs` |
| 停止与 allowStop | `src/worker-systemd.cjs` |
| 私有 MCP 子进程 | `src/worker-product-controller.cjs`、`src/worker-product.cjs` |
| 隔离验收脚本 | `scripts/real-unit-check.cjs`、`real-unit-pair-check.cjs`、`real-unit-matrix-check.cjs`、`real-unit-triple-check.cjs` |

`node scripts/c3b-window-plan.cjs --assess` 是只读的，会输出结构化 JSON（含 6 条冲突的源码行号与 `decisionsRequired`），可作为独立复核依据。

### 3.2 六条冲突的源码出处

| id | 出处 | 影响 |
| --- | --- | --- |
| fixed-unit-names | `src/worker-instances.cjs:32,144`；`src/worker-submission.cjs:116,130-131`；`src/worker-native-control.cjs:49,76-77` | 硬编码 `localbridge-<role>-v2-<id>.service`、无 `--collect`，UUID 名被拒绝 |
| allow-stop | `src/worker-systemd.cjs:56,313-336,340` | 需 `allowStop=true` 与 execution/permit，丢 ACK 会永久消耗 generation |
| one-shot-state | `src/worker-native-product-scope.cjs:47`；`src/worker-submission.cjs:22-29`；`src/worker-native-control.cjs:24-30` | O_EXCL 写入不可重写或重放 |
| private-mcp-child | `src/worker-product-controller.cjs:56`；`src/worker-product.cjs:50-59` | fork 私有 loopback MCP 子进程并开端口 |
| budget-overrun | `src/worker-native-product-scope.cjs:14,26`；`src/worker-native-control.cjs:54-58`；`src/worker-native-startup.cjs:48,129-131` | 60/70 秒与 45+15 秒超出 51 秒窗口 |
| authorization-scope | `docs/DUAL_AGENT_REVIEW_2026-10-15.md:450,454-460`；`PROJECT_PLAN.md` 第八批末 | 单独授权须写明命令、隔离、绝对窗口、失败冻结、回退 |

### 3.3 不变项与已完成边界

- 不变项：production `src`、`localbridge.service`、`localbridge-tailscaled.service`、公网访问、`linger`、`deploymentReady`。
- 未运行 `scripts/lb start|stop|restart|panic`；未写 `~/.config/systemd/user/localbridge.service`；未安装持久 unit。本文件随首次提交 `f3498f9` 上传；此后第十批改动未提交，结论见 `PROJECT_PLAN.md` 第十批节。
- 待执行：完整 C3-B 三角色产品组合、同 worker/原 jobId 一次执行、单次原 lease unlock、产品语义停止矩阵。
- 助手此前给出的两个候选方向：A「三个都否，转 M-P2-ROLLOUT-01 设计评审」；B「①是 ②是 ③否，按 120 秒单次窗口执行，附严格回退单」。这两点当时是待评审的建议；用户已选择 A，见本文件顶部「决策状态」。
