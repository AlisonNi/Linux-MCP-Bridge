'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
const { EventEmitter } = require('node:events');
const { LABELS, LEGACY_LABELS, createCostRecorder, parseCostSnapshot, installCostProbe, connectCostProbe } = require('./fixtures/worker-registration-cost.cjs');
const { parseArgs } = require('../scripts/registration-profile.cjs');
const { summarizeRegistrationSamples, runRegistrationComparison } = require('./fixtures/worker-registration-benchmark.cjs');
const { stopFixtureProcess } = require('./fixtures/worker-fixture-process.cjs');
function fixture() { let now = 1; return { recorder: createCostRecorder('guard', () => now), tick(n) { now += n; } }; }
test('cost recorder preserves return/error identity, nested inclusive counts and frozen snapshots', async () => {
  const f = fixture(), error = new Error('secret /home/private'); f.recorder.start();
  assert.equal(await f.recorder.measure('scope.validate', async () => {
    f.tick(1); return f.recorder.measure('state.read', async () => { f.tick(2); return 42; });
  }), 42);
  await assert.rejects(f.recorder.measure('ledger.read', async () => { f.tick(1); throw error; }), e => e === error);
  const r = f.recorder.stop();
  assert.equal(r.metrics['scope.validate'].totalUs, 3000); assert.equal(r.metrics['state.read'].totalUs, 2000);
  assert.equal(r.metrics['ledger.read'].failed, 1); assert.equal(r.metrics['ledger.read'].inFlight, 0);
  assert.ok(parseCostSnapshot(r)); assert.ok(Object.isFrozen(r.metrics['state.read']));
  f.tick(100); assert.equal(f.recorder.snapshot(), r); assert.equal(f.recorder.stop(), r);
  assert.throws(() => f.recorder.start(), /ALREADY_STARTED/); assert.ok(!JSON.stringify(r).includes('secret'));
});
test('inactive or unknown cost labels cannot affect an operation or emit arbitrary labels', async () => {
  const f = fixture(); await f.recorder.measure('state.read', async () => 1); f.recorder.start();
  assert.equal(await f.recorder.measure('secret /home/private', async () => 2), 2);
  assert.equal(f.recorder.stop().metrics['state.read'].calls, 0);
});
test('pending work is marked incomplete and late results never rewrite the stopped snapshot', async () => {
  const f = fixture(); let release; f.recorder.start();
  const work = f.recorder.measure('state.read', () => new Promise(resolve => { release = resolve; }));
  const stopped = f.recorder.stop(); assert.equal(stopped.metrics['state.read'].inFlight, 1);
  release(3); assert.equal(await work, 3); assert.equal(f.recorder.snapshot(), stopped);
  assert.equal(parseCostSnapshot(stopped).metrics['state.read'].inFlight, 1);
});
test('broken clocks, time reversal and saturation are diagnostic only', async () => {
  let t = 10; const r = createCostRecorder('controller', () => { if (t === null) throw new Error('secret'); return t; });
  r.start(); await r.measure('state.read', async () => { t = 1; });
  await r.measure('state.read', async () => { t = null; });
  await r.measure('ledger.read', async () => { t = 1e9; }); r.saturate();
  const s = r.stop(); assert.equal(s.elapsedUs, 60000000); assert.equal(s.saturated, true); assert.ok(parseCostSnapshot(s));
});
test('cost parser refuses private fields, hostile getters, bounds and forged rows', () => {
  const f = fixture(); f.recorder.start(); const valid = JSON.parse(JSON.stringify(f.recorder.stop()));
  for (const v of [null, [], { ...valid, token: 'secret' }, { ...valid, role: 'worker' }, { ...valid, elapsedUs: -1 },
    { ...valid, metrics: { ...valid.metrics, path: 'secret' } },
    { ...valid, metrics: { ...valid.metrics, 'state.read': { calls: 0, failed: 1, inFlight: 0, totalUs: 0, maxUs: 0 } } },
    { get role() { throw new Error('secret'); } }, 'x'.repeat(12289)]) assert.equal(parseCostSnapshot(v), null);
  assert.ok(parseCostSnapshot(JSON.stringify(valid))); assert.equal(LABELS.length, 55);
});
test('cost hooks preserve invalid-option refusal and fully restore fs/module functions', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), '.lb-cost-hooks-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const state = require('../src/worker-registration-state.cjs');
  const original = { open: fs.open, read: fs.readFile, factory: state.createPausedStateReader };
  const hook = installCostProbe({ directory, root: directory, role: 'guard' });
  t.after(() => hook.restore()); hook.recorder.start();
  const file = path.join(directory, 'launch-status.json'); await fs.writeFile(file, 'secret', { mode: 0o600 });
  const h = await fs.open(file, 'r'); await h.stat(); await h.read(Buffer.alloc(6), 0, 6, 0); await h.close();
  assert.throws(() => state.createPausedStateReader({ validate: null }), { code: 'WORKER_PAUSED_STATE_OPTIONS_INVALID' });
  const r = hook.recorder.stop(); assert.equal(r.metrics['state.open'].calls, 1); assert.equal(r.metrics['state.stat'].calls, 1);
  assert.equal(r.metrics['state.close'].calls, 1); assert.ok(!JSON.stringify(r).includes(file)); assert.ok(!JSON.stringify(r).includes('secret'));
  hook.restore(); hook.restore(); assert.equal(fs.open, original.open); assert.equal(fs.readFile, original.read);
  assert.equal(state.createPausedStateReader, original.factory);
});
test('cost hooks restore wrappers after original IO rejection without swallowing it', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), '.lb-cost-failure-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const before = fs.open, hook = installCostProbe({ directory, root: directory, role: 'controller' }); hook.recorder.start();
  try { await assert.rejects(fs.open(path.join(directory, 'ledger.json'), 'r'), { code: 'ENOENT' }); }
  finally { hook.restore(); }
  assert.equal(fs.open, before); assert.equal(hook.recorder.snapshot().metrics['ledger.open'].failed, 1);
});
test('IPC accepts only validated same-role snapshots and removes request listeners', async () => {
  class Child extends EventEmitter { connected = true; send(v, cb) { cb(); queueMicrotask(() => this.emit('message', { cost: v.cost === 'start' ? 'started' : 'snapshot', role: 'guard', snapshot })); } }
  const f = fixture(); f.recorder.start(); const snapshot = f.recorder.stop(), child = new Child(), probe = connectCostProbe(child, 'guard');
  child.emit('message', { cost: 'snapshot', role: 'guard', snapshot: { token: 'secret' } }); assert.equal(probe.latest(), null);
  await probe.start(); assert.equal(child.listenerCount('close'), 0); await probe.stop();
  assert.equal(child.listenerCount('close'), 0); assert.equal(probe.latest().role, 'guard');
});
test('IPC disconnect rejects pending capture without retaining timers/listeners', async () => {
  const child = new EventEmitter(); child.connected = true; child.send = () => {};
  const probe = connectCostProbe(child, 'controller'), request = probe.start(); child.emit('close');
  await assert.rejects(request, /CHANNEL_CLOSED/); assert.equal(child.listenerCount('close'), 0);
});
test('CLI rejects expensive, duplicated or arbitrary inputs before creating a fixture', async () => {
  assert.deepEqual(parseArgs(['--policy', 'v5', '--samples', '2', '--baseline']), { policy: 'v5', samples: 2, profile: false });
  for (const args of [['--samples', '3'], ['--policy', '/home/private'], ['--root', '/'], ['--baseline', '--baseline'], ['--samples']])
    assert.throws(() => parseArgs(args), /ARGUMENTS/);
  await assert.rejects(runRegistrationComparison({ samples: 3 }), /OPTIONS_INVALID/);
});
test('report summary never equates expiry observations with successful registration', async () => {
  const report = summarizeRegistrationSamples([{ policy: 'v5', scenario: 'short', handshakeAccepted: false, registrationVerified: false, deadlineClosed: true, passed: true,
    profiles: { controller: { token: 'secret' }, guard: null } }]);
  assert.equal(report[0].registrations, 0); assert.equal(report[0].handshakes, 0); assert.equal(report[0].deadlineClosures, 1);
  assert.ok(!JSON.stringify(report).includes('secret')); assert.equal(report[0].costs[0].available, 0);
  const cancelled = await runRegistrationComparison({ signal: AbortSignal.abort() }); assert.equal(cancelled.aborted, true);
  assert.equal(cancelled.results.length, 0); assert.equal(cancelled.passed, false);
});
test('fixture cleanup escalates only its owned child and reports an unclosed child', async () => {
  const signals = []; let resolve; const closed = new Promise(r => { resolve = r; });
  const child = { exitCode: null, signalCode: null, kill(signal) { signals.push(signal); if (signal === 'SIGKILL') { this.signalCode = signal; resolve(); } } };
  await stopFixtureProcess(child, closed, 5); assert.deepEqual(signals, ['SIGTERM', 'SIGKILL']);
  await assert.rejects(stopFixtureProcess({ exitCode: null, signalCode: null, kill() {} }, new Promise(() => {}), 5), /NOT_CLOSED/);
});

test('cost handle accounting is bounded by live descriptors rather than lifetime opens', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), '.lb-cost-handles-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const hook = installCostProbe({ directory, root: directory, role: 'guard' }); t.after(() => hook.restore());
  assert.throws(() => installCostProbe({ directory, root: directory, role: 'guard' }), /ALREADY_INSTALLED/);
  const file = path.join(directory, 'ledger.json'); await fs.writeFile(file, '{}', { mode: 0o600 }); hook.recorder.start();
  for (let i = 0; i < 260; i++) { const h = await fs.open(file); await h.stat(); await h.close(); }
  const r = hook.recorder.stop(); assert.equal(r.saturated, false);
  assert.equal(r.metrics['ledger.open'].calls, 260); assert.equal(r.metrics['ledger.close'].calls, 260);
});

test('CLI help and invalid arguments return before starting a synthetic workspace', () => {
  const { spawnSync } = require('node:child_process');
  const entry = require.resolve('../scripts/registration-profile.cjs');
  const help = spawnSync(process.execPath, [entry, '--help'], { encoding: 'utf8', timeout: 3000 });
  assert.equal(help.status, 0); assert.match(help.stdout, /Usage:/); assert.equal(help.stderr, '');
  const bad = spawnSync(process.execPath, [entry, '--root', '/home/private'], { encoding: 'utf8', timeout: 3000 });
  assert.equal(bad.status, 2); assert.ok(!bad.stderr.includes('/home/private')); assert.equal(bad.stdout, '');
});

test('IPC synchronous send failure releases its pending request immediately', async () => {
  const child = new EventEmitter(); child.connected = true; child.send = () => { throw new Error('secret channel error'); };
  const probe = connectCostProbe(child, 'guard');
  for (let i = 0; i < 2; i++) await assert.rejects(probe.start(), /CHANNEL_UNAVAILABLE/);
  assert.equal(child.listenerCount('close'), 0);
});
test('concurrent handle cap marks incomplete sampling while leaving every caller handle usable', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), '.lb-cost-cap-')), open = fs.open;
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  let closes = 0;
  fs.open = async () => ({ stat: async () => ({}), read: async () => ({ bytesRead: 0 }), close: async () => { closes++; } });
  const hook = installCostProbe({ directory, root: directory, role: 'guard' });
  try {
    hook.recorder.start(); const handles = [];
    for (let i = 0; i < 257; i++) handles.push(await fs.open(path.join(directory, 'ledger.json')));
    for (const h of handles) await h.close();
    const report = hook.recorder.stop(); assert.equal(report.saturated, true); assert.equal(closes, 257);
    assert.equal(report.metrics['ledger.open'].calls, 257); assert.equal(report.metrics['ledger.close'].calls, 256);
    assert.ok(parseCostSnapshot(report));
  } finally { hook.restore(); fs.open = open; }
});


test('v2 cost snapshots retain strict v1 parsing without fabricating proc details', () => {
  const f = fixture(); f.recorder.start(); const current = f.recorder.stop();
  assert.equal(current.version, 2);
  const legacy = { ...current, version: 1, metrics: Object.fromEntries(LEGACY_LABELS.map(k => [k, current.metrics[k]])) };
  assert.ok(parseCostSnapshot(legacy)); assert.equal(parseCostSnapshot(legacy).version, 1);
  assert.equal(parseCostSnapshot({ ...current, version: 1 }), null);
  assert.equal(parseCostSnapshot({ ...legacy, version: 2 }), null);
  const summary = summarizeRegistrationSamples([{ policy: 'v3', scenario: 'normal', profiles: { controller: legacy } }]);
  assert.deepEqual(summary[0].costs[0].procDetails, [null]);
});
test('proc classifications count fresh reads without recording PID, contents or file paths', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), '.lb-proc-cost-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const hook = installCostProbe({ directory, root: directory, role: 'guard' });
  t.after(() => hook.restore()); hook.recorder.start();
  await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8');
  await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8');
  await fs.readFile('/proc/' + process.pid + '/stat', 'utf8');
  await fs.readFile('/proc/' + process.pid + '/status', 'utf8');
  await fs.readFile('/proc/self/cgroup', 'utf8');
  const result = hook.recorder.stop();
  assert.equal(result.metrics['proc.read'].calls, 5);
  assert.equal(result.metrics['proc.boot.read'].calls, 2);
  assert.equal(result.metrics['proc.stat.read'].calls, 1);
  assert.equal(result.metrics['proc.status.read'].calls, 1);
  assert.ok(!JSON.stringify(result).includes('/proc/'));
  assert.ok(parseCostSnapshot(result));
});

test('proc callback adapter is counted once per logical read, with EOF/close inside its span', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), '.lb-native-proc-cost-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const proc = require('../src/worker-proc.cjs'), original = proc.readProcText;
  const hook = installCostProbe({ directory, root: directory, role: 'guard' });
  t.after(() => hook.restore()); hook.recorder.start();
  await proc.readProcText('/proc/sys/kernel/random/boot_id');
  await proc.readProcText('/proc/' + process.pid + '/stat');
  const r = hook.recorder.stop();
  assert.equal(r.metrics['proc.read'].calls, 2);
  assert.equal(r.metrics['proc.boot.read'].calls, 1);
  assert.equal(r.metrics['proc.stat.read'].calls, 1);
  assert.equal(r.metrics['proc.read'].inFlight, 0);
  assert.ok(parseCostSnapshot(r)); hook.restore(); assert.equal(proc.readProcText, original);
});
