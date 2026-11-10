'use strict';
// Dedicated owner for death testing; no real manager or external workspace.
const { productFixture } = require('./worker-product-fixture.cjs');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const cleanups = [];
(async () => {
  const f = await productFixture({ after: fn => cleanups.push(fn) }), session = await f.startProduct();
  const identities = await Promise.all(Object.values(f.children).map(c => processIdentity(c.child.pid)));
  process.send({ ready: true, directory: f.directory, identities: [...identities, ...f.descendants], port: session.port });
})().catch(async () => { for (const clean of cleanups) await clean().catch(() => {}); process.send?.({ ready: false }); process.disconnect?.(); });
