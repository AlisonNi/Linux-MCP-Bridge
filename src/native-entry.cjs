'use strict';
const { captureWorkspace, workspaceTrustKey, workspaceWorkerAllowed } = require('./public.cjs');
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
const { AuditLog } = require('./audit.cjs');
const { MARKER, processIdentity, loadPrototype } = require('./worker-prototype.cjs');
const { writePrivate } = require('./worker-product-scope.cjs');
const { authorizationFingerprint } = require('./worker-guard.cjs');
const { openInstanceRegistry } = require('./worker-instances.cjs');
const { createNativeProduct } = require('./worker-native-product.cjs');
const { connectOwnerMaintenance, ACK: OWNER_ACK } = require('./worker-owner-maintenance.cjs');
const { listOwnerJobs, readOwnerJob, verifyClosedArchiveScope } = require('./worker-owner-results.cjs');
const { buildReadyTransport, verifyReadyTransportArtifacts } = require('./ready-transport.cjs');
const { probeProductMcp } = require('./worker-product-wire.cjs');
const { attachNativeClosedArchiveBackend } = require('./worker-mcp.cjs');
const { buildInfo } = require('./build-info.cjs');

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
  workspaceTrust: z.string().max(1024).optional(),
  workspaceRootIdentity: z.string().regex(/^\d+:\d+$/).optional(),
  generationId: uuid.optional(),
  sessionId: uuid.optional(),
  workerRuntimeInstanceId: uuid,
  mcpRuntimeInstanceId: uuid.optional(),
  epoch: z.number().int().positive().optional(),
  port: z.number().int().min(1).max(65535).optional(),
  deadline: z.string().datetime(),
  owner: ownerIdSchema,
  configPath: z.string().min(1).optional(),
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

async function defaultProbeHealthStatus(port, timeoutMs = 1500) {
  try {
    const res = await fetch('http://127.0.0.1:' + port + '/healthz', { signal: AbortSignal.timeout(timeoutMs) });
    if (res.status !== 200) return { ok: false, status: null };
    const body = await res.json();
    return { ok: true, status: typeof body?.status === 'string' ? body.status : null };
  } catch { return { ok: false, status: null }; }
}

function validateHttpsOrigin(origin) {
  if (typeof origin !== 'string' || origin.length > 512 || /[\x00-\x20\x7f]/.test(origin)) fail('NATIVE_ENTRY_ORIGIN_INVALID');
  let parsed;
  try { parsed = new URL(origin); } catch { fail('NATIVE_ENTRY_ORIGIN_INVALID'); }
  if (parsed.protocol !== 'https:' || parsed.origin !== origin || parsed.pathname !== '/' ||
      parsed.search || parsed.hash || parsed.username || parsed.password) fail('NATIVE_ENTRY_ORIGIN_INVALID');
  return parsed.origin;
}

async function verifyLiveUserWorkspace(userConfigPath, expected, expectedRootStat = null) {
  let list;
  try { list = await loadConfig(userConfigPath, { allowSharedWorkspace: !!expected.filesystemTrust }); } catch { fail('OWNER_JOB_ACCESS_REFUSED'); }
  const w = list.find(item => item.id === expected.id);
  if (!workspaceWorkerAllowed(w) || workspaceTrustKey(w) !== workspaceTrustKey(expected) ||
      w.root !== expected.root || w.token !== expected.token ||
      (expected.write !== undefined && w.write !== expected.write)) fail('OWNER_JOB_ACCESS_REFUSED');
  if (expectedRootStat) {
    let st;
    try { st = await fs.stat(w.root); } catch { fail('OWNER_JOB_ACCESS_REFUSED'); }
    if (st.dev !== expectedRootStat.dev || st.ino !== expectedRootStat.ino) fail('OWNER_JOB_ACCESS_REFUSED');
  }
  return w;
}

async function verifyArchiveUserConfig(userConfigPath, stateDir) {
  if (!userConfigPath) return;
  if (!canonicalPath(userConfigPath)) fail('NATIVE_ENTRY_PATH_INVALID');
  const proto = await loadPrototype(path.join(stateDir, 'prototype.json'));
  await verifyLiveUserWorkspace(userConfigPath, { id: proto.workspace.id, root: proto.workspace.root, token: proto.workspace.token });
}

async function queryOwnerStatus(client, deadline) {
  let reply = await client.request({ action: 'status' }, { deadline });
  while (reply.status === 'pending' && !reply.operationId && !reply.evidence) {
    const left = deadline !== undefined ? deadline - process.hrtime.bigint() : 500n * 1000000n;
    if (left <= 25n * 1000000n) break;
    await new Promise(resolve => setTimeout(resolve, 25));
    reply = await client.request({ action: 'status' }, { deadline });
  }
  return reply;
}

async function inspectNativeEntry({ entryDir, configPath, probeHealth = defaultProbeHealth } = {}) {
  if (!canonicalPath(entryDir) || (configPath !== undefined && !canonicalPath(configPath))) fail('NATIVE_ENTRY_PATH_INVALID');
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
    reply = await queryOwnerStatus(client, deadline);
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
      try {
        await verifyClosedArchiveScope(saved.descriptorPath);
        await verifyArchiveUserConfig(configPath || saved.configPath, saved.stateDir);
        archiveRecoveryAvailable = true;
      } catch { archiveRecoveryAvailable = false; }
    }
    return {
      state: closed ? 'closed' : 'unverified',
      workspaceId: saved.workspaceId, generationId: saved.generationId, sessionId: saved.sessionId,
      workerRuntimeInstanceId: saved.workerRuntimeInstanceId, port: saved.port, deadline: saved.deadline,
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

async function verifyNativeWorkspace({ configPath, entryDir, workspaceId, transportDirectory }) {
  const workspaces = await loadConfig(configPath, { allowSharedWorkspace: true });
  const workspace = workspaces.find(w => w.id === workspaceId);
  if (!workspaceWorkerAllowed(workspace))
    fail('NATIVE_ENTRY_WORKSPACE_REFUSED');
  if (inside(workspace.root, entryDir) || inside(entryDir, workspace.root) ||
      inside(workspace.root, transportDirectory) || inside(entryDir, transportDirectory))
    fail('NATIVE_ENTRY_LOCATION_REFUSED');

  await verifyReadyTransportArtifacts(transportDirectory);
  return workspace;
}

async function preflightNativeEntry({ configPath, entryDir, workspaceId, transportDirectory } = {}) {
  if (process.platform !== 'linux' || process.getuid() === 0) fail('NATIVE_ENTRY_NON_ROOT_LINUX_REQUIRED');
  if (Number(process.versions.node.split('.')[0]) < 24) fail('NATIVE_ENTRY_NODE_VERSION_UNSUPPORTED');
  if (!canonicalPath(configPath) || !canonicalPath(entryDir) || !canonicalPath(transportDirectory) ||
      typeof workspaceId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(workspaceId))
    fail('NATIVE_ENTRY_INPUT_INVALID');
  const workspace = await verifyNativeWorkspace({ configPath, entryDir, workspaceId, transportDirectory });
  const scope = await captureWorkspace(workspace);
  if (workspace.filesystemTrust) await scope.verifyAcl();
  if (workspace.commands) {
    const bwrap = require('./jobs.cjs').findBwrap();
    if (!bwrap) fail('NATIVE_ENTRY_BUBBLEWRAP_MISSING');
    await fs.access(bwrap, require('node:fs').constants.X_OK).catch(() => fail('NATIVE_ENTRY_BUBBLEWRAP_MISSING'));
  }
  const existing = await inspectNativeEntry({ entryDir, configPath });
  if (!['none', 'closed'].includes(existing.state)) fail('NATIVE_ENTRY_CONFLICT');
  return { state: 'preflight-verified', architecture: process.arch,
    node: process.versions.node, workspaceMode: workspace.filesystemTrust?.mode || 'private',
    bubblewrap: workspace.commands ? 'executable' : 'not-required' };
}

async function startNativeEntry({ entryDir, configPath, workspaceId, transportDirectory, durationMs = DEFAULT_DURATION_MS,
  port: requestedPort = 0, ack, publicMode = false } = {}, { bindManager, publishReady = () => {}, probeHealth = defaultProbeHealth } = {}) {
  if (publicMode) fail('NATIVE_ENTRY_PUBLIC_REFUSED');
  if (ack !== NATIVE_ENTRY_ACK) fail('NATIVE_ENTRY_ACK_REQUIRED');
  if (process.platform !== 'linux' || process.getuid() === 0) fail('NATIVE_ENTRY_NON_ROOT_LINUX_REQUIRED');
  if (!canonicalPath(entryDir) || !canonicalPath(configPath) || !canonicalPath(transportDirectory) ||
      typeof workspaceId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(workspaceId) ||
      !Number.isSafeInteger(durationMs) || durationMs < MIN_DURATION_MS || durationMs > MAX_DURATION_MS ||
      !Number.isInteger(requestedPort) || requestedPort < 0 || requestedPort > 65535)
    fail('NATIVE_ENTRY_INPUT_INVALID');
  if (typeof bindManager !== 'function') fail('NATIVE_ENTRY_MANAGER_REQUIRED');

  await ensurePrivateDir(entryDir, { create: true });
  const existing = await inspectNativeEntry({ entryDir, configPath, probeHealth });
  if (!['none', 'closed'].includes(existing.state)) {
    fail('NATIVE_ENTRY_CONFLICT', { existingState: existing.state });
  }

  const workspace = await verifyNativeWorkspace({ configPath, entryDir, workspaceId, transportDirectory });
  const workspaceScope = await captureWorkspace(workspace);
  const sharedScope = workspace.filesystemTrust ? workspaceScope : null;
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
      enabled: true, write: workspace.write, commands: workspace.commands, shell: false, desktop: false,
      ...(workspace.filesystemTrust ? { filesystemTrust: workspace.filesystemTrust } : {})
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
    ...(sharedScope ? { workspaceTrust: workspaceTrustKey(workspace), workspaceRootIdentity: sharedScope.rootIdentity } : {}),
    workerRuntimeInstanceId, ...(requestedPort > 0 ? { port: requestedPort } : {}), deadline: deadlineIso,
    owner, configPath, stateDir, startedAt, updatedAt: startedAt
  });

  let interrupted = false, configWatchTimer = null, configChecking = false, configRevoked = false;
  const onSignal = () => { interrupted = true; };
  process.on('SIGTERM', onSignal); process.on('SIGINT', onSignal);
  let session;
  try {
    if (interrupted) fail('NATIVE_ENTRY_INTERRUPTED');
    const registry = await openInstanceRegistry({ directory: stateDir, context });
    const bound = await bindManager({ registry, stateDir, context, transportDirectory, port: requestedPort });
    if (interrupted) fail('NATIVE_ENTRY_INTERRUPTED');
    if (typeof bound?.startSession === 'function') {
      session = await bound.startSession();
    } else {
      if (!bound?.driver || typeof bound.command !== 'function') fail('NATIVE_ENTRY_MANAGER_REQUIRED');
      session = await createNativeProduct({
        registry, driver: bound.driver, command: bound.command, transportDirectory, port: requestedPort,
        registrationPublicationCoordination: true, localMaintenance: true, localOwnerHost: true
      }).start();
    }
    const descriptorPath = session.maintenance.descriptorPath;
    const workerEntry = (await registry.inspect()).entries.find(e => e.role === 'worker' && e.state === 'bound');
    if (!workerEntry?.generationId) fail('NATIVE_ENTRY_WORKER_UNVERIFIED');
    const client = await connectOwnerMaintenance(descriptorPath, { deadline: process.hrtime.bigint() + 3000n * 1000000n });
    const liveStatus = await queryOwnerStatus(client, process.hrtime.bigint() + 2000n * 1000000n);
    if (liveStatus.status !== 'complete' || liveStatus.result?.phase !== 'open') fail('NATIVE_ENTRY_NOT_OPEN');
    const port = liveStatus.result.port;
    if (requestedPort > 0 && port !== requestedPort) fail('NATIVE_ENTRY_READY_VERIFY_FAILED');
    const probed = await probeProductMcp(port, workspace, deadlineIso, workerRuntimeInstanceId, workerEntry.generationId);
    if (probed.runtimeInstanceId !== liveStatus.result.runtimeInstanceId || !await probeHealth(port))
      fail('NATIVE_ENTRY_READY_VERIFY_FAILED');
    workspaceScope.verify();
    await sharedScope?.verifyAcl();
    await verifyLiveUserWorkspace(configPath, workspace, rootStat).catch(() => fail('NATIVE_ENTRY_WORKSPACE_REFUSED'));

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

    configWatchTimer = setInterval(() => {
      if (configChecking || configRevoked || Date.now() >= deadlineMs) return;
      configChecking = true;
      verifyLiveUserWorkspace(configPath, workspace, rootStat).then(async live => {
        workspaceScope.verify();
        if (sharedScope) {
          if (path.resolve(live.configuredRoot) !== sharedScope.root || live.configuredRoot.split('/').includes('..'))
            throw new Error('NATIVE_ENTRY_WORKSPACE_REFUSED');
          await sharedScope.verifyAcl();
        }
      }).catch(async () => {
        if (configRevoked || Date.now() >= deadlineMs) return;
        configRevoked = true;
        clearInterval(configWatchTimer);
        await writePrivate(stateDir, 'prototype.json', {
          ...prototypeConfig,
          workspaces: [{ ...prototypeConfig.workspaces[0], enabled: false, commands: false }]
        }).catch(() => {});
        await session.stop('revoked').catch(() => {});
      }).finally(() => { configChecking = false; });
    }, 250);
    configWatchTimer.unref();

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
    clearInterval(configWatchTimer);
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
    clearInterval(configWatchTimer);
    const code = error.code || error.message || 'NATIVE_ENTRY_START_FAILED';
    let outcome = error.outcome;
    if (session && !outcome) {
      try { outcome = await session.stop('stop'); }
      catch (stopErr) { outcome = stopErr.outcome || outcome; }
    }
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
    clearInterval(configWatchTimer);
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
  const current = await queryOwnerStatus(client, deadline);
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

async function listNativeEntryJobs({ entryDir, configPath } = {}) {
  if (configPath !== undefined && !canonicalPath(configPath)) fail('NATIVE_ENTRY_PATH_INVALID');
  const saved = await readEntryStatus(entryDir);
  if (!saved?.descriptorPath) fail('NATIVE_ENTRY_NO_ARCHIVE');
  await verifyArchiveUserConfig(configPath || saved.configPath, saved.stateDir);
  return listOwnerJobs(saved.descriptorPath);
}

async function readNativeEntryJob({ entryDir, configPath, jobId, logOffset, logBytes } = {}) {
  if (configPath !== undefined && !canonicalPath(configPath)) fail('NATIVE_ENTRY_PATH_INVALID');
  const saved = await readEntryStatus(entryDir);
  if (!saved?.descriptorPath) fail('NATIVE_ENTRY_NO_ARCHIVE');
  await verifyArchiveUserConfig(configPath || saved.configPath, saved.stateDir);
  return readOwnerJob(saved.descriptorPath, jobId, { logOffset, logBytes });
}

async function prepareNativeTransport({ transportDirectory } = {}) {
  if (process.platform !== 'linux' || process.getuid() === 0) fail('NATIVE_ENTRY_NON_ROOT_LINUX_REQUIRED');
  if (!canonicalPath(transportDirectory)) fail('NATIVE_ENTRY_PATH_INVALID');
  await ensurePrivateDir(transportDirectory, { create: true });
  const entries = await fs.readdir(transportDirectory);
  let built = false;
  if (entries.length === 0) {
    await buildReadyTransport({ directory: transportDirectory });
    built = true;
  }
  const verified = await verifyReadyTransportArtifacts(transportDirectory);
  return {
    state: 'ready', built, verified: true, directory: transportDirectory,
    arch: verified.receipt.arch, napi: verified.receipt.napi, binaryHash: verified.receipt.binaryHash,
    ...BOUNDARY
  };
}

async function serveNativeEntryArchive({ entryDir, configPath, port, durationMs = DEFAULT_DURATION_MS,
  ack, publicMode = false } = {}, { signal, publishReady = () => {}, probeHealthStatus = defaultProbeHealthStatus } = {}) {
  if (publicMode) fail('NATIVE_ENTRY_PUBLIC_REFUSED');
  if (ack !== NATIVE_ENTRY_ACK) fail('NATIVE_ENTRY_ACK_REQUIRED');
  if (process.platform !== 'linux' || process.getuid() === 0) fail('NATIVE_ENTRY_NON_ROOT_LINUX_REQUIRED');
  if (!canonicalPath(entryDir) || (configPath !== undefined && !canonicalPath(configPath)) ||
      (port !== undefined && (!Number.isInteger(port) || port < 0 || port > 65535)) ||
      !Number.isSafeInteger(durationMs) || durationMs < MIN_DURATION_MS || durationMs > MAX_DURATION_MS ||
      (signal !== undefined && !(signal instanceof AbortSignal)))
    fail('NATIVE_ENTRY_INPUT_INVALID');

  const inspected = await inspectNativeEntry({ entryDir, configPath });
  if (['starting', 'ready', 'maintaining', 'stopping'].includes(inspected.state))
    fail('NATIVE_ENTRY_CONFLICT', { existingState: inspected.state });
  if (inspected.state !== 'closed' || !inspected.archiveRecoveryAvailable || !inspected.descriptorPath)
    fail('NATIVE_ENTRY_ARCHIVE_UNAVAILABLE', { existingState: inspected.state });

  const userConfigPath = configPath || inspected.saved?.configPath;
  const backend = await attachNativeClosedArchiveBackend(inspected.descriptorPath, userConfigPath ? { userConfigPath } : {});
  const listenPort = port !== undefined ? port : (inspected.saved?.port ?? 0);
  const audit = new AuditLog(path.join(backend.directory, 'archive-mcp-audit.jsonl'));
  await audit.checkLocation([backend.workspace.root]);
  const archiveDeadlineMs = Date.now() + durationMs;
  const archiveDeadlineIso = new Date(archiveDeadlineMs).toISOString();
  const { createApp } = require('./server.cjs');
  const bridge = createApp({
    configPath: backend.configPath, audit, commandBackend: backend,
    getServiceDeadline: () => archiveDeadlineMs
  });

  let httpServer;
  try {
    httpServer = await new Promise((resolve, reject) => {
      const srv = bridge.app.listen(listenPort, '127.0.0.1', () => resolve(srv));
      srv.once('error', reject);
    });
  } catch (error) {
    await bridge.close().catch(() => {});
    fail('NATIVE_ENTRY_ARCHIVE_LISTEN_FAILED', { cause: error });
  }

  const actualPort = httpServer.address().port;
  let stopReason = 'stop';
  let stopResolve;
  const stoppedPromise = new Promise(resolve => { stopResolve = resolve; });
  const requestStop = reason => {
    stopReason = ['stop', 'expired', 'aborted'].includes(reason) ? reason : 'stop';
    stopResolve();
  };
  const onSig = () => requestStop('stop');
  const onAbort = () => requestStop('aborted');
  process.on('SIGTERM', onSig); process.on('SIGINT', onSig);
  if (signal) {
    if (signal.aborted) requestStop('aborted');
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  const expiryTimer = setTimeout(() => requestStop('expired'), durationMs);
  expiryTimer.unref();

  try {
    const probed = await probeHealthStatus(actualPort);
    if (!probed.ok || probed.status !== 'read-only-archive' || (listenPort > 0 && actualPort !== listenPort))
      fail('NATIVE_ENTRY_ARCHIVE_VERIFY_FAILED');
    const readyRecord = {
      state: 'archive-ready', mode: 'read-only-archive', backend: 'native-worker-archive-v1',
      workspaceId: backend.workspace.id, generationId: inspected.generationId,
      workerRuntimeInstanceId: backend.workerRuntimeInstanceId, port: actualPort,
      archiveWindowExpiresAt: archiveDeadlineIso, originalAuthorizationExpiresAt: inspected.deadline,
      readOnlyRecovery: true, shutdownVerified: true, ...BOUNDARY
    };
    await Promise.race([Promise.resolve(publishReady(structuredClone(readyRecord))), stoppedPromise]);
    await stoppedPromise;
  } finally {
    clearTimeout(expiryTimer);
    process.off('SIGTERM', onSig); process.off('SIGINT', onSig);
    signal?.removeEventListener('abort', onAbort);
    await bridge.close().catch(() => {});
    httpServer.closeAllConnections();
    await new Promise(resolve => httpServer.close(resolve));
  }

  for (const lockName of ['.lock', '.lock-recovery']) {
    try { await fs.lstat(path.join(backend.directory, 'jobs', lockName)); fail('NATIVE_ENTRY_ARCHIVE_LOCK_UNEXPECTED'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return {
    state: 'archive-closed', mode: 'read-only-archive', backend: 'native-worker-archive-v1',
    workspaceId: backend.workspace.id, workerRuntimeInstanceId: backend.workerRuntimeInstanceId,
    port: actualPort, stopReason, readOnlyRecovery: true, ...BOUNDARY
  };
}

async function resolveNativeEntryUrl({ entryDir, configPath, port, origin } = {},
  { probeHealthStatus = defaultProbeHealthStatus } = {}) {
  if (!canonicalPath(entryDir) || (configPath !== undefined && !canonicalPath(configPath)) ||
      (port !== undefined && (!Number.isInteger(port) || port < 1 || port > 65535)))
    fail('NATIVE_ENTRY_INPUT_INVALID');
  const validatedOrigin = origin !== undefined ? validateHttpsOrigin(origin) : null;
  const inspected = await inspectNativeEntry({ entryDir, configPath });
  const saved = inspected.saved;
  if (!saved) fail('NATIVE_ENTRY_NOT_RUNNING', { currentState: inspected.state });
  const proto = await loadPrototype(path.join(saved.stateDir, 'prototype.json'));
  const userConfigPath = configPath || saved.configPath;
  if (userConfigPath) {
    await verifyLiveUserWorkspace(userConfigPath, {
      id: proto.workspace.id, root: proto.workspace.root, token: proto.workspace.token, filesystemTrust: proto.workspace.filesystemTrust
    });
  }

  let mode, targetPort;
  if (inspected.state === 'ready') {
    if (port !== undefined && port !== inspected.port) fail('NATIVE_ENTRY_PORT_MISMATCH');
    const probed = await probeHealthStatus(inspected.port);
    if (!probed.ok || probed.status !== 'development') fail('NATIVE_ENTRY_HEALTH_UNVERIFIED');
    mode = 'live';
    targetPort = inspected.port;
  } else if (inspected.state === 'closed' && inspected.archiveRecoveryAvailable) {
    targetPort = port !== undefined ? port : saved.port;
    if (!targetPort) fail('NATIVE_ENTRY_ARCHIVE_NOT_LISTENING');
    const probed = await probeHealthStatus(targetPort);
    if (!probed.ok || probed.status !== 'read-only-archive') fail('NATIVE_ENTRY_ARCHIVE_NOT_LISTENING');
    mode = 'read-only-archive';
  } else {
    fail('NATIVE_ENTRY_NOT_RUNNING', { currentState: inspected.state });
  }

  const baseOrigin = validatedOrigin || ('http://127.0.0.1:' + targetPort);
  return {
    state: inspected.state, mode, workspaceId: proto.workspace.id,
    workerRuntimeInstanceId: saved.workerRuntimeInstanceId,
    port: targetPort, origin: baseOrigin,
    mcpUrl: baseOrigin + '/mcp/' + proto.workspace.token,
    deadline: saved.deadline, ...BOUNDARY
  };
}

const MAX_EVIDENCE_AUDIT_BYTES = 2 * 1024 * 1024 + 4096;
const MCP_EVIDENCE_PROTOCOL = '2025-03-26';

async function readPrivateAuditLines(stateDir, fileName) {
  const rows = [];
  let present = false;
  for (const name of [fileName + '.previous', fileName]) {
    const file = path.join(stateDir, name);
    let st;
    try { st = await fs.lstat(file); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (!st.isFile() || st.isSymbolicLink() || st.uid !== process.getuid() ||
        (st.mode & 0o7777) !== 0o600 || st.nlink !== 1 || st.size > MAX_EVIDENCE_AUDIT_BYTES)
      fail('NATIVE_ENTRY_EVIDENCE_UNVERIFIED');
    present = true;
    const text = await fs.readFile(file, 'utf8');
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      let parsed;
      try { parsed = JSON.parse(line); } catch { fail('NATIVE_ENTRY_EVIDENCE_UNVERIFIED'); }
      if (!parsed || typeof parsed !== 'object' || typeof parsed.event !== 'string')
        fail('NATIVE_ENTRY_EVIDENCE_UNVERIFIED');
      rows.push(parsed);
    }
  }
  return { present, rows };
}

function summarizeMcpAuditRows({ present, rows }) {
  const toolCounts = {};
  const requestIdSet = new Set();
  const jobIdSet = new Set();
  const runCommandJobIdSet = new Set();
  let toolRequested = 0, toolOk = 0, toolError = 0;
  for (const row of rows) {
    if (row.requestId) requestIdSet.add(row.requestId);
    if (row.jobId) jobIdSet.add(row.jobId);
    if (row.event === 'tool.requested') toolRequested++;
    else if (row.event === 'tool.ok') {
      toolOk++;
      if (row.tool) {
        toolCounts[row.tool] ||= { ok: 0, error: 0 };
        toolCounts[row.tool].ok++;
      }
      if (row.tool === 'run_command' && row.jobId) runCommandJobIdSet.add(row.jobId);
    } else if (row.event === 'tool.error') {
      toolError++;
      if (row.tool) {
        toolCounts[row.tool] ||= { ok: 0, error: 0 };
        toolCounts[row.tool].error++;
      }
    }
  }
  return {
    present,
    totalEvents: rows.length,
    toolRequested,
    toolOk,
    toolError,
    toolCounts,
    requestIds: [...requestIdSet].slice(-256),
    jobIds: [...jobIdSet].sort(),
    runCommandJobIds: [...runCommandJobIdSet].sort()
  };
}

function summarizeWorkerAuditRows({ present, rows }) {
  const startedJobIds = new Set();
  const commandFinished = [];
  let workerStarted = false, workerStoppedOutcome = null;
  for (const row of rows) {
    if (row.event === 'worker.started') workerStarted = true;
    else if (row.event === 'worker.stopped') workerStoppedOutcome = row.outcome || null;
    else if (row.event === 'command.started' && row.jobId) startedJobIds.add(row.jobId);
    else if (row.event === 'command.finished' && row.jobId) {
      commandFinished.push({
        jobId: row.jobId, outcome: row.outcome || null, ms: row.ms ?? null, time: row.time || null
      });
    }
  }
  return {
    present,
    totalEvents: rows.length,
    workerStarted,
    workerStoppedOutcome,
    commandStartedJobIds: [...startedJobIds].sort(),
    commandFinished: commandFinished.slice(-200)
  };
}

async function readClosedReceiptSummary(stateDir) {
  const file = path.join(stateDir, 'owner-maintenance-closed.json');
  let st;
  try { st = await fs.lstat(file); }
  catch (error) { if (error.code === 'ENOENT') return { present: false, handoffs: [], ownerOutcome: null }; throw error; }
  if (!st.isFile() || st.isSymbolicLink() || st.uid !== process.getuid() ||
      (st.mode & 0o7777) !== 0o600 || st.nlink !== 1 || st.size > 262144)
    fail('NATIVE_ENTRY_EVIDENCE_UNVERIFIED');
  let parsed;
  try { parsed = JSON.parse(await fs.readFile(file, 'utf8')); } catch { fail('NATIVE_ENTRY_EVIDENCE_UNVERIFIED'); }
  const operations = Array.isArray(parsed?.operations) ? parsed.operations : [];
  const handoffs = operations.filter(op => op?.action === 'handoff').map(op => ({
    operationId: op.operationId,
    status: op.status,
    ...(op.code ? { code: op.code } : {}),
    ...(op.result?.maintenanceHandoff ? {
      previousMcp: op.result.maintenanceHandoff.previousMcp,
      currentMcp: op.result.maintenanceHandoff.currentMcp,
      archiveLockPreserved: op.result.maintenanceHandoff.archiveLockPreserved,
      oldMcpExitVerified: op.result.maintenanceHandoff.oldMcpExitVerified,
      controllerUnitReplaced: op.result.maintenanceHandoff.controllerUnitReplaced
    } : {})
  }));
  return {
    present: true,
    handoffs,
    ownerOutcome: parsed?.final?.ownerOutcome || null
  };
}

async function captureLocalMcpProtocol({ endpointUrl, probePath, timeoutMs = 10000, fetchImpl = globalThis.fetch }) {
  const baseHeaders = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    'MCP-Protocol-Version': MCP_EVIDENCE_PROTOCOL
  };
  const rpc = async (method, params, sessionId, id) => {
    let res;
    try {
      res = await fetchImpl(endpointUrl, {
        method: 'POST',
        headers: { ...baseHeaders, ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}) },
        body: JSON.stringify(id === undefined ? { jsonrpc: '2.0', method, params } : { jsonrpc: '2.0', id, method, params }),
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch { fail('NATIVE_ENTRY_PROTOCOL_CAPTURE_FAILED'); }
    if (id === undefined) return { status: res.status };
    if (!res.ok) fail('NATIVE_ENTRY_PROTOCOL_CAPTURE_FAILED', { httpStatus: res.status });
    let raw = await res.text();
    if (Buffer.byteLength(raw, 'utf8') > 2 * 1024 * 1024) fail('NATIVE_ENTRY_PROTOCOL_CAPTURE_FAILED');
    if (/^event:|^data:/m.test(raw)) {
      raw = raw.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n');
    }
    let body;
    try { body = JSON.parse(raw); } catch { fail('NATIVE_ENTRY_PROTOCOL_CAPTURE_FAILED'); }
    if (body?.jsonrpc !== '2.0' || body.id !== id || body.error || !Object.hasOwn(body, 'result'))
      fail('NATIVE_ENTRY_PROTOCOL_CAPTURE_FAILED');
    return { status: res.status, sessionId: res.headers.get('mcp-session-id'), result: body.result };
  };

  const init = await rpc('initialize', {
    protocolVersion: MCP_EVIDENCE_PROTOCOL, capabilities: {},
    clientInfo: { name: 'localbridge-native-evidence', version: '1.0.0' }
  }, null, 1);
  if (!init.sessionId) fail('NATIVE_ENTRY_PROTOCOL_CAPTURE_FAILED');
  const sid = init.sessionId;
  try {
    await rpc('notifications/initialized', {}, sid);
    const listed = await rpc('tools/list', {}, sid, 2);
    const tools = Array.isArray(listed.result?.tools) ? listed.result.tools : null;
    if (!tools) fail('NATIVE_ENTRY_PROTOCOL_CAPTURE_FAILED');
    const conn = await rpc('tools/call', { name: 'connection_info', arguments: {} }, sid, 3);
    const miss = await rpc('tools/call', { name: 'read_file', arguments: { path: probePath } }, sid, 4);
    const sres = conn.result || {}, fres = miss.result || {};
    const contentErrorSerialized = Array.isArray(fres.content) &&
      fres.content.some(block => block && block.type === 'text' && /"error"/.test(block.text));
    return {
      protocolVersion: MCP_EVIDENCE_PROTOCOL,
      serverInfo: init.result?.serverInfo || null,
      sessionHeaderVerified: true,
      toolsList: {
        count: tools.length,
        names: tools.map(t => t.name).sort(),
        catalog: tools.map(t => ({
          name: t.name,
          requiredInputs: Array.isArray(t.inputSchema?.required) ? t.inputSchema.required : [],
          hasOutputSchema: !!t.outputSchema,
          annotations: t.annotations || null
        }))
      },
      connectionInfoCall: {
        isError: sres.isError === true,
        metaLocalbridge: sres._meta?.localbridge || null,
        commandPersistence: sres.structuredContent?.commandPersistence || null,
        commandBackend: sres.structuredContent?.commandBackend || null,
        commandRecovery: sres.structuredContent?.commandRecovery || null,
        resultArchive: sres.structuredContent?.resultArchive || null,
        accessWindow: sres.structuredContent?.accessWindow || null
      },
      errorEnvelopeProbe: {
        probePath,
        isError: fres.isError === true,
        structuredError: fres.structuredContent?.error || null,
        contentErrorSerialized
      }
    };
  } finally {
    await fetchImpl(endpointUrl, {
      method: 'DELETE',
      headers: { 'Mcp-Session-Id': sid, 'MCP-Protocol-Version': MCP_EVIDENCE_PROTOCOL },
      signal: AbortSignal.timeout(3000)
    }).catch(() => {});
  }
}

function nativeClosedEvidenceChecks(inspected, receipt) {
  return {
    closedReceiptVerifiedIfClosed: inspected.state !== 'closed' ||
      (receipt.present === true && receipt.ownerOutcome?.phase === 'closed' &&
        same(receipt.ownerOutcome, inspected.ownerOutcome)),
    terminalCleanupVerifiedIfClosed: inspected.state !== 'closed' ||
      inspected.ownerOutcome?.terminalCleanupVerified === true
  };
}

async function inspectNativeEntryEvidence({ entryDir, configPath, port, captureProtocol = false,
  probePath = '__native_missing_probe__.txt' } = {},
  { fetchImpl = globalThis.fetch, probeHealthStatus = defaultProbeHealthStatus } = {}) {
  if (!canonicalPath(entryDir) || (configPath !== undefined && !canonicalPath(configPath)) ||
      (port !== undefined && (!Number.isInteger(port) || port < 1 || port > 65535)) ||
      typeof captureProtocol !== 'boolean' || typeof probePath !== 'string' || !probePath ||
      probePath.length > 120 || path.isAbsolute(probePath) || probePath.includes('..') || probePath.includes('\\') ||
      /[\x00-\x1f\x7f]/.test(probePath))
    fail('NATIVE_ENTRY_INPUT_INVALID');

  const capturedAt = new Date().toISOString();
  const inspected = await inspectNativeEntry({ entryDir, configPath });
  const saved = inspected.saved;
  if (!saved) fail('NATIVE_ENTRY_NO_EVIDENCE');
  await ensurePrivateDir(saved.stateDir);
  const proto = await loadPrototype(path.join(saved.stateDir, 'prototype.json'));

  // Capture audit/journal state BEFORE optional protocol probe so client call counts stay untouched.
  const mcpAudit = summarizeMcpAuditRows(await readPrivateAuditLines(saved.stateDir, 'mcp-audit.jsonl'));
  const workerAudit = summarizeWorkerAuditRows(await readPrivateAuditLines(saved.stateDir, 'worker-audit.jsonl'));
  const archiveMcpAudit = summarizeMcpAuditRows(await readPrivateAuditLines(saved.stateDir, 'archive-mcp-audit.jsonl'));
  const closedReceipt = await readClosedReceiptSummary(saved.stateDir);

  let commandSubmissionsCount = 0;
  try {
    const subEntries = await fs.readdir(path.join(saved.stateDir, 'command-submissions'));
    commandSubmissionsCount = subEntries.filter(name => name.endsWith('.json') && !name.startsWith('.')).length;
  } catch (error) { if (error.code !== 'ENOENT') throw error; }

  let archiveLockPresent = false;
  for (const lockName of ['.lock', '.lock-recovery']) {
    try { await fs.lstat(path.join(saved.stateDir, 'jobs', lockName)); archiveLockPresent = true; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }

  let archivedJobs = null;
  if (inspected.state === 'closed' && inspected.archiveRecoveryAvailable && saved.descriptorPath) {
    const listed = await listOwnerJobs(saved.descriptorPath);
    archivedJobs = listed.jobs;
  }

  let protocolSnapshot = null;
  if (captureProtocol) {
    const resolved = await resolveNativeEntryUrl({ entryDir, configPath, port }, { probeHealthStatus });
    const captured = await captureLocalMcpProtocol({
      endpointUrl: 'http://127.0.0.1:' + resolved.port + '/mcp/' + proto.workspace.token,
      probePath, fetchImpl
    });
    protocolSnapshot = {
      mode: resolved.mode,
      endpoint: 'http://127.0.0.1:' + resolved.port + '/mcp/[REDACTED]',
      ...captured
    };
  }

  const backendExecutionVerified = mcpAudit.runCommandJobIds.every(id => workerAudit.commandStartedJobIds.includes(id));
  const submissionJournalConsistent = commandSubmissionsCount >= mcpAudit.runCommandJobIds.length;
  const archiveLockReleasedIfClosed = inspected.state !== 'closed' || archiveLockPresent === false;
  const closedChecks = nativeClosedEvidenceChecks(inspected, closedReceipt);

  const report = {
    evidence: 'native-entry-evidence-v1',
    readOnly: true,
    redactedOutput: true,
    capturedAt,
    sourceBuild: {
      sourceId: buildInfo.sourceId,
      sourceFileCount: buildInfo.sourceFileCount,
      nodeVersion: buildInfo.nodeVersion
    },
    entry: {
      state: inspected.state,
      workspaceId: saved.workspaceId,
      generationId: saved.generationId || null,
      sessionId: saved.sessionId || null,
      workerRuntimeInstanceId: saved.workerRuntimeInstanceId,
      mcpRuntimeInstanceId: inspected.mcpRuntimeInstanceId || saved.mcpRuntimeInstanceId || null,
      epoch: inspected.epoch ?? saved.epoch ?? null,
      port: inspected.port ?? saved.port ?? null,
      deadline: saved.deadline,
      startedAt: saved.startedAt,
      stoppedAt: saved.stoppedAt || null,
      stopReason: saved.stopReason || null,
      archiveRecoveryAvailable: inspected.archiveRecoveryAvailable === true
    },
    mcpAudit,
    workerAudit,
    archiveMcpAudit,
    commandSubmissionsCount,
    archiveLockPresent,
    closedReceipt,
    archivedJobs,
    protocolSnapshot,
    checks: {
      entryStateVerified: inspected.state === 'ready' || inspected.state === 'closed',
      backendExecutionVerified,
      submissionJournalConsistent,
      archiveLockReleasedIfClosed,
      ...closedChecks,
      ...(protocolSnapshot ? {
        protocolCaptureVerified: protocolSnapshot.connectionInfoCall.isError === false &&
          !!protocolSnapshot.connectionInfoCall.metaLocalbridge?.requestId &&
          protocolSnapshot.errorEnvelopeProbe.isError === true &&
          !!protocolSnapshot.errorEnvelopeProbe.structuredError?.requestId &&
          protocolSnapshot.errorEnvelopeProbe.contentErrorSerialized === true
      } : {})
    },
    ...BOUNDARY
  };
  report.verified = Object.values(report.checks).every(Boolean);

  const serialized = JSON.stringify(report);
  if ((proto.workspace.token && serialized.includes(proto.workspace.token)) || /\/mcp\/[a-f0-9]{64}/i.test(serialized))
    fail('NATIVE_ENTRY_EVIDENCE_REDACTION_FAILED');
  return report;
}

module.exports = {
  NATIVE_ENTRY_ACK, STATUS_FILE, BOUNDARY,
  inspectNativeEntry, preflightNativeEntry, startNativeEntry, stopNativeEntry, handoffNativeEntry, restartNativeEntry,
  listNativeEntryJobs, readNativeEntryJob,
  prepareNativeTransport, serveNativeEntryArchive, resolveNativeEntryUrl, inspectNativeEntryEvidence, nativeClosedEvidenceChecks
};
