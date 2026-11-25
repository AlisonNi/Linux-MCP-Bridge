'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// Orchestration regressions for the isolated real-unit acceptance. Every system
// command is injected; these tests never call systemctl/systemd-run themselves.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const { ACK, planRealUnitCheck, roleSource, unitProperties, runRealUnitCheck } = require('../scripts/real-unit-check.cjs');
const UNIT = 'lb-realunit-fixture.service';
const ACTIVE = Object.freeze({ LoadState: 'loaded', ActiveState: 'active', SubState: 'running', MainPID: '4242',
  InvocationID: 'a'.repeat(32), ControlGroup: '/user.slice/user-1000.slice/user@1000.service/app.slice/' + UNIT,
  Type: 'notify', NotifyAccess: 'main', ExecMainStartTimestamp: 'Tue 2026-11-10 12:00:00 UTC',
  ActiveEnterTimestamp: 'Tue 2026-11-10 12:00:01 UTC' });
async function fixture(t) {
  const base = await mkTempDir('.lb-realunit-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  return base;
}
function harness(options = {}) {
  const calls = [];
  let state = options.initial || null, shows = 0;
  const stdout = () => state === null ? 'LoadState=not-found\n' : Object.entries(state).map(([k, v]) => k + '=' + v).join('\n') + '\n';
  const executeCommand = async (exe, args) => {
    calls.push({ exe, args });
    if (exe === 'systemctl' && args.includes('show')) {
      shows++;
      if (options.changedAt === shows) state = { ...ACTIVE, InvocationID: 'b'.repeat(32) };
      return { stdout: stdout(), stderr: '' };
    }
    if (exe === 'systemd-run') {
      state = options.afterLaunch || ACTIVE;
      if (options.base && options.writeReady !== false) await fs.writeFile(path.join(options.base, 'state', 'ready.json'),
        JSON.stringify({ version: 1, pid: 4242, uid: process.getuid(), sent: true, bytes: 7, senderPid: 4242,
          readyObserved: false, deploymentReady: false }) + '\n', { flag: 'wx', mode: 0o600 });
      return { stdout: '', stderr: '' };
    }
    if (exe === 'systemctl' && args.includes('stop')) {
      state = options.afterStop !== undefined ? options.afterStop : null;
      return { stdout: '', stderr: '' };
    }
    return { stdout: '', stderr: '' };
  };
  return { calls, executeCommand };
}
function options(t, h, extra = {}) {
  const base = t.base;
  return { ack: ACK, executeCommand: h.executeCommand, base: path.join(base, 'state'), unit: UNIT,
    waitMs: extra.waitMs ?? 1000,
    prepareTransport: async () => ({ receipt: { sourceHash: 'fixture' } }),
    inspectCgroup: async ({ afterStop }) => afterStop ? { groupEmpty: true } : { pidInUnitGroup: true },
    ...extra };
}
async function prepare(t, harnessOptions = {}, extra = {}) {
  t.base = await fixture(t);
  const h = harness({ ...harnessOptions, base: t.base });
  return { h, report: await runRealUnitCheck(options(t, h, extra)) };
}
test('the default plan is concrete and refusal-only, with no command or file side effect', async t => {
  t.base = await fixture(t);
  const h = harness({ base: t.base });
  const refused = await runRealUnitCheck({ ...options(t, h), ack: undefined });
  assert.equal(refused.code, 'REAL_UNIT_CONFIRMATION_REQUIRED');
  assert.equal(h.calls.length, 0);
  await assert.rejects(fs.stat(path.join(t.base, 'state')), /ENOENT/);
  const plan = planRealUnitCheck();
  assert.equal(plan.confirmationRequired, true);
  assert.equal(plan.deploymentReady, false);
  assert.match(JSON.stringify(plan.commands), /systemd-run.*--unit=<uuid-unit>/);
  assert.match(JSON.stringify(plan.commands), /--no-block stop/);
  assert.ok(plan.failureCleanup.some(x => /InvocationID and MainPID/.test(x)));
  assert.ok(plan.forbidden.includes('linger'));
  const props = unitProperties({ unit: UNIT });
  for (const flag of ['--collect', '--property=Type=notify', '--property=NotifyAccess=main',
    '--property=Restart=no', '--property=RuntimeMaxSec=60', '--property=TimeoutStopSec=10']) assert.ok(props.includes(flag));
  const role = roleSource();
  assert.match(role, /process\.env\.NOTIFY_SOCKET/);
  assert.match(role, /loadReadyTransport/);
  assert.doesNotMatch(role, /systemd-notify|daemon-reload/);
});
test('an isolated transient unit proves READY, InvocationID, MainPID and cgroup before owned stop', async t => {
  const { h, report } = await prepare(t);
  assert.equal(report.success, true, JSON.stringify(report.code));
  assert.equal(report.code, 'ISOLATED_REAL_UNIT_CHECK_PASSED');
  assert.equal(report.unit, UNIT);
  assert.equal(report.invocationId, 'a'.repeat(32));
  assert.equal(report.mainPid, 4242);
  assert.equal(report.type, 'notify');
  assert.equal(report.notifyAccess, 'main');
  assert.equal(report.ready.senderPidMatchesMainPid, true);
  assert.equal(report.ready.readyObserved, false);
  assert.equal(report.cgroup.pidInUnitGroup, true);
  assert.ok(report.checks.every(c => c.passed));
  assert.equal(report.cleanupVerified, true);
  assert.equal(report.cleanup.stopped, true);
  assert.equal(report.cleanup.groupEmpty, true);
  assert.equal(report.productionUnitsChanged, false);
  assert.equal(report.publicAccess, false);
  assert.equal(report.lingerChanged, false);
  assert.equal(report.deploymentReady, false);
  const submitted = h.calls.find(c => c.exe === 'systemd-run');
  assert.ok(submitted.args.includes('--collect'));
  assert.ok(submitted.args.includes('--property=Type=notify'));
  assert.ok(submitted.args.includes('--property=NotifyAccess=main'));
  const stopped = h.calls.find(c => c.exe === 'systemctl' && c.args.includes('stop'));
  assert.ok(stopped.args.includes('--no-block'));
  assert.equal(h.calls.some(c => c.args.includes('daemon-reload') || c.args.includes('enable') || c.args.includes('localbridge.service')), false);
  const saved = JSON.parse(await fs.readFile(path.join(t.base, 'state', 'report.json'), 'utf8'));
  assert.equal(saved.success, true);
  assert.equal(saved.evidenceDirectory, path.join(t.base, 'state'));
});
test('a manager that never accepts READY is reported honestly and still cleans up the bound unit', async t => {
  const { h, report } = await prepare(t, { afterLaunch: { ...ACTIVE, ActiveState: 'activating', SubState: 'start' } }, { waitMs: 300 });
  assert.equal(report.success, false);
  assert.equal(report.code, 'REAL_UNIT_READY_NOT_ACCEPTED');
  assert.equal(report.cleanupVerified, true);
  assert.equal(report.cleanup.stopped, true);
  assert.ok(h.calls.some(c => c.exe === 'systemctl' && c.args.includes('stop')));
});
test('an owner change refuses to stop anything instead of cleaning by bare unit name', async t => {
  const { h, report } = await prepare(t, { changedAt: 3 });
  assert.equal(report.cleanupError, 'REAL_UNIT_OWNER_CHANGED');
  assert.equal(report.cleanupVerified, false);
  assert.equal(report.success, false);
  assert.equal(h.calls.some(c => c.exe === 'systemctl' && c.args.includes('stop')), false);
});
test('a cgroup mismatch fails closed and still stops only the owned unit', async t => {
  const { h, report } = await prepare(t, {}, { inspectCgroup: async ({ afterStop }) => afterStop ? { groupEmpty: true } : { pidInUnitGroup: false } });
  assert.equal(report.code, 'REAL_UNIT_CGROUP_UNVERIFIED');
  assert.equal(report.success, false);
  assert.equal(report.cleanupVerified, true);
  assert.ok(h.calls.some(c => c.exe === 'systemctl' && c.args.includes('stop')));
});
test('an already active unit name is refused before any submission', async t => {
  const { h, report } = await prepare(t, { initial: ACTIVE });
  assert.equal(report.code, 'REAL_UNIT_ALREADY_ACTIVE');
  assert.equal(h.calls.some(c => c.exe === 'systemd-run'), false);
  assert.equal(report.cleanupVerified, true);
});
test('the generated role script parses before any real submission', async t => {
  const base = await fixture(t), file = path.join(base, 'notify-role.cjs');
  await fs.writeFile(file, roleSource(), { flag: 'wx', mode: 0o600 });
  await execute(process.execPath, ['--check', file]);
});
