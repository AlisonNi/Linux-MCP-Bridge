'use strict';
// Explicit BR1 local evidence transaction. No READY, admission, stop or production routing.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry } = require('./worker-instances.cjs');
const { isNativeProductDriver, isSystemdInstanceDriver } = require('./worker-systemd.cjs');
const { createControlObservation, readControlInfo, controlBarrierRequest } = require('./worker-control-observation.cjs');
const { inspectNativeControlStart, controlBindingHash, BINDING_POLICY } = require('./worker-native-control.cjs');
const { registrationMode } = require('./worker-registration-policy.cjs');
const fail = suffix => { const code = 'WORKER_CONTROL_BINDING_' + suffix; throw Object.assign(new Error(code), { code }); };
async function once(registry, name, value) {
  await registry.check(); let file;
  try { file = await fs.open(path.join(registry.directory, name), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    await file.writeFile(JSON.stringify(value)); await file.sync(); } finally { await file?.close(); }
  const dir = await fs.open(registry.directory, constants.O_RDONLY | constants.O_DIRECTORY);
  try { await dir.sync(); } finally { await dir.close(); }
}
function createControlBinding({ registry, driver, rpcInfo = readControlInfo } = {}) {
  if (!isInstanceRegistry(registry) || !isSystemdInstanceDriver(driver) || typeof rpcInfo !== 'function') fail('OPTIONS_INVALID');
  let used = false;
  return Object.freeze({ deploymentReady: false,
    async bind(role) {
      if (!['controller', 'guard'].includes(role)) fail('ROLE_INVALID');
      if (used) fail('ALREADY_USED'); used = true;
      const until = performance.now() + 5000;
      let stage = 'scope', bound = false, initial, recordClaimed = false;
      const check = () => { if (performance.now() >= until) fail('BUDGET_EXPIRED'); };
      async function bounded(fn, ms = 1000) {
        check(); let timer;
        try { const value = await Promise.race([Promise.resolve().then(fn), new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('TIMEOUT')), Math.max(1, Math.min(ms, until - performance.now())));
        })]); check(); return value; } finally { clearTimeout(timer); }
      }
      try {
        initial = await bounded(() => inspectNativeControlStart(registry, role, { nativeProduct: isNativeProductDriver(driver, registry) }));
        if (!(initial.spec.version === 2 || registrationMode(initial.spec)) || initial.spec.bindingPolicy !== BINDING_POLICY) fail('POLICY_REQUIRED');
        await once(registry, 'native-' + role + '-binding-probe.json', { version: 1, requestHash: initial.requestHash, generationId: initial.entry.generationId });
        recordClaimed = true;
        const socketPath = path.join(registry.directory, role + '-control.sock');
        async function socket() {
          const s = await fs.lstat(socketPath);
          if (!s.isSocket() || s.uid !== process.getuid() || (s.mode & 0o777) !== 0o600 || s.nlink !== 1) fail('SOCKET_INVALID');
          return { dev: String(s.dev), ino: String(s.ino) };
        }
        const originalSocket = await socket();
        stage = 'observation';
        // The proof comes from the built-in observer, never caller-provided JSON.
        const observation = await bounded(() => createControlObservation({ registry, driver }).observe(role));
        if (observation.status !== 'verified' || observation.requestHash !== initial.requestHash || observation.generationId !== initial.entry.generationId)
          fail('OBSERVATION_UNVERIFIED');
        const expected = observation.observed;
        async function info(state) {
          if (!same(await socket(), originalSocket)) fail('SOCKET_CHANGED');
          const value = await bounded(() => rpcInfo(socketPath, initial.workspace.token));
          if (value?.version !== 1 || value.bindingPolicy !== BINDING_POLICY || value.role !== role || value.bindingState !== state ||
              value.bindingIdentityHash !== (state === 'bound' ? controlBindingHash(expected) : null) ||
              value.generationId !== initial.entry.generationId || value.launchId !== initial.owner.launchId ||
              value.requestHash !== initial.requestHash || !same(value.processIdentity, expected.processIdentity) ||
              value.workerRuntimeInstanceId !== registry.context.workerRuntimeInstanceId || value.deadline !== registry.context.deadline ||
              value.admissionClosed !== true || value.readyNotificationSent !== false || value.deploymentReady !== false ||
              !same(await socket(), originalSocket)) fail('RPC_IDENTITY_UNVERIFIED');
        }
        stage = 'pre-bind'; await info('reserved');
        const finalObservation = await bounded(() => driver.discoverControl(role));
        if (!same(finalObservation.observed, expected) || finalObservation.requestHash !== initial.requestHash ||
            finalObservation.generationId !== initial.entry.generationId || !same(initial, await bounded(() => inspectNativeControlStart(registry, role, { nativeProduct: isNativeProductDriver(driver, registry) }))) ||
            !same(await socket(), originalSocket)) fail('SCOPE_CHANGED');
        stage = 'prepare';
        const prepared = await bounded(() => controlBarrierRequest(socketPath, initial.workspace.token, 'prepare-binding',
          { requestHash: initial.requestHash, generationId: initial.entry.generationId, expected }));
        if (prepared.paused !== true || !/^[a-f0-9-]{36}$/.test(prepared.nonce || '') ||
            !Number.isFinite(Date.parse(prepared.until)) || Date.parse(prepared.until) > Date.parse(registry.context.deadline)) fail('BARRIER_UNVERIFIED');
        stage = 'bind'; check(); bound = 'unknown';
        await bounded(() => registry.bind(initial.entry.generationId, expected), 1500); bound = true;
        stage = 'post-bind';
        const resumed = await bounded(() => controlBarrierRequest(socketPath, initial.workspace.token, 'finish-binding', { nonce: prepared.nonce }));
        if (resumed.resumed !== true || resumed.bindingIdentityHash !== controlBindingHash(expected)) fail('BARRIER_UNVERIFIED');
        const native = await bounded(() => driver.inspect(expected));
        if (!same(native.unit, expected) || native.processAlive !== true || native.groupEmpty !== false) fail('IDENTITY_CHANGED');
        await info('bound');
        const phase = role === 'guard' ? 'standby' : 'running';
        const activation = await bounded(() => driver.verifyActivation(expected, { phase }));
        if (activation.phaseVerified !== true || activation.role !== role || activation.phase !== phase || activation.deadline !== registry.context.deadline)
          fail('ACTIVATION_UNVERIFIED');
        const current = await bounded(() => inspectNativeControlStart(registry, role, { allowBound: true, nativeProduct: isNativeProductDriver(driver, registry) }));
        if (!same({ ...current, entry: initial.entry }, initial) || !same(current.entry.observed, expected) || !same(await socket(), originalSocket)) fail('SCOPE_CHANGED');
        check();
        const result = { version: 1, status: 'verified', role, phase, identityBoundVerified: true, bound: true,
          requestHash: initial.requestHash, generationId: initial.entry.generationId, bindingIdentityHash: controlBindingHash(expected),
          readinessVerified: false, readyNotificationSent: false, controllerAdmitted: false, deploymentReady: false };
        await once(registry, 'native-' + role + '-binding-result.json', result); return Object.freeze(result);
      } catch {
        if (!initial) bound = 'unknown';
        if (bound !== 'unknown' && initial) {
          try { bound = (await registry.inspect()).entries.find(e => e.generationId === initial.entry.generationId)?.state === 'bound'; }
          catch { bound = 'unknown'; }
        }
        const result = { version: 1, status: 'unverified', role, failureStage: stage, bound, identityBoundVerified: false,
          readinessVerified: false, readyNotificationSent: false, controllerAdmitted: false, deploymentReady: false };
        if (recordClaimed) await once(registry, 'native-' + role + '-binding-result.json', result).catch(() => {});
        return Object.freeze(result);
      }
    }
  });
}
module.exports = { createControlBinding };
