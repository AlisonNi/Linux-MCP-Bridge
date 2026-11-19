'use strict';
// M-P2-NATIVE-EVIDENCE-REVIEWER-CLOSURE-01. READ ONLY independent recomputation
// of the production startup-adapter single-unit real run evidence. This runner
// has no `verification` object at all: it judges itself only through `status`
// and stage verdicts. This verifier therefore recomputes the command ledger,
// cross-checks the private registry / quota files and requires every expected
// production stage to be independently verified. No writes, no unit actions.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);

const EVIDENCE = 'native-startup-adapter-evidence-check';
const RUNNER = 'native-startup-adapter-real-unit-check';
const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const QUOTA = 'native-startup-abort-worker.quota.json';
const UNIT_RE = /^lb-sa-real-[a-f0-9]{32}\.service$/;
const HEX32 = /^[a-f0-9]{32}$/;
const ALLOWED_REQUIRES = Object.freeze(['-.slice', 'basic.target', 'sysinit.target']);
const FORBIDDEN = /\b(pkill|kill)\b|daemon-reload|reset-failed|\blinger\b|set-property|\benable\b|\bdisable\b/;
const VERIFIED_STAGES = Object.freeze(['private-registry-and-permit', 'real-transient-unit-submit',
  'real-unit-active-observation', 'production-startup-identity', 'one-shot-quota-and-verification',
  'production-abort-submit', 'post-submit-unit-observation',
  'production-independent-exit-observation', 'terminal-state-and-cgroup-events']);

function plan() {
  return Object.freeze({
    evidence: EVIDENCE, readOnly: true,
    usage: 'node scripts/native-startup-adapter-evidence-check.cjs [--plan | --verify <absolute-run-directory>]',
    note: 'Default --plan reads no evidence. --verify is the only mode that reads a directory; there is no --run, --fix or write mode. This runner has no verification object, so stage verdicts and private registry files are the inputs.',
    recomputedFrom: Object.freeze(['report.json', 'report.commands', 'report.stages',
      'report.realIdentity', 'report.window', 'report.actionQuota',
      's/launch-owner.json', 's/launch-status.json', 's/ledger.json',
      's/' + QUOTA, 'role.json']),
    checks: Object.freeze(['directory-valid', 'evidence-files-present', 'report-shape',
      'unit-name-isolated', 'real-identity-observed', 'identity-snapshots-consistent',
      'window-budget-contract', 'production-startup-identity', 'one-shot-quota-verified',
      'abort-submission-only', 'independent-exit-observation',
      'single-identity-bound-cleanup-stop', 'terminal-state-and-cgroup',
      'all-stages-verified', 'admission-not-claimed', 'report-self-claim-consistent',
      'live-unit-absent', 'no-production-promotion', 'evidence-permissions']),
    assertions: Object.freeze({ selfClaimsDistrusted: true, admissionMustBeFalse: true,
      quotaRecomputedFromCommands: true, privateRegistryCrossChecked: true,
      allProductionStagesVerified: true, c1c4EvidenceClaimed: false,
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

  const base = path.join(directory, 's');
  const [doc, owner, status, ledger, quota, role] = await Promise.all([
    readJson(path.join(directory, 'report.json')),
    readJson(path.join(base, 'launch-owner.json')),
    readJson(path.join(base, 'launch-status.json')),
    readJson(path.join(base, 'ledger.json')),
    readJson(path.join(base, QUOTA)),
    readJson(path.join(directory, 'role.json'))
  ]);
  const present = [['report.json', doc], ['s/launch-owner.json', owner],
    ['s/launch-status.json', status], ['s/ledger.json', ledger],
    ['s/' + QUOTA, quota], ['role.json', role]];
  add('evidence-files-present', present.every(([, v]) => !!v),
    present.filter(([, v]) => !v).map(([k]) => k).join(',') || 'none');

  const unit = typeof doc?.unit === 'string' ? doc.unit : null;
  const shapeOk = !!doc && doc.evidence === RUNNER && doc.deploymentReady === false &&
    Number.isFinite(doc.elapsedMs) && Array.isArray(doc.commands) && Array.isArray(doc.stages) && !!unit;
  add('report-shape', shapeOk, doc ? String(doc.evidence) : 'report.json missing');

  const identity = doc?.realIdentity || null, window = doc?.window || null;
  const isolated = !!unit && UNIT_RE.test(unit) &&
    typeof identity?.controlGroup === 'string' && identity.controlGroup.endsWith('/' + unit) &&
    quota?.unit === unit;
  add('unit-name-isolated', isolated, unit);

  const requires = String(identity?.requires || '').split(/\s+/).filter(Boolean);
  const identityOk = !!identity && HEX32.test(identity.invocationId || '') &&
    Number.isSafeInteger(identity.mainPid) && identity.mainPid > 0 &&
    typeof identity.controlGroup === 'string' &&
    identity.controlGroup.startsWith('/user.slice/user-') && identity.controlGroup.endsWith('/' + unit) &&
    identity.loadState === 'loaded' && identity.activeState === 'active' &&
    identity.subState === 'running' && requires.length > 0 &&
    requires.every(r => ALLOWED_REQUIRES.includes(r));
  add('real-identity-observed', identityOk, identity?.invocationId ?? null);

  const stages = Array.isArray(doc?.stages) ? doc.stages : [];
  const stage = name => stages.find(s => s?.name === name) || null;
  const active = stage('real-unit-active-observation');
  const snapshotOk = !!active?.value && active.value.InvocationID === identity?.invocationId &&
    active.value.MainPID === String(identity?.mainPid) &&
    active.value.ControlGroup === identity?.controlGroup && active.value.Id === unit &&
    active.value.Requires === identity?.requires &&
    active.value.LoadState === identity?.loadState &&
    active.value.ActiveState === identity?.activeState &&
    active.value.SubState === identity?.subState;
  add('identity-snapshots-consistent', snapshotOk);

  const budgetOk = !!window && window.safetyCapMs === 51000 && window.budgetMs === 45000 &&
    Number.isSafeInteger(window.S) && window.deadlineWall === window.S + window.budgetMs &&
    window.T > window.deadlineWall;
  add('window-budget-contract', budgetOk, window ? String(window.deadlineWall) : null);

  const prodIdentity = stage('production-startup-identity');
  const prodOk = prodIdentity?.status === 'verified' && prodIdentity.value?.unit === unit &&
    prodIdentity.value?.absent === false &&
    prodIdentity.value?.expected?.unit === unit &&
    prodIdentity.value.expected.invocationId === identity?.invocationId &&
    prodIdentity.value.expected.controlGroup === identity?.controlGroup &&
    prodIdentity.value.expected.processIdentity?.pid === identity?.mainPid;
  add('production-startup-identity', prodOk);

  const oneShot = stage('one-shot-quota-and-verification');
  const quotaOk = !!quota && quota.deploymentReady === false && quota.unit === unit &&
    quota.invocationId === identity?.invocationId &&
    quota.launchId === owner?.launchId &&
    quota.generationId === status?.generations?.worker &&
    oneShot?.status === 'verified' && oneShot.value?.unit === quota.unit &&
    oneShot.value?.invocationId === quota.invocationId &&
    oneShot.value?.generationId === quota.generationId &&
    oneShot.value?.launchId === quota.launchId &&
    !!ledger && !!status && !!owner;
  add('one-shot-quota-verified', quotaOk);

  const submit = stage('production-abort-submit');
  const submitOk = submit?.status === 'verified' && submit.value?.matched === true &&
    submit.value.submitted === true && submit.value.acknowledged === true &&
    submit.value.stopped === false &&
    submit.value.evidence === 'startup-abort-submission-only';
  add('abort-submission-only', submitOk);

  const exit = stage('production-independent-exit-observation');
  const exitOk = exit?.status === 'verified' && exit.value?.processGone === true &&
    exit.value.groupEmpty === true && exit.value.identityMatched === true &&
    exit.value.snapshotsMatch === true && exit.value.unitAbsent === true &&
    exit.value.evidence === 'startup-abort-independent-exit-observation';
  add('independent-exit-observation', exitOk);

  const quotaLedger = recomputeQuota(Array.isArray(doc?.commands) ? doc.commands : [], unit);
  const boundStop = quotaLedger.singleBoundStop;
  add('single-identity-bound-cleanup-stop', boundStop,
    JSON.stringify({ systemdRun: quotaLedger.systemdRun, help: quotaLedger.help,
      shows: quotaLedger.shows, stops: quotaLedger.stops, forbidden: quotaLedger.forbidden }));

  const terminal = stage('terminal-state-and-cgroup-events'), events = terminal?.value?.events || null;
  const terminalOk = terminal?.status === 'verified' && terminal.value?.terminal === 'unit-collected' &&
    terminal.value?.loadState === 'not-found' && terminal.value?.activeStateFailed === false &&
    !!events && events.populated !== '1' && !events.procs;
  add('terminal-state-and-cgroup', terminalOk);

  const allStages = VERIFIED_STAGES.every(name => stage(name)?.status === 'verified');
  add('all-stages-verified', allStages,
    VERIFIED_STAGES.filter(name => stage(name)?.status !== 'verified').join(',') || 'none');

  const admissionClaimed = doc?.admitted === true || doc?.controllerAdmitted === true ||
    owner?.admitted === true || quota?.admitted === true;
  report.admissionClaimed = admissionClaimed;
  add('admission-not-claimed', !admissionClaimed && doc?.deploymentReady === false &&
    doc?.c1c4EvidenceClaimed !== true && quota?.deploymentReady === false);

  const claimQuota = doc?.actionQuota || null;
  const selfClaimConsistent = doc?.status === 'verified' && !!claimQuota &&
    claimQuota.systemdRunCalls === quotaLedger.systemdRun &&
    claimQuota.readonlyHelpCalls === quotaLedger.help &&
    claimQuota.stopCalls === quotaLedger.stops.length &&
    Array.isArray(claimQuota.stopTargets) &&
    claimQuota.stopTargets.length === quotaLedger.stops.length &&
    quotaLedger.stops.every(t => claimQuota.stopTargets.includes(t)) &&
    claimQuota.forbiddenCommands === quotaLedger.forbidden &&
    Array.isArray(claimQuota.systemdRunUnitTargets) &&
    claimQuota.systemdRunUnitTargets.length === 1 &&
    claimQuota.systemdRunUnitTargets[0] === '--unit=' + unit && allStages && quotaOk;
  report.selfClaimConsistent = selfClaimConsistent;
  add('report-self-claim-consistent', selfClaimConsistent,
    selfClaimConsistent ? 'none' : 'self-reported status/quota differs from recomputation');

  let live = null;
  try { live = unit && UNIT_RE.test(unit) ? await probeUnit(unit, command) : null; }
  catch { live = null; }
  add('live-unit-absent', live?.loadState === 'not-found',
    live ? String(live.loadState) : 'probe unavailable');

  add('no-production-promotion', doc?.deploymentReady === false &&
    doc?.c1c4EvidenceClaimed !== true && doc?.status === 'verified' &&
    quota?.deploymentReady === false);

  const modes = await Promise.all([permissions(directory), permissions(path.join(directory, 'report.json')),
    permissions(base), permissions(path.join(base, QUOTA)),
    permissions(path.join(base, 'launch-owner.json')), permissions(path.join(base, 'launch-status.json')),
    permissions(path.join(base, 'ledger.json')), permissions(path.join(directory, 'role.json'))]);
  add('evidence-permissions', modes[0] === 0o700 && modes[1] === 0o600 && modes[2] === 0o700 &&
    modes.slice(3).every(m => m === 0o600), modes.join(','));

  report.recomputed = Object.freeze({
    unit, invocationId: identity?.invocationId ?? null, mainPid: identity?.mainPid ?? null,
    window: Object.freeze({ S: window?.S ?? null, deadlineWall: window?.deadlineWall ?? null,
      budgetMs: window?.budgetMs ?? null, safetyCapMs: window?.safetyCapMs ?? null }),
    quota: Object.freeze({ systemdRun: quotaLedger.systemdRun, help: quotaLedger.help,
      shows: quotaLedger.shows, stops: Object.freeze(quotaLedger.stops),
      forbidden: quotaLedger.forbidden, singleBoundStop: quotaLedger.singleBoundStop }),
    production: Object.freeze({ launchId: owner?.launchId ?? null,
      generationId: status?.generations?.worker ?? null,
      quotaUnit: quota?.unit ?? null, admitted: admissionClaimed }),
    privateRegistryCrossChecked: quotaOk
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
    }).catch(() => { process.stdout.write('ADAPTER_EVIDENCE_UNAVAILABLE\n'); process.exitCode = 2; });
  } else {
    process.stderr.write('OPTIONS_REFUSED\n');
    process.exitCode = 2;
  }
}

module.exports = { plan, verify, recomputeQuota, defaultProbeUnit, EVIDENCE, RUNNER,
  QUOTA, VERIFIED_STAGES };
