'use strict';
// M-P2-NATIVE-STARTUP-ABSENT-TARGET-EVIDENCE-01. READ ONLY independent
// recomputation of the in-window frozen-identity-unverified real run evidence.
// The runner judges itself (report.verification / report.actionQuota / status);
// this verifier never trusts those claims. It rebuilds the zero-stop quota from
// report.commands, recomputes the decision window, and cross-checks the private
// production abort-result file. No file writes, no unit actions, no service,
// config or Git mutations. The only external command is a readonly show.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);

const EVIDENCE = 'native-startup-absent-target-evidence-check';
const RUNNER = 'native-startup-absent-target-real-check';
const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const RESULT = 'native-startup-abort-result.json';
const UNIT_RE = /^lb-sa-absent-[a-f0-9]{32}\.service$/;
const HEX32 = /^[a-f0-9]{32}$/;
const ALLOWED_REQUIRES = Object.freeze(['-.slice', 'basic.target', 'sysinit.target']);
const FORBIDDEN = /\b(pkill|kill)\b|daemon-reload|reset-failed|\blinger\b|set-property|\benable\b|\bdisable\b/;
const VERIFICATION_KEYS = Object.freeze(['preflightPassed', 'windowIsSafetyCap',
  'identityObservedBeforeExit', 'unitCollectedBeforeAbort', 'startupIdentityAbsent',
  'frozenAbsentOutcome', 'noAbortStop', 'evidenceFrozen', 'postClosureFrozen',
  'unitCollected', 'cgroupEmpty', 'actionQuotaOk', 'noEmergencyCleanup']);

function plan() {
  return Object.freeze({
    evidence: EVIDENCE, readOnly: true,
    usage: 'node scripts/native-startup-absent-target-evidence-check.cjs [--plan | --verify <absolute-run-directory>]',
    note: 'Default --plan reads no evidence. --verify is the only mode that reads a directory; there is no --run, --fix or write mode.',
    recomputedFrom: Object.freeze(['report.json', 'report.commands', 'report.stages',
      'report.realIdentity', 'report.firstObservation', 'report.identityAtAbort',
      'report.window', 'report.abortResult', 'report.cleanup', 'r/' + RESULT,
      'release.json', 'role.json']),
    checks: Object.freeze(['directory-valid', 'evidence-files-present', 'report-shape',
      'unit-name-isolated', 'real-identity-observed', 'identity-snapshots-consistent',
      'window-is-safety-cap', 'collect-observed-before-abort', 'startup-identity-absent',
      'frozen-result-file', 'decision-inside-window', 'zero-stop-quota-recomputed',
      'idempotent-post-closure', 'terminal-state-and-cgroup', 'cleanup-not-submitted',
      'admission-not-claimed', 'report-self-claim-consistent', 'live-unit-absent',
      'no-production-promotion', 'evidence-permissions']),
    assertions: Object.freeze({ selfClaimsDistrusted: true, admissionMustBeFalse: true,
      zeroStopQuotaRecomputedFromCommands: true, decisionInsideWindowRecomputed: true,
      crossCheckedWithPrivateEvidence: true, c1c4EvidenceClaimed: false,
      deploymentReady: false, productionUnitsChanged: false }),
    forbidden: ['--run', '--fix', 'file writes', 'systemctl stop/start/restart', 'systemd-run',
      'daemon-reload', 'config changes', 'Git operations'],
    c1c4EvidenceClaimed: false, deploymentReady: false, productionUnitsChanged: false
  });
}

async function readJson(file) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch { return null; }
}
async function permissions(file) {
  try { return (await fs.stat(file)).mode & 0o777; }
  catch { return null; }
}

// The only external command: an explicit readonly show for this run's unit.
async function defaultProbeUnit(unit, command) {
  const answer = await command(SYSTEMCTL, ['--user', 'show', unit, '-p', 'LoadState',
    '-p', 'ActiveState', '--no-pager'], { timeout: 5000, maxBuffer: 4096, encoding: 'utf8' });
  const values = {};
  for (const line of String(answer?.stdout || '').split('\n')) {
    const i = line.indexOf('=');
    if (i > 0) values[line.slice(0, i)] = line.slice(i + 1);
  }
  return Object.freeze({ loadState: values.LoadState ?? null, activeState: values.ActiveState ?? null });
}

// Every creation, show and stop is recomputed from the raw command ledger. The
// runner's own actionQuota is never an input. Any stop at all invalidates this
// evidence: the whole point of the absent-target branch is ZERO submissions.
function recomputeQuota(commands, unit) {
  let systemdRun = 0, help = 0, shows = 0, forbidden = 0;
  const stops = [], otherTargets = [];
  for (const c of commands) {
    const exe = c?.exe, argv = Array.isArray(c?.argv) ? c.argv : [];
    if (FORBIDDEN.test(argv.join(' '))) forbidden++;
    if (exe === SYSTEMD_RUN && argv.includes('--help')) { help++; continue; }
    if (exe === SYSTEMD_RUN) {
      const targets = argv.filter(a => a.startsWith('--unit='));
      if (targets.length) {
        systemdRun++;
        for (const target of targets) if (target !== '--unit=' + unit) otherTargets.push(target);
        if (!argv.includes('--collect')) otherTargets.push('collect-missing');
      }
      continue;
    }
    if (exe === SYSTEMCTL && argv[1] === 'show') {
      shows++;
      if (argv[2] !== unit) otherTargets.push(String(argv[2]));
      continue;
    }
    if (argv.includes('stop')) stops.push(argv[argv.length - 1]);
  }
  return { systemdRun, help, shows, stops, otherTargets, forbidden,
    zeroStop: systemdRun === 1 && help === 1 && shows > 0 && stops.length === 0 &&
      otherTargets.length === 0 && forbidden === 0 };
}

async function verify({ directory, command = execute, probeUnit = defaultProbeUnit, now = Date.now } = {}) {
  const report = { evidence: EVIDENCE, directory: directory ?? null, at: new Date(now()).toISOString(),
    status: 'unverified', checks: [], recomputed: null, selfClaimConsistent: false,
    admissionClaimed: false, c1c4EvidenceClaimed: false, deploymentReady: false,
    readOnly: true, productionUnitsChanged: false };
  const add = (name, passed, detail = null) => {
    report.checks.push({ name, passed: !!passed, ...(detail === null ? {} : { detail }) });
  };
  if (typeof directory !== 'string' || !path.isAbsolute(directory) || path.normalize(directory) !== directory ||
      directory.includes('\0') || directory.split(path.sep).includes('..')) {
    add('directory-valid', false, 'absolute normalized path required');
    return Object.freeze(report);
  }
  let rootStat;
  try { rootStat = await fs.lstat(directory); } catch { rootStat = null; }
  if (!rootStat || !rootStat.isDirectory() || rootStat.isSymbolicLink()) {
    add('directory-valid', false, 'private run directory missing');
    return Object.freeze(report);
  }
  add('directory-valid', true);

  const base = path.join(directory, 'r');
  const [doc, result, release, role] = await Promise.all([
    readJson(path.join(directory, 'report.json')), readJson(path.join(base, RESULT)),
    readJson(path.join(directory, 'release.json')), readJson(path.join(directory, 'role.json'))
  ]);
  add('evidence-files-present', !!doc && !!result && !!release && !!role,
    [['report.json', doc], ['r/' + RESULT, result], ['release.json', release], ['role.json', role]]
      .filter(([, v]) => !v).map(([k]) => k).join(',') || 'none');

  const unit = typeof doc?.unit === 'string' ? doc.unit : null;
  const shapeOk = !!doc && doc.evidence === RUNNER && doc.deploymentReady === false &&
    doc.c1c4EvidenceClaimed === false && Number.isFinite(doc.elapsedMs) &&
    Array.isArray(doc.commands) && Array.isArray(doc.stages) && !!unit;
  add('report-shape', shapeOk, doc ? String(doc.evidence) : 'report.json missing');

  const identity = doc?.realIdentity || null, atAbort = doc?.identityAtAbort || null;
  const first = doc?.firstObservation || null;
  const isolated = !!unit && UNIT_RE.test(unit) && atAbort?.unit === unit &&
    typeof identity?.controlGroup === 'string' && identity.controlGroup.endsWith('/' + unit) &&
    first?.Id === unit;
  add('unit-name-isolated', isolated, unit);

  const requires = String(identity?.requires || '').split(/\s+/).filter(Boolean);
  const identityOk = !!identity && HEX32.test(identity.invocationId || '') &&
    Number.isSafeInteger(identity.mainPid) && identity.mainPid > 0 &&
    typeof identity.controlGroup === 'string' &&
    identity.controlGroup.startsWith('/user.slice/user-') && identity.controlGroup.endsWith('/' + unit) &&
    requires.length > 0 && requires.every(r => ALLOWED_REQUIRES.includes(r));
  add('real-identity-observed', identityOk, identity?.invocationId ?? null);

  const snapshotOk = !!first && first.InvocationID === identity?.invocationId &&
    first.MainPID === String(identity?.mainPid) && first.ControlGroup === identity?.controlGroup &&
    first.Id === unit && first.Requires === identity?.requires &&
    first.LoadState === 'loaded' && first.ActiveState === 'active' && first.SubState === 'running';
  add('identity-snapshots-consistent', snapshotOk);

  const window = doc?.window || null, abort = doc?.abortResult || null;
  const capOk = !!window && window.safetyCapMs === 51000 && window.startBudgetMs === 45000 &&
    Number.isSafeInteger(window.S) && window.deadlineWall === window.S + window.safetyCapMs &&
    window.T > window.deadlineWall && window.untilWall >= window.deadlineWall &&
    window.isSafetyCap === true &&
    (abort?.S === undefined || abort.S === window.S) &&
    (abort?.deadlineWall === undefined || abort.deadlineWall === window.deadlineWall);
  add('window-is-safety-cap', capOk, window ? String(window.deadlineWall) : null);

  const stages = Array.isArray(doc?.stages) ? doc.stages : [];
  const indexOf = name => stages.findIndex(s => s?.name === name);
  const collect = stages.find(s => s?.name === 'release-role-and-wait-collect') || null;
  const iCollect = indexOf('release-role-and-wait-collect'),
    iIdentity = indexOf('production-startup-identity-after-collect'),
    iAbort = indexOf('absent-target-abort-freeze');
  const collectOk = !!collect && collect.status === 'verified' &&
    collect.value?.loadState === 'not-found' && !collect.value?.invocationId &&
    iCollect >= 0 && iIdentity > iCollect && iAbort > iIdentity;
  add('collect-observed-before-abort', collectOk);

  const identityStage = stages.find(s => s?.name === 'production-startup-identity-after-collect') || null;
  const absentOk = !!atAbort && atAbort.absent === true && atAbort.snapshotsMatch === true &&
    atAbort.evidence === 'startup-unit-absent' && !('expected' in atAbort) &&
    identityStage?.status === 'verified' && identityStage?.value?.absent === true &&
    identityStage?.value?.unit === unit;
  add('startup-identity-absent', absentOk);

  const row = Array.isArray(result?.roles) ? result.roles[0] : null;
  const frozenOk = !!result && result.kind === 'native-startup-abort' &&
    result.reason === 'startup-absent-target' && result.version === 1 &&
    result.deploymentReady === false && result.evidence === 'native-startup-abort-local-injected' &&
    Array.isArray(result.roles) && result.roles.length === 1 &&
    row?.unit === unit && row?.role === 'worker' &&
    row.outcome === 'frozen-identity-unverified' && row.stopSubmitted === false &&
    row.identityVerified === false && row.quotaClaimed === false &&
    result.stopSubmitted === false && result.cleanupVerified === false &&
    result.unverifiedTargets === 1 && result.withinWindow === true &&
    result.windowExpiredAtFreeze === false && result.windowExpiredAtFinish === false &&
    (result.S === undefined || result.S === window?.S) &&
    (result.deadlineWall === undefined || result.deadlineWall === window?.deadlineWall);
  add('frozen-result-file', frozenOk, row?.outcome ?? null);

  const crossOk = !!abort && !!result &&
    abort.roles?.[0]?.outcome === row?.outcome && abort.stopSubmitted === result.stopSubmitted &&
    abort.cleanupVerified === result.cleanupVerified &&
    abort.unverifiedTargets === result.unverifiedTargets &&
    abort.windowExpiredAtFreeze === result.windowExpiredAtFreeze &&
    abort.frozenAt === result.frozenAt && abort.decisionClockAt === result.decisionClockAt &&
    abort.withinWindow === result.withinWindow;
  const insideOk = crossOk && !!window && Number.isSafeInteger(result.frozenAt) &&
    Number.isSafeInteger(result.decisionClockAt) &&
    result.frozenAt >= window.S && result.frozenAt < window.deadlineWall &&
    result.decisionClockAt >= result.frozenAt && result.decisionClockAt < window.deadlineWall;
  add('decision-inside-window', insideOk,
    result ? result.frozenAt + '..' + result.decisionClockAt + ' < ' + window?.deadlineWall : null);

  const quota = recomputeQuota(Array.isArray(doc?.commands) ? doc.commands : [], unit);
  add('zero-stop-quota-recomputed', quota.zeroStop,
    JSON.stringify({ systemdRun: quota.systemdRun, help: quota.help, shows: quota.shows,
      stops: quota.stops, forbidden: quota.forbidden, otherTargets: quota.otherTargets }));

  const again = stages.find(s => s?.name === 'post-closure-idempotent-freeze') || null;
  const idempotentOk = again?.status === 'verified' && again.value?.sameFrozenResult === true &&
    again.value?.stopSubmitted === false && abort?.stopSubmitted === false;
  add('idempotent-post-closure', idempotentOk);

  const terminal = stages.find(s => s?.name === 'terminal-state-and-cgroup-events') || null;
  const events = terminal?.value?.events || null;
  const terminalOk = terminal?.status === 'verified' &&
    terminal.value?.terminal === 'unit-collected' && terminal.value?.loadState === 'not-found' &&
    !!events && events.populated !== '1' && !events.procs;
  add('terminal-state-and-cgroup', terminalOk);

  const cleanupOk = doc?.cleanup?.stopSubmitted === false &&
    doc.cleanup.reason === 'NO_STOP_REQUIRED' && doc.emergencyCleanup !== true;
  add('cleanup-not-submitted', cleanupOk);

  const admissionClaimed = result?.admitted === true || result?.controllerAdmitted === true ||
    doc?.admitted === true || doc?.controllerAdmitted === true || row?.admitted === true;
  report.admissionClaimed = admissionClaimed;
  const admissionOk = !admissionClaimed && doc?.deploymentReady === false &&
    doc?.c1c4EvidenceClaimed === false && doc?.threeRoleProductAuthorized !== true &&
    result?.deploymentReady === false;
  add('admission-not-claimed', admissionOk);

  const selfClaim = doc?.verification || null, claimQuota = doc?.actionQuota || null;
  const selfClaimConsistent = !!selfClaim &&
    Object.keys(selfClaim).length === VERIFICATION_KEYS.length &&
    VERIFICATION_KEYS.every(k => selfClaim[k] === true) &&
    !!claimQuota && claimQuota.stopCalls === quota.stops.length &&
    claimQuota.systemdRunCalls === quota.systemdRun &&
    claimQuota.readonlyHelpCalls === quota.help && claimQuota.forbiddenCommands === quota.forbidden &&
    Array.isArray(claimQuota.stopTargets) && claimQuota.stopTargets.length === quota.stops.length &&
    quota.stops.every(t => claimQuota.stopTargets.includes(t)) &&
    Array.isArray(claimQuota.systemdRunUnitTargets) &&
    claimQuota.systemdRunUnitTargets.length === 1 &&
    claimQuota.systemdRunUnitTargets[0] === '--unit=' + unit &&
    doc?.status === 'verified' && crossOk;
  report.selfClaimConsistent = selfClaimConsistent;
  add('report-self-claim-consistent', selfClaimConsistent,
    selfClaimConsistent ? 'none' : 'self-reported verification/quota differs from recomputation');

  let live = null;
  try { live = unit && UNIT_RE.test(unit) ? await probeUnit(unit, command) : null; }
  catch { live = null; }
  add('live-unit-absent', live?.loadState === 'not-found',
    live ? String(live.loadState) : 'probe unavailable');

  const promotionOk = doc?.deploymentReady === false && doc?.c1c4EvidenceClaimed === false &&
    doc?.status === 'verified' && result?.deploymentReady === false &&
    doc?.productOutcome?.admitted !== true && doc?.admissionBoundary?.admittedTrueUnreachable !== false;
  add('no-production-promotion', promotionOk);

  const modes = await Promise.all([permissions(directory), permissions(path.join(directory, 'report.json')),
    permissions(base), permissions(path.join(base, RESULT)),
    permissions(path.join(directory, 'release.json')), permissions(path.join(directory, 'role.json'))]);
  add('evidence-permissions', modes[0] === 0o700 && modes[1] === 0o600 && modes[2] === 0o700 &&
    modes.slice(3).every(m => m === 0o600), modes.join(','));

  report.recomputed = Object.freeze({
    unit, identity: Object.freeze({ invocationId: identity?.invocationId ?? null,
      mainPid: identity?.mainPid ?? null, controlGroup: identity?.controlGroup ?? null, requires }),
    window: Object.freeze({ S: window?.S ?? null, deadlineWall: window?.deadlineWall ?? null,
      safetyCapMs: window?.safetyCapMs ?? null, frozenAt: result?.frozenAt ?? null,
      decisionClockAt: result?.decisionClockAt ?? null }),
    quota: Object.freeze({ systemdRun: quota.systemdRun, help: quota.help, shows: quota.shows,
      stops: Object.freeze(quota.stops), forbidden: quota.forbidden, zeroStop: quota.zeroStop }),
    frozen: Object.freeze({ outcome: row?.outcome ?? null, stopSubmitted: result?.stopSubmitted ?? null,
      cleanupVerified: result?.cleanupVerified ?? null, unverifiedTargets: result?.unverifiedTargets ?? null,
      withinWindow: result?.withinWindow ?? null, admitted: admissionClaimed }),
    privateEvidenceCrossChecked: crossOk
  });
  report.status = admissionClaimed ? 'refused' : report.checks.every(c => c.passed) ? 'verified' : 'unverified';
  return Object.freeze(report);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 0 || (args.length === 1 && args[0] === '--plan')) {
    process.stdout.write(JSON.stringify(plan(), null, 2) + '\n');
  } else if (args.length === 2 && args[0] === '--verify') {
    verify({ directory: args[1] }).then(result => {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
      if (result.status !== 'verified') process.exitCode = 1;
    }).catch(() => { process.stdout.write('ABSENT_TARGET_EVIDENCE_UNAVAILABLE\n'); process.exitCode = 2; });
  } else {
    process.stderr.write('OPTIONS_REFUSED\n');
    process.exitCode = 2;
  }
}

module.exports = { plan, verify, recomputeQuota, defaultProbeUnit, EVIDENCE, RUNNER, RESULT, VERIFICATION_KEYS };
