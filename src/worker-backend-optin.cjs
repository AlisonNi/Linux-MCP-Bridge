'use strict';
// M-P2-ENTRY-WORKER-OPTIN-01. Explicit, fail-closed opt-in that lets the
// production entry (scripts/lb -> src/bridge.cjs -> src/server.cjs) attach to
// an independently authorized Worker prototype backend instead of ordinary
// Jobs. Default behaviour is completely unchanged: with no opt-in the resolver
// returns null and appOptions() produces exactly the original createApp args.
//
// This module NEVER starts a worker, writes a file, opens a socket, touches a
// unit or opens a public window. It validates an explicit request, delegates
// attachment to the existing attachPrototypeBackend() contract, and projects the
// arguments for createApp(). A bad or incomplete request is refused loudly; it
// never silently falls back to ordinary Jobs (which would hide a miswiring).
//
// It does NOT change admitted, deploymentReady, the 51-second acceptance window,
// allowStop, the ROLLOUT gates or the C1-C4 evidence level.
const path = require('node:path');

const ACK = 'I_UNDERSTAND_EXPLICIT_WORKER_BACKEND_OPT_IN';
const FLAG = 'LOCALBRIDGE_WORKER_BACKEND';
const FIELDS = Object.freeze(['LOCALBRIDGE_WORKER_CONFIG_PATH', 'LOCALBRIDGE_WORKER_SOCKET_PATH',
  'LOCALBRIDGE_WORKER_RUNTIME_ID', 'LOCALBRIDGE_WORKER_UNTIL']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_WINDOW_MS = 1800000;
const MAX_RESERVE_MS = 60000;

function refusal(code) {
  const error = new Error(code); error.code = code; return error;
}

function parseRequest(env = process.env, now = Date.now) {
  const flag = env[FLAG];
  if (flag === undefined || flag === '' || flag === '0') return null;
  if (flag !== '1') throw refusal('WORKER_BACKEND_OPT_IN_FLAG_INVALID');
  if (env.LOCALBRIDGE_WORKER_BACKEND_ACK !== ACK) throw refusal('WORKER_BACKEND_OPT_IN_ACK_REQUIRED');
  const get = key => {
    const value = env[key];
    if (typeof value !== 'string' || !value || /[\r\n\0]/.test(value))
      throw refusal('WORKER_BACKEND_OPT_IN_FIELD_INVALID: ' + key);
    return value;
  };
  const configPath = get(FIELDS[0]);
  const socketPath = get(FIELDS[1]);
  const expectedRuntimeInstanceId = get(FIELDS[2]);
  const until = get(FIELDS[3]);
  if (!path.isAbsolute(configPath) || configPath !== path.resolve(configPath) ||
      !path.isAbsolute(socketPath) || socketPath !== path.resolve(socketPath))
    throw refusal('WORKER_BACKEND_OPT_IN_PATH_INVALID');
  if (socketPath !== path.join(path.dirname(configPath), 'worker.sock'))
    throw refusal('WORKER_BACKEND_OPT_IN_SOCKET_MISMATCH');
  if (!UUID.test(expectedRuntimeInstanceId)) throw refusal('WORKER_BACKEND_OPT_IN_RUNTIME_ID_INVALID');
  const parsed = Date.parse(until);
  if (!Number.isSafeInteger(parsed) || new Date(parsed).toISOString() !== until)
    throw refusal('WORKER_BACKEND_OPT_IN_UNTIL_INVALID');
  const nowMs = now();
  if (!Number.isFinite(nowMs) || parsed <= nowMs || parsed - nowMs > MAX_WINDOW_MS)
    throw refusal('WORKER_BACKEND_OPT_IN_UNTIL_OUT_OF_RANGE');
  let cleanupReserveMs = 0;
  if (env.LOCALBRIDGE_WORKER_CLEANUP_RESERVE_MS !== undefined) {
    cleanupReserveMs = Number(env.LOCALBRIDGE_WORKER_CLEANUP_RESERVE_MS);
    if (!Number.isSafeInteger(cleanupReserveMs) || cleanupReserveMs < 0 || cleanupReserveMs > MAX_RESERVE_MS)
      throw refusal('WORKER_BACKEND_OPT_IN_RESERVE_INVALID');
  }
  return Object.freeze({ configPath, socketPath, expectedRuntimeInstanceId, until, cleanupReserveMs });
}

async function resolveWorkerBackend({ env = process.env, now = Date.now, attach } = {}) {
  const request = parseRequest(env, now);
  if (!request) return null;
  // Lazy require: the default path never loads the experimental wrapper.
  const attachBackend = attach || require('./worker-mcp.cjs').attachPrototypeBackend;
  try { return await attachBackend(request); }
  catch (error) { throw refusal('WORKER_BACKEND_ATTACH_FAILED: ' + (error.code || error.message)); }
}

// The single projection of createApp() arguments for start(). With no backend it
// reproduces the original archiveDirectory/publicGuard wiring byte for byte; with
// a backend it satisfies WORKER_BACKEND_OPT_IN_INVALID instead of bypassing it:
// no archiveDirectory, no publicGuard, configPath pinned to the worker's own
// private prototype config, and the deadline pinned to the worker's deadline.
function appOptions({ configPath, audit, auditPath, getServiceDeadline, publicWorkspace, commandBackend }) {
  if (commandBackend) {
    if (publicWorkspace) throw refusal('WORKER_BACKEND_PUBLIC_GUARD_REFUSED');
    return Object.freeze({ configPath: commandBackend.configPath, audit, commandBackend,
      getServiceDeadline: () => commandBackend.deadline });
  }
  return Object.freeze({ configPath, audit, getServiceDeadline,
    archiveDirectory: path.join(path.dirname(auditPath), 'jobs'),
    publicGuard: publicWorkspace ? { id: publicWorkspace.id, root: publicWorkspace.root,
      deadline: Date.parse(publicWorkspace.expiresAt) } : null });
}

function effectiveConfigPath(configPath, commandBackend) {
  return commandBackend ? commandBackend.configPath : configPath;
}

function description(backend) {
  if (!backend) return null;
  return Object.freeze({ kind: 'isolated-worker-mcp-v1', experimental: true,
    deadline: new Date(backend.deadline).toISOString(),
    workerRuntimeInstanceId: backend.workerRuntimeInstanceId });
}

module.exports = { ACK, FLAG, FIELDS, parseRequest, resolveWorkerBackend, appOptions,
  effectiveConfigPath, description, refusal };
