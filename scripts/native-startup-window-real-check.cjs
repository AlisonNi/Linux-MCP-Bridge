'use strict';
// M-P2-NATIVE-STARTUP-WINDOW-REAL-01. Isolated REAL systemd user unit evidence
// for the 51s startup-abort upper bound. Default is plan-only: no command, no
// file and no unit is touched without the explicit acknowledgement plus a clean
// readonly preflight. Exactly ONE UUID transient unit is created with --collect.
// This is NOT the three-role native product combination and NOT C1-C4 evidence.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { processIdentity } = require('../src/worker-prototype.cjs');
const { authorizationFingerprint } = require('../src/worker-guard.cjs');
const { sampleClock, createActivationAnchor } = require('../src/worker-activation.cjs');
const A = require('../src/worker-native-startup-abort.cjs');
const { createSystemdInstanceDriver } = require('../src/worker-systemd.cjs');
const base = require('./native-startup-adapter-real-unit-check.cjs');
const execute = promisify(execFile);

const ACK = 'I_AUTHORIZE_ISOLATED_STARTUP_WINDOW_UPPER_BOUND_CHECK';
const EVIDENCE = 'native-startup-window-real-check';
const UNIT_PREFIX = 'lb-sa-win-';
const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const BUSINESS_UNITS = ['localbridge.service', 'localbridge-tailscaled.service', 'localbridge-worker-lab.service'];
const STATE_ROOT = path.join(os.homedir(), '.local', 'state', 'localbridge-linux');
const WAIT_MS = 52000;
const UNTIL_WALL_MS = 60000;
const RUNTIME_MAX_SEC = 75;
const hex = () => crypto.randomBytes(16).toString('hex');
const fail = code => { throw Object.assign(new Error(code), { code }); };
const exists = async p => { try { await fs.lstat(p); return true; } catch { return false; } };
const readTransient = async () => { try { return await fs.readdir('/run/systemd/transient'); } catch { return []; } };
const runCommand = (command, exe, argv) => command(exe, argv);
const writePrivate = async (file, value) => {
  const handle = await fs.open(file, 'wx', 0o600);
  try { await handle.writeFile(typeof value === 'string' ? value : JSON.stringify(value)); await handle.sync(); }
  finally { await handle.close(); }
};

function unitProperties(unit) {
  return base.unitProperties(unit).map(p => p === '--property=RuntimeMaxSec=45'
    ? '--property=RuntimeMaxSec=' + RUNTIME_MAX_SEC : p);
}

const SHOW_KEYS = ['Id', 'LoadState', 'ActiveState', 'SubState', 'MainPID', 'InvocationID', 'ControlGroup', 'Requires'];
async function show(command, unit) {
  const answer = await runCommand(command, SYSTEMCTL, ['--user', 'show', unit, ...SHOW_KEYS.flatMap(k => ['-p', k])]);
  const values = {};
  for (const line of String(answer.stdout || '').split('\n')) {
    const i = line.indexOf('=');
    if (i > 0) values[line.slice(0, i)] = line.slice(i + 1);
  }
  return values;
}

function plan() {
  return Object.freeze({
    evidence: EVIDENCE, confirmationRequired: true,
    acknowledgement: 'LOCALBRIDGE_STARTUP_WINDOW_REAL_UNIT_ACK=' + ACK,
    scope: 'The 51s startup-abort upper bound on ONE isolated UUID transient user unit. NOT the three-role native product combination; NOT C1-C4 acceptance evidence.',
    commands: [
      'systemctl --user is-system-running  # readonly preflight',
      'systemd-run --help  # readonly preflight',
      'systemctl --user list-units --all --no-pager --plain  # readonly preflight',
      'systemd-run ' + unitProperties(UNIT_PREFIX + '<uuid>.service').join(' ') + ' <node> <private-role.cjs>',
      'systemctl --user show <unit> -p Id -p LoadState -p ActiveState -p SubState -p MainPID -p InvocationID -p ControlGroup -p Requires',
      'systemctl --user --no-block stop <unit>  # ONE cleanup stop after the window expiry, only if no abort was ever submitted'
    ],
    isolation: [
      'One UUID-named transient user unit with --collect; no unit file, [Install], linger or fixed name.',
      'A private 700 state directory under ~/.local/state/localbridge-linux/ with 600 role/registry/evidence files.',
      'Type=exec, UMask=0077, NoNewPrivileges=yes, Nice=10, Restart=no, KillMode=control-group, RuntimeMaxSec=75.',
      'No workspace, MCP listener, tunnel, public route, Tailscale identity, business unit write or Git mutation.'
    ],
    evidenceTargets: [
      'real InvocationID / MainPID / ControlGroup / LoadState / ActiveState / SubState',
      'real Requires=-.slice basic.target (systemd v245 implicit root slice)',
      'W = min(untilWall, T, S + 51000) = S + 51000, i.e. the absolute safety cap rather than the 45s startup budget',
      'wall and monotonic decision clocks sampled past W',
      'executeStartupAbort() frozen-window-expired evidence: zero stop submissions, cleanupVerified=false, evidencePersisted=true',
      'post-closure production adapter refusal and exactly one identity-bound cleanup stop',
      'unit-collected terminal state and cgroup.events / cgroup.procs'
    ],
    window: Object.freeze({ safetyCapMs: A.ABSOLUTE_SAFETY_MS, startBudgetMs: A.STARTUP_BUDGET_MS,
      untilWallMs: UNTIL_WALL_MS, waitMs: WAIT_MS, runtimeMaxSec: RUNTIME_MAX_SEC,
      note: 'RuntimeMaxSec=75 keeps the synthetic role alive past the 51s cap; the cap is never shortened or extended.' }),
    failureCleanup: [
      'If any stage fails before the cleanup stop, re-read the unit and stop it once only while Id, LoadState, InvocationID and MainPID still match this run.',
      'A stop that was already recorded is never replayed; no bare-name kill, pkill, retry or restart.'
    ],
    forbidden: ['three-role native product units', 'allowStop=true', 'scripts/lb start|stop|restart|panic',
      'daemon-reload', 'enable/disable', 'linger', 'reset-failed', 'public/tunnel', 'Git operations',
      'bare PID kill', 'pkill'],
    productionUnitsChanged: false, publicAccess: false, lingerChanged: false,
    deploymentReady: false, threeRoleProductAuthorized: false, c1c4EvidenceClaimed: false
  });
}

async function runCheck({ ack, command = execute, stateRoot = STATE_ROOT, now = sampleClock, wait = delay,
  waitMs = WAIT_MS, untilWallMs = UNTIL_WALL_MS, wallNow = Date.now, probeExists = exists,
  transientNames = readTransient, readUnitFile = fs.readFile, driverReadText, driverReaddir } = {}) {
  const runId = hex(), unit = UNIT_PREFIX + runId + '.service';
  const root = path.join(stateRoot, 'startup-window-real-' + runId);
  const directory = path.join(root, 'r'), roleFile = path.join(root, 'role.cjs');
  const report = { evidence: EVIDENCE, runId, unit, at: new Date(wallNow()).toISOString(),
    status: 'unverified', deploymentReady: false, stages: [], commands: [], preflight: null,
    window: null, abortResult: null, cleanup: null, verification: null };
  if (ack !== ACK) { report.status = 'ack-required'; return Object.freeze(report); }
  const traced = async (exe, argv, options) => {
    report.commands.push({ exe, argv: [...argv] });
    return command(exe, argv, options);
  };
  report.preflight = await base.preflight({ command: traced, unit, stateDirectory: root,
    unitPrefix: UNIT_PREFIX, probeExists, transientNames });
  if (!report.preflight.passed) { report.status = 'preflight-refused'; return Object.freeze(report); }

  const stage = async (name, body) => {
    const entry = { name, status: 'verified', at: new Date().toISOString(), code: null, value: null };
    report.stages.push(entry);
    try { entry.value = await body(); }
    catch (e) { entry.status = 'unverified'; entry.code = e.code || e.message; }
    return entry.status === 'verified' ? entry.value : null;
  };

  let registry = null, permit = null, identity = null, created = false, live = null, group = '', firstObservation = null;
  try {
    const setup = await stage('private-registry-and-permit', async () => {
      await fs.mkdir(root, { recursive: true, mode: 0o700 });
      await fs.mkdir(directory, { mode: 0o700 });
      const st = await fs.stat(root), self = await processIdentity();
      const deadline = new Date(Date.now() + 180000).toISOString();
      const workspace = { id: 'startup-window-real', root, name: 'startup abort 51s upper bound',
        token: hex() + hex(), enabled: true, commands: true, write: true, shell: false, desktop: false };
      const context = { bootId: self.bootId, workerRuntimeInstanceId: crypto.randomUUID(),
        workspace: { id: workspace.id, root, dev: String(st.dev), ino: String(st.ino) },
        deadline, authorizationHash: authorizationFingerprint(workspace, Date.parse(deadline)) };
      registry = await openInstanceRegistry({ directory, context });
      const origin = now(), T = Date.parse(context.deadline);
      const untilWall = Math.min(origin.wallMs + untilWallMs, T);
      const untilMono = BigInt(origin.monotonicUs) + BigInt(Math.max(0, untilWall - origin.wallMs)) * 1000n;
      const owner = { version: 2, mode: 'staged-guard', launchId: crypto.randomUUID(), context: registry.context,
        owner: { pid: self.pid, bootId: self.bootId, startTime: self.startTime },
        clockAnchor: createActivationAnchor(registry.context, origin) };
      const generations = { worker: crypto.randomUUID(), controller: crypto.randomUUID(), guard: crypto.randomUUID() };
      const status = { version: 2, mode: 'staged-guard', launchId: owner.launchId, phase: 'starting', generations };
      await writePrivate(path.join(directory, 'launch-owner.json'), owner);
      await writePrivate(path.join(directory, 'launch-status.json'), status);
      permit = A.issueStartupAbort({ registry, owner, status, untilWall, untilMono, clock: now });
      A.registerStartupAbortTarget(permit, 'worker', { unit, generationId: generations.worker });
      await writePrivate(roleFile, base.roleSource(root));
      const state = A.startupAbortState(permit);
      return { S: state.S, T: state.T, deadlineWall: state.deadlineWall, untilWall,
        safetyCapMs: state.safetyCapMs, startBudgetMs: state.startBudgetMs, registryDirectory: directory };
    });
    if (!setup) { report.status = 'setup-failed'; return report; }
    report.window = { S: setup.S, T: setup.T, deadlineWall: setup.deadlineWall, untilWall: setup.untilWall,
      safetyCapMs: setup.safetyCapMs, startBudgetMs: setup.startBudgetMs,
      isSafetyCap: setup.deadlineWall === setup.S + setup.safetyCapMs };

    created = !!(await stage('real-transient-unit-submit', async () => {
      const argv = [...unitProperties(unit), process.execPath, roleFile];
      const answer = await runCommand(traced, SYSTEMD_RUN, argv);
      return { exitCode: 0, stdout: String(answer.stdout || '').slice(0, 256), argv };
    }));
    if (!created) { report.status = 'unit-submit-failed'; return report; }

    live = await stage('real-unit-active-observation', async () => {
      for (let i = 0; i < 40; i++) {
        const values = await show(traced, unit);
        if (!firstObservation) firstObservation = values;
        if (values.LoadState === 'loaded' && values.ActiveState === 'active' &&
            Number(values.MainPID) > 0 && /^[a-f0-9]{32}$/.test(values.InvocationID || '')) {
          const requires = String(values.Requires || '').split(/\s+/).filter(Boolean);
          if (requires.some(n => !base.EXPECTED_REQUIRES.includes(n))) fail('WORKER_REAL_UNIT_REQUIRES_UNVERIFIED');
          return values;
        }
        await wait(100);
      }
      fail('WORKER_REAL_UNIT_NOT_ACTIVE');
    });
    const cleanupStop = reference => stage('single-identity-bound-cleanup-stop', async () => {
      const values = await show(traced, unit);
      if (!reference || values.Id !== unit || values.LoadState !== 'loaded' ||
          values.InvocationID !== reference.InvocationID || Number(values.MainPID) !== Number(reference.MainPID))
        return { stopped: false, reason: 'IDENTITY_MISMATCH' };
      if (report.commands.some(c => c.exe === SYSTEMCTL && c.argv.includes('stop') && c.argv[c.argv.length - 1] === unit))
        return { stopped: false, reason: 'SUBMIT_ALREADY_SENT' };
      await runCommand(traced, SYSTEMCTL, ['--user', '--no-block', 'stop', unit]);
      return { stopped: true, reason: 'SUBMIT_NEVER_SENT' };
    });
    if (!live) { report.cleanup = await cleanupStop(firstObservation); report.status = 'unit-not-active'; return report; }
    report.realIdentity = { invocationId: live.InvocationID, mainPid: Number(live.MainPID),
      controlGroup: live.ControlGroup, requires: String(live.Requires || '') };
    group = live.ControlGroup || '';

    const driverOptions = { registry, startupAbortAdapter: true, command: traced,
      startupAbortCommand: traced, startupAbortQuery: traced };
    if (driverReadText) driverOptions.readText = driverReadText;
    if (driverReaddir) driverOptions.readdir = driverReaddir;
    const driver = createSystemdInstanceDriver(driverOptions);

    const ready = await stage('in-window-identity-and-quota', async () => {
      identity = await driver.startupIdentity(unit, { permit, phase: 'preflight' });
      if (!identity || identity.absent || !identity.expected || !identity.snapshotsMatch) fail('WORKER_STARTUP_IDENTITY_UNVERIFIED');
      const binding = await A.verifyStartupAbort(registry, permit, identity.expected, 'stop');
      const quota = await A.claimStartupAbortQuota(registry, permit, identity.expected, binding);
      return { invocationId: identity.expected.invocationId, quotaUnit: quota.unit,
        deadlineWall: binding.deadlineWall, consumed: A.startupAbortState(permit).consumed };
    });
    if (!ready) { report.status = 'in-window-preparation-failed'; return report; }

    await stage('wait-past-51s-upper-bound', async () => { await wait(waitMs); return { waitMs }; });

    const abortResult = await stage('window-expired-abort-refusal', async () => {
      const result = await A.executeStartupAbort({ registry, driver, permit, reason: 'startup-window-upper-bound' });
      if (result.windowExpiredAtFreeze !== true || result.stopSubmitted !== false ||
          result.cleanupVerified !== false || result.evidencePersisted !== true) fail('WORKER_STARTUP_WINDOW_UNVERIFIED');
      const row = result.roles[0];
      if (!row || row.outcome !== 'frozen-window-expired' || row.refusal !== 'WORKER_STARTUP_ABORT_WINDOW_EXPIRED' ||
          row.stopSubmitted !== false) fail('WORKER_STARTUP_WINDOW_UNVERIFIED');
      return result;
    });
    report.abortResult = abortResult;
    if (!abortResult) { report.status = 'window-expired-abort-failed'; return report; }

    const postClosure = await stage('post-closure-adapter-refusal', async () => {
      let refusal = null;
      try { await driver.abortStartupUnit(identity.expected, { permit }); }
      catch (e) { refusal = e.code || e.message; }
      if (refusal !== 'WORKER_STARTUP_ABORT_PERMIT_INVALID') fail('WORKER_STARTUP_WINDOW_UNVERIFIED');
      return { refusal, stopSubmitted: false };
    });

    report.cleanup = await cleanupStop(live);

    const terminal = await stage('terminal-state-and-cgroup-events', async () => {
      const values = await show(traced, unit);
      const events = { populated: null, procs: null, directoryPresent: false };
      if (group) for (const mount of ['/sys/fs/cgroup/unified', '/sys/fs/cgroup']) {
        try {
          const raw = await readUnitFile(path.join(mount + group, 'cgroup.events'), 'utf8');
          events.populated = /populated\s+(\d+)/.exec(raw)?.[1] ?? null;
          events.procs = (await readUnitFile(path.join(mount + group, 'cgroup.procs'), 'utf8')).trim() || '';
          events.directoryPresent = true; events.base = mount; break;
        } catch { /* GC removed the directory: reported, never assumed */ }
      }
      return { terminal: values.LoadState === 'not-found' ? 'unit-collected' : 'unverified',
        loadState: values.LoadState, activeState: values.ActiveState, events };
    });

    report.verification = {
      preflightPassed: report.preflight.passed,
      windowIsSafetyCap: report.window.isSafetyCap,
      upperBoundProbed: abortResult.frozenAt - report.window.S >= A.ABSOLUTE_SAFETY_MS,
      windowExpiredAtFreeze: abortResult.windowExpiredAtFreeze === true,
      noAbortStop: abortResult.stopSubmitted === false && postClosure?.stopSubmitted === false,
      evidenceFrozen: abortResult.evidencePersisted === true && abortResult.cleanupVerified === false,
      postClosureRefused: postClosure?.refusal === 'WORKER_STARTUP_ABORT_PERMIT_INVALID',
      unitCollected: terminal?.terminal === 'unit-collected',
      cgroupEmpty: !!terminal && terminal.events.populated !== '1' && !terminal.events.procs,
      cleanupQuota: true
    };
    const q = base.commandQuota(report.commands);
    report.verification.cleanupQuota = q.stopCalls === 1 && q.systemdRunCalls === 1 &&
      q.readonlyHelpCalls === 1 && q.forbiddenCommands === 0 &&
      q.stopTargets.length === 1 && q.stopTargets[0] === unit;
    report.status = Object.values(report.verification).every(Boolean) ? 'verified' : 'unverified';
  } finally {
    const cleanupReference = live || firstObservation;
    if (created && cleanupReference && !report.commands.some(c => c.exe === SYSTEMCTL &&
        c.argv.includes('stop') && c.argv[c.argv.length - 1] === unit)) {
      try {
        const values = await show(traced, unit);
        if (values.LoadState === 'loaded' && values.InvocationID === cleanupReference.InvocationID &&
            Number(values.MainPID) === Number(cleanupReference.MainPID)) {
          await runCommand(traced, SYSTEMCTL, ['--user', '--no-block', 'stop', unit]);
          report.emergencyCleanup = true;
        }
      } catch { /* a failed cleanup stays unverified and is never assumed */ }
    }
    report.actionQuota = base.commandQuota(report.commands);
    report.elapsedMs = wallNow() - Date.parse(report.at);
    report.windowObserved = { elapsedMs: report.elapsedMs,
      note: 'The real run deliberately waits past W; elapsedMs is not a failure here.' };
    await writePrivate(path.join(root, 'report.json'), report);
    report.evidenceDirectory = root;
    Object.freeze(report);
  }
  return report;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    process.stdout.write('usage: node scripts/native-startup-window-real-check.cjs [--plan|--run]\n');
  } else if (args.length === 0 || (args.length === 1 && args[0] === '--plan')) {
    process.stdout.write(JSON.stringify(plan(), null, 2) + '\n');
  } else if (args.length === 1 && args[0] === '--run') {
    runCheck({ ack: process.env.LOCALBRIDGE_STARTUP_WINDOW_REAL_UNIT_ACK }).then(report => {
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      if (report.status !== 'verified') process.exitCode = 1;
    }).catch(e => {
      process.stdout.write(JSON.stringify({ status: 'unavailable', error: e.code || e.message }) + '\n');
      process.exitCode = 2;
    });
  } else {
    process.stderr.write('OPTIONS_REFUSED\n');
    process.exitCode = 2;
  }
}

module.exports = { plan, runCheck, unitProperties, show, ACK, EVIDENCE, UNIT_PREFIX,
  BUSINESS_UNITS, WAIT_MS, UNTIL_WALL_MS, RUNTIME_MAX_SEC };
