'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { z } = require('zod');
const files = require('./files.cjs');
const { Jobs, LIMITS, findBwrap } = require('./jobs.cjs');
const { validateExecutionProfile, buildSandboxArgs, buildExecutionEnv } = require('./execution.cjs');

const MiB = 1024 * 1024;
const sourceBudget = 64 * MiB;
const fileBudget = 32 * MiB;
const identifier = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}(?![\s\S])/);
const targetSchema = z.enum(['x86_64', 'aarch64']);
const relative = z.string().max(240).refine(value => {
  try { files.parts(value); return true; } catch { return false; }
});
const runtimePath = z.string().max(240).regex(/^\/(?:usr|opt)(?:\/[a-zA-Z0-9_.+-]+)+$/)
  .refine(value => path.normalize(value) === value && !value.endsWith('/..') && !value.endsWith('/.'));
const action = z.array(z.array(z.string().max(512).refine(value => !value.includes('\0'))).min(1).max(24)).min(1).max(8);
const overlaps = (a, b) => a === b || a.startsWith(b + '/') || b.startsWith(a + '/');
const profileSchema = z.object({
  id: identifier, requiredUid: z.number().int().positive(),
  sourceFiles: z.array(relative).min(1).max(128), outputDir: relative, target: targetSchema,
  compiler: runtimePath.optional(), sysroot: runtimePath.optional(),
  sdkRoots: z.array(runtimePath.refine(value => value.startsWith('/opt/'))).max(8).default([]),
  timeoutSeconds: z.number().int().min(1).max(LIMITS.maxTimeoutSeconds).default(60),
  actions: z.object({ configure: action.optional(), build: action.optional(), test: action.optional() }).strict(),
  artifacts: z.array(z.object({ path: relative, type: z.enum(['elf', 'file']) }).strict()).max(8).default([])
}).strict().refine(p => Object.keys(p.actions).length > 0 &&
  new Set(p.sourceFiles).size === p.sourceFiles.length &&
  !p.sourceFiles.some(file => overlaps(file, p.outputDir)) &&
  new Set(p.artifacts.map(a => a.path)).size === p.artifacts.length);

function normalizeBuildProfiles(value) {
  if (value === undefined) return [];
  const result = z.array(profileSchema).max(8).safeParse(value);
  if (!result.success || new Set(result.data.map(p => p.id)).size !== result.data.length)
    throw new Error('CONFIG_INVALID: invalid buildProfiles');
  return result.data;
}

const digest = text => createHash('sha256').update(text).digest('hex');
const grantKey = (w, profile) => digest(JSON.stringify([w.id, w.root, w.token, profile]));
const directoryFlags = fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW;
// Linux O_PATH pins the entry without opening a device, FIFO or socket.
const pathOnly = 0o10000000 | fs.constants.O_NOFOLLOW;
const fdPath = (fd, name) => '/proc/self/fd/' + fd + '/' + name;

function readRegular(root, relativePath, maxBytes) {
  const parts = files.parts(relativePath);
  let dir = fs.openSync(root, directoryFlags);
  try {
    for (const component of parts.slice(0, -1)) {
      const next = fs.openSync(fdPath(dir, component), directoryFlags);
      fs.closeSync(dir);
      dir = next;
    }
    const entry = fs.openSync(fdPath(dir, parts.at(-1)), pathOnly);
    try {
      const before = fs.fstatSync(entry, { bigint: true });
      if (!before.isFile() || before.nlink !== 1n || before.size > BigInt(maxBytes)) throw new Error('BUILD_FILE_INVALID');
      const fd = fs.openSync('/proc/self/fd/' + entry, fs.constants.O_RDONLY);
      try {
        const bytes = Buffer.alloc(Number(before.size) + 1);
        let used = 0;
        while (used < bytes.length) {
          const count = fs.readSync(fd, bytes, used, bytes.length - used, used);
          if (!count) break;
          used += count;
        }
        const after = fs.fstatSync(fd, { bigint: true });
        if (BigInt(used) !== before.size || before.size !== after.size || before.ctimeNs !== after.ctimeNs)
          throw new Error('BUILD_FILE_CHANGED');
        return { bytes: bytes.subarray(0, used), executable: (before.mode & 0o111n) !== 0n };
      } finally { fs.closeSync(fd); }
    } finally { fs.closeSync(entry); }
  } finally { fs.closeSync(dir); }
}

function stageSources(profile, workspace, source) {
  const entries = [];
  let remaining = sourceBudget;
  for (const name of [...profile.sourceFiles].sort()) {
    let file;
    try { file = readRegular(workspace.root, name, Math.min(fileBudget, remaining)); }
    catch { throw new Error('BUILD_SOURCE_UNAVAILABLE: configured source is missing, unsafe, changed or exceeds the byte budget'); }
    remaining -= file.bytes.length;
    const dest = path.join(source, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true, mode: 0o700 });
    fs.writeFileSync(dest, file.bytes, { flag: 'wx', mode: file.executable ? 0o700 : 0o600 });
    entries.push([name, digest(file.bytes), file.executable]);
  }
  return 'sha256:' + digest(JSON.stringify(entries));
}

function inspectArtifact(file, bytes, profile) {
  let architecture;
  if (file.type === 'elf') {
    if (bytes.length < 64 || bytes.readUInt32BE(0) !== 0x7f454c46 || bytes[4] !== 2 || bytes[5] !== 1 ||
        bytes[6] !== 1 || bytes.readUInt32LE(20) !== 1 || bytes.readUInt16LE(52) !== 64 ||
        bytes.readUInt16LE(18) !== (profile.target === 'x86_64' ? 62 : 183))
      throw new Error('ARTIFACT_MISMATCH');
    architecture = profile.target;
  }
  return { path: file.path, type: file.type, bytes: bytes.length, sha256: digest(bytes), ...(architecture ? { architecture } : {}) };
}

const quote = arg => "'" + arg.replaceAll("'", "'\\''") + "'";
function buildPipeline(steps, vars) {
  return steps.map(argv => argv.map(arg => {
    const value = Object.hasOwn(vars, arg) ? vars[arg] : arg;
    if (!value) throw new Error('EXECUTION_PROFILE_INVALID: a build step refers to an unconfigured value');
    return quote(value);
  }).join(' ')).join('\n');
}

function prepareBuild(dir, workspace, profile, kind, key, jobId, protectedPaths) {
  const bwrap = findBwrap();
  if (!bwrap) throw new Error('SANDBOX_UNAVAILABLE: build requires bubblewrap');
  const execution = { mode: 'strict', requiredUid: profile.requiredUid, network: false, referenceRoots: profile.sdkRoots };
  const options = { protectedPaths };
  validateExecutionProfile(execution, { root: dir, write: false }, options);
  const owner = process.getuid();
  const output = path.join(dir, profile.outputDir);
  let outputStat;
  try {
    outputStat = fs.lstatSync(output);
    if (fs.realpathSync(output) !== output) throw new Error();
  } catch { throw new Error('BUILD_OUTPUT_UNAVAILABLE: create the configured private build output directory locally'); }
  if (!outputStat.isDirectory() || outputStat.uid !== owner || (outputStat.mode & 0o077))
    throw new Error('BUILD_OUTPUT_UNAVAILABLE: build output directory must be owner-only');
  const relativeOutput = profile.outputDir + '/build-' + key.slice(0, 32);
  const receiptPath = relativeOutput + '/receipt.json';
  const run = path.join(dir, relativeOutput);
  try { fs.mkdirSync(run, { mode: 0o700 }); }
  catch (error) {
    if (error.code === 'EEXIST') throw Object.assign(new Error('BUILD_REQUEST_EXISTS: this key already has a build directory'),
      { details: { outputPath: relativeOutput + '/products', receiptPath } });
    throw new Error('BUILD_OUTPUT_UNAVAILABLE');
  }
  const source = path.join(run, 'source'), product = path.join(run, 'products');
  const fds = [];
  try {
    fs.mkdirSync(source, { mode: 0o700 });
    fs.mkdirSync(product, { mode: 0o700 });
    const identity = fs.lstatSync(product);
    const inputDigest = stageSources(profile, workspace, source);
    const checked = validateExecutionProfile(execution, { root: source, write: false }, options);
    const argv = [bwrap, ...buildSandboxArgs(source, source, checked, { buildOutput: product }), '--'];
    for (const directory of [source, product]) {
      const fd = fs.openSync(directory, directoryFlags);
      fds.push(fd);
      if (fs.realpathSync('/proc/self/fd/' + fd) !== directory) throw new Error('BUILD_OUTPUT_CHANGED');
    }
    const vars = { '@SOURCE@': '/source', '@OUTPUT@': '/build', '@COMPILER@': profile.compiler, '@SYSROOT@': profile.sysroot };
    const steps = [
      ...(profile.compiler ? [[profile.compiler, '--version']] : []),
      ...profile.actions[kind]
    ];
    argv.push('/usr/bin/prlimit', '--fsize=' + fileBudget, '--as=' + (2 * 1024 * MiB), '--core=0',
      '--', '/bin/sh', '-ec', buildPipeline(steps, vars));
    const env = { ...buildExecutionEnv(checked, {}), LANG: 'C', LC_ALL: 'C', PYTHONDONTWRITEBYTECODE: '1',
      ...(profile.compiler ? { CC: profile.compiler } : {}), ...(profile.sysroot ? { LOCALBRIDGE_SYSROOT: profile.sysroot } : {}) };
    const metadata = { kind: 'build', buildProfileId: profile.id, buildAction: kind, target: profile.target,
      ...(profile.compiler ? { compiler: profile.compiler } : {}), ...(profile.sysroot ? { sysroot: profile.sysroot } : {}),
      profileDigest: 'sha256:' + digest(JSON.stringify(profile)), sourceDigest: inputDigest,
      outputPath: relativeOutput + '/products', artifacts: [] };
    function finalize(success) {
      try {
        fs.rmSync(source, { recursive: true, force: true });
        if (!success || kind !== 'build') return {};
        const current = fs.lstatSync(product);
        if (current.dev !== identity.dev || current.ino !== identity.ino || fs.realpathSync(product) !== product) throw new Error('BUILD_OUTPUT_CHANGED');
        const artifacts = profile.artifacts.map(file => inspectArtifact(file, readRegular(product, file.path, fileBudget).bytes, profile));
        const receipt = path.join(dir, receiptPath), pending = receipt + '.pending';
        fs.writeFileSync(pending, JSON.stringify({ version: 1, ...metadata, jobId, artifacts }) + '\n', { flag: 'wx', mode: 0o600 });
        try { fs.linkSync(pending, receipt); }
        finally { fs.unlinkSync(pending); }
        return { artifacts, receiptPath };
      } catch (error) {
        return { buildError: ['BUILD_OUTPUT_CHANGED', 'ARTIFACT_MISMATCH'].includes(error.message) ? error.message : 'BUILD_ARTIFACT_UNAVAILABLE' };
      } finally { for (const fd of fds) fs.closeSync(fd); }
    }
    return { argv, env, executionMode: 'sandbox', sandboxed: true, metadata, finalize, fds };
  } catch (error) {
    for (const fd of fds) fs.closeSync(fd);
    fs.rmSync(run, { recursive: true, force: true });
    throw error;
  }
}

class BuildJobs {
  constructor(onEvent, { protectedPaths, runtimeInstanceId, beforeSpawn }) {
    this.jobs = new Jobs(onEvent, { runtimeInstanceId, beforeSpawn });
    this.protectedPaths = protectedPaths;
    this.requests = new Map();
  }
  authorized(w, request) {
    const profile = w?.buildProfiles?.find(p => p.id === request.profileId);
    return w?.enabled && !w.publicReadOnly && profile && grantKey(w, profile) === request.grant;
  }
  requestFor(w, id) {
    const request = [...this.requests.values()].find(entry => entry.jobId === id);
    if (!request || !this.authorized(w, request)) throw new Error('JOB_NOT_FOUND');
    return request;
  }
  async output(w, id, args) {
    this.requestFor(w, id);
    return this.jobs.getOutput(w, id, args);
  }
  cancel(w, id) {
    this.requestFor(w, id);
    return this.jobs.cancel(w.id, id, w.root);
  }
  async submit(w, args, active) {
    const profile = w.buildProfiles?.find(p => p.id === args.profileId);
    if (!profile?.actions[args.action] || w.publicReadOnly) throw new Error('PERMISSION_DENIED: build profile or action is not granted');
    const key = digest(JSON.stringify([w.id, w.root, args.idempotencyKey]));
    const grant = grantKey(w, profile);
    this.prune();
    const existing = this.requests.get(key);
    if (existing) {
      if (existing.grant !== grant || existing.action !== args.action) throw new Error('BUILD_REQUEST_CONFLICT');
      const queued = await existing.ready;
      return this.jobs.getOutput(w, queued.jobId, { waitMs: args.waitMs });
    }
    if (this.requests.size >= LIMITS.maxJobs) throw new Error('BUSY: build request capacity reached');
    const request = { profileId: profile.id, action: args.action, grant };
    request.ready = this.jobs.launch(w, { kind: 'build', timeoutSeconds: profile.timeoutSeconds }, async (dir, jobId) => {
      if (!this.authorized(await active(), request)) throw new Error('PERMISSION_DENIED: build grant changed before launch');
      return prepareBuild(dir, w, profile, args.action, key, jobId, this.protectedPaths);
    });
    this.requests.set(key, request);
    let started;
    try { started = await request.ready; }
    catch (error) { this.requests.delete(key); throw error; }
    request.jobId = started.jobId;
    return args.waitMs ? this.jobs.getOutput(w, started.jobId, { waitMs: args.waitMs }) : started;
  }
  enforce(workspaces) {
    for (const job of this.jobs.running()) {
      const w = workspaces?.find(entry => entry.id === job.workspaceId);
      try { this.requestFor(w, job.id); }
      catch { this.jobs.kill(job, 'revoked'); }
    }
  }
  list(w) {
    return this.jobs.list(w.id, w.root).filter(job =>
      [...this.requests.values()].some(request => request.jobId === job.jobId && this.authorized(w, request)));
  }
  prune() {
    this.jobs.prune();
    for (const [key, request] of this.requests)
      if (request.jobId && !this.jobs.jobs.has(request.jobId)) this.requests.delete(key);
  }
}

const buildInput = { profileId: identifier, action: z.enum(['configure', 'build', 'test']),
  idempotencyKey: identifier, waitMs: z.number().int().min(0).max(LIMITS.maxWaitMs).default(0) };
module.exports = { BuildJobs, buildInput, normalizeBuildProfiles };
