'use strict';
// Original owner process for an actual owner-death test; no unit/service actions.
const { startupFixture } = require('./worker-native-startup-fixture.cjs');
const { createOwnerEventChannel } = require('../../src/worker-event-channel.cjs');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const crypto = require('node:crypto');
const hooks = [];
let owner, f, startup, stage = 'startup';
async function cleanup() { await owner?.close().catch(() => {}); for (const fn of hooks.reverse()) await fn(); }
(async () => {
  f = await startupFixture({ after: fn => hooks.push(fn) }, 'unified-v2', 30000, { eventGuard: true });
  startup = await f.startup().start();
  if (startup.status !== 'verified') throw new Error('STARTUP_REFUSED');
  stage = 'owner-prepare'; owner = await createOwnerEventChannel({ registry: f.registry, driver: f.driver });
  stage = 'guard-attach'; const guard = f.children.guard.child;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('ATTACH_TIMEOUT')), 4000);
    guard.on('message', m => { if (m.kind === 'attached') { clearTimeout(timer); resolve(); } if (m.kind === 'attach-refused') { clearTimeout(timer); reject(new Error('ATTACH_REFUSED')); } });
    guard.send({ kind: 'attach' });
  });
  const event = { eventId: crypto.randomUUID(), reason: 'stop', bindingHash: owner.bindingHash, registrationId: owner.registrationId };
  stage = 'deliver';
  if (!(await owner.deliver(event)).received) throw new Error('DELIVERY_REFUSED');
  const identities = [];
  for (const c of Object.values(f.children)) { const p = await processIdentity(c.child.pid); identities.push({ pid: p.pid, bootId: p.bootId, startTime: p.startTime }); }
  process.send({ kind: 'ready', directory: f.directory, identities });
})().catch(async () => {
  const registrationFailure = startup?.registrationFailure || null; await cleanup();
  const refusals = Object.fromEntries(['controller', 'guard'].map(role => [role, f?.children[role]?.diagnostic() || null]));
  if (process.connected) await new Promise(resolve => process.send({ kind: 'failed', stage, registrationFailure, refusals }, () => resolve()));
  process.exit(1);
});
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { void cleanup().then(() => process.exit(0), () => process.exit(1)); });
