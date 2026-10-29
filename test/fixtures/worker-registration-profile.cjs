'use strict';
// Test-process instrumentation only. Fixed categories, bounded counters/events.
const { AsyncLocalStorage } = require('node:async_hooks');
const fs = require('node:fs/promises');
const path = require('node:path');
const EVENTS = ['state-open', 'state-published', 'ledger-open', 'ledger-active-published', 'shared-refusal', 'internal-verified'];
function registrationProbe(f, { afterOpen = async () => {}, beforeRename = async () => {}, afterRename = async () => {} } = {}) {
  const scope = new AsyncLocalStorage(), started = process.hrtime.bigint();
  const counts = { stateOpens: 0, ledgerOpens: 0, registryChecks: 0, registryReads: 0, ownerReads: 0 };
  const events = []; let restored = false, gateElapsedMs = null;
  const original = { open: fs.open, rename: fs.rename, check: f.registry.check, read: f.registry.read };
  const kind = file => file === path.join(f.directory, 'launch-status.json') ? 'state' : file === path.join(f.directory, 'ledger.json') ? 'ledger' : 'other';
  const increment = field => { counts[field] = Math.min(65535, counts[field] + 1); };
  const elapsed = () => Math.min(60000, Math.max(0, Number((process.hrtime.bigint() - started) / 1000000n)));
  fs.open = async function(file, ...args) {
    const handle = await original.open(file, ...args);
    if (scope.getStore() === 'gate') {
      const category = kind(file);
      if (category !== 'other') increment(category === 'state' ? 'stateOpens' : 'ledgerOpens');
      try { await afterOpen(category, handle); } catch (error) { await handle.close(); throw error; }
    }
    return handle;
  };
  fs.rename = async function(from, to) {
    const category = kind(to);
    await beforeRename(category); const result = await original.rename(from, to); await afterRename(category); return result;
  };
  f.registry.check = async function() { if (scope.getStore() === 'gate') increment('registryChecks'); return original.check.call(this); };
  f.registry.read = async function(name) {
    if (scope.getStore() === 'gate') { increment('registryReads'); if (name === 'launch-owner.json') increment('ownerReads'); }
    return original.read.call(this, name);
  };
  return Object.freeze({ run: operation => scope.run('gate', async () => {
    const start = process.hrtime.bigint();
    try { return await operation(); } finally { gateElapsedMs = Math.min(60000, Number((process.hrtime.bigint() - start) / 1000000n)); }
  }),
    event(value) { if (!EVENTS.includes(value)) throw new Error('PROFILE_EVENT_INVALID'); if (events.length < 12) events.push({ event: value, elapsedMs: elapsed() }); },
    snapshot() { return { version: 1, counts: { ...counts }, elapsedMs: elapsed(), gateElapsedMs, events: events.map(e => ({ ...e })) }; },
    restore() { if (restored) return; restored = true; fs.open = original.open; fs.rename = original.rename; f.registry.check = original.check; f.registry.read = original.read; }
  });
}
function signal() {
  let release; const ready = new Promise(resolve => { release = resolve; });
  return { release, async wait() {
    let timer;
    try { await Promise.race([ready, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('PROFILE_SIGNAL_TIMEOUT')), 1500); })]); }
    finally { clearTimeout(timer); }
  } };
}
module.exports = { registrationProbe, signal };
