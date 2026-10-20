'use strict';
// Independent SDK client for an explicitly supplied synthetic read-only trial.
// It never opens an ingress, changes workspace permissions or writes project files.
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { HELLO, safeFailure, createDiagnosticFetch } = require('./funnel-trial.cjs');
const { healthUrl } = require('./funnel-health-check.cjs');
const { snapshotTrialSources } = require('./funnel-trial-check.cjs');

function validateEndpoint(value) {
  if (typeof value !== 'string' || value.length > 1024 || /[\x00-\x20\x7f]/.test(value)) throw new Error('READONLY_ENDPOINT_INVALID');
  const url = new URL(value);
  healthUrl(url.origin);
  if (value !== url.origin + url.pathname || !/^\/mcp\/[a-f0-9]{64}$/.test(url.pathname)) throw new Error('READONLY_ENDPOINT_INVALID');
  return url;
}
async function readEndpoint(input, timeoutMs = 10000) {
  // Bounded stdin: tokens must never be passed in argv, echoed, or copied into a report.
  return new Promise((resolve, reject) => {
    let value = '', size = 0;
    const finish = (error, endpoint) => {
      clearTimeout(timer); input.removeListener('data', data); input.removeListener('end', end);
      input.removeListener('error', failed); input.pause();
      if (error) reject(new Error('READONLY_INPUT_UNAVAILABLE')); else resolve(endpoint);
    };
    const data = chunk => {
      size += Buffer.byteLength(chunk);
      if (size > 2048) return finish(true);
      value += chunk.toString('utf8');
    };
    const end = () => { try { const endpoint = value.trim(); validateEndpoint(endpoint); finish(null, endpoint); } catch { finish(true); } };
    const failed = () => finish(true);
    const timer = setTimeout(() => finish(true), timeoutMs);
    input.on('data', data); input.once('end', end); input.once('error', failed); input.resume();
  });
}
async function verifyReadOnly({ endpoint, timeoutMs = 30000, signal, hooks } = {}) {
  const report = { evidence: hooks ? 'local-integration-with-test-hooks' : 'https-mcp-sdk-client',
    networkLocation: 'not-attested', startedAt: new Date().toISOString(),
    checks: [], requestIds: [], httpTrace: [], sdkErrors: [], success: false };
  let phase = 'validate', timer;
  const abort = new AbortController(), clients = [];
  const signals = [abort.signal, ...(signal ? [signal] : [])];
  const total = AbortSignal.any(signals);
  const check = (name, passed) => {
    report.checks.push({ name, passed: !!passed }); if (!passed) throw new Error('READONLY_CHECK_FAILED');
  };
  try {
    const url = validateEndpoint(endpoint);
    if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000) throw new Error('READONLY_TIMEOUT_INVALID');
    if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw new Error('READONLY_TLS_REQUIRED');
    timer = setTimeout(() => abort.abort(), timeoutMs);
    report.verifierSha256 = crypto.createHash('sha256').update(await fs.readFile(__filename)).digest('hex');
    const sources = await snapshotTrialSources();
    report.clientRepositorySourceId = sources.serviceSourceId;
    report.clientSourceFiles = { ...sources.files, 'scripts/mcp-readonly-check.cjs': report.verifierSha256 };
    const request = createDiagnosticFetch(hooks?.fetch || globalThis.fetch, { signal: total, trace: report.httpTrace, phase: () => phase });
    const connect = async () => {
      const client = new Client({ name: 'localbridge-independent-readonly-check', version: '1' });
      client.onerror = error => {
        report.sdkErrors.push({ error: safeFailure(error) }); if (report.sdkErrors.length > 8) report.sdkErrors.shift();
      };
      const transport = new StreamableHTTPClientTransport(url, { fetch: request });
      clients.push({ client, transport }); await client.connect(transport, { timeout: 5000 }); return { client, transport };
    };
    phase = 'initialize-first'; const first = await connect();
    phase = 'discovery';
    const tools = (await first.client.listTools({}, { timeout: 5000 })).tools.map(t => t.name);
    check('discovery', ['connection_info', 'workspace_info', 'list_directory', 'read_file'].every(t => tools.includes(t)) &&
      !tools.some(t => /^(run_command|get_command_output|cancel_command|list_commands|desktop_|screen_)/.test(t)));
    const call = async (client, name, args = {}, allowError = false) => {
      phase = name;
      const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 5000 });
      if (result.isError === true && !allowError) throw new Error('READONLY_TOOL_FAILED');
      return result;
    };
    const info = (await call(first.client, 'connection_info')).structuredContent;
    const ws = (await call(first.client, 'workspace_info')).structuredContent;
    check('synthetic-readonly-scope', ws?.name === 'Synthetic managed Funnel acceptance' &&
      ['write', 'commands', 'shell', 'desktop'].every(k => ws[k] === false) &&
      info?.commandsEnabled === false && info.hostShellAllowed === false && info.commandMode === 'disabled');
    if (/^\d+\.\d+\.\d+(?:-[a-z0-9.]+)?$/.test(info.version || '') && info.version.length < 40) report.remoteVersion = info.version;
    if (/^sha256:[a-f0-9]{64}$/.test(info.buildInfo?.sourceId || '')) report.remoteSourceId = info.buildInfo.sourceId;
    const directory = (await call(first.client, 'list_directory', { path: '.', limit: 20 })).structuredContent;
    check('synthetic-directory', ['hello.txt', 'README.md'].every(n => directory?.entries?.some(e => e.name === n && e.type === 'file')));
    const read = (await call(first.client, 'read_file', { path: 'hello.txt' })).structuredContent;
    check('unicode-read', read?.content === HELLO && typeof read.version === 'string');
    const missing = await call(first.client, 'read_file', { path: 'missing.txt' }, true);
    const error = missing.structuredContent?.error;
    check('ENOENT', missing.isError === true && error?.code === 'ENOENT' && /^[a-f0-9-]{36}$/.test(error.requestId || ''));
    report.requestIds.push(error.requestId);
    const again = (await call(first.client, 'read_file', { path: 'hello.txt' })).structuredContent;
    check('error-recovery', again?.content === HELLO && again.version === read.version);
    phase = 'terminate-first'; await first.transport.terminateSession(); await first.client.close();
    phase = 'initialize-second'; const second = await connect();
    const reconnected = (await call(second.client, 'read_file', { path: 'hello.txt' })).structuredContent;
    check('new-session', reconnected?.content === HELLO && reconnected.version === read.version);
    phase = 'terminate-second'; await second.transport.terminateSession(); await second.client.close();
    report.remoteSessionsTerminated = true;
    report.contentSha256 = crypto.createHash('sha256').update(HELLO).digest('hex');
  } catch (error) {
    report.failedPhase = phase; report.failure = safeFailure(error);
    report.code = /^READONLY_[A-Z_]+$/.test(error.message || '') ? error.message : 'READONLY_CALL_FAILED';
  } finally {
    // Client cleanup only: no credential revocation, ingress changes or retries of failed tools.
    phase = 'client-cleanup'; abort.abort(); clearTimeout(timer);
    const closed = await Promise.allSettled(clients.map(({ client }) => client.close()));
    report.clientsClosed = closed.every(item => item.status === 'fulfilled');
  }
  report.success = !report.code && report.checks.every(c => c.passed) && report.clientsClosed && report.remoteSessionsTerminated === true;
  report.finishedAt = new Date().toISOString();
  return report;
}
if (require.main === module) {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log('Private URL on stdin only: node scripts/mcp-readonly-check.cjs --synthetic');
    console.log('Synthetic read-only trial only; no writes, commands, tunnel control or network-location attestation.');
  } else (async () => {
    if (process.argv.length !== 3 || process.argv[2] !== '--synthetic') throw new Error();
    const endpoint = await readEndpoint(process.stdin);
    if (typeof require('node:http').setGlobalProxyFromEnv === 'function') require('node:http').setGlobalProxyFromEnv();
    return verifyReadOnly({ endpoint });
  })().then(report => { console.log(JSON.stringify(report, null, 2)); process.exitCode = report.success ? 0 : 1; })
    .catch(() => { console.error('READONLY_INPUT_REFUSED: use --help and a private synthetic URL on stdin.'); process.exitCode = 2; });
}
module.exports = { validateEndpoint, readEndpoint, verifyReadOnly };
