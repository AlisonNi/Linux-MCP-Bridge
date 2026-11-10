'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { promisify } = require('node:util'), exec = promisify(require('node:child_process').execFile);
const { terminalFailureDiagnostic: classify, terminalFailureSchema, createTerminalRefusalReporter, PREFIX } = require('../src/worker-terminal-diagnostics.cjs');
for (const [code, reason] of [['WORKER_TERMINAL_READY_UNVERIFIED', 'READY_UNVERIFIED'], ['WORKER_TERMINAL_IDENTITY_CHANGED', 'IDENTITY_CHANGED'],
  ['WORKER_TERMINAL_TIMEOUT', 'TIMEOUT'], ['ENOENT', 'MISSING'], ['EEXIST', 'EXCLUSIVE_CONFLICT'], ['ECONNRESET', 'CONNECTION_LOST'], ['SECRET', 'OTHER']])
  test(`terminal diagnostics: ${code === 'SECRET' ? 'unknown' : code} maps only to the fixed classification`, () => {
    const d = classify({ code, message: 'SECRET /private/path?token=SECRET' }); assert.equal(d.reason, reason);
    assert.equal(terminalFailureSchema.safeParse(d).success, true); assert.ok(Object.isFrozen(d)); assert.ok(!JSON.stringify(d).includes('SECRET'));
  });
test('terminal diagnostics: original private-state cause retains only known kind/check, without mutable aliases', () => {
  const error = { code: 'WORKER_V2_PRIVATE_STATE_INVALID', privateState: { kind: 'LEASE', check: 'JSON', secret: 'SECRET' } };
  const d = classify(error); error.privateState.kind = 'SECRET';
  assert.deepEqual(d, { version: 1, reason: 'PRIVATE_STATE_INVALID', privateState: { kind: 'LEASE', check: 'JSON' } });
  assert.ok(Object.isFrozen(d.privateState)); assert.equal(classify(new SyntaxError('SECRET')).reason, 'INVALID_JSON');
  assert.equal(classify({ code: 'WORKER_V2_PRIVATE_STATE_INVALID', privateState: { kind: 'SECRET', check: 'JSON' } }).privateState, undefined);
});
test('terminal diagnostics: getters and thrown values never bypass filtering or leak after validation', () => {
  let codes = 0, kinds = 0, checks = 0;
  const d = classify({ get code() { return ++codes === 1 ? 'WORKER_V2_PRIVATE_STATE_INVALID' : 'SECRET'; },
    privateState: { get kind() { return ++kinds === 1 ? 'LEASE' : 'SECRET'; }, get check() { return ++checks === 1 ? 'JSON' : 'SECRET'; } } });
  assert.deepEqual(d.privateState, { kind: 'LEASE', check: 'JSON' }); assert.equal(codes, 1); assert.equal(kinds, 1); assert.equal(checks, 1);
  for (const e of [null, undefined, {}, { get code() { throw new Error('SECRET'); } }]) assert.equal(classify(e).reason, 'OTHER');
  assert.equal(terminalFailureSchema.safeParse({ version: 1, reason: 'OTHER', privateState: { kind: 'LEASE', check: 'JSON' } }).success, false);
  assert.equal(terminalFailureSchema.safeParse({ version: 1, reason: 'OTHER', path: 'SECRET' }).success, false);
});
test('terminal diagnostics: reporting is one-shot, bounded, and callback failures cannot interrupt cleanup', async () => {
  const lines = [], messages = [];
  const reporter = createTerminalRefusalReporter('guard', { write: line => { lines.push(line); return Promise.reject(new Error('SECRET')); },
    onRefusal: record => { messages.push(record); throw new Error('SECRET'); } });
  assert.equal(reporter.report('arbitrary', {}), null);
  const d = reporter.report('poll', { code: 'WORKER_V2_PRIVATE_STATE_INVALID', privateState: { kind: 'LEASE', check: 'JSON' } });
  assert.equal(reporter.report('poll', new Error('SECRET')), null); await new Promise(resolve => setImmediate(resolve));
  assert.equal(lines.length, 1); assert.equal(messages.length, 1); assert.ok(Buffer.byteLength(lines[0]) < 512);
  assert.ok(lines[0].startsWith(PREFIX)); assert.ok(!lines[0].includes('SECRET')); assert.ok(Object.isFrozen(d));
  assert.deepEqual(JSON.parse(lines[0].slice(PREFIX.length)), d);
});
test('terminal diagnostics: a closed stderr cannot become an uncaught error or prevent subsequent cleanup', async () => {
  const script = "process.stderr.write('');require('node:fs').closeSync(2);require('./src/worker-terminal-diagnostics.cjs').createTerminalRefusalReporter('guard').report('poll',new Error('SECRET'));setTimeout(()=>console.log('CLEANUP_REACHED'),50);";
  const r = await exec(process.execPath, ['-e', script], { cwd: require('node:path').resolve(__dirname, '..'), timeout: 5000 });
  assert.equal(r.stdout.trim(), 'CLEANUP_REACHED'); assert.equal(r.stderr, '');
});
