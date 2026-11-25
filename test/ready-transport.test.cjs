'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { buildReadyTransport, loadReadyTransport, verifyReadyTransportArtifacts } = require('../src/ready-transport.cjs');
let base, built;
test.before(async () => {
  base = await mkTempDir('.lb-ready-');
  built = path.join(base, 'build'); await fs.mkdir(built, { mode: 0o700 });
  assert.equal((await buildReadyTransport({ directory: built })).serviceActivated, false);
});
test.after(async () => { await fs.rm(base, { recursive: true, force: true }); });
async function receiver(t, name, hold = false) {
  const child = spawn('/usr/bin/python3', [path.join(__dirname, 'fixtures/ready-receiver.py'), name, ...(hold ? [hold === true ? 'hold' : hold] : [])], { stdio: ['pipe', 'pipe', 'pipe'] });
  const exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal }))), lines = [], waiting = [];
  child.stderr.resume(); let data = '';
  child.stdout.on('data', chunk => {
    data += chunk;
    while (data.includes('\n')) { const i = data.indexOf('\n'), value = JSON.parse(data.slice(0, i)); data = data.slice(i + 1); if (waiting.length) waiting.shift()(value); else lines.push(value); }
  });
  const line = async () => {
    let timer;
    try { return await Promise.race([lines.length ? lines.shift() : new Promise(resolve => waiting.push(resolve)), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('RECEIVER_TIMEOUT')), 6000); })]); }
    finally { clearTimeout(timer); }
  };
  t.after(async () => { child.stdin.end(); if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM'); await exited; if (!name.startsWith('@')) await fs.unlink(name).catch(e => { if (e.code !== 'ENOENT') throw e; }); });
  assert.equal((await line()).listening, true); return { child, line, exited };
}
for (const abstract of [false, true]) test(`native READY: ${abstract ? 'abstract' : 'filesystem'} receiver observes the original Node PID/UID and fixed payload`, async t => {
  const name = abstract ? '@lb-ready-' + crypto.randomUUID() : path.join(base, 'notify.sock'), r = await receiver(t, name);
  const transport = await loadReadyTransport({ directory: built, socketPath: name });
  assert.equal(transport.automaticNotify, false);
  const result = await transport.sendReady();
  assert.equal(result.sent, true); assert.equal(result.bytes, 7); assert.equal(result.readyObserved, false); assert.equal(result.deploymentReady, false);
  const message = await r.line(); assert.equal(message.message, 'READY=1'); assert.equal(message.flags, 0);
  assert.deepEqual(message.credentials, [[process.pid, process.getuid(), process.getgid()]]);
  assert.equal((await r.exited).code, 0); await assert.rejects(transport.sendReady(), { code: 'READY_ALREADY_USED' });
});
test('native READY: abort is a consumed refusal and sends nothing to the test receiver', async t => {
  const name = path.join(base, 'abort.sock'), r = await receiver(t, name, 'quiet');
  const transport = await loadReadyTransport({ directory: built, socketPath: name }), abort = new AbortController(); abort.abort();
  await assert.rejects(transport.sendReady({ signal: abort.signal }), { code: 'READY_ABORTED' });
  await assert.rejects(transport.sendReady(), { code: 'READY_ALREADY_USED' });
  r.child.stdin.write('check\n'); assert.equal((await r.line()).empty, true); assert.equal((await r.exited).code, 0);
});
test('native READY: missing receivers refuse without leaking descriptors or automatically retrying', async () => {
  const before = (await fs.readdir('/proc/self/fd')).length;
  for (let i = 0; i < 20; i++) {
    const transport = await loadReadyTransport({ directory: built, socketPath: path.join(base, 'missing.sock') });
    await assert.rejects(transport.sendReady(), { code: 'READY_SEND_UNVERIFIED' });
    await assert.rejects(transport.sendReady(), { code: 'READY_ALREADY_USED' });
  }
  assert.ok((await fs.readdir('/proc/self/fd')).length <= before + 1);
});
test('native READY: a full test datagram queue refuses promptly rather than blocking Node or retrying', async t => {
  const name = path.join(base, 'full.sock'); await receiver(t, name, true);
  const addon = require(path.join(built, 'ready-transport.node'));
  const queue = Number((await fs.readFile('/proc/sys/net/unix/max_dgram_qlen', 'utf8')).trim());
  assert.ok(Number.isInteger(queue) && queue > 0 && queue <= 4096, 'queue test has a bounded local-resource envelope');
  let blocked = false; const start = performance.now();
  for (let i = 0; i < queue + 2; i++) {
    try { addon.sendReady(name); } catch (e) { assert.equal(e.code, 'READY_WOULD_BLOCK'); blocked = true; break; }
  }
  assert.equal(blocked, true); assert.ok(performance.now() - start < 1000);
});
for (const value of [null, '', 'relative', '@', '/tmp/a\0b', '/tmp/a\nb', '/' + 'x'.repeat(107), '@' + 'x'.repeat(108), '/tmp/../tmp/n']) {
  test('native READY: malformed/oversized target rejected before native loading ' + JSON.stringify(value), async () => {
    await assert.rejects(loadReadyTransport({ directory: built, socketPath: value }), { code: 'READY_TARGET_INVALID' });
  });
}
test('native READY: native ABI validates arguments independently of the JavaScript wrapper', () => {
  const addon = require(path.join(built, 'ready-transport.node'));
  for (const args of [[], [null], ['abc'], ['@'], ['/tmp/a\0b'], ['/' + 'x'.repeat(107)], ['@' + 'x'.repeat(108)], ['@one', 'EXTRA'], ['/tmp/a\nb']])
    assert.throws(() => addon.sendReady(...args), { code: 'READY_TARGET_INVALID' });
});
test('native READY: existing build outputs are preserved and unsafe artifact modes/links/tampering refuse loading', async t => {
  await assert.rejects(buildReadyTransport({ directory: built }), { code: 'READY_BUILD_DIRECTORY_OCCUPIED' });
  const directory = path.join(base, 'bad'); await fs.mkdir(directory, { mode: 0o700 });
  for (const n of ['ready-transport.node', 'ready-transport-build.json']) await fs.copyFile(path.join(built, n), path.join(directory, n));
  const file = path.join(directory, 'ready-transport.node'), options = { directory, socketPath: '@not-used-' + crypto.randomUUID() };
  await fs.chmod(file, 0o644); await assert.rejects(loadReadyTransport(options), { code: 'READY_ARTIFACT_UNVERIFIED' });
  await fs.chmod(file, 0o600); await fs.link(file, file + '.hard'); await assert.rejects(loadReadyTransport(options), { code: 'READY_ARTIFACT_UNVERIFIED' }); await fs.unlink(file + '.hard');
  await fs.appendFile(file, 'changed'); await assert.rejects(loadReadyTransport(options), { code: 'READY_ARTIFACT_UNVERIFIED' });
  await fs.unlink(file); await fs.symlink(path.join(built, 'ready-transport.node'), file); await assert.rejects(loadReadyTransport(options));
  await fs.chmod(directory, 0o755); await assert.rejects(loadReadyTransport(options), { code: 'READY_DIRECTORY_INVALID' });
});

for (const kind of ['filesystem-max', 'abstract-max', 'unicode']) test('native READY: valid UTF-8 and exact address boundary ' + kind, async t => {
  const name = kind === 'filesystem-max' ? path.join(base, 'x'.repeat(107 - Buffer.byteLength(base) - 1)) :
    kind === 'abstract-max' ? '@' + crypto.randomUUID() + 'x'.repeat(107 - 36) : path.join(base, '中文🛠️.sock');
  const r = await receiver(t, name), transport = await loadReadyTransport({ directory: built, socketPath: name });
  assert.equal((await transport.sendReady()).sent, true);
  assert.equal((await r.line()).credentials[0][0], process.pid);
});
test('native READY: wrong ABI/architecture or corrupted receipt is not a load permit', async () => {
  const directory = path.join(base, 'receipt'); await fs.mkdir(directory, { mode: 0o700 });
  for (const n of ['ready-transport.node', 'ready-transport-build.json']) await fs.copyFile(path.join(built, n), path.join(directory, n));
  const file = path.join(directory, 'ready-transport-build.json'), original = JSON.parse(await fs.readFile(file, 'utf8'));
  for (const patch of [{ napi: 999 }, { arch: 'other' }, { sourceHash: '0'.repeat(64) }, { extra: 'not-allowed' }]) {
    await fs.writeFile(file, JSON.stringify({ ...original, ...patch }));
    await assert.rejects(loadReadyTransport({ directory, socketPath: '@not-used' }), { code: 'READY_ARTIFACT_UNVERIFIED' });
  }
  await fs.writeFile(file, 'null'); await assert.rejects(loadReadyTransport({ directory, socketPath: '@not-used' }), { code: 'READY_ARTIFACT_UNVERIFIED' });
});
test('native READY: owner artifact preflight validates a real build before any manifest is written', async () => {
  const ok = await verifyReadyTransportArtifacts(built);
  assert.equal(ok.receipt.version, 1); assert.equal(ok.directory, built);
  const registryDir = path.join(base, 'owner-registry'); await fs.mkdir(registryDir, { mode: 0o700 });
  const { issueNativeProduct } = require('../src/worker-native-product-scope.cjs');
  await assert.rejects(issueNativeProduct({ directory: registryDir, check: async () => {}, read: async () => null },
    path.join(base, 'missing-transport'), 'a'.repeat(64)));
  assert.deepEqual(await fs.readdir(registryDir), []);
});
test('native READY: a tampered binary digest fails both owner preflight and guard load', async () => {
  const directory = path.join(base, 'tampered-digest'); await fs.mkdir(directory, { mode: 0o700 });
  for (const n of ['ready-transport.node', 'ready-transport-build.json']) await fs.copyFile(path.join(built, n), path.join(directory, n));
  const file = path.join(directory, 'ready-transport-build.json'), receipt = JSON.parse(await fs.readFile(file, 'utf8'));
  await fs.writeFile(file, JSON.stringify({ ...receipt, binaryHash: '0'.repeat(64) }), { mode: 0o600 });
  for (const fn of [() => verifyReadyTransportArtifacts(directory),
    () => loadReadyTransport({ directory, socketPath: '@not-used-' + crypto.randomUUID() })])
    await assert.rejects(fn(), { code: 'READY_ARTIFACT_UNVERIFIED' });
});
