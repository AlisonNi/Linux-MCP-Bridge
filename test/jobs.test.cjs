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
  const r = await jobs.run(ws, 'pwd; echo 中文输出; echo err >&2; exit 3');
  assert.equal(r.status, 'running'); assert.equal(r.cwd, '.');
  const s = await waitDone(jobs, 'ws1', r.jobId);
  assert.equal(s.status, 'exited'); assert.equal(s.exitCode, 3);
  assert.match(s.output, new RegExp(ws.root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(s.output, /中文输出/); assert.match(s.output, /err/);
});

test('cwd must stay inside the workspace', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'pwd', { cwd: 'sub' });
  assert.equal(r.cwd, 'sub');
  assert.match((await waitDone(jobs, 'ws1', r.jobId)).output, /\/ws\/sub/);
  await assert.rejects(jobs.run(ws, 'pwd', { cwd: '../' }));
  await assert.rejects(jobs.run(ws, 'pwd', { cwd: '/etc' }));
});

test('shell permission, argument validation and ownership', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  await assert.rejects(jobs.run({ ...ws, shell: false }, 'true'), /PERMISSION_DENIED/);
  await assert.rejects(jobs.run({ ...ws, enabled: false }, 'true'), /PERMISSION_DENIED/);
  await assert.rejects(jobs.run(ws, '   '), /INVALID_COMMAND/);
  await assert.rejects(jobs.run(ws, 'a\0b'), /INVALID_COMMAND/);
  await assert.rejects(jobs.run(ws, 'true', { timeoutSeconds: LIMITS.maxTimeoutSeconds + 1 }), /INVALID_TIMEOUT/);
  const r = await jobs.run(ws, 'echo mine');
  // Jobs are workspace-scoped: a different workspace cannot see them (token = workspace identity).
  const ws2 = { ...ws, id: 'ws2' };
  assert.throws(() => jobs.output('ws2', r.jobId), /JOB_NOT_FOUND/);
  assert.throws(() => jobs.cancel('ws2', r.jobId), /JOB_NOT_FOUND/);
  await waitDone(jobs, 'ws1', r.jobId);
});

test('environment is scrubbed (no agent sockets, desktop, or LocalBridge variables)', async () => {
  const { ws } = await tempWorkspace();
  const saved = { ...process.env };
  Object.assign(process.env, { SSH_AUTH_SOCK: '/tmp/agent.sock', DISPLAY: ':0', DBUS_SESSION_BUS_ADDRESS: 'unix:x', LOCALBRIDGE_PUBLIC_ACK: 'secret-ack', AWS_SECRET_ACCESS_KEY: 'k' });
  try {
    const jobs = new Jobs();
    const r = await jobs.run(ws, 'env');
    const out = (await waitDone(jobs, 'ws1', r.jobId)).output;
    for (const bad of ['SSH_AUTH_SOCK', 'DISPLAY=', 'DBUS_SESSION', 'LOCALBRIDGE_PUBLIC_ACK', 'AWS_SECRET']) assert.ok(!out.includes(bad), bad);
    assert.match(out, /LOCALBRIDGE_JOB=1/); assert.match(out, /TERM=dumb/);
  } finally { for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k]; Object.assign(process.env, saved); }
});

test('timeout kills the whole process group, including background children', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'sleep 100 & sleep 100 & echo started; wait', { timeoutSeconds: 1 });
  const job = jobs.jobs.get(r.jobId);
  const s = await waitDone(jobs, 'ws1', r.jobId, 10000);
  assert.equal(s.status, 'killed'); assert.equal(s.reason, 'timeout'); assert.match(s.output, /started/);
  await new Promise(res => setTimeout(res, 200));
  assert.equal(groupAlive(job.pid), false);
});

test('cancel stops a running command; background leftovers are cleaned after normal exit', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'sleep 100');
  await new Promise(res => setTimeout(res, 200));
  const c = jobs.cancel('ws1', r.jobId);
  assert.equal(c.cancelRequested, true);
  const s = await waitDone(jobs, 'ws1', r.jobId);
  assert.equal(s.status, 'killed'); assert.equal(s.reason, 'cancelled');
  assert.equal(jobs.cancel('ws1', r.jobId).cancelRequested, false);
  // A background child that closed its pipes must not survive the job.
  const r2 = await jobs.run(ws, 'sleep 100 >/dev/null 2>&1 & echo $! > bgpid; echo done');
  const s2 = await waitDone(jobs, 'ws1', r2.jobId);
  assert.equal(s2.exitCode, 0);
  const bg = Number(await fs.readFile(path.join(ws.root, 'bgpid'), 'utf8'));
  await new Promise(res => setTimeout(res, 200));
  // Inside the sandbox $! is a PID-namespace id, not a host PID: check the host process group instead.
  assert.equal(groupAlive(jobs.jobs.get(r2.jobId).pid), false);
});

test('concurrency limit, output tail truncation and killAll', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const ids = [];
  for (let i = 0; i < LIMITS.maxRunning; i++) ids.push((await jobs.run(ws, 'sleep 30')).jobId);
  await assert.rejects(jobs.run(ws, 'true'), /BUSY/);
  assert.equal(jobs.killAll(), LIMITS.maxRunning);
  assert.ok(await jobs.waitIdle());
  for (const id of ids) assert.equal(jobs.output('ws1', id).reason, 'bridge_stopped');
  const r = await jobs.run(ws, "head -c 100000 /dev/zero | tr '\\0' x; echo END");
  const s = await waitDone(jobs, 'ws1', r.jobId);
  assert.equal(s.outputTruncated, true); assert.equal(s.output.length, LIMITS.maxOutputChars); assert.ok(s.totalOutputChars >= 100001);
  assert.match(s.output, /END\n$/);
  assert.equal(jobs.output('ws1', r.jobId, { tailChars: 10 }).output.length, 10);
});

test('escaped process holding the output pipe does not keep the job running', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'setsid sleep 30 & echo $! > escpid; echo hi');
  const t0 = Date.now();
  const s = await waitDone(jobs, 'ws1', r.jobId);
  // Inside the sandbox the PID namespace ends with the command, so escaped children die with it.
  // $! is a namespace id here, so no host kill is attempted.
  assert.equal(s.status, 'exited'); assert.equal(s.exitCode, 0);
  assert.match(s.output, /^hi\n/);
  assert.ok(Date.now() - t0 < LIMITS.pipeGraceMs + 2000);
  assert.equal(jobs.running().length, 0);
});

test('run waitMs returns the completed short command with split output and original metadata', async t => {
  const { ws, base } = await tempWorkspace();
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const jobs = new Jobs();
  const started = Date.now();
  const result = await jobs.run(ws, "printf '正常输出'; printf '诊断输出' >&2; exit 3", { cwd: 'sub', timeoutSeconds: 10, waitMs: 2000 });
  assert.equal(result.completed, true);
  assert.equal(result.status, 'exited');
  assert.equal(result.exitCode, 3);
  assert.equal(result.success, false);
  assert.equal(result.stdoutTail, '正常输出');
  assert.equal(result.stderrTail, '诊断输出');
  assert.equal(result.stdoutTailTruncated, false);
  assert.equal(result.stderrTailTruncated, false);
  assert.equal(result.outputTruncated, false);
  assert.equal(result.outputHeadTruncated, false);
  assert.equal(result.cwd, 'sub');
  assert.equal(result.timeoutSeconds, 10);
  assert.equal(result.sandboxed, true);
  assert.equal(result.executionMode, 'sandbox');
  assert.equal(result.nextPollAfterMs, 0);
  assert.ok(Date.now() - started < 2000, 'returns promptly when the child finishes');
  assert.equal(jobs.jobs.get(result.jobId).waiters.size, 0);
  assert.equal('ignoredFields' in result, false);
});

test('bounded waits return a still-running job without replay, and concurrent waiters are cleaned up', async t => {
  const { ws, base } = await tempWorkspace();
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const jobs = new Jobs();
  t.after(async () => { jobs.killAll(); await jobs.waitIdle(); });
  const result = await jobs.run(ws, 'printf once >> executions; sleep 0.5; printf finished', { waitMs: 20 });
  assert.equal(result.completed, false);
  assert.equal(result.status, 'running');
  assert.equal(result.nextPollAfterMs, 200);
  assert.equal(jobs.starting, 0, 'waiting does not reserve an extra running slot');
  const job = jobs.jobs.get(result.jobId);
  assert.equal(job.waiters.size, 0, 'expired run wait removed its callback');
  const longWait = jobs.waitOutput(ws.id, result.jobId, { waitMs: 2000 });
  const shortWait = jobs.waitOutput(ws.id, result.jobId, { waitMs: 20 });
  assert.equal(job.waiters.size, 2);
  assert.equal((await shortWait).completed, false);
  assert.equal(job.waiters.size, 1);
  const done = await longWait;
  assert.equal(done.completed, true);
  assert.equal(done.success, true);
  assert.equal(done.output, 'finished');
  assert.equal(job.waiters.size, 0);
  assert.equal(await fs.readFile(path.join(ws.root, 'executions'), 'utf8'), 'once');
  assert.equal((await jobs.waitOutput(ws.id, result.jobId, { waitMs: 2000 })).completed, true);
  assert.equal(job.waiters.size, 0, 'waiting on an already completed job allocates no waiter');
});

test('waitMs validation happens before starting a command and preserves workspace ownership', async t => {
  const { ws, base } = await tempWorkspace();
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const jobs = new Jobs();
  for (const waitMs of [-1, 0.5, LIMITS.maxWaitMs + 1, '10'])
    await assert.rejects(jobs.run(ws, 'touch should-not-exist', { waitMs }), /INVALID_WAIT/);
  assert.equal(jobs.jobs.size, 0);
  const result = await jobs.run(ws, 'true', { waitMs: 1000 });
  await assert.rejects(jobs.waitOutput('another-workspace', result.jobId, { waitMs: 1000 }), /JOB_NOT_FOUND/);
  await assert.rejects(jobs.waitOutput(ws.id, result.jobId, { waitMs: -1 }), /INVALID_WAIT/);
});

test('large output retains the beginning and separate bounded stream tails with honest truncation', async t => {
  const { ws, base } = await tempWorkspace();
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const jobs = new Jobs();
  const result = await jobs.run(ws,
    "printf 'FIRST_DIAGNOSTIC\\n' >&2; sleep 0.05; node -e 'process.stdout.write(\"o\".repeat(100000)); process.stderr.write(\"e\".repeat(100000))'",
    { waitMs: 2000 });
  const done = result.completed ? result : await jobs.waitOutput(ws.id, result.jobId, { waitMs: 2000 });
  assert.equal(done.completed, true);
  assert.equal(done.output.length, LIMITS.maxOutputChars);
  assert.equal(done.outputTruncated, true);
  assert.equal(done.outputHead.length, LIMITS.maxOutputHeadChars);
  assert.match(done.outputHead, /^FIRST_DIAGNOSTIC\n/);
  assert.equal(done.outputHeadTruncated, true);
  assert.equal(done.stdoutTail, 'o'.repeat(LIMITS.maxStreamOutputChars));
  assert.equal(done.stderrTail, 'e'.repeat(LIMITS.maxStreamOutputChars));
  assert.equal(done.stdoutTailTruncated, true);
  assert.equal(done.stderrTailTruncated, true);
  assert.equal(done.totalStdoutChars, 100000);
  assert.equal(done.totalStderrChars, 100017);
  assert.equal(done.totalOutputChars, 200017);
  const job = jobs.jobs.get(done.jobId);
  assert.equal(job.output.length + job.outputHead.length + job.stdoutTail.length + job.stderrTail.length, LIMITS.maxStoredOutputChars);
  const short = jobs.output(ws.id, done.jobId, { tailChars: 10, headChars: 5 });
  for (const key of ['output', 'stdoutTail', 'stderrTail']) assert.equal(short[key].length, 10);
  assert.equal(short.outputHead, 'FIRST');
  const empty = jobs.output(ws.id, done.jobId, { tailChars: 0, headChars: 0 });
  for (const key of ['output', 'outputHead', 'stdoutTail', 'stderrTail']) assert.equal(empty[key], '');
  const metadataOnly = jobs.output(ws.id, done.jobId, { tailChars: 0 });
  const waitedMetadataOnly = await jobs.waitOutput(ws.id, done.jobId, { tailChars: 0, waitMs: 100 });
  for (const result of [metadataOnly, waitedMetadataOnly])
    for (const key of ['output', 'outputHead', 'stdoutTail', 'stderrTail']) assert.equal(result[key], '', key + ' omitted in metadata query');
  assert.equal(jobs.output(ws.id, done.jobId, { tailChars: 0, headChars: 5 }).outputHead, 'FIRST');
  assert.equal((await jobs.waitOutput(ws.id, done.jobId, { tailChars: 0, headChars: 5 })).outputHead, 'FIRST');
  const listed = jobs.list(ws.id)[0];
  for (const key of ['output', 'outputHead', 'stdoutTail', 'stderrTail']) assert.equal(key in listed, false);
});

test('repeated cancellation does not postpone SIGKILL of a TERM-ignoring job', async t => {
  const { ws, base } = await tempWorkspace();
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const jobs = new Jobs();
  t.after(async () => { jobs.killAll(); await jobs.waitIdle(); });
  // Host-mode fixture exercises a real TERM-ignoring shell; bwrap itself exits on TERM.
  const started = await jobs.run({ ...ws, commands: true, shell: true }, "trap '' TERM; printf ready; while :; do sleep 1; done");
  const deadline = Date.now() + 3000;
  while (!jobs.output(ws.id, started.jobId).output.includes('ready')) {
    if (Date.now() > deadline) throw new Error('job did not become ready');
    await new Promise(r => setTimeout(r, 20));
  }
  assert.equal(jobs.cancel(ws.id, started.jobId).cancelRequested, true);
  const timer = jobs.jobs.get(started.jobId).killTimer;
  assert.equal(jobs.cancel(ws.id, started.jobId).cancelRequested, false);
  assert.equal(jobs.jobs.get(started.jobId).killTimer, timer);
  const done = await jobs.waitOutput(ws.id, started.jobId, { waitMs: 6000 });
  assert.equal(done.completed, true); assert.equal(done.reason, 'cancelled');
  assert.equal(done.signal, 'SIGKILL');
});
