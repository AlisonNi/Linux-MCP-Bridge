'use strict';
// Synthetic transient-unit fixture. No Tailscale/cloudflared imports or public mode.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
async function main() {
  const [mode, base] = process.argv.slice(2);
  const parent = path.join(os.homedir(), '.local/state/localbridge-linux');
  if (!['idle', 'mcp'].includes(mode) || typeof base !== 'string' || path.dirname(base) !== parent ||
      !/^dependency-check-[a-f0-9-]{36}$/.test(path.basename(base))) throw new Error('FIXTURE_SCOPE_INVALID');
  const st = await fs.lstat(base);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid() || st.mode & 0o077 || await fs.realpath(base) !== base)
    throw new Error('FIXTURE_SCOPE_INVALID');
  if (mode === 'idle') { setInterval(() => {}, 1000); return; }
  const configPath = path.join(base, 'config.json');
  const raw = JSON.parse(await fs.readFile(configPath, 'utf8'));
  const w = raw.workspaces?.[0];
  if (raw.version !== 2 || raw.workspaces.length !== 1 || w.root !== path.join(base, 'project') ||
      !w.enabled || w.write !== false || w.commands !== false || w.shell !== false || w.desktop !== false)
    throw new Error('FIXTURE_CONFIG_INVALID');
  const { runBridge } = require('../../src/bridge.cjs');
  const bridge = await runBridge({ configPath, auditPath: path.join(base, 'audit.jsonl'),
    statusPath: path.join(base, 'status.json'), port: 0, tunnel: false });
  let closing = false;
  const stop = async () => { if (closing) return; closing = true; await bridge.stop(); process.exit(0); };
  process.once('SIGTERM', () => { void stop(); }); process.once('SIGINT', () => { void stop(); });
}
main().catch(() => { console.error('SYNTHETIC_DEPENDENCY_FIXTURE_FAILED'); process.exitCode = 1; });
