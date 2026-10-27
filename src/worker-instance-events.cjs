'use strict';
// Explicit offline v2 integration. No native manager, production switch or remote tools.
const crypto = require('node:crypto');
const { isInstanceManager } = require('./worker-instances.cjs');
const { isPrototypeBackend } = require('./worker-mcp.cjs');
const { parseInstanceBinding, createInstanceLifecycle, openInstanceGuardStore } = require('./worker-lifecycle.cjs');
const { authorizationFingerprint, prepareGuardRegistration, writeGuardEvent, runGuardEvent, createInjectedGuardManager } = require('./worker-guard.cjs');
const protocols = new WeakSet();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail = code => { throw Object.assign(new Error(code), { code }); };
const freeze = value => { Object.freeze(value); for (const v of Object.values(value)) if (v && typeof v === 'object') freeze(v); return value; };

async function createInstanceProtocol({ registry, manager, generations, stateDirectory } = {}) {
  if (!isInstanceManager(manager, registry)) fail('WORKER_V2_MANAGER_REQUIRED');
  const ledger = await registry.inspect(), selected = {};
  if (!generations || Object.keys(generations).sort().join(',') !== 'controller,guard,worker') fail('WORKER_V2_BINDING_INVALID');
  for (const role of ['worker', 'controller', 'guard']) {
    const entry = ledger.entries.find(e => e.role === role && e.generationId === generations[role] && e.observed);
    if (!entry) fail('WORKER_V2_GENERATION_UNREGISTERED'); selected[role] = entry.observed;
  }
  const context = freeze(ledger.context);
  const binding = freeze(parseInstanceBinding({ version: 2, ...selected, generations, workspace: context.workspace,
    workerRuntimeInstanceId: context.workerRuntimeInstanceId, deadline: context.deadline }));
  const check = async () => {
    const current = await registry.inspect();
    if (!same(current.context, context) || Object.keys(selected).some(role => !current.entries.some(e =>
      e.role === role && e.generationId === binding.generations[role] && same(e.observed, selected[role])))) fail('WORKER_V2_BINDING_INVALID');
  };
  const projected = (lease, trigger = 'stop') => ({
    snapshot: async () => {
      await check(); const state = await manager.snapshot(lease), result = {};
      for (const role of ['worker', 'controller']) {
        result[role] = state[role].running ? binding[role] : null;
        result[role + 'GroupEmpty'] = state[role].groupEmpty;
        result[role + 'LastInvocationId'] = binding[role].invocationId;
      }
      return result;
    },
    stopController: async (expected, reason) => {
      if (!same(expected, binding.controller)) fail('WORKER_V2_BINDING_INVALID');
      await check(); await manager.stop('controller', lease, { reason }); return { matched: true };
    },
    stopWorker: async expected => {
      if (!same(expected, binding.worker)) fail('WORKER_V2_BINDING_INVALID');
      await check(); await manager.stop('worker', lease, { reason: trigger }); return { matched: true };
    }
  });
  const sessions = new Map(); let protocol;
  const guardManager = createInjectedGuardManager({
    acquire: async (expected, event, { readonly = false } = {}) => {
      await check(); if (!same(expected, binding)) fail('WORKER_V2_BINDING_INVALID');
      const original = await manager.acquire(binding.generations, { observeRetired: readonly, allowRetired: true });
      const lease = freeze({ leaseId: original.leaseId, bindingHash: hash(binding), cooperative: true });
      sessions.set(lease.leaseId, { original, readonly, reason: event.reason }); return lease;
    },
    snapshot: lease => projected(original(lease)).snapshot(),
    stopController: (expected, reason, lease) => projected(original(lease)).stopController(expected, reason),
    stopWorker: (expected, lease) => projected(original(lease), sessions.get(lease.leaseId).reason).stopWorker(expected),
    finish: async (lease, outcome) => {
      const session = sessions.get(lease.leaseId); original(lease);
      if (outcome.verified && !session.readonly) {
        // Retirement is an idempotent observation if C2 already closed the process.
        await manager.stop('controller', session.original, { reason: session.reason });
        if (outcome.status === 'stopped') await manager.stop('worker', session.original, { reason: session.reason });
      }
      const result = await manager.finish(session.original, outcome);
      if (result.released) sessions.delete(lease.leaseId); return result;
    }
  });
  function original(lease) {
    const session = sessions.get(lease?.leaseId);
    if (!session || lease.bindingHash !== hash(binding) || lease.cooperative !== true) fail('WORKER_V2_LEASE_UNKNOWN');
    return session.original;
  }
  async function prepare(backend, bootstrapPermit) {
      await check();
      if (!isPrototypeBackend(backend) || backend.directory !== stateDirectory ||
          authorizationFingerprint(backend.workspace, backend.deadline) !== context.authorizationHash) fail('WORKER_V2_BINDING_INVALID');
      const lease = await manager.acquire(binding.generations, bootstrapPermit === undefined ? {} : { bootstrapPermit }); let lifecycle, current = lease;
      const facade = { snapshot: () => projected(current).snapshot(), stopController: (...args) => projected(current).stopController(...args),
        stopWorker: (...args) => projected(current).stopWorker(...args) };
      try {
        const registered = bootstrapPermit === undefined ? await registry.read('bootstrap-complete.json') : null;
        const resumeIssuer = registered?.registered === true && registered.bindingHash === hash(binding);
        if (resumeIssuer) {
          const store = await protocol.openStore();
          if (hash(await store.read('guard-registration.json')) !== registered.registrationHash) fail('WORKER_V2_BINDING_INVALID');
        }
        lifecycle = await createInstanceLifecycle({ backend, manager: facade, binding, open: resumeIssuer, resumeIssuer });
        if (!resumeIssuer) await prepareGuardRegistration({ backend, protocol });
        await manager.finish(lease, { verified: true }); current = null;
      } catch (e) { await manager.finish(lease, { verified: false }).catch(() => {}); throw e; }
      if (bootstrapPermit !== undefined) {
        const store = await protocol.openStore(), registration = await store.read('guard-registration.json');
        const summary = { registered: true, bindingHash: hash(binding), registrationHash: hash(registration) };
        return require('./worker-bootstrap.cjs').bootstrapReceipt(bootstrapPermit, registry, binding.generations, summary,
          async () => { await store.check(); if ((await store.readLifecycle()).records.stop ||
              hash(await store.read('guard-registration.json')) !== summary.registrationHash)
            fail('WORKER_V2_BINDING_INVALID'); });
      }
      let called = false;
      return Object.freeze({ binding,
        prepareHandoff: async quiesce => {
          if (called) fail('WORKER_V2_HANDOFF_ALREADY_USED'); called = true;
          current = await manager.acquire(binding.generations);
          try {
            const result = await lifecycle.prepareHandoff(quiesce);
            await manager.finish(current, { verified: true }); return result;
          } catch (e) {
            // A rejected handoff may already have performed verified terminal cleanup.
            // Release only after the same C2 stop/receipt and v2 generation checks succeed.
            try {
              const stopped = await lifecycle.stop('stop'); if (!stopped.verified) throw new Error('UNVERIFIED');
              await manager.stop('controller', current); await manager.stop('worker', current);
              await manager.finish(current, { verified: true });
            } catch { await manager.finish(current, { verified: false }).catch(() => {}); }
            throw e;
          }
          finally { current = null; }
        }
      });
  }
  protocol = Object.freeze({
    binding, manager: guardManager,
    openStore: async () => {
      await check(); const store = await openInstanceGuardStore(stateDirectory, binding), before = store.check;
      return { ...store, check: async () => { await check(); await before(); } };
    },
    openLifecycle: options => createInstanceLifecycle({ ...options, binding, open: true }),
    prepare: backend => prepare(backend),
    prepareBeforeAdmission: (backend, permit) => {
      if (!require('./worker-bootstrap.cjs').isBootstrapPermit(permit)) return Promise.reject(new Error('WORKER_BOOTSTRAP_PERMIT_INVALID'));
      return prepare(backend, permit);
    },
    writeEvent: async reason => {
      const store = await protocol.openStore();
      if (await store.read('guard-event.json')) fail('WORKER_GUARD_EVENT_EXISTS');
      if (['stop', 'panic', 'expired', 'revoked'].includes(reason)) await store.latchStop(reason);
      return writeGuardEvent({ stateDirectory, reason, protocol });
    },
    runEvent: (options = {}) => runGuardEvent({ ...options, stateDirectory, manager: guardManager, protocol })
  });
  protocols.add(protocol); return protocol;
}
module.exports = { createInstanceProtocol, isInstanceProtocol: value => protocols.has(value) };
