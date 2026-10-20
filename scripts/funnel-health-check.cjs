'use strict';
// Read-only comparison of two HTTP clients. Does not start or configure a tunnel.
const { execFile } = require('node:child_process');
const LIMIT = 32768;
const NETWORK_CODES = new Set(['ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT',
  'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET',
  'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'ERR_TLS_CERT_ALTNAME_INVALID']);
function healthUrl(origin) {
  // Accept only an HTTPS Funnel origin, never a credential-bearing MCP URL or arbitrary path.
  const url = new URL(origin);
  if (origin !== url.origin || url.protocol !== 'https:' || url.port || url.username || url.password ||
      !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.ts\.net$/.test(url.hostname))
    throw new Error('HEALTH_ORIGIN_INVALID');
  return origin + '/healthz';
}
function serviceMatches(body) {
  try { return JSON.parse(body).service === 'LocalBridge-Linux'; } catch { return false; }
}
async function readBody(response) {
  if (!response.body) return '';
  const reader = response.body.getReader(), chunks = []; let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(chunks).toString('utf8');
      size += value.byteLength;
      if (size > LIMIT) throw new Error('HEALTH_BODY_LIMIT');
      chunks.push(Buffer.from(value));
    }
  } finally { await reader.cancel().catch(() => {}); }
}
function runCurl(args, signal) {
  return new Promise(resolve => {
    execFile('curl', args, { signal, timeout: 6000, killSignal: 'SIGKILL', maxBuffer: LIMIT + 4096,
      encoding: 'utf8' }, (error, stdout) => resolve({ error, stdout }));
  });
}
async function compareHealth(origin, { signal, fetch = globalThis.fetch, run = runCurl } = {}) {
  const url = healthUrl(origin);
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw new Error('HEALTH_TLS_REQUIRED');
  const startedAt = new Date().toISOString();
  const attempt = async (client, action) => {
    const start = performance.now();
    try { return { client, ...await action(), elapsedMs: Math.round(performance.now() - start) }; }
    catch (error) {
      const code = error?.code || error?.cause?.code;
      return { client, healthy: false, ...(NETWORK_CODES.has(code) ? { networkCode: code } : {}),
        failure: signal?.aborted ? 'cancelled' : error?.message === 'HEALTH_BODY_LIMIT' ? 'body-limit' : 'request-failed',
        elapsedMs: Math.round(performance.now() - start) };
    }
  };
  const results = await Promise.all([
    attempt('node', async () => {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.any([
        AbortSignal.timeout(5000), ...(signal ? [signal] : [])]) });
      const body = await readBody(response);
      return { httpStatus: response.status, healthy: response.ok && serviceMatches(body) };
    }),
    attempt('curl', async () => {
      // -q must be first: ignore curlrc (including redirects/insecure). Inherit existing proxy and CA settings.
      const { error, stdout = '' } = await run(['-q', '--silent', '--show-error', '--proto', '=https',
        '--connect-timeout', '3', '--max-time', '5', '--max-filesize', String(LIMIT),
        '--write-out', '\n%{http_code}', '--url', url], signal);
      if (error) return { healthy: false, failure: signal?.aborted ? 'cancelled' : error.code === 'ENOENT' ? 'client-unavailable' : 'request-failed',
        ...(Number.isInteger(error.code) && error.code >= 1 && error.code <= 99 ? { curlExitCode: error.code } : {}) };
      if (Buffer.byteLength(stdout) > LIMIT + 4) throw new Error('HEALTH_BODY_LIMIT');
      const match = /\n([1-5][0-9]{2})$/.exec(stdout);
      if (!match) return { healthy: false, failure: 'invalid-response' };
      const httpStatus = Number(match[1]);
      return { httpStatus, healthy: httpStatus >= 200 && httpStatus < 300 && serviceMatches(stdout.slice(0, match.index)) };
    })
  ]);
  return { evidence: 'same-host-http-clients', startedAt, finishedAt: new Date().toISOString(), results };
}
if (require.main === module) {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log('node scripts/funnel-health-check.cjs https://<node>.<tailnet>.ts.net');
    console.log('Read-only GET /healthz using Node and curl; no tunnel changes. Run while the approved entry is active.');
  } else (async () => {
    if (process.argv.length !== 3) throw new Error('HEALTH_OPTIONS_INVALID');
    healthUrl(process.argv[2]);
    if (typeof require('node:http').setGlobalProxyFromEnv === 'function') require('node:http').setGlobalProxyFromEnv();
    return compareHealth(process.argv[2]);
  })().then(report => {
    console.log(JSON.stringify(report, null, 2)); process.exitCode = report.results.every(r => r.healthy) ? 0 : 1;
  }).catch(() => { console.error('HEALTH_CHECK_REFUSED: supply only an HTTPS ts.net origin; TLS verification is required.'); process.exitCode = 2; });
}
module.exports = { compareHealth, healthUrl };
