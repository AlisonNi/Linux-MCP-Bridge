'use strict';
// Synthetic role process. No actual sd_notify/systemd actions; cgroups are fixture evidence.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
let guard, protocol, registry, generations, stateDirectory, ending = false;
const replies = new Map();
let terminalLatched = false;
const watchdog = setInterval(async () => {
  if (!guard || ending) return;
  try {
    const state = guard.tick();
    if (state.deadlineReached && !terminalLatched) {
      terminalLatched = true;
      const selected = process.connected ? protocol : await fallback(), store = await selected.openStore();
      await store.latchStop('expired');
      const event = await store.read('guard-event.json') || await selected.writeEvent('expired');
      await run(event);
    }
  } catch { guard?.dispose(); process.exit(1); }
}, 50);
watchdog.unref();
function request(method, params) {
  if (!process.connected) return Promise.reject(new Error('WORKER_OWNER_UNAVAILABLE'));
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { replies.delete(id); reject(new Error('WORKER_OWNER_REPLY_UNVERIFIED')); }, 1400);
    replies.set(id, value => { clearTimeout(timer); value.ok ? resolve(value.value) : reject(new Error('WORKER_OWNER_ACTION_UNVERIFIED')); });
    process.send({ managerRequest: { id, method, params } });
  });
}
async function fallback() {
  const { createInstanceManager } = require('../../src/worker-instances.cjs');
  const { createInstanceProtocol } = require('../../src/worker-instance-events.cjs');
  const { processIdentity } = require('../../src/worker-prototype.cjs');
  const live = async e => {
    try { const p = await processIdentity(e.pid); return p.bootId === e.bootId && p.startTime === e.startTime && !['Z', 'X'].includes(p.state); }
    catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
  };
  // Only the private synthetic fixture uses PID signals. Production fallback requires the native driver.
  const driver = { inspect: async e => ({ unit: await live(e.processIdentity) ? e : null,
    lastInvocationId: e.invocationId, groupEmpty: !await live(e.processIdentity) }),
    stop: async e => {
      if (e.processIdentity.pid === process.pid || !await live(e.processIdentity)) throw new Error('FIXTURE_STOP_REFUSED');
      process.kill(e.processIdentity.pid, 'SIGTERM');
      const until = Date.now() + 1000; while (await live(e.processIdentity) && Date.now() < until) await new Promise(r => setTimeout(r, 10));
      return { matched: !await live(e.processIdentity) };
    } };
  return createInstanceProtocol({ registry, manager: createInstanceManager({ registry, driver }), generations, stateDirectory });
}
async function run(event, disconnected = false) {
  if (ending || !guard) return; ending = true;
  let result;
  try {
    const selected = { eventId: event.eventId, reason: event.reason, bindingHash: event.bindingHash || guard.bindingHash };
    result = await (disconnected ? guard.ownerDisconnected(selected) : guard.trigger(selected));
  } catch { result = { verified: false, status: 'unverified', guardExitVerified: false }; }
  guard.dispose();
  await fs.writeFile(path.join(stateDirectory, 'staged-guard-result.json'), JSON.stringify(result), { mode: 0o600 });
  if (process.connected) process.send({ result }, () => process.exit(0)); else process.exit(0);
}
process.on('message', async message => {
  if (message.managerReply) { const r = message.managerReply; const done = replies.get(r.id); replies.delete(r.id); done?.(r); return; }
  try {
    if (message.start) { process.send({ armed: true }); return; }
    if (message.configure && !guard) {
      const { openInstanceRegistry, createInstanceManagerProxy } = require('../../src/worker-instances.cjs');
      const { createInstanceProtocol } = require('../../src/worker-instance-events.cjs');
      const { createStagedGuard } = require('../../src/worker-staged.cjs');
      stateDirectory = message.stateDirectory; generations = message.generations;
      const ledger = JSON.parse(await fs.readFile(path.join(message.directory, 'ledger.json'), 'utf8'));
      registry = await openInstanceRegistry({ directory: message.directory, context: ledger.context });
      protocol = await createInstanceProtocol({ registry, manager: createInstanceManagerProxy({ registry, request }), generations, stateDirectory });
      guard = createStagedGuard({ binding: protocol.binding, ownerIdentity: message.ownerIdentity,
        notify: async value => { if (value !== 'READY=1') throw new Error('FIXTURE_NOTIFY_REFUSED'); },
        execute: async event => {
          const selected = process.connected ? protocol : await fallback(), store = await selected.openStore();
          const actual = await store.read('guard-event.json');
          if (actual?.eventId !== event.eventId || actual.reason !== event.reason || actual.bindingHash !== event.bindingHash)
            throw new Error('FIXTURE_EVENT_REFUSED');
          const result = await selected.runEvent();
          if (process.connected) process.send({ eventDiagnostic: { code: result.code, verified: result.verified, status: result.status } });
          return result;
        } });
      await guard.arm(); process.send({ configured: true }); return;
    }
    if (message.trigger) return void run(message.trigger);
    if (message.stop) { guard?.dispose(); process.exit(0); }
  } catch { process.send?.({ failed: true }); }
});
process.once('disconnect', async () => {
  if (!guard || ending) return process.exit(0);
  try { const local = await fallback(); await run(await local.writeEvent('stop'), true); }
  catch { process.exit(1); }
});
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { guard?.dispose(); process.exit(0); });
process.send?.({ listening: true });
