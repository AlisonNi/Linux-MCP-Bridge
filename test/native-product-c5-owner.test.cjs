'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path');
const { startOwner, ACK } = require('../scripts/native-product-c5-owner.cjs');
const { exerciseOwnerInvalidation, runOwnerScenarios, runMaintenanceRefusals } = require('../scripts/native-product-c5c6-real-check.cjs');
const { reportedFixtureBase } = require('./fixtures/worker-native-startup-fixture.cjs');
const { live, key } = require('../src/worker-product-scope.cjs');
const { processIdentity } = require('../src/worker-prototype.cjs');

async function factory(t, options) {
  const owner = await startOwner({ ack: ACK, ...options, entry: path.join(__dirname, 'fixtures/native-product-c5-owner.cjs') });
  const base = await reportedFixtureBase(owner.ready.directory);
  t.after(async () => {
    await owner.dispose();
    for (const identity of [...Object.values(owner.ready.roles).map(r => r.processIdentity), owner.ready.state.mcpProcessIdentity, ...owner.ready.resources]) {
      try {
        const current = await processIdentity(identity.pid); assert.deepEqual(key(current), key(identity));
        if (!['Z', 'X'].includes(current.state)) { await live(key(identity)); process.kill(identity.pid, 'SIGTERM'); }
      }
      catch (error) {
        if (!['ENOENT', 'ESRCH'].includes(error.code)) throw error;
      }
    }
    await fs.rm(base, { recursive: true, force: true });
  });
  return owner;
}

test('C5 independent owners: three original jobs close on owner death, revocation and original expiry', { timeout: 180000 }, async t => {
  const owners = [];
  const batch = await runOwnerScenarios({ ownerFactory: async options => {
    for (const previous of owners) for (const binding of Object.values(previous.roles)) {
      try { const current = await processIdentity(binding.processIdentity.pid); assert.deepEqual(key(current), key(binding.processIdentity)); assert.ok(['Z', 'X'].includes(current.state)); }
      catch (error) { if (!['ENOENT', 'ESRCH'].includes(error.code)) throw error; }
    }
    const owner = await factory(t, options); owners.push(owner.ready); return owner;
  }, observeUnits: async () => ({ closed: true, evidence: 'injected-manager-cgroups' }) });
  assert.equal(batch.status, 'verified', JSON.stringify(batch)); assert.equal(batch.scenarios.length, 3);
  assert.equal(new Set(owners.map(o => o.owner.pid)).size, 3);
  assert.equal(new Set(batch.scenarios.map(s => s.executionId)).size, 3);
  for (const result of batch.scenarios) {
    assert.equal(result.status, 'verified', JSON.stringify(result));
    for (const field of ['processesExited', 'noNewPermitCreated', 'commonDeadlineUnchanged', 'originalJobStopped', 'executionRefused', 'noReplay'])
      assert.equal(result[field], true, field);
    assert.ok(result.elapsedMs < 51000); assert.equal(result.actionTraceComplete, true);
    if (result.scenario === 'owner-death') assert.equal(result.ownerExitVerified, true);
    else {
      assert.equal(result.diagnostics.stopCalls.filter(r => r === 'controller').length, 1);
      assert.ok(result.diagnostics.stopCalls.filter(r => r === 'worker').length <= 1);
    }
  }
});

test('C5 rejects replaced execution evidence after the original job has stopped', { timeout: 60000 }, async t => {
  const result = await exerciseOwnerInvalidation({ scenario: 'revoked', ownerFactory: options => factory(t, options),
    observeUnits: async ready => {
      const file = path.join(ready.directory, 'terminal-offer-v1.json'), value = JSON.parse(await fs.readFile(file));
      value.executionId = require('node:crypto').randomUUID(); await fs.writeFile(file, JSON.stringify(value));
      return { closed: true, evidence: 'injected-manager-cgroups' };
    } });
  assert.equal(result.status, 'unverified'); assert.equal(result.noNewPermitCreated, false);
  assert.equal(result.originalJobStopped, true); assert.equal(result.actionTraceComplete, false);
});

test('C5 ACK and unsupported scenario refuse before owner creation', async () => {
  await assert.rejects(startOwner({ durationMs: 26000 }), /ACK_REQUIRED/);
  let calls = 0;
  await assert.rejects(exerciseOwnerInvalidation({ scenario: 'restart', ownerFactory: async () => { calls++; } }), /SCENARIO_REFUSED/);
  assert.equal(calls, 0);
});

test('C5 stops the batch after a failed original owner rather than starting a replacement', async () => {
  let calls = 0;
  const result = await runOwnerScenarios({ ownerFactory: async () => { calls++; throw new Error('C5_OWNER_UNVERIFIED'); } });
  assert.equal(calls, 1); assert.equal(result.status, 'unverified'); assert.equal(result.scenarios.length, 1);
  assert.equal(result.ownerDeathVerified, false); assert.equal(result.noNewPermitCreated, false);
});

test('C6 independent refusal matrix preserves original jobs and the unverified deadline cleanup', { timeout: 180000 }, async t => {
  const batch = await runMaintenanceRefusals({ ownerFactory: options => factory(t, options),
    observeUnits: async () => ({ closed: true, evidence: 'injected-manager-cgroups' }) });
  assert.equal(batch.status, 'verified', JSON.stringify(batch));
  assert.equal(batch.driftFailsClosed, true); assert.equal(batch.terminalCleanupVerified, false);
  assert.deepEqual(batch.scenarios.map(s => s.scenario), ['write-revoked', 'deadline-changed', 'archive-lock-replaced']);
  for (const result of batch.scenarios) {
    for (const field of ['maintenanceRefused', 'noReplacementObserved', 'processesExited', 'noNewPermitCreated', 'commonDeadlineUnchanged', 'originalJobStopped', 'executionRefused', 'noReplay'])
      assert.equal(result[field], true, field + JSON.stringify(result));
    assert.equal(result.failureStatusConsistent, true);
    assert.equal(result.maintenanceFailure.deadline, result.deadline);
    assert.equal(result.maintenanceFailure.cleanup.phase, result.terminal.phase);
    assert.equal(result.maintenanceFailure.grantsPermissions, false);
    assert.equal(result.maintenanceFailure.automaticReplay, false);
    assert.ok(result.elapsedMs < 51000); assert.equal(result.actionTraceComplete, true);
    if (result.scenario === 'deadline-changed') {
      assert.equal(result.terminal.phase, 'unverified'); assert.equal(result.scopeFailurePreserved, true);
      assert.deepEqual(result.diagnostics.stopCalls, []);
      assert.equal(result.maintenanceFailure.authorizationState, 'changed');
      assert.equal(result.maintenanceFailure.originalJobs.state, 'unknown', 'independent exit must not promote original E2 evidence');
    } else {
      assert.equal(result.terminal.phase, 'closed');
      assert.equal(result.diagnostics.stopCalls.filter(r => r === 'controller').length, 1);
      assert.equal(result.maintenanceFailure.originalJobs.state, 'stopped');
    }
  }
});

test('C5 after-T refusal preserves an original stop already locked by earlier native Worker exit', { timeout: 60000 }, async t => {
  const result = await exerciseOwnerInvalidation({ scenario: 'expired', ownerFactory: async options => {
    const owner = await factory(t, options), worker = key(owner.ready.roles.worker.processIdentity);
    const timer = setTimeout(() => {
      void live(worker).then(() => process.kill(worker.pid, 'SIGTERM')).catch(error => { if (!['ENOENT', 'ESRCH'].includes(error.code)) throw error; });
    }, Math.max(1, Date.parse(owner.ready.context.deadline) - Date.now() - 3000));
    t.after(() => clearTimeout(timer)); return owner;
  }, observeUnits: async () => ({ closed: true, evidence: 'injected-manager-cgroups' }) });
  assert.equal(result.status, 'verified', JSON.stringify(result));
  assert.equal(result.observedTerminalReason, 'stop'); assert.equal(result.originalExpiryTerminationVerified, false);
  assert.ok(Date.parse(result.postDeadlineObservedAt) >= Date.parse(result.deadline));
  assert.equal(result.noNewPermitCreated, true); assert.equal(result.originalJobStopped, true);
  assert.equal(result.executionRefused, true); assert.equal(result.noReplay, true);
});
