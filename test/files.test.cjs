'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const f = require('../src/files.cjs');
async function temp(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-linux-test-'));
  t.after(async () => fs.rm(root, { recursive: true, force: true }));
  return root;
}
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
