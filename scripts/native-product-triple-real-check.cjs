'use strict';
// M-P2-NATIVE-PRODUCT-TRIPLE-REAL-01. Isolated REAL three-role native product
// composition evidence. Default is plan-only: no command, no file and no unit is
// touched without the explicit acknowledgement plus a clean readonly preflight.
// Exactly three UUID transient units named lb-realpair-<uuid>-<role>.service are
// allowed; allowStop stays false, so the startup-only authority is the only
// bounded stop path and E2 keeps its own permit.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { processIdentity, loadPrototype, MARKER } = require('../src/worker-prototype.cjs');
const { authorizationFingerprint } = require('../src/worker-guard.cjs');
const { sampleClock } = require('../src/worker-activation.cjs');
const { createNativeProduct } = require('../src/worker-native-product.cjs');
const { createSystemdInstanceDriver } = require('../src/worker-systemd.cjs');
const { buildReadyTransport, verifyReadyTransportArtifacts } = require('../src/ready-transport.cjs');
const base = require('./native-startup-adapter-real-unit-check.cjs');
const execute = promisify(execFile);

const ACK = 'I_AUTHORIZE_ISOLATED_NATIVE_PRODUCT_TRIPLE_REAL_CHECK';
const EVIDENCE = 'native-product-triple-real-check';
const UNIT_PREFIX = 'lb-realpair-';
const ROLES = Object.freeze(['worker', 'controller', 'guard']);
const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const BUSINESS_UNITS = ['localbridge.service', 'localbridge-tailscaled.service', 'localbridge-worker-lab.service'];
const STATE_ROOT = path.join(os.homedir(), '.local', 'state', 'localbridge-linux');
const MAX_UNITS = 3;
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

const SHOW_KEYS = ['Id', 'LoadState', 'ActiveState', 'SubState', 'MainPID', 'InvocationID', 'ControlGroup',
  'Type', 'NotifyAccess', 'RuntimeMaxUSec', 'TimeoutStopUSec', 'ActiveEnterTimestampMonotonic'];
async function show(command, unit) {
  const answer = await runCommand(command, SYSTEMCTL, ['--user', 'show', unit, ...SHOW_KEYS.flatMap(k => ['-p', k])]);
  const values = {};
  for (const line of String(answer.stdout || '').split('\n')) {
    const i = line.indexOf('=');
    if (i > 0) values[line.slice(0, i)] = line.slice(i + 1);
  }
  return values;
}

// Production units are named localbridge-<role>-v2-<uuid>.service, so matching the
// lb-realpair- prefix would silently miss the E2 stopTerminal submissions. The
// known set comes from the verified ledger; the prefix is only a fallback.
function actionQuota(commands, known = []) {
  const names = new Set(known.filter(Boolean)), stopTargets = []; let forbidden = 0;
  for (const c of commands) {
    const joined = c.argv.join(' ');
    if (/\b(pkill|kill)\b|daemon-reload|reset-failed|\blinger\b/.test(joined)) forbidden++;
    if (!c.argv.includes('stop')) continue;
    const target = c.argv[c.argv.length - 1];
    if (names.size ? names.has(target) : target.startsWith(UNIT_PREFIX)) stopTargets.push(target);
  }
  const perUnit = {};
  for (const unit of stopTargets) perUnit[unit] = (perUnit[unit] || 0) + 1;
  return { stopTargets, perUnit, forbidden,
    overQuota: Object.values(perUnit).some(n => n > 1), allowStop: false };
}

function plan() {
  return Object.freeze({
    evidence: EVIDENCE, confirmationRequired: true,
    acknowledgement: 'LOCALBRIDGE_NATIVE_PRODUCT_TRIPLE_REAL_ACK=' + ACK,
    scope: 'The real three-role native product composition (worker/controller/guard, Type=notify guard, READY, admission, E2 terminal chain) on exactly three isolated UUID transient user units. This is the experiment the P6 BLOCKED ruling withheld; it is authorized for this batch only as an isolated run, never as a production entry.',
    authorization: Object.freeze({ threeRoleProductAuthorized: true, productionEntrySelected: false,
      c1c4EvidenceClaimed: false, deploymentReady: false,
      note: 'Authorization covers one isolated run; it does not wire lb/start/server to createNativeProduct, does not enable allowStop and does not promote lab evidence.' }),
    units: Object.freeze({ prefix: UNIT_PREFIX, max: MAX_UNITS, roles: ROLES,
      naming: UNIT_PREFIX + '<uuid>-<role>.service', collect: true, restart: 'no',
      guard: 'Type=notify / NotifyAccess=main', others: 'Type=exec / NotifyAccess=none',
      owners: 'src/worker-native-worker.cjs and src/worker-native-role.cjs via the production submitters' }),
    stages: [
      '0 readonly preflight: user manager, --collect, lb-realpair-* collisions, business unit snapshot',
      '1 private 700 run directory, 600 evidence, ready transport artifacts, original owner six-tuple and absolute T',
      '2 createNativeProduct().start(): three production submissions worker -> controller -> guard',
      '3 identity pre-collection: two show snapshots per role plus /proc and cgroup',
      '4 in-composition stages: E2 offer/claim/lease, guard READY=1, manager-observed active/running and admission',
      '5 termination: E2 stopTerminal via the original permit; startup failures use the bounded startup-only authority'
    ],
    actionQuota: 'allowStop stays false; at most one stop action per unit; startup-only authority is single-use and identity bound',
    socketBudget: Object.freeze({ maxBytes: 107, runDirectory: 'ntr-<12 hex>',
      note: 'Linux sun_path is 108 bytes including the NUL terminator. The run directory name is kept short because the registry directory holds worker.sock, controller-control.sock, guard-control.sock and two native product sockets.' }),
    evidenceTargets: ['C1 three distinct InvocationID/MainPID/cgroup with generation refusal',
      'C2 guard READY=1 plus independent manager observation active/running and ActiveEnterTimestampMonotonic!=0',
      'C3 exit + recursive cgroup empty + external verification + two show snapshots',
      'C4 stopTerminal submission followed by an external exit observation'],
    forbidden: ['allowStop=true', 'bare PID kill', 'pkill', 'daemon-reload', 'enable/disable', 'linger',
      'set-property', 'reset-failed', 'scripts/lb start|stop|restart|panic', 'fixed-name unit',
      'public/tunnel', 'business unit write', 'Git operations', 'ROLLOUT', 'P3'],
    productionUnitsChanged: false, publicAccess: false, lingerChanged: false, deploymentReady: false,
    c1c4EvidenceClaimed: false
  });
}

async function runCheck({ ack, command = execute, stateRoot = STATE_ROOT, now = sampleClock, wait = delay,
  wallNow = Date.now, productFactory = createNativeProduct, driverFactory = createSystemdInstanceDriver,
  probeExists = exists, transientNames = readTransient, prepareTransport = null,
  readUnitFile = fs.readFile, probePid = exists } = {}) {
  const runId = hex();
  // Linux caps sun_path at 107 bytes. The registry directory hosts worker.sock,
  // controller-control.sock, guard-control.sock and the two native product
  // sockets, so the run directory name must stay short: a 32-hex name already
  // overflows before the socket file name is appended.
  const root = path.join(stateRoot, 'ntr-' + runId.slice(0, 12));
  const directory = path.join(root, 'r'), transportDirectory = path.join(root, 'transport');
  const report = { evidence: EVIDENCE, runId, at: new Date(wallNow()).toISOString(), status: 'unverified',
    deploymentReady: false, c1c4EvidenceClaimed: false, stages: [], commands: [], preflight: null,
    units: null, startup: null, session: null, terminal: null, verification: null };
  if (ack !== ACK) { report.status = 'ack-required'; return Object.freeze(report); }
  const traced = async (exe, argv, options) => {
    report.commands.push({ exe, argv: [...argv] });
    return command(exe, argv, options);
  };
  report.preflight = await base.preflight({ command: traced, unit: UNIT_PREFIX + runId + '-worker.service',
    stateDirectory: root, unitPrefix: UNIT_PREFIX, probeExists, transientNames });
  if (!report.preflight.passed) { report.status = 'preflight-refused'; return Object.freeze(report); }

  const stage = async (name, body) => {
    const entry = { name, status: 'verified', at: new Date().toISOString(), code: null, value: null };
    report.stages.push(entry);
    try { entry.value = await body(); }
    catch (e) {
      entry.status = 'unverified'; entry.code = e.code || e.message;
      // Keep the raw manager snapshots of a refused identity: the refusal code
      // alone cannot tell standby from exited, and a real unit is gone afterwards.
      if (e.identitySnapshots) entry.value = { identitySnapshots: e.identitySnapshots,
        identityFailure: e.identityFailure ?? null };
    }
    return entry.status === 'verified' ? entry.value : null;
  };

  let registry = null, driver = null, session = null, abortPermit = null;
  try {
    const setup = await stage('private-run-directory', async () => {
      await fs.mkdir(root, { recursive: true, mode: 0o700 });
      await fs.mkdir(directory, { mode: 0o700 });
      await fs.mkdir(transportDirectory, { mode: 0o700 });
      await fs.chmod(root, 0o700); await fs.chmod(directory, 0o700); await fs.chmod(transportDirectory, 0o700);
      const sockets = ['worker.sock', 'controller-control.sock', 'guard-control.sock',
        'native-product-controller.sock', 'native-product-guard.sock']
        .map(name => ({ name, bytes: Buffer.byteLength(path.join(directory, name)) }));
      if (sockets.some(s => s.bytes > 107)) fail('SOCKET_PATH_TOO_LONG');
      const st = await fs.stat(root), self = await processIdentity();
      return { dev: String(st.dev), ino: String(st.ino), pid: self.pid, bootId: self.bootId,
        startTime: self.startTime, socketPathMaxBytes: Math.max(...sockets.map(s => s.bytes)) };
    });
    if (!setup) { report.status = 'setup-failed'; return report; }

    const wiring = await stage('ready-transport-registry-driver', async () => {
      const prepare = prepareTransport || (async () => {
        await buildReadyTransport({ directory: transportDirectory });
        return verifyReadyTransportArtifacts(transportDirectory);
      });
      const artifacts = await prepare({ directory: transportDirectory });
      const deadline = new Date(Date.now() + 180000).toISOString();
      // The composition's preflight (worker-native-startup.check) re-reads
      // registry.directory/prototype.json on every step. That file is a
      // workspaces.json-compatible document with the isolated-worker marker, and
      // the authorization hash must be computed from the SAME normalized object
      // loadPrototype returns: it adds commandMode/legacyConfig/publicReadOnly.
      // The workspace root is a sibling of the registry directory, because
      // loadConfig refuses a root that contains the config directory.
      const workspaceRoot = path.join(root, 'ws');
      await fs.mkdir(workspaceRoot, { mode: 0o700 });
      const realRoot = await fs.realpath(workspaceRoot), stat = await fs.lstat(realRoot);
      const declared = { id: 'native-product-triple-real', name: 'native product triple real',
        root: realRoot, token: hex() + hex(), enabled: true, write: true, shell: false, commands: true };
      await writePrivate(path.join(directory, 'prototype.json'), { version: 2,
        prototype: { mode: MARKER, deadline }, workspaces: [declared] });
      const config = await loadPrototype(path.join(directory, 'prototype.json'));
      const context = { bootId: setup.bootId, workerRuntimeInstanceId: crypto.randomUUID(),
        workspace: { id: config.workspace.id, root: config.workspace.root,
          dev: String(stat.dev), ino: String(stat.ino) },
        deadline, authorizationHash: authorizationFingerprint(config.workspace, config.deadline) };
      registry = await openInstanceRegistry({ directory, context });
      // nativeProduct:true is what registers the driver in worker-systemd's WeakMap
      // and exposes stopTerminal/verifyActivation; isNativeProductDriver() checks
      // exactly that registration. stagedGuardPolicy:true is required by the
      // factory whenever nativeProduct is set. allowStop stays false.
      driver = driverFactory({ registry, nativeProduct: true, stagedGuardPolicy: true, allowStop: false,
        startupAbortAdapter: true, command: traced, startupAbortCommand: traced,
        startupAbortQuery: traced, activationClock: now });
      return { deadline, nativeProduct: true, stagedGuardPolicy: true, allowStop: false,
        startupAbortAdapter: true, transportDirectory,
        artifactsHash: artifacts?.receipt?.binaryHash ?? null };
    });
    if (!wiring) { report.status = 'wiring-failed'; return report; }
    report.wiring = wiring;

    let startError = null;
    try {
      const product = productFactory({ registry, driver, command: traced, transportDirectory,
        startupAbort: true, onAbortPermit: permit => { abortPermit = permit; } });
      session = await product.start();
    } catch (error) { startError = error; }
    report.stages.push({ name: 'product-start', status: startError ? 'unverified' : 'verified',
      at: new Date().toISOString(), code: startError ? (startError.code || startError.message) : null,
      value: startError ? null : { sessionId: session?.sessionId ?? null, port: session?.port ?? null } });
    // Read the ledger regardless of outcome. An allocation before the throw means
    // units may exist, so finally must be able to retire them by identity.
    const readUnits = async () => {
      try {
        const entries = (await registry.inspect()).entries.filter(e => ROLES.includes(e.role));
        return entries.length ? Object.fromEntries(entries.map(e => [e.role,
          { unit: e.unit, generationId: e.generationId, state: e.state }])) : null;
      } catch { return null; }
    };
    report.units = await readUnits();
    if (startError) {
      const startup = startError.startup || null;
      report.startup = startup ? { startupRegisteredVerified: startup.startupRegisteredVerified === true,
        failureStage: startup.failureStage ?? null, failureCode: startup.failureCode ?? null,
        startupAbort: startup.startupAbort ?? null } : null;
      report.session = null;
      const unitCommands = report.commands.filter(c => c.exe === SYSTEMD_RUN &&
        c.argv.some(a => a.startsWith('--unit='))).length;
      report.submission = { unitCommands, abortPermitArmed: abortPermit !== null,
        allocatedRoles: report.units ? Object.keys(report.units).length : 0 };
      // A refusal that never armed the permit and never submitted a unit has no
      // cleanup to verify; calling it cleanup-unverified would overstate the run.
      report.status = !report.submission.abortPermitArmed && unitCommands === 0 &&
        report.submission.allocatedRoles === 0
        ? 'startup-refused-before-submit'
        : startup?.startupAbort?.cleanupVerified === true
          ? 'startup-failed-cleanup-verified' : 'startup-failed-cleanup-unverified';
      return report;
    }
    report.session = { sessionId: session.sessionId ?? null, port: session.port ?? null };

    const identityResult = await stage('three-role-identity', async () => {
      const observed = {}, snapshots = {};
      const refuse = (code, role, why) => {
        throw Object.assign(new Error(code), { code, identitySnapshots: snapshots,
          identityFailure: { role, why } });
      };
      for (const role of ROLES) {
        const first = await show(traced, report.units[role].unit);
        const second = await show(traced, report.units[role].unit);
        snapshots[role] = { loadState: first?.LoadState ?? null, activeState: first?.ActiveState ?? null,
          subState: first?.SubState ?? null, mainPid: first?.MainPID ?? null,
          invocationId: first?.InvocationID ?? null, controlGroup: first?.ControlGroup ?? null,
          type: first?.Type ?? null, notifyAccess: first?.NotifyAccess ?? null };
        // A native guard stays in activating/start (standby) until the E2 READY
        // notify; the production activation verifier accepts exactly this phase.
        const running = first?.ActiveState === 'active' && first?.SubState === 'running';
        const standby = role === 'guard' && first?.ActiveState === 'activating' && first?.SubState === 'start';
        if (!first || first.LoadState !== 'loaded' || !(running || standby) ||
            !/^[a-f0-9]{32}$/.test(first.InvocationID || '') || !(Number(first.MainPID) > 0) ||
            !first.ControlGroup) refuse('WORKER_TRIPLE_IDENTITY_UNVERIFIED', role, 'state');
        if (JSON.stringify(first) !== JSON.stringify(second)) refuse('WORKER_TRIPLE_IDENTITY_UNSTABLE', role, 'unstable');
        observed[role] = { invocationId: first.InvocationID, mainPid: Number(first.MainPID),
          controlGroup: first.ControlGroup, type: first.Type, notifyAccess: first.NotifyAccess || null,
          phase: running ? 'running' : 'standby' };
      }
      if (new Set(ROLES.map(r => observed[r].invocationId)).size !== MAX_UNITS) refuse('WORKER_TRIPLE_IDENTITY_NOT_DISTINCT', null, 'invocationId');
      if (new Set(ROLES.map(r => observed[r].mainPid)).size !== MAX_UNITS) refuse('WORKER_TRIPLE_IDENTITY_NOT_DISTINCT', null, 'mainPid');
      if (observed.guard.type !== 'notify' || observed.guard.notifyAccess !== 'main') refuse('WORKER_TRIPLE_GUARD_NOTIFY_UNVERIFIED', 'guard', 'type');
      if (observed.worker.type !== 'exec' || observed.controller.type !== 'exec') refuse('WORKER_TRIPLE_ROLE_TYPE_UNVERIFIED', 'worker', 'type');
      return { observed, snapshots };
    });
    const identity = identityResult?.observed ?? null;
    report.identity = identity;
    report.identitySnapshots = identityResult?.snapshots ?? stage(report, 'three-role-identity')?.value?.identitySnapshots ?? null;

    await stage('composition-observation', async () => { await wait(1000); return { observed: true }; });

    report.terminal = await stage('e2-close', async () => {
      const closed = await session.stop('stop');
      if (!closed || closed.phase !== 'closed') fail('WORKER_TRIPLE_TERMINAL_UNVERIFIED');
      return closed;
    });
    // An isolated run never applies for admission: the terminal evidence stays
    // native-adapter-local-unaccepted, so admitted is false by design and this
    // record must not be read as a C2 admission result.
    report.productOutcome = report.terminal?.terminal ? {
      readyObserved: report.terminal.terminal.readyObserved === true,
      notifyAttempted: report.terminal.terminal.notifyAttempted === true,
      controllerExitVerified: report.terminal.terminal.controllerExitVerified === true,
      workerExitVerified: report.terminal.terminal.workerExitVerified === true,
      guardExitVerified: report.terminal.terminal.guardExitVerified === true,
      terminalVerified: report.terminal.terminal.verified === true,
      admitted: report.terminal.terminal.admitted === true,
      evidence: report.terminal.terminal.evidence ?? null
    } : null;

    const final = await stage('terminal-observation', async () => {
      const units = {};
      for (const role of ROLES) {
        const values = await show(traced, report.units[role].unit);
        units[role] = { loadState: values.LoadState ?? null, activeState: values.ActiveState ?? null,
          mainPid: Number(values.MainPID) || 0, invocationId: values.InvocationID || '' };
      }
      const groups = {};
      for (const role of ROLES) {
        const group = report.identity?.[role]?.controlGroup || '';
        let present = false, procs = '';
        if (group) for (const mount of ['/sys/fs/cgroup/unified', '/sys/fs/cgroup']) {
          try {
            procs = (await readUnitFile(path.join(mount + group, 'cgroup.procs'), 'utf8')).trim() || '';
            present = true; break;
          } catch { /* the manager removed the tree */ }
        }
        groups[role] = { present, procs };
      }
      const pids = {};
      for (const role of ROLES) pids[role] = await probePid('/proc/' + (report.identity?.[role]?.mainPid ?? 0));
      return { units, groups, pids };
    });

    const quota = actionQuota(report.commands, Object.values(report.units || {}).map(u => u.unit));
    report.actionQuota = quota;
    report.verification = {
      preflightPassed: report.preflight.passed === true,
      threeUnitsAllocated: !!report.units && Object.keys(report.units).length === MAX_UNITS,
      identityVerified: !!identity,
      e2Formed: !!report.session,
      terminalClosed: report.terminal?.phase === 'closed',
      unitsCollected: !!final && Object.values(final.units).every(u => u.loadState === 'not-found'),
      // Without a verified identity there is no original pid/cgroup to check, so
      // these two stay false instead of passing over an empty observation set.
      groupsEmpty: !!identity && !!final && Object.values(final.groups).every(g => !g.present || !g.procs),
      noResidualPids: !!identity && !!final && Object.values(final.pids).every(v => v === false),
      actionQuotaOk: quota.forbidden === 0 && quota.overQuota === false && quota.allowStop === false
    };
    report.status = Object.values(report.verification).every(Boolean) ? 'verified' : 'unverified';
  } finally {
    const units = report.units || {};
    const deadlineMs = Date.parse(report.wiring?.deadline || '');
    const startedAtMs = Date.parse(report.at);
    const STARTUP_CLEANUP_WINDOW_MS = 51000;
    for (const role of ROLES) {
      const entry = units[role];
      if (!entry) continue;
      if (report.commands.some(c => c.argv.includes(entry.unit) && c.argv.includes('stop'))) continue;
      try {
        const values = await show(traced, entry.unit);
        if (values.LoadState !== 'loaded' || values.ActiveState !== 'active') continue;
        const expected = report.identity?.[role] || null;
        const nowMs = wallNow();
        let refuseReason = null;
        if (!expected) refuseReason = 'missing-original-identity';
        else if (!Number.isFinite(deadlineMs) || nowMs >= deadlineMs) refuseReason = 'authorization-expired';
        else if (!Number.isFinite(startedAtMs) || nowMs - startedAtMs >= STARTUP_CLEANUP_WINDOW_MS) refuseReason = 'startup-cleanup-window-expired';
        else if (report.wiring?.allowStop !== false) refuseReason = 'authorization-invalid';
        else if ((values.InvocationID || '') !== expected.invocationId) refuseReason = 'invocation-id-mismatch';
        else if (Number(values.MainPID) !== expected.mainPid || !(expected.mainPid > 0)) refuseReason = 'main-pid-mismatch';
        else if ((values.ControlGroup || '') !== expected.controlGroup || !expected.controlGroup) refuseReason = 'control-group-mismatch';
        if (refuseReason) {
          report.emergencyCleanupRefused = (report.emergencyCleanupRefused || []).concat({
            role, unit: entry.unit, reason: refuseReason,
            observedInvocationId: values.InvocationID || '',
            expectedInvocationId: expected?.invocationId || ''
          });
          if (report.status === 'verified') report.status = 'unverified';
          continue;
        }
        await runCommand(traced, SYSTEMCTL, ['--user', '--no-block', 'stop', entry.unit]);
        report.emergencyCleanup = (report.emergencyCleanup || []).concat(role);
      } catch { /* an unverifiable cleanup stays unverified and is never assumed */ }
    }
    report.actionQuota = actionQuota(report.commands, Object.values(report.units || {}).map(u => u.unit));
    report.elapsedMs = wallNow() - Date.parse(report.at);
    report.timing = {
      nativeStartupBudgetMs: 45000,
      startupCleanupWindowUpperBoundMs: 51000,
      commonDeadlineT: report.wiring?.deadline ?? null,
      elapsedMs: report.elapsedMs
    };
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
    process.stdout.write('usage: node scripts/native-product-triple-real-check.cjs [--plan|--run]\n');
  } else if (args.length === 0 || (args.length === 1 && args[0] === '--plan')) {
    process.stdout.write(JSON.stringify(plan(), null, 2) + '\n');
  } else if (args.length === 1 && args[0] === '--run') {
    runCheck({ ack: process.env.LOCALBRIDGE_NATIVE_PRODUCT_TRIPLE_REAL_ACK }).then(report => {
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

module.exports = { plan, runCheck, actionQuota, show, ACK, EVIDENCE, UNIT_PREFIX, ROLES,
  BUSINESS_UNITS, MAX_UNITS };
