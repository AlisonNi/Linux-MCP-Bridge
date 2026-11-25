'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { Tunnel, diagnose } = require('../src/tunnel.cjs');

function fakeSpawner() {
  const children = [];
  const spawn = (exe, args) => {
    const c = new EventEmitter();
    c.stdout = new PassThrough(); c.stderr = new PassThrough(); c.exitCode = null; c.signalCode = null; c.args = args; c.signals = [];
    c.kill = sig => { c.signals.push(sig); if (c.exitCode === null && c.signalCode === null) { c.signalCode = sig; setImmediate(() => c.emit('close', null, sig)); } return true; };
    c.connect = host => { c.stderr.write(`INF |  ${host}  |\n`); c.stderr.write('INF Registered tunnel connection connIndex=0\n'); };
    c.crash = code => { c.exitCode = code; c.emit('close', code, null); };
    children.push(c);
    return c;
  };
  return { spawn, children };
}
const healthy = async () => ({ ok: true, status: 200, json: async () => ({ service: 'LocalBridge-Linux' }) });
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 3000) { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('until timeout'); await wait(5); } }

test('connects only after URL and registration, never uses debug logging, and reports health', async () => {
  const f = fakeSpawner(); const events = []; const changes = [];
  const t = new Tunnel((e, m) => events.push(e), { spawn: f.spawn, fetch: healthy, healthIntervalMs: 20, executable: '/x/cloudflared', onChange: s => changes.push(s.state) });
  const p = t.start(6793);
  const c = f.children[0];
  assert.deepEqual(c.args, ['tunnel', '--no-autoupdate', '--protocol', 'auto', '--url', 'http://127.0.0.1:6793']);
  c.stderr.write('INF https://api.trycloudflare.com/tunnel request\nINF |  https://first-words-here.trycloudflare.com  |\n');
  await wait(10); assert.equal(t.state, 'starting');
  c.stderr.write('INF Registered tunnel connection connIndex=0\n');
  assert.equal(await p, 'https://first-words-here.trycloudflare.com');
  assert.equal(t.status().url, 'https://first-words-here.trycloudflare.com'); assert.equal(t.addressChanged, false);
  await until(() => t.health.state === 'healthy');
  assert.ok(events.includes('tunnel.connected')); assert.ok(changes.includes('running'));
  assert.throws(() => t.start(6793), /TUNNEL_ALREADY_RUNNING/);
  t.stop(); assert.equal(t.state, 'stopped'); assert.deepEqual(c.signals, ['SIGTERM']);
});

test('crash -> backoff reconnect -> new address flagged; stop cancels further retries', async () => {
  const f = fakeSpawner(); const events = [];
  const t = new Tunnel(e => events.push(e), { spawn: f.spawn, fetch: healthy, healthIntervalMs: 0, retryDelays: [10, 20] });
  const p = t.start(6793); f.children[0].connect('https://aaa-bbb.trycloudflare.com'); await p;
  f.children[0].crash(1);
  assert.equal(t.state, 'reconnecting'); assert.equal(t.url, null); assert.equal(t.retryCount, 1);
  await until(() => f.children.length === 2);
  f.children[1].connect('https://ccc-ddd.trycloudflare.com');
  await until(() => t.state === 'running');
  assert.equal(t.url, 'https://ccc-ddd.trycloudflare.com'); assert.equal(t.addressChanged, true);
  assert.ok(events.includes('tunnel.changed')); assert.ok(events.includes('tunnel.retry'));
  t.acknowledgeAddress(); assert.equal(t.addressChanged, false);
  f.children[1].crash(1); t.stop();
  await wait(60); assert.equal(f.children.length, 2);
});

test('failed health check keeps the current address (no rotation)', async () => {
  const f = fakeSpawner(); let ok = true;
  const fetch = async () => ok ? healthy() : { ok: false, status: 530, json: async () => ({}) };
  const t = new Tunnel(() => {}, { spawn: f.spawn, fetch, healthIntervalMs: 15 });
  const p = t.start(6793); f.children[0].connect('https://keep-me.trycloudflare.com'); await p;
  await until(() => t.health.state === 'healthy');
  ok = false; await until(() => t.state === 'degraded');
  assert.equal(t.url, 'https://keep-me.trycloudflare.com'); assert.equal(f.children.length, 1);
  ok = true; await until(() => t.state === 'running' && t.health.state === 'healthy');
  t.stop();
});

test('missing executable is fatal (no retry loop); startup timeout retries', async () => {
  const f = fakeSpawner();
  const t = new Tunnel(() => {}, { spawn: f.spawn, fetch: healthy, healthIntervalMs: 0, retryDelays: [10] });
  const p = t.start(6793);
  f.children[0].emit('error', Object.assign(new Error('nope'), { code: 'ENOENT' }));
  await assert.rejects(p, /CLOUDFLARED_ENOENT/);
  await wait(40); assert.equal(f.children.length, 1); assert.equal(t.desired, false); assert.equal(t.state, 'error');
  const g = fakeSpawner();
  const t2 = new Tunnel(() => {}, { spawn: g.spawn, fetch: healthy, healthIntervalMs: 0, retryDelays: [10], startTimeoutMs: 30, killGraceMs: 10 });
  await assert.rejects(t2.start(6793), /TUNNEL_START_TIMEOUT/);
  assert.deepEqual(g.children[0].signals[0], 'SIGTERM');
  await until(() => g.children.length === 2);
  g.children[1].connect('https://after-timeout.trycloudflare.com');
  await until(() => t2.state === 'running');
  t2.stop();
});

test('explicit HTTP/2 bypasses QUIC selection and exposes only safe connection diagnoses', async t => {
  const f = fakeSpawner(), changes = [];
  const tunnel = new Tunnel(() => {}, { spawn: f.spawn, fetch: healthy, healthIntervalMs: 0, protocol: 'http2',
    onChange: status => changes.push(status) });
  t.after(() => tunnel.stop());
  const started = tunnel.start(6793);
  assert.ok(f.children[0].args.includes('http2'));
  assert.equal(tunnel.status().effectiveProtocol, 'http2');
  const secret = 'ab'.repeat(32);
  f.children[0].stderr.write('ERR failed to request quick Tunnel: Post https://api.trycloudflare.com/mcp/' + secret + ': proxyconnect tcp: connection refused\n');
  assert.equal(tunnel.status().diagnostic.code, 'PROXY_CONNECT_FAILED');
  assert.equal(JSON.stringify(changes).includes(secret), false);
  assert.equal(JSON.stringify(changes).includes('api.trycloudflare.com'), false);
  f.children[0].connect('https://http2-working.trycloudflare.com');
  await started;
  await tunnel.probe();
  assert.equal(tunnel.health.state, 'healthy');
  assert.equal(tunnel.diagnostic, null);
  f.children[0].stderr.write('INF idle keepalive\n');
  assert.equal(tunnel.diagnostic, null, 'old errors must not be replayed from the retained log tail');
});

test('split startup log lines classify QUIC failure and preserve in-process HTTP/2 fallback', async t => {
  const f = fakeSpawner();
  const tunnel = new Tunnel(() => {}, { spawn: f.spawn, fetch: healthy, healthIntervalMs: 0, protocol: 'auto' });
  t.after(() => tunnel.stop());
  const started = tunnel.start(6793);
  const c = f.children[0];
  c.stderr.write('INF Initial protocol quic\nERR failed to accept QU');
  c.stderr.write('IC stream: timeout: no recent network activity\n');
  assert.equal(tunnel.status().diagnostic.code, 'QUIC_CONNECTION_FAILED');
  c.stderr.write('INF Switching to fallback protocol http2 connIndex=0\n');
  c.connect('https://same-process-fallback.trycloudflare.com');
  await started;
  assert.equal(tunnel.effectiveProtocol, 'http2');
  assert.equal(f.children.length, 1);
});

test('startup diagnoses distinguish API, DNS, edge TCP and TLS without raw logs', () => {
  for (const [log, code] of [
    ['ERR failed to request quick Tunnel: EOF', 'QUICK_API_REQUEST_FAILED'],
    ['ERR edge discovery: DNS query failed: no such host', 'DNS_FAILURE'],
    ['ERR DialContext error: dial tcp 198.41.200.43:7844: i/o timeout', 'EDGE_TCP_CONNECT_FAILED'],
    ['ERR x509: certificate signed by unknown authority', 'TLS_CERTIFICATE_ERROR'],
    ['ERR failed to request quick Tunnel: 429 Too Many Requests', 'QUICK_API_RATE_LIMIT']
  ]) assert.equal(diagnose(log).code, code);
  assert.equal(diagnose('INF UDP Connectivity PASS QUIC connection successful'), null);
  assert.throws(() => new Tunnel(() => {}, { protocol: 'invalid' }), /INVALID_TUNNEL_PROTOCOL/);
});

test('named tunnel reconnect keeps the fixed HTTPS host and never requests a Quick URL', async t => {
  const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
  const base = await mkTempDir('.lb-named-tunnel-');
  const config = path.join(base, 'named.json'); await fs.writeFile(config, '{}', { mode: 0o600 });
  const f = fakeSpawner();
  const tunnel = new Tunnel(() => {}, { spawn: f.spawn, fetch: healthy, healthIntervalMs: 0, retryDelays: [5],
    mode: 'named', baseUrl: 'https://mcp.example.com', configPath: config, tunnelName: 'localbridge' });
  t.after(async () => { tunnel.stop(); await fs.rm(base, { recursive: true, force: true }); });
  const started = tunnel.start(6793);
  f.children[0].connect('https://irrelevant.trycloudflare.com');
  assert.equal(await started, 'https://mcp.example.com');
  assert.ok(!f.children[0].args.includes('--url'));
  f.children[0].crash(1);
  await until(() => f.children.length === 2);
  f.children[1].connect('https://different.trycloudflare.com');
  await until(() => tunnel.state === 'running');
  assert.equal(tunnel.url, 'https://mcp.example.com'); assert.equal(tunnel.addressChanged, false);
  assert.equal(tunnel.status().mode, 'named');
});
