'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { loadPrototype, processIdentity } = require('../src/worker-prototype.cjs');
const { authorizationFingerprint } = require('../src/worker-guard.cjs');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { createSystemdInstanceDriver } = require('../src/worker-systemd.cjs');
const { createNativeProduct } = require('../src/worker-native-product.cjs');
const { verifyReadyTransportArtifacts } = require('../src/ready-transport.cjs');

const ACK = 'I_UNDERSTAND_NATIVE_OWNER_START';
const USAGE = 'Usage: node scripts/owner-start.cjs --state-dir <absolute-dir> --workspace <id> --transport-dir <absolute-dir> --ack ' + ACK;
const flags = Object.freeze({ admitted: false, deploymentReady: false });
const fail = code => { throw Object.assign(new Error(code), { code }); };
const canonicalPath = value => typeof value === 'string' && path.isAbsolute(value) && path.resolve(value) === value &&
  !/[\x00-\x1f\x7f]/.test(value);
const inside = (root, child) => root === child || child.startsWith(root + path.sep);

async function preflight({ directory, workspaceId, transportDirectory }) {
  if (process.platform !== 'linux' || process.getuid() === 0 || !canonicalPath(directory) || !canonicalPath(transportDirectory) ||
      typeof workspaceId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(workspaceId)) fail('OWNER_START_INPUT_INVALID');
  // The longest socket name uses the native role's 100-byte limit.
  if (Buffer.byteLength(path.join(directory, 'native-product-controller.sock')) > 100) fail('OWNER_START_PATH_LIMIT');
  const dir = await fs.lstat(directory);
  if (!dir.isDirectory() || dir.uid !== process.getuid() || (dir.mode & 0o7777) !== 0o700 ||
      await fs.realpath(directory) !== directory) fail('OWNER_START_PRIVATE_STATE_REQUIRED');
  const entries = await fs.readdir(directory);
  if (entries.length !== 1 || entries[0] !== 'prototype.json') fail('OWNER_START_FRESH_STATE_REQUIRED');
  const configPath = path.join(directory, 'prototype.json'), file = await fs.lstat(configPath);
  if (!file.isFile() || file.uid !== dir.uid || (file.mode & 0o7777) !== 0o600 || file.nlink !== 1)
    fail('OWNER_START_PRIVATE_STATE_REQUIRED');
  const { workspace, deadline } = await loadPrototype(configPath);
  if (workspace.id !== workspaceId || !workspace.enabled || !workspace.commands) fail('OWNER_START_WORKSPACE_REFUSED');
  if (inside(workspace.root, transportDirectory) || inside(directory, transportDirectory))
    fail('OWNER_START_TRANSPORT_LOCATION_REFUSED');
  await verifyReadyTransportArtifacts(transportDirectory);
  const root = await fs.stat(workspace.root), self = await processIdentity();
  const remaining = deadline - Date.now();
  if (remaining < 3000 || remaining > 1800000) fail('OWNER_START_DEADLINE_REFUSED');
  return { bootId: self.bootId, workerRuntimeInstanceId: randomUUID(),
    workspace: { id: workspaceId, root: workspace.root, dev: String(root.dev), ino: String(root.ino) },
    deadline: new Date(deadline).toISOString(), authorizationHash: authorizationFingerprint(workspace, deadline) };
}

// A manager must be bound explicitly. Only main() selects the real command
// runner, after the operator supplies the acknowledgement.
async function runOwnerForeground(options, { bindManager, publishReady }) {
  let interrupted = false;
  const onSignal = () => { interrupted = true; };
  process.on('SIGTERM', onSignal); process.on('SIGINT', onSignal);
  try {
    const context = await preflight(options);
    if (interrupted) fail('OWNER_START_INTERRUPTED');
    const registry = await openInstanceRegistry({ directory: options.directory, context });
    const { command, query = command, startupAbortCommand = command, readText, readdir } = bindManager(registry);
    if (typeof command !== 'function') fail('OWNER_START_MANAGER_REQUIRED');
    const driver = createSystemdInstanceDriver({ registry, command: query, readText, readdir,
      nativeProduct: true, stagedGuardPolicy: true, allowStop: false,
      startupAbortAdapter: true, startupAbortCommand, startupAbortQuery: query });
    if (interrupted) fail('OWNER_START_INTERRUPTED');
    const session = await createNativeProduct({ registry, driver, command, transportDirectory: options.transportDirectory,
      registrationPublicationCoordination: true, localMaintenance: true, localOwnerHost: true }).start();
    const scope = { descriptorPath: session.maintenance.descriptorPath, workspaceId: context.workspace.id, deadline: context.deadline, ...flags };
    // hostOwnerSession already catches signals from here on. A signal received
    // during startup must use the original stop latch once a session exists.
    if (interrupted) await session.stop();
    else {
      try { await Promise.race([publishReady({ status: 'ready', ...scope }), session.completion]); }
      catch (error) {
        await session.stop();
        if (error.code === 'WORKER_OWNER_HOST_UNVERIFIED') throw error;
        fail('OWNER_START_READY_OUTPUT_FAILED');
      }
    }
    const outcome = await session.completion;
    return { status: 'closed', ...scope, ownerOutcome: outcome.ownerOutcome, receiptPublished: outcome.receiptPublished };
  } finally {
    process.off('SIGTERM', onSignal); process.off('SIGINT', onSignal);
  }
}

function parse(argv) {
  const names = new Map([['--state-dir', 'directory'], ['--workspace', 'workspaceId'],
    ['--transport-dir', 'transportDirectory'], ['--ack', 'ack']]);
  const options = {};
  if (argv.length !== names.size * 2) return null;
  for (let i = 0; i < argv.length; i += 2) {
    const name = names.get(argv[i]);
    if (!name || name in options || !argv[i + 1] || argv[i + 1].startsWith('--')) return null;
    options[name] = argv[i + 1];
  }
  return options;
}

async function main(argv) {
  if (argv.length === 1 && argv[0] === '--help') { console.log(USAGE); return; }
  const options = parse(argv);
  if (!options || options.ack !== ACK) {
    console.error(USAGE); process.exitCode = 2; return;
  }
  // Errors on stdout can follow the write callback (for example EPIPE).
  const stdout = process.stdout;
  const onOutputError = () => {};
  stdout.on('error', onOutputError);
  const write = value => new Promise((resolve, reject) => {
    stdout.write(JSON.stringify(value) + '\n', error => error ? reject(error) : resolve());
  });
  try {
    const outcome = await runOwnerForeground(options, { bindManager: () => ({ command: promisify(execFile) }), publishReady: write });
    await write(outcome);
  } catch (error) {
    const candidate = error.code || error.message;
    const code = typeof candidate === 'string' && /^(?:OWNER_START_|WORKER_|PROTOTYPE_|READY_)[A-Z0-9_]{1,80}$/.test(candidate)
      ? candidate : 'OWNER_START_UNVERIFIED';
    const startup = error.startup, outcome = error.outcome;
    console.error(JSON.stringify({ status: 'unverified', code, ...flags,
      ...(startup && { startup: { failureStage: startup.failureStage, failureCode: startup.failureCode, startupAbort: startup.startupAbort } }),
      ...(['scope', 'prepare', 'pre-open', 'open', 'verify'].includes(error.productStage) &&
        { productStage: error.productStage, causeCode: error.causeCode }),
      ...(error.startupCleanup && { startupCleanup: error.startupCleanup }),
      ...(error.nativePreparation && { nativePreparation: error.nativePreparation }),
      ...(outcome && { ownerOutcome: outcome.ownerOutcome, receiptPublished: outcome.receiptPublished }) }));
    process.exitCode = 2;
  }
}

if (require.main === module) void main(process.argv.slice(2));
module.exports = { runOwnerForeground, ACK };
