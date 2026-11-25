'use strict';
const { mkTempDir } = require('../../scripts/lb-temp-root.cjs');
// Local-only, fully injected fixture for the Native Startup Abort contract.
// No systemd unit, no systemctl command, no process kill: every stop action is
// a recorded JS substitute. Registry files are real private 0600 artifacts.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { openInstanceRegistry } = require('../../src/worker-instances.cjs');
const { processIdentity } = require('../../src/worker-prototype.cjs');
const { authorizationFingerprint } = require('../../src/worker-guard.cjs');
const { sampleClock, createActivationAnchor } = require('../../src/worker-activation.cjs');
const A = require('../../src/worker-native-startup-abort.cjs');
const hex = () => crypto.randomBytes(16).toString('hex');

async function writeState(directory, name, value) {
  const h = await fs.open(path.join(directory, name), 'wx', 0o600);
  try { await h.writeFile(JSON.stringify(value)); await h.sync(); } finally { await h.close(); }
}

async function abortFixture(t, { duration = 45000 } = {}) {
  const base = await mkTempDir('.lb-startup-abort-');
  const root = path.join(base, 'p'), directory = path.join(base, 's');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  await fs.mkdir(root, { mode: 0o700 });
  await fs.mkdir(directory, { mode: 0o700 });
  const st = await fs.stat(root), self = await processIdentity();
  const deadline = new Date(Date.now() + duration).toISOString();
  const workspace = { id: 'startup-abort-fixture', root, name: 'startup abort fixture',
    token: crypto.randomBytes(32).toString('hex'), enabled: true, commands: true, write: true, shell: false, desktop: false };
  const context = { bootId: self.bootId, workerRuntimeInstanceId: crypto.randomUUID(),
    workspace: { id: workspace.id, root, dev: String(st.dev), ino: String(st.ino) },
    deadline, authorizationHash: authorizationFingerprint(workspace, Date.parse(deadline)) };
  const registry = await openInstanceRegistry({ directory, context });
  const origin = sampleClock();
  const owner = { version: 2, mode: 'staged-guard', launchId: crypto.randomUUID(), context: registry.context,
    owner: { pid: self.pid, bootId: self.bootId, startTime: self.startTime },
    clockAnchor: createActivationAnchor(registry.context, origin) };
  const generations = { worker: crypto.randomUUID(), controller: crypto.randomUUID(), guard: crypto.randomUUID() };
  const status = { version: 2, mode: 'staged-guard', launchId: owner.launchId, phase: 'starting', generations };
  await writeState(directory, 'launch-owner.json', owner);
  await writeState(directory, 'launch-status.json', status);
  const T = Date.parse(context.deadline);
  const untilWall = Math.min(origin.wallMs + 45000, T);
  const untilMono = BigInt(origin.monotonicUs) + BigInt(Math.max(0, untilWall - origin.wallMs)) * 1000n;
  let now = { wallMs: origin.wallMs, monotonicUs: origin.monotonicUs };
  const clock = () => ({ ...now });
  const units = { worker: 'localbridge-worker-v2-' + hex() + '.service',
    controller: 'localbridge-controller-v2-' + hex() + '.service',
    guard: 'localbridge-guard-v2-' + hex() + '.service' };
  const expectedByUnit = new Map();
  const prefix = `/user.slice/user-${process.getuid()}.slice/user@${process.getuid()}.service/app.slice/`;
  const f = { registry, directory, context, owner, status, generations, units, T, untilWall, untilMono, origin,
    permit: null, stops: [], identityCalls: [], observations: [], beforeStop: null, beforeObserve: null,
    identityMode: {}, stopBehavior: {}, observation: {}, clock: {
      now: () => ({ ...now }),
      advance: ms => { now = { wallMs: now.wallMs + ms, monotonicUs: (BigInt(now.monotonicUs) + BigInt(ms) * 1000n).toString() }; },
      rewind: ms => { now = { wallMs: now.wallMs - ms, monotonicUs: (BigInt(now.monotonicUs) - BigInt(ms) * 1000n).toString() }; }
    } };
  f.expected = unit => {
    if (!expectedByUnit.has(unit)) expectedByUnit.set(unit, Object.freeze({ unit, invocationId: hex(),
      processIdentity: Object.freeze({ pid: process.pid + 1, bootId: self.bootId, startTime: self.startTime }),
      controlGroup: prefix + unit }));
    return expectedByUnit.get(unit);
  };
  f.setState = async (name, value) => { await fs.writeFile(path.join(directory, name), JSON.stringify(value), { mode: 0o600 }); };
  f.writeE2 = name => f.setState(name, { version: 1, executionId: crypto.randomUUID() });
  f.arm = (extra = {}) => { f.permit = A.issueStartupAbort({ registry, owner, status, untilWall, untilMono, clock, ...extra }); return f.permit; };
  f.register = (role, overrides = {}) => A.registerStartupAbortTarget(f.permit, role,
    { unit: units[role], generationId: generations[role], ...overrides });
  f.unacknowledged = (role, unit = units[role]) => A.noteStartupAbortUnacknowledged(f.permit, role, unit);
  f.driver = Object.freeze({
    async startupIdentity(unit) {
      f.identityCalls.push(unit);
      const mode = f.identityMode[unit] || 'verified';
      if (mode === 'absent') return Object.freeze({ unit, absent: true, snapshotsMatch: true });
      if (mode === 'unverified') return Object.freeze({ unit, absent: false, expected: f.expected(unit), snapshotsMatch: false });
      return Object.freeze({ unit, absent: false, expected: f.expected(unit), snapshotsMatch: true });
    },
    async abortStartupUnit(expected, { permit } = {}) {
      if (f.beforeStop) await f.beforeStop(expected);
      // Same second authority/identity check the real adapter performs.
      await A.verifyStartupAbort(registry, permit, expected, 'stop');
      f.stops.push(Object.freeze({ unit: expected.unit, invocationId: expected.invocationId }));
      const mode = f.stopBehavior[expected.unit] || 'ack';
      if (mode === 'lost-ack') return Object.freeze({ submitted: true, acknowledged: false, stopped: false });
      if (mode === 'throw') throw Object.assign(new Error('WORKER_SYSTEMD_STOP_UNCERTAIN'), { code: 'WORKER_SYSTEMD_STOP_UNCERTAIN' });
      return Object.freeze({ submitted: true, acknowledged: true, stopped: false });
    },
    async observeStartupAbort(expected) {
      // A deterministic substitute for a late asynchronous reply: the hook may
      // advance the injected double clock past W before the observation lands.
      if (f.beforeObserve) await f.beforeObserve(expected);
      f.observations.push(expected.unit);
      return Object.freeze({ processGone: true, groupEmpty: true, identityMatched: true, snapshotsMatch: true,
        ...(f.observation[expected.unit] || {}) });
    }
  });
  f.quota = role => f.registry.read('native-startup-abort-' + role + '.quota.json');
  f.run = (reason = 'startup-failed', driver = f.driver) => A.executeStartupAbort({ registry, driver, permit: f.permit, reason });
  f.result = () => A.readStartupAbortResult(registry);
  return f;
}
module.exports = { abortFixture };
