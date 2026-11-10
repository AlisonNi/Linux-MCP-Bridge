'use strict';
// Bounded comparison on this process only. No services, manager or public MCP.
const fs = require('node:fs/promises');
const { performance } = require('node:perf_hooks');
const { readProcText } = require('../src/worker-proc.cjs');
const USAGE = 'Usage: node scripts/proc-read-profile.cjs [--help]';
async function runProcComparison() {
  const boot = (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();
  const stat = await fs.readFile('/proc/' + process.pid + '/stat', 'utf8');
  const start = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/)[19];
  const files = { boot: '/proc/sys/kernel/random/boot_id', stat: '/proc/' + process.pid + '/stat', status: '/proc/' + process.pid + '/status' };
  const readers = { readFile: file => fs.readFile(file, 'utf8'), freshProc: readProcText };
  function valid(kind, text) {
    if (kind === 'boot') return text.trim() === boot;
    if (kind === 'stat') return text.startsWith(process.pid + ' (') && text.slice(text.lastIndexOf(')') + 2).trim().split(/\s+/)[19] === start;
    const uid = text.match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
    return !!uid && uid.slice(1).every(v => Number(v) === process.getuid());
  }
  const rows = [], readsPerRound = 64, rounds = 5;
  for (const [kind, file] of Object.entries(files)) {
    const times = { readFile: [], freshProc: [] };
    for (let round = 0; round < rounds; round++) {
      // Alternate order; never run competing readers concurrently.
      for (const reader of round % 2 ? ['freshProc', 'readFile'] : ['readFile', 'freshProc']) {
        const t = performance.now();
        for (let i = 0; i < readsPerRound; i++) if (!valid(kind, await readers[reader](file))) throw new Error('PROC_PROFILE_IDENTITY_CHANGED');
        times[reader].push(Math.round((performance.now() - t) * 1000));
      }
    }
    const median = a => [...a].sort((a, b) => a - b)[Math.floor(a.length / 2)];
    const medianRatio = median(times.freshProc) / Math.max(1, median(times.readFile));
    rows.push({ kind, roundUs: times, medianRatio, fasterRounds: times.freshProc.filter((n, i) => n < times.readFile[i]).length });
  }
  return { version: 1, localOnly: true, readsPerRound, rounds, nodeVersion: process.version,
    identityVerified: true, observerMayAffectTiming: true, results: rows };
}
async function main(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) { console.log(USAGE); return 0; }
  if (args.length) { console.error(USAGE); return 2; }
  try { console.log(JSON.stringify(await runProcComparison())); return 0; }
  catch { console.error('PROC_PROFILE_FAILED'); return 1; }
}
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { runProcComparison, main };
