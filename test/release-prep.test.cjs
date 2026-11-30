'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { z } = require('zod');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { installToolCalls, MAX_TOOL_INPUT_ELEMENTS, toolInputElementCount } = require('../src/tool-calls.cjs');

const exec = promisify(execFile);

test('toolInputElementCount matches boundary 1000 vs 1001 for arrays, objects, and nested structures', () => {
  assert.equal(MAX_TOOL_INPUT_ELEMENTS, 1000);
  // Exact 1000 array elements (top-level key "a" = 1, plus 999 items = 1000)
  assert.equal(toolInputElementCount({ a: Array.from({ length: 999 }, (_, i) => i) }, 1000), 1000);
  assert.equal(toolInputElementCount({ a: Array.from({ length: 1000 }, (_, i) => i) }, 1000), 1001);

  // Exact 1000 vs 1001 object members
  const obj1000 = {};
  for (let i = 0; i < 1000; i++) obj1000['k' + i] = i;
  assert.equal(toolInputElementCount(obj1000, 1000), 1000);
  obj1000.k1000 = 1000;
  assert.equal(toolInputElementCount(obj1000, 1000), 1001);

  // Nested arrays and objects: exact 1000 passes, 1001 stops immediately
  // 20 outer array items + 20 { items } keys + 20 * 48 = 1000 total? Wait:
  // outer(1) + 20 objects(20) + 20 'items' keys(20) + 20 * 47 = 981; + 19 extra = 1000.
  const nestedExact1000 = {
    outer: Array.from({ length: 20 }, (_, i) => ({ items: Array.from({ length: i < 19 ? 48 : 47 }, (_, j) => j) }))
  };
  assert.equal(toolInputElementCount(nestedExact1000, 1000), 1000);
  const nestedOver1000 = { outer: Array.from({ length: 50 }, () => ({ items: Array.from({ length: 25 }, (_, j) => j) })) };
  assert.equal(toolInputElementCount(nestedOver1000, 1000), 1001);
});

test('custom CallToolRequestSchema handler rejects >1000 elements before Zod validation and tool execution, while 1000 enters Zod', async () => {
  let handler = null;
  let zodCalls = 0;
  let invokeCalls = 0;
  const fakeServer = {
    server: {
      setRequestHandler(_schema, fn) { handler = fn; }
    }
  };
  const schema = {
    shape: { items: z.array(z.number()) },
    async safeParseAsync(val) {
      zodCalls += 1;
      return z.object({ items: z.array(z.number()).max(2000) }).strict().safeParseAsync(val);
    }
  };
  const tools = new Map([
    ['demo', {
      registered: { enabled: true },
      description: 'demo',
      input: schema,
      annotations: { readOnlyHint: true },
      async invoke(data) {
        invokeCalls += 1;
        return { content: [{ type: 'text', text: 'ok' }], structuredContent: { count: data.items.length } };
      }
    }]
  ]);
  installToolCalls(fakeServer, tools, { workspaceId: 'ws', runtimeInstanceId: 'rt' });

  // 1001 total elements (1 key "items" + 1000 array items) -> rejected BEFORE Zod and invoke
  const over = await handler({ params: { name: 'demo', arguments: { items: Array.from({ length: 1000 }, (_, i) => i) } } });
  assert.equal(over.isError, true);
  assert.equal(over.structuredContent.error.code, 'INVALID_ARGUMENT');
  assert.match(over.structuredContent.error.message, /maximum of 1000 elements/i);
  assert.equal(zodCalls, 0);
  assert.equal(invokeCalls, 0);

  // Exact 1000 total elements (1 key "items" + 999 array items) -> enters Zod and invokes tool
  const atLimit = await handler({ params: { name: 'demo', arguments: { items: Array.from({ length: 999 }, (_, i) => i) } } });
  assert.equal(atLimit.isError, undefined);
  assert.equal(atLimit.structuredContent.count, 999);
  assert.equal(zodCalls, 1);
  assert.equal(invokeCalls, 1);
});

test('HTTP MCP endpoint rejects >1000 elements via custom CallToolRequestSchema handler and allows normal requests', async t => {
  const base = await mkTempDir('.lb-mcp-http-');
  const project = path.join(base, 'project');
  await fs.mkdir(project, { recursive: true, mode: 0o700 });
  const token = crypto.randomBytes(32).toString('hex');
  const configPath = path.join(base, 'workspaces.json');
  const auditPath = path.join(base, 'audit.jsonl');
  await fs.writeFile(configPath, JSON.stringify({
    version: 2,
    workspaces: [{
      id: 'ws-limit', name: 'Limit Test', root: project, token,
      enabled: true, write: false, commands: false, shell: false
    }]
  }), { mode: 0o600 });

  const bridge = createApp({ configPath, audit: new AuditLog(auditPath) });
  const http = await new Promise(resolve => {
    const s = bridge.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(async () => {
    try {
      await bridge.close();
      http.closeAllConnections();
      await new Promise(resolve => http.close(resolve));
    } finally {
      await fs.rm(base, { recursive: true, force: true });
    }
  });

  const url = `http://127.0.0.1:${http.address().port}/mcp/${token}`;
  const initRes = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'limit-test', version: '1.0' } }
    })
  });
  const sid = initRes.headers.get('mcp-session-id');
  assert.ok(sid);

  // Oversized object members (>1000 keys) rejected by custom handler
  const bigObj = {};
  for (let i = 0; i < 1001; i++) bigObj['k' + i] = i;
  const overRes = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-session-id': sid },
    body: JSON.stringify({
      jsonrpc: '2.0', id: 2, method: 'tools/call',
      params: { name: 'find_files', arguments: bigObj }
    })
  });
  const overBody = await overRes.json();
  assert.equal(overBody.result?.isError, true);
  assert.equal(overBody.result?.structuredContent?.error?.code, 'INVALID_ARGUMENT');
  assert.match(overBody.result?.structuredContent?.error?.message || '', /maximum of 1000 elements/i);

  // Invalid token must return 404 BEFORE JSON parsing (malformed JSON must NOT return 400).
  const badTokenUrl = `http://127.0.0.1:${http.address().port}/mcp/${'0'.repeat(64)}`;
  const invalidTokenRes = await fetch(badTokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{not-valid-json'
  });
  assert.equal(invalidTokenRes.status, 404);
  assert.deepEqual(await invalidTokenRes.json(), { error: 'NOT_FOUND' });

  // Normal request still succeeds
  const okRes = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-session-id': sid },
    body: JSON.stringify({
      jsonrpc: '2.0', id: 3, method: 'tools/call',
      params: { name: 'list_directory', arguments: { path: '.' } }
    })
  });
  const okBody = await okRes.json();
  assert.equal(okBody.result?.isError, undefined);
  assert.equal(okBody.result?.structuredContent?.path, '.');
});

test('scripts/lb deterministically discovers node and cloudflared from PATH and respects LB_NODE_DIR / LB_CLOUDFLARED overrides', async t => {
  const base = await mkTempDir('.lb-ns-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const lb = path.resolve(__dirname, '../scripts/lb');
  const pathBin = path.join(base, 'path-bin');
  const overrideNodeDir = path.join(base, 'override-node');
  const overrideNodeBin = path.join(overrideNodeDir, 'bin');
  const overrideCfd = path.join(base, 'override-cloudflared');
  await fs.mkdir(pathBin, { recursive: true });
  await fs.mkdir(overrideNodeBin, { recursive: true });

  const makeFakeNode = async (filePath, tag) => {
    await fs.writeFile(filePath, `#!/bin/sh\necho "NODE_TAG=${tag} ARGS=$* CFD_ENV=\${LB_CLOUDFLARED:-}"\n`, { mode: 0o755 });
  };
  await makeFakeNode(path.join(pathBin, 'node'), 'from-path');
  await makeFakeNode(path.join(overrideNodeBin, 'node'), 'from-override');
  const pathCfd = path.join(pathBin, 'cloudflared');
  await fs.writeFile(pathCfd, '#!/bin/sh\necho fake-cfd\n', { mode: 0o755 });
  await fs.writeFile(overrideCfd, '#!/bin/sh\necho override-cfd\n', { mode: 0o755 });

  // 1. Node auto-discovered from PATH via real command (`list` invokes "$NODE" src/setup.cjs list)
  const r1 = await exec('/bin/bash', [lb, 'list'], {
    env: { HOME: '/nonexistent', PATH: `${pathBin}:/usr/bin:/bin` }
  });
  assert.match(r1.stdout, /NODE_TAG=from-path ARGS=src\/setup\.cjs list/);

  // 2. LB_NODE_DIR overrides PATH node
  const r2 = await exec('/bin/bash', [lb, 'list'], {
    env: { HOME: '/nonexistent', PATH: `${pathBin}:/usr/bin:/bin`, LB_NODE_DIR: overrideNodeDir }
  });
  assert.match(r2.stdout, /NODE_TAG=from-override ARGS=src\/setup\.cjs list/);

  // 3. cloudflared auto-discovered from PATH via `named-check` (passes --cloudflared "$CFD")
  const r3 = await exec('/bin/bash', [lb, 'named-check'], {
    env: { HOME: '/nonexistent', PATH: `${pathBin}:/usr/bin:/bin` }
  });
  assert.match(r3.stdout, new RegExp(`NODE_TAG=from-path .*named-check\\.cjs.*${pathCfd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));

  // 4. LB_CLOUDFLARED overrides PATH cloudflared
  const r4 = await exec('/bin/bash', [lb, 'named-check'], {
    env: { HOME: '/nonexistent', PATH: `${pathBin}:/usr/bin:/bin`, LB_CLOUDFLARED: overrideCfd }
  });
  assert.match(r4.stdout, new RegExp(`NODE_TAG=from-path .*named-check\\.cjs.*${overrideCfd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
});
