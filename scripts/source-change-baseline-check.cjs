'use strict';
// M-P2-SOURCE-CHANGE-BASELINE-01. READ ONLY attribution for the seven production
// src/ edits (four historical authorized edits plus three from the user-authorized
// M-P2-ENTRY-WORKER-OPTIN-01 wiring batch). On 2026-11-19 the user LIFTED the
// standing ruling and allowed those edits to be committed. Nothing in this tool
// changes the audit rule: `no-production-source-changes` still reports
// `sourceChanges.length === 0`, so the red disappears only because the working
// tree becomes clean, never because a verdict was relaxed or a test was greened.
//
// The baseline is now a historical archive: it still attributes every new src/
// change to its documented batch and regression registration, and reports any
// unregistered change loudly. It does NOT change the audit verdict, does NOT pass
// any test, does NOT authorize any source change and does NOT constitute C1-C4
// acceptance.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const ROOT = path.resolve(__dirname, '..');

const EVIDENCE = 'source-change-baseline-check';
const PRIMARY_BATCH = 'M-P2-NATIVE-STARTUP-ABORT-01';
const WIRING_BATCH = 'M-P2-ENTRY-WORKER-OPTIN-01';
const AUDIT_CHECK = 'no-production-source-changes';
// Every entry must be backed by the "**本批修改**" list of that plan paragraph.
const BASELINE = Object.freeze([
  Object.freeze({ file: 'src/worker-native-startup-abort.cjs', batch: PRIMARY_BATCH,
    note: 'startup abort authority, double-clock window and evidence fields' }),
  Object.freeze({ file: 'src/worker-native-product.cjs', batch: PRIMARY_BATCH,
    note: 'releaseStartupAbort() / assertStartupHandoff() integration' }),
  Object.freeze({ file: 'src/worker-native-startup.cjs', batch: PRIMARY_BATCH,
    note: 'createNativeStartup() failure-path ReferenceError fix' }),
  Object.freeze({ file: 'src/worker-systemd.cjs', batch: PRIMARY_BATCH,
    note: 'error-code regex; later ALLOWED_REQUIRES and adapter contract refinements' }),
  Object.freeze({ file: 'src/worker-backend-optin.cjs', batch: WIRING_BATCH,
    note: 'new explicit opt-in resolver: flag/ACK/field validation, config projection' }),
  Object.freeze({ file: 'src/server.cjs', batch: WIRING_BATCH,
    note: 'start() accepts optional commandBackend; appOptions projection; public guard refusal' }),
  Object.freeze({ file: 'src/bridge.cjs', batch: WIRING_BATCH,
    note: 'runBridge()/CLI opt-in wiring; public modes refused; default path unchanged' })
]);
const LATER_BATCHES = Object.freeze([
  Object.freeze({ file: 'src/worker-systemd.cjs', batch: 'M-P2-NATIVE-STARTUP-ADAPTER-01',
    note: 'operation() error-code normalization regex' }),
  Object.freeze({ file: 'src/worker-systemd.cjs', batch: 'M-P2-NATIVE-REAL-UNIT-01',
    note: 'ALLOWED_REQUIRES allows the cgroup root slice on systemd v245' }),
  Object.freeze({ file: 'src/worker-systemd.cjs', batch: 'M-P2-NATIVE-STABILITY-01',
    note: 'classify disappearance after a positive proc stat as an incomplete read-only snapshot; no action retry or new budget' })
]);
// The standing ruling was lifted by the user on 2026-11-19. Every mark below must
// appear verbatim in PROJECT_PLAN.md; dropping any one makes the baseline refuse
// to attribute a working-tree change instead of silently assuming authorization.
const RULING_MARKS = Object.freeze(['用户已于 2026-11-19 解除既有裁定',
  '允许提交这 7 个 src/', '判定规则未改，红随提交自然消失']);
const RULING_LIFTED = true;
// productionEntryWired: the opt-in code path exists and is exercised by regression.
// productionEntrySelected: the running default is still ordinary Jobs; nothing is
// selected unless the operator sets LOCALBRIDGE_WORKER_BACKEND=1 with the exact ACK.
const BOUNDARY = Object.freeze({ admitted: false, deploymentReady: false,
  c1c4EvidenceClaimed: false, productionEntryWired: true, productionEntrySelected: false });

function plan() {
  return Object.freeze({ evidence: EVIDENCE, status: 'plan', readOnly: true, reviewOnly: true,
    executionAuthorized: false, attributedDoesNotMeanPass: true, attributionIsNotAdmission: true,
    doesNotChangeAuditVerdict: true, testsPassed: false, rulingLifted: RULING_LIFTED, ...BOUNDARY,
    usage: 'node scripts/source-change-baseline-check.cjs [--plan | --baseline]',
    note: 'Default --plan reads no working-tree state. --baseline is the only mode that reads git status and two repository documents; it never writes, never runs a Git mutation and never changes the audit verdict.',
    baseline: BASELINE, laterBatches: LATER_BATCHES, primaryBatch: PRIMARY_BATCH,
    auditCheck: AUDIT_CHECK, rulingMarks: RULING_MARKS,
    checks: Object.freeze(['git-status-read', 'plan-documents-read', 'registered-historical-changes',
      'plan-basis-present', 'check-list-registration', 'ruling-recorded', 'unregistered-changes-explicit']),
    forbidden: Object.freeze(['--run', '--fix', 'file writes', 'Git add/commit/push/reset/checkout',
      'systemctl stop/start/restart', 'systemd-run', 'config changes']),
    sideEffects: Object.freeze({ fileWrites: 0, gitMutations: 0, unitActions: 0,
      configWrites: 0, testExecutions: 0, externalCommands: Object.freeze(['git status --porcelain']) }) });
}

function refused(reason) {
  return Object.freeze({ evidence: EVIDENCE, status: 'refused', readOnly: true,
    doesNotChangeAuditVerdict: true, attributedDoesNotMeanPass: true,
    attributionIsNotAdmission: true, testsPassed: false, rulingLifted: RULING_LIFTED,
    reason, ...BOUNDARY,
    sourceChanges: Object.freeze([]), unregisteredChanges: Object.freeze([]) });
}

function parseSourceChanges(status) {
  return String(status).split(/\r?\n/).filter(line => line.trim()).map(line => {
    let target = line.slice(3).trim();
    if (target.includes(' -> ')) target = target.split(' -> ').pop().trim();
    return target;
  }).filter(target => target.startsWith('src/') && target.endsWith('.cjs'))
    .sort();
}

const defaultGitStatus = async () =>
  (await execute('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' })).stdout;

async function verify({ gitStatus = defaultGitStatus,
  readText = relative => fs.readFile(path.join(ROOT, relative), 'utf8') } = {}) {
  let status;
  try { status = await gitStatus(); } catch { return refused('GIT_STATUS_UNAVAILABLE'); }
  if (typeof status !== 'string') return refused('GIT_STATUS_INVALID');
  const read = async relative => { try { return await readText(relative); } catch { return null; } };
  const planText = await read('PROJECT_PLAN.md');
  const packageText = await read('package.json');
  if (!planText || !packageText) return refused('BASELINE_DOCUMENTS_UNAVAILABLE');
  const sourceChanges = parseSourceChanges(status);
  const rows = sourceChanges.map(file => {
    const entry = BASELINE.find(item => item.file === file);
    const planBasis = !!entry && planText.includes(entry.batch) && planText.includes(entry.file);
    const checkListed = packageText.includes('node --check ' + file);
    return Object.freeze({ file, batch: entry ? entry.batch : null,
      laterBatches: Object.freeze(LATER_BATCHES.filter(item => item.file === file)
        .map(item => item.batch)),
      registered: !!entry, planBasis, checkListed,
      status: entry && planBasis && checkListed ? 'registered' : 'unverified' });
  });
  const unregisteredChanges = rows.filter(row => row.status !== 'registered').map(row => row.file);
  const rulingRecorded = RULING_MARKS.every(mark => planText.includes(mark));
  const missingEvidence = [];
  for (const row of rows) {
    if (!row.registered) missingEvidence.push(row.file + ': no baseline entry');
    else {
      if (!row.planBasis) missingEvidence.push(row.file + ': plan basis missing');
      if (!row.checkListed) missingEvidence.push(row.file + ': check list registration missing');
    }
  }
  if (!rulingRecorded) missingEvidence.push('ruling record missing in PROJECT_PLAN.md');
  const baselineAbsent = BASELINE.map(item => item.file).filter(file => !sourceChanges.includes(file));
  const resultStatus = missingEvidence.length === 0 ? 'attributed' : 'unattributed';
  return Object.freeze({ evidence: EVIDENCE, status: resultStatus, readOnly: true, reviewOnly: true,
    doesNotChangeAuditVerdict: true, attributedDoesNotMeanPass: true,
    attributionIsNotAdmission: true, testsPassed: false, rulingLifted: RULING_LIFTED,
    auditCheck: AUDIT_CHECK, auditRedRemains: sourceChanges.length > 0,
    primaryBatch: PRIMARY_BATCH, rulingRecorded,
    sourceChangeCount: sourceChanges.length, sourceChanges: Object.freeze(sourceChanges),
    rows: Object.freeze(rows), unregisteredChanges: Object.freeze(unregisteredChanges),
    missingEvidence: Object.freeze(missingEvidence),
    baselineAbsentFromWorkingTree: Object.freeze(baselineAbsent),
    gaps: Object.freeze([
      'The standing ruling was lifted by the user on 2026-11-19: committing the seven registered src/ edits is now allowed.',
      'The audit verdict rule was NOT changed: no-production-source-changes turns green only when git status reports no src/ change.',
      'No Git mutation is performed by this tool; the commit is a separate, explicitly authorized action and pushing to origin is still unauthorized.',
      'A new or unregistered src/ change is reported as unattributed and must be explained before any further work.',
      'Attribution never constitutes C1-C4 acceptance; admitted=false, deploymentReady=false; the Worker path is wired but not selected by default.'
    ]),
    admissionBoundary: BOUNDARY,
    sideEffects: Object.freeze({ fileWrites: 0, gitMutations: 0, unitActions: 0,
      configWrites: 0, testExecutions: 0,
      externalCommands: Object.freeze(['git status --porcelain']) }) });
}

function main(args = process.argv.slice(2)) {
  if (args.length === 0 || (args.length === 1 && args[0] === '--plan')) return Promise.resolve(plan());
  if (args.length === 1 && args[0] === '--baseline') return verify();
  return Promise.resolve(refused('BASELINE_OPTIONS_REFUSED'));
}

if (require.main === module) {
  main().then(report => {
    console.log(JSON.stringify(report, null, 2));
    if (report.status === 'refused' || report.status === 'unattributed') process.exitCode = 2;
  }).catch(() => { console.error('SOURCE_CHANGE_BASELINE_UNAVAILABLE'); process.exitCode = 1; });
}

module.exports = { EVIDENCE, BASELINE, LATER_BATCHES, RULING_MARKS, RULING_LIFTED,
  PRIMARY_BATCH, WIRING_BATCH, AUDIT_CHECK, plan, refused, parseSourceChanges, verify, main };
