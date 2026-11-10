'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto'), http = require('node:http');
const { terminalFixture } = require('./fixtures/worker-terminal-fixture.cjs');
const { withPausedLeaseWrite } = require('./fixtures/worker-terminal-publication.cjs');
const { processIdentity } = require('../src/worker-prototype.cjs');
const { captureTerminalReviewAnchor, inspectTerminalExecution } = require('../src/worker-terminal-review.cjs');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const eventFor = x => ({ eventId: crypto.randomUUID(), executionId: x.executionId, reason: 'stop' });
async function request(f, role, body) {
  const offer = JSON.parse(await fs.readFile(path.join(f.directory, 'terminal-offer-v1.json')));
  return new Promise((resolve, reject) => {
    const req = http.request({ socketPath: path.join(f.directory, `terminal-${role}-v1.sock`), path: '/terminal', method: 'POST',
      headers: { authorization: 'Bearer ' + offer.capability, 'content-type': 'application/json' } }, res => {
      res.resume(); res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject); req.end(JSON.stringify(body));
  });
}
for (const invalid of ['', '{']) test(`terminal publication: legacy uncoordinated ${invalid ? 'truncated' : 'empty'} writer is still refused`, async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  const lease = { version: 2, kind: 'terminal-execution', executionId: x.executionId, leaseId: crypto.randomUUID(), owner: await processIdentity() };
  // Direct legacy writer, never a production bypass option for run().
  const observed = await withPausedLeaseWrite(f, async () => {
    const h = await fs.open(path.join(f.directory, 'lease.json'), require('node:fs').constants.O_WRONLY | require('node:fs').constants.O_CREAT | require('node:fs').constants.O_EXCL, 0o600);
    try { await h.writeFile(JSON.stringify(lease)); await h.sync(); } finally { await h.close(); }
  }, { invalid });
  assert.equal(observed.intercepted, true);
  assert.deepEqual(observed.diagnostics.failure, { version: 1, reason: 'PRIVATE_STATE_INVALID', privateState: { kind: 'LEASE', check: 'JSON' } });
  assert.deepEqual(f.calls, []); assert.deepEqual(await f.registry.read('lease.json'), lease);
});
for (const invalid of ['', '{']) test(`terminal publication: paired pause protects real ${invalid ? 'truncated' : 'empty'} lease and atomic ledger publication`, async t => {
  const f = await terminalFixture(t), x = await f.prepare(), anchor = await captureTerminalReviewAnchor({ registry: f.registry });
  const event = eventFor(x);
  const observed = await withPausedLeaseWrite(f, () => x.run(x.permit, event), { invalid, during: async () => {
    assert.deepEqual(f.publications.map(p => [p.role, p.kind]), [['controller', 'publish-prepare'], ['guard', 'publish-prepare']]);
    await pause(300); // At least two real watchdog ticks see the incomplete publication.
    assert.deepEqual(f.failures, { controller: null, guard: null }); assert.deepEqual(f.calls, []);
    for (const role of ['controller', 'guard']) assert.equal(f.children[role].child.exitCode, null);
  } });
  assert.equal(observed.result.status, 'stopped', JSON.stringify({ result: observed.result, failures: f.failures }));
  assert.deepEqual(f.publications.map(p => [p.role, p.kind]), [['controller', 'publish-prepare'], ['guard', 'publish-prepare'], ['controller', 'publish-finish'], ['guard', 'publish-finish']]);
  assert.equal(new Set(f.publications.map(p => p.publicationHash)).size, 1);
  await f.children.guard.exited; assert.equal((await x.observeClosed(x.permit)).verified, true);
  const review = await inspectTerminalExecution({ directory: f.directory, anchor, event });
  assert.equal(review.phase, 'closed-recorded'); assert.equal(review.actionsAllowed, false);
});
for (const [role, kind] of [['controller', 'publish-prepare'], ['guard', 'publish-prepare'], ['controller', 'publish-finish'], ['guard', 'publish-finish']]) {
  test(`terminal publication: lost ${role} ${kind} ACK never notifies, retries or unlocks`, async t => {
    const f = await terminalFixture(t), x = await f.prepare(), anchor = await captureTerminalReviewAnchor({ registry: f.registry }), event = eventFor(x);
    await f.dropPublicationAck(role, kind);
    const result = await x.run(x.permit, event); assert.equal(result.status, 'not-started'); assert.deepEqual(f.calls, []);
    assert.equal(result.failureStage, kind === 'publish-prepare' ? 'publication-prepare' : 'publication-finish');
    const lease = await f.registry.read('lease.json'); assert.equal(!!lease, kind === 'publish-finish');
    assert.equal(f.publications.filter(p => p.role === role && p.kind === kind).length, 1);
    assert.deepEqual(await x.run(x.permit, event), result); assert.deepEqual(f.calls, []);
    const review = await inspectTerminalExecution({ directory: f.directory, anchor, event });
    assert.equal(review.phase, 'not-started', JSON.stringify(review)); assert.equal(review.failureStage, result.failureStage);
    assert.deepEqual(await f.registry.read('lease.json'), lease);
    await Promise.race([Promise.all(['controller', 'guard'].map(r => f.children[r].exited)), pause(5500).then(() => { throw new Error('ACK_FAILURE_NOT_CLOSED'); })]);
  });
}
for (const kind of ['notify', 'arm', 'publish-prepare', 'publish-finish']) test(`terminal publication: paused role rejects ${kind} with missing or conflicting publication`, async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  const observed = await withPausedLeaseWrite(f, () => x.run(x.permit, eventFor(x)), { during: async () => {
    assert.equal(await request(f, 'guard', { version: 1, executionId: x.executionId, kind }), 409);
    await f.children.guard.exited; assert.deepEqual(f.calls, []);
  } });
  assert.equal(observed.result.status, 'not-started'); assert.deepEqual(f.calls, []); assert.ok(await f.registry.read('lease.json'));
});
test('terminal publication: unknown lease before prepare is preserved without publishing or actions', async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  const lease = { version: 2, kind: 'mutation', leaseId: crypto.randomUUID(), owner: await processIdentity() };
  await fs.writeFile(path.join(f.directory, 'lease.json'), JSON.stringify(lease), { mode: 0o600 });
  assert.equal((await x.run(x.permit, eventFor(x))).status, 'not-started');
  assert.deepEqual(f.publications, []); assert.deepEqual(f.calls, []); assert.deepEqual(await f.registry.read('lease.json'), lease);
});
test('terminal publication: partial write failure preserves evidence and both roles close within original publication budget', async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  const observed = await withPausedLeaseWrite(f, () => x.run(x.permit, eventFor(x)), { invalid: '{', during: async () => { throw new Error('INJECTED_WRITE_FAILURE'); } });
  assert.equal(observed.result.status, 'not-started'); assert.equal(observed.result.failureStage, 'lease'); assert.deepEqual(f.calls, []);
  assert.equal(await fs.readFile(path.join(f.directory, 'lease.json'), 'utf8'), '{');
  await Promise.race([Promise.all(['controller', 'guard'].map(r => f.children[r].exited)), pause(5500).then(() => { throw new Error('PAUSE_NOT_CLOSED'); })]);
});
for (const clock of ['wall', 'mono', 'both']) test(`terminal publication: ${clock} clock cutoff during write blocks finish and all actions`, async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  const observed = await withPausedLeaseWrite(f, () => x.run(x.permit, eventFor(x)), { during: async () => {
    if (clock === 'both') f.advance(5001); else f.rollback(clock);
  } });
  assert.equal(observed.result.status, 'not-started'); assert.deepEqual(f.calls, []);
  assert.equal(f.publications.filter(p => p.kind === 'publish-finish').length, 0);
});
test('terminal publication: ordinary complete publication reaches the intended READY rejection with matching failure evidence', async t => {
  const f = await terminalFixture(t), x = await f.prepare(), anchor = await captureTerminalReviewAnchor({ registry: f.registry }); f.flags.rejectReady = true;
  const event = eventFor(x), result = await x.run(x.permit, event);
  assert.equal(result.failureStage, 'ready-observation', JSON.stringify({ result, failures: f.failures }));
  assert.equal(result.failure.reason, 'READY_UNVERIFIED'); assert.deepEqual(f.calls, ['notify', 'observe-ready']);
  const review = await inspectTerminalExecution({ directory: f.directory, anchor, event }); assert.deepEqual(review.failure, result.failure);
  assert.equal(review.phase, 'not-started'); assert.ok(await f.registry.read('lease.json'));
});

for (const mutation of ['proof', 'lease', 'ledger', 'claim']) test(`terminal publication: ${mutation} changed while paused is never accepted as the original publication`, async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  const observed = await withPausedLeaseWrite(f, () => x.run(x.permit, eventFor(x)), { during: async () => {
    const names = { proof: 'native-registration-commit.json', lease: 'lease.json', ledger: 'ledger.json', claim: 'terminal-claim-v1.json' };
    const file = path.join(f.directory, names[mutation]);
    if (mutation === 'proof') {
      const value = JSON.parse(await fs.readFile(file)); value.unowned = true; await fs.writeFile(file, JSON.stringify(value));
    } else if (mutation === 'ledger') {
      const value = JSON.parse(await fs.readFile(file)); value.entries.find(e => e.role === 'worker').state = 'retired'; await fs.writeFile(file, JSON.stringify(value));
    } else if (mutation === 'claim') {
      const value = JSON.parse(await fs.readFile(file)); value.eventId = crypto.randomUUID(); await fs.writeFile(file, JSON.stringify(value));
    } else {
      // Atomic replacement leaves our real writer holding the now-unlinked file.
      const temp = file + '.unknown'; await fs.writeFile(temp, JSON.stringify({ unknown: true }), { mode: 0o600 }); await fs.rename(temp, file);
    }
  } });
  assert.equal(observed.result.status, 'not-started'); assert.deepEqual(f.calls, []);
  assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
  if (mutation === 'lease') assert.deepEqual(await f.registry.read('lease.json'), { unknown: true });
});
test('terminal publication: concurrent conflicting requests while paused cannot execute or recover the gate', async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  const observed = await withPausedLeaseWrite(f, () => x.run(x.permit, eventFor(x)), { during: async () => {
    const body = { version: 1, executionId: x.executionId, kind: 'notify' };
    const replies = await Promise.allSettled([request(f, 'guard', body), request(f, 'guard', body)]);
    assert.ok(replies.every(r => r.status === 'rejected' || [403, 409].includes(r.value)));
    await f.children.guard.exited;
  } });
  assert.equal(observed.result.status, 'not-started'); assert.deepEqual(f.calls, []);
});

for (const mutation of ['unfinished', 'wrong-event', 'wrong-lease', 'extended-deadline']) test(`terminal publication: finish fully validates ${mutation} instead of trusting a prepare ACK`, async t => {
  const f = await terminalFixture(t), x = await f.prepare();
  const observed = await withPausedLeaseWrite(f, () => x.run(x.permit, eventFor(x)), { invalid: '{', during: async () => {
    const original = f.publicationRequests.find(p => p.role === 'guard' && p.request.kind === 'publish-prepare'); assert.ok(original);
    const body = structuredClone(original.request); body.kind = 'publish-finish';
    if (mutation === 'wrong-event') body.publication.event.eventId = crypto.randomUUID();
    else if (mutation === 'wrong-lease') body.publication.leaseId = crypto.randomUUID();
    else if (mutation === 'extended-deadline') body.publication.publishUntil += 1;
    assert.equal(await request(f, 'guard', body), 409); await f.children.guard.exited;
    assert.deepEqual(f.calls, []);
  } });
  assert.equal(observed.result.status, 'not-started'); assert.deepEqual(f.calls, []);
});

test('terminal publication: closed stderr and a throwing observer cannot bypass paused failure cleanup', async t => {
  const f = await terminalFixture(t), x = await f.prepare(); await f.failRefusalObservers('guard');
  const observed = await withPausedLeaseWrite(f, () => x.run(x.permit, eventFor(x)), { during: async () => {
    assert.equal(await request(f, 'guard', { version: 1, executionId: x.executionId, kind: 'notify' }), 409);
    await f.children.guard.exited;
    await assert.rejects(fs.lstat(path.join(f.directory, 'terminal-guard-v1.sock')), { code: 'ENOENT' });
  } });
  assert.equal(observed.result.status, 'not-started'); assert.deepEqual(f.calls, []); assert.ok(await f.registry.read('lease.json'));
});

for (const name of ['lease.json', 'terminal-claim-v1.json']) for (const value of [null, false, 0]) {
  test(`terminal publication: existing ${name} containing ${JSON.stringify(value)} is never treated as an absent path`, async t => {
    const f = await terminalFixture(t), x = await f.prepare(), file = path.join(f.directory, name);
    await fs.writeFile(file, JSON.stringify(value), { mode: 0o600 });
    const before = await fs.lstat(file), result = await x.run(x.permit, eventFor(x));
    assert.equal(result.status, 'not-started'); assert.deepEqual(f.calls, []); assert.deepEqual(f.publications, []);
    assert.equal(await fs.readFile(file, 'utf8'), JSON.stringify(value)); assert.equal((await fs.lstat(file)).ino, before.ino);
  });
}
test('terminal publication: an unknown FIFO lease is rejected with nonblocking reads and retained', async t => {
  const f = await terminalFixture(t), x = await f.prepare(), file = path.join(f.directory, 'lease.json');
  const { constants } = require('node:fs');
  assert.equal(require('node:child_process').spawnSync('mkfifo', ['-m', '600', file]).status, 0);
  const open = fs.open; let nonblocking = false;
  fs.open = async (name, flags, ...args) => {
    if (name === file) { nonblocking = !!(flags & constants.O_NONBLOCK); if (!nonblocking) throw new Error('BLOCKING_FIFO_OPEN_REFUSED_BY_TEST'); }
    return open(name, flags, ...args);
  };
  let result; try { result = await x.run(x.permit, eventFor(x)); } finally { fs.open = open; }
  assert.equal(nonblocking, true); assert.equal(result.status, 'not-started'); assert.deepEqual(f.calls, []); assert.deepEqual(f.publications, []);
  assert.equal((await fs.lstat(file)).isFIFO(), true);
});
