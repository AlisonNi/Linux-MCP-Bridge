'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Jobs, BWRAP_CANDIDATES } = require('../src/jobs.cjs');

async function workspace(t) {
  const base = await mkTempDir('.lb-nosbx-');
  const jobs = new Jobs();
  t.after(async () => {
    try { jobs.killAll(); assert.equal(await jobs.waitIdle(), true, 'fixture jobs must stop before removing the workspace'); }
    finally { await fs.rm(base, { recursive: true, force: true }); }
  });
  const root = path.join(base, 'ws');
  await fs.mkdir(root, { recursive: true, mode: 0o700 });
  return { jobs, ws: { id: 'nsb1', root: await fs.realpath(root), enabled: true, write: true, shell: true }, base };
}
async function waitDone(jobs, owner, id, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    const s = jobs.output(owner, id);
    if (s.status === 'exited' || s.status === 'killed') return s;
    if (Date.now() > end) throw new Error('timeout waiting for job');
    await new Promise(r => setTimeout(r, 50));
  }
}
// Simulate "bubblewrap not installed" by hiding the candidate paths, then restore them.
async function withoutBwrap(fn) {
  const saved = BWRAP_CANDIDATES.slice();
  BWRAP_CANDIDATES.splice(0, BWRAP_CANDIDATES.length, '/nonexistent/bwrap-for-test');
  try { return await fn(); } finally { BWRAP_CANDIDATES.splice(0, BWRAP_CANDIDATES.length, ...saved); }
}

test('without bwrap, sandbox mode refuses and remote allowUnsandboxed cannot bypass local policy', async t => {
  const { ws, jobs } = await workspace(t);
  await withoutBwrap(async () => {
    await assert.rejects(jobs.run(ws, 'echo should-not-run'), /SANDBOX_UNAVAILABLE/);
    await assert.rejects(jobs.run(ws, 'echo should-not-run', { allowUnsandboxed: true }), /SANDBOX_UNAVAILABLE/);
  });
});

test('local v2 shell=true runs host Bash even without bwrap', async t => {
  const { ws, jobs } = await workspace(t);
  await withoutBwrap(async () => {
    const r = await jobs.run({ ...ws, commands: true, shell: true }, 'echo unsandboxed-ok');
    assert.equal(r.sandboxed, false);
    assert.equal(r.executionMode, 'host');
    const s = await waitDone(jobs, 'nsb1', r.jobId);
    assert.match(s.output, /unsandboxed-ok/);
  });
});

test('with bwrap present, v2 shell=false stays sandboxed even with remote allowUnsandboxed=true', async t => {
  const { ws, jobs } = await workspace(t);
  if (!BWRAP_CANDIDATES.some(p => require('node:fs').existsSync(p))) return; // no bwrap on this machine
  const r = await jobs.run({ ...ws, commands: true, shell: false }, 'echo sandboxed-ok', { allowUnsandboxed: true });
  assert.equal(r.sandboxed, true);
  assert.deepEqual(r.ignoredFields, ['allowUnsandboxed']);
  const s = await waitDone(jobs, 'nsb1', r.jobId);
  assert.match(s.output, /sandboxed-ok/);
});

test('host Bash can write outside the workspace while sandbox does not change the host fixture', async t => {
  const { ws, base, jobs } = await workspace(t);
  const outside = path.join(base, 'outside.txt');
  const host = await jobs.run({ ...ws, commands: true, shell: true }, 'printf host > "' + outside + '"');
  assert.equal((await waitDone(jobs, ws.id, host.jobId)).exitCode, 0);
  assert.equal(await fs.readFile(outside, 'utf8'), 'host');
  if (!BWRAP_CANDIDATES.some(p => require('node:fs').existsSync(p))) return;
  const sandbox = await jobs.run({ ...ws, commands: true, shell: false }, 'printf sandbox > "' + outside + '"');
  await waitDone(jobs, ws.id, sandbox.jobId);
  assert.equal(await fs.readFile(outside, 'utf8'), 'host');
  await assert.rejects(jobs.run({ ...ws, commands: false, shell: true }, 'echo disabled'), /PERMISSION_DENIED/);
});
