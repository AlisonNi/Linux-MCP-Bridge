# Stage C/D 最小化补测与剩余证据方案（G2 / F5 / K1 / 原始协议 / M-P2-NATIVE-01）

> **状态与边界（2026-11-26）**：本文件是**最小化补测方案与可复制提示词**，不是测试结论。本机自动化测试结果不得冒充真实 ChatGPT 网页验收结果；G2/F5 通过亦不等同于 `M-P2-NATIVE-01` 原生准入。默认生产入口仍为普通 `Jobs`，`admitted=false`、`deploymentReady=false`、`c1c4EvidenceClaimed=false`、`private: true`、`P3` 与 `ROLLOUT` 不提前。

---

## 1. owner 本地准备（独立 Worker opt-in 实例 + 可控显式 `maintenanceHandoff()`）

**严禁操作真实生产 `systemd` unit、默认端口 `6793` 或扩大公网窗口。**

### 1.1 前置条件与隔离目录
1. 独立测试工作区：`/mnt/rkdata/Projs/yolo/rk3588_3d_semantic_perception_test`（如需同步补测 **K1 Git 差异**，可在隔离测试目录下单独 `git clone` 一个独立小仓库作为测试工作区，切勿在本仓库源码树内操作）。
2. 独立状态目录：`$HOME/.local/state/localbridge-linux/stage-c-g2-f5-test`（`0700`），写入新 `prototype.json`（`0600`、`version: 2`、`prototype.mode: "isolated-worker-v1"`、30 分钟内新 `deadline`、新随机 64 位 `token`）。

### 1.2 启动独立 Worker（终端 1）
```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
STATE_DIR="$HOME/.local/state/localbridge-linux/stage-c-g2-f5-test"
node src/worker-prototype.cjs "$STATE_DIR/prototype.json"
```
记录输出的 `runtimeInstanceId`（记为 `WORKER_ID`）。

### 1.3 启动支持显式 `maintenanceHandoff()` 的独立 MCP 实例（终端 2）
> 注意：**不得用普通 `Ctrl-C` / 进程重启冒充显式维护交接**（普通 `stop` 会终止 Worker 与作业）。必须调用生产 `start()` 返回的 `instance.maintenanceHandoff()` 完成 `service-quiesce-detach`，再用同一 `WORKER_ID` 与原 `WORKER_UNTIL` 在同一独立端口（如 `6799`）重新调用 `start()`。

可用下面最小化本机包装脚本在终端 2 启动独立 `start()` 实例（按回车键触发一次显式 `maintenanceHandoff()` 并自动用同一 `WORKER_ID` 重连）：
```bash
cd /home/cat/mcp/LocalBridge-Linux-RK3588
STATE_DIR="$HOME/.local/state/localbridge-linux/stage-c-g2-f5-test"
LOCALBRIDGE_PORT=6799 \
LOCALBRIDGE_WORKER_BACKEND=1 \
LOCALBRIDGE_WORKER_BACKEND_ACK=I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN \
LOCALBRIDGE_WORKER_CONFIG_PATH="$STATE_DIR/prototype.json" \
LOCALBRIDGE_WORKER_SOCKET_PATH="$STATE_DIR/worker.sock" \
LOCALBRIDGE_WORKER_RUNTIME_ID="<WORKER_ID>" \
LOCALBRIDGE_WORKER_UNTIL="<WORKER_UNTIL>" \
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

### 1.4 暴露临时隧道（终端 3）与回退/停止条件
- 终端 3：`~/.local/opt/cloudflared-2026.9.3/cloudflared tunnel --no-autoupdate --protocol http2 --url http://127.0.0.1:6799`
- **停止条件**：任意一步出现 `runtimeInstanceId` 未变化、`workerRuntimeInstanceId` 变化、`f5_counter` 超过 1 个 `x`、越窗或未授权写入时立即停止并保留日志。
- **回退方案**：依次在终端 3、终端 2、终端 1 按 `Ctrl-C`，确认 `127.0.0.1:6799` 关闭且默认 `6793` 未受影响。

---

## 2. 可直接交给 ChatGPT 网页独立验收 Agent 的 G2 / F5 补测提示词（复制以下全部）

````
你是独立验收工程师，本次仅对已连接的 LocalBridge Worker opt-in 独立测试实例执行 **G2（临时空间跨调用不持久化）** 与 **F5（显式维护交接）** 两项最小化补测，不重复已通过的 A–L 场景。请用简体中文回答。

【填空项】
1. 测试工作区绝对路径：【/mnt/rkdata/Projs/yolo/rk3588_3d_semantic_perception_test】
2. 允许写入的相对目录：【_mcp_stage_c_test】
3. 本轮唯一标记后缀（无敏感信息，例如 20261126-r4）：【唯一后缀】
4. 本次窗口截止 UTC 时间：【WORKER_UNTIL】

【绝对禁止事项】
- 不输出/引用/猜测完整 MCP URL、token 或凭据；不修改源码、配置、权限或 systemd；不覆盖既有文件；不延长窗口；不把普通重启当维护交接；不宣称 `admitted=true`、`deploymentReady=true` 或允许公开仓库。

【执行步骤】
Step 0（身份快照）：调用 `connection_info` 与 `workspace_info`，记录 `runtimeInstanceId_1`、`commandBackend.workerRuntimeInstanceId`（记为 `W1`）、`commandPersistence`、`accessWindow.expiresAt`。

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

---

## 3. 原始协议层元数据与 K1 补齐命令（owner 私有终端只读执行）
- **原始 `tools/list`、`_meta.localbridge.requestId`、`structuredContent.error`、`isError`**：在 owner 私有终端对运行中的本地实例执行既有取证脚本（token 通过环境变量传入，不落盘、不贴聊天）：
  ```bash
  node scripts/baseline-evidence-capture.cjs --capture
  ```
- **K1 Git 差异核验**：若需在网页端验证 `git_status`/`git_diff` 非拒绝路径，在隔离目录单独初始化或克隆一个最小测试仓库作为 `root`，验证工作区外不改动、仅测试子目录新增文件。

---

## 4. `M-P2-NATIVE-01` 尚未完成的真实产品验收矩阵

| 验收项 | 已有证据（不夸大） | 缺失证据 | 是否需用户单独授权实机 |
|---|---|---|---|
| **C1–C4 原生三角色组合** | 本机矩阵 + `ntr-b9a8cbb80915` 单次隔离实机正向取证（19/19 复核，`admitted=false`） | `admitted=true` 准入验收、异常分支（`unit-retained`、`ActiveState=failed`、换代混淆并发 manager）实机取证 | **是**（需新实机授权） |
| **C5（owner 失效与共同截止 `T`）** | 本机 `test/worker-native-product.test.cjs` 覆盖（`SIGKILL` 不造 E2 permit、到期不延 `T`） | 真实 systemd transient unit 下的 owner 死亡与共同截止实机取证 | **是** |
| **C6（真实维护交接）** | 本机 `worker-native-product.test.cjs`（含写权限/deadline 篡改/worker 替换异常矩阵）+ `worker-entry-lifecycle.test.cjs` | 真实 systemd unit 下的维护交接实机取证（网页 F5 仅覆盖 local-only prototype，不等同原生 unit 准入） | **是** |
| **正式 unit 维护替换评审 & ROLLOUT / P3** | 设计评审已完成（`M-ROLLOUT-DESIGN-01`），生产入口默认仍普通 `Jobs` | D5（ROLLOUT / P3 实施与公网联调）、D6（公开仓库）授权 | **是**（D5/D6 均未授权） |
