'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const lb = path.resolve(__dirname, '../scripts/lb');

async function fixture(t, ready) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-cli-start-'));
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
