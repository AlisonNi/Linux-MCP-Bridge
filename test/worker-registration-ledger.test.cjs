'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { createPausedLedgerReader, isPausedLedgerReader } = require('../src/worker-registration-ledger.cjs');
async function fixture(t) {
  const base = await mkTempDir('.lb-rr1-check-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'p'), directory = path.join(base, 's');
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(directory, { mode: 0o700 });
  const st = await fs.stat(root), context = { bootId: (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim(),
    workerRuntimeInstanceId: crypto.randomUUID(), workspace: { id: 'rr1-local', root, dev: String(st.dev), ino: String(st.ino) },
    deadline: new Date(Date.now() + 30000).toISOString(), authorizationHash: 'a'.repeat(64) };
  const registry = await openInstanceRegistry({ directory, context });
  const file = path.join(directory, 'ledger.json'), document = await fs.readFile(file);
  const f = { registry, file, document, paused: true, allowed: true, validations: 0, now: () => Date.now() };
  f.validate = async () => {
    f.validations++;
    if (!f.paused || !f.allowed || f.now() >= Date.parse(context.deadline)) throw new Error('ORIGINAL_SCOPE_REFUSED');
    await registry.check();
  };
  f.reader = (options = {}) => createPausedLedgerReader({ registry, entries: [], validate: f.validate, ...options });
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

const { createPausedReadBudget, createPausedStateReader } = require('../src/worker-registration-state.cjs');
async function publicationProbe(f, point, change, operation, options = {}) {
  const open = fs.open, index = point === 'NAMED' ? 2 : 3;
  const counts = { opens: 0, closes: 0, rechecks: 0 };
  fs.open = async function(file, ...args) {
    const h = await open.call(this, file, ...args); if (file !== f.file) return h;
    const first = ++counts.opens === 1, stat = h.stat.bind(h), close = h.close.bind(h); let calls = 0;
    try { if (options.onOpen) await options.onOpen(counts.opens); }
    catch (error) { await h.close(); throw error; }
    h.stat = async () => {
      let value = await stat(); calls++;
      if (first && calls === index) await change({ h, stat });
      if (first && calls === index + 1) {
        counts.rechecks++;
        if (options.recheck) value = await options.recheck(value);
      }
      return value;
    };
    h.close = async () => { counts.closes++; await close(); if (options.closeError) throw options.closeError; };
    return h;
  };
  try { await operation(counts); } finally { fs.open = open; }
}
for (const point of ['NAMED', 'CURRENT']) test(`LIR1: explicit enabled ${point} discards verified unlinked data and recovers once`, async t => {
  const f = await fixture(t), budget = createPausedReadBudget(f.registry);
  const reader = f.reader({ budget, identityRecheck: true });
  await publicationProbe(f, point, async ({ stat }) => { await f.replace(); assert.equal((await stat()).nlink, 0); }, async counts => {
    assert.equal((await reader.inspect()).version, 2);
    assert.deepEqual(counts, { opens: 2, closes: 2, rechecks: 1 });
  });
});

for (const point of ['NAMED', 'CURRENT']) for (const kind of ['still-linked', 'unlinked-bad-mode'])
  test(`LIR1: enabled ${point} ${kind} never recovers`, async t => {
    const f = await fixture(t), reader = f.reader({ budget: createPausedReadBudget(f.registry), identityRecheck: true });
    await publicationProbe(f, point, async () => {
      if (kind === 'still-linked') await fs.rename(f.file, f.file + '.retained');
      else await fs.chmod(f.file, 0o644);
      await f.replace();
    }, async counts => {
      await assert.rejects(reader.inspect(), { code: 'WORKER_PAUSED_LEDGER_UNVERIFIED',
        ledgerObservation: { point: point + '_RECHECK', check: kind === 'still-linked' ? 'LINKS' : 'MODE' } });
      assert.deepEqual(counts, { opens: 1, closes: 1, rechecks: 1 });
    });
  });
for (const point of ['NAMED', 'CURRENT']) for (const check of ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', 'IDENTITY'])
  test(`LIR1: ${point} recheck rejects ${check} and emits only fixed detail`, async t => {
    const f = await fixture(t), reader = f.reader({ budget: createPausedReadBudget(f.registry), identityRecheck: true });
    await publicationProbe(f, point, () => f.replace(), async counts => {
      let error; await assert.rejects(reader.inspect(), e => { error = e; return e.code === 'WORKER_PAUSED_LEDGER_UNVERIFIED'; });
      assert.deepEqual(error.ledgerObservation, { point: point + '_RECHECK', check });
      assert.deepEqual(counts, { opens: 1, closes: 1, rechecks: 1 });
      const { createControlRefusalReporter, parseControlRefusal } = require('../src/worker-control-diagnostics.cjs');
      let line; createControlRefusalReporter('guard', x => { line = x; }).report('poll', 'paused', error);
      assert.deepEqual(parseControlRefusal(line).ledgerObservation, error.ledgerObservation);
      assert.ok(Buffer.byteLength(line) < 512); assert.ok(!line.includes(f.file));
    }, { recheck: st => ({ ...st, isFile: () => check !== 'TYPE',
      ...(check === 'UID' ? { uid: process.getuid() + 1 } : {}), ...(check === 'MODE' ? { mode: 0o644 } : {}),
      ...(check === 'SIZE' ? { size: 65537 } : {}), ...(check === 'LINKS' ? { nlink: 1 } : {}),
      ...(check === 'IDENTITY' ? { ino: st.ino + 1 } : {}) }) });
  });
for (const point of ['NAMED', 'CURRENT']) for (const when of ['before', 'after']) for (const cause of ['unpaused', 'revoked', 'deadline', 'scope'])
  test(`LIR1: ${point} ${when}-recheck ${cause} refuses without reopening`, async t => {
    const f = await fixture(t), scopeError = new Error('ORIGINAL_SCOPE_REFUSED'); let scopeChanged = false;
    const revoke = () => {
      if (cause === 'unpaused') f.paused = false;
      else if (cause === 'revoked') f.allowed = false;
      else if (cause === 'deadline') f.now = () => Date.parse(f.registry.context.deadline);
      else scopeChanged = true;
    };
    const reader = f.reader({ budget: createPausedReadBudget(f.registry), identityRecheck: true,
      validate: async () => { if (scopeChanged) throw scopeError; await f.validate(); } });
    await publicationProbe(f, point, async () => { await f.replace(); if (when === 'before') revoke(); }, async counts => {
      await assert.rejects(reader.inspect(), /ORIGINAL_SCOPE_REFUSED/);
      assert.deepEqual(counts, { opens: 1, closes: 1, rechecks: when === 'after' ? 1 : 0 });
    }, { recheck: value => { if (when === 'after') revoke(); return value; } });
  });
test('LIR1: true requires the original registry budget and a boolean choice', async t => {
  const f = await fixture(t), other = await fixture(t);
  for (const options of [{ identityRecheck: true }, { identityRecheck: true, budget: {} },
    { identityRecheck: true, budget: createPausedReadBudget(other.registry) },
    ...[null, 1, 'true', {}].map(identityRecheck => ({ identityRecheck, budget: createPausedReadBudget(f.registry) }))])
    assert.throws(() => f.reader(options), { code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', ledgerObservation: { point: 'OPTIONS', check: 'INPUT' } });
});
for (const point of ['NAMED', 'CURRENT']) test(`LIR1: ${point} second publication refuses a third open`, async t => {
  const f = await fixture(t), reader = f.reader({ budget: createPausedReadBudget(f.registry), identityRecheck: true });
  await publicationProbe(f, point, () => f.replace(), async counts => {
    await assert.rejects(reader.inspect(), { code: 'WORKER_PAUSED_LEDGER_REOPEN_LIMIT' });
    assert.deepEqual(counts, { opens: 2, closes: 2, rechecks: 1 });
  }, { onOpen: async n => { if (n === 2) await f.replace(); } });
});
test('LIR1: fresh readers cannot reset either a successful or failed shared claim', async t => {
  for (const failed of [false, true]) {
    const f = await fixture(t), budget = createPausedReadBudget(f.registry);
    const reader = () => f.reader({ budget, identityRecheck: true });
    await publicationProbe(f, 'NAMED', async () => {
      await f.replace(); if (failed) f.allowed = false;
    }, async counts => {
      if (failed) await assert.rejects(reader().inspect(), /ORIGINAL_SCOPE_REFUSED/);
      else await reader().inspect();
      assert.equal(counts.rechecks, failed ? 0 : 1);
    });
    f.allowed = true;
    await publicationProbe(f, 'CURRENT', () => f.replace(), async counts => {
      await assert.rejects(reader().inspect(), { code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', ledgerObservation: { point: 'CURRENT', check: 'IDENTITY' } });
      assert.deepEqual(counts, { opens: 1, closes: 1, rechecks: 0 });
    });
  }
});
for (const point of ['NAMED', 'CURRENT']) for (const failure of ['stat', 'close'])
  test(`LIR1: ${point} ${failure} failure propagates with no reopen or retry`, async t => {
    const f = await fixture(t), error = Object.assign(new Error('TEST_IO_FAILURE'), { code: 'EIO' });
    const reader = f.reader({ budget: createPausedReadBudget(f.registry), identityRecheck: true });
    await publicationProbe(f, point, () => f.replace(), async counts => {
      await assert.rejects(reader.inspect(), e => e === error);
      assert.deepEqual(counts, { opens: 1, closes: 1, rechecks: 1 });
    }, failure === 'stat' ? { recheck() { throw error; } } : { closeError: error });
  });
for (const kind of ['json', 'context', 'entries']) test(`LIR1: reopened ${kind} data is revalidated rather than returning old bytes`, async t => {
  const f = await fixture(t); let text = '{';
  if (kind === 'context') { const value = JSON.parse(f.document); value.context.authorizationHash = 'b'.repeat(64); text = JSON.stringify(value); }
  if (kind === 'entries') {
    await f.registry.allocate('controller'); text = await fs.readFile(f.file); await f.replace();
  }
  const reader = f.reader({ budget: createPausedReadBudget(f.registry), identityRecheck: true });
  await publicationProbe(f, 'NAMED', () => f.replace(text), async counts => {
    await assert.rejects(reader.inspect()); assert.deepEqual(counts, { opens: 2, closes: 2, rechecks: 1 });
  });
});
async function ledgerStateReader(f, budget, identityRecheck = false) {
  const status = { version: 2, mode: 'staged-guard', phase: 'starting', launchId: crypto.randomUUID(), generations: {} };
  const file = path.join(f.registry.directory, 'launch-status.json');
  await fs.writeFile(file, JSON.stringify(status), { mode: 0o600 });
  return createPausedStateReader({ registry: f.registry, budget, status, validate: f.validate, identityRecheck });
}
test('LIR1: scope revalidation cannot reset the original sixteen state-read attempts', async t => {
  const f = await fixture(t), budget = createPausedReadBudget(f.registry), state = await ledgerStateReader(f, budget);
  for (let i = 0; i < 14; i++) await state.read();
  const reader = f.reader({ budget, identityRecheck: true, validate: () => state.read() });
  await publicationProbe(f, 'NAMED', () => f.replace(), async counts => {
    await assert.rejects(reader.inspect(), { code: 'WORKER_PAUSED_STATE_READ_LIMIT' });
    assert.deepEqual(counts, { opens: 1, closes: 1, rechecks: 1 });
  });
  await assert.rejects(state.read(), { code: 'WORKER_PAUSED_STATE_READ_LIMIT' });
});

for (const first of ['state', 'ledger']) test(`LIR1: ${first} then the other file retains separate recheck and reopen allowances`, async t => {
  const f = await fixture(t), budget = createPausedReadBudget(f.registry), state = await ledgerStateReader(f, budget, true);
  const file = path.join(f.registry.directory, 'launch-status.json'), bytes = await fs.readFile(file);
  const stateFile = { ...f, file, replace: async () => {
    await fs.writeFile(file + '.next', bytes, { mode: 0o600 }); await fs.rename(file + '.next', file);
  } };
  const run = async (kind, allowed) => {
    const current = kind === 'state' ? stateFile : f;
    await publicationProbe(current, 'NAMED', () => current.replace(), async counts => {
      const pending = kind === 'state' ? state.read() : f.reader({ budget, identityRecheck: true }).inspect();
      if (allowed) { await pending; assert.deepEqual(counts, { opens: 2, closes: 2, rechecks: 1 }); }
      else {
        await assert.rejects(pending); assert.deepEqual(counts, { opens: 1, closes: 1, rechecks: 0 });
      }
    });
  };
  const other = first === 'state' ? 'ledger' : 'state';
  await run(first, true); await run(other, true); await run(first, false); await run(other, false);
});
test('LIR1: an earlier ordinary unlinked reopen blocks a later identity recheck across fresh readers', async t => {
  const f = await fixture(t), budget = createPausedReadBudget(f.registry);
  await inject(f, async n => { if (n === 1) await f.replace(); }, async opens => {
    await f.reader({ budget }).inspect(); assert.equal(opens(), 2);
  });
  await publicationProbe(f, 'NAMED', () => f.replace(), async counts => {
    await assert.rejects(f.reader({ budget, identityRecheck: true }).inspect(), { ledgerObservation: { point: 'NAMED', check: 'IDENTITY' } });
    assert.deepEqual(counts, { opens: 1, closes: 1, rechecks: 0 });
  });
});
for (const enabled of [false, true]) test(`LIR1: choice=${enabled} adds no I/O on an unchanged ledger and does not spend recheck`, async t => {
  const f = await fixture(t), budget = createPausedReadBudget(f.registry), reader = f.reader({ budget, identityRecheck: enabled });
  const open = fs.open; let stats = 0, opens = 0, closes = 0;
  fs.open = async function(file, ...args) {
    const h = await open.call(this, file, ...args); if (file !== f.file) return h;
    opens++; const stat = h.stat.bind(h), close = h.close.bind(h);
    h.stat = async () => { stats++; return stat(); }; h.close = async () => { closes++; return close(); }; return h;
  };
  try { await reader.inspect(); } finally { fs.open = open; }
  assert.deepEqual({ stats, opens, closes }, { stats: 3, opens: 1, closes: 1 });
  await publicationProbe(f, 'NAMED', () => f.replace(), async counts => {
    if (enabled) { await reader.inspect(); assert.deepEqual(counts, { opens: 2, closes: 2, rechecks: 1 }); }
    else { await assert.rejects(reader.inspect()); assert.deepEqual(counts, { opens: 1, closes: 1, rechecks: 0 }); }
  });
});
for (const point of ['NAMED', 'CURRENT']) for (const kind of ['mode', 'symlink', 'hardlink', 'size'])
  test(`LIR1: ${point} new path ${kind} is rejected before claiming recheck`, async t => {
    const f = await fixture(t), reader = f.reader({ budget: createPausedReadBudget(f.registry), identityRecheck: true });
    await publicationProbe(f, point, async () => {
      await f.replace(kind === 'size' ? ' '.repeat(65537) : f.document);
      if (kind === 'mode') await fs.chmod(f.file, 0o644);
      if (kind === 'hardlink') await fs.link(f.file, f.file + '.link');
      if (kind === 'symlink') { await fs.rename(f.file, f.file + '.target'); await fs.symlink(f.file + '.target', f.file); }
    }, async counts => {
      await assert.rejects(reader.inspect(), { ledgerObservation: { point, check: { mode: 'MODE', symlink: 'TYPE', hardlink: 'LINKS', size: 'SIZE' }[kind] } });
      assert.deepEqual(counts, { opens: 1, closes: 1, rechecks: 0 });
    });
  });

test('LIR1: concurrent readers reserve one shared recheck before either scope validation can finish', async t => {
  const f = await fixture(t), budget = createPausedReadBudget(f.registry), open = fs.open;
  const { AsyncLocalStorage } = require('node:async_hooks'), { signal } = require('./fixtures/worker-registration-profile.cjs');
  const scope = new AsyncLocalStorage(), entered = signal(), release = signal();
  const published = { first: false, second: false }, counts = {
    first: { opens: 0, closes: 0, rechecks: 0 }, second: { opens: 0, closes: 0, rechecks: 0 }
  };
  let held = false, completion;
  const first = f.reader({ budget, identityRecheck: true, validate: async () => {
    if (published.first && !held) { held = true; entered.release(); await release.wait(); }
    await f.validate();
  } });
  const second = f.reader({ budget, identityRecheck: true });
  fs.open = async function(file, ...args) {
    const h = await open.call(this, file, ...args), kind = scope.getStore();
    if (file !== f.file || !counts[kind]) return h;
    const c = counts[kind], originalHandle = ++c.opens === 1;
    const stat = h.stat.bind(h), close = h.close.bind(h); let calls = 0;
    h.stat = async () => {
      const value = await stat(); calls++;
      if (originalHandle && calls === 2) { await f.replace(); published[kind] = true; }
      if (originalHandle && calls === 3) c.rechecks++;
      return value;
    };
    h.close = async () => { c.closes++; return close(); }; return h;
  };
  try {
    completion = scope.run('first', () => first.inspect()).then(value => ({ value }), error => ({ error }));
    await entered.wait();
    await scope.run('second', () => assert.rejects(second.inspect(), {
      code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', ledgerObservation: { point: 'NAMED', check: 'IDENTITY' }
    }));
    assert.deepEqual(counts.second, { opens: 1, closes: 1, rechecks: 0 });
    release.release(); const outcome = await completion;
    assert.equal(outcome.error, undefined); assert.equal(outcome.value.version, 2);
    assert.deepEqual(counts.first, { opens: 2, closes: 2, rechecks: 1 });
  } finally { release.release(); if (completion) await completion; fs.open = open; }
});

test('PR2: matching uses private immutable metadata, never public flags or cloned budgets', async t => {
  const f = await fixture(t), other = await fixture(t);
  const { createPausedReadBudget, createPausedStateReader, matchesPausedStateReader } = require('../src/worker-registration-state.cjs');
  const { matchesPausedLedgerReader, sharesPausedReadBudget } = require('../src/worker-registration-ledger.cjs');
  const budget = createPausedReadBudget(f.registry), another = createPausedReadBudget(f.registry);
  const state = (b = budget, identityRecheck = true) => createPausedStateReader({ registry: f.registry, budget: b,
    identityRecheck, status: { phase: 'starting' }, validate: f.validate });
  const ledger = f.reader({ budget, identityRecheck: true }), paired = state();
  assert.equal(matchesPausedLedgerReader(ledger, f.registry, true), true);
  assert.equal(matchesPausedLedgerReader(ledger, f.registry, false), false);
  assert.equal(matchesPausedStateReader(paired, f.registry, true), true);
  assert.equal(sharesPausedReadBudget(ledger, paired, f.registry, true), true);
  for (const value of [null, {}, { ...paired, identityRecheck: true }, state(another), state(budget, false)])
    assert.equal(sharesPausedReadBudget(ledger, value, f.registry, true), false);
  assert.equal(sharesPausedReadBudget({ ...ledger }, paired, f.registry, true), false);
  assert.equal(sharesPausedReadBudget(ledger, paired, other.registry, true), false);
  assert.equal(Reflect.set(ledger, 'identityRecheck', false), false);
  assert.equal(Reflect.set(paired, 'budget', another), false);
  assert.equal(f.validations, 0); // Metadata matching performs no IO/validation/recovery.
});

test('paused ledger refuses a zero-link CURRENT observation without reopening', async t => {
  const f = await fixture(t);
  const { createPausedReadBudget, claimPausedReopen } = require('../src/worker-registration-state.cjs');
  const budget = createPausedReadBudget(f.registry);
  const reader = f.reader({ budget, identityRecheck: true });
  const lstat = fs.lstat;
  let lookups = 0;
  fs.lstat = async function(file, ...args) {
    const named = await lstat.call(this, file, ...args);
    if (file !== f.file || ++lookups !== 2) return named;
    // Model pathname resolution before rename and inode metadata observed after rename.
    const pin = await fs.open(file, 'r');
    try {
      const before = await pin.stat();
      assert.equal(before.ino, named.ino);
      assert.equal(before.nlink, 1);
      await f.replace();
      const old = await pin.stat();
      const current = await lstat.call(this, file);
      assert.equal(old.ino, before.ino);
      assert.equal(old.nlink, 0);
      assert.notEqual(current.ino, old.ino);
      assert.equal(current.nlink, 1);
      return old;
    } finally { await pin.close(); }
  };
  try {
    await assert.rejects(reader.inspect(), {
      code: 'WORKER_PAUSED_LEDGER_UNVERIFIED', ledgerObservation: { point: 'CURRENT', check: 'LINKS' }
    });
    assert.equal(lookups, 2);
    assert.equal(claimPausedReopen(budget, f.registry, 'ledger'), null);
  } finally { fs.lstat = lstat; }
});
