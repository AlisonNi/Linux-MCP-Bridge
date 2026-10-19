'use strict';
// Local, offline validation. Never echo cloudflared output (it may contain credentials).
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { namedOptions } = require('../src/tunnel.cjs');
const { loadConfig } = require('../src/config.cjs');
async function checkNamed({ baseUrl, configPath, tunnelName, executable, workspaceConfig } = {}) {
  const named = namedOptions({ baseUrl, configPath, tunnelName });
  for (const workspace of await loadConfig(workspaceConfig)) {
    const relative = path.relative(workspace.root, named.configPath);
    if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative)))
      throw new Error('NAMED_CONFIG_IN_WORKSPACE: use private local configuration outside shared roots');
  }
  const checked = spawnSync(executable, ['tunnel', '--config', named.configPath, 'ingress', 'validate'],
    { stdio: 'ignore', timeout: 10000 });
  if (checked.error || checked.status !== 0) throw new Error('NAMED_INGRESS_INVALID: check the private configuration locally');
  return named;
}
if (require.main === module) checkNamed({ baseUrl: process.env.LB_PUBLIC_BASE, configPath: process.env.LB_NAMED_CONFIG,
  tunnelName: process.env.LB_TUNNEL_NAME, executable: process.env.LB_CLOUDFLARED,
  workspaceConfig: process.env.LOCALBRIDGE_CONFIG_PATH })
  .then(() => console.log('Named tunnel configuration: local permissions and ingress syntax checked (no network probe).'))
  .catch(() => { console.error('NAMED_PREFLIGHT_FAILED: provide HTTPS base, tunnel name, private config and valid ingress outside shared roots; no service was changed.'); process.exitCode = 1; });
module.exports = { checkNamed };
