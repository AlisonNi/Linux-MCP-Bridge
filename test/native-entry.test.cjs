'use strict';
// Local P3 Native entry integration tests using real Node processes, private
// sockets, MCP SDK client and a substitute systemd manager/cgroup harness.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { buildReadyTransport } = require('../src/ready-transport.cjs');
const { createSystemdInstanceDriver } = require('../src/worker-systemd.cjs');
const { createNativeProduct } = require('../src/worker-native-product.cjs');
const {
  NATIVE_ENTRY_ACK,
  inspectNativeEntry, startNativeEntry, stopNativeEntry, handoffNativeEntry, restartNativeEntry,
  listNativeEntryJobs, readNativeEntryJob
} = require('../src/native-entry.cjs');
const { runCli } = require('../scripts/native-entry.cjs');
const { mcpClient } = require('../scripts/worker-mcp-check.cjs');
const { stopFixtureProcess } = require('./fixtures/worker-fixture-process.cjs');

const execute = promisify(execFile);
const LB = path.join(__dirname, '../scripts/lb');
const executeLb = args => execute(LB, args, {
  timeout: 15000,
  env: {
    ...process.env,
    LB_NODE_DIR: path.dirname(path.dirname(process.execPath)),
    LB_SYSTEMCTL: '/dev/null',
    LB_JOURNALCTL: '/dev/null'
  }
});

async function createEntryHarness(t) {
  const base = await mkTempDir('.lb-ns-');
  const workspaceRoot = path.join(base, 'w');
  const entryDir = path.join(base, 'e');
  const transportDirectory = path.join(base, 't');
  const configPath = path.join(base, 'workspaces.json');
  const allChildren = [];
  const receivers = [];
  t.after(async () => {
    for (const r of receivers) if (r.exitCode === null) r.kill('SIGTERM');
    await Promise.allSettled(allChildren.map(c => stopFixtureProcess(c.child, c.exited)));
    await fs.rm(base, { recursive: true, force: true });
  });
  await fs.mkdir(workspaceRoot, { mode: 0o700 });
  await fs.mkdir(entryDir, { mode: 0o700 });
  await fs.mkdir(transportDirectory, { mode: 0o700 });
  await buildReadyTransport({ directory: transportDirectory });
  const workspace = {
    id: 'p3-native-ws', name: 'P3 Native Workspace', root: workspaceRoot,
    token: crypto.randomBytes(32).toString('hex'), enabled: true,
    write: true, commands: true, shell: false, desktop: false
  };
  await fs.writeFile(configPath, JSON.stringify({ version: 2, workspaces: [workspace] }, null, 2), { mode: 0o600 });

  let genIndex = 0;
  const generations = [];
  function makeBindManager({ loseStopAck = false, failStartup = false } = {}) {
    return async ({ registry, stateDir }) => {
      if (failStartup) throw Object.assign(new Error('INJECTED_MANAGER_FAILURE'), { code: 'INJECTED_MANAGER_FAILURE' });
      const idx = ++genIndex;
      const notifySocket = path.join(base, 'ready-' + idx + '.sock');
      const receiver = spawn('/usr/bin/python3', ['-u', path.join(__dirname, 'fixtures/ready-receiver.py'), notifySocket, 'native'],
        { stdio: ['ignore', 'pipe', 'pipe'] });
      receivers.push(receiver);
      const children = {}, props = {}, descendants = new Set(), stopCalls = [];
      await new Promise((resolve, reject) => {
        let buf = '';
        receiver.stdout.on('data', b => {
          buf += b; let i;
          while ((i = buf.indexOf('\n')) >= 0) {
            const msg = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
            if (msg.listening) resolve();
            else if (msg.message === 'READY=1' && msg.credentials?.[0]?.[0] === children.guard?.child.pid) {
              props.guard.ActiveState = 'active'; props.guard.SubState = 'running';
              props.guard.ActiveEnterTimestampMonotonic = (process.hrtime.bigint() / 1000n).toString();
            }
          }
        });
        receiver.once('exit', () => reject(new Error('READY_LISTEN_FAILED')));
      });
      const uid = process.getuid();
      const own = `/user.slice/user-${uid}.slice/user@${uid}.service/app.slice/native-entry-owner.scope`;
      const prefix = `/user.slice/user-${uid}.slice/user@${uid}.service/app.slice/`;
      const exists = async pid => {
        try { const v = await fs.readFile('/proc/' + pid + '/stat', 'utf8'); return !['Z', 'X'].includes(v.slice(v.lastIndexOf(')') + 2).split(' ')[0]); }
        catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
      };
      const collect = async pid => {
        try {
          const text = await fs.readFile('/proc/' + pid + '/task/' + pid + '/children', 'utf8');
          for (const tok of text.trim().split(/\s+/).filter(Boolean)) { const n = Number(tok); descendants.add(n); await collect(n); }
        } catch (e) { if (e.code !== 'ENOENT' && e.code !== 'ESRCH') throw e; }
      };
      const refresh = async role => {
        if (role === 'controller') await collect(children.controller.child.pid);
        if (!await exists(children[role].child.pid)) {
          props[role].MainPID = '0'; props[role].ActiveState = 'inactive'; props[role].SubState = 'dead';
        }
      };
      const command = async (exe, args) => {
        if (exe === '/usr/bin/systemctl' && args.length === 4 && args.slice(0, 3).join(' ') === '--user --no-block stop') {
          const entry = (await registry.inspect()).entries.find(e => e.unit === args[3]);
          if (!entry || !['controller', 'worker'].includes(entry.role)) throw new Error('FIXTURE_ACTION_REFUSED');
          stopCalls.push(entry.role);
          if (stopCalls.filter(r => r === entry.role).length !== 1) throw new Error('DUPLICATE_STOP');
          await refresh(entry.role);
          setTimeout(() => children[entry.role].child.kill('SIGTERM'), 100).unref();
          if (loseStopAck) throw new Error('LOST_ACK');
          return { stdout: '', stderr: '' };
        }
        if (exe !== '/usr/bin/systemd-run' || args[0] !== '--user') throw new Error('FIXTURE_EXEC_REFUSED');
        const unit = args.find(a => a.startsWith('--unit=')).slice(7);
        const entry = (await registry.inspect()).entries.find(e => e.unit === unit);
        if (!entry) throw new Error('FIXTURE_TARGET_REFUSED');
        const role = entry.role;
        const offset = args.indexOf('--');
        const child = spawn(args[offset + 1], args.slice(offset + 2), {
          env: { ...process.env, NOTIFY_SOCKET: notifySocket },
          stdio: ['ignore', 'pipe', 'pipe']
        });
        const exited = new Promise(resolve => child.once('exit', () => resolve()));
        const ready = new Promise((resolve, reject) => {
          let text = '';
          const timer = setTimeout(() => reject(new Error('FIXTURE_ENTRY_TIMEOUT')), 3500);
          child.once('exit', () => { clearTimeout(timer); reject(new Error('FIXTURE_ENTRY_EXIT')); });
          child.stdout.on('data', b => { text += b; if (text.includes('\n')) { clearTimeout(timer); resolve(); } });
        }).then(async () => {
          const spec = await registry.read('native-' + role + '-request.json');
          const dispatch = role === 'worker' ? spec.dispatchMonotonicUs : spec.dispatch.monotonicUs;
          const guard = role === 'guard';
          props[role] = {
            Id: unit, LoadState: 'loaded', ActiveState: guard ? 'activating' : 'active', SubState: guard ? 'start' : 'running',
            MainPID: String(child.pid), InvocationID: crypto.randomBytes(16).toString('hex'), ControlGroup: prefix + unit,
            KillMode: 'control-group', Restart: 'no', UnitFileState: 'transient', BindsTo: '', PartOf: '', Requires: 'basic.target',
            NoNewPrivileges: 'yes', SendSIGKILL: 'yes', UMask: '0077', Transient: 'yes', Type: guard ? 'notify' : 'exec',
            NotifyAccess: guard ? 'main' : 'none',
            RuntimeMaxUSec: (role === 'worker' ? spec.runtimeMaxUs : spec.runtimeUs) + 'us',
            TimeoutStartUSec: guard ? spec.startupUs + 'us' : '1500ms',
            TimeoutStopUSec: guard ? '5s' : '15s',
            InactiveExitTimestampMonotonic: dispatch,
            ActiveEnterTimestampMonotonic: guard ? '0' : (BigInt(dispatch) + 1000n).toString()
          };
        });
        ready.catch(() => {});
        const handle = { child, exited, ready };
        children[role] = handle;
        allChildren.push(handle);
        return { stdout: '', stderr: '' };
      };
      const query = async (exe, args) => {
        if (exe === '/usr/bin/systemctl' && args[1] !== 'show') return command(exe, args);
        if (exe !== '/usr/bin/systemctl' || args[0] !== '--user' || args[1] !== 'show') throw new Error('FIXTURE_QUERY_REFUSED');
        const entry = (await registry.inspect()).entries.find(e => e.unit === args[2]);
        if (!entry || !children[entry.role]) throw new Error('FIXTURE_QUERY_REFUSED');
        await children[entry.role].ready;
        await refresh(entry.role);
        return { stdout: Object.entries(props[entry.role]).map(([k, v]) => k + '=' + v).join('\n') + '\n', stderr: '' };
      };
      const readText = async file => {
        if (file === '/proc/self/mountinfo') return '32 20 0:24 / /sys/fs/cgroup rw - cgroup2 cgroup rw\n';
        if (file === '/proc/self/cgroup' || file === `/proc/${process.pid}/cgroup`) return '0::' + own + '\n';
        if (file === '/sys/fs/cgroup/cgroup.procs') return process.pid + '\n';
        for (const [role, c] of Object.entries(children)) {
          if (file === `/proc/${c.child.pid}/cgroup`) return '0::' + props[role].ControlGroup + '\n';
          if (props[role] && file === '/sys/fs/cgroup' + props[role].ControlGroup + '/cgroup.procs') {
            const list = [];
            if (await exists(c.child.pid)) list.push(c.child.pid);
            if (role === 'controller') { await collect(c.child.pid); for (const pid of descendants) if (await exists(pid)) list.push(pid); }
            return list.join('\n') + (list.length ? '\n' : '');
          }
        }
        return fs.readFile(file, 'utf8');
      };
      const readdir = async () => [];
      const driver = createSystemdInstanceDriver({
        registry, command: query, readText, readdir, nativeProduct: true, stagedGuardPolicy: true, allowStop: false
      });
      generations.push({ stateDir, children, stopCalls });
      return {
        startSession: () => createNativeProduct({
          registry, driver, command, transportDirectory,
          registrationPublicationCoordination: true, localMaintenance: true, localOwnerHost: true
        }).start()
      };
    };
  }
  return { base, workspaceRoot, entryDir, transportDirectory, configPath, workspace, makeBindManager, generations };
}

test('P3 Native entry refuses missing ACK, public modes and lb start --native fallback', { timeout: 20000 }, async t => {
  const h = await createEntryHarness(t);
  assert.deepEqual(await inspectNativeEntry({ entryDir: h.entryDir }), {
    state: 'none', admitted: false, deploymentReady: false, automaticReplay: false
  });
  await assert.rejects(startNativeEntry({
    entryDir: h.entryDir, configPath: h.configPath, workspaceId: h.workspace.id,
    transportDirectory: h.transportDirectory, ack: 'WRONG'
  }, { bindManager: h.makeBindManager() }), { code: 'NATIVE_ENTRY_ACK_REQUIRED' });
  await assert.rejects(startNativeEntry({
    entryDir: h.entryDir, configPath: h.configPath, workspaceId: h.workspace.id,
    transportDirectory: h.transportDirectory, ack: NATIVE_ENTRY_ACK, publicMode: true
  }, { bindManager: h.makeBindManager() }), { code: 'NATIVE_ENTRY_PUBLIC_REFUSED' });
  await assert.rejects(runCli(['start', '--public', '--workspace', h.workspace.id, '--transport-dir', h.transportDirectory, '--ack', NATIVE_ENTRY_ACK]),
    { code: 'NATIVE_ENTRY_PUBLIC_REFUSED' });
  await assert.rejects(executeLb(['start', '--native']), err => {
    assert.match(err.stderr, /native-start/);
    return true;
  });
  const { stdout } = await executeLb(['native-status', '--entry-dir', h.entryDir]);
  assert.equal(JSON.parse(stdout).state, 'none');
});

test('P3 Native entry lifecycle: start, status, handoff, active-job restart refusal, stop, archive recovery and fresh restart', { timeout: 90000 }, async t => {
  const h = await createEntryHarness(t);
  let readyResolve;
  const readyPromise = new Promise(resolve => { readyResolve = resolve; });
  const runPromise = startNativeEntry({
    entryDir: h.entryDir, configPath: h.configPath, workspaceId: h.workspace.id,
    transportDirectory: h.transportDirectory, durationMs: 60000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: h.makeBindManager(), publishReady: readyResolve });

  const ready = await readyPromise;
  assert.equal(ready.state, 'ready');
  assert.equal(ready.admitted, false);
  assert.equal(ready.deploymentReady, false);

  const liveStatus = await inspectNativeEntry({ entryDir: h.entryDir });
  assert.equal(liveStatus.state, 'ready');
  assert.equal(liveStatus.health, 'ok');
  assert.equal(liveStatus.port, ready.port);
  assert.equal(liveStatus.archiveRecoveryAvailable, false);

  // Conflicting start while active is refused.
  await assert.rejects(startNativeEntry({
    entryDir: h.entryDir, configPath: h.configPath, workspaceId: h.workspace.id,
    transportDirectory: h.transportDirectory, durationMs: 60000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: h.makeBindManager() }), { code: 'NATIVE_ENTRY_CONFLICT' });

  const clientA = await mcpClient(ready.port, h.workspace.token);
  await clientA.call('write_file', { path: 'p3.sh', expectedVersion: 'new',
    content: 'printf x >> count\nwhile [ ! -f go ]; do sleep 0.05; done\nprintf "P3-OK-中文\\n"\n' });
  const job = (await clientA.call('run_command', { command: 'bash p3.sh', timeoutSeconds: 20 })).structuredContent;
  assert.equal(job.completed, false);

  // Restart refused while active job is running.
  await assert.rejects(restartNativeEntry({
    entryDir: h.entryDir, configPath: h.configPath, workspaceId: h.workspace.id,
    transportDirectory: h.transportDirectory, durationMs: 60000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: h.makeBindManager() }), { code: 'NATIVE_ENTRY_ACTIVE_JOBS_REFUSED' });

  // Explicit maintenance handoff replaces MCP child on same port while keeping running job.
  const handed = await handoffNativeEntry({ entryDir: h.entryDir });
  assert.equal(handed.state, 'ready');
  assert.equal(handed.port, ready.port);
  assert.notEqual(handed.currentMcp.runtimeInstanceId, handed.previousMcp.runtimeInstanceId);
  assert.equal(handed.currentMcp.epoch, handed.previousMcp.epoch + 1);
  assert.equal(handed.archiveLockPreserved, true);
  assert.equal(handed.controllerUnitReplaced, false);

  const clientB = await mcpClient(handed.port, h.workspace.token);
  assert.equal((await clientB.call('get_command_output', { jobId: job.jobId })).structuredContent.status, 'running');
  await clientB.call('write_file', { path: 'go', expectedVersion: 'new', content: '1' });
  const done = (await clientB.call('get_command_output', { jobId: job.jobId, waitMs: 5000, logOffset: 0 })).structuredContent;
  assert.equal(done.success, true);
  assert.equal(done.archivedLog.content, 'P3-OK-中文\n');
  assert.equal((await clientB.call('read_file', { path: 'count' })).structuredContent.content, 'x');

  // Explicit stop closes generation cleanly.
  const stopped = await stopNativeEntry({ entryDir: h.entryDir, reason: 'stop' });
  assert.equal(stopped.state, 'closed');
  assert.equal(stopped.ownerOutcome.phase, 'closed');
  const closedRecord = await runPromise;
  assert.equal(closedRecord.state, 'closed');

  const closedStatus = await inspectNativeEntry({ entryDir: h.entryDir });
  assert.equal(closedStatus.state, 'closed');
  assert.equal(closedStatus.archiveRecoveryAvailable, true);

  // Post-shutdown read-only archive queries via entry API and lb CLI.
  const jobs = await listNativeEntryJobs({ entryDir: h.entryDir });
  assert.equal(jobs.jobs.length, 1);
  assert.equal(jobs.jobs[0].jobId, job.jobId);
  const jobResult = await readNativeEntryJob({ entryDir: h.entryDir, jobId: job.jobId, logOffset: 0 });
  assert.equal(jobResult.result.archivedLog.content, 'P3-OK-中文\n');
  const { stdout: lbJobsOut } = await executeLb(['native-jobs', '--entry-dir', h.entryDir]);
  assert.equal(JSON.parse(lbJobsOut).jobs[0].jobId, job.jobId);

  // Restart after verified closure starts a fresh generation, then panic closes it.
  let ready2Resolve;
  const ready2Promise = new Promise(resolve => { ready2Resolve = resolve; });
  const restartPromise = restartNativeEntry({
    entryDir: h.entryDir, configPath: h.configPath, workspaceId: h.workspace.id,
    transportDirectory: h.transportDirectory, durationMs: 45000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: h.makeBindManager(), publishReady: ready2Resolve });
  const ready2 = await ready2Promise;
  assert.equal(ready2.state, 'ready');
  assert.notEqual(ready2.workerRuntimeInstanceId, ready.workerRuntimeInstanceId);
  assert.notEqual(ready2.generationId, ready.generationId);
  const panicked = await stopNativeEntry({ entryDir: h.entryDir, reason: 'panic' });
  assert.equal(panicked.state, 'closed');
  assert.equal(panicked.ownerOutcome.reason, 'panic');
  const closed2 = await restartPromise;
  assert.equal(closed2.state, 'closed');
});

test('P3 Native entry freezes failed startup and withdraws ready if worker dies unexpectedly', { timeout: 60000 }, async t => {
  const h = await createEntryHarness(t);
  await assert.rejects(startNativeEntry({
    entryDir: h.entryDir, configPath: h.configPath, workspaceId: h.workspace.id,
    transportDirectory: h.transportDirectory, durationMs: 45000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: h.makeBindManager({ failStartup: true }) }), { code: 'INJECTED_MANAGER_FAILURE' });
  const failedStatus = await inspectNativeEntry({ entryDir: h.entryDir });
  assert.equal(failedStatus.state, 'failed');
  await assert.rejects(restartNativeEntry({
    entryDir: h.entryDir, configPath: h.configPath, workspaceId: h.workspace.id,
    transportDirectory: h.transportDirectory, durationMs: 45000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: h.makeBindManager() }), { code: 'NATIVE_ENTRY_RESTART_BLOCKED' });

  // Fresh entry dir: start normally, then kill worker unexpectedly -> status must withdraw ready.
  const h2 = await createEntryHarness(t);
  let readyResolve;
  const readyPromise = new Promise(resolve => { readyResolve = resolve; });
  const runPromise = startNativeEntry({
    entryDir: h2.entryDir, configPath: h2.configPath, workspaceId: h2.workspace.id,
    transportDirectory: h2.transportDirectory, durationMs: 45000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: h2.makeBindManager(), publishReady: readyResolve });
  await readyPromise;
  assert.equal((await inspectNativeEntry({ entryDir: h2.entryDir })).state, 'ready');
  // Simulate unexpected worker death: /healthz immediately fails and status withdraws ready.
  const unhealthy = await inspectNativeEntry({ entryDir: h2.entryDir, probeHealth: async () => false });
  assert.equal(unhealthy.state, 'unverified');
  assert.equal(unhealthy.code, 'NATIVE_ENTRY_HEALTH_UNVERIFIED');
  // Cleanly stop so fixture exits.
  const stopped = await stopNativeEntry({ entryDir: h2.entryDir, reason: 'stop' });
  assert.equal(stopped.state, 'closed');
  await runPromise;
});
