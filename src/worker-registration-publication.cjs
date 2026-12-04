'use strict';
// Local-only opt-in registration publication barriers. Never grants admission, stop, or normal Jobs selection.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { RELEASE_COORDINATION, PUBLICATION_COORDINATION, matchesRequests } = require('./worker-registration-policy.cjs');

const owners = new WeakMap();
const pauses = new WeakMap();
const PUBLICATION_SLOTS = Object.freeze(['state-registering', 'ledger-active', 'ledger-complete']);
const PUBLICATION_PAUSED = Symbol('registration-publication-paused');
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail = (stage, publicationCheck) => {
  throw Object.assign(new Error('WORKER_REGISTRATION_PUBLICATION_UNVERIFIED'), {
    code: 'WORKER_REGISTRATION_PUBLICATION_UNVERIFIED', publicationStage: stage, publicationCheck
  });
};

function createPublicationPause({ registry, role, spec, slot, snapshot, stateReader, ledgerReader, validate }) {
  if (spec?.releaseCoordination !== RELEASE_COORDINATION || spec?.publicationCoordination !== PUBLICATION_COORDINATION ||
      !['controller', 'guard'].includes(role) || spec.role !== role || !PUBLICATION_SLOTS.includes(slot) ||
      !snapshot || typeof snapshot !== 'object' || typeof validate !== 'function' ||
      !require('./worker-registration-state.cjs').isPausedStateReader(stateReader, registry) ||
      !require('./worker-registration-ledger.cjs').isPausedLedgerReader(ledgerReader, registry)) fail('capability');
  const token = Object.freeze({});
  pauses.set(token, { registry, role, specHash: hash(spec), slot, snapshot: structuredClone(snapshot), stateReader, ledgerReader, validate });
  return token;
}

function publicationPauseTarget(token) {
  const p = pauses.get(token);
  if (!p) return null;
  return p.slot === 'state-registering' ? 'state' : 'ledger';
}

function observePublicationPause(token, registry, role, spec, target, stateReader, ledgerReader) {
  const p = pauses.get(token);
  const expectedTarget = p ? (p.slot === 'state-registering' ? 'state' : 'ledger') : null;
  if (!p || p.registry !== registry || p.role !== role || p.specHash !== hash(spec) ||
      p.stateReader !== stateReader || p.ledgerReader !== ledgerReader || target !== expectedTarget ||
      p.validate() !== true) fail('capability');
  return { marker: PUBLICATION_PAUSED, snapshot: structuredClone(p.snapshot) };
}

function createPublicationCoordinator({ registry, record, states, pauses: acknowledgements, sockets, barrierRequest }) {
  const specs = Object.fromEntries(['controller', 'guard'].map(r => [r, states?.[r]?.spec]));
  if (!require('./worker-instances.cjs').isInstanceRegistry(registry) || !matchesRequests(record, specs) ||
      !Object.values(specs).every(s => s.releaseCoordination === RELEASE_COORDINATION && s.publicationCoordination === PUBLICATION_COORDINATION) ||
      barrierRequest !== require('./worker-control-observation.cjs').controlBarrierRequest ||
      states.controller.owner.owner.pid !== process.pid) fail('options');
  const token = Object.freeze({});
  owners.set(token, {
    registry,
    record: structuredClone(record),
    states: structuredClone(states),
    acknowledgements: structuredClone(acknowledgements),
    sockets: structuredClone(sockets),
    barrierRequest,
    nextSlotIndex: 0,
    busy: false,
    failed: false
  });
  return token;
}

function matchesPublicationCoordinator(token, registry, record) {
  const s = owners.get(token);
  return !!s && s.registry === registry && same(s.record, record);
}

async function runPublicationBarrier(token, registry, slot, { mutate, readExpected, validate }) {
  const s = owners.get(token);
  if (!s || s.registry !== registry || s.busy || s.failed || PUBLICATION_SLOTS[s.nextSlotIndex] !== slot ||
      typeof mutate !== 'function' || typeof readExpected !== 'function' || typeof validate !== 'function') {
    if (s) s.failed = true;
    fail('capability');
  }
  s.busy = true;
  const start = require('./worker-activation.cjs').sampleClock();
  const untilWall = Math.min(start.wallMs + 5000, Date.parse(s.record.until));
  const untilMono = BigInt(start.monotonicUs) + 5000000n < BigInt(s.record.untilMonotonicUs) ?
    BigInt(start.monotonicUs) + 5000000n : BigInt(s.record.untilMonotonicUs);
  let stage = 'scope', detail, aborted = false, last = start;
  function check() {
    const now = require('./worker-activation.cjs').sampleClock();
    if (aborted || now.wallMs < last.wallMs || BigInt(now.monotonicUs) < BigInt(last.monotonicUs) ||
        now.wallMs >= untilWall || BigInt(now.monotonicUs) >= untilMono) fail(stage, 'clock');
    last = now;
  }
  async function bounded(fn, limit = 1000) {
    check();
    let timer;
    const left = Math.max(1, Math.min(limit, untilWall - Date.now(), Number(untilMono - process.hrtime.bigint() / 1000n) / 1000));
    try {
      const result = await Promise.race([
        Promise.resolve().then(() => { check(); return fn(); }),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            aborted = true;
            reject(Object.assign(new Error('WORKER_REGISTRATION_PUBLICATION_UNVERIFIED'), {
              code: 'WORKER_REGISTRATION_PUBLICATION_UNVERIFIED', publicationStage: stage, publicationCheck: 'timeout'
            }));
          }, left);
        })
      ]);
      check();
      return result;
    } finally { clearTimeout(timer); }
  }
  async function socket(role) {
    const st = await fs.lstat(path.join(registry.directory, role + '-control.sock'));
    if (!st.isSocket() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o600 || st.nlink !== 1 ||
        !same({ dev: String(st.dev), ino: String(st.ino) }, s.sockets[role])) fail(stage);
  }
  async function scope() {
    detail = 'caller-scope'; await validate();
    check();
    const { processIdentity, loadPrototype } = require('./worker-prototype.cjs');
    detail = 'owner';
    const owner = s.states.controller.owner, current = await processIdentity();
    if (!['pid', 'bootId', 'startTime'].every(k => current[k] === owner.owner[k]) ||
        !same(await registry.read('launch-owner.json'), owner)) fail(stage);
    detail = 'launch-budget';
    require('./worker-submission.cjs').nativeLaunchBudget(owner.clockAnchor, registry.context,
      require('./worker-activation.cjs').sampleClock());
    detail = 'configuration';
    const config = await loadPrototype(path.join(registry.directory, 'prototype.json'));
    if (!same(config.workspace, s.states.controller.workspace) || config.deadline !== Date.parse(registry.context.deadline)) fail(stage);
    detail = 'workspace';
    const root = registry.context.workspace, st = await fs.lstat(root.root);
    if (!st.isDirectory() || st.isSymbolicLink() || String(st.dev) !== root.dev || String(st.ino) !== root.ino ||
        await fs.realpath(root.root) !== root.root) fail(stage);
    detail = 'role-identity';
    for (const role of ['worker', 'controller', 'guard']) {
      const expected = s.states[role].entry.observed.processIdentity, live = await processIdentity(expected.pid);
      const uid = (await require('./worker-proc.cjs').readProcText('/proc/' + expected.pid + '/status')).match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
      if (!['pid', 'bootId', 'startTime'].every(k => live[k] === expected[k]) || ['Z', 'X'].includes(live.state) ||
          !uid || uid.slice(1).some(v => Number(v) !== process.getuid())) fail(stage);
    }
    detail = 'registration-record';
    if (!same(await registry.read('native-registration-request.json'), s.record)) fail(stage);
    detail = 'control-socket';
    for (const role of ['controller', 'guard']) await socket(role);
    check();
  }
  try {
    await bounded(() => scope());
    const shared = {
      registrationId: s.record.registrationId,
      registrationRequestHash: hash(s.record),
      slot,
      until: new Date(untilWall).toISOString(),
      untilMonotonicUs: untilMono.toString()
    };
    const replies = {};
    for (const role of ['controller', 'guard']) {
      stage = 'prepare-' + role; detail = undefined;
      await bounded(() => socket(role));
      const answer = await bounded(() => s.barrierRequest(
        path.join(registry.directory, role + '-control.sock'),
        s.states[role].workspace.token,
        'prepare-registration-publication',
        { ...shared, nonce: s.acknowledgements[role].nonce, requestHash: s.states[role].requestHash }
      ));
      if (!answer || Object.keys(answer).sort().join(',') !== 'admissionClosed,paused,publicationNonce,slot,until,untilMonotonicUs' ||
          answer.paused !== true || answer.admissionClosed !== true || answer.slot !== slot ||
          answer.until !== shared.until || answer.untilMonotonicUs !== shared.untilMonotonicUs ||
          !/^[a-f0-9-]{36}$/.test(answer.publicationNonce || '')) fail(stage);
      replies[role] = answer;
    }
    stage = 'before-publish';
    await bounded(() => scope());
    stage = 'publish'; detail = undefined;
    await bounded(() => mutate(), 5000);
    stage = 'after-publish';
    await bounded(() => scope());
    detail = 'published-value';
    const expectedValue = await bounded(() => readExpected());
    const targetHash = hash(expectedValue);
    for (const role of ['controller', 'guard']) {
      stage = 'finish-' + role; detail = undefined;
      await bounded(() => socket(role));
      const answer = await bounded(() => s.barrierRequest(
        path.join(registry.directory, role + '-control.sock'),
        s.states[role].workspace.token,
        'finish-registration-publication',
        { nonce: replies[role].publicationNonce, registrationId: shared.registrationId, slot, targetHash }
      ));
      if (!same(answer, { published: true, slot, targetHash, admissionClosed: true, readyNotificationSent: false, deploymentReady: false })) fail(stage);
    }
    stage = 'final-scope';
    await bounded(() => scope());
    s.nextSlotIndex++;
    return true;
  } catch (error) {
    s.failed = true;
    const cause = error?.code === 'WORKER_REGISTRATION_PUBLICATION_UNVERIFIED' ? error.publicationCheck : undefined;
    fail(stage, cause === 'clock' || cause === 'timeout' ? cause : detail);
  } finally {
    s.busy = false;
  }
}

module.exports = {
  PUBLICATION_SLOTS,
  PUBLICATION_PAUSED,
  createPublicationPause,
  publicationPauseTarget,
  observePublicationPause,
  createPublicationCoordinator,
  matchesPublicationCoordinator,
  runPublicationBarrier
};
