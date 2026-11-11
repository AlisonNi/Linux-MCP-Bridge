'use strict';
// Explicit owner-only laboratory composition. Never selected by lb/start/public.
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { prepareTerminalExecution, inspectTerminalProductExecution, isNativeTerminalExecution } = require('./worker-terminal.cjs');
const { DEFAULT_NATIVE_POLICY } = require('./worker-native-product-scope.cjs');
const { loadPrototype } = require('./worker-prototype.cjs');
const { OFFER, STATE, SOCKET, hash, secretHash, key, pinned, readPrivate, writePrivate, createProductScope, operationBudget, live, gone } = require('./worker-product-scope.cjs');
const { productRpc, socketIdentity, probeProductMcp } = require('./worker-product-wire.cjs');
// WPC-01 §5.1 / C2: same literal as HANDOFF_SEMANTICS.OWNER_CHILD_REPLACE in
// src/worker-mcp.cjs, without adding a dependency; the C1 regression asserts the
// two stay identical. This is the owner-side MCP child replacement, not the
// service-side quiesce/detach whose IPC receipt is `detached`.
const OWNER_HANDOFF_SEMANTICS = 'owner-child-replace';
const fail = () => { throw new Error('WORKER_PRODUCT_UNVERIFIED'); };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function startLocalProductSession({ registry, execution, permit } = {}) {
  const origin = Date.now(), mono = process.hrtime.bigint();
  const scope = await inspectTerminalProductExecution(registry, execution, permit);
  const policy = execution.cleanupPolicy || DEFAULT_NATIVE_POLICY;
  const until = Math.min(origin + 5000, Date.parse(registry.context.deadline));
  const remaining = () => { const left = Math.min(until - Date.now(), 5000 - Number(process.hrtime.bigint() - mono) / 1e6); if (left <= 0) fail(); return left; };
  const dir = await fs.lstat(registry.directory), secret = crypto.randomBytes(32).toString('hex'), childCapability = crypto.randomBytes(32).toString('hex');
  const offer = { version: 1, sessionId: crypto.randomUUID(), executionId: execution.executionId, contextHash: hash(registry.context),
    pinHash: await pinned(registry.directory), ledgerHash: hash(await registry.inspect()),
    terminalHash: hash(await readPrivate(registry.directory, 'terminal-offer-v1.json')), secretHash: secretHash(secret), childSecretHash: secretHash(childCapability),
    deadline: registry.context.deadline, owner: key(scope.owner.owner),
    roles: Object.fromEntries(['controller', 'guard', 'worker'].map(role => [role, key(scope.binding[role].processIdentity)])),
    directory: { dev: String(dir.dev), ino: String(dir.ino) } };
  remaining(); await writePrivate(registry.directory, OFFER, offer, { once: true });
  const file = path.join(registry.directory, SOCKET), socket = await socketIdentity(file), check = createProductScope(registry, offer, 'owner');
  let closing = false, busy = false, lastOperation, result, closePromise, timer, poll, port, transportObservation;
  async function action(actionName, ms, reason, prepareBudget) {
    const operationId = crypto.randomUUID(); lastOperation = operationId;
    const left = operationBudget(ms, Date.parse(offer.deadline) + (actionName === 'close' ? policy.cleanupMs : 0));
    const envelope = { version: 1, sessionId: offer.sessionId, operationId, action: actionName, ...(actionName === 'prepare' ? { childCapability } : {}), ...(reason ? { reason } : {}) };
    let reply;
    try { reply = await productRpc(file, secret, envelope, socket); } catch (error) {
      if (error.productFailureStage) throw error; // An explicit refusal is not a lost ACK.
      transportObservation = error instanceof TypeError ? 'TYPE' : ['ENOENT', 'ECONNREFUSED', 'ECONNRESET', 'EPIPE'].includes(error.code) ? error.code : 'UNVERIFIED';
    }
    while (left() > 0) {
      prepareBudget?.();
      if (actionName !== 'close' && closing) fail();
      if (reply?.sessionId !== offer.sessionId || reply.operationId !== operationId || reply.status === 'unverified') {
        if (reply) throw Object.assign(new Error('WORKER_PRODUCT_UNVERIFIED'), { productFailureStep: ['child-close', 'child-ready', 'child-scope', 'child-start', 'child-verify', 'scope'].includes(reply.failureStep) ? reply.failureStep : 'scope' });
      } else if (reply.status === 'complete') return reply;
      await pause(25);
      reply = await productRpc(file, secret, { version: 1, sessionId: offer.sessionId, operationId, action: 'status' }, socket);
    }
    fail();
  }
  async function verifiedOpen(reply) {
    await check(); await inspectTerminalProductExecution(registry, execution, permit);
    const state = await readPrivate(registry.directory, STATE), child = reply.result?.child;
    if (reply.phase !== 'open' || !child || !same(state.child, child) || state.sessionId !== offer.sessionId ||
        state.deadline !== offer.deadline || !same(state.controller, offer.roles.controller) || state.phase !== 'open' ||
        child.port !== state.port || port && child.port !== port) fail();
    await live(child.processIdentity);
    const proc = await fs.readFile('/proc/' + child.processIdentity.pid + '/status', 'utf8');
    if (Number(proc.match(/^PPid:\s+(\d+)/m)?.[1]) !== offer.roles.controller.pid) fail();
    const config = await check(), info = await probeProductMcp(child.port, config.workspace, offer.deadline, registry.context.workerRuntimeInstanceId);
    if (info.runtimeInstanceId !== child.runtimeInstanceId) fail();
    port = child.port; return { phase: 'open', ...info, mcpProcessIdentity: child.processIdentity, epoch: child.epoch,
      sessionId: offer.sessionId, handoffSemantics: OWNER_HANDOFF_SEMANTICS, experimental: true, deploymentReady: false };
  }
  async function stop(reason = 'stop') {
    if (!['stop', 'panic', 'expired', 'revoked'].includes(reason)) fail();
    if (closePromise) return closePromise;
    closing = true; clearInterval(timer);
    closePromise = (async () => {
      // Closing our HTTP child is not a maintenance permission or a new E2 permit.
      try { await action('close', 6500, reason); } catch { /* E2 must still attempt the original authorized terminal path. */ }
      const event = { executionId: execution.executionId, eventId: crypto.randomUUID(), reason };
      let terminal;
      try {
        terminal = Date.now() >= Date.parse(offer.deadline) ? await execution.expire(permit) : await execution.run(permit, event);
        if (terminal.status !== 'stopped') return { phase: 'unverified', terminal, experimental: true, deploymentReady: false };
        const end = Math.min(Date.now() + (isNativeTerminalExecution(registry, execution, permit) ? 5000 : 1500), Date.parse(offer.deadline) + policy.observationMs);
        while (!await gone(offer.roles.guard)) { if (Date.now() >= end) fail(); await pause(20); }
        const closed = await execution.observeClosed(permit);
        return { phase: closed.verified ? 'closed' : 'unverified', terminal: closed, experimental: true, deploymentReady: false };
      } catch { return { phase: 'unverified', ...(terminal ? { terminal } : {}), experimental: true, deploymentReady: false }; }
    })();
    return closePromise;
  }
  let stage = 'scope';
  try {
    await check(); remaining(); stage = 'prepare'; await action('prepare', remaining(), undefined, remaining);
    stage = 'open'; const opened = await action('open', remaining(), undefined, remaining);
    stage = 'verify'; result = await verifiedOpen(opened); remaining();
  } catch (error) {
    let controllerPhase;
    try { controllerPhase = (await readPrivate(registry.directory, STATE)).phase; } catch { /* No raw errors. */ }
    await stop('stop');
    throw Object.assign(new Error('WORKER_PRODUCT_UNVERIFIED'), { productStage: stage, causeCode: /^WORKER_[A-Z_]+$/.test(error.code || error.message) ? error.code || error.message : 'UNVERIFIED', ...(transportObservation ? { transportObservation } : {}), ...(error.productFailureStage ? { productFailureStage: error.productFailureStage } : {}),
      ...(['prepared', 'preparing', 'open', 'terminal', 'closed', 'unverified', 'detached'].includes(controllerPhase) ? { controllerPhase } : {}) });
  }
  const session = Object.freeze({ experimental: true, deploymentReady: false, sessionId: offer.sessionId,
    handoffSemantics: OWNER_HANDOFF_SEMANTICS,
    get port() { return port; },
    async status() {
      if (closing) return closePromise || { phase: 'terminal', experimental: true, deploymentReady: false };
      if (busy) fail(); const operationId = lastOperation;
      await check(); const reply = await productRpc(file, secret, { version: 1, sessionId: offer.sessionId, operationId, action: 'status' }, socket);
      if (busy || closing || operationId !== lastOperation || reply.operationId !== operationId || reply.sessionId !== offer.sessionId || reply.phase !== 'open' || reply.status !== 'complete') fail(); return structuredClone(result);
    },
    async handoff() {
      if (closing || busy) fail(); busy = true;
      try {
        const remaining = operationBudget(10000, Date.parse(offer.deadline));
        await check(); await inspectTerminalProductExecution(registry, execution, permit);
        const next = await verifiedOpen(await action('replace', remaining())); remaining();
        result = next; return structuredClone(result);
      } catch (error) { await stop('stop'); throw Object.assign(new Error('WORKER_PRODUCT_UNVERIFIED'), { productFailureStep: error.productFailureStep || 'scope' }); }
      finally { busy = false; }
    }, stop
  });
  timer = setInterval(() => {
    if (closing || busy || poll) return;
    poll = (async () => {
      try { await session.status(); }
      catch {
        // A status started before an authorized handoff may legitimately fail
        // because the operation id changed. That handoff verifies its own scope
        // and closes down on failure; the watchdog must not terminate it here.
        if (busy || closing) return;
        let reason = 'stop';
        try { const config = await loadPrototype(path.join(registry.directory, 'prototype.json'));
          if (!config.workspace.enabled || !config.workspace.commands || config.workspace.write !== scope.workspace.write) reason = 'revoked';
        } catch { reason = 'revoked'; }
        if (Date.now() >= Date.parse(offer.deadline)) reason = 'expired';
        await stop(reason);
      }
    })().finally(() => { poll = null; });
  }, 200); timer.unref();
  return session;
}
async function discardPrepared(options) {
  const { registry, execution, permit } = options;
  const policy = execution?.cleanupPolicy || DEFAULT_NATIVE_POLICY;
  let scope;
  try { scope = await inspectTerminalProductExecution(registry, execution, permit); } catch { return; }
  // Only the ORIGINAL, still-unused in-process capability; never reconstruct or retry E2.
  try {
    const result = Date.now() >= Date.parse(registry.context.deadline) ? await execution.expire(permit) :
      await execution.run(permit, { executionId: execution.executionId, eventId: crypto.randomUUID(), reason: 'stop' });
    if (result.status !== 'stopped') return;
    const end = Math.min(Date.now() + (isNativeTerminalExecution(registry, execution, permit) ? 5000 : 1500), Date.parse(registry.context.deadline) + policy.observationMs);
    while (!await gone(key(scope.binding.guard.processIdentity))) { if (Date.now() >= end) return; await pause(20); }
    await execution.observeClosed(permit);
  } catch { /* Preserve unknown original outcome; never retry. */ }
}
async function createLocalProductSession(options) {
  try { return await startLocalProductSession(options); }
  catch (error) { if (options) await discardPrepared(options); throw error; }
}
async function prepareLocalProductSession(options) {
  const start = process.hrtime.bigint(), wall = Date.now();
  const execution = await prepareTerminalExecution(options);
  if (Date.now() - wall >= 5000 || process.hrtime.bigint() - start >= 5000000000n) { await discardPrepared({ registry: options.registry, execution, permit: execution.permit }); fail(); }
  const session = await createLocalProductSession({ registry: options.registry, execution, permit: execution.permit });
  if (Date.now() - wall >= 10000 || process.hrtime.bigint() - start >= 10000000000n) { await session.stop(); fail(); }
  return session;
}
module.exports = { createLocalProductSession, prepareLocalProductSession, OWNER_HANDOFF_SEMANTICS };
