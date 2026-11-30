'use strict';
// Host ONLY the already-selected original in-process session. No unit creation,
// adoption, replay, process.exit(), default backend or persistent service setup.
const { isLocalProductSession } = require('./worker-product.cjs');
const { startOwnerMaintenance } = require('./worker-owner-maintenance.cjs');
const hosted = new WeakSet();
const failure = outcome => Object.assign(new Error('WORKER_OWNER_HOST_UNVERIFIED'), { code: 'WORKER_OWNER_HOST_UNVERIFIED', outcome });
const freeze = value => { for (const child of Object.values(value)) if (child && typeof child === 'object') freeze(child); return Object.freeze(value); };
async function hostOwnerSession({ registry, session, signalSource = process } = {}) {
  if (!isLocalProductSession(registry, session) || hosted.has(session) || !signalSource ||
      typeof signalSource.on !== 'function' || typeof signalSource.off !== 'function') throw failure();
  hosted.add(session);
  let maintenance;
  try { maintenance = await startOwnerMaintenance({ registry, session, keepAlive: true }); }
  catch (error) { hosted.delete(session); throw error; }
  let stopRequested;
  const stop = (reason = 'stop') => {
    if (!['stop', 'panic', 'expired', 'revoked'].includes(reason)) return Promise.reject(failure());
    // The session's first termination latch owns reason and action quota. The
    // completion notice preserves cleanup failure without an unhandled rejection.
    stopRequested ||= session.stop(reason); stopRequested.catch(() => {});
    return completion;
  };
  const onSignal = () => { void stop('stop').catch(() => {}); };
  const completion = (async () => {
    await session.completion;
    let outcome;
    try { outcome = await maintenance.finish(); }
    catch {
      const notice = await session.completion;
      outcome = freeze({ status: 'failed', result: notice.result, receiptPublished: false,
        ownerOutcome: { phase: 'unverified', reason: notice.reason, sessionResourceCleanupVerified: notice.resourceCleanupVerified,
          controlCleanupVerified: false, operationResultsVerified: false }, admitted: false, deploymentReady: false });
      throw failure(outcome);
    } finally { signalSource.off('SIGTERM', onSignal); signalSource.off('SIGINT', onSignal); }
    const result = freeze(outcome);
    if (result.ownerOutcome.phase !== 'closed') throw failure(result);
    return result;
  })();
  completion.catch(() => {});
  try { signalSource.on('SIGTERM', onSignal); signalSource.on('SIGINT', onSignal); }
  catch (error) { await stop().catch(() => {}); throw error; }
  return Object.freeze({ descriptorPath: maintenance.descriptorPath, completion, stop,
    maintenance: Object.freeze({ descriptorPath: maintenance.descriptorPath, close: () => stop('stop') }),
    experimental: true, admitted: false, deploymentReady: false });
}
module.exports = { hostOwnerSession };
