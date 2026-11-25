'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { createControlRefusalReporter, parseControlRefusal } = require('../src/worker-control-diagnostics.cjs');
async function fixture(t) {
  const base = await mkTempDir('.lb-diag2-check-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'p'), directory = path.join(base, 's');
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(directory, { mode: 0o700 });
  const st = await fs.stat(root), context = { bootId: (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim(),
    workerRuntimeInstanceId: crypto.randomUUID(), workspace: { id: 'diag2-local', root, dev: String(st.dev), ino: String(st.ino) },
    deadline: new Date(Date.now() + 30000).toISOString(), authorizationHash: 'a'.repeat(64) };
  return { directory, registry: await openInstanceRegistry({ directory, context }) };
}
function verify(error, kind, check) {
  assert.equal(error.code, 'WORKER_V2_PRIVATE_STATE_INVALID'); assert.equal(error.message, 'WORKER_V2_PRIVATE_STATE_INVALID');
  assert.deepEqual(error.privateState, { kind, check }); assert.equal(error.cause, undefined);
  let line; createControlRefusalReporter('guard', value => { line = value; }).report('poll', 'paused', error);
  assert.equal(parseControlRefusal(line.trim()).reason, 'PRIVATE_' + kind + '_' + check);
  assert.ok(!line.includes('secret')); assert.ok(!line.includes('/tmp/')); assert.ok(!line.includes('WORKER_V2'));
  return true;
}
for (const [name, kind] of [['ledger.json', 'LEDGER'], ['launch-status.json', 'LAUNCH_STATE']]) test(`DIAG2: identical atomic replacement of ${kind} remains refused as a links failure`, async t => {
  const f = await fixture(t), file = path.join(f.directory, name);
  if (name !== 'ledger.json') await fs.writeFile(file, '{"phase":"starting"}', { mode: 0o600 });
  const before = await fs.readFile(file), original = fs.open; let opens = 0;
  fs.open = async function(current, ...args) {
    const h = await original(current, ...args);
    try { if (current === file) { opens++; await fs.writeFile(file + '.next', before, { mode: 0o600 }); await fs.rename(file + '.next', file); } }
    catch (e) { await h.close(); throw e; } return h;
  };
  try { await assert.rejects(f.registry.read(name), e => verify(e, kind, 'LINKS')); assert.equal(opens, 1); }
  finally { fs.open = original; }
  assert.deepEqual(await fs.readFile(file), before); assert.ok(await f.registry.read(name));
});
for (const [kind, check] of [['mode', 'ATTRIBUTES'], ['hardlink', 'LINKS'], ['directory', 'TYPE'], ['size', 'SIZE'], ['json', 'JSON'], ['symlink', 'OPEN']]) test(`DIAG2: ${kind} has a fixed check without changing the refusal`, async t => {
  const f = await fixture(t), file = path.join(f.directory, 'launch-owner.json');
  if (kind === 'directory') await fs.mkdir(file, { mode: 0o700 });
  else {
    await fs.writeFile(file, kind === 'size' ? ' '.repeat(65537) : kind === 'json' ? '{"secret-token":' : '{}', { mode: 0o600 });
    if (kind === 'mode') await fs.chmod(file, 0o644);
    if (kind === 'hardlink') await fs.link(file, file + '.link');
    if (kind === 'symlink') { await fs.rename(file, file + '.target'); await fs.symlink(file + '.target', file); }
  }
  await assert.rejects(f.registry.read('launch-owner.json'), e => verify(e, 'OWNER', check));
});
test('DIAG2: unknown file names and malformed private content are never copied into diagnostics', async t => {
  const f = await fixture(t), name = 'secret-token.json'; await fs.writeFile(path.join(f.directory, name), '{"secret-token":', { mode: 0o600 });
  await assert.rejects(f.registry.read(name), e => verify(e, 'OTHER', 'JSON'));
});
test('DIAG2: successful JSON, missing files and read-time ENOENT retain original results', async t => {
  const f = await fixture(t); assert.equal(await f.registry.read('missing.json'), null);
  assert.equal((await f.registry.inspect()).version, 2);
  const file = path.join(f.directory, 'prototype.json'); await fs.writeFile(file, '{"ok":true}', { mode: 0o600 });
  assert.deepEqual(await f.registry.read('prototype.json'), { ok: true });
  const original = fs.open;
  fs.open = async function(current, ...args) { const h = await original(current, ...args); if (current === file) h.read = async () => { throw Object.assign(new Error('secret-token'), { code: 'ENOENT' }); }; return h; };
  try { assert.equal(await f.registry.read('prototype.json'), null); } finally { fs.open = original; }
});
test('DIAG2: actual read failure is generic and classified without retaining its private exception', async t => {
  const f = await fixture(t), file = path.join(f.directory, 'ledger.json'), original = fs.open;
  fs.open = async function(current, ...args) { const h = await original(current, ...args); if (current === file) h.read = async () => { throw Object.assign(new Error('secret-token /private/project'), { code: 'EIO' }); }; return h; };
  try { await assert.rejects(f.registry.read('ledger.json'), e => verify(e, 'LEDGER', 'READ')); } finally { fs.open = original; }
});
test('DIAG2: legacy and hostile diagnostic metadata retain safe fallback and the v1 record schema', () => {
  for (const privateState of [undefined, { kind: 'secret-token', check: 'LINKS' }, { kind: 'LEDGER', check: 'secret-token' }, { get kind() { throw new Error('secret-token'); } }]) {
    let line; createControlRefusalReporter('controller', value => { line = value; }).report('poll', 'paused', { code: 'WORKER_V2_PRIVATE_STATE_INVALID', privateState });
    assert.equal(parseControlRefusal(line.trim()).reason, 'PRIVATE_STATE'); assert.ok(!line.includes('secret-token'));
  }
});

test('DIAG2: changing getters are sampled once before whitelisting and cannot inject private values', () => {
  let kindReads = 0, checkReads = 0, line;
  const privateState = { get kind() { return ++kindReads === 1 ? 'LEDGER' : 'secret-token'; },
    get check() { return ++checkReads === 1 ? 'LINKS' : 'secret-token'; } };
  createControlRefusalReporter('guard', value => { line = value; }).report('poll', 'paused', { code: 'WORKER_V2_PRIVATE_STATE_INVALID', privateState });
  assert.ok(!line.includes('secret-token'));
  assert.equal(parseControlRefusal(line.trim())?.reason, 'PRIVATE_LEDGER_LINKS');
  assert.equal(kindReads, 1); assert.equal(checkReads, 1);
  let codeReads = 0;
  const error = { get code() { return ++codeReads === 1 ? 'WORKER_V2_PRIVATE_STATE_INVALID' : 'secret-token'; }, privateState: { kind: 'CONFIG', check: 'JSON' } };
  createControlRefusalReporter('controller', value => { line = value; }).report('poll', 'paused', error);
  assert.equal(codeReads, 1); assert.equal(parseControlRefusal(line.trim())?.reason, 'PRIVATE_CONFIG_JSON');
});
