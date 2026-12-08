'use strict';
const { SUBMIT_MS, EVIDENCE_MS, ENTRY_OBSERVATION_MS, STARTUP_MS, REGISTRATION_RESERVE_MS, BIND_MS, SOCKET_MS, claimWindowMs } = require('./worker-startup-budget.cjs');
const { workspaceWorkerAllowed } = require('./public.cjs');
// Explicit local composition through registration only. No CLI, native executor,
// READY, admission or implicit cleanup of uncertain submissions.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry, createInstanceManager, ROLES } = require('./worker-instances.cjs');
const { isSystemdInstanceDriver } = require('./worker-systemd.cjs');
const { loadPrototype, processIdentity } = require('./worker-prototype.cjs');
const { authorizationFingerprint } = require('./worker-guard.cjs');
const { sampleClock, createActivationAnchor } = require('./worker-activation.cjs');
const { stagedUnitProperties } = require('./worker-systemd-policy.cjs');
const { createNativeWorkerSubmitter, nativeLaunchBudget } = require('./worker-submission.cjs');
const { createNativeControlSubmitter, BINDING_POLICY } = require('./worker-native-control.cjs');
const { createNativeWorkerReadiness } = require('./worker-readiness.cjs');
const { createControlPairBinding } = require('./worker-control-pair.cjs');
const { createControlRegistration } = require('./worker-control-registration.cjs');
const { createInstanceProtocol } = require('./worker-instance-events.cjs');
const { attachNativeBootstrapBackend } = require('./worker-mcp.cjs');
const { registrationResultDiagnostic } = require('./worker-control-diagnostics.cjs');
const { policyMode, LIR1_REGISTRATION_POLICY } = require('./worker-registration-policy.cjs');
const fail = () => { throw new Error('WORKER_NATIVE_STARTUP_UNVERIFIED'); };
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function once(registry, name, value) {
  await registry.check(); const file = path.join(registry.directory, name), temp = file + '.' + crypto.randomUUID(); let h;
  try {
    // Exclusive claim survives failure; no observer receives partial JSON.
    await fs.mkdir(file + '.claim', { mode: 0o700 });
    try { await fs.lstat(file); fail(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    h = await fs.open(temp, 'wx', 0o600); await h.writeFile(JSON.stringify(value)); await h.sync(); await h.close(); h = null;
    await fs.rename(temp, file);
    const dir = await fs.open(registry.directory, 'r'); try { await dir.sync(); } finally { await dir.close(); }
  } finally { await h?.close(); await fs.unlink(temp).catch(e => { if (e.code !== 'ENOENT') throw e; }); }
}
// Select coordination only for this composition's v5 default. Explicit old
// policies and the independent submitter/coordinator factories keep their defaults.
function createNativeStartup({ registry, driver, command, registrationPolicy = LIR1_REGISTRATION_POLICY, registrationReleaseCoordination = registrationPolicy === LIR1_REGISTRATION_POLICY, registrationPublicationCoordination = false, nativeProduct,
  startupAbort = false, onAbortPermit = null, abortClock = sampleClock } = {}) {
  if (!isInstanceRegistry(registry) || !isSystemdInstanceDriver(driver) || typeof command !== 'function' || !policyMode(registrationPolicy) || typeof registrationReleaseCoordination !== 'boolean' || registrationReleaseCoordination && registrationPolicy !== LIR1_REGISTRATION_POLICY ||
      typeof registrationPublicationCoordination !== 'boolean' || registrationPublicationCoordination && (!registrationReleaseCoordination || registrationPolicy !== LIR1_REGISTRATION_POLICY) ||
      typeof startupAbort !== 'boolean' || startupAbort && (typeof onAbortPermit !== 'function' || typeof abortClock !== 'function'))
    throw new Error('WORKER_NATIVE_STARTUP_OPTIONS_INVALID');
  if (nativeProduct && (registrationPolicy !== LIR1_REGISTRATION_POLICY || typeof nativeProduct.transportDirectory !== 'string' || typeof nativeProduct.secret !== 'string')) fail();
  let used = false;
  return Object.freeze({ deploymentReady: false,
    async start() {
      if (used) throw new Error('WORKER_NATIVE_STARTUP_ALREADY_USED'); used = true;
      let stage = 'preflight', owner, status, registrationFailure, submissionFailure, claimed = false, abortPermit = null;
      const origin = sampleClock(), context = registry.context, abort = new AbortController(); let last = origin;
      const untilWall = Math.min(origin.wallMs + STARTUP_MS, Date.parse(context.deadline));
      const untilMono = BigInt(origin.monotonicUs) + BigInt(Math.max(0, untilWall - origin.wallMs)) * 1000n;
      // Keep the original long-session registration reserve. Short sessions
      // remain bounded by their own authorization, as in the existing policy.
      const registrationReserveMs = untilWall < Date.parse(context.deadline) ? REGISTRATION_RESERVE_MS : 0;
      const phaseCutoff = untilMono - BigInt(registrationReserveMs) * 1000n;
      const phaseWall = untilWall - registrationReserveMs;
      const attempted = [], queued = {}, bound = Object.fromEntries(ROLES.map(role => [role, false])), entries = {};
      async function check() {
        const now = sampleClock();
        if (abort.signal.aborted || now.wallMs < last.wallMs || BigInt(now.monotonicUs) < BigInt(last.monotonicUs) ||
            now.wallMs >= untilWall || BigInt(now.monotonicUs) >= untilMono) fail();
        last = now; await registry.check();
        const config = await loadPrototype(path.join(registry.directory, 'prototype.json'));
        if (!workspaceWorkerAllowed(config.workspace) || config.workspace.id !== context.workspace.id ||
            config.workspace.root !== context.workspace.root || config.deadline !== Date.parse(context.deadline) ||
            authorizationFingerprint(config.workspace, config.deadline) !== context.authorizationHash) fail();
        if (owner && !same(await registry.read('launch-owner.json'), owner)) fail();
        if (status && !same(await registry.read('launch-status.json'), status)) fail();
        const root = context.workspace, st = await fs.lstat(root.root);
        if (!st.isDirectory() || st.isSymbolicLink() || await fs.realpath(root.root) !== root.root || String(st.dev) !== root.dev || String(st.ino) !== root.ino) fail();
      }
      async function bounded(fn, ms, submission = false) {
        await check();
        const started = process.hrtime.bigint() / 1000n;
        const remaining = Math.floor(Math.min(ms, phaseWall - Date.now(), Number(phaseCutoff - started) / 1000));
        if (remaining <= 0) fail();
        const stageDeadline = started + BigInt(remaining) * 1000n;
        let timer, acknowledgedHash;
        let rejectTimeout;
        const timeout = new Promise((_, reject) => { rejectTimeout = reject; });
        const expire = () => {
          abort.abort();
          rejectTimeout(new Error('TIMEOUT'));
        };
        const acknowledge = requestHash => {
          const now = process.hrtime.bigint() / 1000n;
          if (acknowledgedHash || abort.signal.aborted || now >= stageDeadline || Date.now() >= phaseWall) fail();
          const reconciliationMs = Math.floor(Math.min(phaseWall - Date.now(), Number(phaseCutoff - now) / 1000));
          if (reconciliationMs <= 0) fail();
          // The dispatch timer gates receipt of a valid CLI ACK. Scope checks and
          // durable evidence still have to finish inside the original phase.
          acknowledgedHash = requestHash;
          clearTimeout(timer);
          timer = setTimeout(expire, reconciliationMs);
        };
        try {
          timer = setTimeout(expire, remaining);
          const value = await Promise.race([Promise.resolve().then(() => fn(submission ? acknowledge : undefined)), timeout]);
          await check();
          const cutoff = acknowledgedHash ? phaseCutoff : stageDeadline;
          if (abort.signal.aborted || Date.now() >= phaseWall || process.hrtime.bigint() / 1000n >= cutoff ||
              submission && (!acknowledgedHash || value.requestHash !== acknowledgedHash)) fail();
          return value;
        } finally { clearTimeout(timer); }
      }
      async function entered(role) {
        // A queued manager job is not a running identity. Wait only for private
        // evidence; never submit another command to retry startup.
        const request = await registry.read('native-' + role + '-request.json');
        const claimDeadline = role === 'worker' ? BigInt(request.entryUntilMonotonicUs) : BigInt(request.dispatch.monotonicUs) +
          BigInt(claimWindowMs(nativeLaunchBudget(owner.clockAnchor, context, request.dispatch).remainingMs)) * 1000n;
        const cutoff = claimDeadline + BigInt(EVIDENCE_MS) * 1000n;
        const requestHash = hash(request);
        while (true) {
          await check();
          const evidence = await registry.read('native-' + role + '-entered.json');
          if (evidence && evidence.version === 1 && evidence.requestHash === requestHash &&
              process.hrtime.bigint() / 1000n < cutoff) return;
          if (process.hrtime.bigint() / 1000n >= cutoff) fail();
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      }
      async function socketReady(role) {
        let socketIdentity;
        while (true) {
          await check();
          try {
            const s = await fs.lstat(path.join(registry.directory, role === 'worker' ? 'worker.sock' : role + '-control.sock'));
            if (!s.isSocket() || s.uid !== process.getuid() || s.nlink !== 1) fail();
            const identity = { dev: String(s.dev), ino: String(s.ino) };
            if (socketIdentity && !same(identity, socketIdentity)) fail(); socketIdentity = identity;
            // listen() precedes chmod(600); that transient inode is not ready.
            if ((s.mode & 0o777) === 0o600) return;
          } catch (e) { if (e.code !== 'ENOENT') throw e; }
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      }
      try {
        await check(); const ledger = await registry.inspect();
        if (ledger.entries.length || ledger.execution || await registry.read('lease.json') || await registry.read('launch-owner.json') || await registry.read('launch-status.json') ||
            Date.parse(context.deadline) - origin.wallMs < 3000 || Date.parse(context.deadline) - origin.wallMs > 1800000) fail();
        const self = await processIdentity();
        owner = { version: 2, mode: 'staged-guard', launchId: crypto.randomUUID(), context,
          owner: { pid: self.pid, bootId: self.bootId, startTime: self.startTime }, clockAnchor: createActivationAnchor(context, origin) };
        stage = 'owner'; await once(registry, 'launch-owner.json', owner); claimed = true;
        stage = 'allocation';
        for (const role of ROLES) entries[role] = await registry.allocate(role);
        const generations = Object.fromEntries(ROLES.map(role => [role, entries[role].generationId]));
        status = { version: 2, mode: 'staged-guard', launchId: owner.launchId, phase: 'starting', generations };
        await once(registry, 'launch-status.json', status);
        if (startupAbort) {
          const authority = require('./worker-native-startup-abort.cjs');
          abortPermit = authority.issueStartupAbort({ registry, owner, status, untilWall, untilMono, clock: abortClock });
          onAbortPermit(abortPermit);
        }
        const nativeProductPermit = nativeProduct ? await require('./worker-native-product-scope.cjs').issueNativeProduct(registry, nativeProduct.transportDirectory, nativeProduct.secret) : undefined;
        for (const role of ['worker', 'controller', 'guard']) {
          stage = 'submit-' + role; await check();
          const remainingMs = Math.floor(Date.parse(context.deadline) - Date.now());
          const plan = { role, context, launchId: owner.launchId, generationId: entries[role].generationId,
            unit: entries[role].unit, admissionClosed: true, properties: stagedUnitProperties({ role, remainingMs }) };
          await once(registry, 'native-start-' + role + '-attempt.json', { version: 1, launchId: owner.launchId,
            generationId: plan.generationId, role, planHash: hash(plan), identityVerified: false });
          attempted.push(role); queued[role] = 'unknown';
          const submitter = role === 'worker' ? createNativeWorkerSubmitter({ registry, command }) :
            createNativeControlSubmitter({ registry, role, command, bindingPolicy: BINDING_POLICY, registrationPolicy, registrationReleaseCoordination, registrationPublicationCoordination, nativeProductPermit });
          const result = await bounded(acknowledge => {
            const now = sampleClock();
            const fromWall = BigInt(now.monotonicUs) + BigInt(phaseWall - now.wallMs) * 1000n;
            return submitter.submit(plan, { signal: abort.signal, acknowledge, onFailure: reason => { submissionFailure = reason; }, phaseCutoff: fromWall < phaseCutoff ? fromWall : phaseCutoff });
          }, SUBMIT_MS, true);
          if (result.status !== 'queued' || result.identityVerified !== false || result.readinessVerified !== false || result.deploymentReady !== false) fail();
          queued[role] = true;
          if (abortPermit) require('./worker-native-startup-abort.cjs').registerStartupAbortTarget(abortPermit, role, entries[role]);
          stage = 'entry-' + role; await bounded(() => entered(role), ENTRY_OBSERVATION_MS);
          stage = 'socket-' + role; await bounded(() => socketReady(role), SOCKET_MS);
          if (role === 'worker') {
            stage = 'worker-readiness'; bound.worker = 'unknown';
            const ready = await bounded(() => createNativeWorkerReadiness({ registry, driver }).probe(), BIND_MS);
            if (ready.status !== 'verified' || ready.workerReadinessVerified !== true) fail(); bound.worker = true;
          }
        }
        stage = 'pair-binding'; bound.controller = bound.guard = 'unknown';
        const pair = await bounded(() => createControlPairBinding({ registry, driver }).bind(), BIND_MS);
        Object.assign(bound, pair.bound);
        if (pair.status !== 'verified' || pair.controlsBoundVerified !== true) fail();
        stage = 'registration';
        // The registration helper owns its <=15s window. Do not start one that
        // could outlive this composition's shorter process-relative budget.
        if (registrationReserveMs && (untilWall - Date.now() < registrationReserveMs ||
            untilMono - process.hrtime.bigint() / 1000n < BigInt(registrationReserveMs) * 1000n)) fail();
        const registration = createControlRegistration({ registry, driver, registrationPolicy, registrationReleaseCoordination, registrationPublicationCoordination, prepare: async ({ permit, generations: ids }) => {
          // Status transition belongs only to the existing RG1 helper.
          const backend = await attachNativeBootstrapBackend(registry);
          const manager = createInstanceManager({ registry, driver });
          const protocol = await createInstanceProtocol({ registry, manager, generations: ids, stateDirectory: registry.directory });
          return protocol.prepareBeforeAdmission(backend, permit);
        } });
        // RG1 has its own exact phase/clock checks. The immutable starting
        // snapshot must not be checked against its authorized registering state.
        const result = await registration.register();
        if (result.status !== 'verified' || result.registrationVerified !== true) { registrationFailure = registrationResultDiagnostic(result); fail(); }
        status = { ...status, phase: 'registering' }; await check();
        const outcome = { version: 1, status: 'verified', snapshotOnly: true, observedAt: new Date().toISOString(), deadline: context.deadline, launchId: owner.launchId, attempted, queueAcknowledged: queued, bound,
          startupRegisteredVerified: true, registrationId: result.registrationId, readyNotificationSent: false,
          controllerAdmitted: false, cleanupVerified: false, deploymentReady: false };
        await once(registry, 'native-startup-result.json', outcome); return Object.freeze(outcome);
      } catch (error) {
        abort.abort();
        let abortResult = null;
        if (abortPermit) {
          const authority = require('./worker-native-startup-abort.cjs');
          for (const role of attempted) if (queued[role] !== true)
            authority.noteStartupAbortUnacknowledged(abortPermit, role, entries[role]?.unit || '');
          abortResult = await authority.executeStartupAbort({ registry, driver, permit: abortPermit, reason: 'startup-failed' }).catch(() => null);
        }
        const outcome = { version: 1, status: 'unverified', ...(owner ? { launchId: owner.launchId } : {}), attempted, queueAcknowledged: queued, bound,
          failureStage: stage, failureCode: /^WORKER_[A-Z_]+$/.test(error.code || error.message) ? error.code || error.message : 'UNVERIFIED', ...(registrationFailure ? { registrationFailure } : {}), ...(submissionFailure ? { submissionFailure } : {}), startupRegisteredVerified: false, readyNotificationSent: false, controllerAdmitted: false,
          cleanupVerified: false, deploymentReady: false, ...(abortResult ? { startupAbort: { cleanupVerified: abortResult.cleanupVerified, evidencePersisted: abortResult.evidencePersisted, unverifiedTargets: abortResult.unverifiedTargets, frozen: abortResult.frozen } } : {}) };
        if (claimed) await once(registry, 'native-startup-result.json', outcome).catch(() => {});
        return Object.freeze(outcome);
      }
    }
  });
}
module.exports = { createNativeStartup };
