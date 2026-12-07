'use strict';
// Fixed local controller/guard staging only. No MCP listener, admission, notify or manager actions.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { createControlRefusalReporter } = require('./worker-control-diagnostics.cjs');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry } = require('./worker-instances.cjs');
const { publishNativeEntered, nativeLaunchScope, nativeLaunchBudget, openNativeWorkerState, UNPARSED_BINDING_LEASE } = require('./worker-submission.cjs');
const { processIdentity } = require('./worker-prototype.cjs');
const { sampleClock } = require('./worker-activation.cjs');
const { stagedUnitProperties } = require('./worker-systemd-policy.cjs');
const { createRegistrationGate } = require('./worker-registration-gate.cjs');
const { REGISTRATION_POLICY, IR1_REGISTRATION_POLICY, LIR1_REGISTRATION_POLICY, RELEASE_COORDINATION, PUBLICATION_COORDINATION, policyMode, registrationMode } = require('./worker-registration-policy.cjs');
const { createRegistrationTiming } = require('./worker-registration-timing.cjs');
const { claimWindowMs, execStartUs, confirmSubmission } = require('./worker-startup-budget.cjs');
const BINDING_POLICY = 'pinned-readonly-v1';
const ENTRY = __filename, ROLES = ['controller', 'guard'];
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail = suffix => { const code = 'WORKER_CONTROL_' + suffix; throw Object.assign(new Error(code), { code }); };
const name = (role, kind) => 'native-' + role + '-' + kind + '.json';
const cleanPath = p => typeof p === 'string' && path.isAbsolute(p) && path.normalize(p) === p && !/[\x00-\x1f\x7f%$]/.test(p);
async function once(registry, file, value, beforeWrite) {
  await registry.check(); beforeWrite?.(); let h;
  try { h = await fs.open(path.join(registry.directory, file), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    await h.writeFile(JSON.stringify(value)); await h.sync(); } finally { await h?.close(); }
  const dir = await fs.open(registry.directory, constants.O_RDONLY | constants.O_DIRECTORY);
  try { await dir.sync(); } finally { await dir.close(); }
}
function nativeControlCommandArgs(spec, directory, product) {
  const { role } = spec, guard = role === 'guard';
  const props = ['Type=' + (guard ? 'notify' : 'exec'), 'NotifyAccess=' + (guard ? 'main' : 'none'),
    'KillMode=control-group', 'SendSIGKILL=yes', 'Restart=no', 'UMask=0077', 'NoNewPrivileges=yes',
    'TimeoutStartSec=' + spec.startupUs + 'us', 'TimeoutStopSec=' + (guard ? '5s' : '15s'),
    'RuntimeMaxSec=' + spec.runtimeUs + 'us', 'WorkingDirectory=' + directory, 'Environment=PATH=/usr/bin:/bin',
    'UnsetEnvironment=NODE_OPTIONS NODE_PATH LD_PRELOAD LD_LIBRARY_PATH BASH_ENV ENV'];
  return ['--user', '--collect', '--no-ask-password', '--no-block', '--unit=' + spec.unit,
    ...props.map(p => '--property=' + p), '--', process.execPath,
    product ? path.join(__dirname, 'worker-native-role.cjs') : ENTRY, role, directory];
}
function createNativeControlSubmitter({ registry, role, command, clock = sampleClock, bindingPolicy = null, registrationPolicy = null, registrationReleaseCoordination = false, registrationPublicationCoordination = false, nativeProductPermit } = {}) {
  if (process.platform !== 'linux' || process.getuid() === 0 || !isInstanceRegistry(registry) || !ROLES.includes(role) || typeof command !== 'function' || typeof clock !== 'function' || ![null, BINDING_POLICY].includes(bindingPolicy)) fail('OPTIONS_INVALID');
  if (typeof registrationReleaseCoordination !== 'boolean' || registrationReleaseCoordination && registrationPolicy !== LIR1_REGISTRATION_POLICY) fail('OPTIONS_INVALID');
  if (typeof registrationPublicationCoordination !== 'boolean' || registrationPublicationCoordination && (!registrationReleaseCoordination || registrationPolicy !== LIR1_REGISTRATION_POLICY)) fail('OPTIONS_INVALID');
  if (registrationPolicy !== null && (!policyMode(registrationPolicy) || bindingPolicy !== BINDING_POLICY)) fail('OPTIONS_INVALID');
  if (![registry.directory, process.execPath, ENTRY].every(cleanPath)) fail('PATH_INVALID');
  let used = false;
  return Object.freeze({ deploymentReady: false,
    async submit(plan, { signal, phaseCutoff, acknowledge } = {}) {
      if (used) fail('ALREADY_USED'); used = true;
      if (signal !== undefined && !(signal instanceof AbortSignal)) fail('SIGNAL_INVALID');
      if (signal?.aborted) fail('ABORTED');
      const scope = nativeProductPermit ? require('./worker-native-product-scope.cjs') : null;
      const product = scope ? await scope.verifyNativeProductPermit(registry, nativeProductPermit) : null;
      const policy = product ? scope.nativeProductPolicy(product) : null;
      const original = await nativeLaunchScope(registry, { role, self: true }), now = clock();
      const budget = nativeLaunchBudget(original.owner.clockAnchor, registry.context, now);
      const expected = stagedUnitProperties({ role, remainingMs: budget.remainingMs });
      if (!plan || Object.keys(plan).sort().join(',') !== 'admissionClosed,context,generationId,launchId,properties,role,unit' ||
          plan.role !== role || plan.admissionClosed !== true || !same(plan.context, registry.context) || plan.unit !== original.entry.unit ||
          plan.generationId !== original.entry.generationId || plan.launchId !== original.owner.launchId || !plan.properties ||
          Object.keys(plan.properties).sort().join(',') !== Object.keys(expected).sort().join(',') ||
          Object.entries(expected).some(([k, v]) => !['RuntimeMaxUSec', 'TimeoutStartUSec'].includes(k) && plan.properties[k] !== v) ||
          !Number.isSafeInteger(plan.properties.RuntimeMaxUSec) || plan.properties.RuntimeMaxUSec <= 0 || plan.properties.RuntimeMaxUSec > 1800000000 ||
          role === 'guard' && (plan.properties.RuntimeMaxUSec !== 60000000 || !Number.isSafeInteger(plan.properties.TimeoutStartUSec) ||
            plan.properties.TimeoutStartUSec <= 0 || plan.properties.TimeoutStartUSec > 1805000000)) fail('PLAN_INVALID');
      const claimMs = claimWindowMs(budget.remainingMs), claimUs = BigInt(claimMs) * 1000n;
      const startupUs = (Math.floor(budget.remainingMs) - claimMs - 5) * 1000;
      if (startupUs <= 0 || phaseCutoff !== undefined && budget.mono + claimUs > phaseCutoff) fail('START_BUDGET_EXHAUSTED');
      const runtimeUs = role === 'guard' ? 60000000 : product ? startupUs + policy.cleanupMs * 1000 : Math.min(startupUs, plan.properties.RuntimeMaxUSec);
      const spec = { version: registrationPolicy ? policyMode(registrationPolicy).requestVersion : bindingPolicy ? 2 : 1, ...(bindingPolicy ? { bindingPolicy } : {}), ...(registrationPolicy ? { registrationPolicy } : {}), ...(registrationReleaseCoordination ? { releaseCoordination: RELEASE_COORDINATION } : {}), ...(registrationPublicationCoordination ? { publicationCoordination: PUBLICATION_COORDINATION } : {}), role, launchId: original.owner.launchId, generationId: original.entry.generationId, unit: original.entry.unit,
        context: registry.context, owner: original.owner, dispatch: now, runtimeUs,
        startupUs: role === 'guard' ? product ? startupUs + policy.guardStartupSlackMs * 1000 : Math.min(startupUs, plan.properties.TimeoutStartUSec) : execStartUs(claimMs) };
      await once(registry, name(role, 'request'), spec);
      try {
        const current = await nativeLaunchScope(registry, { role, self: true }), fresh = clock();
        const left = nativeLaunchBudget(original.owner.clockAnchor, registry.context, fresh);
        if (!same(current, original) || !same(await registry.read(name(role, 'request')), spec) || await registry.read(name(role, 'entered')) ||
            fresh.wallMs < now.wallMs || left.mono < budget.mono || left.mono >= budget.mono + claimUs ||
            budget.mono + claimUs + BigInt(role === 'guard' ? spec.startupUs : runtimeUs) > left.cutoff + (product ? BigInt(role === 'guard' ? policy.guardStartupSlackMs * 1000 : policy.cleanupMs * 1000) : 0n) || signal?.aborted) fail('DISPATCH_CHANGED');
        const args = nativeControlCommandArgs(spec, registry.directory, !!product);
        const { result, check } = await confirmSubmission({ command, args, signal, clock,
          dispatch: { mono: budget.mono, wallMs: now.wallMs }, fresh: left.mono, cutoff: left.cutoff, phaseCutoff, claimMs });
        if (!result || typeof result.stdout !== 'string' || typeof result.stderr !== 'string' || result.exitCode !== undefined && result.exitCode !== 0 ||
            result.code !== undefined && result.code !== 0 || result.signal || Buffer.byteLength(result.stdout) + Buffer.byteLength(result.stderr) > 4096)
          fail('SUBMISSION_UNVERIFIED');
        const requestHash = hash(spec);
        acknowledge?.(requestHash);
        if (!same(await nativeLaunchScope(registry, { role, self: true }), original)) fail('DISPATCH_CHANGED');
        const resultRecord = { version: 1, status: 'queued', requestHash, identityVerified: false, readinessVerified: false, deploymentReady: false };
        await once(registry, name(role, 'outcome'), resultRecord, () => {
          nativeLaunchBudget(original.owner.clockAnchor, registry.context, clock()); check();
        }); return Object.freeze(resultRecord);
      } catch {
        const result = { version: 1, status: 'unverified', actionMayHaveCompleted: true, requestHash: hash(spec), identityVerified: false, readinessVerified: false, deploymentReady: false };
        await once(registry, name(role, 'outcome'), result).catch(() => {}); return Object.freeze(result);
      }
    }
  });
}
function validateControlRequest(spec, initial, registry, role, product = null) {
  if (!spec || Object.keys(spec).sort().join(',') !== (spec.version >= 2 ? 'bindingPolicy,' : '') + 'context,dispatch,generationId,launchId,owner,' + (Object.hasOwn(spec, 'publicationCoordination') ? 'publicationCoordination,' : '') + ([3, 4, 5].includes(spec.version) ? 'registrationPolicy,' : '') + (Object.hasOwn(spec, 'releaseCoordination') ? 'releaseCoordination,' : '') + 'role,runtimeUs,startupUs,unit,version' ||
      Object.hasOwn(spec, 'releaseCoordination') && (!registrationMode(spec) || spec.releaseCoordination !== RELEASE_COORDINATION) ||
      Object.hasOwn(spec, 'publicationCoordination') && (!registrationMode(spec) || spec.releaseCoordination !== RELEASE_COORDINATION || spec.publicationCoordination !== PUBLICATION_COORDINATION) ||
      ![1, 2, 3, 4, 5].includes(spec.version) || [3, 4, 5].includes(spec.version) && !registrationMode(spec) || spec.version >= 2 && spec.bindingPolicy !== BINDING_POLICY || spec.role !== role || !same(spec.owner, initial.owner) || !same(spec.context, registry.context) ||
      spec.launchId !== initial.owner.launchId || spec.generationId !== initial.entry.generationId || spec.unit !== initial.entry.unit) fail('ENTRY_INVALID');
  const policy = product ? require('./worker-native-product-scope.cjs').nativeProductPolicy(product) : null;
  const grant = nativeLaunchBudget(initial.owner.clockAnchor, registry.context, spec.dispatch);
  const limit = (Math.floor(grant.remainingMs) - claimWindowMs(grant.remainingMs) - 5) * 1000;
  if (!Number.isSafeInteger(spec.runtimeUs) || spec.runtimeUs <= 0 || !Number.isSafeInteger(spec.startupUs) || spec.startupUs <= 0 ||
      (role === 'guard' ? spec.runtimeUs !== 60000000 || spec.startupUs > limit + (policy ? policy.guardStartupSlackMs * 1000 : 0) : spec.runtimeUs > limit + (policy ? policy.cleanupMs * 1000 : 0) || spec.startupUs !== execStartUs(claimWindowMs(grant.remainingMs)))) fail('ENTRY_INVALID');
  return grant;
}
async function startNativeControl(role, directory, { nativeProduct = false } = {}) {
  if (process.platform !== 'linux' || process.getuid() === 0 || !ROLES.includes(role)) fail('ROLE_INVALID');
  const reporter = createControlRefusalReporter(role);
  const registry = await openNativeWorkerState(directory), initial = await nativeLaunchScope(registry, { role });
  const spec = await registry.read(name(role, 'request')), identity = await processIdentity();
  const product = nativeProduct ? await require('./worker-native-product-scope.cjs').readNativeProduct(registry) : null;
  const grant = validateControlRequest(spec, initial, registry, role, product);
  if (identity.pid === initial.owner.owner.pid) fail('ENTRY_INVALID');
  // The original controller running grant remains independent of the claim window.
  const claimMs = claimWindowMs(grant.remainingMs), claimUs = BigInt(claimMs) * 1000n;
  const controllerUntil = grant.mono + (BigInt(spec.runtimeUs) < claimUs ? 1500000n : claimUs) + BigInt(spec.runtimeUs);
  const controllerUntilWall = spec.dispatch.wallMs + Number(controllerUntil - grant.mono) / 1000;
  const own = { pid: identity.pid, bootId: identity.bootId, startTime: identity.startTime };
  let pinned = null, barrier = null, barrierUsed = false, registration, prepareTiming;
  function checkClock(starting) {
    const now = sampleClock(), b = nativeLaunchBudget(initial.owner.clockAnchor, registry.context, now);
    if (now.wallMs < spec.dispatch.wallMs || b.mono < grant.mono ||
        starting && (b.mono >= grant.mono + claimUs || now.wallMs >= spec.dispatch.wallMs + claimMs) ||
        role === 'controller' && (b.mono >= controllerUntil || now.wallMs >= controllerUntilWall)) fail('ENTRY_CHANGED');
  }
  async function check(starting = false, claiming = starting) {
    if (!starting && registration?.active) return registration.check();
    const enabled = spec.version >= 2 && !starting;
    const current = await nativeLaunchScope(registry, { role, allowBound: enabled });
    if (enabled) {
      if (!same({ ...current, entry: initial.entry }, initial) ||
          !same({ ...current.entry, state: initial.entry.state, observed: initial.entry.observed }, initial.entry)) fail('ENTRY_CHANGED');
      if (current.entry.state === 'bound') {
        const observed = current.entry.observed;
        if (!same(observed.processIdentity, own) || pinned && !same(pinned, observed)) fail('BINDING_CHANGED');
        if (!pinned) pinned = structuredClone(observed);
      } else if (pinned) fail('BINDING_CHANGED');
    }
    if ((!enabled && !same(current, initial)) || !same(await registry.read(name(role, 'request')), spec)) fail('ENTRY_CHANGED');
    const outcome = await registry.read(name(role, 'outcome'));
    if (outcome && (outcome.status !== 'queued' || outcome.requestHash !== hash(spec))) fail('SUBMISSION_UNVERIFIED');
    checkClock(claiming);
    return current.entry;
  }
  if (registrationMode(spec)) registration = createRegistrationGate({ registry, role, initial, spec, own,
    validateBudget() {
      const now = sampleClock(), b = nativeLaunchBudget(initial.owner.clockAnchor, registry.context, now);
      const span = role === 'guard' ? spec.startupUs : spec.runtimeUs;
      if (now.wallMs < spec.dispatch.wallMs || b.mono < grant.mono || now.wallMs >= spec.dispatch.wallMs + span / 1000 ||
          b.mono >= grant.mono + BigInt(span)) fail('ENTRY_CHANGED');
    }, stop: () => stop(), onRefusal: error => reporter.report('timer', registration?.diagnosticPhase, error),
    onPrepareTiming: event => prepareTiming?.mark(event) });
  await check(true);
  await publishNativeEntered(registry, role, { version: 1, requestHash: hash(spec), processIdentity: own }, () => checkClock(true));
  const socketPath = path.join(directory, role + '-control.sock');
  if (Buffer.byteLength(socketPath) > 100) fail('SOCKET_PATH_LIMIT');
  try { await fs.lstat(socketPath); fail('SOCKET_EXISTS'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  let closing = false, timer, barrierTimer, stopped, socketIdentity, checking = false;
  function barrierClock() {
    const now = sampleClock(), current = nativeLaunchBudget(initial.owner.clockAnchor, registry.context, now);
    if (!barrier || now.wallMs >= barrier.untilWall || current.mono >= barrier.untilMono) fail('BARRIER_EXPIRED');
  }
  async function pausedCheck() {
    if (!barrier || barrier.phase !== 'paused') fail('BARRIER_INVALID');
    barrierClock();
    const view = await nativeLaunchScope(registry, { role, allowBound: true, denialOnlyMutationView: true });
    const { deniedLeaseSnapshot: lease, ...current } = view;
    if (!same({ ...current, entry: initial.entry }, initial) || !same(await registry.read(name(role, 'request')), spec) ||
        !same({ ...current.entry, state: initial.entry.state, observed: initial.entry.observed }, initial.entry)) fail('BARRIER_CHANGED');
    if (lease && lease !== UNPARSED_BINDING_LEASE && (lease.version !== 2 || lease.kind !== 'mutation' ||
        !['pid', 'bootId', 'startTime'].every(k => lease.owner?.[k] === initial.owner.owner[k]))) fail('BARRIER_LEASE_INVALID');
    if (current.entry.state === 'bound' && !same(current.entry.observed, barrier.expected) ||
        current.entry.state !== 'bound' && current.entry.state !== 'reserved') fail('BARRIER_CHANGED');
    const outcome = await registry.read(name(role, 'outcome'));
    if (!outcome || outcome.status !== 'queued' || outcome.requestHash !== hash(spec)) fail('BARRIER_CHANGED');
    barrierClock(); return { ...current, bindingLeasePresent: lease !== null };
  }
  async function body(req) {
    const chunks = []; let size = 0, timer;
    try {
      return await Promise.race([(async () => {
        for await (const chunk of req) { size += chunk.length; if (size > 2048) fail('BARRIER_INPUT_INVALID'); chunks.push(chunk); }
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
      })(), new Promise((_, reject) => { timer = setTimeout(() => { req.destroy(); reject(new Error('TIMEOUT')); }, 1000); })]);
    } finally { clearTimeout(timer); }
  }
  function validExpected(e) {
    const prefix = `/user.slice/user-${process.getuid()}.slice/user@${process.getuid()}.service/`;
    return e && Object.keys(e).sort().join(',') === 'controlGroup,invocationId,killMode,managerHierarchy,processIdentity,unit' &&
      e.unit === initial.entry.unit && same(e.processIdentity, own) && /^[a-f0-9]{32}$/.test(e.invocationId) &&
      e.killMode === 'control-group' && ['systemd-v1', 'unified-v2'].includes(e.managerHierarchy) &&
      typeof e.controlGroup === 'string' && e.controlGroup.startsWith(prefix) && path.posix.normalize(e.controlGroup) === e.controlGroup &&
      e.controlGroup.endsWith('/' + e.unit) && !/[\x00-\x1f\x7f]/.test(e.controlGroup);
  }
  const server = http.createServer(async (req, res) => {
    let isBarrier = false, requestStage = 'info-request', timedPrepare = false;
    try {
      if (closing || req.headers.origin || req.headers['transfer-encoding']) return res.writeHead(404).end();
      const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
      if (!token || !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(initial.workspace.token))) return res.writeHead(404).end();
      const isRegistration = !!registrationMode(spec) && req.method === 'POST' && ['/prepare-registration', '/finish-registration', ...(spec.releaseCoordination === RELEASE_COORDINATION ? ['/prepare-registration-release', '/finish-registration-release'] : []), ...(spec.publicationCoordination === PUBLICATION_COORDINATION ? ['/prepare-registration-publication', '/finish-registration-publication'] : [])].includes(req.url);
      isBarrier = isRegistration || spec.version >= 2 && req.method === 'POST' && ['/prepare-binding', '/finish-binding'].includes(req.url);
      if (isBarrier) {
        requestStage = isRegistration ? 'registration-request' : 'binding-request';
        if (isRegistration && req.url === '/prepare-registration' && !prepareTiming) {
          timedPrepare = true; prepareTiming = createRegistrationTiming(role); prepareTiming.mark('body-start');
        }
        const input = await body(req);
        if (isRegistration) {
          if (timedPrepare) prepareTiming.mark('body-end');
          if (barrier?.phase !== 'finished') fail('BARRIER_INVALID');
          const value = await registration.handle(req.url.slice(1), input, () => check());
          if (timedPrepare) {
            prepareTiming.mark('ack-start'); res.once('finish', () => prepareTiming.finish('response-finished'));
          }
          return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
        }
        if (req.url === '/prepare-binding') {
          if (barrierUsed) fail('BARRIER_ALREADY_USED'); barrierUsed = true;
          if (!input || Object.keys(input).sort().join(',') !== 'expected,generationId,requestHash' ||
              input.requestHash !== hash(spec) || input.generationId !== initial.entry.generationId || !validExpected(input.expected)) fail('BARRIER_INPUT_INVALID');
          const entry = await check();
          if (entry.state !== 'reserved' || pinned) fail('BARRIER_INVALID');
          const now = sampleClock(), left = nativeLaunchBudget(initial.owner.clockAnchor, registry.context, now);
          barrier = { phase: 'paused', nonce: crypto.randomUUID(), expected: structuredClone(input.expected),
            untilWall: Math.min(now.wallMs + 1500, Date.parse(registry.context.deadline)),
            untilMono: left.mono + 1500000n < left.cutoff ? left.mono + 1500000n : left.cutoff };
          if (role === 'controller') {
            if (controllerUntil < barrier.untilMono) barrier.untilMono = controllerUntil;
            barrier.untilWall = Math.min(barrier.untilWall, controllerUntilWall);
          }
          const remaining = Math.min(barrier.untilWall - Date.now(), Number(barrier.untilMono - process.hrtime.bigint() / 1000n) / 1000);
          barrierTimer = setTimeout(() => { void stop().catch(() => {}); }, Math.max(1, remaining));
          await pausedCheck();
          return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ paused: true, nonce: barrier.nonce, until: new Date(barrier.untilWall).toISOString() }));
        }
        if (!input || Object.keys(input).join(',') !== 'nonce' || input.nonce !== barrier?.nonce) fail('BARRIER_INPUT_INVALID');
        if ((await pausedCheck()).bindingLeasePresent) fail('BARRIER_LEASE_HELD');
        const entry = await check();
        if (entry.state !== 'bound' || !same(entry.observed, barrier.expected)) fail('BARRIER_CHANGED');
        if ((await pausedCheck()).bindingLeasePresent) fail('BARRIER_LEASE_HELD');
        barrierClock(); clearTimeout(barrierTimer); barrier.phase = 'finished';
        return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ resumed: true, bindingIdentityHash: controlBindingHash(entry.observed) }));
      }
      if (req.method !== 'GET' || req.url !== '/info' || Number(req.headers['content-length'] || 0)) return res.writeHead(404).end();
      if (registration?.paused) { await registration.check(); if (registration.paused) return res.writeHead(404).end(); }
      if (barrier?.phase === 'paused') { await pausedCheck(); return res.writeHead(404).end(); }
      const currentEntry = await check();
      if (closing || barrier?.phase === 'paused' || registration?.paused) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ version: 1, role, generationId: spec.generationId,
        launchId: spec.launchId, requestHash: hash(spec), processIdentity: own, workerRuntimeInstanceId: registry.context.workerRuntimeInstanceId,
        deadline: registry.context.deadline, admissionClosed: true, readyNotificationSent: false, deploymentReady: false,
        ...(spec.version >= 2 ? { bindingPolicy: BINDING_POLICY, bindingState: currentEntry.state,
          bindingIdentityHash: currentEntry.state === 'bound' ? controlBindingHash(currentEntry.observed) : null } : {}),
        ...(registrationMode(spec) ? { registrationPolicy: spec.registrationPolicy, registrationState: registration.registered ? 'registered' : 'unregistered' } : {}) }));
    } catch (error) {
      if (timedPrepare) prepareTiming.finish('refused');
      if (!res.destroyed && !res.headersSent) res.writeHead(404).end();
      if (isBarrier || barrier?.phase === 'paused' || registration?.active) {
        reporter.report(requestStage, registration?.diagnosticPhase, error);
        void stop().catch(() => {});
      }
    }
  });
  server.requestTimeout = 1000; server.headersTimeout = 1000; server.timeout = 1000; server.maxConnections = 4;
  const stop = () => {
    if (stopped) return stopped; closing = true; prepareTiming?.finish('closed'); clearInterval(timer); clearTimeout(barrierTimer); registration?.dispose();
    stopped = (async () => {
      await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
      try { const st = await fs.lstat(socketPath); if (socketIdentity && st.dev === socketIdentity.dev && st.ino === socketIdentity.ino) await fs.unlink(socketPath); }
      catch (e) { if (e.code !== 'ENOENT') throw e; }
    })(); return stopped;
  };
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(socketPath, resolve); });
    await fs.chmod(socketPath, 0o600); socketIdentity = await fs.lstat(socketPath); await check(true, false);
  } catch (e) { reporter.report('startup', registration?.diagnosticPhase, e); await stop(); throw e; }
  timer = setInterval(async () => {
    if (checking || closing) return; checking = true;
    const registrationWasActive = registration?.active;
    try { if (registrationWasActive) await registration.check(); else if (barrier?.phase === 'paused') await pausedCheck(); else await check(); }
    catch (error) {
      try { if (registrationWasActive) throw error; if (registration?.active) { await registration.check(); } else { if (barrier?.phase !== 'paused') throw new Error('DENIED'); await pausedCheck(); } }
      catch (finalError) { reporter.report('poll', registration?.diagnosticPhase, finalError); await stop().catch(() => {}); }
    } finally { checking = false; }
  }, 100);
  timer.unref();
  return { stop, socketPath };
}
if (require.main === module) {
  if (process.argv.length !== 4) { console.error('WORKER_CONTROL_ENTRY_REFUSED'); process.exitCode = 2; }
  else startNativeControl(process.argv[2], process.argv[3]).then(instance => {
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { void instance.stop().then(() => process.exit(0), () => process.exit(1)); });
    console.log(JSON.stringify({ staged: true, admissionClosed: true, deploymentReady: false }));
  }).catch(() => { console.error('WORKER_CONTROL_ENTRY_REFUSED'); process.exitCode = 1; });
}
function controlBindingHash(observed) {
  return hash([observed.unit, observed.invocationId, observed.processIdentity.pid, observed.processIdentity.bootId,
    observed.processIdentity.startTime, observed.controlGroup, observed.managerHierarchy, observed.killMode]);
}
async function inspectNativeControlStart(registry, role, { allowBound = false, nativeProduct = false } = {}) {
  if (!ROLES.includes(role)) fail('ROLE_INVALID');
  const initial = await nativeLaunchScope(registry, { role, self: true, allowBound });
  const spec = await registry.read(name(role, 'request'));
  const product = nativeProduct ? await require('./worker-native-product-scope.cjs').readNativeProduct(registry) : null;
  validateControlRequest(spec, initial, registry, role, product);
  if (allowBound && spec.version < 2) fail('BOUND_POLICY_REQUIRED');
  const now = sampleClock(), current = nativeLaunchBudget(initial.owner.clockAnchor, registry.context, now);
  if (now.wallMs < spec.dispatch.wallMs || current.mono < BigInt(spec.dispatch.monotonicUs)) fail('DISCOVERY_CLOCK_INVALID');
  const outcome = await registry.read(name(role, 'outcome')), entered = await registry.read(name(role, 'entered'));
  if (outcome?.version !== 1 || outcome.status !== 'queued' || outcome.requestHash !== hash(spec) ||
      outcome.identityVerified !== false || outcome.readinessVerified !== false || outcome.deploymentReady !== false ||
      entered?.version !== 1 || entered.requestHash !== hash(spec) || !entered.processIdentity ||
      Object.keys(entered.processIdentity).sort().join(',') !== 'bootId,pid,startTime' ||
      !Number.isSafeInteger(entered.processIdentity.pid) || entered.processIdentity.pid <= 0 ||
      entered.processIdentity.pid === initial.owner.owner.pid || entered.processIdentity.bootId !== registry.context.bootId ||
      !/^\d+$/.test(entered.processIdentity.startTime)) fail('DISCOVERY_EVIDENCE_INVALID');
  const live = await processIdentity(entered.processIdentity.pid);
  if (!['pid', 'bootId', 'startTime'].every(k => live[k] === entered.processIdentity[k]) || ['Z', 'X'].includes(live.state) ||
      initial.entry.state === 'bound' && !same(initial.entry.observed.processIdentity, entered.processIdentity))
    fail('DISCOVERY_PROCESS_CHANGED');
  return { ...initial, spec, outcome, entered, requestHash: hash(spec) };
}
module.exports = { nativeControlCommandArgs, createNativeControlSubmitter, startNativeControl, inspectNativeControlStart, controlBindingHash, BINDING_POLICY, REGISTRATION_POLICY, IR1_REGISTRATION_POLICY };
