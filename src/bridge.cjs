'use strict';
// Long-running bridge service (run by scripts/lb as a systemd --user unit, or in the foreground for debugging).
// Serves every enabled workspace on 127.0.0.1. --tunnel selects Quick; --named selects fixed HTTPS
// with automatic reconnect: then ALL enabled workspaces are reachable from the internet with their own token and
// their locally granted permissions (write/shell/desktop). SIGTERM/SIGINT = stop, SIGUSR1 = emergency stop.
const fs = require('node:fs/promises');
const path = require('node:path');
const { start } = require('./server.cjs');
const { loadConfig, missingWorkspaceRoots } = require('./config.cjs');
const { Tunnel } = require('./tunnel.cjs');
const { Funnel } = require('./funnel.cjs');
const { AuditLog, defaultAuditPath } = require('./audit.cjs');
const { assertPublicReady } = require('./public.cjs');
const { commandPolicy } = require('./command-policy.cjs');
const { resolveWorkerBackend, effectiveConfigPath, description } = require('./worker-backend-optin.cjs');

const PUBLIC_ACK = 'I_UNDERSTAND_ALL_ENABLED_WORKSPACES_BECOME_PUBLIC';
function defaultStatusPath() { return path.join(path.dirname(defaultAuditPath()), 'bridge-status.json'); }

// A systemd restart must not renew the owner's public exposure window.
function publicLifetime({ named = false, publicHours = 12, publicMs = null, publicUntil, now = Date.now() } = {}) {
  if (publicMs !== null) {
    if (!Number.isFinite(publicMs) || publicMs <= 0 || publicMs > 72 * 3600000) throw new Error('PUBLIC_HOURS_INVALID');
    return publicMs; // Bounded, in-process test override; never read from the environment.
  }
  if (!Number.isInteger(publicHours) || publicHours < (named ? 0 : 1) || publicHours > 72)
    throw new Error('PUBLIC_HOURS_INVALID: Quick 1-72 hours; Named 0 (until stopped) or 1-72');
  if (publicUntil !== undefined) {
    const deadline = Date.parse(publicUntil);
    if (publicHours === 0 || !Number.isFinite(deadline) || new Date(deadline).toISOString() !== publicUntil)
      throw new Error('PUBLIC_DEADLINE_INVALID');
    const remaining = deadline - now;
    if (remaining <= 0) throw new Error('PUBLIC_DEADLINE_EXPIRED: explicit local start required');
    if (remaining > publicHours * 3600000) throw new Error('PUBLIC_DEADLINE_INVALID');
    return remaining;
  }
  return publicHours * 3600000;
}

async function writeStatus(file, status) {
  const temp = file + '.tmp-' + process.pid;
  await fs.writeFile(temp, JSON.stringify(status, null, 2) + '\n', { mode: 0o600 });
  await fs.chmod(temp, 0o600);
  await fs.rename(temp, file);
}

async function runBridge({ configPath = process.env.LOCALBRIDGE_CONFIG_PATH, auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath(),
  port = Number(process.env.LOCALBRIDGE_PORT ?? 6793), tunnel: wantTunnel = false, statusPath = process.env.LOCALBRIDGE_STATUS_PATH || defaultStatusPath(),
  tunnelOptions = {}, ack = process.env.LOCALBRIDGE_PUBLIC_ACK, publicHours = Number(process.env.LOCALBRIDGE_PUBLIC_HOURS ?? 12),
  publicMs = null, publicUntil = process.env.LOCALBRIDGE_PUBLIC_UNTIL, onExpire = () => {},
  commandBackend = null } = {}) {
  // An attached Worker is pinned to one private prototype workspace and a bounded
  // deadline. Public exposure is a different, separately authorized window; never
  // combine the two. With no backend the effective config is the original one.
  if (commandBackend && wantTunnel) throw new Error('WORKER_BACKEND_PUBLIC_REFUSED');
  const effectiveConfig = effectiveConfigPath(configPath, commandBackend);
  const workspaces = await loadConfig(effectiveConfig);
  const mode = tunnelOptions.mode || process.env.LOCALBRIDGE_TUNNEL_MODE || 'quick';
  if (!['quick', 'named', 'funnel'].includes(mode)) throw new Error('INVALID_TUNNEL_MODE');
  const named = mode === 'named';
  const lifetime = wantTunnel ? publicLifetime({ named, publicHours, publicMs, publicUntil }) : 0;
  const selectedTunnelOptions = { ...(named ? {
    baseUrl: process.env.LOCALBRIDGE_PUBLIC_BASE,
    configPath: process.env.LOCALBRIDGE_NAMED_CONFIG,
    tunnelName: process.env.LOCALBRIDGE_TUNNEL_NAME
  } : {}), ...tunnelOptions, mode };
  if (workspaces.some(w => w.publicReadOnly)) throw new Error('BRIDGE_CONFIG_INVALID: short-lived public test configs belong to scripts/public-session.sh');
  const enabled = workspaces.filter(w => w.enabled);
  const unreachable = (await missingWorkspaceRoots(effectiveConfig).catch(() => [])).filter(m => m.enabled);
  if (!enabled.length) throw new Error('BRIDGE_CONFIG_INVALID: no enabled, reachable workspace' +
    (unreachable.length ? '; UNREACHABLE-ROOT: ' + unreachable.map(m => m.name + ' (' + m.id + ')').join(', ') +
      '; restore the path or scripts/lb remove ID' : '; enable a workspace locally'));
  if (wantTunnel) {
    if (ack !== PUBLIC_ACK) throw new Error('PUBLIC_ACK_REQUIRED: explicit local opt-in needed to expose all enabled workspaces');
    // A public opening must be complete: never expose a config whose enabled
    // share is currently isolated because its root is unreachable.
    if (unreachable.length) throw new Error('PUBLIC_WORKSPACE_ROOT_MISSING: ' + unreachable.map(m => m.name + ' (' + m.id + ')').join(', '));
    for (const w of enabled) await assertPublicReady({ workspaceRoot: w.root });
  }
  const audit = new AuditLog(auditPath);
  await audit.checkLocation(workspaces.map(w => w.root));
  const statusFile = path.resolve(statusPath);
  for (const w of workspaces) { const rel = path.relative(w.root, statusFile); if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw new Error('STATUS_PATH_DENIED: status file must be outside shared workspaces'); }
  await fs.mkdir(path.dirname(statusFile), { recursive: true, mode: 0o700 });
  // Provider configuration must pass before opening the MCP listener.
  if (wantTunnel && named) require('./tunnel.cjs').namedOptions(selectedTunnelOptions);
  let tunnel = null, stop;
  if (wantTunnel && mode === 'funnel') {
    tunnel = new Funnel((event, meta = {}) => audit.record({ event, ...meta }).catch(() => {}),
      { ...selectedTunnelOptions, executable: selectedTunnelOptions.executable || process.env.LB_TAILSCALE,
        socketPath: selectedTunnelOptions.socketPath || process.env.LB_TAILSCALE_SOCKET,
        workspaceRoots: workspaces.map(w => w.root), onUnsafe: code => { status.tunnelFailure = code; void stop?.('tunnel-error'); },
        onChange: s => { status.tunnel = s; void flush(); } });
    await tunnel.prepare(); // Read-only; does not create a lease or a public rule.
    if (publicUntil && Date.parse(publicUntil) <= Date.now()) throw new Error('PUBLIC_DEADLINE_EXPIRED');
  }
  let deadline = null;
  const instance = await start({ configPath: effectiveConfig, auditPath, port, publicIngress: wantTunnel,
    getServiceDeadline: () => deadline ? Date.parse(deadline) : null, ...(commandBackend ? { commandBackend } : {}) });
  const status = { state: 'running', version: require('../package.json').version, pid: process.pid, startedAt: new Date().toISOString(), port: instance.port, public: wantTunnel,
    workspaces: { enabled: enabled.length, write: enabled.filter(w => w.write).length,
      commands: enabled.filter(w => commandPolicy(w).enabled).length, shell: enabled.filter(w => commandPolicy(w).host).length,
      desktop: enabled.filter(w => w.desktop).length },
    tunnel: { state: wantTunnel ? 'starting' : 'off', mode: wantTunnel ? mode : null },
    ...(commandBackend ? { commandBackend: { ...description(commandBackend), state: 'active' } } : {}) };
  status.publicPolicy = !wantTunnel ? 'local' : lifetime === 0 ? 'until-stopped' : 'deadline';
  deadline = wantTunnel && lifetime > 0 ? publicUntil || new Date(Date.now() + lifetime).toISOString() : null;
  if (deadline) status.publicUntil = deadline;
  let flushing = Promise.resolve();
  const flush = () => (flushing = flushing.then(() => writeStatus(statusPath, status)).catch(() => {}));
  if (wantTunnel) {
    tunnel ||= new Tunnel((event, meta = {}) => audit.record({ event, ...meta }).catch(() => {}),
      { ...selectedTunnelOptions, onChange: s => { status.tunnel = s; void flush(); } });
  }
  await flush();
  let stopping = null, handingOff = null, expiry = null;
  stop = (reason = 'stop') => stopping ||= (async () => {
    clearTimeout(expiry);
    await audit.record({ event: reason === 'panic' ? 'bridge.panic' : reason === 'expired' ? 'bridge.expired' : 'bridge.stopping' }).catch(() => {});
    // Start revocation, but stop commands/backend immediately rather than waiting for private-daemon queries.
    const closingTunnel = tunnel?.stop();
    const results = await Promise.allSettled([reason === 'panic' && commandBackend ? instance.panic() : instance.stop(), Promise.resolve(closingTunnel)]);
    status.state = reason === 'panic' ? 'panic-stopped' : reason === 'expired' ? 'expired-stopped' : 'stopped';
    status.stoppedAt = new Date().toISOString();
    status.stopReason = reason;
    status.tunnel = mode === 'funnel' && tunnel ? tunnel.status() : { state: 'off' };
    if (mode === 'funnel' && results[1].status === 'rejected')
      status.tunnel = { mode: 'funnel', state: 'cleanup-warning', cleanup: { state: 'warning', code: 'FUNNEL_CLEANUP_UNVERIFIED' } };
    if (results[0].status === 'rejected') status.state = 'stop-failed';
    if (commandBackend) {
      status.commandBackend.state = results[0].status === 'fulfilled' ? 'closed' : 'stop-unverified';
      status.commandBackend.shutdownVerified = results[0].status === 'fulfilled' && results[0].value?.verified === true;
    }
    await flush();
  })();
  if (wantTunnel) tunnel.start(instance.port).catch(() => {});
  // A bounded exposure stops the entire service at its original deadline; named 0 has no expiry.
  if (deadline) { expiry = setTimeout(() => { void stop('expired').then(onExpire); }, Math.max(0, Date.parse(deadline) - Date.now())); }
  if (!commandBackend) return { instance, tunnel, status, stop, statusPath };
  // Timer/revocation completion must reach the same saved status as an explicit
  // stop. A detach receipt only describes this service, never a replacement.
  const completion = instance.completion.then(async result => {
    if (stopping) await stopping;
    else if (handingOff) await handingOff;
    else {
      status.state = result.reason === 'expired' ? 'expired-stopped' : 'stopped';
      status.stopReason = result.reason;
      status.stoppedAt = new Date().toISOString();
      status.commandBackend.state = 'closed';
      status.commandBackend.shutdownVerified = result.verified === true;
      await flush();
    }
    return result;
  }, async error => {
    if (stopping) await stopping;
    else if (handingOff) { try { await handingOff; } catch { /* Keep the original unverified outcome. */ } }
    else {
      status.state = 'stop-failed';
      status.stoppedAt = new Date().toISOString();
      status.commandBackend.state = 'stop-unverified';
      status.commandBackend.shutdownVerified = false;
      await flush();
    }
    throw error;
  });
  completion.catch(() => {});
  const maintenanceHandoff = () => {
    if (stopping) return Promise.reject(new Error('WORKER_HANDOFF_OVERRIDDEN'));
    return handingOff ||= (async () => {
      try {
        const result = await instance.maintenanceHandoff();
        if (stopping) { await stopping; throw new Error('WORKER_HANDOFF_OVERRIDDEN'); }
        status.state = 'maintenance-detached';
        status.commandBackend.state = 'detached';
        status.commandBackend.handoffSemantics = result.handoffSemantics;
        status.commandBackend.ownerChildReplacementConfirmed = false;
        await flush();
        return result;
      } catch (error) {
        if (!stopping) await stop('handoff-failed');
        throw error;
      }
    })();
  };
  return { instance, tunnel, status, stop, statusPath, completion, maintenanceHandoff };
}

if (require.main === module) {
  // Node fetch does not use HTTP(S)_PROXY unless proxy support is enabled.
  // Do this only in the executable, before requests, not when imported by tests.
  if (process.env.NODE_USE_ENV_PROXY !== '0' && (process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.HTTP_PROXY)) {
    const configureProxy = require('node:http').setGlobalProxyFromEnv;
    if (typeof configureProxy === 'function') configureProxy();
    else if (process.env.NODE_USE_ENV_PROXY !== '1') console.error('NOTE: this Node version needs NODE_USE_ENV_PROXY=1 at startup to use the existing proxy for public health checks.');
  }
  const wantNamed = process.argv.includes('--named'), wantFunnel = process.argv.includes('--funnel');
  const conflict = wantFunnel && (wantNamed || process.argv.includes('--tunnel'));
  const wantTunnel = process.argv.includes('--tunnel') || wantNamed || wantFunnel;
  let exitCode = () => 0;
  // Explicit opt-in only. With no LOCALBRIDGE_WORKER_BACKEND this resolves to null
  // without loading the experimental wrapper, and the original ordinary-Jobs
  // start path is used unchanged. A refusal is reported as EX_CONFIG (78).
  resolveWorkerBackend().then(commandBackend => {
    if (commandBackend && wantTunnel) throw new Error('WORKER_BACKEND_PUBLIC_REFUSED');
    return runBridge({ tunnel: wantTunnel, ...(wantNamed || wantFunnel ? { tunnelOptions: { mode: conflict ? 'invalid' : wantFunnel ? 'funnel' : 'named' } } : {}),
      ...(commandBackend ? { commandBackend } : {}),
      onExpire: () => { console.log('Public time limit reached; backend stopped; inspect status for cleanup.'); process.exit(exitCode()); } });
  }).then(bridge => {
    exitCode = () => bridge.status.state === 'stop-failed' || bridge.status.tunnel.cleanup?.state === 'warning' ? 78 : 0;
    console.log('LocalBridge Linux bridge listening on 127.0.0.1:' + bridge.instance.port +
      (wantTunnel ? ' with ' + bridge.status.tunnel.mode + ' Tunnel until ' + (bridge.status.publicUntil || 'manually stopped') : ' (local only)') + '; tokens not printed');
    const exit = reason => bridge.stop(reason).finally(() => process.exit(exitCode()));
    process.once('SIGTERM', () => exit('stop'));
    process.once('SIGINT', () => exit('stop'));
    process.once('SIGUSR1', () => { console.log('EMERGENCY STOP requested'); exit('panic'); });
    bridge.completion?.then(() => process.exit(exitCode()), () => process.exit(78));
  }).catch(e => { console.error('Bridge refused: ' + e.message); process.exitCode = 78; });  // 78 = EX_CONFIG: systemd must not restart (RestartPreventExitStatus)
}
module.exports = { runBridge, PUBLIC_ACK, defaultStatusPath, publicLifetime };
