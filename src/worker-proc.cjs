'use strict';
// Fresh Linux proc observations for the local worker prototype only.
// No cached content, shared fd, authorization or retry. Not a general file tool.
const fs = require('node:fs');
const CHUNK_BYTES = 4096;
function combineErrors(error, closeError) {
  if (error === closeError) return error;
  if (Array.isArray(error?.errors)) { error.errors.push(closeError); return error; }
  const aggregate = new AggregateError([error, closeError], error?.message);
  aggregate.code = error?.code; return aggregate;
}
async function readProcText(file) {
  if (typeof file !== 'string' || !(file === '/proc/sys/kernel/random/boot_id' || /^\/proc\/[1-9]\d*\/(stat|status)$/.test(file)))
    throw Object.assign(new Error('WORKER_PROC_PATH_INVALID'), { code: 'WORKER_PROC_PATH_INVALID' });
  return new Promise((resolve, reject) => {
    fs.open(file, 'r', (error, fd) => {
      if (error) { reject(error); return; }
      let buffer, bytes = 0, closing = false; const chunks = [];
      function finish(error, failed = false) {
        if (closing) return; closing = true;
        let result;
        if (!failed) {
          try { result = Buffer.concat(chunks, bytes).toString('utf8'); }
          catch (e) { error = e; failed = true; }
        }
        const closed = closeError => {
          try {
            if (closeError) reject(failed ? combineErrors(error, closeError) : closeError);
            else if (failed) reject(error);
            else resolve(result);
          } catch (e) { reject(e); }
        };
        try { fs.close(fd, closed); } catch (e) { closed(e); }
      }
      function read() {
        try {
          fs.read(fd, buffer, 0, buffer.length, null, (error, count) => {
            if (error) { finish(error, true); return; }
            if (count === 0) { finish(); return; }
            try { chunks.push(Buffer.from(buffer.subarray(0, count))); bytes += count; }
            catch (e) { finish(e, true); return; }
            read();
          });
        } catch (e) { finish(e, true); }
      }
      // proc reports size=0. Do not perform a general readFile's internal
      // fstat just to select a buffer strategy. Always read through EOF.
      try { buffer = Buffer.alloc(CHUNK_BYTES); read(); } catch (e) { finish(e, true); }
    });
  });
}
module.exports = { readProcText, CHUNK_BYTES };
