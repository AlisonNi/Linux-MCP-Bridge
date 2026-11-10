'use strict';
// Owns only local fixture children; parent kills this owner to inspect preserved evidence.
const { terminalFixture } = require('./worker-terminal-fixture.cjs');
const { captureTerminalReviewAnchor } = require('../../src/worker-terminal-review.cjs');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const crypto = require('node:crypto');
const hooks = [];
(async () => {
  const f = await terminalFixture({ after: fn => hooks.push(fn) }), x = await f.prepare();
  const anchor = await captureTerminalReviewAnchor({ registry: f.registry });
  f.flags.ready = async () => {
    const identities = [];
    for (const c of Object.values(f.children)) { const p = await processIdentity(c.child.pid); identities.push({ pid: p.pid, bootId: p.bootId, startTime: p.startTime }); }
    process.send({ kind: 'review-owner-ready', directory: f.directory, anchor, identities });
    await new Promise(() => {});
  };
  await x.run(x.permit, { executionId: x.executionId, eventId: crypto.randomUUID(), reason: 'panic' });
})().catch(async () => { process.send?.({ kind: 'review-owner-failed' }); for (const fn of hooks.reverse()) await fn(); process.exit(1); });
for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => { void (async () => { for (const fn of hooks.reverse()) await fn(); process.exit(0); })(); });
