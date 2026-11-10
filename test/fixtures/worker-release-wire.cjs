'use strict';
// Faults affect only fixed release RPCs in this fixture's own private directory.
const http = require('node:http'), path = require('node:path');
function installReleaseWire(f, { transform = row => row.input, drop = () => false, stall = () => false, onResponse = () => {}, beforeSend = null } = {}) {
  const original = http.request, rows = [];
  const installed = http.request = function(options, callback, ...rest) {
    const role = ['controller', 'guard'].find(r => options?.socketPath === path.join(f.directory, r + '-control.sock'));
    const action = options?.path?.slice(1);
    if (!role || !['prepare-registration-release', 'finish-registration-release'].includes(action)) return Reflect.apply(original, this, [options, callback, ...rest]);
    const row = { role, action }; rows.push(row);
    const req = Reflect.apply(original, this, [options, res => {
      let text = '';
      res.on('data', b => { if (text.length < 4096) text += b; });
      res.on('end', () => { try { row.response = JSON.parse(text); onResponse(row); } catch {} });
      callback(res); if (drop(row)) res.destroy(); else if (stall(row)) res.pause();
    }, ...rest]);
    const end = req.end;
    req.end = function(data, ...args) {
      row.input = JSON.parse(data); const value = transform(row);
      const body = JSON.stringify(value); req.setHeader('content-length', Buffer.byteLength(body));
      if (!beforeSend) return Reflect.apply(end, this, [body, ...args]);
      Promise.resolve().then(() => beforeSend(row)).then(() => Reflect.apply(end, this, [body, ...args])).catch(() => req.destroy(new Error('RELEASE_WIRE_REFUSED')));
      return this;
    };
    return req;
  };
  f.observers.push(() => { if (http.request === installed) http.request = original; });
  return rows;
}
module.exports = { installReleaseWire };
