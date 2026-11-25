'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { publicLifetime } = require('../src/bridge.cjs');
const { inspectMaintenance } = require('../scripts/maintenance-check.cjs');
const { checkNamed } = require('../scripts/named-check.cjs');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

test('public deadlines survive restarts; persistent exposure is named-only and opt-in', () => {
  const now = Date.UTC(2026, 9, 19), until = new Date(now + 3600000).toISOString();
  assert.equal(publicLifetime({ publicHours: 1, publicUntil: until, now }), 3600000);
  assert.equal(publicLifetime({ publicHours: 1, publicUntil: until, now: now + 1800000 }), 1800000);
  assert.throws(() => publicLifetime({ publicHours: 1, publicUntil: until, now: now + 3600000 }), /DEADLINE_EXPIRED/);
  assert.throws(() => publicLifetime({ publicHours: 0 }), /HOURS_INVALID/);
  assert.equal(publicLifetime({ named: true, publicHours: 0 }), 0);
  assert.throws(() => publicLifetime({ named: true, publicHours: 0, publicUntil: until, now }), /DEADLINE_INVALID/);
  assert.throws(() => publicLifetime({ publicHours: 1, publicUntil: 'bad', now }), /DEADLINE_INVALID/);
  assert.throws(() => publicLifetime({ publicHours: 1, publicUntil: until, now: now - 1 }), /DEADLINE_INVALID/);
  for (const publicMs of [0, -1, NaN, Infinity]) assert.throws(() => publicLifetime({ publicMs }), /HOURS_INVALID/);
});
async function fixture(t) {
  const base = await mkTempDir('.lb-lifecycle-');
  const root = path.join(base, 'project'); await fs.mkdir(root, { mode: 0o700 });
  const configPath = path.join(base, 'config.json'), token = 'e1'.repeat(32);
  await fs.writeFile(configPath, JSON.stringify({ version: 2, workspaces: [{ id: 'lifecycle', name: 'test', root,
    token, enabled: true, write: true, commands: true, shell: false }] }), { mode: 0o600 });
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  return { base, root, configPath, token };
}
test('maintenance inventories real jobs without commands, output leakage or stopping them', async t => {
  const f = await fixture(t);
  const bridge = createApp({ configPath: f.configPath, audit: new AuditLog(path.join(f.base, 'audit.jsonl')) });
  const http = await new Promise(resolve => { const s = bridge.app.listen(0, '127.0.0.1', () => resolve(s)); });
  const port = http.address().port;
  const client = new Client({ name: 'maintenance-fixture', version: '1' });
  const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp/${f.token}`));
  t.after(async () => { await client.close().catch(() => {}); await bridge.close(); http.closeAllConnections(); await new Promise(r => http.close(r)); });
  await client.connect(transport); await client.listTools();
  assert.equal((await inspectMaintenance({ configPath: f.configPath, port })).safeAtCheck, true);
  const job = (await client.callTool({ name: 'run_command', arguments: {
    command: 'printf x >> count.txt; sleep 2; printf PRIVATE_MAINTENANCE_OUTPUT', waitMs: 0, timeoutSeconds: 10 } })).structuredContent;
  const inventory = await inspectMaintenance({ configPath: f.configPath, port });
  assert.equal(inventory.safeAtCheck, false); assert.equal(inventory.activeJobs[0].jobId, job.jobId);
  assert.equal(JSON.stringify(inventory).includes('PRIVATE_MAINTENANCE_OUTPUT'), false);
  assert.equal(JSON.stringify(inventory).includes(f.token), false);
  let done;
  for (let i = 0; i < 8; i++) {
    done = (await client.callTool({ name: 'get_command_output', arguments: { jobId: job.jobId, waitMs: 1000 } })).structuredContent;
    if (done.completed) break;
  }
  assert.equal(done.success, true); assert.equal(await fs.readFile(path.join(f.root, 'count.txt'), 'utf8'), 'x');
  assert.equal((await inspectMaintenance({ configPath: f.configPath, port })).safeAtCheck, true);
  await assert.rejects(inspectMaintenance({ configPath: f.configPath, port: 0 }), /INVALID_PORT/);
});
test('named preflight is offline and refuses shared or non-private config without leaking raw diagnostics', async t => {
  const f = await fixture(t), file = path.join(f.base, 'named.json');
  await fs.writeFile(file, '{}', { mode: 0o600 });
  const options = { baseUrl: 'https://mcp.example.com', configPath: file, tunnelName: 'localbridge',
    executable: '/bin/true', workspaceConfig: f.configPath };
  assert.equal((await checkNamed(options)).baseUrl, options.baseUrl);
  const shared = path.join(f.root, 'named.json'); await fs.writeFile(shared, '{}', { mode: 0o600 });
  await assert.rejects(checkNamed({ ...options, configPath: shared }), /CONFIG_IN_WORKSPACE/);
  await fs.chmod(file, 0o644); await assert.rejects(checkNamed(options), /CONFIG_PERMISSIONS/);
  await fs.chmod(file, 0o600);
  await assert.rejects(checkNamed({ ...options, executable: '/bin/false' }), /INGRESS_INVALID/);
  await assert.rejects(checkNamed({ ...options, baseUrl: 'https://mcp.example.com/mcp/token' }), /CONFIG_INVALID/);
});
