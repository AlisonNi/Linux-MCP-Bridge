'use strict';
// Three real private processes in one scope. Native unit/proc-cgroup views remain injected.
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { fixture } = require('./worker-readiness-fixture.cjs');
const { controlFixture } = require('./worker-control-fixture.cjs');
const { createNativeWorkerReadiness } = require('../../src/worker-readiness.cjs');
const { BINDING_POLICY } = require('../../src/worker-native-control.cjs');
const { createSystemdInstanceDriver } = require('../../src/worker-systemd.cjs');
async function pairFixture(t, hierarchy = 'unified-v2', registrationPolicy = null, grants = {}) {
  const base = await fixture(t, hierarchy, grants.workerRuntimeUs || null), controller = await base.registry.allocate('controller'), guard = await base.registry.allocate('guard');
  const status = await base.registry.read('launch-status.json');
  status.generations.controller = controller.generationId; status.generations.guard = guard.generationId;
  const statusFile = path.join(base.directory, 'launch-status.json');
  await fs.writeFile(statusFile, JSON.stringify(status), { mode: 0o600 });
  const publishedStatus = await fs.stat(statusFile, { bigint: true });
  const ready = await createNativeWorkerReadiness({ registry: base.registry, driver: base.driver }).probe();
  if (ready.status !== 'verified') throw new Error('PAIR_WORKER_NOT_VERIFIED');
  const controls = {};
  for (const role of ['controller', 'guard']) {
    const current = await controlFixture(t, role, hierarchy, BINDING_POLICY, base, typeof registrationPolicy === 'object' && registrationPolicy !== null ? registrationPolicy[role] : registrationPolicy, grants);
    controls[role] = { entry: current.controlEntry, props: current.controlProps, pid: current.controlPid,
      info: current.controlInfo, exited: current.controlExited, diagnostic: current.controlDiagnostic, timing: current.controlTiming, driver: current.controlDriver, io: current.controlNativeIO, probe: current.controlProbe, cost: current.controlCost, terminate: current.controlTerminate };
  }
  const afterLaunch = await fs.stat(statusFile, { bigint: true });
  assert.equal(afterLaunch.ino, publishedStatus.ino, 'binding fixture replaced the published launch status');
  assert.equal(afterLaunch.ctimeNs, publishedStatus.ctimeNs, 'binding fixture rewrote the published launch status');
  const calls = [];
  const command = async (exe, args, options) => {
    const selected = Object.values(controls).find(c => c.entry.unit === args[2]);
    if (!selected && args[2] === base.entry.unit) return base.workerNativeIO.command(exe, args, options);
    if (!selected) throw new Error('PAIR_NATIVE_TARGET_REFUSED');
    calls.push([...args]); return selected.io.command(exe, args, options);
  };
  const select = file => file.includes(base.entry.unit) || file === '/proc/' + base.props.MainPID + '/cgroup' ? { io: base.workerNativeIO } : file.includes(controls.guard.entry.unit) || file === '/proc/' + controls.guard.pid + '/cgroup' ? controls.guard : controls.controller;
  const driver = createSystemdInstanceDriver({ registry: base.registry, stagedGuardPolicy: true, command,
    readText: file => select(file).io.readText(file), readdir: file => select(file).io.readdir(file) });
  return { ...base, controls, pairDriver: driver, pairCalls: calls };
}
module.exports = { pairFixture };
