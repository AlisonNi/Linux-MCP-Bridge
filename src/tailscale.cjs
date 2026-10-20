'use strict';
// Read-only preparation, not a Funnel launcher. No raw CLI output or tailnet identities leave this helper.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function summarizeFunnelConfig(config) {
  let present = false, configurationPresent = false, foregroundCount = 0, valid = true;
  function inspect(value, depth = 0) {
    if (value === null && depth === 0) return;
    if (!object(value) || depth > 1) { valid = false; return; }
    for (const [key, entries] of Object.entries(value)) {
      if (!['TCP', 'Web', 'AllowFunnel', 'Foreground'].includes(key)) { valid = false; continue; }
      if (!object(entries)) { valid = false; continue; }
      if (Object.keys(entries).length) configurationPresent = true;
      if (key === 'AllowFunnel') for (const enabled of Object.values(entries)) {
        if (enabled === true) present = true;
        else if (enabled !== false) valid = false;
      }
      if (key === 'Foreground') for (const child of Object.values(entries)) { foregroundCount++; inspect(child, depth + 1); }
    }
  }
  inspect(config);
  return { funnelState: valid ? (present ? 'present' : 'none') : 'unknown', configurationPresent, foregroundCount };
}
async function assertPrivateSocket(socketPath) {
  if (!path.isAbsolute(socketPath) || /[\x00-\x1f\x7f]/.test(socketPath)) throw new Error();
  const dir = path.dirname(socketPath), parent = await fs.lstat(dir), socket = await fs.lstat(socketPath);
  if (!parent.isDirectory() || parent.isSymbolicLink() || (parent.mode & 0o077) ||
      !socket.isSocket() || socket.isSymbolicLink() || (socket.mode & 0o077) ||
      parent.uid !== process.getuid() || socket.uid !== process.getuid() ||
      await fs.realpath(socketPath) !== path.resolve(socketPath)) throw new Error();
}
async function inspectTailscale({ executable = process.env.LB_TAILSCALE || 'tailscale',
  socketPath = process.env.LB_TAILSCALE_SOCKET, run = execute } = {}) {
  const report = { installed: false, changesApplied: false, readyForProbeReview: false,
    networkCompatibilityVerified: false, funnelState: 'unknown' };
  const query = args => run(executable, args, { timeout: 5000, maxBuffer: 65536, encoding: 'utf8', windowsHide: true });
  let version;
  try { version = await query(['version', '--json']); }
  catch (e) { return { ...report, code: e.code === 'ENOENT' ? 'TAILSCALE_NOT_INSTALLED' : 'TAILSCALE_VERSION_UNAVAILABLE' }; }
  report.installed = true;
  try {
    const parsed = JSON.parse(version.stdout);
    const versionNumber = parsed.majorMinorPatch || parsed.short || parsed.shortVersion;
    if (!/^\d+\.\d+\.\d+$/.test(versionNumber || '')) throw new Error();
    report.version = versionNumber;
  } catch { return { ...report, code: 'TAILSCALE_VERSION_UNVERIFIED' }; }
  // Never inspect a shared/default daemon implicitly. Only an explicitly selected private lab socket.
  if (!socketPath) return { ...report, code: 'PRIVATE_SOCKET_REQUIRED' };
  try { await assertPrivateSocket(socketPath); }
  catch { return { ...report, code: 'PRIVATE_SOCKET_INVALID' }; }
  try {
    const prefix = ['--socket=' + socketPath];
    const status = JSON.parse((await query([...prefix, 'status', '--json'])).stdout);
    const states = ['NoState', 'NeedsLogin', 'NeedsMachineAuth', 'Stopped', 'Starting', 'Running', 'InUseOtherUser'];
    if (!object(status) || !states.includes(status.BackendState)) throw new Error();
    report.backendState = status.BackendState;
    const routes = summarizeFunnelConfig(JSON.parse((await query([...prefix, 'funnel', 'status', '--json'])).stdout));
    Object.assign(report, routes);
    report.readyForProbeReview = status.BackendState === 'Running' && routes.funnelState === 'none' && !routes.configurationPresent;
    return { ...report, code: report.readyForProbeReview ? 'READY_FOR_PROBE_REVIEW'
      : routes.funnelState === 'unknown' ? 'FUNNEL_STATE_UNKNOWN'
        : routes.configurationPresent ? 'EXISTING_SERVE_CONFIG'
          : status.BackendState === 'NeedsLogin' ? 'TAILSCALE_LOGIN_REQUIRED'
            : status.BackendState === 'NeedsMachineAuth' ? 'TAILSCALE_APPROVAL_REQUIRED' : 'TAILSCALE_NOT_RUNNING' };
  } catch { return { ...report, code: 'TAILSCALE_STATUS_UNAVAILABLE' }; }
}
module.exports = { inspectTailscale, summarizeFunnelConfig, assertPrivateSocket };
