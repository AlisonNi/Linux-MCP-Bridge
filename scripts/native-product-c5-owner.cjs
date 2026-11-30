'use strict';
// Private child owner for the C5 scenarios. No default entry or business unit.
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { fork, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { mkTempDir } = require('./lb-temp-root.cjs');
const { processIdentity, loadPrototype, MARKER } = require('../src/worker-prototype.cjs');
const { key, live } = require('../src/worker-product-scope.cjs');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { authorizationFingerprint } = require('../src/worker-guard.cjs');
const { createSystemdInstanceDriver } = require('../src/worker-systemd.cjs');
const { createNativeProduct } = require('../src/worker-native-product.cjs');
const { buildReadyTransport } = require('../src/ready-transport.cjs');
const { NATIVE_ACCEPTANCE_WINDOW_MS } = require('../src/worker-native-product-scope.cjs');
const { preflight } = require('./native-startup-adapter-real-unit-check.cjs');
const ACK = 'I_AUTHORIZE_ISOLATED_NATIVE_PRODUCT_C5C6_REAL_CHECK';
const execute = promisify(execFile);
const fail = code => { throw Object.assign(new Error(code), { code }); };
const code = error => /^[A-Z0-9_]{1,80}$/.test(error.code || error.message || '') ? error.code || error.message : 'C5_OWNER_UNVERIFIED';

async function nativeOwner({ durationMs }) {
  const base = await mkTempDir('.lb-ns-'), directory = path.join(base, 'r'), root = path.join(base, 'w'), transportDirectory = path.join(base, 'n');
  const commands = [], command = async (exe, argv, options = {}) => {
    commands.push({ exe, argv: [...argv] }); return execute(exe, argv, { ...options, timeout: Math.min(options.timeout || 10000, 10000) });
  };
  let registry;
  try {
    const checked = await preflight({ command, stateDirectory: directory, unitPrefix: 'lb-realpair-' });
    if (!checked.passed) fail('C5_OWNER_PREFLIGHT_REFUSED');
    for (const dir of [directory, root, transportDirectory]) await fs.mkdir(dir, { mode: 0o700 });
    await buildReadyTransport({ directory: transportDirectory });
    const deadline = new Date(Date.now() + durationMs).toISOString();
    const workspace = { id: 'native-c5', root, name: 'isolated C5', token: crypto.randomBytes(32).toString('hex'),
      enabled: true, write: true, commands: true, shell: false, desktop: false };
    await fs.writeFile(path.join(directory, 'prototype.json'), JSON.stringify({ version: 2, prototype: { mode: MARKER, deadline }, workspaces: [workspace] }), { mode: 0o600 });
    const config = await loadPrototype(path.join(directory, 'prototype.json')), st = await fs.stat(root), self = await processIdentity();
    const context = { bootId: self.bootId, workerRuntimeInstanceId: crypto.randomUUID(), deadline,
      workspace: { id: workspace.id, root, dev: String(st.dev), ino: String(st.ino) },
      authorizationHash: authorizationFingerprint(config.workspace, config.deadline) };
    registry = await openInstanceRegistry({ directory, context });
    const driver = createSystemdInstanceDriver({ registry, nativeProduct: true, stagedGuardPolicy: true, allowStop: false,
      startupAbortAdapter: true, command, startupAbortCommand: command, startupAbortQuery: command });
    const session = await createNativeProduct({ registry, driver, command, transportDirectory, registrationPublicationCoordination: true }).start();
    return { registry, workspace: config.workspace, session, commands };
  } catch (error) {
    error.ownerEvidence = { directory, commands, units: {} };
    if (registry) {
      try { error.ownerEvidence.units = Object.fromEntries((await registry.inspect()).entries.map(e => [e.role, e.unit])); }
      catch { error.ownerEvidence.snapshotUnverified = true; }
    }
    throw error;
  }
}

// The IPC channel carries references and results, never an E2 permit. Every
// terminal request stays in the original owner process with its original object.
function serveOwner(factory = nativeOwner) {
  let owned, booted = false, busy = false;
  const send = value => new Promise((resolve, reject) => process.send(value, error => error ? reject(error) : resolve()));
  const finish = async () => { if (owned) { await owned.session.stop(); await owned.cleanup?.(); } };
  process.on('disconnect', () => { void finish().finally(() => process.exit(1)); });
  process.on('message', async message => {
    if (busy) return;
    busy = true;
    try {
      if (!booted) {
        if (message?.action !== 'boot' || message.ack !== ACK || !Number.isInteger(message.durationMs) || message.durationMs < 20000 || message.durationMs > 45000) fail('C5_OWNER_BOOT_REFUSED');
        booted = true; owned = await factory(message);
        const state = await owned.session.status(), ledger = await owned.registry.inspect();
        await send({ ready: { directory: owned.registry.directory, context: owned.registry.context, workspace: owned.workspace,
          owner: key(await processIdentity()), roles: Object.fromEntries(ledger.entries.filter(e => e.observed).map(e => [e.role, e.observed])),
          state, resources: owned.resources || [], commands: owned.commands || [] } });
      } else {
        if (!owned || !/^[a-f0-9-]{36}$/.test(message?.id || '')) fail('C5_OWNER_REQUEST_REFUSED');
        if (message.action === 'close') {
          await finish(); await send({ id: message.id, closed: true, commands: owned.commands || [] }); process.exit(0);
        }
        if (message.action !== 'invalidate' || !['revoked', 'expired', 'write-revoked', 'deadline-changed', 'archive-lock-replaced'].includes(message.reason)) fail('C5_OWNER_REQUEST_REFUSED');
        let maintenanceRefused = false, maintenanceFailure = null;
        try { await owned.session.handoff(); } catch (error) { maintenanceRefused = true; maintenanceFailure = error.maintenanceFailure || null; }
        const reason = message.reason === 'write-revoked' ? 'revoked' : ['deadline-changed', 'archive-lock-replaced'].includes(message.reason) ? 'stop' : message.reason;
        let terminal, cleanupError;
        try { terminal = await owned.session.stop(reason); } catch (error) { cleanupError = code(error); }
        const status = await owned.session.status();
        await send({ id: message.id, maintenanceRefused, maintenanceFailure, status, terminal: terminal || status,
          ...(cleanupError ? { cleanupError } : {}), commands: owned.commands || [], diagnostics: owned.diagnostics?.() });
      }
    } catch (error) { await send({ ...(message?.id ? { id: message.id } : {}), error: code(error), ...(error.ownerEvidence ? { evidence: error.ownerEvidence } : {}) }).catch(() => {}); }
    finally { busy = false; }
  });
}

async function startOwner({ ack, durationMs, entry = __filename }) {
  if (ack !== ACK) fail('C5_OWNER_ACK_REQUIRED');
  const child = fork(entry, [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] }), pending = new Map();
  const identity = key(await processIdentity(child.pid));
  let ended = false, resolveExit, commands = [];
  const exited = new Promise(resolve => { resolveExit = resolve; });
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('C5_OWNER_START_TIMEOUT')), NATIVE_ACCEPTANCE_WINDOW_MS);
    pending.set('ready', { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
  });
  const closed = () => {
    ended = true; resolveExit();
    for (const p of pending.values()) p.reject(new Error('C5_OWNER_EXITED')); pending.clear();
  };
  child.once('exit', closed); child.once('error', closed);
  child.on('message', message => {
    if (message.ready?.commands || message.commands) commands = message.ready?.commands || message.commands;
    const id = message?.id || 'ready', p = pending.get(id); if (!p) return;
    pending.delete(id); if (message.error) p.reject(Object.assign(new Error(message.error), { ownerEvidence: message.evidence })); else p.resolve(message.ready || message);
  });
  const request = (action, reason) => new Promise((resolve, reject) => {
    if (ended) { reject(new Error('C5_OWNER_EXITED')); return; }
    const id = crypto.randomUUID(), timer = setTimeout(() => { pending.delete(id); reject(new Error('C5_OWNER_REQUEST_TIMEOUT')); }, 20000);
    pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
    child.send({ id, action, ...(reason ? { reason } : {}) }, error => { if (error) { pending.delete(id); clearTimeout(timer); reject(error); } });
  });
  const kill = async () => { if (!ended) { await live(identity); child.kill('SIGKILL'); await exited; } };
  const dispose = async () => {
    if (ended) return;
    try {
      await request('close');
      let timer;
      try { await Promise.race([exited, new Promise(resolve => { timer = setTimeout(resolve, 1000); })]); }
      finally { clearTimeout(timer); }
    } finally { await kill(); }
  };
  child.send({ action: 'boot', ack, durationMs });
  try { const value = await ready; if (JSON.stringify(value.owner) !== JSON.stringify(identity)) fail('C5_OWNER_IDENTITY_CHANGED'); return { ready: value, request, kill, dispose, get commands() { return commands; } }; }
  catch (error) { await kill(); throw error; }
}

if (require.main === module) {
  if (!process.send) { process.stderr.write('C5_OWNER_IPC_REQUIRED\n'); process.exitCode = 2; }
  else serveOwner();
}
module.exports = { ACK, startOwner, serveOwner };
