'use strict';
// This is a LOCAL CLI, not exposed through MCP. Owner decision 2026-10-08: new NON-public workspaces start with shell=true and write=true (run_command runs in a bubblewrap sandbox; not a full security boundary). Public configs always keep shell=false.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { defaultPath, loadConfig } = require('./config.cjs');
const { AuditLog, defaultAuditPath } = require('./audit.cjs');
async function init(rootArgument, name = 'RK3588 project', configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath(),
  auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath(), publicOptions = null) {
  if (publicOptions && (!Number.isInteger(publicOptions.ttlMinutes) || publicOptions.ttlMinutes < 1 || publicOptions.ttlMinutes > 60 ||
      path.resolve(configPath) === path.resolve(defaultPath()))) throw new Error('PUBLIC_CONFIG_REQUIRED: separate config and TTL of 1-60 minutes');
  if (!rootArgument || !path.isAbsolute(rootArgument)) throw new Error('Provide an absolute project root directory');
  const root = await fs.realpath(rootArgument);
  if (!(await fs.stat(root)).isDirectory() || root === path.parse(root).root || root === os.homedir()) throw new Error('Choose a specific project directory, not disk/home');
  if (typeof name !== 'string' || !name.trim() || name.length > 80) throw new Error('Invalid workspace name');
  const configDir = path.resolve(path.dirname(configPath));
  if (configDir === root || configDir.startsWith(root + path.sep)) throw new Error('CONFIG_INVALID: credential directory must be outside workspace');
  const workspace = { id: crypto.randomUUID(), name: name.trim(), root, token: crypto.randomBytes(32).toString('hex'), enabled: true, write: !publicOptions, shell: !publicOptions,
    ...(publicOptions ? { publicReadOnly: true, expiresAt: new Date(Date.now() + publicOptions.ttlMinutes * 60000).toISOString() } : {}) };
  await fs.mkdir(configDir, { recursive: true, mode: 0o700 });
  const realConfigDir = await fs.realpath(configDir);
  if (realConfigDir === root || realConfigDir.startsWith(root + path.sep)) throw new Error('CONFIG_INVALID: credential directory must be outside workspace');
  const audit = new AuditLog(auditPath);
  await audit.checkLocation([root]);
  const body = JSON.stringify({ version: 1, workspaces: [workspace] }, null, 2) + '\n';
  await fs.writeFile(configPath, body, { flag: 'wx', mode: 0o600 });
  await loadConfig(configPath);
  await audit.record({ event: 'config.created', workspaceId: workspace.id });
  return { configPath, id: workspace.id, name: workspace.name, read: true, write: !publicOptions, shell: !publicOptions,
    publicReadOnly: !!publicOptions, expiresAt: workspace.expiresAt };
}
async function initPublic(root, ttlMinutes, name = 'RK3588 short-lived read-only test',
  configPath = process.env.LOCALBRIDGE_CONFIG_PATH, auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath()) {
  if (!configPath || path.resolve(configPath) === path.resolve(defaultPath())) throw new Error('PUBLIC_CONFIG_REQUIRED: use a separate private config path');
  return init(root, name, configPath, auditPath, { ttlMinutes });
}
async function showUrl(port = 6793, configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath(), base = null) {
  if (base !== null && !/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(base)) throw new Error('Invalid public base: https://host required');
  if (base === null && (!Number.isInteger(port) || port < 1 || port > 65535)) throw new Error('Invalid port');
  const prefix = base !== null ? base : 'http://127.0.0.1:' + port;
  const list = await loadConfig(configPath);
  return list.filter(w => w.enabled && (!w.publicReadOnly || Date.parse(w.expiresAt) > Date.now())).map(w => ({ id: w.id, name: w.name, url: prefix + '/mcp/' + w.token }));
}
async function checkRoot(rootArgument, configPath) {
  if (!rootArgument || !path.isAbsolute(rootArgument)) throw new Error('Provide an absolute project root directory');
  const root = await fs.realpath(rootArgument);
  if (!(await fs.stat(root)).isDirectory() || root === path.parse(root).root || root === os.homedir()) throw new Error('Choose a specific project directory, not disk/home');
  const configDir = await fs.realpath(path.dirname(configPath));
  if (configDir === root || configDir.startsWith(root + path.sep)) throw new Error('CONFIG_INVALID: credential directory must be outside workspace');
  return root;
}
// Atomic, validated rewrite of the config: temp file (600) -> loadConfig(temp) -> stale check -> rename.
async function rewriteConfig(configPath, before, config) {
  const temp = configPath + '.tmp-' + crypto.randomUUID();
  try {
    await fs.writeFile(temp, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    await loadConfig(temp);
    const latest = await fs.readFile(configPath);
    if (!latest.equals(before)) throw new Error('STALE_CONFIG: changed during local update');
    await fs.rename(temp, configPath);
  } finally { await fs.unlink(temp).catch(() => {}); }
}
async function addWorkspace(rootArgument, name = 'RK3588 project', configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath(),
  auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath()) {
  if (typeof name !== 'string' || !name.trim() || name.length > 80) throw new Error('Invalid workspace name');
  const workspaces = await loadConfig(configPath);
  if (workspaces.some(w => w.publicReadOnly)) throw new Error('PUBLIC_CONFIG: add workspaces only to the regular config');
  if (workspaces.length >= 24) throw new Error('CONFIG_FULL: 24 workspaces maximum');
  const root = await checkRoot(rootArgument, configPath);
  if (workspaces.some(w => w.root === root)) throw new Error('ALREADY_SHARED: this directory already has a workspace');
  const audit = new AuditLog(auditPath);
  await audit.checkLocation([...workspaces.map(w => w.root), root]);
  const before = await fs.readFile(configPath);
  const config = JSON.parse(before.toString('utf8'));
  const workspace = { id: crypto.randomUUID(), name: name.trim(), root, token: crypto.randomBytes(32).toString('hex'), enabled: true, write: true, shell: true };
  config.workspaces.push(workspace);
  await audit.record({ event: 'config.change.requested', workspaceId: workspace.id, tool: 'add' });
  await rewriteConfig(configPath, before, config);
  await audit.record({ event: 'config.change.completed', workspaceId: workspace.id, tool: 'add' });
  return { id: workspace.id, name: workspace.name, root, read: true, write: true, shell: true };
}
async function listWorkspaces(configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath()) {
  return (await loadConfig(configPath)).map(w => ({ id: w.id, name: w.name, root: w.root, enabled: w.enabled, write: w.write, shell: w.shell, desktop: w.desktop,
    ...(w.publicReadOnly ? { publicReadOnly: true, expiresAt: w.expiresAt } : {}) }));
}
async function removeWorkspace(id, configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath(), auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath()) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error('Invalid workspace id');
  const workspaces = await loadConfig(configPath);
  if (!workspaces.some(w => w.id === id)) throw new Error('Workspace not found');
  if (workspaces.length === 1) throw new Error('LAST_WORKSPACE: use disable instead, or delete the config file locally');
  const audit = new AuditLog(auditPath);
  await audit.checkLocation(workspaces.map(w => w.root));
  const before = await fs.readFile(configPath);
  const config = JSON.parse(before.toString('utf8'));
  config.workspaces = config.workspaces.filter(w => w.id !== id);
  await audit.record({ event: 'config.change.requested', workspaceId: id, tool: 'remove' });
  await rewriteConfig(configPath, before, config);
  await audit.record({ event: 'config.change.completed', workspaceId: id, tool: 'remove' });
  return { id, removed: true };
}
async function modifyWorkspace(id, op, value, configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath(), auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath()) {
  if (!['rotate', 'set-write', 'set-shell', 'set-desktop', 'disable', 'enable'].includes(op) || typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error('Invalid local operation');
  if (['set-write', 'set-shell', 'set-desktop'].includes(op) && typeof value !== 'boolean') throw new Error('Write/shell/desktop setting must be on or off');
  const workspaces = await loadConfig(configPath);
  const target = workspaces.find(w => w.id === id);
  if (!target) throw new Error('Workspace not found');
  if (target.publicReadOnly && ['set-write', 'set-shell', 'set-desktop'].includes(op) && value) throw new Error('PUBLIC_READ_ONLY: write/shell/desktop cannot be enabled');
  if (target.publicReadOnly && ['enable', 'rotate'].includes(op) && Date.parse(target.expiresAt) <= Date.now())
    throw new Error('PUBLIC_EXPIRED: create a new short-lived config');
  const audit = new AuditLog(auditPath);
  await audit.checkLocation(workspaces.map(w => w.root));
  const before = await fs.readFile(configPath);
  const config = JSON.parse(before.toString('utf8'));
  const item = config.workspaces.find(w => w.id === id);
  if (op === 'rotate') item.token = crypto.randomBytes(32).toString('hex');
  if (op === 'set-write') item.write = value;
  if (op === 'set-shell') item.shell = value;
  if (op === 'set-desktop') item.desktop = value;
  if (op === 'disable') item.enabled = false;
  if (op === 'enable') item.enabled = true;
  await audit.record({ event: 'config.change.requested', workspaceId: id, tool: op.replace(/-/g, '_') });
  const temp = configPath + '.tmp-' + crypto.randomUUID();
  try {
    await fs.writeFile(temp, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    const latest = await fs.readFile(configPath);
    if (!latest.equals(before)) throw new Error('STALE_CONFIG: changed during local update');
    await fs.rename(temp, configPath);
  } finally { await fs.unlink(temp).catch(() => {}); }
  await audit.record({ event: 'config.change.completed', workspaceId: id, tool: op.replace(/-/g, '_') });
  return { id, op, enabled: item.enabled, write: item.write, shell: item.shell, desktop: item.desktop === true, tokenChanged: op === 'rotate' };
}
if (require.main === module) {
  (async () => {
    const [action, ...args] = process.argv.slice(2);
    if (action === 'init') {
      const result = await init(args[0], args[1]);
      console.log('Created read-only workspace config (shell enabled by default; NOT a sandbox) at ' + result.configPath + '. Workspace: ' + result.name);
      console.log('The credential was not printed. Run show-url only in a private local terminal.');
    } else if (action === 'init-public') {
      const result = await initPublic(args[0], Number(args[1]));
      console.log('Created separate short-lived read-only config at ' + result.configPath + '. Workspace id: ' + result.id + '. Expires at ' + result.expiresAt + '. Token not printed.');
    } else if (action === 'show-url') {
      const isBase = typeof args[0] === 'string' && args[0].startsWith('https://');
      const urls = await showUrl(isBase || args[0] === undefined ? 6793 : Number(args[0]), undefined, isBase ? args[0] : null);
      for (const item of urls) console.log(item.name + ' [' + item.id + ']: ' + item.url);
      console.log('Keep this bearer URL private. Do not paste it into logs or public repositories.');
    } else if (action === 'add') {
      const r = await addWorkspace(args[0], args[1]);
      console.log('Added workspace ' + r.name + ' [' + r.id + '] for ' + r.root + ' (write=' + r.write + ', shell=' + r.shell + '; commands run in a bubblewrap sandbox when it is installed). Token not printed.');
    } else if (action === 'list') {
      for (const w of await listWorkspaces()) console.log([w.id, 'enabled=' + w.enabled, 'write=' + w.write, 'shell=' + w.shell, 'desktop=' + w.desktop, w.name, w.root].join('  ') + (w.publicReadOnly ? '  public-test expires ' + w.expiresAt : ''));
    } else if (action === 'remove') {
      const r = await removeWorkspace(args[0]);
      console.log('Removed workspace ' + r.id + '. Its MCP address no longer works.');
    } else if (['rotate', 'disable', 'enable', 'set-write', 'set-shell', 'set-desktop'].includes(action)) {
      const toggle = ['set-write', 'set-shell', 'set-desktop'].includes(action);
      if (!args[0] || (toggle && !['on', 'off'].includes(args[1]))) throw new Error('Provide workspace id and, for set-write/set-shell/set-desktop, on|off');
      const result = await modifyWorkspace(args[0], action, toggle ? args[1] === 'on' : undefined);
      console.log('Local workspace change completed: ' + result.op + ' for ' + result.id + '. Enabled=' + result.enabled + ', write=' + result.write + ', shell=' + result.shell + ', desktop=' + result.desktop + '.');
      if (action === 'set-shell' && result.shell) console.log('WARNING: shell is not a full security boundary (bubblewrap sandbox when installed; other home files stay readable). Remote commands run as this Linux user. Turn off with: set-shell ' + result.id + ' off');
      if (action === 'set-desktop' && result.desktop) console.log('WARNING: desktop=true lets remote clients read and operate accessible (GTK) windows on this screen, including the terminal. Turn off with: set-desktop ' + result.id + ' off');
      if (result.tokenChanged) console.log('Old MCP address revoked. Run show-url privately to obtain the replacement.');
    } else {
      throw new Error('Usage: node src/setup.cjs init /absolute/project/path [name] | add /absolute/project/path [name] | list | remove WORKSPACE_ID | init-public /absolute/test/path TTL_MINUTES (requires separate LOCALBRIDGE_CONFIG_PATH) | show-url [port|https://tunnel-host] | rotate|disable|enable WORKSPACE_ID | set-write|set-shell|set-desktop WORKSPACE_ID on|off');
    }
  })().catch(e => { console.error('Setup refused: ' + e.message); process.exitCode = 1; });
}
module.exports = { init, initPublic, showUrl, modifyWorkspace, addWorkspace, listWorkspaces, removeWorkspace };
