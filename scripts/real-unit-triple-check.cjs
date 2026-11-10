'use strict';
// Three real systemd identities within the ALREADY AUTHORIZED isolation
// boundary. Synthetic roles, UUID transient units with --collect, no product
// manifest, no allowStop, no MCP child, no production src, <=51s window.
// Default is plan-only; --run requires an explicit acknowledgement.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const { buildReadyTransport, verifyReadyTransportArtifacts } = require('../src/ready-transport.cjs');
const { cgroupLocations, cgroupEmpty } = require('./dependency-check.cjs');
const { controllerSource, guardSource } = require('./real-unit-pair-check.cjs');
const { matrixProperties } = require('./real-unit-matrix-check.cjs');
const execute = promisify(execFile);
const ACK = 'I_AUTHORIZE_ISOLATED_TRIPLE_UNIT_CHECK';
const ROLES = Object.freeze(['worker', 'controller', 'guard']);
const LIMIT_SECONDS = 51;
const SHOW_PROPERTIES = ['LoadState', 'ActiveState', 'SubState', 'MainPID', 'InvocationID', 'ControlGroup',
  'Type', 'NotifyAccess', 'ExecMainStartTimestamp', 'ActiveEnterTimestamp'];
const PRODUCTION_UNITS = ['localbridge.service', 'localbridge-tailscaled.service'];
const fail = code => { throw Object.assign(new Error(code), { code }); };

function workerSource() {
  return `'use strict';
const fs = require('node:fs/promises'), path = require('node:path');
const base = process.argv[2];
(async () => {
  const record = { version: 1, role: 'worker', pid: process.pid, at: new Date().toISOString() };
  const target = path.join(base, 'worker.json'), tmp = target + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(record) + '\\n', { mode: 0o600 });
  await fs.rename(tmp, target);
  setInterval(() => {}, 1000);
})().catch(() => process.exit(1));
`;
}
function planTripleUnitCheck() {
  return Object.freeze({
    evidence: 'real-local-systemd-three-unit-identities', confirmationRequired: true,
    acknowledgement: 'LOCALBRIDGE_REAL_UNIT_TRIPLE_ACK=' + ACK,
    scope: 'Three real systemd identities, one MainPID READY and bounded recycling. NOT the createNativeProduct combination.',
    absoluteLimitSeconds: LIMIT_SECONDS, runtimeMaxSec: 45,
    commands: [
      'systemd-run ' + matrixProperties('controller', '<uuid>-worker.service', 'maintenance').join(' ') + ' <node> <private-worker.cjs> <private-state-dir>',
      'systemd-run ' + matrixProperties('controller', '<uuid>-controller.service', 'maintenance').join(' ') + ' <node> <private-controller.cjs> <private-state-dir>',
      'systemd-run ' + matrixProperties('guard', '<uuid>-guard.service', 'maintenance').join(' ') + ' <node> <private-guard.cjs> <private-state-dir> <private-transport-dir>',
      'systemctl --user show <unit> ' + SHOW_PROPERTIES.map(p => '-p ' + p).join(' '),
      'systemctl --user --no-block stop <unit>   # ONLY after ALL THREE owners still match'
    ],
    isolation: ['Three UUID transient units with --collect, RuntimeMaxSec=45, TimeoutStopSec=10, Nice=10, Restart=no, UMask=0077, NoNewPrivileges=yes.',
      'One private 700 state directory with 600 roles/evidence and one private 600 p.sock; no persistent unit, [Install] or linger.',
      'No native-product manifest, registry, lease, allowStop, MCP child, workspace, tunnel or public route.'],
    verification: ['Three distinct 32-hex InvocationIDs, distinct MainPIDs, distinct non-nested ControlGroups and start timestamps.',
      'Guard Type=notify/NotifyAccess=main with READY=1 sent once by its own MainPID; worker/controller Type=exec with pid records matching their MainPIDs.',
      'One ordered prepare->finish handshake with one executionId; after stopping, three inactive/not-found units, three empty cgroups and no p.sock.'],
    failureCleanup: ['Re-read ALL THREE units first; only if every still-active owner matches its bound InvocationID and MainPID may any stop be issued.',
      'A changed owner of ANY unit freezes all three stops; cleanupVerified=false and private 600 evidence is preserved.',
      'A --collect unit GC-ed before stop (Unit not loaded) is recorded as alreadyCollected, not as a failed cleanup.',
      'Only this run\'s private p.sock is unlinked; no bare-name kill, retry, business unit, config or identity removal.'],
    forbidden: ['createNativeProduct', 'native-product-v1.json', 'allowStop=true', 'fixed-name units', 'private MCP child',
      'scripts/lb start|stop|restart|panic', 'daemon-reload', 'enable/disable', 'linger', 'public/tunnel', 'Git operations'],
    productionUnitsChanged: false, publicAccess: false, lingerChanged: false, deploymentReady: false
  });
}
async function defaultInspectCgroup({ controlGroup, mainPid, afterStop }) {
  if (afterStop) {
    if (typeof controlGroup !== 'string' || !controlGroup.startsWith('/')) return { groupEmpty: null, collected: true };
    let empty;
    try { empty = await cgroupEmpty(controlGroup); } catch { return { groupEmpty: null, collected: true }; }
    return { groupEmpty: empty === true };
  }
  let lines;
  try { lines = await fs.readFile('/proc/' + mainPid + '/cgroup', 'utf8'); } catch { return { pidInUnitGroup: false }; }
  try { cgroupLocations(await fs.readFile('/proc/self/mountinfo', 'utf8'), controlGroup); } catch { return { pidInUnitGroup: false }; }
  return { pidInUnitGroup: lines.split('\n').some(line => line.includes(controlGroup)) };
}
async function runTripleUnitCheck({ ack, executeCommand = execute, prepareTransport = null, inspectCgroup = null,
  base = null, units = null, waitMs = 10000 } = {}) {
  const report = { evidence: 'real-local-systemd-three-unit-identities', success: false, code: null,
    productionUnitsChanged: false, publicAccess: false, lingerChanged: false, deploymentReady: false,
    checks: [], commands: [] };
  if (ack !== ACK) return { ...report, code: 'REAL_TRIPLE_CONFIRMATION_REQUIRED' };
  const id = crypto.randomUUID().replace(/-/g, '');
  const named = units || Object.fromEntries(ROLES.map(role => [role, 'lb-realpair-' + id + '-' + role + '.service']));
  const stateDirectory = base || path.join(os.homedir(), '.local/state/localbridge-linux/real-unit-triple-' + id);
  const transportDirectory = path.join(stateDirectory, 'transport');
  const scripts = Object.fromEntries(ROLES.map(role => [role, path.join(stateDirectory, role + '-role.cjs')]));
  const observed = {}, bound = {}, attempted = new Set();
  let cleanup = true;
  const keys = new Set();
  const command = async (exe, args) => {
    const key = exe + ' ' + args.join(' ');
    if (!keys.has(key)) { keys.add(key); report.commands.push({ exe, args }); }
    return executeCommand(exe, args, { timeout: 10000, maxBuffer: 16384, encoding: 'utf8' });
  };
  const check = (name, passed, code) => { report.checks.push({ name, passed: !!passed }); if (!passed) fail(code); };
  const props = async unit => {
    let stdout;
    try { ({ stdout } = await command('systemctl', ['--user', 'show', unit, ...SHOW_PROPERTIES.flatMap(p => ['-p', p])])); }
    catch (error) {
      if (typeof error?.stdout !== 'string') fail('REAL_TRIPLE_STATE_UNAVAILABLE');
      stdout = error.stdout;
    }
    const state = Object.fromEntries(stdout.trim().split('\n').filter(x => x.includes('=')).map(x => {
      const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)];
    }));
    if (state.LoadState === 'not-found') return null;
    if (typeof state.ActiveState !== 'string' || !/^\d+$/.test(state.MainPID || '')) fail('REAL_TRIPLE_STATE_UNAVAILABLE');
    return state;
  };
  const inactive = state => state === null || (['inactive', 'failed'].includes(state.ActiveState) && state.MainPID === '0');
  const wait = async predicate => {
    const end = Date.now() + waitMs;
    while (Date.now() < end) { if (await predicate()) return true; await delay(150); }
    return false;
  };
  const inspect = async options => (inspectCgroup || defaultInspectCgroup)(options);
  const readRecord = async name => {
    try { return JSON.parse(await fs.readFile(path.join(stateDirectory, name), 'utf8')); } catch { return null; }
  };
  const capture = async role => {
    let state = null;
    const ok = await wait(async () => {
      state = await props(named[role]);
      if (state && !observed[role]) observed[role] = state;
      return state && state.ActiveState === 'active' && state.SubState === 'running' &&
        /^[a-f0-9]{32}$/.test(state.InvocationID || '') && Number(state.MainPID) > 0;
    });
    if (!ok) fail('REAL_TRIPLE_' + role.toUpperCase() + '_UNVERIFIED');
    bound[role] = state;
    return state;
  };
  try {
    if (!ROLES.every(role => /^lb-realpair-[a-z0-9-]{1,100}\.service$/.test(named[role]))) fail('REAL_TRIPLE_NAME_INVALID');
    if (process.platform !== 'linux') fail('REAL_TRIPLE_PLATFORM_UNSUPPORTED');
    await fs.mkdir(path.dirname(stateDirectory), { recursive: true, mode: 0o700 });
    await fs.mkdir(stateDirectory, { mode: 0o700 });
    await fs.mkdir(transportDirectory, { mode: 0o700 });
    await fs.writeFile(scripts.worker, workerSource(), { flag: 'wx', mode: 0o600 });
    await fs.writeFile(scripts.controller, controllerSource(), { flag: 'wx', mode: 0o600 });
    await fs.writeFile(scripts.guard, guardSource(), { flag: 'wx', mode: 0o600 });
    const prepare = prepareTransport || (async () => {
      await buildReadyTransport({ directory: transportDirectory });
      return verifyReadyTransportArtifacts(transportDirectory);
    });
    report.artifacts = await prepare({ directory: transportDirectory });
    for (const role of ROLES) if (!inactive(await props(named[role]))) fail('REAL_TRIPLE_ALREADY_ACTIVE');
    for (const role of ROLES) {
      attempted.add(named[role]);
      const args = role === 'guard'
        ? [...matrixProperties('guard', named[role], 'maintenance'), process.execPath, scripts[role], stateDirectory, transportDirectory]
        : [...matrixProperties('controller', named[role], 'maintenance'), process.execPath, scripts[role], stateDirectory];
      await command('systemd-run', args);
      await capture(role);
    }
    report.units = Object.fromEntries(ROLES.map(role => [role, { unit: named[role], invocationId: bound[role].InvocationID,
      mainPid: Number(bound[role].MainPID), controlGroup: bound[role].ControlGroup, type: bound[role].Type,
      notifyAccess: bound[role].NotifyAccess || null }]));
    const ids = ROLES.map(role => bound[role].InvocationID), pids = ROLES.map(role => bound[role].MainPID);
    check('three-distinct-bound-generations', new Set(ids).size === ROLES.length && new Set(pids).size === ROLES.length,
      'REAL_TRIPLE_IDENTITY_NOT_DISTINCT');
    const groups = ROLES.map(role => bound[role].ControlGroup);
    check('three-non-nested-unit-cgroups', groups.every((g, i) => groups.every((h, j) => i === j || (!g.startsWith(h + '/') && !h.startsWith(g + '/')))),
      'REAL_TRIPLE_CGROUP_OVERLAP');
    check('guard-notify-accepted-by-manager', bound.guard.Type === 'notify' && bound.guard.NotifyAccess === 'main',
      'REAL_TRIPLE_MANAGER_NOTIFY_UNACCEPTED');
    let worker = null, controller = null, guard = null;
    const done = await wait(async () => {
      worker = await readRecord('worker.json'); controller = await readRecord('controller.json'); guard = await readRecord('guard.json');
      return worker && controller && guard && Array.isArray(controller.order) && Array.isArray(guard.handshake) &&
        (controller.order.length >= 2 && guard.handshake.length >= 2 || !!controller.error || !!guard.error);
    });
    if (!done) fail('REAL_TRIPLE_RECORD_MISSING');
    report.records = { workerPid: worker.pid, controllerPid: controller.pid, guardPid: guard.pid,
      executionId: controller.executionId, order: controller.order };
    check('three-role-pids-match-main-pids', worker.pid === Number(bound.worker.MainPID) &&
      controller.pid === Number(bound.controller.MainPID) && guard.pid === Number(bound.guard.MainPID),
      'REAL_TRIPLE_ROLE_PID_UNVERIFIED');
    check('guard-sent-fixed-ready-from-own-mainpid', guard.ready?.sent === true && guard.ready.bytes === 7 &&
      guard.ready.senderPid === Number(bound.guard.MainPID) && guard.ready.readyObserved === false &&
      guard.ready.deploymentReady === false, 'REAL_TRIPLE_READY_SEND_UNVERIFIED');
    check('one-ordered-prepare-then-finish', controller.order.join(',') === 'prepare,finish' &&
      guard.handshake.map(h => h.kind).join(',') === 'prepare,finish' &&
      guard.handshake.every(h => h.executionId === controller.executionId) &&
      !controller.error && !guard.error, 'REAL_TRIPLE_HANDSHAKE_UNVERIFIED');
    for (const role of ROLES) {
      const seen = await inspect({ mainPid: Number(bound[role].MainPID), controlGroup: bound[role].ControlGroup, afterStop: false });
      check(role + '-mainpid-in-own-cgroup', seen.pidInUnitGroup === true, 'REAL_TRIPLE_CGROUP_UNVERIFIED');
    }
    report.success = true; report.code = 'ISOLATED_REAL_UNIT_TRIPLE_CHECK_PASSED';
  } catch (error) {
    report.code = /^REAL_TRIPLE_[A-Z_]+$/.test(error?.message || '') ? error.message : 'REAL_TRIPLE_ACCEPTANCE_UNAVAILABLE';
    report.failureCode = report.code;
  } finally {
    try {
      if (attempted.size) {
        const current = {};
        for (const role of ROLES) current[role] = await props(named[role]);
        for (const role of ROLES) {
          if (inactive(current[role])) continue;
          const owner = observed[role];
          if (!owner || owner.InvocationID !== current[role].InvocationID || owner.MainPID !== current[role].MainPID) fail('REAL_TRIPLE_OWNER_CHANGED');
        }
        const stopped = [];
        for (const role of ROLES) {
          if (inactive(current[role])) continue;
          try { await command('systemctl', ['--user', '--no-block', 'stop', named[role]]); }
          catch (error) {
            const text = String(error?.stderr || error?.message || '');
            if (!/not loaded|not found/i.test(text)) throw error;
            report.alreadyCollected = [...(report.alreadyCollected || []), role];
          }
          stopped.push(role);
        }
        report.cleanup = { stopped };
        for (const role of ROLES) if (!inactive(await props(named[role]))) cleanup = false;
        report.cleanup.groups = {};
        for (const role of ROLES) {
          const state = observed[role];
          const seen = await inspect({ mainPid: Number(state?.MainPID || 0), controlGroup: state?.ControlGroup, afterStop: true });
          report.cleanup.groups[role] = seen.groupEmpty === true || seen.collected === true;
          if (seen.groupEmpty === false) cleanup = false;
        }
      }
    } catch (error) { cleanup = false; report.cleanupError = error?.message || String(error); }
    report.cleanup = report.cleanup || {};
    let socketRemoved = false;
    try { await fs.unlink(path.join(stateDirectory, 'p.sock')); socketRemoved = true; }
    catch (error) { socketRemoved = error?.code === 'ENOENT'; }
    report.cleanup.socketRemoved = socketRemoved;
    if (!socketRemoved) cleanup = false;
    report.cleanupVerified = cleanup;
    if (!cleanup) { report.success = false; report.code = 'REAL_TRIPLE_CLEANUP_UNVERIFIED'; }
    report.productionUnitsChanged = report.commands.some(c => c.args.some(a => PRODUCTION_UNITS.includes(a)) &&
      c.args.some(a => ['start', 'stop', 'restart', 'kill', 'daemon-reload', 'enable', 'disable'].includes(a)));
    report.evidenceDirectory = stateDirectory;
    await fs.writeFile(path.join(stateDirectory, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 }).catch(() => {});
  }
  return report;
}
if (require.main === module) {
  const [mode] = process.argv.slice(2);
  if (!mode || mode === '--plan') console.log(JSON.stringify(planTripleUnitCheck(), null, 2));
  else if (mode === '--run') runTripleUnitCheck({ ack: process.env.LOCALBRIDGE_REAL_UNIT_TRIPLE_ACK }).then(report => {
    console.log(JSON.stringify(report, null, 2)); if (!report.success) process.exitCode = 1;
  }).catch(() => { console.error('REAL_TRIPLE_FAILED'); process.exitCode = 1; });
  else { console.error('REAL_TRIPLE_OPTIONS_REFUSED: use --plan or --run with the environment acknowledgement.'); process.exitCode = 2; }
}
module.exports = { ACK, ROLES, planTripleUnitCheck, workerSource, runTripleUnitCheck };
