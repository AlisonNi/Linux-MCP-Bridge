'use strict';
// Explicit E1 local prototype: received is NOT executed, READY, admission or cleanup.
const fs = require('node:fs/promises');
const { constants, openSync, closeSync, fstatSync } = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { z } = require('zod');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry } = require('./worker-instances.cjs');
const { readRegisteredEventScope } = require('./worker-event-scope.cjs');
const { createEventReadinessReview } = require('./worker-event-readiness.cjs');
const { nativeLaunchBudget } = require('./worker-submission.cjs');
const { sampleClock } = require('./worker-activation.cjs');
const { processIdentity } = require('./worker-prototype.cjs');
const proc = require('./worker-proc.cjs');
const OFFER = 'event-channel-v1.json', RECEIPT = 'event-received-v1.json', SOCKET = 'owner-event-v1.sock', LIMIT = 4096;
const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const key = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
const identity = s => ({ dev: String(s.dev), ino: String(s.ino) });
const fail = suffix => { throw Object.assign(new Error('WORKER_EVENT_' + suffix), { code: 'WORKER_EVENT_' + suffix }); };
const flags = Object.freeze({ executed: false, ready: false, admitted: false, deploymentReady: false });
const uuid = z.string().uuid(), digest = z.string().regex(/^[a-f0-9]{64}$/);
const eventSchema = z.object({ eventId: uuid, bindingHash: digest, registrationId: uuid,
  reason: z.enum(['stop', 'panic', 'expired', 'revoked', 'controller-exit']) }).strict();
const offerSchema = z.object({ version: z.literal(1), channelId: uuid, scopeHash: digest, capability: digest }).strict();
const requestSchema = z.object({ version: z.literal(1), channelId: uuid, scopeHash: digest, event: eventSchema }).strict();
const receiptSchema = requestSchema.extend({ received: z.literal(true), executed: z.literal(false), ready: z.literal(false),
  admitted: z.literal(false), deploymentReady: z.literal(false) }).strict();
function parse(schema, value) { const p = schema.safeParse(value); if (!p.success) fail('INPUT_INVALID'); return p.data; }
function encode(value) { let s; try { s = JSON.stringify(value); } catch { fail('INPUT_INVALID'); }
  if (typeof s !== 'string' || Buffer.byteLength(s) > LIMIT) fail('INPUT_INVALID'); return s; }
async function socketStat(file) {
  const s = await fs.lstat(file);
  if (!s.isSocket() || s.uid !== process.getuid() || s.nlink !== 1 || (s.mode & 0o777) !== 0o600) fail('SOCKET_UNVERIFIED');
  return identity(s);
}
async function readFile(registry, name, missing = false) {
  await registry.check(); const file = path.join(registry.directory, name); let h;
  try {
    h = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const before = await h.stat();
    const valid = s => s.isFile() && s.uid === process.getuid() && s.nlink === 1 && (s.mode & 0o777) === 0o600 && s.size <= LIMIT;
    if (!valid(before)) fail('STATE_UNVERIFIED');
    const data = Buffer.alloc(LIMIT + 1); let n = 0;
    while (n < data.length) { const r = await h.read(data, n, data.length - n, null); if (!r.bytesRead) break; n += r.bytesRead; }
    const after = await h.stat(), named = await fs.lstat(file);
    if (n > LIMIT || !valid(after) || !valid(named) || !same(identity(before), identity(after)) || !same(identity(after), identity(named)) ||
        before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) fail('STATE_UNVERIFIED');
    await registry.check(); return { value: JSON.parse(data.subarray(0, n).toString('utf8')), fileIdentity: identity(after) };
  } catch (e) { if (missing && !h && e.code === 'ENOENT') return null; throw e; }
  finally { await h?.close(); }
}
async function exclusive(registry, name, value, check) {
  await check(); const text = encode(value); let h;
  try {
    h = await fs.open(path.join(registry.directory, name), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    await check(); await h.writeFile(text); await h.sync();
  } finally { await h?.close(); }
  const dir = await fs.open(registry.directory, constants.O_RDONLY | constants.O_DIRECTORY);
  try { await dir.sync(); } finally { await dir.close(); }
  await check(); const record = await readFile(registry, name);
  if (!same(record.value, value)) fail('STATE_UNVERIFIED'); return record;
}
async function live(expected) {
  const p = await processIdentity(expected.pid);
  const uid = (await proc.readProcText('/proc/' + expected.pid + '/status')).match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
  if (!same(key(p), expected) || ['Z', 'X'].includes(p.state) || !uid || uid.slice(1).some(x => Number(x) !== process.getuid())) fail('IDENTITY_CHANGED');
}
async function view(registry, side) {
  const scope = await readRegisteredEventScope(registry, { side }), endpoints = {};
  for (const role of ['worker', 'controller', 'guard']) {
    const expected = scope.binding[role].processIdentity; await live(expected);
    endpoints[role] = { socket: await socketStat(path.join(registry.directory, role === 'worker' ? 'worker.sock' : role + '-control.sock')),
      request: await registry.read('native-' + role + '-request.json'), entered: await registry.read('native-' + role + '-entered.json'),
      outcome: await registry.read('native-' + role + '-outcome.json') };
  }
  await live(scope.owner.owner);
  if (!same(endpoints.worker.socket, scope.registration.socket)) fail('SOCKET_UNVERIFIED');
  return { scope, scopeHash: hash({ scope, endpoints }) };
}
function validator(registry, side, initial, clock) {
  let last = clock(), poisoned = false, cutoff;
  function time() {
    const now = clock();
    try {
      if (poisoned || now.wallMs < last.wallMs || BigInt(now.monotonicUs) < BigInt(last.monotonicUs)) fail('CLOCK_CHANGED');
      const b = nativeLaunchBudget(initial.scope.owner.clockAnchor, registry.context, now);
      if (cutoff === undefined || b.cutoff < cutoff) cutoff = b.cutoff;
      if (b.mono >= cutoff) fail('TIMEOUT');
      b.remainingMs = Math.min(b.remainingMs, Number(cutoff - b.mono) / 1000);
      last = now; return { now, b };
    } catch (e) { poisoned = true; throw e; }
  }
  async function check() { time(); const current = await view(registry, side); if (current.scopeHash !== initial.scopeHash) fail('SCOPE_CHANGED'); time(); }
  return { time, check };
}
function operation(v) {
  const start = v.time(); let expired = false, timer;
  const remaining = () => {
    const { now, b } = v.time();
    const n = Math.min(5000 - (now.wallMs - start.now.wallMs), 5000 - Number(b.mono - start.b.mono) / 1000, b.remainingMs);
    if (expired || n <= 0) fail('TIMEOUT'); return n;
  };
  return { check: remaining, async run(fn, cancel = () => {}) {
    try { return await Promise.race([Promise.resolve().then(fn), new Promise((_, reject) => {
      timer = setTimeout(() => { expired = true; cancel(); reject(Object.assign(new Error('WORKER_EVENT_TIMEOUT'), { code: 'WORKER_EVENT_TIMEOUT' })); }, Math.max(1, remaining()));
    })]); } finally { clearTimeout(timer); }
  } };
}
function validOptions(registry, clock) { if (!isInstanceRegistry(registry) || typeof clock !== 'function') fail('OPTIONS_INVALID'); }
async function setupBounded(fn) {
  let expired = false, timer, cancel = () => {};
  const setup = { check() { if (expired) fail('TIMEOUT'); }, onCancel(fn) { cancel = fn; if (expired) cancel(); } };
  try { return await Promise.race([Promise.resolve().then(() => fn(setup)), new Promise((_, reject) => {
    timer = setTimeout(() => { expired = true; cancel(); reject(Object.assign(new Error('WORKER_EVENT_TIMEOUT'), { code: 'WORKER_EVENT_TIMEOUT' })); }, 5000);
  })]); } finally { clearTimeout(timer); }
}
const createOwnerEventChannel = options => setupBounded(setup => createOwnerChannel(options, setup));
const startGuardEventReceiver = options => setupBounded(setup => startReceiver(options, setup));
async function createOwnerChannel({ registry, driver, clock = sampleClock } = {}, setup) {
  validOptions(registry, clock);
  // A serialized review report is deliberately not an attach capability.
  const review = await createEventReadinessReview({ registry, driver }).inspect();
  if (!review.registeredSnapshotVerified) fail('REGISTRATION_UNVERIFIED');
  const initial = await view(registry, 'owner'), v = validator(registry, 'owner', initial, clock);
  let closed = false, busy = false, offerRecord, socketIdentity, selected, uncertain = false;
  const offer = { version: 1, channelId: crypto.randomUUID(), scopeHash: initial.scopeHash, capability: crypto.randomBytes(32).toString('hex') };
  const socketPath = path.join(registry.directory, SOCKET);
  if (Buffer.byteLength(socketPath) > 100) fail('SOCKET_PATH_LIMIT');
  const op = operation(v);
  await op.run(async () => {
    setup.check(); await v.check(); op.check(); setup.check();
    if (await readFile(registry, RECEIPT, true)) fail('OLD_RECEIPT');
    try { await fs.lstat(socketPath); fail('OLD_SOCKET'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    offerRecord = await exclusive(registry, OFFER, offer, async () => { setup.check(); op.check(); await v.check(); op.check(); setup.check(); });
  });
  async function close() {
    closed = true;
    // Revocation never deletes receipts, unknown files or a replacement offer.
    const current = await readFile(registry, OFFER, true);
    if (current && same(current, offerRecord)) { await registry.check(); await fs.unlink(path.join(registry.directory, OFFER)); }
  }
  async function checkOffer() {
    if (closed) fail('CLOSED'); await v.check();
    if (!same(await readFile(registry, OFFER), offerRecord)) fail('OFFER_CHANGED');
    const current = await socketStat(socketPath);
    if (!socketIdentity) socketIdentity = current;
    if (!same(socketIdentity, current)) fail('SOCKET_CHANGED');
  }
  async function call(method, input) {
    if (closed) fail('CLOSED'); if (busy) fail('BUSY');
    const event = parse(eventSchema, input); encode(input);
    if (event.bindingHash !== initial.scope.proof.bindingHash || event.registrationId !== initial.scope.proof.registrationId) fail('INPUT_INVALID');
    if (selected && !same(event, selected)) fail('EVENT_CONFLICT');
    if (method === 'deliver' && uncertain) fail('QUERY_REQUIRED');
    if (method === 'receipt' && !selected) fail('QUERY_WITHOUT_DELIVERY');
    busy = true; let op, request, sent = false;
    try {
      op = operation(v);
      return await op.run(async () => {
        await checkOffer(); op.check();
        const body = encode({ version: 1, channelId: offer.channelId, scopeHash: offer.scopeHash, event });
        // Once sent, a transport failure must not cause automatic redelivery.
        selected = event; sent = true;
        const value = await new Promise((resolve, reject) => {
          let timer;
          request = http.request({ socketPath, path: '/' + method, method: 'POST', agent: false,
            headers: { authorization: 'Bearer ' + offer.capability, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, res => {
            const chunks = []; let size = 0;
            res.on('data', b => { size += b.length; if (size > LIMIT) request.destroy(new Error('LIMIT')); else chunks.push(b); });
            res.on('error', reject);
            res.on('end', () => { try { if (res.statusCode !== 200) fail('REPLY_UNVERIFIED'); resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(e); } });
          });
          timer = setTimeout(() => request.destroy(new Error('TIMEOUT')), Math.max(1, Math.min(1000, op.check())));
          request.once('close', () => clearTimeout(timer)); request.once('error', reject); request.end(body);
        });
        op.check(); await checkOffer(); op.check();
        if (value?.received === true) {
          const receipt = parse(receiptSchema, value);
          if (!same(receipt, { version: 1, channelId: offer.channelId, scopeHash: offer.scopeHash, event, received: true, ...flags })) fail('REPLY_UNVERIFIED');
          uncertain = false; return Object.freeze(receipt);
        }
        if (method !== 'receipt' || !same(value, { version: 1, channelId: offer.channelId, eventId: event.eventId, received: false, status: 'unknown', ...flags })) fail('REPLY_UNVERIFIED');
        return Object.freeze(value);
      }, () => request?.destroy());
    } catch (e) {
      if (sent) uncertain = true;
      // Caller may explicitly query an unknown delivery; never reconnect or retry here.
      if (sent) return Object.freeze({ version: 1, eventId: event.eventId, status: 'unknown', received: false, ...flags });
      closed = true; throw Object.assign(new Error('WORKER_EVENT_CHANNEL_UNVERIFIED'), { code: 'WORKER_EVENT_CHANNEL_UNVERIFIED' });
    } finally { busy = false; }
  }
  return Object.freeze({ version: 1, ...flags, bindingHash: initial.scope.proof.bindingHash, registrationId: initial.scope.proof.registrationId,
    deliver: input => call('deliver', input), query: input => call('receipt', input), close,
    status: () => ({ closed, busy, uncertain, selectedEventId: selected?.eventId || null, ...flags }) });
}
async function startReceiver({ registry, clock = sampleClock } = {}, setup) {
  validOptions(registry, clock);
  const initial = await view(registry, 'guard'), v = validator(registry, 'guard', initial, clock);
  const offerRecord = await readFile(registry, OFFER), offer = parse(offerSchema, offerRecord.value);
  if (offer.scopeHash !== initial.scopeHash || await readFile(registry, RECEIPT, true)) fail('ATTACH_UNVERIFIED');
  const socketPath = path.join(registry.directory, SOCKET);
  if (Buffer.byteLength(socketPath) > 100) fail('SOCKET_PATH_LIMIT');
  try { await fs.lstat(socketPath); fail('OLD_SOCKET'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  let closing = false, busy = false, pinnedSocket, record = null, selected = null, poll, deadlineTimer, checking = null, resolveClosed, stopPromise, bindFd, pendingRequest = null;
  const connectionUntil = new WeakMap(), sockets = new Set(), closed = new Promise(resolve => { resolveClosed = resolve; });
  async function check() {
    if (closing) fail('CLOSED'); await v.check();
    if (!same(await readFile(registry, OFFER), offerRecord)) fail('OFFER_CHANGED');
    if (pinnedSocket && !same(await socketStat(socketPath), pinnedSocket)) fail('SOCKET_CHANGED');
    if (!same(await readFile(registry, RECEIPT, true), record)) fail('RECEIPT_CHANGED');
  }
  async function stop() {
    if (stopPromise) return stopPromise; closing = true; clearInterval(poll); clearTimeout(deadlineTimer);
    stopPromise = (async () => {
      for (const socket of sockets) socket.destroy();
      // Drain our callbacks before revoking the fd used only for binding.
      // In particular no outstanding receipt directory-sync may reuse that fd.
      await pendingRequest; await checking;
      // Bind through a held directory fd, then revoke that pathname before libuv
      // closes. Node must not automatically unlink a replacement published path.
      await new Promise(resolve => {
        if (bindFd !== undefined) { closeSync(bindFd); bindFd = undefined; }
        if (server.listening) server.close(resolve); else resolve();
      });
      // Only unlink the path that this receiver still owns. Replacement paths survive.
      let verified = true;
      try {
        const current = await fs.lstat(socketPath);
        if (pinnedSocket && same(identity(current), pinnedSocket) && current.isSocket()) { await registry.check(); await fs.unlink(socketPath); }
        else verified = false;
      }
      catch (e) { if (e.code !== 'ENOENT') { resolveClosed({ verified: false, ...flags }); throw e; } }
      resolveClosed({ verified, ...flags });
    })(); return stopPromise;
  }
  const server = http.createServer({ maxHeaderSize: 1024 }, async (req, res) => {
    let timer, op, timedOut = false, finishRequest;
    const capability = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    if (closing || busy || req.method !== 'POST' || !['/deliver', '/receipt'].includes(req.url) || req.headers.origin || req.headers['transfer-encoding'] ||
        !capability || !crypto.timingSafeEqual(Buffer.from(capability), Buffer.from(offer.capability)) || req.headers['content-type'] !== 'application/json' ||
        !/^\d{1,4}$/.test(req.headers['content-length'] || '') || Number(req.headers['content-length']) > LIMIT) return res.writeHead(404).end();
    busy = true; pendingRequest = new Promise(resolve => { finishRequest = resolve; });
    try {
      op = operation(v);
      timer = setTimeout(() => { timedOut = true; req.destroy(); void stop().catch(() => {}); }, Math.max(1, Math.min(1000, op.check(), Number((connectionUntil.get(req.socket) - process.hrtime.bigint()) / 1000000n))));
      if (checking) await checking;
      if (closing || timedOut) fail('CLOSED');
      const chunks = []; let size = 0;
      for await (const b of req) { size += b.length; if (size > LIMIT) fail('INPUT_INVALID'); chunks.push(b); }
      const input = parse(requestSchema, JSON.parse(Buffer.concat(chunks).toString('utf8')));
      if (input.channelId !== offer.channelId || input.scopeHash !== offer.scopeHash || input.event.bindingHash !== initial.scope.proof.bindingHash ||
          input.event.registrationId !== initial.scope.proof.registrationId) fail('INPUT_INVALID');
      if (selected && !same(selected, input.event)) fail('EVENT_CONFLICT');
      op.check(); await check(); op.check(); if (timedOut || closing) fail('TIMEOUT');
      if (req.url === '/deliver' && !record) {
        selected = input.event;
        // Exclusive durable publication; a partial/unknown file is never replaced or resumed.
        const value = { ...input, received: true, ...flags };
        const guardCheck = async () => { op.check(); if (timedOut || closing) fail('TIMEOUT'); await v.check();
          if (!same(await readFile(registry, OFFER), offerRecord) || !same(await socketStat(socketPath), pinnedSocket)) fail('SCOPE_CHANGED'); op.check(); if (timedOut || closing) fail('TIMEOUT'); };
        record = await exclusive(registry, RECEIPT, value, guardCheck);
      }
      await check(); op.check(); if (timedOut || closing) fail('TIMEOUT');
      const value = record?.value || { version: 1, channelId: offer.channelId, eventId: input.event.eventId, received: false, status: 'unknown', ...flags };
      res.writeHead(200, { 'content-type': 'application/json' }).end(encode(value));
    } catch (e) {
      if (!res.destroyed) res.writeHead(409).end('{"error":"WORKER_EVENT_UNVERIFIED"}');
      if (!['WORKER_EVENT_INPUT_INVALID', 'WORKER_EVENT_EVENT_CONFLICT'].includes(e.code)) void stop().catch(() => {});
    } finally { clearTimeout(timer); busy = false; finishRequest(); pendingRequest = null; }
  });
  server.maxConnections = 4; server.maxHeadersCount = 8; server.requestTimeout = 1000; server.headersTimeout = 1000;
  server.on('connection', socket => {
    sockets.add(socket); connectionUntil.set(socket, process.hrtime.bigint() + 1000000000n);
    const timer = setTimeout(() => socket.destroy(), 1000);
    socket.once('close', () => { clearTimeout(timer); sockets.delete(socket); });
  });
  server.on('clientError', (_, socket) => socket.destroy());
  setup.onCancel(() => { void stop().catch(() => {}); });
  try {
    const op = operation(v);
    await op.run(async () => {
      setup.check(); await check(); op.check(); setup.check();
      bindFd = openSync(registry.directory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
      if (!same(identity(fstatSync(bindFd)), identity(registry.stat))) fail('SCOPE_CHANGED');
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen('/proc/self/fd/' + bindFd + '/' + SOCKET, resolve); });
      if (closing) fail('CLOSED');
      await fs.chmod(socketPath, 0o600); pinnedSocket = await socketStat(socketPath);
      await check(); op.check(); setup.check();
    }, () => { void stop().catch(() => {}); });
  } catch (e) { await stop().catch(() => {}); throw e; }
  server.on('error', () => { void stop().catch(() => {}); });
  poll = setInterval(() => {
    if (busy || checking || closing) return;
    checking = (async () => {
      try { const op = operation(v); await op.run(check, () => { void stop().catch(() => {}); }); }
      catch { void stop().catch(() => {}); } finally { checking = null; }
    })();
  }, 250); poll.unref();
  deadlineTimer = setTimeout(() => { void stop().catch(() => {}); }, Math.max(1, Math.floor(v.time().b.remainingMs)));
  deadlineTimer.unref();
  return Object.freeze({ version: 1, ...flags, stop, closed, status: () => ({ closed: closing, busy, received: !!record, ...flags }) });
}
module.exports = { createOwnerEventChannel, startGuardEventReceiver };
