'use strict';
const { mkTempDir } = require('../../scripts/lb-temp-root.cjs');
// Real private worker/RPC, injected systemctl/proc-cgroup view. No native units.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { openInstanceRegistry } = require('../../src/worker-instances.cjs');
const { createActivationAnchor, sampleClock } = require('../../src/worker-activation.cjs');
const { stagedUnitProperties } = require('../../src/worker-systemd-policy.cjs');
const { authorizationFingerprint } = require('../../src/worker-guard.cjs');
const { processIdentity, MARKER, WorkerClient } = require('../../src/worker-prototype.cjs');
const { createNativeWorkerSubmitter } = require('../../src/worker-submission.cjs');
const { createSystemdInstanceDriver } = require('../../src/worker-systemd.cjs');
async function fixture(t, hierarchy = 'unified-v2', runtimeMaxUs = null) {
  const base = await mkTempDir('.lb-ready-check-');
  let child, exited, closed;
  t.after(async () => {
    await require('./worker-fixture-process.cjs').stopFixtureProcess(child, closed || exited);
    await fs.rm(base, { recursive: true, force: true });
  });
  const root = path.join(base, 'p'), directory = path.join(base, 's');
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(directory, { mode: 0o700 });
  const st = await fs.stat(root), self = await processIdentity(), now = sampleClock(), deadline = new Date(now.wallMs + 45000).toISOString();
  const workspace = { id: 'ready-local-test', name: 'local fixture', root, token: crypto.randomBytes(32).toString('hex'),
    enabled: true, write: true, commands: true, shell: false, desktop: false };
  const context = { bootId: self.bootId, workerRuntimeInstanceId: crypto.randomUUID(),
    workspace: { id: workspace.id, root, dev: String(st.dev), ino: String(st.ino) }, deadline,
    authorizationHash: authorizationFingerprint(workspace, Date.parse(deadline)) };
  const registry = await openInstanceRegistry({ directory, context }), entry = await registry.allocate('worker'), launchId = crypto.randomUUID();
  await fs.writeFile(path.join(directory, 'launch-owner.json'), JSON.stringify({ version: 2, mode: 'staged-guard', launchId,
    context: registry.context, owner: { pid: self.pid, bootId: self.bootId, startTime: self.startTime }, clockAnchor: createActivationAnchor(context, now) }), { mode: 0o600 });
  await fs.writeFile(path.join(directory, 'launch-status.json'), JSON.stringify({ version: 2, mode: 'staged-guard', launchId,
    phase: 'starting', generations: { worker: entry.generationId } }), { mode: 0o600 });
  const configPath = path.join(directory, 'prototype.json');
  await fs.writeFile(configPath, JSON.stringify({ version: 2, prototype: { mode: MARKER, deadline }, workspaces: [workspace] }), { mode: 0o600 });
  let ready;
  await createNativeWorkerSubmitter({ registry, command: async () => {
    child = spawn(process.execPath, [path.resolve(__dirname, '../../src/worker-native-worker.cjs'), directory], { stdio: ['ignore', 'pipe', 'pipe'] });
    exited = new Promise(resolve => child.once('exit', resolve)); closed = new Promise(resolve => child.once('close', resolve)); child.stderr.resume();
    ready = new Promise((resolve, reject) => {
      let out = ''; const timer = setTimeout(() => reject(new Error('READY_FIXTURE_TIMEOUT')), 3500);
      child.stdout.on('data', b => { out += b; if (out.includes('\n')) { clearTimeout(timer); resolve(); } });
      child.once('exit', () => { clearTimeout(timer); reject(new Error('READY_FIXTURE_EXIT')); });
    });
    return { stdout: '', stderr: '' };
  } }).submit({ role: 'worker', admissionClosed: true, context: registry.context, generationId: entry.generationId,
    unit: entry.unit, launchId, properties: { ...stagedUnitProperties({ role: 'worker', remainingMs: 45000 }), ...(runtimeMaxUs ? { RuntimeMaxUSec: runtimeMaxUs } : {}) } });
  await ready;
  const spec = await registry.read('native-worker-request.json'), identity = await processIdentity(child.pid), uid = process.getuid();
  const group = `/user.slice/user-${uid}.slice/user@${uid}.service/app.slice/` + entry.unit;
  const own = `/user.slice/user-${uid}.slice/user@${uid}.service/app.slice/ready-owner.scope`;
  const mount = hierarchy === 'unified-v2' ? '/sys/fs/cgroup' : '/sys/fs/cgroup/systemd';
  const groups = value => hierarchy === 'unified-v2' ? '0::' + value + '\n' : '1:name=systemd:' + value + '\n';
  const props = { Id: entry.unit, LoadState: 'loaded', ActiveState: 'active', MainPID: String(child.pid),
    InvocationID: crypto.randomBytes(16).toString('hex'), ControlGroup: group, KillMode: 'control-group', Restart: 'no',
    UnitFileState: 'transient', BindsTo: '', PartOf: '', Requires: 'basic.target', NoNewPrivileges: 'yes',
    TimeoutStopUSec: '15s', RuntimeMaxUSec: spec.runtimeMaxUs + 'us', Transient: 'yes', SendSIGKILL: 'yes', UMask: '0077',
    Type: 'exec', NotifyAccess: 'none', TimeoutStartUSec: require('../../src/worker-startup-budget.cjs').workerExecStartUs(spec) + 'us', SubState: 'running',
    InactiveExitTimestampMonotonic: spec.dispatchMonotonicUs,
    ActiveEnterTimestampMonotonic: (BigInt(spec.dispatchMonotonicUs) + 1000n).toString() };
  const f = { registry, root, directory, context, workspace, entry, props, calls: [], afterQuery: null,
    info: () => new WorkerClient(path.join(directory, 'worker.sock'), workspace.token).call('info') };
  const command = async (exe, args) => {
    if (exe !== '/usr/bin/systemctl' || args[0] !== '--user' || args[1] !== 'show' || args[2] !== entry.unit) throw new Error('UNEXPECTED_NATIVE_ACTION');
    f.calls.push([...args]); const stdout = Object.entries(props).map(([k, v]) => k + '=' + v).join('\n') + '\n';
    await f.afterQuery?.(); return { stdout, stderr: '' };
  };
  const readText = async file => {
    if (file === '/proc/self/cgroup') return groups(own);
    if (file === '/proc/' + identity.pid + '/cgroup') return groups(group);
    if (file === '/proc/self/mountinfo') return hierarchy === 'unified-v2' ? '32 20 0:24 / /sys/fs/cgroup rw - cgroup2 cgroup rw\n' :
      '32 20 0:24 / /sys/fs/cgroup/systemd rw - cgroup cgroup rw,name=systemd\n';
    if (file === mount + '/cgroup.procs') return process.pid + '\n';
    if (file === mount + group + '/cgroup.procs') return child.pid + '\n';
    return fs.readFile(file, 'utf8');
  };
  const readdir = async dir => { if (dir === mount + group) return []; throw Object.assign(new Error('fixture missing'), { code: 'ENOENT' }); };
  f.workerNativeIO = { command, readText, readdir };
  f.driver = createSystemdInstanceDriver({ registry, command, readText, readdir, stagedGuardPolicy: true });
  f.defaultDriver = createSystemdInstanceDriver({ registry, command, readText, readdir });
  return f;
}
module.exports = { fixture };
