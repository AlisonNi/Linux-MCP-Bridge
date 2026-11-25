'use strict';
const { mkTempDir } = require('../../scripts/lb-temp-root.cjs');
// Synthetic persisted records only. No workers, sockets, manager or commands.
const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const immutable = ['launch-owner.json', 'launch-status.json', 'bootstrap-issued.json', 'bootstrap-complete.json', 'native-registration-request.json',
  'native-registration-commit.json', 'native-controller-request.json', 'native-guard-request.json', 'terminal-offer-v1.json'];
async function recordsFixture(t) {
  const base = await mkTempDir('.lb-tr-'), directory = path.join(base, 's'), root = path.join(base, 'p');
  await fs.mkdir(directory, { mode: 0o700 }); await fs.mkdir(root, { mode: 0o700 });
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const st = await fs.stat(root), self = await processIdentity(), executionId = crypto.randomUUID(), wall = Date.now();
  const context = { bootId: self.bootId, workerRuntimeInstanceId: crypto.randomUUID(), authorizationHash: 'a'.repeat(64), deadline: new Date(wall + 600000).toISOString(),
    workspace: { id: 'review-records-only', root, dev: String(st.dev), ino: String(st.ino) } };
  const data = Object.fromEntries(immutable.map(n => [n, { synthetic: true }]));
  data['launch-owner.json'] = { version: 2, mode: 'staged-guard', launchId: crypto.randomUUID(), context,
    owner: { pid: self.pid, bootId: self.bootId, startTime: self.startTime }, clockAnchor: { version: 1, bootId: self.bootId,
      deadline: context.deadline, wallMs: wall, monotonicUs: (process.hrtime.bigint() / 1000n).toString() } };
  data['terminal-offer-v1.json'] = { version: 1, executionId, scopeHash: 'b'.repeat(64), capability: 'c'.repeat(64), expiryEventId: crypto.randomUUID() };
  data['ledger.json'] = { version: 2, context, entries: ['controller', 'worker', 'guard'].map(role => ({ role, state: 'bound', generationId: crypto.randomUUID(), unit: role, observed: { synthetic: true } })), execution: { leaseId: crypto.randomUUID(), state: 'complete' } };
  const dir = await fs.stat(directory), anchor = { version: 1, executionId, contextHash: hash(context), directoryIdentity: { dev: String(dir.dev), ino: String(dir.ino) },
    immutableHashes: Object.fromEntries(immutable.map(n => [n, hash(data[n])])),
    entryHashes: Object.fromEntries(data['ledger.json'].entries.map(e => [e.role, hash(e)])), initialExecutionHash: hash(data['ledger.json'].execution) };
  async function write(name, value) { await fs.writeFile(path.join(directory, name), JSON.stringify(value), { mode: 0o600 }); data[name] = value; }
  for (const [n, v] of Object.entries(data)) await write(n, v);
  const event = { eventId: crypto.randomUUID(), executionId, reason: 'stop' };
  const common = { version: 1, executionId, eventId: event.eventId, requestHash: hash(event), status: 'stopped', received: true,
    notifyAttempted: true, readyObserved: true, controllerExitVerified: true, workerExitVerified: true, guardExitVerified: false,
    actionMayHaveCompleted: true, verified: false, admitted: false, deploymentReady: false, evidence: 'local-injected-only' };
  async function claimed() {
    await write('terminal-claim-v1.json', { version: 1, executionId, eventId: event.eventId, requestHash: hash(event), until: wall + 60000,
      untilMonotonicUs: (BigInt(data['launch-owner.json'].clockAnchor.monotonicUs) + 60000000n).toString() });
    const lease = { version: 2, kind: 'terminal-execution', executionId, leaseId: crypto.randomUUID(), owner: self };
    await write('lease.json', lease); data['ledger.json'].execution = { leaseId: lease.leaseId, state: 'active' }; await write('ledger.json', data['ledger.json']);
  }
  async function stopped() {
    await claimed(); for (const e of data['ledger.json'].entries) if (e.role !== 'guard') e.state = 'retired';
    await write('ledger.json', data['ledger.json']); await write('terminal-result-v1.json', structuredClone(common));
  }
  async function finished() { await stopped(); await write('terminal-finish-v1.json', { ...common, guardExitVerified: true, released: false }); }
  async function closed() {
    await finished(); data['ledger.json'].execution.state = 'complete'; for (const e of data['ledger.json'].entries) e.state = 'retired';
    await write('ledger.json', data['ledger.json']); await fs.unlink(path.join(directory, 'lease.json')); delete data['lease.json'];
    await write('terminal-closed-v1.json', { ...common, guardExitVerified: true, verified: true, released: true });
  }
  return { directory, root, anchor, event, data, common, write, claimed, stopped, finished, closed };
}
module.exports = { recordsFixture, hash };
