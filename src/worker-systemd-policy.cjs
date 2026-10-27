'use strict';
// Pure policy preparation only. Never submits a unit or sends a notification.
const LIMITS = Object.freeze({ windowMs: 1800000, guardStartSlackMs: 5000, guardEventMs: 60000,
  guardStopMs: 5000, ownerGraceMs: 70000 });
const fail = () => { throw Object.assign(new Error('WORKER_SYSTEMD_PLAN_INVALID'), { code: 'WORKER_SYSTEMD_PLAN_INVALID' }); };
function stagedUnitProperties({ role, remainingMs } = {}) {
  if (!['worker', 'controller', 'guard', 'owner'].includes(role) || !Number.isInteger(remainingMs) ||
      remainingMs <= 0 || remainingMs > LIMITS.windowMs) fail();
  const properties = { KillMode: 'control-group', SendSIGKILL: true, Restart: 'no', UMask: 0o077,
    NoNewPrivileges: true, TimeoutStopUSec: 15000000, RuntimeMaxUSec: remainingMs * 1000 };
  if (role === 'guard') Object.assign(properties, { Type: 'notify', NotifyAccess: 'main',
    TimeoutStartUSec: (remainingMs + LIMITS.guardStartSlackMs) * 1000,
    TimeoutStopUSec: LIMITS.guardStopMs * 1000, RuntimeMaxUSec: LIMITS.guardEventMs * 1000 });
  if (role === 'owner') Object.assign(properties, { Type: 'exec', TimeoutStartUSec: 5000000,
    TimeoutStopUSec: 10000000, RuntimeMaxUSec: (remainingMs + LIMITS.ownerGraceMs - 15000) * 1000 });
  // The future native dispatcher must recompute remainingMs immediately before submission.
  // Queue delay, notify extensions and native hard-exit enforcement still need real acceptance.
  return Object.freeze(properties);
}
module.exports = { LIMITS, stagedUnitProperties };
