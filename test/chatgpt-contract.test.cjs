'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
async function fixture(t) {
  const base = await mkTempDir('.lb-chat-contract-'), root = path.join(base, 'project');
  await fs.mkdir(root, { mode: 0o700 });
  const configPath = path.join(base, 'config.json'), token = crypto.randomBytes(32).toString('hex');
  await fs.writeFile(configPath, JSON.stringify({ version: 2, workspaces: [{ id: 'chat-contract', name: 'contract', root,
    token, enabled: true, write: true, commands: true, shell: false }] }), { mode: 0o600 });
  const bridge = createApp({ configPath, audit: new AuditLog(path.join(base, 'audit.jsonl')) });
  const http = await new Promise(resolve => { const server = bridge.app.listen(0, '127.0.0.1', () => resolve(server)); });
  const client = new Client({ name: 'schema-validating-client', version: '1' });
  const transport = new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + http.address().port + '/mcp/' + token));
  t.after(async () => { await client.close().catch(() => {}); await bridge.close(); http.closeAllConnections();
    await new Promise(resolve => http.close(resolve)); await fs.rm(base, { recursive: true, force: true }); });
  await client.connect(transport); await client.listTools(); // Crucial: cache the advertised output schemas.
  return { client, bridge, root };
}
test('LB-003: official SDK preserves domain errors after tool discovery instead of InvalidParams', async t => {
  const { client } = await fixture(t);
  const result = await client.callTool({ name: 'read_file', arguments: { path: 'missing.txt' } });
  assert.equal(result.isError, true); assert.equal(result.structuredContent.error.code, 'ENOENT');
});
test('LB-003: schema-valid error categories and model-visible recovery survive the SDK client', async t => {
  const { client } = await fixture(t);
  const call = (name, args) => client.callTool({ name, arguments: args });
  const file = await call('write_file', { path: 'code.txt', content: 'first\n', expectedVersion: 'new' });
  const cases = [
    ['read_file', { path: 'missing.txt' }, 'ENOENT', 'filesystem'],
    ['read_file', { path: '../outside.txt' }, 'PATH_DENIED', 'permission'],
    ['write_file', { path: 'code.txt', content: 'never' }, 'INVALID_ARGUMENT', 'validation'],
    ['git_status', { path: '.' }, 'GIT_ERROR', 'git'],
    ['apply_patch', { path: 'code.txt', expectedVersion: 'sha256:' + '0'.repeat(64), hunks: [{ oldText: 'first', newText: 'never' }], dryRun: true }, 'STALE_FILE', 'conflict'],
    ['apply_patch', { path: 'code.txt', expectedVersion: file.structuredContent.version, hunks: [{ oldText: 'missing-anchor', newText: 'never' }], dryRun: true }, 'PATCH_CONFLICT', 'conflict'],
    ['get_command_output', { jobId: 'missing-job' }, 'JOB_NOT_FOUND', 'job']
  ];
  for (const [name, args, code, category] of cases) {
    const result = await call(name, args), error = result.structuredContent.error;
    assert.equal(result.isError, true); assert.equal(error.code, code); assert.equal(error.category, category);
    assert.equal(error.actionMayHaveCompleted, false); assert.ok(error.recovery); assert.ok(error.requestId);
    assert.equal(JSON.parse(result.content[1].text).error.requestId, error.requestId);
    assert.match(result.content[0].text, new RegExp('^' + code));
  }
  assert.equal((await call('read_file', { path: 'code.txt' })).structuredContent.content, 'first\n');
});
test('LB-003: advertised contract still rejects a malformed success, even when errors are allowed', async t => {
  const { client } = await fixture(t);
  const schema = (await client.listTools()).tools.find(tool => tool.name === 'read_file').outputSchema;
  const { AjvJsonSchemaValidator } = require('@modelcontextprotocol/sdk/validation/ajv');
  const validate = new AjvJsonSchemaValidator().getValidator(schema);
  assert.equal(validate({}).valid, false);
  assert.equal(validate({ error: { code: 'ENOENT' } }).valid, false);
});

test('SDK recovery workflow corrects rejected input and reconciles stale edits without losing user changes', async t => {
  const { client, root } = await fixture(t);
  const call = (name, args) => client.callTool({ name, arguments: args });
  const original = await call('write_file', { path: 'calc.py', content: 'def add(a,b): return a-b\n# user note: original\n', expectedVersion: 'new' });
  const patch = { path: 'calc.py', expectedVersion: original.structuredContent.version,
    hunks: [{ oldText: 'a-b', newText: 'a+b' }] };
  const invalid = await call('apply_patch', { ...patch, dryrun: true });
  assert.equal(invalid.isError, true);
  assert.equal(invalid.structuredContent.error.code, 'INVALID_ARGUMENT');
  assert.match(invalid.structuredContent.error.recovery, /dryRun/);
  assert.equal((await call('read_file', { path: 'calc.py' })).structuredContent.version, patch.expectedVersion);
  // A user edits between the agent's read and its next write, outside MCP.
  await fs.writeFile(path.join(root, 'calc.py'), 'def add(a,b): return a-b\n# user note: preserve me\n');
  const stale = await call('apply_patch', { ...patch, dryRun: false });
  assert.equal(stale.isError, true);
  assert.equal(stale.structuredContent.error.code, 'STALE_FILE');
  const current = (await call('read_file', { path: 'calc.py' })).structuredContent;
  assert.match(current.content, /preserve me/);
  const reconciled = { ...patch, expectedVersion: current.version };
  const preview = await call('apply_patch', { ...reconciled, dryRun: true });
  assert.ok(!preview.isError);
  assert.equal((await call('read_file', { path: 'calc.py' })).structuredContent.version, current.version);
  const fixed = await call('apply_patch', reconciled);
  assert.ok(!fixed.isError);
  assert.equal(fixed.structuredContent.version, preview.structuredContent.proposedVersion);
  assert.equal((await call('read_file', { path: 'calc.py' })).structuredContent.content,
    'def add(a,b): return a+b\n# user note: preserve me\n');
});
