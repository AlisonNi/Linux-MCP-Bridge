'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { normalizeHardwareTests, createRk3588AdapterFactory } = require('../src/hardware-test.cjs');
const { encodeLinuxDev, V4L2_MAJOR, V4L2_CAP_VIDEO_CAPTURE } = require('../src/v4l2-node.cjs');
const { DRM_MAJOR } = require('../src/rknn-adapter.cjs');
const { MISC_MAJOR, computeSoftwareReference } = require('../src/rga-adapter.cjs');

const sha256 = v => crypto.createHash('sha256').update(v).digest('hex');
const v4l2Pixels = Buffer.from([255, 0, 0, 0, 255, 0]);
const v4l2FrameSha = sha256(v4l2Pixels);
const modelSha = sha256('rk3588-fixed-model');
const inputSha = sha256('rk3588-fixed-input');

async function mcpClient(port, token) {
  let sid = null, id = 1;
  async function rpc(method, params) {
    const res = await fetch(`http://127.0.0.1:${port}/mcp/${token}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        ...(sid ? { 'mcp-session-id': sid } : {})
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: id++, method, params })
    });
    sid = res.headers.get('mcp-session-id') || sid;
    return res.json();
  }
  await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'rk3588-unified', version: '1.0' } });
  return {
    call: (name, args = {}) => rpc('tools/call', { name, arguments: args }).then(r => r.result)
  };
}

function makeCharStat({ major, minor, gid = 44, ino = 5001 }) {
  return {
    dev: 5,
    ino,
    uid: 0,
    gid,
    mode: 0o020660,
    rdev: encodeLinuxDev(major, minor),
    isSymbolicLink: () => false,
    isCharacterDevice: () => true
  };
}

function makeUnifiedConfig({ verificationTtlMs = 300000 } = {}) {
  const expiresAt = new Date(Date.now() + 120000).toISOString();
  return {
    execution: 'fixture',
    timeoutMs: 3000,
    cleanupMs: 500,
    verificationTtlMs,
    devices: [
      {
        id: 'cam0',
        kind: 'v4l2',
        lockGroup: 'rkisp0',
        v4l2: {
          nodeName: 'video11',
          major: V4L2_MAJOR,
          minor: 11,
          name: 'rkisp_mainpath',
          sysfsDevice: '/sys/devices/platform/rkisp0-vir0',
          driver: 'rkisp_v6',
          busInfo: 'platform:rkisp0-vir0',
          allowedUids: [0],
          allowedGids: [44]
        }
      },
      {
        id: 'npu0',
        kind: 'rknn',
        lockGroup: 'rknpu0',
        rknn: {
          nodeName: 'renderD129',
          major: DRM_MAJOR,
          minor: 129,
          sysfsDevice: '/sys/devices/platform/fdab0000.npu',
          runtimePath: '/usr/lib/librknnrt.so',
          expectedRuntimePrefix: '2.3.',
          expectedDriverPrefix: '0.9.',
          allowedUids: [0],
          allowedGids: [110]
        }
      },
      {
        id: 'rga0',
        kind: 'rga',
        lockGroup: 'rga0',
        rga: {
          nodeName: 'rga',
          major: MISC_MAJOR,
          minor: 124,
          runtimePath: '/usr/lib/aarch64-linux-gnu/librga.so.2.1.0',
          allowedUids: [0],
          allowedGids: [44]
        }
      }
    ],
    scenarios: [
      { id: 'sc-v4l2', capture: { width: 2, height: 1, pixelFormat: 'RGB3', frameCount: 2, expectedFrameSha256: v4l2FrameSha } },
      {
        id: 'sc-rknn',
        rknn: {
          modelSha256: modelSha,
          inputSha256: inputSha,
          inputShape: [1, 224, 224, 3],
          inputDtype: 'uint8',
          goldenOutputs: [0.1, 0.85, 0.05],
          maxAbsError: 0.01,
          minCosineSimilarity: 0.999
        }
      },
      {
        id: 'sc-rga',
        rga: {
          operation: 'rgb_to_bgr',
          src: { width: 2, height: 2, pixelFormat: 'RGB888' },
          dst: { width: 2, height: 2, pixelFormat: 'RGB888' },
          expectedBackend: 'rga3',
          maxChannelError: 0,
          maxMeanAbsError: 0
        },
        srcPatternSeed: 11
      }
    ],
    grants: [
      { id: 'g-v4l2', deviceId: 'cam0', scenarioId: 'sc-v4l2', expiresAt },
      { id: 'g-rknn', deviceId: 'npu0', scenarioId: 'sc-rknn', expiresAt },
      { id: 'g-rga', deviceId: 'rga0', scenarioId: 'sc-rga', expiresAt }
    ]
  };
}

async function makeUnifiedServer(t, { verificationTtlMs = 300000, rknnCloseOk = true } = {}) {
  const base = await mkTempDir('.lb-ns-');
  const project = path.join(base, 'project');
  const devRoot = path.join(base, 'dev');
  const sysfsRoot = path.join(base, 'sys');
  await fs.mkdir(project, { recursive: true, mode: 0o700 });
  await fs.mkdir(path.join(devRoot, 'dri'), { recursive: true });

  // Synthetic V4L2 sysfs
  const ispDev = path.join(sysfsRoot, 'devices', 'platform', 'rkisp0-vir0');
  const v4l2Class = path.join(sysfsRoot, 'class', 'video4linux', 'video11');
  await fs.mkdir(ispDev, { recursive: true });
  await fs.mkdir(v4l2Class, { recursive: true });
  await fs.writeFile(path.join(v4l2Class, 'dev'), '81:11\n');
  await fs.writeFile(path.join(v4l2Class, 'name'), 'rkisp_mainpath\n');
  await fs.symlink(ispDev, path.join(v4l2Class, 'device'));

  // Synthetic RKNN sysfs
  const npuDev = path.join(sysfsRoot, 'devices', 'platform', 'fdab0000.npu');
  const drmClass = path.join(sysfsRoot, 'class', 'drm', 'renderD129');
  await fs.mkdir(npuDev, { recursive: true });
  await fs.mkdir(drmClass, { recursive: true });
  await fs.writeFile(path.join(drmClass, 'dev'), '226:129\n');
  await fs.symlink(npuDev, path.join(drmClass, 'device'));

  // Synthetic RGA sysfs
  const miscClass = path.join(sysfsRoot, 'class', 'misc', 'rga');
  await fs.mkdir(miscClass, { recursive: true });
  await fs.writeFile(path.join(miscClass, 'dev'), '10:124\n');

  const token = crypto.randomBytes(32).toString('hex');
  const configPath = path.join(base, 'workspaces.json');
  const auditPath = path.join(base, 'audit.jsonl');
  await fs.writeFile(configPath, JSON.stringify({
    version: 2,
    workspaces: [{
      id: 'ws-rk3588',
      name: 'RK3588 Unified',
      root: project,
      token,
      enabled: true,
      write: false,
      commands: false,
      shell: false,
      hardwareTests: makeUnifiedConfig({ verificationTtlMs })
    }]
  }), { mode: 0o600 });

  const adapterFactory = createRk3588AdapterFactory({
    v4l2: {
      devRoot,
      sysfsRoot,
      statNode: async () => makeCharStat({ major: V4L2_MAJOR, minor: 11, gid: 44, ino: 5001 }),
      openNode: async () => {
        let seq = 1;
        return {
          fstat: async () => makeCharStat({ major: V4L2_MAJOR, minor: 11, gid: 44, ino: 5001 }),
          negotiate: async fmt => ({ ...fmt, stride: 6 }),
          readFrame: async () => ({ sequence: seq++, bytes: v4l2Pixels }),
          close: async () => true
        };
      },
      queryCap: async () => ({ driver: 'rkisp_v6', busInfo: 'platform:rkisp0-vir0', deviceCaps: V4L2_CAP_VIDEO_CAPTURE })
    },
    rknn: {
      devRoot,
      sysfsRoot,
      statNode: async () => makeCharStat({ major: DRM_MAJOR, minor: 129, gid: 110, ino: 5002 }),
      statRuntime: async () => ({ isFile: () => true }),
      openNode: async () => ({
        fstat: async () => makeCharStat({ major: DRM_MAJOR, minor: 129, gid: 110, ino: 5002 }),
        infer: async () => ({
          runtimeVersion: '2.3.0',
          driverVersion: '0.9.8',
          modelSha256: modelSha,
          inputSha256: inputSha,
          outputs: [0.1, 0.85, 0.05]
        }),
        close: async () => rknnCloseOk
      })
    },
    rga: {
      devRoot,
      sysfsRoot,
      statNode: async () => makeCharStat({ major: MISC_MAJOR, minor: 124, gid: 44, ino: 5003 }),
      statRuntime: async () => ({ isFile: () => true }),
      openNode: async () => ({
        fstat: async () => makeCharStat({ major: MISC_MAJOR, minor: 124, gid: 44, ino: 5003 }),
        transform: async (srcBuf, sc) => ({ backend: 'rga3', bytes: computeSoftwareReference(srcBuf, sc) }),
        close: async () => true
      })
    }
  });

  const audit = new AuditLog(auditPath);
  const bridge = createApp({ configPath, audit, hardwareAdapterFactory: adapterFactory });
  const http = await new Promise(resolve => {
    const server = bridge.app.listen(0, '127.0.0.1', () => resolve(server));
  });
  t.after(async () => {
    try {
      await bridge.close();
      http.closeAllConnections();
      await new Promise(resolve => http.close(resolve));
    } finally {
      await fs.rm(base, { recursive: true, force: true });
    }
  });
  return { port: http.address().port, token };
}

test('normalizeHardwareTests rejects cross-kind grant mismatch', () => {
  const cfg = makeUnifiedConfig();
  assert.ok(normalizeHardwareTests(cfg));
  assert.throws(() => normalizeHardwareTests({
    ...cfg,
    grants: [{ id: 'bad', deviceId: 'npu0', scenarioId: 'sc-v4l2', expiresAt: cfg.grants[0].expiresAt }]
  }), /invalid hardwareTests/);
});

test('unified RK3588 MCP executes V4L2, RKNN, and RGA and transitions capabilities not_tested -> verified -> expired', async t => {
  // Control the broker's wall clock while leaving job and HTTP timers real.
  // Three sequential jobs can take longer than the first job's 120 ms TTL.
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const srv = await makeUnifiedServer(t, { verificationTtlMs: 120 });
  const client = await mcpClient(srv.port, srv.token);

  // Initial capability discovery: all 3 hardware kinds allowed and not_tested.
  const before = (await client.call('list_capabilities')).structuredContent;
  const hwCaps = list => Object.fromEntries(list.filter(c => c.id.startsWith('hardware.')).map(c => [c.id, c]));
  assert.deepEqual(hwCaps(before.capabilities), {
    'hardware.v4l2': { id: 'hardware.v4l2', support: 'supported', access: 'allowed', verification: 'not_tested' },
    'hardware.rknn': { id: 'hardware.rknn', support: 'supported', access: 'allowed', verification: 'not_tested' },
    'hardware.rga': { id: 'hardware.rga', support: 'supported', access: 'allowed', verification: 'not_tested' }
  });

  // Run all three through the single run_hardware_test tool.
  const v4l2Res = (await client.call('run_hardware_test', {
    grantId: 'g-v4l2', deviceId: 'cam0', scenarioId: 'sc-v4l2', idempotencyKey: 'k-v4l2', waitMs: 3000
  })).structuredContent;
  assert.equal(v4l2Res.hardwareKind, 'v4l2');
  assert.equal(v4l2Res.success, true);

  const rknnRes = (await client.call('run_hardware_test', {
    grantId: 'g-rknn', deviceId: 'npu0', scenarioId: 'sc-rknn', idempotencyKey: 'k-rknn', waitMs: 3000
  })).structuredContent;
  assert.equal(rknnRes.hardwareKind, 'rknn');
  assert.equal(rknnRes.success, true);
  assert.equal(rknnRes.hardwareEvidence.goldenMatch, true);

  const rgaRes = (await client.call('run_hardware_test', {
    grantId: 'g-rga', deviceId: 'rga0', scenarioId: 'sc-rga', idempotencyKey: 'k-rga', waitMs: 3000
  })).structuredContent;
  assert.equal(rgaRes.hardwareKind, 'rga');
  assert.equal(rgaRes.success, true);
  assert.equal(rgaRes.hardwareEvidence.maxChannelError, 0);

  // Verify both views one millisecond before the boundary.
  t.mock.timers.tick(119);
  const verifiedCaps = hwCaps((await client.call('list_capabilities')).structuredContent.capabilities);
  assert.equal(verifiedCaps['hardware.v4l2'].verification, 'verified');
  assert.equal(verifiedCaps['hardware.rknn'].verification, 'verified');
  assert.equal(verifiedCaps['hardware.rga'].verification, 'verified');

  const info = (await client.call('workspace_info')).structuredContent;
  assert.equal(info.hardwareTests.devices.length, 3);
  assert.equal(info.hardwareTests.capabilities.every(c => c.verification === 'verified'), true);

  // All 3 jobs appear in unified list_commands.
  const listed = (await client.call('list_commands')).structuredContent;
  assert.equal(listed.count, 3);
  assert.deepEqual(listed.jobs.map(j => j.hardwareKind).sort(), ['rga', 'rknn', 'v4l2']);

  // At the exact expiry boundary all three verification records expire.
  t.mock.timers.tick(1);
  const expiredCaps = hwCaps((await client.call('list_capabilities')).structuredContent.capabilities);
  assert.equal(expiredCaps['hardware.v4l2'].verification, 'expired');
  assert.equal(expiredCaps['hardware.rknn'].verification, 'expired');
  assert.equal(expiredCaps['hardware.rga'].verification, 'expired');
});

test('unverified RKNN cleanup enters unknown state and quarantines the NPU lock group', async t => {
  const srv = await makeUnifiedServer(t, { rknnCloseOk: false });
  const client = await mcpClient(srv.port, srv.token);
  const first = (await client.call('run_hardware_test', {
    grantId: 'g-rknn', deviceId: 'npu0', scenarioId: 'sc-rknn', idempotencyKey: 'leak-1', waitMs: 3000
  })).structuredContent;
  assert.equal(first.completed, true);
  assert.equal(first.success, false);
  assert.equal(first.hardwareState, 'unknown');
  assert.equal(first.reason, 'CLEANUP_UNVERIFIED');
  assert.equal(first.cleanupVerified, false);

  // Second submission on the quarantined NPU lock group is refused.
  const second = await client.call('run_hardware_test', {
    grantId: 'g-rknn', deviceId: 'npu0', scenarioId: 'sc-rknn', idempotencyKey: 'leak-2', waitMs: 3000
  });
  assert.equal(second.isError, true);
  assert.equal(second.structuredContent.error.code, 'DEVICE_QUARANTINED');

  // Capability stays not_tested because cleanup was unverified.
  const caps = (await client.call('list_capabilities')).structuredContent.capabilities;
  assert.equal(caps.find(c => c.id === 'hardware.rknn').verification, 'not_tested');
});
