'use strict';
// Prunes .lb-* test scratch leftovers. Read-only by default (--plan), matching
// every other check script in this repo. --prune requires an explicit ACK.
// See AGENTS.md §9. Never touches the real state root, units, config or tunnels.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { DEFAULT_ROOT, tempRoot, MANAGED_PREFIXES } = require('./lb-temp-root.cjs');

const ACK = 'I_UNDERSTAND_TEST_TEMP_CLEANUP';
const HOME = os.homedir();
const PROJECT_ROOT = path.resolve(__dirname, '..');
const LEGACY_ROOTS = Object.freeze([HOME, path.dirname(PROJECT_ROOT)]);
const NAME = /^[A-Za-z0-9]{6,}$/;

function parse(args) {
  const out = { plan: true, prune: false, minAgeMinutes: 60, includeSystemTmp: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--prune') { out.prune = true; out.plan = false; }
    else if (a === '--plan') { out.plan = true; out.prune = false; }
    else if (a === '--min-age-minutes') { out.minAgeMinutes = Number(args[++i]); }
    else if (a === '--include-system-tmp') { out.includeSystemTmp = true; }
    else if (a === '--help') { out.help = true; }
    else throw new Error('UNKNOWN_ARGUMENT ' + a);
  }
  if (!Number.isFinite(out.minAgeMinutes) || out.minAgeMinutes < 0) throw new Error('INVALID_MIN_AGE');
  return out;
}

function isManaged(name) {
  return MANAGED_PREFIXES.some(prefix => name.startsWith(prefix) && NAME.test(name.slice(prefix.length)));
}

async function scan(root, label) {
  const out = { root, label, candidates: [], skipped: [] };
  let entries = [];
  try { entries = await fs.readdir(root, { withFileTypes: true }); } catch { return out; }
  for (const entry of entries) {
    if (!isManaged(entry.name)) continue;
    const target = path.join(root, entry.name);
    if (entry.isSymbolicLink()) { out.skipped.push({ name: entry.name, reason: 'symlink' }); continue; }
    if (!entry.isDirectory() && !entry.isFile()) { out.skipped.push({ name: entry.name, reason: 'special-file' }); continue; }
    try {
      const st = await fs.lstat(target);
      if (st.uid !== process.getuid()) { out.skipped.push({ name: entry.name, reason: 'foreign-owner' }); continue; }
      out.candidates.push({ name: entry.name, target, type: entry.isDirectory() ? 'directory' : 'file',
        ageMinutes: Math.max(0, Math.floor((Date.now() - st.mtimeMs) / 60000)) });
    } catch (error) { out.skipped.push({ name: entry.name, reason: 'stat-failed:' + error.code }); }
  }
  return out;
}

async function main(argv = process.argv.slice(2)) {
  const options = parse(argv);
  if (options.help) {
    process.stdout.write('Usage: node scripts/lb-temp-cleanup.cjs [--plan|--prune] [--min-age-minutes N] [--include-system-tmp]\n'
      + 'Default --plan is read-only. --prune needs LOCALBRIDGE_TEMP_PRUNE_ACK=' + ACK + '\n');
    return 0;
  }
  const roots = [{ root: tempRoot(), label: 'fixed-root' },
    ...LEGACY_ROOTS.map((root, i) => ({ root, label: 'legacy-' + (i + 1) }))];
  if (options.includeSystemTmp) roots.push({ root: os.tmpdir(), label: 'system-tmp' });
  const scanned = [];
  for (const { root, label } of roots) scanned.push(await scan(root, label));

  // A fixed root must never be removed as a whole; it is only a container.
  const eligible = scanned.flatMap(s => s.candidates
    .filter(c => c.ageMinutes >= options.minAgeMinutes)
    .map(c => ({ ...c, label: s.label })));
  const retained = scanned.flatMap(s => s.candidates
    .filter(c => c.ageMinutes < options.minAgeMinutes)
    .map(c => ({ ...c, label: s.label, reason: 'too-new' })));

  const report = { mode: options.prune ? 'prune' : 'plan', generatedAt: new Date().toISOString(),
    fixedRoot: tempRoot(), defaultFixedRoot: DEFAULT_ROOT, minAgeMinutes: options.minAgeMinutes,
    scanned: scanned.map(s => ({ label: s.label, root: s.root,
      matched: s.candidates.length, skipped: s.skipped })),
    eligible: eligible.length, retainedTooNew: retained.length, removed: 0, failures: [],
    authorized: false, note: 'Test fixtures only; real state root, units, config and tunnels are out of scope.' };

  if (options.prune) {
    if (process.env.LOCALBRIDGE_TEMP_PRUNE_ACK !== ACK) {
      report.authorized = false;
      report.note = 'PRUNE_REFUSED: set LOCALBRIDGE_TEMP_PRUNE_ACK=' + ACK + ' to authorize.';
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      return 2;
    }
    report.authorized = true;
    for (const item of eligible) {
      try { await fs.rm(item.target, { recursive: true, force: true }); report.removed++; }
      catch (error) { report.failures.push({ name: item.name, label: item.label, code: error.code || 'UNKNOWN' }); }
    }
  }
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  return 0;
}

module.exports = { main, parse, isManaged, ACK };
if (require.main === module) main().then(code => { process.exitCode = code; }, error => {
  process.stderr.write('TEMP_CLEANUP_FAILED ' + error.message + '\n'); process.exitCode = 1;
});
