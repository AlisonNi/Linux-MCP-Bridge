'use strict';
// Private stdio protocol. The Python launcher authenticates the peer and
// keeps the state directory locked across both process lifetimes.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { createInterface } = require('node:readline');
const { z } = require('zod');
const { HardwareFixtureBroker } = require('../src/hardware-broker.cjs');
const { openFixtureJournal } = require('../src/hardware-fixture-journal.cjs');

const fd = Number(process.argv[2]), expiresAt = Number(process.argv[3]), mode = process.argv[4];
const uid = process.getuid();
if (uid < 1 || !Number.isInteger(fd) || fd < 3 || !Number.isSafeInteger(expiresAt) ||
    expiresAt <= Date.now() || expiresAt - Date.now() > 300000 || !['normal', 'hold'].includes(mode))
  throw new Error('FIXTURE_ROLE_INVALID');
const state = fs.fstatSync(fd);
if (!state.isDirectory() || state.uid !== uid || (state.mode & 0o777) !== 0o700) throw new Error('FIXTURE_ROLE_INVALID');

const workspace = 'fixture';
const pixels = Buffer.from([255, 0, 0]);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const devices = [
  { id: 'camera', identity: 'fixture-1', lockGroup: 'isp' },
  { id: 'sibling', identity: 'fixture-2', lockGroup: 'isp' },
  { id: 'other', identity: 'fixture-3', lockGroup: 'other' }
];
const scenarios = [{ id: 'rgb', capture: { width: 1, height: 1, pixelFormat: 'RGB3', frameCount: 1,
  expectedFrameSha256: sha256(pixels) } }];
const bindings = devices.map(device => ({ id: device.id, workspaceId: workspace, deviceId: device.id, scenarioId: 'rgb' }));
const policy = { devices, scenarios, grants: bindings.map(binding => ({ ...binding, expiresAt })) };
const journal = openFixtureJournal(fd, sha256(JSON.stringify({ devices, scenarios, bindings })));
const broker = new HardwareFixtureBroker(policy, {
  async open(device) {
    return {
      identity: device.identity,
      async negotiate(format) { return { ...format, stride: 3 }; },
      async readFrame(signal) {
        if (mode === 'hold' && device.id === 'camera') await new Promise((_, reject) => {
          if (signal.aborted) reject(signal.reason);
          else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
        return { sequence: 1, bytes: pixels };
      },
      async close() { return true; }
    };
  }
}, { journal, timeoutMs: 10000 });

const envelope = z.discriminatedUnion('method', [
  z.object({ method: z.literal('submit'), input: z.record(z.unknown()) }).strict(),
  z.object({ method: z.literal('status'), jobId: z.string().uuid() }).strict(),
  z.object({ method: z.literal('cancel'), jobId: z.string().uuid() }).strict()
]);
const send = value => process.stdout.write(JSON.stringify(value) + '\n');
const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
input.on('line', line => {
  let parsed;
  try { parsed = envelope.safeParse(JSON.parse(line)); }
  catch { /* Invalid JSON is handled by the same refusal. */ }
  if (!parsed?.success) { send({ error: 'INVALID_ARGUMENT' }); return; }
  const command = parsed.data;
  try {
    const arg = command.method === 'submit' ? command.input : command.jobId;
    send({ result: broker[command.method](workspace, arg) });
  } catch (error) { send({ error: error.code ?? 'BROKER_ERROR' }); }
});
input.on('close', () => { void broker.close().catch(() => { process.exitCode = 1; }); });
send({ ready: true, pid: process.pid, uid });
