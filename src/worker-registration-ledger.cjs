'use strict';
// A process-local, denial-only reader. It cannot select paths, leases or actions.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry, MAX_BYTES } = require('./worker-instances.cjs');
const { isPausedReadBudget, claimPausedReopen } = require('./worker-registration-state.cjs');
const readers = new WeakMap();
const fail = (suffix = 'UNVERIFIED') => { throw Object.assign(new Error('WORKER_PAUSED_LEDGER_UNVERIFIED'), { code: 'WORKER_PAUSED_LEDGER_' + suffix }); };
function createPausedLedgerReader({ registry, validate, entries, budget = null }) {
  if (!isInstanceRegistry(registry) || typeof validate !== 'function' || !Array.isArray(entries) || budget !== null && !isPausedReadBudget(budget, registry)) fail();
  let reopened = false, busy = false;
  const expected = structuredClone(entries);
  async function inspect() {
    if (busy) fail(); busy = true;
    try {
      for (;;) {
        await validate(); await registry.check();
        let h, replaced = false;
        try {
          const file = path.join(registry.directory, 'ledger.json');
          h = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
          const valid = st => st.isFile() && st.uid === process.getuid() && (st.mode & 0o777) === 0o600 && st.size <= MAX_BYTES;
          const before = await h.stat();
          if (!valid(before) || ![0, 1].includes(before.nlink)) fail('FILE_INVALID');
          if (before.nlink === 0) replaced = true;
          else {
            const buffer = Buffer.alloc(MAX_BYTES + 1); let size = 0;
            while (size < buffer.length) { const r = await h.read(buffer, size, buffer.length - size, null); if (!r.bytesRead) break; size += r.bytesRead; }
            if (size > MAX_BYTES) fail();
            const after = await h.stat();
            if (!valid(after) || ![0, 1].includes(after.nlink)) fail();
            if (after.nlink === 0) replaced = true;
            else {
              const named = await fs.lstat(file);
              if (!valid(named) || named.nlink !== 1 || named.dev !== after.dev || named.ino !== after.ino) fail();
              const ledger = registry.validateLedger(JSON.parse(buffer.subarray(0, size).toString('utf8')));
              if (!same(ledger.entries, expected)) fail('DATA_CHANGED');
              await validate(); await registry.check();
              const final = await h.stat();
              if (!valid(final) || ![0, 1].includes(final.nlink)) fail();
              if (final.nlink === 0) replaced = true;
              else {
                const current = await fs.lstat(file);
                if (!valid(current) || current.nlink !== 1 || current.dev !== final.dev || current.ino !== final.ino) fail();
                return ledger;
              }
            }
          }
        } finally { await h?.close(); }
        // The unlinked descriptor is always discarded. Only this exact condition
        // permits one reopen across all scope/owner observations in this reader.
        if (!replaced || reopened) fail('REOPEN_LIMIT');
        const prior = budget ? claimPausedReopen(budget, registry, 'ledger') : null;
        if (prior) fail(prior === 'ledger' ? 'REOPEN_LIMIT' : 'SHARED_REOPEN_LIMIT');
        reopened = true;
      }
    } finally { busy = false; }
  }
  const reader = Object.freeze({ inspect }); readers.set(reader, registry); return reader;
}
function isPausedLedgerReader(reader, registry) { return readers.get(reader) === registry && isInstanceRegistry(registry); }
module.exports = { createPausedLedgerReader, isPausedLedgerReader };
