'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { Jobs, findBwrap, sandboxArgs } = require('../src/jobs.cjs');

async function tempWorkspace() {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-sbx-'));
  const root = path.join(base, 'ws');
  await fs.mkdir(root, { recursive: true, mode: 0o700 });
  return { base, ws: { id: 'sbx1', root: await fs.realpath(root), enabled: true, write: false, shell: true } };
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

test('sandbox: bubblewrap is present and the argument list keeps the system read-only', () => {
  assert.ok(findBwrap(), 'bwrap must be installed for command execution');
  const args = sandboxArgs('/tmp/x-ws', '/tmp/x-ws/sub', '/home/someone');
  const i = args.indexOf('--ro-bind');
  assert.ok(i >= 0 && args[i + 1] === '/' && args[i + 2] === '/');
  const b = args.indexOf('--bind');
  assert.ok(b >= 0 && args[b + 1] === '/tmp/x-ws' && args[b + 2] === '/tmp/x-ws');
  assert.ok(args.includes('--chdir'));
});

test('sandbox: writes outside the workspace are refused (system and home)', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const probe = path.join(os.homedir(), '.lb-sandbox-probe-' + crypto.randomBytes(6).toString('hex'));
  const r = await jobs.run(ws, 'A', `if echo x > "${probe}" 2>/dev/null; then echo WROTE; else echo BLOCKED; fi; if echo x > /usr/lb-probe 2>/dev/null; then echo SYSWROTE; else echo SYSBLOCKED; fi`);
  const s = await waitDone(jobs, 'A', r.jobId);
  assert.match(s.output, /BLOCKED/);
  assert.match(s.output, /SYSBLOCKED/);
  assert.ok(!/WROTE/.test(s.output.replace(/BLOCKED|SYSBLOCKED/g, '')));
  await assert.rejects(fs.stat(probe), /ENOENT/);
});

test('sandbox: writes inside the workspace succeed and are visible to the host', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'A', 'echo hello-from-sandbox > made.txt && cat made.txt');
  const s = await waitDone(jobs, 'A', r.jobId);
  assert.equal(s.exitCode, 0);
  assert.match(s.output, /hello-from-sandbox/);
  assert.equal((await fs.readFile(path.join(ws.root, 'made.txt'), 'utf8')).trim(), 'hello-from-sandbox');
});

test('sandbox: LocalBridge config, audit and state directories are hidden', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'A', 'if test -e "$HOME/.config/localbridge-linux/workspaces.json" || test -e "$HOME/.local/state/localbridge-linux/audit.jsonl"; then echo VISIBLE; else echo HIDDEN; fi');
  const s = await waitDone(jobs, 'A', r.jobId);
  assert.match(s.output, /HIDDEN/);
  assert.doesNotMatch(s.output, /VISIBLE/);
});

test('sandbox: node and bash work inside; /tmp is private and writable', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'A', 'node -e "console.log(\'node-ok\')" && echo tmp-ok > /tmp/lb-sbx-inner && cat /tmp/lb-sbx-inner && rm -f /tmp/lb-sbx-inner');
  const s = await waitDone(jobs, 'A', r.jobId);
  assert.equal(s.exitCode, 0);
  assert.match(s.output, /node-ok/);
  assert.match(s.output, /tmp-ok/);
});

test('sandbox: timeout still kills the whole sandboxed process group', async () => {
  const { ws } = await tempWorkspace();
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'A', 'sleep 60', { timeoutSeconds: 1 });
  const s = await waitDone(jobs, 'A', r.jobId, 15000);
  assert.equal(s.reason, 'timeout');
});
