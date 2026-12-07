'use strict';
// Local-only administration. v2 defaults: commands=true, shell=false (sandbox); public read-only has commands=false.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { defaultPath, loadConfig, missingWorkspaceRoots } = require('./config.cjs');
const { AuditLog, defaultAuditPath } = require('./audit.cjs');
const { upgradeConfig, commandPolicy } = require('./command-policy.cjs');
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
  const workspace = { id: crypto.randomUUID(), name: name.trim(), root, token: crypto.randomBytes(32).toString('hex'), enabled: true, write: !publicOptions, commands: !publicOptions, shell: false,
    ...(publicOptions ? { publicReadOnly: true, expiresAt: new Date(Date.now() + publicOptions.ttlMinutes * 60000).toISOString() } : {}) };
  await fs.mkdir(configDir, { recursive: true, mode: 0o700 });
  const realConfigDir = await fs.realpath(configDir);
  if (realConfigDir === root || realConfigDir.startsWith(root + path.sep)) throw new Error('CONFIG_INVALID: credential directory must be outside workspace');
  const audit = new AuditLog(auditPath);
  await audit.checkLocation([root]);
  const body = JSON.stringify({ version: 2, workspaces: [workspace] }, null, 2) + '\n';
  await fs.writeFile(configPath, body, { flag: 'wx', mode: 0o600 });
  await loadConfig(configPath, { allowSharedWorkspace: true });
  await audit.record({ event: 'config.created', workspaceId: workspace.id });
  return { configPath, id: workspace.id, name: workspace.name, read: true, write: !publicOptions, commands: !publicOptions, shell: false,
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
  const list = await loadConfig(configPath, { allowSharedWorkspace: true });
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
    await loadConfig(temp, { allowSharedWorkspace: true });
    const latest = await fs.readFile(configPath);
    if (!latest.equals(before)) throw new Error('STALE_CONFIG: changed during local update');
    await fs.rename(temp, configPath);
  } finally { await fs.unlink(temp).catch(() => {}); }
}
async function addWorkspace(rootArgument, name = 'RK3588 project', configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath(),
  auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath(), { enabled = true } = {}) {
  if (typeof enabled !== 'boolean') throw new Error('Invalid enabled flag');
  if (typeof name !== 'string' || !name.trim() || name.length > 80) throw new Error('Invalid workspace name');
  const workspaces = await loadConfig(configPath, { allowSharedWorkspace: true });
  if (workspaces.some(w => w.publicReadOnly)) throw new Error('PUBLIC_CONFIG: add workspaces only to the regular config');
  if (workspaces.length >= 24) throw new Error('CONFIG_FULL: 24 workspaces maximum');
  const root = await checkRoot(rootArgument, configPath);
  if (workspaces.some(w => w.root === root)) throw new Error('ALREADY_SHARED: this directory already has a workspace');
  const audit = new AuditLog(auditPath);
  await audit.checkLocation([...workspaces.map(w => w.root), root]);
  const before = await fs.readFile(configPath);
  const config = upgradeConfig(JSON.parse(before.toString('utf8')));
  const workspace = { id: crypto.randomUUID(), name: name.trim(), root, token: crypto.randomBytes(32).toString('hex'), enabled, write: true, commands: true, shell: false };
  config.workspaces.push(workspace);
  await audit.record({ event: 'config.change.requested', workspaceId: workspace.id, tool: 'add' });
  await rewriteConfig(configPath, before, config);
  await audit.record({ event: 'config.change.completed', workspaceId: workspace.id, tool: 'add' });
  return { id: workspace.id, name: workspace.name, root, enabled, read: true, write: true, commands: true, shell: false };
}
async function createQaWorkspace(name = 'LocalBridge QA', configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath(),
  auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath(), homeRoot = os.homedir()) {
  if (typeof name !== 'string' || !name.trim() || name.length > 80) throw new Error('Invalid workspace name');
  const current = await loadConfig(configPath, { allowSharedWorkspace: true });
  if (current.some(w => w.publicReadOnly) || current.length >= 24) throw new Error('QA_CONFIG_INVALID: regular config with a free workspace slot required');
  const home = path.resolve(homeRoot), homeStat = await fs.lstat(home);
  if (!homeStat.isDirectory() || homeStat.isSymbolicLink() || await fs.realpath(home) !== home) throw new Error('QA_PATH_DENIED: real home directory required');
  const parent = path.join(home, 'LocalBridge-QA');
  try { await fs.mkdir(parent, { mode: 0o700 }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  const st = await fs.lstat(parent);
  if (!st.isDirectory() || st.isSymbolicLink() || (st.mode & 0o077) || (process.getuid && st.uid !== process.getuid()))
    throw new Error('QA_PATH_DENIED: private owner-only LocalBridge-QA directory required');
  // Never use a directory already covered by an enabled share: preparation must not publish files.
  if (current.some(w => w.enabled && (parent === w.root || parent.startsWith(w.root + path.sep))))
    throw new Error('QA_ALREADY_SHARED: QA parent overlaps an enabled workspace');
  const root = path.join(parent, 'qa-' + crypto.randomUUID());
  await fs.mkdir(root, { mode: 0o700 });
  await fs.writeFile(path.join(root, 'README.md'), '# LocalBridge isolated QA workspace\n\nTool paths are relative to this directory. Sandbox commands share this workspace; other /tmp files are private per command.\nNo automatic cleanup. Enable this workspace locally only after reviewing its scope.\n', { flag: 'wx', mode: 0o600 });
  await fs.writeFile(path.join(root, 'PROJECT_PLAN.md'), '# QA progress\n\nPending: authorized file, command and Git acceptance.\n', { flag: 'wx', mode: 0o600 });
  const result = await addWorkspace(root, name, configPath, auditPath, { enabled: false });
  await fs.writeFile(path.join(root, 'QA_OWNER.json'), JSON.stringify({ kind: 'localbridge-qa', workspaceId: result.id,
    createdAt: new Date().toISOString(), autoCleanup: false }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  return { ...result, desktop: false, autoCleanup: false };
}
async function listWorkspaces(configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath()) {
  const listed = (await loadConfig(configPath, { allowSharedWorkspace: true })).map(w => ({ id: w.id, name: w.name, root: w.root, enabled: w.enabled, write: w.write,
    commands: w.commands, shell: w.shell, commandMode: w.commandMode, legacyConfig: w.legacyConfig, desktop: w.desktop,
    ...(w.filesystemTrust ? { filesystemTrust: w.filesystemTrust } : {}),
    ...(w.publicReadOnly ? { publicReadOnly: true, expiresAt: w.expiresAt } : {}) }));
  // An unreachable entry is listed for local repair; it is never given a URL.
  const missing = await missingWorkspaceRoots(configPath).catch(() => []);
  return [...listed, ...missing.map(m => ({ id: m.id, name: m.name, root: m.root, enabled: m.enabled,
    write: false, commands: false, shell: false, commandMode: 'unreachable', legacyConfig: false, desktop: false, missing: true }))];
}
async function removeWorkspace(id, configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath(), auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath()) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error('Invalid workspace id');
  const workspaces = await loadConfig(configPath, { allowSharedWorkspace: true });
  const before = await fs.readFile(configPath);
  const config = upgradeConfig(JSON.parse(before.toString('utf8')));
  // Resolve against the raw config so an unreachable entry (for example an
  // unmounted drive) can still be removed; rewriteConfig revalidates the result.
  if (!config.workspaces.some(w => w.id === id)) throw new Error('Workspace not found');
  if (config.workspaces.length <= 1) throw new Error('LAST_WORKSPACE: use disable instead, or delete the config file locally');
  const audit = new AuditLog(auditPath);
  await audit.checkLocation(workspaces.map(w => w.root));
  config.workspaces = config.workspaces.filter(w => w.id !== id);
  await audit.record({ event: 'config.change.requested', workspaceId: id, tool: 'remove' });
  await rewriteConfig(configPath, before, config);
  await audit.record({ event: 'config.change.completed', workspaceId: id, tool: 'remove' });
  return { id, removed: true };
}
async function modifyWorkspace(id, op, value, configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath(), auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath()) {
  if (!['rotate', 'set-write', 'set-commands', 'set-shell', 'set-desktop', 'disable', 'enable'].includes(op) || typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error('Invalid local operation');
  if (['set-write', 'set-commands', 'set-shell', 'set-desktop'].includes(op) && typeof value !== 'boolean') throw new Error('Write/commands/shell/desktop setting must be on or off');
  const workspaces = await loadConfig(configPath, { allowSharedWorkspace: true });
  const target = workspaces.find(w => w.id === id);
  if (!target) throw new Error('Workspace not found');
  if (target.publicReadOnly && ['set-write', 'set-commands', 'set-shell', 'set-desktop'].includes(op) && value) throw new Error('PUBLIC_READ_ONLY: write/commands/shell/desktop cannot be enabled');
  if (target.publicReadOnly && ['enable', 'rotate'].includes(op) && Date.parse(target.expiresAt) <= Date.now())
    throw new Error('PUBLIC_EXPIRED: create a new short-lived config');
  const audit = new AuditLog(auditPath);
  await audit.checkLocation(workspaces.map(w => w.root));
  const before = await fs.readFile(configPath);
  const config = upgradeConfig(JSON.parse(before.toString('utf8')));
  const item = config.workspaces.find(w => w.id === id);
  if (op === 'rotate') item.token = crypto.randomBytes(32).toString('hex');
  if (op === 'set-write') item.write = value;
  if (op === 'set-commands') item.commands = value;
  if (op === 'set-shell') item.shell = value;
  if (op === 'set-desktop') item.desktop = value;
  if (op === 'disable') item.enabled = false;
  if (op === 'enable') item.enabled = true;
  await audit.record({ event: 'config.change.requested', workspaceId: id, tool: op.replace(/-/g, '_') });
  await rewriteConfig(configPath, before, config);
  await audit.record({ event: 'config.change.completed', workspaceId: id, tool: op.replace(/-/g, '_') });
  return { id, op, enabled: item.enabled, write: item.write, commands: item.commands, shell: item.shell,
    commandMode: commandPolicy(item).mode, desktop: item.desktop === true, tokenChanged: op === 'rotate' };
}
if (require.main === module) {
  (async () => {
    const [action, ...args] = process.argv.slice(2);
    if (action === 'init') {
      const result = await init(args[0], args[1]);
      console.log('Created workspace config (commands=true, shell=false: sandbox mode) at ' + result.configPath + '. Workspace: ' + result.name);
      console.log('The credential was not printed. Run show-url only in a private local terminal.');
    } else if (action === 'init-public') {
      const result = await initPublic(args[0], Number(args[1]));
      console.log('Created separate short-lived read-only config at ' + result.configPath + '. Workspace id: ' + result.id + '. Expires at ' + result.expiresAt + '. Token not printed.');
    } else if (action === 'show-url') {
      const isBase = typeof args[0] === 'string' && args[0].startsWith('https://');
      const urls = await showUrl(isBase || args[0] === undefined ? 6793 : Number(args[0]), undefined, isBase ? args[0] : null);
      for (const item of urls) console.log(item.name + ' [' + item.id + ']: ' + item.url);
      for (const m of await missingWorkspaceRoots().catch(() => [])) console.log(m.name + ' [' + m.id + ']: no URL, root unreachable: ' + m.root);
      console.log('Keep this bearer URL private. Do not paste it into logs or public repositories.');
    } else if (action === 'qa-create') {
      const r = await createQaWorkspace(args[0]);
      console.log(JSON.stringify(r));
      console.log('QA workspace prepared and DISABLED. Review the directory, then explicitly enable its id locally if desired. No token printed; no automatic cleanup.');
    } else if (action === 'add') {
      const r = await addWorkspace(args[0], args[1]);
      console.log('Added workspace ' + r.name + ' [' + r.id + '] for ' + r.root + ' (write=' + r.write + ', commands=' + r.commands + ', shell=' + r.shell + ': sandbox mode). Token not printed.');
    } else if (action === 'list') {
      for (const w of await listWorkspaces()) console.log([w.id, 'enabled=' + w.enabled, 'write=' + w.write, 'commands=' + w.commands,
        'shell=' + w.shell, 'mode=' + w.commandMode, 'desktop=' + w.desktop, w.name, w.root].join('  ') +
        (w.missing ? '  UNREACHABLE-ROOT: restore the path or remove this entry' : '') +
        (w.legacyConfig ? '  legacy-config: execution boundary preserved' : '') + (w.publicReadOnly ? '  public-test expires ' + w.expiresAt : ''));
    } else if (action === 'unreachable') {
      const missing = await missingWorkspaceRoots();
      for (const m of missing) console.log('UNREACHABLE-ROOT ' + m.name + ' [' + m.id + '] enabled=' + m.enabled + ': ' + m.root);
      if (missing.length) console.log('Repair: restore the path and run scripts/lb list, or scripts/lb remove ID to delete the entry. A public opening refuses while an enabled root is unreachable.');
    } else if (action === 'remove') {
      const r = await removeWorkspace(args[0]);
      console.log('Removed workspace ' + r.id + '. Its MCP address no longer works.');
    } else if (['rotate', 'disable', 'enable', 'set-write', 'set-commands', 'set-shell', 'set-desktop'].includes(action)) {
      const toggle = ['set-write', 'set-commands', 'set-shell', 'set-desktop'].includes(action);
      if (!args[0] || (toggle && !['on', 'off'].includes(args[1]))) throw new Error('Provide workspace id and, for set-write/set-commands/set-shell/set-desktop, on|off');
      const result = await modifyWorkspace(args[0], action, toggle ? args[1] === 'on' : undefined);
      console.log('Local workspace change completed: ' + result.op + ' for ' + result.id + '. Enabled=' + result.enabled + ', write=' + result.write +
        ', commands=' + result.commands + ', shell=' + result.shell + ', mode=' + result.commandMode + ', desktop=' + result.desktop + '.');
      if (action === 'set-shell' && result.shell) console.log('Host Bash selected: commands run WITHOUT bubblewrap as the service user. Use set-shell ' + result.id + ' off for sandbox, or set-commands ' + result.id + ' off to disable all commands.');
      if (action === 'set-desktop' && result.desktop) console.log('WARNING: desktop=true lets remote clients read and operate accessible (GTK) windows on this screen, including the terminal. Turn off with: set-desktop ' + result.id + ' off');
      if (result.tokenChanged) console.log('Old MCP address revoked. Run show-url privately to obtain the replacement.');
    } else {
      throw new Error('Usage: node src/setup.cjs init /absolute/project/path [name] | add /absolute/project/path [name] | list | unreachable | qa-create [name] | remove WORKSPACE_ID | init-public /absolute/test/path TTL_MINUTES (requires separate LOCALBRIDGE_CONFIG_PATH) | show-url [port|https://tunnel-host] | rotate|disable|enable WORKSPACE_ID | set-write|set-commands|set-shell|set-desktop WORKSPACE_ID on|off');
    }
  })().catch(e => { console.error('Setup refused: ' + e.message); process.exitCode = 1; });
}
module.exports = { init, initPublic, showUrl, modifyWorkspace, addWorkspace, createQaWorkspace, listWorkspaces, removeWorkspace };
