'use strict';
// Fixed classifications only: no raw exception, identity, path or credential text.
const PREFIX = 'LB_CONTROL_REFUSAL ';
const ROLES = ['controller', 'guard'];
const STAGES = ['poll', 'timer', 'startup', 'binding-request', 'registration-request', 'info-request'];
const PHASES = ['inactive', 'paused', 'finished', 'registered'];
const CODES = Object.freeze({
  PROTOTYPE_CONFIG_INVALID: 'PRIVATE_STATE',
  WORKER_V2_PRIVATE_STATE_INVALID: 'PRIVATE_STATE', WORKER_V2_CONTEXT_CHANGED: 'LEDGER_DATA',
  WORKER_V2_LEDGER_INVALID: 'LEDGER_DATA', WORKER_V2_INPUT_INVALID: 'LEDGER_DATA',
  WORKER_PAUSED_STATE_SHARED_REOPEN_LIMIT: 'SHARED_REOPEN_LIMIT', WORKER_PAUSED_LEDGER_SHARED_REOPEN_LIMIT: 'SHARED_REOPEN_LIMIT',
  WORKER_PAUSED_STATE_REOPEN_LIMIT: 'STATE_REOPEN_LIMIT', WORKER_PAUSED_STATE_READ_LIMIT: 'STATE_READ_LIMIT',
  WORKER_PAUSED_STATE_FILE_INVALID: 'STATE_FILE', WORKER_PAUSED_STATE_DATA_CHANGED: 'STATE_DATA',
  WORKER_PAUSED_STATE_UNVERIFIED: 'STATE_OBSERVATION', WORKER_PAUSED_STATE_OPTIONS_INVALID: 'STATE_OBSERVATION',
  WORKER_PAUSED_LEDGER_REOPEN_LIMIT: 'LEDGER_REOPEN_LIMIT', WORKER_PAUSED_LEDGER_FILE_INVALID: 'LEDGER_FILE',
  WORKER_PAUSED_LEDGER_DATA_CHANGED: 'LEDGER_DATA', WORKER_PAUSED_LEDGER_UNVERIFIED: 'LEDGER_OBSERVATION',
  WORKER_REGISTRATION_CLOCK_BUDGET: 'CLOCK_BUDGET', WORKER_REGISTRATION_SCOPE_CHANGED: 'REGISTRATION_SCOPE',
  WORKER_REGISTRATION_LEASE_CHANGED: 'REGISTRATION_LEASE', WORKER_REGISTRATION_PROOF_CHANGED: 'REGISTRATION_PROOF',
  WORKER_REGISTRATION_RELEASE_UNVERIFIED: 'RELEASE_CHECK',
  WORKER_REGISTRATION_PUBLICATION_UNVERIFIED: 'PUBLICATION_CHECK',
  WORKER_REGISTRATION_UNVERIFIED: 'REGISTRATION_CHECK', WORKER_NATIVE_SCOPE_CHANGED: 'ENTRY_SCOPE',
  WORKER_NATIVE_OWNER_CHANGED: 'OWNER_CHANGED', WORKER_NATIVE_ROOT_CHANGED: 'ROOT_CHANGED',
  WORKER_NATIVE_AUTHORIZATION_CHANGED: 'AUTHORIZATION_CHANGED', WORKER_NATIVE_EXPIRED: 'CLOCK_BUDGET',
  WORKER_NATIVE_CLOCK_CHANGED: 'CLOCK_BUDGET', WORKER_CONTROL_ENTRY_CHANGED: 'ENTRY_SCOPE'
});
const PRIVATE_KINDS = ['LEDGER', 'LAUNCH_STATE', 'OWNER', 'LEASE', 'CONFIG', 'BOOTSTRAP', 'OTHER'];
const PRIVATE_CHECKS = ['OPEN', 'STAT', 'TYPE', 'ATTRIBUTES', 'LINKS', 'SIZE', 'READ', 'JSON'];
const STATE_FILE_POINTS = Object.freeze({
  BEFORE: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS'], AFTER: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS'],
  NAMED_RECHECK: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', 'IDENTITY'],
  CURRENT_RECHECK: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', 'IDENTITY'],
  FINAL: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS'], BUFFER: ['SIZE'],
  NAMED: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', 'IDENTITY'], CURRENT: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', 'IDENTITY']
});
function stateFileDetail(value) {
  try {
    const point = value?.point, check = value?.check;
    if (value && Object.keys(value).sort().join(',') === 'check,point' && typeof point === 'string' &&
        Object.hasOwn(STATE_FILE_POINTS, point) && STATE_FILE_POINTS[point].includes(check))
      return Object.freeze({ point, check });
  } catch {}
  return null;
}
// Denial-only lease observation. Never a lease identity or recovery permission.
function leaseObservationDetail(value) {
  try {
    const point = value?.point, check = value?.check;
    if (value && Object.keys(value).sort().join(',') === 'check,point' && point === 'STAT' &&
        ['TYPE', 'UID', 'MODE', 'LINKS', 'SIZE'].includes(check)) return Object.freeze({ point, check });
  } catch {}
  return null;
}
// Optional ledger detail supplements existing reasons; it grants no recovery.
const LEDGER_POINTS = Object.freeze({
  OPTIONS: ['INPUT'], ENTRY: ['BUSY'], BUFFER: ['SIZE'],
  BEFORE: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS'], AFTER: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS'],
  FINAL: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS'],
  NAMED_RECHECK: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', 'IDENTITY'],
  CURRENT_RECHECK: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', 'IDENTITY'],
  NAMED: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', 'IDENTITY'], CURRENT: ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', 'IDENTITY']
});
const LEDGER_REASONS = ['LEDGER_OBSERVATION', 'LEDGER_FILE'];
function ledgerObservationDetail(value) {
  try {
    const point = value?.point, check = value?.check;
    if (value && Object.keys(value).sort().join(',') === 'check,point' && typeof point === 'string' &&
        Object.hasOwn(LEDGER_POINTS, point) && LEDGER_POINTS[point].includes(check))
      return Object.freeze({ point, check });
  } catch {}
  return null;
}
// Coordinator-only causes. Never copy an exception message, path or arbitrary code.
const REGISTRATION_CODES = Object.freeze({
  WORKER_CONTROL_REGISTRATION_BUSY: 'COORDINATOR_BUSY',
  WORKER_SYSTEMD_BUSY: 'SYSTEMD_BUSY', WORKER_SYSTEMD_TIMEOUT: 'SYSTEMD_TIMEOUT',
  WORKER_SYSTEMD_UNVERIFIED: 'SYSTEMD_UNVERIFIED', WORKER_SYSTEMD_SCOPE_REFUSED: 'SYSTEMD_SCOPE',
  WORKER_SYSTEMD_SNAPSHOT_CHANGED: 'SYSTEMD_SNAPSHOT',
  WORKER_V2_ACQUIRE_UNVERIFIED: 'ACQUIRE_UNVERIFIED', WORKER_V2_ACTION_UNCERTAIN: 'ACTION_UNCERTAIN',
  WORKER_V2_LEASE_HELD: 'LEASE_HELD', WORKER_V2_LEASE_CHANGED: 'LEASE_CHANGED',
  WORKER_V2_EXECUTION_INCOMPLETE: 'EXECUTION_INCOMPLETE', WORKER_V2_STATE_UNCERTAIN: 'STATE_UNCERTAIN',
  WORKER_V2_GENERATION_UNREGISTERED: 'GENERATION_UNREGISTERED', WORKER_V2_BINDING_INVALID: 'BINDING_INVALID',
  WORKER_BOOTSTRAP_PERMIT_INVALID: 'BOOTSTRAP_PERMIT', WORKER_BOOTSTRAP_PERMIT_USED: 'BOOTSTRAP_PERMIT_USED',
  WORKER_BOOTSTRAP_SCOPE_CHANGED: 'BOOTSTRAP_SCOPE', WORKER_BOOTSTRAP_INCOMPLETE: 'BOOTSTRAP_INCOMPLETE',
  WORKER_IDENTITY_MISMATCH: 'WORKER_IDENTITY', WORKER_RESPONSE_UNCERTAIN: 'WORKER_RESPONSE',
  EEXIST: 'EXCLUSIVE_CLAIM', ENOENT: 'MISSING', ECONNRESET: 'CONNECTION_RESET'
});
const REASONS = [...new Set([...Object.values(CODES), 'OTHER',
  ...PRIVATE_KINDS.flatMap(kind => PRIVATE_CHECKS.map(check => 'PRIVATE_' + kind + '_' + check))])];
function controlFailureReason(error) {
  let reason = 'OTHER';
  try {
    const code = error?.code;
    if (typeof code === 'string' && Object.hasOwn(CODES, code)) reason = CODES[code];
    if (reason === 'PRIVATE_STATE') {
      const detail = error.privateState, kind = detail?.kind, check = detail?.check;
      if (PRIVATE_KINDS.includes(kind) && PRIVATE_CHECKS.includes(check)) reason = 'PRIVATE_' + kind + '_' + check;
    }
  } catch {}
  return reason;
}
const REGISTRATION_CAUSES = new Set([...REASONS, ...Object.values(REGISTRATION_CODES)]);
function registrationFailureDiagnostic(error) {
  let cause = controlFailureReason(error), operationCause = 'OTHER';
  try {
    const code = error?.code;
    if (typeof code === 'string' && Object.hasOwn(REGISTRATION_CODES, code)) cause = REGISTRATION_CODES[code];
    // Only the known acquire wrapper may carry a sanitized inner observation.
    if (code === 'WORKER_V2_ACQUIRE_UNVERIFIED') {
      const inner = error.operationCause;
      if (typeof inner === 'string' && REGISTRATION_CAUSES.has(inner)) operationCause = inner;
    }
  } catch {}
  return { cause, operationCause };
}
// Carry a failed coordinator result through native startup without copying its
// arbitrary object, messages or identities. This summary is never a permission.
const REGISTRATION_STAGES = ['scope', 'prepare-controls', 'registering', 'registration', 'finish-controls', 'verification'];
const REGISTRATION_STEPS = ['coordinator-claim', 'control-scope', 'control-socket', 'control-info', 'shared-scope', 'worker-scope',
  'native-inspect', 'native-activation', 'registration-claim', 'prepare-control', 'publish-registering', 'bootstrap-prepare',
  'bootstrap-complete', 'bootstrap-verify', 'finish-control', 'final-proof', 'publish-commit', 'registered-info', 'publish-result'];
const REGISTRATION_OPERATIONS = ['operation', 'socket-stat', 'socket-attributes', 'barrier-rpc', 'barrier-response', 'proof-read'];
const RELEASE_STAGES = ['capability', 'scope', 'prepare-controller', 'prepare-guard', 'before-unlock', 'unlock', 'after-unlock', 'finish-controller', 'finish-guard', 'final-scope'];
const PUBLICATION_STAGES = ['capability', 'scope', 'prepare-controller', 'prepare-guard', 'before-publish', 'publish', 'after-publish', 'finish-controller', 'finish-guard', 'final-scope'];
const PUBLICATION_CHECKS = ['caller-scope', 'owner', 'launch-budget', 'configuration', 'workspace',
  'role-identity', 'registration-record', 'control-socket', 'published-value', 'clock', 'timeout'];
function publicationFailureDiagnostic(error) {
  const { publicationStage, publicationCheck } = error || {};
  return {
    publicationStage: PUBLICATION_STAGES.includes(publicationStage) ? publicationStage : 'scope',
    ...(PUBLICATION_CHECKS.includes(publicationCheck) ? { publicationCheck } : {})
  };
}
const COORDINATOR_REASONS = ['ABORTED', 'CLOCK_REGRESSION', 'DEADLINE_EXCEEDED', 'STEP_TIMEOUT', 'VERIFICATION_OR_OPERATION_REJECTED'];
function registrationResultDiagnostic(result) {
  try {
    if (result?.version !== 1 || result.status !== 'unverified' || result.registrationVerified !== false ||
        result.readyNotificationSent !== false || result.controllerAdmitted !== false || result.deploymentReady !== false) return null;
    const d = result.diagnostic, stage = result.failureStage, step = d?.step, role = d?.role, operation = d?.operation,
      reason = d?.reason, cause = d?.cause, operationCause = d?.operationCause, elapsedMs = d?.elapsedMs, releaseStage = d?.releaseStage, publicationStage = d?.publicationStage;
    const phase = source => Object.freeze(Object.fromEntries(ROLES.map(role => {
      const value = source?.[role]; return [role, [true, false, 'unknown'].includes(value) ? value : 'unknown'];
    })));
    return Object.freeze({ stage: REGISTRATION_STAGES.includes(stage) ? stage : 'unknown',
      ...(REGISTRATION_OPERATIONS.includes(operation) ? { operation } : {}),
      ...(RELEASE_STAGES.includes(releaseStage) ? { releaseStage } : {}),
      ...(PUBLICATION_STAGES.includes(publicationStage) ? publicationFailureDiagnostic({ publicationStage, publicationCheck: d?.publicationCheck }) : {}),
      step: REGISTRATION_STEPS.includes(step) ? step : 'unknown', role: ['worker', ...ROLES].includes(role) ? role : null,
      reason: COORDINATOR_REASONS.includes(reason) ? reason : 'VERIFICATION_OR_OPERATION_REJECTED',
      cause: REGISTRATION_CAUSES.has(cause) ? cause : 'OTHER', operationCause: REGISTRATION_CAUSES.has(operationCause) ? operationCause : 'OTHER',
      elapsedMs: Number.isSafeInteger(elapsedMs) && elapsedMs >= 0 && elapsedMs <= 60000 ? elapsedMs : null,
      prepared: phase(result.prepared), finished: phase(result.finished) });
  } catch { return null; }
}
// Consume asynchronous fd errors as well as synchronous failures: logging must
// not bypass the caller's original stop/cleanup path when stderr is closed.
const writeRefusal = line => require('node:fs').write(2, line, () => {});
function createControlRefusalReporter(role, write = writeRefusal) {
  if (!ROLES.includes(role) || typeof write !== 'function') throw new Error('WORKER_CONTROL_DIAGNOSTIC_OPTIONS_INVALID');
  let sent = false;
  return Object.freeze({ report(stage, phase, error) {
    if (sent) return; sent = true;
    const reason = controlFailureReason(error);
    const record = { version: 1, role, stage: STAGES.includes(stage) ? stage : 'poll',
      phase: PHASES.includes(phase) ? phase : 'inactive', reason };
    if (reason === 'STATE_FILE') {
      try { const detail = stateFileDetail(error?.stateFile); if (detail) record.stateFile = detail; } catch {}
    }
    if (LEDGER_REASONS.includes(reason)) {
      try { const detail = ledgerObservationDetail(error?.ledgerObservation); if (detail) record.ledgerObservation = detail; } catch {}
    }
    if (reason === 'ENTRY_SCOPE') {
      try { const detail = leaseObservationDetail(error?.leaseObservation); if (detail) record.leaseObservation = detail; } catch {}
    }
    try { write(PREFIX + JSON.stringify(record) + '\n'); } catch {} // Logging must never block the original stop path.
  } });
}
function parseControlRefusal(line) {
  if (typeof line !== 'string' || Buffer.byteLength(line) > 512 || !line.startsWith(PREFIX)) return null;
  try {
    const r = JSON.parse(line.slice(PREFIX.length));
    const keys = Object.keys(r).sort().join(','), hasDetail = Object.hasOwn(r, 'stateFile'), hasLedger = Object.hasOwn(r, 'ledgerObservation'), hasLease = Object.hasOwn(r, 'leaseObservation');
    if (keys !== (hasDetail ? 'phase,reason,role,stage,stateFile,version' : hasLedger ? 'ledgerObservation,phase,reason,role,stage,version' : hasLease ? 'leaseObservation,phase,reason,role,stage,version' : 'phase,reason,role,stage,version') || r.version !== 1 ||
        !ROLES.includes(r.role) || !STAGES.includes(r.stage) || !PHASES.includes(r.phase) || !REASONS.includes(r.reason)) return null;
    if (hasDetail) {
      const detail = stateFileDetail(r.stateFile);
      if (r.reason !== 'STATE_FILE' || !detail) return null;
      r.stateFile = detail;
    }
    if (hasLedger) {
      const detail = ledgerObservationDetail(r.ledgerObservation);
      if (!LEDGER_REASONS.includes(r.reason) || !detail) return null;
      r.ledgerObservation = detail;
    }
    if (hasLease) {
      const detail = leaseObservationDetail(r.leaseObservation);
      if (r.reason !== 'ENTRY_SCOPE' || !detail) return null;
      r.leaseObservation = detail;
    }
    return Object.freeze(r);
  } catch { return null; }
}
module.exports = { createControlRefusalReporter, parseControlRefusal, registrationFailureDiagnostic, registrationResultDiagnostic, publicationFailureDiagnostic };
