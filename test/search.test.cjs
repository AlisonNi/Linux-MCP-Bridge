'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { glob, findFiles, searchFiles } = require('../src/search.cjs');
async function temp(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-search-test-'));
  t.after(async () => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, 'src'));
  await fs.mkdir(path.join(root, '.git'));
  await fs.mkdir(path.join(root, 'node_modules'));
  await fs.writeFile(path.join(root, 'src', 'main.cpp'), '#include <stdio.h>\nint main() { return 0; }\n');
  await fs.writeFile(path.join(root, 'app.py'), 'print("你好")\n');
  await fs.writeFile(path.join(root, '.git', 'config'), 'SECRET');
  await fs.writeFile(path.join(root, 'node_modules', 'dep.cpp'), 'SECRET');
  return root;
}
test('glob matches root and nested files; denies parent/absolute paths', async () => {
  assert.equal(glob('**/*.py').test('app.py'), true);
  assert.equal(glob('**/*.cpp').test('src/main.cpp'), true);
  assert.equal(glob('*.cpp').test('src/main.cpp'), false);
  assert.throws(() => glob('../*.txt'), /INVALID_GLOB/);
  assert.throws(() => glob('/**/*'), /INVALID_GLOB/);
});
test('find_files bounded results and excludes protected/dependency trees', async t => {
  const root = await temp(t);
  const r = await findFiles(root, { patterns: ['**/*.cpp', '**/*.py'] });
  assert.deepEqual(r.files.sort(), ['app.py', 'src/main.cpp']);
  assert.equal(r.files.some(x => x.includes('node_modules') || x.includes('.git')), false);
  const limited = await findFiles(root, { patterns: ['**/*'], maxResults: 1 });
  assert.equal(limited.files.length, 1);
  assert.equal(limited.truncated, true);
});
test('search_files returns line-numbered literal matches with bounded context', async t => {
  const root = await temp(t);
  const a = await searchFiles(root, { pattern: 'RETURN', include: ['**/*.cpp'], contextLines: 1 });
  assert.equal(a.matches.length, 1);
  assert.equal(a.matches[0].path, 'src/main.cpp');
  assert.equal(a.matches[0].line, 2);
  assert.deepEqual(a.matches[0].before, ['#include <stdio.h>']);
  const zh = await searchFiles(root, { pattern: '你好', include: ['**/*.py'] });
  assert.equal(zh.matches[0].path, 'app.py');
  assert.equal((await searchFiles(root, { pattern: 'SECRET' })).matches.length, 0);
});
