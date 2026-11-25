'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { initPublic, modifyWorkspace, showUrl } = require('../src/setup.cjs');
const { loadConfig, matchWorkspace } = require('../src/config.cjs');
const { assertPublicReady } = require('../src/public.cjs');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { start } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

async function fixture(t) {
  const base = await mkTempDir('.lb-public-');
  t.after(async () => fs.rm(base, { recursive: true, force: true }));
  const project = path.join(base, 'project');
  const config = path.join(base, 'private', 'public.json');
  const audit = path.join(base, 'audit', 'audit.jsonl');
  await fs.mkdir(project, { mode: 0o700 });
  return { base, project, config, audit };
}

test('independent TTL credential is immutable read-only, expires and has credential-free audit', async t => {
  const { project, config, audit } = await fixture(t);
  await assert.rejects(initPublic(project, 10, 'trial', undefined, audit), /PUBLIC_CONFIG_REQUIRED/);
  await assert.rejects(initPublic(project, 61, 'trial', config, audit), /PUBLIC_CONFIG_REQUIRED/);
  const created = await initPublic(project, 1, 'trial', config, audit);
  assert.equal(created.publicReadOnly, true);
  assert.equal(created.write, false);
  const [w] = await loadConfig(config);
  assert.equal(w.shell, false);
  assert.equal(w.write, false);
  assert.equal(matchWorkspace([w], w.token)?.id, created.id);
  await assert.rejects(modifyWorkspace(created.id, 'set-write', true, config, audit), /PUBLIC_READ_ONLY/);
  assert.equal((await showUrl(6793, config)).length, 1);
  const raw = JSON.parse(await fs.readFile(config, 'utf8'));
  raw.workspaces[0].expiresAt = new Date(Date.now() - 1000).toISOString();
  await fs.writeFile(config, JSON.stringify(raw), { mode: 0o600 });
  assert.equal(matchWorkspace(await loadConfig(config), w.token), null);
  assert.equal((await showUrl(6793, config)).length, 0);
  await assert.rejects(modifyWorkspace(created.id, 'enable', undefined, config, audit), /PUBLIC_EXPIRED/);
  await modifyWorkspace(created.id, 'disable', undefined, config, audit);
  const log = await fs.readFile(audit, 'utf8');
  assert.equal(log.includes(w.token), false);
  assert.equal(log.includes(project), false);
  raw.workspaces[0].write = true;
  await fs.writeFile(config, JSON.stringify(raw), { mode: 0o600 });
  await assert.rejects(loadConfig(config), /CONFIG_INVALID/);
});

test('preflight rejects writable code, dependencies, test workspace and external symlinks', async t => {
  const { base, project: workspace } = await fixture(t);
  const app = path.join(base, 'app');
  await fs.mkdir(path.join(app, 'src'), { recursive: true });
  await fs.mkdir(path.join(app, 'node_modules'));
  for (const file of ['package.json', 'package-lock.json', 'src/server.cjs'])
    await fs.writeFile(path.join(app, file), '{}');
  const node = path.join(base, 'node');
  await fs.writeFile(node, 'node');
  const args = { homeRoot: base, projectRoot: app, workspaceRoot: workspace, nodeExecutable: node };
  if (process.platform !== 'linux') return;
  // Set fixture modes explicitly: default mkdir/writeFile modes follow the process umask
  // (e.g. Ubuntu desktop 0002 yields group-writable paths that the preflight must reject).
  for (const dir of [app, path.join(app, 'src'), path.join(app, 'node_modules')]) await fs.chmod(dir, 0o755);
  for (const file of ['package.json', 'package-lock.json', 'src/server.cjs']) await fs.chmod(path.join(app, file), 0o644);
  await fs.chmod(node, 0o644);
  assert.equal((await assertPublicReady(args)).ready, true);
  await fs.chmod(app, 0o775);
  await assert.rejects(assertPublicReady(args), /PUBLIC_UNTRUSTED_PATH/);
  await fs.chmod(app, 0o755);
  await fs.chmod(path.join(app, 'src/server.cjs'), 0o664);
  await assert.rejects(assertPublicReady(args), /PUBLIC_UNTRUSTED_PATH/);
  await fs.chmod(path.join(app, 'src/server.cjs'), 0o644);
  await fs.chmod(path.join(app, 'node_modules'), 0o777);
  await assert.rejects(assertPublicReady(args), /PUBLIC_UNTRUSTED_PATH/);
  await fs.chmod(path.join(app, 'node_modules'), 0o755);
  await fs.chmod(workspace, 0o755);
  await assert.rejects(assertPublicReady(args), /PUBLIC_UNTRUSTED_PATH/);
  await fs.chmod(workspace, 0o700);
  await fs.symlink(path.join(base, 'node'), path.join(app, 'src', 'outside.cjs'));
  await assert.rejects(assertPublicReady(args), /PUBLIC_PATH_SCOPE/);
});

async function externalFixture(t) {
  // A secure real ancestor chain, with a simulated home beside the mounted
  // workspace. /tmp is deliberately unsuitable: its parent is world writable.
  const base = await mkTempDir('.lb-external-workspace-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const home = path.join(base, 'home'), app = path.join(home, 'app');
  const mount = path.join(base, 'media'), workspace = path.join(mount, 'reference');
  for (const dir of [home, app, path.join(app, 'src'), path.join(app, 'node_modules'), mount, workspace])
    await fs.mkdir(dir, { mode: 0o700 });
  const node = path.join(home, 'node');
  for (const file of [node, ...['package.json', 'package-lock.json', 'src/server.cjs'].map(f => path.join(app, f))])
    await fs.writeFile(file, '{}', { mode: 0o600 });
  return { base, home, app, mount, workspace, node,
    args: { homeRoot: home, projectRoot: app, workspaceRoot: workspace, nodeExecutable: node } };
}

test('public preflight accepts a private workspace outside home while keeping runtime scoped to home', async t => {
  const f = await externalFixture(t);
  const before = await fs.stat(f.workspace);
  assert.equal((await assertPublicReady(f.args)).workspace, f.workspace);
  assert.equal((await fs.stat(f.workspace)).mode, before.mode);
  // Moving runtime or Node outside home is still refused.
  const externalApp = path.join(f.base, 'external-app');
  await fs.mkdir(externalApp, { mode: 0o700 });
  await assert.rejects(assertPublicReady({ ...f.args, projectRoot: externalApp }), /PUBLIC_PATH_SCOPE/);
  const externalNode = path.join(f.base, 'node');
  await fs.writeFile(externalNode, '{}', { mode: 0o600 });
  await assert.rejects(assertPublicReady({ ...f.args, nodeExecutable: externalNode }), /PUBLIC_PATH_SCOPE/);
});

test('external workspace preflight rejects writable ancestors, symlink aliases and non-private roots', async t => {
  const f = await externalFixture(t);
  for (const mode of [0o775, 0o777]) {
    await fs.chmod(f.mount, mode);
    await assert.rejects(assertPublicReady(f.args), /PUBLIC_UNTRUSTED_PATH/);
    assert.equal((await fs.stat(f.mount)).mode & 0o777, mode);
  }
  await fs.chmod(f.mount, 0o755);
  await fs.chmod(f.workspace, 0o755);
  await assert.rejects(assertPublicReady(f.args), /PUBLIC_UNTRUSTED_PATH/);
  await fs.chmod(f.workspace, 0o700);
  const alias = path.join(f.base, 'alias');
  await fs.symlink(f.mount, alias);
  await assert.rejects(assertPublicReady({ ...f.args, workspaceRoot: path.join(alias, 'reference') }), /PUBLIC_UNTRUSTED_PATH/);
  await fs.symlink(f.workspace, path.join(f.mount, 'alias'));
  await assert.rejects(assertPublicReady({ ...f.args, workspaceRoot: path.join(f.mount, 'alias') }), /PUBLIC_UNTRUSTED_PATH/);
  // LB_TEMP_EXCEPTION: assertPublicReady must reject the world-writable /tmp ancestor chain.
  const unsafe = await mkTempDir('.lb-external-unsafe-', { location: 'system-tmp' });
  t.after(() => fs.rm(unsafe, { recursive: true, force: true }));
  await assert.rejects(assertPublicReady({ ...f.args, workspaceRoot: unsafe }), /PUBLIC_UNTRUSTED_PATH/);
});

test('public start refuses absent acknowledgement and expired config without binding', async t => {
  const { project, config, audit } = await fixture(t);
  await initPublic(project, 1, 'trial', config, audit);
  await assert.rejects(start({ configPath: config, auditPath: audit, port: 0 }), /PUBLIC_ACK_REQUIRED/);
  const raw = JSON.parse(await fs.readFile(config, 'utf8'));
  raw.workspaces[0].expiresAt = new Date(Date.now() - 1000).toISOString();
  await fs.writeFile(config, JSON.stringify(raw));
  await assert.rejects(start({ configPath: config, auditPath: audit, port: 0 }), /PUBLIC_CONFIG_INVALID/);
});

test('live public MCP session loses access on expiry, extended TTL or downgraded marker', { timeout: 10000 }, async t => {
  const { project, config, audit } = await fixture(t);
  await fs.writeFile(path.join(project, 'hello.py'), 'print("test")\n');
  await initPublic(project, 1, 'trial', config, audit);
  const [w] = await loadConfig(config);
  const { createApp } = require('../src/server.cjs');
  const bridge = createApp({ configPath: config, audit: { record: async () => {} },
    publicGuard: { id: w.id, root: w.root, deadline: Date.parse(w.expiresAt) } });
  const server = await new Promise(resolve => {
    const http = bridge.app.listen(0, '127.0.0.1', () => resolve(http));
  });
  t.after(async () => { await bridge.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const url = `http://127.0.0.1:${server.address().port}/mcp/${w.token}`;
  const post = (method, params, sid) => fetch(url, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
      ...(sid ? { 'Mcp-Session-Id': sid } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const begin = await post('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  assert.equal(begin.status, 200);
  const sid = begin.headers.get('mcp-session-id');
  assert.ok(sid);
  const call = await post('tools/call', { name: 'write_file', arguments: { path: 'hello.py', content: 'bad', expectedVersion: 'new' } }, sid);
  assert.equal(call.status, 200);
  assert.equal((await call.json()).result.isError, true);
  const raw = JSON.parse(await fs.readFile(config, 'utf8'));
  raw.workspaces[0].expiresAt = new Date(Date.now() - 1000).toISOString();
  await fs.writeFile(config, JSON.stringify(raw));
  assert.equal((await post('tools/list', {}, sid)).status, 404);
  raw.workspaces[0].expiresAt = new Date(Date.parse(w.expiresAt) + 60000).toISOString();
  await fs.writeFile(config, JSON.stringify(raw));
  assert.equal((await post('tools/list', {}, sid)).status, 404);
  raw.workspaces[0].expiresAt = w.expiresAt;
  raw.workspaces[0].publicReadOnly = false;
  delete raw.workspaces[0].expiresAt;
  await fs.writeFile(config, JSON.stringify(raw));
  assert.equal((await post('tools/list', {}, sid)).status, 404);
});

test('read-only public workflow preserves SDK errors, reconnects and revokes existing sessions', { timeout: 15000 }, async t => {
  const { project, config, audit } = await fixture(t);
  const content = 'LocalBridge synthetic fixture\n中文与 emoji 🛠️\n';
  await fs.writeFile(path.join(project, 'hello.txt'), content, { mode: 0o600 });
  const created = await initPublic(project, 1, 'read-only SDK check', config, audit);
  const [w] = await loadConfig(config);
  const { createApp } = require('../src/server.cjs');
  const bridge = createApp({ configPath: config, audit: new AuditLog(audit),
    publicGuard: { id: w.id, root: w.root, deadline: Date.parse(w.expiresAt) } });
  const http = await new Promise(resolve => { const s = bridge.app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = 'http://127.0.0.1:' + http.address().port;
  const clients = [];
  t.after(async () => {
    for (const client of clients) await client.close().catch(() => {});
    await bridge.close(); http.closeAllConnections(); await new Promise(resolve => http.close(resolve));
  });
  const connect = async () => {
    const client = new Client({ name: 'read-only-public-check', version: '1' });
    const transport = new StreamableHTTPClientTransport(new URL(base + '/mcp/' + w.token));
    clients.push(client); await client.connect(transport, { timeout: 5000 });
    const tools = (await client.listTools()).tools;
    assert.equal(tools.length, 12);
    assert.ok(!tools.some(tool => tool.name === 'run_command' || tool.name.startsWith('desktop_')));
    return { client, transport };
  };
  const post = (token, method, params, sessionId) => fetch(base + '/mcp/' + token, {
    method: 'POST', signal: AbortSignal.timeout(5000), headers: {
      'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
      ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id: 123, method, params })
  });
  const first = await connect();
  const info = (await first.client.callTool({ name: 'connection_info', arguments: {} })).structuredContent;
  assert.equal(info.commandsEnabled, false);
  const read = await first.client.callTool({ name: 'read_file', arguments: { path: 'hello.txt' } });
  assert.equal(read.structuredContent.content, content);
  for (const [name, args, code] of [
    ['write_file', { path: 'hello.txt', content: 'forbidden', expectedVersion: read.structuredContent.version }, 'PERMISSION_DENIED'],
    ['read_file', { path: '../outside.txt' }, 'PATH_DENIED'],
    ['read_file', { path: 'missing.txt' }, 'ENOENT']
  ]) {
    const result = await first.client.callTool({ name, arguments: args });
    assert.equal(result.isError, true); assert.equal(result.structuredContent.error.code, code);
    assert.ok(result.structuredContent.error.requestId);
  }
  const command = await post(w.token, 'tools/call', { name: 'run_command', arguments: { command: 'echo forbidden' } }, first.transport.sessionId);
  assert.equal(command.status, 200);
  const rejected = (await command.json()).result;
  assert.equal(rejected.isError, true); assert.equal(rejected.structuredContent.error.code, 'TOOL_NOT_FOUND');
  const wrong = await post('0'.repeat(64), 'tools/list', {});
  assert.equal(wrong.status, 404);
  // A browser navigation is not an MCP handshake. Keep this distinct from bad credentials.
  const browser = await fetch(base + '/mcp/' + w.token, { signal: AbortSignal.timeout(5000) });
  assert.equal(browser.status, 400); assert.equal((await browser.json()).error, 'INITIALIZE_REQUIRED');
  assert.equal((await fetch(base + '/mcp/' + '0'.repeat(64), { signal: AbortSignal.timeout(5000) })).status, 404);
  await first.transport.terminateSession(); await first.client.close();
  const second = await connect();
  assert.equal((await second.client.callTool({ name: 'read_file', arguments: { path: 'hello.txt' } })).structuredContent.content, content);
  await modifyWorkspace(created.id, 'disable', undefined, config, audit);
  assert.equal((await post(w.token, 'tools/list', {}, second.transport.sessionId)).status, 404);
  assert.equal((await post(w.token, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'rejected', version: '1' } })).status, 404);
  assert.equal(await fs.readFile(path.join(project, 'hello.txt'), 'utf8'), content);
  assert.equal((await fs.readFile(audit, 'utf8')).includes(w.token), false);
});
