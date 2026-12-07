'use strict';
const { workspaceTrustKey } = require('./public.cjs');
// Explicit local prototype. No systemctl implementation, worker launch, command replay,
// remote tool or production backend selection. Only branded injected managers can execute.
const fs = require('node:fs/promises');
const { readProcText } = require('./worker-proc.cjs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { z } = require('zod');
const { WorkerClient, MARKER, loadPrototype, processIdentity } = require('./worker-prototype.cjs');
const { isPrototypeBackend, verifyWorkerStopped } = require('./worker-mcp.cjs');
const { openGuardStore, openLifecycleGuard, readLifecycleRecords } = require('./worker-lifecycle.cjs');
const { parseGroups } = require('../scripts/worker-deployment-check.cjs');
const KIND = 'isolated-worker-event-guard-v1';
const backends = new WeakSet(), managers = new WeakSet();
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const freeze = value => { Object.freeze(value); for (const v of Object.values(value)) if (v && typeof v === 'object') freeze(v); return value; };
const key = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
const uuid = z.string().uuid(), digest = z.string().regex(/^[a-f0-9]{64}$/);
const reasonSchema = z.enum(['controller-exit', 'stop', 'panic', 'expired', 'revoked']);
const registrationSchema = z.object({ kind: z.literal(KIND), bindingHash: digest, authorizationHash: digest,
  socket: z.object({ dev: z.string().regex(/^\d+$/), ino: z.string().regex(/^\d+$/) }).strict() }).strict();
const eventSchema = z.object({ kind: z.literal(KIND), eventId: uuid, bindingHash: digest, registrationHash: digest,
  reason: reasonSchema, issuedAt: z.number().safe(), cleanupUntil: z.number().safe(), bootMs: z.number().nonnegative() }).strict();
const fail = code => { const e = new Error(code); e.code = code; e.actionMayHaveCompleted = true; throw e; };
// Never echo arbitrary manager exceptions: even an uppercase error can contain a token.
const publicCodes = new Set([
  'INVALID_ARGUMENT',
  'PERMISSION_DENIED',
  'WORKER_GUARD_BINDING_CHANGED',
  'WORKER_GUARD_BINDING_INVALID',
  'WORKER_GUARD_BOOT_MISMATCH',
  'WORKER_GUARD_BUDGET_EXPIRED',
  'WORKER_GUARD_CONTROLLER_EXIT_PENDING',
  'WORKER_GUARD_EVENT_BUSY',
  'WORKER_GUARD_EVENT_CHANGED',
  'WORKER_GUARD_EVENT_EXISTS',
  'WORKER_GUARD_EVENT_INCOMPLETE',
  'WORKER_GUARD_EVENT_INVALID',
  'WORKER_GUARD_FAILED_UNVERIFIED',
  'WORKER_GUARD_GENERATION_BUSY',
  'WORKER_GUARD_GENERATION_CHANGED',
  'WORKER_GUARD_IDENTITY_UNVERIFIED',
  'WORKER_GUARD_LEASE_FINISH_UNVERIFIED',
  'WORKER_GUARD_LEASE_UNVERIFIED',
  'WORKER_GUARD_MANAGER_REQUIRED',
  'WORKER_GUARD_NON_ROOT_LINUX_REQUIRED',
  'WORKER_GUARD_REGISTRATION_EXISTS',
  'WORKER_GUARD_REGISTRATION_INVALID',
  'WORKER_GUARD_REGISTRATION_REFUSED',
  'WORKER_GUARD_RESULT_UNVERIFIED',
  'WORKER_GUARD_RESULT_WRITE_UNVERIFIED',
  'WORKER_GUARD_RETRY_STATE_CHANGED',
  'WORKER_GUARD_SELF_GROUP_REFUSED',
  'WORKER_GUARD_SOCKET_CHANGED',
  'WORKER_GUARD_STATE_INVALID',
  'WORKER_GUARD_TIMEOUT_UNVERIFIED',
  'WORKER_LIFECYCLE_CONTROLLER_NOT_EXITED',
  'WORKER_LIFECYCLE_IDENTITY_UNVERIFIED',
  'WORKER_LIFECYCLE_MANAGER_UNCERTAIN',
  'WORKER_LIFECYCLE_PRIVATE_STATE_INVALID',
  'WORKER_LIFECYCLE_STATE_WRITE_UNCERTAIN',
  'WORKER_LIFECYCLE_STOP_STATE_UNVERIFIED',
  'WORKER_LIFECYCLE_STOP_UNVERIFIED',
  'WORKER_STOP_UNVERIFIED',
]);
const codeOf = e => publicCodes.has(e?.code || e?.message) ? e.code || e.message : 'WORKER_GUARD_FAILED_UNVERIFIED';
const fingerprint = (w, deadline) => hash({ id: w.id, root: w.root, token: w.token, enabled: w.enabled, write: w.write,
  commands: w.commands, shell: w.shell, desktop: w.desktop, publicReadOnly: !!w.publicReadOnly, deadline,
  ...(w.filesystemTrust ? { workspaceTrust: workspaceTrustKey(w) } : {}) });
async function bounded(action, ms, onTimeout = () => {}) {
  let timer;
  try { return await Promise.race([Promise.resolve().then(action), new Promise((_, reject) => {
    timer = setTimeout(() => { onTimeout(); reject(Object.assign(new Error('WORKER_GUARD_TIMEOUT_UNVERIFIED'), { code: 'WORKER_GUARD_TIMEOUT_UNVERIFIED' })); }, Math.max(1, ms));
  })]); } finally { clearTimeout(timer); }
}
async function gone(identity) {
  try { const now = await processIdentity(identity.pid); return !same(key(now), identity) || ['Z', 'X'].includes(now.state); }
  catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return true; throw e; }
}
function parsed(schema, value, code) { const p = schema.safeParse(value); if (!p.success) fail(code); return p.data; }
async function registrationFor(store) {
  const r = parsed(registrationSchema, await store.read('guard-registration.json'), 'WORKER_GUARD_REGISTRATION_INVALID');
  if (r.bindingHash !== hash(store.binding)) fail('WORKER_GUARD_REGISTRATION_INVALID'); return r;
}
async function currentBoot(binding) {
  if ((await readProcText('/proc/sys/kernel/random/boot_id')).trim() !== binding.worker.processIdentity.bootId)
    fail('WORKER_GUARD_BOOT_MISMATCH');
}
async function privateSocket(directory, expected) {
  const st = await fs.lstat(path.join(directory, 'worker.sock'));
  if (!st.isSocket() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o600 ||
      String(st.dev) !== expected.dev || String(st.ino) !== expected.ino) fail('WORKER_GUARD_SOCKET_CHANGED');
}
async function observeRetry(backend, getSnapshot, binding, event, previous) {
  const snapshot = await getSnapshot();
  const receipt = await backend.verifyStopped();
  if (receipt && snapshot.controller === null && snapshot.worker === null && snapshot.controllerGroupEmpty === true &&
      snapshot.workerGroupEmpty === true && snapshot.controllerLastInvocationId === binding.controller.invocationId &&
      snapshot.workerLastInvocationId === binding.worker.invocationId && await gone(binding.controller.processIdentity))
    return { verified: true, status: 'stopped', receiptReason: receipt.reason };
  if (previous.status !== 'kept') fail('WORKER_GUARD_RETRY_STATE_CHANGED');
  const context = backend.store.readLifecycle ? await backend.store.readLifecycle() : await readLifecycleRecords(backend.directory), r = context.records;
  if (r.stop || !r.consumed || r.consumed.eventId !== event.eventId || !same(r.consumed.binding, binding) ||
      !r.permit || r.consumed.nonce !== r.permit.nonce || !same(snapshot.worker, binding.worker) || snapshot.controller !== null ||
      !await gone(binding.controller.processIdentity)) fail('WORKER_GUARD_RETRY_STATE_CHANGED');
  await backend.checkAuthorization(); await backend.info(); await context.recheck();
  const final = await getSnapshot();
  if (!same(final.worker, binding.worker) || final.controller !== null) fail('WORKER_GUARD_RETRY_STATE_CHANGED');
  return { verified: true, status: 'kept', permitConsumed: true };
}

function instanceProtocol(value) {
  if (value !== undefined && !require('./worker-instance-events.cjs').isInstanceProtocol(value)) fail('WORKER_GUARD_REGISTRATION_REFUSED');
  return value;
}
async function prepareGuardRegistration({ backend, protocol } = {}) {
  instanceProtocol(protocol);
  if (!isPrototypeBackend(backend)) fail('WORKER_GUARD_REGISTRATION_REFUSED');
  await backend.prepare(backend.workspace); await backend.privateSocket();
  const store = protocol ? await protocol.openStore() : await openGuardStore(backend.directory), b = store.binding;
  if (b.workerRuntimeInstanceId !== backend.workerRuntimeInstanceId || !same(b.worker.processIdentity, key(backend.identity)) ||
      b.workspace.id !== backend.workspace.id || b.workspace.root !== backend.workspace.root ||
      b.deadline !== new Date(backend.deadline).toISOString()) fail('WORKER_GUARD_REGISTRATION_REFUSED');
  const registration = { kind: KIND, bindingHash: hash(b), authorizationHash: fingerprint(backend.workspace, backend.deadline),
    socket: { dev: String(backend.socketStat.dev), ino: String(backend.socketStat.ino) } };
  if (!await store.once('guard-registration.json', registration)) fail('WORKER_GUARD_REGISTRATION_EXISTS');
  return { registered: true, bindingHash: registration.bindingHash, workerRuntimeInstanceId: b.workerRuntimeInstanceId };
}
async function writeGuardEvent({ stateDirectory, reason = 'controller-exit', protocol } = {}) {
  instanceProtocol(protocol);
  parsed(reasonSchema, reason, 'INVALID_ARGUMENT');
  const store = protocol ? await protocol.openStore() : await openGuardStore(stateDirectory), registration = await registrationFor(store); await currentBoot(store.binding);
  const issuedAt = Date.now(), event = { kind: KIND, eventId: crypto.randomUUID(), bindingHash: hash(store.binding),
    registrationHash: hash(registration), reason, issuedAt, cleanupUntil: issuedAt + 60000, bootMs: os.uptime() * 1000 };
  if (!await store.once('guard-event.json', event)) fail('WORKER_GUARD_EVENT_EXISTS');
  return { eventId: event.eventId, reason, cleanupUntil: new Date(event.cleanupUntil).toISOString() };
}
function createInjectedGuardManager(implementation) {
  if (!implementation || ['acquire', 'snapshot', 'stopController', 'stopWorker', 'finish'].some(k => typeof implementation[k] !== 'function'))
    fail('WORKER_GUARD_MANAGER_REQUIRED');
  const manager = Object.freeze(Object.fromEntries(['acquire', 'snapshot', 'stopController', 'stopWorker', 'finish']
    .map(k => [k, (...args) => implementation[k](...args)])));
  managers.add(manager); return manager;
}

class EventGuardBackend {
  constructor(directory, store, registration, checkBudget, snapshot) {
    const b = store.binding;
    Object.assign(this, { directory, store, registration, checkBudget, snapshot, parentStat: store.parentStat,
      workspace: { id: b.workspace.id, root: b.workspace.root }, rootStat: { dev: b.workspace.dev, ino: b.workspace.ino },
      identity: b.worker.processIdentity, workerRuntimeInstanceId: b.workerRuntimeInstanceId, deadline: Date.parse(b.deadline) });
    backends.add(this);
  }
  async config(allowExpired = false) {
    await this.store.check(); await currentBoot(this.store.binding);
    const { workspace: w, deadline } = await loadPrototype(path.join(this.directory, 'prototype.json'));
    if ((!allowExpired && Date.now() >= deadline) || deadline !== this.deadline || fingerprint(w, deadline) !== this.registration.authorizationHash)
      fail('PERMISSION_DENIED');
    const root = await fs.stat(w.root);
    if (String(root.dev) !== this.rootStat.dev || String(root.ino) !== this.rootStat.ino) fail('PERMISSION_DENIED');
    await privateSocket(this.directory, this.registration.socket); return w;
  }
  async checkAuthorization() { this.checkBudget(); await this.config(); }
  async info() {
    this.checkBudget(); const w = await this.config();
    const info = await new WorkerClient(path.join(this.directory, 'worker.sock'), w.token, { requestTimeoutMs: 1000 }).call('info');
    if (info.prototype !== MARKER || info.runtimeInstanceId !== this.workerRuntimeInstanceId || info.workspaceId !== this.workspace.id ||
        info.root !== this.workspace.root || Date.parse(info.deadline) !== this.deadline || info.commandMode !== w.commandMode ||
        !info.processIdentity || !same(key(info.processIdentity), this.identity) || await gone(this.identity)) fail('WORKER_GUARD_IDENTITY_UNVERIFIED');
    return info;
  }
  verifyStopped() { return verifyWorkerStopped(this); }
  stop(reason) {
    return this.stopping ||= (async () => {
      const already = await this.verifyStopped(); if (already) return already;
      this.checkBudget();
      const snapshot = await this.snapshot();
      if (!same(snapshot.worker, this.store.binding.worker)) fail('WORKER_GUARD_GENERATION_CHANGED');
      // One pinned RPC attempt; revocation/expiry or missing config falls back to old
      // receipt verification and the leased manager. Never obtain a replacement token/socket.
      try {
        await this.info(); // Never send stop to a replacement or merely matching socket inode.
        const w = await this.config(true); if (await gone(this.identity)) fail('WORKER_GUARD_IDENTITY_UNVERIFIED'); this.checkBudget();
        await new WorkerClient(path.join(this.directory, 'worker.sock'), w.token, { requestTimeoutMs: 1000 }).call('stop', { reason });
      } catch { /* No replay. Independent deadline/revocation may already be stopping this worker. */ }
      const until = Date.now() + 6000;
      do {
        this.checkBudget(); const verified = await this.verifyStopped(); if (verified) return verified;
        await new Promise(resolve => setTimeout(resolve, 50));
      } while (Date.now() < until);
      fail('WORKER_STOP_UNVERIFIED');
    })();
  }
}

async function runGuardEvent({ stateDirectory, manager, protocol, limits = {}, readGroups = () => fs.readFile('/proc/self/cgroup', 'utf8') } = {}) {
  const base = { prototype: KIND, deploymentReady: false, managerEvidence: managers.has(manager) ? 'injected-lab-manager' : 'none', atomicSystemdStop: false,
    cooperativeLeaseOnly: true, automaticReplay: false, ...(protocol ? { instanceBindingVersion: 2 } : {}) };
  if (!managers.has(manager)) return { ...base, status: 'unverified', verified: false, code: 'WORKER_GUARD_MANAGER_REQUIRED', actionMayHaveCompleted: false };
  let store, event, lease, uncertain = false, aborted = false, outcome, firstResult, replayed = false;
  const enteredAt = Date.now(), enteredBoot = os.uptime() * 1000;
  const totalMs = limits.totalMs ?? 60000, managerMs = limits.managerMs ?? 1500, controllerWaitMs = limits.controllerWaitMs ?? 15000;
  if (![totalMs, managerMs, controllerWaitMs].every(Number.isSafeInteger) || totalMs < 100 || totalMs > 60000 ||
      managerMs < 50 || managerMs > 1500 || totalMs < 2 * managerMs + 100 || controllerWaitMs < 50 || controllerWaitMs > 15000)
    return { ...base, status: 'unverified', verified: false, code: 'INVALID_ARGUMENT', actionMayHaveCompleted: false };
  let deadline, bootDeadline;
  const checkBudget = () => {
    if (aborted || Date.now() >= deadline || Date.now() < event.issuedAt || os.uptime() * 1000 >= bootDeadline)
      fail('WORKER_GUARD_BUDGET_EXPIRED');
  };
  const call = async (fn, ms = managerMs) => {
    checkBudget(); await store.check();
    if (hash(await store.read('guard-registration.json')) !== event.registrationHash || !same(await store.read('guard-event.json'), event))
      fail('WORKER_GUARD_EVENT_CHANGED');
    return bounded(fn, Math.min(ms, deadline - Date.now()), () => { uncertain = true; aborted = true; });
  };
  try {
    instanceProtocol(protocol);
    if (protocol && protocol.manager !== manager) fail('WORKER_GUARD_MANAGER_REQUIRED');
    if (process.platform !== 'linux' || process.getuid() === 0) fail('WORKER_GUARD_NON_ROOT_LINUX_REQUIRED');
    store = protocol ? await protocol.openStore() : await openGuardStore(stateDirectory); const binding = freeze(store.binding);
    const registration = freeze(await registrationFor(store));
    event = freeze(parsed(eventSchema, await store.read('guard-event.json'), 'WORKER_GUARD_EVENT_INVALID'));
    await currentBoot(binding);
    const now = Date.now(), bootMs = os.uptime() * 1000;
    if (event.bindingHash !== hash(binding) || event.registrationHash !== hash(registration) ||
        event.issuedAt > now || event.cleanupUntil <= now || event.cleanupUntil - event.issuedAt !== 60000 ||
        bootMs < event.bootMs || bootMs - event.bootMs >= 60000) fail('WORKER_GUARD_EVENT_INVALID');
    const reserve = Math.min(2000, Math.floor(totalMs / 4));
    deadline = Math.min(event.cleanupUntil, enteredAt + totalMs) - reserve;
    bootDeadline = Math.min(enteredBoot + totalMs, bootMs + event.cleanupUntil - now) - reserve;
    const groups = parseGroups(await readGroups());
    if (!groups.managerPath || groups.managerPath === '/' || groups.managerHierarchy !== binding.worker.managerHierarchy ||
        [binding.controller, binding.worker].some(u => u.controlGroup === groups.managerPath ||
          groups.managerPath.startsWith(u.controlGroup + '/') || u.controlGroup.startsWith(groups.managerPath + '/')))
      fail('WORKER_GUARD_SELF_GROUP_REFUSED');
    const claim = await store.read('guard-claim.json'), finished = await store.read('guard-finish.json'); firstResult = await store.read('guard-result.json');
    if (!claim && (firstResult || finished)) fail('WORKER_GUARD_EVENT_INVALID');
    if (claim && (!firstResult || firstResult.status === 'unverified' || !finished)) fail('WORKER_GUARD_EVENT_INCOMPLETE');
    if (claim && (claim.eventId !== event.eventId || claim.bindingHash !== event.bindingHash ||
        firstResult.eventId !== event.eventId || firstResult.bindingHash !== event.bindingHash ||
        finished.eventId !== event.eventId || finished.bindingHash !== event.bindingHash || finished.released !== true ||
        !['kept', 'stopped'].includes(firstResult.status))) fail('WORKER_GUARD_EVENT_INVALID');
    replayed = !!claim;
    const candidate = await call(() => manager.acquire(binding, event, { readonly: replayed }));
    if (!candidate || !uuid.safeParse(candidate.leaseId).success || candidate.bindingHash !== event.bindingHash || candidate.cooperative !== true) {
      uncertain = true; fail('WORKER_GUARD_LEASE_UNVERIFIED');
    }
    lease = freeze(candidate);
    if (!claim && !await store.once('guard-claim.json', { eventId: event.eventId, bindingHash: event.bindingHash, guard: key(await processIdentity()) }))
      fail('WORKER_GUARD_EVENT_BUSY');
    const wrapped = { snapshot: () => call(() => manager.snapshot(lease)),
      stopController: (expected, reason) => call(() => manager.stopController(expected, reason, lease), 10000),
      stopWorker: expected => call(() => manager.stopWorker(expected, lease)) };
    const backend = new EventGuardBackend(stateDirectory, store, registration, checkBudget, wrapped.snapshot);
    const lifecycle = protocol ? await protocol.openLifecycle({ backend, manager: wrapped }) : await openLifecycleGuard({ backend, manager: wrapped });
    if (event.reason === 'controller-exit') {
      const waitUntil = Math.min(deadline, Date.now() + controllerWaitMs);
      const waitBoot = os.uptime() * 1000 + controllerWaitMs;
      while (!await gone(binding.controller.processIdentity)) {
        if (Date.now() >= waitUntil || os.uptime() * 1000 >= waitBoot) fail('WORKER_GUARD_CONTROLLER_EXIT_PENDING');
        await new Promise(resolve => setTimeout(resolve, 25)); checkBudget();
      }
    }
    checkBudget();
    const result = await bounded(() => replayed ? observeRetry(backend, wrapped.snapshot, binding, event, firstResult) :
      event.reason === 'controller-exit' ? lifecycle.guard({ eventId: event.eventId }) : lifecycle.stop(event.reason),
      deadline - Date.now(), () => { uncertain = true; aborted = true; });
    checkBudget();
    outcome = { ...base, eventId: event.eventId, bindingHash: event.bindingHash, workerRuntimeInstanceId: binding.workerRuntimeInstanceId,
      status: result.status || (result.kept ? 'kept' : 'stopped'), verified: result.kept === true || result.verified === true,
      previousObservation: firstResult?.status || null, replayedEvent: !!claim,
      ...(result.kept || result.status === 'kept' ? { permitConsumed: !replayed, permitPreviouslyConsumed: replayed } : { receiptReason: result.receiptReason }) };
    if (!outcome.verified) fail('WORKER_GUARD_RESULT_UNVERIFIED');
  } catch (e) {
    outcome = { ...base, ...(event ? { eventId: event.eventId, bindingHash: event.bindingHash } : {}),
      status: 'unverified', verified: false, code: codeOf(e), actionMayHaveCompleted: !!lease || uncertain };
  }
  if (lease) {
    // Persist the physical observation while the lease is still held. A storage error
    // must quarantine rather than release a generation with no recoverable result.
    if (!replayed) {
      try {
        await store.once('guard-result.json', outcome);
        if (!same(await store.read('guard-result.json'), outcome)) fail('WORKER_GUARD_RESULT_WRITE_UNVERIFIED');
      }
      catch { outcome = { ...base, eventId: event.eventId, bindingHash: event.bindingHash, status: 'unverified', verified: false,
        code: 'WORKER_GUARD_RESULT_WRITE_UNVERIFIED', actionMayHaveCompleted: true }; }
    }
    try {
      const finish = await bounded(() => manager.finish(lease, { verified: outcome.verified && !uncertain, status: outcome.status }), managerMs);
      if (outcome.verified && finish?.released !== true || !outcome.verified && finish?.quarantined !== true) fail('WORKER_GUARD_LEASE_FINISH_UNVERIFIED');
      if (!replayed) {
        const completed = { eventId: event.eventId, bindingHash: event.bindingHash,
          released: finish.released === true, quarantined: finish.quarantined === true };
        await store.once('guard-finish.json', completed);
        if (!same(await store.read('guard-finish.json'), completed)) fail('WORKER_GUARD_LEASE_FINISH_UNVERIFIED');
      }
    } catch (e) { outcome = { ...base, eventId: event.eventId, bindingHash: event.bindingHash, status: 'unverified', verified: false,
      code: codeOf(e), actionMayHaveCompleted: true }; }
  }
  return outcome;
}
module.exports = { KIND, prepareGuardRegistration, writeGuardEvent, createInjectedGuardManager, runGuardEvent,
  authorizationFingerprint: fingerprint, isEventGuardBackend: value => backends.has(value) };
