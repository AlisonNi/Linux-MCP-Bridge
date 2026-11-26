#!/usr/bin/env bash
# Release acceptance for LocalBridge Linux. Writes a report OUTSIDE the project; masks 64-hex strings (tokens).
# Usage:
#   scripts/release-check.sh                    npm run test:serial + npm run check + bridge-check local (service must be running)
#   scripts/release-check.sh --skip-service     same, without bridge-check (no service running)
#   scripts/release-check.sh --concurrent       use default concurrent `npm test` instead of `npm run test:serial`
#   scripts/release-check.sh --with-desktop gedit   also run desktop-check for a GTK app (graphical session needed)
# bridge-check local leaves one test command running on purpose; afterwards run: node scripts/bridge-check.cjs after-panic
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2
SKIP_SERVICE=0
TEST_MODE="serial"
DESKTOP_APP=""
while [ $# -gt 0 ]; do
  case "$1" in
    --skip-service) SKIP_SERVICE=1; shift ;;
    --concurrent) TEST_MODE="concurrent"; shift ;;
    --serial) TEST_MODE="serial"; shift ;;
    --with-desktop) DESKTOP_APP="${2:-}"; [ -n "$DESKTOP_APP" ] || { echo "--with-desktop needs an app name"; exit 2; }; shift 2 ;;
    *) echo "unknown option: $1"; exit 2 ;;
  esac
done
REPORT_DIR="$HOME/.local/state/localbridge-linux/release-checks"
mkdir -p "$REPORT_DIR" && chmod 700 "$REPORT_DIR"
STAMP=$(date +%Y%m%d-%H%M%S)
REPORT="$REPORT_DIR/release-$STAMP.txt"
FAILS=0
GIT_BRANCH=$(git branch --show-current 2>/dev/null || echo "unknown")
GIT_SHA=$(git rev-parse --short HEAD 2>/dev/null || echo "unknown")
mask() { sed -E 's/[a-f0-9]{64}/<redacted>/g'; }
note() { echo "$*" | tee -a "$REPORT"; }
step() {  # step NAME COMMAND...
  local name="$1"; shift
  local log="$REPORT_DIR/$STAMP-$(echo "$name" | tr ' /:' '___').log"
  local rc=0
  echo "== $name"
  "$@" 2>&1 | mask > "$log"
  rc=${PIPESTATUS[0]}
  if [ "$rc" -eq 0 ]; then
    note "PASS  $name (exit 0)"
  else
    note "FAIL  $name (exit $rc, log: $log)"
    FAILS=$((FAILS + 1))
  fi
  if [ "$name" = "npm run test:serial" ] || [ "$name" = "npm test" ]; then
    local summary
    summary=$(grep -E '^ℹ (tests|pass|fail|cancelled|skipped|todo|duration_ms) ' "$log" | tr '\n' ' ' | sed -E 's/[[:space:]]+$//')
    [ -n "$summary" ] && note "      summary: $summary"
  fi
  tail -n 12 "$log" | sed -E 's/[[:space:]]+$//; s/^./      &/' >> "$REPORT"
}
: > "$REPORT"
note "LocalBridge release check $STAMP"
note "project: $(pwd)"
note "git: ${GIT_BRANCH}@${GIT_SHA}"
if [ "$TEST_MODE" = "serial" ]; then
  note "test_mode: serial (cmd: npm run test:serial; serial pass does NOT equal concurrent pass or fix runtime races)"
  step "npm run test:serial" npm run test:serial
else
  note "test_mode: concurrent (cmd: npm test)"
  step "npm test" npm test
fi
step "npm run check" npm run check
if [ "$SKIP_SERVICE" -eq 0 ]; then
  if ss -ltn 2>/dev/null | grep -q '127.0.0.1:6793'; then
    step "bridge-check local" node scripts/bridge-check.cjs local
  else
    note "FAIL  bridge-check local   (service not listening on 127.0.0.1:6793; run: scripts/lb start, or use --skip-service)"
    FAILS=$((FAILS + 1))
  fi
else
  note "SKIP  bridge-check local   (--skip-service)"
fi
if [ -n "$DESKTOP_APP" ]; then
  step "desktop-check $DESKTOP_APP" node scripts/desktop-check.cjs "$DESKTOP_APP"
else
  note "SKIP  desktop-check        (add --with-desktop APP to run it)"
fi
note "sha256 of key files:"
sha256sum src/*.cjs test/*.cjs scripts/lb 2>/dev/null | awk '{print "      " substr($1,1,16) "  " $2}' >> "$REPORT"
if [ "$FAILS" -eq 0 ]; then note "RESULT: PASS"; else note "RESULT: FAIL ($FAILS failed step(s))"; fi
note "report: $REPORT"
DOC="docs/RELEASE_CHECKLIST.md"
if [ -f "$DOC" ] && grep -q '<!-- AUTO-RESULT -->' "$DOC"; then
  line=$(grep -n '<!-- AUTO-RESULT -->' "$DOC" | head -1 | cut -d: -f1)
  { head -n "$line" "$DOC"; echo ""; echo '```text'; cat "$REPORT"; echo '```'; } > "$DOC.tmp" && mv "$DOC.tmp" "$DOC"
  echo "updated $DOC"
fi
[ "$FAILS" -eq 0 ]
