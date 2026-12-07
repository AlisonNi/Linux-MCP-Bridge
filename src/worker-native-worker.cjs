'use strict';
// Fixed worker entry only; no controller, guard, public listener or service installation.
const path = require('node:path');
const { startPrototype } = require('./worker-prototype.cjs');
const { authorizationFingerprint } = require('./worker-guard.cjs');
const { openNativeWorkerState, claimNativeWorker } = require('./worker-submission.cjs');
const { live, key } = require('./worker-product-scope.cjs');
async function startNativeWorker(directory) {
  const registry = await openNativeWorkerState(directory), claim = await claimNativeWorker(registry);
  const context = registry.context;
  const ownerRecord = await registry.read('launch-owner.json');
  const ownerIdentity = ownerRecord?.owner ? key(ownerRecord.owner) : null;
  const worker = await startPrototype(path.join(directory, 'prototype.json'), { runtimeInstanceId: context.workerRuntimeInstanceId, checkExecution: () => claim.remaining() > 0,
    submissionScope: { generationId: claim.spec.generationId, authorizationHash: context.authorizationHash },
    verifyStartup: async ({ workspace, deadline, rootIdentity }) => {
      await claim.check();
      if (workspace.id !== context.workspace.id || workspace.root !== context.workspace.root ||
          String(rootIdentity.dev) !== context.workspace.dev || String(rootIdentity.ino) !== context.workspace.ino ||
          deadline !== Date.parse(context.deadline) || authorizationFingerprint(workspace, deadline) !== context.authorizationHash)
        throw new Error('WORKER_NATIVE_STARTUP_CHANGED');
    } });
  const stop = worker.stop; let timer, checkingOwner = false;
  worker.stop = async reason => { clearInterval(timer); return stop(reason); };
  timer = setInterval(() => {
    try { claim.remaining(); } catch { void worker.stop('expired').catch(() => {}); return; }
    if (!ownerIdentity || checkingOwner) return;
    checkingOwner = true;
    live(ownerIdentity).catch(() => worker.stop('revoked').catch(() => {})).finally(() => { checkingOwner = false; });
  }, 100);
  timer.unref(); return worker;
}
if (require.main === module) {
  if (process.argv.length !== 3) { console.error('WORKER_NATIVE_ENTRY_REFUSED'); process.exitCode = 2; }
  else startNativeWorker(process.argv[2]).then(worker => {
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { void worker.stop('stop').then(() => process.exit(0), () => process.exit(1)); });
    console.log(JSON.stringify({ ready: true, runtimeInstanceId: worker.runtimeInstanceId, nativeIsolationVerified: false }));
  }).catch(error => {
    console.error('WORKER_NATIVE_ENTRY_REFUSED');
    if (/^WORKER_NATIVE_[A-Z_]+$/.test(error?.code || '')) console.error(error.code);
    process.exitCode = 1;
  });
}
module.exports = { startNativeWorker };
