'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const f = require('../src/files.cjs');
async function temp(t) {
  const root = await mkTempDir('.lb-linux-test-');
  t.after(async () => fs.rm(root, { recursive: true, force: true }));
  return root;
}
test('read_file labels normal, empty-file and beyond-EOF ranges without changing legacy coordinates', async t => {
  const root = await temp(t);
  await fs.writeFile(path.join(root, 'lines.txt'), 'line\n'.repeat(193));
  await fs.writeFile(path.join(root, 'empty.txt'), '');
  const normal = await f.readFile(root, 'lines.txt', { startLine: 192, endLine: 196 });
  assert.equal(normal.rangeStatus, 'content'); assert.equal(normal.endLine, 193); assert.equal(normal.hasMore, false);
  for (const startLine of [194, 10000]) {
    const beyond = await f.readFile(root, 'lines.txt', { startLine, endLine: startLine + 2 });
    assert.equal(beyond.rangeStatus, 'beyond-eof'); assert.equal(beyond.content, '');
    assert.equal(beyond.startLine, startLine); assert.equal(beyond.endLine, startLine - 1);
    assert.equal(beyond.hasMore, false); assert.equal(beyond.nextStartLine, null);
    assert.equal(beyond.version, normal.version);
  }
  const empty = await f.readFile(root, 'empty.txt');
  assert.equal(empty.rangeStatus, 'empty-file'); assert.equal(empty.endLine, 0); assert.equal(empty.content, '');
});
test('UTF-8 BOM survives reads, paging, no-op previews and exact patches with LF or CRLF', async t => {
  const root = await temp(t);
  for (const ending of ['\n', '\r\n']) for (const source of ['raw', 'tool']) {
    const name = `${source}-${ending.length}.txt`, original = '\ufeffalpha' + ending + 'middle' + ending;
    const bytes = Buffer.from(original), version = f.sha(bytes);
    if (source === 'raw') await fs.writeFile(path.join(root, name), bytes);
    else await f.writeFile(root, name, original, 'new');
    const read = await f.readFile(root, name);
    assert.equal(read.content, original);
    assert.equal(read.version, version);
    assert.equal(read.bytes, bytes.length);
    assert.equal(read.hasUtf8Bom, true);
    assert.equal((await f.readFile(root, name, { endLine: 1 })).content, '\ufeffalpha' + ending);
    const page = await f.readFile(root, name, { startLine: 2 });
    assert.equal(page.content, 'middle' + ending); assert.equal(page.hasUtf8Bom, true);
    await assert.rejects(f.readFile(root, name, { maxBytes: Buffer.byteLength('alpha' + ending) }), /LINE_LIMIT/);
    for (const dryRun of [true, false]) {
      const noop = await f.applyPatch(root, name, version, [{ oldText: 'middle', newText: 'middle' }], { dryRun });
      assert.equal(noop.proposedVersion, version); assert.equal(noop.bytesAfter, bytes.length);
      if (!dryRun) { assert.equal(noop.unchanged, true); assert.equal(noop.version, version); }
      assert.deepEqual(await fs.readFile(path.join(root, name)), bytes);
    }
    const hunks = [{ oldText: 'middle', newText: 'MIDDLE' }], expected = Buffer.from(original.replace('middle', 'MIDDLE'));
    const dry = await f.applyPatch(root, name, version, hunks, { dryRun: true });
    assert.equal(dry.proposedVersion, f.sha(expected)); assert.equal(dry.bytesAfter, expected.length);
    assert.deepEqual(await fs.readFile(path.join(root, name)), bytes);
    const patched = await f.applyPatch(root, name, version, hunks);
    assert.equal(patched.version, dry.proposedVersion);
    assert.deepEqual(await fs.readFile(path.join(root, name)), expected);
    await assert.rejects(f.applyPatch(root, name, version, hunks), /STALE_FILE/);
    // An explicit BOM removal is still a legitimate exact edit.
    const removed = await f.applyPatch(root, name, patched.version, [{ oldText: '\ufeffalpha', newText: 'alpha' }]);
    assert.equal((await f.readFile(root, name)).hasUtf8Bom, false);
    assert.equal(removed.bytesAfter, expected.length - 3);
  }
});
test('relative path restrictions, protected files and symlink traversal', async t => {
  const root = await temp(t);
  await fs.mkdir(path.join(root, 'src'));
  await fs.writeFile(path.join(root, 'src', 'ok.cpp'), 'int main() {}\n');
  assert.equal((await f.readFile(root, 'src/ok.cpp')).totalLines, 1);
  for (const bad of ['../secret', '/etc/passwd', 'C:\\secret', 'src/../ok.cpp', '.env', 'src/evil\\path']) {
    await assert.rejects(f.readFile(root, bad));
  }
  await fs.symlink(os.tmpdir(), path.join(root, 'link'));
  await assert.rejects(f.readFile(root, 'link/anything'), /PATH_DENIED/);
  assert.equal((await f.listDirectory(root)).entries.some(x => x.name === 'link'), false);
});
test('paged UTF-8 reads preserve raw line endings and full file version', async t => {
  const root = await temp(t), data = '你好\r\nint main() {}\r\nlast';
  await fs.writeFile(path.join(root, 'code.cpp'), data);
  const a = await f.readFile(root, 'code.cpp', { startLine: 1, endLine: 2 });
  const b = await f.readFile(root, 'code.cpp', { startLine: 3 });
  assert.equal(a.content, '你好\r\nint main() {}\r\n');
  assert.equal(b.content, 'last');
  assert.equal(a.version, b.version);
  assert.equal(a.lineEnding, 'crlf');
  assert.equal(b.lineEnding, 'crlf');
  assert.equal(a.totalLines, 3);
  assert.equal(a.nextStartLine, 3);
  assert.equal(b.hasMore, false);
  await assert.rejects(f.readFile(root, 'code.cpp', { maxBytes: 1 }), /LINE_LIMIT/);
});
test('versioned new/create, overwrite, stale conflict and strict atomic patch', async t => {
  const root = await temp(t);
  const created = await f.writeFile(root, 'hello.py', 'print("one")\n', 'new');
  assert.equal(created.created, true);
  await assert.rejects(f.writeFile(root, 'hello.py', 'bad', 'new'), /STALE_FILE/);
  const dry = await f.applyPatch(root, 'hello.py', created.version, [{ oldText: 'one', newText: 'two' }], { dryRun: true });
  assert.equal(dry.dryRun, true);
  assert.equal((await f.readFile(root, 'hello.py')).content, 'print("one")\n');
  const changed = await f.applyPatch(root, 'hello.py', created.version, [{ oldText: 'one', newText: 'two' }]);
  assert.equal((await f.readFile(root, 'hello.py')).content, 'print("two")\n');
  assert.equal(changed.version, dry.proposedVersion);
  await assert.rejects(f.applyPatch(root, 'hello.py', created.version, [{ oldText: 'two', newText: 'three' }]), /STALE_FILE/);
  await assert.rejects(f.applyPatch(root, 'hello.py', changed.version, [{ oldText: 'not found', newText: 'x' }]), /PATCH_CONFLICT/);
  assert.equal((await f.readFile(root, 'hello.py')).content, 'print("two")\n');
  await fs.writeFile(path.join(root, 'repeat.txt'), 'aa-aa');
  const r = await f.readFile(root, 'repeat.txt');
  await assert.rejects(f.applyPatch(root, 'repeat.txt', r.version, [{ oldText: 'aa', newText: 'b' }]), /PATCH_CONFLICT/);
});
test('binary and invalid UTF-8 are not treated as text', async t => {
  const root = await temp(t);
  await fs.writeFile(path.join(root, 'binary.bin'), Buffer.from([0, 1, 2]));
  await fs.writeFile(path.join(root, 'invalid.txt'), Buffer.from([0xff]));
  await assert.rejects(f.readFile(root, 'binary.bin'), /FILE_LIMIT/);
  await assert.rejects(f.readFile(root, 'invalid.txt'), /FILE_ENCODING/);
});

test('directory reads use EISDIR and lineEnding describes the whole file', async t => {
  const root = await temp(t);
  await fs.mkdir(path.join(root, 'folder'));
  await assert.rejects(f.readFile(root, 'folder'), e => e.code === 'EISDIR' && e.message.startsWith('EISDIR:'));
  for (const [name, content, ending] of [
    ['empty', '', 'none'], ['single', 'one', 'none'], ['lf', 'one\ntwo\n', 'lf'],
    ['crlf', 'one\r\ntwo\r\n', 'crlf'], ['mixed', 'one\r\ntwo\n', 'mixed'], ['bare-cr', 'one\rtwo', 'mixed']
  ]) {
    await fs.writeFile(path.join(root, name), content);
    assert.equal((await f.readFile(root, name, { endLine: 1 })).lineEnding, ending);
  }
});

test('directory pagination includes metadata and continues to omit symlinks', async t => {
  const root = await temp(t);
  await fs.writeFile(path.join(root, 'a.txt'), 'abc');
  await fs.mkdir(path.join(root, 'b-dir'));
  await fs.symlink('a.txt', path.join(root, 'c-link'));
  const st = await fs.stat(path.join(root, 'a.txt'));
  const first = await f.listDirectory(root, '.', { limit: 1 });
  assert.equal(first.totalEntries, 2);
  assert.equal(first.hasMore, true);
  assert.deepEqual(first.entries, [{ name: 'a.txt', type: 'file', size: 3, mtime: st.mtime.toISOString(), isSymlink: false }]);
  const second = await f.listDirectory(root, '.', { limit: 1, offset: 1 });
  assert.equal(second.entries[0].name, 'b-dir');
  assert.equal(second.entries[0].type, 'directory');
  assert.equal(second.entries[0].isSymlink, false);
  assert.equal(second.hasMore, false);
});

test('createParents is opt-in and keeps atomic versioned writes', async t => {
  const root = await temp(t);
  await assert.rejects(f.writeFile(root, 'default/a.txt', 'x', 'new'), e => e.code === 'ENOENT');
  await assert.rejects(fs.stat(path.join(root, 'default')), e => e.code === 'ENOENT');
  const created = await f.writeFile(root, 'nested/deep/a.txt', 'one\n', 'new', { createParents: true });
  assert.equal(created.created, true);
  assert.equal((await f.readFile(root, 'nested/deep/a.txt')).content, 'one\n');
  await fs.chmod(path.join(root, 'nested/deep/a.txt'), 0o700);
  const changed = await f.writeFile(root, 'nested/deep/a.txt', 'two\n', created.version, { createParents: true });
  assert.equal(changed.created, false);
  assert.equal((await fs.stat(path.join(root, 'nested/deep/a.txt'))).mode & 0o777, 0o700);
  await assert.rejects(f.writeFile(root, 'nested/deep/a.txt', 'stale', created.version, { createParents: true }), /STALE_FILE/);
  assert.equal((await f.readFile(root, 'nested/deep/a.txt')).content, 'two\n');
  assert.deepEqual((await fs.readdir(path.join(root, 'nested/deep'))).sort(), ['a.txt']);
});

test('createParents validates all components and versions before creating directories', async t => {
  const root = await temp(t), outside = await temp(t);
  for (const relative of ['new/.env/x.txt', 'new/.ssh/x.txt', 'new/../escape.txt', 'new/node_modules/a.txt']) {
    await assert.rejects(f.writeFile(root, relative, 'x', 'new', { createParents: true }), /PATH_DENIED/);
    await assert.rejects(fs.stat(path.join(root, 'new')), e => e.code === 'ENOENT');
  }
  await assert.rejects(f.writeFile(root, 'stale-parent/a.txt', 'x', f.sha(Buffer.from('missing')), { createParents: true }), /STALE_FILE/);
  await assert.rejects(fs.stat(path.join(root, 'stale-parent')), e => e.code === 'ENOENT');
  await assert.rejects(f.writeFile(root, 'invalid/a.txt', 'x', 'new', { createParents: 'yes' }), /INVALID_WRITE_OPTIONS/);
  await assert.rejects(fs.stat(path.join(root, 'invalid')), e => e.code === 'ENOENT');
  await fs.symlink(outside, path.join(root, 'link'));
  await assert.rejects(f.writeFile(root, 'link/new/a.txt', 'x', 'new', { createParents: true }), /PATH_DENIED/);
  assert.deepEqual(await fs.readdir(outside), []);
  await fs.writeFile(path.join(root, 'file-parent'), 'not a directory');
  await assert.rejects(f.writeFile(root, 'file-parent/new/a.txt', 'x', 'new', { createParents: true }), /PATH_DENIED/);
});

test('patch conflicts report the hunk, exact matches and bounded candidate lines without writing', async t => {
  const root = await temp(t), text = 'same\nmiddle\nsame\n';
  await fs.writeFile(path.join(root, 'repeat.txt'), text);
  const r = await f.readFile(root, 'repeat.txt');
  await assert.rejects(f.applyPatch(root, 'repeat.txt', r.version, [{ oldText: 'same', newText: 'new' }]), e => {
    assert.match(e.message, /^PATCH_CONFLICT: hunk 1/);
    assert.equal(e.details.hunkIndex, 1);
    assert.equal(e.details.matchCount, 2);
    assert.deepEqual(e.details.candidateLines, [1, 3]);
    assert.equal(e.details.candidateLinesTruncated, false);
    return true;
  });
  await assert.rejects(f.applyPatch(root, 'repeat.txt', r.version, [
    { oldText: 'middle', newText: 'changed' }, { oldText: 'middle', newText: 'missing' }
  ]), e => {
    assert.equal(e.details.hunkIndex, 2);
    assert.equal(e.details.matchCount, 0);
    assert.ok(e.details.diagnostics.includes('CHECK_EARLIER_HUNKS'));
    return true;
  });
  assert.equal((await f.readFile(root, 'repeat.txt')).content, text);
  await fs.writeFile(path.join(root, 'many.txt'), 'same\n'.repeat(30));
  const many = await f.readFile(root, 'many.txt');
  await assert.rejects(f.applyPatch(root, 'many.txt', many.version, [{ oldText: 'same', newText: 'x' }]), e => {
    assert.equal(e.details.matchCount, 30);
    assert.equal(e.details.candidateLines.length, 10);
    assert.equal(e.details.candidateLinesTruncated, true);
    return true;
  });
});

test('patch diagnostics identify line endings or indentation but never normalize text', async t => {
  const root = await temp(t), content = '\tvalue = 1\r\nnext\r\n';
  await fs.writeFile(path.join(root, 'crlf.txt'), content);
  const r = await f.readFile(root, 'crlf.txt');
  for (const [oldText, expected] of [
    ['\tvalue = 1\nnext\n', 'LINE_ENDING_MISMATCH'],
    ['    value = 1\r\nnext\r\n', 'LEADING_WHITESPACE_MISMATCH']
  ]) await assert.rejects(f.applyPatch(root, 'crlf.txt', r.version, [{ oldText, newText: 'x' }]), e => {
    assert.equal(e.details.matchCount, 0);
    assert.equal(e.details.lineEnding, 'crlf');
    assert.deepEqual(e.details.candidateLines, [1]);
    assert.ok(e.details.diagnostics.includes(expected));
    return true;
  });
  await assert.rejects(f.applyPatch(root, 'crlf.txt', r.version, [{ oldText: '', newText: 'insert' }]), e => {
    assert.match(e.message, /^INVALID_PATCH_HUNK:.*non-empty anchor/);
    assert.equal(e.details.hunkIndex, 1);
    assert.ok(e.details.diagnostics.includes('USE_NON_EMPTY_ANCHOR'));
    return true;
  });
  await assert.rejects(f.applyPatch(root, 'crlf.txt', r.version, [{ oldText: '   ', newText: 'x' }]), /PATCH_CONFLICT/);
  assert.equal((await f.readFile(root, 'crlf.txt')).content, content);
});
