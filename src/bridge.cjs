'use strict';
// Long-running bridge service (run by scripts/lb as a systemd --user unit, or in the foreground for debugging).
// Serves every enabled workspace on 127.0.0.1. --tunnel selects Quick; --named selects fixed HTTPS
// with automatic reconnect: then ALL enabled workspaces are reachable from the internet with their own token and
// their locally granted permissions (write/shell/desktop). SIGTERM/SIGINT = stop, SIGUSR1 = emergency stop.
const fs = require('node:fs/promises');
const path = require('node:path');
const { start } = require('./server.cjs');
const { loadConfig } = require('./config.cjs');
const { Tunnel } = require('./tunnel.cjs');
const { AuditLog, defaultAuditPath } = require('./audit.cjs');
const { assertPublicReady } = require('./public.cjs');
const { commandPolicy } = require('./command-policy.cjs');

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
  publicMs = null, publicUntil = process.env.LOCALBRIDGE_PUBLIC_UNTIL, onExpire = () => {} } = {}) {
  const workspaces = await loadConfig(configPath);
  const mode = tunnelOptions.mode || process.env.LOCALBRIDGE_TUNNEL_MODE || 'quick';
  if (!['quick', 'named'].includes(mode)) throw new Error('INVALID_TUNNEL_MODE');
  const named = mode === 'named';
  const lifetime = wantTunnel ? publicLifetime({ named, publicHours, publicMs, publicUntil }) : 0;
  const selectedTunnelOptions = { ...(named ? {
    baseUrl: process.env.LOCALBRIDGE_PUBLIC_BASE,
    configPath: process.env.LOCALBRIDGE_NAMED_CONFIG,
    tunnelName: process.env.LOCALBRIDGE_TUNNEL_NAME
  } : {}), ...tunnelOptions, mode };
  if (workspaces.some(w => w.publicReadOnly)) throw new Error('BRIDGE_CONFIG_INVALID: short-lived public test configs belong to scripts/public-session.sh');
  const enabled = workspaces.filter(w => w.enabled);
  if (!enabled.length) throw new Error('BRIDGE_CONFIG_INVALID: no enabled workspace');
  if (wantTunnel) {
    if (ack !== PUBLIC_ACK) throw new Error('PUBLIC_ACK_REQUIRED: explicit local opt-in needed to expose all enabled workspaces');
    for (const w of enabled) await assertPublicReady({ workspaceRoot: w.root });
  }
  const audit = new AuditLog(auditPath);
  await audit.checkLocation(workspaces.map(w => w.root));
  const statusFile = path.resolve(statusPath);
  for (const w of workspaces) { const rel = path.relative(w.root, statusFile); if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw new Error('STATUS_PATH_DENIED: status file must be outside shared workspaces'); }
  await fs.mkdir(path.dirname(statusFile), { recursive: true, mode: 0o700 });
  // Validate Named configuration before opening the MCP listener.
  if (wantTunnel && named) require('./tunnel.cjs').namedOptions(selectedTunnelOptions);
  const instance = await start({ configPath, auditPath, port });
  const status = { state: 'running', version: require('../package.json').version, pid: process.pid, startedAt: new Date().toISOString(), port: instance.port, public: wantTunnel,
    workspaces: { enabled: enabled.length, write: enabled.filter(w => w.write).length,
      commands: enabled.filter(w => commandPolicy(w).enabled).length, shell: enabled.filter(w => commandPolicy(w).host).length,
      desktop: enabled.filter(w => w.desktop).length },
    tunnel: { state: wantTunnel ? 'starting' : 'off', mode: wantTunnel ? mode : null } };
  status.publicPolicy = !wantTunnel ? 'local' : lifetime === 0 ? 'until-stopped' : 'deadline';
  const deadline = wantTunnel && lifetime > 0 ? publicUntil || new Date(Date.now() + lifetime).toISOString() : null;
  if (deadline) status.publicUntil = deadline;
  let flushing = Promise.resolve();
  const flush = () => (flushing = flushing.then(() => writeStatus(statusPath, status)).catch(() => {}));
  let tunnel = null;
  if (wantTunnel) {
    tunnel = new Tunnel((event, meta = {}) => audit.record({ event, ...meta }).catch(() => {}),
      { ...selectedTunnelOptions, onChange: s => { status.tunnel = s; void flush(); } });
    tunnel.start(instance.port).catch(() => {});
  }
  await flush();
  let stopping = null, expiry = null;
  const stop = (reason = 'stop') => stopping ||= (async () => {
    clearTimeout(expiry);
    await audit.record({ event: reason === 'panic' ? 'bridge.panic' : reason === 'expired' ? 'bridge.expired' : 'bridge.stopping' }).catch(() => {});
    tunnel?.stop();
    await instance.stop();
    status.state = reason === 'panic' ? 'panic-stopped' : reason === 'expired' ? 'expired-stopped' : 'stopped';
    status.stoppedAt = new Date().toISOString();
    status.tunnel = { state: 'off' };
    await flush();
  })();
  // A bounded exposure stops the entire service at its original deadline; named 0 has no expiry.
  if (deadline) { expiry = setTimeout(() => { void stop('expired').then(onExpire); }, Math.max(0, Date.parse(deadline) - Date.now())); }
  return { instance, tunnel, status, stop, statusPath };
}

if (require.main === module) {
  // Node fetch does not use HTTP(S)_PROXY unless proxy support is enabled.
  // Do this only in the executable, before requests, not when imported by tests.
  if (process.env.NODE_USE_ENV_PROXY !== '0' && (process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.HTTP_PROXY)) {
    const configureProxy = require('node:http').setGlobalProxyFromEnv;
    if (typeof configureProxy === 'function') configureProxy();
    else if (process.env.NODE_USE_ENV_PROXY !== '1') console.error('NOTE: this Node version needs NODE_USE_ENV_PROXY=1 at startup to use the existing proxy for public health checks.');
  }
  const wantNamed = process.argv.includes('--named');
  const wantTunnel = process.argv.includes('--tunnel') || wantNamed;
  runBridge({ tunnel: wantTunnel, ...(wantNamed ? { tunnelOptions: { mode: 'named' } } : {}),
    onExpire: () => { console.log('Public time limit reached; service stopped'); process.exit(0); } }).then(bridge => {
    console.log('LocalBridge Linux bridge listening on 127.0.0.1:' + bridge.instance.port +
      (wantTunnel ? ' with ' + bridge.status.tunnel.mode + ' Tunnel until ' + (bridge.status.publicUntil || 'manually stopped') : ' (local only)') + '; tokens not printed');
    const exit = reason => bridge.stop(reason).finally(() => process.exit(0));
    process.once('SIGTERM', () => exit('stop'));
    process.once('SIGINT', () => exit('stop'));
    process.once('SIGUSR1', () => { console.log('EMERGENCY STOP requested'); exit('panic'); });
  }).catch(e => { console.error('Bridge refused: ' + e.message); process.exitCode = 78; });  // 78 = EX_CONFIG: systemd must not restart (RestartPreventExitStatus)
}
module.exports = { runBridge, PUBLIC_ACK, defaultStatusPath, publicLifetime };
