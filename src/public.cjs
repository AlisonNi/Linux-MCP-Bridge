'use strict';
// Linux runtime and workspace trust checks. No tunnel or network operations.
const fs = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { lstatSync, readdirSync, readlinkSync, realpathSync, statfsSync } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const MAX_ENTRIES = 100000;
const MAX_GROUP_READ_PATHS = 2048;
// Kernel-managed local filesystems with Unix ownership and permission semantics.
const LOCAL_FILESYSTEMS = new Set([0xef53, 0x58465342, 0x9123683e, 0x01021994]);
function inside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
}
function validatePath(file, st, kind, privateOnly = false) {
  const uid = BigInt(process.geteuid());
  if (st.isSymbolicLink() || (kind === 'directory' && !st.isDirectory()) ||
      (kind === 'file' && !st.isFile()) || (BigInt(st.uid) !== uid && (privateOnly || BigInt(st.uid) !== 0n)) ||
      (Number(st.mode) & (privateOnly ? 0o077 : 0o022)) !== 0) {
    throw new Error('PUBLIC_UNTRUSTED_PATH: unexpected type, owner or permissions: ' + file);
  }
  return st;
}
async function assertPath(file, kind) {
  const st = validatePath(file, await fs.lstat(file), kind);
  assertFilesystem(file, (await fs.statfs(file)).type);
  return st;
}
function assertFilesystem(file, type) {
  if (!LOCAL_FILESYSTEMS.has(type))
    throw new Error('PUBLIC_UNTRUSTED_PATH: unsupported runtime filesystem: ' + file);
}
function ancestors(target) {
  const steps = [target];
  while (path.dirname(steps.at(-1)) !== steps.at(-1)) steps.push(path.dirname(steps.at(-1)));
  return steps.reverse();
}
async function checkRuntimeChain(target, kind) {
  for (const file of ancestors(target)) await assertPath(file, file === target ? kind : 'directory');
}
async function assertRuntimeExecutable(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || /[\x00-\x1f\x7f]/.test(file) ||
      path.resolve(file) !== file)
    throw new Error('PUBLIC_PATH_SCOPE: canonical runtime executable required');
  await checkRuntimeChain(file, 'file');
}
function workspacePath(workspaceRoot, homeRoot = os.homedir()) {
  if (typeof workspaceRoot !== 'string' || !path.isAbsolute(workspaceRoot) || /[\x00-\x1f\x7f]/.test(workspaceRoot) ||
      workspaceRoot.split('/').includes('..'))
    throw new Error('PUBLIC_PATH_SCOPE: absolute project directory required');
  const root = path.resolve(workspaceRoot);
  if (root === path.parse(root).root || root === path.resolve(homeRoot))
    throw new Error('PUBLIC_PATH_SCOPE: specific project directory required');
  return root;
}
function capturePrivateWorkspace(workspaceRoot, homeRoot) {
  const root = workspacePath(workspaceRoot, homeRoot);
  const snapshot = () => ancestors(root).map(file => {
    const st = validatePath(file, lstatSync(file, { bigint: true }), 'directory', file === root);
    return [st.dev, st.ino, st.uid, st.gid, st.mode].join(':');
  });
  const original = snapshot();
  return Object.freeze({ root, verify() {
    if (snapshot().some((value, i) => value !== original[i]))
      throw new Error('PUBLIC_WORKSPACE_CHANGED: workspace or ancestor identity changed');
  } });
}
const run = promisify(execFile);
const GETFACL = '/usr/bin/getfacl';
async function checkBasicAcls(paths, defaultDirectories = new Set()) {
  await assertRuntimeExecutable(GETFACL);
  for (let i = 0; i < paths.length; i += 64) {
    const batch = paths.slice(i, i + 64);
    const { stdout } = await run(GETFACL, ['-c', '-n', '-p', '--', ...batch], {
      env: { LC_ALL: 'C' }, timeout: 3000, maxBuffer: 128 * 1024
    });
    const entries = stdout.trim().split(/\n\n+/);
    if (entries.length !== batch.length || entries.some((entry, index) => {
      const suffix = '\ndefault:user::rwx\ndefault:group::rwx\ndefault:other::---';
      if (defaultDirectories.has(batch[index])) {
        if (!entry.endsWith(suffix)) return true;
        entry = entry.slice(0, -suffix.length);
      }
      return !/^user::[r-][w-][x-]\ngroup::[r-][w-][x-]\nother::[r-][w-][x-]$/.test(entry);
    }))
      throw new Error('PUBLIC_GROUP_READ_ACL_UNSUPPORTED');
  }
}
function workspaceTrustKey(workspace) {
  const { mode, gid, owners } = workspace?.filesystemTrust || {};
  return mode ? JSON.stringify([mode, gid, owners || []]) : null;
}
function workspaceWorkerAllowed(workspace) {
  return workspace?.enabled && (workspace.filesystemTrust ? !workspace.commands : workspace.commands) &&
    !workspace.shell && !workspace.desktop && !workspace.publicReadOnly;
}
async function captureSharedWorkspace(workspaceRoot, { mode, gid, owners = [] }) {
  const trusted = mode === 'trusted-group';
  const root = workspacePath(workspaceRoot);
  const chain = ancestors(root);
  const uid = BigInt(process.geteuid()), group = BigInt(gid);
  const allowedOwners = new Set([uid, ...owners.map(BigInt)]);
  const defaults = trusted ? new Set([root]) : new Set();
  function directorySnapshot() {
    if (process.getegid() !== gid && !process.getgroups().includes(gid))
      throw new Error('PUBLIC_GROUP_READ_GROUP_REQUIRED');
    return chain.map(file => {
      const st = lstatSync(file, { bigint: true });
      if (file === root) {
        if (!st.isDirectory() || st.uid !== uid) throw new Error('PUBLIC_GROUP_READ_OBJECT_UNTRUSTED');
        validateObject(st);
      } else {
        validatePath(file, st, 'directory');
        const traversal = st.gid === group ? 0o010n : 0o011n;
        if ((st.mode & traversal) !== traversal)
          throw new Error('PUBLIC_GROUP_READ_ANCESTOR_TRAVERSAL');
      }
      return [st.dev, st.ino, st.uid, st.gid, st.mode].join(':');
    });
  }
  function validateObject(st) {
    const mode = Number(st.mode & 0o7777n);
    const validMode = st.isDirectory() ? mode === (trusted ? 0o2770 : 0o750) :
      (trusted ? [0o660, 0o770] : [0o640, 0o750]).includes(mode);
    if (!allowedOwners.has(st.uid) || st.gid !== group || !validMode ||
        !(st.isDirectory() || (st.isFile() && st.nlink === 1n)))
      throw new Error('PUBLIC_GROUP_READ_OBJECT_UNTRUSTED');
  }
  const original = directorySnapshot();
  function verify() {
    if (directorySnapshot().some((value, index) => value !== original[index]))
      throw new Error('PUBLIC_WORKSPACE_CHANGED');
  }
  async function mountSnapshot() {
    if (!LOCAL_FILESYSTEMS.has((await fs.statfs(root)).type))
      throw new Error('PUBLIC_GROUP_READ_FILESYSTEM_UNSUPPORTED');
    const mountInfo = await fs.readFile('/proc/self/mountinfo', 'utf8');
    const covering = [];
    for (const line of mountInfo.trim().split('\n')) {
      const mount = line.split(' ')[4]?.replace(/\\([0-7]{3})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));
      if (!mount || (mount !== root && inside(root, mount)))
        throw new Error('PUBLIC_GROUP_READ_NESTED_MOUNT');
      if (inside(mount, root)) covering.push(line);
    }
    if (!covering.length) throw new Error('PUBLIC_GROUP_READ_FILESYSTEM_UNSUPPORTED');
    return covering.join('\n');
  }
  const mounts = await mountSnapshot();
  async function verifyMounts() {
    if (await mountSnapshot() !== mounts) throw new Error('PUBLIC_WORKSPACE_CHANGED');
  }
  async function verifyAcl() {
    verify();
    await checkBasicAcls(chain, defaults);
    await verifyMounts();
    verify();
  }
  async function verifyRead() {
    verify();
    const rootStat = await fs.lstat(root, { bigint: true });
    const paths = [...chain];
    const directoryDefaults = new Set(defaults);
    const pending = [root];
    while (pending.length) {
      const dir = pending.pop();
      for await (const entry of await fs.opendir(dir)) {
        if (paths.length >= MAX_GROUP_READ_PATHS) throw new Error('PUBLIC_GROUP_READ_LIMIT');
        const file = path.join(dir, entry.name);
        const st = await fs.lstat(file, { bigint: true });
        validateObject(st);
        if (st.dev !== rootStat.dev) throw new Error('PUBLIC_GROUP_READ_NESTED_MOUNT');
        paths.push(file);
        if (st.isDirectory()) {
          if (trusted) directoryDefaults.add(file);
          pending.push(file);
        }
      }
    }
    await checkBasicAcls(paths, directoryDefaults);
    await verifyMounts();
    verify();
  }
  await verifyRead();
  const rootStat = lstatSync(root, { bigint: true });
  async function verifyRootHandle(handle) {
    await verifyAcl();
    const st = await handle.stat({ bigint: true });
    if (st.dev !== rootStat.dev || st.ino !== rootStat.ino) throw new Error('PUBLIC_WORKSPACE_CHANGED');
  }
  return Object.freeze({ root, gid, verify, verifyAcl, verifyRead, validateObject, dev: rootStat.dev,
    rootIdentity: rootStat.dev + ':' + rootStat.ino, verifyRootHandle,
    verifyObjectAcl: (file, directory = false) => checkBasicAcls([file], directory && trusted ? new Set([file]) : undefined) });
}
function captureGroupReadWorkspace(root, gid) {
  return captureSharedWorkspace(root, { mode: 'group-read', gid });
}
async function captureWorkspace(workspace) {
  const root = workspace.configuredRoot ?? workspace.root;
  const scope = workspace.filesystemTrust
    ? await captureSharedWorkspace(root, workspace.filesystemTrust) : capturePrivateWorkspace(root);
  if (scope.root !== workspace.root) throw new Error('PUBLIC_PATH_SCOPE: canonical workspace required');
  return scope;
}
async function assertWorkspaceRoot(workspaceRoot, homeRoot) {
  capturePrivateWorkspace(workspaceRoot, homeRoot);
}
async function scanTree(root, project) {
  const pending = [root]; let count = 0;
  while (pending.length) {
    const dir = pending.pop();
    // Keep the metadata calls for each directory on this thread. A thread-pool
    // round trip per entry dominates cold preflight under CPU emulation.
    validatePath(dir, lstatSync(dir), 'directory');
    assertFilesystem(dir, statfsSync(dir).type);
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (++count > MAX_ENTRIES) throw new Error('PUBLIC_LIMIT: too many dependency files');
      const file = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        if (root !== path.join(project, 'node_modules'))
          throw new Error('PUBLIC_PATH_SCOPE: runtime symlinks are only supported in dependencies');
        const resolved = path.resolve(path.dirname(file), readlinkSync(file));
        if (realpathSync(file) !== resolved) throw new Error('PUBLIC_PATH_SCOPE: indirect runtime symlink');
        if (!inside(path.join(project, 'src'), resolved) && !inside(path.join(project, 'node_modules'), resolved))
          throw new Error('PUBLIC_PATH_SCOPE: runtime symlink leaves code/dependency tree');
        await checkRuntimeChain(resolved, 'file');
      } else if (entry.isDirectory()) pending.push(file);
      else {
        validatePath(file, lstatSync(file), 'file');
        assertFilesystem(file, statfsSync(file).type);
      }
    }
  }
}
async function assertRuntimeTrust({ projectRoot = path.resolve(__dirname, '..'), nodeExecutable = process.execPath } = {}) {
  if (process.platform !== 'linux') throw new Error('PUBLIC_LINUX_ONLY');
  const project = path.resolve(projectRoot);
  await checkRuntimeChain(project, 'directory');
  await assertRuntimeExecutable(nodeExecutable);
  // Node can otherwise fall back to packages outside the scanned install.
  for (const dir of ancestors(path.dirname(project))) {
    const fallback = path.join(dir, 'node_modules');
    const entry = await fs.lstat(fallback).catch(e => {
      if (e.code !== 'ENOENT') throw e;
    });
    if (entry) throw new Error('PUBLIC_PATH_SCOPE: ambient node_modules: ' + fallback);
  }
  for (const dir of ['src', 'scripts', 'node_modules']) await scanTree(path.join(project, dir), project);
  for (const file of ['package.json', 'package-lock.json', 'scripts/lb', 'src/bridge.cjs'])
    await assertPath(path.join(project, file), 'file');
  return project;
}

async function assertPublicReady({ projectRoot = path.resolve(__dirname, '..'), workspaceRoot, nodeExecutable = process.execPath,
  homeRoot = os.homedir() } = {}) {
  const project = path.resolve(projectRoot), workspace = path.resolve(workspaceRoot || '');
  if (!workspaceRoot || inside(project, workspace) || inside(workspace, project))
    throw new Error('PUBLIC_PATH_SCOPE: separate test workspace required');
  await assertWorkspaceRoot(workspaceRoot, homeRoot);
  await assertRuntimeTrust({ projectRoot, nodeExecutable });
  return { ready: true, project, workspace, checked: 'runtime sources/dependencies and private test root' };
}
module.exports = { assertPublicReady, assertRuntimeTrust, assertRuntimeExecutable, assertWorkspaceRoot, capturePrivateWorkspace, captureGroupReadWorkspace, captureWorkspace, workspaceTrustKey, workspaceWorkerAllowed };
