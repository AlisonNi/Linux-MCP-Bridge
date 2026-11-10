'use strict';
const { nativeProductFixture } = require('./worker-native-product-fixture.cjs');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const cleanups = [];
(async () => {
  const f = await nativeProductFixture({ after: fn => cleanups.push(fn) });
  const session = await f.product().start(), state = await session.status();
  const identities = await Promise.all(Object.values(f.children).map(c => processIdentity(c.child.pid)));
  process.send({ ready: true, directory: f.directory, identities: [...identities, state.mcpProcessIdentity], port: session.port, resources: [await processIdentity(f.receiver.pid)] });
})().catch(async () => { for (const clean of cleanups) await clean().catch(() => {}); process.send?.({ ready: false }); process.disconnect?.(); });
