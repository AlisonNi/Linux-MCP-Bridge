'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { inspectWorkerDeployment, templatePolicy, parseGroups, parseUnit, main, UNITS, PROPERTIES, TEMPLATE } = require('../scripts/worker-deployment-check.cjs');
const execute = promisify(execFile);
const bootId = '12345678-1234-1234-1234-123456789abc';
const cg = role => '/user.slice/user-1000.slice/user@1000.service/' + role + '.service';
const raw = values => Object.entries(values).map(([key, value]) => key + '=' + value).join('\n');
function fixture({ active = false } = {}) {
  const calls = [], files = [], units = Object.fromEntries(Object.entries(UNITS).map(([role, id], index) => [id, {
    Id: id, LoadState: role === 'worker' && !active ? 'not-found' : 'loaded', ActiveState: active && role !== 'daemon' ? 'active' : 'inactive',
    MainPID: active && role !== 'daemon' ? String(100 + index) : '0', InvocationID: active ? String(index + 1).repeat(32) : '',
    ControlGroup: active && role !== 'daemon' ? cg(role) : '', KillMode: 'control-group', Restart: 'no', UnitFileState: role === 'worker' && !active ? '' : 'static',
    BindsTo: '', PartOf: '', Requires: '', NoNewPrivileges: 'yes', TimeoutStopUSec: '15s', RuntimeMaxUSec: role === 'worker' ? '30min' : 'infinity'
  }]));
  const counts = {};
  const options = { uid: 1000, readTemplate: () => fs.readFile(TEMPLATE, 'utf8'), command: async (exe, args, limits) => {
    calls.push([exe, ...args]); assert.equal(limits.timeout, 5000); assert.ok(limits.maxBuffer <= 65536);
    if (exe === '/usr/bin/loginctl') { assert.deepEqual(args, ['show-user', '1000', '-p', 'Linger', '--value']); return { stdout: 'no\n' }; }
    assert.equal(exe, '/usr/bin/systemctl'); assert.equal(args[0], '--user'); assert.equal(args[1], 'show');
    assert.ok(Object.values(UNITS).includes(args[2]));
    assert.deepEqual(args.slice(3), PROPERTIES.flatMap(name => ['-p', name]));
    return { stdout: raw(units[args[2]]) };
  }, readText: async file => {
    files.push(file); counts[file] = (counts[file] || 0) + 1;
    if (file === '/proc/sys/kernel/random/boot_id') return bootId;
    if (file === '/proc/self/cgroup') return '0::/user.slice/session.scope\n1:name=systemd:/user.slice/session.scope\n2:memory:/user.slice/session.scope';
    const match = /^\/proc\/(100|102)\/(stat|status|cgroup)$/.exec(file); assert.ok(match, 'read outside the allowed process identity files');
    if (match[2] === 'status') return 'Name:\tfixture\nUid:\t1000\t1000\t1000\t1000\n';
    if (match[2] === 'cgroup') { const group = match[1] === '100' ? units[UNITS.controller].ControlGroup : units[UNITS.worker].ControlGroup;
      return '0::' + group + '\n1:name=systemd:' + group + '\n2:memory:/'; }
    const fields = Array(20).fill('0'); fields[0] = 'S'; fields[19] = '12345'; return match[1] + ' (fixture command) ' + fields.join(' ');
  } };
  return { units, options, calls, files, counts };
}

test('worker plan template preserves group cleanup, finite budget, manual activation and no controller coupling', async () => {
  const text = await fs.readFile(TEMPLATE, 'utf8'); assert.equal(templatePolicy(text).verified, true);
  for (const changed of [text.replace('KillMode=control-group', 'KillMode=process'), text.replace('Restart=no', 'Restart=always'),
    text.replace('RuntimeMaxSec=30min\n', ''), text + '\n[Install]\nWantedBy=default.target\n',
    text.replace('[Unit]', '[Unit]\nPartOf=localbridge.service'), text.replace('[Service]', '[Service]\nExecStop=/bin/true'),
    text.replace('NoNewPrivileges=yes', 'NoNewPrivileges=no'), text.replace('TimeoutStopSec=15', 'TimeoutStopSec=15\nTimeoutStopSec=0')])
    assert.throws(() => templatePolicy(changed), /WORKER_PLAN_TEMPLATE_INVALID/);
});

test('worker plan distinguishes v1, v2 and actual hybrid manager paths, ignoring memory hierarchy', () => {
  assert.equal(parseGroups('1:name=systemd:/a\n2:memory:/different').managerPath, '/a');
  assert.equal(parseGroups('0::/a').mode, 'v2');
  assert.equal(parseGroups('1:name=systemd:/a').mode, 'v1');
  const hybrid = parseGroups('0::/unified\n1:name=systemd:/manager');
  assert.equal(hybrid.mode, 'hybrid'); assert.equal(hybrid.managerPath, '/manager');
  for (const invalid of ['', '0::/a/../b', '0::/a\n0::/b', '1:name=systemd:/a\n2:name=systemd:/b', '0::/a/'])
    assert.throws(() => parseGroups(invalid), /WORKER_PLAN_CGROUP_INVALID/);
});

test('worker plan accepts a complete absent unit snapshot without inventing a live group or readiness', async () => {
  const env = fixture(); const report = await inspectWorkerDeployment(env.options);
  assert.equal(report.inspectionComplete, true); assert.equal(report.deploymentReady, false);
  assert.equal(report.units.worker.loadState, 'not-found'); assert.equal(report.units.controller.processVerified, false);
  assert.equal(report.groupSeparation.verified, false); assert.equal(report.host.cgroupMode, 'hybrid'); assert.equal(report.host.linger, 'no');
  assert.equal(env.calls.length, 4); assert.equal(env.files.length, 2); assert.equal(report.serviceActionsPerformed, false);
});

test('worker plan verifies stable PID and invocation membership, but separate running groups remain only a snapshot', async () => {
  const env = fixture({ active: true }); const report = await inspectWorkerDeployment(env.options);
  assert.equal(report.inspectionComplete, true); assert.equal(report.groupSeparation.verified, true);
  assert.equal(report.groupSeparation.survivalTested, false); assert.equal(report.groupSeparation.workerAttachmentVerified, false);
  assert.equal(report.units.worker.process.bootId, bootId); assert.equal(report.units.worker.process.startTicks, '12345');
  assert.equal(report.deploymentReady, false); assert.equal(env.calls.length, 6);
});

test('worker plan rejects equal or nested groups in either direction even when string paths differ', async () => {
  for (const [controller, worker] of [[cg('same'), cg('same')], [cg('controller'), cg('controller') + '/child'], [cg('worker') + '/child', cg('worker')]]) {
    const env = fixture({ active: true }); env.units[UNITS.controller].ControlGroup = controller; env.units[UNITS.worker].ControlGroup = worker;
    const report = await inspectWorkerDeployment(env.options); assert.equal(report.groupSeparation.code, 'CGROUPS_OVERLAP');
    assert.equal(report.groupSeparation.verified, false); assert.equal(report.deploymentReady, false);
  }
});

test('worker plan refuses PID reuse and unit invocation changes during a read', async () => {
  for (const kind of ['pid-reuse', 'invocation']) {
    const env = fixture({ active: true }), read = env.options.readText, command = env.options.command;
    if (kind === 'pid-reuse') env.options.readText = async file => {
      const value = await read(file); return file === '/proc/102/stat' && env.counts[file] > 1 ? value.replace('12345', '99999') : value;
    };
    else env.options.command = async (exe, args, limits) => {
      if (args[2] === UNITS.worker && env.calls.some(call => call[3] === UNITS.worker)) env.units[UNITS.worker].InvocationID = 'f'.repeat(32);
      return command(exe, args, limits);
    };
    const report = await inspectWorkerDeployment(env.options); assert.equal(report.units.worker.code, 'WORKER_PLAN_PROCESS_CHANGED');
    assert.equal(report.inspectionComplete, false); assert.equal(report.groupSeparation.verified, false);
  }
});

test('worker plan refuses wrong UID or manager membership instead of trusting a matching memory cgroup', async () => {
  for (const kind of ['uid', 'group']) {
    const env = fixture({ active: true }), read = env.options.readText;
    env.options.readText = async file => {
      if (kind === 'uid' && file === '/proc/102/status') return 'Uid:\t2000\t2000\t2000\t2000\n';
      if (kind === 'group' && file === '/proc/102/cgroup') return '1:name=systemd:/other\n2:memory:' + cg('worker');
      return read(file);
    };
    const report = await inspectWorkerDeployment(env.options); assert.equal(report.units.worker.code, 'WORKER_PLAN_PROCESS_UNVERIFIED');
    assert.equal(report.groupSeparation.verified, false);
  }
});

test('worker plan detects direct controller-stop coupling and weakened cgroup cleanup', async () => {
  for (const property of ['PartOf', 'BindsTo', 'Requires', 'KillMode']) {
    const env = fixture({ active: true }); env.units[UNITS.worker][property] = property === 'KillMode' ? 'process' : UNITS.controller;
    const report = await inspectWorkerDeployment(env.options);
    assert.equal(report.groupSeparation.code, property === 'KillMode' ? 'CGROUP_KILL_POLICY_UNVERIFIED' : 'WORKER_COUPLED_TO_CONTROLLER_STOP');
    assert.equal(report.groupSeparation.verified, false);
  }
});

test('worker plan handles known not-found exit1 but keeps unknown, duplicate and oversized state unverified', async () => {
  const env = fixture(), command = env.options.command;
  env.options.command = async (exe, args, limits) => {
    const result = await command(exe, args, limits);
    if (args[2] === UNITS.worker) throw Object.assign(new Error('PRIVATE_TOKEN_MARKER'), { code: 1, stdout: result.stdout });
    return result;
  };
  assert.equal((await inspectWorkerDeployment(env.options)).units.worker.code, 'UNIT_NOT_FOUND');
  for (const value of ['x'.repeat(65537), raw(env.units[UNITS.worker]) + '\nMainPID=99', raw({ ...env.units[UNITS.worker], Id: 'PRIVATE_TOKEN_MARKER' })])
    assert.throws(() => parseUnit(value, UNITS.worker));
  env.options.command = async () => { throw Object.assign(new Error('PRIVATE_TOKEN_MARKER'), { stderr: 'PRIVATE_TOKEN_MARKER', stdout: 'PRIVATE_TOKEN_MARKER' }); };
  const report = await inspectWorkerDeployment(env.options); assert.equal(report.inspectionComplete, false); assert.ok(!JSON.stringify(report).includes('PRIVATE_TOKEN_MARKER'));
});

test('worker plan invalid template refuses all host queries; malformed boot and linger never imply deployment readiness', async () => {
  let called = false;
  const result = await inspectWorkerDeployment({ readTemplate: async () => '[Install]\nWantedBy=default.target', command: async () => { called = true; } });
  assert.equal(result.code, 'WORKER_PLAN_TEMPLATE_INVALID'); assert.equal(called, false);
  for (const kind of ['boot', 'linger']) {
    const env = fixture(), read = env.options.readText, command = env.options.command;
    if (kind === 'boot') env.options.readText = file => file.endsWith('/boot_id') ? '-'.repeat(36) : read(file);
    else env.options.command = (exe, args, limits) => exe.endsWith('loginctl') ? { stdout: 'PRIVATE_UNKNOWN' } : command(exe, args, limits);
    const report = await inspectWorkerDeployment(env.options); assert.equal(report.code, 'WORKER_PLAN_HOST_UNVERIFIED'); assert.equal(report.deploymentReady, false);
  }
});

test('worker plan CLI help/invalid flags perform no inspection or echo of user-supplied secrets', async () => {
  let calls = 0; const output = [], options = { inspect: async () => { calls++; }, print: value => output.push(value), error: value => output.push(value) };
  assert.equal(await main(['--help'], options), 0);
  for (const args of [['--run'], ['--unit', 'PRIVATE_TOKEN_MARKER'], ['--check', 'PRIVATE_TOKEN_MARKER'], ['--help', 'PRIVATE_TOKEN_MARKER']])
    assert.equal(await main(args, options), 2);
  assert.equal(calls, 0); assert.ok(!output.join('\n').includes('PRIVATE_TOKEN_MARKER'));
  assert.equal(await main([], { ...options, inspect: async () => ({ inspectionComplete: true, deploymentReady: false }) }), 0);
  assert.equal(await main(['--check'], { ...options, inspect: async () => ({ inspectionComplete: false }) }), 2);
});

test('lb worker-plan routes only to the read-only reviewer and preserves invalid-input refusal', async () => {
  const result = await execute('/bin/bash', ['scripts/lb', 'worker-plan', '--help'], { timeout: 5000 }); assert.match(result.stdout, /Read-only fixed-unit/);
  await assert.rejects(execute('/bin/bash', ['scripts/lb', 'worker-plan', '--run', 'PRIVATE_TOKEN_MARKER'], { timeout: 5000 }), error => {
    assert.equal(error.code, 2); assert.ok(!error.stdout.includes('PRIVATE_TOKEN_MARKER')); assert.ok(!error.stderr.includes('PRIVATE_TOKEN_MARKER')); return true;
  });
});
