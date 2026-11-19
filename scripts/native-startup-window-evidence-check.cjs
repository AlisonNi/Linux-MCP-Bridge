'use strict';
// M-P2-NATIVE-EVIDENCE-REVIEWER-CLOSURE-01. READ ONLY independent recomputation
// of the 51-second startup-window upper-bound real run evidence
// (frozen-window-expired). The runner judges itself; this verifier rebuilds
// the command ledger, the window boundary and the in-window quota claim, and
// cross-checks the private production abort-result file. No writes, no unit
// actions. The only external command is a readonly show.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);

const EVIDENCE = 'native-startup-window-evidence-check';
const RUNNER = 'native-startup-window-real-check';
const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const RESULT = 'native-startup-abort-result.json', QUOTA = 'native-startup-abort-worker.quota.json';
const UNIT_RE = /^lb-sa-win-[a-f0-9]{32}\.service$/;
const HEX32 = /^[a-f0-9]{32}$/;
const ALLOWED_REQUIRES = Object.freeze(['-.slice', 'basic.target', 'sysinit.target']);
const FORBIDDEN = /\b(pkill|kill)\b|daemon-reload|reset-failed|\blinger\b|set-property|\benable\b|\bdisable\b/;
const VERIFICATION_KEYS = Object.freeze(['preflightPassed', 'windowIsSafetyCap', 'upperBoundProbed',
  'windowExpiredAtFreeze', 'noAbortStop', 'evidenceFrozen', 'postClosureRefused',
  'unitCollected', 'cgroupEmpty', 'cleanupQuota']);

function plan() {
  return Object.freeze({
    evidence: EVIDENCE, readOnly: true,
    usage: 'node scripts/native-startup-window-evidence-check.cjs [--plan | --verify <absolute-run-directory>]',
    note: 'Default --plan reads no evidence. --verify is the only mode that reads a directory; there is no --run, --fix or write mode.',
    recomputedFrom: Object.freeze(['report.json', 'report.commands', 'report.stages',
      'report.realIdentity', 'report.window', 'report.abortResult', 'report.cleanup',
      'r/' + RESULT, 'r/' + QUOTA, 'r/launch-owner.json', 'r/launch-status.json',
      'r/ledger.json', 'role.json']),
    checks: Object.freeze(['directory-valid', 'evidence-files-present', 'report-shape',
      'unit-name-isolated', 'real-identity-observed', 'identity-snapshots-consistent',
      'window-is-safety-cap', 'upper-bound-probed', 'in-window-quota-claim',
      'frozen-result-file', 'decision-outside-window', 'no-abort-stop',
      'post-closure-refused', 'single-identity-bound-cleanup-stop',
      'terminal-state-and-cgroup', 'admission-not-claimed', 'report-self-claim-consistent',
      'live-unit-absent', 'no-production-promotion', 'evidence-permissions']),
    assertions: Object.freeze({ selfClaimsDistrusted: true, admissionMustBeFalse: true,
      quotaRecomputedFromCommands: true, decisionOutsideWindowRecomputed: true,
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
function parseShow(stdout) {
  const values = {};
  for (const line of String(stdout || '').split('\n')) {
    const i = line.indexOf('=');
    if (i > 0) values[line.slice(0, i)] = line.slice(i + 1);
  }
  return values;
}

async function defaultProbeUnit(unit, command) {
  const answer = await command(SYSTEMCTL, ['--user', 'show', unit, '-p', 'LoadState',
    '-p', 'ActiveState', '--no-pager'], { timeout: 5000, maxBuffer: 4096, encoding: 'utf8' });
  const values = parseShow(answer?.stdout);
  return Object.freeze({ loadState: values.LoadState ?? null, activeState: values.ActiveState ?? null });
}

// This branch MUST have exactly one identity-bound cleanup stop: the unit was
// created and never received an abort submission, so it has to be retired.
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
        for (const t of targets) if (t !== '--unit=' + unit) otherTargets.push(t);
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
    singleBoundStop: systemdRun === 1 && help === 1 && shows > 0 && forbidden === 0 &&
      otherTargets.length === 0 && stops.length === 1 && stops[0] === unit };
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
  const [doc, result, quota, owner, status, ledger, role] = await Promise.all([
    readJson(path.join(directory, 'report.json')), readJson(path.join(base, RESULT)),
    readJson(path.join(base, QUOTA)), readJson(path.join(base, 'launch-owner.json')),
    readJson(path.join(base, 'launch-status.json')), readJson(path.join(base, 'ledger.json')),
    readJson(path.join(directory, 'role.json'))
  ]);
  const present = [['report.json', doc], ['r/' + RESULT, result], ['r/' + QUOTA, quota],
    ['r/launch-owner.json', owner], ['r/launch-status.json', status],
    ['r/ledger.json', ledger], ['role.json', role]];
  add('evidence-files-present', present.every(([, v]) => !!v),
    present.filter(([, v]) => !v).map(([k]) => k).join(',') || 'none');

  const unit = typeof doc?.unit === 'string' ? doc.unit : null;
  const shapeOk = !!doc && doc.evidence === RUNNER && doc.deploymentReady === false &&
    Number.isFinite(doc.elapsedMs) && Array.isArray(doc.commands) && Array.isArray(doc.stages) && !!unit;
  add('report-shape', shapeOk, doc ? String(doc.evidence) : 'report.json missing');

  const identity = doc?.realIdentity || null, window = doc?.window || null;
  const isolated = !!unit && UNIT_RE.test(unit) &&
    typeof identity?.controlGroup === 'string' && identity.controlGroup.endsWith('/' + unit) &&
    (result?.roles?.[0]?.unit === unit);
  add('unit-name-isolated', isolated, unit);

  const requires = String(identity?.requires || '').split(/\s+/).filter(Boolean);
  const identityOk = !!identity && HEX32.test(identity.invocationId || '') &&
    Number.isSafeInteger(identity.mainPid) && identity.mainPid > 0 &&
    typeof identity.controlGroup === 'string' &&
    identity.controlGroup.startsWith('/user.slice/user-') && identity.controlGroup.endsWith('/' + unit) &&
    requires.length > 0 && requires.every(r => ALLOWED_REQUIRES.includes(r));
  add('real-identity-observed', identityOk, identity?.invocationId ?? null);

  const stages = Array.isArray(doc?.stages) ? doc.stages : [];
  const stage = name => stages.find(s => s?.name === name) || null;
  const active = stage('real-unit-active-observation');
  const snapshotOk = !!active?.value && active.value.InvocationID === identity?.invocationId &&
    active.value.MainPID === String(identity?.mainPid) &&
    active.value.ControlGroup === identity?.controlGroup && active.value.Id === unit &&
    active.value.Requires === identity?.requires && active.value.LoadState === 'loaded' &&
    active.value.ActiveState === 'active' && active.value.SubState === 'running';
  add('identity-snapshots-consistent', snapshotOk);

  const capOk = !!window && window.safetyCapMs === 51000 && window.startBudgetMs === 45000 &&
    Number.isSafeInteger(window.S) && window.deadlineWall === window.S + window.safetyCapMs &&
    window.T > window.deadlineWall && window.untilWall >= window.deadlineWall &&
    window.isSafetyCap === true && result?.deadlineWall === window.deadlineWall &&
    result?.S === window.S;
  add('window-is-safety-cap', capOk, window ? String(window.deadlineWall) : null);

  const wait = stage('wait-past-51s-upper-bound');
  const probed = wait?.status === 'verified' && wait.value?.waitMs >= 52000 &&
    Number.isFinite(doc?.elapsedMs) && doc.elapsedMs > 51000 &&
    typeof doc?.windowObserved?.note === 'string' && /past W/.test(doc.windowObserved.note);
  add('upper-bound-probed', probed, String(doc?.elapsedMs));

  const inWindow = stage('in-window-identity-and-quota');
  const quotaOk = !!quota && quota.unit === unit && quota.invocationId === identity?.invocationId &&
    quota.deploymentReady === false && inWindow?.status === 'verified' &&
    inWindow.value?.invocationId === identity?.invocationId && inWindow.value?.quotaUnit === unit &&
    inWindow.value?.deadlineWall === window?.deadlineWall &&
    Array.isArray(inWindow.value?.consumed) && inWindow.value.consumed.length === 1 &&
    inWindow.value.consumed[0] === unit &&
    (owner?.launchId === undefined || quota.launchId === owner.launchId);
  add('in-window-quota-claim', quotaOk);

  const row = Array.isArray(result?.roles) ? result.roles[0] : null;
  const frozenOk = !!result && result.kind === 'native-startup-abort' &&
    result.reason === 'startup-window-upper-bound' && result.version === 1 &&
    result.deploymentReady === false && result.evidence === 'native-startup-abort-local-injected' &&
    Array.isArray(result.roles) && result.roles.length === 1 &&
    row?.unit === unit && row?.role === 'worker' &&
    row.outcome === 'frozen-window-expired' &&
    row.refusal === 'WORKER_STARTUP_ABORT_WINDOW_EXPIRED' &&
    row.stopSubmitted === false && row.identityVerified === false && row.quotaClaimed === false &&
    result.stopSubmitted === false && result.cleanupVerified === false &&
    result.unverifiedTargets === 1 && result.withinWindow === false &&
    result.windowExpiredAtFreeze === true && result.windowExpiredAtFinish === true;
  add('frozen-result-file', frozenOk, row?.outcome ?? null);

  const abort = doc?.abortResult || null;
  const crossOk = !!abort && !!result && abort.roles?.[0]?.outcome === row.outcome &&
    abort.stopSubmitted === result.stopSubmitted && abort.cleanupVerified === result.cleanupVerified &&
    abort.withinWindow === result.withinWindow && abort.frozenAt === result.frozenAt &&
    abort.decisionClockAt === result.decisionClockAt &&
    abort.windowExpiredAtFreeze === result.windowExpiredAtFreeze;
  const outsideOk = crossOk && !!window && Number.isSafeInteger(result.frozenAt) &&
    Number.isSafeInteger(result.decisionClockAt) &&
    result.frozenAt >= window.deadlineWall && result.decisionClockAt >= result.frozenAt;
  add('decision-outside-window', outsideOk,
    result ? result.frozenAt + ' >= ' + window?.deadlineWall : null);

  const noStop = abort?.stopSubmitted === false && result?.stopSubmitted === false &&
    row?.quotaClaimed === false &&
    stage('window-expired-abort-refusal')?.status === 'verified';
  add('no-abort-stop', noStop);

  const closure = stage('post-closure-adapter-refusal');
  const closed = closure?.status === 'verified' &&
    closure.value?.refusal === 'WORKER_STARTUP_ABORT_PERMIT_INVALID' &&
    closure.value?.stopSubmitted === false;
  add('post-closure-refused', closed);

  const quotaLedger = recomputeQuota(Array.isArray(doc?.commands) ? doc.commands : [], unit);
  const cleanup = stage('single-identity-bound-cleanup-stop');
  const boundStop = quotaLedger.singleBoundStop && doc?.cleanup?.stopped === true &&
    doc.cleanup.reason === 'SUBMIT_NEVER_SENT' && cleanup?.status === 'verified' &&
    cleanup.value?.stopped === true;
  add('single-identity-bound-cleanup-stop', boundStop,
    JSON.stringify({ systemdRun: quotaLedger.systemdRun, help: quotaLedger.help,
      shows: quotaLedger.shows, stops: quotaLedger.stops, forbidden: quotaLedger.forbidden }));

  const terminal = stage('terminal-state-and-cgroup-events'), events = terminal?.value?.events || null;
  const terminalOk = terminal?.status === 'verified' && terminal.value?.terminal === 'unit-collected' &&
    terminal.value?.loadState === 'not-found' && !!events &&
    events.populated !== '1' && !events.procs;
  add('terminal-state-and-cgroup', terminalOk);

  const admissionClaimed = result?.admitted === true || result?.controllerAdmitted === true ||
    doc?.admitted === true || doc?.controllerAdmitted === true || row?.admitted === true;
  report.admissionClaimed = admissionClaimed;
  add('admission-not-claimed', !admissionClaimed && doc?.deploymentReady === false &&
    doc?.c1c4EvidenceClaimed !== true && result?.deploymentReady === false);

  const claim = doc?.verification || null, claimQuota = doc?.actionQuota || null;
  const selfClaimConsistent = !!claim && Object.keys(claim).length === VERIFICATION_KEYS.length &&
    VERIFICATION_KEYS.every(k => claim[k] === true) && !!claimQuota &&
    claimQuota.systemdRunCalls === quotaLedger.systemdRun &&
    claimQuota.readonlyHelpCalls === quotaLedger.help &&
    claimQuota.stopCalls === quotaLedger.stops.length &&
    claimQuota.stopTargets.length === quotaLedger.stops.length &&
    quotaLedger.stops.every(t => claimQuota.stopTargets.includes(t)) &&
    claimQuota.forbiddenCommands === quotaLedger.forbidden &&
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

  add('no-production-promotion', doc?.deploymentReady === false &&
    doc?.c1c4EvidenceClaimed !== true && doc?.status === 'verified' &&
    result?.deploymentReady === false && quota?.deploymentReady === false);

  const modes = await Promise.all([permissions(directory), permissions(path.join(directory, 'report.json')),
    permissions(base), permissions(path.join(base, RESULT)), permissions(path.join(base, QUOTA)),
    permissions(path.join(directory, 'role.json'))]);
  add('evidence-permissions', modes[0] === 0o700 && modes[1] === 0o600 && modes[2] === 0o700 &&
    modes.slice(3).every(m => m === 0o600), modes.join(','));

  report.recomputed = Object.freeze({
    unit, invocationId: identity?.invocationId ?? null, mainPid: identity?.mainPid ?? null,
    window: Object.freeze({ S: window?.S ?? null, deadlineWall: window?.deadlineWall ?? null,
      safetyCapMs: window?.safetyCapMs ?? null, frozenAt: result?.frozenAt ?? null,
      decisionClockAt: result?.decisionClockAt ?? null, expired: result?.windowExpiredAtFreeze === true }),
    quota: Object.freeze({ systemdRun: quotaLedger.systemdRun, help: quotaLedger.help,
      shows: quotaLedger.shows, stops: Object.freeze(quotaLedger.stops),
      forbidden: quotaLedger.forbidden, singleBoundStop: quotaLedger.singleBoundStop }),
    frozen: Object.freeze({ outcome: row?.outcome ?? null, stopSubmitted: result?.stopSubmitted ?? null,
      cleanupVerified: result?.cleanupVerified ?? null, admitted: admissionClaimed }),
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
    }).catch(() => { process.stdout.write('WINDOW_EVIDENCE_UNAVAILABLE\n'); process.exitCode = 2; });
  } else {
    process.stderr.write('OPTIONS_REFUSED\n');
    process.exitCode = 2;
  }
}

module.exports = { plan, verify, recomputeQuota, defaultProbeUnit, EVIDENCE, RUNNER,
  RESULT, QUOTA, VERIFICATION_KEYS };
