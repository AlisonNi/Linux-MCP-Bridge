'use strict';
// Real original owner for an active-execution death test; only owned fixture children.
const { terminalFixture } = require('./worker-terminal-fixture.cjs');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const crypto = require('node:crypto');
const hooks = []; let f;
(async () => {
  f = await terminalFixture({ after: fn => hooks.push(fn) }); const x = await f.prepare();
  const pending = async () => {
    const identities = [];
    for (const c of Object.values(f.children)) { const p = await processIdentity(c.child.pid); identities.push({ pid: p.pid, bootId: p.bootId, startTime: p.startTime }); }
    process.send({ kind: 'terminal-owner-ready', directory: f.directory, identities });
    await new Promise(() => {});
  };
  const run = () => x.run(x.permit, { executionId: x.executionId, eventId: crypto.randomUUID(), reason: 'panic' });
  if (process.argv[2] === 'publication') {
    const { withPausedLeaseWrite } = require('./worker-terminal-publication.cjs');
    await withPausedLeaseWrite(f, run, { invalid: '{', during: pending });
  } else { f.flags.ready = pending; await run(); }
})().catch(async () => { process.send?.({ kind: 'terminal-owner-failed' }); for (const fn of hooks.reverse()) await fn(); process.exit(1); });
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => { void (async () => { for (const fn of hooks.reverse()) await fn(); process.exit(0); })(); });
