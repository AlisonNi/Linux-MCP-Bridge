'use strict';
// One fixed, best-effort timing record. Never used for authorization or deadlines.
const PREFIX = 'LB_REGISTRATION_TIMING ';
const PHASES = ['body', 'queue', 'bound', 'record', 'paused', 'ack'];
const OUTCOMES = ['response-finished', 'refused', 'closed'];
const MAX_US = 60000000, MAX_BYTES = 768;
// Consume asynchronous fd errors too. A Writable's error event can otherwise
// escape a synchronous try/catch and crash a successful control request.
const writeTiming = line => require('node:fs').write(2, line, () => {});
function createRegistrationTiming(role, write = writeTiming, clock = () => process.hrtime.bigint()) {
  if (!['controller', 'guard'].includes(role) || typeof write !== 'function' || typeof clock !== 'function')
    throw new Error('REGISTRATION_TIMING_OPTIONS_INVALID');
  let origin, last = 0, sent = false, phase = null, started = 0;
  const ended = [], phaseUs = Object.fromEntries(PHASES.map(p => [p, 0]));
  try { origin = clock(); } catch {}
  function now() {
    try {
      const sample = clock();
      if (typeof sample === 'bigint' && typeof origin === 'bigint') {
        const us = (sample - origin) / 1000n;
        last = Math.max(last, Number(us < 0n ? 0n : us > BigInt(MAX_US) ? BigInt(MAX_US) : us));
      }
    } catch {} // A broken diagnostic clock cannot change the control flow.
    return last;
  }
  return Object.freeze({
    mark(event) {
      if (sent || typeof event !== 'string') return;
      const next = PHASES[ended.length];
      if (!next || event === 'ack-end') return;
      if (phase === null && event === next + '-start') { phase = next; started = now(); }
      else if (phase !== null && event === phase + '-end') {
        phaseUs[phase] = now() - started; ended.push(phase); phase = null;
      }
    },
    finish(outcome) {
      if (sent || !OUTCOMES.includes(outcome)) return;
      // Only the HTTP finish event may complete the final server-side phase.
      if (outcome === 'response-finished' && phase !== 'ack') return;
      const elapsedUs = now(), values = { ...phaseUs };
      if (phase !== null) values[phase] = elapsedUs - started;
      if (outcome === 'response-finished') { ended.push('ack'); phase = null; }
      sent = true;
      const record = { version: 1, role, outcome, phase, elapsedUs, phaseUs: values, ended: [...ended] };
      try { write(PREFIX + JSON.stringify(record) + '\n'); } catch {}
    }
  });
}
function parseRegistrationTiming(line) {
  if (typeof line !== 'string' || Buffer.byteLength(line) > MAX_BYTES || !line.startsWith(PREFIX)) return null;
  try {
    const r = JSON.parse(line.slice(PREFIX.length));
    if (!r || Object.keys(r).sort().join(',') !== 'elapsedUs,ended,outcome,phase,phaseUs,role,version' ||
        r.version !== 1 || !['controller', 'guard'].includes(r.role) || !OUTCOMES.includes(r.outcome) ||
        !(r.phase === null || PHASES.includes(r.phase)) || !Number.isSafeInteger(r.elapsedUs) || r.elapsedUs < 0 || r.elapsedUs > MAX_US ||
        !Array.isArray(r.ended) || r.ended.length > PHASES.length || r.ended.some((p, i) => p !== PHASES[i]) ||
        !r.phaseUs || Object.keys(r.phaseUs).sort().join(',') !== [...PHASES].sort().join(',') ||
        Object.values(r.phaseUs).some(v => !Number.isSafeInteger(v) || v < 0 || v > r.elapsedUs) ||
        Object.values(r.phaseUs).reduce((a, b) => a + b, 0) > r.elapsedUs ||
        r.phase !== null && r.phase !== PHASES[r.ended.length] ||
        PHASES.some((p, i) => i >= r.ended.length && p !== r.phase && r.phaseUs[p] !== 0) ||
        r.outcome === 'response-finished' && (r.phase !== null || r.ended.length !== PHASES.length)) return null;
    Object.freeze(r.phaseUs); Object.freeze(r.ended); return Object.freeze(r);
  } catch { return null; }
}
module.exports = { createRegistrationTiming, parseRegistrationTiming };
