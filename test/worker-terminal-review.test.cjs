'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { fork } = require('node:child_process');
const { inspectTerminalExecution, captureTerminalReviewAnchor } = require('../src/worker-terminal-review.cjs');
const { recordsFixture, hash } = require('./fixtures/worker-terminal-review-records.cjs');
const { terminalFixture } = require('./fixtures/worker-terminal-fixture.cjs');
const facts = r => { assert.equal(r.readOnly, true); for (const k of ['actionsAllowed', 'permitReconstructed', 'executionVerified', 'nativeEvidence', 'deploymentReady']) assert.equal(r[k], false); };
const inspect = f => inspectTerminalExecution({ directory: f.directory, anchor: f.anchor, event: f.event });
async function fingerprints(directory) {
  const out = {};
  for (const n of await fs.readdir(directory)) {
    const p = path.join(directory, n);
    let st;
    // A role socket may disappear between readdir and lstat; only regular
    // files participate in the fingerprint comparison.
    try { st = await fs.lstat(p); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    if (st.isFile()) out[n] = { hash: hash(await fs.readFile(p)), ino: st.ino, size: st.size, mode: st.mode, mtime: st.mtimeMs, ctime: st.ctimeMs };
  }
  return out;
}
for (const [name, setup, phase] of [
  ['unused', null, 'prepared'], ['claim without result', 'claimed', 'claimed-incomplete'],
  ['stopped without external close', 'stopped', 'stopped-awaiting-close'], ['finish before release', 'finished', 'release-unverified'], ['closed recorded', 'closed', 'closed-recorded']
]) test(`terminal review records: ${name} is classified without writes or authority`, async t => {
  const f = await recordsFixture(t); if (setup) await f[setup](); const before = await fingerprints(f.directory);
  const r = await inspect(f); assert.equal(r.status, 'observed', JSON.stringify(r)); assert.equal(r.phase, phase); facts(r);
  assert.equal(r.recordedCompletion, phase === 'closed-recorded'); assert.equal(r.ownerState, 'alive');
  assert.deepEqual(await fingerprints(f.directory), before); assert.equal(r.requestCorrelation, 'event-hash-checked');
  assert.ok(!JSON.stringify(r).includes(f.directory)); assert.ok(!JSON.stringify(r).includes('capability'));
});
for (const status of ['not-started', 'unknown']) test(`terminal review records: ${status} is not silently turned into stopped`, async t => {
  const f = await recordsFixture(t); await f.claimed();
  await f.write('terminal-result-v1.json', { ...f.common, status, notifyAttempted: false, readyObserved: false, controllerExitVerified: false,
    workerExitVerified: false, actionMayHaveCompleted: status === 'unknown', failureStage: 'notify' });
  const r = await inspect(f); assert.equal(r.phase, status === 'unknown' ? 'action-unknown' : 'not-started', JSON.stringify(r)); facts(r);
});
test('terminal review records: pre-claim refusal and unrelated lease remain distinct and untouched', async t => {
  const f = await recordsFixture(t), lease = { arbitrary: 'unowned' };
  await f.write('lease.json', lease); await f.write('terminal-result-v1.json', { ...f.common, status: 'not-started', notifyAttempted: false,
    readyObserved: false, controllerExitVerified: false, workerExitVerified: false, actionMayHaveCompleted: false, failureStage: 'armed' });
  const r = await inspect(f); assert.equal(r.phase, 'not-started'); assert.equal(r.leaseState, 'unrelated-held');
  assert.ok(r.findings.includes('UNKNOWN_LEASE_PRESERVED')); assert.deepEqual(JSON.parse(await fs.readFile(path.join(f.directory, 'lease.json'))), lease);
});
for (const mutation of ['wrong-event', 'wrong-execution', 'false-ready', 'worker-before-controller', 'result-without-claim', 'closed-without-finish',
  'closed-with-lease', 'closed-live-generation', 'claim-too-late', 'claim-wrong-hash', 'changed-immutable', 'unknown-field', 'wrong-version', 'missing-result', 'finish-facts-drift'])
  test(`terminal review records: ${mutation} cannot become a valid completion`, async t => {
    const f = await recordsFixture(t); await f.closed();
    if (mutation === 'wrong-event') f.event.eventId = crypto.randomUUID();
    else if (mutation === 'wrong-execution') f.data['terminal-result-v1.json'].executionId = crypto.randomUUID();
    else if (mutation === 'false-ready') f.data['terminal-closed-v1.json'].readyObserved = false;
    else if (mutation === 'worker-before-controller') f.data['terminal-result-v1.json'].controllerExitVerified = false;
    else if (mutation === 'result-without-claim') { await fs.unlink(path.join(f.directory, 'terminal-claim-v1.json')); delete f.data['terminal-claim-v1.json']; }
    else if (mutation === 'closed-without-finish') { await fs.unlink(path.join(f.directory, 'terminal-finish-v1.json')); delete f.data['terminal-finish-v1.json']; }
    else if (mutation === 'closed-with-lease') f.data['lease.json'] = { unknown: true };
    else if (mutation === 'closed-live-generation') f.data['ledger.json'].entries[0].state = 'bound';
    else if (mutation === 'claim-too-late') f.data['terminal-claim-v1.json'].until = Date.parse(f.data['launch-owner.json'].context.deadline) + 60001;
    else if (mutation === 'claim-wrong-hash') f.data['terminal-claim-v1.json'].requestHash = '0'.repeat(64);
    else if (mutation === 'changed-immutable') f.data['native-guard-request.json'] = { swapped: true };
    else if (mutation === 'unknown-field') f.data['terminal-result-v1.json'].command = 'SECRET';
    else if (mutation === 'wrong-version') f.data['terminal-result-v1.json'].version = 999;
    else if (mutation === 'missing-result') { await fs.unlink(path.join(f.directory, 'terminal-result-v1.json')); delete f.data['terminal-result-v1.json']; }
    else f.data['terminal-finish-v1.json'].actionMayHaveCompleted = false;
    for (const [n, v] of Object.entries(f.data)) await f.write(n, v);
    const r = await inspect(f); assert.equal(r.status, 'unverified', JSON.stringify(r)); assert.equal(r.recordedCompletion, false); facts(r);
    assert.ok(!JSON.stringify(r).includes('SECRET'));
  });
for (const invalid of ['mode', 'symlink', 'hardlink', 'oversize', 'invalid-json', 'fifo']) test(`terminal review IO: ${invalid} is bounded and refused`, async t => {
  const f = await recordsFixture(t); await f.stopped(); const p = path.join(f.directory, 'terminal-result-v1.json');
  if (invalid === 'mode') await fs.chmod(p, 0o640);
  else if (invalid === 'symlink') { await fs.rename(p, p + '.saved'); await fs.symlink(p + '.saved', p); }
  else if (invalid === 'hardlink') await fs.link(p, p + '.linked');
  else if (invalid === 'oversize') await fs.writeFile(p, 'x'.repeat(4097));
  else if (invalid === 'invalid-json') await fs.writeFile(p, '{');
  else { await fs.unlink(p); await require('node:util').promisify(require('node:child_process').execFile)('/usr/bin/mkfifo', ['-m', '600', p]); }
  const r = await inspect(f); assert.equal(r.status, 'unverified'); facts(r);
});
test('terminal review IO: a real record replacement between snapshots is rejected without retry', async t => {
  const f = await recordsFixture(t); await f.stopped(); const open = fs.open; let reads = 0;
  fs.open = async (p, ...args) => {
    if (p === path.join(f.directory, 'terminal-result-v1.json') && ++reads === 2) {
      const temp = p + '.next'; await fs.writeFile(temp, JSON.stringify({ ...f.common, actionMayHaveCompleted: false }), { mode: 0o600 }); await fs.rename(temp, p);
    }
    return open(p, ...args);
  };
  let r; try { r = await inspect(f); } finally { fs.open = open; }
  assert.equal(r.code, 'SNAPSHOT_CHANGED'); assert.equal(reads, 2); facts(r);
});
test('terminal review IO: every open is read-only, errors leak no raw paths or content', async t => {
  const f = await recordsFixture(t), open = fs.open, c = require('node:fs').constants; let opened = 0;
  fs.open = async (p, flags, ...rest) => { assert.equal(flags & (c.O_WRONLY | c.O_RDWR | c.O_CREAT | c.O_TRUNC | c.O_APPEND), 0); opened++; return open(p, flags, ...rest); };
  try { assert.equal((await inspect(f)).phase, 'prepared'); } finally { fs.open = open; }
  assert.ok(opened > 0);
  const r = await inspectTerminalExecution({ directory: '/SECRET_PATH', anchor: f.anchor });
  assert.equal(r.status, 'unverified'); assert.ok(!JSON.stringify(r).includes('SECRET_PATH'));
});
test('terminal review IO: swapped directory, invalid anchor and root drift never grant permission', async t => {
  const f = await recordsFixture(t), anchor = structuredClone(f.anchor); anchor.directoryIdentity.ino = '1';
  assert.equal((await inspectTerminalExecution({ directory: f.directory, anchor })).code, 'DIRECTORY_CHANGED');
  assert.equal((await inspectTerminalExecution({ directory: f.directory, anchor: { ...f.anchor, capability: 'SECRET' } })).status, 'unverified');
  await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 });
  const r = await inspect(f); assert.equal(r.rootState, 'changed'); assert.ok(r.findings.includes('PROJECT_ROOT_NOT_CONFIRMED')); facts(r);
});
async function separate(query) {
  const child = fork(path.join(__dirname, 'fixtures/worker-terminal-review-process.cjs'), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => { child.kill(); reject(new Error('OBSERVER_TIMEOUT')); }, 5000);
      child.once('message', resolve); child.once('error', reject); child.once('exit', code => { if (code) reject(new Error('OBSERVER_FAILED')); }); child.send(query);
    });
  } finally { clearTimeout(timer); await new Promise(resolve => { if (child.exitCode !== null || child.signalCode !== null) resolve(); else child.once('exit', resolve); }); }
}
for (const mode of ['normal', 'lost-ack', 'release-failure']) test(`terminal review integration: independent observer agrees with owner progress for ${mode}`, async t => {
  const f = await terminalFixture(t), x = await f.prepare(), anchor = await captureTerminalReviewAnchor({ registry: f.registry });
  const q = { executionId: x.executionId, eventId: crypto.randomUUID(), reason: 'stop' }, input = { directory: f.directory, anchor, event: q };
  let r = await separate(input); assert.equal(r.phase, 'prepared', JSON.stringify(r)); facts(r);
  if (mode === 'lost-ack') await f.dropNotifyAck();
  const result = await x.run(x.permit, q), before = await fingerprints(f.directory);
  r = await separate(input); assert.equal(r.phase, mode === 'lost-ack' ? 'not-started' : 'stopped-awaiting-close', JSON.stringify(r));
  assert.equal(r.recordedFacts.readyObserved, result.readyObserved); assert.deepEqual(await fingerprints(f.directory), before);
  if (mode !== 'lost-ack') {
    await f.children.guard.exited;
    if (mode === 'release-failure') f.registry.unlock = async () => { throw new Error('RELEASE_UNCERTAIN'); };
    const close = await x.observeClosed(x.permit); r = await separate(input);
    assert.equal(r.phase, mode === 'normal' ? 'closed-recorded' : 'release-unverified', JSON.stringify(r));
    assert.equal(r.recordedCompletion, close.verified); facts(r);
  }
  const calls = [...f.calls]; await separate(input); assert.deepEqual(f.calls, calls);
});
test('terminal review integration: original owner death is observable without acquiring or clearing its lease', async t => {
  const { processIdentity } = require('../src/worker-prototype.cjs');
  const child = fork(path.join(__dirname, 'fixtures/worker-terminal-review-owner.cjs'), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  const exited = new Promise(resolve => child.once('exit', resolve)); let info;
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exited;
    if (!info) return;
    for (const expected of info.identities) {
      try { const p = await processIdentity(expected.pid); if (p.bootId === expected.bootId && p.startTime === expected.startTime && !['Z', 'X'].includes(p.state)) process.kill(expected.pid, 'SIGKILL'); }
      catch (e) { if (!['ENOENT', 'ESRCH'].includes(e.code)) throw e; }
    }
    for (let i = 0; i < 40; i++) {
      const live = await Promise.all(info.identities.map(async expected => { try { const p = await processIdentity(expected.pid); return p.startTime === expected.startTime && !['Z', 'X'].includes(p.state); } catch { return false; } }));
      if (!live.some(Boolean)) { await fs.rm(path.dirname(info.directory), { recursive: true, force: true }); return; }
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    throw new Error('REVIEW_CLEANUP_UNVERIFIED');
  });
  info = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('REVIEW_OWNER_SETUP_TIMEOUT')), 20000);
    child.once('message', m => { clearTimeout(timer); if (m.kind === 'review-owner-ready') resolve(m); else reject(new Error('REVIEW_OWNER_SETUP_FAILED')); });
    child.once('exit', () => { clearTimeout(timer); reject(new Error('REVIEW_OWNER_SETUP_EXIT')); });
  });
  child.kill('SIGKILL'); await exited; await new Promise(resolve => setTimeout(resolve, 200));
  const before = await fingerprints(info.directory), r = await separate({ directory: info.directory, anchor: info.anchor });
  assert.equal(r.status, 'observed', JSON.stringify(r)); assert.equal(r.ownerState, 'exited'); assert.equal(r.leaseState, 'original-held');
  assert.equal(r.phase, 'claimed-incomplete'); assert.ok(r.findings.includes('ORIGINAL_OWNER_NOT_CONFIRMED_ALIVE')); facts(r);
  assert.deepEqual(await fingerprints(info.directory), before);
});
for (const value of [null, false, 0, '', []]) test(`terminal review records: present ${JSON.stringify(value)} record is invalid rather than absent`, async t => {
  const f = await recordsFixture(t); await f.write('terminal-result-v1.json', value);
  const r = await inspect(f); assert.equal(r.code, 'RECORD_SCHEMA_INVALID'); facts(r);
});
test('terminal review records: reboot identity differs even if the old owner PID no longer exists', async t => {
  const f = await recordsFixture(t), boot = crypto.randomUUID(), owner = f.data['launch-owner.json'];
  owner.owner.bootId = owner.clockAnchor.bootId = owner.context.bootId = boot;
  owner.owner.pid = 2147483647;
  await f.write('launch-owner.json', owner); f.data['ledger.json'].context = owner.context; await f.write('ledger.json', f.data['ledger.json']);
  f.anchor.immutableHashes['launch-owner.json'] = hash(owner); f.anchor.contextHash = hash(owner.context);
  const r = await inspect(f); assert.equal(r.status, 'observed', JSON.stringify(r)); assert.equal(r.ownerState, 'different-boot'); facts(r);
});
test('terminal review errors: hostile thrown fields are snapshotted once and cannot leak private text', async t => {
  const f = await recordsFixture(t); let reads = 0;
  const thrown = { get reviewCode() { return ++reads === 1 ? 'SNAPSHOT_CHANGED' : 'PRIVATE_SECRET'; } };
  const anchor = { get version() { throw thrown; } };
  const r = await inspectTerminalExecution({ directory: f.directory, anchor });
  assert.equal(r.code, 'SNAPSHOT_CHANGED'); assert.equal(reads, 1); assert.ok(!JSON.stringify(r).includes('PRIVATE_SECRET')); facts(r);
  assert.equal((await inspectTerminalExecution({ directory: f.directory, anchor: { get version() { throw null; } } })).code, 'READ_UNAVAILABLE');
});
test('terminal review evidence: new fixed failure summaries and old summary-free records are both readable', async t => {
  const f = await recordsFixture(t); await f.claimed();
  const result = { ...f.common, status: 'not-started', notifyAttempted: false, readyObserved: false,
    controllerExitVerified: false, workerExitVerified: false, actionMayHaveCompleted: false, failureStage: 'notify',
    failure: { version: 1, reason: 'IDENTITY_CHANGED' } };
  await f.write('terminal-result-v1.json', result); const r = await inspect(f);
  assert.equal(r.phase, 'not-started'); assert.deepEqual(r.failure, result.failure); facts(r);
  result.failure = { version: 1, reason: 'PRIVATE_STATE_INVALID', privateState: { kind: 'LEASE', check: 'JSON' }, arbitrary: 'SECRET' };
  await f.write('terminal-result-v1.json', result); const bad = await inspect(f);
  assert.equal(bad.status, 'unverified'); assert.ok(!JSON.stringify(bad).includes('SECRET'));
});
