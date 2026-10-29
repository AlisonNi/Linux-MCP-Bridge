'use strict';
// An actual independent original owner, killed only by its parent regression.
const { pairFixture } = require('./worker-control-pair-fixture.cjs');
const { createControlPairBinding } = require('../../src/worker-control-pair.cjs');
const { createControlRegistration } = require('../../src/worker-control-registration.cjs');
const { REGISTRATION_POLICY } = require('../../src/worker-native-control.cjs');
const policy = process.argv[2] || REGISTRATION_POLICY;
const cleanups = [];
(async () => {
  const f = await pairFixture({ after: fn => cleanups.push(fn) }, 'unified-v2', policy);
  if ((await createControlPairBinding({ registry: f.registry, driver: f.pairDriver }).bind()).status !== 'verified') throw new Error('BIND_REFUSED');
  const coordinator = createControlRegistration({ registry: f.registry, driver: f.pairDriver, registrationPolicy: policy, prepare: async () => {
    const entries = (await f.registry.inspect()).entries;
    process.send({ paused: { directory: f.directory, context: f.context, token: f.workspace.token,
      identities: Object.fromEntries(entries.map(e => [e.role, e.observed.processIdentity])),
      generations: (await f.registry.read('launch-status.json')).generations } });
    await new Promise(resolve => process.once('message', resolve));
    throw new Error('NO_REGISTRATION_AFTER_OWNER_ABORT');
  } });
  await coordinator.register();
})().catch(() => { process.send?.({ failed: true }); process.exitCode = 1; }).finally(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup().catch(() => {});
  process.disconnect?.();
});
