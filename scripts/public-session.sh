#!/usr/bin/env bash
# LocalBridge-Linux one-command short-lived READ-ONLY public session (RK3588).
# Usage:  scripts/public-session.sh [-w /absolute/workspace] [-t TTL_MINUTES]
#   -w  workspace to share read-only (default: ~/mcp/lb-public-trial-20260928)
#       a non-default workspace requires a secret-file scan (must be clean) and typed confirmation
#   -t  TTL in minutes, 1-60 (default 30)
# What it does: preflight -> Quick Tunnel (background) -> fresh config with new token -> server on 127.0.0.1
#   -> local read-only check -> prints ONE full URL (token shown on screen only, never written to files)
#   -> waits; on Ctrl+C / expiry / any error: disable -> stop server & tunnel -> audit token check -> delete config.
# Env overrides: LB_NODE_DIR, LB_CLOUDFLARED, LB_PORT (default 6793), LB_TUNNEL_WAIT (seconds, default 60)
set -euo pipefail
umask 077

DEFAULT_WS="$HOME/mcp/lb-public-trial-20260928"
WS="$DEFAULT_WS"; TTL=30
while getopts ':w:t:h' opt; do
  case "$opt" in
    w) WS="$OPTARG" ;;
    t) TTL="$OPTARG" ;;
    h) sed -n '2,11p' "$0"; exit 0 ;;
    *) echo "STOP: unknown option; use -h"; exit 2 ;;
  esac
done
[[ "$TTL" =~ ^[0-9]+$ ]] && (( TTL >= 1 && TTL <= 60 )) || { echo "STOP: TTL must be 1-60"; exit 2; }
[[ "$WS" = /* ]] || { echo "STOP: workspace must be an absolute path"; exit 2; }

PROJECT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
NODE_DIR="${LB_NODE_DIR:-$HOME/.local/opt/node-v24.21.0-linux-arm64}"
CFD="${LB_CLOUDFLARED:-$HOME/.local/opt/cloudflared-2026.9.3/cloudflared}"
PORT="${LB_PORT:-6793}"
TUNNEL_WAIT="${LB_TUNNEL_WAIT:-60}"
export PATH="$NODE_DIR/bin:$PATH"; hash -r
TS="$(date +%Y%m%d-%H%M%S)"
STATE="$HOME/.local/state/localbridge-linux"
SESS="$STATE/sessions"
export LOCALBRIDGE_CONFIG_PATH="$HOME/.config/localbridge-linux/public-session-$TS.json"
export LOCALBRIDGE_AUDIT_PATH="$STATE/public-session-$TS-audit.jsonl"
CFLOG="$SESS/cloudflared-$TS.log"
SRVLOG="$SESS/server-$TS.log"
CF_PID=""; SRV_PID=""; WID=""; TOKEN=""; CLEANED=0

say() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
listening() { ss -ltn 2>/dev/null | grep -Eq "127\.0\.0\.1:$PORT([^0-9]|$)"; }

cleanup() {
  [ "$CLEANED" = 1 ] && return; CLEANED=1
  trap - INT TERM EXIT
  if [ -z "$WID$SRV_PID$CF_PID" ]; then say "nothing was started; nothing to clean up"; return; fi
  echo; say "cleanup: revoking and stopping ..."
  if [ -n "$WID" ] && [ -f "$LOCALBRIDGE_CONFIG_PATH" ]; then
    (cd "$PROJECT" && node src/setup.cjs disable "$WID" >/dev/null 2>&1) && say "disabled workspace $WID" || say "WARN: disable failed (config expires anyway)"
  fi
  # background jobs ignore SIGINT in non-interactive bash, so use SIGTERM
  for pid in "$SRV_PID" "$CF_PID"; do
    [ -n "$pid" ] && kill -TERM "$pid" 2>/dev/null || true
  done
  for _ in $(seq 1 20); do
    { [ -z "$SRV_PID" ] || ! kill -0 "$SRV_PID" 2>/dev/null; } && { [ -z "$CF_PID" ] || ! kill -0 "$CF_PID" 2>/dev/null; } && break
    sleep 0.5
  done
  for pid in "$SRV_PID" "$CF_PID"; do
    [ -n "$pid" ] && kill -KILL "$pid" 2>/dev/null || true
  done
  { wait $SRV_PID $CF_PID; } 2>/dev/null || true
  if [ -n "$SRV_PID" ]; then
    if listening; then say "WARN: port $PORT still listening"; else say "port $PORT: NO LISTEN"; fi
  fi
  if [ -n "$CF_PID" ]; then
    if kill -0 "$CF_PID" 2>/dev/null; then say "WARN: tunnel process still alive"; else say "tunnel: stopped"; fi
  fi
  if [ -f "$LOCALBRIDGE_AUDIT_PATH" ]; then
    hits=0; [ -n "$TOKEN" ] && hits=$(grep -c -F -- "$TOKEN" "$LOCALBRIDGE_AUDIT_PATH" || true)
    say "audit: $(wc -l < "$LOCALBRIDGE_AUDIT_PATH") lines, token hits=$hits ($LOCALBRIDGE_AUDIT_PATH)"
  fi
  if [ -n "$TOKEN" ]; then
    for f in "$CFLOG" "$SRVLOG"; do
      [ -f "$f" ] && grep -q -F -- "$TOKEN" "$f" && say "WARN: token found in $f"
    done
  fi
  TOKEN=""
  if [ -f "$LOCALBRIDGE_CONFIG_PATH" ]; then rm -f -- "$LOCALBRIDGE_CONFIG_PATH" && say "config deleted"; fi
  say "session ended. The URL is now dead (404 / unreachable)."
}
trap cleanup INT TERM EXIT

# ---------- 1. prechecks (read-only) ----------
say "project: $PROJECT"
[ -x "$NODE_DIR/bin/node" ] || { echo "STOP: node not found at $NODE_DIR"; exit 1; }
[ -x "$CFD" ] || { echo "STOP: cloudflared not found at $CFD"; exit 1; }
say "node $(node -v), $("$CFD" --version 2>&1 | head -n 1)"
listening && { echo "STOP: port $PORT already in use"; exit 1; }
pgrep -x cloudflared >/dev/null && { echo "STOP: another cloudflared is running"; exit 1; }
for d in "$HOME/.cloudflared" "$HOME/.cloudflare-warp" "$HOME/cloudflare-warp" /etc/cloudflared /usr/local/etc/cloudflared; do
  for f in config.yml config.yaml; do [ -e "$d/$f" ] && { echo "STOP: $d/$f exists (quick tunnels may not work)"; exit 1; }; done
done
[ -d "$WS" ] && [ ! -L "$WS" ] || { echo "STOP: workspace missing or symlink: $WS"; exit 1; }
WS="$(cd "$WS" && pwd -P)"

if [ "$WS" != "$(cd "$DEFAULT_WS" 2>/dev/null && pwd -P || echo "$DEFAULT_WS")" ]; then
  say "non-default workspace: scanning for secret-like files ..."
  hits="$(find "$WS" \( -name node_modules -o -name .git \) -prune -o -type f \( -iname '.env' -o -iname '.env.*' -o -iname '*.pem' -o -iname '*.key' -o -iname '*.p12' -o -iname '*.pfx' -o -iname 'id_rsa*' -o -iname 'id_ed25519*' -o -iname '.npmrc' -o -iname '.netrc' -o -iname '.git-credentials' -o -iname '*credential*' -o -iname '*secret*' -o -iname '*.kdbx' -o -path '*/.ssh/*' \) -print 2>/dev/null | head -n 50)"
  khits="$(grep -rIl --exclude-dir=node_modules --exclude-dir=.git -E 'BEGIN [A-Z ]*PRIVATE KEY|AKIA[0-9A-Z]{16}|ghp_[0-9A-Za-z]{36}|sk-[0-9A-Za-z]{20,}|xox[baprs]-[0-9A-Za-z-]{10,}' "$WS" 2>/dev/null | head -n 50 || true)"
  ghits="$(find "$WS" -path '*/node_modules' -prune -o -type f -path '*/.git/config' -print 2>/dev/null | xargs -r grep -lE '://[^/@[:space:]]+:[^/@[:space:]]+@' 2>/dev/null || true)"
  if [ -n "$hits$khits$ghits" ]; then
    echo "STOP: possible secrets found (move them out or choose another workspace):"; printf '%s\n' "$hits" "$khits" "$ghits" | sed '/^$/d'; exit 1
  fi
  say "secret scan: clean"
  echo "You are about to share READ-ONLY over the public internet for $TTL minutes: $WS"
  read -r -p "Type SHARE-READ-ONLY to continue: " ans
  [ "$ans" = "SHARE-READ-ONLY" ] || { echo "STOP: not confirmed"; exit 1; }
fi

say "preflight (permissions) ..."
(cd "$PROJECT" && node -e "require('./src/public.cjs').assertPublicReady({ workspaceRoot: process.argv[1] }).then(() => console.log('PUBLIC_READY true')).catch(e => { console.log('NOT READY: ' + e.message); process.exit(1) })" "$WS") \
  || { echo "STOP: fix permissions first (docs/PUBLIC_PERMISSIONS_PLAN.md)"; exit 1; }
mkdir -p "$SESS"; chmod 700 "$STATE" "$SESS"

# ---------- 2. tunnel first (so the TTL is not wasted) ----------
say "starting Quick Tunnel ..."
"$CFD" tunnel --no-autoupdate --url "http://127.0.0.1:$PORT" > "$CFLOG" 2>&1 &
CF_PID=$!
HOST=""
for _ in $(seq 1 "$TUNNEL_WAIT"); do
  HOST="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$CFLOG" | head -n 1 || true)"
  [ -n "$HOST" ] && break
  kill -0 "$CF_PID" 2>/dev/null || break
  sleep 1
done
if [ -z "$HOST" ]; then echo "STOP: tunnel did not come up; last log lines:"; tail -n 20 "$CFLOG"; exit 1; fi
say "tunnel: $HOST"

# ---------- 3. fresh config + server ----------
out="$(cd "$PROJECT" && node src/setup.cjs init-public "$WS" "$TTL")"
WID="$(printf '%s' "$out" | grep -oE 'Workspace id: [A-Za-z0-9_-]+' | awk '{print $3}')"
EXP="$(printf '%s' "$out" | grep -oE 'Expires at [^ ]+' | awk '{print $3}' | sed 's/\.$//')"
[ -n "$WID" ] && [ -n "$EXP" ] || { echo "STOP: init-public failed: $out"; exit 1; }
say "config created: id $WID, expires $EXP ($(date -d "$EXP" '+%H:%M:%S local' 2>/dev/null || echo "$EXP"))"
(cd "$PROJECT" && LOCALBRIDGE_PORT="$PORT" LOCALBRIDGE_PUBLIC_ACK=I_UNDERSTAND_SHORT_LIVED_READ_ONLY exec node src/server.cjs) > "$SRVLOG" 2>&1 &
SRV_PID=$!
for _ in $(seq 1 40); do grep -q 'listening on 127.0.0.1' "$SRVLOG" && break; kill -0 "$SRV_PID" 2>/dev/null || break; sleep 0.5; done
grep -q 'listening on 127.0.0.1' "$SRVLOG" || { echo "STOP: server did not start:"; tail -n 20 "$SRVLOG"; exit 1; }
say "server: listening on 127.0.0.1:$PORT (loopback only)"

# ---------- 4. local read-only check; obtain token in memory ----------
TOKEN="$(cd "$PROJECT" && node -e "
const { loadConfig } = require('./src/config.cjs');
(async () => {
  const ws = await loadConfig(); if (ws.length !== 1) throw new Error('expected exactly one workspace');
  const w = ws[0]; if (!w.publicReadOnly || w.write || w.shell) throw new Error('not a read-only public workspace');
  const url = 'http://127.0.0.1:' + process.argv[1] + '/mcp/' + w.token;
  const H = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  let r = await fetch(url, { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'public-session-check', version: '1' } } }) });
  if (r.status !== 200) throw new Error('initialize HTTP ' + r.status);
  const sid = r.headers.get('mcp-session-id'); const S = { ...H, 'Mcp-Session-Id': sid };
  r = await fetch(url, { method: 'POST', headers: S, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'write_file', arguments: { path: '.lb-probe', content: 'x', expectedVersion: 'new' } } }) });
  const d = await r.json(); if (!d.result || d.result.isError !== true) throw new Error('write was not denied');
  await fetch(url, { method: 'DELETE', headers: { Accept: H.Accept, 'Mcp-Session-Id': sid } });
  process.stdout.write(w.token);
})().catch(e => { console.error('LOCAL CHECK FAIL: ' + e.message); process.exit(1); });
" "$PORT")" || { echo "STOP: local check failed"; exit 1; }
say "local check: read-only OK, write denied"

# ---------- 5. wait until reachable through the tunnel ----------
ok=0
for _ in $(seq 1 "$TUNNEL_WAIT"); do
  code="$(curl -s -o /dev/null -m 5 -w '%{http_code}' "$HOST/healthz" || true)"
  [ "$code" = 200 ] && { ok=1; break; }
  sleep 1
done
[ "$ok" = 1 ] && say "public healthz: 200" || say "WARN: public healthz not reachable yet (DNS may need a few more seconds)"

# ---------- 6. hand over ----------
echo
echo "================ SEND THIS ONE LINE TO THE ASSISTANT ================"
echo "$HOST/mcp/$TOKEN"
echo "===================================================================="
echo "Read-only, expires $EXP. Press Ctrl+C here to end the session early."
echo
END_EPOCH="$(date -d "$EXP" +%s 2>/dev/null || echo $(( $(date +%s) + TTL * 60 )))"
while :; do
  now="$(date +%s)"
  (( now >= END_EPOCH )) && { say "TTL reached"; break; }
  kill -0 "$SRV_PID" 2>/dev/null || { say "WARN: server exited"; break; }
  kill -0 "$CF_PID" 2>/dev/null || { say "WARN: tunnel exited"; break; }
  sleep 5
done
exit 0
