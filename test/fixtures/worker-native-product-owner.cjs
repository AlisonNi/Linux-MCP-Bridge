'use strict';
const { nativeProductFixture } = require('./worker-native-product-fixture.cjs');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const cleanups = [];
const mode = process.argv[2] || 'ready';
(async () => {
  const f = await nativeProductFixture({ after: fn => cleanups.push(fn) });
  const session = await f.product().start(), state = await session.status();
  const identities = await Promise.all(Object.values(f.children).map(c => processIdentity(c.child.pid)));
  process.send({ ready: true, directory: f.directory, identities: [...identities, state.mcpProcessIdentity], port: session.port,
    resources: [await processIdentity(f.receiver.pid)] });
  if (mode === 'poll-death') {
    // Deterministic point: the first and only native stop has been submitted; the
    // owner is now inside the 15s exit-observation poll. The parent kills it here.
    f.residual = true;
    const command = f.nativeCommand;
    f.nativeCommand = async (exe, args) => {
      const answer = await command(exe, args);
      if (args.length === 4 && args[2] === 'stop' && !f.pollReported) { f.pollReported = true; process.send?.({ polling: true }); }
      return answer;
    };
    void session.stop().catch(() => {});
  }
})().catch(async () => { for (const clean of cleanups) await clean().catch(() => {}); process.send?.({ ready: false }); process.disconnect?.(); });
