'use strict';
// Explicit build only. Does not create a directory, load an addon or notify a service.
const { buildReadyTransport } = require('../src/ready-transport.cjs');
if (process.argv.length !== 3) { console.error('Usage: node scripts/build-ready-transport.cjs /absolute/private-empty-directory'); process.exitCode = 2; }
else buildReadyTransport({ directory: process.argv[2] }).then(result => console.log(JSON.stringify(result))).catch(() => {
  console.error('READY_BUILD_UNVERIFIED: use a private empty directory and matching Node headers; no service was activated'); process.exitCode = 1;
});
