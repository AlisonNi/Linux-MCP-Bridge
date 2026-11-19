'use strict';
// M-P2-NATIVE-PRODUCT-TRIPLE-EVIDENCE-01. READ ONLY independent recomputation of
// the real three-role run's evidence. The runner judges itself (report.verification,
// report.actionQuota); a previous real run even reported verified while its quota
// list silently missed the two E2 stopTerminal submissions. This verifier never
// trusts those self claims: it rebuilds them from report.json, report.commands and
// the private production evidence files, then cross-checks the two views.
// No file writes, no unit actions, no service/config/Git mutations.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);

const EVIDENCE = 'native-product-triple-evidence-check';
const ROLES = Object.freeze(['worker', 'controller', 'guard']);
const SYSTEMCTL = '/usr/bin/systemctl';
const FILES = Object.freeze({
  startup: 'native-startup-result.json', product: 'native-product-v1.json',
  registration: 'native-registration-result.json', readiness: 'native-worker-readiness.json',
  terminal: 'terminal-closed-v1.json'
});
const PERMISSION_FILES = Object.freeze([FILES.startup, FILES.product, FILES.terminal]);
const VERIFICATION_KEYS = Object.freeze(['preflightPassed', 'threeUnitsAllocated', 'identityVerified',
  'e2Formed', 'terminalClosed', 'unitsCollected', 'groupsEmpty', 'noResidualPids', 'actionQuotaOk']);
const FORBIDDEN = /\b(pkill|kill)\b|daemon-reload|reset-failed|\blinger\b|set-property|\benable\b|\bdisable\b/;
const HEX32 = /^[a-f0-9]{32}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const sorted = values => [...values].sort();

function plan() {
  return Object.freeze({
    evidence: EVIDENCE, readOnly: true,
    usage: 'node scripts/native-product-triple-evidence-check.cjs [--plan | --verify <absolute-run-directory>]',
    note: 'Default --plan reads no evidence. --verify is the only mode that reads a directory; there is no --run, --fix or write mode.',
    recomputedFrom: Object.freeze(['report.json', 'report.commands', 'report.stages/terminal-observation',
      'r/' + FILES.startup, 'r/' + FILES.product, 'r/' + FILES.registration,
      'r/' + FILES.readiness, 'r/' + FILES.terminal]),
    checks: Object.freeze(['directory-valid', 'evidence-files-present', 'report-shape',
      'three-units-allocated', 'identity-three-distinct', 'identity-snapshots-consistent',
      'guard-notify', 'startup-verified', 'registration-verified', 'product-manifest',
      'worker-readiness', 'terminal-closed', 'admission-not-claimed', 'action-quota-recomputed',
      'report-self-claim-consistent', 'terminal-observation', 'live-units-absent',
      'no-production-promotion', 'evidence-permissions']),
    assertions: Object.freeze({ selfClaimsDistrusted: true, quotaRecomputedFromCommands: true,
      crossCheckedWithPrivateEvidence: true, admissionMustBeFalse: true,
      c1c4EvidenceClaimed: false, deploymentReady: false, productionUnitsChanged: false }),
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

// The only external command: an explicit readonly show for the three run units.
async function defaultProbeUnits(units, command) {
  const observed = {};
  for (const unit of units) {
    const answer = await command(SYSTEMCTL, ['--user', 'show', unit, '-p', 'LoadState',
      '-p', 'ActiveState', '--no-pager'], { timeout: 5000, maxBuffer: 4096, encoding: 'utf8' });
    const values = {};
    for (const line of String(answer?.stdout || '').split('\n')) {
      const i = line.indexOf('=');
      if (i > 0) values[line.slice(0, i)] = line.slice(i + 1);
    }
    observed[unit] = { loadState: values.LoadState ?? null, activeState: values.ActiveState ?? null };
  }
  return observed;
}

function recomputeQuota(commands, units) {
  const known = new Set(units), stopTargets = [], unknownTargets = []; let forbidden = 0;
  for (const c of commands) {
    const argv = Array.isArray(c.argv) ? c.argv : [];
    if (FORBIDDEN.test(argv.join(' '))) forbidden++;
    if (!argv.includes('stop')) continue;
    const target = argv[argv.length - 1];
    if (known.has(target)) stopTargets.push(target);
    else unknownTargets.push(target);
  }
  const perUnit = {};
  for (const unit of stopTargets) perUnit[unit] = (perUnit[unit] || 0) + 1;
  return { stopTargets, perUnit, unknownTargets, forbidden,
    overQuota: Object.values(perUnit).some(n => n > 1) };
}

async function verify({ directory, command = execute, probeUnits = defaultProbeUnits, now = Date.now } = {}) {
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
  const load = async name => readJson(path.join(base, name));
  const doc = await readJson(path.join(directory, 'report.json'));
  const [startup, product, registration, readiness, terminal] = await Promise.all([
    load(FILES.startup), load(FILES.product), load(FILES.registration),
    load(FILES.readiness), load(FILES.terminal)
  ]);
  const docs = { startup, product, registration, readiness, terminal };
  add('evidence-files-present', !!doc && Object.values(docs).every(Boolean),
    Object.entries(docs).filter(([, v]) => !v).map(([k]) => k).join(',') || (doc ? 'none' : 'report.json'));

  const units = doc?.units || null;
  const unitNames = units ? ROLES.map(r => units[r]?.unit).filter(Boolean) : [];
  const shapeOk = !!doc && doc.evidence === 'native-product-triple-real-check' &&
    doc.status === 'verified' && doc.deploymentReady === false && doc.c1c4EvidenceClaimed === false &&
    Number.isFinite(doc.elapsedMs) && Array.isArray(doc.commands) && Array.isArray(doc.stages);
  add('report-shape', shapeOk, doc ? doc.status : 'report.json missing');

  const threeUnits = !!units && ROLES.every(r => units[r]?.state === 'bound' &&
    typeof units[r].unit === 'string' && units[r].unit.startsWith('localbridge-' + r + '-v2-')) &&
    new Set(unitNames).size === ROLES.length && unitNames.length === ROLES.length;
  add('three-units-allocated', threeUnits, unitNames.join(','));

  const identity = doc?.identity || null, snapshots = doc?.identitySnapshots || null;
  const ids = identity ? ROLES.map(r => identity[r]?.invocationId) : [];
  const pids = identity ? ROLES.map(r => identity[r]?.mainPid) : [];
  const groups = identity ? ROLES.map(r => identity[r]?.controlGroup) : [];
  const identityOk = !!identity && ROLES.every(r => HEX32.test(identity[r]?.invocationId || '') &&
    Number.isSafeInteger(identity[r]?.mainPid) && identity[r].mainPid > 0 &&
    typeof identity[r].controlGroup === 'string' && identity[r].controlGroup.startsWith('/')) &&
    new Set(ids).size === ROLES.length && new Set(pids).size === ROLES.length &&
    new Set(groups).size === ROLES.length &&
    groups.every((g, i) => groups.every((h, j) => i === j || (!g.startsWith(h + '/') && !h.startsWith(g + '/'))));
  add('identity-three-distinct', identityOk, ids.join(','));
  const snapshotOk = !!snapshots && ROLES.every(r => snapshots[r]?.mainPid === String(pids[ROLES.indexOf(r)]) &&
    snapshots[r]?.invocationId === ids[ROLES.indexOf(r)]);
  add('identity-snapshots-consistent', snapshotOk);

  const guardOk = !!identity && identity.guard?.type === 'notify' && identity.guard?.notifyAccess === 'main' &&
    ['standby', 'running'].includes(identity.guard?.phase) &&
    ['worker', 'controller'].every(r => identity[r]?.type === 'exec' && identity[r]?.notifyAccess === 'none');
  add('guard-notify', guardOk, identity?.guard?.phase ?? null);

  const startupOk = !!startup && startup.status === 'verified' && startup.startupRegisteredVerified === true &&
    JSON.stringify(startup.attempted) === JSON.stringify(ROLES) &&
    ROLES.every(r => startup.queueAcknowledged?.[r] === true && startup.bound?.[r] === true) &&
    typeof startup.registrationId === 'string' && startup.registrationId.length > 0;
  add('startup-verified', startupOk, startup?.status ?? null);

  const registrationOk = !!registration && registration.status === 'verified' &&
    registration.registrationVerified === true &&
    ['controller', 'guard'].every(r => registration.prepared?.[r] === true && registration.finished?.[r] === true) &&
    registration.controllerAdmitted === false &&
    (!startup || startup.registrationId === registration.registrationId);
  add('registration-verified', registrationOk, registration?.status ?? null);

  const manifestOk = !!product && product.mode === 'native-product-v1' &&
    product.cleanupMs === 60000 && !!product.generations &&
    ROLES.every(r => UUID.test(product.generations[r] || '') && product.generations[r] === units?.[r]?.generationId) &&
    new Set(ROLES.map(r => product.generations[r])).size === ROLES.length &&
    typeof product.transportDirectory === 'string' && product.transportDirectory === doc?.wiring?.transportDirectory;
  add('product-manifest', manifestOk);

  const readinessOk = !!readiness && readiness.workerReadinessVerified === true &&
    readiness.unit === units?.worker?.unit && readiness.invocationId === identity?.worker?.invocationId;
  add('worker-readiness', readinessOk);

  const reportedTerminal = doc?.terminal?.terminal || null;
  const terminalSame = !!reportedTerminal && !!terminal &&
    ['executionId', 'eventId', 'requestHash'].every(k => reportedTerminal[k] === terminal[k]);
  const terminalOk = terminalSame && terminal.status === 'stopped' && terminal.notifyAttempted === true &&
    terminal.readyObserved === true && terminal.controllerExitVerified === true &&
    terminal.workerExitVerified === true && terminal.guardExitVerified === true &&
    terminal.verified === true && terminal.released === true && doc.terminal.phase === 'closed';
  add('terminal-closed', terminalOk, terminalSame ? terminal.status : 'report/private terminal mismatch');

  const admissionClaimed = reportedTerminal?.admitted === true || terminal?.admitted === true ||
    registration?.controllerAdmitted === true;
  report.admissionClaimed = admissionClaimed;
  const admissionOk = !admissionClaimed && reportedTerminal?.evidence === 'native-adapter-local-unaccepted' &&
    terminal?.deploymentReady === false && doc?.c1c4EvidenceClaimed === false;
  add('admission-not-claimed', admissionOk, reportedTerminal?.evidence ?? null);

  const quota = recomputeQuota(Array.isArray(doc?.commands) ? doc.commands : [], unitNames);
  const quotaOk = quota.forbidden === 0 && quota.unknownTargets.length === 0 && !quota.overQuota &&
    quota.stopTargets.length === 2 &&
    quota.perUnit[units?.controller?.unit] === 1 && quota.perUnit[units?.worker?.unit] === 1 &&
    quota.perUnit[units?.guard?.unit] === undefined;
  add('action-quota-recomputed', quotaOk, JSON.stringify(quota.perUnit));

  const selfClaimConsistent = !!doc?.verification &&
    Object.keys(doc.verification).length === VERIFICATION_KEYS.length &&
    VERIFICATION_KEYS.every(k => doc.verification[k] === true) &&
    !!doc?.actionQuota && doc.actionQuota.forbidden === 0 && doc.actionQuota.overQuota === false &&
    doc.actionQuota.allowStop === false &&
    JSON.stringify(sorted(doc.actionQuota.stopTargets || [])) === JSON.stringify(sorted(quota.stopTargets)) &&
    JSON.stringify(sorted(Object.keys(doc.actionQuota.perUnit || {}))) === JSON.stringify(sorted(Object.keys(quota.perUnit)));
  report.selfClaimConsistent = selfClaimConsistent;
  add('report-self-claim-consistent', selfClaimConsistent,
    selfClaimConsistent ? 'none' : 'self-reported verification/quota differs from recomputation');

  const terminalStage = (doc?.stages || []).find(s => s.name === 'terminal-observation');
  const final = terminalStage?.value || null;
  const observationOk = terminalStage?.status === 'verified' && !!final &&
    ROLES.every(r => final.units?.[r]?.loadState === 'not-found') &&
    ROLES.every(r => !final.groups?.[r]?.present || !final.groups?.[r]?.procs) &&
    ROLES.every(r => final.pids?.[r] === false);
  add('terminal-observation', observationOk);

  let live = null;
  try { live = unitNames.length === ROLES.length ? await probeUnits(unitNames, command) : null; }
  catch { live = null; }
  const liveOk = !!live && unitNames.every(u => live[u]?.loadState === 'not-found');
  add('live-units-absent', liveOk, live ? unitNames.map(u => u + '=' + live[u]?.loadState).join(',') : 'probe unavailable');

  const promotionOk = doc?.wiring?.allowStop === false && doc?.wiring?.nativeProduct === true &&
    doc?.wiring?.stagedGuardPolicy === true && doc?.deploymentReady === false &&
    doc?.c1c4EvidenceClaimed === false && doc?.status === 'verified';
  add('no-production-promotion', promotionOk);

  const modes = await Promise.all([permissions(path.join(directory, 'report.json')),
    permissions(base), ...PERMISSION_FILES.map(f => permissions(path.join(base, f)))]);
  add('evidence-permissions', modes[0] === 0o600 && modes[1] === 0o700 && modes.slice(2).every(m => m === 0o600),
    modes.join(','));

  report.recomputed = Object.freeze({ units: unitNames, identity: { invocationIds: ids, mainPids: pids },
    quota: Object.freeze({ stopTargets: quota.stopTargets, perUnit: quota.perUnit,
      forbidden: quota.forbidden, overQuota: quota.overQuota }),
    terminal: Object.freeze({ readyObserved: terminal?.readyObserved === true,
      verified: terminal?.verified === true, released: terminal?.released === true,
      admitted: admissionClaimed, evidence: terminal?.evidence ?? null }) });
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
    }).catch(() => { process.stdout.write('EVIDENCE_CHECK_UNAVAILABLE\n'); process.exitCode = 2; });
  } else {
    process.stderr.write('OPTIONS_REFUSED\n');
    process.exitCode = 2;
  }
}

module.exports = { plan, verify, recomputeQuota, defaultProbeUnits, EVIDENCE, ROLES, FILES, VERIFICATION_KEYS };
