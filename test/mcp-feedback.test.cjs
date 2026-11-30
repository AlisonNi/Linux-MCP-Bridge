'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync, spawn } = require('node:child_process');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
const mainCatalog = require('./fixtures/coding-main-catalog.json');

async function fixture(t, clientName = 'ChatGPT-Arena-feedback', { tmpWorkspace = false } = {}) {
  // LB_TEMP_EXCEPTION: this dedicated workspace must live under /tmp to verify
  // bwrap --tmpfs /tmp plus the selected workspace bind; ordinary fixtures use
  // the fixed root. The existing after hook removes this private fixture.
  const base = tmpWorkspace
    ? await mkTempDir('.lb-sbx-', { location: 'system-tmp' })
    : await mkTempDir('.lb-feedback-');
  const root = path.join(base, 'ws');
  await fs.mkdir(path.join(root, '.skills', 'feedback'), { recursive: true });
  await fs.writeFile(path.join(root, '.skills', 'feedback', 'SKILL.md'), '---\nname: feedback-test\n---\nRead before editing.\n');
  await fs.writeFile(path.join(root, 'code.txt'), 'alpha\r\nalpha\r\n');
  execFileSync('git', ['init', '-q', root]);
  execFileSync('git', ['-C', root, 'add', 'code.txt']);
  const token = crypto.randomBytes(32).toString('hex'), configPath = path.join(base, 'config.json');
  await fs.writeFile(configPath, JSON.stringify({ version: 2, workspaces: [{ id: 'feedback', name: 'test', root,
    token, enabled: true, write: true, commands: true, shell: false }] }), { mode: 0o600 });
  const log = new AuditLog(path.join(base, 'audit.jsonl'));
  const audit = { failAfterAction: false, record(event) {
    if (this.unavailable) throw new Error('simulated audit unavailable');
    if (this.failAfterAction && event.event === 'tool.ok') throw new Error('simulated audit failure');
    return log.record(event);
  } };
  const bridge = createApp({ configPath, audit });
  const http = await new Promise(resolve => { const s = bridge.app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { await bridge.close(); http.closeAllConnections(); await new Promise(r => http.close(r));
    await fs.rm(base, { recursive: true, force: true }); });
  const url = 'http://127.0.0.1:' + http.address().port + '/mcp/' + token;
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  let id = 0, sid;
  const request = async (method, params) => {
    const r = await fetch(url, { method: 'POST', headers: { ...headers, ...(sid ? { 'Mcp-Session-Id': sid } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) });
    assert.equal(r.status, 200);
    sid ||= r.headers.get('mcp-session-id');
    const body = await r.json();
    assert.equal(body.error, undefined);
    return body.result;
  };
  const initialized = await request('initialize', { protocolVersion: '2025-03-26', capabilities: {},
    clientInfo: { name: clientName, version: '1' } });
  const call = (name, args = {}) => request('tools/call', { name, arguments: args });
  const ok = async (name, args = {}) => { const result = await call(name, args); assert.ok(!result.isError, result.content?.[0]?.text);
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent); return result.structuredContent; };
  return { root, bridge, audit, request, call, ok, initialized, url, auditPath: log.file };
}

test('MCP R6 validation distinguishes missing, unknown, wrong-type and out-of-range inputs before actions', async t => {
  const f = await fixture(t);
  for (const [tool, args, caption, field] of [
    ['write_file', { path: 'never.txt', content: 'private-value' }, 'missing required field', 'expectedVersion'],
    ['read_file', { path: 'code.txt', startLine: '1' }, 'invalid type for field', 'startLine'],
    ['run_command', { command: 'echo must-not-run', waitMs: 15000 }, 'value out of range for field', 'waitMs'],
    ['write_file', { path: 'never.txt', content: 'private-value', expectedVersion: 'new', dryrun: true }, 'unknown field', 'dryrun'],
    ['apply_patch', { path: 'code.txt', expectedVersion: 'x', hunks: [{ oldText: 'alpha' }] }, 'missing required field', 'hunks.0.newText']
  ]) {
    const result = await f.call(tool, args), error = result.structuredContent.error;
    assert.equal(error.code, 'INVALID_ARGUMENT'); assert.equal(error.actionMayHaveCompleted, false);
    assert.ok(error.message.includes(caption + ' ' + field), error.message);
    assert.equal(error.requestId, result._meta.localbridge.requestId);
    assert.ok(!JSON.stringify(result).includes('private-value'));
  }
  await assert.rejects(fs.stat(path.join(f.root, 'never.txt')), { code: 'ENOENT' });
  assert.equal((await f.ok('list_commands')).count, 0);
});

test('MCP R6 identity and read range metadata remain useful over the actual HTTP contract', async t => {
  const f = await fixture(t), info = await f.ok('connection_info');
  assert.equal(info.agentExperienceVersion, 9);
  assert.ok(info.buildInfo.sourceScope.includes('src/*.cjs'));
  assert.equal(info.buildInfo.artifacts.pythonClient.version, '1.3');
  const clientBytes = await fs.readFile(path.join(__dirname, '../scripts/arena-mcp.py'));
  assert.equal(info.buildInfo.artifacts.pythonClient.sourceId, 'sha256:' + crypto.createHash('sha256').update(clientBytes).digest('hex'));
  const beyond = await f.ok('read_file', { path: 'code.txt', startLine: 194, endLine: 196 });
  assert.equal(beyond.rangeStatus, 'beyond-eof'); assert.equal(beyond.content, '');
  assert.equal(beyond.endLine, 193); assert.equal(beyond.hasMore, false);
  assert.equal((await f.ok('read_file', { path: 'code.txt', endLine: 1 })).rangeStatus, 'content');
});

test('MCP R6 multi-file development survives Agent handoff, expected failures and version conflicts', async t => {
  const f = await fixture(t, 'Arena-R6-development');
  const initialInfo = await f.ok('connection_info');
  const source = '\ufeff' + [
    'import csv', 'from decimal import Decimal, ROUND_HALF_UP',
    'def load(path):', '    with open(path, encoding="utf-8-sig", newline="") as f:',
    '        return [(int(r["qty"]), Decimal(r["price"])) for r in csv.DictReader(f)]',
    'def total(rows):', '    if any(q < 0 or p < 0 for q, p in rows): raise ValueError("negative")',
    '    return sum((p for q, p in rows), Decimal("0.00")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)',
    'def discount(rows):', '    return (total(rows) * Decimal("0.9")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)', ''
  ].join('\r\n');
  const tests = [
    'import unittest', 'from decimal import Decimal', 'from invoice import load, total, discount',
    'class InvoiceTests(unittest.TestCase):',
    '    def test_total(self): self.assertEqual(total(load("data/items.csv")), Decimal("13.00"))',
    '    def test_discount(self): self.assertEqual(discount(load("data/items.csv")), Decimal("11.70"))',
    '    def test_load(self): self.assertEqual(load("data/items.csv"), [(2, Decimal("3.50")), (3, Decimal("2.00"))])',
    '    def test_empty(self): self.assertEqual(total([]), Decimal("0.00"))',
    '    def test_negative(self):', '        with self.assertRaises(ValueError): total([(-1, Decimal("2.00"))])', ''
  ].join('\n');
  const project = { 'invoice.py': source, 'tests/test_invoice.py': tests,
    '.gitattributes': 'invoice.py text eol=crlf\n',
    'data/items.csv': '\ufeffqty,price\r\n2,3.50\r\n3,2.00\r\n',
    'cli.py': 'import argparse,json\nfrom invoice import load,discount\np=argparse.ArgumentParser(); p.add_argument("csv"); a=p.parse_args()\nprint(json.dumps({"total": str(discount(load(a.csv)))}))\n',
    'README.md': 'Invoice CSV uses Decimal; run python3 -B -m unittest discover -s tests -v.\n',
    'PROJECT_PLAN.md': 'Pending: diagnose invoice quantity calculation.\n' };
  for (const [name, content] of Object.entries(project)) await f.ok('write_file', { path: name, content, expectedVersion: 'new', createParents: true });
  const run = async (ok, command) => { const job = await ok('run_command', { command, waitMs: 2000 }); assert.equal(job.completed, true); return job; };
  const git = 'GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 git -c core.hooksPath=/dev/null -c commit.gpgsign=false';
  assert.equal((await run(f.ok, git + ' add . && ' + git + ' -c user.name=QA -c user.email=qa@example.invalid commit -qm broken-baseline')).exitCode, 0);
  const command = 'PYTHONDONTWRITEBYTECODE=1 python3 -B -m unittest discover -s tests -v';
  const failed = await run(f.ok, command);
  assert.equal(failed.exitCode, 1); assert.match(failed.stderrTail, /FAILED \(failures=2\)/);
  assert.match(failed.stderrTail, /test_total .* FAIL/); assert.match(failed.stderrTail, /test_discount .* FAIL/);
  assert.doesNotMatch(failed.stderrTail, /ERROR:/);
  // A separate client session sees existing jobs and files, rather than resubmitting the failed command.
  let sid, id = 0;
  const request = async (method, params) => {
    const res = await fetch(f.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(sid ? { 'Mcp-Session-Id': sid } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) });
    assert.equal(res.status, 200); sid ||= res.headers.get('mcp-session-id'); const body = await res.json(); assert.equal(body.error, undefined); return body.result;
  };
  await request('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'ChatGPT-R6-handoff', version: '1' } });
  try {
    const ok = async (name, args = {}) => { const result = await request('tools/call', { name, arguments: args });
      assert.ok(!result.isError, result.content?.[0]?.text); return result.structuredContent; };
    assert.equal((await ok('connection_info')).runtimeInstanceId, initialInfo.runtimeInstanceId);
    assert.ok((await ok('list_commands')).jobs.some(j => j.jobId === failed.jobId));
    assert.equal((await ok('get_command_output', { jobId: failed.jobId })).exitCode, 1);
    const scan = await ok('search_files', { pattern: 'sum((p for', include: ['invoice.py'] });
    assert.equal(scan.matches.length, 1);
    const before = await ok('read_file', { path: 'invoice.py' }); assert.equal(before.hasUtf8Bom, true); assert.equal(before.lineEnding, 'crlf');
    const patch = { path: 'invoice.py', expectedVersion: before.version, hunks: [{ oldText: 'p for q, p in rows', newText: 'q * p for q, p in rows' }] };
    const preview = await ok('apply_patch', { ...patch, dryRun: true });
    assert.equal((await ok('read_file', { path: 'invoice.py' })).version, before.version);
    const saved = await ok('apply_patch', patch); assert.equal(saved.version, preview.proposedVersion);
    const stale = await request('tools/call', { name: 'apply_patch', arguments: patch });
    assert.equal(stale.structuredContent.error.code, 'STALE_FILE');
    assert.deepEqual(await fs.readFile(path.join(f.root, 'invoice.py')), Buffer.from(source.replace('p for q, p in rows', 'q * p for q, p in rows')));
    const fixed = await run(ok, command); assert.equal(fixed.exitCode, 0); assert.match(fixed.stderrTail, /Ran 5 tests/); assert.match(fixed.stderrTail, /\nOK\n/);
    const cli = await run(ok, 'python3 -B cli.py data/items.csv'); assert.equal(cli.exitCode, 0); assert.deepEqual(JSON.parse(cli.output), { total: '11.70' });
    assert.equal((await run(ok, 'python3 -B cli.py')).exitCode, 2);
    const diff = await ok('git_diff', { file: 'invoice.py' }); assert.match(diff.diff, /\+.*q \* p for/);
    const plan = await ok('read_file', { path: 'PROJECT_PLAN.md' });
    await ok('write_file', { path: 'PROJECT_PLAN.md', expectedVersion: plan.version, content: 'Completed: quantity fixed; five tests, CLI and Git verified.\n' });
    const committed = await run(ok, git + ' diff --check && ' + git + ' add . && ' + git + ' -c user.name=QA -c user.email=qa@example.invalid commit -qm verified-fix');
    assert.equal(committed.exitCode, 0, committed.output + committed.stderrTail);
    assert.equal((await ok('git_status')).clean, true);
  } finally { await fetch(f.url, { method: 'DELETE', headers: { 'Mcp-Session-Id': sid } }).catch(() => {}); }
});

test('MCP R5 dedicated /tmp workspace shares files with sandbox jobs while other /tmp stays private', async t => {
  const f = await fixture(t, 'R5-isolated-tmp-workspace', { tmpWorkspace: true });
  // system-tmp is pinned to literal /tmp for bwrap --tmpfs /tmp semantics,
  // regardless of any custom TMPDIR in the caller environment.
  assert.ok(f.root.startsWith('/tmp' + path.sep));
  const run = async command => {
    const result = await f.ok('run_command', { command, waitMs: 2000 });
    assert.equal(result.completed, true); return result;
  };
  assert.equal((await run('pwd')).output.trim(), f.root);
  const original = '\ufefffirst\r\ninside\ufeffmarker\r\n';
  const file = await f.ok('write_file', { path: 'bom.txt', content: original, expectedVersion: 'new' });
  assert.equal((await f.ok('read_file', { path: 'bom.txt' })).content, original);
  for (const isRegex of [false, true]) {
    const search = await f.ok('search_files', { pattern: '\ufeff', include: ['bom.txt'], isRegex });
    assert.deepEqual(search.matches.map(m => m.line), [1, 2]); assert.equal(search.truncated, false);
  }
  assert.equal((await f.ok('search_files', { pattern: '^first$', include: ['bom.txt'], isRegex: true })).matches.length, 0);
  assert.equal((await f.ok('search_files', { pattern: '^\ufefffirst$', include: ['bom.txt'], isRegex: true })).matches.length, 1);
  const typo = await f.call('apply_patch', { path: 'bom.txt', expectedVersion: file.version,
    hunks: [{ oldText: 'first', newText: 'BAD' }], dryrun: true });
  assert.equal(typo.structuredContent.error.code, 'INVALID_ARGUMENT');
  assert.equal((await f.ok('read_file', { path: 'bom.txt' })).version, file.version);
  const noop = await f.ok('apply_patch', { path: 'bom.txt', expectedVersion: file.version, hunks: [{ oldText: 'first', newText: 'first' }] });
  assert.equal(noop.proposedVersion, file.version); assert.equal(noop.bytesAfter, Buffer.byteLength(original));
  const previewArgs = { path: 'bom.txt', expectedVersion: file.version, hunks: [{ oldText: 'first', newText: 'FIRST' }] };
  const preview = await f.ok('apply_patch', { ...previewArgs, dryRun: true });
  assert.equal((await f.ok('read_file', { path: 'bom.txt' })).version, file.version);
  const changed = await f.ok('apply_patch', previewArgs);
  assert.equal(changed.version, preview.proposedVersion);
  const oracle = await run(String.raw`python3 -c 'import hashlib,json; from pathlib import Path; b=Path("bom.txt").read_bytes(); assert b=="\ufeffFIRST\r\ninside\ufeffmarker\r\n".encode("utf-8"); print(json.dumps({"version":"sha256:"+hashlib.sha256(b).hexdigest(),"bytes":len(b)}))'`);
  assert.equal(oracle.exitCode, 0, oracle.stderrTail);
  assert.deepEqual(JSON.parse(oracle.output), { version: changed.version, bytes: changed.bytesAfter });
  assert.equal((await f.call('apply_patch', previewArgs)).structuredContent.error.code, 'STALE_FILE');
  for (const name of ['literal*.txt', 'literalX.txt']) await f.ok('write_file', { path: name, content: 'base\n', expectedVersion: 'new' });
  const git = 'GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 git -c core.hooksPath=/dev/null -c commit.gpgsign=false';
  assert.equal((await run(git + ' add . && ' + git + ' -c user.name=QA -c user.email=qa@example.invalid commit -qm baseline')).exitCode, 0);
  const neighbor = await f.ok('read_file', { path: 'literalX.txt' });
  await f.ok('write_file', { path: 'literalX.txt', content: 'neighbor\n', expectedVersion: neighbor.version });
  assert.equal((await f.ok('git_diff', { file: 'literal*.txt' })).diffEmpty, true);
  assert.equal((await run(git + ' add .')).exitCode, 0);
  assert.equal((await f.ok('git_diff', { file: 'literal*.txt', staged: true })).diffEmpty, true);
  const calc = await f.ok('write_file', { path: 'calc.py', content: 'def add(a,b): return a-b\n', expectedVersion: 'new' });
  const check = `python3 -B -c 'import calc; assert calc.add(2,3)==5'`;
  assert.equal((await run(check)).exitCode, 1);
  await f.ok('apply_patch', { path: 'calc.py', expectedVersion: calc.version, hunks: [{ oldText: 'a-b', newText: 'a+b' }] });
  assert.equal((await run(check)).exitCode, 0);
  assert.equal((await run('printf private > /tmp/r5-private-marker')).exitCode, 0);
  assert.equal((await run('test ! -e /tmp/r5-private-marker && test -f bom.txt')).exitCode, 0);
  assert.equal((await f.call('read_file', { path: '/tmp/r5-private-marker' })).structuredContent.error.code, 'PATH_DENIED');
});

test('MCP R4 correlation links raw results, errors and jobs to private audit without recording payloads', async t => {
  const f = await fixture(t), info = await f.ok('connection_info');
  const success = await f.call('run_command', { command: 'printf R4_PRIVATE_PAYLOAD_813', waitMs: 2000 });
  const missing = await f.call('read_file', { path: 'R4_PRIVATE_MISSING_813.txt' });
  const invalid = await f.call('write_file', { path: 'never.txt', content: 'R4_PRIVATE_VALUE_813', expectedVersion: 'new', dryrun: true });
  const unknown = await f.call('R4_PRIVATE_UNKNOWN_813');
  const responses = [success, missing, invalid, unknown];
  const ids = responses.map(r => r._meta.localbridge.requestId);
  assert.equal(new Set(ids).size, ids.length);
  const auditText = await fs.readFile(f.auditPath, 'utf8'), rows = auditText.trim().split('\n').map(JSON.parse);
  for (const [i, response] of responses.entries()) {
    assert.match(ids[i], /^[a-f0-9-]{36}$/);
    assert.equal(response._meta.localbridge.runtimeInstanceId, info.runtimeInstanceId);
    const events = rows.filter(row => row.requestId === ids[i]);
    assert.ok(events.length > 0);
    if (response.isError) assert.equal(response.structuredContent.error.requestId, ids[i]);
  }
  assert.equal(missing.structuredContent.error.code, 'ENOENT');
  assert.equal(invalid.structuredContent.error.code, 'INVALID_ARGUMENT');
  assert.equal(unknown.structuredContent.error.code, 'TOOL_NOT_FOUND');
  assert.equal(rows.find(row => row.requestId === ids[0] && row.event === 'tool.ok').jobId, success.structuredContent.jobId);
  assert.ok(rows.some(row => row.event === 'command.started' && row.jobId === success.structuredContent.jobId));
  assert.ok(rows.some(row => row.event === 'command.finished' && row.jobId === success.structuredContent.jobId));
  for (const secret of ['R4_PRIVATE_', '/mcp/', f.root]) assert.ok(!auditText.includes(secret));
  await assert.rejects(fs.stat(path.join(f.root, 'never.txt')), { code: 'ENOENT' });
  assert.deepEqual(JSON.parse(success.content[0].text), success.structuredContent);
  assert.match(missing.content[0].text, /^ENOENT:/);
});

test('MCP R5 Python CLI raw call and wait preserve auditable IDs against a real server', async t => {
  const f = await fixture(t);
  const state = path.join(path.dirname(f.auditPath), 'client');
  await fs.mkdir(state, { mode: 0o700 });
  await fs.writeFile(path.join(state, 'connection.json'), JSON.stringify({ url: f.url }), { mode: 0o600 });
  const cli = args => new Promise((resolve, reject) => {
    const child = spawn('python3', [path.join(__dirname, '../scripts/arena-mcp.py'), '--state-dir', state, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', b => { stdout += b; }); child.stderr.on('data', b => { stderr += b; });
    child.on('error', reject); child.on('close', code => resolve({ code, stdout, stderr }));
  });
  const started = await cli(['call', 'run_command', '--raw-result', '--args-json', JSON.stringify({ command: 'printf BEGIN; sleep 0.2; printf END', waitMs: 0 })]);
  assert.equal(started.code, 0, started.stderr);
  const first = JSON.parse(started.stdout), jobId = first.structuredContent.jobId;
  const waited = await cli(['wait', jobId, '--raw-result', '--max-wait-seconds', '3']);
  assert.equal(waited.code, 0, waited.stderr);
  const last = JSON.parse(waited.stdout);
  assert.equal(last.structuredContent.jobId, jobId);
  assert.equal(last.structuredContent.completed, true); assert.equal(last.structuredContent.output, 'BEGINEND');
  assert.notEqual(first._meta.localbridge.requestId, last._meta.localbridge.requestId);
  const rows = (await fs.readFile(f.auditPath, 'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(rows.filter(r => r.event === 'tool.requested' && r.tool === 'run_command').length, 1);
  assert.ok(rows.some(r => r.requestId === last._meta.localbridge.requestId && r.event === 'tool.ok' && r.jobId === jobId));
});

test('MCP R4 correlation keeps unavailable audit fail-closed before valid or invalid writes', async t => {
  const f = await fixture(t);
  f.audit.unavailable = true;
  for (const extra of [{}, { dryrun: true }]) {
    const result = await f.call('write_file', { path: 'never.txt', content: 'must not write', expectedVersion: 'new', ...extra });
    assert.equal(result.structuredContent.error.code, 'AUDIT_UNAVAILABLE');
    assert.equal(result.structuredContent.error.actionMayHaveCompleted, false);
    assert.equal(result.structuredContent.error.requestId, result._meta.localbridge.requestId);
    await assert.rejects(fs.stat(path.join(f.root, 'never.txt')), { code: 'ENOENT' });
  }
});

test('Arena Python HTTP client uses real MCP with BOM preservation and structured errors', async t => {
  const f = await fixture(t);
  const script = String.raw`
import hashlib, json, runpy, sys
module = runpy.run_path('scripts/arena-mcp.py')
url = module['endpoint'](sys.stdin.read())
with module['Client'](url) as client:
    def call(name, args={}):
        return client.request('tools/call', {'name': name, 'arguments': args})
    info = call('connection_info')['structuredContent']
    assert info['agentExperienceVersion'] == 9 and info['buildInfo']['sourceId'].startswith('sha256:')
    text = '\ufeffalpha\r\nbeta\r\n'
    created = call('write_file', {'path': 'python-bom.txt', 'content': text, 'expectedVersion': 'new'})['structuredContent']
    read = call('read_file', {'path': 'python-bom.txt'})['structuredContent']
    assert read['content'] == text and read['hasUtf8Bom']
    patched = call('apply_patch', {'path': 'python-bom.txt', 'expectedVersion': created['version'], 'hunks': [{'oldText': 'beta', 'newText': 'BETA'}]})['structuredContent']
    expected = text.replace('beta', 'BETA').encode('utf-8')
    assert patched['version'] == 'sha256:' + hashlib.sha256(expected).hexdigest()
    assert patched['bytesAfter'] == len(expected)
    error = call('read_file', {'path': 'python-missing.txt'})
    assert error['isError'] and error['structuredContent']['error']['code'] == 'ENOENT'
    assert error['structuredContent']['error']['actionMayHaveCompleted'] is False
    print(json.dumps({'experience': info['agentExperienceVersion'], 'bom': True, 'errorCode': 'ENOENT'}))
`;
  const result = await new Promise((resolve, reject) => {
    const child = spawn('python3', ['-c', script], { cwd: path.join(__dirname, '..'), stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', b => { stdout += b; }); child.stderr.on('data', b => { stderr += b; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, stdout, stderr }));
    child.stdin.end(f.url);
  });
  assert.equal(result.code, 0, result.stderr.replace(/\/mcp\/[a-f0-9]{64}/gi, '/mcp/[REDACTED]'));
  assert.deepEqual(JSON.parse(result.stdout), { experience: 9, bom: true, errorCode: 'ENOENT' });
  assert.deepEqual(await fs.readFile(path.join(f.root, 'python-bom.txt')), Buffer.from('\ufeffalpha\r\nBETA\r\n'));
});

for (const clientName of ['Arena-R3', 'ChatGPT-R3']) test(`MCP R3 byte fidelity, literal Git selection and domain errors: ${clientName}`, async t => {
  const f = await fixture(t, clientName), original = '\ufefffirst\r\nmiddle\r\n';
  const hash = bytes => 'sha256:' + crypto.createHash('sha256').update(bytes).digest('hex');
  const written = await f.ok('write_file', { path: 'bom.txt', content: original, expectedVersion: 'new' });
  const read = await f.ok('read_file', { path: 'bom.txt' });
  assert.equal(read.content, original); assert.equal(read.hasUtf8Bom, true);
  for (const isRegex of [false, true]) {
    const search = await f.ok('search_files', { include: ['bom.txt'], pattern: '\ufeff', isRegex, caseSensitive: true });
    assert.deepEqual(search.matches.map(m => m.line), [1]); assert.equal(search.matches[0].text, '\ufefffirst');
    assert.equal(search.truncated, false);
  }
  assert.equal((await f.ok('search_files', { include: ['bom.txt'], pattern: '^first$', isRegex: true })).matches.length, 0);
  assert.equal((await f.ok('search_files', { include: ['bom.txt'], pattern: '^\ufefffirst$', isRegex: true })).matches.length, 1);
  const noop = await f.ok('apply_patch', { path: 'bom.txt', expectedVersion: written.version,
    hunks: [{ oldText: 'middle', newText: 'middle' }] });
  assert.equal(noop.unchanged, true); assert.equal(noop.proposedVersion, written.version);
  assert.equal(noop.bytesAfter, Buffer.byteLength(original));
  const patch = { path: 'bom.txt', expectedVersion: read.version, hunks: [{ oldText: 'middle', newText: 'MIDDLE' }] };
  const preview = await f.ok('apply_patch', { ...patch, dryRun: true });
  assert.deepEqual(await fs.readFile(path.join(f.root, 'bom.txt')), Buffer.from(original));
  const applied = await f.ok('apply_patch', patch), bytes = await fs.readFile(path.join(f.root, 'bom.txt'));
  assert.deepEqual(bytes, Buffer.from(original.replace('middle', 'MIDDLE')));
  assert.equal(applied.version, hash(bytes)); assert.equal(preview.proposedVersion, hash(bytes));
  assert.equal(preview.bytesAfter, bytes.length);
  for (const name of ['literal*.txt', 'literalX.txt']) await f.ok('write_file', { path: name, content: 'base\n', expectedVersion: 'new' });
  const git = (...args) => execFileSync('git', ['-C', f.root, ...args], { encoding: 'utf8' });
  git('add', '.'); git('-c', 'user.name=Local Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'baseline');
  const neighbor = await f.ok('read_file', { path: 'literalX.txt' });
  await f.ok('write_file', { path: 'literalX.txt', content: 'neighbor changed\n', expectedVersion: neighbor.version });
  for (const staged of [false, true]) {
    if (staged) git('add', '.');
    const selected = await f.ok('git_diff', { file: 'literal*.txt', staged });
    assert.equal(selected.diffEmpty, true); assert.equal(selected.diff, '');
    assert.match((await f.ok('git_diff', { file: 'literalX.txt', staged })).diff, /neighbor changed/);
  }
  const error = await f.call('read_file', { path: 'missing-file.txt' });
  assert.equal(error.isError, true); assert.equal(error.structuredContent.error.code, 'ENOENT');
  assert.equal(error.structuredContent.error.actionMayHaveCompleted, false);
  assert.match(error.content[0].text, /^ENOENT:/);
  assert.doesNotMatch(error.content[0].text, /RuntimeException|INVALID_ARGUMENT/);
});

test('MCP feedback: default Coding catalog preserves main and all tools work', async t => {
  const f = await fixture(t);
  assert.match(f.initialized.instructions, /waitMs/);
  const tools = (await f.request('tools/list', {})).tools;
  assert.deepEqual(tools.map(tool => tool.name).sort(), Object.keys(mainCatalog.tools).sort(), mainCatalog.sourceCommit);
  for (const tool of tools) {
    const baseline = mainCatalog.tools[tool.name];
    assert.equal(tool.inputSchema.additionalProperties, false, tool.name);
    assert.deepEqual((tool.inputSchema.required ?? []).slice().sort(), baseline.requiredInputs, tool.name);
    for (const key of baseline.inputs) assert.ok(Object.hasOwn(tool.inputSchema.properties, key), tool.name + '.' + key);
    assert.deepEqual(tool.annotations, baseline.hints, tool.name);
    assert.equal(tool.outputSchema.type, 'object', tool.name);
    const alternatives = tool.outputSchema.anyOf;
    assert.ok(alternatives.some(schema => schema.required?.includes('error')), tool.name);
    assert.ok(alternatives.some(schema => baseline.requiredOutputs.every(key => schema.required?.includes(key))), tool.name);
    for (const [key, schema] of Object.entries(tool.inputSchema.properties)) assert.ok(schema.description, tool.name + '.' + key);
  }
  assert.ok(tools.find(t => t.name === 'apply_patch').inputSchema.properties.hunks.items.properties.oldText.description);
  const info = await f.ok('connection_info');
  assert.equal(info.commandPersistence, 'memory');
  assert.equal(Object.hasOwn(info, 'commandBackend'), false);
  assert.equal(info.agentExperienceVersion, 9);
  assert.match(info.buildInfo.sourceId, /^sha256:[a-f0-9]{64}$/);
  assert.equal(info.buildInfo.kind, 'startup-source-sha256');
  assert.equal((await f.ok('workspace_info')).commandSandbox.fileToolProtectionConstrainsShell, false);
  assert.ok((await f.ok('list_directory')).entries.find(e => e.name === 'code.txt').mtime);
  await f.ok('find_files', { patterns: ['**/*.txt'] });
  await f.ok('search_files', { pattern: 'alpha' });
  await f.ok('git_status'); await f.ok('git_diff');
  const skills = await f.ok('list_skills');
  assert.ok(skills.skills.some(s => s.name === 'feedback-test'));
  await f.ok('get_skill', { name: 'feedback-test' });
  const original = await f.ok('read_file', { path: 'code.txt' });
  assert.equal(original.lineEnding, 'crlf');
  await f.ok('apply_patch', { path: 'code.txt', expectedVersion: original.version,
    hunks: [{ oldText: 'alpha\r\nalpha', newText: 'beta\r\nalpha' }], dryRun: true });
  const write = await f.ok('write_file', { path: 'nested/new/code.txt', content: 'new\n', expectedVersion: 'new', createParents: true });
  assert.equal(write.created, true);
  assert.equal(await fs.readFile(path.join(f.root, 'nested/new/code.txt'), 'utf8'), 'new\n');
  const job = await f.ok('run_command', { command: 'printf stdout; printf stderr >&2', waitMs: 2000, allowUnsandboxed: true });
  assert.equal(job.completed, true); assert.equal(job.success, true); assert.equal(job.sandboxed, true);
  assert.equal(job.stdoutTail, 'stdout'); assert.equal(job.stderrTail, 'stderr');
  assert.deepEqual(job.ignoredFields, ['allowUnsandboxed']);
  await f.ok('get_command_output', { jobId: job.jobId });
  assert.equal((await f.ok('cancel_command', { jobId: job.jobId })).cancelRequested, false);
  const listing = await f.ok('list_commands'); assert.equal(listing.count, 1);
  assert.equal(listing.jobs[0].outputHead, undefined);
});

test('MCP feedback: read failures are certain rejections and patch details survive transport', async t => {
  const f = await fixture(t);
  for (const [args, code] of [[{ path: 'absent.txt' }, 'ENOENT'], [{ path: '.skills' }, 'EISDIR'],
    [{ path: 'code.txt', maxBytes: 1 }, 'LINE_LIMIT']]) {
    const r = await f.call('read_file', args);
    assert.equal(r.isError, true);
    assert.equal(r.structuredContent.error.code, code);
    assert.equal(r.structuredContent.error.actionMayHaveCompleted, false);
    assert.doesNotMatch(r.structuredContent.error.recovery, /^Inspect the current state/);
  }
  const read = await f.ok('read_file', { path: 'code.txt' });
  const conflict = await f.call('apply_patch', { path: 'code.txt', expectedVersion: read.version,
    hunks: [{ oldText: 'alpha', newText: 'beta' }] });
  assert.equal(conflict.structuredContent.error.code, 'PATCH_CONFLICT');
  assert.equal(conflict.structuredContent.error.details.hunkIndex, 1);
  assert.equal(conflict.structuredContent.error.details.matchCount, 2);
  assert.deepEqual(conflict.structuredContent.error.details.candidateLines, [1, 2]);
  const empty = await f.call('apply_patch', { path: 'code.txt', expectedVersion: read.version,
    hunks: [{ oldText: '', newText: 'beta' }] });
  assert.equal(empty.structuredContent.error.code, 'INVALID_PATCH_HUNK');
  assert.match(empty.structuredContent.error.recovery, /anchor/);
  assert.equal((await f.ok('read_file', { path: 'code.txt' })).version, read.version);
  f.audit.failAfterAction = true;
  const uncertainRead = await f.call('read_file', { path: 'code.txt' });
  assert.equal(uncertainRead.structuredContent.error.code, 'AUDIT_UNAVAILABLE');
  assert.equal(uncertainRead.structuredContent.error.actionMayHaveCompleted, false);
  const uncertainWrite = await f.call('write_file', { path: 'created.txt', content: 'saved', expectedVersion: 'new' });
  assert.equal(uncertainWrite.structuredContent.error.actionMayHaveCompleted, true);
  assert.equal(await fs.readFile(path.join(f.root, 'created.txt'), 'utf8'), 'saved');
});

test('MCP feedback: waiting queries reuse one running job and metadata can omit all output', async t => {
  const f = await fixture(t);
  const job = await f.ok('run_command', { command: 'sleep 0.5; printf done', waitMs: 0 });
  assert.equal(job.completed, false);
  const result = await f.ok('get_command_output', { jobId: job.jobId, waitMs: 2000 });
  assert.equal(result.completed, true); assert.equal(result.output, 'done');
  const metadata = await f.ok('get_command_output', { jobId: job.jobId, tailChars: 0 });
  for (const key of ['output', 'outputHead', 'stdoutTail', 'stderrTail']) assert.equal(metadata[key], '');
  assert.equal((await f.ok('list_commands')).count, 1);
});

test('dual-agent P1: strict inputs reject misspelled previews and nested unknown keys without writing', async t => {
  for (const clientName of ['Arena-Max', 'ChatGPT']) await t.test(clientName, async t => {
    const f = await fixture(t, clientName);
    const before = await f.ok('read_file', { path: 'code.txt' });
    const patch = { path: 'code.txt', expectedVersion: before.version,
      hunks: [{ oldText: 'alpha\r\nalpha', newText: 'after\r\nalpha' }] };
    for (const args of [{ ...patch, dryrun: true }, { ...patch, hunks: [{ ...patch.hunks[0], unexpected: true }] },
      { ...patch, hunks: [{ oldText: patch.hunks[0].oldText, newtext: 'after' }], dryRun: true }, { ...patch, dryRun: 'true' }]) {
      const r = await f.call('apply_patch', args);
      assert.equal(r.isError, true);
      assert.equal(r.structuredContent.error.code, 'INVALID_ARGUMENT');
      assert.equal(r.structuredContent.error.actionMayHaveCompleted, false);
      assert.ok(r.structuredContent.error.details.issues[0].path.length);
      assert.equal((await f.ok('read_file', { path: 'code.txt' })).version, before.version);
      assert.equal(await fs.readFile(path.join(f.root, 'code.txt'), 'utf8'), before.content);
    }
    const invalidWrite = await f.call('write_file', { path: 'code.txt', expectedVersion: before.version, content: 'must not save', unexpected: true });
    assert.equal(invalidWrite.structuredContent.error.code, 'INVALID_ARGUMENT');
    assert.equal((await f.ok('read_file', { path: 'code.txt' })).version, before.version);
    const invalidCommand = await f.call('run_command', { command: 'touch must-not-run', waitMs: 1000, dryRun: true });
    assert.equal(invalidCommand.structuredContent.error.code, 'INVALID_ARGUMENT');
    assert.equal((await f.ok('list_commands')).count, 0);
    await assert.rejects(fs.stat(path.join(f.root, 'must-not-run')), { code: 'ENOENT' });
    const preview = await f.ok('apply_patch', { ...patch, dryRun: true });
    assert.equal(preview.dryRun, true);
    assert.equal((await f.ok('read_file', { path: 'code.txt' })).version, before.version);
    const changed = await f.ok('apply_patch', { ...patch, dryRun: false });
    assert.equal((await f.ok('read_file', { path: 'code.txt' })).version, changed.version);
    assert.notEqual(changed.version, before.version);
  });
});

test('dual-agent errors: schema failures have bounded, actionable details without echoing values', async t => {
  const f = await fixture(t);
  const discovered = (await f.request('tools/list', {})).tools;
  for (const tool of discovered) {
    assert.equal(tool.inputSchema.additionalProperties, false);
    const r = await f.call(tool.name, { unexpectedField: 'PRIVATE_ARGUMENT_VALUE' });
    assert.equal(r.isError, true, tool.name);
    assert.equal(r.structuredContent.error.code, 'INVALID_ARGUMENT', tool.name);
    assert.equal(r.structuredContent.error.actionMayHaveCompleted, false);
    assert.equal(JSON.stringify(r).includes('PRIVATE_ARGUMENT_VALUE'), false);
  }
  assert.equal(discovered.find(t => t.name === 'apply_patch').inputSchema.properties.hunks.items.additionalProperties, false);
  const invalid = await f.call('read_file', { path: 'code.txt', startLine: 0 });
  assert.deepEqual(invalid.structuredContent.error.details.issues[0].path, ['startLine']);
  assert.equal(invalid.structuredContent.error.retryable, false);
  assert.match(invalid.content[0].text, /^INVALID_ARGUMENT:/);
  const range = await f.call('read_file', { path: 'code.txt', startLine: 3, endLine: 2 });
  assert.equal(range.structuredContent.error.code, 'INVALID_READ_RANGE');
  assert.match(range.structuredContent.error.recovery, /endLine >= startLine/);
  const excess = Object.fromEntries(Array.from({ length: 50 }, (_, i) => ['unknown' + i, true]));
  const many = await f.call('connection_info', excess);
  assert.equal(many.structuredContent.error.details.issues.length, 12);
  assert.equal(many.structuredContent.error.details.issuesTruncated, true);
  const unknown = await f.call('unknown_test_tool');
  assert.equal(unknown.structuredContent.error.code, 'TOOL_NOT_FOUND');
  assert.equal(unknown.structuredContent.error.actionMayHaveCompleted, false);
});

test('dual-agent jobs: list reports retained truncation, not omitted short logs', async t => {
  const f = await fixture(t);
  const results = [];
  for (const command of ['true', "printf 'stderr-check\\n' >&2; exit 7",
    'node -e \'process.stdout.write("a".repeat(70000)); process.stderr.write("e".repeat(40000))\'']) {
    let result = await f.ok('run_command', { command, waitMs: 2000 });
    if (!result.completed) result = await f.ok('get_command_output', { jobId: result.jobId, waitMs: 5000 });
    assert.equal(result.completed, true);
    results.push(result);
  }
  const listed = await f.ok('list_commands');
  for (const full of results) {
    const row = listed.jobs.find(j => j.jobId === full.jobId);
    assert.equal(row.outputIncluded, false);
    assert.equal(row.truncationScope, 'retained-buffer');
    assert.equal(row.outputTruncated, full.outputBufferTruncated);
    assert.equal(row.stdoutTailTruncated, full.stdoutBufferTruncated);
    assert.equal(row.stderrTailTruncated, full.stderrBufferTruncated);
    assert.equal(row.output, undefined);
  }
  assert.equal(listed.jobs.find(j => j.jobId === results[1].jobId).outputTruncated, false);
  assert.equal(listed.jobs.find(j => j.jobId === results[2].jobId).outputTruncated, true);
  const limited = await f.ok('get_command_output', { jobId: results[1].jobId, tailChars: 1, headChars: 0 });
  assert.equal(limited.outputTruncated, true, 'old response-view semantics remain compatible');
  assert.equal(limited.outputBufferTruncated, false, 'retained short output is complete');
});

test('dual-agent cancellation: annotation and repeated calls agree on idempotence', async t => {
  const f = await fixture(t);
  const tool = (await f.request('tools/list', {})).tools.find(t => t.name === 'cancel_command');
  assert.equal(tool.annotations.idempotentHint, true);
  assert.equal(tool.annotations.readOnlyHint, false);
  const running = await f.ok('run_command', { command: 'sleep 60; printf SHOULD_NOT_RUN', waitMs: 0 });
  assert.equal(running.completed, false);
  assert.equal((await f.ok('cancel_command', { jobId: running.jobId })).cancelRequested, true);
  assert.equal((await f.ok('cancel_command', { jobId: running.jobId })).cancelRequested, false);
  const stopped = await f.ok('get_command_output', { jobId: running.jobId, waitMs: 5000 });
  assert.equal(stopped.completed, true); assert.equal(stopped.reason, 'cancelled');
  assert.doesNotMatch(stopped.output, /SHOULD_NOT_RUN/);
});

test('dual-agent task storage: explicit workspace scratch persists across commands without allocation', async t => {
  const f = await fixture(t);
  const info = await f.ok('workspace_info');
  assert.equal(info.commandsEnabled, true); assert.equal(info.hostShellAllowed, false);
  assert.deepEqual(info.ephemeralPaths, ['/tmp', '/dev/shm']);
  assert.equal(info.scratchPathAllocated, false);
  assert.equal(info.persistentScratchPath, '.localbridge-tasks');
  await assert.rejects(fs.stat(path.join(f.root, info.persistentScratchPath)), { code: 'ENOENT' });
  const relative = '.localbridge-tasks/' + crypto.randomUUID() + '/marker.txt';
  await f.ok('write_file', { path: relative, content: 'persisted', expectedVersion: 'new', createParents: true });
  for (let i = 0; i < 2; i++) {
    const result = await f.ok('run_command', { command: "cat '" + relative + "'", waitMs: 2000 });
    assert.equal(result.output, 'persisted');
  }
  assert.equal((await f.ok('read_file', { path: relative })).content, 'persisted');
});

test('dual-agent output contracts: malformed replies stay errors and preserve action uncertainty', async t => {
  const f = await fixture(t), files = require('../src/files.cjs');
  const originalWrite = files.writeFile, originalRead = files.readFile;
  t.after(() => { files.writeFile = originalWrite; files.readFile = originalRead; });
  files.writeFile = async (...args) => { await originalWrite(...args); return { invalidReply: true }; };
  const write = await f.call('write_file', { path: 'saved.txt', content: 'was saved', expectedVersion: 'new' });
  assert.equal(write.isError, true);
  assert.equal(write.structuredContent.error.code, 'OUTPUT_VALIDATION_FAILED');
  assert.equal(write.structuredContent.error.actionMayHaveCompleted, true);
  assert.equal(await fs.readFile(path.join(f.root, 'saved.txt'), 'utf8'), 'was saved');
  files.writeFile = originalWrite;
  files.readFile = async () => ({ invalidReply: true });
  const read = await f.call('read_file', { path: 'saved.txt' });
  assert.equal(read.structuredContent.error.code, 'OUTPUT_VALIDATION_FAILED');
  assert.equal(read.structuredContent.error.actionMayHaveCompleted, false);
});

test('dual-agent writers: FILE_BUSY gives bounded recovery and an old payload stays stale after the winner', async t => {
  const f = await fixture(t);
  const before = await f.ok('read_file', { path: 'code.txt' });
  const originalRename = fs.rename;
  let notify, release;
  const reached = new Promise(resolve => { notify = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  // Hold a real atomic write immediately before rename so the competing request
  // deterministically exercises the live writer lock rather than a timing race.
  fs.rename = async (from, to) => {
    if (to === path.join(f.root, 'code.txt')) { notify(); await gate; }
    return originalRename(from, to);
  };
  let first, timer;
  try {
    first = f.call('write_file', { path: 'code.txt', expectedVersion: before.version, content: 'winner\n' });
    await Promise.race([reached, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('writer did not reach rename')), 5000); })]);
    clearTimeout(timer);
    const busy = await f.call('write_file', { path: 'code.txt', expectedVersion: before.version, content: 'loser\n' });
    assert.equal(busy.structuredContent.error.code, 'FILE_BUSY');
    assert.equal(busy.structuredContent.error.retryable, true);
    assert.equal(busy.structuredContent.error.actionMayHaveCompleted, false);
    assert.match(busy.structuredContent.error.recovery, /100-500 ms/);
    assert.match(busy.structuredContent.error.recovery, /latest version/);
    release();
    assert.ok(!(await first).isError);
  } finally {
    clearTimeout(timer); release(); fs.rename = originalRename;
    if (first) await Promise.allSettled([first]);
  }
  const stale = await f.call('write_file', { path: 'code.txt', expectedVersion: before.version, content: 'loser\n' });
  assert.equal(stale.structuredContent.error.code, 'STALE_FILE');
  assert.equal((await f.ok('read_file', { path: 'code.txt' })).content, 'winner\n');
});
