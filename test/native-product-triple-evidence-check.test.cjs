'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const fs = require('node:fs/promises');
const execute = promisify(execFile);
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts/native-product-triple-evidence-check.cjs');
const { plan, verify, recomputeQuota, EVIDENCE, ROLES, VERIFICATION_KEYS } = require(CLI);

const SYSTEMCTL = '/usr/bin/systemctl';
const GENERATIONS = Object.freeze({ worker: '11111111-1111-4111-8111-111111111111',
  controller: '22222222-2222-4222-8222-222222222222',
  guard: '33333333-3333-4333-8333-333333333333' });
const IDENTITIES = Object.freeze({ worker: 'a'.repeat(32), controller: 'b'.repeat(32), guard: 'c'.repeat(32) });
const PIDS = Object.freeze({ worker: 1001, controller: 1002, guard: 1003 });
const unitName = role => 'localbridge-' + role + '-v2-' + role.slice(0, 4) + '.service';
const readOnlyCommand = calls => async (exe, argv) => {
  calls.push({ exe, argv: [...argv] });
  if (exe === SYSTEMCTL && argv[1] === 'show' && argv.includes('LoadState') && argv.includes('ActiveState'))
    return { stdout: 'LoadState=not-found\nActiveState=inactive\n', stderr: '' };
  throw new Error('INJECTED_ARGV_REFUSED: ' + exe + ' ' + argv.join(' '));
};
const writeJson = (file, value) => fs.writeFile(file, JSON.stringify(value), { mode: 0o600 });
const check = (report, name) => report.checks.find(c => c.name === name);
const failed = report => report.checks.filter(c => !c.passed).map(c => c.name);

function buildDocuments(dir) {
  const units = Object.fromEntries(ROLES.map(role => [role,
    { unit: unitName(role), generationId: GENERATIONS[role], state: 'bound' }]));
  const identity = Object.fromEntries(ROLES.map(role => [role, {
    invocationId: IDENTITIES[role], mainPid: PIDS[role], controlGroup: '/user.slice/' + role,
    type: role === 'guard' ? 'notify' : 'exec',
    notifyAccess: role === 'guard' ? 'main' : 'none',
    phase: role === 'guard' ? 'standby' : 'running' }]));
  const snapshots = Object.fromEntries(ROLES.map(role => [role, {
    loadState: 'loaded', activeState: role === 'guard' ? 'activating' : 'active',
    subState: role === 'guard' ? 'start' : 'running', mainPid: String(PIDS[role]),
    invocationId: IDENTITIES[role], controlGroup: '/user.slice/' + role,
    type: identity[role].type, notifyAccess: identity[role].notifyAccess }]));
  const terminal = { version: 1, executionId: 'e'.repeat(32), eventId: 'f'.repeat(32),
    requestHash: '1'.repeat(64), status: 'stopped', received: true, notifyAttempted: true,
    readyObserved: true, controllerExitVerified: true, workerExitVerified: true,
    guardExitVerified: true, actionMayHaveCompleted: true, verified: true, admitted: false,
    deploymentReady: false, evidence: 'native-adapter-local-unaccepted', released: true };
  const report = {
    evidence: 'native-product-triple-real-check', runId: '0'.repeat(32),
    at: '2026-11-16T07:13:00.000Z', status: 'verified', deploymentReady: false,
    c1c4EvidenceClaimed: false, elapsedMs: 20136,
    units, identity, identitySnapshots: snapshots,
    wiring: { allowStop: false, nativeProduct: true, stagedGuardPolicy: true,
      startupAbortAdapter: true, transportDirectory: path.join(dir, 'transport') },
    commands: [
      { exe: SYSTEMCTL, argv: ['--user', 'is-system-running'] },
      { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', units.controller.unit] },
      { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', units.worker.unit] }
    ],
    actionQuota: { stopTargets: [units.controller.unit, units.worker.unit],
      perUnit: { [units.controller.unit]: 1, [units.worker.unit]: 1 },
      forbidden: 0, overQuota: false, allowStop: false },
    verification: Object.fromEntries(VERIFICATION_KEYS.map(k => [k, true])),
    terminal: { phase: 'closed', terminal: { ...terminal }, experimental: true, deploymentReady: false },
    stages: [
      { name: 'terminal-observation', status: 'verified', value: {
        units: Object.fromEntries(ROLES.map(role => [role, { loadState: 'not-found', activeState: 'inactive', mainPid: 0, invocationId: '' }])),
        groups: Object.fromEntries(ROLES.map(role => [role, { present: false, procs: '' }])),
        pids: Object.fromEntries(ROLES.map(role => [role, false])) } }
    ]
  };
  const docs = {
    'native-startup-result.json': { version: 1, status: 'verified', attempted: [...ROLES],
      queueAcknowledged: { worker: true, controller: true, guard: true },
      bound: { worker: true, controller: true, guard: true }, startupRegisteredVerified: true,
      registrationId: 'd09caf3a-29c1-466b-abe6-96bbce66bfe8' },
    'native-product-v1.json': { version: 1, mode: 'native-product-v1', generations: { ...GENERATIONS },
      capabilityHash: '2'.repeat(64), transportDirectory: path.join(dir, 'transport'), cleanupMs: 60000 },
    'native-registration-result.json': { version: 1, status: 'verified',
      registrationId: 'd09caf3a-29c1-466b-abe6-96bbce66bfe8',
      prepared: { controller: true, guard: true }, finished: { controller: true, guard: true },
      registrationVerified: true, controllerAdmitted: false, deploymentReady: false },
    'native-worker-readiness.json': { version: 1, status: 'verified', workerReadinessVerified: true,
      unit: units.worker.unit, invocationId: IDENTITIES.worker },
    'terminal-closed-v1.json': terminal
  };
  return { report, docs, units, terminal };
}

async function fixture(t, { mutateReport, mutateDocs, afterWrite } = {}) {
  const dir = await mkTempDir('.lb-evidence-');
  t.after(async () => { await fs.rm(dir, { recursive: true, force: true }); });
  await fs.mkdir(path.join(dir, 'r'), { mode: 0o700 });
  const built = buildDocuments(dir);
  mutateReport?.(built.report);
  mutateDocs?.(built.docs);
  await writeJson(path.join(dir, 'report.json'), built.report);
  for (const [name, value] of Object.entries(built.docs)) await writeJson(path.join(dir, 'r', name), value);
  await fs.chmod(path.join(dir, 'report.json'), 0o600);
  await fs.chmod(path.join(dir, 'r'), 0o700);
  for (const name of Object.keys(built.docs)) await fs.chmod(path.join(dir, 'r', name), 0o600);
  await afterWrite?.(dir);
  return { dir, ...built };
}

test('the evidence plan is read-only, never promotes C1-C4 and has no write mode', () => {
  const p = plan();
  assert.equal(p.evidence, EVIDENCE);
  assert.equal(p.readOnly, true);
  assert.equal(p.assertions.selfClaimsDistrusted, true);
  assert.equal(p.assertions.quotaRecomputedFromCommands, true);
  assert.equal(p.assertions.admissionMustBeFalse, true);
  assert.equal(p.c1c4EvidenceClaimed, false);
  assert.equal(p.deploymentReady, false);
  assert.equal(p.productionUnitsChanged, false);
  for (const item of ['--run', '--fix', 'file writes', 'systemctl stop/start/restart', 'systemd-run'])
    assert.equal(p.forbidden.includes(item), true, item);
  assert.equal(p.checks.length, 19);
  assert.match(p.usage, /--verify <absolute-run-directory>/);
});

test('the CLI offers only plan and verify and refuses every other option', async () => {
  const planned = await execute(process.execPath, [CLI, '--plan'], { cwd: ROOT });
  assert.equal(JSON.parse(planned.stdout).evidence, EVIDENCE);
  const bare = await execute(process.execPath, [CLI], { cwd: ROOT });
  assert.equal(JSON.parse(bare.stdout).readOnly, true);
  for (const args of [['--run'], ['--fix'], ['--verify'], ['--verify', '/tmp', '--fix'], ['--assess']]) {
    const refused = await execute(process.execPath, [CLI, ...args], { cwd: ROOT }).catch(e => e);
    assert.equal(refused.code, 2, args.join(' '));
    assert.match(refused.stderr, /OPTIONS_REFUSED/);
  }
  const absent = await execute(process.execPath, [CLI, '--verify', '/tmp/lb-evidence-does-not-exist'], { cwd: ROOT }).catch(e => e);
  assert.equal(absent.code, 1);
  assert.equal(JSON.parse(absent.stdout).status, 'unverified');
});

test('a complete evidence directory verifies all independently recomputed checks', async t => {
  const f = await fixture(t), calls = [];
  const report = await verify({ directory: f.dir, command: readOnlyCommand(calls) });
  assert.equal(report.status, 'verified', JSON.stringify(failed(report)));
  assert.equal(report.selfClaimConsistent, true);
  assert.equal(report.admissionClaimed, false);
  assert.equal(report.c1c4EvidenceClaimed, false);
  assert.equal(report.deploymentReady, false);
  assert.equal(report.readOnly, true);
  assert.equal(report.checks.every(c => c.passed), true);
  assert.equal(report.checks.length, plan().checks.length);
  assert.deepEqual(sort(report.recomputed.quota.stopTargets), sort([f.units.controller.unit, f.units.worker.unit]));
  assert.equal(report.recomputed.terminal.readyObserved, true);
  assert.equal(report.recomputed.terminal.verified, true);
  assert.equal(report.recomputed.terminal.admitted, false);
  assert.equal(calls.length, ROLES.length);
  assert.equal(calls.every(c => c.exe === SYSTEMCTL && c.argv[1] === 'show'), true);
});
const sort = values => [...values].sort();

test('a self claim that omits the two E2 stops is caught (the fifth real run defect)', async t => {
  const f = await fixture(t, { mutateReport: r => {
    r.actionQuota = { ...r.actionQuota, stopTargets: [], perUnit: {} };
  } });
  const report = await verify({ directory: f.dir, command: readOnlyCommand([]) });
  assert.equal(report.status, 'unverified');
  assert.equal(report.selfClaimConsistent, false);
  assert.equal(check(report, 'action-quota-recomputed').passed, true);
  assert.equal(check(report, 'report-self-claim-consistent').passed, false);
  assert.equal(failed(report).includes('report-self-claim-consistent'), true);
});

test('a false self-reported verification flag is caught', async t => {
  const f = await fixture(t, { mutateReport: r => { r.verification.actionQuotaOk = false; } });
  const report = await verify({ directory: f.dir, command: readOnlyCommand([]) });
  assert.equal(report.status, 'unverified');
  assert.equal(report.selfClaimConsistent, false);
});

test('duplicate identities, a wrong guard type and mismatched generation ids are refused', async t => {
  const a = await fixture(t, { mutateReport: r => { r.identity.controller.invocationId = IDENTITIES.worker; } });
  assert.equal(check(await verify({ directory: a.dir, command: readOnlyCommand([]) }), 'identity-three-distinct').passed, false);
  const b = await fixture(t, { mutateReport: r => { r.identity.guard.type = 'exec'; } });
  assert.equal(check(await verify({ directory: b.dir, command: readOnlyCommand([]) }), 'guard-notify').passed, false);
  const c = await fixture(t, { mutateDocs: d => { d['native-product-v1.json'].generations.guard = GENERATIONS.worker; } });
  assert.equal(check(await verify({ directory: c.dir, command: readOnlyCommand([]) }), 'product-manifest').passed, false);
});

test('startup, registration, readiness and terminal evidence must all be verified', async t => {
  const cases = [
    ['startup-verified', d => { d['native-startup-result.json'].status = 'unverified'; }],
    ['registration-verified', d => { d['native-registration-result.json'].registrationVerified = false; }],
    ['worker-readiness', d => { d['native-worker-readiness.json'].workerReadinessVerified = false; }],
    ['terminal-closed', d => { d['terminal-closed-v1.json'].guardExitVerified = false; }]
  ];
  for (const [name, mutate] of cases) {
    const f = await fixture(t, { mutateDocs: mutate });
    const report = await verify({ directory: f.dir, command: readOnlyCommand([]) });
    assert.equal(check(report, name).passed, false, name);
    assert.equal(report.status, 'unverified');
  }
});

test('a claimed admission is refused rather than promoted to C1-C4', async t => {
  const f = await fixture(t, { mutateDocs: d => { d['terminal-closed-v1.json'].admitted = true; } });
  const report = await verify({ directory: f.dir, command: readOnlyCommand([]) });
  assert.equal(report.status, 'refused');
  assert.equal(report.admissionClaimed, true);
  assert.equal(check(report, 'admission-not-claimed').passed, false);
  assert.equal(report.c1c4EvidenceClaimed, false);
});

test('a repeated stop, an unknown stop target or a forbidden command fails the quota', async t => {
  const cases = [
    r => r.commands.push({ exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', r.units.worker.unit] }),
    r => r.commands.push({ exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', 'localbridge-other.service'] }),
    r => r.commands.push({ exe: SYSTEMCTL, argv: ['--user', 'pkill', 'node'] })
  ];
  for (const mutate of cases) {
    const f = await fixture(t, { mutateReport: mutate });
    const report = await verify({ directory: f.dir, command: readOnlyCommand([]) });
    assert.equal(check(report, 'action-quota-recomputed').passed, false);
    assert.equal(report.status, 'unverified');
  }
});

test('a retained terminal observation or a still-live unit fails verification', async t => {
  const a = await fixture(t, { mutateReport: r => {
    r.stages.find(s => s.name === 'terminal-observation').value.units.guard.loadState = 'loaded';
  } });
  assert.equal(check(await verify({ directory: a.dir, command: readOnlyCommand([]) }), 'terminal-observation').passed, false);
  const b = await fixture(t);
  const stillLive = await verify({ directory: b.dir, command: readOnlyCommand([]),
    probeUnits: async units => Object.fromEntries(units.map(u => [u, { loadState: 'loaded', activeState: 'active' }])) });
  assert.equal(check(stillLive, 'live-units-absent').passed, false);
  assert.equal(stillLive.status, 'unverified');
});

test('missing evidence, relaxed permissions and production promotion flags are refused', async t => {
  const a = await fixture(t, { afterWrite: dir => fs.rm(path.join(dir, 'r', 'native-product-v1.json')) });
  assert.equal(check(await verify({ directory: a.dir, command: readOnlyCommand([]) }), 'evidence-files-present').passed, false);
  const b = await fixture(t, { afterWrite: dir => fs.chmod(path.join(dir, 'report.json'), 0o644) });
  assert.equal(check(await verify({ directory: b.dir, command: readOnlyCommand([]) }), 'evidence-permissions').passed, false);
  const c = await fixture(t, { mutateReport: r => { r.wiring.allowStop = true; } });
  assert.equal(check(await verify({ directory: c.dir, command: readOnlyCommand([]) }), 'no-production-promotion').passed, false);
  const d = await fixture(t, { mutateReport: r => { r.c1c4EvidenceClaimed = true; } });
  const report = await verify({ directory: d.dir, command: readOnlyCommand([]) });
  assert.equal(check(report, 'report-shape').passed, false);
  assert.equal(report.c1c4EvidenceClaimed, false);
});

test('verification writes nothing and never reaches a hard-refused argv', async t => {
  const f = await fixture(t), calls = [];
  const before = (await fs.readdir(f.dir)).sort().join(',') + '|' + (await fs.readdir(path.join(f.dir, 'r'))).sort().join(',');
  const command = async (exe, argv) => {
    if (argv.includes('stop') || argv.includes('start') || argv.includes('restart'))
      throw new Error('INJECTED_ARGV_REFUSED: ' + argv.join(' '));
    return readOnlyCommand(calls)(exe, argv);
  };
  await verify({ directory: f.dir, command });
  const after = (await fs.readdir(f.dir)).sort().join(',') + '|' + (await fs.readdir(path.join(f.dir, 'r'))).sort().join(',');
  assert.equal(after, before);
  assert.equal(calls.every(c => c.exe === SYSTEMCTL && c.argv[1] === 'show'), true);
});

test('recomputeQuota counts only known units and detects per-unit overruns', () => {
  const u = unitName('worker');
  const quota = recomputeQuota([
    { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', u] },
    { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', u] },
    { exe: SYSTEMCTL, argv: ['--user', '--no-block', 'stop', 'stranger.service'] },
    { exe: SYSTEMCTL, argv: ['--user', 'daemon-reload'] }
  ], [u]);
  assert.deepEqual(quota.stopTargets, [u, u]);
  assert.equal(quota.perUnit[u], 2);
  assert.equal(quota.overQuota, true);
  assert.deepEqual(quota.unknownTargets, ['stranger.service']);
  assert.equal(quota.forbidden, 1);
});
