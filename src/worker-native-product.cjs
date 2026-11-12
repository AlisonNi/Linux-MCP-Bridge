'use strict';
// Explicit original-owner composition. No CLI/default/lb path selects this factory.
const path = require('node:path'), crypto = require('node:crypto');
const { createNativeStartup } = require('./worker-native-startup.cjs');
const { isNativeProductDriver } = require('./worker-systemd.cjs');
const { prepareNativeTerminalExecution } = require('./worker-terminal.cjs');
const { createLocalProductSession } = require('./worker-product.cjs');
const { readNativeProduct } = require('./worker-native-product-scope.cjs');
const { hash, operationBudget } = require('./worker-product-scope.cjs');
const { socketIdentity, productRpc } = require('./worker-product-wire.cjs');
const fail = () => { throw new Error('WORKER_NATIVE_PRODUCT_UNVERIFIED'); };
function createNativeProduct({ registry, driver, command, transportDirectory, clock } = {}) {
  if (!isNativeProductDriver(driver, registry) || typeof command !== 'function' || !path.isAbsolute(transportDirectory || '')) fail();
  const secret = crypto.randomBytes(32).toString('hex'); let used = false;
  return Object.freeze({ deploymentReady: false, experimental: true,
    async start() {
      if (used) fail(); used = true;
      const startup = await createNativeStartup({ registry, driver, command, nativeProduct: { secret, transportDirectory } }).start();
      if (!startup.startupRegisteredVerified) throw Object.assign(new Error('WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED'), { startup });
      const manifest = await readNativeProduct(registry), remaining = operationBudget(10000, Date.parse(registry.context.deadline));
      const execution = await prepareNativeTerminalExecution({ registry, driver, clock, prepareRoles: async ({ executionId, signal }) => {
        for (const role of ['controller', 'guard']) {
          const file = path.join(registry.directory, 'native-product-' + role + '.sock'), socket = await socketIdentity(file);
          let reply;
          // Lost prepare ACK only permits status queries; never a second preparation.
          try { reply = await productRpc(file, secret, { version: 1, executionId, kind: 'prepare' }, socket); } catch { /* Query the same operation. */ }
          while (true) {
            remaining(); if (signal.aborted) fail();
            if (reply && (reply.executionId !== executionId || reply.role !== role || reply.manifestHash !== hash(manifest) || !['pending', 'prepared'].includes(reply.status))) fail();
            if (reply?.status === 'prepared') break;
            await new Promise(resolve => setTimeout(resolve, 10));
            reply = await productRpc(file, secret, { version: 1, executionId, kind: 'status' }, socket);
          }
        }
      } });
      remaining(); const session = await createLocalProductSession({ registry, execution, permit: execution.permit });
      try { remaining(); } catch (error) { await session.stop(); throw error; }
      return session;
    }
  });
}
module.exports = { createNativeProduct };
