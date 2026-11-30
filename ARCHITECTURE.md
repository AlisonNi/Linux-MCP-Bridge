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
