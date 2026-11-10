'use strict';
// C3-B precondition: two isolated REAL transient systemd user units cooperate
// once (Type=exec controller + Type=notify guard), then both are stopped only
// under their bound InvocationID/MainPID. Default is plan-only. This is a
// synthetic two-role lifecycle acceptance, NOT the native product combination:
// no production src, lb/Jobs/MCP entry, persistent unit, tunnel or linger.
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
const ACK = 'I_AUTHORIZE_ISOLATED_PAIR_UNIT_CHECK';
const READY_MODULE = path.join(__dirname, '../src/ready-transport.cjs');
const PRODUCTION_UNITS = ['localbridge.service', 'localbridge-tailscaled.service'];
const SHOW_PROPERTIES = ['LoadState', 'ActiveState', 'SubState', 'MainPID', 'InvocationID', 'ControlGroup',
  'Type', 'NotifyAccess', 'ExecMainStartTimestamp', 'ActiveEnterTimestamp'];
const fail = code => { throw Object.assign(new Error(code), { code }); };

function pairProperties(role, unit) {
  const common = ['--user', '--quiet', '--collect', '--unit=' + unit,
    '--property=KillMode=control-group', '--property=SendSIGKILL=yes', '--property=Restart=no',
    '--property=UMask=0077', '--property=NoNewPrivileges=yes', '--property=Nice=10',
    '--property=RuntimeMaxSec=45', '--property=TimeoutStopSec=10'];
  return role === 'guard'
    ? [...common, '--property=Type=notify', '--property=NotifyAccess=main', '--property=TimeoutStartSec=20']
    : [...common, '--property=Type=exec'];
}
function planRealUnitPairCheck() {
  return Object.freeze({
    evidence: 'real-local-systemd-two-unit-cooperation',
    confirmationRequired: true,
    acknowledgement: 'LOCALBRIDGE_REAL_UNIT_PAIR_ACK=' + ACK,
    scope: 'C3-B precondition only: synthetic controller + guard lifecycle. Not the three-role native product combination.',
    commands: [
      'systemctl --user show <uuid>-controller.service ' + SHOW_PROPERTIES.map(p => '-p ' + p).join(' '),
      'systemd-run ' + pairProperties('controller', '<uuid>-controller.service').join(' ') + ' <node> <private-controller.cjs> <private-state-dir>',
      'systemctl --user show <uuid>-guard.service ' + SHOW_PROPERTIES.map(p => '-p ' + p).join(' '),
      'systemd-run ' + pairProperties('guard', '<uuid>-guard.service').join(' ') + ' <node> <private-guard.cjs> <private-state-dir> <private-transport-dir>',
      'systemctl --user --no-block stop <uuid>-controller.service   # only after BOTH owners still match',
      'systemctl --user --no-block stop <uuid>-guard.service        # only after BOTH owners still match'
    ],
    isolation: [
      'Two UUID-named transient units created with --collect; no unit file, no [Install], no linger.',
      'A private 700 state directory under ~/.local/state/localbridge-linux/ holds only this run\'s two roles, one private 600 Unix socket and evidence.',
      'Both units are synthetic Node roles with RuntimeMaxSec=45, TimeoutStopSec=10, Nice=10 and Restart=no.',
      'No workspace, MCP listener, tunnel, public route, Tailscale identity or existing service is used.'
    ],
    verification: [
      'Each unit: active/running, 32-hex InvocationID, MainPID > 0, distinct and non-nested ControlGroups, start timestamps.',
      'Guard: Type=notify/NotifyAccess=main plus an accepted READY=1 sent once by its own MainPID (senderPid matches).',
      'Controller: Type=exec; a single private prepare -> finish handshake with one executionId, no replay, no reorder and no deadline expiry.',
      'Both MainPIDs lie in their own unit cgroup; after stopping both identified cgroups are empty.'
    ],
    failureCleanup: [
      'Re-read BOTH units first; issue the two --no-block stops only if every still-active unit matches its bound InvocationID and MainPID.',
      'A changed owner of either unit freezes both stops: REAL_PAIR_OWNER_CHANGED, cleanupVerified=false, no bare-name kill or retry.',
      'Preserve private 600 evidence and report an unverified cleanup honestly; never delete business units, configs or identities.'
    ],
    forbidden: ['scripts/lb start|stop|restart|panic', 'daemon-reload', 'enable/disable', 'linger', 'public/tunnel', 'Git operations'],
    productionUnitsChanged: false, publicAccess: false, lingerChanged: false, deploymentReady: false
  });
}
function controllerSource() {
  return `'use strict';
const fs = require('node:fs/promises'), path = require('node:path'), net = require('node:net');
const base = process.argv[2], deadline = Date.now() + 30000;
const record = { version: 1, role: 'controller', pid: process.pid, executionId: null,
  prepareCount: 0, finishCount: 0, order: [], expired: false, error: null };
const target = path.join(base, 'controller.json');
let saves = 0;
const save = async () => { const tmp = target + '.' + (++saves) + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(record) + '\\n', { mode: 0o600 });
  await fs.rename(tmp, target); };
function reply(socket, value) { if (!socket.destroyed) socket.end(JSON.stringify(value) + '\\n'); }
const server = net.createServer(socket => {
  let buffer = '';
  socket.on('data', chunk => {
    buffer += chunk.toString('utf8');
    while (buffer.includes('\\n')) {
      const i = buffer.indexOf('\\n'), line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
      let request;
      try { request = JSON.parse(line); } catch { reply(socket, { ok: false, error: 'BAD_REQUEST' }); continue; }
      if (Date.now() >= deadline) { record.expired = true; record.error = record.error || 'DEADLINE'; void save().catch(() => {}); reply(socket, { ok: false, error: 'DEADLINE' }); continue; }
      if (request.version !== 1 || !['prepare', 'finish'].includes(request.kind) ||
          typeof request.executionId !== 'string' || !/^[a-f0-9-]{36}$/.test(request.executionId)) {
        reply(socket, { ok: false, error: 'BAD_REQUEST' }); continue;
      }
      if (record.executionId && record.executionId !== request.executionId) record.error = record.error || 'EXECUTION_ID_CHANGED';
      record.executionId = request.executionId;
      if (request.kind === 'prepare') {
        if (record.prepareCount > 0 || record.finishCount > 0) record.error = record.error || 'REPLAY_OR_ORDER';
        else { record.prepareCount++; record.order.push('prepare'); }
      } else {
        if (record.finishCount > 0 || record.prepareCount !== 1) record.error = record.error || 'REPLAY_OR_ORDER';
        else { record.finishCount++; record.order.push('finish'); }
      }
      void save().catch(() => {});
      reply(socket, { ok: !record.error, kind: request.kind, error: record.error });
    }
  });
  socket.on('error', () => {});
});
server.on('error', () => {});
server.listen(path.join(base, 'p.sock'), async () => {
  try { await fs.chmod(path.join(base, 'p.sock'), 0o600); await save(); } catch (e) { console.error(String(e && e.message || e)); }
});
setInterval(() => {}, 1000);
`;
}
function guardSource() {
  return `'use strict';
const fs = require('node:fs/promises'), path = require('node:path'), net = require('node:net'), crypto = require('node:crypto');
const { loadReadyTransport } = require(${JSON.stringify(READY_MODULE)});
const [base, transportDirectory] = process.argv.slice(2);
const record = { version: 1, role: 'guard', pid: process.pid, ready: null, handshake: [], expired: false, error: null };
const target = path.join(base, 'guard.json');
let saves = 0;
const save = async () => { const tmp = target + '.' + (++saves) + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(record) + '\\n', { mode: 0o600 });
  await fs.rename(tmp, target); };
const once = (peer, request) => new Promise(resolve => {
  const socket = net.createConnection(peer);
  let buffer = '', done = false;
  const finish = value => { if (done) return; done = true; clearTimeout(timer); socket.destroy(); resolve(value); };
  const timer = setTimeout(() => finish(null), 500);
  socket.on('connect', () => socket.write(JSON.stringify(request) + '\\n'));
  socket.on('data', chunk => { buffer += chunk.toString('utf8');
    if (buffer.includes('\\n')) { try { finish(JSON.parse(buffer.slice(0, buffer.indexOf('\\n')))); } catch { finish(null); } } });
  socket.on('error', () => finish(null));
  socket.on('close', () => finish(null));
});
(async () => {
  try {
    const socketPath = process.env.NOTIFY_SOCKET;
    if (typeof socketPath !== 'string' || !socketPath) throw new Error('NOTIFY_SOCKET_MISSING');
    const transport = await loadReadyTransport({ directory: transportDirectory, socketPath });
    record.ready = await transport.sendReady();
  } catch (e) { record.error = String(e && e.message || e); await save(); process.exit(1); }
  await save();
  const executionId = crypto.randomUUID(), peer = path.join(base, 'p.sock'), deadline = Date.now() + 30000;
  for (const kind of ['prepare', 'finish']) {
    if (Date.now() >= deadline) { record.expired = true; record.error = record.error || 'DEADLINE'; break; }
    let response = null;
    for (let attempt = 0; attempt < 50 && !response; attempt++) {
      response = await once(peer, { version: 1, kind, executionId });
      if (!response) await new Promise(r => setTimeout(r, 100));
    }
    if (!response || response.ok !== true) { record.error = record.error || 'HANDSHAKE_UNVERIFIED'; break; }
    record.handshake.push({ kind, executionId });
    await save();
  }
  await save();
  if (record.error) process.exit(1);
  setInterval(() => {}, 1000);
})().catch(e => { console.error(String(e && e.message || e)); process.exit(1); });
`;
}
async function defaultInspectCgroup({ mainPid, controlGroup, unit, afterStop }) {
  if (typeof controlGroup !== 'string' || !controlGroup.startsWith('/') || !controlGroup.includes(unit)) fail('REAL_PAIR_CGROUP_UNVERIFIED');
  if (afterStop) {
    let empty;
    try { empty = await cgroupEmpty(controlGroup); } catch { fail('REAL_PAIR_CGROUP_UNVERIFIED'); }
    return { groupEmpty: empty === true };
  }
  let lines;
  try { lines = await fs.readFile('/proc/' + mainPid + '/cgroup', 'utf8'); } catch { fail('REAL_PAIR_CGROUP_UNVERIFIED'); }
  try { cgroupLocations(await fs.readFile('/proc/self/mountinfo', 'utf8'), controlGroup); } catch { fail('REAL_PAIR_CGROUP_UNVERIFIED'); }
  return { pidInUnitGroup: lines.split('\n').some(line => line.includes(controlGroup)) };
}
async function runRealUnitPairCheck({ ack, executeCommand = execute, prepareTransport = null, inspectCgroup = null,
  base = null, units = null, waitMs = 10000 } = {}) {
  const report = { evidence: 'real-local-systemd-two-unit-cooperation', success: false, code: null,
    productionUnitsChanged: false, publicAccess: false, lingerChanged: false, deploymentReady: false,
    checks: [], commands: [] };
  if (ack !== ACK) return { ...report, code: 'REAL_PAIR_CONFIRMATION_REQUIRED' };
  const id = crypto.randomUUID().replace(/-/g, '');
  const named = units || { controller: 'lb-realpair-' + id + '-controller.service', guard: 'lb-realpair-' + id + '-guard.service' };
  const stateDirectory = base || path.join(os.homedir(), '.local/state/localbridge-linux/real-unit-pair-' + id);
  const transportDirectory = path.join(stateDirectory, 'transport');
  const controllerScript = path.join(stateDirectory, 'controller-role.cjs');
  const guardScript = path.join(stateDirectory, 'guard-role.cjs');
  const bound = {}, observed = {}, attempted = new Set();
  let cleanup = true;
  const commandKeys = new Set();
  const command = async (exe, args) => {
    const key = exe + ' ' + args.join(' ');
    if (!commandKeys.has(key)) { commandKeys.add(key); report.commands.push({ exe, args }); }
    return executeCommand(exe, args, { timeout: 10000, maxBuffer: 16384, encoding: 'utf8' });
  };
  const check = (label, passed, code) => { report.checks.push({ name: label, passed: !!passed }); if (!passed) fail(code); };
  const props = async unit => {
    let stdout;
    try { ({ stdout } = await command('systemctl', ['--user', 'show', unit, ...SHOW_PROPERTIES.flatMap(p => ['-p', p])])); }
    catch (error) {
      if (typeof error?.stdout !== 'string') fail('REAL_PAIR_STATE_UNAVAILABLE');
      stdout = error.stdout;
    }
    const state = Object.fromEntries(stdout.trim().split('\n').filter(x => x.includes('=')).map(x => {
      const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)];
    }));
    if (state.LoadState === 'not-found') return null;
    if (typeof state.ActiveState !== 'string' || !/^\d+$/.test(state.MainPID || '')) fail('REAL_PAIR_STATE_UNAVAILABLE');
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
    try { return JSON.parse(await fs.readFile(path.join(stateDirectory, name), 'utf8')); }
    catch { return null; }
  };
  try {
    if (!/^lb-realpair-[a-z0-9-]{1,80}-controller\.service$/.test(named.controller) ||
        !/^lb-realpair-[a-z0-9-]{1,80}-guard\.service$/.test(named.guard)) fail('REAL_PAIR_NAME_INVALID');
    if (process.platform !== 'linux') fail('REAL_PAIR_PLATFORM_UNSUPPORTED');
    await fs.mkdir(path.dirname(stateDirectory), { recursive: true, mode: 0o700 });
    await fs.mkdir(stateDirectory, { mode: 0o700 });
    await fs.mkdir(transportDirectory, { mode: 0o700 });
    await fs.writeFile(controllerScript, controllerSource(), { flag: 'wx', mode: 0o600 });
    await fs.writeFile(guardScript, guardSource(), { flag: 'wx', mode: 0o600 });
    const prepare = prepareTransport || (async () => {
      await buildReadyTransport({ directory: transportDirectory });
      return verifyReadyTransportArtifacts(transportDirectory);
    });
    report.artifacts = await prepare({ directory: transportDirectory });
    for (const role of ['controller', 'guard']) if (!inactive(await props(named[role]))) fail('REAL_PAIR_ALREADY_ACTIVE');
    attempted.add(named.controller);
    await command('systemd-run', [...pairProperties('controller', named.controller), process.execPath, controllerScript, stateDirectory]);
    let controllerState = null;
    const controllerUp = await wait(async () => {
      controllerState = await props(named.controller);
      if (controllerState && !observed.controller) observed.controller = controllerState;
      return controllerState && controllerState.ActiveState === 'active' && controllerState.SubState === 'running' &&
        /^[a-f0-9]{32}$/.test(controllerState.InvocationID || '') && Number(controllerState.MainPID) > 0;
    });
    if (!controllerUp) fail('REAL_PAIR_CONTROLLER_START_UNVERIFIED');
    bound.controller = { unit: named.controller, state: controllerState };
    attempted.add(named.guard);
    await command('systemd-run', [...pairProperties('guard', named.guard), process.execPath, guardScript, stateDirectory, transportDirectory]);
    let guardState = null;
    const accepted = await wait(async () => {
      guardState = await props(named.guard);
      if (guardState && !observed.guard) observed.guard = guardState;
      return guardState && guardState.ActiveState === 'active' && guardState.SubState === 'running' &&
        /^[a-f0-9]{32}$/.test(guardState.InvocationID || '') && Number(guardState.MainPID) > 0;
    });
    if (!accepted) fail('REAL_PAIR_READY_NOT_ACCEPTED');
    bound.guard = { unit: named.guard, state: guardState };
    report.units = {
      controller: { unit: named.controller, invocationId: controllerState.InvocationID, mainPid: Number(controllerState.MainPID),
        controlGroup: controllerState.ControlGroup, type: controllerState.Type },
      guard: { unit: named.guard, invocationId: guardState.InvocationID, mainPid: Number(guardState.MainPID),
        controlGroup: guardState.ControlGroup, type: guardState.Type, notifyAccess: guardState.NotifyAccess,
        activeEnterTimestamp: guardState.ActiveEnterTimestamp || null }
    };
    check('two-distinct-bound-invocations', controllerState.InvocationID !== guardState.InvocationID &&
      controllerState.MainPID !== guardState.MainPID && controllerState.ControlGroup !== guardState.ControlGroup,
      'REAL_PAIR_IDENTITY_NOT_DISTINCT');
    check('unit-cgroups-are-not-nested', !controllerState.ControlGroup.startsWith(guardState.ControlGroup + '/') &&
      !guardState.ControlGroup.startsWith(controllerState.ControlGroup + '/'), 'REAL_PAIR_CGROUP_OVERLAP');
    check('guard-notify-accepted-by-manager', guardState.Type === 'notify' && guardState.NotifyAccess === 'main' &&
      guardState.ActiveState === 'active' && guardState.SubState === 'running', 'REAL_PAIR_MANAGER_NOTIFY_UNACCEPTED');
    check('controller-is-exec-role', controllerState.Type === 'exec', 'REAL_PAIR_CONTROLLER_TYPE_UNVERIFIED');
    let controller = null, guard = null;
    const records = await wait(async () => {
      controller = await readRecord('controller.json'); guard = await readRecord('guard.json');
      if (!controller || !guard) return false;
      const bothActions = Array.isArray(controller.order) && Array.isArray(guard.handshake) &&
        controller.order.length >= 2 && guard.handshake.length >= 2;
      return bothActions || !!controller.error || !!guard.error;
    });
    if (!records || !controller || !guard) fail('REAL_PAIR_RECORD_MISSING');
    report.handshake = { controllerOrder: controller.order, guardOrder: guard.handshake.map(h => h.kind),
      executionId: controller.executionId, prepareCount: controller.prepareCount, finishCount: controller.finishCount,
      controllerPid: controller.pid, guardPid: guard.pid, expired: controller.expired || guard.expired,
      error: controller.error || guard.error || null };
    check('guard-sent-fixed-ready-from-own-mainpid', guard.ready?.sent === true && guard.ready.bytes === 7 &&
      guard.ready.senderPid === Number(guardState.MainPID) && guard.pid === Number(guardState.MainPID) &&
      guard.ready.readyObserved === false && guard.ready.deploymentReady === false, 'REAL_PAIR_READY_SEND_UNVERIFIED');
    check('controller-pid-matches-main-pid', controller.pid === Number(controllerState.MainPID), 'REAL_PAIR_CONTROLLER_PID_UNVERIFIED');
    check('one-ordered-prepare-then-finish', controller.order.join(',') === 'prepare,finish' &&
      guard.handshake.map(h => h.kind).join(',') === 'prepare,finish' && controller.prepareCount === 1 &&
      controller.finishCount === 1 && guard.handshake.every(h => h.executionId === controller.executionId) &&
      !controller.error && !guard.error && !controller.expired && !guard.expired, 'REAL_PAIR_HANDSHAKE_UNVERIFIED');
    for (const role of ['controller', 'guard']) {
      const state = role === 'controller' ? controllerState : guardState;
      const seen = await inspect({ mainPid: Number(state.MainPID), controlGroup: state.ControlGroup, unit: named[role], afterStop: false });
      check(role + '-mainpid-inside-own-cgroup', seen.pidInUnitGroup === true, 'REAL_PAIR_CGROUP_UNVERIFIED');
    }
    report.success = true; report.code = 'ISOLATED_REAL_UNIT_PAIR_CHECK_PASSED';
  } catch (error) {
    report.code = /^REAL_PAIR_[A-Z_]+$/.test(error?.message || '') ? error.message : 'REAL_PAIR_ACCEPTANCE_UNAVAILABLE';
    report.failureCode = report.code;
  } finally {
    try {
      if (attempted.size) {
        // Two-phase stop: verify BOTH owners before issuing any stop, so a changed
        // generation freezes the whole cleanup instead of stopping half of it.
        const current = {};
        for (const role of ['controller', 'guard']) current[role] = await props(named[role]);
        for (const role of ['controller', 'guard']) {
          const owner = bound[role]?.state || observed[role];
          const now = current[role];
          if (inactive(now)) continue;
          if (!owner || owner.InvocationID !== now.InvocationID || owner.MainPID !== now.MainPID) fail('REAL_PAIR_OWNER_CHANGED');
        }
        const stopped = [];
        for (const role of ['controller', 'guard']) {
          if (!inactive(current[role])) { await command('systemctl', ['--user', '--no-block', 'stop', named[role]]); stopped.push(role); }
        }
        report.cleanup = { stopped };
        for (const role of ['controller', 'guard']) if (!inactive(await props(named[role]))) cleanup = false;
        report.cleanup.groups = {};
        for (const role of ['controller', 'guard']) {
          const state = bound[role]?.state || observed[role];
          const seen = await inspect({ mainPid: Number(state?.MainPID || 0), controlGroup: state?.ControlGroup,
            unit: named[role], afterStop: true });
          report.cleanup.groups[role] = seen.groupEmpty === true;
          if (seen.groupEmpty !== true) cleanup = false;
        }
      }
    } catch (error) { cleanup = false; report.cleanupError = error?.message || String(error); }
    report.cleanupVerified = cleanup;
    if (!cleanup) { report.success = false; report.code = 'REAL_PAIR_CLEANUP_UNVERIFIED'; }
    report.productionUnitsChanged = report.commands.some(c => c.args.some(a => PRODUCTION_UNITS.includes(a)) &&
      c.args.some(a => ['start', 'stop', 'restart', 'kill', 'daemon-reload', 'enable', 'disable'].includes(a)));
    report.evidenceDirectory = stateDirectory;
    await fs.writeFile(path.join(stateDirectory, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 }).catch(() => {});
  }
  return report;
}
if (require.main === module) {
  const [mode] = process.argv.slice(2);
  if (!mode || mode === '--plan') console.log(JSON.stringify(planRealUnitPairCheck(), null, 2));
  else if (mode === '--run') {
    runRealUnitPairCheck({ ack: process.env.LOCALBRIDGE_REAL_UNIT_PAIR_ACK }).then(report => {
      console.log(JSON.stringify(report, null, 2));
      if (!report.success) process.exitCode = 1;
    }).catch(() => { console.error('REAL_PAIR_ACCEPTANCE_FAILED'); process.exitCode = 1; });
  } else { console.error('REAL_PAIR_OPTIONS_REFUSED: use --plan or --run with the environment acknowledgement.'); process.exitCode = 2; }
}
module.exports = { ACK, planRealUnitPairCheck, controllerSource, guardSource, pairProperties, runRealUnitPairCheck };
