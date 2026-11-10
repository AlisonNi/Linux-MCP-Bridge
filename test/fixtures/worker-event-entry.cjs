'use strict';
// Test-only wrapper in the ORIGINAL guard process. No native service operations.
const http = require('node:http');
const { startNativeControl } = require('../../src/worker-native-control.cjs');
const { openNativeWorkerState } = require('../../src/worker-submission.cjs');
const { startGuardEventReceiver } = require('../../src/worker-event-channel.cjs');
const { sampleClock } = require('../../src/worker-activation.cjs');
let receiver, control, drop = false, wallOffset = 0, monoOffset = 0n;
const emit = http.Server.prototype.emit;
http.Server.prototype.emit = function(name, req, res, ...rest) {
  if (name === 'request' && req.url === '/deliver' && drop) {
    const end = res.end;
    res.end = function(...args) { drop = false; this.destroy(); return end.apply(this, args); };
  }
  return emit.call(this, name, req, res, ...rest);
};
const send = value => { if (process.connected) process.send(value, () => {}); };
async function stop() { await receiver?.stop().catch(() => {}); await control?.stop(); }
startNativeControl('guard', process.argv[2]).then(value => {
  control = value;
  process.on('message', async m => {
    if (m?.kind === 'clock') { wallOffset = m.wall || 0; monoOffset = BigInt(m.mono || '0'); send({ kind: 'clock-set' }); return; }
    if (m?.kind === 'drop') { drop = true; send({ kind: 'drop-set' }); return; }
    if (m?.kind !== 'attach' || receiver) return;
    try {
      receiver = await startGuardEventReceiver({ registry: await openNativeWorkerState(process.argv[2]), clock: () => {
        const s = sampleClock(); return { wallMs: s.wallMs + wallOffset, monotonicUs: (BigInt(s.monotonicUs) + monoOffset).toString() };
      } });
      receiver.closed.then(result => send({ kind: 'closed', result }));
      send({ kind: 'attached' });
    } catch { send({ kind: 'attach-refused' }); }
  });
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { void stop().then(() => process.exit(0), () => process.exit(1)); });
  process.once('disconnect', () => { void stop().then(() => process.exit(0), () => process.exit(1)); });
  console.log(JSON.stringify({ staged: true, admissionClosed: true, deploymentReady: false }));
}).catch(() => { console.error('EVENT_FIXTURE_REFUSED'); process.exitCode = 1; });
