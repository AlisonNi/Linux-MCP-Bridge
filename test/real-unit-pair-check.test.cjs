'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// Orchestration regressions for the two-unit acceptance. Every system command,
// artifact build, cgroup probe and role record is injected; no real systemd call.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const { ACK, planRealUnitPairCheck, controllerSource, guardSource, pairProperties,
  runRealUnitPairCheck } = require('../scripts/real-unit-pair-check.cjs');
const CUNIT = 'lb-realpair-fixture-controller.service';
const GUNIT = 'lb-realpair-fixture-guard.service';
const EXEC = '11111111-1111-4111-8111-111111111111';
const ROOT = '/user.slice/user-1000.slice/user@1000.service/';
const BASE = Object.freeze({ LoadState: 'loaded', ActiveState: 'active', SubState: 'running',
  ExecMainStartTimestamp: 'Tue 2026-11-10 13:00:00 CST', ActiveEnterTimestamp: 'Tue 2026-11-10 13:00:01 CST' });
const CACTIVE = Object.freeze({ ...BASE, MainPID: '4242', InvocationID: 'a'.repeat(32),
  ControlGroup: ROOT + CUNIT, Type: 'exec', NotifyAccess: 'none' });
const GACTIVE = Object.freeze({ ...BASE, MainPID: '5353', InvocationID: 'b'.repeat(32),
  ControlGroup: ROOT + GUNIT, Type: 'notify', NotifyAccess: 'main' });
const CRECORD = Object.freeze({ version: 1, role: 'controller', pid: 4242, executionId: EXEC,
  prepareCount: 1, finishCount: 1, order: ['prepare', 'finish'], expired: false, error: null });
const GRECORD = Object.freeze({ version: 1, role: 'guard', pid: 5353,
  ready: { sent: true, bytes: 7, senderPid: 5353, readyObserved: false, deploymentReady: false },
  handshake: [{ kind: 'prepare', executionId: EXEC }, { kind: 'finish', executionId: EXEC }], expired: false, error: null });
async function fixture(t) {
  const base = await mkTempDir('.lb-realpair-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  return base;
}
function harness(options = {}) {
  const calls = [];
  let controller = options.initialController || null, guard = options.initialGuard || null, shows = 0;
  const stdout = state => state === null ? 'LoadState=not-found\n' : Object.entries(state).map(([k, v]) => k + '=' + v).join('\n') + '\n';
  const executeCommand = async (exe, args) => {
    calls.push({ exe, args });
    if (exe === 'systemctl' && args.includes('show')) {
      shows++;
      if (options.changeAtShow === shows) controller = { ...CACTIVE, InvocationID: 'c'.repeat(32) };
      const unit = args.find(a => a.endsWith('.service'));
      return { stdout: stdout(unit === CUNIT ? controller : guard), stderr: '' };
    }
    if (exe === 'systemd-run') {
      const isGuard = args.some(a => a.includes(GUNIT));
      if (isGuard) {
        guard = options.afterGuard || GACTIVE;
        if (options.writeRecords !== false) {
          const dir = path.join(options.base, 'state');
          await fs.writeFile(path.join(dir, 'controller.json'), JSON.stringify({ ...CRECORD, ...(options.controllerRecord || {}) }) + '\n', { mode: 0o600 });
          await fs.writeFile(path.join(dir, 'guard.json'), JSON.stringify({ ...GRECORD, ...(options.guardRecord || {}) }) + '\n', { mode: 0o600 });
        }
      } else controller = options.afterController || CACTIVE;
      return { stdout: '', stderr: '' };
    }
    if (exe === 'systemctl' && args.includes('stop')) {
      const unit = args.find(a => a.endsWith('.service'));
      if (unit === CUNIT) controller = null; else guard = null;
      return { stdout: '', stderr: '' };
    }
    return { stdout: '', stderr: '' };
  };
  return { calls, executeCommand };
}
async function prepare(t, harnessOptions = {}, extra = {}) {
  const base = await fixture(t);
  const h = harness({ ...harnessOptions, base });
  const report = await runRealUnitPairCheck({ ack: ACK, executeCommand: h.executeCommand,
    base: path.join(base, 'state'), units: { controller: CUNIT, guard: GUNIT }, waitMs: extra.waitMs ?? 1000,
    prepareTransport: async () => ({ receipt: { sourceHash: 'fixture' } }),
    inspectCgroup: async ({ afterStop }) => afterStop ? { groupEmpty: true } : { pidInUnitGroup: true },
    ...extra });
  return { h, report, base };
}
const stops = h => h.calls.filter(c => c.exe === 'systemctl' && c.args.includes('stop'));
const runs = h => h.calls.filter(c => c.exe === 'systemd-run');

test('the plan is concrete, refusal-only and both generated role scripts parse', async t => {
  const base = await fixture(t), h = harness({ base });
  const refused = await runRealUnitPairCheck({ ack: undefined, executeCommand: h.executeCommand,
    base: path.join(base, 'state'), units: { controller: CUNIT, guard: GUNIT } });
  assert.equal(refused.code, 'REAL_PAIR_CONFIRMATION_REQUIRED');
  assert.equal(h.calls.length, 0);
  await assert.rejects(fs.stat(path.join(base, 'state')), /ENOENT/);
  const plan = planRealUnitPairCheck();
  assert.equal(plan.confirmationRequired, true);
  assert.equal(plan.deploymentReady, false);
  assert.match(JSON.stringify(plan.commands), /-controller\.service/);
  assert.match(JSON.stringify(plan.commands), /-guard\.service/);
  assert.match(JSON.stringify(plan.commands), /BOTH owners still match/);
  assert.ok(plan.failureCleanup.some(x => /freezes both stops/.test(x)));
  assert.ok(plan.forbidden.includes('linger'));
  for (const role of ['controller', 'guard']) {
    const props = pairProperties(role, role === 'guard' ? GUNIT : CUNIT);
    assert.ok(props.includes('--collect'));
    assert.ok(props.includes(role === 'guard' ? '--property=Type=notify' : '--property=Type=exec'));
    assert.ok(props.includes('--property=RuntimeMaxSec=45'));
  }
  for (const [name, source] of [['controller-role.cjs', controllerSource()], ['guard-role.cjs', guardSource()]]) {
    const file = path.join(base, name);
    await fs.writeFile(file, source, { flag: 'wx', mode: 0o600 });
    await execute(process.execPath, ['--check', file]);
  }
  assert.match(guardSource(), /process\.env\.NOTIFY_SOCKET/);
  assert.doesNotMatch(guardSource(), /systemd-notify|daemon-reload/);
});
test('two isolated real units prove distinct identities, one ordered handshake and two owned stops', async t => {
  const { h, report, base } = await prepare(t);
  assert.equal(report.success, true, JSON.stringify(report.code));
  assert.equal(report.code, 'ISOLATED_REAL_UNIT_PAIR_CHECK_PASSED');
  assert.equal(report.units.controller.invocationId, 'a'.repeat(32));
  assert.equal(report.units.guard.invocationId, 'b'.repeat(32));
  assert.equal(report.units.controller.type, 'exec');
  assert.equal(report.units.guard.notifyAccess, 'main');
  assert.equal(report.handshake.controllerOrder.join(','), 'prepare,finish');
  assert.equal(report.handshake.guardOrder.join(','), 'prepare,finish');
  assert.equal(report.handshake.executionId, EXEC);
  assert.ok(report.checks.every(c => c.passed));
  assert.equal(runs(h).length, 2);
  assert.equal(stops(h).length, 2);
  assert.ok(stops(h).every(c => c.args.includes('--no-block')));
  assert.deepEqual(report.cleanup.stopped.sort(), ['controller', 'guard']);
  assert.deepEqual(report.cleanup.groups, { controller: true, guard: true });
  assert.equal(report.cleanupVerified, true);
  assert.equal(report.productionUnitsChanged, false);
  assert.equal(report.publicAccess, false);
  assert.equal(report.lingerChanged, false);
  assert.equal(report.deploymentReady, false);
  assert.equal(h.calls.some(c => c.args.includes('daemon-reload') || c.args.includes('localbridge.service')), false);
  const saved = JSON.parse(await fs.readFile(path.join(base, 'state', 'report.json'), 'utf8'));
  assert.equal(saved.success, true);
});
test('a guard whose READY is not accepted is reported honestly and both bound units are still cleaned up', async t => {
  const { h, report } = await prepare(t, { afterGuard: { ...GACTIVE, ActiveState: 'activating', SubState: 'start' } }, { waitMs: 300 });
  assert.equal(report.success, false);
  assert.equal(report.code, 'REAL_PAIR_READY_NOT_ACCEPTED');
  assert.equal(report.cleanupVerified, true);
  assert.equal(stops(h).length, 2);
});
test('a changed owner of either unit freezes BOTH stops instead of stopping half of them', async t => {
  const { h, report } = await prepare(t, { changeAtShow: 5 });
  assert.equal(report.cleanupError, 'REAL_PAIR_OWNER_CHANGED');
  assert.equal(report.cleanupVerified, false);
  assert.equal(report.success, false);
  assert.equal(stops(h).length, 0);
});
test('a replayed prepare is rejected', async t => {
  const { report } = await prepare(t, { controllerRecord: { prepareCount: 2, order: ['prepare', 'prepare', 'finish'] } });
  assert.equal(report.code, 'REAL_PAIR_HANDSHAKE_UNVERIFIED');
  assert.equal(report.success, false);
});
test('a reached deadline is rejected as revocation, not reported as a finished handshake', async t => {
  const { report } = await prepare(t, { controllerRecord: { expired: true, error: 'DEADLINE' },
    guardRecord: { expired: true, error: 'DEADLINE' } });
  assert.equal(report.code, 'REAL_PAIR_HANDSHAKE_UNVERIFIED');
  assert.equal(report.handshake.expired, true);
});
test('nested unit cgroups fail closed', async t => {
  const { report } = await prepare(t, { afterGuard: { ...GACTIVE, ControlGroup: CACTIVE.ControlGroup + '/nested' } });
  assert.equal(report.code, 'REAL_PAIR_CGROUP_OVERLAP');
  assert.equal(report.success, false);
});
test('a cgroup probe mismatch fails closed', async t => {
  const { report } = await prepare(t, {}, { inspectCgroup: async ({ afterStop }) => afterStop ? { groupEmpty: true } : { pidInUnitGroup: false } });
  assert.equal(report.code, 'REAL_PAIR_CGROUP_UNVERIFIED');
  assert.equal(report.success, false);
});
test('an already active unit name is refused before any submission', async t => {
  const { h, report } = await prepare(t, { initialController: CACTIVE });
  assert.equal(report.code, 'REAL_PAIR_ALREADY_ACTIVE');
  assert.equal(runs(h).length, 0);
  assert.equal(report.cleanupVerified, true);
});
