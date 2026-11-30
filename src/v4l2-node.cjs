'use strict';
// V4L2 node identity and access boundary. Verifies canonical node name,
// character-device major/minor, ownership/mode, sysfs topology, TOCTOU fstat
// consistency, capability pinning, and post-close release verification.
// Never opens real /dev/video* unless a caller explicitly supplies an opener.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { z } = require('zod');

const V4L2_MAJOR = 81;
const V4L2_CAP_VIDEO_CAPTURE = 0x00000001;
const V4L2_CAP_VIDEO_CAPTURE_MPLANE = 0x00001000;
const CAPTURE_CAPS = V4L2_CAP_VIDEO_CAPTURE | V4L2_CAP_VIDEO_CAPTURE_MPLANE;

const safeLabel = z.string().min(1).max(64).regex(/^[^\x00-\x1f\x7f]+$/);
const uidOrGid = z.number().int().min(0).max(2147483647);

const v4l2NodeSpecSchema = z.object({
  nodeName: z.string().regex(/^video(0|[1-9][0-9]{0,2})$/),
  major: z.literal(V4L2_MAJOR).default(V4L2_MAJOR),
  minor: z.number().int().min(0).max(255),
  name: safeLabel,
  sysfsDevice: z.string().regex(/^\/sys\/devices\/[A-Za-z0-9._:@/-]{1,256}$/).refine(
    value => !value.split('/').includes('..') && !value.includes('//'),
    'INVALID_SYSFS_DEVICE'
  ),
  driver: safeLabel.optional(),
  busInfo: safeLabel.optional(),
  allowedUids: z.array(uidOrGid).min(1).max(8).default([0]),
  allowedGids: z.array(uidOrGid).min(1).max(8).default([44])
}).strict();

function refuse(code) {
  throw Object.assign(new Error(code), { code });
}

function decodeLinuxDev(rdev) {
  const value = typeof rdev === 'bigint' ? rdev : BigInt(rdev);
  if (value < 0n) refuse('V4L2_NODE_MAJOR_MINOR_MISMATCH');
  const major = Number(((value >> 8n) & 0xfffn) | ((value >> 32n) & ~0xfffn));
  const minor = Number((value & 0xffn) | ((value >> 12n) & ~0xffn));
  return { major, minor };
}

function encodeLinuxDev(major, minor) {
  const maj = BigInt(major);
  const min = BigInt(minor);
  return Number(((min & 0xffn) | ((maj & 0xfffn) << 8n) | ((min & ~0xffn) << 12n) | ((maj & ~0xfffn) << 32n)));
}

function canonicalV4l2Identity(rawSpec) {
  const parsed = v4l2NodeSpecSchema.safeParse(rawSpec);
  if (!parsed.success) refuse('V4L2_POLICY_INVALID');
  const { major, minor, name, sysfsDevice, driver = null, busInfo = null } = parsed.data;
  const digest = createHash('sha256')
    .update(JSON.stringify({ major, minor, name, sysfsDevice, driver, busInfo }))
    .digest('hex')
    .slice(0, 48);
  return 'v4l2_' + digest;
}

async function readBoundedText(filePath, maxBytes = 256) {
  const handle = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(maxBytes + 1);
    const { bytesRead } = await handle.read(buf, 0, buf.length, 0);
    if (bytesRead > maxBytes) refuse('V4L2_SYSFS_READ_LIMIT');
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

function validateNodeStat(st, spec) {
  if (!st || typeof st.mode !== 'number') refuse('V4L2_NODE_STAT_INVALID');
  if (typeof st.isSymbolicLink === 'function' && st.isSymbolicLink()) refuse('V4L2_NODE_SYMLINK_REFUSED');
  const isChar = typeof st.isCharacterDevice === 'function' ? st.isCharacterDevice() : (st.mode & 0o170000) === 0o020000;
  if (!isChar) refuse('V4L2_NODE_NOT_CHARDEV');
  const { major, minor } = decodeLinuxDev(st.rdev);
  if (major !== spec.major || minor !== spec.minor) refuse('V4L2_NODE_MAJOR_MINOR_MISMATCH');
  if (!spec.allowedUids.includes(st.uid) || !spec.allowedGids.includes(st.gid) || (st.mode & 0o007) !== 0) {
    refuse('V4L2_NODE_ACCESS_UNSAFE');
  }
  return { major, minor };
}

async function verifyV4l2NodeBoundary(rawSpec, {
  devRoot = '/dev',
  sysfsRoot = '/sys',
  statNode
} = {}) {
  const parsed = v4l2NodeSpecSchema.safeParse(rawSpec);
  if (!parsed.success) refuse('V4L2_POLICY_INVALID');
  const spec = parsed.data;
  await ensureRealDirectory(devRoot, 'V4L2_ROOT_INVALID');
  await ensureRealDirectory(sysfsRoot, 'V4L2_ROOT_INVALID');

  const nodePath = path.join(devRoot, spec.nodeName);
  const nodeStat = statNode
    ? await statNode(nodePath)
    : await fs.lstat(nodePath).catch(() => refuse('V4L2_NODE_MISSING'));
  const { major, minor } = validateNodeStat(nodeStat, spec);

  const classNodeDir = path.join(sysfsRoot, 'class', 'video4linux', spec.nodeName);
  const sysDevText = await readBoundedText(path.join(classNodeDir, 'dev')).catch(err => {
    if (err.code === 'V4L2_SYSFS_READ_LIMIT') throw err;
    refuse('V4L2_SYSFS_DEV_MISMATCH');
  });
  if (sysDevText !== `${major}:${minor}`) refuse('V4L2_SYSFS_DEV_MISMATCH');

  const sysName = await readBoundedText(path.join(classNodeDir, 'name')).catch(err => {
    if (err.code === 'V4L2_SYSFS_READ_LIMIT') throw err;
    refuse('V4L2_SYSFS_NAME_MISMATCH');
  });
  if (sysName !== spec.name) refuse('V4L2_SYSFS_NAME_MISMATCH');

  const deviceLink = path.join(classNodeDir, 'device');
  const resolvedDevice = await fs.realpath(deviceLink).catch(() => refuse('V4L2_SYSFS_DEVICE_MISMATCH'));
  const devicesRoot = path.join(sysfsRoot, 'devices');
  const rel = path.relative(devicesRoot, resolvedDevice);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) refuse('V4L2_SYSFS_DEVICE_MISMATCH');
  const normalizedSysfsDevice = '/sys/devices/' + rel.split(path.sep).join('/');
  if (normalizedSysfsDevice !== spec.sysfsDevice) refuse('V4L2_SYSFS_DEVICE_MISMATCH');

  return Object.freeze({
    nodeName: spec.nodeName,
    nodePath,
    major,
    minor,
    name: sysName,
    sysfsDevice: normalizedSysfsDevice,
    uid: nodeStat.uid,
    gid: nodeStat.gid,
    mode: nodeStat.mode & 0o777,
    dev: nodeStat.dev,
    ino: nodeStat.ino,
    rdev: nodeStat.rdev,
    identity: canonicalV4l2Identity(spec)
  });
}

function createV4l2BoundaryAdapter({
  specsByDeviceId,
  devRoot = '/dev',
  sysfsRoot = '/sys',
  statNode,
  openNode,
  queryCap,
  verifyFdClosed
} = {}) {
  if (!(specsByDeviceId instanceof Map) || typeof openNode !== 'function') {
    refuse('V4L2_POLICY_INVALID');
  }
  return {
    async open(device, signal) {
      signal?.throwIfAborted();
      const rawSpec = specsByDeviceId.get(device.id);
      if (!rawSpec) refuse('V4L2_POLICY_INVALID');
      const spec = v4l2NodeSpecSchema.parse(rawSpec);
      const verified = await verifyV4l2NodeBoundary(spec, { devRoot, sysfsRoot, statNode });
      signal?.throwIfAborted();
      if (verified.identity !== device.identity) refuse('DEVICE_CHANGED');

      const handle = await openNode(verified.nodePath, {
        flags: 'O_RDWR|O_NONBLOCK|O_CLOEXEC|O_NOFOLLOW',
        spec,
        verified
      }, signal);
      if (!handle || typeof handle.fstat !== 'function' || typeof handle.close !== 'function') {
        refuse('V4L2_OPEN_INVALID');
      }

      const closeAndVerify = async () => {
        const closed = await handle.close();
        if (closed !== true) return false;
        if (typeof verifyFdClosed === 'function') {
          return (await verifyFdClosed(handle)) === true;
        }
        return typeof handle.isClosed === 'function' ? handle.isClosed() === true : true;
      };

      try {
        signal?.throwIfAborted();
        const openStat = await handle.fstat();
        validateNodeStat(openStat, spec);
        if (openStat.dev !== verified.dev || openStat.ino !== verified.ino || openStat.rdev !== verified.rdev ||
            openStat.uid !== verified.uid || openStat.gid !== verified.gid) {
          refuse('DEVICE_CHANGED');
        }
        if (typeof queryCap === 'function') {
          const cap = await queryCap(handle, signal);
          const caps = typeof cap?.deviceCaps === 'number' ? cap.deviceCaps : cap?.capabilities;
          if (!cap || typeof caps !== 'number' || (caps & CAPTURE_CAPS) === 0) refuse('DEVICE_CHANGED');
          if (spec.driver && cap.driver !== spec.driver) refuse('DEVICE_CHANGED');
          if (spec.busInfo && cap.busInfo !== spec.busInfo) refuse('DEVICE_CHANGED');
        }
      } catch (error) {
        try { await closeAndVerify(); } catch { /* Best-effort close on open-time verification failure. */ }
        throw error;
      }

      return {
        identity: verified.identity,
        negotiate: (format, sig) => handle.negotiate(format, sig),
        readFrame: sig => handle.readFrame(sig),
        close: closeAndVerify
      };
    }
  };
}

module.exports = {
  V4L2_MAJOR,
  V4L2_CAP_VIDEO_CAPTURE,
  V4L2_CAP_VIDEO_CAPTURE_MPLANE,
  v4l2NodeSpecSchema,
  decodeLinuxDev,
  encodeLinuxDev,
  canonicalV4l2Identity,
  verifyV4l2NodeBoundary,
  createV4l2BoundaryAdapter
};
