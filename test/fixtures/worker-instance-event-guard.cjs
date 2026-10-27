'use strict';
// Test-only independent process. Parent supplies an injected driver over IPC, never systemd.
const fs = require('node:fs/promises');
const path = require('node:path');
const { openInstanceRegistry, createInstanceManager } = require('../../src/worker-instances.cjs');
const { createInstanceProtocol } = require('../../src/worker-instance-events.cjs');
const pending = new Map(); let sequence = 0;
const send = value => { if (process.connected) process.send(value, () => {}); };
function request(method, expected, options) {
  const id = ++sequence;
  return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); send({ id, method, expected, options }); });
}
process.on('message', async message => {
  if (message.reply) {
    const p = pending.get(message.id); if (!p) return; pending.delete(message.id);
    if (message.error) p.reject(new Error('INJECTED_DRIVER_FAILED')); else p.resolve(message.value); return;
  }
  if (!message.run) return;
  try {
    const [stateDirectory, directory] = process.argv.slice(2);
    const ledger = JSON.parse(await fs.readFile(path.join(directory, 'ledger.json'), 'utf8'));
    const registry = await openInstanceRegistry({ directory, context: ledger.context });
    const manager = createInstanceManager({ registry, driver: {
      inspect: expected => request('inspect', expected), stop: (expected, options) => request('stop', expected, options)
    } });
    const protocol = await createInstanceProtocol({ registry, manager, generations: message.generations, stateDirectory });
    send({ result: await protocol.runEvent() });
  } catch { send({ result: { verified: false, code: 'WORKER_V2_CHILD_FAILED' } }); }
});
process.on('disconnect', () => process.exit(0));
send({ ready: true });
