'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { JobArchive } = require('../src/job-archive.cjs');

async function fixture(t, options = {}) {
  const base = await mkTempDir('.lb-archive-');
  let archive;
  t.after(() => { try { archive?.close(); } finally { fs.rmSync(base, { recursive: true, force: true }); } });
  const workspace = { id: 'w1', root: path.join(base, 'project') }; fs.mkdirSync(workspace.root);
  archive = new JobArchive(path.join(base, 'private/jobs'), options);
  archive.initialize([workspace.root]);
  return { archive, workspace, base };
}
test('archive: UTF-8 byte paging, private permissions, restart and root/workspace ownership', async t => {
  const { archive, workspace } = await fixture(t);
  const output = '开始\n' + '中文😀abc\n'.repeat(9000) + '结束\n';
  const session = archive.open(workspace, 'one', 'runtime-one'); session.append(output);
  assert.equal(session.finish({ jobId: 'one', completed: true }), 'complete');
  assert.equal(fs.statSync(archive.directory).mode & 0o777, 0o700);
  for (const name of fs.readdirSync(archive.directory)) assert.equal(fs.statSync(path.join(archive.directory, name)).mode & 0o777, 0o600);
  let offset = 0, content = '';
  do {
    const page = archive.read(workspace, 'one', offset, 101);
    assert.ok(page.nextOffset > offset); assert.ok(!page.content.includes('\ufffd'));
    content += page.content; offset = page.nextOffset;
    if (!page.hasMore) break;
  } while (true);
  assert.equal(content, output); assert.equal(offset, Buffer.byteLength(output));
  assert.throws(() => archive.read(workspace, 'one', 1, 100), /INVALID_LOG_RANGE/);
  assert.throws(() => archive.read({ ...workspace, id: 'other' }, 'one', 0, 100), /JOB_NOT_FOUND/);
  assert.throws(() => archive.read({ ...workspace, root: workspace.root + '-moved' }, 'one', 0, 100), /JOB_NOT_FOUND/);
  archive.close();
  const restored = new JobArchive(archive.directory); restored.initialize([workspace.root]);
  assert.equal(restored.read(workspace, 'one', 0, 100).sourceRuntimeInstanceId, 'runtime-one');
  assert.equal(restored.matching(workspace)[0].snapshot.completed, true); restored.close();
});
test('archive: bounded contiguous prefix, active quota reservations, eviction and retention', async t => {
  const { archive, workspace } = await fixture(t, { perJobBytes: 4096, totalBytes: 8192, retentionMs: 1000 });
  const first = archive.open(workspace, 'a', 'r'), second = archive.open(workspace, 'b', 'r');
  assert.throws(() => archive.open(workspace, 'c', 'r'), /JOB_ARCHIVE_FULL/);
  const prefix = 'a'.repeat(3071);
  first.append(prefix + '中'); first.append('Z');
  assert.equal(first.finish({ completed: true }), 'truncated');
  const page = archive.read(workspace, 'a', 0, 65536);
  assert.equal(page.content, prefix); assert.equal(page.totalBytes, 3075); assert.equal(page.truncated, true);
  assert.ok(fs.statSync(archive.file('a', '.log')).size + fs.statSync(archive.file('a', '.json')).size <= 4096);
  const third = archive.open(workspace, 'c', 'r');
  assert.equal(archive.records.has('a'), false); assert.equal(archive.records.has('b'), true);
  second.finish({ completed: true }); third.finish({ completed: true });
  for (const record of archive.records.values()) record.createdAt -= 2000;
  archive.cleanup(); assert.equal(archive.records.size, 0); assert.equal(archive.budget(), 0);
});
test('archive: invalid paths, multiple owners and abandoned/corrupt artifacts fail conservatively', async t => {
  const { archive, workspace, base } = await fixture(t);
  assert.throws(() => new JobArchive(archive.directory).initialize([workspace.root]), /JOB_ARCHIVE_LOCKED/);
  assert.throws(() => archive.open({ ...workspace, root: base }, 'a', 'r'), /JOB_ARCHIVE_UNAVAILABLE/);
  const link = path.join(base, 'linked'); fs.symlinkSync(archive.directory, link);
  assert.throws(() => new JobArchive(link).initialize([workspace.root]), /JOB_ARCHIVE_PATH_DENIED/);
  const unsafe = path.join(base, 'unsafe'); fs.mkdirSync(unsafe, { mode: 0o755 });
  fs.chmodSync(unsafe, 0o755); // Deliberately unsafe even when the caller uses umask 077.
  assert.throws(() => new JobArchive(unsafe).initialize([]), /JOB_ARCHIVE_PERMISSIONS/);
  const session = archive.open(workspace, 'pending', 'old'); session.append('partial log');
  session.finish(null); archive.close();
  fs.writeFileSync(path.join(archive.directory, 'broken.json'), '{', { mode: 0o600 });
  const restored = new JobArchive(archive.directory); restored.initialize([workspace.root]);
  const record = restored.matching(workspace)[0]; assert.equal(record.snapshot, null);
  const page = restored.read(workspace, 'pending', 0, 100);
  assert.equal(page.content, 'partial log'); assert.equal(page.completedResultAvailable, false); assert.equal(page.totalBytesKnown, false);
  assert.ok(restored.budget() >= Buffer.byteLength('partial log') + 1); restored.close();
});
test('archive: write failure never creates a completed result or escapes the event callback', async t => {
  const { archive, workspace } = await fixture(t);
  const session = archive.open(workspace, 'bad', 'r'); session.append('data');
  fs.unlinkSync(archive.file('bad', '.json')); fs.mkdirSync(archive.file('bad', '.json'));
  assert.equal(session.finish({ completed: true }), 'failed');
  assert.equal(archive.records.get('bad').snapshot, null); assert.equal(archive.active.size, 0);
});
test('archive: a dead PID lock can be reclaimed; a failed claimant never releases another owner', async t => {
  const { archive, workspace } = await fixture(t);
  const second = new JobArchive(archive.directory);
  assert.throws(() => second.initialize([workspace.root]), /JOB_ARCHIVE_LOCKED/);
  second.close(); assert.equal(fs.existsSync(path.join(archive.directory, '.lock')), true);
  archive.close();
  const deadPid = Number(execFileSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' }).trim());
  fs.writeFileSync(path.join(archive.directory, '.lock'), JSON.stringify({ pid: deadPid, id: 'dead-runtime' }), { mode: 0o600 });
  const restored = new JobArchive(archive.directory); restored.initialize([workspace.root]);
  assert.equal(restored.available, true); restored.close();
  fs.writeFileSync(path.join(archive.directory, '.lock'), '{', { mode: 0o600 });
  const invalid = new JobArchive(archive.directory);
  assert.throws(() => invalid.initialize([workspace.root])); invalid.close();
  assert.equal(fs.readFileSync(path.join(archive.directory, '.lock'), 'utf8'), '{');
});
test('archive: previous boot and reused PID locks do not block results or signal an unrelated live process', async t => {
  const { archive, workspace } = await fixture(t); archive.close();
  const bootId = fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim();
  for (const identity of [{ bootId: '00000000-0000-0000-0000-000000000000', startTime: '0' }, { bootId, startTime: '0' }]) {
    fs.writeFileSync(path.join(archive.directory, '.lock'), JSON.stringify({ pid: process.pid, id: 'stale', ...identity }), { mode: 0o600 });
    const restored = new JobArchive(archive.directory); restored.initialize([workspace.root]);
    assert.equal(restored.available, true); assert.equal(process.kill(process.pid, 0), true); restored.close();
  }
});
