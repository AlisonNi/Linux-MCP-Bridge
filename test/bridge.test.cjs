'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const setup = require('../src/setup.cjs');
const { runBridge, PUBLIC_ACK } = require('../src/bridge.cjs');

async function env(t) {
  const base = await mkTempDir('.lb-bridge-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  for (const d of ['a', 'b', 'cfg', 'state']) await fs.mkdir(path.join(base, d), { mode: 0o700 });
  const configPath = path.join(base, 'cfg', 'workspaces.json'), auditPath = path.join(base, 'state', 'audit.jsonl');
  const statusPath = path.join(base, 'state', 'bridge-status.json');
  return { base, configPath, auditPath, statusPath };
}
function fakeSpawn(host) {
  const children = [];
  const spawn = () => {
    const c = new EventEmitter(); c.stdout = new PassThrough(); c.stderr = new PassThrough(); c.exitCode = null; c.signalCode = null;
    c.kill = sig => { if (c.signalCode === null) { c.signalCode = sig; setImmediate(() => c.emit('close', null, sig)); } return true; };
    setImmediate(() => { c.stderr.write(`INF |  ${host}  |\nINF Registered tunnel connection connIndex=0\n`); });
    children.push(c); return c;
  };
  return { spawn, children };
}
const H = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
async function init(url) {
  return fetch(url, { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } }) });
}

test('multi-workspace config: add, list, remove, show-url with public base; no tokens in list/audit', async t => {
  const e = await env(t);
  await setup.init(path.join(e.base, 'a'), 'A', e.configPath, e.auditPath);
  const added = await setup.addWorkspace(path.join(e.base, 'b'), 'B', e.configPath, e.auditPath);
  assert.equal(added.write, true); assert.equal(added.commands, true); assert.equal(added.shell, false);
  await assert.rejects(setup.addWorkspace(path.join(e.base, 'b'), 'B again', e.configPath, e.auditPath), /ALREADY_SHARED/);
  await assert.rejects(setup.addWorkspace(os.homedir(), 'home', e.configPath, e.auditPath), /specific project/);
  const list = await setup.listWorkspaces(e.configPath);
  assert.equal(list.length, 2); assert.ok(list.every(w => !('token' in w)));
  const urls = await setup.showUrl(6793, e.configPath, 'https://some-words.trycloudflare.com');
  assert.equal(urls.length, 2); assert.ok(urls.every(u => /^https:\/\/some-words\.trycloudflare\.com\/mcp\/[a-f0-9]{64}$/.test(u.url)));
  await assert.rejects(setup.showUrl(6793, e.configPath, 'http://insecure.example'), /Invalid public base/);
  assert.equal((await fs.stat(e.configPath)).mode & 0o777, 0o600);
  await setup.removeWorkspace(added.id, e.configPath, e.auditPath);
  await assert.rejects(setup.removeWorkspace(list[0].id, e.configPath, e.auditPath), /LAST_WORKSPACE/);
  const audit = await fs.readFile(e.auditPath, 'utf8');
  for (const u of urls) assert.ok(!audit.includes(u.url.slice(-64)));
  assert.match(audit, /"tool":"add"/); assert.match(audit, /"tool":"remove"/);
});

test('bridge local-only: serves all enabled workspaces, status file without tokens, clean stop', async t => {
  const e = await env(t);
  await setup.init(path.join(e.base, 'a'), 'A', e.configPath, e.auditPath);
  await setup.addWorkspace(path.join(e.base, 'b'), 'B', e.configPath, e.auditPath);
  const b = await runBridge({ configPath: e.configPath, auditPath: e.auditPath, statusPath: e.statusPath, port: 0 });
  try {
    for (const u of await setup.showUrl(b.instance.port, e.configPath)) assert.equal((await init(u.url)).status, 200);
    const st = JSON.parse(await fs.readFile(e.statusPath, 'utf8'));
    assert.equal(st.state, 'running'); assert.equal(st.workspaces.enabled, 2); assert.equal(st.tunnel.state, 'off');
    assert.equal((await fs.stat(e.statusPath)).mode & 0o777, 0o600);
    assert.ok(!/[a-f0-9]{64}/.test(await fs.readFile(e.statusPath, 'utf8')));
  } finally { await b.stop(); }
  assert.equal(JSON.parse(await fs.readFile(e.statusPath, 'utf8')).state, 'stopped');
});

test('bridge public mode requires explicit acknowledgement and refuses public-test configs', async t => {
  const e = await env(t);
  await setup.init(path.join(e.base, 'a'), 'A', e.configPath, e.auditPath);
  await assert.rejects(runBridge({ configPath: e.configPath, auditPath: e.auditPath, statusPath: e.statusPath, port: 0, tunnel: true, ack: 'yes' }), /PUBLIC_ACK_REQUIRED/);
  const pub = path.join(e.base, 'cfg', 'public.json');
  await setup.initPublic(path.join(e.base, 'b'), 5, 'pub', pub, e.auditPath);
  await assert.rejects(runBridge({ configPath: pub, auditPath: e.auditPath, statusPath: e.statusPath, port: 0 }), /public-session/);
});

test('bridge with tunnel: status shows host only; emergency stop kills commands and tunnel', async t => {
  const e = await env(t);
  await setup.init(path.join(e.base, 'a'), 'A', e.configPath, e.auditPath);
  const id = (await setup.listWorkspaces(e.configPath))[0].id;
  await setup.modifyWorkspace(id, 'set-shell', true, e.configPath, e.auditPath);
  const config = JSON.parse(await fs.readFile(e.configPath, 'utf8'));
  config.workspaces[0].linuxObservation = { hostObserve: true,
    sources: [{ id: 'fixture', unit: 'fixture.service', manager: 'system', journal: true }] };
  await fs.writeFile(e.configPath, JSON.stringify(config), { mode: 0o600 });
  const f = fakeSpawn('https://fake-bridge-host.trycloudflare.com');
  // assertPublicReady inspects real code/dependency permissions; this unit test only exercises bridge wiring, so it is stubbed.
  const pub = require('../src/public.cjs'); const orig = pub.assertPublicReady; pub.assertPublicReady = async () => true;
  let b;
  try {
    delete require.cache[require.resolve('../src/bridge.cjs')];
    const { runBridge: rb } = require('../src/bridge.cjs');
    b = await rb({ configPath: e.configPath, auditPath: e.auditPath, statusPath: e.statusPath, port: 0, tunnel: true, ack: PUBLIC_ACK,
      tunnelOptions: { spawn: f.spawn, healthIntervalMs: 0 } });
  } finally { pub.assertPublicReady = orig; }
  const end = Date.now() + 3000;
  while (b.tunnel.state !== 'running' && Date.now() < end) await new Promise(r => setTimeout(r, 10));
  await new Promise(r => setTimeout(r, 50));
  const st = JSON.parse(await fs.readFile(e.statusPath, 'utf8'));
  assert.equal(st.public, true); assert.equal(st.tunnel.url, 'https://fake-bridge-host.trycloudflare.com'); assert.equal(st.workspaces.shell, 1);
  assert.ok(!/[a-f0-9]{64}/.test(JSON.stringify(st)));
  // Start a long command through MCP, then emergency stop.
  const url = (await setup.showUrl(b.instance.port, e.configPath))[0].url;
  const r = await init(url); const sid = r.headers.get('mcp-session-id');
  const tools = await fetch(url, { method: 'POST', headers: { ...H, 'Mcp-Session-Id': sid }, body: JSON.stringify({
    jsonrpc: '2.0', id: 49, method: 'tools/list', params: {} }) });
  const names = (await tools.json()).result.tools.map(tool => tool.name);
  for (const name of ['list_capabilities', 'inspect_environment', 'query_diagnostics']) assert.equal(names.includes(name), false, name);
  const observation = await fetch(url, { method: 'POST', headers: { ...H, 'Mcp-Session-Id': sid }, body: JSON.stringify({
    jsonrpc: '2.0', id: 48, method: 'tools/call', params: { name: 'inspect_environment', arguments: {} } }) });
  assert.equal((await observation.json()).result.structuredContent.error.code, 'TOOL_NOT_FOUND');
  const connection = await fetch(url, { method: 'POST', headers: { ...H, 'Mcp-Session-Id': sid }, body: JSON.stringify({
    jsonrpc: '2.0', id: 50, method: 'tools/call', params: { name: 'connection_info', arguments: {} } }) });
  const window = (await connection.json()).result.structuredContent.accessWindow;
  assert.equal(window.expiresAt, b.status.publicUntil);
  assert.equal(window.deadlineKnown, true); assert.equal(window.endingSoon, false);
  const call = await fetch(url, { method: 'POST', headers: { ...H, 'Mcp-Session-Id': sid }, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'run_command', arguments: { command: 'sleep 60', timeoutSeconds: 120 } } }) });
  const jobId = JSON.parse((await call.json()).result.content[0].text).jobId;
  const job = b.instance.jobs.jobs.get(jobId);
  assert.equal(job.done, false);
  await b.stop('panic');
  assert.equal(job.done, true);
  assert.equal(b.tunnel.state, 'stopped'); assert.equal(f.children[0].signalCode, 'SIGTERM');
  const after = JSON.parse(await fs.readFile(e.statusPath, 'utf8'));
  assert.equal(after.state, 'panic-stopped'); assert.equal(after.tunnel.state, 'off');
  assert.match(await fs.readFile(e.auditPath, 'utf8'), /"bridge.panic"/);
});

test('public exposure is time-limited: service stops itself at the deadline', async t => {
  const e = await env(t);
  await setup.init(path.join(e.base, 'a'), 'A', e.configPath, e.auditPath);
  await assert.rejects(runBridge({ configPath: e.configPath, auditPath: e.auditPath, statusPath: e.statusPath, port: 0, tunnel: true, ack: PUBLIC_ACK, publicHours: 73 }), /PUBLIC_HOURS_INVALID/);
  const f = fakeSpawn('https://fake-expiry-host.trycloudflare.com');
  const pub = require('../src/public.cjs'); const orig = pub.assertPublicReady; pub.assertPublicReady = async () => true;
  let expired = false, b;
  try {
    delete require.cache[require.resolve('../src/bridge.cjs')];
    b = await require('../src/bridge.cjs').runBridge({ configPath: e.configPath, auditPath: e.auditPath, statusPath: e.statusPath, port: 0, tunnel: true,
      ack: PUBLIC_ACK, publicMs: 300, onExpire: () => { expired = true; }, tunnelOptions: { spawn: f.spawn, healthIntervalMs: 0 } });
  } finally { pub.assertPublicReady = orig; }
  assert.ok(Date.parse(b.status.publicUntil) > Date.now());
  const end = Date.now() + 3000;
  while (!expired && Date.now() < end) await new Promise(r => setTimeout(r, 20));
  assert.equal(expired, true); assert.equal(b.tunnel.state, 'stopped');
  const st = JSON.parse(await fs.readFile(e.statusPath, 'utf8'));
  assert.equal(st.state, 'expired-stopped');
  assert.match(await fs.readFile(e.auditPath, 'utf8'), /"bridge.expired"/);
});
