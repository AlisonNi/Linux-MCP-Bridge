'use strict';
// Explicit fixture argv only; no env switch or production import.
const path = require('node:path');
const directory = process.argv[3], role = process.argv[2];
const fs = require('node:fs');
const config = JSON.parse(fs.readFileSync(path.join(directory, 'prototype.json'), 'utf8'));
const { installCostProbe } = require('./worker-registration-cost.cjs');
const probe = installCostProbe({ directory, root: config.workspaces[0].root, role });
let started = false, finished = false;
function send(cost, snapshot) {
  if (process.connected) process.send({ cost, role, ...(snapshot ? { snapshot } : {}) }, () => {});
}
process.on('message', message => {
  if (!message || Object.keys(message).join(',') !== 'cost') return;
  if (message.cost === 'start' && !started) { started = true; probe.recorder.start(); send('started'); }
  else if (message.cost === 'stop' && started && !finished) {
    finished = true; const snapshot = probe.recorder.stop(); probe.restore(); send('snapshot', snapshot);
  }
});
// Instrumentation must not keep an expired endpoint alive.
process.channel?.unref();
process.once('beforeExit', () => {
  if (started && !finished) { finished = true; const snapshot = probe.recorder.stop(); probe.restore(); send('final', snapshot); }
});
process.once('disconnect', () => probe.restore());
