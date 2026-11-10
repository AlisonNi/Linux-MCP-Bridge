'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto'), http = require('node:http');
const { startupFixture } = require('./fixtures/worker-native-startup-fixture.cjs');
const { createOwnerEventChannel, startGuardEventReceiver } = require('../src/worker-event-channel.cjs');
const { createInstanceManager } = require('../src/worker-instances.cjs');
const { sampleClock } = require('../src/worker-activation.cjs');
const { REGISTRATION_POLICY, LIR1_REGISTRATION_POLICY, IR1_REGISTRATION_POLICY } = require('../src/worker-registration-policy.cjs');
const OFFER = 'event-channel-v1.json', RECEIPT = 'event-received-v1.json', SOCKET = 'owner-event-v1.sock';
function wait(child, kind, send) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error('EVENT_FIXTURE_TIMEOUT:' + kind)); }, 4000);
    function cleanup() { clearTimeout(timer); child.off('message', message); child.off('exit', exited); }
    function message(m) { if (m?.kind === kind || m?.kind === 'attach-refused') { cleanup(); resolve(m); } }
    function exited() { cleanup(); reject(new Error('EVENT_FIXTURE_EXIT:' + kind)); }
    child.on('message', message); child.once('exit', exited); if (send) child.send(send);
  });
}
async function fixture(t, options = {}) {
  const f = await startupFixture(t, options.hierarchy || 'unified-v2', 45000, { eventGuard: true });
  const started = await f.startup(options.policy ? { registrationPolicy: options.policy } : {}).start();
  assert.equal(started.status, 'verified', JSON.stringify({ started, refusals: Object.fromEntries(Object.entries(f.children).map(([r, c]) => [r, c.diagnostic()])) }));
  let offset = 0, mono = 0n;
  const owner = await createOwnerEventChannel({ registry: f.registry, driver: f.driver, clock: () => {
    const s = sampleClock(); return { wallMs: s.wallMs + offset, monotonicUs: (BigInt(s.monotonicUs) + mono).toString() };
  } });
  const child = f.children.guard.child;
  t.after(() => owner.close().catch(() => {}));
  assert.equal((await wait(child, 'attached', { kind: 'attach' })).kind, 'attached');
  return Object.assign(f, { owner, child, event: (reason = 'stop') => ({ eventId: crypto.randomUUID(), bindingHash: owner.bindingHash, registrationId: owner.registrationId, reason }),
    ownerClock(wall, monotonic = 0n) { offset = wall; mono = monotonic; } });
}
async function atomic(f, name, value) {
  const file = path.join(f.directory, name); await fs.writeFile(file + '.test', JSON.stringify(value), { mode: 0o600 }); await fs.rename(file + '.test', file);
}
async function raw(f, url, input, options = {}) {
  const offer = JSON.parse(await fs.readFile(path.join(f.directory, OFFER))), body = typeof input === 'string' ? input : JSON.stringify(input);
  return new Promise((resolve, reject) => {
    const req = http.request({ socketPath: path.join(f.directory, SOCKET), path: url, method: 'POST', agent: false,
      headers: { authorization: 'Bearer ' + offer.capability, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), ...options.headers } }, res => {
        let text = ''; res.on('data', b => { text += b; }); res.on('end', () => resolve({ status: res.statusCode, text }));
      });
    req.setTimeout(1500, () => req.destroy(new Error('TEST_REQUEST_TIMEOUT'))); req.on('error', reject); req.end(body);
  });
}
function deniedFlags(value) { for (const flag of ['executed', 'ready', 'admitted', 'deploymentReady']) assert.equal(value[flag], false); }
for (const [hierarchy, policy] of [['unified-v2', REGISTRATION_POLICY], ['systemd-v1', null], ['systemd-v1', IR1_REGISTRATION_POLICY], ['unified-v2', LIR1_REGISTRATION_POLICY]])
  test(`E1: ${hierarchy}/${policy || 'default'} original guard receives once, duplicates keep inode and defaults stay closed`, async t => {
    const f = await fixture(t, { hierarchy, policy }), event = f.event(), answer = await f.owner.deliver(event);
    assert.equal(answer.received, true, JSON.stringify(answer)); deniedFlags(answer);
    const file = path.join(f.directory, RECEIPT), first = await fs.stat(file), text = await fs.readFile(file, 'utf8');
    assert.equal((first.mode & 0o777), 0o600); assert.equal((await fs.stat(path.join(f.directory, SOCKET))).mode & 0o777, 0o600);
    assert.deepEqual(await f.owner.deliver(event), answer); assert.deepEqual(await f.owner.query(event), answer);
    const after = await fs.stat(file); assert.equal(after.ino, first.ino); assert.equal(after.mtimeMs, first.mtimeMs); assert.equal(await fs.readFile(file, 'utf8'), text);
    await assert.rejects(f.owner.deliver(f.event('panic')), /EVENT_CONFLICT/);
    const status = await f.registry.read('launch-status.json'); assert.equal(status.phase, 'registering');
    await assert.rejects(createInstanceManager({ registry: f.registry, driver: f.driver }).acquire(status.generations), /STARTUP_INCOMPLETE/);
    assert.equal(await f.registry.read('lease.json'), null); assert.deepEqual(f.calls, ['worker', 'controller', 'guard']);
    assert.equal((await f.info('guard')).readyNotificationSent, false);
    assert.ok(!JSON.stringify(answer).includes(f.workspace.token));
  });
test('E1: lost ACK leaves unknown; explicit same-event query recovers durable receipt without automatic redelivery', async t => {
  const f = await fixture(t), event = f.event(); await wait(f.child, 'drop-set', { kind: 'drop' });
  const result = await f.owner.deliver(event); assert.equal(result.status, 'unknown'); deniedFlags(result);
  assert.equal(f.owner.status().uncertain, true); const before = await fs.stat(path.join(f.directory, RECEIPT));
  await assert.rejects(f.owner.deliver(event), /QUERY_REQUIRED/);
  const recovered = await f.owner.query(event); assert.equal(recovered.received, true); deniedFlags(recovered);
  assert.equal((await fs.stat(path.join(f.directory, RECEIPT))).ino, before.ino);
  assert.equal(await f.registry.read('lease.json'), null); assert.equal((await f.info('guard')).readyNotificationSent, false);
});
test('E1: strict requests, wrong capability, oversized bodies, conflicting events and unknown methods never execute', async t => {
  const f = await fixture(t), offer = JSON.parse(await fs.readFile(path.join(f.directory, OFFER))), event = f.event();
  const q = { version: 1, channelId: offer.channelId, scopeHash: offer.scopeHash, event };
  for (const [url, input, opt] of [['/deliver', q, { headers: { authorization: 'Bearer ' + '0'.repeat(64) } }], ['/stop', q, {}],
    ['/deliver', { ...q, extra: true }, {}], ['/deliver', { ...q, channelId: crypto.randomUUID() }, {}],
    ['/deliver', { ...q, event: { ...event, registrationId: crypto.randomUUID() } }, {}], ['/deliver', { ...q, event: { ...event, reason: 'run' } }, {}],
    ['/deliver', 'x'.repeat(4097), {}]]) {
    const result = await raw(f, url, input, opt); assert.notEqual(result.status, 200); assert.ok(!result.text.includes(offer.capability));
  }
  const answer = await f.owner.deliver(event); assert.equal(answer.received, true);
  const conflict = await raw(f, '/deliver', { ...q, event: f.event('panic') }); assert.equal(conflict.status, 409);
  assert.deepEqual(await f.owner.query(event), answer); assert.deepEqual(f.calls, ['worker', 'controller', 'guard']);
});
for (const changed of ['offer', 'receipt', 'lease', 'stop', 'proof', 'authorization', 'root', 'owner', 'binding']) test(`E1: ${changed} drift closes without replacing evidence or admitting`, async t => {
  const f = await fixture(t), event = f.event(); assert.equal((await f.owner.deliver(event)).received, true);
  const close = wait(f.child, 'closed');
  if (changed === 'offer') { const v = JSON.parse(await fs.readFile(path.join(f.directory, OFFER))); v.capability = '0'.repeat(64); await atomic(f, OFFER, v); }
  if (changed === 'receipt') { const v = JSON.parse(await fs.readFile(path.join(f.directory, RECEIPT))); v.executed = true; await atomic(f, RECEIPT, v); }
  if (changed === 'lease') await f.registry.lock('execution');
  if (changed === 'stop') { const s = await f.registry.read('launch-status.json'); await atomic(f, 'lifecycle-v2-' + s.generations.controller + '/stop.json', { reason: 'panic' }); }
  if (changed === 'proof') { const v = await f.registry.read('bootstrap-complete.json'); v.registrationId = crypto.randomUUID(); await atomic(f, 'bootstrap-complete.json', v); }
  if (changed === 'authorization') { const v = await f.registry.read('prototype.json'); v.workspaces[0].write = false; await atomic(f, 'prototype.json', v); }
  if (changed === 'root') { await fs.rename(f.root, f.root + '-old'); await fs.mkdir(f.root, { mode: 0o700 }); }
  if (changed === 'owner') { const v = await f.registry.read('launch-owner.json'); v.owner.startTime = '1'; await atomic(f, 'launch-owner.json', v); }
  if (changed === 'binding') { const v = await f.registry.read('ledger.json'); v.entries.find(e => e.role === 'guard').observed.invocationId = 'f'.repeat(32); await atomic(f, 'ledger.json', v); }
  const before = await fs.readFile(path.join(f.directory, RECEIPT), 'utf8');
  deniedFlags((await close).result);
  assert.equal(await fs.readFile(path.join(f.directory, RECEIPT), 'utf8'), before);
  await assert.rejects(f.owner.query(event), /CHANNEL_UNVERIFIED/);
  if (changed === 'lease') assert.ok(await f.registry.read('lease.json'));
});
for (const clock of ['wall-back', 'mono-back', 'wall-expire', 'mono-expire']) test(`E1: ${clock} guard clock closes at original bounds`, async t => {
  const f = await fixture(t); const closed = wait(f.child, 'closed');
  await wait(f.child, 'clock-set', { kind: 'clock', wall: clock === 'wall-back' ? -2000 : clock === 'wall-expire' ? 60000 : 0,
    mono: clock === 'mono-back' ? '-2000000' : clock === 'mono-expire' ? '60000000' : '0' });
  deniedFlags((await closed).result); await assert.rejects(fs.lstat(path.join(f.directory, SOCKET)), { code: 'ENOENT' });
});
test('E1: owner clock rollback refuses before send; original receipt is absent', async t => {
  const f = await fixture(t); f.ownerClock(-2000);
  await assert.rejects(f.owner.deliver(f.event()), /CLOCK|CHANNEL_UNVERIFIED/);
  await assert.rejects(fs.lstat(path.join(f.directory, RECEIPT)), { code: 'ENOENT' });
});
test('E1: revocation removes only the owned offer and closes guard; receipt remains for review', async t => {
  const f = await fixture(t), event = f.event(); assert.equal((await f.owner.deliver(event)).received, true);
  const closed = wait(f.child, 'closed'); await f.owner.close(); await closed;
  await assert.rejects(f.owner.query(event), /CLOSED/); await assert.rejects(fs.lstat(path.join(f.directory, OFFER)), { code: 'ENOENT' });
  assert.equal(JSON.parse(await fs.readFile(path.join(f.directory, RECEIPT))).received, true);
});
test('E1: fake registry/driver or a serialized readiness report cannot attach', async t => {
  await assert.rejects(createOwnerEventChannel({ registry: {}, driver: {} }), /OPTIONS_INVALID/);
  const f = await startupFixture(t);
  await assert.rejects(createOwnerEventChannel({ registry: f.registry, driver: { registeredSnapshotVerified: true } }), /OPTIONS_INVALID/);
  await assert.rejects(startGuardEventReceiver({ registry: f.registry }), /UNVERIFIED/);
  assert.equal(await f.registry.read(OFFER), null); assert.equal(await f.registry.read(RECEIPT), null);
});
test('E1: replaced socket path survives Node listener close and is reported unverified', async t => {
  const f = await fixture(t), file = path.join(f.directory, SOCKET), closed = wait(f.child, 'closed');
  await fs.rename(file, file + '-old'); await fs.writeFile(file, 'UNKNOWN_REPLACEMENT', { mode: 0o600 });
  const result = await closed; assert.equal(result.result.verified, false);
  assert.equal(await fs.readFile(file, 'utf8'), 'UNKNOWN_REPLACEMENT');
  await assert.rejects(f.owner.deliver(f.event()), /CHANNEL_UNVERIFIED/);
});
test('E1: a live guard exit is unknown, never launches a replacement or consumes a normal lease', async t => {
  const f = await fixture(t), event = f.event(); f.children.guard.child.kill('SIGTERM'); await f.children.guard.exited;
  await assert.rejects(f.owner.deliver(event), /CHANNEL_UNVERIFIED/);
  assert.equal(await f.registry.read('lease.json'), null); assert.deepEqual(f.calls, ['worker', 'controller', 'guard']);
});
test('E1: simultaneous owner requests refuse busy; no second event or lease is published', async t => {
  const f = await fixture(t), event = f.event(), pending = f.owner.deliver(event);
  await assert.rejects(f.owner.query(event), /BUSY/); assert.equal((await pending).received, true);
  assert.equal(await f.registry.read('lease.json'), null);
});
for (const old of [OFFER, RECEIPT]) test(`E1: unknown pre-existing ${old} is never consumed or overwritten`, async t => {
  const f = await startupFixture(t, 'unified-v2', 45000, { eventGuard: true });
  assert.equal((await f.startup().start()).status, 'verified');
  const file = path.join(f.directory, old), content = '{"unknown":true}'; await fs.writeFile(file, content, { mode: 0o600 });
  await assert.rejects(createOwnerEventChannel({ registry: f.registry, driver: f.driver }));
  assert.equal(await fs.readFile(file, 'utf8'), content); assert.deepEqual(f.calls, ['worker', 'controller', 'guard']);
});
for (const invalid of ['mode', 'symlink', 'hardlink', 'size', 'partial']) test(`E1: ${invalid} receipt is preserved and closes channel`, async t => {
  const f = await fixture(t), file = path.join(f.directory, RECEIPT), closed = wait(f.child, 'closed');
  if (invalid === 'symlink') { await fs.writeFile(file + '-target', '{}', { mode: 0o600 }); await fs.symlink(file + '-target', file); }
  else { await fs.writeFile(file, invalid === 'size' ? 'x'.repeat(4097) : invalid === 'partial' ? '{' : '{}', { mode: 0o600 });
    if (invalid === 'mode') await fs.chmod(file, 0o644);
    if (invalid === 'hardlink') await fs.link(file, file + '-linked'); }
  const before = await fs.lstat(file); await closed; assert.equal((await fs.lstat(file)).ino, before.ino);
  assert.equal(await f.registry.read('lease.json'), null);
});
test('E1: slow authenticated request has a hard connection budget and a concurrent request cannot publish', async t => {
  const f = await fixture(t), offer = JSON.parse(await fs.readFile(path.join(f.directory, OFFER))), closed = wait(f.child, 'closed');
  const connection = new Promise(resolve => {
    const req = http.request({ socketPath: path.join(f.directory, SOCKET), path: '/deliver', method: 'POST', agent: false,
      headers: { authorization: 'Bearer ' + offer.capability, 'content-type': 'application/json', 'content-length': '4096' } });
    req.on('response', res => { res.resume(); res.once('end', resolve); }); req.on('error', resolve);
    req.once('socket', socket => socket.once('connect', () => resolve(req)));
    req.write('{');
  });
  const req = await connection;
  t.after(() => req?.destroy?.());
  // Let the original header be parsed; this is test coordination, not a longer product budget.
  await new Promise(resolve => setTimeout(resolve, 50));
  const q = { version: 1, channelId: offer.channelId, scopeHash: offer.scopeHash, event: f.event() };
  assert.notEqual((await raw(f, '/deliver', q)).status, 200);
  const result = await closed; deniedFlags(result.result);
  await assert.rejects(fs.lstat(path.join(f.directory, RECEIPT)), { code: 'ENOENT' });
});
test('E1: owner retains the original event snapshot and refuses query without prior delivery', async t => {
  const f = await fixture(t), event = f.event(); await assert.rejects(f.owner.query(event), /QUERY_WITHOUT_DELIVERY/);
  const original = { ...event }, pending = f.owner.deliver(event); event.reason = 'panic';
  const reply = await pending; assert.equal(reply.received, true); assert.deepEqual(reply.event, original);
  assert.deepEqual(await f.owner.query(original), reply);
});
test('E1: actual original owner death closes its receiver without executing the received stop event', async t => {
  const { spawn } = require('node:child_process'), { processIdentity } = require('../src/worker-prototype.cjs');
  const child = spawn(process.execPath, [require.resolve('./fixtures/worker-event-owner.cjs')], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  let evidence;
  const exited = new Promise(resolve => child.once('exit', resolve));
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM'); await exited;
    if (!evidence) return;
    for (const expected of evidence.identities) {
      try { const p = await processIdentity(expected.pid);
        if (['pid', 'bootId', 'startTime'].every(k => p[k] === expected[k]) && !['Z', 'X'].includes(p.state)) process.kill(p.pid, 'SIGTERM');
      } catch (e) { if (!['ENOENT', 'ESRCH'].includes(e.code)) throw e; }
    }
    const until = Date.now() + 4000;
    for (const expected of evidence.identities) {
      while (true) {
        try { const p = await processIdentity(expected.pid);
          if (!['pid', 'bootId', 'startTime'].every(k => p[k] === expected[k]) || ['Z', 'X'].includes(p.state)) break;
        } catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) break; throw e; }
        if (Date.now() >= until) throw new Error('ORIGINAL_FIXTURE_EXIT_UNVERIFIED');
        await new Promise(resolve => setTimeout(resolve, 40));
      }
    }
    await fs.rm(path.dirname(evidence.directory), { recursive: true, force: true });
  });
  evidence = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('OWNER_FIXTURE_TIMEOUT')), 18000);
    child.on('message', m => { clearTimeout(timer); if (m.kind === 'ready') resolve(m); else reject(new Error(JSON.stringify({ kind: 'OWNER_FIXTURE_REFUSED', stage: m.stage, registrationFailure: m.registrationFailure, refusals: m.refusals }))); });
    child.once('exit', () => { clearTimeout(timer); reject(new Error('OWNER_FIXTURE_EXIT')); });
  });
  const receipt = await fs.readFile(path.join(evidence.directory, RECEIPT), 'utf8');
  child.kill('SIGKILL'); await exited;
  const until = Date.now() + 4000;
  while (true) {
    try { await fs.lstat(path.join(evidence.directory, SOCKET)); }
    catch (e) { if (e.code === 'ENOENT') break; throw e; }
    if (Date.now() >= until) assert.fail('owner-death socket did not close');
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  assert.equal(await fs.readFile(path.join(evidence.directory, RECEIPT), 'utf8'), receipt);
  deniedFlags(JSON.parse(receipt)); assert.equal(JSON.parse(receipt).received, true);
  await assert.rejects(fs.lstat(path.join(evidence.directory, 'lease.json')), { code: 'ENOENT' });
});
test('E1: an observed shorter wall deadline never grows again as monotonic time advances', async t => {
  const f = await fixture(t), event = f.event();
  f.ownerClock(20000); assert.equal((await f.owner.deliver(event)).received, true);
  f.ownerClock(20000, 27000000n);
  await assert.rejects(f.owner.query(event), /TIMEOUT|CHANNEL_UNVERIFIED/);
  assert.equal(JSON.parse(await fs.readFile(path.join(f.directory, RECEIPT))).executed, false);
});
