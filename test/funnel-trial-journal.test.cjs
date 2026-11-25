'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { fork, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { once } = require('node:events');
const { createTrialJournal, inspectTrialJournal } = require('../scripts/funnel-trial.cjs');
const exec = promisify(execFile);
const script = require.resolve('../scripts/funnel-trial.cjs');
async function fixture(t) {
  // LB_TEMP_EXCEPTION: credentials/socket fixture must remain in the masked LocalBridge state root; t.after cleans it.
  const dir = await mkTempDir('.lb-state-fixture-', { location: 'credential-state' });
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return { dir, options: { trialId: crypto.randomUUID(), mode: 'external-readonly', deadline: Date.now() + 900000 } };
}

test('phase journal syncs only bounded local metadata, preserves its deadline and records closure independently of MCP success', async t => {
  const f = await fixture(t), j = await createTrialJournal(f.dir, { ...f.options, token: 'PRIVATE_TOKEN' });
  await j.record('prepared'); await j.record('ingress-active'); await j.record('external-ready');
  await j.record('closing'); await j.record('closed', true); await j.close();
  const before = await fs.readFile(j.file, 'utf8'), report = await inspectTrialJournal(j.file);
  assert.equal((await fs.stat(j.file)).mode & 0o777, 0o600);
  assert.equal(report.state, 'closed-cleanly-recorded'); assert.equal(report.externalMcpVerified, false);
  assert.equal(report.deadline, new Date(f.options.deadline).toISOString());
  assert.equal(report.ownerState, 'matching-process'); assert.equal(report.changesApplied, false);
  assert.doesNotMatch(before + JSON.stringify(report), /PRIVATE_|mcp\/|\.ts\.net|hello\.txt|workspaces\.json/);
  assert.equal(await fs.readFile(j.file, 'utf8'), before, 'inspection must not mutate evidence');
});

test('real child SIGKILL leaves a synced unfinished record and inspection neither resumes nor marks expiry as closure', async t => {
  const f = await fixture(t), entry = path.join(f.dir, 'child.cjs');
  await fs.writeFile(entry, `const {createTrialJournal}=require(${JSON.stringify(script)});
(async()=>{const j=await createTrialJournal(${JSON.stringify(f.dir)},${JSON.stringify({ ...f.options, deadline: Date.now() - 1000 })});
await j.record('prepared'); await j.record('ingress-active'); process.send(j.file); setInterval(()=>{},1000);})();`);
  const child = fork(entry, [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
  const timer = setTimeout(() => child.kill('SIGKILL'), 10000);
  let file;
  try {
    [file] = await Promise.race([once(child, 'message'), once(child, 'exit').then(() => { throw new Error('child exited before checkpoint'); })]); const exited = once(child, 'exit'); child.kill('SIGKILL'); await exited;
  } finally { clearTimeout(timer); }
  const r = await inspectTrialJournal(file);
  assert.equal(r.lastEvent, 'ingress-active'); assert.equal(r.state, 'unfinished');
  assert.equal(r.deadlineReached, true); assert.equal(r.ownerState, 'not-running');
  await fs.appendFile(file, '{"token":"PRIVATE_PARTIAL');
  const partial = await inspectTrialJournal(file);
  assert.equal(partial.partialTail, true); assert.equal(partial.state, 'unfinished');
  assert.doesNotMatch(JSON.stringify(partial), /PRIVATE_PARTIAL/);
});

test('journal refuses public directories, unsafe file permissions and symlinks without repairing them', async t => {
  const f = await fixture(t); await fs.chmod(f.dir, 0o755);
  await assert.rejects(createTrialJournal(f.dir, f.options), /JOURNAL_UNAVAILABLE/);
  await fs.chmod(f.dir, 0o700);
  const j = await createTrialJournal(f.dir, f.options); await j.record('prepared'); await j.close();
  const link = path.join(f.dir, 'localbridge-trial-' + crypto.randomUUID() + '.jsonl'); await fs.symlink(j.file, link);
  await assert.rejects(inspectTrialJournal(link)); assert.equal((await fs.lstat(link)).isSymbolicLink(), true);
  await fs.chmod(j.file, 0o644); await assert.rejects(inspectTrialJournal(j.file), /JOURNAL_UNAVAILABLE/);
  assert.equal((await fs.stat(j.file)).mode & 0o777, 0o644);
});

test('a replaced journal path is preserved and never receives subsequent journal data', async t => {
  const f = await fixture(t), j = await createTrialJournal(f.dir, f.options);
  await j.record('prepared'); await fs.rename(j.file, j.file + '.old');
  await fs.writeFile(j.file, 'PRIVATE_REPLACEMENT', { mode: 0o600 });
  await assert.rejects(j.record('closing'), /JOURNAL_UNAVAILABLE/); await j.close();
  assert.equal(await fs.readFile(j.file, 'utf8'), 'PRIVATE_REPLACEMENT');
});

test('inspection rejects malformed or oversized records and does not treat unverified closure as clean', async t => {
  const f = await fixture(t), j = await createTrialJournal(f.dir, f.options);
  await j.record('prepared'); await j.record('closing'); await j.record('closed', false); await j.close();
  assert.equal((await inspectTrialJournal(j.file)).state, 'closed-unverified-recorded');
  const original = await fs.readFile(j.file, 'utf8');
  for (const contents of [original.replace('"event":"prepared"', '"token":"PRIVATE_TOKEN","event":"prepared"'),
    original + original, 'X'.repeat(16385), original.replace('"event":"prepared"', '"event":"closed"')]) {
    await fs.writeFile(j.file, contents); await assert.rejects(inspectTrialJournal(j.file), /JOURNAL_UNAVAILABLE/);
    assert.equal(await fs.readFile(j.file, 'utf8'), contents);
  }
});

test('inspection CLI is read only and cannot echo arbitrary private config or error text', async t => {
  const f = await fixture(t), j = await createTrialJournal(f.dir, f.options);
  await j.record('prepared'); await j.close();
  const result = await exec(process.execPath, [script, '--inspect-journal', j.file]);
  assert.equal(JSON.parse(result.stdout).state, 'unfinished');
  const config = path.join(f.dir, 'PRIVATE_CONFIG.json'); await fs.writeFile(config, 'PRIVATE_TOKEN', { mode: 0o600 });
  await assert.rejects(exec(process.execPath, [script, '--inspect-journal', config]), error => {
    assert.equal(error.code, 2); assert.doesNotMatch(error.stdout + error.stderr, /PRIVATE_|mcp\/|\.ts\.net/); return true;
  });
  assert.equal(await fs.readFile(config, 'utf8'), 'PRIVATE_TOKEN');
});

test('a previous-boot or mismatched process mark never authorizes recovery or proves closure', async t => {
  const f = await fixture(t), j = await createTrialJournal(f.dir, f.options);
  await j.record('prepared'); await j.close();
  const row = JSON.parse((await fs.readFile(j.file, 'utf8')).trim());
  row.owner.startTicks = '0'; await fs.writeFile(j.file, JSON.stringify(row) + '\n');
  assert.equal((await inspectTrialJournal(j.file)).ownerState, 'not-matching');
  row.owner.bootId = crypto.randomUUID(); await fs.writeFile(j.file, JSON.stringify(row) + '\n');
  const r = await inspectTrialJournal(j.file);
  assert.equal(r.ownerState, 'previous-boot'); assert.equal(r.state, 'unfinished'); assert.equal(r.changesApplied, false);
});
