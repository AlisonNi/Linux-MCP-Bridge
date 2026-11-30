'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { encodeLinuxDev } = require('../src/v4l2-node.cjs');
const { DRM_MAJOR, verifyRknnBoundary, runRknnInference } = require('../src/rknn-adapter.cjs');
const { MISC_MAJOR, verifyRgaBoundary, computeSoftwareReference, runRgaTransform } = require('../src/rga-adapter.cjs');
const { createReverificationRecord } = require('../src/reverify.cjs');

const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');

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
  await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'batch4-e2e', version: '1.0' } });
  return {
    call: (name, args = {}) => rpc('tools/call', { name, arguments: args }).then(r => r.result)
  };
}

function charStat({ major, minor, uid = 0, gid = 44, mode = 0o020660, dev = 5, ino = 7001 }) {
  return {
    dev,
    ino,
    uid,
    gid,
    mode,
    rdev: encodeLinuxDev(major, minor),
    isSymbolicLink: () => false,
    isCharacterDevice: () => true
  };
}

test('RKNN boundary verifies render node, sysfs topology, runtime/driver versions, and golden output tolerance', async t => {
  const base = await mkTempDir('.lb-ns-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const devRoot = path.join(base, 'dev');
  const sysfsRoot = path.join(base, 'sys');
  const npuDevice = path.join(sysfsRoot, 'devices', 'platform', 'fdab0000.npu');
  const drmDir = path.join(sysfsRoot, 'class', 'drm', 'renderD129');
  await fs.mkdir(path.join(devRoot, 'dri'), { recursive: true });
  await fs.mkdir(npuDevice, { recursive: true });
  await fs.mkdir(drmDir, { recursive: true });
  await fs.writeFile(path.join(drmDir, 'dev'), '226:129\n');
  await fs.symlink(npuDevice, path.join(drmDir, 'device'));

  const spec = {
    nodeName: 'renderD129',
    major: DRM_MAJOR,
    minor: 129,
    sysfsDevice: '/sys/devices/platform/fdab0000.npu',
    runtimePath: '/usr/lib/librknnrt.so',
    expectedRuntimePrefix: '2.',
    expectedDriverPrefix: '0.9.',
    allowedUids: [0],
    allowedGids: [107]
  };
  const scenario = {
    modelSha256: sha256('fixed-rknn-model-v1'),
    inputSha256: sha256('fixed-input-tensor-v1'),
    inputShape: [1, 3, 2, 2],
    inputDtype: 'uint8',
    goldenOutputs: [0.1, 0.85, 0.05],
    maxAbsError: 0.01,
    minCosineSimilarity: 0.999
  };
  const statNode = async () => charStat({ major: DRM_MAJOR, minor: 129, gid: 107 });
  const statRuntime = async () => ({ isFile: () => true });

  const boundary = await verifyRknnBoundary(spec, { devRoot, sysfsRoot, statNode, statRuntime });
  assert.equal(boundary.major, 226);
  assert.equal(boundary.minor, 129);
  assert.equal(boundary.sysfsDevice, '/sys/devices/platform/fdab0000.npu');

  // Golden pass
  const ok = await runRknnInference({
    spec,
    scenario,
    devRoot,
    sysfsRoot,
    statNode,
    statRuntime,
    openNode: async () => ({
      fstat: statNode,
      infer: async () => ({
        runtimeVersion: '2.1.0',
        driverVersion: '0.9.6',
        modelSha256: scenario.modelSha256,
        inputSha256: scenario.inputSha256,
        outputs: [0.102, 0.848, 0.05]
      }),
      close: async () => true
    })
  });
  assert.equal(ok.state, 'passed');
  assert.equal(ok.cleanupVerified, true);
  assert.equal(ok.evidence.goldenMatch, true);
  assert.equal(ok.evidence.runtimeVersion, '2.1.0');
  assert.equal(ok.evidence.driverVersion, '0.9.6');
  assert.ok(ok.evidence.maxAbsError <= 0.01);

  // Golden mismatch -> failed with verified cleanup
  const drift = await runRknnInference({
    spec,
    scenario,
    devRoot,
    sysfsRoot,
    statNode,
    statRuntime,
    openNode: async () => ({
      fstat: statNode,
      infer: async () => ({
        runtimeVersion: '2.1.0',
        driverVersion: '0.9.6',
        modelSha256: scenario.modelSha256,
        inputSha256: scenario.inputSha256,
        outputs: [0.9, 0.05, 0.05]
      }),
      close: async () => true
    })
  });
  assert.equal(drift.state, 'failed');
  assert.equal(drift.reason, 'RKNN_GOLDEN_MISMATCH');
  assert.equal(drift.cleanupVerified, true);

  // TOCTOU inode swap + unverified release -> unknown / CLEANUP_UNVERIFIED
  const unverified = await runRknnInference({
    spec,
    scenario,
    devRoot,
    sysfsRoot,
    statNode,
    statRuntime,
    openNode: async () => ({
      fstat: async () => charStat({ major: DRM_MAJOR, minor: 129, gid: 107, ino: 9999 }),
      infer: async () => { throw new Error('SHOULD_NOT_INFER'); },
      close: async () => false
    })
  });
  assert.equal(unverified.state, 'unknown');
  assert.equal(unverified.reason, 'CLEANUP_UNVERIFIED');
});

test('RGA boundary verifies misc node, hardware backend (refuses CPU fallback), and software reference error', async t => {
  const base = await mkTempDir('.lb-ns-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const devRoot = path.join(base, 'dev');
  const sysfsRoot = path.join(base, 'sys');
  const miscDir = path.join(sysfsRoot, 'class', 'misc', 'rga');
  await fs.mkdir(devRoot, { recursive: true });
  await fs.mkdir(miscDir, { recursive: true });
  await fs.writeFile(path.join(miscDir, 'dev'), '10:124\n');

  const spec = {
    nodeName: 'rga',
    major: MISC_MAJOR,
    minor: 124,
    runtimePath: '/usr/lib/aarch64-linux-gnu/librga.so.2.1.0',
    allowedUids: [0],
    allowedGids: [44]
  };
  const srcBuffer = Buffer.from([
    255, 10, 20,  30, 200, 40,
    50, 60, 240,  10, 120, 180
  ]);
  const scenario = {
    operation: 'rgb_to_bgr',
    src: { width: 2, height: 2, pixelFormat: 'RGB888' },
    dst: { width: 2, height: 2, pixelFormat: 'RGB888' },
    expectedBackend: 'rga3',
    maxChannelError: 1,
    maxMeanAbsError: 0.5
  };
  const ref = computeSoftwareReference(srcBuffer, scenario);
  const statNode = async () => charStat({ major: MISC_MAJOR, minor: 124, gid: 44 });
  const statRuntime = async () => ({ isFile: () => true });

  const boundary = await verifyRgaBoundary(spec, { devRoot, sysfsRoot, statNode, statRuntime });
  assert.equal(boundary.major, 10);
  assert.equal(boundary.minor, 124);

  // Within tolerance (1-LSB rounding difference on a single channel)
  const near = Buffer.from(ref);
  near[0] = Math.max(0, near[0] - 1);
  const pass = await runRgaTransform({
    spec,
    scenario,
    srcBuffer,
    devRoot,
    sysfsRoot,
    statNode,
    statRuntime,
    openNode: async () => ({
      fstat: statNode,
      transform: async () => ({ backend: 'rga3', bytes: near }),
      close: async () => true
    })
  });
  assert.equal(pass.state, 'passed');
  assert.equal(pass.evidence.backend, 'rga3');
  assert.equal(pass.evidence.maxChannelError, 1);
  assert.ok(pass.evidence.meanAbsError <= 0.5);

  // Silent CPU fallback is refused
  const fallback = await runRgaTransform({
    spec,
    scenario,
    srcBuffer,
    devRoot,
    sysfsRoot,
    statNode,
    statRuntime,
    openNode: async () => ({
      fstat: statNode,
      transform: async () => ({ backend: 'cpu-fallback', bytes: ref }),
      close: async () => true
    })
  });
  assert.equal(fallback.state, 'failed');
  assert.equal(fallback.reason, 'RGA_BACKEND_MISMATCH');

  // Rotate90 reference check + excessive error refusal
  const rotScenario = {
    operation: 'rotate90',
    src: { width: 2, height: 2, pixelFormat: 'RGB888' },
    dst: { width: 2, height: 2, pixelFormat: 'RGB888' },
    expectedBackend: 'rga3',
    maxChannelError: 1,
    maxMeanAbsError: 0.5
  };
  const bad = Buffer.alloc(srcBuffer.length, 0);
  const errRes = await runRgaTransform({
    spec,
    scenario: rotScenario,
    srcBuffer,
    devRoot,
    sysfsRoot,
    statNode,
    statRuntime,
    openNode: async () => ({
      fstat: statNode,
      transform: async () => ({ backend: 'rga3', bytes: bad }),
      close: async () => true
    })
  });
  assert.equal(errRes.state, 'failed');
  assert.equal(errRes.reason, 'RGA_TOLERANCE_EXCEEDED');
});

test('end-to-end MCP engineering loop: build -> fail -> diagnose -> patch -> rebuild -> pass -> link provenance', { timeout: 25000 }, async t => {
  const base = await mkTempDir('.lb-ns-');
  const project = path.join(base, 'project');
  const outDir = path.join(project, 'build-results');
  await fs.mkdir(outDir, { recursive: true, mode: 0o700 });

  // Fixed input fixture and buggy C program (swaps R/G instead of R/B).
  const fixedInput = '255 10 20\n';
  const inputSha256 = sha256(fixedInput);
  await fs.writeFile(path.join(project, 'input.txt'), fixedInput);
  await fs.writeFile(path.join(project, 'main.c'), [
    '#include <stdio.h>',
    'int main(void) {',
    '  int r = 0, g = 0, b = 0;',
    '  FILE *f = fopen("/source/input.txt", "r");',
    '  if (!f || fscanf(f, "%d %d %d", &r, &g, &b) != 3) return 2;',
    '  fclose(f);',
    '  // BUG: outputs g,r,b instead of b,g,r',
    '  int o0 = g, o1 = r, o2 = b;',
    '  printf("%d %d %d\\n", o0, o1, o2);',
    '  return (o0 == 20 && o1 == 10 && o2 == 255) ? 0 : 1;',
    '}',
    ''
  ].join('\n'));

  const target = process.arch === 'arm64' ? 'aarch64' : 'x86_64';
  const token = crypto.randomBytes(32).toString('hex');
  const configPath = path.join(base, 'workspaces.json');
  const auditPath = path.join(base, 'audit.jsonl');
  await fs.writeFile(configPath, JSON.stringify({
    version: 2,
    workspaces: [{
      id: 'e2e-ws',
      name: 'E2E Reverify Workspace',
      root: project,
      token,
      enabled: true,
      write: true,
      commands: false,
      shell: false,
      linuxObservation: { hostObserve: true, sources: [] },
      buildProfiles: [{
        id: 'native',
        requiredUid: process.getuid(),
        target,
        sourceFiles: ['main.c', 'input.txt'],
        outputDir: 'build-results',
        compiler: '/usr/bin/gcc',
        actions: {
          build: [['@COMPILER@', '/source/main.c', '-o', 'app']],
          test: [['@COMPILER@', '/source/main.c', '-o', 'app'], ['./app']]
        },
        artifacts: [{ path: 'app', type: 'elf' }]
      }]
    }]
  }), { mode: 0o600 });

  const audit = new AuditLog(auditPath);
  const bridge = createApp({ configPath, audit });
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

  const client = await mcpClient(http.address().port, token);

  // 1. Round 1: build ELF artifact + run failing test on fixed input.
  const b1 = (await client.call('run_build', {
    profileId: 'native', action: 'build', idempotencyKey: 'build-1', waitMs: 10000
  })).structuredContent;
  assert.equal(b1.success, true);
  assert.equal(b1.artifacts.length, 1);

  const t1 = (await client.call('run_build', {
    profileId: 'native', action: 'test', idempotencyKey: 'test-1', waitMs: 10000
  })).structuredContent;
  assert.equal(t1.completed, true);
  assert.equal(t1.success, false);
  assert.equal(t1.exitCode, 1);
  assert.match(t1.output, /10 255 20/);

  // 2. Diagnose environment + read source + apply version-checked patch.
  const caps = (await client.call('list_capabilities')).structuredContent;
  assert.equal(caps.scope, 'host');
  const readBefore = (await client.call('read_file', { path: 'main.c' })).structuredContent;
  const patched = (await client.call('apply_patch', {
    path: 'main.c',
    expectedVersion: readBefore.version,
    hunks: [{
      oldText: '  // BUG: outputs g,r,b instead of b,g,r\n  int o0 = g, o1 = r, o2 = b;',
      newText: '  // FIXED: outputs b,g,r\n  int o0 = b, o1 = g, o2 = r;'
    }]
  })).structuredContent;
  assert.notEqual(patched.version, readBefore.version);

  // 3. Round 2: rebuild ELF artifact + re-verify on the exact same fixed input.
  const b2 = (await client.call('run_build', {
    profileId: 'native', action: 'build', idempotencyKey: 'build-2', waitMs: 10000
  })).structuredContent;
  assert.equal(b2.success, true);
  assert.notEqual(b2.sourceDigest, b1.sourceDigest);
  assert.notEqual(b2.artifacts[0].sha256, b1.artifacts[0].sha256);

  const t2 = (await client.call('run_build', {
    profileId: 'native', action: 'test', idempotencyKey: 'test-2', waitMs: 10000
  })).structuredContent;
  assert.equal(t2.completed, true);
  assert.equal(t2.success, true);
  assert.equal(t2.exitCode, 0);
  assert.match(t2.output, /20 10 255/);

  // 4. Link failure baseline to repaired re-verification with provenance digests.
  const linked = createReverificationRecord({
    baseline: {
      buildJobId: b1.jobId,
      runJobId: t1.jobId,
      sourceDigest: b1.sourceDigest,
      artifactSha256: b1.artifacts[0].sha256,
      inputSha256,
      evidenceSha256: sha256(t1.output),
      state: 'failed',
      reason: 'EXIT_1_PIXEL_MISMATCH'
    },
    repair: {
      fileVersionBefore: readBefore.version,
      fileVersionAfter: patched.version,
      buildJobId: b2.jobId,
      runJobId: t2.jobId,
      sourceDigest: b2.sourceDigest,
      artifactSha256: b2.artifacts[0].sha256,
      inputSha256,
      evidenceSha256: sha256(t2.output),
      state: 'passed'
    }
  });
  assert.equal(linked.verifiedLinks.sameFixedInput, true);
  assert.equal(linked.verifiedLinks.sourceChanged, true);
  assert.equal(linked.verifiedLinks.artifactChanged, true);
  assert.match(linked.reverificationDigest, /^sha256:[0-9a-f]{64}$/);

  // Input drift must be rejected by the re-verification ledger.
  assert.throws(() => createReverificationRecord({
    baseline: linked.baseline,
    repair: { ...linked.repair, inputSha256: sha256('different-input') }
  }), { code: 'REVERIFY_INPUT_DRIFT' });
});
