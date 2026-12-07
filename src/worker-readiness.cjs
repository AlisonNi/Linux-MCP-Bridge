'use strict';
// One worker evidence transaction, not controller admission or a native start driver.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry } = require('./worker-instances.cjs');
const { isSystemdInstanceDriver } = require('./worker-systemd.cjs');
const { inspectNativeWorkerStart } = require('./worker-submission.cjs');
const { WorkerClient, MARKER } = require('./worker-prototype.cjs');
const fail = suffix => { const code = 'WORKER_READINESS_' + suffix; throw Object.assign(new Error(code), { code }); };
async function once(registry, name, value) {
  await registry.check(); let file;
  try { file = await fs.open(path.join(registry.directory, name), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    await file.writeFile(JSON.stringify(value)); await file.sync(); } finally { await file?.close(); }
  const dir = await fs.open(registry.directory, constants.O_RDONLY | constants.O_DIRECTORY);
  try { await dir.sync(); } finally { await dir.close(); }
}
function createNativeWorkerReadiness({ registry, driver,
  rpcInfo = (socketPath, token) => new WorkerClient(socketPath, token, { requestTimeoutMs: 1000 }).call('info') } = {}) {
  if (!isInstanceRegistry(registry) || !isSystemdInstanceDriver(driver) || typeof rpcInfo !== 'function') fail('OPTIONS_INVALID');
  let used = false;
  return Object.freeze({ deploymentReady: false,
    async probe() {
      if (used) fail('ALREADY_USED'); used = true;
      const initial = await inspectNativeWorkerStart(registry), until = performance.now() + 5000;
      await once(registry, 'native-worker-probe.json', { version: 1, requestHash: initial.requestHash, generationId: initial.entry.generationId });
      let stage = 'discovery', bound = false;
      const check = () => { if (performance.now() >= until) fail('BUDGET_EXPIRED'); };
      async function bounded(fn, ms = 1000) {
        check(); let timer;
        try { const value = await Promise.race([Promise.resolve().then(fn), new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('TIMEOUT')), Math.max(1, Math.min(ms, until - performance.now())));
        })]); check(); return value; } finally { clearTimeout(timer); }
      }
      const socketPath = path.join(registry.directory, 'worker.sock');
      async function socket() {
        const s = await fs.lstat(socketPath);
        if (!s.isSocket() || s.uid !== process.getuid() || (s.mode & 0o777) !== 0o600 || s.nlink !== 1) fail('SOCKET_INVALID');
        return { dev: String(s.dev), ino: String(s.ino) };
      }
      async function info(expected, originalSocket) {
        if (!same(await socket(), originalSocket)) fail('SOCKET_CHANGED');
        const value = await bounded(() => rpcInfo(socketPath, initial.workspace.token));
        const p = value?.processIdentity;
        if (value?.prototype !== MARKER || value.runtimeInstanceId !== registry.context.workerRuntimeInstanceId ||
            value.workspaceId !== registry.context.workspace.id || value.root !== registry.context.workspace.root ||
            value.deadline !== registry.context.deadline || value.commandMode !== (initial.workspace.filesystemTrust ? 'disabled' : 'sandbox') || value.automaticReplay !== false ||
            !p || !['pid', 'bootId', 'startTime'].every(k => p[k] === expected.processIdentity[k]) ||
            !same(await socket(), originalSocket)) fail('RPC_IDENTITY_UNVERIFIED');
      }
      try {
        const first = await bounded(() => driver.discoverWorker());
        if (first.requestHash !== initial.requestHash || first.generationId !== initial.entry.generationId) fail('DISCOVERY_CHANGED');
        stage = 'rpc'; const originalSocket = await socket(); await info(first.observed, originalSocket);
        const second = await bounded(() => driver.discoverWorker());
        if (!same(first, second) || !same(initial, await inspectNativeWorkerStart(registry))) fail('DISCOVERY_CHANGED');
        stage = 'bind'; check(); bound = 'unknown'; await bounded(() => registry.bind(initial.entry.generationId, first.observed), 1500); bound = true; check();
        stage = 'activation'; const activation = await bounded(() => driver.verifyActivation(first.observed));
        if (activation?.phaseVerified !== true || activation.role !== 'worker' || activation.phase !== 'running' ||
            activation.deadline !== registry.context.deadline) fail('ACTIVATION_UNVERIFIED');
        stage = 'final-check';
        const observed = await bounded(() => driver.inspect(first.observed));
        if (!same(observed.unit, first.observed) || observed.processAlive !== true || observed.groupEmpty !== false) fail('IDENTITY_CHANGED');
        await info(first.observed, originalSocket);
        const current = await inspectNativeWorkerStart(registry, { allowBound: true }); check();
        if (current.requestHash !== initial.requestHash || !same(current.owner, initial.owner) || !same(current.status, initial.status) ||
            !same(current.entry.observed, first.observed)) fail('SCOPE_CHANGED');
        const result = { version: 1, status: 'verified', workerReadinessVerified: true, controllerAdmitted: false,
          deploymentReady: false, requestHash: initial.requestHash, generationId: initial.entry.generationId,
          unit: first.observed.unit, invocationId: first.observed.invocationId, deadline: registry.context.deadline };
        await once(registry, 'native-worker-readiness.json', result); return Object.freeze(result);
      } catch {
        try { if (bound !== 'unknown') bound = (await registry.inspect()).entries.find(e => e.generationId === initial.entry.generationId)?.state === 'bound'; }
        catch { bound = 'unknown'; }
        const result = { version: 1, status: 'unverified', workerReadinessVerified: false, controllerAdmitted: false,
          deploymentReady: false, bound, failureStage: stage, requestHash: initial.requestHash, generationId: initial.entry.generationId };
        await once(registry, 'native-worker-readiness.json', result).catch(() => {}); return Object.freeze(result);
      }
    }
  });
}
module.exports = { createNativeWorkerReadiness };
