'use strict';
// Executable design-review evidence and controlled counterexamples for registration
// publication coordination (M-P2-NATIVE-STABILITY-01 / NS3). Not a protocol implementation.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { installReleaseWire } = require('./fixtures/worker-release-wire.cjs');
const { observeRegistrationPublications } = require('./fixtures/worker-registration-publications.cjs');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { processIdentity, loadPrototype, MARKER } = require('../src/worker-prototype.cjs');
const { authorizationFingerprint } = require('../src/worker-guard.cjs');
const { createActivationAnchor, sampleClock } = require('../src/worker-activation.cjs');
const { createPausedReadBudget, createPausedStateReader } = require('../src/worker-registration-state.cjs');
const { createPausedLedgerReader } = require('../src/worker-registration-ledger.cjs');
const { createRegistrationGate } = require('../src/worker-registration-gate.cjs');
const registrationPolicy = require('../src/worker-registration-policy.cjs');

const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function setupReviewRegistry(t) {
  const base = await mkTempDir('.lb-ri-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'p');
  const directory = path.join(base, 's');
  await fs.mkdir(root, { mode: 0o700 });
  await fs.mkdir(directory, { mode: 0o700 });
  const st = await fs.stat(root);
  const self = await processIdentity();
  const deadlineMs = Date.now() + 30000;
  const deadline = new Date(deadlineMs).toISOString();
  const workspaceInput = { id: 'publication-review', root, name: 'publication review',
    token: crypto.randomBytes(32).toString('hex'), enabled: true, commands: true, write: true, shell: false, desktop: false };
  const protoPath = path.join(directory, 'prototype.json');
  await fs.writeFile(protoPath,
    JSON.stringify({ version: 2, prototype: { mode: MARKER, deadline }, workspaces: [workspaceInput] }), { mode: 0o600 });
  const { workspace } = await loadPrototype(protoPath);
  const context = { bootId: self.bootId, workerRuntimeInstanceId: crypto.randomUUID(),
    workspace: { id: workspace.id, root, dev: String(st.dev), ino: String(st.ino) },
    deadline, authorizationHash: authorizationFingerprint(workspace, deadlineMs) };
  const registry = await openInstanceRegistry({ directory, context });
  return { base, root, directory, registry, context, workspace, deadline, deadlineMs, self };
}

test('publication review: existing release coordination does not protect earlier launch-status or ledger renames', async t => {
  const f = await startupFixture(t);
  const stopObserving = observeRegistrationPublications(f);
  t.after(stopObserving);
  let releasePrepared = false;
  installReleaseWire(f, {
    transform: row => {
      if (row.action === 'prepare-registration-release' && !releasePrepared) {
        releasePrepared = true;
        f.record('release-rpc-prepare', row.role);
      }
      return row.input;
    }
  });

  const result = await f.startup({ registrationReleaseCoordination: true }).start();
  assert.equal(result.status, 'verified', JSON.stringify({ result, trace: f.trace }));
  assert.equal(result.controllerAdmitted, false);
  assert.equal(result.readyNotificationSent, false);
  assert.equal(result.deploymentReady, false);
  assert.equal(f.traceDropped(), 0);

  const firstReleasePrepare = f.trace.find(r => r.kind === 'release-rpc-prepare');
  assert.ok(firstReleasePrepare, JSON.stringify(f.trace));

  const publications = f.trace.filter(r => r.kind === 'registration-publication');
  const stateRename = publications.find(r => r.detail.file === 'state' && r.detail.phase === 'rename-finished');
  const ledgerRenames = publications.filter(r => r.detail.file === 'ledger' && r.detail.phase === 'rename-finished');
  const leaseUnlink = publications.find(r => r.detail.file === 'lease' && r.detail.phase === 'unlink-start');

  assert.ok(stateRename, JSON.stringify(publications));
  assert.equal(ledgerRenames.length, 2, JSON.stringify(publications));
  assert.ok(leaseUnlink, JSON.stringify(publications));

  // All 3 unprotected in-place renames complete BEFORE prepare-registration-release runs.
  assert.ok(stateRename.sequence < firstReleasePrepare.sequence);
  assert.ok(ledgerRenames.every(r => r.sequence < firstReleasePrepare.sequence));
  assert.ok(leaseUnlink.sequence > firstReleasePrepare.sequence);
});

test('publication review: launch-status.json replacement rejects under v3 IDENTITY and all-policy unlinked-inode LINKS', async t => {
  const { directory, registry, deadlineMs } = await setupReviewRegistry(t);
  const stateFile = path.join(directory, 'launch-status.json');
  const status = { version: 2, mode: 'staged-guard', launchId: crypto.randomUUID(), phase: 'starting',
    generations: Object.fromEntries(['worker', 'controller', 'guard'].map(r => [r, crypto.randomUUID()])) };
  await fs.writeFile(stateFile, JSON.stringify(status), { mode: 0o600 });
  const validate = async () => {
    if (Date.now() >= deadlineMs) throw new Error('EXPIRED');
    await registry.check();
  };

  // Case (a): v3 (identityRecheck=false) rejects real rename at NAMED/IDENTITY.
  {
    const budget = createPausedReadBudget(registry);
    const reader = createPausedStateReader({ registry, budget, status, validate, identityRecheck: false });
    const originalOpen = fs.open;
    let stats = 0, replaced = false;
    const installedOpen = fs.open = async function(name, ...args) {
      const h = await Reflect.apply(originalOpen, this, [name, ...args]);
      if (name !== stateFile || replaced) return h;
      const stat = h.stat.bind(h);
      h.stat = async (...sArgs) => {
        const snapshot = await stat(...sArgs);
        stats++;
        if (!replaced && stats === 2) {
          replaced = true;
          await fs.writeFile(stateFile + '.pub', JSON.stringify({ ...status, phase: 'registering' }), { mode: 0o600 });
          await fs.rename(stateFile + '.pub', stateFile);
        }
        return snapshot;
      };
      return h;
    };
    try {
      await assert.rejects(reader.read(), error => {
        assert.equal(error.code, 'WORKER_PAUSED_STATE_FILE_INVALID');
        assert.deepEqual(error.stateFile, { point: 'NAMED', check: 'IDENTITY' });
        return true;
      });
      assert.equal(replaced, true);
    } finally {
      if (fs.open === installedOpen) fs.open = originalOpen;
    }
  }

  // Case (b): v5 (identityRecheck=true) rejects real unlinked-inode (nlink=0) at NAMED/LINKS without reopen.
  await fs.writeFile(stateFile, JSON.stringify(status), { mode: 0o600 });
  {
    const probe = path.join(directory, 'unlinked-probe.json');
    await fs.writeFile(probe, '{}', { mode: 0o600 });
    const probeFd = await fs.open(probe, 'r');
    await fs.unlink(probe);
    const realUnlinkedStat = await probeFd.stat();
    await probeFd.close();
    assert.equal(realUnlinkedStat.nlink, 0);

    const budget = createPausedReadBudget(registry);
    const reader = createPausedStateReader({ registry, budget, status, validate, identityRecheck: true });
    const originalOpen = fs.open;
    const originalLstat = fs.lstat;
    let stats = 0, replaced = false, lstatHooked = false;
    const installedOpen = fs.open = async function(name, ...args) {
      const h = await Reflect.apply(originalOpen, this, [name, ...args]);
      if (name !== stateFile || replaced) return h;
      const stat = h.stat.bind(h);
      h.stat = async (...sArgs) => {
        const snapshot = await stat(...sArgs);
        stats++;
        if (!replaced && stats === 2) {
          replaced = true;
          await fs.writeFile(stateFile + '.pub', JSON.stringify({ ...status, phase: 'registering' }), { mode: 0o600 });
          await fs.rename(stateFile + '.pub', stateFile);
        }
        return snapshot;
      };
      return h;
    };
    const installedLstat = fs.lstat = async function(target, ...args) {
      if (target === stateFile && replaced && !lstatHooked) {
        lstatHooked = true;
        return realUnlinkedStat;
      }
      return Reflect.apply(originalLstat, this, [target, ...args]);
    };
    try {
      await assert.rejects(reader.read(), error => {
        assert.equal(error.code, 'WORKER_PAUSED_STATE_FILE_INVALID');
        assert.deepEqual(error.stateFile, { point: 'NAMED', check: 'LINKS' });
        return true;
      });
      assert.equal(replaced, true);
      assert.equal(lstatHooked, true);
    } finally {
      if (fs.open === installedOpen) fs.open = originalOpen;
      if (fs.lstat === installedLstat) fs.lstat = originalLstat;
    }
  }
});

test('publication review: v5/LIR1 double ledger.json rename (active + complete) exhausts single shared reopen budget', async t => {
  const { directory, registry, deadlineMs } = await setupReviewRegistry(t);
  const ledgerFile = path.join(directory, 'ledger.json');
  const initialLedger = await registry.inspect();
  const validate = async () => {
    if (Date.now() >= deadlineMs) throw new Error('EXPIRED');
    await registry.check();
  };
  const budget = createPausedReadBudget(registry);
  const ledgerReader = createPausedLedgerReader({ registry, budget, entries: [], validate, identityRecheck: true });

  const originalOpen = fs.open;
  let inspectCall = 0, opens = 0, statsInAttempt = 0, saving = false;
  const leaseId = crypto.randomUUID();
  const installedOpen = fs.open = async function(name, ...args) {
    const h = await Reflect.apply(originalOpen, this, [name, ...args]);
    if (name !== ledgerFile || saving) return h;
    opens++;
    const currentOpen = opens;
    const stat = h.stat.bind(h);
    h.stat = async (...sArgs) => {
      const snapshot = await stat(...sArgs);
      statsInAttempt++;
      // Trigger a real registry.save() between after-stat and NAMED lstat on the
      // first open of each inspect() call (modeling main inspect + ownerAlive inspect).
      if ((inspectCall === 1 && currentOpen === 1 || inspectCall === 2 && currentOpen === 3) && statsInAttempt === 2) {
        saving = true;
        try {
          await registry.save({ ...initialLedger,
            execution: { leaseId, state: inspectCall === 1 ? 'active' : 'complete' } });
        } finally { saving = false; }
      }
      return snapshot;
    };
    return h;
  };

  try {
    inspectCall = 1;
    statsInAttempt = 0;
    const first = await ledgerReader.inspect();
    assert.deepEqual(first.execution, { leaseId, state: 'active' });
    assert.equal(opens, 2); // Consumed the 1 shared ledger reopen allowance.

    inspectCall = 2;
    statsInAttempt = 0;
    await assert.rejects(ledgerReader.inspect(), error => {
      assert.equal(error.code, 'WORKER_PAUSED_LEDGER_UNVERIFIED');
      assert.deepEqual(error.ledgerObservation, { point: 'NAMED', check: 'IDENTITY' });
      return true;
    });
    assert.equal(opens, 3);
  } finally {
    if (fs.open === installedOpen) fs.open = originalOpen;
  }
});

test('publication review: unlinked old descriptor never authorizes hostile launch-status replacement', async t => {
  const { directory, registry, deadlineMs } = await setupReviewRegistry(t);
  const stateFile = path.join(directory, 'launch-status.json');
  const preservedTarget = path.join(directory, 'preserved-publication-target.json');
  await fs.writeFile(preservedTarget, 'preserved', { mode: 0o600 });
  const status = { version: 2, mode: 'staged-guard', launchId: crypto.randomUUID(), phase: 'starting',
    generations: Object.fromEntries(['worker', 'controller', 'guard'].map(r => [r, crypto.randomUUID()])) };
  const validate = async () => {
    if (Date.now() >= deadlineMs) throw new Error('EXPIRED');
    await registry.check();
  };

  for (const scenario of ['admitted-phase', 'wrong-launch-id', 'symlink', 'bad-mode']) {
    await fs.writeFile(stateFile, JSON.stringify(status), { mode: 0o600 });
    const budget = createPausedReadBudget(registry);
    const reader = createPausedStateReader({ registry, budget, status, validate, identityRecheck: true });
    const originalOpen = fs.open;
    let stats = 0, replaced = false, publishing = false;
    const installedOpen = fs.open = async function(name, ...args) {
      const h = await Reflect.apply(originalOpen, this, [name, ...args]);
      if (name !== stateFile || replaced || publishing) return h;
      const stat = h.stat.bind(h);
      h.stat = async (...sArgs) => {
        const snapshot = await stat(...sArgs);
        stats++;
        if (!replaced && stats === 2) {
          replaced = true;
          publishing = true;
          try {
            if (scenario === 'symlink') {
              await fs.unlink(stateFile);
              await fs.symlink(preservedTarget, stateFile);
            } else {
              const payload = scenario === 'admitted-phase' ? { ...status, phase: 'admitted' } :
                scenario === 'wrong-launch-id' ? { ...status, launchId: crypto.randomUUID() } :
                { ...status, phase: 'registering' };
await fs.writeFile(stateFile + '.bad', JSON.stringify(payload), { mode: 0o600 });
              if (scenario === 'bad-mode') await fs.chmod(stateFile + '.bad', 0o644);
              await fs.rename(stateFile + '.bad', stateFile);
            }
          } finally { publishing = false; }
        }
        return snapshot;
      };
      return h;
    };

    try {
      await assert.rejects(reader.read(), error => {
        if (scenario === 'admitted-phase' || scenario === 'wrong-launch-id') {
          assert.equal(error.code, 'WORKER_PAUSED_STATE_DATA_CHANGED');
        } else {
          assert.equal(error.code, 'WORKER_PAUSED_STATE_FILE_INVALID');
          assert.deepEqual(error.stateFile, { point: 'NAMED', check: scenario === 'symlink' ? 'TYPE' : 'MODE' });
        }
        return true;
      });
      assert.equal(replaced, true);
      assert.equal(await fs.readFile(preservedTarget, 'utf8'), 'preserved');
      if (scenario === 'symlink') await fs.unlink(stateFile);
    } finally {
      if (fs.open === installedOpen) fs.open = originalOpen;
    }
  }
});

test('publication review: serial gate drains in-flight check, fails closed on disposal, and policy keeps publication coordination opt-in', async t => {
  // 1. Confirm publication-coordination protocol is exposed only as opt-in (default off).
  assert.equal(registrationPolicy.PUBLICATION_COORDINATION, 'registration-publication-v1');
  assert.equal(registrationPolicy.LIR1_REGISTRATION_POLICY, 'registration-readonly-lir1-v1');
  const f = await startupFixture(t);
  const resDefault = await f.startup().start();
  assert.equal(resDefault.status, 'verified');
  for (const role of ['controller', 'guard']) {
    const spec = await f.registry.read(`native-${role}-request.json`);
    assert.equal(Object.hasOwn(spec, 'publicationCoordination'), false);
  }

  // 2. Build minimal real files for createRegistrationGate and prove serial() ordering + fail-closed disposal.
  const { directory, registry, context, workspace, deadlineMs, self } = await setupReviewRegistry(t);
  const { stopFixtureProcess } = require('./fixtures/worker-fixture-process.cjs');
  const dummy = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  const dummyExited = new Promise(resolve => dummy.once('exit', resolve));
  t.after(() => stopFixtureProcess(dummy, dummyExited));
  const own = await processIdentity(dummy.pid);

  const now = sampleClock();
  const anchor = createActivationAnchor(context, now);
  const owner = { version: 2, mode: 'staged-guard', launchId: crypto.randomUUID(), context,
    owner: { pid: self.pid, bootId: self.bootId, startTime: self.startTime }, clockAnchor: anchor };
  await fs.writeFile(path.join(directory, 'launch-owner.json'), JSON.stringify(owner), { mode: 0o600 });

  const workerEntry = await registry.allocate('worker');
  const controllerEntry = await registry.allocate('controller');
  const guardEntry = await registry.allocate('guard');
  const bindUnit = async (entry, pidIdentity) => registry.bind(entry.generationId, {
    unit: entry.unit, invocationId: crypto.randomBytes(16).toString('hex'),
    processIdentity: pidIdentity,
    controlGroup: `/user.slice/user-${process.getuid()}.slice/user@${process.getuid()}.service/app.slice/${entry.unit}`,
    managerHierarchy: 'unified-v2', killMode: 'control-group'
  });
  await bindUnit(workerEntry, { pid: self.pid + 1000, bootId: self.bootId, startTime: self.startTime });
  const boundController = await bindUnit(controllerEntry, { pid: own.pid, bootId: own.bootId, startTime: own.startTime });
  await bindUnit(guardEntry, { pid: self.pid + 1002, bootId: self.bootId, startTime: self.startTime });

  const generations = { worker: workerEntry.generationId, controller: controllerEntry.generationId, guard: guardEntry.generationId };
  const status = { version: 2, mode: 'staged-guard', launchId: owner.launchId, phase: 'starting', generations };
  await fs.writeFile(path.join(directory, 'launch-status.json'), JSON.stringify(status), { mode: 0o600 });

  const makeSpec = (role, entry) => ({
    version: 5, bindingPolicy: 'pinned-readonly-v1', registrationPolicy: registrationPolicy.LIR1_REGISTRATION_POLICY,
    releaseCoordination: registrationPolicy.RELEASE_COORDINATION, role, launchId: owner.launchId,
    generationId: entry.generationId, unit: entry.unit, context, owner, dispatch: now, runtimeUs: 10000000, startupUs: 10000000
  });
  const controllerSpec = makeSpec('controller', controllerEntry);
  const guardSpec = makeSpec('guard', guardEntry);
  await fs.writeFile(path.join(directory, 'native-controller-request.json'), JSON.stringify(controllerSpec), { mode: 0o600 });
  await fs.writeFile(path.join(directory, 'native-guard-request.json'), JSON.stringify(guardSpec), { mode: 0o600 });
  await fs.writeFile(path.join(directory, 'native-controller-outcome.json'),
    JSON.stringify({ version: 1, status: 'queued', requestHash: hash(controllerSpec), identityVerified: false, readinessVerified: false, deploymentReady: false }), { mode: 0o600 });

  const ledger = await registry.inspect();
  const registrationId = crypto.randomUUID();
  const record = {
    version: 3, registrationId, contextHash: hash(context), entriesHash: hash(ledger.entries),
    launchId: owner.launchId, generations, until: new Date(Math.min(now.wallMs + 10000, deadlineMs)).toISOString(),
    untilMonotonicUs: (BigInt(now.monotonicUs) + 10000000n).toString(),
    registrationPolicy: registrationPolicy.LIR1_REGISTRATION_POLICY,
    controlRequestHashes: { controller: hash(controllerSpec), guard: hash(guardSpec) }
  };
  await fs.writeFile(path.join(directory, 'native-registration-request.json'), JSON.stringify(record), { mode: 0o600 });

  const initial = { owner, workspace, status, entry: boundController };
  let releaseBoundCheck, enteredBoundCheck;
  const boundGate = new Promise(r => { releaseBoundCheck = r; });
  const enteredPromise = new Promise(r => { enteredBoundCheck = r; });

  const gate = createRegistrationGate({
    registry, role: 'controller', initial, spec: controllerSpec, own: { pid: own.pid, bootId: own.bootId, startTime: own.startTime },
    validateBudget: () => { if (Date.now() >= deadlineMs) throw new Error('EXPIRED'); },
    stop: async () => {}
  });
  t.after(() => gate.dispose());

  const events = [];
  const prepPromise = gate.handle('prepare-registration',
    { registrationId, requestHash: hash(controllerSpec), generationId: boundController.generationId },
    async () => {
      events.push('prepare-bound-start');
      enteredBoundCheck();
      await boundGate;
      events.push('prepare-bound-end');
      return boundController;
    }
  );
  await enteredPromise;
  // Queue a second operation while prepare-registration is active; it cannot overtake.
  const checkPromise = gate.check().then(entry => {
    assert.equal(entry.state, 'bound');
    events.push('queued-check-done');
  });
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(events, ['prepare-bound-start']);

  releaseBoundCheck();
  const prepResult = await prepPromise;
  assert.equal(prepResult.paused, true);
  await checkPromise;
  assert.deepEqual(events, ['prepare-bound-start', 'prepare-bound-end', 'queued-check-done']);

  gate.dispose();
  await assert.rejects(gate.check(), error => error.code === 'WORKER_REGISTRATION_UNVERIFIED');
});
