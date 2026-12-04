'use strict';
const { mkTempDir } = require('../../scripts/lb-temp-root.cjs');
// Real files + an explicitly controlled scheduler gap, never a live-service probe.
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { openInstanceRegistry } = require('../../src/worker-instances.cjs');
const { createPausedReadBudget, createPausedStateReader } = require('../../src/worker-registration-state.cjs');
const { createPausedLedgerReader } = require('../../src/worker-registration-ledger.cjs');
const { REGISTRATION_POLICY, IR1_REGISTRATION_POLICY, LIR1_REGISTRATION_POLICY, policyMode } = require('../../src/worker-registration-policy.cjs');
const { createControlRefusalReporter, parseControlRefusal } = require('../../src/worker-control-diagnostics.cjs');
const POLICIES = Object.freeze({ v3: REGISTRATION_POLICY, v4: IR1_REGISTRATION_POLICY, v5: LIR1_REGISTRATION_POLICY });
async function runInterleavingCase({ policy, kind, point, change = 'transition' }) {
  if (!Object.hasOwn(POLICIES, policy) || !['state', 'ledger'].includes(kind) || !['NAMED', 'CURRENT'].includes(point) ||
      !['identical', 'transition', 'wrong-data', 'revoked', 'bad-mode'].includes(change)) throw new Error('INTERLEAVE_OPTIONS_INVALID');
  const base = await mkTempDir('.lb-ri-');
  const mode = policyMode(POLICIES[policy]);
  const recovery = kind === 'state' ? mode.identityRecheck : mode.ledgerIdentityRecheck;
  const identityReason = kind === 'state' ? 'STATE_FILE' : 'LEDGER_OBSERVATION'; let originalOpen, installed, replaced = false, publicationCompleted = false, publishing = false, opens = 0, stats = 0, checks = 0, allowed = true;
  const result = { policy, kind, point, change, evidence: 'real-files-controlled-interleave', expectedAcceptance: ['identical', 'transition'].includes(change) &&
    (kind === 'state' ? mode.identityRecheck : mode.ledgerIdentityRecheck), accepted: false, opens: 0, refusal: null, cleanupVerified: false };
  try {
    const root = path.join(base, 'p'), directory = path.join(base, 's');
    await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(directory, { mode: 0o700 });
    const st = await fs.stat(root), deadline = new Date(Date.now() + 15000).toISOString();
    const registry = await openInstanceRegistry({ directory, context: { bootId: (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim(),
      workerRuntimeInstanceId: crypto.randomUUID(), workspace: { id: 'registration-interleave', root, dev: String(st.dev), ino: String(st.ino) }, deadline, authorizationHash: 'a'.repeat(64) } });
    const status = { version: 2, mode: 'staged-guard', launchId: crypto.randomUUID(), phase: 'starting',
      generations: Object.fromEntries(['worker', 'controller', 'guard'].map(r => [r, crypto.randomUUID()])) };
    const initialLedger = await registry.inspect(), stateFile = path.join(directory, 'launch-status.json');
    await fs.writeFile(stateFile, JSON.stringify(status), { mode: 0o600 });
    const file = kind === 'state' ? stateFile : path.join(directory, 'ledger.json'), budget = createPausedReadBudget(registry);
    const validate = async () => { checks++; if (!allowed || Date.now() >= Date.parse(deadline)) throw Object.assign(new Error('ORIGINAL_SCOPE_REFUSED'), { code: 'WORKER_NATIVE_AUTHORIZATION_CHANGED' }); await registry.check(); };
    const reader = kind === 'state' ? createPausedStateReader({ registry, budget, status, validate, identityRecheck: mode.identityRecheck }) :
      createPausedLedgerReader({ registry, budget, entries: [], validate, identityRecheck: mode.ledgerIdentityRecheck });
    async function publish() {
      if (change === 'revoked') allowed = false;
      const next = kind === 'state' ? { ...status, ...(change === 'transition' ? { phase: 'registering' } : {}),
        ...(change === 'wrong-data' ? { launchId: crypto.randomUUID() } : {}) } :
        { ...initialLedger, ...(change === 'transition' ? { execution: { leaseId: crypto.randomUUID(), state: 'active' } } : {}),
          ...(change === 'wrong-data' ? { context: { ...initialLedger.context, authorizationHash: 'b'.repeat(64) } } : {}) };
      if (kind === 'ledger' && !['bad-mode', 'wrong-data'].includes(change)) await registry.save(next);
      else {
await fs.writeFile(file + '.publisher', JSON.stringify(next), { mode: 0o600 });
        if (change === 'bad-mode') await fs.chmod(file + '.publisher', 0o644);
        await fs.rename(file + '.publisher', file);
      }
    }
    originalOpen = fs.open;
    installed = fs.open = async function(name, ...args) {
      const handle = await originalOpen(name, ...args);
      if (name !== file || publishing) return handle;
      opens++; if (replaced) return handle; const stat = handle.stat.bind(handle);
      handle.stat = async (...args) => {
        const snapshot = await stat(...args); stats++;
        // Return a REAL stat snapshot; schedule the REAL rename before the
        // reader's next pathname observation. No fabricated nlink/inode values.
        if (!replaced && stats === (point === 'NAMED' ? 2 : 3)) { replaced = true; publishing = true; try { await publish(); publicationCompleted = true; } finally { publishing = false; } }
        return snapshot;
      };
      return handle;
    };
    try { if (kind === 'state') await reader.read(); else await reader.inspect(); result.accepted = true; }
    catch (error) { let line; createControlRefusalReporter('guard', s => { line = s.trimEnd(); }).report('registration-request', 'paused', error); result.refusal = parseControlRefusal(line); }
    result.opens = opens; result.scopeChecks = checks; result.replacementScheduled = replaced; result.publicationCompleted = publicationCompleted;
    result.expectedReason = result.expectedAcceptance ? null : change === 'revoked' && recovery ? 'AUTHORIZATION_CHANGED' :
      change === 'wrong-data' && recovery ? kind === 'state' ? 'STATE_DATA' : 'LEDGER_DATA' : identityReason;
    result.passed = replaced && publicationCompleted && result.accepted === result.expectedAcceptance &&
      (result.accepted ? opens === 2 : result.refusal?.reason === result.expectedReason);
    return result;
  } finally {
    if (fs.open === installed) fs.open = originalOpen;
    await fs.rm(base, { recursive: true, force: true }); result.cleanupVerified = true;
  }
}
async function runInterleavingMatrix({ signal } = {}) {
  const cases = [];
  for (const policy of Object.keys(POLICIES)) for (const kind of ['state', 'ledger']) for (const point of ['NAMED', 'CURRENT'])
    for (const change of ['identical', 'transition', 'wrong-data', 'revoked', 'bad-mode']) {
      if (signal?.aborted) return { evidence: 'real-files-controlled-interleave', passed: false, aborted: true, cases };
      cases.push(await runInterleavingCase({ policy, kind, point, change }));
    }
  return { evidence: 'real-files-controlled-interleave', passed: cases.every(r => r.passed && r.cleanupVerified), aborted: false, cases };
}
module.exports = { POLICIES, runInterleavingCase, runInterleavingMatrix };
