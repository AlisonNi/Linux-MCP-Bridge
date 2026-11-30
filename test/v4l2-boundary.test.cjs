'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const net = require('node:net');
const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { HardwareFixtureBroker } = require('../src/hardware-broker.cjs');
const {
  V4L2_MAJOR,
  V4L2_CAP_VIDEO_CAPTURE,
  decodeLinuxDev,
  encodeLinuxDev,
  canonicalV4l2Identity,
  verifyV4l2NodeBoundary,
  createV4l2BoundaryAdapter
} = require('../src/v4l2-node.cjs');

const launcher = path.resolve(__dirname, '../scripts/hardware-fixture-ipc.py');
const pixels = Buffer.from([255, 0, 0, 0, 255, 0]);
const frameSha = createHash('sha256').update(pixels).digest('hex');

function ipcCall(socketPath, payload) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(socketPath);
    const chunks = [];
    if (payload !== undefined) {
      socket.on('connect', () => socket.end(JSON.stringify(payload) + '\n'));
    }
    socket.on('data', chunk => chunks.push(chunk));
    socket.on('error', reject);
    socket.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (error) { reject(error); }
    });
    socket.setTimeout(5000, () => socket.destroy(new Error('TEST_IPC_TIMEOUT')));
  });
}

function spawnLauncher(command, args, children) {
  const childProcess = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '';
  const ready = Promise.withResolvers();
  childProcess.stdout.on('data', chunk => {
    stdout += chunk;
    if (stdout.includes('\n')) {
      try { ready.resolve(JSON.parse(stdout.split('\n', 1)[0])); }
      catch (error) { ready.reject(error); }
    }
  });
  childProcess.stderr.on('data', chunk => { stderr += chunk; });
  childProcess.once('error', ready.reject);
  const exit = new Promise(resolve => childProcess.once('close', (code, signal) => {
    ready.reject(new Error(stderr || 'FIXTURE_EARLY_EXIT'));
    resolve({ code, signal, stderr });
  }));
  ready.promise.catch(() => {});
  const child = { process: childProcess, ready: ready.promise, exit, innerPid: null };
  ready.promise.then(hello => { if (Number.isInteger(hello?.pid)) child.innerPid = hello.pid; }, () => {});
  children.push(child);
  return child;
}

async function setupIpcDirs(t) {
  const base = await mkTempDir('.lb-ns-');
  const stateDir = path.join(base, 'state');
  const socketDir = path.join(base, 'run');
  await fs.mkdir(stateDir, { mode: 0o700 });
  await fs.mkdir(socketDir, { mode: 0o700 });
  const children = [];
  t.after(async () => {
    try {
      for (const child of children) {
        if (child.innerPid && child.innerPid !== child.process.pid) {
          try { process.kill(child.innerPid, 'SIGTERM'); } catch { /* already exited */ }
        }
        if (child.process.exitCode === null && child.process.signalCode === null) child.process.kill('SIGTERM');
        await child.exit;
      }
    } finally { await fs.rm(base, { recursive: true, force: true }); }
  });
  return { base, stateDir, socketDir, socketPath: path.join(socketDir, 'broker.sock'), children };
}

test('dedicated UID userns isolates broker UID/GID and separates 0700 state dir from socket dir', { timeout: 15000 }, async t => {
  const { stateDir, socketDir, socketPath, children } = await setupIpcDirs(t);
  await fs.chmod(socketDir, 0o750);
  const expires = String(Date.now() + 120000);
  const dedicatedUid = 2000;
  const dedicatedGid = 2000;

  // Root UID (0) inside unshare -Ur must be refused.
  const asRoot = spawnLauncher('/usr/bin/unshare', [
    '-Ur', '/usr/bin/python3', '-I', launcher, '--fixture-only',
    stateDir, process.execPath, expires, 'normal', '--peer-pid', 'none'
  ], children);
  assert.match((await asRoot.exit).stderr, /FIXTURE_IDENTITY_INVALID/);

  // Mismatched expected broker UID must be refused.
  const wrongUid = spawnLauncher('/usr/bin/bwrap', [
    '--die-with-parent', '--ro-bind', '/', '/',
    '--bind', stateDir, stateDir,
    '--bind', socketDir, socketDir,
    '--unshare-user', '--uid', String(dedicatedUid), '--gid', String(dedicatedGid),
    '/usr/bin/python3', '-I', launcher, '--fixture-only',
    stateDir, process.execPath, expires, 'normal',
    '--socket-dir', socketDir, '--socket-mode', '0660',
    '--broker-uid', '2001', '--broker-gid', String(dedicatedGid),
    '--peer-uid', String(dedicatedUid), '--peer-gid', String(dedicatedGid),
    '--peer-pid', 'none'
  ], children);
  assert.match((await wrongUid.exit).stderr, /BROKER_UID_MISMATCH/);

  // Matching dedicated UID 2000:2000 with separate 0700 stateDir and 0750 socketDir (0660 socket).
  const broker = spawnLauncher('/usr/bin/bwrap', [
    '--die-with-parent', '--ro-bind', '/', '/',
    '--bind', stateDir, stateDir,
    '--bind', socketDir, socketDir,
    '--unshare-user', '--uid', String(dedicatedUid), '--gid', String(dedicatedGid),
    '/usr/bin/python3', '-I', launcher, '--fixture-only',
    stateDir, process.execPath, expires, 'normal',
    '--socket-dir', socketDir, '--socket-mode', '0660',
    '--broker-uid', String(dedicatedUid), '--broker-gid', String(dedicatedGid),
    '--peer-uid', String(dedicatedUid), '--peer-gid', String(dedicatedGid),
    '--peer-pid', 'none'
  ], children);
  const hello = await broker.ready;
  assert.equal(hello.uid, dedicatedUid);
  assert.equal(hello.gid, dedicatedGid);
  assert.equal(hello.separateSocketDir, true);
  assert.equal(hello.peerPidBound, false);
  assert.notEqual(hello.uid, process.getuid());

  // Socket lives in socketDir (0660), ledger stays in 0700 stateDir.
  assert.equal((await fs.lstat(socketPath)).mode & 0o777, 0o660);
  const stateEntries = await fs.readdir(stateDir);
  assert.ok(stateEntries.includes('leases.json'));
  assert.ok(!stateEntries.includes('broker.sock'));

  const submit = await ipcCall(socketPath, {
    method: 'submit',
    input: { grantId: 'camera', deviceId: 'camera', scenarioId: 'rgb', idempotencyKey: 'uid-iso' }
  });
  assert.equal(submit.result.state, 'running');
});

test('IPC launcher refuses cross-UID without separate socket dir, unsafe modes, and mismatched SO_PEERCRED UID', { timeout: 15000 }, async t => {
  const { stateDir, socketDir, socketPath, children } = await setupIpcDirs(t);
  const expires = String(Date.now() + 120000);
  const myUid = process.getuid();
  const myGid = process.getgid();

  // Cross-UID peer or 0660 socket sharing the 0700 state dir must be refused.
  const sharedCross = spawnLauncher('/usr/bin/python3', [
    '-I', launcher, '--fixture-only', stateDir, process.execPath, expires, 'normal',
    '--peer-uid', String(myUid + 1), '--peer-gid', String(myGid)
  ], children);
  assert.match((await sharedCross.exit).stderr, /FIXTURE_SOCKET_INVALID/);

  // World-accessible socket dir (0755) must be refused.
  await fs.chmod(socketDir, 0o755);
  const unsafeDir = spawnLauncher('/usr/bin/python3', [
    '-I', launcher, '--fixture-only', stateDir, process.execPath, expires, 'normal',
    '--socket-dir', socketDir, '--socket-mode', '0660'
  ], children);
  assert.match((await unsafeDir.exit).stderr, /FIXTURE_PATH_INVALID/);

  // With valid separate socketDir (0750) and expected peerUid != caller's UID, SO_PEERCRED refuses the connection.
  await fs.chmod(socketDir, 0o750);
  const mismatchedPeer = spawnLauncher('/usr/bin/python3', [
    '-I', launcher, '--fixture-only', stateDir, process.execPath, expires, 'normal',
    '--socket-dir', socketDir, '--socket-mode', '0660',
    '--peer-uid', String(myUid + 1), '--peer-gid', String(myGid),
    '--peer-pid', 'none'
  ], children);
  await mismatchedPeer.ready;
  const refused = await ipcCall(socketPath);
  assert.deepEqual(refused, { error: 'PERMISSION_DENIED' });
});

async function makeSyntheticV4l2Tree(t, {
  nodeName = 'video11',
  major = V4L2_MAJOR,
  minor = 11,
  name = 'rkisp_mainpath',
  platformPath = 'platform/rkisp0-vir0'
} = {}) {
  const base = await mkTempDir('.lb-ns-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const devRoot = path.join(base, 'dev');
  const sysfsRoot = path.join(base, 'sys');
  const deviceDir = path.join(sysfsRoot, 'devices', platformPath);
  const classNodeDir = path.join(sysfsRoot, 'class', 'video4linux', nodeName);
  await fs.mkdir(devRoot, { recursive: true });
  await fs.mkdir(deviceDir, { recursive: true });
  await fs.mkdir(classNodeDir, { recursive: true });
  await fs.writeFile(path.join(classNodeDir, 'dev'), `${major}:${minor}\n`);
  await fs.writeFile(path.join(classNodeDir, 'name'), `${name}\n`);
  await fs.symlink(deviceDir, path.join(classNodeDir, 'device'));
  return { base, devRoot, sysfsRoot, deviceDir, classNodeDir, nodePath: path.join(devRoot, nodeName) };
}

function syntheticCharStat({ major = V4L2_MAJOR, minor = 11, uid = 0, gid = 44, mode = 0o020660, dev = 5, ino = 4201 } = {}) {
  return {
    dev,
    ino,
    uid,
    gid,
    mode,
    rdev: encodeLinuxDev(major, minor),
    isSymbolicLink: () => false,
    isCharacterDevice: () => (mode & 0o170000) === 0o020000
  };
}

test('decodeLinuxDev and encodeLinuxDev round-trip V4L2 major/minor values', () => {
  for (const [major, minor] of [[81, 0], [81, 11], [81, 255], [240, 512]]) {
    assert.deepEqual(decodeLinuxDev(encodeLinuxDev(major, minor)), { major, minor });
  }
});

test('V4L2 node boundary verifies pinned node + sysfs identity and refuses symlinks, wrong dev, unsafe mode, and topology drift', async t => {
  const tree = await makeSyntheticV4l2Tree(t);
  const spec = {
    nodeName: 'video11',
    major: 81,
    minor: 11,
    name: 'rkisp_mainpath',
    sysfsDevice: '/sys/devices/platform/rkisp0-vir0',
    driver: 'rkisp_v21',
    busInfo: 'platform:rkisp0-vir0',
    allowedUids: [0],
    allowedGids: [44]
  };

  // Valid pinned node passes.
  const ok = await verifyV4l2NodeBoundary(spec, {
    devRoot: tree.devRoot,
    sysfsRoot: tree.sysfsRoot,
    statNode: async () => syntheticCharStat()
  });
  assert.equal(ok.identity, canonicalV4l2Identity(spec));
  assert.equal(ok.major, 81);
  assert.equal(ok.minor, 11);

  // Symlinked /dev/video* (e.g. /dev/video-camera0 -> video11) is refused by schema and by lstat.
  await assert.rejects(
    verifyV4l2NodeBoundary({ ...spec, nodeName: 'video-camera0' }, { devRoot: tree.devRoot, sysfsRoot: tree.sysfsRoot }),
    { code: 'V4L2_POLICY_INVALID' }
  );
  await fs.symlink('video12', tree.nodePath);
  await assert.rejects(
    verifyV4l2NodeBoundary(spec, { devRoot: tree.devRoot, sysfsRoot: tree.sysfsRoot }),
    { code: 'V4L2_NODE_SYMLINK_REFUSED' }
  );
  await fs.unlink(tree.nodePath);

  // Regular file (not character device) refused.
  await fs.writeFile(tree.nodePath, 'fake');
  await assert.rejects(
    verifyV4l2NodeBoundary(spec, { devRoot: tree.devRoot, sysfsRoot: tree.sysfsRoot }),
    { code: 'V4L2_NODE_NOT_CHARDEV' }
  );

  // Wrong major/minor refused.
  await assert.rejects(
    verifyV4l2NodeBoundary(spec, {
      devRoot: tree.devRoot,
      sysfsRoot: tree.sysfsRoot,
      statNode: async () => syntheticCharStat({ minor: 12 })
    }),
    { code: 'V4L2_NODE_MAJOR_MINOR_MISMATCH' }
  );

  // World-readable/writable or wrong UID/GID refused.
  for (const badStat of [
    syntheticCharStat({ mode: 0o020664 }),
    syntheticCharStat({ uid: 1000 }),
    syntheticCharStat({ gid: 1000 })
  ]) {
    await assert.rejects(
      verifyV4l2NodeBoundary(spec, { devRoot: tree.devRoot, sysfsRoot: tree.sysfsRoot, statNode: async () => badStat }),
      { code: 'V4L2_NODE_ACCESS_UNSAFE' }
    );
  }

  // Sysfs dev, name, and platform topology drift refused.
  await fs.writeFile(path.join(tree.classNodeDir, 'dev'), '81:12\n');
  await assert.rejects(
    verifyV4l2NodeBoundary(spec, { devRoot: tree.devRoot, sysfsRoot: tree.sysfsRoot, statNode: async () => syntheticCharStat() }),
    { code: 'V4L2_SYSFS_DEV_MISMATCH' }
  );
  await fs.writeFile(path.join(tree.classNodeDir, 'dev'), '81:11\n');

  await fs.writeFile(path.join(tree.classNodeDir, 'name'), 'usb_webcam\n');
  await assert.rejects(
    verifyV4l2NodeBoundary(spec, { devRoot: tree.devRoot, sysfsRoot: tree.sysfsRoot, statNode: async () => syntheticCharStat() }),
    { code: 'V4L2_SYSFS_NAME_MISMATCH' }
  );
  await fs.writeFile(path.join(tree.classNodeDir, 'name'), 'rkisp_mainpath\n');

  const otherDevice = path.join(tree.sysfsRoot, 'devices', 'platform', 'rkcif-mipi-lvds');
  await fs.mkdir(otherDevice, { recursive: true });
  await fs.unlink(path.join(tree.classNodeDir, 'device'));
  await fs.symlink(otherDevice, path.join(tree.classNodeDir, 'device'));
  await assert.rejects(
    verifyV4l2NodeBoundary(spec, { devRoot: tree.devRoot, sysfsRoot: tree.sysfsRoot, statNode: async () => syntheticCharStat() }),
    { code: 'V4L2_SYSFS_DEVICE_MISMATCH' }
  );
});

test('V4L2 boundary adapter integrates with Broker: TOCTOU swap, capability mismatch, and unverified close quarantine', async t => {
  const tree = await makeSyntheticV4l2Tree(t);
  const spec = {
    nodeName: 'video11',
    major: 81,
    minor: 11,
    name: 'rkisp_mainpath',
    sysfsDevice: '/sys/devices/platform/rkisp0-vir0',
    driver: 'rkisp_v21',
    busInfo: 'platform:rkisp0-vir0',
    allowedUids: [0],
    allowedGids: [44]
  };
  const identity = canonicalV4l2Identity(spec);
  const siblingSpec = { ...spec, minor: 12, nodeName: 'video12', name: 'rkisp_selfpath' };
  const siblingIdentity = canonicalV4l2Identity(siblingSpec);

  const makeBroker = ({ fstatOverride, capOverride, closeVerified = true } = {}) => {
    let closedCount = 0;
    let readCount = 0;
    const adapter = createV4l2BoundaryAdapter({
      specsByDeviceId: new Map([['cam', spec], ['sibling', siblingSpec]]),
      devRoot: tree.devRoot,
      sysfsRoot: tree.sysfsRoot,
      statNode: async () => syntheticCharStat(),
      openNode: async () => {
        let isClosed = false;
        return {
          async fstat() { return fstatOverride ?? syntheticCharStat(); },
          async negotiate(fmt) { return { ...fmt, stride: 6 }; },
          async readFrame() { readCount += 1; return { sequence: readCount, bytes: pixels }; },
          async close() { isClosed = true; closedCount += 1; return true; },
          isClosed: () => isClosed
        };
      },
      queryCap: async () => capOverride ?? {
        driver: 'rkisp_v21',
        busInfo: 'platform:rkisp0-vir0',
        deviceCaps: V4L2_CAP_VIDEO_CAPTURE
      },
      verifyFdClosed: async () => closeVerified
    });
    const expiresAt = Date.now() + 60000;
    const broker = new HardwareFixtureBroker({
      devices: [
        { id: 'cam', identity, lockGroup: 'rkisp0' },
        { id: 'sibling', identity: siblingIdentity, lockGroup: 'rkisp0' }
      ],
      scenarios: [{ id: 'rgb', capture: { width: 2, height: 1, pixelFormat: 'RGB3', frameCount: 2, expectedFrameSha256: frameSha } }],
      grants: [
        { id: 'g-cam', workspaceId: 'ws', deviceId: 'cam', scenarioId: 'rgb', expiresAt },
        { id: 'g-sib', workspaceId: 'ws', deviceId: 'sibling', scenarioId: 'rgb', expiresAt }
      ]
    }, adapter);
    t.after(() => broker.close());
    return { broker, stats: () => ({ closedCount, readCount }) };
  };

  // 1. Happy path through boundary adapter -> passed + verified cleanup.
  const happy = makeBroker();
  const okJob = happy.broker.submit('ws', { grantId: 'g-cam', deviceId: 'cam', scenarioId: 'rgb', idempotencyKey: 'ok' });
  const okResult = await happy.broker.result('ws', okJob.jobId);
  assert.equal(okResult.state, 'passed');
  assert.equal(okResult.cleanupVerified, true);
  assert.equal(happy.stats().closedCount, 1);
  assert.equal(happy.stats().readCount, 2);

  // 2. TOCTOU inode swap after open -> DEVICE_CHANGED, handle closed, 0 frames read.
  const toctou = makeBroker({ fstatOverride: syntheticCharStat({ ino: 9999 }) });
  const swapJob = toctou.broker.submit('ws', { grantId: 'g-cam', deviceId: 'cam', scenarioId: 'rgb', idempotencyKey: 'swap' });
  const swapResult = await toctou.broker.result('ws', swapJob.jobId);
  assert.equal(swapResult.state, 'unknown');
  assert.equal(swapResult.reason, 'CLEANUP_UNVERIFIED');
  assert.equal(toctou.stats().closedCount, 1);
  assert.equal(toctou.stats().readCount, 0);

  // 3. Capability/driver mismatch -> closed immediately, 0 frames read.
  const badCap = makeBroker({ capOverride: { driver: 'uvcvideo', busInfo: 'usb-1', deviceCaps: V4L2_CAP_VIDEO_CAPTURE } });
  const capJob = badCap.broker.submit('ws', { grantId: 'g-cam', deviceId: 'cam', scenarioId: 'rgb', idempotencyKey: 'cap' });
  const capResult = await badCap.broker.result('ws', capJob.jobId);
  assert.equal(capResult.state, 'unknown');
  assert.equal(capResult.reason, 'CLEANUP_UNVERIFIED');
  assert.equal(badCap.stats().closedCount, 1);
  assert.equal(badCap.stats().readCount, 0);

  // 4. Unverified close -> unknown + CLEANUP_UNVERIFIED + sibling quarantined.
  const unverified = makeBroker({ closeVerified: false });
  const leakJob = unverified.broker.submit('ws', { grantId: 'g-cam', deviceId: 'cam', scenarioId: 'rgb', idempotencyKey: 'leak' });
  const leakResult = await unverified.broker.result('ws', leakJob.jobId);
  assert.equal(leakResult.state, 'unknown');
  assert.equal(leakResult.reason, 'CLEANUP_UNVERIFIED');
  assert.throws(
    () => unverified.broker.submit('ws', { grantId: 'g-sib', deviceId: 'sibling', scenarioId: 'rgb', idempotencyKey: 'sib' }),
    { code: 'DEVICE_QUARANTINED' }
  );
});
