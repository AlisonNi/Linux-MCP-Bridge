'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { nativeLaunchScope, UNPARSED_BINDING_LEASE } = require('../src/worker-submission.cjs');
const { createControlRefusalReporter, parseControlRefusal } = require('../src/worker-control-diagnostics.cjs');
const { observeRegistrationPublications, summarizeRegistrationTrace } = require('./fixtures/worker-registration-publications.cjs');
function diagnostic(error) {
  let line; createControlRefusalReporter('controller', x => { line = x.trimEnd(); }).report('poll', 'paused', error);
  return parseControlRefusal(line);
}
test('registration stability: real unlinked lease descriptor remains refused with precise safe evidence', async t => {
  const f = await startupFixture(t); f.observers.push(observeRegistrationPublications(f));
  const result = await f.startup().start();
  assert.equal(result.status, 'verified', JSON.stringify(result));
  const file = path.join(f.directory, 'lease.json'), original = fs.open;
  // No fake stat/identity. Retain an actual descriptor, unlink its actual file,
  // then let the unchanged production scope observe its real zero link count.
  await fs.writeFile(file, '{}', { mode: 0o600 }); let injected = false;
  const wrapper = fs.open = async function(name, ...args) {
    const h = await Reflect.apply(original, this, [name, ...args]);
    if (name === file && !injected) {
      injected = true; const stat = h.stat.bind(h);
      h.stat = async (...args) => { await fs.unlink(file); return stat(...args); };
    }
    return h;
  };
  try {
    await assert.rejects(nativeLaunchScope(f.registry, { role: 'controller', allowBound: true, registrationView: true }), error => {
      assert.equal(error.code, 'WORKER_NATIVE_SCOPE_CHANGED');
      const row = diagnostic(error); assert.equal(row.reason, 'ENTRY_SCOPE');
      assert.deepEqual(row.leaseObservation, { point: 'STAT', check: 'LINKS' }); return true;
    });
    assert.equal(injected, true);
  } finally { if (fs.open === wrapper) fs.open = original; }
  // Missing lease and incomplete JSON retain their original distinct meanings.
  assert.equal((await nativeLaunchScope(f.registry, { role: 'controller', allowBound: true, registrationView: true })).deniedLeaseSnapshot, null);
  await fs.writeFile(file, '', { mode: 0o600 });
  assert.equal((await nativeLaunchScope(f.registry, { role: 'controller', allowBound: true, registrationView: true })).deniedLeaseSnapshot, UNPARSED_BINDING_LEASE);
  await fs.unlink(file);
  for (const check of ['MODE', 'LINKS', 'SIZE']) {
    await fs.writeFile(file, check === 'SIZE' ? 'x'.repeat(65537) : '{}', { mode: 0o600 });
    if (check === 'MODE') await fs.chmod(file, 0o644);
    if (check === 'LINKS') await fs.link(file, file + '.extra');
    try {
      await assert.rejects(nativeLaunchScope(f.registry, { role: 'controller', allowBound: true, registrationView: true }), error => {
        assert.equal(error.code, 'WORKER_NATIVE_SCOPE_CHANGED');
        assert.deepEqual(diagnostic(error).leaseObservation, { point: 'STAT', check }); return true;
      });
    } finally { if (check === 'LINKS') await fs.unlink(file + '.extra'); await fs.unlink(file); }
  }
  const observations = summarizeRegistrationTrace(f.trace, f.traceDropped());
  assert.equal(observations.complete, true); assert.ok(observations.publicationObservations > 6);
  for (const file of ['request', 'state', 'ledger', 'issued', 'proof', 'lease'])
    assert.ok(f.trace.some(r => r.kind === 'registration-publication' && r.detail.file === file), file);
});
test('lease diagnostics: strict optional detail preserves old records and rejects unrelated or hostile fields', () => {
  const old = diagnostic({ code: 'WORKER_NATIVE_SCOPE_CHANGED' }); assert.equal(old.reason, 'ENTRY_SCOPE'); assert.ok(!old.leaseObservation);
  for (const check of ['TYPE', 'UID', 'MODE', 'LINKS', 'SIZE']) {
    const row = diagnostic({ code: 'WORKER_NATIVE_SCOPE_CHANGED', leaseObservation: { point: 'STAT', check } });
    assert.deepEqual(row.leaseObservation, { point: 'STAT', check });
    assert.ok(Object.isFrozen(row.leaseObservation));
    for (const change of [{ reason: 'CLOCK_BUDGET' }, { stateFile: { point: 'NAMED', check: 'MODE' } },
      { leaseObservation: { point: 'STAT', check, path: '/SECRET' } }, { leaseObservation: { point: 'READ', check } }])
      assert.equal(parseControlRefusal('LB_CONTROL_REFUSAL ' + JSON.stringify({ ...row, ...change })), null);
  }
  let reads = 0;
  const row = diagnostic({ code: 'WORKER_NATIVE_SCOPE_CHANGED', leaseObservation: { get point() { return ++reads === 1 ? 'STAT' : '/SECRET'; }, check: 'LINKS' } });
  assert.equal(reads, 1); assert.equal(row.leaseObservation.point, 'STAT');
  assert.ok(!JSON.stringify(diagnostic({ code: 'WORKER_NATIVE_SCOPE_CHANGED', get leaseObservation() { throw new Error('SECRET'); } })).includes('SECRET'));
});
test('trace correlation: last observed publication is not a claimed cause and missing evidence stays unknown', () => {
  const trace = [
    { sequence: 1, kind: 'registration-publication', detail: { file: 'ledger', phase: 'rename-finished' } },
    { sequence: 2, kind: 'refusal', role: 'controller', detail: { reason: 'ENTRY_SCOPE' } },
    { sequence: 3, kind: 'exit', role: 'controller' }, { sequence: 4, kind: 'startup-result' }
  ];
  const result = summarizeRegistrationTrace(trace, 1);
  assert.equal(result.complete, false); assert.equal(result.roles.controller.exitObservedBeforeStartupResult, true);
  assert.deepEqual(result.roles.controller.precedingPublication, { file: 'ledger', phase: 'rename-finished' });
  assert.equal(result.roles.guard.exitObservedBeforeStartupResult, null); assert.equal(result.roles.guard.firstRefusal, null);
});
test('publication observer: restoration and fixed-path filtering do not record arbitrary content', async () => {
  const original = { open: fs.open, rename: fs.rename, unlink: fs.unlink }, rows = [];
  const restore = observeRegistrationPublications({ directory: '/unused-synthetic', record: (...args) => rows.push(args) });
  try { await assert.rejects(fs.rename('/does-not-exist-secret', '/unused-synthetic/other-secret')); assert.deepEqual(rows, []); }
  finally { restore(); restore(); }
  for (const name of Object.keys(original)) assert.equal(fs[name], original[name]);
});
test('registration stability: original controller refusal precedes missing socket after a controlled real lease unlink', async t => {
  const f = await startupFixture(t); f.leaseRacePreload = true;
  f.observers.push(observeRegistrationPublications(f));
  let injected = false;
  const wait = (child, kind) => new Promise((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); child.off('message', message); child.off('exit', exit); };
    const message = value => { if (value?.kind === kind) { cleanup(); resolve(); } };
    const exit = () => { cleanup(); reject(new Error('FIXTURE_LEASE_ROLE_EXIT')); };
    const timer = setTimeout(() => { cleanup(); reject(new Error('FIXTURE_LEASE_MESSAGE_TIMEOUT')); }, 1000);
    child.on('message', message); child.once('exit', exit);
  });
  const lock = f.registry.lock, unlock = f.registry.unlock;
  f.registry.lock = async function(kind, ...args) {
    const result = await lock.call(this, kind, ...args);
    if (kind !== 'execution' || injected) return result;
    injected = true; const child = f.children.controller.child;
    const armed = wait(child, 'lease-race-armed'), held = wait(child, 'lease-race-held');
    held.catch(() => {}); // consumed also when the earlier arm fails
    child.send({ kind: 'lease-race-arm' }, () => {});
    await armed; await held; f.record('lease-descriptor-held', 'controller'); return result;
  };
  f.registry.unlock = async function(value) {
    const result = await unlock.call(this, value);
    if (value.kind !== 'execution' || !injected) return result;
    f.children.controller.child.send({ kind: 'lease-race-release' }, () => {});
    // Observe the original role closing itself; never delete its socket or kill
    // the role to manufacture MISSING. Original registration cutoff still applies.
    const until = Date.now() + 1000, socket = path.join(f.directory, 'controller-control.sock');
    while (true) {
      try { await fs.lstat(socket); }
      catch (error) { if (error.code === 'ENOENT') break; throw error; }
      if (Date.now() >= until) throw new Error('FIXTURE_LEASE_SOCKET_NOT_CLOSED');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    f.record('socket-close-observed', 'controller'); return result;
  };
  // Keep exercising the original strict path after v5 composition adopts the
  // barrier by default. The same real unlink must still refuse without it.
  const result = await f.startup({ registrationReleaseCoordination: false }).start(); f.record('startup-result', null, { registered: result.status === 'verified' });
  assert.equal(injected, true); assert.equal(result.status, 'unverified');
  assert.equal(result.readyNotificationSent, false); assert.equal(result.controllerAdmitted, false);
  assert.equal(result.registrationFailure.stage, 'finish-controls', JSON.stringify(result));
  assert.equal(result.registrationFailure.operation, 'socket-stat'); assert.equal(result.registrationFailure.cause, 'MISSING');
  // stderr is asynchronous relative to socket close; wait for its parsed line,
  // without changing any runtime request or performing another registration.
  const until = Date.now() + 500;
  while (!f.children.controller.diagnostic() && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 5));
  const row = f.children.controller.diagnostic();
  assert.equal(row.reason, 'ENTRY_SCOPE'); assert.equal(row.phase, 'paused');
  assert.deepEqual(row.leaseObservation, { point: 'STAT', check: 'LINKS' });
  const summary = summarizeRegistrationTrace(f.trace, f.traceDropped());
  assert.equal(summary.roles.controller.firstRefusal.reason, 'ENTRY_SCOPE');
  assert.ok(f.trace.some(r => r.kind === 'registration-publication' && r.detail.file === 'lease' && r.detail.phase === 'unlink-finished'));
  assert.equal((await f.registry.inspect()).execution.state, 'complete');
  assert.equal(await f.registry.read('lease.json'), null);
});
