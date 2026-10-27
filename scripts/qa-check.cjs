'use strict';
// Owner-only, bounded loopback acceptance. Never enables a share or starts a tunnel.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { loadConfig } = require('../src/config.cjs');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

async function checkQa(id, configPath) {
  const workspace = (await loadConfig(configPath)).find(w => w.id === id);
  if (!workspace || workspace.enabled || workspace.shell || !workspace.write || !workspace.commands || workspace.desktop)
    throw new Error('QA_CHECK_REFUSED: select a disabled coding-only sandbox QA workspace with local write/command permission');
  const markerPath = path.join(workspace.root, 'QA_OWNER.json'), st = await fs.lstat(markerPath);
  if (!st.isFile() || st.isSymbolicLink() || st.size > 4096) throw new Error('QA_CHECK_REFUSED: regular ownership marker required');
  const marker = JSON.parse(await fs.readFile(markerPath, 'utf8'));
  if (marker.kind !== 'localbridge-qa' || marker.workspaceId !== id) throw new Error('QA_CHECK_REFUSED: ownership mismatch');
  let state, root, bridge, http, client, transport;
  try {
    root = await fs.mkdtemp(path.join(workspace.root, '.qa-check-'));
    state = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-qa-state-'));
    const config = path.join(state, 'config.json'), token = crypto.randomBytes(32).toString('hex');
    await fs.writeFile(config, JSON.stringify({ version: 2, workspaces: [{ id: 'qa-check', name: 'isolated-check', root,
      token, enabled: true, write: true, commands: true, shell: false }] }), { mode: 0o600 });
    bridge = createApp({ configPath: config, audit: new AuditLog(path.join(state, 'audit.jsonl')), archiveDirectory: path.join(state, 'jobs') });
    http = await new Promise(resolve => { const s = bridge.app.listen(0, '127.0.0.1', () => resolve(s)); });
    const url = 'http://127.0.0.1:' + http.address().port + '/mcp/' + token;
    const toolCalls = [];
    const connect = async name => {
      transport = new StreamableHTTPClientTransport(new URL(url));
      client = new Client({ name, version: '1' });
      await client.connect(transport, { timeout: 15000 });
      await client.listTools(); // Validate every structured result against the advertised schema.
    };
    const disconnect = async () => {
      if (transport) await transport.terminateSession().catch(() => {});
      if (client) await client.close().catch(() => {});
    };
    const request = async (method, params) => {
      assert.equal(method, 'tools/call'); toolCalls.push(params.name);
      return client.callTool(params, undefined, { timeout: 15000 });
    };
    await connect('ChatGPT-workflow-check');
    const call = async (name, args = {}) => {
      const result = await request('tools/call', { name, arguments: args });
      assert.ok(!result.isError, result.structuredContent?.error?.code || 'QA_TOOL_ERROR'); return result.structuredContent;
    };
    const run = async command => {
      let job = await call('run_command', { command, timeoutSeconds: 10, waitMs: 2000 });
      const deadline = Date.now() + 15000;
      while (!job.completed && Date.now() < deadline) job = await call('get_command_output', { jobId: job.jobId, waitMs: 1000 });
      assert.equal(job.completed, true);
      assert.equal(job.sandboxed, true); assert.equal(job.executionMode, 'sandbox');
      return job;
    };
    const info = await call('connection_info');
    const checkContext = async () => {
      const connection = await call('connection_info'), current = await call('workspace_info');
      assert.equal(connection.runtimeInstanceId, info.runtimeInstanceId);
      assert.equal(connection.buildInfo.sourceId, info.buildInfo.sourceId);
      for (const context of [connection, current]) {
        assert.equal(context.commandsEnabled, true); assert.equal(context.hostShellAllowed, false);
        assert.equal(context.commandMode, 'sandbox');
      }
      assert.equal(current.id, 'qa-check'); assert.equal(current.root, root);
      assert.equal(current.write, true); assert.equal(current.shell, false); assert.equal(current.desktop, false);
      assert.equal(current.commandSandbox.available, true); assert.equal(current.commandSandbox.active, true);
      return current;
    };
    await checkContext(); // Refuse an unexpected identity or execution mode before the first write.
    const original = '\ufefffirst\r\ninside\ufeffmarker\r\n';
    const file = await call('write_file', { path: 'bom.txt', content: original, expectedVersion: 'new' });
    assert.equal((await call('read_file', { path: 'bom.txt' })).content, original);
    assert.deepEqual((await call('search_files', { pattern: '\ufeff', include: ['bom.txt'] })).matches.map(m => m.line), [1, 2]);
    assert.equal((await call('search_files', { pattern: '^first$', include: ['bom.txt'], isRegex: true })).matches.length, 0);
    const args = { path: 'bom.txt', expectedVersion: file.version, hunks: [{ oldText: 'first', newText: 'FIRST' }] };
    const preview = await call('apply_patch', { ...args, dryRun: true });
    assert.equal((await call('read_file', { path: 'bom.txt' })).version, file.version);
    const changed = await call('apply_patch', args); assert.equal(changed.version, preview.proposedVersion);
    assert.deepEqual(await fs.readFile(path.join(root, 'bom.txt')), Buffer.from(original.replace('first', 'FIRST')));
    const stale = await request('tools/call', { name: 'apply_patch', arguments: args });
    assert.equal(stale.structuredContent.error.code, 'STALE_FILE');
    const code = await call('write_file', { path: 'calc.py', content: 'def add(a,b): return a-b\n', expectedVersion: 'new' });
    await call('write_file', { path: 'test_calc.py', expectedVersion: 'new', content: 'import unittest\nimport calc\nclass CalcTest(unittest.TestCase):\n    def test_add(self): self.assertEqual(calc.add(2,3),5)\n    def test_zero(self): self.assertEqual(calc.add(0,0),0)\n' });
    const planFile = await call('write_file', { path: 'PROJECT_PLAN.md', expectedVersion: 'new', content: '# Task\nPending: fix addition and verify tests.\n' });
    const git = 'GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 git -c core.hooksPath=/dev/null -c commit.gpgsign=false';
    assert.equal((await run(git + ' init -q && ' + git + ' add . && ' + git + ' -c user.name=QA -c user.email=qa@example.invalid commit -qm baseline')).exitCode, 0);
    const check = 'python3 -B -m unittest -v test_calc';
    const failed = await run(check); assert.equal(failed.exitCode, 1);
    assert.match(failed.stderrTail, /FAILED \(failures=1\)/);
    await disconnect(); await connect('ChatGPT-workflow-resume');
    await checkContext();
    assert.ok((await call('list_commands')).jobs.some(j => j.jobId === failed.jobId));
    const archived = await call('get_command_output', { jobId: failed.jobId, tailChars: 0, logOffset: 0 });
    assert.equal(archived.archiveState, 'complete'); assert.match(archived.archivedLog.content, /AssertionError/);
    assert.equal((await call('search_files', { pattern: 'a-b', include: ['calc.py'] })).matches.length, 1);
    const currentCode = await call('read_file', { path: 'calc.py' }); assert.equal(currentCode.version, code.version);
    const fix = { path: 'calc.py', expectedVersion: currentCode.version, hunks: [{ oldText: 'a-b', newText: 'a+b' }] };
    await call('apply_patch', { ...fix, dryRun: true });
    assert.equal((await call('read_file', { path: 'calc.py' })).version, currentCode.version);
    await call('apply_patch', fix);
    const passed = await run(check); assert.equal(passed.exitCode, 0); assert.match(passed.stderrTail, /Ran 2 tests[\s\S]*OK/);
    assert.equal((await call('git_status')).clean, false);
    assert.match((await call('git_diff', { file: 'calc.py' })).diff, /a\+b/);
    await call('write_file', { path: 'PROJECT_PLAN.md', expectedVersion: planFile.version,
      content: '# Task\nCompleted: addition fixed; 2/2 tests pass.\nVerification job: ' + passed.jobId + '\n' });
    for (const name of ['literal*.txt', 'literalX.txt']) await call('write_file', { path: name, content: 'base\n', expectedVersion: 'new' });
    assert.equal((await run(git + ' init -q && ' + git + ' add . && ' + git + ' -c user.name=QA -c user.email=qa@example.invalid commit -qm baseline')).exitCode, 0);
    const neighbor = await call('read_file', { path: 'literalX.txt' });
    await call('write_file', { path: 'literalX.txt', content: 'neighbor\n', expectedVersion: neighbor.version });
    assert.equal((await call('git_diff', { file: 'literal*.txt' })).diffEmpty, true);
    assert.equal((await run('printf private > /tmp/lb-qa-private')).exitCode, 0);
    assert.equal((await run('test ! -e /tmp/lb-qa-private && test -f calc.py')).exitCode, 0);
    // Small deterministic UTF-8 fixture: running-job reconnect and byte-page recovery.
    // It writes its marker once; polling must never replay this command.
    const logText = '归档😀\n'.repeat(40);
    await call('write_file', { path: 'archive_probe.py', expectedVersion: 'new', content:
      "from pathlib import Path\nimport time\np=Path('probe-count.txt')\np.write_text(p.read_text()+'x' if p.exists() else 'x')\ntime.sleep(1)\nprint('归档😀\\n'*40, end='')\n" });
    let pending = await call('run_command', { command: 'python3 -B archive_probe.py', timeoutSeconds: 10, waitMs: 0 });
    assert.equal(pending.completed, false); assert.equal(pending.success, false);
    assert.equal(pending.exitCode, null); assert.equal(pending.historyRecovered, false);
    assert.equal(pending.sourceRuntimeInstanceId, info.runtimeInstanceId);
    const pendingId = pending.jobId;
    await disconnect(); await connect('ChatGPT-running-job-resume');
    await checkContext();
    assert.ok((await call('list_commands')).jobs.some(job => job.jobId === pendingId));
    const pollDeadline = Date.now() + 15000;
    while (!pending.completed && Date.now() < pollDeadline) {
      pending = await call('get_command_output', { jobId: pendingId, waitMs: 1000 });
      assert.equal(pending.jobId, pendingId);
    }
    assert.equal(pending.completed, true); assert.equal(pending.exitCode, 0);
    assert.equal(pending.sandboxed, true); assert.equal(pending.executionMode, 'sandbox');
    assert.equal(pending.success, true); assert.equal(pending.historyRecovered, false);
    assert.equal(pending.sourceRuntimeInstanceId, info.runtimeInstanceId);
    let logOffset = 0, joined = '', pageCount = 0, page;
    do {
      const result = await call('get_command_output', { jobId: pendingId, tailChars: 0, logOffset, logBytes: 127 });
      page = result.archivedLog; pageCount++;
      assert.equal(page.offset, logOffset); assert.equal(page.truncated, false);
      assert.equal(page.completedResultAvailable, true);
      assert.equal(page.nextOffset - logOffset, Buffer.byteLength(page.content));
      assert.ok(page.nextOffset > logOffset);
      joined += page.content; logOffset = page.nextOffset;
      assert.ok(pageCount <= 8, 'bounded paging must terminate');
    } while (page.hasMore);
    assert.ok(pageCount > 1); assert.equal(joined, logText);
    assert.equal(logOffset, Buffer.byteLength(logText));
    assert.equal(page.storedBytes, logOffset);
    assert.equal((await call('read_file', { path: 'probe-count.txt' })).content, 'x');
    assert.ok(!(await fs.readdir(root)).includes('__pycache__'));
    return { passed: true, transport: 'isolated-loopback', client: 'official-mcp-sdk', workspaceId: id, agentExperienceVersion: info.agentExperienceVersion,
      runtimeInstanceId: info.runtimeInstanceId, sourceId: info.buildInfo.sourceId,
      executionMode: 'sandbox', processRestartTested: false, publicMcpTested: false,
      toolCallCount: toolCalls.length, toolSequence: toolCalls,
      verified: ['identity-permission-baseline', 'sandbox-execution', 'file-bom-search-patch', 'stale-version-rejection', 'code-fail-fix-pass', 'literal-git', 'private-tmp', 'private-result-archive', 'session-resume', 'code-git-diff', 'project-plan', 'running-job-session-resume', 'utf8-multipage-archive', 'no-command-replay', 'no-python-cache'], publicWorkspaceEnabled: false };
  } finally {
    if (transport) await transport.terminateSession().catch(() => {});
    if (client) await client.close().catch(() => {});
    if (bridge) await bridge.close();
    if (http) { http.closeAllConnections(); await new Promise(resolve => http.close(resolve)); }
    // Only these fresh directories belong to this invocation; never remove the QA root.
    if (root) await fs.rm(root, { recursive: true, force: true });
    if (state) await fs.rm(state, { recursive: true, force: true });
  }
}
if (require.main === module) checkQa(process.argv[2], process.env.LOCALBRIDGE_CONFIG_PATH)
  .then(result => console.log(JSON.stringify(result)))
  .catch(() => { console.error('QA_CHECK_FAILED: isolated acceptance failed; live workspace permissions were not changed'); process.exitCode = 1; });
module.exports = { checkQa };
