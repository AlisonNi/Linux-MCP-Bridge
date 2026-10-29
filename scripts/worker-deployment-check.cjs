'use strict';
// Read-only review, not an installer or a maintenance permit. Never read config/token/argv/environment.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const UNITS = Object.freeze({ controller: 'localbridge.service', daemon: 'localbridge-tailscaled.service', worker: 'localbridge-worker-lab.service' });
const LAB_CONTROLLER = 'localbridge-worker-controller-lab.service';
const READ_TARGETS = Object.freeze([...Object.values(UNITS), LAB_CONTROLLER]);
const TEMPLATE = path.resolve(__dirname, '../docs/examples/systemd/localbridge-worker-lab.service.example');
const PROPERTIES = Object.freeze(['Id', 'LoadState', 'ActiveState', 'MainPID', 'InvocationID', 'ControlGroup', 'KillMode', 'Restart',
  'UnitFileState', 'BindsTo', 'PartOf', 'Requires', 'NoNewPrivileges', 'TimeoutStopUSec', 'RuntimeMaxUSec']);
const fail = code => { throw new Error(code); };
const bounded = value => { if (typeof value !== 'string' || Buffer.byteLength(value) > 65536) fail('WORKER_PLAN_INPUT_INVALID'); return value; };
const groupValid = value => typeof value === 'string' && value !== '/' && value.startsWith('/') && value.length <= 4096 &&
  !/[\x00-\x1f\x7f]/.test(value) && path.posix.normalize(value) === value && !value.endsWith('/');
const inside = (parent, child) => parent === child || child.startsWith(parent + '/');
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
function templatePolicy(text) {
  bounded(text);
  const unit = { Unit: {}, Service: {} }; let section;
  for (const row of text.split('\n')) {
    const line = row.trim(); if (!line || line.startsWith('#')) continue;
    if (/^\[.*\]$/.test(line)) {
      section = line.slice(1, -1); if (!Object.hasOwn(unit, section)) fail('WORKER_PLAN_TEMPLATE_INVALID'); continue;
    }
    const i = line.indexOf('=');
    if (!section || i < 1 || Object.hasOwn(unit[section], line.slice(0, i))) fail('WORKER_PLAN_TEMPLATE_INVALID');
    unit[section][line.slice(0, i)] = line.slice(i + 1);
  }
  const expected = { Unit: { Description: 'LocalBridge isolated worker lab (manual, review only)',
    ConditionPathExists: '%h/.local/state/localbridge-linux/worker-lab/prototype.json' }, Service: {
    Type: 'simple', WorkingDirectory: '%h/mcp/LocalBridge-Linux-RK3588',
    ExecStart: '%h/.local/opt/node-v24.21.0-linux-arm64/bin/node %h/mcp/LocalBridge-Linux-RK3588/src/worker-prototype.cjs %h/.local/state/localbridge-linux/worker-lab/prototype.json',
    KillMode: 'control-group', SendSIGKILL: 'yes', TimeoutStopSec: '15', RuntimeMaxSec: '30min', Restart: 'no', UMask: '0077', NoNewPrivileges: 'yes' } };
  for (const name of Object.keys(expected)) {
    if (Object.keys(unit[name]).sort().join(',') !== Object.keys(expected[name]).sort().join(',') ||
        Object.entries(expected[name]).some(([key, value]) => unit[name][key] !== value)) fail('WORKER_PLAN_TEMPLATE_INVALID');
  }
  return { verified: true, sha256: sha(text), installedByCheck: false, productionReady: false };
}
function parseGroups(text) {
  bounded(text); const ids = new Set(); let unified = null, systemd = null, other = false;
  for (const line of text.trim().split('\n')) {
    const match = /^(\d+):([^:]*):(.+)$/.exec(line);
    if (!match || ids.has(match[1]) || (match[3] !== '/' && !groupValid(match[3]))) fail('WORKER_PLAN_CGROUP_INVALID');
    ids.add(match[1]);
    if (match[1] === '0' && match[2] === '') { if (unified !== null) fail('WORKER_PLAN_CGROUP_INVALID'); unified = match[3]; }
    else if (match[2].split(',').includes('name=systemd')) { if (systemd !== null) fail('WORKER_PLAN_CGROUP_INVALID'); systemd = match[3]; }
    else other = true;
  }
  return { mode: unified !== null ? systemd !== null || other ? 'hybrid' : 'v2' : systemd !== null || other ? 'v1' : 'unknown',
    managerHierarchy: systemd !== null ? 'systemd-v1' : unified !== null ? 'unified-v2' : null, managerPath: systemd ?? unified };
}
function parseUnit(text, unit) {
  bounded(text); const values = {};
  for (const line of text.trim().split('\n')) {
    if (!line) continue; const i = line.indexOf('=');
    if (i < 1) fail('WORKER_PLAN_UNIT_UNVERIFIED');
    const key = line.slice(0, i);
    if (Object.hasOwn(values, key)) fail('WORKER_PLAN_UNIT_UNVERIFIED');
    if (PROPERTIES.includes(key)) values[key] = line.slice(i + 1);
  }
  if (PROPERTIES.some(key => !Object.hasOwn(values, key)) || values.Id !== unit ||
      !['loaded', 'not-found', 'masked', 'error', 'bad-setting', 'stub', 'merged'].includes(values.LoadState) ||
      !['active', 'inactive', 'failed', 'activating', 'deactivating', 'reloading', 'maintenance'].includes(values.ActiveState) ||
      !/^\d+$/.test(values.MainPID) || !Number.isSafeInteger(Number(values.MainPID)) || Number(values.MainPID) > 2147483647 ||
      values.InvocationID && !/^[a-f0-9]{32}$/.test(values.InvocationID) ||
      values.ControlGroup && !groupValid(values.ControlGroup)) fail('WORKER_PLAN_UNIT_UNVERIFIED');
  return values;
}
async function queryUnit(unit, command, timeout = 5000) {
  if (!READ_TARGETS.includes(unit) || ![1500, 5000].includes(timeout)) fail('WORKER_PLAN_FIXED_TARGET_REQUIRED');
  const args = ['--user', 'show', unit, ...PROPERTIES.flatMap(name => ['-p', name])];
  let text;
  try { text = (await command('/usr/bin/systemctl', args, { timeout, maxBuffer: 65536, encoding: 'utf8' })).stdout; }
  catch (error) {
    if (error.code !== 1 || typeof error.stdout !== 'string') fail('WORKER_PLAN_UNIT_UNVERIFIED');
    const values = parseUnit(error.stdout, unit);
    if (values.LoadState !== 'not-found') fail('WORKER_PLAN_UNIT_UNVERIFIED');
    return values;
  }
  return parseUnit(text, unit);
}
const knownDependencies = value => READ_TARGETS.filter(unit => value.split(/\s+/).includes(unit));
function unitSummary(unit) {
  const allowed = (value, list) => list.includes(value) ? value : null;
  const duration = value => value === 'infinity' || /^[0-9a-z. ]{1,60}$/.test(value) ? value : null;
  return { id: unit.Id, loadState: unit.LoadState, activeState: unit.ActiveState, mainPid: Number(unit.MainPID),
    invocationId: unit.InvocationID || null, controlGroup: unit.ControlGroup || null,
    killMode: allowed(unit.KillMode, ['control-group', 'mixed', 'process', 'none']),
    restart: allowed(unit.Restart, ['no', 'always', 'on-success', 'on-failure', 'on-abnormal', 'on-watchdog', 'on-abort']),
    unitFileState: allowed(unit.UnitFileState, ['static', 'enabled', 'enabled-runtime', 'disabled', 'masked', 'masked-runtime', 'transient', 'linked', 'linked-runtime', 'indirect', 'generated', 'alias']),
    noNewPrivileges: allowed(unit.NoNewPrivileges, ['yes', 'no']), timeoutStop: duration(unit.TimeoutStopUSec), runtimeMax: duration(unit.RuntimeMaxUSec),
    knownBindsTo: knownDependencies(unit.BindsTo), knownPartOf: knownDependencies(unit.PartOf), knownRequires: knownDependencies(unit.Requires) };
}
function statTicks(text, pid) {
  bounded(text);
  const end = text.lastIndexOf(')'), fields = text.slice(end + 2).trim().split(/\s+/);
  if (!text.startsWith(pid + ' (') || end < 3 || !/^\d+$/.test(fields[19] || '') || ['Z', 'X'].includes(fields[0])) fail('WORKER_PLAN_PROCESS_UNVERIFIED');
  return fields[19];
}
async function inspectUnit(unit, { command, readText, uid, bootId, queryTimeout = 5000 }) {
  const before = await queryUnit(unit, command, queryTimeout), summary = unitSummary(before);
  const base = { ...summary, processVerified: false, code: before.LoadState === 'not-found' ? 'UNIT_NOT_FOUND' : 'UNIT_NOT_RUNNING' };
  if (before.LoadState !== 'loaded' || before.ActiveState !== 'active' || Number(before.MainPID) <= 0) return base;
  if (!before.InvocationID || !before.ControlGroup) return { ...base, code: 'UNIT_IDENTITY_UNVERIFIED' };
  const pid = Number(before.MainPID), file = '/proc/' + pid;
  const first = statTicks(await readText(file + '/stat'), pid);
  const status = bounded(await readText(file + '/status')).match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
  if (!status || status.slice(1).some(value => Number(value) !== uid)) fail('WORKER_PLAN_PROCESS_UNVERIFIED');
  const groups = parseGroups(await readText(file + '/cgroup'));
  if (!groups.managerPath || !inside(before.ControlGroup, groups.managerPath)) fail('WORKER_PLAN_PROCESS_UNVERIFIED');
  const after = await queryUnit(unit, command, queryTimeout);
  if (JSON.stringify(before) !== JSON.stringify(after) || statTicks(await readText(file + '/stat'), pid) !== first)
    fail('WORKER_PLAN_PROCESS_CHANGED');
  return { ...summary, processVerified: true, code: 'PROCESS_SNAPSHOT_VERIFIED', process: { pid, bootId, startTicks: first, managerHierarchy: groups.managerHierarchy } };
}
function separation(controller, worker) {
  if (!controller?.processVerified || !worker?.processVerified) return { verified: false, code: 'RUNNING_UNIT_IDENTITIES_UNVERIFIED' };
  if (!controller.process?.managerHierarchy || controller.process.managerHierarchy !== worker.process?.managerHierarchy) return { verified: false, code: 'CGROUP_HIERARCHY_MISMATCH' };
  if (!groupValid(controller.controlGroup) || !groupValid(worker.controlGroup) || inside(controller.controlGroup, worker.controlGroup) || inside(worker.controlGroup, controller.controlGroup))
    return { verified: false, code: 'CGROUPS_OVERLAP' };
  if (controller.mainPid === worker.mainPid || controller.invocationId === worker.invocationId) return { verified: false, code: 'UNIT_IDENTITIES_OVERLAP' };
  if (controller.killMode !== 'control-group' || worker.killMode !== 'control-group') return { verified: false, code: 'CGROUP_KILL_POLICY_UNVERIFIED' };
  if (worker.knownBindsTo?.includes(UNITS.controller) || worker.knownPartOf?.includes(UNITS.controller) || worker.knownRequires?.includes(UNITS.controller))
    return { verified: false, code: 'WORKER_COUPLED_TO_CONTROLLER_STOP' };
  return { verified: true, code: 'DISJOINT_RUNNING_GROUP_SNAPSHOT_ONLY', survivalTested: false, workerAttachmentVerified: false };
}
async function inspectWorkerDeployment({ command = execute, readText = file => fs.readFile(file, 'utf8'), uid = process.getuid(),
  readTemplate = () => fs.readFile(TEMPLATE, 'utf8') } = {}) {
  const report = { reviewOnly: true, snapshotOnly: true, inspectionComplete: false, deploymentReady: false, serviceActionsPerformed: false,
    observedAt: new Date().toISOString(), units: {},
    // Source/design review, not a live capability probe or a runtime permission.
    runtimePolicy: { reviewOnly: true, reviewedOn: '2026-10-27', deploymentReady: false,
      evidence: 'A20-source-review-and-local-event-readiness-only',
      shortLabWindowMaxMs: 60000, guardEventBudgetMaxMs: 60000,
      normalLeaseBeforeAdmissionAllowed: false, nativeStartImplemented: false,
      decision: 'LOCAL_STAGED_PROTOTYPE_ONLY',
      bootstrapRegistrationPrototypeImplemented: true, stagedGuardPrototypeImplemented: true,
      stagedNativePolicyPrototypeImplemented: true, nativePolicyPlanImplemented: true,
      nativeActivationTimingPrototypeImplemented: true, nativeReadyNotificationImplemented: false,
      nativeWorkerSubmissionPrototypeImplemented: true, nativeWorkerEntryImplemented: true,
      nativeWorkerDiscoveryPrototypeImplemented: true, nativeWorkerReadinessPrototypeImplemented: true,
      nativeControlSubmissionPrototypeImplemented: true, nativeControlStagingEntryImplemented: true,
      nativeControlDiscoveryPrototypeImplemented: true, nativeControlObservationPrototypeImplemented: true,
      nativeControlPinnedBindingPrototypeImplemented: true,
      nativeControlBindingBarrierPrototypeImplemented: true,
      nativeControlPairBindingPrototypeImplemented: true,
      nativeControlRegistrationBarrierPrototypeImplemented: true,
      nativeStartupCompositionPrototypeImplemented: true,
      registeredEventReadinessReviewImplemented: true,
      nativeOwnerEventChannelImplemented: false,
      nativeControlBindingStatus: 'LOCAL_PINNED_READONLY_WITH_BOUNDED_BARRIER',
      stagedPrototypeWindowMaxMs: 1800000, ownerCleanupGraceMaxMs: 70000,
      blockers: ['NATIVE_START_AND_REAL_ACCEPTANCE', 'ACTUAL_SD_NOTIFY_AND_OUTER_OWNER_BUDGET',
        'NEXT_GENERATION_GUARDED_ADMISSION', 'PRODUCTION_ROUTING_AND_ROLLBACK'],
      proposal: 'INDEPENDENT_OWNER_AND_STAGED_GUARD',
      proposalApproved: true, approvalScope: 'LOCAL_PROTOTYPE_AND_REGRESSION_ONLY', runtimeMutationEnabled: false },
    stopPolicy: { reviewOnly: true, evidence: 'systemd-v245-api-and-local-prototype-review',
      realManagerImplemented: false, automaticUnitStopAllowed: false, atomicCompareAndStopAvailable: false,
      fixedNameGenerationRaceResolved: false, cooperativeLeaseIsSecurityBoundary: false,
      decision: 'REVIEW_REQUIRED_BEFORE_REAL_MANAGER',
      candidates: ['PINNED_RPC_WITH_UNVERIFIED_FALLBACK', 'GENERATION_SCOPED_UNITS_REQUIRING_REVIEW'],
      pending: ['INSTANCE_OWNERSHIP_AND_NONPARTICIPANTS', 'REAL_CGROUP_AND_GUARD_RUNTIME_LIMIT', 'STOP_DISPATCH_AND_ROLLBACK'] },
    pending: ['CONTROLLER_STOP_AND_PANIC_ROUTING', 'ONE_USE_BOUNDED_MAINTENANCE_HANDOFF', 'ACTUAL_CGROUP_AND_HARD_EXIT_ACCEPTANCE', 'DEPLOYMENT_AND_ROLLBACK_AUTHORIZATION'] };
  try { report.template = templatePolicy(await readTemplate()); }
  catch { return { ...report, code: 'WORKER_PLAN_TEMPLATE_INVALID' }; }
  try {
    const bootId = bounded(await readText('/proc/sys/kernel/random/boot_id')).trim();
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(bootId)) fail('WORKER_PLAN_HOST_UNVERIFIED');
    const cgroups = parseGroups(await readText('/proc/self/cgroup'));
    const linger = bounded((await command('/usr/bin/loginctl', ['show-user', String(uid), '-p', 'Linger', '--value'],
      { timeout: 5000, maxBuffer: 1024, encoding: 'utf8' })).stdout).trim();
    if (!['yes', 'no'].includes(linger)) fail('WORKER_PLAN_HOST_UNVERIFIED');
    report.host = { uid, bootId, cgroupMode: cgroups.mode, managerHierarchy: cgroups.managerHierarchy, linger };
    for (const [role, unit] of Object.entries(UNITS)) {
      try { report.units[role] = await inspectUnit(unit, { command, readText, uid, bootId }); }
      catch (error) {
        report.units[role] = { id: unit, processVerified: false,
          code: ['WORKER_PLAN_PROCESS_CHANGED', 'WORKER_PLAN_PROCESS_UNVERIFIED'].includes(error.message) ? error.message : 'WORKER_PLAN_UNIT_UNVERIFIED' };
      }
    }
    report.inspectionComplete = Object.values(report.units).every(unit => ['UNIT_NOT_FOUND', 'UNIT_NOT_RUNNING', 'PROCESS_SNAPSHOT_VERIFIED'].includes(unit.code));
    report.groupSeparation = separation(report.units.controller, report.units.worker);
    report.code = report.inspectionComplete ? 'REVIEW_SNAPSHOT_COMPLETE_NOT_DEPLOYMENT_APPROVAL' : 'WORKER_PLAN_SNAPSHOT_UNVERIFIED';
  } catch { report.code = 'WORKER_PLAN_HOST_UNVERIFIED'; }
  return report;
}
async function main(args = process.argv.slice(2), { inspect = inspectWorkerDeployment, print = text => console.log(text), error = text => console.error(text) } = {}) {
  if (args.length === 1 && args[0] === '--help') {
    print('Usage: node scripts/worker-deployment-check.cjs [--check]\nRead-only fixed-unit/cgroup review. Exit 0 means a complete snapshot, never deployment approval. No installation, start/stop, configuration/token/argv reads, network access or public trial.'); return 0;
  }
  if (args.length && !(args.length === 1 && args[0] === '--check')) { error('WORKER_PLAN_OPTIONS_REFUSED: use --help; no input values are echoed.'); return 2; }
  try { const report = await inspect(); print(JSON.stringify(report)); return report.inspectionComplete ? 0 : 2; }
  catch { error('WORKER_PLAN_SNAPSHOT_UNVERIFIED: no service action was performed.'); return 2; }
}
if (require.main === module) main().then(code => { process.exitCode = code; });
module.exports = { inspectWorkerDeployment, inspectUnit, templatePolicy, parseGroups, parseUnit, separation, main, UNITS, PROPERTIES, TEMPLATE };
