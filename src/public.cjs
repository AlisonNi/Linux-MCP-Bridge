'use strict';
// Preflight for an explicitly time-limited public test config. No tunnel or network operations.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const MAX_ENTRIES = 100000;
function inside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
}
async function assertPath(file, kind = 'any', ownerOnly = false, systemAncestor = false) {
  const st = await fs.lstat(file);
  if (st.isSymbolicLink() || (kind === 'directory' && !st.isDirectory()) ||
      (kind === 'file' && !st.isFile()) || (st.uid !== process.getuid() && !(systemAncestor && st.uid === 0)) ||
      (st.mode & (ownerOnly ? 0o077 : 0o022)) !== 0) {
    throw new Error('PUBLIC_UNTRUSTED_PATH: owner-only test data and non-writable runtime required: ' + file);
  }
  return st;
}
async function checkChain(home, target, workspace = false) {
  const external = !inside(home, target);
  if (external && !workspace) throw new Error('PUBLIC_PATH_SCOPE: runtime must be under user home');
  const anchor = external ? path.parse(target).root : home;
  const steps = [];
  for (let p = target; ; p = path.dirname(p)) {
    steps.push(p);
    if (p === anchor) break;
  }
  // External mounts have system-owned ancestors (e.g. /media). Only those
  // ancestors may belong to root; none may be symlinks or group/world writable.
  for (const p of steps.reverse()) await assertPath(p, 'directory', false, external && p !== target);
}
async function assertWorkspaceRoot(workspaceRoot, homeRoot = os.homedir()) {
  const home = path.resolve(homeRoot);
  if (typeof workspaceRoot !== 'string' || !path.isAbsolute(workspaceRoot) || /[\x00-\x1f\x7f]/.test(workspaceRoot))
    throw new Error('PUBLIC_PATH_SCOPE: absolute project directory required');
  const workspace = path.resolve(workspaceRoot);
  if (workspace === path.parse(workspace).root || workspace === home)
    throw new Error('PUBLIC_PATH_SCOPE: specific project directory required');
  await checkChain(home, workspace, true);
  if (await fs.realpath(workspace) !== workspace)
    throw new Error('PUBLIC_UNTRUSTED_PATH: workspace path must not contain symlink aliases: ' + workspace);
  await assertPath(workspace, 'directory', true);
}
async function scanTree(root, project) {
  const pending = [root]; let count = 0;
  while (pending.length) {
    const dir = pending.pop();
    await assertPath(dir, 'directory');
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      if (++count > MAX_ENTRIES) throw new Error('PUBLIC_LIMIT: too many dependency files');
      const file = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        const resolved = await fs.realpath(file);
        if (!inside(path.join(project, 'src'), resolved) && !inside(path.join(project, 'node_modules'), resolved))
          throw new Error('PUBLIC_PATH_SCOPE: runtime symlink leaves code/dependency tree');
        const target = await assertPath(resolved);
        if (target.isDirectory()) throw new Error('PUBLIC_PATH_SCOPE: runtime directory symlinks are not supported');
      } else if (entry.isDirectory()) pending.push(file);
      else await assertPath(file, 'file');
    }
  }
}
async function assertPublicReady({ projectRoot = path.resolve(__dirname, '..'), workspaceRoot, nodeExecutable = process.execPath,
  homeRoot = os.homedir() } = {}) {
  if (process.platform !== 'linux') throw new Error('PUBLIC_LINUX_ONLY');
  const home = path.resolve(homeRoot), project = path.resolve(projectRoot);
  const workspace = path.resolve(workspaceRoot || '');
  const nodeBin = await fs.realpath(nodeExecutable);
  if (!workspaceRoot || inside(project, workspace) || inside(workspace, project)) throw new Error('PUBLIC_PATH_SCOPE: separate test workspace required');
  await checkChain(home, project);
  await assertWorkspaceRoot(workspace, home);
  await checkChain(home, path.dirname(nodeBin));
  await assertPath(nodeBin, 'file');
  for (const file of ['package.json', 'package-lock.json']) await assertPath(path.join(project, file), 'file');
  await scanTree(path.join(project, 'src'), project);
  await scanTree(path.join(project, 'node_modules'), project);
  return { ready: true, project, workspace, checked: 'runtime sources/dependencies and private test root' };
}
module.exports = { assertPublicReady, assertWorkspaceRoot };
