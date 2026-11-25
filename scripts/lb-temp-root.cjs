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
const STATE_ROOT = path.join(os.homedir(), '.local', 'state', 'localbridge-linux');
const EXCEPTION_PREFIXES = Object.freeze({
  'system-tmp': Object.freeze(['.lb-sbx-', '.lb-external-unsafe-']),
  'credential-state': Object.freeze(['.lb-state-fixture-'])
});
const PREFIX = /^\.lb-[a-z0-9-]+-$/;

function tempRoot() {
  const override = process.env.LOCALBRIDGE_TEST_TEMP_ROOT;
  if (override && override !== DEFAULT_ROOT) throw new Error('TEST_TEMP_ROOT_OVERRIDE_REFUSED');
  return DEFAULT_ROOT;
}

async function ensureTempRoot() { return ensureOwnedDirectory(tempRoot()); }

async function ensureOwnedDirectory(root, allowWritableAncestors = false) {
  const home = os.homedir();
  // Check each ancestor BEFORE creating its child; recursive mkdir could follow
  // a symlink and write outside the fixed root before the old post-check refused.
  let current = home;
  for (const component of ['', ...path.relative(home, root).split(path.sep)]) {
    if (component) current = path.join(current, component);
    let st;
    try { st = await fs.lstat(current); }
    catch (error) {
      if (error.code !== 'ENOENT' || current === home) throw error;
      try { await fs.mkdir(current, { mode: 0o700 }); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
      st = await fs.lstat(current);
    }
    if (st.isSymbolicLink()) throw new Error('TEST_TEMP_SYMLINK_' + current);
    if (!st.isDirectory()) throw new Error('TEST_TEMP_NOT_DIRECTORY_' + current);
    if (st.uid !== process.getuid()) throw new Error('TEST_TEMP_OWNER_' + current);
    if (!allowWritableAncestors && ((st.mode & 0o022) !== 0 || current === root && (st.mode & 0o777) !== 0o700))
      throw new Error('TEST_TEMP_WRITABLE_CHAIN_' + current);
  }
  return root;
}

// Only these prefixes may ever be created or pruned. Keep in sync with AGENTS.md §9.
// Complete inventory of every .lb-* prefix appearing in src/, scripts/ and test/.
const MANAGED_PREFIXES = Object.freeze([
  ".lb-regression-",
  '.lb-ti-', '.lb-ai-', '.lb-wi-', '.lb-ui-',
  '.lb-access-window-',
  '.lb-archive-',
  '.lb-arena-client-',
  '.lb-artifact-id-',
  '.lb-audit-deny-',
  '.lb-audit-summary-',
  '.lb-avail-',
  '.lb-bridge-',
  '.lb-build-snapshot-',
  '.lb-c3b-',
  '.lb-chat-contract-',
  '.lb-cli-start-',
  '.lb-coding-session-',
  '.lb-command-policy-',
  '.lb-desk-',
  '.lb-deskcfg-',
  '.lb-external-readonly-',
  '.lb-external-unsafe-',
  '.lb-feedback-',
  '.lb-funnel-deadline-',
  '.lb-funnel-workspace-',
  '.lb-gi-',
  '.lb-git-empty-diff-',
  '.lb-git-literal-',
  '.lb-git-parent-',
  '.lb-git-test-',
  '.lb-hidden-test-',
  '.lb-history-mcp-',
  '.lb-jobs-',
  '.lb-lifecycle-',
  '.lb-linux-test-',
  '.lb-managed-check-',
  '.lb-managed-restart-',
  '.lb-mask-symlink-',
  '.lb-mcp-http-',
  '.lb-named-tunnel-',
  '.lb-nosbx-',
  '.lb-ns-',
  '.lb-owner-socket-',
  '.lb-owner-work-',
  '.lb-process-history-',
  '.lb-product-contract-',
  '.lb-public-',
  '.lb-qa-accept-',
  '.lb-qa-check-',
  '.lb-qa-deny-',
  '.lb-qa-setup-',
  '.lb-qa-state-',
  '.lb-quoted-coding-',
  '.lb-realmatrix-',
  '.lb-realpair-',
  '.lb-realtriple-',
  '.lb-realunit-',
  '.lb-ri-',
  '.lb-rollout-',
  '.lb-sbx-',
  '.lb-search-test-',
  '.lb-security-',
  '.lb-setup-',
  '.lb-shell-',
  '.lb-skills-',
  '.lb-socket-work-',
  '.lb-source-id-',
  '.lb-state-fixture-',
  '.lb-tr-',
  '.lb-trial-check-',
  '.lb-trial-sources-',
  '.lb-ts-check-',
  '.lb-worker-rpc-',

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

async function mkTempDir(prefix, { location = 'fixed' } = {}) {
  if (typeof prefix !== 'string' || !PREFIX.test(prefix) || !MANAGED_PREFIXES.includes(prefix)) throw new Error('TEST_TEMP_PREFIX_INVALID');
  const allowedException = Object.hasOwn(EXCEPTION_PREFIXES, location) && EXCEPTION_PREFIXES[location].includes(prefix);
  if (location !== 'fixed' && !allowedException ||
      prefix === '.lb-state-fixture-' && location !== 'credential-state') throw new Error('TEST_TEMP_LOCATION_REFUSED');
  let root;
  if (location === 'system-tmp') {
    // AGENTS §9 exception: only bwrap private-/tmp semantics and unsafe-ancestor counterexamples.
    root = '/tmp';
    const st = await fs.lstat(root);
    if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('TEST_TEMP_SYSTEM_ROOT_UNTRUSTED');
  } else if (location === 'credential-state') {
    // AGENTS §9 exception: funnel credentials/socket fixtures must stay in the masked state root.
    // Existing state ancestors may be 0775; the newly created fixture itself is always 0700.
    root = await ensureOwnedDirectory(STATE_ROOT, true);
  } else root = await ensureTempRoot();
  return fs.mkdtemp(path.join(root, prefix));
}

module.exports = { DEFAULT_ROOT, STATE_ROOT, tempRoot, ensureTempRoot, mkTempDir, MANAGED_PREFIXES, EXCEPTION_PREFIXES, PREFIX };
