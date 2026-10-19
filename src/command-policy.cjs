'use strict';
// v1 shell was an execution enable switch. v2 separates enable from host access.
function commandPolicy(workspace) {
  const modern = typeof workspace?.commands === 'boolean';
  const enabled = modern ? workspace.commands : workspace?.shell === true;
  const host = modern && workspace.shell === true;
  return { enabled, host: enabled && host, mode: !enabled ? 'disabled' : host ? 'host' : 'sandbox' };
}
function upgradeConfig(config) {
  if (config.version === 2) return config;
  if (config.version !== 1) throw new Error('CONFIG_INVALID: unsupported config version');
  return { ...config, version: 2, workspaces: config.workspaces.map(w => ({ ...w, commands: w.shell === true, shell: false })) };
}
module.exports = { commandPolicy, upgradeConfig };
