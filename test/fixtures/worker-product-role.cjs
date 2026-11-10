'use strict';
// Only this explicit test wrapper enables a product supervisor in original roles.
const { startNativeControl } = require('../../src/worker-native-control.cjs');
const { openNativeWorkerState } = require('../../src/worker-submission.cjs');
const { startTerminalRole } = require('../../src/worker-terminal.cjs');
const { startLocalProductController } = require('../../src/worker-product-controller.cjs');
const role = process.argv[2], directory = process.argv[3];
let control, terminal, product, stopping;
const send = value => { if (process.connected) process.send(value, () => {}); };
function stop() { return stopping ||= (async () => { await product?.stop(); await terminal?.stop(); await control?.stop(); })(); }
(async () => {
  control = await startNativeControl(role, directory);
  process.on('message', async message => {
    if (message?.kind !== 'terminal-prepare' || terminal) return;
    try {
      const registry = await openNativeWorkerState(directory);
      terminal = await startTerminalRole({ registry, role, relinquish: () => control.stop(),
        notify: async () => { send({ kind: 'terminal-notify' }); },
        onClosed: () => { void stop().finally(() => process.exit(0)); } });
      if (role === 'controller') product = await startLocalProductController({ registry, terminal,
        onChild: identity => send({ kind: 'product-child', identity }) });
      send({ kind: 'terminal-prepared', role });
    } catch { send({ kind: 'terminal-refused', role }); }
  });
  console.log(JSON.stringify({ productLab: true, admissionClosed: true }));
})().catch(() => { process.exitCode = 1; });
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { void stop().then(() => process.exit(0), () => process.exit(1)); });
process.once('disconnect', () => { void stop().then(() => process.exit(0), () => process.exit(1)); });
