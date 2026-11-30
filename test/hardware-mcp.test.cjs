'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { normalizeHardwareTests, createV4l2DeviceOpener } = require('../src/hardware-test.cjs');
const { encodeLinuxDev, V4L2_MAJOR, V4L2_CAP_VIDEO_CAPTURE } = require('../src/v4l2-node.cjs');

const pixels = Buffer.from([255, 0, 0, 0, 255, 0]);
const frameSha = crypto.createHash('sha256').update(pixels).digest('hex');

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
  await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'hw-test', version: '1.0' } });
  return {
    listTools: () => rpc('tools/list', {}).then(r => r.result),
    call: (name, args = {}) => rpc('tools/call', { name, arguments: args }).then(r => r.result)
  };
}

function makeCharStat({ minor = 11, ino = 4201 } = {}) {
  return {
    dev: 5,
    ino,
    uid: 0,
    gid: 44,
    mode: 0o020660,
    rdev: encodeLinuxDev(V4L2_MAJOR, minor),
    isSymbolicLink: () => false,
    isCharacterDevice: () => true
  };
}

async function makeFixtureServer(t, { hardwareTests, publicIngress = false, attachAdapter = true, holdFrame = false } = {}) {
  const base = await mkTempDir('.lb-ns-');
  const project = path.join(base, 'project');
  const devRoot = path.join(base, 'dev');
  const sysfsRoot = path.join(base, 'sys');
  const deviceDir = path.join(sysfsRoot, 'devices', 'platform', 'rkisp0-vir0');
  const classNodeDir = path.join(sysfsRoot, 'class', 'video4linux', 'video11');
  await fs.mkdir(project, { recursive: true, mode: 0o700 });
  await fs.mkdir(devRoot, { recursive: true });
  await fs.mkdir(deviceDir, { recursive: true });
  await fs.mkdir(classNodeDir, { recursive: true });
  await fs.writeFile(path.join(classNodeDir, 'dev'), '81:11\n');
  await fs.writeFile(path.join(classNodeDir, 'name'), 'rkisp_mainpath\n');
  await fs.symlink(deviceDir, path.join(classNodeDir, 'device'));

  const token = crypto.randomBytes(32).toString('hex');
  const configPath = path.join(base, 'workspaces.json');
  const auditPath = path.join(base, 'audit.jsonl');
  const baseWorkspace = {
    id: 'ws-hw',
    name: 'HW Workspace',
    root: project,
    token,
    enabled: true,
    write: false,
    commands: false,
    shell: false,
    ...(hardwareTests ? { hardwareTests } : {})
  };
  const save = async nextHardwareTests => {
    const ws = { ...baseWorkspace };
    if (nextHardwareTests) ws.hardwareTests = nextHardwareTests;
    else delete ws.hardwareTests;
    await fs.writeFile(configPath + '.tmp', JSON.stringify({ version: 2, workspaces: [ws] }), { mode: 0o600 });
    await fs.rename(configPath + '.tmp', configPath);
  };
  await save(hardwareTests);

  let closedCount = 0;
  const adapterFactory = attachAdapter ? createV4l2DeviceOpener({
    devRoot,
    sysfsRoot,
    statNode: async () => makeCharStat(),
    openNode: async () => {
      let seq = 1;
      let closed = false;
      return {
        async fstat() { return makeCharStat(); },
        async negotiate(fmt) { return { ...fmt, stride: 6 }; },
        async readFrame(signal) {
          if (holdFrame) {
            await new Promise((_, reject) => {
              if (signal.aborted) reject(signal.reason);
              else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
            });
          }
          return { sequence: seq++, bytes: pixels };
        },
        async close() { closed = true; closedCount += 1; return true; },
        isClosed: () => closed
      };
    },
    queryCap: async () => ({
      driver: 'rkisp_v21',
      busInfo: 'platform:rkisp0-vir0',
      deviceCaps: V4L2_CAP_VIDEO_CAPTURE
    }),
    verifyFdClosed: async handle => handle.isClosed()
  }) : null;

  const audit = new AuditLog(auditPath);
  const bridge = createApp({ configPath, audit, publicIngress, hardwareAdapterFactory: adapterFactory });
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
  return {
    port: http.address().port,
    token,
    save,
    closedCount: () => closedCount
  };
}

function validHardwareConfig() {
  return {
    execution: 'fixture',
    timeoutMs: 3000,
    cleanupMs: 500,
    devices: [{
      id: 'cam0',
      lockGroup: 'rkisp0',
      v4l2: {
        nodeName: 'video11',
        major: 81,
        minor: 11,
        name: 'rkisp_mainpath',
        sysfsDevice: '/sys/devices/platform/rkisp0-vir0',
        driver: 'rkisp_v21',
        busInfo: 'platform:rkisp0-vir0',
        allowedUids: [0],
        allowedGids: [44]
      }
    }],
    scenarios: [{
      id: 'rgb2x1',
      capture: { width: 2, height: 1, pixelFormat: 'RGB3', frameCount: 2, expectedFrameSha256: frameSha }
    }],
    grants: [{
      id: 'grant-cam0',
      deviceId: 'cam0',
      scenarioId: 'rgb2x1',
      expiresAt: new Date(Date.now() + 120000).toISOString()
    }]
  };
}

test('normalizeHardwareTests rejects invalid node names, conflicting lockGroups, and unknown grant targets', () => {
  const cfg = validHardwareConfig();
  assert.ok(normalizeHardwareTests(cfg));
  assert.equal(normalizeHardwareTests(undefined), null);
  assert.throws(() => normalizeHardwareTests({
    ...cfg,
    devices: [{ ...cfg.devices[0], v4l2: { ...cfg.devices[0].v4l2, nodeName: 'video-camera0' } }]
  }), /invalid hardwareTests/);
  assert.throws(() => normalizeHardwareTests({
    ...cfg,
    devices: [cfg.devices[0], { ...cfg.devices[0], id: 'cam1', lockGroup: 'other' }]
  }), /invalid hardwareTests/);
  assert.throws(() => normalizeHardwareTests({
    ...cfg,
    grants: [{ ...cfg.grants[0], deviceId: 'missing' }]
  }), /invalid hardwareTests/);
});

test('run_hardware_test is off by default, omitted on public ingress, and fails closed without an adapter', async t => {
  const off = await makeFixtureServer(t, { hardwareTests: null });
  const offClient = await mcpClient(off.port, off.token);
  const offTools = (await offClient.listTools()).tools.map(x => x.name);
  assert.ok(!offTools.includes('run_hardware_test'));
  assert.ok(!offTools.includes('run_command'));

  const pub = await makeFixtureServer(t, { hardwareTests: validHardwareConfig(), publicIngress: true });
  const pubClient = await mcpClient(pub.port, pub.token);
  const pubTools = (await pubClient.listTools()).tools.map(x => x.name);
  assert.ok(!pubTools.includes('run_hardware_test'));

  const noAdapter = await makeFixtureServer(t, { hardwareTests: validHardwareConfig(), attachAdapter: false });
  const naClient = await mcpClient(noAdapter.port, noAdapter.token);
  const denied = await naClient.call('run_hardware_test', {
    grantId: 'grant-cam0', deviceId: 'cam0', scenarioId: 'rgb2x1', idempotencyKey: 'no-adapter', waitMs: 500
  });
  assert.equal(denied.isError, true);
  assert.equal(denied.structuredContent.error.code, 'HARDWARE_ADAPTER_UNAVAILABLE');
});

test('private opt-in run_hardware_test executes without Bash, supports list/get/idempotency, and closes cleanly', async t => {
  const srv = await makeFixtureServer(t, { hardwareTests: validHardwareConfig() });
  const client = await mcpClient(srv.port, srv.token);
  const tools = (await client.listTools()).tools.map(x => x.name);
  assert.ok(tools.includes('run_hardware_test'));
  assert.ok(tools.includes('get_command_output'));
  assert.ok(tools.includes('cancel_command'));
  assert.ok(tools.includes('list_commands'));
  assert.ok(!tools.includes('run_command'));

  const info = (await client.call('workspace_info')).structuredContent;
  assert.equal(info.hardwareTests.execution, 'fixture');
  assert.equal(info.hardwareTests.devices[0].id, 'cam0');
  assert.equal(info.hardwareTests.grants[0].id, 'grant-cam0');

  const run = (await client.call('run_hardware_test', {
    grantId: 'grant-cam0', deviceId: 'cam0', scenarioId: 'rgb2x1', idempotencyKey: 'attempt-1', waitMs: 3000
  })).structuredContent;
  assert.match(run.jobId, /^hw-/);
  assert.equal(run.kind, 'hardware');
  assert.equal(run.completed, true);
  assert.equal(run.success, true);
  assert.equal(run.hardwareState, 'passed');
  assert.equal(run.cleanupVerified, true);
  assert.equal(run.capture.frames.length, 2);
  assert.equal(srv.closedCount(), 1);

  // Idempotent replay returns same jobId without re-opening device.
  const replay = (await client.call('run_hardware_test', {
    grantId: 'grant-cam0', deviceId: 'cam0', scenarioId: 'rgb2x1', idempotencyKey: 'attempt-1', waitMs: 0
  })).structuredContent;
  assert.equal(replay.jobId, run.jobId);
  assert.equal(srv.closedCount(), 1);

  // Unified get_command_output and list_commands return the hardware job.
  const got = (await client.call('get_command_output', { jobId: run.jobId })).structuredContent;
  assert.equal(got.jobId, run.jobId);
  assert.equal(got.hardwareState, 'passed');
  const listed = (await client.call('list_commands')).structuredContent;
  assert.equal(listed.count, 1);
  assert.equal(listed.jobs[0].jobId, run.jobId);
  assert.equal(listed.jobs[0].outputIncluded, false);
});

test('cancel_command interrupts an active hardware test and config revocation hides/refuses jobs', async t => {
  const srv = await makeFixtureServer(t, { hardwareTests: validHardwareConfig(), holdFrame: true });
  const client = await mcpClient(srv.port, srv.token);
  const started = (await client.call('run_hardware_test', {
    grantId: 'grant-cam0', deviceId: 'cam0', scenarioId: 'rgb2x1', idempotencyKey: 'hold-1', waitMs: 0
  })).structuredContent;
  assert.equal(started.completed, false);
  assert.equal(started.status, 'running');

  const cancelled = (await client.call('cancel_command', { jobId: started.jobId })).structuredContent;
  assert.equal(cancelled.cancelRequested, true);
  const afterCancel = (await client.call('get_command_output', { jobId: started.jobId, waitMs: 2000 })).structuredContent;
  assert.equal(afterCancel.completed, true);
  assert.equal(afterCancel.success, false);
  assert.equal(afterCancel.hardwareState, 'interrupted');
  assert.equal(afterCancel.reason, 'CANCELLED');
  assert.equal(afterCancel.cleanupVerified, true);
  assert.equal(srv.closedCount(), 1);

  // Revoke hardwareTests in live config -> query and new submit are refused.
  await srv.save(null);
  const hidden = await client.call('get_command_output', { jobId: started.jobId });
  assert.equal(hidden.isError, true);
  assert.equal(hidden.structuredContent.error.code, 'JOB_NOT_FOUND');
  const refused = await client.call('run_hardware_test', {
    grantId: 'grant-cam0', deviceId: 'cam0', scenarioId: 'rgb2x1', idempotencyKey: 'after-revoke'
  });
  assert.equal(refused.isError, true);
  assert.equal(refused.structuredContent.error.code, 'PERMISSION_DENIED');
});
