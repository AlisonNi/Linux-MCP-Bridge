'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { spawnSync } = require('node:child_process');
const { createRegistrationTiming, parseRegistrationTiming } = require('../src/worker-registration-timing.cjs');
const { collectRegistrationTiming, collectControlRefusal } = require('./fixtures/worker-control-diagnostics.cjs');
const phases = ['body', 'queue', 'bound', 'record', 'paused', 'ack'];
const prefix = 'LB_REGISTRATION_TIMING ';
function fixture() {
  let ticks = 0n; const lines = [];
  const timing = createRegistrationTiming('guard', line => lines.push(line), () => ticks);
  return { timing, lines, advance(us) { ticks += BigInt(us) * 1000n; },
    stage(name, us) { timing.mark(name + '-start'); ticks += BigInt(us) * 1000n; timing.mark(name + '-end'); } };
}
test('registration timing: server response has fixed microsecond phases and emits only once', () => {
  const f = fixture();
  for (const name of phases.slice(0, -1)) f.stage(name, 10);
  f.timing.mark('ack-start'); f.advance(7); f.timing.finish('response-finished');
  const r = parseRegistrationTiming(f.lines[0]);
  assert.equal(r.elapsedUs, 57); assert.equal(r.phaseUs.ack, 7); assert.deepEqual(r.ended, phases);
  assert.equal(r.phase, null); assert.equal(r.outcome, 'response-finished');
  assert.ok(Object.isFrozen(r.phaseUs)); assert.ok(Buffer.byteLength(f.lines[0]) < 768);
  f.timing.finish('closed'); f.timing.finish('refused'); f.timing.mark('body-start'); assert.equal(f.lines.length, 1);
});
for (const active of ['queue', 'paused']) test(`registration timing: close during ${active} records partial work without completing it`, () => {
  const f = fixture();
  for (const name of phases.slice(0, phases.indexOf(active))) f.stage(name, 3);
  f.timing.mark(active + '-start'); f.advance(9); f.timing.finish('closed');
  const r = parseRegistrationTiming(f.lines[0]);
  assert.equal(r.phase, active); assert.equal(r.phaseUs[active], 9); assert.ok(!r.ended.includes(active));
  f.advance(20); f.timing.mark(active + '-end'); assert.equal(f.lines.length, 1);
});
test('registration timing: arbitrary input is ignored and premature response completion cannot claim ACK', () => {
  const f = fixture();
  f.timing.mark('secret-token /home/private'); f.timing.finish('secret-token'); f.timing.finish('response-finished');
  assert.equal(f.lines.length, 0); f.timing.mark('body-start'); f.timing.finish('refused');
  assert.equal(parseRegistrationTiming(f.lines[0]).phase, 'body');
  assert.ok(!f.lines[0].includes('secret')); assert.ok(!f.lines[0].includes('/home'));
  assert.throws(() => createRegistrationTiming('secret'), /OPTIONS_INVALID/);
});
test('registration timing: rollback, saturated time and failed clock or writer never affect control flow', () => {
  let ticks = 0n, calls = 0;
  const lines = [], t = createRegistrationTiming('controller', line => lines.push(line), () => ticks);
  t.mark('body-start'); ticks = 90000000000n; t.mark('body-end'); ticks = 1n;
  t.mark('queue-start'); t.finish('closed');
  const r = parseRegistrationTiming(lines[0]); assert.equal(r.elapsedUs, 60000000); assert.equal(r.phaseUs.queue, 0);
  const broken = createRegistrationTiming('guard', () => { calls++; throw new Error('secret'); }, () => { throw new Error('secret'); });
  assert.doesNotThrow(() => { broken.mark('body-start'); broken.finish('closed'); broken.finish('refused'); });
  assert.equal(calls, 1);
});
test('registration timing: a closed initialized stderr cannot terminate the emitting child', () => {
  const script = "const fs=require('node:fs');const output=process.stderr;fs.closeSync(2);" +
    "const t=require(process.argv[1]).createRegistrationTiming('guard');" +
    "t.mark('body-start');t.finish('closed');setImmediate(()=>process.stdout.write('continued'));";
  const result = spawnSync(process.execPath, ['-e', script, require.resolve('../src/worker-registration-timing.cjs')],
    { encoding: 'utf8', timeout: 3000, maxBuffer: 4096 });
  assert.equal(result.status, 0); assert.equal(result.stdout, 'continued'); assert.equal(result.signal, null);
});
test('registration timing: parser refuses oversized, unknown, inconsistent or private fields', () => {
  const f = fixture(); f.timing.mark('body-start'); f.timing.finish('closed'); const valid = JSON.parse(f.lines[0].slice(prefix.length));
  for (const bad of [null, [], { ...valid, token: 'secret' }, { ...valid, elapsedUs: -1 },
    { ...valid, outcome: 'secret' }, { ...valid, phase: 'secret' }, { ...valid, ended: ['queue'] },
    { ...valid, phaseUs: { ...valid.phaseUs, paused: 1 } }, { ...valid, outcome: 'response-finished' }]) {
    assert.equal(parseRegistrationTiming(prefix + JSON.stringify(bad)), null);
  }
  assert.equal(parseRegistrationTiming(prefix + 'x'.repeat(768)), null);
});
test('registration timing: bounded collectors independently retain timing and refusal from chunked stderr', () => {
  const stream = new PassThrough(), timing = collectRegistrationTiming(stream), refusal = collectControlRefusal(stream);
  const f = fixture(); f.timing.mark('body-start'); f.timing.finish('refused');
  stream.write('secret stderr\n'); stream.write(f.lines[0].slice(0, 8)); stream.write(f.lines[0].slice(8));
  require('../src/worker-control-diagnostics.cjs').createControlRefusalReporter('guard', line => stream.write(line)).report('timer', 'paused', { code: 'WORKER_REGISTRATION_CLOCK_BUDGET' });
  assert.equal(timing().outcome, 'refused'); assert.equal(refusal().reason, 'CLOCK_BUDGET'); stream.end();
  const oversized = new PassThrough(), none = collectRegistrationTiming(oversized);
  oversized.write(Buffer.alloc(4097)); oversized.end(f.lines[0]); assert.equal(none(), null);
});
