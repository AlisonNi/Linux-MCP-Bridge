'use strict';
// Fixture-only fixed-path observation. No file content, identity or authorization
// leaves the process. Restored after owned children exit, even on test failure.
const fs = require('node:fs/promises'), path = require('node:path');
const FILES = Object.freeze({ 'native-registration-request.json': 'request', 'launch-status.json': 'state',
  'ledger.json': 'ledger', 'bootstrap-issued.json': 'issued', 'bootstrap-complete.json': 'proof',
  'native-registration-commit.json': 'commit', 'lease.json': 'lease' });
function observeRegistrationPublications(f) {
  const originals = { open: fs.open, rename: fs.rename, unlink: fs.unlink }, installed = {};
  let active = false, closed = false;
  const kind = file => typeof file === 'string' && path.dirname(file) === f.directory && FILES[path.basename(file)] || null;
  const record = (file, phase) => { if (!closed && active) f.record('registration-publication', null, { file, phase }); };
  installed.rename = fs.rename = async function(from, to, ...args) {
    const file = kind(to);
    if (file === 'request') active = true;
    if (file) record(file, 'rename-start');
    try { const result = await Reflect.apply(originals.rename, this, [from, to, ...args]); if (file) record(file, 'rename-finished'); return result; }
    catch (error) { if (file) record(file, 'rename-failed'); throw error; }
  };
  installed.open = fs.open = async function(name, flags, ...args) {
    const h = await Reflect.apply(originals.open, this, [name, flags, ...args]), file = kind(name);
    // Only the fixed O_EXCL writers. Never wrap a reader or an arbitrary file.
    const exclusive = typeof flags === 'number' && (flags & require('node:fs').constants.O_EXCL) !== 0;
    if (!active || !file || !exclusive) return h;
    record(file, 'exclusive-open');
    const write = h.writeFile.bind(h);
    h.writeFile = async (...values) => {
      try { const result = await write(...values); record(file, 'write-finished'); return result; }
      catch (error) { record(file, 'write-failed'); throw error; }
    };
    return h;
  };
  installed.unlink = fs.unlink = async function(name, ...args) {
    const file = kind(name);
    if (file === 'lease') record(file, 'unlink-start');
    try { const result = await Reflect.apply(originals.unlink, this, [name, ...args]); if (file === 'lease') record(file, 'unlink-finished'); return result; }
    catch (error) { if (file === 'lease') record(file, 'unlink-failed'); throw error; }
  };
  return () => {
    closed = true;
    for (const name of Object.keys(originals)) if (fs[name] === installed[name]) fs[name] = originals[name];
  };
}
// Observation order only; no inference that a nearby publication caused refusal.
function summarizeRegistrationTrace(trace, dropped = 0) {
  const publication = trace.filter(r => r.kind === 'registration-publication');
  return { complete: dropped === 0, publicationObservations: publication.length,
    roles: Object.fromEntries(['controller', 'guard'].map(role => {
      const refusal = trace.find(r => r.kind === 'refusal' && r.role === role), exit = trace.find(r => r.kind === 'exit' && r.role === role);
      const result = trace.find(r => r.kind === 'startup-result');
      const preceding = refusal && publication.findLast(r => r.sequence < refusal.sequence);
      return [role, { firstRefusal: refusal?.detail || null,
        exitObservedBeforeStartupResult: exit && result ? exit.sequence < result.sequence : null,
        precedingPublication: preceding ? { file: preceding.detail.file, phase: preceding.detail.phase } : null }];
    })) };
}
module.exports = { observeRegistrationPublications, summarizeRegistrationTrace };
