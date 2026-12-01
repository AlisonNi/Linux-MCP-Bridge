'use strict';
const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os');
const { constants } = require('node:fs');
const { execFile } = require('node:child_process');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { promisify, isDeepStrictEqual: same } = require('node:util');
const { tempRoot } = require('./lb-temp-root.cjs');
const { readPrivate } = require('../src/worker-product-scope.cjs');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { MARKER, loadPrototype } = require('../src/worker-prototype.cjs');
const { authorizationFingerprint } = require('../src/worker-guard.cjs');
const { buildReadyTransport, verifyReadyTransportArtifacts } = require('../src/ready-transport.cjs');
const { createNativeObservationRun, reviewNativeObservation } = require('./native-e2-observation-run.cjs');

const execute = promisify(execFile), ROOT = path.resolve(__dirname, '..');
const CANDIDATE = 'P1-E2-OBS-01';
const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const NATIVE_UNIT = /^localbridge-(?:worker|controller|guard)-v2-[0-9a-f]{32}\.service$/;
const LIST = ['--user', 'list-units', '--all', '--plain', '--no-legend', '--no-pager'];
const VERSION = ['--user', 'show', '--property=Version', '--value'];
const BUSINESS = ['localbridge.service', 'localbridge-tailscaled.service', 'localbridge-worker-lab.service'];
const FIELDS = ['Id', 'LoadState', 'ActiveState', 'SubState', 'MainPID', 'InvocationID', 'ControlGroup'];
const FLAGS = Object.freeze({ admitted: false, deploymentReady: false });
const limit = (value, maximum) => Number.isSafeInteger(value) && value > 0 && value <= maximum;
const fail = suffix => { throw new Error('WORKER_NATIVE_HOST_' + suffix); };
function code(error) {
  return /^WORKER_[A-Z0-9_]{1,96}$/.test(error?.message || '') ? error.message : 'WORKER_NATIVE_HOST_UNVERIFIED';
}

async function sourceDigest() {
  const hash = createHash('sha256');
  async function add(relative) {
    const file = path.join(ROOT, relative), stat = await fs.lstat(file);
    if (stat.isDirectory()) {
      for (const entry of (await fs.readdir(file)).sort()) await add(path.join(relative, entry));
    } else if (stat.isFile()) {
      const digest = createHash('sha256').update(await fs.readFile(file)).digest('hex');
      hash.update(JSON.stringify([relative, digest]) + '\n');
    } else fail('SOURCE_UNVERIFIED');
  }
  for (const entry of ['package.json', 'package-lock.json', 'scripts', 'src']) await add(entry);
  return hash.digest('hex');
}

function allowedCommand(exe, args) {
  if (!Array.isArray(args) || !args.every(arg => typeof arg === 'string')) return false;
  if (exe === SYSTEMD_RUN) return same(args, ['--help']) ||
    same(args.slice(0, 4), ['--user', '--collect', '--no-ask-password', '--no-block']) &&
    args[4]?.startsWith('--unit=') && NATIVE_UNIT.test(args[4].slice(7));
  if (exe !== SYSTEMCTL) return false;
  if (same(args, LIST) || same(args, VERSION)) return true;
  const [manager, verb, target, ...fields] = args;
  if (manager !== '--user') return false;
  if (verb === '--no-block') return args.length === 4 && target === 'stop' && NATIVE_UNIT.test(fields[0]);
  return verb === 'show' && (BUSINESS.includes(target) || NATIVE_UNIT.test(target)) && fields.length > 0 &&
    fields.length % 2 === 0 && fields.every((field, i) => i % 2 ? /^[A-Za-z]+$/.test(field) : field === '-p');
}

function userManager({ run = execute } = {}) {
  const uid = process.getuid(), directory = '/run/user/' + uid;
  return (exe, args, { timeout = 1000, maxBuffer = 65536, signal } = {}) => {
    if (uid === 0 || !allowedCommand(exe, args) || !limit(timeout, 1000) || !limit(maxBuffer, 65536))
      fail('MANAGER_COMMAND_REFUSED');
    return run(exe, args, { timeout, maxBuffer, signal, encoding: 'utf8', shell: false,
      env: { PATH: '/usr/bin:/bin', LANG: 'C', XDG_RUNTIME_DIR: directory,
        DBUS_SESSION_BUS_ADDRESS: 'unix:path=' + directory + '/bus' } });
  };
}

async function businessSnapshot(command) {
  const facts = {};
  for (const unit of BUSINESS) {
    const argv = ['--user', 'show', unit, ...FIELDS.flatMap(field => ['-p', field])];
    let output;
    try { output = (await command(SYSTEMCTL, argv)).stdout; }
    catch (error) {
      if (error.code !== 1 || !error.stdout?.split('\n').includes('LoadState=not-found')) throw error;
      output = error.stdout;
    }
    const rows = output.trim().split('\n').map(row => [row.slice(0, row.indexOf('=')), row.slice(row.indexOf('=') + 1)]);
    const record = Object.fromEntries(rows);
    if (rows.length !== FIELDS.length || !FIELDS.every(field => Object.hasOwn(record, field)) || record.Id !== unit ||
        !['loaded', 'not-found'].includes(record.LoadState)) fail('BUSINESS_SNAPSHOT_UNVERIFIED');
    facts[unit] = record;
  }
  return facts;
}

async function preflight(command) {
  const uid = process.getuid();
  if (process.platform !== 'linux' || uid === 0) fail('HOST_REFUSED');
  const runtime = '/run/user/' + uid;
  const directory = await fs.lstat(runtime), bus = await fs.lstat(path.join(runtime, 'bus'));
  if (!directory.isDirectory() || directory.uid !== uid || (directory.mode & 0o7777) !== 0o700 ||
      !bus.isSocket() || bus.uid !== uid || await fs.realpath(runtime) !== runtime) fail('USER_BUS_UNVERIFIED');
  const version = (await command(SYSTEMCTL, VERSION)).stdout.trim();
  if (!/^245[.0-9A-Za-z-]*$/.test(version)) fail('MANAGER_VERSION_REFUSED');
  const help = (await command(SYSTEMD_RUN, ['--help'])).stdout;
  if (!help.includes('--collect')) fail('COLLECT_UNAVAILABLE');
  await fs.access('/usr/bin/cc', constants.X_OK);
  await fs.access(path.resolve(path.dirname(process.execPath), '../include/node/node_api.h'), constants.R_OK);
  const units = (await command(SYSTEMCTL, LIST)).stdout;
  if (units.split(/\s+/).some(unit => NATIVE_UNIT.test(unit))) fail('UNIT_COLLISION');
  const bootId = (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();
  if (!/^[0-9a-f-]{36}$/.test(bootId)) fail('BOOT_UNVERIFIED');
  const binding = { candidate: CANDIDATE, hostname: os.hostname(), uid, bootId, arch: process.arch, node: process.version,
    nodePath: process.execPath, managerVersion: version, sourceSha256: await sourceDigest() };
  return { binding, business: await businessSnapshot(command) };
}

async function privateDirectory(directory) {
  const stat = await fs.lstat(directory);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o7777) !== 0o700 ||
      await fs.realpath(directory) !== directory) fail('PRIVATE_DIRECTORY_REFUSED');
  return stat;
}

async function writeNew(directory, name, value) {
  const handle = await fs.open(path.join(directory, name), 'wx', 0o600);
  try { await handle.writeFile(JSON.stringify(value) + '\n'); await handle.sync(); }
  finally { await handle.close(); }
  const parent = await fs.open(directory, 'r');
  try { await parent.sync(); } finally { await parent.close(); }
}

async function runApproved(approvalFile, { command, probe = preflight, postflight = businessSnapshot,
  build = buildReadyTransport, verifyTransport = verifyReadyTransportArtifacts, createRun = createNativeObservationRun,
  now = Date.now } = {}) {
  if (typeof command !== 'function' || typeof approvalFile !== 'string' || !path.isAbsolute(approvalFile) ||
      path.normalize(approvalFile) !== approvalFile || path.basename(approvalFile) !== 'approval.json') fail('APPROVAL_PATH_REFUSED');
  const root = path.dirname(approvalFile), name = path.basename(root), directory = path.join(root, 'r');
  if (path.dirname(root) !== tempRoot() || !/^\.lb-ns-[A-Za-z0-9]{6}$/.test(name) ||
      Buffer.byteLength(path.join(directory, 'native-product-controller.sock')) > 100) fail('APPROVAL_PATH_REFUSED');
  const stat = await privateDirectory(root);
  if (!same(await fs.readdir(root), ['approval.json'])) fail('APPROVAL_ALREADY_USED_OR_DIR_NOT_FRESH');
  const approval = await readPrivate(root, 'approval.json');
  const approvedUntil = Date.parse(approval?.notAfter);
  if (!approval || Object.keys(approval).sort().join(',') !== 'binding,notAfter,root,version' ||
      approval.version !== 1 || approval.root !== root || !Number.isFinite(approvedUntil) || approvedUntil <= now())
    fail('APPROVAL_INVALID');
  const initial = await probe(command);
  if (initial.binding.candidate !== CANDIDATE || !same(approval.binding, initial.binding) || approvedUntil <= now())
    fail('APPROVAL_BINDING_REFUSED');
  const current = await privateDirectory(root);
  if (current.dev !== stat.dev || current.ino !== stat.ino || !same(await readPrivate(root, 'approval.json'), approval))
    fail('APPROVAL_CHANGED');
  await writeNew(root, 'approval-used.json', { status: 'attempted', binding: initial.binding, usedAt: new Date(now()).toISOString(), ...FLAGS });

  let report, result;
  try {
    const workspaceRoot = path.join(root, 'w'), transportDirectory = path.join(root, 'transport');
    for (const subdirectory of [workspaceRoot, directory, transportDirectory]) await fs.mkdir(subdirectory, { mode: 0o700 });
    await build({ directory: transportDirectory }); await verifyTransport(transportDirectory);
    const confirmed = await probe(command);
    if (!same(initial, confirmed)) fail('PRE_DISPATCH_CHANGED');
    const started = now(), deadline = new Date(Math.min(started + 90000, approvedUntil)).toISOString();
    if (Date.parse(deadline) - started < 3000) fail('APPROVAL_WINDOW_TOO_SHORT');
    await writeNew(directory, 'prototype.json', { version: 2, prototype: { mode: MARKER, deadline },
      workspaces: [{ id: 'native-e2-observation', name: 'Native E2 observation', root: workspaceRoot,
        token: randomBytes(32).toString('hex'), enabled: true, commands: true, write: false, shell: false, desktop: false }] });
    const config = await loadPrototype(path.join(directory, 'prototype.json')), workspace = await fs.stat(workspaceRoot);
    const registry = await openInstanceRegistry({ directory, context: { bootId: confirmed.binding.bootId,
      workerRuntimeInstanceId: randomUUID(), workspace: { id: config.workspace.id, root: workspaceRoot,
        dev: String(workspace.dev), ino: String(workspace.ino) }, deadline,
      authorizationHash: authorizationFingerprint(config.workspace, config.deadline) } });
    report = await createRun({ registry, transportDirectory, command }).run();
    const businessAfter = await postflight(command).catch(() => null);
    const review = reviewNativeObservation(report);
    result = { status: review.verified && same(initial.business, businessAfter) ? 'verified' : 'unverified',
      binding: initial.binding, businessBefore: initial.business, businessAfter, report, review, ...FLAGS };
  } catch (error) { result = { status: 'unverified', binding: initial.binding, code: code(error), report, ...FLAGS }; }
  await writeNew(root, 'report.json', result);
  return { status: result.status, reportPath: path.join(root, 'report.json'), ...FLAGS };
}

async function verifySavedReport(reportPath) {
  if (typeof reportPath !== 'string' || !path.isAbsolute(reportPath) || path.normalize(reportPath) !== reportPath ||
      path.basename(reportPath) !== 'report.json') fail('REPORT_PATH_REFUSED');
  const root = path.dirname(reportPath);
  if (path.dirname(root) !== tempRoot() || !/^\.lb-ns-[A-Za-z0-9]{6}$/.test(path.basename(root))) fail('REPORT_PATH_REFUSED');
  await privateDirectory(root);
  const used = await readPrivate(root, 'approval-used.json'), result = await readPrivate(root, 'report.json', { limit: 128 * 1024 });
  const review = reviewNativeObservation(result?.report);
  const matchesReport = used?.status === 'attempted' && result?.binding?.candidate === CANDIDATE &&
    same(used.binding, result.binding) && result.status === 'verified' && result.admitted === false &&
    result.deploymentReady === false && !!result.businessBefore && same(result.businessBefore, result.businessAfter) &&
    review.verified && same(review, result.review);
  let rawReceiptsMatch = false;
  if (matchesReport) {
    try {
      const registry = path.join(root, 'r');
      await privateDirectory(registry);
      const [claim, recorded, closed] = await Promise.all(['terminal-claim-v1.json', 'terminal-result-v1.json',
        'terminal-closed-v1.json'].map(file => readPrivate(registry, file)));
      const leaseAbsent = await fs.lstat(path.join(registry, 'lease.json')).then(() => false, error => {
        if (error.code === 'ENOENT') return true;
        throw error;
      });
      rawReceiptsMatch = result.report.directory === registry && leaseAbsent &&
        same(result.report.receipts, { claim, result: recorded, closed, lease: null });
    } catch { /* Missing, dropped or unverifiable original receipts remain unverified. */ }
  }
  return { status: rawReceiptsMatch ? 'verified' : 'unverified', review, rawReceiptsMatch, executionAuthorized: false, ...FLAGS };
}

async function main(args) {
  if (same(args, ['--preflight'])) return { ...await preflight(userManager()), executionAuthorized: false, ...FLAGS };
  if (args.length === 2 && args[0] === '--run') return runApproved(args[1], { command: userManager() });
  if (args.length === 2 && args[0] === '--verify') return verifySavedReport(args[1]);
  fail('OPTIONS_REFUSED');
}
if (require.main === module) main(process.argv.slice(2)).then(result => {
  console.log(JSON.stringify(result, null, 2));
  if (result.status === 'unverified') process.exitCode = 1;
}).catch(error => { console.error(code(error)); process.exitCode = 2; });

module.exports = { preflight, runApproved, sourceDigest, userManager, verifySavedReport };
