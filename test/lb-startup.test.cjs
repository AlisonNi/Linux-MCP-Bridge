'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const lb = path.resolve(__dirname, '../scripts/lb');

async function fixture(t, ready) {
  const base = await mkTempDir('.lb-cli-start-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const config = path.join(base, 'config'), state = path.join(base, 'state'), bin = path.join(base, 'bin');
  const root = path.join(base, 'workspace');
  for (const d of [path.join(config, 'localbridge-linux'), path.join(state, 'localbridge-linux'), bin, root]) await fs.mkdir(d, { recursive: true, mode: 0o700 });
  await fs.writeFile(path.join(config, 'localbridge-linux', 'workspaces.json'), JSON.stringify({ version: 2, workspaces: [{
    id: 'fixture', name: 'fixture', root, token: 'be'.repeat(32), enabled: true, write: true, commands: true, shell: false
  }] }), { mode: 0o600 });
  const status = { state: 'running', pid: 1234, public: true, tunnel: { state: ready ? 'running' : 'reconnecting',
    url: ready ? 'https://fixture.trycloudflare.com' : null, health: { state: ready ? 'healthy' : 'checking' } } };
  await fs.writeFile(path.join(base, 'status-template.json'), JSON.stringify(status));
  const systemctl = path.join(bin, 'systemctl');
  await fs.writeFile(systemctl, '#!/bin/bash\ncase "$2" in\n' +
    'is-active) test -f "$LB_TEST_BASE/active";;\n' +
    'show) echo 1234;;\n' +
    'show-environment|daemon-reload) exit 0;;\n' +
    'start) touch "$LB_TEST_BASE/active"; cp "$LB_TEST_BASE/status-template.json" "$XDG_STATE_HOME/localbridge-linux/bridge-status.json";;\n' +
    'stop|kill) rm -f "$LB_TEST_BASE/active";;\n' +
    '*) exit 1;;\nesac\n', { mode: 0o700 });
  for (const [name, body] of [['pgrep', 'exit 1'], ['ss', 'exit 0'], ['seq', 'echo 1'], ['sleep', 'exit 0']])
    await fs.writeFile(path.join(bin, name), '#!/bin/bash\n' + body + '\n', { mode: 0o700 });
  const env = { ...process.env, LB_SYSTEMCTL: systemctl, LB_CLOUDFLARED: '/bin/true', LB_TEST_BASE: base,
    XDG_CONFIG_HOME: config, XDG_STATE_HOME: state, PATH: bin + ':' + process.env.PATH };
  delete env.LB_TUNNEL_PROTOCOL;
  return { env, unit: path.join(config, 'systemd/user/localbridge.service') };
}
async function start(env, options = ['--public', '4']) {
  return new Promise(resolve => {
    const child = execFile('bash', [lb, 'start', ...options], { env, timeout: 15000 }, (error, stdout, stderr) =>
      resolve({ code: error?.code || 0, stdout, stderr }));
    child.stdin.end('PUBLIC\n');
  });
}

test('lb public start selects HTTP/2 and proxy-aware health before reporting readiness', async t => {
  const f = await fixture(t, true);
  const result = await start(f.env);
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /Public MCP is reachable/);
  const unit = await fs.readFile(f.unit, 'utf8');
  assert.match(unit, /Environment=LOCALBRIDGE_TUNNEL_PROTOCOL=http2/);
  assert.match(unit, /Environment=NODE_USE_ENV_PROXY=1/);
});

async function privateFunnel(t, f) {
  const parent = path.join(os.homedir(), '.local/state/localbridge-linux');
  await fs.mkdir(parent, { recursive: true, mode: 0o700 });
  // LB_TEMP_EXCEPTION: credentials/socket fixture must remain in the masked LocalBridge state root; t.after cleans it.
  const dir = await mkTempDir('.lb-state-fixture-', { location: 'credential-state' });
  const socket = net.createServer(), socketPath = path.join(dir, 'private 100%.sock');
  await new Promise(resolve => socket.listen(socketPath, resolve)); await fs.chmod(socketPath, 0o600);
  t.after(async () => { await new Promise(resolve => socket.close(resolve)); await fs.rm(dir, { recursive: true, force: true }); });
  const cli = path.join(f.env.LB_TEST_BASE, 'bin', 'fake-tailscale.cjs');
  await fs.writeFile(cli, '#!' + process.execPath + '\n' +
    "if(process.env.LB_FAKE_FUNNEL_FAIL){console.error('SECRET_MANAGEMENT_URL');process.exit(1);}" +
    "console.log(JSON.stringify(process.argv.includes('funnel')?{}:{BackendState:'Running',Self:{Online:true,DNSName:'rk.fixture.ts.net'}}));\n", { mode: 0o700 });
  return { ...f.env, LB_TAILSCALE: cli, LB_TAILSCALE_SOCKET: socketPath, LB_CLOUDFLARED: '/missing-cloudflared' };
}

test('lb Funnel mode is explicit, timed, private-socket-only and independent of cloudflared', async t => {
  const f = await fixture(t, true), env = await privateFunnel(t, f);
  const result = await start(env, ['--funnel']);
  assert.equal(result.code, 0, result.stderr); assert.match(result.stdout, /Type|ENABLED/);
  const unit = await fs.readFile(f.unit, 'utf8');
  assert.match(unit, /scripts\/lb" _funnel-exec/); assert.match(unit, /LOCALBRIDGE_TUNNEL_MODE=funnel/);
  assert.match(unit, /LOCALBRIDGE_PUBLIC_HOURS=12/); assert.match(unit, /LOCALBRIDGE_PUBLIC_UNTIL=/);
  assert.ok(unit.includes(env.LB_TAILSCALE_SOCKET.replaceAll('%', '%%')));
  assert.match(unit, /KillMode=control-group/); assert.doesNotMatch(unit, /^\[Install\]$|--bg|enable-linger/m);
});

test('Funnel service launcher checks runtime before loading the bridge', async t => {
  const root = await mkTempDir('.lb-cli-start-');
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const dir of ['src', 'scripts', 'node_modules']) await fs.mkdir(path.join(root, dir), { mode: 0o700 });
  for (const file of ['scripts/lb', 'src/public.cjs'])
    await fs.writeFile(path.join(root, file), await fs.readFile(path.join(__dirname, '..', file)), { mode: 0o600 });
  for (const file of ['package.json', 'package-lock.json']) await fs.writeFile(path.join(root, file), '{}', { mode: 0o600 });
  const entry = path.join(root, 'src/bridge.cjs');
  await fs.writeFile(entry, 'console.log("fixture bridge loaded");', { mode: 0o600 });
  const args = [path.join(root, 'scripts/lb'), '_funnel-exec', process.execPath];
  const env = { ...process.env, LB_TAILSCALE: '', NODE_OPTIONS: '--require=/nonexistent-preload' };
  const launch = () => execute('/bin/bash', args, { env });
  assert.match((await launch()).stdout, /fixture bridge loaded/);
  await fs.chmod(entry, 0o662);
  await assert.rejects(launch(), error => {
    assert.equal(error.code, 78);
    assert.equal(error.stdout, '');
    assert.match(error.stderr, /PUBLIC_UNTRUSTED_PATH/);
    return true;
  });
});

test('Native launchers check Runtime before loading Worker or Ingress entry scripts', async t => {
  const root = await mkTempDir('.lb-cli-start-');
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const dir of ['src', 'scripts', 'node_modules']) await fs.mkdir(path.join(root, dir), { mode: 0o700 });
  for (const file of ['scripts/lb', 'src/public.cjs'])
    await fs.writeFile(path.join(root, file), await fs.readFile(path.join(__dirname, '..', file)), { mode: 0o600 });
  for (const file of ['package.json', 'package-lock.json', 'src/bridge.cjs'])
    await fs.writeFile(path.join(root, file), '{}', { mode: 0o600 });
  for (const [command, script] of [['native-start', 'native-entry.cjs'], ['native-https-ingress', 'native-https-ingress.cjs']]) {
    const entry = path.join(root, 'scripts', script);
    await fs.writeFile(entry, 'console.log("fixture entry loaded");', { mode: 0o600 });
    const launch = () => execute('/bin/bash', [path.join(root, 'scripts/lb'), command],
      { env: { ...process.env, NODE_OPTIONS: '--require=/nonexistent-preload' } });
    assert.match((await launch()).stdout, /fixture entry loaded/);
    await fs.chmod(entry, 0o620);
    await assert.rejects(launch(), error => {
      assert.equal(error.stdout, '');
      assert.match(error.stderr, /PUBLIC_UNTRUSTED_PATH/);
      return true;
    });
    await fs.chmod(entry, 0o600);
  }
});

test('lb Funnel preflight/zero-hours rejection does not stop a live service or leak CLI diagnostics', async t => {
  const f = await fixture(t, true), env = await privateFunnel(t, f);
  await fs.writeFile(path.join(env.LB_TEST_BASE, 'active'), 'existing');
  const before = path.join(env.LB_TEST_BASE, 'active');
  await assert.rejects(execute('bash', [lb, 'restart', '--funnel', '0'], { env }), /HOURS must be 1-72/);
  let rejection;
  try { await execute('bash', [lb, 'restart', '--funnel'], { env: { ...env, LB_FAKE_FUNNEL_FAIL: '1' } }); }
  catch (e) { rejection = e; }
  assert.ok(rejection); assert.match(rejection.stderr, /FUNNEL_PREFLIGHT_FAILED/);
  assert.doesNotMatch(rejection.stderr, /SECRET_MANAGEMENT_URL/);
  assert.equal(await fs.readFile(before, 'utf8'), 'existing'); await assert.rejects(fs.stat(f.unit), /ENOENT/);
});

test('lb stop/panic surface unverified Funnel cleanup instead of reporting success', async t => {
  const f = await fixture(t, true), status = path.join(f.env.XDG_STATE_HOME, 'localbridge-linux/bridge-status.json');
  await fs.writeFile(status, JSON.stringify({ state: 'panic-stopped', tunnel: { mode: 'funnel', state: 'cleanup-warning', cleanup: { state: 'warning' } } }));
  for (const cmd of ['stop', 'panic']) {
    await assert.rejects(execute('bash', [lb, cmd], { env: f.env }), error => {
      assert.match(error.stderr, /Funnel public revocation is unverified/); return true;
    });
  }
  await fs.writeFile(status, JSON.stringify({ state: 'stopped', tunnel: { mode: 'funnel', state: 'off', cleanup: { state: 'verified' } } }));
  await execute('bash', [lb, 'stop'], { env: f.env });
});

test('lb status surfaces an unreachable workspace root with a local repair hint', async t => {
  const f = await fixture(t, true);
  const cfg = path.join(f.env.XDG_CONFIG_HOME, 'localbridge-linux/workspaces.json');
  const raw = JSON.parse(await fs.readFile(cfg, 'utf8'));
  raw.workspaces.push({ id: 'external-ref', name: 'reference', root: path.join(f.env.LB_TEST_BASE, 'unmounted-drive', 'reference'),
    token: 'b'.repeat(64), enabled: true, write: true, commands: true, shell: false });
  await fs.writeFile(cfg, JSON.stringify(raw, null, 2) + '\n', { mode: 0o600 });
  const env = { ...f.env, LB_NODE_DIR: path.dirname(path.dirname(process.execPath)) };
  const { stdout } = await execute('bash', [lb, 'status'], { env });
  assert.match(stdout, /UNREACHABLE-ROOT reference \[external-ref\] enabled=true/);
  assert.match(stdout, /scripts\/lb remove ID/);
  assert.doesNotMatch(stdout, /b{64}/);
  const quiet = await execute('bash', [lb, 'status'], { env: { ...env, XDG_CONFIG_HOME: path.join(env.LB_TEST_BASE, 'empty-config') } });
  assert.doesNotMatch(quiet.stdout, /UNREACHABLE-ROOT/);
});

test('lb public start fails readiness honestly while keeping the local service for reconnect', async t => {
  const f = await fixture(t, false);
  const result = await start(f.env);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /Public MCP is not ready/);
  assert.doesNotMatch(result.stdout, /Public MCP is reachable|copy the current address/);
  assert.match(result.stdout, /service: active/);
});

test('lb protocol override is local, validated and copied to the generated service', async t => {
  const f = await fixture(t, true);
  const result = await start({ ...f.env, LB_TUNNEL_PROTOCOL: 'auto' });
  assert.equal(result.code, 0, result.stderr);
  assert.match(await fs.readFile(f.unit, 'utf8'), /Environment=LOCALBRIDGE_TUNNEL_PROTOCOL=auto/);
  await assert.rejects(execute('bash', [lb, 'start'], { env: { ...f.env, LB_TUNNEL_PROTOCOL: 'unsafe\nvalue' } }), /must be http2, auto or quic/);
});

test('lb named start persists fixed ingress settings and requires PUBLIC confirmation', async t => {
  const f = await fixture(t, true);
  const config = path.join(f.env.XDG_CONFIG_HOME, 'named 100%.json');
  await fs.writeFile(config, '{}', { mode: 0o600 });
  const result = await start({ ...f.env, LB_PUBLIC_BASE: 'https://mcp.example.com', LB_NAMED_CONFIG: config,
    LB_TUNNEL_NAME: 'localbridge' }, ['--named']);
  assert.equal(result.code, 0, result.stderr);
  const unit = await fs.readFile(f.unit, 'utf8');
  assert.match(unit, /LOCALBRIDGE_TUNNEL_MODE=named/);
  assert.match(unit, /LOCALBRIDGE_PUBLIC_HOURS=0/);
  assert.match(unit, /LOCALBRIDGE_PUBLIC_BASE=https:\/\/mcp.example.com/);
  assert.ok(unit.includes(config.replaceAll('%', '%%')));
  assert.doesNotMatch(unit, /LOCALBRIDGE_PUBLIC_UNTIL=/);
  assert.match(unit, /src\/bridge.cjs --named/);
  assert.match(result.stdout, /until manually stopped/);
});
test('lb timed units retain one absolute deadline; invalid restart arguments never stop a live service', async t => {
  const f = await fixture(t, true);
  assert.equal((await start(f.env)).code, 0);
  const unit = await fs.readFile(f.unit, 'utf8');
  const deadline = unit.match(/LOCALBRIDGE_PUBLIC_UNTIL=(.+)/)?.[1];
  assert.ok(Date.parse(deadline) > Date.now());
  assert.ok(Date.parse(deadline) <= Date.now() + 4 * 3600000);
  const before = await fs.readFile(f.unit);
  await assert.rejects(execute('bash', [lb, 'restart', '--unknown'], { env: f.env }), /unknown option/);
  assert.deepEqual(await fs.readFile(f.unit), before);
  assert.ok(await fs.stat(path.join(f.env.LB_TEST_BASE, 'active')));
});
