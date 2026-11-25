'use strict';
// Local preparation only. No Funnel, systemd, daemon or regular workspace config access.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { init, modifyWorkspace } = require('../src/setup.cjs');
const { loadConfig } = require('../src/config.cjs');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { assertWorkspaceRoot } = require('../src/public.cjs');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { trialDeadline } = require('./funnel-trial.cjs');
const ACK = 'I_APPROVE_LOCAL_PROJECT_CODING_CHECK';
const STATE_ROOT = path.join(os.homedir(), '.local/state/localbridge-linux');
const inside = (parent, file) => { const r = path.relative(parent, file); return !r || r !== '..' && !r.startsWith('..' + path.sep) && !path.isAbsolute(r); };
const overlaps = (a, b) => inside(a, b) || inside(b, a);
const fail = code => { throw new Error(code); };

async function trustedDirectory(file, privateMode = false, protectedAncestor = false) {
  const st = await fs.lstat(file);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid() ||
      st.mode & (privateMode ? 0o077 : protectedAncestor ? 0o002 : 0o022) || await fs.realpath(file) !== file)
    fail('CODING_PATH_UNTRUSTED');
  return st;
}
async function checkRoot(root, stateParent) {
  if (typeof root !== 'string' || !path.isAbsolute(root) || /[\x00-\x1f\x7f]/.test(root)) fail('CODING_ROOT_INVALID');
  root = path.resolve(root);
  const home = os.homedir(), runtime = path.resolve(__dirname, '..');
  if (root === home || root === path.parse(root).root || overlaps(root, runtime) || overlaps(root, STATE_ROOT) ||
      !inside(STATE_ROOT, stateParent) || stateParent === STATE_ROOT) fail('CODING_ROOT_SCOPE');
  // Share the public preflight's trusted external-mount ancestry policy.
  try { await assertWorkspaceRoot(root); } catch { fail('CODING_PATH_UNTRUSTED'); }
  return root;
}

async function prepareStateParent(stateParent) {
  // An owner-only ancestor (on this board ~/.local is 700) protects traversal
  // even if an intermediate state directory carries an inherited group bit.
  // Do not chmod shared directories. The actual credential anchor and every
  // directory below it must still be owner-only and have no symlink aliases.
  const ancestors = [];
  for (let dir = STATE_ROOT; ; dir = path.dirname(dir)) {
    ancestors.push(dir); if (dir === os.homedir()) break;
  }
  let protectedAncestor = false;
  for (const dir of ancestors.reverse()) {
    const st = await trustedDirectory(dir, dir === STATE_ROOT, protectedAncestor);
    protectedAncestor ||= (st.mode & 0o077) === 0;
  }
  let dir = STATE_ROOT;
  for (const part of path.relative(STATE_ROOT, stateParent).split(path.sep)) {
    dir = path.join(dir, part);
    try { await fs.mkdir(dir, { mode: 0o700 }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
    await trustedDirectory(dir, true);
  }
}

async function runLocalCodingTrial({ root, ack, until, windowMs = 1800000, signal, handleSignals = false,
  stateParent = path.join(STATE_ROOT, 'coding-trials'), onReady, onProgress } = {}) {
  if (ack !== ACK) fail('CODING_ACK_REQUIRED');
  if (!Number.isInteger(windowMs) || windowMs < 100 || windowMs > 1800000) fail('CODING_WINDOW_INVALID');
  const deadline = trialDeadline(until, windowMs);
  stateParent = path.resolve(stateParent);
  root = await checkRoot(root, stateParent);
  if (signal?.aborted) fail('CODING_STOPPED');
  await prepareStateParent(stateParent);
  const rootIdentity = await trustedDirectory(root, true);
  const abort = new AbortController(), handlers = [];
  const report = { mode: 'local-coding-check', publicAccess: false, externalMcpVerified: false,
    until: new Date(deadline).toISOString(), root, workspaceId: null, checks: [], success: false };
  let stateDirectory, stateIdentity, config, offer, bridge, http, client, transport, workspace, timer, guardTimer;
  let reason, guardBusy = false, ready = false;
  const stop = why => {
    if (abort.signal.aborted) return;
    reason = ['completed', 'expired', 'panic', 'stop', 'workspace-revoked', 'failed'].includes(why) ? why : 'stop';
    abort.abort(); bridge?.jobs.killAll();
  };
  const progress = event => { try { onProgress?.({ event, until: report.until, publicAccess: false }); } catch {} };
  const check = (name, passed) => {
    report.checks.push({ name, passed: !!passed });
    if (!passed) fail('CODING_CHECK_FAILED');
  };
  const assertOpen = () => { if (abort.signal.aborted || Date.now() >= deadline) fail('CODING_STOPPED'); };
  const recordFailure = e => {
    const code = String(e?.message || '').split(':', 1)[0];
    report.error ||= /^(CODING|TRIAL|CONFIG|SANDBOX|JOB_ARCHIVE)_[A-Z_]+$/.test(code) ? code : 'CODING_CHECK_UNAVAILABLE';
  };
  const guard = async () => {
    if (guardBusy || abort.signal.aborted) return;
    guardBusy = true;
    try {
      const list = await loadConfig(config), w = list[0], st = await trustedDirectory(root, true);
      if (list.length !== 1 || w.id !== workspace.id || w.root !== root || w.token !== workspace.token ||
          !w.enabled || !w.write || !w.commands || w.shell || w.desktop || w.publicReadOnly ||
          st.ino !== rootIdentity.ino || st.dev !== rootIdentity.dev) fail('CODING_WORKSPACE_REVOKED');
    } catch { stop('workspace-revoked'); }
    finally { guardBusy = false; }
  };
  const externalStop = () => stop('stop');
  try {
    if (signal) { signal.addEventListener('abort', externalStop, { once: true }); if (signal.aborted) externalStop(); }
    if (handleSignals) for (const name of ['SIGTERM', 'SIGINT', 'SIGUSR1']) {
      const handler = () => stop(name === 'SIGUSR1' ? 'panic' : 'stop');
      process.once(name, handler); handlers.push([name, handler]);
    }
    const plannedCloseAt = Math.floor(deadline - Math.min(20000, windowMs / 4));
    timer = setTimeout(() => stop('expired'), Math.max(1, plannedCloseAt - Date.now()));
    // LB_TEMP_RUNTIME_STATE: window config/token state belongs to the authorized coding window; preserve stateParent lifecycle (credential-state exception, existing close/finally cleanup).
    stateDirectory = await fs.mkdtemp(path.join(stateParent, 'window-'));
    stateIdentity = await trustedDirectory(stateDirectory, true);
    config = path.join(stateDirectory, 'workspaces.json'); offer = path.join(stateDirectory, 'connection.json');
    const auditPath = path.join(stateParent, 'audit.jsonl');
    await init(root, 'Project coding acceptance', config, auditPath);
    [workspace] = await loadConfig(config); report.workspaceId = workspace.id;
    assertOpen();
    bridge = createApp({ configPath: config, audit: new AuditLog(auditPath), archiveDirectory: path.join(stateParent, 'jobs'),
      getServiceDeadline: () => plannedCloseAt,
      codingGuard: { id: workspace.id, root, token: workspace.token, deadline, signal: abort.signal } });
    http = await new Promise((resolve, reject) => {
      const server = bridge.app.listen(0, '127.0.0.1', () => resolve(server)); server.once('error', reject);
    });
    assertOpen();
    guardTimer = setInterval(() => { void guard(); }, 100);
    const url = 'http://127.0.0.1:' + http.address().port + '/mcp/' + workspace.token;
    transport = new StreamableHTTPClientTransport(new URL(url), { fetch: (target, options = {}) => fetch(target, {
      ...options, signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000), ...(options.signal ? [options.signal] : [])]) }) });
    client = new Client({ name: 'localbridge-coding-preflight', version: '1' });
    await client.connect(transport, { timeout: 15000 });
    const tools = (await client.listTools()).tools.map(t => t.name);
    check('coding-tool-discovery', ['connection_info', 'workspace_info', 'read_file', 'write_file', 'apply_patch',
      'run_command', 'get_command_output', 'git_status', 'git_diff'].every(name => tools.includes(name)) && !tools.includes('desktop_click'));
    const call = async (name, args = {}) => {
      const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 15000 });
      if (result.isError) fail('CODING_PREFLIGHT_TOOL_ERROR'); return result.structuredContent;
    };
    const info = await call('connection_info'), context = await call('workspace_info');
    check('pinned-sandbox-context', context.root === root && context.id === workspace.id && context.write && context.commands &&
      !context.shell && !context.desktop && context.commandMode === 'sandbox' && context.hostShellAllowed === false &&
      info.commandMode === 'sandbox' && info.hostShellAllowed === false);
    let probe = await call('run_command', { command: 'printf LocalBridge-coding-sandbox-preflight', timeoutSeconds: 10, waitMs: 1000 });
    while (!probe.completed) { assertOpen(); probe = await call('get_command_output', { jobId: probe.jobId, waitMs: 1000 }); }
    check('actual-sandbox-command', probe.exitCode === 0 && probe.sandboxed === true && probe.executionMode === 'sandbox' &&
      probe.output === 'LocalBridge-coding-sandbox-preflight');
    report.runtimeInstanceId = info.runtimeInstanceId; report.sourceId = info.buildInfo.sourceId;
    report.preflightJobId = probe.jobId;
    await guard(); assertOpen();
    await fs.writeFile(offer, JSON.stringify({ mode: report.mode, until: report.until, workspaceId: workspace.id,
      mcpUrl: url }) + '\n', { flag: 'wx', mode: 0o600 });
    assertOpen(); ready = true; progress('local-ready');
    const stopped = new Promise(resolve => {
      if (abort.signal.aborted) resolve(); else abort.signal.addEventListener('abort', resolve, { once: true });
    });
    if (onReady) await Promise.race([stopped, Promise.resolve().then(() => onReady({ credentialFile: offer,
      configPath: config, workspaceId: workspace.id, port: http.address().port, signal: abort.signal, stop }))]);
    await stopped;
  } catch (e) { if (!abort.signal.aborted) { recordFailure(e); stop('failed'); } }
  finally {
    stop(reason || 'failed'); clearTimeout(timer); clearInterval(guardTimer); progress('closing');
    if (workspace) {
      try {
        await modifyWorkspace(workspace.id, 'disable', undefined, config, path.join(stateParent, 'audit.jsonl'));
        report.credentialRevoked = true;
      } catch { report.credentialRevoked = false; }
    }
    if (http?.listening && workspace) {
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
      for (const [name, session] of [['old', transport?.sessionId], ['new', undefined]]) {
        try {
          const response = await fetch('http://127.0.0.1:' + http.address().port + '/mcp/' + workspace.token, {
            method: 'POST', headers: { ...headers, ...(session ? { 'Mcp-Session-Id': session } : {}) },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: session ? 'tools/list' : 'initialize', params: {} }), signal: AbortSignal.timeout(5000) });
          check('revoked-' + name + '-session', response.status === 404); await response.body?.cancel();
        } catch (e) { recordFailure(e); }
      }
    }
    await client?.close().catch(() => {});
    try { await bridge?.close(); report.commandsStopped = !bridge || !bridge.jobs.hasRunning(); }
    catch (e) { report.commandsStopped = false; recordFailure(e); }
    if (http) {
      http.closeAllConnections();
      await new Promise(resolve => http.close(resolve));
    }
    report.backendClosed = !http?.listening;
    if (stateDirectory && stateIdentity) {
      try {
        const st = await trustedDirectory(stateDirectory, true);
        if (st.ino !== stateIdentity.ino || st.dev !== stateIdentity.dev || path.dirname(stateDirectory) !== stateParent)
          fail('CODING_STATE_IDENTITY_CHANGED');
        // Only our private temporary credentials. NEVER remove the real project root.
        await fs.rm(stateDirectory, { recursive: true }); report.credentialsRemoved = true;
      } catch (e) { report.credentialsRemoved = false; recordFailure(e); }
    }
    for (const [name, handler] of handlers) process.removeListener(name, handler);
    signal?.removeEventListener('abort', externalStop);
    report.stopReason = reason; report.readyReached = ready;
    report.success = ready && !report.error && ['completed', 'expired', 'stop', 'panic', 'workspace-revoked'].includes(reason) &&
      report.credentialRevoked === true && report.credentialsRemoved === true && report.commandsStopped && report.backendClosed &&
      report.checks.every(item => item.passed);
    progress('closed');
  }
  return report;
}

if (require.main === module) {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log('Local-only project coding check: --local-check --root ABSOLUTE_ROOT --until UTC_ISO.');
    console.log('Requires LOCALBRIDGE_CODING_LOCAL_ACK. Random loopback port only; no Funnel, systemd or public option.');
  } else (async () => {
    const args = process.argv.slice(2);
    if (args.length !== 5 || args[0] !== '--local-check' || args[1] !== '--root' || args[3] !== '--until') fail('CODING_OPTIONS_INVALID');
    return runLocalCodingTrial({ root: args[2], until: args[4], ack: process.env.LOCALBRIDGE_CODING_LOCAL_ACK,
      handleSignals: true, onProgress: event => console.error(JSON.stringify(event)) });
  })().then(report => { console.log(JSON.stringify(report, null, 2)); process.exitCode = report.success ? 0 : 1; })
    .catch(() => { console.error('CODING_START_REFUSED: check local acknowledgement, root and deadline; no public access requested.'); process.exitCode = 1; });
}
module.exports = { runLocalCodingTrial, checkRoot, prepareStateParent, trustedDirectory, ACK };
