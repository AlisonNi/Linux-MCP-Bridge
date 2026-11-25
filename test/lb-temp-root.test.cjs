'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { mkTempDir, ensureTempRoot, DEFAULT_ROOT, MANAGED_PREFIXES } = require('../scripts/lb-temp-root.cjs');
const { isManaged } = require('../scripts/lb-temp-cleanup.cjs');

test('only registered prefixes may create fixtures and every created fixture is discoverable by cleanup', async t => {
  for (const prefix of ['.lb-unregistered-review-prefix-', 'lb-evidence-', '../escape-'])
    await assert.rejects(mkTempDir(prefix), /TEST_TEMP_PREFIX_INVALID/);
  const base = await mkTempDir('.lb-evidence-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  assert.equal(path.dirname(base), DEFAULT_ROOT);
  assert.equal((await fs.stat(DEFAULT_ROOT)).mode & 0o777, 0o700);
  assert.equal(isManaged(path.basename(base)), true);
  assert.ok(MANAGED_PREFIXES.includes('.lb-evidence-'));
});

test('environment overrides cannot redirect fixtures or pruning away from the unique root', async () => {
  const script = path.resolve(__dirname, '../scripts/lb-temp-root.cjs');
  await assert.rejects(promisify(execFile)(process.execPath,
    ['-e', 'require(process.argv[1]).tempRoot()', script],
    { env: { ...process.env, LOCALBRIDGE_TEST_TEMP_ROOT: path.join(os.homedir(), 'unapproved-fixtures') } }),
  error => /TEST_TEMP_ROOT_OVERRIDE_REFUSED/.test(error.stderr));
});

test('unsafe ancestors are rejected before creating a child directory', async t => {
  const calls = [];
  t.mock.method(fs, 'mkdir', async file => { calls.push(file); });
  t.mock.method(fs, 'lstat', async file => ({
    isSymbolicLink: () => file === path.join(os.homedir(), '.local'),
    isDirectory: () => true, uid: process.getuid(), mode: 0o40700
  }));
  await assert.rejects(ensureTempRoot(), /TEST_TEMP_SYMLINK/);
  assert.deepEqual(calls, []);
});

test('only documented prefixes can select the sandbox or credential-state exception', async t => {
  const { STATE_ROOT } = require('../scripts/lb-temp-root.cjs');
  await assert.rejects(mkTempDir('.lb-evidence-', { location: 'system-tmp' }), /LOCATION_REFUSED/);
  await assert.rejects(mkTempDir('.lb-evidence-', { location: 'credential-state' }), /LOCATION_REFUSED/);
  await assert.rejects(mkTempDir('.lb-state-fixture-'), /LOCATION_REFUSED/);
  await assert.rejects(mkTempDir('.lb-evidence-', { location: '__proto__' }), /LOCATION_REFUSED/);
  // LB_TEMP_EXCEPTION: credential/socket fixtures must remain in the masked state root.
  const base = await mkTempDir('.lb-state-fixture-', { location: 'credential-state' });
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  assert.equal(path.dirname(base), STATE_ROOT);
  assert.equal((await fs.stat(base)).mode & 0o777, 0o700);
});

test('repository scratch creation stays centralized and literal prefixes are registered', async () => {
  const { MANAGED_PREFIXES } = require('../scripts/lb-temp-root.cjs');
  const root = path.resolve(__dirname, '..');
  const direct = /\bfs\.mkdtemp(?:Sync)?\s*\(/g;
  const literalPrefix = /\bmkTempDir\('([^']+)'/g;
  const runtime = new Set(['scripts/coding-control.cjs', 'scripts/coding-trial.cjs']);
  async function visit(relative) {
    for (const entry of await fs.readdir(path.join(root, relative), { withFileTypes: true })) {
      const name = relative + '/' + entry.name;
      if (entry.isDirectory()) { await visit(name); continue; }
      if (!entry.name.endsWith('.cjs')) continue;
      const source = await fs.readFile(path.join(root, name), 'utf8');
      const calls = [...source.matchAll(direct)];
      if (name === 'scripts/lb-temp-root.cjs') assert.equal(calls.length, 1);
      else if (name === 'src/ready-transport.cjs') {
        // Artifact publication staging must stay beside its final owner-selected build output.
        assert.equal(calls.length, 1);
        assert.match(source, /fs\.mkdtemp\(path\.join\(directory, '\.build-'\)\)/);
        assert.match(source, /fs\.rm\(build, \{ recursive: true, force: true \}\)/);
      } else if (runtime.has(name)) {
        assert.equal(calls.length, 1);
        assert.match(source, /LB_TEMP_RUNTIME_STATE/);
        assert.match(source, /fs\.mkdtemp\(path\.join\(stateParent, '(?:control|window)-'\)\)/);
      } else assert.equal(calls.length, 0, name + ': bypasses the managed temp helper');
      for (const match of source.matchAll(literalPrefix))
        assert.ok(MANAGED_PREFIXES.includes(match[1]), name + ': unregistered prefix ' + match[1]);
    }
  }
  await visit('scripts'); await visit('test'); await visit('src');
});

test('owner-reported fixture cleanup accepts only its private fixed-root startup directory', async t => {
  const { reportedFixtureBase } = require('./fixtures/worker-native-startup-fixture.cjs');
  const base = await mkTempDir('.lb-ns-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  assert.equal(await reportedFixtureBase(path.join(base, 's')), base);
  await assert.rejects(reportedFixtureBase(path.join(base, 'other')), /FIXTURE_PATH_REFUSED/);
  await assert.rejects(reportedFixtureBase('/tmp/.lb-native-startup-example/s'), /FIXTURE_PATH_REFUSED/);
  await fs.chmod(base, 0o750);
  await assert.rejects(reportedFixtureBase(path.join(base, 's')), /FIXTURE_PATH_REFUSED/);
});
