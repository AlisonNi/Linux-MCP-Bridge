'use strict';
// Distinct test process, private config path only. No bearer URLs/tokens on stdout or argv.
const { startWorkerMcp } = require('../../src/worker-mcp.cjs');
startWorkerMcp({ configPath: process.argv[2], socketPath: process.argv[3], expectedRuntimeInstanceId: process.argv[4], until: process.argv[5] })
  .then(instance => {
    let ending = false;
    const end = async action => {
      if (ending) return; ending = true;
      try {
        const result = await (action === 'handoff' ? instance.maintenanceHandoff() : action === 'panic' ? instance.panic() : instance.stop());
        process.send?.({ finished: true, result }, () => process.exit(0));
      } catch { process.send?.({ failed: true }, () => process.exit(1)); }
    };
    process.on('message', message => { if (['handoff', 'stop', 'panic'].includes(message?.action)) void end(message.action); });
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => void end('stop'));
    process.send?.({ ready: true, port: instance.port });
  }).catch(() => { process.send?.({ failed: true }, () => process.exit(1)); });
