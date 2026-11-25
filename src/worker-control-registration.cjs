'use strict';
// Explicit local coordinator. No launch, READY, admission, stop or normal Jobs selection.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry } = require('./worker-instances.cjs');
const { isNativeProductDriver, isSystemdInstanceDriver } = require('./worker-systemd.cjs');
const { inspectNativeControlStart, REGISTRATION_POLICY } = require('./worker-native-control.cjs');
const { policyMode, registrationMode, matchesRequests, commitRecord, PUBLICATION_COORDINATION } = require('./worker-registration-policy.cjs');
const { sampleClock } = require('./worker-activation.cjs');
const { nativeLaunchBudget, inspectNativeWorkerStart } = require('./worker-submission.cjs');
const { createBootstrapScope } = require('./worker-bootstrap.cjs');
const { controlBarrierRequest, readControlInfo } = require('./worker-control-observation.cjs');
const { registrationFailureDiagnostic } = require('./worker-control-diagnostics.cjs');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
// Deny local overlap before either attempt touches the single-operation driver.
// These object-scoped claims are not permissions or cross-process disk claims.
const activeRegistries = new WeakSet(), activeDrivers = new WeakSet();
const fail = () => { throw new Error('WORKER_CONTROL_REGISTRATION_UNVERIFIED'); };
async function publish(registry, file, value, replace = false) {
  await registry.check();
  const target = path.join(registry.directory, file), tmp = target + '.' + crypto.randomUUID(); let handle;
  try {
    handle = await fs.open(tmp, 'wx', 0o600); await handle.writeFile(JSON.stringify(value)); await handle.sync(); await handle.close(); handle = null;
    if (!replace) {
      // Keep the exclusive publication claim on failure. Readers must never see a
      // two-link inode or a partly written JSON file during the shared commit.
      await fs.mkdir(target + '.claim', { mode: 0o700 });
      try { await fs.lstat(target); fail(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    await fs.rename(tmp, target);
    const dir = await fs.open(registry.directory, 'r'); try { await dir.sync(); } finally { await dir.close(); }
  } finally { await handle?.close(); await fs.unlink(tmp).catch(e => { if (e.code !== 'ENOENT') throw e; }); }
}
function createControlRegistration({ registry, driver, prepare, barrierRequest = controlBarrierRequest, registrationPolicy = REGISTRATION_POLICY, registrationReleaseCoordination = false, registrationPublicationCoordination = false } = {}) {
  if (!isInstanceRegistry(registry) || !isSystemdInstanceDriver(driver) || typeof prepare !== 'function' || typeof barrierRequest !== 'function' || !policyMode(registrationPolicy) || typeof registrationReleaseCoordination !== 'boolean' ||
      registrationReleaseCoordination && policyMode(registrationPolicy).requestVersion !== 5 ||
      typeof registrationPublicationCoordination !== 'boolean' ||
      registrationPublicationCoordination && (!registrationReleaseCoordination || policyMode(registrationPolicy).requestVersion !== 5))
    throw new Error('WORKER_CONTROL_REGISTRATION_OPTIONS_INVALID');
  let used = false;
  return Object.freeze({ deploymentReady: false,
    async register() {
      if (used) throw new Error('WORKER_CONTROL_REGISTRATION_ALREADY_USED'); used = true;
      const roles = ['controller', 'guard'], states = {}, sockets = {}, pauses = {}, prepared = { controller: false, guard: false }, finished = { controller: false, guard: false };
      const abort = new AbortController(); let stage = 'scope', record, scope, proofHash, claimed = false, localClaim = false, publicationFailure = null, publicationCoordinator = null;
      const failures = new WeakMap(); let step = 'control-scope', activeRole = null, operation = 'operation';
      const refusal = reason => { const e = new Error('WORKER_CONTROL_REGISTRATION_UNVERIFIED'); failures.set(e, reason); return e; };
      const origin = sampleClock(); let last = origin; let wallUntil = origin.wallMs + 15000, monoUntil = BigInt(origin.monotonicUs) + 15000000n;
      function check() {
        const now = sampleClock();
        if (abort.signal.aborted) throw refusal('ABORTED');
        if (now.wallMs < last.wallMs || BigInt(now.monotonicUs) < BigInt(last.monotonicUs)) throw refusal('CLOCK_REGRESSION');
        if (now.wallMs >= wallUntil || BigInt(now.monotonicUs) >= monoUntil) throw refusal('DEADLINE_EXCEEDED');
        last = now;
      }
      async function bounded(fn, limit = 1000, point = 'operation') {
        operation = point; check(); let timer;
        const left = Math.min(limit, wallUntil - Date.now(), Number(monoUntil - process.hrtime.bigint() / 1000n) / 1000);
        try { const result = await Promise.race([Promise.resolve().then(() => { check(); return fn(); }), new Promise((_, reject) => {
          timer = setTimeout(() => { abort.abort(); reject(refusal('STEP_TIMEOUT')); }, Math.max(1, left));
        })]); check(); return result; } finally { clearTimeout(timer); }
      }
      const socketPath = role => path.join(registry.directory, role + '-control.sock');
      async function socket(role) {
        operation = 'socket-stat'; const st = await fs.lstat(socketPath(role));
        operation = 'socket-attributes';
        if (!st.isSocket() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o600 || st.nlink !== 1) fail();
        return { dev: String(st.dev), ino: String(st.ino) };
      }
      async function native(entries) {
        for (const e of entries) {
          activeRole = e.role; step = 'native-inspect';
          const v = await bounded(() => driver.inspect(e.observed));
          if (!same(v.unit, e.observed) || v.processAlive !== true || v.groupEmpty !== false) fail();
          step = 'native-activation';
          const a = await bounded(() => driver.verifyActivation(e.observed, { phase: e.role === 'guard' ? 'standby' : 'running' }));
          if (a.phaseVerified !== true || a.deadline !== registry.context.deadline) fail();
        }
      }
      try {
        step = 'coordinator-claim';
        if (activeRegistries.has(registry) || activeDrivers.has(driver))
          throw Object.assign(new Error('WORKER_CONTROL_REGISTRATION_BUSY'), { code: 'WORKER_CONTROL_REGISTRATION_BUSY' });
        activeRegistries.add(registry); activeDrivers.add(driver); localClaim = true;
        for (const role of roles) {
          activeRole = role; step = 'control-scope';
          states[role] = await bounded(() => inspectNativeControlStart(registry, role, { allowBound: true, nativeProduct: isNativeProductDriver(driver, registry) }));
          const s = states[role];
          if (registrationMode(s.spec) !== policyMode(registrationPolicy) || s.entry.state !== 'bound' ||
              (s.spec.releaseCoordination === require('./worker-registration-policy.cjs').RELEASE_COORDINATION) !== registrationReleaseCoordination ||
              (s.spec.publicationCoordination === PUBLICATION_COORDINATION) !== registrationPublicationCoordination) fail();
          step = 'control-socket'; sockets[role] = await socket(role);
          step = 'control-info'; const info = await bounded(() => readControlInfo(socketPath(role), s.workspace.token));
          if (info.registrationPolicy !== registrationPolicy || info.registrationState !== 'unregistered' ||
              info.admissionClosed !== true || info.readyNotificationSent !== false || info.deploymentReady !== false ||
              !same(info.processIdentity, s.entry.observed.processIdentity) || info.requestHash !== s.requestHash ||
              !same(await socket(role), sockets[role])) fail();
        }
        activeRole = null; step = 'shared-scope';
        if (!same(states.controller.owner, states.guard.owner) || !same(states.controller.status, states.guard.status)) fail();
        activeRole = 'worker'; step = 'worker-scope';
        states.worker = await bounded(() => inspectNativeWorkerStart(registry, { allowBound: true }));
        if (!same(states.worker.owner, states.controller.owner) || !same(states.worker.status, states.controller.status)) fail();
        const status = states.controller.status, ledger = await registry.inspect();
        if (ledger.entries.length !== 3 || ledger.entries.some(e => e.state !== 'bound' || status.generations[e.role] !== e.generationId)) fail();
        await native(ledger.entries);
        const budget = nativeLaunchBudget(states.controller.owner.clockAnchor, registry.context, sampleClock());
        monoUntil = monoUntil < budget.cutoff ? monoUntil : budget.cutoff;
        wallUntil = Math.min(wallUntil, Date.parse(registry.context.deadline));
        // Conservatively debit each original requested grant from dispatch. Do
        // not add startup slack or restart a shorter role's budget at registration.
        for (const role of ['worker', ...roles]) {
          const spec = states[role].spec;
          const wall = role === 'worker' ? spec.dispatchWallMs : spec.dispatch.wallMs;
          const mono = BigInt(role === 'worker' ? spec.dispatchMonotonicUs : spec.dispatch.monotonicUs);
          const span = role === 'worker' ? spec.runtimeMaxUs : role === 'guard' ? spec.startupUs : spec.runtimeUs;
          wallUntil = Math.min(wallUntil, wall + span / 1000);
          const short = mono + BigInt(span); if (short < monoUntil) monoUntil = short;
        }
        activeRole = null; step = 'registration-claim'; check();
        record = { version: policyMode(registrationPolicy).recordVersion, registrationId: crypto.randomUUID(), contextHash: hash(registry.context), entriesHash: hash(ledger.entries),
          launchId: status.launchId, generations: status.generations, until: new Date(Math.floor(wallUntil)).toISOString(), untilMonotonicUs: monoUntil.toString() };
        if (policyMode(registrationPolicy).identityRecheck) {
          record.registrationPolicy = registrationPolicy;
          record.controlRequestHashes = Object.fromEntries(roles.map(role => [role, states[role].requestHash]));
        }
        if (!matchesRequests(record, Object.fromEntries(roles.map(role => [role, states[role].spec])))) fail();
        await publish(registry, 'native-registration-request.json', record); claimed = true;
        stage = 'prepare-controls';
        for (const role of roles) {
          activeRole = role; step = 'prepare-control';
          if (!same(await socket(role), sockets[role])) fail(); prepared[role] = 'unknown';
          const s = states[role], value = await bounded(() => barrierRequest(socketPath(role), s.workspace.token, 'prepare-registration',
            { registrationId: record.registrationId, requestHash: s.requestHash, generationId: s.entry.generationId }), 1000, 'barrier-rpc');
          operation = 'barrier-response';
          if (value.paused !== true || !/^[a-f0-9-]{36}$/.test(value.nonce || '') || value.registrationId !== record.registrationId ||
              value.until !== record.until || value.untilMonotonicUs !== record.untilMonotonicUs) fail();
          pauses[role] = value; prepared[role] = true;
        }
        activeRole = null; step = 'publish-registering'; stage = 'registering';
        if (!same(await registry.read('launch-status.json'), status)) fail();
        const nextStatus = { ...status, phase: 'registering' };
        if (registrationPublicationCoordination) {
          const publicationStages = ['capability', 'scope', 'prepare-controller', 'prepare-guard', 'before-publish', 'publish', 'after-publish', 'finish-controller', 'finish-guard', 'final-scope'];
          publicationCoordinator = require('./worker-registration-publication.cjs').createPublicationCoordinator({
            registry, record, states, pauses, sockets, barrierRequest });
          try {
            await bounded(() => require('./worker-registration-publication.cjs').runPublicationBarrier(
              publicationCoordinator, registry, 'state-registering', {
                mutate: () => publish(registry, 'launch-status.json', nextStatus, true),
                readExpected: () => registry.read('launch-status.json'),
                validate: async () => {
                  check();
                  const curStatus = await registry.read('launch-status.json');
                  if (!curStatus || curStatus.launchId !== status.launchId || !['starting', 'registering'].includes(curStatus.phase)) fail();
                }
              }), 6000);
          } catch (error) {
            publicationFailure = publicationStages.includes(error?.publicationStage) ? error.publicationStage : 'scope';
            throw error;
          }
        } else {
          await bounded(() => publish(registry, 'launch-status.json', nextStatus, true));
        }
        const releaseCoordinator = registrationReleaseCoordination ? require('./worker-registration-release.cjs').createReleaseCoordinator({
          registry, record, states, pauses, sockets, barrierRequest }) : null;
        scope = await bounded(() => createBootstrapScope({ registry, generations: status.generations, launchId: status.launchId,
          registrationId: record.registrationId, releaseCoordinator, publicationCoordinator }));
        step = 'bootstrap-prepare'; stage = 'registration';
        const receipt = await bounded(() => prepare({ permit: scope.permit, generations: status.generations, signal: abort.signal }), 15000);
        check(); step = 'bootstrap-complete'; await bounded(() => scope.complete(receipt));
        step = 'bootstrap-verify'; await bounded(() => scope.verify());
        operation = 'proof-read'; const proof = await registry.read('bootstrap-complete.json'); proofHash = hash(proof);
        stage = 'finish-controls';
        for (const role of roles) {
          activeRole = role; step = 'finish-control';
          if (!same(await socket(role), sockets[role])) fail(); finished[role] = 'unknown';
          const value = await bounded(() => barrierRequest(socketPath(role), states[role].workspace.token, 'finish-registration',
            { nonce: pauses[role].nonce, proofHash }), 1000, 'barrier-rpc');
          operation = 'barrier-response';
          if (value.registered !== true || value.proofHash !== proofHash || value.admissionClosed !== true ||
              value.readyNotificationSent !== false || value.deploymentReady !== false) fail();
          finished[role] = true;
        }
        stage = 'verification'; await native(ledger.entries);
        activeRole = null; step = 'final-proof'; await bounded(() => scope.verify());
        if (!same(await registry.read('launch-status.json'), { ...status, phase: 'registering' }) ||
            !same((await registry.inspect()).entries, ledger.entries) || await registry.read('lease.json')) fail();
        step = 'publish-commit'; await bounded(() => publish(registry, 'native-registration-commit.json', commitRecord(record, proofHash, finished)));
        for (const role of roles) {
          activeRole = role; step = 'registered-info';
          const info = await bounded(() => readControlInfo(socketPath(role), states[role].workspace.token));
          if (info.registrationPolicy !== registrationPolicy || info.registrationState !== 'registered' || info.admissionClosed !== true || info.readyNotificationSent !== false ||
              info.deploymentReady !== false || !same(info.processIdentity, states[role].entry.observed.processIdentity) ||
              info.requestHash !== states[role].requestHash || !same(await socket(role), sockets[role])) fail();
        }
        const result = { version: 1, status: 'verified', registrationId: record.registrationId, proofHash, prepared, finished,
          registrationVerified: true, readyNotificationSent: false, controllerAdmitted: false, deploymentReady: false };
        activeRole = null; step = 'publish-result'; await bounded(() => publish(registry, 'native-registration-result.json', result)); return Object.freeze(result);
      } catch (error) {
        abort.abort(); scope?.revoke();
        const result = { version: 1, status: 'unverified', ...(record ? { registrationId: record.registrationId } : {}), prepared, finished,
          failureStage: stage, diagnostic: { step, role: activeRole, operation, reason: failures.get(error) || 'VERIFICATION_OR_OPERATION_REJECTED',
            ...registrationFailureDiagnostic(error), ...(scope?.releaseFailure ? { releaseStage: scope.releaseFailure } : {}),
            ...(scope?.publicationFailure || publicationFailure ? { publicationStage: scope?.publicationFailure || publicationFailure } : {}),
            elapsedMs: Math.max(0, Math.floor(Number(process.hrtime.bigint() / 1000n - BigInt(origin.monotonicUs)) / 1000)) }, registrationVerified: false, readyNotificationSent: false, controllerAdmitted: false, deploymentReady: false };
        if (claimed) await publish(registry, 'native-registration-result.json', result).catch(() => {});
        return Object.freeze(result);
      } finally {
        if (localClaim) { activeRegistries.delete(registry); activeDrivers.delete(driver); }
      }
    }
  });
}
module.exports = { createControlRegistration };
