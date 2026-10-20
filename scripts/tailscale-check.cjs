'use strict';
// Read-only CLI wrapper; shared validation is part of the service source snapshot.
const { inspectTailscale, summarizeFunnelConfig } = require('../src/tailscale.cjs');
if (require.main === module) inspectTailscale().then(report => {
  console.log(JSON.stringify(report)); if (!report.readyForProbeReview) process.exitCode = 2;
}).catch(() => { console.error('TAILSCALE_CHECK_FAILED: state unknown; no network or service changes applied'); process.exitCode = 2; });
module.exports = { inspectTailscale, summarizeFunnelConfig };
