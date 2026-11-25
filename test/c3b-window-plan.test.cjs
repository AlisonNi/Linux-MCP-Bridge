'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// C3-B authorization material regressions. The preflight is injected with a
// command stub; evidence review runs on synthetic private directories. No unit
// is created, started, stopped or notified by these tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const CLI = path.join(__dirname, '../scripts/c3b-window-plan.cjs');
const { BUDGET, LIMIT_SECONDS, buildC3BWindowPlan, assessC3BWindow, runC3BPrecheck, verifyRealUnitEvidence } = require(CLI);
const CLEAN_ENV = Object.freeze({ DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/user/1000/bus', XDG_RUNTIME_DIR: '/run/user/1000' });
async function fixture(t) {
  const base = await mkTempDir('.lb-c3b-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  return base;
}
function stub(options = {}) {
  const calls = [];
  const executeCommand = async (exe, args) => {
    calls.push({ exe, args });
    if (args.includes('list-units')) return { stdout: options.unitList || '', stderr: '' };
    if (args.includes('show')) {
      if (args.length === 2) return { stdout: options.manager === undefined ? 'Version=245\n' : options.manager, stderr: '' };
      return { stdout: 'ActiveState=inactive\nMainPID=0\n', stderr: '' };
    }
    return { stdout: '', stderr: '' };
  };
  return { calls, executeCommand };
}
async function precheck(t, options = {}) {
  const base = await fixture(t), s = stub(options);
  const result = await runC3BPrecheck({ executeCommand: s.executeCommand, env: options.env || CLEAN_ENV,
    platform: 'linux', nodeExecPath: process.execPath, stateRoot: base });
  return { result, calls: s.calls, base };
}
const checkNamed = (result, name) => result.checks.find(c => c.name === name);
async function writeEvidence(base, name, files) {
  const dir = path.join(base, name);
  await fs.mkdir(dir, { mode: 0o700 }); await fs.chmod(dir, 0o700);
  for (const [file, value] of Object.entries(files)) {
    const target = path.join(dir, file);
    await fs.writeFile(target, JSON.stringify(value) + '\n', { mode: 0o600 });
    await fs.chmod(target, 0o600);
  }
  return dir;
}
const BASE_FLAGS = Object.freeze({ success: true, cleanupVerified: true, deploymentReady: false,
  publicAccess: false, lingerChanged: false, productionUnitsChanged: false });
const SINGLE_REPORT = Object.freeze({ ...BASE_FLAGS, evidence: 'real-local-systemd-notify-acceptance',
  code: 'ISOLATED_REAL_UNIT_CHECK_PASSED', mainPid: 140472,
  commands: [
    { exe: 'systemctl', args: ['--user', 'show', '--unit=lb-realunit-a.service', '-p', 'LoadState'] },
    { exe: 'systemd-run', args: ['--user', '--unit=lb-realunit-a.service', '--property=Type=notify'] },
    { exe: 'systemctl', args: ['--user', '--no-block', 'stop', 'lb-realunit-a.service'] }
  ] });
const SINGLE_READY = Object.freeze({ sent: true, bytes: 7, senderPid: 140472, pid: 140472, readyObserved: false });
const PAIR_REPORT = Object.freeze({ ...BASE_FLAGS, evidence: 'real-local-systemd-two-unit-cooperation',
  code: 'ISOLATED_REAL_UNIT_PAIR_CHECK_PASSED', units: { controller: { mainPid: 180510 }, guard: { mainPid: 180518 } },
  handshake: { executionId: 'exec-1' },
  commands: [
    { exe: 'systemctl', args: ['--user', 'show', 'lb-realpair-b-controller.service'] },
    { exe: 'systemd-run', args: ['--user', '--unit=lb-realpair-b-guard.service'] },
    { exe: 'systemctl', args: ['--user', '--no-block', 'stop', 'lb-realpair-b-controller.service'] }
  ] });
const PAIR_CONTROLLER = Object.freeze({ pid: 180510, executionId: 'exec-1', order: ['prepare', 'finish'] });
const PAIR_GUARD = Object.freeze({ pid: 180518, ready: { sent: true, bytes: 7, senderPid: 180518 },
  handshake: [{ kind: 'prepare', executionId: 'exec-1' }, { kind: 'finish', executionId: 'exec-1' }] });

test('the plan is complete, bounded to 51s and explicitly unauthorized', async t => {
  const plan = buildC3BWindowPlan();
  assert.equal(plan.status, 'plan-only-not-authorized');
  assert.equal(plan.historicalPlan, true);
  assert.equal(plan.executionProhibited, true);
  assert.equal(plan.executionAuthorized, false);
  assert.equal(plan.deploymentReady, false);
  assert.equal(plan.persistentUnitsInstalled, false);
  assert.equal(plan.window.absoluteLimitSeconds, 51);
  assert.equal(plan.window.budgetSeconds, 51);
  assert.equal(BUDGET.reduce((s, x) => s + x.seconds, 0), LIMIT_SECONDS);
  assert.deepEqual(plan.units.map(u => u.role), ['worker', 'controller', 'guard']);
  assert.equal(plan.units.find(u => u.role === 'guard').notifyAccess, 'main');
  assert.ok(plan.commands.some(c => c.includes('--property=NotifyAccess=main')));
  assert.ok(plan.failureFreeze.some(x => /bare unit name/.test(x)));
  assert.ok(plan.rollback.some(x => /InvocationID and MainPID/.test(x)));
  assert.ok(plan.forbidden.includes('scripts/lb start|stop|restart|panic'));
  assert.ok(plan.requiredAuthorization.includes('separate complete maintenance authorization'));
  const { stdout } = await execute(process.execPath, [CLI, '--plan']);
  assert.equal(JSON.parse(stdout).executionAuthorized, false);
  const base = await fixture(t);
  assert.equal((await fs.readdir(base)).length, 0);
});
test('a clean read-only preflight is ready and never issues a mutating command', async t => {
  const { result, calls } = await precheck(t);
  assert.equal(result.ready, true, JSON.stringify(result.checks.filter(c => !c.passed)));
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.deploymentReady, false);
  assert.equal(result.evidence, 'c3b-read-only-precheck');
  assert.equal(checkNamed(result, 'platform-linux').passed, true);
  assert.equal(calls.every(c => c.exe === 'systemctl' && c.args[0] === '--user'), true);
  assert.equal(calls.some(c => c.args.includes('systemd-run') || c.args.includes('start') ||
    c.args.includes('daemon-reload') || c.args.includes('enable')), false);
  assert.ok(checkNamed(result, 'source-digests-recorded').passed);
  assert.equal(Object.keys(result.snapshot.sourceDigests).length, 8);
  assert.ok(checkNamed(result, 'device-headroom-available').passed);
  assert.deepEqual(result.snapshot.leftoverLabUnits, []);
});
test('a leftover lab unit makes the preflight refuse to recommend a window', async t => {
  const { result } = await precheck(t, { unitList: 'lb-realunit-a.service loaded active running\nlocalbridge.service loaded active running\n' });
  assert.equal(result.ready, false);
  assert.deepEqual(result.snapshot.leftoverLabUnits, ['lb-realunit-a.service']);
  assert.equal(checkNamed(result, 'no-leftover-lab-units').passed, false);
});
test('a leftover state lock freezes the preflight', async t => {
  const base = await fixture(t);
  await fs.mkdir(path.join(base, 'worker-lab'));
  const s = stub();
  const result = await runC3BPrecheck({ executeCommand: s.executeCommand, env: CLEAN_ENV,
    platform: 'linux', nodeExecPath: process.execPath, stateRoot: base });
  assert.equal(checkNamed(result, 'no-leftover-state-locks').passed, false);
  assert.equal(result.ready, false);
});
test('a missing user bus or user manager is reported, not assumed', async t => {
  const noBus = await precheck(t, { env: { XDG_RUNTIME_DIR: '/run/user/1000' } });
  assert.equal(checkNamed(noBus.result, 'user-bus-present').passed, false);
  assert.equal(noBus.result.ready, false);
  const noManager = await precheck(t, { manager: '' });
  assert.equal(checkNamed(noManager.result, 'user-manager-available').passed, false);
  assert.equal(noManager.result.ready, false);
});
test('the independent reviewer verifies both real evidence shapes', async t => {
  const base = await fixture(t);
  const single = await writeEvidence(base, 'single', { 'report.json': SINGLE_REPORT, 'ready.json': SINGLE_READY });
  const pair = await writeEvidence(base, 'pair', { 'report.json': PAIR_REPORT,
    'controller.json': PAIR_CONTROLLER, 'guard.json': PAIR_GUARD });
  const a = await verifyRealUnitEvidence(single), b = await verifyRealUnitEvidence(pair);
  assert.equal(a.kind, 'single'); assert.equal(a.verified, true, JSON.stringify(a.checks));
  assert.equal(b.kind, 'pair'); assert.equal(b.verified, true, JSON.stringify(b.checks));
  assert.ok(a.checks.every(c => c.passed)); assert.ok(b.checks.every(c => c.passed));
});
test('the reviewer rejects production-unit writes, unverified cleanup and forged READY', async t => {
  const base = await fixture(t);
  const dirty = { ...SINGLE_REPORT, commands: [...SINGLE_REPORT.commands,
    { exe: 'systemctl', args: ['--user', 'stop', 'localbridge.service'] }] };
  const a = await verifyRealUnitEvidence(await writeEvidence(base, 'dirty', { 'report.json': dirty, 'ready.json': SINGLE_READY }));
  assert.equal(a.verified, false);
  assert.equal(a.checks.find(c => c.name === 'no-production-unit-writes').passed, false);
  assert.equal(a.checks.find(c => c.name === 'command-whitelist').passed, false);
  const b = await verifyRealUnitEvidence(await writeEvidence(base, 'unclean',
    { 'report.json': { ...SINGLE_REPORT, cleanupVerified: false }, 'ready.json': SINGLE_READY }));
  assert.equal(b.checks.find(c => c.name === 'cleanup-verified').passed, false);
  const c = await verifyRealUnitEvidence(await writeEvidence(base, 'forged',
    { 'report.json': SINGLE_REPORT, 'ready.json': { ...SINGLE_READY, senderPid: 999 } }));
  assert.equal(c.verified, false);
  assert.equal(c.checks.find(c => c.name === 'ready-record-consistent').passed, false);
});
test('the reviewer rejects a replayed pair handshake, open flags and loose permissions', async t => {
  const base = await fixture(t);
  const replay = await writeEvidence(base, 'replay', { 'report.json': PAIR_REPORT,
    'controller.json': { ...PAIR_CONTROLLER, order: ['prepare', 'prepare', 'finish'] }, 'guard.json': PAIR_GUARD });
  const a = await verifyRealUnitEvidence(replay);
  assert.equal(a.verified, false);
  assert.equal(a.checks.find(c => c.name === 'pair-ready-and-handshake-consistent').passed, false);
  const b = await verifyRealUnitEvidence(await writeEvidence(base, 'open',
    { 'report.json': { ...SINGLE_REPORT, deploymentReady: true }, 'ready.json': SINGLE_READY }));
  assert.equal(b.checks.find(c => c.name === 'flags-closed').passed, false);
  const loose = await writeEvidence(base, 'loose', { 'report.json': SINGLE_REPORT, 'ready.json': SINGLE_READY });
  await fs.chmod(path.join(loose, 'report.json'), 0o644);
  const c = await verifyRealUnitEvidence(loose);
  assert.equal(c.checks.find(c => c.name === 'evidence-files-private').passed, false);
});
test('a missing report is reported as missing, never assumed verified', async t => {
  const base = await fixture(t);
  const dir = path.join(base, 'empty');
  await fs.mkdir(dir, { mode: 0o700 });
  const result = await verifyRealUnitEvidence(dir);
  assert.equal(result.kind, 'missing');
  assert.equal(result.verified, false);
});

// 本机 static review; EV-02/EV-04 boundaries, never real product evidence.
test('assessment distinguishes independent terminal authority, upper budgets and hard prohibitions', async () => {
  const result = assessC3BWindow();
  assert.equal(result.assessmentVersion, 2);
  assert.equal(result.status, 'blocked-by-hard-constraints');
  assert.equal(result.feasibility, 'unverified');
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.deploymentReady, false);
  assert.equal(result.absoluteLimitSeconds, 51);
  assert.equal(result.evidenceTier, '本机');
  const authority = result.verifiedMechanisms.find(x => x.id === 'terminal-authority');
  assert.equal(authority.ordinaryStopRequiresAllowStop, true);
  assert.equal(authority.nativeTerminalRequiresAllowStop, false);
  assert.ok(result.verifiedMechanisms.some(x => x.id === 'handoff-orchestration'));
  assert.ok(result.conflicts.some(x => x.id === 'complete-c3b-prohibited' && x.kind === 'hard-constraint'));
  assert.ok(result.conflicts.some(x => x.id === 'unit-collection' && x.kind === 'implementation-gap'));
  assert.ok(result.conflicts.some(x => x.id === 'budget-overrun' && x.kind === 'unverified-worst-case-bound'));
  assert.ok(!result.conflicts.some(x => x.id === 'allow-stop'));
  assert.doesNotMatch(result.safeAlternative, /--run/);
  // CLI consumers must see the corrected classification, not an old static six-conflict payload.
  const { stdout } = await execute(process.execPath, [CLI, '--assess']);
  assert.deepEqual(JSON.parse(stdout), result);
});
