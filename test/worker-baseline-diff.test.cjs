'use strict';
// Stage B/C bridge: side-by-side contract diff between ordinary Jobs baseline
// and explicit local-only Worker opt-in on the production start() entry,
// covering all 5 diff points frozen in docs/CHATGPT_MCP_BASELINE_REPORT_ROUND2.md §2.
// Isolated local Worker and synthetic workspace only; no units or public endpoints.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { createFixture } = require('../scripts/worker-check.cjs');
const { resolveWorkerBackend, ACK } = require('../src/worker-backend-optin.cjs');
const { start } = require('../src/server.cjs');
const { mcpClient } = require('../scripts/worker-mcp-check.cjs');

test('baseline vs Worker opt-in: all 5 round2 diff points and permission invariance match contract', { timeout: 30000 }, async t => {
  // 1. Ordinary Jobs baseline on production start()
  const base = await mkTempDir('.lb-worker-check-');
  const root = path.join(base, 'workspace');
  await fs.mkdir(root, { recursive: true });
  const token = crypto.randomBytes(32).toString('hex');
  const configPath = path.join(base, 'workspaces.json');
  const auditPath = path.join(base, 'audit.jsonl');
  await fs.writeFile(configPath, JSON.stringify({
    version: 2,
    workspaces: [{ id: 'baseline-ws', name: 'baseline', root, token, enabled: true, write: true, commands: true, shell: false, desktop: false }]
  }), { mode: 0o600 });
  const ordinary = await start({ configPath, auditPath, port: 0 });
  t.after(async () => {
    try { await ordinary.stop(); } finally { await fs.rm(base, { recursive: true, force: true }); }
  });
  const ordClient = await mcpClient(ordinary.port, token);
  const ordConn = (await ordClient.call('connection_info')).structuredContent;
  const ordWs = (await ordClient.call('workspace_info')).structuredContent;
  const ordJob = (await ordClient.call('run_command', { command: 'printf "ORD_OK"', timeoutSeconds: 10, waitMs: 3000 })).structuredContent;
  assert.equal(ordJob.completed, true);
  assert.equal(ordJob.success, true);

  // 2. Explicit local-only Worker opt-in on production start() + maintenance handoff
  const env = await createFixture({ deadlineMs: 30000 });
  const entries = [];
  t.after(async () => {
    try {
      for (const entry of entries.reverse()) {
        try { await entry.stop(); } catch {}
      }
    } finally { await env.close(); }
  });
  const info = await env.client.call('info');
  const connectWorker = async (port = 0) => {
    const backend = await resolveWorkerBackend({ env: {
      LOCALBRIDGE_WORKER_BACKEND: '1', LOCALBRIDGE_WORKER_BACKEND_ACK: ACK,
      LOCALBRIDGE_WORKER_CONFIG_PATH: env.configPath, LOCALBRIDGE_WORKER_SOCKET_PATH: env.socketPath,
      LOCALBRIDGE_WORKER_RUNTIME_ID: info.runtimeInstanceId, LOCALBRIDGE_WORKER_UNTIL: info.deadline
    } });
    const entry = await start({ configPath: env.configPath, auditPath: path.join(env.base, 'worker-audit.jsonl'), commandBackend: backend, port });
    entries.push(entry);
    return { entry, client: await mcpClient(entry.port, env.workspace.token) };
  };

  const first = await connectWorker();
  const wConn1 = (await first.client.call('connection_info')).structuredContent;
  const wWs1 = (await first.client.call('workspace_info')).structuredContent;

  // Diff (1): commandPersistence & commandBackend presence
  assert.equal(ordConn.commandPersistence, 'memory');
  assert.equal('commandBackend' in ordConn, false);
  assert.equal(wConn1.commandPersistence, 'worker-prototype');
  assert.equal(wConn1.commandBackend.kind, 'isolated-worker-mcp-v1');
  assert.equal(wConn1.commandBackend.experimental, true);
  assert.equal(wConn1.commandBackend.workerRuntimeInstanceId, info.runtimeInstanceId);
  assert.equal(wConn1.commandBackend.explicitMaintenanceHandoff, true);
  assert.equal(wConn1.commandBackend.handoffSemantics, 'service-quiesce-detach');
  assert.equal(wConn1.commandBackend.processSurvivesDeviceRestart, false);
  assert.equal(wConn1.commandBackend.automaticReplay, false);

  // Diff (2): executionOwner, executionRuntimeInstanceId, sourceRuntimeComparison
  assert.equal(ordConn.commandRecovery.executionOwner, 'mcp-process');
  assert.equal(ordConn.commandRecovery.executionRuntimeInstanceId, ordConn.runtimeInstanceId);
  assert.equal(ordConn.commandRecovery.sourceRuntimeComparison, 'runtimeInstanceId');
  assert.equal(wConn1.commandRecovery.executionOwner, 'worker-process');
  assert.equal(wConn1.commandRecovery.executionRuntimeInstanceId, info.runtimeInstanceId);
  assert.equal(wConn1.commandRecovery.sourceRuntimeComparison, 'commandBackend.workerRuntimeInstanceId');
  assert.notEqual(wConn1.runtimeInstanceId, wConn1.commandRecovery.executionRuntimeInstanceId);

  // Diff (3): runningJobs survival matrix
  assert.equal(ordConn.commandRecovery.runningJobs.acrossExplicitMaintenanceHandoff, false);
  assert.equal(wConn1.commandRecovery.runningJobs.acrossExplicitMaintenanceHandoff, true);
  for (const [k, expected] of [
    ['acrossMcpSessions', true],
    ['acrossOrdinaryServiceRestart', false],
    ['acrossExecutionOwnerRestart', false],
    ['acrossDeviceRestart', false]
  ]) {
    assert.equal(ordConn.commandRecovery.runningJobs[k], expected);
    assert.equal(wConn1.commandRecovery.runningJobs[k], expected);
  }

  // Diff (4): archiveEnabled / confirmedResultsRecoverable / archiveState / archivedLog
  for (const conn of [ordConn, wConn1]) {
    assert.equal(conn.commandRecovery.results.archiveEnabled, true);
    assert.equal(conn.commandRecovery.results.archiveAvailable, true);
    assert.equal(conn.commandRecovery.results.confirmedResultsRecoverable, true);
    assert.equal(conn.commandRecovery.results.unconfirmedResultCode, 'JOB_INTERRUPTED');
  }
  const wJob = (await first.client.call('run_command', {
    command: 'while [ ! -f release ]; do sleep 0.05; done; printf "WORKER_OK"', timeoutSeconds: 20
  })).structuredContent;
  assert.equal(wJob.completed, false);
  assert.equal(wJob.sourceRuntimeInstanceId, info.runtimeInstanceId);

  // Explicit maintenance handoff -> reattach on same port
  const receipt = await first.entry.maintenanceHandoff();
  assert.equal(receipt.detached, true);
  const second = await connectWorker(first.entry.port);
  const wConn2 = (await second.client.call('connection_info')).structuredContent;

  // Diff (5): runtimeInstanceId vs sourceRuntimeInstanceId vs historyRecovered, commandLimits & permission invariance
  assert.notEqual(wConn2.runtimeInstanceId, wConn1.runtimeInstanceId);
  assert.equal(wConn2.commandBackend.workerRuntimeInstanceId, info.runtimeInstanceId);
  await second.client.call('write_file', { path: 'release', expectedVersion: 'new', content: 'go' });
  const wDone = (await second.client.call('get_command_output', { jobId: wJob.jobId, waitMs: 3000, logOffset: 0 })).structuredContent;
  assert.equal(wDone.completed, true);
  assert.equal(wDone.success, true);
  assert.equal(wDone.sourceRuntimeInstanceId, info.runtimeInstanceId);
  assert.equal(wDone.archiveState, 'complete');
  assert.match(wDone.archivedLog.content, /WORKER_OK/);
  assert.equal(wDone.archivedLog.hasMore, false);

  assert.deepEqual(wConn1.commandLimits, ordConn.commandLimits);
  assert.equal(wConn1.commandMode, 'sandbox');
  assert.equal(ordConn.commandMode, 'sandbox');
  assert.equal(wConn1.hostShellAllowed, false);
  assert.equal(ordConn.hostShellAllowed, false);
  assert.equal(wWs1.commandsEnabled, true);
  assert.equal(wWs1.hostShellAllowed, false);
  assert.equal(wWs1.commandMode, 'sandbox');
  assert.equal(ordWs.commandsEnabled, true);
  assert.equal(ordWs.hostShellAllowed, false);
  assert.equal(ordWs.commandMode, 'sandbox');
});
