'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { initPublic, modifyWorkspace, showUrl } = require('../src/setup.cjs');
const { loadConfig, matchWorkspace } = require('../src/config.cjs');
const { assertPublicReady } = require('../src/public.cjs');
const { start } = require('../src/server.cjs');

async function fixture(t) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-public-'));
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
