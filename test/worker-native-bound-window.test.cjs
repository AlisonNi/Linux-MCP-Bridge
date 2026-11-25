'use strict';
const { reportedFixtureBase } = require('./fixtures/worker-native-startup-fixture.cjs');
// M-P2-NATIVE-BOUND-IMPL-01 / M2. Evidence tier: 本机 (injected manager/cgroups,
// real child processes, real wall clock). No real systemd unit is started here.
// Measurement origin: every wall/mono interval below starts BEFORE session.stop(),
// which is itself BEFORE S (worker-product.cjs first runs action('close', 6500)
// and only then execute() samples S). Thus the measured interval is a superset of
// [S, conclusion]; proving it <= 51000ms is strictly stronger than proving the
// S-to-W interval. Startup and registration happen before S and are outside W.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path');
const { fork } = require('node:child_process');
const { nativeProductFixture } = require('./fixtures/worker-native-product-fixture.cjs');
const { sampleClock } = require('../src/worker-activation.cjs');
const { live, key } = require('../src/worker-product-scope.cjs');
const { DEFAULT_NATIVE_POLICY, NATIVE_ACCEPTANCE_WINDOW_MS } = require('../src/worker-native-product-scope.cjs');
const { LIMIT_SECONDS, assessC3BWindow } = require('../scripts/c3b-window-plan.cjs');

const LIMIT_MS = 51000, LIMIT_US = 51000000n;
// worker-product.cjs stop() first runs action('close', 6500) before the E2 event.
const CLOSE_SLACK_MS = 8000, CLOSE_SLACK_US = 8000000n;

function virtualClock() {
  let wall = 0, mono = 0n;
  const clock = () => { const s = sampleClock(); return { wallMs: s.wallMs + wall, monotonicUs: (BigInt(s.monotonicUs) + mono).toString() }; };
  return { clock,
    advanceWall(ms) { wall += ms; }, advanceMono(ms) { mono += BigInt(ms) * 1000n; },
    now() { const s = clock(); return { wallMs: s.wallMs, mono: BigInt(s.monotonicUs) }; } };
}
// Wrap the single native stop submission. The callback runs AFTER the command,
// so the caller can deterministically advance the injected clock mid-operation.
function wrapFirstStop(f, onFirstStop) {
  const command = f.nativeCommand, state = { count: 0, wall: null, mono: null };
  f.nativeCommand = async (exe, args) => {
    const answer = await command(exe, args);
    state.count++;
    if (state.count === 1) { state.wall = Date.now(); state.mono = process.hrtime.bigint() / 1000n; await onFirstStop?.(state); }
    return answer;
  };
  return state;
}
async function frozen(f, result) {
  assert.equal(result.phase, 'unverified', JSON.stringify(result));
  assert.ok(!result.terminal?.verified, 'window expiry must never fabricate a verified cleanup');
  assert.ok(!result.terminal?.released);
  assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
  assert.equal(await f.registry.read('terminal-finish-v1.json'), null);
  assert.ok(await f.registry.read('lease.json'), 'lease must remain frozen');
  assert.ok(await f.registry.read('terminal-claim-v1.json'), 'claim must remain frozen');
}
const claimInode = f => fs.stat(path.join(f.directory, 'terminal-claim-v1.json')).then(s => String(s.ino));

test('M2-W1: the runtime window equals the unchanged 51s static limit; policy budgets are untouched', () => {
  assert.equal(LIMIT_SECONDS, 51);
  assert.equal(NATIVE_ACCEPTANCE_WINDOW_MS, LIMIT_SECONDS * 1000);
  assert.equal(NATIVE_ACCEPTANCE_WINDOW_MS, LIMIT_MS);
  assert.deepEqual(DEFAULT_NATIVE_POLICY, { cleanupMs: 60000, guardStartupSlackMs: 5000, observationMs: 70000 });
  assert.equal(assessC3BWindow().absoluteLimitSeconds, 51);
});

test('M2-W2: native success reaches CLOSED within the window; both clock cutoffs are capped at 51s', { timeout: 45000 }, async t => {
  const f = await nativeProductFixture(t), stop = wrapFirstStop(f);
  const session = await f.product().start();
  const wall = Date.now(), mono = process.hrtime.bigint() / 1000n;
  const closed = await session.stop();
  const elapsedWall = Date.now() - wall, elapsedMono = process.hrtime.bigint() / 1000n - mono;
  const diagnostic = JSON.stringify({ ...closed, queryFailure: f.queryFailure, stopCalls: f.stopCalls, readFailures: f.readFailures });
  assert.equal(stop.count, 2, 'controller then worker, exactly once each: ' + diagnostic);
  assert.equal(closed.phase, 'closed', diagnostic);
  assert.equal(closed.terminal.verified, true); assert.equal(closed.terminal.released, true);
  assert.equal(closed.terminal.guardExitVerified, true);
  assert.deepEqual(f.stopCalls, ['controller', 'worker']);
  assert.equal(await f.registry.read('lease.json'), null);
  assert.ok(elapsedWall <= LIMIT_MS, 'real wall clock: ' + elapsedWall + 'ms');
  assert.ok(elapsedMono <= LIMIT_US, 'real monotonic clock: ' + elapsedMono + 'us');
  const claim = await f.registry.read('terminal-claim-v1.json'), finished = await f.registry.read('terminal-closed-v1.json');
  assert.ok(claim && finished && finished.verified === true && finished.released === true);
  // The one-shot publication is the durable proof of the window cap. It is derived
  // from the owner's own event sample, not from T + cleanupMs.
  assert.ok(claim.until <= stop.wall + LIMIT_MS && claim.until >= wall + LIMIT_MS - CLOSE_SLACK_MS,
    JSON.stringify({ until: claim.until, stopWall: stop.wall, wall, limit: LIMIT_MS }));
  assert.ok(BigInt(claim.untilMonotonicUs) <= stop.mono + LIMIT_US &&
    BigInt(claim.untilMonotonicUs) >= mono + LIMIT_US - CLOSE_SLACK_US, 'monotonic cutoff is capped by the same 51s window');
  assert.ok(claim.until < Date.parse(f.context.deadline) + 60000, 'the window, not the original T cap, is binding');
  // Replay cannot refresh the window or re-run the E2 action.
  const inode = await claimInode(f), again = await session.stop();
  assert.equal(again.phase, 'closed'); assert.deepEqual(f.stopCalls, ['controller', 'worker']);
  assert.equal(await claimInode(f), inode);
});

for (const which of ['wall', 'mono', 'both']) test(`M2-W3 (${which}): crossing the window during the stop submission freezes as unknown`, { timeout: 45000 }, async t => {
  const f = await nativeProductFixture(t), v = virtualClock();
  const session = await f.product({ clock: v.clock }).start();
  const stop = wrapFirstStop(f, () => {
    if (which !== 'mono') v.advanceWall(52000);
    if (which !== 'wall') v.advanceMono(52000);
  });
  const wall = Date.now();
  const result = await session.stop();
  assert.equal(stop.count, 1, 'stop was submitted exactly once');
  await frozen(f, result);
  assert.equal(result.terminal.status, 'unknown', JSON.stringify(result.terminal));
  assert.equal(result.terminal.actionMayHaveCompleted, true);
  assert.deepEqual(f.stopCalls, ['controller']);
  const claim = await f.registry.read('terminal-claim-v1.json'), now = v.now();
  assert.ok(now.wallMs < Date.parse(f.context.deadline) + 60000, 'original T-based cutoff has NOT expired');
  if (which !== 'mono') assert.ok(now.wallMs > claim.until, 'wall window cap was crossed');
  else assert.ok(now.wallMs < claim.until, 'wall clock alone did not advance');
  if (which !== 'wall') assert.ok(now.mono > BigInt(claim.untilMonotonicUs), 'monotonic window cap was crossed');
  else assert.ok(now.mono < BigInt(claim.untilMonotonicUs), 'monotonic clock alone did not advance');
  const inode = await claimInode(f), again = await session.stop();
  assert.equal(again.phase, 'unverified'); assert.deepEqual(f.stopCalls, ['controller']);
  assert.equal(await claimInode(f), inode, 'no replay rebuilt or refreshed the claim');
  assert.ok(Date.now() - wall <= LIMIT_MS, 'real wall-clock measurement');
});

test('M2-W4: lost snapshot ACK combined with a residual cgroup freezes before worker stop', { timeout: 45000 }, async t => {
  const f = await nativeProductFixture(t);
  const session = await f.product().start();
  f.residual = true;
  let submitted = false, dropped = false;
  const stop = wrapFirstStop(f, () => { submitted = true; });
  f.beforeQuery = role => {
    if (role === 'controller' && submitted && !dropped) { dropped = true; throw new Error('LOST_SNAPSHOT_ACK'); }
  };
  const wall = Date.now();
  const result = await session.stop();
  assert.equal(stop.count, 1); assert.equal(dropped, true); assert.equal(f.residual, true);
  await frozen(f, result);
  assert.equal(result.terminal.status, 'unknown', JSON.stringify(result.terminal));
  assert.equal(result.terminal.controllerExitVerified, false);
  assert.deepEqual(f.stopCalls, ['controller'], 'worker is never stopped after unresolved controller evidence');
  assert.ok(Date.now() - wall <= LIMIT_MS);
});

test('M2-W5: an early-GC not-found unit never proves exit while the original PID/cgroup remain', { timeout: 45000 }, async t => {
  const f = await nativeProductFixture(t);
  const session = await f.product().start();
  const pid = f.children.controller.child.pid;
  Object.assign(f.props.controller, { LoadState: 'not-found', InvocationID: '', MainPID: '0', ControlGroup: '' });
  const wall = Date.now();
  const result = await session.stop();
  await frozen(f, result);
  assert.ok(['not-started', 'unknown'].includes(result.terminal.status), JSON.stringify(result.terminal));
  assert.deepEqual(f.stopCalls, [], 'LoadState not-found alone must not authorize or replace a stop');
  await fs.stat('/proc/' + pid + '/stat'); // original PID is still alive
  assert.ok(Date.now() - wall <= LIMIT_MS);
});

test('M2-W6: a late in-flight snapshot cannot turn a timed-out/window-expired chain into success', { timeout: 45000 }, async t => {
  const f = await nativeProductFixture(t), v = virtualClock();
  const session = await f.product({ clock: v.clock }).start();
  let release, entered, stalled = false, submitted = false;
  const gate = new Promise(resolve => { release = resolve; });
  const enteredPromise = new Promise(resolve => { entered = resolve; });
  const stop = wrapFirstStop(f, () => { submitted = true; });
  f.beforeQuery = role => {
    if (role === 'controller' && submitted && !stalled) { stalled = true; entered(); return gate; }
  };
  const wall = Date.now(), pending = session.stop();
  await enteredPromise;
  v.advanceWall(52000); v.advanceMono(52000);
  await new Promise(resolve => setTimeout(resolve, 1100)); // driver's own 1000ms operation deadline
  release();
  const result = await pending;
  assert.equal(stop.count, 1); assert.equal(stalled, true);
  await frozen(f, result);
  assert.equal(result.terminal.status, 'unknown', JSON.stringify(result.terminal));
  assert.deepEqual(f.stopCalls, ['controller']);
  const inode = await claimInode(f), again = await session.stop();
  assert.equal(again.phase, 'unverified'); assert.equal(await claimInode(f), inode);
  assert.deepEqual(f.stopCalls, ['controller'], 'no late second stop');
  assert.ok(Date.now() - wall <= LIMIT_MS);
});

test('M2-W7: real 15s residual poll reaches a frozen conclusion well inside 51s', { timeout: 50000 }, async t => {
  const f = await nativeProductFixture(t);
  const session = await f.product().start();
  f.residual = true;
  const wall = Date.now(), mono = process.hrtime.bigint() / 1000n;
  const result = await session.stop();
  const elapsedWall = Date.now() - wall, elapsedMono = process.hrtime.bigint() / 1000n - mono;
  await frozen(f, result);
  assert.equal(result.terminal.status, 'unknown');
  assert.equal(result.terminal.controllerExitVerified, false);
  assert.deepEqual(f.stopCalls, ['controller']);
  assert.ok(elapsedWall >= 14000, 'the poll really waited: ' + elapsedWall + 'ms');
  assert.ok(elapsedWall <= LIMIT_MS, 'real wall clock: ' + elapsedWall + 'ms');
  assert.ok(elapsedMono <= LIMIT_US, 'real monotonic clock: ' + elapsedMono + 'us');
});

test('M2-W7b: two sequential 15s residual polls still conclude inside 51s on the real wall clock', { timeout: 55000 }, async t => {
  const f = await nativeProductFixture(t);
  const session = await f.product().start();
  f.residual = true;
  let workerResidual = false, stops = 0;
  const read = f.nativeRead, command = f.nativeCommand;
  const workerGroup = '/sys/fs/cgroup' + f.props.worker.ControlGroup + '/cgroup.procs';
  f.nativeRead = async file => {
    if (workerResidual && file === workerGroup) return process.pid + '\n';
    return read(file);
  };
  f.nativeCommand = async (exe, args) => {
    const answer = await command(exe, args);
    stops++;
    if (stops === 1) setTimeout(() => { f.residual = false; }, 10000).unref();
    if (stops === 2) workerResidual = true;
    return answer;
  };
  const wall = Date.now(), mono = process.hrtime.bigint() / 1000n;
  const result = await session.stop();
  const elapsedWall = Date.now() - wall, elapsedMono = process.hrtime.bigint() / 1000n - mono;
  assert.equal(stops, 2, 'controller and worker each got exactly one stop');
  await frozen(f, result);
  assert.equal(result.terminal.status, 'unknown');
  assert.equal(result.terminal.controllerExitVerified, true);
  assert.equal(result.terminal.workerExitVerified, false);
  assert.deepEqual(f.stopCalls, ['controller', 'worker']);
  assert.ok(elapsedWall >= 23000, 'both real polls ran: ' + elapsedWall + 'ms');
  assert.ok(elapsedWall <= LIMIT_MS, 'real wall clock: ' + elapsedWall + 'ms');
  assert.ok(elapsedMono <= LIMIT_US, 'real monotonic clock: ' + elapsedMono + 'us');
});

test('M2-W8: literal owner death during the exit poll leaves only frozen durable evidence', { timeout: 70000 }, async t => {
  const childOutput = [];
  const owner = fork(path.join(__dirname, 'fixtures/worker-native-product-owner.cjs'), ['poll-death'],
    { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  owner.stdout?.on('data', d => childOutput.push(String(d)));
  owner.stderr?.on('data', d => childOutput.push(String(d)));
  const exited = new Promise(resolve => owner.once('exit', resolve));
  let report;
  t.after(async () => {
    if (owner.exitCode === null && owner.signalCode === null) { owner.kill('SIGKILL'); await exited; }
    if (!report) return;
    const identities = [...report.identities, ...report.resources];
    const alivePids = async () => {
      const pids = [];
      for (const identity of identities) { try { await live(key(identity)); pids.push(identity.pid); } catch {} }
      return pids;
    };
    for (const pid of await alivePids()) { try { process.kill(pid, 'SIGTERM'); } catch {} }
    const end = Date.now() + 5000;
    for (;;) { const pids = await alivePids(); if (!pids.length || Date.now() >= end) { for (const pid of pids) { try { process.kill(pid, 'SIGKILL'); } catch {} } break; } await new Promise(resolve => setTimeout(resolve, 50)); }
    const fixtureBase = await reportedFixtureBase(report.directory);
    for (let i = 0; i < 5; i++) {
      try { await fs.rm(fixtureBase, { recursive: true, force: true }); return; }
      catch (error) { if (i === 4) throw error; await new Promise(resolve => setTimeout(resolve, 100)); }
    }
  });
  const inbox = [], diagnostic = () => childOutput.join('').slice(-600);
  let listener = () => {}, failFast = null;
  owner.on('message', m => {
    inbox.push(m);
    if (m.ready === false) failFast?.(new Error('NATIVE_OWNER_REFUSED: ' + diagnostic()));
    listener(m);
  });
  owner.once('exit', () => failFast?.(new Error('NATIVE_OWNER_EXIT: ' + diagnostic())));
  async function expect(kind, timeoutMs) {
    const found = inbox.find(m => m[kind]); if (found) return found;
    return new Promise((resolve, reject) => {
      const done = (error, value) => { clearTimeout(timer); listener = () => {}; failFast = null; error ? reject(error) : resolve(value); };
      const timer = setTimeout(() => done(new Error('OWNER_WAIT_' + kind.toUpperCase() + ': ' + diagnostic())), timeoutMs);
      failFast = error => done(error);
      listener = m => { if (m[kind]) done(null, m); };
    });
  }
  report = await expect('ready', 40000);
  await expect('polling', 25000);
  const names = ['terminal-offer-v1.json', 'terminal-claim-v1.json', 'lease.json'];
  const readAll = () => Promise.all(names.map(async n => {
    try { return await fs.readFile(path.join(report.directory, n), 'utf8'); } catch { return null; }
  }));
  const before = await readAll();
  assert.ok(before.every(Boolean), 'claim/lease exist before owner death');
  const wall = Date.now(), mono = process.hrtime.bigint() / 1000n;
  owner.kill('SIGKILL'); await exited;
  // Owner death freezes rather than auto-cleans: the worker child keeps its own
  // original deadline/RuntimeMaxUSec, so no orphan cleanup is asserted here.
  // Give the role watchdogs one interval, then inspect only durable evidence.
  await new Promise(resolve => setTimeout(resolve, 500));
  const elapsedWall = Date.now() - wall, elapsedMono = process.hrtime.bigint() / 1000n - mono;
  assert.ok(elapsedWall <= LIMIT_MS, 'real wall clock: ' + elapsedWall + 'ms');
  assert.ok(elapsedMono <= LIMIT_US, 'real monotonic clock: ' + elapsedMono + 'us');
  assert.deepEqual(await readAll(), before, 'owner death must not rebuild permit, claim or lease');
  for (const n of ['terminal-finish-v1.json', 'terminal-closed-v1.json'])
    await assert.rejects(fs.lstat(path.join(report.directory, n)), { code: 'ENOENT' });
  const result = await fs.readFile(path.join(report.directory, 'terminal-result-v1.json'), 'utf8').catch(() => null);
  if (result) { const value = JSON.parse(result); assert.notEqual(value.verified, true); assert.notEqual(value.released, true); }
  await assert.rejects(fetch('http://127.0.0.1:' + report.port + '/healthz', { signal: AbortSignal.timeout(1000) }));
});

test('NS2: real controller and worker exit between proc samples closes under the original window without replay', { timeout: 45000 }, async t => {
  const f = await nativeProductFixture(t, { stopDelay: 2000 });
  const session = await f.product().start(), originalRead = f.nativeRead, injected = new Set();
  f.nativeRead = async file => {
    for (const role of ['controller', 'worker']) {
      const child = f.children[role];
      if (file === '/proc/' + child.child.pid + '/status' && f.stopCalls.includes(role) && !injected.has(role)) {
        injected.add(role); child.child.kill('SIGTERM'); await child.exited;
        // A genuine kernel ENOENT after the same operation's positive stat.
        return fs.readFile(file, 'utf8');
      }
    }
    return originalRead(file);
  };
  const begin = Date.now(), result = await session.stop();
  assert.equal(result.phase, 'closed', JSON.stringify({ ...result, readFailures: f.readFailures }));
  assert.deepEqual([...injected], ['controller', 'worker']);
  assert.deepEqual(f.readFailures.filter(v => v.kind === 'proc-status').map(v => [v.role, v.code]), [['controller', 'ENOENT'], ['worker', 'ENOENT']]);
  assert.deepEqual(f.stopCalls, ['controller', 'worker']); assert.ok(Date.now() - begin <= LIMIT_MS);
  assert.equal(result.terminal.released, true); assert.equal(result.terminal.guardExitVerified, true);
  assert.equal(await f.registry.read('lease.json'), null);
  await session.stop(); assert.deepEqual(f.stopCalls, ['controller', 'worker']);
});
test('NS2: a proc permission failure after stop retains the lease and never replays an action', { timeout: 45000 }, async t => {
  const f = await nativeProductFixture(t, { stopDelay: 2000 });
  const session = await f.product().start(), originalRead = f.nativeRead;
  f.nativeRead = async file => {
    if (file === '/proc/' + f.children.controller.child.pid + '/status' && f.stopCalls.includes('controller'))
      throw Object.assign(new Error('private fixture permission error'), { code: 'EACCES' });
    return originalRead(file);
  };
  const result = await session.stop(); assert.equal(result.phase, 'unverified');
  assert.deepEqual(f.stopCalls, ['controller']); assert.ok(await f.registry.read('lease.json'));
  assert.notEqual(result.terminal?.released, true);
  await session.stop(); assert.deepEqual(f.stopCalls, ['controller']);
});
