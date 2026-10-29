'use strict';
// Read-only review after native registration. No event, lease, READY or action transport.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry, ROLES } = require('./worker-instances.cjs');
const { isSystemdInstanceDriver } = require('./worker-systemd.cjs');
const { nativeLaunchBudget } = require('./worker-submission.cjs');
const { sampleClock } = require('./worker-activation.cjs');
const { loadPrototype, processIdentity, WorkerClient, MARKER } = require('./worker-prototype.cjs');
const { authorizationFingerprint } = require('./worker-guard.cjs');
const { parseInstanceBinding, openInstanceGuardStore } = require('./worker-lifecycle.cjs');
const { readControlInfo } = require('./worker-control-observation.cjs');
const { REGISTRATION_POLICY, BINDING_POLICY, controlBindingHash } = require('./worker-native-control.cjs');
const { registrationMode, matchesRequests, matchesIssued, commitRecord } = require('./worker-registration-policy.cjs');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const key = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
const fail = () => { throw new Error('WORKER_EVENT_READINESS_UNVERIFIED'); };
const flags = { snapshotOnly: true, eventChannelImplemented: false, eventExecutionAllowed: false, readyNotificationAllowed: false,
  controllerAdmissionAllowed: false, normalLeaseBeforeAdmissionAllowed: false, deploymentReady: false };
function createEventReadinessReview({ registry, driver } = {}) {
  if (!isInstanceRegistry(registry) || !isSystemdInstanceDriver(driver)) throw new Error('WORKER_EVENT_READINESS_OPTIONS_INVALID');
  let busy = false;
  return Object.freeze({ deploymentReady: false,
    async inspect() {
      if (busy) throw new Error('WORKER_EVENT_READINESS_BUSY'); busy = true;
      const start = sampleClock(); let last = start, initial, stage = 'scope';
      function clock() {
        const now = sampleClock();
        if (now.wallMs < last.wallMs || BigInt(now.monotonicUs) < BigInt(last.monotonicUs) ||
            BigInt(now.monotonicUs) >= BigInt(start.monotonicUs) + 5000000n) fail();
        if (initial) nativeLaunchBudget(initial.owner.clockAnchor, registry.context, now);
        last = now;
      }
      async function bounded(fn) {
        clock(); let timer;
        try { const v = await Promise.race([Promise.resolve().then(fn), new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('TIMEOUT')), Math.max(1, Math.min(1000, Number(BigInt(start.monotonicUs) + 5000000n - process.hrtime.bigint() / 1000n) / 1000)));
        })]); clock(); return v; } finally { clearTimeout(timer); }
      }
      async function scope() {
        await registry.check();
        const owner = await registry.read('launch-owner.json'), status = await registry.read('launch-status.json'), ledger = await registry.inspect();
        const config = await loadPrototype(path.join(registry.directory, 'prototype.json')), self = key(await processIdentity());
        const root = registry.context.workspace, st = await fs.lstat(root.root);
        if (owner?.version !== 2 || owner.mode !== 'staged-guard' || !same(owner.context, registry.context) || !same(owner.owner, self) ||
            status?.phase !== 'registering' || status.version !== 2 || status.mode !== owner.mode || status.launchId !== owner.launchId ||
            !status.generations || Object.keys(status.generations).sort().join(',') !== 'controller,guard,worker' ||
            ledger.entries.length !== 3 || ledger.entries.some(e => e.state !== 'bound' || status.generations[e.role] !== e.generationId || e.observed.processIdentity.pid === self.pid) ||
            ledger.execution?.state !== 'complete' || await registry.read('lease.json') !== null ||
            !st.isDirectory() || st.isSymbolicLink() || await fs.realpath(root.root) !== root.root || String(st.dev) !== root.dev || String(st.ino) !== root.ino ||
            !config.workspace.enabled || !config.workspace.commands || config.workspace.id !== root.id || config.workspace.root !== root.root ||
            config.deadline !== Date.parse(registry.context.deadline) || authorizationFingerprint(config.workspace, config.deadline) !== registry.context.authorizationHash) fail();
        nativeLaunchBudget(owner.clockAnchor, registry.context, sampleClock());
        const binding = parseInstanceBinding({ version: 2, ...Object.fromEntries(ledger.entries.map(e => [e.role, e.observed])), generations: status.generations,
          workspace: root, workerRuntimeInstanceId: registry.context.workerRuntimeInstanceId, deadline: registry.context.deadline });
        const proof = await registry.read('bootstrap-complete.json'), issued = await registry.read('bootstrap-issued.json');
        const record = await registry.read('native-registration-request.json'), commit = await registry.read('native-registration-commit.json');
        if (!proof || !issued || !record || !matchesIssued(issued, record) ||
            !matchesRequests(record, { controller: await registry.read('native-controller-request.json'), guard: await registry.read('native-guard-request.json') }) || proof.registered !== true || proof.bindingHash !== hash(binding) || proof.contextHash !== hash(registry.context) ||
            !same({ ...issued, registered: true, bindingHash: proof.bindingHash, registrationHash: proof.registrationHash }, proof) ||
            !same(proof.generations, status.generations) || proof.launchId !== owner.launchId || proof.registrationId !== record.registrationId || record.contextHash !== hash(registry.context) || record.entriesHash !== hash(ledger.entries) ||
            record.launchId !== owner.launchId || !same(record.generations, status.generations) ||
            !same(commit, commitRecord(record, hash(proof)))) fail();
        const store = await openInstanceGuardStore(registry.directory, binding), lifecycle = await store.readLifecycle();
        const registration = await store.read('guard-registration.json');
        if (hash(registration) !== proof.registrationHash || registration?.bindingHash !== hash(binding) || registration.authorizationHash !== registry.context.authorizationHash ||
            ['stop', 'permit', 'consumed', 'receipt'].some(k => lifecycle.records[k])) fail();
        for (const file of ['guard-event.json', 'guard-claim.json', 'guard-result.json', 'guard-finish.json']) if (await store.read(file)) fail();
        return { owner, status, ledger, binding, proof, issued, record, commit, registration, workspace: config.workspace };
      }
      async function socket(role) {
        const file = path.join(registry.directory, role === 'worker' ? 'worker.sock' : role + '-control.sock'), st = await fs.lstat(file);
        if (!st.isSocket() || st.uid !== process.getuid() || st.nlink !== 1 || (st.mode & 0o777) !== 0o600) fail();
        return { file, dev: String(st.dev), ino: String(st.ino) };
      }
      try {
        initial = await bounded(scope); stage = 'native-and-rpc';
        for (const role of ROLES) {
          const entry = initial.ledger.entries.find(e => e.role === role), expected = entry.observed;
          const live = await bounded(() => driver.inspect(expected));
          if (!same(live.unit, expected) || live.processAlive !== true || live.groupEmpty !== false) fail();
          const activation = await bounded(() => driver.verifyActivation(expected, { phase: role === 'guard' ? 'standby' : 'running' }));
          if (activation.phaseVerified !== true || activation.role !== role || activation.deadline !== registry.context.deadline) fail();
          const sock = await socket(role), spec = await registry.read('native-' + role + '-request.json');
          const entered = await registry.read('native-' + role + '-entered.json'), outcome = await registry.read('native-' + role + '-outcome.json');
          if (!spec || !same(spec.owner, initial.owner) || !same(spec.context, registry.context) || spec.launchId !== initial.owner.launchId ||
              spec.generationId !== entry.generationId || spec.unit !== entry.unit || entered?.requestHash !== hash(spec) ||
              !same(entered.processIdentity, expected.processIdentity) || outcome?.status !== 'queued' || outcome.requestHash !== hash(spec)) fail();
          if (role === 'worker') {
            if (spec.version !== 1 || spec.kind !== 'native-worker-start-v1') fail();
            if (!same(initial.registration.socket, { dev: sock.dev, ino: sock.ino })) fail();
            const info = await bounded(() => new WorkerClient(sock.file, initial.workspace.token, { requestTimeoutMs: 1000 }).call('info'));
            if (info.prototype !== MARKER || info.runtimeInstanceId !== registry.context.workerRuntimeInstanceId || info.workspaceId !== registry.context.workspace.id ||
                info.root !== registry.context.workspace.root || info.deadline !== registry.context.deadline || info.commandMode !== 'sandbox' ||
                info.automaticReplay !== false || !same(key(info.processIdentity), expected.processIdentity)) fail();
          } else {
            const info = await bounded(() => readControlInfo(sock.file, initial.workspace.token));
            if (!registrationMode(spec) || info.version !== 1 || info.bindingPolicy !== BINDING_POLICY ||
                info.bindingIdentityHash !== controlBindingHash(expected) || info.role !== role || info.generationId !== entry.generationId || info.launchId !== initial.owner.launchId ||
                info.requestHash !== hash(spec) || info.registrationPolicy !== spec.registrationPolicy || info.registrationState !== 'registered' ||
                info.bindingState !== 'bound' || !same(info.processIdentity, expected.processIdentity) ||
                info.workerRuntimeInstanceId !== registry.context.workerRuntimeInstanceId || info.deadline !== registry.context.deadline ||
                info.admissionClosed !== true || info.readyNotificationSent !== false || info.deploymentReady !== false) fail();
          }
          if (!same(sock, await socket(role))) fail();
        }
        stage = 'final-check'; if (!same(initial, await bounded(scope))) fail(); clock();
        return Object.freeze({ version: 1, status: 'verified', ...flags, registeredSnapshotVerified: true, phase: 'registering',
          launchId: initial.owner.launchId, bindingHash: initial.proof.bindingHash, registrationId: initial.proof.registrationId,
          deadline: registry.context.deadline, observedAt: new Date().toISOString(),
          blockers: ['REGISTERING_IS_NOT_ADMISSION', 'NATIVE_GUARD_HAS_NO_EVENT_CONSUMER', 'ORIGINAL_OWNER_TRANSPORT_NOT_ATTACHED', 'READY_AND_TERMINAL_CLEANUP_NOT_ACCEPTED'] });
      } catch {
        return Object.freeze({ version: 1, status: 'unverified', ...flags, registeredSnapshotVerified: false, failureStage: stage });
      } finally { busy = false; }
    }
  });
}
module.exports = { createEventReadinessReview };
