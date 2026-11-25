'use strict';
const assert = require('node:assert/strict');
const { startupFixture } = require('./worker-native-startup-fixture.cjs');
const { createTerminalLabDriver, prepareTerminalExecution } = require('../../src/worker-terminal.cjs');
const { sampleClock } = require('../../src/worker-activation.cjs');
const { processIdentity } = require('../../src/worker-prototype.cjs');
function message(child, kind, input) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { clean(); reject(new Error('TERMINAL_FIXTURE_TIMEOUT')); }, 3000);
    function clean() { clearTimeout(timer); child.off('message', onMessage); child.off('exit', onExit); }
    function onMessage(m) { if (m.kind === kind || m.kind === 'terminal-refused') { clean(); if (m.kind === kind) resolve(m); else reject(new Error('TERMINAL_FIXTURE_REFUSED')); } }
    function onExit() { clean(); reject(new Error('TERMINAL_FIXTURE_EXIT')); }
    child.on('message', onMessage); child.once('exit', onExit); child.send(input);
  });
}
async function terminalFixture(t, options = {}) {
  const f = await startupFixture(t, options.hierarchy || 'unified-v2', options.durationMs || 1200000, { terminalRoles: true, productRoles: options.productRoles === true });
  await options.configureStartup?.(f);
  const startup = await f.startup({ registrationPublicationCoordination: options.registrationPublicationCoordination ?? true }).start(); f.startupResult = startup; f.record('startup-result', null, { registered: startup.status === 'verified' });
  if (startup.status !== 'verified' && options.requireRegistration === false) return f;
  assert.equal(startup.status, 'verified', JSON.stringify({ startup, trace: f.trace }));
  const publicationRequests = [], publications = [], calls = [], flags = {}, failures = { controller: null, guard: null }, origin = sampleClock(); let wall = 0, mono = 0n, notified = false;
  f.children.guard.child.on('message', m => { if (m.kind === 'terminal-notify') { notified = true; calls.push('notify'); f.record('simulated-notify', 'guard'); } });
  for (const role of ['controller', 'guard']) f.children[role].child.on('message', m => { if (m.kind === 'terminal-refusal') { failures[role] = m.diagnostic; f.record('terminal-refusal', role, m.diagnostic); } if (m.kind === 'terminal-publication') { publications.push({ role, ...m.answer }); f.record('terminal-publication', role, { kind: m.answer.kind }); } if (m.kind === 'terminal-publication-request') publicationRequests.push({ role, request: m.request }); });
  const roles = Object.fromEntries((await f.registry.inspect()).entries.map(e => [e.role, e.observed]));
  const roleOf = e => Object.keys(roles).find(r => e.unit === roles[r].unit);
  async function inspect(e) {
    const role = roleOf(e); assert.deepEqual(e, roles[role]); await flags.inspect?.(role);
    const child = f.children[role].child;
    const alive = child.exitCode === null && child.signalCode === null;
    if (alive) assert.equal((await processIdentity(child.pid)).startTime, e.processIdentity.startTime);
    return flags.snapshot ? flags.snapshot(role, e, alive) : { unit: alive ? e : null, processAlive: alive,
      groupEmpty: !alive, lastInvocationId: e.invocationId };
  }
  const driver = createTerminalLabDriver({ inspect,
    stop: async (expected, context) => {
      const role = roleOf(expected); assert.deepEqual(expected, roles[role]); assert.ok(['controller', 'worker'].includes(role));
      calls.push('stop-' + role); f.record('simulated-stop', role); await flags.stop?.(role, context);
      if (context.signal.aborted) throw new Error('ABORTED');
      const child = f.children[role]; child.child.kill('SIGTERM'); await child.exited;
      await flags.afterStop?.(role); return flags.ack ? flags.ack(role) : { matched: true };
    },
    observeReady: async e => { calls.push('observe-ready'); f.record('simulated-ready-observation', 'guard'); await flags.ready?.(); return { unit: e, processAlive: true,
      readyAccepted: notified && !flags.rejectReady, activeState: notified ? 'active' : 'activating', subState: notified ? 'running' : 'start' }; }
  });
  const prepareRoles = async () => {
    for (const role of ['controller', 'guard']) await message(f.children[role].child, 'terminal-prepared', { kind: 'terminal-prepare' });
  };
  const clock = () => { const s = sampleClock(); return { wallMs: s.wallMs + wall, monotonicUs: (BigInt(s.monotonicUs) + mono).toString() }; };
  return Object.assign(f, { roles, calls, flags, failures, publications, publicationRequests, nativeDriver: f.driver, driver, prepareRoles, clock, origin,
    advance(ms) { wall += ms; mono += BigInt(ms) * 1000n; },
    rollback(which) { if (which === 'wall') wall -= 60000; else mono -= 60000000n; },
    failRefusalObservers(role) { return message(f.children[role].child, 'terminal-mode-set', { kind: 'terminal-mode', closeStderr: true, throwRefusal: true }); },
    dropPublicationAck(role, kind) { return message(f.children[role].child, 'terminal-mode-set', { kind: 'terminal-mode', dropKind: kind }); },
    notifyFailure() { return message(f.children.guard.child, 'terminal-mode-set', { kind: 'terminal-mode', notifyFailure: true }); },
    dropNotifyAck() { return message(f.children.guard.child, 'terminal-mode-set', { kind: 'terminal-mode', dropNotifyAck: true }); },
    prepare(extra = {}) { return prepareTerminalExecution({ registry: f.registry, driver, prepareRoles, clock, ...extra }); }
  });
}
module.exports = { terminalFixture };
