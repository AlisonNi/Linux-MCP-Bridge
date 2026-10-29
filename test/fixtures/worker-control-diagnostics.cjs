'use strict';
const { parseControlRefusal } = require('../../src/worker-control-diagnostics.cjs');
const { parseRegistrationTiming } = require('../../src/worker-registration-timing.cjs');
// Keep at most one validated record and 4KiB of input; never retain raw stderr.
function collectRecord(stream, parse) {
  let bytes = 0, pending = '', record = null;
  stream.on('data', chunk => {
    bytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(chunk);
    if (bytes > 4096 || record) { pending = ''; return; }
    pending += chunk.toString('utf8');
    let end;
    while ((end = pending.indexOf('\n')) !== -1) {
      const line = pending.slice(0, end); pending = pending.slice(end + 1);
      record = parse(line);
      if (record) { pending = ''; break; }
    }
  });
  return () => record;
}
const collectControlRefusal = stream => collectRecord(stream, parseControlRefusal);
const collectRegistrationTiming = stream => collectRecord(stream, parseRegistrationTiming);
module.exports = { collectControlRefusal, collectRegistrationTiming };
