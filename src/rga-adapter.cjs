'use strict';
// RGA 2D hardware accelerator node, backend, and software-reference boundary.
// Verifies /dev/rga misc character device (major 10), sysfs binding, actual
// hardware backend (refuses silent CPU fallback), software-reference pixel
// error tolerance, TOCTOU fstat consistency, and verified release.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { z } = require('zod');
const { decodeLinuxDev } = require('./v4l2-node.cjs');

const MISC_MAJOR = 10;
const uidOrGid = z.number().int().min(0).max(2147483647);

const rgaNodeSpecSchema = z.object({
  nodeName: z.literal('rga').default('rga'),
  major: z.literal(MISC_MAJOR).default(MISC_MAJOR),
  minor: z.number().int().min(0).max(255),
  runtimePath: z.string().regex(/^\/usr\/lib(?:\/[A-Za-z0-9._+-]+)+$/).refine(
    value => !value.split('/').includes('..'),
    'INVALID_RUNTIME_PATH'
  ),
  allowedUids: z.array(uidOrGid).min(1).max(8).default([0]),
  allowedGids: z.array(uidOrGid).min(1).max(8).default([44])
}).strict();

const dimSchema = z.object({
  width: z.number().int().min(1).max(1920),
  height: z.number().int().min(1).max(1080),
  pixelFormat: z.enum(['RGB888', 'RGBA8888'])
}).strict();

const rgaScenarioSchema = z.object({
  operation: z.enum(['rgb_to_bgr', 'rotate90', 'crop']),
  src: dimSchema,
  dst: dimSchema,
  cropRect: z.object({
    x: z.number().int().min(0),
    y: z.number().int().min(0),
    width: z.number().int().min(1),
    height: z.number().int().min(1)
  }).strict().optional(),
  expectedBackend: z.enum(['rga3', 'rga2', 'rga-hw']),
  maxChannelError: z.number().int().min(0).max(4).default(1),
  maxMeanAbsError: z.number().min(0).max(2).default(0.5)
}).strict();

function refuse(code) {
  throw Object.assign(new Error(code), { code });
}

const bytesPerPixel = fmt => fmt === 'RGBA8888' ? 4 : 3;

function canonicalRgaIdentity(rawSpec) {
  const parsed = rgaNodeSpecSchema.safeParse(rawSpec);
  if (!parsed.success) refuse('RGA_POLICY_INVALID');
  const { nodeName, major, minor, runtimePath } = parsed.data;
  const digest = createHash('sha256')
    .update(JSON.stringify({ nodeName, major, minor, runtimePath }))
    .digest('hex')
    .slice(0, 48);
  return 'rga_' + digest;
}

async function readBoundedText(filePath, maxBytes = 128) {
  const handle = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(maxBytes + 1);
    const { bytesRead } = await handle.read(buf, 0, buf.length, 0);
    if (bytesRead > maxBytes) refuse('RGA_SYSFS_READ_LIMIT');
    return buf.subarray(0, bytesRead).toString('utf8').trim();
  } finally {
    await handle.close();
  }
}

async function ensureRealDirectory(dirPath, code) {
  if (typeof dirPath !== 'string' || !path.isAbsolute(dirPath)) refuse(code);
  const st = await fs.lstat(dirPath).catch(() => refuse(code));
  if (st.isSymbolicLink() || !st.isDirectory()) refuse(code);
  const real = await fs.realpath(dirPath).catch(() => refuse(code));
  if (real !== dirPath) refuse(code);
}

function validateMiscStat(st, spec) {
  if (!st || typeof st.mode !== 'number') refuse('RGA_NODE_STAT_INVALID');
  if (typeof st.isSymbolicLink === 'function' && st.isSymbolicLink()) refuse('RGA_NODE_SYMLINK_REFUSED');
  const isChar = typeof st.isCharacterDevice === 'function' ? st.isCharacterDevice() : (st.mode & 0o170000) === 0o020000;
  if (!isChar) refuse('RGA_NODE_NOT_CHARDEV');
  const { major, minor } = decodeLinuxDev(st.rdev);
  if (major !== spec.major || minor !== spec.minor) refuse('RGA_NODE_MAJOR_MINOR_MISMATCH');
  if (!spec.allowedUids.includes(st.uid) || !spec.allowedGids.includes(st.gid) || (st.mode & 0o007) !== 0) {
    refuse('RGA_NODE_ACCESS_UNSAFE');
  }
  return { major, minor };
}

async function verifyRgaBoundary(rawSpec, {
  devRoot = '/dev',
  sysfsRoot = '/sys',
  statNode,
  statRuntime
} = {}) {
  const parsed = rgaNodeSpecSchema.safeParse(rawSpec);
  if (!parsed.success) refuse('RGA_POLICY_INVALID');
  const spec = parsed.data;
  await ensureRealDirectory(devRoot, 'RGA_ROOT_INVALID');
  await ensureRealDirectory(sysfsRoot, 'RGA_ROOT_INVALID');

  const nodePath = path.join(devRoot, spec.nodeName);
  const nodeStat = statNode
    ? await statNode(nodePath)
    : await fs.lstat(nodePath).catch(() => refuse('RGA_NODE_MISSING'));
  const { major, minor } = validateMiscStat(nodeStat, spec);

  const sysDev = await readBoundedText(path.join(sysfsRoot, 'class', 'misc', spec.nodeName, 'dev'))
    .catch(() => refuse('RGA_SYSFS_DEV_MISMATCH'));
  if (sysDev !== `${major}:${minor}`) refuse('RGA_SYSFS_DEV_MISMATCH');

  const rtStat = statRuntime
    ? await statRuntime(spec.runtimePath)
    : await fs.stat(spec.runtimePath).catch(() => refuse('RGA_RUNTIME_MISSING'));
  if (!rtStat || typeof rtStat.isFile !== 'function' || !rtStat.isFile()) refuse('RGA_RUNTIME_MISSING');

  return Object.freeze({
    nodeName: spec.nodeName,
    nodePath,
    major,
    minor,
    runtimePath: spec.runtimePath,
    uid: nodeStat.uid,
    gid: nodeStat.gid,
    mode: nodeStat.mode & 0o777,
    dev: nodeStat.dev,
    ino: nodeStat.ino,
    rdev: nodeStat.rdev,
    identity: canonicalRgaIdentity(spec)
  });
}

function computeSoftwareReference(srcBuffer, scenario) {
  const s = rgaScenarioSchema.parse(scenario);
  const srcBpp = bytesPerPixel(s.src.pixelFormat);
  const dstBpp = bytesPerPixel(s.dst.pixelFormat);
  if (!Buffer.isBuffer(srcBuffer) || srcBuffer.length !== s.src.width * s.src.height * srcBpp) {
    refuse('RGA_INPUT_INVALID');
  }
  const out = Buffer.alloc(s.dst.width * s.dst.height * dstBpp);
  if (s.operation === 'rgb_to_bgr') {
    if (s.src.width !== s.dst.width || s.src.height !== s.dst.height || srcBpp !== dstBpp) refuse('RGA_POLICY_INVALID');
    for (let i = 0; i < srcBuffer.length; i += srcBpp) {
      out[i] = srcBuffer[i + 2];
      out[i + 1] = srcBuffer[i + 1];
      out[i + 2] = srcBuffer[i];
      if (srcBpp === 4) out[i + 3] = srcBuffer[i + 3];
    }
    return out;
  }
  if (s.operation === 'rotate90') {
    if (s.dst.width !== s.src.height || s.dst.height !== s.src.width || srcBpp !== dstBpp) refuse('RGA_POLICY_INVALID');
    for (let y = 0; y < s.src.height; y++) {
      for (let x = 0; x < s.src.width; x++) {
        const srcIdx = (y * s.src.width + x) * srcBpp;
        const dstX = s.src.height - 1 - y;
        const dstY = x;
        const dstIdx = (dstY * s.dst.width + dstX) * dstBpp;
        for (let c = 0; c < srcBpp; c++) out[dstIdx + c] = srcBuffer[srcIdx + c];
      }
    }
    return out;
  }
  if (s.operation === 'crop') {
    const rect = s.cropRect;
    if (!rect || rect.width !== s.dst.width || rect.height !== s.dst.height ||
        rect.x + rect.width > s.src.width || rect.y + rect.height > s.src.height || srcBpp !== dstBpp) {
      refuse('RGA_POLICY_INVALID');
    }
    for (let y = 0; y < rect.height; y++) {
      for (let x = 0; x < rect.width; x++) {
        const srcIdx = ((rect.y + y) * s.src.width + (rect.x + x)) * srcBpp;
        const dstIdx = (y * rect.width + x) * dstBpp;
        for (let c = 0; c < srcBpp; c++) out[dstIdx + c] = srcBuffer[srcIdx + c];
      }
    }
    return out;
  }
  refuse('RGA_POLICY_INVALID');
}

function compareImageBuffers(actual, reference) {
  if (!Buffer.isBuffer(actual) || !Buffer.isBuffer(reference) || actual.length !== reference.length) {
    refuse('RGA_OUTPUT_INVALID');
  }
  let maxChannelError = 0, totalAbsError = 0;
  for (let i = 0; i < actual.length; i++) {
    const diff = Math.abs(actual[i] - reference[i]);
    if (diff > maxChannelError) maxChannelError = diff;
    totalAbsError += diff;
  }
  const meanAbsError = actual.length === 0 ? 0 : Math.round((totalAbsError / actual.length) * 1e6) / 1e6;
  return { maxChannelError, meanAbsError };
}

async function runRgaTransform({
  spec,
  scenario,
  srcBuffer,
  devRoot = '/dev',
  sysfsRoot = '/sys',
  statNode,
  statRuntime,
  openNode,
  verifyReleased,
  signal
}) {
  const parsedSpec = rgaNodeSpecSchema.parse(spec);
  const parsedScenario = rgaScenarioSchema.parse(scenario);
  if (typeof openNode !== 'function') refuse('RGA_ADAPTER_UNAVAILABLE');
  const reference = computeSoftwareReference(srcBuffer, parsedScenario);
  const verified = await verifyRgaBoundary(parsedSpec, { devRoot, sysfsRoot, statNode, statRuntime });
  signal?.throwIfAborted();

  const handle = await openNode(verified.nodePath, { spec: parsedSpec, verified }, signal);
  if (!handle || typeof handle.fstat !== 'function' || typeof handle.transform !== 'function' || typeof handle.close !== 'function') {
    refuse('RGA_OPEN_INVALID');
  }

  let cleanupVerified = false;
  let evidence = null;
  let errorCode = null;
  try {
    const openStat = await handle.fstat();
    validateMiscStat(openStat, parsedSpec);
    if (openStat.dev !== verified.dev || openStat.ino !== verified.ino || openStat.rdev !== verified.rdev ||
        openStat.uid !== verified.uid || openStat.gid !== verified.gid) {
      refuse('DEVICE_CHANGED');
    }
    const output = await handle.transform(srcBuffer, parsedScenario, signal);
    if (!output || output.backend !== parsedScenario.expectedBackend) refuse('RGA_BACKEND_MISMATCH');
    const metrics = compareImageBuffers(output.bytes, reference);
    if (metrics.maxChannelError > parsedScenario.maxChannelError || metrics.meanAbsError > parsedScenario.maxMeanAbsError) {
      refuse('RGA_TOLERANCE_EXCEEDED');
    }
    evidence = {
      identity: verified.identity,
      operation: parsedScenario.operation,
      backend: output.backend,
      inputSha256: createHash('sha256').update(srcBuffer).digest('hex'),
      actualSha256: createHash('sha256').update(output.bytes).digest('hex'),
      referenceSha256: createHash('sha256').update(reference).digest('hex'),
      maxChannelError: metrics.maxChannelError,
      meanAbsError: metrics.meanAbsError,
      withinTolerance: true
    };
  } catch (error) {
    errorCode = error.code || error.message || 'RGA_FAILED';
  } finally {
    try {
      const closed = await handle.close();
      cleanupVerified = closed === true && (typeof verifyReleased === 'function' ? (await verifyReleased(handle)) === true : true);
    } catch {
      cleanupVerified = false;
    }
  }
  return {
    state: !cleanupVerified ? 'unknown' : errorCode ? 'failed' : 'passed',
    reason: !cleanupVerified ? 'CLEANUP_UNVERIFIED' : errorCode,
    cleanupVerified,
    ...(evidence && cleanupVerified ? { evidence } : {})
  };
}

module.exports = {
  MISC_MAJOR,
  rgaNodeSpecSchema,
  rgaScenarioSchema,
  canonicalRgaIdentity,
  verifyRgaBoundary,
  computeSoftwareReference,
  compareImageBuffers,
  runRgaTransform
};
