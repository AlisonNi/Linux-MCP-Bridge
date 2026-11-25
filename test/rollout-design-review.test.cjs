'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// M-P2-ROLLOUT-01 design review regressions. The preflight is injected with a
// command/source stub; no unit, backend, public rule or production file is
// created, switched or stopped by these tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts/rollout-design-review.cjs');
const { buildRolloutDesignReview, buildDecisionRecord, runRolloutReadinessCheck,
  GATES, REVIEW_SOURCES, DEPLOYMENT_SOURCES } = require(CLI);
const CLEAN_ENV = Object.freeze({ DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/user/1000/bus', XDG_RUNTIME_DIR: '/run/user/1000' });
async function fixture(t) {
  const base = await mkTempDir('.lb-rollout-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  return base;
}
function stub(options = {}) {
  const calls = [];
  const executeCommand = async (exe, args) => {
    calls.push({ exe, args });
    if (args.includes('list-units')) return { stdout: options.unitList || '', stderr: '' };
    if (args.includes('show')) {
      if (args.length === 2) return { stdout: options.manager === undefined ? 'Version=245\n' : options.manager, stderr: '' };
      return { stdout: options.unitShow || 'ActiveState=inactive\nMainPID=0\n', stderr: '' };
    }
    return { stdout: '', stderr: '' };
  };
  return { calls, executeCommand };
}
function sourceStub(replacements = {}) {
  return async relative => {
    if (Object.prototype.hasOwnProperty.call(replacements, relative)) return replacements[relative];
    return fs.readFile(path.join(ROOT, relative), 'utf8');
  };
}
async function precheck(t, options = {}) {
  const base = await fixture(t), s = stub(options);
  const result = await runRolloutReadinessCheck({ executeCommand: s.executeCommand, env: options.env || CLEAN_ENV,
    platform: options.platform || 'linux', stateRoot: base, readSource: options.readSource || sourceStub() });
  return { result, calls: s.calls, base };
}
const named = (result, name) => result.checks.find(c => c.name === name);

test('the design review is review-only, explicitly unauthorized and never changes a backend', async t => {
  const plan = buildRolloutDesignReview();
  assert.equal(plan.milestone, 'M-P2-ROLLOUT-01');
  assert.equal(plan.status, 'design-review-only-not-authorized');
  assert.equal(plan.reviewOnly, true);
  assert.equal(plan.executionAuthorized, false);
  assert.equal(plan.implementationAuthorized, false);
  assert.equal(plan.backendSwitched, false);
  assert.equal(plan.deploymentReady, false);
  assert.equal(plan.publicAccess, false);
  assert.equal(plan.lingerChanged, false);
  assert.equal(plan.productionUnitsChanged, false);
  assert.equal(plan.gitOperations, false);
  assert.ok(plan.objective.includes('保持普通 Jobs 默认'));
  assert.ok(plan.nonGoals.some(x => x.includes('不切换正式后端')));
  assert.ok(plan.forbidden.includes('切换正式后端'));
  assert.ok(plan.forbidden.includes('修改生产时间常量'));
  assert.ok(plan.forbidden.includes('allowStop=true'));
  assert.ok(plan.forbidden.includes('scripts/lb start|stop|restart|panic'));
  assert.ok(plan.unchanged.includes('51s absolute window'));
  assert.ok(plan.failureFreeze.some(x => /裸 unit 名/.test(x)));
  const { stdout } = await execute(process.execPath, [CLI, '--plan']);
  assert.equal(JSON.parse(stdout).implementationAuthorized, false);
  const base = await fixture(t);
  assert.equal((await fs.readdir(base)).length, 0);
});

test('the decision record pins all three C3-B answers to false', () => {
  const decision = buildDecisionRecord();
  assert.equal(decision.evidence, 'rollout-design-decision-record');
  assert.equal(decision.recordedOn, '2026-11-10');
  assert.equal(decision.decisions.completeC3BWindowExecuted, false);
  assert.equal(decision.decisions.absoluteWindowRaisedBeyond51s, false);
  assert.equal(decision.decisions.productionTimeConstantsChanged, false);
  assert.equal(decision.decisions.allowStopEnabled, false);
  assert.equal(decision.decisions.fixedNameUnitsWithoutCollectAllowed, false);
  assert.equal(decision.decisions.backendSwitched, false);
  assert.ok(decision.chosen.includes('M-P2-ROLLOUT-01'));
  assert.ok(decision.consequences.some(x => x.includes('M-P2-NATIVE-01')));
  assert.ok(decision.consequences.some(x => x.includes('P3')));
  assert.equal(decision.executionAuthorized, false);
  assert.equal(decision.deploymentReady, false);
  assert.deepEqual(buildRolloutDesignReview().decision, decision);
});

test('the gate chain keeps the parent milestone blocking and P3 after P2', () => {
  const plan = buildRolloutDesignReview();
  assert.deepEqual(GATES.map(g => g.id), ['M-P2-PRODUCT-03', 'M-P2-NATIVE-01', 'M-P2-ROLLOUT-01', 'P3']);
  assert.equal(GATES.find(g => g.id === 'M-P2-NATIVE-01').blocking, true);
  assert.equal(GATES.find(g => g.id === 'M-P2-ROLLOUT-01').blocking, true);
  assert.equal(plan.decision.consequences.some(x => x.includes('不得进入实施')), true);
  assert.ok(plan.nextBatch.includes('S0 仍被 M-P2-NATIVE-01 阻塞'));
});

test('phases, inventory, interfaces, risks and acceptance form a complete review', () => {
  const plan = buildRolloutDesignReview();
  assert.deepEqual(plan.phases.map(p => p.id), ['S0', 'S1', 'S2', 'S3', 'S4', 'S5']);
  assert.ok(plan.phases.every(p => p.name && p.entryCondition && p.exitEvidence && p.rollback));
  assert.equal(plan.phases[0].blockedBy, 'M-P2-NATIVE-01 未完成');
  assert.ok(plan.phases.find(p => p.id === 'S5').entryCondition.includes('长期稳定性证据充分'));
  assert.ok(plan.inventory.available.some(x => x.item === '生产控制入口'));
  assert.ok(plan.inventory.available.some(x => (x.item + x.note).includes('未上线')));
  assert.ok(plan.inventory.missing.some(x => x.includes('普通 Jobs')));
  assert.ok(plan.interfaces.some(x => x.file === 'src/server.cjs' && x.change.includes('commandBackend=null')));
  assert.ok(plan.interfaces.some(x => x.layer === '隧道路径'));
  assert.ok(plan.risks.some(x => x.id === 'wrong-generation-stop' && x.mitigation.includes('InvocationID')));
  assert.ok(plan.risks.some(x => x.id === 'public-exposure'));
  assert.ok(plan.acceptance.some(x => x.includes('普通 Jobs 仍是默认')));
  assert.ok(plan.acceptance.some(x => x.includes('核对外网关闭')));
  assert.equal(REVIEW_SOURCES.length, 11);
  assert.ok(DEPLOYMENT_SOURCES.includes('src/worker-launch.cjs'));
});

test('a clean read-only preflight is ready and issues no mutating command', async t => {
  const { result, calls } = await precheck(t);
  assert.equal(result.ready, true, JSON.stringify(result.checks.filter(c => !c.passed)));
  assert.equal(result.evidence, 'rollout-read-only-precheck');
  assert.equal(result.reviewOnly, true);
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.implementationAuthorized, false);
  assert.equal(result.deploymentReady, false);
  assert.equal(result.checks.length, 11);
  assert.equal(named(result, 'platform-linux').passed, true);
  assert.equal(named(result, 'production-units-inactive').passed, true);
  assert.equal(named(result, 'default-jobs-backend').passed, true);
  assert.equal(named(result, 'public-ack-gate').passed, true);
  assert.equal(named(result, 'deployment-ready-false').passed, true);
  assert.equal(named(result, 'source-digests-recorded').passed, true);
  assert.equal(Object.keys(result.snapshot.sourceDigests).length, REVIEW_SOURCES.length);
  assert.equal(calls.every(c => c.exe === 'systemctl' && c.args[0] === '--user'), true);
  assert.equal(calls.some(c => c.args.includes('start') || c.args.includes('stop') ||
    c.args.includes('restart') || c.args.includes('daemon-reload') || c.args.includes('enable')), false);
  assert.deepEqual(result.snapshot.leftoverLabUnits, []);
});

test('a leftover lab unit or state lock freezes the preflight', async t => {
  const unit = await precheck(t, { unitList: 'lb-realtriple-a.service loaded active running\nlocalbridge.service loaded inactive dead\n' });
  assert.equal(unit.result.ready, false);
  assert.equal(named(unit.result, 'no-leftover-lab-units').passed, false);
  assert.deepEqual(unit.result.snapshot.leftoverLabUnits, ['lb-realtriple-a.service']);
  const base = await fixture(t), s = stub();
  await fs.writeFile(path.join(base, 'localbridge-funnel.lock'), 'x');
  const locked = await runRolloutReadinessCheck({ executeCommand: s.executeCommand, env: CLEAN_ENV,
    platform: 'linux', stateRoot: base, readSource: sourceStub() });
  assert.equal(locked.ready, false);
  assert.equal(named(locked, 'no-leftover-state-locks').passed, false);
});

test('an active business unit or a set PUBLIC_ACK fails the preflight', async t => {
  const active = await precheck(t, { unitShow: 'ActiveState=active\nMainPID=4321\n' });
  assert.equal(named(active.result, 'production-units-inactive').passed, false);
  const ack = await precheck(t, { env: { ...CLEAN_ENV, LOCALBRIDGE_PUBLIC_ACK: 'I_UNDERSTAND_ALL_ENABLED_WORKSPACES_BECOME_PUBLIC' } });
  assert.equal(ack.result.ready, false);
  assert.equal(named(ack.result, 'public-ack-unset').passed, false);
});

test('a switched default backend or removed public gate fails the preflight', async t => {
  const server = await fs.readFile(path.join(ROOT, 'src/server.cjs'), 'utf8');
  const backend = await precheck(t, { readSource: sourceStub({ 'src/server.cjs': server.replace('commandBackend || new Jobs(', 'new WorkerBackend(') }) });
  assert.equal(backend.result.ready, false);
  assert.equal(named(backend.result, 'default-jobs-backend').passed, false);
  const bridge = await fs.readFile(path.join(ROOT, 'src/bridge.cjs'), 'utf8');
  const gate = await precheck(t, { readSource: sourceStub({ 'src/bridge.cjs': bridge.replace('PUBLIC_ACK_REQUIRED', 'PUBLIC_ACK_DISABLED') }) });
  assert.equal(named(gate.result, 'public-ack-gate').passed, false);
});

test('a flipped deploymentReady flag fails the preflight', async t => {
  const flipped = await precheck(t, { readSource: sourceStub({ 'src/worker-launch.cjs': 'module.exports = { deploymentReady: true };\n' }) });
  assert.equal(flipped.result.ready, false);
  assert.equal(named(flipped.result, 'deployment-ready-false').passed, false);
});

test('a non-linux platform or missing user bus fails the corresponding checks', async t => {
  const other = await precheck(t, { platform: 'darwin' });
  assert.equal(named(other.result, 'platform-linux').passed, false);
  const noBus = await precheck(t, { env: {} });
  assert.equal(named(noBus.result, 'user-bus-present').passed, false);
  const noManager = await precheck(t, { manager: '' });
  assert.equal(named(noManager.result, 'user-manager-available').passed, false);
});

test('the CLI exposes --decision and refuses --run or unknown options', async () => {
  const decision = await execute(process.execPath, [CLI, '--decision']);
  assert.equal(JSON.parse(decision.stdout).evidence, 'rollout-design-decision-record');
  for (const args of [['--run'], ['--check', '--run'], ['--apply'], ['--plan', '--run']]) {
    await assert.rejects(execute(process.execPath, [CLI, ...args]), error => {
      assert.match(error.stderr, /ROLLOUT_REVIEW_OPTIONS_REFUSED/);
      return true;
    });
  }
});
