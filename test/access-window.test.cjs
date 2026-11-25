'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { accessWindow } = require('../src/access-window.cjs');

test('access window: clock snapshots warn at five minutes and choose the earliest deadline', () => {
  const now = Date.UTC(2026, 9, 22), deadlines = [now + 900000, now + 600000];
  const active = accessWindow(deadlines, now);
  assert.equal(active.expiresAt, new Date(now + 600000).toISOString());
  assert.equal(active.remainingSeconds, 600); assert.equal(active.state, 'active');
  assert.equal(active.endingSoon, false);
  const warning = accessWindow(deadlines, now + 300000);
  assert.equal(warning.remainingSeconds, 300); assert.equal(warning.state, 'ending-soon');
  assert.equal(warning.endingSoon, true); assert.match(warning.guidance, /PROJECT_PLAN.md.*jobIds/);
  const expired = accessWindow(deadlines, now + 700000);
  assert.equal(expired.remainingSeconds, 0); assert.equal(expired.state, 'expired');
  assert.equal(expired.advisoryOnly, true); assert.equal(expired.mayCloseEarlier, true);
  assert.notEqual(active.observedAt, warning.observedAt);
  assert.deepEqual(deadlines, [now + 900000, now + 600000]);
});

test('access window: missing information never claims unlimited access', () => {
  const info = accessWindow([]);
  assert.equal(info.deadlineKnown, false); assert.equal(info.expiresAt, null);
  assert.equal(info.remainingSeconds, null); assert.equal(info.state, 'unknown');
  assert.equal(info.endingSoon, false); assert.match(info.guidance, /does not mean unlimited/);
});

test('access window: invalid internal deadlines do not silently become unlimited', () => {
  for (const value of [NaN, Infinity, -1, 1.5, null, '2099-01-01', 8640000000000001])
    assert.throws(() => accessWindow([value]), /ACCESS_WINDOW_INVALID/);
});

async function fixture(t, { serviceDeadline = null, codingDeadline = null, readOnlyDeadline = null } = {}) {
  const base = await mkTempDir('.lb-access-window-');
  const root = path.join(base, 'project'), archiveDirectory = path.join(base, 'jobs');
  await fs.mkdir(root, { mode: 0o700 });
  const token = crypto.randomBytes(32).toString('hex'), configPath = path.join(base, 'config.json');
  const workspace = { id: 'window-test', name: 'window test', root, token, enabled: true,
    write: !readOnlyDeadline, commands: !readOnlyDeadline, shell: false, desktop: false,
    ...(readOnlyDeadline ? { publicReadOnly: true, expiresAt: new Date(readOnlyDeadline).toISOString() } : {}) };
  await fs.writeFile(configPath, JSON.stringify({ version: 2, workspaces: [workspace] }), { mode: 0o600 });
  const bridge = createApp({ configPath, audit: new AuditLog(path.join(base, 'audit.jsonl')), archiveDirectory,
    getServiceDeadline: () => serviceDeadline, codingGuard: codingDeadline ? { id: workspace.id, root, token, deadline: codingDeadline,
      signal: new AbortController().signal } : null });
  const http = await new Promise(resolve => { const s = bridge.app.listen(0, '127.0.0.1', () => resolve(s)); });
  const client = new Client({ name: 'generic-access-window-sdk', version: '1' });
  t.after(async () => {
    await client.close().catch(() => {}); await bridge.close(); http.closeAllConnections();
    await new Promise(resolve => http.close(resolve)); await fs.rm(base, { recursive: true, force: true });
  });
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + http.address().port + '/mcp/' + token)));
  const discovery = await client.listTools(); // Cache and validate the advertised output schemas.
  const call = async (name, args = {}) => {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(result.isError, undefined, JSON.stringify(result)); return result.structuredContent;
  };
  return { call, client, bridge, archiveDirectory, configPath, workspace, discovery };
}

test('access window: discovered connection/workspace expose the earliest known close time', async t => {
  const closeAt = Date.now() + 240000;
  const { call } = await fixture(t, { serviceDeadline: closeAt, codingDeadline: closeAt + 20000 });
  for (const name of ['connection_info', 'workspace_info']) {
    const info = await call(name);
    assert.ok(info.accessWindow, 'Agent cannot see the server deadline');
    assert.equal(info.accessWindow.expiresAt, new Date(closeAt).toISOString());
    assert.equal(info.accessWindow.deadlineKnown, true);
    assert.equal(info.accessWindow.endingSoon, true);
    assert.ok(info.accessWindow.remainingSeconds > 0 && info.accessWindow.remainingSeconds <= 240);
    assert.equal(info.accessWindow.advisoryOnly, true);
  }
});

test('access window: ordinary local sessions remain unknown and retain domain errors', async t => {
  const { call, client, discovery } = await fixture(t);
  assert.match(client.getInstructions(), /accessWindow.*PROJECT_PLAN.md/);
  for (const name of ['connection_info', 'workspace_info']) {
    const info = await call(name);
    assert.equal(info.accessWindow.deadlineKnown, false);
    assert.equal(info.accessWindow.remainingSeconds, null);
    assert.ok(JSON.stringify(discovery.tools.find(tool => tool.name === name).outputSchema).includes('accessWindow'));
  }
  const missing = await client.callTool({ name: 'read_file', arguments: { path: 'missing.txt' } });
  assert.equal(missing.isError, true); assert.equal(missing.structuredContent.error.code, 'ENOENT');
});

test('access window: read-only workspace expiry is reloaded without changing permissions', async t => {
  const first = Date.now() + 900000;
  const { call, configPath, workspace, discovery } = await fixture(t, { serviceDeadline: first + 60000, readOnlyDeadline: first });
  const before = await call('workspace_info');
  assert.equal(before.write, false); assert.equal(before.commands, false);
  assert.equal(before.accessWindow.expiresAt, new Date(first).toISOString());
  assert.equal(discovery.tools.some(tool => tool.name === 'run_command'), false);
  workspace.expiresAt = new Date(first - 800000).toISOString();
  await fs.writeFile(configPath, JSON.stringify({ version: 2, workspaces: [workspace] }), { mode: 0o600 });
  const after = await call('workspace_info');
  assert.equal(after.accessWindow.expiresAt, workspace.expiresAt);
  assert.equal(after.accessWindow.endingSoon, true);
  assert.equal(after.write, false); assert.equal(after.commandMode, 'disabled');
});

test('access window: command start/poll/list/cancel use live hints without archiving them', async t => {
  const deadline = Date.now() + 180000;
  const { call, bridge, archiveDirectory } = await fixture(t, { serviceDeadline: deadline });
  const job = await call('run_command', { command: 'printf window-output; sleep 10', timeoutSeconds: 30 });
  assert.equal(job.completed, false); assert.equal(job.sandboxed, true); assert.equal(job.timeoutSeconds, 30);
  const output = await call('get_command_output', { jobId: job.jobId });
  const list = await call('list_commands');
  assert.ok(list.jobs.some(item => item.jobId === job.jobId));
  const canceled = await call('cancel_command', { jobId: job.jobId });
  for (const info of [job, output, list, canceled]) {
    assert.equal(info.accessWindow.expiresAt, new Date(deadline).toISOString());
    assert.equal(info.accessWindow.endingSoon, true); assert.equal(info.accessWindow.advisoryOnly, true);
  }
  const final = await call('get_command_output', { jobId: job.jobId, waitMs: 5000 });
  assert.equal(final.completed, true); assert.equal(final.success, false);
  await bridge.jobs.waitIdle();
  const archived = await fs.readFile(path.join(archiveDirectory, job.jobId + '.json'), 'utf8');
  assert.equal(archived.includes('accessWindow'), false, 'historical results must not retain a stale live budget');
});
