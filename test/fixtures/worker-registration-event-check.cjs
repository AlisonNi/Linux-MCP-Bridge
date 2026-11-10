'use strict';
// Complete local startup -> E1 -> close samples. Native manager/cgroups are substitutes.
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { startupFixture } = require('./worker-native-startup-fixture.cjs');
const { createOwnerEventChannel } = require('../../src/worker-event-channel.cjs');
const { registrationResultDiagnostic } = require('../../src/worker-control-diagnostics.cjs');
const { POLICIES, runInterleavingMatrix } = require('./worker-registration-interleaving.cjs');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function waitMessage(child, kind, input, signal) {
  return new Promise((resolve, reject) => {
    const finish = (error, value) => { clearTimeout(timer); child.off('message', onMessage); child.off('exit', onExit); signal?.removeEventListener('abort', onAbort); error ? reject(error) : resolve(value); };
    const onMessage = m => { if (m?.kind === kind) finish(null, m); else if (m?.kind === 'attach-refused') finish(new Error('CHECK_ATTACH_REFUSED')); };
    const onExit = () => finish(new Error('CHECK_ENTRY_EXIT')), onAbort = () => finish(new Error('CHECK_ABORTED'));
    const timer = setTimeout(() => finish(new Error('CHECK_WAIT_TIMEOUT')), 4000);
    child.on('message', onMessage); child.once('exit', onExit); signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort(); else if (input) child.send(input, error => { if (error) finish(new Error('CHECK_IPC_FAILED')); });
  });
}
async function runRegistrationEventSample({ policy = 'v3', signal, configureStartup, scenario = 'normal' } = {}) {
  if (!Object.hasOwn(POLICIES, policy) || !['normal', 'conflict', 'lost-ack', 'registration-socket-missing', 'registration-role-exit'].includes(scenario)) throw new Error('CHECK_OPTIONS_INVALID');
  const cleanups = [], publications = []; let f, owner, originalRename, renameProbe, stage = 'setup';
  const result = { policy, stage: 'setup', passed: false, registrationVerified: false, eventReceived: false, exactRepeatVerified: false,
    readbackVerified: false, closedVerified: false, receiptPreserved: false, cleanupVerified: false, noAdmission: false,
    startupFailure: null, coordinatorFailure: null, refusals: { controller: null, guard: null }, ledgerWrites: [], publications,
    observerMayAffectTiming: true, actualSystemd: false, publicMcp: false, automaticRetry: false };
  const check = () => { if (signal?.aborted) throw new Error('CHECK_ABORTED'); };
  try {
    check(); f = await startupFixture({ after: fn => cleanups.push(fn) }, 'unified-v2', 45000, { eventGuard: true });
    await configureStartup?.(f);
    const save = f.registry.save, initialLedger = await f.registry.inspect(); let ledgerHash = hash(initialLedger);
    f.registry.save = async function(value) {
      const digest = hash(value), row = { execution: value.execution?.state || 'none', entries: value.entries.length, changed: ledgerHash !== digest, completed: false };
      result.ledgerWrites.push(row); const reply = await save.call(this, value); row.completed = true; ledgerHash = digest; return reply;
    };
    originalRename = fs.rename;
    renameProbe = fs.rename = async function(from, to, ...args) {
      const kind = to === path.join(f.directory, 'launch-status.json') ? 'state' : to === path.join(f.directory, 'ledger.json') ? 'ledger' : null;
      const value = await Reflect.apply(originalRename, this, [from, to, ...args]);
      if (kind) publications.push({ kind, sequence: publications.length + 1 }); return value;
    };
    stage = 'registration';
    const startup = await f.startup({ registrationPolicy: POLICIES[policy] }).start(); f.record('startup-result', null, { registered: startup.status === 'verified' }); check();
    result.registrationVerified = startup.status === 'verified';
    result.noAdmission = startup.readyNotificationSent === false && startup.controllerAdmitted === false && startup.deploymentReady === false;
    if (!result.registrationVerified) {
      result.startupFailure = startup.registrationFailure || null;
      result.coordinatorFailure = registrationResultDiagnostic(await f.registry.read('native-registration-result.json'));
      return result;
    }
    stage = 'owner-prepare'; owner = await createOwnerEventChannel({ registry: f.registry, driver: f.driver }); check();
    stage = 'guard-attach'; await waitMessage(f.children.guard.child, 'attached', { kind: 'attach' }, signal); check();
    const event = { eventId: crypto.randomUUID(), reason: 'stop', bindingHash: owner.bindingHash, registrationId: owner.registrationId };
    stage = 'deliver';
    if (scenario === 'lost-ack') await waitMessage(f.children.guard.child, 'drop-set', { kind: 'drop' }, signal);
    let receipt = await owner.deliver(event); check();
    if (scenario === 'lost-ack') {
      result.uncertainDeliveryVerified = receipt.status === 'unknown' && owner.status().uncertain;
      try { await owner.deliver(event); result.redeliveryRefused = false; } catch (error) { result.redeliveryRefused = error.code === 'WORKER_EVENT_QUERY_REQUIRED'; }
      receipt = await owner.query(event); check();
    }
    result.eventReceived = receipt.received === true; f.record('event-receipt', 'guard', { received: result.eventReceived });
    if (scenario === 'conflict') {
      try { await owner.deliver({ ...event, eventId: crypto.randomUUID() }); result.conflictRejected = false; }
      catch (error) { result.conflictRejected = error.code === 'WORKER_EVENT_EVENT_CONFLICT'; }
    }
    if (!result.eventReceived) return result;
    const file = path.join(f.directory, 'event-received-v1.json'), before = await fs.stat(file), text = await fs.readFile(file, 'utf8');
    stage = 'repeat'; result.exactRepeatVerified = same(await (scenario === 'lost-ack' ? owner.query(event) : owner.deliver(event)), receipt); check();
    stage = 'query'; result.readbackVerified = same(await owner.query(event), receipt); check();
    const after = await fs.stat(file);
    result.exactRepeatVerified &&= before.ino === after.ino && before.mtimeMs === after.mtimeMs;
    for (const flag of ['executed', 'ready', 'admitted', 'deploymentReady']) if (receipt[flag] !== false) result.noAdmission = false;
    stage = 'close'; const closed = waitMessage(f.children.guard.child, 'closed', null, signal); closed.catch(() => {});
    await owner.close(); const outcome = await closed; check();
    result.closedVerified = outcome.result?.verified === true; f.record('event-closed', 'guard', { verified: result.closedVerified });
    result.receiptPreserved = await fs.readFile(file, 'utf8') === text;
    const status = await f.registry.read('launch-status.json');
    result.noAdmission &&= status.phase === 'registering' && await f.registry.read('lease.json') === null &&
      (await f.info('guard')).readyNotificationSent === false;
    stage = 'complete';
  } catch { result.stage = signal?.aborted ? 'aborted' : stage; }
  finally {
    result.stage = signal?.aborted ? 'aborted' : stage;
    if (fs.rename === renameProbe) fs.rename = originalRename;
    if (f) for (const role of ['controller', 'guard']) result.refusals[role] = f.children[role]?.diagnostic() || null;
    let clean = true;
    try { await owner?.close(); } catch { clean = false; }
    for (const cleanup of cleanups.reverse()) { try { await cleanup(); } catch { clean = false; } }
    result.cleanupVerified = clean; result.trace = f?.trace || []; result.traceDropped = f?.traceDropped() || 0;
    result.passed = stage === 'complete' && !signal?.aborted && clean && result.registrationVerified && result.eventReceived &&
      result.exactRepeatVerified && result.readbackVerified && result.closedVerified && result.receiptPreserved && result.noAdmission && (scenario !== 'conflict' || result.conflictRejected) &&
      (scenario !== 'lost-ack' || result.uncertainDeliveryVerified && result.redeliveryRefused);
  }
  return result;
}
async function runRegistrationEventCheck({ policy = 'all', samples = 1, signal } = {}) {
  if (policy !== 'all' && !Object.hasOwn(POLICIES, policy) || ![1, 2].includes(samples)) throw new Error('CHECK_OPTIONS_INVALID');
  const interleavings = await runInterleavingMatrix({ signal }), results = [];
  for (let i = 0; i < samples && !signal?.aborted; i++) for (const selected of policy === 'all' ? Object.keys(POLICIES) : [policy]) {
    if (signal?.aborted) break;
    results.push(await runRegistrationEventSample({ policy: selected, signal }));
  }
  return { version: 1, localOnly: true, actualSystemd: false, publicMcp: false, observerMayAffectTiming: true, automaticRetry: false,
    aborted: !!signal?.aborted, passed: !signal?.aborted && interleavings.passed && results.length > 0 && results.every(r => r.passed), interleavings, results,
    summary: Object.keys(POLICIES).map(p => { const rows = results.filter(r => r.policy === p); return { policy: p, samples: rows.length,
      registrations: rows.filter(r => r.registrationVerified).length, eventCycles: rows.filter(r => r.passed).length,
      cleanups: rows.filter(r => r.cleanupVerified).length }; }) };
}
module.exports = { runRegistrationEventSample, runRegistrationEventCheck };
