'use strict';
// Local synthetic owner. Only private fixture IPC; no native unit API or public listener.
const fs = require('node:fs/promises');
const path = require('node:path');
const { fork } = require('node:child_process');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const { openInstanceRegistry, createInstanceManager } = require('../../src/worker-instances.cjs');
const { attachPrototypeBackend } = require('../../src/worker-mcp.cjs');
const { createInstanceProtocol } = require('../../src/worker-instance-events.cjs');
const { createOwnerBridge } = require('../../src/worker-staged.cjs');
let child, manager, bridge, generations;
async function live(e) {
  try { const p = await processIdentity(e.pid); return p.bootId === e.bootId && p.startTime === e.startTime && !['Z', 'X'].includes(p.state); }
  catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
}
process.on('message', async m => {
  try {
    if (m.launchGuard && !child) {
      child = fork(path.join(__dirname, 'worker-staged-guard.cjs'), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
      child.on('message', async q => {
        if (q.listening) {
          const p = await processIdentity(child.pid); process.send({ guard: { pid: p.pid, bootId: p.bootId, startTime: p.startTime } });
        }
        if (q.configured) process.send({ ready: true });
        if (q.managerRequest && bridge) {
          let reply;
          try { reply = await bridge.handle(q.managerRequest); }
          catch { reply = { id: q.managerRequest.id, ok: false, code: 'WORKER_OWNER_ACTION_UNVERIFIED' }; }
          if (child.connected) child.send({ managerReply: reply });
        }
      });
    }
    if (m.configure) {
      const ledger = JSON.parse(await fs.readFile(path.join(m.directory, 'ledger.json'), 'utf8'));
      const registry = await openInstanceRegistry({ directory: m.directory, context: ledger.context }); generations = m.generations;
      const driver = { inspect: async e => ({ unit: await live(e.processIdentity) ? e : null,
        lastInvocationId: e.invocationId, groupEmpty: !await live(e.processIdentity) }),
        stop: async e => {
          if (e.processIdentity.pid === process.pid || !await live(e.processIdentity)) throw new Error('FIXTURE_STOP_REFUSED');
          process.kill(e.processIdentity.pid, 'SIGTERM');
          const until = Date.now() + 1000; while (await live(e.processIdentity) && Date.now() < until) await new Promise(r => setTimeout(r, 10));
          return { matched: !await live(e.processIdentity) };
        } };
      manager = createInstanceManager({ registry, driver });
      const backend = await attachPrototypeBackend({ configPath: path.join(m.stateDirectory, 'prototype.json'),
        socketPath: path.join(m.stateDirectory, 'worker.sock'), expectedRuntimeInstanceId: ledger.context.workerRuntimeInstanceId, until: ledger.context.deadline });
      const protocol = await createInstanceProtocol({ registry, manager, generations, stateDirectory: m.stateDirectory });
      await protocol.prepare(backend);
      const p = await processIdentity(), guard = (await registry.inspect()).entries.find(e => e.role === 'guard').observed.processIdentity;
      bridge = createOwnerBridge({ registry, manager, generations, guardIdentity: guard });
      child.send({ configure: true, directory: m.directory, stateDirectory: m.stateDirectory, generations,
        ownerIdentity: { pid: p.pid, bootId: p.bootId, startTime: p.startTime } });
    }
    if (m.hold && manager) { await manager.acquire(generations); process.send({ held: true }); }
  } catch { process.send?.({ failed: true }); }
});
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => {
  if (child && child.exitCode === null && child.signalCode === null) {
    child.once('exit', () => process.exit(0)); child.send({ stop: true });
  } else process.exit(0);
});
process.send?.({ listening: true });
