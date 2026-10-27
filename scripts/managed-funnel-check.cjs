'use strict';
// Read-only plan preparation. This module never calls systemd-run or publishes a route.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { inspectBaseline, digest } = require('./managed-dependency-check.cjs');
const { checkTrial } = require('./funnel-trial-check.cjs');
const { trialDeadline, EXTERNAL_ACK } = require('./funnel-trial.cjs');
const { healthUrl } = require('./funnel-health-check.cjs');
const fail = code => { throw new Error(code); };
const windows = { 8: '--external-readonly', 15: '--external-readonly-15m', 30: '--external-readonly-30m' };
function validMinutes(minutes) {
  if (![8, 15, 30].includes(minutes)) fail('MANAGED_TRIAL_WINDOW_INVALID');
}
function buildManagedTrialPlan({ minutes = 15, until, executable, socketPath, now = Date.now(), id = crypto.randomUUID() } = {}) {
  validMinutes(minutes);
  if (!/^[a-f0-9-]{36}$/.test(id)) fail('MANAGED_TRIAL_OPTIONS_INVALID');
  for (const value of [executable, socketPath])
    if (typeof value !== 'string' || !path.isAbsolute(value) || /[\x00-\x1f\x7f]/.test(value)) fail('MANAGED_TRIAL_OPTIONS_INVALID');
  const deadline = trialDeadline(until, minutes * 60000, now);
  if (deadline - now <= 60000) fail('MANAGED_TRIAL_PREPARATION_EXPIRED');
  const runtimeMaxSec = Math.floor((deadline - now) / 1000);
  const unitName = 'lb-managed-funnel-' + id + '.service';
  const properties = { BindsTo: 'localbridge-tailscaled.service', After: 'localbridge-tailscaled.service',
    RuntimeMaxSec: String(runtimeMaxSec), TimeoutStopSec: '15', KillMode: 'control-group', Restart: 'no', UMask: '0077', Nice: '10' };
  const args = ['--user', '--wait', '--collect', '--pipe', '--unit=' + unitName,
    ...Object.entries(properties).map(([key, value]) => '--property=' + key + '=' + value),
    '--setenv=NODE_USE_ENV_PROXY=1', '--setenv=NODE_TLS_REJECT_UNAUTHORIZED=1',
    '--setenv=LB_TAILSCALE=' + executable, '--setenv=LB_TAILSCALE_SOCKET=' + socketPath,
    '--setenv=LOCALBRIDGE_FUNNEL_EXTERNAL_ACK=' + EXTERNAL_ACK,
    process.execPath, path.resolve(__dirname, 'funnel-trial.cjs'), windows[minutes], '--until', new Date(deadline).toISOString()];
  return { unitName, minutes, until: new Date(deadline).toISOString(), runtimeMaxSec, properties,
    command: 'systemd-run', args,
    note: 'Plan only. Obtain a new public-window approval, recheck immediately before launch, and avoid concurrent management. External mode does not certify client success; inspect its final lifecycle report, not just the process exit code.' };
}
async function checkManagedTrial({ settings = {}, minutes = 15, until, now = Date.now,
  capture = inspectBaseline, trialReview = checkTrial } = {}) {
  const report = { changesApplied: false, authorizationGranted: false, readyForManagedTrialReview: false, publicAccess: false };
  try {
    validMinutes(minutes);
    healthUrl(settings.expectedOrigin);
    if (until !== undefined) trialDeadline(until, minutes * 60000, now());
    const baseline = await capture(settings);
    const trial = await trialReview(settings);
    if (!trial.readyForTrialReview) fail('MANAGED_TRIAL_PREFLIGHT_UNVERIFIED');
    const current = await capture(settings);
    if (digest(baseline) !== digest(current)) fail('MANAGED_TRIAL_BASELINE_CHANGED');
    const plannerSha256 = crypto.createHash('sha256').update(await fs.readFile(__filename)).digest('hex');
    report.plan = buildManagedTrialPlan({ minutes, until, now: now(),
      executable: current.invariants.executable, socketPath: current.invariants.socketPath });
    report.reviewDigest = digest({ baseline: current, provenance: trial.provenance, plannerSha256 });
    report.candidate = current.candidate;
    report.provenance = { ...trial.provenance, plannerSha256 };
    report.readyForManagedTrialReview = true;
    report.code = 'MANAGED_TRIAL_READY_FOR_REVIEW';
  } catch (error) {
    report.code = /^(MANAGED_TRIAL|DEPENDENCY|TRIAL|FUNNEL)_[A-Z_]+$/.test(error.message || '')
      ? error.message : 'MANAGED_TRIAL_REVIEW_UNAVAILABLE';
  }
  return report;
}
if (require.main === module) {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log('Read-only managed synthetic Funnel plan: --check --origin ORIGIN [--minutes 8|15|30] [--until ISO].');
    console.log('Uses LB_TAILSCALE/LB_TAILSCALE_SOCKET; never starts a unit, publishes, changes linger or grants public authorization.');
  } else (async () => {
    const args = process.argv.slice(2), mode = args.shift(), values = {};
    if (mode !== '--check' || args.length % 2) fail('MANAGED_TRIAL_OPTIONS_INVALID');
    for (let i = 0; i < args.length; i += 2) {
      if (!['--origin', '--minutes', '--until'].includes(args[i]) || Object.hasOwn(values, args[i])) fail('MANAGED_TRIAL_OPTIONS_INVALID');
      values[args[i]] = args[i + 1];
    }
    if (!values['--origin'] || values['--minutes'] !== undefined && !/^(8|15|30)$/.test(values['--minutes'])) fail('MANAGED_TRIAL_OPTIONS_INVALID');
    const report = await checkManagedTrial({ settings: { expectedOrigin: values['--origin'], executable: process.env.LB_TAILSCALE,
      socketPath: process.env.LB_TAILSCALE_SOCKET, workspaceConfig: process.env.LOCALBRIDGE_CONFIG_PATH },
      minutes: values['--minutes'] === undefined ? 15 : Number(values['--minutes']), until: values['--until'] });
    console.log(JSON.stringify(report, null, 2)); if (!report.readyForManagedTrialReview) process.exitCode = 1;
  })().catch(() => { console.error('MANAGED_TRIAL_OPTIONS_REFUSED: use --help; no input values echoed or public changes applied.'); process.exitCode = 2; });
}
module.exports = { buildManagedTrialPlan, checkManagedTrial };
