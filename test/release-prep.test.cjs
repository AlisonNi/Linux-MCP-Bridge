'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');

const exec = promisify(execFile);

test('McpServer enforces maxToolInputElements (GHSA-46jr-4wx8-v453) before Zod validation', async t => {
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

  // Over 1000 elements in tool arguments must be rejected by SDK maxToolInputElements.
  const oversized = Array.from({ length: 1200 }, (_, i) => `p${i}`);
  const callRes = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-session-id': sid },
    body: JSON.stringify({
      jsonrpc: '2.0', id: 2, method: 'tools/call',
      params: { name: 'find_files', arguments: { patterns: oversized } }
    })
  });
  const body = await callRes.json();
  assert.equal(body.result?.isError, true);
  assert.equal(body.result?.structuredContent?.error?.code, 'INVALID_ARGUMENT');
  assert.match(body.result?.structuredContent?.error?.message || '', /maximum of 1000 elements/i);
});

test('scripts/lb auto-discovers node from PATH and respects LB_NODE_DIR override', async () => {
  const lb = path.resolve(__dirname, '../scripts/lb');
  const nodeDir = path.dirname(path.dirname(process.execPath));
  const nodeBinDir = path.dirname(process.execPath);

  // Auto-discover from PATH (works on both x86_64 and arm64 without LB_NODE_DIR)
  const fromPath = await exec('/bin/bash', [lb, '-h'], {
    env: { HOME: '/nonexistent', PATH: `${nodeBinDir}:/usr/bin:/bin` }
  });
  assert.match(fromPath.stdout, /scripts\/lb/);

  // Explicit LB_NODE_DIR override
  const fromOverride = await exec('/bin/bash', [lb, '-h'], {
    env: { HOME: '/nonexistent', PATH: '/usr/bin:/bin', LB_NODE_DIR: nodeDir }
  });
  assert.match(fromOverride.stdout, /scripts\/lb/);
});
