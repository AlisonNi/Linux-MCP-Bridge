'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Readable, PassThrough } = require('node:stream');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { validateEndpoint, readEndpoint, verifyReadOnly } = require('../scripts/mcp-readonly-check.cjs');
const { initPublic, modifyWorkspace } = require('../src/setup.cjs');
const { loadConfig } = require('../src/config.cjs');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { HELLO } = require('../scripts/funnel-trial.cjs');
const endpoint = 'https://fixture.tail.ts.net/mcp/' + 'a'.repeat(64);

async function fixture(t, name = 'Synthetic managed Funnel acceptance') {
  const dir = await mkTempDir('.lb-external-readonly-');
  const root = path.join(dir, 'root'); await fs.mkdir(root, { mode: 0o700 });
  const config = path.join(dir, 'private/config.json'), audit = path.join(dir, 'audit/events.jsonl');
  await fs.writeFile(path.join(root, 'hello.txt'), HELLO, { mode: 0o600 });
  await fs.writeFile(path.join(root, 'README.md'), 'Synthetic only\n', { mode: 0o600 });
  await initPublic(root, 1, name, config, audit);
  const [workspace] = await loadConfig(config);
  const bridge = createApp({ configPath: config, audit: new AuditLog(audit), publicGuard: {
    id: workspace.id, root, deadline: Date.parse(workspace.expiresAt) } });
  const http = await new Promise(resolve => { const s = bridge.app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { await bridge.close(); http.closeAllConnections(); await new Promise(resolve => http.close(resolve)); await fs.rm(dir, { recursive: true }); });
  const f = { config, audit, root, workspace, tools: [], methods: [], endpoint: 'https://fixture.tail.ts.net/mcp/' + workspace.token };
  f.hooks = { fetch: (url, options) => {
    const target = new URL(url); assert.equal(target.origin, 'https://fixture.tail.ts.net');
    if (options.method === 'POST') {
      const body = JSON.parse(options.body); f.methods.push(body.method);
      if (body.method === 'tools/call') f.tools.push(body.params.name);
    }
    return fetch('http://127.0.0.1:' + http.address().port + target.pathname, options);
  } };
  return f;
}

test('read-only SDK client validates the endpoint and bounded private stdin before any HTTP request', async () => {
  assert.equal(validateEndpoint(endpoint).href, endpoint);
  let calls = 0;
  for (const value of [endpoint + '?token=PRIVATE_TOKEN', endpoint + '#PRIVATE_TOKEN', endpoint + '/',
    endpoint.replace('https:', 'http:'), endpoint.replace('fixture.tail.ts.net', 'example.com'),
    endpoint.replace('https://', 'https://user:PRIVATE_TOKEN@'), 'PRIVATE_TOKEN']) {
    const result = await verifyReadOnly({ endpoint: value, hooks: { fetch: () => { calls++; } } });
    assert.equal(result.success, false); assert.equal(result.failedPhase, 'validate');
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE_TOKEN/);
  }
  assert.equal(calls, 0);
  assert.equal(await readEndpoint(Readable.from([endpoint + '\n'])), endpoint);
  await assert.rejects(readEndpoint(Readable.from(['x'.repeat(2049)])), /INPUT_UNAVAILABLE/);
  const input = new PassThrough();
  await assert.rejects(readEndpoint(input, 20), /INPUT_UNAVAILABLE/);
  assert.equal(input.listenerCount('data'), 0); assert.equal(input.listenerCount('error'), 0); input.destroy();
});

test('independent read-only verification uses real SDK sessions and only read tools, without leaking payloads', async t => {
  const f = await fixture(t);
  const before = await fs.readFile(f.config, 'utf8');
  const result = await verifyReadOnly({ endpoint: f.endpoint, hooks: f.hooks });
  assert.equal(result.success, true, JSON.stringify(result)); assert.equal(result.checks.length, 7);
  assert.ok(Date.parse(result.finishedAt) >= Date.parse(result.startedAt));
  assert.equal(result.remoteSessionsTerminated, true);
  assert.equal(result.evidence, 'local-integration-with-test-hooks'); assert.equal(result.networkLocation, 'not-attested');
  assert.equal(result.requestIds.length, 1); assert.match(result.contentSha256, /^[a-f0-9]{64}$/);
  assert.equal(Object.keys(result.clientSourceFiles).length, 4);
  assert.equal(result.remoteVersion, require('../package.json').version);
  assert.match(result.remoteSourceId, /^sha256:[a-f0-9]{64}$/);
  assert.equal(f.methods.filter(m => m === 'initialize').length, 2);
  assert.ok(f.tools.every(name => ['connection_info', 'workspace_info', 'list_directory', 'read_file'].includes(name)));
  assert.equal(await fs.readFile(f.config, 'utf8'), before); assert.equal(await fs.readFile(path.join(f.root, 'hello.txt'), 'utf8'), HELLO);
  assert.equal((await fs.readFile(f.audit, 'utf8')).includes(f.workspace.token), false);
  assert.equal(JSON.stringify(result).includes(f.workspace.token), false);
  assert.doesNotMatch(JSON.stringify(result), /fixture\.tail|\/mcp\/|中文与 emoji|Synthetic only/);
});

test('independent client refuses a non-trial workspace before directory or file reads', async t => {
  const f = await fixture(t, 'PRIVATE_BUSINESS_PROJECT');
  const result = await verifyReadOnly({ endpoint: f.endpoint, hooks: f.hooks });
  assert.equal(result.success, false); assert.equal(result.checks.at(-1).name, 'synthetic-readonly-scope');
  assert.ok(!f.tools.some(name => ['list_directory', 'read_file'].includes(name)));
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_BUSINESS_PROJECT/);
});

test('independent client preserves real revoked-token 404 and initialize HTTP failures as failures', async t => {
  const f = await fixture(t); await modifyWorkspace(f.workspace.id, 'disable', undefined, f.config, f.audit);
  const revoked = await verifyReadOnly({ endpoint: f.endpoint, hooks: f.hooks });
  assert.equal(revoked.success, false); assert.equal(revoked.failure.code, 404); assert.equal(f.tools.length, 0);
  const failed = await verifyReadOnly({ endpoint, hooks: { fetch: async () => new Response('PRIVATE_BODY ' + endpoint, { status: 502 }) } });
  assert.equal(failed.failure.code, 502); assert.equal(failed.failedPhase, 'initialize-first');
  assert.equal(failed.success, false); assert.equal(failed.clientsClosed, true);
  assert.doesNotMatch(JSON.stringify(failed), /PRIVATE_BODY|fixture\.tail|\/mcp\//);
});

test('independent client total deadline cancels initialize and does not silently retry', async () => {
  let calls = 0;
  const result = await verifyReadOnly({ endpoint, timeoutMs: 100, hooks: { fetch: (_url, options) => {
    calls++;
    return new Promise((resolve, reject) => {
      if (options.signal.aborted) reject(options.signal.reason);
      else options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
    });
  } } });
  assert.equal(result.success, false); assert.equal(result.failedPhase, 'initialize-first');
  assert.equal(result.clientsClosed, true); assert.equal(calls, 1);
  const previous = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  try {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    const insecure = await verifyReadOnly({ endpoint, hooks: { fetch: () => assert.fail('TLS disabled') } });
    assert.equal(insecure.code, 'READONLY_TLS_REQUIRED');
  } finally {
    if (previous === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED; else process.env.NODE_TLS_REJECT_UNAUTHORIZED = previous;
  }
});

test('independent client never treats an isError tool result with otherwise plausible data as success', async t => {
  const f = await fixture(t), original = f.hooks.fetch;
  f.hooks.fetch = async (url, options) => {
    const response = await original(url, options);
    if (options.method === 'POST') {
      const request = JSON.parse(options.body);
      if (request.method === 'tools/call' && request.params.name === 'workspace_info') {
        const body = await response.json(); body.result.isError = true;
        return new Response(JSON.stringify(body), { status: response.status, headers: { 'Content-Type': 'application/json' } });
      }
    }
    return response;
  };
  const result = await verifyReadOnly({ endpoint: f.endpoint, hooks: f.hooks });
  assert.equal(result.success, false); assert.equal(result.code, 'READONLY_TOOL_FAILED');
  assert.equal(result.failedPhase, 'workspace_info'); assert.equal(result.clientsClosed, true);
  assert.ok(!f.tools.includes('read_file')); assert.equal(result.remoteSessionsTerminated, undefined);
});

test('read-only verifier CLI rejects URLs in argv and invalid stdin without echoing secrets', async () => {
  const file = path.resolve(__dirname, '../scripts/mcp-readonly-check.cjs'), exec = promisify(execFile);
  assert.match((await exec(process.execPath, [file, '--help'])).stdout, /stdin only/);
  try { await exec(process.execPath, [file, '--synthetic', endpoint]); assert.fail('URL in argv must fail'); }
  catch (error) { assert.equal(error.code, 2); assert.doesNotMatch(error.stdout + error.stderr, /fixture|\/mcp\//); }
  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [file, '--synthetic'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let output = ''; child.stdout.on('data', b => { output += b; }); child.stderr.on('data', b => { output += b; });
    child.once('error', reject); child.once('close', code => resolve({ code, output })); child.stdin.end('PRIVATE_TOKEN\n');
  });
  assert.equal(result.code, 2); assert.doesNotMatch(result.output, /PRIVATE_TOKEN/);
});
