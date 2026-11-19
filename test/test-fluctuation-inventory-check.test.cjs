'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const check = require('../scripts/test-fluctuation-inventory-check.cjs');

const LOG = '/tmp/lb-fluctuation-fixture.log';
const script = path.resolve(__dirname, '../scripts/test-fluctuation-inventory-check.cjs');

function suiteLog(failures, totals = {}) {
  const lines = [];
  const emit = list => {
    for (const entry of list) {
      lines.push('✖ ' + entry.name + ' (12.5ms)', ...String(entry.body).split('\n'));
    }
  };
  emit(failures);
  lines.push('✖ failing tests:');
  emit(failures);
  const all = totals.tests === undefined ? failures.length + 7 : totals.tests;
  const fail = totals.fail === undefined ? failures.length : totals.fail;
  const pass = totals.pass === undefined ? all - fail : totals.pass;
  lines.push('ℹ tests ' + all, 'ℹ pass ' + pass, 'ℹ fail ' + fail,
    'ℹ cancelled 0', 'ℹ skipped 0', 'ℹ todo 0', 'ℹ duration_ms 1234.5');
  return lines.join('\n');
}
const verifyText = text => check.verify({ logPath: LOG, readText: async () => text });

test('the plan is read-only, unauthorized and never claims the suite passed', () => {
  const result = check.plan();
  assert.equal(result.evidence, 'test-fluctuation-inventory-check');
  assert.equal(result.status, 'plan');
  assert.equal(result.readOnly, true);
  assert.equal(result.reviewOnly, true);
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.deploymentReady, false);
  assert.equal(result.testsPassed, false);
  assert.equal(result.classificationIsNotAdmission, true);
  assert.equal(result.requiresIndependentRerun, true);
  assert.deepEqual(result.modes, ['--plan', '--inventory <absolute-log-file>']);
  assert.equal(result.rules.length, 5);
  assert.equal(result.gaps.length, 5);
  assert.equal(result.sideEffects.fileWrites, 0);
  assert.equal(result.sideEffects.testExecutions, 0);
  assert.deepEqual(result.sideEffects.externalCommands, []);
});

test('the classifier source has no writes, no child processes and no run or fix mode', async () => {
  const source = await fs.readFile(script, 'utf8');
  assert.doesNotMatch(source, /require\(['"]node:child_process['"]\)/);
  assert.doesNotMatch(source, /fs\.(?:write|mkdir|appendFile|unlink|rename|chmod|rm)\w*\b/);
  assert.match(source, /readOnly: true/);
  assert.match(source, /classificationIsNotAdmission: true/);
  assert.match(source, /testsPassed: false/);
  assert.doesNotMatch(source, /args\[0\] === '--run'/);
  assert.doesNotMatch(source, /args\[0\] === '--fix'/);
});

test('classify returns the highest-priority category supported by literal evidence', () => {
  assert.equal(check.classify('SAFE_DELETE_BULK_CONFIRM_REQUIRED ACQUIRE_UNVERIFIED').id,
    'environment-safe-delete');
  assert.equal(check.classify('ACQUIRE_UNVERIFIED LEDGER_OBSERVATION').id,
    'known-registration-race');
  assert.equal(check.classify('WORKER_EXIT_TIMEOUT').id, 'known-clock-drift');
  assert.equal(check.classify('ERR_ASSERTION false !== true').id, 'insufficient-diagnostics');
  assert.equal(check.classify('ERR_ASSERTION true !== false').id, 'unknown');
  assert.equal(check.classify('something entirely different').id, 'unknown');
});

test('the pre-existing CLI red is only recognized when its audit finding is present too', () => {
  const name = 'the CLI is read-only and refuses every option except --audit';
  assert.equal(check.classify(name + '\n  code: 1').id, 'unknown');
  assert.equal(check.classify(name + '\n  no-production-source-changes').id, 'known-cli-red');
});

test('parseFailures prefers the detailed failing-tests section and de-duplicates each case', () => {
  const lines = ['✖ slow case (12.5ms)', 'SUMMARY_WITHOUT_EVIDENCE', '✖ failing tests:',
    '✖ slow case (12.5ms)', 'AssertionError [ERR_ASSERTION]', 'false !== true',
    'ℹ tests 8', 'ℹ pass 7', 'ℹ fail 1'];
  const parsed = check.parseFailures(lines.join('\n'));
  assert.equal(parsed.failures.length, 1);
  assert.equal(parsed.failures[0].name, 'slow case');
  assert.equal(parsed.failures[0].atLine, 4);
  assert.equal(parsed.failures[0].category, 'insufficient-diagnostics');
  assert.equal(parsed.totals.tests, 8);
});

test('a fully evidenced log is classified but still never reported as passed', async () => {
  const result = await verifyText(suiteLog([
    { name: 'cleanup refused', body: 'Error: SAFE_DELETE_BULK_CONFIRM_REQUIRED count 505' },
    { name: 'audit cli', body: 'the CLI is read-only and refuses every option except --audit\nno-production-source-changes' },
    { name: 'registration', body: 'ACQUIRE_UNVERIFIED LEDGER_OBSERVATION' },
    { name: 'exit wait', body: 'WORKER_EXIT_TIMEOUT' }
  ]));
  assert.equal(result.status, 'classified');
  assert.equal(result.testsPassed, false);
  assert.equal(result.classificationIsNotAdmission, true);
  assert.equal(result.requiresIndependentRerun, true);
  assert.equal(result.failures.length, 4);
  assert.deepEqual(result.byCategory, { 'environment-safe-delete': 1, 'known-cli-red': 1,
    'known-registration-race': 1, 'known-clock-drift': 1 });
  assert.deepEqual(result.unexplainedFailures, []);
  assert.equal(result.admissionBoundary.deploymentReady, false);
  assert.equal(result.admissionBoundary.c1c4EvidenceClaimed, false);
  assert.equal(result.admissionBoundary.productionEntrySelected, false);
});

test('an unexplained failure forces needs-evidence instead of a green classification', async () => {
  const result = await verifyText(suiteLog([
    { name: 'cleanup refused', body: 'SAFE_DELETE_BULK_CONFIRM_REQUIRED' },
    { name: 'brand new regression', body: 'AssertionError: 1 !== 2' }
  ]));
  assert.equal(result.status, 'needs-evidence');
  assert.equal(result.testsPassed, false);
  assert.deepEqual(result.unexplainedFailures, ['brand new regression']);
  assert.equal(result.byCategory.unknown, 1);
});

test('a bare assertion diff is reported as insufficient diagnostics, not as an environment excuse', async () => {
  const result = await verifyText(suiteLog([
    { name: 'bare assertion', body: 'AssertionError [ERR_ASSERTION]\nfalse !== true' }
  ]));
  assert.equal(result.status, 'needs-evidence');
  assert.equal(result.byCategory['insufficient-diagnostics'], 1);
  assert.deepEqual(result.failures[0].signals, ['ERR_ASSERTION', 'false !== true']);
});

test('a truncated or edited log is refused because its totals do not describe the failures', async () => {
  for (const text of [
    '✖ one (1ms)\nSAFE_DELETE_BULK_CONFIRM_REQUIRED\nℹ tests 10\nℹ pass 8\nℹ fail 2',
    suiteLog([{ name: 'a', body: 'SAFE_DELETE_BULK_CONFIRM_REQUIRED' }], { tests: 3, pass: 3, fail: 1 }),
    '✖ one (1ms)\nSAFE_DELETE_BULK_CONFIRM_REQUIRED'
  ]) {
    const result = await verifyText(text);
    assert.equal(result.status, 'refused');
    assert.equal(result.testsPassed, false);
  }
});

test('empty, unreadable and non-absolute logs are refused without any side effect', async () => {
  assert.equal((await verifyText('')).status, 'refused');
  assert.equal((await verifyText('   \n')).status, 'refused');
  assert.equal((await verifyText(null)).status, 'refused');
  const unreadable = await check.verify({ logPath: LOG, readText: async () => { throw new Error('ENOENT'); } });
  assert.equal(unreadable.reason, 'INVENTORY_UNREADABLE');
  assert.equal((await check.verify({ logPath: 'relative.log' })).reason, 'INVENTORY_PATH_INVALID');
  assert.equal((await check.verify({})).reason, 'INVENTORY_PATH_INVALID');
});

test('the CLI exposes only --plan and one absolute --inventory path', async () => {
  assert.equal((await check.main([])).status, 'plan');
  assert.equal((await check.main(['--plan'])).status, 'plan');
  assert.equal((await check.main(['--run'])).reason, 'INVENTORY_OPTIONS_REFUSED');
  assert.equal((await check.main(['--fix', LOG])).reason, 'INVENTORY_OPTIONS_REFUSED');
  assert.equal((await check.main(['--inventory'])).reason, 'INVENTORY_OPTIONS_REFUSED');
  assert.equal((await check.main(['--inventory', LOG, 'extra'])).reason, 'INVENTORY_OPTIONS_REFUSED');
  assert.equal((await check.main(['--inventory', 'relative.log'])).reason, 'INVENTORY_PATH_INVALID');
  const inventory = await check.main(['--inventory', LOG]);
  assert.equal(inventory.status, 'refused');
  assert.equal(inventory.testsPassed, false);
});

test('every rule and gap is frozen and the boundary is repeated in every report', async () => {
  assert.equal(Object.isFrozen(check.RULES), true);
  assert.equal(Object.isFrozen(check.GAPS), true);
  for (const rule of check.RULES) assert.equal(Object.isFrozen(rule.signals), true);
  const result = await verifyText(suiteLog([
    { name: 'cleanup refused', body: 'SAFE_DELETE_BULK_CONFIRM_REQUIRED' }
  ]));
  assert.equal(result.gaps.length, 5);
  assert.match(result.gaps.join(' '), /never a pass/);
  assert.match(result.gaps.join(' '), /does not constitute C1-C4|never constitutes C1-C4|Classification never constitutes C1-C4/);
  assert.equal(result.sideEffects.fileWrites, 0);
  assert.equal(result.sideEffects.testExecutions, 0);
});
