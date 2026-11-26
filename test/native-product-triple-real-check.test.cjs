'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const crypto = require('node:crypto');
const execute = promisify(execFile);
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts/native-product-triple-real-check.cjs');
const { plan, runCheck, actionQuota, ACK, EVIDENCE, UNIT_PREFIX, ROLES, MAX_UNITS,
  BUSINESS_UNITS } = require(CLI);

const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const render = props => Object.entries(props).map(([k, v]) => k + '=' + v).join('\n') + '\n';
const inert = calls => async (exe, args) => { calls.push({ exe, argv: [...args] }); return { stdout: '', stderr: '' }; };

test('the triple plan is an authorized isolated run and still denies production promotion', () => {
  const p = plan();
  assert.equal(p.evidence, EVIDENCE);
  assert.equal(p.confirmationRequired, true);
  assert.equal(p.acknowledgement, 'LOCALBRIDGE_NATIVE_PRODUCT_TRIPLE_REAL_ACK=' + ACK);
  assert.equal(p.authorization.threeRoleProductAuthorized, true);
  assert.equal(p.authorization.productionEntrySelected, false);
  assert.equal(p.authorization.c1c4EvidenceClaimed, false);
  assert.equal(p.authorization.deploymentReady, false);
  assert.equal(p.deploymentReady, false);
  assert.equal(p.c1c4EvidenceClaimed, false);
  assert.equal(p.productionUnitsChanged, false);
  assert.equal(p.publicAccess, false);
  assert.equal(p.lingerChanged, false);
});

test('the triple plan binds three UUID units and keeps the forbidden set intact', () => {
  const p = plan();
  assert.equal(p.units.prefix, UNIT_PREFIX);
  assert.equal(p.units.max, MAX_UNITS);
  assert.deepEqual(ROLES, ['worker', 'controller', 'guard']);
  assert.equal(p.units.collect, true);
  assert.equal(p.units.restart, 'no');
  assert.match(p.units.naming, /lb-realpair-<uuid>-<role>\.service/);
  assert.equal(p.actionQuota.includes('allowStop stays false'), true);
  assert.equal(p.socketBudget.maxBytes, 107);
  assert.equal(p.socketBudget.runDirectory, 'ntr-<12 hex>');
  assert.deepEqual(BUSINESS_UNITS, ['localbridge.service', 'localbridge-tailscaled.service', 'localbridge-worker-lab.service']);
  for (const item of ['allowStop=true', 'bare PID kill', 'pkill', 'daemon-reload', 'linger',
    'reset-failed', 'scripts/lb start|stop|restart|panic', 'Git operations', 'ROLLOUT', 'P3'])
    assert.equal(p.forbidden.includes(item), true, item);
  assert.equal(p.evidenceTargets.length, 4);
  assert.equal(p.stages.length, 6);
});

test('no acknowledgement means no command and no unit', async () => {
  const calls = [];
  const report = await runCheck({ ack: null, command: inert(calls), stateRoot: os.tmpdir() });
  assert.equal(report.status, 'ack-required');
  assert.equal(calls.length, 0);
  assert.equal(report.commands.length, 0);
});

test('a failed readonly preflight refuses the run before any unit is created', async () => {
  const calls = [];
  const report = await runCheck({ ack: ACK, command: inert(calls), stateRoot: path.join(os.tmpdir(), 'lb-triple-preflight-absent') });
  assert.equal(report.status, 'preflight-refused');
  assert.equal(report.preflight.passed, false);
  assert.equal(calls.some(c => c.exe === SYSTEMD_RUN && c.argv.some(a => a.startsWith('--unit='))), false);
});

test('the CLI is plan-only by default and refuses unacknowledged --run', async () => {
  const planned = await execute(process.execPath, [CLI, '--plan'], { cwd: ROOT });
  assert.equal(JSON.parse(planned.stdout).authorization.threeRoleProductAuthorized, true);
  const refused = await execute(process.execPath, [CLI, '--run'], { cwd: ROOT }).catch(e => e);
  assert.equal(refused.code, 1);
  assert.equal(JSON.parse(refused.stdout).status, 'ack-required');
  const help = await execute(process.execPath, [CLI, '--help'], { cwd: ROOT });
  assert.match(help.stdout, /--plan/);
  const bad = await execute(process.execPath, [CLI, '--fix'], { cwd: ROOT }).catch(e => e);
  assert.equal(bad.code, 2);
  assert.match(bad.stderr, /OPTIONS_REFUSED/);
});

test('the action quota is per unit, forbid-only and never opens allowStop', () => {
  const quota = actionQuota([
    { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', UNIT_PREFIX + 'a-worker.service'] },
    { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', UNIT_PREFIX + 'a-worker.service'] },
    { exe: SYSTEMCTL, argv: ['--user', 'list-units'] }
  ]);
  assert.equal(quota.perUnit[UNIT_PREFIX + 'a-worker.service'], 2);
  assert.equal(quota.overQuota, true);
  assert.equal(quota.allowStop, false);
  assert.equal(actionQuota([{ exe: SYSTEMCTL, argv: ['--user', 'pkill'] }]).forbidden, 1);
  // Production names never carry the lab prefix, so the ledger must supply them.
  const known = ['localbridge-controller-v2-aa.service', 'localbridge-worker-v2-bb.service',
    'localbridge-guard-v2-cc.service'];
  const production = actionQuota([
    { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', known[0]] },
    { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', known[1]] }
  ], known);
  assert.deepEqual(Object.keys(production.perUnit).sort(), [known[0], known[1]].sort());
  assert.equal(production.overQuota, false);
  assert.equal(actionQuota([{ exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', 'lb-realpair-x.service'] }], known).stopTargets.length, 0);
});

// Full-injection harness. The product composition is an injected factory so the
// test never submits a real unit: only the script's own orchestration, identity
// judgement, quota and terminal matrix are exercised. No real unit is created.
async function injectedRun(t) {
  const stateRoot = await mkTempDir('.lb-ti-');
  t.after(async () => { await fs.rm(stateRoot, { recursive: true, force: true }); });
  const uid = process.getuid();
  const state = { units: {}, invocationIds: Object.fromEntries(ROLES.map(r => [r, crypto.randomBytes(16).toString('hex')])),
    pid: process.pid, stoppedUnits: new Set(), groupProcs: '', guardType: 'notify', guardStandby: false,
    onShow: null, showCount: 0, stopFails: false, startError: null };
  const calls = [];
  const notFound = unit => ({ Id: unit, LoadState: 'not-found', ActiveState: 'inactive', SubState: 'dead',
    MainPID: '0', InvocationID: '', ControlGroup: '', Type: '', NotifyAccess: '',
    RuntimeMaxUSec: '0', TimeoutStopUSec: '', ActiveEnterTimestampMonotonic: '0' });
  const active = (unit, role) => ({ Id: unit, LoadState: 'loaded',
    ActiveState: role === 'guard' && state.guardStandby ? 'activating' : 'active',
    SubState: role === 'guard' && state.guardStandby ? 'start' : 'running',
    MainPID: String(state.pid + ROLES.indexOf(role)), InvocationID: state.invocationIds[role],
    ControlGroup: `/user.slice/user-${uid}.slice/user@${uid}.service/` + unit,
    Type: role === 'guard' ? state.guardType : 'exec',
    NotifyAccess: role === 'guard' ? 'main' : 'none',
    RuntimeMaxUSec: '60s', TimeoutStopUSec: '15s', ActiveEnterTimestampMonotonic: '1000' });
  const command = async (exe, args) => {
    calls.push({ exe, argv: [...args] });
    if (exe === SYSTEMD_RUN && args.includes('--help')) return { stdout: 'usage: systemd-run --collect', stderr: '' };
    if (exe === SYSTEMCTL && args[1] === 'is-system-running') return { stdout: 'running\n', stderr: '' };
    if (exe === SYSTEMCTL && args[1] === 'list-units') return { stdout: '', stderr: '' };
    if (exe === SYSTEMCTL && args[1] === 'show') {
      const unit = args[2], role = ROLES.find(r => state.units[r] === unit);
      if (!role) return { stdout: render(notFound(unit)), stderr: '' };
      const props = state.stoppedUnits.has(unit) ? notFound(unit) : active(unit, role);
      const next = state.onShow ? state.onShow({ props, role, index: state.showCount++ }) : props;
      return { stdout: render(next || props), stderr: '' };
    }
    if (exe === SYSTEMCTL && args[1] === '--no-block' && args[2] === 'stop') {
      state.stoppedUnits.add(args[3]);
      return { stdout: '', stderr: '' };
    }
    throw new Error('INJECTED_ARGV_REFUSED: ' + exe + ' ' + args.join(' '));
  };
  const productFactory = ({ registry }) => ({
    async start() {
      if (state.startError) {
        // Simulates a failure after the ledger allocation but before any submit.
        if (state.allocateBeforeThrow) for (const role of ROLES) state.units[role] = (await registry.allocate(role)).unit;
        throw state.startError;
      }
      for (const role of ROLES) state.units[role] = (await registry.allocate(role)).unit;
      return { sessionId: 'injected-session', port: 1,
        async stop() {
          if (state.stopFails) return { phase: 'unverified' };
          for (const unit of Object.values(state.units)) state.stoppedUnits.add(unit);
          return { phase: 'closed', terminal: { readyObserved: true, notifyAttempted: true,
            controllerExitVerified: true, workerExitVerified: true, guardExitVerified: true,
            verified: true, admitted: false, evidence: 'native-adapter-local-unaccepted' } };
        } };
    }
  });
  const readUnitFile = async file => {
    if (file.endsWith('/cgroup.procs')) {
      if (!state.groupProcs) { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e; }
      return state.groupProcs;
    }
    const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e;
  };
  const run = extra => runCheck({ ack: ACK, command, stateRoot,
    productFactory, driverFactory: options => { state.driverOptions = options; return { injected: true }; },
    prepareTransport: async () => ({ receipt: { binaryHash: 'injected' } }),
    probeExists: async p => !String(p).startsWith(stateRoot + path.sep + 'ntr-'),
    transientNames: async () => [], readUnitFile, probePid: async () => false, ...extra });
  return { state, calls, stateRoot, run };
}

const stage = (report, name) => report.stages.find(s => s.name === name);

test('an injected triple run verifies all nine conditions with zero residual units', async t => {
  const h = await injectedRun(t), report = await h.run();
  assert.equal(report.status, 'verified', JSON.stringify(report.verification));
  assert.deepEqual(report.verification, { preflightPassed: true, threeUnitsAllocated: true,
    identityVerified: true, e2Formed: true, terminalClosed: true, unitsCollected: true,
    groupsEmpty: true, noResidualPids: true, actionQuotaOk: true });
  assert.equal(new Set(ROLES.map(r => report.units[r].unit)).size, MAX_UNITS);
  assert.equal(new Set(ROLES.map(r => report.identity[r].mainPid)).size, MAX_UNITS);
  assert.equal(report.identity.guard.type, 'notify');
  assert.equal(report.wiring.allowStop, false);
  assert.equal(report.wiring.startupAbortAdapter, true);
  // nativeProduct:true is the registration isNativeProductDriver() checks; without
  // it createNativeProduct() fails its option gate on the very first line.
  assert.equal(report.wiring.nativeProduct, true);
  assert.equal(report.wiring.stagedGuardPolicy, true);
  assert.equal(h.state.driverOptions.nativeProduct, true);
  assert.equal(h.state.driverOptions.stagedGuardPolicy, true);
  assert.equal(h.state.driverOptions.allowStop, false);
  assert.equal(h.state.driverOptions.startupAbortAdapter, true);
  assert.equal(report.wiring.artifactsHash, 'injected');
  assert.equal(report.actionQuota.allowStop, false);
  assert.equal(report.wiring.transportDirectory.endsWith('/transport'), true);
  // Every socket lives under the registry directory; a 32-hex run name already
  // exceeds sun_path before the file name is appended.
  assert.equal(stage(report, 'private-run-directory').value.socketPathMaxBytes <= 107, true);
  assert.equal(report.evidenceDirectory.includes('/ntr-'), true);
  // READY was observed and the terminal chain verified, but an isolated run never
  // applies for admission: reading this as a C2 admission result would overstate it.
  assert.equal(report.productOutcome.readyObserved, true);
  assert.equal(report.productOutcome.terminalVerified, true);
  assert.equal(report.productOutcome.admitted, false);
  assert.equal(report.productOutcome.evidence, 'native-adapter-local-unaccepted');
  const persisted = JSON.parse(await fs.readFile(path.join(report.evidenceDirectory, 'report.json'), 'utf8'));
  assert.equal(persisted.status, 'verified');
  assert.ok(h.calls.every(c => c.exe === SYSTEMCTL || c.exe === SYSTEMD_RUN));
});

test('a startup failure with verified cleanup is reported as such and never claims E2', async t => {
  const h = await injectedRun(t);
  h.state.startError = Object.assign(new Error('WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED'), {
    startup: { startupRegisteredVerified: false, failureStage: 'submit-guard', failureCode: 'WORKER_NATIVE_CONTROL_UNVERIFIED',
      startupAbort: { cleanupVerified: true, evidencePersisted: true, unverifiedTargets: 0, frozen: [] } } });
  h.state.allocateBeforeThrow = true;
  const report = await h.run();
  assert.equal(report.status, 'startup-failed-cleanup-verified');
  assert.equal(report.session, null);
  assert.equal(report.startup.failureStage, 'submit-guard');
  assert.equal(report.verification, null);
  assert.equal(report.submission.allocatedRoles, 3);
  assert.equal(report.submission.abortPermitArmed, false);
});

test('a refusal that never allocated or submitted is not reported as cleanup failure', async t => {
  const h = await injectedRun(t);
  // Exactly the observed first real run: the factory refused its option gate.
  h.state.startError = new Error('WORKER_NATIVE_PRODUCT_UNVERIFIED');
  const report = await h.run();
  assert.equal(report.status, 'startup-refused-before-submit');
  assert.equal(report.units, null);
  assert.equal(report.startup, null);
  assert.equal(report.submission.unitCommands, 0);
  assert.equal(report.submission.abortPermitArmed, false);
  assert.equal(report.submission.allocatedRoles, 0);
  assert.equal(report.actionQuota.stopTargets.length, 0);
});

test('a startup failure without verified cleanup is never upgraded', async t => {
  const h = await injectedRun(t);
  h.state.allocateBeforeThrow = true;
  h.state.startError = Object.assign(new Error('WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED'), {
    startup: { startupRegisteredVerified: false, failureStage: 'submit-worker', failureCode: 'WORKER_NATIVE_WORKER_UNVERIFIED',
      startupAbort: { cleanupVerified: false, evidencePersisted: true, unverifiedTargets: 1, frozen: ['worker'] } } });
  const report = await h.run();
  assert.equal(report.status, 'startup-failed-cleanup-unverified');
  assert.equal(report.startup.startupAbort.unverifiedTargets, 1);
});

test('an unstable identity refuses verification', async t => {
  const h = await injectedRun(t);
  let seen = 0;
  h.state.onShow = ({ props, role }) => role === 'worker' && seen++ === 1 ? { ...props, InvocationID: 'b'.repeat(32) } : props;
  const report = await h.run();
  assert.equal(report.status, 'unverified');
  assert.equal(stage(report, 'three-role-identity').code, 'WORKER_TRIPLE_IDENTITY_UNSTABLE');
  assert.equal(report.verification.identityVerified, false);
});

test('a non-notify guard refuses verification', async t => {
  const h = await injectedRun(t);
  h.state.guardType = 'exec';
  const report = await h.run();
  assert.equal(report.status, 'unverified');
  assert.equal(stage(report, 'three-role-identity').code, 'WORKER_TRIPLE_GUARD_NOTIFY_UNVERIFIED');
});

test('a guard still in standby is accepted like the production verifier', async t => {
  const h = await injectedRun(t);
  h.state.guardStandby = true;
  const report = await h.run();
  assert.equal(report.status, 'verified', JSON.stringify(report.verification));
  assert.equal(report.identity.guard.phase, 'standby');
  assert.equal(report.identity.worker.phase, 'running');
  assert.equal(report.identitySnapshots.guard.activeState, 'activating');
  assert.equal(report.identitySnapshots.guard.subState, 'start');
});

test('a retained terminal refuses verification and still retires each unit once', async t => {
  const h = await injectedRun(t);
  h.state.stopFails = true;
  const report = await h.run();
  assert.equal(report.status, 'unverified');
  assert.equal(stage(report, 'e2-close').code, 'WORKER_TRIPLE_TERMINAL_UNVERIFIED');
  assert.equal(report.verification.terminalClosed, false);
  assert.equal(report.verification.unitsCollected, false);
  assert.deepEqual(report.emergencyCleanup, ['worker', 'controller', 'guard']);
  assert.equal(Object.values(report.actionQuota.perUnit).every(n => n === 1), true);
});

test('a populated cgroup after cleanup is never verified', async t => {
  const h = await injectedRun(t);
  h.state.groupProcs = '4242\n';
  const report = await h.run();
  assert.equal(report.status, 'unverified');
  assert.equal(report.verification.groupsEmpty, false);
});

test('emergency cleanup refuses to stop a generation-replaced unit with mismatched InvocationID', async t => {
  const h = await injectedRun(t);
  h.state.stopFails = true;
  let replaced = false;
  h.state.onShow = ({ props, role, index }) => {
    // After the initial 6 identity shows (2 per role) and 3 terminal-observation shows,
    // simulate a same-name generation replacement on guard during finally emergencyCleanup.
    if (role === 'guard' && index >= 9) {
      replaced = true;
      return { ...props, InvocationID: 'f'.repeat(32) };
    }
    return props;
  };
  const report = await h.run();
  assert.equal(replaced, true);
  assert.equal(report.status, 'unverified');
  assert.deepEqual(report.emergencyCleanup, ['worker', 'controller']);
  assert.equal(report.emergencyCleanupRefused.length, 1);
  assert.equal(report.emergencyCleanupRefused[0].role, 'guard');
  assert.equal(report.emergencyCleanupRefused[0].reason, 'invocation-id-mismatch');
  assert.equal(h.calls.some(c => c.argv.includes('stop') && c.argv.includes(h.state.units.guard)), false);
});

test('emergency cleanup refuses to stop when original identity was never verified', async t => {
  const h = await injectedRun(t);
  h.state.guardType = 'exec'; // causes three-role-identity to fail before report.identity is set
  h.state.stopFails = true;
  const report = await h.run();
  assert.equal(report.status, 'unverified');
  assert.equal(report.emergencyCleanup, undefined);
  assert.equal(report.emergencyCleanupRefused.length, 3);
  assert.equal(report.emergencyCleanupRefused.every(r => r.reason === 'missing-original-identity'), true);
  assert.equal(h.calls.some(c => c.argv.includes('stop')), false);
});

test('emergency cleanup refuses to stop once the 51-second startup cleanup window has elapsed', async t => {
  const h = await injectedRun(t);
  h.state.stopFails = true;
  let calls = 0;
  const baseNow = Date.now();
  // Advance wallNow() past 51000ms (but still before the 180000ms common deadline T)
  // when finally's emergencyCleanup checks the window.
  const report = await h.run({
    wallNow: () => (++calls === 1 ? baseNow : baseNow + 52000)
  });
  assert.equal(report.status, 'unverified');
  assert.equal(report.emergencyCleanup, undefined);
  assert.equal(report.emergencyCleanupRefused.length, 3);
  assert.equal(report.emergencyCleanupRefused.every(r => r.reason === 'startup-cleanup-window-expired'), true);
  assert.equal(h.calls.some(c => c.argv.includes('stop')), false);
});

test('emergency cleanup refuses to stop once common deadline T has expired', async t => {
  const h = await injectedRun(t);
  h.state.stopFails = true;
  let calls = 0;
  const baseNow = Date.now();
  // Advance wallNow() past the 180000ms common deadline T.
  const report = await h.run({
    wallNow: () => (++calls === 1 ? baseNow : baseNow + 200000)
  });
  assert.equal(report.status, 'unverified');
  assert.equal(report.emergencyCleanup, undefined);
  assert.equal(report.emergencyCleanupRefused.length, 3);
  assert.equal(report.emergencyCleanupRefused.every(r => r.reason === 'authorization-expired'), true);
  assert.equal(h.calls.some(c => c.argv.includes('stop')), false);
});
