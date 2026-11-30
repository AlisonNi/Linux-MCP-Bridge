'use strict';
// WPC-01 / WPC-IMP-C1: numbered, machine-checkable regression for the maintenance
// handoff preconditions (P1..P10) and failure matrix (F1..F9).
// Reuses existing fixtures; no new protocol version, no production entry point,
// no time-constant, allowStop, unit or public-window changes.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { createFixture } = require('../scripts/worker-check.cjs');
const { attachPrototypeBackend, KIND, HANDOFF_SEMANTICS, HANDOFF_ERRORS } = require('../src/worker-mcp.cjs');
const { OWNER_HANDOFF_SEMANTICS } = require('../src/worker-product.cjs');
const { describeCommandRecovery, commandRecoverySchema } = require('../src/command-recovery.cjs');
const { productFixture } = require('./fixtures/worker-product-fixture.cjs');

const ROOT = path.resolve(__dirname, '..');
const CONTRACT = path.join(ROOT, 'docs/WORKER_PRODUCT_CONTRACT.md');
const sequence = (prefix, count) => Array.from({ length: count }, (_, i) => prefix + (i + 1));

// `coveredBy: 'self'` marks the gaps that this file closes with real local cases.
// All other rows are anchored to an existing regression file; deleting that file
// makes this matrix fail instead of silently losing the evidence.
const PRECONDITIONS = [
  { id: 'P1', scope: 'owner', rule: '原 owner 进程存活且身份未变',
    expectation: '身份不符即失败关闭并保留 unverified，不重建 permit', evidence: ['test/worker-product.test.cjs'] },
  { id: 'P2', scope: 'owner', rule: '原 Worker / controller / guard 身份与代次未变',
    expectation: '代次或进程身份变化即拒绝交接，保留未核实状态', evidence: ['test/worker-product.test.cjs', 'test/worker-instances.test.cjs'] },
  { id: 'P3', scope: 'owner', rule: '原 permit 为原进程内原对象，未被重建',
    expectation: '不重建 permit、不接管未知 lease', evidence: ['test/worker-lifecycle.test.cjs'] },
  { id: 'P4', scope: 'both', rule: '原 registry / context / 授权 / root / 工作区绑定未变',
    expectation: '绑定或凭据变化即拒绝，不补成功回执', evidence: ['test/worker-mcp.test.cjs', 'test/worker-product.test.cjs'] },
  { id: 'P5', scope: 'both', rule: '原始截止时间 T 未到且不延长',
    expectation: '到期即失败关闭，不延长 deadline、不放宽权限', evidence: ['test/worker-product-scope.test.cjs', 'test/worker-mcp.test.cjs'] },
  { id: 'P6', scope: 'owner', rule: '归档单写者与归档锁 inode 未变',
    expectation: '归档锁变化即拒绝，不允许第二归档所有者', evidence: ['test/worker-product-contract.test.cjs'] },
  { id: 'P7', scope: 'both', rule: '同 jobId 可查询，命令未自动重跑',
    expectation: '只查询原 jobId，不重放、不创建新 Worker 接管', evidence: ['test/worker-product-contract.test.cjs', 'test/worker-contract.test.cjs'] },
  { id: 'P8', scope: 'owner', rule: '替换复用同端口，先核验旧子进程退出，未知端口占用不换端口',
    expectation: '端口身份不符即失败关闭，不换端口、不结束未知持有者', evidence: ['test/worker-product.test.cjs'] },
  { id: 'P9', scope: 'both', rule: '无并发 busy / closing，终止 latch 未锁定',
    expectation: '并发交接恰一成功一拒绝；终止锁定后不再接受交接', evidence: ['test/worker-mcp.test.cjs'], coveredBy: 'self' },
  { id: 'P10', scope: 'service', rule: '服务侧在途操作排空完成且授权复核通过',
    expectation: '排空失败或授权复核失败即拒绝 detached，不绕过终止', evidence: ['test/worker-mcp.test.cjs'], coveredBy: 'self' }
];

const FAILURE_CASES = [
  { id: 'F1', scope: 'service', rule: '维护请求与在途工具并发',
    expectation: '关闭新准入并排空已接受调用，原身份/授权/原 T 不变', evidence: ['test/worker-mcp.test.cjs'] },
  { id: 'F2', scope: 'both', rule: 'stop / panic 与维护并发',
    expectation: '终止优先，不得给出 detached 成功后绕过终止', evidence: ['test/worker-product.test.cjs', 'test/worker-mcp.test.cjs'] },
  { id: 'F3', scope: 'both', rule: '到期 / 撤权而控制器不在',
    expectation: '原看门狗仍执行终止，不依赖新控制器连接', evidence: ['test/worker-mcp.test.cjs', 'test/worker-guard.test.cjs'] },
  { id: 'F4', scope: 'both', rule: 'RPC 确认丢失',
    expectation: '停止以原 receipt + 实际退出核验；run 不重发，只查询原 jobId', evidence: ['test/worker-contract.test.cjs', 'test/worker-mcp.test.cjs'] },
  { id: 'F5', scope: 'both', rule: '未知 PID / InvocationID / 组 / 租约',
    expectation: '不对替代目标 stop、不清理未知锁、不补成功回执，报告未核实', evidence: ['test/worker-lifecycle.test.cjs', 'test/worker-terminal.test.cjs'] },
  { id: 'F6', scope: 'both', rule: '交接超时或预算耗尽',
    expectation: '保留 unverified，失败关闭，不回滚重试、不延长预算', evidence: ['test/worker-product-scope.test.cjs'], coveredBy: 'self' },
  { id: 'F7', scope: 'owner', rule: '子进程崩溃或端口身份不符',
    expectation: '不换端口、不结束未知持有者，保留结果未确认/清理未核实', evidence: ['test/worker-product.test.cjs'] },
  { id: 'F8', scope: 'owner', rule: 'owner 死亡',
    expectation: '不重建 permit、不接管 E2，仅关闭自己的入口', evidence: ['test/worker-product.test.cjs', 'test/worker-native-product.test.cjs'] },
  { id: 'F9', scope: 'both', rule: '交接或接入失败',
    expectation: '不自动切回普通 Jobs 重跑、不创建新 Worker 接管旧 jobId、不延长原 T', evidence: ['test/worker-product-contract.test.cjs'], coveredBy: 'self' }
];

const MATRIX = [...PRECONDITIONS, ...FAILURE_CASES];
const SELF_COVERED = ['F6', 'F9', 'P9', 'P10'];

test('WPC C1: P1..P10 and F1..F9 stay numbered, evidence-anchored and free of auto-recovery promises', async () => {
  assert.deepEqual(PRECONDITIONS.map(x => x.id), sequence('P', 10));
  assert.deepEqual(FAILURE_CASES.map(x => x.id), sequence('F', 9));
  assert.equal(new Set(MATRIX.map(x => x.id)).size, MATRIX.length);
  for (const item of MATRIX) {
    assert.ok(['service', 'owner', 'both'].includes(item.scope), item.id + ': scope');
    assert.ok(item.rule && item.expectation, item.id + ': rule/expectation');
    assert.doesNotMatch(item.expectation, /自动恢复|自动重试|(?<!不)延长 deadline/, item.id + ': no auto-recovery promise');
    for (const rel of item.evidence) await fs.stat(path.join(ROOT, rel));
  }
  assert.deepEqual(MATRIX.filter(x => x.coveredBy === 'self').map(x => x.id).sort(), [...SELF_COVERED].sort());

  const contract = await fs.readFile(CONTRACT, 'utf8');
  for (const id of [...sequence('P', 10), ...sequence('F', 9)]) assert.ok(contract.includes('`' + id + '`'), id + ' missing from WPC-01');
  for (const id of sequence('WPC-ACC-B', 7)) assert.ok(contract.includes(id), id + ' missing from acceptance matrix');
  for (const n of Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')))
    assert.ok(contract.includes('WPC-INV-' + n), 'WPC-INV-' + n + ' missing from invariants');

  // C1 must not introduce a protocol version or an automatic-recovery capability.
  assert.equal(KIND, 'isolated-worker-mcp-v1');
  const recovery = describeCommandRecovery({ workerPrototype: false, commandsEnabled: true,
    archiveEnabled: true, archiveAvailable: true, executionRuntimeInstanceId: crypto.randomUUID() });
  assert.equal(recovery.version, 1);
  assert.equal(recovery.advisoryOnly, true);
  assert.equal(recovery.automaticReplay, false);
  assert.equal(recovery.runningJobs.acrossOrdinaryServiceRestart, false);
  assert.equal(recovery.runningJobs.acrossExecutionOwnerRestart, false);
  assert.equal(recovery.runningJobs.acrossDeviceRestart, false);
  assert.equal(recovery.results.unconfirmedResultCode, 'JOB_INTERRUPTED');

  // F9 static anchors: the ordinary Jobs default and the strict advisory schema stay intact.
  const server = await fs.readFile(path.join(ROOT, 'src/server.cjs'), 'utf8');
  assert.match(server, /commandBackend\s*=\s*null/);
  assert.match(server, /WORKER_BACKEND_OPT_IN_INVALID/);
  const advisory = await fs.readFile(path.join(ROOT, 'src/command-recovery.cjs'), 'utf8');
  assert.match(advisory, /\.strict\(\)/);
});

test('WPC C1/P9+F9: concurrent owner handoff is serialized and a closed session refuses maintenance without replay', async t => {
  const f = await productFixture(t);
  const session = await f.startProduct();
  const before = await session.status();
  assert.equal(before.phase, 'open');
  assert.equal(before.deploymentReady, false);
  assert.equal(session.handoffSemantics, HANDOFF_SEMANTICS.OWNER_CHILD_REPLACE, 'owner-side replacement is a distinct event (C2)');
  assert.equal(before.handoffSemantics, HANDOFF_SEMANTICS.OWNER_CHILD_REPLACE);

  const settled = await Promise.allSettled([session.handoff(), session.handoff()]);
  const accepted = settled.filter(x => x.status === 'fulfilled');
  const refused = settled.filter(x => x.status === 'rejected');
  assert.equal(accepted.length, 1, 'the busy latch admits exactly one replacement');
  assert.equal(refused.length, 1);
  assert.match(String(refused[0].reason?.message), /WORKER_PRODUCT_UNVERIFIED/);
  const diagnostic = refused[0].reason.maintenanceFailure;
  assert.equal(diagnostic.reason, 'busy'); assert.equal(diagnostic.operationAccepted, false);
  assert.equal(diagnostic.cleanup.phase, 'not-requested'); assert.equal(diagnostic.originalJobs.state, 'unknown');
  const next = accepted[0].value;
  assert.equal(next.port, before.port, 'replacement reuses the original port (P8)');
  assert.equal(next.workerRuntimeInstanceId, before.workerRuntimeInstanceId, 'original worker identity is preserved (P2)');
  assert.equal(next.deploymentReady, false);
  assert.equal(f.descendants.length, 2, 'no second replacement child is created');
  assert.equal((await session.status()).phase, 'open');
  assert.equal((await session.status()).maintenanceFailure, undefined, 'busy refusal must not poison the admitted handoff');

  const closed = await session.stop();
  assert.ok(['closed', 'unverified'].includes(closed.phase), 'termination is either verified or explicitly unverified');
  assert.equal(closed.deploymentReady, false);
  await assert.rejects(session.handoff(), /WORKER_PRODUCT_UNVERIFIED/, 'terminal latch wins over maintenance (F2/F9)');
  assert.equal(await f.registry.read('lease.json'), null);
  assert.equal(f.descendants.length, 2, 'no Worker is recreated to take over the original jobId (F9)');
});

test('WPC C1/F6: a service quiesce that cannot drain refuses detached and keeps the unverified state', async t => {
  const env = await createFixture({ deadlineMs: 30000 });
  t.after(async () => { await env.close(); });
  const info = await env.client.call('info');
  const backend = await attachPrototypeBackend({ configPath: env.configPath, socketPath: env.socketPath,
    expectedRuntimeInstanceId: info.runtimeInstanceId, until: info.deadline });
  const release = backend.beginOperation();
  await assert.rejects(backend.handoff(), /WORKER_HANDOFF_DRAIN_TIMEOUT/);
  assert.equal(backend.state, 'quiescing', 'drain timeout must not be reported as detached');
  assert.equal(backend.operations, 1, 'the accepted operation is preserved, never replayed');
  assert.equal(backend.description().handoffSemantics, HANDOFF_SEMANTICS.SERVICE_QUIESCE_DETACH, 'service-side detach is a distinct event (C2)');
  assert.equal(backend.description().automaticReplay, false);
  release();
  assert.equal(backend.operations, 0);
});

test('WPC C1/P10: authorization recheck failure during quiescing refuses detached', async t => {
  const env = await createFixture({ deadlineMs: 30000 });
  t.after(async () => { await env.close(); });
  const info = await env.client.call('info');
  const backend = await attachPrototypeBackend({ configPath: env.configPath, socketPath: env.socketPath,
    expectedRuntimeInstanceId: info.runtimeInstanceId, until: info.deadline });
  const release = backend.beginOperation();
  const pending = backend.handoff();
  await new Promise(resolve => setTimeout(resolve, 40));
  await env.save({ commands: false });
  release();
  await assert.rejects(pending, /PERMISSION_DENIED/);
  assert.notEqual(backend.state, 'detached', 'a failed recheck must never yield a detached receipt');
  assert.equal(backend.operations, 0);
});

test('WPC C2: service detach and owner child replacement keep distinct frozen semantics and layered error codes', async () => {
  assert.equal(OWNER_HANDOFF_SEMANTICS, HANDOFF_SEMANTICS.OWNER_CHILD_REPLACE, 'both sides must not drift');
  assert.notEqual(HANDOFF_SEMANTICS.SERVICE_QUIESCE_DETACH, HANDOFF_SEMANTICS.OWNER_CHILD_REPLACE);
  assert.ok(Object.isFrozen(HANDOFF_SEMANTICS));
  assert.ok(Object.isFrozen(HANDOFF_ERRORS));
  assert.equal(HANDOFF_ERRORS.DRAIN_TIMEOUT, 'WORKER_HANDOFF_DRAIN_TIMEOUT');
  assert.equal(HANDOFF_ERRORS.OVERRIDDEN, 'WORKER_HANDOFF_OVERRIDDEN');

  const recovery = describeCommandRecovery({ workerPrototype: true, commandsEnabled: true,
    archiveEnabled: true, archiveAvailable: true, executionRuntimeInstanceId: crypto.randomUUID() });
  assert.equal(commandRecoverySchema.safeParse({ ...recovery, handoffSemantics: HANDOFF_SEMANTICS.SERVICE_QUIESCE_DETACH }).success, false,
    'the layered field belongs to commandBackend description, never to the strict commandRecovery view (C4 boundary)');

  const product = await fs.readFile(path.join(ROOT, 'src/worker-product.cjs'), 'utf8');
  assert.match(product, /WORKER_PRODUCT_UNVERIFIED/);
  assert.doesNotMatch(product, /WORKER_HANDOFF_(DRAIN_TIMEOUT|OVERRIDDEN)/, 'owner side must not reuse service-side codes');
  const mcp = await fs.readFile(path.join(ROOT, 'src/worker-mcp.cjs'), 'utf8');
  assert.match(mcp, /quiesce\/detach is not an owner-side MCP child replacement/);
  const bridge = await fs.readFile(path.join(ROOT, 'src/worker-product-mcp.cjs'), 'utf8');
  assert.match(bridge, /service-side quiesce\/detach IPC receipt/);
});
