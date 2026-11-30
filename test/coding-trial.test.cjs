'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { runLocalCodingTrial, ACK } = require('../scripts/coding-trial.cjs');
const { createApp } = require('../src/server.cjs');
const { init } = require('../src/setup.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');

async function fixture(t) {
  const root = await mkTempDir('.lb-coding-check-');
  // LB_TEMP_EXCEPTION: credentials/socket fixture must remain in the masked LocalBridge state root; t.after cleans it.
  const stateParent = await mkTempDir('.lb-state-fixture-', { location: 'credential-state' });
  await fs.writeFile(path.join(root, 'original.txt'), 'keep original\n', { mode: 0o600 });
  t.after(async () => { await fs.rm(root, { recursive: true }); await fs.rm(stateParent, { recursive: true }); });
  return { root, stateParent };
}
async function clientFor(t, url) {
  const client = new Client({ name: 'coding-window-test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url)), { timeout: 5000 });
  await client.listTools(); t.after(() => client.close().catch(() => {}));
  return { client, call: async (name, args = {}) => {
    const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 5000 });
    assert.equal(result.isError, undefined); return result.structuredContent;
  } };
}
async function status(url, sessionId) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream', ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: sessionId ? 'tools/list' : 'initialize', params: {} }),
    signal: AbortSignal.timeout(5000) });
  await response.body?.cancel(); return response.status;
}

test('coding trial rejects missing local acknowledgement, invalid deadlines and unsafe roots before readiness', async () => {
  await assert.rejects(runLocalCodingTrial({}), /CODING_ACK_REQUIRED/);
  await assert.rejects(runLocalCodingTrial({ ack: ACK, windowMs: 1800001 }), /CODING_WINDOW_INVALID/);
  await assert.rejects(runLocalCodingTrial({ ack: ACK, until: 'not-a-date' }), /TRIAL_DEADLINE_INVALID/);
  await assert.rejects(runLocalCodingTrial({ ack: ACK, until: '2020-01-01T00:00:00.000Z' }), /TRIAL_DEADLINE_EXPIRED/);
  await assert.rejects(runLocalCodingTrial({ ack: ACK, root: os.homedir() }), /CODING_ROOT_SCOPE/);
  await assert.rejects(runLocalCodingTrial({ ack: ACK, root: path.resolve(__dirname, '..') }), /CODING_ROOT_SCOPE/);
});

test('coding trial refuses symlink roots, unsafe private state and credentials within a project', async t => {
  const f = await fixture(t), alias = f.root + '-alias';
  await fs.symlink(f.root, alias); t.after(() => fs.unlink(alias));
  await assert.rejects(runLocalCodingTrial({ ...f, root: alias, ack: ACK }), /CODING_PATH_UNTRUSTED/);
  await assert.rejects(runLocalCodingTrial({ ...f, stateParent: path.join(f.root, 'state'), ack: ACK }), /CODING_ROOT_SCOPE/);
  await fs.chmod(f.stateParent, 0o755);
  await assert.rejects(runLocalCodingTrial({ ...f, ack: ACK }), /CODING_PATH_UNTRUSTED/);
});

test('coding root preflight supports external workspaces using the same trusted ancestor policy', async t => {
  const f = await fixture(t), home = path.join(f.stateParent, 'home');
  await fs.mkdir(home, { mode: 0o700 });
  const script = "require('./scripts/coding-trial.cjs').checkRoot(process.argv[1], require('node:path').join(require('node:os').homedir(), '.local/state/localbridge-linux/coding-trials')).then(root => console.log(root)).catch(e => {console.error(e.message); process.exitCode = 1;})";
  const run = () => promisify(execFile)(process.execPath, ['-e', script, f.root],
    { cwd: path.resolve(__dirname, '..'), env: { ...process.env, HOME: home }, timeout: 5000 });
  assert.equal((await run()).stdout.trim(), f.root);
  await fs.chmod(f.root, 0o755);
  await assert.rejects(run(), e => { assert.match(e.stderr, /CODING_PATH_UNTRUSTED/); return true; });
  assert.equal((await fs.stat(f.root)).mode & 0o777, 0o755);
});

test('local coding window writes through real MCP, kills its running job, revokes both sessions and preserves project changes', async t => {
  const f = await fixture(t); let credentialFile, token, jobId;
  const report = await runLocalCodingTrial({ ...f, ack: ACK, windowMs: 20000, onReady: async context => {
    credentialFile = context.credentialFile;
    assert.equal((await fs.stat(credentialFile)).mode & 0o777, 0o600);
    const offer = JSON.parse(await fs.readFile(credentialFile, 'utf8')); token = new URL(offer.mcpUrl).pathname.split('/').pop();
    const { call } = await clientFor(t, offer.mcpUrl);
    const connection = await call('connection_info');
    assert.equal(Date.parse(connection.accessWindow.expiresAt), Date.parse(offer.until) - 5000);
    assert.equal(connection.accessWindow.endingSoon, true); // Include cleanup reserve, not only authorization expiry.
    await call('write_file', { path: 'change.txt', content: 'preserved change\n', expectedVersion: 'new' });
    const job = await call('run_command', { command: 'printf running > started.txt; sleep 60; printf BAD > late.txt', waitMs: 0, timeoutSeconds: 70 });
    assert.equal(job.sandboxed, true); jobId = job.jobId;
    const end = Date.now() + 3000;
    while (Date.now() < end) {
      try { if (await fs.readFile(path.join(f.root, 'started.txt'), 'utf8') === 'running') break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.equal(await fs.readFile(path.join(f.root, 'started.txt'), 'utf8'), 'running');
    context.stop('completed');
  } });
  assert.equal(report.success, true, JSON.stringify(report));
  assert.equal(report.publicAccess, false); assert.equal(report.externalMcpVerified, false);
  assert.equal(report.stopReason, 'completed'); assert.equal(report.commandsStopped, true);
  assert.equal(report.credentialsRemoved, true); assert.equal(report.backendClosed, true);
  assert.equal(report.checks.filter(c => c.name.startsWith('revoked-') && c.passed).length, 2);
  assert.equal(await fs.readFile(path.join(f.root, 'original.txt'), 'utf8'), 'keep original\n');
  assert.equal(await fs.readFile(path.join(f.root, 'change.txt'), 'utf8'), 'preserved change\n');
  await assert.rejects(fs.stat(path.join(f.root, 'late.txt')), { code: 'ENOENT' });
  await assert.rejects(fs.stat(credentialFile), { code: 'ENOENT' });
  assert.ok((await fs.readdir(f.stateParent)).includes('jobs'));
  const audit = await fs.readFile(path.join(f.stateParent, 'audit.jsonl'), 'utf8');
  assert.ok(audit.includes(jobId)); assert.equal(audit.includes(token), false);
  assert.equal(JSON.stringify(report).includes(token), false);
  assert.equal((await fs.readdir(f.stateParent)).filter(name => name.startsWith('window-')).length, 0);
});

test('local coding window expires on its original absolute deadline without removing the project', async t => {
  const f = await fixture(t), until = new Date(Date.now() + 8000).toISOString();
  const report = await runLocalCodingTrial({ ...f, ack: ACK, windowMs: 10000, until });
  assert.equal(report.success, true, JSON.stringify(report));
  assert.equal(report.until, until); assert.equal(report.stopReason, 'expired');
  assert.ok(Date.now() <= Date.parse(until) + 1000);
  assert.equal(await fs.readFile(path.join(f.root, 'original.txt'), 'utf8'), 'keep original\n');
});

test('local coding panic stops only its window and retains original data', async t => {
  const f = await fixture(t);
  const report = await runLocalCodingTrial({ ...f, ack: ACK, windowMs: 20000, onReady: ({ stop }) => stop('panic') });
  assert.equal(report.success, true, JSON.stringify(report)); assert.equal(report.stopReason, 'panic');
  assert.equal(await fs.readFile(path.join(f.root, 'original.txt'), 'utf8'), 'keep original\n');
});

test('permission revocation refuses another command immediately and then closes the local window', async t => {
  const f = await fixture(t);
  const report = await runLocalCodingTrial({ ...f, ack: ACK, windowMs: 20000, onReady: async context => {
    const { mcpUrl } = JSON.parse(await fs.readFile(context.credentialFile, 'utf8'));
    const config = JSON.parse(await fs.readFile(context.configPath, 'utf8'));
    config.workspaces[0].commands = false;
    await fs.writeFile(context.configPath, JSON.stringify(config), { mode: 0o600 });
    assert.equal(await status(mcpUrl), 404);
  } });
  assert.equal(report.success, true, JSON.stringify(report)); assert.equal(report.stopReason, 'workspace-revoked');
});

test('invalid config fails closed and still removes credentials and closes the backend', async t => {
  const f = await fixture(t);
  const report = await runLocalCodingTrial({ ...f, ack: ACK, windowMs: 20000, onReady: async context => {
    await fs.writeFile(context.configPath, '{', { mode: 0o600 });
  } });
  assert.equal(report.success, false); assert.equal(report.stopReason, 'workspace-revoked');
  assert.equal(report.credentialRevoked, false); assert.equal(report.credentialsRemoved, true);
  assert.equal(report.backendClosed, true); assert.equal(report.commandsStopped, true);
});

test('coding server guard pins mode, root, token, workspace count and original deadline for old and new sessions', async t => {
  const f = await fixture(t), config = path.join(f.stateParent, 'config.json'), auditPath = path.join(f.stateParent, 'guard-audit.jsonl');
  await init(f.root, 'pinned', config, auditPath);
  const raw = JSON.parse(await fs.readFile(config, 'utf8')), w = raw.workspaces[0], abort = new AbortController();
  w.linuxObservation = { hostObserve: true, sources: [{ id: 'fixture', unit: 'fixture.service', manager: 'system', status: true }] };
  await fs.writeFile(config, JSON.stringify(raw), { mode: 0o600 });
  const originalDeadline = Date.now() + 1500;
  const descriptor = { id: w.id, root: w.root, token: w.token, deadline: originalDeadline, signal: abort.signal };
  const bridge = createApp({ configPath: config, audit: new AuditLog(auditPath), codingGuard: descriptor });
  const http = await new Promise(resolve => { const s = bridge.app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { await bridge.close(); http.closeAllConnections(); await new Promise(resolve => http.close(resolve)); });
  const url = 'http://127.0.0.1:' + http.address().port + '/mcp/' + w.token;
  const alternateRoot = path.join(f.root, 'alternate'); await fs.mkdir(alternateRoot, { mode: 0o700 });
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'guard-test', version: '1' } } }) });
  const sid = response.headers.get('mcp-session-id'); assert.equal(response.status, 200); await response.body?.cancel();
  const catalog = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
    'Mcp-Session-Id': sid }, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) });
  const tools = (await catalog.json()).result.tools.map(tool => tool.name);
  for (const name of ['list_capabilities', 'inspect_environment', 'query_diagnostics']) assert.equal(tools.includes(name), false, name);
  for (const patch of [{ shell: true }, { root: alternateRoot }, { desktop: true }, { write: false }, { enabled: false }, { token: crypto.randomBytes(32).toString('hex') }]) {
    const changed = JSON.parse(JSON.stringify(raw)); Object.assign(changed.workspaces[0], patch);
    await fs.writeFile(config, JSON.stringify(changed), { mode: 0o600 });
    assert.equal(await status(url, sid), 404); assert.equal(await status(url), 404);
  }
  const extra = JSON.parse(JSON.stringify(raw));
  extra.workspaces.push({ ...w, id: 'extra', token: crypto.randomBytes(32).toString('hex') });
  await fs.writeFile(config, JSON.stringify(extra), { mode: 0o600 });
  assert.equal(await status(url, sid), 404);
  assert.equal(await status(url.replace(w.token, extra.workspaces[1].token)), 404);
  await fs.writeFile(config, JSON.stringify(raw), { mode: 0o600 });
  descriptor.deadline = Date.now() + 1800000; descriptor.root = f.stateParent;
  await new Promise(resolve => setTimeout(resolve, Math.max(1, originalDeadline - Date.now() + 10)));
  assert.equal(await status(url, sid), 404); assert.equal(await status(url), 404);
  assert.throws(() => bridge.jobs.beforeSpawn(), /PERMISSION_DENIED/);
  abort.abort();
  assert.equal(await status(url, sid), 404); assert.equal(await status(url), 404);
});

test('replacing temporary state with a project symlink is reported and never deletes project data', async t => {
  const f = await fixture(t);
  const report = await runLocalCodingTrial({ ...f, ack: ACK, windowMs: 20000, onReady: async context => {
    const state = path.dirname(context.configPath);
    await fs.rename(state, state + '-original');
    await fs.symlink(f.root, state);
    context.stop('completed');
  } });
  assert.equal(report.success, false); assert.equal(report.credentialsRemoved, false);
  assert.equal(report.backendClosed, true); assert.equal(report.commandsStopped, true);
  assert.equal(await fs.readFile(path.join(f.root, 'original.txt'), 'utf8'), 'keep original\n');
});

test('coding guard rejects invalid or unbounded descriptors before allocating a bridge', () => {
  for (const codingGuard of [{}, { id: 'test', root: os.homedir(), token: 'a'.repeat(64),
    deadline: Date.now() + 1801000, signal: new AbortController().signal }])
    assert.throws(() => createApp({ audit: {}, codingGuard }), /CODING_GUARD_INVALID/);
});
