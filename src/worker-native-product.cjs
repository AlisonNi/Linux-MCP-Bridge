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
const { sampleClock } = require('./worker-activation.cjs');
const { releaseStartupAbort, assertStartupHandoff } = require('./worker-native-startup-abort.cjs');
const fail = () => { throw new Error('WORKER_NATIVE_PRODUCT_UNVERIFIED'); };
async function prepareNativeRole({ registry, role, secret, executionId, manifestHash, signal, setupRemaining }) {
  const file = path.join(registry.directory, 'native-product-' + role + '.sock'), socket = await socketIdentity(file);
  const beforeSend = () => { signal.throwIfAborted(); setupRemaining(); };
  const rpc = kind => {
    beforeSend();
    return productRpc(file, secret, { version: 1, executionId, kind }, socket, { signal, beforeSend });
  };
  let reply;
  try { reply = await rpc('prepare'); }
  catch (error) {
    // A lost response permits a status query for this execution only.
    if (error.code === 'WORKER_NATIVE_ROLE_UNVERIFIED') throw error;
  }
  while (true) {
    beforeSend();
    if (reply && (reply.executionId !== executionId || reply.role !== role || reply.manifestHash !== manifestHash ||
        !['pending', 'prepared'].includes(reply.status))) fail();
    if (reply?.status === 'prepared') return;
    await new Promise(resolve => setTimeout(resolve, 10));
    reply = await rpc('status');
  }
}
// startupAbort is the explicitly bounded startup-only authority. It is armed
// before the first real submit and released immediately after a verified
// startup, i.e. BEFORE prepareNativeTerminalExecution() can publish an E2 offer.
// The systemd driver still needs startupAbortAdapter=true to expose any stop
// action; with the default adapter the failure path only freezes and records.
function createNativeProduct({ registry, driver, command, transportDirectory, clock, port = 0,
  startupAbort = true, onAbortPermit = null, abortClock = sampleClock, registrationPublicationCoordination = false, localMaintenance = false, localOwnerHost = false } = {}) {
  if (!isNativeProductDriver(driver, registry) || typeof command !== 'function' || !path.isAbsolute(transportDirectory || '') ||
      !Number.isInteger(port) || port < 0 || port > 65535 ||
      typeof startupAbort !== 'boolean' || (onAbortPermit !== null && typeof onAbortPermit !== 'function') || typeof abortClock !== 'function' ||
      typeof registrationPublicationCoordination !== 'boolean' || typeof localMaintenance !== 'boolean' ||
      typeof localOwnerHost !== 'boolean' || localOwnerHost && !localMaintenance) fail();
  const secret = crypto.randomBytes(32).toString('hex'); let used = false;
  return Object.freeze({ deploymentReady: false, experimental: true,
    async start() {
      if (used) fail(); used = true;
      let abortPermit = null;
      const startup = await createNativeStartup({ registry, driver, command, nativeProduct: { secret, transportDirectory },
        registrationPublicationCoordination, startupAbort, onAbortPermit: permit => { abortPermit = permit; if (onAbortPermit) onAbortPermit(permit); }, abortClock }).start();
      if (!startup.startupRegisteredVerified) throw Object.assign(new Error('WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED'), { startup });
      // Strict handoff: close the startup-only authority and prove a verified
      // startup result exists while no E2 offer/claim/lease has been published.
      let execution, remaining, stage = 'startup-handoff';
      try {
        if (abortPermit) { releaseStartupAbort(abortPermit, 'startup-verified'); await assertStartupHandoff(abortPermit); }
        stage = 'terminal-setup';
        const manifestHash = hash(await readNativeProduct(registry));
        remaining = operationBudget(10000, Date.parse(registry.context.deadline));
        execution = await prepareNativeTerminalExecution({ registry, driver, clock, prepareRoles: async ({ executionId, signal, setupRemaining }) => {
          for (const role of ['controller', 'guard']) {
            stage = role + '-prepare';
            await prepareNativeRole({ registry, role, secret, executionId, manifestHash, signal, setupRemaining });
          }
          stage = 'terminal-arm';
        } });
      } catch (error) {
        const cause = error.code || error.message;
        const causeCode = ['WORKER_NATIVE_ROLE_UNVERIFIED', 'WORKER_TERMINAL_TIMEOUT', 'WORKER_TERMINAL_EXPIRED',
          'WORKER_TERMINAL_RPC_UNVERIFIED', 'WORKER_TERMINAL_ARM_UNVERIFIED'].includes(cause) ? cause : 'UNVERIFIED';
        // No usable terminal permit left prepareNativeTerminalExecution. Keep
        // partial state for inspection and never reacquire startup authority.
        throw Object.assign(new Error('WORKER_NATIVE_PRODUCT_PREPARATION_UNVERIFIED'), { nativePreparation:
          Object.freeze({ stage, causeCode, startupAbortReleased: !!abortPermit, terminalPermitIssued: false, cleanupVerified: false }) });
      }
      const session = await createLocalProductSession({ registry, execution, permit: execution.permit, startupBudget: remaining, requestedPort: port });
      try { remaining(); } catch (error) { await session.stop(); throw error; }
      if (!localMaintenance) return session;
      if (localOwnerHost) {
        let host;
        try { host = await require('./worker-owner-host.cjs').hostOwnerSession({ registry, session }); remaining(); }
        catch (error) {
          try { if (host) await host.stop(); else await session.stop(); }
          catch (cleanup) { throw new AggregateError([error, cleanup], 'WORKER_NATIVE_PRODUCT_CLEANUP_UNVERIFIED'); }
          throw error;
        }
        return Object.freeze({ ...session, get port() { return session.port; }, maintenance: host.maintenance,
          completion: host.completion, stop: host.stop });
      }
      let maintenance;
      try { maintenance = await require('./worker-owner-maintenance.cjs').startOwnerMaintenance({ registry, session }); remaining(); }
      catch (error) {
        const errors = [error];
        try { await session.stop(); } catch (cleanup) { errors.push(cleanup); }
        try { await maintenance?.close(); } catch (cleanup) { errors.push(cleanup); }
        if (errors.length > 1) throw new AggregateError(errors, 'WORKER_NATIVE_PRODUCT_CLEANUP_UNVERIFIED');
        throw error;
      }
      return Object.freeze({ ...session, get port() { return session.port; }, maintenance,
        async stop(reason) {
          let result, failure;
          try { result = await session.stop(reason); } catch (error) { failure = error; }
          try { await maintenance.close(); } catch (error) {
            if (failure) throw new AggregateError([failure, error], 'WORKER_NATIVE_PRODUCT_CLEANUP_UNVERIFIED');
            throw Object.assign(new Error('WORKER_NATIVE_PRODUCT_CLEANUP_UNVERIFIED'), { termination: result });
          }
          if (failure) throw failure; return result;
        } });
    }
  });
}
module.exports = { createNativeProduct };
