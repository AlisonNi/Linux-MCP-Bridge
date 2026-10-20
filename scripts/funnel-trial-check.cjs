'use strict';
// Read-only Stage6 review. Never starts/stops a daemon, acquires a lease or publishes a route.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { Funnel, funnelOptions } = require('../src/funnel.cjs');
const { loadConfig } = require('../src/config.cjs');
const { healthUrl } = require('./funnel-health-check.cjs');
const SOURCE_FILES = ['scripts/funnel-trial.cjs', 'scripts/funnel-health-check.cjs', 'scripts/funnel-trial-check.cjs'];
const fail = code => { throw new Error(code); };

async function snapshotTrialSources(root = path.resolve(__dirname, '..')) {
  const files = {};
  for (const file of SOURCE_FILES) files[file] = crypto.createHash('sha256').update(await fs.readFile(path.join(root, file))).digest('hex');
  return { serviceSourceId: require('../src/build-info.cjs').buildInfo.sourceId, files };
}
async function privateFile(file, maxSize = Infinity) {
  const st = await fs.lstat(file);
  if (!st.isFile() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o077) ||
      st.size > maxSize || await fs.realpath(file) !== file) fail('TRIAL_PRIVATE_STATE_INVALID');
}
async function readProcess(pid) {
  const base = '/proc/' + pid;
  const uid = (await fs.stat(base)).uid;
  const bootId = (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();
  const stat = await fs.readFile(base + '/stat', 'utf8');
  const startTicks = stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
  const executable = await fs.readlink(base + '/exe');
  const argv = (await fs.readFile(base + '/cmdline', 'utf8')).split('\0');
  if (argv.at(-1) === '') argv.pop();
  return { pid, uid, bootId, startTicks, executable, argv };
}
function matchesDaemon(owner, current, { daemon, dir, socketPath }) {
  const expected = [daemon, '--tun=userspace-networking', '--statedir=' + dir,
    '--state=' + path.join(dir, 'tailscaled.state'), '--socket=' + socketPath,
    '--port=0', '--no-logs-no-support', '--syspolicy-file='];
  return !!owner && Number.isInteger(owner.pid) && owner.pid > 0 && owner.pid === current?.pid &&
    current.uid === process.getuid() && /^[a-f0-9-]{36}$/.test(owner.bootId || '') &&
    owner.bootId === current.bootId && /^\d+$/.test(owner.startTicks || '') &&
    owner.startTicks === current.startTicks && owner.executable === daemon && current.executable === daemon &&
    Array.isArray(current.argv) && JSON.stringify(current.argv) === JSON.stringify(expected);
}
function safePreferences(prefs) {
  return !!prefs && !Array.isArray(prefs) && prefs.CorpDNS === false && prefs.RouteAll === false && prefs.RunSSH === false &&
    prefs.ExitNodeID === '' && prefs.ExitNodeIP === '' &&
    (prefs.AdvertiseRoutes === null || Array.isArray(prefs.AdvertiseRoutes) && prefs.AdvertiseRoutes.length === 0);
}
function funnelCapability(self) {
  const names = ['funnel', 'https://tailscale.com/cap/funnel'];
  return names.some(name => Array.isArray(self?.Capabilities) && self.Capabilities.includes(name) ||
    self?.CapMap && Object.hasOwn(self.CapMap, name) && Array.isArray(self.CapMap[name]));
}
async function checkTrial({ executable = process.env.LB_TAILSCALE, socketPath = process.env.LB_TAILSCALE_SOCKET,
  expectedOrigin, workspaceConfig = process.env.LOCALBRIDGE_CONFIG_PATH, run, inspectProcess = readProcess } = {}) {
  const report = { changesApplied: false, readyForTrialReview: false, authorizationGranted: false, checks: [] };
  const check = (name, passed, code) => { report.checks.push({ name, passed: !!passed }); if (!passed) fail(code); };
  try {
    healthUrl(expectedOrigin);
    report.provenance = await snapshotTrialSources();
    const workspaces = await loadConfig(workspaceConfig);
    const options = await funnelOptions({ executable, socketPath, workspaceRoots: workspaces.map(w => w.root) });
    const dir = path.dirname(options.socketPath), ownerPath = path.join(dir, 'daemon-owner.json');
    await privateFile(ownerPath, 4096);
    await privateFile(path.join(dir, 'tailscaled.state'));
    const daemon = path.join(path.dirname(options.executable), 'tailscaled'), daemonStat = await fs.lstat(daemon);
    check('trusted-daemon-binary', daemonStat.isFile() && !daemonStat.isSymbolicLink() &&
      daemonStat.uid === process.getuid() && !(daemonStat.mode & 0o077) && (daemonStat.mode & 0o100) &&
      await fs.realpath(daemon) === daemon, 'TRIAL_DAEMON_BINARY_UNVERIFIED');
    const owner = JSON.parse(await fs.readFile(ownerPath, 'utf8'));
    check('owner-record', Number.isInteger(owner?.pid) && owner.pid > 0, 'TRIAL_DAEMON_OWNER_UNVERIFIED');
    const expected = { daemon, dir, socketPath: options.socketPath };
    const verify = async () => {
      try { return matchesDaemon(owner, await inspectProcess(owner.pid), expected); } catch { return false; }
    };
    check('daemon-identity', await verify(), 'TRIAL_DAEMON_OWNER_UNVERIFIED');
    try {
      await fs.lstat(path.join(dir, 'localbridge-funnel.lock'));
      fail('TRIAL_EXISTING_LEASE_REVIEW_REQUIRED');
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const funnel = new Funnel(() => {}, { ...options, run, workspaceRoots: workspaces.map(w => w.root) });
    await funnel.prepare();
    check('expected-node-origin', funnel.baseUrl === expectedOrigin, 'TRIAL_NODE_IDENTITY_CHANGED');
    const prefs = await funnel.query(['debug', 'prefs']);
    check('network-preferences', safePreferences(prefs), 'TRIAL_NETWORK_PREFERENCES_UNVERIFIED');
    const status = await funnel.query(['status', '--json']);
    check('daemon-still-online', status?.BackendState === 'Running' && status.Self?.Online === true &&
      'https://' + String(status.Self.DNSName || '').replace(/\.$/, '').toLowerCase() === expectedOrigin,
    'TRIAL_NODE_IDENTITY_CHANGED');
    check('funnel-capability', funnelCapability(status?.Self),
      'TRIAL_FUNNEL_CAPABILITY_UNVERIFIED');
    check('daemon-identity-rechecked', await verify(), 'TRIAL_DAEMON_IDENTITY_CHANGED');
    report.readyForTrialReview = true;
    report.code = 'TRIAL_READY_FOR_REVIEW';
  } catch (error) {
    report.code = /^(TRIAL|FUNNEL)_[A-Z_]+$/.test(error.message || '') ? error.message : 'TRIAL_PREFLIGHT_UNAVAILABLE';
  }
  return report;
}
if (require.main === module) {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log('LB_TAILSCALE=<absolute CLI> LB_TAILSCALE_SOCKET=<private socket> node scripts/funnel-trial-check.cjs --origin https://<node>.<tailnet>.ts.net');
    console.log('Read-only review of an existing lab daemon and source hashes; never starts a trial or grants public authorization.');
  } else (async () => {
    if (process.argv.length !== 4 || process.argv[2] !== '--origin') fail('TRIAL_OPTIONS_INVALID');
    return checkTrial({ expectedOrigin: process.argv[3] });
  })().then(report => {
    console.log(JSON.stringify(report, null, 2)); process.exitCode = report.readyForTrialReview ? 0 : 1;
  }).catch(() => { console.error('TRIAL_PREFLIGHT_REFUSED: use --help; no changes applied.'); process.exitCode = 2; });
}
module.exports = { checkTrial, matchesDaemon, readProcess, snapshotTrialSources, safePreferences, funnelCapability };
