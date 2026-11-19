'use strict';
// M-P2-NATIVE-REAL-UNIT-01. Isolated REAL systemd user unit evidence for the
// PRODUCTION startup-abort adapter (startupIdentity / abortStartupUnit /
// observeStartupAbort). Default is plan-only: no command, no file and no unit
// is touched without the explicit acknowledgement plus a clean readonly
// preflight. Exactly ONE UUID transient unit is created with --collect. No
// business unit, no kill/pkill, no linger, no public route, no Git mutation.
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
const execute = promisify(execFile);

const ACK = 'I_AUTHORIZE_ISOLATED_STARTUP_ADAPTER_REAL_UNIT_CHECK';
const EVIDENCE = 'native-startup-adapter-real-unit-check';
const UNIT_PREFIX = 'lb-sa-real-';
const SYSTEMCTL = '/usr/bin/systemctl';
const SYSTEMD_RUN = '/usr/bin/systemd-run';
const BUSINESS_UNITS = ['localbridge.service', 'localbridge-tailscaled.service', 'localbridge-worker-lab.service'];
const STATE_ROOT = path.join(os.homedir(), '.local', 'state', 'localbridge-linux');
const hex = () => crypto.randomBytes(16).toString('hex');
const SHOW = ['--user', 'show'];
const fail = code => { throw Object.assign(new Error(code), { code }); };

function unitProperties(unit) {
  return ['--user', '--quiet', '--collect', '--unit=' + unit,
    '--property=Type=exec', '--property=NotifyAccess=none',
    '--property=KillMode=control-group', '--property=SendSIGKILL=yes',
    '--property=Restart=no', '--property=UMask=0077', '--property=NoNewPrivileges=yes',
    '--property=TimeoutStopSec=10', '--property=RuntimeMaxSec=45',
    '--property=TimeoutStartSec=5', '--property=Nice=10'];
}

function roleSource(directory) {
  return [
    "'use strict';",
    "const fs = require('node:fs/promises'), path = require('node:path');",
    `const base = ${JSON.stringify(directory)};`,
    '(async () => {',
    "  await fs.writeFile(path.join(base, 'role.json'),",
    "    JSON.stringify({ pid: process.pid, uid: process.getuid(), at: new Date().toISOString() }) + '\\n',",
    "    { flag: 'wx', mode: 0o600 });",
    '  setInterval(() => {}, 2147483647);',
    '})().catch(() => process.exit(1));'
  ].join('\n');
}

// Mirrors ALLOWED_REQUIRES in src/worker-systemd.cjs policy(). A real v245
// transient user service always reports Requires=-.slice basic.target.
const EXPECTED_REQUIRES = Object.freeze(['-.slice', 'basic.target', 'sysinit.target']);

// Only unit-creating systemd-run calls count against the one-unit quota. The
// readonly --help probe in preflight is recorded separately and never treated
// as a unit action.
function commandQuota(commands) {
  const creation = commands.filter(c => c.exe === SYSTEMD_RUN && c.argv.some(a => a.startsWith('--unit=')));
  const stops = commands.filter(c => c.argv.includes('stop'));
  return Object.freeze({
    systemdRunCalls: creation.length,
    systemdRunUnitTargets: [...new Set(creation.map(c => c.argv.find(a => a.startsWith('--unit='))))],
    readonlyHelpCalls: commands.filter(c => c.exe === SYSTEMD_RUN && c.argv.includes('--help')).length,
    stopCalls: stops.length,
    stopTargets: [...new Set(stops.map(c => c.argv[c.argv.length - 1]))],
    forbiddenCommands: commands.filter(c => c.argv.some(a => /kill|pkill|daemon-reload|linger|enable|disable/.test(a))).length
  });
}

function plan() {
  return Object.freeze({
    evidence: EVIDENCE, confirmationRequired: true,
    acknowledgement: 'LOCALBRIDGE_STARTUP_ADAPTER_REAL_UNIT_ACK=' + ACK,
    scope: 'one isolated UUID transient user unit; startup-abort adapter triplet only',
    commands: [
      SYSTEMCTL + ' --user show <uuid-unit> -p <properties>  # readonly, repeated',
      SYSTEMD_RUN + ' ' + unitProperties('<uuid-unit>').join(' ') + ' <node> <private-role.cjs>',
      SYSTEMCTL + ' --user --no-block stop <uuid-unit>   # exactly once, only this run\'s unit'
    ],
    isolation: [
      'One UUID-named transient unit created with --collect; no unit file, [Install] or linger.',
      'Private 0700 state directory under ~/.local/state/localbridge-linux/ holds only this run\'s registry, role and 0600 evidence.',
      'Synthetic Type=exec Node role; Nice=10, RuntimeMaxSec=45, TimeoutStopSec=10, UMask=0077, NoNewPrivileges=yes.',
      'No workspace project, MCP listener, tunnel, public route or existing service is used or stopped.'
    ],
    preflight: ['user manager running', '--collect supported', 'transient directory has no same-prefix unit',
      'no same-prefix user unit is loaded', 'business units recorded as out of scope', 'private directory absent',
      'systemctl/systemd-run binaries present'],
    evidenceTargets: ['real InvocationID / MainPID / ControlGroup / LoadState / ActiveState / SubState',
      'real Requires=-.slice basic.target (systemd v245 implicit root slice)',
      'production startupIdentity() result', 'exactly one production abortStartupUnit() submit',
      'independent observeStartupAbort() result', 'terminal unit-collected vs unit-retained',
      'cgroup.events populated and cgroup.procs where the directory still exists',
      'wall/monotonic timestamps and elapsedMs against the 51s safety cap',
      'verification matrix: stages, independent exit observation, collected unit, empty cgroup, action quota and 51s cap'],
    failureCleanup: [
      'Re-read the unit and issue exactly one --no-block stop only if the submit was never sent and both InvocationID and MainPID still match this run.',
      'A failed active-observation stage uses the same single stop, bound to its first observation; a stop already recorded is never replayed.',
      'Otherwise refuse to stop anything; never name-based kills, never blind retries.'
    ],
    forbidden: ['scripts/lb start|stop|restart|panic', 'daemon-reload', 'enable/disable', 'linger',
      'public/tunnel', 'business unit stop', 'kill/pkill', 'Git operations', 'three-role native product combination'],
    productionUnitsChanged: false, publicAccess: false, lingerChanged: false, deploymentReady: false
  });
}

const exists = async target => { try { await fs.lstat(target); return true; } catch { return false; } };
async function runCommand(command, exe, args, options = {}) {
  return command(exe, args, { timeout: 5000, maxBuffer: 65536, encoding: 'utf8', ...options });
}
async function show(command, unit) {
  const keys = ['Id', 'LoadState', 'ActiveState', 'SubState', 'MainPID', 'InvocationID', 'ControlGroup',
    'KillMode', 'Restart', 'UnitFileState', 'BindsTo', 'PartOf', 'Requires', 'NoNewPrivileges',
    'TimeoutStopUSec', 'RuntimeMaxUSec', 'Transient', 'SendSIGKILL', 'UMask', 'Type', 'NotifyAccess',
    'TimeoutStartUSec', 'InactiveExitTimestampMonotonic', 'ActiveEnterTimestampMonotonic'];
  const result = await runCommand(command, SYSTEMCTL,
    [...SHOW, unit, ...keys.flatMap(k => ['-p', k])]);
  const values = {};
  for (const line of String(result.stdout).trim().split('\n')) {
    const i = line.indexOf('=');
    if (i > 0) values[line.slice(0, i)] = line.slice(i + 1);
  }
  return values;
}

const readTransient = async () => { try { return await fs.readdir('/run/systemd/transient'); } catch { return []; } };
async function preflight({ command, unit, stateDirectory, unitPrefix = UNIT_PREFIX,
  probeExists = exists, transientNames = readTransient }) {
  const checks = [];
  const add = (name, passed, detail = '') => checks.push({ name, passed: !!passed, detail: String(detail) });
  let output = '';
  try { output = String((await runCommand(command, SYSTEMCTL, ['--user', 'is-system-running'])).stdout || '').trim(); }
  catch (e) { output = String(e.stdout || '').trim(); }
  add('user-manager-running', ['running', 'degraded'].includes(output), output);
  let help = '';
  try { help = String((await runCommand(command, SYSTEMD_RUN, ['--help'])).stdout || ''); } catch { help = ''; }
  add('collect-supported', help.includes('--collect'));
  const transient = await transientNames();
  const collisions = transient.filter(name => name.includes(unitPrefix));
  add('transient-target-free', collisions.length === 0, collisions.join(','));
  let units = '';
  try { units = String((await runCommand(command, SYSTEMCTL,
    ['--user', 'list-units', '--all', '--no-pager', '--plain'])).stdout || ''); } catch { units = ''; }
  add('no-same-prefix-unit', !units.includes(unitPrefix));
  add('business-units-out-of-scope', true, BUSINESS_UNITS.join(','));
  add('private-directory-absent', !(await probeExists(stateDirectory)), stateDirectory);
  add('binaries-present', (await probeExists(SYSTEMCTL)) && (await probeExists(SYSTEMD_RUN)));
  return Object.freeze({ checks, passed: checks.every(c => c.passed) });
}

async function writePrivate(file, value) {
  const h = await fs.open(file, 'wx', 0o600);
  try { await h.writeFile(JSON.stringify(value)); await h.sync(); } finally { await h.close(); }
}

async function runCheck({ ack, command = execute, stateRoot = STATE_ROOT, now = sampleClock, wait = delay,
  probeExists = exists, transientNames = readTransient, wallNow = Date.now,
  readUnitFile = fs.readFile, driverReadText, driverReaddir } = {}) {
  const runId = hex(), unit = UNIT_PREFIX + runId + '.service';
  const stateDirectory = path.join(stateRoot, 'startup-adapter-real-' + runId);
  const report = { evidence: EVIDENCE, runId, unit, at: new Date(wallNow()).toISOString(),
    status: 'unverified', deploymentReady: false, stages: [], commands: [], preflight: null, verification: null };
  const record = (exe, args) => report.commands.push({ exe, argv: [...args] });
  const traced = async (exe, args, options) => { record(exe, args); return command(exe, args, options); };
  const stage = async (name, fn) => {
    try { const value = await fn(); report.stages.push({ name, status: 'verified', value }); return value; }
    catch (e) { report.stages.push({ name, status: 'unverified', code: e.code || e.message }); return null; }
  };
  if (ack !== ACK) { report.status = 'ack-required'; return Object.freeze(report); }

  const pre = await preflight({ command: traced, unit, stateDirectory, probeExists, transientNames });
  report.preflight = pre;
  if (!pre.passed) { report.status = 'preflight-refused'; return Object.freeze(report); }

  const root = path.join(stateDirectory, 'w'), directory = path.join(stateDirectory, 's');
  const roleFile = path.join(stateDirectory, 'role.cjs');
  await fs.mkdir(stateDirectory, { recursive: true, mode: 0o700 });
  await fs.mkdir(root, { mode: 0o700 });
  await fs.mkdir(directory, { mode: 0o700 });
  let permit = null, registry = null, submitted = false, identity = null, group = '';
  try {
    const setup = await stage('private-registry-and-permit', async () => {
      const st = await fs.stat(root), self = await processIdentity();
      const deadline = new Date(Date.now() + 60000).toISOString();
      const workspace = { id: 'startup-adapter-real', root, name: 'startup adapter real unit check',
        token: hex() + hex(), enabled: true, commands: true, write: true, shell: false, desktop: false };
      const context = { bootId: self.bootId, workerRuntimeInstanceId: crypto.randomUUID(),
        workspace: { id: workspace.id, root, dev: String(st.dev), ino: String(st.ino) },
        deadline, authorizationHash: authorizationFingerprint(workspace, Date.parse(deadline)) };
      registry = await openInstanceRegistry({ directory, context });
      const origin = now(), T = Date.parse(context.deadline);
      const untilWall = Math.min(origin.wallMs + 45000, T);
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
      await fs.writeFile(roleFile, roleSource(stateDirectory), { flag: 'wx', mode: 0o600 });
      return { S: origin.wallMs, T, deadlineWall: untilWall, registryDirectory: directory };
    });
    if (!setup) { report.status = 'setup-failed'; return report; }
    report.window = { S: setup.S, T: setup.T, deadlineWall: setup.deadlineWall,
      safetyCapMs: A.ABSOLUTE_SAFETY_MS, budgetMs: A.STARTUP_BUDGET_MS };

    const created = await stage('real-transient-unit-submit', async () => {
      const args = [...unitProperties(unit), process.execPath, roleFile];
      const answer = await runCommand(traced, SYSTEMD_RUN, args);
      return { exitCode: 0, stdout: String(answer.stdout || '').slice(0, 256), argv: args };
    });
    if (!created) { report.status = 'unit-submit-failed'; return report; }

    let firstObservation = null;
    const live = await stage('real-unit-active-observation', async () => {
      for (let i = 0; i < 40; i++) {
        const values = await show(traced, unit);
        if (!firstObservation) firstObservation = values;
        if (values.LoadState === 'loaded' && values.ActiveState === 'active' &&
          Number(values.MainPID) > 0 && /^[a-f0-9]{32}$/.test(values.InvocationID || '')) {
          const requires = String(values.Requires || '').split(/\s+/).filter(Boolean);
          if (requires.some(name => !EXPECTED_REQUIRES.includes(name))) fail('WORKER_REAL_UNIT_REQUIRES_UNVERIFIED');
          return values;
        }
        await wait(100);
      }
      fail('WORKER_REAL_UNIT_NOT_ACTIVE');
    });
    if (firstObservation) report.firstObservation = firstObservation;

    const stopAlreadySent = () => report.commands.some(c => c.exe === SYSTEMCTL &&
      c.argv.includes('stop') && c.argv[c.argv.length - 1] === unit);
    const cleanupStop = () => stage('failure-cleanup-stop', async () => {
      const values = await show(traced, unit), reference = live || firstObservation, sent = stopAlreadySent();
      if (sent || !reference || values.Id !== unit || values.LoadState !== 'loaded' ||
          values.InvocationID !== reference.InvocationID || Number(values.MainPID) !== Number(reference.MainPID))
        return { stopped: false, reason: sent ? 'SUBMIT_ALREADY_SENT' : 'IDENTITY_MISMATCH' };
      await runCommand(traced, SYSTEMCTL, ['--user', '--no-block', 'stop', unit]);
      return { stopped: true, reason: 'SUBMIT_NEVER_SENT' };
    });
    if (!live) { await cleanupStop(); report.status = 'unit-not-active'; return report; }
    report.realIdentity = { invocationId: live.InvocationID, mainPid: Number(live.MainPID),
      controlGroup: live.ControlGroup, loadState: live.LoadState, activeState: live.ActiveState,
      subState: live.SubState, requires: String(live.Requires || '') };
    group = live.ControlGroup || '';

    const driverOptions = { registry, startupAbortAdapter: true,
      command: traced, startupAbortCommand: traced, startupAbortQuery: traced };
    if (driverReadText) driverOptions.readText = driverReadText;
    if (driverReaddir) driverOptions.readdir = driverReaddir;
    const driver = createSystemdInstanceDriver(driverOptions);
    identity = await stage('production-startup-identity', () => driver.startupIdentity(unit, { permit, phase: 'preflight' }));
    const quota = identity && await stage('one-shot-quota-and-verification', async () => {
      const binding = await A.verifyStartupAbort(registry, permit, identity.expected, 'stop');
      return A.claimStartupAbortQuota(registry, permit, identity.expected, binding);
    });
    const submit = identity && quota && await stage('production-abort-submit',
      () => driver.abortStartupUnit(identity.expected, { permit }));
    submitted = !!submit;

    await stage('post-submit-unit-observation', async () => {
      for (let i = 0; i < 40; i++) {
        const values = await show(traced, unit);
        if (values.LoadState === 'not-found' || values.ActiveState !== 'active') return values;
        await wait(100);
      }
      return show(traced, unit);
    });
    const observed = identity && await stage('production-independent-exit-observation',
      () => driver.observeStartupAbort(identity.expected, { permit }));

    const terminalState = await stage('terminal-state-and-cgroup-events', async () => {
      const values = await show(traced, unit);
      const terminal = values.LoadState === 'not-found' ? 'unit-collected' :
        ['inactive', 'failed'].includes(values.ActiveState) ? 'unit-retained' : 'unverified';
      const events = { populated: null, procs: null, directoryPresent: false };
      if (group) for (const base of ['/sys/fs/cgroup/unified', '/sys/fs/cgroup']) {
        const dir = base + group;
        try {
          const raw = await readUnitFile(path.join(dir, 'cgroup.events'), 'utf8');
          events.populated = /populated\s+(\d+)/.exec(raw)?.[1] ?? null;
          events.procs = (await readUnitFile(path.join(dir, 'cgroup.procs'), 'utf8')).trim() || '';
          events.directoryPresent = true;
          events.base = base;
          break;
        } catch { /* hybrid layout or GC removed the directory: reported, never assumed */ }
      }
      return { terminal, activeState: values.ActiveState, loadState: values.LoadState,
        subState: values.SubState, activeStateFailed: values.ActiveState === 'failed', events };
    });

    if (!submitted) await cleanupStop();
    const q = commandQuota(report.commands);
    const actionQuotaOk = q.stopCalls === 1 && q.systemdRunCalls === 1 && q.readonlyHelpCalls === 1 &&
      q.forbiddenCommands === 0 && q.systemdRunUnitTargets.length === 1 &&
      q.systemdRunUnitTargets[0] === '--unit=' + unit && q.stopTargets.length === 1 && q.stopTargets[0] === unit;
    const exitObserved = !!observed && observed.processGone === true && observed.groupEmpty === true &&
      observed.identityMatched === true && observed.snapshotsMatch === true && observed.unitAbsent === true;
    report.verification = {
      stagesVerified: report.stages.every(s => s.status === 'verified'),
      exitObserved,
      terminalCollected: !!terminalState && terminalState.terminal === 'unit-collected' && !terminalState.activeStateFailed,
      cgroupEmpty: !!terminalState && terminalState.events.populated !== '1' && !terminalState.events.procs,
      actionQuotaOk,
      withinSafetyCap: true
    };
    report.status = Object.values(report.verification).every(Boolean) ? 'verified' : 'unverified';
  } finally {
    report.actionQuota = commandQuota(report.commands);
    report.elapsedMs = wallNow() - Date.parse(report.at);
    report.windowObserved = { elapsedMs: report.elapsedMs, withinSafetyCap: report.elapsedMs < A.ABSOLUTE_SAFETY_MS,
      upperBoundProbed: false, note: '51s upper bound was not deliberately exhausted; this run only measures the observed elapsed time.' };
    if (report.verification) {
      report.verification.withinSafetyCap = report.windowObserved.withinSafetyCap;
      if (!report.windowObserved.withinSafetyCap && report.status === 'verified') report.status = 'unverified';
    }
    await writePrivate(path.join(stateDirectory, 'report.json'), report);
    report.evidenceDirectory = stateDirectory;
    Object.freeze(report);
  }
  return report;
}

if (require.main === module) {
  const mode = process.argv[2] || '--plan';
  if (mode === '--plan' && process.argv.length <= 3) console.log(JSON.stringify(plan(), null, 2));
  else if (mode === '--run' && process.argv.length <= 3) {
    if (process.env.LOCALBRIDGE_STARTUP_ADAPTER_REAL_UNIT_ACK !== ACK) {
      console.error('REAL_STARTUP_ADAPTER_ACK_REQUIRED: ' + plan().acknowledgement); process.exitCode = 2;
    } else runCheck({ ack: ACK }).then(report => {
      console.log(JSON.stringify(report, null, 2));
      if (report.status !== 'verified') process.exitCode = 1;
    }).catch(() => { console.error('REAL_STARTUP_ADAPTER_UNAVAILABLE'); process.exitCode = 1; });
  } else { console.error('REAL_STARTUP_ADAPTER_OPTIONS_REFUSED: use --plan or --run'); process.exitCode = 2; }
}
module.exports = { plan, runCheck, preflight, unitProperties, roleSource, commandQuota,
  EXPECTED_REQUIRES, ACK, EVIDENCE, UNIT_PREFIX, BUSINESS_UNITS };
