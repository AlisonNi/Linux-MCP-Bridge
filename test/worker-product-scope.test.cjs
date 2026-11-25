'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto');
const { readPrivate, writePrivate, MISSING, operationBudget } = require('../src/worker-product-scope.cjs');
const { productRpc, socketIdentity } = require('../src/worker-product-wire.cjs');
async function directory(t) {
  const dir = await mkTempDir('.lb-product-'); await fs.chmod(dir, 0o700);
  t.after(() => fs.rm(dir, { recursive: true, force: true })); return dir;
}
test('product private evidence distinguishes absence from JSON null and rejects links, unsafe modes and excessive data', async t => {
  const dir = await directory(t), file = path.join(dir, 'state.json');
  assert.equal(await readPrivate(dir, 'state.json', { optional: true }), MISSING);
  await writePrivate(dir, 'state.json', null, { once: true });
  assert.equal(await readPrivate(dir, 'state.json', { optional: true }), null);
  await assert.rejects(writePrivate(dir, 'state.json', {}, { once: true }), { code: 'EEXIST' });
  await fs.link(file, path.join(dir, 'hard.json')); await assert.rejects(readPrivate(dir, 'state.json'));
  await fs.unlink(path.join(dir, 'hard.json'));
  await fs.symlink('state.json', path.join(dir, 'link.json')); await assert.rejects(readPrivate(dir, 'link.json'));
  await fs.chmod(file, 0o644); await assert.rejects(readPrivate(dir, 'state.json'));
  await fs.chmod(file, 0o600); await fs.writeFile(file, ' '.repeat(4097)); await assert.rejects(readPrivate(dir, 'state.json'));
});
test('product RPC bounds request/response size, timeout and exact Unix socket identity without replay', async t => {
  const dir = await directory(t), socket = path.join(dir, 'p.sock'), secret = crypto.randomBytes(32).toString('hex'); let calls = 0;
  const server = http.createServer((req, res) => {
    calls++; req.resume();
    if (req.headers.authorization !== 'Bearer ' + secret) return res.writeHead(404).end('{}');
    if (calls === 1) return res.end(JSON.stringify({ ok: true }));
    if (calls === 2) return res.end('x'.repeat(4097));
    // Third request deliberately has no ACK, and must time out once.
  });
  await new Promise(resolve => server.listen(socket, resolve)); await fs.chmod(socket, 0o600);
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const identity = await socketIdentity(socket);
  assert.deepEqual(await productRpc(socket, secret, {}, identity), { ok: true });
  await assert.rejects(productRpc(socket, secret, { text: 'x'.repeat(4097) }, identity)); assert.equal(calls, 1);
  await assert.rejects(productRpc(socket, secret, {}, { ...identity, ino: '0' })); assert.equal(calls, 1);
  await assert.rejects(productRpc(socket, secret, {}, identity));
  const start = Date.now(); await assert.rejects(productRpc(socket, secret, {}, identity));
  assert.ok(Date.now() - start >= 900); assert.ok(Date.now() - start < 2000); assert.equal(calls, 3);
});

test('product operation budget accepts fractional remainders without rounding up or extending expiry', () => {
  const left = operationBudget(50.75, Date.now() + 1000);
  assert.ok(left() > 0); assert.ok(left() <= 50);
  assert.throws(() => operationBudget(1.5, Date.now() - 1)());
  assert.throws(() => operationBudget(Infinity, Date.now() + 1000));
});

test('product operation budget shares the original cutoff across preflight, work and final verification', t => {
  let wall = Date.now(); const origin = wall;
  t.mock.method(Date, 'now', () => wall);
  const left = operationBudget(10000, origin + 20000);
  wall += 9900; assert.ok(left() <= 100);
  wall += 100; assert.throws(left, /WORKER_PRODUCT_UNVERIFIED/);
  wall = origin; const originalCutoff = operationBudget(10000, origin + 50);
  wall += 50; assert.throws(originalCutoff, /WORKER_PRODUCT_UNVERIFIED/);
});
