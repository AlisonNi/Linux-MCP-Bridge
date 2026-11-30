'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const fs = require('node:fs/promises');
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
  const refused = await execute(process.execPath, [CLI, '--run'], { cwd: ROOT,
    env: { ...process.env, LOCALBRIDGE_NATIVE_PRODUCT_C5C6_REAL_ACK: '' } }).catch(e => e);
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
    showCount: 0, afterStop: false, missingLock: false, missingReceipt: false, wrongArchive: false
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
    if (exe === '/usr/bin/systemd-run' && args[0] === '--help') return { stdout: '--collect', stderr: '' };
    if (exe === SYSTEMCTL && args[1] === 'list-units') return { stdout: '', stderr: '' };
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
      state.deadline = ctx.deadline;
      state.workspaceRoot = ctx.workspace.root;
      state.workerRuntimeInstanceId = ctx.workerRuntimeInstanceId;
      const archive = path.join(registry.directory, 'jobs');
      await fs.mkdir(archive, { mode: 0o700 });
      const owner = { id: crypto.randomUUID(), pid: process.pid, bootId: ctx.bootId, startTime: '123' };
      if (!state.missingLock) await fs.writeFile(path.join(archive, '.lock'), JSON.stringify(owner), { mode: 0o600 });
      return {
        port: 6798,
        async status() {
          return { port: 6798, runtimeInstanceId: 'mcp-old-1', workerRuntimeInstanceId: ctx.workerRuntimeInstanceId };
        },
        async handoff() {
          const lock = await fs.lstat(path.join(archive, '.lock'));
          return {
            port: 6798,
            runtimeInstanceId: state.driftMode ? 'mcp-old-1' : 'mcp-new-2',
            workerRuntimeInstanceId: ctx.workerRuntimeInstanceId,
            ...(!state.missingReceipt ? { maintenanceHandoff: {
              version: 1, handoffSemantics: 'owner-child-replace',
              previousMcp: { runtimeInstanceId: 'mcp-old-1' }, currentMcp: { runtimeInstanceId: 'mcp-new-2' },
              workerRuntimeInstanceId: ctx.workerRuntimeInstanceId, deadline: ctx.deadline,
              oldMcpExitVerified: true, archiveLockPreserved: true, controllerUnitReplaced: false,
              archiveLock: { id: owner.id, dev: String(lock.dev), ino: String(lock.ino) }
            } } : {})
          };
        },
        async stop() {
          state.afterStop = true;
          if (state.stopFails) return { phase: 'unverified' };
          for (const u of Object.values(state.units)) state.stoppedUnits.add(u);
          return { phase: 'closed' };
        }
      };
    }
  });
  const mcpClientFactory = async () => ({
    async call(tool, args = {}) {
      if (tool === 'write_file' && args.path === 'c6_task.sh') {
        await fs.writeFile(path.join(state.workspaceRoot, 'c6_counter'), 'x');
        return { structuredContent: { ok: true } };
      }
      if (tool === 'run_command') {
        return { structuredContent: { jobId: 'job-c6-1', completed: false, sandboxed: true } };
      }
      if (tool === 'list_commands') {
        return { structuredContent: { jobs: [{ jobId: 'job-c6-1', completed: false }] } };
      }
      if (tool === 'write_file' && args.path === 'c6_release') {
        return { structuredContent: { ok: true } };
      }
      if (tool === 'get_command_output') {
        return { structuredContent: { jobId: 'job-c6-1', completed: true, success: true, exitCode: 0,
          sourceRuntimeInstanceId: state.wrongArchive ? 'foreign-worker' : state.workerRuntimeInstanceId,
          archiveState: 'complete', archivedLog: { content: 'C6_DONE\n' } } };
      }
      if (tool === 'workspace_info') {
        return {
          structuredContent: {
            write: !state.driftMode, commands: true, shell: false, desktop: false,
            accessWindow: { expiresAt: state.deadline }
          }
        };
      }
      throw new Error('UNEXPECTED_MCP_TOOL: ' + tool);
    }
  });
  const run = (overrides = {}) => runCheck({
    ack: ACK,
    stateRoot,
    command,
    probeExists: async file => ['/usr/bin/systemctl', '/usr/bin/systemd-run'].includes(file),
    transientNames: async () => [],
    productFactory,
    driverFactory: () => ({}),
    mcpClientFactory,
    prepareTransport: async () => ({ receipt: { binaryHash: 'injected' } }),
    c5Observer: async () => ({ status: 'not-tested', ownerDeathVerified: false, revocationVerified: false,
      postDeadlineRefused: null, noNewPermitCreated: null }),
    c6DriftObserver: async () => ({ status: 'not-tested' }),
    ...overrides
  });
  return { state, calls, run };
}

test('injected run verifies maintenance continuity without claiming untested C5/C6 scenarios', async t => {
  const h = await injectedC5C6(t);
  const report = await h.run();
  assert.equal(report.status, 'unverified', JSON.stringify(report));
  assert.equal(report.admitted, false);
  assert.equal(report.deploymentReady, false);
  assert.equal(report.c1c4EvidenceClaimed, false);
  assert.equal(report.verification.maintenanceContinuityVerified, true, JSON.stringify(report));
  assert.equal(report.verification.terminalClosed, true);
  assert.equal(report.verification.c5Verified, false);
  assert.equal(report.verification.c6Verified, false);
  assert.equal(report.c5.status, 'not-tested');
  assert.equal(report.c5.postDeadlineRefused, null);
  assert.equal(report.c5.noNewPermitCreated, null);
  assert.equal(report.c6.driftFailsClosed, null);
  assert.equal(report.c6.controllerUnitReplaced, false);
  assert.equal(report.actionQuota.forbidden, 0);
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
  assert.equal(report.verification.preflightPassed, true);
  assert.equal(report.verification.terminalClosed, true, 'a refused maintenance still uses original owner cleanup');
});

test('c5c6 emergency cleanup refuses stop after 51s window or on InvocationID mismatch', async t => {
  const h = await injectedC5C6(t);
  h.state.stopFails = true;
  const baseNow = Date.now();
  const report = await h.run({ wallNow: () => h.state.afterStop ? baseNow + 52000 : baseNow });
  assert.equal(report.status, 'unverified');
  assert.equal(report.emergencyCleanup, undefined);
  assert.equal(report.emergencyCleanupRefused.length, 3);
  assert.equal(report.emergencyCleanupRefused.every(r => r.reason === 'startup-cleanup-window-expired'), true);
  assert.equal(h.calls.some(c => c.argv.includes('stop')), false);
  const drifted = await injectedC5C6(t);
  drifted.state.stopFails = true;
  drifted.state.onShow = ({ props }) => drifted.state.afterStop ? { ...props, InvocationID: 'f'.repeat(32) } : props;
  const changed = await drifted.run();
  assert.equal(changed.emergencyCleanup, undefined);
  assert.equal(changed.emergencyCleanupRefused.length, 3);
  assert.equal(changed.emergencyCleanupRefused.every(r => r.reason === 'invocation-id-mismatch'), true);
  assert.equal(drifted.calls.some(c => c.argv.includes('stop')), false);
});

test('injected C6 refuses missing archive lock, missing receipt and foreign archived result', async t => {
  for (const field of ['missingLock', 'missingReceipt', 'wrongArchive']) {
    const h = await injectedC5C6(t); h.state[field] = true;
    const report = await h.run();
    assert.equal(report.status, 'unverified', field);
    assert.equal(report.verification.maintenanceContinuityVerified, false, field);
    assert.equal(report.verification.c5Verified, false);
    assert.equal(report.verification.c6Verified, false);
  }
});

test('C5/C6 manager preflight refusal never allocates roles or submits stop', async t => {
  const h = await injectedC5C6(t);
  const report = await h.run({ transientNames: async () => ['lb-realpair-foreign.service'] });
  assert.equal(report.status, 'preflight-refused');
  assert.equal(report.preflight.checks.find(c => c.name === 'transient-target-free').passed, false);
  assert.deepEqual(h.state.units, {});
  assert.equal(h.calls.some(c => c.argv.includes('stop')), false);
});

test('C5 verified scenarios keep the complete C5/C6 report unverified until C6 drift is exercised', async t => {
  const h = await injectedC5C6(t);
  const report = await h.run({ c5Observer: async () => {
    assert.equal(h.state.afterStop, true, 'C6 roles must close before any C5 scenario starts');
    return { status: 'verified', ownerDeathVerified: true, revocationVerified: true,
      noNewPermitCreated: true, commonDeadlineUnchanged: true, postDeadlineRefused: true,
      scenarios: ['owner-death', 'revoked', 'expired'].map(scenario => ({ scenario, status: 'verified', actionTraceComplete: true })) };
  } });
  assert.equal(report.verification.c5Verified, true);
  assert.equal(report.verification.c6Verified, false);
  assert.equal(report.status, 'unverified');
  assert.deepEqual(report.remainingScenarios, ['C6-drift-matrix']);
});

test('C6 refusal evidence never upgrades unverified original terminal cleanup', async t => {
  const h = await injectedC5C6(t);
  const report = await h.run({ c5Observer: async () => ({ status: 'verified', ownerDeathVerified: true, revocationVerified: true,
    noNewPermitCreated: true, commonDeadlineUnchanged: true, postDeadlineRefused: true }),
    c6DriftObserver: async () => ({ status: 'verified', driftFailsClosed: true, terminalCleanupVerified: false }) });
  assert.equal(report.verification.c6Verified, true);
  assert.equal(report.verification.c6TerminalCleanupVerified, false);
  assert.equal(report.status, 'unverified');
  assert.deepEqual(report.remainingScenarios, ['C6-terminal-scope-cleanup-unverified']);
});
