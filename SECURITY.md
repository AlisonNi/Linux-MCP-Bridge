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
- **Bearer URL tokens**: Workspace URLs (`/mcp/<64-hex-token>`) are bearer credentials. Never commit them, log them, or paste them into public chats. Rotate compromised tokens immediately via `./scripts/lb rotate "$WORKSPACE_ID"`.
- **Ordinary Jobs public tunnels**: The public modes (`--public`, `--funnel`, `--named`) require interactive `PUBLIC` confirmation and preflight permission checks. `--public` (Cloudflare Quick Tunnel) and `--funnel` (Tailscale Funnel) enforce a hard 1–72 hour auto-stop deadline (default 12 hours). `--named` (Cloudflare Named Tunnel) accepts 1–72 hours or `0` (default `0`), meaning it stays open until you manually run `./scripts/lb stop` or `./scripts/lb panic`. Always stop public tunnels promptly when finished, and use `./scripts/lb panic` for immediate teardown.
- **Native HTTPS Ingress**: A single enabled workspace and a dedicated idle Tailscale daemon are required. Serve is Tailnet-only. Funnel requires explicit `--transport funnel` and `--ack I_UNDERSTAND_ISOLATED_NATIVE_HTTPS_INGRESS`; use `--https-port 443 --allow-port-443` only when explicitly authorized. Keep the MCP URL private because its path contains the workspace token. Stop the route with `native-https-stop` and verify unreachability from an independent client on the appropriate network. See [Native HTTPS operations](COMMANDS.md#native-https-入口).
- **Command sandbox**: `shell=false` (default) enforces `bubblewrap` with a read-only host view, empty `--tmpfs` over common credential directories, and per-command `/tmp`. `shell=true` runs host Bash as the service user and must only be enabled when explicitly trusted.
- **Opt-in extensions**: Linux observation, build profiles, RK3588 hardware tests, and the experimental Worker backend are all off by default and fail closed.


### Native Workspace Trust

Private, Group Read and Trusted Group govern filesystem access separately from transport authorization. The two shared policies disable commands, host shell and desktop access. Group Read also disables write. Trusted Group with write enabled permits exclusive creation at the workspace root under the configured GID, owners and ACL. Remote archive access requires a verified shutdown and a Private workspace. The archive exposes read-only tools. Local route cleanup and independent client reachability are verified separately. [Workspace policy and cleanup](COMMANDS.md#共享工作区权限)
