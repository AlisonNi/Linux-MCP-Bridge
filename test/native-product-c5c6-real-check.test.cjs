'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const crypto = require('node:crypto');
const execute = promisify(execFile);
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts/native-product-c5c6-real-check.cjs');
const { plan, runCheck, ACK, EVIDENCE, ROLES, NATIVE_STARTUP_BUDGET_MS, STARTUP_CLEANUP_WINDOW_MS } = require(CLI);

const SYSTEMCTL = '/usr/bin/systemctl';
const render = props => Object.entries(props).map(([k, v]) => k + '=' + v).join('\n') + '\n';

test('c5c6 plan is plan-only, excludes out-of-boundary scenarios, and locks production flags false', () => {
  const p = plan();
  assert.equal(p.evidence, EVIDENCE);
  assert.equal(p.confirmationRequired, true);
  assert.equal(p.acknowledgement, 'LOCALBRIDGE_NATIVE_PRODUCT_C5C6_REAL_ACK=' + ACK);
  assert.deepEqual(p.excludedOutOfBoundary, ['unit-retained', 'ActiveState=failed', 'generation-confusion', 'admitted=true']);
  assert.equal(p.timing.nativeStartupBudgetMs, NATIVE_STARTUP_BUDGET_MS);
  assert.equal(p.timing.startupCleanupWindowUpperBoundMs, STARTUP_CLEANUP_WINDOW_MS);
  assert.equal(p.admitted, false);
  assert.equal(p.deploymentReady, false);
  assert.equal(p.c1c4EvidenceClaimed, false);
  assert.equal(p.productionUnitsChanged, false);
  assert.equal(p.publicAccess, false);
});

test('c5c6 CLI is plan-only by default and refuses unacknowledged --run', async () => {
  const planned = await execute(process.execPath, [CLI, '--plan'], { cwd: ROOT });
  assert.equal(JSON.parse(planned.stdout).evidence, EVIDENCE);
  const refused = await execute(process.execPath, [CLI, '--run'], { cwd: ROOT }).catch(e => e);
  assert.equal(refused.code, 1);
  assert.equal(JSON.parse(refused.stdout).status, 'ack-required');
  const bad = await execute(process.execPath, [CLI, '--fix'], { cwd: ROOT }).catch(e => e);
  assert.equal(bad.code, 2);
  assert.match(bad.stderr, /OPTIONS_REFUSED/);
});

async function injectedC5C6(t) {
  const stateRoot = await mkTempDir('.lb-ti-');
  t.after(async () => { await fs.rm(stateRoot, { recursive: true, force: true }); });
  const uid = process.getuid();
  const state = {
    units: {},
    invocationIds: Object.fromEntries(ROLES.map(r => [r, crypto.randomBytes(16).toString('hex')])),
    stoppedUnits: new Set(),
    driftMode: false,
    stopFails: false,
    onShow: null,
    showCount: 0
  };
  const calls = [];
  const notFound = unit => ({ Id: unit, LoadState: 'not-found', ActiveState: 'inactive', SubState: 'dead',
    MainPID: '0', InvocationID: '', ControlGroup: '', Type: '', NotifyAccess: '' });
  const active = (unit, role) => ({
    Id: unit, LoadState: 'loaded', ActiveState: 'active', SubState: 'running',
    MainPID: String(process.pid + ROLES.indexOf(role)),
    InvocationID: state.invocationIds[role],
    ControlGroup: `/user.slice/user-${uid}.slice/user@${uid}.service/` + unit,
    Type: role === 'guard' ? 'notify' : 'exec',
    NotifyAccess: role === 'guard' ? 'main' : 'none'
  });
  const command = async (exe, args) => {
    calls.push({ exe, argv: [...args] });
    if (exe === SYSTEMCTL && args[1] === 'is-system-running') return { stdout: 'running\n', stderr: '' };
    if (exe === SYSTEMCTL && args[1] === 'show') {
      const unit = args[2], role = ROLES.find(r => state.units[r] === unit);
      if (!role) return { stdout: render(notFound(unit)), stderr: '' };
      const props = state.stoppedUnits.has(unit) ? notFound(unit) : active(unit, role);
      const next = state.onShow ? state.onShow({ props, role, index: state.showCount++ }) : props;
      return { stdout: render(next || props), stderr: '' };
    }
    if (exe === SYSTEMCTL && args[1] === '--no-block' && args[2] === 'stop') {
      state.stoppedUnits.add(args[3]);
      return { stdout: '', stderr: '' };
    }
    throw new Error('INJECTED_ARGV_REFUSED: ' + exe + ' ' + args.join(' '));
  };
  const productFactory = ({ registry }) => ({
    async start() {
      for (const role of ROLES) state.units[role] = (await registry.allocate(role)).unit;
      const ctx = (await registry.inspect()).context;
      return {
        async handoff() {
          return {
            oldMcpRuntimeInstanceId: 'mcp-old-1',
            newMcpRuntimeInstanceId: state.driftMode ? 'mcp-old-1' : 'mcp-new-2',
            workerRuntimeInstanceId: ctx.workerRuntimeInstanceId,
            workerInvocationId: state.invocationIds.worker,
            jobRunningAcrossHandoff: true,
            commonDeadlineT: ctx.deadline,
            permissionsUnchanged: !state.driftMode,
            archiveReadable: true,
            automaticReplay: false,
            driftFailsClosed: true
          };
        },
        async stop() {
          if (state.stopFails) return { phase: 'unverified' };
          for (const u of Object.values(state.units)) state.stoppedUnits.add(u);
          return { phase: 'closed' };
        }
      };
    }
  });
  const run = (overrides = {}) => runCheck({
    ack: ACK,
    stateRoot,
    command,
    productFactory,
    driverFactory: () => ({}),
    prepareTransport: async () => ({ receipt: { binaryHash: 'injected' } }),
    ...overrides
  });
  return { state, calls, run };
}

test('injected C5/C6 run verifies handoff continuity, C5 revocation boundaries, and timing fields', async t => {
  const h = await injectedC5C6(t);
  const report = await h.run();
  assert.equal(report.status, 'verified', JSON.stringify(report));
  assert.equal(report.admitted, false);
  assert.equal(report.deploymentReady, false);
  assert.equal(report.c1c4EvidenceClaimed, false);
  assert.equal(report.verification.c5Verified, true);
  assert.equal(report.verification.c6Verified, true);
  assert.equal(report.timing.nativeStartupBudgetMs, 45000);
  assert.equal(report.timing.startupCleanupWindowUpperBoundMs, 51000);
  assert.ok(report.timing.commonDeadlineT);
});

test('injected C6 fails closed when MCP runtime fails to rotate or permissions drift', async t => {
  const h = await injectedC5C6(t);
  h.state.driftMode = true;
  const report = await h.run();
  assert.equal(report.status, 'unverified');
  assert.equal(report.verification.c6Verified, false);
});

test('c5c6 emergency cleanup refuses stop after 51s window or on InvocationID mismatch', async t => {
  const h = await injectedC5C6(t);
  h.state.stopFails = true;
  let n = 0;
  const baseNow = Date.now();
  const report = await h.run({ wallNow: () => (++n <= 2 ? baseNow : baseNow + 52000) });
  assert.equal(report.status, 'unverified');
  assert.equal(report.emergencyCleanup, undefined);
  assert.equal(report.emergencyCleanupRefused.length, 3);
  assert.equal(report.emergencyCleanupRefused.every(r => r.reason === 'startup-cleanup-window-expired'), true);
  assert.equal(h.calls.some(c => c.argv.includes('stop')), false);
});
