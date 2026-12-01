'use strict';
// P4 official @modelcontextprotocol/sdk Client + StreamableHTTPClientTransport
// conformance suite against the P3 Native entry lifecycle and read-only archive.
// Evidence level: local SDK conformance (real Node processes, private sockets,
// substitute systemd manager). Real cloud/CLI clients are tracked separately.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { buildReadyTransport } = require('../src/ready-transport.cjs');
const { createSystemdInstanceDriver } = require('../src/worker-systemd.cjs');
const { createNativeProduct } = require('../src/worker-native-product.cjs');
const { attachNativeClosedArchiveBackend } = require('../src/worker-mcp.cjs');
const { createApp } = require('../src/server.cjs');
const {
  NATIVE_ENTRY_ACK,
  inspectNativeEntry, startNativeEntry, handoffNativeEntry, stopNativeEntry
} = require('../src/native-entry.cjs');
const { stopFixtureProcess } = require('./fixtures/worker-fixture-process.cjs');

const CODING_CATALOG = require('./fixtures/coding-main-catalog.json');

async function openSdkClient(port, token, name = 'p4-sdk-client') {
  const url = new URL('http://127.0.0.1:' + port + '/mcp/' + token);
  const transport = new StreamableHTTPClientTransport(url);
  const client = new Client({ name, version: '1.0.0' }, { capabilities: {} });
  await client.connect(transport);
  return {
    client,
    transport,
    get sessionId() { return transport.sessionId; },
    async close() {
      await transport.terminateSession().catch(() => {});
      await client.close().catch(() => {});
    }
  };
}

async function createP4Harness(t) {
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
    id: 'p4-sdk-ws', name: 'P4 SDK Conformance Workspace', root: workspaceRoot,
    token: crypto.randomBytes(32).toString('hex'), enabled: true,
    write: true, commands: true, shell: false, desktop: false
  };
  await fs.writeFile(configPath, JSON.stringify({ version: 2, workspaces: [workspace] }, null, 2), { mode: 0o600 });

  let idx = 0;
  let currentChildren = {};
  function bindManager() {
    return async ({ registry }) => {
      const notifySocket = path.join(base, 'ready-' + (++idx) + '.sock');
      const receiver = spawn('/usr/bin/python3', ['-u', path.join(__dirname, 'fixtures/ready-receiver.py'), notifySocket, 'native'],
        { stdio: ['ignore', 'pipe', 'pipe'] });
      receivers.push(receiver);
      const children = {}, props = {}, descendants = new Set(), stopCalls = [];
      currentChildren = children;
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
      const own = `/user.slice/user-${uid}.slice/user@${uid}.service/app.slice/p4-sdk-owner.scope`;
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
      const driver = createSystemdInstanceDriver({
        registry, command: query, readText, readdir: async () => [],
        nativeProduct: true, stagedGuardPolicy: true, allowStop: false
      });
      return {
        startSession: () => createNativeProduct({
          registry, driver, command, transportDirectory,
          registrationPublicationCoordination: true, localMaintenance: true, localOwnerHost: true
        }).start()
      };
    };
  }
  return { base, workspaceRoot, entryDir, transportDirectory, configPath, workspace, bindManager, get children() { return currentChildren; } };
}

test('P4 SDK conformance: Streamable HTTP handshake, auth boundaries, 16-tool catalog, coding/jobs, EV-01/EV-02 handoff and EV-03 archive recovery', { timeout: 90000 }, async t => {
  const h = await createP4Harness(t);
  let readyResolve;
  const readyPromise = new Promise(resolve => { readyResolve = resolve; });
  const runPromise = startNativeEntry({
    entryDir: h.entryDir, configPath: h.configPath, workspaceId: h.workspace.id,
    transportDirectory: h.transportDirectory, durationMs: 60000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: h.bindManager(), publishReady: readyResolve });
  runPromise.catch(() => {});
  t.after(async () => {
    await stopNativeEntry({ entryDir: h.entryDir, reason: 'stop' }).catch(() => {});
    await runPromise.catch(() => {});
  });

  const ready = await readyPromise;
  const endpoint = 'http://127.0.0.1:' + ready.port + '/mcp/' + h.workspace.token;

  // 1. Transport & auth boundaries
  const originDenied = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
  });
  assert.equal(originDenied.status, 403);
  const badToken = await fetch('http://127.0.0.1:' + ready.port + '/mcp/' + crypto.randomBytes(32).toString('hex'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
  });
  assert.equal(badToken.status, 404);
  const initRequired = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
  });
  assert.equal(initRequired.status, 400);
  const badSession = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'Mcp-Session-Id': crypto.randomUUID() },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
  });
  assert.equal(badSession.status, 404);

  // 2. Official SDK Client connect + 16-tool Coding catalog check
  const sdkA = await openSdkClient(ready.port, h.workspace.token, 'p4-sdk-a');
  t.after(() => sdkA.close());
  assert.ok(sdkA.sessionId);
  const { tools } = await sdkA.client.listTools();
  const toolNames = tools.map(item => item.name).sort();
  const expectedNames = Object.keys(CODING_CATALOG.tools).sort();
  assert.deepEqual(toolNames, expectedNames);
  assert.equal(tools.find(item => item.name === 'run_command').inputSchema.properties.submissionId, undefined);

  const connA = (await sdkA.client.callTool({ name: 'connection_info', arguments: {} })).structuredContent;
  assert.equal(connA.commandPersistence, 'worker-native');
  assert.equal(connA.commandBackend.kind, 'native-worker-mcp-v1');
  assert.equal(connA.commandBackend.workerGenerationId, ready.generationId);
  assert.equal(connA.commandBackend.explicitMaintenanceHandoff, true);
  assert.equal(connA.commandBackend.handoffSemantics, 'owner-child-replace');
  assert.equal(connA.commandRecovery.advisoryOnly, true);
  assert.equal(connA.commandRecovery.grantsPermissions, false);
  assert.equal(connA.commandRecovery.renewsAccess, false);
  assert.equal(connA.commandRecovery.automaticReplay, false);
  assert.equal(connA.accessWindow.expiresAt, ready.deadline);

  // 3. Versioned write, patch, STALE_FILE & PATCH_CONFLICT
  const w1 = (await sdkA.client.callTool({ name: 'write_file', arguments: { path: 'app.txt', expectedVersion: 'new', content: 'alpha\nbeta\n' } })).structuredContent;
  const p1 = (await sdkA.client.callTool({ name: 'apply_patch', arguments: { path: 'app.txt', expectedVersion: w1.version, hunks: [{ oldText: 'beta', newText: 'gamma' }] } })).structuredContent;
  assert.equal(p1.hunksApplied, 1);
  const stale = await sdkA.client.callTool({ name: 'write_file', arguments: { path: 'app.txt', expectedVersion: w1.version, content: 'stale\n' } });
  assert.equal(stale.isError, true);
  assert.equal(stale.structuredContent.error.code, 'STALE_FILE');
  const conflict = await sdkA.client.callTool({ name: 'apply_patch', arguments: { path: 'app.txt', expectedVersion: p1.version, hunks: [{ oldText: 'missing-anchor', newText: 'x' }] } });
  assert.equal(conflict.isError, true);
  assert.equal(conflict.structuredContent.error.code, 'PATCH_CONFLICT');

  // 4. Nonzero exit, timeout, cancel & EV-01 reconnect
  const nonzero = (await sdkA.client.callTool({ name: 'run_command', arguments: { command: 'printf "ERR7"; exit 7', waitMs: 3000 } })).structuredContent;
  assert.equal(nonzero.completed, true);
  assert.equal(nonzero.success, false);
  assert.equal(nonzero.exitCode, 7);

  const timedOut = (await sdkA.client.callTool({ name: 'run_command', arguments: { command: 'sleep 5', timeoutSeconds: 1, waitMs: 4000 } })).structuredContent;
  assert.equal(timedOut.completed, true);
  assert.equal(timedOut.status, 'killed');
  assert.equal(timedOut.reason, 'timeout');

  const toCancel = (await sdkA.client.callTool({ name: 'run_command', arguments: { command: 'sleep 20', timeoutSeconds: 25 } })).structuredContent;
  await sdkA.close();

  // EV-01: fresh SDK session reconnects and cancels original jobId
  const sdkA2 = await openSdkClient(ready.port, h.workspace.token, 'p4-sdk-a2');
  t.after(() => sdkA2.close());
  const cancelled = (await sdkA2.client.callTool({ name: 'cancel_command', arguments: { jobId: toCancel.jobId } })).structuredContent;
  assert.equal(cancelled.cancelRequested, true);
  const cancelledOut = (await sdkA2.client.callTool({ name: 'get_command_output', arguments: { jobId: toCancel.jobId, waitMs: 4000 } })).structuredContent;
  assert.equal(cancelledOut.reason, 'cancelled');

  // 5. EV-02: Barrier-synchronized explicit maintenance handoff
  await sdkA2.client.callTool({
    name: 'write_file',
    arguments: { path: 'barrier.sh', expectedVersion: 'new', content: 'printf x >> counter\nwhile [ ! -f release ]; do sleep 0.05; done\nprintf "SDK-HANDOFF-UTF8-中文\\n"\n' }
  });
  const barrierJob = (await sdkA2.client.callTool({ name: 'run_command', arguments: { command: 'bash barrier.sh', timeoutSeconds: 25 } })).structuredContent;
  assert.equal(barrierJob.completed, false);
  const lockPath = path.join(ready.stateDir, 'jobs', '.lock');
  const lockBefore = await fs.lstat(lockPath);

  const handed = await handoffNativeEntry({ entryDir: h.entryDir });
  assert.equal(handed.state, 'ready');
  assert.equal(handed.port, ready.port);
  assert.notEqual(handed.currentMcp.runtimeInstanceId, connA.runtimeInstanceId);
  assert.equal(handed.archiveLockPreserved, true);
  const lockAfter = await fs.lstat(lockPath);
  assert.equal(lockAfter.dev, lockBefore.dev);
  assert.equal(lockAfter.ino, lockBefore.ino);

  const sdkB = await openSdkClient(handed.port, h.workspace.token, 'p4-sdk-b');
  t.after(() => sdkB.close());
  const connB = (await sdkB.client.callTool({ name: 'connection_info', arguments: {} })).structuredContent;
  assert.equal(connB.runtimeInstanceId, handed.currentMcp.runtimeInstanceId);
  assert.equal(connB.commandBackend.workerRuntimeInstanceId, ready.workerRuntimeInstanceId);
  assert.equal(connB.commandBackend.workerGenerationId, ready.generationId);
  assert.equal(connB.accessWindow.expiresAt, ready.deadline);
  assert.equal((await sdkB.client.callTool({ name: 'get_command_output', arguments: { jobId: barrierJob.jobId } })).structuredContent.status, 'running');

  await sdkB.client.callTool({ name: 'write_file', arguments: { path: 'release', expectedVersion: 'new', content: 'go' } });
  const doneBarrier = (await sdkB.client.callTool({ name: 'get_command_output', arguments: { jobId: barrierJob.jobId, waitMs: 5000, logOffset: 0, logBytes: 12 } })).structuredContent;
  assert.equal(doneBarrier.success, true);
  let full = doneBarrier.archivedLog.content, next = doneBarrier.archivedLog.nextOffset, more = doneBarrier.archivedLog.hasMore;
  while (more) {
    const p = (await sdkB.client.callTool({ name: 'get_command_output', arguments: { jobId: barrierJob.jobId, logOffset: next, logBytes: 12 } })).structuredContent;
    full += p.archivedLog.content; next = p.archivedLog.nextOffset; more = p.archivedLog.hasMore;
  }
  assert.equal(full, 'SDK-HANDOFF-UTF8-中文\n');
  assert.equal((await sdkB.client.callTool({ name: 'read_file', arguments: { path: 'counter' } })).structuredContent.content, 'x');
  await sdkB.close();

  // 6. Verified stop & EV-03 post-shutdown read-only archive recovery via official SDK Client
  const stopped = await stopNativeEntry({ entryDir: h.entryDir, reason: 'stop' });
  assert.equal(stopped.state, 'closed');
  await runPromise;
  await assert.rejects(fs.lstat(lockPath), { code: 'ENOENT' });

  const archiveBackend = await attachNativeClosedArchiveBackend(ready.descriptorPath);
  const archiveApp = createApp({ configPath: archiveBackend.configPath, commandBackend: archiveBackend, audit: { record: async () => {} } });
  const archiveSrv = await new Promise((res, rej) => { const s = archiveApp.app.listen(0, '127.0.0.1', () => res(s)); s.once('error', rej); });
  t.after(async () => { await archiveApp.close(); archiveSrv.closeAllConnections(); await new Promise(r => archiveSrv.close(r)); });

  const sdkArchive = await openSdkClient(archiveSrv.address().port, h.workspace.token, 'p4-sdk-archive');
  t.after(() => sdkArchive.close());
  const archiveTools = (await sdkArchive.client.listTools()).tools.map(item => item.name);
  assert.equal(archiveTools.includes('run_command'), false);
  assert.equal(archiveTools.includes('write_file'), false);
  assert.equal(archiveTools.includes('list_commands'), true);
  assert.equal(archiveTools.includes('get_command_output'), true);
  const aOut = (await sdkArchive.client.callTool({ name: 'get_command_output', arguments: { jobId: barrierJob.jobId, logOffset: 0 } })).structuredContent;
  assert.equal(aOut.historyRecovered, true);
  assert.equal(aOut.archivedLog.content, 'SDK-HANDOFF-UTF8-中文\n');
  await assert.rejects(fs.lstat(lockPath), { code: 'ENOENT' });
});

test('P4 SDK conformance: unexpected Worker exit withdraws ready and refuses new commands with zero side effects', { timeout: 60000 }, async t => {
  const h = await createP4Harness(t);
  let readyResolve;
  const readyPromise = new Promise(resolve => { readyResolve = resolve; });
  const runPromise = startNativeEntry({
    entryDir: h.entryDir, configPath: h.configPath, workspaceId: h.workspace.id,
    transportDirectory: h.transportDirectory, durationMs: 45000, ack: NATIVE_ENTRY_ACK
  }, { bindManager: h.bindManager(), publishReady: readyResolve });

  const ready = await readyPromise;
  const sdk = await openSdkClient(ready.port, h.workspace.token, 'p4-sdk-crash');
  t.after(() => sdk.close());

  // Kill the worker process unexpectedly.
  assert.equal(h.children.worker.child.kill('SIGKILL'), true);
  await h.children.worker.exited;

  // Healthz / status immediately withdraw ready; new run_command fails with zero side effects.
  const healthRes = await fetch('http://127.0.0.1:' + ready.port + '/healthz', { signal: AbortSignal.timeout(4000) }).catch(() => null);
  assert.ok(!healthRes || healthRes.status === 503);
  const inspected = await inspectNativeEntry({ entryDir: h.entryDir });
  assert.notEqual(inspected.state, 'ready');
  try {
    const failed = await sdk.client.callTool({ name: 'run_command', arguments: { command: 'touch must-not-exist' } });
    assert.equal(failed.isError, true);
  } catch { /* Transport disconnect after owner/child teardown is also a valid refusal. */ }
  await assert.rejects(fs.stat(path.join(h.workspaceRoot, 'must-not-exist')), { code: 'ENOENT' });

  await stopNativeEntry({ entryDir: h.entryDir, reason: 'stop' }).catch(() => {});
  await runPromise.catch(() => {});
});
