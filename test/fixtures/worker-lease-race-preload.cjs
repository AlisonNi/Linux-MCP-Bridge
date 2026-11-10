'use strict';
// Test-only scheduler gap in the original controller, never loaded by src/.
const fs = require('node:fs/promises'), path = require('node:path');
const target = path.join(process.argv[3], 'lease.json'), open = fs.open;
let armed = false, used = false, release, monitor = false, paused = false;
const send = kind => { if (process.connected) process.send({ kind }, () => {}); };
process.on('message', m => {
  if (m?.kind === 'lease-race-monitor') { monitor = true; send('lease-race-monitor-set'); }
  if (m?.kind === 'lease-race-arm' && !used) { armed = true; send('lease-race-armed'); }
  if (m?.kind === 'lease-race-release') release?.();
});
fs.open = async function(name, ...args) {
  const h = await Reflect.apply(open, this, [name, ...args]);
  if (name === target && monitor && paused) { await h.close(); send('lease-race-read-during-pause'); throw new Error('FIXTURE_PAUSED_LEASE_READ'); }
  if (name !== target || !armed || used) return h;
  used = true; const stat = h.stat.bind(h);
  h.stat = async (...args) => {
    let timer;
    try {
      await new Promise((resolve, reject) => {
        release = resolve; timer = setTimeout(() => reject(new Error('FIXTURE_LEASE_GAP_TIMEOUT')), 1200);
        send('lease-race-held');
      });
      const actual = await stat(...args); // real descriptor; no invented stat data
      if (monitor) send('lease-race-old-read-finished'); return actual;
    } finally { clearTimeout(timer); release = null; }
  };
  return h;
};

const http = require('node:http'), emit = http.Server.prototype.emit;
http.Server.prototype.emit = function(kind, req, res, ...args) {
  if (monitor && kind === 'request') {
    if (req.url === '/finish-registration-release') paused = false;
    if (req.url === '/prepare-registration-release') {
      const end = res.end;
      res.end = function(...args) {
        try { if (JSON.parse(args[0]).paused === true) { paused = true; send('lease-race-paused'); } } catch {}
        return end.apply(this, args);
      };
    }
  }
  return emit.call(this, kind, req, res, ...args);
};
