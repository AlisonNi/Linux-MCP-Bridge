'use strict';
// C3-B stop matrix inside the ALREADY AUTHORIZED isolation boundary: UUID-named
// transient units with --collect, synthetic controller/guard roles, no
// allowStop, no three-role product, no production src. Default is plan-only.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const { buildReadyTransport, verifyReadyTransportArtifacts } = require('../src/ready-transport.cjs');
const { cgroupLocations, cgroupEmpty } = require('./dependency-check.cjs');
const { controllerSource, guardSource, pairProperties } = require('./real-unit-pair-check.cjs');
const execute = promisify(execFile);
const ACK = 'I_AUTHORIZE_ISOLATED_STOP_MATRIX';
const SCENARIOS = Object.freeze(['maintenance', 'normal-stop', 'panic', 'hard-exit', 'expiry']);
const SHOW_PROPERTIES = ['LoadState', 'ActiveState', 'SubState', 'MainPID', 'InvocationID', 'ControlGroup',
  'Type', 'NotifyAccess', 'ExecMainStartTimestamp', 'ActiveEnterTimestamp'];
const PRODUCTION_UNITS = ['localbridge.service', 'localbridge-tailscaled.service'];
// Short labels keep each private Unix socket path under the sun_path limit.
const LABELS = Object.freeze({ maintenance: 'm', 'normal-stop': 'n', panic: 'p', 'hard-exit': 'h', expiry: 'e' });
const fail = code => { throw Object.assign(new Error(code), { code }); };

function matrixProperties(role, unit, scenario) {
  const props = pairProperties(role, unit);
  return scenario === 'expiry' ? props.map(p => p === '--property=RuntimeMaxSec=45' ? '--property=RuntimeMaxSec=8' : p) : props;
}
function planStopMatrix() {
  return Object.freeze({
    evidence: 'real-local-systemd-stop-matrix', confirmationRequired: true,
    acknowledgement: 'LOCALBRIDGE_REAL_UNIT_MATRIX_ACK=' + ACK,
    scope: 'C3-B stop/deadline matrix inside the isolated two-unit boundary. NOT the three-role native product window.',
    scenarios: [
      { name: 'maintenance', action: 'complete one ordered prepare->finish handshake, then stop both under bound owners' },
      { name: 'normal-stop', action: 'stop both immediately after both units are bound, without waiting for the handshake' },
      { name: 'panic', action: 'freeze and stop both as soon as their generations are visible, before READY acceptance' },
      { name: 'hard-exit', action: 'SIGKILL only the bound controller MainPID via systemctl kill, then stop the guard' },
      { name: 'expiry', action: 'RuntimeMaxSec=8 and a 4s role deadline; no proactive stop, verify manager-side retirement' }
    ],
    commands: [
      'systemctl --user show <uuid>-<scenario>-controller.service ' + SHOW_PROPERTIES.map(p => '-p ' + p).join(' '),
      'systemd-run ' + pairProperties('controller', '<uuid>-controller.service').join(' ') + ' <node> <private-controller.cjs> <private-state-dir>',
      'systemd-run ' + pairProperties('guard', '<uuid>-guard.service').join(' ') + ' <node> <private-guard.cjs> <private-state-dir> <private-transport-dir>',
      'systemctl --user kill --signal=SIGKILL --kill-who=main <uuid>-hard-exit-controller.service   # hard-exit only',
      'systemctl --user --no-block stop <unit>   # ONLY after BOTH still-active owners match this generation'
    ],
    isolation: [
      'Each scenario gets its own UUID-named controller/guard transient unit pair with --collect; no unit file, [Install] or linger.',
      'A private 700 matrix root under ~/.local/state/localbridge-linux/ holds per-scenario 700 directories, 600 roles/evidence and one private 600 socket each.',
      'RuntimeMaxSec=45 (expiry: 8), TimeoutStopSec=10, Nice=10, Restart=no, UMask=0077, NoNewPrivileges=yes.',
      'No workspace, MCP listener, tunnel, public route, Tailscale identity or existing service is used.'
    ],
    verification: [
      'Every still-active unit is stopped only while its InvocationID and MainPID match the generation captured at submission.',
      'Each scenario records real InvocationID/MainPID/ControlGroup, the action taken, and an inactive/not-found unit plus empty cgroup (or --collect retirement).',
      'maintenance additionally proves one ordered prepare->finish handshake; expiry proves manager-side retirement without any proactive stop.'
    ],
    failureCleanup: [
      'Two-phase stop: re-read BOTH units and verify every still-active owner before any stop; a changed owner freezes all stops.',
      'Bounded wait for inactive/not-found and for empty unit cgroups; a PID disappearing alone is never sufficient.',
      'Unlink only this run\'s private 600 p.sock inside its own 700 scenario directory; no lab port/socket survives.',
      'Preserve private 600 evidence and mark cleanupVerified=false honestly; no bare-name kill, retry, public exposure or restart.'
    ],
    forbidden: ['three-role product units', 'allowStop=true', 'scripts/lb start|stop|restart|panic', 'daemon-reload',
      'enable/disable', 'linger', 'public/tunnel', 'Git operations'],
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
async function runStopScenario({ scenario, executeCommand = execute, prepareTransport = null, inspectCgroup = null,
  stateDirectory, units, waitMs = 10000 }) {
  const r = { scenario, success: false, code: null, units, checks: [], commands: [] };
  const transportDirectory = path.join(stateDirectory, 'transport');
  const controllerScript = path.join(stateDirectory, 'controller-role.cjs');
  const guardScript = path.join(stateDirectory, 'guard-role.cjs');
  const observed = {}, attempted = new Set();
  let cleanup = true;
  const commandKeys = new Set();
  const command = async (exe, args) => {
    const key = exe + ' ' + args.join(' ');
    if (!commandKeys.has(key)) { commandKeys.add(key); r.commands.push({ exe, args }); }
    return executeCommand(exe, args, { timeout: 10000, maxBuffer: 16384, encoding: 'utf8' });
  };
  const check = (name, passed, code) => { r.checks.push({ name, passed: !!passed }); if (!passed) fail(code); };
  const props = async unit => {
    let stdout;
    try { ({ stdout } = await command('systemctl', ['--user', 'show', unit, ...SHOW_PROPERTIES.flatMap(p => ['-p', p])])); }
    catch (error) {
      if (typeof error?.stdout !== 'string') fail('REAL_MATRIX_STATE_UNAVAILABLE');
      stdout = error.stdout;
    }
    const state = Object.fromEntries(stdout.trim().split('\n').filter(x => x.includes('=')).map(x => {
      const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)];
    }));
    if (state.LoadState === 'not-found') return null;
    if (typeof state.ActiveState !== 'string' || !/^\d+$/.test(state.MainPID || '')) fail('REAL_MATRIX_STATE_UNAVAILABLE');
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
  const capture = async (role, requireActive) => {
    let state = null;
    const ok = await wait(async () => {
      state = await props(units[role]);
      if (!state) return false;
      observed[role] = observed[role] || state;
      return !requireActive || (state.ActiveState === 'active' && state.SubState === 'running' &&
        /^[a-f0-9]{32}$/.test(state.InvocationID || '') && Number(state.MainPID) > 0);
    });
    if (!ok) fail('REAL_MATRIX_' + role.toUpperCase() + '_UNVERIFIED');
    return state;
  };
  try {
    if (!SCENARIOS.includes(scenario)) fail('REAL_MATRIX_SCENARIO_INVALID');
    await fs.mkdir(path.dirname(stateDirectory), { recursive: true, mode: 0o700 });
    await fs.mkdir(stateDirectory, { mode: 0o700 });
    await fs.mkdir(transportDirectory, { mode: 0o700 });
    const deadlineMs = scenario === 'expiry' ? 4000 : 30000;
    const withDeadline = source => source.split('Date.now() + 30000').join('Date.now() + ' + deadlineMs);
    await fs.writeFile(controllerScript, withDeadline(controllerSource()), { flag: 'wx', mode: 0o600 });
    await fs.writeFile(guardScript, withDeadline(guardSource()), { flag: 'wx', mode: 0o600 });
    const prepare = prepareTransport || (async () => {
      await buildReadyTransport({ directory: transportDirectory });
      return verifyReadyTransportArtifacts(transportDirectory);
    });
    r.artifacts = await prepare({ directory: transportDirectory });
    for (const role of ['controller', 'guard']) if (!inactive(await props(units[role]))) fail('REAL_MATRIX_ALREADY_ACTIVE');
    attempted.add(units.controller);
    await command('systemd-run', [...matrixProperties('controller', units.controller, scenario), process.execPath, controllerScript, stateDirectory]);
    const relaxed = scenario === 'panic' || scenario === 'expiry';
    const controllerState = await capture('controller', !relaxed);
    attempted.add(units.guard);
    await command('systemd-run', [...matrixProperties('guard', units.guard, scenario), process.execPath, guardScript, stateDirectory, transportDirectory]);
    const guardState = await capture('guard', !relaxed);
    r.identities = {
      controller: { invocationId: controllerState?.InvocationID, mainPid: Number(controllerState?.MainPID || 0),
        controlGroup: controllerState?.ControlGroup, type: controllerState?.Type },
      guard: { invocationId: guardState?.InvocationID, mainPid: Number(guardState?.MainPID || 0),
        controlGroup: guardState?.ControlGroup, type: guardState?.Type, notifyAccess: guardState?.NotifyAccess }
    };
    // A manager-retired (expiry) unit reports MainPID=0, so only InvocationID
    // is still a meaningful generation discriminator in that scenario.
    check('two-distinct-bound-generations', controllerState?.InvocationID !== guardState?.InvocationID &&
      (scenario === 'expiry' || controllerState?.MainPID !== guardState?.MainPID), 'REAL_MATRIX_IDENTITY_NOT_DISTINCT');
    if (scenario === 'maintenance') {
      let controller = null, guard = null;
      const done = await wait(async () => {
        controller = await readRecord('controller.json'); guard = await readRecord('guard.json');
        return controller && guard && Array.isArray(controller.order) && Array.isArray(guard.handshake) &&
          (controller.order.length >= 2 && guard.handshake.length >= 2 || !!controller.error || !!guard.error);
      });
      if (!done) fail('REAL_MATRIX_RECORD_MISSING');
      check('one-ordered-prepare-then-finish', controller.order.join(',') === 'prepare,finish' &&
        guard.handshake.map(h => h.kind).join(',') === 'prepare,finish' &&
        guard.handshake.every(h => h.executionId === controller.executionId) &&
        !controller.error && !guard.error, 'REAL_MATRIX_HANDSHAKE_UNVERIFIED');
      r.handshake = { executionId: controller.executionId, order: controller.order };
    } else if (scenario === 'normal-stop' || scenario === 'panic') {
      r.handshakeSkipped = true;
      r.immediate = scenario === 'panic';
    } else if (scenario === 'hard-exit') {
      await command('systemctl', ['--user', 'kill', '--signal=SIGKILL', '--kill-who=main', units.controller]);
      const gone = await wait(async () => inactive(await props(units.controller)));
      if (!gone) fail('REAL_MATRIX_HARD_EXIT_UNVERIFIED');
      r.hardExit = { controllerPid: Number(controllerState?.MainPID || 0), verified: true };
    } else if (scenario === 'expiry') {
      const retired = await wait(async () => inactive(await props(units.controller)) && inactive(await props(units.guard)));
      if (!retired) fail('REAL_MATRIX_EXPIRY_UNVERIFIED');
      r.expiry = { roleDeadlineMs: deadlineMs, runtimeMaxSec: 8, retiredByManager: true };
    }
    for (const role of ['controller', 'guard']) {
      if (scenario === 'expiry' || scenario === 'hard-exit' && role === 'controller') continue;
      const state = role === 'controller' ? controllerState : guardState;
      const seen = await inspect({ mainPid: Number(state?.MainPID || 0), controlGroup: state?.ControlGroup, afterStop: false });
      check(role + '-mainpid-in-own-cgroup', seen.pidInUnitGroup === true, 'REAL_MATRIX_CGROUP_UNVERIFIED');
    }
    r.success = true; r.code = 'ISOLATED_STOP_MATRIX_SCENARIO_PASSED';
  } catch (error) {
    r.code = /^REAL_MATRIX_[A-Z_]+$/.test(error?.message || '') ? error.message : 'REAL_MATRIX_SCENARIO_UNAVAILABLE';
    r.failureCode = r.code;
  } finally {
    try {
      if (attempted.size) {
        const current = {};
        for (const role of ['controller', 'guard']) current[role] = await props(units[role]);
        for (const role of ['controller', 'guard']) {
          if (inactive(current[role])) continue;
          const owner = observed[role];
          if (!owner || owner.InvocationID !== current[role].InvocationID || owner.MainPID !== current[role].MainPID) fail('REAL_MATRIX_OWNER_CHANGED');
        }
        const stopped = [];
        for (const role of ['controller', 'guard']) {
          if (inactive(current[role])) continue;
          try { await command('systemctl', ['--user', '--no-block', 'stop', units[role]]); }
          catch (error) {
            // A --collect transient unit can be garbage-collected between the
            // owner check and the stop. "not loaded" then means already retired;
            // anything else stays an unverified cleanup.
            const text = String(error?.stderr || error?.message || '');
            if (!/not loaded|not found/i.test(text)) throw error;
            r.cleanup = r.cleanup || {};
            r.cleanup.alreadyCollected = r.cleanup.alreadyCollected || [];
            r.cleanup.alreadyCollected.push(role);
          }
          stopped.push(role);
        }
        r.cleanup = { ...(r.cleanup || {}), stopped };
        for (const role of ['controller', 'guard']) if (!inactive(await props(units[role]))) cleanup = false;
        r.cleanup.groups = {};
        for (const role of ['controller', 'guard']) {
          const state = observed[role];
          const seen = await inspect({ mainPid: Number(state?.MainPID || 0), controlGroup: state?.ControlGroup, afterStop: true });
          r.cleanup.groups[role] = seen.groupEmpty === true || seen.collected === true;
          if (seen.groupEmpty === false) cleanup = false;
        }
      }
    } catch (error) { cleanup = false; r.cleanupError = error?.message || String(error); }
    // Remove only THIS run's private socket inside its own 700 directory. A
    // lab port/socket must not survive the retired units.
    r.cleanup = r.cleanup || {};
    let socketRemoved = false;
    try { await fs.unlink(path.join(stateDirectory, 'p.sock')); socketRemoved = true; }
    catch (error) { socketRemoved = error?.code === 'ENOENT'; }
    r.cleanup.socketRemoved = socketRemoved;
    if (!socketRemoved) cleanup = false;
    r.cleanupVerified = cleanup;
    if (!cleanup) { r.success = false; r.code = 'REAL_MATRIX_CLEANUP_UNVERIFIED'; }
    r.productionUnitsChanged = r.commands.some(c => c.args.some(a => PRODUCTION_UNITS.includes(a)) &&
      c.args.some(a => ['start', 'stop', 'restart', 'kill', 'daemon-reload', 'enable', 'disable'].includes(a)));
    await fs.writeFile(path.join(stateDirectory, 'scenario-report.json'), JSON.stringify(r, null, 2) + '\n', { flag: 'wx', mode: 0o600 }).catch(() => {});
  }
  return r;
}
async function runStopMatrix({ ack, scenarios = SCENARIOS, executeCommand = execute, prepareTransport = null,
  inspectCgroup = null, base = null, waitMs = 10000 } = {}) {
  const report = { evidence: 'real-local-systemd-stop-matrix', success: false, code: null,
    scenarios: [], productionUnitsChanged: false, publicAccess: false, lingerChanged: false, deploymentReady: false };
  if (ack !== ACK) return { ...report, code: 'REAL_MATRIX_CONFIRMATION_REQUIRED' };
  const id = crypto.randomUUID().replace(/-/g, '');
  const root = base || path.join(os.homedir(), '.local/state/localbridge-linux/real-unit-matrix-' + id);
  report.evidenceDirectory = root;
  try {
    await fs.mkdir(path.dirname(root), { recursive: true, mode: 0o700 });
    await fs.mkdir(root, { mode: 0o700 });
    for (const scenario of scenarios) {
      const suffix = id + '-' + scenario;
      const result = await runStopScenario({ scenario, executeCommand, prepareTransport, inspectCgroup, waitMs,
        stateDirectory: path.join(root, LABELS[scenario]),
        units: { controller: 'lb-realpair-' + suffix + '-controller.service', guard: 'lb-realpair-' + suffix + '-guard.service' } });
      report.scenarios.push(result);
      if (!result.success) fail('REAL_MATRIX_SCENARIO_FAILED');
    }
    report.success = true; report.code = 'ISOLATED_STOP_MATRIX_PASSED';
  } catch (error) {
    report.code = /^REAL_MATRIX_[A-Z_]+$/.test(error?.message || '') ? error.message : 'REAL_MATRIX_UNAVAILABLE';
  }
  report.productionUnitsChanged = report.scenarios.some(s => s.productionUnitsChanged === true);
  await fs.writeFile(path.join(root, 'matrix-report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 }).catch(() => {});
  return report;
}
if (require.main === module) {
  const [mode] = process.argv.slice(2);
  if (!mode || mode === '--plan') console.log(JSON.stringify(planStopMatrix(), null, 2));
  else if (mode === '--run') runStopMatrix({ ack: process.env.LOCALBRIDGE_REAL_UNIT_MATRIX_ACK }).then(report => {
    console.log(JSON.stringify(report, null, 2)); if (!report.success) process.exitCode = 1;
  }).catch(() => { console.error('REAL_MATRIX_FAILED'); process.exitCode = 1; });
  else { console.error('REAL_MATRIX_OPTIONS_REFUSED: use --plan or --run with the environment acknowledgement.'); process.exitCode = 2; }
}
module.exports = { ACK, SCENARIOS, planStopMatrix, matrixProperties, runStopScenario, runStopMatrix };
