'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { dependencyPolicy, runDependencyCheck, cgroupLocations, ACK } = require('../scripts/dependency-check.cjs');
test('dependency acceptance only maps the reviewed BindsTo/After/manual restart policy', async () => {
  const template = await fs.readFile(path.resolve(__dirname, '../docs/examples/systemd/localbridge-funnel-dependency.conf.example'), 'utf8');
  assert.deepEqual(dependencyPolicy(template), { restart: 'no' });
  assert.deepEqual(dependencyPolicy('[Service]\nRestart=no\n[Unit]\nAfter=localbridge-tailscaled.service\nBindsTo=localbridge-tailscaled.service\n'), { restart: 'no' });
  for (const text of [template.replace('Restart=no', 'Restart=always'), template.replace('BindsTo=', 'Requires='),
    template.replace('After=localbridge-tailscaled.service', 'After=UNKNOWN.service'), template + '\n[Install]\nWantedBy=default.target\n',
    template + '\nExecStart=/PRIVATE_COMMAND\n', template.replace('Restart=no', 'Restart=no\nRestart=always')])
    assert.throws(() => dependencyPolicy(text), /DEPENDENCY_TEMPLATE_UNVERIFIED/);
});
test('dependency acceptance never starts a process without explicit local confirmation', async () => {
  let invoked = false;
  const result = await runDependencyCheck({ executeCommand: async () => { invoked = true; throw new Error('PRIVATE'); } });
  assert.equal(result.code, 'DEPENDENCY_CONFIRMATION_REQUIRED'); assert.equal(result.success, false);
  assert.equal(invoked, false); assert.equal(result.publicAccess, false);
});
test('dependency CLI help and invalid arguments never launch a trial or echo input', async () => {
  const exec = promisify(execFile), file = path.resolve(__dirname, '../scripts/dependency-check.cjs');
  assert.match((await exec(process.execPath, [file, '--help'])).stdout, /synthetic/);
  for (const args of [['PRIVATE_TOKEN'], ['--run']])
    await assert.rejects(exec(process.execPath, [file, ...args], { env: { ...process.env, LOCALBRIDGE_DEPENDENCY_ACK: '' } }), e => {
      assert.ok([1, 2].includes(e.code)); assert.doesNotMatch(e.stdout + e.stderr, /PRIVATE_TOKEN/); return true;
    });
});


test('cgroup verification resolves real v2 and hybrid systemd mount locations instead of assuming the root', () => {
  const group = '/user.slice/test.service';
  const mounts = '27 21 0:25 / /sys/fs/cgroup/unified rw - cgroup2 cgroup rw\n28 21 0:26 / /sys/fs/cgroup/systemd rw - cgroup cgroup rw,name=systemd\n29 21 0:27 / /sys/fs/cgroup/memory rw - cgroup cgroup rw,memory';
  assert.deepEqual(cgroupLocations(mounts, group), [
    { mount: '/sys/fs/cgroup/unified', directory: '/sys/fs/cgroup/unified/user.slice/test.service' },
    { mount: '/sys/fs/cgroup/systemd', directory: '/sys/fs/cgroup/systemd/user.slice/test.service' }]);
  assert.deepEqual(cgroupLocations('1 2 0:3 /user.slice /private/cgroup rw - cgroup2 cgroup rw', group), [
    { mount: '/private/cgroup', directory: '/private/cgroup/test.service' }]);
  assert.throws(() => cgroupLocations('', group), /CGROUP_UNVERIFIED/);
  assert.throws(() => cgroupLocations(mounts, '/user.slice/../unknown'), /CGROUP_UNVERIFIED/);
});


test('unavailable manager state is not treated as inactive and no unit is launched', async () => {
  const calls = [];
  const report = await runDependencyCheck({ ack: ACK, executeCommand: async (exe, args) => {
    calls.push(exe); throw new Error('PRIVATE_MANAGER_ERROR');
  } });
  assert.equal(report.success, false); assert.equal(report.code, 'DEPENDENCY_UNIT_STATE_UNAVAILABLE');
  assert.deepEqual(calls, ['systemctl']); assert.equal(report.cleanupVerified, true); assert.equal(report.fixtureRemoved, true);
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_MANAGER_ERROR/);
});

test('cleanup preserves a substituted fixture directory instead of deleting unknown files', async t => {
  let base, preserved;
  t.after(async () => { if (base) await fs.rm(base, { recursive: true, force: true }); if (preserved) await fs.rm(preserved, { recursive: true, force: true }); });
  const report = await runDependencyCheck({ ack: ACK, executeCommand: async (exe, args) => {
    if (exe === 'systemctl') return { stdout: 'LoadState=not-found\nActiveState=inactive\nMainPID=0\n' };
    assert.equal(exe, 'systemd-run'); base = args.at(-1); preserved = base + '.original';
    await fs.rename(base, preserved); await fs.mkdir(base, { mode: 0o700 }); await fs.writeFile(path.join(base, 'unknown.txt'), 'PRIVATE_FOREIGN');
    throw new Error('PRIVATE_START_FAILURE');
  } });
  assert.equal(report.success, false); assert.equal(report.code, 'DEPENDENCY_CLEANUP_UNVERIFIED');
  assert.equal(report.fixtureRemoved, false); assert.equal(report.fixtureDirectory, base);
  assert.equal(await fs.readFile(path.join(base, 'unknown.txt'), 'utf8'), 'PRIVATE_FOREIGN');
});

async function modeledManagedScenario(t, finishError = false, restoreError = false) {
  const { runBridge } = require('../src/bridge.cjs');
  const { randomUUID } = require('node:crypto');
  let bridge, base, state = null; const order = [], commands = [];
  t.after(async () => { await bridge?.stop(); if (base) await fs.rm(base, { recursive: true, force: true }); });
  const managedLifecycle = { unit: 'localbridge-tailscaled.service',
    bind: async () => { order.push('bind'); },
    stop: async () => { order.push('stop'); await bridge.stop(); state = null; },
    restore: async () => { order.push('restore'); if (restoreError) throw new Error('DEPENDENCY_RECOVERED_OWNER_UNVERIFIED'); },
    finish: async () => { order.push('finish'); if (finishError) throw new Error('PRIVATE_PARENT_FAILED');
      return { stopAttempts: 1, startAttempts: 1, restored: true, maintenanceLockReleased: true, parentState: 'verified-active' }; },
    status: async () => ({ stopAttempts: 1, startAttempts: 1, restored: false, maintenanceLockReleased: true, parentState: 'inactive' }) };
  const executeCommand = async (exe, args) => {
    commands.push([exe, ...args]);
    if (exe === 'systemd-run') {
      base = args.at(-1); const unit = args.find(x => x.startsWith('--unit=')).slice(7);
      assert.ok(args.includes('--property=BindsTo=localbridge-tailscaled.service'));
      bridge = await runBridge({ configPath: path.join(base, 'config.json'), auditPath: path.join(base, 'audit.jsonl'),
        statusPath: path.join(base, 'status.json'), port: 0, tunnel: false });
      state = { LoadState: 'loaded', ActiveState: 'active', MainPID: String(process.pid), InvocationID: randomUUID().replaceAll('-', ''),
        ControlGroup: '/modeled-no-real-systemd/' + unit, Restart: 'no' };
      return { stdout: '' };
    }
    assert.equal(exe, 'systemctl'); assert.ok(!args.includes('localbridge-tailscaled.service'), 'real parent must only use lifecycle callbacks');
    if (args[1] === 'stop') { await bridge.stop(); state = null; return { stdout: '' }; }
    assert.equal(args[1], 'show');
    return { stdout: Object.entries(state || { LoadState: 'not-found', ActiveState: 'inactive', MainPID: '0' }).map(([k, v]) => k + '=' + v).join('\n') };
  };
  const report = await runDependencyCheck({ ack: ACK, executeCommand, managedLifecycle });
  assert.deepEqual(order, ['bind', 'stop', 'restore', 'finish']);
  assert.equal(report.cleanupVerified, true); assert.equal(report.fixtureRemoved, true);
  assert.equal(report.mcpSnapshots.length, restoreError ? 1 : 2);
  if (!restoreError) {
    assert.notEqual(report.mcpSnapshots[0].runtimeInstanceId, report.mcpSnapshots[1].runtimeInstanceId);
    assert.equal(report.mcpSnapshots[0].sourceId, report.mcpSnapshots[1].sourceId);
  }
  return report;
}

test('managed scenario cooperates with lifecycle callbacks using real loopback MCP and a modeled manager', async t => {
  const report = await modeledManagedScenario(t);
  assert.equal(report.success, true); assert.equal(report.managedDaemon.restored, true);
});

test('local fixture cleanup does not mask a failed real-parent recovery result', async t => {
  const report = await modeledManagedScenario(t, true);
  assert.equal(report.success, false); assert.equal(report.code, 'DEPENDENCY_MANAGED_RECOVERY_UNVERIFIED');
  assert.equal(report.managedDaemon.parentState, 'inactive'); assert.equal(report.managedDaemon.restored, false);
});

test('synthetic runner refuses an arbitrary managed target before issuing any unit command', async () => {
  let called = false;
  const report = await runDependencyCheck({ ack: ACK, managedLifecycle: { unit: 'PRIVATE_OTHER.service' },
    executeCommand: async () => { called = true; } });
  assert.equal(report.code, 'DEPENDENCY_MANAGED_TARGET_INVALID'); assert.equal(called, false);
});


test('recovery cleanup failure retains the original managed step failure code', async t => {
  const report = await modeledManagedScenario(t, true, true);
  assert.equal(report.success, false); assert.equal(report.code, 'DEPENDENCY_MANAGED_RECOVERY_UNVERIFIED');
  assert.equal(report.failureCode, 'DEPENDENCY_RECOVERED_OWNER_UNVERIFIED');
  assert.equal(report.managedDaemon.parentState, 'inactive');
});
