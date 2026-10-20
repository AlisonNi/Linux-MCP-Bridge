'use strict';
// Read-only local preflight. No lease, daemon startup, login or public route creation.
const { Funnel } = require('../src/funnel.cjs');
const { loadConfig } = require('../src/config.cjs');
const fs = require('node:fs/promises');
async function checkFunnel(options = {}) {
  const workspaces = await loadConfig(options.workspaceConfig);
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
  return funnel.prepare({ managedOwner });
}
if (require.main === module) checkFunnel({ executable: process.env.LB_TAILSCALE, socketPath: process.env.LB_TAILSCALE_SOCKET,
  workspaceConfig: process.env.LOCALBRIDGE_CONFIG_PATH,
  ...(process.argv[2] === '--managed-restart' ? { managedStatusPath: process.argv[3], managedPid: Number(process.argv[4]) } : {}) }).then(() => {
  console.log('Funnel preflight: private daemon, route ownership and credential scope checked; no public changes applied.');
}).catch(e => {
  const code = /^FUNNEL_[A-Z_]+$/.test(e.message) ? e.message : 'FUNNEL_CONFIGURATION_UNVERIFIED';
  console.error('FUNNEL_PREFLIGHT_FAILED: ' + code + '; inspect explicit private CLI/socket, owner and Serve rules. No service was changed.');
  process.exitCode = 1;
});
module.exports = { checkFunnel };
