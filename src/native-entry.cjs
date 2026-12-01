'use strict';
// P3 local Native entry coordinator. One original owner coordinates the three
// transient Native roles, the single controller-owned MCP child and the saved
// closed outcome. Never switches the default ordinary-Jobs backend, never
// allows public exposure, and never falls back silently to ordinary Jobs.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { z } = require('zod');
const { loadConfig } = require('./config.cjs');
const { MARKER, processIdentity } = require('./worker-prototype.cjs');
const { authorizationFingerprint } = require('./worker-guard.cjs');
const { openInstanceRegistry } = require('./worker-instances.cjs');
const { createNativeProduct } = require('./worker-native-product.cjs');
const { connectOwnerMaintenance, ACK: OWNER_ACK } = require('./worker-owner-maintenance.cjs');
const { listOwnerJobs, readOwnerJob, verifyClosedArchiveScope } = require('./worker-owner-results.cjs');
const { verifyReadyTransportArtifacts } = require('./ready-transport.cjs');
const { probeProductMcp } = require('./worker-product-wire.cjs');

const NATIVE_ENTRY_ACK = 'I_UNDERSTAND_NATIVE_ENTRY_OPT_IN';
const STATUS_FILE = 'native-entry-status.json';
const BOUNDARY = Object.freeze({ admitted: false, deploymentReady: false, automaticReplay: false });
const MIN_DURATION_MS = 10000;
const MAX_DURATION_MS = 1800000;
const DEFAULT_DURATION_MS = 900000;

const fail = (code, extra = {}) => { throw Object.assign(new Error(code), { code, ...extra }); };
const canonicalPath = value => typeof value === 'string' && path.isAbsolute(value) && path.resolve(value) === value &&
  !/[\x00-\x1f\x7f]/.test(value);
const inside = (root, child) => root === child || child.startsWith(root + path.sep);

const uuid = z.string().uuid();
const ownerIdSchema = z.object({ pid: z.number().int().positive(), bootId: uuid, startTime: z.string().regex(/^\d+$/) }).strict();
const statusSchema = z.object({
  version: z.literal(1),
  state: z.enum(['starting', 'ready', 'maintaining', 'stopping', 'closed', 'failed', 'unverified']),
  backend: z.literal('native-worker-mcp-v1'),
  workspaceId: z.string().min(1).max(80),
  generationId: uuid.optional(),
  sessionId: uuid.optional(),
  workerRuntimeInstanceId: uuid,
  mcpRuntimeInstanceId: uuid.optional(),
  epoch: z.number().int().positive().optional(),
  port: z.number().int().min(1).max(65535).optional(),
  deadline: z.string().datetime(),
  owner: ownerIdSchema,
  stateDir: z.string().min(1),
  descriptorPath: z.string().min(1).optional(),
  startedAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  stoppedAt: z.string().datetime().optional(),
  stopReason: z.enum(['stop', 'panic', 'expired', 'revoked', 'startup-failed']).optional(),
  failureCode: z.string().min(1).max(120).optional(),
  ownerOutcome: z.record(z.unknown()).optional(),
  receiptPublished: z.boolean().optional(),
  admitted: z.literal(false),
  deploymentReady: z.literal(false),
  automaticReplay: z.literal(false)
}).strict();

async function ensurePrivateDir(directory, { create = false } = {}) {
  if (!canonicalPath(directory)) fail('NATIVE_ENTRY_PATH_INVALID');
  if (create) await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const st = await fs.lstat(directory);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o7777) !== 0o700 ||
      await fs.realpath(directory) !== directory) fail('NATIVE_ENTRY_PRIVATE_DIR_REQUIRED');
  return st;
}

async function readEntryStatus(entryDir) {
  await ensurePrivateDir(entryDir);
  const file = path.join(entryDir, STATUS_FILE);
  let st;
  try { st = await fs.lstat(file); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  if (!st.isFile() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o7777) !== 0o600 ||
      st.nlink !== 1 || st.size > 65536) fail('NATIVE_ENTRY_STATUS_UNVERIFIED');
  return statusSchema.parse(JSON.parse(await fs.readFile(file, 'utf8')));
}

async function writeEntryStatus(entryDir, value) {
  const parsed = statusSchema.parse({ ...value, ...BOUNDARY });
  const file = path.join(entryDir, STATUS_FILE);
  const temp = path.join(entryDir, '.' + STATUS_FILE + '.tmp-' + process.pid + '-' + crypto.randomBytes(4).toString('hex'));
  const handle = await fs.open(temp, 'wx', 0o600);
  try {
    await handle.writeFile(JSON.stringify(parsed, null, 2) + '\n', 'utf8');
    await handle.sync();
  } finally { await handle.close(); }
  await fs.chmod(temp, 0o600);
  await fs.rename(temp, file);
  return parsed;
}

async function defaultProbeHealth(port, timeoutMs = 1500) {
  const res = await fetch('http://127.0.0.1:' + port + '/healthz', { signal: AbortSignal.timeout(timeoutMs) });
  return res.status === 200;
}

async function inspectNativeEntry({ entryDir, probeHealth = defaultProbeHealth } = {}) {
  if (!canonicalPath(entryDir)) fail('NATIVE_ENTRY_PATH_INVALID');
  try { await ensurePrivateDir(entryDir); }
  catch (e) { if (e.code === 'ENOENT') return { state: 'none', ...BOUNDARY }; throw e; }
  const saved = await readEntryStatus(entryDir);
  if (!saved) return { state: 'none', ...BOUNDARY };
  if (!saved.descriptorPath) {
    return {
      state: saved.state === 'starting' ? 'unverified' : saved.state,
      saved, archiveRecoveryAvailable: false, ...BOUNDARY
    };
  }
  const deadline = process.hrtime.bigint() + 2000n * 1000000n;
  let client, reply;
  try {
    client = await connectOwnerMaintenance(saved.descriptorPath, { deadline });
    reply = await client.request({ action: 'status' }, { deadline });
  } catch (error) {
    return {
      state: 'unverified', code: 'NATIVE_ENTRY_STATE_UNVERIFIED',
      readDiagnostic: error.readDiagnostic || null, saved, archiveRecoveryAvailable: false, ...BOUNDARY
    };
  }
  if (reply.evidence === 'saved-owner-outcome') {
    const closed = reply.ownerOutcome?.phase === 'closed';
    let archiveRecoveryAvailable = false;
    if (closed) {
      try { await verifyClosedArchiveScope(saved.descriptorPath); archiveRecoveryAvailable = true; }
      catch { archiveRecoveryAvailable = false; }
    }
    return {
      state: closed ? 'closed' : 'unverified',
      workspaceId: saved.workspaceId, generationId: saved.generationId, sessionId: saved.sessionId,
      workerRuntimeInstanceId: saved.workerRuntimeInstanceId, deadline: saved.deadline,
      descriptorPath: saved.descriptorPath, ownerOutcome: reply.ownerOutcome,
      archiveRecoveryAvailable, saved, ...BOUNDARY
    };
  }
  if (!same(reply.binding.owner, saved.owner) || reply.binding.workerRuntimeInstanceId !== saved.workerRuntimeInstanceId) {
    return { state: 'unverified', code: 'NATIVE_ENTRY_BINDING_MISMATCH', saved, archiveRecoveryAvailable: false, ...BOUNDARY };
  }
  if (reply.status === 'busy') {
    return { state: 'maintaining', operationId: reply.operationId, workspaceId: saved.workspaceId,
      generationId: saved.generationId, workerRuntimeInstanceId: saved.workerRuntimeInstanceId,
      port: saved.port, deadline: saved.deadline, descriptorPath: saved.descriptorPath,
      archiveRecoveryAvailable: false, saved, ...BOUNDARY };
  }
  if (reply.status === 'pending') {
    return { state: 'stopping', operationId: reply.operationId, workspaceId: saved.workspaceId,
      generationId: saved.generationId, workerRuntimeInstanceId: saved.workerRuntimeInstanceId,
      port: saved.port, deadline: saved.deadline, descriptorPath: saved.descriptorPath,
      archiveRecoveryAvailable: false, saved, ...BOUNDARY };
  }
  if (reply.status === 'complete' && reply.result?.phase === 'open') {
    const port = reply.result.port;
    let healthy = false;
    try { healthy = await probeHealth(port); } catch { healthy = false; }
    if (!healthy) {
      return {
        state: 'unverified', code: 'NATIVE_ENTRY_HEALTH_UNVERIFIED', health: 'unavailable',
        workspaceId: saved.workspaceId, generationId: saved.generationId,
        workerRuntimeInstanceId: saved.workerRuntimeInstanceId,
        mcpRuntimeInstanceId: reply.result.runtimeInstanceId, epoch: reply.result.epoch,
        port, deadline: saved.deadline, descriptorPath: saved.descriptorPath,
        archiveRecoveryAvailable: false, saved, ...BOUNDARY
      };
    }
    return {
      state: 'ready', health: 'ok', workspaceId: saved.workspaceId, generationId: saved.generationId,
      sessionId: saved.sessionId, workerRuntimeInstanceId: saved.workerRuntimeInstanceId,
      mcpRuntimeInstanceId: reply.result.runtimeInstanceId, epoch: reply.result.epoch,
      port, deadline: saved.deadline, descriptorPath: saved.descriptorPath,
      archiveRecoveryAvailable: false, saved, ...BOUNDARY
    };
  }
  return { state: 'unverified', code: 'NATIVE_ENTRY_STATE_UNVERIFIED', saved, archiveRecoveryAvailable: false, ...BOUNDARY };
}

async function pollOperation(client, operationId, initial, waitMs) {
  let result = initial;
  const deadline = waitMs > 0 ? process.hrtime.bigint() + BigInt(waitMs) * 1000000n : undefined;
  while (deadline !== undefined && ['pending', 'unknown'].includes(result.status)) {
    const left = deadline - process.hrtime.bigint();
    if (left <= 0n) return { ...result, waitTimedOut: true };
    await new Promise(resolve => setTimeout(resolve, Math.min(50, Number((left + 999999n) / 1000000n))));
    try {
      const reply = await client.request({ action: 'result', operationId }, { deadline });
      if (result.status === 'unknown' && reply.status === 'refused' && reply.code === 'OWNER_MAINTENANCE_UNKNOWN_OPERATION') continue;
      result = reply;
    } catch (error) {
      return { status: 'unknown', operationId, code: error.code || 'OWNER_MAINTENANCE_UNVERIFIED',
        actionMayHaveCompleted: true, waitTimedOut: error.code === 'OWNER_MAINTENANCE_WAIT_EXPIRED' };
    }
  }
  return result;
}

async function startNativeEntry({ entryDir, configPath, workspaceId, transportDirectory, durationMs = DEFAULT_DURATION_MS,
  ack, publicMode = false } = {}, { bindManager, publishReady = () => {}, probeHealth = defaultProbeHealth } = {}) {
  if (publicMode) fail('NATIVE_ENTRY_PUBLIC_REFUSED');
  if (ack !== NATIVE_ENTRY_ACK) fail('NATIVE_ENTRY_ACK_REQUIRED');
  if (process.platform !== 'linux' || process.getuid() === 0) fail('NATIVE_ENTRY_NON_ROOT_LINUX_REQUIRED');
  if (!canonicalPath(entryDir) || !canonicalPath(configPath) || !canonicalPath(transportDirectory) ||
      typeof workspaceId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(workspaceId) ||
      !Number.isSafeInteger(durationMs) || durationMs < MIN_DURATION_MS || durationMs > MAX_DURATION_MS)
    fail('NATIVE_ENTRY_INPUT_INVALID');
  if (typeof bindManager !== 'function') fail('NATIVE_ENTRY_MANAGER_REQUIRED');

  await ensurePrivateDir(entryDir, { create: true });
  const existing = await inspectNativeEntry({ entryDir, probeHealth });
  if (!['none', 'closed'].includes(existing.state)) {
    fail('NATIVE_ENTRY_CONFLICT', { existingState: existing.state });
  }

  const workspaces = await loadConfig(configPath);
  const workspace = workspaces.find(w => w.id === workspaceId);
  if (!workspace || !workspace.enabled || !workspace.commands || workspace.shell || workspace.desktop || workspace.publicReadOnly)
    fail('NATIVE_ENTRY_WORKSPACE_REFUSED');
  if (inside(workspace.root, entryDir) || inside(entryDir, workspace.root) ||
      inside(workspace.root, transportDirectory) || inside(entryDir, transportDirectory))
    fail('NATIVE_ENTRY_LOCATION_REFUSED');

  await verifyReadyTransportArtifacts(transportDirectory);
  const rootStat = await fs.stat(workspace.root);
  const self = await processIdentity();
  const owner = { pid: self.pid, bootId: self.bootId, startTime: self.startTime };
  const deadlineMs = Date.now() + durationMs;
  const deadlineIso = new Date(deadlineMs).toISOString();
  const workerRuntimeInstanceId = crypto.randomUUID();
  const stateDir = path.join(entryDir, 'r' + crypto.randomBytes(2).toString('hex'));
  if (Buffer.byteLength(path.join(stateDir, 'native-product-controller.sock')) > 100) fail('NATIVE_ENTRY_PATH_LIMIT');
  await fs.mkdir(stateDir, { mode: 0o700 });
  const prototypeConfig = {
    version: 2,
    prototype: { mode: MARKER, deadline: deadlineIso },
    workspaces: [{
      id: workspace.id, name: workspace.name, root: workspace.root, token: workspace.token,
      enabled: true, write: workspace.write, commands: true, shell: false, desktop: false
    }]
  };
  await fs.writeFile(path.join(stateDir, 'prototype.json'), JSON.stringify(prototypeConfig, null, 2) + '\n', { mode: 0o600 });
  const context = {
    bootId: self.bootId,
    workerRuntimeInstanceId,
    workspace: { id: workspace.id, root: workspace.root, dev: String(rootStat.dev), ino: String(rootStat.ino) },
    deadline: deadlineIso,
    authorizationHash: authorizationFingerprint(workspace, deadlineMs)
  };
  const startedAt = new Date().toISOString();
  let record = await writeEntryStatus(entryDir, {
    version: 1, state: 'starting', backend: 'native-worker-mcp-v1', workspaceId: workspace.id,
    workerRuntimeInstanceId, deadline: deadlineIso, owner, stateDir, startedAt, updatedAt: startedAt
  });

  let interrupted = false;
  const onSignal = () => { interrupted = true; };
  process.on('SIGTERM', onSignal); process.on('SIGINT', onSignal);
  let session;
  try {
    if (interrupted) fail('NATIVE_ENTRY_INTERRUPTED');
    const registry = await openInstanceRegistry({ directory: stateDir, context });
    const bound = await bindManager({ registry, stateDir, context, transportDirectory });
    if (interrupted) fail('NATIVE_ENTRY_INTERRUPTED');
    if (typeof bound?.startSession === 'function') {
      session = await bound.startSession();
    } else {
      if (!bound?.driver || typeof bound.command !== 'function') fail('NATIVE_ENTRY_MANAGER_REQUIRED');
      session = await createNativeProduct({
        registry, driver: bound.driver, command: bound.command, transportDirectory,
        registrationPublicationCoordination: true, localMaintenance: true, localOwnerHost: true
      }).start();
    }
    const descriptorPath = session.maintenance.descriptorPath;
    const workerEntry = (await registry.inspect()).entries.find(e => e.role === 'worker' && e.state === 'bound');
    if (!workerEntry?.generationId) fail('NATIVE_ENTRY_WORKER_UNVERIFIED');
    const client = await connectOwnerMaintenance(descriptorPath, { deadline: process.hrtime.bigint() + 3000n * 1000000n });
    const liveStatus = await client.request({ action: 'status' }, { deadline: process.hrtime.bigint() + 2000n * 1000000n });
    if (liveStatus.status !== 'complete' || liveStatus.result?.phase !== 'open') fail('NATIVE_ENTRY_NOT_OPEN');
    const port = liveStatus.result.port;
    const probed = await probeProductMcp(port, workspace, deadlineIso, workerRuntimeInstanceId, workerEntry.generationId);
    if (probed.runtimeInstanceId !== liveStatus.result.runtimeInstanceId || !await probeHealth(port))
      fail('NATIVE_ENTRY_READY_VERIFY_FAILED');

    record = await writeEntryStatus(entryDir, {
      ...record,
      state: 'ready',
      generationId: workerEntry.generationId,
      sessionId: liveStatus.binding.sessionId,
      mcpRuntimeInstanceId: probed.runtimeInstanceId,
      epoch: liveStatus.result.epoch,
      port,
      descriptorPath,
      updatedAt: new Date().toISOString()
    });

    if (interrupted) {
      await session.stop('stop');
    } else {
      try { await Promise.race([Promise.resolve(publishReady(structuredClone(record))), session.completion]); }
      catch (error) {
        await session.stop('stop').catch(() => {});
        if (error.code === 'WORKER_OWNER_HOST_UNVERIFIED') throw error;
        fail('NATIVE_ENTRY_READY_PUBLISH_FAILED');
      }
    }
    const outcome = await session.completion;
    const closed = outcome.ownerOutcome?.phase === 'closed' && outcome.receiptPublished === true;
    record = await writeEntryStatus(entryDir, {
      ...record,
      state: closed ? 'closed' : 'unverified',
      updatedAt: new Date().toISOString(),
      stoppedAt: new Date().toISOString(),
      stopReason: outcome.ownerOutcome?.reason || 'stop',
      ownerOutcome: outcome.ownerOutcome,
      receiptPublished: outcome.receiptPublished === true
    });
    return record;
  } catch (error) {
    const code = error.code || error.message || 'NATIVE_ENTRY_START_FAILED';
    const outcome = error.outcome;
    await writeEntryStatus(entryDir, {
      ...record,
      state: error.startupCleanup?.verified === false || outcome?.ownerOutcome?.phase === 'unverified' ? 'unverified' : 'failed',
      updatedAt: new Date().toISOString(),
      stoppedAt: new Date().toISOString(),
      stopReason: outcome?.ownerOutcome?.reason || 'startup-failed',
      failureCode: String(code).slice(0, 120),
      ...(outcome?.ownerOutcome ? { ownerOutcome: outcome.ownerOutcome } : {}),
      ...(typeof outcome?.receiptPublished === 'boolean' ? { receiptPublished: outcome.receiptPublished } : {})
    }).catch(() => {});
    throw error;
  } finally {
    process.off('SIGTERM', onSignal); process.off('SIGINT', onSignal);
  }
}

async function stopNativeEntry({ entryDir, reason = 'stop', operationId = crypto.randomUUID(), waitMs = 30000 } = {}) {
  if (!['stop', 'panic'].includes(reason) || !uuid.safeParse(operationId).success ||
      !Number.isInteger(waitMs) || waitMs < 0 || waitMs > 51000) fail('NATIVE_ENTRY_INPUT_INVALID');
  const saved = await readEntryStatus(entryDir);
  if (!saved) return { state: 'none', ...BOUNDARY };
  if (!saved.descriptorPath) return { state: 'unverified', code: 'NATIVE_ENTRY_NO_DESCRIPTOR', ...BOUNDARY };
  const deadline = waitMs > 0 ? process.hrtime.bigint() + BigInt(waitMs) * 1000000n : undefined;
  let client;
  try { client = await connectOwnerMaintenance(saved.descriptorPath, { deadline, waitForReceipt: true }); }
  catch (error) {
    return { state: 'unverified', code: error.code || 'OWNER_MAINTENANCE_UNVERIFIED', operationId, ...BOUNDARY };
  }
  let initial;
  try {
    initial = await client.request({ action: 'stop', operationId, reason, ack: OWNER_ACK }, { deadline });
  } catch (error) {
    initial = { status: 'unknown', operationId, code: error.code || 'OWNER_MAINTENANCE_UNVERIFIED', actionMayHaveCompleted: true };
  }
  const final = await pollOperation(client, operationId, initial, waitMs);
  const closed = final.evidence === 'saved-owner-outcome' && final.ownerOutcome?.phase === 'closed';
  if (final.evidence === 'saved-owner-outcome') {
    await writeEntryStatus(entryDir, {
      ...saved,
      state: closed ? 'closed' : 'unverified',
      updatedAt: new Date().toISOString(),
      stoppedAt: saved.stoppedAt || new Date().toISOString(),
      stopReason: final.ownerOutcome?.reason || reason,
      ownerOutcome: final.ownerOutcome,
      receiptPublished: true
    }).catch(() => {});
  }
  return {
    state: closed ? 'closed' : 'unverified',
    operationId, reason,
    ...(final.code ? { code: final.code } : {}),
    ...(final.ownerOutcome ? { ownerOutcome: final.ownerOutcome } : {}),
    ...(final.waitTimedOut ? { waitTimedOut: true } : {}),
    ...BOUNDARY
  };
}

async function handoffNativeEntry({ entryDir, operationId = crypto.randomUUID(), waitMs = 30000,
  probeHealth = defaultProbeHealth } = {}) {
  if (!uuid.safeParse(operationId).success || !Number.isInteger(waitMs) || waitMs < 0 || waitMs > 51000)
    fail('NATIVE_ENTRY_INPUT_INVALID');
  const saved = await readEntryStatus(entryDir);
  if (!saved || !saved.descriptorPath) fail('NATIVE_ENTRY_NOT_RUNNING');
  const deadline = waitMs > 0 ? process.hrtime.bigint() + BigInt(waitMs) * 1000000n : undefined;
  const client = await connectOwnerMaintenance(saved.descriptorPath, { deadline });
  const current = await client.request({ action: 'status' }, { deadline });
  if (current.evidence === 'saved-owner-outcome' || current.status !== 'complete' || current.result?.phase !== 'open')
    fail('NATIVE_ENTRY_NOT_OPEN');
  const expectedRuntimeInstanceId = current.result.runtimeInstanceId;
  const expectedEpoch = current.result.epoch;
  let initial;
  try {
    initial = await client.request({
      action: 'handoff', operationId, expectedRuntimeInstanceId, expectedEpoch, ack: OWNER_ACK
    }, { deadline });
  } catch (error) {
    initial = { status: 'unknown', operationId, code: error.code || 'OWNER_MAINTENANCE_UNVERIFIED', actionMayHaveCompleted: true };
  }
  const final = await pollOperation(client, operationId, initial, waitMs);
  const ok = final.status === 'complete' && final.result?.phase === 'open' &&
    final.result.runtimeInstanceId !== expectedRuntimeInstanceId &&
    final.result.epoch === expectedEpoch + 1 &&
    final.result.maintenanceHandoff?.archiveLockPreserved === true &&
    final.result.maintenanceHandoff?.oldMcpExitVerified === true &&
    final.result.maintenanceHandoff?.controllerUnitReplaced === false;
  if (!ok || !await probeHealth(final.result.port).catch(() => false)) {
    return {
      state: 'unverified', operationId, code: final.code || 'NATIVE_ENTRY_HANDOFF_UNVERIFIED',
      ...(final.maintenanceFailure ? { maintenanceFailure: final.maintenanceFailure } : {}),
      ...(final.waitTimedOut ? { waitTimedOut: true } : {}),
      ...BOUNDARY
    };
  }
  await writeEntryStatus(entryDir, {
    ...saved,
    state: 'ready',
    mcpRuntimeInstanceId: final.result.runtimeInstanceId,
    epoch: final.result.epoch,
    port: final.result.port,
    updatedAt: new Date().toISOString()
  });
  return {
    state: 'ready', operationId,
    previousMcp: final.result.maintenanceHandoff.previousMcp,
    currentMcp: final.result.maintenanceHandoff.currentMcp,
    port: final.result.port,
    workerRuntimeInstanceId: saved.workerRuntimeInstanceId,
    archiveLockPreserved: true,
    oldMcpExitVerified: true,
    controllerUnitReplaced: false,
    ...BOUNDARY
  };
}

async function restartNativeEntry({ entryDir, stopWaitMs = 30000, ...startOptions } = {}, hooks = {}) {
  const probeHealth = hooks.probeHealth || defaultProbeHealth;
  const current = await inspectNativeEntry({ entryDir, probeHealth });
  if (!['none', 'closed', 'ready'].includes(current.state))
    fail('NATIVE_ENTRY_RESTART_BLOCKED', { currentState: current.state });
  if (current.state === 'ready') {
    const deadline = process.hrtime.bigint() + 2000n * 1000000n;
    const client = await connectOwnerMaintenance(current.descriptorPath, { deadline });
    const jobsReply = await client.request({ action: 'active-jobs' }, { deadline });
    if (jobsReply.status !== 'complete' || !jobsReply.activeJobs || jobsReply.activeJobs.jobs.length > 0)
      fail('NATIVE_ENTRY_ACTIVE_JOBS_REFUSED', { activeJobs: jobsReply.activeJobs?.jobs?.length ?? null });
    const stopped = await stopNativeEntry({ entryDir, reason: 'stop', waitMs: stopWaitMs });
    if (stopped.state !== 'closed') fail('NATIVE_ENTRY_STOP_UNVERIFIED', { stopped });
  }
  return startNativeEntry({ entryDir, ...startOptions }, hooks);
}

async function listNativeEntryJobs({ entryDir } = {}) {
  const saved = await readEntryStatus(entryDir);
  if (!saved?.descriptorPath) fail('NATIVE_ENTRY_NO_ARCHIVE');
  return listOwnerJobs(saved.descriptorPath);
}

async function readNativeEntryJob({ entryDir, jobId, logOffset, logBytes } = {}) {
  const saved = await readEntryStatus(entryDir);
  if (!saved?.descriptorPath) fail('NATIVE_ENTRY_NO_ARCHIVE');
  return readOwnerJob(saved.descriptorPath, jobId, { logOffset, logBytes });
}

module.exports = {
  NATIVE_ENTRY_ACK, STATUS_FILE, BOUNDARY,
  inspectNativeEntry, startNativeEntry, stopNativeEntry, handoffNativeEntry, restartNativeEntry,
  listNativeEntryJobs, readNativeEntryJob
};
