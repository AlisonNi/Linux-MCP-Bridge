'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { createControlRefusalReporter, parseControlRefusal, registrationFailureDiagnostic } = require('../src/worker-control-diagnostics.cjs');
const { collectControlRefusal } = require('./fixtures/worker-control-diagnostics.cjs');
test('control diagnostics: one fixed report drops private messages, stack, extra codes and repeated failures', () => {
  const lines = [], reporter = createControlRefusalReporter('guard', line => lines.push(line));
  reporter.report('poll', 'paused', Object.assign(new Error('secret-token /home/private'), { code: 'WORKER_PAUSED_LEDGER_REOPEN_LIMIT', secret: 'secret-token' }));
  reporter.report('timer', 'registered', new Error('later secret-token'));
  assert.equal(lines.length, 1); assert.ok(Buffer.byteLength(lines[0]) < 512);
  assert.deepEqual(parseControlRefusal(lines[0].trim()), { version: 1, role: 'guard', stage: 'poll', phase: 'paused', reason: 'LEDGER_REOPEN_LIMIT' });
  assert.ok(!lines[0].includes('secret')); assert.ok(!lines[0].includes('/home')); assert.ok(!lines[0].includes('WORKER_PAUSED'));
});
test('control diagnostics: unknown and hostile exceptions never escape or become arbitrary output', () => {
  for (const error of [null, 'secret-token', { code: 'secret-token' }, { get code() { throw new Error('secret-token'); } }]) {
    let line; const report = createControlRefusalReporter('controller', value => { line = value; });
    assert.doesNotThrow(() => report.report('secret-token', 'secret-token', error));
    assert.equal(parseControlRefusal(line.trim()).reason, 'OTHER'); assert.ok(!line.includes('secret-token'));
  }
});
test('control diagnostics: broken output stays best-effort and does not throw or retry', () => {
  let calls = 0; const reporter = createControlRefusalReporter('controller', () => { calls++; throw new Error('OUTPUT_CLOSED'); });
  assert.doesNotThrow(() => reporter.report('startup', 'inactive', new Error('PRIVATE')));
  reporter.report('poll', 'paused', new Error('PRIVATE')); assert.equal(calls, 1);
});
test('control diagnostics: bounded collector accepts chunked records, ignores private stderr and never retains oversized input', () => {
  const stream = new PassThrough(), read = collectControlRefusal(stream);
  const lines = []; createControlRefusalReporter('guard', x => lines.push(x)).report('timer', 'paused', { code: 'WORKER_REGISTRATION_CLOCK_BUDGET' });
  stream.write('secret-token stderr\n'); stream.write(lines[0].slice(0, 12)); stream.write(lines[0].slice(12));
  assert.equal(read().reason, 'CLOCK_BUDGET'); stream.end('secret-token'); assert.ok(!JSON.stringify(read()).includes('secret'));
  const large = new PassThrough(), none = collectControlRefusal(large); large.write(Buffer.alloc(5000, 'x')); large.end(lines[0]); assert.equal(none(), null);
});
test('control diagnostics: parser rejects untrusted values, extra fields, oversized and non-record JSON', () => {
  for (const value of ['null', '[]', '{"version":1,"token":"secret"}', 'x'.repeat(1000)]) assert.equal(parseControlRefusal('LB_CONTROL_REFUSAL ' + value), null);
  assert.throws(() => createControlRefusalReporter('secret-token'), /OPTIONS_INVALID/);
});

test('control diagnostics: paused status failures retain fixed safe reasons', () => {
  for (const [code, reason] of Object.entries({ WORKER_PAUSED_STATE_SHARED_REOPEN_LIMIT: 'SHARED_REOPEN_LIMIT',
    WORKER_PAUSED_LEDGER_SHARED_REOPEN_LIMIT: 'SHARED_REOPEN_LIMIT', WORKER_PAUSED_STATE_REOPEN_LIMIT: 'STATE_REOPEN_LIMIT',
    WORKER_PAUSED_STATE_READ_LIMIT: 'STATE_READ_LIMIT', WORKER_PAUSED_STATE_FILE_INVALID: 'STATE_FILE',
    WORKER_PAUSED_STATE_DATA_CHANGED: 'STATE_DATA', WORKER_PAUSED_STATE_UNVERIFIED: 'STATE_OBSERVATION' })) {
    let line;
    createControlRefusalReporter('guard', value => { line = value; }).report('poll', 'paused', Object.assign(new Error('secret-token /home/private'), { code }));
    assert.equal(parseControlRefusal(line).reason, reason); assert.ok(!line.includes('secret-token')); assert.ok(!line.includes('/home/private'));
  }
});
test('registration diagnostics: fixed outer and acquire causes omit private exception data', () => {
  for (const [code, cause] of Object.entries({ WORKER_SYSTEMD_BUSY: 'SYSTEMD_BUSY',
    WORKER_V2_ACQUIRE_UNVERIFIED: 'ACQUIRE_UNVERIFIED', WORKER_BOOTSTRAP_PERMIT_INVALID: 'BOOTSTRAP_PERMIT',
    WORKER_V2_LEASE_HELD: 'LEASE_HELD', WORKER_V2_ACTION_UNCERTAIN: 'ACTION_UNCERTAIN' })) {
    const result = registrationFailureDiagnostic(Object.assign(new Error('secret-token /home/private'), { code, operationCause: 'SYSTEMD_BUSY' }));
    assert.deepEqual(result, { cause, operationCause: code === 'WORKER_V2_ACQUIRE_UNVERIFIED' ? 'SYSTEMD_BUSY' : 'OTHER' });
    assert.ok(!JSON.stringify(result).includes('secret')); assert.ok(!JSON.stringify(result).includes('/home'));
  }
  assert.deepEqual(registrationFailureDiagnostic({ code: 'WORKER_V2_PRIVATE_STATE_INVALID', privateState: { kind: 'LEDGER', check: 'LINKS' } }),
    { cause: 'PRIVATE_LEDGER_LINKS', operationCause: 'OTHER' });
});
test('registration diagnostics: hostile getters and arbitrary nested codes cannot leak or change refusal behavior', () => {
  const hostile = [null, 'secret', { code: '__proto__' }, { code: 'secret-token' },
    { get code() { throw new Error('secret-token'); } },
    { code: 'WORKER_V2_ACQUIRE_UNVERIFIED', get operationCause() { throw new Error('secret-token'); } },
    { code: 'WORKER_V2_ACQUIRE_UNVERIFIED', operationCause: 'secret-token /home/private' }];
  for (const error of hostile) {
    let result; assert.doesNotThrow(() => { result = registrationFailureDiagnostic(error); });
    assert.equal(result.operationCause, 'OTHER'); assert.ok(!JSON.stringify(result).includes('secret'));
  }
  let reads = 0;
  assert.deepEqual(registrationFailureDiagnostic({ code: 'WORKER_V2_ACQUIRE_UNVERIFIED',
    get operationCause() { return ++reads === 1 ? 'SYSTEMD_BUSY' : 'secret-token'; } }),
  { cause: 'ACQUIRE_UNVERIFIED', operationCause: 'SYSTEMD_BUSY' });
  assert.equal(reads, 1);
});
test('A33: optional state-file observations preserve the original reason and legacy records', () => {
  for (const detail of [undefined, { point: 'NAMED', check: 'IDENTITY' }, { point: 'BEFORE', check: 'UID' },
    { point: 'CURRENT', check: 'LINKS' }, { point: 'BUFFER', check: 'SIZE' }]) {
    let line;
    createControlRefusalReporter('controller', value => { line = value; }).report('poll', 'paused', {
      code: 'WORKER_PAUSED_STATE_FILE_INVALID', stateFile: detail, message: 'secret-token /home/private' });
    const parsed = parseControlRefusal(line); assert.equal(parsed.reason, 'STATE_FILE');
    assert.deepEqual(parsed.stateFile, detail); assert.ok(Buffer.byteLength(line) < 512);
    assert.ok(!line.includes('secret')); assert.ok(!line.includes('/home'));
    if (detail) assert.ok(Object.isFrozen(parsed.stateFile));
  }
});
test('A33: malformed, extra or hostile state-file details cannot escape or become arbitrary output', () => {
  for (const detail of [null, { point: 'secret', check: 'secret' }, { point: 'BUFFER', check: 'MODE' },
    { point: '__proto__', check: 'SIZE' }, { point: 'NAMED', check: 'IDENTITY', path: 'secret' },
    { get point() { throw new Error('secret'); }, check: 'MODE' }]) {
    let line;
    assert.doesNotThrow(() => createControlRefusalReporter('guard', x => { line = x; }).report('poll', 'paused', {
      code: 'WORKER_PAUSED_STATE_FILE_INVALID', stateFile: detail }));
    const parsed = parseControlRefusal(line); assert.equal(parsed.reason, 'STATE_FILE'); assert.equal(parsed.stateFile, undefined);
    assert.ok(!line.includes('secret'));
    const raw = { ...parsed, stateFile: detail };
    if (detail && !Object.getOwnPropertyDescriptor(detail, 'point')?.get)
      assert.equal(parseControlRefusal('LB_CONTROL_REFUSAL ' + JSON.stringify(raw)), null);
  }
  let reads = 0, line;
  createControlRefusalReporter('guard', x => { line = x; }).report('poll', 'paused', {
    code: 'WORKER_PAUSED_STATE_FILE_INVALID', stateFile: { get point() { return ++reads === 1 ? 'NAMED' : 'secret'; }, check: 'IDENTITY' } });
  assert.equal(parseControlRefusal(line).stateFile.point, 'NAMED'); assert.equal(reads, 1);
  const wrongReason = { ...parseControlRefusal(line), reason: 'CLOCK_BUDGET' };
  assert.equal(parseControlRefusal('LB_CONTROL_REFUSAL ' + JSON.stringify(wrongReason)), null);
});
test('IR1: fixed recheck points remain bounded and reject arbitrary details', () => {
  for (const point of ['NAMED_RECHECK', 'CURRENT_RECHECK']) for (const check of ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', 'IDENTITY']) {
    let line;
    createControlRefusalReporter('guard', x => { line = x; }).report('poll', 'paused', {
      code: 'WORKER_PAUSED_STATE_FILE_INVALID', stateFile: { point, check }, message: 'private path token' });
    const parsed = parseControlRefusal(line);
    assert.equal(parsed.reason, 'STATE_FILE'); assert.deepEqual(parsed.stateFile, { point, check });
    assert.ok(Object.isFrozen(parsed.stateFile)); assert.ok(Buffer.byteLength(line) < 512); assert.ok(!line.includes('private'));
    assert.equal(parseControlRefusal('LB_CONTROL_REFUSAL ' + JSON.stringify({ ...parsed, stateFile: { point, check: 'RETRY' } })), null);
  }
});

test('A39: optional ledger detail round-trips, legacy records and reasons remain unchanged', () => {
  for (const [code, reason] of [['WORKER_PAUSED_LEDGER_UNVERIFIED', 'LEDGER_OBSERVATION'], ['WORKER_PAUSED_LEDGER_FILE_INVALID', 'LEDGER_FILE']]) {
    for (const detail of [undefined, { point: 'NAMED', check: 'IDENTITY' }, { point: 'CURRENT', check: 'MODE' },
      { point: 'ENTRY', check: 'BUSY' }, { point: 'OPTIONS', check: 'INPUT' }, { point: 'BUFFER', check: 'SIZE' }]) {
      let line; createControlRefusalReporter('controller', x => { line = x; }).report('poll', 'paused', {
        code, ledgerObservation: detail, message: 'secret /home/private', stack: 'secret' });
      const parsed = parseControlRefusal(line);
      assert.equal(parsed.reason, reason); assert.deepEqual(parsed.ledgerObservation, detail);
      if (detail) assert.ok(Object.isFrozen(parsed.ledgerObservation));
      assert.ok(Buffer.byteLength(line) < 512); assert.ok(!line.includes('secret')); assert.ok(!line.includes('/home'));
    }
  }
});
test('A39: forged, mixed, hostile or arbitrary ledger metadata is excluded or rejected', () => {
  for (const detail of [null, { point: 'NAMED', check: 'secret' }, { point: '__proto__', check: 'MODE' },
    { point: 'BUFFER', check: 'MODE' }, { point: 'ENTRY', check: 'IDENTITY' },
    { point: 'NAMED', check: 'IDENTITY', path: '/home/secret' }, { get point() { throw new Error('secret'); }, check: 'MODE' }]) {
    let line;
    assert.doesNotThrow(() => createControlRefusalReporter('guard', x => { line = x; }).report('poll', 'paused', {
      code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', ledgerObservation: detail }));
    const parsed = parseControlRefusal(line); assert.equal(parsed.reason, 'LEDGER_OBSERVATION'); assert.equal(parsed.ledgerObservation, undefined);
    assert.ok(!line.includes('secret'));
    if (!Object.getOwnPropertyDescriptor(detail || {}, 'point')?.get)
      assert.equal(parseControlRefusal('LB_CONTROL_REFUSAL ' + JSON.stringify({ ...parsed, ledgerObservation: detail })), null);
  }
  let reads = 0, line;
  createControlRefusalReporter('guard', x => { line = x; }).report('poll', 'paused', {
    code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', ledgerObservation: {
      get point() { return ++reads === 1 ? 'CURRENT' : 'secret'; }, check: 'IDENTITY' } });
  const parsed = parseControlRefusal(line); assert.equal(reads, 1); assert.equal(parsed.ledgerObservation.point, 'CURRENT');
  for (const change of [{ reason: 'CLOCK_BUDGET' }, { stateFile: { point: 'NAMED', check: 'IDENTITY' } }, { token: 'secret' }])
    assert.equal(parseControlRefusal('LB_CONTROL_REFUSAL ' + JSON.stringify({ ...parsed, ...change })), null);
  let hostile;
  assert.doesNotThrow(() => createControlRefusalReporter('guard', x => { hostile = x; }).report('poll', 'paused', {
    code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', get ledgerObservation() { throw new Error('secret'); } }));
  assert.equal(parseControlRefusal(hostile).ledgerObservation, undefined);
});
test('A39: bounded chunk collector keeps only the sanitized ledger observation', () => {
  let line; createControlRefusalReporter('guard', x => { line = x; }).report('poll', 'paused', {
    code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', ledgerObservation: { point: 'NAMED', check: 'IDENTITY' } });
  const stream = new PassThrough(), read = collectControlRefusal(stream);
  stream.write('private text must be discarded\n'); stream.write(line.slice(0, 19)); stream.end(line.slice(19));
  assert.deepEqual(read().ledgerObservation, { point: 'NAMED', check: 'IDENTITY' });
  assert.ok(!JSON.stringify(read()).includes('private'));
});

test('LIR1: recheck details round-trip only as bounded ledger diagnostics', () => {
  for (const point of ['NAMED_RECHECK', 'CURRENT_RECHECK']) for (const check of ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', 'IDENTITY']) {
    let line; createControlRefusalReporter('guard', x => { line = x; }).report('poll', 'paused', {
      code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', ledgerObservation: { point, check }, message: 'secret /private' });
    const parsed = parseControlRefusal(line);
    assert.deepEqual(parsed.ledgerObservation, { point, check }); assert.ok(Object.isFrozen(parsed.ledgerObservation));
    assert.ok(Buffer.byteLength(line) < 512); assert.ok(!line.includes('secret')); assert.ok(!line.includes('/private'));
    assert.equal(parseControlRefusal('LB_CONTROL_REFUSAL ' + JSON.stringify({ ...parsed, ledgerObservation: { point, check: 'RETRY' } })), null);
    assert.equal(parseControlRefusal('LB_CONTROL_REFUSAL ' + JSON.stringify({ ...parsed, ledgerObservation: { point, check, raw: 'secret' } })), null);
  }
});

for (const initialized of [false, true]) test(`A44: closed stderr initialized=${initialized} cannot bypass refusal cleanup`, () => {
  const { spawnSync } = require('node:child_process');
  const script = "const fs=require('node:fs');" + (initialized ? 'const output=process.stderr;' : '') +
    "fs.closeSync(2);const reporter=require(process.argv[1]).createControlRefusalReporter('guard');" +
    "reporter.report('timer','paused',{code:'WORKER_REGISTRATION_CLOCK_BUDGET'});" +
    "reporter.report('poll','paused',new Error('secret'));setImmediate(()=>process.stdout.write('cleanup-reached'));";
  const r = spawnSync(process.execPath, ['-e', script, require.resolve('../src/worker-control-diagnostics.cjs')],
    { encoding: 'utf8', timeout: 3000, maxBuffer: 4096 });
  assert.equal(r.status, 0); assert.equal(r.signal, null); assert.equal(r.stdout, 'cleanup-reached');
  assert.equal(r.stderr, '');
});
test('A44: default refusal writer emits once and preserves the validated wire format', () => {
  const { spawnSync } = require('node:child_process');
  const script = "const r=require(process.argv[1]).createControlRefusalReporter('controller');" +
    "r.report('poll','paused',{code:'WORKER_REGISTRATION_CLOCK_BUDGET'});r.report('timer','paused',new Error('secret'));";
  const r = spawnSync(process.execPath, ['-e', script, require.resolve('../src/worker-control-diagnostics.cjs')],
    { encoding: 'utf8', timeout: 3000, maxBuffer: 4096 });
  assert.equal(r.status, 0); assert.equal(r.stdout, '');
  const lines = r.stderr.trim().split('\n'); assert.equal(lines.length, 1);
  assert.deepEqual(parseControlRefusal(lines[0]), { version: 1, role: 'controller', stage: 'poll', phase: 'paused', reason: 'CLOCK_BUDGET' });
});
test('A44: a disconnected stderr pipe cannot turn refusal reporting into an uncaught process error', async t => {
  const { spawn } = require('node:child_process');
  const script = "const initialized=process.stderr;process.send('ready');process.once('message',()=>{" +
    "require(process.argv[1]).createControlRefusalReporter('guard').report('timer','paused',{code:'WORKER_REGISTRATION_CLOCK_BUDGET'});" +
    "setImmediate(()=>{process.stdout.write('cleanup-reached');process.disconnect();});});";
  const child = spawn(process.execPath, ['-e', script, require.resolve('../src/worker-control-diagnostics.cjs')],
    { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  const closed = new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal })));
  t.after(async () => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM'); await closed; });
  let out = '', timer;
  child.stdout.on('data', b => { out = (out + b.toString()).slice(0, 512); });
  child.once('message', message => {
    assert.equal(message, 'ready');
    child.stderr.once('close', () => { if (child.connected) child.send('report'); });
    child.stderr.destroy();
  });
  try {
    const result = await Promise.race([closed, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('PIPE_CHECK_TIMEOUT')), 3000); })]);
    assert.deepEqual(result, { code: 0, signal: null }); assert.equal(out, 'cleanup-reached');
  } finally { clearTimeout(timer); }
});
