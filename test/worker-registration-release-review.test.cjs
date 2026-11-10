'use strict';
// Executable evidence for a proposed release barrier, not its implementation.
// Exercise existing production scope/finish/receipt order with real local files.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { nativeLaunchScope } = require('../src/worker-submission.cjs');

test('release review: complete ledger and released lease precede proof; no future proof can gate release', async t => {
  const f = await startupFixture(t), unlock = f.registry.unlock, observations = [];
  f.registry.unlock = async function(lock) {
    if (lock.kind !== 'execution') return unlock.call(this, lock);
    const ledger = await this.inspect(), issued = await this.read('bootstrap-issued.json');
    observations.push({ phase: 'before-unlock', ledgerComplete: ledger.execution?.state === 'complete',
      exactLease: JSON.stringify(await this.read('lease.json')) === JSON.stringify(lock),
      issued: !!issued, proof: await this.read('bootstrap-complete.json') !== null });
    const result = await unlock.call(this, lock);
    observations.push({ phase: 'after-unlock', leaseAbsent: await this.read('lease.json') === null,
      proof: await this.read('bootstrap-complete.json') !== null }); return result;
  };
  const result = await f.startup().start();
  assert.equal(result.status, 'verified', JSON.stringify(result));
  assert.deepEqual(observations, [
    { phase: 'before-unlock', ledgerComplete: true, exactLease: true, issued: true, proof: false },
    { phase: 'after-unlock', leaseAbsent: true, proof: false }
  ]);
  assert.equal((await f.registry.read('bootstrap-complete.json')).registered, true);
  assert.equal((await f.registry.read('launch-status.json')).phase, 'registering');
  assert.equal(result.controllerAdmitted, false); assert.equal(result.readyNotificationSent, false);
  assert.equal(result.deploymentReady, false);
});

test('release review: deleting an open lease never authorizes a replacement or mutates its evidence', async t => {
  const f = await startupFixture(t), result = await f.startup().start();
  assert.equal(result.status, 'verified', JSON.stringify(result));
  const file = path.join(f.directory, 'lease.json'), target = path.join(f.directory, 'preserved-release-evidence.json');
  const initial = JSON.stringify({ version: 2, kind: 'execution', leaseId: crypto.randomUUID() });
  await fs.writeFile(target, 'preserved evidence', { mode: 0o600 });
  for (const replacement of ['absent', 'same-bytes', 'unknown-lease', 'symlink']) {
    await fs.writeFile(file, initial, { mode: 0o600 });
    const original = fs.open; let injected = false, oldIdentity, namedIdentity;
    const installed = fs.open = async function(name, ...args) {
      const h = await Reflect.apply(original, this, [name, ...args]);
      if (name !== file || injected) return h;
      injected = true; const stat = h.stat.bind(h), before = await stat(); oldIdentity = before.ino;
      h.stat = async (...args) => {
        await fs.unlink(file);
        if (replacement === 'same-bytes') await fs.writeFile(file, initial, { mode: 0o600 });
        if (replacement === 'unknown-lease') await fs.writeFile(file, JSON.stringify({ version: 2, kind: 'mutation', leaseId: crypto.randomUUID() }), { mode: 0o600 });
        if (replacement === 'symlink') await fs.symlink(target, file);
        if (replacement !== 'absent') namedIdentity = (await fs.lstat(file)).ino;
        return stat(...args); // actual retained descriptor, actual nlink=0
      };
      return h;
    };
    try {
      await assert.rejects(nativeLaunchScope(f.registry, { role: 'controller', allowBound: true, registrationView: true }), error => {
        assert.equal(error.code, 'WORKER_NATIVE_SCOPE_CHANGED');
        assert.deepEqual(error.leaseObservation, { point: 'STAT', check: 'LINKS' }); return true;
      });
    } finally { if (fs.open === installed) fs.open = original; }
    assert.equal(injected, true);
    if (replacement === 'absent') await assert.rejects(fs.lstat(file), error => error.code === 'ENOENT');
    else {
      const before = await fs.lstat(file); assert.equal(before.ino, namedIdentity); assert.notEqual(namedIdentity, oldIdentity);
      if (replacement === 'symlink') assert.equal(await fs.readlink(file), target);
      else {
        const content = await fs.readFile(file, 'utf8');
        if (replacement === 'same-bytes') assert.equal(content, initial);
        else assert.equal(JSON.parse(content).kind, 'mutation');
      }
      // The existing production reader did not unlink/overwrite the replacement.
      assert.equal((await fs.lstat(file)).ino, namedIdentity); await fs.unlink(file);
    }
    assert.equal(await fs.readFile(target, 'utf8'), 'preserved evidence');
    assert.equal(await f.registry.read('bootstrap-complete.json') !== null, true);
  }
  assert.equal((await f.registry.read('launch-status.json')).phase, 'registering');
});
