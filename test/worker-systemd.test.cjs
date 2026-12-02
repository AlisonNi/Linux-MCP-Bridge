'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { openInstanceRegistry, createInstanceManager, ROLES } = require('../src/worker-instances.cjs');
const { createSystemdInstanceDriver, createNativeExitObserver } = require('../src/worker-systemd.cjs');
const { processIdentity } = require('../src/worker-prototype.cjs');
const missing = () => { throw Object.assign(new Error('fixture missing'), { code: 'ENOENT' }); };
async function fixture(t, hierarchy = 'systemd-v1', selfRole = null) {
  const base = await mkTempDir('.lb-systemd-check-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const directory = path.join(base, 'state'), root = path.join(base, 'project');
  await fs.mkdir(directory, { mode: 0o700 }); await fs.mkdir(root, { mode: 0o700 });
  const st = await fs.stat(root), uid = process.getuid(), bootId = (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();
  const context = { bootId, workerRuntimeInstanceId: crypto.randomUUID(),
    workspace: { id: 'native-driver-local-fixture', root, dev: String(st.dev), ino: String(st.ino) },
    deadline: new Date(Date.now() + 60000).toISOString(), authorizationHash: 'a'.repeat(64) };
  const registry = await openInstanceRegistry({ directory, context }), entries = {}, state = new Map(), calls = [];
  const prefix = `/user.slice/user-${uid}.slice/user@${uid}.service/app.slice/`;
  const mount = hierarchy === 'systemd-v1' ? '/sys/fs/cgroup/systemd' : '/sys/fs/cgroup';
  const ownGroup = `/user.slice/user-${uid}.slice/session-fixture.scope`;
  const groupText = group => hierarchy === 'systemd-v1' ? `1:name=systemd:${group}\n0::/ignored-v2\n` : `0::${group}\n`;
  const stat = (pid, ticks, cpu = '1') => `${pid} (command with ) name) ${['S', ...Array(18).fill(cpu), ticks, '0'].join(' ')}\n`;
  for (const [i, role] of ROLES.entries()) {
    const allocated = await registry.allocate(role), observed = { unit: allocated.unit, invocationId: String(i + 1).repeat(32),
      processIdentity: { pid: selfRole === role ? process.pid : 710000 + i, bootId,
        startTime: selfRole === role ? (await processIdentity()).startTime : String(200 + i) },
      controlGroup: prefix + allocated.unit, managerHierarchy: hierarchy, killMode: 'control-group' };
    entries[role] = await registry.bind(allocated.generationId, observed);
    state.set(observed.unit, { alive: true, residual: false, exists: true, props: {
      Id: observed.unit, LoadState: 'loaded', ActiveState: 'active', MainPID: String(observed.processIdentity.pid),
      InvocationID: observed.invocationId, ControlGroup: observed.controlGroup, KillMode: 'control-group', Restart: 'no',
      UnitFileState: 'transient', BindsTo: '', PartOf: '', Requires: 'basic.target', NoNewPrivileges: 'yes',
      TimeoutStopUSec: role === 'guard' ? '5s' : '15s', RuntimeMaxUSec: role === 'guard' ? '1min' : '30min',
      Transient: 'yes', SendSIGKILL: 'yes', UMask: '0077' } });
  }
  const f = { registry, directory, context, entries, state, calls, uid, hierarchy, mount, ownGroup, groupText, stat,
    cpu: 0, afterShow: null, afterStop: null, readHook: null, listHook: null };
  f.command = async (exe, args, options) => {
    calls.push({ exe, args: [...args], options }); assert.equal(exe, '/usr/bin/systemctl');
    assert.equal(options.maxBuffer, 65536); assert.ok(options.timeout > 0 && options.timeout <= 1000);
    if (args[1] === '--no-block') {
      assert.deepEqual(args.slice(0, 3), ['--user', '--no-block', 'stop']);
      const s = state.get(args[3]); assert.ok(s);
      if (f.afterStop) await f.afterStop(s);
      else { s.alive = false; s.residual = false; s.exists = false; s.props = { ...s.props, LoadState: 'not-found', ActiveState: 'inactive', MainPID: '0', InvocationID: '', ControlGroup: '' }; }
      return { stdout: '', stderr: '' };
    }
    assert.deepEqual(args.slice(0, 2), ['--user', 'show']);
    const s = state.get(args[2]); assert.ok(s);
    const stdout = Object.entries(s.props).map(([k, v]) => k + '=' + v).join('\n') + '\n';
    if (f.afterShow) await f.afterShow(s);
    if (!s.exists) throw Object.assign(new Error('unit missing'), { code: 1, stdout });
    return { stdout, stderr: '' };
  };
  f.readText = async file => {
    const hook = await f.readHook?.(file); if (hook !== undefined) return hook;
    if (file === '/proc/sys/kernel/random/boot_id') return bootId + '\n';
    if (file === '/proc/self/cgroup') return groupText(selfRole ? entries[selfRole].observed.controlGroup : ownGroup);
    if (file === '/proc/self/mountinfo') return hierarchy === 'systemd-v1' ?
      `32 20 0:24 / ${mount} rw - cgroup cgroup rw,name=systemd\n33 20 0:25 / /sys/fs/cgroup/unified rw - cgroup2 cgroup rw\n` :
      `32 20 0:24 / ${mount} rw - cgroup2 cgroup rw\n`;
    if (file === mount + '/cgroup.procs') return '1\n';
    for (const e of Object.values(entries)) {
      const o = e.observed, s = state.get(o.unit), proc = '/proc/' + o.processIdentity.pid;
      if (file.startsWith(proc + '/')) {
        if (!s.alive) return missing();
        if (file === proc + '/stat') return stat(o.processIdentity.pid, o.processIdentity.startTime, String(++f.cpu));
        if (file === proc + '/status') return `Uid:\t${uid}\t${uid}\t${uid}\t${uid}\n`;
        if (file === proc + '/cgroup') return groupText(o.controlGroup);
      }
      if (file === mount + o.controlGroup + '/cgroup.procs') return s.alive || s.residual ? '710999\n' : '';
    }
    return missing();
  };
  f.readdir = async dir => {
    const hook = await f.listHook?.(dir); if (hook !== undefined) return hook;
    if (Object.values(entries).some(e => dir === mount + e.observed.controlGroup)) return [];
    return missing();
  };
  f.driver = options => createSystemdInstanceDriver({ registry, command: f.command, readText: f.readText, readdir: f.readdir, ...options });
  f.generations = () => Object.fromEntries(ROLES.map(role => [role, entries[role].generationId]));
  f.native = options => createInstanceManager({ registry, driver: f.driver({ allowStop: true, ...options }) });
  return f;
}

async function exitObserverFixture(t, owner) {
  const f = await fixture(t, 'unified-v2');
  const { hash, key } = require('../src/worker-product-scope.cjs');
  const write = (name, value) => fs.writeFile(path.join(f.directory, name), JSON.stringify(value), { mode: 0o600 });
  const launch = { owner: key(owner || await processIdentity()), launchId: crypto.randomUUID() };
  const generations = f.generations();
  await write('launch-owner.json', launch);
  await write('launch-status.json', { launchId: launch.launchId, generations });
  await write('native-product-v1.json', { version: 1, mode: 'native-product-v1', contextHash: hash(f.context),
    launchHash: hash(launch), generations, capabilityHash: 'a'.repeat(64), transportDirectory: path.join(f.directory, 'transport'),
    cleanupMs: 60000, guardStartupSlackMs: 5000, observationMs: 70000 });
  for (const [role, entry] of Object.entries(f.entries)) {
    Object.assign(f.state.get(entry.unit).props, { SubState: 'running', Type: role === 'guard' ? 'notify' : 'exec',
      NotifyAccess: role === 'guard' ? 'main' : 'none', TimeoutStartUSec: '5s',
      InactiveExitTimestampMonotonic: '100', ActiveEnterTimestampMonotonic: '101' });
    await write('native-' + role + '-request.json',
      role === 'worker' ? { runtimeMaxUs: 1800000000 } : { runtimeUs: role === 'guard' ? 60000000 : 1800000000 });
  }
  const observer = await createNativeExitObserver({ registry: f.registry, command: f.command, readText: f.readText, readdir: f.readdir });
  return { f, observer, write };
}

test('native exit observer distinguishes a retained terminal from a collected unit without changing E2 records', async t => {
  const { f, observer, write } = await exitObserverFixture(t);
  const unit = f.entries.controller.unit, state = f.state.get(unit);
  const original = { executionId: crypto.randomUUID(), status: 'unknown' };
  await write('terminal-result-v1.json', original);
  assert.deepEqual(Object.keys(observer), ['observe']);
  await assert.rejects(observer.observe('arbitrary.service'), { code: 'WORKER_SYSTEMD_SCOPE_REFUSED' });
  assert.equal(f.calls.length, 0);
  const group = f.mount + f.entries.controller.observed.controlGroup;
  state.alive = false;
  Object.assign(state.props, { ActiveState: 'failed', SubState: 'failed', MainPID: '0' });
  f.readHook = file => file === group + '/cgroup.events' ? 'populated 0\nfrozen 0\n' : undefined;
  const retained = await observer.observe('controller');
  assert.equal(retained.exitVerified, true);
  assert.equal(retained.before.ActiveState, 'failed');
  assert.deepEqual(retained.before, retained.after);
  assert.deepEqual([retained.processBefore, retained.processAfter, retained.groupState, retained.populated], ['exited', 'exited', 'empty', 0]);
  assert.equal(retained.generationId, f.entries.controller.generationId);

  state.exists = false;
  Object.assign(state.props, { LoadState: 'not-found', ActiveState: 'inactive', SubState: 'dead', InvocationID: '', ControlGroup: '' });
  f.readHook = file => { if (file === group + '/cgroup.procs') return missing(); };
  f.listHook = dir => { if (dir === group) return missing(); };
  const collected = await observer.observe('controller');
  assert.equal(collected.exitVerified, true);
  assert.equal(collected.before.LoadState, 'not-found');
  assert.equal(collected.groupState, 'absent');
  assert.equal(f.calls.length, 4);
  assert.ok(f.calls.every(c => c.args[1] === 'show' && c.args[2] === unit));
  assert.ok(f.calls.every(c => c.options.signal instanceof AbortSignal));
  assert.deepEqual(await f.registry.read('terminal-result-v1.json'), original);
  assert.equal(await f.registry.read('terminal-closed-v1.json'), null);
  assert.equal(await f.registry.read('lease.json'), null);
});

test('native exit observer preserves uncertainty for residual, replacement and unreadable observations', async t => {
  const { f, observer } = await exitObserverFixture(t);
  const expected = f.entries.controller.observed, state = f.state.get(expected.unit), group = f.mount + expected.controlGroup;
  state.alive = false;
  Object.assign(state.props, { ActiveState: 'inactive', SubState: 'dead', MainPID: '0' });
  f.listHook = dir => dir === group ? [{ name: 'nested', isDirectory: () => true, isSymbolicLink: () => false }] : undefined;
  f.readHook = file => file === group + '/nested/cgroup.procs' ? '711000\n' : undefined;
  const residual = await observer.observe('controller');
  assert.deepEqual([residual.outcome, residual.exitVerified, residual.groupState], ['present', false, 'populated']);
  for (const errorCode of ['EACCES', 'EIO']) {
    f.readHook = file => {
      if (file === group + '/nested/cgroup.procs') throw Object.assign(new Error('private fixture text'), { code: errorCode });
    };
    const unreadable = await observer.observe('controller');
    assert.deepEqual([unreadable.outcome, unreadable.exitVerified, unreadable.groupFailure], ['unverified', false, errorCode]);
    assert.equal(JSON.stringify(unreadable).includes('private fixture text'), false);
  }
  f.listHook = null;
  f.readHook = file => file.endsWith('/mountinfo') ? '' : undefined;
  const hierarchy = await observer.observe('controller');
  assert.deepEqual([hierarchy.outcome, hierarchy.exitVerified, hierarchy.groupFailure], ['unverified', false, 'UNVERIFIED']);
  f.readHook = file => file === group + '/cgroup.events' ? 'populated 1\n' : undefined;
  const changed = await observer.observe('controller');
  assert.deepEqual([changed.exitVerified, changed.populated, changed.code], [false, 1, 'WORKER_SYSTEMD_SNAPSHOT_CHANGED']);
  f.readHook = null;
  state.props.InvocationID = 'f'.repeat(32);
  const replacement = await observer.observe('controller');
  assert.deepEqual([replacement.outcome, replacement.exitVerified, replacement.code], ['unverified', false, 'WORKER_SYSTEMD_GENERATION_CHANGED']);
  assert.ok(f.calls.every(c => c.args[1] === 'show' && c.args[2] === expected.unit));
});

test('native exit observer can verify the pinned role after owner exit, but refuses manifest drift', async t => {
  const { spawn } = require('node:child_process'), { once } = require('node:events');
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  const exit = once(child, 'exit');
  t.after(async () => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM'); await exit; });
  await once(child, 'spawn');
  const { f, observer, write } = await exitObserverFixture(t, await processIdentity(child.pid));
  child.kill('SIGTERM'); await exit;
  const state = f.state.get(f.entries.controller.unit);
  state.alive = false;
  Object.assign(state.props, { ActiveState: 'inactive', SubState: 'dead', MainPID: '0' });
  assert.equal((await observer.observe('controller')).exitVerified, true);
  const manifest = await f.registry.read('native-product-v1.json');
  await write('native-product-v1.json', { ...manifest, capabilityHash: 'b'.repeat(64) });
  const refused = await observer.observe('controller');
  assert.deepEqual([refused.outcome, refused.exitVerified, refused.code], ['unverified', false, 'WORKER_SYSTEMD_SCOPE_REFUSED']);
  assert.equal(f.calls.length, 2);
});

test('native exit observer discards timed-out work before dispatching a late show', async t => {
  const { f, observer } = await exitObserverFixture(t);
  let release, unblock;
  const held = new Promise(resolve => { release = resolve; });
  const entered = new Promise(resolve => { unblock = resolve; });
  f.readHook = async file => {
    if (!file.endsWith('/boot_id')) return;
    unblock(); await held;
  };
  const pending = observer.observe('controller');
  await entered;
  const timedOut = await pending;
  assert.equal(timedOut.code, 'WORKER_SYSTEMD_TIMEOUT');
  assert.equal(timedOut.exitVerified, false);
  release();
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(f.calls.length, 0);
});

test('native driver: rejects forged registries and disables stop before any native access by default', async t => {
  assert.throws(() => createSystemdInstanceDriver({ registry: { inspect() {} } }), /OPTIONS_INVALID/);
  const f = await fixture(t), d = f.driver();
  await assert.rejects(d.stop(f.entries.worker.observed), /STOP_DISABLED/); assert.equal(f.calls.length, 0);
});

test('native driver: staged self observation permits only exact registered guard reads; self stop always refuses before native access', async t => {
  for (const hierarchy of ['systemd-v1', 'unified-v2']) {
    const f = await fixture(t, hierarchy, 'guard'), expected = f.entries.guard.observed;
    await assert.rejects(f.driver().inspect(expected), /SCOPE_REFUSED/);
    const d = f.driver({ guardSelfObservation: true, allowStop: true });
    assert.equal((await d.inspect(expected)).processAlive, true);
    const before = f.calls.length; await assert.rejects(d.stop(expected), /SELF_STOP_REFUSED/);
    assert.equal(f.calls.length, before);
    f.readHook = file => file === '/proc/self/cgroup' ? f.groupText(expected.controlGroup + '/child') : undefined;
    await assert.rejects(d.inspect(expected), /GROUP_OVERLAP/);
  }
  const f = await fixture(t, 'systemd-v1', 'worker');
  await assert.rejects(f.driver({ guardSelfObservation: true }).inspect(f.entries.worker.observed), /SCOPE_REFUSED/);
});

for (const hierarchy of ['systemd-v1', 'unified-v2']) test(`native driver: ${hierarchy} live identity snapshots tolerate changing CPU ticks`, async t => {
  const f = await fixture(t, hierarchy), result = await f.driver().inspect(f.entries.worker.observed);
  assert.deepEqual(result.unit, f.entries.worker.observed); assert.equal(result.processAlive, true);
  assert.equal(result.groupEmpty, false); assert.equal(f.calls.length, 2);
  assert.ok(f.calls.every(c => c.args[1] === 'show'));
});

test('native driver: native-shaped responses integrate with the registry manager and retire one exact generation', async t => {
  const f = await fixture(t), manager = f.native(), lease = await manager.acquire(f.generations());
  assert.equal((await manager.stop('worker', lease)).verified, true);
  assert.equal((await manager.finish(lease, { verified: true })).released, true);
  assert.equal((await f.registry.inspect()).entries.find(e => e.role === 'worker').state, 'retired');
  assert.deepEqual(f.calls.filter(c => c.args[1] === '--no-block').map(c => c.args),
    [['--user', '--no-block', 'stop', f.entries.worker.unit]]);
});

test('native driver: arbitrary, changed and foreign scope targets are rejected before querying systemd', async t => {
  const f = await fixture(t), expected = f.entries.worker.observed;
  for (const value of [{ ...expected, unit: 'localbridge.service' }, { ...expected, invocationId: 'f'.repeat(32) },
    { ...expected, controlGroup: '/foreign/' + expected.unit }]) {
    await assert.rejects(f.driver().inspect(value), /SCOPE_REFUSED/);
  }
  assert.equal(f.calls.length, 0);
});

test('native driver: changed workspace inode and excessive guard budgets refuse native access', async t => {
  const f = await fixture(t), root = f.context.workspace.root;
  await fs.rename(root, root + '-old'); await fs.mkdir(root, { mode: 0o700 });
  await assert.rejects(f.driver().inspect(f.entries.worker.observed), /ROOT_CHANGED/);
  assert.equal(f.calls.length, 0);
  const g = await fixture(t); g.state.get(g.entries.guard.unit).props.RuntimeMaxUSec = '30min';
  await assert.rejects(g.driver().inspect(g.entries.guard.observed), /POLICY_UNVERIFIED/);
});

for (const key of ['InvocationID', 'MainPID', 'ControlGroup']) test(`native driver: refuses replacement ${key}`, async t => {
  const f = await fixture(t), p = f.state.get(f.entries.worker.unit).props;
  p[key] = key === 'InvocationID' ? 'f'.repeat(32) : key === 'MainPID' ? '720000' : '/other/' + p.Id;
  await assert.rejects(f.driver().inspect(f.entries.worker.observed), /GENERATION_CHANGED/);
  assert.ok(f.calls.every(c => c.args[1] === 'show'));
});

test('native driver: insecure service policy, infinite runtime and dependency coupling refuse actions', async t => {
  for (const [key, value] of [['KillMode', 'process'], ['SendSIGKILL', 'no'], ['Restart', 'always'], ['NoNewPrivileges', 'no'],
    ['RuntimeMaxUSec', 'infinity'], ['TimeoutStopUSec', '1min'], ['UMask', '0002'], ['Transient', 'no'],
    ['BindsTo', 'localbridge.service'], ['Requires', 'localbridge.service']]) {
    const f = await fixture(t); f.state.get(f.entries.worker.unit).props[key] = value;
    await assert.rejects(f.driver().inspect(f.entries.worker.observed), /POLICY_UNVERIFIED/);
    assert.ok(f.calls.every(c => c.args[1] === 'show'));
  }
});

test('native driver: the real v245 implicit root-slice Requires is allowed but extra dependencies are refused', async t => {
  const f = await fixture(t), e = f.entries.worker.observed;
  f.state.get(e.unit).props.Requires = '-.slice basic.target';
  assert.equal((await f.driver().inspect(e)).processAlive, true);
  const g = await fixture(t), other = g.entries.worker.observed;
  g.state.get(other.unit).props.Requires = '-.slice basic.target localbridge.service';
  await assert.rejects(g.driver().inspect(other), /POLICY_UNVERIFIED/);
  assert.ok(g.calls.every(c => c.args[1] === 'show'));
});

test('native driver: boot changes, PID reuse, foreign UID, hierarchy and overlapping own group fail closed', async t => {
  for (const mode of ['boot', 'ticks', 'uid', 'hierarchy', 'overlap']) {
    const f = await fixture(t), e = f.entries.worker.observed;
    f.readHook = file => {
      if (mode === 'boot' && file.endsWith('boot_id')) return crypto.randomUUID();
      if (mode === 'ticks' && file === `/proc/${e.processIdentity.pid}/stat`) return f.stat(e.processIdentity.pid, '999');
      if (mode === 'uid' && file.endsWith('/status')) return 'Uid:\t0\t0\t0\t0\n';
      if (mode === 'hierarchy' && file === `/proc/${e.processIdentity.pid}/cgroup`) return `0::${e.controlGroup}\n`;
      if (mode === 'overlap' && file === '/proc/self/cgroup') return f.groupText(e.controlGroup + '/child');
    };
    await assert.rejects(f.driver().inspect(e), /BOOT_CHANGED|PROCESS_CHANGED|GROUP_OVERLAP/);
  }
});

test('native driver: stop needs an active lease owned by this process and selected generation', async t => {
  const f = await fixture(t), driver = f.driver({ allowStop: true });
  await assert.rejects(driver.stop(f.entries.worker.observed), /LEASE_REQUIRED/);
  const manager = f.native(), lease = await manager.acquire(f.generations());
  await assert.rejects(driver.stop(f.entries.worker.observed, { leaseId: lease.leaseId,
    generations: { ...f.generations(), worker: crypto.randomUUID() } }), /LEASE_REQUIRED/);
  assert.equal(f.calls.filter(c => c.args[1] === '--no-block').length, 0);
  await manager.finish(lease, { verified: true });
});

test('native driver: accepted stop with remaining descendants quarantines the manager lease', async t => {
  const f = await fixture(t); f.afterStop = s => { s.alive = false; s.residual = true; s.props.MainPID = '0'; s.props.ActiveState = 'deactivating'; };
  const manager = f.native(), lease = await manager.acquire(f.generations());
  await assert.rejects(manager.stop('worker', lease), /ACTION_UNCERTAIN/);
  assert.deepEqual(await manager.finish(lease, { verified: true }), { quarantined: true, released: false });
  assert.equal(f.calls.filter(c => c.args[1] === '--no-block').length, 1);
});

test('native driver: original matched unit with dead main PID and residual children can be cleaned, never reported empty', async t => {
  const f = await fixture(t), s = f.state.get(f.entries.worker.unit); s.alive = false; s.residual = true; s.props.MainPID = '0';
  const result = await f.driver().inspect(f.entries.worker.observed);
  assert.equal(result.residual, true); assert.equal(result.processAlive, false); assert.equal(result.groupEmpty, false);
  const manager = f.native(), lease = await manager.acquire(f.generations());
  await manager.stop('worker', lease); await manager.finish(lease, { verified: true });
});

test('native driver: unknown or unreadable group membership and missing process files are not proof of empty groups', async t => {
  for (const mode of ['mount', 'denied', 'missing-procs']) {
    const f = await fixture(t), e = f.entries.worker.observed, groupDir = f.mount + e.controlGroup;
    const s = f.state.get(e.unit); s.alive = false; s.props.MainPID = '0';
    f.readHook = file => {
      if (mode === 'mount' && file.endsWith('mountinfo')) return '';
      if (file === groupDir + '/cgroup.procs') {
        if (mode === 'denied') throw Object.assign(new Error('private-sensitive-output'), { code: 'EACCES' });
        if (mode === 'missing-procs') return missing();
      }
    };
    await assert.rejects(f.driver().inspect(e), e => /^WORKER_SYSTEMD_/.test(e.message) && !e.message.includes('private-sensitive'));
  }
});

test('native driver: checks descendant groups instead of trusting an empty parent cgroup.procs', async t => {
  const f = await fixture(t), e = f.entries.worker.observed, s = f.state.get(e.unit), dir = f.mount + e.controlGroup;
  s.alive = false; s.props.MainPID = '0';
  f.listHook = current => current === dir ? [{ name: 'nested', isDirectory: () => true, isSymbolicLink: () => false }] : undefined;
  f.readHook = file => file === dir + '/nested/cgroup.procs' ? '710999\n' : undefined;
  const result = await f.driver().inspect(e); assert.equal(result.residual, true); assert.equal(result.groupEmpty, false);
});

test('native driver: a removed group only verifies absence inside a readable identified hierarchy', async t => {
  const f = await fixture(t), e = f.entries.worker.observed, s = f.state.get(e.unit), dir = f.mount + e.controlGroup;
  s.alive = false; s.exists = false; Object.assign(s.props, { LoadState: 'not-found', ActiveState: 'inactive', InvocationID: '', MainPID: '0', ControlGroup: '' });
  f.readHook = file => { if (file === dir + '/cgroup.procs') return missing(); };
  f.listHook = current => { if (current === dir) return missing(); };
  const result = await f.driver().inspect(e); assert.equal(result.unit, null); assert.equal(result.groupEmpty, true);
  assert.equal(result.evidence, 'registered-identity-and-native-absence');
});

test('native driver: inactive cleared InvocationID requires old process gone and old group empty', async t => {
  const f = await fixture(t), e = f.entries.worker.observed, s = f.state.get(e.unit);
  s.alive = false; Object.assign(s.props, { ActiveState: 'inactive', InvocationID: '', MainPID: '0', ControlGroup: '' });
  assert.equal((await f.driver().inspect(e)).unit, null);
  s.residual = true;
  await assert.rejects(f.driver().inspect(e), /GENERATION_CHANGED/);
  assert.ok(f.calls.every(c => c.args[1] === 'show'));
});

test('native driver: a matching InvocationID without a manager cgroup cannot authorize a residual stop', async t => {
  const f = await fixture(t), e = f.entries.worker.observed, state = f.state.get(e.unit);
  const manager = f.native(), lease = await manager.acquire(f.generations());
  state.alive = false; state.residual = true;
  Object.assign(state.props, { ActiveState: 'failed', MainPID: '0', ControlGroup: '' });
  await assert.rejects(f.driver().inspect(e), { code: 'WORKER_SYSTEMD_GROUP_UNVERIFIED' });
  await assert.rejects(manager.stop('worker', lease), /GROUP_UNVERIFIED|ACTION_UNCERTAIN/);
  assert.ok(f.calls.every(c => c.args[1] === 'show'));
});

test('native driver: changed snapshot and duplicate native properties do not permit a stop', async t => {
  for (const mode of ['changed', 'duplicate', 'failed']) {
    const f = await fixture(t), e = f.entries.worker.observed;
    if (mode === 'changed') f.afterShow = s => { s.props.InvocationID = 'e'.repeat(32); };
    if (mode === 'duplicate') { const command = f.command; f.command = async (...args) => { const r = await command(...args); return { ...r, stdout: r.stdout + 'Transient=yes\n' }; }; }
    if (mode === 'failed') f.command = async () => { throw new Error('secret stderr'); };
    await assert.rejects(f.driver().inspect(e), e => /^WORKER_SYSTEMD_/.test(e.message) && !e.message.includes('secret'));
  }
});

test('native driver: a delayed inspection cannot enqueue stop after its own total deadline', async t => {
  const f = await fixture(t), manager = f.native(), lease = await manager.acquire(f.generations());
  const original = f.readText; let delayed = false;
  const driver = f.driver({ allowStop: true, readText: async file => {
    if (!delayed && file === '/proc/self/cgroup') { delayed = true; await new Promise(resolve => setTimeout(resolve, 1050)); }
    return original(file);
  } });
  await assert.rejects(driver.stop(f.entries.worker.observed, { leaseId: lease.leaseId, generations: f.generations() }), /TIMEOUT/);
  assert.equal(f.calls.filter(c => c.args[1] === '--no-block').length, 0);
  await manager.finish(lease, { verified: true });
});

test('native driver: stop transport failure is uncertain, sanitized, and cannot release or repeat the manager lease', async t => {
  const f = await fixture(t), command = f.command;
  const driver = f.driver({ allowStop: true, command: async (...args) => {
    if (args[1][1] === '--no-block') { f.calls.push({ args: args[1] }); throw new Error('secret-native-error'); }
    return command(...args);
  } });
  const manager = createInstanceManager({ registry: f.registry, driver }), lease = await manager.acquire(f.generations());
  assert.equal(manager.evidence, 'native-adapter-unaccepted');
  await assert.rejects(manager.stop('worker', lease), /ACTION_UNCERTAIN/);
  await assert.rejects(manager.stop('controller', lease), /ACTION_UNCERTAIN/);
  assert.deepEqual(await manager.finish(lease, { verified: true }), { quarantined: true, released: false });
  assert.equal(f.calls.filter(c => c.args[1] === '--no-block').length, 1);
});

test('native driver: staged guard policy verifies notify-only identity and bounded startup without changing default queries', async t => {
  for (const hierarchy of ['systemd-v1', 'unified-v2']) {
    const f = await fixture(t, hierarchy), expected = f.entries.guard.observed;
    const props = f.state.get(expected.unit).props;
    Object.assign(props, { Type: 'notify', NotifyAccess: 'main', TimeoutStartUSec: '30min 5s' });
    assert.equal((await f.driver({ stagedGuardPolicy: true }).inspect(expected)).processAlive, true);
    assert.ok(f.calls.every(c => ['Type', 'NotifyAccess', 'TimeoutStartUSec'].every(k => c.args.includes(k))));
    f.calls.length = 0; await f.driver().inspect(expected);
    assert.ok(f.calls.every(c => !c.args.includes('NotifyAccess')));
    f.calls.length = 0; await f.driver({ stagedGuardPolicy: true }).inspect(f.entries.worker.observed);
    assert.ok(f.calls.every(c => !c.args.includes('NotifyAccess')));
  }
});
test('native driver: invalid staged guard type, notify access, startup bounds and missing properties fail before stop', async t => {
  const f = await fixture(t), expected = f.entries.guard.observed, props = f.state.get(expected.unit).props;
  const original = { ...props, Type: 'notify', NotifyAccess: 'main', TimeoutStartUSec: '1min 5s' };
  for (const [key, value] of [['Type', 'simple'], ['NotifyAccess', 'all'], ['NotifyAccess', 'none'],
    ['TimeoutStartUSec', 'infinity'], ['TimeoutStartUSec', '0'], ['TimeoutStartUSec', '30min 6s'],
    ['TimeoutStartUSec', '18446744073709551615'], ['Type', undefined]]) {
    Object.assign(props, original); if (value === undefined) delete props[key]; else props[key] = value;
    await assert.rejects(f.driver({ stagedGuardPolicy: true, allowStop: true }).stop(expected), /(?:POLICY|UNIT)_UNVERIFIED/);
  }
  assert.equal(f.calls.some(c => c.args.includes('stop')), false);
  assert.throws(() => f.driver({ stagedGuardPolicy: 'true' }), /OPTIONS_INVALID/);
});
test('native driver: staged notify fields changing between reads invalidate an otherwise matched generation', async t => {
  const f = await fixture(t), expected = f.entries.guard.observed;
  Object.assign(f.state.get(expected.unit).props, { Type: 'notify', NotifyAccess: 'main', TimeoutStartUSec: '1min 5s' });
  f.afterShow = s => { s.props.NotifyAccess = s.props.NotifyAccess === 'main' ? 'all' : 'main'; };
  await assert.rejects(f.driver({ stagedGuardPolicy: true }).inspect(expected), /SNAPSHOT_CHANGED/);
  assert.equal(f.calls.some(c => c.args.includes('stop')), false);
});

async function activationFixture(t) {
  const f = await fixture(t), sample = { wallMs: Date.now(), monotonicUs: '1000000000' };
  const { createActivationAnchor } = require('../src/worker-activation.cjs');
  const anchor = createActivationAnchor(f.context, sample), launchId = crypto.randomUUID();
  const self = await processIdentity();
  const owner = { version: 2, mode: 'staged-guard', launchId, context: f.registry.context, clockAnchor: anchor,
    owner: { pid: self.pid, bootId: self.bootId, startTime: self.startTime } };
  await fs.writeFile(path.join(f.directory, 'launch-owner.json'), JSON.stringify(owner), { mode: 0o600 });
  await fs.writeFile(path.join(f.directory, 'launch-status.json'), JSON.stringify({ version: 2, mode: 'staged-guard',
    launchId, phase: 'starting', generations: f.generations() }), { mode: 0o600 });
  const left = Date.parse(f.context.deadline) - sample.wallMs;
  for (const role of ROLES) Object.assign(f.state.get(f.entries[role].unit).props, {
    Type: role === 'guard' ? 'notify' : 'exec', NotifyAccess: role === 'guard' ? 'main' : 'none', SubState: 'running',
    InactiveExitTimestampMonotonic: sample.monotonicUs, ActiveEnterTimestampMonotonic: sample.monotonicUs,
    RuntimeMaxUSec: role === 'guard' ? '1min' : left + 'ms', TimeoutStartUSec: (left + 5000) + 'ms' });
  return { ...f, sample, owner, driver: f.driver({ stagedGuardPolicy: true, activationClock: () => sample }) };
}
test('native activation: bound manager timing verifies running roles and guard standby without unit actions', async t => {
  const f = await activationFixture(t);
  for (const role of ROLES) assert.equal((await f.driver.verifyActivation(f.entries[role].observed)).phaseVerified, true);
  Object.assign(f.state.get(f.entries.guard.unit).props, { ActiveState: 'activating', SubState: 'start', ActiveEnterTimestampMonotonic: '0' });
  assert.equal((await f.driver.verifyActivation(f.entries.guard.observed, { phase: 'standby' })).phase, 'standby');
  assert.equal(f.calls.some(c => c.args.includes('stop')), false);
});
test('native activation: default path is inert; missing original anchor and changed owner never reanchor', async t => {
  const f = await activationFixture(t);
  await assert.rejects(f.native().acquire(f.generations()), /STARTUP_INCOMPLETE/);
  const before = f.calls.length;
  await assert.rejects(createSystemdInstanceDriver({ registry: f.registry }).verifyActivation(f.entries.worker.observed), /DISABLED/);
  assert.equal(f.calls.length, before);
  await f.driver.verifyActivation(f.entries.worker.observed);
  await fs.writeFile(path.join(f.directory, 'launch-owner.json'), JSON.stringify({ ...f.owner, clockAnchor: undefined }));
  await assert.rejects(f.driver.verifyActivation(f.entries.worker.observed), /SCOPE_CHANGED/);
  const other = createSystemdInstanceDriver({ registry: f.registry, stagedGuardPolicy: true,
    command: f.command, readText: f.readText, readdir: f.readdir, activationClock: () => f.sample });
  await assert.rejects(other.verifyActivation(f.entries.worker.observed), /ANCHOR_INVALID/);
});
test('native activation: a late actual activation exceeds the original grant even with a finite runtime', async t => {
  const f = await activationFixture(t); f.sample.wallMs += 20000; f.sample.monotonicUs = '1020000000';
  f.state.get(f.entries.worker.unit).props.ActiveEnterTimestampMonotonic = f.sample.monotonicUs;
  await assert.rejects(f.driver.verifyActivation(f.entries.worker.observed), /DEADLINE_MISMATCH/);
  assert.equal(f.calls.some(c => c.args.includes('stop')), false);
});
test('native activation: changed activation timestamps and scope refuse rather than returning an earlier successful snapshot', async t => {
  const f = await activationFixture(t); let activationQueries = 0;
  const original = f.command;
  const d = createSystemdInstanceDriver({ registry: f.registry, stagedGuardPolicy: true, readText: f.readText, readdir: f.readdir,
    activationClock: () => f.sample, command: async (...args) => {
      const result = await original(...args);
      if (args[1].includes('ActiveEnterTimestampMonotonic') && ++activationQueries === 1)
        f.state.get(f.entries.worker.unit).props.ActiveEnterTimestampMonotonic = '999999999';
      return result;
    } });
  await assert.rejects(d.verifyActivation(f.entries.worker.observed), /SNAPSHOT_CHANGED/);
});
test('native activation: expired readiness checks do not disable ordinary native cleanup inspection', async t => {
  const f = await activationFixture(t); f.sample.wallMs = Date.parse(f.context.deadline); f.sample.monotonicUs = '1060000000';
  await assert.rejects(f.driver.verifyActivation(f.entries.worker.observed), /EXPIRED/);
  assert.equal((await f.driver.inspect(f.entries.worker.observed)).processAlive, true);
  assert.equal(f.calls.some(c => c.args.includes('stop')), false);
});

test('native activation: a replaced or absent original owner cannot authorize a new activation check', async t => {
  const f = await activationFixture(t);
  await fs.writeFile(path.join(f.directory, 'launch-owner.json'), JSON.stringify({ ...f.owner,
    owner: { ...f.owner.owner, startTime: '0' } }));
  await assert.rejects(f.driver.verifyActivation(f.entries.worker.observed), /SCOPE_CHANGED/);
  assert.equal(f.calls.length, 0);
});

test('native activation: wrong clock boot and mismatched launch generation refuse before manager queries', async t => {
  const f = await activationFixture(t);
  await fs.writeFile(path.join(f.directory, 'launch-owner.json'), JSON.stringify({ ...f.owner,
    clockAnchor: { ...f.owner.clockAnchor, bootId: crypto.randomUUID() } }));
  await assert.rejects(f.driver.verifyActivation(f.entries.worker.observed), /ANCHOR_INVALID/);
  assert.equal(f.calls.length, 0);
  await fs.writeFile(path.join(f.directory, 'launch-owner.json'), JSON.stringify(f.owner));
  await fs.writeFile(path.join(f.directory, 'launch-status.json'), JSON.stringify({ version: 2, mode: 'staged-guard',
    launchId: f.owner.launchId, phase: 'starting', generations: { ...f.generations(), worker: crypto.randomUUID() } }));
  await assert.rejects(f.driver.verifyActivation(f.entries.worker.observed), /SCOPE_CHANGED/);
  assert.equal(f.calls.length, 0);
});
test('native activation: actual owner exit during timing queries invalidates the response without stopping units', async t => {
  const { fork } = require('node:child_process');
  const f = await activationFixture(t), child = fork(path.join(__dirname, 'fixtures/worker-launch-role.cjs'), [],
    { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  const exited = new Promise(resolve => child.once('exit', resolve));
  t.after(async () => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exited; });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('OWNER_FIXTURE_TIMEOUT')), 3000);
    child.once('message', () => { clearTimeout(timer); resolve(); });
  });
  const identity = await processIdentity(child.pid);
  await fs.writeFile(path.join(f.directory, 'launch-owner.json'), JSON.stringify({ ...f.owner,
    owner: { pid: identity.pid, bootId: identity.bootId, startTime: identity.startTime } }));
  let killed = false;
  const d = createSystemdInstanceDriver({ registry: f.registry, stagedGuardPolicy: true, readText: f.readText,
    readdir: f.readdir, activationClock: () => f.sample, command: async (...args) => {
      const result = await f.command(...args);
      if (!killed && args[1].includes('ActiveEnterTimestampMonotonic')) { killed = true; child.kill('SIGKILL'); await exited; }
      return result;
    } });
  await assert.rejects(d.verifyActivation(f.entries.worker.observed), /(?:SCOPE_CHANGED|UNVERIFIED)/);
  assert.equal(killed, true); assert.equal(f.calls.some(c => c.args.includes('stop')), false);
});

// Collection compatibility research only: 本机 injected observations, EV-02/EV-04.
// A collected unit name alone cannot prove the original generation exited.
test('collection evidence: v1/v2 require original process absence and independently readable empty groups', async t => {
  for (const hierarchy of ['systemd-v1', 'unified-v2']) {
    for (const scenario of ['absent', 'live-process', 'residual-group', 'unreadable-hierarchy', 'replacement']) {
      await t.test(hierarchy + '/' + scenario, async t => {
        const f = await fixture(t, hierarchy), e = f.entries.worker.observed, state = f.state.get(e.unit);
        state.alive = false; state.exists = false;
        Object.assign(state.props, { LoadState: 'not-found', ActiveState: 'inactive', InvocationID: '', MainPID: '0', ControlGroup: '' });
        if (scenario === 'live-process') state.alive = true;
        if (scenario === 'residual-group') state.residual = true;
        if (scenario === 'unreadable-hierarchy') f.readHook = file => file.endsWith('/mountinfo') ? '' : undefined;
        if (scenario === 'replacement') {
          state.exists = true;
          Object.assign(state.props, { LoadState: 'loaded', ActiveState: 'active', InvocationID: 'f'.repeat(32), MainPID: '710999', ControlGroup: e.controlGroup });
        }
        const driver = f.driver();
        if (scenario === 'absent') {
          const result = await driver.inspect(e);
          assert.equal(result.unit, null);
          assert.equal(result.groupEmpty, true);
          assert.equal(result.lastInvocationId, e.invocationId);
        } else await assert.rejects(driver.inspect(e), error => /^WORKER_SYSTEMD_/.test(error.message));
        assert.ok(f.calls.every(c => c.args[1] === 'show'), 'collection inspection never submits a stop');
      });
    }
  }
});

// DEV-COLLECT terminal-branch compatibility. Evidence tier: 本机受控注入
// (injected systemctl/cgroup observations), NOT a real systemd terminal state.
// M3 real evidence (M-P2-NATIVE-GC-REAL-01) triggered only unit-collected (not-found);
// the unit-retained terminal state and ActiveState=failed were NOT observed there (R7).
test('DEV-COLLECT: collected and retained terminal branches both demand original PID/cgroup identity absence', async t => {
  for (const hierarchy of ['systemd-v1', 'unified-v2']) {
    for (const branch of ['unit-collected', 'unit-retained']) {
      await t.test(hierarchy + '/' + branch, async t => {
        const f = await fixture(t, hierarchy), e = f.entries.worker.observed, s = f.state.get(e.unit);
        s.alive = false; s.residual = false;
        if (branch === 'unit-collected') {
          s.exists = false;
          Object.assign(s.props, { LoadState: 'not-found', ActiveState: 'inactive', InvocationID: '', MainPID: '0', ControlGroup: '' });
        } else {
          Object.assign(s.props, { LoadState: 'loaded', ActiveState: 'failed', InvocationID: '', MainPID: '0', ControlGroup: '' });
        }
        const result = await f.driver().inspect(e);
        assert.equal(result.unit, null);
        assert.equal(result.groupEmpty, true);
        assert.equal(result.lastInvocationId, e.invocationId);
        assert.equal(result.evidence, branch === 'unit-collected' ? 'registered-identity-and-native-absence' : 'native-unit-and-empty-group');
        assert.ok(f.calls.every(c => c.args[1] === 'show'), 'terminal inspection never submits a stop');
      });
    }
  }
});

// NS1: a controlled exit after the first positive stat is an unstable sample,
// never proof of exit. The next independent inspection still checks manager,
// original process identity and every descendant cgroup before reporting gone.
for (const hierarchy of ['systemd-v1', 'unified-v2']) for (const point of ['status', 'cgroup', 'final-stat', 'final-zombie'])
  test('NS1: ' + hierarchy + ' exit during ' + point + ' is a read-only snapshot transition', async t => {
    const f = await fixture(t, hierarchy), expected = f.entries.worker.observed, state = f.state.get(expected.unit);
    const base = '/proc/' + expected.processIdentity.pid; let stats = 0, injected = false;
    f.readHook = file => {
      if (file === base + '/stat') stats++;
      if (injected || !(file === base + '/' + point || point.startsWith('final-') && file === base + '/stat' && stats === 2)) return;
      injected = true; state.alive = false; state.props.MainPID = '0'; state.props.ActiveState = 'inactive';
      if (point === 'final-zombie') return f.stat(expected.processIdentity.pid, expected.processIdentity.startTime).replace(') S ', ') Z ');
      return missing();
    };
    const driver = f.driver();
    await assert.rejects(driver.inspect(expected), { code: 'WORKER_SYSTEMD_SNAPSHOT_CHANGED' });
    assert.equal(injected, true); assert.equal(stats, point.startsWith('final-') ? 2 : 1, 'no internal retry');
    state.residual = true;
    const residual = await driver.inspect(expected);
    assert.equal(residual.residual, true); assert.equal(residual.groupEmpty, false, 'a proc transition never proves group exit');
    state.residual = false;
    const gone = await driver.inspect(expected); assert.equal(gone.unit, null); assert.equal(gone.groupEmpty, true);
    assert.equal(gone.lastInvocationId, expected.invocationId);
    state.props.InvocationID = 'f'.repeat(32);
    await assert.rejects(driver.inspect(expected), /GENERATION_CHANGED/);
    assert.ok(f.calls.every(c => c.args[1] === 'show'), 'observation cannot submit a stop');
  });
for (const point of ['status', 'cgroup', 'stat']) for (const code of ['EACCES', 'EIO'])
  test('NS1: ' + point + '/' + code + ' remains fatal after a positive stat', async t => {
    const f = await fixture(t), expected = f.entries.worker.observed, base = '/proc/' + expected.processIdentity.pid; let stats = 0;
    f.readHook = file => {
      if (file === base + '/stat') stats++;
      if (file === base + '/' + point && (point !== 'stat' || stats === 2)) throw Object.assign(new Error('private fixture exception'), { code });
    };
    await assert.rejects(f.driver().inspect(expected), { code: 'WORKER_SYSTEMD_UNVERIFIED' });
    assert.ok(f.calls.every(c => c.args[1] === 'show'));
  });
test('NS1: PID reuse and malformed final stat remain fatal rather than becoming an exit transition', async t => {
  for (const change of ['reuse', 'malformed']) {
    const f = await fixture(t), expected = f.entries.worker.observed; let stats = 0;
    f.readHook = file => {
      if (file === '/proc/' + expected.processIdentity.pid + '/stat' && ++stats === 2)
        return change === 'reuse' ? f.stat(expected.processIdentity.pid, '999').replace(') S ', ') Z ') : 'invalid proc snapshot';
    };
    await assert.rejects(f.driver().inspect(expected), { code: 'WORKER_SYSTEMD_PROCESS_CHANGED' });
  }
});

for (const scenario of ['exiting', 'live', 'reused', 'missing', 'invalid-flags', 'foreign-group', 'v2-root']) {
  test(`NS1: cgroup membership during exit distinguishes ${scenario}`, async t => {
    const f = await fixture(t, scenario === 'v2-root' ? 'unified-v2' : 'systemd-v1');
    const expected = f.entries.controller.observed, { pid, startTime } = expected.processIdentity;
    const base = '/proc/' + pid;
    const state = f.state.get(expected.unit);
    let stats = 0;
    f.readHook = file => {
      if (file === base + '/cgroup') return f.groupText(scenario === 'foreign-group' ? f.ownGroup : '/');
      if (file !== base + '/stat' || ++stats !== 2) return;
      if (scenario === 'missing') return missing();
      const flags = scenario === 'live' ? '0' : scenario === 'invalid-flags' ? '4294967300' : '4';
      return `${pid} (controller) S 1 1 1 0 -1 ${flags} ${Array(12).fill('1').join(' ')} ${scenario === 'reused' ? '999' : startTime} 0\n`;
    };
    const driver = f.driver();
    await assert.rejects(driver.inspect(expected), {
      code: scenario === 'exiting' ? 'WORKER_SYSTEMD_SNAPSHOT_CHANGED' : 'WORKER_SYSTEMD_PROCESS_CHANGED'
    });
    if (scenario === 'exiting') {
      assert.equal(stats, 2);
      f.readHook = null;
      state.alive = false; state.residual = true;
      Object.assign(state.props, { MainPID: '0', ActiveState: 'inactive' });
      assert.equal((await driver.inspect(expected)).groupEmpty, false);
      state.residual = false;
      assert.equal((await driver.inspect(expected)).unit, null);
    }
    assert.ok(f.calls.every(c => c.args[1] === 'show'));
  });
}

test('NS1: a rejected UID cannot be hidden by a later disappearing cgroup file', async t => {
  const f = await fixture(t), expected = f.entries.worker.observed, base = '/proc/' + expected.processIdentity.pid;
  f.readHook = file => {
    if (file === base + '/status') return 'Uid: 0 0 0 0\n';
    if (file === base + '/cgroup') return missing();
  };
  await assert.rejects(f.driver().inspect(expected), { code: 'WORKER_SYSTEMD_PROCESS_CHANGED' });
});

test('NS9: ESRCH on initial /stat reports exited when group empty, and ESRCH after positive /stat classifies as SNAPSHOT_CHANGED', async t => {
  const esrch = () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; };
  {
    const f = await fixture(t), expected = f.entries.worker.observed, state = f.state.get(expected.unit);
    state.alive = false; state.props.MainPID = '0'; state.props.ActiveState = 'inactive';
    f.readHook = file => { if (file === '/proc/' + expected.processIdentity.pid + '/stat') return esrch(); };
    const res = await f.driver().inspect(expected);
    assert.equal(res.unit, null); assert.equal(res.groupEmpty, true);
  }
  for (const point of ['status', 'cgroup', 'final-stat']) {
    const f = await fixture(t), expected = f.entries.worker.observed, state = f.state.get(expected.unit);
    const base = '/proc/' + expected.processIdentity.pid; let stats = 0, injected = false;
    f.readHook = file => {
      if (file === base + '/stat') stats++;
      if (injected || !(file === base + '/' + point || point === 'final-stat' && file === base + '/stat' && stats === 2)) return;
      injected = true; state.alive = false; state.props.MainPID = '0'; state.props.ActiveState = 'inactive';
      return esrch();
    };
    await assert.rejects(f.driver().inspect(expected), { code: 'WORKER_SYSTEMD_SNAPSHOT_CHANGED' });
    assert.equal(injected, true);
    assert.equal(stats, point === 'final-stat' ? 2 : 1);
  }
});
