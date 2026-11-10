'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), native = require('node:fs');
const { readProcText, CHUNK_BYTES } = require('../src/worker-proc.cjs');
const boot = '/proc/sys/kernel/random/boot_id';
function inject(t, factory) {
  const original = { open: native.open, read: native.read, close: native.close }, handles = new Map(); let next = 1000000;
  native.open = (file, flags, done) => { Promise.resolve().then(() => factory(file, flags)).then(h => { const fd = next++; handles.set(fd, h); done(null, fd); }, done); };
  native.read = (fd, buffer, offset, length, position, done) => {
    Promise.resolve().then(() => handles.get(fd).read(buffer, offset, length, position)).then(r => done(null, r.bytesRead), e => {
      // Native callback errors are truthy; a synchronous falsy throw is tested separately.
      if (e === null) done(Object.assign(new Error('null rejection'), { cause: null })); else done(e);
    });
  };
  native.close = (fd, done) => { Promise.resolve().then(() => handles.get(fd).close()).then(() => { handles.delete(fd); done(null); }, done); };
  t.after(() => { Object.assign(native, original); });
}
function stream(text, { chunk = CHUNK_BYTES, readError, closeError } = {}) {
  const bytes = Buffer.from(text); let offset = 0;
  const calls = { reads: 0, closes: 0, buffers: new Set() };
  return { calls, handle: {
    stat() { throw new Error('UNEXPECTED_STAT'); },
    async read(buffer, start, length, position) {
      calls.reads++; calls.buffers.add(buffer); assert.equal(position, null);
      if (readError) throw readError;
      const n = Math.min(chunk, length, bytes.length - offset);
      bytes.copy(buffer, start, offset, offset + n); offset += n; return { bytesRead: n };
    },
    async close() { calls.closes++; if (closeError) throw closeError; }
  } };
}
test('fresh proc: real kernel boot/stat/status remain compatible with readFile identities', async () => {
  assert.equal(await readProcText(boot), await fs.readFile(boot, 'utf8'));
  const file = '/proc/' + process.pid + '/stat';
  const fields = text => text.slice(text.lastIndexOf(')') + 2).trim().split(/\s+/);
  assert.equal(fields(await readProcText(file))[19], fields(await fs.readFile(file, 'utf8'))[19]);
  const uid = text => text.match(/^Uid:.*$/m)[0];
  const status = '/proc/' + process.pid + '/status';
  assert.equal(uid(await readProcText(status)), uid(await fs.readFile(status, 'utf8')));
  await assert.rejects(readProcText('/proc/2147483647/stat'), { code: 'ENOENT' });
});
test('fresh proc: invalid paths refuse before opening; no arbitrary file interface', async t => {
  inject(t, () => { throw new Error('UNEXPECTED_OPEN'); });
  for (const file of ['/etc/passwd', '/proc/self/stat', '/proc/1/../stat', '/proc/0/stat', '/proc/1/environ', null])
    await assert.rejects(readProcText(file), { code: 'WORKER_PROC_PATH_INVALID' });
});
for (const text of ['', '中文 🛠️', 'x'.repeat(4096), 'a'.repeat(4095) + '中文 🛠️' + 'b'.repeat(131072)])
  test(`fresh proc: ${Buffer.byteLength(text)} bytes read through EOF and UTF-8 chunk boundaries`, async t => {
    const s = stream(text, { chunk: 3 }); inject(t, async () => s.handle);
    assert.equal(await readProcText(boot), text);
    assert.equal(s.calls.closes, 1); assert.ok(s.calls.reads >= 1);
    assert.equal(s.calls.buffers.size, 1); // One per operation, not one per chunk.
  });
test('fresh proc: successive and concurrent observations own fresh handles and buffers', async t => {
  const streams = [];
  inject(t, async (file, flags) => {
    assert.equal(file, boot); assert.equal(flags, 'r');
    const s = stream(String(streams.length)); streams.push(s); return s.handle;
  });
  assert.equal(await readProcText(boot), '0');
  assert.deepEqual(await Promise.all([readProcText(boot), readProcText(boot)]), ['1', '2']);
  assert.equal(new Set(streams.map(s => [...s.calls.buffers][0])).size, 3);
  assert.ok(streams.every(s => s.calls.closes === 1));
});
test('fresh proc: open failure propagates unchanged without attempting another open', async t => {
  const error = Object.assign(new Error('gone'), { code: 'ENOENT' }); let calls = 0;
  inject(t, async () => { calls++; throw error; });
  await assert.rejects(readProcText(boot), e => e === error); assert.equal(calls, 1);
});
test('fresh proc: read error is preserved after closing, with no retry', async t => {
  const error = Object.assign(new Error('read'), { code: 'EIO' }); const s = stream('', { readError: error });
  inject(t, async () => s.handle); await assert.rejects(readProcText(boot), e => e === error);
  assert.equal(s.calls.reads, 1); assert.equal(s.calls.closes, 1);
});
test('fresh proc: close error cannot turn a complete read into success', async t => {
  const error = new Error('close'), s = stream('ok', { closeError: error });
  inject(t, async () => s.handle); await assert.rejects(readProcText(boot), e => e === error);
  assert.equal(s.calls.closes, 1);
});
test('fresh proc: combined errors retain operation priority, both identities and code', async t => {
  const readError = Object.assign(new Error('read'), { code: 'EIO' }), closeError = new Error('close');
  const s = stream('', { readError, closeError }); inject(t, async () => s.handle);
  await assert.rejects(readProcText(boot), e => e instanceof AggregateError && e.code === 'EIO' &&
    e.message === readError.message && e.errors[0] === readError && e.errors[1] === closeError);
});
test('fresh proc: existing aggregate failure is preserved and extended like readFile', async t => {
  const error = new AggregateError([new Error('inner')], 'read'), closeError = new Error('close');
  const s = stream('', { readError: error, closeError }); inject(t, async () => s.handle);
  await assert.rejects(readProcText(boot), e => e === error && e.errors.at(-1) === closeError);
});
test('fresh proc: a read does not settle until close has completed', async t => {
  const s = stream('ok'); let release, settled = false;
  s.handle.close = () => new Promise(resolve => { release = resolve; }); inject(t, async () => s.handle);
  const pending = readProcText(boot).then(v => { settled = true; return v; });
  while (!release) await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false); release(); assert.equal(await pending, 'ok');
});
test('fresh proc: synchronous read failure still closes the owned descriptor', async t => {
  const s = stream(''); inject(t, async () => s.handle);
  const error = new Error('sync read'); native.read = () => { throw error; };
  await assert.rejects(readProcText(boot), e => e === error); assert.equal(s.calls.closes, 1);
});

test('fresh proc: processIdentity retains pid/state/start fields and the historical self input', async () => {
  const { processIdentity } = require('../src/worker-prototype.cjs');
  const before = await processIdentity(), after = await processIdentity('self');
  assert.equal(before.pid, process.pid); assert.equal(after.pid, 'self');
  assert.equal(before.startTime, after.startTime); assert.equal(before.bootId, after.bootId);
  assert.match(before.state, /^[A-Z]$/);
});
test('proc profile CLI accepts help and rejects arbitrary options without running a comparison', async () => {
  const { promisify } = require('node:util'), execute = promisify(require('node:child_process').execFile);
  const script = require.resolve('../scripts/proc-read-profile.cjs');
  assert.match((await execute(process.execPath, [script, '--help'])).stdout, /Usage:/);
  await assert.rejects(execute(process.execPath, [script, '--pid', 'SECRET_INPUT']), e =>
    e.code === 2 && !e.stdout && e.stderr.includes('Usage:') && !e.stderr.includes('SECRET_INPUT'));
});
