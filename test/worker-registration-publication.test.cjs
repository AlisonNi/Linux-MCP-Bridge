'use strict';
// Opt-in registration publication barriers (Option A1: registration-publication-v1).
// All runs stay local in managed scratch dirs; default normal Jobs & admission remain false.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { installReleaseWire } = require('./fixtures/worker-release-wire.cjs');
const { installPublicationWire } = require('./fixtures/worker-publication-wire.cjs');
const { controlBarrierRequest } = require('../src/worker-control-observation.cjs');
const { REGISTRATION_POLICY, IR1_REGISTRATION_POLICY, LIR1_REGISTRATION_POLICY, PUBLICATION_COORDINATION, matchesRequests } = require('../src/worker-registration-policy.cjs');
const { observePublicationPause, PUBLICATION_SLOTS } = require('../src/worker-registration-publication.cjs');
const { registrationResultDiagnostic } = require('../src/worker-control-diagnostics.cjs');

const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

for (const hierarchy of ['unified-v2', 'systemd-v1']) {
  test(`publication barrier normal ${hierarchy}: 3-slot monotonic handshake, 12 publication + 4 release RPCs, no admission`, async t => {
    const f = await startupFixture(t, hierarchy);
    const pubRows = installPublicationWire(f);
    const relRows = installReleaseWire(f);

    const result = await f.startup({ registrationPublicationCoordination: true }).start();
    assert.equal(result.status, 'verified', JSON.stringify({ result, trace: f.trace }));
    assert.equal(result.startupRegisteredVerified, true);
    assert.equal(result.readyNotificationSent, false);
    assert.equal(result.controllerAdmitted, false);
    assert.equal(result.deploymentReady, false);

    // 3 slots * (2 prepare + 2 finish) = 12 publication RPCs + 4 release RPCs.
    assert.equal(pubRows.length, 12);
    assert.equal(relRows.length, 4);
    assert.deepEqual(
      pubRows.map(r => [r.action, r.role, r.input.slot]),
      PUBLICATION_SLOTS.flatMap(slot => [
        ['prepare-registration-publication', 'controller', slot],
        ['prepare-registration-publication', 'guard', slot],
        ['finish-registration-publication', 'controller', slot],
        ['finish-registration-publication', 'guard', slot]
      ])
    );

    // Verify slot budgets & specs.
    for (let i = 0; i < 3; i++) {
      const prepC = pubRows[i * 4];
      const prepG = pubRows[i * 4 + 1];
      assert.equal(prepC.input.until, prepG.input.until);
      assert.equal(prepC.input.untilMonotonicUs, prepG.input.untilMonotonicUs);
    }
    for (const row of pubRows) assert.ok(Buffer.byteLength(JSON.stringify(row.input)) <= 2048);

    const specs = Object.fromEntries(await Promise.all(['controller', 'guard'].map(async r => [r, await f.registry.read(`native-${r}-request.json`)])));
    const record = await f.registry.read('native-registration-request.json');
    assert.equal(record.version, 3);
    assert.equal(matchesRequests(record, specs), true);
    for (const role of ['controller', 'guard']) {
      assert.equal(specs[role].publicationCoordination, PUBLICATION_COORDINATION);
      assert.equal(record.controlRequestHashes[role], hash(specs[role]));
    }
    assert.equal((await f.registry.inspect()).execution.state, 'complete');
    assert.equal(await f.registry.read('lease.json'), null);
    assert.equal((await f.registry.read('bootstrap-complete.json')).registered, true);

    // Once-only replay on finish-registration-publication is refused.
    await assert.rejects(controlBarrierRequest(path.join(f.directory, 'controller-control.sock'),
      f.workspace.token, 'finish-registration-publication', pubRows[2].input));
  });
}

test('publication barrier selection: default false omits field/RPCs; invalid options, mixed specs, and forged capabilities fail', async t => {
  const f = await startupFixture(t);
  for (const val of [null, 1, 'true']) assert.throws(() => f.startup({ registrationPublicationCoordination: val }));
  for (const policy of [REGISTRATION_POLICY, IR1_REGISTRATION_POLICY]) {
    assert.throws(() => f.startup({ registrationPolicy: policy, registrationPublicationCoordination: true }));
  }
  assert.throws(() => f.startup({ registrationReleaseCoordination: false, registrationPublicationCoordination: true }));
  assert.deepEqual(f.calls, []);
  assert.equal(await f.registry.read('launch-owner.json'), null);

  // Forged capability cannot bypass observePublicationPause or nativeLaunchScope.
  assert.throws(() => observePublicationPause({}, f.registry, 'controller', {}, 'state', {}, {}));
  await assert.rejects(require('../src/worker-submission.cjs').nativeLaunchScope(f.registry, {
    role: 'controller', registrationView: true, registrationPublicationPause: {}
  }), e => e.code === 'WORKER_NATIVE_SCOPE_CHANGED');

  // Default omitted keeps 0 publication RPCs and no publicationCoordination field.
  const pubRows = installPublicationWire(f);
  const relRows = installReleaseWire(f);
  const res = await f.startup().start();
  assert.equal(res.status, 'verified', JSON.stringify(res));
  assert.equal(pubRows.length, 0);
  assert.equal(relRows.length, 4);
  for (const role of ['controller', 'guard']) {
    const spec = await f.registry.read(`native-${role}-request.json`);
    assert.equal(Object.hasOwn(spec, 'publicationCoordination'), false);
  }
});

test('publication barrier mixed specs: asymmetric controller/guard publicationCoordination refuses', async t => {
  const f = await startupFixture(t);
  const specs = Object.fromEntries(['controller', 'guard'].map(r => [r, {
    version: 5, bindingPolicy: 'pinned-readonly-v1', registrationPolicy: LIR1_REGISTRATION_POLICY,
    releaseCoordination: 'bootstrap-lease-release-v1',
    ...(r === 'controller' ? { publicationCoordination: PUBLICATION_COORDINATION } : {}),
    role: r, launchId: 'l1', generationId: 'g-' + r, unit: 'u-' + r,
    context: f.context, owner: { pid: process.pid }, dispatch: {}, runtimeUs: 1000, startupUs: 1000
  }]));
  const record = {
    version: 3, registrationId: crypto.randomUUID(), contextHash: hash(f.context), entriesHash: 'a'.repeat(64),
    launchId: 'l1', generations: { controller: 'g-controller', guard: 'g-guard', worker: 'g-worker' },
    until: new Date(Date.now() + 5000).toISOString(), untilMonotonicUs: '9999999999',
    registrationPolicy: LIR1_REGISTRATION_POLICY,
    controlRequestHashes: { controller: hash(specs.controller), guard: hash(specs.guard) }
  };
  assert.equal(matchesRequests(record, specs), false);
});

for (const scenario of [
  'prepare-ack-lost-state',
  'prepare-ack-lost-ledger',
  'prepare-ack-timeout',
  'finish-ack-lost',
  'wrong-slot-order',
  'wrong-target-hash',
  'wrong-finish-nonce',
  'extra-field',
  'extended-window'
]) {
  test(`publication barrier fault ${scenario}: fail closed with zero retries and preserved evidence`, async t => {
    const f = await startupFixture(t);
    const pubRows = installPublicationWire(f, {
      stall: row => scenario === 'prepare-ack-timeout' && row.role === 'guard' &&
        row.action === 'prepare-registration-publication' && row.input.slot === 'state-registering',
      drop: row => row.role === 'guard' && (
        (scenario === 'prepare-ack-lost-state' && row.action === 'prepare-registration-publication' && row.input.slot === 'state-registering') ||
        (scenario === 'prepare-ack-lost-ledger' && row.action === 'prepare-registration-publication' && row.input.slot === 'ledger-active') ||
        (scenario === 'finish-ack-lost' && row.action === 'finish-registration-publication' && row.input.slot === 'state-registering')
      ),
      transform: row => {
        const input = { ...row.input };
        if (row.role === 'controller' && row.action === 'prepare-registration-publication' && row.input.slot === 'state-registering') {
          if (scenario === 'wrong-slot-order') input.slot = 'ledger-active';
          if (scenario === 'extra-field') input.extra = 'refuse';
          if (scenario === 'extended-window') {
            input.until = new Date(Date.now() + 10000).toISOString();
            input.untilMonotonicUs = (process.hrtime.bigint() / 1000n + 10000000n).toString();
          }
        }
        if (row.role === 'controller' && row.action === 'finish-registration-publication' && row.input.slot === 'state-registering') {
          if (scenario === 'wrong-target-hash') input.targetHash = '0'.repeat(64);
          if (scenario === 'wrong-finish-nonce') input.nonce = crypto.randomUUID();
        }
        return input;
      }
    });

    const result = await f.startup({ registrationPublicationCoordination: true }).start();
    assert.equal(result.status, 'unverified', JSON.stringify(result));
    assert.ok(result.registrationFailure?.publicationStage, JSON.stringify(result));
    assert.equal(await f.registry.read('bootstrap-complete.json'), null);
    assert.equal(await f.registry.read('native-registration-commit.json'), null);

    if (scenario === 'prepare-ack-lost-state' || scenario === 'prepare-ack-timeout' ||
        scenario === 'wrong-slot-order' || scenario === 'extra-field' || scenario === 'extended-window') {
      // Must NOT have renamed launch-status.json when prepare failed.
      assert.equal((await f.registry.read('launch-status.json')).phase, 'starting');
    } else {
      assert.equal((await f.registry.read('launch-status.json')).phase, 'registering');
    }
    if (scenario === 'prepare-ack-lost-ledger') {
      // lease.json was acquired before ledger-active publish and remains quarantined; ledger execution stays null.
      assert.ok(await f.registry.read('lease.json'));
      assert.equal((await f.registry.inspect()).execution, null);
    }
    // Zero retries per role/slot/action.
    for (const slot of PUBLICATION_SLOTS) {
      for (const role of ['controller', 'guard']) {
        for (const action of ['prepare-registration-publication', 'finish-registration-publication']) {
          assert.ok(pubRows.filter(r => r.role === role && r.action === action && r.input.slot === slot).length <= 1);
        }
      }
    }
    assert.equal(result.readyNotificationSent, false);
    assert.equal(result.controllerAdmitted, false);
    assert.equal(result.deploymentReady, false);
  });
}

for (const scenario of ['admitted-phase', 'symlink', 'bad-mode']) {
  test(`publication barrier hostile replacement (${scenario}): rejected at finish-registration-publication`, async t => {
    const f = await startupFixture(t);
    const stateFile = path.join(f.directory, 'launch-status.json');
    const targetFile = path.join(f.directory, 'preserved-target.json');
    await fs.writeFile(targetFile, 'preserved', { mode: 0o600 });
    const sync = require('node:fs');
    let injected = false;
    installPublicationWire(f, {
      transform: row => {
        if (!injected && row.action === 'finish-registration-publication' && row.role === 'controller' && row.input.slot === 'state-registering') {
          injected = true;
          if (scenario === 'symlink') {
            sync.unlinkSync(stateFile);
            sync.symlinkSync(targetFile, stateFile);
          } else if (scenario === 'bad-mode') {
            sync.chmodSync(stateFile, 0o644);
          } else {
            const cur = JSON.parse(sync.readFileSync(stateFile, 'utf8'));
            sync.writeFileSync(stateFile, JSON.stringify({ ...cur, phase: 'admitted' }), { mode: 0o600 });
          }
        }
        return row.input;
      }
    });

    const result = await f.startup({ registrationPublicationCoordination: true }).start();
    assert.equal(result.status, 'unverified', JSON.stringify(result));
    assert.equal(result.registrationFailure?.publicationStage, 'finish-controller');
    assert.equal(await f.registry.read('bootstrap-complete.json'), null);
    assert.equal(await f.registry.read('native-registration-commit.json'), null);
    assert.equal(await fs.readFile(targetFile, 'utf8'), 'preserved');
    assert.equal(result.controllerAdmitted, false);
    assert.equal(result.deploymentReady, false);
  });
}

test('publication barrier revocation: prototype commands=false after prepare ACK fails closed before publish', async t => {
  const f = await startupFixture(t);
  const protoPath = path.join(f.directory, 'prototype.json');
  const sync = require('node:fs');
  let revoked = false;
  installPublicationWire(f, {
    onResponse: row => {
      if (!revoked && row.action === 'prepare-registration-publication' && row.role === 'guard' && row.input.slot === 'state-registering') {
        revoked = true;
        const cfg = JSON.parse(sync.readFileSync(protoPath, 'utf8'));
        cfg.workspaces[0].commands = false;
        sync.writeFileSync(protoPath, JSON.stringify(cfg), { mode: 0o600 });
      }
    }
  });

  const result = await f.startup({ registrationPublicationCoordination: true }).start();
  assert.equal(result.status, 'unverified', JSON.stringify(result));
  assert.equal(result.registrationFailure?.publicationStage, 'before-publish');
  assert.equal((await f.registry.read('launch-status.json')).phase, 'starting');
  assert.equal(await f.registry.read('bootstrap-complete.json'), null);
  assert.equal(result.controllerAdmitted, false);
  assert.equal(result.deploymentReady, false);
});

test('publication diagnostics: fixed publicationStage survives nested failure without leaking hostile getter values', () => {
  const value = {
    version: 1, status: 'unverified', registrationVerified: false,
    readyNotificationSent: false, controllerAdmitted: false, deploymentReady: false,
    diagnostic: { publicationStage: 'finish-guard' }
  };
  assert.equal(registrationResultDiagnostic(value).publicationStage, 'finish-guard');
  let reads = 0;
  Object.defineProperty(value.diagnostic, 'publicationStage', {
    get() { return ++reads === 1 ? 'before-publish' : 'SECRET_LEAK'; }
  });
  assert.equal(registrationResultDiagnostic(value).publicationStage, 'before-publish');
  assert.equal(reads, 1);
});

test('publication barrier reports a fixed after-publish read failure and freezes', async t => {
  const f = await startupFixture(t);
  const rows = installPublicationWire(f);
  const read = f.registry.read;
  let injected = 0;
  f.registry.read = async function(name) {
    const value = await read.call(this, name);
    if (name === 'launch-status.json' && value?.phase === 'registering' && injected === 0) {
      injected++;
      throw new Error('PRIVATE_FIXTURE_DIAGNOSTIC_MUST_NOT_ESCAPE');
    }
    return value;
  };
  const result = await f.startup({ registrationPublicationCoordination: true }).start();
  assert.equal(injected, 1);
  assert.equal(result.status, 'unverified');
  assert.equal(result.registrationFailure.publicationStage, 'after-publish');
  assert.equal(result.registrationFailure.publicationCheck, 'caller-scope');
  assert.equal(result.registrationFailure.cause, 'PUBLICATION_CHECK');
  assert.deepEqual(rows.map(r => r.action), ['prepare-registration-publication', 'prepare-registration-publication']);
  assert.equal(await f.registry.read('bootstrap-complete.json'), null);
  assert.equal(await f.registry.read('native-registration-commit.json'), null);
  assert.equal(result.controllerAdmitted, false);
  assert.equal(result.deploymentReady, false);
  const durable = await f.registry.read('native-startup-result.json');
  assert.deepEqual(durable.registrationFailure, result.registrationFailure);
  assert.ok(!JSON.stringify(durable).includes('PRIVATE_FIXTURE_DIAGNOSTIC_MUST_NOT_ESCAPE'));
});
