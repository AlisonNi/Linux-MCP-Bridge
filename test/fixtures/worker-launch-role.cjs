'use strict';
// Local synthetic role fixture. Guard readiness is simulated; no unit/cgroup isolation.
let instance, role, starting = false, ending = false;
async function end() {
  if (ending) return; ending = true;
  try { await instance?.stop(); process.exit(0); } catch { process.exit(1); }
}
process.on('message', async message => {
  try {
    if (message?.stop) return void end();
    if (message?.handoff && role === 'controller' && instance) {
      ending = true;
      const result = await instance.maintenanceHandoff();
      process.send?.({ detached: result }, () => process.exit(0)); return;
    }
    if (message?.start && !role) {
      role = message.role;
      if (role === 'worker') instance = await require('../../src/worker-prototype.cjs').startPrototype(message.configPath,
        { runtimeInstanceId: message.runtimeInstanceId });
      process.send?.({ armed: true }, () => {
        // Match the real CLI worker: after its RPC server closes, a fixture-only IPC
        // listener must not keep the stopped process alive and falsify stop evidence.
        if (role === 'worker') process.channel?.unref();
      });
    }
    if (message?.admit && role === 'controller' && !starting) {
      starting = true;
      instance = await require('../../src/worker-mcp.cjs').startWorkerMcp({ configPath: message.configPath, socketPath: message.socketPath,
        expectedRuntimeInstanceId: message.runtimeInstanceId, until: message.deadline });
      instance.completion.then(() => { if (!ending) process.exit(0); }, () => { if (!ending) process.exit(1); });
      process.send?.({ admitted: true, port: instance.port });
    }
  } catch { process.send?.({ failed: true }); process.exitCode = 1; await end(); }
});
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => void end());
process.send?.({ listening: true });
