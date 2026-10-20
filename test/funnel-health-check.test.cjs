'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const { compareHealth, healthUrl } = require('../scripts/funnel-health-check.cjs');
const origin = 'https://fixture.tail.ts.net';

test('health comparison refuses credentials, MCP paths, queries, arbitrary hosts and insecure TLS before I/O', async () => {
  let calls = 0;
  const hooks = { fetch: () => calls++, run: () => calls++ };
  for (const value of [origin + '/', origin + '/mcp/PRIVATE_TOKEN', origin + '?secret=PRIVATE_TOKEN',
    'https://user:PRIVATE_TOKEN@fixture.tail.ts.net', 'http://fixture.tail.ts.net',
    'https://fixture.tail.ts.net:444', 'https://example.com', 'https://fixture.tail.ts.net.evil.com',
    'https://-fixture.tail.ts.net', 'invalid PRIVATE_TOKEN']) {
    await assert.rejects(compareHealth(value, hooks));
  }
  assert.equal(healthUrl(origin), origin + '/healthz');
  const prior = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  try {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    await assert.rejects(compareHealth(origin, hooks), /TLS_REQUIRED/);
  } finally {
    if (prior === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    else process.env.NODE_TLS_REJECT_UNAUTHORIZED = prior;
  }
  assert.equal(calls, 0);
});

test('live health comparison runs clients concurrently and distinguishes TLS reset, HTTP and service identity', async () => {
  let release;
  const nodeReady = new Promise(resolve => { release = resolve; });
  const result = await compareHealth(origin, {
    fetch: async (url, options) => {
      assert.equal(url, origin + '/healthz'); assert.equal(options.redirect, 'error');
      release();
      throw Object.assign(new TypeError('PRIVATE_TOKEN'), { cause: { code: 'ECONNRESET' } });
    },
    run: async (args, signal) => {
      await nodeReady;
      assert.equal(args[0], '-q'); assert.ok(args.includes('--max-time')); assert.ok(args.includes('--max-filesize'));
      assert.equal(args.at(-1), origin + '/healthz'); assert.equal(signal, undefined);
      assert.ok(!args.includes('-k') && !args.includes('--location'));
      return { stdout: '{"service":"LocalBridge-Linux","secret":"PRIVATE_BODY"}\n200' };
    }
  });
  assert.equal(result.evidence, 'same-host-http-clients');
  assert.equal(result.results[0].networkCode, 'ECONNRESET'); assert.equal(result.results[0].healthy, false);
  assert.equal(result.results[1].healthy, true); assert.equal(result.results[1].httpStatus, 200);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_|fixture|healthz/);
  assert.ok(Date.parse(result.finishedAt) >= Date.parse(result.startedAt));
  for (const [status, body] of [[200, '{}'], [502, '{"service":"LocalBridge-Linux"}'], [302, 'PRIVATE_REDIRECT']]) {
    const r = await compareHealth(origin, { fetch: async () => new Response(body, { status }),
      run: async () => ({ stdout: body + '\n' + status }) });
    assert.equal(r.results.every(item => !item.healthy && item.httpStatus === status), true);
  }
});

test('health comparison bounds response data and redacts curl stderr and execution errors', async () => {
  const r = await compareHealth(origin, {
    fetch: async () => new Response('PRIVATE_BODY'.repeat(4000)),
    run: async () => ({ error: { code: 35, message: 'PRIVATE_TLS' }, stderr: 'PRIVATE_PROXY', stdout: 'PRIVATE_BODY' })
  });
  assert.equal(r.results[0].failure, 'body-limit'); assert.equal(r.results[1].curlExitCode, 35);
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE_/);
  for (const code of ['ENOENT', 'PRIVATE_CODE']) {
    const result = await compareHealth(origin, { fetch: async () => { throw new Error('PRIVATE_TOKEN'); },
      run: async () => ({ error: { code, message: 'PRIVATE_TOKEN' } }) });
    assert.equal(result.results[1].failure, code === 'ENOENT' ? 'client-unavailable' : 'request-failed');
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE_/);
  }
});

test('health comparison forwards cancellation to both clients and retains no successful fallback', async () => {
  const abort = new AbortController();
  const waiting = signal => new Promise((resolve, reject) => {
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  const promise = compareHealth(origin, { signal: abort.signal,
    fetch: (_url, options) => waiting(options.signal), run: (_args, signal) => waiting(signal) });
  abort.abort(new Error('PRIVATE_ABORT'));
  const result = await promise;
  assert.equal(result.results.every(item => item.failure === 'cancelled' && item.healthy === false), true);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_/);
});

test('health CLI help and invalid arguments never open a tunnel or echo supplied input', async () => {
  const exec = promisify(execFile), file = path.resolve(__dirname, '../scripts/funnel-health-check.cjs');
  assert.match((await exec(process.execPath, [file, '--help'])).stdout, /Read-only/);
  try {
    await exec(process.execPath, [file, origin + '/mcp/PRIVATE_TOKEN']); assert.fail('must refuse');
  } catch (error) {
    assert.equal(error.code, 2); assert.doesNotMatch(error.stdout + error.stderr, /PRIVATE_TOKEN/);
  }
});
