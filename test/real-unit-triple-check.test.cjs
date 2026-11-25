'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// Three-unit acceptance regressions. All systemd calls, artifacts, cgroup
// probes and role records are injected; no real unit is touched.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const TRIPLE = path.join(__dirname, '../scripts/real-unit-triple-check.cjs');
const C3B = path.join(__dirname, '../scripts/c3b-window-plan.cjs');
const { ACK, ROLES, planTripleUnitCheck, workerSource, runTripleUnitCheck } = require(TRIPLE);
const { assessC3BWindow } = require(C3B);
const UNITS = Object.freeze({ worker: 'lb-realpair-fixture-worker.service',
  controller: 'lb-realpair-fixture-controller.service', guard: 'lb-realpair-fixture-guard.service' });
const PIDS = Object.freeze({ worker: '1001', controller: '1002', guard: '1003' });
const IDS = Object.freeze({ worker: 'a'.repeat(32), controller: 'b'.repeat(32), guard: 'c'.repeat(32) });
const ROOT = '/user.slice/user-1000.slice/user@1000.service/';
const BASE = Object.freeze({ LoadState: 'loaded', ActiveState: 'active', SubState: 'running',
  ExecMainStartTimestamp: 'Tue 2026-11-10 17:00:00 CST', ActiveEnterTimestamp: 'Tue 2026-11-10 17:00:01 CST' });
const EXEC = '33333333-3333-4333-8333-333333333333';
const RECORDS = Object.freeze({
  'worker.json': { version: 1, role: 'worker', pid: 1001 },
  'controller.json': { version: 1, role: 'controller', pid: 1002, executionId: EXEC, order: ['prepare', 'finish'], error: null },
  'guard.json': { version: 1, role: 'guard', pid: 1003,
    ready: { sent: true, bytes: 7, senderPid: 1003, readyObserved: false, deploymentReady: false },
    handshake: [{ kind: 'prepare', executionId: EXEC }, { kind: 'finish', executionId: EXEC }], error: null }
});
const roleOf = unit => Object.keys(UNITS).find(r => unit.endsWith('-' + r + '.service'));
function stateFor(unit, role) {
  return { ...BASE, MainPID: PIDS[role], InvocationID: IDS[role], ControlGroup: ROOT + unit,
    Type: role === 'guard' ? 'notify' : 'exec', NotifyAccess: role === 'guard' ? 'main' : 'none' };
}
async function fixture(t) {
  const base = await mkTempDir('.lb-realtriple-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  return base;
}
function harness(options = {}) {
  const calls = [], states = new Map();
  let shows = 0;
  const stdout = state => state == null ? 'LoadState=not-found\n' : Object.entries(state).map(([k, v]) => k + '=' + v).join('\n') + '\n';
  const executeCommand = async (exe, args) => {
    calls.push({ exe, args });
    if (exe === 'systemctl' && args.includes('show')) {
      shows++;
      const unit = args.find(a => a.endsWith('.service'));
      if (options.initialActive && !states.has(unit)) states.set(unit, stateFor(unit, roleOf(unit)));
      if (options.changeOwnerOnShow === shows && unit && states.get(unit)) states.set(unit, { ...states.get(unit), InvocationID: 'd'.repeat(32) });
      return { stdout: stdout(states.get(unit) ?? null), stderr: '' };
    }
    if (exe === 'systemd-run') {
      const unit = args.find(a => a.startsWith('--unit=')).slice('--unit='.length), role = roleOf(unit);
      const state = stateFor(unit, role);
      if (options.guardActivating && role === 'guard') Object.assign(state, { ActiveState: 'activating', SubState: 'start' });
      states.set(unit, state);
      if (role === 'guard' && options.writeRecords !== false) {
        const dirs = args.filter(a => a.startsWith(options.base) && !a.endsWith('.cjs') && !a.endsWith('/transport'));
        const dir = dirs[dirs.length - 1];
        await fs.mkdir(dir, { recursive: true });
        for (const [name, value] of Object.entries(RECORDS)) {
          await fs.writeFile(path.join(dir, name), JSON.stringify({ ...value, ...((options.records || {})[name] || {}) }) + '\n', { mode: 0o600 });
        }
      }
      return { stdout: '', stderr: '' };
    }
    if (exe === 'systemctl' && args.includes('stop')) {
      const unit = args.find(a => a.endsWith('.service'));
      if (options.stopNotLoaded && unit.includes(options.stopNotLoaded)) {
        states.set(unit, null);
        const error = new Error('Command failed: systemctl --user --no-block stop ' + unit);
        error.stderr = 'Failed to stop ' + unit + ': Unit ' + unit + ' not loaded.\n';
        throw error;
      }
      states.set(unit, null);
      return { stdout: '', stderr: '' };
    }
    return { stdout: '', stderr: '' };
  };
  return { calls, executeCommand };
}
async function run(t, harnessOptions = {}, extra = {}) {
  const base = await fixture(t), h = harness({ ...harnessOptions, base });
  const report = await runTripleUnitCheck({ ack: ACK, executeCommand: h.executeCommand,
    base: path.join(base, 'state'), units: UNITS, waitMs: extra.waitMs ?? 500,
    prepareTransport: async () => ({ receipt: { sourceHash: 'fixture' } }),
    inspectCgroup: async ({ afterStop }) => afterStop ? { groupEmpty: true } : { pidInUnitGroup: true },
    ...extra });
  return { h, report, base };
}
const stops = h => h.calls.filter(c => c.exe === 'systemctl' && c.args.includes('stop'));

test('the plan, ACK gate and C3-B feasibility assessment are concrete and refusal-only', async t => {
  const base = await fixture(t), h = harness({ base });
  const refused = await runTripleUnitCheck({ ack: undefined, executeCommand: h.executeCommand,
    base: path.join(base, 'state'), units: UNITS });
  assert.equal(refused.code, 'REAL_TRIPLE_CONFIRMATION_REQUIRED');
  assert.equal(h.calls.length, 0);
  await assert.rejects(fs.stat(path.join(base, 'state')), /ENOENT/);
  const plan = planTripleUnitCheck();
  assert.equal(plan.confirmationRequired, true);
  assert.equal(plan.absoluteLimitSeconds, 51);
  assert.equal(plan.runtimeMaxSec, 45);
  assert.ok(plan.forbidden.includes('createNativeProduct'));
  assert.ok(plan.forbidden.includes('allowStop=true'));
  assert.match(JSON.stringify(plan.commands), /ALL THREE owners/);
  const file = path.join(base, 'worker-role.cjs');
  await fs.writeFile(file, workerSource(), { flag: 'wx', mode: 0o600 });
  await execute(process.execPath, ['--check', file]);
  const assessment = assessC3BWindow();
  assert.equal(assessment.status, 'blocked-by-hard-constraints');
  assert.equal(assessment.executionAuthorized, false);
  assert.ok(assessment.conflicts.some(c => c.id === 'complete-c3b-prohibited'));
  assert.equal(assessment.feasibility, 'unverified');
  assert.ok(assessment.conflicts.some(c => c.id === 'budget-overrun' && /60s/.test(c.effect)));
  assert.ok(assessment.decisionsRequired.length >= 3);
  const { stdout } = await execute(process.execPath, [C3B, '--assess']);
  assert.equal(JSON.parse(stdout).status, 'blocked-by-hard-constraints');
  await assert.rejects(fs.readdir(path.join(base, 'state')), /ENOENT/);
});
test('three real identities prove distinct generations, one READY and three owned stops', async t => {
  const { h, report, base } = await run(t);
  assert.equal(report.success, true, JSON.stringify(report.code) + ' ' + JSON.stringify(report.checks.filter(c => !c.passed)));
  assert.equal(report.code, 'ISOLATED_REAL_UNIT_TRIPLE_CHECK_PASSED');
  assert.deepEqual(Object.keys(report.units), [...ROLES]);
  assert.equal(report.units.guard.notifyAccess, 'main');
  assert.equal(report.records.order.join(','), 'prepare,finish');
  assert.deepEqual([report.records.workerPid, report.records.controllerPid, report.records.guardPid], [1001, 1002, 1003]);
  assert.ok(report.checks.every(c => c.passed));
  assert.equal(stops(h).length, 3);
  assert.deepEqual(report.cleanup.groups, { worker: true, controller: true, guard: true });
  assert.equal(report.cleanup.socketRemoved, true);
  assert.equal(report.cleanupVerified, true);
  assert.equal(report.productionUnitsChanged, false);
  assert.equal(report.publicAccess, false);
  assert.equal(report.lingerChanged, false);
  assert.equal(report.deploymentReady, false);
  const saved = JSON.parse(await fs.readFile(path.join(base, 'state', 'report.json'), 'utf8'));
  assert.equal(saved.success, true);
});
test('a guard whose READY is not accepted is reported', async t => {
  const { report } = await run(t, { guardActivating: true }, { waitMs: 300 });
  assert.equal(report.code, 'REAL_TRIPLE_GUARD_UNVERIFIED');
  assert.equal(report.success, false);
});
test('a changed owner of any unit freezes all three stops', async t => {
  const { h, report } = await run(t, { changeOwnerOnShow: 7 });
  assert.equal(report.cleanupError, 'REAL_TRIPLE_OWNER_CHANGED');
  assert.equal(report.cleanupVerified, false);
  assert.equal(stops(h).length, 0);
});
test('an unverified cgroup fails closed', async t => {
  const { report } = await run(t, {}, { inspectCgroup: async ({ afterStop }) => afterStop ? { groupEmpty: true } : { pidInUnitGroup: false } });
  assert.equal(report.code, 'REAL_TRIPLE_CGROUP_UNVERIFIED');
  assert.equal(report.success, false);
});
test('a replayed handshake or a wrong role pid fails closed', async t => {
  const replay = await run(t, { records: { 'controller.json': { order: ['prepare', 'prepare', 'finish'] } } });
  assert.equal(replay.report.code, 'REAL_TRIPLE_HANDSHAKE_UNVERIFIED');
  const wrongPid = await run(t, { records: { 'worker.json': { pid: 999 } } });
  assert.equal(wrongPid.report.code, 'REAL_TRIPLE_ROLE_PID_UNVERIFIED');
});
test('an already active unit name is refused before any submission', async t => {
  const { h, report } = await run(t, { initialActive: true });
  assert.equal(report.code, 'REAL_TRIPLE_ALREADY_ACTIVE');
  assert.equal(h.calls.some(c => c.exe === 'systemd-run'), false);
});
test('a --collect unit GC-ed before stop is recorded, not a failed cleanup', async t => {
  const { report } = await run(t, { stopNotLoaded: '-worker.service' });
  assert.equal(report.success, true, JSON.stringify(report.code));
  assert.deepEqual(report.alreadyCollected, ['worker']);
  assert.equal(report.cleanupVerified, true);
});
