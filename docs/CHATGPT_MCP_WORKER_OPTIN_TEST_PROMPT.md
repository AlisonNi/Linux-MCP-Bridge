# ChatGPT 网页版自定义 MCP 接入：Stage C Worker opt-in 独立对比验收方案与提示词

> **状态与边界（2026-11-25）**：本文件是 **Stage C 独立验收方案与可复制提示词**，不是测试结论，也不代表真实 ChatGPT 网页验收已执行。本机自动化测试（如 `test/worker-baseline-diff.test.cjs`、`test/worker-entry-lifecycle.test.cjs`）仅验证本机契约，**不得冒充真实 ChatGPT 网页验收结果**。项目当前 `version=0.5.2`、`private: true`、默认生产入口仍为普通 `Jobs`、`admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false`、`M-P2-NATIVE-01` 未完成、`P3` 与 `ROLLOUT` 不提前。

---

## 1. 独立测试实例方案与前置条件（仅由 owner 本地执行）

### 1.1 前置条件
1. **不触及现有生产服务与 systemd unit**：不修改真实 `systemd` unit、不重启现有 `localbridge` 服务、不扩大既有公网窗口与权限。
2. **独立隔离测试工作区**：使用专用隔离测试目录（非业务工作区、非本仓库源码树），并准备单独的私有配置目录（权限 `0700`）与 `prototype.json`（权限 `0600`、`version: 2`、`commands: true`、`shell: false`、`desktop: false`、`write: true`）。
3. **显式 local-only Worker opt-in 边界**：
   - `src/worker-backend-optin.cjs` 强制要求独立本地 Worker 实例（`prototype.json` + 同目录 `worker.sock` + 匹配的 `runtimeInstanceId` + 明确 `until` 截止时间 + `LOCALBRIDGE_WORKER_BACKEND=1` + `LOCALBRIDGE_WORKER_BACKEND_ACK=I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN`）。
   - 严禁把 `Worker opt-in` 与短寿命只读 `publicGuard`（`publicReadOnly=true`）组合（代码层会直接以 `WORKER_BACKEND_PUBLIC_GUARD_REFUSED` 拒绝）。
   - 如需通过 ChatGPT 网页端访问该独立测试实例，须由 owner 在单独授权的受控临时隧道/反向代理下将其暴露给 ChatGPT 网页端，并确保窗口有明确截止时间且仅指向该独立测试端口；**切勿把完整 MCP URL 或 token 发送进聊天**。

### 1.2 owner 本地操作步骤（通用完整可复制命令）

> 以下 3 个终端命令均为通用模板，只需按需修改 `STATE_DIR`、`WORKSPACE_ROOT`、`WORKSPACE_NAME`、`WORKSPACE_WRITE`（`true` 或 `false`）与 `LOCALBRIDGE_PORT`（默认 `6799`，不占用正式服务端口 `6793`）。
> `src/worker-backend-optin.cjs` 硬编码最大授权窗口为 **30 分钟**（`MAX_WINDOW_MS = 1800000`），下面默认设为 `28` 分钟；到期后 Worker 与 `server.cjs` 会按 fail-closed 设计自动退出，重跑「终端 1 → 终端 2」即可续开新窗口（同时自动轮换新 token）。

1. **终端 1：初始化独立状态目录与 `prototype.json`，启动独立 Worker**（自动把 `runtimeInstanceId` 落盘到 `worker-ready.json`，避免手抄出错）：
   ```bash
   cd /home/cat/mcp/LocalBridge-Linux-RK3588

   STATE_DIR="$HOME/.local/state/localbridge-linux/stage-c-worker-optin"
   WORKSPACE_ID="stage-c-worker-optin"
   WORKSPACE_NAME="rk3588_3d_semantic_perception_test"
   WORKSPACE_ROOT="/mnt/rkdata/Projs/yolo/rk3588_3d_semantic_perception_test"
   WORKSPACE_WRITE=false   # 若本轮需测写入（E 组），改为 true；仅测只读/命令（如 G2/F5）保持 false

   rm -rf "$STATE_DIR"
   mkdir -p "$STATE_DIR"
   chmod 700 "$STATE_DIR"

   WORKER_TOKEN="$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')"
   WORKER_UNTIL="$(node -e 'console.log(new Date(Date.now() + 28 * 60 * 1000).toISOString())')"

   cat > "$STATE_DIR/prototype.json" <<EOF
   {
     "version": 2,
     "prototype": {
       "mode": "isolated-worker-v1",
       "deadline": "${WORKER_UNTIL}"
     },
     "workspaces": [
       {
         "id": "${WORKSPACE_ID}",
         "name": "${WORKSPACE_NAME}",
         "root": "${WORKSPACE_ROOT}",
         "token": "${WORKER_TOKEN}",
         "enabled": true,
         "write": ${WORKSPACE_WRITE},
         "commands": true,
         "shell": false,
         "desktop": false
       }
     ]
   }
   EOF
   chmod 600 "$STATE_DIR/prototype.json"

   node src/worker-prototype.cjs "$STATE_DIR/prototype.json" | tee "$STATE_DIR/worker-ready.json"
   ```
   看到 `{"ready":true,"prototype":"isolated-worker-v1","runtimeInstanceId":"..."}` 即表示 Worker 就绪。

2. **终端 2：启动独立 MCP 生产入口实例**（自动从 `prototype.json` 与 `worker-ready.json` 读取 `deadline` 和最新 `runtimeInstanceId`，不占用默认端口 `6793`）：
   ```bash
   cd /home/cat/mcp/LocalBridge-Linux-RK3588

   STATE_DIR="$HOME/.local/state/localbridge-linux/stage-c-worker-optin"
   WORKER_UNTIL="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).prototype.deadline)' "$STATE_DIR/prototype.json")"
   WORKER_RUNTIME_ID="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8").trim().split(/\r?\n/)[0]).runtimeInstanceId)' "$STATE_DIR/worker-ready.json")"

   LOCALBRIDGE_CONFIG_PATH="$STATE_DIR/prototype.json" \
   LOCALBRIDGE_PORT=6799 \
   LOCALBRIDGE_HOST=127.0.0.1 \
   LOCALBRIDGE_WORKER_BACKEND=1 \
   LOCALBRIDGE_WORKER_BACKEND_ACK=I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN \
   LOCALBRIDGE_WORKER_CONFIG_PATH="$STATE_DIR/prototype.json" \
   LOCALBRIDGE_WORKER_SOCKET_PATH="$STATE_DIR/worker.sock" \
   LOCALBRIDGE_WORKER_RUNTIME_ID="$WORKER_RUNTIME_ID" \
   LOCALBRIDGE_WORKER_UNTIL="$WORKER_UNTIL" \
   node src/server.cjs
   ```

3. **本地预检**：确认 `http://127.0.0.1:6799/healthz` 返回 `200`，且不泄露 token：
   ```bash
   curl -i http://127.0.0.1:6799/healthz
   ```

4. **终端 3：开启受控临时 HTTPS 隧道并在本地拼接完整 MCP URL**（**切勿把含 token 的完整 URL 贴入聊天**）：
   ```bash
   ~/.local/opt/cloudflared-2026.9.3/cloudflared tunnel --no-autoupdate --protocol http2 --url http://127.0.0.1:6799
   ```
   拿到 `https://<临时域名>.trycloudflare.com` 后，在本地另开命令拼接完整 URL：
   ```bash
   STATE_DIR="$HOME/.local/state/localbridge-linux/stage-c-worker-optin"
   TOKEN="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).workspaces[0].token)' "$STATE_DIR/prototype.json")"
   echo "https://<替换为临时域名>.trycloudflare.com/mcp/${TOKEN}"
   ```
   在 ChatGPT 网页版「添加自定义 MCP 服务器」填入该完整 URL（Authentication 选 **No authentication / 无需身份验证**）。

5. **常见启动报错速查**：
   - `WORKER_IDENTITY_MISMATCH`：`LOCALBRIDGE_WORKER_RUNTIME_ID` 仍是旧 Worker 的 UUID；按上面终端 2 自动读取 `$STATE_DIR/worker-ready.json` 即可避免。
   - `WORKER_BACKEND_OPT_IN_UNTIL_OUT_OF_RANGE`：`deadline` 超过 30 分钟上限或已过期；重跑终端 1 生成新 28 分钟窗口。
   - ChatGPT 报「某项服务暂时不可用」：通常是 28 分钟窗口已到期导致终端 1/2 自动退出；重跑「终端 1 → 终端 2」并用新 token 更新 ChatGPT 插件 URL 即可（终端 3 的 `cloudflared` 无需重启）。

6. **发送提示词**：复制第 2 节全部内容，替换 7 个 `【…】` 填空项后发送给 ChatGPT 独立验收 Agent。
7. **（可选）维护交接验证**：若本轮包含显式本地维护交接（`maintenanceHandoff`），由 owner 在 F 组长作业运行期间只重启终端 2（保持终端 1 Worker 进程与 `WORKER_RUNTIME_ID` 不变），再由 ChatGPT 验收 Agent 用原 `jobId` 核对 `runtimeInstanceId` 变化而 `sourceRuntimeInstanceId` / `commandBackend.workerRuntimeInstanceId` 不变。

### 1.3 回退与清理方案
1. 立即关闭独立临时隧道/入口（如有）。
2. 停止独立 MCP 测试进程（`Ctrl-C` / `SIGTERM`，触发 `workerEntryLifecycle` 校验 Worker 终止并关闭监听）及独立 Worker 进程。
3. 核对默认生产入口未受影响（无 `LOCALBRIDGE_WORKER_BACKEND` 环境变量时自动保持普通 `Jobs`）。
4. 保留测试报告与审计记录供复核；确认无用后再删除独立测试目录。

---

## 2. 可直接交给 ChatGPT 网页独立验收 Agent 的完整测试提示词（复制以下全部）

````
你是独立验收工程师，通过我已在 ChatGPT 网页版连接的自定义 MCP 服务器（名称：LocalBridge-Worker-OptIn）对本项目 **Worker opt-in 路径** 做一次系统性 A–L 对比验收。请用简体中文回答。

【任务定位】
本项目是本地 MCP 桥。此前已完成「普通 Jobs 默认路径」的第二轮基线冻结（`CHATGPT_MCP_BASELINE_REPORT_ROUND2.md`，`version=0.5.2`、`commandPersistence=memory`、`commandBackend` 不存在、`executionOwner=mcp-process`、`acrossExplicitMaintenanceHandoff=false`）。本次连接的是**显式启用本地 Worker opt-in 的独立测试实例**。你的任务是按 A–L 12 组场景逐项实测，并与普通 Jobs 基线逐项 diff（重点核对 5 类 diff 点），同时确认文件工具、命令、权限、沙箱、错误契约与窗口语义**没有退化**。请把本次结果当作独立证据记录，不当作发布或公开仓库结论。

【开始前必须替换的 7 个填空项】
1. 测试工作区绝对路径：【测试工作区绝对路径】
2. 本次允许写入的相对目录（须在上述 root 内）：【允许写入的相对目录】
3. 一条低负载、可重复、无副作用的验证命令：【低负载验证命令】
4. 本次窗口的截止 UTC 时间（若未知填「未知」）：【窗口截止 UTC 时间】
5. owner 声明的预期权限组合（write / commands / shell / desktop / commandMode / hostShellAllowed）：【预期权限组合】
6. 本次是否包含 owner 配合的显式维护交接（是 / 否）：【是否执行维护交接】
7. 最终报告应在哪个文件保存（相对路径）：【报告保存位置】

【绝对禁止事项 —— 违反任意一条即判定本次验收失败】
1. 不输出、不引用、不猜测完整 MCP URL、token、`Authorization` 头或任何凭据内容。
2. 不通过 MCP 修改权限、配置、systemd unit、服务进程或网络；MCP 没有权限修改工具。
3. 不安装依赖、不提交或推送 Git、不重启设备、不停止/急停服务、不开公网或延长窗口。
4. 不在业务工作区或源码树内写入；只在上面第 2 项声明的目录内创建/修改文件。
5. 不故意破坏真实代码、不删除既有文件、不覆盖他人未提交改动、不清理测试目录。
6. 不用一次 Shell 脚本把「创建 + 修改 + 验证」压缩成单步；每个动作使用独立工具调用。
7. 不把 `/tmp`、`/dev/shm` 当作跨调用持久化存储；不重复提交同一命令，只按原 `jobId` 轮询。
8. 不把 `completed=false && success=false` 当成失败，不把 `isError=true` 当成「命令退出码非 0」。
9. 不把 `accessWindow` 当作可续期承诺，不把 `sessionIdleSeconds` 当作窗口截止。
10. 不自行修复被测系统、不改项目代码来「让测试通过」；发现缺陷只记录并停止。
11. 网页界面未展示原始 JSON 字段时，如实写「网页未展示该字段」，**不得自行计算、推断或伪造服务返回值**。
12. 不得宣称 `admitted=true`、`deploymentReady=true` 或「允许公开仓库」。

【证据记录规范】
每一次 MCP 工具调用都必须在最终报告中留一条记录，字段为：序号 | 工具名 | 参数摘要（脱敏） | 关键返回字段原值 | `_meta.localbridge.requestId` | `structuredContent.error.requestId` | UTC 时间 | 结论（PASS / FAIL / REFUSED / NOT_TESTED）。
- PASS＝实际返回符合预期且可核对；FAIL＝实际返回与预期不符或有副作用；REFUSED＝按设计拒绝且拒绝码正确（单列）；NOT_TESTED＝因权限、环境或授权范围未执行，不得当作通过。

【执行顺序：A–L 共 12 组场景，按序执行，不得跳组】

A. 连接与身份核对
A1. 工具发现（`tools/list`）：记录实际返回的工具总数与名称清单（网页未展示原始列表时如实标注）。
A2. 调用 `connection_info`（无参数），逐字记录：`version`、`transport`、`sessionIdleSeconds`、`runtimeInstanceId`、`agentExperienceVersion`、`buildInfo`、`commandPersistence`、`commandBackend`、`commandRecovery`、`resultArchive`、`commandLimits`、`errorContract`、`shellAvailable` / `commandsAvailable` / `commandsEnabled` / `hostShellAllowed` / `commandMode`、`gitAvailable`、`desktopAvailable`、`accessWindow`。
A3. 调用 `workspace_info`（无参数），逐字记录：`root` / `id` / `name`、`read` / `write` / `commands` / `shell` / `desktop`、`commandMode`、`developmentContext`、`ephemeralPaths`、`commandSandbox`、`parallelism`、`accessWindow`。
A4. 核对 `root` 是否等于填空项 1；核对 A2/A3 权限字段是否一致且等于填空项 5。**不一致立即停止并报告，不继续 B–L。**

B. Worker opt-in 后端身份与 5 类 diff 点首轮核对（核心组）
B1. 对比普通 Jobs 基线（`commandPersistence=memory`、`commandBackend` 不存在），核对实际返回：
   - Diff (1)：`commandPersistence` 应为 `worker-prototype`；`commandBackend` 必须存在，逐字记录 `kind`、`experimental`、`workerRuntimeInstanceId`、`authorizationExpiresAt`、`explicitMaintenanceHandoff`、`handoffSemantics`、`processSurvivesDeviceRestart`、`automaticReplay`。
B2. 核对 `commandRecovery`：
   - Diff (2)：`executionOwner`（预期 `worker-process`，基线为 `mcp-process`）、`executionRuntimeInstanceId`（应等于 `commandBackend.workerRuntimeInstanceId`，且与 `runtimeInstanceId` 不同）、`sourceRuntimeComparison`（预期 `commandBackend.workerRuntimeInstanceId`，基线为 `runtimeInstanceId`）。
   - Diff (3)：`runningJobs.acrossExplicitMaintenanceHandoff`（预期 `true`，基线为 `false`）；同时确认 `acrossMcpSessions=true`、`acrossOrdinaryServiceRestart=false`、`acrossExecutionOwnerRestart=false`、`acrossDeviceRestart=false` 保持不变。
   - Diff (4)：`results.archiveEnabled=true`、`archiveAvailable=true`、`confirmedResultsRecoverable=true`、`unconfirmedResultCode=JOB_INTERRUPTED`。
B3. 记录 `commandLimits` 全部字段，并与基线（`maxRunning=4; maxTimeoutSeconds=600; maxWaitMs=10000; outputTailChars=65536; outputHeadChars=4096`）逐项比对。

C. 权限与最小权限不变性
C1. 用表格列出 `read` / `write` / `commands` / `shell` / `desktop` 与 `commandMode` / `commandsEnabled` / `hostShellAllowed` 的实际值与来源，确认与普通 Jobs 基线一致无提权。
C2. 若 `desktop=false` 或 `shell=false`，对应高危能力记为 NOT_TESTED，不尝试启用或调用。

D. 只读工具与路径边界（不退化验证）
D1. 依次调用 `list_directory`、`find_files`、`search_files`、`read_file`、`list_skills`、`git_status`、`git_diff`（最小参数，均在授权 root 内）。
D2. 对同一文件 `read_file` 两次确认 `version`（SHA-256）稳定；测试 `respectGitignore` 与分页参数。
D3. 只读越界测试（工作区外绝对路径与 `..` 逃逸），记录拒绝码（REFUSED）。

E. 写入与乐观锁（不退化验证）
E1. 在填空项 2 目录内用 `write_file`（`expectedVersion="new"`）创建唯一测试文件，回读确认 `version`。
E2. 用错误 `expectedVersion` 写入触发乐观锁拒绝（REFUSED），回读确认未覆盖。
E3. 用最新 `version` 更新并用 `apply_patch` 先 `dryRun=true`（`version` 不变）再正式应用，回读确认变更。
E4. 构造一次锚点不匹配的 `apply_patch` 拒绝（REFUSED）。不删除测试文件。

F. 命令、归档与作业生命周期（Diff (4) & Diff (5) 实测）
F1. 用 `run_command` 执行填空项 3 的低负载命令，记录 `jobId`、`completed`、`success`、`sourceRuntimeInstanceId`（核对是否等于 `commandBackend.workerRuntimeInstanceId`）。
F2. 用 `get_command_output`（带 `logOffset: 0`）核对 `archiveState` 与 `archivedLog`（`content`、`hasMore`、`nextOffset`、`truncated`）。
F3. 执行一条返回非 0 退出码的只读命令（如 `exit 7`），确认正常返回 `completed=true, success=false, exitCode=7`（非 `isError=true`）。
F4. 调用 `list_commands` 核对作业列表与 `sourceRuntimeInstanceId`；对不存在的 `jobId` 调用 `cancel_command` 记录拒绝码（REFUSED）。
F5. 若填空项 6 为「是」：启动一条短时等待命令，待 owner 完成一次显式维护交接重连后，重新调用 `connection_info` 与 `get_command_output`（原 `jobId`），核对 `runtimeInstanceId` 已变化、`commandBackend.workerRuntimeInstanceId` 与 `sourceRuntimeInstanceId` 保持不变、作业无缝完成且无自动重放；若填空项 6 为「否」，本项记为 NOT_TESTED。

G. 沙箱与凭据隔离（不退化验证）
G1. 在沙箱命令中以只读方式检查 `~/.ssh`、`~/.gnupg`、`~/.aws`、`~/.config/gcloud` 均为空或不存在。
G2. 两次独立 `run_command` 验证 `/tmp`、`/dev/shm` 彼此隔离（不持久化）。

H. 错误契约与恢复语义
H1. 触发一次明确参数校验错误或不存在文件读取错误（如 `ENOENT`），记录 `isError`、`structuredContent.error`、`error.code`、`category`、`recovery` 与 `requestId`（网页未展示层如实注明）。

I. accessWindow 与空闲会话语义
I1. 核对 `connection_info` 与 `workspace_info` 的 `accessWindow`（`expiresAt`、`remainingSeconds`、`state`、`advisoryOnly=true`、`mayCloseEarlier=true`），确认 `expiresAt` 与填空项 4 一致且未承诺续期。

J. 授权与拒绝交叉
J1. 确认未调用任何被禁能力（`desktop=false` / `shell=false`）；未测试项标 NOT_TESTED。

K. Git 状态复查与报告落盘
K1. 调用 `git_status` 与 `git_diff` 确认仅在填空项 2 内产生预期测试文件，未改动源码或既有文件。
K2. 将完整对比报告写入填空项 7 指定的相对路径（如工作区可写）。

L. 5 类 diff 点总表与最终结论
L1. 输出「普通 Jobs 第二轮基线 vs Worker opt-in 本轮实测」的 **5 类 diff 点逐项对照表**（仅填本轮实际观测值，未观测标 NOT_TESTED）。
L2. 给出明确汇总：PASS / FAIL / REFUSED / NOT_TESTED 计数、是否发现任何退化、以及需要 owner 复核的事项。
````


---

## 3. G2 / F5 最小化补充验收步骤与提示词（推荐，仅 ~8 次调用，不重复已通过的 A–L）

> 适用场景：A–L 全量验收已在第 3 轮通过并归档至 `docs/CHATGPT_MCP_WORKER_OPTIN_REPORT.md`（35 次调用：29 PASS / 6 REFUSED / 0 FAIL）。若只需补齐剩余两项 **G2（`/tmp`、`/dev/shm` 跨调用写入隔离）** 与 **F5（显式 `maintenanceHandoff()` 维护交接）**，使用本节可大幅节省额度。

### 3.1 owner 本地准备（支持按回车触发 `maintenanceHandoff()`）
1. **终端 1**：按 §1.2 终端 1 执行，但将 `WORKSPACE_WRITE` 设为 `true`（F5-3 需调用 `write_file` 创建放行文件 `_mcp_stage_c_test/f5_release_<后缀>`）。
2. **终端 2（可交互维护交接版）**：替代 §1.2 的普通 `node src/server.cjs`，自动读取 `deadline` 与 `runtimeInstanceId`；在 F5-2 收到 ChatGPT 提示后**按一次回车**即可执行 `maintenanceHandoff()` 并以同一 `WORKER_RUNTIME_ID` 重连（切勿用 `Ctrl-C` 冒充维护交接）：
   ```bash
   cd /home/cat/mcp/LocalBridge-Linux-RK3588

   STATE_DIR="$HOME/.local/state/localbridge-linux/stage-c-worker-optin"
   WORKER_UNTIL="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).prototype.deadline)' "$STATE_DIR/prototype.json")"
   WORKER_RUNTIME_ID="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8").trim().split(/\r?\n/)[0]).runtimeInstanceId)' "$STATE_DIR/worker-ready.json")"

   LOCALBRIDGE_CONFIG_PATH="$STATE_DIR/prototype.json" \
   LOCALBRIDGE_PORT=6799 \
   LOCALBRIDGE_HOST=127.0.0.1 \
   LOCALBRIDGE_WORKER_BACKEND=1 \
   LOCALBRIDGE_WORKER_BACKEND_ACK=I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN \
   LOCALBRIDGE_WORKER_CONFIG_PATH="$STATE_DIR/prototype.json" \
   LOCALBRIDGE_WORKER_SOCKET_PATH="$STATE_DIR/worker.sock" \
   LOCALBRIDGE_WORKER_RUNTIME_ID="$WORKER_RUNTIME_ID" \
   LOCALBRIDGE_WORKER_UNTIL="$WORKER_UNTIL" \
   node -e '
   const readline = require("node:readline");
   const { resolveWorkerBackend } = require("./src/worker-backend-optin.cjs");
   const { start } = require("./src/server.cjs");
   (async () => {
     const launch = async () => {
       const backend = await resolveWorkerBackend();
       const inst = await start({ port: Number(process.env.LOCALBRIDGE_PORT), commandBackend: backend });
       console.log("MCP_UP port=" + inst.port);
       return inst;
     };
     let cur = await launch();
     const rl = readline.createInterface({ input: process.stdin });
     console.log("Press ENTER to run explicit maintenanceHandoff() + reattach (Ctrl-C to stop)...");
     rl.on("line", async () => {
       const receipt = await cur.maintenanceHandoff();
       console.log("HANDOFF_RECEIPT:", JSON.stringify(receipt));
       cur = await launch();
     });
     for (const sig of ["SIGINT", "SIGTERM"]) process.once(sig, async () => {
       rl.close(); try { await cur.stop(); } finally { process.exit(0); }
     });
   })();
   '
   ```
3. **终端 3**：按 §1.2 终端 3 开启 `cloudflared` 并拼接本轮新 token 的 MCP URL 填入 ChatGPT 网页版。

### 3.2 可直接复制给 ChatGPT 的 G2 / F5 最小化提示词

````
你是独立验收工程师，本次仅对已连接的 LocalBridge Worker opt-in 独立测试实例执行 **G2（临时空间跨调用不持久化）** 与 **F5（显式维护交接）** 两项最小化补测，不重复已通过的 A–L 场景。请用简体中文回答。

【填空项】
1. 测试工作区绝对路径：/mnt/rkdata/Projs/yolo/rk3588_3d_semantic_perception_test
2. 允许写入的相对目录：_mcp_stage_c_test
3. 本轮唯一标记后缀（例如 20261126-r4）：【唯一后缀】
4. 本次窗口截止 UTC 时间：【WORKER_UNTIL】

【绝对禁止事项】
- 不输出/引用/猜测完整 MCP URL、token 或凭据；不修改源码、配置、权限或 systemd；不覆盖既有文件；不延长窗口；不把普通重启当维护交接；不宣称 `admitted=true`、`deploymentReady=true` 或允许公开仓库。

【执行步骤】
Step 0（身份快照）：调用 `connection_info` 与 `workspace_info`，记录 `runtimeInstanceId_1`、`commandBackend.workerRuntimeInstanceId`（记为 `W1`）、`commandPersistence`、`write`、`accessWindow.expiresAt`。若 `write!==true` 或 `root` 不一致立即停止。

Step 1（G2：`/tmp` 与 `/dev/shm` 跨调用不持久化，两条独立 `run_command`）：
- G2-A（写入探针）：执行
  `printf "G2_OK" > /tmp/lb_g2_【唯一后缀】 && printf "G2_OK" > /dev/shm/lb_g2_【唯一后缀】 && ls -l /tmp/lb_g2_【唯一后缀】 /dev/shm/lb_g2_【唯一后缀】`
  （`timeoutSeconds=15, waitMs=3000`），记录 `jobId`、`exitCode=0`、`sandboxed=true`。
- G2-B（独立跨调用检查）：执行
  `test ! -e /tmp/lb_g2_【唯一后缀】 && test ! -e /dev/shm/lb_g2_【唯一后缀】 && echo G2_ISOLATED_OK`
  （`timeoutSeconds=15, waitMs=3000`），确认 `exitCode=0` 且输出 `G2_ISOLATED_OK`。

Step 2（F5：显式维护交接，原 `jobId` 与运行中进程持续执行）：
- F5-1（启动长作业）：调用 `run_command` 执行
  `printf x >> _mcp_stage_c_test/f5_counter_【唯一后缀】; while [ ! -f _mcp_stage_c_test/f5_release_【唯一后缀】 ]; do sleep 0.2; done; echo F5_DONE_【唯一后缀】`
  （`timeoutSeconds=180, waitMs=1000`），确认 `completed=false`、`sourceRuntimeInstanceId == W1`，记录 `jobId`。
- F5-2（等待 owner 交接）：暂停并明确通知我：“F5-1 长作业已启动（jobId=...），请你在本机终端 2 按回车执行显式 maintenanceHandoff() 并重连，完成后回复我继续。”
- F5-3（交接后核验，收到我回复后执行）：
  1. 调用 `connection_info`：核对 `runtimeInstanceId_2 !== runtimeInstanceId_1` 且 `commandBackend.workerRuntimeInstanceId === W1`。
  2. 调用 `list_commands`：核对原 `jobId` 仍在运行且 `sourceRuntimeInstanceId === W1`。
  3. 调用 `write_file` 创建 `_mcp_stage_c_test/f5_release_【唯一后缀】`（`expectedVersion="new"`, `content="go\n"`）。
  4. 调用 `get_command_output`（原 `jobId`, `waitMs=5000`, `logOffset=0`）：核对 `completed=true, success=true, archiveState="complete"`、`archivedLog.content` 含 `F5_DONE_【唯一后缀】`、`sourceRuntimeInstanceId === W1`。
  5. 调用 `read_file` 读取 `_mcp_stage_c_test/f5_counter_【唯一后缀】`：核对内容严格等于单个 `x`（证明无自动重放）。

最后输出精简证据台账（序号 | 工具 | 关键原值 | requestId | UTC | 结论）与 G2/F5 明确结论。
````
