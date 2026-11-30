'use strict';
// Explicit private control of an EXISTING original-owner session. No startup,
// adoption, unit command, Jobs backend, remote MCP tool or reconstructed permit.
const fs = require('node:fs/promises'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto');
const { constants } = require('node:fs');
const { isDeepStrictEqual: same } = require('node:util');
const { z } = require('zod');
const { OFFER, readPrivate, writePrivate, key, hash, live, offerSchema } = require('./worker-product-scope.cjs');
const { processIdentity, activeJobRowsSchema } = require('./worker-prototype.cjs');
const { socketIdentity } = require('./worker-product-wire.cjs');
const { isLocalProductSession } = require('./worker-product.cjs');
const { terminalFailureSchema } = require('./worker-terminal-diagnostics.cjs');
const DESCRIPTOR = 'owner-maintenance.json', CLOSED = 'owner-maintenance-closed.json', ROUTE = '/owner-maintenance';
const ACK = 'I_UNDERSTAND_LOCAL_OWNER_MAINTENANCE', LIMIT = 16384, MAX_OPERATIONS = 16;
const RECEIVE_MS = 1000, RESPONSE_MS = 1000;
const CLIENT_IO_MS = 1500;
const WAIT_EXPIRED = 'OWNER_MAINTENANCE_WAIT_EXPIRED';
const RECEIPT_LIMIT = 262144;
const receiptPins = new WeakMap();
const fail = code => { throw Object.assign(new Error(code), { code }); };
const readDiagnosticSchema = z.object({
  stage: z.enum(['descriptor', 'receipt', 'connection', 'binding', 'wait']),
  reason: z.enum(['unavailable', 'unverified', 'failed', 'expired'])
}).strict();
function readDiagnostic(error) {
  if (error?.code === WAIT_EXPIRED) return { stage: 'wait', reason: 'expired' };
  const parsed = readDiagnosticSchema.safeParse(error?.readDiagnostic);
  return parsed.success ? parsed.data : { stage: 'descriptor', reason: 'unverified' };
}
async function readAt(stage, task) {
  try { return await task(); }
  catch (error) {
    if (!error.readDiagnostic) error.readDiagnostic = { stage,
      reason: error.code === 'ENOENT' ? 'unavailable' : stage === 'connection' ? 'failed' : 'unverified' };
    throw error;
  }
}
function remainingWait(deadline, maxMs) {
  if (deadline === undefined) return maxMs;
  const left = deadline - process.hrtime.bigint();
  if (left <= 0n) fail(WAIT_EXPIRED);
  return Math.min(maxMs, Number((left + 999999n) / 1000000n));
}
async function withinWait(deadline, read) {
  if (deadline === undefined) return read();
  const ms = remainingWait(deadline, Infinity);
  let timer;
  try {
    const expired = new Promise((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error(WAIT_EXPIRED), { code: WAIT_EXPIRED })), ms);
    });
    const value = await Promise.race([expired, read()]);
    remainingWait(deadline, 0);
    return value;
  } catch (error) {
    remainingWait(deadline, 0);
    throw error;
  } finally { clearTimeout(timer); }
}
const uuid = z.string().uuid(), digits = z.string().regex(/^\d+$/), digest = z.string().regex(/^[a-f0-9]{64}$/);
const identity = z.object({ pid: z.number().int().positive(), bootId: uuid, startTime: digits }).strict();
const bindingSchema = z.object({ controlId: uuid, sessionId: uuid, executionId: uuid, workerRuntimeInstanceId: uuid,
  deadline: z.string().datetime(), owner: identity }).strict();
const descriptorSchema = z.object({ version: z.literal(1), binding: bindingSchema, secret: digest,
  socketName: z.string().regex(/^om-[a-f0-9]{16}\.sock$/), socket: z.object({ dev: digits, ino: digits }).strict(),
  directory: z.object({ dev: digits, ino: digits }).strict() }).strict();
const requestSchema = z.object({ version: z.literal(1), binding: bindingSchema,
  action: z.enum(['status', 'result', 'handoff', 'stop', 'active-jobs']), operationId: uuid.optional(),
  expectedRuntimeInstanceId: uuid.optional(), expectedEpoch: z.number().int().positive().optional(),
  reason: z.enum(['stop', 'panic']).optional(), ack: z.literal(ACK).optional() }).strict().refine(q => {
  if (['status', 'active-jobs'].includes(q.action)) return Object.keys(q).length === 3;
  if (q.action === 'result') return Object.keys(q).length === 4 && !!q.operationId;
  if (q.action === 'handoff') return Object.keys(q).length === 7 && !!q.operationId && !!q.expectedRuntimeInstanceId && !!q.expectedEpoch && q.ack === ACK;
  return Object.keys(q).length === 6 && !!q.operationId && !!q.reason && q.ack === ACK;
});
const failureSchema = z.object({ version: z.literal(1), handoffSemantics: z.literal('owner-child-replace'),
  sessionId: uuid, executionId: uuid, workerRuntimeInstanceId: uuid, deadline: z.string().datetime(),
  operationAccepted: z.boolean(), stage: z.enum(['admission', 'scope', 'archive-lock', 'replacement', 'verification']),
  reason: z.enum(['busy', 'closing', 'refused']), productFailureStep: z.enum(['scope', 'child-close', 'child-ready', 'child-scope', 'child-start', 'child-verify']),
  authorizationState: z.enum(['expired', 'revoked', 'changed', 'unverified']),
  cleanup: z.object({ phase: z.enum(['closed', 'unverified', 'pending', 'not-requested']), status: z.enum(['stopped', 'unknown', 'not-started', 'pending', 'not-requested', 'unverified']),
    requestedReason: z.enum(['stop', 'panic', 'expired', 'revoked']).nullable(), verified: z.boolean(),
    controllerExitVerified: z.boolean(), workerExitVerified: z.boolean(), guardExitVerified: z.boolean(),
    failure: terminalFailureSchema.nullable(), nativeFailureCode: z.string().regex(/^WORKER_TERMINAL_[A-Z_]+$/).nullable() }).strip(),
  originalJobs: z.object({ state: z.enum(['stopped', 'unknown']), evidence: z.enum(['original-worker-exit', 'unverified']) }).strip(),
  automaticReplay: z.literal(false), grantsPermissions: z.literal(false) }).strip();
const childSchema = z.object({ runtimeInstanceId: uuid, processIdentity: identity, epoch: z.number().int().positive() }).strip();
const handoffSchema = z.object({ version: z.literal(1), handoffSemantics: z.literal('owner-child-replace'), sessionId: uuid, executionId: uuid,
  workerRuntimeInstanceId: uuid, deadline: z.string().datetime(), previousMcp: childSchema, currentMcp: childSchema,
  oldMcpExitVerified: z.literal(true), archiveLockPreserved: z.literal(true), controllerUnitReplaced: z.literal(false) }).strip();
const terminalSchema = z.object({ status: z.enum(['not-started', 'unknown', 'stopped']), verified: z.boolean(),
  released: z.boolean().optional(), controllerExitVerified: z.boolean(), workerExitVerified: z.boolean(), guardExitVerified: z.boolean(),
  readyObserved: z.boolean(), nativeFailureCode: z.string().regex(/^WORKER_[A-Z_]{1,100}$/).optional(),
  failure: terminalFailureSchema.optional() }).strip();
const snapshotSchema = z.object({ phase: z.enum(['open', 'closed', 'unverified', 'pending']),
  runtimeInstanceId: uuid.optional(), workerRuntimeInstanceId: uuid.optional(), port: z.number().int().min(1).max(65535).optional(),
  epoch: z.number().int().positive().optional(), mcpProcessIdentity: identity.optional(),
  maintenanceHandoff: handoffSchema.optional(), maintenanceFailure: failureSchema.optional(), terminal: terminalSchema.optional() }).strip();
const codes = ['OWNER_MAINTENANCE_UNVERIFIED', 'OWNER_MAINTENANCE_BUSY', 'OWNER_MAINTENANCE_CLOSING',
  'OWNER_MAINTENANCE_STALE_MCP', 'OWNER_MAINTENANCE_EXPIRED', 'OWNER_MAINTENANCE_CONFLICT',
  'OWNER_MAINTENANCE_LIMIT', 'OWNER_MAINTENANCE_UNKNOWN_OPERATION', 'OWNER_MAINTENANCE_SESSION_REFUSED', 'OWNER_MAINTENANCE_CLEANUP_UNVERIFIED',
  'OWNER_ACTIVE_JOBS_UNVERIFIED'];
const activeJobsSchema = z.object({ runtimeInstanceId: uuid, epoch: z.number().int().positive(), jobs: activeJobRowsSchema }).strict();
const closeStages = ['e2', 'session-resources', 'operation-results', 'control-cleanup', 'receipt-publication'];
const ownerOutcomeSchema = z.object({ phase: z.enum(['closed', 'unverified']), reason: z.enum(['stop', 'panic', 'expired', 'revoked']),
  sessionResourceCleanupVerified: z.boolean(), controlCleanupVerified: z.boolean(), operationResultsVerified: z.boolean(),
  terminalCleanupVerified: z.boolean().optional(), failureStages: z.array(z.enum(closeStages)).max(closeStages.length).optional() }).strict();
function terminalCleanupVerified(result) {
  const terminal = result?.terminal;
  return terminal?.status === 'stopped' && terminal.verified && terminal.released === true &&
    ['controllerExitVerified', 'workerExitVerified', 'guardExitVerified', 'readyObserved'].every(key => terminal[key] === true);
}
function cleanupStages(outcome) {
  return [
    ['e2', outcome.terminalCleanupVerified],
    ['session-resources', outcome.sessionResourceCleanupVerified],
    ['operation-results', outcome.operationResultsVerified],
    ['control-cleanup', outcome.controlCleanupVerified]
  ].filter(([, verified]) => !verified).map(([stage]) => stage);
}
const responseSchema = z.object({ version: z.literal(1), binding: bindingSchema,
  status: z.enum(['complete', 'pending', 'failed', 'refused', 'busy', 'unknown']), operationId: uuid.optional(),
  action: z.enum(['handoff', 'stop']).optional(), code: z.enum(codes).optional(),
  result: snapshotSchema.optional(), maintenanceFailure: failureSchema.optional(),
  ownerOutcome: ownerOutcomeSchema.optional(), evidence: z.literal('saved-owner-outcome').optional(),
  activeJobs: activeJobsSchema.optional(),
  admitted: z.literal(false), deploymentReady: z.literal(false), automaticReplay: z.literal(false) }).strict();
const savedResponseSchema = responseSchema.omit({ activeJobs: true });
const receiptSchema = z.object({ version: z.literal(1), binding: bindingSchema, productOfferHash: digest,
  directory: z.object({ dev: digits, ino: digits }).strict(), final: savedResponseSchema,
  operations: z.array(savedResponseSchema).max(MAX_OPERATIONS + 1) }).strict();
const inode = s => ({ dev: String(s.dev), ino: String(s.ino) });
async function privateDirectory(directory, expected) {
  if (!path.isAbsolute(directory) || path.resolve(directory) !== directory) fail('OWNER_MAINTENANCE_UNVERIFIED');
  const s = await fs.lstat(directory);
  if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== process.getuid() || (s.mode & 0o777) !== 0o700 ||
      await fs.realpath(directory) !== directory || expected && !same(inode(s), expected)) fail('OWNER_MAINTENANCE_UNVERIFIED');
  return inode(s);
}
async function readDescriptor(descriptorPath, { allowClosing = false } = {}) {
  if (!path.isAbsolute(descriptorPath || '') || path.resolve(descriptorPath) !== descriptorPath || path.basename(descriptorPath) !== DESCRIPTOR)
    fail('OWNER_MAINTENANCE_UNVERIFIED');
  const directory = path.dirname(descriptorPath), pin = await privateDirectory(directory);
  const descriptorPin = inode(await fs.lstat(descriptorPath));
  const descriptor = descriptorSchema.parse(await readPrivate(directory, DESCRIPTOR, { limit: LIMIT }));
  if (!same(pin, descriptor.directory) || !same(descriptorPin, inode(await fs.lstat(descriptorPath)))) fail('OWNER_MAINTENANCE_UNVERIFIED');
  await live(descriptor.binding.owner);
  const file = path.join(directory, descriptor.socketName);
  try {
    if (!same(await socketIdentity(file), descriptor.socket)) fail('OWNER_MAINTENANCE_UNVERIFIED');
  } catch (error) {
    if (allowClosing && error.code === 'ENOENT') return { directory, file, descriptor, descriptorPin, socketMissing: true };
    throw error;
  }
  return { directory, file, descriptor, descriptorPin };
}
const errorCode = error => codes.includes(error?.code) ? error.code : 'OWNER_MAINTENANCE_SESSION_REFUSED';
const diagnostic = value => { const p = failureSchema.safeParse(value); return p.success ? p.data : undefined; };

async function startOwnerMaintenance({ registry, session, keepAlive = false } = {}) {
  if (!isLocalProductSession(registry, session) || typeof keepAlive !== 'boolean') fail('OWNER_MAINTENANCE_UNVERIFIED');
  const directory = registry.directory, dir = await privateDirectory(directory);
  const offer = offerSchema.parse(await readPrivate(directory, OFFER));
  if (offer.sessionId !== session.sessionId || !same(offer.owner, key(await processIdentity())) || offer.deadline !== registry.context.deadline ||
      offer.contextHash !== hash(registry.context)) fail('OWNER_MAINTENANCE_UNVERIFIED');
  const initial = await session.status();
  if (initial.phase !== 'open' || Date.now() >= Date.parse(offer.deadline)) fail('OWNER_MAINTENANCE_EXPIRED');
  const binding = { controlId: crypto.randomUUID(), sessionId: offer.sessionId, executionId: offer.executionId,
    workerRuntimeInstanceId: registry.context.workerRuntimeInstanceId, deadline: offer.deadline, owner: offer.owner };
  const descriptorPath = path.join(directory, DESCRIPTOR), socketName = 'om-' + crypto.randomBytes(8).toString('hex') + '.sock';
  const file = path.join(directory, socketName), secret = crypto.randomBytes(32).toString('hex');
  if (Buffer.byteLength(file) > 100) fail('OWNER_MAINTENANCE_UNVERIFIED');
  // No takeover or unlink of stale/existing owner descriptors.
  try { await fs.lstat(descriptorPath); fail('OWNER_MAINTENANCE_CONFLICT'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  try { await fs.lstat(path.join(directory, CLOSED)); fail('OWNER_MAINTENANCE_CONFLICT'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  let descriptor, descriptorPin, socket, closed = false, closePromise, handoffId, stopId;
  let bindHandle, bindDirectoryPin, bindDirectoryUnlinked = false;
  const bindDirectory = path.join(directory, '.om-' + crypto.randomBytes(8).toString('hex'));
  let lastOpen = snapshotSchema.parse(initial);
  let statusQuery, readingJobs = false;
  let finishing = false, finishPromise;
  const operations = new Map();
  const base = value => ({ version: 1, binding, ...value, admitted: false, deploymentReady: false, automaticReplay: false });
  const operationView = op => base({ operationId: op.request.operationId, action: op.request.action, status: op.status,
    ...(op.result ? { result: op.result } : {}), ...(op.code ? { code: op.code } : {}), ...(op.failure ? { maintenanceFailure: op.failure } : {}) });
  // Hosted stop is not final until the listener and receipt have finished.
  // Keep the internal operation settled so finish() can drain it.
  const liveOperationView = op => keepAlive && op.request.action === 'stop'
    ? base({ operationId: op.request.operationId, action: 'stop', status: 'pending' })
    : operationView(op);
  const stopPending = () => (keepAlive && finishing) || (stopId && (keepAlive || operations.get(stopId).status === 'pending'));
  async function check() {
    if (closed || !descriptor) fail('OWNER_MAINTENANCE_UNVERIFIED');
    await privateDirectory(directory, dir);
    if (!same(inode(await fs.lstat(descriptorPath)), descriptorPin) || !same(await readPrivate(directory, DESCRIPTOR, { limit: LIMIT }), descriptor) ||
        !same(await readPrivate(directory, OFFER), offer) || hash(registry.context) !== offer.contextHash ||
        !same(await socketIdentity(file), socket)) fail('OWNER_MAINTENANCE_UNVERIFIED');
  }
  async function dispatch(q) {
    if (q.action === 'active-jobs') {
      const unknown = () => base({ status: 'unknown', code: 'OWNER_ACTIVE_JOBS_UNVERIFIED' });
      if (readingJobs || handoffId || stopId || finishing) return unknown();
      readingJobs = true;
      try {
        const activeJobs = activeJobsSchema.parse(await session.activeJobs());
        await check();
        if (handoffId || stopId || finishing || Date.now() >= Date.parse(binding.deadline)) return unknown();
        return base({ status: 'complete', activeJobs });
      } catch { return unknown(); }
      finally { readingJobs = false; }
    }
    if (q.action === 'result') {
      const op = operations.get(q.operationId); if (!op) fail('OWNER_MAINTENANCE_UNKNOWN_OPERATION'); return liveOperationView(op);
    }
    if (q.action === 'status') {
      if (handoffId && !stopId) return base({ status: 'busy', operationId: handoffId });
      if (stopPending()) return base({ status: 'pending', ...(stopId ? { operationId: stopId } : {}) });
      // Closing status() can wait for E2. Share one read, return pending within
      // the transport timeout, and never substitute a cached open snapshot.
      const pending = Symbol('pending'); let timer;
      statusQuery ||= session.status().then(value => snapshotSchema.parse(value)).finally(() => { statusQuery = null; });
      let result;
      try { result = await Promise.race([statusQuery, new Promise(resolve => { timer = setTimeout(() => resolve(pending), 100); })]); }
      finally { clearTimeout(timer); }
      if (stopPending()) return base({ status: 'pending', ...(stopId ? { operationId: stopId } : {}) });
      if (handoffId && !stopId) return base({ status: 'busy', operationId: handoffId });
      if (result === pending) return base({ status: 'pending' });
      if (keepAlive && result.phase !== 'open') return base({ status: 'pending' });
      if (result.phase === 'open') lastOpen = result;
      return base({ status: 'complete', result });
    }
    const old = operations.get(q.operationId);
    if (old) { if (!same(old.request, q)) fail('OWNER_MAINTENANCE_CONFLICT'); return liveOperationView(old); }
    if (finishing) fail('OWNER_MAINTENANCE_CLOSING');
    if (Date.now() >= Date.parse(binding.deadline)) fail('OWNER_MAINTENANCE_EXPIRED');
    if (stopId) fail('OWNER_MAINTENANCE_CLOSING');
    if (q.action === 'handoff' && handoffId) fail('OWNER_MAINTENANCE_BUSY');
    // A bounded history must never consume the one original termination slot.
    if (q.action === 'handoff' && operations.size >= MAX_OPERATIONS) fail('OWNER_MAINTENANCE_LIMIT');
    const op = { request: q, status: 'pending' }; operations.set(q.operationId, op);
    if (q.action === 'handoff') handoffId = q.operationId; else stopId = q.operationId;
    // Reserve before any await. A stop can preempt the original handoff, while
    // status/result never submit an action. No action replay on lost ACK.
    op.done = (async () => {
      try {
        if (q.action === 'handoff') {
          // A scope failure must still go through the original handoff's
          // refusal/cleanup path. Cached identity is ONLY a stale-request guard,
          // never returned as evidence that a failed status is still open.
          let state = lastOpen;
          try { const current = await session.status(); if (current.phase === 'open') state = lastOpen = snapshotSchema.parse(current); } catch { /* Original handoff verifies and refuses below. */ }
          if (state.runtimeInstanceId !== q.expectedRuntimeInstanceId || state.epoch !== q.expectedEpoch) fail('OWNER_MAINTENANCE_STALE_MCP');
          if (stopId) fail('OWNER_MAINTENANCE_CLOSING');
        }
        const result = await (q.action === 'handoff' ? session.handoff() : session.stop(q.reason));
        op.result = snapshotSchema.parse(result); if (op.result.phase === 'open') lastOpen = op.result; op.status = 'complete';
        if (q.action === 'stop' && op.result.phase !== 'closed') { op.status = 'failed'; op.code = 'OWNER_MAINTENANCE_CLEANUP_UNVERIFIED'; }
      } catch (error) {
        const code = errorCode(error), failure = diagnostic(error.maintenanceFailure);
        let result;
        try { result = snapshotSchema.parse(await session.status()); } catch { /* Unknown is not promoted to a cached open state. */ }
        // Publish the final state LAST: a failed reply is stable, including the
        // original status/cleanup read, and no longer holds the busy latch.
        Object.assign(op, { code, failure, ...(result ? { result } : {}), status: 'failed' });
      } finally { if (handoffId === q.operationId) handoffId = null; }
    })();
    return liveOperationView(op);
  }
  // Track accepted sockets, including connections that have not produced an
  // HTTP request yet. An inactivity timeout alone resets on each byte.
  const connections = new Map();
  const server = http.createServer(async (req, res) => {
    const connection = connections.get(req.socket);
    if (!connection || connection.started) { req.socket.destroy(); return; }
    connection.started = true;
    const send = value => {
      if (res.destroyed || req.socket.destroyed) return;
      const text = JSON.stringify(responseSchema.parse(value));
      if (Buffer.byteLength(text) > LIMIT) { res.writeHead(413).end(); return; }
      res.writeHead(200, { 'content-type': 'application/json', connection: 'close' }).end(text);
    };
    try {
      const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
      if (req.method !== 'POST' || req.url !== ROUTE || req.headers.origin || req.headers['transfer-encoding'] || !token ||
          !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(secret))) fail('OWNER_MAINTENANCE_UNVERIFIED');
      await check();
      const buffers = []; let length = 0;
      for await (const b of req) { length += b.length; if (length > 4096) fail('OWNER_MAINTENANCE_UNVERIFIED'); buffers.push(b); }
      const q = requestSchema.parse(JSON.parse(Buffer.concat(buffers).toString('utf8')));
      if (!same(q.binding, binding)) fail('OWNER_MAINTENANCE_UNVERIFIED');
      await check();
      // Also check the monotonic deadline here in case the event loop delayed
      // the timer. Do not admit a half-received or abandoned mutation.
      if (closed || req.socket.destroyed || process.hrtime.bigint() >= connection.receiveBy) {
        req.socket.destroy(); return;
      }
      clearTimeout(connection.timer);
      connection.timer = setTimeout(() => req.socket.destroy(), RESPONSE_MS);
      connection.timer.unref();
      // The response timer only owns the socket. Once admitted, the original
      // operation keeps its own authority and remains queryable by ID.
      send(await dispatch(q));
    } catch (error) { send(base({ status: 'refused', code: codes.includes(error?.code) ? error.code : 'OWNER_MAINTENANCE_UNVERIFIED' })); }
  });
  server.prependListener('connection', socket => {
    const receiveBy = process.hrtime.bigint() + BigInt(RECEIVE_MS) * 1000000n;
    const timer = setTimeout(() => socket.destroy(), RECEIVE_MS);
    timer.unref();
    const state = { receiveBy, timer, started: false };
    connections.set(socket, state);
    socket.once('close', () => { clearTimeout(state.timer); connections.delete(socket); });
  });
  server.requestTimeout = server.headersTimeout = RECEIVE_MS; server.maxConnections = 4;
  async function close() {
    return closePromise ||= (async () => {
      closed = true; process.off('beforeExit', beforeExit);
      const errors = [], attempt = async task => { try { await task(); } catch (error) { errors.push(error); } };
      await attempt(async () => {
        const stopped = new Promise((resolve, reject) => server.close(e => e && e.code !== 'ERR_SERVER_NOT_RUNNING' ? reject(e) : resolve()));
        for (const connection of connections.keys()) connection.destroy();
        await stopped;
      });
      await attempt(async () => {
        if (!socket) return;
        let current; try { current = await socketIdentity(file); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
        if (!same(current, socket)) fail('OWNER_MAINTENANCE_UNVERIFIED');
        await fs.unlink(file);
      });
      // Keep this FD until libuv has finished closing: its remembered pipe path
      // resolves ONLY inside our now-unlinked bind directory, never at a user's
      // replacement of the published socket. libuv otherwise unlinks by name.
      await attempt(async () => { await bindHandle?.close(); });
      await attempt(async () => {
        if (!bindDirectoryPin || bindDirectoryUnlinked) return;
        await privateDirectory(bindDirectory, bindDirectoryPin); await fs.rmdir(bindDirectory);
      });
      await attempt(async () => {
        if (!descriptorPin) return;
        if (!same(inode(await fs.lstat(descriptorPath)), descriptorPin) || !same(await readPrivate(directory, DESCRIPTOR, { limit: LIMIT }), descriptor))
          fail('OWNER_MAINTENANCE_UNVERIFIED');
        await fs.unlink(descriptorPath);
      });
      if (errors.length) throw new AggregateError(errors, 'OWNER_MAINTENANCE_CLOSE_UNVERIFIED');
    })();
  }
  const beforeExit = () => { void close().catch(() => process.stderr.write('OWNER_MAINTENANCE_CLOSE_UNVERIFIED\n')); };
  async function finish() {
    return finishPromise ||= (async () => {
      const notice = await session.completion;
      finishing = true;
      // E2 has finished. Drain local RPC bookkeeping for at most the existing
      // transport timeout; a stuck handoff cannot hold the host indefinitely.
      let timer;
      const drain = Promise.all([...operations.values()].map(op => op.done));
      let operationResultsVerified;
      try { operationResultsVerified = await Promise.race([drain.then(() => true, () => false), new Promise(resolve => { timer = setTimeout(() => resolve(false), 1000); })]); }
      finally { clearTimeout(timer); }
      let controlCleanupVerified = true;
      try { await close(); } catch { controlCleanupVerified = false; }
      const result = snapshotSchema.parse(await session.status());
      const facts = { reason: notice.reason, terminalCleanupVerified: terminalCleanupVerified(result),
        sessionResourceCleanupVerified: notice.resourceCleanupVerified, controlCleanupVerified, operationResultsVerified };
      const failureStages = cleanupStages(facts);
      const verified = result.phase === 'closed' && failureStages.length === 0;
      const final = base({ status: verified ? 'complete' : 'failed', result,
        ...(!verified ? { code: 'OWNER_MAINTENANCE_CLEANUP_UNVERIFIED' } : {}),
        ownerOutcome: { phase: verified ? 'closed' : 'unverified', ...facts, failureStages } });
      try {
        const receipt = receiptSchema.parse({ version: 1, binding, directory: dir, productOfferHash: hash(offer), final,
          operations: [...operations.values()].map(op => op.status !== 'pending' ? operationView(op) :
            base({ operationId: op.request.operationId, action: op.request.action, status: 'failed', code: 'OWNER_MAINTENANCE_SESSION_REFUSED' })) });
        await publishReceipt(directory, dir, receipt);
      } catch {
        return structuredClone({ ...final, status: 'failed', code: 'OWNER_MAINTENANCE_CLEANUP_UNVERIFIED', receiptPublished: false,
          ownerOutcome: { ...facts, phase: 'unverified', failureStages: [...failureStages, 'receipt-publication'] } });
      }
      return structuredClone({ ...final, receiptPublished: true });
    })();
  }
  try {
    await fs.mkdir(bindDirectory, { mode: 0o700 }); bindDirectoryPin = await privateDirectory(bindDirectory);
    bindHandle = await fs.open(bindDirectory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    if (!same(inode(await bindHandle.stat()), bindDirectoryPin)) fail('OWNER_MAINTENANCE_UNVERIFIED');
    const bindPath = '/proc/self/fd/' + bindHandle.fd + '/s';
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(bindPath, resolve); });
    await fs.chmod(bindPath, 0o600); socket = await socketIdentity(bindPath);
    // link() is exclusive: unlike rename(), it cannot overwrite an existing
    // user artifact even if a name appears between our checks and publication.
    await fs.link(bindPath, file); await fs.unlink(bindPath); await fs.rmdir(bindDirectory); bindDirectoryUnlinked = true;
    descriptor = { version: 1, binding, secret, socketName, socket, directory: dir };
    await writePrivate(directory, DESCRIPTOR, descriptor, { once: true }); descriptorPin = inode(await fs.lstat(descriptorPath));
    if (!keepAlive) server.unref(); process.once('beforeExit', beforeExit); await check();
    return Object.freeze({ descriptorPath, close, finish });
  } catch (error) { await close(); throw error; }
}

// Immutable runtime outcome only. link() publishes a complete file without
// overwriting an existing receipt. No credentials, replay envelope or permit.
async function publishReceipt(directory, pin, value) {
  await privateDirectory(directory, pin);
  const text = JSON.stringify(value); if (Buffer.byteLength(text) > RECEIPT_LIMIT) fail('OWNER_MAINTENANCE_UNVERIFIED');
  const name = '.owner-result-' + crypto.randomUUID();
  const parent = await fs.open(directory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  const anchored = '/proc/self/fd/' + parent.fd;
  const temporary = path.join(anchored, name), target = path.join(anchored, CLOSED);
  let owned, written, linked = false;
  const verifyEntry = async (file, links) => {
    const st = await fs.lstat(file, { bigint: true });
    if (!st.isFile() || st.uid !== BigInt(process.getuid()) || (st.mode & 0o777n) !== 0o600n ||
        !same(inode(st), inode(written)) || st.size !== written.size || st.mtimeNs !== written.mtimeNs ||
        st.nlink !== BigInt(links)) fail('OWNER_MAINTENANCE_UNVERIFIED');
  };
  try {
    if (!same(inode(await parent.stat()), pin)) fail('OWNER_MAINTENANCE_UNVERIFIED');
    // Open through the pinned directory so pathname replacement cannot send
    // either the file or the directory sync to a different directory.
    const handle = await fs.open(temporary, 'wx', 0o600);
    try {
      owned = inode(await handle.stat());
      await handle.writeFile(text);
      await handle.sync();
      written = await handle.stat({ bigint: true });
    } finally { await handle.close(); }
    await privateDirectory(directory, pin);
    await verifyEntry(temporary, 1);
    await fs.link(temporary, target);
    linked = true;
    await verifyEntry(target, 2);
    // The target name and the prior descriptor removal must be durable
    // before readers can see a single-link receipt. If sync fails, leave
    // both links in place so a fresh reader still rejects the receipt.
    await parent.sync();
    await privateDirectory(directory, pin);
    await verifyEntry(target, 2);
    await verifyEntry(temporary, 2);
    await fs.unlink(temporary);
    await verifyEntry(target, 1);
    await privateDirectory(directory, pin);
  } finally {
    try {
      // After link publication, the staging name is also the read barrier.
      // Before publication, clean up only the staging inode we created.
      if (!linked && owned) {
        if (!same(inode(await fs.lstat(temporary)), owned)) fail('OWNER_MAINTENANCE_UNVERIFIED');
        await fs.unlink(temporary);
      }
    } finally { await parent.close(); }
  }
}
async function readClosed(descriptorPath, expected, { waitForPublication = false, deadline, waitForReceipt = false, closing } = {}) {
  if (!path.isAbsolute(descriptorPath || '') || path.resolve(descriptorPath) !== descriptorPath || path.basename(descriptorPath) !== DESCRIPTOR)
    fail('OWNER_MAINTENANCE_UNVERIFIED');
  const directory = path.dirname(descriptorPath);
  const publicationEnd = waitForPublication && waitForReceipt && deadline !== undefined
    ? deadline : process.hrtime.bigint() + BigInt(waitForPublication ? CLIENT_IO_MS : 0) * 1000000n;
  async function pause(error) {
    remainingWait(deadline, 0);
    const left = publicationEnd - process.hrtime.bigint();
    if (left <= 0n) throw error;
    const delay = remainingWait(deadline, Math.min(25, Number((left + 999999n) / 1000000n)));
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  while (true) {
    remainingWait(deadline, 0);
    const pin = await privateDirectory(directory);
    let present;
    try { present = await fs.lstat(descriptorPath); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (present) {
      // The endpoint closes its socket before removing the descriptor. A
      // reconnecting reader may wait for the exact descriptor it already
      // verified, but must not bypass a replacement or unsafe descriptor.
      if (!closing || !same(pin, closing.descriptor.directory) || !same(inode(present), closing.descriptorPin))
        fail('OWNER_MAINTENANCE_UNVERIFIED');
      let currentDescriptor, currentPin;
      try {
        currentDescriptor = await readPrivate(directory, DESCRIPTOR, { limit: LIMIT });
        currentPin = inode(await fs.lstat(descriptorPath));
      }
      catch (error) {
        // Removal between stat and open is the transition we are waiting for.
        if (error.code !== 'ENOENT') throw error;
        await pause(error);
        continue;
      }
      if (!same(currentDescriptor, closing.descriptor) || !same(currentPin, closing.descriptorPin))
        fail('OWNER_MAINTENANCE_UNVERIFIED');
      await pause(new Error('OWNER_MAINTENANCE_UNVERIFIED'));
      continue;
    }
    let receipt, receiptStat, publicationTransition = false;
    try {
      const before = await fs.lstat(path.join(directory, CLOSED));
      if (before.isFile() && before.uid === process.getuid() && (before.mode & 0o777) === 0o600 && before.nlink === 2) {
        publicationTransition = true; fail('OWNER_MAINTENANCE_UNVERIFIED');
      }
      receipt = receiptSchema.parse(await readPrivate(directory, CLOSED, { limit: RECEIPT_LIMIT }));
      receiptStat = await fs.lstat(path.join(directory, CLOSED));
      if (!same(inode(before), inode(receiptStat)) || before.mtimeMs !== receiptStat.mtimeMs || before.ctimeMs !== receiptStat.ctimeMs)
        fail('OWNER_MAINTENANCE_UNVERIFIED');
    }
    catch (e) {
      // A receipt with a staging link may be awaiting directory sync or may
      // have failed publication. It is unreadable in either case.
      let publishing = publicationTransition;
      if (waitForPublication) {
        try { const st = await fs.lstat(path.join(directory, CLOSED)); publishing ||= st.isFile() && st.uid === process.getuid() && (st.mode & 0o777) === 0o600 && st.nlink === 2; }
        catch (statError) { if (statError.code !== 'ENOENT') throw statError; }
      }
      if (e.code !== 'ENOENT' && !publishing) throw e;
      e.readDiagnostic = { stage: 'receipt', reason: 'unavailable' };
      await pause(e);
      continue;
    }
    const offer = offerSchema.parse(await readPrivate(directory, OFFER));
    const owner = await readPrivate(directory, 'launch-owner.json', { limit: 65536 });
    const b = receipt.binding;
    if (!same(pin, receipt.directory) || hash(offer) !== receipt.productOfferHash || offer.contextHash !== hash(owner.context) ||
        b.workerRuntimeInstanceId !== owner.context.workerRuntimeInstanceId || b.sessionId !== offer.sessionId || b.executionId !== offer.executionId ||
        b.deadline !== offer.deadline || !same(b.owner, offer.owner) || expected && !same(b, expected) ||
        !same(receipt.final.binding, b) || !receipt.final.ownerOutcome || receipt.final.result?.phase === 'open' ||
        receipt.operations.some(op => !same(op.binding, b) || !op.operationId || !['complete', 'failed'].includes(op.status)) ||
        new Set(receipt.operations.map(op => op.operationId)).size !== receipt.operations.length)
      await readAt('binding', () => fail('OWNER_MAINTENANCE_UNVERIFIED'));
    const closed = receipt.final.ownerOutcome.phase === 'closed';
    const outcome = receipt.final.ownerOutcome;
    if (outcome.terminalCleanupVerified !== undefined || outcome.failureStages !== undefined) {
      if (outcome.terminalCleanupVerified !== terminalCleanupVerified(receipt.final.result) ||
          !same(outcome.failureStages, cleanupStages(outcome)) || closed !== (outcome.failureStages.length === 0))
        fail('OWNER_MAINTENANCE_UNVERIFIED');
    }
    if (closed !== (receipt.final.status === 'complete' && receipt.final.result?.phase === 'closed' &&
        receipt.final.ownerOutcome.sessionResourceCleanupVerified && receipt.final.ownerOutcome.controlCleanupVerified &&
        receipt.final.ownerOutcome.operationResultsVerified)) fail('OWNER_MAINTENANCE_UNVERIFIED');
    if (closed && (!receipt.final.result.terminal?.verified || !receipt.final.result.terminal?.released ||
        !['controllerExitVerified', 'workerExitVerified', 'guardExitVerified', 'readyObserved'].every(k => receipt.final.result.terminal[k] === true)) ||
        !closed && (receipt.final.status !== 'failed' || receipt.final.code !== 'OWNER_MAINTENANCE_CLEANUP_UNVERIFIED')) fail('OWNER_MAINTENANCE_UNVERIFIED');
    receiptPins.set(receipt, { ...inode(receiptStat), mtimeMs: receiptStat.mtimeMs, ctimeMs: receiptStat.ctimeMs, digest: hash(receipt) });
    return receipt;
  }
}
function closedReply(receipt, q) {
  if (q.action === 'active-jobs') return { version: 1, binding: structuredClone(receipt.binding), status: 'unknown',
    code: 'OWNER_ACTIVE_JOBS_UNVERIFIED', admitted: false, deploymentReady: false, automaticReplay: false };
  const value = q.action === 'status' ? receipt.final : q.action === 'result' ? receipt.operations.find(op => op.operationId === q.operationId) : null;
  if (value) return { ...structuredClone(value), evidence: 'saved-owner-outcome', ownerOutcome: structuredClone(receipt.final.ownerOutcome) };
  return { version: 1, binding: structuredClone(receipt.binding), status: 'refused', code: q.action === 'result' ? 'OWNER_MAINTENANCE_UNKNOWN_OPERATION' : 'OWNER_MAINTENANCE_CLOSING',
    evidence: 'saved-owner-outcome', ownerOutcome: structuredClone(receipt.final.ownerOutcome), admitted: false, deploymentReady: false, automaticReplay: false };
}

async function connectOwnerMaintenance(descriptorPath, { deadline, waitForReceipt = false } = {}) {
  let initial, saved;
  await withinWait(deadline, async () => {
    try {
      initial = await readAt('descriptor', () => readDescriptor(descriptorPath, { allowClosing: waitForReceipt && deadline !== undefined }));
    }
    catch (e) {
      if (e.code !== 'ENOENT') throw e;
      saved = await readAt('receipt', () => readClosed(descriptorPath, null, { deadline, waitForPublication: true, waitForReceipt }));
    }
    if (initial?.socketMissing) {
      saved = await readAt('receipt', () => readClosed(descriptorPath, initial.descriptor.binding, { deadline, waitForPublication: true,
        waitForReceipt, closing: initial }));
    }
  });
  const original = initial?.descriptor, binding = original?.binding || saved.binding;
  let savedPin = saved && receiptPins.get(saved);
  async function savedResult(wait, deadline) {
    const waitUntilDeadline = wait && waitForReceipt && deadline !== undefined;
    const value = await readAt('receipt', () => readClosed(descriptorPath, binding, { deadline, waitForPublication: wait,
      waitForReceipt: waitUntilDeadline, closing: waitUntilDeadline ? initial : undefined }));
    const pin = receiptPins.get(value);
    remainingWait(deadline, 0);
    if (savedPin && !same(savedPin, pin)) await readAt('binding', () => fail('OWNER_MAINTENANCE_UNVERIFIED'));
    savedPin ||= pin; return value;
  }
  async function request(input, { deadline } = {}) {
    const q = requestSchema.parse({ version: 1, binding, ...input });
    if (!same(q.binding, binding)) fail('OWNER_MAINTENANCE_UNVERIFIED');
    const mutation = ['handoff', 'stop'].includes(q.action);
    let sent = false;
    const run = async () => {
      if (saved) return closedReply(await savedResult(false, deadline), q);
      let current;
      try { current = await readAt('descriptor', () => readDescriptor(descriptorPath)); }
      catch (e) {
        if (e.code !== 'ENOENT' && !(e.code === 'ESRCH' && waitForReceipt && !mutation)) throw e;
        saved = await savedResult(true, deadline);
        return closedReply(saved, q);
      }
      if (!same(current.descriptor, original) || !same(current.descriptorPin, initial.descriptorPin))
        await readAt('binding', () => fail('OWNER_MAINTENANCE_UNVERIFIED'));
      // Descriptor validation can finish after the wait expired. Never send a
      // mutation from a background validation after the caller got a timeout.
      const text = JSON.stringify(q), timeout = remainingWait(deadline, CLIENT_IO_MS);
      let reply;
      try {
        reply = await new Promise((resolve, reject) => {
          const req = http.request({ socketPath: initial.file, path: ROUTE, method: 'POST', agent: false,
            headers: { authorization: 'Bearer ' + original.secret, 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) } }, res => {
            const chunks = []; let length = 0;
            res.on('data', b => { length += b.length; if (length > LIMIT) res.destroy(new Error('LIMIT')); else chunks.push(b); });
            res.once('error', reject); res.once('aborted', () => reject(new Error('ABORTED')));
            res.once('end', () => { try { if (res.statusCode !== 200) fail('OWNER_MAINTENANCE_UNVERIFIED'); resolve(responseSchema.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))); } catch (e) { reject(e); } });
          });
          const timer = setTimeout(() => req.destroy(new Error('TIMEOUT')), timeout);
          req.once('close', () => clearTimeout(timer)); req.once('error', reject);
          sent = true; req.end(text);
        });
      } catch (error) {
        remainingWait(deadline, 0);
        error.readDiagnostic = { stage: 'connection', reason: 'failed' };
        if (mutation) throw error;
        // When the same verified endpoint still exists, the failed transport
        // is the observation. Do not relabel it as an invalid saved receipt.
        let current;
        try { current = await readAt('descriptor', () => readDescriptor(descriptorPath)); }
        catch (observed) { if (observed.code !== 'ENOENT') throw observed; }
        if (current) {
          if (same(current.descriptor, original) && same(current.descriptorPin, initial.descriptorPin)) throw error;
          await readAt('binding', () => fail('OWNER_MAINTENANCE_UNVERIFIED'));
        }
        try { saved = await savedResult(true, deadline); }
        catch (fallback) {
          if (fallback.code === 'ENOENT') throw error;
          throw fallback;
        }
        return closedReply(saved, q);
      }
      if (!same(reply.binding, binding)) await readAt('binding', () => fail('OWNER_MAINTENANCE_UNVERIFIED'));
      if ((mutation || q.action === 'result') && ['complete', 'pending', 'failed'].includes(reply.status) &&
          reply.operationId !== q.operationId) await readAt('binding', () => fail('OWNER_MAINTENANCE_UNVERIFIED'));
      try {
        const current = await readAt('descriptor', () => readDescriptor(descriptorPath));
        if (!same(current.descriptor, original) || !same(current.descriptorPin, initial.descriptorPin))
          await readAt('binding', () => fail('OWNER_MAINTENANCE_UNVERIFIED'));
      }
      catch (e) {
        if (e.code !== 'ENOENT') throw e;
        saved = await savedResult(true, deadline);
        if (!mutation) return closedReply(saved, q);
      }
      return reply;
    };
    try { return await withinWait(deadline, run); }
    catch (cause) {
      const code = cause.code === WAIT_EXPIRED ? WAIT_EXPIRED : 'OWNER_MAINTENANCE_UNVERIFIED';
      throw Object.assign(new Error(code), { code, actionMayHaveCompleted: sent && mutation,
        operationId: q.operationId, readDiagnostic: readDiagnostic(cause) });
    }
  }
  return Object.freeze({ binding: structuredClone(binding), request });
}
// Only the saved, private scope is available to offline result readers.
async function readClosedOwnerScope(descriptorPath) {
  const receipt = await readClosed(descriptorPath);
  if (receipt.final.ownerOutcome.phase !== 'closed') fail('OWNER_MAINTENANCE_UNVERIFIED');
  const directory = path.dirname(descriptorPath);
  const owner = await readPrivate(directory, 'launch-owner.json', { limit: 65536 });
  const offer = offerSchema.parse(await readPrivate(directory, OFFER));
  if (!same(await privateDirectory(directory), receipt.directory) || !same(offer.directory, receipt.directory) ||
      hash(offer) !== receipt.productOfferHash || hash(owner.context) !== offer.contextHash) fail('OWNER_MAINTENANCE_UNVERIFIED');
  return { context: owner.context, pin: receiptPins.get(receipt) };
}
module.exports = { startOwnerMaintenance, connectOwnerMaintenance, readClosedOwnerScope, readDiagnostic, DESCRIPTOR, CLOSED, ACK };
