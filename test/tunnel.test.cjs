'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { Tunnel } = require('../src/tunnel.cjs');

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
  assert.deepEqual(c.args, ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:6793']);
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
