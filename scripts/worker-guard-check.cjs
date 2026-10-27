'use strict';
// Read-only C3-A preparation. No backend attach, RPC, writes, permit consumption or service actions.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { z } = require('zod');
const { readLifecycleRecords, TARGETS } = require('../src/worker-lifecycle.cjs');
const { processIdentity, MARKER } = require('../src/worker-prototype.cjs');
const { inspectUnit, parseGroups } = require('./worker-deployment-check.cjs');
const execute = promisify(execFile), readDefault = file => fs.readFile(file, 'utf8');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pidKey = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
const inside = (a, b) => a === b || b.startsWith(a + '/');
const uuid = z.string().uuid();
const BUDGET = Object.freeze({ notificationMs: 1000, initialSnapshotsMs: 6000, controllerExitMs: 15000,
  workerStopMs: 15000, finalSnapshotsMs: 6000, receiptVerificationMs: 3000, marginMs: 5000, candidateGuardRuntimeMaxMs: 60000 });
const fail = code => { const e = new Error(code); e.code = code; throw e; };
async function originalProcess(expected, readIdentity) {
  try {
    const current = await readIdentity(expected.pid);
    if (!current || !Number.isSafeInteger(current.pid) || !uuid.safeParse(current.bootId).success ||
        typeof current.startTime !== 'string' || !/^\d+$/.test(current.startTime) || typeof current.state !== 'string' || current.state.length !== 1) return 'unknown';
    if (!same(pidKey(current), expected)) return 'replaced';
    return ['Z', 'X'].includes(current.state) ? 'exited' : 'running';
  } catch (e) { return ['ENOENT', 'ESRCH'].includes(e.code) ? 'exited' : 'unknown'; }
}
function receiptSummary(binding, receipt, processState) {
  const result = { present: receipt !== null, verified: false, provesGroupEmpty: false, code: 'RECEIPT_ABSENT' };
  if (!receipt) return result;
  if (receipt.prototype !== MARKER || receipt.runtimeInstanceId !== binding.workerRuntimeInstanceId ||
      receipt.workspaceId !== binding.workspace.id || receipt.deadline !== binding.deadline ||
      !receipt.processIdentity || !same(pidKey(receipt.processIdentity), binding.worker.processIdentity) || receipt.jobsIdle !== true ||
      !Array.isArray(receipt.jobs) || receipt.jobs.some(j => !j || typeof j.jobId !== 'string' || j.jobId.length > 80 ||
        j.completed !== true || !['exited', 'killed'].includes(j.status))) return { ...result, code: 'RECEIPT_BINDING_OR_TERMINAL_STATE_INVALID' };
  if (!['exited', 'replaced'].includes(processState)) return { ...result, code: 'ORIGINAL_PROCESS_EXIT_UNVERIFIED' };
  const reason = ['bridge_stopped', 'panic', 'expired', 'revoked', 'archive_unavailable', 'startup_failed'].includes(receipt.reason) ? receipt.reason : 'other';
  return { ...result, verified: true, code: 'RECEIPT_AND_ORIGINAL_PROCESS_EXIT_VERIFIED', reason, jobCount: receipt.jobs.length };
}
function relation(observed, expected) {
  if (observed.loadState === 'not-found') return 'unit-absent';
  if (!observed.invocationId) return 'generation-unknown';
  if (observed.invocationId !== expected.invocationId) return 'generation-changed';
  if (observed.processVerified && observed.controlGroup === expected.controlGroup && observed.killMode === 'control-group' &&
      observed.process.managerHierarchy === expected.managerHierarchy && observed.process.pid === expected.processIdentity.pid &&
      observed.process.bootId === expected.processIdentity.bootId && observed.process.startTicks === expected.processIdentity.startTime)
    return 'matched-running-snapshot';
  if (['inactive', 'failed'].includes(observed.activeState) && observed.mainPid === 0) return 'matched-inactive-snapshot';
  return 'transition-or-identity-unverified';
}
function executionPlan({ binding, records, processes, manager, placement, workspaceMatches, receipt, now, bootMs }) {
  const requiredWorkMs = Object.entries(BUDGET).filter(([key]) => key !== 'candidateGuardRuntimeMaxMs').reduce((sum, [, value]) => sum + value, 0);
  const base = { executable: false, deploymentReady: false, serviceActionsPerformed: false, rpcCallsPerformed: false,
    permitConsumed: false, currentAuthorizationChecked: false, groupsVerifiedEmpty: false, automaticReplay: false,
    nameOnlyStopAllowed: false, atomicCompareAndStopAvailable: false, originalDeadline: binding.deadline,
    budget: { ...BUDGET, requiredWorkMs, fitsCandidate: BUDGET.candidateGuardRuntimeMaxMs >= requiredWorkMs },
    placement, blockers: ['EXECUTING_MANAGER_AND_GUARD_NOT_CONNECTED', 'ACTUAL_GROUP_MEMBERSHIP_AND_RETIREMENT_UNVERIFIED',
      'GENERATION_LOCK_OR_TARGETED_STOP_STRATEGY_REQUIRES_REVIEW', 'REAL_UNIT_ACTIONS_REQUIRE_SEPARATE_AUTHORIZATION'] };
  if (placement !== 'disjoint-snapshot') return { ...base, decision: 'REVIEW_REQUIRED', reason: 'SELF_STOP_OR_SELF_GROUP_WAIT_REFUSED' };
  if (!workspaceMatches || Object.values(processes).includes('unknown'))
    return { ...base, decision: 'REVIEW_REQUIRED', reason: 'WORKSPACE_OR_PROCESS_IDENTITY_UNVERIFIED' };
  if (Object.values(manager).some(u => u.stopPolicyVerified !== true))
    return { ...base, decision: 'REVIEW_REQUIRED', reason: 'LAB_STOP_POLICY_UNVERIFIED' };
  if (Object.values(manager).some(u => !['matched-running-snapshot', 'matched-inactive-snapshot'].includes(u.bindingRelation)))
    return { ...base, decision: 'REVIEW_REQUIRED', reason: 'UNIT_GENERATION_UNVERIFIED' };
  if (records.stop || now >= Date.parse(binding.deadline))
    return { ...base, decision: 'STOP_REQUIRED', reason: records.stop ? 'STOP_RECORD_PRESENT' : 'ORIGINAL_DEADLINE_EXPIRED' };
  if (receipt.verified) return { ...base, decision: 'VERIFY_MANAGER_CLEANUP', reason: 'RECEIPT_DOES_NOT_PROVE_GROUP_EMPTY' };
  const permit = records.permit;
  const candidate = permit && same(permit.binding, binding) && uuid.safeParse(permit.nonce).success && !records.consumed &&
    Number.isSafeInteger(permit.issuedAt) && Number.isSafeInteger(permit.expiresAt) && Number.isFinite(permit.bootMs) && permit.bootMs >= 0 &&
    permit.issuedAt <= now && permit.expiresAt > now && permit.expiresAt <= Date.parse(binding.deadline) &&
    permit.expiresAt - permit.issuedAt <= 30000 && bootMs >= permit.bootMs && bootMs - permit.bootMs < 30000 &&
    processes.controller !== 'running' && processes.worker === 'running';
  return { ...base, decision: candidate ? 'LIVE_AUTHORIZATION_REQUIRED' : 'STOP_REQUIRED',
    reason: candidate ? 'PERMIT_IS_ONLY_A_CANDIDATE_NOT_AUTHORIZATION' : 'NO_USABLE_MAINTENANCE_PERMIT' };
}
async function inspectWorkerGuard({ stateDirectory = path.join(os.homedir(), '.local/state/localbridge-linux/worker-lab'),
  command = execute, readText = readDefault, readIdentity = processIdentity, now = Date.now, boot = () => os.uptime() * 1000 } = {}) {
  const report = { reviewOnly: true, snapshotOnly: true, inspectionComplete: false, deploymentReady: false,
    serviceActionsPerformed: false, rpcCallsPerformed: false, permitConsumed: false, automaticReplay: false,
    evidenceKind: command === execute && readText === readDefault && readIdentity === processIdentity ? 'local-readonly' : 'injected-readers' };
  try {
    if (process.platform !== 'linux' || process.getuid() === 0) fail('WORKER_GUARD_NON_ROOT_LINUX_REQUIRED');
    const context = await readLifecycleRecords(stateDirectory), { binding, records } = context;
    const bootId = (await readText('/proc/sys/kernel/random/boot_id')).trim();
    if (!uuid.safeParse(bootId).success || bootId !== binding.worker.processIdentity.bootId) fail('WORKER_GUARD_BOOT_MISMATCH');
    const groups = parseGroups(await readText('/proc/self/cgroup'));
    const overlap = [binding.controller, binding.worker].some(u => u.managerHierarchy === groups.managerHierarchy &&
      (inside(u.controlGroup, groups.managerPath) || inside(groups.managerPath, u.controlGroup)));
    const placement = !groups.managerPath || groups.managerPath === '/' || groups.managerHierarchy !== binding.worker.managerHierarchy ? 'hierarchy-unverified' :
      overlap ? 'overlapping-bound-group' : 'disjoint-snapshot';
    const identities = async () => ({ controller: await originalProcess(binding.controller.processIdentity, readIdentity),
      worker: await originalProcess(binding.worker.processIdentity, readIdentity) });
    const processes = await identities(), manager = {};
    if (Object.values(processes).includes('unknown')) fail('WORKER_GUARD_PROCESS_UNVERIFIED');
    for (const role of ['controller', 'worker']) {
      const observed = await inspectUnit(TARGETS[role], { command, readText, uid: process.getuid(), bootId, queryTimeout: 1500 });
      manager[role] = { unit: TARGETS[role], loadState: observed.loadState, activeState: observed.activeState,
        bindingRelation: relation(observed, binding[role]), processVerified: observed.processVerified,
        stopPolicyVerified: observed.killMode === 'control-group' && observed.restart === 'no' && observed.noNewPrivileges === 'yes' &&
          (role !== 'worker' || ![...observed.knownBindsTo, ...observed.knownPartOf, ...observed.knownRequires].includes(TARGETS.controller)),
        groupEmpty: null, groupEmptyVerified: false };
    }
    let workspaceMatches = false;
    try {
      const st = await fs.lstat(binding.workspace.root);
      workspaceMatches = st.isDirectory() && !st.isSymbolicLink() && await fs.realpath(binding.workspace.root) === binding.workspace.root &&
        String(st.dev) === binding.workspace.dev && String(st.ino) === binding.workspace.ino;
    } catch { /* Never turn a missing/replaced project into another workspace. */ }
    const receipt = receiptSummary(binding, records.receipt, processes.worker);
    const wall = now(), bootMs = boot();
    if (!Number.isSafeInteger(wall) || !Number.isFinite(bootMs) || bootMs < 0) fail('WORKER_GUARD_CLOCK_UNVERIFIED');
    const plan = executionPlan({ binding, records, processes, manager, placement, workspaceMatches, receipt, now: wall, bootMs });
    await context.recheck();
    if (!same(processes, await identities()) || (await readText('/proc/sys/kernel/random/boot_id')).trim() !== bootId)
      fail('WORKER_GUARD_SNAPSHOT_CHANGED');
    return { ...report, inspectionComplete: true, code: 'READONLY_GUARD_REVIEW_COMPLETE_NOT_EXECUTION_APPROVAL',
      workerRuntimeInstanceId: binding.workerRuntimeInstanceId, workspaceId: binding.workspace.id, originalDeadline: binding.deadline,
      processes, workspaceIdentityVerified: workspaceMatches, receipt, manager, plan };
  } catch (e) {
    const codes = ['WORKER_GUARD_STATE_INVALID', 'WORKER_GUARD_BINDING_INVALID', 'WORKER_GUARD_STATE_CHANGED', 'WORKER_GUARD_BOOT_MISMATCH',
      'WORKER_GUARD_CLOCK_UNVERIFIED', 'WORKER_GUARD_SNAPSHOT_CHANGED', 'WORKER_GUARD_PROCESS_UNVERIFIED',
      'WORKER_GUARD_NON_ROOT_LINUX_REQUIRED', 'WORKER_LIFECYCLE_PRIVATE_STATE_INVALID'];
    return { ...report, code: e.code === 'ENOENT' ? 'WORKER_GUARD_STATE_NOT_FOUND' : codes.includes(e.code) ? e.code : 'WORKER_GUARD_SNAPSHOT_UNVERIFIED' };
  }
}
async function main(args = process.argv.slice(2), { inspect = inspectWorkerGuard, print = text => console.log(text), error = text => console.error(text) } = {}) {
  if (args.length === 1 && args[0] === '--help') {
    print('Usage: node scripts/worker-guard-check.cjs [--state-dir /absolute/private/worker-state]\nRead-only fixed lab-unit, private binding and old receipt review. Exit 0 means a complete snapshot, never execution/deployment approval. No config/token reads, backend attach, RPC, permit consumption, service actions or writes.'); return 0;
  }
  if (args.length && !(args.length === 2 && args[0] === '--state-dir' && path.isAbsolute(args[1]) && !args[1].includes('\0'))) {
    error('WORKER_GUARD_OPTIONS_REFUSED: use --help; input values are not echoed.'); return 2;
  }
  const report = await inspect(args.length ? { stateDirectory: args[1] } : {});
  print(JSON.stringify(report)); return report.inspectionComplete ? 0 : 2;
}
if (require.main === module) main().then(code => { process.exitCode = code; }).catch(() => {
  console.error('WORKER_GUARD_SNAPSHOT_UNVERIFIED: no service action performed.'); process.exitCode = 2;
});
module.exports = { inspectWorkerGuard, executionPlan, receiptSummary, main, BUDGET, TARGETS };
