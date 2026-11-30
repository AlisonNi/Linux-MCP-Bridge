'use strict';
// RKNN NPU node, runtime, and fixed-model golden-output boundary.
// Verifies DRM render node (/dev/dri/renderD*), sysfs platform topology,
// runtime/driver metadata, model/input SHA-256 pinning, TOCTOU fstat
// consistency, and explicit release verification. Never opens real NPU nodes
// unless a caller explicitly supplies openNode.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { z } = require('zod');
const { decodeLinuxDev } = require('./v4l2-node.cjs');

const DRM_MAJOR = 226;
const hex64 = z.string().regex(/^[0-9a-f]{64}$/);
const safeLabel = z.string().min(1).max(64).regex(/^[^\x00-\x1f\x7f]+$/);
const uidOrGid = z.number().int().min(0).max(2147483647);

const rknnNodeSpecSchema = z.object({
  nodeName: z.string().regex(/^renderD(12[89]|1[3-9][0-9]|2[0-4][0-9]|25[0-5])$/),
  major: z.literal(DRM_MAJOR).default(DRM_MAJOR),
  minor: z.number().int().min(128).max(255),
  sysfsDevice: z.string().regex(/^\/sys\/devices\/[A-Za-z0-9._:@/-]{1,256}$/).refine(
    value => !value.split('/').includes('..') && !value.includes('//'),
    'INVALID_SYSFS_DEVICE'
  ),
  runtimePath: z.string().regex(/^\/usr\/lib(?:\/[A-Za-z0-9._+-]+)+$/).refine(
    value => !value.split('/').includes('..'),
    'INVALID_RUNTIME_PATH'
  ),
  runtimeSha256: hex64.optional(),
  expectedRuntimePrefix: safeLabel.optional(),
  expectedDriverPrefix: safeLabel.optional(),
  allowedUids: z.array(uidOrGid).min(1).max(8).default([0]),
  allowedGids: z.array(uidOrGid).min(1).max(8).default([107])
}).strict();

const rknnScenarioSchema = z.object({
  modelSha256: hex64,
  inputSha256: hex64,
  inputShape: z.array(z.number().int().min(1).max(4096)).min(1).max(6),
  inputDtype: z.enum(['uint8', 'int8', 'fp16', 'fp32']),
  goldenOutputs: z.array(z.number().finite()).min(1).max(1024),
  maxAbsError: z.number().min(0).max(1).default(0.01),
  minCosineSimilarity: z.number().min(0).max(1).default(0.999)
}).strict();

function refuse(code) {
  throw Object.assign(new Error(code), { code });
}

function canonicalRknnIdentity(rawSpec) {
  const parsed = rknnNodeSpecSchema.safeParse(rawSpec);
  if (!parsed.success) refuse('RKNN_POLICY_INVALID');
  const { major, minor, sysfsDevice, runtimePath, runtimeSha256 = null } = parsed.data;
  const digest = createHash('sha256')
    .update(JSON.stringify({ major, minor, sysfsDevice, runtimePath, runtimeSha256 }))
    .digest('hex')
    .slice(0, 48);
  return 'rknn_' + digest;
}

async function readBoundedText(filePath, maxBytes = 256) {
  const handle = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(maxBytes + 1);
    const { bytesRead } = await handle.read(buf, 0, buf.length, 0);
    if (bytesRead > maxBytes) refuse('RKNN_SYSFS_READ_LIMIT');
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

function validateRenderStat(st, spec) {
  if (!st || typeof st.mode !== 'number') refuse('RKNN_NODE_STAT_INVALID');
  if (typeof st.isSymbolicLink === 'function' && st.isSymbolicLink()) refuse('RKNN_NODE_SYMLINK_REFUSED');
  const isChar = typeof st.isCharacterDevice === 'function' ? st.isCharacterDevice() : (st.mode & 0o170000) === 0o020000;
  if (!isChar) refuse('RKNN_NODE_NOT_CHARDEV');
  const { major, minor } = decodeLinuxDev(st.rdev);
  if (major !== spec.major || minor !== spec.minor) refuse('RKNN_NODE_MAJOR_MINOR_MISMATCH');
  if (!spec.allowedUids.includes(st.uid) || !spec.allowedGids.includes(st.gid) || (st.mode & 0o007) !== 0) {
    refuse('RKNN_NODE_ACCESS_UNSAFE');
  }
  return { major, minor };
}

async function verifyRknnBoundary(rawSpec, {
  devRoot = '/dev',
  sysfsRoot = '/sys',
  statNode,
  statRuntime
} = {}) {
  const parsed = rknnNodeSpecSchema.safeParse(rawSpec);
  if (!parsed.success) refuse('RKNN_POLICY_INVALID');
  const spec = parsed.data;
  await ensureRealDirectory(devRoot, 'RKNN_ROOT_INVALID');
  await ensureRealDirectory(sysfsRoot, 'RKNN_ROOT_INVALID');

  const nodePath = path.join(devRoot, 'dri', spec.nodeName);
  const nodeStat = statNode
    ? await statNode(nodePath)
    : await fs.lstat(nodePath).catch(() => refuse('RKNN_NODE_MISSING'));
  const { major, minor } = validateRenderStat(nodeStat, spec);

  const drmClassDir = path.join(sysfsRoot, 'class', 'drm', spec.nodeName);
  const sysDev = await readBoundedText(path.join(drmClassDir, 'dev')).catch(() => refuse('RKNN_SYSFS_DEV_MISMATCH'));
  if (sysDev !== `${major}:${minor}`) refuse('RKNN_SYSFS_DEV_MISMATCH');

  const resolvedDevice = await fs.realpath(path.join(drmClassDir, 'device')).catch(() => refuse('RKNN_SYSFS_DEVICE_MISMATCH'));
  const devicesRoot = path.join(sysfsRoot, 'devices');
  const rel = path.relative(devicesRoot, resolvedDevice);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) refuse('RKNN_SYSFS_DEVICE_MISMATCH');
  const normalizedSysfsDevice = '/sys/devices/' + rel.split(path.sep).join('/');
  if (normalizedSysfsDevice !== spec.sysfsDevice) refuse('RKNN_SYSFS_DEVICE_MISMATCH');

  const rtStat = statRuntime
    ? await statRuntime(spec.runtimePath)
    : await fs.stat(spec.runtimePath).catch(() => refuse('RKNN_RUNTIME_MISSING'));
  if (!rtStat || typeof rtStat.isFile !== 'function' || !rtStat.isFile()) refuse('RKNN_RUNTIME_MISSING');

  return Object.freeze({
    nodeName: spec.nodeName,
    nodePath,
    major,
    minor,
    sysfsDevice: normalizedSysfsDevice,
    runtimePath: spec.runtimePath,
    uid: nodeStat.uid,
    gid: nodeStat.gid,
    mode: nodeStat.mode & 0o777,
    dev: nodeStat.dev,
    ino: nodeStat.ino,
    rdev: nodeStat.rdev,
    identity: canonicalRknnIdentity(spec)
  });
}

function compareGoldenOutputs(actual, golden) {
  if (!Array.isArray(actual) || actual.length !== golden.length || actual.some(v => typeof v !== 'number' || !Number.isFinite(v))) {
    refuse('RKNN_OUTPUT_INVALID');
  }
  let maxAbsError = 0, dot = 0, normA = 0, normG = 0;
  for (let i = 0; i < golden.length; i++) {
    const err = Math.abs(actual[i] - golden[i]);
    if (err > maxAbsError) maxAbsError = err;
    dot += actual[i] * golden[i];
    normA += actual[i] * actual[i];
    normG += golden[i] * golden[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normG);
  const cosineSimilarity = denom === 0 ? (maxAbsError === 0 ? 1 : 0) : dot / denom;
  return {
    maxAbsError: Math.round(maxAbsError * 1e6) / 1e6,
    cosineSimilarity: Math.round(cosineSimilarity * 1e6) / 1e6
  };
}

async function runRknnInference({
  spec,
  scenario,
  devRoot = '/dev',
  sysfsRoot = '/sys',
  statNode,
  statRuntime,
  openNode,
  verifyReleased,
  signal
}) {
  const parsedSpec = rknnNodeSpecSchema.parse(spec);
  const parsedScenario = rknnScenarioSchema.parse(scenario);
  if (typeof openNode !== 'function') refuse('RKNN_ADAPTER_UNAVAILABLE');
  const verified = await verifyRknnBoundary(parsedSpec, { devRoot, sysfsRoot, statNode, statRuntime });
  signal?.throwIfAborted();

  const handle = await openNode(verified.nodePath, { spec: parsedSpec, verified }, signal);
  if (!handle || typeof handle.fstat !== 'function' || typeof handle.infer !== 'function' || typeof handle.close !== 'function') {
    refuse('RKNN_OPEN_INVALID');
  }

  let cleanupVerified = false;
  let result = null;
  let errorCode = null;
  try {
    const openStat = await handle.fstat();
    validateRenderStat(openStat, parsedSpec);
    if (openStat.dev !== verified.dev || openStat.ino !== verified.ino || openStat.rdev !== verified.rdev ||
        openStat.uid !== verified.uid || openStat.gid !== verified.gid) {
      refuse('DEVICE_CHANGED');
    }
    const output = await handle.infer(parsedScenario, signal);
    if (!output || output.modelSha256 !== parsedScenario.modelSha256) refuse('RKNN_MODEL_MISMATCH');
    if (output.inputSha256 !== parsedScenario.inputSha256) refuse('RKNN_INPUT_MISMATCH');
    if (parsedSpec.expectedRuntimePrefix && !String(output.runtimeVersion || '').startsWith(parsedSpec.expectedRuntimePrefix)) {
      refuse('RKNN_RUNTIME_MISMATCH');
    }
    if (parsedSpec.expectedDriverPrefix && !String(output.driverVersion || '').startsWith(parsedSpec.expectedDriverPrefix)) {
      refuse('RKNN_DRIVER_MISMATCH');
    }
    const metrics = compareGoldenOutputs(output.outputs, parsedScenario.goldenOutputs);
    const goldenMatch = metrics.maxAbsError <= parsedScenario.maxAbsError &&
      metrics.cosineSimilarity >= parsedScenario.minCosineSimilarity;
    if (!goldenMatch) refuse('RKNN_GOLDEN_MISMATCH');
    const outputSha256 = createHash('sha256').update(JSON.stringify(output.outputs)).digest('hex');
    result = {
      identity: verified.identity,
      runtimeVersion: String(output.runtimeVersion || 'unknown'),
      driverVersion: String(output.driverVersion || 'unknown'),
      modelSha256: output.modelSha256,
      inputSha256: output.inputSha256,
      outputSha256,
      maxAbsError: metrics.maxAbsError,
      cosineSimilarity: metrics.cosineSimilarity,
      goldenMatch: true
    };
  } catch (error) {
    errorCode = error.code || error.message || 'RKNN_FAILED';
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
    ...(result && cleanupVerified ? { evidence: result } : {})
  };
}

module.exports = {
  DRM_MAJOR,
  rknnNodeSpecSchema,
  rknnScenarioSchema,
  canonicalRknnIdentity,
  verifyRknnBoundary,
  compareGoldenOutputs,
  runRknnInference
};
