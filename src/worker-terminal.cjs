'use strict';
// Explicit local E2 laboratory only. No native driver, CLI, READY sender or MCP selection.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const http = require('node:http');
const { isDeepStrictEqual: same } = require('node:util');
const { z } = require('zod');
const { isInstanceRegistry } = require('./worker-instances.cjs');
const { isNativeProductDriver, isSystemdInstanceDriver } = require('./worker-systemd.cjs');
const { readRegisteredTerminalScope } = require('./worker-event-scope.cjs');
const { sampleClock } = require('./worker-activation.cjs');
const { processIdentity, loadPrototype } = require('./worker-prototype.cjs');
const { readProcText } = require('./worker-proc.cjs');
const { terminalFailureDiagnostic, createTerminalRefusalReporter } = require('./worker-terminal-diagnostics.cjs');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const clone = v => structuredClone(v);
const freeze = v => { Object.freeze(v); for (const x of Object.values(v)) if (x && typeof x === 'object') freeze(x); return v; };
const key = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
const fail = suffix => { throw Object.assign(new Error('WORKER_TERMINAL_' + suffix), { code: 'WORKER_TERMINAL_' + suffix }); };
const OFFER = 'terminal-offer-v1.json', CLAIM = 'terminal-claim-v1.json', RESULT = 'terminal-result-v1.json', FINISH = 'terminal-finish-v1.json', CLOSED = 'terminal-closed-v1.json';
const PINNED = ['launch-owner.json', 'launch-status.json', 'bootstrap-issued.json', 'bootstrap-complete.json',
  'native-registration-request.json', 'native-registration-commit.json', 'native-controller-request.json', 'native-guard-request.json'];
const digest = z.string().regex(/^[a-f0-9]{64}$/), uuid = z.string().uuid();
const eventSchema = z.object({ eventId: uuid, executionId: uuid, reason: z.enum(['stop', 'panic', 'expired', 'revoked']) }).strict();
const offerSchema = z.object({ version: z.literal(1), executionId: uuid, scopeHash: digest,
  capability: digest, expiryEventId: uuid }).strict();
const publicationSchema = z.object({ event: eventSchema, leaseId: uuid,
  until: z.number().int().safe(), untilMonotonicUs: z.string().regex(/^\d{1,20}$/),
  publishUntil: z.number().int().safe(), publishUntilMonotonicUs: z.string().regex(/^\d{1,20}$/) }).strict();
const terminalLeaseSchema = z.object({ version: z.literal(2), kind: z.literal('terminal-execution'), executionId: uuid, leaseId: uuid,
  owner: z.object({ pid: z.number().int().positive(), bootId: uuid, startTime: z.string().regex(/^\d+$/), state: z.string().length(1) }).strict() }).strict();
const MISSING = Symbol('missing-terminal-file');
const drivers = new WeakSet();
const productExecutions = new WeakMap(), productRoles = new WeakMap();
async function inspectTerminalProductExecution(registry, execution, permit) {
  const entry = productExecutions.get(execution);
  if (!entry || entry.registry !== registry || entry.permit !== permit) fail('PERMIT_INVALID');
  return entry.inspect();
}
async function verifyNativeProductStandby(registry, execution, permit, remaining) {
  const entry = productExecutions.get(execution);
  if (!entry || entry.registry !== registry || entry.permit !== permit || !entry.verifyStandby) fail('PERMIT_INVALID');
  await entry.verifyStandby(remaining);
}
function isTerminalProductRole(registry, terminal) { return productRoles.get(terminal)?.registry === registry; }
async function inspectTerminalProductRole(registry, terminal) {
  const entry = productRoles.get(terminal);
  if (!entry || entry.registry !== registry) fail('PERMIT_INVALID');
  return entry.inspect();
}
function createTerminalLabDriver(implementation) {
  if (!implementation || isSystemdInstanceDriver(implementation) || !['inspect', 'stop', 'observeReady'].every(k => typeof implementation[k] === 'function')) fail('LAB_DRIVER_REQUIRED');
  const driver = Object.freeze(Object.fromEntries(['inspect', 'stop', 'observeReady'].map(k => [k, (...args) => implementation[k](...args)])));
  drivers.add(driver); return driver;
}
function parse(schema, value) { const p = schema.safeParse(value); if (!p.success) fail('INPUT_INVALID'); return p.data; }
function encoded(v) { let text; try { text = JSON.stringify(v); } catch { fail('INPUT_INVALID'); }
  if (typeof text !== 'string' || Buffer.byteLength(text) > 4096) fail('INPUT_INVALID'); return text; }
const inode = s => ({ dev: String(s.dev), ino: String(s.ino) });
async function live(expected) {
  const p = await processIdentity(expected.pid), uid = (await readProcText('/proc/' + expected.pid + '/status')).match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
  if (!same(key(p), expected) || ['Z', 'X'].includes(p.state) || !uid || uid.slice(1).some(n => Number(n) !== process.getuid())) fail('IDENTITY_CHANGED');
}
async function read(registry, name, missing = false, limit = 4096) {
  await registry.check(); let h;
  try {
    h = await fs.open(path.join(registry.directory, name), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const before = await h.stat(), valid = s => s.isFile() && s.uid === process.getuid() && s.nlink === 1 && (s.mode & 0o777) === 0o600 && s.size <= limit;
    if (!valid(before)) fail('STATE_UNVERIFIED');
    const bytes = Buffer.alloc(limit + 1); let n = 0;
    while (n < bytes.length) { const r = await h.read(bytes, n, bytes.length - n, null); if (!r.bytesRead) break; n += r.bytesRead; }
    const after = await h.stat(), named = await fs.lstat(path.join(registry.directory, name));
    if (n > limit || !valid(after) || !valid(named) || !same(inode(before), inode(after)) || !same(inode(after), inode(named)) ||
      before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) fail('STATE_UNVERIFIED');
    await registry.check(); return JSON.parse(bytes.subarray(0, n).toString('utf8'));
  } catch (e) { if (missing && !h && e.code === 'ENOENT') return missing === true ? null : missing; throw e; }
  finally { await h?.close(); }
}
// Distinguish an absent path from JSON null/false, and never block on a FIFO.
async function readLease(registry) {
  let value;
  try { value = await read(registry, 'lease.json', MISSING); }
  catch (error) {
    if (error instanceof SyntaxError) throw Object.assign(new Error('WORKER_V2_PRIVATE_STATE_INVALID'), {
      code: 'WORKER_V2_PRIVATE_STATE_INVALID', privateState: { kind: 'LEASE', check: 'JSON' } });
    throw error;
  }
  if (value === MISSING) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('STATE_UNVERIFIED');
  return value;
}
async function requireAbsent(registry, name) {
  await registry.check();
  try { await fs.lstat(path.join(registry.directory, name)); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  fail('OLD_STATE');
}
async function once(registry, name, value) {
  const text = encoded(value); await registry.check(); let h;
  try { h = await fs.open(path.join(registry.directory, name), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    await h.writeFile(text); await h.sync(); } finally { await h?.close(); }
  const dir = await fs.open(registry.directory, constants.O_RDONLY | constants.O_DIRECTORY);
  try { await dir.sync(); } finally { await dir.close(); }
  if (!same(await read(registry, name), value)) fail('STATE_UNVERIFIED');
}
async function pin(registry) { const names = [...PINNED]; if (await read(registry, 'native-product-v1.json', true)) names.push('native-product-v1.json'); return Object.fromEntries(await Promise.all(names.map(async n => [n, hash(await registry.read(n))]))); }
async function project(registry, scope, armed) {
  const current = await loadPrototype(path.join(registry.directory, 'prototype.json'));
  const fixed = w => Object.fromEntries(Object.entries(w).filter(([k]) => !['enabled', 'write', 'commands', 'commandMode'].includes(k)));
  if (current.deadline !== Date.parse(scope.binding.deadline) || !same(fixed(current.workspace), fixed(scope.workspace)) ||
      current.workspace.commandMode !== (current.workspace.commands ? 'sandbox' : 'disabled') ||
      !armed && !same(current.workspace, scope.workspace)) fail('SCOPE_CHANGED');
}
// A single-use, in-process acceptance window. It is opened from the first clock
// sample of the original owner's terminal execution, never from an event field or
// an RPC, so no caller can construct, lengthen or refresh it. Both clocks carry the
// same absolute cutoff; left() takes the earlier of the original cutoff and the cap.
function acceptanceWindow(limitMs) {
  const limitUs = BigInt(limitMs) * 1000n;
  let start = null;
  const cutoff = () => start && Object.freeze({ wall: start.wall + limitMs, mono: start.mono + limitUs });
  return Object.freeze({ limitMs, cutoff,
    open(sample) { if (!start) start = Object.freeze({ wall: sample.wall, mono: sample.mono }); return cutoff(); } });
}
function timerBudget(scope, clock, window = null) {
  const anchor = scope.owner.clockAnchor, T = Date.parse(scope.binding.deadline);
  const monoT = BigInt(anchor.monotonicUs) + BigInt(T - anchor.wallMs) * 1000n;
  let lastWall = anchor.wallMs, lastMono = BigInt(anchor.monotonicUs), poisoned = false;
  function now() {
    const s = clock();
    if (poisoned || !Number.isSafeInteger(s?.wallMs) || typeof s.monotonicUs !== 'string' || !/^\d{1,20}$/.test(s.monotonicUs)) { poisoned = true; fail('CLOCK_CHANGED'); }
    const m = BigInt(s.monotonicUs);
    if (s.wallMs < lastWall || m < lastMono) { poisoned = true; fail('CLOCK_CHANGED'); }
    lastWall = s.wallMs; lastMono = m; return { wall: s.wallMs, mono: m };
  }
  function left(wall, mono) {
    const s = now(), cap = window?.cutoff();
    const w = cap && wall > cap.wall ? cap.wall : wall;
    const m = cap && mono > cap.mono ? cap.mono : mono;
    const ms = Math.min(w - s.wall, Number(m - s.mono) / 1000); if (ms <= 0) fail('EXPIRED'); return ms;
  }
  return { T, monoT, now, left, before: () => left(T, monoT), observe: () => left(T + 70000, monoT + 70000000n) };
}
async function socketIdentity(file) {
  const s = await fs.lstat(file);
  if (!s.isSocket() || s.uid !== process.getuid() || (s.mode & 0o777) !== 0o600 || s.nlink !== 1) fail('SOCKET_UNVERIFIED');
  return inode(s);
}
function rolePath(registry, role) { return path.join(registry.directory, 'terminal-' + role + '-v1.sock'); }
async function rpc(registry, role, capability, body, expected, { signal, beforeSend } = {}) {
  const file = rolePath(registry, role), before = await socketIdentity(file);
  signal?.throwIfAborted();
  if (!same(before, expected)) fail('SOCKET_UNVERIFIED');
  const text = encoded(body);
  beforeSend?.();
  const value = await new Promise((resolve, reject) => {
    const req = http.request({ socketPath: file, path: '/terminal', method: 'POST', agent: false, signal,
      headers: { authorization: 'Bearer ' + capability, 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) } }, res => {
      let n = 0, data = ''; res.on('data', b => { n += b.length; if (n > 4096) res.destroy(new Error('LIMIT')); else data += b; });
      res.on('error', reject); res.on('end', () => { try { if (res.statusCode !== 200) fail('RPC_UNVERIFIED'); resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    });
    const timer = setTimeout(() => req.destroy(Object.assign(new Error('TIMEOUT'), { code: 'WORKER_TERMINAL_TIMEOUT' })), 1000);
    req.on('error', reject); req.once('close', () => clearTimeout(timer)); req.end(text);
  });
  if (body.kind !== 'close' && !same(await socketIdentity(file), before)) fail('SOCKET_UNVERIFIED'); return value;
}
// Role code must be selected explicitly by a local wrapper in the original process.
async function startTerminalRole({ registry, role, relinquish, notify, onClosed, onRefusal, clock = sampleClock, abort = null } = {}) {
  if (!isInstanceRegistry(registry) || !['controller', 'guard'].includes(role) || typeof relinquish !== 'function' ||
      typeof onClosed !== 'function' || role === 'guard' && typeof notify !== 'function') fail('OPTIONS_INVALID');
  const reporter = createTerminalRefusalReporter(role, { onRefusal });
  const scope = await readRegisteredTerminalScope(registry, { side: role }), original = freeze(clone(scope));
  const offer = parse(offerSchema, await read(registry, OFFER)), pinned = await pin(registry), budget = timerBudget(scope, clock);
  if (offer.scopeHash !== hash(scope)) fail('SCOPE_CHANGED');
  const own = original.binding[role].processIdentity; await live(own); await live(original.owner.owner); budget.before();
  const file = rolePath(registry, role); if (Buffer.byteLength(file) > 100) fail('SOCKET_LIMIT');
  let server, socket, closing = false, busy = false, armed = false, notified = false, event, watchdog, poisoned = false, claimHash, notifyWall, notifyMono, publication, publicationTimer, activePoll, stopping;
  async function readTerminalLedger(full) {
    try { return await registry.ledger(); }
    catch (error) {
      if (!notified || full || error?.code !== 'WORKER_V2_PRIVATE_STATE_INVALID' ||
          error.privateState?.kind !== 'LEDGER' || error.privateState?.check !== 'LINKS') throw error;
      await registry.check(); await live(own); await live(original.owner.owner);
      return registry.ledger();
    }
  }
  async function check(full = false) {
    // An owner-side prepare deadline cancels the role's own watchdog, so a
    // half-prepared terminal/controller cannot outlive its bounded handshake.
    if (abort?.aborted) fail('ABORTED');
    await registry.check(); await live(own); await live(original.owner.owner);
    await project(registry, original, armed);
    if (!same(await read(registry, OFFER), offer) || !same(await pin(registry), pinned)) fail('SCOPE_CHANGED');
    const root = await fs.lstat(original.binding.workspace.root);
    if (!root.isDirectory() || root.isSymbolicLink() || String(root.dev) !== original.binding.workspace.dev || String(root.ino) !== original.binding.workspace.ino ||
        await fs.realpath(original.binding.workspace.root) !== original.binding.workspace.root) fail('SCOPE_CHANGED');
    if (socket && !same(await socketIdentity(file), socket)) fail('SOCKET_UNVERIFIED');
    if (poisoned) fail('CLOSED');
    if (armed && !notified && !publication && await read(registry, RESULT, true)) fail('CLOSED');
    if (publication?.paused) {
      budget.left(publication.wall, publication.mono);
      if (!full) return; // Only this already-verified writer's mutable publication is paused.
    }
    if (notified) {
      const claim = await read(registry, CLAIM);
      if (hash(claim) !== claimHash) fail('SCOPE_CHANGED');
      budget.left(notifyWall, notifyMono);
    }
    const ledger = await readTerminalLedger(full), lease = await readLease(registry);
    if (publication && (!publication.paused || full)) {
      const p = publication.value; budget.left(p.until, BigInt(p.untilMonotonicUs));
      const claim = await read(registry, CLAIM);
      if (full && (!same(await read(registry, 'lease.json'), lease) || !same(registry.validateLedger(await read(registry, 'ledger.json', false, 65536)), ledger))) fail('STATE_UNVERIFIED');
      const expectedClaim = { version: 1, executionId: offer.executionId, eventId: p.event.eventId,
        requestHash: hash(p.event), until: p.until, untilMonotonicUs: p.untilMonotonicUs };
      const expectedLedger = { ...original.ledger, execution: { leaseId: p.leaseId, state: 'active' } };
      if (!terminalLeaseSchema.safeParse(lease).success || !same(claim, expectedClaim) || lease?.version !== 2 || lease.kind !== 'terminal-execution' ||
          lease.executionId !== offer.executionId || lease.leaseId !== p.leaseId || !same(key(lease.owner), original.owner.owner) ||
          !same(full ? ledger : { ...ledger, entries: original.ledger.entries }, expectedLedger) ||
          publication.leaseHash && publication.leaseHash !== hash(lease)) fail('SCOPE_CHANGED');
      if (full) publication.leaseHash = hash(lease);
      // A failed owner publication is evidence to close, never a new action permit.
      if (!notified) {
        const outcome = await read(registry, RESULT, true);
        if (outcome) fail('CLOSED');
      }
    }
    if (!same(ledger.context, original.ledger.context) || ledger.entries.length !== 3 || ledger.entries.some(e => {
      const old = original.ledger.entries.find(x => x.role === e.role);
      return !old || !same({ ...e, state: old.state }, old) || !['bound', 'retired'].includes(e.state) || e.role === 'guard' && e.state !== 'bound';
    })) fail('SCOPE_CHANGED');
    if (!lease) { if (!same(ledger, original.ledger)) fail('SCOPE_CHANGED'); }
    else if (!armed || lease.kind !== 'terminal-execution' || lease.executionId !== offer.executionId || !same(key(lease.owner), original.owner.owner) ||
      !(ledger.execution?.state === 'active' && ledger.execution.leaseId === lease.leaseId ||
        !notified && same(ledger, original.ledger) && (await read(registry, CLAIM)).executionId === offer.executionId)) fail('SCOPE_CHANGED');
  }
  function stop() {
    if (stopping) return stopping;
    closing = true; clearInterval(watchdog); clearTimeout(publicationTimer);
    // Timer, request and poll share completion, including unlinking our own socket.
    stopping = (async () => {
      if (server?.listening) { await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }); }
      try { if (socket && same(await socketIdentity(file), socket)) await fs.unlink(file); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    })();
    return stopping;
  }
  const schema = z.object({ version: z.literal(1), executionId: uuid, kind: z.enum(['arm', 'notify', 'close', 'publish-prepare', 'publish-finish']), event: eventSchema.optional(), publication: publicationSchema.optional() }).strict();
  server = http.createServer((req, res) => {
    const abort = new AbortController(); let bytes = 0, data = '', complete = false;
    const reply = (status, value) => { if (!res.destroyed) { res.writeHead(status, { 'content-type': 'application/json' }); res.end(encoded(value)); } };
    if (closing || busy || req.method !== 'POST' || req.url !== '/terminal' || req.headers.authorization !== 'Bearer ' + offer.capability) { reply(403, { error: 'DENIED' }); req.resume(); return; }
    busy = true;
    const timeout = setTimeout(() => { reporter.report('timeout', { code: 'WORKER_TERMINAL_TIMEOUT' }); poisoned = true; abort.abort(); req.destroy(); res.destroy(); }, 1000);
    const release = () => { clearTimeout(timeout); if (!complete || !res.writableFinished) { poisoned = true; abort.abort(); } busy = false; };
    res.once('close', release); req.on('error', () => {});
    req.on('data', b => { bytes += b.length; if (bytes > 4096) { poisoned = true; req.destroy(); res.destroy(); } else data += b; });
    req.on('end', async () => {
      try {
        const q = parse(schema, JSON.parse(data)); if (q.executionId !== offer.executionId) fail('INPUT_INVALID');
        // busy prevents new polls; drain the poll which began before this request.
        // No pre-pause mutable read may outlive a prepare ACK.
        await activePoll;
        await check(); if (abort.signal.aborted) fail('EXPIRED');
        if (publication?.paused && q.kind !== 'publish-finish') fail('DENIED');
        if (q.kind.startsWith('publish-')) {
          if (!armed || q.event || !q.publication || q.publication.event.executionId !== offer.executionId) fail('DENIED');
          const p = q.publication;
          if (q.kind === 'publish-prepare') {
            if (publication || notified || !same(await registry.ledger(), original.ledger)) fail('REPLAY');
            await requireAbsent(registry, CLAIM); await requireAbsent(registry, 'lease.json');
            const n = budget.now();
            if (p.until > budget.T + 60000 || BigInt(p.untilMonotonicUs) > budget.monoT + 60000000n ||
                p.publishUntil > p.until || BigInt(p.publishUntilMonotonicUs) > BigInt(p.untilMonotonicUs)) fail('EXPIRED');
            const wall = Math.min(p.publishUntil, n.wall + 5000);
            const mono = BigInt(p.publishUntilMonotonicUs) < n.mono + 5000000n ? BigInt(p.publishUntilMonotonicUs) : n.mono + 5000000n;
            budget.left(wall, mono);
            if (abort.signal.aborted) fail('EXPIRED');
            publication = { value: freeze(clone(p)), paused: true, wall, mono };
            publicationTimer = setTimeout(() => {
              poisoned = true; reporter.report('timeout', { code: 'WORKER_TERMINAL_EXPIRED' });
              void stop().then(() => onClosed(), () => onClosed()).catch(() => {});
            }, Math.max(1, budget.left(wall, mono))); publicationTimer.unref();
          } else {
            if (!publication?.paused || !same(publication.value, p)) fail('SCOPE_CHANGED');
            await check(true); budget.left(publication.wall, publication.mono);
            if (abort.signal.aborted) fail('EXPIRED');
            publication.paused = false; clearTimeout(publicationTimer);
          }
          complete = true; reply(200, { version: 1, executionId: offer.executionId, role, kind: q.kind, publicationHash: hash(p) });
        } else if (q.kind === 'arm') {
          budget.before(); if (armed || q.event || q.publication) fail('REPLAY');
          if (hash(await readRegisteredTerminalScope(registry, { side: role })) !== offer.scopeHash) fail('SCOPE_CHANGED');
          // This callback relinquishes the old control endpoint, never changes a unit.
          await relinquish({ signal: abort.signal }); await check(); budget.before();
          if (abort.signal.aborted) fail('EXPIRED'); armed = true;
          complete = true; reply(200, { version: 1, armed: true, executionId: offer.executionId, role });
        } else if (q.kind === 'notify') {
          if (role !== 'guard' || !armed || notified || !q.event || q.publication || !publication || publication.paused || !same(q.event, publication.value.event)) fail('DENIED');
          event = freeze(clone(q.event));
          const claim = await read(registry, CLAIM); if (claim.requestHash !== hash(event) || claim.executionId !== offer.executionId) fail('SCOPE_CHANGED');
          const s = budget.now(); if (s.wall >= budget.T + 60000 || s.mono >= budget.monoT + 60000000n) fail('EXPIRED');
          if (!Number.isSafeInteger(claim.until) || typeof claim.untilMonotonicUs !== 'string' || !/^\d{1,20}$/.test(claim.untilMonotonicUs) ||
              claim.until > budget.T + 60000 || BigInt(claim.untilMonotonicUs) > budget.monoT + 60000000n) fail('EXPIRED');
          await check(); if (abort.signal.aborted) fail('EXPIRED');
          claimHash = hash(claim); notifyWall = Math.min(s.wall + 60000, claim.until);
          notifyMono = s.mono + 60000000n < BigInt(claim.untilMonotonicUs) ? s.mono + 60000000n : BigInt(claim.untilMonotonicUs); notified = true;
          await notify('READY=1', { signal: abort.signal }); await check();
          if (abort.signal.aborted) fail('EXPIRED'); complete = true; reply(200, { version: 1, notifyAttempted: true, executionId: offer.executionId });
        } else {
          budget.observe(); if (role !== 'guard' || !event || !same(q.event, event) || q.publication) fail('DENIED');
          const result = await read(registry, RESULT);
          if (result.requestHash !== hash(event) || result.status !== 'stopped' || !result.controllerExitVerified || !result.workerExitVerified) fail('SCOPE_CHANGED');
          complete = true; reply(200, { version: 1, closing: true });
          setImmediate(() => { void stop().then(() => onClosed(), () => onClosed()).catch(() => {}); });
        }
      } catch (error) {
        reporter.report('request', error); complete = true; reply(409, { error: 'TERMINAL_UNVERIFIED' });
        if (publication?.paused) { poisoned = true; setImmediate(() => { void stop().then(() => onClosed(), () => onClosed()).catch(() => {}); }); }
      }
    });
  });
  server.requestTimeout = server.headersTimeout = server.timeout = 1000; server.maxConnections = 2;
  try {
    // net.listen must not unlink an unknown socket.
    try { await fs.lstat(file); fail('SOCKET_EXISTS'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(file, resolve); });
    await fs.chmod(file, 0o600); socket = await socketIdentity(file);
  } catch (e) { reporter.report('startup', e); await stop(); throw e; }
  watchdog = setInterval(() => {
    if (closing || busy || activePoll) return;
    activePoll = (async () => {
      try { await check(); if (armed) budget.observe(); else budget.before(); }
      catch (error) { reporter.report('poll', error); poisoned = true; await stop().catch(() => {}); try { await onClosed(); } catch { /* Cleanup already ran. */ } }
    })().finally(() => { activePoll = null; });
  }, 100); watchdog.unref();
  const terminal = Object.freeze({ stop, role, evidence: 'local-injected-only' });
  productRoles.set(terminal, { registry, inspect: async () => {
    if (closing || !armed || notified || publication || poisoned) fail('CLOSED');
    budget.before(); await check(true); return freeze(clone(original));
  } });
  return terminal;
}

async function prepareTerminalExecution(options) { return prepareExecution(options, false); }
async function prepareNativeTerminalExecution(options) { return prepareExecution(options, true); }
async function prepareExecution({ registry, driver, prepareRoles, clock = sampleClock } = {}, native = false) {
  if (!isInstanceRegistry(registry) || !(native ? isNativeProductDriver(driver, registry) : drivers.has(driver)) || typeof prepareRoles !== 'function' || typeof clock !== 'function') fail('OPTIONS_INVALID');
  const nativeScope = native ? require('./worker-native-product-scope.cjs') : null;
  const policy = nativeScope ? nativeScope.nativeProductPolicy(await nativeScope.readNativeProduct(registry)) : null;
  const cleanupMs = policy ? policy.cleanupMs : 60000, cleanupUs = BigInt(cleanupMs) * 1000n;
  const observationMs = policy ? policy.observationMs : 70000;
  // Only the explicit native-product composition gets the 51s acceptance cap.
  const window = nativeScope ? acceptanceWindow(nativeScope.NATIVE_ACCEPTANCE_WINDOW_MS) : null;
  const scope = freeze(clone(await readRegisteredTerminalScope(registry))), budget = timerBudget(scope, clock, window), pinned = await pin(registry);
  if (!same(key(await processIdentity()), scope.owner.owner)) fail('OWNER_CHANGED');
  for (const n of [OFFER, CLAIM, RESULT, FINISH, CLOSED, 'event-channel-v1.json', 'event-received-v1.json']) if (await registry.read(n)) fail('OLD_STATE');
  budget.before(); const offer = freeze({ version: 1, executionId: crypto.randomUUID(), scopeHash: hash(scope), capability: crypto.randomBytes(32).toString('hex'), expiryEventId: crypto.randomUUID() });
  const permit = Object.freeze({}); // Only this object, in this original process, grants access.
  let ledger = clone(scope.ledger), lease = null, armed = false, used = false, closed = false, busy = false, poisoned = false;
  let event, result, recorded, finalResult, claimRecord, executionUntil, executionMono, actionMayHaveCompleted = false, notifyAttempted = false, readyObserved = false;
  let stage = 'armed', failure, nativeFailureCode, publishUntil, publishMono;
  const setupStart = budget.now(), setupWall = setupStart.wall + 5000, setupMono = setupStart.mono + 5000000n;
  const setupRemaining = () => Math.min(budget.before(), budget.left(setupWall, setupMono));
  const sockets = {}, exits = { controllerExitVerified: false, workerExitVerified: false, guardExitVerified: false };
  async function check(grace = 'observe', readonly = false) {
    if (poisoned && !readonly) fail('CLOSED');
    if (grace === 'publish') { budget.left(executionUntil, executionMono); budget.left(publishUntil, publishMono); }
    else if (grace === 'standby') setupRemaining();
    else if (grace === 'execute') budget.left(executionUntil, executionMono); else budget.observe();
    await registry.check(); await live(scope.owner.owner);
    await project(registry, scope, armed);
    if (!same(key(await processIdentity()), scope.owner.owner) || !same(await pin(registry), pinned) ||
        !same(await read(registry, OFFER), offer) || !same(await registry.ledger(), ledger) || !same(await readLease(registry), lease)) fail('SCOPE_CHANGED');
    if (claimRecord && !same(await read(registry, CLAIM), claimRecord) || recorded && !same(await read(registry, RESULT), recorded)) fail('STATE_UNVERIFIED');
    const root = await fs.lstat(scope.binding.workspace.root);
    if (!root.isDirectory() || root.isSymbolicLink() || String(root.dev) !== scope.binding.workspace.dev || String(root.ino) !== scope.binding.workspace.ino ||
        await fs.realpath(scope.binding.workspace.root) !== scope.binding.workspace.root) fail('SCOPE_CHANGED');
  }
  async function bounded(fn, ms, phase = 'execute') {
    await check(phase); const abort = new AbortController(); let timer;
    try {
      const left = phase === 'publish' ? Math.min(budget.left(executionUntil, executionMono), budget.left(publishUntil, publishMono)) : phase === 'execute' ? budget.left(executionUntil, executionMono) : phase === 'standby' ? setupRemaining() : budget.observe();
      const value = await Promise.race([Promise.resolve().then(() => fn(abort.signal)), new Promise((_, reject) => {
        timer = setTimeout(() => { abort.abort(); poisoned = true; reject(Object.assign(new Error('TIMEOUT'), { code: 'WORKER_TERMINAL_TIMEOUT' })); }, Math.max(1, Math.min(ms, left)));
      })]); await check(phase); return value;
    } finally { clearTimeout(timer); }
  }
  const call = (role, kind, e, phase, publication) => bounded(signal => rpc(registry, role, offer.capability,
    { version: 1, executionId: offer.executionId, kind, ...(e ? { event: e } : {}), ...(publication ? { publication } : {}) },
    sockets[role], phase === 'standby' ? { signal, beforeSend: setupRemaining } : undefined), 1000, phase);
  function authorize(value) { if (value !== permit) fail('PERMIT_INVALID'); }
  async function observation(role, gone, phase = 'execute') {
    const expected = scope.binding[role], v = await bounded(signal => driver.inspect(expected, { signal }), 1000, phase);
    if (gone) {
      if (v?.unit !== null || (!native && v.processAlive !== false) || v.groupEmpty !== true || v.lastInvocationId !== expected.invocationId) fail('EXIT_UNVERIFIED');
    } else if (gone === null && v?.unit === null) {
      if ((!native && v.processAlive !== false) || v.groupEmpty !== true || v.lastInvocationId !== expected.invocationId) fail('EXIT_UNVERIFIED');
    } else if (!same(v?.unit, expected) || v.processAlive !== true || v.groupEmpty !== false) fail('IDENTITY_CHANGED');
    return v;
  }
  await once(registry, OFFER, offer);
  // No permit is returned on a partial handshake, and no automatic rollback/retry.
  await check('standby');
  let setupTimer; const setupAbort = new AbortController();
  try {
    const setupLeft = setupRemaining();
    await Promise.race([Promise.resolve().then(() => prepareRoles({ executionId: offer.executionId, signal: setupAbort.signal, setupRemaining })),
      new Promise((_, reject) => { setupTimer = setTimeout(() => {
        const error = Object.assign(new Error('TIMEOUT'), { code: 'WORKER_TERMINAL_TIMEOUT' });
        setupAbort.abort(error); reject(error);
      }, Math.ceil(setupLeft)); })]);
    for (const role of ['controller', 'guard']) {
      sockets[role] = await socketIdentity(rolePath(registry, role));
      const answer = await call(role, 'arm', null, 'standby');
      if (answer?.armed !== true || answer.executionId !== offer.executionId || answer.role !== role) fail('ARM_UNVERIFIED');
    }
    await check('standby');
    setupRemaining();
    armed = true;
  } finally { clearTimeout(setupTimer); if (!armed) setupAbort.abort(); }
  function summary(status) { return freeze({ version: 1, executionId: offer.executionId, ...(event ? { eventId: event.eventId, requestHash: hash(event) } : {}),
    status, ...(native && nativeFailureCode ? { nativeFailureCode } : {}), received: !!event, notifyAttempted, readyObserved, ...exits, actionMayHaveCompleted, verified: false,
    ...(status !== 'stopped' ? { failureStage: stage, ...(failure ? { failure } : {}) } : {}), admitted: false, deploymentReady: false, evidence: native ? 'native-adapter-local-unaccepted' : 'local-injected-only' }); }
  async function execute(input, localExpiry) {
    const q = freeze(parse(eventSchema, JSON.parse(encoded(input))));
    if (q.executionId !== offer.executionId) fail('INPUT_INVALID');
    if (used) { if (!same(q, event)) fail('EVENT_CONFLICT'); return query(permit, q); }
    if (busy || closed || !armed) fail('CLOSED');
    if (localExpiry) {
      const n = budget.now(); if (q.eventId !== offer.expiryEventId || q.reason !== 'expired' || n.wall < budget.T && n.mono < budget.monoT) fail('EXPIRY_NOT_REACHED');
    } else budget.before();
    used = true; busy = true; event = q;
    // Trusted window start: the owner's own single-use event acceptance sample,
    // anchored to clockAnchor; eventSchema.strict() admits no time/window field.
    const now = budget.now(), cap = window?.open(now);
    executionUntil = Math.min(now.wall + cleanupMs, budget.T + cleanupMs, cap ? cap.wall : Infinity);
    const baseMono = now.mono + cleanupUs < budget.monoT + cleanupUs ? now.mono + cleanupUs : budget.monoT + cleanupUs;
    executionMono = cap && cap.mono < baseMono ? cap.mono : baseMono;
    try {
      await check('execute');
      const publicationStart = budget.now();
      publishUntil = Math.min(publicationStart.wall + 5000, executionUntil);
      publishMono = publicationStart.mono + 5000000n < executionMono ? publicationStart.mono + 5000000n : executionMono;
      const ownLease = { version: 2, kind: 'terminal-execution', executionId: offer.executionId,
        leaseId: crypto.randomUUID(), owner: await processIdentity() };
      const publication = freeze({ event: q, leaseId: ownLease.leaseId, until: executionUntil, untilMonotonicUs: executionMono.toString(),
        publishUntil, publishUntilMonotonicUs: publishMono.toString() });
      async function paired(kind) {
        for (const role of ['controller', 'guard']) {
          const answer = await call(role, kind, null, 'publish', publication);
          if (!same(answer, { version: 1, executionId: offer.executionId, role, kind, publicationHash: hash(publication) })) fail('RPC_UNVERIFIED');
        }
      }
      stage = 'publication-prepare'; await paired('publish-prepare');
      stage = 'claim';
      const claim = { version: 1, executionId: offer.executionId, eventId: q.eventId, requestHash: hash(q), until: executionUntil, untilMonotonicUs: executionMono.toString() };
      // Updates happen before bounded's post-check. An incomplete/late write is never retried or removed.
      await bounded(async () => { await once(registry, CLAIM, claim); claimRecord = claim; }, 5000, 'publish');
      stage = 'lease';
      await bounded(async () => { await once(registry, 'lease.json', ownLease); lease = ownLease; }, 5000, 'publish');
      await bounded(async () => { ledger.execution = { leaseId: lease.leaseId, state: 'active' }; await registry.save(ledger); }, 5000, 'publish');
      stage = 'publication-finish'; await paired('publish-finish');
      stage = 'notify'; await observation('guard', false); notifyAttempted = true;
      const notified = await call('guard', 'notify', q, 'execute'); if (notified?.notifyAttempted !== true || notified.executionId !== offer.executionId) fail('READY_UNVERIFIED');
      stage = 'ready-observation'; const ready = await bounded(async signal => {
        if (!native) return driver.observeReady(scope.binding.guard, { signal });
        const v = await driver.verifyActivation(scope.binding.guard, { terminalExecution: execution, terminalPermit: permit });
        return { unit: scope.binding.guard, processAlive: true, readyAccepted: v.phaseVerified === true, activeState: 'active', subState: 'running' };
      }, 1000);
      if (!same(ready?.unit, scope.binding.guard) || ready.processAlive !== true || ready.readyAccepted !== true || ready.activeState !== 'active' || ready.subState !== 'running') fail('READY_UNVERIFIED');
      readyObserved = true;
      for (const role of ['controller', 'worker']) {
        stage = role; const current = await observation(role, null); await check('execute');
        if (current.unit !== null) {
          actionMayHaveCompleted = true;
          const ack = await bounded(signal => native ? driver.stopTerminal(scope.binding[role], { execution, permit, reason: q.reason, executionId: offer.executionId, signal }) : driver.stop(scope.binding[role], { reason: q.reason, executionId: offer.executionId, signal }), native ? 1000 : 1500);
          if (ack?.matched !== true) fail('ACTION_UNVERIFIED');
        }
        if (native) {
          // Read-only polling after ONE submission; no second stop, kill or lease change.
          const begin = budget.now(), endWall = Math.min(begin.wall + 15000, executionUntil), endMono = begin.mono + 15000000n < executionMono ? begin.mono + 15000000n : executionMono;
          while (true) {
            budget.left(endWall, endMono);
            let view;
            try { view = await bounded(signal => driver.inspect(scope.binding[role], { signal }), 1000); }
            catch (error) {
              // Only an in-flight readonly snapshot transition may be sampled again.
              // Replacement, missing evidence, timeout and manager failures still terminate.
              if (error.code !== 'WORKER_SYSTEMD_SNAPSHOT_CHANGED') throw error;
              await bounded(() => new Promise(resolve => setTimeout(resolve, 25)), 1000); continue;
            }
            if (view?.unit === null) { if (view.groupEmpty !== true || view.lastInvocationId !== scope.binding[role].invocationId) fail('EXIT_UNVERIFIED'); break; }
            if (!same(view.unit, scope.binding[role]) || view.groupEmpty !== false) fail('IDENTITY_CHANGED');
            await bounded(() => new Promise(resolve => setTimeout(resolve, 25)), 1000);
          }
        } else await observation(role, true);
        exits[role + 'ExitVerified'] = true;
        ledger.entries.find(e => e.role === role).state = 'retired'; await registry.save(ledger); await check('execute');
      }
      stage = 'persist-result'; result = summary('stopped'); await once(registry, RESULT, result); recorded = result;
      stage = 'guard-close';
      await call('guard', 'close', q, 'execute');
    } catch (error) {
      failure = terminalFailureDiagnostic(error);
      if (native && /^WORKER_[A-Z_]{1,100}$/.test(error.code || error.message)) nativeFailureCode = error.code || error.message;
      result = summary(actionMayHaveCompleted ? 'unknown' : 'not-started');
      // Failed persistence keeps the lease/claim; no success or automatic cleanup.
      try { if (!await read(registry, RESULT, true)) { await once(registry, RESULT, result); recorded = result; } } catch { /* Evidence remains incomplete. */ }
      closed = true;
    } finally { busy = false; }
    return result;
  }
  async function query(value, input) {
    authorize(value); const q = parse(eventSchema, JSON.parse(encoded(input)));
    if (!event || !same(q, event) || busy) fail('QUERY_UNVERIFIED');
    await check('observe', true); const stored = await read(registry, RESULT);
    if (stored.requestHash !== hash(q) || !recorded || !same(stored, recorded)) fail('STATE_UNVERIFIED');
    const finish = await read(registry, CLOSED, true);
    if (finish && (!closed || !finalResult || !same(finish, finalResult))) fail('STATE_UNVERIFIED');
    return finish || stored;
  }
  const execution = Object.freeze({ permit, executionId: offer.executionId, evidence: native ? 'native-adapter-local-unaccepted' : 'local-injected-only',
    ...(policy ? { cleanupPolicy: policy } : {}), deploymentReady: false,
    run(value, input) { authorize(value); return execute(input, false); },
    expire(value) { authorize(value); return execute({ executionId: offer.executionId, eventId: offer.expiryEventId, reason: 'expired' }, true); },
    query,
    async observeClosed(value) {
      authorize(value); if (busy || result?.status !== 'stopped' || closed) fail('CLOSED'); busy = true;
      try {
        stage = 'guard-exit'; await check('observe');
        if (native) {
          const start = budget.now(), cap = window?.cutoff(), observeUs = BigInt(observationMs) * 1000n;
          const until = Math.min(start.wall + 5000, budget.T + observationMs, cap ? cap.wall : Infinity);
          const baseMono = start.mono + 5000000n < budget.monoT + observeUs ? start.mono + 5000000n : budget.monoT + observeUs;
          const mono = cap && cap.mono < baseMono ? cap.mono : baseMono;
          while (true) {
            budget.left(until, mono); let v;
            try { v = await bounded(signal => driver.inspect(scope.binding.guard, { signal }), 1000, 'observe'); }
            catch (error) { if (error.code !== 'WORKER_SYSTEMD_SNAPSHOT_CHANGED') throw error; }
            if (v?.unit === null) { if (v.groupEmpty !== true || v.lastInvocationId !== scope.binding.guard.invocationId) fail('EXIT_UNVERIFIED'); break; }
            if (v && (!same(v.unit, scope.binding.guard) || v.groupEmpty !== false)) fail('IDENTITY_CHANGED');
            await bounded(() => new Promise(resolve => setTimeout(resolve, 25)), 1000, 'observe');
          }
        } else await observation('guard', true, 'observe');
        exits.guardExitVerified = true;
        const preparation = { ...summary('stopped'), released: false };
        await once(registry, FINISH, preparation);
        stage = 'finish'; ledger.entries.find(e => e.role === 'guard').state = 'retired';
        ledger.execution.state = 'complete'; await registry.save(ledger); await registry.unlock(lease); lease = null;
        await check('observe');
        const finish = { ...summary('stopped'), verified: true, released: true };
        await once(registry, CLOSED, finish); finalResult = freeze(finish); closed = true; return finalResult;
      } catch (error) { failure = terminalFailureDiagnostic(error); closed = true; return summary('unknown'); }
      finally { busy = false; }
    }
  });
  async function checkStandby() {
    if (!armed || used || closed || busy || poisoned) fail('CLOSED');
    budget.before(); await check();
  }
  productExecutions.set(execution, { registry, permit, nativeAction: native ? async (expected, action, request) => {
    if (!used || !busy || closed || !armed || poisoned || !event || !lease || !claimRecord || !notifyAttempted ||
        action === 'stop' && (!readyObserved || !['controller', 'worker'].includes(stage) || !same(expected, scope.binding[stage]) || request?.executionId !== offer.executionId || request?.reason !== event.reason) ||
        action === 'ready' && (stage !== 'ready-observation' || !same(expected, scope.binding.guard)) || !['stop', 'ready'].includes(action)) fail('PERMIT_INVALID');
    await check('execute'); await require('./worker-native-product-scope.cjs').readNativeProduct(registry);
    return true;
  } : null, inspect: async () => {
    await checkStandby();
    return freeze(clone(scope));
  }, verifyStandby: native ? async remaining => {
    await checkStandby();
    // The driver serializes queries. Use the original role bindings and keep
    // the guard in standby until the separate terminal READY exchange.
    for (const role of ['worker', 'controller', 'guard']) {
      remaining();
      await driver.verifyActivation(scope.binding[role], { phase: role === 'guard' ? 'standby' : 'running' });
    }
    remaining();
    await checkStandby();
    remaining();
  } : null });
  return execution;
}
async function verifyNativeTerminalAction(registry, execution, permit, expected, action, request) {
  const entry = productExecutions.get(execution);
  if (!entry || entry.registry !== registry || entry.permit !== permit || !entry.nativeAction) fail('PERMIT_INVALID');
  return entry.nativeAction(expected, action, request);
}
module.exports = { isNativeTerminalExecution: (registry, execution, permit) => { const e = productExecutions.get(execution); return !!e && e.registry === registry && e.permit === permit && !!e.nativeAction; }, verifyNativeTerminalAction, prepareNativeTerminalExecution, createTerminalLabDriver, prepareTerminalExecution, startTerminalRole,
  inspectTerminalProductExecution, verifyNativeProductStandby, isTerminalProductRole, inspectTerminalProductRole };
