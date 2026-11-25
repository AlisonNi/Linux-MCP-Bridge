'use strict';
// All-injection regressions for the baseline evidence capture script. No real
// service, no network, no token; the fetch/reader/stat/stat clock are injected.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { start } = require('../src/server.cjs');
const { plan, capture, parseEndpoint, redact, readEndpointFile } = require('../scripts/baseline-evidence-capture.cjs');

const TOKEN = 'a'.repeat(64);
const URL = 'http://127.0.0.1:6793/mcp/' + TOKEN;
const sessionId = 'sess-evidence-1';
const requestId = 'req-evidence-1';
const runtimeId = 'rt-evidence-1';

function fakeFetch(overrides = {}) {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, method: opts.method, headers: opts.headers, body: JSON.parse(opts.body) });
    const req = JSON.parse(opts.body);
    let response = overrides[req.method + ':' + req.params?.name];
    if (!response) response = overrides[req.method] || { status: 200, body: { jsonrpc: '2.0', id: req.id, result: {} } };
    if (typeof response === 'function') response = response(req, calls.length);
    const headers = { get: name => name.toLowerCase() === 'mcp-session-id' ? sessionId : null };
    return {
      status: response.status ?? 200, ok: (response.status ?? 200) >= 200 && (response.status ?? 200) < 300, headers,
      text: async () => response.raw !== undefined ? response.raw : JSON.stringify(response.body)
    };
  };
  return { fetchImpl, calls };
}
function goodResponses() {
  return {
    'initialize': { status: 200, body: { jsonrpc: '2.0', id: 1, result: { protocolVersion: '2025-03-26' } } },
    'tools/list': { status: 200, body: { jsonrpc: '2.0', id: 2, result: { tools: [
      { name: 'connection_info', description: 'identity', inputSchema: { type: 'object' }, execution: { taskSupport: 'forbidden' } },
      { name: 'read_file', description: 'read', inputSchema: { type: 'object' }, outputSchema: { type: 'object' } }
    ] } } },
    'tools/call:connection_info': { status: 200, body: { jsonrpc: '2.0', id: 3, result: {
      content: [{ type: 'text', text: 'identity' }], _meta: { localbridge: { requestId, runtimeInstanceId: runtimeId } } } } },
    'tools/call:read_file': { status: 200, body: { jsonrpc: '2.0', id: 4, result: {
      isError: true, content: [{ type: 'text', text: 'ENOENT' }, { type: 'text', text: JSON.stringify({ error: { code: 'ENOENT', requestId } }) }],
      structuredContent: { error: { code: 'ENOENT', category: 'filesystem', requestId, recovery: 'check path' } } } } }
  };
}
function endpointFixture(text = URL) {
  return {
    readFile: async () => text,
    stat: async () => ({ isFile: () => true, isSymbolicLink: () => false, uid: process.getuid(), mode: 0o100600, size: Buffer.byteLength(text) })
  };
}

test('plan is read-only and declares the exact modes and boundaries', () => {
  const p = plan();
  assert.equal(p.evidence, 'baseline-evidence-capture');
  assert.deepEqual(p.modes, ['--plan', '--capture']);
  assert.equal(p.reviewOnly, true);
  assert.equal(p.boundaries.workerNotEnabled, true);
  assert.equal(p.boundaries.productionDefaultUnchanged, true);
  assert.equal(p.boundaries.tokenNeverInArgv, true);
  assert.equal(p.boundaries.fullUrlRedacted, true);
  assert.equal(p.boundaries.notAcceptanceEvidence, true);
});

test('parseEndpoint accepts only one private https/loopback /mcp/<64hex> URL', () => {
  assert.equal(parseEndpoint(URL).token, TOKEN);
  assert.equal(parseEndpoint('https://mcp.example.com/mcp/' + TOKEN).token, TOKEN);
  assert.throws(() => parseEndpoint(''), /EXACTLY_ONE/);
  assert.throws(() => parseEndpoint(URL + '\n' + URL), /EXACTLY_ONE/);
  assert.throws(() => parseEndpoint('http://example.com/mcp/' + TOKEN), /HTTPS_OR_LOOPBACK/);
  assert.throws(() => parseEndpoint('http://127.0.0.1:6793/mcp/short'), /WRONG_PATH/);
  assert.throws(() => parseEndpoint('http://u:p@127.0.0.1:6793/mcp/' + TOKEN), /FORBIDDEN_COMPONENTS/);
});

test('redact removes token and any /mcp/<64hex> pattern', () => {
  const out = redact('url=' + URL + ' token=' + TOKEN, [URL, TOKEN]);
  assert.equal(out.includes(TOKEN), false);
  assert.equal(out.includes('/mcp/' + TOKEN), false);
  assert.match(out, /\[REDACTED\]/);
  const pathOnly = redact('see /mcp/' + TOKEN + ' now', [TOKEN]);
  assert.match(pathOnly, /\/mcp\/\[REDACTED\]/);
});

test('readEndpointFile refuses group/other-readable, non-regular, non-owner and oversized files', async () => {
  const base = endpointFixture();
  await assert.rejects(() => readEndpointFile('/x', base.readFile, async () => ({ ...await base.stat(), mode: 0o100644 })), /NOT_PRIVATE_0600/);
  await assert.rejects(() => readEndpointFile('/x', base.readFile, async () => ({ ...await base.stat(), isSymbolicLink: () => true })), /NOT_REGULAR_FILE/);
  await assert.rejects(() => readEndpointFile('/x', base.readFile, async () => ({ ...await base.stat(), uid: process.getuid() + 1 })), /NOT_OWNER/);
  await assert.rejects(() => readEndpointFile('/x', base.readFile, async () => ({ ...await base.stat(), size: 20000 })), /TOO_LARGE/);
});

test('capture records raw tools/list, success _meta and structured error layer, fully redacted', async () => {
  const { fetchImpl, calls } = fakeFetch(goodResponses());
  const fixture = endpointFixture();
  const report = await capture({ endpointFile: '/private/url', fetchImpl, ...fixture, now: () => '2026-11-20T00:00:00.000Z' });
  assert.equal(report.evidence, 'baseline-evidence-capture');
  assert.equal(report.capturedAt, '2026-11-20T00:00:00.000Z');
  assert.equal(report.checks.toolsListRaw, true);
  assert.equal(report.checks.successMetaLocalbridge, true);
  assert.equal(report.checks.successRuntimeInstanceId, true);
  assert.equal(report.checks.errorIsError, true);
  assert.equal(report.checks.errorStructured, true);
  assert.equal(report.checks.errorContentSerialization, true);
  assert.equal(report.raw.toolsList.tools.length, 2);
  assert.equal(report.raw.success._meta.localbridge.requestId, requestId);
  assert.equal(report.raw.failure.structuredContent.error.requestId, requestId);
  assert.equal(JSON.stringify(report).includes(TOKEN), false);
  assert.equal(calls[0].body.method, 'initialize');
  assert.equal(calls[1].body.method, 'tools/list');
  assert.equal(calls[1].headers['Mcp-Session-Id'], sessionId);
  assert.equal(calls[2].body.params.name, 'connection_info');
  assert.equal(calls[3].body.params.name, 'read_file');
});

test('capture refuses unsafe probe paths and invalid timeouts', async () => {
  const { fetchImpl } = fakeFetch(goodResponses());
  const fixture = endpointFixture();
  await assert.rejects(() => capture({ endpointFile: '/x', probe: '../secret', fetchImpl, ...fixture }), /PROBE_MUST_BE_WORKSPACE_RELATIVE/);
  await assert.rejects(() => capture({ endpointFile: '/x', probe: '/abs', fetchImpl, ...fixture }), /PROBE_MUST_BE_WORKSPACE_RELATIVE/);
  await assert.rejects(() => capture({ endpointFile: '/x', timeoutMs: 999, fetchImpl, ...fixture }), /TIMEOUT_OUT_OF_RANGE/);
  await assert.rejects(() => capture({ fetchImpl, ...fixture }), /REQUIRES_ENDPOINT_FILE/);
});

test('capture refuses partial/errored protocol responses without emitting a report', async () => {
  const fixture = endpointFixture();
  const badInit = fakeFetch({ ...goodResponses(), 'initialize': { status: 401, body: {} } });
  await assert.rejects(() => capture({ endpointFile: '/x', fetchImpl: badInit.fetchImpl, ...fixture }), /INITIALIZE_FAILED/);
  const badList = fakeFetch({ ...goodResponses(), 'tools/list': { status: 500, body: {} } });
  await assert.rejects(() => capture({ endpointFile: '/x', fetchImpl: badList.fetchImpl, ...fixture }), /TOOLS_LIST_FAILED/);
  const badJson = fakeFetch({ ...goodResponses(), 'tools/list': { status: 200, raw: 'not-json' } });
  await assert.rejects(() => capture({ endpointFile: '/x', fetchImpl: badJson.fetchImpl, ...fixture }), /RESPONSE_NOT_JSON/);
  const netFail = { fetchImpl: async () => { throw new Error('offline'); } };
  await assert.rejects(() => capture({ endpointFile: '/x', fetchImpl: netFail.fetchImpl, ...fixture }), /FETCH_FAILED/);
});

test('capture parses SSE data frames and keeps raw error serialization visible', async () => {
  const base = goodResponses();
  const sse = { fetchImpl: fakeFetch({
    ...base,
    'tools/call:read_file': { status: 200, raw: 'data: ' + JSON.stringify(base['tools/call:read_file'].body) + '\n\n' }
  }).fetchImpl };
  const report = await capture({ endpointFile: '/x', fetchImpl: sse.fetchImpl, ...endpointFixture() });
  assert.equal(report.checks.errorContentSerialization, true);
  assert.equal(report.raw.failure.structuredContent.error.code, 'ENOENT');
});

test('a real private endpoint file is read with 0600 permissions from the managed temp root', async t => {
  const base = await mkTempDir('.lb-evidence-');
  t.after(async () => fs.rm(base, { recursive: true, force: true }));
  const file = path.join(base, 'endpoint.txt');
  await fs.writeFile(file, URL, { mode: 0o600 });
  const parsed = await readEndpointFile(file);
  assert.equal(parsed.token, TOKEN);
});

test('END-TO-END: captures raw fields from a real local MCP server with a generated token', { timeout: 20000 }, async t => {
  const base = await mkTempDir('.lb-evidence-');
  t.after(async () => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'workspace');
  await fs.mkdir(root, { mode: 0o700 });
  await fs.writeFile(path.join(root, 'note.txt'), 'baseline\n', { mode: 0o600 });
  const token = crypto.randomBytes(32).toString('hex');
  const configPath = path.join(base, 'config.json');
  await fs.writeFile(configPath, JSON.stringify({ version: 2, workspaces: [{ id: 'evidence', name: 'evidence',
    root, token, enabled: true, write: true, commands: false, shell: false }] }), { mode: 0o600 });
  const bridge = await start({ configPath, auditPath: path.join(base, 'audit.jsonl'), port: 0 });
  t.after(async () => bridge.stop());
  const realUrl = 'http://127.0.0.1:' + bridge.port + '/mcp/' + token;
  const endpointFile = path.join(base, 'endpoint.txt');
  await fs.writeFile(endpointFile, realUrl, { mode: 0o600 });

  const report = await capture({ endpointFile });
  assert.equal(report.checks.toolsListRaw, true);
  assert.ok(report.raw.toolsList.tools.some(tool => tool.name === 'connection_info'));
  assert.equal(report.checks.successMetaLocalbridge, true);
  assert.match(report.raw.success._meta.localbridge.requestId, /^[0-9a-f-]{36}$/);
  assert.equal(report.checks.successRuntimeInstanceId, true);
  assert.equal(report.checks.errorIsError, true);
  assert.equal(report.checks.errorStructured, true);
  assert.equal(report.raw.failure.structuredContent.error.code, 'ENOENT');
  assert.equal(report.checks.errorContentSerialization, true);
  assert.equal(JSON.stringify(report).includes(token), false);
  assert.equal(JSON.stringify(report).includes('/mcp/' + token), false);
});

test('capture rejects unrelated JSON-RPC replies and never exposes transport credentials', async () => {
  for (const patch of [{ id: 999 }, { jsonrpc: '1.0' }, { error: { code: -32000, message: URL } }]) {
    const replies = goodResponses();
    Object.assign(replies['tools/list'].body, patch);
    await assert.rejects(capture({ endpointFile: '/private/endpoint', ...endpointFixture(),
      ...fakeFetch(replies) }), /RESPONSE_RPC_MISMATCH/);
  }
  await assert.rejects(capture({ endpointFile: '/private/endpoint', ...endpointFixture(),
    fetchImpl: async (_url, options) => {
      assert.equal(options.redirect, 'error');
      throw new Error('request failed at ' + URL + ' token=' + TOKEN);
    } }), error => error.message === 'FETCH_FAILED' && !error.message.includes(TOKEN));
  const brokenBody = fakeFetch(goodResponses()).fetchImpl;
  await assert.rejects(capture({ endpointFile: '/private/endpoint', ...endpointFixture(),
    fetchImpl: async (...args) => ({ ...await brokenBody(...args),
      text: async () => { throw new Error(URL); } }) }), { message: 'RESPONSE_READ_FAILED' });
});

test('partial fields or an existing probe produce incomplete evidence, never a verified result', async () => {
  const replies = goodResponses();
  replies['tools/call:connection_info'].body.result.isError = true;
  const incomplete = await capture({ endpointFile: '/private/endpoint', ...endpointFixture(), ...fakeFetch(replies) });
  assert.equal(incomplete.status, 'incomplete');
  assert.equal(incomplete.checks.successIsNotError, false);
  const existing = goodResponses();
  existing['tools/call:read_file'].body.result = { content: [{ type: 'text', text: 'existing file' }] };
  const report = await capture({ endpointFile: '/private/endpoint', ...endpointFixture(), ...fakeFetch(existing) });
  assert.equal(report.status, 'incomplete');
  assert.equal(report.checks.errorIsError, false);
  assert.equal(report.boundaries.notAcceptanceEvidence, true);
});

test('the CLI refuses mixed plan/capture modes without reading the endpoint file', async () => {
  const { promisify } = require('node:util');
  const { execFile } = require('node:child_process');
  const cli = path.resolve(__dirname, '../scripts/baseline-evidence-capture.cjs');
  await assert.rejects(promisify(execFile)(process.execPath,
    [cli, '--plan', '--capture', '/unread-private-endpoint']), error => {
    assert.equal(error.code, 2);
    assert.equal(error.stdout, '');
    assert.match(error.stderr, /UNKNOWN_MODE/);
    return true;
  });
});
