'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const { EventEmitter } = require('node:events');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { runTrial, ACK, EXTERNAL_ACK, safeFailure, createDiagnosticFetch, readAuditSummary, inspectTrialJournal } = require('../scripts/funnel-trial.cjs');

test('Funnel trial diagnostics whitelist failure metadata and never retain endpoint, session, body or arbitrary codes', async () => {
  const token = 'a'.repeat(64), trace = [], abort = new AbortController();
  const error = Object.assign(new TypeError('https://private/mcp/' + token + ' PRIVATE_RESPONSE_BODY'), {
    code: 'SECRET_CODE', cause: { code: 'ECONNRESET', message: 'SECRET_PROXY_URL' } });
  assert.deepEqual(safeFailure(error), { name: 'TypeError', causeCode: 'ECONNRESET' });
  assert.deepEqual(safeFailure({ name: 'PRIVATE_NAME', code: -32001 }), { name: 'Error', code: -32001 });
  assert.deepEqual(safeFailure({ name: 'StreamableHTTPError', code: 502 }), { name: 'StreamableHTTPError', code: 502 });
  let reject = false;
  const request = createDiagnosticFetch(async () => {
    if (reject) throw error;
    return new Response('PRIVATE_RESPONSE_BODY', { status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Mcp-Session-Id': 'PRIVATE_SESSION_ID' } });
  }, { signal: abort.signal, trace, phase: () => 'public.connect-first' });
  for (let i = 0; i < 40; i++) {
    const response = await request('https://private/mcp/' + token, { method: 'POST', body: JSON.stringify({
      method: i === 39 ? '__proto__' : 'initialize', params: { secret: 'PRIVATE_PARAMS' } }) });
    await response.body.cancel();
  }
  assert.equal(trace.length, 32); assert.equal(trace[0].event, 'response-headers');
  assert.equal(trace[0].operation, 'initialize'); assert.equal(trace[31].operation, 'other');
  assert.equal(trace[0].status, 200); assert.equal(trace[0].contentType, 'application/json');
  assert.equal(trace[0].sessionHeaderPresent, true);
  reject = true;
  await assert.rejects(request('https://private/mcp/' + token, { method: 'POST', body: '{' }));
  assert.equal(trace.length, 32); assert.equal(trace[31].event, 'fetch-error');
  assert.deepEqual(trace[31].error, { name: 'TypeError', causeCode: 'ECONNRESET' });
  assert.doesNotMatch(JSON.stringify(trace), /PRIVATE_|SECRET_|https:|\/mcp\//);
  assert.equal(JSON.stringify(trace).includes(token), false);
});

test('Funnel trial SSE GET survives five seconds while ordinary HTTP remains bounded and trial abort closes the stream', async () => {
  const signals = [], abort = new AbortController(), transport = new AbortController();
  const request = createDiagnosticFetch(async (_url, options) => {
    signals.push(options.signal);
    return new Response('', { headers: { 'Content-Type': 'text/event-stream' } });
  }, { signal: abort.signal, trace: [] });
  for (const url of ['http://127.0.0.1:1234/mcp/' + 'a'.repeat(64), 'http://127.0.0.1:1234/healthz']) {
    const response = await request(url); await response.body.cancel();
  }
  const ownedStream = await request('http://127.0.0.1:1234/mcp/' + 'a'.repeat(64), { signal: transport.signal });
  await ownedStream.body.cancel();
  await new Promise(resolve => setTimeout(resolve, 5100));
  assert.equal(signals[0].aborted, false, 'MCP SSE must not inherit a five-second body lifetime');
  assert.equal(signals[1].aborted, true, 'ordinary HTTP keeps its five-second bound');
  assert.equal(signals[2].aborted, false);
  transport.abort(); assert.equal(signals[2].aborted, true, 'SDK transport lifetime still bounds SSE');
  abort.abort(); assert.equal(signals[0].aborted, true);
});

async function fixture(t, warning = false) {
  // Include the pid so concurrent full-suite processes never share a name prefix
  // in the same parent directory. The public path scope still requires $HOME.
  // LB_TEMP_EXCEPTION: credentials/socket fixture must remain in the masked LocalBridge state root; t.after cleans it.
  const dir = await mkTempDir('.lb-state-fixture-', { location: 'credential-state' });
  const socketPath = path.join(dir, 'fake.sock'), socket = net.createServer();
  await new Promise(resolve => socket.listen(socketPath, resolve)); await fs.chmod(socketPath, 0o600);
  t.after(async () => { await new Promise(resolve => socket.close(resolve)); await fs.rm(dir, { recursive: true }); });
  const f = { calls: 0, children: [], config: {}, port: null, failQuery: false };
  f.hooks = {
    healthRun: async () => ({ stdout: '{"service":"LocalBridge-Linux"}\n200' }),
    tunnelOptions: { executable: '/bin/true', socketPath, healthIntervalMs: 0, pollMs: 5,
      startTimeoutMs: 3000, retryDelays: [5], queryTimeoutMs: 200, cleanupTimeoutMs: 500,
      run: async (_exe, args) => {
        f.calls++;
        if (f.failQuery) throw new Error('PRIVATE_AUTH_URL');
        return { stdout: JSON.stringify(args[1] === 'status' ?
          { BackendState: 'Running', Self: { Online: true, DNSName: 'fixture.tail.ts.net' } } : f.config) };
      },
      spawn: (_exe, args) => {
        f.port = Number(args[3].split(':').pop());
        f.config = { Foreground: { owned: { TCP: { '443': { HTTPS: true } },
          Web: { 'fixture.tail.ts.net:443': { Handlers: { '/': { Proxy: 'http://127.0.0.1:' + f.port } } } },
          AllowFunnel: { 'fixture.tail.ts.net:443': true } } } };
        const child = new EventEmitter(); child.exitCode = null; child.signalCode = null;
        child.kill = signal => {
          child.signalCode = signal; f.config = {};
          if (warning && f.children.length === 2) f.failQuery = true;
          setImmediate(() => child.emit('close', null, signal)); return true;
        };
        f.children.push(child); return child;
      } },
    fetch: (url, options) => {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:') {
        assert.equal(parsed.origin, 'https://fixture.tail.ts.net');
        return fetch('http://127.0.0.1:' + f.port + parsed.pathname, options);
      }
      assert.equal(parsed.hostname, '127.0.0.1'); return fetch(url, options);
    }
  };
  return f;
}

test('Funnel trial refuses absent acknowledgement and invalid limits before any query or publication', async () => {
  let called = false;
  const hooks = { beforePublish: () => { called = true; } };
  await assert.rejects(runTrial({ hooks }), /ACK_REQUIRED/);
  for (const options of [{ port: 6793 }, { windowMs: 0 }, { windowMs: 480001 }])
    await assert.rejects(runTrial({ ack: ACK, hooks, ...options }), /OPTIONS_INVALID/);
  assert.equal(called, false);
  await assert.rejects(runTrial({ ack: ACK, mode: 'external-readonly', hooks }), /ACK_REQUIRED/);
  await assert.rejects(runTrial({ ack: EXTERNAL_ACK, hooks }), /ACK_REQUIRED/);
  await assert.rejects(runTrial({ ack: EXTERNAL_ACK, mode: 'unknown', hooks }), /OPTIONS_INVALID/);
  await assert.rejects(runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', windowMs: 1800001, hooks }), /OPTIONS_INVALID/);
});

test('Funnel trial exercises real SDK sessions, error recovery and revocation through a simulated route', async t => {
  const f = await fixture(t); let root, token; const events = [];
  f.hooks.beforePublish = async data => {
    root = data.root;
    const [ws] = await require('../src/config.cjs').loadConfig(data.config); token = ws.token;
    assert.equal(ws.publicReadOnly, true);
    assert.equal(ws.commands, false); assert.equal(ws.write, false);
    assert.equal((await fs.stat(data.config)).mode & 0o777, 0o600);
  };
  const previous = { ack: process.env.LOCALBRIDGE_PUBLIC_ACK, skills: process.env.LOCALBRIDGE_SKILLS_DIR };
  const report = await runTrial({ ack: ACK, port: 0, hooks: f.hooks, windowMs: 20000,
    onProgress: event => { events.push(event); if (event.event === 'closing') throw new Error('observer failed'); } });
  assert.equal(report.success, true, JSON.stringify(report));
  assert.equal(report.evidence, 'local-integration-with-test-hooks');
  assert.equal(Object.keys(report.provenance.files).length, 3);
  assert.match(report.provenance.files['scripts/funnel-health-check.cjs'], /^[a-f0-9]{64}$/);
  assert.deepEqual(report.healthComparison.results.map(r => [r.client, r.healthy]), [['node', true], ['curl', true]]);
  assert.deepEqual(events.map(e => e.event), ['ingress-active', 'health-comparison', 'closing', 'closed']);
  assert.equal(events[0].healthUrl, 'https://fixture.tail.ts.net/healthz');
  assert.equal(report.lifecycleJournalComplete, true);
  assert.equal((await inspectTrialJournal(report.lifecycleJournalFile)).state, 'closed-cleanly-recorded');
  assert.equal(events.every(e => e.deadline === events[0].deadline && e.trialId === events[0].trialId), true);
  assert.doesNotMatch(JSON.stringify(events), /\/mcp\//);
  assert.equal(JSON.stringify(events).includes(token), false);
  assert.equal(report.cleanup, 'verified'); assert.equal(report.backendClosed, true); assert.equal(f.children.length, 2);
  assert.ok(report.checks.some(c => c.name === 'public.same-identity-reconnect' && c.passed));
  assert.equal(report.checks.filter(c => /revoked-/.test(c.name) && c.httpStatus === 404).length, 6);
  assert.equal(report.requestIds.length, 6);
  assert.equal(report.fixtureRemoved, true); await assert.rejects(fs.stat(root), { code: 'ENOENT' });
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_AUTH_URL|fixture.tail|\/mcp\//);
  assert.equal(JSON.stringify(report).includes(token), false);
  assert.equal(process.env.LOCALBRIDGE_PUBLIC_ACK, previous.ack); assert.equal(process.env.LOCALBRIDGE_SKILLS_DIR, previous.skills);
  await assert.rejects(fetch('http://127.0.0.1:' + f.port + '/healthz'));
});

test('Funnel trial expiry during preparation cannot publish late or leave its listener/fixture behind', async t => {
  const f = await fixture(t); let port, root;
  f.hooks.beforePublish = async data => {
    port = data.port; root = data.root;
    await assert.rejects(runTrial({ ack: ACK }), /ALREADY_RUNNING/);
    await new Promise(resolve => setTimeout(resolve, 6500));
  };
  const report = await runTrial({ ack: ACK, port: 0, hooks: f.hooks, windowMs: 6000 });
  assert.equal(report.success, false); assert.equal(report.stopReason, 'expired');
  assert.equal(f.children.length, 0); assert.equal(report.backendClosed, true); assert.equal(report.fixtureRemoved, true);
  await assert.rejects(fs.stat(root), { code: 'ENOENT' });
  await assert.rejects(fetch('http://127.0.0.1:' + port + '/healthz'));
});

test('Funnel trial distinguishes healthy HTTPS from a failed initialize without leaking the SDK response body', async t => {
  const f = await fixture(t), original = f.hooks.fetch;
  let token;
  f.hooks.beforePublish = async data => {
    const [ws] = await require('../src/config.cjs').loadConfig(data.config); token = ws.token;
  };
  f.hooks.fetch = (url, options) => {
    if (new URL(url).protocol === 'https:' && options.method === 'POST' && JSON.parse(options.body).method === 'initialize')
      return Promise.resolve(new Response('PRIVATE_RESPONSE_BODY https://private/mcp/' + token, { status: 502 }));
    return original(url, options);
  };
  const report = await runTrial({ ack: ACK, port: 0, hooks: f.hooks, windowMs: 20000 });
  assert.equal(report.success, false); assert.equal(report.failedPhase, 'public.connect-first');
  assert.equal(report.failure.code, 502);
  assert.ok(report.checks.some(c => c.name === 'public.https-ready' && c.passed));
  assert.ok(report.httpTrace.some(e => e.scope === 'https' && e.operation === 'initialize' && e.status === 502));
  assert.equal(report.cleanup, 'verified'); assert.equal(report.backendClosed, true); assert.equal(report.fixtureRemoved, true);
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_RESPONSE_BODY|https:\/\/private|\/mcp\//);
  assert.equal(JSON.stringify(report).includes(token), false);
});

test('Funnel trial preserves unverified cleanup as failure even when SDK checks succeeded', async t => {
  const f = await fixture(t, true);
  const report = await runTrial({ ack: ACK, port: 0, hooks: f.hooks, windowMs: 20000 });
  assert.equal(report.success, false); assert.equal(report.cleanup, 'warning');
  assert.equal(report.backendClosed, true); assert.equal(report.credentialRevoked, true); assert.equal(report.fixtureRemoved, true);
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_AUTH_URL/);
});

test('Funnel trial records a live Node/curl disagreement without treating curl as SDK readiness or extending expiry', async t => {
  const f = await fixture(t), original = f.hooks.fetch, events = [];
  f.hooks.fetch = (url, options) => {
    if (new URL(url).protocol === 'https:') {
      assert.equal(new URL(url).pathname, '/healthz', 'unhealthy Node must not proceed to public MCP');
      throw Object.assign(new TypeError('PRIVATE_PROXY'), { cause: { code: 'ECONNRESET' } });
    }
    return original(url, options);
  };
  const start = Date.now();
  const report = await runTrial({ ack: ACK, port: 0, hooks: f.hooks, windowMs: 10000,
    onProgress: event => events.push(event) });
  assert.equal(report.success, false);
  assert.deepEqual(report.healthComparison.results.map(r => [r.client, r.healthy]), [['node', false], ['curl', true]]);
  assert.equal(report.checks.some(c => c.name === 'public.discovery'), false);
  assert.equal(report.cleanup, 'verified'); assert.equal(report.backendClosed, true); assert.equal(report.fixtureRemoved, true);
  // Only the polling budget is widened; the comparison still must not renew the
  // 10-second window, so a renewed run (~20s) remains outside the bound.
  assert.ok(Date.now() - start < 18000, 'comparison must not renew the trial window');
  assert.equal(events.at(-1).event, 'closed');
  assert.equal(events.every(e => e.deadline === events[0].deadline), true);
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_PROXY/);
});

test('Funnel trial CLI help/refusal performs no public trial and never echoes supplied secrets', async () => {
  const exec = promisify(execFile), file = path.resolve(__dirname, '../scripts/funnel-trial.cjs');
  const help = await exec(process.execPath, [file, '--help']); assert.match(help.stdout, /owner approval/);
  try {
    await exec(process.execPath, [file, '--run'], { env: { ...process.env, LOCALBRIDGE_FUNNEL_TRIAL_ACK: 'SECRET_TOKEN' } });
    assert.fail('must reject');
  } catch (e) {
    assert.equal(e.code, 1); assert.match(e.stderr, /TRIAL_START_REFUSED/); assert.doesNotMatch(e.stderr + e.stdout, /SECRET_TOKEN/);
  }
  try {
    await exec(process.execPath, [file, '--run'], { env: { ...process.env,
      LOCALBRIDGE_FUNNEL_TRIAL_ACK: ACK, LB_TAILSCALE: '', LB_TAILSCALE_SOCKET: '',
      HTTPS_PROXY: 'invalid proxy SECRET_PROXY_VALUE' } });
    assert.fail('missing private daemon configuration must reject');
  } catch (e) {
    assert.equal(e.code, 1); assert.doesNotMatch(e.stderr + e.stdout, /SECRET_PROXY_VALUE/);
  }
  try {
    await exec(process.execPath, [file, '--external-readonly'], { env: { ...process.env,
      LOCALBRIDGE_FUNNEL_TRIAL_ACK: ACK, LOCALBRIDGE_FUNNEL_EXTERNAL_ACK: '' } });
    assert.fail('automatic acknowledgement cannot enable the external window');
  } catch (e) { assert.equal(e.code, 1); assert.match(e.stderr, /TRIAL_START_REFUSED/); }
});

function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}

// A failed assertion must never leave a process-wide fs patch installed. Node's
// test context restores it even when the test throws, which is what keeps one
// slow trial from cascading into every later trial in the same file.
function patchFs(t, method, replacement) {
  const original = fs[method];
  fs[method] = replacement(original);
  t.after(() => { fs[method] = original; });
  return original;
}

test('external window waits despite failed board HTTPS, supports a real independent SDK workflow and never self-certifies external success', async t => {
  const f = await fixture(t), original = f.hooks.fetch, ready = deferred(), abort = new AbortController(), events = [];
  let offerPath, offer, config, root;
  f.hooks.beforePublish = data => { config = data.config; root = data.root; };
  f.hooks.fetch = (url, options) => {
    if (new URL(url).protocol === 'https:') throw Object.assign(new TypeError('PRIVATE_PROXY'), { cause: { code: 'ECONNRESET' } });
    return original(url, options);
  };
  const running = runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, windowMs: 15000,
    hooks: f.hooks, signal: abort.signal, onProgress: event => {
      events.push(event);
      if (event.event === 'external-ready') { offerPath = event.credentialFile; ready.resolve(); }
    } });
  const available = await Promise.race([ready.promise.then(() => true), running.then(() => false)]);
  assert.equal(available, true);
  try {
    assert.equal((await fs.stat(offerPath)).mode & 0o777, 0o600);
    offer = JSON.parse(await fs.readFile(offerPath, 'utf8'));
    assert.equal(offer.mode, 'external-readonly'); assert.equal(offer.expiresAt, events[0].deadline);
    // Different fetch represents the independent client path; this is still a
    // local integration, never an actual external network or public Funnel.
    const external = await require('../scripts/mcp-readonly-check.cjs').verifyReadOnly({ endpoint: offer.mcpUrl, hooks: { fetch: original } });
    assert.equal(external.success, true, JSON.stringify(external));
    assert.equal((await loadWorkspace(config)).enabled, true);
    assert.equal(await fs.readFile(path.join(root, 'hello.txt'), 'utf8'), require('../scripts/funnel-trial.cjs').HELLO);
    abort.abort();
    const result = await running;
    assert.equal(result.success, false); assert.equal(result.externalMcpVerified, false);
    assert.equal(result.windowClosedCleanly, true, JSON.stringify(result)); assert.equal(result.stopReason, 'stop');
    assert.equal(result.credentialFileRemoved, true); await assert.rejects(fs.stat(offerPath), { code: 'ENOENT' });
    assert.equal(result.healthComparison.results[0].healthy, false);
    assert.equal(result.boardPublicSdk, 'not-run'); assert.equal(f.children.length, 1, 'no forced CLI interruption in external mode');
    assert.ok(result.toolAuditSummary.rows.some(row => row.requestId === external.requestIds[0]));
    assert.equal(result.toolAuditSummary.attribution, 'not-attested');
    assert.equal(result.checks.filter(c => c.httpStatus === 404).length, 2);
    assert.equal(result.fixtureRemoved, true);
    assert.equal(events.every(event => event.deadline === events[0].deadline), true);
    assert.equal(JSON.stringify(result).includes(new URL(offer.mcpUrl).pathname.slice(5)), false);
    assert.doesNotMatch(JSON.stringify([events, result]), /\/mcp\/|PRIVATE_PROXY/);
  } finally { abort.abort(); await running.catch(() => {}); }
});

async function loadWorkspace(config) { return (await require('../src/config.cjs').loadConfig(config))[0]; }

test('external window expires at its original deadline and deletes the private credential file', async t => {
  const f = await fixture(t); let file; const deadlines = [];
  const started = Date.now();
  // Include the real board's source scan and SDK startup without expiring before publication.
  const result = await runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: f.hooks, windowMs: 16000,
    onProgress: event => { deadlines.push(event.deadline); if (event.event === 'external-ready') file = event.credentialFile; } });
  assert.ok(file, JSON.stringify(result)); assert.equal(result.stopReason, 'expired');
  assert.equal(result.windowClosedCleanly, true, JSON.stringify(result)); assert.equal(result.success, false);
  assert.equal(result.credentialFileRemoved, true); await assert.rejects(fs.stat(file), { code: 'ENOENT' });
  assert.equal(new Set(deadlines).size, 1);
  // The deadline is an absolute instant anchored at runTrial() entry. Under a
  // loaded full suite the entry itself can be scheduled late, so the upper
  // bound only allows that scheduling delay, never a refreshed deadline.
  assert.ok(Date.parse(deadlines[0]) >= started + 16000 && Date.parse(deadlines[0]) < started + 16000 + 30000);
  assert.ok(Date.now() - started < 26000); assert.equal(result.fixtureRemoved, true);
});

test('external window stops on local panic without changing process signal handlers', async t => {
  const f = await fixture(t), before = process.listenerCount('SIGUSR1'); let file;
  const result = await runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: f.hooks,
    windowMs: 15000, handleSignals: true, onProgress: event => {
      if (event.event === 'external-ready') { file = event.credentialFile; process.emit('SIGUSR1'); }
    } });
  assert.equal(result.stopReason, 'panic'); assert.equal(result.windowClosedCleanly, true, JSON.stringify(result));
  assert.equal(process.listenerCount('SIGUSR1'), before); assert.equal(result.credentialFileRemoved, true);
  await assert.rejects(fs.stat(file), { code: 'ENOENT' });
});

test('external window revocation guard closes on disable or permission changes and refuses changes before publishing', async t => {
  for (const kind of ['disable', 'write', 'before-publish']) {
    const sub = await fixture(t), ready = deferred(), abort = new AbortController(); let config, file;
    sub.hooks.guardIntervalMs = 30;
    sub.hooks.beforePublish = async data => {
      config = data.config;
      if (kind === 'before-publish') {
        const raw = JSON.parse(await fs.readFile(config, 'utf8')); raw.workspaces[0].enabled = false; await fs.writeFile(config, JSON.stringify(raw));
      }
    };
    const running = runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: sub.hooks,
      signal: abort.signal, windowMs: 15000, onProgress: event => {
        if (event.event === 'external-ready') { file = event.credentialFile; ready.resolve(); }
      } });
    try {
      if (kind !== 'before-publish') {
        const available = await Promise.race([ready.promise.then(() => true), running.then(() => false)]);
        assert.equal(available, true);
        const raw = JSON.parse(await fs.readFile(config, 'utf8'));
        raw.workspaces[0][kind === 'disable' ? 'enabled' : 'write'] = kind !== 'disable';
        await fs.writeFile(config, JSON.stringify(raw));
      }
      const result = await running;
      assert.equal(result.stopReason, 'workspace-revoked', JSON.stringify(result)); assert.equal(result.error, 'TRIAL_WORKSPACE_REVOKED');
      assert.equal(result.cleanup, 'verified'); assert.equal(result.backendClosed, true); assert.equal(result.fixtureRemoved, true);
      if (file) { assert.equal(result.credentialFileRemoved, true); await assert.rejects(fs.stat(file), { code: 'ENOENT' }); }
      else assert.equal(sub.children.length, 0, 'invalid config must never publish');
    } finally { abort.abort(); await running.catch(() => {}); }
  }
});

test('external window closes on live rule drift and retains failed evidence instead of declaring a clean window', async t => {
  const f = await fixture(t), ready = deferred(), abort = new AbortController();
  f.hooks.tunnelOptions.healthIntervalMs = 25;
  f.hooks.tunnelOptions.fetch = async () => new Response('{"service":"LocalBridge-Linux"}', { headers: { 'Content-Type': 'application/json' } });
  const running = runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: f.hooks,
    signal: abort.signal, windowMs: 15000, onProgress: event => { if (event.event === 'external-ready') ready.resolve(); } });
  try {
    assert.equal(await Promise.race([ready.promise.then(() => true), running.then(() => false)]), true);
    f.config = { Web: { foreign: {} } };
    const result = await running;
    assert.equal(result.stopReason, 'tunnel-error'); assert.equal(result.error, 'FUNNEL_ROUTE_CHANGED');
    assert.equal(result.windowClosedCleanly, false); assert.equal(result.credentialFileRemoved, true);
  } finally { abort.abort(); await running.catch(() => {}); }
});

test('external audit summary bounds rows and never copies token, path, arbitrary fields or outcome payloads', async t => {
  const dir = await mkTempDir('.lb-audit-summary-'), file = path.join(dir, 'audit.jsonl');
  t.after(() => fs.rm(dir, { recursive: true }));
  const row = { time: '2026-10-20T02:00:00.000Z', event: 'tool.error', tool: 'read_file',
    requestId: '12345678-1234-1234-1234-123456789abc', outcome: 'PRIVATE_TOKEN', path: '/PRIVATE_PATH', body: 'PRIVATE_BODY' };
  await fs.writeFile(file, ['null', '[]', '42', 'broken', ...Array.from({ length: 100 }, () => JSON.stringify(row))].join('\n'));
  const result = await readAuditSummary(file);
  assert.equal(result.rows.length, 64); assert.equal(result.truncated, true); assert.equal(result.attribution, 'not-attested');
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_|outcome/);
});

test('external mode never publishes if its real loopback SDK preflight fails', async t => {
  const f = await fixture(t), original = f.hooks.fetch, events = [];
  f.hooks.fetch = (url, options) => {
    if (options.method === 'POST' && JSON.parse(options.body).params?.name === 'workspace_info')
      return Promise.resolve(new Response('PRIVATE_BODY', { status: 502 }));
    return original(url, options);
  };
  const result = await runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: f.hooks,
    windowMs: 15000, onProgress: event => events.push(event) });
  assert.equal(result.failure.code, 502); assert.equal(result.failedPhase, 'loopback.workspace_info');
  assert.equal(f.children.length, 0); assert.ok(!events.some(e => e.event === 'external-ready'));
  assert.equal(result.windowClosedCleanly, false); assert.equal(result.backendClosed, true);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_BODY/);
});

test('external mode still fails unverified Funnel revocation while removing its own credential file', async t => {
  const f = await fixture(t), abort = new AbortController();
  const result = await runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: f.hooks,
    signal: abort.signal, windowMs: 15000, onProgress: event => {
      if (event.event === 'external-ready') { f.failQuery = true; abort.abort(); }
    } });
  assert.equal(result.cleanup, 'warning'); assert.equal(result.windowClosedCleanly, false);
  assert.equal(result.backendClosed, true); assert.equal(result.credentialFileRemoved, true);
});

test('external credential cleanup preserves a substituted path and reports the uncertainty', async t => {
  const f = await fixture(t), ready = deferred(), abort = new AbortController(); let file;
  const running = runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: f.hooks,
    signal: abort.signal, windowMs: 15000, onProgress: event => {
      if (event.event === 'external-ready') { file = event.credentialFile; ready.resolve(); }
    } });
  try {
    assert.equal(await Promise.race([ready.promise.then(() => true), running.then(() => false)]), true);
    const other = path.join(path.dirname(file), 'replacement-fixture.txt');
    await fs.writeFile(other, 'PRIVATE_OTHER_FILE', { mode: 0o600 });
    await fs.unlink(file); await fs.symlink(other, file); abort.abort();
    const result = await running;
    assert.equal(result.error, 'TRIAL_CREDENTIAL_FILE_CLEANUP_UNVERIFIED');
    assert.equal(result.windowClosedCleanly, false); assert.equal(result.credentialFileRemoved, false);
    assert.equal((await fs.lstat(file)).isSymbolicLink(), true);
    assert.equal(await fs.readFile(other, 'utf8'), 'PRIVATE_OTHER_FILE');
    assert.equal(result.backendClosed, true); assert.equal(result.credentialRevoked, true);
  } finally { abort.abort(); await running.catch(() => {}); }
});

test('external stop closes its backend before a delayed credential open completes, then removes the late file', async t => {
  const f = await fixture(t), opened = deferred(), release = deferred(), abort = new AbortController(), events = [];
  let file;
  patchFs(t, 'open', original => async (...args) => {
    const handle = await original(...args);
    if (typeof args[0] === 'string' && path.basename(args[0]).startsWith('localbridge-external-')) {
      file = args[0]; opened.resolve(); await release.promise;
    }
    return handle;
  });
  const running = runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: f.hooks,
    signal: abort.signal, windowMs: 15000, onProgress: event => events.push(event) });
  try {
    assert.equal(await Promise.race([opened.promise.then(() => true), running.then(() => false)]), true);
    abort.abort();
    // Polling budget only: the assertion is still that shutdown happens BEFORE
    // release.resolve(), i.e. without waiting behind the delayed credential I/O.
    const end = Date.now() + 8000;
    while (!f.children[0].signalCode && Date.now() < end) await new Promise(r => setTimeout(r, 20));
    assert.equal(f.children[0].signalCode, 'SIGTERM', 'backend/ingress shutdown cannot wait behind offer I/O');
    await assert.rejects(fetch('http://127.0.0.1:' + f.port + '/healthz'));
    release.resolve();
    const result = await running;
    assert.equal(result.credentialFileRemoved, true, JSON.stringify(result));
    await assert.rejects(fs.stat(file), { code: 'ENOENT' });
    assert.ok(!events.some(e => e.event === 'external-ready')); assert.equal(result.backendClosed, true);
  } finally { release.resolve(); abort.abort(); await running.catch(() => {}); }
});

// Exercise the extended absolute deadline without waiting fifteen minutes on the board.
test('explicit fifteen-minute external window keeps its deadline and supports early local stop', async t => {
  const f = await fixture(t), abort = new AbortController(); let deadline, offered;
  const started = Date.now();
  const result = await runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: f.hooks,
    windowMs: 900000, signal: abort.signal, onProgress: event => {
      if (event.event === 'external-ready') { deadline = Date.parse(event.deadline); offered = event.credentialFile; abort.abort(); }
    } });
  // Only the scheduling delay of runTrial() entry is tolerated. The deadline
  // stays absolute: it is never refreshed or extended by a later phase.
  assert.ok(deadline >= started + 900000 && deadline < started + 900000 + 30000);
  assert.equal(result.windowClosedCleanly, true, JSON.stringify(result));
  assert.equal(result.credentialFileRemoved, true); assert.equal(result.externalMcpVerified, false);
  await assert.rejects(fs.stat(offered), { code: 'ENOENT' });
});

test('a replaced phase journal cannot be marked complete and cleanup still revokes the window', async t => {
  const f = await fixture(t); let file;
  const result = await runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: f.hooks, windowMs: 15000,
    onProgress: event => {
      if (event.event === 'ingress-active') {
        file = event.journalFile;
        // Keep the observer synchronous: replace the pathname before the next awaited phase record.
        const sync = require('node:fs'); sync.renameSync(file, file + '.old');
        sync.writeFileSync(file, 'PRIVATE_REPLACEMENT', { mode: 0o600 });
      }
    } });
  const diagnosis = JSON.stringify(result);
  assert.equal(result.error, 'TRIAL_JOURNAL_UNAVAILABLE', diagnosis);
  assert.equal(result.lifecycleJournalComplete, false, diagnosis);
  assert.equal(result.windowClosedCleanly, false, diagnosis); assert.equal(result.backendClosed, true, diagnosis);
  assert.equal(result.credentialRevoked, true, diagnosis); assert.equal(result.credentialFileRemoved, true, diagnosis);
  assert.equal(await fs.readFile(file, 'utf8'), 'PRIVATE_REPLACEMENT');
});

test('delayed phase journal IO does not block credential revocation or backend shutdown', async t => {
  const f = await fixture(t), release = deferred(), ready = deferred(), abort = new AbortController();
  let delaying = false, journal;
  patchFs(t, 'lstat', original => async (...args) => {
    if (delaying && args[0] === journal) await release.promise;
    return original(...args);
  });
  const running = runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: f.hooks,
    signal: abort.signal, windowMs: 15000, onProgress: event => {
      if (event.event === 'external-ready') { journal = event.journalFile; ready.resolve(); }
      if (event.event === 'closing') delaying = true;
    } });
  try {
    assert.equal(await Promise.race([ready.promise.then(() => true), running.then(() => false)]), true);
    abort.abort();
    // Polling budget only: shutdown must still precede release.resolve().
    const end = Date.now() + 8000;
    while (!f.children[0].signalCode && Date.now() < end) await new Promise(r => setTimeout(r, 20));
    assert.equal(f.children[0].signalCode, 'SIGTERM', 'ingress shutdown must not wait for phase journal IO');
    await assert.rejects(fetch('http://127.0.0.1:' + f.port + '/healthz'));
    release.resolve();
    const result = await running;
    const diagnosis = JSON.stringify(result);
    assert.equal(result.credentialRevoked, true, diagnosis); assert.equal(result.backendClosed, true, diagnosis);
    assert.equal(result.lifecycleJournalComplete, true, diagnosis);
    assert.equal(result.windowClosedCleanly, true, diagnosis);
  } finally { release.resolve(); abort.abort(); await running.catch(() => {}); }
});

test('a phase journal that cannot be created prevents backend startup and public publication', async t => {
  const f = await fixture(t), dir = path.dirname(f.hooks.tunnelOptions.socketPath);
  await fs.chmod(dir, 0o500);
  try {
    const result = await runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: f.hooks, windowMs: 10000 });
    const diagnosis = JSON.stringify(result);
    assert.equal(result.error, 'TRIAL_JOURNAL_UNAVAILABLE', diagnosis);
    assert.equal(f.children.length, 0, diagnosis); assert.equal(result.backendClosed, true, diagnosis);
    assert.equal(result.fixtureRemoved, true, diagnosis);
    assert.equal(result.credentialFileCreated, undefined, diagnosis);
    assert.equal(result.windowClosedCleanly, false, diagnosis);
  } finally { await fs.chmod(dir, 0o700); }
});

test('explicit thirty-minute external window retains its absolute deadline and early cleanup without changing automatic limits', async t => {
  const f = await fixture(t), abort = new AbortController(); let deadline, offered;
  const started = Date.now();
  const result = await runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0, hooks: f.hooks,
    windowMs: 1800000, signal: abort.signal, onProgress: event => {
      if (event.event === 'external-ready') { deadline = Date.parse(event.deadline); offered = event.credentialFile; abort.abort(); }
    } });
  assert.ok(deadline >= started + 1800000 && deadline < started + 1800000 + 30000);
  assert.equal(result.windowClosedCleanly, true, JSON.stringify(result));
  assert.equal(result.credentialFileRemoved, true); assert.equal(result.externalMcpVerified, false);
  assert.equal((await inspectTrialJournal(result.lifecycleJournalFile)).deadline, new Date(deadline).toISOString());
  await assert.rejects(fs.stat(offered), { code: 'ENOENT' });
  await assert.rejects(runTrial({ ack: ACK, windowMs: 900000 }), /OPTIONS_INVALID/);
});

test('thirty-minute CLI option still refuses missing external approval before any publication', async () => {
  await assert.rejects(promisify(execFile)(process.execPath, [require.resolve('../scripts/funnel-trial.cjs'), '--external-readonly-30m'],
    { env: { ...process.env, LOCALBRIDGE_FUNNEL_EXTERNAL_ACK: '', LOCALBRIDGE_FUNNEL_TRIAL_ACK: ACK } }), error => {
      assert.equal(error.code, 1); assert.match(error.stderr, /TRIAL_START_REFUSED/); return true;
    });
});

test('caller absolute trial deadline is canonical, future and never exceeds the selected window', () => {
  const { trialDeadline } = require('../scripts/funnel-trial.cjs'), now = Date.UTC(2026, 9, 21);
  assert.equal(trialDeadline(undefined, 480000, now), now + 480000);
  assert.equal(trialDeadline(new Date(now + 60000).toISOString(), 480000, now), now + 60000);
  for (const until of ['PRIVATE_BAD_DATE', 123, '2026-10-21T00:01:00Z', new Date(now + 480001).toISOString()])
    assert.throws(() => trialDeadline(until, 480000, now), /DEADLINE_INVALID/);
  assert.throws(() => trialDeadline(new Date(now).toISOString(), 480000, now), /DEADLINE_EXPIRED/);
});

test('expired caller deadline refuses before fixture, daemon queries or publication', async t => {
  const f = await fixture(t);
  await assert.rejects(runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', hooks: f.hooks,
    until: new Date(Date.now() - 1).toISOString() }), /DEADLINE_EXPIRED/);
  assert.equal(f.calls, 0); assert.equal(f.children.length, 0);
});

test('external trial uses caller cutoff after preparation instead of resetting its nominal duration', async t => {
  const f = await fixture(t), until = new Date(Date.now() + 20000).toISOString(), events = [], started = Date.now();
  f.hooks.beforePublish = async () => new Promise(resolve => setTimeout(resolve, 200));
  const result = await runTrial({ ack: EXTERNAL_ACK, mode: 'external-readonly', port: 0,
    hooks: f.hooks, windowMs: 30000, until, onProgress: event => events.push(event) });
  assert.equal(result.stopReason, 'expired'); assert.equal(result.windowClosedCleanly, true, JSON.stringify(result));
  assert.ok(events.some(e => e.event === 'external-ready'));
  assert.ok(events.every(e => e.deadline === until));
  assert.equal((await inspectTrialJournal(result.lifecycleJournalFile)).deadline, until);
  // The caller cutoff is 20s and the nominal window is 30s. 28s still proves
  // the earlier cutoff won, while allowing full-suite I/O scheduling delay.
  assert.ok(Date.now() - started < 28000, 'the nominal 30-second window must not replace the earlier caller cutoff');
});

test('trial CLI accepts explicit cutoff syntax but refuses expired cutoff and unknown flags without echoing input', async () => {
  const execute = promisify(execFile), script = path.resolve(__dirname, '../scripts/funnel-trial.cjs');
  assert.match((await execute(process.execPath, [script, '--help'])).stdout, /Optional --until ISO/);
  for (const args of [['--external-readonly-15m', '--until', 'PRIVATE_BAD_DATE'], ['--external-readonly', '--unit', 'PRIVATE_TARGET']])
    await assert.rejects(execute(process.execPath, [script, ...args], { env: { ...process.env,
      LOCALBRIDGE_FUNNEL_EXTERNAL_ACK: EXTERNAL_ACK } }), e => {
      assert.ok([1, 2].includes(e.code)); assert.doesNotMatch(e.stdout + e.stderr, /PRIVATE_BAD_DATE|PRIVATE_TARGET/); return true;
    });
});
