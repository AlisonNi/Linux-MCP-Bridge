'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { ACK, digest, managedPolicy, validateWindow, createManagedLifecycle, runManagedDependencyCheck } = require('../scripts/managed-dependency-check.cjs');
const UNIT = 'localbridge-tailscaled.service';
async function fixture(t) {
  const base = await mkTempDir('.lb-managed-check-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const f = { base, clock: Date.UTC(2026, 9, 21), mono: 0, stops: 0, starts: 0, refreshed: false, commands: [],
    unit: { DropInPaths: '', Restart: 'no', KillMode: 'control-group', NoNewPrivileges: 'yes', UnitFileState: 'static', LoadState: 'loaded', ActiveState: 'active', SubState: 'running', MainPID: '222', InvocationID: 'a'.repeat(32), ControlGroup: '/fixture/' + UNIT, FragmentPath: path.join(base, UNIT) },
    invariants: { socketPath: path.join(base, 'tailscaled.sock'), unitHash: 'c'.repeat(64), templateHash: 'c'.repeat(64), value: 'baseline' } };
  f.capture = async () => {
    if (f.unit.ActiveState !== 'active' || f.starts && !f.refreshed) throw new Error('DEPENDENCY_OWNER_OR_ENDPOINT_UNVERIFIED');
    return structuredClone({ unit: f.unit, ownerSha256: (f.refreshed ? 'b' : 'a').repeat(64), candidate: { pid: Number(f.unit.MainPID) }, invariants: f.invariants });
  };
  f.options = { ack: ACK, until: new Date(f.clock + 180000).toISOString(), expectReview: digest(await f.capture()),
    now: () => f.clock, monotonic: () => f.mono, capture: f.capture,
    unitQuery: async name => { assert.equal(name, UNIT); return { ...f.unit }; },
    emptyGroup: async () => true,
    stoppedInputs: async () => { if (f.stoppedDrift) throw new Error('DEPENDENCY_BASELINE_CHANGED'); },
    ownerReview: async opts => {
      if (opts.refresh) { if (f.expireCommit) f.clock += 200000; opts.beforeCommit(); f.refreshed = true; }
      return { readyForHandover: true, code: 'OWNER_REVIEW_READY', ownerSha256: 'a'.repeat(64), candidate: { invocationId: f.unit.InvocationID }, reservationReleased: true };
    },
    command: async (exe, args) => {
      assert.equal(exe, 'systemctl'); assert.deepEqual(args.slice(0, 2), ['--user', args[1]]); assert.equal(args[2], UNIT);
      f.commands.push([...args]);
      if (args[1] === 'stop') {
        f.stops++; f.unit.ActiveState = 'inactive'; f.unit.SubState = 'dead'; f.unit.MainPID = '0';
        if (f.stopError) throw new Error('PRIVATE_STOP_TIMEOUT');
      } else if (args[1] === 'start') {
        f.starts++; if (f.startError) throw new Error('PRIVATE_START_FAILED');
        f.unit.ActiveState = 'active'; f.unit.SubState = 'running'; f.unit.MainPID = '333'; f.unit.InvocationID = 'b'.repeat(32);
        if (f.restoreDrift) f.invariants.value = 'changed';
      } else assert.fail('unknown action');
      return { stdout: '' };
    } };
  f.lock = path.join(base, 'managed-dependency-maintenance.lock');
  return f;
}

test('managed policy pins trusted manual unit and rejects overrides or changed installation', () => {
  const unit = { LoadState: 'loaded', ActiveState: 'active', SubState: 'running', MainPID: '22', InvocationID: 'a'.repeat(32),
    FragmentPath: '/private/unit', DropInPaths: '', Restart: 'no', KillMode: 'control-group', NoNewPrivileges: 'yes', UnitFileState: 'static' };
  assert.equal(managedPolicy(unit, '/private/unit', 'b'.repeat(64), 'b'.repeat(64)), true);
  for (const change of [{ DropInPaths: '/unknown' }, { Restart: 'always' }, { NoNewPrivileges: 'no' }, { MainPID: '0' },
    { FragmentPath: '/unknown' }, { InvocationID: '' }, { ActiveState: 'inactive' }, { UnitFileState: 'enabled' }])
    assert.equal(managedPolicy({ ...unit, ...change }, '/private/unit', 'b'.repeat(64), 'b'.repeat(64)), false);
  assert.equal(managedPolicy(unit, '/private/unit', 'b'.repeat(64), 'c'.repeat(64)), false);
});

test('managed maintenance rejects missing approval, expired window or stale snapshot before writes or commands', async t => {
  const f = await fixture(t);
  for (const change of [{ ack: undefined }, { expectReview: undefined }]) {
    const r = await runManagedDependencyCheck({ ...f.options, ...change });
    assert.equal(r.code, 'DEPENDENCY_MANAGED_CONFIRMATION_REQUIRED');
  }
  for (const change of [{ until: new Date(f.clock - 1).toISOString() }, { until: new Date(f.clock + 600001).toISOString() },
    { until: 'PRIVATE_BAD_DATE' }])
    assert.equal((await runManagedDependencyCheck({ ...f.options, ...change })).code, 'DEPENDENCY_MAINTENANCE_WINDOW_INVALID');
  assert.equal((await runManagedDependencyCheck({ ...f.options, expectReview: '0'.repeat(64) })).code, 'DEPENDENCY_REVIEW_STALE');
  assert.equal(f.commands.length, 0); await assert.rejects(fs.stat(f.lock), { code: 'ENOENT' });
});

test('managed lifecycle allows exactly one fixed-unit stop/start, refreshes owner and releases its private lock', async t => {
  const f = await fixture(t), life = await createManagedLifecycle(f.options);
  assert.equal((await fs.stat(f.lock)).mode & 0o777, 0o600);
  await life.bind(); await life.stop(); await assert.rejects(life.stop(), /INTERRUPTION_ALREADY_ATTEMPTED/);
  await life.restore(); await assert.rejects(life.restore(), /RECOVERY_ALREADY_ATTEMPTED/);
  assert.deepEqual(await life.finish(), { stopAttempts: 1, startAttempts: 1, restored: true, ownerReadiness: { attempts: 1, lastCode: 'OWNER_REVIEW_READY' }, maintenanceLockReleased: true, parentState: 'verified-active', deadline: f.options.until });
  assert.equal(f.stops, 1); assert.equal(f.starts, 1); assert.equal(f.refreshed, true);
  assert.deepEqual(f.commands, [['--user', 'stop', UNIT], ['--user', 'start', UNIT]]);
  await assert.rejects(fs.stat(f.lock), { code: 'ENOENT' });
  await assert.rejects(life.stop(), /INTERRUPTION_ALREADY_ATTEMPTED/);
});

test('changed baseline refuses interruption and still releases its own lock', async t => {
  const f = await fixture(t), life = await createManagedLifecycle(f.options);
  f.invariants.value = 'PRIVATE_CHANGED';
  await assert.rejects(life.stop(), /BASELINE_CHANGED/); await assert.rejects(life.finish(), /BASELINE_CHANGED/);
  assert.equal(f.commands.length, 0); await assert.rejects(fs.stat(f.lock), { code: 'ENOENT' });
});

test('absolute expiry and a backwards wall clock cannot renew the maintenance budget', async t => {
  for (const backwards of [false, true]) {
    const f = await fixture(t), life = await createManagedLifecycle(f.options);
    f.clock += backwards ? -1000 : 200000; if (backwards) f.mono += 200000;
    await assert.rejects(life.stop(), /WINDOW_EXPIRED/); await life.finish();
    assert.equal(f.commands.length, 0);
  }
});

test('failure after confirmed stop permits only the originally authorized single recovery attempt', async t => {
  const f = await fixture(t), life = await createManagedLifecycle(f.options); f.stopError = true;
  await assert.rejects(life.stop(), /PRIVATE_STOP_TIMEOUT/);
  assert.equal((await life.finish()).restored, true); assert.equal(f.starts, 1); assert.equal(f.stops, 1);
});

test('failed start is not retried and final status distinguishes an unrecovered real parent', async t => {
  const f = await fixture(t), life = await createManagedLifecycle(f.options); f.startError = true;
  await life.stop(); await assert.rejects(life.restore(), /PRIVATE_START_FAILED/);
  await assert.rejects(life.finish(), /OWNER_OR_ENDPOINT_UNVERIFIED/);
  assert.deepEqual(await life.status(), { stopAttempts: 1, startAttempts: 1, restored: false, ownerReadiness: { attempts: 0, lastCode: null }, maintenanceLockReleased: true, parentState: 'inactive', deadline: f.options.until });
  assert.equal(f.starts, 1); await assert.rejects(fs.stat(f.lock), { code: 'ENOENT' });
});

test('changed stopped inputs and elapsed recovery budget reject new start operations', async t => {
  for (const expired of [false, true]) {
    const f = await fixture(t), life = await createManagedLifecycle(f.options);
    await life.stop(); if (expired) f.clock += 200000; else f.stoppedDrift = true;
    await assert.rejects(life.restore(), expired ? /WINDOW_EXPIRED/ : /BASELINE_CHANGED/);
    await assert.rejects(life.finish()); assert.equal(f.starts, 0);
  }
});

test('exclusive maintenance lock rejects a concurrent run and preserves a substituted unknown lock', async t => {
  const f = await fixture(t), life = await createManagedLifecycle(f.options);
  await assert.rejects(createManagedLifecycle(f.options), /LOCK_UNAVAILABLE/);
  await fs.rename(f.lock, f.lock + '.original'); await fs.writeFile(f.lock, 'PRIVATE_FOREIGN', { mode: 0o600 });
  await assert.rejects(life.finish(), /LOCK_CHANGED/);
  assert.equal(await fs.readFile(f.lock, 'utf8'), 'PRIVATE_FOREIGN'); assert.equal(f.commands.length, 0);
});

test('owner refresh cannot commit after the original maintenance expiry', async t => {
  const f = await fixture(t), life = await createManagedLifecycle(f.options); f.expireCommit = true;
  await life.stop(); await assert.rejects(life.restore(), /OWNER_REFRESH_WINDOW_EXPIRED/);
  await assert.rejects(life.finish(), /OWNER_OR_ENDPOINT_UNVERIFIED/);
  assert.equal(f.refreshed, false); assert.equal(f.starts, 1);
});

test('recovered config drift fails acceptance without another stop/start', async t => {
  const f = await fixture(t), life = await createManagedLifecycle(f.options); f.restoreDrift = true;
  await life.stop(); await assert.rejects(life.restore(), /BASELINE_CHANGED/); await assert.rejects(life.finish(), /BASELINE_CHANGED/);
  assert.equal(f.starts, 1); assert.equal(f.stops, 1);
});

test('managed CLI refuses arbitrary targets and never echoes supplied values', async () => {
  const exec = promisify(execFile), script = path.resolve(__dirname, '../scripts/managed-dependency-check.cjs');
  assert.match((await exec(process.execPath, [script, '--help'])).stdout, /interrupts the real daemon once/);
  for (const args of [['--run', '--unit', 'PRIVATE_TARGET'], ['--run', '--origin', 'PRIVATE_TOKEN', '--until', 'PRIVATE', '--expect-review', 'x'.repeat(64)]])
    await assert.rejects(exec(process.execPath, [script, ...args], { env: { ...process.env, LOCALBRIDGE_MANAGED_DEPENDENCY_ACK: '' } }), e => {
      assert.ok([1, 2].includes(e.code)); assert.doesNotMatch(e.stdout + e.stderr, /PRIVATE_TARGET|PRIVATE_TOKEN/); return true;
    });
  assert.throws(() => validateWindow(new Date(0).toISOString(), 1), /WINDOW_INVALID/);
});

test('business active/unknown and a known busy local port refuse preflight before touching daemon files', async () => {
  const { inspectBaseline } = require('../scripts/managed-dependency-check.cjs');
  for (const active of [true, false]) {
    let reviewed = false;
    await assert.rejects(inspectBaseline({ expectedOrigin: 'https://fixture.tail.ts.net',
      unitQuery: async name => name === UNIT ? {} : { ActiveState: active ? 'active' : 'inactive', MainPID: active ? '12' : '0' },
      portsClosed: async () => false, ownerReview: async () => { reviewed = true; } }), /BUSINESS_ACTIVE_OR_UNKNOWN/);
    assert.equal(reviewed, false);
  }
});

test('a new unit override while stopped blocks recovery without starting unknown configuration', async t => {
  const f = await fixture(t), life = await createManagedLifecycle(f.options);
  await life.stop(); f.unit.DropInPaths = '/PRIVATE_OVERRIDE';
  await assert.rejects(life.restore(), /STOP_UNVERIFIED/);
  await assert.rejects(life.finish()); assert.equal(f.starts, 0);
});


test('daemon active before backend online only polls readonly review and never restarts again', async t => {
  const f = await fixture(t), originalReview = f.options.ownerReview;
  let pending = 2, waits = 0;
  f.options.ownerReview = async opts => !opts.refresh && pending-- > 0
    ? { readyForHandover: false, code: 'OWNER_NODE_UNVERIFIED', candidate: { invocationId: f.unit.InvocationID } }
    : originalReview(opts);
  f.options.pause = async ms => { waits++; f.clock += ms; f.mono += ms; };
  const life = await createManagedLifecycle(f.options); await life.stop(); await life.restore();
  const result = await life.finish();
  assert.deepEqual(result.ownerReadiness, { attempts: 3, lastCode: 'OWNER_REVIEW_READY' });
  assert.equal(waits, 2); assert.equal(f.starts, 1); assert.equal(f.stops, 1); assert.equal(result.restored, true);
});

test('unsafe preferences and unknown review failures never get readiness retries', async t => {
  for (const code of ['OWNER_NETWORK_UNVERIFIED', 'OWNER_MANAGED_PROCESS_UNVERIFIED', 'PRIVATE_ERROR_TEXT']) {
    const f = await fixture(t); let waits = 0;
    f.options.ownerReview = async () => ({ readyForHandover: false, code });
    f.options.pause = async () => { waits++; };
    const life = await createManagedLifecycle(f.options); await life.stop();
    await assert.rejects(life.restore(), /RECOVERED_OWNER_UNVERIFIED/); await assert.rejects(life.finish());
    const status = await life.status();
    assert.equal(waits, 0); assert.equal(f.starts, 1); assert.equal(f.refreshed, false);
    assert.equal(status.ownerReadiness.lastCode, code.startsWith('OWNER_') ? code : 'OWNER_REVIEW_UNAVAILABLE');
    assert.equal(status.maintenanceLockReleased, true);
  }
});

test('backend readiness polling has a fixed budget and does not refresh or start again when exhausted', async t => {
  const f = await fixture(t);
  f.options.ownerReview = async () => ({ readyForHandover: false, code: 'OWNER_NODE_UNVERIFIED' });
  f.options.pause = async ms => { f.mono += ms; f.clock += ms; };
  const life = await createManagedLifecycle(f.options); await life.stop();
  await assert.rejects(life.restore(), /RECOVERED_OWNER_UNVERIFIED/); await assert.rejects(life.finish());
  assert.equal(f.mono, 15000); assert.equal((await life.status()).ownerReadiness.attempts, 15);
  assert.equal(f.starts, 1); assert.equal(f.refreshed, false);
});

test('readiness polling cannot outlive the absolute or monotonic maintenance window', async t => {
  for (const backwards of [false, true]) {
    const f = await fixture(t);
    f.options.ownerReview = async () => ({ readyForHandover: false, code: 'OWNER_NODE_UNVERIFIED' });
    f.options.pause = async () => { f.clock += backwards ? -1000 : 200000; f.mono += 200000; };
    const life = await createManagedLifecycle(f.options); await life.stop();
    await assert.rejects(life.restore(), /WINDOW_EXPIRED/); await assert.rejects(life.finish());
    assert.equal((await life.status()).ownerReadiness.attempts, 1); assert.equal(f.starts, 1); assert.equal(f.refreshed, false);
  }
});

test('an instance change during readiness polling refuses owner refresh', async t => {
  const f = await fixture(t);
  f.options.ownerReview = async () => ({ readyForHandover: false, code: 'OWNER_NODE_UNVERIFIED' });
  f.options.pause = async () => { f.unit.InvocationID = 'c'.repeat(32); };
  const life = await createManagedLifecycle(f.options); await life.stop();
  await assert.rejects(life.restore(), /RECOVERY_UNVERIFIED/); await assert.rejects(life.finish());
  assert.equal((await life.status()).ownerReadiness.attempts, 1); assert.equal(f.starts, 1); assert.equal(f.refreshed, false);
});
