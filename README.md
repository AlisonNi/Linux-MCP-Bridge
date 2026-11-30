# LocalBridge Linux / RK3588

> Workspace-scoped MCP (Model Context Protocol) bridge for Linux `aarch64` (RK3588), exposing authorized project directories, bounded Linux observation/builds, and isolated RK3588 hardware tests to remote AI assistants (ChatGPT, Arena, etc.) over HTTPS.

---

## Three Core Tracks

| Track | Capabilities | Default State |
|---|---|---|
| **1. Coding MCP** | Directory listing, glob/regex search, line-paged UTF-8 reads (with SHA-256 versions), version-checked writes & patches, read-only Git (`status`/`diff`), sandboxed `run_command` (bubblewrap) with workspace-scoped async jobs & bounded result archive, read-only Skills, optional X11 + AT-SPI desktop control | Enabled per workspace (`write`/`commands` opt-in; `shell`/`desktop` off by default) |
| **2. General Linux MCP** | Bounded host observation (`list_capabilities`, `inspect_environment`), allowlisted systemd unit status & current-boot journal (`query_diagnostics`), offline sandboxed build profiles (`run_build`) with ELF/receipt verification | **Off by default** (private v2 workspace opt-in; omitted on public ingress) |
| **3. Embedded Linux / RK3588 MCP** | Unified `run_hardware_test` for V4L2 (`/dev/video*`), RKNN (`/dev/dri/renderD*`), and RGA (`/dev/rga`) with sysfs/TOCTOU/cleanup verification, lock-group quarantine, and capability verification states (`not_tested` / `verified` / `expired`) | **Off by default** (private v2 workspace + explicit `LOCALBRIDGE_RK3588_HARDWARE=1` opt-in; fail-closed) |

Default command execution uses in-process **ordinary Jobs** (`commandPersistence=memory`). The isolated Worker backend is **experimental and strictly opt-in** (`LOCALBRIDGE_WORKER_BACKEND=1`).

---

## Requirements

- **OS / Arch**: Linux `aarch64` (verified on RK3588 / Ubuntu 20.04.6 LTS; Coding & Linux tracks also verified on `x86_64`).
- **Node.js**: **>= 24** (verified on `v24.21.0`).
- **Sandbox**: `bubblewrap` (`bwrap`) required for sandboxed `run_command` (`shell=false`) and `run_build`.
- **Remote Tunnel (optional)**: Tailscale Funnel (private userspace `tailscaled`, fixed `*.ts.net` hostname) or `cloudflared` (Quick / Named Tunnel).
- **Desktop Control (optional)**: X11 session + system `python3`, `python3-gi`, `gir1.2-atspi-2.0`, `gir1.2-gtk-3.0`.

---

## Quick Start

```bash
# 1. Install runtime dependencies
npm ci --omit=dev

# 2. Register your first workspace (absolute path to a project directory)
./scripts/lb init /path/to/your/project my-project

# 3. Start locally (loopback 127.0.0.1:6793 only)
./scripts/lb start
./scripts/lb status

# 4. Or expose temporarily over HTTPS (requires interactive "PUBLIC" confirmation)
./scripts/lb start --public 2        # Cloudflare Quick Tunnel (2 hours)
./scripts/lb show-url <WORKSPACE_ID> # Print full https://.../mcp/<token> URL

# 5. Stop or emergency panic stop
./scripts/lb stop
./scripts/lb panic
```

In ChatGPT / Arena **Add Custom MCP Server**, paste the full HTTPS URL (`/mcp/<token>`) and select **No authentication** (the token in the URL path is the bearer credential). Never open the URL directly in a browser or paste tokens into chat.

---

## Security Model

- **Loopback by default**: listens only on `127.0.0.1:6793`; browser requests with an `Origin` header are rejected.
- **Per-workspace isolation**: each workspace has an independent 64-hex token and explicit permissions (`enabled`, `write`, `commands`, `shell`, `desktop`). MCP tools cannot modify permissions.
- **Fail-closed boundaries**:
  - Public tunnels require interactive `PUBLIC` confirmation, a hard deadline (1–72 hours), and preflight checks (`0700` workspace, no symlinks or group/world-writable runtime files).
  - Sandbox mode (`shell=false`) mounts the host read-only, masks credential directories (`~/.ssh`, `~/.gnupg`, etc.) with empty `--tmpfs`, and gives each command a private `/tmp` and `/dev/shm`.
  - Linux observation, build profiles, and RK3588 hardware tests are off by default and never registered on public ingress.
  - Audit logs record metadata (`tool`, `workspaceId`, `requestId`, `outcome`, latency) without tokens, file contents, or command output.

---

## Documentation

- [BEGINNER_GUIDE.md](BEGINNER_GUIDE.md) — Step-by-step setup, remote access (Tailscale Funnel / Cloudflare), and daily workflow.
- [COMMANDS.md](COMMANDS.md) — Complete `scripts/lb` CLI reference, `workspaces.json` opt-in schemas, and environment variables.
- [ARCHITECTURE.md](ARCHITECTURE.md) — Three-track architecture, MCP tool inventory, and isolation boundaries.
- [LICENSE](LICENSE) — MIT License.
