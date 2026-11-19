'use strict';
// Single fixed root for every test / validation scratch directory.
// Rule (AGENTS.md §9): never create .lb-* scratch dirs in $HOME or in the
// project parent directory. The root must stay inside $HOME, outside the source
// tree, and on a symlink-free, non-group/other-writable ancestor chain so that
// assertPublicReady() keeps accepting synthetic workspaces.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

const DEFAULT_ROOT = path.join(os.homedir(), '.local', 'share', 'localbridge-test', 'tmp');
const PREFIX = /^\.lb-[a-z0-9-]+-$/;

function tempRoot() {
  const override = process.env.LOCALBRIDGE_TEST_TEMP_ROOT;
  if (!override) return DEFAULT_ROOT;
  const resolved = path.resolve(override);
  const home = os.homedir();
  if (!path.isAbsolute(override) || resolved === home || !resolved.startsWith(home + path.sep)) {
    throw new Error('TEST_TEMP_ROOT_OUTSIDE_HOME');
  }
  return resolved;
}

async function ensureTempRoot() {
  const root = tempRoot();
  await fs.mkdir(root, { recursive: true, mode: 0o700 });
  const home = os.homedir();
  let current = root;
  for (;;) {
    const st = await fs.lstat(current);
    if (st.isSymbolicLink()) throw new Error('TEST_TEMP_SYMLINK_' + current);
    if (st.uid !== process.getuid()) throw new Error('TEST_TEMP_OWNER_' + current);
    if ((st.mode & 0o022) !== 0) throw new Error('TEST_TEMP_WRITABLE_CHAIN_' + current);
    if (current === home) break;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return root;
}

// Only these prefixes may ever be created or pruned. Keep in sync with AGENTS.md §9.
// Complete inventory of every .lb-* prefix appearing in src/, scripts/ and test/.
const MANAGED_PREFIXES = Object.freeze([
  '.lb-absent-evidence-', '.lb-absent-inject-', '.lb-adapter-evidence-', '.lb-archive-mask-',
  '.lb-cf-', '.lb-coding-check-', '.lb-coding-trial-', '.lb-cost-cap-', '.lb-cost-failure-',
  '.lb-cost-handles-', '.lb-cost-hooks-', '.lb-credential-mask-test-', '.lb-diag2-check-',
  '.lb-evidence-', '.lb-external-workspace-', '.lb-funnel-trial-', '.lb-funnel-trial-journal-',
  '.lb-guard-check-', '.lb-instances-check-', '.lb-inventory-', '.lb-inventory-empty-',
  '.lb-launch-check-', '.lb-native-proc-cost-', '.lb-native-startup-', '.lb-native-submit-check-',
  '.lb-proc-cost-', '.lb-product-', '.lb-ready-', '.lb-ready-check-', '.lb-real-unit-inject-',
  '.lb-real-unit-test-', '.lb-reg-interleave-', '.lb-rr1-check-', '.lb-sandbox-probe-',
  '.lb-slr1-check-', '.lb-staged-check-', '.lb-startup-abort-', '.lb-systemd-check-',
  '.lb-terminal-review-', '.lb-triple-inject-', '.lb-window-evidence-', '.lb-window-inject-',
  '.lb-worker-check-',
]);

async function mkTempDir(prefix) {
  if (typeof prefix !== 'string' || !PREFIX.test(prefix)) throw new Error('TEST_TEMP_PREFIX_INVALID');
  const root = await ensureTempRoot();
  return fs.mkdtemp(path.join(root, prefix));
}

module.exports = { DEFAULT_ROOT, tempRoot, ensureTempRoot, mkTempDir, MANAGED_PREFIXES, PREFIX };
