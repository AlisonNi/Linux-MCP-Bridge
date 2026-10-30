'use strict';
// A process-local, denial-only reader. It cannot select paths, leases or actions.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry, MAX_BYTES } = require('./worker-instances.cjs');
const { isPausedReadBudget, claimPausedReopen, claimPausedLedgerIdentityRecheck, matchesPausedStateReader } = require('./worker-registration-state.cjs');
const readers = new WeakMap();
const fail = (suffix = 'UNVERIFIED', point, check) => { throw Object.assign(new Error('WORKER_PAUSED_LEDGER_UNVERIFIED'), {
  code: 'WORKER_PAUSED_LEDGER_' + suffix, ...(point ? { ledgerObservation: Object.freeze({ point, check }) } : {}) }); };
function createPausedLedgerReader({ registry, validate, entries, budget = null, identityRecheck = false }) {
  if (!isInstanceRegistry(registry) || typeof validate !== 'function' || !Array.isArray(entries) || budget !== null && !isPausedReadBudget(budget, registry) || typeof identityRecheck !== 'boolean' ||
      identityRecheck && !isPausedReadBudget(budget, registry)) fail('UNVERIFIED', 'OPTIONS', 'INPUT');
  let reopened = false, busy = false;
  const expected = structuredClone(entries);
  function requireFile(st, point, links, suffix = 'UNVERIFIED') {
    // Preserve the former valid()/link predicates, order and error code.
    const check = !st.isFile() ? 'TYPE' : st.uid !== process.getuid() ? 'UID' :
      (st.mode & 0o777) !== 0o600 ? 'MODE' : !(st.size <= MAX_BYTES) ? 'SIZE' : !links.includes(st.nlink) ? 'LINKS' : null;
    if (check) fail(suffix, point, check);
  }
  async function recheckIdentity(h, observed, point) {
    // Claim synchronously across every reader sharing this genuine operation budget.
    if (!identityRecheck || !claimPausedLedgerIdentityRecheck(budget, registry)) fail('UNVERIFIED', point, 'IDENTITY');
    await validate(); await registry.check();
    const checked = await h.stat(), detail = point + '_RECHECK';
    requireFile(checked, detail, [0]);
    if (checked.dev !== observed.dev || checked.ino !== observed.ino) fail('UNVERIFIED', detail, 'IDENTITY');
    await validate(); await registry.check();
    // Caller discards this descriptor, then consumes the original reopen allowance.
  }
  async function inspect() {
    if (busy) fail('UNVERIFIED', 'ENTRY', 'BUSY'); busy = true;
    try {
      for (;;) {
        await validate(); await registry.check();
        let h, replaced = false;
        try {
          const file = path.join(registry.directory, 'ledger.json');
          h = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
          const before = await h.stat();
          requireFile(before, 'BEFORE', [0, 1], 'FILE_INVALID');
          if (before.nlink === 0) replaced = true;
          else {
            const buffer = Buffer.alloc(MAX_BYTES + 1); let size = 0;
            while (size < buffer.length) { const r = await h.read(buffer, size, buffer.length - size, null); if (!r.bytesRead) break; size += r.bytesRead; }
            if (size > MAX_BYTES) fail('UNVERIFIED', 'BUFFER', 'SIZE');
            const after = await h.stat();
            requireFile(after, 'AFTER', [0, 1]);
            if (after.nlink === 0) replaced = true;
            else {
              const named = await fs.lstat(file);
              requireFile(named, 'NAMED', [1]);
              if (named.dev !== after.dev || named.ino !== after.ino) {
                await recheckIdentity(h, after, 'NAMED'); replaced = true;
              }
              if (!replaced) {
                const ledger = registry.validateLedger(JSON.parse(buffer.subarray(0, size).toString('utf8')));
                if (!same(ledger.entries, expected)) fail('DATA_CHANGED');
                await validate(); await registry.check();
                const final = await h.stat();
                requireFile(final, 'FINAL', [0, 1]);
                if (final.nlink === 0) replaced = true;
                else {
                  const current = await fs.lstat(file);
                  requireFile(current, 'CURRENT', [1]);
                  if (current.dev !== final.dev || current.ino !== final.ino) {
                    await recheckIdentity(h, final, 'CURRENT'); replaced = true;
                  }
                  if (!replaced) return ledger;
                }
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
  const reader = Object.freeze({ inspect }); readers.set(reader, Object.freeze({ registry, budget, identityRecheck })); return reader;
}
function isPausedLedgerReader(reader, registry) { return readers.get(reader)?.registry === registry && isInstanceRegistry(registry); }
function matchesPausedLedgerReader(reader, registry, identityRecheck) {
  return isPausedLedgerReader(reader, registry) && readers.get(reader).identityRecheck === identityRecheck;
}
function sharesPausedReadBudget(ledgerReader, stateReader, registry, stateIdentityRecheck) {
  if (!isPausedLedgerReader(ledgerReader, registry)) return false;
  const { budget } = readers.get(ledgerReader);
  return isPausedReadBudget(budget, registry) && matchesPausedStateReader(stateReader, registry, stateIdentityRecheck, budget);
}
module.exports = { createPausedLedgerReader, isPausedLedgerReader, matchesPausedLedgerReader, sharesPausedReadBudget };
