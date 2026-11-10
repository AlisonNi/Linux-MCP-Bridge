'use strict';
// Independent test owner. Only its parent regression may terminate this process.
const { startupFixture } = require('./worker-native-startup-fixture.cjs');
const cleanups = [];
(async () => {
  const f = await startupFixture({ after: fn => cleanups.push(fn) }), unlock = f.registry.unlock;
  f.registry.unlock = async function(lock) {
    if (lock.kind !== 'execution') return unlock.call(this, lock);
    const entries = (await this.inspect()).entries;
    process.send({ paused: { directory: f.directory, context: f.context,
      identities: Object.fromEntries(entries.map(e => [e.role, e.observed.processIdentity])) } });
    // No unlock is scheduled after the parent kills the original owner.
    await new Promise(() => {});
  };
  await f.startup({ registrationReleaseCoordination: true }).start();
})().catch(() => { if (process.connected) process.send({ failed: true }); }).finally(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup().catch(() => {});
  process.disconnect?.();
});
