'use strict';
// Linux CLOCK_MONOTONIC anchors for readonly activation checks; no unit actions.
const { LIMITS } = require('./worker-systemd-policy.cjs');
const fail = suffix => { const code = 'WORKER_SYSTEMD_ACTIVATION_' + suffix; throw Object.assign(new Error(code), { code }); };
const UINT64 = (1n << 64n) - 1n;
function number(value) {
  if (typeof value !== 'string' || !/^\d{1,20}$/.test(value) || BigInt(value) > UINT64) fail('INPUT_INVALID');
  return BigInt(value);
}
function sampleClock() {
  // Sample monotonic first so conversion of the later wall clock cannot lengthen the grant.
  const monotonicUs = (process.hrtime.bigint() / 1000n).toString();
  return { wallMs: Date.now(), monotonicUs };
}
function clock(value) {
  if (!value || !Number.isSafeInteger(value.wallMs) || value.wallMs <= 0) fail('INPUT_INVALID');
  return { wallMs: value.wallMs, mono: number(value.monotonicUs) };
}
function createActivationAnchor(context, sample = sampleClock()) {
  const now = clock(sample), deadline = Date.parse(context?.deadline), left = deadline - now.wallMs;
  if (!Number.isSafeInteger(deadline) || left <= 0 || left > LIMITS.windowMs ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(context?.bootId || '')) fail('ANCHOR_INVALID');
  return Object.freeze({ version: 1, bootId: context.bootId, deadline: context.deadline,
    wallMs: now.wallMs, monotonicUs: now.mono.toString() });
}
function durationUs(value) {
  if (typeof value !== 'string' || value.length > 128 ||
      !/^(?:\d+(?:\.\d{1,6})?(?:us|ms|s|min|h) ?)+$/.test(value)) fail('INPUT_INVALID');
  const factors = { us: 1n, ms: 1000n, s: 1000000n, min: 60000000n, h: 3600000000n };
  let result = 0n;
  for (const m of value.matchAll(/(\d+)(?:\.(\d{1,6}))?(us|ms|s|min|h)/g)) {
    const scale = 10n ** BigInt(m[2]?.length || 0), amount = BigInt(m[1] + (m[2] || '')) * factors[m[3]];
    if (amount % scale) fail('INPUT_INVALID'); result += amount / scale;
  }
  if (result <= 0n || result > UINT64) fail('INPUT_INVALID'); return result;
}
function createActivationVerifier({ anchor, context } = {}) {
  if (!anchor || Object.keys(anchor).sort().join(',') !== 'bootId,deadline,monotonicUs,version,wallMs' ||
      anchor.version !== 1 || anchor.bootId !== context?.bootId || anchor.deadline !== context?.deadline)
    fail('ANCHOR_INVALID');
  const normalized = createActivationAnchor(context, anchor), origin = clock(normalized);
  const deadline = Date.parse(normalized.deadline);
  let last = origin, cutoff = origin.mono + BigInt(deadline - origin.wallMs) * 1000n, poisoned = false;
  return Object.freeze({
    verify({ role, phase = 'running', unit, sample = sampleClock() } = {}) {
      const now = clock(sample);
      if (poisoned || now.wallMs < last.wallMs || now.mono < last.mono) { poisoned = true; fail('CLOCK_CHANGED'); }
      last = now;
      const fromWall = now.mono + BigInt(deadline - now.wallMs) * 1000n;
      if (fromWall < cutoff) cutoff = fromWall; // A clock change can shorten, never extend, the original grant.
      if (now.wallMs >= deadline || now.mono >= cutoff) fail('EXPIRED');
      if (!['worker', 'controller', 'guard'].includes(role) || !['standby', 'running'].includes(phase) ||
          phase === 'standby' && role !== 'guard' || !unit) fail('INPUT_INVALID');
      const start = number(unit.InactiveExitTimestampMonotonic), active = number(unit.ActiveEnterTimestampMonotonic);
      if (start === 0n || start > now.mono || active > now.mono || active && active < start) fail('TIMESTAMP_INVALID');
      const runtime = durationUs(unit.RuntimeMaxUSec);
      if (role === 'guard') {
        if (unit.Type !== 'notify' || unit.NotifyAccess !== 'main' || runtime > BigInt(LIMITS.guardEventMs) * 1000n ||
            start + durationUs(unit.TimeoutStartUSec) > cutoff + BigInt(LIMITS.guardStartSlackMs) * 1000n)
          fail('DEADLINE_MISMATCH');
      } else if (!['simple', 'exec'].includes(unit.Type) || unit.NotifyAccess !== 'none') fail('STATE_INVALID');
      if (phase === 'standby') {
        if (unit.ActiveState !== 'activating' || unit.SubState !== 'start' || active !== 0n) fail('STATE_INVALID');
      } else {
        if (unit.ActiveState !== 'active' || unit.SubState !== 'running' || active === 0n) fail('STATE_INVALID');
        const allowance = role === 'guard' ? BigInt(LIMITS.guardEventMs) * 1000n : 0n;
        if (active + runtime > cutoff + allowance) fail('DEADLINE_MISMATCH');
      }
      return Object.freeze({ phaseVerified: true, readinessVerified: false, role, phase, deadline: normalized.deadline,
        cutoffMonotonicUs: cutoff.toString(), deploymentReady: false, evidence: 'manager-timing-snapshot-only' });
    }
  });
}
module.exports = { sampleClock, createActivationAnchor, createActivationVerifier, parseSystemdDurationUs: durationUs };
