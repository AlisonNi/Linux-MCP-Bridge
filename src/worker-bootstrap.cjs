'use strict';
// Local object capabilities only. No serializable permission, RPC endpoint or production selection.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { isDeepStrictEqual: same } = require('node:util');
const { processIdentity } = require('./worker-prototype.cjs');
const permits = new WeakMap(), receipts = new WeakMap();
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
  const root = owner.context.workspace, stat = await fs.lstat(root.root);
  if (!stat.isDirectory() || stat.isSymbolicLink() || await fs.realpath(root.root) !== root.root ||
      String(stat.dev) !== root.dev || String(stat.ino) !== root.ino) fail('WORKER_BOOTSTRAP_SCOPE_CHANGED');
  return s;
}
async function createBootstrapScope({ registry, generations, launchId } = {}) {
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
  const permit = Object.freeze({}), wall = Date.now(), budget = Math.min(15000, Date.parse(ledger.context.deadline) - wall);
  if (budget <= 0) fail('WORKER_BOOTSTRAP_PERMIT_INVALID');
  const issued = { version: 1, permitId: crypto.randomUUID(), launchId, contextHash: hash(ledger.context), generations };
  await once(registry, 'bootstrap-issued.json', issued);
  const s = { registry, generations: JSON.parse(JSON.stringify(generations)), owner, issued, wall,
    untilWall: wall + budget, untilBoot: os.uptime() * 1000 + budget, taken: false, closed: false };
  permits.set(permit, s);
  return Object.freeze({ permit,
    async complete(receipt) {
      await check(permit, registry, generations);
      const proof = receipts.get(receipt), ledger = await registry.inspect();
      if (!s.taken || !proof || proof.permit !== permit || await registry.read('lease.json') || ledger.execution?.state !== 'complete')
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
      await s.completed.recheck();
    },
    revoke() { s.closed = true; s.completed = null; }
  });
}
async function consumeBootstrapPermit(permit, registry, generations) {
  const s = await check(permit, registry, generations);
  if (s.taken) fail('WORKER_BOOTSTRAP_PERMIT_USED'); s.taken = true;
  return () => check(permit, registry, generations);
}
async function bootstrapReceipt(permit, registry, generations, summary, recheck) {
  const s = await check(permit, registry, generations);
  if (!s.taken || typeof recheck !== 'function' || summary?.registered !== true ||
      Object.keys(summary).sort().join(',') !== 'bindingHash,registered,registrationHash' ||
      ![summary.bindingHash, summary.registrationHash].every(v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v))) fail('WORKER_BOOTSTRAP_INCOMPLETE');
  const receipt = Object.freeze({}); receipts.set(receipt, { permit, summary: Object.freeze({ ...summary }), recheck }); return receipt;
}
module.exports = { createBootstrapScope, consumeBootstrapPermit, bootstrapReceipt,
  isBootstrapPermit: value => permits.has(value) };
