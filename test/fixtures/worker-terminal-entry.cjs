'use strict';
// Original test-only control role. No systemd action or native notification.
const { startNativeControl } = require('../../src/worker-native-control.cjs');
const { openNativeWorkerState } = require('../../src/worker-submission.cjs');
const { startTerminalRole } = require('../../src/worker-terminal.cjs');
const role = process.argv[2], directory = process.argv[3];
let control, terminal, notifyFailure = false, dropNotifyAck = false, dropReply = false, dropKind, throwRefusal = false;
const http = require('node:http'), emit = http.Server.prototype.emit;
http.Server.prototype.emit = function(kind, req, res, ...rest) {
  if (kind === 'request' && req.url === '/terminal') {
    let data = '';
    req.on('data', b => { if (data.length < 4096) data += b; });
    req.on('end', () => { try { const request = JSON.parse(data); if (request.kind?.startsWith('publish-')) send({ kind: 'terminal-publication-request', request }); } catch { /* Invalid test traffic. */ } });
    const end = res.end;
    res.end = function(...args) {
      let answer; try { answer = JSON.parse(args[0]); } catch { /* Not a successful fixed response. */ }
      if (answer?.kind?.startsWith('publish-')) send({ kind: 'terminal-publication', answer });
      if (dropKind && answer?.kind === dropKind) { dropKind = undefined; this.destroy(); return this; }
      if (dropReply) { dropReply = false; this.destroy(); return this; } return end.apply(this, args); };
  }
  return emit.call(this, kind, req, res, ...rest);
};
const send = value => { if (process.connected) process.send(value, () => {}); };
async function stop() { await terminal?.stop(); await control?.stop(); }
(async () => {
  control = await startNativeControl(role, directory);
  process.on('message', async m => {
    if (m?.kind === 'terminal-mode') { if (m.closeStderr) { void process.stderr; require('node:fs').closeSync(2); } throwRefusal = m.throwRefusal === true; dropKind = m.dropKind; notifyFailure = m.notifyFailure === true; dropNotifyAck = m.dropNotifyAck === true; send({ kind: 'terminal-mode-set' }); return; }
    if (m?.kind !== 'terminal-prepare' || terminal) return;
    try {
      terminal = await startTerminalRole({ registry: await openNativeWorkerState(directory), role,
        relinquish: () => control.stop(),
        notify: async () => { send({ kind: 'terminal-notify' }); if (notifyFailure) throw new Error('INJECTED_NOTIFY_FAILURE'); if (dropNotifyAck) dropReply = true; },
        onRefusal: diagnostic => { send({ kind: 'terminal-refusal', diagnostic }); if (throwRefusal) throw new Error('INJECTED_OBSERVER_FAILURE'); },
        onClosed: () => { void stop().finally(() => process.exit(0)); } });
      send({ kind: 'terminal-prepared', role });
    } catch { send({ kind: 'terminal-refused', role }); }
  });
  console.log(JSON.stringify({ terminalLab: true, admissionClosed: true }));
})().catch(() => { console.error('TERMINAL_FIXTURE_REFUSED'); process.exitCode = 1; });
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { void stop().then(() => process.exit(0), () => process.exit(1)); });
process.once('disconnect', () => { void stop().then(() => process.exit(0), () => process.exit(1)); });
