'use strict';
// Read-only local preflight. No lease, daemon startup, login or public route creation.
const { Funnel } = require('../src/funnel.cjs');
const { loadConfig } = require('../src/config.cjs');
const { captureWorkspace } = require('../src/public.cjs');
const fs = require('node:fs/promises');
const { setTimeout: delay } = require('node:timers/promises');
async function checkFunnel(options = {}) {
  const workspaces = await loadConfig(options.workspaceConfig, { allowSharedWorkspace: true });
  for (const w of workspaces) {
    if (w.enabled && w.filesystemTrust)
      await captureWorkspace(w);
  }
  const funnel = new Funnel(() => {}, { ...options, workspaceRoots: workspaces.map(w => w.root) });
  let managedOwner = null;
  if (options.managedStatusPath) {
    const st = await fs.lstat(options.managedStatusPath);
    if (!st.isFile() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o077) || st.size > 65536)
      throw new Error('FUNNEL_RESTART_STATUS_UNVERIFIED');
    const status = JSON.parse(await fs.readFile(options.managedStatusPath, 'utf8'));
    if (status.pid !== options.managedPid || status.state !== 'running' || status.tunnel?.mode !== 'funnel')
      throw new Error('FUNNEL_RESTART_STATUS_UNVERIFIED');
    managedOwner = { pid: status.pid, port: status.port };
  }
  const deadline = performance.now() + (options.daemonWaitMs ?? 0);
  for (;;) {
    try {
      return await funnel.prepare({ managedOwner });
    } catch (error) {
      const remaining = deadline - performance.now();
      if (error.message !== 'FUNNEL_DAEMON_NOT_READY' || remaining <= 0) throw error;
      await delay(Math.min(500, remaining));
      if (performance.now() >= deadline) throw error;
    }
  }
}
if (require.main === module) checkFunnel({ executable: process.env.LB_TAILSCALE, socketPath: process.env.LB_TAILSCALE_SOCKET,
  workspaceConfig: process.env.LOCALBRIDGE_CONFIG_PATH,
  daemonWaitMs: process.env.LB_FUNNEL_WAIT_FOR_DAEMON === '1' ? 30_000 : 0,
  ...(process.argv[2] === '--managed-restart' ? { managedStatusPath: process.argv[3], managedPid: Number(process.argv[4]) } : {}) }).then(() => {
  console.log('Funnel preflight: private daemon, route ownership and credential scope checked; no public changes applied.');
}).catch(e => {
  const code = /^FUNNEL_[A-Z_]+$/.test(e.message) ? e.message : 'FUNNEL_CONFIGURATION_UNVERIFIED';
  const detail = code === 'FUNNEL_DAEMON_NOT_READY'
    ? 'the private Tailscale daemon must report BackendState=Running and Self.Online=true'
    : 'inspect explicit private CLI/socket, owner and Serve rules';
  console.error('FUNNEL_PREFLIGHT_FAILED: ' + code + '; ' + detail + '. No service was changed.');
  process.exitCode = 1;
});
module.exports = { checkFunnel };
