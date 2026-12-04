'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { installReleaseWire } = require('./fixtures/worker-release-wire.cjs');
const { controlBarrierRequest, readControlInfo } = require('../src/worker-control-observation.cjs');
const { REGISTRATION_POLICY, IR1_REGISTRATION_POLICY, RELEASE_COORDINATION, matchesRequests } = require('../src/worker-registration-policy.cjs');
const { releaseBootstrapLease } = require('../src/worker-bootstrap.cjs');
const { observeLeasePause } = require('../src/worker-registration-release.cjs');
const { registrationResultDiagnostic } = require('../src/worker-control-diagnostics.cjs');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
for (const hierarchy of ['unified-v2', 'systemd-v1']) test(`release barrier normal ${hierarchy}: full registration, closed admission and exact once-only handshake`, async t => {
  const f = await startupFixture(t, hierarchy), rows = installReleaseWire(f), unlock = f.registry.unlock;
  let releases = 0;
  f.registry.unlock = async function(lock) {
    if (lock.kind === 'execution') {
      releases++;
      assert.equal(rows.filter(r => r.action === 'prepare-registration-release' && r.response?.paused).length, 2);
      for (const role of ['controller', 'guard']) await assert.rejects(readControlInfo(path.join(f.directory, role + '-control.sock'), f.workspace.token));
    }
    const result = await unlock.call(this, lock);
    if (lock.kind === 'execution') for (const role of ['controller', 'guard'])
      await assert.rejects(readControlInfo(path.join(f.directory, role + '-control.sock'), f.workspace.token));
    return result;
  };
  const result = await f.startup({ registrationReleaseCoordination: true }).start();
  assert.equal(result.status, 'verified', JSON.stringify({ result, trace: f.trace }));
  assert.equal(releases, 1); assert.equal(rows.length, 4);
  assert.deepEqual(rows.map(r => [r.action, r.role]), [['prepare-registration-release', 'controller'], ['prepare-registration-release', 'guard'],
    ['finish-registration-release', 'controller'], ['finish-registration-release', 'guard']]);
  assert.equal(rows[0].input.until, rows[1].input.until); assert.equal(rows[0].input.untilMonotonicUs, rows[1].input.untilMonotonicUs);
  for (const row of rows) assert.ok(Buffer.byteLength(JSON.stringify(row.input)) <= 2048);
  const specs = Object.fromEntries(await Promise.all(['controller', 'guard'].map(async r => [r, await f.registry.read('native-' + r + '-request.json')])));
  const record = await f.registry.read('native-registration-request.json');
  assert.equal(record.version, 3); assert.equal(matchesRequests(record, specs), true);
  for (const role of ['controller', 'guard']) { assert.equal(specs[role].version, 5); assert.equal(specs[role].releaseCoordination, RELEASE_COORDINATION); assert.equal(record.controlRequestHashes[role], hash(specs[role])); }
  const mixed = structuredClone(specs); delete mixed.guard.releaseCoordination;
  const edited = structuredClone(record); edited.controlRequestHashes.guard = hash(mixed.guard);
  assert.equal(matchesRequests(edited, mixed), false);
  assert.equal((await f.registry.inspect()).execution.state, 'complete'); assert.equal(await f.registry.read('lease.json'), null);
  assert.equal((await f.registry.read('bootstrap-complete.json')).registered, true);
  assert.equal(result.readyNotificationSent, false); assert.equal(result.controllerAdmitted, false); assert.equal(result.deploymentReady, false);
  await assert.rejects(controlBarrierRequest(path.join(f.directory, 'controller-control.sock'), f.workspace.token,
    'finish-registration-release', rows[2].input)); // once-only: cannot replay a successful release
});
test('release barrier selection: invalid and old-policy opt-in cannot dispatch; forged object cannot grant a lease view', async t => {
  const f = await startupFixture(t);
  for (const registrationReleaseCoordination of [null, 1, 'true']) assert.throws(() => f.startup({ registrationReleaseCoordination }));
  for (const registrationPolicy of [REGISTRATION_POLICY, IR1_REGISTRATION_POLICY]) assert.throws(() => f.startup({ registrationPolicy, registrationReleaseCoordination: true }));
  assert.deepEqual(f.calls, []); assert.equal(await f.registry.read('launch-owner.json'), null);
  await assert.rejects(releaseBootstrapLease({}, f.registry, {}, {}), e => e.code === 'WORKER_BOOTSTRAP_PERMIT_INVALID');
  assert.throws(() => observeLeasePause({}, f.registry, 'controller', {}, {}, {}));
  await assert.rejects(require('../src/worker-submission.cjs').nativeLaunchScope(f.registry, { role: 'controller', registrationView: true, registrationLeasePause: {} }), e => e.code === 'WORKER_NATIVE_SCOPE_CHANGED');
});
for (const scenario of ['prepare-ack-lost', 'prepare-ack-timeout', 'finish-ack-lost', 'wrong-lease', 'extra-field', 'extended-window', 'wrong-finish-nonce'])
  test(`release barrier fault ${scenario}: no retry or false receipt`, async t => {
    const f = await startupFixture(t); let releases = 0;
    const unlock = f.registry.unlock;
    f.registry.unlock = async function(lock) { if (lock.kind === 'execution') releases++; return unlock.call(this, lock); };
    const rows = installReleaseWire(f, {
      stall: row => scenario === 'prepare-ack-timeout' && row.role === 'guard' && row.action === 'prepare-registration-release',
      drop: row => row.role === 'guard' && row.action === (scenario === 'finish-ack-lost' ? 'finish-registration-release' : scenario === 'prepare-ack-lost' ? 'prepare-registration-release' : 'none'),
      transform: row => {
        const input = { ...row.input };
        if (row.role === 'controller' && row.action === 'prepare-registration-release') {
          if (scenario === 'wrong-lease') input.leaseId = crypto.randomUUID();
          if (scenario === 'extra-field') input.extra = 'refuse';
          if (scenario === 'extended-window') { input.until = new Date(Date.now() + 10000).toISOString(); input.untilMonotonicUs = (process.hrtime.bigint() / 1000n + 10000000n).toString(); }
        }
        if (scenario === 'wrong-finish-nonce' && row.role === 'controller' && row.action === 'finish-registration-release') input.nonce = crypto.randomUUID();
        return input;
      }
    });
    const result = await f.startup({ registrationReleaseCoordination: true }).start();
    assert.equal(result.status, 'unverified', JSON.stringify(result));
    assert.ok(result.registrationFailure?.releaseStage, JSON.stringify(result));
    assert.equal(releases, ['finish-ack-lost', 'wrong-finish-nonce'].includes(scenario) ? 1 : 0);
    assert.equal(await f.registry.read('bootstrap-complete.json'), null);
    assert.equal(await f.registry.read('native-registration-commit.json'), null);
    assert.equal(!!await f.registry.read('lease.json'), !['finish-ack-lost', 'wrong-finish-nonce'].includes(scenario));
    for (const role of ['controller', 'guard']) for (const action of ['prepare-registration-release', 'finish-registration-release'])
      assert.ok(rows.filter(r => r.role === role && r.action === action).length <= 1);
    assert.equal(result.readyNotificationSent, false); assert.equal(result.controllerAdmitted, false);
  });
for (const content of ['null', 'false', '', '{"version":2,"kind":"mutation"}'])
  test(`release barrier replacement ${JSON.stringify(content)}: existing file is not absence and is preserved`, async t => {
    const f = await startupFixture(t), rows = installReleaseWire(f), unlock = f.registry.unlock; let releases = 0;
    f.registry.unlock = async function(lock) {
      const result = await unlock.call(this, lock);
      if (lock.kind === 'execution') { releases++; await fs.writeFile(path.join(f.directory, 'lease.json'), content, { mode: 0o600 }); }
      return result;
    };
    const result = await f.startup({ registrationReleaseCoordination: true }).start();
    assert.equal(result.status, 'unverified'); assert.equal(result.registrationFailure.releaseStage, 'after-unlock');
    assert.equal(releases, 1); assert.equal(rows.filter(r => r.action === 'finish-registration-release').length, 0);
    assert.equal(await fs.readFile(path.join(f.directory, 'lease.json'), 'utf8'), content);
    assert.equal(await f.registry.read('bootstrap-complete.json'), null); assert.equal(await f.registry.read('native-registration-commit.json'), null);
  });
test('release diagnostics: fixed stage survives nested failure but hostile getter data never escapes', () => {
  const value = { version: 1, status: 'unverified', registrationVerified: false, readyNotificationSent: false,
    controllerAdmitted: false, deploymentReady: false, diagnostic: { releaseStage: 'finish-guard' } };
  assert.equal(registrationResultDiagnostic(value).releaseStage, 'finish-guard');
  let reads = 0; Object.defineProperty(value.diagnostic, 'releaseStage', { get() { return ++reads === 1 ? 'before-unlock' : 'SECRET'; } });
  assert.equal(registrationResultDiagnostic(value).releaseStage, 'before-unlock'); assert.equal(reads, 1);
});
function waitMessage(child, kind) {
  return new Promise((resolve, reject) => {
    const clear = () => { clearTimeout(timer); child.off('message', message); child.off('exit', exit); };
    const message = m => { if (m?.kind === kind) { clear(); resolve(); } };
    const exit = () => { clear(); reject(new Error('RELEASE_FIXTURE_EXIT')); };
    const timer = setTimeout(() => { clear(); reject(new Error('RELEASE_FIXTURE_MESSAGE_TIMEOUT')); }, 1000);
    child.on('message', message); child.once('exit', exit);
  });
}
test('release barrier controlled interleave: original descriptor drains before ACK; no lease read during unlink', async t => {
  const f = await startupFixture(t); f.leaseRacePreload = true;
  const lock = f.registry.lock, unlock = f.registry.unlock; let held = false, drained = false, paused = false, badRead = false, released = false;
  f.registry.lock = async function(kind, ...args) {
    const result = await lock.call(this, kind, ...args);
    if (kind !== 'execution') return result;
    const child = f.children.controller.child;
    child.on('message', m => {
      if (m?.kind === 'lease-race-old-read-finished') drained = true;
      if (m?.kind === 'lease-race-paused') paused = true;
      if (m?.kind === 'lease-race-read-during-pause') badRead = true;
    });
    const monitoring = waitMessage(child, 'lease-race-monitor-set'); child.send({ kind: 'lease-race-monitor' }, () => {}); await monitoring;
    const holding = waitMessage(child, 'lease-race-held'); child.send({ kind: 'lease-race-arm' }, () => {}); await holding; held = true;
    return result;
  };
  const rows = installReleaseWire(f, { transform: row => {
    if (row.role === 'controller' && row.action === 'prepare-registration-release') {
      assert.equal(held, true); assert.equal(drained, false);
      f.children.controller.child.send({ kind: 'lease-race-release' }, () => {});
    }
    return row.input;
  } });
  f.registry.unlock = async function(value) {
    if (value.kind === 'execution') {
      assert.equal(drained, true); assert.equal(paused, true); assert.equal(badRead, false);
      assert.equal(rows.filter(r => r.response?.paused).length, 2); released = true;
    }
    return unlock.call(this, value);
  };
  const result = await f.startup({ registrationReleaseCoordination: true }).start();
  assert.equal(result.status, 'verified', JSON.stringify({ result, trace: f.trace }));
  assert.equal(released, true); assert.equal(badRead, false); assert.equal(rows.length, 4);
  assert.equal((await f.registry.read('bootstrap-complete.json')).registered, true);
  assert.equal(result.controllerAdmitted, false);
});
for (const scenario of ['null', 'false', 'empty', 'symlink', 'hardlink', 'revoked'])
  test(`release barrier peer verification ${scenario}: no restored admission or false proof`, async t => {
    const f = await startupFixture(t); const file = path.join(f.directory, 'lease.json'), target = path.join(f.directory, 'preserved-release-target');
    await fs.writeFile(target, 'preserved', { mode: 0o600 }); let injected = false;
    const sync = require('node:fs');
    installReleaseWire(f, { transform: row => {
      if (!injected && row.action === 'finish-registration-release' && row.role === 'controller') {
        injected = true;
        if (scenario === 'revoked') {
          const config = JSON.parse(sync.readFileSync(path.join(f.directory, 'prototype.json'), 'utf8'));
          config.workspaces[0].commands = false; sync.writeFileSync(path.join(f.directory, 'prototype.json'), JSON.stringify(config), { mode: 0o600 });
        } else if (scenario === 'symlink') sync.symlinkSync(target, file);
        else if (scenario === 'hardlink') sync.linkSync(target, file);
        else sync.writeFileSync(file, scenario === 'empty' ? '' : scenario, { mode: 0o600 });
      }
      return row.input;
    } });
    const result = await f.startup({ registrationReleaseCoordination: true }).start();
    assert.equal(injected, true); assert.equal(result.status, 'unverified'); assert.equal(result.registrationFailure.releaseStage, 'finish-controller');
    assert.equal(await f.registry.read('bootstrap-complete.json'), null); assert.equal(await f.registry.read('native-registration-commit.json'), null);
    assert.equal(await fs.readFile(target, 'utf8'), 'preserved');
    if (scenario !== 'revoked') assert.ok(await fs.lstat(file));
    assert.equal(result.readyNotificationSent, false); assert.equal(result.controllerAdmitted, false);
  });
test('release barrier deadline: own role timers close at shared window with an unreleased lease, without renewal', async t => {
  const f = await startupFixture(t), rows = installReleaseWire(f), unlock = f.registry.unlock;
  f.registry.unlock = async function(lock) {
    if (lock.kind !== 'execution') return unlock.call(this, lock);
    await new Promise(resolve => setTimeout(resolve, 1500)); throw new Error('FIXTURE_RELEASE_NOT_COMPLETED');
  };
  const result = await f.startup({ registrationReleaseCoordination: true }).start();
  assert.equal(result.status, 'unverified'); assert.equal(result.registrationFailure.releaseStage, 'unlock');
  const until = rows[0].input.until, original = await f.registry.read('native-registration-request.json');
  assert.ok(Date.parse(until) <= Date.parse(original.until));
  const wait = Math.max(1, Date.parse(until) - Date.now() + 750); let timer;
  try {
    await Promise.race([Promise.all(['controller', 'guard'].map(r => f.children[r].exited)), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('RELEASE_ROLE_TIMER_NOT_CLOSED')), wait);
    })]);
  } finally { clearTimeout(timer); }
  for (const role of ['controller', 'guard']) await assert.rejects(fs.lstat(path.join(f.directory, role + '-control.sock')), e => e.code === 'ENOENT');
  assert.ok(await f.registry.read('lease.json')); assert.equal(await f.registry.read('bootstrap-complete.json'), null);
  assert.equal((await f.registry.read('native-registration-request.json')).until, original.until);
});
test('release barrier owner death: original paused controls close, lease evidence remains, and no receipt is invented', async t => {
  const { fork } = require('node:child_process'), { processIdentity } = require('../src/worker-prototype.cjs');
  const { openInstanceRegistry } = require('../src/worker-instances.cjs');
  const child = fork(path.join(__dirname, 'fixtures/worker-release-owner.cjs'), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  const exited = new Promise(resolve => child.once('exit', resolve)); let state;
  const alive = async expected => {
    try { const current = await processIdentity(expected.pid); return ['pid', 'bootId', 'startTime'].every(k => current[k] === expected[k]) && !['Z', 'X'].includes(current.state); }
    catch (error) { if (['ENOENT', 'ESRCH'].includes(error.code)) return false; throw error; }
  };
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exited;
    if (!state) return;
    // Only the three exact identities sent by this owned fixture, never a name or an unverified PID.
    for (const identity of Object.values(state.identities)) if (await alive(identity)) {
      try { process.kill(identity.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
    const until = Date.now() + 1500;
    while ((await Promise.all(Object.values(state.identities).map(alive))).some(Boolean)) {
      if (Date.now() >= until) throw new Error('RELEASE_OWNER_FIXTURE_CLEANUP_UNKNOWN');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    await fs.rm(path.dirname(state.directory), { recursive: true, force: true });
  });
  state = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { clear(); reject(new Error('RELEASE_OWNER_PREPARE_TIMEOUT')); }, 10000);
    const clear = () => { clearTimeout(timer); child.off('message', message); child.off('exit', exit); };
    const message = value => { if (value?.paused) { clear(); resolve(value.paused); } else if (value?.failed) { clear(); reject(new Error('RELEASE_OWNER_SETUP_FAILED')); } };
    const exit = () => { clear(); reject(new Error('RELEASE_OWNER_EARLY_EXIT')); };
    child.on('message', message); child.once('exit', exit);
  });
  child.kill('SIGKILL'); await exited;
  const until = Date.now() + 1500;
  while ((await Promise.all(['controller', 'guard'].map(r => alive(state.identities[r])))).some(Boolean) && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(await alive(state.identities.controller), false); assert.equal(await alive(state.identities.guard), false);
  const registry = await openInstanceRegistry({ directory: state.directory, context: state.context, existingOnly: true });
  assert.ok(await registry.read('lease.json')); assert.equal((await registry.inspect()).execution.state, 'complete');
  assert.equal(await registry.read('bootstrap-complete.json'), null); assert.equal(await registry.read('native-registration-commit.json'), null);
});
for (const role of ['controller', 'guard']) test(`release barrier ${role} death during pause never produces a success receipt`, async t => {
  const f = await startupFixture(t); let injected = false;
  installReleaseWire(f, { beforeSend: async row => {
    if (!injected && row.role === 'controller' && row.action === 'finish-registration-release') {
      injected = true; f.children[role].child.kill('SIGTERM'); await f.children[role].exited;
    }
  } });
  const result = await f.startup({ registrationReleaseCoordination: true }).start();
  assert.equal(injected, true); assert.equal(result.status, 'unverified');
  assert.ok(['finish-controller', 'finish-guard'].includes(result.registrationFailure.releaseStage));
  assert.equal(await f.registry.read('bootstrap-complete.json'), null); assert.equal(await f.registry.read('native-registration-commit.json'), null);
  assert.equal(await f.registry.read('lease.json'), null); assert.equal(result.controllerAdmitted, false);
});
test('release barrier root replacement during pause preserves both directories and refuses verification', async t => {
  const f = await startupFixture(t), sync = require('node:fs'); let injected = false;
  installReleaseWire(f, { transform: row => {
    if (!injected && row.role === 'controller' && row.action === 'finish-registration-release') {
      injected = true; sync.renameSync(f.root, f.root + '.original'); sync.mkdirSync(f.root, { mode: 0o700 });
    }
    return row.input;
  } });
  const result = await f.startup({ registrationReleaseCoordination: true }).start();
  assert.equal(injected, true); assert.equal(result.status, 'unverified'); assert.equal(result.registrationFailure.releaseStage, 'finish-controller');
  assert.notEqual((await fs.stat(f.root)).ino, (await fs.stat(f.root + '.original')).ino);
  assert.equal(await f.registry.read('bootstrap-complete.json'), null); assert.equal(result.readyNotificationSent, false);
});
test('release barrier repeated prepare: original role rejects a second request and the owner leaves the lease unreleased', async t => {
  const f = await startupFixture(t); let injected = false, duplicateRejected = false, releases = 0, rows;
  const unlock = f.registry.unlock;
  f.registry.unlock = async function(lock) { if (lock.kind === 'execution') releases++; return unlock.call(this, lock); };
  rows = installReleaseWire(f, { beforeSend: async row => {
    if (!injected && row.role === 'guard' && row.action === 'prepare-registration-release') {
      injected = true;
      const input = rows.find(r => r.role === 'controller' && r.action === 'prepare-registration-release').input;
      await assert.rejects(controlBarrierRequest(path.join(f.directory, 'controller-control.sock'), f.workspace.token,
        'prepare-registration-release', input)); duplicateRejected = true;
    }
  } });
  const result = await f.startup({ registrationReleaseCoordination: true }).start();
  assert.equal(duplicateRejected, true); assert.equal(result.status, 'unverified'); assert.equal(releases, 0);
  assert.ok(await f.registry.read('lease.json')); assert.equal(await f.registry.read('bootstrap-complete.json'), null);
});
