'use strict';
// Explicit local staged prototype. No systemd notifications, native unit actions or public listener.
const fs = require('node:fs/promises');
const os = require('node:os');
const crypto = require('node:crypto');
const { z } = require('zod');
const { isDeepStrictEqual: same } = require('node:util');
const { parseInstanceBinding } = require('./worker-lifecycle.cjs');
const { processIdentity } = require('./worker-prototype.cjs');
const { isInstanceManager } = require('./worker-instances.cjs');
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const key = value => ({ pid: value.pid, bootId: value.bootId, startTime: value.startTime });
const ROLES_OWNER = ['worker', 'controller', 'guard'];
const fail = code => { throw Object.assign(new Error(code), { code }); };
const id = z.string().uuid(), pid = z.object({ pid: z.number().int().positive(), bootId: id, startTime: z.string().regex(/^\d+$/) }).strict();
const eventSchema = z.object({ eventId: id, reason: z.enum(['controller-exit', 'stop', 'panic', 'expired', 'revoked']),
  bindingHash: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
async function alive(expected) {
  try {
    const value = await processIdentity(expected.pid);
    return same(key(value), expected) && !['Z', 'X'].includes(value.state);
  } catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
}
function createStagedGuard({ binding: input, ownerIdentity, notify, execute,
  clock = { wall: () => Date.now(), boot: () => os.uptime() * 1000 } } = {}) {
  const binding = parseInstanceBinding(input), owner = pid.parse(ownerIdentity);
  if (typeof notify !== 'function' || typeof execute !== 'function' || typeof clock?.wall !== 'function' || typeof clock?.boot !== 'function' ||
      owner.bootId !== binding.guard.processIdentity.bootId || ['worker', 'controller', 'guard'].some(r => binding[r].processIdentity.pid === owner.pid))
    fail('WORKER_STAGED_OPTIONS_INVALID');
  const origin = { wall: clock.wall(), boot: clock.boot() }, left = Date.parse(binding.deadline) - origin.wall;
  if (!Number.isFinite(left) || left <= 0 || left > 1800000 || !Number.isFinite(origin.boot) || origin.boot < 0)
    fail('WORKER_STAGED_DEADLINE_INVALID');
  const cutoffBoot = origin.boot + left, bindingHash = hash(binding);
  let phase = 'created', event, result, pending, timer, abort, rejectBudget, untilBoot, untilWall, lastBoot = origin.boot, lastWall = origin.wall;
  function times() {
    const now = { wall: clock.wall(), boot: clock.boot() };
    if (!Number.isFinite(now.wall) || !Number.isFinite(now.boot) || now.wall < lastWall || now.boot < lastBoot)
      fail('WORKER_STAGED_CLOCK_CHANGED');
    lastWall = now.wall; lastBoot = now.boot; return now;
  }
  function expire(code) {
    abort?.abort(); rejectBudget?.(Object.assign(new Error(code), { code }));
  }
  function snapshot() {
    return Object.freeze({ phase, bindingHash, eventId: event?.eventId || null, deadline: binding.deadline,
      eventUntil: untilWall === undefined ? null : new Date(untilWall).toISOString(),
      guardExitVerified: false, deploymentReady: false, ...(result ? { result } : {}) });
  }
  return Object.freeze({ bindingHash,
    async arm() {
      if (phase !== 'created') fail('WORKER_STAGED_ALREADY_ARMED');
      if (binding.guard.processIdentity.pid !== process.pid || !same(key(await processIdentity()), binding.guard.processIdentity) || !await alive(owner))
        fail('WORKER_STAGED_IDENTITY_INVALID');
      const status = (await fs.readFile('/proc/' + owner.pid + '/status', 'utf8')).match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
      if (!status || status.slice(1).some(v => Number(v) !== process.getuid())) fail('WORKER_STAGED_IDENTITY_INVALID');
      const now = times(); if (now.wall >= Date.parse(binding.deadline) || now.boot >= cutoffBoot) fail('WORKER_STAGED_DEADLINE_INVALID');
      phase = 'armed'; return snapshot();
    },
    status: snapshot,
    tick() {
      try {
        const now = times();
        if (phase === 'executing' && (now.wall >= untilWall || now.boot >= untilBoot)) expire('WORKER_STAGED_EVENT_TIMEOUT');
        return { ...snapshot(), deadlineReached: now.wall >= Date.parse(binding.deadline) || now.boot >= cutoffBoot };
      } catch (e) {
        expire('WORKER_STAGED_CLOCK_CHANGED');
        if (phase === 'armed' || phase === 'created') phase = 'unverified';
        throw e;
      }
    },
    trigger(inputEvent) {
      const parsed = eventSchema.safeParse(inputEvent);
      if (!parsed.success || parsed.data.bindingHash !== bindingHash) return Promise.reject(new Error('WORKER_STAGED_EVENT_INVALID'));
      if (event) {
        if (!same(parsed.data, event)) return Promise.reject(new Error('WORKER_STAGED_EVENT_CONFLICT'));
        return pending; // The exact event shares a result; no second notification or execution.
      }
      if (phase !== 'armed') return Promise.reject(new Error('WORKER_STAGED_NOT_ARMED'));
      event = Object.freeze(parsed.data); phase = 'executing'; abort = new AbortController();
      pending = (async () => {
        try {
          const now = times(); untilBoot = Math.min(now.boot + 60000, cutoffBoot + 60000);
          untilWall = Math.min(now.wall + 60000, Date.parse(binding.deadline) + 60000);
          const budget = Math.floor(Math.min(untilBoot - now.boot, untilWall - now.wall));
          if (budget <= 0) fail('WORKER_STAGED_EVENT_TIMEOUT');
          const expired = new Promise((_, reject) => { rejectBudget = reject;
            timer = setTimeout(() => expire('WORKER_STAGED_EVENT_TIMEOUT'), budget); });
          const work = async () => {
            await notify('READY=1', { signal: abort.signal });
            this.tick(); if (abort.signal.aborted) fail('WORKER_STAGED_EVENT_TIMEOUT');
            const value = await execute(event, { signal: abort.signal, untilWall, untilBoot });
            this.tick(); if (abort.signal.aborted) fail('WORKER_STAGED_EVENT_TIMEOUT');
            if (value?.verified !== true || !['kept', 'stopped'].includes(value.status)) fail('WORKER_STAGED_EVENT_UNVERIFIED');
            const final = times();
            if (value.status === 'kept' && (final.wall >= Date.parse(binding.deadline) || final.boot >= cutoffBoot)) fail('WORKER_STAGED_EVENT_UNVERIFIED');
            return Object.freeze({ verified: true, status: value.status, eventId: event.eventId, guardExitVerified: false });
          };
          result = await Promise.race([work(), expired]); phase = 'complete';
        } catch (e) {
          result = Object.freeze({ verified: false, status: 'unverified', eventId: event.eventId, guardExitVerified: false,
            code: /^WORKER_STAGED_[A-Z_]+$/.test(e.code || '') ? e.code : 'WORKER_STAGED_EVENT_UNVERIFIED' }); phase = 'unverified';
        } finally { clearTimeout(timer); rejectBudget = null; }
        return result;
      })();
      return pending;
    },
    async ownerDisconnected(inputEvent) {
      if (await alive(owner)) fail('WORKER_STAGED_OWNER_STILL_ALIVE');
      if (inputEvent?.reason !== 'stop') fail('WORKER_STAGED_EVENT_INVALID');
      return this.trigger(inputEvent);
    },
    dispose() { clearTimeout(timer); if (phase === 'executing') expire('WORKER_STAGED_DISPOSED'); else if (phase === 'armed' || phase === 'created') phase = 'disposed'; }
  });
}

// The handler is attached only to the pinned guard child's private IPC channel by the local owner.
// It is not an arbitrary target/command RPC, and the lease always belongs to the owner manager.
function createOwnerBridge({ registry, manager, generations: inputGenerations, guardIdentity,
  clock = { wall: () => Date.now(), boot: () => os.uptime() * 1000 } } = {}) {
  if (!isInstanceManager(manager, registry) || typeof clock?.wall !== 'function' || typeof clock?.boot !== 'function') fail('WORKER_OWNER_MANAGER_REQUIRED');
  const parsedGenerations = z.object({ worker: id, controller: id, guard: id }).strict().safeParse(inputGenerations);
  if (!parsedGenerations.success) fail('WORKER_OWNER_GENERATIONS_INVALID');
  // Pin this bridge's scope, not the caller's mutable next-generation bookkeeping.
  const generations = Object.freeze(parsedGenerations.data);
  const guard = pid.parse(guardIdentity), cache = new Map(), reads = new Map(); let busy = false;
  const startWall = clock.wall(), startBoot = clock.boot(), untilWall = Date.parse(registry.context.deadline) + 70000;
  const untilBoot = startBoot + untilWall - startWall; let poisoned = false, lastWall = startWall, lastBoot = startBoot;
  if (!Number.isFinite(startWall) || !Number.isFinite(startBoot) || startBoot < 0 || untilWall <= startWall || untilWall - startWall > 1870000)
    fail('WORKER_OWNER_BUDGET_EXPIRED');
  function budget() {
    const wall = clock.wall(), boot = clock.boot();
    if (poisoned || !Number.isFinite(wall) || !Number.isFinite(boot) || wall < lastWall || boot < lastBoot || wall >= untilWall || boot >= untilBoot) {
      poisoned = true; fail('WORKER_OWNER_BUDGET_EXPIRED');
    }
    lastWall = wall; lastBoot = boot;
  }
  const methods = {
    acquire: z.object({ generations: z.object({ worker: id, controller: id, guard: id }).strict(),
      observeRetired: z.boolean(), allowRetired: z.boolean() }).strict(),
    snapshot: z.object({ lease: z.record(z.unknown()) }).strict(),
    stop: z.object({ role: z.enum(['worker', 'controller']), lease: z.record(z.unknown()),
      reason: z.enum(['controller-exit', 'stop', 'panic', 'expired', 'revoked']) }).strict(),
    finish: z.object({ lease: z.record(z.unknown()), verified: z.boolean() }).strict()
  };
  const leases = new Map();
  async function check() {
    budget();
    const ledger = await registry.inspect(), selected = ledger.entries.find(e => e.role === 'guard' && e.generationId === generations.guard);
    if (ROLES_OWNER.some(role => ledger.entries.some(e => e.role === role && e.generationId === generations[role] &&
        e.observed?.processIdentity.pid === process.pid)) || !selected || !same(selected.observed?.processIdentity, guard) || !await alive(guard))
      fail('WORKER_OWNER_GUARD_CHANGED');
    const uid = (await fs.readFile('/proc/' + guard.pid + '/status', 'utf8')).match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
    if (!uid || uid.slice(1).some(v => Number(v) !== process.getuid())) fail('WORKER_OWNER_GUARD_CHANGED');
    budget();
  }
  return Object.freeze({
    status: () => ({ cachedRequests: cache.size, busy, until: new Date(untilWall).toISOString() }),
    async handle(message) {
      const envelope = z.object({ id, method: z.enum(['acquire', 'snapshot', 'stop', 'finish']), params: z.unknown() }).strict().safeParse(message);
      let raw;
      try { raw = JSON.stringify(message); } catch { fail('WORKER_OWNER_REQUEST_INVALID'); }
      if (!envelope.success || typeof raw !== 'string' || Buffer.byteLength(raw) > 16384) fail('WORKER_OWNER_REQUEST_INVALID');
      const q = envelope.data, p = methods[q.method].safeParse(q.params);
      if (!p.success) fail('WORKER_OWNER_REQUEST_INVALID');
      // Capture both replay identity and nested action data before the first I/O.
      // Validation above retains the original strict request fields and limits.
      let encoded, payload;
      try {
        encoded = JSON.stringify(q); const data = JSON.stringify(p.data);
        if (Buffer.byteLength(encoded) > 16384 || Buffer.byteLength(data) > 16384) fail('WORKER_OWNER_REQUEST_INVALID');
        payload = JSON.parse(data);
      }
      catch { fail('WORKER_OWNER_REQUEST_INVALID'); }
      await check();
      if (cache.has(q.id)) { const old = cache.get(q.id); if (old.encoded !== encoded) fail('WORKER_OWNER_REQUEST_REUSED'); return old.done; }
      if (reads.has(q.id)) { const old = reads.get(q.id); if (old.encoded !== encoded) fail('WORKER_OWNER_REQUEST_REUSED'); return old.done; }
      if (busy || q.method !== 'snapshot' && cache.size >= 64) fail('WORKER_OWNER_BUSY'); busy = true;
      let settle; const record = { encoded, done: new Promise(resolve => { settle = resolve; }) };
      (q.method === 'snapshot' ? reads : cache).set(q.id, record);
      try {
        let value;
        if (q.method === 'acquire') {
          if (!same(payload.generations, generations)) fail('WORKER_OWNER_SCOPE_CHANGED');
          value = await manager.acquire(generations, { observeRetired: payload.observeRetired, allowRetired: payload.allowRetired });
          leases.set(value.leaseId, value);
        } else {
          const lease = leases.get(payload.lease.leaseId);
          if (!lease || !same(lease, payload.lease)) fail('WORKER_OWNER_LEASE_UNKNOWN');
          if (q.method === 'snapshot') value = await manager.snapshot(lease);
          if (q.method === 'stop') value = await manager.stop(payload.role, lease, { reason: payload.reason });
          if (q.method === 'finish') { value = await manager.finish(lease, { verified: payload.verified }); if (value.released) leases.delete(lease.leaseId); }
        }
        await check(); record.reply = Object.freeze({ id: q.id, ok: true, value });
      } catch (e) {
        const known = new Set(['WORKER_V2_STARTUP_INCOMPLETE', 'WORKER_V2_LEASE_HELD', 'WORKER_V2_ACTION_UNCERTAIN',
          'WORKER_V2_ACQUIRE_UNVERIFIED', 'WORKER_V2_GENERATION_UNREGISTERED', 'WORKER_OWNER_SCOPE_CHANGED', 'WORKER_OWNER_LEASE_UNKNOWN']);
        record.reply = Object.freeze({ id: q.id, ok: false, code: 'WORKER_OWNER_ACTION_UNVERIFIED',
          cause: known.has(e.code) ? e.code : 'UNVERIFIED' });
      }
      finally { busy = false; settle(record.reply); reads.delete(q.id); }
      return record.reply;
    },
    async verifyGuardExit() {
      budget();
      if (await alive(guard)) fail('WORKER_OWNER_GUARD_STILL_ALIVE');
      const lease = await manager.acquire(generations, { allowRetired: true });
      try { await manager.stop('guard', lease); await manager.finish(lease, { verified: true }); }
      catch { await manager.finish(lease, { verified: false }).catch(() => {}); fail('WORKER_OWNER_EXIT_UNVERIFIED'); }
      budget(); return { verified: true, guardExitVerified: true, deploymentReady: false };
    }
  });
}
module.exports = { createStagedGuard, createOwnerBridge };
