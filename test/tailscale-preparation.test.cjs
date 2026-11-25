'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const { inspectTailscale, summarizeFunnelConfig } = require('../scripts/tailscale-check.cjs');
const { startProbe } = require('../scripts/funnel-probe.cjs');

async function socketFixture(t) {
  const dir = await mkTempDir('.lb-ts-check-');
  const socketPath = path.join(dir, 'lab.sock'), server = net.createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(socketPath, resolve); });
  await fs.chmod(socketPath, 0o600);
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await fs.rm(dir, { recursive: true, force: true }); });
  return { dir, socketPath };
}
function runner(config = {}) {
  const calls = [];
  const run = async (_exe, args) => {
    calls.push(args);
    const payload = args[0] === 'version' ? { shortVersion: '1.90.4' }
      : args.includes('funnel') ? config : { BackendState: 'Running', User: 'PRIVATE_ACCOUNT', Self: { DNSName: 'private.tail.ts.net' } };
    return { stdout: JSON.stringify(payload) };
  };
  return { run, calls };
}
test('tailscale check does not install, log raw errors or contact the default daemon', async () => {
  let calls = 0;
  const missing = await inspectTailscale({ run: async () => { calls++; throw Object.assign(new Error('SECRET_LOGIN_URL'), { code: 'ENOENT' }); } });
  assert.equal(missing.code, 'TAILSCALE_NOT_INSTALLED'); assert.equal(missing.changesApplied, false); assert.equal(calls, 1);
  const f = runner();
  const report = await inspectTailscale({ socketPath: undefined, run: f.run });
  assert.equal(report.code, 'PRIVATE_SOCKET_REQUIRED'); assert.equal(f.calls.length, 1);
  assert.equal(JSON.stringify([missing, report]).includes('SECRET_LOGIN_URL'), false);
});
test('tailscale version accepts actual stable CLI fields and rejects untrusted version text', async () => {
  for (const payload of [{ majorMinorPatch: '1.104.1', short: '1.104.1', long: '1.104.1-build' },
    { short: '1.104.1' }, { shortVersion: '1.90.4' }]) {
    const report = await inspectTailscale({ run: async () => ({ stdout: JSON.stringify(payload) }) });
    assert.equal(report.installed, true); assert.ok(report.version);
    assert.equal(report.code, 'PRIVATE_SOCKET_REQUIRED');
  }
  const rejected = await inspectTailscale({ run: async () => ({ stdout: '{"short":"PRIVATE_LOGIN_URL"}' }) });
  assert.equal(rejected.code, 'TAILSCALE_VERSION_UNVERIFIED');
  assert.equal(JSON.stringify(rejected).includes('PRIVATE_LOGIN_URL'), false);
});
test('tailscale route summary includes foreground rules and treats unknown formats conservatively', () => {
  assert.equal(summarizeFunnelConfig(null).funnelState, 'none');
  assert.equal(summarizeFunnelConfig({}).funnelState, 'none');
  assert.equal(summarizeFunnelConfig({ Foreground: { PRIVATE_SESSION: { AllowFunnel: { 'private.tail.ts.net:443': true } } } }).funnelState, 'present');
  assert.equal(summarizeFunnelConfig({ FuturePublicRules: {} }).funnelState, 'unknown');
  assert.equal(summarizeFunnelConfig({ AllowFunnel: { host: 'yes' } }).funnelState, 'unknown');
  assert.equal(summarizeFunnelConfig({ Foreground: { a: { Foreground: { b: {} } } } }).funnelState, 'unknown');
});
test('private daemon inspection runs only read-only commands and redacts tailnet and route identities', async t => {
  const f = await socketFixture(t), commands = runner();
  const report = await inspectTailscale({ socketPath: f.socketPath, run: commands.run });
  assert.equal(report.readyForProbeReview, true); assert.equal(report.networkCompatibilityVerified, false);
  assert.deepEqual(commands.calls, [['version', '--json'], ['--socket=' + f.socketPath, 'status', '--json'],
    ['--socket=' + f.socketPath, 'funnel', 'status', '--json']]);
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_ACCOUNT|private.tail|lab.sock/);
  const routes = runner({ Web: { 'PRIVATE_HOST:443': { Handlers: { '/mcp/SECRET_TOKEN': { Proxy: 'http://127.0.0.1:6793' } } } } });
  const blocked = await inspectTailscale({ socketPath: f.socketPath, run: routes.run });
  assert.equal(blocked.readyForProbeReview, false); assert.equal(blocked.code, 'EXISTING_SERVE_CONFIG');
  assert.doesNotMatch(JSON.stringify(blocked), /PRIVATE_HOST|SECRET_TOKEN|6793/);
});
test('unauthenticated private daemon gives a login hint without exposing AuthURL', async t => {
  const f = await socketFixture(t);
  for (const [state, code] of [['NeedsLogin', 'TAILSCALE_LOGIN_REQUIRED'], ['NeedsMachineAuth', 'TAILSCALE_APPROVAL_REQUIRED']]) {
    const report = await inspectTailscale({ socketPath: f.socketPath, run: async (_exe, args) => ({ stdout: JSON.stringify(
      args[0] === 'version' ? { majorMinorPatch: '1.104.1', short: '1.104.1' }
        : args.includes('funnel') ? {} : { BackendState: state, AuthURL: 'PRIVATE_AUTH_URL', User: 'PRIVATE_ACCOUNT' }) }) });
    assert.equal(report.code, code); assert.equal(report.funnelState, 'none'); assert.equal(report.readyForProbeReview, false);
    assert.doesNotMatch(JSON.stringify(report), /PRIVATE_AUTH_URL|PRIVATE_ACCOUNT/);
  }
});
test('socket symlinks and CLI failures never produce a false no-public-route conclusion', async t => {
  const f = await socketFixture(t), commands = runner();
  const link = path.join(f.dir, 'link.sock'); await fs.symlink(f.socketPath, link);
  assert.equal((await inspectTailscale({ socketPath: link, run: commands.run })).code, 'PRIVATE_SOCKET_INVALID');
  assert.equal(commands.calls.length, 1);
  const failure = await inspectTailscale({ socketPath: f.socketPath, run: async (_exe, args) => {
    if (args[0] === 'version') return { stdout: '{"shortVersion":"1.90.4"}' };
    throw new Error('PRIVATE_LOGIN_TOKEN');
  } });
  assert.equal(failure.funnelState, 'unknown'); assert.equal(failure.readyForProbeReview, false);
  assert.equal(JSON.stringify(failure).includes('PRIVATE_LOGIN_TOKEN'), false);
});
test('safe probe serves fixed content on loopback only, never files or request secrets, and closes', async t => {
  const probe = await startProbe({ port: 0, ttlMs: 10000 }); t.after(() => probe.close());
  const url = 'http://127.0.0.1:' + probe.port;
  const response = await fetch(url + '/');
  assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(await response.text(), 'LocalBridge safe Funnel probe\n' + probe.probeId + '\n');
  const head = await fetch(url + '/healthz', { method: 'HEAD' }); assert.equal(await head.text(), '');
  for (const pathname of ['/mcp/PRIVATE_TOKEN', '/../../etc/passwd', '/?SECRET_REQUEST=1']) {
    const denied = await fetch(url + pathname); assert.equal(denied.status, 404);
    assert.equal(await denied.text(), 'Not found\n');
  }
  assert.equal((await fetch(url, { method: 'POST', body: 'SECRET_BODY' })).status, 405);
  await probe.close(); await probe.closed;
  await assert.rejects(fetch(url));
});
test('safe probe expires automatically and refuses production ports or unbounded lifetime', async () => {
  const probe = await startProbe({ port: 0, ttlMs: 40 });
  await probe.closed; await probe.close();
  await assert.rejects(startProbe({ port: 6793 }), /OPTIONS_INVALID/);
  await assert.rejects(startProbe({ ttlMs: 0 }), /OPTIONS_INVALID/);
  await assert.rejects(startProbe({ ttlMs: 600001 }), /OPTIONS_INVALID/);
});
