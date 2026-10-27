'use strict';
// Isolated loopback acceptance. Creates only its own small fixture; never invokes lb/systemd/tunnels.
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { fork } = require('node:child_process');
const { createFixture } = require('./worker-check.cjs');
const { outputSchema } = require('../src/tool-schemas.cjs');
const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
async function mcpClient(port, token) {
  const url = 'http://127.0.0.1:' + port + '/mcp/' + token;
  let id = 0, sessionId;
  const request = async (method, params) => {
    const response = await fetch(url, { method: 'POST', headers: { ...headers, ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }), signal: AbortSignal.timeout(20000) });
    assert.equal(response.status, 200); sessionId ||= response.headers.get('mcp-session-id');
    const body = await response.json(); assert.ok(body.result); return body.result;
  };
  await request('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'local-worker-acceptance', version: '1' } });
  return { listTools: () => request('tools/list', {}), call: async (name, args = {}) => {
    const result = await request('tools/call', { name, arguments: args });
    if (!result.isError) assert.equal(outputSchema(name).safeParse(result.structuredContent).success, true, name + ' output contract');
    return result;
  } };
}
async function controller(env, info) {
  const worker = fork(path.resolve(__dirname, '../test/fixtures/worker-mcp-controller.cjs'),
    [env.configPath, env.socketPath, info.runtimeInstanceId, info.deadline], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  worker.stderr.resume();
  const exited = new Promise(resolve => worker.once('exit', (code, signal) => resolve({ code, signal })));
  const ready = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { worker.kill('SIGKILL'); reject(new Error('CONTROLLER_READY_TIMEOUT')); }, 6000);
    worker.once('error', error => { clearTimeout(timer); reject(error); });
    worker.once('exit', () => { clearTimeout(timer); reject(new Error('CONTROLLER_START_FAILED')); });
    worker.once('message', message => { clearTimeout(timer); if (message.ready) resolve(message); else reject(new Error('CONTROLLER_START_FAILED')); });
  });
  return { worker, port: ready.port, exited, finish: async action => {
    let timer;
    try {
      const message = new Promise(resolve => worker.once('message', resolve));
      worker.send({ action });
      const result = await Promise.race([message, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('CONTROLLER_CLOSE_TIMEOUT')), 9000); })]);
      assert.equal(result.finished, true); assert.equal((await exited).code, 0); return result.result;
    } finally { clearTimeout(timer); }
  }, close: async () => {
    if (worker.exitCode !== null || worker.signalCode !== null) return;
    worker.kill('SIGTERM');
    const timer = setTimeout(() => worker.kill('SIGKILL'), 9000);
    try { await exited; } finally { clearTimeout(timer); }
  } };
}
async function checkWorkerMcp() {
  const env = await createFixture({ deadlineMs: 45000 }); const controllers = [];
  try {
    const info = await env.client.call('info');
    const first = await controller(env, info); controllers.push(first);
    const a = await mcpClient(first.port, env.workspace.token);
    const tools = await a.listTools();
    for (const name of ['run_command', 'get_command_output', 'list_commands', 'cancel_command']) assert.ok(tools.tools.some(tool => tool.name === name));
    const before = (await a.call('connection_info')).structuredContent;
    assert.equal(before.commandPersistence, 'worker-prototype');
    const workspace = (await a.call('workspace_info')).structuredContent;
    assert.equal(workspace.root, env.root); assert.equal(workspace.commandMode, 'sandbox'); assert.equal(workspace.hostShellAllowed, false);
    // A deterministic gate: the command cannot finish before controller B explicitly releases it.
    await a.call('write_file', { path: 'task.sh', expectedVersion: 'new', content: 'printf x >> counter\nwhile [ ! -f release ]; do sleep 0.05; done\nprintf WORKER_MCP_RESUMED\nexit 3\n' });
    const job = (await a.call('run_command', { command: 'bash task.sh', timeoutSeconds: 10 })).structuredContent;
    assert.equal(job.completed, false);
    const handoff = await first.finish('handoff'); assert.equal(handoff.detached, true);
    const pending = (await env.client.call('list')).jobs.find(item => item.jobId === job.jobId);
    assert.equal(pending.completed, false, 'the original job must still be running after controller A exits');
    const second = await controller(env, info); controllers.push(second);
    const b = await mcpClient(second.port, env.workspace.token);
    const after = (await b.call('connection_info')).structuredContent;
    assert.notEqual(after.runtimeInstanceId, before.runtimeInstanceId);
    assert.equal(after.commandBackend.workerRuntimeInstanceId, before.commandBackend.workerRuntimeInstanceId);
    const resumed = (await b.call('list_commands')).structuredContent.jobs[0];
    assert.equal(resumed.jobId, job.jobId); assert.equal(resumed.completed, false);
    await b.call('write_file', { path: 'release', expectedVersion: 'new', content: 'released by controller B\n' });
    const final = (await b.call('get_command_output', { jobId: job.jobId, waitMs: 4000, logOffset: 0 })).structuredContent;
    assert.equal(final.exitCode, 3); assert.equal(final.success, false); assert.equal(final.completed, true);
    assert.equal(final.historyRecovered, false); assert.equal(final.sourceRuntimeInstanceId, info.runtimeInstanceId);
    assert.match(final.archivedLog.content, /WORKER_MCP_RESUMED/); assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), 'x');
    const file = (await b.call('read_file', { path: 'task.sh' })).structuredContent;
    await b.call('apply_patch', { path: 'task.sh', expectedVersion: file.version, hunks: [{ oldText: 'exit 3', newText: 'exit 0' }] });
    const fixed = (await b.call('run_command', { command: 'bash task.sh', waitMs: 4000, timeoutSeconds: 10 })).structuredContent;
    assert.equal(fixed.success, true); assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), 'xx');
    await b.call('write_file', { path: 'PROJECT_PLAN.md', expectedVersion: 'new', content: 'Verified original ' + job.jobId + ' exit3; fixed ' + fixed.jobId + ' exit0. No replay during handoff.\n' });
    const stopped = await second.finish('stop'); assert.equal(stopped.verified, true); assert.equal((await env.exited).code, 0);
    return { passed: true, transport: 'loopback-streamable-http+private-unix', distinctControllerProcesses: true,
      explicitMaintenanceHandoff: true, sameWorkerAndJob: true, pendingAfterControllerExit: true, pendingInNewController: true,
      commandExecutedOnceDuringRecovery: true,
      incrementalFileEditAndRevalidation: true, stopReceiptAndProcessExitVerified: true, publicTest: false, systemServiceChanged: false };
  } finally { for (const item of controllers) await item.close(); await env.close(); }
}
if (require.main === module) checkWorkerMcp().then(result => console.log(JSON.stringify(result))).catch(() => {
  console.error('WORKER_MCP_CHECK_FAILED: isolated local acceptance; no live service changed'); process.exitCode = 1;
});
module.exports = { checkWorkerMcp, mcpClient, controller };
