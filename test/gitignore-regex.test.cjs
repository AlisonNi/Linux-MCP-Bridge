'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { findFiles, searchFiles, parseGitignore, gitGlobToRegex } = require('../src/search.cjs');

async function tempRoot(t) {
  const root = await mkTempDir('.lb-gi-');
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return fs.realpath(root);
}
async function put(root, rel, text = 'x\n') {
  await fs.mkdir(path.dirname(path.join(root, rel)), { recursive: true });
  await fs.writeFile(path.join(root, rel), text);
}
const re = g => new RegExp('^' + gitGlobToRegex(g) + '$');

test('gitignore glob translation: * stays inside a segment, ** crosses segments', () => {
  assert.equal(re('*.log').test('a.log'), true);
  assert.equal(re('*.log').test('d/a.log'), false);
  assert.equal(re('**/x').test('x'), true);
  assert.equal(re('**/x').test('a/b/x'), true);
  assert.equal(re('a/**').test('a/b/c'), true);
  assert.equal(re('a?c').test('abc'), true);
});

test('parseGitignore skips comments and blank lines, keeps negation and dir-only flags', () => {
  const rules = parseGitignore('# comment\n\n*.log\n!keep.log\nbuild/\n', '');
  assert.equal(rules.length, 3);
  assert.equal(rules[1].negate, true);
  assert.equal(rules[2].dirOnly, true);
});

test('gitignore hides matching files, honors negation, dir-only and anchored rules', async t => {
  const root = await tempRoot(t);
  await put(root, '.gitignore', '*.log\n!keep.log\nbuild-out/\n/only-root.txt\n');
  await put(root, 'a.log'); await put(root, 'keep.log'); await put(root, 'sub/b.log');
  await put(root, 'build-out/x.txt'); await put(root, 'only-root.txt'); await put(root, 'sub/only-root.txt'); await put(root, 'plain.txt');
  const r = await findFiles(root, { patterns: ['**/*'] });
  assert.ok(r.files.includes('keep.log')); assert.ok(r.files.includes('plain.txt'));
  assert.ok(r.files.includes('sub/only-root.txt')); assert.ok(r.files.includes('.gitignore'));
  for (const hidden of ['a.log', 'sub/b.log', 'build-out/x.txt', 'only-root.txt']) assert.ok(!r.files.includes(hidden), hidden);
  const all = await findFiles(root, { patterns: ['**/*'], respectGitignore: false });
  assert.ok(all.files.includes('a.log') && all.files.includes('build-out/x.txt'));
});

test('a nested .gitignore applies only inside its own directory', async t => {
  const root = await tempRoot(t);
  await put(root, 'sub/.gitignore', 'secret.txt\n');
  await put(root, 'sub/secret.txt'); await put(root, 'secret.txt'); await put(root, 'other/secret.txt');
  const r = await findFiles(root, { patterns: ['**/secret.txt'] });
  assert.deepEqual(r.files.sort(), ['other/secret.txt', 'secret.txt']);
});

test('searching a sub path still applies ancestor .gitignore rules', async t => {
  const root = await tempRoot(t);
  await put(root, '.gitignore', 'hidden.txt\n');
  await put(root, 'sub/hidden.txt', 'needle\n'); await put(root, 'sub/shown.txt', 'needle\n');
  const r = await searchFiles(root, { path: 'sub', pattern: 'needle' });
  assert.deepEqual(r.matches.map(m => m.path), ['sub/shown.txt']);
});

test('regex search runs in a worker, matches with isRegex, and respects gitignore', async t => {
  const root = await tempRoot(t);
  await put(root, '.gitignore', 'ignored.txt\n');
  await put(root, 'a.txt', 'alpha\nfoo123bar\n'); await put(root, 'ignored.txt', 'foo999\n');
  const r = await searchFiles(root, { pattern: 'foo\\d+', isRegex: true });
  assert.deepEqual(r.matches.map(m => [m.path, m.line, m.text]), [['a.txt', 2, 'foo123bar']]);
});

test('literal search is still literal even when the text looks like a regex', async t => {
  const root = await tempRoot(t);
  await put(root, 'a.txt', 'a.c\nabc\n');
  const r = await searchFiles(root, { pattern: 'a.c' });
  assert.deepEqual(r.matches.map(m => m.line), [1]); // only the literal substring "a.c" matches, not "abc"
});

test('invalid regex is rejected before any scan', async t => {
  const root = await tempRoot(t);
  await assert.rejects(searchFiles(root, { pattern: '(unclosed', isRegex: true }), /INVALID_REGEX/);
});

test('catastrophic regex is stopped by the time limit and never blocks the event loop', async t => {
  const root = await tempRoot(t);
  await put(root, 'bad.txt', 'a'.repeat(40) + '!\n');
  let ticks = 0;
  const iv = setInterval(() => { ticks++; }, 50);
  const t0 = Date.now();
  try {
    await assert.rejects(searchFiles(root, { pattern: '^(a+)+$', isRegex: true }), /REGEX_TIMEOUT/);
  } finally { clearInterval(iv); }
  assert.ok(Date.now() - t0 < 10000, 'returned within the limit');
  assert.ok(ticks >= 5, 'main thread kept running while the worker was busy');
});
