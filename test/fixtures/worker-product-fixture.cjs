'use strict';
const fs = require('node:fs/promises');
const { terminalFixture } = require('./worker-terminal-fixture.cjs');
const { prepareLocalProductSession } = require('../../src/worker-product.cjs');
const { processIdentity } = require('../../src/worker-prototype.cjs');
async function productFixture(t, options = {}) {
  const cleanups = [];
  const f = await terminalFixture({ after: fn => cleanups.push(fn) }, { ...options, productRoles: true }), descendants = [];
  f.children.controller.child.on('message', message => { if (message?.kind === 'product-child') descendants.push(message.identity); });
  const alive = async identity => {
    try { const p = await processIdentity(identity.pid); return p.bootId === identity.bootId && p.startTime === identity.startTime && !['Z', 'X'].includes(p.state); }
    catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
  };
  // A manager ACK is not group-empty: include every actual observed MCP child.
  f.flags.snapshot = async (role, expected, living) => ({ unit: living ? expected : null, processAlive: living,
    groupEmpty: !living && (role !== 'controller' || !(await Promise.all(descendants.map(alive))).some(Boolean)), lastInvocationId: expected.invocationId });
  let session;
  t.after(async () => {
    await session?.stop().catch(() => {});
    for (const clean of cleanups) await clean();
    for (const identity of descendants) if (await alive(identity)) {
      // Only an identity actually reported by this fixture's original controller.
      const status = await fs.readFile('/proc/' + identity.pid + '/status', 'utf8');
      if (!status.match(/^Uid:\s+(\d+)/m) || Number(status.match(/^Uid:\s+(\d+)/m)[1]) !== process.getuid()) throw new Error('PRODUCT_FIXTURE_IDENTITY_UNVERIFIED');
      process.kill(identity.pid, 'SIGTERM');
    }
  });
  return Object.assign(f, { descendants, alive, startProduct: async () => {
    return session = await prepareLocalProductSession({ registry: f.registry, driver: f.driver, prepareRoles: f.prepareRoles, clock: f.clock });
  } });
}
module.exports = { productFixture };
