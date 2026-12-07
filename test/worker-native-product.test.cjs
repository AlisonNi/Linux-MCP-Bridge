'use strict';
const { reportedFixtureBase } = require('./fixtures/worker-native-startup-fixture.cjs');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path');
const { nativeProductFixture } = require('./fixtures/worker-native-product-fixture.cjs');
const { mcpClient } = require('../scripts/worker-mcp-check.cjs');
const { createNativeProduct } = require('../src/worker-native-product.cjs');
const { createTerminalLabDriver, verifyNativeTerminalAction } = require('../src/worker-terminal.cjs');
const { createSystemdInstanceDriver, createNativeExitObserver } = require('../src/worker-systemd.cjs');
const { startupAbortState, assertStartupHandoff } = require('../src/worker-native-startup-abort.cjs');
const { exerciseMaintenance } = require('../scripts/native-product-c5c6-real-check.cjs');
test('native product: actual fixed roles, same PID READY, asynchronous controller/worker exit', { timeout: 35000 }, async t => {
  const f = await nativeProductFixture(t);
  // EV-02 本机: default allowStop stays false. Native terminal capability is separate.
  await assert.rejects(f.driver.stop({}), /WORKER_SYSTEMD_STOP_DISABLED/);
  assert.deepEqual(f.stopCalls, []);
  const http = require('node:http'), originalRequest = http.request, attempts = [], dropped = new Set();
  const mock = t.mock.method(http, 'request', function (options, callback) {
    if (!options.socketPath?.includes('/native-product-')) return originalRequest.call(this, options, callback);
    let kind;
    const req = originalRequest.call(this, options, res => { callback(res); if (kind === 'prepare' && !dropped.has(options.socketPath)) { dropped.add(options.socketPath); res.destroy(new Error('LOST_PREPARE_ACK')); } });
    const end = req.end; req.end = function (body, ...args) { kind = JSON.parse(body).kind; if (kind === 'prepare') attempts.push(options.socketPath); return end.call(this, body, ...args); }; return req;
  });
  let abortPermit = null;
  const session = await f.product({ onAbortPermit: permit => { abortPermit = permit; } }).start();
  assert.equal(session.maintenance, undefined);
  await assert.rejects(fs.lstat(path.join(f.directory, 'owner-maintenance.json')), { code: 'ENOENT' });
  mock.mock.restore(); assert.equal(attempts.length, 2); assert.equal(dropped.size, 2);
  // The startup-only authority is closed after a verified startup and BEFORE the
  // E2 offer is published; afterwards the same permit must not hand off again.
  assert.ok(abortPermit);
  assert.equal(startupAbortState(abortPermit).released, true);
  assert.equal(startupAbortState(abortPermit).releaseReason, 'startup-verified');
  assert.equal(startupAbortState(abortPermit).evidencePersisted, false);
  assert.equal(await f.registry.read('native-startup-abort-result.json'), null);
  assert.ok(await f.registry.read('terminal-offer-v1.json'));
  await assert.rejects(assertStartupHandoff(abortPermit), /E2_FORMED/);
  const controller = (await f.registry.inspect()).entries.find(e => e.role === 'controller').observed;
  await assert.rejects(f.driver.stopTerminal(controller, { execution: {}, permit: {}, executionId: 'forged', reason: 'stop' }), /WORKER_SYSTEMD_UNVERIFIED/);
  assert.deepEqual(f.stopCalls, [], 'forged capability cannot submit a native stop');
  const first = await session.status(), client = await mcpClient(session.port, f.workspace.token);
  const [cSpec, gSpec, manifest] = await Promise.all(['native-controller-request.json', 'native-guard-request.json', 'native-product-v1.json']
    .map(file => f.registry.read(file)));
  // The controller must survive the whole manifest cleanup window, not a smaller
  // hardcoded 45s. Allow a few seconds of sampling jitter between the two submits.
  const derivedStartupUs = gSpec.startupUs - manifest.guardStartupSlackMs * 1000;
  assert.ok(Math.abs(cSpec.runtimeUs - derivedStartupUs - manifest.cleanupMs * 1000) < 5000000,
    JSON.stringify({ controller: cSpec.runtimeUs, guard: gSpec.startupUs, manifest }));
  assert.equal(gSpec.runtimeUs, manifest.cleanupMs * 1000);
  const lock = await fs.stat(path.join(f.directory, 'jobs/.lock'));
  await client.call('write_file', { path: 'task.sh', expectedVersion: 'new', content: 'printf x >> counter; while [ ! -f release ]; do sleep 0.05; done; echo DONE' });
  const job = (await client.call('run_command', { command: 'bash task.sh', timeoutSeconds: 30 })).structuredContent;
  assert.equal(job.sandboxed, true); assert.equal(job.completed, false);
  const second = await session.handoff();
  const next = await mcpClient(session.port, f.workspace.token);
  assert.equal((await next.call('list_commands')).structuredContent.jobs[0].jobId, job.jobId);
  await next.call('write_file', { path: 'release', expectedVersion: 'new', content: 'go' });
  assert.equal((await next.call('get_command_output', { jobId: job.jobId, waitMs: 3000 })).structuredContent.success, true);
  assert.equal(await fs.readFile(path.join(f.root, 'counter'), 'utf8'), 'x');
  assert.equal((await fs.stat(path.join(f.directory, 'jobs/.lock'))).ino, lock.ino);
  assert.equal(first.port, second.port); assert.equal(first.workerRuntimeInstanceId, second.workerRuntimeInstanceId);
  assert.notEqual(first.runtimeInstanceId, second.runtimeInstanceId);
  assert.equal((await f.registry.read('launch-status.json')).phase, 'registering');
  const observer = await createNativeExitObserver({ registry: f.registry,
    command: f.query, readText: f.readText, readdir: f.readdir });
  const closed = await session.stop();
  assert.equal(closed.phase, 'closed', JSON.stringify({ ...closed, queryFailure: f.queryFailure, stopCalls: f.stopCalls }));
  const packet = await f.received;
  assert.equal(packet.message, 'READY=1'); assert.equal(packet.credentials[0][0], f.children.guard.child.pid);
  assert.equal(packet.credentials[0][1], process.getuid());
  assert.deepEqual(f.stopCalls, ['controller', 'worker']); assert.equal(closed.terminal.verified, true);
  assert.equal(await f.registry.read('lease.json'), null);
  const observed = await observer.observe('controller');
  assert.equal(observed.exitVerified, true, JSON.stringify(observed));
  assert.deepEqual([observed.before.ActiveState, observed.processBefore, observed.groupState], ['inactive', 'exited', 'empty']);
  assert.deepEqual(f.stopCalls, ['controller', 'worker']);
});
for (const scenario of ['prepare refusal', 'prepare timeout', 'lost arm ACK']) {
  test(`native handoff freezes after ${scenario} without issuing an E2 permit`, { timeout: 45000 }, async t => {
    const f = await nativeProductFixture(t, { startupAbortAdapter: true });
    const http = require('node:http'), originalRequest = http.request, calls = [];
    const { Readable } = require('node:stream');
    const target = scenario === 'lost arm ACK' ? '/terminal-guard-v1.sock' : '/native-product-guard.sock';
    let permit, statusSignal;
    t.mock.method(http, 'request', function (options, callback) {
      if (!options.socketPath?.endsWith(target)) return originalRequest.call(this, options, callback);
      let kind;
      const request = originalRequest.call(this, options, response => {
        if (scenario === 'lost arm ACK' && kind === 'arm') {
          callback(response);
          response.destroy(new Error('LOST_ARM_ACK'));
        } else if (scenario === 'prepare timeout' && kind === 'status') {
          // Keep returning a valid, stale pending snapshot until the owner budget expires.
          let data = '';
          response.on('data', chunk => { data += chunk; });
          response.on('end', () => {
            const snapshot = Readable.from([JSON.stringify({ ...JSON.parse(data), status: 'pending' })]);
            snapshot.statusCode = response.statusCode;
            callback(snapshot);
          });
        } else callback(response);
      });
      const end = request.end;
      request.end = function (body, ...args) {
        const message = JSON.parse(body);
        kind = message.kind;
        calls.push(message);
        if (kind === 'status') statusSignal = options.signal;
        if (scenario === 'prepare refusal' && kind === 'prepare') request.removeHeader('authorization');
        return end.call(this, body, ...args);
      };
      return request;
    });
    const product = f.product({ onAbortPermit: value => { permit = value; }, localMaintenance: true, localOwnerHost: true });
    await assert.rejects(product.start(), error => {
      assert.equal(error.message, 'WORKER_NATIVE_PRODUCT_PREPARATION_UNVERIFIED');
      assert.ok(Object.isFrozen(error.nativePreparation));
      if (scenario === 'prepare timeout')
        assert.ok(['WORKER_TERMINAL_TIMEOUT', 'WORKER_TERMINAL_EXPIRED'].includes(error.nativePreparation.causeCode));
      assert.deepEqual(error.nativePreparation, { stage: scenario === 'lost arm ACK' ? 'terminal-arm' : 'guard-prepare',
        causeCode: { 'prepare refusal': 'WORKER_NATIVE_ROLE_UNVERIFIED', 'prepare timeout': error.nativePreparation.causeCode,
          'lost arm ACK': 'UNVERIFIED' }[scenario],
        startupAbortReleased: true, terminalPermitIssued: false, cleanupVerified: false });
      return true;
    });
    const count = calls.length;
    await assert.rejects(product.start(), /WORKER_NATIVE_PRODUCT_UNVERIFIED/);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal(calls.length, count, 'settled preparation schedules no later requests');
    assert.equal(calls.filter(call => call.kind === (scenario === 'lost arm ACK' ? 'arm' : 'prepare')).length, 1);
    if (scenario === 'prepare timeout') assert.equal(statusSignal?.aborted, true);
    else assert.equal(count, 1);
    const offer = await f.registry.read('terminal-offer-v1.json');
    assert.ok(offer);
    assert.ok(calls.every(call => call.executionId === offer.executionId));
    assert.deepEqual(f.calls, ['worker', 'controller', 'guard']);
    assert.deepEqual(f.startupStops, []);
    assert.deepEqual(f.stopCalls, []);
    assert.equal(f.packet, undefined);
    assert.equal(startupAbortState(permit).releaseReason, 'startup-verified');
    assert.deepEqual(startupAbortState(permit).consumed, []);
    await assert.rejects(assertStartupHandoff(permit), /E2_FORMED/);
    for (const file of ['terminal-claim-v1.json', 'lease.json', 'terminal-result-v1.json', 'terminal-closed-v1.json',
      'product-offer-v1.json', 'owner-maintenance.json', 'native-startup-abort-result.json']) {
      assert.equal(await f.registry.read(file), null, file);
    }
  });
}
test('native maintenance path keeps the actual original job running, then reads its archive without replay', { timeout: 45000 }, async t => {
  // Actual roles, HTTP MCP and archive; manager/cgroup observation stays injected.
  const f = await nativeProductFixture(t), session = await f.product().start();
  const observeWorker = async () => ({ invocationId: f.props.worker.InvocationID,
    mainPid: Number(f.props.worker.MainPID), controlGroup: f.props.worker.ControlGroup });
  const result = await exerciseMaintenance({ session, directory: f.directory, workspace: f.workspace,
    deadline: f.registry.context.deadline, workerRuntimeInstanceId: f.registry.context.workerRuntimeInstanceId,
    workerIdentity: await observeWorker(), observeWorker });
  for (const field of ['handoffCalled', 'mcpRuntimeChanged', 'workerIdentityPreserved', 'jobRunningAcrossHandoff',
    'permissionsAndDeadlineUnchanged', 'archiveLockPreserved', 'archiveReadableAndNoReplay']) assert.equal(result[field], true, field);
  assert.equal(result.handoffReceipt.oldMcpExitVerified, true);
  assert.equal(result.controllerUnitReplaced, false); assert.equal(result.driftFailsClosed, null);
  assert.equal((await session.stop()).phase, 'closed');
  assert.deepEqual(f.stopCalls, ['controller', 'worker']);
});
test('native product refuses forged authority, foreign observer and lab wrapping', async t => {
  const f = await nativeProductFixture(t);
  assert.throws(() => createTerminalLabDriver(f.driver), /LAB_DRIVER_REQUIRED/);
  const ordinary = createSystemdInstanceDriver({ registry: f.registry, command: f.query });
  assert.throws(() => createNativeProduct({ registry: f.registry, driver: ordinary, command: f.command, transportDirectory: f.transportDirectory }), /UNVERIFIED/);
  await assert.rejects(() => verifyNativeTerminalAction(f.registry, {}, {}, {}, 'stop', {}), /PERMIT_INVALID/);
  for (const extra of [{ startupAbort: 'yes' }, { onAbortPermit: 'no' }, { abortClock: null }, { localMaintenance: 'yes' },
    { localOwnerHost: true }, { localMaintenance: true, localOwnerHost: 'yes' }])
    assert.throws(() => createNativeProduct({ registry: f.registry, driver: f.driver, command: f.command,
      transportDirectory: f.transportDirectory, ...extra }), /UNVERIFIED/);
  assert.deepEqual(f.stopCalls, []);
});
test('native product: a failed startup freezes the startup-only authority without forming E2', { timeout: 35000 }, async t => {
  const f = await nativeProductFixture(t);
  f.beforeSubmit = role => { if (role === 'guard') throw new Error('refused'); };
  let permit = null, failure;
  try { await f.product({ onAbortPermit: p => { permit = p; } }).start(); }
  catch (error) { failure = error; }
  assert.equal(failure?.message, 'WORKER_NATIVE_PRODUCT_STARTUP_UNVERIFIED');
  const startup = failure.startup;
  assert.equal(startup.status, 'unverified');
  assert.equal(startup.failureStage, 'submit-guard');
  assert.equal(startup.startupRegisteredVerified, false);
  assert.equal(startup.cleanupVerified, false);
  assert.equal(startup.startupAbort.frozen, true);
  assert.equal(startup.startupAbort.cleanupVerified, false);
  assert.equal(startup.startupAbort.evidencePersisted, true);
  assert.equal(startup.startupAbort.unverifiedTargets, 3);
  assert.deepEqual(f.calls, ['worker', 'controller', 'guard']);
  assert.deepEqual(f.stopCalls, []);
  assert.equal(await f.registry.read('terminal-offer-v1.json'), null);
  const evidence = await f.registry.read('native-startup-abort-result.json');
  assert.equal(evidence.kind, 'native-startup-abort');
  assert.equal(evidence.stopSubmitted, false);
  assert.equal(evidence.cleanupVerified, false);
  assert.equal(evidence.deploymentReady, false);
  assert.equal(evidence.unverifiedTargets, 3);
  assert.deepEqual(evidence.roles.map(r => r.outcome), ['frozen-no-adapter', 'frozen-no-adapter']);
  assert.equal(evidence.unacknowledged.length, 1);
  assert.equal(evidence.unacknowledged[0].role, 'guard');
  assert.equal(startupAbortState(permit).released, true);
  assert.equal(startupAbortState(permit).releaseReason, 'startup-failed');
  await assert.rejects(assertStartupHandoff(permit), /HANDOFF_REFUSED/);
});

for (const [kind, causeCode] of [
  ['replacement invocation', 'WORKER_SYSTEMD_GENERATION_CHANGED'],
  ['overlapping owner group', 'WORKER_SYSTEMD_GROUP_OVERLAP'],
  ['foreign role group', 'WORKER_SYSTEMD_PROCESS_CHANGED'],
  ['guard out of standby', 'WORKER_SYSTEMD_UNVERIFIED'],
  ['revoked authorization', 'WORKER_PRODUCT_UNVERIFIED']
]) test(`native pre-open refuses ${kind} after registration`, { timeout: 45000 }, async t => {
  const f = await nativeProductFixture(t);
  const prepared = async () => (await f.registry.read('product-state-v1.json'))?.phase === 'prepared';
  let changed = false, startupCleanup;
  if (kind === 'overlapping owner group' || kind === 'foreign role group') {
    const read = f.nativeRead;
    f.nativeRead = async file => {
      const ownerGroup = kind === 'overlapping owner group';
      const target = ownerGroup ? '/proc/self/cgroup' : `/proc/${f.children.controller?.child.pid}/cgroup`;
      if (file === target && (changed || await prepared())) {
        changed = true;
        return '0::' + f.props[ownerGroup ? 'controller' : 'worker'].ControlGroup + '\n';
      }
      return read(file);
    };
  } else {
    const target = kind === 'replacement invocation' ? 'controller' : 'guard';
    f.beforeQuery = async role => {
      if (role !== target || changed || !await prepared()) return;
      changed = true;
      if (kind === 'replacement invocation') f.props.controller.InvocationID = 'f'.repeat(32);
      else if (kind === 'guard out of standby') {
        Object.assign(f.props.guard, { ActiveState: 'active', SubState: 'running',
          ActiveEnterTimestampMonotonic: (process.hrtime.bigint() / 1000n).toString() });
      } else {
        const file = path.join(f.directory, 'prototype.json');
        const config = JSON.parse(await fs.readFile(file));
        config.workspaces[0].commands = false;
        await fs.writeFile(file, JSON.stringify(config));
      }
    };
  }
  await assert.rejects(f.product({ localMaintenance: true, localOwnerHost: true }).start(), error => {
    assert.equal(error.message, 'WORKER_PRODUCT_UNVERIFIED');
    assert.equal(error.productStage, 'pre-open');
    startupCleanup = error.startupCleanup;
    if (kind === 'revoked authorization' && error.controllerPhase === 'unverified') {
      // The controller watchdog can close its own socket before the owner's
      // final authorization read completes.
      assert.ok([causeCode, 'UNVERIFIED'].includes(error.causeCode));
    } else {
      assert.equal(error.controllerPhase, 'prepared');
      assert.equal(error.causeCode, causeCode);
    }
    return true;
  });
  assert.equal(changed, true);
  assert.equal((await f.registry.read('native-startup-result.json')).startupRegisteredVerified, true);
  assert.equal((await f.registry.read('product-state-v1.json')).child, null);
  assert.equal(await f.registry.read('owner-maintenance.json'), null);
  assert.ok(startupCleanup && Object.isFrozen(startupCleanup));
  if (kind === 'guard out of standby') {
    // Original E2 can still close the matching generations after guard READY.
    assert.deepEqual(f.stopCalls, ['controller', 'worker']);
    assert.deepEqual(startupCleanup, { phase: 'closed', verified: true, resourceCleanupVerified: true,
      terminalStatus: 'stopped', controllerExitVerified: true, workerExitVerified: true, guardExitVerified: true });
  } else if (kind === 'revoked authorization') {
    // The Worker may notice the revocation and exit before its E2 stop slot.
    assert.deepEqual(f.stopCalls, ['controller', 'worker'].slice(0, f.stopCalls.length));
  } else {
    assert.deepEqual(f.stopCalls, []);
    assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
    assert.equal(startupCleanup.phase, 'unverified');
    assert.equal(startupCleanup.verified, false);
  }
});

test('native startup reports original E2 cleanup when the product offer cannot be created', { timeout: 30000 }, async t => {
  const f = await nativeProductFixture(t);
  const offer = path.join(f.directory, 'product-offer-v1.json'), open = fs.open;
  let offerAttempts = 0;
  t.mock.method(fs, 'open', async (file, ...args) => {
    if (file === offer && args[0] === 'wx') {
      offerAttempts++;
      throw new Error('WORKER_TEST_OFFER_WRITE_FAILED');
    }
    return open(file, ...args);
  });
  await assert.rejects(f.product().start(), {
    message: 'WORKER_TEST_OFFER_WRITE_FAILED',
    startupCleanup: { phase: 'closed', verified: true, resourceCleanupVerified: true, terminalStatus: 'stopped',
      controllerExitVerified: true, workerExitVerified: true, guardExitVerified: true }
  });
  assert.equal(offerAttempts, 1);
  assert.deepEqual(f.stopCalls, ['controller', 'worker']);
  assert.equal(await f.registry.read('product-offer-v1.json'), null);
  assert.equal((await f.registry.read('terminal-closed-v1.json')).verified, true);
});

test('native startup preserves the original verification failure when archive release fails', { timeout: 30000 }, async t => {
  const f = await nativeProductFixture(t);
  const lock = path.join(f.directory, 'jobs', '.lock'), open = fs.open;
  let closeCalls = 0;
  t.mock.method(fs, 'open', async (file, ...args) => {
    const handle = await open(file, ...args);
    if (file !== lock || typeof args[0] !== 'number') return handle;
    const close = handle.close.bind(handle);
    handle.stat = async () => { throw new Error('WORKER_TEST_ARCHIVE_VERIFY_FAILED'); };
    handle.close = async () => { closeCalls++; await close(); throw new Error('injected release failure'); };
    return handle;
  });
  await assert.rejects(f.product({ localMaintenance: true, localOwnerHost: true }).start(), {
    message: 'WORKER_PRODUCT_UNVERIFIED', productStage: 'verify', causeCode: 'WORKER_TEST_ARCHIVE_VERIFY_FAILED',
    startupCleanup: { phase: 'unverified', verified: false, resourceCleanupVerified: false, terminalStatus: 'stopped',
      controllerExitVerified: true, workerExitVerified: true, guardExitVerified: true }
  });
  assert.equal(closeCalls, 1);
  assert.deepEqual(f.stopCalls, ['controller', 'worker']);
  assert.equal((await f.registry.read('terminal-closed-v1.json')).verified, true);
  assert.equal(await f.registry.read('owner-maintenance.json'), null);
});

test('native pre-open cannot continue after the shared open budget expires', { timeout: 45000 }, async t => {
  const f = await nativeProductFixture(t);
  let lateReply;
  f.beforeQuery = async role => {
    if (role !== 'worker' || lateReply || (await f.registry.read('product-state-v1.json'))?.phase !== 'prepared') return;
    lateReply = new Promise(resolve => setTimeout(resolve, 5200));
    await lateReply;
  };
  await assert.rejects(f.product({ localMaintenance: true, localOwnerHost: true }).start(), {
    message: 'WORKER_PRODUCT_UNVERIFIED', productStage: 'pre-open', controllerPhase: 'prepared', causeCode: 'WORKER_PRODUCT_PREOPEN_TIMEOUT'
  });
  assert.ok(lateReply);
  await lateReply;
  assert.equal((await f.registry.read('product-state-v1.json')).child, null);
  assert.equal(await f.registry.read('owner-maintenance.json'), null);
});

test('native READY packet without manager acceptance never permits a stop', { timeout: 30000 }, async t => {
  const f = await nativeProductFixture(t); f.suppressReady = true;
  const session = await f.product().start();
  const result = await session.stop();
  assert.equal(result.phase, 'unverified'); assert.deepEqual(f.stopCalls, []);
  assert.equal((await f.received).credentials[0][0], f.children.guard.child.pid);
  assert.equal(result.terminal.readyObserved, false);
  assert.ok(await f.registry.read('lease.json'));
});
test('native lost stop acknowledgment preserves unknown and never resubmits', { timeout: 30000 }, async t => {
  const f = await nativeProductFixture(t); const session = await f.product().start(); f.loseStopAck = true;
  const result = await session.stop(); assert.equal(result.phase, 'unverified');
  assert.deepEqual(f.stopCalls, ['controller']); await session.stop(); assert.deepEqual(f.stopCalls, ['controller']);
  assert.ok(await f.registry.read('lease.json'));
  await assert.rejects(session.handoff(), error => {
    const failure = error.maintenanceFailure;
    assert.equal(failure.operationAccepted, false); assert.equal(failure.reason, 'closing');
    assert.equal(failure.cleanup.phase, 'unverified'); assert.equal(failure.cleanup.status, 'unknown');
    assert.equal(failure.originalJobs.state, 'unknown'); return true;
  });
  const status = await session.status();
  assert.equal(status.maintenanceFailure.cleanup.status, 'unknown');
  status.terminal.status = 'stopped'; assert.equal((await session.status()).terminal.status, 'unknown');
  assert.deepEqual(f.stopCalls, ['controller']);
});
test('native manifest mutation closes admission, retains evidence and cannot forge cleanup', { timeout: 30000 }, async t => {
  const f = await nativeProductFixture(t); const session = await f.product().start();
  const file = path.join(f.directory, 'native-product-v1.json'); const value = JSON.parse(await fs.readFile(file));
  value.cleanupMs = 60001; await fs.writeFile(file, JSON.stringify(value));
  await assert.rejects(() => session.status()); const result = await session.stop();
  assert.equal(result.phase, 'unverified'); assert.deepEqual(f.stopCalls, []);
});
test('native residual group cannot retire a controller or stop the worker', { timeout: 35000 }, async t => {
  const f = await nativeProductFixture(t); const session = await f.product().start(); f.residual = true;
  const result = await session.stop(); assert.equal(result.phase, 'unverified');
  assert.equal(result.terminal.controllerExitVerified, false); assert.deepEqual(f.stopCalls, ['controller']);
  assert.ok(await f.registry.read('lease.json')); assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
});
for (const scenario of ['retained', 'failed', 'replacement', 'active-empty', 'nested-cleared', 'nested-residue', 'nested-unreadable']) {
  test(`native E2 terminal matrix: ${scenario}`, { timeout: 50000 }, async t => {
    const f = await nativeProductFixture(t), session = await f.product().start();
    const original = (await f.registry.inspect()).entries.find(entry => entry.role === 'controller');
    const offer = await f.registry.read('terminal-offer-v1.json');
    const group = '/sys/fs/cgroup' + original.observed.controlGroup;
    const exited = () => f.stopCalls.includes('controller') && f.props.controller.MainPID === '0';
    const nested = scenario.startsWith('nested-');
    let terminalSamples = 0, reads = 0;
    f.beforeQuery = role => {
      if (role !== 'controller' || !exited()) return;
      terminalSamples++;
      const view = f.props.controller;
      if (scenario === 'failed') Object.assign(view, { ActiveState: 'failed', SubState: 'failed' });
      if (scenario === 'retained' && terminalSamples <= 2) view.ActiveState = 'deactivating';
      if (scenario === 'replacement') view.InvocationID = 'f'.repeat(32);
      if (scenario === 'active-empty') Object.assign(view, { ActiveState: 'active', SubState: 'exited' });
    };
    if (nested) {
      const dirent = name => ({ name, isDirectory: () => true, isSymbolicLink: () => false });
      f.nativeReaddir = file => {
        if (!exited()) return;
        if (file === group) return [dirent('branch')];
        if (file === group + '/branch') return [dirent('leaf')];
        if (file === group + '/branch/leaf') return [];
      };
      const read = f.nativeRead;
      f.nativeRead = async file => {
        if (!exited()) return read(file);
        if (file === group + '/branch/cgroup.procs') return '';
        if (file !== group + '/branch/leaf/cgroup.procs') return read(file);
        reads++;
        assert.deepEqual(f.stopCalls, ['controller'], 'worker must wait for the recursive proof');
        if (scenario === 'nested-unreadable') throw Object.assign(new Error('injected cgroup read failure'), { code: 'EACCES' });
        return scenario === 'nested-cleared' && reads > 2 ? '' : process.pid + '\n';
      };
    }
    const result = await session.stop();
    const success = ['retained', 'failed', 'nested-cleared'].includes(scenario);
    assert.equal(result.phase, success ? 'closed' : 'unverified', JSON.stringify(result.terminal));
    assert.equal(result.terminal.readyObserved, true);
    assert.equal(result.terminal.executionId, offer.executionId);
    assert.equal(result.terminal.controllerExitVerified, success);
    assert.equal(result.terminal.workerExitVerified, success);
    assert.equal(result.terminal.guardExitVerified, success);
    const ledger = await f.registry.inspect();
    assert.equal(ledger.entries.find(entry => entry.role === 'controller').state, success ? 'retired' : 'bound');
    assert.equal((await f.registry.read('terminal-claim-v1.json')).executionId, offer.executionId);
    const lease = await f.registry.read('lease.json');
    if (success) {
      assert.equal(lease, null);
      assert.equal((await f.registry.read('terminal-closed-v1.json')).released, true);
      assert.ok(terminalSamples >= (scenario === 'retained' ? 4 : 2));
    } else {
      assert.equal(lease.executionId, offer.executionId);
      assert.equal(lease.leaseId, ledger.execution.leaseId);
      assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
      assert.equal((await f.registry.read('terminal-result-v1.json')).status, 'unknown');
      assert.equal(result.terminal.nativeFailureCode, {
        replacement: 'WORKER_SYSTEMD_GENERATION_CHANGED', 'active-empty': 'WORKER_SYSTEMD_EXIT_STATE_UNVERIFIED',
        'nested-residue': 'WORKER_TERMINAL_EXPIRED', 'nested-unreadable': 'WORKER_SYSTEMD_UNVERIFIED'
      }[scenario]);
    }
    if (nested) assert.ok(reads >= (scenario === 'nested-unreadable' ? 1 : 3));
    await session.stop();
    assert.deepEqual(f.stopCalls, success ? ['controller', 'worker'] : ['controller']);
  });
}
test('native expiry closes MCP at original T while prearmed cleanup may survive T', { timeout: 30000 }, async t => {
  const f = await nativeProductFixture(t, { duration: 18000 }), session = await f.product().start(), state = await session.status();
  const original = f.context.deadline;
  await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(original) - Date.now() + 200)));
  await assert.rejects(fetch('http://127.0.0.1:' + state.port + '/healthz', { signal: AbortSignal.timeout(1000) }));
  const closed = await session.stop('expired');
  assert.equal(closed.phase, 'closed', JSON.stringify(closed)); assert.equal(f.context.deadline, original);
  assert.equal((await f.registry.read('terminal-result-v1.json')).readyObserved, true);
  assert.equal((await f.received).credentials[0][0], f.children.guard.child.pid);
  await assert.rejects(session.handoff(), error => {
    assert.equal(error.maintenanceFailure.authorizationState, 'expired');
    assert.equal(error.maintenanceFailure.deadline, original);
    assert.equal(error.maintenanceFailure.cleanup.phase, 'closed'); return true;
  });
});
test('native command revocation keeps only original cleanup permission', { timeout: 30000 }, async t => {
  const f = await nativeProductFixture(t), session = await f.product().start();
  const file = path.join(f.directory, 'prototype.json'), config = JSON.parse(await fs.readFile(file));
  config.workspaces[0].commands = false;
  // Mirror native-entry's atomic revocation publisher. Truncating the live
  // config exposes invalid JSON to the already-armed terminal watchdogs.
  const next = file + '.revoked';
  await fs.writeFile(next, JSON.stringify(config), { mode: 0o600, flag: 'wx' });
  await fs.rename(next, file);
  await assert.rejects(session.handoff()); const result = await session.stop('revoked');
  assert.equal(result.phase, 'closed', JSON.stringify(result));
  assert.equal(f.stopCalls[0], 'controller'); assert.ok(f.stopCalls.filter(x => x === 'worker').length <= 1);
  assert.equal(result.terminal.workerExitVerified, true);
});
test('native replacement invocation is never stopped or adopted', { timeout: 30000 }, async t => {
  const f = await nativeProductFixture(t), session = await f.product().start();
  f.props.controller.InvocationID = 'f'.repeat(32);
  const result = await session.stop(); assert.equal(result.phase, 'unverified'); assert.deepEqual(f.stopCalls, []);
  assert.ok(await f.registry.read('lease.json'));
});
test('native C6: handoff refuses write-permission mutation while keeping original cleanup permission', { timeout: 30000 }, async t => {
  const f = await nativeProductFixture(t), session = await f.product().start();
  const file = path.join(f.directory, 'prototype.json'), config = JSON.parse(await fs.readFile(file));
  config.workspaces[0].write = false; await fs.writeFile(file, JSON.stringify(config));
  await assert.rejects(session.handoff());
  const closed = await session.stop('revoked');
  assert.equal(closed.phase, 'closed', JSON.stringify(closed));
  assert.equal(f.stopCalls[0], 'controller'); assert.ok(f.stopCalls.filter(x => x === 'worker').length <= 1);
  assert.equal(closed.terminal.workerExitVerified, true);
});
test('native C6: handoff refuses deadline mutation without extending original T', { timeout: 30000 }, async t => {
  const f = await nativeProductFixture(t), session = await f.product().start();
  const original = f.context.deadline;
  const file = path.join(f.directory, 'prototype.json'), config = JSON.parse(await fs.readFile(file));
  config.prototype.deadline = new Date(Date.parse(original) + 60000).toISOString();
  await fs.writeFile(file, JSON.stringify(config));
  let refusal;
  await assert.rejects(session.handoff(), error => { refusal = error; return error.message === 'WORKER_PRODUCT_UNVERIFIED'; });
  assert.equal(f.context.deadline, original);
  const closed = await session.stop('revoked');
  assert.equal(closed.phase, 'unverified', JSON.stringify(closed));
  assert.equal(closed.terminal.nativeFailureCode, 'WORKER_TERMINAL_SCOPE_CHANGED');
  assert.deepEqual(f.stopCalls, []);
  const failure = refusal.maintenanceFailure;
  assert.equal(failure.deadline, original); assert.equal(failure.authorizationState, 'changed');
  assert.equal(failure.cleanup.phase, 'unverified'); assert.equal(failure.cleanup.status, 'not-started');
  assert.equal(failure.cleanup.verified, false); assert.equal(failure.cleanup.failure.reason, 'SCOPE_CHANGED');
  assert.equal(failure.cleanup.nativeFailureCode, 'WORKER_TERMINAL_SCOPE_CHANGED');
  assert.equal(failure.originalJobs.state, 'unknown');
  assert.deepEqual(closed.maintenanceFailure, failure); assert.deepEqual((await session.status()).maintenanceFailure, failure);
  closed.phase = 'closed'; closed.terminal.nativeFailureCode = 'FORGED';
  assert.equal((await session.status()).phase, 'unverified');
  await assert.rejects(session.handoff(), error => { assert.deepEqual(error.maintenanceFailure, failure); return true; });
  assert.deepEqual(f.stopCalls, []);
});
test('native C6: worker replacement invocation is never stopped or adopted', { timeout: 30000 }, async t => {
  const f = await nativeProductFixture(t), session = await f.product().start();
  f.props.worker.InvocationID = 'e'.repeat(32);
  const result = await session.stop();
  assert.equal(result.phase, 'unverified');
  assert.equal(f.stopCalls.includes('worker'), false);
  assert.ok(await f.registry.read('lease.json'));
});
test('native owner death closes original entry without manufacturing an E2 permit', { timeout: 30000 }, async t => {
  const { fork } = require('node:child_process');
  const { live, key } = require('../src/worker-product-scope.cjs');
  const owner = fork(path.join(__dirname, 'fixtures/worker-native-product-owner.cjs'), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  const exited = new Promise(resolve => owner.once('exit', resolve)); let report;
  t.after(async () => {
    if (owner.exitCode === null && owner.signalCode === null) { owner.kill('SIGKILL'); await exited; }
    if (report) {
      for (const identity of [...report.identities, ...report.resources]) { try { await live(key(identity)); process.kill(identity.pid, 'SIGTERM'); } catch {} }
      const fixtureBase = await reportedFixtureBase(report.directory);
      await fs.rm(fixtureBase, { recursive: true, force: true });
    }
  });
  report = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('NATIVE_OWNER_TIMEOUT')), 18000);
    owner.once('message', m => { clearTimeout(timer); m.ready ? resolve(m) : reject(new Error('NATIVE_OWNER_REFUSED')); });
    owner.once('exit', () => { clearTimeout(timer); reject(new Error('NATIVE_OWNER_EXIT')); });
  });
  owner.kill('SIGKILL'); await exited;
  const end = Date.now() + 10000;
  for (;;) {
    let living = false; for (const id of report.identities) { try { await live(key(id)); living = true; } catch {} }
    if (!living) break; assert.ok(Date.now() < end); await new Promise(resolve => setTimeout(resolve, 40));
  }
  await assert.rejects(fs.lstat(path.join(report.directory, 'terminal-claim-v1.json')), { code: 'ENOENT' });
  await assert.rejects(fs.lstat(path.join(report.directory, 'terminal-closed-v1.json')), { code: 'ENOENT' });
  await assert.rejects(fetch('http://127.0.0.1:' + report.port + '/healthz', { signal: AbortSignal.timeout(1000) }));
});

test('E2 refuses a half-written authorization and never fabricates a stop', { timeout: 35000 }, async t => {
  const f = await nativeProductFixture(t), session = await f.product().start();
  const file = path.join(f.directory, 'prototype.json');
  const original = await fs.readFile(file, 'utf8');
  await fs.truncate(file);
  const terminalSocket = path.join(f.directory, 'terminal-controller-v1.sock');
  const deadline = performance.now() + 3000;
  while (await fs.lstat(terminalSocket).then(() => true, error => {
    if (error.code !== 'ENOENT') throw error;
    return false;
  })) {
    assert.ok(performance.now() < deadline, 'terminal watchdog did not withdraw its socket');
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  const replacement = file + '.complete';
  await fs.writeFile(replacement, original, { mode: 0o600, flag: 'wx' });
  await fs.rename(replacement, file);
  const closed = await session.stop('revoked');
  assert.equal(closed.phase, 'unverified');
  assert.deepEqual(f.stopCalls, []);
});
