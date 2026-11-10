'use strict';
// Fixed, bounded failure evidence only. No error messages, paths, identities or permissions.
const { z } = require('zod');
const PREFIX = 'LB_TERMINAL_REFUSAL ';
const SUFFIXES = ['ACTION_UNVERIFIED', 'ARM_UNVERIFIED', 'CLOCK_CHANGED', 'CLOSED', 'DENIED', 'EVENT_CONFLICT', 'EXIT_UNVERIFIED',
  'EXPIRED', 'EXPIRY_NOT_REACHED', 'IDENTITY_CHANGED', 'INPUT_INVALID', 'LAB_DRIVER_REQUIRED', 'OLD_STATE', 'OPTIONS_INVALID',
  'OWNER_CHANGED', 'PERMIT_INVALID', 'QUERY_UNVERIFIED', 'READY_UNVERIFIED', 'REPLAY', 'RPC_UNVERIFIED', 'SCOPE_CHANGED',
  'SOCKET_EXISTS', 'SOCKET_LIMIT', 'SOCKET_UNVERIFIED', 'STATE_UNVERIFIED', 'TIMEOUT'];
const CODES = Object.freeze(Object.fromEntries(SUFFIXES.map(s => ['WORKER_TERMINAL_' + s, s])));
const KINDS = ['LEDGER', 'LAUNCH_STATE', 'OWNER', 'LEASE', 'CONFIG', 'BOOTSTRAP', 'OTHER'];
const CHECKS = ['OPEN', 'STAT', 'TYPE', 'ATTRIBUTES', 'LINKS', 'SIZE', 'READ', 'JSON'];
const REASONS = [...SUFFIXES, 'PRIVATE_STATE_INVALID', 'MISSING', 'EXCLUSIVE_CONFLICT', 'CONNECTION_LOST', 'INVALID_JSON', 'OTHER'];
const terminalFailureSchema = z.object({ version: z.literal(1), reason: z.enum(REASONS),
  privateState: z.object({ kind: z.enum(KINDS), check: z.enum(CHECKS) }).strict().optional() }).strict()
  .refine(v => !v.privateState || v.reason === 'PRIVATE_STATE_INVALID');
function terminalFailureDiagnostic(error) {
  let reason = 'OTHER', detail;
  try {
    const code = error?.code;
    if (typeof code === 'string' && Object.hasOwn(CODES, code)) reason = CODES[code];
    else if (code === 'WORKER_V2_PRIVATE_STATE_INVALID' || code === 'PROTOTYPE_CONFIG_INVALID') reason = 'PRIVATE_STATE_INVALID';
    else if (code === 'ENOENT') reason = 'MISSING';
    else if (code === 'EEXIST') reason = 'EXCLUSIVE_CONFLICT';
    else if (['ECONNRESET', 'EPIPE', 'ECONNREFUSED'].includes(code)) reason = 'CONNECTION_LOST';
    else if (code === 'ETIMEDOUT') reason = 'TIMEOUT';
    else if (error instanceof SyntaxError) reason = 'INVALID_JSON';
    if (reason === 'PRIVATE_STATE_INVALID') {
      const state = error.privateState, kind = state?.kind, check = state?.check;
      if (KINDS.includes(kind) && CHECKS.includes(check)) detail = Object.freeze({ kind, check });
    }
  } catch { /* Already captured fixed fields remain safe. */ }
  return Object.freeze({ version: 1, reason, ...(detail ? { privateState: detail } : {}) });
}
function defaultWrite(line) { require('node:fs').write(2, line, () => {}); }
function createTerminalRefusalReporter(role, { onRefusal, write = defaultWrite } = {}) {
  if (!['controller', 'guard'].includes(role) || typeof write !== 'function' || onRefusal !== undefined && typeof onRefusal !== 'function') throw new Error('TERMINAL_DIAGNOSTICS_OPTIONS_INVALID');
  let reported = false;
  function observe(fn, value) {
    try { Promise.resolve(fn(value)).catch(() => {}); } catch { /* Never bypass terminal cleanup. */ }
  }
  return Object.freeze({
    report(stage, error) {
      if (reported || !['startup', 'poll', 'request', 'timeout'].includes(stage)) return null;
      reported = true;
      const record = Object.freeze({ version: 1, role, stage, failure: terminalFailureDiagnostic(error) });
      observe(write, PREFIX + JSON.stringify(record) + '\n');
      if (onRefusal) observe(onRefusal, record);
      return record;
    }
  });
}
module.exports = { terminalFailureDiagnostic, terminalFailureSchema, createTerminalRefusalReporter, PREFIX };
