'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// Stop-matrix orchestration regressions. Every systemd call, artifact build,
// cgroup probe and role record is injected; no real unit is touched.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { ACK, SCENARIOS, planStopMatrix, matrixProperties, runStopScenario,
  runStopMatrix } = require('../scripts/real-unit-matrix-check.cjs');
const ROOT = '/user.slice/user-1000.slice/user@1000.service/';
const BASE = Object.freeze({ LoadState: 'loaded', ActiveState: 'active', SubState: 'running',
  ExecMainStartTimestamp: 'Tue 2026-11-10 16:00:00 CST', ActiveEnterTimestamp: 'Tue 2026-11-10 16:00:01 CST' });
const EXEC = '22222222-2222-4222-8222-222222222222';
const CRECORD = Object.freeze({ version: 1, role: 'controller', pid: 4242, executionId: EXEC,
  prepareCount: 1, finishCount: 1, order: ['prepare', 'finish'], expired: false, error: null });
const GRECORD = Object.freeze({ version: 1, role: 'guard', pid: 5353,
  ready: { sent: true, bytes: 7, senderPid: 5353, readyObserved: false, deploymentReady: false },
  handshake: [{ kind: 'prepare', executionId: EXEC }, { kind: 'finish', executionId: EXEC }], expired: false, error: null });
async function fixture(t) {
  const base = await mkTempDir('.lb-realmatrix-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  return base;
}
function stateFor(unit, role) {
  return { ...BASE, MainPID: role === 'controller' ? '4242' : '5353',
    InvocationID: (role === 'controller' ? 'a' : 'b').repeat(32), ControlGroup: ROOT + unit,
    Type: role === 'controller' ? 'exec' : 'notify', NotifyAccess: role === 'controller' ? 'none' : 'main' };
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
      if (options.initialActive && !states.has(unit)) states.set(unit, stateFor(unit, unit.includes('-guard.service') ? 'guard' : 'controller'));
      if (options.changeOwnerOnShow === shows && unit && states.get(unit)) states.set(unit, { ...states.get(unit), InvocationID: 'c'.repeat(32) });
      return { stdout: stdout(states.get(unit) ?? null), stderr: '' };
    }
    if (exe === 'systemd-run') {
      const unit = args.find(a => a.startsWith('--unit=')).slice('--unit='.length);
      const role = unit.includes('-guard.service') ? 'guard' : 'controller';
      const state = stateFor(unit, role);
      if (options.autoExpire && unit.includes('-expiry-')) Object.assign(state, { ActiveState: 'inactive', SubState: 'dead', MainPID: '0' });
      states.set(unit, state);
      const dirs = args.filter(a => a.startsWith(options.base) && !a.endsWith('.cjs') && !a.endsWith('/transport'));
      const stateDir = dirs[dirs.length - 1];
      if (role === 'guard' && stateDir && options.writeRecords !== false) {
        await fs.mkdir(stateDir, { recursive: true });
        await fs.writeFile(path.join(stateDir, 'controller.json'), JSON.stringify({ ...CRECORD, ...(options.controllerRecord || {}) }) + '\n', { mode: 0o600 });
        await fs.writeFile(path.join(stateDir, 'guard.json'), JSON.stringify({ ...GRECORD, ...(options.guardRecord || {}) }) + '\n', { mode: 0o600 });
      }
      return { stdout: '', stderr: '' };
    }
    if (exe === 'systemctl' && (args.includes('stop') || args.includes('kill'))) {
      const unit = args.find(a => a.endsWith('.service'));
      if (options.stopNotLoaded && args.includes('stop') && unit.includes(options.stopNotLoaded)) {
        states.set(unit, null);
        const error = new Error('Command failed: systemctl --user --no-block stop ' + unit);
        error.stderr = 'Failed to stop ' + unit + ': Unit ' + unit + ' not loaded.\n';
        throw error;
      }
      if (!(options.keepAliveOnKill && args.includes('kill'))) states.set(unit, null);
      return { stdout: '', stderr: '' };
    }
    return { stdout: '', stderr: '' };
  };
  return { calls, executeCommand };
}
async function matrix(t, harnessOptions = {}, extra = {}) {
  const base = await fixture(t), h = harness({ ...harnessOptions, base });
  const report = await runStopMatrix({ ack: ACK, executeCommand: h.executeCommand, base: path.join(base, 'matrix'),
    waitMs: extra.waitMs ?? 500,
    prepareTransport: async () => ({ receipt: { sourceHash: 'fixture' } }),
    inspectCgroup: async ({ afterStop }) => afterStop ? { groupEmpty: true } : { pidInUnitGroup: true },
    ...extra });
  return { h, report, base };
}
const cmds = (h, token) => h.calls.filter(c => c.args.some(a => String(a).includes(token)));

test('the plan lists all five scenarios, is refusal-only and touches nothing without ACK', async t => {
  const base = await fixture(t), h = harness({ base });
  const refused = await runStopMatrix({ ack: undefined, executeCommand: h.executeCommand, base: path.join(base, 'matrix') });
  assert.equal(refused.code, 'REAL_MATRIX_CONFIRMATION_REQUIRED');
  assert.equal(h.calls.length, 0);
  await assert.rejects(fs.stat(path.join(base, 'matrix')), /ENOENT/);
  const plan = planStopMatrix();
  assert.deepEqual(plan.scenarios.map(s => s.name), [...SCENARIOS]);
  assert.equal(plan.confirmationRequired, true);
  assert.equal(plan.deploymentReady, false);
  assert.ok(plan.forbidden.includes('allowStop=true'));
  assert.match(JSON.stringify(plan.commands), /--signal=SIGKILL/);
  assert.match(JSON.stringify(plan.commands), /BOTH still-active owners/);
  assert.ok(plan.failureCleanup.some(x => /changed owner freezes all stops/.test(x)));
  assert.ok(matrixProperties('guard', 'u.service', 'expiry').includes('--property=RuntimeMaxSec=8'));
  assert.ok(matrixProperties('guard', 'u.service', 'maintenance').includes('--property=RuntimeMaxSec=45'));
});
test('all five isolated scenarios pass with distinct generations and honest cleanup', async t => {
  const { h, report, base } = await matrix(t, { autoExpire: true });
  assert.equal(report.success, true, JSON.stringify(report.code) + ' ' + JSON.stringify(report.scenarios.map(s => s.code)));
  assert.equal(report.code, 'ISOLATED_STOP_MATRIX_PASSED');
  assert.deepEqual(report.scenarios.map(s => s.scenario), [...SCENARIOS]);
  assert.ok(report.scenarios.every(s => s.success && s.cleanupVerified && s.productionUnitsChanged === false &&
    s.cleanup.socketRemoved === true));
  const byName = Object.fromEntries(report.scenarios.map(s => [s.scenario, s]));
  assert.equal(byName.maintenance.handshake.order.join(','), 'prepare,finish');
  assert.equal(byName['normal-stop'].handshakeSkipped, true);
  assert.equal(byName.panic.immediate, true);
  assert.equal(byName['hard-exit'].hardExit.verified, true);
  assert.equal(byName.expiry.expiry.retiredByManager, true);
  assert.deepEqual(byName.expiry.cleanup.stopped, []);
  assert.equal(cmds(h, '--signal=SIGKILL').length, 1);
  assert.equal(h.calls.filter(c => c.exe === 'systemctl' && c.args.includes('stop')).length, 7);
  assert.ok(report.scenarios.every(s => s.identities.controller.invocationId !== s.identities.guard.invocationId));
  assert.equal(report.productionUnitsChanged, false);
  assert.equal(report.publicAccess, false);
  assert.equal(report.lingerChanged, false);
  assert.equal(report.deploymentReady, false);
  const saved = JSON.parse(await fs.readFile(path.join(base, 'matrix', 'matrix-report.json'), 'utf8'));
  assert.equal(saved.success, true);
  assert.equal(saved.scenarios.length, SCENARIOS.length);
});
test('a changed owner freezes all stops for that scenario and fails the matrix', async t => {
  const { h, report } = await matrix(t, { autoExpire: true, changeOwnerOnShow: 5 });
  assert.equal(report.success, false);
  assert.equal(report.code, 'REAL_MATRIX_SCENARIO_FAILED');
  assert.equal(report.scenarios[0].cleanupError, 'REAL_MATRIX_OWNER_CHANGED');
  assert.equal(h.calls.filter(c => c.exe === 'systemctl' && c.args.includes('stop')).length, 0);
});
test('a replayed handshake fails maintenance', async t => {
  const { report } = await matrix(t, { autoExpire: true,
    controllerRecord: { order: ['prepare', 'prepare', 'finish'], prepareCount: 2 } });
  assert.equal(report.scenarios[0].code, 'REAL_MATRIX_HANDSHAKE_UNVERIFIED');
  assert.equal(report.success, false);
});
test('a cgroup probe mismatch fails closed', async t => {
  const { report } = await matrix(t, { autoExpire: true },
    { inspectCgroup: async ({ afterStop }) => afterStop ? { groupEmpty: true } : { pidInUnitGroup: false } });
  assert.equal(report.scenarios[0].code, 'REAL_MATRIX_CGROUP_UNVERIFIED');
  assert.equal(report.success, false);
});
test('an expiry that never retires is reported instead of being stopped quietly', async t => {
  const { report } = await matrix(t, {}, { waitMs: 300 });
  const expiry = report.scenarios.find(s => s.scenario === 'expiry');
  assert.equal(expiry.code, 'REAL_MATRIX_EXPIRY_UNVERIFIED');
});
test('a hard exit that does not retire the controller is reported', async t => {
  const { report } = await matrix(t, { autoExpire: true, keepAliveOnKill: true }, { waitMs: 300 });
  const hard = report.scenarios.find(s => s.scenario === 'hard-exit');
  assert.equal(hard.code, 'REAL_MATRIX_HARD_EXIT_UNVERIFIED');
});
test('an already active unit name is refused before any submission', async t => {
  const { h, report } = await matrix(t, { autoExpire: true, initialActive: true });
  assert.equal(report.scenarios[0].code, 'REAL_MATRIX_ALREADY_ACTIVE');
  assert.equal(h.calls.some(c => c.exe === 'systemd-run'), false);
});
test('a --collect unit retired between owner check and stop is recorded, not a failed cleanup', async t => {
  const { report } = await matrix(t, { autoExpire: true, stopNotLoaded: '-panic-controller.service' });
  assert.equal(report.success, true, JSON.stringify(report.scenarios.map(s => s.code)));
  const panic = report.scenarios.find(s => s.scenario === 'panic');
  assert.deepEqual(panic.cleanup.alreadyCollected, ['controller']);
  assert.equal(panic.cleanupVerified, true);
});
test('an unknown scenario is refused', async t => {
  const base = await fixture(t), h = harness({ base });
  const result = await runStopScenario({ scenario: 'bogus', executeCommand: h.executeCommand,
    stateDirectory: path.join(base, 'state'), units: { controller: 'c.service', guard: 'g.service' }, waitMs: 200,
    prepareTransport: async () => ({ receipt: {} }),
    inspectCgroup: async () => ({ groupEmpty: true, pidInUnitGroup: true }) });
  assert.equal(result.code, 'REAL_MATRIX_SCENARIO_INVALID');
  assert.equal(h.calls.length, 0);
});
