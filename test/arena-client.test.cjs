'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');

const script = path.resolve(__dirname, '../scripts/arena-mcp.py');
const token = 'a9'.repeat(32);
const version = 'b7'.repeat(32); // A SHA-shaped file version must not be redacted as a credential.
const session = 'private-mcp-session-1234567890';

function python(args, input = '') {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', args, { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, stdout, stderr }));
    child.stdin.on('error', error => { if (error.code !== 'EPIPE') reject(error); });
    child.stdin.end(input);
  });
}

async function fixture(t, onCall = params => ({ structuredContent: params.arguments }), { failInitialized = false } = {}) {
  const requests = [];
  let url;
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    if (req.method === 'DELETE') {
      requests.push({ method: 'DELETE', session: req.headers['mcp-session-id'] });
      res.writeHead(200).end(); return;
    }
    const rpc = JSON.parse(body);
    requests.push({ method: rpc.method, params: rpc.params, session: req.headers['mcp-session-id'] });
    if (rpc.method === 'notifications/initialized') {
      res.writeHead(failInitialized ? 503 : 202).end(); return;
    }
    let result = { protocolVersion: '2025-03-26', capabilities: {}, serverInfo: { name: 'fake', version: '1' } };
    if (rpc.method === 'tools/list') result = { tools: ['read_file', 'list_commands', 'connection_info', 'workspace_info'].map(name => ({ name })) };
    if (rpc.method === 'tools/call') {
      result = onCall(rpc.params, { url });
      if (result.httpError) { res.writeHead(result.httpError, { 'content-type': 'text/html' }).end(result.body); return; }
      if (result.empty) { res.writeHead(202).end(); return; }
    }
    res.writeHead(200, { 'content-type': 'application/json', 'Mcp-Session-Id': session });
    res.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const directory = await mkTempDir('.lb-arena-client-');
  await fs.chmod(directory, 0o700);
  url = `http://127.0.0.1:${server.address().port}/mcp/${token}`;
  await fs.writeFile(path.join(directory, 'connection.json'), JSON.stringify({ url }), { mode: 0o600 });
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await fs.rm(directory, { recursive: true, force: true });
  });
  return { directory, requests, url,
    run: (args, input) => python([script, '--state-dir', directory, ...args], input) };
}

test('Arena CLI batch reuses one session, preserves versions and redacts credentials', async t => {
  const f = await fixture(t, (params, { url }) => ({ structuredContent: {
    ...params.arguments, echoedUrl: url, echoedToken: token, echoedSession: session
  } }));
  const response = await f.run(['batch'], [
    { name: 'read_file', arguments: { path: 'hello.py', version } },
    { name: 'workspace_info' }
  ].map(JSON.stringify).join('\n'));
  assert.equal(response.code, 0, response.stderr);
  const records = response.stdout.trim().split('\n').map(JSON.parse);
  assert.deepEqual(records.map(row => [row.index, row.name, row.ok]), [[1, 'read_file', true], [2, 'workspace_info', true]]);
  assert.equal(records[0].result.version, version);
  for (const secret of [f.url, token, session]) assert.equal((response.stdout + response.stderr).includes(secret), false);
  assert.deepEqual(f.requests.map(r => r.method), ['initialize', 'notifications/initialized', 'tools/call', 'tools/call', 'DELETE']);
  assert.ok(f.requests.slice(1).every(r => r.session === session));
});

test('Arena CLI batch stops on tool error and closes the session', async t => {
  const f = await fixture(t, params => params.name === 'reject'
    ? { isError: true, content: [{ type: 'text', text: 'VERSION_MISMATCH' }] }
    : { structuredContent: { done: true } });
  const file = path.join(f.directory, 'requests.jsonl');
  await fs.writeFile(file, ['first', 'reject', 'never'].map(name => JSON.stringify({ name })).join('\n'));
  const response = await f.run(['batch', '--file', file]);
  assert.equal(response.code, 1);
  const rows = response.stdout.trim().split('\n').map(JSON.parse);
  assert.equal(rows.length, 2); assert.equal(rows[1].ok, false); assert.equal(rows[1].batchStopped, true);
  assert.match(JSON.stringify(rows[1].result), /VERSION_MISMATCH/);
  assert.deepEqual(f.requests.filter(r => r.method === 'tools/call').map(r => r.params.name), ['first', 'reject']);
  assert.equal(f.requests.at(-1).method, 'DELETE');
});

test('Arena CLI batch stops uncertain HTTP failures without replay and gives tunnel checks', async t => {
  const f = await fixture(t, (_params, { url }) => ({ httpError: 530,
    body: `<!doctype html><title>Tunnel error</title>Error code 1033 ${url} ${session}` }));
  const response = await f.run(['batch'], ['write_file', 'never'].map(name => JSON.stringify({ name })).join('\n'));
  assert.equal(response.code, 1);
  const rows = response.stdout.trim().split('\n').map(JSON.parse);
  assert.equal(rows.length, 1); assert.equal(rows[0].outcome, 'unknown'); assert.equal(rows[0].batchStopped, true);
  assert.match(rows[0].error, /Cloudflare 1033/); assert.match(rows[0].error, /scripts\/lb status/);
  assert.match(rows[0].recovery, /no action was retried/);
  assert.equal((response.stdout + response.stderr).includes(token), false);
  assert.equal((response.stdout + response.stderr).includes(session), false);
  assert.equal(f.requests.filter(r => r.method === 'tools/call').length, 1);
  assert.equal(f.requests.at(-1).method, 'DELETE');
});

test('Arena CLI treats a missing action response as uncertain and stops', async t => {
  const f = await fixture(t, () => ({ empty: true }));
  const response = await f.run(['batch'], ['write_file', 'never'].map(name => JSON.stringify({ name })).join('\n'));
  assert.equal(response.code, 1);
  const record = JSON.parse(response.stdout.trim());
  assert.equal(record.outcome, 'unknown'); assert.match(record.error, /Empty MCP response/);
  assert.equal(f.requests.filter(r => r.method === 'tools/call').length, 1);
  assert.equal(f.requests.at(-1).method, 'DELETE');
});

test('Arena CLI cleans up an allocated session when initialization notification fails', async t => {
  const f = await fixture(t, undefined, { failInitialized: true });
  const response = await f.run(['batch'], '{"name":"write_file"}');
  assert.equal(response.code, 1); assert.match(response.stderr, /HTTP 503/);
  assert.deepEqual(f.requests.map(r => r.method), ['initialize', 'notifications/initialized', 'DELETE']);
});

test('Arena CLI validates all bounded batch input before making any requests', async t => {
  const f = await fixture(t);
  for (const input of [
    '{"name":"write_file"}\ninvalid json',
    Array.from({ length: 65 }, () => '{"name":"workspace_info"}').join('\n'),
    '{"name":"read_file","arguments":[]}',
    ' '.repeat(5 * 1024 * 1024 + 1),
    ''
  ]) {
    const response = await f.run(['batch'], input);
    assert.equal(response.code, 1); assert.match(response.stderr, /MCP_CLIENT_ERROR/);
    assert.equal(response.stdout, '');
  }
  assert.equal(f.requests.length, 0);
});

test('Arena CLI existing call output and tool error exit status remain compatible', async t => {
  const f = await fixture(t, params => params.name === 'reject'
    ? { isError: true, content: [{ type: 'text', text: 'READ_ONLY' }] }
    : { content: [{ type: 'text', text: JSON.stringify(params.arguments) }] });
  const response = await f.run(['call', 'read_file', '--args-json', JSON.stringify({ path: 'x', version })]);
  assert.equal(response.code, 0, response.stderr);
  assert.deepEqual(JSON.parse(response.stdout), { path: 'x', version });
  const rejected = await f.run(['call', 'reject']);
  assert.equal(rejected.code, 1); assert.equal(JSON.parse(rejected.stdout).isError, true);
  assert.equal(f.requests.filter(r => r.method === 'initialize').length, 2);
  assert.equal(f.requests.filter(r => r.method === 'DELETE').length, 2);
});

test('Arena CLI opt-in raw results retain server correlation for call and batch without changing default output', async t => {
  const meta = { localbridge: { requestId: 'server-request', runtimeInstanceId: 'runtime-1' } };
  const f = await fixture(t, params => ({ content: [{ type: 'text', text: JSON.stringify(params.arguments) }],
    structuredContent: params.arguments, _meta: meta }));
  const plain = await f.run(['call', 'connection_info']);
  assert.deepEqual(JSON.parse(plain.stdout), {});
  const raw = await f.run(['call', 'connection_info', '--raw-result']);
  assert.equal(raw.code, 0, raw.stderr); assert.deepEqual(JSON.parse(raw.stdout)._meta, meta);
  const batch = await f.run(['batch', '--raw-result'], '{"name":"connection_info"}\n');
  assert.equal(batch.code, 0, batch.stderr); assert.deepEqual(JSON.parse(batch.stdout).result._meta, meta);
});

test('Arena CLI wait follows the same running job, emits final output and never submits a command', async t => {
  let calls = 0;
  const f = await fixture(t, params => ({ structuredContent: { jobId: params.arguments.jobId,
    completed: ++calls >= 2, success: calls >= 2, nextPollAfterMs: 0, output: calls >= 2 ? 'COMPLETE_SHA' : 'PARTIAL' },
    _meta: { localbridge: { requestId: 'query-' + calls } } }));
  const r = await f.run(['wait', 'job-1', '--max-wait-seconds', '2', '--raw-result']);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).structuredContent.output, 'COMPLETE_SHA');
  assert.equal(JSON.parse(r.stdout)._meta.localbridge.requestId, 'query-2');
  const queries = f.requests.filter(r => r.method === 'tools/call');
  assert.deepEqual(queries.map(r => r.params.name), ['get_command_output', 'get_command_output']);
  assert.ok(queries.every(r => r.params.arguments.jobId === 'job-1' && r.params.arguments.waitMs <= 2000));
});

test('Arena CLI wait distinguishes running budget expiry, failed jobs, tool errors and mismatched IDs', async t => {
  let behavior = 'running';
  const f = await fixture(t, params => behavior === 'error'
    ? { isError: true, structuredContent: { error: { code: 'JOB_NOT_FOUND' } } }
    : { structuredContent: { jobId: behavior === 'wrong' ? 'another-job' : params.arguments.jobId,
      completed: behavior === 'failed', success: false, exitCode: behavior === 'failed' ? 7 : null } });
  for (const [mode, code] of [['running', 2], ['failed', 1], ['error', 1], ['wrong', 1]]) {
    behavior = mode;
    const r = await f.run(['wait', 'job-1', '--max-wait-seconds', '0']);
    assert.equal(r.code, code, mode);
    if (mode === 'running') { assert.equal(JSON.parse(r.stdout).completed, false); assert.match(r.stderr, /No command was submitted/); }
    if (mode === 'failed') assert.equal(JSON.parse(r.stdout).exitCode, 7);
    if (mode === 'error') assert.equal(JSON.parse(r.stdout).structuredContent.error.code, 'JOB_NOT_FOUND');
    if (mode === 'wrong') assert.match(r.stderr, /Invalid command status response/);
  }
  const count = f.requests.length;
  assert.notEqual((await f.run(['wait', 'job-1', '--max-wait-seconds', '601'])).code, 0);
  assert.equal(f.requests.length, count);
  assert.ok(f.requests.filter(r => r.method === 'tools/call').every(r => r.params.name === 'get_command_output'));
});

test('Arena CLI gives distinct DNS and timeout diagnostics without exposing credentials', async () => {
  const code = `import importlib.util, json, socket, urllib.error
spec = importlib.util.spec_from_file_location('arena_client', ${JSON.stringify(script)})
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
url = module.endpoint('https://obsolete.trycloudflare.com/mcp/' + '${token}')
class Opener:
    def __init__(self, failure): self.failure = failure
    def open(self, *_args, **_kwargs): raise self.failure
errors = []
for reason in [socket.gaierror(socket.EAI_AGAIN, url), socket.gaierror(socket.EAI_NONAME, url), TimeoutError(url)]:
    client = module.Client(url)
    client.opener = Opener(urllib.error.URLError(reason))
    try: client.request('tools/call', {'name': 'write_file'})
    except Exception as error: errors.append(module.scrub(error))
print(json.dumps(errors))
`;
  const response = await python(['-c', code]);
  assert.equal(response.code, 0, response.stderr);
  const errors = JSON.parse(response.stdout);
  assert.match(errors[0], /Temporary DNS/); assert.doesNotMatch(errors[0], /obsolete/);
  assert.match(errors[1], /may be obsolete/); assert.match(errors[1], /scripts\/lb url/);
  assert.match(errors[2], /timed out/);
  for (const error of errors) { assert.doesNotMatch(error, /restart|delete/i); assert.match(error, /may still have run/); }
  assert.equal((response.stdout + response.stderr).includes(token), false);
});

test('read-only diagnose preserves domain errors despite generic outer codes without submitting commands', async t => {
  const f = await fixture(t, params => {
    if (params.name === 'read_file') return { isError: true, structuredContent: { error_code: 'INVALID_ARGUMENT',
      error: { code: 'ENOENT', requestId: 'server-probe', retryable: false, actionMayHaveCompleted: false } } };
    if (params.name === 'workspace_info') return { structuredContent: { id: 'workspace', commandsEnabled: true, commandMode: 'sandbox' } };
    if (params.name === 'list_commands') return { structuredContent: { count: 1, jobs: [{ jobId: 'existing-job', completed: false }] } };
    return { structuredContent: { version: 'test', runtimeInstanceId: 'runtime-1', buildInfo: { sourceId: 'source-id' } } };
  });
  const r = await f.run(['diagnose']); assert.equal(r.code, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.healthy, true); assert.equal(report.clientVersion, '1.3');
  assert.equal(report.missingFileProbe.code, 'ENOENT'); assert.equal(report.missingFileProbe.outerErrorCode, 'INVALID_ARGUMENT');
  assert.equal(report.missingFileProbe.requestId, 'server-probe');
  assert.deepEqual(report.jobs.runningJobIds, ['existing-job']);
  assert.deepEqual(f.requests.filter(r => r.method === 'tools/call').map(r => r.params.name), ['connection_info', 'workspace_info', 'read_file', 'list_commands']);
  for (const secret of [f.url, token, session]) assert.ok(!(r.stdout + r.stderr).includes(secret));
});
test('diagnose identifies the failed stage and closes the session without replaying a gateway failure', async t => {
  const f = await fixture(t, (_params, { url }) => ({ httpError: 530, body: '<html>Error code 1033 ' + url + '</html>' }));
  const r = await f.run(['diagnose']); assert.equal(r.code, 1);
  const report = JSON.parse(r.stdout); assert.equal(report.failedStage, 'connection_info'); assert.equal(report.healthy, false);
  assert.equal(f.requests.filter(r => r.method === 'tools/call').length, 1);
  assert.equal(f.requests.at(-1).method, 'DELETE'); assert.ok(!r.stdout.includes(token));
});
