'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { Jobs, findBwrap, sandboxArgs, childEnv, SHELL } = require('../src/jobs.cjs');
const { JobArchive } = require('../src/job-archive.cjs');
const { mkTempDir, tempRoot, ensureTempRoot } = require('../scripts/lb-temp-root.cjs');
const execFileAsync = promisify(execFile);

test('sandbox: custom private archive outside default XDG paths is hidden from commands', async t => {
  const base = await mkTempDir('.lb-archive-mask-');
  const root = path.join(base, 'workspace'), directory = path.join(base, 'custom-state/jobs');
  await fs.mkdir(root, { mode: 0o700 });
  const archive = new JobArchive(directory); archive.initialize([root]);
  const jobs = new Jobs(() => {}, { archive, runtimeInstanceId: 'archive-mask-test' });
  t.after(async () => { jobs.killAll(); await jobs.waitIdle(); archive.close(); await fs.rm(base, { recursive: true, force: true }); });
  await fs.writeFile(path.join(directory, 'private-fixture'), 'test-only-private-output', { mode: 0o600 });
  const ws = { id: 'archive-mask', root, enabled: true, commands: true, shell: false };
  const result = await jobs.run(ws, 'test ! -e ' + "'" + directory.replaceAll("'", "'\\''") + "/private-fixture' && printf HIDDEN", { waitMs: 2000, timeoutSeconds: 5 });
  assert.equal(result.success, true); assert.equal(result.output, 'HIDDEN');
  assert.equal(await fs.readFile(path.join(directory, 'private-fixture'), 'utf8'), 'test-only-private-output');
});

async function tempWorkspace(t) {
  // LB_TEMP_EXCEPTION: test bwrap --tmpfs /tmp isolation; this fixture must use private-/tmp semantics.
  const base = await mkTempDir('.lb-sbx-', { location: 'system-tmp' });
  t.after(() => fs.rm(base, { recursive: true, force: true }));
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

test('sandbox: writes outside the workspace are refused (system and home)', async t => {
  const { ws } = await tempWorkspace(t);
  const jobs = new Jobs();
  await ensureTempRoot();
  const probe = path.join(tempRoot(), '.lb-sandbox-probe-' + crypto.randomBytes(6).toString('hex'));
  const r = await jobs.run(ws, `if echo x > "${probe}" 2>/dev/null; then echo WROTE; else echo BLOCKED; fi; if echo x > /usr/lb-probe 2>/dev/null; then echo SYSWROTE; else echo SYSBLOCKED; fi`);
  const s = await waitDone(jobs, 'sbx1', r.jobId);
  assert.match(s.output, /BLOCKED/);
  assert.match(s.output, /SYSBLOCKED/);
  assert.ok(!/WROTE/.test(s.output.replace(/BLOCKED|SYSBLOCKED/g, '')));
  await assert.rejects(fs.stat(probe), /ENOENT/);
});

test('sandbox: writes inside the workspace succeed and are visible to the host', async t => {
  const { ws } = await tempWorkspace(t);
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'echo hello-from-sandbox > made.txt && cat made.txt');
  const s = await waitDone(jobs, 'sbx1', r.jobId);
  assert.equal(s.exitCode, 0);
  assert.match(s.output, /hello-from-sandbox/);
  assert.equal((await fs.readFile(path.join(ws.root, 'made.txt'), 'utf8')).trim(), 'hello-from-sandbox');
});

test('sandbox: LocalBridge config, audit and state directories are hidden', async t => {
  const { ws } = await tempWorkspace(t);
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'if test -e "$HOME/.config/localbridge-linux/workspaces.json" || test -e "$HOME/.local/state/localbridge-linux/audit.jsonl"; then echo VISIBLE; else echo HIDDEN; fi');
  const s = await waitDone(jobs, 'sbx1', r.jobId);
  assert.match(s.output, /HIDDEN/);
  assert.doesNotMatch(s.output, /VISIBLE/);
});

test('sandbox: node and bash work inside; /tmp is private and writable', async t => {
  const { ws } = await tempWorkspace(t);
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'node -e "console.log(\'node-ok\')" && echo tmp-ok > /tmp/lb-sbx-inner && cat /tmp/lb-sbx-inner && rm -f /tmp/lb-sbx-inner');
  const s = await waitDone(jobs, 'sbx1', r.jobId);
  assert.equal(s.exitCode, 0);
  assert.match(s.output, /node-ok/);
  assert.match(s.output, /tmp-ok/);
});

test('sandbox: timeout still kills the whole sandboxed process group', async t => {
  const { ws } = await tempWorkspace(t);
  const jobs = new Jobs();
  const r = await jobs.run(ws, 'sleep 60', { timeoutSeconds: 1 });
  const s = await waitDone(jobs, 'sbx1', r.jobId, 15000);
  assert.equal(s.reason, 'timeout');
});

test('sandbox: existing common credential files and directories are actually hidden by bwrap', async t => {
  // This private fixture lives outside /tmp because the sandbox deliberately replaces /tmp.
  // Never create, read, or alter credentials in the real home directory.
  const base = await mkTempDir('.lb-credential-mask-test-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const home = path.join(base, 'fixture-home'), root = path.join(base, 'workspace');
  await fs.mkdir(home); await fs.mkdir(root);
  const dirs = ['.config/localbridge-linux', '.local/state/localbridge-linux', '.ssh', '.gnupg',
    '.aws', '.azure', '.config/gh', '.docker', '.cloudflared'];
  for (const rel of dirs) {
    await fs.mkdir(path.join(home, rel), { recursive: true });
    await fs.writeFile(path.join(home, rel, 'fixture-secret'), 'dummy-test-data');
  }
  for (const rel of ['.netrc', '.git-credentials']) await fs.writeFile(path.join(home, rel), 'dummy-test-data');
  const args = sandboxArgs(root, root, home);
  for (const rel of dirs) {
    const at = args.indexOf(path.join(home, rel));
    assert.ok(at > 0 && args[at - 1] === '--tmpfs', rel);
  }
  for (const rel of ['.netrc', '.git-credentials']) {
    const at = args.indexOf(path.join(home, rel));
    assert.ok(at > 1 && args[at - 2] === '--ro-bind' && args[at - 1] === '/dev/null', rel);
  }
  const command = 'for file in "$HOME/.netrc" "$HOME/.git-credentials"; do test -e "$file" && test ! -s "$file" && test -z "$(cat "$file" 2>/dev/null)" || exit 10; done; ' +
    'for rel in ' + dirs.join(' ') + '; do test -d "$HOME/$rel" && test -z "$(ls -A "$HOME/$rel")" || exit 11; done; printf MASKED';
  const result = await execFileAsync(findBwrap(), [...args, '--', SHELL, '-c', command],
    { cwd: root, env: { ...childEnv(), HOME: home }, timeout: 10000 });
  assert.equal(result.stdout, 'MASKED');
  assert.equal(result.stderr, '');
  for (const rel of dirs) assert.equal(await fs.readFile(path.join(home, rel, 'fixture-secret'), 'utf8'), 'dummy-test-data');
  for (const rel of ['.netrc', '.git-credentials']) assert.equal(await fs.readFile(path.join(home, rel), 'utf8'), 'dummy-test-data');
});

test('sandbox: credential-mask targets and their ancestors cannot be symlinks', async t => {
  const base = await mkTempDir('.lb-mask-symlink-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const home = path.join(base, 'home'), outside = path.join(base, 'outside');
  await fs.mkdir(home); await fs.mkdir(outside);
  await fs.writeFile(path.join(outside, 'fixture-file'), 'dummy-test-data');
  await fs.symlink(path.join(outside, 'fixture-file'), path.join(home, '.netrc'));
  assert.throws(() => sandboxArgs(home, home, home), /SANDBOX_UNAVAILABLE.*symlinks/);
  await fs.unlink(path.join(home, '.netrc'));
  await fs.symlink(outside, path.join(home, '.aws'));
  assert.throws(() => sandboxArgs(home, home, home), /SANDBOX_UNAVAILABLE.*symlinks/);
  await fs.unlink(path.join(home, '.aws'));
  await fs.symlink(outside, path.join(home, '.config'));
  assert.throws(() => sandboxArgs(home, home, home), /SANDBOX_UNAVAILABLE.*symlinks/);
});
