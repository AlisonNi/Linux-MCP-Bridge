'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const serverFile = path.resolve(__dirname, '../src/server.cjs');

test('R6-OBS-01: separate service processes recover confirmed results, incomplete logs and expiry without replay', async t => {
  const base = await mkTempDir('.lb-process-history-');
  const root = path.join(base, 'project'), state = path.join(base, 'state');
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(state, { mode: 0o700 });
  const configPath = path.join(state, 'config.json'), token = crypto.randomBytes(32).toString('hex');
  await fs.writeFile(configPath, JSON.stringify({ version: 2, workspaces: [{ id: 'process-history', name: 'test-only', root, token,
    enabled: true, write: true, commands: true, shell: false }] }), { mode: 0o600 });
  const instances = [];
  const waitExit = async instance => {
    let timer;
    try { return await Promise.race([instance.exited, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('TEST_PROCESS_EXIT_TIMEOUT')), 7000); })]); }
    finally { clearTimeout(timer); }
  };
  const stop = async (instance, signal = 'SIGTERM') => {
    if (instance.client) await instance.client.close().catch(() => {});
    if (instance.child.exitCode === null && instance.child.signalCode === null) instance.child.kill(signal);
    return waitExit(instance);
  };
  t.after(async () => {
    for (const instance of instances) {
      try { await stop(instance); } catch { instance.child.kill('SIGKILL'); await instance.exited; }
    }
    await fs.rm(base, { recursive: true, force: true });
  });
  const start = async () => {
    const child = spawn(process.execPath, [serverFile], { stdio: ['ignore', 'pipe', 'pipe'], env: {
      PATH: process.env.PATH, HOME: os.homedir(), LANG: 'C.UTF-8', LOCALBRIDGE_CONFIG_PATH: configPath,
      LOCALBRIDGE_AUDIT_PATH: path.join(state, 'audit.jsonl'), LOCALBRIDGE_PORT: '0'
    } });
    const instance = { child, exited: new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal }))) };
    instances.push(instance); child.stderr.resume();
    const port = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('TEST_PROCESS_START_TIMEOUT')), 7000); let output = '';
      child.once('exit', () => { clearTimeout(timer); reject(new Error('TEST_PROCESS_START_FAILED')); });
      child.stdout.on('data', chunk => { output += chunk.toString('utf8'); const match = output.match(/127\.0\.0\.1:(\d+)/);
        if (match) { clearTimeout(timer); resolve(Number(match[1])); } });
    });
    instance.client = new Client({ name: 'process-recovery-check', version: '1' });
    await instance.client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + port + '/mcp/' + token)));
    await instance.client.listTools();
    instance.call = async (name, args = {}) => instance.client.callTool({ name, arguments: args });
    instance.ok = async (name, args) => { const result = await instance.call(name, args); assert.ok(!result.isError, result.content[0]?.text); return result.structuredContent; };
    return instance;
  };
  const first = await start(), info = await first.ok('connection_info');
  const completed = await first.ok('run_command', { command: 'printf x >> complete-counter; printf 已完成', waitMs: 2000, timeoutSeconds: 5 });
  assert.equal(completed.success, true); assert.equal(completed.archiveState, 'complete');
  assert.equal((await stop(first)).code, 0);
  const second = await start(), secondInfo = await second.ok('connection_info');
  assert.notEqual(second.child.pid, first.child.pid); assert.notEqual(secondInfo.runtimeInstanceId, info.runtimeInstanceId);
  const recovered = await second.ok('get_command_output', { jobId: completed.jobId, tailChars: 0, logOffset: 0, logBytes: 4 });
  assert.equal(recovered.historyRecovered, true); assert.equal(recovered.sourceRuntimeInstanceId, info.runtimeInstanceId);
  assert.equal(recovered.archivedLog.content, '已'); assert.equal(recovered.archivedLog.nextOffset, 3);
  assert.equal((await second.ok('read_file', { path: 'complete-counter' })).content, 'x');
  const incomplete = await second.ok('run_command', { command: 'printf x >> uncertain-counter; printf PARTIAL_RESULT; sleep 5', waitMs: 200, timeoutSeconds: 10 });
  assert.equal(incomplete.completed, false); assert.match(incomplete.output, /PARTIAL_RESULT/);
  // Only direct children of this test-owned temporary service; clean their process groups after the injected crash.
  const childPids = (await fs.readFile('/proc/' + second.child.pid + '/task/' + second.child.pid + '/children', 'utf8')).trim().split(/\s+/).filter(Boolean);
  const identities = [];
  for (const pid of childPids) {
    const stat = await fs.readFile('/proc/' + pid + '/stat', 'utf8').catch(() => '');
    if (stat) identities.push({ pid: Number(pid), start: stat.slice(stat.lastIndexOf(')') + 2).split(/\s+/)[19] });
  }
  assert.equal((await stop(second, 'SIGKILL')).signal, 'SIGKILL');
  for (const identity of identities) {
    const stat = await fs.readFile('/proc/' + identity.pid + '/stat', 'utf8').catch(() => '');
    if (stat && stat.slice(stat.lastIndexOf(')') + 2).split(/\s+/)[19] === identity.start) {
      try { process.kill(-identity.pid, 'SIGKILL'); } catch {}
    }
  }
  // Fault injection in this private fixture, not a 24-hour wait or a production archive edit.
  const completeMetadata = path.join(state, 'jobs', completed.jobId + '.json');
  const record = JSON.parse(await fs.readFile(completeMetadata, 'utf8')); record.createdAt = Date.now() - 25 * 3600000;
  await fs.writeFile(completeMetadata, JSON.stringify(record), { mode: 0o600 });
  await fs.writeFile(path.join(state, 'jobs', 'corrupt.json'), '{', { mode: 0o600 });
  await fs.writeFile(path.join(state, 'jobs', 'corrupt.log'), 'partial', { mode: 0o600 });
  const third = await start();
  const list = await third.ok('list_commands'); assert.ok(list.incompleteArchivedJobIds.includes(incomplete.jobId));
  assert.equal((await third.call('get_command_output', { jobId: completed.jobId })).structuredContent.error.code, 'JOB_NOT_FOUND');
  const unknown = await third.call('get_command_output', { jobId: incomplete.jobId, logOffset: 0 });
  assert.equal(unknown.isError, true); assert.equal(unknown.structuredContent.error.code, 'JOB_INTERRUPTED');
  assert.equal(unknown.structuredContent.error.details.archivedLog.content, 'PARTIAL_RESULT');
  assert.equal((await third.ok('read_file', { path: 'uncertain-counter' })).content, 'x');
  assert.equal((await third.ok('read_file', { path: 'complete-counter' })).content, 'x');
});
