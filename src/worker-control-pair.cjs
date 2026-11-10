'use strict';
// Compose the approved BR1-B barriers. No phase expansion, READY, admission or stops.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry } = require('./worker-instances.cjs');
const { isNativeProductDriver, isSystemdInstanceDriver } = require('./worker-systemd.cjs');
const { inspectNativeControlStart, BINDING_POLICY, controlBindingHash } = require('./worker-native-control.cjs');
const { createControlObservation, readControlInfo, controlBarrierRequest } = require('./worker-control-observation.cjs');
const ROLES = ['controller', 'guard'];
const { registrationMode } = require('./worker-registration-policy.cjs');
const fail = () => { throw new Error('WORKER_CONTROL_PAIR_UNVERIFIED'); };
async function once(registry, name, value) {
  await registry.check(); let h;
  try { h = await fs.open(path.join(registry.directory, name), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    await h.writeFile(JSON.stringify(value)); await h.sync(); } finally { await h?.close(); }
  const dir = await fs.open(registry.directory, constants.O_RDONLY | constants.O_DIRECTORY);
  try { await dir.sync(); } finally { await dir.close(); }
}
function createControlPairBinding({ registry, driver } = {}) {
  if (!isInstanceRegistry(registry) || !isSystemdInstanceDriver(driver)) throw new Error('WORKER_CONTROL_PAIR_OPTIONS_INVALID');
  let used = false;
  return Object.freeze({ deploymentReady: false,
    async bind() {
      if (used) throw new Error('WORKER_CONTROL_PAIR_ALREADY_USED'); used = true;
      const until = performance.now() + 5000, wall = Date.now(), states = {}, proofs = {}, sockets = {}, pauses = {};
      const bound = { controller: 'unknown', guard: 'unknown' };
      let stage = 'scope', claimed = false, pauseUntil = Infinity;
      const cutoff = () => Math.min(until, pauseUntil);
      const check = () => { if (performance.now() >= cutoff() || Date.now() < wall) fail(); };
      async function bounded(fn, ms = 1000) {
        check(); let timer;
        try { const value = await Promise.race([Promise.resolve().then(fn), new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('TIMEOUT')), Math.max(1, Math.min(ms, cutoff() - performance.now())));
        })]); check(); return value; } finally { clearTimeout(timer); }
      }
      const socketPath = role => path.join(registry.directory, role + '-control.sock');
      async function socket(role) {
        const st = await fs.lstat(socketPath(role));
        if (!st.isSocket() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o600 || st.nlink !== 1) fail();
        return { dev: String(st.dev), ino: String(st.ino) };
      }
      async function info(role, expectedState) {
        if (!same(await socket(role), sockets[role])) fail();
        const s = states[role], value = await bounded(() => readControlInfo(socketPath(role), s.workspace.token));
        if (value?.version !== 1 || value.role !== role || value.generationId !== s.entry.generationId || value.launchId !== s.owner.launchId ||
            value.requestHash !== s.requestHash || value.bindingPolicy !== BINDING_POLICY || value.bindingState !== expectedState ||
            value.bindingIdentityHash !== (expectedState === 'bound' ? controlBindingHash(proofs[role].observed) : null) ||
            !same(value.processIdentity, proofs[role].observed.processIdentity) || value.workerRuntimeInstanceId !== registry.context.workerRuntimeInstanceId ||
            value.deadline !== registry.context.deadline || value.admissionClosed !== true || value.readyNotificationSent !== false ||
            value.deploymentReady !== false || !same(await socket(role), sockets[role])) fail();
      }
      try {
        for (const role of ROLES) {
          states[role] = await bounded(() => inspectNativeControlStart(registry, role, { nativeProduct: isNativeProductDriver(driver, registry) })); bound[role] = false;
          if (!(states[role].spec.version === 2 || registrationMode(states[role].spec)) || states[role].spec.bindingPolicy !== BINDING_POLICY) fail();
        }
        if (!same(states.controller.owner, states.guard.owner) || !same(states.controller.status, states.guard.status)) fail();
        const ledger = await registry.inspect(), worker = ledger.entries.find(e => e.role === 'worker' && e.generationId === states.controller.status.generations?.worker);
        if (!worker || worker.state !== 'bound') fail();
        await once(registry, 'native-controls-binding-probe.json', { version: 1, launchId: states.controller.owner.launchId,
          generations: Object.fromEntries(ROLES.map(r => [r, states[r].entry.generationId])),
          requestHashes: Object.fromEntries(ROLES.map(r => [r, states[r].requestHash])) }); claimed = true;
        stage = 'observation';
        for (const role of ROLES) {
          sockets[role] = await socket(role);
          proofs[role] = await bounded(() => createControlObservation({ registry, driver }).observe(role));
          const p = proofs[role];
          if (p.status !== 'verified' || p.generationId !== states[role].entry.generationId || p.requestHash !== states[role].requestHash) fail();
          await info(role, 'reserved');
        }
        for (const role of ROLES) if (!same(states[role], await bounded(() => inspectNativeControlStart(registry, role, { nativeProduct: isNativeProductDriver(driver, registry) })))) fail();
        stage = 'prepare';
        // Both live controls acknowledge denial-only pause before any shared mutation lock.
        for (const role of ROLES) {
          if (!same(await socket(role), sockets[role])) fail();
          const start = performance.now(); pauseUntil = Math.min(pauseUntil, start + 1500, start + Date.parse(registry.context.deadline) - Date.now());
          const p = await bounded(() => controlBarrierRequest(socketPath(role), states[role].workspace.token, 'prepare-binding',
            { requestHash: states[role].requestHash, generationId: states[role].entry.generationId, expected: proofs[role].observed }));
          if (p.paused !== true || !/^[a-f0-9-]{36}$/.test(p.nonce || '') || !Number.isFinite(Date.parse(p.until)) ||
              Date.parse(p.until) > Date.parse(registry.context.deadline)) fail();
          pauseUntil = Math.min(pauseUntil, performance.now() + Date.parse(p.until) - Date.now()); pauses[role] = p;
        }
        stage = 'bind';
        for (const role of ROLES) {
          check(); bound[role] = 'unknown';
          await bounded(() => registry.bind(states[role].entry.generationId, proofs[role].observed), 1500); bound[role] = true;
        }
        stage = 'finish';
        // Release each pause only after the final mutation is complete.
        for (const role of ROLES) {
          if (!same(await socket(role), sockets[role])) fail();
          const p = await bounded(() => controlBarrierRequest(socketPath(role), states[role].workspace.token, 'finish-binding', { nonce: pauses[role].nonce }));
          if (p.resumed !== true || p.bindingIdentityHash !== controlBindingHash(proofs[role].observed)) fail();
        }
        pauseUntil = Infinity; stage = 'verification';
        for (const role of ROLES) {
          const expected = proofs[role].observed, native = await bounded(() => driver.inspect(expected));
          if (!same(native.unit, expected) || native.processAlive !== true || native.groupEmpty !== false) fail();
          await info(role, 'bound');
          const phase = role === 'guard' ? 'standby' : 'running', activation = await bounded(() => driver.verifyActivation(expected, { phase }));
          if (activation.phaseVerified !== true || activation.role !== role || activation.phase !== phase || activation.deadline !== registry.context.deadline) fail();
          const current = await bounded(() => inspectNativeControlStart(registry, role, { allowBound: true, nativeProduct: isNativeProductDriver(driver, registry) }));
          if (!same({ ...current, entry: states[role].entry }, states[role]) || !same(current.entry.observed, expected)) fail();
        }
        check(); const result = { version: 1, status: 'verified', controlsBoundVerified: true, bound,
          readinessVerified: false, readyNotificationSent: false, controllerAdmitted: false, deploymentReady: false };
        await once(registry, 'native-controls-binding-result.json', result); return Object.freeze(result);
      } catch {
        for (const role of ROLES) if (states[role] && bound[role] !== 'unknown') {
          try { bound[role] = (await registry.inspect()).entries.find(e => e.generationId === states[role].entry.generationId)?.state === 'bound'; }
          catch { bound[role] = 'unknown'; }
        }
        const result = { version: 1, status: 'unverified', controlsBoundVerified: false, bound, failureStage: stage,
          readinessVerified: false, readyNotificationSent: false, controllerAdmitted: false, deploymentReady: false };
        if (claimed) await once(registry, 'native-controls-binding-result.json', result).catch(() => {});
        return Object.freeze(result);
      }
    }
  });
}
module.exports = { createControlPairBinding };
