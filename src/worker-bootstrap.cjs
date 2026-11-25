'use strict';
// Local object capabilities only. No serializable permission, RPC endpoint or production selection.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { isDeepStrictEqual: same } = require('node:util');
const { processIdentity } = require('./worker-prototype.cjs');
const { recordMode, matchesRequests, proofBinding } = require('./worker-registration-policy.cjs');
const permits = new WeakMap(), receipts = new WeakMap(), associations = new WeakMap();
const fail = code => { throw Object.assign(new Error(code), { code }); };
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function once(registry, name, value) {
  await registry.check(); let h;
  try {
    h = await fs.open(path.join(registry.directory, name), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    await h.writeFile(JSON.stringify(value)); await h.sync();
  } finally { await h?.close(); }
  const dir = await fs.open(registry.directory, constants.O_RDONLY | constants.O_DIRECTORY);
  try { await dir.sync(); } finally { await dir.close(); }
}
async function registrationCheck(s, registry) {
  if (!s.registration) return;
  const now = require('./worker-activation.cjs').sampleClock();
  const budget = require('./worker-submission.cjs').nativeLaunchBudget(s.owner.clockAnchor, registry.context, now);
  if (now.wallMs >= Date.parse(s.registration.until) || budget.mono >= BigInt(s.registration.untilMonotonicUs) ||
      !same(await registry.read('native-registration-request.json'), s.registration) ||
      recordMode(s.registration)?.identityRecheck && !matchesRequests(s.registration, {
        controller: await registry.read('native-controller-request.json'), guard: await registry.read('native-guard-request.json') })) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
}
async function check(permit, registry, generations) {
  const s = permits.get(permit);
  if (!s || s.registry !== registry || s.closed || !same(s.generations, generations) || Date.now() < s.wall ||
      Date.now() >= s.untilWall || os.uptime() * 1000 >= s.untilBoot) fail('WORKER_BOOTSTRAP_PERMIT_INVALID');
  const owner = await registry.read('launch-owner.json'), status = await registry.read('launch-status.json');
  const self = await processIdentity();
  if (!same(owner, s.owner) || status?.version !== 2 || status.mode !== 'staged-guard' || status.phase !== 'registering' ||
      status.launchId !== owner.launchId || !same(status.generations, generations) ||
      !['pid', 'bootId', 'startTime'].every(k => owner.owner[k] === self[k]) ||
      !same(await registry.read('bootstrap-issued.json'), s.issued)) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
  await registrationCheck(s, registry);
  const root = owner.context.workspace, stat = await fs.lstat(root.root);
  if (!stat.isDirectory() || stat.isSymbolicLink() || await fs.realpath(root.root) !== root.root ||
      String(stat.dev) !== root.dev || String(stat.ino) !== root.ino) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
  return s;
}
async function createBootstrapScope({ registry, generations, launchId, registrationId = null, releaseCoordinator = null, publicationCoordinator = null } = {}) {
  if (!require('./worker-instances.cjs').isInstanceRegistry(registry)) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
  const owner = await registry.read('launch-owner.json'), status = await registry.read('launch-status.json');
  const ledger = await registry.inspect(), self = await processIdentity();
  if (owner?.version !== 2 || owner.mode !== 'staged-guard' || owner.launchId !== launchId ||
      !same(owner.context, ledger.context) || status?.version !== 2 || status.phase !== 'registering' ||
      status.mode !== owner.mode || status.launchId !== launchId || !same(status.generations, generations) ||
      !['pid', 'bootId', 'startTime'].every(k => owner.owner[k] === self[k]) || ledger.execution?.state === 'active' ||
      !generations || Object.keys(generations).sort().join(',') !== 'controller,guard,worker' ||
      Object.entries(generations).some(([role, id]) => !ledger.entries.some(e => e.role === role && e.generationId === id && e.state === 'bound')))
    fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
  const registration = registrationId === null ? null : await registry.read('native-registration-request.json');
  if (registrationId !== null && (!registration || registration.registrationId !== registrationId ||
      !recordMode(registration) || registration.contextHash !== hash(ledger.context) || registration.entriesHash !== hash(ledger.entries) ||
      registration.launchId !== launchId || !same(registration.generations, generations))) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
  if (registration && !matchesRequests(registration, { controller: await registry.read('native-controller-request.json'),
    guard: await registry.read('native-guard-request.json') })) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
  if (releaseCoordinator !== null && !require('./worker-registration-release.cjs').matchesReleaseCoordinator(releaseCoordinator, registry, registration)) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
  if (publicationCoordinator !== null && !require('./worker-registration-publication.cjs').matchesPublicationCoordinator(publicationCoordinator, registry, registration)) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
  const permit = Object.freeze({}), wall = Date.now();
  let budget = Math.min(15000, Date.parse(ledger.context.deadline) - wall);
  if (registration) {
    const left = require('./worker-submission.cjs').nativeLaunchBudget(owner.clockAnchor, registry.context,
      require('./worker-activation.cjs').sampleClock());
    if (!/^\d{1,20}$/.test(registration.untilMonotonicUs) || !Number.isFinite(Date.parse(registration.until))) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
    budget = Math.min(budget, Date.parse(registration.until) - wall, Number(BigInt(registration.untilMonotonicUs) - left.mono) / 1000);
  }
  if (budget <= 0) fail('WORKER_BOOTSTRAP_PERMIT_INVALID');
  const issued = { ...(registration ? proofBinding(registration) : { version: 1 }), permitId: crypto.randomUUID(), launchId, contextHash: hash(ledger.context), generations, ...(registration ? { registrationId } : {}) };
  await once(registry, 'bootstrap-issued.json', issued);
  const s = { registry, registration, generations: JSON.parse(JSON.stringify(generations)), owner, issued, wall,
    untilWall: wall + budget, untilBoot: os.uptime() * 1000 + budget, taken: false, closed: false, releaseCoordinator, releaseUsed: false, releaseDone: false, releaseFailure: null, publicationCoordinator, publicationFailure: null };
  permits.set(permit, s);
  return Object.freeze({ permit, get releaseFailure() { return s.releaseFailure; }, get publicationFailure() { return s.publicationFailure; },
    async complete(receipt) {
      await check(permit, registry, generations);
      const proof = receipts.get(receipt), ledger = await registry.inspect();
      if (!s.taken || s.releaseCoordinator && !s.releaseDone || !proof || proof.permit !== permit || await registry.read('lease.json') || ledger.execution?.state !== 'complete')
        fail('WORKER_BOOTSTRAP_INCOMPLETE');
      await proof.recheck(); await check(permit, registry, generations);
      await once(registry, 'bootstrap-complete.json', { ...issued, ...proof.summary }); s.closed = true; s.completed = proof;
      return Object.freeze({ registered: true, ...proof.summary });
    },
    async verify() {
      if (!s.completed) return;
      if (Date.now() < s.wall || Date.now() >= s.untilWall || os.uptime() * 1000 >= s.untilBoot ||
          !same(await registry.read('launch-owner.json'), owner) || await registry.read('lease.json')) fail('WORKER_BOOTSTRAP_INCOMPLETE');
      if (!same(await registry.read('bootstrap-complete.json'), { ...issued, ...s.completed.summary })) fail('WORKER_BOOTSTRAP_INCOMPLETE');
      await registrationCheck(s, registry); await s.completed.recheck();
    },
    revoke() { s.closed = true; s.completed = null; }
  });
}
async function consumeBootstrapPermit(permit, registry, generations) {
  const s = await check(permit, registry, generations);
  if (s.taken) fail('WORKER_BOOTSTRAP_PERMIT_USED'); s.taken = true;
  return () => check(permit, registry, generations);
}
async function releaseBootstrapLease(permit, registry, generations, lock) {
  const original = permits.get(permit);
  if (!original || original.registry !== registry || !same(original.generations, generations)) fail('WORKER_BOOTSTRAP_PERMIT_INVALID');
  // Default bootstrap path retains its original IO/order and unlock implementation.
  if (!original.releaseCoordinator) return false;
  if (original.releaseUsed) fail('WORKER_BOOTSTRAP_PERMIT_USED');
  original.releaseUsed = true;
  async function validate() {
    const s = await check(permit, registry, generations);
    if (!s.taken || !same(lock.bootstrap, { registrationId: s.issued.registrationId, permitId: s.issued.permitId,
      launchId: s.issued.launchId, generations: s.generations })) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
    const config = await require('./worker-prototype.cjs').loadPrototype(path.join(registry.directory, 'prototype.json'));
    if (!config.workspace.enabled || !config.workspace.commands || config.deadline !== Date.parse(registry.context.deadline) ||
        require('./worker-guard.cjs').authorizationFingerprint(config.workspace, config.deadline) !== registry.context.authorizationHash)
      fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
  }
  try {
    await validate();
    const ledger = await registry.inspect();
    if (!same(await registry.read('lease.json'), lock) || ledger.execution?.state !== 'complete' ||
        ledger.execution.leaseId !== lock.leaseId || hash(ledger.entries) !== original.registration.entriesHash) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
    await require('./worker-registration-release.cjs').runReleaseCoordinator(original.releaseCoordinator, registry, lock, ledger, validate);
    original.releaseDone = true; return true;
  } catch (error) {
    const stages = ['capability', 'scope', 'prepare-controller', 'prepare-guard', 'before-unlock', 'unlock', 'after-unlock', 'finish-controller', 'finish-guard', 'final-scope'];
    original.releaseFailure = stages.includes(error?.releaseStage) ? error.releaseStage : 'scope'; throw error;
  }
}
async function coordinateBootstrapPublication(permit, registry, generations, slot, mutate, readExpected) {
  const original = permits.get(permit);
  if (!original || original.registry !== registry || !same(original.generations, generations)) fail('WORKER_BOOTSTRAP_PERMIT_INVALID');
  if (!original.publicationCoordinator) return false;
  async function validate() {
    const s = await check(permit, registry, generations);
    if (!s.taken) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
    const config = await require('./worker-prototype.cjs').loadPrototype(path.join(registry.directory, 'prototype.json'));
    if (!config.workspace.enabled || !config.workspace.commands || config.deadline !== Date.parse(registry.context.deadline) ||
        require('./worker-guard.cjs').authorizationFingerprint(config.workspace, config.deadline) !== registry.context.authorizationHash)
      fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
  }
  try {
    await validate();
    await require('./worker-registration-publication.cjs').runPublicationBarrier(original.publicationCoordinator, registry, slot, { mutate, readExpected, validate });
    return true;
  } catch (error) {
    const stages = ['capability', 'scope', 'prepare-controller', 'prepare-guard', 'before-publish', 'publish', 'after-publish', 'finish-controller', 'finish-guard', 'final-scope'];
    original.publicationFailure = stages.includes(error?.publicationStage) ? error.publicationStage : 'scope';
    throw error;
  }
}
async function bootstrapReceipt(permit, registry, generations, summary, recheck) {
  const s = await check(permit, registry, generations);
  if (!s.taken || s.releaseCoordinator && !s.releaseDone || typeof recheck !== 'function' || summary?.registered !== true ||
      Object.keys(summary).sort().join(',') !== 'bindingHash,registered,registrationHash' ||
      ![summary.bindingHash, summary.registrationHash].every(v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v))) fail('WORKER_BOOTSTRAP_INCOMPLETE');
  const receipt = Object.freeze({}); receipts.set(receipt, { permit, summary: Object.freeze({ ...summary }), recheck }); return receipt;
}
async function bootstrapAssociation(permit, registry, generations) {
  const s = await check(permit, registry, generations);
  if (s.taken) fail('WORKER_BOOTSTRAP_PERMIT_USED');
  if (!s.registration) return null;
  const value = Object.freeze({ registrationId: s.issued.registrationId, permitId: s.issued.permitId,
    launchId: s.issued.launchId, generations: Object.freeze({ ...s.generations }) });
  associations.set(value, { registry, state: s }); return value;
}
function isBootstrapAssociation(value, registry) {
  const a = associations.get(value), s = a?.state;
  return a?.registry === registry && !s.closed && !s.taken && Date.now() >= s.wall && Date.now() < s.untilWall && os.uptime() * 1000 < s.untilBoot;
}
module.exports = { bootstrapAssociation, isBootstrapAssociation,
  createBootstrapScope, consumeBootstrapPermit, bootstrapReceipt, releaseBootstrapLease, coordinateBootstrapPublication,
  isBootstrapPermit: value => permits.has(value) };
