'use strict';
// Runs only inside the ORIGINAL registered controller. Owns one MCP child at a time.
const fs = require('node:fs/promises'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto');
const { fork } = require('node:child_process');
const { isDeepStrictEqual: same } = require('node:util');
const { z } = require('zod');
const { isTerminalProductRole, inspectTerminalProductRole } = require('./worker-terminal.cjs');
const { processIdentity } = require('./worker-prototype.cjs');
const { OFFER, STATE, SOCKET, readPrivate, writePrivate, offerSchema, key, secretHash, createProductScope, operationBudget, live } = require('./worker-product-scope.cjs');
const { socketIdentity, probeProductMcp } = require('./worker-product-wire.cjs');
const fail = () => { throw new Error('WORKER_PRODUCT_UNVERIFIED'); };
const envelope = z.object({ version: z.literal(1), sessionId: z.string().uuid(), operationId: z.string().uuid(),
  action: z.enum(['prepare', 'open', 'quiesce', 'replace', 'close', 'status']), reason: z.enum(['stop', 'panic', 'expired', 'revoked']).optional(), childCapability: z.string().regex(/^[a-f0-9]{64}$/).optional() }).strict();
function wait(promise, ms) {
  let timer; return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('WORKER_PRODUCT_UNVERIFIED')), Math.max(1, ms)); })]).finally(() => clearTimeout(timer));
}
async function startLocalProductController({ registry, terminal, onChild = () => {} } = {}) {
  if (!isTerminalProductRole(registry, terminal) || terminal.role !== 'controller' || typeof onChild !== 'function') fail();
  const ledger = await registry.inspect(), self = key(await processIdentity());
  if (!same(ledger.entries.find(e => e.role === 'controller')?.observed?.processIdentity, self)) fail();
  const file = path.join(registry.directory, SOCKET); if (Buffer.byteLength(file) > 100) fail();
  try { await fs.lstat(file); fail(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  let offer, childCapability, check, state, child, port = 0, epoch = 0, terminalRequested = false, stopping, socket, poll, timer;
  let publications = Promise.resolve(), active, requestBusy = false;
  const operations = new Map();
  const update = patch => {
    const task = publications.then(async () => {
      if (!state) fail();
      const next = { ...state, ...patch };
      if (terminalRequested && ['open', 'detached'].includes(next.phase)) fail();
      await writePrivate(registry.directory, STATE, next); state = next;
    });
    publications = task.catch(() => {}); return task;
  };
  const budget = ms => operationBudget(ms, Date.parse(offer.deadline));
  async function closeChild(kind, remaining) {
    const entry = child; if (!entry) return { childExited: true };
    if (entry.child.exitCode !== null || entry.child.signalCode !== null) fail();
    await live(entry.identity); entry.planned = true;
    const id = crypto.randomUUID(), answer = new Promise((resolve, reject) => {
      const message = m => { if (m?.operationId === id && ['finished', 'failed'].includes(m.type)) { cleanup(); resolve(m); } };
      const exit = () => { cleanup(); reject(new Error('WORKER_PRODUCT_UNVERIFIED')); };
      function cleanup() { entry.child.off('message', message); entry.child.off('exit', exit); }
      entry.child.on('message', message); entry.child.once('exit', exit);
      entry.cleanups.push(cleanup);
    });
    entry.child.send({ type: kind, operationId: id, secret: childCapability }, () => {});
    answer.catch(() => {}); const reply = await wait(answer, remaining());
    const exited = await wait(entry.exited, remaining());
    // WPC-01 §5.1: reply.detached is the service-side detach receipt for this
    // child-close step, not an owner-side replacement result.
    if (exited.code !== 0 || reply.type !== 'finished' || !(kind === 'handoff' ? reply.detached : reply.verified)) fail();
    for (const clean of entry.cleanups) clean(); child = null; return { childExited: true };
  }
  async function spawnChild(operationId, remaining) {
    if (terminalRequested || child) fail(); await check(); await inspectTerminalProductRole(registry, terminal);
    remaining(); if (terminalRequested || stopping || child) fail();
    const proc = fork(path.join(__dirname, 'worker-product-mcp.cjs'), [registry.directory], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    const entry = { child: proc, identity: null, planned: false, cleanups: [] };
    child = entry;
    let listening = false, sent = false;
    const start = () => {
      if (listening && entry.identity && !sent && !terminalRequested && !stopping) {
        remaining(); sent = true; proc.send({ type: 'start', secret: childCapability, port, operationId }, () => {});
      }
    };
    entry.exited = new Promise(resolve => proc.once('exit', (code, signal) => {
      resolve({ code, signal });
      if (!entry.planned && !terminalRequested) {
        terminalRequested = true;
        void update({ phase: 'unverified', error: 'MCP_CHILD_EXITED' }).catch(() => {});
      }
    }));
    const ready = new Promise((resolve, reject) => {
      const error = () => { cleanup(); reject(new Error('WORKER_PRODUCT_UNVERIFIED')); };
      const message = m => {
        try {
          if (m?.type === 'listening') { listening = true; start(); }
          if (m?.operationId !== operationId || !['ready', 'failed'].includes(m.type)) return;
          cleanup(); if (m.type === 'ready') resolve(m); else reject(Object.assign(new Error('WORKER_PRODUCT_UNVERIFIED'), { productFailureStep: ['child-scope', 'child-start', 'child-verify'].includes(m.failureStep) ? m.failureStep : 'child-start' }));
        } catch { error(); }
      };
      function cleanup() { proc.off('message', message); proc.off('exit', error); }
      // Keep an error listener even if a failed spawn produces no exit event.
      proc.once('error', error); proc.on('message', message); proc.once('exit', error); entry.cleanups.push(cleanup);
    });
    ready.catch(() => {});
    if (!Number.isInteger(proc.pid) || proc.pid <= 0) fail();
    entry.identity = key(await processIdentity(proc.pid));
    try { Promise.resolve(onChild(structuredClone(entry.identity))).catch(() => {}); } catch { /* Observer cannot grant or block admission. */ }
    start();
    let reply; try { reply = await wait(ready, remaining()); } catch (error) { if (!error.productFailureStep) error.productFailureStep = 'child-ready'; throw error; }
    if (!same(reply.processIdentity, entry.identity) || !Number.isInteger(reply.port) || reply.port < 1 || reply.port > 65535 || port && reply.port !== port) fail();
    const config = await check();
    const workerGenerationId = (await registry.inspect()).entries.find(e => e.role === 'worker' && e.state === 'bound')?.generationId;
    if (!workerGenerationId) fail();
    const verified = await wait(probeProductMcp(reply.port, config.workspace, offer.deadline, registry.context.workerRuntimeInstanceId, workerGenerationId), remaining());
    if (terminalRequested || verified.runtimeInstanceId !== reply.runtimeInstanceId) fail();
    remaining(); port = reply.port; epoch++;
    return { ...verified, processIdentity: entry.identity, epoch };
  }
  async function begin(q, current) {
    const old = operations.get(q.operationId);
    if (old) { if (old.action !== q.action || old.reason !== q.reason) fail(); return; }
    if (operations.size >= 256 || (active && q.action !== 'close')) fail();
    if (q.action === 'close') terminalRequested = true;
    else { if (terminalRequested) fail(); await check(); await inspectTerminalProductRole(registry, terminal); }
    if (q.action === 'open' && state.phase !== 'prepared' || q.action === 'quiesce' && state.phase !== 'open' ||
        q.action === 'replace' && !['open', 'detached'].includes(state.phase)) fail();
    current(); const previous = active;
    const op = { action: q.action, reason: q.reason, status: 'pending' }; operations.set(q.operationId, op);
    await update({ phase: q.action === 'close' ? 'terminal' : 'preparing', operationId: q.operationId });
    const work = (async () => {
      try {
        const left = q.action === 'close' ? operationBudget(6000, Date.parse(offer.deadline) + 60000) : budget(q.action === 'replace' ? 10000 : 5000);
        let info;
        if (q.action === 'close' && previous) await wait(previous, left());
        if (q.action !== 'open') {
          // Terminal quiescence is not a maintenance grant. E2 follows immediately.
          try { await closeChild('handoff', left); } catch (error) { error.productFailureStep = 'child-close'; throw error; }
        }
        if (q.action === 'open' || q.action === 'replace') info = await spawnChild(q.operationId, left);
        if (q.action !== 'close' && terminalRequested) fail();
        left(); await update({ phase: q.action === 'close' ? 'closed' : info ? 'open' : 'detached', child: info || null, port: port || null });
        op.status = 'complete'; op.result = { phase: state.phase, child: state.child, port: state.port, childExited: !child };
      } catch (error) {
        op.status = 'unverified'; terminalRequested = true;
        op.failureStep = ['child-close', 'child-ready', 'child-scope', 'child-start', 'child-verify'].includes(error.productFailureStep) ? error.productFailureStep : 'scope';
        await update({ phase: 'unverified', error: 'PRODUCT_OPERATION_UNVERIFIED', failureStep: op.failureStep }).catch(() => {});
        // No new child, handoff retry or port fallback after an uncertain action.
      }
    })();
    active = work; work.finally(() => { if (active === work) active = null; }).catch(() => {});
  }
  async function authenticate(token) {
    const current = offerSchema.parse(await readPrivate(registry.directory, OFFER));
    if (offer && !same(current, offer) || !/^[a-f0-9]{64}$/.test(token || '') ||
        !crypto.timingSafeEqual(Buffer.from(secretHash(token), 'hex'), Buffer.from(current.secretHash, 'hex'))) fail();
    return current;
  }
  const server = http.createServer(async (request, response) => {
    let requestStage = 'request', ownsRequest = false, expired = false;
    const requestBudget = operationBudget(1000, Date.now() + 1000);
    const deadline = setTimeout(() => { expired = true; request.destroy(); response.destroy(); }, 1000);
    const current = () => { requestBudget(); if (expired || stopping) fail(); };

    const send = (status, value) => { if (response.destroyed || response.headersSent) return;
      const text = JSON.stringify(value); if (Buffer.byteLength(text) > 4096) return response.writeHead(404).end();
      response.writeHead(status, { 'content-type': 'application/json', connection: 'close' }).end(text); };
    try {
      if (stopping || request.method !== 'POST' || request.url !== '/product' || request.headers.origin || request.headers['transfer-encoding']) fail();
      requestStage = 'authentication';
      const token = request.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1], initial = await authenticate(token);
      let data = '', length = 0; request.setTimeout(1000, () => request.destroy());
      for await (const chunk of request) { length += chunk.length; if (length > 4096) fail(); data += chunk; }
      requestStage = 'envelope';
      let decoded; try { decoded = JSON.parse(data); } catch { fail(); }
      const parsed = envelope.safeParse(decoded);
      if (!parsed.success) { fail(); }
      const q = parsed.data;
      if (q.action !== 'status') { if (requestBusy) fail(); requestBusy = ownsRequest = true; await poll; current(); }
      if (q.sessionId !== initial.sessionId) { fail(); }
      if ((q.action === 'close') !== (q.reason !== undefined) || (q.action === 'prepare') !== (q.childCapability !== undefined)) fail();
      if (q.action === 'prepare' && secretHash(q.childCapability) !== initial.childSecretHash) fail();
      if (q.action === 'prepare') {
        if (!offer) {
          requestStage = 'terminal-role';
          const facts = await inspectTerminalProductRole(registry, terminal);
          if (!same(facts.owner.owner, initial.owner) || !same(facts.binding.controller.processIdentity, self)) fail();
          requestStage = 'scope';
          offer = initial; childCapability = q.childCapability; port = initial.requestedPort ?? 0; check = createProductScope(registry, offer, 'controller'); await check(); current();
          state = { version: 1, sessionId: offer.sessionId, deadline: offer.deadline, controller: self, phase: 'prepared',
            child: null, port: null, experimental: true, deploymentReady: false, operationId: q.operationId };
          requestStage = 'state'; await writePrivate(registry.directory, STATE, state, { once: true });
          current(); operations.set(q.operationId, { action: q.action, status: 'complete', result: { phase: 'prepared' } });
        } else if (operations.get(q.operationId)?.action !== 'prepare') fail();
      } else {
        if (!offer) fail();
        if (q.action !== 'status') { current(); await begin(q, current); }
      }
      const op = operations.get(q.operationId); if (!op) fail();
      send(200, { sessionId: offer.sessionId, operationId: q.operationId, status: op.status,
        ...(op.result ? { result: op.result } : {}), ...(op.failureStep ? { failureStep: op.failureStep } : {}), phase: state.phase, experimental: true, deploymentReady: false });
    } catch { send(404, { error: 'WORKER_PRODUCT_UNVERIFIED', failureStage: requestStage }); } finally { clearTimeout(deadline); if (ownsRequest) requestBusy = false; }
  });
  server.requestTimeout = server.headersTimeout = server.timeout = 1000; server.maxConnections = 4;
  try { await new Promise((resolve, reject) => { server.once('error', reject); server.listen(file, resolve); }); await fs.chmod(file, 0o600); socket = await socketIdentity(file); }
  catch (e) { server.close(); throw e; }
  async function stop() {
    return stopping ||= (async () => {
      terminalRequested = true; clearInterval(timer);
      if (child) {
        const end = Date.now() + 6500;
        await closeChild('stop', () => Math.max(1, end - Date.now())).catch(() => {});
        if (child) {
          const own = child;
          if (own.child.exitCode === null && own.child.signalCode === null) {
            await live(own.identity); own.planned = true; own.child.kill('SIGTERM');
            await wait(own.exited, 1500);
          }
          for (const clean of own.cleanups) clean();
        }
      }
      server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
      try { if (same(await socketIdentity(file), socket)) await fs.unlink(file); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    })();
  }
  timer = setInterval(() => {
    if (!offer || terminalRequested || poll || active || requestBusy) return;
    poll = (async () => { try { await check(); await inspectTerminalProductRole(registry, terminal); }
      catch { terminalRequested = true; await update({ phase: 'unverified', error: 'PRODUCT_SCOPE_CHANGED' }).catch(() => {}); await stop().catch(() => {}); }
    })().finally(() => { poll = null; });
  }, 150); timer.unref();
  return Object.freeze({ stop, experimental: true, deploymentReady: false });
}
module.exports = { startLocalProductController };
