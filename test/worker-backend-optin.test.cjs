'use strict';
// M-P2-ENTRY-WIRING-OPTIN-01. Regression for the explicit, fail-closed Worker
// backend opt-in on the production entry (scripts/lb -> src/bridge.cjs ->
// src/server.cjs). Most cases are fully injected and touch no worker, socket,
// unit or public window. The final case starts one real, isolated prototype
// worker fixture and proves that start() actually serves MCP through it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const optin = require('../src/worker-backend-optin.cjs');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { createFixture } = require('../scripts/worker-check.cjs');
const { attachPrototypeBackend } = require('../src/worker-mcp.cjs');
const { start } = require('../src/server.cjs');

const NOW = Date.parse('2026-11-19T08:00:00.000Z');
const UNTIL = new Date(NOW + 600000).toISOString();
const RUNTIME_ID = '11111111-2222-3333-4444-555555555555';
const DIR = '/home/cat/.local/state/localbridge-linux/fixture';
const validEnv = (extra = {}) => ({ LOCALBRIDGE_WORKER_BACKEND: '1',
  LOCALBRIDGE_WORKER_BACKEND_ACK: optin.ACK,
  LOCALBRIDGE_WORKER_CONFIG_PATH: path.join(DIR, 'prototype.json'),
  LOCALBRIDGE_WORKER_SOCKET_PATH: path.join(DIR, 'worker.sock'),
  LOCALBRIDGE_WORKER_RUNTIME_ID: RUNTIME_ID, LOCALBRIDGE_WORKER_UNTIL: UNTIL, ...extra });

test('default is off: no flag, empty flag and 0 all return null without loading a backend', () => {
  assert.equal(optin.parseRequest({}, () => NOW), null);
  assert.equal(optin.parseRequest({ LOCALBRIDGE_WORKER_BACKEND: '' }, () => NOW), null);
  assert.equal(optin.parseRequest({ LOCALBRIDGE_WORKER_BACKEND: '0' }, () => NOW), null);
  assert.equal(optin.parseRequest({ LOCALBRIDGE_WORKER_BACKEND: '0', LOCALBRIDGE_WORKER_BACKEND_ACK: 'wrong' }, () => NOW), null);
});

test('an opt-in is refused loudly on every malformed field; it never silently falls back to Jobs', () => {
  const cases = [
    [{ LOCALBRIDGE_WORKER_BACKEND: 'yes' }, 'WORKER_BACKEND_OPT_IN_FLAG_INVALID'],
    [{ LOCALBRIDGE_WORKER_BACKEND_ACK: '' }, 'WORKER_BACKEND_OPT_IN_ACK_REQUIRED'],
    [{ LOCALBRIDGE_WORKER_BACKEND_ACK: 'I_UNDERSTAND' }, 'WORKER_BACKEND_OPT_IN_ACK_REQUIRED'],
    [{ LOCALBRIDGE_WORKER_CONFIG_PATH: '' }, 'WORKER_BACKEND_OPT_IN_FIELD_INVALID: LOCALBRIDGE_WORKER_CONFIG_PATH'],
    [{ LOCALBRIDGE_WORKER_UNTIL: '2030-01-01\nEnvironment=X' }, 'WORKER_BACKEND_OPT_IN_FIELD_INVALID: LOCALBRIDGE_WORKER_UNTIL'],
    [{ LOCALBRIDGE_WORKER_CONFIG_PATH: 'relative/prototype.json' }, 'WORKER_BACKEND_OPT_IN_PATH_INVALID'],
    [{ LOCALBRIDGE_WORKER_CONFIG_PATH: DIR + '/../prototype.json' }, 'WORKER_BACKEND_OPT_IN_PATH_INVALID'],
    [{ LOCALBRIDGE_WORKER_SOCKET_PATH: path.join(DIR, 'other.sock') }, 'WORKER_BACKEND_OPT_IN_SOCKET_MISMATCH'],
    [{ LOCALBRIDGE_WORKER_RUNTIME_ID: 'not-a-uuid' }, 'WORKER_BACKEND_OPT_IN_RUNTIME_ID_INVALID'],
    [{ LOCALBRIDGE_WORKER_UNTIL: 'tomorrow' }, 'WORKER_BACKEND_OPT_IN_UNTIL_INVALID'],
    [{ LOCALBRIDGE_WORKER_UNTIL: new Date(NOW - 1000).toISOString() }, 'WORKER_BACKEND_OPT_IN_UNTIL_OUT_OF_RANGE'],
    [{ LOCALBRIDGE_WORKER_UNTIL: new Date(NOW + 3600000).toISOString() }, 'WORKER_BACKEND_OPT_IN_UNTIL_OUT_OF_RANGE'],
    [{ LOCALBRIDGE_WORKER_CLEANUP_RESERVE_MS: '-1' }, 'WORKER_BACKEND_OPT_IN_RESERVE_INVALID'],
    [{ LOCALBRIDGE_WORKER_CLEANUP_RESERVE_MS: '999999' }, 'WORKER_BACKEND_OPT_IN_RESERVE_INVALID']
  ];
  for (const [extra, code] of cases) {
    assert.throws(() => optin.parseRequest(validEnv(extra), () => NOW), { code }, JSON.stringify(extra));
  }
});

test('a valid request is frozen, canonical and carries a bounded reserve', () => {
  const request = optin.parseRequest(validEnv({ LOCALBRIDGE_WORKER_CLEANUP_RESERVE_MS: '500' }), () => NOW);
  assert.equal(Object.isFrozen(request), true);
  assert.equal(request.cleanupReserveMs, 500);
  assert.equal(request.socketPath, path.join(DIR, 'worker.sock'));
  assert.equal(request.expectedRuntimeInstanceId, RUNTIME_ID);
  assert.equal(request.until, UNTIL);
});

test('resolveWorkerBackend stays null by default and delegates only for a valid opt-in', async () => {
  let calls = 0;
  const attach = async request => { calls++; return { request }; };
  assert.equal(await optin.resolveWorkerBackend({ env: {}, now: () => NOW, attach }), null);
  assert.equal(calls, 0);
  const result = await optin.resolveWorkerBackend({ env: validEnv(), now: () => NOW, attach });
  assert.equal(calls, 1);
  assert.equal(result.request.configPath, path.join(DIR, 'prototype.json'));
});

test('an attach failure is a refusal, never an ordinary-Jobs fallback', async () => {
  await assert.rejects(optin.resolveWorkerBackend({ env: validEnv(), now: () => NOW,
    attach: async () => { const e = new Error('WORKER_ATTACH_INVALID'); e.code = 'WORKER_ATTACH_INVALID'; throw e; } }),
  { code: 'WORKER_BACKEND_ATTACH_FAILED: WORKER_ATTACH_INVALID' });
  await assert.rejects(optin.resolveWorkerBackend({ env: validEnv({ LOCALBRIDGE_WORKER_RUNTIME_ID: 'x' }), now: () => NOW,
    attach: async () => ({}) }), { code: 'WORKER_BACKEND_OPT_IN_RUNTIME_ID_INVALID' });
});

test('appOptions reproduces the original ordinary-Jobs arguments byte for byte when no backend is given', () => {
  const audit = {}, getServiceDeadline = () => null;
  const options = optin.appOptions({ configPath: '/cfg/workspaces.json', audit,
    auditPath: '/state/audit.jsonl', getServiceDeadline, publicWorkspace: null, commandBackend: null });
  assert.deepEqual({ ...options }, { configPath: '/cfg/workspaces.json', audit, getServiceDeadline,
    archiveDirectory: '/state/jobs', publicGuard: null });
  const pub = optin.appOptions({ configPath: '/cfg/workspaces.json', audit, auditPath: '/state/audit.jsonl',
    getServiceDeadline, publicWorkspace: { id: 'w', root: '/r', expiresAt: UNTIL }, commandBackend: null });
  assert.deepEqual(pub.publicGuard, { id: 'w', root: '/r', deadline: Date.parse(UNTIL) });
});

test('appOptions with a backend satisfies WORKER_BACKEND_OPT_IN_INVALID instead of bypassing it', () => {
  const audit = {}, backend = { configPath: path.join(DIR, 'prototype.json'), deadline: Date.parse(UNTIL) };
  const options = optin.appOptions({ configPath: '/cfg/workspaces.json', audit, auditPath: '/state/audit.jsonl',
    getServiceDeadline: () => null, publicWorkspace: null, commandBackend: backend });
  assert.deepEqual(Object.keys(options).sort(), ['audit', 'commandBackend', 'configPath', 'getServiceDeadline']);
  assert.equal(options.configPath, backend.configPath);
  assert.equal(options.commandBackend, backend);
  assert.equal(options.getServiceDeadline(), backend.deadline);
  assert.equal('archiveDirectory' in options, false);
  assert.equal('publicGuard' in options, false);
  assert.throws(() => optin.appOptions({ configPath: '/cfg', audit, auditPath: '/state/a',
    getServiceDeadline: () => null, publicWorkspace: { id: 'w', root: '/r', expiresAt: UNTIL }, commandBackend: backend }),
  { code: 'WORKER_BACKEND_PUBLIC_GUARD_REFUSED' });
});

test('effectiveConfigPath and description keep the default path untouched', () => {
  assert.equal(optin.effectiveConfigPath('/cfg/workspaces.json', null), '/cfg/workspaces.json');
  assert.equal(optin.description(null), null);
  const backend = { configPath: '/private/prototype.json', deadline: Date.parse(UNTIL), workerRuntimeInstanceId: RUNTIME_ID };
  assert.equal(optin.effectiveConfigPath('/cfg/workspaces.json', backend), '/private/prototype.json');
  assert.deepEqual({ ...optin.description(backend) }, { kind: 'isolated-worker-mcp-v1', experimental: true,
    deadline: UNTIL, workerRuntimeInstanceId: RUNTIME_ID });
});

test('start() refuses to combine a Worker backend with the short-lived public read-only guard', async t => {
  const base = await mkTempDir('.lb-worker-check-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'project'), state = path.join(base, 'state');
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(state, { mode: 0o700 });
  const configPath = path.join(state, 'prototype.json');
  await fs.writeFile(configPath, JSON.stringify({ version: 2, workspaces: [{ id: 'public-w1', name: 'public',
    root, token: crypto.randomBytes(32).toString('hex'), enabled: true, write: false, commands: false,
    shell: false, desktop: false, publicReadOnly: true,
    expiresAt: new Date(Date.now() + 600000).toISOString() }] }), { mode: 0o600 });
  await assert.rejects(start({ configPath, auditPath: path.join(state, 'private-audit', 'a.jsonl'),
    port: 0, commandBackend: { configPath, deadline: Date.now() + 30000 } }),
  /WORKER_BACKEND_PUBLIC_GUARD_REFUSED/);
});

test('start() with a real opt-in backend serves MCP through the Worker, not ordinary Jobs', { timeout: 30000 }, async t => {
  const env = await createFixture({ deadlineMs: 30000 });
  let bridge = null;
  t.after(async () => { try { if (bridge) await bridge.stop(); } finally { await env.close(); } });
  await env.save({ linuxObservation: { hostObserve: true,
    sources: [{ id: 'fixture', unit: 'fixture.service', manager: 'system', journal: true }] } });
  const info = await env.client.call('info');
  const request = optin.parseRequest({ LOCALBRIDGE_WORKER_BACKEND: '1',
    LOCALBRIDGE_WORKER_BACKEND_ACK: optin.ACK, LOCALBRIDGE_WORKER_CONFIG_PATH: env.configPath,
    LOCALBRIDGE_WORKER_SOCKET_PATH: env.socketPath,
    LOCALBRIDGE_WORKER_RUNTIME_ID: info.runtimeInstanceId, LOCALBRIDGE_WORKER_UNTIL: info.deadline });
  assert.ok(request);
  const backend = await optin.resolveWorkerBackend({ env: { LOCALBRIDGE_WORKER_BACKEND: '1',
    LOCALBRIDGE_WORKER_BACKEND_ACK: optin.ACK, LOCALBRIDGE_WORKER_CONFIG_PATH: env.configPath,
    LOCALBRIDGE_WORKER_SOCKET_PATH: env.socketPath,
    LOCALBRIDGE_WORKER_RUNTIME_ID: info.runtimeInstanceId, LOCALBRIDGE_WORKER_UNTIL: info.deadline },
  attach: attachPrototypeBackend });
  assert.equal(backend.configPath, env.configPath);
  bridge = await start({ configPath: env.configPath, auditPath: path.join(env.base, 'private-audit', 'audit.jsonl'),
    port: 0, commandBackend: backend });
  const url = `http://127.0.0.1:${bridge.port}/mcp/${env.workspace.token}`;
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  const post = async (method, params, sid, id) => (await fetch(url, { method: 'POST',
    headers: { ...headers, ...(sid ? { 'Mcp-Session-Id': sid } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) }));
  const init = await post('initialize', { protocolVersion: '2025-03-26', capabilities: {},
    clientInfo: { name: 'optin-test', version: '1' } }, null, 1);
  assert.equal(init.status, 200);
  const sid = init.headers.get('mcp-session-id');
  assert.ok(sid);
  const listing = await post('tools/list', {}, sid, 3);
  assert.equal(listing.status, 200);
  const names = (await listing.json()).result.tools.map(tool => tool.name);
  for (const name of ['list_capabilities', 'inspect_environment', 'query_diagnostics']) assert.equal(names.includes(name), false, name);
  const call = await post('tools/call', { name: 'connection_info', arguments: {} }, sid, 2);
  assert.equal(call.status, 200);
  const payload = JSON.parse((await call.json()).result.content[0].text);
  assert.equal(payload.commandPersistence, 'worker-prototype');
  assert.equal(payload.commandBackend.kind, 'isolated-worker-mcp-v1');
  assert.equal(payload.commandBackend.workerRuntimeInstanceId, info.runtimeInstanceId);
  assert.equal(payload.commandBackend.experimental, true);
});

test('the production entry files keep the explicit opt-in and the public-mode refusal', async () => {
  const root = path.resolve(__dirname, '..');
  const [serverSrc, bridgeSrc, lbSrc] = await Promise.all(['src/server.cjs', 'src/bridge.cjs', 'scripts/lb']
    .map(f => fs.readFile(path.join(root, f), 'utf8')));
  assert.match(serverSrc, /commandBackend = null/);
  assert.match(serverSrc, /WORKER_BACKEND_PUBLIC_GUARD_REFUSED/);
  assert.match(bridgeSrc, /commandBackend = null/);
  assert.match(bridgeSrc, /WORKER_BACKEND_PUBLIC_REFUSED/);
  assert.match(bridgeSrc, /resolveWorkerBackend\(\)/);
  assert.match(lbSrc, /LOCALBRIDGE_WORKER_BACKEND/);
  assert.match(lbSrc, /worker backend opt-in is local-only/);
  assert.match(lbSrc, /Environment=\\"\$k=\$\(unit_value/);
  assert.doesNotMatch(bridgeSrc, /createNativeProduct/);
  assert.doesNotMatch(serverSrc, /createNativeProduct/);
});

test('the opt-in ACK is exact and every opt-in field is in the lb allow-list', async () => {
  const lb = await fs.readFile(path.join(__dirname, '../scripts/lb'), 'utf8');
  assert.equal(optin.ACK, 'I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN');
  for (const field of optin.FIELDS) assert.ok(lb.includes(field), field + ' missing from lb allow-list');
  assert.ok(lb.includes(optin.FLAG));
  assert.ok(lb.includes('LOCALBRIDGE_WORKER_BACKEND_ACK'));
});
