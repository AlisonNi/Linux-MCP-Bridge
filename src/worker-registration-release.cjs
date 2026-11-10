'use strict';
// Local-only capabilities. No general lease retry, manager action or admission.
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { RELEASE_COORDINATION, matchesRequests } = require('./worker-registration-policy.cjs');
const owners = new WeakMap(), pauses = new WeakMap();
const RELEASE_PAUSED = Symbol('registration-release-paused');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const fail = stage => { throw Object.assign(new Error('WORKER_REGISTRATION_RELEASE_UNVERIFIED'), { code: 'WORKER_REGISTRATION_RELEASE_UNVERIFIED', releaseStage: stage }); };
function createLeasePause({ registry, role, spec, stateReader, ledgerReader, validate }) {
  if (spec?.releaseCoordination !== RELEASE_COORDINATION || spec.role !== role || typeof validate !== 'function' ||
      !require('./worker-registration-state.cjs').isPausedStateReader(stateReader, registry) ||
      !require('./worker-registration-ledger.cjs').isPausedLedgerReader(ledgerReader, registry)) fail('capability');
  const token = Object.freeze({}); pauses.set(token, { registry, role, specHash: hash(spec), stateReader, ledgerReader, validate }); return token;
}
function observeLeasePause(token, registry, role, spec, stateReader, ledgerReader) {
  const p = pauses.get(token);
  if (!p || p.registry !== registry || p.role !== role || p.specHash !== hash(spec) ||
      p.stateReader !== stateReader || p.ledgerReader !== ledgerReader || p.validate() !== true) fail('capability');
  return RELEASE_PAUSED;
}
function createReleaseCoordinator({ registry, record, states, pauses: acknowledgements, sockets, barrierRequest }) {
  const specs = Object.fromEntries(['controller', 'guard'].map(r => [r, states[r].spec]));
  if (!require('./worker-instances.cjs').isInstanceRegistry(registry) || !matchesRequests(record, specs) ||
      !Object.values(specs).every(s => s.releaseCoordination === RELEASE_COORDINATION) || barrierRequest !== require('./worker-control-observation.cjs').controlBarrierRequest ||
      states.controller.owner.owner.pid !== process.pid) fail('options');
  const token = Object.freeze({});
  owners.set(token, { registry, record: structuredClone(record), states: structuredClone(states),
    acknowledgements: structuredClone(acknowledgements), sockets: structuredClone(sockets), barrierRequest, used: false }); return token;
}
function matchesReleaseCoordinator(token, registry, record) {
  const s = owners.get(token); return !!s && s.registry === registry && same(s.record, record);
}
async function runReleaseCoordinator(token, registry, lock, ledger, validate) {
  const s = owners.get(token);
  if (!s || s.registry !== registry || s.used || typeof validate !== 'function') fail('capability');
  s.used = true;
  const start = require('./worker-activation.cjs').sampleClock();
  const untilWall = Math.min(start.wallMs + 5000, Date.parse(s.record.until)), untilMono =
    BigInt(start.monotonicUs) + 5000000n < BigInt(s.record.untilMonotonicUs) ? BigInt(start.monotonicUs) + 5000000n : BigInt(s.record.untilMonotonicUs);
  let stage = 'scope', aborted = false, last = start;
  function check() {
    const now = require('./worker-activation.cjs').sampleClock();
    if (aborted || now.wallMs < last.wallMs || BigInt(now.monotonicUs) < BigInt(last.monotonicUs) ||
        now.wallMs >= untilWall || BigInt(now.monotonicUs) >= untilMono) fail(stage);
    last = now;
  }
  async function bounded(fn, limit = 1000) {
    check(); let timer;
    const left = Math.max(1, Math.min(limit, untilWall - Date.now(), Number(untilMono - process.hrtime.bigint() / 1000n) / 1000));
    try { const result = await Promise.race([Promise.resolve().then(() => { check(); return fn(); }), new Promise((_, reject) => {
      timer = setTimeout(() => { aborted = true; reject(Object.assign(new Error('WORKER_REGISTRATION_RELEASE_UNVERIFIED'), { code: 'WORKER_REGISTRATION_RELEASE_UNVERIFIED', releaseStage: stage })); }, left);
    })]); check(); return result; } finally { clearTimeout(timer); }
  }
  async function scope(expectLease) {
    await validate(); check();
    const { processIdentity, loadPrototype } = require('./worker-prototype.cjs');
    const owner = s.states.controller.owner, current = await processIdentity();
    if (!['pid', 'bootId', 'startTime'].every(k => current[k] === owner.owner[k]) ||
        !same(await registry.read('launch-owner.json'), owner)) fail(stage);
    require('./worker-submission.cjs').nativeLaunchBudget(owner.clockAnchor, registry.context,
      require('./worker-activation.cjs').sampleClock());
    const config = await loadPrototype(path.join(registry.directory, 'prototype.json'));
    if (!same(config.workspace, s.states.controller.workspace) || config.deadline !== Date.parse(registry.context.deadline)) fail(stage);
    const root = registry.context.workspace, st = await fs.lstat(root.root);
    if (!st.isDirectory() || st.isSymbolicLink() || String(st.dev) !== root.dev || String(st.ino) !== root.ino ||
        await fs.realpath(root.root) !== root.root) fail(stage);
    for (const role of ['worker', 'controller', 'guard']) {
      const expected = s.states[role].entry.observed.processIdentity, live = await processIdentity(expected.pid);
      const uid = (await require('./worker-proc.cjs').readProcText('/proc/' + expected.pid + '/status')).match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
      if (!['pid', 'bootId', 'startTime'].every(k => live[k] === expected[k]) || ['Z', 'X'].includes(live.state) ||
          !uid || uid.slice(1).some(v => Number(v) !== process.getuid())) fail(stage);
    }
    if (!same(await registry.read('native-registration-request.json'), s.record) ||
        !same(await registry.inspect(), ledger)) fail(stage);
    if (expectLease && !same(await registry.read('lease.json'), lock)) fail(stage);
    if (!expectLease) { try { await fs.lstat(path.join(registry.directory, 'lease.json')); fail(stage); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
    for (const role of ['controller', 'guard']) await socket(role);
    check();
  }
  async function socket(role) {
    const st = await fs.lstat(path.join(registry.directory, role + '-control.sock'));
    if (!st.isSocket() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o600 || st.nlink !== 1 ||
        !same({ dev: String(st.dev), ino: String(st.ino) }, s.sockets[role])) fail(stage);
  }
  try {
    await bounded(() => scope(true));
    const issued = await bounded(() => registry.read('bootstrap-issued.json'));
    if (!issued || !lock.bootstrap || lock.bootstrap.registrationId !== s.record.registrationId || lock.bootstrap.permitId !== issued.permitId ||
        lock.kind !== 'execution' || ledger.execution?.state !== 'complete' || ledger.execution.leaseId !== lock.leaseId) fail(stage);
    const shared = { registrationId: s.record.registrationId, registrationRequestHash: hash(s.record), leaseId: lock.leaseId,
      leaseHash: hash(lock), issuedHash: hash(issued), ledgerHash: hash(ledger), until: new Date(untilWall).toISOString(), untilMonotonicUs: untilMono.toString() };
    const replies = {};
    for (const role of ['controller', 'guard']) {
      stage = 'prepare-' + role;
      await bounded(() => socket(role));
      const answer = await bounded(() => s.barrierRequest(path.join(registry.directory, role + '-control.sock'), s.states[role].workspace.token,
        'prepare-registration-release', { ...shared, nonce: s.acknowledgements[role].nonce, requestHash: s.states[role].requestHash }));
      if (!answer || Object.keys(answer).sort().join(',') !== 'admissionClosed,leaseId,paused,releaseNonce,until,untilMonotonicUs' ||
          answer.paused !== true || answer.admissionClosed !== true || answer.leaseId !== lock.leaseId || answer.until !== shared.until ||
          answer.untilMonotonicUs !== shared.untilMonotonicUs || !/^[a-f0-9-]{36}$/.test(answer.releaseNonce || '')) fail(stage);
      replies[role] = answer;
    }
    stage = 'before-unlock'; await bounded(() => scope(true));
    // Filesystem completion uses the remaining common operation budget; RPCs
    // retain their independent <=1s bound. Neither can extend the original T.
    stage = 'unlock'; await bounded(() => registry.unlock(lock), 5000);
    stage = 'after-unlock'; await bounded(() => scope(false));
    for (const role of ['controller', 'guard']) {
      stage = 'finish-' + role; await bounded(() => socket(role));
      const answer = await bounded(() => s.barrierRequest(path.join(registry.directory, role + '-control.sock'), s.states[role].workspace.token,
        'finish-registration-release', { nonce: replies[role].releaseNonce, registrationId: shared.registrationId, leaseId: shared.leaseId,
          leaseHash: shared.leaseHash, issuedHash: shared.issuedHash, ledgerHash: shared.ledgerHash }));
      if (!same(answer, { released: true, leaseId: lock.leaseId, admissionClosed: true, readyNotificationSent: false, deploymentReady: false })) fail(stage);
    }
    stage = 'final-scope'; await bounded(() => scope(false)); return true;
  } catch { fail(stage); }
}
module.exports = { createLeasePause, observeLeasePause, RELEASE_PAUSED, createReleaseCoordinator, matchesReleaseCoordinator, runReleaseCoordinator };
