'use strict';
// No default executing manager. Real systemd actions are deliberately not implemented.
const path = require('node:path');
const { runGuardEvent } = require('../src/worker-guard.cjs');
async function main(args = process.argv.slice(2), { manager, print = text => console.log(text), error = text => console.error(text) } = {}) {
  if (args.length === 1 && args[0] === '--help') {
    print('Usage: node scripts/worker-guard-run.cjs --state-dir /absolute/private/worker-state\nLocal prototype; requires a code-injected lab manager. No production/systemctl manager, worker launch, command replay, token on argv, or automatic public access. Without an injected manager this entry refuses before private state access.'); return 0;
  }
  if (args.length !== 2 || args[0] !== '--state-dir' || !path.isAbsolute(args[1]) || args[1].includes('\0')) {
    error('WORKER_GUARD_RUN_OPTIONS_REFUSED: use --help; input values are not echoed.'); return 2;
  }
  const result = await runGuardEvent({ stateDirectory: args[1], manager });
  print(JSON.stringify(result)); return result.verified ? 0 : 2;
}
if (require.main === module) main().then(code => { process.exitCode = code; }).catch(() => {
  console.error('WORKER_GUARD_RUN_UNVERIFIED'); process.exitCode = 2;
});
module.exports = { main };
