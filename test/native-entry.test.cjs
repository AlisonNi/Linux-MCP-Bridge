'use strict';
// Local P3 Native entry integration tests using real Node processes, private
// sockets, MCP SDK client and a substitute systemd manager/cgroup harness.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const net = require('node:net');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { buildReadyTransport } = require('../src/ready-transport.cjs');
const { createSystemdInstanceDriver } = require('../src/worker-systemd.cjs');
const { workerExecStartUs } = require('../src/worker-startup-budget.cjs');
const { createNativeProduct } = require('../src/worker-native-product.cjs');
const {
  NATIVE_ENTRY_ACK,
  inspectNativeEntry, startNativeEntry, stopNativeEntry, handoffNativeEntry, restartNativeEntry,
  listNativeEntryJobs, readNativeEntryJob,
  prepareNativeTransport, serveNativeEntryArchive, resolveNativeEntryUrl, inspectNativeEntryEvidence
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
  function makeBindManager({ loseStopAck = false, failStartup = false, preload } = {}) {
    return async ({ registry, stateDir, port = 0 }) => {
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
          env: { ...process.env, NOTIFY_SOCKET: notifySocket, ...(preload ? { NODE_OPTIONS: '--require=' + preload } : {}) },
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
            TimeoutStartUSec: (role === 'worker' ? workerExecStartUs(spec) : spec.startupUs) + 'us',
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
          registry, driver, command, transportDirectory, port,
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
  const failedEvidence = await inspectNativeEntryEvidence({ entryDir: h.entryDir });
  assert.equal(failedEvidence.entry.state, 'failed');
  assert.equal(failedEvidence.checks.entryStateVerified, false);
  assert.equal(failedEvidence.verified, false);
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

async function reserveFreeLoopbackPort() {
  const srv = net.createServer();
  await new Promise((resolve, reject) => { srv.once('error', reject); srv.listen(0, '127.0.0.1', resolve); });
  const chosen = srv.address().port;
  await new Promise(resolve => srv.close(resolve));
  return chosen;
}

test('P3 Native entry: native-build-transport idempotent bootstrap and tampered artifact refusal', { timeout: 30000 }, async t => {
  const base = await mkTempDir('.lb-ns-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const transportDir = path.join(base, 'ready-transport');

  const firstOut = JSON.parse((await executeLb(['native-build-transport', transportDir])).stdout);
  assert.equal(firstOut.state, 'ready');
  assert.equal(firstOut.built, true);
  assert.equal(firstOut.verified, true);
  assert.equal(firstOut.admitted, false);
  assert.equal(firstOut.deploymentReady, false);

  // Second run on already-built valid directory verifies idempotently without overwriting.
  const second = await prepareNativeTransport({ transportDirectory: transportDir });
  assert.equal(second.built, false);
  assert.equal(second.verified, true);
  assert.equal(second.binaryHash, firstOut.binaryHash);

  // Occupied directory with foreign/corrupt file fails closed without overwriting.
  const badDir = path.join(base, 'bad-transport');
  await fs.mkdir(badDir, { mode: 0o700 });
  await fs.writeFile(path.join(badDir, 'unexpected.txt'), 'x', { mode: 0o600 });
  await assert.rejects(prepareNativeTransport({ transportDirectory: badDir }), { code: 'READY_ARTIFACT_UNVERIFIED' });
});

test('P3 Native entry: deterministic --port, native-url, same-port native-archive-mcp SDK recovery and post-shutdown revocation', { timeout: 90000 }, async t => {
  const h = await createEntryHarness(t);
  const fixedPort = await reserveFreeLoopbackPort();

  let readyResolve;
  const readyPromise = new Promise(resolve => { readyResolve = resolve; });
  const runPromise = runCli([
    'start', '--workspace', h.workspace.id, '--transport-dir', h.transportDirectory,
    '--config', h.configPath, '--entry-dir', h.entryDir, '--port', String(fixedPort),
    '--duration-ms', '60000', '--ack', NATIVE_ENTRY_ACK
  ], { bindManager: h.makeBindManager(), publishReady: readyResolve });

  const ready = await readyPromise;
  assert.equal(ready.state, 'ready');
  assert.equal(ready.port, fixedPort);

  // Status file never stores the bearer token.
  const rawStatus = await fs.readFile(path.join(h.entryDir, 'native-entry-status.json'), 'utf8');
  assert.equal(rawStatus.includes(h.workspace.token), false);

  // lb native-url outputs live loopback URL and supports validated --origin https://...
  const liveUrl = JSON.parse((await executeLb(['native-url', '--entry-dir', h.entryDir])).stdout);
  assert.equal(liveUrl.mode, 'live');
  assert.equal(liveUrl.port, fixedPort);
  assert.equal(liveUrl.mcpUrl, 'http://127.0.0.1:' + fixedPort + '/mcp/' + h.workspace.token);

  const httpsUrl = await resolveNativeEntryUrl({
    entryDir: h.entryDir, origin: 'https://rk3588-lab.example.ts.net'
  });
  assert.equal(httpsUrl.mcpUrl, 'https://rk3588-lab.example.ts.net/mcp/' + h.workspace.token);
  await assert.rejects(resolveNativeEntryUrl({ entryDir: h.entryDir, origin: 'http://insecure.example' }),
    { code: 'NATIVE_ENTRY_ORIGIN_INVALID' });
  await assert.rejects(resolveNativeEntryUrl({ entryDir: h.entryDir, origin: 'https://rk3588.example/extra' }),
    { code: 'NATIVE_ENTRY_ORIGIN_INVALID' });

  // Archive MCP server is refused while live entry is still active.
  await assert.rejects(serveNativeEntryArchive({
    entryDir: h.entryDir, ack: NATIVE_ENTRY_ACK
  }), { code: 'NATIVE_ENTRY_CONFLICT' });

  // Run one confirmed UTF-8 command and verify handoff preserves fixedPort.
  const client = await mcpClient(fixedPort, h.workspace.token);
  const cmdOut = (await client.call('run_command', {
    command: 'printf "ARCHIVE-MCP-SAME-PORT-中文\\n"', waitMs: 4000
  })).structuredContent;
  assert.equal(cmdOut.completed, true);
  assert.equal(cmdOut.success, true);

  const handed = await handoffNativeEntry({ entryDir: h.entryDir });
  assert.equal(handed.state, 'ready');
  assert.equal(handed.port, fixedPort);

  // Stop live Native entry cleanly.
  const stopped = await stopNativeEntry({ entryDir: h.entryDir, reason: 'stop' });
  assert.equal(stopped.state, 'closed');
  await runPromise;

  // Before starting native-archive-mcp, native-url refuses because archive HTTP is not listening yet.
  await assert.rejects(resolveNativeEntryUrl({ entryDir: h.entryDir }), { code: 'NATIVE_ENTRY_ARCHIVE_NOT_LISTENING' });

  // Start native-archive-mcp without --port: defaults to the closed generation's fixedPort.
  const archiveAbort = new AbortController();
  t.after(() => archiveAbort.abort());
  let archiveReadyResolve;
  const archiveReadyPromise = new Promise(resolve => { archiveReadyResolve = resolve; });
  const archiveRun = runCli([
    'archive-mcp', '--entry-dir', h.entryDir, '--duration-ms', '45000', '--ack', NATIVE_ENTRY_ACK
  ], { publishReady: archiveReadyResolve, signal: archiveAbort.signal });

  const archiveReady = await archiveReadyPromise;
  assert.equal(archiveReady.state, 'archive-ready');
  assert.equal(archiveReady.port, fixedPort);
  assert.equal(archiveReady.readOnlyRecovery, true);

  // lb native-url now resolves read-only-archive mode on the exact same port!
  const archiveUrl = JSON.parse((await executeLb(['native-url', '--entry-dir', h.entryDir])).stdout);
  assert.equal(archiveUrl.mode, 'read-only-archive');
  assert.equal(archiveUrl.port, fixedPort);
  assert.equal(archiveUrl.mcpUrl, liveUrl.mcpUrl);

  // Official MCP SDK client reconnects to the EXACT same URL and recovers confirmed job output read-only.
  const sdkTransport = new StreamableHTTPClientTransport(new URL(archiveUrl.mcpUrl));
  const sdkClient = new Client({ name: 'p3-archive-sdk', version: '1.0.0' }, { capabilities: {} });
  await sdkClient.connect(sdkTransport);
  t.after(async () => {
    await sdkTransport.terminateSession().catch(() => {});
    await sdkClient.close().catch(() => {});
  });
  const toolNames = (await sdkClient.listTools()).tools.map(item => item.name);
  assert.equal(toolNames.includes('run_command'), false);
  assert.equal(toolNames.includes('write_file'), false);
  assert.equal(toolNames.includes('list_commands'), true);
  assert.equal(toolNames.includes('get_command_output'), true);
  const recovered = (await sdkClient.callTool({
    name: 'get_command_output', arguments: { jobId: cmdOut.jobId, logOffset: 0 }
  })).structuredContent;
  assert.equal(recovered.historyRecovered, true);
  assert.equal(recovered.archivedLog.content, 'ARCHIVE-MCP-SAME-PORT-中文\n');

  // Rotating token in workspaces.json immediately revokes archive-mcp /healthz, MCP, status and CLI job reads.
  const cfg = JSON.parse(await fs.readFile(h.configPath, 'utf8'));
  cfg.workspaces[0].token = crypto.randomBytes(32).toString('hex');
  await fs.writeFile(h.configPath, JSON.stringify(cfg, null, 2), { mode: 0o600 });

  const healthAfterRotate = await fetch('http://127.0.0.1:' + fixedPort + '/healthz');
  assert.equal(healthAfterRotate.status, 503);
  assert.equal((await inspectNativeEntry({ entryDir: h.entryDir })).archiveRecoveryAvailable, false);
  await assert.rejects(listNativeEntryJobs({ entryDir: h.entryDir }), { code: 'OWNER_JOB_ACCESS_REFUSED' });
  await assert.rejects(readNativeEntryJob({ entryDir: h.entryDir, jobId: cmdOut.jobId }), { code: 'OWNER_JOB_ACCESS_REFUSED' });

  archiveAbort.abort();
  const archiveClosed = await archiveRun;
  assert.equal(archiveClosed.state, 'archive-closed');
  assert.equal(archiveClosed.stopReason, 'aborted');
  await assert.rejects(fs.lstat(path.join(ready.stateDir, 'jobs', '.lock')), { code: 'ENOENT' });
});

test('P3 Native entry: occupied --port fails closed with E2 cleanup, and live workspaces.json revocation stops running jobs', { timeout: 90000 }, async t => {
  // 1. Occupied --port triggers clean E2 startup cleanup and fails closed.
  const hOccupied = await createEntryHarness(t);
  const blocker = net.createServer();
  await new Promise((resolve, reject) => { blocker.once('error', reject); blocker.listen(0, '127.0.0.1', resolve); });
  t.after(() => new Promise(resolve => blocker.close(() => resolve())));
  const busyPort = blocker.address().port;

  await assert.rejects(startNativeEntry({
    entryDir: hOccupied.entryDir, configPath: hOccupied.configPath, workspaceId: hOccupied.workspace.id,
    transportDirectory: hOccupied.transportDirectory, port: busyPort, durationMs: 45000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: hOccupied.makeBindManager() }), err => {
    assert.equal(err.startupCleanup?.phase, 'closed');
    assert.equal(err.startupCleanup?.verified, true);
    return true;
  });
  assert.equal((await inspectNativeEntry({ entryDir: hOccupied.entryDir })).state, 'failed');

  // 2. Disabling workspace in workspaces.json during live Native session revokes running job and closes E2 with reason=revoked.
  const hLive = await createEntryHarness(t);
  let readyResolve;
  const readyPromise = new Promise(resolve => { readyResolve = resolve; });
  const runPromise = startNativeEntry({
    entryDir: hLive.entryDir, configPath: hLive.configPath, workspaceId: hLive.workspace.id,
    transportDirectory: hLive.transportDirectory, durationMs: 60000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: hLive.makeBindManager(), publishReady: readyResolve });

  const ready = await readyPromise;
  const client = await mcpClient(ready.port, hLive.workspace.token);
  await client.call('write_file', {
    path: 'hold.sh', expectedVersion: 'new',
    content: 'printf started > started\nwhile [ ! -f never ]; do sleep 0.05; done\n'
  });
  const runningJob = (await client.call('run_command', { command: 'bash hold.sh', timeoutSeconds: 30 })).structuredContent;
  assert.equal(runningJob.completed, false);

  // Revoke workspace in live workspaces.json (simulating `scripts/lb disable <id>`).
  const cfg = JSON.parse(await fs.readFile(hLive.configPath, 'utf8'));
  cfg.workspaces[0].enabled = false;
  await fs.writeFile(hLive.configPath, JSON.stringify(cfg, null, 2), { mode: 0o600 });

  const closedRecord = await runPromise;
  assert.equal(closedRecord.state, 'closed');
  assert.equal(closedRecord.stopReason, 'revoked');
  assert.equal(closedRecord.ownerOutcome?.phase, 'closed');
  assert.equal(closedRecord.ownerOutcome?.reason, 'revoked');

  const afterStatus = await inspectNativeEntry({ entryDir: hLive.entryDir });
  assert.equal(afterStatus.state, 'closed');
  assert.equal(afterStatus.archiveRecoveryAvailable, false);
});

test('P4 Native evidence bundle: live/archive --capture-protocol, backend execution cross-check, handoff/E2 timeline and token redaction', { timeout: 90000 }, async t => {
  const h = await createEntryHarness(t);
  const fixedPort = await reserveFreeLoopbackPort();

  let readyResolve;
  const readyPromise = new Promise(resolve => { readyResolve = resolve; });
  const runPromise = startNativeEntry({
    entryDir: h.entryDir, configPath: h.configPath, workspaceId: h.workspace.id,
    transportDirectory: h.transportDirectory, port: fixedPort, durationMs: 60000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: h.makeBindManager(), publishReady: readyResolve });

  const ready = await readyPromise;

  // 1. Live protocol capture via lb native-evidence --capture-protocol
  const liveEvText = (await executeLb(['native-evidence', '--entry-dir', h.entryDir, '--capture-protocol'])).stdout;
  assert.equal(liveEvText.includes(h.workspace.token), false);
  const liveEv = JSON.parse(liveEvText);
  assert.equal(liveEv.verified, true);
  assert.equal(liveEv.protocolSnapshot.mode, 'live');
  assert.equal(liveEv.protocolSnapshot.toolsList.count, 16);
  assert.equal(liveEv.protocolSnapshot.connectionInfoCall.commandPersistence, 'worker-native');
  assert.equal(liveEv.protocolSnapshot.connectionInfoCall.commandBackend.kind, 'native-worker-mcp-v1');
  assert.ok(liveEv.protocolSnapshot.connectionInfoCall.metaLocalbridge.requestId);
  assert.equal(liveEv.protocolSnapshot.errorEnvelopeProbe.isError, true);
  assert.ok(liveEv.protocolSnapshot.errorEnvelopeProbe.structuredError.requestId);

  // 2. Execute a sandbox command and explicit handoff, then stop cleanly.
  const client = await mcpClient(fixedPort, h.workspace.token);
  const job = (await client.call('run_command', {
    command: 'printf "EVIDENCE-UTF8-核验\\n"', waitMs: 4000
  })).structuredContent;
  assert.equal(job.completed, true);

  const handed = await handoffNativeEntry({ entryDir: h.entryDir });
  assert.equal(handed.state, 'ready');
  const stopped = await stopNativeEntry({ entryDir: h.entryDir, reason: 'stop' });
  assert.equal(stopped.state, 'closed');
  await runPromise;

  // 3. Start native-archive-mcp, query archived job over SDK, then capture archive protocol & final evidence.
  const archiveAbort = new AbortController();
  t.after(() => archiveAbort.abort());
  let archiveReadyResolve;
  const archiveReadyPromise = new Promise(resolve => { archiveReadyResolve = resolve; });
  const archiveRun = serveNativeEntryArchive({
    entryDir: h.entryDir, durationMs: 45000, ack: NATIVE_ENTRY_ACK
  }, { publishReady: archiveReadyResolve, signal: archiveAbort.signal });
  await archiveReadyPromise;

  const sdkTransport = new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + fixedPort + '/mcp/' + h.workspace.token));
  const sdkClient = new Client({ name: 'p4-ev-archive', version: '1.0.0' }, { capabilities: {} });
  await sdkClient.connect(sdkTransport);
  await sdkClient.callTool({ name: 'get_command_output', arguments: { jobId: job.jobId, logOffset: 0 } });
  await sdkTransport.terminateSession().catch(() => {});
  await sdkClient.close().catch(() => {});

  const archEv = await inspectNativeEntryEvidence({ entryDir: h.entryDir, captureProtocol: true });
  assert.equal(JSON.stringify(archEv).includes(h.workspace.token), false);
  assert.equal(archEv.verified, true);
  assert.equal(archEv.protocolSnapshot.mode, 'read-only-archive');
  assert.equal(archEv.protocolSnapshot.toolsList.count, 12);
  assert.equal(archEv.protocolSnapshot.toolsList.names.includes('run_command'), false);
  assert.equal(archEv.protocolSnapshot.connectionInfoCall.commandBackend.kind, 'native-worker-archive-v1');
  assert.equal(archEv.checks.backendExecutionVerified, true);
  assert.equal(archEv.checks.submissionJournalConsistent, true);
  assert.equal(archEv.checks.archiveLockReleasedIfClosed, true);
  assert.equal(archEv.checks.closedReceiptVerifiedIfClosed, true);
  assert.equal(archEv.checks.terminalCleanupVerifiedIfClosed, true);
  assert.deepEqual(archEv.mcpAudit.runCommandJobIds, [job.jobId]);
  assert.deepEqual(archEv.workerAudit.commandStartedJobIds, [job.jobId]);
  assert.equal(archEv.closedReceipt.handoffs.length, 1);
  assert.equal(archEv.closedReceipt.handoffs[0].archiveLockPreserved, true);
  assert.equal(archEv.closedReceipt.handoffs[0].controllerUnitReplaced, false);
  assert.equal(archEv.archiveMcpAudit.toolCounts.get_command_output.ok, 1);
  assert.equal(archEv.archivedJobs.length, 1);
  assert.equal(archEv.archivedJobs[0].jobId, job.jobId);

  archiveAbort.abort();
  await archiveRun;
});

for (const mode of ['group-read', 'trusted-group']) test('Native shared entry (' + mode + ') keeps its policy across handoff and withdraws on GID change', { timeout: 90000 }, async t => {
  const h = await createEntryHarness(t);
  const trust = require('../src/public.cjs');
  const modulePath = require.resolve('../src/native-entry.cjs');
  const originalModule = require.cache[modulePath];
  const preload = path.join(h.base, 'preload.cjs');
  // The manager is a substitute and the managed scratch ancestors remain
  // private. Simulate only the shared scope check across the real role processes.
  const capture = async workspace => {
    const st = await require('node:fs/promises').stat(workspace.root, { bigint: true });
    return { root: workspace.root, rootIdentity: st.dev + ':' + st.ino, dev: st.dev, gid: workspace.filesystemTrust.gid,
      verify() {}, async verifyAcl() {}, async verifyRead() {}, async verifyObjectAcl() {}, async verifyRootHandle() {},
      validateObject(file) {
        if (file.gid !== BigInt(workspace.filesystemTrust.gid) || (file.mode & 0o777n) !== 0o660n) throw new Error('TEST_FILE_MODE');
      } };
  };
  await fs.writeFile(preload, 'require(' + JSON.stringify(require.resolve('../src/public.cjs')) +
    ').captureWorkspace = ' + capture.toString() + ';', { mode: 0o600 });
  const gid = process.getegid();
  const workspace = { ...h.workspace, commands: false, write: mode === 'trusted-group',
    filesystemTrust: { mode, gid } };
  const save = () => fs.writeFile(h.configPath, JSON.stringify({ version: 2, workspaces: [workspace] }));
  await save();
  let call;
  t.mock.method(trust, 'captureWorkspace', capture);
  try {
    delete require.cache[modulePath];
    call = require(modulePath).startNativeEntry;
  } finally {
    require.cache[modulePath] = originalModule;
  }
  let readyResolve;
  const readyPromise = new Promise(resolve => { readyResolve = resolve; });
  const running = call({ entryDir: h.entryDir, configPath: h.configPath,
    workspaceId: workspace.id, transportDirectory: h.transportDirectory, durationMs: 60000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: h.makeBindManager({ preload }), publishReady: readyResolve });
  const options = { entryDir: h.entryDir, configPath: h.configPath };
  t.after(() => stopNativeEntry(options).catch(() => {}));
  const ready = await Promise.race([readyPromise, running.then(() => { throw new Error('Native shared entry closed before ready'); })]);
  const opened = await inspectNativeEntry(options);
  assert.equal(opened.saved.workspaceTrust, trust.workspaceTrustKey(workspace));
  const nonce = crypto.randomBytes(32).toString('hex');
  const response = await fetch('http://127.0.0.1:' + ready.port + '/healthz', {
    headers: { 'x-localbridge-ingress-challenge': nonce }
  });
  assert.equal(response.status, 200);
  const expected = require('../src/worker-product-wire.cjs').ingressProof(workspace, nonce,
    opened.workerRuntimeInstanceId, opened.generationId, opened.mcpRuntimeInstanceId);
  assert.equal((await response.json()).proof, expected);

  const client = new Client({ name: 'shared-worker-test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + ready.port + '/mcp/' + workspace.token)));
  try {
    const tools = (await client.listTools()).tools;
    assert.equal(tools.some(tool => tool.name === 'run_command'), false);
    assert.equal(tools.some(tool => tool.name === 'write_file'), workspace.write);
    if (workspace.write) {
      const created = await client.callTool({ name: 'write_file', arguments: {
        path: 'from-native.txt', content: 'fixture data', expectedVersion: 'new'
      } });
      assert.equal(created.structuredContent.created, true);
      const st = await fs.stat(path.join(h.workspaceRoot, 'from-native.txt'));
      assert.equal(st.mode & 0o777, 0o660);
      assert.equal(st.gid, gid);
    }
    const info = await client.callTool({ name: 'workspace_info', arguments: {} });
    assert.equal(info.structuredContent.commands, false);
  } finally { await client.close(); }
  // Exercise both foreground transport contracts against the real MCP child's
  // nonce proof, with a private socket and a substitute Tailscale daemon.
  const socketDir = await mkTempDir('.lb-state-fixture-', { location: 'credential-state' });
  const socketPath = path.join(socketDir, 'fake.sock'), daemon = net.createServer();
  t.after(async () => {
    if (daemon.listening) await new Promise(resolve => daemon.close(resolve));
    await fs.rm(socketDir, { recursive: true, force: true });
  });
  await new Promise((resolve, reject) => { daemon.once('error', reject); daemon.listen(socketPath, resolve); });
  await fs.chmod(socketPath, 0o600);
  const ingressFile = require.resolve('../src/native-https-ingress.cjs');
  const oldIngress = require.cache[ingressFile];
  delete require.cache[ingressFile];
  const ingressModule = require(ingressFile);
  if (oldIngress) require.cache[ingressFile] = oldIngress; else delete require.cache[ingressFile];
  async function transport(transport) {
    let active = false;
    const host = 'native-fixture.test.ts.net', port = transport === 'serve' ? 443 : 8443;
    const launch = await ingressModule.startIsolatedNativeHttpsIngress({
      ...options, workspaceId: workspace.id, transport, executable: process.execPath, socketPath,
      ack: ingressModule.NATIVE_HTTPS_INGRESS_ACK, watchdogMs: 60000
    }, {
      run: async (_binary, args) => {
        assert.ok(args.includes('status'));
        const entry = { TCP: { [port]: { HTTPS: true } },
          Web: { [host + ':' + port]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:' + ready.port } } } },
          ...(transport === 'funnel' ? { AllowFunnel: { [host + ':' + port]: true } } : {}) };
        return { stdout: JSON.stringify(args[1] === 'status'
          ? { BackendState: 'Running', Self: { Online: true, DNSName: host } }
          : active ? { Foreground: { fixture: entry } } : {}) };
      },
      spawnChild: (_binary, args) => {
        assert.equal(args[1], transport);
        const child = new (require('node:events').EventEmitter)();
        child.pid = 424242;
        active = true;
        child.kill = () => { active = false; setImmediate(() => child.emit('exit', 0, 'SIGTERM')); };
        return child;
      }
    });
    t.after(() => launch.stop());
    return { launch, active: () => active };
  }
  const serve = await transport('serve');
  assert.equal(serve.active(), true);
  assert.equal((await serve.launch.stop()).routeRevoked, true);
  const funnel = await transport('funnel');
  const handoff = await handoffNativeEntry(options);
  assert.equal(handoff.state, 'ready');
  await funnel.launch.checkLifecycle();
  assert.equal(funnel.active(), true);

  const after = await inspectNativeEntry(options);
  assert.equal(after.generationId, opened.generationId);
  assert.equal(after.saved.workspaceTrust, opened.saved.workspaceTrust);
  workspace.filesystemTrust.gid = gid + 1;
  await save();
  await funnel.launch.checkLifecycle();
  assert.equal((await funnel.launch.waitUntilStopped()).routeRevoked, true);
  await running;
  const closed = await inspectNativeEntry(options);
  assert.equal(closed.archiveRecoveryAvailable, false);
  assert.equal(closed.state, 'closed');
});

test('closed evidence requires a matching receipt and affirmative terminal cleanup', () => {
  const { nativeClosedEvidenceChecks } = require('../src/native-entry.cjs');
  const closed = ownerOutcome => ({ state: 'closed', ownerOutcome });
  const receipt = ownerOutcome => ({ present: true, ownerOutcome });
  const verified = { phase: 'closed', terminalCleanupVerified: true, reason: 'stop' };
  const passes = (entry, saved) => Object.values(nativeClosedEvidenceChecks(entry, saved)).every(Boolean);
  assert.equal(passes(closed(verified), receipt({ ...verified })), true);
  assert.equal(passes(closed(verified), { present: false }), false);
  assert.equal(passes(closed(verified), receipt({ ...verified, reason: 'panic' })), false);
  for (const legacy of [{ phase: 'closed' }, { phase: 'closed', terminalCleanupVerified: false }]) {
    const checks = nativeClosedEvidenceChecks(closed(legacy), receipt(legacy));
    assert.equal(checks.closedReceiptVerifiedIfClosed, true);
    assert.equal(checks.terminalCleanupVerifiedIfClosed, false);
  }
});
