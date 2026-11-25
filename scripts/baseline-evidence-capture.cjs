'use strict';
// READ-ONLY baseline evidence capture for the ChatGPT MCP capability baseline.
// Default --plan has zero side effects and reads no private state. The only
// execution mode --capture <endpoint-file> performs local/loopback HTTP JSON-RPC
// against a workspace-scoped MCP endpoint and captures RAW protocol fields that
// the web client hides: tools/list JSON, _meta.localbridge.requestId and the
// structured error layer. Credentials are read from a private 0600 file, never
// from argv; the full URL/token is redacted from all output and never persisted.
// This script does not enable Worker, change production defaults, write files,
// start services or claim any acceptance/admission/deployment conclusion.
const fs = require('node:fs/promises');
const path = require('node:path');

const PROTOCOL = '2025-03-26';
const MAX_FILE = 16384;
const MAX_RESPONSE = 2 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 15000;

function plan() {
  return {
    evidence: 'baseline-evidence-capture',
    reviewOnly: true,
    defaultMode: '--plan',
    modes: ['--plan', '--capture'],
    captures: [
      'tools/list raw JSON (tool names, inputSchema, outputSchema, execution annotations)',
      'tools/call success raw _meta.localbridge.requestId and runtimeInstanceId via connection_info',
      'tools/call error raw isError + structuredContent.error + content[] serialization via read_file on a missing probe'
    ],
    boundaries: {
      noFileWrites: true, noServiceActions: true, noConfigWrites: true, noGitMutations: true,
      workerNotEnabled: true, productionDefaultUnchanged: true, tokenNeverInArgv: true,
      fullUrlRedacted: true, notAcceptanceEvidence: true, notDeploymentOrReleaseAuthorization: true
    },
    endpointFile: {
      permission: '0600 regular file, owner-only, <= 16384 bytes',
      content: 'exactly one http(s) URL to /mcp/<64 hex token>; https remote or http loopback only',
      note: 'URL is read from the private file, redacted from output, and never written back'
    },
    usage: 'node scripts/baseline-evidence-capture.cjs --capture <endpoint-file> [--probe <relative-path>] [--timeout-ms N]'
  };
}

function redact(text, secrets) {
  let out = String(text);
  for (const secret of secrets) if (secret) out = out.split(secret).join('[REDACTED]');
  return out.replace(/\/mcp\/[a-f0-9]{64}/gi, '/mcp/[REDACTED]');
}

function parseEndpoint(text, readUrl = u => u) {
  const matches = String(text).trim().split(/\s+/).filter(Boolean);
  if (matches.length !== 1) throw new Error('ENDPOINT_EXPECTED_EXACTLY_ONE_URL');
  const raw = matches[0];
  let url;
  try { url = new URL(readUrl(raw)); } catch { throw new Error('ENDPOINT_INVALID_URL'); }
  if (url.username || url.password || url.search || url.hash) throw new Error('ENDPOINT_FORBIDDEN_COMPONENTS');
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))) {
    throw new Error('ENDPOINT_REQUIRES_HTTPS_OR_LOOPBACK');
  }
  if (!/^\/mcp\/[a-f0-9]{64}$/.test(url.pathname)) throw new Error('ENDPOINT_WRONG_PATH');
  const token = url.pathname.slice('/mcp/'.length);
  return { url: url.toString(), token, secrets: [raw, url.toString(), token] };
}

async function readEndpointFile(file, readFile = p => fs.readFile(p, 'utf8'), stat = p => fs.lstat(p)) {
  const st = await stat(file);
  if (!st.isFile() || st.isSymbolicLink()) throw new Error('ENDPOINT_NOT_REGULAR_FILE');
  if (typeof process.getuid === 'function' && st.uid !== process.getuid()) throw new Error('ENDPOINT_NOT_OWNER');
  if ((st.mode & 0o777) !== 0o600) throw new Error('ENDPOINT_NOT_PRIVATE_0600');
  if (st.size > MAX_FILE) throw new Error('ENDPOINT_TOO_LARGE');
  return parseEndpoint(await readFile(file));
}

function postFactory(fetchImpl, endpoint, secrets, timeoutMs) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': PROTOCOL };
  return async (method, params = {}, sessionId, id = 1) => {
    const req = { jsonrpc: '2.0', id, method, params };
    const postHeaders = { ...headers, ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}) };
    let response;
    try {
      response = await fetchImpl(endpoint, { method: 'POST', headers: postHeaders, body: JSON.stringify(req), redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
    } catch { throw new Error('FETCH_FAILED'); } // Transport messages can contain the credential URL.
    if (!response.ok) return { status: response.status, body: null, rawText: redact('HTTP ' + response.status, secrets) };
    let text;
    try { text = await response.text(); } catch { throw new Error('RESPONSE_READ_FAILED'); }
    if (Buffer.byteLength(text, 'utf8') > MAX_RESPONSE) throw new Error('RESPONSE_TOO_LARGE');
    if (/^event:|^data:/m.test(text)) {
      const data = text.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n');
      text = data;
    }
    let body;
    try { body = JSON.parse(text); } catch { throw new Error('RESPONSE_NOT_JSON'); }
    if (!body || body.jsonrpc !== '2.0' || body.id !== id || body.error || !Object.hasOwn(body, 'result'))
      throw new Error('RESPONSE_RPC_MISMATCH');
    return { status: response.status, sid: response.headers.get('mcp-session-id'), body, rawText: text };
  };
}

async function capture({ endpointFile, probe = '__baseline_missing_probe__.txt', timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl = (...args) => fetch(...args), readFile, stat, now = () => new Date().toISOString() } = {}) {
  if (typeof endpointFile !== 'string' || !endpointFile) throw new Error('CAPTURE_REQUIRES_ENDPOINT_FILE');
  if (typeof probe !== 'string' || !probe || probe.includes('..') || path.isAbsolute(probe) || probe.includes('\\')) {
    throw new Error('PROBE_MUST_BE_WORKSPACE_RELATIVE');
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 120000) throw new Error('TIMEOUT_OUT_OF_RANGE');
  const creds = await readEndpointFile(endpointFile, readFile, stat);
  const post = postFactory(fetchImpl, creds.url, creds.secrets, timeoutMs);
  const capturedAt = now();
  const init = await post('initialize', { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: 'baseline-evidence-capture', version: '1' } });
  if (init.status !== 200 || !init.sid || !init.body?.result) throw new Error('INITIALIZE_FAILED: ' + init.status);
  const sid = init.sid;
  const list = await post('tools/list', {}, sid, 2);
  if (list.status !== 200 || !Array.isArray(list.body?.result?.tools)) throw new Error('TOOLS_LIST_FAILED: ' + list.status);
  const success = await post('tools/call', { name: 'connection_info', arguments: {} }, sid, 3);
  if (success.status !== 200 || !success.body?.result) throw new Error('SUCCESS_CALL_FAILED: ' + success.status);
  const failure = await post('tools/call', { name: 'read_file', arguments: { path: probe } }, sid, 4);
  if (failure.status !== 200 || !failure.body?.result) throw new Error('ERROR_CALL_FAILED: ' + failure.status);

  const sres = success.body.result, fres = failure.body.result;
  const meta = sres._meta?.localbridge || null;
  const serr = fres.structuredContent?.error || null;
  const contentErrorBlocks = Array.isArray(fres.content)
    ? fres.content.filter(b => b && b.type === 'text' && /"error"/.test(b.text)).map(b => b.text) : [];
  const report = {
    evidence: 'baseline-evidence-capture',
    capturedAt, protocol: PROTOCOL,
    endpoint: redact(new URL(creds.url).origin + new URL(creds.url).pathname.replace(/[a-f0-9]{64}$/, '[REDACTED]'), creds.secrets),
    checks: {
      successIsNotError: sres.isError !== true,
      toolsListRaw: Array.isArray(list.body.result.tools),
      successMetaLocalbridge: !!meta && typeof meta.requestId === 'string' && meta.requestId.length > 0,
      successRuntimeInstanceId: typeof meta?.runtimeInstanceId === 'string',
      errorIsError: fres.isError === true,
      errorStructured: !!serr && typeof serr.code === 'string' && typeof serr.requestId === 'string',
      errorContentSerialization: contentErrorBlocks.length > 0
    },
    raw: {
      toolsList: list.body.result,
      success: { isError: !!sres.isError, _meta: sres._meta ?? null, structuredContent: sres.structuredContent ?? null },
      failure: { isError: fres.isError === true, structuredContent: fres.structuredContent ?? null, content: fres.content ?? null }
    },
    boundaries: {
      redactedOutput: true, tokenNeverInArgv: true, noFileWrites: true, noServiceActions: true,
      workerNotEnabled: true, productionDefaultUnchanged: true,
      notAcceptanceEvidence: true, notDeploymentOrReleaseAuthorization: true
    }
  };
  report.status = Object.values(report.checks).every(Boolean) ? 'verified' : 'incomplete';
  const serialized = JSON.stringify(report);
  if (creds.secrets.some(s => s && serialized.includes(s))) throw new Error('REDACTION_FAILED');
  return report;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.length === 1 && ['--plan', '--help'].includes(args[0])) {
    process.stdout.write(JSON.stringify(plan(), null, 2) + '\n');
    return 0;
  }
  if (args[0] === '--capture') {
    const file = args[1];
    if (!file || file.startsWith('--')) { process.stderr.write('CAPTURE_REQUIRES_ENDPOINT_FILE\n'); return 2; }
    let probe = '__baseline_missing_probe__.txt', timeoutMs = DEFAULT_TIMEOUT_MS;
    for (let i = 2; i < args.length; i += 2) {
      if (args[i] === '--probe' && args[i + 1]) probe = args[i + 1];
      else if (args[i] === '--timeout-ms' && /^\d+$/.test(args[i + 1] || '')) timeoutMs = Number(args[i + 1]);
      else { process.stderr.write('UNKNOWN_ARG: ' + args[i] + '\n'); return 2; }
    }
    const report = await capture({ endpointFile: file, probe, timeoutMs });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    return report.status === 'verified' ? 0 : 1;
  }
  process.stderr.write('UNKNOWN_MODE\n');
  return 2;
}

if (require.main === module) {
  main().then(code => process.exitCode = code).catch(e => { process.stderr.write(String(e && e.message || e) + '\n'); process.exitCode = 1; });
}
module.exports = { plan, capture, parseEndpoint, redact, readEndpointFile };
