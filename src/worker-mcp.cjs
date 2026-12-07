'use strict';
const { workspaceWorkerAllowed, workspaceTrustKey } = require('./public.cjs');
// Explicit local-only Worker adapter; production selection requires worker-backend-optin.
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { z } = require('zod');
const { WorkerClient, MARKER, loadPrototype, processIdentity } = require('./worker-prototype.cjs');
const { LIMITS } = require('./jobs.cjs');
const { outputSchema } = require('./tool-schemas.cjs');
const { AuditLog } = require('./audit.cjs');
const agent = require('./agent.cjs');
const KIND = 'isolated-worker-mcp-v1';
const NATIVE_KIND = 'native-worker-mcp-v1';
const NATIVE_ARCHIVE_KIND = 'native-worker-archive-v1';
// WPC-01 §5.1: two distinct lifecycle events. A service quiesce/detach drains
// in-flight tools and detaches this controller; the owner-side MCP child
// replacement is a separate action. A detached receipt is only one step of the
// latter, never proof that the replacement succeeded.
const HANDOFF_SEMANTICS = Object.freeze({
  SERVICE_QUIESCE_DETACH: 'service-quiesce-detach',
  OWNER_CHILD_REPLACE: 'owner-child-replace'
});
const HANDOFF_ERRORS = Object.freeze({
  DRAIN_TIMEOUT: 'WORKER_HANDOFF_DRAIN_TIMEOUT',
  OVERRIDDEN: 'WORKER_HANDOFF_OVERRIDDEN'
});
const instances = new WeakSet();
const nativeInstances = new WeakSet();
const nativeArchiveInstances = new WeakSet();
const uuid = z.string().uuid();
const identitySchema = z.object({ pid: z.number().int().positive(), bootId: uuid, startTime: z.string().regex(/^\d+$/) }).passthrough();
const infoSchema = z.object({ prototype: z.literal(MARKER), runtimeInstanceId: uuid, workspaceId: z.string(), root: z.string(),
  deadline: z.string().datetime(), processIdentity: identitySchema, commandMode: z.enum(['sandbox', 'disabled']),
  processSurvivesControllerDisconnect: z.literal(true), processSurvivesDeviceRestart: z.literal(false), automaticReplay: z.literal(false),
  resultArchive: z.object({ available: z.literal(true), metaReserve: z.number().int().positive(), limits: z.object({
    retentionMs: z.number().int().positive(), totalBytes: z.number().int().positive(), perJobBytes: z.number().int().positive(), maxJobs: z.number().int().positive()
  }).strict() }).strict() }).passthrough();
const sameProcess = (a, b) => a.pid === b.pid && a.bootId === b.bootId && a.startTime === b.startTime;
const sameFile = (a, b) => a.dev === b.dev && a.ino === b.ino;
function refusal(code, uncertain = false) {
  const error = new Error(code); error.code = code; error.actionMayHaveCompleted = uncertain; return error;
}
async function privateStat(file, type, mode) {
  const st = await fs.lstat(file);
  if (!st[type]() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o777) !== mode)
    throw refusal('WORKER_PRIVATE_IDENTITY_INVALID');
  return st;
}

// Shared by the live adapter and the independent cleanup guard. Requires the old
// private directory identity and receipt, never a newly attached/replacement worker.
async function verifyWorkerStopped(owner) {
  const receiptPath = path.join(owner.directory, 'worker-stopped.json');
  try {
    if (!sameFile(await privateStat(owner.directory, 'isDirectory', 0o700), owner.parentStat) || await fs.realpath(owner.directory) !== owner.directory) return null;
    const st = await privateStat(receiptPath, 'isFile', 0o600);
    if (st.size > 131072) return null;
    const receipt = JSON.parse(await fs.readFile(receiptPath, 'utf8'));
    if (receipt.prototype !== MARKER || receipt.runtimeInstanceId !== owner.workerRuntimeInstanceId || receipt.workspaceId !== owner.workspace.id ||
        Date.parse(receipt.deadline) !== owner.deadline || !sameProcess(receipt.processIdentity, owner.identity) || receipt.jobsIdle !== true ||
        !Array.isArray(receipt.jobs) || receipt.jobs.some(j => !j || j.completed !== true || !['exited', 'killed'].includes(j.status))) return null;
    try {
      const current = await processIdentity(owner.identity.pid);
      if (sameProcess(current, owner.identity) && !['Z', 'X'].includes(current.state)) return null;
    } catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ESRCH') return null; }
    return { verified: true, workerRuntimeInstanceId: owner.workerRuntimeInstanceId, reason: receipt.reason, jobs: receipt.jobs };
  } catch { return null; }
}

class PrototypeBackend {
  constructor() { this.state = 'active'; this.operations = 0; }
  beginOperation() {
    this.assertOpen(); this.operations++;
    let released = false;
    return () => { if (!released) { released = true; this.operations--; } };
  }
  async privateSocket() {
    const parent = await privateStat(this.directory, 'isDirectory', 0o700);
    if (await fs.realpath(this.directory) !== this.directory || !sameFile(parent, this.parentStat)) throw refusal('WORKER_IDENTITY_MISMATCH');
    const socket = await privateStat(this.socketPath, 'isSocket', 0o600);
    if (!sameFile(socket, this.socketStat)) throw refusal('WORKER_IDENTITY_MISMATCH');
  }
  assertOpen() { if (this.state !== 'active' || Date.now() >= this.deadline) throw refusal('PERMISSION_DENIED'); }
  async checkWorkspace(w) {
    this.assertOpen();
    await this.checkAuthorization(w);
  }
  async checkAuthorization(w = this.workspace) {
    if (Date.now() >= this.deadline) throw refusal('PERMISSION_DENIED');
    const current = await loadPrototype(this.configPath), expected = this.workspace;
    if (current.deadline !== this.deadline || !workspaceWorkerAllowed(w) || workspaceTrustKey(w) !== workspaceTrustKey(expected) ||
        w.id !== expected.id || w.root !== expected.root || w.token !== expected.token || w.write !== expected.write ||
        current.workspace.id !== expected.id || current.workspace.root !== expected.root || current.workspace.token !== expected.token ||
        !workspaceWorkerAllowed(current.workspace) || workspaceTrustKey(current.workspace) !== workspaceTrustKey(expected) ||
        current.workspace.write !== expected.write ||
        !sameFile(await fs.stat(w.root), this.rootStat)) throw refusal('PERMISSION_DENIED');
    await this.sharedScope?.verifyAcl();
  }
  async sharedWorkspaceScope(w) {
    if (!this.sharedScope) return null;
    await this.checkWorkspace(w);
    if (w.filesystemTrust.mode === 'group-read') await this.sharedScope.verifyRead();
    return this.sharedScope;
  }
  async allows(w, list) {
    try { if (list.length !== 1) return false; await this.checkWorkspace(w); return true; } catch { return false; }
  }
  async info({ requestTimeoutMs } = {}) {
    await this.privateSocket();
    const client = requestTimeoutMs === undefined ? this.client : new WorkerClient(this.socketPath, this.workspace.token,
      { requestTimeoutMs, nativeBinding: this.client.nativeBinding });
    const parsed = infoSchema.safeParse(await client.call('info'));
    if (!parsed.success) throw refusal('WORKER_RESPONSE_UNCERTAIN');
    const info = parsed.data;
    if (info.workspaceId !== this.workspace.id || info.root !== this.workspace.root || info.runtimeInstanceId !== this.workerRuntimeInstanceId ||
        info.commandMode !== this.workspace.commandMode || Date.parse(info.deadline) !== this.deadline || (this.identity && !sameProcess(info.processIdentity, this.identity)))
      throw refusal('WORKER_IDENTITY_MISMATCH');
    const now = await processIdentity(info.processIdentity.pid);
    if (!sameProcess(now, info.processIdentity) || ['Z', 'X'].includes(now.state)) throw refusal('WORKER_IDENTITY_MISMATCH');
    this.archive = { available: true, limits: info.resultArchive.limits, metaReserve: info.resultArchive.metaReserve };
    return info;
  }
  async prepare(w) { await this.checkWorkspace(w); await this.info(); }
  description() {
    return { kind: KIND, experimental: true, workerRuntimeInstanceId: this.workerRuntimeInstanceId,
      authorizationExpiresAt: new Date(this.deadline).toISOString(), explicitMaintenanceHandoff: true,
      handoffSemantics: HANDOFF_SEMANTICS.SERVICE_QUIESCE_DETACH,
      processSurvivesDeviceRestart: false, automaticReplay: false };
  }
  async request(w, action, args, tool) {
    await this.prepare(w); this.assertOpen();
    const result = await this.client.call(action, args);
    if (!outputSchema(tool).safeParse(result).success) throw refusal('WORKER_RESPONSE_UNCERTAIN', ['run', 'cancel'].includes(action));
    return result;
  }
  async run(w, command, { allowUnsandboxed, ...options }) {
    const result = await this.request(w, 'run', { command, ...options }, 'run_command');
    return { ...result, ...(allowUnsandboxed ? { ignoredFields: ['allowUnsandboxed'] } : {}) };
  }
  getOutput(w, jobId, options) { return this.request(w, 'output', { jobId, ...options }, 'get_command_output'); }
  cancel(_id, jobId, _root) { return this.request(this.workspace, 'cancel', { jobId }, 'cancel_command'); }
  listResult(w) { return this.request(w, 'list', {}, 'list_commands'); }
  errorResult(error, readOnly) {
    const result = agent.errorResult(error.message, { readOnly, actionMayHaveCompleted: error.actionMayHaveCompleted,
      details: { ...(error.details || {}), ...(error.requestId ? { workerRpcRequestId: error.requestId } : {}) } });
    const domain = result.structuredContent.error;
    if (['permission', 'conflict', 'validation', 'git', 'storage', 'job', 'filesystem', 'internal'].includes(error.category)) domain.category = error.category;
    if (typeof error.recovery === 'string') domain.recovery = error.recovery;
    if (typeof error.retryable === 'boolean') domain.retryable = error.retryable;
    if (String(error.code || error.message).startsWith('WORKER_')) {
      domain.retryable = false;
      domain.recovery = 'Inspect this workspace and the original worker/jobIds with the local owner. A service-side quiesce/detach is not an owner-side MCP child replacement and does not prove that replacement succeeded. Never replay an uncertain command or automatically replace the worker.';
    }
    return result;
  }
  async handoff() {
    this.assertOpen(); this.state = 'quiescing';
    const until = Date.now() + 5000;
    while (this.operations && this.state === 'quiescing' && Date.now() < until)
      await new Promise(resolve => setTimeout(resolve, 10));
    if (this.operations) throw refusal(HANDOFF_ERRORS.DRAIN_TIMEOUT, true);
    await this.checkAuthorization(); await this.info();
    if (this.state !== 'quiescing') throw refusal(HANDOFF_ERRORS.OVERRIDDEN);
    this.state = 'detached';
    return { detached: true, ...this.description() };
  }
  async verifyStopped() {
    return verifyWorkerStopped(this);
  }
  async stop(reason = 'stop') {
    if (this.stopping) return this.stopping;
    if (!['stop', 'panic'].includes(reason)) throw refusal('INVALID_ARGUMENT');
    this.state = 'stopping';
    this.stopping = (async () => {
      // One request only. A lost ACK can still be resolved by receipt + actual process exit.
      try {
        await this.privateSocket();
        await new WorkerClient(this.socketPath, this.workspace.token, { requestTimeoutMs: 1000 }).call('stop', { reason });
      } catch { /* Do not trust a lost ACK or send stop to a replacement socket. */ }
      const until = Date.now() + 6000;
      do {
        const verified = await this.verifyStopped();
        if (verified) { this.state = 'closed'; return verified; }
        await new Promise(resolve => setTimeout(resolve, 50));
      } while (Date.now() < until);
      throw refusal('WORKER_STOP_UNVERIFIED', true);
    })();
    return this.stopping;
  }
}

class NativeBackend extends PrototypeBackend {
  async checkAuthorization(w) {
    await super.checkAuthorization(w);
    const entries = (await this.registry.inspect()).entries;
    const entry = entries.find(row => row.role === 'worker' && row.state === 'bound');
    if (entry?.generationId !== this.generationId || entry.observed.invocationId !== this.invocationId ||
        !sameProcess(entry.observed.processIdentity, this.identity)) throw refusal('WORKER_IDENTITY_MISMATCH');
  }
  async info(options) {
    const info = await super.info(options);
    if (info.nativeCommandGenerationId !== this.generationId) throw refusal('WORKER_IDENTITY_MISMATCH');
    return info;
  }
  async request(w, action, args, tool) {
    const effectful = action === 'submit-command' || action === 'cancel';
    await this.prepare(w); this.assertOpen();
    const result = await this.client.call(action, args);
    if (!outputSchema(tool).safeParse(result).success ||
        (tool === 'run_command' && result.sourceRuntimeInstanceId !== this.workerRuntimeInstanceId))
      throw refusal('WORKER_RESPONSE_UNCERTAIN', effectful);
    try { await this.checkWorkspace(w); }
    catch { throw refusal('PERMISSION_DENIED', effectful); }
    return result;
  }
  async run(w, command, { allowUnsandboxed, ...options }) {
    const correlation = { runtimeInstanceId: this.workerRuntimeInstanceId, submissionId: randomUUID() };
    try {
      const result = await this.request(w, 'submit-command', { command, ...options, ...correlation }, 'run_command');
      return { ...result, ...(allowUnsandboxed ? { ignoredFields: ['allowUnsandboxed'] } : {}) };
    } catch (error) {
      if (!error.actionMayHaveCompleted) throw error;
      let jobId;
      try {
        await this.checkWorkspace(w);
        if (error.details?.submissionId === correlation.submissionId && uuid.safeParse(error.details.jobId).success) jobId = error.details.jobId;
        else {
          await this.privateSocket(); this.assertOpen();
          const budget = Math.min(1000, this.deadline - Date.now());
          if (budget >= 100) {
            const client = new WorkerClient(this.socketPath, this.workspace.token,
              { requestTimeoutMs: budget, nativeBinding: this.client.nativeBinding });
            try {
              const found = await client.call('command-submission', correlation);
              if (outputSchema('get_command_output').safeParse(found).success &&
                  found.sourceRuntimeInstanceId === this.workerRuntimeInstanceId && uuid.safeParse(found.jobId).success) jobId = found.jobId;
            } catch (lookupError) {
              if (lookupError.code === 'JOB_INTERRUPTED' && lookupError.details?.submissionId === correlation.submissionId &&
                  uuid.safeParse(lookupError.details.jobId).success) jobId = lookupError.details.jobId;
            }
          }
        }
        await this.checkWorkspace(w);
      } catch { jobId = undefined; }
      error.details = { submissionId: correlation.submissionId, ...(jobId ? { jobId } : {}) };
      error.retryable = false;
      throw error;
    }
  }
  cancel(workspaceId, jobId, root) {
    if (workspaceId !== this.workspace.id || root !== this.workspace.root) throw refusal('PERMISSION_DENIED');
    return super.cancel(workspaceId, jobId, root);
  }
  description() {
    return { kind: NATIVE_KIND, experimental: true, workerRuntimeInstanceId: this.workerRuntimeInstanceId,
      workerGenerationId: this.generationId, authorizationExpiresAt: new Date(this.deadline).toISOString(),
      explicitMaintenanceHandoff: this.ownerManaged === true,
      ...(this.ownerManaged === true ? { handoffSemantics: HANDOFF_SEMANTICS.OWNER_CHILD_REPLACE } : {}),
      processSurvivesDeviceRestart: false, automaticReplay: false };
  }
  detach() {
    this.state = 'detached';
    return { appDetached: true };
  }
  handoff() {
    if (!this.ownerManaged) throw refusal('WORKER_MAINTENANCE_OWNER_REQUIRED');
    return super.handoff();
  }
  stop() { throw refusal('WORKER_STOP_OWNER_REQUIRED'); }
}

function sliceArchivedOutput(result, { tailChars = LIMITS.maxOutputChars, headChars = tailChars === 0 ? 0 : LIMITS.maxOutputHeadChars } = {}) {
  const length = Math.max(0, Math.min(LIMITS.maxOutputChars, tailChars ?? LIMITS.maxOutputChars));
  const head = Math.max(0, Math.min(LIMITS.maxOutputHeadChars, headChars ?? (length === 0 ? 0 : LIMITS.maxOutputHeadChars)));
  const output = length ? (result.output || '').slice(-length) : '';
  const outputHead = head ? (result.outputHead || '').slice(0, head) : '';
  const streamLimit = Math.min(length, LIMITS.maxStreamOutputChars);
  const stdoutTail = streamLimit ? (result.stdoutTail || '').slice(-streamLimit) : '';
  const stderrTail = streamLimit ? (result.stderrTail || '').slice(-streamLimit) : '';
  return {
    ...result,
    output, outputTruncated: output.length < result.totalOutputChars,
    outputHead, outputHeadTruncated: outputHead.length < result.totalOutputChars,
    stdoutTail, stdoutTailTruncated: stdoutTail.length < result.totalStdoutChars,
    stderrTail, stderrTailTruncated: stderrTail.length < result.totalStderrChars,
    outputIncluded: length > 0 || head > 0, truncationScope: 'response',
    nextPollAfterMs: 0, historyRecovered: true
  };
}

class NativeClosedArchiveBackend {
  constructor() { this.state = 'active'; this.operations = 0; }
  beginOperation() {
    this.assertOpen(); this.operations++;
    let released = false;
    return () => { if (!released) { released = true; this.operations--; } };
  }
  assertOpen() { if (this.state !== 'active') throw refusal('PERMISSION_DENIED'); }
  async checkAuthorization(w = this.workspace) {
    const parent = await privateStat(this.directory, 'isDirectory', 0o700);
    if (await fs.realpath(this.directory) !== this.directory || !sameFile(parent, this.parentStat))
      throw refusal('OWNER_MAINTENANCE_UNVERIFIED');
    const expected = this.workspace;
    if (!w || !w.enabled || !w.commands || w.shell || w.desktop || w.publicReadOnly ||
        w.id !== expected.id || w.root !== expected.root || w.token !== expected.token || w.write !== expected.write ||
        !sameFile(await fs.stat(w.root), this.rootStat)) throw refusal('OWNER_JOB_ACCESS_REFUSED');
    const { verifyClosedArchiveScope } = require('./worker-owner-results.cjs');
    const verified = await verifyClosedArchiveScope(this.descriptorPath);
    if (!same(verified.pin, this.receiptPin) || verified.context.workerRuntimeInstanceId !== this.workerRuntimeInstanceId ||
        Date.parse(verified.context.deadline) !== this.deadline) throw refusal('OWNER_MAINTENANCE_UNVERIFIED');
    if (this.userConfigPath) {
      const { loadConfig } = require('./config.cjs');
      let liveList;
      try { liveList = await loadConfig(this.userConfigPath); } catch { throw refusal('OWNER_JOB_ACCESS_REFUSED'); }
      const liveWs = liveList.find(item => item.id === expected.id);
      if (!liveWs || !liveWs.enabled || !liveWs.commands || liveWs.shell || liveWs.desktop || liveWs.publicReadOnly ||
          liveWs.root !== expected.root || liveWs.token !== expected.token)
        throw refusal('OWNER_JOB_ACCESS_REFUSED');
    }
  }
  async checkWorkspace(w) {
    this.assertOpen();
    await this.checkAuthorization(w);
  }
  async allows(w, list) {
    try { if (list.length !== 1) return false; await this.checkWorkspace(w); return true; } catch { return false; }
  }
  async prepare(w) { await this.checkWorkspace(w); }
  async info() {
    await this.checkWorkspace(this.workspace);
    return { workerRuntimeInstanceId: this.workerRuntimeInstanceId, shutdownVerified: true, readOnlyRecovery: true };
  }
  description() {
    return { kind: NATIVE_ARCHIVE_KIND, experimental: true, workerRuntimeInstanceId: this.workerRuntimeInstanceId,
      authorizationExpiresAt: new Date(this.deadline).toISOString(), explicitMaintenanceHandoff: false,
      shutdownVerified: true, readOnlyRecovery: true, processSurvivesDeviceRestart: false, automaticReplay: false };
  }
  run() { throw refusal('WORKER_ARCHIVE_READ_ONLY'); }
  cancel() { throw refusal('WORKER_ARCHIVE_READ_ONLY'); }
  async listResult(w) {
    await this.prepare(w);
    const { listOwnerJobsForMcp } = require('./worker-owner-results.cjs');
    const listed = await listOwnerJobsForMcp(this.descriptorPath);
    await this.checkWorkspace(w);
    return { count: listed.jobs.length, jobs: listed.jobs, incompleteArchivedJobIds: listed.incompleteArchivedJobIds };
  }
  async getOutput(w, jobId, { tailChars, headChars, logOffset, logBytes } = {}) {
    await this.prepare(w);
    const { readOwnerJob } = require('./worker-owner-results.cjs');
    const loaded = await readOwnerJob(this.descriptorPath, jobId, { logOffset, logBytes });
    await this.checkWorkspace(w);
    return sliceArchivedOutput(loaded.result, { tailChars, headChars });
  }
  errorResult(error, readOnly) {
    const code = error?.code || error?.message || 'OWNER_JOB_UNVERIFIED';
    const result = agent.errorResult(code, { readOnly: readOnly ?? true, actionMayHaveCompleted: false });
    const domain = result.structuredContent.error;
    domain.retryable = false;
    if (String(code).startsWith('OWNER_') || String(code).startsWith('WORKER_')) {
      domain.recovery = 'Read-only post-shutdown archive recovery requires the verified closed owner receipt, original workspace authorization and untouched archive. Inspect local owner state; never replay commands.';
    }
    return result;
  }
  detach() {
    this.state = 'detached';
    return { appDetached: true };
  }
  handoff() { throw refusal('WORKER_ARCHIVE_READ_ONLY'); }
  stop() { throw refusal('WORKER_ARCHIVE_READ_ONLY'); }
}

async function attachBackend({ configPath, socketPath, expectedRuntimeInstanceId, until, cleanupReserveMs = 0 } = {}, binding, bootstrapRegistry) {
  if (process.platform !== 'linux' || process.getuid() === 0) throw refusal('PROTOTYPE_NON_ROOT_LINUX_REQUIRED');
  if (!path.isAbsolute(configPath || '') || !path.isAbsolute(socketPath || '') || !uuid.safeParse(expectedRuntimeInstanceId).success ||
      !Number.isSafeInteger(cleanupReserveMs) || cleanupReserveMs < 0 || cleanupReserveMs > 60000 ||
      typeof until !== 'string' || !Number.isSafeInteger(Date.parse(until)) || new Date(Date.parse(until)).toISOString() !== until ||
      Date.parse(until) <= Date.now() || Date.parse(until) - Date.now() > 1800000) throw refusal('WORKER_ATTACH_INVALID');
  configPath = path.resolve(configPath); socketPath = path.resolve(socketPath);
  const directory = path.dirname(configPath);
  if (socketPath !== path.join(directory, 'worker.sock')) throw refusal('WORKER_PRIVATE_IDENTITY_INVALID');
  const parentStat = await privateStat(directory, 'isDirectory', 0o700);
  if (await fs.realpath(directory) !== directory) throw refusal('WORKER_PRIVATE_IDENTITY_INVALID');
  const socketStat = await privateStat(socketPath, 'isSocket', 0o600);
  const { workspace, deadline } = await loadPrototype(configPath);
  // The independent worker must already enforce the earliest budget, even when no MCP exists.
  // Refuse an earlier outer cutoff; do not silently renew or edit worker authorization.
  if (deadline > Date.parse(until) - cleanupReserveMs || deadline <= Date.now()) throw refusal('WORKER_DEADLINE_MISMATCH');
  if (workspace.filesystemTrust && !binding && !bootstrapRegistry) throw refusal('WORKSPACE_TRUST_BACKEND_UNSUPPORTED');
  const backend = binding ? new NativeBackend() : new PrototypeBackend();
  if (workspace.filesystemTrust) backend.sharedScope = await require('./public.cjs').captureWorkspace(workspace);
  const nativeBinding = binding ? { runtimeInstanceId: expectedRuntimeInstanceId, generationId: binding.generationId } : undefined;
  Object.assign(backend, { configPath, socketPath, directory, parentStat, socketStat, workspace: Object.freeze(workspace), deadline,
    workerRuntimeInstanceId: expectedRuntimeInstanceId, rootStat: await fs.stat(workspace.root),
    client: new WorkerClient(socketPath, workspace.token, { nativeBinding }) }, binding);
  if (binding || bootstrapRegistry) {
    const scope = (binding?.registry ?? bootstrapRegistry).context;
    if (scope.workspace.id !== workspace.id || scope.workspace.root !== workspace.root ||
        scope.workspace.dev !== String(backend.rootStat.dev) || scope.workspace.ino !== String(backend.rootStat.ino) ||
        deadline !== Date.parse(scope.deadline) || require('./worker-guard.cjs').authorizationFingerprint(workspace, deadline) !== scope.authorizationHash)
      throw refusal('WORKER_IDENTITY_MISMATCH');
  }
  await backend.checkWorkspace(workspace);
  const info = await backend.info(); backend.identity = Object.freeze(info.processIdentity);
  (binding ? nativeInstances : instances).add(backend);
  return backend;
}

const attachPrototypeBackend = options => attachBackend(options);
async function attachNativeBootstrapBackend(registry) {
  if (!require('./worker-instances.cjs').isInstanceRegistry(registry)) throw refusal('WORKER_ATTACH_INVALID');
  await registry.check();
  return attachBackend({ configPath: path.join(registry.directory, 'prototype.json'),
    socketPath: path.join(registry.directory, 'worker.sock'),
    expectedRuntimeInstanceId: registry.context.workerRuntimeInstanceId, until: registry.context.deadline }, undefined, registry);
}
async function attachNativeBackend(registry, { ownerManaged = false } = {}) {
  if (!require('./worker-instances.cjs').isInstanceRegistry(registry)) throw refusal('WORKER_ATTACH_INVALID');
  const entry = (await registry.inspect()).entries.find(row => row.role === 'worker' && row.state === 'bound');
  if (!entry) throw refusal('WORKER_IDENTITY_MISMATCH');
  return attachBackend({ configPath: path.join(registry.directory, 'prototype.json'), socketPath: path.join(registry.directory, 'worker.sock'),
    expectedRuntimeInstanceId: registry.context.workerRuntimeInstanceId, until: registry.context.deadline },
  { registry, generationId: entry.generationId, invocationId: entry.observed.invocationId, identity: entry.observed.processIdentity, ownerManaged: ownerManaged === true });
}

async function attachNativeClosedArchiveBackend(descriptorPath, { userConfigPath } = {}) {
  if (process.platform !== 'linux' || process.getuid() === 0) throw refusal('PROTOTYPE_NON_ROOT_LINUX_REQUIRED');
  if (!path.isAbsolute(descriptorPath || '') || path.resolve(descriptorPath) !== descriptorPath ||
      (userConfigPath !== undefined && (typeof userConfigPath !== 'string' || !path.isAbsolute(userConfigPath) || path.resolve(userConfigPath) !== userConfigPath)))
    throw refusal('WORKER_ATTACH_INVALID');
  const directory = path.dirname(descriptorPath);
  const parentStat = await privateStat(directory, 'isDirectory', 0o700);
  if (await fs.realpath(directory) !== directory) throw refusal('WORKER_PRIVATE_IDENTITY_INVALID');
  const { verifyClosedArchiveScope } = require('./worker-owner-results.cjs');
  const verified = await verifyClosedArchiveScope(descriptorPath);
  const configPath = path.join(directory, 'prototype.json');
  const { workspace, deadline } = await loadPrototype(configPath);
  if (deadline !== Date.parse(verified.context.deadline)) throw refusal('OWNER_MAINTENANCE_UNVERIFIED');
  const backend = new NativeClosedArchiveBackend();
  Object.assign(backend, {
    descriptorPath, configPath, userConfigPath, directory, parentStat, receiptPin: verified.pin,
    workspace: Object.freeze(workspace), deadline,
    workerRuntimeInstanceId: verified.context.workerRuntimeInstanceId,
    rootStat: await fs.stat(workspace.root),
    archive: { available: true, limits: verified.limits, metaReserve: verified.metaReserve }
  });
  await backend.checkWorkspace(workspace);
  nativeArchiveInstances.add(backend);
  return backend;
}

async function startNativeProductMcp({ registry, port = 0 } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw refusal('WORKER_ATTACH_INVALID');
  const backend = await attachNativeBackend(registry, { ownerManaged: true });
  const audit = new AuditLog(path.join(backend.directory, 'mcp-audit.jsonl'));
  await audit.checkLocation([backend.workspace.root]);
  const { createApp } = require('./server.cjs');
  const bridge = createApp({ configPath: backend.configPath, audit, commandBackend: backend, getServiceDeadline: () => backend.deadline });
  let http;
  try {
    http = await new Promise((resolve, reject) => { const server = bridge.app.listen(port, '127.0.0.1', () => resolve(server)); server.once('error', reject); });
  } catch (error) { await bridge.close(); throw error; }
  return { backend, http, port: http.address().port,
    ...require('./worker-entry-lifecycle.cjs').workerEntryLifecycle({ backend, bridge, http }) };
}

async function startWorkerMcp(options) {
  const port = options?.port ?? 0;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw refusal('WORKER_ATTACH_INVALID');
  const backend = await attachPrototypeBackend(options);
  const audit = new AuditLog(path.join(backend.directory, 'mcp-audit.jsonl'));
  await audit.checkLocation([backend.workspace.root]);
  // Lazy import: the experimental wrapper never changes normal start(), bridge or lb selection.
  const { createApp } = require('./server.cjs');
  const bridge = createApp({ configPath: backend.configPath, audit, commandBackend: backend, getServiceDeadline: () => backend.deadline });
  let http;
  try {
    http = await new Promise((resolve, reject) => { const server = bridge.app.listen(port, '127.0.0.1', () => resolve(server)); server.once('error', reject); });
  } catch (error) { await bridge.close(); throw error; }
  return { backend, http, port: http.address().port,
    ...require('./worker-entry-lifecycle.cjs').workerEntryLifecycle({ backend, bridge, http }) };
}
module.exports = { attachPrototypeBackend, attachNativeBootstrapBackend, attachNativeBackend: registry => attachNativeBackend(registry),
  attachNativeClosedArchiveBackend, startNativeProductMcp, startWorkerMcp,
  isPrototypeBackend: value => instances.has(value), isNativeBackend: value => nativeInstances.has(value),
  isNativeClosedArchiveBackend: value => nativeArchiveInstances.has(value),
  verifyWorkerStopped, KIND, NATIVE_KIND, NATIVE_ARCHIVE_KIND, HANDOFF_SEMANTICS, HANDOFF_ERRORS };
