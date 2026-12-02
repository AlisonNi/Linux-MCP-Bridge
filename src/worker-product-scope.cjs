'use strict';
// Product-only scope; never changes the existing registration/lease reader rules.
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { constants } = require('node:fs');
const { isDeepStrictEqual: same } = require('node:util');
const { z } = require('zod');
const { readProcText } = require('./worker-proc.cjs');
const { processIdentity, loadPrototype } = require('./worker-prototype.cjs');
const { authorizationFingerprint } = require('./worker-guard.cjs');
const { nativeLaunchBudget } = require('./worker-submission.cjs');
const { sampleClock } = require('./worker-activation.cjs');
const OFFER = 'product-offer-v1.json', STATE = 'product-state-v1.json', SOCKET = 'product-controller-v1.sock';
const PINNED = ['launch-owner.json', 'launch-status.json', 'bootstrap-issued.json', 'bootstrap-complete.json',
  'native-registration-request.json', 'native-registration-commit.json', 'native-controller-request.json', 'native-guard-request.json'];
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const secretHash = value => crypto.createHash('sha256').update(value).digest('hex');
const key = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
const fail = () => { throw new Error('WORKER_PRODUCT_UNVERIFIED'); };
const uuid = z.string().uuid(), digest = z.string().regex(/^[a-f0-9]{64}$/);
const identity = z.object({ pid: z.number().int().positive(), bootId: uuid, startTime: z.string().regex(/^\d+$/) }).strict();
const offerSchema = z.object({ version: z.literal(1), sessionId: uuid, executionId: uuid, contextHash: digest, pinHash: digest,
  ledgerHash: digest, terminalHash: digest, secretHash: digest, childSecretHash: digest, deadline: z.string().datetime(), owner: identity,
  roles: z.object({ controller: identity, guard: identity, worker: identity }).strict(),
  directory: z.object({ dev: z.string(), ino: z.string() }).strict(),
  requestedPort: z.number().int().min(1).max(65535).optional() }).strict();
// Millisecond remainders can be fractional; round DOWN before integer nanoseconds.
function operationBudget(ms, cutoff) {
  if (!Number.isFinite(ms) || ms <= 0 || !Number.isFinite(cutoff)) fail();
  const start = Date.now(), end = Math.min(start + Math.floor(ms), cutoff);
  const mono = process.hrtime.bigint() + BigInt(Math.max(0, Math.floor(end - start))) * 1000000n;
  return () => {
    const now = Date.now(), left = Math.min(end - now, Number(mono - process.hrtime.bigint()) / 1e6);
    if (now < start || left <= 0) fail(); return left;
  };
}
const MISSING = Symbol('missing');
async function readPrivate(directory, name, { optional = false, limit = 4096 } = {}) {
  let handle;
  try {
    handle = await fs.open(path.join(directory, name), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const st = await handle.stat();
    const valid = s => s.isFile() && s.uid === process.getuid() && (s.mode & 0o777) === 0o600 && s.nlink === 1 && s.size <= limit;
    if (!valid(st)) fail();
    const buffer = Buffer.alloc(limit + 1); let length = 0;
    while (length < buffer.length) { const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null); if (!bytesRead) break; length += bytesRead; }
    const after = await handle.stat(), named = await fs.lstat(path.join(directory, name));
    if (length > limit || !valid(after) || !valid(named) || st.dev !== after.dev || st.ino !== after.ino ||
        after.dev !== named.dev || after.ino !== named.ino || st.size !== after.size || st.mtimeMs !== after.mtimeMs || st.ctimeMs !== after.ctimeMs) fail();
    return JSON.parse(buffer.subarray(0, length).toString('utf8'));
  } catch (e) { if (optional && !handle && e.code === 'ENOENT') return MISSING; throw e; }
  finally { await handle?.close(); }
}
async function writePrivate(directory, name, value, { once = false } = {}) {
  const text = JSON.stringify(value); if (Buffer.byteLength(text) > 4096) fail();
  if (once) {
    const h = await fs.open(path.join(directory, name), 'wx', 0o600);
    try { await h.writeFile(text); await h.sync(); } finally { await h.close(); }
  } else {
    await readPrivate(directory, name); // Never replace an unknown/unsafe artifact.
    const temporary = name + '.' + crypto.randomUUID(); let h;
    try { h = await fs.open(path.join(directory, temporary), 'wx', 0o600); await h.writeFile(text); await h.sync(); await h.close(); h = null;
      await fs.rename(path.join(directory, temporary), path.join(directory, name)); }
    finally { await h?.close(); await fs.unlink(path.join(directory, temporary)).catch(e => { if (e.code !== 'ENOENT') throw e; }); }
  }
  const d = await fs.open(directory, 'r'); try { await d.sync(); } finally { await d.close(); }
}
async function live(expected) {
  const p = await processIdentity(expected.pid);
  const status = await readProcText('/proc/' + expected.pid + '/status');
  const uids = status.match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
  if (!same(key(p), expected) || ['Z', 'X'].includes(p.state) || !uids || uids.slice(1).some(n => Number(n) !== process.getuid())) fail();
  return p;
}
async function gone(expected) {
  try { const p = await processIdentity(expected.pid); if (!same(key(p), expected)) fail(); return false; }
  catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return true; throw e; }
}
async function pinned(directory) {
  const names = [...PINNED]; if (await readPrivate(directory, 'native-product-v1.json', { optional: true }) !== MISSING) names.push('native-product-v1.json');
  return hash(Object.fromEntries(await Promise.all(names.map(async n => [n, hash(await readPrivate(directory, n, { limit: 65536 }))]))));
}
function createProductScope(registry, offer, actor) {
  if (!offerSchema.safeParse(offer).success || !['owner', 'controller', 'child'].includes(actor)) fail();
  let last = sampleClock();
  return async () => {
    await registry.check(); const d = await fs.lstat(registry.directory), c = registry.context;
    if (!d.isDirectory() || d.isSymbolicLink() || d.uid !== process.getuid() || (d.mode & 0o777) !== 0o700 ||
        String(d.dev) !== offer.directory.dev || String(d.ino) !== offer.directory.ino || await fs.realpath(registry.directory) !== registry.directory || hash(c) !== offer.contextHash || c.deadline !== offer.deadline) fail();
    const own = key(await processIdentity());
    if (actor === 'owner' && !same(own, offer.owner) || actor === 'controller' && !same(own, offer.roles.controller) ||
        actor === 'child' && !same(key(await processIdentity(process.ppid)), offer.roles.controller)) fail();
    await Promise.all([offer.owner, ...Object.values(offer.roles)].map(live));
    const config = await loadPrototype(path.join(registry.directory, 'prototype.json')), root = await fs.lstat(c.workspace.root);
    if (authorizationFingerprint(config.workspace, config.deadline) !== c.authorizationHash || config.deadline !== Date.parse(c.deadline) ||
        !config.workspace.enabled || !config.workspace.commands || config.workspace.shell || config.workspace.desktop ||
        !root.isDirectory() || root.isSymbolicLink() || String(root.dev) !== c.workspace.dev || String(root.ino) !== c.workspace.ino ||
        await fs.realpath(c.workspace.root) !== c.workspace.root || await pinned(registry.directory) !== offer.pinHash ||
        hash(await registry.inspect()) !== offer.ledgerHash || await readPrivate(registry.directory, 'lease.json', { optional: true }) !== MISSING ||
        hash(await readPrivate(registry.directory, 'terminal-offer-v1.json')) !== offer.terminalHash ||
        !same(await readPrivate(registry.directory, OFFER), offer)) fail();
    const owner = await readPrivate(registry.directory, 'launch-owner.json', { limit: 65536 }), now = sampleClock();
    if (now.wallMs < last.wallMs || BigInt(now.monotonicUs) < BigInt(last.monotonicUs)) fail();
    nativeLaunchBudget(owner.clockAnchor, c, now); last = now; return config;
  };
}
module.exports = { OFFER, STATE, SOCKET, MISSING, operationBudget, key, hash, secretHash, offerSchema, readPrivate, writePrivate, live, gone, pinned, createProductScope };
