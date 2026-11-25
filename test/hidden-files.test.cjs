'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const f = require('../src/files.cjs');

async function temp(t) {
  const root = await mkTempDir('.lb-hidden-test-');
  t.after(async () => fs.rm(root, { recursive: true, force: true }));
  return root;
}

test('.git is visible, readable and writable inside a workspace (owner decision 2026-10-08)', async t => {
  const root = await temp(t);
  await fs.mkdir(path.join(root, '.git'));
  await fs.writeFile(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  await fs.writeFile(path.join(root, '.gitignore'), 'build/\n');
  const listing = await f.listDirectory(root, '.git');
  assert.ok(JSON.stringify(listing).includes('HEAD'), 'HEAD is listed');
  const rootListing = await f.listDirectory(root, '.');
  assert.ok(JSON.stringify(rootListing).includes('.gitignore'), '.gitignore is listed');
  const r = await f.readFile(root, '.git/HEAD');
  assert.equal(r.content, 'ref: refs/heads/main\n');
  await f.writeFile(root, '.git/HEAD', 'ref: refs/heads/dev\n', r.version);
  assert.equal(await fs.readFile(path.join(root, '.git', 'HEAD'), 'utf8'), 'ref: refs/heads/dev\n');
  const g = await f.readFile(root, '.gitignore');
  await f.writeFile(root, '.gitignore', 'build/\ndist/\n', g.version);
  assert.equal(await fs.readFile(path.join(root, '.gitignore'), 'utf8'), 'build/\ndist/\n');
});

test('the other protected names stay protected for read and write', async t => {
  const root = await temp(t);
  const names = ['.env', '.env.local', '.ssh/id_x', '.aws/credentials', '.azure/x', '.gnupg/x',
    'credentials', '.git-credentials', 'id_rsa', 'id_ed25519', '.netrc', 'node_modules/x.js', '.venv/x', '__pycache__/x.pyc'];
  for (const rel of names) {
    await assert.rejects(f.readFile(root, rel), /PATH_DENIED/, 'read ' + rel);
    await assert.rejects(f.writeFile(root, rel, 'x', 'new'), /PATH_DENIED/, 'write ' + rel);
  }
});
