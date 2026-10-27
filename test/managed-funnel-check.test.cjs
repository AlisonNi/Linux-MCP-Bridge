'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { promisify } = require('node:util');
const { execFile } = require('node:child_process');
const { buildManagedTrialPlan, checkManagedTrial } = require('../scripts/managed-funnel-check.cjs');
const origin = 'https://fixture.tail.ts.net';
const now = Date.UTC(2026, 9, 21);
const settings = { expectedOrigin: origin };
function baseline() { return { candidate: { pid: 123, invocationId: 'a'.repeat(32) },
  invariants: { executable: '/private/bin/tailscale', socketPath: '/private/lab/tailscaled.sock', value: 'same' } }; }
const goodTrial = async () => ({ readyForTrialReview: true, provenance: { serviceSourceId: 'sha256:' + 'b'.repeat(64), files: {} } });

test('managed trial plan pins transient dependency, original absolute deadline, TLS and private environment', () => {
  for (const minutes of [8, 15, 30]) {
    const plan = buildManagedTrialPlan({ ...baseline().invariants, minutes, now });
    assert.equal(Date.parse(plan.until), now + minutes * 60000);
    assert.equal(plan.runtimeMaxSec, minutes * 60);
    assert.equal(plan.properties.BindsTo, 'localbridge-tailscaled.service');
    assert.equal(plan.properties.After, 'localbridge-tailscaled.service');
    assert.equal(plan.properties.Restart, 'no'); assert.equal(plan.properties.KillMode, 'control-group');
    assert.equal(plan.properties.UMask, '0077'); assert.equal(plan.command, 'systemd-run');
    assert.ok(plan.args.includes('--setenv=NODE_TLS_REJECT_UNAUTHORIZED=1'));
    assert.deepEqual(plan.args.slice(-2), ['--until', plan.until]);
    assert.doesNotMatch(JSON.stringify(plan), /--bg|--enable|accept-dns|accept-routes/);
  }
  const until = new Date(now + 120001).toISOString();
  const plan = buildManagedTrialPlan({ ...baseline().invariants, minutes: 15, now, until });
  assert.equal(plan.until, until); assert.equal(plan.runtimeMaxSec, 120);
});

test('managed trial plans reject invalid windows, exhausted preparation and unsafe argument values', () => {
  const options = { ...baseline().invariants, now };
  for (const minutes of [0, 16, '15', NaN]) assert.throws(() => buildManagedTrialPlan({ ...options, minutes }), /WINDOW_INVALID/);
  for (const until of [new Date(now - 1).toISOString(), new Date(now + 900001).toISOString(), 'PRIVATE_BAD_DATE'])
    assert.throws(() => buildManagedTrialPlan({ ...options, until }), /DEADLINE_(INVALID|EXPIRED)/);
  assert.throws(() => buildManagedTrialPlan({ ...options, until: new Date(now + 60000).toISOString() }), /PREPARATION_EXPIRED/);
  for (const change of [{ executable: 'relative' }, { socketPath: '/private/\nsecret' }, { id: 'other.service --property=Restart=always' }])
    assert.throws(() => buildManagedTrialPlan({ ...options, ...change }), /OPTIONS_INVALID/);
});

test('managed review composes two readonly preflights without launching, repairing or granting permission', async () => {
  const order = [];
  const result = await checkManagedTrial({ settings, now: () => now,
    capture: async () => { order.push('capture'); return baseline(); },
    trialReview: async () => { order.push('trial'); return goodTrial(); } });
  assert.equal(result.readyForManagedTrialReview, true);
  assert.equal(result.changesApplied, false); assert.equal(result.authorizationGranted, false); assert.equal(result.publicAccess, false);
  assert.deepEqual(order, ['capture', 'trial', 'capture']);
  assert.match(result.reviewDigest, /^[a-f0-9]{64}$/); assert.match(result.provenance.plannerSha256, /^[a-f0-9]{64}$/);
  assert.equal(result.plan.properties.BindsTo, 'localbridge-tailscaled.service');
});

test('configuration or daemon drift between managed reviews refuses a startup plan', async () => {
  let calls = 0;
  const result = await checkManagedTrial({ settings, now: () => now, trialReview: goodTrial,
    capture: async () => { const b = baseline(); if (calls++) b.invariants.value = 'changed'; return b; } });
  assert.equal(result.readyForManagedTrialReview, false); assert.equal(result.code, 'MANAGED_TRIAL_BASELINE_CHANGED');
  assert.equal(result.plan, undefined);
});

test('inactive/unknown daemon and trial refusal are preserved without leaking private error messages', async () => {
  for (const message of ['DEPENDENCY_MANAGED_POLICY_UNVERIFIED', 'PRIVATE_TOKEN https://private/login']) {
    const result = await checkManagedTrial({ settings, capture: async () => { throw Error(message); } });
    assert.equal(result.readyForManagedTrialReview, false); assert.equal(result.plan, undefined);
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE_TOKEN|private\/login/);
  }
  const r = await checkManagedTrial({ settings, capture: async () => baseline(), trialReview: async () => ({ readyForTrialReview: false }) });
  assert.equal(r.code, 'MANAGED_TRIAL_PREFLIGHT_UNVERIFIED');
});

test('invalid limits fail before queries and elapsed absolute deadline during review cannot reset the window', async () => {
  let calls = 0, time = now;
  const capture = async () => { calls++; time += 40000; return baseline(); };
  const invalid = await checkManagedTrial({ settings, minutes: 16, capture });
  assert.equal(invalid.code, 'MANAGED_TRIAL_WINDOW_INVALID'); assert.equal(calls, 0);
  const result = await checkManagedTrial({ settings, minutes: 8, until: new Date(now + 70000).toISOString(),
    now: () => time, capture, trialReview: goodTrial });
  assert.equal(result.code, 'TRIAL_DEADLINE_EXPIRED'); assert.equal(result.plan, undefined);
});

test('managed plan CLI is readonly-only, refuses arbitrary targets and never echoes untrusted inputs', async () => {
  const execute = promisify(execFile), script = path.resolve(__dirname, '../scripts/managed-funnel-check.cjs');
  assert.match((await execute(process.execPath, [script, '--help'])).stdout, /never starts a unit/);
  for (const args of [['--run', '--origin', 'PRIVATE_TOKEN'], ['--check', '--origin', origin, '--unit', 'PRIVATE_TARGET'],
    ['--check', '--origin', origin, '--minutes', '015']])
    await assert.rejects(execute(process.execPath, [script, ...args]), e => {
      assert.equal(e.code, 2); assert.doesNotMatch(e.stdout + e.stderr, /PRIVATE_TOKEN|PRIVATE_TARGET/); return true;
    });
});
