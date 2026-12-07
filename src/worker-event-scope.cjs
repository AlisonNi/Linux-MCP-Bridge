'use strict';
const { workspaceWorkerAllowed } = require('./public.cjs');
// Shared read-only registered scope. It grants no transport, lease or action authority.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { nativeLaunchBudget } = require('./worker-submission.cjs');
const { sampleClock } = require('./worker-activation.cjs');
const { loadPrototype, processIdentity } = require('./worker-prototype.cjs');
const { authorizationFingerprint } = require('./worker-guard.cjs');
const { parseInstanceBinding, openInstanceGuardStore } = require('./worker-lifecycle.cjs');
const { matchesRequests, matchesIssued, commitRecord } = require('./worker-registration-policy.cjs');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const key = p => ({ pid: p.pid, bootId: p.bootId, startTime: p.startTime });
const fail = () => { throw new Error('WORKER_EVENT_READINESS_UNVERIFIED'); };
async function readScope(registry, side, terminalPreparation) {
  await registry.check();
  const owner = await registry.read('launch-owner.json'), status = await registry.read('launch-status.json'), ledger = await registry.inspect();
  const config = await loadPrototype(path.join(registry.directory, 'prototype.json')), self = key(await processIdentity());
  const root = registry.context.workspace, st = await fs.lstat(root.root);
  if (owner?.version !== 2 || owner.mode !== 'staged-guard' || !same(owner.context, registry.context) || (side === 'owner' ? !same(owner.owner, self) :
      !(terminalPreparation ? ['controller', 'guard'] : ['guard']).includes(side) || !same(ledger.entries.find(e => e.role === side)?.observed?.processIdentity, self)) ||
      status?.phase !== 'registering' || status.version !== 2 || status.mode !== owner.mode || status.launchId !== owner.launchId ||
      !status.generations || Object.keys(status.generations).sort().join(',') !== 'controller,guard,worker' ||
      ledger.entries.length !== 3 || ledger.entries.some(e => e.state !== 'bound' || status.generations[e.role] !== e.generationId || e.observed.processIdentity.pid === owner.owner.pid) ||
      ledger.execution?.state !== 'complete' || await registry.read('lease.json') !== null ||
      !st.isDirectory() || st.isSymbolicLink() || await fs.realpath(root.root) !== root.root || String(st.dev) !== root.dev || String(st.ino) !== root.ino ||
      !workspaceWorkerAllowed(config.workspace) || config.workspace.id !== root.id || config.workspace.root !== root.root ||
      config.deadline !== Date.parse(registry.context.deadline) || authorizationFingerprint(config.workspace, config.deadline) !== registry.context.authorizationHash) fail();
  nativeLaunchBudget(owner.clockAnchor, registry.context, sampleClock());
  const binding = parseInstanceBinding({ version: 2, ...Object.fromEntries(ledger.entries.map(e => [e.role, e.observed])), generations: status.generations,
    workspace: root, workerRuntimeInstanceId: registry.context.workerRuntimeInstanceId, deadline: registry.context.deadline });
  const proof = await registry.read('bootstrap-complete.json'), issued = await registry.read('bootstrap-issued.json');
  const record = await registry.read('native-registration-request.json'), commit = await registry.read('native-registration-commit.json');
  if (!proof || !issued || !record || !matchesIssued(issued, record) ||
      !matchesRequests(record, { controller: await registry.read('native-controller-request.json'), guard: await registry.read('native-guard-request.json') }) || proof.registered !== true || proof.bindingHash !== hash(binding) || proof.contextHash !== hash(registry.context) ||
      !same({ ...issued, registered: true, bindingHash: proof.bindingHash, registrationHash: proof.registrationHash }, proof) ||
      !same(proof.generations, status.generations) || proof.launchId !== owner.launchId || proof.registrationId !== record.registrationId || record.contextHash !== hash(registry.context) || record.entriesHash !== hash(ledger.entries) ||
      record.launchId !== owner.launchId || !same(record.generations, status.generations) ||
      !same(commit, commitRecord(record, hash(proof)))) fail();
  const store = await openInstanceGuardStore(registry.directory, binding), lifecycle = await store.readLifecycle();
  const registration = await store.read('guard-registration.json');
  if (hash(registration) !== proof.registrationHash || registration?.bindingHash !== hash(binding) || registration.authorizationHash !== registry.context.authorizationHash ||
      ['stop', 'permit', 'consumed', 'receipt'].some(k => lifecycle.records[k])) fail();
  for (const file of ['guard-event.json', 'guard-claim.json', 'guard-result.json', 'guard-finish.json']) if (await store.read(file)) fail();
  // E2 owns a separate, explicit handoff. E1 never adopts that execution scope.
  if (!terminalPreparation && await registry.read('terminal-offer-v1.json')) fail();
  if (terminalPreparation && record.registrationPolicy !== require('./worker-registration-policy.cjs').LIR1_REGISTRATION_POLICY) fail();
  return { owner, status, ledger, binding, proof, issued, record, commit, registration, workspace: config.workspace };
}

async function readRegisteredEventScope(registry, { side = 'owner' } = {}) { return readScope(registry, side, false); }
// Read-only preparation only: no permit, lease or action is granted here.
async function readRegisteredTerminalScope(registry, { side = 'owner' } = {}) { return readScope(registry, side, true); }
module.exports = { readRegisteredEventScope, readRegisteredTerminalScope };
