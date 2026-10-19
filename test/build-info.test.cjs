'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { sourceSnapshot, auxiliarySnapshot, buildInfo } = require('../src/build-info.cjs');

test('reference script identity is separate from service identity and fails safely when unavailable', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-artifact-id-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, 'src')); await fs.mkdir(path.join(root, 'scripts'));
  await fs.writeFile(path.join(root, 'package.json'), '{}'); await fs.writeFile(path.join(root, 'package-lock.json'), '{}');
  const source = sourceSnapshot(root);
  assert.equal(auxiliarySnapshot(root).pythonClient.sourceId, null);
  await fs.writeFile(path.join(root, 'scripts/arena-mcp.py'), 'CLIENT_VERSION = "1.2"\n');
  await fs.writeFile(path.join(root, 'scripts/lb'), '#!/bin/bash\n');
  const first = auxiliarySnapshot(root);
  assert.equal(first.pythonClient.version, '1.2'); assert.match(first.pythonClient.sourceId, /^sha256:[a-f0-9]{64}$/);
  assert.equal(first.controller.path, 'scripts/lb'); assert.notEqual(first.controller.sourceId, null);
  await fs.writeFile(path.join(root, 'scripts/arena-mcp.py'), 'CLIENT_VERSION = "1.3"\n');
  assert.notEqual(auxiliarySnapshot(root).pythonClient.sourceId, first.pythonClient.sourceId);
  assert.deepEqual(sourceSnapshot(root), source, 'script-only change must not relabel the service source snapshot');
  await fs.unlink(path.join(root, 'scripts/arena-mcp.py'));
  await fs.symlink(path.join(root, 'package.json'), path.join(root, 'scripts/arena-mcp.py'));
  assert.equal(auxiliarySnapshot(root).pythonClient.sourceId, null);
  await fs.rm(path.join(root, 'scripts'), { recursive: true });
  await fs.symlink(path.join(root, 'src'), path.join(root, 'scripts'));
  assert.equal(auxiliarySnapshot(root).controller.sourceId, null);
  assert.equal(Object.isFrozen(first.pythonClient), true);
  assert.deepEqual(buildInfo.sourceScope, ['src/*.cjs', 'src/*.py', 'package.json', 'package-lock.json']);
});

test('source identity is stable, includes runtime source/manifests, and excludes configuration and docs', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-source-id-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, 'src'));
  for (const name of ['package.json', 'package-lock.json', 'src/server.cjs', 'src/helper.py']) await fs.writeFile(path.join(root, name), 'initial');
  const original = sourceSnapshot(root);
  assert.equal(original.sourceFileCount, 4);
  await fs.writeFile(path.join(root, 'config.json'), 'private-token');
  await fs.writeFile(path.join(root, 'README.md'), 'changed docs');
  assert.deepEqual(sourceSnapshot(root), original);
  for (const name of ['package.json', 'package-lock.json', 'src/server.cjs', 'src/helper.py']) {
    await fs.writeFile(path.join(root, name), 'changed');
    assert.notEqual(sourceSnapshot(root).sourceId, original.sourceId, name);
    await fs.writeFile(path.join(root, name), 'initial');
  }
  await fs.writeFile(path.join(root, 'src/new.cjs'), 'new runtime code');
  assert.notEqual(sourceSnapshot(root).sourceId, original.sourceId);
  assert.equal(sourceSnapshot(root).sourceFileCount, 5);
  await fs.unlink(path.join(root, 'src/new.cjs'));
  await fs.symlink(path.join(root, 'config.json'), path.join(root, 'src/link.cjs'));
  assert.throws(() => sourceSnapshot(root), /SOURCE_SNAPSHOT_UNAVAILABLE/);
});

test('running source identity remains fixed after disk edits; a fresh process sees the new identity', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-build-snapshot-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, 'src'));
  const modulePath = path.join(root, 'src/build-info.cjs');
  await fs.copyFile(require.resolve('../src/build-info.cjs'), modulePath);
  await fs.writeFile(path.join(root, 'package.json'), '{}');
  await fs.writeFile(path.join(root, 'package-lock.json'), '{}');
  const running = require(modulePath).buildInfo;
  await fs.writeFile(path.join(root, 'src/new.cjs'), 'new source');
  assert.equal(require(modulePath).buildInfo.sourceId, running.sourceId);
  const fresh = JSON.parse(execFileSync(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(require(process.argv[1]).buildInfo))', modulePath], { encoding: 'utf8' }));
  assert.notEqual(fresh.sourceId, running.sourceId);
  assert.equal(Object.isFrozen(buildInfo), true);
  assert.equal(Number.isFinite(Date.parse(buildInfo.sourceSnapshotAt)), true);
});
