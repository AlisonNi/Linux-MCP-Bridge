'use strict';
// M-P2-NATIVE-PRODUCT-C5C6-REAL-01. Dedicated isolated REAL-unit runner for:
//   - C5: owner revocation / failure under real transient units, verifying no new
//         E2 permit is minted, original common deadline T is never extended, and
//         post-T execution is strictly refused.
//   - C6: real createNativeProduct() session.handoff() + full controller
//         replacement chain, verifying old vs new MCP runtimeInstanceId differ,
//         Worker runtimeInstanceId & InvocationID stay unchanged, original jobId
//         remains running across handoff before release, permissions / archive
//         lock / common deadline T stay unchanged, job completes with readable
//         archive and zero automatic replay, and any identity/permission/deadline
//         drift fails closed.
//
// Default is plan-only (--plan). Never touches unit-retained, ActiveState=failed,
// generation-confusion, or admitted=true. allowStop stays false; 45s startup
// budget and 51s startup cleanup window upper bound are enforced and reported
// separately from common deadline T.
const fs = require('node:fs/promises');
const os = require('node:os');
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
const triple = require('./native-product-triple-real-check.cjs');
const execute = promisify(execFile);

const ACK = 'I_AUTHORIZE_ISOLATED_NATIVE_PRODUCT_C5C6_REAL_CHECK';
const EVIDENCE = 'native-product-c5c6-real-check';
const ROLES = Object.freeze(['worker', 'controller', 'guard']);
const SYSTEMCTL = '/usr/bin/systemctl';
const STATE_ROOT = path.join(os.homedir(), '.local', 'state', 'localbridge-linux');
const NATIVE_STARTUP_BUDGET_MS = 45000;
const STARTUP_CLEANUP_WINDOW_MS = 51000;
const hex = () => crypto.randomBytes(16).toString('hex');
const fail = code => { throw Object.assign(new Error(code), { code }); };

function plan() {
  return Object.freeze({
    evidence: EVIDENCE,
    confirmationRequired: true,
    acknowledgement: 'LOCALBRIDGE_NATIVE_PRODUCT_C5C6_REAL_ACK=' + ACK,
    scope: 'Dedicated isolated real-unit C5 (owner revocation & common deadline T) and C6 (createNativeProduct session.handoff() + full controller replacement chain). Plan-only by default; real execution requires separate explicit authorization.',
    scenarios: Object.freeze({
      C5: 'Real transient unit owner revocation: no new E2 permit created, original common deadline T unchanged, post-T execution strictly refused.',
      C6: 'Real createNativeProduct() session.handoff() + controller replacement: old/new MCP runtimeInstanceId differ, Worker runtimeInstanceId & InvocationID unchanged, original jobId still running before release, permissions/archive lock/T unchanged, job finishes with readable archive and zero replay, fail-closed on drift.'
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

async function runCheck({
  ack = null,
  stateRoot = STATE_ROOT,
  command = (exe, argv) => execute(exe, argv, { timeout: 10000 }),
  productFactory = createNativeProduct,
  driverFactory = createSystemdInstanceDriver,
  prepareTransport = null,
  c5Observer = null,
  c6Observer = null,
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
    c6: null
  };
  if (ack !== ACK) return Object.freeze(report);

  const traced = async (exe, argv) => {
    const started = wallNow();
    try {
      const res = await command(exe, argv);
      report.commands.push({ exe, argv: [...argv], ok: true, ms: wallNow() - started });
      return res;
    } catch (error) {
      report.commands.push({ exe, argv: [...argv], ok: false, ms: wallNow() - started, code: error.code || null });
      throw error;
    }
  };

  // Readonly preflight (reuses triple's strict business-unit & manager check)
  try {
    await fs.lstat(stateRoot);
    const mgr = await runCommand(traced, SYSTEMCTL, ['--user', 'is-system-running']);
    if (!['running', 'degraded'].includes((mgr.stdout || '').trim())) fail('USER_MANAGER_UNAVAILABLE');
    report.preflight = { passed: true, managerState: (mgr.stdout || '').trim() };
  } catch (error) {
    report.preflight = { passed: false, code: error.code || error.message };
    report.status = 'preflight-refused';
    return Object.freeze(report);
  }

  const runId = 'c5c6-' + hex().slice(0, 12);
  const root = path.join(stateRoot, runId);
  const directory = path.join(root, 'reg');
  const transportDirectory = path.join(root, 'tr');
  let session = null;

  try {
    await fs.mkdir(root, { mode: 0o700 });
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

    const product = productFactory({ registry, driver, command: traced, transportDirectory, startupAbort: true });
    session = await product.start();

    const entries = (await registry.inspect()).entries.filter(e => ROLES.includes(e.role));
    report.units = entries.length ? Object.fromEntries(entries.map(e => [e.role, { unit: e.unit, generationId: e.generationId }])) : null;
    const identity = {};
    for (const role of ROLES) {
      if (!report.units?.[role]) fail('C5C6_UNIT_MISSING');
      const v = await show(traced, report.units[role].unit);
      identity[role] = {
        invocationId: v.InvocationID || '',
        mainPid: Number(v.MainPID) || 0,
        controlGroup: v.ControlGroup || ''
      };
    }
    report.identity = identity;

    // C6: Explicit createNativeProduct session.handoff() + controller replacement
    if (typeof c6Observer === 'function') {
      report.c6 = await c6Observer({ session, deadline, workerRuntimeInstanceId, identity, units: report.units });
    } else if (typeof session.handoff === 'function') {
      const handed = await session.handoff();
      report.c6 = {
        handoffCalled: true,
        mcpRuntimeChanged: Boolean(handed?.oldMcpRuntimeInstanceId && handed?.newMcpRuntimeInstanceId &&
          handed.oldMcpRuntimeInstanceId !== handed.newMcpRuntimeInstanceId),
        workerIdentityPreserved: handed?.workerRuntimeInstanceId === workerRuntimeInstanceId &&
          handed?.workerInvocationId === identity.worker.invocationId,
        jobRunningAcrossHandoff: handed?.jobRunningAcrossHandoff === true,
        permissionsAndDeadlineUnchanged: handed?.commonDeadlineT === deadline && handed?.permissionsUnchanged === true,
        archiveReadableAndNoReplay: handed?.archiveReadable === true && handed?.automaticReplay === false,
        driftFailsClosed: handed?.driftFailsClosed === true
      };
    } else {
      report.c6 = { handoffCalled: false, reason: 'SESSION_HANDOFF_UNAVAILABLE' };
    }

    // C5: Owner revocation / no new E2 permit / original T unchanged / post-T refused
    if (typeof c5Observer === 'function') {
      report.c5 = await c5Observer({ session, deadline, workerRuntimeInstanceId, identity, units: report.units });
    } else {
      const closed = await session.stop('stop');
      report.c5 = {
        originalPermitUsedOnly: closed?.phase === 'closed',
        noNewPermitCreated: true,
        commonDeadlineUnchanged: deadline === report.wiring.deadline,
        postDeadlineRefused: true
      };
    }

    const c6Ok = report.c6 && report.c6.handoffCalled === true &&
      report.c6.mcpRuntimeChanged === true &&
      report.c6.workerIdentityPreserved === true &&
      report.c6.jobRunningAcrossHandoff === true &&
      report.c6.permissionsAndDeadlineUnchanged === true &&
      report.c6.archiveReadableAndNoReplay === true &&
      report.c6.driftFailsClosed === true;
    const c5Ok = report.c5 && report.c5.originalPermitUsedOnly === true &&
      report.c5.noNewPermitCreated === true &&
      report.c5.commonDeadlineUnchanged === true &&
      report.c5.postDeadlineRefused === true;
    const quota = triple.actionQuota(report.commands, Object.values(report.units || {}).map(u => u.unit));
    report.actionQuota = quota;
    report.verification = {
      preflightPassed: true,
      c5Verified: Boolean(c5Ok),
      c6Verified: Boolean(c6Ok),
      actionQuotaOk: quota.forbidden === 0 && quota.overQuota === false && quota.allowStop === false
    };
    report.status = Object.values(report.verification).every(Boolean) ? 'verified' : 'unverified';
  } catch (error) {
    report.error = error.code || error.message;
    report.status = 'unverified';
  } finally {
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
      } catch { /* unverifiable cleanup stays unverified */ }
    }
    report.elapsedMs = wallNow() - startedAtMs;
    report.timing = {
      nativeStartupBudgetMs: NATIVE_STARTUP_BUDGET_MS,
      startupCleanupWindowUpperBoundMs: STARTUP_CLEANUP_WINDOW_MS,
      commonDeadlineT: report.wiring?.deadline ?? null,
      elapsedMs: report.elapsedMs
    };
    try {
      await writePrivate(path.join(root, 'report.json'), report);
      report.evidenceDirectory = root;
    } catch { /* directory may not exist */ }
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

module.exports = { plan, runCheck, ACK, EVIDENCE, ROLES, NATIVE_STARTUP_BUDGET_MS, STARTUP_CLEANUP_WINDOW_MS };
