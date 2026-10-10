'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Jobs, LIMITS } = require('../src/jobs.cjs');

async function tempWorkspace() {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-jobs-'));
  const root = path.join(base, 'ws');
  await fs.mkdir(path.join(root, 'sub'), { recursive: true, mode: 0o700 });
  return { base, ws: { id: 'ws1', root: await fs.realpath(root), enabled: true, write: false, shell: true } };
}
async function waitDone(jobs, owner, id, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    const s = jobs.output(owner, id);
    if (s.status === 'exited' || s.status === 'killed') return s;
    if (Date.now() > end) throw new Error('timeout waiting for job');
    await new Promise(r => setTimeout(r, 50));
  }
}
function alive(pid) { try { process.kill(pid, 0); return true; } catch { return false; } }
function groupAlive(pgid) { try { process.kill(-pgid, 0); return true; } catch { return false; } }

test('runs bash in workspace root, captures UTF-8 output and exit code', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'A', 'pwd; echo 中文输出; echo err >&2; exit 3');
  assert.equal(r.status, 'running'); assert.equal(r.cwd, '.');
  const s = await waitDone(jobs, 'A', r.jobId);
  assert.equal(s.status, 'exited'); assert.equal(s.exitCode, 3);
  assert.match(s.output, new RegExp(ws.root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(s.output, /中文输出/); assert.match(s.output, /err/);
});

test('cwd must stay inside the workspace', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'A', 'pwd', { cwd: 'sub' });
  assert.equal(r.cwd, 'sub');
  assert.match((await waitDone(jobs, 'A', r.jobId)).output, /\/ws\/sub/);
  await assert.rejects(jobs.run(ws, 'A', 'pwd', { cwd: '../' }));
  await assert.rejects(jobs.run(ws, 'A', 'pwd', { cwd: '/etc' }));
});

test('shell permission, argument validation and ownership', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  await assert.rejects(jobs.run({ ...ws, shell: false }, 'A', 'true'), /PERMISSION_DENIED/);
  await assert.rejects(jobs.run({ ...ws, enabled: false }, 'A', 'true'), /PERMISSION_DENIED/);
  await assert.rejects(jobs.run(ws, 'A', '   '), /INVALID_COMMAND/);
  await assert.rejects(jobs.run(ws, 'A', 'a\0b'), /INVALID_COMMAND/);
  await assert.rejects(jobs.run(ws, 'A', 'true', { timeoutSeconds: LIMITS.maxTimeoutSeconds + 1 }), /INVALID_TIMEOUT/);
  const r = await jobs.run(ws, 'A', 'echo mine');
  assert.throws(() => jobs.output('B', r.jobId), /JOB_NOT_FOUND/);
  assert.throws(() => jobs.cancel('B', r.jobId), /JOB_NOT_FOUND/);
  await waitDone(jobs, 'A', r.jobId);
});

test('environment is scrubbed (no agent sockets, desktop, or LocalBridge variables)', async () => {
  const { ws } = await tempWorkspace();
  const saved = { ...process.env };
  Object.assign(process.env, { SSH_AUTH_SOCK: '/tmp/agent.sock', DISPLAY: ':0', DBUS_SESSION_BUS_ADDRESS: 'unix:x', LOCALBRIDGE_PUBLIC_ACK: 'secret-ack', AWS_SECRET_ACCESS_KEY: 'k' });
  try {
    const jobs = new Jobs();
    const r = await jobs.run(ws, 'A', 'env');
    const out = (await waitDone(jobs, 'A', r.jobId)).output;
    for (const bad of ['SSH_AUTH_SOCK', 'DISPLAY=', 'DBUS_SESSION', 'LOCALBRIDGE_PUBLIC_ACK', 'AWS_SECRET']) assert.ok(!out.includes(bad), bad);
    assert.match(out, /LOCALBRIDGE_JOB=1/); assert.match(out, /TERM=dumb/);
  } finally { for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k]; Object.assign(process.env, saved); }
});

test('timeout kills the whole process group, including background children', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'A', 'sleep 100 & sleep 100 & echo started; wait', { timeoutSeconds: 1 });
  const job = jobs.jobs.get(r.jobId);
  const s = await waitDone(jobs, 'A', r.jobId, 10000);
  assert.equal(s.status, 'killed'); assert.equal(s.reason, 'timeout'); assert.match(s.output, /started/);
  await new Promise(res => setTimeout(res, 200));
  assert.equal(groupAlive(job.pid), false);
});

test('cancel stops a running command; background leftovers are cleaned after normal exit', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'A', 'sleep 100');
  await new Promise(res => setTimeout(res, 200));
  const c = jobs.cancel('A', r.jobId);
  assert.equal(c.cancelRequested, true);
  const s = await waitDone(jobs, 'A', r.jobId);
  assert.equal(s.status, 'killed'); assert.equal(s.reason, 'cancelled');
  assert.equal(jobs.cancel('A', r.jobId).cancelRequested, false);
  // A background child that closed its pipes must not survive the job.
  const r2 = await jobs.run(ws, 'A', 'sleep 100 >/dev/null 2>&1 & echo $! > bgpid; echo done');
  const s2 = await waitDone(jobs, 'A', r2.jobId);
  assert.equal(s2.exitCode, 0);
  const bg = Number(await fs.readFile(path.join(ws.root, 'bgpid'), 'utf8'));
  await new Promise(res => setTimeout(res, 200));
  // Inside the sandbox $! is a PID-namespace id, not a host PID: check the host process group instead.
  assert.equal(groupAlive(jobs.jobs.get(r2.jobId).pid), false);
});

test('concurrency limit, output tail truncation and killOwner', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const ids = [];
  for (let i = 0; i < LIMITS.maxRunning; i++) ids.push((await jobs.run(ws, 'A', 'sleep 30')).jobId);
  await assert.rejects(jobs.run(ws, 'B', 'true'), /BUSY/);
  assert.equal(jobs.killOwner('A'), LIMITS.maxRunning);
  assert.ok(await jobs.waitIdle());
  for (const id of ids) assert.equal(jobs.output('A', id).reason, 'session_closed');
  const r = await jobs.run(ws, 'A', "head -c 100000 /dev/zero | tr '\\0' x; echo END");
  const s = await waitDone(jobs, 'A', r.jobId);
  assert.equal(s.outputTruncated, true); assert.equal(s.output.length, LIMITS.maxOutputChars); assert.ok(s.totalOutputChars >= 100001);
  assert.match(s.output, /END\n$/);
  assert.equal(jobs.output('A', r.jobId, { tailChars: 10 }).output.length, 10);
});

test('escaped process holding the output pipe does not keep the job running', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'A', 'setsid sleep 30 & echo $! > escpid; echo hi');
  const t0 = Date.now();
  const s = await waitDone(jobs, 'A', r.jobId);
  // Inside the sandbox the PID namespace ends with the command, so escaped children die with it.
  // $! is a namespace id here, so no host kill is attempted.
  assert.equal(s.status, 'exited'); assert.equal(s.exitCode, 0);
  assert.match(s.output, /^hi\n/);
  assert.ok(Date.now() - t0 < LIMITS.pipeGraceMs + 2000);
  assert.equal(jobs.running().length, 0);
});
