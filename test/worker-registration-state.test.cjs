'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { openInstanceRegistry } = require('../src/worker-instances.cjs');
const { createPausedReadBudget, claimPausedReopen, createPausedStateReader, isPausedStateReader } = require('../src/worker-registration-state.cjs');
const { createPausedLedgerReader } = require('../src/worker-registration-ledger.cjs');
async function fixture(t) {
  const base = await mkTempDir('.lb-slr1-check-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'p'), directory = path.join(base, 's');
  await fs.mkdir(root, { mode: 0o700 }); await fs.mkdir(directory, { mode: 0o700 });
  const st = await fs.stat(root), context = { bootId: (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim(),
    workerRuntimeInstanceId: crypto.randomUUID(), workspace: { id: 'slr1-local', root, dev: String(st.dev), ino: String(st.ino) },
    deadline: new Date(Date.now() + 30000).toISOString(), authorizationHash: 'a'.repeat(64) };
  const registry = await openInstanceRegistry({ directory, context });
  const status = { version: 2, mode: 'staged-guard', phase: 'starting', launchId: crypto.randomUUID(), generations: { worker: crypto.randomUUID() } };
  const file = path.join(directory, 'launch-status.json');
  await fs.writeFile(file, JSON.stringify(status), { mode: 0o600 });
  const f = { registry, file, status, allowed: true, paused: true, now: Date.now(), validations: 0 };
  f.validate = async () => {
    f.validations++;
    if (!f.allowed || !f.paused || f.now >= Date.parse(context.deadline)) throw new Error('ORIGINAL_SCOPE_REFUSED');
    await registry.check();
  };
  f.budget = createPausedReadBudget(registry);
  f.reader = () => createPausedStateReader({ registry, status, validate: f.validate, budget: f.budget });
  f.ledger = () => createPausedLedgerReader({ registry, entries: [], validate: f.validate, budget: f.budget });
  f.replace = async (name = file, value = status) => {
    await fs.writeFile(name + '.next', JSON.stringify(value), { mode: 0o600 }); await fs.rename(name + '.next', name);
  };
  return f;
}
async function inject(file, change, operation) {
  const original = fs.open; let opens = 0;
  fs.open = async function(name, ...args) {
    const h = await original(name, ...args);
    try { if (name === file) await change(++opens, h); } catch (error) { await h.close(); throw error; }
    return h;
  };
  try { await operation(() => opens); } finally { fs.open = original; }
}
for (const phase of ['starting', 'registering']) test(`SLR1: ${phase} replacement discards old handle once and preserves strict ordinary reads`, async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f.file, async n => { if (n === 1) await f.replace(f.file, { ...f.status, phase }); }, async opens => {
    assert.deepEqual(await reader.read(), { ...f.status, phase }); assert.equal(opens(), 2);
    assert.ok(f.validations >= 3);
  });
  const copy = reader.latest; copy.launchId = 'changed'; assert.equal(reader.latest.launchId, f.status.launchId);
  await inject(f.file, async n => { if (n === 1) await f.replace(); }, async opens => {
    await assert.rejects(f.registry.read('launch-status.json'), /PRIVATE_STATE_INVALID/); assert.equal(opens(), 1);
  });
});
test('SLR1: two replacements refuse without a third open', async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f.file, () => f.replace(), async opens => {
    await assert.rejects(reader.read(), { code: 'WORKER_PAUSED_STATE_REOPEN_LIMIT' }); assert.equal(opens(), 2);
  });
});
for (const first of ['status', 'ledger']) test(`SLR2: ${first} then the other file may each recover once, but fresh readers cannot claim a third recovery`, async t => {
  const f = await fixture(t), ledgerFile = path.join(f.registry.directory, 'ledger.json'), value = await f.registry.inspect();
  const recover = async (kind, permitted) => inject(kind === 'status' ? f.file : ledgerFile,
    async n => { if (n === 1) await f.replace(kind === 'status' ? f.file : ledgerFile, kind === 'status' ? f.status : value); },
    async opens => {
      // A fresh reader each time must still share the operation's typed budget.
      const promise = kind === 'status' ? f.reader().read() : f.ledger().inspect();
      if (permitted) { await promise; assert.equal(opens(), 2); }
      else { await assert.rejects(promise, { code: kind === 'status' ? 'WORKER_PAUSED_STATE_REOPEN_LIMIT' : 'WORKER_PAUSED_LEDGER_REOPEN_LIMIT' }); assert.equal(opens(), 1); }
    });
  const other = first === 'status' ? 'ledger' : 'status';
  await recover(first, true); await recover(other, true);
  await recover(first, false); await recover(other, false);
});
for (const kind of ['status', 'ledger']) test(`SLR2: a second ${kind} recovery is refused before the other file consumes its allowance`, async t => {
  const f = await fixture(t), file = kind === 'status' ? f.file : path.join(f.registry.directory, 'ledger.json');
  const value = kind === 'status' ? f.status : await f.registry.inspect();
  const operation = () => kind === 'status' ? f.reader().read() : f.ledger().inspect();
  await inject(file, async n => { if (n === 1) await f.replace(file, value); }, async opens => { await operation(); assert.equal(opens(), 2); });
  await inject(file, async n => { if (n === 1) await f.replace(file, value); }, async opens => {
    await assert.rejects(operation(), { code: kind === 'status' ? 'WORKER_PAUSED_STATE_REOPEN_LIMIT' : 'WORKER_PAUSED_LEDGER_REOPEN_LIMIT' }); assert.equal(opens(), 1);
  });
});
test('SLR2: only the two fixed file kinds can consume budget claims', async t => {
  const f = await fixture(t);
  for (const kind of ['lease', '__proto__', 'other', null]) assert.throws(() => claimPausedReopen(f.budget, f.registry, kind), { code: 'WORKER_PAUSED_STATE_OPTIONS_INVALID' });
  assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), null);
  assert.equal(claimPausedReopen(f.budget, f.registry, 'ledger'), null);
  assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), 'state');
  assert.equal(claimPausedReopen(f.budget, f.registry, 'ledger'), 'ledger');
});
test('SLR1: attempt cap is shared across reader objects and refusal performs no seventeenth open', async t => {
  const f = await fixture(t); let opens = 0;
  await inject(f.file, () => { opens++; }, async () => {
    for (let i = 0; i < 16; i++) await f.reader().read();
    await assert.rejects(f.reader().read(), { code: 'WORKER_PAUSED_STATE_READ_LIMIT' }); assert.equal(opens, 16);
  });
});
test('SLR1: forward phase cannot roll back across reads and latest is not an old scope snapshot', async t => {
  const f = await fixture(t), reader = f.reader(); await reader.read();
  await f.replace(f.file, { ...f.status, phase: 'registering' }); await reader.read();
  assert.equal(reader.latest.phase, 'registering');
  await f.replace(); await assert.rejects(reader.read(), { code: 'WORKER_PAUSED_STATE_DATA_CHANGED' });
});
for (const change of ['mode', 'symlink', 'hardlink', 'size', 'json', 'launch', 'generations', 'extra', 'missing']) test(`SLR1: reopened ${change} refuses without recovery replay`, async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f.file, async n => {
    if (n !== 1) return;
    await f.replace();
    if (change === 'mode') await fs.chmod(f.file, 0o644);
    if (change === 'symlink') { await fs.rename(f.file, f.file + '.original'); await fs.symlink(f.file + '.original', f.file); }
    if (change === 'hardlink') await fs.link(f.file, f.file + '.hardlink');
    if (change === 'size') await fs.writeFile(f.file, Buffer.alloc(65537));
    if (change === 'json') await fs.writeFile(f.file, '{');
    if (change === 'launch') await f.replace(f.file, { ...f.status, launchId: crypto.randomUUID() });
    if (change === 'generations') await f.replace(f.file, { ...f.status, generations: {} });
    if (change === 'extra') await f.replace(f.file, { ...f.status, unknown: true });
    if (change === 'missing') await fs.unlink(f.file);
  }, async opens => { await assert.rejects(reader.read()); assert.equal(opens(), change === 'missing' || change === 'symlink' ? 1 : 2); });
});
for (const change of ['revoked', 'unpaused', 'expired']) test(`SLR1: ${change} before reopen refuses using the original scope`, async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f.file, async () => {
    await f.replace();
    if (change === 'revoked') f.allowed = false;
    if (change === 'unpaused') f.paused = false;
    if (change === 'expired') f.now = Date.parse(f.registry.context.deadline);
  }, async opens => { await assert.rejects(reader.read(), /ORIGINAL_SCOPE_REFUSED/); assert.equal(opens(), 1); });
});
test('SLR1: invalid old attributes refuse before claiming a reopen', async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f.file, async () => { await fs.chmod(f.file, 0o644); await f.replace(); }, async opens => {
    await assert.rejects(reader.read(), { code: 'WORKER_PAUSED_STATE_FILE_INVALID' }); assert.equal(opens(), 1);
  });
});
test('SLR1: replacement after data read or final scope validation is checked before accepting a snapshot', async t => {
  for (const point of ['read', 'validation']) {
    const f = await fixture(t); let changed = false;
    if (point === 'validation') {
      const validate = f.validate;
      f.validate = async () => { await validate(); if (f.validations === 2) { changed = true; await f.replace(); } };
    }
    const reader = f.reader();
    await inject(f.file, async (n, h) => {
      if (n !== 1 || point !== 'read') return;
      const original = h.read.bind(h);
      h.read = async (...args) => { const r = await original(...args); if (!changed) { changed = true; await f.replace(); } return r; };
    }, async opens => { await reader.read(); assert.equal(changed, true); assert.equal(opens(), 2); });
  }
});
test('SLR1: readers and budgets cannot be cloned, moved to another registry or selected for ordinary native scope', async t => {
  const f = await fixture(t), other = await fixture(t), reader = f.reader();
  assert.equal(isPausedStateReader(reader, f.registry), true); assert.equal(isPausedStateReader(reader, other.registry), false);
  assert.equal(isPausedStateReader(JSON.parse('{}'), f.registry), false);
  assert.throws(() => createPausedStateReader({ registry: f.registry, status: f.status, validate: f.validate, budget: {} }));
  assert.throws(() => createPausedLedgerReader({ registry: other.registry, entries: [], validate: f.validate, budget: f.budget }));
  const { nativeLaunchScope } = require('../src/worker-submission.cjs');
  for (const options of [{ pausedStateReader: reader }, { role: 'controller', registrationView: true, pausedStateReader: {} },
    { role: 'controller', registrationView: true, pausedStateReader: other.reader() }]) {
    await assert.rejects(nativeLaunchScope(f.registry, options), { code: 'WORKER_NATIVE_SCOPE_CHANGED' });
  }
});

test('SLR1: wrong old UID refuses before reopening even when the old inode is unlinked', async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f.file, async (n, h) => {
    if (n !== 1) return;
    await f.replace();
    const stat = h.stat.bind(h);
    h.stat = async () => { const value = await stat(); value.uid = process.getuid() + 1; return value; };
  }, async opens => { await assert.rejects(reader.read(), { code: 'WORKER_PAUSED_STATE_FILE_INVALID' }); assert.equal(opens(), 1); });
});
test('SLR1: a reader pinned to a completed forward view refuses starting immediately', async t => {
  const f = await fixture(t);
  const reader = createPausedStateReader({ registry: f.registry, status: f.status, validate: f.validate, budget: f.budget, sawRegistering: true });
  await assert.rejects(reader.read(), { code: 'WORKER_PAUSED_STATE_DATA_CHANGED' });
});
test('SLR1: a path mismatch without an observed zero-link stat refuses without claiming recovery', async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f.file, async (n, h) => {
    if (n !== 1) return;
    const stat = h.stat.bind(h); let stats = 0;
    h.stat = async () => { const value = await stat(); if (++stats === 2) await f.replace(); return value; };
  }, async opens => { await assert.rejects(reader.read(), { code: 'WORKER_PAUSED_STATE_FILE_INVALID' }); assert.equal(opens(), 1); });
});
test('SLR1: an I/O exception is refused without a recovery open', async t => {
  const f = await fixture(t), reader = f.reader();
  await inject(f.file, async (n, h) => {
    h.read = async () => { throw Object.assign(new Error('synthetic-private-message'), { code: 'EIO' }); };
  }, async opens => { await assert.rejects(reader.read(), { code: 'EIO' }); assert.equal(opens(), 1); });
});
function expectFilePoint(error, point, check) {
  assert.equal(error.code, 'WORKER_PAUSED_STATE_FILE_INVALID');
  assert.deepEqual(error.stateFile, { point, check }); assert.ok(Object.isFrozen(error.stateFile)); return true;
}
function altered(stat, check) {
  const copy = Object.create(stat);
  if (check === 'TYPE') copy.isFile = () => false;
  else if (check === 'UID') copy.uid = process.getuid() + 1;
  else if (check === 'MODE') copy.mode = stat.mode & ~0o777 | 0o644;
  else if (check === 'SIZE') copy.size = 65537;
  else if (check === 'LINKS') copy.nlink = 2;
  return copy;
}
for (const [point, index] of [['BEFORE', 1], ['AFTER', 2], ['FINAL', 3]]) {
  for (const check of ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS']) test(`A33: ${point}/${check} refuses with a fixed observation and no recovery`, async t => {
    const f = await fixture(t);
    await inject(f.file, async (n, h) => {
      const stat = h.stat.bind(h); let reads = 0;
      h.stat = async () => { const value = await stat(); return ++reads === index ? altered(value, check) : value; };
    }, async opens => {
      await assert.rejects(f.reader().read(), e => expectFilePoint(e, point, check)); assert.equal(opens(), 1);
      assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), null);
    });
  });
}
for (const [point, index] of [['NAMED', 1], ['CURRENT', 2]]) {
  for (const check of ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS']) test(`A33: ${point}/${check} does not become an identity recovery`, async t => {
    const f = await fixture(t), original = fs.lstat; let reads = 0;
    fs.lstat = async function(file, ...args) {
      const value = await original.call(this, file, ...args);
      return file === f.file && ++reads === index ? altered(value, check) : value;
    };
    try {
      await assert.rejects(f.reader().read(), e => expectFilePoint(e, point, check));
      assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), null);
    } finally { fs.lstat = original; }
  });
}
for (const [point, index] of [['NAMED', 2], ['CURRENT', 3]]) test(`A33: a genuine publication after stat reaches ${point}/IDENTITY without a recovery`, async t => {
  const f = await fixture(t), reader = f.reader(); let closedHandle;
  await inject(f.file, async (n, h) => {
    closedHandle = h; const stat = h.stat.bind(h); let reads = 0;
    h.stat = async () => { const value = await stat(); if (++reads === index) await f.replace(f.file, { ...f.status, phase: 'registering' }); return value; };
  }, async opens => {
    await assert.rejects(reader.read(), e => expectFilePoint(e, point, 'IDENTITY'));
    assert.equal(opens(), 1); assert.equal(reader.latest, null);
    assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), null);
    await assert.rejects(closedHandle.stat(), { code: 'EBADF' });
  });
});
test('A33: growth beyond the read cap is BUFFER/SIZE and never reopens', async t => {
  const f = await fixture(t);
  await inject(f.file, async (n, h) => {
    const stat = h.stat.bind(h); let grown = false;
    h.stat = async () => { const value = await stat(); if (!grown) { grown = true; await fs.appendFile(f.file, ' '.repeat(65537)); } return value; };
  }, async opens => {
    await assert.rejects(f.reader().read(), e => expectFilePoint(e, 'BUFFER', 'SIZE')); assert.equal(opens(), 1);
  });
});

// IR1 is selected only by these local reader tests, never by the production gate.
function ir1Reader(f, options = {}) {
  return createPausedStateReader({ registry: f.registry, budget: f.budget, validate: f.validate,
    status: f.status, identityRecheck: true, ...options });
}
for (const [point, index] of [['NAMED', 2], ['CURRENT', 3]]) test(`IR1: ${point} genuine publication rechecks once and returns only the new snapshot`, async t => {
  const f = await fixture(t), reader = ir1Reader(f); let stats = 0, first;
  await inject(f.file, async (n, h) => {
    if (n !== 1) return;
    first = h; const stat = h.stat.bind(h);
    h.stat = async () => { const value = await stat(); if (++stats === index) await f.replace(f.file, { ...f.status, phase: 'registering' }); return value; };
  }, async opens => {
    assert.deepEqual(await reader.read(), { ...f.status, phase: 'registering' });
    assert.equal(stats, index + 1); assert.equal(opens(), 2); assert.equal(reader.latest.phase, 'registering');
    await assert.rejects(first.stat(), { code: 'EBADF' });
    assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), 'state');
    assert.equal(claimPausedReopen(f.budget, f.registry, 'ledger'), null);
  });
});
async function ir1Race(f, index, { publish, recheck } = {}, operation) {
  const stats = []; let first;
  await inject(f.file, async (n, h) => {
    stats[n - 1] = 0; if (n === 1) first = h;
    const stat = h.stat.bind(h);
    h.stat = async () => {
      const value = await stat(), count = ++stats[n - 1];
      if (n === 1 && count === index) await (publish ? publish() : f.replace(f.file, { ...f.status, phase: 'registering' }));
      if (n === 1 && count === index + 1 && recheck) return recheck(value);
      return value;
    };
  }, opens => operation({ opens, stats, first: () => first }));
}
test('IR1: only a boolean selects the local option', async t => {
  const f = await fixture(t);
  for (const value of [null, 0, 1, 'true', {}, []])
    assert.throws(() => ir1Reader(f, { identityRecheck: value }), { code: 'WORKER_PAUSED_STATE_OPTIONS_INVALID' });
});
for (const [point, index] of [['NAMED', 2], ['CURRENT', 3]]) {
  test(`IR1: ${point} explicit false retains immediate refusal and no extra stat`, async t => {
    const f = await fixture(t), reader = ir1Reader(f, { identityRecheck: false });
    await ir1Race(f, index, {}, async ({ opens, stats }) => {
      await assert.rejects(reader.read(), e => expectFilePoint(e, point, 'IDENTITY'));
      assert.equal(opens(), 1); assert.equal(stats[0], index); assert.equal(reader.latest, null);
    });
  });
  for (const check of ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS', 'IDENTITY', 'EIO']) test(`IR1: ${point} recheck ${check} refuses without reopening`, async t => {
    const f = await fixture(t), reader = ir1Reader(f);
    await ir1Race(f, index, { recheck(value) {
      if (check === 'EIO') throw Object.assign(new Error('private path'), { code: 'EIO' });
      if (check === 'IDENTITY') { const copy = Object.create(value); copy.ino = value.ino + 1; return copy; }
      return altered(value, check);
    } }, async ({ opens, stats, first }) => {
      await assert.rejects(reader.read(), e => check === 'EIO' ? e.code === 'EIO' : expectFilePoint(e, point + '_RECHECK', check));
      assert.equal(opens(), 1); assert.equal(stats[0], index + 1); assert.equal(reader.latest, null);
      assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), null);
      await assert.rejects(first().stat(), { code: 'EBADF' });
    });
  });
  test(`IR1: ${point} still-linked old inode cannot authorize a reopen`, async t => {
    const f = await fixture(t), reader = ir1Reader(f);
    await ir1Race(f, index, { async publish() { await fs.rename(f.file, f.file + '.kept'); await f.replace(); } }, async ({ opens, stats }) => {
      await assert.rejects(reader.read(), e => expectFilePoint(e, point + '_RECHECK', 'LINKS'));
      assert.equal(opens(), 1); assert.equal(stats[0], index + 1); assert.equal(reader.latest, null);
      assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), null);
    });
  });
  for (const when of ['before', 'after']) for (const change of ['revoked', 'unpaused', 'expired', 'registry'])
    test(`IR1: ${point} ${change} ${when} recheck refuses under the original scope`, async t => {
      const f = await fixture(t); let changed = false;
      const mutate = () => { changed = true; if (change === 'revoked') f.allowed = false;
        if (change === 'unpaused') f.paused = false; if (change === 'expired') f.now = Number.MAX_SAFE_INTEGER; };
      const validate = f.validate;
      f.validate = async () => { if (changed && change === 'registry') throw new Error('ORIGINAL_REGISTRY_REFUSED'); await validate(); };
      const reader = ir1Reader(f);
      await ir1Race(f, index, { async publish() { await f.replace(); if (when === 'before') mutate(); },
        recheck(value) { if (when === 'after') mutate(); return value; } }, async ({ opens, stats }) => {
        await assert.rejects(reader.read(), /ORIGINAL_(SCOPE|REGISTRY)_REFUSED/);
        assert.equal(opens(), 1); assert.equal(stats[0], index + (when === 'after' ? 1 : 0));
        assert.equal(reader.latest, null); assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), null);
      });
    });
  test(`IR1: ${point} used state allowance refuses without extra stat`, async t => {
    const f = await fixture(t); assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), null);
    await ir1Race(f, index, {}, async ({ opens, stats }) => {
      await assert.rejects(ir1Reader(f).read(), e => expectFilePoint(e, point, 'IDENTITY'));
      assert.equal(opens(), 1); assert.equal(stats[0], index);
    });
  });
}
test('IR1: a failed recheck cannot be refreshed by a new reader sharing the operation', async t => {
  const f = await fixture(t);
  await ir1Race(f, 2, { async publish() { await fs.rename(f.file, f.file + '.kept'); await f.replace(); } }, async ({ stats }) => {
    await assert.rejects(ir1Reader(f).read(), e => expectFilePoint(e, 'NAMED_RECHECK', 'LINKS'));
    assert.equal(stats[0], 3);
  });
  await ir1Race(f, 2, {}, async ({ opens, stats }) => {
    await assert.rejects(ir1Reader(f).read(), e => expectFilePoint(e, 'NAMED', 'IDENTITY'));
    assert.equal(opens(), 1); assert.equal(stats[0], 2);
    assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), null);
  });
});
for (const bad of ['json', 'launch', 'rollback', 'mode', 'symlink', 'hardlink', 'again']) test(`IR1: reopened ${bad} is fully verified and never gains another reopen`, async t => {
  const f = await fixture(t), reader = ir1Reader(f, { sawRegistering: bad === 'rollback' });
  await ir1Race(f, 2, { async publish() {
    await f.replace(f.file, { ...f.status, phase: 'registering' });
  }, async recheck(value) {
    if (bad === 'json') await fs.writeFile(f.file, '{');
    if (bad === 'launch') await f.replace(f.file, { ...f.status, launchId: 'changed' });
    if (bad === 'rollback') await f.replace();
    if (bad === 'mode') await fs.chmod(f.file, 0o644);
    if (bad === 'symlink') { await fs.rename(f.file, f.file + '.target'); await fs.symlink(f.file + '.target', f.file); }
    if (bad === 'hardlink') await fs.link(f.file, f.file + '.link');
    return value;
  } }, async ({ opens, stats }) => {
    // A further publication on the second open must use the already spent state allowance.
    const open = fs.open;
    if (bad === 'again') fs.open = async function(file, ...args) {
      const h = await open.call(this, file, ...args);
      if (file === f.file && opens() === 2) await f.replace(); return h;
    };
    try {
      await assert.rejects(reader.read()); assert.equal(opens(), bad === 'symlink' ? 1 : 2);
      assert.equal(stats[0], 3); assert.equal(reader.latest, null);
      assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), 'state');
    } finally { fs.open = open; }
  });
});
test('IR1: ledger allowance remains independent and exhausted attempts forbid a new open', async t => {
  const f = await fixture(t); assert.equal(claimPausedReopen(f.budget, f.registry, 'ledger'), null);
  await ir1Race(f, 2, {}, async ({ opens }) => { await ir1Reader(f).read(); assert.equal(opens(), 2); });
  // Two attempts above plus fourteen ordinary reads exhaust the original operation cap.
  for (let n = 0; n < 14; n++) await ir1Reader(f).read();
  await inject(f.file, () => assert.fail('seventeenth open'), async () => {
    await assert.rejects(ir1Reader(f).read(), { code: 'WORKER_PAUSED_STATE_READ_LIMIT' });
  });
});
test('IR1: concurrent reads on the same reader retain the busy refusal', async t => {
  const f = await fixture(t), reader = ir1Reader(f); let release, entered;
  const waiting = new Promise(r => { entered = r; }), blocked = new Promise(r => { release = r; });
  const validate = f.validate;
  f.validate = async () => { entered(); await blocked; await validate(); };
  // Reader captures the callback at creation, so create it after installing the controlled validation.
  const guarded = ir1Reader(f), pending = guarded.read(); await waiting;
  try { await assert.rejects(guarded.read(), { code: 'WORKER_PAUSED_STATE_UNVERIFIED' }); }
  finally { release(); await pending; }
  assert.equal(reader.latest, null);
});
for (const [point, index] of [['NAMED', 1], ['CURRENT', 2]]) for (const check of ['TYPE', 'UID', 'MODE', 'SIZE', 'LINKS'])
  test(`IR1: enabled option cannot recover ${point}/${check} before identity verification`, async t => {
    const f = await fixture(t), original = fs.lstat; let names = 0, stats = 0;
    fs.lstat = async function(file, ...args) {
      const value = await original.call(this, file, ...args);
      return file === f.file && ++names === index ? altered(value, check) : value;
    };
    try {
      await inject(f.file, async (n, h) => {
        const stat = h.stat.bind(h); h.stat = async () => { stats++; return stat(); };
      }, async opens => {
        await assert.rejects(ir1Reader(f).read(), e => expectFilePoint(e, point, check));
        assert.equal(stats, index + 1); assert.equal(opens(), 1);
        assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), null);
      });
    } finally { fs.lstat = original; }
  });
test('IR1: failed close after a verified recheck never reopens or retries close', async t => {
  const f = await fixture(t); let closes = 0;
  await inject(f.file, async (n, h) => {
    const stat = h.stat.bind(h), close = h.close.bind(h); let stats = 0;
    h.stat = async () => { const value = await stat(); if (++stats === 2) await f.replace(); return value; };
    h.close = async () => { closes++; await close(); throw Object.assign(new Error('private close failure'), { code: 'EIO' }); };
  }, async opens => {
    await assert.rejects(ir1Reader(f).read(), { code: 'EIO' });
    assert.equal(opens(), 1); assert.equal(closes, 1); assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), null);
  });
});

// NS1: model a pathname lookup resolving the old inode just before rename,
// then fetching its metadata after unlink. All metadata comes from real files;
// this controlled split models the kernel window, not a claim of reproducing
// its exact VFS scheduling with an unmodified lstat syscall.
for (const policy of ['registration-readonly-v1', 'registration-readonly-ir1-v1', 'registration-readonly-lir1-v1'])
  for (const [point, index] of [['NAMED', 1], ['CURRENT', 2]])
    test('NS1: ' + policy + ' refuses a real unlinked inode at ' + point + ' without spending recovery', async t => {
      const f = await fixture(t), mode = require('../src/worker-registration-policy.cjs').policyMode(policy);
      const reader = createPausedStateReader({ registry: f.registry, budget: f.budget, validate: f.validate,
        status: f.status, identityRecheck: mode.identityRecheck });
      const original = fs.lstat; let names = 0, observed;
      fs.lstat = async function(file, ...args) {
        const named = await original(file, ...args);
        if (file !== f.file || ++names !== index) return named;
        const pin = await fs.open(file, 'r');
        try {
          assert.equal((await pin.stat()).ino, named.ino);
          await f.replace(f.file, { ...f.status, phase: 'registering' });
          observed = await pin.stat(); assert.equal(observed.ino, named.ino); assert.equal(observed.nlink, 0);
          return observed;
        } finally { await pin.close(); }
      };
      try {
        await assert.rejects(reader.read(), e => expectFilePoint(e, point, 'LINKS'));
        assert.equal(observed.nlink, 0); assert.equal(reader.latest, null);
        assert.equal(claimPausedReopen(f.budget, f.registry, 'state'), null, 'the links refusal must not consume or gain recovery');
      } finally { fs.lstat = original; }
    });
