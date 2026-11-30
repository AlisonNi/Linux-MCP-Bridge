'use strict';
// Real fixed entries/HTTP/jobs; only manager and cgroups are substitutes.
const { nativeProductFixture } = require('./worker-native-product-fixture.cjs');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const { serveOwner } = require('../../scripts/native-product-c5-owner.cjs');
serveOwner(async ({ durationMs }) => {
  const cleanups = [], cleanup = async () => {
    const results = await Promise.allSettled(cleanups.map(clean => clean()));
    if (results.some(result => result.status === 'rejected')) throw new Error('C5_FIXTURE_CLEANUP_UNVERIFIED');
  };
  try {
    const f = await nativeProductFixture({ after: fn => cleanups.push(fn) }, { duration: durationMs });
    const session = await f.product().start();
    return { registry: f.registry, workspace: f.workspace, session,
      resources: [await processIdentity(f.receiver.pid)], diagnostics: () => ({ stopCalls: f.stopCalls }), cleanup };
  } catch (error) { await cleanup(); throw error; }
});
