# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **Linux-MCP-Bridge**, please **do not** open a public issue with exploit details or sensitive tokens.

Instead, report it privately to the repository maintainer via GitHub Security Advisories (`Security` -> `Advisories` -> `Report a vulnerability` on `AlisonNi/Linux-MCP-Bridge`).

Please include:
- A clear description of the issue and affected component (`src/`, `scripts/lb`, etc.).
- Minimal reproduction steps.
- Any relevant OS / Node.js / `bubblewrap` version details.

## Security Boundaries by Design

- **Loopback by default**: The MCP server binds only to `127.0.0.1:6793` and rejects browser requests carrying an `Origin` header.
- **Bearer URL tokens**: Workspace URLs (`/mcp/<64-hex-token>`) are bearer credentials. Never commit them, log them, or paste them into public chats. Rotate compromised tokens immediately via `./scripts/lb rotate <ID>`.
- **Public tunnels**: All public modes (`--public`, `--funnel`, `--named`) require interactive `PUBLIC` confirmation and preflight permission checks. `--public` (Cloudflare Quick Tunnel) and `--funnel` (Tailscale Funnel) enforce a hard 1–72 hour auto-stop deadline (default 12 hours). `--named` (Cloudflare Named Tunnel) accepts 1–72 hours or `0` (default `0`), meaning it stays open until you manually run `./scripts/lb stop` or `./scripts/lb panic`. Always stop public tunnels promptly when finished, and use `./scripts/lb panic` for immediate teardown.
- **Command sandbox**: `shell=false` (default) enforces `bubblewrap` with a read-only host view, empty `--tmpfs` over common credential directories, and per-command `/tmp`. `shell=true` runs host Bash as the service user and must only be enabled when explicitly trusted.
- **Opt-in extensions**: Linux observation, build profiles, RK3588 hardware tests, and the experimental Worker backend are all off by default and fail closed.
