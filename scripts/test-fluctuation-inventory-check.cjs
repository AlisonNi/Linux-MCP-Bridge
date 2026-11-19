'use strict';
// M-P2-TEST-FLUCTUATION-CLOSURE-01. READ ONLY classifier for the default
// concurrent `npm test` log. Every batch records roughly ten red tests whose
// single-file reruns pass, but a prose note cannot be re-checked. This tool
// parses a saved log, groups every failed case by the evidence actually present
// in its diagnostic block, and reports what it CANNOT explain just as loudly
// as what it can.
//
// A classification is NOT a pass, NOT an admission decision and NOT permission
// to ignore a red test. `testsPassed` is always false and every known category
// still requires an independent single-file rerun. `status=needs-evidence`
// when any failure has no diagnostic evidence or no known category.
const fs = require('node:fs/promises');
const path = require('node:path');

const EVIDENCE = 'test-fluctuation-inventory-check';
const FAIL_LINE = /^✖ (.+?)(?: \((\d+(?:\.\d+)?)ms\))?$/;
const TOTAL_LINE = /^ℹ (tests|pass|fail|cancelled|skipped|todo|duration_ms)\s+([\d.]+)/;

// Ordered: the first rule whose evidence is present wins. A rule matches when
// ALL signals are present (requiresAll) or when ANY signal is present.
// Signals are literal substrings of the failure block, never guessed from a
// case name alone (except the one pre-existing CLI red, which additionally
// requires its audit finding to be present in the captured stdout).
const RULES = Object.freeze([
  Object.freeze({ id: 'environment-safe-delete', requiresAll: false,
    description: 'IDE-injected turn-scoped bulk delete guard (count>500) refused cleanup; not a product defect',
    signals: Object.freeze(['SAFE_DELETE_BULK_CONFIRM_REQUIRED',
      'TRIAL_CREDENTIAL_FILE_CLEANUP_UNVERIFIED', '"fixtureRemoved":false',
      '"credentialFileRemoved":false']) }),
  Object.freeze({ id: 'known-cli-red', requiresAll: true,
    description: 'pre-existing p2-consistency-audit CLI red caused by uncommitted src/ changes',
    signals: Object.freeze(['the CLI is read-only and refuses every option except --audit',
      'no-production-source-changes']) }),
  Object.freeze({ id: 'known-registration-race', requiresAll: false,
    description: 'documented conservative registration refusal under concurrent ledger observation',
    signals: Object.freeze(['ACQUIRE_UNVERIFIED', 'LEDGER_OBSERVATION',
      'PRIVATE_LEDGER_LINKS', 'CURRENT/IDENTITY']) }),
  Object.freeze({ id: 'known-clock-drift', requiresAll: false,
    description: 'wall-clock / child-process assembly timeout under concurrent full-suite load',
    signals: Object.freeze(['WORKER_EXIT_TIMEOUT', 'A44_CLOSE_TIMEOUT',
      'DIAGNOSTIC_EXIT_TIMEOUT', 'NATIVE_OWNER_TIMEOUT', 'OWNER_SETUP_TIMEOUT',
      'TimeoutError', 'the nominal 30-second window', 'must not renew the trial window']) }),
  Object.freeze({ id: 'insufficient-diagnostics', requiresAll: true,
    description: 'bare assertion diff with no diagnostic payload; cannot be classified from this log',
    signals: Object.freeze(['ERR_ASSERTION', 'false !== true']) })
]);

const GAPS = Object.freeze([
  'A red test in the default concurrent full suite is never a pass; every known category still requires an independent single-file or targeted rerun.',
  'SAFE_DELETE_BULK_CONFIRM_REQUIRED is an IDE turn-scoped delete guard, not a product failure; test code must not bypass it.',
  'The p2-consistency-audit CLI red is the pre-existing no-production-source-changes finding for uncommitted src/ files and stays red by the existing ruling.',
  'LEDGER_OBSERVATION / ACQUIRE_UNVERIFIED are the documented conservative v3/v4 registration refusals; the production semantics are unchanged.',
  'Classification never constitutes C1-C4 acceptance; admitted=false, deploymentReady=false and the production entry remains unwired.'
]);

function plan() {
  return Object.freeze({ evidence: EVIDENCE, status: 'plan', readOnly: true, reviewOnly: true,
    executionAuthorized: false, deploymentReady: false, testsPassed: false,
    classificationIsNotAdmission: true, requiresIndependentRerun: true,
    modes: Object.freeze(['--plan', '--inventory <absolute-log-file>']),
    rules: RULES.map(r => ({ id: r.id, requiresAll: r.requiresAll, signals: r.signals })),
    gaps: GAPS,
    sideEffects: Object.freeze({ fileWrites: 0, testExecutions: 0, unitActions: 0,
      configWrites: 0, gitMutations: 0, externalCommands: [] }) });
}

function refused(reason) {
  return Object.freeze({ evidence: EVIDENCE, status: 'refused', readOnly: true,
    reason, testsPassed: false, classificationIsNotAdmission: true,
    deploymentReady: false, failures: Object.freeze([]), unexplainedFailures: Object.freeze([]) });
}

function parseFailures(log) {
  const lines = String(log).split(/\r?\n/);
  const totals = {};
  for (const line of lines) {
    const match = TOTAL_LINE.exec(line);
    if (match) totals[match[1]] = Number(match[2]);
  }
  const allStarts = [];
  for (let i = 0; i < lines.length; i++) if (lines[i].startsWith('✖ ')) allStarts.push(i);
  // The spec reporter lists each failure twice: a one-line summary early on and
  // a full diagnostic under `failing tests:`. Prefer the detailed section so a
  // block never absorbs unrelated output from other test files.
  const detailAt = lines.findIndex(line => /^✖ failing tests:\s*$/.test(line));
  const starts = detailAt < 0 ? allStarts : allStarts.filter(i => i > detailAt);
  const blocks = new Map();
  for (let k = 0; k < starts.length; k++) {
    const from = starts[k], to = k + 1 < starts.length ? starts[k + 1] : lines.length;
    const match = FAIL_LINE.exec(lines[from].replace(/\r$/, ''));
    if (!match) continue;
    const name = match[1].trim();
    if (name === 'failing tests:') continue;
    const body = lines.slice(from, to).join('\n');
    const previous = blocks.get(name);
    if (!previous) blocks.set(name, { name, atLine: from + 1,
      elapsedMs: match[2] === undefined ? null : Number(match[2]), body });
    else if (body.length > previous.body.length) previous.body = body;
  }
  const failures = [...blocks.values()].map(block => {
    const result = classify(block.body);
    return { ...block, category: result.id, signals: result.signals };
  });
  return { totals, failures };
}

function classify(body) {
  const text = String(body);
  for (const rule of RULES) {
    const matched = rule.signals.filter(s => text.includes(s));
    if (rule.requiresAll ? matched.length === rule.signals.length : matched.length > 0)
      return Object.freeze({ id: rule.id, signals: Object.freeze(matched) });
  }
  return Object.freeze({ id: 'unknown', signals: Object.freeze([]) });
}

async function verify({ logPath, readText = file => fs.readFile(file, 'utf8') } = {}) {
  if (typeof logPath !== 'string' || !path.isAbsolute(logPath) || logPath.includes('\0'))
    return refused('INVENTORY_PATH_INVALID');
  let log;
  try { log = await readText(logPath); } catch { return refused('INVENTORY_UNREADABLE'); }
  if (typeof log !== 'string' || !log.trim()) return refused('INVENTORY_EMPTY');
  const { totals, failures } = parseFailures(log);
  if (!Number.isInteger(totals.tests) || !Number.isInteger(totals.pass) || !Number.isInteger(totals.fail))
    return refused('INVENTORY_TOTALS_MISSING');
  // A truncated or edited log must not be presented as a full-suite result.
  if (totals.tests !== totals.pass + totals.fail || totals.fail !== failures.length)
    return refused('INVENTORY_TOTALS_INCONSISTENT');
  const byCategory = {};
  for (const failure of failures) byCategory[failure.category] = (byCategory[failure.category] || 0) + 1;
  const unexplainedFailures = failures.filter(f => f.category === 'unknown' ||
    f.category === 'insufficient-diagnostics').map(f => f.name);
  const status = unexplainedFailures.length === 0 ? 'classified' : 'needs-evidence';
  return Object.freeze({ evidence: EVIDENCE, status, readOnly: true, reviewOnly: true,
    source: path.basename(logPath), totals: Object.freeze(totals),
    testsPassed: false, classificationIsNotAdmission: true, requiresIndependentRerun: true,
    failures: Object.freeze(failures.map(f => Object.freeze({ name: f.name, atLine: f.atLine,
      elapsedMs: f.elapsedMs, category: f.category, signals: f.signals }))),
    byCategory: Object.freeze(byCategory), unexplainedFailures: Object.freeze(unexplainedFailures),
    gaps: GAPS,
    admissionBoundary: Object.freeze({ admitted: false, deploymentReady: false,
      c1c4EvidenceClaimed: false, productionEntrySelected: false }),
    sideEffects: Object.freeze({ fileWrites: 0, testExecutions: 0, unitActions: 0,
      configWrites: 0, gitMutations: 0, externalCommands: [] }) });
}

function main(args = process.argv.slice(2)) {
  if (args.length === 0 || (args.length === 1 && args[0] === '--plan')) return Promise.resolve(plan());
  if (args.length === 2 && args[0] === '--inventory') return verify({ logPath: args[1] });
  return Promise.resolve(refused('INVENTORY_OPTIONS_REFUSED'));
}

if (require.main === module) {
  main().then(report => {
    console.log(JSON.stringify(report, null, 2));
    if (report.status === 'refused' || report.status === 'needs-evidence') process.exitCode = 2;
  }).catch(() => { console.error('TEST_FLUCTUATION_INVENTORY_UNAVAILABLE'); process.exitCode = 1; });
}

module.exports = { EVIDENCE, RULES, GAPS, plan, refused, parseFailures, classify, verify, main };
