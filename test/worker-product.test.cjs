'use strict';
const { reportedFixtureBase } = require('./fixtures/worker-native-startup-fixture.cjs');
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs/promises'), path = require('node:path');
const http = require('node:http'), net = require('node:net'), crypto = require('node:crypto');
const { createLocalProductSession } = require('../src/worker-product.cjs');
const { productRpc, socketIdentity } = require('../src/worker-product-wire.cjs');
const { readPrivate, STATE, SOCKET } = require('../src/worker-product-scope.cjs');
const { productFixture } = require('./fixtures/worker-product-fixture.cjs');
async function waitDescendants(f) {
  const end = Date.now() + 8500;
  while ((await Promise.all(f.descendants.map(f.alive))).some(Boolean)) {
    assert.ok(Date.now() < end, 'own backend cleanup must stay within its existing bounded stop reserve');
    await new Promise(resolve => setTimeout(resolve, 40));
  }
}
const { mcpClient } = require('../scripts/worker-mcp-check.cjs');
test('product: original roles admit one owned MCP child, edit/run, replace and recover the original job then close through E2', async t => {
  const f = await productFixture(t), native = await fs.readFile(path.join(f.directory, 'launch-status.json'), 'utf8');
  let openRequests = 0, dropped = false, controlSecret, childCapability, openEnvelope;
  const original = http.request;
  const mocked = t.mock.method(http, 'request', function (options, callback) {
    if (!options.socketPath?.endsWith(SOCKET)) return original.call(this, options, callback);
    controlSecret = options.headers.authorization.slice(7); let action;
    const req = original.call(this, options, res => { callback(res);
      if (action === 'open' && !dropped) { dropped = true; res.destroy(new Error('TEST_LOST_ACK')); }
    });
    const end = req.end; req.end = function (body, ...args) { action = JSON.parse(body).action; if (action === 'prepare') childCapability = JSON.parse(body).childCapability; if (action === 'open') { openRequests++; openEnvelope = JSON.parse(body); } return end.call(this, body, ...args); };
    return req;
  });
  const session = await f.startProduct(), first = await session.status(); mocked.mock.restore();
  assert.equal(dropped, true); assert.equal(openRequests, 1, 'lost ACK must query the same operation, never replay open');
  assert.equal(first.phase, 'open'); assert.equal(first.deploymentReady, false);
  assert.equal(f.descendants.length, 1);
  const productSocket = path.join(f.directory, SOCKET), beforeState = await readPrivate(f.directory, STATE);
  await assert.rejects(productRpc(productSocket, f.workspace.token, { version: 1, action: 'close', sessionId: session.sessionId, operationId: crypto.randomUUID(), reason: 'panic' }, await socketIdentity(productSocket)));
  assert.deepEqual(await readPrivate(f.directory, STATE), beforeState, 'workspace credential is not the private owner capability');
  const controlIdentity = await socketIdentity(productSocket);
  assert.notEqual(childCapability, controlSecret);
  await assert.rejects(productRpc(productSocket, childCapability, { ...openEnvelope, action: 'close', reason: 'panic' }, controlIdentity), 'child IPC credential cannot control owner admission or maintenance');
  for (const name of ['product-offer-v1.json', STATE]) {
    const text = await fs.readFile(path.join(f.directory, name), 'utf8');
    assert.equal(text.includes(controlSecret) || text.includes(childCapability), false, 'new metadata persists only capability hashes');
  }
  const duplicate = await productRpc(productSocket, controlSecret, openEnvelope, controlIdentity);
  assert.equal(duplicate.status, 'complete'); assert.equal(f.descendants.length, 1);
  await assert.rejects(productRpc(productSocket, controlSecret, { ...openEnvelope, action: 'replace' }, controlIdentity));
  await assert.rejects(productRpc(productSocket, controlSecret, { ...openEnvelope, extra: true }, controlIdentity));
  await assert.rejects(productRpc(productSocket, controlSecret, { ...openEnvelope, sessionId: crypto.randomUUID() }, controlIdentity));
  assert.deepEqual(await readPrivate(f.directory, STATE), beforeState, 'conflict, malformed schema and stale session do not mutate the original operation');
  const archiveLock = path.join(f.directory, 'jobs/.lock'), originalLock = await fs.stat(archiveLock), lockContent = await fs.readFile(archiveLock, 'utf8');
  const a = await mcpClient(session.port, f.workspace.token);
  await a.call('write_file', { path: 'task.sh', expectedVersion: 'new', content: 'printf x >> counter; while [ ! -f release ]; do sleep 0.05; done; echo DONE' });
  const job = (await a.call('run_command', { command: 'bash task.sh', timeoutSeconds: 30 })).structuredContent;
  assert.equal(job.completed, false); assert.equal(job.sandboxed, true);
  const replacing = session.handoff();
  await assert.rejects(session.status(), /WORKER_PRODUCT_UNVERIFIED/, 'status cannot report a cached old instance during replacement');
  const next = await replacing; assert.equal(next.port, first.port); assert.notEqual(next.runtimeInstanceId, first.runtimeInstanceId);
  const receipt = structuredClone(next.maintenanceHandoff);
  assert.equal(receipt.handoffSemantics, 'owner-child-replace');
  assert.deepEqual(receipt.previousMcp, { runtimeInstanceId: first.runtimeInstanceId, processIdentity: first.mcpProcessIdentity, epoch: first.epoch });
  assert.deepEqual(receipt.currentMcp, { runtimeInstanceId: next.runtimeInstanceId, processIdentity: next.mcpProcessIdentity, epoch: first.epoch + 1 });
  assert.equal(receipt.sessionId, session.sessionId);
  assert.equal(receipt.workerRuntimeInstanceId, first.workerRuntimeInstanceId);
  assert.equal(receipt.deadline, f.registry.context.deadline);
  assert.equal(receipt.authorizationHash, f.registry.context.authorizationHash);
  assert.equal(receipt.oldMcpExitVerified, true); assert.equal(receipt.archiveLockPreserved, true);
  assert.equal(receipt.controllerUnitReplaced, false);
  assert.deepEqual(receipt.archiveLock, { id: JSON.parse(lockContent).id, dev: String(originalLock.dev), ino: String(originalLock.ino),
    owner: Object.fromEntries(['pid', 'bootId', 'startTime'].map(k => [k, JSON.parse(lockContent)[k]])) });
  await assert.rejects(fs.stat('/proc/' + first.mcpProcessIdentity.pid), { code: 'ENOENT' });
  next.maintenanceHandoff.previousMcp.runtimeInstanceId = 'caller-mutation';
  assert.deepEqual((await session.status()).maintenanceHandoff, receipt, 'receipt returned to callers must not mutate session state');
  assert.equal((await fs.stat(archiveLock)).ino, originalLock.ino); assert.equal(await fs.readFile(archiveLock, 'utf8'), lockContent);
  assert.equal(next.workerRuntimeInstanceId, first.workerRuntimeInstanceId); assert.equal(f.descendants.length, 2);
  const b = await mcpClient(session.port, f.workspace.token);
  assert.equal((await b.call('list_commands')).structuredContent.jobs[0].jobId, job.jobId);
  await b.call('write_file', { path: 'release', expectedVersion: 'new', content: 'go' });
  const done = (await b.call('get_command_output', { jobId: job.jobId, waitMs: 3000 })).structuredContent;
  assert.equal(done.success, true); assert.equal(done.historyRecovered, false);
  assert.equal(await fs.readFile(path.join(f.root, 'counter'), 'utf8'), 'x');
  assert.equal(await fs.readFile(path.join(f.directory, 'launch-status.json'), 'utf8'), native);
  const closed = await session.stop(); assert.equal(closed.phase, 'closed', JSON.stringify(closed));
  assert.equal(closed.terminal.guardExitVerified, true); assert.equal(await f.registry.read('lease.json'), null);
  await waitDescendants(f);
});

test('product: missing or foreign archive lock refuses replacement', async t => {
  for (const mutation of ['missing', 'foreign', 'mode']) await t.test(mutation, async t => {
    const f = await productFixture(t), session = await f.startProduct();
    const lock = path.join(f.directory, 'jobs/.lock');
    if (mutation === 'missing') await fs.unlink(lock);
    else if (mutation === 'mode') await fs.chmod(lock, 0o644);
    else { const owner = JSON.parse(await fs.readFile(lock, 'utf8')); owner.startTime += '0'; await fs.writeFile(lock, JSON.stringify(owner)); }
    const before = f.descendants.length;
    await assert.rejects(session.handoff(), error => {
      const failure = error.maintenanceFailure, exposed = JSON.stringify(failure);
      assert.equal(error.message, 'WORKER_PRODUCT_UNVERIFIED'); assert.equal(failure.stage, 'archive-lock');
      assert.equal(failure.productFailureStep, 'scope'); assert.equal(failure.automaticReplay, false);
      assert.equal(failure.grantsPermissions, false);
      for (const value of [f.directory, f.workspace.root, f.workspace.token]) assert.equal(exposed.includes(value), false);
      assert.deepEqual(Object.keys(failure.cleanup).sort(), ['phase', 'status', 'requestedReason', 'verified', 'controllerExitVerified',
        'workerExitVerified', 'guardExitVerified', 'failure', 'nativeFailureCode'].sort());
      return true;
    });
    assert.equal(f.descendants.length, before, 'invalid archive cannot authorize a replacement child');
    await waitDescendants(f);
  });
});

test('product: same-content archive lock substitution during replacement fails closed', async t => {
  const f = await productFixture(t), session = await f.startProduct();
  const lock = path.join(f.directory, 'jobs/.lock'), originalOpen = fs.open;
  let reads = 0, replaced = false;
  const mock = t.mock.method(fs, 'open', async function (file, ...args) {
    if (file === lock && ++reads === 3) {
      const replacement = path.join(f.directory, 'jobs/replacement-lock');
      await fs.writeFile(replacement, await fs.readFile(lock), { mode: 0o600 });
      await fs.rename(replacement, lock); replaced = true;
    }
    return originalOpen.call(this, file, ...args);
  });
  try { await assert.rejects(session.handoff(), /WORKER_PRODUCT_UNVERIFIED/); }
  finally { mock.mock.restore(); }
  assert.equal(replaced, true, 'substitution must occur after original writer lock was pinned');
  await waitDescendants(f);
});

test('product: same-content archive lock substituted before maintenance cannot replace the original writer', async t => {
  const f = await productFixture(t), session = await f.startProduct();
  const lock = path.join(f.directory, 'jobs/.lock'), replacement = path.join(f.directory, 'jobs/replacement-lock');
  const before = await fs.lstat(lock), descendants = f.descendants.length;
  await fs.writeFile(replacement, await fs.readFile(lock), { mode: 0o600 }); await fs.rename(replacement, lock);
  assert.notEqual((await fs.lstat(lock)).ino, before.ino);
  let rejection;
  await assert.rejects(session.handoff(), error => { rejection = error; return error.message === 'WORKER_PRODUCT_UNVERIFIED'; });
  assert.equal(f.descendants.length, descendants, 'no new MCP child may be created for a substituted writer');
  const failure = rejection.maintenanceFailure, status = await session.status(), closed = await session.stop();
  assert.equal(failure.stage, 'archive-lock'); assert.equal(failure.operationAccepted, true);
  assert.equal(failure.cleanup.phase, 'closed'); assert.equal(failure.cleanup.verified, true);
  assert.equal(failure.originalJobs.state, 'stopped');
  assert.deepEqual(status.maintenanceFailure, failure); assert.deepEqual(closed.maintenanceFailure, failure);
  assert.ok(Object.isFrozen(failure)); assert.ok(Object.isFrozen(failure.cleanup));
  assert.throws(() => { failure.cleanup.verified = false; }, TypeError);
  assert.throws(() => { rejection.maintenanceFailure = {}; }, TypeError);
  status.phase = 'unverified'; status.terminal.workerExitVerified = false;
  assert.equal((await session.status()).phase, 'closed'); assert.equal((await session.status()).terminal.workerExitVerified, true);
  await assert.rejects(session.handoff(), error => { assert.deepEqual(error.maintenanceFailure, failure); return true; });
  assert.deepEqual(f.calls.filter(x => x.startsWith('stop-')), ['stop-controller', 'stop-worker']);
  await waitDescendants(f);
});

test('product: forged E2 execution/permit is refused before a product offer can be written', async () => {
  await assert.rejects(createLocalProductSession({ registry: {}, execution: { executionId: crypto.randomUUID() }, permit: {} }), /WORKER_TERMINAL_PERMIT_INVALID/);
});

test('product: an archive handle close failure preserves original E2 facts without reporting session cleanup verified', async t => {
  const f = await productFixture(t), lock = path.join(f.directory, 'jobs/.lock'), originalOpen = fs.open;
  let pin;
  const capture = t.mock.method(fs, 'open', async function (file, ...args) {
    const handle = await originalOpen.call(this, file, ...args); if (file === lock && !pin) pin = handle; return handle;
  });
  let session;
  try { session = await f.startProduct(); } finally { capture.mock.restore(); }
  assert.ok(pin);
  const close = pin.close.bind(pin), message = 'PRIVATE ' + f.directory + ' ' + f.workspace.token;
  let pending;
  const mock = t.mock.method(pin, 'close', async () => {
    pending = await session.handoff().catch(error => error);
    await close(); throw Object.assign(new Error(message), { code: 'EIO' });
  });
  await fs.unlink(lock);
  let failure;
  try { await assert.rejects(session.handoff(), error => { failure = error.maintenanceFailure; return error.message === 'WORKER_PRODUCT_UNVERIFIED'; }); }
  finally { mock.mock.restore(); }
  const status = await session.status();
  assert.equal(status.phase, 'unverified'); assert.equal(status.terminal.verified, true);
  assert.equal(pending.maintenanceFailure.cleanup.phase, 'pending');
  assert.equal(pending.maintenanceFailure.cleanup.verified, false);
  assert.equal(failure.cleanup.phase, 'unverified'); assert.equal(failure.cleanup.verified, false);
  assert.equal(failure.cleanup.status, 'stopped'); assert.equal(failure.originalJobs.state, 'stopped');
  assert.deepEqual(status.maintenanceFailure, failure);
  assert.equal(JSON.stringify(failure).includes(f.workspace.token), false); assert.equal(JSON.stringify(failure).includes(f.directory), false);
  await assert.rejects(session.stop(), { code: 'EIO' });
  assert.deepEqual(f.calls.filter(x => x.startsWith('stop-')), ['stop-controller', 'stop-worker']);
  await waitDescendants(f);
});

test('product: terminal request wins over a simultaneous maintenance replacement', async t => {
  const f = await productFixture(t), session = await f.startProduct();
  const changing = session.handoff();
  const ending = session.stop('panic');
  const refusedDuringClose = session.handoff().catch(error => error);
  const [handoff, closed] = await Promise.allSettled([changing, ending]);
  assert.equal(handoff.status, 'rejected');
  assert.equal(closed.status, 'fulfilled'); assert.equal(closed.value.phase, 'closed', JSON.stringify(closed.value));
  assert.equal(handoff.reason.maintenanceFailure.cleanup.requestedReason, 'panic');
  assert.equal(handoff.reason.maintenanceFailure.operationAccepted, true);
  assert.equal((await refusedDuringClose).maintenanceFailure.reason, 'closing');
  assert.equal((await refusedDuringClose).maintenanceFailure.operationAccepted, false);
  assert.deepEqual((await session.status()).maintenanceFailure, handoff.reason.maintenanceFailure);
  assert.ok(f.descendants.length <= 2);
  await waitDescendants(f);
  assert.deepEqual(f.calls.filter(x => x.startsWith('stop-')), ['stop-controller', 'stop-worker']);
});

test('product: loss of an owned MCP child cannot be called a maintenance handoff', async t => {
  const f = await productFixture(t), session = await f.startProduct();
  const original = f.descendants[0]; process.kill(original.pid, 'SIGKILL');
  const end = Date.now() + 10000;
  let result;
  while (Date.now() < end) {
    try { result = await session.status(); if (result.phase !== 'open') break; } catch { break; }
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  await assert.rejects(session.handoff());
  result = await session.stop();
  assert.ok(['closed', 'unverified'].includes(result.phase));
  assert.equal(f.descendants.length, 1, 'unexpected death must not automatically replace or replay');
  assert.equal(await f.alive(original), false);
});

test('product: an unknown holder of the original maintenance port is preserved and no fallback port is admitted', async t => {
  const f = await productFixture(t), session = await f.startProduct(), port = session.port, old = f.descendants[0];
  const replacement = session.handoff(); replacement.catch(() => {});
  const holder = net.createServer(socket => socket.destroy());
  t.after(() => new Promise(resolve => holder.close(resolve)));
  const end = Date.now() + 6000;
  while (await f.alive(old)) { assert.ok(Date.now() < end); await new Promise(resolve => setTimeout(resolve, 5)); }
  await new Promise((resolve, reject) => { holder.once('error', reject); holder.listen(port, '127.0.0.1', resolve); });
  await assert.rejects(replacement);
  assert.equal(holder.address().port, port, 'unknown listener must survive failure cleanup');
  assert.equal(f.descendants.length, 2, 'at most the one requested replacement was attempted');
  assert.notEqual((await readPrivate(f.directory, STATE)).phase, 'open');
});

test('product: revoking commands closes the original entry and never grants maintenance', async t => {
  const f = await productFixture(t), session = await f.startProduct();
  const file = path.join(f.directory, 'prototype.json'), config = JSON.parse(await fs.readFile(file, 'utf8'));
  config.workspaces[0].commands = false;
  await fs.writeFile(file, JSON.stringify(config), { mode: 0o600 });
  await assert.rejects(session.handoff());
  const result = await session.stop('revoked');
  assert.ok(['closed', 'unverified'].includes(result.phase));
  assert.equal(f.descendants.length, 1);
  await waitDescendants(f);
});

test('product: owner death closes its own descendants without inventing an E2 claim or permit', async t => {
  const { fork } = require('node:child_process');
  const { live } = require('../src/worker-product-scope.cjs');
  const owner = fork(path.join(__dirname, 'fixtures/worker-product-owner.cjs'), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  const exited = new Promise(resolve => owner.once('exit', resolve)); let report;
  t.after(async () => {
    if (owner.exitCode === null && owner.signalCode === null) { owner.kill('SIGKILL'); await exited; }
    for (const identity of report?.identities || []) {
      try { await live({ pid: identity.pid, bootId: identity.bootId, startTime: identity.startTime }); process.kill(identity.pid, 'SIGTERM'); } catch {}
    }
    if (report) await fs.rm(await reportedFixtureBase(report.directory), { recursive: true, force: true });
  });
  report = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('PRODUCT_OWNER_FIXTURE_TIMEOUT')), 18000);
    owner.once('message', message => { clearTimeout(timer); message.ready ? resolve(message) : reject(new Error('PRODUCT_OWNER_FIXTURE_REFUSED')); });
    owner.once('exit', () => { clearTimeout(timer); reject(new Error('PRODUCT_OWNER_FIXTURE_EXIT')); });
  });
  owner.kill('SIGKILL'); await exited;
  const end = Date.now() + 10000;
  for (;;) {
    let living = false;
    for (const p of report.identities) { try { await live({ pid: p.pid, bootId: p.bootId, startTime: p.startTime }); living = true; } catch {} }
    if (!living) break;
    assert.ok(Date.now() < end, 'owner death must close its own entry and existing backend, never take over E2');
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  for (const name of ['terminal-claim-v1.json', 'terminal-closed-v1.json']) {
    await assert.rejects(fs.lstat(path.join(report.directory, name)), { code: 'ENOENT' });
  }
  await assert.rejects(fetch('http://127.0.0.1:' + report.port + '/healthz', { signal: AbortSignal.timeout(1000) }));
});

test('product: immutable native phase mutation refuses maintenance and preserves an unverified terminal outcome', async t => {
  const f = await productFixture(t), session = await f.startProduct();
  const file = path.join(f.directory, 'launch-status.json'), state = JSON.parse(await fs.readFile(file, 'utf8'));
  await fs.writeFile(file, JSON.stringify({ ...state, phase: 'admitted' }), { mode: 0o600 });
  await assert.rejects(session.handoff());
  const result = await session.stop(); assert.equal(result.phase, 'unverified');
  assert.equal(f.descendants.length, 1); assert.deepEqual(f.calls.filter(x => x.startsWith('stop-')), []);
  await waitDescendants(f);
  assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
});

test('product: original absolute expiry closes the entry without renewal or replay', async t => {
  const f = await productFixture(t, { durationMs: 18000 }), original = f.context.deadline, session = await f.startProduct();
  const status = await session.status();
  const connection = (await (await mcpClient(session.port, f.workspace.token)).call('connection_info')).structuredContent;
  assert.equal(connection.accessWindow.expiresAt, original);
  const left = Date.parse(original) - Date.now(); if (left > 0) await new Promise(resolve => setTimeout(resolve, left + 50));
  const result = await session.stop('expired');
  assert.ok(['closed', 'unverified'].includes(result.phase));
  assert.equal(f.context.deadline, original); assert.equal(f.descendants.length, 1);
  await waitDescendants(f);
  await assert.rejects(session.handoff());
  await assert.rejects(fetch('http://127.0.0.1:' + status.port + '/healthz', { signal: AbortSignal.timeout(1000) }));
});

test('product: original supervisor death closes its child and does not recreate a controller', async t => {
  const f = await productFixture(t), session = await f.startProduct();
  f.children.controller.child.kill('SIGKILL'); await f.children.controller.exited;
  const end = Date.now() + 9000;
  while (await f.alive(f.descendants[0])) { assert.ok(Date.now() < end); await new Promise(resolve => setTimeout(resolve, 40)); }
  await assert.rejects(session.handoff());
  const result = await session.stop(); assert.equal(result.phase, 'unverified');
  assert.equal(f.descendants.length, 1);
  assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
});

test('product: replacing the root directory refuses access rather than using the new directory', async t => {
  const f = await productFixture(t), session = await f.startProduct();
  await fs.rename(f.root, f.root + '-original'); await fs.mkdir(f.root, { mode: 0o700 });
  await assert.rejects(session.handoff());
  const result = await session.stop(); assert.equal(result.phase, 'unverified');
  assert.deepEqual(await fs.readdir(f.root), []);
  assert.equal(f.descendants.length, 1);
  await waitDescendants(f);
});

test('product: genuine E2 with no product supervisor never opens MCP and consumes only its original cleanup permission', async t => {
  const { terminalFixture } = require('./fixtures/worker-terminal-fixture.cjs');
  const f = await terminalFixture(t), execution = await f.prepare();
  await assert.rejects(createLocalProductSession({ registry: f.registry, execution, permit: execution.permit }), { code: 'ENOENT' });
  assert.equal(await f.registry.read(STATE), null);
  assert.deepEqual(f.calls, ['notify', 'observe-ready', 'stop-controller', 'stop-worker']);
  assert.equal((await f.registry.read('terminal-closed-v1.json')).verified, true);
});

test('product: original guard death refuses maintenance and cannot produce a verified E2 close', async t => {
  const f = await productFixture(t), session = await f.startProduct();
  f.children.guard.child.kill('SIGKILL'); await f.children.guard.exited;
  await assert.rejects(session.handoff());
  const result = await session.stop(); assert.equal(result.phase, 'unverified');
  await waitDescendants(f); assert.equal(f.descendants.length, 1);
  assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
});

test('product: a manager report of controller group residue preserves the lease even after the MCP child exits', async t => {
  const f = await productFixture(t), session = await f.startProduct(), snapshot = f.flags.snapshot;
  f.flags.snapshot = async (role, expected, living) => {
    const result = await snapshot(role, expected, living);
    if (role === 'controller' && !living) result.groupEmpty = false;
    return result;
  };
  const result = await session.stop(); assert.equal(result.phase, 'unverified');
  assert.deepEqual(f.calls.filter(x => x.startsWith('stop-')), ['stop-controller']);
  assert.ok(await f.registry.read('lease.json')); assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
  await waitDescendants(f);
});

test('product: a background status already in flight cannot terminate an authorized handoff', { timeout: 30000 }, async t => {
  const f = await productFixture(t), session = await f.startProduct();
  const original = http.request; let release, observed;
  const seen = new Promise(resolve => { observed = resolve; });
  // Keep one background status genuinely in flight by withholding its request
  // body, then send it while the authorized handoff is already underway. The
  // response stream is never intercepted, so no RPC is lost or timed out.
  const mock = t.mock.method(http, 'request', function (options, callback) {
    if (!options.socketPath?.endsWith(SOCKET)) return original.call(this, options, callback);
    const req = original.call(this, options, callback), end = req.end;
    req.end = function (body, ...args) {
      const kind = JSON.parse(body).action;
      if (kind === 'status' && !release) {
        observed(); release = () => { end.call(this, body, ...args); };
        return this;
      }
      return end.call(this, body, ...args);
    };
    return req;
  });
  let timer;
  try {
    await Promise.race([seen, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('BACKGROUND_STATUS_NOT_OBSERVED')), 1500); })]);
    const changing = session.handoff(); release();
    const next = await changing; mock.mock.restore();
    assert.equal(next.phase, 'open'); assert.equal((await session.status()).runtimeInstanceId, next.runtimeInstanceId);
    assert.deepEqual(f.calls.filter(x => x.startsWith('stop-')), [], 'the watchdog must not convert a maintenance overlap into a terminal event');
    assert.equal((await session.stop()).phase, 'closed');
  } finally { clearTimeout(timer); mock.mock.restore(); }
});


test('product fixture: failed setup still closes its spawned worker and removes its private base', async t => {
  const { stopFixtureProcess } = require('./fixtures/worker-fixture-process.cjs');
  const cleanups = []; let observed;
  // The fallback also cleans a failing regression of the fixture helper itself.
  t.after(async () => {
    if (!observed) return;
    try {
      for (const child of Object.values(observed.children)) await stopFixtureProcess(child.child, child.exited);
    } finally { await fs.rm(path.dirname(observed.directory), { recursive: true, force: true }); }
  });
  await assert.rejects(productFixture({ after: fn => cleanups.push(fn), diagnostic: message => t.diagnostic(message) }, {
    configureStartup: f => {
      observed = f;
      f.afterSubmit = role => { if (role === 'worker') throw new Error('FIXTURE_EXPECTED_SETUP_REFUSAL'); };
    }
  }), { code: 'ERR_ASSERTION' });
  assert.ok(observed.children.worker, 'the failed setup actually spawned its own worker');
  assert.equal(cleanups.length, 1, 'parent teardown exists even though fixture setup rejected');
  for (const clean of cleanups) await clean();
  assert.ok(observed.children.worker.child.exitCode !== null || observed.children.worker.child.signalCode !== null);
  await assert.rejects(fs.lstat(path.dirname(observed.directory)), { code: 'ENOENT' });
});
