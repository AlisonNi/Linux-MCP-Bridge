'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes, randomUUID } = require('node:crypto');
const { createApp, start } = require('../src/server.cjs');
const { archiveWorkspaceKey } = require('../src/job-archive.cjs');
const { attachNativeBackend, attachNativeClosedArchiveBackend, isNativeBackend, isNativeClosedArchiveBackend, isPrototypeBackend } = require('../src/worker-mcp.cjs');
const { hostOwnerSession } = require('../src/worker-owner-host.cjs');
const { WorkerClient } = require('../src/worker-prototype.cjs');
const { mcpClient } = require('../scripts/worker-mcp-check.cjs');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { nativeProductFixture } = require('./fixtures/worker-native-product-fixture.cjs');

async function frontends(t) {
  const f = await startupFixture(t, 'unified-v2', 90000);
  const apps = [];
  t.after(async () => { for (const app of apps) await app.close(); });
  const result = await f.startup().start();
  assert.equal(result.status, 'verified', JSON.stringify(result));
  const open = async audit => {
    const backend = await attachNativeBackend(f.registry);
    const app = createApp({ configPath: backend.configPath, commandBackend: backend, audit });
    let server, closing;
    const close = () => closing ||= (async () => {
      try { return await app.close(); }
      finally {
        if (server) {
          server.closeAllConnections();
          await new Promise(resolve => server.close(resolve));
        }
      }
    })();
    apps.push({ close });
    server = await new Promise((resolve, reject) => {
      const http = app.app.listen(0, '127.0.0.1', () => resolve(http));
      http.once('error', reject);
    });
    const port = server.address().port;
    return { backend, close, client: await mcpClient(port, f.workspace.token), port };
  };
  return { f, open };
}

test('Native app injection preserves the job across MCP reconnect and app detach', { timeout: 45000 }, async t => {
  const { f, open } = await frontends(t);
  const audit = { record: async () => {} };
  const a = await open(audit);
  const options = { configPath: a.backend.configPath, commandBackend: a.backend, audit };
  assert.equal(isNativeBackend(a.backend), true);
  assert.equal(isPrototypeBackend(a.backend), false);
  await assert.rejects(attachNativeBackend({ ...f.registry }), /WORKER_ATTACH_INVALID/);
  assert.throws(() => createApp({ ...options, commandBackend: { ...a.backend } }), /WORKER_BACKEND_OPT_IN_INVALID/);
  assert.throws(() => createApp({ ...options, publicIngress: true }), /WORKER_BACKEND_OPT_IN_INVALID/);
  assert.throws(() => createApp({ ...options, archiveDirectory: path.join(f.directory, 'other-jobs') }), /WORKER_BACKEND_OPT_IN_INVALID/);
  await assert.rejects(start(options), /WORKER_NATIVE_ENTRY_OWNER_REQUIRED/);

  const catalog = await a.client.listTools();
  for (const name of ['connection_info', 'run_command', 'list_commands', 'get_command_output', 'cancel_command', 'write_file', 'read_file'])
    assert.ok(catalog.tools.some(tool => tool.name === name));
  assert.equal(catalog.tools.find(tool => tool.name === 'run_command').inputSchema.properties.submissionId, undefined);
  const info = (await a.client.call('connection_info')).structuredContent;
  const health = app => fetch('http://127.0.0.1:' + app.port + '/healthz', { signal: AbortSignal.timeout(4000) });
  assert.equal((await health(a)).status, 200);
  assert.equal(info.commandPersistence, 'worker-native');
  assert.equal(info.commandBackend.workerGenerationId, a.backend.generationId);
  assert.equal(info.commandRecovery.runningJobs.acrossExplicitMaintenanceHandoff, false);
  assert.equal(info.commandRecovery.automaticReplay, false);
  assert.equal(info.accessWindow.expiresAt, f.context.deadline);
  const created = await a.client.call('write_file', { path: 'task.sh', expectedVersion: 'new',
    content: 'printf x >> counter\nwhile [ ! -f release ]; do sleep 0.05; done\nprintf RESULT\n' });
  assert.equal(created.isError, undefined);
  const job = (await a.client.call('run_command', { command: 'bash task.sh', timeoutSeconds: 15 })).structuredContent;
  assert.equal(job.completed, false);
  assert.equal(job.sourceRuntimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.ok((await fs.readdir(path.join(f.directory, 'command-submissions'))).some(name => name.endsWith('.json')));
  assert.deepEqual(await a.close(), { appDetached: true });

  const b = await open(audit);
  const next = (await b.client.call('connection_info')).structuredContent;
  assert.notEqual(next.runtimeInstanceId, info.runtimeInstanceId);
  assert.equal(next.commandRecovery.executionRuntimeInstanceId, job.sourceRuntimeInstanceId);
  assert.equal((await b.client.call('list_commands')).structuredContent.jobs[0].jobId, job.jobId);
  assert.equal((await b.client.call('get_command_output', { jobId: job.jobId })).structuredContent.completed, false);
  await b.client.call('write_file', { path: 'release', expectedVersion: 'new', content: 'go' });
  const done = (await b.client.call('get_command_output', { jobId: job.jobId, waitMs: 3000, logOffset: 0 })).structuredContent;
  assert.equal(done.success, true);
  assert.equal(done.archivedLog.content, 'RESULT');
  assert.equal((await b.client.call('read_file', { path: 'counter' })).structuredContent.content, 'x');
  const long = (await b.client.call('run_command', { command: 'sleep 20', timeoutSeconds: 25 })).structuredContent;
  const wrongGeneration = new WorkerClient(b.backend.socketPath, f.workspace.token, {
    nativeBinding: { runtimeInstanceId: f.context.workerRuntimeInstanceId, generationId: randomUUID() }
  });
  await assert.rejects(wrongGeneration.call('cancel', { jobId: long.jobId }), error =>
    error.code === 'WORKER_IDENTITY_MISMATCH' && !error.actionMayHaveCompleted);
  assert.equal((await b.client.call('get_command_output', { jobId: long.jobId })).structuredContent.status, 'running');
  assert.equal((await b.client.call('cancel_command', { jobId: long.jobId })).structuredContent.cancelRequested, true);
  assert.equal((await b.client.call('get_command_output', { jobId: long.jobId, waitMs: 4000 })).structuredContent.reason, 'cancelled');
  await assert.rejects(mcpClient(b.port, randomBytes(32).toString('hex')), /404/);

  assert.equal(f.children.worker.child.kill('SIGTERM'), true);
  await f.children.worker.exited;
  assert.equal((await health(b)).status, 503);
  assert.equal((await b.client.call('connection_info')).isError, true);
  assert.equal((await b.client.call('run_command', { command: 'touch must-not-exist' })).isError, true);
  await assert.rejects(fs.stat(path.join(f.root, 'must-not-exist')), { code: 'ENOENT' });
});

test('Native MCP preserves original job details on uncertain submit and app audit failure', { timeout: 45000 }, async t => {
  const { f, open } = await frontends(t);
  let failAudit = false;
  const a = await open({ record: async row => {
    if (failAudit && row.event === 'tool.ok' && row.tool === 'run_command') throw new Error('injected audit failure');
  } });
  const call = a.backend.client.call.bind(a.backend.client);
  let drops = 1, submits = 0;
  t.mock.method(a.backend.client, 'call', async (action, args) => {
    const result = await call(action, args);
    if (action === 'submit-command') {
      submits++;
      if (drops-- > 0) throw Object.assign(new Error('WORKER_CONNECTION_UNCERTAIN'), { actionMayHaveCompleted: true });
    }
    return result;
  });
  const uncertain = (await a.client.call('run_command', { command: 'printf x >> counter', waitMs: 1000 })).structuredContent.error;
  assert.equal(uncertain.code, 'WORKER_CONNECTION_UNCERTAIN');
  assert.equal(uncertain.retryable, false);
  assert.equal(uncertain.actionMayHaveCompleted, true);
  assert.ok(uncertain.details.submissionId);
  assert.equal((await a.client.call('get_command_output', { jobId: uncertain.details.jobId })).structuredContent.success, true);
  assert.equal(submits, 1);

  failAudit = true;
  const masked = (await a.client.call('run_command', { command: 'printf y >> counter', waitMs: 1000 })).structuredContent.error;
  assert.equal(masked.code, 'AUDIT_UNAVAILABLE');
  assert.equal(masked.actionMayHaveCompleted, true);
  assert.notEqual(masked.details.jobId, uncertain.details.jobId);
  assert.equal((await a.client.call('get_command_output', { jobId: masked.details.jobId })).structuredContent.success, true);
  assert.equal(submits, 2);
  assert.equal(await fs.readFile(path.join(f.root, 'counter'), 'utf8'), 'xy');

  const config = JSON.parse(await fs.readFile(a.backend.configPath, 'utf8'));
  config.workspaces[0].commands = false;
  await fs.writeFile(a.backend.configPath, JSON.stringify(config));
  await assert.rejects(a.client.call('run_command', { command: 'printf z >> counter' }), /404/);
  assert.equal(submits, 2);
  assert.equal(await fs.readFile(path.join(f.root, 'counter'), 'utf8'), 'xy');
});

test('Native owner/controller handoff preserves jobId, lock and window, and closed receipt enables read-only MCP recovery', { timeout: 60000 }, async t => {
  const f = await nativeProductFixture(t, { duration: 45000 });
  const session = await f.product().start();
  const host = await hostOwnerSession({ registry: f.registry, session });
  const apps = [];
  t.after(async () => {
    for (const app of apps) await app.close().catch(() => {});
    await host.stop('stop').catch(() => {});
  });
  const before = await session.status();
  const workerEntry = (await f.registry.inspect()).entries.find(e => e.role === 'worker' && e.state === 'bound');
  assert.ok(workerEntry?.generationId);
  const clientA = await mcpClient(before.port, f.workspace.token);
  const infoA = (await clientA.call('connection_info')).structuredContent;
  assert.equal(infoA.commandPersistence, 'worker-native');
  assert.equal(infoA.commandBackend.kind, 'native-worker-mcp-v1');
  assert.equal(infoA.commandBackend.workerRuntimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.equal(infoA.commandBackend.workerGenerationId, workerEntry.generationId);
  assert.equal(infoA.commandBackend.explicitMaintenanceHandoff, true);
  assert.equal(infoA.commandBackend.handoffSemantics, 'owner-child-replace');
  assert.equal(infoA.commandRecovery.runningJobs.acrossExplicitMaintenanceHandoff, true);
  assert.equal(infoA.accessWindow.expiresAt, f.context.deadline);
  assert.equal((await fetch('http://127.0.0.1:' + before.port + '/healthz', { signal: AbortSignal.timeout(4000) })).status, 200);

  const created = await clientA.call('write_file', { path: 'handoff-task.sh', expectedVersion: 'new',
    content: 'printf x >> counter\nwhile [ ! -f release ]; do sleep 0.05; done\nprintf "LINE1\\nLINE2-UTF8-中文\\n"\n' });
  assert.equal(created.isError, undefined);
  const job = (await clientA.call('run_command', { command: 'bash handoff-task.sh', timeoutSeconds: 20 })).structuredContent;
  assert.equal(job.completed, false);
  assert.equal(job.sourceRuntimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.ok((await fs.readdir(path.join(f.directory, 'command-submissions'))).some(name => name.endsWith('.json')));
  const lockPath = path.join(f.directory, 'jobs', '.lock');
  const lockBefore = await fs.lstat(lockPath);
  await assert.rejects(attachNativeClosedArchiveBackend(host.descriptorPath), { code: 'OWNER_MAINTENANCE_UNVERIFIED' });

  const after = await session.handoff();
  assert.equal(after.port, before.port);
  assert.notEqual(after.runtimeInstanceId, before.runtimeInstanceId);
  assert.equal(after.epoch, before.epoch + 1);
  assert.equal(after.maintenanceHandoff.archiveLockPreserved, true);
  assert.equal(after.maintenanceHandoff.oldMcpExitVerified, true);
  assert.equal(after.maintenanceHandoff.controllerUnitReplaced, false);
  const lockAfter = await fs.lstat(lockPath);
  assert.equal(lockAfter.dev, lockBefore.dev);
  assert.equal(lockAfter.ino, lockBefore.ino);

  const clientB = await mcpClient(after.port, f.workspace.token);
  const infoB = (await clientB.call('connection_info')).structuredContent;
  assert.equal(infoB.runtimeInstanceId, after.runtimeInstanceId);
  assert.equal(infoB.commandPersistence, 'worker-native');
  assert.equal(infoB.commandBackend.workerRuntimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.equal(infoB.commandBackend.workerGenerationId, workerEntry.generationId);
  assert.equal(infoB.accessWindow.expiresAt, f.context.deadline);
  assert.equal((await clientB.call('get_command_output', { jobId: job.jobId })).structuredContent.status, 'running');
  await clientB.call('write_file', { path: 'release', expectedVersion: 'new', content: 'go' });
  const done = (await clientB.call('get_command_output', { jobId: job.jobId, waitMs: 5000, logOffset: 0 })).structuredContent;
  assert.equal(done.success, true);
  assert.equal(done.archivedLog.content, 'LINE1\nLINE2-UTF8-中文\n');
  assert.equal((await clientB.call('read_file', { path: 'counter' })).structuredContent.content, 'x');

  const outcome = await host.stop('stop');
  assert.equal(outcome.ownerOutcome.phase, 'closed');
  assert.equal(outcome.receiptPublished, true);
  await assert.rejects(fs.lstat(lockPath), { code: 'ENOENT' });

  const archiveBackend = await attachNativeClosedArchiveBackend(host.descriptorPath);
  assert.equal(isNativeClosedArchiveBackend(archiveBackend), true);
  assert.equal(isNativeBackend(archiveBackend), false);
  assert.equal(isPrototypeBackend(archiveBackend), false);
  const audit = { record: async () => {} };
  await assert.rejects(start({ configPath: archiveBackend.configPath, commandBackend: archiveBackend, audit }), /WORKER_NATIVE_ENTRY_OWNER_REQUIRED/);
  assert.throws(() => archiveBackend.run(), /WORKER_ARCHIVE_READ_ONLY/);
  assert.throws(() => archiveBackend.cancel(), /WORKER_ARCHIVE_READ_ONLY/);
  assert.throws(() => archiveBackend.handoff(), /WORKER_ARCHIVE_READ_ONLY/);
  assert.throws(() => archiveBackend.stop(), /WORKER_ARCHIVE_READ_ONLY/);

  const app = createApp({ configPath: archiveBackend.configPath, commandBackend: archiveBackend, audit });
  let server, closing;
  const close = () => closing ||= (async () => {
    try { return await app.close(); }
    finally {
      if (server) {
        server.closeAllConnections();
        await new Promise(resolve => server.close(resolve));
      }
    }
  })();
  apps.push({ close });
  server = await new Promise((resolve, reject) => {
    const http = app.app.listen(0, '127.0.0.1', () => resolve(http));
    http.once('error', reject);
  });
  const port = server.address().port;
  const health = () => fetch('http://127.0.0.1:' + port + '/healthz', { signal: AbortSignal.timeout(4000) });
  const h1 = await health();
  assert.equal(h1.status, 200);
  assert.equal((await h1.json()).status, 'read-only-archive');

  const clientC = await mcpClient(port, f.workspace.token);
  const tools = (await clientC.listTools()).tools.map(tool => tool.name);
  for (const name of ['connection_info', 'workspace_info', 'list_commands', 'get_command_output', 'read_file', 'list_directory', 'git_status'])
    assert.ok(tools.includes(name), 'missing read-only tool: ' + name);
  for (const forbidden of ['run_command', 'cancel_command', 'write_file', 'apply_patch'])
    assert.equal(tools.includes(forbidden), false, 'unexpected write/exec tool: ' + forbidden);

  const infoC = (await clientC.call('connection_info')).structuredContent;
  assert.equal(infoC.commandPersistence, 'worker-native');
  assert.equal(infoC.commandBackend.kind, 'native-worker-archive-v1');
  assert.equal(infoC.commandBackend.shutdownVerified, true);
  assert.equal(infoC.commandBackend.readOnlyRecovery, true);
  assert.equal(infoC.commandBackend.explicitMaintenanceHandoff, false);
  assert.equal(infoC.commandBackend.workerRuntimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.equal(infoC.commandsEnabled, false);
  assert.equal(infoC.commandRecovery.results.confirmedResultsRecoverable, true);
  assert.equal(infoC.commandRecovery.automaticReplay, false);
  assert.equal(infoC.accessWindow.expiresAt, f.context.deadline);

  const wsC = (await clientC.call('workspace_info')).structuredContent;
  assert.equal(wsC.write, false);
  assert.equal(wsC.commands, false);
  assert.equal(wsC.commandsEnabled, false);
  assert.equal(wsC.commandMode, 'disabled');

  const listed = (await clientC.call('list_commands')).structuredContent;
  assert.equal(listed.count, 1);
  assert.equal(listed.jobs[0].jobId, job.jobId);
  assert.equal(listed.jobs[0].historyRecovered, true);
  assert.equal(listed.jobs[0].sourceRuntimeInstanceId, f.context.workerRuntimeInstanceId);
  assert.deepEqual(listed.incompleteArchivedJobIds, []);

  let offset = 0, reconstructed = '';
  for (let i = 0; i < 8; i++) {
    const page = (await clientC.call('get_command_output', { jobId: job.jobId, logOffset: offset, logBytes: 8 })).structuredContent;
    assert.equal(page.historyRecovered, true);
    assert.equal(page.completed, true);
    assert.equal(page.success, true);
    reconstructed += page.archivedLog.content;
    if (!page.archivedLog.hasMore) break;
    offset = page.archivedLog.nextOffset;
  }
  assert.equal(reconstructed, 'LINE1\nLINE2-UTF8-中文\n');
  await assert.rejects(fs.lstat(lockPath), { code: 'ENOENT' });

  const missing = (await clientC.call('get_command_output', { jobId: randomUUID() })).structuredContent.error;
  assert.equal(missing.code, 'JOB_NOT_FOUND');
  assert.equal(missing.retryable, false);
  const badRange = (await clientC.call('get_command_output', { jobId: job.jobId, logOffset: 99999 })).structuredContent.error;
  assert.equal(badRange.code, 'INVALID_LOG_RANGE');

  const incompleteId = randomUUID();
  const archiveDir = path.join(f.directory, 'jobs');
  await fs.writeFile(path.join(archiveDir, incompleteId + '.json'), JSON.stringify({
    version: 1, jobId: incompleteId, workspaceId: f.workspace.id, workspaceKey: archiveWorkspaceKey(f.workspace.root),
    runtimeInstanceId: f.context.workerRuntimeInstanceId, createdAt: Date.now(), logBytes: 0, totalBytes: 0, truncated: false, snapshot: null
  }), { mode: 0o600 });
  await fs.writeFile(path.join(archiveDir, incompleteId + '.log'), '', { mode: 0o600 });
  const listedWithIncomplete = (await clientC.call('list_commands')).structuredContent;
  assert.equal(listedWithIncomplete.count, 1);
  assert.deepEqual(listedWithIncomplete.incompleteArchivedJobIds, [incompleteId]);
  const interrupted = (await clientC.call('get_command_output', { jobId: incompleteId })).structuredContent.error;
  assert.equal(interrupted.code, 'JOB_INTERRUPTED');
  assert.equal(interrupted.retryable, false);

  await fs.writeFile(lockPath, JSON.stringify({ fake: true }), { mode: 0o600 });
  assert.equal((await health()).status, 503);
  await assert.rejects(clientC.call('list_commands'), /404/);
  await fs.unlink(lockPath);
  assert.equal((await health()).status, 200);

  const config = JSON.parse(await fs.readFile(archiveBackend.configPath, 'utf8'));
  config.workspaces[0].commands = false;
  await fs.writeFile(archiveBackend.configPath, JSON.stringify(config));
  assert.equal((await health()).status, 503);
  await assert.rejects(clientC.call('list_commands'), /404/);

  assert.deepEqual(await close(), { appDetached: true });
});
