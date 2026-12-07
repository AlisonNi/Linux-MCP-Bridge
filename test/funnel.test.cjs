'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const { EventEmitter } = require('node:events');
const { Funnel, ownedRoute } = require('../src/funnel.cjs');

const host = 'rk.fixture.ts.net';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(condition, timeoutMs = 2000) {
  const end = performance.now() + timeoutMs;
  while (!condition()) { if (performance.now() > end) throw new Error('condition timeout'); await wait(5); }
}
function route(port = 18794, id = 'test-session') {
  return { Foreground: { [id]: { TCP: { '443': { HTTPS: true } },
    Web: { [host + ':443']: { Handlers: { '/': { Proxy: 'http://127.0.0.1:' + port } } } },
    AllowFunnel: { [host + ':443']: true } } } };
}
async function fixture(t, overrides = {}) {
  // Separate private socket in the already masked state subtree; never query the actual daemon.
  const parent = path.join(os.homedir(), '.local/state/localbridge-linux');
  await fs.mkdir(parent, { recursive: true, mode: 0o700 });
  // LB_TEMP_EXCEPTION: credentials/socket fixture must remain in the masked LocalBridge state root; t.after cleans it.
  const dir = await mkTempDir('.lb-state-fixture-', { location: 'credential-state' });
  const socketPath = path.join(dir, 'fixture.sock'), socket = net.createServer();
  await new Promise(resolve => socket.listen(socketPath, resolve)); await fs.chmod(socketPath, 0o600);
  const f = { dir, socketPath, config: {}, calls: [], children: [], beforeCleanup: [], online: true, dns: host, health: true, queryFailure: false, keepRule: false };
  f.run = async (_exe, args) => {
    f.calls.push(args); assert.equal(args[0], '--socket=' + socketPath);
    if (f.queryFailure) throw new Error('SECRET_AUTH_URL');
    return { stdout: JSON.stringify(args[1] === 'status' ? { BackendState: 'Running', Self: { Online: f.online, DNSName: f.dns }, AuthURL: 'SECRET_AUTH_URL' } : f.config) };
  };
  f.spawn = (_exe, args, options) => {
    assert.deepEqual(options.stdio, ['ignore', 'ignore', 'ignore']);
    f.calls.push(args); assert.deepEqual(args.slice(0, 3), ['--socket=' + socketPath, 'funnel', '--https=443']);
    const c = new EventEmitter(); c.args = args; c.exitCode = null; c.signalCode = null; c.signals = [];
    const id = 'session-' + f.children.length;
    f.config = route(Number(args[3].split(':').pop()), id);
    c.finish = (code, signal) => {
      c.exitCode = code; c.signalCode = signal;
      if (!f.keepRule) { delete f.config.Foreground?.[id]; if (f.config.Foreground && !Object.keys(f.config.Foreground).length) delete f.config.Foreground; }
      setImmediate(() => c.emit('close', code, signal));
    };
    c.kill = signal => { c.signals.push(signal); if (!f.ignoreAll && !(f.ignoreTerm && signal === 'SIGTERM')) c.finish(null, signal); return true; };
    f.children.push(c); return c;
  };
  f.options = { executable: process.execPath, socketPath, run: f.run, spawn: f.spawn,
    fetch: async () => { if (!f.health) throw new Error('SECRET_NETWORK_DETAILS'); return { ok: true, json: async () => ({ service: 'LocalBridge-Linux' }) }; },
    healthIntervalMs: 0, queryTimeoutMs: 50, startTimeoutMs: 100, pollMs: 5,
    cleanupTimeoutMs: 100, killGraceMs: 10, killWaitMs: 10, retryDelays: [5], ...overrides };
  const adapters = [];
  f.adapter = extra => { const a = new Funnel(() => {}, { ...f.options, ...extra }); adapters.push(a); return a; };
  t.after(async () => {
    for (const close of f.beforeCleanup) await close();
    for (const a of adapters) await a.stop();
    await new Promise(resolve => socket.close(resolve)); await fs.rm(dir, { recursive: true, force: true });
  });
  return f;
}

test('Funnel refuses existing/unknown routes and private socket failures before any publication', async t => {
  const f = await fixture(t);
  for (const config of [route(), { FutureRules: {} }, { TCP: { '443': { HTTPS: true } } }]) {
    f.config = config;
    await assert.rejects(f.adapter().prepare(), /EXISTING_OR_UNKNOWN_CONFIG/);
  }
  f.config = {}; f.online = false; await assert.rejects(f.adapter().prepare(), /DAEMON_NOT_READY/);
  f.online = true; f.dns = 'SECRET_AUTH_URL'; await assert.rejects(f.adapter().prepare(), /DNS_UNVERIFIED/);
  await fs.chmod(f.socketPath, 0o666);
  await assert.rejects(f.adapter().prepare(), /PRIVATE_SOCKET_INVALID/);
  assert.equal(f.children.length, 0);
});

test('Funnel owns only the exact HTTPS foreground target, validates health, and verifies stop', async t => {
  const f = await fixture(t), a = f.adapter();
  assert.equal(await a.start(18794), 'https://' + host);
  await a.probe(); assert.equal(a.status().health.state, 'healthy');
  assert.equal((await fs.stat(path.join(f.dir, 'localbridge-funnel.lock'))).mode & 0o777, 0o600);
  const cleanup = await a.stop();
  assert.equal(cleanup.state, 'verified');
  assert.equal(cleanup.childExitObserved, true);
  assert.equal(cleanup.daemonConfigClearObserved, true);
  assert.equal(cleanup.externalReachability, 'unverified');
  assert.equal(a.status().state, 'off');
  assert.deepEqual(f.config, {}); await assert.rejects(fs.stat(path.join(f.dir, 'localbridge-funnel.lock')), /ENOENT/);
  assert.deepEqual(f.children[0].signals, ['SIGTERM']);
  assert.ok(f.calls.every(args => args[0].startsWith('--socket=')));
  assert.ok(f.calls.every(args => !args.some(arg => ['--bg', '--yes', 'off', 'reset', 'down', 'up'].includes(arg))));
  assert.doesNotMatch(JSON.stringify(a.status()), /SECRET_|session-0|fixture.sock/);
});

test('Funnel health failure retains the same address and CLI, then recovers', async t => {
  const f = await fixture(t), a = f.adapter(); await a.start(18794);
  f.health = false; await a.probe(); assert.equal(a.status().state, 'degraded');
  assert.equal(a.status().url, 'https://' + host); assert.equal(f.children.length, 1);
  assert.doesNotMatch(JSON.stringify(a.status()), /SECRET_NETWORK_DETAILS/);
  f.health = true; await a.probe(); assert.equal(a.status().health.state, 'healthy');
});

test('Funnel unexpected foreign rule remains intact and stop reports cleanup warning', async t => {
  const f = await fixture(t), a = f.adapter(); await a.start(18794);
  f.config.Web = { 'foreign.ts.net:443': { Handlers: { '/': { Proxy: 'http://127.0.0.1:9999' } } } };
  const report = await a.stop(); assert.equal(report.state, 'warning'); assert.equal(a.status().state, 'cleanup-warning');
  assert.ok(f.config.Web['foreign.ts.net:443']); assert.ok(await fs.stat(path.join(f.dir, 'localbridge-funnel.lock')));
});

test('Funnel unknown cleanup is never reported as off; raw CLI errors stay private', async t => {
  const f = await fixture(t), a = f.adapter(); await a.start(18794); f.queryFailure = true;
  assert.equal((await a.stop()).state, 'warning');
  assert.doesNotMatch(JSON.stringify(a.status()), /SECRET_AUTH_URL/);
});

test('Funnel CLI crash reconnects only after empty configuration and keeps a fixed identity', async t => {
  const f = await fixture(t), a = f.adapter(); await a.start(18794);
  f.children[0].finish(1, null); await until(() => f.children.length === 2 && a.state === 'running');
  assert.equal(a.status().url, 'https://' + host); assert.equal(a.status().addressChanged, false);
  f.dns = 'new.fixture.ts.net'; f.children[1].finish(1, null);
  await until(() => a.state === 'error'); assert.equal(a.error, 'FUNNEL_IDENTITY_CHANGED'); assert.equal(f.children.length, 2);
});

test('Funnel ignores a stale rule probe after its own CLI exits and reconnects', async t => {
  const f = await fixture(t), unsafe = [];
  const a = f.adapter({ queryTimeoutMs: 1000, retryDelays: [100], onUnsafe: code => unsafe.push(code) });
  await a.start(18794);
  const original = a.child;
  let releaseQuery, queryStarted = false;
  const gate = new Promise(resolve => { releaseQuery = resolve; });
  a.run = async (...args) => {
    queryStarted = true; await gate;
    return f.run(...args);
  };
  const probing = a.probe();
  await until(() => queryStarted);
  original.finish(1, null);
  await until(() => original.signalCode !== null || original.exitCode !== null);
  releaseQuery(); await probing;
  assert.deepEqual(unsafe, []);
  await until(() => f.children.length === 2 && a.state === 'running');
  assert.equal(a.url, 'https://' + host);
});

test('Funnel still rejects missing rules while its owned CLI is alive', async t => {
  const f = await fixture(t), unsafe = [];
  const a = f.adapter({ onUnsafe: code => unsafe.push(code) });
  await a.start(18794);
  assert.equal(a.child.exitCode, null); assert.equal(a.child.signalCode, null);
  f.config = {}; await a.probe(); await a.stop();
  assert.deepEqual(unsafe, ['FUNNEL_ROUTE_CHANGED']);
  assert.equal(a.state, 'off');
});

test('Funnel stop cancels backoff and an in-flight start; no late CLI appears', async t => {
  const f = await fixture(t), a = f.adapter({ retryDelays: [100] }); await a.start(18794);
  f.children[0].finish(1, null); await until(() => a.state === 'reconnecting');
  await a.stop(); await wait(120); assert.equal(f.children.length, 1);
  const b = f.adapter({ run: (_exe, args) => args[1] === 'status' ? new Promise(() => {}) : f.run(_exe, args) });
  const starting = assert.rejects(b.start(18794), /FUNNEL_STOPPED/); await wait(15);
  assert.equal((await b.stop()).state, 'verified'); await starting; assert.equal(f.children.length, 1);
});

test('Funnel escalates only its own stuck CLI, and retains warning if it cannot confirm exit', async t => {
  const f = await fixture(t), a = f.adapter(); f.ignoreTerm = true; await a.start(18794);
  assert.equal((await a.stop()).state, 'verified'); assert.deepEqual(f.children[0].signals, ['SIGTERM', 'SIGKILL']);
  const b = f.adapter(); f.ignoreAll = true; await b.start(18794);
  assert.equal((await b.stop()).state, 'warning'); assert.equal(b.status().state, 'cleanup-warning');
});

test('Funnel lease refuses a live owner, but reclaims a dead owner only with no rules', async t => {
  const f = await fixture(t), a = f.adapter(); await a.start(18794);
  f.config = {}; const b = f.adapter(); await assert.rejects(b.start(18795), /OWNER_ACTIVE/);
  await a.stop();
  const lock = path.join(f.dir, 'localbridge-funnel.lock');
  await fs.writeFile(lock, JSON.stringify({ version: 1, nonce: 'stale', owner: { pid: 1, bootId: 'old-boot', startTicks: '1' }, child: null }), { mode: 0o600 });
  const c = f.adapter(); await c.start(18794); assert.equal(f.children.length, 2); await c.stop();
});

test('Funnel strict foreground recognition rejects unrelated routes and forwarding options', () => {
  assert.ok(ownedRoute(route(), host, 18794));
  for (const change of [r => { r.Foreground.other = r.Foreground['test-session']; },
    r => { r.Foreground = [r.Foreground['test-session']]; },
    r => { r.Foreground['test-session'].TCP['443'].TCPForward = '127.0.0.1:22'; },
    r => { r.Web = {}; r.AllowFunnel = { x: true }; }]) {
    const r = route(); change(r); assert.equal(ownedRoute(r, host, 18794), null);
  }
});

test('Funnel uses a real owned child and read-only query subprocesses against a fake CLI, never a public daemon', async t => {
  const f = await fixture(t), cli = path.join(f.dir, 'fake-tailscale.cjs');
  await fs.writeFile(cli, '#!' + process.execPath + '\n' + `
const fs=require('node:fs'),path=require('node:path');
const args=process.argv.slice(2),file=path.join(path.dirname(args[0].slice(9)),'fake-rules.json');
if(args[1]==='status'){console.log(JSON.stringify({BackendState:'Running',Self:{Online:true,DNSName:${JSON.stringify(host)}}}));}
else if(args[2]==='status'){console.log(fs.existsSync(file)?fs.readFileSync(file,'utf8'):'{}');}
else{
 const port=Number(args[3].split(':').pop());
 fs.writeFileSync(file,JSON.stringify({Foreground:{owned:{TCP:{443:{HTTPS:true}},Web:{[${JSON.stringify(host)}+':443']:{Handlers:{'/':{Proxy:'http://127.0.0.1:'+port}}}},AllowFunnel:{[${JSON.stringify(host)}+':443']:true}}}}),{mode:0o600});
 process.on('SIGTERM',()=>{fs.writeFileSync(file,'{}');process.exit(0);});setInterval(()=>{},1000);
}
`, { mode: 0o700 });
  const cp = require('node:child_process'), { promisify } = require('node:util');
  const a = f.adapter({ executable: cli, run: promisify(cp.execFile), spawn: cp.spawn,
    queryTimeoutMs: 1500, startTimeoutMs: 3000, cleanupTimeoutMs: 4000, killGraceMs: 500, pollMs: 25 });
  await a.start(18794);
  const lease = JSON.parse(await fs.readFile(path.join(f.dir, 'localbridge-funnel.lock'), 'utf8'));
  assert.equal(lease.owner.pid, process.pid); assert.equal(lease.child.pid, a.child.pid); assert.match(lease.child.startTicks, /^\d+$/);
  assert.equal(lease.foregroundId, 'owned');
  const root = await mkTempDir('.lb-managed-restart-');
  f.beforeCleanup.push(() => fs.rm(root, { recursive: true, force: true }));
  const config = path.join(f.dir, 'workspaces.json'), status = path.join(f.dir, 'status.json');
  await require('../src/setup.cjs').init(root, 'managed restart', config, path.join(f.dir, 'audit.jsonl'));
  await fs.writeFile(status, JSON.stringify({ pid: process.pid, state: 'running', port: 18794, tunnel: { mode: 'funnel' } }), { mode: 0o600 });
  const { checkFunnel } = require('../scripts/funnel-check.cjs');
  const settings = { executable: cli, socketPath: f.socketPath, workspaceConfig: config };
  await assert.rejects(checkFunnel(settings), /EXISTING_OR_UNKNOWN_CONFIG/);
  assert.equal((await checkFunnel({ ...settings, managedStatusPath: status, managedPid: process.pid })).ready, true);
  await assert.rejects(checkFunnel({ ...settings, managedStatusPath: status, managedPid: process.pid + 1 }), /RESTART_STATUS_UNVERIFIED/);
  await fs.writeFile(path.join(f.dir, 'localbridge-funnel.lock'), JSON.stringify({ ...lease, foregroundId: 'foreign' }), { mode: 0o600 });
  await assert.rejects(checkFunnel({ ...settings, managedStatusPath: status, managedPid: process.pid }), /RESTART_OWNER_UNVERIFIED/);
  await fs.writeFile(path.join(f.dir, 'localbridge-funnel.lock'), JSON.stringify({ ...lease, owner: { pid: process.pid } }), { mode: 0o600 });
  await assert.rejects(checkFunnel({ ...settings, managedStatusPath: status, managedPid: process.pid }), /RESTART_OWNER_UNVERIFIED/);
  await fs.writeFile(path.join(f.dir, 'localbridge-funnel.lock'), JSON.stringify(lease), { mode: 0o600 });
  assert.equal((await a.stop()).state, 'verified'); assert.ok(a.child.exitCode !== null || a.child.signalCode !== null);
  assert.equal(await fs.readFile(path.join(f.dir, 'fake-rules.json'), 'utf8'), '{}');
});

test('Funnel preflight optionally waits for the daemon and still refuses existing rules', async t => {
  const f = await fixture(t), root = await mkTempDir('.lb-funnel-workspace-');
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const config = path.join(f.dir, 'workspaces.json');
  await require('../src/setup.cjs').init(root, 'daemon readiness', config, path.join(f.dir, 'audit.jsonl'));
  const { checkFunnel } = require('../scripts/funnel-check.cjs');
  const options = { ...f.options, workspaceConfig: config };
  f.online = false;
  await assert.rejects(checkFunnel(options), /FUNNEL_DAEMON_NOT_READY/);
  assert.equal(f.calls.length, 1);
  await assert.rejects(checkFunnel({ ...options, daemonWaitMs: 1 }), /FUNNEL_DAEMON_NOT_READY/);

  for (const rules of [{}, route()]) {
    f.calls.length = 0;
    f.config = rules;
    const check = checkFunnel({ ...options, daemonWaitMs: 2_000, run: (exe, args) => {
      f.online = f.calls.length > 0;
      return f.run(exe, args);
    } });
    if (Object.keys(rules).length) await assert.rejects(check, /FUNNEL_EXISTING_OR_UNKNOWN_CONFIG/);
    else assert.deepEqual(await check, { ready: true });
    assert.deepEqual(f.calls.map(args => args.slice(1)), [
      ['status', '--json'], ['status', '--json'], ['funnel', 'status', '--json']
    ]);
  }
  assert.equal(f.children.length, 0);
});

async function bridgeFixture(t, extra = {}) {
  const f = await fixture(t), root = await mkTempDir('.lb-funnel-workspace-');
  const configPath = path.join(f.dir, 'workspaces.json'), auditPath = path.join(f.dir, 'audit.jsonl'), statusPath = path.join(f.dir, 'status.json');
  const setup = require('../src/setup.cjs');
  await setup.init(root, 'isolated funnel integration', configPath, auditPath);
  if (extra.configure) await extra.configure({ root, configPath });
  const pub = require('../src/public.cjs'), original = pub.assertRuntimeTrust;
  const originalShared = pub.captureWorkspace;
  let b;
  f.beforeCleanup.push(async () => { await b?.stop(); await fs.rm(root, { recursive: true, force: true }); });
  // Bridge wiring is under test. Runtime preflight has its own tests. Keep the real workspace binding here.
  pub.assertRuntimeTrust = async () => true;
  if (extra.captureWorkspace) pub.captureWorkspace = extra.captureWorkspace;
  try {
    delete require.cache[require.resolve('../src/bridge.cjs')];
    const { runBridge, PUBLIC_ACK } = require('../src/bridge.cjs');
    b = await runBridge({ configPath, auditPath, statusPath, port: 0, tunnel: true, ack: PUBLIC_ACK,
      tunnelOptions: { ...f.options, mode: 'funnel', ...(typeof extra.tunnelOptions === 'function' ? extra.tunnelOptions(f) : extra.tunnelOptions) }, ...extra.options });
  } finally {
    pub.assertRuntimeTrust = original;
    pub.captureWorkspace = originalShared;
  }
  return { f, b, root, configPath, statusPath, auditPath };
}

test('Group Read Funnel only offers read tools and withdraws on a policy change', async t => {
  const { loadConfig } = require('../src/config.cjs');
  const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
  const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
  const configEdit = async (configPath, edit) => {
    const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
    edit(config.workspaces[0]);
    await fs.writeFile(configPath, JSON.stringify(config));
  };
  let reads = 0;
  const e = await bridgeFixture(t, {
    configure: async ({ root, configPath }) => {
      await fs.writeFile(path.join(root, 'example.txt'), 'fixture data', { mode: 0o640 });
      await configEdit(configPath, w => {
        w.write = false;
        w.commands = false;
        w.filesystemTrust = { mode: 'group-read', gid: 1234 };
      });
      await assert.rejects(loadConfig(configPath), /explicitly supported/);
    },
    // The UID, ACL and ancestor policy is exercised in public.test.cjs.
    captureWorkspace: async ({ root }) => ({
      root, verify() {}, async verifyAcl() {}, async verifyRead() { reads++; }
    })
  });
  await until(() => e.b.tunnel.state === 'running');
  const [w] = await loadConfig(e.configPath, { allowSharedWorkspace: true });
  const client = new Client({ name: 'group-read-test', version: '1' });
  t.after(() => client.close());
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + e.b.instance.port + '/mcp/' + w.token)));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(),
    ['connection_info', 'find_files', 'list_directory', 'read_file', 'search_files', 'workspace_info']);
  const read = await client.callTool({ name: 'read_file', arguments: { path: 'example.txt' } });
  assert.equal(read.structuredContent.content, 'fixture data');
  assert.equal(reads, 2);
  await configEdit(e.configPath, item => { delete item.filesystemTrust; });
  await until(() => e.b.status.stopReason === 'workspace-revoked', 8000);
  assert.equal(e.b.status.tunnel.cleanup.state, 'verified');
});

test('Trusted Group Funnel publishes files but advertises no execution', async t => {
  const gid = process.getegid();
  if (!gid) return t.skip('fixture requires a nonzero service GID');
  const { loadConfig } = require('../src/config.cjs');
  const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
  const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
  const e = await bridgeFixture(t, {
    configure: async ({ configPath }) => {
      const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
      Object.assign(config.workspaces[0], { commands: false, filesystemTrust: { mode: 'trusted-group', gid } });
      await fs.writeFile(configPath, JSON.stringify(config));
    },
    captureWorkspace: async ({ root }) => ({
      root, gid, dev: (await fs.stat(root, { bigint: true })).dev,
      verify() {}, async verifyAcl() {}, async verifyRootHandle() {}, async verifyObjectAcl() {},
      validateObject(st) { assert.equal(st.mode & 0o777n, 0o660n); }
    })
  });
  const [w] = await loadConfig(e.configPath, { allowSharedWorkspace: true });
  const client = new Client({ name: 'trusted-group-test', version: '1' });
  t.after(() => client.close());
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + e.b.instance.port + '/mcp/' + w.token)));
  assert.deepEqual((await client.listTools()).tools.map(tool => tool.name).sort(),
    ['connection_info', 'create_directory', 'list_directory', 'read_file', 'workspace_info', 'write_file']);
  const created = await client.callTool({ name: 'write_file', arguments: { path: 'example', content: 'shared', expectedVersion: 'new' } });
  assert.equal(created.structuredContent.created, true);
  assert.equal((await fs.stat(path.join(e.root, 'example'))).mode & 0o777, 0o660);
});

test('workspace inode replacement revokes Jobs and verifies Funnel cleanup', async t => {
  const e = await bridgeFixture(t);
  await until(() => e.b.tunnel.state === 'running');
  const [w] = await require('../src/config.cjs').loadConfig(e.configPath);
  const job = await e.b.instance.jobs.run(w, 'sleep 60', { timeoutSeconds: 60, waitMs: 0 });
  // Keep the original inode alive until the identity check completes.
  const replacement = await mkTempDir('.lb-funnel-workspace-');
  t.after(() => fs.rm(replacement, { recursive: true, force: true }));
  await fs.rename(e.root, path.join(replacement, 'old-root'));
  await fs.mkdir(e.root, { mode: 0o700 });
  await assert.rejects(e.b.instance.jobs.run(w, 'true', { timeoutSeconds: 5 }), /PERMISSION_DENIED/);
  const denied = await fetch('http://127.0.0.1:' + e.b.instance.port + '/mcp/' + w.token).catch(() => null);
  assert.ok(denied === null || denied.status === 404);
  await until(() => e.b.status.stopReason === 'workspace-revoked', 8000);
  await e.b.stop();
  assert.equal(e.b.instance.jobs.jobs.get(job.jobId).done, true);
  assert.equal(e.b.status.tunnel.cleanup.state, 'verified');
});

test('workspace mode drift revokes idle MCP and reports an unverified Funnel removal', async t => {
  const e = await bridgeFixture(t);
  await until(() => e.b.tunnel.state === 'running');
  e.f.keepRule = true;
  await fs.chmod(e.root, 0o750);
  await until(() => e.b.status.stopReason === 'workspace-revoked', 8000);
  await e.b.stop();
  assert.equal(e.b.status.tunnel.state, 'cleanup-warning');
  assert.equal(e.b.status.tunnel.cleanup.state, 'warning');
  await assert.rejects(fetch('http://127.0.0.1:' + e.b.instance.port + '/healthz'));
});

test('bridge Funnel panic closes real jobs/backend while unknown revocation is bounded and reported', async t => {
  let freeze = false, queryStarted = false, releaseQuery;
  const queryGate = new Promise(resolve => { releaseQuery = resolve; });
  const e = await bridgeFixture(t, { tunnelOptions: f => ({ queryTimeoutMs: 10000, cleanupTimeoutMs: 12000,
    run: async (exe, args, options) => {
      if (freeze) { queryStarted = true; await queryGate; throw new Error('SECRET_QUERY_UNAVAILABLE'); }
      return f.run(exe, args, options);
    } }) });
  await until(() => e.b.tunnel.state === 'running');
  const [w] = await require('../src/config.cjs').loadConfig(e.configPath);
  const job = await e.b.instance.jobs.run(w, 'sleep 60', { timeoutSeconds: 60, waitMs: 0 });
  const running = e.b.instance.jobs.jobs.get(job.jobId); assert.equal(running.done, false);
  freeze = true; let resolved = false;
  const closing = e.b.stop('panic').then(() => { resolved = true; });
  try {
    await until(() => running.reason === 'bridge_stopped' && queryStarted);
    assert.equal(resolved, false);
    // Process startup can race TERM; allow the existing KILL/pipe grace without
    // letting the route query finish first. Do not demand completion in 600ms.
    const { LIMITS } = require('../src/jobs.cjs');
    await until(() => running.done, LIMITS.killGraceMs + LIMITS.pipeGraceMs + 2000);
    assert.equal(resolved, false);
  } finally { releaseQuery(); }
  await closing;
  await assert.rejects(fetch('http://127.0.0.1:' + e.b.instance.port + '/healthz'));
  const status = JSON.parse(await fs.readFile(e.statusPath, 'utf8'));
  assert.equal(status.state, 'panic-stopped'); assert.equal(status.tunnel.state, 'cleanup-warning');
  assert.equal(status.tunnel.cleanup.state, 'warning');
  assert.doesNotMatch(JSON.stringify(status), /SECRET_|fixture.sock|session-0/);
});

test('bridge Funnel bounded expiry verifies cleanup and does not offer until-stopped implicitly', async t => {
  let expired = false;
  const e = await bridgeFixture(t, { options: { publicMs: 180, onExpire: () => { expired = true; } } });
  await until(() => expired);
  const status = JSON.parse(await fs.readFile(e.statusPath, 'utf8'));
  assert.equal(status.state, 'expired-stopped'); assert.equal(status.tunnel.cleanup.state, 'verified');
  assert.deepEqual(e.f.config, {});
  assert.equal(e.b.stop(), e.b.stop());
  const { publicLifetime } = require('../src/bridge.cjs');
  assert.throws(() => publicLifetime({ publicHours: 0 }), /HOURS_INVALID/);
});

test('bridge Funnel ownership drift stops its backend and preserves the foreign rule and failure code', async t => {
  const e = await bridgeFixture(t); await until(() => e.b.tunnel.state === 'running');
  e.f.config.Web = { 'foreign.ts.net:443': { Handlers: { '/': { Proxy: 'http://127.0.0.1:9999' } } } };
  await e.b.tunnel.probe(); await e.b.stop();
  assert.equal(e.b.status.stopReason, 'tunnel-error'); assert.equal(e.b.status.tunnelFailure, 'FUNNEL_ROUTE_CHANGED');
  assert.equal(e.b.status.tunnel.cleanup.state, 'warning'); assert.ok(e.f.config.Web);
  await assert.rejects(fetch('http://127.0.0.1:' + e.b.instance.port + '/healthz'));
});

test('bridge Funnel startup timeout stops the temporary listener instead of silently remaining public-capable', async t => {
  const e = await bridgeFixture(t, { tunnelOptions: f => ({ startTimeoutMs: 40,
    spawn: (...args) => { const child = f.spawn(...args); f.config = {}; return child; } }) });
  await until(() => e.b.status.state === 'stopped');
  assert.equal(e.b.status.stopReason, 'tunnel-error'); assert.equal(e.b.status.tunnelFailure, 'FUNNEL_START_TIMEOUT');
  assert.equal(e.b.status.tunnel.cleanup.state, 'verified');
  await assert.rejects(fetch('http://127.0.0.1:' + e.b.instance.port + '/healthz'));
});

test('bridge Funnel rechecks the original deadline after preflight before opening a listener', async t => {
  const f = await fixture(t), root = await mkTempDir('.lb-funnel-deadline-');
  const configPath = path.join(f.dir, 'workspaces.json'), auditPath = path.join(f.dir, 'audit.jsonl');
  await require('../src/setup.cjs').init(root, 'deadline fixture', configPath, auditPath);
  const pub = require('../src/public.cjs'), original = pub.assertRuntimeTrust;
  let b;
  f.beforeCleanup.push(async () => { await b?.stop(); await fs.rm(root, { recursive: true, force: true }); });
  pub.assertRuntimeTrust = async () => true;
  try {
    delete require.cache[require.resolve('../src/bridge.cjs')];
    const { runBridge, PUBLIC_ACK } = require('../src/bridge.cjs');
    const deadline = Date.now() + 10000;
    const now = t.mock.method(Date, 'now', Date.now);
    await assert.rejects(runBridge({ configPath, auditPath, statusPath: path.join(f.dir, 'status.json'), port: 0,
      tunnel: true, ack: PUBLIC_ACK, publicHours: 1, publicUntil: new Date(deadline).toISOString(),
      tunnelOptions: { ...f.options, mode: 'funnel', queryTimeoutMs: 500, run: async (...args) => { now.mock.mockImplementation(() => deadline + 1); return f.run(...args); } }
    }).then(value => { b = value; return value; }), /PUBLIC_DEADLINE_EXPIRED/);
  } finally {
    pub.assertRuntimeTrust = original;
  }
  assert.equal(f.children.length, 0); assert.doesNotMatch(await fs.readFile(auditPath, 'utf8'), /bridge.starting/);
});

test('bridge controller restart retains the original absolute deadline and refuses reopening after expiry', async t => {
  const deadline = new Date(Date.now() + 2500).toISOString();
  const e = await bridgeFixture(t, { options: { publicHours: 1, publicUntil: deadline } });
  await until(() => e.b.tunnel.state === 'running');
  assert.equal(e.b.status.publicUntil, deadline);
  await e.b.stop('stop');
  // bridgeFixture installs a scoped path-preflight stub; the tunnel remains a local fake throughout.
  const { runBridge, PUBLIC_ACK } = require('../src/bridge.cjs');
  let expired = false;
  const restarted = await runBridge({ configPath: e.configPath, auditPath: e.auditPath, statusPath: e.statusPath, port: 0,
    tunnel: true, ack: PUBLIC_ACK, publicHours: 1, publicUntil: deadline,
    tunnelOptions: { ...e.f.options, mode: 'funnel' }, onExpire: () => { expired = true; } });
  e.f.beforeCleanup.push(() => restarted.stop());
  await until(() => restarted.tunnel.state === 'running');
  assert.equal(restarted.status.publicUntil, deadline);
  await until(() => expired, 4000);
  assert.equal(restarted.status.stopReason, 'expired');
  assert.equal(restarted.status.tunnel.cleanup.state, 'verified');
  assert.deepEqual(e.f.config, {});
  await assert.rejects(fetch('http://127.0.0.1:' + restarted.instance.port + '/healthz'));
  await assert.rejects(runBridge({ configPath: e.configPath, port: 0, tunnel: true, ack: PUBLIC_ACK,
    publicHours: 1, publicUntil: deadline, tunnelOptions: { ...e.f.options, mode: 'funnel' } }), /PUBLIC_DEADLINE_EXPIRED/);
});
