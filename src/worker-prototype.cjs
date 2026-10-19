'use strict';
// Explicitly local-only prototype. Not imported by server/bridge, not a system service.
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { z } = require('zod');
const { loadConfig, matchWorkspace } = require('./config.cjs');
const { Jobs, LIMITS } = require('./jobs.cjs');
const { JobArchive } = require('./job-archive.cjs');
const { AuditLog } = require('./audit.cjs');
const agent = require('./agent.cjs');
const { outputSchema } = require('./tool-schemas.cjs');
const MARKER = 'isolated-worker-v1';
const jobId = z.string().min(1).max(80);
const schemas = {
  info: z.object({}).strict(), list: z.object({}).strict(),
  run: z.object({ command: z.string().min(1).max(LIMITS.maxCommandChars), cwd: z.string().default('.'),
    timeoutSeconds: z.number().int().min(1).max(600).default(60), waitMs: z.number().int().min(0).max(10000).default(0) }).strict(),
  output: z.object({ jobId, tailChars: z.number().int().min(0).max(65536).optional(), headChars: z.number().int().min(0).max(4096).optional(),
    waitMs: z.number().int().min(0).max(10000).default(0), logOffset: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
    logBytes: z.number().int().min(4).max(65536).optional() }).strict(),
  cancel: z.object({ jobId }).strict(), stop: z.object({ reason: z.enum(['stop', 'panic']).default('stop') }).strict()
};
const requestSchema = z.object({ action: z.enum(Object.keys(schemas)), arguments: z.record(z.unknown()).default({}) }).strict();
async function loadPrototype(file) {
  const st = await fs.lstat(file);
  if (!st.isFile() || st.isSymbolicLink() || st.size > 65536 || (st.mode & 0o077) || st.uid !== process.getuid()) throw new Error('PROTOTYPE_CONFIG_INVALID');
  const data = JSON.parse(await fs.readFile(file, 'utf8'));
  if (data.prototype?.mode !== MARKER || typeof data.prototype.deadline !== 'string') throw new Error('PROTOTYPE_OPT_IN_REQUIRED');
  const deadline = Date.parse(data.prototype.deadline);
  if (!Number.isFinite(deadline) || new Date(deadline).toISOString() !== data.prototype.deadline) throw new Error('PROTOTYPE_CONFIG_INVALID');
  const list = await loadConfig(file);
  if (list.length !== 1 || list[0].publicReadOnly || list[0].shell || list[0].desktop) throw new Error('PROTOTYPE_SANDBOX_ONLY');
  return { workspace: list[0], deadline };
}
async function startPrototype(configPath) {
  if (process.platform !== 'linux' || process.getuid() === 0) throw new Error('PROTOTYPE_NON_ROOT_LINUX_REQUIRED');
  configPath = path.resolve(configPath);
  const directory = path.dirname(configPath), st = await fs.lstat(directory);
  if (!st.isDirectory() || st.isSymbolicLink() || (st.mode & 0o077) || st.uid !== process.getuid() || await fs.realpath(directory) !== directory)
    throw new Error('PROTOTYPE_PRIVATE_DIRECTORY_REQUIRED');
  const { workspace, deadline } = await loadPrototype(configPath);
  if (!workspace.enabled || !workspace.commands || deadline <= Date.now() || deadline - Date.now() > 3600000) throw new Error('PROTOTYPE_AUTHORIZATION_INVALID');
  const socketPath = path.join(directory, 'worker.sock');
  if (Buffer.byteLength(socketPath) > 100) throw new Error('PROTOTYPE_SOCKET_PATH_LIMIT');
  try { await fs.lstat(socketPath); throw new Error('PROTOTYPE_SOCKET_EXISTS'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const audit = new AuditLog(path.join(directory, 'worker-audit.jsonl'));
  await audit.checkLocation([workspace.root]);
  const archive = new JobArchive(path.join(directory, 'jobs')); archive.initialize([workspace.root]);
  const runtimeInstanceId = crypto.randomUUID();
  let stopping = false, stopPromise, checking = false, inFlight = 0;
  const jobs = new Jobs((event, job) => {
    audit.record({ event, workspaceId: job.workspaceId, jobId: job.id,
      outcome: job.done ? job.reason || 'exit_' + job.exitCode : null }).catch(() => {});
  }, { archive, runtimeInstanceId, privateStateDirectories: [directory], snapshotValidator: s => outputSchema('get_command_output').safeParse(s).success,
    beforeSpawn: () => { if (stopping || Date.now() >= deadline) throw new Error('PERMISSION_DENIED'); } });
  const active = async () => {
    if (stopping || Date.now() >= deadline) throw new Error('PERMISSION_DENIED');
    const current = await loadPrototype(configPath), w = current.workspace;
    if (current.deadline !== deadline || !w.enabled || !w.commands || w.id !== workspace.id || w.root !== workspace.root || w.token !== workspace.token)
      throw new Error('PERMISSION_DENIED');
    return w;
  };
  const server = http.createServer(async (req, res) => {
    const requestId = crypto.randomUUID(); let action;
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
        const args = schemas[action].safeParse(parsed.data.arguments);
        if (!args.success) throw new Error('INVALID_ARGUMENT: inspect the local prototype schema');
        const current = await active();
        await audit.record({ event: 'worker.requested', workspaceId: current.id, tool: 'worker_' + action, requestId });
        await jobs.prepare(current);
        let result;
        if (action === 'info') result = { prototype: MARKER, runtimeInstanceId, deadline: new Date(deadline).toISOString(), processSurvivesControllerDisconnect: true,
          processSurvivesDeviceRestart: false, automaticReplay: false, commandMode: 'sandbox' };
        if (action === 'run') result = await jobs.run(current, args.data.command, args.data);
        if (action === 'output') result = await jobs.getOutput(current, args.data.jobId, args.data);
        if (action === 'cancel') result = jobs.cancel(current.id, args.data.jobId, current.root);
        if (action === 'list') { const list = jobs.list(current.id, current.root); result = { count: list.length, jobs: list, incompleteArchivedJobIds: jobs.incomplete(current) }; }
        if (action === 'stop') result = { stopping: true, reason: args.data.reason };
        await audit.record({ event: 'worker.ok', workspaceId: current.id, tool: 'worker_' + action, requestId, jobId: result.jobId || null });
        send(200, { result, requestId });
        if (action === 'stop') void stop(args.data.reason === 'panic' ? 'panic' : 'bridge_stopped').catch(() => {});
      } finally { inFlight--; }
    } catch (error) {
      const readOnly = !['run', 'cancel', 'stop'].includes(action);
      const message = error instanceof SyntaxError ? 'INVALID_ARGUMENT: valid JSON required' : error.message;
      const result = agent.errorResult(message, { readOnly, details: error.details });
      send(200, { ...result.structuredContent, requestId });
    }
  });
  server.requestTimeout = 15000; server.headersTimeout = 5000; server.keepAliveTimeout = 1000;
  let timer;
  const stop = (reason = 'bridge_stopped') => {
    if (stopPromise) return stopPromise;
    stopping = true; clearInterval(timer); jobs.killAll(reason);
    stopPromise = (async () => {
      await jobs.waitIdle();
      server.closeIdleConnections();
      await new Promise(resolve => server.close(resolve));
      if (!jobs.hasRunning()) archive.close();
      await audit.record({ event: 'worker.stopped', outcome: reason }).catch(() => {});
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
        if (jobs.hasRunning()) { try { await active(); } catch { void stop('revoked').catch(() => {}); } }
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
  constructor(socketPath, token) { this.socketPath = socketPath; this.token = token; }
  call(action, args = {}) {
    const data = JSON.stringify({ action, arguments: args });
    return new Promise((resolve, reject) => {
      const fail = code => {
        const error = new Error(code); error.code = code;
        error.actionMayHaveCompleted = ['run', 'cancel', 'stop'].includes(action); reject(error);
      };
      const request = http.request({ socketPath: this.socketPath, path: '/rpc', method: 'POST', agent: false,
        headers: { Authorization: 'Bearer ' + this.token, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, response => {
        let size = 0; const chunks = [];
        response.on('data', chunk => { size += chunk.length; if (size > 2 * 1024 * 1024) response.destroy(); else chunks.push(chunk); });
        response.on('error', () => fail('WORKER_RESPONSE_UNCERTAIN'));
        response.on('end', () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            if (body.error || response.statusCode !== 200) {
              const error = new Error(body.error?.code || 'WORKER_ERROR'); error.code = error.message;
              error.actionMayHaveCompleted = body.error?.actionMayHaveCompleted ?? false; error.details = body.error?.details;
              return reject(error);
            }
            if (!body.result || typeof body.result !== 'object') return fail('WORKER_RESPONSE_UNCERTAIN');
            resolve(body.result);
          } catch { fail('WORKER_RESPONSE_UNCERTAIN'); }
        });
      });
      request.setTimeout(15000, () => request.destroy());
      request.on('error', () => fail('WORKER_CONNECTION_UNCERTAIN'));
      request.end(data);
    });
  }
}
if (require.main === module) startPrototype(process.argv[2]).then(worker => {
  console.log(JSON.stringify({ ready: true, prototype: MARKER, runtimeInstanceId: worker.runtimeInstanceId }));
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => worker.stop().finally(() => process.exit(0)));
}).catch(() => { console.error('WORKER_PROTOTYPE_START_REFUSED'); process.exitCode = 1; });
module.exports = { startPrototype, WorkerClient, MARKER };
