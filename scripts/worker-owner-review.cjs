'use strict';
// Offline review of an existing injected model; not an event/manager endpoint.
const USAGE = 'Usage: node scripts/worker-owner-review.cjs [--help]';
async function main(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) { console.log(USAGE); return 0; }
  if (args.length) { console.error(USAGE); return 2; }
  try {
    const { runOwnerReview } = require('../test/fixtures/worker-owner-review.cjs');
    const result = await runOwnerReview(); console.log(JSON.stringify(result)); return result.passed ? 0 : 1;
  } catch { console.error('OWNER_MODEL_REVIEW_FAILED'); return 1; }
}
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { main };
