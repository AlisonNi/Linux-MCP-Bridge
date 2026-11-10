'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { runRegistrationSample } = require('./fixtures/worker-registration-benchmark.cjs');
for (const policy of ['v3', 'v4', 'v5']) test(`profile integration: ${policy} genuine roles report costs without admission or reader identity changes`, async () => {
  const r = await runRegistrationSample({ policy });
  assert.equal(r.passed, true, JSON.stringify(r)); assert.equal(r.registrationVerified, true);
  assert.equal(r.handshakeAccepted, true); assert.equal(r.noAdmission, true); assert.equal(r.cleanupVerified, true);
  for (const role of ['controller', 'guard']) {
    assert.equal(r.profiles[role].version, 2);
    assert.ok(r.profiles[role].metrics['proc.boot.read'].calls > 0);
    assert.ok(r.profiles[role].metrics['proc.stat.read'].calls > 0);
    assert.ok(r.profiles[role].metrics['proc.status.read'].calls > 0);
    assert.ok(r.profiles[role].metrics['scope.validate'].calls > 0);
    assert.ok(r.profiles[role].metrics['state.open'].calls > 0);
    assert.ok(r.profiles[role].metrics['ledger.open'].calls > 0);
    assert.ok(r.profiles[role].metrics['config.load'].calls > 0);
    assert.equal(r.timings[role].outcome, 'response-finished');
  }
});
test('profile integration: expiry flushes observations and IPC does not keep roles alive', async () => {
  const r = await runRegistrationSample({ policy: 'v5', scenario: 'short' });
  assert.equal(r.passed, true, JSON.stringify(r)); assert.equal(r.deadlineClosed, true);
  assert.equal(r.registrationVerified, false); assert.equal(r.cleanupVerified, true);
  assert.ok(r.profiles.controller); assert.ok(r.profiles.guard);
});
test('profile integration: baseline omits instrumentation and retains actual registration', async () => {
  const r = await runRegistrationSample({ policy: 'v5', profile: false, hierarchy: 'systemd-v1' });
  assert.equal(r.passed, true, JSON.stringify(r)); assert.equal(r.registrationVerified, true);
  assert.equal(r.profiles.controller, null); assert.equal(r.profiles.guard, null);
});

test('profile integration: abort during setup cleans up owned processes without starting a measurement', async () => {
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 100);
  try {
    const r = await runRegistrationSample({ policy: 'v5', signal: abort.signal });
    assert.equal(r.outcome, 'aborted'); assert.equal(r.passed, false); assert.equal(r.cleanupVerified, true);
    assert.equal(r.registrationVerified, false); assert.equal(r.profiles.controller, null);
  } finally { clearTimeout(timer); }
});
test('profile CLI: SIGTERM after a real fixture child starts yields an aborted report and verified cleanup', async t => {
  const { spawn } = require('node:child_process'), fs = require('node:fs/promises');
  const { stopFixtureProcess } = require('./fixtures/worker-fixture-process.cjs');
  const child = spawn(process.execPath, [require.resolve('../scripts/registration-profile.cjs'), '--policy', 'v5'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const closed = new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal })));
  t.after(() => stopFixtureProcess(child, closed, 6000));
  let stdout = '', stderr = '';
  child.stdout.on('data', b => { stdout += b.toString(); }); child.stderr.on('data', b => { stderr += b.toString(); });
  let started = false;
  for (let i = 0; i < 120; i++) {
    const children = await fs.readFile(`/proc/${child.pid}/task/${child.pid}/children`, 'utf8').catch(e => { if (e.code === 'ENOENT') return ''; throw e; });
    if (children.trim()) { started = true; break; }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(started, true); child.kill('SIGTERM');
  let timer;
  try {
    const exit = await Promise.race([closed, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('CLI_ABORT_TIMEOUT')), 12000); })]);
    assert.deepEqual(exit, { code: 130, signal: null }); assert.equal(stderr, '');
    const report = JSON.parse(stdout); assert.equal(report.aborted, true); assert.equal(report.passed, false);
    assert.equal(report.results.length, 1); assert.equal(report.results[0].outcome, 'aborted');
    assert.equal(report.results[0].cleanupVerified, true);
  } finally { clearTimeout(timer); }
});
