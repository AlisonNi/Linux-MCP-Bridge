'use strict';
// Long-running bridge service (run by scripts/lb as a systemd --user unit, or in the foreground for debugging).
// Serves every enabled workspace of the regular config on 127.0.0.1. With --tunnel it also runs a Quick Tunnel
// with automatic reconnect: then ALL enabled workspaces are reachable from the internet with their own token and
// their locally granted permissions (write/shell/desktop). SIGTERM/SIGINT = stop, SIGUSR1 = emergency stop.
const fs = require('node:fs/promises');
const path = require('node:path');
const { start } = require('./server.cjs');
const { loadConfig } = require('./config.cjs');
const { Tunnel } = require('./tunnel.cjs');
const { AuditLog, defaultAuditPath } = require('./audit.cjs');
const { assertPublicReady } = require('./public.cjs');

const PUBLIC_ACK = 'I_UNDERSTAND_ALL_ENABLED_WORKSPACES_BECOME_PUBLIC';
function defaultStatusPath() { return path.join(path.dirname(defaultAuditPath()), 'bridge-status.json'); }

async function writeStatus(file, status) {
  const temp = file + '.tmp-' + process.pid;
  await fs.writeFile(temp, JSON.stringify(status, null, 2) + '\n', { mode: 0o600 });
  await fs.chmod(temp, 0o600);
  await fs.rename(temp, file);
}

async function runBridge({ configPath = process.env.LOCALBRIDGE_CONFIG_PATH, auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath(),
  port = Number(process.env.LOCALBRIDGE_PORT ?? 6793), tunnel: wantTunnel = false, statusPath = process.env.LOCALBRIDGE_STATUS_PATH || defaultStatusPath(),
  tunnelOptions = {}, ack = process.env.LOCALBRIDGE_PUBLIC_ACK, publicHours = Number(process.env.LOCALBRIDGE_PUBLIC_HOURS ?? 12),
  publicMs = null, onExpire = () => {} } = {}) {
  const workspaces = await loadConfig(configPath);
  if (workspaces.some(w => w.publicReadOnly)) throw new Error('BRIDGE_CONFIG_INVALID: short-lived public test configs belong to scripts/public-session.sh');
  const enabled = workspaces.filter(w => w.enabled);
  if (!enabled.length) throw new Error('BRIDGE_CONFIG_INVALID: no enabled workspace');
  if (wantTunnel) {
    if (ack !== PUBLIC_ACK) throw new Error('PUBLIC_ACK_REQUIRED: explicit local opt-in needed to expose all enabled workspaces');
    if (publicMs === null && (!Number.isInteger(publicHours) || publicHours < 1 || publicHours > 72)) throw new Error('PUBLIC_HOURS_INVALID: 1-72 hours');
    for (const w of enabled) await assertPublicReady({ workspaceRoot: w.root });
  }
  const audit = new AuditLog(auditPath);
  await audit.checkLocation(workspaces.map(w => w.root));
  const statusFile = path.resolve(statusPath);
  for (const w of workspaces) { const rel = path.relative(w.root, statusFile); if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw new Error('STATUS_PATH_DENIED: status file must be outside shared workspaces'); }
  await fs.mkdir(path.dirname(statusFile), { recursive: true, mode: 0o700 });
  const instance = await start({ configPath, auditPath, port });
  const status = { state: 'running', version: require('../package.json').version, pid: process.pid, startedAt: new Date().toISOString(), port: instance.port, public: wantTunnel,
    workspaces: { enabled: enabled.length, write: enabled.filter(w => w.write).length, shell: enabled.filter(w => w.shell).length, desktop: enabled.filter(w => w.desktop).length },
    tunnel: { state: wantTunnel ? 'starting' : 'off' } };
  const lifetime = wantTunnel ? (publicMs ?? publicHours * 3600000) : 0;
  if (wantTunnel) status.publicUntil = new Date(Date.now() + lifetime).toISOString();
  let flushing = Promise.resolve();
  const flush = () => (flushing = flushing.then(() => writeStatus(statusPath, status)).catch(() => {}));
  let tunnel = null;
  if (wantTunnel) {
    tunnel = new Tunnel((event, meta = {}) => audit.record({ event, ...meta }).catch(() => {}),
      { ...tunnelOptions, onChange: s => { status.tunnel = s; void flush(); } });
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
  // Public exposure is time-limited: when the deadline passes the whole service stops (the tunnel dies with it).
  if (wantTunnel) { expiry = setTimeout(() => { void stop('expired').then(onExpire); }, lifetime); }
  return { instance, tunnel, status, stop, statusPath };
}

if (require.main === module) {
  const wantTunnel = process.argv.includes('--tunnel');
  runBridge({ tunnel: wantTunnel, onExpire: () => { console.log('Public time limit reached; service stopped'); process.exit(0); } }).then(bridge => {
    console.log('LocalBridge Linux bridge listening on 127.0.0.1:' + bridge.instance.port + (wantTunnel ? ' with Quick Tunnel (auto-reconnect) until ' + bridge.status.publicUntil : ' (local only)') + '; tokens not printed');
    const exit = reason => bridge.stop(reason).finally(() => process.exit(0));
    process.once('SIGTERM', () => exit('stop'));
    process.once('SIGINT', () => exit('stop'));
    process.once('SIGUSR1', () => { console.log('EMERGENCY STOP requested'); exit('panic'); });
  }).catch(e => { console.error('Bridge refused: ' + e.message); process.exitCode = 78; });  // 78 = EX_CONFIG: systemd must not restart (RestartPreventExitStatus)
}
module.exports = { runBridge, PUBLIC_ACK, defaultStatusPath };
