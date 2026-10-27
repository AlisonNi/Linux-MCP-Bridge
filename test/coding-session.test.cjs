'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const lb = path.resolve(__dirname, '../scripts/lb');
const { parseOptions, prepareSession, startSession } = require('../scripts/coding-session.cjs');
const { buildCodingPlan } = require('../scripts/coding-funnel-trial.cjs');
const digest = 'b'.repeat(64);
const now = Date.UTC(2026, 9, 22);
const environment = { LB_TAILSCALE: '/private/tailscale', LB_TAILSCALE_SOCKET: '/private/tailscaled.sock' };
function options(root = '/home/cat/selected project') {
  return { root, until: new Date(now + 1800000).toISOString(), expectReview: digest,
    settings: { expectedOrigin: 'https://fixture.tail.ts.net', executable: environment.LB_TAILSCALE,
      socketPath: environment.LB_TAILSCALE_SOCKET } };
}
const args = ['check', '--root', '/home/cat/selected project', '--origin', 'https://fixture.tail.ts.net'];
function checks({ root, settings, until }) {
  return { ready: true, reviewDigest: digest, code: 'CODING_FUNNEL_READY_FOR_REVIEW',
    publicAccess: false, changesApplied: false, authorizationGranted: false,
    plan: buildCodingPlan({ root, settings, until, reviewDigest: digest, now }) };
}
function dependencies(extra = {}) {
  return { now: () => now, registered: async () => false, check: async input => checks(input), ...extra };
}

test('daily Coding options pin one absolute deadline and keep the existing thirty-minute limit', () => {
  const parsed = parseOptions(args, environment, now);
  assert.equal(parsed.options.until, options().until);
  const ten = parseOptions([...args, '--minutes', '10'], environment, now);
  assert.equal(Date.parse(ten.options.until), now + 600000);
  const start = parseOptions(['start', ...args.slice(1), '--until', ten.options.until, '--expect-review', digest], environment, now + 10000);
  assert.equal(start.options.until, ten.options.until, 'starting must not renew the reviewed deadline');
  for (const minutes of ['0', '1', '31', '-1', '15.5', '030', ''])
    assert.throws(() => parseOptions([...args, '--minutes', minutes], environment, now), /MINUTES_INVALID/);
});

test('daily Coding options reject ambiguity, unknown fields, credentials and alternate state paths', () => {
  for (const input of [
    [...args, '--minutes', '15', '--until', options().until],
    [...args, '--root', '/another/root'], [...args, '--force', 'true'], [...args, '--minutes'],
    ['start', ...args.slice(1), '--minutes', '15', '--expect-review', digest],
    ['start', ...args.slice(1), '--until', options().until], [...args, '--expect-review', digest]
  ]) assert.throws(() => parseOptions(input, environment, now), /OPTIONS_INVALID/);
  const credential = [...args]; credential[4] += '/mcp/' + 'a'.repeat(64);
  assert.throws(() => parseOptions(credential, environment, now), /ORIGIN_INVALID/);
  assert.throws(() => parseOptions(args, { ...environment, LB_CODING_STATE_DIR: '/tmp/other' }, now), /STATE_MISMATCH/);
  assert.throws(() => parseOptions(args, {}, now), /PATHS_REQUIRED/);
  const relative = [...args]; relative[2] = 'relative/project';
  assert.throws(() => parseOptions(relative, environment, now), /PATHS_REQUIRED/);
});

test('daily Coding review returns a safely quoted start command, fixed scope and generic resume prompt', async t => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-quoted-coding-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const marker = path.join(base, 'not-created');
  const selected = options("/home/cat/project ' $(touch " + marker + ') ; with spaces');
  const before = structuredClone(selected);
  const report = await prepareSession(selected, dependencies());
  assert.equal(report.ready, true); assert.equal(report.authorizationGranted, false);
  assert.equal(report.changesApplied, false); assert.equal(report.publicAccess, false);
  assert.deepEqual(report.scope, { root: selected.root, origin: selected.settings.expectedOrigin,
    write: true, commands: true, shell: false, desktop: false, commandMode: 'sandbox' });
  const roundtrip = await execute('/bin/bash', ['-c', 'set -- ' + report.startCommand + '\nprintf "%s\\0" "$@"']);
  assert.deepEqual(roundtrip.stdout.split('\0').slice(0, -1), [lb, 'coding-start', '--root', selected.root,
    '--origin', selected.settings.expectedOrigin, '--until', selected.until, '--expect-review', digest]);
  await assert.rejects(fs.stat(marker), { code: 'ENOENT' });
  assert.match(report.agentPrompt, /accessWindow.*PROJECT_PLAN.md.*jobId/);
  assert.match(report.agentPrompt, /任务目标和允许修改范围由用户另行明确/);
  assert.doesNotMatch(report.agentPrompt, /Completion Hub|rk3588_3d_semantic/);
  assert.deepEqual(selected, before);
});

test('daily Coding review blocks an active or stale registration before probing or changing anything', async () => {
  let checked = false;
  const report = await prepareSession(options(), dependencies({ registered: async () => true,
    check: async () => { checked = true; } }));
  assert.equal(report.ready, false); assert.equal(checked, false);
  assert.equal(report.code, 'CODING_SESSION_ACTIVE_OR_STALE_CONTROL');
  assert.match(report.recovery, /never delete.*blindly/); assert.equal(report.startCommand, undefined);
});

test('daily Coding review explains an unavailable daemon without offering automatic recovery', async () => {
  const report = await prepareSession(options(), dependencies({ check: async () => ({ ready: false,
    code: 'DEPENDENCY_MANAGED_POLICY_UNVERIFIED' }) }));
  assert.equal(report.ready, false); assert.equal(report.startCommand, undefined);
  assert.match(report.recovery, /never starts or repairs/); assert.equal(report.publicAccess, false);
});

test('daily Coding start requires explicit confirmation and checks both sides of the operator wait', async () => {
  const selected = options(), observed = [];
  let launched;
  const result = await startSession(selected, { ...dependencies({ check: async input => {
    observed.push(input.until); return checks(input);
  } }), confirm: async report => { assert.equal(report.scope.root, selected.root); return true; },
  launch: async plan => { launched = plan; return 0; } });
  assert.equal(result.started, true); assert.equal(result.exitCode, 0);
  assert.deepEqual(observed, [selected.until, selected.until]);
  assert.equal(launched.until, selected.until); assert.equal(launched.properties.Restart, 'no');
  assert.equal(launched.properties.RuntimeMaxSec, '1800');
  assert.equal(launched.properties.BindsTo, 'localbridge-tailscaled.service');
  assert.equal(launched.properties.KillMode, 'control-group'); assert.equal(launched.args.includes('--bg'), false);
});

test('daily Coding start cancellation never submits a unit or repeats the preflight', async () => {
  let count = 0, launches = 0;
  const result = await startSession(options(), { ...dependencies({ check: async input => { count++; return checks(input); } }),
    confirm: async () => false, launch: async () => { launches++; } });
  assert.equal(result.started, false); assert.equal(result.code, 'CODING_SESSION_CANCELLED');
  assert.equal(count, 1); assert.equal(launches, 0);
});

test('daily Coding start refuses stale summaries before and after confirmation', async () => {
  for (const changeAt of [1, 2]) {
    let count = 0, confirmed = 0, launched = 0;
    await assert.rejects(startSession(options(), { ...dependencies({ check: async input => {
      const report = checks(input); if (++count === changeAt) report.reviewDigest = 'c'.repeat(64); return report;
    } }), confirm: async () => { confirmed++; return true; }, launch: async () => { launched++; } }), /REVIEW_STALE/);
    assert.equal(launched, 0); assert.equal(confirmed, changeAt === 1 ? 0 : 1);
  }
});

test('daily Coding start refuses a deadline exhausted during confirmation without renewing it', async () => {
  let clock = now, launched = false;
  await assert.rejects(startSession(options(), { ...dependencies({ now: () => clock }),
    confirm: async () => { clock = Date.parse(options().until) - 45000; return true; },
    launch: async () => { launched = true; } }), /PREPARATION_EXPIRED/);
  assert.equal(launched, false);
});

test('daily Coding start refuses new registrations or failed daemon review after confirmation', async () => {
  for (const type of ['registration', 'daemon']) {
    let after = false, launched = false;
    await assert.rejects(startSession(options(), { ...dependencies({
      registered: async () => type === 'registration' && after,
      check: async input => type === 'daemon' && after ? { ready: false, code: 'DEPENDENCY_MANAGED_POLICY_UNVERIFIED' } : checks(input)
    }), confirm: async () => { after = true; return true; }, launch: async () => { launched = true; } }),
    type === 'registration' ? /ACTIVE_OR_STALE_CONTROL/ : /DEPENDENCY_MANAGED_POLICY_UNVERIFIED/);
    assert.equal(launched, false);
  }
});

test('daily Coding start propagates the launcher exit code instead of claiming success', async () => {
  const result = await startSession(options(), { ...dependencies(), confirm: async () => true, launch: async () => 7 });
  assert.equal(result.started, true); assert.equal(result.exitCode, 7);
});

test('daily Coding CLI: absent status is explicit and never queries the ordinary service', async t => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-coding-session-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const result = await execute('bash', [lb, 'coding-status'], { env: { ...process.env,
    LB_NODE_DIR: path.dirname(path.dirname(process.execPath)), LB_SYSTEMCTL: '/missing-systemctl',
    LB_CODING_STATE_DIR: path.join(base, 'absent') }, timeout: 5000 });
  assert.match(result.stdout, /coding window: inactive/);
  assert.deepEqual(await fs.readdir(base), []);
  const env = { ...process.env, LB_NODE_DIR: path.dirname(path.dirname(process.execPath)),
    LB_SYSTEMCTL: '/missing-systemctl', LB_CODING_STATE_DIR: path.join(base, 'absent') };
  const stopped = await execute('bash', [lb, 'coding-stop'], { env, timeout: 5000 });
  assert.match(stopped.stdout, /coding window: inactive/);
  await assert.rejects(execute('bash', [lb, 'coding-url'], { env, timeout: 5000 }), error => {
    assert.equal(error.code, 1); assert.equal(error.stdout, ''); assert.match(error.stderr, /CODING_CONTROL_URL_NOT_READY/); return true;
  });
  for (const command of ['coding-status', 'coding-stop', 'coding-url'])
    await assert.rejects(execute('bash', [lb, command, '--force'], { env, timeout: 5000 }), /accepts no arguments/);
});
