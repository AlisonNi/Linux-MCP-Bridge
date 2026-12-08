'use strict';

const ACK_MS = 2000;
const CLAIM_MS = 8000;
const SHORT_CLAIM_MS = 3000;
const STARTUP_MS = 45000;
const REGISTRATION_RESERVE_MS = 16000;
const BIND_MS = 6000;
const SOCKET_MS = 3000;
const EVIDENCE_MS = 1000;
const SUBMIT_MS = 4000;
const ENTRY_OBSERVATION_MS = CLAIM_MS + EVIDENCE_MS;

// Preserve short grants and leave room for registration where authorization permits it.
function claimWindowMs(remainingMs) {
  return remainingMs >= CLAIM_MS + REGISTRATION_RESERVE_MS ? CLAIM_MS : SHORT_CLAIM_MS;
}

// Type=exec bounds the manager's exec phase. The role still enforces
// its independently anchored dispatch deadline and the original runtime grant.
function execStartUs(claimMs) {
  if (![SHORT_CLAIM_MS, CLAIM_MS].includes(claimMs)) throw new Error('WORKER_NATIVE_REQUEST_INVALID');
  return claimMs * 1000;
}

function workerExecStartUs(request) {
  return execStartUs(Number((BigInt(request.entryUntilMonotonicUs) - BigInt(request.dispatchMonotonicUs)) / 1000n));
}

// A timer wakes the caller, while the sampled clock decides whether an ACK
// can be used. A delayed event loop must not turn a late reply into authority.
async function confirmSubmission({ command, args, signal, clock, dispatch, fresh, cutoff, phaseCutoff, claimMs }) {
  const authorizedUntil = phaseCutoff === undefined || cutoff < phaseCutoff ? cutoff : phaseCutoff;
  // The CLI round trip starts after the request is stored and revalidated.
  // It shares the claim's absolute cutoffs without spending the CLI allowance on disk I/O.
  const start = clock();
  const ackUntil = BigInt(start.monotonicUs) + BigInt(ACK_MS) * 1000n;
  const claimUntil = dispatch.mono + BigInt(claimMs) * 1000n;
  const deadline = [ackUntil, claimUntil].reduce((first, second) => first < second ? first : second, authorizedUntil);
  const ackUntilWall = Math.min(start.wallMs + ACK_MS, dispatch.wallMs + claimMs);
  const controller = new AbortController();
  const timeoutError = () => Object.assign(new Error('TIMEOUT'), { code: 'WORKER_NATIVE_ACK_TIMEOUT' });
  let timer, onAbort, lastMono = fresh, lastWall = dispatch.wallMs;
  function check(ack = false) {
    const now = clock(), mono = BigInt(now.monotonicUs);
    if (now.wallMs < lastWall || mono < lastMono)
      throw Object.assign(new Error('CLOCK_CHANGED'), { code: 'WORKER_NATIVE_SUBMISSION_SCOPE_CHANGED' });
    if (controller.signal.aborted || signal?.aborted ||
        mono >= (ack ? deadline : authorizedUntil) || ack && now.wallMs >= ackUntilWall)
      throw timeoutError();
    lastMono = mono;
    lastWall = now.wallMs;
    return { mono, wallMs: now.wallMs };
  }
  try {
    const now = check(true);
    const remaining = Math.min(ackUntilWall - now.wallMs, Number((deadline - now.mono) / 1000n));
    if (remaining <= 0) throw timeoutError();
    const cancelled = new Promise((_, reject) => {
      onAbort = () => { controller.abort(); reject(timeoutError()); };
      signal?.addEventListener('abort', onAbort, { once: true });
      timer = setTimeout(onAbort, remaining);
    });
    const result = await Promise.race([Promise.resolve().then(() => {
      check(true);
      return command('/usr/bin/systemd-run', args, { timeout: remaining, maxBuffer: 4096,
        encoding: 'utf8', signal: controller.signal,
        env: { PATH: '/usr/bin:/bin', XDG_RUNTIME_DIR: '/run/user/' + process.getuid(),
          DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/user/' + process.getuid() + '/bus' } });
    }), cancelled]);
    check(true);
    return { result, check };
  } finally {
    clearTimeout(timer);
    if (onAbort) signal?.removeEventListener('abort', onAbort);
  }
}

module.exports = { ACK_MS, CLAIM_MS, EVIDENCE_MS, SUBMIT_MS, ENTRY_OBSERVATION_MS, STARTUP_MS, REGISTRATION_RESERVE_MS, BIND_MS, SOCKET_MS, claimWindowMs, execStartUs, workerExecStartUs, confirmSubmission };
