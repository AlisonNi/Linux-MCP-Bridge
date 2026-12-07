'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { commandPolicy } = require('./command-policy.cjs');
const { normalizeLinuxObservation } = require('./linux-observation.cjs');
const { normalizeBuildProfiles } = require('./build.cjs');
const { normalizeHardwareTests } = require('./hardware-test.cjs');
function defaultPath() { return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'localbridge-linux', 'workspaces.json'); }
async function loadConfig(file = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath(), { allowSharedWorkspace = false } = {}) {
  const st = await fs.lstat(file);
  if (!st.isFile() || st.isSymbolicLink() || st.size > 128 * 1024) throw new Error('CONFIG_INVALID: regular config file required');
  if (process.platform === 'linux' && ((st.mode & 0o077) !== 0 || st.uid !== process.getuid())) throw new Error('CONFIG_PERMISSIONS: owner-only file required');
  const data = JSON.parse(await fs.readFile(file, 'utf8'));
  return normalizeConfig(data, () => fs.realpath(file).then(path.dirname), { allowSharedWorkspace });
}
async function normalizeConfig(data, configDirectory, { allowSharedWorkspace = false } = {}) {
  if (!data || ![1, 2].includes(data.version) || !Array.isArray(data.workspaces) || data.workspaces.length < 1 || data.workspaces.length > 24) throw new Error('CONFIG_INVALID: version and workspaces required');
  const tokens = new Set(), ids = new Set();
  const workspaces = [];
  for (const w of data.workspaces) {
    if (!w || typeof w.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(w.id) || typeof w.name !== 'string' || !w.name.trim() || w.name.length > 80 ||
        typeof w.root !== 'string' || !path.isAbsolute(w.root) || typeof w.token !== 'string' || !/^[a-f0-9]{64}$/.test(w.token) ||
        typeof w.enabled !== 'boolean' || typeof w.write !== 'boolean' || typeof w.shell !== 'boolean' ||
        ids.has(w.id) || tokens.has(w.token)) throw new Error('CONFIG_INVALID: workspace fields');
    if (data.version === 2 && typeof w.commands !== 'boolean') throw new Error('CONFIG_INVALID: commands boolean required in version 2');
    if (data.version === 1 && w.commands !== undefined) throw new Error('CONFIG_INVALID: commands requires version 2');
    const policy = commandPolicy(w);
    const publicReadOnly = w.publicReadOnly === true;
    if (w.publicReadOnly !== undefined && typeof w.publicReadOnly !== 'boolean') throw new Error('CONFIG_INVALID: public flag');
    if (w.desktop !== undefined && typeof w.desktop !== 'boolean') throw new Error('CONFIG_INVALID: desktop flag');
    const desktop = w.desktop === true;
    const trust = w.filesystemTrust;
    if (trust !== undefined && (!allowSharedWorkspace || data.version !== 2 || !trust ||
        !['group-read', 'trusted-group'].includes(trust.mode) ||
        Object.keys(trust).some(key => !['mode', 'gid', 'owners'].includes(key)) ||
        !Number.isInteger(trust.gid) || trust.gid <= 0 || trust.gid >= 0xffffffff ||
        (trust.owners !== undefined && (trust.mode !== 'trusted-group' || !Array.isArray(trust.owners) ||
          trust.owners.length > 64 || trust.owners.some(uid => !Number.isInteger(uid) || uid <= 0 || uid >= 0xffffffff))) ||
        (trust.mode === 'group-read' && w.write) || w.commands || w.shell || desktop || publicReadOnly ||
        w.buildProfiles || w.hardwareTests || w.linuxObservation))
      throw new Error('CONFIG_INVALID: shared workspace requires an explicitly supported read-only execution policy');
    const linuxObservation = normalizeLinuxObservation(w.linuxObservation);
    if (linuxObservation && (data.version !== 2 || publicReadOnly))
      throw new Error('CONFIG_INVALID: linuxObservation requires a private version 2 workspace');
    const buildProfiles = normalizeBuildProfiles(w.buildProfiles);
    if (buildProfiles.length && (data.version !== 2 || publicReadOnly))
      throw new Error('CONFIG_INVALID: buildProfiles requires a private version 2 workspace');
    const hardwareTests = normalizeHardwareTests(w.hardwareTests);
    if (hardwareTests && (data.version !== 2 || publicReadOnly))
      throw new Error('CONFIG_INVALID: hardwareTests requires a private version 2 workspace');
    if (publicReadOnly) {
      if (w.write || policy.enabled || (data.version === 2 && w.shell) || desktop || typeof w.expiresAt !== 'string') throw new Error('CONFIG_INVALID: public mode is read-only and time-limited');
      const expiry = Date.parse(w.expiresAt);
      if (!Number.isFinite(expiry) || new Date(expiry).toISOString() !== w.expiresAt) throw new Error('CONFIG_INVALID: public expiry');
    } else if (w.expiresAt !== undefined) throw new Error('CONFIG_INVALID: expiry requires public mode');
    // An unreachable root (for example an unmounted external drive) isolates its
    // own entry instead of taking down every other share and the local CLI.
    // Structural refusals stay fatal; only filesystem resolution may skip.
    let root;
    try {
      root = await fs.realpath(w.root);
      if (!(await fs.stat(root)).isDirectory() || root === path.parse(root).root || root === os.homedir()) throw new Error('CONFIG_INVALID: share a specific project directory');
      const configDir = await configDirectory();
      if (root === configDir || configDir.startsWith(root + path.sep)) throw new Error('CONFIG_INVALID: do not share credential directory');
    } catch (error) {
      if (String(error.message).startsWith('CONFIG_INVALID:') || !['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP', 'ESTALE'].includes(error.code)) throw error;
      ids.add(w.id); tokens.add(w.token);
      continue;
    }
    ids.add(w.id); tokens.add(w.token);
    const workspace = { id: w.id, name: w.name, root, token: w.token, enabled: w.enabled, write: w.write,
      commands: policy.enabled, shell: data.version === 2 && w.shell, commandMode: policy.mode, legacyConfig: data.version === 1, desktop,
      publicReadOnly, expiresAt: publicReadOnly ? w.expiresAt : undefined,
      ...(linuxObservation ? { linuxObservation } : {}), ...(buildProfiles.length ? { buildProfiles } : {}),
      ...(hardwareTests ? { hardwareTests } : {}) };
    if (trust) workspace.filesystemTrust = Object.freeze({ mode: trust.mode, gid: trust.gid,
      ...(trust.owners ? { owners: Object.freeze([...new Set(trust.owners)].sort((a, b) => a - b)) } : {}) });
    Object.defineProperty(workspace, 'configuredRoot', { value: w.root });
    workspaces.push(workspace);
  }
  return workspaces;
}
function matchWorkspace(workspaces, token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
  return workspaces.find(w => w.enabled && (!w.publicReadOnly || Date.parse(w.expiresAt) > Date.now()) &&
    crypto.timingSafeEqual(Buffer.from(w.token), Buffer.from(token))) || null;
}
// Reports entries whose root cannot currently be resolved, so the local CLI can
// explain an isolated share and the owner can repair the config. Guidance only:
// never replaces loadConfig validation and never grants access.
async function missingWorkspaceRoots(file = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath()) {
  const st = await fs.lstat(file);
  if (!st.isFile() || st.isSymbolicLink()) throw new Error('CONFIG_INVALID: regular config file required');
  const data = JSON.parse(await fs.readFile(file, 'utf8'));
  if (!data || !Array.isArray(data.workspaces)) return [];
  const missing = [];
  for (const w of data.workspaces) {
    let reachable = true;
    try {
      const root = await fs.realpath(w.root);
      reachable = (await fs.stat(root)).isDirectory() && root !== path.parse(root).root && root !== os.homedir();
    } catch { reachable = false; }
    if (!reachable) missing.push({ id: w?.id, name: w?.name, root: w?.root, enabled: w?.enabled === true });
  }
  return missing;
}
module.exports = { loadConfig, normalizeConfig, defaultPath, matchWorkspace, missingWorkspaceRoots };
