'use strict';
// v2 lab registry/manager. No process launch or default MCP selection.
const fs = require('node:fs/promises');
const { readProcText } = require('./worker-proc.cjs');
const { constants } = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { z } = require('zod');
const { processIdentity } = require('./worker-prototype.cjs');
const ROLES = Object.freeze(['worker', 'controller', 'guard']);
const MAX_BYTES = 65536, MAX_ENTRIES = 32;
const uuid = z.string().uuid(), digits = z.string().regex(/^\d+$/);
const group = z.string().max(4096).refine(s => s.startsWith('/') && s !== '/' &&
  path.posix.normalize(s) === s && !s.endsWith('/') && !/[\x00-\x1f\x7f]/.test(s));
const identity = z.object({ pid: z.number().int().positive(), bootId: uuid, startTime: digits }).strict();
const observed = z.object({ unit: z.string(), invocationId: z.string().regex(/^[a-f0-9]{32}$/),
  processIdentity: identity, controlGroup: group, managerHierarchy: z.enum(['systemd-v1', 'unified-v2']),
  killMode: z.literal('control-group') }).strict();
const contextSchema = z.object({ bootId: uuid, workerRuntimeInstanceId: uuid,
  workspace: z.object({ id: z.string().min(1).max(256), root: z.string().max(4096).refine(s => path.isAbsolute(s) &&
    path.normalize(s) === s && !s.includes('\0')), dev: digits, ino: digits }).strict(),
  deadline: z.string().datetime(), authorizationHash: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const entrySchema = z.object({ generationId: uuid, role: z.enum(ROLES), unit: z.string(),
  state: z.enum(['reserved', 'bound', 'retired']), observed: observed.nullable() }).strict();
const ledgerSchema = z.object({ version: z.literal(2), context: contextSchema,
  entries: z.array(entrySchema).max(MAX_ENTRIES),
  execution: z.object({ leaseId: uuid, state: z.enum(['active', 'complete']) }).strict().nullable() }).strict();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = value => JSON.parse(JSON.stringify(value));
const freeze = value => { Object.freeze(value); for (const x of Object.values(value)) if (x && typeof x === 'object') freeze(x); return value; };
const nameFor = (role, id) => `localbridge-${role}-v2-${id.replaceAll('-', '')}.service`;
const fail = code => { throw Object.assign(new Error(code), { code }); };
function parse(schema, value) { const r = schema.safeParse(value); if (!r.success) fail('WORKER_V2_INPUT_INVALID'); return r.data; }
const inside = (a, b) => a === b || b.startsWith(a + '/');
const registries = new WeakSet(), managers = new WeakMap();

const PRIVATE_KINDS = Object.freeze({ 'ledger.json': 'LEDGER', 'launch-status.json': 'LAUNCH_STATE',
  'launch-owner.json': 'OWNER', 'lease.json': 'LEASE', 'prototype.json': 'CONFIG',
  'bootstrap-issued.json': 'BOOTSTRAP', 'bootstrap-complete.json': 'BOOTSTRAP' });
function privateStateFailure(name, check) {
  return Object.assign(new Error('WORKER_V2_PRIVATE_STATE_INVALID'), { code: 'WORKER_V2_PRIVATE_STATE_INVALID',
    privateState: Object.freeze({ kind: Object.hasOwn(PRIVATE_KINDS, name) ? PRIVATE_KINDS[name] : 'OTHER', check }) });
}

class Registry {
  async check() {
    const s = await fs.lstat(this.directory);
    if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== process.getuid() || (s.mode & 0o777) !== 0o700 ||
        s.dev !== this.stat.dev || s.ino !== this.stat.ino || await fs.realpath(this.directory) !== this.directory ||
        (await readProcText('/proc/sys/kernel/random/boot_id')).trim() !== this.context.bootId)
      fail('WORKER_V2_PRIVATE_STATE_INVALID');
  }
  async read(name) {
    await this.check(); let h, check = 'OPEN';
    try {
      h = await fs.open(path.join(this.directory, name), constants.O_RDONLY | constants.O_NOFOLLOW);
      check = 'STAT'; const s = await h.stat();
      check = 'TYPE'; if (!s.isFile()) throw privateStateFailure(name, check);
      check = 'ATTRIBUTES'; if (s.uid !== process.getuid() || (s.mode & 0o777) !== 0o600) throw privateStateFailure(name, check);
      check = 'LINKS'; if (s.nlink !== 1) throw privateStateFailure(name, check);
      check = 'SIZE'; if (s.size > MAX_BYTES) throw privateStateFailure(name, check);
      // Size is only an allocation hint, never an EOF or trust boundary.
      // Small metadata need not zero-fill 64 KiB on every fresh observation.
      let buffer = Buffer.alloc(Math.min(MAX_BYTES + 1, Math.max(1, s.size + 1))), size = 0;
      check = 'READ';
      while (size < MAX_BYTES + 1) {
        if (size === buffer.length) {
          // Unexpected growth gets the full original allowance in one step.
          const larger = Buffer.alloc(MAX_BYTES + 1);
          buffer.copy(larger, 0, 0, size); buffer = larger;
        }
        const r = await h.read(buffer, size, buffer.length - size, null);
        if (!r.bytesRead) break;
        size += r.bytesRead;
      }
      check = 'SIZE'; if (size > MAX_BYTES) throw privateStateFailure(name, check);
      check = 'JSON'; return JSON.parse(buffer.subarray(0, size).toString('utf8'));
    } catch (e) { if (e.code === 'ENOENT') return null; throw privateStateFailure(name, check); }
    finally { await h?.close(); }
  }
  async ledger() { return this.validateLedger(await this.read('ledger.json')); }
  validateLedger(raw) {
    const value = parse(ledgerSchema, raw);
    if (!same(value.context, this.context)) fail('WORKER_V2_CONTEXT_CHANGED');
    const ids = new Set(), names = new Set(), active = new Set(), invocations = new Set();
    if (value.entries.filter(e => e.role === 'worker').length > 1) fail('WORKER_V2_LEDGER_INVALID');
    for (const e of value.entries) {
      if (e.unit !== nameFor(e.role, e.generationId) || ids.has(e.generationId) || names.has(e.unit) ||
          (e.state === 'reserved') !== (e.observed === null) || e.observed &&
          (e.observed.unit !== e.unit || e.observed.processIdentity.bootId !== this.context.bootId ||
            !e.observed.controlGroup.endsWith('/' + e.unit) || invocations.has(e.observed.invocationId)) ||
          e.state !== 'retired' && active.has(e.role)) fail('WORKER_V2_LEDGER_INVALID');
      ids.add(e.generationId); names.add(e.unit); if (e.observed) invocations.add(e.observed.invocationId); if (e.state !== 'retired') active.add(e.role);
    }
    return value;
  }
  async lock(kind, bootstrap = null) {
    if (bootstrap !== null && (kind !== 'execution' || !require('./worker-bootstrap.cjs').isBootstrapAssociation(bootstrap, this))) fail('WORKER_BOOTSTRAP_PERMIT_INVALID');
    await this.check(); let h;
    const record = { version: 2, kind, leaseId: crypto.randomUUID(), owner: await processIdentity(), ...(bootstrap ? { bootstrap } : {}) };
    try {
      h = await fs.open(path.join(this.directory, 'lease.json'), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
      await h.writeFile(JSON.stringify(record)); await h.sync();
    } catch (e) { if (e.code === 'EEXIST') fail('WORKER_V2_LEASE_HELD'); fail('WORKER_V2_STATE_UNCERTAIN'); }
    finally { await h?.close(); }
    return record;
  }
  async unlock(lock) {
    if (!same(await this.read('lease.json'), lock)) fail('WORKER_V2_LEASE_CHANGED');
    await fs.unlink(path.join(this.directory, 'lease.json'));
    const dir = await fs.open(this.directory, constants.O_RDONLY | constants.O_DIRECTORY);
    try { await dir.sync(); } finally { await dir.close(); }
  }
  async save(value) {
    const text = JSON.stringify(value); if (Buffer.byteLength(text) > MAX_BYTES) fail('WORKER_V2_CAPACITY');
    await this.check(); let h;
    try {
      h = await fs.open(path.join(this.directory, 'ledger.next'), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
      await h.writeFile(text); await h.sync(); await h.close(); h = null;
      await this.check(); await fs.rename(path.join(this.directory, 'ledger.next'), path.join(this.directory, 'ledger.json'));
      const dir = await fs.open(this.directory, constants.O_RDONLY | constants.O_DIRECTORY);
      try { await dir.sync(); } finally { await dir.close(); }
      if (!same(await this.ledger(), value)) fail('WORKER_V2_STATE_UNCERTAIN');
    } finally { await h?.close(); }
  }
  async mutate(change) {
    const lock = await this.lock('mutation'); let writing = false;
    try {
      const ledger = await this.ledger();
      if (ledger.execution?.state === 'active') fail('WORKER_V2_EXECUTION_INCOMPLETE');
      const result = change(ledger);
      writing = true; await this.save(ledger); await this.unlock(lock); return freeze(clone(result));
    } catch (e) { if (!writing) await this.unlock(lock); throw e; }
  }
  allocate(role) {
    if (!ROLES.includes(role)) return Promise.reject(new Error('WORKER_V2_ROLE_INVALID'));
    return this.mutate(ledger => {
      if (Date.now() >= Date.parse(this.context.deadline)) fail('WORKER_V2_AUTHORIZATION_EXPIRED');
      if (ledger.entries.length >= MAX_ENTRIES) fail('WORKER_V2_CAPACITY');
      if (ledger.entries.some(e => e.role === role && (role === 'worker' || e.state !== 'retired'))) fail('WORKER_V2_ROLE_ALREADY_ALLOCATED');
      const generationId = crypto.randomUUID();
      if (ledger.entries.some(e => e.generationId === generationId || e.unit === nameFor(role, generationId))) fail('WORKER_V2_NAME_COLLISION');
      const entry = { generationId, role, unit: nameFor(role, generationId), state: 'reserved', observed: null };
      ledger.entries.push(entry); return entry;
    });
  }
  bind(generationId, value) {
    const id = parse(uuid, generationId), unit = parse(observed, value);
    return this.mutate(ledger => {
      if (Date.now() >= Date.parse(this.context.deadline)) fail('WORKER_V2_AUTHORIZATION_EXPIRED');
      const entry = ledger.entries.find(e => e.generationId === id);
      if (!entry || entry.state !== 'reserved' || entry.unit !== unit.unit || unit.processIdentity.bootId !== this.context.bootId || !unit.controlGroup.endsWith('/' + unit.unit))
        fail('WORKER_V2_BINDING_REFUSED');
      if (ledger.entries.some(e => e.observed && e.observed.invocationId === unit.invocationId)) fail('WORKER_V2_IDENTITY_REUSED');
      for (const other of ledger.entries.filter(e => e.state === 'bound')) {
        if (other.observed.processIdentity.pid === unit.processIdentity.pid || other.observed.invocationId === unit.invocationId ||
            other.observed.managerHierarchy !== unit.managerHierarchy || inside(other.observed.controlGroup, unit.controlGroup) ||
            inside(unit.controlGroup, other.observed.controlGroup)) fail('WORKER_V2_GROUP_OR_IDENTITY_CONFLICT');
      }
      entry.observed = unit; entry.state = 'bound'; return entry;
    });
  }
  async inspect() { return freeze(clone(await this.ledger())); }
}

async function openInstanceRegistry({ directory, context, existingOnly = false } = {}) {
  if (typeof existingOnly !== 'boolean' || process.platform !== 'linux' || process.getuid() === 0 || typeof directory !== 'string' ||
      !path.isAbsolute(directory) || path.normalize(directory) !== directory || directory.includes('\0')) fail('WORKER_V2_PRIVATE_STATE_INVALID');
  const c = parse(contextSchema, context);
  if (new Date(Date.parse(c.deadline)).toISOString() !== c.deadline) fail('WORKER_V2_INPUT_INVALID');
  const registry = Object.assign(new Registry(), { directory, context: freeze(c), stat: await fs.lstat(directory) });
  await registry.check();
  const root = await fs.lstat(c.workspace.root);
  if (!root.isDirectory() || root.isSymbolicLink() || await fs.realpath(c.workspace.root) !== c.workspace.root ||
      String(root.dev) !== c.workspace.dev || String(root.ino) !== c.workspace.ino) fail('WORKER_V2_ROOT_CHANGED');
  if (!await registry.read('ledger.json')) {
    if (existingOnly) fail('WORKER_V2_EXISTING_STATE_REQUIRED');
    const lock = await registry.lock('initialization');
    if (await registry.read('ledger.json')) { await registry.unlock(lock); fail('WORKER_V2_INITIALIZATION_RACE'); }
    await registry.save({ version: 2, context: c, entries: [], execution: null }); await registry.unlock(lock);
  }
  await registry.ledger(); registries.add(registry); return registry;
}

// The injected driver must compare the complete expected identity at the action boundary.
// This cooperative protocol cannot constrain another process of the same UID or root.
function createInstanceManager({ registry, driver, timeoutMs = 1500, budgetMs = 60000 } = {}) {
  if (!registries.has(registry) || !driver || typeof driver.inspect !== 'function' || typeof driver.stop !== 'function' ||
      !Number.isInteger(timeoutMs) || timeoutMs < 20 || timeoutMs > 1500 || !Number.isInteger(budgetMs) ||
      budgetMs < timeoutMs || budgetMs > 60000) fail('WORKER_V2_MANAGER_REQUIRED');
  const evidence = require('./worker-systemd.cjs').isSystemdInstanceDriver(driver) ? 'native-adapter-unaccepted' : 'injected-driver-only';
  const sessions = new Map();
  async function startupGate() {
    const owner = await registry.read('launch-owner.json'), status = await registry.read('launch-status.json');
    if ((owner || status) && (![1, 2].includes(owner?.version) || status?.version !== owner.version || status.phase !== 'admitted' ||
        owner.launchId !== status.launchId || !same(owner.context, registry.context))) fail('WORKER_V2_STARTUP_INCOMPLETE');
    if (owner?.version === 2) {
      const proof = await registry.read('bootstrap-complete.json');
      if (owner.mode !== 'staged-guard' || status.mode !== owner.mode || proof?.launchId !== owner.launchId ||
          proof.registered !== true || !same(proof.generations, status.generations)) fail('WORKER_V2_STARTUP_INCOMPLETE');
    }
  }
  async function bounded(fn, session) {
    let timer;
    try { return await Promise.race([Promise.resolve().then(fn), new Promise((_, reject) => {
      timer = setTimeout(() => { session.uncertain = true; reject(new Error('WORKER_V2_ACTION_UNCERTAIN')); },
        Math.max(1, Math.min(timeoutMs, session.until - Date.now(), session.bootUntil - os.uptime() * 1000)));
    })]); } finally { clearTimeout(timer); }
  }
  async function check(s) {
    if (s.uncertain || Date.now() < s.started || Date.now() >= s.until || os.uptime() * 1000 >= s.bootUntil)
      fail('WORKER_V2_ACTION_UNCERTAIN');
    if (s.bootstrapCheck) await s.bootstrapCheck();
    if (!same(await registry.read('lease.json'), s.lock)) fail('WORKER_V2_LEASE_CHANGED');
    const ledger = await registry.ledger();
    if (!same(ledger, s.ledger)) fail('WORKER_V2_CONTEXT_CHANGED');
  }
  async function inspect(s, entry) {
    await check(s);
    const value = await bounded(() => driver.inspect(freeze(clone(entry.observed))), s);
    await check(s);
    if (value?.unit !== null) {
      const current = parse(observed, value?.unit);
      if (entry.state === 'retired' || !same(current, entry.observed)) fail('WORKER_V2_GENERATION_CHANGED');
      return { running: true, groupEmpty: false };
    }
    if (value.lastInvocationId !== entry.observed.invocationId || value.groupEmpty !== true)
      fail('WORKER_V2_GROUP_UNVERIFIED');
    return { running: false, groupEmpty: true };
  }
  async function use(lease, fn) {
    const s = sessions.get(lease?.leaseId);
    if (!s || !same(lease, s.public)) fail('WORKER_V2_LEASE_UNKNOWN');
    if (s.busy) fail('WORKER_V2_OPERATION_BUSY'); s.busy = true;
    try { await check(s); return await fn(s); }
    catch { s.uncertain = true; fail('WORKER_V2_ACTION_UNCERTAIN'); }
    finally { s.busy = false; }
  }
  const manager = Object.freeze({ deploymentReady: false, evidence, atomicSystemdStop: false,
    async acquire(generations, { observeRetired = false, allowRetired = false, bootstrapPermit } = {}) {
      if (typeof observeRetired !== 'boolean' || typeof allowRetired !== 'boolean') fail('WORKER_V2_INPUT_INVALID');
      const ids = parse(z.object(Object.fromEntries(ROLES.map(r => [r, uuid]))).strict(), generations);
      const bootstrap = bootstrapPermit !== undefined;
      if (bootstrap && (observeRetired || allowRetired || !require('./worker-bootstrap.cjs').isBootstrapPermit(bootstrapPermit)))
        fail('WORKER_BOOTSTRAP_PERMIT_INVALID');
      if (!bootstrap) await startupGate();
      const association = bootstrap ? await require('./worker-bootstrap.cjs').bootstrapAssociation(bootstrapPermit, registry, ids) : null;
      const lock = await registry.lock('execution', association), started = Date.now();
      let bootstrapCheck;
      try {
        if (bootstrap) bootstrapCheck = await require('./worker-bootstrap.cjs').consumeBootstrapPermit(bootstrapPermit, registry, ids);
        else await startupGate();
      } catch (e) { await registry.unlock(lock); throw e; }
      const s = { lock, started, until: started + budgetMs, bootUntil: os.uptime() * 1000 + budgetMs,
        ledger: await registry.ledger(), uncertain: false, busy: false, readonly: observeRetired || bootstrap, bootstrapCheck, ...(bootstrap ? { bootstrapPermit } : {}) };
      if (s.ledger.execution?.state === 'active') fail('WORKER_V2_EXECUTION_INCOMPLETE');
      s.ledger.execution = { leaseId: lock.leaseId, state: 'active' };
      const coordinated = bootstrap ? await require('./worker-bootstrap.cjs').coordinateBootstrapPublication(
        bootstrapPermit, registry, ids, 'ledger-active', () => registry.save(s.ledger), () => registry.inspect()) : false;
      if (!coordinated) await registry.save(s.ledger);
      s.entries = ROLES.map(role => s.ledger.entries.find(e => e.role === role && e.generationId === ids[role] && (e.state === 'bound' || (observeRetired || allowRetired) && e.state === 'retired')));
      // A failed acquisition keeps the durable lease: no new manager can silently take over.
      if (s.entries.some(e => !e)) fail('WORKER_V2_GENERATION_UNREGISTERED');
      s.public = freeze({ version: 2, leaseId: lock.leaseId, generations: ids, cooperative: true });
      try { for (const e of s.entries) await inspect(s, e); }
      catch (error) {
        // Preserve the established refusal and durable lease, with only a fixed
        // inner classification for the local coordinator. No raw exception escapes.
        throw Object.assign(new Error('WORKER_V2_ACQUIRE_UNVERIFIED'), { code: 'WORKER_V2_ACQUIRE_UNVERIFIED',
          operationCause: require('./worker-control-diagnostics.cjs').registrationFailureDiagnostic(error).cause });
      }
      sessions.set(lock.leaseId, s); return s.public;
    },
    snapshot(lease) { return use(lease, async s => { const result = {}; for (const e of s.entries) result[e.role] = await inspect(s, e); return result; }); },
    stop(role, lease, { reason = 'stop' } = {}) {
      if (!['stop', 'panic', 'expired', 'revoked', 'controller-exit'].includes(reason)) return Promise.reject(new Error('WORKER_V2_INPUT_INVALID'));
      if (!ROLES.includes(role)) return Promise.reject(new Error('WORKER_V2_ROLE_INVALID'));
      return use(lease, async s => {
        if (s.readonly) fail('WORKER_V2_READ_ONLY_LEASE');
        const e = s.entries.find(e => e.role === role), current = await inspect(s, e);
        if (current.running) {
          const ack = await bounded(() => driver.stop(freeze(clone(e.observed)),
            { reason, leaseId: s.lock.leaseId, generations: s.public.generations }), s);
          await check(s);
          if (ack?.matched !== true) fail('WORKER_V2_GENERATION_CHANGED');
          if ((await inspect(s, e)).running) fail('WORKER_V2_GROUP_UNVERIFIED');
        }
        e.state = 'retired'; await registry.save(s.ledger); await check(s);
        return { verified: true, role, generationId: e.generationId, evidence };
      });
    },
    async finish(lease, { verified } = {}) {
      const s = sessions.get(lease?.leaseId);
      if (!s || !same(lease, s.public)) fail('WORKER_V2_LEASE_UNKNOWN');
      if (s.busy) fail('WORKER_V2_OPERATION_BUSY');
      if (verified !== true || s.uncertain) { s.uncertain = true; return { quarantined: true, released: false }; }
      return use(lease, async s => {
        for (const entry of s.entries) await inspect(s, entry);
        s.ledger.execution.state = 'complete';
        const published = s.bootstrapPermit ? await require('./worker-bootstrap.cjs').coordinateBootstrapPublication(
          s.bootstrapPermit, registry, s.public.generations, 'ledger-complete', () => registry.save(s.ledger), () => registry.inspect()) : false;
        if (!published) await registry.save(s.ledger);
        await check(s);
        const coordinated = s.bootstrapPermit ? await require('./worker-bootstrap.cjs').releaseBootstrapLease(s.bootstrapPermit, registry, s.public.generations, s.lock) : false;
        if (!coordinated) await registry.unlock(s.lock); sessions.delete(lease.leaseId);
        return { released: true, quarantined: false };
      });
    }
  });
  managers.set(manager, registry); return manager;
}
function createInstanceManagerProxy({ registry, request, timeoutMs = 1500 } = {}) {
  if (!registries.has(registry) || typeof request !== 'function' || !Number.isInteger(timeoutMs) || timeoutMs < 20 || timeoutMs > 1500)
    fail('WORKER_OWNER_PROXY_INVALID');
  async function call(method, params) {
    let timer;
    try { return await Promise.race([Promise.resolve().then(() => request(method, params)), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('WORKER_OWNER_REPLY_UNVERIFIED')), timeoutMs);
    })]); } finally { clearTimeout(timer); }
  }
  const proxy = Object.freeze({ deploymentReady: false, evidence: 'private-owner-bridge-prototype', atomicSystemdStop: false,
    acquire(generations, options = {}) {
      if (Object.keys(options).some(k => !['observeRetired', 'allowRetired'].includes(k)) ||
          [options.observeRetired, options.allowRetired].some(v => v !== undefined && typeof v !== 'boolean'))
        return Promise.reject(new Error('WORKER_OWNER_PROXY_INVALID'));
      return call('acquire', { generations, observeRetired: options.observeRetired || false, allowRetired: options.allowRetired || false });
    },
    snapshot: lease => call('snapshot', { lease }),
    stop(role, lease, { reason = 'stop' } = {}) {
      if (!['worker', 'controller'].includes(role)) return Promise.reject(new Error('WORKER_OWNER_ROLE_REFUSED'));
      return call('stop', { role, lease, reason });
    },
    finish: (lease, { verified } = {}) => call('finish', { lease, verified })
  });
  managers.set(proxy, registry); return proxy;
}
module.exports = { isInstanceRegistry: registry => registries.has(registry), isInstanceManager: (manager, registry) => managers.get(manager) === registry && registries.has(registry), openInstanceRegistry, createInstanceManager, createInstanceManagerProxy, ROLES, MAX_BYTES, MAX_ENTRIES };
