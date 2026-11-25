'use strict';
// Local prototype acceptance only; no live configuration, endpoint or system service.
const fs = require('node:fs/promises');
const path = require('node:path');
const { ensureTempRoot, mkTempDir } = require('./lb-temp-root.cjs');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { WorkerClient, MARKER } = require('../src/worker-prototype.cjs');
const execute = promisify(execFile);
const workerModule = path.resolve(__dirname, '../src/worker-prototype.cjs');
async function createFixture({ deadlineMs = 30000, parent = null } = {}) {
  if (parent !== null && path.resolve(parent) !== await ensureTempRoot()) throw new Error('WORKER_FIXTURE_PARENT_OVERRIDE_REFUSED');
  const base = await mkTempDir('.lb-worker-check-');
  const root = path.join(base, 'project'), state = path.join(base, 'state');
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(state, { mode: 0o700 });
  const configPath = path.join(state, 'prototype.json'), socketPath = path.join(state, 'worker.sock');
  const workspace = { id: 'prototype-w1', name: 'local-only', root, token: crypto.randomBytes(32).toString('hex'),
    enabled: true, write: true, commands: true, shell: false, desktop: false };
  const deadline = new Date(Date.now() + deadlineMs).toISOString();
  const save = async changes => {
    const next = configPath + '.tmp'; await fs.writeFile(next, JSON.stringify({ prototype: { mode: MARKER, deadline }, version: 2,
      workspaces: [{ ...workspace, ...changes }] }), { mode: 0o600 }); await fs.rename(next, configPath);
  };
  await save({});
  const worker = spawn(process.execPath, [workerModule, configPath], { stdio: ['ignore', 'pipe', 'pipe'] });
  const exited = new Promise(resolve => worker.once('exit', (code, signal) => resolve({ code, signal })));
  const close = async () => {
    if (worker.exitCode === null && worker.signalCode === null) {
      worker.kill('SIGTERM');
      let timer;
      await Promise.race([exited, new Promise(resolve => { timer = setTimeout(() => { worker.kill('SIGKILL'); resolve(); }, 5000); })]);
      clearTimeout(timer); await exited;
    }
    await fs.rm(base, { recursive: true, force: true });
  };
  try {
    await new Promise((resolve, reject) => {
      let output = '';
      const timer = setTimeout(() => reject(new Error('WORKER_READY_TIMEOUT')), 5000);
      worker.once('exit', () => { clearTimeout(timer); reject(new Error('WORKER_START_FAILED')); });
      worker.stdout.on('data', chunk => {
        output += chunk.toString('utf8');
        if (output.includes('\n')) { clearTimeout(timer); try { assert.equal(JSON.parse(output.trim()).ready, true); resolve(); } catch { reject(new Error('WORKER_READY_INVALID')); } }
      });
      worker.stderr.resume();
    });
    return { base, root, state, configPath, socketPath, workspace, save, worker, exited, close,
      client: new WorkerClient(socketPath, workspace.token) };
  } catch (e) { await close(); throw e; }
}
async function checkWorker() {
  const env = await createFixture();
  try {
    const before = await env.client.call('info');
    // This controller is a distinct process. Its exit must not kill the worker's job.
    const controller = `const fs=require('node:fs');const {WorkerClient}=require(${JSON.stringify(workerModule)});const config=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));new WorkerClient(process.argv[2],config.workspaces[0].token).call('run',{command:'printf x >> counter; sleep 0.8; printf complete > result; echo WORKER_RESUMED',timeoutSeconds:5}).then(r=>console.log(JSON.stringify({jobId:r.jobId,completed:r.completed}))).catch(()=>{process.exitCode=1;});`;
    const { stdout } = await execute(process.execPath, ['-e', controller, env.configPath, env.socketPath], { timeout: 10000 });
    const first = JSON.parse(stdout); assert.equal(first.completed, false);
    const newController = new WorkerClient(env.socketPath, env.workspace.token);
    assert.equal((await newController.call('info')).runtimeInstanceId, before.runtimeInstanceId);
    assert.equal((await newController.call('list')).count, 1);
    const result = await newController.call('output', { jobId: first.jobId, waitMs: 2000, logOffset: 0 });
    assert.equal(result.success, true); assert.match(result.archivedLog.content, /WORKER_RESUMED/);
    assert.equal(await fs.readFile(path.join(env.root, 'counter'), 'utf8'), 'x');
    assert.equal(await fs.readFile(path.join(env.root, 'result'), 'utf8'), 'complete');
    await newController.call('stop', { reason: 'stop' });
    assert.equal((await env.exited).code, 0);
    return { passed: true, transport: 'private-unix-socket', controllerProcessExited: true,
      sameWorkerRuntime: true, commandExecutedOnce: true, archivedResult: true, systemServiceChanged: false, liveMcpChanged: false };
  } finally { await env.close(); }
}
if (require.main === module) checkWorker().then(result => console.log(JSON.stringify(result))).catch(() => {
  console.error('WORKER_CHECK_FAILED: local prototype acceptance failed; live services were not changed'); process.exitCode = 1;
});
module.exports = { createFixture, checkWorker };
