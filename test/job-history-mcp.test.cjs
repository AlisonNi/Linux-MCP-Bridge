'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');

const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
async function client(url) {
  const init = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'history-test', version: '1' } } }) });
  assert.equal(init.status, 200);
  const sid = init.headers.get('mcp-session-id'); let id = 1;
  return async (name, args = {}) => {
    const response = await fetch(url, { method: 'POST', headers: { ...headers, 'Mcp-Session-Id': sid },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } }) });
    assert.equal(response.status, 200);
    const result = (await response.json()).result; assert.ok(result);
    return result.structuredContent;
  };
}
async function fixture(t, { invalidArchive = false, archiveOptions } = {}) {
  const base = await mkTempDir('.lb-history-mcp-');
  const root = path.join(base, 'project'), state = path.join(base, 'state');
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(state, { mode: 0o700 });
  const configPath = path.join(state, 'workspaces.json'), archiveDirectory = path.join(state, 'jobs');
  const workspace = { id: 'history-w1', name: 'history', root, token: crypto.randomBytes(32).toString('hex'),
    enabled: true, write: true, commands: true, shell: false, desktop: false };
  const save = async changes => {
    const next = configPath + '.tmp';
    await fs.writeFile(next, JSON.stringify({ version: 2, workspaces: [{ ...workspace, ...changes }] }), { mode: 0o600 });
    await fs.rename(next, configPath);
  };
  await save({});
  if (invalidArchive) {
    await fs.mkdir(archiveDirectory, { mode: 0o755 });
    await fs.chmod(archiveDirectory, 0o755); // Preserve the invalid fixture under a restrictive umask.
  }
  let instance, http;
  const stop = async () => {
    if (!instance) return;
    await instance.close(); http.closeAllConnections(); await new Promise(r => http.close(r)); instance = null;
  };
  const start = async () => {
    instance = createApp({ configPath, audit: new AuditLog(path.join(state, 'audit.jsonl')), archiveDirectory, archiveOptions });
    http = await new Promise(r => { const s = instance.app.listen(0, '127.0.0.1', () => r(s)); });
    const call = await client('http://127.0.0.1:' + http.address().port + '/mcp/' + workspace.token);
    return { call, instance };
  };
  t.after(async () => { await stop(); await fs.rm(base, { force: true, recursive: true }); });
  return { start, stop, save, workspace, root, state };
}
test('MCP history: reconnect after runtime restart, page middle errors, resume editing without replay', async t => {
  const env = await fixture(t);
  let { call } = await env.start();
  const info = await call('connection_info');
  assert.equal(info.agentExperienceVersion, 9); assert.equal(info.resultArchive.available, true);
  assert.equal(info.commandPersistence, 'memory'); assert.equal(info.resultArchive.processSurvivesRestart, false);
  const source = "from pathlib import Path\np=Path('counter')\np.write_text(str(int(p.read_text())+1) if p.exists() else '1')\nprint('A'*10000)\nprint('MIDDLE_ERROR: expected=4')\nprint('Z'*70000)\nassert 2+2 == 5\n";
  await call('write_file', { path: 'task.py', expectedVersion: 'new', content: source });
  const first = await call('run_command', { command: 'python3 task.py', waitMs: 10000, timeoutSeconds: 10 });
  assert.equal(first.completed, true); assert.equal(first.exitCode, 1); assert.equal(first.archiveState, 'complete');
  assert.equal(first.outputBufferTruncated, true); assert.ok(!first.output.includes('MIDDLE_ERROR'));
  await call('write_file', { path: 'PROJECT_PLAN.md', expectedVersion: 'new', content: '# Resume\nInspect job ' + first.jobId + ' before retrying.\n' });
  await env.stop();
  ({ call } = await env.start());
  const after = await call('connection_info'); assert.notEqual(after.runtimeInstanceId, info.runtimeInstanceId);
  const list = await call('list_commands'); assert.equal(list.count, 1); assert.equal(list.jobs[0].historyRecovered, true);
  const restored = await call('get_command_output', { jobId: first.jobId, logOffset: 0, logBytes: 16000, tailChars: 0 });
  assert.equal(restored.completed, true); assert.equal(restored.exitCode, 1); assert.equal(restored.output, '');
  assert.equal(restored.success, false); assert.equal(restored.historyRecovered, true);
  assert.notEqual(restored.sourceRuntimeInstanceId, after.runtimeInstanceId);
  assert.equal(restored.sourceRuntimeInstanceId, info.runtimeInstanceId);
  assert.match(restored.archivedLog.content, /MIDDLE_ERROR/); assert.equal(restored.archivedLog.hasMore, true);
  let log = restored.archivedLog.content, page = restored.archivedLog;
  while (page.hasMore) { page = (await call('get_command_output', { jobId: first.jobId, tailChars: 0, logOffset: page.nextOffset, logBytes: 16000 })).archivedLog; log += page.content; }
  assert.equal(Buffer.byteLength(log), page.storedBytes); assert.match(log, /AssertionError/);
  assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), '1', 'history queries must not replay the command');
  const file = await call('read_file', { path: 'task.py' });
  await call('apply_patch', { path: 'task.py', expectedVersion: file.version, hunks: [{ oldText: 'assert 2+2 == 5', newText: 'assert 2+2 == 4' }] });
  const fixed = await call('run_command', { command: 'python3 task.py', waitMs: 10000, timeoutSeconds: 10 });
  assert.equal(fixed.success, true); assert.equal(fixed.historyRecovered, false);
  assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), '2');
  const plan = await call('read_file', { path: 'PROJECT_PLAN.md' });
  await call('write_file', { path: 'PROJECT_PLAN.md', expectedVersion: plan.version, content: plan.content + 'Fixed and verified exit=0: ' + fixed.jobId + '\n' });
  await env.save({ commands: false });
  assert.equal((await call('get_command_output', { jobId: first.jobId, logOffset: 0 })).error.code, 'PERMISSION_DENIED');
});
test('MCP history: incomplete archive never fabricates exit/success; root rebind hides old results', async t => {
  const env = await fixture(t);
  let { call, instance } = await env.start(); await call('connection_info');
  const unfinished = instance.jobs.archive.open(env.workspace, 'interrupted', 'old-runtime');
  unfinished.append('progress before termination\n'); unfinished.finish(null);
  await env.stop(); ({ call } = await env.start());
  assert.deepEqual((await call('list_commands')).incompleteArchivedJobIds, ['interrupted']);
  const result = await call('get_command_output', { jobId: 'interrupted', logOffset: 0 });
  assert.equal(result.error.code, 'JOB_INTERRUPTED'); assert.equal(result.error.actionMayHaveCompleted, false);
  assert.equal(result.error.details.archivedLog.completedResultAvailable, false);
  assert.match(result.error.details.archivedLog.content, /progress before termination/);
  const otherRoot = env.root + '-new'; await fs.mkdir(otherRoot, { mode: 0o700 });
  await env.save({ root: otherRoot }); await env.stop(); ({ call } = await env.start());
  assert.deepEqual((await call('list_commands')).incompleteArchivedJobIds, []);
  assert.equal((await call('get_command_output', { jobId: 'interrupted', logOffset: 0 })).error.code, 'JOB_NOT_FOUND');
});
test('MCP history: archive setup failure refuses command before execution; file tools remain usable', async t => {
  const env = await fixture(t, { invalidArchive: true }); const { call } = await env.start();
  assert.equal((await call('connection_info')).resultArchive.available, false);
  const result = await call('run_command', { command: 'touch MUST_NOT_EXIST', waitMs: 1000 });
  assert.equal(result.error.code, 'JOB_ARCHIVE_UNAVAILABLE'); assert.equal(result.error.actionMayHaveCompleted, false);
  await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
  assert.ok(!(await call('list_directory')).error);
});
test('MCP history: active archive reservations refuse new side effects; waited page includes final output', async t => {
  const env = await fixture(t, { archiveOptions: { perJobBytes: 262144, totalBytes: 262144 } });
  const { call } = await env.start();
  const job = await call('run_command', { command: 'sleep 0.3; printf final-output', timeoutSeconds: 5 });
  assert.equal(job.completed, false);
  const rejected = await call('run_command', { command: 'touch MUST_NOT_EXIST' });
  assert.equal(rejected.error.code, 'JOB_ARCHIVE_FULL'); assert.equal(rejected.error.actionMayHaveCompleted, false);
  await assert.rejects(fs.stat(path.join(env.root, 'MUST_NOT_EXIST')), { code: 'ENOENT' });
  const finished = await call('get_command_output', { jobId: job.jobId, waitMs: 2000, logOffset: 0 });
  assert.equal(finished.completed, true); assert.equal(finished.archivedLog.content, 'final-output');
  assert.equal(finished.archivedLog.completedResultAvailable, true);
  const next = await call('run_command', { command: 'printf next', waitMs: 2000 });
  assert.equal(next.success, true);
});
