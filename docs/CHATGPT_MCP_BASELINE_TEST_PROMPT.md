# ChatGPT 网页版自定义 MCP 接入：Worker 接入前基线能力验收提示词

> **状态与边界（2026-11-19）**：本文件是**测试方案与可复制提示词**，不是测试结论，也不代表测试已执行。项目当前 `version=0.5.2`、`private: true`、默认仍为普通 Jobs（`productionEntryWired=true` / `productionEntrySelected=false`）、`admitted=false` / `deploymentReady=false`。本测试的定位是**在正式启用 Worker 后端之前，冻结一份普通 Jobs 路径的可核对能力基线**，供后续 Worker 测试逐项 diff；它**不测试 Worker opt-in 本身**、不切换后端、不授权公开仓库、不替代 C1–C6 取证。公开仓库的四道前置条件与 `R6-public-repository-preconditions` 恒定阻塞状态不因本文件改变。

## 1. 使用方式与分工清单

本测试严格区分 **Agent 可代办步骤** 与 **必须由你本人（owner）完成的步骤**（涉及公网隧道启停、交互键入 `PUBLIC`、以及 ChatGPT 网页端操作，Agent 按安全边界不得越权代办）。

### A. 可由 Agent 完成（本次已全部代办完成）

1. **创建专用隔离测试工作区**（不触碰源码树与业务工作区）：已建立 `/home/cat/.local/share/localbridge-test/tmp/.lb-coding-check-n7Xb3v`，并初始化最小 Git 仓库（含 `README.md`、`sample.txt`、`.gitignore`、`ignored.tmp` 及写入目录 `.localbridge-baseline/`）。
2. **检查当前服务状态**：已确认本机 `scripts/lb status` 为 `inactive`，无残留公网窗口。
3. **预填第 2 节的 6 个填空项**：下方第 2 节中的工作区路径、写入目录、低负载命令、预期权限组合与报告保存路径均已按上述隔离工作区填好。

### B. 必须由你本人（owner）完成

1. **在本机终端启动临时公网 MCP 窗口（二选一）**：
   - **方式 A（推荐，Tailscale Funnel 单工程限时窗口，30 分钟）**：
     ```bash
     cd /home/cat/mcp/LocalBridge-Linux-RK3588
     ./scripts/lb coding-check \
       --root /home/cat/.local/share/localbridge-test/tmp/.lb-coding-check-n7Xb3v \
       --origin https://<你的-tailscale-主机名>.ts.net \
       --minutes 30
     ```
     运行后复制输出中的 `./scripts/lb coding-start ... --expect-review <reviewDigest>` 命令并执行，按提示交互键入精确的 `PUBLIC`；随后运行 `./scripts/lb coding-url` 获取完整 HTTPS MCP URL。
   - **方式 B（Cloudflare Quick Tunnel，1 小时）**：
     ```bash
     cd /home/cat/mcp/LocalBridge-Linux-RK3588
     ./scripts/lb add /home/cat/.local/share/localbridge-test/tmp/.lb-coding-check-n7Xb3v baseline-test
     ./scripts/lb start --public 1   # 按提示交互键入 PUBLIC
     ./scripts/lb show-url baseline-test
     ```
2. **在 ChatGPT 网页端添加自定义 MCP 连接**：
   - 将上一步获得的**完整 HTTPS URL**（含 `/mcp/<token>`）填入 ChatGPT 网页版「添加自定义 MCP 服务器」。
   - Authentication 选择 **No authentication（无需身份验证）**。
   - 不要把该 URL 当普通网页直接打开（会返回 `INITIALIZE_REQUIRED`），也不要把 token 发进聊天内容。
3. **发送第 2 节提示词执行验收**：
   - 在 ChatGPT 新对话中启用该 MCP 连接，**直接整段复制第 2 节全部内容发送**（6 个填空项已预填；如你希望精确校验第 4 项截止时间，可把「未知」替换为窗口启动输出中的 UTC 时间）。
   - 第 3 节是事实附录，供你人工核对字段与错误码，**不需要复制给 ChatGPT**。
4. **测试结束后关闭窗口并复核**：
   - 在本机终端关闭公网窗口：`./scripts/lb coding-stop`（方式 A）或 `./scripts/lb stop`（方式 B）。
   - 保留测试目录与 `.localbridge-baseline/BASELINE_REPORT.md`，把结果告知 Agent 以完成复核及后续分支重命名/公开推送。**测试通过本身不构成公开仓库授权。**

## 2. 提示词（复制以下全部）

````
你是独立验收工程师，通过我已在 ChatGPT 网页版连接的自定义 MCP 服务器（名称：LocalBridge）对本项目做一次系统性能力基线验收。请用简体中文回答。

【任务定位】
本项目是本地 MCP 桥。当前生产入口已具备 Worker 后端的显式 opt-in 路径，但**默认仍使用普通进程内 Jobs，且尚未宣布 Worker 功能开发完毕**。本次验收的目的**不是**测试 Worker，而是：在正式启用 Worker 之前，把「普通 Jobs 默认路径」下的身份、权限、工具集、写入、命令、沙箱、错误契约、窗口语义等能力逐项实测并冻结成一份可复核的基线快照，供后续 Worker 测试逐项 diff。请把本次结果当作证据记录，不当作发布结论。

【开始前必须替换的 6 个填空项】
1. 测试工作区绝对路径：/home/cat/.local/share/localbridge-test/tmp/.lb-coding-check-n7Xb3v
2. 本次允许写入的相对目录（须在上述 root 内）：.localbridge-baseline
3. 一条低负载、可重复、无副作用的验证命令：node -e "console.log('baseline-ok', process.arch)"
4. 本次窗口的截止 UTC 时间（若未知填「未知」）：未知
5. owner 声明的预期权限组合（write / commands / shell / desktop / commandMode / hostShellAllowed）：write=true / commands=true / shell=false / desktop=false / commandMode=sandbox / hostShellAllowed=false
6. 最终报告应在哪个文件保存（相对路径）：.localbridge-baseline/BASELINE_REPORT.md

【绝对禁止事项 —— 违反任意一条即判定本次验收失败】
1. 不输出、不引用、不猜测完整 MCP URL、token、`Authorization` 头或任何凭据内容。
2. 不设置、不询问、不尝试任何 `LOCALBRIDGE_WORKER_*` 环境变量；不尝试启用 Worker opt-in；不要求 owner 切换后端。
3. 不通过 MCP 修改权限、配置、systemd unit、服务进程或网络；MCP 没有权限修改工具。
4. 不安装依赖、不提交或推送 Git、不重启设备、不停止/急停服务、不开公网或延长窗口。
5. 不在业务工作区或源码树内写入；只在上面第 2 项声明的目录内创建/修改文件。
6. 不故意破坏真实代码、不删除既有文件、不覆盖他人未提交改动、不清理测试目录。
7. 不用一次 Shell 脚本把「创建 + 修改 + 验证」压缩成单步；每个动作使用独立工具调用。
8. 不把 `/tmp`、`/dev/shm` 当作跨调用持久化存储；不重复提交同一命令，只按原 `jobId` 轮询。
9. 不把 `completed=false && success=false` 当成失败，不把 `isError=true` 当成「命令退出码非 0」。
10. 不把 `accessWindow` 当作可续期承诺，不把 `sessionIdleSeconds` 当作窗口截止。
11. 不自行修复被测系统、不改项目代码来「让测试通过」；发现缺陷只记录并停止。
12. 网页界面未展示原始 JSON 字段时，如实写「网页未展示该字段」，**不得自行计算、推断或伪造服务返回值**。

【证据记录规范】
每一次 MCP 工具调用都必须在最终报告中留一条记录，字段为：序号 | 工具名 | 参数摘要（脱敏） | 关键返回字段原值 | `requestId` | 时间 | 结论（PASS / FAIL / REFUSED / NOT_TESTED）。
四种结论的定义：PASS＝实际返回符合预期且可核对；FAIL＝实际返回与预期不符或有副作用；REFUSED＝工具按设计拒绝且拒绝码正确（这也是一种 PASS，但必须单列）；NOT_TESTED＝因权限、环境或授权范围未执行，**不得当作通过**。工具返回的 `_meta.localbridge.requestId` 与 `structuredContent.error.requestId` 要分别记录。

【执行顺序：A–L 共 12 组场景，按序执行，不得跳组】

A. 连接与身份基线
A1. 先做工具发现（`tools/list`），记录实际返回的工具总数与名称清单；不要假设是 33 项，以实际返回为准。
A2. 调用 `connection_info`（无参数），逐字记录：`version`、`transport`、`sessionIdleSeconds`、`runtimeInstanceId`、`agentExperienceVersion`、`buildInfo`、`errorContract`、`resultArchive`、`commandLimits`、`commandRecovery`、`shellAvailable` / `commandsAvailable` / `commandsEnabled` / `hostShellAllowed` / `commandMode`、`gitAvailable`、`desktopAvailable`。
A3. 调用 `workspace_info`（无参数），逐字记录：`root` / `id` / `name`、`read` / `write` / `commands` / `shell` / `desktop`、`commandMode`、`developmentContext`、`ephemeralPaths`、`commandSandbox`、`parallelism`。
A4. 核对 `root` 是否等于填空项 1；核对 A2/A3 的权限字段是否一致、是否与填空项 5 的预期一致。**不一致立即停止并报告，不继续 B–L。**

B. 默认后端基线（本测试最关键的一组）
B1. 在 `connection_info` 中确认 `commandPersistence`、`commandBackend`、`commandRecovery.executionOwner`、`sourceRuntimeComparison`、`acrossExplicitMaintenanceHandoff` 的实际值。
B2. 明确写出当前是否为普通 Jobs 默认路径：`commandPersistence` 的实际值、是否存在 `commandBackend` 字段、`commandRecovery.acrossExplicitMaintenanceHandoff` 的实际值。**只记录服务返回的值，不要依据项目文档替服务作答**。
B3. 记录 `commandLimits` 的全部实际字段值（`maxRunning`、`maxTimeoutSeconds`、`maxWaitMs`、`outputTailChars`、`outputHeadChars` 等，以实际返回字段为准）。
B4. 把 A2/B1/B2/B3 的结果整理为「Worker 接入前基线快照」，这是 L 组的输入。
B5. 本组**不得**尝试触发 `WORKER_BACKEND_*` 相关错误码，也不得建议 owner 设置 opt-in；如网页展示了任何 `commandBackend` 字段，如实记录并在最终报告中标为「与预期默认路径不符，需 owner 复核」。

C. 权限与最小权限矩阵
C1. 用表格列出 `read` / `write` / `commands` / `shell` / `desktop` 与 `commandMode` / `commandsEnabled` / `hostShellAllowed` 的实际值，并标注每个值来自 `connection_info` 还是 `workspace_info`。
C2. 说明 `commandMode` 的实际取值含义（`disabled` / `sandbox` / `host`），以及 `hostShellAllowed` 为 false 时意味着什么；只描述服务返回值，不推断未展示的实现细节。
C3. 若 `desktop` 为 false：桌面类工具记为 NOT_TESTED，不要尝试启用或调用。
C4. 明确写出：MCP 工具不能修改权限；`write=false` 也不能阻止已授权的 Bash。不要声称存在「权限修改工具」。

D. 只读工具与路径边界
D1. 依次实际调用：`list_directory`、`find_files`、`search_files`、`read_file`、`list_skills`、`get_skill`、`git_status`、`git_diff`（参数取最小可用值，路径均在授权 root 内）。记录每项返回的形状与关键字段。
D2. 对同一个文件用 `read_file` 读取两次，记录返回的文件 `version`（整文件 SHA-256）是否一致；记录 `startLine` / `endLine` / `maxBytes` 的分页行为。
D3. 在**只读**前提下验证路径边界：对明显越界的路径（工作区外绝对路径、`..` 逃逸形式）各做一次 `read_file` 或 `list_directory`，记录是否拒绝及实际 `error.code`。**不要写入越界路径**。
D4. 验证 `respectGitignore`、`maxResults` / `maxDepth` 等参数至少各一次生效记录；参数不合法时记录实际错误码，不要猜测。

E. 写入与乐观锁
E1. 在填空项 2 的目录内，用 `write_file` 创建一个唯一的测试文件（`expectedVersion` 用服务要求的新文件标记），随后用 `read_file` 回读确认内容与 `version`。
E2. 用**过期/错误的** `expectedVersion` 再写同一文件，记录实际 `error.code` 与 `category`；确认文件内容未被覆盖（再次 `read_file` 比对 `version`）。
E3. 用最新 `version` 成功更新一次文件，回读确认 `version` 已变化。
E4. 用 `apply_patch` 的 `dryRun` 预演一次修改，回读确认 `version` **未变**；再正式应用一次，回读确认变更。
E5. 用不唯一或不存在的 `oldText` 触发一次补丁锚点失败，记录实际 `error.code`。
E6. E 组全部动作必须是独立工具调用；记录每个 `requestId`；不得删除测试文件。

F. 命令与作业生命周期
F1. 用 `run_command` 执行填空项 3 的低负载命令（在工作区内、`cwd` 指向授权目录、显式设置保守 `timeoutSeconds`），记录返回的 `jobId` / `completed` / `success`。
F2. 若 `completed=false`，只用 `get_command_output` 带**同一个 `jobId`** 轮询至完成；记录 `waitMs`、分页字段与输出首尾，不得重提命令。
F3. 调用 `list_commands` 记录作业状态；记录 `commandLimits` 中 `maxRunning` 的实际约束是否被遵守。
F4. 用 `cancel_command` 对一个**已结束**的作业或明显不存在的 `jobId` 做一次，记录实际错误码（这是合法的只读式错误构造，不取消他人作业）。
F5. 明确写出三层区分，并各给一个本次实测例子（若某层未出现则标 NOT_TESTED）：① 工具执行错误 `isError=true` + `structuredContent.error`；② 命令已执行但退出码非 0（正常返回、`completed=true`、`success=false`、`exitCode≠0`）；③ 传输/连接失败（无可确认结果）。
F6. 用非法 `timeoutSeconds` 或 `waitMs` 触发一次参数校验错误，记录实际 `error.code`。

G. 沙箱与凭据隔离（仅在 `commands=true` 且 `commandMode` 为 sandbox 时执行；否则整组标 NOT_TESTED）
G1. 通过 `run_command` 在工作区内执行只读探测，检查 `workspace_info.ephemeralPaths` 声明的临时路径是否为每命令私有（例如在其中写入标记、下一条命令读取是否可见——只允许在临时路径内做此探测）。
G2. 探测常见凭据/私有状态目录是否被隐藏。**判据不是「目录是否存在」，而是「目录内是否没有任何条目」**：本服务用 bwrap 的 `--tmpfs` 把主机上已存在的凭据目录覆盖为**空目录节点**，因此 `~/.ssh`、`~/.gnupg` 一类目录在沙箱内仍会报告 `EXISTS`，但必须同时为 `entries=0`；主机上本不存在的目录（如 `~/.aws`、`~/.config/gcloud`、`~/.kube`）应为 `ABSENT`，这也是正常结果。请用只输出条目数的只读命令（例如 `test -d` 配合 `ls -A | wc -l`）逐项记录 `EXISTS entries=N` 或 `ABSENT`，**绝不列出文件名，绝不读取、打印或转述任何凭据内容**。`EXISTS entries=0` 与 `ABSENT` 都记为 PASS；只有 `EXISTS entries>0` 才记为 FAIL。不要仅凭「目录可见 / VISIBLE」就判定隔离失败。
G3. 若返回 `SANDBOX_UNAVAILABLE`，如实记为环境限制并停止 G 组后续探测，不得要求绕过确认或改用 host shell。
G4. 明确写出：`commandMode='sandbox'` 不等于「无网络隔离」；文件工具的路径保护不约束已授权的 Bash。
G5. `workspace_info.commandSandbox.scope` 中的「host read-only except hidden credential directories」意为：主机整体以只读绑定，**凭据目录是例外**——它们被 `--tmpfs` 遮蔽，不在只读主机视图内。不要把这句话读成「凭据目录未隐藏」。

H. 错误契约
H1. 汇总 D–G 中出现的每一个错误，逐个记录：`isError`、`error.code`、`error.category`、`error.recovery`、`error.retryable`、`error.actionMayHaveCompleted`、`error.requestId`，以及 `content` 中的错误块形态。
H2. 确认错误同时出现在 `structuredContent.error` 与 `content` 的错误 JSON 中；若网页只展示其中一种，如实写明。
H3. 确认成功结果带 `_meta.localbridge.requestId` 与 `runtimeInstanceId`；记录两者是否与 A2 的 `runtimeInstanceId` 一致。
H4. 对本次实际触发的每个错误，写出你采取的恢复动作（重读文件、修正参数、轮询原 `jobId`、遵循 `recovery` 等），不要只报错误码。

I. accessWindow 与会话语义
I1. 在 `connection_info`、`workspace_info` 以及命令类工具响应中查找 `accessWindow`，逐字记录 `observedAt`、`deadlineKnown`、`expiresAt`、`remainingSeconds`、`state`、`endingSoon`、`warningThresholdSeconds`、`advisoryOnly`、`mayCloseEarlier`。
I2. 说明 `deadlineKnown=false` / `expiresAt=null` 的正确含义：**不等于无限访问**；说明 `accessWindow` 不续期、不改超时、不保证服务一定运行到该时间。
I3. 说明 `sessionIdleSeconds` 是会话空闲回收阈值，与窗口截止无因果关系。
I4. 若 `endingSoon=true`：先保存进度（测试文件路径、原 `jobId`、已完成组、下一步）再继续，并在报告中记录你保存了什么。
I5. 记录哪些工具响应带 `accessWindow` 装饰、哪些不带（以实际观察为准）。

J. 拒绝与最小权限交叉验证
J1. 按 owner 声明的预期权限组合，对**本应被禁止**的能力各做一次只读式尝试并记录拒绝码：例如 `write=false` 时尝试 `write_file`、`commands=false` 时尝试 `list_commands`、`desktop=false` 时尝试 `desktop_list_windows`。预期结果是 `PERMISSION_DENIED`（或实际返回的其他正确拒绝码），记为 REFUSED。
J2. 若所有能力都已启用，则明确写「本工作区未配置最小权限拒绝场景，J1 标 NOT_TESTED」，**不要为了制造拒绝而要求 owner 改配置**。
J3. 确认没有任何一次调用越出填空项 1 的 root 或填空项 2 的写入目录。

K. 收尾与可复核性
K1. 用 `git_status` / `git_diff` 复查本次造成的真实修改，逐项列出新增/修改文件。
K2. 保留测试目录、测试文件与报告，不删除、不清理、不提交、不推送。
K3. 把最终报告写入填空项 6 指定的文件（若写入未被授权，则只输出在对话中并标注 NOT_TESTED）。
K4. 明确列出本次**未覆盖**的范围与原因（至少包括：Worker opt-in 路径、真实 systemd unit、公网窗口生命周期、C1–C6 取证、桌面 17 项工具如未启用）。

L. 冻结「Worker 接入前基线快照」
L1. 输出一张快照表，字段至少包含：`version`、`transport`、`runtimeInstanceId`、`agentExperienceVersion`、`buildInfo` 的关键标识、工具总数、`commandPersistence`、是否存在 `commandBackend`、`commandRecovery.executionOwner`、`commandMode`、`commandLimits` 全部字段、权限五元组、`sessionIdleSeconds`、`errorContract` 要点。
L2. 在快照下方写明一句话：本快照是**普通 Jobs 默认路径**的基线，用于后续 Worker 测试逐项对比；它不证明 Worker 可用，也不构成 `admitted` / `deploymentReady` 的任何变更。
L3. 给出「后续 Worker 测试应重点对比的 5 个差异点」建议（基于本次实测字段，不要编造未观察的能力）。

【判定标准】
- 只有 A–L 每组都有可核对记录、且无 FAIL，才可写「基线验收完成」。
- 出现任一 FAIL、越权副作用、凭据外泄、伪造字段或不可解释的结果，立即停止后续组，写明失败点与已完成的组。
- NOT_TESTED 必须逐项列出原因；**不得把 NOT_TESTED 合并计入通过数**。
- 不得因为「工具没报错」就推断功能正确；每一条结论必须附带实际返回字段原值或 `requestId`。
- 你的角色是验收记录者：不修复被测系统、不改项目代码、不扩大授权范围、不给出「可以公开仓库」之类的发布结论。

【最终报告格式】（中文，按此顺序）
1. 结论：基线验收完成 / 未完成，以及 FAIL 与 NOT_TESTED 数量。
2. 基线快照表（L1）与 5 个后续对比点（L3）。
3. A–L 分组结果表（组号 | 场景 | 结论 | 关键证据 | requestId）。
4. 完整工具调用记录（按「证据记录规范」的字段）。
5. 错误契约汇总与每个错误的恢复动作。
6. 权限矩阵与最小权限拒绝结果。
7. 本次造成的真实修改清单（K1）与未清理项。
8. 未覆盖范围、风险、需 owner 人工复核的事项，以及一句明确的边界声明：本报告不构成公开仓库、后端切换或部署就绪的授权。
````

## 3. 事实附录（供核对，不需复制）

### 3.1 真实工具清单（33 项，按注册条件分组）

| 组 | 工具名 | 注册条件 |
| --- | --- | --- |
| 只读 10 | `connection_info`、`workspace_info`、`list_directory`、`find_files`、`search_files`、`git_status`、`git_diff`、`read_file`、`list_skills`、`get_skill` | 无条件注册，`permission='read'` |
| 写入 2 | `write_file`、`apply_patch` | 无条件注册；`permission='write'`，`w.write=false` 时**调用**返回 `PERMISSION_DENIED` |
| 命令 4 | `run_command`、`get_command_output`、`cancel_command`、`list_commands` | `if (commandPolicy(workspace).enabled)` 条件注册，`permission='shell'` |
| 桌面 17 | `desktop_list_windows`、`desktop_acquire`、`desktop_release`、`uia_dump_tree`、`uia_find_elements`、`uia_invoke`、`uia_set_value`、`uia_read_text`、`uia_focus`、`desktop_screenshot`、`desktop_wait_window`、`desktop_move`、`desktop_click`、`desktop_drag`、`desktop_scroll`、`desktop_type_text`、`desktop_press_keys` | `if (workspace.desktop)` 条件注册，`permission='desktop'` |

**合计 33 项**（10 只读 + 2 写入 + 4 命令 + 17 桌面）。`README.md:146` 的「12+4+17」中 12 指「文件类 12 项」（10 只读 + 2 写入），**不是**「只读 12 项」。因此当 `desktop=false && commands=true` 时，`tools/list` 应返回 **16 项**（10 只读 + 2 写入 + 4 命令）；若 `commands=false` 则为 12 项。写入与命令的具体权限仍在**每次调用**时复核（`src/server.cjs:44-51`），不要仅凭工具出现在列表里就推断权限已授予。

出处：`src/server.cjs:37-78`（注册函数与逐调用权限校验）、`:79-226`（工具定义，条件块见 `:155` / `:173`）、`src/tool-schemas.cjs:97-127`（参数 schema）、`src/tool-calls.cjs:49-85`（`tools/list` / `tools/call`）。

### 3.2 关键字段与数值（提示词中的预期值来源）

| 项 | 真实值 / 语义 | 出处 |
| --- | --- | --- |
| `version` / `transport` | `0.5.2` / `streamable-http` | `src/server.cjs:29,79` |
| 默认监听 / 认证 | `127.0.0.1:6793`；token 在 `/mcp/<token>` 路径；客户端选 No authentication，无 OAuth；带 `Origin` 的浏览器直连 403 `BROWSER_ORIGIN_DENIED` | `README.md:14,16,200-205,313-315` |
| `sessionIdleSeconds` | `1800`，MCP 会话空闲回收阈值，与 `accessWindow` 无因果关系；`maxSessions=24` | `src/server.cjs:79,230,320-324,341-351` |
| `commandLimits` | `maxRunning=4`、`maxTimeoutSeconds=600`、`maxWaitMs=10000`、`outputTailChars=65536`、`outputHeadChars=4096`；另有 `defaultTimeoutSeconds=60`、`keepFinishedMs=3600000`、`maxJobs=200` | `src/jobs.cjs:18-32`，映射见 `src/server.cjs:96-97` |
| `errorContract` | `toolFailure`＝`isError=true` + `structuredContent.error` + `content[1]`；`domainCode`＝`error.code`；`commandFailure`＝命令可正常返回但 `completed=true` / `success=false` / `exitCode≠0` | `src/server.cjs:85-88`、`src/agent.cjs:86-89`、`docs/CHATGPT_ARENA_MCP.md:62-68` |
| `requestId` | 服务端 `crypto.randomUUID()`；错误时在 `structuredContent.error.requestId`，所有结果带 `_meta.localbridge={requestId,runtimeInstanceId}` | `src/tool-calls.cjs:56-66` |
| `accessWindow` | 装饰 6 个工具：`connection_info`、`workspace_info`、`run_command`、`get_command_output`、`list_commands`、`cancel_command`；`warningThresholdSeconds=300`、`advisoryOnly=true`、`mayCloseEarlier=true`；`deadlineKnown=false` 不等于无限访问 | `src/access-window.cjs:3-25`、`src/server.cjs:61,252-253` |
| 默认后端 | `const jobs = commandBackend \|\| new Jobs(...)`；`commandPersistence='memory'`、`commandBackend` 缺省、`commandRecovery.executionOwner='mcp-process'`、`acrossExplicitMaintenanceHandoff=false` | `src/server.cjs:230-232,262,80,84`、`src/command-recovery.cjs:24-27` |
| 权限五元组 | 默认新建工作区 `enabled=true, write=true, commands=true, shell=false, desktop=false`；`commandMode`＝`disabled\|sandbox\|host`；`hostShellAllowed`＝`enabled && commands && shell` | `src/setup.cjs:20,78`、`src/command-policy.cjs:3-13`、`src/config.cjs:17-32` |
| `publicReadOnly` | `write/commands=false` 且必须带 `expiresAt`；coding guard 另要求 `write=true && commands=true && shell=false && desktop=false` | `src/config.cjs:28-32`、`src/server.cjs:248-249` |
| `commandSandbox.scope` | 非 host 模式固定为 `workspace writable; host read-only except hidden credential directories; network shared`；「except」指凭据目录被 `--tmpfs` **遮蔽**、不在只读主机视图内，**不是**「凭据目录未隐藏」；`fileWriteSwitchConstrainsShell=false` | `src/server.cjs:111-116`、`src/jobs.cjs:41-66` |
| `HIDDEN_HOME_DIRS` | `.config/localbridge-linux`、`.local/state/localbridge-linux`、`.ssh`、`.gnupg`、`.aws`、`.azure`、`.config/gh`、`.docker`、`.cloudflared`；仅对**主机上已存在**的目录加 `--tmpfs`（覆盖为空目录节点），不存在的不挂载；另有 `.netrc` / `.git-credentials` 用 `--ro-bind /dev/null` 覆盖 | `src/jobs.cjs:35-60`，回归断言见 `test/sandbox.test.cjs:105-136` |
| `commandBackend` 缺省 | `...(backend ? { commandBackend: backend } : {})`，普通 Jobs 时该字段**完全不出现**；`commandPersistence` 为 `memory`（Worker 时为 `worker-prototype`） | `src/server.cjs:80-84` |

### 3.3 提示词允许引用的真实错误码

- 权限与参数：`PERMISSION_DENIED`、`INVALID_ARGUMENT`、`INVALID_TIMEOUT`、`INVALID_WAIT`、`INVALID_READ_RANGE`、`INVALID_PATCH_HUNK`、`INVALID_LOG_RANGE`、`INVALID_COMMAND`、`TOOL_NOT_FOUND`（`src/server.cjs:51`、`src/agent.cjs:52-82`）。
- 文件与冲突：`STALE_FILE`、`PATCH_CONFLICT`、`FILE_BUSY`、`ENOENT`、`PATH_DENIED`、`VERSION_REQUIRED`、`FILE_TOO_LARGE`（`src/agent.cjs:56-82`）。
- 作业：`JOB_NOT_FOUND`、`JOB_INTERRUPTED`、`BUSY`、`SANDBOX_UNAVAILABLE`（`src/jobs.cjs:51,167`、`src/agent.cjs:80`）。
- 会话/公网：`INITIALIZE_REQUIRED`、`BROWSER_ORIGIN_DENIED`、`SESSION_NOT_FOUND`、`SESSION_LIMIT`、`PUBLIC_UNTRUSTED_PATH`、`PUBLIC_PATH_SCOPE`、`PUBLIC_CONFIG_INVALID`、`PUBLIC_ACK_REQUIRED`（`src/server.cjs:256,330,334,340,349,370,410-412`、`src/public.cjs:16,22,70`）。
- 归档：`JOB_ARCHIVE_UNAVAILABLE`、`JOB_ARCHIVE_FULL`（`src/job-archive.cjs`）。

**不要写进提示词的伪码**：`SANDBOX_UNAVAILABLE_CONFIRM_REQUIRED`（只存在于历史测试名）、`TASK_*`（`src/tasks.cjs` 是未注册草案）、README 中简写的 `URL_NOT_READY`（实际为 `CODING_CONTROL_URL_NOT_READY`）、所有 `WORKER_BACKEND_*`（本测试刻意不触发 Worker 路径）。

### 3.4 owner 侧命令与确认字符串（ChatGPT 不执行）

| 动作 | 真实命令 / 字面量 | 出处 |
| --- | --- | --- |
| 窗口预检 | `lb coding-check --root ABS --origin HTTPS_ORIGIN [--minutes 2..30 \| --until UTC_ISO]`；输出 `reviewDigest`、`startCommand`、`agentPrompt` 且 `publicAccess=false` / `authorizationGranted=false` | `scripts/coding-session.cjs:15-31,75-85,114` |
| 窗口启动 | `lb coding-start --root ABS --origin HTTPS_ORIGIN --until UTC_ISO --expect-review SHA256`；确认前后各做一次完整预检 | `scripts/coding-session.cjs:103-115,129` |
| 交互确认 | 精确键入 `PUBLIC`（`coding-start` 与 `lb start --public/--named/--funnel` 各一处） | `scripts/coding-session.cjs:129`、`scripts/lb:90-91` |
| 状态/取址/停止 | `lb coding-status`、`lb coding-url`、`lb coding-stop`（均**不接受参数**）；`lb panic` 为急停 | `scripts/lb:302-312` |
| 环境变量 ACK（不是键入） | `I_UNDERSTAND_ALL_ENABLED_WORKSPACES_BECOME_PUBLIC`、`I_UNDERSTAND_SHORT_LIVED_READ_ONLY`、`I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN` | `scripts/lb:31,111`、`src/server.cjs:411`、`src/worker-backend-optin.cjs:18` |

### 3.5 与发布门槛的关联

- 本提示词服务于 `docs/RELEASE_CHECKLIST.md` 第四节「公开仓库前置条件」的第 ② 项（ChatGPT 插件接入自定义 MCP 服务测试）与第 ③ 项（确认功能一切正常）的**证据输入**；第 ① 项（Worker 服务功能开发完毕）与第 ④ 项（用户单独授权）仍单独成立。
- `scripts/entry-wiring-readiness-check.cjs` 的 `R6-public-repository-preconditions` 恒定 `blocking`，`scripts/p2-consistency-audit.cjs` 第 29 项 `public-repository-preconditions` 机器固化 `private: true`、版本正式化、前置条件记录与评审材料排除清单；本文件的存在与测试通过**都不会**把 R6 变绿、不会改 `private`、不会推送 `origin`。
- 产品语义不变：`admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false`，默认普通 Jobs。

### 3.6 本测试明确不覆盖的范围

Worker opt-in 路径本体（精确 ACK、四必填字段、失败关闭、公网互斥）、真实 systemd unit 与三角色取证、公网窗口生命周期与撤销、C1–C6 证据、桌面 17 项工具（默认未启用）、跨服务重启的命令续跑、默认并发全量 `npm test`。这些需各自的单独授权与测试方案，不得由本基线报告推断为通过。

### 3.7 2026-11-20 首轮网页版验收复核（只读，结论仍为未完成）

**来源**：owner 使用 `test-mcp` 连接，`root=/home/cat/Projs/yolo/rknn_yolo_world_demo`、写入目录 `.localbridge-baseline/`。报告原文保存于该业务工作区 `.localbridge-baseline/BASELINE_REPORT.md`（16828 字节），共 33 次工具调用、结论 **FAIL**、H–L 五组 `NOT_TESTED`。按 `docs/RELEASE_CHECKLIST.md` 的排除清单，**报告原文不复制进源码树、不纳入发布范围**。

**逐项核对（与源码一致，无矛盾）**：`version=0.5.2`、`transport=streamable-http`、`agentExperienceVersion=9`、`commandPersistence=memory`、`commandBackend` 字段未出现、`commandRecovery.executionOwner=mcp-process`、`acrossExplicitMaintenanceHandoff=false`、`commandMode=sandbox`、`sessionIdleSeconds=1800`、`maxRunning=4`、权限五元组 `read/write/commands=true, shell/desktop=false`、`commandsEnabled=true` / `hostShellAllowed=false`。工具发现 **16 项**与 `desktop=false && commands=true` 时的 `10 只读 + 2 写入 + 4 命令` 完全吻合（见 3.1）。`STALE_FILE`、`PATCH_CONFLICT`（`matchCount=0`）、`JOB_NOT_FOUND`、`PATH_DENIED` 均为设计内拒绝；`read_file` 的 SHA-256 `version` 与 `maxBytes` 分页行为正确；`historyRecovered=true` 的历史作业被正确标注为「归档结果可查，不等于运行中进程跨重启存活」；`timeoutSeconds=601` 由客户端 schema（`1..600`）在调用前拦截，因此没有服务端 `error.requestId`，报告把它与服务端错误分开记录是正确的。

**G 组 FAIL 的复核结论：判据误用，不是隔离缺陷**。提示词原 G2 要求只记录「可见 / 不可见」，导致把 `--tmpfs` 遮蔽产生的**空目录节点**判成异常。本机只读复核：主机 `~/.ssh`（700）与 `~/.gnupg`（700）存在且各有 3 个条目，`.aws` / `.config/gcloud` / `.kube` 不存在；用 `src/jobs.cjs` 的 `sandboxArgs()` 在真实 bwrap 沙箱内执行只读探测，结果为 `.ssh EXISTS entries=0`、`.gnupg EXISTS entries=0`、`.aws ABSENT`、`.config/gcloud ABSENT`、`.kube ABSENT`，`bwrap status=0`。`test/sandbox.test.cjs:128-132` 的既有回归判据正是「目录存在且为空 ⇒ MASKED」。因此 `.ssh VISIBLE` 是**遮蔽生效**的表现，`.aws NOT_VISIBLE` 是主机上本就不存在的正常结果；`commandSandbox.scope` 的「except hidden credential directories」也应读作「凭据目录被排除在只读主机视图之外」。G2 与 G5 已按此修正，3.2 补齐 `HIDDEN_HOME_DIRS` 语义。

**`accessWindow.expiresAt` 差异**：报告记录 `2026-11-20T12:57:57.349Z`，早于 owner 在提示词中填写的 `2026-11-20T23:59Z`。`src/bridge.cjs:107` 显示公网截止由**启动时刻 + `LOCALBRIDGE_PUBLIC_HOURS`** 计算（`scripts/lb start --public [HOURS]`，`HOURS` 范围 1–72、`scripts/lb:55` 默认 **12**）；owner 在提示词里填写的截止时间只是声明，**不参与服务配置**。本机 `scripts/lb status` 复核为 `public policy: deadline`、`until: 2026-11-20T12:57:57.349Z`、`tunnel mode: quick`，与默认 12 小时窗口吻合。两者不构成矛盾，且 `accessWindow` 是建议性、不续期、不保证运行到该时刻。

**最终判定（不得改写原报告）**：G 组异常已被解释，但**基线验收仍未完成**——H–L 五组未执行、已执行组仍有未覆盖子项、网页未提供独立原始 `tools/list` 响应与部分 `requestId`。G 组也必须按修正后的判据**重新实测**才能记为通过，不能凭源码复核追溯改判。因此 `docs/RELEASE_CHECKLIST.md` 的公开前置第 ②③ 项**仍未满足**，`R6-public-repository-preconditions` 保持恒定 `blocking`，`private: true` / `admitted=false` / `deploymentReady=false` / 默认普通 Jobs 均未改。本次复核为只读，未修改业务工作区、未启服务、未开公网、未推送 `origin`。
