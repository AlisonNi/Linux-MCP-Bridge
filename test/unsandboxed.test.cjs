'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Jobs, BWRAP_CANDIDATES } = require('../src/jobs.cjs');

async function workspace() {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-nosbx-'));
  const root = path.join(base, 'ws');
  await fs.mkdir(root, { recursive: true, mode: 0o700 });
  return { ws: { id: 'nsb1', root: await fs.realpath(root), enabled: true, write: true, shell: true }, base };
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

test('without bwrap, run_command refuses and asks for confirmation (SANDBOX_UNAVAILABLE_CONFIRM_REQUIRED)', async () => {
  const { ws } = await workspace();
  const jobs = new Jobs();
  await withoutBwrap(async () => {
    await assert.rejects(jobs.run(ws, 'A', 'echo should-not-run'), /SANDBOX_UNAVAILABLE_CONFIRM_REQUIRED/);
    await assert.rejects(jobs.run(ws, 'A', 'echo should-not-run', { allowUnsandboxed: false }), /SANDBOX_UNAVAILABLE_CONFIRM_REQUIRED/);
  });
});

test('without bwrap and with explicit allowUnsandboxed=true, the command runs and reports sandboxed=false', async () => {
  const { ws } = await workspace();
  const jobs = new Jobs();
  await withoutBwrap(async () => {
    const r = await jobs.run(ws, 'A', 'echo unsandboxed-ok', { allowUnsandboxed: true });
    assert.equal(r.sandboxed, false);
    const s = await waitDone(jobs, 'A', r.jobId);
    assert.match(s.output, /unsandboxed-ok/);
  });
});

test('with bwrap present, run reports sandboxed=true and allowUnsandboxed is not needed', async () => {
  const { ws } = await workspace();
  const jobs = new Jobs();
  if (!BWRAP_CANDIDATES.some(p => require('node:fs').existsSync(p))) return; // no bwrap on this machine
  const r = await jobs.run(ws, 'A', 'echo sandboxed-ok');
  assert.equal(r.sandboxed, true);
  const s = await waitDone(jobs, 'A', r.jobId);
  assert.match(s.output, /sandboxed-ok/);
});
