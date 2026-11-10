'use strict';
// Real O_EXCL/real FileHandle and real reader processes. No fake Stat data.
const fs = require('node:fs/promises'), path = require('node:path');
const { constants } = require('node:fs');
async function withPausedLeaseWrite(fixture, operation, { invalid = '', during } = {}) {
  const open = fs.open, leasePath = path.join(fixture.directory, 'lease.json'); let intercepted = false, diagnostics;
  fs.open = async (file, flags, ...args) => {
    const handle = await open(file, flags, ...args);
    if (!intercepted && file === leasePath && typeof flags === 'number' && (flags & constants.O_CREAT)) {
      intercepted = true; const writeFile = handle.writeFile.bind(handle);
      handle.writeFile = async (...input) => {
        if (invalid) await writeFile(invalid); // Real malformed partial publication, not a mocked observation.
        if (during) await during();
        else await new Promise((resolve, reject) => {
          const guard = fixture.children.guard.child;
          const timer = setTimeout(() => { cleanup(); reject(new Error('PUBLICATION_OBSERVER_TIMEOUT')); }, 2000);
          function cleanup() { clearTimeout(timer); guard.off('message', message); }
          function message(m) { if (m.kind === 'terminal-refusal') { diagnostics = m.diagnostic; cleanup(); resolve(); } }
          guard.on('message', message);
          if (fixture.failures.guard) { diagnostics = fixture.failures.guard; cleanup(); resolve(); }
        });
        if (!during) await fixture.children.guard.exited;
        // Remove the injected prefix before completing the original owner's write.
        if (invalid) { await handle.truncate(0); return handle.write(Buffer.from(input[0]), 0, Buffer.byteLength(input[0]), 0); }
        return writeFile(...input);
      };
    }
    return handle;
  };
  try { return { result: await operation(), intercepted, diagnostics }; }
  finally { fs.open = open; }
}
module.exports = { withPausedLeaseWrite };
