'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');

async function setup(testContext, { shell = true, version = 1, commands = true } = {}) {
  const base = await mkTempDir('.lb-shell-');
  let bridge, http, stopping;
  const stop = () => stopping ||= (async () => {
    try { await bridge?.close(); }
    finally { if (http) { http.closeAllConnections(); await new Promise(resolve => http.close(resolve)); } }
  })();
  testContext.after(async () => {
    try { await stop(); }
    finally { await fs.rm(base, { recursive: true, force: true }); }
  });
  const root = path.join(base, 'ws'); await fs.mkdir(root, { mode: 0o700 });
  const cfgDir = path.join(base, 'cfg'); await fs.mkdir(cfgDir, { mode: 0o700 });
  const stateDir = path.join(base, 'state'); await fs.mkdir(stateDir, { mode: 0o700 });
  const token = crypto.randomBytes(32).toString('hex');
  const configPath = path.join(cfgDir, 'workspaces.json');
  const ws = { id: 'w1', name: 'shell test', root, token, enabled: true, write: false, shell,
    ...(version === 2 ? { commands } : {}) };
  const writeConfig = async patch => {
    const tmp = configPath + '.tmp'; await fs.writeFile(tmp, JSON.stringify({ version, workspaces: [{ ...ws, ...patch }] }), { mode: 0o600 });
    await fs.rename(tmp, configPath);
  };
  await writeConfig({});
  const auditPath = path.join(stateDir, 'audit.jsonl');
  bridge = createApp({ configPath, audit: new AuditLog(auditPath) });
  http = await new Promise(r => { const s = bridge.app.listen(0, '127.0.0.1', () => r(s)); });
  const url = 'http://127.0.0.1:' + http.address().port + '/mcp/' + token;
  return { url, root, writeConfig, auditPath, bridge, stop };
}
const H = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
async function session(url, clientName = 't') {
  const r = await fetch(url, { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: clientName, version: '1' } } }) });
  assert.equal(r.status, 200);
  const sid = r.headers.get('mcp-session-id');
  await fetch(url, { method: 'POST', headers: { ...H, 'Mcp-Session-Id': sid }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
  let n = 10;
  const call = async (name, args = {}) => {
    const res = await fetch(url, { method: 'POST', headers: { ...H, 'Mcp-Session-Id': sid }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } }) });
    const d = await res.json(); if (d.error) return { error: d.error.message || 'JSONRPC_ERROR' };
    const text = d.result.content[0].text;
    return d.result.isError ? { error: text } : JSON.parse(text);
  };
  const list = async () => {
    const res = await fetch(url, { method: 'POST', headers: { ...H, 'Mcp-Session-Id': sid }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/list', params: {} }) });
    return (await res.json()).result.tools.map(t => t.name);
  };
  const close = () => fetch(url, { method: 'DELETE', headers: { Accept: H.Accept, 'Mcp-Session-Id': sid } });
  return { call, list, close };
}
async function poll(s, jobId, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    const o = await s.call('get_command_output', { jobId });
    if (o.error || o.status === 'exited' || o.status === 'killed') return o;
    if (Date.now() > end) throw new Error('poll timeout');
    await new Promise(r => setTimeout(r, 100));
  }
}

test('MCP: command tools listed; run + output; permissions reported', async t => {
  const env = await setup(t);
  try {
    const s = await session(env.url);
    const tools = await s.list();
    for (const t of ['run_command', 'get_command_output', 'cancel_command', 'list_commands']) assert.ok(tools.includes(t), t);
    assert.equal(tools.length, 16);
    const info = await s.call('workspace_info');
    assert.equal(info.commands, true);
    assert.equal(info.shell, false); // legacy shell=true keeps sandbox execution after upgrade
    assert.equal(info.commandMode, 'sandbox');
    assert.equal((await s.call('connection_info')).shellAvailable, true);
    const r = await s.call('run_command', { command: 'echo SECRET_COMMAND_TEXT_42; uname -s' });
    assert.ok(r.jobId);
    const o = await poll(s, r.jobId);
    assert.equal(o.status, 'exited'); assert.equal(o.exitCode, 0); assert.match(o.output, /Linux/);
    // Audit must not contain the command text or output.
    const audit = await fs.readFile(env.auditPath, 'utf8');
    assert.ok(!audit.includes('SECRET_COMMAND_TEXT_42'));
    assert.match(audit, /"command.started"/); assert.match(audit, /"command.finished"[^\n]*"exit_0"/);
    // Commands are workspace-scoped: a NEW session of the same workspace can still poll the job
    // (clients like ChatGPT open a fresh session per call).
    const other = await session(env.url);
    const cross = await other.call('get_command_output', { jobId: r.jobId });
    assert.equal(cross.jobId, r.jobId); assert.ok(cross.status);
  } finally { await env.stop(); }
});

test('MCP: shell disabled -> command tools refused', async t => {
  const env = await setup(t, { shell: false });
  try {
    const s = await session(env.url);
    assert.equal((await s.call('workspace_info')).shell, false);
    const tools = await s.list();
    assert.equal(tools.includes('run_command'), false); assert.equal(tools.length, 12);
    assert.ok((await s.call('run_command', { command: 'touch should_not_exist' })).error);
    await assert.rejects(fs.stat(path.join(env.root, 'should_not_exist')));
  } finally { await env.stop(); }
});

test('MCP: local revocation (set shell off) stops a running command', async t => {
  const env = await setup(t);
  try {
    const s = await session(env.url);
    const r = await s.call('run_command', { command: 'sleep 60', timeoutSeconds: 120 });
    const job = env.bridge.jobs.jobs.get(r.jobId);
    await env.writeConfig({ shell: false });
    const end = Date.now() + 10000;
    while (!job.done && Date.now() < end) await new Promise(res => setTimeout(res, 100));
    assert.equal(job.done, true); assert.equal(job.reason, 'revoked');
    assert.match((await s.call('get_command_output', { jobId: r.jobId })).error, /PERMISSION_DENIED/);
  } finally { await env.stop(); }
});

test('MCP: commands outlive their session; a new session can poll, list and cancel; bridge close stops all', async t => {
  const env = await setup(t);
  try {
    const s = await session(env.url);
    const r = await s.call('run_command', { command: 'sleep 60', timeoutSeconds: 120 });
    const job = env.bridge.jobs.jobs.get(r.jobId);
    await s.close();
    // Session close no longer kills commands (idle prune / LRU eviction / client reconnects must not interrupt builds).
    await new Promise(res => setTimeout(res, 300));
    assert.equal(job.done, false);
    const s2 = await session(env.url);
    assert.equal((await s2.call('get_command_output', { jobId: r.jobId })).status, 'running');
    const listed = await s2.call('list_commands');
    assert.ok(listed.jobs.some(j => j.jobId === r.jobId && j.status === 'running'));
    assert.equal((await s2.call('cancel_command', { jobId: r.jobId })).cancelRequested, true);
    const end = Date.now() + 6000;
    while (!job.done && Date.now() < end) await new Promise(res => setTimeout(res, 100));
    assert.equal(job.done, true); assert.equal(job.reason, 'cancelled');
    const r2 = await s2.call('run_command', { command: 'sleep 60', timeoutSeconds: 120 });
    const job2 = env.bridge.jobs.jobs.get(r2.jobId);
    await env.stop(); env.stop = async () => {};
    assert.equal(job2.done, true);
  } finally { await env.stop(); }
});

test('MCP: ChatGPT and Arena use the same sandbox tools and workspace-scoped jobs', async t => {
  const env = await setup(t, { version: 2, commands: true, shell: false });
  try {
    const chatgpt = await session(env.url, 'ChatGPT');
    const info = await chatgpt.call('workspace_info');
    assert.equal(info.commands, true);
    assert.equal(info.shell, false);
    assert.equal(info.commandMode, 'sandbox');
    const job = await chatgpt.call('run_command', { command: 'printf SHARED_MCP_OK' });
    assert.equal(job.sandboxed, true);
    await chatgpt.close();
    const arena = await session(env.url, 'Arena-Max');
    assert.deepEqual((await arena.list()).sort(), (await (await session(env.url, 'ChatGPT-new')).list()).sort());
    const result = await poll(arena, job.jobId);
    assert.equal(result.success, true);
    assert.equal(result.exitCode, 0);
    assert.equal(result.output, 'SHARED_MCP_OK');
    assert.equal(result.executionMode, 'sandbox');
  } finally { await env.stop(); }
});

test('MCP: changing host mode to sandbox terminates old host jobs and permits new sandbox jobs', async t => {
  const env = await setup(t, { version: 2, commands: true, shell: true });
  try {
    const s = await session(env.url);
    const old = await s.call('run_command', { command: 'sleep 60', timeoutSeconds: 120 });
    assert.equal(old.sandboxed, false);
    assert.equal(old.executionMode, 'host');
    await env.writeConfig({ shell: false });
    const result = await poll(s, old.jobId, 10000);
    assert.equal(result.status, 'killed');
    assert.equal(result.reason, 'revoked');
    const next = await s.call('run_command', { command: 'printf SANDBOX_NOW' });
    assert.equal(next.sandboxed, true);
    assert.equal((await poll(s, next.jobId)).output, 'SANDBOX_NOW');
  } finally { await env.stop(); }
});
