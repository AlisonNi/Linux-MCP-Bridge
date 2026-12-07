'use strict';
const { workspaceWorkerAllowed } = require('./public.cjs');
// Explicit owner-only laboratory composition. Never selected by lb/start/public.
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { constants } = require('node:fs');
const { isDeepStrictEqual: same } = require('node:util');
const { prepareTerminalExecution, inspectTerminalProductExecution, isNativeTerminalExecution, verifyNativeProductStandby } = require('./worker-terminal.cjs');
const { DEFAULT_NATIVE_POLICY } = require('./worker-native-product-scope.cjs');
const { loadPrototype, WorkerClient, activeJobRowsSchema } = require('./worker-prototype.cjs');
const { OFFER, STATE, SOCKET, hash, secretHash, key, pinned, readPrivate, writePrivate, createProductScope, operationBudget, live, gone } = require('./worker-product-scope.cjs');
const { productRpc, socketIdentity, probeProductMcp } = require('./worker-product-wire.cjs');
const { terminalFailureDiagnostic, terminalFailureSchema } = require('./worker-terminal-diagnostics.cjs');
// WPC-01 §5.1 / C2: same literal as HANDOFF_SEMANTICS.OWNER_CHILD_REPLACE in
// src/worker-mcp.cjs, without adding a dependency; the C1 regression asserts the
// two stay identical. This is the owner-side MCP child replacement, not the
// service-side quiesce/detach whose IPC receipt is `detached`.
const OWNER_HANDOFF_SEMANTICS = 'owner-child-replace';
// Local control can wrap only the original in-process session, never a
// reconstructed descriptor, a lookalike object or a session from another owner.
const sessions = new WeakMap();
const isLocalProductSession = (registry, session) => !!registry && sessions.has(session) && sessions.get(session) === registry;
const fail = () => { throw new Error('WORKER_PRODUCT_UNVERIFIED'); };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const failureStep = value => ['child-close', 'child-ready', 'child-scope', 'child-start', 'child-verify', 'scope'].includes(value) ? value : 'scope';
const readonly = value => { for (const child of Object.values(value)) if (child && typeof child === 'object') readonly(child); return Object.freeze(value); };
async function startLocalProductSession({ registry, execution, permit, startupBudget = () => Infinity, requestedPort = 0 } = {}, startup) {
  if (!Number.isInteger(requestedPort) || requestedPort < 0 || requestedPort > 65535) fail();
  const origin = Date.now(), mono = process.hrtime.bigint();
  const scope = await inspectTerminalProductExecution(registry, execution, permit);
  const native = isNativeTerminalExecution(registry, execution, permit);
  const policy = execution.cleanupPolicy || DEFAULT_NATIVE_POLICY;
  const until = Math.min(origin + 5000, Date.parse(registry.context.deadline));
  const remaining = () => {
    const left = Math.min(startupBudget(), until - Date.now(), 5000 - Number(process.hrtime.bigint() - mono) / 1e6);
    if (left <= 0) fail();
    return left;
  };
  const dir = await fs.lstat(registry.directory), secret = crypto.randomBytes(32).toString('hex'), childCapability = crypto.randomBytes(32).toString('hex');
  const offer = { version: 1, sessionId: crypto.randomUUID(), executionId: execution.executionId, contextHash: hash(registry.context),
    pinHash: await pinned(registry.directory), ledgerHash: hash(await registry.inspect()),
    terminalHash: hash(await readPrivate(registry.directory, 'terminal-offer-v1.json')), secretHash: secretHash(secret), childSecretHash: secretHash(childCapability),
    deadline: registry.context.deadline, owner: key(scope.owner.owner),
    roles: Object.fromEntries(['controller', 'guard', 'worker'].map(role => [role, key(scope.binding[role].processIdentity)])),
    directory: { dev: String(dir.dev), ino: String(dir.ino) },
    ...(requestedPort > 0 ? { requestedPort } : {}) };
  remaining(); await writePrivate(registry.directory, OFFER, offer, { once: true });
  const file = path.join(registry.directory, SOCKET), socket = await socketIdentity(file), check = createProductScope(registry, offer, 'owner');
  const workerSocket = path.join(registry.directory, 'worker.sock');
  let workerSocketPin;
  let closing = false, busy = false, lastOperation, result, closePromise, timer, poll, port = requestedPort > 0 ? requestedPort : undefined, transportObservation, archivePin;
  let terminalResult, requestedReason, terminationContext, maintenanceFailure;
  let complete;
  // Completion is a frozen notice of the ORIGINAL close attempt, not a success
  // assertion. It settles even when releasing our archive FD rejects stop().
  const completion = new Promise(resolve => { complete = resolve; });
  const archive = path.join(registry.directory, 'jobs'), lockPath = path.join(archive, '.lock');
  const validLock = st => st.isFile() && st.uid === process.getuid() && (st.mode & 0o777) === 0o600 && st.nlink === 1;
  async function failureContext() {
    if (Date.now() >= Date.parse(offer.deadline)) return { reason: 'expired', authorizationState: 'expired' };
    try {
      const config = await loadPrototype(path.join(registry.directory, 'prototype.json'));
      if (!workspaceWorkerAllowed(config.workspace) || config.workspace.write !== scope.workspace.write)
        return { reason: 'revoked', authorizationState: 'revoked' };
      if (config.deadline !== Date.parse(offer.deadline) || !same(config.workspace, scope.workspace)) return { reason: 'stop', authorizationState: 'changed' };
    } catch { return { reason: 'revoked', authorizationState: 'unverified' }; }
    return { reason: 'stop', authorizationState: 'unverified' };
  }
  function diagnostic(record) {
    // Project only fixed fields of the ORIGINAL E2 result. No exception text,
    // paths, capability, event envelope or subsequently supplied observation.
    const value = record.reason === 'busy' ? null : terminalResult;
    const terminal = value?.terminal?.executionId === execution.executionId ? value.terminal : null;
    const verified = value?.phase === 'closed' && terminal?.verified === true && terminal?.released === true;
    const phase = verified ? 'closed' : value?.phase === 'pending' ? 'pending' : value ? 'unverified' : record.reason !== 'busy' && closing ? 'pending' : 'not-requested';
    const parsed = terminalFailureSchema.safeParse(terminal?.failure);
    const failure = parsed.success ? parsed.data : terminalFailureDiagnostic({ code: terminal?.nativeFailureCode });
    const nativeCode = terminal?.nativeFailureCode === 'WORKER_TERMINAL_' + failure.reason ? terminal.nativeFailureCode : null;
    const workerExitVerified = terminal?.workerExitVerified === true;
    return readonly({ version: 1, handoffSemantics: OWNER_HANDOFF_SEMANTICS,
      sessionId: offer.sessionId, executionId: execution.executionId, workerRuntimeInstanceId: registry.context.workerRuntimeInstanceId,
      deadline: offer.deadline, ...record,
      cleanup: { phase, status: ['stopped', 'unknown', 'not-started'].includes(terminal?.status) ? terminal.status :
        ['pending', 'not-requested'].includes(phase) ? phase : 'unverified',
        requestedReason: record.reason === 'busy' ? null : requestedReason || null, verified,
        controllerExitVerified: terminal?.controllerExitVerified === true, workerExitVerified,
        guardExitVerified: terminal?.guardExitVerified === true,
        failure: phase === 'unverified' ? failure : null, nativeFailureCode: nativeCode },
      originalJobs: { state: workerExitVerified ? 'stopped' : 'unknown', evidence: workerExitVerified ? 'original-worker-exit' : 'unverified' },
      automaticReplay: false, grantsPermissions: false });
  }
  function refusal(record) {
    const error = Object.assign(new Error('WORKER_PRODUCT_UNVERIFIED'), { productFailureStep: record.productFailureStep });
    Object.defineProperty(error, 'maintenanceFailure', { value: diagnostic(record), enumerable: true }); return error;
  }
  function view(value) {
    const copy = structuredClone(value);
    if (maintenanceFailure) Object.defineProperty(copy, 'maintenanceFailure', { value: diagnostic(maintenanceFailure), enumerable: true });
    return copy;
  }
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
    const config = await check();
    const workerGenerationId = (await registry.inspect()).entries.find(e => e.role === 'worker' && e.state === 'bound')?.generationId;
    if (!workerGenerationId) fail();
    const info = await probeProductMcp(child.port, config.workspace, offer.deadline, registry.context.workerRuntimeInstanceId, workerGenerationId);
    if (info.runtimeInstanceId !== child.runtimeInstanceId) fail();
    port = child.port; return { phase: 'open', ...info, mcpProcessIdentity: child.processIdentity, epoch: child.epoch,
      sessionId: offer.sessionId, handoffSemantics: OWNER_HANDOFF_SEMANTICS, experimental: true, deploymentReady: false };
  }
  async function stop(reason = 'stop') {
    if (!['stop', 'panic', 'expired', 'revoked'].includes(reason)) fail();
    if (closePromise) return view(await closePromise);
    requestedReason = reason;
    closing = true; clearInterval(timer);
    closePromise = (async () => {
      // Closing our HTTP child is not a maintenance permission or a new E2 permit.
      try { await action('close', 6500, reason); } catch { /* E2 must still attempt the original authorized terminal path. */ }
      const event = { executionId: execution.executionId, eventId: crypto.randomUUID(), reason };
      let terminal;
      try {
        terminal = Date.now() >= Date.parse(offer.deadline) ? await execution.expire(permit) : await execution.run(permit, event);
        if (terminal.status !== 'stopped') return { phase: 'unverified', terminal, experimental: true, deploymentReady: false };
        const end = Math.min(Date.now() + (native ? 5000 : 1500), Date.parse(offer.deadline) + policy.observationMs);
        while (!await gone(offer.roles.guard)) { if (Date.now() >= end) fail(); await pause(20); }
        const closed = await execution.observeClosed(permit);
        return { phase: closed.verified ? 'closed' : 'unverified', terminal: closed, experimental: true, deploymentReady: false };
      } catch { return { phase: 'unverified', ...(terminal ? { terminal } : {}), experimental: true, deploymentReady: false }; }
    })().then(async value => {
      terminalResult = { ...value, phase: 'pending' };
      try { await archivePin?.handle.close(); } finally { archivePin = null; }
      terminalResult = value;
      complete(readonly({ reason: requestedReason, result: view(value), resourceCleanupVerified: true }));
      return value;
    }).catch(error => {
      terminalResult = { phase: 'unverified', ...(terminalResult?.terminal ? { terminal: terminalResult.terminal } : {}), experimental: true, deploymentReady: false };
      complete(readonly({ reason: requestedReason, result: view(terminalResult), resourceCleanupVerified: false }));
      throw error;
    });
    return view(await closePromise);
  }
  let stage = 'scope';
  try {
    await check(); remaining(); stage = 'prepare'; await action('prepare', remaining(), undefined, remaining);
    if (native) {
      stage = 'pre-open';
      const verify = async () => {
        await verifyNativeProductStandby(registry, execution, permit, remaining);
        // Recheck the full command authorization after the manager samples.
        await check(); remaining();
      };
      let timer;
      try {
        const left = remaining();
        await Promise.race([
          verify(),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('WORKER_PRODUCT_PREOPEN_TIMEOUT')), Math.ceil(left));
          })
        ]);
      } finally { clearTimeout(timer); }
    }
    stage = 'open'; const opened = await action('open', remaining(), undefined, remaining);
    stage = 'verify'; result = await verifiedOpen(opened); remaining();
    // Keep the original writer inode alive for the whole session. Pinning only
    // at handoff would accept an identical lock substituted before the call.
    const handle = await fs.open(lockPath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    archivePin = { handle };
    archivePin.stat = await handle.stat(); archivePin.owner = await readPrivate(archive, '.lock');
    const named = await fs.lstat(lockPath);
    if (!validLock(archivePin.stat) || !validLock(named) || named.dev !== archivePin.stat.dev || named.ino !== archivePin.stat.ino ||
        !same(key(archivePin.owner), offer.roles.worker) || !/^[a-f0-9-]{36}$/.test(archivePin.owner.id || '')) fail();
    workerSocketPin = await socketIdentity(workerSocket);
    remaining();
  } catch (error) {
    let controllerPhase;
    try { controllerPhase = (await readPrivate(registry.directory, STATE)).phase; } catch { /* No raw errors. */ }
    // The original stop latch owns cleanup once the session can close its child.
    // Its completion also records a failed archive FD release without masking
    // the failure that brought us here.
    startup.close = async () => {
      try { await stop('stop'); } catch { /* Completion preserves the result. */ }
      return completion;
    };
    throw Object.assign(new Error('WORKER_PRODUCT_UNVERIFIED'), { productStage: stage, causeCode: /^WORKER_[A-Z_]+$/.test(error.code || error.message) ? error.code || error.message : 'UNVERIFIED', ...(transportObservation ? { transportObservation } : {}), ...(error.productFailureStage ? { productFailureStage: error.productFailureStage } : {}),
      ...(['prepared', 'preparing', 'open', 'terminal', 'closed', 'unverified', 'detached'].includes(controllerPhase) ? { controllerPhase } : {}) });
  }
  const session = Object.freeze({ experimental: true, deploymentReady: false, sessionId: offer.sessionId,
    completion,
    handoffSemantics: OWNER_HANDOFF_SEMANTICS,
    get port() { return port; },
    async activeJobs() {
      const left = operationBudget(1000, Date.parse(offer.deadline));
      const original = result, operationId = lastOperation;
      const verify = async () => {
        if (busy || closing || original !== result || operationId !== lastOperation) fail();
        const config = await check();
        if (busy || closing || original !== result || operationId !== lastOperation) fail();
        const open = await session.status();
        await live(original.mcpProcessIdentity);
        if (open.phase !== 'open' || open.epoch !== original.epoch ||
            !same(await socketIdentity(workerSocket), workerSocketPin) ||
            busy || closing || original !== result || operationId !== lastOperation) fail();
        left();
        return config.workspace;
      };
      const workspace = await verify();
      const timeout = Math.floor(left());
      if (timeout < 100) fail();
      const reply = await new WorkerClient(workerSocket, workspace.token, { requestTimeoutMs: timeout }).call('active-jobs');
      const context = registry.context;
      if (reply.runtimeInstanceId !== context.workerRuntimeInstanceId || reply.workspaceId !== context.workspace.id ||
          reply.root !== context.workspace.root || reply.deadline !== offer.deadline ||
          !reply.processIdentity || !same(key(reply.processIdentity), offer.roles.worker)) fail();
      const jobs = activeJobRowsSchema.parse(reply.jobs);
      // The original child/authorization may have changed during the read.
      await verify();
      return { runtimeInstanceId: original.runtimeInstanceId, epoch: original.epoch, jobs };
    },
    async status() {
      if (closing) return view(await closePromise.catch(() => terminalResult));
      if (busy) fail(); const operationId = lastOperation;
      await check(); const reply = await productRpc(file, secret, { version: 1, sessionId: offer.sessionId, operationId, action: 'status' }, socket);
      if (busy || closing || operationId !== lastOperation || reply.operationId !== operationId || reply.sessionId !== offer.sessionId || reply.phase !== 'open' || reply.status !== 'complete') fail(); return structuredClone(result);
    },
    async handoff() {
      if (closing) {
        const record = maintenanceFailure || { operationAccepted: false, stage: 'admission', reason: 'closing', productFailureStep: 'scope',
          authorizationState: Date.now() >= Date.parse(offer.deadline) ? 'expired' : terminationContext?.authorizationState || 'unverified' };
        if (!busy) maintenanceFailure ||= record;
        throw refusal(record);
      }
      if (busy) throw refusal({ operationAccepted: false, stage: 'admission', reason: 'busy', productFailureStep: 'scope', authorizationState: 'unverified' });
      busy = true; let stage = 'scope';
      try {
        const remaining = operationBudget(10000, Date.parse(offer.deadline));
        await check(); await inspectTerminalProductExecution(registry, execution, permit);
        const previous = result;
        // Pin the archive inode across replacement. A missing, substituted or
        // foreign lock cannot be evidence of maintaining the original writer.
        stage = 'archive-lock';
        const lock = await fs.open(lockPath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
        let next;
        try {
          const before = await lock.stat(), owner = await readPrivate(archive, '.lock');
          const matches = st => validLock(st) && st.dev === before.dev && st.ino === before.ino;
          if (!archivePin || !matches(archivePin.stat) || !matches(await archivePin.handle.stat()) ||
              !same(owner, archivePin.owner) || !matches(await fs.lstat(lockPath))) fail();
          stage = 'replacement'; const reply = await action('replace', remaining());
          stage = 'verification'; next = await verifiedOpen(reply); remaining();
          if (previous.runtimeInstanceId === next.runtimeInstanceId || same(previous.mcpProcessIdentity, next.mcpProcessIdentity) ||
              next.epoch !== previous.epoch + 1 || !await gone(previous.mcpProcessIdentity) ||
              !same(await readPrivate(archive, '.lock'), owner) || !matches(await lock.stat()) || !matches(await fs.lstat(lockPath))) fail();
          await check(); await inspectTerminalProductExecution(registry, execution, permit); remaining();
          next.maintenanceHandoff = {
            version: 1, handoffSemantics: OWNER_HANDOFF_SEMANTICS, sessionId: offer.sessionId,
            executionId: execution.executionId, workerRuntimeInstanceId: registry.context.workerRuntimeInstanceId,
            deadline: offer.deadline, authorizationHash: registry.context.authorizationHash,
            previousMcp: { runtimeInstanceId: previous.runtimeInstanceId, processIdentity: previous.mcpProcessIdentity, epoch: previous.epoch },
            currentMcp: { runtimeInstanceId: next.runtimeInstanceId, processIdentity: next.mcpProcessIdentity, epoch: next.epoch },
            oldMcpExitVerified: true, archiveLockPreserved: true,
            archiveLock: { id: owner.id, dev: String(before.dev), ino: String(before.ino), owner: key(owner) },
            controllerUnitReplaced: false
          };
        } finally { await lock.close(); }
        remaining();
        result = next; return structuredClone(result);
      } catch (error) {
        const context = await failureContext(); terminationContext ||= context;
        maintenanceFailure ||= { operationAccepted: true, stage, reason: 'refused', productFailureStep: failureStep(error.productFailureStep),
          authorizationState: context.authorizationState };
        try { await stop(context.reason); } catch { /* Preserve unknown original cleanup; never resubmit. */ }
        throw refusal(maintenanceFailure);
      }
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
        const context = await failureContext(); terminationContext ||= context;
        await stop(context.reason);
      }
    })().finally(() => { poll = null; });
  }, 200); timer.unref();
  sessions.set(session, registry); return session;
}
async function discardPrepared(options) {
  const { registry, execution, permit } = options;
  const policy = execution?.cleanupPolicy || DEFAULT_NATIVE_POLICY;
  let scope;
  try { scope = await inspectTerminalProductExecution(registry, execution, permit); } catch { return; }
  // Only the ORIGINAL, still-unused in-process capability; never reconstruct or retry E2.
  let terminal;
  try {
    terminal = Date.now() >= Date.parse(registry.context.deadline) ? await execution.expire(permit) :
      await execution.run(permit, { executionId: execution.executionId, eventId: crypto.randomUUID(), reason: 'stop' });
    if (terminal.status === 'stopped') {
      const end = Math.min(Date.now() + (isNativeTerminalExecution(registry, execution, permit) ? 5000 : 1500), Date.parse(registry.context.deadline) + policy.observationMs);
      while (!await gone(key(scope.binding.guard.processIdentity))) {
        if (Date.now() >= end) return { result: { terminal } };
        await pause(20);
      }
      terminal = await execution.observeClosed(permit);
      return { result: { phase: terminal.verified ? 'closed' : 'unverified', terminal }, resourceCleanupVerified: true };
    }
  } catch { /* Preserve unknown original outcome; never retry. */ }
  return { result: { terminal } };
}
async function createLocalProductSession(options) {
  const startup = { close: () => discardPrepared(options) };
  try { return await startLocalProductSession(options, startup); }
  catch (error) {
    if (!options) throw error;
    const cleanup = await startup.close();
    if (!isNativeTerminalExecution(options.registry, options.execution, options.permit)) throw error;
    const terminal = cleanup?.result?.terminal;
    const resourceCleanupVerified = cleanup?.resourceCleanupVerified === true;
    const verified = resourceCleanupVerified && cleanup.result.phase === 'closed' &&
      terminal?.verified === true && terminal?.released === true;
    Object.defineProperty(error, 'startupCleanup', { enumerable: true, value: Object.freeze({
      phase: verified ? 'closed' : 'unverified', verified, resourceCleanupVerified,
      terminalStatus: ['stopped', 'unknown', 'not-started'].includes(terminal?.status) ? terminal.status : 'unverified',
      controllerExitVerified: terminal?.controllerExitVerified === true,
      workerExitVerified: terminal?.workerExitVerified === true,
      guardExitVerified: terminal?.guardExitVerified === true
    }) });
    throw error;
  }
}
async function prepareLocalProductSession(options) {
  const start = process.hrtime.bigint(), wall = Date.now();
  const execution = await prepareTerminalExecution(options);
  if (Date.now() - wall >= 5000 || process.hrtime.bigint() - start >= 5000000000n) { await discardPrepared({ registry: options.registry, execution, permit: execution.permit }); fail(); }
  const session = await createLocalProductSession({ registry: options.registry, execution, permit: execution.permit, requestedPort: options.port ?? 0 });
  if (Date.now() - wall >= 10000 || process.hrtime.bigint() - start >= 10000000000n) { await session.stop(); fail(); }
  return session;
}
module.exports = { createLocalProductSession, prepareLocalProductSession, OWNER_HANDOFF_SEMANTICS, isLocalProductSession };
