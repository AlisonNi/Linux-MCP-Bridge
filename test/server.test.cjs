'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { start } = require('../src/server.cjs');
const { modifyWorkspace } = require('../src/setup.cjs');

test('HTTP MCP: scoped tools, default read-only, local permission update, origin and token checks', { timeout: 20000 }, async t => {
  const base = await mkTempDir('.lb-mcp-http-');
  t.after(async () => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'workspace');
  await fs.mkdir(root);
  await fs.writeFile(path.join(root, 'hello.py'), 'print("hello")\n');
  const token = crypto.randomBytes(32).toString('hex');
  const configPath = path.join(base, 'config.json');
  const workspace = { id: 'test-workspace', name: 'test', root, token, enabled: true, write: false, shell: false };
  const save = async () => fs.writeFile(configPath, JSON.stringify({ version: 1, workspaces: [workspace] }), { mode: 0o600 });
  await save();
  const auditPath = path.join(base, 'private-audit', 'audit.jsonl');
  const bridge = await start({ configPath, auditPath, port: 0 });
  t.after(async () => bridge.stop());
  const url = `http://127.0.0.1:${bridge.port}/mcp/${token}`;
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  const post = async (method, params = {}, sid, id = 1) => {
    const req = { jsonrpc: '2.0', id, method, params };
    const r = await fetch(url, { method: 'POST', headers: { ...headers, ...(sid ? { 'Mcp-Session-Id': sid } : {}) }, body: JSON.stringify(req) });
    return { status: r.status, sid: r.headers.get('mcp-session-id'), body: await r.json() };
  };
  const init = await post('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  assert.equal(init.status, 200);
  assert.ok(init.sid);
  const sid = init.sid;
  const discovery = await post('tools/list', {}, sid, 2);
  assert.equal(discovery.status, 200);
  const names = discovery.body.result.tools.map(x => x.name);
  for (const name of ['workspace_info', 'find_files', 'search_files', 'git_status', 'git_diff', 'read_file', 'write_file', 'apply_patch']) assert.ok(names.includes(name));
  assert.equal(names.includes('run_command'), false);
  const call = async (name, args = {}, id = 3) => {
    const r = await post('tools/call', { name, arguments: args }, sid, id);
    assert.equal(r.status, 200);
    const result = r.body.result;
    return { isError: !!result.isError, text: result.content[0].text };
  };
  const read = await call('read_file', { path: 'hello.py' });
  assert.equal(read.isError, false);
  const version = JSON.parse(read.text).version;
  const find = await call('find_files', { patterns: ['**/*.py'] });
  assert.deepEqual(JSON.parse(find.text).files, ['hello.py']);
  assert.equal((await call('git_status')).isError, true); // this temporary workspace is not a Git repository
  const denied = await call('write_file', { path: 'hello.py', content: 'print("updated")\n', expectedVersion: version });
  assert.equal(denied.isError, true);
  workspace.write = true;
  await save(); // local-only permission edit; server reloads config on every tool call
  const changed = await call('write_file', { path: 'hello.py', content: 'print("updated")\n', expectedVersion: version });
  assert.equal(changed.isError, false);
  assert.equal((await fs.readFile(path.join(root, 'hello.py'), 'utf8')), 'print("updated")\n');
  const stale = await call('write_file', { path: 'hello.py', content: 'bad', expectedVersion: version });
  assert.equal(stale.isError, true);
  const auditText = await fs.readFile(auditPath, 'utf8');
  assert.match(auditText, /tool\.ok/);
  assert.match(auditText, /tool\.error/);
  assert.equal(auditText.includes(token), false);
  assert.equal(auditText.includes('hello.py'), false); // audit stores tool names, not file paths or contents
  const badOrigin = await fetch(`http://127.0.0.1:${bridge.port}/healthz`, { headers: { Origin: 'https://evil.example' } });
  assert.equal(badOrigin.status, 403);
  const badToken = await fetch(`http://127.0.0.1:${bridge.port}/mcp/incorrect`);
  assert.equal(badToken.status, 404);
  await modifyWorkspace('test-workspace', 'disable', undefined, configPath, auditPath);
  assert.equal((await post('tools/list', {}, sid, 5)).status, 404);
  await modifyWorkspace('test-workspace', 'enable', undefined, configPath, auditPath);
  assert.equal((await post('tools/list', {}, sid, 6)).status, 200);
  workspace.token = crypto.randomBytes(32).toString('hex');
  await save();
  const rotated = await post('tools/list', {}, sid, 4);
  assert.equal(rotated.status, 404);
});
