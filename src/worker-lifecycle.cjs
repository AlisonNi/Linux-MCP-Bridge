'use strict';
// Local prototype only. The manager is injected; this module never executes systemctl,
// starts a worker, selects a production backend, renews authorization or replays a job.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { z } = require('zod');
const { isPrototypeBackend } = require('./worker-mcp.cjs');
const { processIdentity } = require('./worker-prototype.cjs');
const TARGETS = Object.freeze({ controller: 'localbridge-worker-controller-lab.service', worker: 'localbridge-worker-lab.service' });
const uuid = z.string().uuid();
const identity = z.object({ pid: z.number().int().positive(), bootId: uuid, startTime: z.string().regex(/^\d+$/) }).strict();
const group = z.string().max(4096).refine(s => s.startsWith('/') && s !== '/' && !/[\x00-\x1f\x7f]/.test(s) &&
  path.posix.normalize(s) === s && !s.endsWith('/'));
const unit = z.object({ unit: z.enum(Object.values(TARGETS)), invocationId: z.string().regex(/^[a-f0-9]{32}$/),
  processIdentity: identity, controlGroup: group, managerHierarchy: z.enum(['systemd-v1', 'unified-v2']), killMode: z.literal('control-group') }).strict();
const bindingSchema = z.object({ version: z.literal(1), controller: unit, worker: unit, workerRuntimeInstanceId: uuid,
  workspace: z.object({ id: z.string().min(1), root: z.string().refine(path.isAbsolute), dev: z.string(), ino: z.string() }).strict(),
  deadline: z.string().datetime() }).strict();
// Explicit v2 bindings live in their own controller-generation namespace. Default v1 stays strict.
const scopedUnit = unit.extend({ unit: z.string().regex(/^localbridge-(worker|controller|guard)-v2-[a-f0-9]{32}\.service$/) });
const instanceBindingSchema = bindingSchema.extend({ version: z.literal(2), controller: scopedUnit, worker: scopedUnit,
  guard: scopedUnit, generations: z.object({ worker: uuid, controller: uuid, guard: uuid }).strict() }).strict();
const permitSchema = z.object({ binding: bindingSchema, nonce: uuid, issuedAt: z.number().safe(), expiresAt: z.number().safe(),
  bootMs: z.number().nonnegative() }).strict();
const instancePermitSchema = permitSchema.extend({ binding: instanceBindingSchema });
const reasons = ['stop', 'panic', 'expired', 'revoked', 'controller-exit'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pidKey = value => ({ pid: value.pid, bootId: value.bootId, startTime: value.startTime });
const fail = (code, uncertain = false) => { const e = new Error(code); e.code = code; e.actionMayHaveCompleted = uncertain; throw e; };
async function bounded(action, timeoutMs = 1500) {
  let timer;
  try { return await Promise.race([Promise.resolve().then(action), new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('WORKER_LIFECYCLE_MANAGER_UNCERTAIN')), timeoutMs);
  })]); } finally { clearTimeout(timer); }
}
async function alive(expected) {
  try { const now = await processIdentity(expected.pid); return same(pidKey(now), expected) && !['Z', 'X'].includes(now.state); }
  catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
}

class Journal {
  constructor(directory, stat) { this.directory = directory; this.stat = stat; }
  async check() {
    const st = await fs.lstat(this.directory);
    if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o700 ||
        st.dev !== this.stat.dev || st.ino !== this.stat.ino || await fs.realpath(this.directory) !== this.directory)
      fail('WORKER_LIFECYCLE_PRIVATE_STATE_INVALID');
  }
  async read(name, maxBytes = 16384) {
    await this.check(); let handle;
    try {
      handle = await fs.open(path.join(this.directory, name), constants.O_RDONLY | constants.O_NOFOLLOW);
      const st = await handle.stat();
      if (!st.isFile() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o600 || st.nlink !== 1 || st.size > maxBytes)
        fail('WORKER_LIFECYCLE_PRIVATE_STATE_INVALID');
      return JSON.parse(await handle.readFile('utf8'));
    } catch (e) { if (e.code === 'ENOENT') return null; fail('WORKER_LIFECYCLE_PRIVATE_STATE_INVALID'); }
    finally { await handle?.close(); }
  }
  async once(name, value) {
    await this.check(); let handle;
    try {
      handle = await fs.open(path.join(this.directory, name), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
      await handle.writeFile(JSON.stringify(value)); await handle.sync(); return true;
    } catch (e) { if (e.code === 'EEXIST') return false; fail('WORKER_LIFECYCLE_STATE_WRITE_UNCERTAIN', true); }
    finally { await handle?.close(); }
  }
}

class Lifecycle {
  constructor(backend, manager, journal, binding, clock, issuer, permit = permitSchema, units = unit) {
    Object.assign(this, { backend, manager, journal, binding, clock, issuer, permitSchema: permit, unitSchema: units, terminal: false });
  }
  async snapshot() {
    try { return await bounded(() => this.manager.snapshot()); }
    catch { fail('WORKER_LIFECYCLE_MANAGER_UNCERTAIN', true); }
  }
  async workerMatch(snapshot) {
    const parsed = this.unitSchema.safeParse(snapshot?.worker);
    if (parsed.success && same(parsed.data, this.binding.worker)) {
      return await alive(this.binding.worker.processIdentity) ? 'running' : 'residual';
    }
    if (snapshot?.worker === null && typeof snapshot.workerGroupEmpty === 'boolean' &&
        snapshot.workerLastInvocationId === this.binding.worker.invocationId && !await alive(this.binding.worker.processIdentity))
      return snapshot.workerGroupEmpty ? 'stopped' : 'residual';
    fail('WORKER_LIFECYCLE_IDENTITY_UNVERIFIED');
  }
  async authorized() {
    await this.backend.checkAuthorization();
    await this.backend.info({ requestTimeoutMs: 1000 });
  }
  async hasStop() { return this.terminal || !!await this.journal.read('stop.json'); }
  prepareHandoff(quiesce) {
    if (!this.issuer || typeof quiesce !== 'function' || this.handoff) return Promise.reject(new Error('WORKER_LIFECYCLE_HANDOFF_REFUSED'));
    this.handoff = (async () => {
      try {
        if (await this.hasStop()) fail('WORKER_LIFECYCLE_HANDOFF_OVERRIDDEN');
        await this.authorized();
        const before = await this.snapshot(); await this.workerMatch(before);
        if (!same(before.controller, this.binding.controller)) fail('WORKER_LIFECYCLE_IDENTITY_UNVERIFIED');
        // quiesce closes MCP admission and drains accepted tool operations before detaching.
        const detached = await bounded(quiesce, 6000);
        if (detached?.detached !== true || detached.workerRuntimeInstanceId !== this.binding.workerRuntimeInstanceId ||
            detached.authorizationExpiresAt !== this.binding.deadline) fail('WORKER_LIFECYCLE_HANDOFF_REFUSED');
        await this.authorized();
        const after = await this.snapshot();
        if (await this.workerMatch(after) !== 'running' ||
            after.controller !== null && !same(after.controller, this.binding.controller)) fail('WORKER_LIFECYCLE_IDENTITY_UNVERIFIED');
        if (await this.hasStop()) fail('WORKER_LIFECYCLE_HANDOFF_OVERRIDDEN');
        const issuedAt = this.clock.wall(), permit = { binding: this.binding, nonce: crypto.randomUUID(), issuedAt,
          expiresAt: Math.min(issuedAt + 30000, Date.parse(this.binding.deadline)), bootMs: this.clock.boot() };
        if (permit.expiresAt <= issuedAt || !await this.journal.once('permit.json', permit)) fail('WORKER_LIFECYCLE_HANDOFF_REFUSED');
        if (await this.hasStop()) fail('WORKER_LIFECYCLE_HANDOFF_OVERRIDDEN');
        return { prepared: true, nonce: permit.nonce, expiresAt: new Date(permit.expiresAt).toISOString(), automaticReplay: false };
      } catch (e) {
        // A failed handoff never authorizes survival. Stop only the already bound target.
        await this.stop('stop'); throw e;
      }
    })();
    return this.handoff;
  }
  stop(reason = 'stop') {
    if (!reasons.includes(reason)) return Promise.reject(new Error('INVALID_ARGUMENT'));
    this.terminal = true; // synchronous priority over an awaiting handoff in this controller
    return this.stopping ||= (async () => {
      // Durable latch also blocks a separate guard process from consuming an old permit.
      let stateUnverified = false;
      try {
        await this.journal.once('stop.json', { binding: this.binding, reason });
        await this.journal.read('stop.json');
      } catch { stateUnverified = true; } // Broken storage must not prevent stopping a verified target.
      const initial = await this.snapshot(); await this.workerMatch(initial);
      if (initial.controller !== null) {
        if (!same(initial.controller, this.binding.controller)) fail('WORKER_LIFECYCLE_IDENTITY_UNVERIFIED');
        // Close this controller's ingress too. A worker-only stop must not leave file writes open.
        try { await bounded(() => this.manager.stopController(this.binding.controller, reason), 10000); }
        catch { /* still terminate the verified worker, then report any incomplete controller cleanup */ }
      }
      const before = await this.snapshot(), state = await this.workerMatch(before);
      if (state !== 'stopped') {
        // The injected manager MUST compare the complete expected identity immediately before
        // any action, refuse replacements, and bound its own action. No bare unit-name kill.
        let rpcVerified = false;
        try { rpcVerified = (await this.backend.stop(reason === 'panic' ? 'panic' : 'stop')).verified === true; } catch { /* manager fallback below */ }
        const fresh = await this.snapshot();
        const current = await this.workerMatch(fresh);
        if (current !== 'stopped' || !rpcVerified || fresh.workerGroupEmpty !== true) {
          let result;
          try { result = await bounded(() => this.manager.stopWorker(this.binding.worker)); }
          catch { fail('WORKER_LIFECYCLE_STOP_UNVERIFIED', true); }
          if (result?.matched !== true) fail('WORKER_LIFECYCLE_STOP_UNVERIFIED', true);
        }
      }
      const after = await this.snapshot(), receipt = await this.backend.verifyStopped();
      if (await this.workerMatch(after) !== 'stopped' || !receipt?.verified || after.controller !== null ||
          after.controllerGroupEmpty !== true || after.controllerLastInvocationId !== this.binding.controller.invocationId ||
          await alive(this.binding.controller.processIdentity)) fail('WORKER_LIFECYCLE_STOP_UNVERIFIED', true);
      const result = { stopped: true, verified: true, trigger: reason, workerRuntimeInstanceId: this.binding.workerRuntimeInstanceId,
        receiptReason: receipt.reason, managerGroupEmpty: true, automaticReplay: false };
      if (stateUnverified) fail('WORKER_LIFECYCLE_STOP_STATE_UNVERIFIED', true);
      await this.journal.once('stopped.json', { binding: this.binding, result });
      return result;
    })();
  }
  guard({ eventId, reason = 'controller-exit' } = {}) {
    if (!uuid.safeParse(eventId).success || !reasons.includes(reason)) return Promise.reject(new Error('INVALID_ARGUMENT'));
    if (reason !== 'controller-exit') return this.stop(reason);
    const work = (async () => {
      try {
        const snapshot = await this.snapshot(); await this.workerMatch(snapshot);
        if (snapshot.controller !== null || await alive(this.binding.controller.processIdentity)) fail('WORKER_LIFECYCLE_CONTROLLER_NOT_EXITED');
        if (await this.hasStop()) return this.stop('controller-exit');
        await this.authorized();
        const raw = await this.journal.read('permit.json'), parsed = this.permitSchema.safeParse(raw);
        if (!parsed.success) return this.stop('controller-exit');
        const permit = parsed.data, now = this.clock.wall(), bootMs = this.clock.boot();
        if (!same(permit.binding, this.binding) || permit.expiresAt > Date.parse(this.binding.deadline) ||
            permit.expiresAt - permit.issuedAt > 30000 || permit.expiresAt <= now || now < permit.issuedAt ||
            bootMs < permit.bootMs || bootMs - permit.bootMs >= 30000) return this.stop('controller-exit');
        const previous = await this.journal.read('consumed.json');
        if (previous && !(previous.eventId === eventId && previous.nonce === permit.nonce && same(previous.binding, this.binding)))
          return this.stop('controller-exit');
        if (!previous && !await this.journal.once('consumed.json', { binding: this.binding, eventId, nonce: permit.nonce })) {
          const claimed = await this.journal.read('consumed.json');
          if (!claimed || claimed.eventId !== eventId || claimed.nonce !== permit.nonce || !same(claimed.binding, this.binding))
            return this.stop('controller-exit');
        }
        // Recheck after the irreversible consume, including simultaneous stop and revocation.
        await this.authorized();
        if (await this.hasStop()) return this.stop('controller-exit');
        const final = await this.snapshot();
        if (await this.workerMatch(final) !== 'running' || final.controller !== null) return this.stop('controller-exit');
        if (await this.hasStop()) return this.stop('controller-exit');
        return { kept: true, consumed: true, eventId, workerRuntimeInstanceId: this.binding.workerRuntimeInstanceId,
          expiresAt: new Date(permit.expiresAt).toISOString(), automaticReplay: false };
      } catch (e) {
        if (e.code === 'WORKER_LIFECYCLE_CONTROLLER_NOT_EXITED') throw e;
        // Unknown state never grants maintenance; stop refuses an unverified/replaced identity.
        return this.stop('controller-exit');
      }
    })();
    return work;
  }
}

async function lifecycle({ backend, manager, open = false, clock = { wall: Date.now, boot: () => os.uptime() * 1000 } } = {}) {
  const guardBackend = open && !isPrototypeBackend(backend) && backend && require('./worker-guard.cjs').isEventGuardBackend(backend);
  if (!(isPrototypeBackend(backend) || guardBackend) || typeof manager?.snapshot !== 'function' || typeof manager.stopWorker !== 'function' ||
      typeof manager.stopController !== 'function' ||
      typeof clock.wall !== 'function' || typeof clock.boot !== 'function') fail('WORKER_LIFECYCLE_OPT_IN_REQUIRED');
  const directory = path.join(backend.directory, 'lifecycle');
  if (!open) await fs.mkdir(directory, { mode: 0o700 });
  const journal = new Journal(directory, await fs.lstat(directory)); await journal.check();
  let binding;
  if (open) {
    const parsed = bindingSchema.safeParse(await journal.read('binding.json'));
    if (!parsed.success) fail('WORKER_LIFECYCLE_BINDING_INVALID'); binding = parsed.data;
  } else {
    await backend.prepare(backend.workspace);
    const snapshot = await bounded(() => manager.snapshot());
    const controller = unit.parse(snapshot.controller), worker = unit.parse(snapshot.worker);
    const inside = (a, b) => a === b || b.startsWith(a + '/');
    if (controller.unit !== TARGETS.controller || worker.unit !== TARGETS.worker ||
        controller.invocationId === worker.invocationId || controller.managerHierarchy !== worker.managerHierarchy ||
        controller.processIdentity.pid === worker.processIdentity.pid || controller.processIdentity.bootId !== worker.processIdentity.bootId ||
        inside(controller.controlGroup, worker.controlGroup) || inside(worker.controlGroup, controller.controlGroup) ||
        !await alive(controller.processIdentity) || !same(worker.processIdentity, pidKey(backend.identity))) fail('WORKER_LIFECYCLE_BINDING_INVALID');
    binding = bindingSchema.parse({ version: 1, controller, worker, workerRuntimeInstanceId: backend.workerRuntimeInstanceId,
      workspace: { id: backend.workspace.id, root: backend.workspace.root, dev: String(backend.rootStat.dev), ino: String(backend.rootStat.ino) },
      deadline: new Date(backend.deadline).toISOString() });
    if (!await journal.once('binding.json', binding)) fail('WORKER_LIFECYCLE_BINDING_INVALID');
  }
  if (binding.controller.unit !== TARGETS.controller || binding.worker.unit !== TARGETS.worker ||
      binding.workerRuntimeInstanceId !== backend.workerRuntimeInstanceId || !same(binding.worker.processIdentity, pidKey(backend.identity)) ||
      binding.workspace.id !== backend.workspace.id || binding.workspace.root !== backend.workspace.root ||
      binding.workspace.dev !== String(backend.rootStat.dev) || binding.workspace.ino !== String(backend.rootStat.ino) ||
      Date.parse(binding.deadline) !== backend.deadline) fail('WORKER_LIFECYCLE_BINDING_INVALID');
  // Freeze the local expected identity; manager callbacks must not be able to mutate it.
  const freeze = value => { Object.freeze(value); for (const v of Object.values(value)) if (v && typeof v === 'object') freeze(v); return value; };
  return new Lifecycle(backend, manager, journal, freeze(binding), clock, !open);
}

// Read-only reconstruction for a fresh inspector process. Does not require a backend,
// socket, token or unexpired authorization; a stopped worker's receipt remains inspectable.
async function readLifecycleRecords(stateDirectory, { bindingOnly = false } = {}) {
  if (typeof stateDirectory !== 'string' || !path.isAbsolute(stateDirectory) || stateDirectory.includes('\0') ||
      path.normalize(stateDirectory) !== stateDirectory || stateDirectory.length > 4096) fail('WORKER_GUARD_STATE_INVALID');
  const parent = new Journal(stateDirectory, await fs.lstat(stateDirectory)); await parent.check();
  const directory = path.join(stateDirectory, 'lifecycle');
  const journal = new Journal(directory, await fs.lstat(directory)); await journal.check();
  const read = async () => bindingOnly ? { binding: await journal.read('binding.json') } :
    { binding: await journal.read('binding.json'), stop: await journal.read('stop.json'),
      permit: await journal.read('permit.json'), consumed: await journal.read('consumed.json'), receipt: await parent.read('worker-stopped.json', 131072) };
  const records = await read(), parsed = bindingSchema.safeParse(records.binding);
  if (!parsed.success) fail('WORKER_GUARD_BINDING_INVALID');
  const binding = parsed.data, c = binding.controller, w = binding.worker;
  const inside = (a, b) => a === b || b.startsWith(a + '/');
  if (c.unit !== TARGETS.controller || w.unit !== TARGETS.worker || c.invocationId === w.invocationId ||
      c.processIdentity.pid === w.processIdentity.pid || c.processIdentity.bootId !== w.processIdentity.bootId ||
      c.managerHierarchy !== w.managerHierarchy || inside(c.controlGroup, w.controlGroup) || inside(w.controlGroup, c.controlGroup) ||
      !/^\d+$/.test(binding.workspace.dev) || !/^\d+$/.test(binding.workspace.ino) ||
      new Date(Date.parse(binding.deadline)).toISOString() !== binding.deadline) fail('WORKER_GUARD_BINDING_INVALID');
  return { binding, records, recheck: async () => {
    if (!same(records, await read())) fail('WORKER_GUARD_STATE_CHANGED');
  } };
}

async function openGuardStore(stateDirectory) {
  const context = await readLifecycleRecords(stateDirectory, { bindingOnly: true });
  const directory = path.join(stateDirectory, 'lifecycle');
  const parent = new Journal(stateDirectory, await fs.lstat(stateDirectory));
  const journal = new Journal(directory, await fs.lstat(directory));
  const names = new Set(['guard-registration.json', 'guard-event.json', 'guard-claim.json', 'guard-result.json', 'guard-finish.json']);
  const check = async () => {
    await parent.check(); await journal.check();
    if (!same(context.records.binding, await journal.read('binding.json'))) fail('WORKER_GUARD_BINDING_CHANGED');
  };
  await check();
  return { binding: context.binding, parentStat: parent.stat, check,
    read: async name => { if (!names.has(name)) fail('INVALID_ARGUMENT'); await check(); return journal.read(name); },
    once: async (name, value) => { if (!names.has(name)) fail('INVALID_ARGUMENT'); await check(); return journal.once(name, value); } };
}
function parseInstanceBinding(value) {
  const p = instanceBindingSchema.safeParse(value); if (!p.success) fail('WORKER_V2_BINDING_INVALID');
  const b = p.data, roles = ['worker', 'controller', 'guard'];
  for (const role of roles) {
    const u = b[role];
    if (u.unit !== `localbridge-${role}-v2-${b.generations[role].replaceAll('-', '')}.service` ||
        !u.controlGroup.endsWith('/' + u.unit) || u.processIdentity.bootId !== b.worker.processIdentity.bootId ||
        u.managerHierarchy !== b.worker.managerHierarchy) fail('WORKER_V2_BINDING_INVALID');
    for (const other of roles.filter(r => r !== role)) {
      const v = b[other];
      if (u.invocationId === v.invocationId || u.processIdentity.pid === v.processIdentity.pid ||
          u.controlGroup === v.controlGroup || u.controlGroup.startsWith(v.controlGroup + '/') || v.controlGroup.startsWith(u.controlGroup + '/'))
        fail('WORKER_V2_BINDING_INVALID');
    }
  }
  if (!/^\d+$/.test(b.workspace.dev) || !/^\d+$/.test(b.workspace.ino) || new Date(Date.parse(b.deadline)).toISOString() !== b.deadline)
    fail('WORKER_V2_BINDING_INVALID');
  return b;
}
async function openInstanceGuardStore(stateDirectory, expected) {
  const binding = parseInstanceBinding(expected);
  const parent = new Journal(stateDirectory, await fs.lstat(stateDirectory)); await parent.check();
  if (await fs.realpath(stateDirectory) !== stateDirectory) fail('WORKER_V2_BINDING_INVALID');
  const directory = path.join(stateDirectory, 'lifecycle-v2-' + binding.generations.controller);
  const journal = new Journal(directory, await fs.lstat(directory)); await journal.check();
  const check = async () => {
    await parent.check(); await journal.check();
    if (!same(binding, await journal.read('binding.json'))) fail('WORKER_V2_BINDING_INVALID');
  };
  await check();
  const names = new Set(['guard-registration.json', 'guard-event.json', 'guard-claim.json', 'guard-result.json', 'guard-finish.json']);
  const readLifecycle = async () => {
    await check();
    const read = async () => ({ binding: await journal.read('binding.json'), stop: await journal.read('stop.json'),
      permit: await journal.read('permit.json'), consumed: await journal.read('consumed.json'), receipt: await parent.read('worker-stopped.json', 131072) });
    const records = await read();
    return { binding, records, recheck: async () => { await check(); if (!same(records, await read())) fail('WORKER_V2_BINDING_INVALID'); } };
  };
  return { binding, parentStat: parent.stat, check, readLifecycle,
    latchStop: async reason => {
      if (!['stop', 'panic', 'expired', 'revoked'].includes(reason)) fail('INVALID_ARGUMENT');
      await check(); await journal.once('stop.json', { binding, reason });
      const value = await journal.read('stop.json');
      if (!value || !same(value.binding, binding) || !['stop', 'panic', 'expired', 'revoked', 'controller-exit'].includes(value.reason))
        fail('WORKER_V2_BINDING_INVALID');
    },
    read: async name => { if (!names.has(name)) fail('INVALID_ARGUMENT'); await check(); return journal.read(name); },
    once: async (name, value) => { if (!names.has(name)) fail('INVALID_ARGUMENT'); await check(); return journal.once(name, value); } };
}
async function createInstanceLifecycle({ backend, manager, binding: input, open = false, resumeIssuer = false } = {}) {
  const binding = parseInstanceBinding(input);
  if (typeof resumeIssuer !== 'boolean' || resumeIssuer && (!open || !isPrototypeBackend(backend)) ||
      !(isPrototypeBackend(backend) || open && require('./worker-guard.cjs').isEventGuardBackend(backend)) ||
      binding.workerRuntimeInstanceId !== backend.workerRuntimeInstanceId || !same(binding.worker.processIdentity, pidKey(backend.identity)) ||
      binding.workspace.id !== backend.workspace.id || binding.workspace.root !== backend.workspace.root ||
      binding.workspace.dev !== String(backend.rootStat.dev) || binding.workspace.ino !== String(backend.rootStat.ino) ||
      Date.parse(binding.deadline) !== backend.deadline) fail('WORKER_V2_BINDING_INVALID');
  const parent = new Journal(backend.directory, await fs.lstat(backend.directory)); await parent.check();
  const directory = path.join(backend.directory, 'lifecycle-v2-' + binding.generations.controller);
  if (!open || resumeIssuer) {
    await backend.prepare(backend.workspace);
    const snapshot = await bounded(() => manager.snapshot());
    if (!same(snapshot.worker, binding.worker) || !same(snapshot.controller, binding.controller) ||
        !await alive(binding.controller.processIdentity) || !await alive(binding.guard.processIdentity)) fail('WORKER_V2_BINDING_INVALID');
    if (!resumeIssuer) await fs.mkdir(directory, { mode: 0o700 });
  }
  const journal = new Journal(directory, await fs.lstat(directory)); await journal.check();
  if (!open && !await journal.once('binding.json', binding)) fail('WORKER_V2_BINDING_INVALID');
  if (!same(await journal.read('binding.json'), binding)) fail('WORKER_V2_BINDING_INVALID');
  const freeze = value => { Object.freeze(value); for (const v of Object.values(value)) if (v && typeof v === 'object') freeze(v); return value; };
  return new Lifecycle(backend, manager, journal, freeze(binding), { wall: () => Date.now(), boot: () => os.uptime() * 1000 }, !open || resumeIssuer, instancePermitSchema, scopedUnit);
}
module.exports = { createLifecyclePrototype: options => lifecycle(options), openLifecycleGuard: options => lifecycle({ ...options, open: true }),
  readLifecycleRecords, openGuardStore, parseInstanceBinding, openInstanceGuardStore, createInstanceLifecycle, TARGETS };
