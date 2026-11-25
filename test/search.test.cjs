'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { glob, findFiles, searchFiles } = require('../src/search.cjs');
const { readFile } = require('../src/files.cjs');
async function temp(t) {
  const root = await mkTempDir('.lb-search-test-');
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
test('literal and worker regex search preserve BOM consistently with read_file', async t => {
  const root = await temp(t);
  const samples = { 'lf.txt': '\ufefffirst\ninside\ufeffmarker\n', 'crlf.txt': '\ufefffirst\r\ninside\ufeffmarker\r\n',
    'only.txt': '\ufeff', 'double.txt': '\ufeff\ufefffirst\n', 'plain.txt': 'first\ninside\ufeffmarker\n' };
  for (const [name, text] of Object.entries(samples)) await fs.writeFile(path.join(root, name), text);
  for (const [name, original] of Object.entries(samples)) {
    const read = await readFile(root, name);
    assert.equal(read.content, original);
    const lines = original.split(/\r?\n/);
    for (const isRegex of [false, true]) {
      const result = await searchFiles(root, { pattern: '\ufeff', include: [name], caseSensitive: true, isRegex, contextLines: 1 });
      assert.equal(result.truncated, false); assert.equal(result.reason, null);
      assert.deepEqual(result.matches.map(m => m.line), lines.flatMap((line, i) => line.includes('\ufeff') ? [i + 1] : []));
      for (const match of result.matches) {
        assert.equal(match.text, lines[match.line - 1]);
        assert.deepEqual(match.before, lines.slice(Math.max(0, match.line - 2), match.line - 1));
        assert.deepEqual(match.after, lines.slice(match.line, match.line + 1));
      }
    }
    for (const pattern of ['^\ufefffirst$', '^first$', '^\ufeff\ufefffirst$']) {
      const result = await searchFiles(root, { pattern, include: [name], isRegex: true, caseSensitive: true });
      assert.deepEqual(result.matches.map(m => m.line), lines.flatMap((line, i) => new RegExp(pattern).test(line) ? [i + 1] : []));
      assert.equal(result.truncated, false);
    }
  }
  await fs.writeFile(path.join(root, '.gitignore'), 'lf.txt\n');
  assert.equal((await searchFiles(root, { pattern: '\ufeff', include: ['lf.txt'] })).matches.length, 0);
  for (const isRegex of [false, true]) {
    const limited = await searchFiles(root, { pattern: '\ufeff', include: ['lf.txt'], respectGitignore: false, maxResults: 1, isRegex });
    assert.equal(limited.matches[0].line, 1); assert.equal(limited.matches[0].text, '\ufefffirst');
    assert.equal(limited.truncated, true); assert.equal(limited.reason, 'RESULT_LIMIT');
    assert.equal((await searchFiles(root, { pattern: '\ufeffFIRST', include: ['lf.txt'], respectGitignore: false, caseSensitive: true, isRegex })).matches.length, 0);
    assert.equal((await searchFiles(root, { pattern: '\ufeffFIRST', include: ['lf.txt'], respectGitignore: false, caseSensitive: false, isRegex })).matches.length, 1);
  }
});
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

test('search and find explain exclusions with disjoint encountered-entry counts', async t => {
  const root = await temp(t);
  await fs.writeFile(path.join(root, '.env'), 'SECRET');
  for (const name of ['.ssh', 'build', 'ignored']) {
    await fs.mkdir(path.join(root, name));
    await fs.writeFile(path.join(root, name, 'hidden.txt'), 'SECRET');
  }
  await fs.writeFile(path.join(root, 'skip.log'), 'SECRET');
  await fs.writeFile(path.join(root, '.gitignore'), 'ignored/\n*.log\nnode_modules/\n');
  await fs.symlink('app.py', path.join(root, 'symlink'));
  for (const r of [await findFiles(root), await searchFiles(root, { pattern: 'SECRET' }),
    await searchFiles(root, { pattern: 'SECRET', isRegex: true })]) {
    assert.equal(r.skippedProtected, 2, '.env and .ssh entry, not descendants');
    assert.equal(r.skippedExcluded, 3, '.git, node_modules and build directory entries');
    assert.equal(r.skippedGitignored, 2, 'ignored directory and skip.log entries');
    assert.equal(r.skippedSymlinks, 1);
    assert.equal(r.visited, 12, 'all encountered entries, including excluded entries');
    assert.equal(r.truncated, false);
    if (r.matches) assert.equal(r.matches.length, 0);
  }
  const noIgnore = await searchFiles(root, { pattern: 'SECRET', respectGitignore: false });
  assert.equal(noIgnore.skippedGitignored, 0);
  assert.equal(noIgnore.skippedProtected, 2);
  assert.equal(noIgnore.skippedExcluded, 3);
  assert.equal(noIgnore.visited, 13);
  assert.deepEqual(noIgnore.matches.map(m => m.path).sort(), ['ignored/hidden.txt', 'skip.log']);
});
