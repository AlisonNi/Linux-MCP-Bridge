'use strict';
// Fixture-only original owner. Foreground startup with a substitute manager;
// parent owns the managed directory and removes it after post-exit CLI queries.
const { nativeProductFixture } = require('./worker-native-product-fixture.cjs');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const { key } = require('../../src/worker-product-scope.cjs');
const { mcpClient } = require('../../scripts/worker-mcp-check.cjs');
const { runOwnerForeground } = require('../../scripts/owner-start.cjs');
const { connectOwnerMaintenance } = require('../../src/worker-owner-maintenance.cjs');
const cleanups = [];
(async () => {
  const f = await nativeProductFixture({ after: fn => cleanups.push(fn), diagnostic: () => {} }, { deferRegistry: true });
  const startupSignal = process.argv[2] === 'startup-signal';
  if (startupSignal) f.afterSubmit = role => {
    if (role === 'worker') process.kill(process.pid, 'SIGINT');
  };
  let outcome;
  try {
    outcome = await runOwnerForeground({ directory: f.directory, workspaceId: f.workspace.id, transportDirectory: f.transportDirectory }, {
      bindManager: f.bindManager,
      async publishReady(ready) {
        if (startupSignal) throw new Error('OWNER_HOST_FIXTURE_UNEXPECTED_READY');
        const control = await connectOwnerMaintenance(ready.descriptorPath);
        const { result: state } = await control.request({ action: 'status' });
        const ledger = await f.registry.inspect();
        const client = await mcpClient(state.port, f.workspace.token);
        const job = (await client.call('run_command', { command: "printf 'ab界cd'", waitMs: 3000 })).structuredContent;
        if (job.archiveState !== 'complete' || !job.success) throw new Error('OWNER_HOST_FIXTURE_JOB_FAILED');
        const message = { ...ready, directory: f.directory, jobId: job.jobId, owner: key(await processIdentity()),
          roles: ledger.entries.map(e => e.observed.processIdentity), mcp: state.mcpProcessIdentity,
          receiver: key(await processIdentity(f.receiver.pid)) };
        await new Promise((resolve, reject) => process.send(message, e => e ? reject(e) : resolve()));
        process.disconnect();
      }
    });
  }
  finally {
    if (f.receiver.exitCode === null && f.receiver.signalCode === null) {
      const exited = new Promise(resolve => f.receiver.once('exit', resolve));
      f.receiver.kill('SIGTERM'); await exited;
    }
  }
  if (startupSignal) await new Promise((resolve, reject) => process.send({ directory: f.directory, ...outcome },
    error => error ? reject(error) : resolve()));
  process.stdout.write(JSON.stringify({ status: outcome.ownerOutcome.phase, stopCalls: f.stopCalls }) + '\n');
})().catch(async () => {
  process.exitCode = 2;
  for (const cleanup of cleanups) try { await cleanup(); } catch { process.stderr.write('OWNER_HOST_FIXTURE_CLEANUP_UNVERIFIED\n'); }
  process.stderr.write('OWNER_HOST_FIXTURE_FAILED\n');
});
