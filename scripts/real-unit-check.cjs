'use strict';
// Isolated one-shot acceptance of a REAL systemd user manager notification.
// Default is plan-only: no command, no file and no unit is touched without the
// explicit acknowledgement. The submitted unit is transient and UUID-named;
// the production localbridge units are never started, stopped or rewritten.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const { buildReadyTransport, verifyReadyTransportArtifacts } = require('../src/ready-transport.cjs');
const { cgroupLocations, cgroupEmpty } = require('./dependency-check.cjs');
const execute = promisify(execFile);
const ACK = 'I_AUTHORIZE_ISOLATED_LOCAL_UNIT_CHECK';
const READY_MODULE = path.join(__dirname, '../src/ready-transport.cjs');
const PRODUCTION_UNITS = ['localbridge.service', 'localbridge-tailscaled.service'];
const SHOW_PROPERTIES = ['LoadState', 'ActiveState', 'SubState', 'MainPID', 'InvocationID', 'ControlGroup',
  'Type', 'NotifyAccess', 'ExecMainStartTimestamp', 'ActiveEnterTimestamp'];
const fail = code => { throw Object.assign(new Error(code), { code }); };

function unitProperties({ unit }) {
  return ['--user', '--quiet', '--collect', '--unit=' + unit,
    '--property=Type=notify', '--property=NotifyAccess=main',
    '--property=KillMode=control-group', '--property=SendSIGKILL=yes',
    '--property=Restart=no', '--property=UMask=0077', '--property=NoNewPrivileges=yes',
    '--property=RuntimeMaxSec=60', '--property=TimeoutStartSec=20', '--property=TimeoutStopSec=10',
    '--property=Nice=10'];
}
function planRealUnitCheck() {
  return Object.freeze({
    evidence: 'real-local-systemd-notify-acceptance',
    confirmationRequired: true,
    acknowledgement: 'LOCALBRIDGE_REAL_UNIT_ACK=' + ACK,
    commands: [
      'systemctl --user show <uuid-unit> ' + SHOW_PROPERTIES.map(p => '-p ' + p).join(' '),
      'systemd-run ' + unitProperties({ unit: '<uuid-unit>' }).join(' ') + ' <node> <private-role.cjs> <private-state-dir> <private-transport-dir>',
      'systemctl --user --no-block stop <uuid-unit>   # only while InvocationID and MainPID still match'
    ],
    isolation: [
      'One UUID-named transient unit created with --collect; no unit file is installed and no [Install]/linger is added.',
      'A private 700 state directory under ~/.local/state/localbridge-linux/ holds only this run\'s role, evidence and compiled READY artifact.',
      'The unit runs a small synthetic Node role with Type=notify/NotifyAccess=main, Nice=10, RuntimeMaxSec=60 and TimeoutStopSec=10.',
      'No workspace project, MCP listener, tunnel, public route, Tailscale identity or existing service is used.'
    ],
    verification: [
      'systemctl show: LoadState, ActiveState=active, SubState=running, Type=notify, NotifyAccess=main, a 32-hex InvocationID, MainPID > 0 and a start timestamp.',
      'The role records that its own MainPID sent exactly the fixed READY=1 once (readyObserved stays false on the sender).',
      '/proc/<MainPID>/cgroup must contain the unit ControlGroup before stopping.',
      'After stopping, the identified cgroup must be empty; MainPID disappearance alone is not accepted.'
    ],
    failureCleanup: [
      'Re-read the unit and issue exactly one --no-block stop only if both InvocationID and MainPID still match this run; otherwise refuse to stop anything.',
      'Bounded wait for inactive/not-found and for an empty unit cgroup; record cleanupVerified=false without blind retries or name-based kills.',
      'Preserve private 600 evidence (commands, checks, report) for review; never delete business units, configs or identities.'
    ],
    forbidden: ['scripts/lb start|stop|restart|panic', 'daemon-reload', 'enable/disable', 'linger', 'public/tunnel', 'Git operations'],
    productionUnitsChanged: false, publicAccess: false, lingerChanged: false, deploymentReady: false
  });
}
function roleSource() {
  return `'use strict';
// One-shot explicit role. The notification is sent by the unit MainPID itself,
// exactly once, with a fixed payload. No retry and no manager operations.
const fs = require('node:fs/promises'), path = require('node:path');
const { loadReadyTransport } = require(${JSON.stringify(READY_MODULE)});
const [base, transportDirectory] = process.argv.slice(2);
(async () => {
  const record = { version: 1, pid: process.pid, uid: process.getuid(), at: new Date().toISOString() };
  try {
    const socketPath = process.env.NOTIFY_SOCKET;
    if (typeof socketPath !== 'string' || !socketPath) throw new Error('NOTIFY_SOCKET_MISSING');
    record.socketKind = socketPath[0];
    const transport = await loadReadyTransport({ directory: transportDirectory, socketPath });
    const result = await transport.sendReady();
    Object.assign(record, { sent: result.sent === true, bytes: result.bytes, senderPid: result.senderPid,
      readyObserved: result.readyObserved, deploymentReady: result.deploymentReady });
  } catch (e) { record.error = String(e && e.message || e); }
  await fs.writeFile(path.join(base, 'ready.json'), JSON.stringify(record) + '\\n', { flag: 'wx', mode: 0o600 });
  if (record.sent !== true) process.exit(1);
  setInterval(() => {}, 1000);
})().catch(e => { console.error(String(e && e.message || e)); process.exit(1); });
`;
}
async function defaultInspectCgroup({ mainPid, controlGroup, unit, afterStop }) {
  if (typeof controlGroup !== 'string' || !controlGroup.startsWith('/') || !controlGroup.includes(unit)) fail('REAL_UNIT_CGROUP_UNVERIFIED');
  if (afterStop) {
    let empty;
    try { empty = await cgroupEmpty(controlGroup); } catch { fail('REAL_UNIT_CGROUP_UNVERIFIED'); }
    return { groupEmpty: empty === true };
  }
  let lines;
  try { lines = await fs.readFile('/proc/' + mainPid + '/cgroup', 'utf8'); } catch { fail('REAL_UNIT_CGROUP_UNVERIFIED'); }
  // Also require the identified hierarchy to exist before trusting a /proc line.
  try { cgroupLocations(await fs.readFile('/proc/self/mountinfo', 'utf8'), controlGroup); } catch { fail('REAL_UNIT_CGROUP_UNVERIFIED'); }
  return { pidInUnitGroup: lines.split('\n').some(line => line.includes(controlGroup)) };
}
async function runRealUnitCheck({ ack, executeCommand = execute, prepareTransport = null, inspectCgroup = null,
  base = null, unit = null, waitMs = 10000 } = {}) {
  const report = { evidence: 'real-local-systemd-notify-acceptance', success: false, code: null,
    productionUnitsChanged: false, publicAccess: false, lingerChanged: false, deploymentReady: false,
    checks: [], commands: [] };
  if (ack !== ACK) return { ...report, code: 'REAL_UNIT_CONFIRMATION_REQUIRED' };
  const id = crypto.randomUUID().replace(/-/g, '');
  const name = unit || 'lb-realunit-' + id + '.service';
  const stateDirectory = base || path.join(os.homedir(), '.local/state/localbridge-linux/real-unit-check-' + id);
  const transportDirectory = path.join(stateDirectory, 'transport');
  const roleScript = path.join(stateDirectory, 'notify-role.cjs');
  let attempted = false, created = null, observed = null, cleanup = true;
  const commandKeys = new Set();
  const command = async (exe, args, options = {}) => {
    const key = exe + ' ' + args.join(' ');
    if (!commandKeys.has(key)) { commandKeys.add(key); report.commands.push({ exe, args }); }
    return executeCommand(exe, args, { timeout: 10000, maxBuffer: 16384, encoding: 'utf8', ...options });
  };
  const check = (label, passed, code) => { report.checks.push({ name: label, passed: !!passed }); if (!passed) fail(code); };
  const props = async () => {
    let stdout;
    try { ({ stdout } = await command('systemctl', ['--user', 'show', name, ...SHOW_PROPERTIES.flatMap(p => ['-p', p])])); }
    catch (error) {
      if (typeof error?.stdout !== 'string') fail('REAL_UNIT_STATE_UNAVAILABLE');
      stdout = error.stdout;
    }
    const state = Object.fromEntries(stdout.trim().split('\n').filter(x => x.includes('=')).map(x => {
      const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)];
    }));
    if (state.LoadState === 'not-found') return null;
    if (typeof state.ActiveState !== 'string' || !/^\d+$/.test(state.MainPID || '')) fail('REAL_UNIT_STATE_UNAVAILABLE');
    return state;
  };
  const inactive = state => state === null || (['inactive', 'failed'].includes(state.ActiveState) && state.MainPID === '0');
  const wait = async predicate => {
    const end = Date.now() + waitMs;
    while (Date.now() < end) { if (await predicate()) return true; await delay(200); }
    return false;
  };
  const inspect = async (options) => (inspectCgroup || defaultInspectCgroup)({ ...options, unit: name });
  const stopOwned = async () => {
    const current = await props();
    if (inactive(current)) return { stopped: false, reason: 'already-inactive' };
    const owner = created || observed;
    if (!owner || owner.InvocationID !== current.InvocationID || owner.MainPID !== current.MainPID) fail('REAL_UNIT_OWNER_CHANGED');
    await command('systemctl', ['--user', '--no-block', 'stop', name]);
    return { stopped: true };
  };
  try {
    if (!/^lb-realunit-[a-z0-9-]{1,80}\.service$/.test(name)) fail('REAL_UNIT_NAME_INVALID');
    if (process.platform !== 'linux') fail('REAL_UNIT_PLATFORM_UNSUPPORTED');
    await fs.mkdir(path.dirname(stateDirectory), { recursive: true, mode: 0o700 });
    await fs.mkdir(stateDirectory, { mode: 0o700 });
    await fs.mkdir(transportDirectory, { mode: 0o700 });
    await fs.writeFile(roleScript, roleSource(), { flag: 'wx', mode: 0o600 });
    const prepare = prepareTransport || (async () => {
      await buildReadyTransport({ directory: transportDirectory });
      return verifyReadyTransportArtifacts(transportDirectory);
    });
    report.artifacts = await prepare({ directory: transportDirectory });
    const prior = await props();
    if (!inactive(prior)) fail('REAL_UNIT_ALREADY_ACTIVE');
    attempted = true;
    await command('systemd-run', [...unitProperties({ unit: name }), process.execPath, roleScript, stateDirectory, transportDirectory]);
    let state = null;
    const accepted = await wait(async () => {
      state = await props();
      if (state && !observed) observed = state;
      return state && state.ActiveState === 'active' && state.SubState === 'running' &&
        /^[a-f0-9]{32}$/.test(state.InvocationID || '') && Number(state.MainPID) > 0;
    });
    if (!accepted) fail('REAL_UNIT_READY_NOT_ACCEPTED');
    created = state;
    report.unit = name; report.transient = true;
    report.invocationId = state.InvocationID; report.mainPid = Number(state.MainPID);
    report.controlGroup = state.ControlGroup; report.type = state.Type; report.notifyAccess = state.NotifyAccess;
    report.activeEnterTimestamp = state.ActiveEnterTimestamp || null;
    report.execMainStartTimestamp = state.ExecMainStartTimestamp || null;
    check('manager-accepted-notify', state.Type === 'notify' && state.NotifyAccess === 'main' &&
      state.ActiveState === 'active' && state.SubState === 'running', 'REAL_UNIT_MANAGER_NOTIFY_UNACCEPTED');
    check('invocation-id-bound', /^[a-f0-9]{32}$/.test(state.InvocationID), 'REAL_UNIT_INVOCATION_UNVERIFIED');
    let ready;
    try { ready = JSON.parse(await fs.readFile(path.join(stateDirectory, 'ready.json'), 'utf8')); }
    catch { fail('REAL_UNIT_READY_RECORD_MISSING'); }
    report.ready = { sent: ready.sent === true, bytes: ready.bytes, senderPid: ready.senderPid,
      senderPidMatchesMainPid: ready.senderPid === Number(state.MainPID) && ready.pid === Number(state.MainPID),
      readyObserved: ready.readyObserved, deploymentReady: ready.deploymentReady };
    check('main-pid-sent-fixed-ready-once', ready.sent === true && ready.bytes === 7 &&
      report.ready.senderPidMatchesMainPid && ready.readyObserved === false && ready.deploymentReady === false,
      'REAL_UNIT_READY_SEND_UNVERIFIED');
    const before = await inspect({ mainPid: Number(state.MainPID), controlGroup: state.ControlGroup, afterStop: false });
    report.cgroup = { pidInUnitGroup: before.pidInUnitGroup === true };
    check('main-pid-inside-unit-cgroup', before.pidInUnitGroup === true, 'REAL_UNIT_CGROUP_UNVERIFIED');
    report.success = true; report.code = 'ISOLATED_REAL_UNIT_CHECK_PASSED';
  } catch (error) {
    report.code = /^REAL_UNIT_[A-Z_]+$/.test(error?.message || '') ? error.message : 'REAL_UNIT_ACCEPTANCE_UNAVAILABLE';
    report.failureCode = report.code;
  } finally {
    try {
      if (attempted) {
        report.cleanup = await stopOwned();
        if (!inactive(await props())) cleanup = false;
        const owner = created || observed;
        const after = await inspect({ mainPid: Number(owner?.MainPID || 0), controlGroup: owner?.ControlGroup, afterStop: true });
        report.cleanup.groupEmpty = after.groupEmpty === true;
        if (after.groupEmpty !== true) cleanup = false;
      }
    } catch (error) { cleanup = false; report.cleanupError = error?.message || String(error); }
    report.cleanupVerified = cleanup;
    if (!cleanup) { report.success = false; report.code = 'REAL_UNIT_CLEANUP_UNVERIFIED'; }
    report.productionUnitsChanged = report.commands.some(c => c.args.some(a => PRODUCTION_UNITS.includes(a)) &&
      c.args.some(a => ['start', 'stop', 'restart', 'kill', 'daemon-reload', 'enable', 'disable'].includes(a)));
    report.evidenceDirectory = stateDirectory;
    await fs.writeFile(path.join(stateDirectory, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 }).catch(() => {});
  }
  return report;
}
if (require.main === module) {
  const [mode] = process.argv.slice(2);
  if (!mode || mode === '--plan') {
    console.log(JSON.stringify(planRealUnitCheck(), null, 2));
  } else if (mode === '--run') {
    runRealUnitCheck({ ack: process.env.LOCALBRIDGE_REAL_UNIT_ACK }).then(report => {
      console.log(JSON.stringify(report, null, 2));
      if (!report.success) process.exitCode = 1;
    }).catch(() => { console.error('REAL_UNIT_ACCEPTANCE_FAILED'); process.exitCode = 1; });
  } else { console.error('REAL_UNIT_OPTIONS_REFUSED: use --plan or --run with the environment acknowledgement.'); process.exitCode = 2; }
}
module.exports = { ACK, planRealUnitCheck, runRealUnitCheck, roleSource, unitProperties };
