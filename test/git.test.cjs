'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { gitStatus, gitDiff } = require('../src/git.cjs');
function git(root, ...args) {
  const p = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
}
test('git_diff treats metacharacters as literal paths in working tree, index and subdirectories', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-git-literal-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  git(root, 'init', '-q'); git(root, 'config', 'user.name', 'Local Test'); git(root, 'config', 'user.email', 'test@example.invalid');
  await fs.mkdir(path.join(root, 'sub'));
  const names = ['literal*.txt', 'literal?.txt', 'literal[ab].txt', 'literal].txt', ':magic*.txt', '空 格*.txt'];
  const neighbors = ['literalX.txt', 'literala.txt', ':magicX.txt', '空 格X.txt'];
  for (const name of [...names, ...neighbors]) await fs.writeFile(path.join(root, 'sub', name), 'base\n');
  git(root, 'add', '.'); git(root, 'commit', '-qm', 'baseline');
  const oracle = (cwd, name, staged) => {
    const p = spawnSync('git', ['--literal-pathspecs', '-C', cwd, 'diff', '--no-ext-diff', '--no-textconv', '--no-renames',
      ...(staged ? ['--cached'] : []), '--', name], { encoding: 'utf8' });
    assert.equal(p.status, 0, p.stderr); return p.stdout;
  };
  for (const phase of ['neighbors-only', 'targets-changed', 'targets-deleted']) {
    for (const name of neighbors) await fs.writeFile(path.join(root, 'sub', name), 'neighbor\n');
    if (phase === 'targets-changed') for (const name of names) await fs.writeFile(path.join(root, 'sub', name), 'target\n');
    if (phase === 'targets-deleted') for (const name of names) await fs.unlink(path.join(root, 'sub', name));
    for (const staged of [false, true]) {
      if (staged) git(root, 'add', '-A');
      for (const name of names) for (const inSubdirectory of [false, true]) {
        const directory = inSubdirectory ? 'sub' : '.', file = inSubdirectory ? name : 'sub/' + name;
        const result = await gitDiff(root, { path: directory, file, staged });
        const expected = oracle(path.join(root, directory), file, staged);
        assert.equal(result.diff, expected, `${phase}/${staged}/${directory}/${name}`);
        assert.equal(result.diffEmpty, phase === 'neighbors-only');
      }
    }
    git(root, 'reset', '--hard', '-q', 'HEAD');
  }
});
test('read-only git status/diff, staged selection and path restriction', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-git-test-'));
  t.after(async () => fs.rm(root, { recursive: true, force: true }));
  git(root, 'init', '-q');
  git(root, 'config', 'user.name', 'Local Test');
  git(root, 'config', 'user.email', 'test@example.invalid');
  await fs.writeFile(path.join(root, 'main.cpp'), 'int main() { return 0; }\n');
  git(root, 'add', 'main.cpp');
  git(root, 'commit', '-qm', 'initial');
  assert.equal((await gitStatus(root)).clean, true);
  await fs.writeFile(path.join(root, 'main.cpp'), 'int main() { return 1; }\n');
  const s = await gitStatus(root);
  assert.match(s.status, /main\.cpp/);
  const d = await gitDiff(root, { file: 'main.cpp' });
  assert.match(d.diff, /return 1/);
  assert.equal((await gitDiff(root, { file: 'main.cpp', staged: true })).clean, true);
  git(root, 'add', 'main.cpp');
  assert.match((await gitDiff(root, { file: 'main.cpp', staged: true })).diff, /return 1/);
  await assert.rejects(gitDiff(root, { file: '../outside' }), /PATH_DENIED/);
});
test('reject a Git repository whose root lies outside selected workspace', async t => {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-git-parent-'));
  t.after(async () => fs.rm(parent, { recursive: true, force: true }));
  git(parent, 'init', '-q');
  const inner = path.join(parent, 'workspace');
  await fs.mkdir(inner);
  await assert.rejects(gitStatus(inner), /GIT_REPOSITORY_OUTSIDE_WORKSPACE/);
});

test('an empty selected diff does not imply a repository without untracked files', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-git-empty-diff-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  git(root, 'init', '-q'); git(root, 'config', 'user.name', 'Local Test'); git(root, 'config', 'user.email', 'test@example.invalid');
  await fs.writeFile(path.join(root, 'tracked.txt'), 'baseline\n');
  git(root, 'add', 'tracked.txt'); git(root, 'commit', '-qm', 'baseline');
  await fs.writeFile(path.join(root, 'untracked.txt'), 'new\n');
  assert.equal((await gitStatus(root)).clean, false);
  const result = await gitDiff(root);
  assert.equal(result.diffEmpty, true); assert.equal(result.clean, true);
  assert.equal(result.diff, '');
  await fs.writeFile(path.join(root, 'tracked.txt'), 'changed\n');
  assert.equal((await gitDiff(root)).diffEmpty, false);
});
