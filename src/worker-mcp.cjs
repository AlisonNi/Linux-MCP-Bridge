'use strict';
// Opt-in local acceptance only. No environment/config switch selects this backend in start()/lb.
const fs = require('node:fs/promises');
const path = require('node:path');
const { z } = require('zod');
const { WorkerClient, MARKER, loadPrototype, processIdentity } = require('./worker-prototype.cjs');
const { outputSchema } = require('./tool-schemas.cjs');
const { AuditLog } = require('./audit.cjs');
const agent = require('./agent.cjs');
const KIND = 'isolated-worker-mcp-v1';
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
const uuid = z.string().uuid();
const identitySchema = z.object({ pid: z.number().int().positive(), bootId: uuid, startTime: z.string().regex(/^\d+$/) }).passthrough();
const infoSchema = z.object({ prototype: z.literal(MARKER), runtimeInstanceId: uuid, workspaceId: z.string(), root: z.string(),
  deadline: z.string().datetime(), processIdentity: identitySchema, commandMode: z.literal('sandbox'),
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
  constructor() { this.state = 'active'; this.operations = 0; instances.add(this); }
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
    if (current.deadline !== this.deadline || !w || !w.enabled || !w.commands || w.shell || w.desktop || w.publicReadOnly ||
        w.id !== expected.id || w.root !== expected.root || w.token !== expected.token || w.write !== expected.write ||
        current.workspace.id !== expected.id || current.workspace.root !== expected.root || current.workspace.token !== expected.token ||
        !current.workspace.enabled || !current.workspace.commands || current.workspace.write !== expected.write ||
        !sameFile(await fs.stat(w.root), this.rootStat)) throw refusal('PERMISSION_DENIED');
  }
  async allows(w, list) {
    try { if (list.length !== 1) return false; await this.checkWorkspace(w); return true; } catch { return false; }
  }
  async info({ requestTimeoutMs } = {}) {
    await this.privateSocket();
    const client = requestTimeoutMs === undefined ? this.client : new WorkerClient(this.socketPath, this.workspace.token, { requestTimeoutMs });
    const parsed = infoSchema.safeParse(await client.call('info'));
    if (!parsed.success) throw refusal('WORKER_RESPONSE_UNCERTAIN');
    const info = parsed.data;
    if (info.workspaceId !== this.workspace.id || info.root !== this.workspace.root || info.runtimeInstanceId !== this.workerRuntimeInstanceId ||
        Date.parse(info.deadline) !== this.deadline || (this.identity && !sameProcess(info.processIdentity, this.identity)))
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

async function attachPrototypeBackend({ configPath, socketPath, expectedRuntimeInstanceId, until, cleanupReserveMs = 0 } = {}) {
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
  const backend = new PrototypeBackend();
  Object.assign(backend, { configPath, socketPath, directory, parentStat, socketStat, workspace: Object.freeze(workspace), deadline,
    workerRuntimeInstanceId: expectedRuntimeInstanceId, rootStat: await fs.stat(workspace.root), client: new WorkerClient(socketPath, workspace.token) });
  await backend.checkWorkspace(workspace);
  const info = await backend.info(); backend.identity = Object.freeze(info.processIdentity);
  return backend;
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
  let stopping, handingOff, httpClosing, resolveCompletion, rejectCompletion;
  const completion = new Promise((resolve, reject) => { resolveCompletion = resolve; rejectCompletion = reject; });
  completion.catch(() => {}); // Still reject for local observers; never an unhandled timer rejection.
  const closeHttp = () => {
    clearTimeout(timer);
    return httpClosing ||= (async () => { http.closeAllConnections(); await new Promise(resolve => http.close(resolve)); })();
  };
  const finish = mode => {
    if (mode !== 'handoff') {
      // Terminal actions must start even if a maintenance handoff is awaiting I/O.
      stopping ||= (async () => {
        try { return await (mode === 'panic' ? bridge.panicPrototype() : bridge.close()); }
        finally { await closeHttp(); }
      })();
      stopping.then(resolveCompletion, rejectCompletion);
      return stopping;
    }
    if (stopping) return Promise.reject(refusal(HANDOFF_ERRORS.OVERRIDDEN));
    handingOff ||= (async () => {
      try {
        const result = await bridge.handoffForMaintenance();
        if (stopping) { await stopping; throw refusal(HANDOFF_ERRORS.OVERRIDDEN); }
        return result;
      }
      catch (error) { await finish('stop'); throw error; }
      finally { await closeHttp(); }
    })();
    handingOff.then(resolveCompletion, rejectCompletion);
    return handingOff;
  };
  // Deadline is not a handoff: normal close still requires independently verified worker shutdown.
  const timer = setTimeout(() => { void finish('stop').catch(() => {}); }, Math.max(1, backend.deadline - Date.now()));
  timer.unref();
  return { backend, http, completion, port: http.address().port, stop: () => finish('stop'), panic: () => finish('panic'), maintenanceHandoff: () => finish('handoff') };
}
module.exports = { attachPrototypeBackend, startWorkerMcp, isPrototypeBackend: value => instances.has(value), verifyWorkerStopped, KIND, HANDOFF_SEMANTICS, HANDOFF_ERRORS };
