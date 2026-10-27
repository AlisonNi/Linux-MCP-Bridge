'use strict';
// Test process only. The parent supplies an injected manager over IPC; no dynamic require,
// systemctl adapter, token or command text is accepted from arguments/messages.
const { createInjectedGuardManager, runGuardEvent } = require('../../src/worker-guard.cjs');
let nextId = 0;
const pending = new Map();
process.on('message', message => {
  const item = pending.get(message?.id); if (!item) return; pending.delete(message.id);
  if (message.error) item.reject(new Error('WORKER_GUARD_TEST_MANAGER_REFUSED'));
  else item.resolve(message.result);
});
const methods = Object.fromEntries(['acquire', 'snapshot', 'stopController', 'stopWorker', 'finish'].map(method => [method,
  (...args) => new Promise((resolve, reject) => {
    const id = ++nextId; pending.set(id, { resolve, reject });
    process.send({ type: 'manager', id, method, args }, error => { if (error) { pending.delete(id); reject(error); } });
  })]));
runGuardEvent({ stateDirectory: process.argv[2], manager: createInjectedGuardManager(methods) }).then(result => {
  process.send({ type: 'result', result }, () => process.exit(result.verified ? 0 : 2));
}).catch(() => { process.send({ type: 'failed' }, () => process.exit(2)); });
