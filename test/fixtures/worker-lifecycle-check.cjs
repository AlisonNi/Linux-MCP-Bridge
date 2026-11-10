'use strict';
// Lab-only orchestration: fresh synthetic state, original local child processes,
// substituted manager/cgroups. Never accepts a business directory or real unit.
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { runRegistrationEventSample } = require('./worker-registration-event-check.cjs');
const { terminalFixture } = require('./worker-terminal-fixture.cjs');
const { stopFixtureProcess } = require('./worker-fixture-process.cjs');
const { captureTerminalReviewAnchor, inspectTerminalExecution } = require('../../src/worker-terminal-review.cjs');
const { registrationResultDiagnostic } = require('../../src/worker-control-diagnostics.cjs');
const { terminalFailureDiagnostic } = require('../../src/worker-terminal-diagnostics.cjs');
const { observeRegistrationPublications, summarizeRegistrationTrace } = require('./worker-registration-publications.cjs');
function configureObservation(f, scenario, signal) {
  f.observers.push(observeRegistrationPublications(f));
  injectRegistrationFailure(f, scenario, signal);
}
const CASES = Object.freeze({
  e1: Object.freeze(['normal', 'conflict', 'lost-ack', 'registration-socket-missing', 'registration-role-exit']),
  e2: Object.freeze(['normal', 'ready-refused', 'lost-publish-ack', 'registration-socket-missing', 'registration-role-exit'])
});
function selectCases({ path: selected = 'both', scenario = 'all', samples = 1 } = {}) {
  if (!['both', 'e1', 'e2'].includes(selected) || ![1, 2].includes(samples) || typeof scenario !== 'string') throw new Error('LIFECYCLE_OPTIONS_INVALID');
  const cases = [];
  for (let sample = 1; sample <= samples; sample++) for (const name of selected === 'both' ? ['e1', 'e2'] : [selected])
    for (const value of CASES[name]) if (scenario === 'all' || scenario === value) cases.push({ path: name, scenario: value, sample });
  if (!cases.length) throw new Error('LIFECYCLE_OPTIONS_INVALID'); return cases;
}
function injectRegistrationFailure(f, scenario, signal) {
  if (!scenario.startsWith('registration-')) return;
  const read = f.registry.read; let injected = false;
  f.registry.read = async function(name) {
    const value = await read.call(this, name);
    if (name === 'bootstrap-complete.json' && value && !injected) {
      if (signal?.aborted) throw new Error('LIFECYCLE_ABORTED');
      injected = true;
      const file = path.join(f.directory, 'controller-control.sock'), st = await fs.lstat(file);
      if (!st.isSocket() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o600) throw new Error('LIFECYCLE_INJECTION_REFUSED');
      if (scenario === 'registration-socket-missing') {
        await fs.rename(file, path.join(f.directory, 'fixture-hidden-controller.sock')); f.record('socket-hidden', 'controller');
      } else {
        await stopFixtureProcess(f.children.controller.child, f.children.controller.exited); f.record('role-terminated', 'controller');
      }
    }
    return value;
  };
}
function expectedMissing(r) {
  return r?.stage === 'finish-controls' && r.step === 'finish-control' && r.role === 'controller' && r.operation === 'socket-stat' &&
    r.cause === 'MISSING' && r.prepared.controller === true && r.prepared.guard === true && r.finished.controller === false;
}
const evidence = () => ({ localOnly: true, actualSystemd: false, publicMcp: false, automaticRetry: false, observerMayAffectTiming: true, deploymentReady: false });
async function runEventCase(row, signal) {
  const r = await runRegistrationEventSample({ policy: 'v5', scenario: row.scenario, signal,
    configureStartup: f => configureObservation(f, row.scenario, signal) });
  const negative = row.scenario.startsWith('registration-');
  const matched = negative && expectedMissing(r.startupFailure) && r.noAdmission && !r.eventReceived;
  return { ...row, ...evidence(), passed: !!(r.cleanupVerified && (negative ? matched : r.passed)), stage: r.stage,
    registrationVerified: r.registrationVerified, expectedRefusal: !!matched, cleanupVerified: r.cleanupVerified,
    event: { received: r.eventReceived, exactRepeatVerified: r.exactRepeatVerified, readbackVerified: r.readbackVerified,
      closedVerified: r.closedVerified, receiptPreserved: r.receiptPreserved, noAdmission: r.noAdmission,
      ...(row.scenario === 'conflict' ? { conflictRejected: r.conflictRejected === true } : {}),
      ...(row.scenario === 'lost-ack' ? { uncertainDeliveryVerified: r.uncertainDeliveryVerified === true, redeliveryRefused: r.redeliveryRefused === true } : {}) },
    startupFailure: r.startupFailure, refusals: r.refusals, trace: r.trace, traceDropped: r.traceDropped, registrationObservation: summarizeRegistrationTrace(r.trace, r.traceDropped) };
}
async function runTerminalCase(row, signal) {
  const cleanups = []; let f, stage = 'setup';
  const out = { ...row, ...evidence(), passed: false, stage, registrationVerified: false, expectedRefusal: false,
    cleanupVerified: false, noAdmissionVerified: false, startupFailure: null, terminal: null, trace: [], traceDropped: 0 };
  const check = () => { if (signal?.aborted) throw Object.assign(new Error('LIFECYCLE_ABORTED'), { code: 'WORKER_TERMINAL_CLOSED' }); };
  try {
    check(); stage = 'registration';
    f = await terminalFixture({ after: fn => cleanups.push(fn) }, { requireRegistration: false,
      configureStartup: fixture => configureObservation(fixture, row.scenario, signal) }); check();
    out.noAdmissionVerified = f.startupResult.readyNotificationSent === false && f.startupResult.controllerAdmitted === false && f.startupResult.deploymentReady === false;
    out.registrationVerified = f.startupResult.status === 'verified'; out.startupFailure = f.startupResult.registrationFailure || null;
    if (!out.registrationVerified) {
      out.expectedRefusal = row.scenario.startsWith('registration-') && expectedMissing(out.startupFailure) &&
        !f.startupResult.readyNotificationSent && !f.startupResult.controllerAdmitted && !f.startupResult.deploymentReady;
      out.passed = out.expectedRefusal && out.noAdmissionVerified; return out;
    }
    if (row.scenario.startsWith('registration-')) return out;
    stage = 'terminal-prepare'; const x = await f.prepare(); check();
    const anchor = await captureTerminalReviewAnchor({ registry: f.registry });
    const event = { eventId: crypto.randomUUID(), executionId: x.executionId, reason: 'stop' };
    if (row.scenario === 'ready-refused') f.flags.rejectReady = true;
    if (row.scenario === 'lost-publish-ack') await f.dropPublicationAck('guard', 'publish-finish');
    stage = 'terminal-run'; const result = await x.run(x.permit, event); check();
    let closed = false;
    if (row.scenario === 'normal' && result.status === 'stopped') {
      stage = 'external-close';
      await Promise.race([f.children.guard.exited, new Promise((_, reject) => {
        const timer = setTimeout(() => reject(new Error('LIFECYCLE_GUARD_CLOSE_TIMEOUT')), 1500); timer.unref();
        f.children.guard.exited.finally(() => clearTimeout(timer));
      })]);
      closed = (await x.observeClosed(x.permit)).verified === true; check();
    }
    stage = 'result-query'; const beforeCalls = [...f.calls], queried = await x.query(x.permit, event); check();
    const noReplay = JSON.stringify(beforeCalls) === JSON.stringify(f.calls);
    stage = 'independent-review'; const review = await inspectTerminalExecution({ directory: f.directory, anchor, event }); check();
    const lease = await f.registry.read('lease.json');
    out.terminal = { status: result.status, failureStage: result.failureStage || null, failure: result.failure || null,
      queryStatus: queried.status, reviewPhase: review.phase, noReplay, closedVerified: closed, leasePreserved: !!lease,
      notifyAttempted: result.notifyAttempted, readyObserved: result.readyObserved, actionMayHaveCompleted: result.actionMayHaveCompleted,
      actions: [...f.calls], publications: f.publications.map(p => ({ role: p.role, kind: p.kind })), actionsAllowedByReview: review.actionsAllowed };
    if (row.scenario === 'normal') out.passed = closed && noReplay && !lease && review.phase === 'closed-recorded' &&
      JSON.stringify(f.calls) === JSON.stringify(['notify', 'observe-ready', 'stop-controller', 'stop-worker']);
    else if (row.scenario === 'ready-refused') out.passed = result.status === 'not-started' && result.failureStage === 'ready-observation' &&
      result.failure?.reason === 'READY_UNVERIFIED' && !!lease && noReplay && review.phase === 'not-started' &&
      JSON.stringify(f.calls) === JSON.stringify(['notify', 'observe-ready']);
    else out.passed = result.status === 'not-started' && result.failureStage === 'publication-finish' && !!lease && noReplay &&
      f.calls.length === 0 && review.phase === 'not-started';
    out.noAdmissionVerified &&= result.admitted === false && result.deploymentReady === false &&
      queried.admitted === false && queried.deploymentReady === false && (await f.registry.read('launch-status.json')).phase === 'registering';
    out.passed &&= review.actionsAllowed === false && out.noAdmissionVerified &&
      (row.scenario === 'normal' ? result.readyObserved === true : result.readyObserved === false && result.actionMayHaveCompleted === false) &&
      result.notifyAttempted === (row.scenario !== 'lost-publish-ack');
    stage = 'complete';
  } catch (error) { out.failure = terminalFailureDiagnostic(error); out.passed = false; }
  finally {
    out.stage = signal?.aborted ? 'aborted' : stage;
    let clean = true;
    for (const cleanup of cleanups.reverse()) try { await cleanup(); } catch { clean = false; }
    out.cleanupVerified = clean;
    out.passed &&= clean && !signal?.aborted;
    if (f) { out.trace = f.trace; out.traceDropped = f.traceDropped(); out.registrationObservation = summarizeRegistrationTrace(f.trace, out.traceDropped); out.refusals = Object.fromEntries(['controller', 'guard'].map(r => [r, f.children[r]?.diagnostic() || null])); }
  }
  return out;
}
async function runLifecycleCheck(options = {}) {
  const cases = selectCases(options), results = [];
  for (const row of cases) {
    if (options.signal?.aborted) break;
    results.push(await (row.path === 'e1' ? runEventCase : runTerminalCase)(row, options.signal));
  }
  return { version: 1, ...evidence(), aborted: !!options.signal?.aborted,
    passed: !options.signal?.aborted && results.length === cases.length && results.every(r => r.passed),
    summary: { planned: cases.length, samples: results.length, passed: results.filter(r => r.passed).length,
      registrationSucceeded: results.filter(r => r.registrationVerified).length, expectedRefusals: results.filter(r => r.expectedRefusal).length,
      cleanups: results.filter(r => r.cleanupVerified).length }, results };
}
module.exports = { selectCases, runLifecycleCheck };
