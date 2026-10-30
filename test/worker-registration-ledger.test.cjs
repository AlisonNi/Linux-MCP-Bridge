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

for (const [point, index] of [['NAMED', 2], ['CURRENT', 3]]) test(`A39: actual ledger publication at ${point} preserves refusal and identifies the observation`, async t => {
  const f = await fixture(t), reader = f.reader(), original = fs.open;
  let opens = 0, closes = 0, unlinked = false;
  fs.open = async function(file, ...args) {
    const h = await original.call(this, file, ...args);
    if (file !== f.file) return h;
    opens++;
    const stat = h.stat.bind(h), close = h.close.bind(h); let calls = 0;
    h.stat = async () => {
      const observed = await stat();
      if (++calls === index) {
        assert.equal(observed.nlink, 1); await f.replace(); unlinked = (await stat()).nlink === 0;
      }
      return observed;
    };
    h.close = async () => { closes++; return close(); };
    return h;
  };
  let error;
  try { await assert.rejects(reader.inspect(), e => { error = e; return e.code === 'WORKER_PAUSED_LEDGER_UNVERIFIED'; }); }
  finally { fs.open = original; }
  const report = { point, code: error.code, opens, closes, unlinked };
  t.diagnostic(JSON.stringify({ actualLedgerPublication: report }));
  assert.deepEqual(report, { point, code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', opens: 1, closes: 1, unlinked: true });
  assert.deepEqual(await fs.readFile(f.file), f.document); // Genuine atomic publication of unchanged, valid data.
  assert.deepEqual(error.ledgerObservation, { point, check: 'IDENTITY' });
  assert.ok(Object.isFrozen(error.ledgerObservation));
});

for (const [point, type, index] of [['BEFORE', 'stat', 1], ['AFTER', 'stat', 2], ['FINAL', 'stat', 3],
  ['NAMED', 'lstat', 1], ['CURRENT', 'lstat', 2]]) {
  for (const check of ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', ...(['NAMED', 'CURRENT'].includes(point) ? ['IDENTITY'] : [])]) {
    test(`A39: ${point}/${check} preserves the original code, closes and never reopens`, async t => {
      const f = await fixture(t), reader = f.reader(), open = fs.open, lstat = fs.lstat;
      let opens = 0, closes = 0, stats = 0, named = 0;
      const change = value => ({ ...value, isFile: () => check !== 'TYPE' && value.isFile(),
        ...(check === 'UID' ? { uid: process.getuid() + 1 } : {}),
        ...(check === 'MODE' ? { mode: (value.mode & ~0o777) | 0o644 } : {}),
        ...(check === 'SIZE' ? { size: 65537 } : {}), ...(check === 'LINKS' ? { nlink: 2 } : {}),
        ...(check === 'IDENTITY' ? { ino: value.ino + 1 } : {}) });
      fs.open = async function(file, ...args) {
        const h = await open.call(this, file, ...args);
        if (file !== f.file) return h;
        opens++; const stat = h.stat.bind(h), close = h.close.bind(h);
        h.stat = async () => { const st = await stat(); return type === 'stat' && ++stats === index ? change(st) : st; };
        h.close = async () => { closes++; return close(); }; return h;
      };
      fs.lstat = async function(file, ...args) {
        const st = await lstat.call(this, file, ...args);
        return type === 'lstat' && file === f.file && ++named === index ? change(st) : st;
      };
      let error;
      try { await assert.rejects(reader.inspect(), e => { error = e; return e.code === 'WORKER_PAUSED_LEDGER_' + (point === 'BEFORE' ? 'FILE_INVALID' : 'UNVERIFIED'); }); }
      finally { fs.open = open; fs.lstat = lstat; }
      assert.deepEqual(error.ledgerObservation, { point, check }); assert.equal(opens, 1); assert.equal(closes, 1);
      const { createControlRefusalReporter, parseControlRefusal } = require('../src/worker-control-diagnostics.cjs');
      let line; createControlRefusalReporter('guard', value => { line = value; }).report('poll', 'paused', error);
      assert.deepEqual(parseControlRefusal(line).ledgerObservation, { point, check });
      assert.ok(!line.includes(f.file)); assert.ok(Buffer.byteLength(line) < 512);
    });
  }
}
test('A39: buffer growth is distinguished without another read attempt', async t => {
  const f = await fixture(t), open = fs.open; let closes = 0, opens = 0;
  fs.open = async function(file, ...args) {
    const h = await open.call(this, file, ...args); if (file !== f.file) return h;
    opens++; const stat = h.stat.bind(h), close = h.close.bind(h); let changed = false;
    h.stat = async () => {
      const st = await stat(); if (!changed) { changed = true; await fs.writeFile(file, Buffer.alloc(65537)); } return st;
    };
    h.close = async () => { closes++; return close(); }; return h;
  };
  try { await assert.rejects(f.reader().inspect(), { code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', ledgerObservation: { point: 'BUFFER', check: 'SIZE' } }); }
  finally { fs.open = open; }
  assert.equal(opens, 1); assert.equal(closes, 1);
});
test('A39: reentry identifies BUSY while the original read completes without poisoning the reader', async t => {
  const f = await fixture(t), reader = f.reader(), check = f.registry.check;
  const { signal } = require('./fixtures/worker-registration-profile.cjs');
  const entered = signal(), release = signal(); let held = false, first;
  f.registry.check = async function() {
    if (!held) { held = true; entered.release(); await release.wait(); }
    return check.call(this);
  };
  try {
    first = reader.inspect(); await entered.wait();
    await assert.rejects(reader.inspect(), { code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', ledgerObservation: { point: 'ENTRY', check: 'BUSY' } });
  } finally { release.release(); if (first) await first; f.registry.check = check; }
  assert.equal((await reader.inspect()).version, 2);
});
test('A39: invalid reader options retain their old error code and a fixed input detail', () => {
  assert.throws(() => createPausedLedgerReader({ registry: {}, validate() {}, entries: [] }), {
    code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', ledgerObservation: { point: 'OPTIONS', check: 'INPUT' } });
});

for (const [point, index] of [['NAMED', 2], ['CURRENT', 3]]) for (const kind of ['still-linked', 'unlinked-bad-mode'])
  test(`A40 baseline: ${point} ${kind} old descriptor must remain refused`, async t => {
    const f = await fixture(t), reader = f.reader(), open = fs.open;
    let opens = 0, closes = 0, observation = null;
    fs.open = async function(file, ...args) {
      const h = await open.call(this, file, ...args);
      if (file !== f.file) return h;
      opens++; const stat = h.stat.bind(h), close = h.close.bind(h); let calls = 0;
      h.stat = async () => {
        const value = await stat();
        if (++calls === index) {
          assert.equal(value.nlink, 1); assert.equal(value.mode & 0o777, 0o600);
          if (kind === 'still-linked') await fs.rename(f.file, f.file + '.retained');
          else await fs.chmod(f.file, 0o644);
          await f.replace();
          const old = await stat(), named = await fs.lstat(f.file);
          assert.equal(named.mode & 0o777, 0o600); assert.equal(named.nlink, 1);
          assert.notEqual(named.ino, old.ino);
          observation = { links: old.nlink, mode: old.mode & 0o777 };
        }
        return value; // Actual pre-publication stat, never synthetic metadata.
      };
      h.close = async () => { closes++; return close(); }; return h;
    };
    try {
      await assert.rejects(reader.inspect(), { code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', ledgerObservation: { point, check: 'IDENTITY' } });
    } finally { fs.open = open; }
    assert.deepEqual(observation, kind === 'still-linked' ? { links: 1, mode: 0o600 } : { links: 0, mode: 0o644 });
    assert.equal(opens, 1); assert.equal(closes, 1);
    assert.deepEqual(await fs.readFile(f.file), f.document);
    assert.equal((await f.registry.inspect()).version, 2); // The new named file is valid; that alone cannot authorize recovery.
    t.diagnostic(JSON.stringify({ ledgerRecheckNegative: { point, kind, observation, opens, closes } }));
  });
