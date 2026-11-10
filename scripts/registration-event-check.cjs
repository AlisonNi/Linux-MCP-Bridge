'use strict';
const USAGE = 'Usage: node scripts/registration-event-check.cjs [--policy all|v3|v4|v5] [--samples 1|2]';
function parseArgs(args) {
  const out = {}, seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const name = args[i]; if (seen.has(name)) throw new Error('ARGUMENTS'); seen.add(name);
    const value = args[++i];
    if (name === '--policy' && ['all', 'v3', 'v4', 'v5'].includes(value)) out.policy = value;
    else if (name === '--samples' && ['1', '2'].includes(value)) out.samples = Number(value);
    else throw new Error('ARGUMENTS');
  }
  return out;
}
async function main(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) { console.log(USAGE); return 0; }
  let options; try { options = parseArgs(args); } catch { console.error(USAGE); return 2; }
  const abort = new AbortController(), stop = () => abort.abort();
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  try {
    const { runRegistrationEventCheck } = require('../test/fixtures/worker-registration-event-check.cjs');
    const result = await runRegistrationEventCheck({ ...options, signal: abort.signal });
    console.log(JSON.stringify(result)); return result.aborted ? 130 : result.passed ? 0 : 1;
  } catch { console.error('REGISTRATION_EVENT_CHECK_FAILED'); return 1; }
  finally { process.off('SIGINT', stop); process.off('SIGTERM', stop); }
}
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { parseArgs, main };
