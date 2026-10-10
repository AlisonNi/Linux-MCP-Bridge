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
