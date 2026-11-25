'use strict';
// M-P2-NATIVE-EVIDENCE-INVENTORY-01. READ ONLY inventory of every native real
// run under the private state root. Multiple verified runs exist, but only two
// of them were ever independently reviewed; runner self-claims also disagree
// with the raw command ledger in at least one historical run. This tool scans
// all known runners, recomputes each quota from report.commands, re-invokes the
// existing dedicated reviewers where they exist, and reports the coverage and
// the outstanding gaps instead of hiding them behind a single green run.
//
// `status` describes whether the INVENTORY is trustworthy. Findings about
// individual runs live in `runs[].quotaDiscrepancies`, `runs[].review` and
// `coverage`; a clean inventory can legitimately report discrepancies.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const triple = require('./native-product-triple-evidence-check.cjs');
const absent = require('./native-startup-absent-target-evidence-check.cjs');
const windowReviewer = require('./native-startup-window-evidence-check.cjs');
const adapterReviewer = require('./native-startup-adapter-evidence-check.cjs');

const EVIDENCE = 'native-evidence-inventory-check';
const SYSTEMCTL = '/usr/bin/systemctl', SYSTEMD_RUN = '/usr/bin/systemd-run';
const BUSINESS_UNITS = Object.freeze(['localbridge.service', 'localbridge-tailscaled.service',
  'localbridge-worker-lab.service']);
const ISOLATED_UNIT_RE = /^(?:lb-sa-|lb-realpair-|localbridge-(?:worker|controller|guard)-v2-)[A-Za-z0-9-]+\.service$/;
const FORBIDDEN = /\b(pkill|kill)\b|daemon-reload|reset-failed|\blinger\b|set-property|\benable\b|\bdisable\b/;
const KNOWN = Object.freeze({
  'native-product-triple-real-check': Object.freeze({ kind: 'three-role-product',
    reviewer: 'native-product-triple-evidence-check.cjs' }),
  'native-startup-absent-target-real-check': Object.freeze({ kind: 'startup-absent-target',
    reviewer: 'native-startup-absent-target-evidence-check.cjs' }),
  'native-startup-window-real-check': Object.freeze({ kind: 'startup-window-upper-bound',
    reviewer: 'native-startup-window-evidence-check.cjs' }),
  'native-startup-adapter-real-unit-check': Object.freeze({ kind: 'startup-adapter-single-unit',
    reviewer: 'native-startup-adapter-evidence-check.cjs' })
});
const DEFAULT_REVIEWERS = Object.freeze({
  'native-product-triple-real-check': triple.verify,
  'native-startup-absent-target-real-check': absent.verify,
  'native-startup-window-real-check': windowReviewer.verify,
  'native-startup-adapter-real-unit-check': adapterReviewer.verify
});
const GAPS = Object.freeze([
  Object.freeze({ id: 'admitted-true-real-run', state: 'no-real-evidence', requiresAuthorization: true }),
  Object.freeze({ id: 'unit-retained-real-branch', state: 'no-real-evidence', outOfIsolationBoundary: true }),
  Object.freeze({ id: 'active-state-failed-real-branch', state: 'no-real-evidence', outOfIsolationBoundary: true }),
  Object.freeze({ id: 'generation-confusion-real-branch', state: 'no-real-evidence', outOfIsolationBoundary: true }),
  Object.freeze({ id: 'c1-c4-evidence', state: 'unassessed', requiresAuthorization: true }),
  Object.freeze({ id: 'production-entry-wiring', state: 'outside-inventory-scope', requiresAuthorization: true })
]);

function plan() {
  return Object.freeze({
    evidence: EVIDENCE, readOnly: true,
    usage: 'node scripts/native-evidence-inventory-check.cjs [--plan | --inventory <absolute-state-root>]',
    note: 'Default --plan reads no evidence. --inventory is the only mode that reads a directory; there is no --run, --fix or write mode. status describes the inventory, not the individual runs.',
    knownRunners: Object.freeze(Object.entries(KNOWN).map(([runner, meta]) =>
      Object.freeze({ runner, kind: meta.kind, reviewer: meta.reviewer }))),
    recomputedFrom: Object.freeze(['report.json', 'report.evidence', 'report.commands',
      'report.units / report.unit', 'report.actionQuota', 'report.verification',
      'report.deploymentReady', 'report.c1c4EvidenceClaimed', 'report.productOutcome']),
    checks: Object.freeze(['state-root-valid', 'evidence-directories-discovered', 'known-runners-only',
      'every-run-readable', 'isolated-unit-names', 'quota-recomputed-for-all-runs',
      'verified-runs-have-reviewer-or-gap', 'no-admission-claimed', 'no-c1c4-claimed',
      'deployment-ready-false', 'terminal-units-absent', 'evidence-permissions', 'gaps-explicit']),
    assertions: Object.freeze({ selfClaimsDistrusted: true, admissionMustBeFalse: true,
      quotaRecomputedFromCommands: true, dedicatedReviewersReused: true,
      c1c4EvidenceClaimed: false, deploymentReady: false, productionUnitsChanged: false }),
    gaps: GAPS,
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
  return Object.freeze({ unit, loadState: values.LoadState ?? null,
    activeState: values.ActiveState ?? null });
}

// Every creation, show and stop is recomputed from the raw command ledger;
// report.actionQuota is never an input, only a claim to be compared against.
function recomputeLedger(commands) {
  let systemdRun = 0, help = 0, shows = 0, forbidden = 0;
  const unitTargets = [], stopTargets = [];
  for (const c of commands) {
    const exe = c?.exe, argv = Array.isArray(c?.argv) ? c.argv : [];
    if (FORBIDDEN.test(argv.join(' '))) forbidden++;
    if (exe === SYSTEMD_RUN && argv.includes('--help')) { help++; continue; }
    if (exe === SYSTEMD_RUN) {
      const targets = argv.filter(a => a.startsWith('--unit='));
      if (targets.length) {
        systemdRun++;
        for (const t of targets) unitTargets.push(t.slice('--unit='.length));
      }
      continue;
    }
    if (exe === SYSTEMCTL && argv[1] === 'show') { shows++; continue; }
    if (argv.includes('stop')) stopTargets.push(argv[argv.length - 1]);
  }
  return { systemdRun, help, shows, forbidden, unitTargets, stopTargets };
}

function compareQuota(doc, ledger) {
  const q = doc?.actionQuota, out = [];
  if (!q || typeof q !== 'object') return out;
  const sameList = (a, b) => Array.isArray(a) && a.length === b.length &&
    JSON.stringify(a.map(String).sort()) === JSON.stringify(b.map(String).sort());
  const add = (field, claimed, recomputed) => out.push(Object.freeze({ field, claimed, recomputed }));
  if (q.stopCalls !== undefined && q.stopCalls !== ledger.stopTargets.length)
    add('stopCalls', q.stopCalls, ledger.stopTargets.length);
  if (Array.isArray(q.stopTargets) && !sameList(q.stopTargets, ledger.stopTargets))
    add('stopTargets', q.stopTargets, ledger.stopTargets);
  if (q.systemdRunCalls !== undefined && q.systemdRunCalls !== ledger.systemdRun)
    add('systemdRunCalls', q.systemdRunCalls, ledger.systemdRun);
  if (q.readonlyHelpCalls !== undefined && q.readonlyHelpCalls !== ledger.help)
    add('readonlyHelpCalls', q.readonlyHelpCalls, ledger.help);
  if (q.forbiddenCommands !== undefined && q.forbiddenCommands !== ledger.forbidden)
    add('forbiddenCommands', q.forbiddenCommands, ledger.forbidden);
  if (q.forbidden !== undefined && q.forbidden !== ledger.forbidden)
    add('forbidden', q.forbidden, ledger.forbidden);
  if (Array.isArray(q.systemdRunUnitTargets) &&
      !sameList(q.systemdRunUnitTargets.map(t => String(t).replace(/^--unit=/, '')), ledger.unitTargets))
    add('systemdRunUnitTargets', q.systemdRunUnitTargets, ledger.unitTargets);
  if (q.perUnit !== undefined && !sameList(Object.keys(q.perUnit), ledger.stopTargets))
    add('perUnit', Object.keys(q.perUnit), ledger.stopTargets);
  if (q.allowStop === true) add('allowStop', true, false);
  if (q.overQuota === true) add('overQuota', true, false);
  if (doc.verification?.actionQuotaOk === true && out.length)
    add('verification.actionQuotaOk', true, false);
  return out;
}

function unitNames(doc) {
  if (doc.units && typeof doc.units === 'object')
    return Object.values(doc.units).map(u => u?.unit).filter(x => typeof x === 'string');
  return typeof doc.unit === 'string' ? [doc.unit] : [];
}

async function inventory({ stateRoot, command = execute, probeUnit = defaultProbeUnit,
  reviewers = DEFAULT_REVIEWERS, now = Date.now } = {}) {
  const report = { evidence: EVIDENCE, stateRoot: stateRoot ?? null,
    at: new Date(now()).toISOString(), status: 'unverified', consistencyStatus: 'unknown',
    checks: [], runs: [], coverage: null, gaps: GAPS, reviewerGaps: [],
    ignoredDirectories: 0, readOnly: true, productionUnitsChanged: false,
    c1c4EvidenceClaimed: false, deploymentReady: false };
  const add = (name, passed, detail = null) => {
    report.checks.push({ name, passed: !!passed, ...(detail === null ? {} : { detail }) });
  };
  if (typeof stateRoot !== 'string' || !path.isAbsolute(stateRoot) ||
      path.normalize(stateRoot) !== stateRoot || stateRoot.includes('\0') ||
      stateRoot.split(path.sep).includes('..')) {
    add('state-root-valid', false, 'absolute normalized path required');
    return Object.freeze(report);
  }
  let rootStat;
  try { rootStat = await fs.lstat(stateRoot); } catch { rootStat = null; }
  if (!rootStat || !rootStat.isDirectory() || rootStat.isSymbolicLink()) {
    add('state-root-valid', false, 'private state root missing');
    return Object.freeze(report);
  }
  add('state-root-valid', true);

  const entries = await fs.readdir(stateRoot, { withFileTypes: true });
  const dirs = entries.filter(e => e.isDirectory() && !e.isSymbolicLink()).map(e => e.name).sort();
  const candidates = await Promise.all(dirs.map(async name => {
    const directory = path.join(stateRoot, name);
    const doc = await readJson(path.join(directory, 'report.json'));
    return { name, directory, doc };
  }));
  const known = [], unreadable = [];
  for (const c of candidates) {
    if (!c.doc) { report.ignoredDirectories++; continue; }
    if (!KNOWN[c.doc.evidence]) { report.ignoredDirectories++; continue; }
    known.push(c);
    if (!Array.isArray(c.doc?.commands)) unreadable.push(c.name);
  }
  add('evidence-directories-discovered', known.length > 0, String(known.length));
  add('known-runners-only', known.every(c => !!KNOWN[c.doc?.evidence]),
    report.ignoredDirectories + ' ignored');
  add('every-run-readable', unreadable.length === 0, unreadable.join(',') || 'none');

  const runs = [];
  for (const c of known) {
    const doc = c.doc || {}, ledger = recomputeLedger(Array.isArray(doc.commands) ? doc.commands : []);
    const quotaDiscrepancies = compareQuota(doc, ledger);
    const units = unitNames(doc);
    const meta = KNOWN[doc.evidence];
    let review = Object.freeze({ status: 'unavailable', reviewer: null, checksPassed: 0,
      checksTotal: 0, failed: [] });
    const reviewer = reviewers?.[doc.evidence];
    if (meta.reviewer && typeof reviewer === 'function') {
      try {
        const result = await reviewer({ directory: c.directory, command });
        const checks = Array.isArray(result?.checks) ? result.checks : [];
        review = Object.freeze({ status: String(result?.status ?? 'unverified'),
          reviewer: meta.reviewer, checksPassed: checks.filter(x => x.passed).length,
          checksTotal: checks.length, failed: checks.filter(x => !x.passed).map(x => x.name) });
      } catch (error) {
        review = Object.freeze({ status: 'review-error', reviewer: meta.reviewer,
          checksPassed: 0, checksTotal: 0, failed: [String(error?.message || 'review failed')] });
      }
    }
    let terminal = [];
    try {
      terminal = await Promise.all(units.map(unit => probeUnit(unit, command)));
    } catch { terminal = units.map(unit => ({ unit, loadState: 'probe-error', activeState: null })); }
    const modes = await Promise.all([permissions(c.directory), permissions(path.join(c.directory, 'report.json'))]);
    runs.push(Object.freeze({
      name: c.name, directory: c.directory, runner: doc.evidence, kind: meta.kind,
      reviewer: meta.reviewer, selfReportedStatus: String(doc.status ?? 'unknown'),
      units: Object.freeze(units), ledger: Object.freeze({ systemdRun: ledger.systemdRun,
        help: ledger.help, shows: ledger.shows, forbidden: ledger.forbidden,
        unitTargets: Object.freeze(ledger.unitTargets),
        stopTargets: Object.freeze(ledger.stopTargets) }),
      quotaDiscrepancies: Object.freeze(quotaDiscrepancies), review,
      admitted: doc.admitted === true || doc.productOutcome?.admitted === true,
      deploymentReady: doc.deploymentReady === true,
      c1c4EvidenceClaimed: doc.c1c4EvidenceClaimed === true,
      terminal: Object.freeze(terminal.map(t => Object.freeze({ unit: t?.unit ?? null,
        loadState: t?.loadState ?? null }))),
      permissions: Object.freeze({ directory: modes[0], report: modes[1] })
    }));
  }
  report.runs = Object.freeze(runs);

  const allUnits = runs.flatMap(r => [...r.units, ...r.ledger.unitTargets, ...r.ledger.stopTargets]);
  const isolated = allUnits.every(u => typeof u === 'string' && ISOLATED_UNIT_RE.test(u) &&
    !BUSINESS_UNITS.includes(u));
  add('isolated-unit-names', isolated, String(allUnits.length) + ' unit references');
  add('quota-recomputed-for-all-runs', runs.every(r => r.ledger && Array.isArray(r.ledger.stopTargets)),
    String(runs.length) + ' ledgers');

  const reviewerGaps = [...new Set(runs.filter(r => !r.reviewer).map(r => r.runner))].sort();
  report.reviewerGaps = Object.freeze(reviewerGaps);
  const verifiedCovered = runs.filter(r => r.selfReportedStatus === 'verified')
    .every(r => !!r.reviewer || reviewerGaps.includes(r.runner));
  add('verified-runs-have-reviewer-or-gap', verifiedCovered, reviewerGaps.join(',') || 'none');

  // Derive evidence availability from THIS inventory, never a stale global gap.
  // Evidence obtained is not acceptance, admission, or a claim of C1-C4 completion.
  report.gaps = Object.freeze(GAPS.map(gap => gap.id === 'c1-c4-evidence'
    ? Object.freeze({ ...gap, state: runs.some(r => r.kind === 'three-role-product' &&
      r.review.status === 'verified' && !r.admitted && !r.deploymentReady && !r.c1c4EvidenceClaimed &&
      r.quotaDiscrepancies.length === 0) ? 'evidence-obtained-not-accepted' : 'not-obtained-in-scanned-root' })
    : gap));
  const admissionClaimed = runs.some(r => r.admitted);
  add('no-admission-claimed', !admissionClaimed);
  add('no-c1c4-claimed', !runs.some(r => r.c1c4EvidenceClaimed));
  add('deployment-ready-false', !runs.some(r => r.deploymentReady));
  add('terminal-units-absent', runs.every(r => r.terminal.every(t => t.loadState === 'not-found')),
    String(runs.flatMap(r => r.terminal).filter(t => t.loadState !== 'not-found').length) + ' not collected');
  add('evidence-permissions', runs.every(r => r.permissions.directory === 0o700 &&
    r.permissions.report === 0o600));
  add('gaps-explicit', GAPS.length >= 6 && GAPS.every(g => typeof g.id === 'string') &&
    ['admitted-true-real-run', 'unit-retained-real-branch', 'active-state-failed-real-branch',
      'generation-confusion-real-branch', 'c1-c4-evidence', 'production-entry-wiring']
      .every(id => GAPS.some(g => g.id === id)));

  const quotaDiscrepancies = runs.filter(r => r.quotaDiscrepancies.length > 0).length;
  const selfReportedVerifiedButReviewFailed = runs.filter(r =>
    r.selfReportedStatus === 'verified' && r.review.status !== 'verified' &&
    r.review.status !== 'unavailable').length;
  const selfReportedVerifiedWithoutReviewer = runs.filter(r =>
    r.selfReportedStatus === 'verified' && r.review.status === 'unavailable').length;
  report.coverage = Object.freeze({
    totalRuns: runs.length,
    selfReportedVerified: runs.filter(r => r.selfReportedStatus === 'verified').length,
    independentlyVerified: runs.filter(r => r.review.status === 'verified').length,
    selfReportedVerifiedButReviewFailed, selfReportedVerifiedWithoutReviewer,
    reviewUnavailable: runs.filter(r => r.review.status === 'unavailable').length,
    quotaDiscrepancies,
    byKind: Object.freeze(Object.values(KNOWN).map(meta => {
      const rows = runs.filter(r => r.kind === meta.kind);
      return Object.freeze({ kind: meta.kind, reviewer: meta.reviewer, runs: rows.length,
        independentlyVerified: rows.filter(r => r.review.status === 'verified').length,
        reviewUnavailable: rows.filter(r => r.review.status === 'unavailable').length,
        discrepancies: rows.filter(r => r.quotaDiscrepancies.length > 0 ||
          r.review.status === 'unverified' || r.review.status === 'review-error').length });
    }))
  });
  report.consistencyStatus = quotaDiscrepancies || selfReportedVerifiedButReviewFailed ||
    selfReportedVerifiedWithoutReviewer ? 'discrepancies-found' : 'clean';
  report.status = admissionClaimed ? 'refused' :
    report.checks.every(c => c.passed) ? 'verified' : 'unverified';
  return Object.freeze(report);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 0 || (args.length === 1 && args[0] === '--plan')) {
    process.stdout.write(JSON.stringify(plan(), null, 2) + '\n');
  } else if (args.length === 2 && args[0] === '--inventory') {
    inventory({ stateRoot: args[1] }).then(result => {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
      if (result.status !== 'verified') process.exitCode = 1;
    }).catch(() => { process.stdout.write('NATIVE_EVIDENCE_INVENTORY_UNAVAILABLE\n'); process.exitCode = 2; });
  } else {
    process.stderr.write('OPTIONS_REFUSED\n');
    process.exitCode = 2;
  }
}

module.exports = { plan, inventory, recomputeLedger, compareQuota, defaultProbeUnit,
  EVIDENCE, KNOWN, GAPS, BUSINESS_UNITS, ISOLATED_UNIT_RE };
