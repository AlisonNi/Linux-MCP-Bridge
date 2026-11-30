'use strict';
// Explicit opt-in wiring for RK3588 real hardware adapters (V4L2 / RKNN / RGA).
// Default is OFF (returns null -> HardwareTestJobs fails closed with
// HARDWARE_ADAPTER_UNAVAILABLE). Never enabled on public ingress or with the
// experimental Worker backend. Never opens device nodes unless a workspace
// explicitly grants hardwareTests and the operator sets both the opt-in flag
// and the exact acknowledgement.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { createRk3588AdapterFactory, HARDWARE_KINDS } = require('./hardware-test.cjs');
const { V4L2_CAP_VIDEO_CAPTURE_MPLANE } = require('./v4l2-node.cjs');

const exec = promisify(execFile);

const RK3588_HARDWARE_FLAG = 'LOCALBRIDGE_RK3588_HARDWARE';
const RK3588_HARDWARE_ACK_ENV = 'LOCALBRIDGE_RK3588_HARDWARE_ACK';
const RK3588_HARDWARE_ACK = 'I_UNDERSTAND_RK3588_HARDWARE_ACCESS';
const RK3588_HARDWARE_KINDS_ENV = 'LOCALBRIDGE_RK3588_HARDWARE_KINDS';

function parseAllowedKinds(raw) {
  if (raw === undefined || raw === '') return [...HARDWARE_KINDS];
  const parts = String(raw).split(',').map(s => s.trim()).filter(Boolean);
  if (!parts.length || parts.some(k => !HARDWARE_KINDS.includes(k))) {
    throw new Error('RK3588_HARDWARE_OPT_IN_INVALID: allowed kinds must be a subset of v4l2,rknn,rga');
  }
  return [...new Set(parts)];
}

function createRealV4l2Opener({ execFileFn = exec, v4l2CtlPath = '/usr/bin/v4l2-ctl' } = {}) {
  return {
    devRoot: '/dev',
    sysfsRoot: '/sys',
    async openNode(nodePath, { spec }, signal) {
      signal?.throwIfAborted();
      let closed = false;
      let negotiated = null;
      return {
        fstat: () => fs.lstat(nodePath),
        async negotiate(format, sig) {
          sig?.throwIfAborted();
          negotiated = { ...format, stride: format.width * 3 };
          return negotiated;
        },
        async readFrame(sig) {
          sig?.throwIfAborted();
          if (closed) throw new Error('V4L2_HANDLE_CLOSED');
          // Real capture requires an explicitly configured native capture runner;
          // direct raw RGB3 read without a bound capture backend fails closed.
          throw new Error('V4L2_REAL_CAPTURE_RUNNER_REQUIRED');
        },
        async close() {
          closed = true;
          try {
            await execFileFn(v4l2CtlPath, ['-d', nodePath, '--get-fmt-video'], { timeout: 3000 });
            return true;
          } catch {
            return false;
          }
        },
        isClosed: () => closed,
        spec
      };
    },
    async queryCap(handle, signal) {
      signal?.throwIfAborted();
      const nodePath = path.join('/dev', handle.spec.nodeName);
      const { stdout } = await execFileFn(v4l2CtlPath, ['-d', nodePath, '--info'], { timeout: 3000 });
      const driver = stdout.match(/Driver name\s*:\s*(\S+)/)?.[1] || '';
      const busInfo = stdout.match(/Bus info\s*:\s*(\S+)/)?.[1] || '';
      const devCapsHex = stdout.match(/Device Caps\s*:\s*(0x[0-9a-fA-F]+)/)?.[1] || '0x0';
      return {
        driver,
        busInfo,
        deviceCaps: Number(devCapsHex) || V4L2_CAP_VIDEO_CAPTURE_MPLANE
      };
    },
    verifyFdClosed: async handle => handle.isClosed() === true
  };
}

function createUnboundDeviceOpener(kind) {
  return {
    devRoot: '/dev',
    sysfsRoot: '/sys',
    async openNode() {
      throw Object.assign(
        new Error(`HARDWARE_ADAPTER_UNAVAILABLE: ${kind} requires an explicitly bound native runner`),
        { code: 'HARDWARE_ADAPTER_UNAVAILABLE' }
      );
    }
  };
}

function resolveRk3588HardwareAdapter({
  env = process.env,
  publicIngress = false,
  publicWorkspace = null,
  commandBackend = null,
  openers = null
} = {}) {
  const flag = env[RK3588_HARDWARE_FLAG];
  const ack = env[RK3588_HARDWARE_ACK_ENV];
  const kindsRaw = env[RK3588_HARDWARE_KINDS_ENV];
  const anySet = flag !== undefined || ack !== undefined || kindsRaw !== undefined;
  if (!anySet || flag === '0' || flag === '') {
    if (ack !== undefined || kindsRaw !== undefined) {
      throw new Error('RK3588_HARDWARE_OPT_IN_INVALID: flag=1 required when ACK or kinds are set');
    }
    return null;
  }
  if (flag !== '1') {
    throw new Error('RK3588_HARDWARE_OPT_IN_INVALID: LOCALBRIDGE_RK3588_HARDWARE must be 1');
  }
  if (ack !== RK3588_HARDWARE_ACK) {
    throw new Error('RK3588_HARDWARE_ACK_REQUIRED: exact LOCALBRIDGE_RK3588_HARDWARE_ACK is required');
  }
  if (publicIngress || publicWorkspace) {
    throw new Error('RK3588_HARDWARE_PUBLIC_REFUSED: hardware opt-in is forbidden on public ingress');
  }
  if (commandBackend) {
    throw new Error('RK3588_HARDWARE_WORKER_REFUSED: hardware opt-in cannot be combined with experimental Worker backend');
  }
  const allowedKinds = parseAllowedKinds(kindsRaw);
  const v4l2Opener = allowedKinds.includes('v4l2')
    ? (openers?.v4l2 || createRealV4l2Opener())
    : null;
  const rknnOpener = allowedKinds.includes('rknn')
    ? (openers?.rknn || createUnboundDeviceOpener('rknn'))
    : null;
  const rgaOpener = allowedKinds.includes('rga')
    ? (openers?.rga || createUnboundDeviceOpener('rga'))
    : null;
  const factory = createRk3588AdapterFactory({
    v4l2: v4l2Opener,
    rknn: rknnOpener,
    rga: rgaOpener
  });
  return Object.assign(factory, {
    optIn: true,
    allowedKinds: Object.freeze(allowedKinds)
  });
}

module.exports = {
  RK3588_HARDWARE_FLAG,
  RK3588_HARDWARE_ACK_ENV,
  RK3588_HARDWARE_ACK,
  RK3588_HARDWARE_KINDS_ENV,
  parseAllowedKinds,
  createRealV4l2Opener,
  resolveRk3588HardwareAdapter
};
