'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// Product integration evidence; only own temporary workspaces and loopback MCP.
// No product backend selection, unit manager, tunnel or native READY sender.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { start, createApp } = require('../src/server.cjs');
const { JobArchive } = require('../src/job-archive.cjs');
const { createFixture } = require('../scripts/worker-check.cjs');
const { startWorkerMcp, attachPrototypeBackend } = require('../src/worker-mcp.cjs');
const { mcpClient } = require('../scripts/worker-mcp-check.cjs');
const { outputSchema } = require('../src/tool-schemas.cjs');

async function ordinary(t, seed) {
  const base = await mkTempDir('.lb-product-contract-');
  const root = path.join(base, 'project'), state = path.join(base, 'private');
  const configPath = path.join(state, 'config.json'), auditPath = path.join(state, 'audit.jsonl');
  const bridges = []; let seedCleanup;
  t.after(async () => {
    try { for (const item of bridges.reverse()) if (!item.closed) await item.instance.stop(); }
    finally { try { await seedCleanup?.(); } finally { await fs.rm(base, { recursive: true, force: true }); } }
  });
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(state, { mode: 0o700 });
  const workspace = { id: 'product-contract', name: 'own synthetic project', root, token: crypto.randomBytes(32).toString('hex'),
    enabled: true, write: true, commands: true, shell: false, desktop: false };
  await fs.writeFile(configPath, JSON.stringify({ version: 2, workspaces: [workspace] }), { mode: 0o600 });
  if (seed) seedCleanup = await seed({ state, workspace });
  const connect = async () => {
    const item = { instance: await start({ configPath, auditPath, port: 0 }), closed: false }; bridges.push(item);
    return { instance: item.instance, client: await mcpClient(item.instance.port, workspace.token),
      stop: async () => { await item.instance.stop(); item.closed = true; } };
  };
  return { root, state, configPath, workspace, connect };
}
async function worker(t) {
  const env = await createFixture(), instances = [];
  t.after(async () => { try { for (const instance of instances.reverse()) await instance.stop().catch(() => {}); } finally { await env.close(); } });
  const info = await env.client.call('info');
  const options = { configPath: env.configPath, socketPath: env.socketPath, expectedRuntimeInstanceId: info.runtimeInstanceId, until: info.deadline };
  return Object.assign(env, { info, options, connect: async () => {
    const instance = await startWorkerMcp(options); instances.push(instance);
    return { instance, client: await mcpClient(instance.port, env.workspace.token) };
  } });
}

test('product contract: ordinary restart recovers confirmed results and a stopped job, never a running process', async t => {
  const env = await ordinary(t), first = await env.connect();
  const before = (await first.client.call('connection_info')).structuredContent;
  assert.equal(before.commandPersistence, 'memory'); assert.equal(before.resultArchive.available, true);
  assert.equal(before.commandRecovery.executionOwner, 'mcp-process');
  assert.equal(before.commandRecovery.executionRuntimeInstanceId, before.runtimeInstanceId);
  assert.equal(before.commandRecovery.runningJobs.acrossExplicitMaintenanceHandoff, false);
  assert.equal(before.commandRecovery.results.confirmedResultsRecoverable, true);
  const legacy = structuredClone(before); delete legacy.commandRecovery;
  assert.equal(outputSchema('connection_info').safeParse(legacy).success, true);
  const discovery = await first.client.listTools(), schema = discovery.tools.find(tool => tool.name === 'connection_info').outputSchema;
  assert.ok(JSON.stringify(schema).includes('commandRecovery'));
  assert.equal(Object.hasOwn(first.instance, 'handoffForMaintenance'), false);
  const done = (await first.client.call('run_command', { command: 'printf x >> counter; printf "中文🛠️"', waitMs: 3000 })).structuredContent;
  assert.equal(done.success, true); assert.equal(done.sandboxed, true);
  const pending = (await first.client.call('run_command', { command: 'while [ ! -f release ]; do sleep 0.05; done; touch MUST_NOT_EXIST', timeoutSeconds: 15 })).structuredContent;
  assert.equal(pending.completed, false);
  await first.stop();
  const next = await env.connect(), after = (await next.client.call('connection_info')).structuredContent;
  assert.notEqual(after.runtimeInstanceId, before.runtimeInstanceId); assert.equal(after.commandPersistence, 'memory');
  assert.equal(after.commandRecovery.executionRuntimeInstanceId, after.runtimeInstanceId);
  for (const original of [done, pending]) {
    const result = (await next.client.call('get_command_output', { jobId: original.jobId, logOffset: 0 })).structuredContent;
    assert.equal(result.jobId, original.jobId); assert.equal(result.completed, true); assert.equal(result.historyRecovered, true);
    assert.equal(result.sourceRuntimeInstanceId, before.runtimeInstanceId);
    if (original === done) { assert.equal(result.success, true); assert.equal(result.archivedLog.content, '中文🛠️'); }
    else { assert.equal(result.reason, 'bridge_stopped'); assert.equal(result.success, false); }
  }
  const listed = (await next.client.call('list_commands')).structuredContent.jobs;
  assert.equal(listed.length, 2); assert.ok(listed.every(job => job.completed));
  assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), 'x');
  await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
});

test('product contract: an unconfirmed archive is exposed through MCP as interrupted with recoverable log, not completion', async t => {
  const env = await ordinary(t, ({ state, workspace }) => {
    // Deliberately incomplete synthetic artifact; not a claimed process crash.
    const archive = new JobArchive(path.join(state, 'jobs')); archive.initialize([workspace.root]);
    try { const session = archive.open(workspace, 'unfinished', 'old-runtime'); session.append('partial 中文🛠️'); session.finish(null); }
    finally { archive.close(); }
  });
  const { client } = await env.connect();
  const listed = (await client.call('list_commands')).structuredContent;
  assert.ok(listed.incompleteArchivedJobIds.includes('unfinished')); assert.equal(listed.jobs.length, 0);
  const result = await client.call('get_command_output', { jobId: 'unfinished', logOffset: 0 });
  assert.equal(result.isError, true); assert.equal(result.structuredContent.error.code, 'JOB_INTERRUPTED');
  assert.equal(result.structuredContent.error.actionMayHaveCompleted, false);
  assert.equal(result.structuredContent.error.details.archivedLog.content, 'partial 中文🛠️');
  assert.deepEqual(await fs.readdir(env.root), []);
});

test('product contract: maintenance preserves worker identity, jobId, archive owner and original cutoff across MCP instances', async t => {
  const env = await worker(t), first = await env.connect();
  const before = (await first.client.call('connection_info')).structuredContent;
  const lockPath = path.join(env.state, 'jobs', '.lock'), lock = await fs.readFile(lockPath, 'utf8');
  const contender = new JobArchive(path.join(env.state, 'jobs'));
  assert.throws(() => contender.initialize([env.root]), /JOB_ARCHIVE_LOCKED/); contender.close();
  assert.equal(await fs.readFile(lockPath, 'utf8'), lock);
  const job = (await first.client.call('run_command', { command: 'printf x >> counter; while [ ! -f release ]; do sleep 0.05; done; printf "中文🛠️"', timeoutSeconds: 15 })).structuredContent;
  assert.equal(job.completed, false); assert.equal(job.sandboxed, true);
  assert.equal((await first.instance.maintenanceHandoff()).detached, true);
  const next = await env.connect(), after = (await next.client.call('connection_info')).structuredContent;
  assert.notEqual(after.runtimeInstanceId, before.runtimeInstanceId);
  assert.equal(after.commandPersistence, 'worker-prototype');
  assert.equal(after.commandBackend.workerRuntimeInstanceId, before.commandBackend.workerRuntimeInstanceId);
  assert.equal(after.commandRecovery.executionOwner, 'worker-process');
  assert.equal(after.commandRecovery.executionRuntimeInstanceId, env.info.runtimeInstanceId);
  assert.equal(after.commandRecovery.sourceRuntimeComparison, 'commandBackend.workerRuntimeInstanceId');
  assert.equal(after.commandRecovery.runningJobs.acrossExplicitMaintenanceHandoff, true);
  assert.equal(after.commandRecovery.runningJobs.acrossOrdinaryServiceRestart, false);
  assert.deepEqual(after.commandRecovery, before.commandRecovery);
  assert.equal(after.accessWindow.expiresAt, env.info.deadline);
  assert.equal(after.accessWindow.expiresAt, before.accessWindow.expiresAt);
  assert.equal(await fs.readFile(lockPath, 'utf8'), lock);
  const listed = (await next.client.call('list_commands')).structuredContent.jobs;
  assert.equal(listed.length, 1); assert.equal(listed[0].jobId, job.jobId); assert.equal(listed[0].completed, false);
  await next.client.call('write_file', { path: 'release', expectedVersion: 'new', content: 'release' });
  const done = (await next.client.call('get_command_output', { jobId: job.jobId, waitMs: 3000, logOffset: 0 })).structuredContent;
  assert.equal(done.success, true); assert.equal(done.historyRecovered, false);
  assert.equal(done.sourceRuntimeInstanceId, env.info.runtimeInstanceId);
  assert.equal(done.archivedLog.content, '中文🛠️'); assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), 'x');
});

test('product contract: a genuine backend cannot bypass guard/config/archive exclusions or acquire a second archive owner', async t => {
  const env = await worker(t), backend = await attachPrototypeBackend(env.options);
  const before = (await fs.readdir(env.state)).sort(), lockPath = path.join(env.state, 'jobs', '.lock');
  const lock = await fs.readFile(lockPath, 'utf8'), archiveDirectory = path.join(env.state, 'forbidden-second-archive');
  for (const changes of [{ archiveDirectory }, { publicGuard: {} }, { codingGuard: {} }, { configPath: env.configPath + '.other' }])
    assert.throws(() => createApp({ configPath: env.configPath, audit: {}, commandBackend: backend, ...changes }), /WORKER_BACKEND_OPT_IN_INVALID/);
  assert.deepEqual((await fs.readdir(env.state)).sort(), before);
  assert.equal(await fs.readFile(lockPath, 'utf8'), lock);
  await assert.rejects(fs.stat(archiveDirectory), { code: 'ENOENT' });
  assert.equal((await env.client.call('list')).count, 0);
});

test('recovery contract: unavailable archive reports no result recovery and never starts a command', async t => {
  let lockPath, originalLock;
  const env = await ordinary(t, async ({ state, workspace }) => {
    const owner = new JobArchive(path.join(state, 'jobs')); owner.initialize([workspace.root]);
    lockPath = path.join(state, 'jobs', '.lock'); originalLock = await fs.readFile(lockPath, 'utf8');
    return () => owner.close();
  });
  const { client } = await env.connect(), info = (await client.call('connection_info')).structuredContent;
  assert.equal(info.resultArchive.available, false); assert.equal(info.resultArchive.unavailableCode, 'JOB_ARCHIVE_LOCKED');
  assert.deepEqual(info.commandRecovery.results, { archiveEnabled: true, archiveAvailable: false,
    confirmedResultsRecoverable: false, unconfirmedResultCode: 'JOB_INTERRUPTED' });
  const denied = await client.call('run_command', { command: 'touch MUST_NOT_EXIST' });
  assert.equal(denied.isError, true); assert.equal(denied.structuredContent.error.code, 'JOB_ARCHIVE_UNAVAILABLE');
  assert.equal(denied.structuredContent.error.actionMayHaveCompleted, false);
  assert.equal(await fs.readFile(lockPath, 'utf8'), originalLock); assert.deepEqual(await fs.readdir(env.root), []);
});

test('recovery contract: command revocation updates the advisory view and still refuses execution', async t => {
  const env = await ordinary(t), { client } = await env.connect();
  assert.equal((await client.call('connection_info')).structuredContent.commandRecovery.commandsEnabled, true);
  const config = JSON.parse(await fs.readFile(env.configPath, 'utf8')); config.workspaces[0].commands = false;
  await fs.writeFile(env.configPath, JSON.stringify(config), { mode: 0o600 });
  const info = (await client.call('connection_info')).structuredContent;
  assert.equal(info.commandsEnabled, false); assert.equal(info.commandRecovery.commandsEnabled, false);
  assert.equal(info.commandRecovery.grantsPermissions, false); assert.equal(info.commandRecovery.renewsAccess, false);
  const result = await client.call('run_command', { command: 'touch MUST_NOT_EXIST' });
  assert.equal(result.isError, true); assert.equal(result.structuredContent.error.code, 'PERMISSION_DENIED');
  assert.deepEqual(await fs.readdir(env.root), []);
});
