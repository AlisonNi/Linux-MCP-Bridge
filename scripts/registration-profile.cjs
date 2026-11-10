'use strict';
// Bounded local development diagnostic, not an MCP/daemon management command.
const USAGE = 'Usage: node scripts/registration-profile.cjs [--policy all|v3|v4|v5] [--samples 1|2] [--baseline] [--hierarchy unified-v2|systemd-v1]';
function parseArgs(args) {
  const options = {}, seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const key = args[i]; if (seen.has(key)) throw new Error('PROFILE_ARGUMENTS'); seen.add(key);
    if (key === '--baseline') options.profile = false;
    else if (['--policy', '--samples', '--hierarchy'].includes(key)) {
      const value = args[++i];
      if (key === '--policy' && ['all', 'v3', 'v4', 'v5'].includes(value)) options.policy = value;
      else if (key === '--samples' && ['1', '2'].includes(value)) options.samples = Number(value);
      else if (key === '--hierarchy' && ['unified-v2', 'systemd-v1'].includes(value)) options.hierarchy = value;
      else throw new Error('PROFILE_ARGUMENTS');
    } else throw new Error('PROFILE_ARGUMENTS');
  }
  return options;
}
async function main(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) { console.log(USAGE); return 0; }
  let options;
  try { options = parseArgs(args); } catch { console.error(USAGE); return 2; }
  const abort = new AbortController(), stop = () => abort.abort();
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  try {
    const { runRegistrationComparison } = require('../test/fixtures/worker-registration-benchmark.cjs');
    const report = await runRegistrationComparison({ ...options, signal: abort.signal });
    console.log(JSON.stringify(report)); return report.aborted ? 130 : report.passed ? 0 : 1;
  } catch { console.error('REGISTRATION_PROFILE_FAILED: local diagnostic failed; live services were not changed'); return 1; }
  finally { process.off('SIGINT', stop); process.off('SIGTERM', stop); }
}
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { parseArgs, main };
