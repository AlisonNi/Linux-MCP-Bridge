'use strict';
// Explicit, short-lived synthetic acceptance trial. Never starts a daemon or reads the regular config.
const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { Funnel, funnelOptions } = require('../src/funnel.cjs');
const { initPublic, modifyWorkspace } = require('../src/setup.cjs');
const { loadConfig } = require('../src/config.cjs');
const { start } = require('../src/server.cjs');
const { assertPublicReady } = require('../src/public.cjs');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const ACK = 'I_UNDERSTAND_SYNTHETIC_READ_ONLY_FUNNEL_TRIAL';
const EXTERNAL_ACK = 'I_UNDERSTAND_BOUNDED_EXTERNAL_READ_ONLY_FUNNEL_TRIAL';
const HELLO = 'LocalBridge synthetic Funnel acceptance\n中文与 emoji 🛠️\n';
const { compareHealth } = require('./funnel-health-check.cjs');
const { snapshotTrialSources, readProcess } = require('./funnel-trial-check.cjs');
let active = false;

const ERROR_NAMES = new Set(['Error', 'TypeError', 'TimeoutError', 'AbortError', 'McpError', 'StreamableHTTPError', 'ZodError']);
const NETWORK_CODES = new Set(['ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET',
  'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'ERR_TLS_CERT_ALTNAME_INVALID', 'ERR_INVALID_URL']);
function safeFailure(error) {
  // SDK messages may contain the endpoint or entire response body. Never retain them.
  const result = { name: ERROR_NAMES.has(error?.name) ? error.name : 'Error' };
  const code = error?.code;
  if ((Number.isInteger(code) && ((code >= 100 && code <= 599) || (code >= -32768 && code <= -32000))) || NETWORK_CODES.has(code))
    result.code = code;
  if (NETWORK_CODES.has(error?.cause?.code)) result.causeCode = error.cause.code;
  return result;
}
function createDiagnosticFetch(rawFetch, { signal, trace, phase = () => 'prepare' }) {
  const append = item => { trace.push(item); if (trace.length > 32) trace.shift(); };
  return async (url, options = {}, cleanup = false) => {
    const started = performance.now();
    const target = new URL(typeof url === 'string' || url instanceof URL ? url : url.url);
    const verb = String(options.method || url.method || 'GET').toUpperCase();
    const mcp = /^\/mcp\/[a-f0-9]{64}$/.test(target.pathname);
    const sse = mcp && verb === 'GET';
    let operation = target.pathname === '/healthz' ? 'health' : sse ? 'sse' : mcp && verb === 'DELETE' ? 'session-close' : 'other';
    if (mcp && verb === 'POST' && typeof options.body === 'string') {
      try {
        const method = JSON.parse(options.body).method;
        const operations = { initialize: 'initialize', 'notifications/initialized': 'initialized-notification',
          'tools/list': 'list-tools', 'tools/call': 'call-tool' };
        if (typeof method === 'string' && Object.hasOwn(operations, method)) operation = operations[method];
      } catch { /* No body or parse errors are logged. */ }
    }
    const metadata = { phase: phase(), scope: target.protocol === 'http:' && target.hostname === '127.0.0.1' ? 'loopback'
      : target.protocol === 'https:' ? 'https' : 'other', verb: ['GET', 'HEAD', 'POST', 'DELETE'].includes(verb) ? verb : 'other', operation };
    const signals = [...(options.signal ? [options.signal] : []), ...(!sse ? [AbortSignal.timeout(5000)] : []),
      ...(!cleanup || sse ? [signal] : [])];
    try {
      // The background MCP GET is a long-lived SSE stream. Bound it by the trial
      // and SDK transport lifetime, not a five-second response-body deadline.
      const response = await rawFetch(url, { ...options, redirect: 'error', signal: AbortSignal.any(signals) });
      const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
      append({ ...metadata, event: 'response-headers', elapsedMs: Math.round(performance.now() - started),
        status: response.status, contentType: ['application/json', 'text/event-stream'].includes(type) ? type : 'other',
        sessionHeaderPresent: response.headers.has('mcp-session-id') });
      return response;
    } catch (error) {
      append({ ...metadata, event: 'fetch-error', elapsedMs: Math.round(performance.now() - started), error: safeFailure(error) });
      throw error;
    }
  };
}

async function readAuditSummary(file) {
  const handle = await fs.open(file, 'r');
  try {
    const st = await handle.stat(), length = Math.min(st.size, 262144), start = st.size - length;
    const buffer = Buffer.alloc(length); const { bytesRead } = await handle.read(buffer, 0, length, start);
    let lines = buffer.subarray(0, bytesRead).toString('utf8').split('\n');
    if (start > 0) lines.shift();
    const rows = [];
    for (const line of lines.slice(-256)) {
      let row; try { row = JSON.parse(line); } catch { continue; }
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      if (!['tool.requested', 'tool.ok', 'tool.error'].includes(row.event) ||
          !['connection_info', 'workspace_info', 'list_directory', 'read_file', 'write_file'].includes(row.tool) ||
          !/^[a-f0-9-]{36}$/.test(row.requestId || '') || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(row.time || '')) continue;
      rows.push({ time: row.time, event: row.event, tool: row.tool, requestId: row.requestId,
        ...(['rejected', 'inspect_state'].includes(row.outcome) ? { outcome: row.outcome } : {}) });
    }
    return { attribution: 'not-attested', rows: rows.slice(-64), truncated: start > 0 || lines.length > 256 || rows.length > 64 };
  } finally { await handle.close(); }
}

// Small, append-only local evidence. This is never an authorization or recovery instruction.
const JOURNAL_EVENTS = ['prepared', 'ingress-active', 'external-ready', 'closing', 'closed'];
const JOURNAL_NAME = /^localbridge-trial-[a-f0-9-]{36}\.jsonl$/;
const journalFailure = () => new Error('TRIAL_JOURNAL_UNAVAILABLE');
async function journalDirectory(dir) {
  const st = await fs.lstat(dir);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid() || st.mode & 0o077 ||
      await fs.realpath(dir) !== dir) throw journalFailure();
}
async function createTrialJournal(dir, { trialId, mode, deadline }) {
  if (!/^[a-f0-9-]{36}$/.test(trialId || '') || !['automatic', 'external-readonly'].includes(mode) ||
      !Number.isSafeInteger(deadline)) throw journalFailure();
  await journalDirectory(dir);
  const current = await readProcess(process.pid);
  const owner = { pid: current.pid, bootId: current.bootId, startTicks: current.startTicks };
  const file = path.join(dir, 'localbridge-trial-' + trialId + '.jsonl');
  const handle = await fs.open(file, 'wx', 0o600);
  let identity, queue = Promise.resolve(), failed = false, ended = false, index = -1;
  try {
    await handle.chmod(0o600); identity = await handle.stat();
    const directory = await fs.open(dir, 'r');
    try { await directory.sync(); } finally { await directory.close(); }
  } catch { await handle.close(); throw journalFailure(); }
  const record = (event, cleanClosure) => {
    const work = queue.then(async () => {
      const next = JOURNAL_EVENTS.indexOf(event);
      if (failed || ended || next <= index || (index < 0 && next !== 0) ||
          event === 'closed' && (index !== 3 || typeof cleanClosure !== 'boolean')) throw journalFailure();
      const st = await fs.lstat(file);
      if (!st.isFile() || st.isSymbolicLink() || st.ino !== identity.ino || st.dev !== identity.dev ||
          st.uid !== process.getuid() || st.mode & 0o077 || st.size > 16384) throw journalFailure();
      const row = { version: 1, trialId, mode, deadline: new Date(deadline).toISOString(), owner,
        event, at: new Date().toISOString(), ...(event === 'closed' ? { cleanClosure } : {}) };
      await handle.writeFile(JSON.stringify(row) + '\n'); await handle.sync(); index = next;
    }).catch(() => { failed = true; throw journalFailure(); });
    queue = work.catch(() => {}); return work;
  };
  return { file, record, close: async () => { await queue; ended = true; await handle.close(); } };
}
async function inspectTrialJournal(file) {
  // Validate before reading so a token/config file cannot be echoed through this CLI.
  if (typeof file !== 'string' || !path.isAbsolute(file) || !JOURNAL_NAME.test(path.basename(file))) throw journalFailure();
  await journalDirectory(path.dirname(file));
  const original = await fs.lstat(file);
  if (!original.isFile() || original.isSymbolicLink()) throw journalFailure();
  const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = require('node:fs').constants;
  const handle = await fs.open(file, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
  let body;
  try {
    const st = await handle.stat();
    if (!st.isFile() || st.ino !== original.ino || st.dev !== original.dev ||
        st.uid !== process.getuid() || st.mode & 0o077 || st.size > 16384) throw journalFailure();
    const buffer = Buffer.alloc(16385); const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    if (bytesRead > 16384) throw journalFailure();
    body = buffer.subarray(0, bytesRead).toString('utf8');
  } finally { await handle.close(); }
  const partialTail = !body.endsWith('\n'), lines = body.split('\n'); lines.pop();
  if (!lines.length || lines.length > 5) throw journalFailure();
  let first, last, index = -1;
  for (const line of lines) {
    let row; try { row = JSON.parse(line); } catch { throw journalFailure(); }
    const keys = ['version', 'trialId', 'mode', 'deadline', 'owner', 'event', 'at', ...(row?.event === 'closed' ? ['cleanClosure'] : [])];
    if (!row || Object.keys(row).some(k => !keys.includes(k)) || keys.some(k => !(k in row)) || row.version !== 1 ||
        !/^[a-f0-9-]{36}$/.test(row.trialId || '') || path.basename(file) !== 'localbridge-trial-' + row.trialId + '.jsonl' ||
        !['automatic', 'external-readonly'].includes(row.mode) ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(row.deadline || '') || !Number.isFinite(Date.parse(row.deadline)) ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(row.at || '') || !Number.isFinite(Date.parse(row.at)) || !row.owner || Object.keys(row.owner).sort().join(',') !== 'bootId,pid,startTicks' ||
        !Number.isSafeInteger(row.owner.pid) || row.owner.pid < 1 || !/^[a-f0-9-]{36}$/.test(row.owner.bootId || '') ||
        !/^\d+$/.test(row.owner.startTicks || '') || JOURNAL_EVENTS.indexOf(row.event) <= index ||
        row.event === 'closed' && (index !== 3 || typeof row.cleanClosure !== 'boolean')) throw journalFailure();
    if (!first) { if (row.event !== 'prepared') throw journalFailure(); first = row; }
    else if (row.trialId !== first.trialId || row.mode !== first.mode || row.deadline !== first.deadline ||
        JSON.stringify(row.owner) !== JSON.stringify(first.owner)) throw journalFailure();
    index = JOURNAL_EVENTS.indexOf(row.event); last = row;
  }
  let ownerState = 'unverifiable';
  const boot = (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();
  if (boot !== first.owner.bootId) ownerState = 'previous-boot';
  else try {
    const current = await readProcess(first.owner.pid);
    ownerState = current.uid === process.getuid() && current.startTicks === first.owner.startTicks ? 'matching-process' : 'not-matching';
  } catch (error) { if (error.code === 'ENOENT' || error.code === 'ESRCH') ownerState = 'not-running'; }
  return { evidence: 'local-phase-journal', integrity: 'syntax-and-local-file-permissions-only',
    trialId: first.trialId, mode: first.mode, deadline: first.deadline, lastEvent: last.event, lastRecordedAt: last.at,
    state: last.event === 'closed' && !partialTail ? last.cleanClosure ? 'closed-cleanly-recorded' : 'closed-unverified-recorded' : 'unfinished',
    partialTail, ownerState, deadlineReached: Date.now() >= Date.parse(first.deadline),
    externalMcpVerified: false, changesApplied: false,
    note: 'Recorded local evidence only; expiry or owner exit is not proof of route revocation. No recovery, cleanup or process signal was performed.' };
}

function trialDeadline(until, windowMs, now = Date.now()) {
  if (until === undefined) return now + windowMs;
  const deadline = typeof until === 'string' ? Date.parse(until) : NaN;
  if (!Number.isFinite(deadline) || new Date(deadline).toISOString() !== until || deadline - now > windowMs)
    throw new Error('TRIAL_DEADLINE_INVALID');
  if (deadline <= now) throw new Error('TRIAL_DEADLINE_EXPIRED');
  return deadline;
}

async function runTrial({ ack, mode = 'automatic', port = 18794, windowMs = 480000, until,
  handleSignals = false, signal, onProgress, hooks } = {}) {
  if (!['automatic', 'external-readonly'].includes(mode)) throw new Error('TRIAL_OPTIONS_INVALID');
  const external = mode === 'external-readonly';
  if (ack !== (external ? EXTERNAL_ACK : ACK)) throw new Error('TRIAL_ACK_REQUIRED');
  if (![0, 18794].includes(port) || !Number.isInteger(windowMs) || windowMs < 100 || windowMs > (external ? 1800000 : 480000))
    throw new Error('TRIAL_OPTIONS_INVALID');
  const deadline = trialDeadline(until, windowMs);
  if (active) throw new Error('TRIAL_ALREADY_RUNNING');
  active = true;
  const report = { evidence: hooks ? 'local-integration-with-test-hooks' : 'public-https-sdk',
    sourceId: require('../src/build-info.cjs').buildInfo.sourceId, checks: [], requestIds: [], httpTrace: [], sdkErrors: [], success: false };
  report.mode = mode;
  if (external) {
    report.evidence = hooks ? 'local-integration-with-test-hooks' : 'external-readonly-window';
    report.externalMcpVerified = false;
    report.verificationStatus = 'external-evidence-required';
    report.boardPublicSdk = 'not-run';
  }
  const abort = new AbortController();
  const trialId = require('node:crypto').randomUUID();
  report.trialId = trialId;
  const progress = (event, fields = {}) => {
    // Only non-secret health metadata. An observer failure must never prevent cleanup.
    try { onProgress?.({ event, trialId, at: new Date().toISOString(), deadline: new Date(deadline).toISOString(), ...fields }); } catch {}
  };
  const previous = { ack: process.env.LOCALBRIDGE_PUBLIC_ACK, skills: process.env.LOCALBRIDGE_SKILLS_DIR };
  let base, root, config, audit, workspace, instance, funnel, timer, guardTimer, closing, reason, phase = 'prepare', signals = [];
  let offerPath, offerIdentity, offerWork, inputHandler, journal;
  const clients = [], sessions = new Map();
  const rawFetch = hooks?.fetch || globalThis.fetch;
  const check = (name, passed) => {
    report.checks.push({ name, passed: !!passed });
    if (!passed) throw new Error('TRIAL_CHECK_FAILED');
  };
  const request = createDiagnosticFetch(rawFetch, { signal: abort.signal, trace: report.httpTrace, phase: () => closing ? 'cleanup' : phase });
  const removeOffer = async () => {
    if (!offerIdentity) return;
    try {
      const st = await fs.lstat(offerPath);
      if (!st.isFile() || st.isSymbolicLink() || st.ino !== offerIdentity.ino || st.dev !== offerIdentity.dev)
        throw new Error('TRIAL_CREDENTIAL_FILE_CHANGED');
      await fs.unlink(offerPath); report.credentialFileRemoved = true;
    } catch (error) {
      if (error.code === 'ENOENT') report.credentialFileRemoved = true;
      else { report.credentialFileRemoved = false; report.error ||= 'TRIAL_CREDENTIAL_FILE_CLEANUP_UNVERIFIED'; }
    }
  };
  const rpc = async (origin, method, sessionId) => {
    const response = await request(origin + '/mcp/' + workspace.token, { method: 'POST', headers: {
      'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
      ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method,
      params: method === 'initialize' ? { protocolVersion: '2025-03-26', capabilities: {},
        clientInfo: { name: 'funnel-trial-revocation', version: '1' } } : {} }) }, true);
    await response.body?.cancel(); return response.status;
  };
  const stop = stopReason => closing ||= (async () => {
    reason = stopReason; abort.abort(); clearTimeout(timer); clearInterval(guardTimer);
    progress('closing');
    // Do not let journal IO delay credential revocation or backend shutdown.
    void journal?.record('closing').catch(() => { report.error ||= 'TRIAL_JOURNAL_UNAVAILABLE'; });
    if (workspace) {
      try {
        await modifyWorkspace(workspace.id, 'disable', undefined, config, audit);
        report.credentialRevoked = true;
        await Promise.all([...sessions].flatMap(([label, session]) => [
          ['old', 'tools/list', session.id], ['new', 'initialize', undefined]
        ].map(async ([kind, method, id]) => {
          let status = 0;
          try { status = await rpc(session.origin, method, id); } catch { /* Transport failure is not a 404 proof. */ }
          report.checks.push({ name: label + '.revoked-' + kind, passed: status === 404, httpStatus: status });
        })));
      } catch { report.credentialRevoked = false; }
    }
    await Promise.allSettled(clients.map(c => c.close()));
    const stopped = await Promise.allSettled([funnel?.stop(), instance?.stop()]);
    report.cleanup = stopped[0].status === 'fulfilled' && funnel ? funnel.status().cleanup.state : 'unverified';
    report.backendClosed = !instance?.http.listening && stopped[1].status === 'fulfilled';
    // A late file-open/write cannot republish credentials after shutdown. Never
    // delay backend shutdown waiting for a local credential-file operation.
    await offerWork?.catch(() => {}); await removeOffer();
  })();
  const guard = async () => {
    if (closing) return;
    try {
      const list = await loadConfig(config), current = list.find(w => w.id === workspace.id);
      if (!current || !current.enabled || !current.publicReadOnly || current.root !== workspace.root ||
          current.token !== workspace.token || current.expiresAt !== workspace.expiresAt ||
          ['write', 'commands', 'shell', 'desktop'].some(k => current[k] !== false)) throw new Error();
    } catch {
      if (!closing) { report.error ||= 'TRIAL_WORKSPACE_REVOKED'; void stop('workspace-revoked'); }
    }
  };
  const sdkCheck = async (origin, label) => {
    const connect = async () => {
      const client = new Client({ name: 'localbridge-funnel-trial', version: '1' });
      const clientPhase = phase;
      client.onerror = error => {
        report.sdkErrors.push({ client: clientPhase, error: safeFailure(error) });
        if (report.sdkErrors.length > 8) report.sdkErrors.shift();
      };
      const transport = new StreamableHTTPClientTransport(new URL(origin + '/mcp/' + workspace.token), { fetch: request });
      clients.push(client); await client.connect(transport, { timeout: 5000 });
      return { client, transport };
    };
    phase = label + '.connect-first';
    const first = await connect();
    phase = label + '.list-tools';
    const names = (await first.client.listTools({}, { timeout: 5000 })).tools.map(t => t.name);
    check(label + '.discovery', ['connection_info', 'workspace_info', 'read_file', 'list_directory'].every(n => names.includes(n)) &&
      !names.some(n => /^(run_command|get_command_output|cancel_command|list_commands|desktop_|screen_)/.test(n)));
    const call = (name, args = {}) => {
      phase = label + '.' + name;
      return first.client.callTool({ name, arguments: args }, undefined, { timeout: 5000 });
    };
    const info = (await call('connection_info')).structuredContent;
    const ws = (await call('workspace_info')).structuredContent;
    check(label + '.permissions', info.commandsEnabled === false && info.hostShellAllowed === false &&
      info.commandMode === 'disabled' && ['write', 'commands', 'shell', 'desktop'].every(k => ws[k] === false));
    const read = (await call('read_file', { path: 'hello.txt' })).structuredContent;
    check(label + '.unicode-read', read.content === HELLO);
    for (const [name, args, code] of [
      ['read_file', { path: 'missing.txt' }, 'ENOENT'],
      ['write_file', { path: 'hello.txt', content: 'forbidden', expectedVersion: read.version }, 'PERMISSION_DENIED']
    ]) {
      const result = await call(name, args), error = result.structuredContent?.error;
      check(label + '.' + code, result.isError === true && error?.code === code && /^[a-f0-9-]{36}$/.test(error.requestId || ''));
      report.requestIds.push(error.requestId);
    }
    const again = (await call('read_file', { path: 'hello.txt' })).structuredContent;
    check(label + '.error-recovery', again.content === HELLO && again.version === read.version);
    phase = label + '.close-first';
    await first.transport.terminateSession(); await first.client.close();
    phase = label + '.connect-second';
    const second = await connect();
    phase = label + '.read-second';
    check(label + '.new-session', (await second.client.callTool({ name: 'read_file', arguments: { path: 'hello.txt' } },
      undefined, { timeout: 5000 })).structuredContent.content === HELLO);
    sessions.set(label, { origin, id: second.transport.sessionId });
    phase = label + '.invalid-token';
    const bad = await request(origin + '/mcp/' + '0'.repeat(64), { method: 'POST', headers: {
      'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: '{}' });
    check(label + '.invalid-token', bad.status === 404); await bad.body?.cancel();
  };
  try {
    if (signal?.aborted) throw new Error('TRIAL_STOPPED');
    report.provenance = await snapshotTrialSources();
    // A private sibling of the source tree passes the real public-path preflight. Never accept a user/business root.
    base = await fs.mkdtemp(path.join(path.dirname(path.resolve(__dirname, '..')), '.lb-funnel-trial-'));
    root = path.join(base, 'synthetic'); const privateDir = path.join(base, 'private');
    await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(privateDir, { mode: 0o700 });
    const skills = path.join(privateDir, 'empty-skills'); await fs.mkdir(skills, { mode: 0o700 });
    config = path.join(privateDir, 'workspaces.json'); audit = path.join(privateDir, 'audit.jsonl');
    await fs.writeFile(path.join(root, 'hello.txt'), HELLO, { mode: 0o600 });
    await fs.writeFile(path.join(root, 'README.md'), 'Synthetic read-only Funnel trial; no project files.\n', { mode: 0o600 });
    await initPublic(root, Math.ceil(windowMs / 60000), 'Synthetic managed Funnel acceptance', config, audit);
    const raw = JSON.parse(await fs.readFile(config, 'utf8'));
    raw.workspaces[0].expiresAt = new Date(deadline).toISOString();
    await fs.writeFile(config, JSON.stringify(raw), { mode: 0o600 });
    [workspace] = await loadConfig(config);
    await assertPublicReady({ workspaceRoot: root });
    funnel = new Funnel(() => {}, { ...hooks?.tunnelOptions, workspaceRoots: [root],
      onUnsafe: code => { report.error = code; void stop('tunnel-error'); } });
    await funnel.prepare();
    journal = await createTrialJournal(path.dirname(funnel.socketPath), { trialId, mode, deadline })
      .catch(() => { throw journalFailure(); });
    report.lifecycleJournalFile = journal.file;
    await journal.record('prepared');
    process.env.LOCALBRIDGE_PUBLIC_ACK = 'I_UNDERSTAND_SHORT_LIVED_READ_ONLY';
    process.env.LOCALBRIDGE_SKILLS_DIR = skills;
    instance = await start({ configPath: config, auditPath: audit, port });
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error('TRIAL_DEADLINE_EXPIRED');
    // Reserve cleanup time inside the original absolute window; never refresh on retry.
    timer = setTimeout(() => void stop('expired'), Math.max(1, remaining - Math.min(20000, windowMs / 4)));
    if (handleSignals) for (const signal of ['SIGINT', 'SIGTERM', 'SIGUSR1']) {
      const handler = () => void stop(signal === 'SIGUSR1' ? 'panic' : 'stop');
      process.once(signal, handler); signals.push([signal, handler]);
    }
    if (signal) {
      inputHandler = () => void stop('stop');
      signal.addEventListener('abort', inputHandler, { once: true });
      if (signal.aborted) inputHandler();
    }
    const local = 'http://127.0.0.1:' + instance.port;
    phase = 'loopback-sdk';
    await sdkCheck(local, 'loopback');
    await hooks?.beforePublish?.({ root, config, port: instance.port });
    if (external) await guard();
    if (closing || Date.now() >= deadline) throw new Error('TRIAL_DEADLINE_EXPIRED');
    phase = 'funnel-start';
    const origin = await funnel.start(instance.port);
    if (closing || abort.signal.aborted) throw new Error('TRIAL_DEADLINE_EXPIRED');
    await journal.record('ingress-active');
    if (closing || abort.signal.aborted) throw new Error('TRIAL_STOPPED');
    progress('ingress-active', { healthUrl: origin + '/healthz', journalFile: journal.file });
    if (external) {
      await guard();
      if (closing) throw new Error('TRIAL_STOPPED');
      let checking = false;
      guardTimer = setInterval(() => {
        if (checking || closing) return;
        checking = true; void guard().finally(() => { checking = false; });
      }, hooks?.guardIntervalMs || 1000);
      // Reuse the protected socket directory; never accept an arbitrary token output path.
      await funnelOptions({ executable: funnel.executable, socketPath: funnel.socketPath, workspaceRoots: [root] });
      offerPath = path.join(path.dirname(funnel.socketPath), 'localbridge-external-' + trialId + '.json');
      offerWork = (async () => {
        if (closing) throw new Error('TRIAL_STOPPED');
        const handle = await fs.open(offerPath, 'wx', 0o600);
        try {
          offerIdentity = await handle.stat(); await handle.chmod(0o600);
          await handle.writeFile(JSON.stringify({ mode, trialId, expiresAt: new Date(deadline).toISOString(),
            mcpUrl: origin + '/mcp/' + workspace.token }) + '\n');
        } finally { await handle.close(); }
      })();
      await offerWork;
      if (closing || abort.signal.aborted) throw new Error('TRIAL_STOPPED');
      report.credentialFileCreated = true;
      await journal.record('external-ready');
      if (closing || abort.signal.aborted) throw new Error('TRIAL_STOPPED');
      progress('external-ready', { healthUrl: origin + '/healthz', credentialFile: offerPath, journalFile: journal.file });
    }
    phase = 'public-health-comparison';
    report.healthComparison = await compareHealth(origin, { signal: abort.signal, fetch: request, run: hooks?.healthRun });
    progress('health-comparison', { comparison: report.healthComparison });
    if (external) {
      phase = 'awaiting-external-client';
      // Neither a manual health report nor local diagnostics can certify an
      // external MCP client. Only expiry/local stop/safety revocation ends this wait.
      await new Promise(resolve => {
        if (abort.signal.aborted) resolve(); else abort.signal.addEventListener('abort', resolve, { once: true });
      });
    } else {
      // curl/browser reachability never overrides the Node path required by the SDK.
      phase = 'public-health-warmup';
      const warmupEnd = Math.min(deadline - Math.min(20000, windowMs / 4), Date.now() + 100000);
      let healthy = false;
      while (!abort.signal.aborted && Date.now() < warmupEnd) {
        try { const r = await request(origin + '/healthz'); healthy = r.ok && (await r.json()).service === 'LocalBridge-Linux'; } catch {}
        if (healthy) break;
        await delay(1000, undefined, { signal: abort.signal });
      }
      check('public.https-ready', healthy);
      phase = 'public-sdk';
      await sdkCheck(origin, 'public');
      // Exercise recovery only by terminating our own ChildProcess, never a daemon or historical PID.
      phase = 'reconnect';
      const previousChild = funnel.child; previousChild.kill('SIGTERM');
      const reconnectEnd = Math.min(deadline, Date.now() + 30000);
      while (!abort.signal.aborted && Date.now() < reconnectEnd &&
        !(funnel.child !== previousChild && funnel.state === 'running')) await delay(100, undefined, { signal: abort.signal });
      check('public.same-identity-reconnect', !closing && funnel.child !== previousChild && funnel.state === 'running' && funnel.url === origin);
      phase = 'reconnected-sdk';
      await sdkCheck(origin, 'reconnected');
    }
  } catch (e) {
    const code = String(e.message || '').split(':', 1)[0];
    report.failedPhase = phase;
    report.failure = safeFailure(e);
    report.error ||= /^(TRIAL|FUNNEL|PUBLIC)_[A-Z_]+$/.test(code) ? code : 'TRIAL_CHECK_UNAVAILABLE';
  } finally {
    await stop(reason || (report.error ? Date.now() >= deadline ? 'expired' : 'failed' : 'completed'));
    if (workspace) {
      try { check('fixture.unchanged', await fs.readFile(path.join(root, 'hello.txt'), 'utf8') === HELLO); } catch { report.error ||= 'TRIAL_FIXTURE_CHANGED'; }
      try { check('audit.no-token', !(await fs.readFile(audit, 'utf8')).includes(workspace.token)); } catch { report.error ||= 'TRIAL_AUDIT_UNAVAILABLE'; }
      if (external) {
        try { report.toolAuditSummary = await readAuditSummary(audit); }
        catch { report.error ||= 'TRIAL_AUDIT_UNAVAILABLE'; }
      }
    }
    if (base) { try { await fs.rm(base, { recursive: true }); report.fixtureRemoved = true; } catch { report.fixtureRemoved = false; } }
    for (const [signal, handler] of signals) process.removeListener(signal, handler);
    if (inputHandler) signal.removeEventListener('abort', inputHandler);
    for (const [key, value] of [['LOCALBRIDGE_PUBLIC_ACK', previous.ack], ['LOCALBRIDGE_SKILLS_DIR', previous.skills]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    active = false;
  }
  report.stopReason = reason;
  let clean = !report.error && report.checks.every(c => c.passed) && report.credentialRevoked === true &&
    report.cleanup === 'verified' && report.backendClosed === true && report.fixtureRemoved === true;
  if (journal) {
    try {
      await journal.record('closed', clean && (!offerIdentity || report.credentialFileRemoved === true));
      report.lifecycleJournalComplete = true;
    } catch { report.error ||= 'TRIAL_JOURNAL_UNAVAILABLE'; clean = false; report.lifecycleJournalComplete = false; }
    finally { await journal.close().catch(() => { report.error ||= 'TRIAL_JOURNAL_UNAVAILABLE'; clean = false; report.lifecycleJournalComplete = false; }); }
  }
  report.success = !external && clean;
  if (external) report.windowClosedCleanly = clean && (!offerIdentity || report.credentialFileRemoved === true);
  progress('closed', { cleanup: report.cleanup, backendClosed: report.backendClosed, fixtureRemoved: report.fixtureRemoved });
  return report;
}
if (require.main === module) {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log('Only after explicit owner approval: LOCALBRIDGE_FUNNEL_TRIAL_ACK=<documented acknowledgement> node scripts/funnel-trial.cjs --run');
    console.log('Uses explicit LB_TAILSCALE/LB_TAILSCALE_SOCKET; synthetic read-only data, port 18794, default 8-minute window; no daemon/unit/linger changes.');
    console.log('Read-only local inspection: --inspect-journal /absolute/private/localbridge-trial-<id>.jsonl; never publishes or cleans up.');
    console.log('Optional --external-readonly (8 minutes), --external-readonly-15m (15 minutes) or --external-readonly-30m (30 minutes) requires LOCALBRIDGE_FUNNEL_EXTERNAL_ACK and approval for that duration; private 600 URL file, absolute deadline; external evidence is never automatically certified.');
    console.log('Optional --until ISO pins an existing absolute deadline within the selected window; expired deadlines are refused before preparation.');
  } else if (process.argv.length === 4 && process.argv[2] === '--inspect-journal') {
    inspectTrialJournal(process.argv[3]).then(result => console.log(JSON.stringify(result, null, 2)))
      .catch(() => { console.error('TRIAL_JOURNAL_UNAVAILABLE: inspect a private phase journal; no changes applied.'); process.exitCode = 2; });
  } else if (![3, 5].includes(process.argv.length) || process.argv.length === 5 && process.argv[3] !== '--until' ||
    !['--run', '--external-readonly', '--external-readonly-15m', '--external-readonly-30m'].includes(process.argv[2])) {
    console.error('TRIAL_OPTIONS_INVALID: use --help; no public changes applied.'); process.exitCode = 2;
  } else (async () => {
    const external = process.argv[2] !== '--run';
    const ack = process.env[external ? 'LOCALBRIDGE_FUNNEL_EXTERNAL_ACK' : 'LOCALBRIDGE_FUNNEL_TRIAL_ACK'];
    if (ack !== (external ? EXTERNAL_ACK : ACK)) throw new Error('TRIAL_ACK_REQUIRED');
    // Same proxy-aware fetch setup as bridge.cjs; never print existing proxy credentials.
    const configureProxy = require('node:http').setGlobalProxyFromEnv;
    if (typeof configureProxy === 'function') configureProxy();
    return runTrial({ ack, mode: external ? 'external-readonly' : 'automatic', handleSignals: true,
      until: process.argv[4],
      windowMs: process.argv[2] === '--external-readonly-30m' ? 1800000 : process.argv[2] === '--external-readonly-15m' ? 900000 : 480000,
      onProgress: event => console.error(JSON.stringify(event)) });
  })().then(report => {
    console.log(JSON.stringify(report, null, 2)); process.exitCode = report.success ? 0 : 1;
  }).catch(() => { console.error('TRIAL_START_REFUSED: inspect acknowledgement/options; no public changes applied.'); process.exitCode = 1; });
}
module.exports = { runTrial, trialDeadline, ACK, EXTERNAL_ACK, HELLO, safeFailure, createDiagnosticFetch, readAuditSummary, createTrialJournal, inspectTrialJournal };
