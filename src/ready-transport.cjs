'use strict';
// Explicit Linux transport only. Never discovers NOTIFY_SOCKET, grants E2 authority,
// or becomes the notify callback of any normal/lab role automatically.
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { constants } = require('node:fs');
const { execFile } = require('node:child_process'), { promisify } = require('node:util');
const { z } = require('zod');
const { processIdentity } = require('./worker-prototype.cjs');
const execute = promisify(execFile), SOURCE = path.join(__dirname, 'native/ready-transport.c');
const BINARY = 'ready-transport.node', RECEIPT = 'ready-transport-build.json';
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const fail = code => { throw Object.assign(new Error(code), { code }); };
const receiptSchema = z.object({ version: z.literal(1), platform: z.literal('linux'), arch: z.string(),
  napi: z.literal(8), sourceHash: z.string().regex(/^[a-f0-9]{64}$/), binaryHash: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
async function privateDirectory(directory) {
  if (process.platform !== 'linux' || typeof directory !== 'string' || !path.isAbsolute(directory) || path.normalize(directory) !== directory || directory.includes('\0')) fail('READY_DIRECTORY_INVALID');
  const st = await fs.lstat(directory);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o700 || await fs.realpath(directory) !== directory) fail('READY_DIRECTORY_INVALID');
  return st;
}
async function privateFile(file, limit) {
  const handle = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const before = await handle.stat();
    const valid = s => s.isFile() && s.uid === process.getuid() && s.nlink === 1 && (s.mode & 0o777) === 0o600 && s.size <= limit;
    if (!valid(before)) fail('READY_ARTIFACT_UNVERIFIED');
    const buffer = Buffer.alloc(limit + 1); let length = 0;
    while (length < buffer.length) { const r = await handle.read(buffer, length, buffer.length - length, null); if (!r.bytesRead) break; length += r.bytesRead; }
    const bytes = buffer.subarray(0, length);
    const after = await handle.stat(), named = await fs.lstat(file);
    if (bytes.length > limit || !valid(after) || !valid(named) || before.ino !== after.ino || before.dev !== after.dev ||
        after.ino !== named.ino || after.dev !== named.dev || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) fail('READY_ARTIFACT_UNVERIFIED');
    return bytes;
  } finally { await handle.close(); }
}
async function buildReadyTransport({ directory } = {}) {
  await privateDirectory(directory);
  // An occupied build directory is not a rebuild permit. Never overwrite artifacts.
  if ((await fs.readdir(directory)).length) fail('READY_BUILD_DIRECTORY_OCCUPIED');
  const sourceHash = digest(await fs.readFile(SOURCE));
  const build = await fs.mkdtemp(path.join(directory, '.build-'));
  try {
    const include = path.resolve(path.dirname(process.execPath), '../include/node');
    await fs.access(path.join(include, 'node_api.h'));
    try {
      await execute('/usr/bin/cc', ['-std=c11', '-Wall', '-Wextra', '-Wpedantic', '-Werror', '-Wconversion',
        '-DNAPI_VERSION=8', '-fPIC', '-shared', '-O2', '-I', include, SOURCE, '-o', path.join(build, BINARY)],
      { timeout: 10000, maxBuffer: 4096, encoding: 'utf8', env: { PATH: '/usr/bin:/bin', LANG: 'C' } });
    } catch { fail('READY_BUILD_UNVERIFIED'); }
    if (sourceHash !== digest(await fs.readFile(SOURCE))) fail('READY_SOURCE_CHANGED');
    const compiled = path.join(build, BINARY); await fs.chmod(compiled, 0o600);
    const receipt = { version: 1, platform: 'linux', arch: process.arch, napi: 8,
      sourceHash, binaryHash: digest(await privateFile(compiled, 1024 * 1024)) };
    // copyFile EXCL has no replacement/rename over an unknown destination.
    await fs.copyFile(compiled, path.join(directory, BINARY), constants.COPYFILE_EXCL);
    await fs.writeFile(path.join(directory, RECEIPT), JSON.stringify(receipt) + '\n', { flag: 'wx', mode: 0o600 });
    return Object.freeze({ built: true, napi: 8, arch: process.arch, directory, serviceActivated: false });
  } finally { await fs.rm(build, { recursive: true, force: true }); }
}
// Read-only artifact preflight shared by the owner (before binding the manifest)
// and the guard (before loading the compiled transport). Never loads native code.
async function verifyReadyTransportArtifacts(directory) {
  const st = await privateDirectory(directory);
  let receipt;
  try { receipt = receiptSchema.parse(JSON.parse((await privateFile(path.join(directory, RECEIPT), 4096)).toString('utf8'))); }
  catch { fail('READY_ARTIFACT_UNVERIFIED'); }
  if (receipt.arch !== process.arch || receipt.sourceHash !== digest(await fs.readFile(SOURCE)) ||
      receipt.binaryHash !== digest(await privateFile(path.join(directory, BINARY), 1024 * 1024))) fail('READY_ARTIFACT_UNVERIFIED');
  return Object.freeze({ receipt, directory, dev: String(st.dev), ino: String(st.ino) });
}
function target(value) {
  if (typeof value !== 'string' || value.includes('\0') || /[\x01-\x1f\x7f]/.test(value) ||
      !['/', '@'].includes(value[0]) || value.length < 2 || Buffer.byteLength(value) > (value[0] === '/' ? 107 : 108) ||
      value[0] === '/' && path.normalize(value) !== value) fail('READY_TARGET_INVALID');
  return value;
}
async function loadReadyTransport({ directory, socketPath } = {}) {
  const expected = await privateDirectory(directory), destination = target(socketPath);
  await verifyReadyTransportArtifacts(directory);
  if (Number(process.versions.napi) < 8) fail('READY_ARTIFACT_UNVERIFIED');
  // Same-UID cooperating process boundary, like the other local worker prototypes.
  // This hash check is not a sandbox for untrusted native code.
  const native = require(path.join(directory, BINARY)), identity = await processIdentity();
  if (typeof native.sendReady !== 'function') fail('READY_ARTIFACT_UNVERIFIED');
  let used = false;
  return Object.freeze({ experimental: true, deploymentReady: false, automaticNotify: false,
    async sendReady({ signal } = {}) {
      if (signal !== undefined && !(signal instanceof AbortSignal)) fail('READY_SIGNAL_INVALID');
      if (used) fail('READY_ALREADY_USED');
      used = true; // Even a refusal/uncertain send never becomes an automatic retry.
      if (signal?.aborted) fail('READY_ABORTED');
      const now = await processIdentity(), current = await privateDirectory(directory);
      if (!['pid', 'bootId', 'startTime'].every(k => now[k] === identity[k]) || current.dev !== expected.dev || current.ino !== expected.ino) fail('READY_IDENTITY_CHANGED');
      if (signal?.aborted) fail('READY_ABORTED');
      const accepted = native.sendReady(destination);
      if (accepted !== true) fail('READY_SEND_UNVERIFIED');
      return { sent: true, bytes: 7, senderPid: identity.pid, readyObserved: false, deploymentReady: false };
    }
  });
}
module.exports = { buildReadyTransport, loadReadyTransport, verifyReadyTransportArtifacts };
