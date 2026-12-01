'use strict';
// P1-E2-OBS-01 candidate. Importable with an explicit manager adapter only.
const path = require('node:path');
const fs = require('node:fs/promises');
const { isDeepStrictEqual: same } = require('node:util');
const { tempRoot } = require('./lb-temp-root.cjs');
const { PROPERTIES } = require('./worker-deployment-check.cjs');
const { isInstanceRegistry } = require('../src/worker-instances.cjs');
const { sampleClock } = require('../src/worker-activation.cjs');
const { nativeWorkerCommandArgs } = require('../src/worker-submission.cjs');
const { nativeControlCommandArgs } = require('../src/worker-native-control.cjs');
const { createNativeProduct } = require('../src/worker-native-product.cjs');
const { createSystemdInstanceDriver, createNativeExitObserver } = require('../src/worker-systemd.cjs');
const { NATIVE_ACCEPTANCE_WINDOW_MS } = require('../src/worker-native-product-scope.cjs');

const ROLES = ['worker', 'controller', 'guard'];
const SHOW = new Set([...PROPERTIES, 'Transient', 'SendSIGKILL', 'UMask', 'Type', 'NotifyAccess', 'TimeoutStartUSec',
  'SubState', 'InactiveExitTimestampMonotonic', 'ActiveEnterTimestampMonotonic']);
const PREFIX = 'WORKER_NATIVE_OBSERVATION_';
const error = suffix => Object.assign(new Error(PREFIX + suffix), { code: PREFIX + suffix });
const fail = suffix => { throw error(suffix); };
const copy = value => structuredClone(value);
const isSample = value => Number.isSafeInteger(value?.wallMs) && typeof value.monotonicUs === 'string' && /^\d{1,20}$/.test(value.monotonicUs);
const delta = (a, b) => [b.wallMs - a.wallMs, Number(BigInt(b.monotonicUs) - BigInt(a.monotonicUs)) / 1000];

function createNativeObservationRun({ registry, transportDirectory, command, readText, readdir, clock = sampleClock } = {}) {
  if (!isInstanceRegistry(registry) || typeof command !== 'function' || typeof clock !== 'function') fail('OPTIONS_INVALID');
  const root = path.dirname(registry.directory);
  if (path.dirname(root) !== tempRoot() || !/^\.lb-ns-[A-Za-z0-9]{6}$/.test(path.basename(root)) ||
      registry.directory !== path.join(root, 'r') || registry.context.workspace.root !== path.join(root, 'w') ||
      transportDirectory !== path.join(root, 'transport')) fail('SCOPE_REFUSED');
  let used = false;
  return Object.freeze({ async run() {
    if (used) fail('ALREADY_USED');
    used = true;
    const directory = await fs.lstat(root);
    if (!directory.isDirectory() || directory.uid !== process.getuid() || (directory.mode & 0o7777) !== 0o700 ||
        await fs.realpath(root) !== root) fail('SCOPE_REFUSED');
    const initial = await registry.inspect();
    if (initial.entries.length || initial.execution || await registry.read('lease.json') ||
        await registry.read('launch-owner.json') || await registry.read('launch-status.json')) fail('STATE_NOT_FRESH');

    const started = clock(), T = Date.parse(registry.context.deadline), cutoff = new AbortController();
    if (!isSample(started)) fail('CLOCK_CHANGED');
    const limit = Math.min(T - started.wallMs, NATIVE_ACCEPTANCE_WINDOW_MS);
    if (limit <= 0) fail('DEADLINE');
    const submitted = new Map(), stopped = new Set(), actions = [], observations = [];
    let stopLane, last = started, remaining = limit, frozen = null, terminal = null, receipts = null;
    function freeze(reason) {
      frozen ||= error(reason);
      cutoff.abort(frozen);
      return frozen;
    }
    function within() {
      if (frozen) throw frozen;
      const now = clock();
      if (!isSample(now) || delta(last, now).some(value => value < 0)) throw freeze('CLOCK_CHANGED');
      last = now;
      remaining = limit - Math.max(...delta(started, now));
      if (remaining < 1) throw freeze('DEADLINE');
      return now;
    }
    async function manager(lane, exe, args, options) {
      within();
      if (options?.signal?.aborted) fail('REQUEST_ABORTED');
      const ledger = await registry.inspect();
      let action;
      if (lane === 'submit' && exe === '/usr/bin/systemd-run') {
        const role = ROLES[submitted.size], entry = ledger.entries.find(row => row.role === role);
        if (!entry || entry.state !== 'reserved') fail('SUBMISSION_REFUSED');
        const request = await registry.read('native-' + role + '-request.json');
        if (request?.generationId !== entry.generationId || request.unit !== entry.unit) fail('SUBMISSION_REFUSED');
        const expected = role === 'worker' ? nativeWorkerCommandArgs(request, registry.directory) :
          nativeControlCommandArgs(request, registry.directory, true);
        if (!same(args, expected)) fail('SUBMISSION_REFUSED');
        action = { kind: 'submit', role, unit: entry.unit, generationId: entry.generationId,
          request: role === 'worker' ? { unit: request.unit, runtimeMaxUs: request.runtimeMaxUs } :
            { role, unit: request.unit, runtimeUs: request.runtimeUs, startupUs: request.startupUs } };
      } else {
        const unit = args.at(1) === 'show' ? args[2] : args[3];
        const entry = submitted.get(unit);
        const row = ledger.entries.find(value => value.unit === unit);
        if (exe !== '/usr/bin/systemctl' || !entry || row?.generationId !== entry.generationId) fail('COMMAND_REFUSED');
        if (lane === 'query' || lane === 'e2' && args[1] === 'show') {
          const fields = args.slice(3);
          if (args[0] !== '--user' || args[1] !== 'show' || !fields.length || fields.length % 2 ||
              !fields.every((field, i) => i % 2 ? SHOW.has(field) : field === '-p')) fail('QUERY_REFUSED');
        } else {
          if (!['startup-abort', 'e2'].includes(lane) || !same(args, ['--user', '--no-block', 'stop', unit]) ||
              stopped.has(unit) || stopLane && stopLane !== lane) fail('STOP_REFUSED');
          const offer = await registry.read('terminal-offer-v1.json'), claimed = await registry.read('terminal-claim-v1.json');
          const lease = await registry.read('lease.json');
          const controllerRetired = ledger.entries.some(value => value.role === 'controller' && value.state === 'retired' &&
            submitted.get(value.unit)?.generationId === value.generationId);
          if (lane === 'startup-abort') {
            if (offer || claimed || lease || await registry.read('native-startup-result.json')) fail('STOP_REFUSED');
          } else if (!offer || claimed?.executionId !== offer.executionId || lease?.executionId !== offer.executionId ||
              lease.kind !== 'terminal-execution' || lease.leaseId !== ledger.execution?.leaseId ||
              row.state !== 'bound' || entry.role === 'guard' || entry.role === 'worker' && !controllerRetired) fail('STOP_REFUSED');
          action = { kind: lane, role: entry.role, unit, generationId: entry.generationId,
            ...(lane === 'e2' && { executionId: offer.executionId, controllerRetired }) };
        }
      }
      const at = within();
      if (options?.signal?.aborted) fail('REQUEST_ABORTED');
      if (action) {
        if (action.kind === 'submit') {
          if (submitted.has(action.unit) || ROLES[submitted.size] !== action.role) fail('SUBMISSION_REFUSED');
          submitted.set(action.unit, action);
        } else {
          if (stopped.has(action.unit) || stopLane && stopLane !== action.kind) fail('STOP_REFUSED');
          stopped.add(action.unit); stopLane = action.kind;
        }
        actions.push({ ...action, at, exe, argv: [...args] });
      }
      const signal = options?.signal ? AbortSignal.any([options.signal, cutoff.signal]) : cutoff.signal;
      return command(exe, args, { ...options, timeout: Math.min(options?.timeout || 1000, Math.floor(remaining)), signal });
    }
    const query = (...args) => manager('query', ...args);
    const driver = createSystemdInstanceDriver({ registry, nativeProduct: true, stagedGuardPolicy: true, allowStop: false,
      startupAbortAdapter: true, readText, readdir, command: (...args) => manager('e2', ...args),
      startupAbortCommand: (...args) => manager('startup-abort', ...args), startupAbortQuery: query });
    const cutoffPromise = new Promise((_, reject) => {
      cutoff.signal.addEventListener('abort', () => reject(cutoff.signal.reason), { once: true });
    });
    const timer = setTimeout(() => freeze('DEADLINE'), limit);
    let code = null;
    try {
      await Promise.race([cutoffPromise, (async () => {
        const session = await createNativeProduct({ registry, driver, transportDirectory,
          command: (...args) => manager('submit', ...args), clock: within, abortClock: within,
          registrationPublicationCoordination: true }).start();
        within();
        // A failed pin blocks the run. There is no emergency command lane.
        const observer = await createNativeExitObserver({ registry, command: query, readText, readdir });
        within();
        terminal = await session.stop('stop');
        within();
        const [claim, result, closed, lease] = await Promise.all(['terminal-claim-v1.json', 'terminal-result-v1.json',
          'terminal-closed-v1.json', 'lease.json'].map(file => registry.read(file)));
        receipts = { claim, result, closed, lease };
        for (const role of ROLES) { within(); observations.push(await observer.observe(role, { signal: cutoff.signal })); }
        within();
      })()]);
    } catch (cause) {
      code = frozen?.code || (/^WORKER_[A-Z0-9_]+$/.test(cause?.code || cause?.message) ?
        cause.code || cause.message : PREFIX + 'UNVERIFIED');
    } finally {
      clearTimeout(timer);
      // Seal the adapter even if a previously started promise has not settled.
      if (!frozen) { frozen = error('SEALED'); cutoff.abort(frozen); }
    }
    return copy({ candidate: 'P1-E2-OBS-01', started, finished: last, deadline: registry.context.deadline,
      directory: registry.directory, limitMs: limit, code, actions, terminal, receipts, observations,
      admitted: false, deploymentReady: false });
  } });
}

// Read the report as evidence, not as authority. A reported terminal success
// must agree with the recorded action order and all three independent samples.
function reviewNativeObservation(report) {
  const submitted = new Map(), stops = new Set(), rejected = [];
  let last = report?.started, lane = null;
  const validTime = isSample(last) && isSample(report?.finished) && report.limitMs > 0 &&
    report.limitMs === Math.min(Date.parse(report.deadline) - last.wallMs, NATIVE_ACCEPTANCE_WINDOW_MS);
  const within = (a, b) => delta(a, b).every(ms => ms >= 0 && ms < report.limitMs);
  if (!validTime || !within(last, report.finished)) rejected.push('window');
  if (report?.candidate !== 'P1-E2-OBS-01' || report.admitted !== false || report.deploymentReady !== false ||
      !Array.isArray(report.actions) || !Array.isArray(report.observations)) return { verified: false, rejected: ['shape'] };
  for (const action of report.actions) {
    const { role, unit, generationId, argv, at, kind, exe, executionId, controllerRetired, request } = action || {};
    if (!validTime || !isSample(at) || !within(last, at) || !within(report.started, at) || !within(at, report.finished)) {
      rejected.push('action-time'); continue;
    }
    last = at;
    if (!ROLES.includes(role) || !/^[0-9a-f-]{36}$/.test(generationId || '') ||
        unit !== `localbridge-${role}-v2-${generationId.replaceAll('-', '')}.service` || !Array.isArray(argv)) {
      rejected.push('action-identity'); continue;
    }
    if (kind === 'submit') {
      const validDuration = value => Number.isSafeInteger(value) && value > 0;
      const requestValid = request?.unit === unit && (role === 'worker' ? validDuration(request.runtimeMaxUs) :
        request.role === role && validDuration(request.runtimeUs) && validDuration(request.startupUs));
      if (role !== ROLES[submitted.size] || stops.size || exe !== '/usr/bin/systemd-run' ||
          !requestValid || typeof report.directory !== 'string' || !path.isAbsolute(report.directory) ||
          !same(argv, role === 'worker' ? nativeWorkerCommandArgs(request, report.directory) :
            nativeControlCommandArgs(request, report.directory, true))) rejected.push('submission');
      else submitted.set(role, action);
    } else {
      if (!['startup-abort', 'e2'].includes(kind) || lane && lane !== kind || stops.has(role) ||
          submitted.get(role)?.generationId !== generationId || exe !== '/usr/bin/systemctl' ||
          !same(argv, ['--user', '--no-block', 'stop', unit]) ||
          kind === 'e2' && (role === 'guard' || submitted.size !== ROLES.length || !executionId ||
            role === 'worker' && controllerRetired !== true || role === 'controller' && stops.has('worker') ||
            executionId !== report.terminal?.terminal?.executionId))
        rejected.push('stop');
      else { stops.add(role); lane = kind; }
    }
  }
  const terminal = report.terminal?.terminal;
  if (report.code !== null || report.terminal?.phase !== 'closed' || terminal?.status !== 'stopped' ||
      terminal.readyObserved !== true || terminal.verified !== true || terminal.released !== true ||
      terminal.admitted !== false || terminal.deploymentReady !== false ||
      !['worker', 'controller', 'guard'].every(role => terminal[role + 'ExitVerified'] === true) || lane === 'startup-abort')
    rejected.push('terminal');
  const { claim, result, closed, lease } = report.receipts || {};
  if (!terminal || !claim || !result || !closed || lease !== null || !same(closed, terminal) ||
      ![claim, result].every(row => ['executionId', 'eventId', 'requestHash'].every(key => row[key] === terminal[key])))
    rejected.push('receipts');
  if (submitted.size !== ROLES.length || report.observations.length !== ROLES.length ||
      !ROLES.every(role => {
        const row = report.observations.find(sample => sample?.role === role), submit = submitted.get(role);
        if (!row || !submit || !validTime || !isSample(row.started) || !isSample(row.finished)) return false;
        const { before, after, original } = row;
        if (!before || !after || !original || !same(before, after) || original.unit !== submit.unit ||
            row.generationId !== submit.generationId || !within(last, row.started) ||
            !within(row.started, row.finished) || !within(report.started, row.finished) || !within(row.finished, report.finished) ||
            row.outcome !== 'exited' || row.exitVerified !== true || row.processBefore !== 'exited' ||
            row.processAfter !== 'exited' || !['empty', 'absent'].includes(row.groupState) || row.populated === 1 ||
            before.MainPID !== '0') return false;
        if (before.LoadState === 'not-found') return !before.InvocationID && !before.ControlGroup;
        return before.LoadState === 'loaded' && ['inactive', 'failed'].includes(before.ActiveState) &&
          ((!before.InvocationID && !before.ControlGroup) || before.InvocationID === original.invocationId &&
            (!before.ControlGroup || before.ControlGroup === original.controlGroup));
      })) rejected.push('observation');
  return { verified: rejected.length === 0, rejected: [...new Set(rejected)] };
}

module.exports = { createNativeObservationRun, reviewNativeObservation };
