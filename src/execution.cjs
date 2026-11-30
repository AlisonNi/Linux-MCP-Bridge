'use strict';
// Opt-in execution policy. This module does not create users, change privileges, or
// provide resource quotas. The bridge/worker must already run as requiredUid.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const VALIDATED = Symbol('validatedExecutionProfile');
const PRIVATE_HOME = '/home/localbridge-job';
const SYSTEM_ROOTS = ['/usr', '/bin', '/sbin', '/lib', '/lib64'];
// Only public runtime configuration is exposed, never the entire host /etc.
const SYSTEM_CONFIG = [
  '/etc/alternatives', '/etc/ld.so.cache', '/etc/ld.so.conf', '/etc/ld.so.conf.d',
  '/etc/passwd', '/etc/group', '/etc/nsswitch.conf', '/etc/hosts', '/etc/resolv.conf',
  '/etc/localtime', '/etc/ssl/certs', '/etc/ca-certificates.conf'
];
const ENV_KEEP = ['LANG', 'LC_ALL', 'LC_CTYPE', 'TZ'];

function invalid(message) { throw new Error('EXECUTION_PROFILE_INVALID: ' + message); }
function contains(parent, child) { return child === parent || child.startsWith(parent + path.sep); }
function overlaps(a, b) { return contains(a, b) || contains(b, a); }
function absolute(value, label) {
  if (typeof value !== 'string' || !path.isAbsolute(value) || value.includes('\0')) invalid(label + ' must be an absolute path');
  return path.resolve(value);
}
// Do not silently turn an owner-configured symlink into a different grant. Check
// every component so replacing a parent by a symlink also fails closed.
function realEntry(value, label, directory = true) {
  const result = absolute(value, label);
  let current = path.parse(result).root;
  for (const part of result.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    let st;
    try { st = fs.lstatSync(current); } catch { invalid(label + ' does not exist'); }
    if (st.isSymbolicLink()) invalid(label + ' must not traverse symlinks');
  }
  const st = fs.statSync(result);
  if (directory ? !st.isDirectory() : !(st.isDirectory() || st.isFile())) invalid(label + ' has an unsupported file type');
  return result;
}
// A not-yet-created audit/state directory is protected as well. Resolve its
// existing ancestor without opening any of the protected files.
function protectedPath(value) {
  let current = absolute(value, 'protected path');
  const missing = [];
  while (!fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) break;
    missing.unshift(path.basename(current));
    current = parent;
  }
  try { return path.join(fs.realpathSync(current), ...missing); }
  catch { invalid('protected path cannot be resolved'); }
}
function specificProject(value, label) {
  const root = realEntry(value, label);
  if (root === '/' || ['/home', '/root', '/tmp', '/var', '/srv', '/opt', '/mnt', '/media'].includes(root) ||
      root === os.homedir() || /^\/home\/[^/]+$/.test(root)) invalid(label + ' must grant a specific project directory');
  // These trees are reserved for the runtime or private sandbox mounts.
  if (['/usr', '/bin', '/sbin', '/lib', '/lib64', '/etc', '/proc', '/sys', '/dev', '/run'].some(p => contains(p, root)) ||
      overlaps(PRIVATE_HOME, root)) invalid(label + ' overlaps a reserved sandbox path');
  return root;
}
function pathList(value, label, fallback) {
  if (value === undefined) return fallback;
  if (!Array.isArray(value) || value.length > 32) invalid(label + ' must be an array with at most 32 paths');
  return value;
}
function defaultRuntimeRoots() {
  return SYSTEM_ROOTS.filter(p => {
    try { const st = fs.lstatSync(p); return st.isDirectory() && !st.isSymbolicLink(); }
    catch { return false; }
  });
}

function validateExecutionProfile(profile, workspace, { protectedPaths = [], uid = process.getuid?.() } = {}) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile) || profile.mode !== 'strict') invalid('mode must be strict');
  if (!Number.isInteger(profile.requiredUid) || profile.requiredUid < 1) invalid('requiredUid must be an explicit non-root UID');
  if (uid !== profile.requiredUid) throw new Error('EXECUTION_IDENTITY_MISMATCH: worker must already run as requiredUid');
  if (profile.network !== undefined && typeof profile.network !== 'boolean') invalid('network must be boolean');
  if (!workspace || typeof workspace.root !== 'string') invalid('workspace root required');
  if (!Array.isArray(protectedPaths)) invalid('protectedPaths must be an array');
  const root = specificProject(workspace.root, 'workspace root');
  const home = os.homedir();
  const protectedRoots = [
    path.resolve(__dirname, '..'), path.join(home, '.config'), path.join(home, '.local/state'),
    path.join(home, '.local/share/keyrings'), path.join(home, '.local/share/localbridge-linux'), path.join(home, '.local/bin'),
    path.join(home, '.ssh'), path.join(home, '.gnupg'), path.join(home, '.aws'),
    path.join(home, '.azure'), path.join(home, '.kube'), path.join(home, '.docker'),
    ...protectedPaths
  ].map(protectedPath);
  let nodeBinary;
  try { nodeBinary = fs.realpathSync(process.execPath); } catch { nodeBinary = process.execPath; }
  // The installed Node executable is valid read-only runtime content. It is still
  // protected against project/reference grants; credentials and source are not exempt.
  const checkProtected = (grant, runtime = false) => {
    if (protectedRoots.some(p => !(runtime && p === nodeBinary) && overlaps(grant, p))) invalid('grant overlaps protected bridge or credential storage');
  };
  checkProtected(root);
  const referenceRoots = pathList(profile.referenceRoots, 'referenceRoots', [])
    .map(p => specificProject(p, 'reference root'));
  for (let i = 0; i < referenceRoots.length; i++) {
    const reference = referenceRoots[i];
    checkProtected(reference);
    if (overlaps(reference, root) || referenceRoots.slice(0, i).some(p => overlaps(reference, p))) invalid('project/reference grants must not overlap');
  }
  const runtimeRoots = pathList(profile.runtimeRoots, 'runtimeRoots', defaultRuntimeRoots())
    .map(p => realEntry(p, 'runtime root'));
  if (!runtimeRoots.length) invalid('at least one runtime root required');
  for (let i = 0; i < runtimeRoots.length; i++) {
    const runtime = runtimeRoots[i];
    // SDKs outside /usr can be granted as specific /opt subdirectories. Project
    // dependencies elsewhere use referenceRoots, which have the same RO boundary.
    if (!SYSTEM_ROOTS.some(p => contains(p, runtime)) && !(runtime.startsWith('/opt/') && runtime !== '/opt/')) invalid('runtime root must be under a system tool root or a specific /opt directory');
    checkProtected(runtime, true);
    if (runtimeRoots.slice(0, i).some(p => overlaps(runtime, p)) || overlaps(runtime, root) || referenceRoots.some(p => overlaps(runtime, p))) invalid('runtime grants must not overlap other grants');
  }
  const aliases = [];
  for (const alias of SYSTEM_ROOTS) {
    let st;
    try { st = fs.lstatSync(alias); } catch { continue; }
    if (!st.isSymbolicLink()) continue;
    const target = fs.realpathSync(alias);
    if (runtimeRoots.some(p => contains(p, target))) aliases.push(Object.freeze({ path: alias, target }));
  }
  const systemConfig = [];
  for (const target of SYSTEM_CONFIG) {
    if (!fs.existsSync(target)) continue;
    const source = fs.realpathSync(target);
    const st = fs.statSync(source);
    if (!(st.isFile() || st.isDirectory())) invalid('system configuration must be regular runtime content');
    checkProtected(source, true);
    checkProtected(target, true);
    systemConfig.push(Object.freeze({ source, target }));
  }
  return Object.freeze({
    [VALIDATED]: true, mode: 'strict', requiredUid: profile.requiredUid,
    workspaceRoot: root, writable: workspace.write !== false,
    network: profile.network !== false, home: PRIVATE_HOME,
    referenceRoots: Object.freeze(referenceRoots), runtimeRoots: Object.freeze(runtimeRoots),
    aliases: Object.freeze(aliases), systemConfig: Object.freeze(systemConfig)
  });
}

function checked(profile) {
  if (!profile || profile[VALIDATED] !== true) invalid('validate the profile in the execution process before use');
  if (process.getuid?.() !== profile.requiredUid) throw new Error('EXECUTION_IDENTITY_MISMATCH: worker UID changed');
}
function buildSandboxArgs(root, cwd, profile, { buildOutput } = {}) {
  checked(profile);
  if (realEntry(root, 'workspace root') !== profile.workspaceRoot) invalid('workspace differs from validated profile');
  const dir = realEntry(cwd, 'command cwd');
  if (!contains(root, dir)) invalid('command cwd must be inside the workspace');
  const args = [
    '--unshare-user', '--unshare-pid', '--unshare-ipc', '--unshare-uts',
    '--cap-drop', 'ALL', '--new-session', '--die-with-parent',
    '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--tmpfs', '/run',
    '--dir', '/home', '--tmpfs', PRIVATE_HOME, '--dir', '/etc'
  ];
  if (!profile.network) args.push('--unshare-net');
  for (const runtime of profile.runtimeRoots) args.push('--ro-bind', runtime, runtime);
  for (const alias of profile.aliases) args.push('--symlink', alias.target, alias.path);
  for (const binding of profile.systemConfig) args.push('--ro-bind', binding.source, binding.target);
  for (const reference of profile.referenceRoots) {
    realEntry(reference, 'reference root');
    args.push('--ro-bind', reference, reference);
  }
  if (buildOutput !== undefined) {
    const output = specificProject(buildOutput, 'build output');
    if (profile.writable || profile.network || overlaps(root, output) ||
        [...profile.runtimeRoots, ...profile.referenceRoots].some(grant => overlaps(output, grant)))
      invalid('build output requires a separate mount, read-only source and private network');
    // The build launcher passes the pinned source and product directories as
    // child FDs 3 and 4. Bubblewrap consumes those FDs when creating the mounts.
    args.push('--ro-bind-fd', '3', '/source', '--bind-fd', '4', '/build', '--chdir', '/build');
  } else args.push(profile.writable ? '--bind' : '--ro-bind', root, root, '--chdir', dir);
  return args;
}

function buildExecutionEnv(profile, baseEnv = process.env) {
  checked(profile);
  const env = {};
  for (const key of ENV_KEEP) if (typeof baseEnv[key] === 'string' && !baseEnv[key].includes('\0')) env[key] = baseEnv[key];
  return {
    ...env, PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    HOME: PRIVATE_HOME, USER: 'localbridge-job', LOGNAME: 'localbridge-job', TMPDIR: '/tmp',
    LANG: env.LANG || 'C.UTF-8', SHELL: fs.existsSync('/bin/bash') ? '/bin/bash' : '/bin/sh',
    TERM: 'dumb', GIT_TERMINAL_PROMPT: '0', DEBIAN_FRONTEND: 'noninteractive', LOCALBRIDGE_JOB: '1'
  };
}

module.exports = { validateExecutionProfile, buildSandboxArgs, buildExecutionEnv };
