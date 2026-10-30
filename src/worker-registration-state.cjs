'use strict';
// Private, process-local registration observation. Never a general file retry.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry, MAX_BYTES } = require('./worker-instances.cjs');
const budgets = new WeakMap(), readers = new WeakMap();
const fail = suffix => { throw Object.assign(new Error('WORKER_PAUSED_STATE_UNVERIFIED'), { code: 'WORKER_PAUSED_STATE_' + suffix }); };
const fileFailure = (point, check) => { throw Object.assign(new Error('WORKER_PAUSED_STATE_UNVERIFIED'), {
  code: 'WORKER_PAUSED_STATE_FILE_INVALID', stateFile: Object.freeze({ point, check }) }); };
function createPausedReadBudget(registry) {
  if (!isInstanceRegistry(registry)) fail('OPTIONS_INVALID');
  const budget = Object.freeze({}); budgets.set(budget, { registry, reopened: new Set(), attempts: 0, identityRechecked: false, ledgerIdentityRechecked: false }); return budget;
}
function isPausedReadBudget(budget, registry) { return isInstanceRegistry(registry) && budgets.get(budget)?.registry === registry; }
function claimPausedReopen(budget, registry, kind) {
  if (!isPausedReadBudget(budget, registry) || !['state', 'ledger'].includes(kind)) fail('OPTIONS_INVALID');
  const state = budgets.get(budget);
  // Two fixed files, one claim each, shared across every reader in this operation.
  if (state.reopened.has(kind)) return kind;
  state.reopened.add(kind); return null;
}
// Local opt-in ledger prototype only; never resets the state reader allowance.
function claimPausedLedgerIdentityRecheck(budget, registry) {
  if (!isPausedReadBudget(budget, registry)) fail('OPTIONS_INVALID');
  const state = budgets.get(budget);
  if (state.ledgerIdentityRechecked || state.reopened.has('ledger')) return false;
  state.ledgerIdentityRechecked = true; return true;
}
function attempt(budget, registry) {
  if (!isPausedReadBudget(budget, registry)) fail('OPTIONS_INVALID');
  if (++budgets.get(budget).attempts > 16) fail('READ_LIMIT');
}
function createPausedStateReader({ registry, budget, validate, status, sawRegistering = false, identityRecheck = false }) {
  if (!isPausedReadBudget(budget, registry) || typeof validate !== 'function' || !status || status.phase !== 'starting' ||
      typeof sawRegistering !== 'boolean' || typeof identityRecheck !== 'boolean') fail('OPTIONS_INVALID');
  const expected = structuredClone(status), file = path.join(registry.directory, 'launch-status.json');
  let busy = false, forward = sawRegistering, latest = null;
  function requireFile(st, point, links) {
    // Same predicates and short-circuit order as the former valid()/link check.
    const check = !st.isFile() ? 'TYPE' : st.uid !== process.getuid() ? 'UID' :
      (st.mode & 0o777) !== 0o600 ? 'MODE' : !(st.size <= MAX_BYTES) ? 'SIZE' : !links.includes(st.nlink) ? 'LINKS' : null;
    if (check) fileFailure(point, check);
  }
  async function recheckIdentity(h, observed, point) {
    const shared = budgets.get(budget);
    if (!identityRecheck || shared.identityRechecked || shared.reopened.has('state')) fileFailure(point, 'IDENTITY');
    // Shared across readers; claim before any await. This is no reopen allowance.
    shared.identityRechecked = true;
    await validate(); await registry.check();
    const checked = await h.stat(), detail = point + '_RECHECK';
    requireFile(checked, detail, [0]);
    if (checked.dev !== observed.dev || checked.ino !== observed.ino) fileFailure(detail, 'IDENTITY');
    await validate(); await registry.check();
    // Caller must close/discard the old snapshot and use the original reopen path.
  }
  async function read() {
    if (busy) fail('UNVERIFIED'); busy = true;
    try {
      for (;;) {
        attempt(budget, registry); await validate(); await registry.check();
        let h, replaced = false;
        try {
          h = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
          const before = await h.stat();
          requireFile(before, 'BEFORE', [0, 1]);
          if (before.nlink === 0) replaced = true;
          else {
            const buffer = Buffer.alloc(MAX_BYTES + 1); let size = 0;
            while (size < buffer.length) { const r = await h.read(buffer, size, buffer.length - size, null); if (!r.bytesRead) break; size += r.bytesRead; }
            if (size > MAX_BYTES) fileFailure('BUFFER', 'SIZE');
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
                let value;
                try { value = JSON.parse(buffer.subarray(0, size).toString('utf8')); } catch { fail('DATA_CHANGED'); }
                if (!['starting', 'registering'].includes(value?.phase) || !same({ ...value, phase: expected.phase }, expected) ||
                    forward && value.phase !== 'registering') fail('DATA_CHANGED');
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
                  if (!replaced) {
                    forward ||= value.phase === 'registering'; latest = structuredClone(value); return value;
                  }
                }
              }
            }
          }
        } finally { await h?.close(); }
        if (!replaced) fail('REOPEN_LIMIT');
        const prior = claimPausedReopen(budget, registry, 'state');
        if (prior) fail(prior === 'state' ? 'REOPEN_LIMIT' : 'SHARED_REOPEN_LIMIT');
      }
    } finally { busy = false; }
  }
  const reader = Object.freeze({ read, get latest() { return latest && structuredClone(latest); } });
  readers.set(reader, Object.freeze({ registry, budget, identityRecheck })); return reader;
}
function isPausedStateReader(reader, registry) { return isInstanceRegistry(registry) && readers.get(reader)?.registry === registry; }
// Pure process-local matching: never exposes the budget or reads disk.
function matchesPausedStateReader(reader, registry, identityRecheck, budget = null) {
  const meta = readers.get(reader);
  return isPausedStateReader(reader, registry) && meta.identityRecheck === identityRecheck &&
    (budget === null || isPausedReadBudget(budget, registry) && meta.budget === budget);
}
module.exports = { createPausedReadBudget, isPausedReadBudget, claimPausedReopen, claimPausedLedgerIdentityRecheck, createPausedStateReader, isPausedStateReader, matchesPausedStateReader };
