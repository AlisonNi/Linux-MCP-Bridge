'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { createPausedLedgerReader, isPausedLedgerReader } = require('../src/worker-registration-ledger.cjs');
async function fixture(t) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), '.lb-rr1-check-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'p'), directory = path.join(base, 's');
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(directory, { mode: 0o700 });
  const st = await fs.stat(root), context = { bootId: (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim(),
    workerRuntimeInstanceId: crypto.randomUUID(), workspace: { id: 'rr1-local', root, dev: String(st.dev), ino: String(st.ino) },
    deadline: new Date(Date.now() + 30000).toISOString(), authorizationHash: 'a'.repeat(64) };
  const registry = await openInstanceRegistry({ directory, context });
  const file = path.join(directory, 'ledger.json'), document = await fs.readFile(file);
  const f = { registry, file, document, paused: true, allowed: true, validations: 0, now: () => Date.now() };
  f.reader = () => createPausedLedgerReader({ registry, entries: [], validate: async () => {
    f.validations++;
    if (!f.paused || !f.allowed || f.now() >= Date.parse(context.deadline)) throw new Error('ORIGINAL_SCOPE_REFUSED');
    await registry.check();
  } });
  f.replace = async (text = document) => { await fs.writeFile(file + '.next', text, { mode: 0o600 }); await fs.rename(file + '.next', file); };
  return f;
}
async function inject(f, change, operation) {
  const original = fs.open; let opens = 0;
  fs.open = async function(file, ...args) {
    const h = await original(file, ...args);
    try { if (file === f.file) await change(++opens); } catch (e) { await h.close(); throw e; }
    return h;
  };
  try { await operation(() => opens); } finally { fs.open = original; }
}
test('RR1: only an unlinked old ledger permits one reopen; ordinary registry reads still refuse', async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f, async n => { if (n === 1) await f.replace(); }, async opens => {
    assert.equal((await reader.inspect()).version, 2); assert.equal(opens(), 2);
    assert.ok(f.validations >= 3);
  });
  await inject(f, async n => { if (n === 1) await f.replace(); }, async opens => {
    await assert.rejects(f.registry.inspect(), /PRIVATE_STATE_INVALID/); assert.equal(opens(), 1);
  });
  assert.equal((await f.registry.inspect()).version, 2);
  assert.equal(isPausedLedgerReader(JSON.parse('{}'), f.registry), false);
});
test('RR1: replacement on both opens refuses without a third open', async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f, () => f.replace(), async opens => { await assert.rejects(reader.inspect(), { code: 'WORKER_PAUSED_LEDGER_REOPEN_LIMIT' }); assert.equal(opens(), 2); });
});
test('RR1: one reopen is shared across repeated owner/scope observations, never reset per inspect', async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f, async n => { if ([1, 3].includes(n)) await f.replace(); }, async opens => {
    await reader.inspect(); await assert.rejects(reader.inspect()); assert.equal(opens(), 3);
  });
});
for (const kind of ['mode', 'symlink', 'hardlink', 'size', 'json', 'context', 'entries']) test(`RR1: reopened ${kind} ledger remains refused`, async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f, async n => {
    if (n !== 1) return;
    let text = f.document;
    if (kind === 'size') text = ' '.repeat(65537);
    if (kind === 'json') text = '{';
    if (kind === 'context') { const v = JSON.parse(text); v.context.authorizationHash = 'b'.repeat(64); text = JSON.stringify(v); }
    if (kind === 'entries') { const v = JSON.parse(text); v.entries.push({ role: 'guard' }); text = JSON.stringify(v); }
    await f.replace(text);
    if (kind === 'mode') await fs.chmod(f.file, 0o644);
    if (kind === 'symlink') { await fs.rename(f.file, f.file + '.target'); await fs.symlink(f.file + '.target', f.file); }
    if (kind === 'hardlink') await fs.link(f.file, f.file + '.link');
  }, async opens => { await assert.rejects(reader.inspect()); assert.ok(opens() <= 2); });
});
test('RR1: bad permissions on the old unlinked descriptor never trigger reopening', async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f, async n => { if (n === 1) { await fs.chmod(f.file, 0o644); await f.replace(); } }, async opens => {
    await assert.rejects(reader.inspect()); assert.equal(opens(), 1);
  });
});
for (const kind of ['unpaused', 'revoked', 'deadline']) test(`RR1: ${kind} during replacement refuses before reopening`, async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f, async n => {
    if (n !== 1) return; await f.replace();
    if (kind === 'unpaused') f.paused = false;
    else if (kind === 'revoked') f.allowed = false;
    else f.now = () => Date.parse(f.registry.context.deadline); // Inject time at the unchanged original cutoff.
  }, async opens => { await assert.rejects(reader.inspect()); assert.equal(opens(), 1); });
});
test('RR1: a paused-reader JSON clone cannot select the native scope exception', async t => {
  const f = await fixture(t);
  const { nativeLaunchScope } = require('../src/worker-submission.cjs');
  await assert.rejects(nativeLaunchScope(f.registry, { role: 'controller', registrationView: true, pausedLedgerReader: {} }), /SCOPE_CHANGED/);
});

test('RR1: a syntactically valid changed generation is never accepted by the reopened reader', async t => {
  const f = await fixture(t), reader = f.reader();
  await f.registry.allocate('controller'); const changed = await fs.readFile(f.file); await f.replace();
  await inject(f, async n => { if (n === 1) await f.replace(changed); }, async opens => {
    await assert.rejects(reader.inspect()); assert.equal(opens(), 2);
  });
});

test('RR1: a genuine reader from another registry cannot select the scope exception', async t => {
  const a = await fixture(t), b = await fixture(t);
  const { nativeLaunchScope } = require('../src/worker-submission.cjs');
  await assert.rejects(nativeLaunchScope(b.registry, { role: 'controller', registrationView: true, pausedLedgerReader: a.reader() }), /SCOPE_CHANGED/);
});
