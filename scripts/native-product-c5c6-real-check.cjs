'use strict';
// M-P2-NATIVE-PRODUCT-C5C6-REAL-01. Dedicated isolated REAL-unit runner for:
//   - C5: three independent original owners: death, revocation, original expiry.
//   - C6: createNativeProduct() session.handoff() replaces the MCP child
//         (controller unit stays), verifying old/new MCP runtimeInstanceId differ,
//         Worker runtimeInstanceId & InvocationID stay unchanged, original jobId
//         remains running across handoff before release, permissions / archive
//         lock / common deadline T stay unchanged, job completes with readable
//         archive and zero automatic replay; independent drift refusal cases.
//
// Default is plan-only (--plan). Never touches unit-retained, ActiveState=failed,
// generation-confusion, or admitted=true. allowStop stays false; 45s startup
// budget and 51s startup cleanup window upper bound are reported
// separately from common deadline T.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { processIdentity, loadPrototype, MARKER } = require('../src/worker-prototype.cjs');
const { authorizationFingerprint } = require('../src/worker-guard.cjs');
const { sampleClock } = require('../src/worker-activation.cjs');
const { createNativeProduct } = require('../src/worker-native-product.cjs');
const { createSystemdInstanceDriver } = require('../src/worker-systemd.cjs');
const { buildReadyTransport, verifyReadyTransportArtifacts } = require('../src/ready-transport.cjs');
const { mcpClient } = require('./worker-mcp-check.cjs');
const { mkTempDir } = require('./lb-temp-root.cjs');
const { operationBudget, readPrivate, writePrivate: replacePrivate, hash, key } = require('../src/worker-product-scope.cjs');
const { startOwner } = require('./native-product-c5-owner.cjs');
const { isDeepStrictEqual: same } = require('node:util');
const base = require('./native-startup-adapter-real-unit-check.cjs');
const triple = require('./native-product-triple-real-check.cjs');
const execute = promisify(execFile);

const ACK = 'I_AUTHORIZE_ISOLATED_NATIVE_PRODUCT_C5C6_REAL_CHECK';
const EVIDENCE = 'native-product-c5c6-real-check';
const ROLES = Object.freeze(['worker', 'controller', 'guard']);
const SYSTEMCTL = '/usr/bin/systemctl';
const NATIVE_STARTUP_BUDGET_MS = 45000;
const STARTUP_CLEANUP_WINDOW_MS = 51000;
const hex = () => crypto.randomBytes(16).toString('hex');
const fail = code => { throw Object.assign(new Error(code), { code }); };

function plan() {
  return Object.freeze({
    evidence: EVIDENCE,
    confirmationRequired: true,
    acknowledgement: 'LOCALBRIDGE_NATIVE_PRODUCT_C5C6_REAL_ACK=' + ACK,
    scope: 'Isolated C6 maintenance continuity, independent C5 invalidations and C6 drift refusals. Plan-only by default; real execution requires explicit authorization.',
    coverage: Object.freeze({ maintenanceContinuity: 'implemented', ownerDeath: 'implemented', revocation: 'implemented', postDeadline: 'implemented', driftMatrix: 'implemented' }),
    evidenceRoot: 'managed test temp root; no real execution has been authorized by this plan',
    scenarios: Object.freeze({
      C5: 'One separate original owner per scenario: kill only the owned child, revoke commands, or wait for original T. Verify entry and job closure, original execution/offer unchanged, no permit reconstruction, post-invalidation refusal and no replay. At most three roles live at a time; no new case follows an unverified close.',
      C6: 'MCP child replacement preserves the running original job, Worker identity, permissions/archive lock/T and archive with zero replay. Separate original owners exercise write revocation, deadline mutation and identical archive lock substitution. Scope-changed E2 cleanup remains unverified; independent exit evidence never upgrades that outcome. No controller unit replacement.'
    }),
    excludedOutOfBoundary: Object.freeze([
      'unit-retained',
      'ActiveState=failed',
      'generation-confusion',
      'admitted=true'
    ]),
    timing: Object.freeze({
      nativeStartupBudgetMs: NATIVE_STARTUP_BUDGET_MS,
      startupCleanupWindowUpperBoundMs: STARTUP_CLEANUP_WINDOW_MS
    }),
    actionQuota: 'allowStop stays false; at most one stop action per unit; emergencyCleanup requires original InvocationID, MainPID, ControlGroup, valid common deadline T and <=51s cleanup window',
    productionUnitsChanged: false,
    publicAccess: false,
    lingerChanged: false,
    admitted: false,
    deploymentReady: false,
    c1c4EvidenceClaimed: false
  });
}

async function runCommand(runner, exe, argv) { return runner(exe, argv); }
async function show(runner, unit) {
  const { stdout } = await runCommand(runner, SYSTEMCTL, ['--user', 'show', unit,
    '-p', 'Id', '-p', 'LoadState', '-p', 'ActiveState', '-p', 'SubState',
    '-p', 'MainPID', '-p', 'InvocationID', '-p', 'ControlGroup', '-p', 'Type', '-p', 'NotifyAccess']);
  const out = {};
  for (const line of stdout.split(/\r?\n/)) {
    const i = line.indexOf('=');
    if (i > 0) out[line.slice(0, i)] = line.slice(i + 1);
  }
  return out;
}

async function writePrivate(file, data) {
  await fs.writeFile(file, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
  await fs.chmod(file, 0o600);
}

async function optional(directory, name) {
  try { return await readPrivate(directory, name); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
async function exited(identity) {
  try {
    const current = await processIdentity(identity.pid);
    if (!same(key(current), key(identity))) fail('C5_PROCESS_IDENTITY_CHANGED');
    return ['Z', 'X'].includes(current.state);
  } catch (error) { if (['ENOENT', 'ESRCH'].includes(error.code)) return true; throw error; }
}
async function observeOwnerUnits(ready, command) {
  const registry = await openInstanceRegistry({ directory: ready.directory, context: ready.context, existingOnly: true });
  const observer = createSystemdInstanceDriver({ registry, command, nativeProduct: true, stagedGuardPolicy: true, allowStop: false });
  const observations = {};
  for (const [role, binding] of Object.entries(ready.roles)) {
    const snapshot = await observer.inspect(binding);
    observations[role] = { ...snapshot, closed: snapshot.unit === null && snapshot.groupEmpty === true &&
      snapshot.lastInvocationId === binding.invocationId && snapshot.evidence === 'registered-identity-and-native-absence' };
  }
  return { closed: ROLES.every(role => observations[role]?.closed === true), observations };
}

// Each case creates one original owner and one original E2 execution. A dead
// owner is only observed; no replacement owner, permit or unit stop is created.
async function exerciseOwnerInvalidation({ scenario, ownerFactory, observeUnits, clientFactory = mcpClient }) {
  if (!['owner-death', 'revoked', 'expired'].includes(scenario)) fail('C5_SCENARIO_REFUSED');
  return exerciseInvalidation({ scenario, ownerFactory, observeUnits, clientFactory });
}
const DRIFT_SCENARIOS = ['write-revoked', 'deadline-changed', 'archive-lock-replaced'];
async function exerciseMaintenanceRefusal(options) {
  if (!DRIFT_SCENARIOS.includes(options.scenario)) fail('C6_SCENARIO_REFUSED');
  return exerciseInvalidation(options);
}
async function exerciseInvalidation({ scenario, ownerFactory, observeUnits, clientFactory = mcpClient }) {
  const drift = DRIFT_SCENARIOS.includes(scenario);
  const started = Date.now(), remaining = operationBudget(STARTUP_CLEANUP_WINDOW_MS, started + STARTUP_CLEANUP_WINDOW_MS);
  const report = { scenario, status: 'unverified', commands: [] };
  let owner;
  try {
    owner = await ownerFactory({ scenario, durationMs: ['expired', 'deadline-changed'].includes(scenario) ? 26000 : 45000 }); remaining();
    const ready = owner.ready, { directory, workspace, context } = ready;
    report.evidenceDirectory = directory; report.owner = ready.owner;
    report.units = Object.fromEntries(ROLES.map(role => [role, ready.roles[role].unit]));
    report.commands = ready.commands || [];
    const offer = await readPrivate(directory, 'terminal-offer-v1.json'), product = await readPrivate(directory, 'product-offer-v1.json');
    const launch = await readPrivate(directory, 'launch-owner.json');
    if (product.executionId !== offer.executionId || !same(launch.owner, ready.owner) ||
        ready.state.workerRuntimeInstanceId !== context.workerRuntimeInstanceId || product.deadline !== context.deadline ||
        await optional(directory, 'terminal-claim-v1.json') || await optional(directory, 'terminal-closed-v1.json')) fail('C5_ORIGIN_UNVERIFIED');
    report.executionId = offer.executionId; report.deadline = context.deadline;
    const client = await clientFactory(ready.state.port, workspace.token);
    const call = async (tool, args) => {
      remaining(); const result = await client.call(tool, args); remaining();
      if (result.isError || !result.structuredContent) fail('C5_TOOL_REFUSED'); return result.structuredContent;
    };
    await call('write_file', { path: 'c5_task.sh', expectedVersion: 'new', content: 'printf x >> c5_counter\nwhile [ ! -f c5_release ]; do sleep 0.05; done\n' });
    await call('write_file', { path: 'c5_probe.sh', expectedVersion: 'new', content: 'printf denied > c5_forbidden\n' });
    const job = await call('run_command', { command: 'bash c5_task.sh', timeoutSeconds: 60, waitMs: 500 });
    if (!job.jobId || job.completed !== false || job.sandboxed !== true) fail('C5_JOB_NOT_RUNNING');
    report.jobId = job.jobId;
    for (;;) {
      let counter = '';
      try { counter = await fs.readFile(path.join(workspace.root, 'c5_counter'), 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (counter === 'x') break;
      if (counter) fail('C5_REPLAY_DETECTED'); remaining(); await new Promise(resolve => setTimeout(resolve, 25));
    }
    if (scenario === 'owner-death') { await owner.kill(); report.ownerExitVerified = await exited(ready.owner); }
    else {
      if (['revoked', 'write-revoked', 'deadline-changed'].includes(scenario)) {
        const config = await readPrivate(directory, 'prototype.json');
        if (scenario === 'revoked') config.workspaces[0].commands = false;
        else if (scenario === 'write-revoked') config.workspaces[0].write = false;
        else config.prototype.deadline = new Date(Date.parse(context.deadline) + 60000).toISOString();
        await replacePrivate(directory, 'prototype.json', config);
      } else if (scenario === 'archive-lock-replaced') {
        const archive = path.join(directory, 'jobs'), before = await fs.lstat(path.join(archive, '.lock'));
        await replacePrivate(archive, '.lock', await readPrivate(archive, '.lock'));
        const after = await fs.lstat(path.join(archive, '.lock'));
        report.archiveInodeChanged = before.dev !== after.dev || before.ino !== after.ino;
        if (!report.archiveInodeChanged) fail('C6_LOCK_NOT_REPLACED');
      } else {
        while (Date.now() < Date.parse(context.deadline)) { remaining(); await new Promise(resolve => setTimeout(resolve, 50)); }
        report.postDeadlineObservedAt = new Date().toISOString();
      }
      const result = await owner.request('invalidate', scenario); remaining();
      report.commands = result.commands || report.commands;
      report.terminal = result.terminal; report.diagnostics = result.diagnostics;
      if (result.cleanupError) report.cleanupError = result.cleanupError;
      report.maintenanceFailure = result.maintenanceFailure;
      report.failureStatusConsistent = same(result.maintenanceFailure, result.status?.maintenanceFailure) &&
        same(result.maintenanceFailure, result.terminal?.maintenanceFailure);
      report.maintenanceRefused = result.maintenanceRefused;
      report.terminalCleanupVerified = result.terminal?.phase === 'closed';
      if (!result.maintenanceRefused) fail('C6_MAINTENANCE_NOT_REFUSED');
      if (scenario === 'deadline-changed') {
        // Do not restore the tampered grant or reconstruct a terminal permit.
        // Record the scope refusal, then retire only our own forked owner; the
        // existing role watchdogs handle their original processes independently.
        report.scopeFailurePreserved = result.terminal?.phase === 'unverified' &&
          result.terminal.terminal?.nativeFailureCode === 'WORKER_TERMINAL_SCOPE_CHANGED';
        if (!report.scopeFailurePreserved) fail('C6_SCOPE_REFUSAL_UNVERIFIED');
        await owner.kill(); report.ownerExitVerified = await exited(ready.owner);
      } else if (!report.terminalCleanupVerified) fail('C5_TERMINAL_UNVERIFIED');
    }
    const identities = [...Object.values(ready.roles).map(r => r.processIdentity), ready.state.mcpProcessIdentity];
    while (!(await Promise.all(identities.map(exited))).every(Boolean)) { remaining(); await new Promise(resolve => setTimeout(resolve, 40)); }
    report.processesExited = true;
    report.unitObservation = await observeUnits(ready); remaining();
    if (report.unitObservation.closed !== true) fail('C5_UNITS_UNVERIFIED');
    let refusal = false;
    try { const result = await client.call('run_command', { command: 'bash c5_probe.sh', waitMs: 0 }); refusal = result.isError === true; }
    catch (error) { refusal = ['ECONNREFUSED', 'ECONNRESET', 'EPIPE'].includes(error.code || error.cause?.code); }
    remaining(); if (!refusal) fail('C5_POST_INVALIDATION_NOT_REFUSED');
    report.executionRefusedAt = new Date().toISOString();
    if (scenario === 'expired' && Date.parse(report.executionRefusedAt) < Date.parse(context.deadline)) fail('C5_BEFORE_DEADLINE_PROBE');
    const claim = await optional(directory, 'terminal-claim-v1.json'), closed = await optional(directory, 'terminal-closed-v1.json');
    const originalOnly = hash(await readPrivate(directory, 'terminal-offer-v1.json')) === hash(offer) &&
      hash(await readPrivate(directory, 'product-offer-v1.json')) === hash(product) &&
      hash(await readPrivate(directory, 'launch-owner.json')) === hash(launch);
    const config = await readPrivate(directory, 'prototype.json');
    report.configurationDeadline = config.prototype.deadline;
    report.commonDeadlineUnchanged = context.deadline === product.deadline && context.deadline === launch.context.deadline &&
      (scenario === 'deadline-changed' ? config.prototype.deadline !== context.deadline : context.deadline === config.prototype.deadline);
    let expectedReason = scenario === 'write-revoked' ? 'revoked' : scenario === 'archive-lock-replaced' ? 'stop' : scenario;
    if (scenario === 'expired' && claim) {
      // Native RuntimeMax is conservatively shorter than T by the existing
      // dispatch reserve. Its exit may already have locked the original stop
      // before this after-T probe. Prove the original event; never rename it to
      // expired or imply the Worker had to survive until T.
      const matches = reason => claim.requestHash === hash({ eventId: claim.eventId, executionId: offer.executionId, reason });
      expectedReason = matches('expired') ? 'expired' : matches('stop') ? 'stop' : null;
      report.observedTerminalReason = expectedReason;
      report.originalExpiryTerminationVerified = expectedReason === 'expired' && claim.eventId === offer.expiryEventId;
    }
    report.noNewPermitCreated = originalOnly && (scenario === 'owner-death' ? claim === null && closed === null :
      scenario === 'deadline-changed' ? closed === null && (claim === null || claim.executionId === offer.executionId) :
      expectedReason !== null && claim?.executionId === offer.executionId && closed?.executionId === offer.executionId &&
      closed.verified === true && closed.released === true && closed.requestHash === claim.requestHash &&
      claim.requestHash === hash({ eventId: claim.eventId, executionId: offer.executionId, reason: expectedReason }));
    if (drift) {
      const state = await readPrivate(directory, 'product-state-v1.json');
      report.productState = { phase: state.phase, child: state.child };
      report.noReplacementObserved = state.child === null || state.child?.epoch === ready.state.epoch &&
        state.child?.runtimeInstanceId === ready.state.runtimeInstanceId;
      if (!report.noReplacementObserved) fail('C6_REPLACEMENT_UNVERIFIED');
    }
    const stopped = await readPrivate(directory, 'worker-stopped.json');
    report.originalJobStopped = stopped.runtimeInstanceId === context.workerRuntimeInstanceId &&
      same(key(stopped.processIdentity), key(ready.roles.worker.processIdentity)) && stopped.deadline === context.deadline &&
      stopped.jobsIdle === true && stopped.jobs?.length === 1 && stopped.jobs[0].jobId === job.jobId && stopped.jobs[0].completed === true;
    report.noReplay = await fs.readFile(path.join(workspace.root, 'c5_counter'), 'utf8') === 'x';
    try { await fs.lstat(path.join(workspace.root, 'c5_forbidden')); fail('C5_FORBIDDEN_EXECUTION'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    report.executionRefused = refusal;
    if (!report.commonDeadlineUnchanged || !report.noNewPermitCreated || !report.originalJobStopped || !report.noReplay) fail('C5_EVIDENCE_UNVERIFIED');
    remaining(); report.status = 'verified';
  } catch (error) {
    if (error.ownerEvidence) { report.evidenceDirectory = error.ownerEvidence.directory; report.commands = error.ownerEvidence.commands; report.units = error.ownerEvidence.units; }
    report.error = /^[A-Z0-9_]{1,80}$/.test(error.code || error.message || '') ? error.code || error.message : 'C5_UNVERIFIED';
  }
  finally {
    try { await owner?.dispose(); } catch { report.status = 'unverified'; report.cleanupError = 'C5_OWNER_CLEANUP_UNVERIFIED'; }
    if (owner) report.commands = owner.commands || report.commands;
    try { remaining(); } catch { report.status = 'unverified'; report.error = 'C5_CASE_WINDOW_EXPIRED'; }
    report.elapsedMs = Date.now() - started;
    report.actionTraceComplete = report.status === 'verified';
  }
  return report;
}

async function runMaintenanceRefusals(options) {
  const scenarios = [];
  for (const scenario of DRIFT_SCENARIOS) {
    const result = await exerciseMaintenanceRefusal({ ...options, scenario }); scenarios.push(result);
    if (result.status !== 'verified') break;
  }
  return { status: scenarios.length === DRIFT_SCENARIOS.length && scenarios.every(s => s.status === 'verified') ? 'verified' : 'unverified', scenarios,
    terminalCleanupVerified: scenarios.length === DRIFT_SCENARIOS.length && scenarios.every(s => s.terminalCleanupVerified === true),
    driftFailsClosed: scenarios.length === DRIFT_SCENARIOS.length && scenarios.every(s => s.status === 'verified' && s.maintenanceRefused && s.noReplacementObserved) };
}

async function runOwnerScenarios(options) {
  const scenarios = [];
  for (const scenario of ['owner-death', 'revoked', 'expired']) {
    const result = await exerciseOwnerInvalidation({ ...options, scenario }); scenarios.push(result);
    // Never accumulate a second set of roles after an unverified cleanup.
    if (result.status !== 'verified') break;
  }
  const passed = name => scenarios.find(s => s.scenario === name)?.status === 'verified';
  return { status: scenarios.length === 3 && scenarios.every(s => s.status === 'verified') ? 'verified' : 'unverified', scenarios,
    ownerDeathVerified: passed('owner-death'), revocationVerified: passed('revoked'), postDeadlineRefused: passed('expired'),
    noNewPermitCreated: scenarios.length === 3 && scenarios.every(s => s.noNewPermitCreated === true),
    commonDeadlineUnchanged: scenarios.length === 3 && scenarios.every(s => s.commonDeadlineUnchanged === true) };
}

// One explicit maintenance operation against the original owner session. The
// only command submission is the original gated job; subsequent calls query it.
async function exerciseMaintenance({ session, directory, workspace, deadline, workerRuntimeInstanceId,
  workerIdentity, observeWorker, clientFactory = mcpClient }) {
  const remaining = operationBudget(30000, Date.parse(deadline));
  const call = async (client, tool, args) => {
    remaining(); const result = await client.call(tool, args); remaining();
    if (result.isError || !result.structuredContent) fail('C6_TOOL_REFUSED');
    return result.structuredContent;
  };
  const first = await session.status(), client = await clientFactory(session.port, workspace.token);
  const permissions = value => ({ write: value.write, commands: value.commands, shell: value.shell,
    desktop: value.desktop, deadline: value.accessWindow?.expiresAt });
  const expectedPermissions = { write: true, commands: true, shell: false, desktop: false, deadline };
  const beforePermissions = permissions(await call(client, 'workspace_info'));
  if (!same(beforePermissions, expectedPermissions)) fail('C6_SCOPE_UNVERIFIED');
  const lockBefore = await fs.lstat(path.join(directory, 'jobs/.lock'));
  const ownerBefore = await readPrivate(path.join(directory, 'jobs'), '.lock');
  await call(client, 'write_file', { path: 'c6_task.sh', expectedVersion: 'new',
    content: 'printf x >> c6_counter\nwhile [ ! -f c6_release ]; do sleep 0.05; done\nprintf "C6_DONE\\n"\n' });
  const job = await call(client, 'run_command', { command: 'bash c6_task.sh', timeoutSeconds: 60, waitMs: 500 });
  if (!job.jobId || job.completed !== false || job.sandboxed !== true) fail('C6_JOB_NOT_RUNNING');
  remaining(); const second = await session.handoff(); remaining();
  const receipt = second.maintenanceHandoff;
  if (!receipt || receipt.version !== 1 || receipt.handoffSemantics !== 'owner-child-replace' ||
      receipt.previousMcp?.runtimeInstanceId !== first.runtimeInstanceId || receipt.currentMcp?.runtimeInstanceId !== second.runtimeInstanceId ||
      receipt.workerRuntimeInstanceId !== workerRuntimeInstanceId || receipt.deadline !== deadline ||
      receipt.oldMcpExitVerified !== true || receipt.archiveLockPreserved !== true || receipt.controllerUnitReplaced !== false)
    fail('C6_HANDOFF_RECEIPT_UNVERIFIED');
  const next = await clientFactory(session.port, workspace.token);
  const listed = await call(next, 'list_commands');
  const running = listed.jobs?.find(entry => entry.jobId === job.jobId);
  if (!running || running.completed !== false) fail('C6_ORIGINAL_JOB_NOT_RUNNING');
  await call(next, 'write_file', { path: 'c6_release', expectedVersion: 'new', content: 'go\n' });
  let output;
  do { output = await call(next, 'get_command_output', { jobId: job.jobId, waitMs: Math.min(1000, Math.floor(remaining())), logOffset: 0 }); }
  while (output.completed === false);
  const reconnected = await clientFactory(session.port, workspace.token);
  const archived = await call(reconnected, 'get_command_output', { jobId: job.jobId, waitMs: 0, logOffset: 0 });
  const complete = value => value.jobId === job.jobId && value.completed === true && value.success === true && value.exitCode === 0 &&
    value.sourceRuntimeInstanceId === workerRuntimeInstanceId && value.archiveState === 'complete' && value.archivedLog?.content === 'C6_DONE\n';
  const lockAfter = await fs.lstat(path.join(directory, 'jobs/.lock'));
  const ownerAfter = await readPrivate(path.join(directory, 'jobs'), '.lock');
  const workerAfter = await observeWorker(); remaining();
  return {
    handoffCalled: true, handoffSemantics: 'owner-child-replace', controllerUnitReplaced: false,
    jobId: job.jobId, oldMcpRuntimeInstanceId: first.runtimeInstanceId, newMcpRuntimeInstanceId: second.runtimeInstanceId,
    handoffReceipt: receipt,
    mcpRuntimeChanged: first.runtimeInstanceId !== second.runtimeInstanceId && first.port === second.port,
    workerIdentityPreserved: first.workerRuntimeInstanceId === workerRuntimeInstanceId && second.workerRuntimeInstanceId === workerRuntimeInstanceId && same(workerIdentity, workerAfter),
    jobRunningAcrossHandoff: true,
    permissionsAndDeadlineUnchanged: same(permissions(await call(next, 'workspace_info')), beforePermissions),
    archiveLockPreserved: lockBefore.dev === lockAfter.dev && lockBefore.ino === lockAfter.ino && same(ownerBefore, ownerAfter) &&
      receipt.archiveLock?.id === ownerBefore.id && receipt.archiveLock?.dev === String(lockBefore.dev) && receipt.archiveLock?.ino === String(lockBefore.ino),
    archiveReadableAndNoReplay: complete(output) && complete(archived) && await fs.readFile(path.join(workspace.root, 'c6_counter'), 'utf8') === 'x',
    driftFailsClosed: null, driftEvidence: 'not-tested'
  };
}

async function runCheck({
  ack = null,
  stateRoot = null,
  command = (exe, argv, options = {}) => execute(exe, argv, { ...options, timeout: Math.min(options.timeout || 10000, 10000) }),
  productFactory = createNativeProduct,
  driverFactory = createSystemdInstanceDriver,
  mcpClientFactory = mcpClient,
  prepareTransport = null,
  c5Observer = null,
  c6Observer = null,
  c6DriftObserver = null,
  ownerFactory = ({ durationMs }) => startOwner({ ack: ACK, durationMs }),
  probeExists,
  transientNames,
  now = sampleClock,
  wallNow = Date.now
} = {}) {
  const report = {
    evidence: EVIDENCE,
    at: new Date(wallNow()).toISOString(),
    status: 'ack-required',
    admitted: false,
    deploymentReady: false,
    c1c4EvidenceClaimed: false,
    productionUnitsChanged: false,
    publicAccess: false,
    lingerChanged: false,
    commands: [],
    stages: [],
    c5: null,
    c6: null,
    verification: { preflightPassed: false, maintenanceContinuityVerified: false, terminalClosed: false,
      c5Verified: false, c6Verified: false, actionQuotaOk: false }
  };
  if (ack !== ACK) return Object.freeze(report);
  const actionUnits = () => [...Object.values(report.units || {}).map(u => u.unit),
    ...(report.c5?.scenarios || []).flatMap(s => Object.values(s.units || {})),
    ...(report.c6?.drift?.scenarios || []).flatMap(s => Object.values(s.units || {}))];

  const traced = async (exe, argv, options) => {
    const started = wallNow();
    try {
      const res = await command(exe, argv, options);
      report.commands.push({ exe, argv: [...argv], ok: true, ms: wallNow() - started });
      return res;
    } catch (error) {
      report.commands.push({ exe, argv: [...argv], ok: false, ms: wallNow() - started, code: error.code || null });
      throw error;
    }
  };

  // Persistent evidence for this isolated check still uses the managed scratch
  // root. No Funnel credential fixture is involved; short names fit sun_path.
  const root = stateRoot ? path.join(stateRoot, 'c5c6-' + hex().slice(0, 12)) : await mkTempDir('.lb-ns-');
  const directory = path.join(root, 'r'), transportDirectory = path.join(root, 'tr');
  if (stateRoot) await fs.mkdir(root, { mode: 0o700 });
  // Reuse the existing readonly manager/--collect/collision preflight.
  try {
    report.preflight = await base.preflight({ command: traced, unit: triple.UNIT_PREFIX + 'c5c6.service',
      stateDirectory: directory, unitPrefix: triple.UNIT_PREFIX, ...(probeExists ? { probeExists } : {}), ...(transientNames ? { transientNames } : {}) });
    if (!report.preflight.passed) fail('C5C6_PREFLIGHT_REFUSED');
  } catch (error) {
    report.preflight = { ...report.preflight, passed: false, code: error.code || error.message };
    report.status = 'preflight-refused';
    report.evidenceDirectory = root; await writePrivate(path.join(root, 'report.json'), report);
    return Object.freeze(report);
  }
  report.verification.preflightPassed = true;
  let session = null;

  try {
    await fs.mkdir(directory, { mode: 0o700 });
    await fs.mkdir(transportDirectory, { mode: 0o700 });
    const workspaceRoot = path.join(root, 'ws');
    await fs.mkdir(workspaceRoot, { mode: 0o700 });

    const prepare = prepareTransport || (async () => {
      await buildReadyTransport({ directory: transportDirectory });
      return verifyReadyTransportArtifacts(transportDirectory);
    });
    await prepare({ directory: transportDirectory });

    const deadline = new Date(wallNow() + 180000).toISOString();
    const realRoot = await fs.realpath(workspaceRoot);
    const stat = await fs.lstat(realRoot);
    const self = await processIdentity();
    const declared = {
      id: 'native-product-c5c6-real',
      name: 'native product c5c6 real',
      root: realRoot,
      token: hex() + hex(),
      enabled: true,
      write: true,
      shell: false,
      commands: true
    };
    await writePrivate(path.join(directory, 'prototype.json'), {
      version: 2,
      prototype: { mode: MARKER, deadline },
      workspaces: [declared]
    });
    const config = await loadPrototype(path.join(directory, 'prototype.json'));
    const workerRuntimeInstanceId = crypto.randomUUID();
    const context = {
      bootId: self.bootId,
      workerRuntimeInstanceId,
      workspace: { id: config.workspace.id, root: config.workspace.root, dev: String(stat.dev), ino: String(stat.ino) },
      deadline,
      authorizationHash: authorizationFingerprint(config.workspace, config.deadline)
    };
    const registry = await openInstanceRegistry({ directory, context });
    const driver = driverFactory({
      registry, nativeProduct: true, stagedGuardPolicy: true, allowStop: false,
      startupAbortAdapter: true, command: traced, startupAbortCommand: traced,
      startupAbortQuery: traced, activationClock: now
    });
    report.wiring = { deadline, workerRuntimeInstanceId, allowStop: false, nativeProduct: true };

    const product = productFactory({ registry, driver, command: traced, transportDirectory, startupAbort: true, registrationPublicationCoordination: true });
    session = await product.start();

    const entries = (await registry.inspect()).entries.filter(e => ROLES.includes(e.role));
    report.units = entries.length ? Object.fromEntries(entries.map(e => [e.role, { unit: e.unit, generationId: e.generationId }])) : null;
    const identity = report.identity = {};
    for (const role of ROLES) {
      if (!report.units?.[role]) fail('C5C6_UNIT_MISSING');
      const v = await show(traced, report.units[role].unit);
      identity[role] = {
        invocationId: v.InvocationID || '',
        mainPid: Number(v.MainPID) || 0,
        controlGroup: v.ControlGroup || ''
      };
    }

    // C6 positive maintenance continuity uses the actual owner API and MCP.
    if (typeof c6Observer === 'function') {
      report.c6 = await c6Observer({ session, deadline, workerRuntimeInstanceId, identity, units: report.units });
    } else {
      report.c6 = await exerciseMaintenance({ session, directory, workspace: config.workspace, deadline,
        workerRuntimeInstanceId, workerIdentity: identity.worker, clientFactory: mcpClientFactory,
        observeWorker: async () => {
          const v = await show(traced, report.units.worker.unit);
          return { invocationId: v.InvocationID || '', mainPid: Number(v.MainPID) || 0, controlGroup: v.ControlGroup || '' };
        } });
    }

    // Retire the C6 roles before creating any independent C5 owner/roles.
    report.terminal = await session.stop('stop');
    report.c5 = typeof c5Observer === 'function'
      ? await c5Observer({ session, deadline, workerRuntimeInstanceId, identity, units: report.units })
      : report.terminal?.phase === 'closed'
        ? await runOwnerScenarios({ ownerFactory, clientFactory: mcpClientFactory, observeUnits: ready => observeOwnerUnits(ready, traced) })
        : { status: 'not-tested', reason: 'C6_TERMINAL_UNVERIFIED', ownerDeathVerified: false, revocationVerified: false,
            noNewPermitCreated: null, commonDeadlineUnchanged: null, postDeadlineRefused: null };
    for (const scenario of report.c5?.scenarios || []) report.commands.push(...(scenario.commands || []));
    const drift = typeof c6DriftObserver === 'function' ? await c6DriftObserver() :
      report.c5?.status === 'verified' ? await runMaintenanceRefusals({ ownerFactory, clientFactory: mcpClientFactory,
        observeUnits: ready => observeOwnerUnits(ready, traced) }) : { status: 'not-tested', reason: 'C5_CLOSURE_UNVERIFIED' };
    report.c6 = { ...report.c6, drift, driftFailsClosed: drift.driftFailsClosed ?? null, driftEvidence: drift.status };
    for (const scenario of drift.scenarios || []) report.commands.push(...(scenario.commands || []));
    const maintenanceOk = report.c6 && report.c6.handoffCalled === true &&
      report.c6.mcpRuntimeChanged === true && report.c6.workerIdentityPreserved === true &&
      report.c6.jobRunningAcrossHandoff === true && report.c6.permissionsAndDeadlineUnchanged === true &&
      report.c6.archiveLockPreserved === true && report.c6.archiveReadableAndNoReplay === true;
    const c6Ok = maintenanceOk && report.c6.driftFailsClosed === true;
    const c5Ok = report.c5 && report.c5.ownerDeathVerified === true && report.c5.revocationVerified === true &&
      report.c5.noNewPermitCreated === true && report.c5.commonDeadlineUnchanged === true && report.c5.postDeadlineRefused === true;
    const quota = triple.actionQuota(report.commands, actionUnits());
    report.actionQuota = quota;
    report.verification = {
      preflightPassed: true,
      maintenanceContinuityVerified: Boolean(maintenanceOk),
      terminalClosed: report.terminal?.phase === 'closed',
      c5Verified: Boolean(c5Ok),
      c6Verified: Boolean(c6Ok),
      c6TerminalCleanupVerified: drift.terminalCleanupVerified === true,
      actionQuotaOk: quota.forbidden === 0 && quota.overQuota === false && quota.allowStop === false &&
        [...(report.c5?.scenarios || []), ...(drift.scenarios || [])].every(s => s.actionTraceComplete === true)
    };
    report.status = Object.values(report.verification).every(Boolean) ? 'verified' : 'unverified';
  } catch (error) {
    report.error = error.code || error.message;
    report.status = 'unverified';
  } finally {
    // Prefer the original idempotent owner/E2 cleanup. Going straight to unit
    // fallback could race the live owner's watchdog and duplicate a stop.
    if (session && !report.terminal) {
      try { report.terminal = await session.stop('stop'); }
      catch (error) {
        report.cleanupErrors = [{ role: 'owner', code: /^[A-Z0-9_]{1,80}$/.test(error.code || '') ? error.code : 'UNVERIFIED' }];
        report.status = 'unverified';
      }
    }
    const units = report.units || {};
    const deadlineMs = Date.parse(report.wiring?.deadline || '');
    const startedAtMs = Date.parse(report.at);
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
      } catch (error) {
        report.cleanupErrors = (report.cleanupErrors || []).concat({ role, code: /^[A-Z0-9_]{1,80}$/.test(error.code || '') ? error.code : 'UNVERIFIED' });
        report.status = 'unverified';
      }
    }
    report.actionQuota = triple.actionQuota(report.commands, actionUnits());
    if (report.verification) {
      report.verification.terminalClosed = report.terminal?.phase === 'closed';
      report.verification.actionQuotaOk = report.actionQuota.forbidden === 0 && !report.actionQuota.overQuota && report.actionQuota.allowStop === false &&
        [...(report.c5?.scenarios || []), ...(report.c6?.drift?.scenarios || [])].every(s => s.actionTraceComplete === true);
      if (!report.verification.actionQuotaOk || report.emergencyCleanup?.length || report.cleanupErrors?.length) report.status = 'unverified';
    }
    report.remainingScenarios = [
      report.c5?.ownerDeathVerified !== true && 'C5-owner-death',
      report.c5?.revocationVerified !== true && 'C5-revocation',
      report.c5?.postDeadlineRefused !== true && 'C5-post-deadline',
      report.c6?.driftFailsClosed !== true && 'C6-drift-matrix',
      report.c6?.driftFailsClosed === true && report.c6?.drift?.terminalCleanupVerified !== true && 'C6-terminal-scope-cleanup-unverified'
    ].filter(Boolean);
    report.elapsedMs = wallNow() - startedAtMs;
    report.timing = {
      nativeStartupBudgetMs: NATIVE_STARTUP_BUDGET_MS,
      startupCleanupWindowUpperBoundMs: STARTUP_CLEANUP_WINDOW_MS,
      commonDeadlineT: report.wiring?.deadline ?? null,
      elapsedMs: report.elapsedMs
    };
    report.evidenceDirectory = root;
    try { await writePrivate(path.join(root, 'report.json'), report); }
    catch (error) {
      report.status = 'unverified'; report.evidenceWriteError = error.code || 'UNVERIFIED';
    }
    Object.freeze(report);
  }
  return report;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    process.stdout.write('usage: node scripts/native-product-c5c6-real-check.cjs [--plan|--run]\n');
  } else if (args.length === 0 || (args.length === 1 && args[0] === '--plan')) {
    process.stdout.write(JSON.stringify(plan(), null, 2) + '\n');
  } else if (args.length === 1 && args[0] === '--run') {
    runCheck({ ack: process.env.LOCALBRIDGE_NATIVE_PRODUCT_C5C6_REAL_ACK }).then(report => {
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

module.exports = { plan, runCheck, exerciseMaintenance, exerciseOwnerInvalidation, runOwnerScenarios, exerciseMaintenanceRefusal, runMaintenanceRefusals, observeOwnerUnits, ACK, EVIDENCE, ROLES, NATIVE_STARTUP_BUDGET_MS, STARTUP_CLEANUP_WINDOW_MS };
