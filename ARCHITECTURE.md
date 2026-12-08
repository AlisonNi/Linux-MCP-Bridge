# LocalBridge Architecture

LocalBridge uses a **shared MCP core + capability profiles + isolated execution boundaries** across three foundational tracks.

```text
Remote MCP Client (ChatGPT / Arena)
        │  Streamable HTTP (JSON) over /mcp/<token>
        ▼
┌──────────────────────────────────────────────────────────┐
│  src/server.cjs (Auth, Session, Tool Schemas, Audit)     │
├──────────────────┬───────────────────┬───────────────────┤
│ Coding MCP       │ General Linux MCP │ Embedded RK3588   │
│ files/search/git │ device.cjs        │ hardware-test.cjs │
│ jobs + archive   │ linux-observation │ hardware-broker   │
│ bwrap sandbox    │ build.cjs (bwrap) │ v4l2 / rknn / rga │
│ skills / desktop │                   │ reverify.cjs      │
└──────────────────┴───────────────────┴───────────────────┘
```

---

## 1. Core MCP Layer (`src/server.cjs`, `src/config.cjs`, `src/tool-schemas.cjs`, `src/audit.cjs`)

- **Authentication & Sessions**: Per-workspace 64-hex token matched with `crypto.timingSafeEqual`; `Origin` headers rejected; up to 24 workspaces and 24 concurrent MCP sessions (idle LRU eviction).
- **Strict Contracts**: Top-level and nested inputs are Zod-strict (unknown fields rejected before execution). Tool failures return `isError=true` with `structuredContent.error` (`code`, `category`, `recovery`, `retryable`, `actionMayHaveCompleted`, `requestId`).
- **Watchdog & Revocation**: Live config re-check on every call plus a 3-second watchdog that actively terminates running commands, builds, hardware tests, and desktop leases when permissions are revoked or deadlines expire.

---

## 2. Three Functional Tracks

### Track 1: Coding MCP (`src/files.cjs`, `src/search.cjs`, `src/git.cjs`, `src/jobs.cjs`, `src/job-archive.cjs`)
- **16 Core Tools**: `connection_info`, `workspace_info`, `list_directory`, `find_files`, `search_files`, `git_status`, `git_diff`, `read_file`, `write_file`, `apply_patch`, `list_skills`, `get_skill`, `run_command`, `get_command_output`, `cancel_command`, `list_commands`.
- **Optimistic Locking**: `read_file` returns full-file SHA-256 `version`; `write_file` and `apply_patch` require `expectedVersion` (`STALE_FILE` on mismatch).
- **Execution & Archive**: Default `shell=false` enforces `bubblewrap` (host read-only, workspace writable, private `/tmp` & `/dev/shm`, empty `--tmpfs` over credential directories). Confirmed command results are persisted in an owner-only (`0700`/`0600`) bounded archive (24h / 64 MiB total / 8 MiB per job).
- **Optional Desktop**: 17 X11 + AT-SPI tools (`src/desktop.cjs`, `src/atspi_helper.py`), session-bound exclusive window lease, screen-lock protection, and system hotkey blocking.

### Track 2: General Linux MCP (`src/device.cjs`, `src/linux-observation.cjs`, `src/build.cjs`, `src/execution.cjs`)
- **Observation & Diagnostics**: `list_capabilities`, `inspect_environment`, `query_diagnostics` (allowlisted systemd units via fixed `systemctl show` / `journalctl --boot=0 --output=json`, bounded to 1h / 50 entries, message bodies off by default).
- **Sandboxed Builds**: `run_build` stages a read-only source snapshot (`/source`), runs offline inside `bubblewrap` with only the target output directory (`/build`) writable, verifies ELF architecture headers, and emits `receipt.json`.

### Track 3: Embedded Linux / RK3588 MCP (`src/hardware-broker.cjs`, `src/hardware-fixture-journal.cjs`, `src/v4l2-node.cjs`, `src/rknn-adapter.cjs`, `src/rga-adapter.cjs`, `src/hardware-test.cjs`, `src/rk3588-hardware-optin.cjs`, `src/reverify.cjs`)
- **Isolated Broker & IPC (`scripts/hardware-fixture-ipc.py`)**: Dedicated non-root UID, separated `0700` state ledger directory (`flock` + `leases.json`) and `0750`/`0660` Unix socket directory, authenticated via kernel `SO_PEERCRED`.
- **Device Identity & Access Boundaries**:
  - **V4L2 (`src/v4l2-node.cjs`)**: Canonical `video<N>` only (rejects symlinks), `major=81` + pinned `minor`, `/sys/class/video4linux` topology pinning, post-open `fstat` TOCTOU check, `VIDIOC_QUERYCAP`, and explicit close verification.
  - **RKNN (`src/rknn-adapter.cjs`)**: DRM render node (`/dev/dri/renderD*`, `major=226`), `/sys/class/drm` platform topology, `librknnrt.so` & model/input SHA-256 pinning, golden output `maxAbsError` / `cosineSimilarity` verification.
  - **RGA (`src/rga-adapter.cjs`)**: Misc device (`/dev/rga`, `major=10`), `/sys/class/misc/rga` binding, hardware backend enforcement (rejects silent CPU fallback), and deterministic software-reference pixel error bounds.
- **Unified MCP Integration**: `run_hardware_test` routes V4L2, RKNN, and RGA grants under `hw-*` job IDs reusing `get_command_output` / `list_commands` / `cancel_command`, quarantines lock groups on unverified cleanup (`CLEANUP_UNVERIFIED` -> `DEVICE_QUARANTINED`), and updates `list_capabilities` (`not_tested` -> `verified` -> `expired`).
- **Fail-Closed Opt-In**: Hardware adapters are disabled by default and require explicit `LOCALBRIDGE_RK3588_HARDWARE=1` + exact ACK on non-public, non-Worker instances.


## 3. Native Worker 生命周期与信任边界

Ordinary Jobs 继续使用 MCP 服务内的默认执行后端。Native 模式将命令作业交给用户级 systemd 管理的独立 Worker。Controller 承载 MCP 前台与受管维护，Guard 负责授权截止与受控收尾。三角色通过私有状态、Unix socket、进程身份、代次和 cgroup 证据绑定。

- **启动确认**。请求先持久化，再对每个角色单次提交。systemd 入队确认只标记 queued，进入、Socket、身份、绑定、注册和最终 READY 各有独立验证。启动阶段受单调时钟与原授权截止共同约束。迟到或未验证的确认进入冻结，保留不确定结果供原 owner 对账。维护和收尾沿用原授权，避免重发启动或猜测性停止。
- **Handoff**。原 owner 在同一回环端口替换 MCP 前台，Worker、在途作业、归档锁和原截止时间保持。客户端重建 Streamable HTTP 会话后使用原作业 ID 查询。在线 Ingress 最多容忍 10 秒已核实的维护状态，新后端身份挑战及原 daemon 路由核验均须在窗口内完成。

| 边界 | 保护对象 |
| --- | --- |
| Runtime Trust | 启动器、Node.js、源码、依赖和祖先路径的所有权、写权限与路径身份。 |
| Workspace Trust | Private 由服务用户独占。Group Read 按受信 GID 和权限只读。Trusted Group 按受信 GID、UID 和 ACL 提供受限的根层排他新建，须另开 write。两种共享模式关闭 commands、shell 和 desktop。 |
| Private State | 配置、生命周期记录、租约、Socket、审计和作业归档置于受保护的私有状态。工作区、入口和 Transport 互不嵌套。 |

## 4. Native HTTPS Ingress 与停机归档

Ingress 将原回环 MCP 绑定到空闲专用 daemon 的单条 HTTPS 路由。Serve 受 Tailnet 访问规则控制。Funnel 使用独立的公网授权并显式启用。两者沿用工作区路径 Token。入口按后端身份挑战和原 daemon socket、路由会话核验所有权。在线租期受原 Worker 截止和 Ingress 上限共同约束。撤路由原会话执行，外部不可达由独立客户端验证。

Worker 经核实关闭后，归档 MCP 复用原代次的作业记录，提供收敛的只读工具面。归档 Ingress 使用独立租期，后端停止后由健康检查撤路。自然到期时序仍是 P3 运维边界。 [操作与支持范围](RELEASE_NOTES.md#验收范围与已知边界)
