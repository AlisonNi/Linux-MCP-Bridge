'use strict';
const { captureWorkspace, workspaceWorkerAllowed, workspaceTrustKey } = require('./public.cjs');
// Explicitly local-only prototype. Never selected by the normal server/bridge entrypoints.
const fs = require('node:fs/promises');
const { readProcText } = require('./worker-proc.cjs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { z } = require('zod');
const { normalizeConfig, matchWorkspace } = require('./config.cjs');
const { Jobs, LIMITS } = require('./jobs.cjs');
const { JobArchive } = require('./job-archive.cjs');
const { openCommandSubmissions } = require('./worker-command-submissions.cjs');
const { AuditLog } = require('./audit.cjs');
const agent = require('./agent.cjs');
const { outputSchema } = require('./tool-schemas.cjs');
const MARKER = 'isolated-worker-v1';
async function processIdentity(pid = process.pid) {
  const statPath = '/proc/' + pid + '/stat';
  // Retain the historical non-numeric internal-call behavior (for example self).
  const stat = /^\/proc\/[1-9]\d*\/stat$/.test(statPath) ? await readProcText(statPath) : await fs.readFile(statPath, 'utf8');
  const fields = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
  return { pid, bootId: (await readProcText('/proc/sys/kernel/random/boot_id')).trim(), startTime: fields[19], state: fields[0] };
}
const jobId = z.string().min(1).max(80);
const submissionIdentity = { runtimeInstanceId: z.string().uuid(), submissionId: z.string().uuid() };
const runArguments = z.object({ command: z.string().min(1).max(LIMITS.maxCommandChars), cwd: z.string().default('.'),
  timeoutSeconds: z.number().int().min(1).max(600).default(60), waitMs: z.number().int().min(0).max(10000).default(0) }).strict();
const activeJobRowsSchema = z.array(z.object({
  jobId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  status: z.enum(['running', 'stopping'])
}).strict()).max(LIMITS.maxRunning).refine(rows => new Set(rows.map(row => row.jobId)).size === rows.length);
const schemas = {
  info: z.object({}).strict(), list: z.object({}).strict(),
  'active-jobs': z.object({}).strict(),
  run: runArguments,
  'submit-command': runArguments.extend(submissionIdentity),
  'command-submission': z.object(submissionIdentity).strict(),
  output: z.object({ jobId, tailChars: z.number().int().min(0).max(65536).optional(), headChars: z.number().int().min(0).max(4096).optional(),
    waitMs: z.number().int().min(0).max(10000).default(0), logOffset: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
    logBytes: z.number().int().min(4).max(65536).optional() }).strict(),
  cancel: z.object({ jobId }).strict(), stop: z.object({ reason: z.enum(['stop', 'panic']).default('stop') }).strict()
};
const nativeBindingSchema = z.object({ runtimeInstanceId: z.string().uuid(), generationId: z.string().uuid() }).strict();
const requestSchema = z.object({ action: z.enum(Object.keys(schemas)), arguments: z.record(z.unknown()).default({}),
  nativeBinding: nativeBindingSchema.optional() }).strict();
const effectfulActions = new Set(['run', 'cancel', 'stop', 'submit-command']);
async function loadPrototype(file) {
  const invalid = check => Object.assign(new Error('PROTOTYPE_CONFIG_INVALID'), { code: 'PROTOTYPE_CONFIG_INVALID',
    privateState: Object.freeze({ kind: 'CONFIG', check }) });
  const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = require('node:fs').constants;
  const handle = await fs.open(file, O_RDONLY | O_NOFOLLOW | O_NONBLOCK).catch(error => {
    if (error.code === 'ELOOP') throw invalid('TYPE');
    throw error;
  });
  let data;
  try {
    const before = await handle.stat({ bigint: true });
    if (!before.isFile()) throw invalid('TYPE');
    if ((before.mode & 0o077n) || before.uid !== BigInt(process.getuid()) || before.nlink > 1n) throw invalid('ATTRIBUTES');
    if (before.size > 65536n) throw invalid('SIZE');
    const buffer = Buffer.alloc(65537);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null);
      if (!bytesRead) break;
      length += bytesRead;
    }
    const after = await handle.stat({ bigint: true });
    // Atomic replacement may unlink the opened inode, but the contents of
    // that inode must remain stable. An in-place edit never authorizes E2.
    if (BigInt(length) !== before.size || before.size !== after.size || before.mtimeNs !== after.mtimeNs ||
        before.mode !== after.mode || before.uid !== after.uid || after.nlink > 1n ||
        (before.ctimeNs !== after.ctimeNs && after.nlink !== 0n)) throw invalid('CHANGED');
    data = JSON.parse(buffer.subarray(0, length).toString('utf8'));
  } finally { await handle.close(); }
  if (data.prototype?.mode !== MARKER || typeof data.prototype.deadline !== 'string') throw new Error('PROTOTYPE_OPT_IN_REQUIRED');
  const deadline = Date.parse(data.prototype.deadline);
  if (!Number.isFinite(deadline) || new Date(deadline).toISOString() !== data.prototype.deadline) throw new Error('PROTOTYPE_CONFIG_INVALID');
  const list = await normalizeConfig(data, () => fs.realpath(path.dirname(file)), { allowSharedWorkspace: true });
  if (list.length !== 1 || list[0].publicReadOnly || list[0].shell || list[0].desktop) throw new Error('PROTOTYPE_SANDBOX_ONLY');
  return { workspace: list[0], deadline };
}
async function startPrototype(configPath, { runtimeInstanceId = crypto.randomUUID(), verifyStartup, checkExecution, submissionScope } = {}) {
  if (checkExecution !== undefined && typeof checkExecution !== 'function') throw new Error('PROTOTYPE_EXECUTION_CHECK_INVALID');
  if (verifyStartup !== undefined && typeof verifyStartup !== 'function') throw new Error('PROTOTYPE_STARTUP_CHECK_INVALID');
  if (!z.string().uuid().safeParse(runtimeInstanceId).success) throw new Error('PROTOTYPE_RUNTIME_ID_INVALID');
  if (process.platform !== 'linux' || process.getuid() === 0) throw new Error('PROTOTYPE_NON_ROOT_LINUX_REQUIRED');
  configPath = path.resolve(configPath);
  const directory = path.dirname(configPath), st = await fs.lstat(directory);
  if (!st.isDirectory() || st.isSymbolicLink() || (st.mode & 0o077) || st.uid !== process.getuid() || await fs.realpath(directory) !== directory)
    throw new Error('PROTOTYPE_PRIVATE_DIRECTORY_REQUIRED');
  const { workspace, deadline } = await loadPrototype(configPath);
  if (!workspaceWorkerAllowed(workspace) || (workspace.filesystemTrust && !submissionScope) || deadline <= Date.now() || deadline - Date.now() > 3600000) throw new Error('PROTOTYPE_AUTHORIZATION_INVALID');
  const sharedScope = workspace.filesystemTrust ? await captureWorkspace(workspace) : null;
  const socketPath = path.join(directory, 'worker.sock');
  if (Buffer.byteLength(socketPath) > 100) throw new Error('PROTOTYPE_SOCKET_PATH_LIMIT');
  try { await fs.lstat(socketPath); throw new Error('PROTOTYPE_SOCKET_EXISTS'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const audit = new AuditLog(path.join(directory, 'worker-audit.jsonl'));
  await audit.checkLocation([workspace.root]);
  const identity = await processIdentity(), rootIdentity = await fs.stat(workspace.root);
  if (verifyStartup) await verifyStartup({ workspace, deadline, rootIdentity, runtimeInstanceId });
  const submissions = submissionScope && openCommandSubmissions(directory, { ...submissionScope, runtimeInstanceId });
  const archive = new JobArchive(path.join(directory, 'jobs')); archive.initialize([workspace.root]);
  let stopping = false, stopPromise, checking = false, inFlight = 0;
  const assertExecution = () => {
    if (checkExecution) { try { if (checkExecution() !== true) throw new Error('DENIED'); } catch { throw new Error('PERMISSION_DENIED'); } }
  };
  const jobs = new Jobs((event, job) => {
    audit.record({ event, workspaceId: job.workspaceId, jobId: job.id,
      outcome: job.done ? job.reason || 'exit_' + job.exitCode : null }).catch(() => {});
  }, { archive, runtimeInstanceId, privateStateDirectories: [directory], snapshotValidator: s => outputSchema('get_command_output').safeParse(s).success,
    beforeSpawn: () => { if (stopping || Date.now() >= deadline) throw new Error('PERMISSION_DENIED'); assertExecution(); } });
  const active = async () => {
    if (stopping || Date.now() >= deadline) throw new Error('PERMISSION_DENIED');
    assertExecution();
    const current = await loadPrototype(configPath), w = current.workspace;
    const rootNow = await fs.stat(w.root);
    if (current.deadline !== deadline || !workspaceWorkerAllowed(w) || workspaceTrustKey(w) !== workspaceTrustKey(workspace) || w.id !== workspace.id || w.root !== workspace.root || w.token !== workspace.token || w.write !== workspace.write ||
        rootNow.dev !== rootIdentity.dev || rootNow.ino !== rootIdentity.ino)
      throw new Error('PERMISSION_DENIED');
    await sharedScope?.verifyAcl();
    if (stopping || Date.now() >= deadline) throw new Error('PERMISSION_DENIED');
    assertExecution();
    return w;
  };
  const submissionOutput = async (current, submissionId, id) => {
    try {
      const result = await jobs.getOutput(current, id, {}, { prune: false });
      if (result.sourceRuntimeInstanceId !== runtimeInstanceId) throw new Error('WORKER_IDENTITY_MISMATCH');
      return result;
    }
    catch (error) {
      await active();
      if (!/^(JOB_INTERRUPTED|JOB_NOT_FOUND)\b/.test(error.message)) throw error;
      throw Object.assign(new Error('JOB_INTERRUPTED: no confirmed command outcome'), {
        details: { submissionId, jobId: id }, actionMayHaveCompleted: true
      });
    }
  };
  const server = http.createServer(async (req, res) => {
    const requestId = crypto.randomUUID(); let action, submitted;
    const send = (status, body) => { if (!res.destroyed && !res.headersSent) res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body)); };
    try {
      if (req.method !== 'POST' || req.url !== '/rpc' || req.headers.origin) return send(404, { error: { code: 'NOT_FOUND' } });
      const w = await active(), token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
      if (!matchWorkspace([w], token)) return send(404, { error: { code: 'NOT_FOUND' } });
      if (inFlight >= 8) return send(429, { error: { code: 'BUSY' } });
      inFlight++;
      try {
        let bytes = 0; const chunks = [];
        for await (const chunk of req) { bytes += chunk.length; if (bytes > 65536) throw new Error('INVALID_ARGUMENT: request too large'); chunks.push(chunk); }
        const parsed = requestSchema.safeParse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        if (!parsed.success) throw new Error('INVALID_ARGUMENT: action and arguments required');
        action = parsed.data.action;
        const binding = parsed.data.nativeBinding;
        if (binding && (!submissions || binding.runtimeInstanceId !== runtimeInstanceId || binding.generationId !== submissionScope.generationId))
          throw Object.assign(new Error('WORKER_IDENTITY_MISMATCH'), { actionMayHaveCompleted: false });
        if (!w.commands && ['run', 'submit-command', 'cancel'].includes(action))
          throw new Error('PERMISSION_DENIED');
        const submit = action === 'submit-command', lookup = action === 'command-submission';
        if ((submit || lookup) && !submissions) throw new Error('INVALID_ARGUMENT: action requires Native Worker');
        const args = schemas[action].safeParse(parsed.data.arguments);
        if (!args.success) throw new Error('INVALID_ARGUMENT: inspect the local prototype schema');
        const current = await active();
        if (action === 'active-jobs') {
          // Read the in-memory queue directly. The ordinary list also prepares
          // and prunes the archive, which is unnecessary for this snapshot.
          if (stopping || Date.now() >= deadline || jobs.starting) throw new Error('BUSY');
          assertExecution();
          const rows = jobs.running().filter(job => job.workspaceId === current.id && job.workspaceRoot === current.root)
            .map(job => ({ jobId: job.id, status: job.reason ? 'stopping' : 'running' }));
          return send(200, { result: { runtimeInstanceId, workspaceId: current.id, root: current.root,
            deadline: new Date(deadline).toISOString(), processIdentity: identity, jobs: activeJobRowsSchema.parse(rows) }, requestId });
        }
        const auditTool = 'worker_' + action.replaceAll('-', '_');
        try { await audit.record({ event: 'worker.requested', workspaceId: current.id, tool: auditTool, requestId }); }
        catch (error) {
          if (submit || lookup) throw Object.assign(new Error('AUDIT_UNAVAILABLE'), { actionMayHaveCompleted: false });
          throw error;
        }
        if (!submit && !lookup) await jobs.prepare(current);
        let result;
        if (action === 'info') result = { prototype: MARKER, runtimeInstanceId, workspaceId: workspace.id, root: workspace.root,
          processIdentity: identity, deadline: new Date(deadline).toISOString(), processSurvivesControllerDisconnect: true,
          processSurvivesDeviceRestart: false, automaticReplay: false, commandMode: current.commandMode,
          ...(submissions ? { nativeCommandGenerationId: submissionScope.generationId } : {}),
          resultArchive: { available: archive.available, limits: archive.limits, metaReserve: archive.metaReserve } };
        if (action === 'run') result = await jobs.run(current, args.data.command, args.data);
        if (submit || lookup) {
          const { runtimeInstanceId: expectedRuntime, submissionId } = args.data;
          const scoped = await active();
          const record = submit ? submissions.reserve(expectedRuntime, submissionId, args.data) : submissions.read(expectedRuntime, submissionId);
          if (!record) throw new Error('JOB_NOT_FOUND');
          result = record.fresh ? await jobs.run(scoped, args.data.command, args.data, { jobId: record.jobId, authorize: active }) :
            await submissionOutput(scoped, submissionId, record.jobId);
          if (submit) {
            submitted = { submissionId, jobId: record.jobId };
            if (!record.fresh) result.nextAction = result.completed ? 'inspect_result' : 'get_command_output';
          }
          await active();
        }
        if (action === 'output') result = await jobs.getOutput(current, args.data.jobId, args.data);
        if (action === 'cancel') result = jobs.cancel(current.id, args.data.jobId, current.root);
        if (action === 'list') { const list = jobs.list(current.id, current.root); result = { count: list.length, jobs: list, incompleteArchivedJobIds: jobs.incomplete(current) }; }
        if (action === 'stop') result = { stopping: true, reason: args.data.reason };
        try { await audit.record({ event: 'worker.ok', workspaceId: current.id, tool: auditTool, requestId, jobId: result.jobId || null }); }
        catch (error) {
          if (!submitted) throw error;
          await active();
          throw new Error('AUDIT_UNAVAILABLE');
        }
        if (submit || lookup) await active();
        send(200, { result, requestId });
        if (action === 'stop') void stop(args.data.reason === 'panic' ? 'panic' : 'bridge_stopped').catch(() => {});
      } finally { inFlight--; }
    } catch (error) {
      const readOnly = !effectfulActions.has(action);
      const message = error instanceof SyntaxError ? 'INVALID_ARGUMENT: valid JSON required' : error.message;
      const result = agent.errorResult(message, { readOnly, actionMayHaveCompleted: submitted ? true : error.actionMayHaveCompleted,
        details: message === 'AUDIT_UNAVAILABLE' && submitted ? submitted : error.details });
      send(200, { ...result.structuredContent, requestId });
    }
  });
  server.requestTimeout = 15000; server.headersTimeout = 5000; server.keepAliveTimeout = 1000;
  let timer;
  const stop = (reason = 'bridge_stopped') => {
    if (stopPromise) return stopPromise;
    stopping = true; clearInterval(timer); jobs.killAll(reason);
    stopPromise = (async () => {
      const idle = await jobs.waitIdle();
      server.closeIdleConnections();
      await new Promise(resolve => server.close(resolve));
      if (!jobs.hasRunning()) archive.close();
      await audit.record({ event: 'worker.stopped', outcome: reason }).catch(() => {});
      if (!idle || jobs.hasRunning()) throw new Error('WORKER_STOP_UNVERIFIED');
      // A receipt plus independently checked process exit is required; the RPC ACK alone is insufficient.
      const receipt = { prototype: MARKER, runtimeInstanceId, processIdentity: identity, workspaceId: workspace.id,
        deadline: new Date(deadline).toISOString(), reason, jobsIdle: true, jobs: jobs.list(workspace.id, workspace.root).map(job => ({
          jobId: job.jobId, completed: job.completed, status: job.status, exitCode: job.exitCode, signal: job.signal, reason: job.reason })) };
      await fs.writeFile(path.join(directory, 'worker-stopped.json'), JSON.stringify(receipt), { mode: 0o600, flag: 'wx' });
    })();
    return stopPromise;
  };
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(socketPath, resolve); });
    await fs.chmod(socketPath, 0o600);
    timer = setInterval(async () => {
      if (checking || stopping) return; checking = true;
      try {
        if (Date.now() >= deadline) { void stop('expired').catch(() => {}); return; }
        try { await active(); }
        catch { void stop(Date.now() >= deadline ? 'expired' : 'revoked').catch(() => {}); return; }
        archive.cleanup();
      } catch { void stop('archive_unavailable').catch(() => {}); }
      finally { checking = false; }
    }, 250);
    timer.unref();
    await audit.record({ event: 'worker.started' });
  } catch (error) { await stop('startup_failed'); throw error; }
  return { socketPath, jobs, runtimeInstanceId, stop };
}

class WorkerClient {
  constructor(socketPath, token, { requestTimeoutMs = 15000, nativeBinding } = {}) {
    if (!Number.isInteger(requestTimeoutMs) || requestTimeoutMs < 100 || requestTimeoutMs > 15000)
      throw new Error('WORKER_CLIENT_TIMEOUT_INVALID');
    this.socketPath = socketPath; this.token = token; this.requestTimeoutMs = requestTimeoutMs;
    this.nativeBinding = nativeBinding === undefined ? undefined : Object.freeze(nativeBindingSchema.parse(nativeBinding));
  }
  call(action, args = {}) {
    const data = JSON.stringify({ action, arguments: args, nativeBinding: this.nativeBinding });
    return new Promise((resolve, reject) => {
      let request, response, timer, settled = false;
      const effectful = effectfulActions.has(action);
      const finish = (error, result) => {
        if (settled) return;
        settled = true; clearTimeout(timer);
        if (error) { response?.destroy(); request?.destroy(); reject(error); }
        else resolve(result);
      };
      const fail = code => {
        const error = new Error(code); error.code = code;
        error.actionMayHaveCompleted = effectful;
        if (action === 'submit-command') error.details = { submissionId: args.submissionId };
        finish(error);
      };
      // Total request budget, including trickling responses; never cancel/replay the job.
      timer = setTimeout(() => fail('WORKER_TIMEOUT_UNCERTAIN'), this.requestTimeoutMs);
      try {
        request = http.request({ socketPath: this.socketPath, path: '/rpc', method: 'POST', agent: false,
        headers: { Authorization: 'Bearer ' + this.token, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, incoming => {
        response = incoming;
        let size = 0; const chunks = [];
        response.on('data', chunk => { size += chunk.length; if (size > 2 * 1024 * 1024) fail('WORKER_RESPONSE_UNCERTAIN'); else chunks.push(chunk); });
        response.on('error', () => fail('WORKER_RESPONSE_UNCERTAIN'));
        response.on('end', () => {
          if (settled) return;
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            if (body?.error && typeof body.error.code === 'string') {
              const domain = body.error, error = new Error(domain.code); error.code = domain.code;
              error.actionMayHaveCompleted = typeof domain.actionMayHaveCompleted === 'boolean'
                ? domain.actionMayHaveCompleted : effectful && domain.code !== 'NOT_FOUND';
              for (const name of ['category', 'recovery']) if (typeof domain[name] === 'string') error[name] = domain[name];
              if (typeof domain.retryable === 'boolean') error.retryable = domain.retryable;
              const requestId = body.requestId ?? domain.requestId;
              if (typeof requestId === 'string') error.requestId = requestId;
              error.details = domain.details;
              return finish(error);
            }
            if (response.statusCode !== 200 || !body?.result || typeof body.result !== 'object') return fail('WORKER_RESPONSE_UNCERTAIN');
            finish(null, body.result);
          } catch { fail('WORKER_RESPONSE_UNCERTAIN'); }
        });
      });
        request.on('error', () => fail('WORKER_CONNECTION_UNCERTAIN'));
        request.end(data);
      } catch { fail('WORKER_CONNECTION_UNCERTAIN'); }
    });
  }
}
if (require.main === module) startPrototype(process.argv[2]).then(worker => {
  console.log(JSON.stringify({ ready: true, prototype: MARKER, runtimeInstanceId: worker.runtimeInstanceId }));
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => worker.stop().then(() => process.exit(0), () => process.exit(1)));
}).catch(() => { console.error('WORKER_PROTOTYPE_START_REFUSED'); process.exitCode = 1; });
module.exports = { startPrototype, WorkerClient, MARKER, loadPrototype, processIdentity, activeJobRowsSchema };
