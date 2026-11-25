'use strict';
// Shared lifecycle for an explicitly attached local Worker HTTP entry. No native
// admission, owner-child replacement, public exposure or automatic replay.
const { HANDOFF_ERRORS } = require('./worker-mcp.cjs');
const refusal = code => Object.assign(new Error(code), { code });
function workerEntryLifecycle({ backend, bridge, http }) {
  let stopping, handingOff, httpClosing, resolveCompletion, rejectCompletion;
  const completion = new Promise((resolve, reject) => { resolveCompletion = resolve; rejectCompletion = reject; });
  completion.catch(() => {}); // Still reject for local observers; never an unhandled timer rejection.
  const closeHttp = () => {
    clearTimeout(timer); clearInterval(authorizationWatcher);
    return httpClosing ||= (async () => { http.closeAllConnections(); await new Promise(resolve => http.close(resolve)); })();
  };
  const finish = mode => {
    if (mode !== 'handoff') {
      // Terminal actions must start even if a maintenance handoff is awaiting I/O.
      stopping ||= (async () => {
        try { return await (mode === 'panic' ? bridge.panicPrototype() : bridge.close()); }
        finally { await closeHttp(); }
      })();
      stopping.then(resolveCompletion, rejectCompletion);
      return stopping;
    }
    if (stopping) return Promise.reject(refusal(HANDOFF_ERRORS.OVERRIDDEN));
    handingOff ||= (async () => {
      try {
        const result = await bridge.handoffForMaintenance();
        if (stopping) { await stopping; throw refusal(HANDOFF_ERRORS.OVERRIDDEN); }
        return result;
      }
      catch (error) { await finish('stop'); throw error; }
      finally { await closeHttp(); }
    })();
    handingOff.then(resolveCompletion, rejectCompletion);
    return handingOff;
  };
  // Deadline is not a handoff: normal close still requires independently verified worker shutdown.
  const timer = setTimeout(() => { void finish('stop').catch(() => {}); }, Math.max(1, backend.deadline - Date.now()));
  timer.unref();
  let checking = false;
  const authorizationWatcher = setInterval(async () => {
    if (checking || backend.state !== 'active') return;
    checking = true;
    try { await backend.checkAuthorization(); }
    catch { void finish('stop').catch(() => {}); }
    finally { checking = false; }
  }, 250);
  authorizationWatcher.unref();
  return { completion, stop: () => finish('stop'), panic: () => finish('panic'), maintenanceHandoff: () => finish('handoff') };
}
module.exports = { workerEntryLifecycle };
