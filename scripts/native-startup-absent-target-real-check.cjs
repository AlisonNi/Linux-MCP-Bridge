'use strict';
// M-P2-NATIVE-STARTUP-ABSENT-TARGET-REAL-01. Real systemd evidence for the
// in-window `frozen-identity-unverified` branch: one isolated UUID transient
// unit is observed active, then its synthetic role exits on a private file
// signal so --collect removes the unit. executeStartupAbort() must then freeze
// with ZERO stop submissions. No --collect removal, reset-failed, restart or
// second submit is needed, so all existing isolation boundaries stay intact.
// Default is plan-only; --run needs an explicit acknowledgement and preflight.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const A = require('../src/worker-native-startup-abort.cjs');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { processIdentity } = require('../src/worker-prototype.cjs');
const { authorizationFingerprint } = require('../src/worker-guard.cjs');
const { sampleClock, createActivationAnchor } = require('../src/worker-activation.cjs');
const { createSystemdInstanceDriver } = require('../src/worker-systemd.cjs');
const base = require('./native-startup-adapter-real-unit-check.cjs');
const execute = promisify(execFile);

const ACK = 'I_AUTHORIZE_ISOLATED_STARTUP_ABSENT_TARGET_CHECK';
const EVIDENCE = 'native-startup-absent-target-real-check';
const UNIT_PREFIX = 'lb-sa-absent-';
const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const BUSINESS_UNITS = ['localbridge.service', 'localbridge-tailscaled.service', 'localbridge-worker-lab.service'];
const STATE_ROOT = path.join(os.homedir(), '.local', 'state', 'localbridge-linux');
const UNTIL_WALL_MS = 60000;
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

const SHOW_KEYS = ['Id', 'LoadState', 'ActiveState', 'SubState', 'MainPID', 'InvocationID', 'ControlGroup', 'Requires'];
async function show(command, unit) {
  const answer = await runCommand(command, SYSTEMCTL, ['--user', 'show', unit, ...SHOW_KEYS.flatMap(k => ['-p', k])]);
  const values = {};
  for (const line of String(answer?.stdout || '').split('\n')) {
    const i = line.indexOf('=');
    if (i > 0) values[line.slice(0, i)] = line.slice(i + 1);
  }
  return values;
}

// The role stays alive until the owner writes release.json, then exits 0 so the
// manager's --collect GC removes the transient unit. Deterministic, no timing
// race and no extra unit action.
function absentRoleSource(directory) {
  return [
    "'use strict';",
    "const fs = require('node:fs/promises'), path = require('node:path');",
    `const base = ${JSON.stringify(directory)};`,
    '(async () => {',
    "  await fs.writeFile(path.join(base, 'role.json'),",
    "    JSON.stringify({ pid: process.pid, uid: process.getuid(), at: new Date().toISOString() }) + '\\n',",
    "    { flag: 'wx', mode: 0o600 });",
    '  while (true) {',
    "    try { await fs.readFile(path.join(base, 'release.json')); break; } catch {}",
    '    await new Promise(resolve => setTimeout(resolve, 25));',
    '  }',
    '  process.exit(0);',
    "})().catch(() => process.exit(1));"
  ].join('\n') + '\n';
}

function plan() {
  return Object.freeze({
    evidence: EVIDENCE, confirmationRequired: true,
    acknowledgement: 'LOCALBRIDGE_STARTUP_ABSENT_TARGET_REAL_ACK=' + ACK,
    scope: 'In-window frozen-identity-unverified evidence on ONE isolated UUID transient user unit: real active identity, real --collect GC, then a zero-stop startup abort. NOT the three-role native product combination; NOT C1-C4; NOT admission.',
    commands: [
      'systemctl --user is-system-running  # readonly preflight',
      'systemd-run --help  # readonly preflight',
      'systemctl --user list-units --all --no-pager --plain  # readonly preflight',
      'systemd-run ' + base.unitProperties(UNIT_PREFIX + '<uuid>.service').join(' ') + ' <node> <private-role.cjs>',
      'systemctl --user show <unit> -p Id -p LoadState -p ActiveState -p SubState -p MainPID -p InvocationID -p ControlGroup -p Requires',
      'write <private-run>/release.json  # private file signal, NOT a unit action'
    ],
    isolation: [
      'One UUID-named transient user unit with --collect; no unit file, [Install], linger or fixed name.',
      'A private 700 state directory under ~/.local/state/localbridge-linux/ with 600 role/registry/evidence files.',
      'Type=exec, UMask=0077, NoNewPrivileges=yes, Nice=10, Restart=no, KillMode=control-group, RuntimeMaxSec=45.',
      'No workspace, MCP listener, tunnel, public route, Tailscale identity, business unit write or Git mutation.'
    ],
    evidenceTargets: [
      'real InvocationID / MainPID / ControlGroup observed while the unit is active/running',
      'real LoadState=not-found after the synthetic role exits and --collect removes the unit',
      'production startupIdentity() returns absent=true with no expected identity after --collect',
      'W = min(untilWall, T, S + 51000) = S + 51000; the abort decision happens INSIDE the window',
      'executeStartupAbort() frozen-identity-unverified: zero stop submissions, cleanupVerified=false, evidencePersisted=true',
      'idempotent frozen result on a second call; post-closure adapter never reaches a stop'
    ],
    forbidden: ['removing --collect', 'CollectMode/RemainAfterExit/Restart changes', 'reset-failed',
      'daemon-reload', 'second systemd-run with the same name', 'allowStop=true', 'allowStop enabled',
      'enable/disable', 'linger', 'set-property', 'public/tunnel', 'Git operations', 'bare PID kill', 'pkill'],
    admissionBoundary: Object.freeze({
      admittedTrueUnreachable: true,
      failedBranchesOutOfScope: true,
      note: 'admitted=true is hard-wired to false in createNativeProduct() terminal summaries and locked by z.literal(false) in the review schema; unit-retained / ActiveState=failed / generation-confusion real construction would require removing --collect, changing Restart/CollectMode, reset-failed or a second same-name submit. None is authorized, so this run never claims admission or C1-C4.'
    }),
    productionUnitsChanged: false, publicAccess: false, lingerChanged: false,
    deploymentReady: false, threeRoleProductAuthorized: false, c1c4EvidenceClaimed: false
  });
}

async function runCheck({ ack, command = execute, stateRoot = STATE_ROOT, now = sampleClock, wait = delay,
  wallNow = Date.now, untilWallMs = UNTIL_WALL_MS, probeExists = exists, transientNames = readTransient,
  readUnitFile = fs.readFile, driverFactory = createSystemdInstanceDriver } = {}) {
  const runId = hex(), unit = UNIT_PREFIX + runId + '.service';
  const root = path.join(stateRoot, 'startup-absent-target-real-' + runId);
  const directory = path.join(root, 'r'), roleFile = path.join(root, 'role.cjs');
  const report = { evidence: EVIDENCE, runId, unit, at: new Date(wallNow()).toISOString(),
    status: 'unverified', deploymentReady: false, c1c4EvidenceClaimed: false,
    stages: [], commands: [], preflight: null, window: null, realIdentity: null,
    identityAtAbort: null, abortResult: null, cleanup: null, verification: null };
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

  let registry = null, permit = null, live = null, firstObservation = null, group = '', created = false;
  try {
    const setup = await stage('private-registry-and-permit', async () => {
      await fs.mkdir(root, { recursive: true, mode: 0o700 });
      await fs.mkdir(directory, { mode: 0o700 });
      const st = await fs.stat(root), self = await processIdentity();
      const deadline = new Date(Date.now() + 180000).toISOString();
      const workspace = { id: 'startup-absent-target-real', root, name: 'startup abort absent target',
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
      await writePrivate(roleFile, absentRoleSource(root));
      const state = A.startupAbortState(permit);
      return { S: state.S, T: state.T, deadlineWall: state.deadlineWall, untilWall,
        safetyCapMs: state.safetyCapMs, startBudgetMs: state.startBudgetMs };
    });
    if (!setup) { report.status = 'setup-failed'; return report; }
    report.window = { S: setup.S, T: setup.T, deadlineWall: setup.deadlineWall, untilWall: setup.untilWall,
      safetyCapMs: setup.safetyCapMs, startBudgetMs: setup.startBudgetMs,
      isSafetyCap: setup.deadlineWall === setup.S + setup.safetyCapMs };

    created = !!(await stage('real-transient-unit-submit', async () => {
      const argv = [...base.unitProperties(unit), process.execPath, roleFile];
      const answer = await runCommand(traced, SYSTEMD_RUN, argv);
      return { exitCode: 0, stdout: String(answer?.stdout || '').slice(0, 256), argv };
    }));
    if (!created) { report.status = 'unit-submit-failed'; return report; }

    live = await stage('real-unit-active-observation', async () => {
      for (let i = 0; i < 60; i++) {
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
    if (!live) { report.status = 'unit-not-active'; return report; }
    report.realIdentity = { invocationId: live.InvocationID, mainPid: Number(live.MainPID),
      controlGroup: live.ControlGroup, requires: String(live.Requires || '') };
    group = live.ControlGroup || '';

    const collected = await stage('release-role-and-wait-collect', async () => {
      await writePrivate(path.join(root, 'release.json'), { releasedAt: new Date(wallNow()).toISOString() });
      for (let i = 0; i < 100; i++) {
        const values = await show(traced, unit);
        if (values.LoadState === 'not-found' && !values.InvocationID)
          return { loadState: values.LoadState, activeState: values.ActiveState,
            mainPid: values.MainPID ?? '', invocationId: values.InvocationID ?? '',
            controlGroup: values.ControlGroup ?? '' };
        await wait(100);
      }
      fail('WORKER_REAL_UNIT_NOT_COLLECTED');
    });
    if (!collected) { report.status = 'unit-not-collected'; return report; }

    const driver = driverFactory({ registry, startupAbortAdapter: true, command: traced,
      startupAbortCommand: traced, startupAbortQuery: traced });
    const identityAtAbort = await stage('production-startup-identity-after-collect', async () => {
      const observed = await driver.startupIdentity(unit, { permit, phase: 'preflight' });
      if (!observed || observed.absent !== true || observed.expected) fail('WORKER_STARTUP_ABSENT_TARGET_UNVERIFIED');
      return { unit: observed.unit, absent: true, evidence: observed.evidence || null,
        snapshotsMatch: observed.snapshotsMatch === true };
    });
    report.identityAtAbort = identityAtAbort;
    if (!identityAtAbort) { report.status = 'identity-at-abort-unverified'; return report; }

    const abortResult = await stage('absent-target-abort-freeze', async () => {
      const result = await A.executeStartupAbort({ registry, driver, permit, reason: 'startup-absent-target' });
      if (result.windowExpiredAtFreeze !== false || result.stopSubmitted !== false ||
          result.cleanupVerified !== false || result.evidencePersisted !== true)
        fail('WORKER_STARTUP_ABSENT_TARGET_UNVERIFIED');
      const row = result.roles[0];
      if (!row || row.outcome !== 'frozen-identity-unverified' || row.stopSubmitted !== false ||
          row.identityVerified !== false) fail('WORKER_STARTUP_ABSENT_TARGET_UNVERIFIED');
      return result;
    });
    report.abortResult = abortResult;
    if (!abortResult) { report.status = 'absent-target-abort-failed'; return report; }

    const idempotent = await stage('post-closure-idempotent-freeze', async () => {
      const again = await A.executeStartupAbort({ registry, driver, permit, reason: 'startup-absent-target' });
      if (again !== abortResult || again.stopSubmitted !== false) fail('WORKER_STARTUP_ABSENT_TARGET_UNVERIFIED');
      return { sameFrozenResult: true, stopSubmitted: false };
    });

    const terminal = await stage('terminal-state-and-cgroup-events', async () => {
      const values = await show(traced, unit);
      const events = { populated: null, procs: null, directoryPresent: false };
      if (group) for (const mount of ['/sys/fs/cgroup/unified', '/sys/fs/cgroup']) {
        try {
          const raw = await readUnitFile(path.join(mount + group, 'cgroup.events'), 'utf8');
          events.populated = /populated\s+(\d+)/.exec(raw)?.[1] ?? null;
          events.procs = (await readUnitFile(path.join(mount + group, 'cgroup.procs'), 'utf8')).trim() || '';
          events.directoryPresent = true; events.base = mount; break;
        } catch { /* GC removed the tree: reported, never assumed */ }
      }
      return { terminal: values.LoadState === 'not-found' ? 'unit-collected' : 'unverified',
        loadState: values.LoadState, activeState: values.ActiveState, events };
    });

    const quota = base.commandQuota(report.commands);
    report.actionQuota = quota;
    report.verification = {
      preflightPassed: report.preflight.passed === true,
      windowIsSafetyCap: report.window.isSafetyCap === true,
      identityObservedBeforeExit: !!report.realIdentity?.invocationId,
      unitCollectedBeforeAbort: !!collected,
      startupIdentityAbsent: report.identityAtAbort?.absent === true,
      frozenAbsentOutcome: abortResult.roles[0]?.outcome === 'frozen-identity-unverified',
      noAbortStop: abortResult.stopSubmitted === false && idempotent?.stopSubmitted === false,
      evidenceFrozen: abortResult.evidencePersisted === true && abortResult.cleanupVerified === false,
      postClosureFrozen: idempotent?.sameFrozenResult === true,
      unitCollected: terminal?.terminal === 'unit-collected',
      cgroupEmpty: !!terminal && terminal.events.populated !== '1' && !terminal.events.procs,
      actionQuotaOk: quota.stopCalls === 0 && quota.systemdRunCalls === 1 &&
        quota.readonlyHelpCalls === 1 && quota.forbiddenCommands === 0
    };
    report.status = Object.values(report.verification).every(Boolean) ? 'verified' : 'unverified';
  } finally {
    // No cleanup stop is ever needed: --collect already removed the unit. Only
    // if the role failed to exit do we retire it once with a bound identity.
    const cleanupReference = live || firstObservation;
    if (firstObservation) report.firstObservation = firstObservation;
    if (created && cleanupReference && !report.commands.some(c => c.exe === SYSTEMCTL &&
        c.argv.includes('stop') && c.argv[c.argv.length - 1] === unit)) {
      try {
        const values = await show(traced, unit);
        if (values.LoadState === 'loaded' && values.InvocationID === cleanupReference.InvocationID &&
            Number(values.MainPID) === Number(cleanupReference.MainPID)) {
          await runCommand(traced, SYSTEMCTL, ['--user', '--no-block', 'stop', unit]);
          report.emergencyCleanup = true;
        }
      } catch { /* an unverifiable cleanup stays unverified and is never assumed */ }
    }
    report.cleanup = { stopSubmitted: report.emergencyCleanup === true,
      reason: report.emergencyCleanup ? 'IDENTITY_BOUND_FAILURE_CLEANUP' : 'NO_STOP_REQUIRED' };
    // Recompute the ledger AFTER the finally cleanup: an emergency stop must
    // never be hidden behind a quota calculated before it happened.
    const finalQuota = base.commandQuota(report.commands);
    report.actionQuota = finalQuota;
    if (report.verification) {
      report.verification.actionQuotaOk = finalQuota.stopCalls === 0 && finalQuota.systemdRunCalls === 1 &&
        finalQuota.readonlyHelpCalls === 1 && finalQuota.forbiddenCommands === 0;
      report.verification.noEmergencyCleanup = report.emergencyCleanup !== true;
      if (!Object.values(report.verification).every(Boolean)) report.status = 'unverified';
    }
    report.elapsedMs = wallNow() - Date.parse(report.at);
    try {
      await writePrivate(path.join(root, 'report.json'), report);
      report.evidenceDirectory = root;
    } catch { /* the private run directory may not exist before setup */ }
    Object.freeze(report);
  }
  return report;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    process.stdout.write('usage: node scripts/native-startup-absent-target-real-check.cjs [--plan|--run]\n');
  } else if (args.length === 0 || (args.length === 1 && args[0] === '--plan')) {
    process.stdout.write(JSON.stringify(plan(), null, 2) + '\n');
  } else if (args.length === 1 && args[0] === '--run') {
    runCheck({ ack: process.env.LOCALBRIDGE_STARTUP_ABSENT_TARGET_REAL_ACK }).then(report => {
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      if (report.status !== 'verified') process.exitCode = 1;
    }).catch(() => { process.stdout.write('ABSENT_TARGET_CHECK_UNAVAILABLE\n'); process.exitCode = 2; });
  } else {
    process.stderr.write('ABSENT_TARGET_OPTIONS_REFUSED\n');
    process.exitCode = 2;
  }
}

module.exports = { plan, runCheck, absentRoleSource, show, ACK, EVIDENCE, UNIT_PREFIX, BUSINESS_UNITS };
